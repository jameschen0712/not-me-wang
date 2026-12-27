import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DOGS, OBJECTS } from '../src/data.js';
import { SR, SVF, loudness, peak } from '../src/audio/dsp.js';
import { synthBark, mood } from '../src/audio/bark.js';
import { ALIAS, MATERIALS, SFX, createChew, createTail, sfxKey, sfxName, synthSfx, variants, wagOpts } from '../src/audio/sfx.js';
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
  for (const n of ['noise', 'chew', 'level', 'rub', 'camWarn', 'camOn', 'catBreak', 'ask', 'reveal', 'phase', 'taken', 'shout', 'shoutHeard', 'shoutSafe', 'ownerAsk', 'ownerSigh', 'ownerVerdict', 'wronged', 'wag']) assert.ok(sfxName(n), n);
  for (const n of ['home', 'office', 'mischief', 'pick', 'keys', 'court', 'verdict', 'truth', 'score', 'final', 'win']) assert.ok(tuneName(n), n);
  const ui = new URL('../src/ui/', import.meta.url), miss = [];
  for (const f of readdirSync(ui)) for (const m of readFileSync(new URL(f, ui), 'utf8').matchAll(/\bsfx\('(\w+)'/g)) if (!sfxName(m[1])) miss.push(`${f}:${m[1]}`);
  assert.deepEqual(miss, []);
  const mats = OBJECTS.map(o => sfxKey('chew', { obj: o.id }, 0)); assert.ok(new Set(mats).size >= 11, '12 樣物品的材質要分得出來'); // 只有沙發和枕頭都是布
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
    const b = renderTune(n, 2), G = 0.36; assert.ok(peak(b) * G < 0.5, n + ' 尖峰'); const L = loudness(b) + 20 * Math.log10(G); assert.ok(L < -23 && L > -33, `${n} 響度 ${L}`);
    const seam = Math.round(t.beats * spb * SR), jump = (a, z) => { let m = 0; for (let i = a; i < z; i++) m = Math.max(m, Math.abs(b[i] - b[i - 1])); return m; };
    assert.ok(jump(seam - 2000, seam + 100) <= jump(SR, seam - 2000) * 1.01, n + ' 接縫有爆點');
    const bar = Math.round(4 * spb * SR); let e1 = 0, e2 = 0; for (let i = 0; i < bar; i++) { e1 += b[bar * 2 + i] ** 2; e2 += b[seam - (bar >> 1) + i] ** 2; } assert.ok(e2 > e1 * 0.05, n + ' 接縫有空洞');
    // 第二輪開頭 = 第一輪開頭 + 上一輪的尾音
    let diff = 0, ref = 0; for (let i = SR * 2; i < SR * 6; i++) { diff += (b[i] - b[seam + i]) ** 2; ref += b[i] ** 2; } assert.ok(diff < ref * 0.05, n + ' 第二輪跟第一輪不一樣');
    assert.ok(centroid(b) < 2500, `${n} 太尖 ${centroid(b)}`);
  }
});

/** 手機小喇叭：300Hz 以下幾乎沒有。連過兩次高通再量響度 */
const phone = b => { const a = new SVF(300, 0.7), c = new SVF(300, 0.7), o = new Float32Array(b.length); for (let i = 0; i < b.length; i++) o[i] = c.run(a.run(b[i]).hp).hp; return loudness(o); };
/** 每 10ms 的音量 */
const envelope = b => { const n = SR / 100 | 0, o = []; for (let i = 0; i + n <= b.length; i += n) { let e = 0; for (let k = 0; k < n; k++) e += b[i + k] ** 2; o.push(Math.sqrt(e / n)); } return o; };
/** 數「哇」：音量從谷底爬起來幾次 */
const syllables = b => { const raw = envelope(b), e = raw.map((v, i) => (v + (raw[i - 1] ?? v) + (raw[i + 1] ?? v)) / 3), m = Math.max(...e); let n = 0, low = 0; for (let i = 0, up = false; i < e.length; i++) { if (!up) { low = Math.min(low, e[i]); if (e[i] > low + m * 0.22) { up = true; n++; low = e[i]; } } else { if (e[i] > low) low = e[i]; if (e[i] < low * 0.62) { up = false; low = e[i]; } } } return n; };

