import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DOGS, OBJECTS } from '../src/data.js';
import { SR, loudness, peak } from '../src/audio/dsp.js';
import { synthBark, mood } from '../src/audio/bark.js';
import { ALIAS, MATERIALS, SFX, sfxKey, sfxName, synthSfx, variants } from '../src/audio/sfx.js';
import { TUNE_NAMES, TUNE_ALIAS, renderTune, tune, tuneName } from '../src/audio/tunes.js';

function healthy(b, name) {
  assert.ok(b.length > SR * 0.03, name + ' 太短'); let sum = 0;
  for (const v of b) { if (!Number.isFinite(v)) assert.fail(name + ' 有壞掉的數字'); sum += v; }
  assert.ok(peak(b) <= 0.95, `${name} 爆音 ${peak(b)}`); assert.ok(Math.abs(sum / b.length) < 0.01, name + ' 直流偏移');
  assert.ok(Math.abs(b[0]) < 0.02 && Math.abs(b[b.length - 1]) < 0.005, name + ' 頭尾會喀一聲');
}
/** 分頻能量特徵（dB）＋音量起伏 */
function features(b) {
  const N = 1024, bands = Array(14).fill(0);
  for (let s = 0; s + N <= b.length; s += N / 2) for (let k = 0; k < 14; k++) {
    const f = 180 * 1.32 ** k, w = 2 * Math.PI * f / SR; let re = 0, im = 0;
    for (let i = 0; i < N; i++) { const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N); re += b[s + i] * h * Math.cos(w * i); im += b[s + i] * h * Math.sin(w * i); }
    bands[k] += re * re + im * im;
  }
  const L = bands.map(v => 10 * Math.log10(v + 1e-9)), m = Math.max(...L); return L.map(v => Math.max(-40, v - m));
}
const dist = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0) / a.length);
const centroid = b => { let z = 0; for (let i = 1; i < b.length; i++) if (b[i] * b[i - 1] < 0) z++; return z / 2 / (b.length / SR); };

test('每個音效：不爆音、不無聲、響度照設定', () => {
  for (const n of Object.keys(SFX)) for (const mat of n === 'chew' || n === 'break' ? MATERIALS : ['']) for (let v = 0; v < variants(n); v++) {
    const b = synthSfx(n, { mat }, v), id = `${n}/${mat}/${v}`; healthy(b, id); assert.ok(Math.abs(loudness(b) - SFX[n][1]) < 1.2, `${id} 響度 ${loudness(b)}`);
  }
  assert.deepEqual(synthSfx('ask'), synthSfx('ask')); assert.equal(synthSfx('沒有'), null);
});

test('音效名稱：引擎事件、別名、畫面用到的名字都有聲音', () => {
  for (const n of Object.values(ALIAS)) assert.ok(SFX[n], n);
  for (const n of ['noise', 'chew', 'level', 'rub', 'camWarn', 'camOn', 'catBreak', 'ask', 'reveal', 'phase', 'taken']) assert.ok(sfxName(n), n);
  for (const n of ['home', 'office', 'mischief', 'pick', 'keys', 'court', 'verdict', 'truth', 'score', 'final', 'win']) assert.ok(tuneName(n), n);
  const ui = new URL('../src/ui/', import.meta.url), miss = [];
  for (const f of readdirSync(ui)) for (const m of readFileSync(new URL(f, ui), 'utf8').matchAll(/\bsfx\('(\w+)'/g)) if (!sfxName(m[1])) miss.push(`${f}:${m[1]}`);
  assert.deepEqual(miss, []);
  const mats = OBJECTS.map(o => sfxKey('chew', { obj: o.id }, 0)); assert.ok(new Set(mats).size >= 5);
});

const MOODS = { bark: { loud: 0.65, pitch: 0.5, dur: 0.25 }, whine: { loud: 0.2, pitch: 0.8, dur: 0.3 }, growl: { loud: 0.9, pitch: 0.2, dur: 0.4 }, howl: { loud: 0.7, pitch: 0.5, dur: 0.8 } };
test('狗叫：六隻 × 四種叫法 × 隨機參數都正常', () => {
  for (const d of DOGS) {
    for (const [k, o] of Object.entries(MOODS)) { assert.equal(mood(o), k); healthy(synthBark(d.id, { ...o, seed: 3 }), `${d.id}/${k}`); }
    for (let s = 0; s < 30; s++) healthy(synthBark(d.id, { loud: (s * 7 % 11) / 10, pitch: (s * 3 % 11) / 10, dur: (s % 10) / 7, seed: s }), `${d.id}#${s}`);
  }
  healthy(synthBark('誰', { loud: NaN, pitch: undefined, dur: -3 }), '壞參數');
});

test('六隻狗聽得出不同：頻譜兩兩差距 > 自己每次叫的差距', () => {
  const f = DOGS.map(d => [1, 2, 3].map(seed => features(synthBark(d.id, { ...MOODS.bark, seed }))));
  let self = 0; for (const a of f) self = Math.max(self, dist(a[0], a[1]), dist(a[1], a[2]), dist(a[0], a[2]));
  let min = 99, who = ''; for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) { const d = dist(f[i][0], f[j][0]); if (d < min) { min = d; who = DOGS[i].name + '／' + DOGS[j].name; } }
  assert.ok(min > 3.5 && min > self * 1.3, `最像的是 ${who}：${min.toFixed(1)} dB，自己的變化 ${self.toFixed(1)} dB`);
});

