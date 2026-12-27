// 音效配方。每個都是 (亂數, 選項) → 波形，最後統一調整響度。
import { SR, SVF, clamp, curve, fade, hit, level, make, mix, noise, rng, smooth, tone } from './dsp.js';
import { OWNER } from './owner.js';

const sweep = (a, b, sec) => t => a * (b / a) ** clamp(t / sec);
const seq = (sec, ...parts) => { const o = make(sec); for (const [at, b, g = 1] of parts) mix(o, b, at, g); return o; };
/** 顆粒：一堆小碎裂聲 */
function grains(r, sec, n, { f = [900, 4000], q = 6, len = 0.012, amp = () => 1 }) {
  const o = make(sec + 0.05);
  for (let i = 0; i < n; i++) { const at = r() * sec, d = len * (0.5 + r()); mix(o, noise(r, d * 5, hit(d, 0.0008), f[0] * (f[1] / f[0]) ** r(), { q }), at, amp(at / sec) * (0.3 + 0.7 * r())); }
  return o;
}
const thud = (f, d) => tone(d * 5, sweep(f * 1.9, f, 0.05), hit(d, 0.003), [[1, 1], [2.1, 0.5, 14], [3.3, 0.3, 24]]);
const bell = (f, d, sec) => tone(sec, f, hit(d, 0.002), [[1, 1], [2.76, 0.45, 6], [5.4, 0.22, 14], [0.5, 0.15]]);
const brass = (sec, f, env, bright = 1) => tone(sec, f, env, [1, 2, 3, 4, 5, 6, 7].map(k => [k, (k < 3 ? 1 : bright) / k]));
const swell = (a, b) => t => t < a ? t / a : Math.max(0, 1 - (t - a) / b);

