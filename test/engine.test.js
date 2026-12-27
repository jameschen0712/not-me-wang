// 規則引擎測試：流程、拆家、監視器、審問、判決、分數、斷線、資訊隔離
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, STEP } from '../src/engine/engine.js';
import { DOGS, OBJECTS, RULES, objById } from '../src/data.js';
import { hashSeed, makeRng } from '../src/engine/rng.js';

const mk = (n = 4, o = {}) => new Game({ mode: 'full', seed: 5, players: DOGS.slice(0, n).map((d, i) => ({ id: 'p' + i, name: d.name, dog: d.id, bot: !!o.bots, mic: true })), ...o });
const until = (g, phase, max = 400) => { for (let i = 0; i < max * 30 && g.phase !== phase; i++) g.tick(STEP); assert.equal(g.phase, phase); };
// 把貓關起來，免得干擾單一規則的測試
const noCat = g => { g.cat.plan = []; g.cat.job = null; };
const put = (g, id, objId) => { const d = g.dogs.get(id), o = objById[objId]; Object.assign(d, { room: o.room, x: o.x, y: o.y }); return d; };
const give = (g, objId, owner, level) => Object.assign(g.objects.get(objId), { owner, level, lastUp: 10 });
const mischief = (n, o) => { const g = mk(n, o); until(g, 'mischief'); noCat(g); return g; };
const court = (setup, n = 4, o) => { const g = mischief(n, o); setup(g); until(g, 'interrogate'); return g; };

for (const mode of ['full', 'quick']) test(`${mode}：全電腦整場跑完，每人當過一次主人`, () => {
  for (let n = 3; n <= 6; n++) {
    const g = mk(n, { mode, bots: true, seed: n }), owners = [], phases = new Set();
    for (let i = 0; i < 4000 && !g.done; i++) { g.tick(0.5); phases.add(g.phase); if (owners.at(-1) !== g.ownerId) owners.push(g.ownerId); }
    assert.ok(g.done); assert.equal(g.phase, 'final'); assert.equal(g.history.length, n);
    assert.equal(new Set(owners).size, n);
    assert.deepEqual([...phases].sort(), ['leave', mode === 'full' ? 'mischief' : 'pick', 'keys', 'interrogate', 'verdict', 'truth', 'score', 'final'].sort());
    const s = g.viewFor('p0').score;
    assert.equal(s.awards.length, 3); for (const a of s.awards) assert.ok(a.id && a.title && a.why);
    const best = Math.max(...s.rows.map(r => r.after));
    assert.deepEqual(s.winnerIds, s.rows.filter(r => r.after === best).map(r => r.id));
    // 分數等於每局收入總和
    for (const r of s.rows) assert.equal(r.after, g.history.reduce((a, h) => a + (h.ownerId === r.id ? h.ownerGain : h.results.find(x => x.id === r.id).gain), 0));
  }
});

test('同 seed 同輸入結果一致；大 dt 與小 dt 一致；不同 seed 不同', () => {
  const run = (dt, seed) => { const g = mk(5, { bots: true, seed }); for (let i = 0; i < 1e5 && !g.done; i++) g.tick(dt); return JSON.stringify([g.history, g.viewFor('p2')]); };
  const a = run(STEP, 9); assert.equal(a, run(STEP, 9)); assert.equal(a, run(1, 9)); assert.equal(a, run(37.3, 9)); assert.notEqual(a, run(STEP, 10));
});

test('全真人都不動也會靠逾時走完整場', () => {
  for (const mode of ['full', 'quick']) { const g = mk(3, { mode }); for (let i = 0; i < 2000 && !g.done; i++) g.tick(1); assert.ok(g.done); assert.equal(g.scoreView.awards.length, 3); }
});

