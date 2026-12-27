// 六隻狗的叫聲。聲帶（帶抖動的鋸齒波＋氣音）→ 嘴型（三個會移動的共振峰）→ 破音。
import { dogById } from '../data.js';
import { SR, SVF, TAU, clamp, curve, fade, lerp, level, loudness, make, mix, noise, rng, smooth } from './dsp.js';

// 嘴型：前三個共振峰（中型犬，體型再縮放）
const A = [820, 1450, 2700], O = [520, 900, 2400], U = [330, 720, 2200], M = [260, 1100, 2300], E = [560, 1900, 2900];

/**
 * 一口氣的聲音。所有曲線都吃 u=0..1。
 * f 音高(Hz)、amp 音量、mouth [嘴型a, 嘴型b, 混合曲線]、breath 氣音、sub 週期倍增（粗啞）、rough 每圈亂度、drive 破音、bright 亮度
 */
export function throat(r, sec, p) {
  const o = make(sec), fs = [new SVF(), new SVF(), new SVF()], tilt = new SVF(), [ma, mb, mt] = p.mouth;
  const size = p.size, q = p.q || 5; let ph = r(), cyc = 1, alt = 1, jit = 0, f = 200, amp = 0, br = 0, dirt = 0, sub = 0;
  for (let i = 0; i < o.length; i++) {
    if (!(i & 31)) {
      const u = i / o.length, t = i / SR, m = mt(u); f = p.f(u, t) * (1 + jit); amp = p.amp(u, t);
      for (let k = 0; k < 3; k++) fs[k].set(Math.max(lerp(ma[k], mb[k], m) / size, k ? 0 : f * 0.95), k ? q * 1.3 : q);
      br = p.breath * (p.breathCurve ? p.breathCurve(u) : 1); dirt = p.rough || 0; sub = p.sub || 0;
      tilt.set((p.bright || 3500) / size * (0.45 + 0.55 * amp), 0.6);
    }
    ph += f / SR;
    if (ph >= 1) { ph -= 1; alt = -alt; cyc = (1 + alt * sub) * (1 + (r() * 2 - 1) * dirt); jit = (r() * 2 - 1) * (0.008 + dirt * 0.05); }
    // polyBLEP 鋸齒波：高音不會有數位雜音
    const d = f / SR; let s = 2 * ph - 1;
    if (ph < d) { const x = ph / d; s -= x + x - x * x - 1; } else if (ph > 1 - d) { const x = (ph - 1) / d; s -= x * x + x + x + 1; }
    const src = s * cyc * (p.pure ? 0.35 : 1) + (r() * 2 - 1) * br * (0.6 + 0.4 * (1 - ph)) + (p.pure ? Math.sin(TAU * ph) * 0.9 : 0);
    const x = tilt.run(src).lp;
    const y = fs[0].run(x).bp + fs[1].run(x).bp * 0.75 + fs[2].run(x).bp * 0.4 + x * (p.pure ? 0.5 : 0.1);
    o[i] = Math.tanh(y * p.drive) * amp;
  }
  return fade(o, 0.002, 0.012);
}

const env = (a, d, tail = 0) => (u, t) => Math.min(1, t / a) * (u < d ? 1 : Math.max(tail * (1 - u), (1 - (u - d) / (1 - d)) ** 1.7));