test('手機小喇叭（沒有 300Hz 以下）也聽得到重點', () => {
  const weak = [];
  for (const n of Object.keys(SFX)) for (const mat of n === 'chew' || n === 'break' ? MATERIALS : ['']) { const d = phone(synthSfx(n, { mat })) - SFX[n][1]; if (d < -5) weak.push(`${n}/${mat} ${d.toFixed(1)}`); }
  for (const d of DOGS) for (const [k, o] of Object.entries(MOODS)) { const b = synthBark(d.id, { ...o, seed: 2 }), x = phone(b) - loudness(b); if (x < -5) weak.push(`${d.id}/${k} ${x.toFixed(1)}`); }
  for (const n of TUNE_NAMES) { const b = renderTune(n), x = phone(b) - loudness(b); if (x < -5) weak.push(`${n} ${x.toFixed(1)}`); }
  assert.deepEqual(weak, []);
});

test('狗叫是主角：正常說話的叫聲壓過配樂和一般音效；最小聲的嗚咽也不會被配樂蓋掉', () => {
  const music = Math.max(...TUNE_NAMES.map(n => loudness(renderTune(n)))) + 20 * Math.log10(0.36), ducked = music + 20 * Math.log10(0.4);
  for (const d of DOGS) {
    const v = o => loudness(synthBark(d.id, { ...MOODS.bark, seed: 4, ...o }));
    assert.ok(v({}) > music + 9, `${d.name} ${v({})} vs 配樂 ${music}`); assert.ok(v({ loud: 0.05, pitch: 0.8 }) > ducked + 9, d.name + ' 嗚咽');
    for (const n of ['chew', 'step', 'wag', 'tick', 'tap', 'notify', 'rub', 'noise', 'level']) assert.ok(v({}) > SFX[n][1] + (n === 'level' ? 0 : 2), `${n} 蓋過 ${d.name}`);
  }
});

test('十二種材質：啃和壞掉兩兩聽得出不同；布偶熊越咬越走音', () => {
  for (const kind of ['chew', 'break']) { const f = MATERIALS.map(mat => features(synthSfx(kind, { mat }))); for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) assert.ok(dist(f[i], f[j]) > 3, `${kind} ${MATERIALS[i]}／${MATERIALS[j]} ${dist(f[i], f[j])}`); }
  const sq = [0, 1, 2, 3].map(level => features(synthSfx('chew', { obj: 'bear', level }))); for (let i = 1; i < 4; i++) assert.ok(dist(sq[0], sq[i]) > 2.5, `level ${i}`);
  assert.notEqual(sfxKey('chew', { obj: 'bear', level: 1 }, 0), sfxKey('chew', { obj: 'bear', level: 3 }, 0));
});

test('主人的哇哇話：音節數對、喊話最大聲、問句尾音上揚', () => {
  assert.equal(syllables(synthSfx('shout')), 3, '不准咬'); assert.equal(syllables(synthSfx('ownerAsk')), 5, '這是誰咬的');
  const f0 = (b, from, to) => { let best = 0, f = 0; const s = b.subarray(from * SR | 0, to * SR | 0); for (let lag = SR / 600 | 0; lag < SR / 100; lag++) { let a = 0, e = 0; for (let i = 0; i + lag < s.length; i++) { a += s[i] * s[i + lag]; e += s[i] ** 2 + s[i + lag] ** 2; } const c = 2 * a / e; if (c > best * 1.04) { best = c; f = SR / lag; } } return f; };
  const q = synthSfx('ownerAsk'), a = f0(q, 0.70, 0.76), z = f0(q, 0.90, 0.95); assert.ok(z > a * 1.2, `尾音 ${a.toFixed(0)} → ${z.toFixed(0)}Hz`);
  assert.ok(loudness(synthSfx('shout')) > Math.max(...['shoutHeard', 'shoutSafe', 'ownerAsk', 'ownerSigh', 'ownerVerdict'].map(n => loudness(synthSfx(n)))));
});

