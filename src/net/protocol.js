// 連線的純邏輯（不碰瀏覽器），方便用 node 測試。

/** 專屬前綴：PeerJS 公用中繼上還有別人的遊戲，不要撞到。 */
export const PREFIX = 'not-me-wang-v1-';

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
  /** code：notfound｜full｜timeout｜network */
  constructor(code, detail = '') { super(detail || code); this.name = 'NetError'; this.code = code; this.detail = detail; }
}
/** PeerJS 的錯誤種類 → 我們的 code */
export function errorCode(type) {
  return type === 'peer-unavailable' ? 'notfound' : 'network';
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