test('咬：滿 1 級才算自己的，離開清零，別人不能碰，3 級封頂', () => {
  const g = mischief(); const d = put(g, 'p1', 'slipper');
  g.input('p1', { t: 'bite', on: true }); g.tick(3); assert.equal(d.act, 'bite'); assert.ok(g.viewFor('p1').house.objects.find(o => o.id === 'slipper').prog > 0.7);
  g.input('p1', { t: 'bite', on: false }); g.tick(0.1);
  assert.equal(g.viewFor('p1').house.objects.find(o => o.id === 'slipper').prog, 0);
  g.input('p1', { t: 'bite', on: true }); g.tick(3.9); assert.equal(g.objects.get('slipper').level, 0);
  put(g, 'p2', 'slipper'); g.input('p2', { t: 'bite', on: true }); g.tick(0.2);
  assert.equal(g.objects.get('slipper').owner, 'p1'); assert.deepEqual(g.viewFor('p1').mine, ['slipper']);
  assert.ok(g.drainEvents('p2').some(e => e.e === 'taken')); assert.equal(g.dogs.get('p2').biting, null);
  g.input('p2', { t: 'bite', on: true }); g.tick(0.2); assert.equal(g.dogs.get('p2').biting, null);
  g.tick(23); assert.equal(g.objects.get('slipper').level, 3); assert.equal(d.biting, null);
});

test('咬的時候不會移動；第 2 級中途離開不會掉級', () => {
  const g = mischief(); const d = put(g, 'p1', 'cake'); const x = d.x;
  g.input('p1', { t: 'bite', on: true }); g.input('p1', { t: 'move', x: 1, y: 0 }); g.tick(5); assert.equal(d.x, x);
  g.input('p1', { t: 'bite', on: false }); g.tick(0.5); assert.ok(d.x > x); assert.equal(g.objects.get('cake').level, 1); assert.equal(g.objects.get('cake').owner, 'p1');
});

test('走路會換房間，兩端有牆', () => {
  const g = mischief(); const d = g.dogs.get('p1'); d.room = 0; d.x = 50;
  g.input('p1', { t: 'move', x: 1, y: 0 }); g.tick(2); assert.equal(d.room, 1); g.tick(8); assert.equal(d.room, 2); assert.ok(d.x <= 100);
  g.input('p1', { t: 'move', x: -1, y: -1 }); g.tick(20); assert.equal(d.room, 0); assert.ok(d.x >= 0 && d.y >= 0 && d.y <= 30);
});

test('碎屑：碰到全部轉給對方，不會立刻彈回；分開再碰才再轉', () => {
  const g = mischief(); const a = put(g, 'p1', 'sofa'), b = put(g, 'p2', 'sofa'), c = g.dogs.get('p3'); c.room = 2;
  a.crumbs = ['white', 'brown']; b.x = a.x + 20;
  g.input('p1', { t: 'move', x: 1, y: 0 }); g.tick(0.55); g.input('p1', { t: 'move', x: 0, y: 0 });
  assert.deepEqual(a.crumbs, []); assert.deepEqual(b.crumbs, ['white', 'brown']);
  b.x = a.x + 3; g.input('p2', { t: 'move', x: 0, y: 1 }); g.tick(4); assert.deepEqual(a.crumbs, []);
  b.x = a.x + 30; g.tick(0.1); g.input('p2', { t: 'move', x: -1, y: 0 }); b.y = a.y; g.tick(1); assert.equal(a.crumbs.length, 2);
});