/** 啾啾玩具：lv 0 清亮 → 3 沙啞、走音、漏氣 */
function squeak(r, d, lv, mul = 1) {
  const f = [1250, 1130, 960, 740][clamp(lv, 0, 3)] * mul, sick = clamp(lv, 0, 3) / 3, c = curve([[0, f * 0.7], [0.2, f * 1.25], [0.6, f * (1.1 - 0.25 * sick)], [1, f * (0.8 - 0.3 * sick)]]);
  const o = tone(d, t => c(t / d) * (1 + sick * 0.10 * Math.sin(t * 210) + sick * 0.06 * Math.sin(t * 67)), t => Math.min(1, t / 0.008) * Math.min(1, (d - t) / 0.03) * (1 - sick * 0.55 * Math.abs(Math.sin(t * 95))), [[1, 1], [2, 0.55], [3, 0.4], [4, 0.2]]);
  return mix(o, noise(r, d, t => Math.sin(Math.PI * t / d), f * 2, { q: 1.2 }), 0, 0.08 + 0.5 * sick);
}
// ---- 啃咬：看材質 ----
const CHEW = {
  cloth: r => seq(0.34, [0, noise(r, 0.13, t => Math.sin(Math.PI * t / 0.13) * (0.5 + 0.5 * Math.abs(Math.sin(t * 190))), sweep(900, 2300, 0.13), { q: 1.6 })],
    [0.15, noise(r, 0.15, t => Math.sin(Math.PI * t / 0.15) * (0.4 + 0.6 * Math.abs(Math.sin(t * 150))), sweep(2000, 700, 0.15), { q: 1.6 }), 0.8], [0.01, thud(150, 0.03), 0.5]),
  paper: r => seq(0.34, [0, grains(r, 0.14, 26, { f: [2500, 8500], q: 3, len: 0.004 })], [0.12, noise(r, 0.17, t => (t / 0.17) ** 0.5 * (r() < 0.6 ? 1 : 0.2) * (1 - t / 0.17), sweep(2600, 5600, 0.17), { q: 1.2 }), 0.7]),
  wood: r => seq(0.3, [0, grains(r, 0.05, 6, { f: [700, 2600], q: 9, len: 0.010 })], [0.12, grains(r, 0.07, 9, { f: [900, 3300], q: 8, len: 0.008 })], [0, thud(210, 0.025), 0.35], [0.12, thud(180, 0.025), 0.3]),
  leather: r => seq(0.34, [0, tone(0.13, t => 300 + 260 * Math.sin(t * 24) + 20 * Math.sin(t * 700), t => Math.sin(Math.PI * t / 0.13), [[1, 1], [2, 0.5], [3, 0.4], [5, 0.2]]), 0.5],
    [0.02, noise(r, 0.12, t => Math.sin(Math.PI * t / 0.12), 1400, { q: 2 }), 0.6], [0.17, noise(r, 0.13, t => Math.sin(Math.PI * t / 0.13) * (0.5 + 0.5 * Math.sin(t * 260)), 1000, { q: 2 }), 0.8]),
  wet: r => seq(0.34, ...[0, 0.11, 0.2].map((at, i) => [at, tone(0.07, sweep(280 + 80 * i, 1100 + r() * 500, 0.06), t => Math.sin(Math.PI * t / 0.07) ** 2, [[1, 1], [2, 0.3]]), 0.8]), [0, noise(r, 0.3, t => Math.abs(Math.sin(t * 30)) * (1 - t / 0.3), t => 700 + 900 * Math.abs(Math.sin(t * 30)), { q: 2.5 }), 0.7]),
  leaf: r => seq(0.34, [0, noise(r, 0.12, swell(0.03, 0.09), sweep(3000, 6000, 0.12), { q: 1 }), 0.8], [0.13, grains(r, 0.1, 10, { f: [1500, 5000], q: 7, len: 0.005 })], [0.13, thud(260, 0.02), 0.25]),
  // 保麗龍：沙沙一把 + 高高的吱吱摩擦
  foam: r => { const o = seq(0.36, [0, grains(r, 0.3, 34, { f: [1800, 5200], q: 4, len: 0.004 }), 0.8]); for (const at of [0.03, 0.16, 0.25]) { const f = 1500 + 900 * r(), d = 0.05 + 0.04 * r(); mix(o, tone(d, t => f * (1 + 0.35 * t / d) + 90 * Math.sin(t * 900), t => Math.sin(Math.PI * t / d) * (0.4 + 0.6 * Math.abs(Math.sin(t * 420))), [[1, 1], [2, 0.5], [3, 0.3]]), at, 0.45); } return o; },
  // 垃圾桶：哐啷 + 廚餘咕啾
  metal: r => { const f = 520 + 160 * r(); return seq(0.42, [0, tone(0.4, f, hit(0.07, 0.001), [[1, 1], [1.58, 0.8, 4], [2.41, 0.7, 9], [3.37, 0.5, 14], [4.9, 0.3, 24]])], [0.07, tone(0.3, f * 1.19, hit(0.035, 0.001), [[1, 1], [1.58, 0.7, 8], [2.41, 0.5, 16]]), 0.5], [0, noise(r, 0.05, hit(0.008, 0.0006), 2600, { q: 1 }), 0.7], [0.17, CHEW.wet(r).subarray(0, SR * 0.2 | 0), 0.9]); },
  // 麵粉袋：噗、噗，悶的
  puff: r => seq(0.36, ...[0, 0.17].map((at, i) => [at, noise(r, 0.15, t => Math.min(1, t / 0.008) * Math.exp(-t * 26), sweep(900 - 150 * i, 430, 0.12), { q: 0.8 }), 1 - 0.2 * i]), [0, thud(190, 0.03), 0.4], [0.05, noise(r, 0.28, t => Math.sin(Math.PI * t / 0.28), 2600, { q: 0.7 }), 0.10]),
  // 皮鞋：咬住一扯，皮革「嘰——」
  hide: r => { const d = 0.26, f = 240 + 50 * r(); return seq(0.38, [0.02, tone(d, t => f + 330 * (t / d) ** 2 + 35 * Math.sin(t * 130), t => Math.min(1, t / 0.03) * Math.min(1, (d - t) / 0.02) * (0.35 + 0.65 * Math.abs(Math.sin(t * 170))), [[1, 0.7], [2, 1], [3, 0.9], [4, 0.6], [5, 0.5], [7, 0.3]]), 0.6], [0, noise(r, 0.04, hit(0.009), 1300, { q: 1.5 }), 0.8], [0.29, noise(r, 0.05, hit(0.008, 0.0006), 1900, { q: 1 }), 0.9]); },
  // 布偶熊：肚子裡的啾啾玩具，越咬越走音
  toy: (r, o) => seq(0.42, [0, squeak(r, 0.13, o.level | 0)], [0.17, squeak(r, 0.17, o.level | 0, 0.82), 0.8], [0, noise(r, 0.12, t => Math.sin(Math.PI * t / 0.12), 1000, { q: 1.4 }), 0.25]),
};
const MAT = { sofa: 'cloth', pillow: 'cloth', slipper: 'leather', cake: 'wet', plant: 'leaf', paper: 'paper', beanbag: 'foam', chair: 'wood', trash: 'metal', flour: 'puff', shoe: 'hide', bear: 'toy' };
const matOf = o => CHEW[o.mat] ? o.mat : MAT[o.obj || o.objId] || MAT[o.mat] || 'cloth';

/** 有音高的材質，自己的麥克風可能誤認成人聲，播的時候要提高門檻 */
export const tonalChew = o => ['toy', 'hide', 'leather', 'foam'].includes(matOf(o || {}));

