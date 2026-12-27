// 聲音合成的小零件。全是純函式：輸入參數、輸出 Float32Array，node 也能跑。
export const SR = 44100;
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const db = v => 20 * Math.log10(Math.max(1e-9, v));
export const undb = v => 10 ** (v / 20);
export const midi = n => 440 * 2 ** ((n - 69) / 12);

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const make = sec => new Float32Array(Math.max(1, Math.ceil(sec * SR)));

/** 折線：pts=[[t,v],...]，t 由小到大，中間用 smoothstep 接 */
export function curve(pts) {
  return t => {
    if (t <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [a, x] = pts[i - 1], [b, y] = pts[i]; return lerp(x, y, smooth((t - a) / (b - a || 1))); }
    return pts[pts.length - 1][1];
  };
}

/** 可以邊跑邊改頻率的濾波器（TPT state variable） */
export class SVF {
  constructor(f = 1000, q = 1) { this.a = 0; this.b = 0; this.set(f, q); }
  set(f, q) {
    const g = Math.tan(Math.PI * clamp(f, 20, SR * 0.45) / SR), k = 1 / q;
    this.k = k; this.a1 = 1 / (1 + g * (g + k)); this.a2 = g * this.a1; this.a3 = g * this.a2; return this;
  }
  run(x) {
    const v3 = x - this.b, v1 = this.a1 * this.a + this.a2 * v3, v2 = this.b + this.a2 * this.a + this.a3 * v3;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.lp = v2; this.bp = v1 * this.k; this.hp = x - this.k * v1 - v2; return this;
  }
}

/** 把 buf 疊到 out 的 at 秒處 */
export function mix(out, buf, at = 0, gain = 1) {
  const o = Math.round(at * SR), n = Math.min(buf.length, out.length - o);
  for (let i = Math.max(0, -o); i < n; i++) out[o + i] += buf[i] * gain;
  return out;
}

/** 濾波雜訊：env(t) 音量、f(t) 中心頻率、type lp|bp|hp */
export function noise(r, sec, env, f, { q = 1, type = 'bp' } = {}) {
  const o = make(sec), s = new SVF(), ff = typeof f === 'function' ? f : () => f;
  for (let i = 0; i < o.length; i++) { const t = i / SR; if (!(i & 31)) s.set(ff(t), q); o[i] = s.run(r() * 2 - 1)[type] * env(t); }
  return o;
}
/** 正弦（可滑音）：harm=[[倍率,音量,衰減倍率],...] */
export function tone(sec, f, env, harm = [[1, 1]]) {
  const o = make(sec), ff = typeof f === 'function' ? f : () => f;
  let ph = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / SR, e = env(t); ph += TAU * ff(t) / SR;
    let s = 0; for (const [m, a, d] of harm) s += Math.sin(ph * m) * a * (d ? Math.exp(-t * d) : 1);
    o[i] = s * e;
  }
  return o;
}
export const hit = (decay, attack = 0.002) => t => t < attack ? t / attack : Math.exp(-(t - attack) / decay);

/** 撥弦（Karplus-Strong，含小數延遲，音才準） */
export function pluck(r, f, sec, { damp = 0.5, bright = 0.6, loss = 0.996 } = {}) {
  const o = make(sec), period = SR / f - damp, n = Math.floor(period), frac = period - n, line = new Float32Array(n + 1);
  let lp = 0; for (let i = 0; i <= n; i++) { lp += ((r() * 2 - 1) - lp) * bright; line[i] = lp; }
  let mean = 0; for (const v of line) mean += v; mean /= line.length; for (let i = 0; i <= n; i++) line[i] -= mean;
  let p = 0, prev = 0;
  for (let i = 0; i < o.length; i++) {
    const a = line[p], b = line[(p + 1) % (n + 1)], v = lerp(b, a, frac);
    const y = loss * lerp(v, prev, damp); prev = v; o[i] = v; line[p] = y; p = (p + 1) % (n + 1);
  }
  return o;
}

/** 頭尾淡入淡出，避免喀一聲 */
export function fade(o, inS = 0.002, outS = 0.01) {
  const a = Math.min(o.length, inS * SR | 0), b = Math.min(o.length, outS * SR | 0);
  for (let i = 0; i < a; i++) o[i] *= i / a;
  for (let i = 0; i < b; i++) o[o.length - 1 - i] *= i / b;
  return o;
}

/** 響度（dB）：先濾掉手機喇叭放不出來的低音，再取最大聲的 100ms */
export function loudness(o) {
  const h = new SVF(250, 0.7), w = SR / 10 | 0; let sum = 0, best = 0; const sq = new Float32Array(o.length);
  for (let i = 0; i < o.length; i++) { const v = h.run(o[i]).hp; sq[i] = v * v; sum += sq[i]; if (i >= w) sum -= sq[i - w]; if (sum > best) best = sum; }
  return 10 * Math.log10(best / w + 1e-12);
}
export function peak(o) { let p = 0; for (const v of o) { const a = Math.abs(v); if (a > p) p = a; } return p; }

/** 調到指定響度，超過 0.9 的尖峰用軟壓收掉 */
export function level(o, targetDb) {
  const g = undb(targetDb - loudness(o));
  for (let i = 0; i < o.length; i++) { const v = o[i] * g, a = Math.abs(v); o[i] = a <= 0.6 ? v : Math.sign(v) * (0.6 + 0.32 * Math.tanh((a - 0.6) / 0.32)); }
  return o;
}
