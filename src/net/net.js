// 開房／加入／重連。房主的瀏覽器就是伺服器；PeerJS 只負責牽線，遊戲資料走兩端直連的 DataChannel。
import { Peer } from 'peerjs';
import { RULES } from '../data.js';
import { NetError, Seats, cleanName, decoder, encode, errorCode, hostPeerId, makeCode, makeToken, normalizeCode, packer, peerServerFrom, unpacker, BUILD, PREFIX, PROTO } from './protocol.js';

export { NetError, normalizeCode } from './protocol.js';

const BEAT = 1000;          // 每秒一次心跳
const SILENT = 5000;        // 這麼久沒聽到對方，就當作斷線
const FROZEN = 3000;        // 計時器停超過這麼久＝自己剛從背景回來，先別怪對方
const OPEN_TIMEOUT = 15000;
const RETRY_FOR = 45000;    // 房主把手機切去傳邀請連結時，給他一點時間回來
const LAGGY = 64 * 1024;    // lossy 訊息：對方塞車超過這個量就先不送

const wait = ms => new Promise(r => setTimeout(r, ms));
const call = (fn, ...a) => { try { return fn?.(...a); } catch (e) { console.error(e); } };

// STUN：告訴手機自己在網路上的位址，兩邊才找得到對方。一家掛掉還有另一家。
// TURN（轉送站）：兩邊都直連不了時才需要，例如公司網路、部分 4G。PeerJS 送的那組作者說 2024 年初就停了，留著只是萬一復活；
// 要真的補上得有人申請帳號，把 { urls, username, credential } 加進來就好。
const ICE = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
  { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
];
function peerOptions() {
  const custom = peerServerFrom(globalThis.location?.search);
  return { debug: 0, config: { iceServers: ICE, sdpSemantics: 'unified-plan' }, ...(custom || {}) };
}

/** 建一個 Peer，等到牽線伺服器說好。 */
function openPeer(id, timeout) {
  return new Promise((resolve, reject) => {
    // 有些 App 的內建瀏覽器、iPhone 的「封閉模式」整個沒有 WebRTC
    if (typeof RTCPeerConnection === 'undefined') return reject(new NetError('unsupported', 'webrtc'));
    let done = false;
    const peer = new Peer(id, peerOptions());
    const fail = (code, detail) => { if (done) return; done = true; clearTimeout(timer); peer.destroy(); reject(new NetError(code, detail)); };
    const timer = setTimeout(() => fail('timeout', 'signal'), timeout);
    peer.on('open', () => { if (done) return; done = true; clearTimeout(timer); resolve(peer); });
    peer.on('error', e => fail(errorCode(e.type), e.type));
  });
}

/** 包住一條 DataConnection：切包、壅塞判斷、忽略壞資料。 */
function link(conn, onMsg, onClose, maxChars) {
  const feed = decoder(maxChars);
  let ice = '', closed = false;
  const end = () => { if (closed) return; closed = true; onClose({ iceFailed: ice === 'failed' || ice === 'disconnected' }); };
  conn.on('iceStateChanged', s => { ice = s; });
  conn.on('data', d => { const o = feed(d); if (o && !closed) onMsg(o); });
  conn.on('close', end);
  conn.on('error', () => {}); // 後面一定會接 close 或逾時
  const pk = packer();
  return {
    slim: false, // 對方看得懂「只送差異」才打開（舊版網頁還在快取裡的人看不懂）
    send(obj, lossy) {
      if (closed || !conn.open) return false;
      if (lossy && (conn.dataChannel?.bufferedAmount || 0) + (conn.bufferSize || 0) > LAGGY) return false;
      try { for (const f of encode(this.slim && obj.k === 'm' ? pk.pack(obj.d) : obj)) conn.send(f); return true; } catch { pk.reset(); return false; }
    },
    close() { closed = true; try { conn.close(); } catch { /* 已經關了 */ } },
  };
}