// ---- 東西壞掉 ----
const debris = (r, sec, lo, hi) => grains(r, sec, 22, { f: [lo, hi], q: 9, len: 0.012, amp: u => (1 - u) ** 1.5 });
const rip = (r, sec, a, b) => noise(r, sec, t => (0.35 + 0.65 * Math.abs(Math.sin(t * 160 + 9 * Math.sin(t * 31)))) * Math.min(1, t / 0.01) * (1 - t / sec) ** 0.4, sweep(a, b, sec), { q: 1.3 });
const boing = (f, sec) => tone(sec, t => f * (1 + 0.22 * Math.sin(t * 72) * Math.exp(-t * 5)), hit(sec / 4), [[1, 1], [2, 0.5], [3.02, 0.35], [4.1, 0.15]]);
const BREAK = {
  cloth: r => seq(0.95, [0, rip(r, 0.32, 900, 3200)], [0.3, noise(r, 0.3, swell(0.02, 0.28), sweep(1400, 400, 0.3), { q: 0.8 }), 0.7], [0.3, boing(310, 0.6), 0.35], [0.3, thud(120, 0.06), 0.8]),
  paper: r => seq(0.8, [0, rip(r, 0.42, 2200, 6000)], [0.36, debris(r, 0.35, 2500, 8000), 0.8]),
  leather: r => seq(0.75, [0, rip(r, 0.2, 700, 2000)], [0.2, noise(r, 0.05, hit(0.012), 1700, { q: 1 }), 1.2], [0.2, boing(210, 0.5), 0.6]),
  wet: r => seq(0.8, [0, noise(r, 0.35, swell(0.012, 0.33), sweep(1900, 350, 0.3), { q: 1.4 })], [0, thud(130, 0.07), 1], ...[0.22, 0.34, 0.5].map(at => [at, tone(0.06, sweep(380, 1300, 0.05), t => Math.sin(Math.PI * t / 0.06), [[1, 1]]), 0.4])),
  leaf: r => seq(1.0, [0, noise(r, 0.08, hit(0.015), 3200, { q: 0.8 })], [0, bell(1300, 0.05, 0.3), 0.5], [0.01, thud(170, 0.05), 0.8], [0.03, debris(r, 0.6, 1600, 6500), 1]),
};
Object.assign(BREAK, {
  wood:  r => seq(0.85, [0, noise(r, 0.09, hit(0.013, 0.0006), 1500, { q: 0.8 }), 1.3], [0.02, tone(0.16, t => 640 - 900 * t, hit(0.03, 0.001), [[1, 1], [2.3, 0.6], [3.7, 0.4]]), 0.7], [0.02, grains(r, 0.16, 14, { f: [900, 3600], q: 9, len: 0.010 }), 1], [0.28, tone(0.12, 520, hit(0.022, 0.001), [[1, 1], [2.6, 0.5, 30]]), 0.6], [0.41, tone(0.12, 610, hit(0.02, 0.001), [[1, 1], [2.6, 0.5, 30]]), 0.4]),
  foam:  r => seq(1.0, [0, rip(r, 0.2, 1000, 3000)], [0.16, noise(r, 0.75, t => Math.min(1, t / 0.03) * Math.exp(-t * 3.6) * (0.5 + 0.5 * r()), sweep(5200, 2600, 0.7), { q: 0.7 }), 0.9], [0.16, grains(r, 0.7, 40, { f: [1800, 4800], q: 7, len: 0.004, amp: u => 1 - u }), 0.7]),
  metal: r => { const o = make(1.35); for (const [at, f, g] of [[0, 480, 1], [0.13, 610, 0.7], [0.24, 540, 0.55], [0.33, 660, 0.4], [0.40, 590, 0.3], [0.45, 630, 0.25], [0.49, 600, 0.2]]) mix(o, tone(0.6, f, hit(0.10, 0.001), [[1, 1], [1.58, 0.8, 4], [2.41, 0.7, 8], [3.37, 0.5, 12], [4.9, 0.35, 20]]), at, g); mix(o, noise(r, 0.08, hit(0.015, 0.0006), 2400, { q: 0.7 }), 0, 1.1); return mix(o, BREAK.wet(r), 0.55, 0.45); },
  puff:  r => seq(1.0, [0, thud(170, 0.05), 0.7], [0, noise(r, 0.3, t => Math.min(1, t / 0.006) * Math.exp(-t * 13), sweep(1100, 420, 0.2), { q: 0.7 }), 1.4], [0.06, noise(r, 0.85, t => Math.sin(Math.PI * (t / 0.85) ** 0.4), sweep(3200, 1500, 0.8), { q: 0.6 }), 0.28]),
  hide:  r => seq(0.8, [0, CHEW.hide(r).subarray(0, SR * 0.27 | 0), 0.8], [0.27, rip(r, 0.2, 800, 2400), 1], [0.45, noise(r, 0.05, hit(0.011, 0.0006), 1500, { q: 0.8 }), 1.2], [0.45, boing(330, 0.3), 0.35]),
  toy:   r => seq(1.25, [0, rip(r, 0.25, 900, 3000), 0.8], [0.27, tone(0.85, t => 1300 * Math.exp(-t * 1.5) * (1 + 0.05 * Math.sin(t * (70 - 45 * t))), t => Math.min(1, t / 0.01) * Math.min(1, (0.85 - t) / 0.3) * (0.55 + 0.45 * Math.abs(Math.sin(t * (75 - 40 * t)))), [[1, 1], [2, 0.5], [3, 0.35]]), 0.6]), // 吱——咿——呃……
});