test('監視器：每局一次、預告 0.7 秒、直播 3 秒、只看得到那間房、不動的坐好', () => {
  const g = mischief(5); const a = put(g, 'p1', 'cake'), b = g.dogs.get('p2'), c = put(g, 'p3', 'sofa'); b.room = 1; b.x = 60; b.y = 20;
  g.input('p1', { t: 'cam', room: 1 }); assert.equal(g.cam, null);          // 狗不能用
  for (const room of [-1, 3, 1.5, 'x', null]) g.input('p0', { t: 'cam', room }); assert.equal(g.cam, null);
  g.input('p1', { t: 'bite', on: true }); g.input('p0', { t: 'cam', room: 1 });
  g.tick(0.5); let o = g.viewFor('p0').office; assert.equal(o.cam.state, 'warn'); assert.equal(o.live, null); assert.equal(o.looks, 0);
  assert.equal(g.viewFor('p2').house.cam.state, 'warn');
  g.tick(0.4); o = g.viewFor('p0').office; assert.equal(o.live.room, 1);
  assert.ok(!o.live.dogs.some(d => d.id === 'p3')); assert.equal(o.live.dogs.find(d => d.id === 'p1').act, 'bite'); assert.equal(o.live.dogs.find(d => d.id === 'p2').act, 'sit');
  g.tick(3.2); o = g.viewFor('p0').office; assert.equal(o.live, null); assert.equal(o.cam, null);
  assert.equal(o.photo.room, 1); assert.equal(o.photo.dogs.find(d => d.id === 'p1').act, 'bite');
  g.input('p0', { t: 'cam', room: 0 }); assert.equal(g.cam, null); assert.ok(a && c);
});

test('叫聲：主人聽得到是誰、不知道在哪；沒開麥平均約 20 秒自己叫，開麥的不會', () => {
  const g = mischief(); g.drainEvents('p0'); g.drainEvents('p2');
  g.input('p1', { t: 'bark', loud: 9, pitch: -3, dur: 99 });
  const e = g.drainEvents('p0').find(e => e.e === 'bark'); assert.deepEqual(e, { e: 'bark', id: 'p1', loud: 1, pitch: 0, dur: 3 });
  assert.equal(typeof g.drainEvents('p2').find(e => e.e === 'bark').room, 'number');
  assert.deepEqual(g.viewFor('p0').office.feed.filter(f => f.kind === 'bark').map(f => Object.keys(f).sort()), [['at', 'id', 'kind']]);
  let n = 0, quiet = 0;
  for (let seed = 0; seed < 40; seed++) { const h = mk(4, { seed }); h.setMic('p1', false); until(h, 'mischief'); h.tick(59); n += h.byId.get('p1').stats.barks; quiet += h.byId.get('p2').stats.barks; }
  assert.equal(quiet, 0); const gap = 40 * 59 / n; assert.ok(gap > 14 && gap < 27, `平均 ${gap} 秒`);
});

test('貓：不超過上限、不碰有主的、最多 2 級、開場不搶、時間分散（兩種玩法）', () => {
  for (const mode of ['full', 'quick']) for (let n = 3; n <= 6; n++) {
    let some = 0;
    for (let seed = 0; seed < 25; seed++) {
      const g = mk(n, { mode, seed }), at = []; until(g, mode === 'full' ? 'mischief' : 'pick'); give(g, 'cake', 'p1', 1);
      for (let i = 0; i < 65 * 30 && g.phase !== 'keys'; i++) { const before = g.objects.size && [...g.objects.values()].filter(o => o.owner === 'cat').length; g.tick(STEP); if ([...g.objects.values()].filter(o => o.owner === 'cat').length > before) at.push(g.t); }
      const cat = [...g.objects.values()].filter(o => o.owner === 'cat'); some += cat.length;
      assert.ok(cat.length <= RULES.catObjects(n)); assert.ok(cat.every(o => o.level <= 2)); assert.equal(g.objects.get('cake').owner, 'p1');
      if (at.length) assert.ok(at[0] >= (mode === 'full' ? 4 : 1.5), `太早 ${at[0]}`);
      if (at.length > 2) assert.ok(at.at(-1) - at[0] > (mode === 'full' ? 12 : 3));
    }
    assert.ok(some > 15, `${mode} ${n} 人貓幾乎沒動 ${some}`);
  }
});

