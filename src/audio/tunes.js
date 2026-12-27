// 四首循環小曲。譜是文字：'C5:1' ＝ 音名:拍數，'.' ＝ 休止，'C4+E4:1' ＝ 和弦。
import { SR, TAU, clamp, fade, hit, level, make, midi, mix, noise, pluck, rng, smooth, SVF, tone } from './dsp.js';

const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function noteNumber(s) { const m = /^([A-G])([#b]?)(\d)$/.exec(s); if (!m) throw new Error('看不懂的音：' + s); return 12 * (+m[3] + 1) + NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); }

const dark = (o, f) => { const s = new SVF(f, 0.6); for (let i = 0; i < o.length; i++) o[i] = s.run(o[i]).lp; return o; };
// 樂器：(音高編號, 秒數) → 波形
export const INST = {
  pizz:    n => dark(pluck(rng(n), midi(n), 0.5, { damp: 0.5, bright: 0.5, loss: 0.982 }), 3200),
  bass:    n => mix(dark(pluck(rng(n), midi(n), 0.9, { damp: 0.5, bright: 0.35, loss: 0.992 }), 1500), tone(0.9, midi(n), hit(0.22, 0.006), [[1, 0.6], [2, 0.35], [3, 0.15]])),
  uke:     n => dark(pluck(rng(n), midi(n), 0.6, { damp: 0.45, bright: 0.8, loss: 0.988 }), 5000),
  marimba: n => tone(0.7, midi(n), hit(0.14, 0.002), [[1, 1], [3.93, 0.28, 16], [9.2, 0.08, 45]]),
  vibes:   n => tone(1.8, midi(n), t => hit(0.5, 0.004)(t) * (1 + 0.28 * Math.sin(TAU * 5 * t)), [[1, 1], [4, 0.14, 5], [10, 0.03, 30]]),
  // 低音管：鼻音重、一本正經地好笑
  reed: (n, d) => { const l = Math.max(0.09, d * 0.82), f = midi(n); return dark(tone(l + 0.05, t => f * (1 + 0.006 * Math.sin(TAU * 5.2 * t) * smooth(t * 3)), t => Math.min(1, t / 0.018) * clamp((l + 0.05 - t) / 0.06), [[1, 0.55], [2, 1], [3, 0.75], [4, 0.28], [5, 0.3], [6, 0.12], [7, 0.12]]), 2400); },
  whistle: (n, d) => { const l = Math.max(0.1, d * 0.9), f = midi(n), r = rng(n); const o = tone(l + 0.06, t => f * (1 - 0.05 * Math.exp(-t * 45) + 0.008 * Math.sin(TAU * 5.5 * t) * smooth(t * 4)), t => Math.min(1, t / 0.03) * clamp((l + 0.06 - t) / 0.07), [[1, 1], [2, 0.06]]); return mix(o, noise(r, l, t => 0.10 * clamp((l - t) / 0.05), f, { q: 6 })); },
  tuba:    (n, d) => { const l = Math.max(0.12, d * 0.7), f = midi(n); return dark(tone(l + 0.06, f, t => Math.min(1, t / 0.02) * clamp((l + 0.06 - t) / 0.08) * (0.6 + 0.4 * Math.exp(-t * 7)), [[1, 1], [2, 0.8], [3, 0.55], [4, 0.3], [5, 0.15]]), 1100); },
  shaker:  () => noise(rng(3), 0.06, t => Math.sin(Math.PI * Math.min(1, t / 0.06)) ** 2, 6500, { q: 0.8 }),
  snap:    () => noise(rng(4), 0.12, hit(0.018, 0.001), 1900, { q: 2.5 }),
  brush:   () => noise(rng(5), 0.16, hit(0.035, 0.004), 3200, { q: 0.6 }),
  kick:    () => tone(0.2, t => 58 + 90 * Math.exp(-t * 40), hit(0.05, 0.002), [[1, 1], [2, 0.4]]),
  block:   () => tone(0.08, 1100, hit(0.013, 0.0008), [[1, 1], [2.6, 0.35, 50]]),
  tock:    () => tone(0.08, 820, hit(0.013, 0.0008), [[1, 1], [2.6, 0.35, 50]]),
};
const DRUM = new Set(['shaker', 'snap', 'brush', 'kick', 'block', 'tock']);

const T = {
  // 大廳：帶狗散步，搖擺的烏克麗麗＋口哨
  lobby: { bpm: 108, swing: 0.16, tracks: [
    ['whistle', 0.34, `A5:.5 C6:.5 .:.5 A5:.5 C6:1 D6:.5 C6:.5 | A5:1 F5:.5 .:.5 D5:.5 F5:.5 A5:1 | Bb5:.5 D6:.5 .:.5 Bb5:.5 D6:1 F6:.5 D6:.5 | C6:1.5 Bb5:.5 G5:1 E5:1
      | A5:.5 C6:.5 .:.5 A5:.5 C6:1 F6:1 | D6:.5 C6:.5 A5:1 F5:.5 A5:.5 D6:1 | Bb5:.5 A5:.5 G5:.5 Bb5:.5 E5:.5 G5:.5 Bb5:1 | A5:.5 G5:.5 F5:1 .:2`, 8],
    ['marimba', 0.5, `D5:1 F5:.5 D5:.5 Bb4:1 .:1 | D5:1 F5:.5 D5:.5 B4:1 .:1 | C5:.5 A4:.5 C5:.5 F5:.5 A5:1 F5:1 | F#5:1 D5:.5 C5:.5 A4:1 .:1
      | Bb4:.5 D5:.5 G5:1 F5:.5 D5:.5 Bb4:1 | E5:.5 C5:.5 Bb4:1 G4:.5 Bb4:.5 E5:1 | F5:1 .:.5 C5:.5 D5:.5 C5:.5 A4:1 | F4:.5 .:.5 C5:.5 .:.5 F5:.5 .:1.5`, 8, 8],
    ['uke', 0.26, ['F4+A4+C5', 'F4+A4+D5', 'G4+Bb4+D5', 'E4+G4+Bb4', 'F4+A4+C5', 'F4+A4+D5', 'E4+G4+Bb4', 'F4+A4+C5', 'F4+Bb4+D5', 'F4+B4+D5', 'F4+A4+C5', 'F#4+A4+C5', 'G4+Bb4+D5', 'E4+G4+Bb4', 'F4+A4+C5', 'E4+G4+Bb4'].map(c => `.:1 ${c}:.5 ${c}:.5 .:1 ${c}:1`).join(' | ')],
    ['bass', 0.6, 'F2:2 C3:2 | D3:2 A2:2 | G2:2 D3:2 | C3:2 G2:2 | F2:2 C3:2 | D3:2 A2:2 | G2:2 C3:2 | F2:1 C3:1 F2:2 | Bb2:2 F2:2 | B2:2 F2:2 | C3:2 F2:2 | D3:2 A2:2 | G2:2 D3:2 | C3:2 G2:2 | F2:2 A2:2 | C3:1 D3:1 E3:2'],
    ['shaker', 0.10, '.:.5 x:.5 .:.5 x:.5 .:.5 x:.5 .:.5 x:.5'], ['snap', 0.16, '.:1 x:1 .:1 x:1'],
  ] },
  // 搗蛋：踮腳尖，走一步停一步
  mischief: { bpm: 112, swing: 0.1, tracks: [
    ['bass', 0.75, `D3:1 .:1 A2:1 .:1 | D3:1 .:1 C#3:1 .:1 | C3:1 .:1 G2:1 .:1 | B2:1 .:1 Bb2:1 A2:1 | D3:1 .:1 A2:1 .:1 | F3:1 .:1 E3:1 .:1 | G2:1 .:1 A2:1 .:1 | D3:1 A2:1 D2:1 .:1
      | D3:1 .:1 A2:1 .:1 | G2:1 .:1 A2:1 .:1 | Bb2:1 .:1 E3:1 .:1 | A2:1 .:1 A2:1 .:1 | G2:1 .:1 G2:1 .:1 | F2:1 .:1 D3:1 .:1 | Bb2:1 .:1 A2:1 .:1 | D3:1 .:1 A2:1 C#3:1`],
    ['pizz', 0.5, `.:.5 D5:.5 F5:.5 D5:.5 G#5:.5 A5:.5 .:1 | .:.5 D5:.5 F5:.5 D5:.5 C#5:.5 .:1.5 | .:.5 C5:.5 E5:.5 C5:.5 F#5:.5 G5:.5 .:1 | .:.5 B4:.5 D5:.5 G#4:.5 A4:.5 .:1.5
      | .:.5 D5:.5 F5:.5 D5:.5 G#5:.5 A5:.5 .:1 | A5:.5 G#5:.5 A5:.5 F5:.5 D5:.5 .:1.5 | Bb4:.5 D5:.5 G5:.5 F5:.5 E5:.5 C#5:.5 A4:.5 G4:.5 | D5:.5 .:.5 A4:.5 .:.5 D4:.5 .:1.5`, 8],
    ['reed', 0.24, 'D4:1 .:.5 E4:.5 F4:1 D4:1 | G4:1 .:.5 F4:.5 E4:1 C#4:1 | D4:.5 F4:.5 A4:1 G#4:1 G4:1 | A4:.5 .:.5 E4:.5 .:.5 C#4:1 .:1 | Bb4:1 .:.5 A4:.5 G4:1 D4:1 | A4:1 .:.5 G4:.5 F4:1 D4:1 | E4:.5 F4:.5 G4:.5 E4:.5 C#4:.5 E4:.5 A3:1 | D4:1 .:3', 8, 8],
    ['marimba', 0.18, '.:1 A4+D5:1 .:1 A4+F5:1 | .:1 A4+D5:1 .:1 G4+E5:1 | .:1 G4+C5:1 .:1 G4+E5:1 | .:1 F4+B4:1 .:1 E4+C#5:1 | .:1 A4+D5:1 .:1 A4+F5:1 | .:1 A4+D5:1 .:1 G4+C#5:1 | .:1 G4+D5:1 .:1 G4+C#5:1 | .:1 F4+D5:1 .:1 A4+D5:1 | .:1 A4+D5:1 .:1 A4+F5:1 | .:1 G4+D5:1 .:1 G4+C#5:1 | .:1 F4+D5:1 .:1 G4+C#5:1 | .:1 E4+C#5:1 .:1 G4+C#5:1 | .:1 G4+D5:1 .:1 G4+Bb4:1 | .:1 A4+C5:1 .:1 A4+D5:1 | .:1 F4+D5:1 .:1 E4+C#5:1 | .:1 F4+D5:1 .:1 E4+C#5:1'],
    ['shaker', 0.09, 'x:.5 .:.5 .:.5 x:.5 x:.5 .:.5 .:.5 x:.5'], ['block', 0.05, '.:3 .:.5 x:.5'],
  ] },
  // 審問：時鐘滴答、走路貝斯、低音管一臉嚴肅
  interrogate: { bpm: 88, swing: 0.14, tracks: [
    ['bass', 0.7, 'A2:1 C3:1 E3:1 F3:1 | E3:1 D3:1 C3:1 B2:1 | A2:1 C3:1 E3:1 G3:1 | F#3:1 F3:1 E3:1 Eb3:1 | D3:1 F3:1 A3:1 Ab3:1 | G3:1 E3:1 C3:1 A2:1 | B2:1 D3:1 F3:1 Ab3:1 | E3:1 .:1 E2:1 .:1'],
    ['vibes', 0.24, '.:1.5 C4+E4+F#4:2.5 | .:1.5 C4+E4+G4:2.5 | .:1.5 C4+E4+F#4:2.5 | .:4 | .:1.5 F4+A4+B4:2.5 | .:1.5 E4+G4+B4:2.5 | .:1.5 F4+Ab4+B4:2.5 | .:.5 G#4+D5:3.5'],
    ['reed', 0.22, '.:4 | .:1 E4:.5 F4:.5 E4:.5 D#4:.5 E4:1 | .:4 | .:1 A4:.5 G#4:.5 G4:.5 F#4:.5 F4:1 | .:4 | .:1 G4:.5 .:.5 E4:.5 .:.5 C4:1 | D4:.5 F4:.5 G#4:.5 B4:.5 A4:1 .:1 | .:2 B3:.5 .:.5 G#3:1'],
    ['pizz', 0.3, '.:4 | .:4 | .:2 E5:.5 D#5:.5 E5:1 | .:4 | .:2 A5:.5 G#5:.5 A5:1 | .:4 | .:4 | .:4'],
    ['block', 0.09, 'x:2 .:0 x:2'], ['tock', 0.09, '.:1 x:2 x:1'], ['brush', 0.06, '.:1 x:1.5 x:.5 x:1'],
  ] },
  // 真相／頒獎：小狗儀隊
  truth: { bpm: 122, swing: 0.08, tracks: [
    ['tuba', 0.5, 'C2:1 .:1 G2:1 .:1 | C2:1 .:1 G2:1 .:1 | F2:1 .:1 C2:1 .:1 | G2:1 .:1 D2:1 .:1 | C2:1 .:1 G2:1 .:1 | A2:1 .:1 E2:1 .:1 | D2:1 .:1 G2:1 .:1 | C2:1 G2:1 C2:1 .:1'],
    ['uke', 0.24, '.:1 E4+G4+C5:1 .:1 E4+G4+C5:1 | .:1 E4+G4+C5:1 .:1 E4+G4+C5:1 | .:1 F4+A4+C5:1 .:1 F4+A4+C5:1 | .:1 F4+G4+B4:1 .:1 F4+G4+B4:1 | .:1 E4+G4+C5:1 .:1 E4+G4+C5:1 | .:1 G4+A4+C#5:1 .:1 G4+A4+C#5:1 | .:1 F4+A4+D5:1 .:1 F4+G4+B4:1 | .:1 E4+G4+C5:1 E4+G4+C5:1 .:1'],
    ['marimba', 0.5, `G5:.5 E5:.5 C5:.5 E5:.5 G5:1 C6:1 | B5:.5 C6:.5 B5:.5 A5:.5 G5:1 .:1 | A5:.5 F5:.5 C5:.5 F5:.5 A5:1 C6:1 | B5:.5 A5:.5 G5:.5 F5:.5 D5:1 .:1
      | G5:.5 E5:.5 C5:.5 E5:.5 G5:1 C6:1 | C#6:.5 D6:.5 C#6:.5 A5:.5 E5:1 G5:1 | F5:.5 A5:.5 D6:.5 A5:.5 B5:.5 G5:.5 D5:.5 F5:.5 | E5:.5 G5:.5 C6:1 C6:.5 .:1.5`, 8],
    ['whistle', 0.32, 'E6:2 D6:1 C6:1 | B5:1 A5:.5 B5:.5 G5:2 | A5:2 C6:1 F6:1 | E6:1 D6:.5 E6:.5 D6:2 | E6:2 G6:1 E6:1 | C#6:1 D6:.5 E6:.5 A5:2 | F6:1 D6:1 B5:1 D6:1 | C6:1 G5:1 C6:1 .:1', 8, 8],
    ['kick', 0.4, 'x:2 x:2'], ['brush', 0.14, '.:1 x:1 .:1 x:.5 x:.5'],
  ] },
};
// 畫面用階段名稱也叫得到
export const TUNE_ALIAS = { home: 'lobby', title: 'lobby', leave: 'lobby', pick: 'mischief', keys: 'mischief', office: 'mischief', verdict: 'interrogate', court: 'interrogate', score: 'truth', final: 'truth', win: 'truth', award: 'truth', awards: 'truth' };
export const tuneName = n => T[n] ? n : TUNE_ALIAS[n] || null;
export const TUNE_NAMES = Object.keys(T);

const cache = {};
/** 展開成 { bpm, beats, notes:[{at(拍), inst, n, d(拍), v}] }，依時間排好 */
export function tune(name) {
  name = tuneName(name); if (!name) return null;
  if (cache[name]) return cache[name];
  const { bpm, swing, tracks } = T[name], parsed = []; let beats = 0;
  for (const [inst, vol, text, len, offset = 0] of tracks) {
    let at = 0; const list = [];
    for (const tok of text.replace(/\|/g, ' ').trim().split(/\s+/)) {
      const [p, l] = tok.split(':'), d = +l; if (!(d >= 0)) throw new Error(`${name}/${inst}：${tok}`);
      if (p !== '.') p.split('+').forEach((x, i) => list.push({ at, inst, n: DRUM.has(inst) ? 60 : noteNumber(x), d, v: vol, strum: i }));
      at += d;
    }
    if (Math.abs(at / 4 - Math.round(at / 4)) > 1e-9) throw new Error(`${name}/${inst} 小節沒湊滿：${at} 拍`);
    parsed.push({ list, own: at, whole: len ? 64 : at, offset: offset * 4 }); beats = Math.max(beats, len ? 64 : at);
  }
  const notes = [];
  for (const { list, own, whole, offset } of parsed) for (let k = 0; k < beats; k += whole) for (const e of list) {
    let at = k + offset + e.at; const half = at % 1; if (Math.abs(half - 0.5) < 1e-6) at += swing; // 後半拍晚一點點＝搖擺
    if (e.at < own) notes.push({ ...e, at });
  }
  notes.sort((a, b) => a.at - b.at);
  return cache[name] = { name, bpm, beats, notes };
}

/** 一個音的波形（音量已統一） */
export function synthNote(inst, n, sec) {
  const o = fade(INST[inst](n, sec), 0.001, 0.02);
  return level(o, -18);
}
export const noteKey = (e, bpm) => DRUM.has(e.inst) ? e.inst : ['reed', 'whistle', 'tuba'].includes(e.inst) ? `${e.inst}|${e.n}|${e.d}|${bpm}` : `${e.inst}|${e.n}`;

/** 離線把整首混出來（測試與試聽頁畫波形用） */
export function renderTune(name, loops = 1) {
  const t = tune(name), spb = 60 / t.bpm, out = new Float32Array(Math.ceil((t.beats * loops * spb + 2) * SR)), bufs = {};
  for (let k = 0; k < loops; k++) for (const e of t.notes) { const key = noteKey(e, t.bpm); mix(out, bufs[key] ||= synthNote(e.inst, e.n, e.d * spb), (k * t.beats + e.at) * spb + e.strum * 0.012, e.v); }
  return out;
}
