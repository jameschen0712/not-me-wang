// 主人的聲音：大人講話在狗耳朵裡就是「哇哇哇」。像加了弱音器的長號，有語氣、沒有字。
import { SR, TAU, curve, hit, make, mix, noise, smooth, tone } from './dsp.js';
import { throat } from './bark.js';

const SHUT = [290, 720, 2100], OPEN = [880, 1350, 2700], OH = [560, 960, 2400];

/** 一個「哇」。from→to 音高；mad 0..1 兇的程度；hold 嘴巴張開停留的比例 */
function wah(r, from, to, len, { mad = 0.3, hold = 0.45, peak = 1.08, open = OPEN, sag = 1 } = {}) {
  const f = curve([[0, from * 0.86], [0.14, from * peak], [0.55, (from + to) / 2 * peak], [1, to]]);
  return throat(r, len, {
    size: 1, q: 5.5, f: (u, t) => f(u) * (1 + (0.012 + 0.03 * mad) * Math.sin(TAU * (5.5 + 5 * mad) * t) * smooth(u * 2)),
    amp: (u, t) => Math.min(1, t / 0.014) * Math.min(1, (1 - u) / 0.22) ** sag, mouth: [SHUT, open, curve([[0, 0], [0.22, 1], [0.22 + hold, 0.9], [1, 0.05]])],
    breath: 0.05 + 0.08 * mad, sub: 0.18 * mad, rough: 0.03 + 0.09 * mad, drive: 1.6 + 2.2 * mad, bright: 2800 + 1800 * mad,
  });
}
/** 一句話：[[空多久, 起音高, 尾音高, 長度, 選項, 音量], ...] */
function say(r, list, tail = 0.15) {
  let at = 0; const parts = list.map(([gap, a, b, len, o, g = 1]) => { at += gap; const p = [at, wah(r, a, b, len, o), g]; at += len; return p; });
  const out = make(at + tail); for (const [t, b, g] of parts) mix(out, b, t, g); return out;
}
const room = (o, sec = 0.09, g = 0.18) => { const d = SR * sec | 0; for (let i = d; i < o.length; i++) o[i] += o[i - d] * g; return o; };
const breathOut = (r, len, a, b, flutter = 0) => noise(r, len, t => { const u = t / len; return Math.sin(Math.PI * u ** 0.6) * (flutter ? 0.4 + 0.6 * Math.abs(Math.sin(Math.PI * flutter * t)) : 1); }, t => a * (b / a) ** (t / len), { q: 1.6 });

export const OWNER = {
  // 「不准咬！」三個音節，最後一個拖長、往下砸
  shout: r => room(say(r, [[0, 300, 235, 0.15, { mad: 0.8 }], [0.035, 270, 285, 0.15, { mad: 0.8 }], [0.04, 420, 250, 0.46, { mad: 1, hold: 0.55, peak: 1.15 }, 1.25]], 0.3), 0.11, 0.25),
  // 安靜裡「喀滋」一聲 → 停一下 → 主人「哇？！」＋ 被抓包的兩個重音
  shoutHeard: r => {
    const o = make(1.25);
    for (let i = 0; i < 9; i++) mix(o, noise(r, 0.05, hit(0.009, 0.0008), 900 + 2300 * r(), { q: 6 }), r() * 0.09, 0.9);
    mix(o, wah(r, 215, 430, 0.26, { mad: 0.5, peak: 1 }), 0.3, 1);
    for (const [at, f] of [[0.62, 494], [0.78, 370]]) mix(o, tone(0.4, f, t => Math.min(1, t / 0.006) * Math.exp(-t * 9), [[1, 1], [2, 0.8], [3, 0.6], [4, 0.4], [5, 0.25], [1.41, 0.6]]), at, 0.5);
    return o;
  },
  // 憋著的那口氣「嗯……」→「呼～～」嘴唇噗嚕嚕
  shoutSafe: r => {
    const o = make(1.2);
    mix(o, tone(0.24, t => 560 + 260 * t + 14 * Math.sin(t * 190), t => Math.min(1, t / 0.03) * Math.min(1, (0.24 - t) / 0.02), [[1, 1], [2, 0.3], [3, 0.12]]), 0, 0.28);
    mix(o, breathOut(r, 0.75, 1900, 620, 17), 0.27, 1.3);
    return mix(o, throat(r, 0.5, { size: 0.9, q: 4, f: u => 520 - 250 * u, amp: u => Math.sin(Math.PI * u) ** 0.8 * 0.6, mouth: [OH, SHUT, u => u], breath: 0.3, drive: 1, bright: 2400 }), 0.32, 0.35);
  },
  // 「這是誰咬的？」五個音節，尾音往上勾
  ownerAsk: r => room(say(r, [[0, 250, 205, 0.12], [0.03, 235, 200, 0.11], [0.03, 225, 300, 0.17, { mad: 0.45 }, 1.1], [0.035, 240, 215, 0.14], [0.03, 235, 470, 0.32, { mad: 0.4, peak: 1, hold: 0.55 }, 1.15]]), 0.08, 0.14),
  // 開門看到慘狀：倒抽一口氣……停……「哇啊～～」整個人洩氣
  ownerSigh: r => {
    const o = make(2.15), g = 0.42;
    mix(o, noise(r, g, t => (t / g) ** 1.6 * Math.min(1, (g - t) / 0.03), t => 900 + 2600 * (t / g), { q: 2 }), 0, 1.1);
    mix(o, throat(r, g, { size: 0.95, q: 4, pure: true, f: u => 330 + 330 * u, amp: u => u ** 1.5 * Math.min(1, (1 - u) / 0.08), mouth: [SHUT, OPEN, u => u], breath: 0.35, drive: 1, bright: 3600 }), 0, 0.45);
    mix(o, wah(r, 300, 118, 1.05, { mad: 0.05, hold: 0.3, peak: 1.02, sag: 2, open: OH }), 0.78, 1.1);
    return mix(o, breathOut(r, 1.1, 1500, 480), 0.9, 0.55);
  },
  // 宣判：慢、重、一本正經，最後一個字拖長再敲一下槌子
  ownerVerdict: r => {
    const o = make(1.95);
    mix(o, room(say(r, [[0, 205, 190, 0.2, { mad: 0.35 }], [0.09, 195, 180, 0.2, { mad: 0.35 }], [0.13, 260, 145, 0.55, { mad: 0.6, hold: 0.55 }, 1.2]], 0.3), 0.12, 0.2), 0);
    for (const [at, g] of [[1.36, 1], [1.56, 0.75]]) { mix(o, tone(0.2, t => 430 + 260 * Math.exp(-t * 60), hit(0.026, 0.001), [[1, 1], [2.3, 0.5, 30], [4.1, 0.25, 50]]), at, 1.5 * g); mix(o, noise(r, 0.03, hit(0.005, 0.0005), 1700, { q: 1 }), at, g); }
    return o;
  },
};