test('quick：先搶先贏、一次 1.6 秒、忙碌中不能點別的；蹭碎屑', () => {
  const g = mk(4, { mode: 'quick' }); until(g, 'pick'); noCat(g);
  g.input('p1', { t: 'pick', objId: 'cake' }); g.input('p2', { t: 'pick', objId: 'cake' }); g.input('p1', { t: 'pick', objId: 'sofa' });
  assert.ok(g.drainEvents('p2').some(e => e.e === 'taken'));
  assert.equal(g.viewFor('p1').pick.busy.objId, 'cake'); assert.equal(g.viewFor('p2').pick.busy, null);
  g.tick(1.5); assert.equal(g.objects.get('cake').level, 0); g.tick(0.2); assert.equal(g.objects.get('cake').level, 1); assert.equal(g.objects.get('sofa').owner, null);
  for (let i = 0; i < 3; i++) { g.input('p1', { t: 'pick', objId: 'cake' }); g.tick(1.7); } assert.equal(g.objects.get('cake').level, 3);
  g.dogs.get('p1').crumbs = ['brown']; g.dogs.get('p2').crumbs = []; g.input('p1', { t: 'rub', target: 'p2' }); assert.equal(g.dogs.get('p2').crumbs.length, 0);
  until(g, 'keys'); for (const target of ['p1', 'p0', 'cat', 'zz', null]) g.input('p1', { t: 'rub', target }); assert.deepEqual(g.dogs.get('p1').crumbs, ['brown']);
  g.input('p1', { t: 'rub', target: 'p2' }); assert.deepEqual(g.dogs.get('p2').crumbs, ['brown']); assert.deepEqual(g.dogs.get('p1').crumbs, []);
  g.input('p2', { t: 'rub', target: 'p1' }); assert.deepEqual(g.dogs.get('p1').crumbs, []); g.tick(3.1); g.input('p2', { t: 'rub', target: 'p1' }); assert.deepEqual(g.dogs.get('p1').crumbs, ['brown']);
});

test('沒咬滿 1 級就鑰匙響：不算壞', () => {
  const g = mk(4, { mode: 'quick' }); until(g, 'pick'); noCat(g); g.tick(13.3); g.input('p1', { t: 'pick', objId: 'cake' }); g.objects.get('sofa').owner = 'p2'; until(g, 'keys');
  assert.equal(g.objects.get('sofa').owner, null);
});

test('審問：反應 4 秒、揭曉 3 秒、最多 3 次；指誰先保密；真兇尾巴 1.8 倍；羞恥圈不晃', () => {
  const g = court(g => { give(g, 'cake', 'p1', 2); g.byId.get('p3').cone = true; });
  g.input('p1', { t: 'ask', objId: 'cake' }); g.input('p0', { t: 'ask', objId: 'sofa' }); assert.equal(g.ask, null);
  g.input('p0', { t: 'ask', objId: 'cake' }); assert.equal(g.ask.stage, 'react');
  assert.equal(g.viewFor('p1').tailForce, RULES.guiltyTail); assert.equal(g.viewFor('p2').tailForce, 1); assert.equal(g.viewFor('p3').tailForce, 0); assert.ok(!('tailForce' in g.viewFor('p0')));
  for (const target of ['p2', 'p0', 'nope', null]) g.input('p2', { t: 'point', target });
  assert.equal(g.dogs.get('p2').point, null);
  g.input('p2', { t: 'point', target: 'p3' }); g.input('p2', { t: 'point', target: 'p1' }); g.input('p1', { t: 'point', target: 'cat' });
  for (const [who, sees] of [['p0', null], ['p1', null], ['p2', 'p1']]) { const d = g.viewFor(who).court.dogs.find(d => d.id === 'p2'); assert.equal(d.point, sees); assert.equal(d.pointed, true); }
  assert.deepEqual(g.viewFor('p0').court.log, []);
  for (let i = 0; i < 39; i++) { g.input('p1', { t: 'tail', v: i % 2 ? 0.8 : -0.8 }); g.input('p2', { t: 'tail', v: 0.1 }); g.input('p3', { t: 'tail', v: 1 }); g.tick(0.1); }
  assert.equal(g.ask.stage, 'react'); g.tick(0.15); assert.equal(g.ask.stage, 'reveal');
  const l = g.viewFor('p0').court.log[0]; assert.deepEqual(l.points, { p1: 'cat', p2: 'p1' }); assert.ok(Math.abs(l.tails.p1 - 0.8) < 0.05); assert.ok(Math.abs(l.tails.p2 - 0.1) < 0.05); assert.equal(l.tails.p3, 0);
  assert.equal(g.viewFor('p3').court.dogs.find(d => d.id === 'p2').point, 'p1');
  g.input('p2', { t: 'point', target: 'p3' }); assert.equal(g.dogs.get('p2').point, 'p1');       // 揭曉後不能改
  g.input('p0', { t: 'ask', objId: 'cake' }); assert.equal(g.asksLeft, 2); g.input('p0', { t: 'submit' }); assert.equal(g.phase, 'interrogate');
  g.tick(3.1); assert.equal(g.ask, null);
  for (let i = 0; i < 4; i++) { g.input('p0', { t: 'ask', objId: 'cake' }); g.tick(7.2); } assert.equal(g.asksLeft, 0); assert.equal(g.log.length, 3);
  g.input('p0', { t: 'submit' }); assert.equal(g.phase, 'verdict');
});