// ---- 四種叫法 ----
/** 汪：音高瞬間衝上去再掉下來，嘴巴「閉→開→閉」 */
function woof(r, v, { len = 0.17, mul = 1, up = 1.32, end = 0.62, close = 0.2 } = {}) {
  const f = v.f * mul;
  return throat(r, len, {
    size: v.size, f: curve([[0, f * 0.72], [0.16, f * up], [0.45, f * 1.05], [1, f * end]]),
    amp: env(0.006, 0.38), mouth: [O, A, curve([[0, 0], [0.18, 1], [0.6, 0.75], [1, close]])],
    breath: v.breath + 0.25 * v.loud, breathCurve: curve([[0, 1.8], [0.12, 0.6], [0.7, 0.5], [1, 1.6]]),
    sub: v.sub * v.loud, rough: v.rough * (0.4 + v.loud), drive: 1.2 + 2.6 * v.loud, bright: v.bright * (0.6 + 0.7 * v.loud),
  });
}
/** 嗷嗚～：阿 → 嗚，先爬上去、抖、再滑下來 */
function howl(r, v, { len = 0.9, top = 1.5, end = 0.72, vib = 0.035, mul = 1 } = {}) {
  const f = v.f * mul, c = curve([[0, f * 0.62], [Math.min(0.3, 0.16 / len + 0.08), f * top], [0.55, f * top * 1.03], [0.8, f * top * 0.92], [1, f * end]]);
  return throat(r, len, {
    size: v.size, q: 4, f: (u, t) => c(u) * (1 + vib * smooth(u * 2.2) * Math.sin(TAU * 5.6 * t) + 0.012 * Math.sin(TAU * 1.7 * t)),
    amp: (u, t) => Math.min(1, t / 0.03) * (u > 0.72 ? ((1 - u) / 0.28) ** 1.2 : 1) * (0.75 + 0.25 * smooth(u * 3)),
    mouth: [A, U, curve([[0, 0.25], [0.12, 0], [0.38, 0.85], [1, 1]])], breath: 0.10 + v.breath * 0.4, sub: v.sub * 0.25 * v.loud, rough: v.rough * 0.35 * v.loud,
    drive: 1.3 + 1.3 * v.loud, bright: v.bright * (0.55 + 0.45 * v.loud),
  });
}
/** 嗚咽：閉著嘴、又高又細、會抖、一路往下掉 */
function whimper(r, v, { len = 0.3, mul = 1 } = {}) {
  const f = clamp(v.f * 2.1 * mul, 480, 1750), c = curve([[0, f * 0.86], [0.2, f * 1.18], [1, f * 0.78]]);
  return throat(r, len, {
    size: v.size, q: 3, pure: true, f: (u, t) => c(u) * (1 + 0.02 * Math.sin(TAU * 11 * t)), amp: (u, t) => Math.min(1, t / 0.025) * (1 - u) ** 0.8 * (0.8 + 0.2 * Math.sin(TAU * 11 * t)),
    mouth: [M, E, curve([[0, 0], [0.4, 0.3], [1, 0]])], breath: 0.05, drive: 0.9, bright: 4200,
  });
}
/** 低吼：很低、很粗、喉嚨咕嚕咕嚕 */
function growl(r, v, { len = 0.6 } = {}) {
  const f = clamp(v.f * 0.34, 62, 210), gur = 23 + r() * 6;
  return throat(r, len, {
    size: v.size * 1.08, q: 3.2, f: (u, t) => f * (0.92 + 0.22 * smooth(u * 1.4) + 0.03 * Math.sin(TAU * 7 * t)),
    amp: (u, t) => Math.min(1, t / 0.05) * Math.min(1, (1 - u) / 0.15) * (0.62 + 0.38 * Math.abs(Math.sin(Math.PI * gur * t))) * (0.7 + 0.3 * u),
    mouth: [M, O, curve([[0, 0.2], [0.7, 0.8], [1, 0.5]])], breath: 0.5, sub: 0.45, rough: 0.38, drive: 3.4, bright: 2600,
  });
}

