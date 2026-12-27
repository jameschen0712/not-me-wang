import test from 'node:test';
import assert from 'node:assert/strict';
import { createDetector, detectPitch, decimate } from '../src/audio/voice-core.js';
import { SR, SVF, TAU, make, mix, noise, rng, undb, hit } from '../src/audio/dsp.js';
import { syllable, room, setDb, speech } from './voice_synth.mjs';
import { synthBark } from '../src/audio/bark.js';
import { renderTune } from '../src/audio/tunes.js';
import { DOGS } from '../src/data.js';

// 合成測試素材在 voice_synth.mjs
/** 把整段聲音像真的麥克風那樣餵進去，回傳所有事件（含時間） */
function listen(sig, { det = createDetector(), rate = SR, jitter = 0, busy = false } = {}) {
  const out = [], r = rng(9), N = 2048;
  for (let t = N / rate; t < sig.length / rate; t += 0.02 + r() * jitter) { const e = t * rate | 0; for (const b of det.push(sig.subarray(e - N, e), rate, t, busy).barks) out.push({ ...b, t }); }
  return out;
}
/** 1 秒安靜 → 內容 → 1 秒安靜 */
function scene(seed, content, bg = -65) { const r = rng(seed), o = room(r, content.length / SR + 2.2, bg); return mix(o, content, 1.1); }

test('音高偵測：70～1000Hz 誤差 2% 內；48k 與 44.1k 都行', () => {
  for (const rate of [44100, 48000]) for (const f of [80, 110, 180, 300, 520, 900]) {
    const b = Float32Array.from({ length: 2048 }, (_, i) => { const p = i * f / rate % 1; return (1 - p) ** 2 - 0.33; }), d = decimate(b, rate), p = detectPitch(d.x, d.rate);
    assert.ok(Math.abs(p.f / f - 1) < 0.02, `${rate} ${f} → ${p.f}`); assert.ok(p.clear > 0.85);
  }
});

test('連續說話切成一聲一聲（男聲、女聲、小孩）', () => {
  for (const [f0, seed] of [[115, 1], [210, 2], [320, 3]]) {
    const n = 22, sig = scene(seed, speech(rng(seed), f0, n)), ev = listen(sig), sec = n / 4.2;
    assert.ok(ev.length >= sec * 1.6 && ev.length <= sec * 5, `${f0}Hz：${sec.toFixed(1)} 秒叫了 ${ev.length} 聲`);
    for (const e of ev) { assert.ok(e.dur >= 0.12 && e.dur <= 0.7); assert.ok(e.loud >= 0 && e.loud <= 1 && e.pitch >= 0 && e.pitch <= 1); }
    const mean = ev.reduce((s, e) => s + e.pitch, 0) / ev.length; assert.ok(Math.abs(mean - 0.5) < 0.1, `平均 pitch ${mean}`);
  }
});

test('笑聲也會變成一串叫聲', () => {
  const r = rng(4), o = make(2); for (let i = 0; i < 8; i++) mix(o, syllable(r, 420 - i * 18, 0.11, 'a', { h: 0.08 }), i * 0.21);
  const ev = listen(scene(4, setDb(o, -28))); assert.ok(ev.length >= 5 && ev.length <= 9, `${ev.length} 聲`);
});

test('單獨一聲：一個事件，延遲小於 0.2 秒', () => {
  const ev = listen(scene(5, setDb(syllable(rng(5), 200, 0.3, 'a'), -24))); assert.equal(ev.length, 1);
  assert.ok(ev[0].t - (1.1 + 0.33) < 0.2, `延遲 ${ev[0].t - 1.43}`); assert.ok(Math.abs(ev[0].dur - 0.3) < 0.1, `dur ${ev[0].dur}`);
});

test('拉長音切成不超過 0.7 秒的幾段', () => {
  const ev = listen(scene(6, setDb(syllable(rng(6), 240, 2.4, 'u', { slope: 0.1 }), -24))); assert.ok(ev.length >= 3 && ev.length <= 5, `${ev.length}`);
});