test('問到一半時間到：等揭曉完才進判決', () => {
  const g = court(g => give(g, 'cake', 'p1', 2)); g.tick(73); g.input('p0', { t: 'ask', objId: 'cake' }); g.tick(5); assert.equal(g.phase, 'interrogate'); assert.equal(g.viewFor('p0').left, 0); g.tick(2.5); assert.equal(g.phase, 'verdict');
});

test('一直不回報尾巴，引擎會自己讓牠晃', () => {
  const g = court(g => give(g, 'cake', 'p1', 2)); g.input('p0', { t: 'ask', objId: 'cake' }); g.tick(4.2);
  const t = g.log[0].tails; assert.ok(t.p1 > t.p2 && t.p2 > 0.1);
});

test('判決：每隻最多 2 件、沒選算貓；說中一件全沒收；下局戴圈；出賣名單', () => {
  const g = court(g => { give(g, 'cake', 'p1', 3); give(g, 'sofa', 'p1', 1); give(g, 'plant', 'p2', 2); give(g, 'paper', 'cat', 1); g.photo = null; });
  g.input('p0', { t: 'ask', objId: 'cake' }); g.input('p2', { t: 'point', target: 'p1' }); g.input('p3', { t: 'point', target: 'p2' }); g.tick(7.2);
  g.input('p0', { t: 'assign', objId: 'cake', to: 'p3' }); g.input('p0', { t: 'assign', objId: 'sofa', to: 'p3' }); g.input('p0', { t: 'assign', objId: 'plant', to: 'p3' }); assert.equal(g.assign.plant, undefined);
  g.input('p0', { t: 'assign', objId: 'sofa', to: null }); g.input('p0', { t: 'assign', objId: 'sofa', to: 'p1' });
  for (const m of [{ objId: 'pillow', to: 'p1' }, { objId: 'plant', to: 'p0' }, { objId: 'plant', to: 'x' }, { objId: '__proto__', to: 'p1' }]) g.input('p0', { t: 'assign', ...m });
  g.input('p1', { t: 'assign', objId: 'sofa', to: 'p2' });
  assert.deepEqual(g.viewFor('p2').court.assign, { cake: 'p3', sofa: 'p1' });
  g.input('p0', { t: 'submit' }); g.input('p0', { t: 'submit' }); assert.equal(g.phase, 'truth');
  const v = g.viewFor('p2'), t = v.truth;
  assert.equal(v.total, 4 * RULES.truthItemFull + RULES.truthEnd);
  assert.deepEqual(t.betrayals, [{ from: 'p2', to: 'p1', objId: 'cake' }]);
  assert.deepEqual(t.results, [{ id: 'p1', treats: 4, caught: true, gain: 0 }, { id: 'p2', treats: 2, caught: false, gain: 2 }, { id: 'p3', treats: 0, caught: false, gain: 0 }]);
  assert.equal(t.ownerGain, 4); assert.equal(t.items.find(i => i.objId === 'plant').accused, 'cat'); assert.equal(t.items.find(i => i.objId === 'paper').hit, true);
  assert.equal(v.players.find(p => p.id === 'p0').score, 0);        // 真相播完前不先爆雷
  until(g, 'score'); assert.deepEqual(g.viewFor('p0').score.rows.map(r => r.after), [4, 0, 2, 0]); assert.ok(!g.viewFor('p0').score.awards);
  until(g, 'leave'); const cones = g.viewFor('p0').players.filter(p => p.cone).map(p => p.id);
  assert.deepEqual(cones, []); assert.equal(g.ownerId, 'p1');       // p1 輪到當主人，不用戴
});