// ───────────────────────── 房主 ─────────────────────────

/**
 * 開房。回傳 { code, send, broadcast, close, kick, setLocked, peers }。
 * onJoin(pid,{name,back})：back=true 表示斷線的人回來了（同一個 pid）。
 * onLeave(pid,{left})：left=true 表示他自己按離開（位子已釋出），否則是斷線（位子保留）。
 * onState('open'|'retry'|'lost')（選用）：房主自己與牽線伺服器的狀況；retry 時已連上的人不受影響，只是新的人暫時進不來。
 */
export async function hostRoom({ onJoin, onLeave, onMsg, onState, max = RULES.maxPlayers - 1 } = {}) {
  let peer, code, netFails = 0;
  for (let i = 0; !peer; i++) {
    code = makeCode();
    try { peer = await openPeer(hostPeerId(code), OPEN_TIMEOUT); }
    catch (e) {
      if (e.detail === 'unavailable-id' && i < 10) continue; // 撞號，換一個
      if (e.code !== 'network' || ++netFails > 2) throw e;
      await wait(600);
    }
  }

  const seats = new Seats(max);
  let closed = false, lastTick = Date.now(), hiddenAt = 0, retryDelay = 1000, retryTimer = 0;

  const drop = (seat, info) => {
    if (!seat.on) return;
    seat.on = false; seat.goneAt = Date.now();
    call(onLeave, seat.pid, info);
  };
  const revive = seat => {
    if (seat.on) return;
    seat.on = true;
    call(onJoin, seat.pid, { name: seat.name, back: true });
  };

  function accept(conn) {
    let seat = null, budget = 200, budgetAt = Date.now();
    const l = link(conn, msg => {
      const now = Date.now();
      budget = Math.min(200, budget + (now - budgetAt) * 0.12); budgetAt = now;
      if (budget < 1) return; // 每秒超過 120 則就是壞掉的客戶端
      budget--;
      if (!seat) { if (msg.k === 'hello') hello(msg); return; }
      if (seat.link !== l) return;
      seat.seen = now;
      if (!seat.on) revive(seat);
      if (msg.k === 'm' && msg.d && typeof msg.d === 'object') call(onMsg, seat.pid, msg.d);
      else if (msg.k === 'bye') { l.close(); seats.release(seat.pid); drop(seat, { left: true }); }
    }, () => { clearTimeout(timer); if (seat && seat.link === l) drop(seat, { left: false }); }, 65536);
    const timer = setTimeout(() => { if (!seat) l.close(); }, 10000);
    const refuse = why => { l.send({ k: 'no', code: why }); setTimeout(() => l.close(), 500); };

    function hello(msg) {
      clearTimeout(timer);
      if (closed) return refuse('notfound');
      if ((msg.pv || 1) !== PROTO) return l.send({ k: 'no', code: 'version', pv: PROTO }), setTimeout(() => l.close(), 500);
      const token = typeof msg.token === 'string' && msg.token.length >= 8 ? msg.token.slice(0, 64) : makeToken();
      const got = seats.claim(token, cleanName(msg.name), Date.now());
      if (!got) return refuse(seats.locked ? 'playing' : 'full');
      if (got.evicted) call(onLeave, got.evicted.pid, { left: true });
      seat = got.seat;
      const old = seat.link, samePage = seat.page === msg.page;
      l.slim = msg.z === 1; seat.link = l; seat.page = msg.page; seat.seen = Date.now();
      if (old) { if (!samePage) old.send({ k: 'no', code: 'replaced' }); setTimeout(() => old.close(), 500); }
      l.send({ k: 'hi', pid: seat.pid, token, b: BUILD });
      const wasOn = seat.on; seat.on = true;
      if (!wasOn || got.back) call(onJoin, seat.pid, { name: seat.name, back: got.back });
    }
  }
  peer.on('connection', accept);

  // 牽線伺服器斷了就一直接回去（同一個 id），不影響已經連上的人。
  function reconnect() {
    clearTimeout(retryTimer);
    if (closed || peer.destroyed || !peer.disconnected) return;
    call(onState, 'retry');
    retryTimer = setTimeout(() => {
      if (closed || !peer.disconnected) return;
      try { peer.reconnect(); } catch { /* 下一輪再試 */ }
      retryDelay = Math.min(8000, retryDelay * 2);
      retryTimer = setTimeout(reconnect, 6000);
    }, retryDelay);
  }
  peer.on('disconnected', reconnect);
  peer.on('open', () => { retryDelay = 1000; clearTimeout(retryTimer); call(onState, 'open'); });
  peer.on('error', () => {});

  const beat = setInterval(() => {
    const now = Date.now();
    if (now - lastTick > FROZEN) for (const s of seats.list) s.seen = now; // 我自己剛醒
    lastTick = now;
    for (const s of seats.list) {
      s.link?.send({ k: 'p' });
      if (s.on && now - s.seen > SILENT) drop(s, { left: false }); // 通道先留著，他可能只是切去回訊息
    }
  }, BEAT);

  const onVis = () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    // iOS 切出去再回來，牽線的 WebSocket 常常是「看起來活著」的殭屍，直接重接。
    if (hiddenAt && Date.now() - hiddenAt > 8000 && !peer.disconnected) { retryDelay = 50; peer.disconnect(); }
    else if (peer.disconnected) { retryDelay = 50; reconnect(); }
  };
  const bye = () => { for (const s of seats.list) s.link?.send({ k: 'bye' }); };
  const onHide = () => { if (!closed) { bye(); shut(300); call(onState, 'lost'); } };
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('pagehide', onHide);

  function shut(delay) {
    closed = true;
    clearInterval(beat); clearTimeout(retryTimer);
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('pagehide', onHide);
    setTimeout(() => peer.destroy(), delay); // 讓最後的訊息送出去
  }

  return {
    code,
    send(pid, msg, { lossy = false } = {}) { return seats.byPid(pid)?.link?.send({ k: 'm', d: msg }, lossy) || false; },
    broadcast(msg, { lossy = false } = {}) { for (const s of seats.list) s.link?.send({ k: 'm', d: msg }, lossy); },
    close() { if (!closed) { bye(); shut(500); } },
    /** 請人離開並釋出位子 */
    kick(pid) {
      const s = seats.byPid(pid); if (!s) return;
      seats.release(pid);
      s.link?.send({ k: 'no', code: 'kicked' });
      const l = s.link; s.link = null; setTimeout(() => l?.close(), 500);
      drop(s, { left: true });
    },
    /** 遊戲開始後鎖門：只有斷線的人能回來，新的人會收到 full（detail:'playing'） */
    setLocked(v) { seats.locked = !!v; },
    peers() { return seats.list.map(s => ({ pid: s.pid, name: s.name, on: s.on })); },
  };
}

