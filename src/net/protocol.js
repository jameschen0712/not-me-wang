// 連線的純邏輯（不碰瀏覽器），方便用 node 測試。

/** 專屬前綴：PeerJS 公用中繼上還有別人的遊戲，不要撞到。 */
export const PREFIX = 'not-me-wang-v1-';
/** 協定版本：新舊網頁真的講不通時才加一（訊息格式、規則欄位改到不相容）。不同就不讓進房，請對方重新整理。沒帶版本的舊網頁當作 1 */
export const PROTO = 1;
/** 這份網頁的編號（build.mjs 依原始碼算出來）。只是不同、不一定不相容：照樣能玩，提醒一聲就好 */
export const BUILD = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev';

// 去掉 0/O、1/I/L、2/Z、5/S、8/B、U/V 這些念出來或看起來會混的字；沒有母音，也就不會湊出奇怪的單字。
const ALPHABET = 'CDFGHJKMNPQRTWXY34679';
export const CODE_LENGTH = 4;

function randomInts(n) {
  const a = new Uint32Array(n);
  globalThis.crypto.getRandomValues(a);
  return a;
}
export function makeCode() {
  return Array.from(randomInts(CODE_LENGTH), n => ALPHABET[n % ALPHABET.length]).join('');
}
export function makeToken() {
  return Array.from(randomInts(4), n => n.toString(36).padStart(7, '0')).join('');
}
/** 使用者打的房號：不分大小寫、全形半形，空白與橫線都拿掉。格式不對回傳 null。 */
export function normalizeCode(input) {
  const s = String(input ?? '').normalize('NFKC').toUpperCase().replace(/[^0-9A-Z]/g, '');
  return s.length === CODE_LENGTH && [...s].every(c => ALPHABET.includes(c)) ? s : null;
}
export const hostPeerId = code => PREFIX + code;

export function cleanName(name) {
  const s = String(name ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim();
  return [...s].slice(0, 12).join('') || '無名狗';
}

/** `?peer=host:port` 只給本機／區網測試用；不接受外部網址，免得有人用連結把玩家導去別的伺服器。 */
export function peerServerFrom(search) {
  const raw = new URLSearchParams(search || '').get('peer');
  const m = raw && /^([a-z0-9.-]+):(\d{2,5})$/i.exec(raw);
  if (!m) return null;
  const host = m[1].toLowerCase();
  const local = host === 'localhost' || host.endsWith('.local') || host.endsWith('.localhost')
    || /^(127|10)(\.\d{1,3}){3}$/.test(host) || /^192\.168(\.\d{1,3}){2}$/.test(host)
    || /^172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2}$/.test(host);
  return local ? { host, port: +m[2], path: '/', secure: false } : null;
}

export class NetError extends Error {
  /** code：notfound｜full｜timeout｜network｜version｜unsupported */
  constructor(code, detail = '') { super(detail || code); this.name = 'NetError'; this.code = code; this.detail = detail; }
}
/** PeerJS 的錯誤種類 → 我們的 code */
export function errorCode(type) {
  return type === 'peer-unavailable' ? 'notfound' : type === 'browser-incompatible' ? 'unsupported' : 'network';
}

// ---- 切包：手機瀏覽器單一訊息上限約 64KB，真相回放可能更大 ----
const PART = 12000; // 字元；中文最多 3 bytes，約 36KB
let seq = 0;
export function encode(obj) {
  const s = JSON.stringify(obj);
  if (s.length <= PART) return ['J' + s];
  const id = (seq = (seq + 1) % 1e6), n = Math.ceil(s.length / PART), out = [];
  for (let i = 0; i < n; i++) out.push(`C${id},${i},${n}|` + s.slice(i * PART, (i + 1) * PART));
  return out;
}
/** 回傳 feed(frame)：湊齊一則就回傳物件，否則 undefined。壞資料一律忽略。通道保證順序。 */
export function decoder(maxChars = 4e6) {
  let cur = null;
  const parse = s => { try { const o = JSON.parse(s); return o && typeof o === 'object' ? o : undefined; } catch { return undefined; } };
  return frame => {
    if (typeof frame !== 'string' || frame.length > PART + 64) return undefined;
    if (frame[0] === 'J') return parse(frame.slice(1));
    const m = /^C(\d+),(\d+),(\d+)\|/.exec(frame);
    if (!m) return undefined;
    const id = +m[1], i = +m[2], n = +m[3];
    if (n * PART > maxChars + PART) { cur = null; return undefined; }
    if (i === 0) cur = { id, n, parts: [] };
    if (!cur || cur.id !== id || cur.n !== n || cur.parts.length !== i) { cur = null; return undefined; }
    cur.parts.push(frame.slice(m[0].length));
    if (cur.parts.length < n) return undefined;
    const s = cur.parts.join(''); cur = null;
    return parse(s);
  };
}

