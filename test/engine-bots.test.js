// 電腦玩家測試：只用自己的 view、有人類延遲、不發呆、數字落在合理範圍
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/engine/engine.js';
import { createBrain, think } from '../src/engine/bots.js';
import { makeRng } from '../src/engine/rng.js';
import { DOGS } from '../src/data.js';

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
