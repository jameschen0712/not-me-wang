// 規則引擎測試：流程、拆家、監視器、審問、判決、分數、斷線、資訊隔離
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, STEP } from '../src/engine/engine.js';
import { DOGS, OBJECTS, RULES, objById } from '../src/data.js';
import { pickStory, spice } from '../src/engine/story.js';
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
    assert.deepEqual([...phases].sort(), ['leave', mode === 'full' ? 'mischief' : 'pick', 'keys', 'interrogate', 'truth', 'score', 'final'].sort());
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
  g.input('p1', { t: 'bite', on: true }); g.tick(2); assert.equal(d.act, 'bite'); assert.ok(g.viewFor('p1').house.objects.find(o => o.id === 'slipper').prog > 0.65);
  g.input('p1', { t: 'bite', on: false }); g.tick(0.1);
  assert.equal(g.viewFor('p1').house.objects.find(o => o.id === 'slipper').prog, 0);
  g.input('p1', { t: 'bite', on: true }); g.tick(2.4); assert.equal(g.objects.get('slipper').level, 0);
  put(g, 'p2', 'slipper'); g.input('p2', { t: 'bite', on: true }); g.tick(0.2);
  assert.equal(g.objects.get('slipper').owner, 'p1'); assert.deepEqual(g.viewFor('p1').mine, ['slipper']);
  assert.ok(g.drainEvents('p2').some(e => e.e === 'taken')); assert.equal(g.dogs.get('p2').biting, null);
  g.tick(2); assert.equal(g.dogs.get('p2').biting, 'sofa');                // 手還按著：自己跳去咬下一樣
  g.tick(8); assert.equal(g.objects.get('slipper').level, 3); assert.equal(d.biting, null); assert.equal(d.want, true);
});

test('按住咬：在房間任何位置，3.5 秒內一定咬得到', () => {
  const g = mischief(3), all = [...g.objects.keys()];
  for (const def of g.defs) for (const only of [false, true]) for (let x = 4; x <= 96; x += 4) for (let y = 2; y <= 28; y += 5) {
    const d = g.dogs.get('p1'); Object.assign(d, { room: def.room, x, y, want: false, biting: null, auto: false }); g.t = 0;
    for (const id of all) Object.assign(g.objects.get(id), { owner: only && id !== def.id ? 'p2' : null, level: only && id !== def.id ? 1 : 0, prog: new Map() });
    g.input('p1', { t: 'bite', on: true }); let t = 0; while (!d.biting && t < 5) { g.tick(STEP); t += STEP; }
    assert.ok(t <= 3.5, `${def.id} 從 ${x},${y} 花了 ${t}`); if (only) assert.equal(d.biting, def.id);
  }
});

test('按住咬＋推方向：聽方向的；沒得咬：留在原地，1 秒最多提示一次', () => {
  const g = mischief(); const d = g.dogs.get('p1'); Object.assign(d, { room: 0, x: 52, y: 15 });
  g.input('p1', { t: 'bite', on: true }); g.input('p1', { t: 'move', x: 0, y: 1 }); const x = d.x; g.tick(0.5); assert.equal(d.x, x); assert.equal(d.biting, null);
  for (const o of ['sofa', 'slipper']) Object.assign(g.objects.get(o), { owner: 'p2', level: 1 }); g.input('p1', { t: 'move', x: 0, y: 0 }); g.drainEvents('p1');
  const at = [d.x, d.y]; g.tick(2.5); assert.deepEqual([d.x, d.y], at); assert.equal(g.drainEvents('p1').filter(e => e.e === 'noTarget').length, 3); assert.equal(d.want, true);
});

