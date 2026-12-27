import test from 'node:test';
import assert from 'node:assert/strict';
import { createArbiter, createQuota } from '../src/net/crosstalk.js';
import { createDetector } from '../src/audio/voice-core.js';
import { SR, make, mix, rng, undb } from '../src/audio/dsp.js';
import { room, speech } from './voice_synth.mjs';

const N = 6, F0 = [110, 135, 165, 200, 235, 275];
/**
 * 一桌 6 個人、6 支手機。talks：[{who, at, n 幾個字, db}]。
 * 每支手機離別人的嘴巴多 6～18dB 的衰減，靈敏度差 gain dB，各自跑真的偵測器，再加 0～80ms 網路抖動送給裁判。
 */
function table(seed, talks, { sec, gain = 0, loss = [6, 18], jitter = 0.08, noise = -60, reverb = 0.12 } = {}) {
  const r = rng(seed), D = [...Array(N)].map((_, i) => [...Array(N)].map((_, j) => i === j ? 0 : 0)), msgs = [];
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) D[i][j] = D[j][i] = loss[0] + (loss[1] - loss[0]) * r();
  const said = talks.map(k => ({ ...k, wave: speech(r, F0[k.who], k.n, { db: k.db ?? -26 }) })), G = D.map(() => (r() * 2 - 1) * gain);
  for (let ph = 0; ph < N; ph++) {
    const sig = room(r, sec, noise), det = createDetector();
    for (const s of said) { const far = ph === s.who ? 0 : 1, a = undb(-D[ph][s.who]); mix(sig, s.wave, s.at + far * 0.004, a); if (far) { mix(sig, s.wave, s.at + 0.023, a * reverb * 2); mix(sig, s.wave, s.at + 0.041, a * reverb); } }
    const g = undb(G[ph]); for (let i = 0; i < sig.length; i++) sig[i] *= g;
    for (let t = 0.05 + ph * 0.003; t < sec; t += 0.02) { const e = t * SR | 0; for (const b of det.push(sig.subarray(e - 2048, e), SR, t).barks) msgs.push({ at: t + 0.02 + jitter * r(), pid: 'p' + ph, bark: b, t }); }
  }
  msgs.sort((a, b) => a.at - b.at);
  const arb = createArbiter(), pass = [], hush = []; let i = 0, wait = 0;
  for (let t = 0; t < sec + 1; t += 1 / 30) { while (i < msgs.length && msgs[i].at <= t) { arb.push(msgs[i].pid, { ...msgs[i].bark, _: msgs[i] }, msgs[i].at); i++; } const o = arb.tick(t); for (const x of o.pass) { wait = Math.max(wait, t - x.bark._.at); pass.push({ pid: x.pid, t: x.bark._.t }); } hush.push(...o.hush); }
  const speaking = (pid, t) => said.some(s => 'p' + s.who === pid && t > s.at && t < s.at + s.wave.length / SR + 0.25), anyone = t => said.filter(s => t > s.at && t < s.at + s.wave.length / SR + 0.25).length;
  return { msgs, pass, hush, wait, right: pass.filter(p => (p.ok = speaking(p.pid, p.t))).length, raw: msgs.filter(m => speaking(m.pid, m.t)).length, dur: t => anyone(t) };
}
const turns = (seed, rounds) => { const r = rng(seed), out = []; let at = 1.2; for (let k = 0; k < rounds; k++) { out.push({ who: k % N, at, n: 5 + (r() * 4 | 0), db: -28 + 6 * r() }); at += 2.6; } return { talks: out, sec: at + 0.5 }; };

test('輪流說話（6 支手機、差 6～18dB、網路抖動 80ms）：叫對狗 ≥ 95%，本人的聲音留下 ≥ 95%', () => {
  let right = 0, pass = 0, raw = 0, msgs = 0, wait = 0;
  for (const seed of [1, 2, 3]) { const { talks, sec } = turns(seed, 12), o = table(seed, talks, { sec }); right += o.right; pass += o.pass.length; raw += o.raw; msgs += o.msgs.length; wait = Math.max(wait, o.wait); }
  console.log(`# 沒裁判：叫對 ${(raw / msgs * 100).toFixed(0)}%（${msgs} 聲）→ 有裁判：叫對 ${(right / pass * 100).toFixed(1)}%，本人留下 ${(right / raw * 100).toFixed(1)}%，最多等 ${(wait * 1000).toFixed(0)}ms`);
  assert.ok(raw / msgs < 0.5, '這個情境本來就該很糟'); assert.ok(right / pass >= 0.95, `叫對 ${right}/${pass}`); assert.ok(right / raw >= 0.95, `本人留下 ${right}/${raw}`); assert.ok(wait <= 0.3);
});