const meow = r => { const f = curve([[0, 520], [0.12, 760], [0.3, 700], [0.55, 430]]); return tone(0.55, t => f(t) * (1 + 0.015 * Math.sin(t * 60)), t => Math.min(1, t / 0.05) * Math.min(1, (0.55 - t) / 0.2), [[1, 0.6], [2, 1], [3, 0.7], [4, 0.35], [5, 0.15]]); };
const roll = (r, sec, dens = 24) => { const o = make(sec + 0.15), n = Math.round(sec * dens); for (let i = 0; i < n; i++) { const u = i / n; mix(o, noise(r, 0.09, hit(0.022, 0.001), 1900, { q: 0.7 }), i / dens + r() * 0.004, 0.35 + 0.65 * u * u); mix(o, thud(175, 0.018), i / dens, 0.2 + 0.4 * u); } return o; };
const rollDur = o => Math.round(clamp(+o.dur || 1.5, 0.6, 5) * 20) / 20;
/** 小提琴：notes=[[開始,Hz,長度]]，一弓拉到底，音跟音之間用滑的 */
function violin(r, notes, sec) {
  const o = make(sec), body = [new SVF(480, 3), new SVF(1150, 3), new SVF(2700, 2.2)], end = notes[notes.length - 1][0] + notes[notes.length - 1][2]; let ph = 0, k = 0, f = notes[0][1];
  for (let i = 0; i < o.length; i++) {
    const t = i / SR; while (k < notes.length - 1 && t >= notes[k + 1][0]) k++;
    f += (notes[k][1] - f) * 0.0009; const on = t - notes[k][0], fall = k === notes.length - 1 ? Math.max(0, on - 0.55) : 0;
    ph += f * (1 - 0.13 * fall * fall) * (1 + 0.013 * smooth(on * 6) * Math.sin(37 * t)) / SR; ph -= ph | 0;
    const x = (2 * ph - 1) + (r() - 0.5) * 0.16, y = body[0].run(x).bp + body[1].run(x).bp * 0.8 + body[2].run(x).bp * 0.45;
    o[i] = y * Math.min(1, t / 0.06) * clamp((end - t) / 0.45) * (0.72 + 0.28 * smooth(on * 7));
  }
  const d = SR * 0.13 | 0; for (let i = d; i < o.length; i++) o[i] += o[i - d] * 0.22; return o;
}
const cymbal = (r, sec) => { const o = noise(r, sec, hit(sec / 4, 0.003), 7500, { q: 0.5 }); return mix(o, tone(sec, 1, hit(sec / 5), [3170, 4230, 5410, 6890].map(f => [f, 0.1])), 0, 0.35); };
const chime = (notes, gap, d) => seq(notes.length * gap + d * 4, ...notes.map((f, i) => [i * gap, bell(f, d, d * 4), 0.8]));