test('裝高音／裝低音／大小聲看得出差別', () => {
  const det = createDetector(), r = rng(7); let base = 0; const run = s => { const o = room(rng(8), 0.5 + s.length / SR + 0.5, -65); mix(o, s, 0.4); const N = 2048, ev = []; for (let t = N / SR; t < o.length / SR; t += 0.02) { const e = t * SR | 0; ev.push(...det.push(o.subarray(e - N, e), SR, base + t).barks); } base += o.length / SR; return ev; };
  for (let i = 0; i < 12; i++) run(setDb(syllable(r, 170 * (0.95 + 0.1 * r()), 0.25, 'a'), -28));
  const [n] = run(setDb(syllable(r, 170, 0.25, 'a'), -28)), [hi] = run(setDb(syllable(r, 330, 0.25, 'a'), -28)), [lo] = run(setDb(syllable(r, 95, 0.25, 'o'), -28)), [loud] = run(setDb(syllable(r, 170, 0.25, 'a'), -14)), [soft] = run(setDb(syllable(r, 170, 0.25, 'a'), -40));
  assert.ok(Math.abs(n.pitch - 0.5) < 0.08, `平常 ${n.pitch}`); assert.ok(hi.pitch > 0.85, `高 ${hi.pitch}`); assert.ok(lo.pitch < 0.2, `低 ${lo.pitch}`);
  assert.ok(loud.loud > n.loud + 0.3 && soft.loud < n.loud - 0.3, `${soft.loud} ${n.loud} ${loud.loud}`);
});

test('不該叫的：呼吸、鍵盤、電扇、敲桌子、嘶嘶聲、環境噪音', () => {
  const r = rng(10), cases = {};
  let o = make(6); for (let i = 0; i < 3; i++) mix(o, noise(r, 1.3, t => Math.sin(Math.PI * t / 1.3) ** 2, 900, { q: 0.6 }), i * 2); cases.呼吸 = setDb(o, -34);
  o = make(5); for (let i = 0; i < 40; i++) { const at = i * 0.12 + r() * 0.05; mix(o, noise(r, 0.04, hit(0.004, 0.0004), 3500 + 2000 * r(), { q: 1 }), at, 0.5 + r()); mix(o, noise(r, 0.08, hit(0.014, 0.001), 380 + 200 * r(), { q: 5 }), at, 0.8); } cases.鍵盤 = setDb(o, -36);
  o = make(14); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = Math.sin(TAU * 120 * t) + 0.5 * Math.sin(TAU * 240 * t) + 0.3 * (r() - 0.5); } cases.電扇 = setDb(o, -45);
  o = make(4); for (let i = 0; i < 6; i++) mix(o, noise(r, 0.2, hit(0.02, 0.001), 220, { q: 3 }), i * 0.6); cases.敲桌子 = setDb(o, -30);
  cases.嘶嘶聲 = setDb(noise(r, 3, () => 1, 6000, { q: 0.8 }), -32); cases.吵雜 = setDb(noise(r, 6, t => 0.8 + 0.2 * Math.sin(t * 9), 600, { q: 0.4, type: 'lp' }), -38);
  for (const [name, sig] of Object.entries(cases)) {
    const ev = listen(scene(11, sig, -62)); const lim = name === '電扇' ? 11 : 1; // 電扇：打開的頭 6 秒會誤判，之後要自己學會忽略
    assert.ok(ev.length <= lim, `${name} 誤判 ${ev.length} 次`); if (name === '電扇') assert.ok(!ev.some(e => e.t > 8.2), '電扇 7 秒後還在叫');
  }
});

test('有背景噪音時說話仍然聽得到；計時器抖動、背景暫停都不出錯', () => {
  const ev = listen(scene(12, speech(rng(12), 180, 16), -46), { jitter: 0.03 }); assert.ok(ev.length >= 6, `${ev.length}`);
  const det = createDetector(), quiet = make(0.1); det.push(quiet.subarray(0, 2048), SR, 1); det.push(quiet.subarray(0, 2048), SR, 60); assert.deepEqual(det.push(quiet.subarray(0, 2048), SR, 60).barks, []);
});

test('自己的喇叭正在播時門檻變高：漏進來的小聲音不會自問自答', () => {
  const s = scene(13, speech(rng(13), 300, 10, { db: -45 }), -58);
  const a = listen(s).length, b = listen(s, { busy: true }).length; assert.ok(a >= 4 && b <= a / 3, `${a} → ${b}`);
});

/**
 * 真的把迴圈接起來：麥克風聽到 → 狗叫 → 喇叭放出來 → 又漏進麥克風。
 * leak：喇叭到麥克風差幾 dB（0＝音量開到底又沒有消回音；-40＝消回音正常）
 */