test('什麼都沒壞：跳過審問直接看真相', () => { const g = mischief(); until(g, 'truth', 90); assert.equal(g.truth.items.length, 0); assert.equal(g.viewFor('p0').total, RULES.truthEnd); });

test('真相影片：每件約 3 秒、10fps、做案者正在咬；貓也有；quick 沒有', () => {
  let cat = 0, dog = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const g = mk(4, { bots: true, seed }); until(g, 'truth');
    for (const it of g.viewFor('p0').truth.items) {
      const c = it.clip; assert.equal(c.fps, 10); assert.equal(c.frames.length, 30); assert.equal(c.room, objById[it.objId].room); assert.ok(c.upAt >= 0 && c.upAt < 30);
      if (it.culprit === 'cat') { cat++; assert.ok(c.frames.filter(f => f.cat?.act === 'swipe').length >= 10); }
      else { dog++; assert.ok(c.frames.filter(f => f.dogs.some(d => d.id === it.culprit && d.act === 'bite')).length >= 20); }
    }
  }
  assert.ok(cat > 3 && dog > 20);
  const q = mk(4, { mode: 'quick', bots: true }); until(q, 'truth'); assert.ok(q.truth.items.length && q.truth.items.every(i => i.clip === null));
  assert.equal(q.viewFor('p0').total, q.truth.items.length * RULES.truthItemQuick + RULES.truthEnd);
});

test('所有真人 ready 就提早往下；電腦與斷線的不用等', () => {
  const g = new Game({ mode: 'quick', seed: 3, players: [0, 1, 2, 3].map(i => ({ id: 'p' + i, name: '', dog: DOGS[i].id, bot: i === 3 })) }); g.setConnected('p2', false);
  until(g, 'truth'); g.input('p0', { t: 'ready' }); g.tick(0.1); assert.equal(g.phase, 'truth'); assert.deepEqual(g.viewFor('p1').players.map(p => p.ready), [true, false, true, true]);
  g.input('p1', { t: 'ready' }); g.tick(0.1); assert.equal(g.phase, 'score');
  g.input('p0', { t: 'ready' }); g.input('p1', { t: 'ready' }); g.tick(0.1); assert.equal(g.phase, 'leave'); assert.equal(g.round, 2);
});

test('斷線 10 秒後代打，回來立刻歸還；setBot 也可切換', () => {
  const g = mischief(); g.input('p1', { t: 'move', x: 1, y: 0 }); g.setConnected('p1', false); assert.equal(g.dogs.get('p1').mx, 0);
  let v = g.viewFor('p0').players[1]; assert.deepEqual([v.on, v.bot], [false, false]);
  g.tick(9.5); assert.equal(g.byId.get('p1').takeover, false); g.tick(1); assert.equal(g.viewFor('p0').players[1].bot, true);
  const at = [g.dogs.get('p1').x, g.dogs.get('p1').room].join(); g.tick(12); assert.notEqual([g.dogs.get('p1').x, g.dogs.get('p1').room].join(), at);
  g.setConnected('p1', true); v = g.viewFor('p0').players[1]; assert.deepEqual([v.on, v.bot], [true, false]); assert.equal(g.dogs.get('p1').mx, 0); assert.equal(g.dogs.get('p1').biting, null); assert.deepEqual(g.drainEvents('p1'), []);
  g.input('p1', { t: 'move', x: 1, y: 0 }); assert.equal(g.dogs.get('p1').mx, 1);
  g.setBot('p1', true); g.input('p1', { t: 'move', x: 1, y: 0 }); assert.equal(g.dogs.get('p1').mx, 0); g.setBot('p1', false); g.setBot('nobody', true); g.setConnected('nobody', false); g.setMic('nobody', true);
});