// ---- 只送有變的地方：遊戲畫面每秒送十幾次，但大部分內容沒變 ----
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), box = v => v !== null && typeof v === 'object';
/** a → b 的差異；完全一樣回傳 null。{s:{鍵:新值}, d:{鍵:更深的差異}, x:[刪掉的鍵], n:陣列新長度}。a、b 必須是同類（同為物件或同為陣列） */
export function diff(a, b) {
  const out = {}; let any = false; const put = (t, k, v) => { (out[t] ||= {})[k] = v; any = true; };
  for (const k of Object.keys(b)) {
    const y = b[k];
    if (!own(a, k)) { put('s', k, y); continue; }
    const x = a[k];
    if (box(x) && box(y) && Array.isArray(x) === Array.isArray(y)) { const d = diff(x, y); if (d) put('d', k, d); }
    else if (x !== y) put('s', k, y);
  }
  if (Array.isArray(b)) { if (a.length !== b.length) { out.n = b.length; any = true; } }
  else { const x = Object.keys(a).filter(k => !own(b, k)); if (x.length) { out.x = x; any = true; } }
  return any ? out : null;
}
/** 把差異套到 a 上（直接改 a）。a 是接收端自己留的底稿，不會交給畫面。 */
export function patch(a, p) {
  if (!box(p)) return a;
  if (Array.isArray(a) && Number.isInteger(p.n) && p.n >= 0 && p.n < 1e5) a.length = p.n;
  for (const k of Array.isArray(p.x) ? p.x : []) delete a[k];
  for (const k of Object.keys(p.s || {})) if (k !== '__proto__') a[k] = p.s[k];
  for (const k of Object.keys(p.d || {})) if (own(a, k) && box(a[k])) patch(a[k], p.d[k]);
  return a;
}
const copy = o => JSON.parse(JSON.stringify(o));
/** 送出端：同一種訊息（看 d.k）第一次送全文，之後送差異。用在保證順序、不漏的通道上。 */
export function packer() {
  const base = new Map();
  return {
    pack(d) {
      if (!box(d) || typeof d.k !== 'string') return { k: 'm', d };
      const now = copy(d), old = base.get(d.k), full = { k: 'm', d: now, b: 1 };
      if (!old && base.size >= 8) return { k: 'm', d };
      base.set(d.k, now);
      if (!old) return full;
      const z = { k: 'z', t: d.k, p: diff(old, now) || {} };
      return JSON.stringify(z).length < JSON.stringify(full).length * 0.7 ? z : full;
    },
    /** 送失敗就忘掉底稿，下次重送全文 */
    reset() { base.clear(); },
  };
}
/** 接收端：回傳還原後的訊息；底稿不在就回傳 undefined */
export function unpacker() {
  const base = new Map();
  return m => {
    if (m.k === 'm') { if (m.b && box(m.d) && typeof m.d.k === 'string' && (base.has(m.d.k) || base.size < 8)) base.set(m.d.k, copy(m.d)); return m.d; }
    const old = base.get(m.t); return old ? copy(patch(old, m.p)) : undefined;
  };
}

// ---- 座位表：token 對到 pid，斷線回來坐回原位 ----
export class Seats {
  constructor(max) { this.max = max; this.list = []; this.next = 1; this.locked = false; }
  byPid(pid) { return this.list.find(s => s.pid === pid); }
  /** 回傳 {seat, back}（back＝回來的人）；坐不下回傳 null */
  claim(token, name, now) {
    const old = token && this.list.find(s => s.token === token);
    if (old) { old.name = name; return { seat: old, back: true, evicted: null }; }
    if (this.locked) return null;
    let evicted = null;
    if (this.list.length >= this.max) {
      // 大廳裡斷線很久的人不要一直占位子；開始遊戲（locked）後就保留。
      evicted = this.list.find(s => !s.on && now - s.goneAt > 15000) || null;
      if (!evicted) return null;
      this.release(evicted.pid);
    }
    const seat = { pid: 'p' + this.next++, token, name, on: false, goneAt: now };
    this.list.push(seat);
    return { seat, back: false, evicted };
  }
  release(pid) { this.list = this.list.filter(s => s.pid !== pid); }
}