test('手機靈敏度差到 ±6dB：叫對 ≥ 85%（越玩越準，因為會自己校正）', () => {
  let right = 0, pass = 0, raw = 0; for (const seed of [11, 12, 13]) { const { talks, sec } = turns(seed, 18), o = table(seed, talks, { sec, gain: 6, noise: -75 }); const late = o.pass.filter(p => p.t > sec * 0.4); console.log(`# 前段／後段叫對 ${o.pass.filter(p => p.t <= sec * 0.4 && p.ok).length}/${o.pass.filter(p => p.t <= sec * 0.4).length}　${late.filter(p => p.ok).length}/${late.length}`); right += o.right; pass += o.pass.length; raw += o.raw; }
  console.log(`# 靈敏度 ±6dB：叫對 ${(right / pass * 100).toFixed(1)}%，本人留下 ${(right / raw * 100).toFixed(1)}%`); assert.ok(right / pass >= 0.85 && right / raw >= 0.85, `${right}/${pass} ${right}/${raw}`);
});

test('兩個人同時大叫：兩隻都叫得出來，旁邊四隻閉嘴', () => {
  let right = 0, pass = 0; const both = []; for (const seed of [21, 22, 23, 24]) { const o = table(seed, [{ who: seed % N, at: 1.2, n: 8, db: -24 }, { who: (seed + 3) % N, at: 1.25, n: 8, db: -25 }], { sec: 4.5 }); right += o.right; pass += o.pass.length; both.push(new Set(o.pass.map(p => p.pid)).size >= 2 && [seed % N, (seed + 3) % N].every(w => o.pass.some(p => p.pid === 'p' + w))); }
  console.log(`# 兩人同時：叫對 ${(right / pass * 100).toFixed(1)}%`); assert.ok(both.every(Boolean), both.join()); assert.ok(right / pass >= 0.85, `${right}/${pass}`);
});

test('一個大聲一個小聲（差 6dB）同時說：小聲那隻也不會整段消失', () => {
  let quiet = 0, raw = 0; for (const seed of [31, 32, 33, 34]) { const w = seed % N, z = (seed + 2) % N, o = table(seed, [{ who: w, at: 1.2, n: 9, db: -23 }, { who: z, at: 1.25, n: 9, db: -29 }], { sec: 5 }); quiet += o.pass.filter(p => p.pid === 'p' + z).length; raw += o.msgs.filter(m => m.pid === 'p' + z).length; }
  console.log(`# 小聲的留下 ${quiet}/${raw}`); assert.ok(quiet / raw >= 0.45, `${quiet}/${raw}`);
});

test('主人說話：主人的手機當比較對象，沒有狗會叫', () => {
  const a = createArbiter(), b = (snr, hz = 180) => ({ snr, hz, dur: 0.3 }); a.push('own', b(38), 1, true); a.push('p1', b(27, 182), 1.04); a.push('p2', b(24, 91), 1.07); // 小聲聽錯一個八度也認得
  const o = a.tick(1.3); assert.deepEqual(o.pass, []); assert.deepEqual(o.hush.map(x => x.pid).sort(), ['p1', 'p2']);
});

test('細節：先到不佔便宜、差很少兩隻都叫、按鈕叫直接放行、壞資料、全員到齊不用等', () => {
  const b = (snr, hz = 200, dur = 0.3) => ({ snr, hz, dur }), run = l => { const a = createArbiter(); for (const [p, x, t] of l) a.push(p, x, t); return a.tick(l.at(-1)[2] + 0.26); };
  let o = run([['p1', b(20), 5], ['p2', b(32), 5.15]]); assert.deepEqual([o.pass.map(x => x.pid), o.hush.map(x => x.pid)], [['p2'], ['p1']]);
  o = run([['p1', b(30), 5], ['p2', b(31.5), 5.05]]); assert.equal(o.pass.length, 2);
  o = run([['p1', b(30, 120), 5], ['p2', b(26, 260), 5.05]]); assert.equal(o.pass.length, 2, '音高不同＝兩個人');
  o = run([['p1', b(20), 5], ['p1', b(32), 5.1]]); assert.equal(o.pass.length, 2, '自己不會壓自己');
  const a = createArbiter(); assert.equal(a.push('p1', { loud: 1, pitch: 0.5, dur: 0.3 }, 1), false); for (const bad of [NaN, Infinity, '30', null]) assert.equal(a.push('p1', { snr: bad, hz: 200, dur: 0.3 }, 1), false); assert.equal(a.next(1), null);
  a.push('p1', b(30), 2); assert.ok(Math.abs(a.next(2) - 0.25) < 1e-9); assert.equal(a.tick(2.1).pass.length, 0); a.push('p2', b(15), 2.1); a.hurry(2, 2.1); assert.equal(a.tick(2.1).pass.length, 1);
  a.push('p3', b(12), 2.2); a.hurry(9, 2.2); assert.deepEqual(a.tick(2.5).hush.map(x => x.pid), ['p3'], '遲到的漏音也擋得住');
});

test('連按不洗版：一開始讓你叫個夠，之後每秒最多約 1～2 聲；別人不受影響', () => {
  const q = createQuota(); let n = 0; for (let t = 0; t < 10; t += 0.1) if (q('p1', t)) n++; assert.ok(n >= 15 && n <= 22, String(n)); assert.equal(q('p2', 10), true); assert.equal(q('p1', 14), true);
});