// [配方, 目標響度 dB, 變化數]
export const SFX = {
  // 拆家
  chew:    [(r, o) => CHEW[matOf(o)](r, o), -21, 5],
  level:   [(r, o) => seq(0.42, [0, noise(r, 0.05, hit(0.010, 0.0008), 2300, { q: 0.7 })], [0.085, noise(r, 0.06, hit(0.014), 900, { q: 1 }), 0.8], [0.085, thud(160, 0.035), 0.9], [0.17, bell([740, 880, 1109, 1480][clamp(o.level | 0, 0, 3)], 0.05, 0.22), 0.45]), -15.5, 2],
  break:   [(r, o) => BREAK[matOf(o)](r, o), -14.5, 2],
  crash:   [r => BREAK.leaf(r), -14.5, 2],
  rub:     [r => seq(0.4, [0, noise(r, 0.17, t => Math.sin(Math.PI * t / 0.17), sweep(700, 2400, 0.17), { q: 1.5 })], [0.17, noise(r, 0.19, t => Math.sin(Math.PI * t / 0.19), sweep(2500, 800, 0.19), { q: 1.5 }), 0.9], [0.28, tone(0.09, sweep(900, 1500, 0.09), t => Math.sin(Math.PI * t / 0.09), [[1, 1]]), 0.22]), -18, 3],
  taken:   [r => seq(0.4, [0, tone(0.12, sweep(620, 310, 0.12), hit(0.06), [[1, 1], [2, 0.4]])], [0.12, tone(0.2, sweep(420, 210, 0.16), hit(0.08), [[1, 1], [2, 0.4]])]), -18, 1],
  step:    [r => seq(0.16, [0, thud(150 + 40 * r(), 0.018), 0.8], [0.012, noise(r, 0.03, hit(0.005), 1500 + 900 * r(), { q: 2 }), 0.5]), -27, 4],
  noise:   [r => seq(0.6, [0, thud(140 + 60 * r(), 0.05)], [0.01, noise(r, 0.2, hit(0.05, 0.004), 480, { q: 0.8 }), 1], [0.17 + 0.05 * r(), thud(190, 0.03), 0.5], [0.24, noise(r, 0.2, swell(0.05, 0.12), 700, { q: 1.5 }), 0.4]), -19, 3],
  meow:    [meow, -18, 1],
  catBreak:[r => seq(1.75, [0, noise(r, 0.34, t => Math.min(1, t / 0.1) * (0.5 + 0.5 * Math.abs(Math.sin(t * 95))) * (t < 0.33 ? 1 : 0), sweep(700, 1100, 0.34), { q: 5 }), 0.35], // 慢慢推……停一下……
    [0.56, noise(r, 0.12, hit(0.02, 0.001), 3600, { q: 0.6 }), 1.2], [0.56, bell(1750, 0.06, 0.4), 0.5], [0.57, bell(2430, 0.05, 0.4), 0.4], [0.56, thud(150, 0.05), 0.7], [0.58, debris(r, 0.55, 2200, 7500), 1.1], [1.18, meow(r), 0.28]), -15.5, 2],
  // 監視器
  camWarn: [() => seq(0.62, [0, tone(0.12, 1180, t => Math.min(1, t / 0.004) * Math.min(1, (0.12 - t) / 0.01), [[1, 1], [3, 0.22]])], [0.3, tone(0.2, 1180, t => Math.min(1, t / 0.004) * Math.min(1, (0.2 - t) / 0.01), [[1, 1], [3, 0.22]])]), -17.5, 1],
  shutter: [r => seq(0.4, [0, noise(r, 0.02, hit(0.004, 0.0005), 3800, { q: 0.8 })], [0.0, thud(320, 0.008), 0.5], [0.075, noise(r, 0.03, hit(0.007, 0.0005), 2300, { q: 0.8 }), 0.9], [0.11, tone(0.2, sweep(420, 620, 0.2), t => 0.3 * Math.min(1, t / 0.02) * Math.min(1, (0.2 - t) / 0.03), [[1, 1], [2, 0.6], [3, 0.5]]), 0.4]), -16.5, 1],
  // 主人回家
  keys:    [r => { const o = make(1.3); for (let i = 0; i < 17; i++) { const at = i < 9 ? i * 0.055 + r() * 0.03 : 0.72 + (i - 9) * 0.045 + r() * 0.03, f = 2300 + r() * 3300; mix(o, tone(0.22, f, hit(0.03 + r() * 0.03, 0.0008), [[1, 1], [1.51, 0.6, 20], [2.33, 0.35, 40]]), at, 0.3 + 0.7 * r()); } return mix(o, noise(r, 0.05, hit(0.008), 1500, { q: 2 }), 1.12, 0.9); }, -17, 2],
  // 敲門：叩、叩……咚！中間故意停半拍，讓狗嚇到兩次
  knock:   [r => { const o = make(1.15); for (const [at, g, f] of [[0, 0.7, 340], [0.2, 0.8, 330], [0.52, 1.15, 285]]) { mix(o, tone(0.3, sweep(f * 1.35, f, 0.02), hit(0.04, 0.001), [[1, 1], [1.62, 0.7, 8], [2.7, 0.5, 18], [4.3, 0.3, 40]]), at, g); mix(o, noise(r, 0.05, hit(0.008, 0.0006), 1500, { q: 0.8 }), at, 0.9 * g); } const d = SR * 0.071 | 0; for (let i = d; i < o.length; i++) o[i] += o[i - d] * 0.22; return o; }, -14.5, 2],
  // 吞口水：嘴巴「嗒」→ 喉嚨往下「咕」→ 彈回來「嘟」
  gulp:    [r => seq(0.62, [0, noise(r, 0.02, hit(0.003, 0.0004), 2300, { q: 2 }), 0.6], [0.09, tone(0.15, t => 760 - 2900 * t, t => Math.sin(Math.PI * t / 0.15) ** 0.7, [[1, 1], [2, 0.5], [3, 0.25]])], [0.25, tone(0.12, sweep(300, 820, 0.09), t => Math.sin(Math.PI * t / 0.12), [[1, 1], [2, 0.4]]), 0.9], [0.38, noise(r, 0.2, t => Math.sin(Math.PI * t / 0.2), 1300, { q: 1.5 }), 0.12]), -17, 2],
  door:    [r => seq(1.25, [0, noise(r, 0.04, hit(0.007), 1900, { q: 2 })], [0.0, thud(260, 0.02), 0.7], [0.12, tone(0.62, t => 210 + 170 * t + 26 * Math.sin(t * 17) + 7 * Math.sin(t * 43), t => Math.min(1, t / 0.08) * Math.min(1, (0.62 - t) / 0.15) * (0.45 + 0.55 * Math.abs(Math.sin(t * 41))), [[1, 1], [2, 0.8], [3, 0.7], [4, 0.5], [6, 0.35], [8, 0.2]]), 0.3],
    [0.86, thud(105, 0.08), 1.3], [0.86, noise(r, 0.08, hit(0.018), 900, { q: 0.8 }), 0.9]), -16.5, 1],
  // 審問
  ask:     [r => { const o = seq(1.5, [0, tone(1.4, sweep(150, 74, 0.12), hit(0.32, 0.003), [[1, 1], [2, 0.9, 1.5], [3, 0.75, 2.5], [4.2, 0.45, 4], [6.1, 0.25, 8]])], [0, noise(r, 0.09, hit(0.018), 750, { q: 0.7 }), 0.9]); const d = SR * 0.083 | 0; for (let i = d; i < o.length; i++) o[i] += o[i - d] * 0.26; return o; }, -13, 1],
  // 鼓聲越來越急 → 突然停住、全場屏息 pause 秒 → dur 秒整，剛好接揭曉的聲音
  drumroll:[(r, o) => { const d = rollDur(o), p = Math.min(d * 0.35, o.pause ?? 0.4), out = make(d + 0.02), b = roll(r, d - p); mix(out, b.subarray(0, (d - p) * SR | 0), 0); mix(out, seq(0.12, [0, noise(r, 0.05, hit(0.012, 0.0006), 1500, { q: 0.7 }), 1], [0, tone(0.1, 330, hit(0.02), [[1, 1], [2.1, 0.5]]), 0.8]), d - p, 1.1); return out; }, -17, 1],
  // 綜藝節目的「噹！」：大鐘＋管弦重擊，一出手就到頂
  reveal:  [r => { const o = make(1.9); for (const [f, g, k] of [[523, 1, 2.6], [1046, 0.8, 3.2], [1244, 0.55, 3.6], [1568, 0.5, 4], [2093, 0.35, 5], [2790, 0.28, 7], [3730, 0.16, 10]]) mix(o, tone(1.85, t => f * (1 + 0.0015 * Math.sin(t * 33)), t => Math.min(1, t / 0.0015) * Math.exp(-t * k), [[1, 1], [1.004, 0.5]]), 0, 0.42 * g);
    for (const f of [262, 311, 392, 466]) mix(o, brass(0.32, f, t => Math.min(1, t / 0.008) * Math.min(1, (0.32 - t) / 0.05) * Math.exp(-t * 5), 1.2), 0, 0.26); mix(o, noise(r, 0.12, hit(0.02, 0.0006), 1800, { q: 0.6 }), 0, 0.9); mix(o, thud(150, 0.09), 0, 0.7); return mix(o, cymbal(r, 1.1), 0, 0.3); }, -14, 1],
  // 結果
  caught:  [(r, o, v) => { const n = v % 2 ? [[0, 0.13, 392], [0.15, 0.13, 392], [0.3, 0.2, 311], [0.53, 0.7, 294]] : [[0, 0.2, 370], [0.23, 0.2, 349], [0.46, 0.75, 330]]; return seq(1.3, ...n.map(([at, l, f], i) => [at, brass(l, t => f * (i < n.length - 1 ? 1 : 1 - 0.09 * t + 0.03 * Math.sin(t * 34)), t => Math.min(1, t / 0.02) * Math.min(1, (l - t) / 0.06) * (0.6 + 0.4 * Math.abs(Math.cos(t * (i < n.length - 1 ? 14 : 17)))), 1.2)])); }, -16, 2],
  // 被冤枉：悲情小提琴一小句，滑音滑到底
  wronged: [(r, o, v) => violin(r, [
    [[0, 659, 0.34], [0.34, 698, 0.30], [0.64, 659, 0.30], [0.94, 523, 0.36], [1.30, 494, 0.32], [1.62, 440, 1.1]],
    [[0, 880, 0.55], [0.55, 831, 0.28], [0.83, 698, 0.30], [1.13, 659, 0.95]],
    [[0, 440, 0.24], [0.24, 523, 0.24], [0.48, 659, 0.62], [1.10, 622, 0.26], [1.36, 587, 0.95]]][v % 3], [2.75, 2.15, 2.4][v % 3]), -16.5, 3],
  safe:    [r => seq(0.95, [0, bell(784, 0.07, 0.3)], [0.09, bell(988, 0.07, 0.3)], [0.18, bell(1319, 0.13, 0.6)], [0.42, noise(r, 0.42, t => Math.sin(Math.PI * t / 0.42) ** 1.5, sweep(1700, 700, 0.42), { q: 2 }), 0.45]), -16.5, 1],
  treat:   [() => seq(0.75, [0, bell(1568, 0.11, 0.6)], [0.07, bell(2093, 0.13, 0.65)]), -18, 1],
  lose:    [() => chime([523, 466, 392], 0.13, 0.09), -18, 1],
  win:     [r => { const F = [[0, 523, 0.14], [0.15, 523, 0.14], [0.3, 523, 0.14], [0.45, 698, 0.36], [0.85, 587, 0.17], [1.04, 698, 0.9]], o = make(2.4); for (const [at, f, l] of F) for (const [m, g] of [[1, 1], [1.26, 0.6], [0.5, 0.5]]) mix(o, brass(l, f * m, t => Math.min(1, t / 0.015) * Math.min(1, (l - t) / 0.05) * (0.7 + 0.3 * Math.exp(-t * 8)), 0.9), at, 0.4 * g); mix(o, cymbal(r, 1.3), 1.04, 0.5); return mix(o, chime([1047, 1397, 1760, 2093], 0.07, 0.1), 1.1, 0.5); }, -14.5, 1],
  cone:    [r => seq(0.4, [0, noise(r, 0.13, t => (t / 0.13) ** 2, sweep(500, 1200, 0.13), { q: 3 }), 0.25], [0.13, tone(0.11, sweep(210, 1150, 0.055), hit(0.035, 0.002), [[1, 1], [2, 0.35]]), 1.2], [0.13, noise(r, 0.02, hit(0.003, 0.0004), 2000, { q: 1 }), 0.6]), -15.5, 1],
  // 介面
  tap:     [r => seq(0.09, [0, tone(0.08, sweep(520, 340, 0.04), hit(0.016, 0.001), [[1, 1], [2, 0.3]])], [0, noise(r, 0.01, hit(0.002, 0.0004), 2600, { q: 1 }), 0.25]), -23, 1],
  grab:    [() => tone(0.13, sweep(380, 760, 0.07), hit(0.035, 0.002), [[1, 1], [2, 0.25]]), -20, 1],
  drop:    [() => tone(0.15, sweep(620, 270, 0.09), hit(0.04, 0.002), [[1, 1], [2, 0.25]]), -20, 1],
  deny:    [() => seq(0.3, ...[0, 0.12].map(at => [at, tone(0.1, 196, t => Math.min(1, t / 0.005) * Math.min(1, (0.1 - t) / 0.03), [[1, 1], [2, 0.7], [3, 0.5], [4, 0.25]])])), -20, 1],
  tick:    [(r, o) => tone(0.09, o.last ? 1320 : 880, hit(0.014, 0.0008), [[1, 1], [2.7, 0.4, 60]]), -20, 1],
  point:   [() => seq(0.16, [0, tone(0.14, sweep(560, 930, 0.05), hit(0.032, 0.002), [[1, 1], [2, 0.3], [3, 0.12]])]), -19, 1],
  stamp:   [r => seq(0.3, [0, thud(190, 0.035), 1], [0.002, noise(r, 0.05, hit(0.012, 0.0006), 1100, { q: 0.8 }), 1.4], [0.13, noise(r, 0.06, t => Math.sin(Math.PI * t / 0.06), 2400, { q: 2 }), 0.18]), -16.5, 2],
  notify:  [() => seq(0.5, [0, bell(1175, 0.06, 0.3)], [0.1, bell(1480, 0.09, 0.4)]), -20, 1],
  tape:    [r => { const o = make(0.75); let ph = 0; for (let i = 0; i < 0.6 * SR; i++) { const t = i / SR, f = 500 + 1500 * (t / 0.6) + 420 * Math.sin(t * 95) + 240 * Math.sin(t * 171); ph += f / SR; o[i] = (Math.sin(ph * 6.283) + 0.4 * Math.sin(ph * 12.57)) * Math.min(1, t / 0.03) * (0.5 + 0.5 * Math.abs(Math.sin(t * 61))) * 0.5; } mix(o, noise(r, 0.6, t => 0.5 * Math.min(1, t / 0.05), 2600, { q: 1 }), 0, 0.5); return mix(mix(o, noise(r, 0.05, hit(0.008, 0.0005), 1800, { q: 1 }), 0.62, 1.6), thud(240, 0.015), 0.62, 1); }, -19, 1],
  // 尾巴甩一下：很輕；音高跟音量由 amp 決定（見 wagOpts）
  wag:     [r => noise(r, 0.15, t => Math.sin(Math.PI * t / 0.15) ** 1.6, t => 750 + 1150 * Math.sin(Math.PI * t / 0.15), { q: 2.6 }), -27, 3],
  whoosh:  [r => noise(r, 0.38, t => Math.sin(Math.PI * t / 0.38) ** 1.5, t => 500 + 1900 * Math.sin(Math.PI * t / 0.38), { q: 1.3 }), -21, 1],
  bell:    [() => seq(1.0, [0, bell(988, 0.16, 0.8)], [0.13, bell(784, 0.2, 0.85)]), -18, 1],
};