// ---- 六種個性 ----
const VOX = {
  yuan:  { breath: 0.14, sub: 0.10, rough: 0.05, bright: 4200 },
  mochi: { breath: 0.10, sub: 0.06, rough: 0.04, bright: 1700 },
  awoo:  { breath: 0.12, sub: 0.12, rough: 0.05, bright: 3600 },
  chili: { breath: 0.12, sub: 0.22, rough: 0.12, bright: 7000 },
  sugar: { breath: 0.26, sub: 0.38, rough: 0.12, bright: 3000 },
  dou:   { breath: 0.05, sub: 0.02, rough: 0.02, bright: 5200 },
};
/** 每隻狗怎麼叫：回傳 [[開始秒, 波形, 音量], ...] */
const SAY = {
  // 冤冤：汪……嗚？尾音委屈地往上翹
  yuan(r, v, d) {
    const l = clamp(0.13 + d * 0.15, 0.14, 0.24), t = clamp(0.12 + d * 0.5, 0.16, 0.5), f = v.f;
    const sulk = throat(r, t, { size: v.size, q: 5, pure: true, f: curve([[0, f * 0.8], [0.3, f * 0.72], [1, f * 1.55]]), amp: env(0.03, 0.55), mouth: [U, M, u => u], breath: 0.07, drive: 1.1, bright: 3000 });
    return [[0, woof(r, v, { len: l, up: 1.25, end: 0.75 }), 1], [l - 0.015, sulk, 0.62]];
  },
  // 麻糬：嘴裡塞滿東西的「嗚噗汪、嗚噗汪」，兩下一組、很有彈性
  mochi(r, v, d) {
    const n = d > 0.42 ? 3 : 2, l = clamp(0.1 + d * 0.12, 0.11, 0.17), out = [];
    for (let i = 0; i < n; i++) {
      const at = i * (l + 0.055);
      out.push([at, woof(r, v, { len: l, mul: i % 2 ? 1.16 : 0.92, up: 1.18, end: 0.8, close: 0 }), 1]);
      out.push([at + l * 0.75, noise(r, 0.05, t => Math.sin(Math.PI * Math.min(1, t / 0.05)) * 0.5, t => 500 + 9000 * t, { q: 3 }), 0.5]); // 噗滋
    }
    return out;
  },
  // 阿嗚：不管多短都要嚎
  awoo(r, v, d) { const len = clamp(0.5 + d * 1.6, 0.6, 2.2); return [[0, howl(r, v, { len, top: 1.62, vib: 0.045 }), 1]]; },
  // 小辣椒：機關槍，越叫越急，最後一下破音
  chili(r, v, d) {
    const n = Math.round(clamp(2 + d * 5, 2, 6)), out = []; let at = 0;
    for (let i = 0; i < n; i++) { const last = i === n - 1, l = last ? 0.12 : 0.075; out.push([at, woof(r, v, { len: l, mul: 1 + i * 0.05, up: last ? 1.6 : 1.35, end: last ? 0.5 : 0.8, close: 0.5 }), last ? 1 : 0.85]); at += l + 0.052 - i * 0.005; }
    return out;
  },
  // 黑糖：就一聲，低、短、空氣都震一下，然後鼻子噴氣
  sugar(r, v, d) {
    const l = clamp(0.2 + d * 0.25, 0.22, 0.36);
    return [[0, woof(r, v, { len: l, up: 1.2, end: 0.55, close: 0 }), 1], [l + 0.09, noise(r, 0.13, t => Math.sin(Math.PI * t / 0.13) ** 2, t => 1500 - 5000 * t, { q: 1.2 }), 0.16]];
  },
  // 豆豆：先「哼」一聲，再嬌滴滴地「汪嗯～」帶抖音
  dou(r, v, d) {
    const l = clamp(0.16 + d * 0.3, 0.18, 0.42), f = v.f, c = curve([[0, f * 0.9], [0.14, f * 1.5], [0.4, f * 1.28], [1, f * 1.42]]);
    const hum = throat(r, 0.07, { size: v.size, q: 6, f: curve([[0, f * 0.95], [1, f * 0.8]]), amp: env(0.01, 0.6), mouth: [M, M, () => 0], breath: 0.03, drive: 1.1, bright: 2600 });
    const yip = throat(r, l, { size: v.size, q: 7, f: (u, t) => c(u) * (1 + 0.05 * smooth(u * 2) * Math.sin(TAU * 13 * t)), amp: env(0.006, 0.45), mouth: [E, M, curve([[0, 0], [0.4, 0.2], [1, 1]])], breath: 0.04, drive: 1.3 + v.loud, bright: v.bright });
    return [[0, hum, 0.5], [0.1, yip, 1]];
  },
};