// ───────────────────────── 客人 ─────────────────────────

const store = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* 無痕模式：不能重新整理後回來，其他照常 */ } },
  del(k) { try { sessionStorage.removeItem(k); } catch { /* 同上 */ } },
};
// 分頁關掉再點同一個連結：憑證另外留一份在 localStorage，才回得到原本的位子。
// 旁邊記著「還活著」的時間：同一個瀏覽器開兩個分頁各坐各的，不會互相頂掉；原本那頁關了或被手機凍住才接手。
const SEAT = 'nmw:seat:', FREE = 5000;
const seat = {
  read(code) { try { const s = JSON.parse(localStorage.getItem(SEAT + code)); return s && Date.now() - s.at > FREE && Date.now() - s.at < 6 * 3600e3 || s && s.at === 0 ? s.token : null; } catch { return null; } },
  write(code, token, at) { try { localStorage.setItem(SEAT + code, JSON.stringify({ token, at })); } catch { /* 無痕模式 */ } },
  mine(code, token) { try { const s = JSON.parse(localStorage.getItem(SEAT + code)); return !s || s.token === token; } catch { return true; } },
  del(code) { try { localStorage.removeItem(SEAT + code); } catch { /* 同上 */ } },
  sweep() { try { for (const k of Object.keys(localStorage)) if (k.startsWith(SEAT)) { const s = JSON.parse(localStorage.getItem(k)); if (s && s.at && Date.now() - s.at > 6 * 3600e3) localStorage.removeItem(k); } } catch { /* 同上 */ } },
};
const LAST = 'nmw:last';
/** 這個分頁剛剛在哪個房間（重新整理後可以直接回去）。沒有就回傳 null。 */
export function lastRoom() { try { return JSON.parse(store.get(LAST)); } catch { return null; } }