for (const [n, db, v] of [['shout', -13.5, 2], ['shoutHeard', -15, 2], ['shoutSafe', -18, 2], ['ownerAsk', -15.5, 3], ['ownerSigh', -16, 2], ['ownerVerdict', -15, 1]]) SFX[n] = [OWNER[n], db, v];
/** 重要的聲音：播的時候配樂自動讓開 */
export const LEAD = new Set(['shout', 'shoutHeard', 'ownerAsk', 'ownerSigh', 'ownerVerdict', 'ask', 'reveal', 'wronged', 'drumroll', 'knock']);

/** 甩尾一下該多高、多大聲：幅度越大越高越急，但永遠比狗叫小很多 */
export const wagOpts = amp => { const a = clamp(+amp || 0); return { rate: 0.75 + 0.95 * a, vol: 0.25 + 0.75 * a }; };
/**
 * 咬東西的節奏：引擎固定每 0.45 秒通知一次，照播會像機關槍。
 * 變成「用力、輕、中、換口氣……」的嚼法，每樣東西各走各的；好幾隻一起咬時也不會糊成一片。
 * 回傳 (物品, 秒, 亂數0..1) → null（這下不出聲）或 {vol, rate}
 */
export function createChew() {
  const S = {}, PAT = [[1, 0.55, 0.8, 0], [0.9, 0.6, 0, 1.1, 0.5], [0.7, 0.7, 1.15, 0, 0, 0.6], [1, 0, 0.85, 0.5]]; let any = -9;
  return (obj, t, r) => {
    let s = S[obj]; if (!s || t - s.t > 1.4 || t < s.t) s = S[obj] = { pat: PAT[0], i: 0, n: 0 };
    s.t = t; if (s.i >= s.pat.length) { s.i = 0; s.pat = PAT[1 + Math.floor(r * 997 % 3)]; }
    const v = s.pat[s.i++]; s.n++; if (!v || t - any < 0.14 && t >= any) return null; any = t;
    return { vol: v * (0.88 + 0.24 * r) * Math.max(0.72, 1 - s.n * 0.012), rate: (v > 1 ? 0.9 : 1.02) * (0.9 + 0.22 * (r * 7 % 1)) }; // 咬久了慢慢變成背景
  };
}
/** 尾巴追蹤器：每格餵位置 v(-1..1) 與秒數，該「咻」時回傳幅度，否則 0。壓得住（小晃）就完全沒聲音 */
export function createTail({ calm = 0.3, minGap = 0.09 } = {}) {
  let v0 = 0, t0 = -9, turn = 0, dir = 0, done = true, last = -9;
  return (v, t) => {
    v = clamp(+v || 0, -1, 1); if (t - t0 > 0.5 || t < t0) { v0 = turn = v; dir = 0; done = true; }
    const d = Math.sign(v - v0); t0 = t;
    if (d && d !== dir) { dir = d; turn = v0; done = false; }
    v0 = v; const swing = Math.abs(v - turn);
    if (done || swing < calm || t - last < minGap) return 0;
    done = true; last = t; return clamp(Math.max(swing / 2, Math.abs(turn), Math.abs(v)));
  };
}