test('鼓聲在揭曉前停住：最後 0.4 秒安靜，總長剛好等於 dur', () => {
  for (const dur of [1.2, 2, 3.4]) { const b = synthSfx('drumroll', { dur }), e = envelope(b), m = Math.max(...e), n = Math.round(dur * 100); assert.ok(Math.abs(b.length / SR - dur) < 0.06); assert.ok(Math.max(...e.slice(n - 24, n)) < m * 0.03, `dur ${dur} 沒停`); assert.ok(Math.max(...e.slice(n - 75, n - 45)) > m * 0.3, `dur ${dur} 太早停`); }
});

test('尾巴：壓住沒聲音，失控才咻，幅度越大越高越大聲，永遠比狗叫小', () => {
  const run = amp => { const f = createTail(), out = []; for (let t = 0; t < 3; t += 1 / 60) { const a = f(amp * Math.sin(t * 9), t); if (a) out.push(a); } return out; };
  assert.equal(run(0.1).length, 0); const mid = run(0.4), big = run(1); assert.ok(mid.length >= 6 && mid.length <= 10 && big.length >= 6, `${mid.length} ${big.length}`); assert.ok(Math.min(...big) > Math.max(...mid));
  assert.ok(wagOpts(1).rate > wagOpts(0.3).rate * 1.4 && wagOpts(1).vol > wagOpts(0.3).vol);
  for (const d of DOGS) assert.ok(loudness(synthBark(d.id, { ...MOODS.bark })) > SFX.wag[1] + 20 * Math.log10(wagOpts(1).vol) + 8);
  const f = createTail(); assert.equal(f(NaN, 0), 0); assert.equal(f(1, 50), 0);
});

test('連續啃 14 秒不會像機關槍：有輕重、有停頓、版本不連續重複；三隻一起咬也不糊', () => {
  const c = createChew(); let r = 0.1; const out = []; for (let t = 0; t < 14; t += 0.45) { r = r * 7.13 % 1; out.push(c('sofa', t, r)); }
  const on = out.filter(Boolean), rest = out.length - on.length; assert.ok(rest >= out.length * 0.12 && rest <= out.length * 0.4, `停 ${rest}/${out.length}`);
  assert.ok(Math.max(...on.map(o => o.vol)) > Math.min(...on.map(o => o.vol)) * 1.8); assert.ok(new Set(on.map(o => o.rate.toFixed(2))).size > 6);
  for (const o of on) assert.ok(o.vol > 0.3 && o.vol < 1.4 && o.rate > 0.75 && o.rate < 1.25);
  const m = createChew(), at = []; for (let t = 0; t < 10; t += 0.05) for (const [i, k] of ['a', 'b', 'c'].entries()) if (Math.abs((t + i * 0.1) / 0.45 % 1) < 0.1) if (m(k, t, r = r * 7.13 % 1)) at.push(t); for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= 0.13);
});

test('敲門：三下、最後一下最重；吞口水夠短', () => {
  const e = envelope(synthSfx('knock')), pk = [0, 20, 52].map(i => Math.max(...e.slice(i, i + 6))); assert.ok(pk[2] > pk[0] && pk[2] > pk[1] && Math.min(...pk) > pk[2] * 0.3, pk.join()); assert.ok(e[48] < pk[2] * 0.2, '停半拍');
  assert.ok(synthSfx('gulp').length < SR * 0.8); for (const n of ['knock', 'gulp', 'shutter', 'postcard']) assert.ok(sfxName(n));
});

test('連著叫的簡短版：正常、比較短、還是聽得出是哪隻', () => {
  const f = DOGS.map(d => { const a = synthBark(d.id, { ...MOODS.bark, seed: 1, short: true }); healthy(a, d.id); assert.ok(a.length <= synthBark(d.id, { ...MOODS.bark, seed: 1 }).length); return features(a); });
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) assert.ok(dist(f[i], f[j]) > 2.5, `${DOGS[i].name}／${DOGS[j].name} ${dist(f[i], f[j])}`);
});