/** 這次該怎麼叫：小聲高音＝嗚咽、大聲低音＝低吼、拉長＝嚎叫 */
export function mood({ loud, pitch, dur }) {
  if (loud < 0.38 && pitch > 0.55) return 'whine';
  if (loud > 0.55 && pitch < 0.36) return 'growl';
  if (dur >= 0.55) return 'howl';
  return 'bark';
}

/** short：同一隻連著叫時的簡短版「汪」，招牌句才不會一直重播。
 * 算出一聲狗叫。回傳 Float32Array（SR=44100，單聲道） */
export function synthBark(dogId, { loud = 0.6, pitch = 0.5, dur = 0.3, seed = 1, short = false, held = false } = {}) {
  const dog = dogById[dogId] || dogById.yuan, r = rng(seed);
  loud = clamp(+loud || 0); pitch = clamp(+pitch || 0); dur = clamp(+dur || 0.2, 0.05, 2);
  const v = { ...(VOX[dog.id] || VOX.yuan), size: dog.voice.size, loud, f: dog.voice.base * 2 ** ((pitch - 0.5) * 1.5) * (0.97 + r() * 0.06) };
  const how = held ? 'held' : mood({ loud, pitch, dur }); let parts;
  if (how === 'whine') {
    const n = dog.id === 'chili' ? 3 : dog.id === 'sugar' ? 1 : 2, l = clamp((0.14 + dur * 0.45) * (dog.id === 'awoo' ? 1.6 : 1), 0.16, 0.6);
    parts = Array.from({ length: n }, (_, i) => [i * (l + 0.05), whimper(r, v, { len: l * (i === n - 1 ? 1.25 : 1), mul: 1 - i * 0.07 }), 1 - i * 0.12]);
  } else if (how === 'growl') {
    const l = clamp(0.35 + dur * 0.9, 0.42, 1.2);
    parts = [[0, growl(r, v, { len: l }), 1]];
    if (loud > 0.75) parts.push([l - 0.03, woof(r, { ...v, f: v.f * 1.15 }, { len: 0.15 }), 0.8]); // 吼完咬一口空氣
  } else if (how === 'howl' && dog.id !== 'awoo') {
    const l = clamp(0.35 + dur * 0.9, 0.7, 1.7), w = woof(r, v, { len: 0.12 });
    parts = [[0, w, 0.7], [0.12, howl(r, v, { len: l, top: 1.35, vib: dog.id === 'dou' ? 0.07 : 0.03 }), 1]];
  } else if (held) { // 按住叫：開頭就是一聲「汪」，不放手就變成長嚎
    parts = [[0, howl(r, v, { len: dur + 0.35, top: dog.id === 'awoo' ? 1.6 : 1.32, end: 0.85, vib: dog.id === 'dou' ? 0.07 : 0.035 }), 1]];
  } else if (short) parts = [[0, dog.id === 'awoo' ? howl(r, v, { len: 0.42, top: 1.45, vib: 0.02 }) : woof(r, v, { len: clamp(0.12 + dur * 0.18, 0.12, 0.24), mul: 0.94 + r() * 0.22, up: 1.2 + r() * 0.3, end: 0.6 + r() * 0.25 }), 1]];
  else parts = SAY[dog.id](r, v, dur);
  const total = Math.max(...parts.map(([at, b]) => at + b.length / SR)), out = make(total + 0.12);
  for (const [at, b, g] of parts) mix(out, b, at, g / Math.max(0.05, 10 ** (loudness(b) / 20)) * 0.1);
  // 一點點房間感
  for (let i = SR * 0.031 | 0; i < out.length; i++) out[i] += out[i - (SR * 0.031 | 0)] * 0.10;
  const dc = new SVF(45, 0.7); for (let i = 0; i < out.length; i++) out[i] = dc.run(out[i]).hp; // 去直流
  fade(out, 0.001, 0.05);
  return level(out, lerp(-22, -11.5, loud ** 0.8) + (dog.id === 'chili' ? 1.5 : 0));
}