test('主人斷線：電腦接手把審問與判決做完', () => {
  const g = court(g => { give(g, 'cake', 'p1', 3); give(g, 'sofa', 'p2', 1); }); g.setConnected('p0', false); until(g, 'truth'); assert.ok(g.log.length >= 1); assert.ok(g.history[0].items.length === 2);
});

// ───────────── 資訊隔離 ─────────────

const keysOf = (x, out = new Set()) => { if (x && typeof x === 'object') for (const k in x) { if (!Array.isArray(x)) out.add(k); keysOf(x[k], out); } return out; };
const SECRET = ['truthMap', 'mine', 'tailForce', 'house', 'pick', 'owner', 'prog', 'culprit', 'biting', 'truth', 'betrayals', 'lastUp', 'seed'];

for (const mode of ['full', 'quick']) test(`${mode}：真相前主人的 view 與事件沒有任何洩漏欄位`, () => {
  for (let seed = 0; seed < 6; seed++) {
    const g = mk(5, { mode, seed, bots: true }); for (const p of g.players) p.bot = p.id !== 'p0';
    const own = g.viewFor('p0').me; assert.equal(own.role, 'owner');
    while (g.phase !== 'truth') {
      g.tick(0.1); if (g.phase === 'interrogate' && !g.ask && g.asksLeft) g.input('p0', { t: 'ask', objId: g._broken()[g.asksLeft - 1]?.id });
      if (g.phase === 'mischief' && g.t > 20) g.input('p0', { t: 'cam', room: 1 });
      if (g.phase === 'truth') break;
      const v = g.viewFor('p0'), ks = keysOf(v); for (const k of SECRET) assert.ok(!ks.has(k), `${g.phase} 洩漏 ${k}`);
      if (g.phase === 'mischief' || g.phase === 'keys') { const { live, photo, ...rest } = v.office ?? {}; for (const k of ['x', 'y', 'act', 'crumbs', 'dogs', 'objects', 'level']) assert.ok(!keysOf({ ...v, office: rest }).has(k), `${g.phase} 洩漏 ${k}`); }
      if (v.court) for (const d of v.court.dogs) if (g.ask?.stage === 'react') assert.equal(d.point, null);
      const hidden = ['mischief', 'pick', 'keys', 'leave'].includes(g.phase);
      for (const e of g.drainEvents('p0')) {
        assert.ok(['bark', 'noise', 'camWarn', 'camOn', 'phase', 'ask', 'reveal'].includes(e.e), e.e);
        if (e.e === 'bark' && hidden) assert.ok(!('room' in e)); if (e.e === 'noise') assert.deepEqual(Object.keys(e).sort(), ['e', 'room']);
      }
    }
  }
});

test('把真兇整個對調，主人看到的畫面一個字都不變', () => {
  for (const mode of ['full', 'quick']) {
    const g = mk(5, { mode, seed: 8, bots: true });
    const swap = { p1: 'p2', p2: 'p3', p3: 'cat', cat: 'p4', p4: 'p1' }; let n = 0;
    while (g.phase !== 'truth') {
      g.tick(0.5); if (g.phase === 'truth') break;
      const a = JSON.stringify(g.viewFor('p0')), keep = [...g.objects.values()].map(o => o.owner);
      for (const o of g.objects.values()) if (o.owner) o.owner = swap[o.owner];
      assert.equal(JSON.stringify(g.viewFor('p0')), a); n++;
      [...g.objects.values()].forEach((o, i) => { o.owner = keep[i]; });
    }
    assert.ok(n > 40);
  }
});