const TUNES = {};
function loop({ leak, delay = 0.09, dog = 'yuan', tune = 'mischief', user = -24, sec = 18, others = true, vol = 1, talk = [[4, 7]], seed = 1, jump = null }) {
  const r = rng(seed), n = sec * SR | 0, out = new Float32Array(n + SR * 4), mic = room(r, sec, -62), m = TUNES[tune] ||= renderTune(tune); for (let i = 0; i < n; i++) out[i] = m[i % m.length] * 0.36 * vol;
  for (const [a, b] of talk) mix(mic, speech(r, 175, Math.floor((b - a) * 4), { db: user }), a);
  if (others) for (const [k, t] of [9, 9.7, 10.2, 12, 12.4, 14, 15.1].entries()) mix(out, synthBark(DOGS[k % 6].id, { loud: 0.8, pitch: 0.5, dur: 0.35, seed: k }), t, vol);
  const det = createDetector(), hp = new SVF(320, 0.7), pk = new SVF(1800, 1.5), N = 2048, D = delay * SR | 0, ev = []; let done = 0;
  for (let t = 0.05; t < sec; t += 0.02) {
    const e = t * SR | 0; for (; done < e; done++) { const x = done >= D ? Math.tanh(out[done - D]) : 0, h = hp.run(x).hp; mic[done] += (h + pk.run(h).bp * 0.8) * undb(jump && done / SR > jump[0] ? jump[1] : leak); }
    const spk = Float32Array.from(out.subarray(e - N, e), Math.tanh);
    for (const b of det.push(mic.subarray(e - N, e), SR, t, { buf: spk, rate: SR }).barks) { ev.push({ ...b, t }); mix(out, synthBark(dog, { ...b, seed: ev.length }), t + 0.02, vol); }
  }
  ev.det = det; return ev;
}
test('不會自己觸發自己：喇叭漏音 0～-40dB、延遲 40～250ms、配樂＋別隻狗叫，人閉嘴後就安靜', () => {
  const bad = [], self = e => e.filter(x => x.t > 7.6).length;
  for (const leak of [0, -6, -12, -20, -40]) for (const [k0, delay] of [0.04, 0.12, 0.25].entries()) { const dog = ['yuan', 'chili', 'awoo'][(k0 - Math.round(leak / 6) + 9) % 3], e = loop({ leak, delay, dog, seed: 3 }), k = self(e); if (k > 1) bad.push(`漏 ${leak}dB 延遲 ${delay} ${dog}：${k} 聲`); }
  for (const tune of ['lobby', 'interrogate', 'truth']) for (const leak of [0, -12]) { const k = self(loop({ leak, tune, seed: 4 })); if (k > 1) bad.push(`${tune} ${leak}：${k}`); }
  assert.deepEqual(bad, []);
});
test('沒人說話、只有配樂和別隻狗叫：不會自己開口', () => {
  for (const leak of [0, -10, -25]) { const e = loop({ leak, talk: [], seed: 5 }); assert.ok(e.length <= 1, `漏 ${leak}：${e.length} 聲 ${e.map(x => x.t.toFixed(1))}`); }
});
test('最壞情況（沒有消回音，遊戲中音量從幾乎沒聲按到最大）：3 秒內自己學會停下來，不會無限連環叫', () => {
  const e = loop({ leak: -40, jump: [9, 0], seed: 6, sec: 20 }).filter(x => x.t > 9); assert.ok(e.length <= 6 && e.every(x => x.t < 12), `${e.length} 聲 ${e.map(x => x.t.toFixed(1))}`);
});
test('喇叭開著也聽得到真人：有消回音時留下八成以上；音量很大又沒消回音時也還叫得出三成', () => {
  const clean = loop({ leak: -90, others: false, vol: 0, talk: [[4, 10]], seed: 7 }).length;
  for (const [leak, want] of [[-40, 0.8], [-25, 0.6], [-14, 0.3]]) { const k = loop({ leak, others: false, talk: [[4, 10]], seed: 7 }).length; assert.ok(k >= clean * want, `漏 ${leak}：${k}／${clean}`); }
});
test('forget：把別人的聲音忘掉後，「平常的你」不會被帶歪', () => {
  const det = createDetector(), r = rng(8); let base = 0; const run = s => { const o = room(rng(8), 1 + s.length / SR, -65); mix(o, s, 0.4); const ev = []; for (let t = 0.05; t < o.length / SR; t += 0.02) { const e = t * SR | 0; ev.push(...det.push(o.subarray(e - 2048, e), SR, base + t).barks); } base += o.length / SR; return ev; };
  for (let i = 0; i < 6; i++) run(setDb(syllable(r, 170, 0.25, 'a'), -28)); for (let i = 0; i < 10; i++) for (const b of run(setDb(syllable(r, 330, 0.25, 'a'), -38))) det.forget(b.n);
  const [me] = run(setDb(syllable(r, 170, 0.25, 'a'), -28)); assert.ok(Math.abs(me.pitch - 0.5) < 0.08 && Math.abs(me.loud - 0.5) < 0.12, JSON.stringify(me)); assert.ok(Math.abs(me.hz - 157) < 12, String(me.hz)); // 170Hz 起音、尾音下滑 15%;
});
