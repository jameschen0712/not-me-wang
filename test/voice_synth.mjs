// 測試共用：合成人聲
import { SR, SVF, TAU, make, mix, noise, undb } from '../src/audio/dsp.js';
// ---- 合成測試素材 ----
export const F = { a: [800, 1250, 2500], i: [300, 2300, 3000], u: [330, 850, 2300], o: [500, 900, 2400], e: [500, 1800, 2500] };
/** 一個音節：子音氣音＋帶共振峰的母音 */
export function syllable(r, f0, sec, vowel, { h = 0.03, slope = -0.15, amp = 1 } = {}) {
  const o = make(sec + h), fs = F[vowel].map((f, i) => new SVF(f, [7, 9, 10][i])); let ph = 0;
  mix(o, noise(r, h, t => Math.sin(Math.PI * t / h) * 0.12, 3500, { q: 0.7 }), 0);
  for (let i = 0; i < sec * SR; i++) {
    const t = i / SR, u = t / sec; ph += f0 * (1 + slope * u + 0.01 * Math.sin(TAU * 5 * t)) / SR; if (ph > 1) ph -= 1;
    const g = (1 - ph) ** 3 + 0.02 * (r() - 0.5); // 聲帶脈衝
    const y = fs[0].run(g).bp + fs[1].run(g).bp * 0.6 + fs[2].run(g).bp * 0.3;
    o[i + (h * SR | 0)] += y * Math.sin(Math.PI * Math.min(1, u * 5) / 2) * Math.min(1, (1 - u) * 4) * amp;
  }
  return o;
}
export const room = (r, sec, db) => { const o = make(sec), g = undb(db) * 1.7; let lp = 0; for (let i = 0; i < o.length; i++) { lp += ((r() * 2 - 1) - lp) * 0.3; o[i] = lp * g * 2; } return o; };
export const rms = o => { let s = 0; for (const v of o) s += v * v; return Math.sqrt(s / o.length); };
export const setDb = (o, db) => { const g = undb(db) / rms(o); for (let i = 0; i < o.length; i++) o[i] *= g; return o; };
export function speech(r, f0, n, { rate = 4.2, db = -26 } = {}) {
  const o = make(n / rate + 0.5); let at = 0;
  for (let i = 0; i < n; i++) { const d = (0.7 + 0.5 * r()) / rate; mix(o, syllable(r, f0 * (0.88 + 0.28 * r()), d * 0.82, 'aiuoe'[r() * 5 | 0], { slope: -0.25 + 0.4 * r(), amp: 0.7 + 0.5 * r() }), at); at += d; }
  return setDb(o.subarray(0, (at + 0.05) * SR | 0), db);
}