// 引擎事件名、順口的別名都對得到
export const ALIAS = {
  button: 'tap', click: 'tap', camOn: 'shutter', photo: 'shutter', catbreak: 'catBreak', cat: 'meow', footstep: 'step', countdown: 'tick', tock: 'tick',
  shoutheard: 'shoutHeard', shoutsafe: 'shoutSafe', owner: 'ownerAsk', sigh: 'ownerSigh', judge: 'ownerVerdict', violin: 'wronged', sad: 'wronged', clash: 'reveal', dang: 'reveal', tail: 'wag',
  postcard: 'shutter', snap: 'shutter', swallow: 'gulp', knocking: 'knock',
  drum: 'drumroll', roll: 'drumroll', hit: 'caught', miss: 'safe', free: 'safe', coin: 'treat', levelup: 'level', broken: 'break', smash: 'break',
  camwarn: 'camWarn', camon: 'shutter', rewind: 'tape', ding: 'notify', warn: 'camWarn', bubble: 'cone', pop: 'cone', error: 'deny', phase: 'whoosh', open: 'door',
};
export const sfxName = n => SFX[n] ? n : ALIAS[n] || null;

/** 算出一個音效的波形；同樣的 (name, opts, variant) 結果一定相同 */
export function synthSfx(name, opts = {}, variant = 0) {
  const n = sfxName(name); if (!n) return null;
  const [fn, target] = SFX[n], out = fn(rng(1000 + variant * 7919 + n.length * 131), opts || {}, variant), dc = new SVF(45, 0.7);
  for (let i = 0; i < out.length; i++) out[i] = dc.run(out[i]).hp; // 去直流
  return level(fade(out, 0.0004, 0.012), target);
}
/** 快取用的鍵：只有真的會改變波形的選項才算 */
export function sfxKey(name, opts, variant) {
  const n = sfxName(name), o = opts || {};
  return [n, n === 'chew' || n === 'break' ? matOf(o) + (matOf(o) === 'toy' ? o.level | 0 : '') : n === 'drumroll' ? rollDur(o) + '/' + (o.pause ?? '') : n === 'tick' ? !!o.last : n === 'level' ? o.level | 0 : '', variant].join('|');
}
export const variants = name => SFX[sfxName(name)]?.[2] || 1;
export const MATERIALS = Object.keys(CHEW);
