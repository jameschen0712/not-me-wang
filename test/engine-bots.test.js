// 電腦玩家測試：只用自己的 view、有人類延遲、不發呆、數字落在合理範圍
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/engine/engine.js';
import { createBrain, think } from '../src/engine/bots.js';
import { makeRng } from '../src/engine/rng.js';
import { DOGS } from '../src/data.js';
import { stats } from '../tools/sim.mjs';

const mk = (n, mode, seed) => new Game({ mode, seed, players: DOGS.slice(0, n).map((d, i) => ({ id: 'p' + i, name: d.name, dog: d.id, bot: true })) });

test('think 只靠 JSON 過的 view 就能運作，而且不會改到 view', () => {
  const g = mk(4, 'full', 2), brains = g.players.map((p, i) => [createBrain(makeRng(i)), makeRng(i + 50)]); let sent = 0;
  while (!g.done) { g.tick(0.1); g.players.forEach((p, i) => { const s = JSON.stringify(g.viewFor(p.id)), v = JSON.parse(s); for (const m of think(brains[i][0], v, 0.1, brains[i][1])) { assert.equal(typeof m.t, 'string'); sent++; } assert.equal(JSON.stringify(v), s); }); }
  assert.ok(sent > 100);
});

test('階段一開始不會瞬間反應（至少 0.3 秒）', () => {
  for (let seed = 0; seed < 20; seed++) for (const mode of ['full', 'quick']) {
    const g = mk(5, mode, seed); const seen = {}, orig = g._apply.bind(g);
    g._apply = (p, m) => { const k = g.phase; if (m.t !== 'bark' && !(k in seen)) seen[k] = g.t; orig(p, m); };
    for (let i = 0; i < 160 * 30 && g.phase !== 'truth'; i++) g.tick(1 / 30);
    for (const k in seen) assert.ok(seen[k] >= 0.25, `${k} ${seen[k]}`);
  }
});

test('平衡與活潑度：抓到率、越貪越危險、有人出賣也有人說謊、狗不發呆', () => {
  for (const mode of ['full', 'quick']) {
    let bit = 0, got = 0, snitch = 0, points = 0, idle = 0, dogs = 0; const by = { 1: [0, 0], 2: [0, 0] };
    for (let seed = 0; seed < 40; seed++) {
      const g = mk(4, mode, seed); while (!g.done) g.tick(5);
      for (const r of g.history) {
        snitch += r.betrayals.length; for (const l of r.log) points += Object.keys(l.points).length;
        for (const d of r.results) { dogs++; idle += r.idle[d.id]; const b = r.bites[d.id]; if (b) { bit++; got += d.caught; } if (by[b]) { by[b][1]++; by[b][0] += d.caught; } }
      }
    }
    const rate = got / bit; assert.ok(rate > 0.38 && rate < 0.72, `${mode} 抓到率 ${rate}`);
    assert.ok(by[2][0] / by[2][1] > by[1][0] / by[1][1]);
    assert.ok(snitch > 0 && snitch < points * 0.4); assert.ok(idle / dogs < 15);
  }
});

test('有真人在場：電腦主人開場至少 3 秒才問，揭曉後等 2～4 秒再問，而且來得及問完判完', () => {
  for (let seed = 0; seed < 15; seed++) for (const n of [3, 6]) {
    const g = new Game({ mode: 'quick', seed, firstOwner: 'p1', players: DOGS.slice(0, n).map((d, i) => ({ id: 'p' + i, name: '', dog: d.id, bot: i > 0, mic: true })) });
    const at = []; let end = 0, had = false;
    while (g.phase !== 'truth') { g.tick(1 / 30); if (g.phase === 'interrogate') { if (g.ask && !had) at.push(g.t - end); if (!g.ask && had) end = g.t; had = !!g.ask; } }
    assert.equal(g.log.length, Math.min(g.players.length >= 5 ? 4 : 3, g.truth.items.length));   // 壞得少就沒那麼多件可問
    assert.ok(at[0] >= 3, String(at[0])); for (const w of at.slice(1)) assert.ok(w >= 1.9 && w <= 4.3, String(w));
    assert.equal(Object.keys(g.assign).length, g.truth.items.length);
  }
});

test('easyFirst：只有第 1 局的電腦主人放水、最多喊一次；沒開就不影響', () => {
  const run = (easy, mode) => { let c = 0, b = 0, c2 = 0, b2 = 0, sh = 0; for (let seed = 1; seed <= 60; seed++) {
    const g = new Game({ mode, seed, easyFirst: easy, players: DOGS.slice(0, 4).map((d, i) => ({ id: 'p' + i, name: '', dog: d.id, bot: true })) });
    while (!g.done) g.tick(5); g.history.forEach((r, k) => { if (!k) sh = Math.max(sh, r.shouts.length); for (const d of r.results) if (r.bites[d.id]) { if (k) { b2++; c2 += d.caught; } else { b++; c += d.caught; } } }); }
    return { first: c / b, later: c2 / b2, sh }; };
  for (const mode of ['full', 'quick']) { const a = run(false, mode), e = run(true, mode); assert.ok(e.first < a.first - 0.08, `${mode} ${a.first} ${e.first}`); assert.ok(Math.abs(e.later - a.later) < 0.1); assert.ok(e.sh <= 1); }
});

test('第二版平衡：判中率、多數決不全中、不咬比咬 1 件少賺、很少整局 0 分', () => {
  for (const mode of ['full', 'quick']) for (const n of [4, 6]) {
    const s = stats(n, mode, 40), at = `${mode} ${n} 人`, inc = k => s.inc[k][0] / s.inc[k][1];
    const hit = s.hits / s.items, major = s.majorOk / s.major; assert.ok(hit > 0.36 && hit < 0.62, `${at} 判中 ${hit}`); assert.ok(major > 0.5 && major < 0.72, `${at} 多數決 ${major}`);
    assert.ok(inc('0') < inc('1'), `${at} 不咬 ${inc('0')} 咬一件 ${inc('1')}`); assert.ok(s.zero / s.dogs < 0.25, at);
  }
});

test('電腦狗記仇：被誰指過，就比較常指回去；真兇一定不指自己', () => {
  let back = 0, base = 0; const dogs = ['p1', 'p2', 'p3', 'p4'];
  const v = (log, truth) => ({ round: 1, phase: 'interrogate', left: 60, me: { id: 'p1', role: 'dog' }, players: dogs.map(id => ({ id, score: 0, bot: true, on: true })), tailForce: 1, mine: [], truthMap: { cake: truth },
    court: { objects: [{ id: 'cake', level: 3 }], dogs: dogs.map(id => ({ id, crumbs: [], cone: false, point: null })), ask: { objId: 'cake', stage: 'react', left: 5, total: 5 }, log, heard: [] } });
  for (let k = 0; k < 600; k++) for (const hate of [true, false]) {
    const rng = makeRng(k), b = createBrain(rng), log = hate ? [{ objId: 'cake', points: { p3: 'p1' }, tails: {} }] : []; let to = null;
    for (let i = 0; i < 50; i++) for (const m of think(b, v(log, 'p1'), 0.1, rng)) if (m.t === 'point') to = m.target;
    assert.notEqual(to, 'p1'); if (to === 'p3') hate ? back++ : base++;
  }
  assert.ok(back > base * 1.3, `${back} ${base}`);
});