/** 連一次：牽線 → 直連 → 打招呼 → 拿到 pid。 */
function connectOnce(code, hello, timeout) {
  return new Promise((resolve, reject) => {
    let done = false, peer = null, l = null;
    const r = { onMsg: null, onClose: null, early: [] };
    const fail = (c, detail) => { if (done) return; done = true; clearTimeout(timer); l?.close(); peer?.destroy(); reject(new NetError(c, detail)); };
    const timer = setTimeout(() => fail('timeout', peer ? 'direct' : 'signal'), timeout);
    openPeer(PREFIX + 'g-' + makeToken(), timeout).then(p => {
      if (done) { p.destroy(); return; }
      peer = p;
      peer.on('error', e => fail(errorCode(e.type), e.type));
      const conn = peer.connect(hostPeerId(code), { serialization: 'raw', reliable: true });
      l = link(conn, msg => {
        if (done && r.pid) { r.onMsg ? r.onMsg(msg) : r.early.push(msg); return; }
        if (msg.k === 'hi') {
          done = true; clearTimeout(timer);
          Object.assign(r, { pid: msg.pid, token: msg.token, build: msg.b, link: l, peer });
          setTimeout(() => { if (!peer.destroyed) peer.disconnect(); }, 8000); // 牽完線就不用再占用公用中繼
          resolve(r);
        } else if (msg.k === 'no') msg.code === 'version' ? fail('version', msg.pv > PROTO ? 'me' : 'host') : fail(msg.code === 'notfound' ? 'notfound' : 'full', msg.code);
      }, info => { if (done) r.onClose ? r.onClose(info) : (r.dead = info); else fail(info.iceFailed ? 'network' : 'notfound', 'closed'); });
      conn.on('open', () => l.send({ k: 'hello', ...hello }));
    }, e => fail(e.code, e.detail));
  });
}

/**
 * 加入房間。失敗丟 NetError，code 是 notfound｜full｜timeout｜network｜version（新舊網頁講不通，detail：me 我舊｜host 他舊）｜unsupported。
 * 回傳 { pid, code, send, close }。斷線時 send 回傳 false（不補送，畫面以房主的狀態為準）。
 * onState('lost', why)：why 是 closed（房主關了）｜kicked｜replaced（同一個人在別的分頁開了）｜gone（一直接不回來）。
 */