test('loud／pitch／dur 明顯改變叫聲', () => {
  for (const d of DOGS) {
    const at = o => synthBark(d.id, { ...MOODS.bark, seed: 5, ...o });
    assert.ok(loudness(at({ loud: 1 })) - loudness(at({ loud: 0.45 })) > 4, d.name + ' 音量');
    assert.ok(at({ dur: 0.9 }).length > at({ dur: 0.2 }).length * 1.5, d.name + ' 長度');
    assert.ok(centroid(at({ loud: 0.2, pitch: 0.85 })) > centroid(at({ loud: 0.9, pitch: 0.15 })) * 1.25, d.name + ' 嗚咽比低吼高');
  }
  assert.ok(synthBark('awoo', { loud: 0.6, pitch: 0.5, dur: 0.15 }).length > SR * 0.6, '阿嗚再短也要嚎');
});

test('配樂：小節湊滿、不刺耳、音量低、循環處無縫', () => {
  assert.equal(TUNE_NAMES.length, 4); for (const a of Object.keys(TUNE_ALIAS)) assert.ok(TUNE_NAMES.includes(tuneName(a)));
  for (const n of TUNE_NAMES) {
    const t = tune(n), spb = 60 / t.bpm; assert.ok(t.beats * spb > 20, n + ' 太短'); assert.ok(t.notes.every(e => e.at >= 0 && e.at < t.beats));
    const b = renderTune(n, 2), G = 0.42; assert.ok(peak(b) * G < 0.5, n + ' 尖峰'); const L = loudness(b) + 20 * Math.log10(G); assert.ok(L < -22 && L > -32, `${n} 響度 ${L}`);
    const seam = Math.round(t.beats * spb * SR), jump = (a, z) => { let m = 0; for (let i = a; i < z; i++) m = Math.max(m, Math.abs(b[i] - b[i - 1])); return m; };
    assert.ok(jump(seam - 2000, seam + 100) <= jump(SR, seam - 2000) * 1.01, n + ' 接縫有爆點');
    const bar = Math.round(4 * spb * SR); let e1 = 0, e2 = 0; for (let i = 0; i < bar; i++) { e1 += b[bar * 2 + i] ** 2; e2 += b[seam - (bar >> 1) + i] ** 2; } assert.ok(e2 > e1 * 0.05, n + ' 接縫有空洞');
    // 第二輪開頭 = 第一輪開頭 + 上一輪的尾音
    let diff = 0, ref = 0; for (let i = SR * 2; i < SR * 6; i++) { diff += (b[i] - b[seam + i]) ** 2; ref += b[i] ** 2; } assert.ok(diff < ref * 0.05, n + ' 第二輪跟第一輪不一樣');
    assert.ok(centroid(b) < 2500, `${n} 太尖 ${centroid(b)}`);
  }
});