test('拆家時把狗換位置、換動作，主人（沒看監視器）的畫面不變', () => {
  const g = mischief(); const a = JSON.stringify(g.viewFor('p0'));
  for (const d of g.dogs.values()) Object.assign(d, { room: (d.room + 1) % 3, x: 11, y: 11, act: 'bite', biting: 'sofa', crumbs: ['white'] }); give(g, 'sofa', 'p1', 1);
  assert.equal(JSON.stringify(g.viewFor('p0')), a);
});

test('view 可以完整 JSON 來回；不存在的人拿到 null', () => {
  const g = mk(4, { bots: true }); assert.equal(g.viewFor('x'), null); assert.deepEqual(g.drainEvents('x'), []);
  while (!g.done) { g.tick(1.7); for (const p of g.players) { const v = g.viewFor(p.id); assert.deepEqual(JSON.parse(JSON.stringify(v)), v); } }
});

// ───────────── 亂輸入轟炸 ─────────────

test('隨機亂輸入轟炸 200 場不崩潰，狀態始終合法', () => {
  const types = ['move', 'bite', 'pick', 'rub', 'bark', 'cam', 'ask', 'point', 'tail', 'assign', 'submit', 'ready', 'nope', '__proto__', undefined, 7];
  for (let k = 0; k < 200; k++) {
    const r = makeRng(hashSeed('fuzz', k)), n = 3 + r.int(4), mode = k % 2 ? 'quick' : 'full';
    const g = new Game({ mode, seed: k, players: DOGS.slice(0, n).map((d, i) => ({ id: 'p' + i, name: d.name, dog: d.id, bot: r.chance(0.3), mic: r.chance(0.5) })), firstOwner: r.pick(['p1', 'zz', undefined]) });
    const junk = () => r.pick([null, undefined, NaN, Infinity, -1, 0, 1, 2, 0.5, 1e99, '', 'cat', 'p0', 'p1', 'p2', 'p5', 'sofa', 'cake', 'paper', 'constructor', '__proto__', {}, [], true, false, () => 1]);
    for (let i = 0; i < 20000 && !g.done; i++) {
      for (let j = 0; j < 4; j++) {
        const msg = r.chance(0.05) ? junk() : { t: r.pick(types), x: junk(), y: junk(), on: junk(), objId: r.chance(0.7) ? r.pick(OBJECTS).id : junk(), target: junk(), loud: junk(), pitch: junk(), dur: junk(), room: junk(), v: junk(), to: junk() };
        g.input(r.chance(0.95) ? 'p' + r.int(n) : junk(), msg);
      }
      if (r.chance(0.02)) g.setConnected('p' + r.int(n), r.chance(0.6));
      if (r.chance(0.005)) g.setBot('p' + r.int(n), r.chance(0.4));
      if (r.chance(0.01)) g.setMic('p' + r.int(n), r.chance(0.5));
      if (r.chance(0.01)) g.tick(junk());
      g.tick(r.range(0.02, 1.2));
      if (i % 15 === 0) for (const p of g.players) { const v = g.viewFor(p.id); assert.ok(!/null,"y"|NaN/.test(JSON.stringify(v))); g.drainEvents(p.id); }
      for (const d of g.dogs.values()) { assert.ok(d.x >= 0 && d.x <= 100 && d.y >= 0 && d.y <= 30 && [0, 1, 2].includes(d.room)); assert.ok(Math.abs(d.tail) <= 1); assert.ok(d.crumbs.length <= 2); }
      for (const o of g.objects.values()) assert.ok(o.level >= 0 && o.level <= 3 && (o.owner === null ? o.level === 0 : o.owner === 'cat' || g.dogs.has(o.owner)));
      const cnt = {}; for (const t of Object.values(g.assign)) if (t !== 'cat') assert.ok((cnt[t] = (cnt[t] ?? 0) + 1) <= RULES.maxAccuse);
    }
    assert.ok(g.done, `第 ${k} 場沒跑完`);
  }
});
