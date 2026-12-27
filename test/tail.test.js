// 尾巴手感：用假想真人量，守住「怎麼壓差很多、主人看晃動只能猜對七成多」
import test from 'node:test';
import assert from 'node:assert/strict';
import { measure } from '../tools/tail.mjs';
import { Tail } from '../src/engine/tailsim.js';
import { Game } from '../src/engine/engine.js';
import { DOGS } from '../src/data.js';

test('輕輕反拉最穩 < 按著不動 < 不碰、亂甩；拉過頭比按著不動更晃', () => {
  const r = measure(500); for (const who of ['innocent', 'guilty']) {
    assert.ok(r.steady[who] < r.hold[who] - 0.05 && r.shaky[who] < r.hold[who] - 0.04); assert.ok(r.hold[who] < r.over[who] && r.hold[who] < r.free[who] - 0.1 && r.hold[who] < r.thrash[who] - 0.1);
  }
  for (const k of ['steady', 'shaky', 'hold', 'free']) assert.ok(r[k].pick > 0.68 && r[k].pick < 0.77, `${k} ${r[k].pick}`);
  for (const k in r) assert.ok(r[k].early < r[k].late * 0.8);
});

test('戴羞恥圈不晃；大 dt 不會爆；每次都有 1～2 次抽動、都在第一秒之後', () => {
  for (let s = 0; s < 300; s++) { const T = new Tail(s); assert.ok(T.jerks.length >= 1 && T.jerks.length <= 2 && T.jerks.every(j => j.at > 1 && j.at < 5)); for (let i = 0; i < 50; i++) assert.ok(Math.abs(T.step(0.1, 1.8, i % 2 ? 1 : -1)) <= 1); }
  const T = new Tail(1); for (let i = 0; i < 100; i++) T.step(0.05, 0, null); assert.equal(Math.abs(T.a) < 0.01, true);
});

test('電腦狗的晃動跟假想真人差不多', () => {
  const G = [], I = []; for (let seed = 1; seed <= 40; seed++) { const g = new Game({ mode: 'quick', seed, players: DOGS.slice(0, 5).map((d, i) => ({ id: 'p' + i, name: '', dog: d.id, bot: true })) }); while (!g.done) g.tick(5); for (const r of g.history) for (const l of r.log) { const c = r.items.find(i => i.objId === l.objId).culprit; for (const id in l.tails) if (l.tails[id]) (id === c ? G : I).push(l.tails[id]); } }
  const r = measure(500), mix = who => 0.28 * r.steady[who] + 0.32 * r.shaky[who] + 0.15 * r.over[who] + 0.2 * r.hold[who] + 0.05 * r.free[who], avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(Math.abs(avg(G) - mix('guilty')) < 0.05, `${avg(G)} ${mix('guilty')}`); assert.ok(Math.abs(avg(I) - mix('innocent')) < 0.05, `${avg(I)} ${mix('innocent')}`);
});