test('咬的時候不會移動；第 2 級中途離開不會掉級', () => {
  const g = mischief(); const d = put(g, 'p1', 'cake');
  g.input('p1', { t: 'bite', on: true }); g.tick(0.5); const x = d.x; g.input('p1', { t: 'move', x: 1, y: 0 }); g.tick(3); assert.equal(d.x, x);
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

test('開咬站位：影片、照片、直播裡正在咬的狗和貓，一定在那樣東西的前方兩側、臉朝東西', () => {
  let shots = 0;
  const check = (room, dogs, cat, defs) => {
    for (const d of dogs) if (d.act === 'bite') {
      const o = defs.filter(o => o.room === room).sort((a, b) => Math.abs(a.x - d.x) - Math.abs(b.x - d.x))[0]; shots++;
      assert.ok(d.y > o.y + 0.5 && Math.abs(d.x - o.x) >= 5 && Math.abs(d.x - o.x) <= 18, `${o.id} 狗在 ${d.x},${d.y}`); assert.equal(d.dir, o.x > d.x ? 1 : -1);
    }
    if (cat?.act === 'swipe') { const o = defs.filter(o => o.room === room).sort((a, b) => Math.abs(a.x - cat.x) - Math.abs(b.x - cat.x))[0]; assert.ok(cat.y > o.y + 0.5 && Math.abs(cat.x - o.x) >= 5); }
  };
  for (let seed = 1; seed <= 25; seed++) {
    const g = mk(3 + seed % 4, { bots: true, seed });
    while (!g.done) {
      g.tick(0.1);
      if (g.phase === 'mischief') { const l = g.viewFor(g.ownerId).office.live; if (l) check(l.room, l.dogs, l.cat, g.defs); for (let r = 0; r < 3; r++) { const s = g._roomShot(r); check(r, s.dogs, s.cat, g.defs); } }
      if (g.phase === 'interrogate') for (const p of g.photos) check(p.room, p.dogs, p.cat, g.defs);
      if (g.phase === 'truth' && g.t < 0.2) for (const i of g.truth.items) for (const f of i.clip.frames) check(i.clip.room, f.dogs, f.cat, g.defs);
    }
  }
  assert.ok(shots > 5000);
  // 兩隻搶同一樣：分站兩邊
  const g = mischief(5); for (const id of ['p1', 'p2', 'p3']) { const d = put(g, id, 'sofa'); d.x += 5; g.input(id, { t: 'bite', on: true }); } g.tick(0.4);
  const xs = ['p1', 'p2', 'p3'].map(i => g.dogs.get(i).x); assert.equal(new Set(xs.map(Math.round)).size, 3); assert.ok(xs[0] > 30 && xs[1] < 30);
});

test('敲門：挑東西、完整版鑰匙響時可敲（拆家時不行），1 秒一次，大家都聽到、沒有別的影響', () => {
  for (const [mode, ph] of [['quick', 'pick'], ['full', 'keys']]) {
    const g = mk(4, { mode }); until(g, 'leave'); g.input('p0', { t: 'knock' }); if (mode === 'full') { until(g, 'mischief'); g.drainEvents('p1'); g.input('p0', { t: 'knock' }); assert.ok(!g.drainEvents('p1').some(e => e.e === 'knock')); } until(g, ph); for (const p of g.players) g.drainEvents(p.id); noCat(g); const a = JSON.stringify(g.viewFor('p1'));
    g.input('p1', { t: 'knock' }); g.input('p0', { t: 'knock' }); g.input('p0', { t: 'knock' }); assert.equal(JSON.stringify(g.viewFor('p1')), a);
    for (const p of g.players) assert.deepEqual(g.drainEvents(p.id), [{ e: 'knock' }]); g.tick(1.1); g.input('p0', { t: 'knock' }); assert.equal(g.drainEvents('p2').filter(e => e.e === 'knock').length, 1);
  }
  const q = mk(4, { mode: 'quick' }), len = {}; for (const ph of ['leave', 'pick', 'keys']) { until(q, ph); len[ph] = q.total; } assert.deepEqual(len, { leave: 3, pick: 12, keys: 4 });
});

test('監視器：每局兩次、點下瞬間就拍、預告 0.7 秒、直播 2.5 秒、只看得到那間房、不動的坐好', () => {
  const g = mischief(5); const a = put(g, 'p1', 'cake'), b = g.dogs.get('p2'), c = put(g, 'p3', 'sofa'); b.room = 1; b.x = 60; b.y = 20;
  g.input('p1', { t: 'cam', room: 1 }); assert.equal(g.cam, null);          // 狗不能用
  for (const room of [-1, 3, 1.5, 'x', null]) g.input('p0', { t: 'cam', room }); assert.equal(g.cam, null);
  g.input('p1', { t: 'bite', on: true }); g.tick(0.5); g.input('p0', { t: 'cam', room: 1 });
  g.tick(0.5); let o = g.viewFor('p0').office; assert.equal(o.cam.state, 'warn'); assert.equal(o.looks, 1); assert.equal(o.photos.length, 1); const first = JSON.stringify(o.photos[0]); assert.equal(o.photos[0].kind, 'snap'); assert.equal(o.photos[0].room, 1); assert.equal(o.photos[0].dogs.find(d => d.id === 'p1').act, 'bite');
  assert.deepEqual(o.live.snap, o.photos[0]); assert.deepEqual(o.live.dogs, o.photos[0].dogs);          // 亮燈前停在那一格
  g.input('p1', { t: 'bite', on: false });
  assert.equal(g.viewFor('p2').house.cam.state, 'warn');
  g.tick(0.4); o = g.viewFor('p0').office; assert.equal(o.live.room, 1);
  assert.ok(!o.live.dogs.some(d => d.id === 'p3')); assert.equal(o.live.dogs.find(d => d.id === 'p1').act, 'sit'); assert.equal(o.live.dogs.find(d => d.id === 'p2').act, 'sit');
  g.tick(1.5); assert.ok(g.viewFor('p0').office.live); assert.equal(JSON.stringify(g.viewFor('p0').office.live.snap), first);
  g.tick(1.2); o = g.viewFor('p0').office; assert.equal(o.live, null); assert.equal(o.cam, null);
  assert.equal(o.photos.length, 1); assert.equal(JSON.stringify(o.photos[0]), first);
  g.input('p0', { t: 'cam', room: 0 }); assert.equal(g.cam.room, 0); g.tick(3.5); o = g.viewFor('p0').office; assert.equal(o.looks, 0); assert.equal(o.photos.length, 2); assert.equal(JSON.stringify(o.photos[0]), first); assert.equal(o.photos[1].room, 0);
  g.input('p0', { t: 'cam', room: 2 }); assert.equal(g.cam, null); assert.ok(a && c);
});

test('拆家最後一刻才偷看：照片照樣留下；三扇窗只給時間和熱度', () => {
  const g = mischief(); give(g, 'cake', 'p1', 1); g.tick(38.9); g.input('p0', { t: 'cam', room: 1 }); until(g, 'interrogate'); assert.equal(g.viewFor('p0').court.photos.length, 1);
  const h = mischief(); let o = h.viewFor('p0').office; assert.deepEqual(o.rooms, [0, 1, 2].map(() => ({ noiseAt: -99, hot: 0 }))); assert.ok(!('feed' in o) && !('photo' in o));
  h.tick(5); h._noise(1); o = h.viewFor('p0').office; assert.equal(o.rooms[1].noiseAt, h.viewFor('p0').now); const a = o.rooms[1].hot; assert.ok(a > 0.5 && a <= 1); assert.equal(o.rooms[0].hot, 0);
  h.tick(1.5); assert.ok(h.viewFor('p0').office.rooms[1].hot < a); h.tick(2); assert.equal(h.viewFor('p0').office.rooms[1].hot, 0);
});

test('喊話：只聽得到「誰」、只算定格時在咬的；2 次、隔 6 秒、最後 4 秒不行', () => {
  const g = mischief(5); put(g, 'p1', 'sofa'); put(g, 'p2', 'paper'); const w = g.dogs.get('p3'); w.room = 1; w.x = 5; g.dogs.get('p4').room = 1;
  for (const id of ['p1', 'p2']) g.input(id, { t: 'bite', on: true }); g.input('p3', { t: 'move', x: 1, y: 0 }); g.tick(1); g.drainEvents('p0'); g.drainEvents('p1'); g.drainEvents('p4');
  g.input('p1', { k: 'shout' }); assert.equal(g.shout, null);
  g.input('p0', { k: 'shout' }); assert.equal(g.viewFor('p1').house.shout.phase, 'warn'); assert.ok(g.drainEvents('p4').some(e => e.e === 'shout'));
  g.tick(0.5); g.input('p2', { t: 'bite', on: false }); const kept = g.objects.get('paper').prog.get('p2'); assert.ok(kept > 0.2);
  g.tick(0.6); const h = g.viewFor('p1').house.shout; assert.equal(h.phase, 'freeze'); assert.equal(h.heard, true); assert.equal(g.viewFor('p2').house.shout.heard, false);
  g.input('p2', { t: 'bite', on: true }); g.tick(0.5); assert.equal(g.dogs.get('p2').biting, null);       // 定格時不能開始咬
  const o = g.viewFor('p0').office; assert.deepEqual(o.shouts.map(s => s.heard), [['p1']]); assert.deepEqual(Object.keys(o.shouts[0]).sort(), ['at', 'heard', 'left']); assert.equal(o.shoutsLeft, 1);
  assert.deepEqual(g.drainEvents('p0').filter(e => e.e === 'shoutHeard'), [{ e: 'shoutHeard', id: 'p1' }]); assert.ok(g.drainEvents('p1').some(e => e.e === 'shoutHeard')); assert.ok(!g.drainEvents('p4').some(e => e.e === 'shoutHeard'));
  g.tick(1.2); assert.equal(g.viewFor('p1').house.shout, null); assert.equal(g.dogs.get('p2').biting, 'paper'); assert.ok(g.objects.get('paper').prog.get('p2') >= kept);   // 接續進度
  g.input('p0', { k: 'shout' }); assert.equal(g.shout, null); g.tick(4); g.input('p0', { t: 'shout' }); assert.ok(g.shout); g.tick(7); g.input('p0', { t: 'shout' }); assert.equal(g.shoutsLeft, 0); assert.equal(g.shout, null);
  const late = mischief(); late.tick(36.5); late.input('p0', { k: 'shout' }); assert.equal(late.shout, null);
  until(g, 'interrogate'); assert.deepEqual(g.viewFor('p2').court.heard, ['p1', 'p2'].filter(i => g.shouts.some(s => s.heard.includes(i))));
  const q = mk(4, { mode: 'quick' }); until(q, 'pick'); q.input('p0', { k: 'shout' }); assert.equal(q.shout, null);
});

test('喊話後太久沒回來：進度照樣清零', () => {
  const g = mischief(); put(g, 'p1', 'sofa'); g.input('p1', { t: 'bite', on: true }); g.tick(2); g.input('p0', { k: 'shout' }); g.tick(0.3); g.input('p1', { t: 'bite', on: false });
  g.tick(3); assert.ok(g.objects.get('sofa').prog.has('p1')); g.tick(1.5); assert.ok(!g.objects.get('sofa').prog.has('p1'));
});

test('firstOwner：可指定（含電腦）第一局當主人，之後照順序輪', () => {
  const g = new Game({ mode: 'quick', seed: 1, firstOwner: 'b2', players: [{ id: 'me', name: '我', dog: 'yuan' }, { id: 'b1', name: '', dog: 'mochi', bot: true }, { id: 'b2', name: '', dog: 'awoo', bot: true }] });
  assert.equal(g.ownerId, 'b2'); assert.equal(g.viewFor('me').me.role, 'dog'); const o = []; for (let i = 0; i < 2000 && !g.done; i++) { if (o.at(-1) !== g.ownerId) o.push(g.ownerId); g.tick(1); } assert.deepEqual(o, ['b2', 'me', 'b1']);
});

test('叫聲：主人聽得到是誰、不知道在哪；沒開麥平均約 20 秒自己叫，開麥的不會', () => {
  const g = mischief(); g.drainEvents('p0'); g.drainEvents('p2');
  g.input('p1', { t: 'bark', loud: 9, pitch: -3, dur: 99 });
  const e = g.drainEvents('p0').find(e => e.e === 'bark'); assert.deepEqual(e, { e: 'bark', id: 'p1', loud: 1, pitch: 0, dur: 3 });
  assert.equal(typeof g.drainEvents('p2').find(e => e.e === 'bark').room, 'number');
  let n = 0, quiet = 0;
  for (let seed = 0; seed < 40; seed++) { const h = mk(4, { seed }); h.setMic('p1', false); until(h, 'mischief'); h.tick(39); n += h.byId.get('p1').stats.barks; quiet += h.byId.get('p2').stats.barks; }
  assert.equal(quiet, 0); const gap = 40 * 39 / n; assert.ok(gap > 14 && gap < 27, `平均 ${gap} 秒`);
});

test('抽東西：每間房左右各一、第一局固定原本六樣、白色 2～4 樣、同場不重複、view 只有這六樣', () => {
  const used = new Set();
  for (let seed = 0; seed < 60; seed++) {
    const g = mk(6, { seed, mode: seed % 2 ? 'quick' : 'full' }), seen = [];
    for (let r = 1; r <= 6; r++) {
      const ids = g.defs.map(d => d.id); assert.deepEqual(g.defs.map(d => d.room + d.slot), ['0L', '0R', '1L', '1R', '2L', '2R']);
      if (r === 1) assert.deepEqual(ids, ['sofa', 'slipper', 'cake', 'plant', 'paper', 'pillow']); else assert.ok(ids.filter(i => seen.at(-1).includes(i)).length <= 3);
      const w = g.defs.filter(d => d.crumb === 'white').length; assert.ok(w >= 2 && w <= 4); seen.push(ids); ids.forEach(i => used.add(i));
      until(g, g.mode === 'full' ? 'mischief' : 'pick'); const v = g.viewFor(g.dogsP()[0].id); assert.deepEqual((v.house ?? v.pick).objects.map(o => o.id), ids);
      if (r < 6) { until(g, 'score'); until(g, 'leave'); }
    }
    assert.equal(new Set(seen.map(String)).size, 6);
  }
  assert.equal(used.size, 12);
});

test('東西的取捨：同一個位置的兩樣，沒有誰在速度、安靜、乾淨三方面全贏', () => {
  for (const o of OBJECTS) { const m = OBJECTS.find(q => q.base && q.room === o.room && q.slot === o.slot); assert.deepEqual([o.x, o.y], [m.x, m.y]); }
  const sum = a => a.reduce((x, y) => x + y, 0), f = o => [sum(o.lv), o.lv.reduce((s, t, i) => s + t * o.noise[i], 0), sum(o.face)];
  for (const a of OBJECTS) for (const b of OBJECTS) if (a !== b && a.room === b.room && a.slot === b.slot) assert.ok(f(a).some((x, i) => x > f(b)[i] + 1e-9), `${a.name} 全面贏過 ${b.name}`);
});

test('這局沒抽到的東西：點、咬、問、判都沒反應', () => {
  const g = mk(4, { mode: 'quick' }); until(g, 'pick'); g.input('p1', { t: 'pick', objId: 'bear' }); assert.equal(g.dogs.get('p1').busy, null);
  g.input('p1', { t: 'pick', objId: 'cake' }); until(g, 'interrogate'); g.input('p0', { t: 'ask', objId: 'bear' }); assert.equal(g.ask, null); g.input('p0', { t: 'assign', objId: 'bear', to: 'p1' }); assert.deepEqual(g.assign, {});
});

test('quick 保底：在線真人狗都有第一樣之前，誰都不能拿第二樣、貓不動；剩 5 秒放行', () => {
  const g = mk(5, { mode: 'quick', seed: 3 }); for (const id of ['p3', 'p4']) g.setBot(id, true); until(g, 'pick');
  g.input('p1', { t: 'pick', objId: 'cake' }); let v = g.viewFor('p1').pick; assert.deepEqual(v.waiting, ['p2']); assert.equal(v.canMore, false);
  g.tick(1.7); g.input('p1', { t: 'pick', objId: 'sofa' }); assert.equal(g.dogs.get('p1').busy, null);
  g.input('p1', { t: 'pick', objId: 'cake' }); assert.equal(g.dogs.get('p1').busy.objId, 'cake');           // 自己那樣可以繼續咬
  while (g.left > RULES.pickFree + 0.1) { g.tick(0.1); const own = {}; for (const o of g.objects.values()) if (o.owner) own[o.owner] = (own[o.owner] ?? 0) + 1; assert.ok(!own.cat); assert.ok(Object.values(own).every(n => n === 1)); }
  assert.ok([...g.objects.values()].filter(o => o.owner === null).length >= 2);
  g.tick(0.2); assert.equal(g.viewFor('p2').pick.canMore, true); g.input('p1', { t: 'pick', objId: g._broken().length ? [...g.objects.values()].find(o => !o.owner).id : '' }); assert.ok(g.dogs.get('p1').busy);
});

test('quick 保底：斷線的不等；說「好了」的不等；全部好了就提早結束，沒咬就是沒咬', () => {
  const g = mk(4, { mode: 'quick' }); until(g, 'pick'); noCat(g); g.input('p1', { t: 'pick', objId: 'cake' }); assert.deepEqual(g.viewFor('p1').pick.waiting, ['p2', 'p3']);
  g.setConnected('p2', false); g.input('p3', { k: 'pickDone' }); assert.deepEqual(g.viewFor('p1').pick.waiting, []); assert.equal(g.viewFor('p1').pick.canMore, true); assert.deepEqual(g.viewFor('p1').pick.done, ['p3']);
  g.input('p1', { t: 'pickDone' }); g.tick(0.5); assert.equal(g.phase, 'pick');                             // 還在咬，不算好
  g.tick(1.3); g.input('p1', { t: 'pickDone' }); g.tick(0.1); assert.equal(g.phase, 'keys'); assert.deepEqual(g.viewFor('p3').mine, []);
});

test('quick：電腦狗第一樣都在 2～7 秒之間出手', () => {
  for (let seed = 0; seed < 40; seed++) { const g = mk(5, { mode: 'quick', bots: true, seed }), at = {}; const f = g._apply.bind(g); g._apply = (p, m) => { if (m.t === 'pick') at[p.id] ??= g.t; f(p, m); }; until(g, 'keys'); for (const id in at) assert.ok(at[id] >= 2 && at[id] <= 7.9, `${at[id]}`); }
});

test('指貓也算：真話 +1、假話 +2；同一件問兩次以最後指的為準；被冤枉沒有補償', () => {
  const play = g => { until(g, 'interrogate'); g.input('p0', { t: 'ask', objId: 'cake' }); g.input('p2', { t: 'point', target: 'p3' }); g.input('p3', { t: 'point', target: 'cat' }); g.tick(12.2);
    g.input('p0', { t: 'ask', objId: 'cake' }); g.input('p2', { t: 'point', target: 'cat' }); g.tick(8.2); for (const o of ['sofa', 'slipper']) g.input('p0', { t: 'assign', objId: o, to: 'p2' }); g.input('p0', { t: 'submit' }); return g; };
  const h = play(court(g => { give(g, 'cake', 'cat', 2); give(g, 'sofa', 'p1', 1); })); assert.deepEqual(h.truth.results.map(r => [r.id, r.believed, r.tricked]), [['p1', 0, 0], ['p2', 1, 0], ['p3', 1, 0]]);
  const g = play(court(g => { give(g, 'cake', 'p1', 2); give(g, 'sofa', 'p1', 1); give(g, 'slipper', 'cat', 1); }));
  assert.deepEqual(g.truth.results.map(r => [r.id, r.kept, r.believed, r.framed, r.gain]), [['p1', 3, 0, 0, 3], ['p2', 0, 2, 0, 2], ['p3', 0, 2, 0, 2]]);
});

test('問幾次：只玩審問 5 人以上 4 次，其他 3 次', () => { for (let n = 3; n <= 6; n++) for (const mode of ['full', 'quick']) assert.equal(mk(n, { mode }).asksLeft, mode === 'quick' && n >= 5 ? 4 : 3); });

test('頭銜：至少 12 種、why 都有數字', () => {
  const t = new Set(); for (let seed = 0; seed < 60; seed++) { const g = mk(3 + seed % 4, { mode: seed % 2 ? 'quick' : 'full', bots: true, seed }); g.tick(3600); assert.ok(g.done); for (const a of g.scoreView.awards) { t.add(a.title); assert.match(a.why, /\d/); assert.doesNotMatch(a.why, /NaN|undefined/); } } assert.ok(t.size >= 12, String(t.size));
});

test('貓：不超過上限、不碰有主的、最多 2 級、開場不搶、時間分散（兩種玩法）', () => {
  for (const mode of ['full', 'quick']) for (let n = 3; n <= 6; n++) {
    let some = 0;
    for (let seed = 0; seed < 25; seed++) {
      const g = mk(n, { mode, seed }), at = []; until(g, mode === 'full' ? 'mischief' : 'pick'); give(g, 'cake', 'p1', 1);
      for (let i = 0; i < 65 * 30 && g.phase !== 'keys'; i++) { const before = g.objects.size && [...g.objects.values()].filter(o => o.owner === 'cat').length; g.tick(STEP); if ([...g.objects.values()].filter(o => o.owner === 'cat').length > before && g.t > 0.1) at.push(g.t); }
      const cat = [...g.objects.values()].filter(o => o.owner === 'cat'); some += cat.length;
      assert.ok(cat.length <= RULES.catObjects(n)); assert.ok(cat.every(o => o.level <= 2)); assert.equal(g.objects.get('cake').owner, 'p1');
      if (at.length) assert.ok(at[0] >= (mode === 'full' ? RULES.catQuiet : 2.6), `太早 ${at[0]}`);
      if (at.length > 2) assert.ok(at.at(-1) - at[0] >= (mode === 'full' ? 6 : 1.9), `${mode} ${n} 人 ${at}`);
    }
    assert.ok(some > 10, `${mode} ${n} 人貓幾乎沒動 ${some}`);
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
  const g = mk(4, { mode: 'quick' }); until(g, 'pick'); noCat(g); g.tick(RULES.time.pick - 1.5); g.input('p1', { t: 'pick', objId: 'cake' }); g.objects.get('sofa').owner = 'p2'; until(g, 'keys');
  assert.equal(g.objects.get('sofa').owner, null);
});

test('審問：整場第一題 9 秒、之後 5 秒、揭曉 3 秒、最多 3 次；指誰先保密；真兇尾巴 1.8 倍；戴圈照晃；問過才能判決', () => {
  const g = court(g => { give(g, 'cake', 'p1', 2); g.byId.get('p3').cone = true; });
  g.input('p1', { t: 'ask', objId: 'cake' }); g.input('p0', { t: 'ask', objId: 'sofa' }); assert.equal(g.ask, null);
  assert.equal(g.viewFor('p0').court.canJudge, false); assert.equal(g.viewFor('p0').court.max, 2); g.input('p0', { t: 'submit' }); assert.equal(g.phase, 'interrogate');
  g.input('p0', { t: 'ask', objId: 'cake' }); assert.equal(g.ask.stage, 'react'); assert.deepEqual(g.viewFor('p2').court.ask, { objId: 'cake', stage: 'react', left: 9, total: 9, first: true });
  assert.equal(g.viewFor('p1').tailForce, RULES.guiltyTail); assert.equal(g.viewFor('p2').tailForce, 1); assert.equal(g.viewFor('p3').tailForce, 1); assert.ok(!('tailForce' in g.viewFor('p0')));
  for (const target of ['p2', 'p0', 'nope', null]) g.input('p2', { t: 'point', target });
  assert.equal(g.dogs.get('p2').point, null);
  g.input('p2', { t: 'point', target: 'p3' }); g.input('p2', { t: 'point', target: 'p1' }); g.input('p1', { t: 'point', target: 'cat' });
  for (const [who, sees] of [['p0', null], ['p1', null], ['p2', 'p1']]) { const d = g.viewFor(who).court.dogs.find(d => d.id === 'p2'); assert.equal(d.point, sees); assert.equal(d.pointed, true); }
  assert.deepEqual(g.viewFor('p0').court.log, []);
  for (let i = 0; i < 89; i++) { g.input('p1', { t: 'tail', v: i % 2 ? 0.8 : -0.8 }); g.input('p2', { t: 'tail', v: 0.1 }); g.input('p3', { t: 'tail', v: 1 }); g.tick(0.1); }
  assert.equal(g.ask.stage, 'react'); g.tick(0.15); assert.equal(g.ask.stage, 'reveal');
  const l = g.viewFor('p0').court.log[0]; assert.deepEqual(l.points, { p1: 'cat', p2: 'p1' }); assert.ok(Math.abs(l.tails.p1 - 0.8) < 0.05); assert.ok(Math.abs(l.tails.p2 - 0.1) < 0.05); assert.ok(l.tails.p3 > 0.9);
  assert.equal(g.viewFor('p3').court.dogs.find(d => d.id === 'p2').point, 'p1');
  g.input('p2', { t: 'point', target: 'p3' }); assert.equal(g.dogs.get('p2').point, 'p1');       // 揭曉後不能改
  g.input('p0', { t: 'ask', objId: 'cake' }); assert.equal(g.asksLeft, 2); g.input('p0', { t: 'submit' }); assert.equal(g.phase, 'interrogate');
  g.tick(3.1); assert.equal(g.ask, null); assert.equal(g.viewFor('p0').court.canJudge, true); assert.equal(g.viewFor('p1').court.canJudge, false);
  g.input('p0', { t: 'ask', objId: 'cake' }); assert.deepEqual([g.viewFor('p0').court.ask.total, g.viewFor('p0').court.ask.first, g.viewFor('p0').court.canJudge], [5, false, false]);
  for (let i = 0; i < 4; i++) { g.input('p0', { t: 'ask', objId: 'cake' }); g.tick(8.2); } assert.equal(g.asksLeft, 0); assert.equal(g.log.length, 3);
  g.input('p0', { t: 'submit' }); assert.equal(g.phase, 'truth');
});

test('問到一半時間到：等揭曉完，自動判決', () => {
  const g = court(g => give(g, 'cake', 'p1', 2)); g.input('p0', { t: 'assign', objId: 'cake', to: 'p1' }); g.tick(74); g.input('p0', { t: 'ask', objId: 'cake' }); g.tick(10); assert.equal(g.phase, 'interrogate'); assert.equal(g.viewFor('p0').left, 0); g.tick(2.5); assert.equal(g.phase, 'truth'); assert.equal(g.truth.items[0].accused, 'p1');
});

test('揭曉點名：晃最大又明顯贏過第二名才點，太接近就說不相上下，都不大就不點', () => {
  const run = (a, b, c) => { const g = court(g => give(g, 'cake', 'p1', 2)); g.input('p0', { t: 'ask', objId: 'cake' }); assert.ok(!('guilty' in g.viewFor('p0').court.ask));
    for (let i = 0; i < 91; i++) { ['p1', 'p2', 'p3'].forEach((id, k) => g.input(id, { t: 'tail', v: [a, b, c][k] })); g.tick(0.1); } assert.equal(g.ask.stage, 'reveal'); return g.viewFor('p2').court.ask.guilty; };
  assert.deepEqual(run(0.2, 0.7, 0.3), { id: 'p2', tie: false }); assert.deepEqual(run(0.65, 0.7, 0.3), { id: null, tie: true }); assert.deepEqual(run(0.2, 0.4, 0.1), { id: null, tie: false });
});

test('動靜：平均每局 12～16 次左右，貓也會吵', () => {
  for (const n of [3, 4, 5, 6]) { let sum = 0; for (let seed = 1; seed <= 12; seed++) { const g = mk(n, { bots: true, seed }); while (!g.done) g.tick(5); sum += g.history.reduce((s, r) => s + r.noises, 0) / n / 12; } assert.ok(sum > 11.5 && sum < 17.5, `${n} 人 ${sum}`); }
  const g = mischief(); g.tick(39); assert.ok(g.noises.length >= 1);        // 狗都不動，貓還是會弄出聲音
});

test('一直不回報尾巴，引擎會自己讓牠晃', () => {
  const g = court(g => give(g, 'cake', 'p1', 2)); g.input('p0', { t: 'ask', objId: 'cake' }); g.tick(9.2);
  const t = g.log[0].tails; assert.ok(t.p1 > t.p2 && t.p2 > 0.1);
});

test('判決：每隻最多 2 件、沒選算貓；只沒收說中的那件；騙到主人 +2；下局戴圈', () => {
  const g = court(g => { give(g, 'cake', 'p1', 3); give(g, 'sofa', 'p1', 1); give(g, 'plant', 'p2', 2); give(g, 'paper', 'cat', 1); });
  g.input('p0', { t: 'ask', objId: 'cake' }); g.input('p2', { t: 'point', target: 'p1' }); g.input('p1', { t: 'point', target: 'p3' }); g.tick(12.2);
  g.input('p0', { t: 'assign', objId: 'cake', to: 'p3' }); g.input('p0', { t: 'assign', objId: 'sofa', to: 'p3' }); g.input('p0', { t: 'assign', objId: 'plant', to: 'p3' }); assert.equal(g.assign.plant, undefined);
  g.input('p0', { t: 'assign', objId: 'sofa', to: null }); g.input('p0', { t: 'assign', objId: 'sofa', to: 'p1' });
  for (const m of [{ objId: 'pillow', to: 'p1' }, { objId: 'plant', to: 'p0' }, { objId: 'plant', to: 'x' }, { objId: '__proto__', to: 'p1' }]) g.input('p0', { t: 'assign', ...m });
  g.input('p1', { t: 'assign', objId: 'sofa', to: 'p2' });
  assert.deepEqual(g.viewFor('p2').court.assign, { cake: 'p3', sofa: 'p1' });
  g.input('p0', { t: 'submit' }); assert.equal(g.phase, 'truth');
  const v = g.viewFor('p2'), t = v.truth;
  assert.deepEqual(t.objects, [['sofa', 1], ['slipper', 0], ['cake', 3], ['plant', 2], ['paper', 1], ['pillow', 0]].map(([id, level]) => ({ id, level })));   // 沒壞的也在
  assert.deepEqual(t.betrayals, [{ from: 'p2', to: 'p1', objId: 'cake' }]);
  assert.deepEqual(t.results, [
    { id: 'p1', treats: 4, caught: true, kept: 3, lost: 1, believed: 2, tricked: 1, framed: 0, gain: 5 }, { id: 'p2', treats: 2, caught: false, kept: 2, lost: 0, believed: 0, tricked: 0, framed: 0, gain: 2 }, { id: 'p3', treats: 0, caught: false, kept: 0, lost: 0, believed: 0, tricked: 0, framed: 0, gain: 0 }]);
  assert.equal(t.seized, 1); assert.deepEqual(t.story, { k: 'liar', objId: 'cake', liar: 'p1', victim: 'p3' }); assert.equal(t.items.find(i => i.objId === 'plant').accused, 'cat'); assert.equal(t.items.find(i => i.objId === 'paper').hit, true);
  assert.equal(v.players.find(p => p.id === 'p0').score, 0);        // 真相播完前不先爆雷
  until(g, 'score'); assert.deepEqual(g.viewFor('p0').score.rows.map(r => r.after), [1, 5, 2, 0]); assert.ok(!g.viewFor('p0').score.awards);
  until(g, 'leave'); const cones = g.viewFor('p0').players.filter(p => p.cone).map(p => p.id);
  assert.deepEqual(cones, []); assert.equal(g.ownerId, 'p1');       // p1 輪到當主人，不用戴
});

test('什麼都沒壞：跳過審問直接看真相', () => { const g = mischief(); until(g, 'truth', 90); assert.equal(g.truth.items.length, 0); assert.equal(g.truth.story, null); assert.equal(g.viewFor('p0').total, RULES.truthEmpty); });

test('真相時間表：沒問過的先播、各 3 秒；問過的看結果；最精彩的壓軸；故事頁在最後', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const g = mk(3 + seed % 4, { bots: true, seed, mode: seed % 2 ? 'full' : 'quick' }); until(g, 'truth'); const t = g.viewFor('p0').truth; let at = 0;
    for (const i of t.items) {
      assert.ok(Math.abs(i.at - at) < 0.02); assert.equal(i.asked, 'points' in i); assert.equal(i.dur, !i.asked ? 3 : i.accused !== i.culprit ? 5.5 : i.culprit === 'cat' ? 2.5 : 4.5); at += i.dur;
      assert.equal('points' in i, g.log.some(l => l.objId === i.objId)); assert.deepEqual(i.believed, Object.keys(i.points ?? {}).filter(d => i.points[d] === i.accused)); assert.deepEqual(i.tricked, i.accused === i.culprit ? [] : i.believed);
    }
    const order = t.items.map(i => i.asked ? 1 + spice(i) : 0); assert.deepEqual(order, order.slice().sort((a, b) => a - b));
    assert.ok(Math.abs(t.storyAt - at) < 0.02); assert.ok(Math.abs(g.viewFor('p0').total - (at + (t.story ? RULES.truthStory : 0))) < 0.02);
    for (const r of t.results) { assert.equal(r.gain, r.kept + r.believed + r.framed); assert.equal(r.tricked, t.items.filter(i => i.tricked.includes(r.id)).length); assert.equal(r.believed, t.items.filter(i => i.believed.includes(r.id)).length + r.tricked); assert.equal(r.framed, 0); assert.equal(r.lost, t.items.filter(i => i.culprit === r.id && i.hit).reduce((s, i) => s + i.level, 0)); }
    assert.equal(t.seized, t.results.reduce((s, r) => s + r.lost, 0));
  }
});

test('故事頁：各種精彩事都挑得對，沒事就是 null', () => {
  const it = (o = {}) => ({ objId: 'cake', level: 2, culprit: 'a', accused: 'cat', hit: false, ...o });
  assert.equal(pickStory([]), null); assert.equal(pickStory([it()]), null);
  assert.deepEqual(pickStory([it({ accused: 'b', points: { c: 'b', d: 'b', a: 'cat' } })]), { k: 'gang', objId: 'cake', victim: 'b', by: ['c', 'd'] });
  assert.deepEqual(pickStory([it({ accused: 'b', points: { a: 'b', c: 'cat' } })]), { k: 'liar', objId: 'cake', liar: 'a', victim: 'b' });
  assert.deepEqual(pickStory([it({ accused: 'a', hit: true, points: { c: 'a', b: 'cat' } })]), { k: 'betray', objId: 'cake', from: 'c', to: 'a' });
  assert.deepEqual(pickStory([it({ points: { b: 'c', c: 'b' } })]), { k: 'mutual', objId: 'cake', a: 'b', b: 'c' });
  assert.deepEqual(pickStory([it(), it({ objId: 'sofa' }), it({ objId: 'bear' })]), { k: 'perfect', dog: 'a', n: 3 });
  assert.equal(pickStory([it({ accused: 'a', hit: true, points: { c: 'b' } })]), null);
});

test('真相影片：每件約 3 秒、10fps、做案者正在咬；貓也有；quick 沒有', () => {
  let cat = 0, dog = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const g = mk(4, { bots: true, seed }); until(g, 'truth');
    for (const it of g.viewFor('p0').truth.items) {
      const c = it.clip; assert.equal(c.fps, 10); assert.equal(c.frames.length, 30); assert.equal(c.room, objById[it.objId].room); assert.ok(c.upAt >= 0 && c.upAt < 30);
      if (it.culprit === 'cat') { cat++; assert.ok(c.frames.filter(f => f.cat?.act === 'swipe').length >= 10); }
      else { dog++; // 第 2、3 級進度會保留，回來補幾口就升級的話畫面會短一點，但升級前一刻一定在咬
        assert.ok(c.frames[c.upAt - 1].dogs.some(d => d.id === it.culprit && d.act === 'bite')); }
    }
  }
  assert.ok(cat > 3 && dog > 20);
  const q = mk(4, { mode: 'quick', bots: true }); until(q, 'truth'); assert.ok(q.truth.items.length && q.truth.items.every(i => i.clip === null));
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
      if (g.phase === 'mischief' && g.t > 20) { g.input('p0', { t: 'cam', room: 1 }); g.input('p0', { k: 'shout' }); }
      if (g.phase === 'truth') break;
      const v = g.viewFor('p0'), ks = keysOf(v); for (const k of SECRET) assert.ok(!ks.has(k), `${g.phase} 洩漏 ${k}`);
      if (g.phase === 'mischief' || g.phase === 'keys') { const { live, photos, ...rest } = v.office ?? {}; for (const k of ['x', 'y', 'act', 'crumbs', 'dogs', 'objects', 'level']) assert.ok(!keysOf({ ...v, office: rest }).has(k), `${g.phase} 洩漏 ${k}`); }
      if (v.court) for (const d of v.court.dogs) if (g.ask?.stage === 'react') assert.equal(d.point, null);
      const hidden = ['mischief', 'pick', 'keys', 'leave'].includes(g.phase);
      for (const e of g.drainEvents('p0')) {
        assert.ok(['bark', 'noise', 'camWarn', 'camOn', 'shout', 'shoutHeard', 'knock', 'phase', 'ask', 'reveal'].includes(e.e), e.e);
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
  const types = ['move', 'bite', 'pick', 'rub', 'bark', 'cam', 'ask', 'point', 'tail', 'assign', 'submit', 'pickDone', 'shout', 'knock', 'ready', 'nope', '__proto__', undefined, 7];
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