export async function joinRoom(rawCode, { name, token, onMsg, onState } = {}) {
  const code = normalizeCode(rawCode);
  if (!code) throw new NetError('notfound', 'format');
  if (globalThis.navigator?.onLine === false) throw new NetError('network', 'offline');
  const key = 'nmw:token:' + code, page = makeToken();
  const hello = { name: cleanName(name), token: token || store.get(key) || seat.read(code) || makeToken(), page, z: 1, pv: PROTO, b: BUILD };

  let cur;
  try { cur = await connectOnce(code, hello, OPEN_TIMEOUT); }
  catch (e) {
    if (e.code !== 'network') throw e;
    await wait(500);
    cur = await connectOnce(code, hello, OPEN_TIMEOUT); // 網路抖一下，再試一次
  }
  hello.token = cur.token;
  store.set(key, cur.token); seat.sweep();
  const claim = () => { if (state !== 'lost' && seat.mine(code, cur.token)) seat.write(code, cur.token, Date.now()); };
  const release = () => { if (state !== 'lost' && seat.mine(code, cur.token)) seat.write(code, cur.token, 0); };
  store.set(LAST, JSON.stringify({ code, name: hello.name }));

  let state = 'open', seen = Date.now(), lastTick = Date.now(), nudge = null;

  const set = (s, why) => { if (state === s || state === 'lost') return; state = s; call(onState, s, why); };
  function finish(why) {
    if (state === 'lost') return;
    clearInterval(beat);
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('online', onVis); window.removeEventListener('pagehide', release);
    const dead = cur; setTimeout(() => { dead.link.close(); dead.peer.destroy(); }, 400);
    store.del(LAST);
    if (why === 'left') state = 'lost'; else set('lost', why);
    nudge?.();
  }

  function adopt(r) {
    const old = cur; cur = r; seen = Date.now();
    if (old !== r) { old.link.close(); old.peer.destroy(); }
    const open = unpacker();
    const handle = msg => {
      if (cur !== r || state === 'lost') return;
      seen = Date.now();
      if (msg.k === 'bye') return finish('closed');
      if (msg.k === 'no') return finish(msg.code);
      set('open'); // 只是卡一下，通道自己又通了
      if (msg.k === 'm' || msg.k === 'z') { const d = open(msg); if (d && typeof d === 'object') call(onMsg, d); }
    };
    const gone = info => { if (cur === r) { r.dead = info; retry(); } };
    r.onMsg = handle; r.onClose = gone;
    for (const m of r.early.splice(0)) handle(m);
    if (r.dead) gone(r.dead);
  }

  async function retry() {
    if (state !== 'open') return;
    set('retry');
    const until = Date.now() + RETRY_FOR;
    while (state === 'retry') {
      try {
        const r = await connectOnce(code, hello, 9000);
        if (state === 'lost') { r.link.close(); r.peer.destroy(); return; }
        adopt(r); set('open'); // 就算舊通道剛好醒來也換新的，因為房主那邊已經換過去了
        return;
      } catch (e) {
        if (state !== 'retry') return;
        // 通道是對方乾淨關掉的、而且牽線伺服器也找不到他 → 房主真的走了。
        // 若只是沒聲音，多半是房主的手機在背景，再等等。
        if (e.code === 'notfound' && cur.dead && !cur.dead.iceFailed) return finish('closed');
        if (e.code === 'full' || e.code === 'version') return finish(e.code === 'full' ? e.detail : 'version');
        if (Date.now() > until) return finish('gone');
      }
      await new Promise(r => { nudge = r; setTimeout(r, 1200); });
    }
  }

  const beat = setInterval(() => {
    const now = Date.now();
    if (now - lastTick > FROZEN) seen = Math.max(seen, now - SILENT + 1800); // 剛從背景回來，給 1.8 秒看看通道還活著嗎
    lastTick = now; claim();
    cur.link.send({ k: 'p' });
    if (state === 'open' && now - seen > SILENT) retry();
  }, BEAT);
  const onVis = () => { if (document.visibilityState !== 'hidden') { cur.link.send({ k: 'p' }); nudge?.(); } };
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('online', onVis); window.addEventListener('pagehide', release);

  const odd = !!cur.build && cur.build !== BUILD;
  adopt(cur); if (!seat.mine(code, cur.token)) { /* 另一個分頁還坐著，不搶它的紀錄 */ } else claim();
  return {
    pid: cur.pid, code, odd, // odd：房主的網頁和我的不是同一版
    get state() { return state; },
    send(msg) { return state === 'open' && cur.link.send({ k: 'm', d: msg }); },
    close() { if (state === 'lost') return; cur.link.send({ k: 'bye' }); store.del(key); if (seat.mine(code, cur.token)) seat.del(code); finish('left'); },
  };
}
