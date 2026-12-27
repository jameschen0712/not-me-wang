// 規則引擎：純 JS，不碰 DOM、時間、Math.random。同 seed、同輸入必得同結果。
// 座標：每間房 x 0..100（左→右）、y 0..30（後→前）；走出左右邊就到隔壁房。
import { DOGS, ROOMS, OBJECTS, RULES, objById, dogById, reach } from '../data.js';
import { hashSeed, makeRng } from './rng.js';
import { newCat, stepCat } from './cat.js';
import { newStats, pickAwards } from './awards.js';
import { pickStory, spice } from './story.js';
import { createBrain, think } from './bots.js';
import { Tail } from './tailsim.js';

export const STEP = 1 / 30;
export const PICK_TIME = 1.6;        // quick：咬一級要幾秒
export const CLIP_SEC = 3;
const REC_FPS = 10, THINK_EVERY = 3; // 每 3 步（0.1 秒）錄一格、電腦玩家想一次
const TAKEOVER = 10;                 // 斷線幾秒後由電腦代打
const AUTO_STOP = 11;                // 自動走過去時，走近一點才開咬（畫面比較好看）
const Y_SPEED = 0.6;                 // 前後走比左右走慢（2.5D 透視）

const num = v => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
const r1 = v => Math.round(v * 10) / 10 + 0;    // + 0：避免出現 -0
const r2 = v => Math.round(v * 100) / 100 + 0;

export class Game {
  constructor({ mode = 'full', seed = 1, players = [], firstOwner, easyFirst = false } = {}) {
    this.easyFirst = !!easyFirst;                          // 單人新手：第 1 局的電腦主人放水
    this.mode = mode === 'quick' ? 'quick' : 'full';
    this.seed = hashSeed('not-me-wang', String(seed));
    this.rng = makeRng(this.seed);
    const used = new Set(players.map(p => p.dog));
    const spare = DOGS.map(d => d.id).filter(id => !used.has(id));
    this.players = players.slice(0, RULES.maxPlayers).map((p, i) => ({
      id: p.id, name: String(p.name ?? ''), dog: dogById[p.dog] ? p.dog : (spare.shift() ?? DOGS[i % DOGS.length].id),
      bot: !!p.bot, mic: !!p.mic, on: true, offT: 0, takeover: false,
      score: 0, consoled: 0, cone: false, nextCone: false, ready: false, stats: newStats(), queue: [],
      brainRng: makeRng(hashSeed(this.seed, 'bot', i)), brain: null,
    }));
    if (this.players.length < 2) throw new Error('至少要兩位玩家');
    this.byId = new Map(this.players.map(p => [p.id, p]));
    for (const p of this.players) p.brain = createBrain(p.brainRng);
    const f = Math.max(0, this.players.findIndex(p => p.id === firstOwner));
    this.order = this.players.map((_, i) => this.players[(f + i) % this.players.length].id);

    this.acc = 0; this.step = 0; this.now = 0;
    this.done = false; this.round = 0; this.scoreView = null;
    this.history = [];               // 每局摘要（給模擬工具與測試用，不會進 view）
    this._startRound();
  }

  // ───────────── 對外 API ─────────────

  input(pid, msg) {
    const p = this.byId.get(pid);
    if (!p || p.bot || p.takeover || !p.on) return;   // 電腦控制中的位子不收外來輸入
    this._apply(p, msg);
  }

  tick(dt) {
    if (!num(dt) || dt <= 0) return;
    this.acc += Math.min(dt, 3600);
    while (this.acc >= STEP - 1e-9) {
      this.acc -= STEP;
      if (this.done) { this.acc = 0; return; }
      this._step();
    }
  }

  drainEvents(pid) {
    const p = this.byId.get(pid);
    if (!p) return [];
    const q = p.queue; p.queue = []; return q;
  }

  setConnected(pid, on) {
    const p = this.byId.get(pid);
    if (!p || p.on === !!on) return;
    p.on = !!on; p.offT = 0; this._letGo(p);
    if (p.on) { if (p.takeover) p.takeover = false; p.queue = []; }
  }

  setBot(pid, bot) {
    const p = this.byId.get(pid);
    if (!p || p.bot === !!bot) return;
    p.bot = !!bot; p.queue = []; this._letGo(p);
    if (p.bot) p.brain = createBrain(p.brainRng);
  }

  setMic(pid, mic) { const p = this.byId.get(pid); if (p) p.mic = !!mic; }

  // ───────────── 流程 ─────────────

  get total() { return this.len; }
  get left() { return Math.max(0, this.len - this.t); }
  dogsP() { return this.players.filter(p => p.id !== this.ownerId); }

  _startRound() {
    this.round++;
    this.ownerId = this.order[this.round - 1];
    for (const p of this.players) { p.cone = p.nextCone && p.id !== this.ownerId; p.nextCone = false; }
    this.defs = this._drawObjects();                        // 這局的六樣，順序固定：客廳左右、廚房左右、臥室左右
    this.objects = new Map(this.defs.map(o => [o.id, { id: o.id, owner: null, level: 0, prog: new Map(), lastUp: 0 }]));
    this.noises = []; this.photos = []; this.cam = null;
    this.looks = this.mode === 'full' ? RULES.looks : 0;
    this.shoutsLeft = this.mode === 'full' ? RULES.shouts : 0; this.shout = null; this.shouts = []; this.shoutAt = -99;
    this.frames = []; this.log = []; this.asksLeft = RULES.asksFor(this.mode, this.players.length); this.ask = null; this.assign = {};
    this.knockAt = -9; this.truth = null; this.noiseAt = [-99, -99, -99]; this.pairs = new Map();
    const rooms = this.rng.shuffle([0, 1, 2]);
    this.dogs = new Map(this.dogsP().map((p, i) => [p.id, {
      id: p.id, room: rooms[i % 3], x: this.rng.range(42, 58) + (i >= 3 ? 9 : 0), y: this.rng.range(12, 26),
      dir: this.rng.chance(0.5) ? 1 : -1, act: 'idle', mx: 0, my: 0, want: false, biting: null, moving: false, chewT: 0,
      crumbs: [], cool: 0, barkAt: -99, loud: 0, pitch: 0.5, busy: null, done: false, keep: null, auto: false, walked: false, noAt: -9, idle: 0,
      point: null, tail: 0, tailT: 0, tailSum: 0, tailN: 0, wag: null, slide: null,
    }]));
    this.cat = newCat(this.rng, this.players.length, this.mode === 'quick' ? RULES.time.pick : RULES.time.mischief, this.mode);
    this._enter('leave');
  }

  // 每間房左右各抽一樣。整場不重複同一組，而且跟上一局至少換掉一半
  _drawObjects() {
    this.sets ??= [];
    const slots = [0, 1, 2].flatMap(r => ['L', 'R'].map(s => OBJECTS.filter(o => o.room === r && o.slot === s)));
    let set = slots.map(c => c.find(o => o.base));
    if (this.round > 1) {
      const all = slots.reduce((acc, c) => acc.flatMap(a => c.map(o => [...a, o])), [[]]);
      const key = s => s.map(o => o.id).join(), [lo, hi] = RULES.whites, prev = this.sets[this.sets.length - 1];
      const ok = all.filter(s => { const w = s.filter(o => o.crumb === 'white').length; return w >= lo && w <= hi && !this.sets.some(p => key(p) === key(s)); });
      const fresh = ok.filter(s => s.filter(o => prev.includes(o)).length <= 3);
      set = this.rng.pick(fresh.length ? fresh : ok.length ? ok : all);
    }
    this.sets.push(set);
    return set;
  }

  _enter(phase) {
    this.phase = phase; this.t = 0;
    this.len = RULES.timeOf(this.mode, phase);
    for (const p of this.players) p.ready = false;
    for (const d of this.dogs.values()) { d.mx = d.my = 0; d.want = false; d.biting = null; d.moving = false; d.act = 'idle'; d.busy = null; }
    this._emitAll({ e: 'phase', phase });

    if (phase === 'keys') {
      // 提早結束時貓還沒輪到：補做一件，主人才不能一口咬定全是狗
      if (this.mode === 'quick' && !this.cat.broken && this.cat.plan.length) this._catPick();
      this.cam = null; this.shout = null; this.cat.job = null; this.cat.act = 'sit';
      // 沒咬滿第 1 級的不算數
      for (const o of this.objects.values()) { if (!o.level) o.owner = null; o.prog.clear(); }
    } else if (phase === 'interrogate') {
      for (const d of this.dogs.values()) { d.point = null; d.tail = 0; }
      if (!this._broken().length) this._enter('truth');     // 什麼都沒壞就沒得審
    } else if (phase === 'truth') {
      this._settle(); this.len = this.truth.items.length ? this.truth.storyAt + (this.truth.story ? RULES.truthStory : 0) : RULES.truthEmpty;
    } else if (phase === 'score') {
      const rows = this.truth.results.map(r => ({ id: r.id, gain: r.gain })).concat({ id: this.ownerId, gain: this.truth.ownerGain });
      this.scoreView = { rows: this.players.map(p => {
        const gain = rows.find(r => r.id === p.id).gain, before = p.score;
        p.score += gain;
        return { id: p.id, before, gain, after: p.score };
      }) };
    } else if (phase === 'final') {
      const best = Math.max(...this.players.map(p => p.score));
      this.scoreView = { ...this.scoreView, winnerIds: this.players.filter(p => p.score === best).map(p => p.id), awards: pickAwards(this.players, this.rng) };
      this.done = true;
    }
  }

  _next() {
    const full = this.mode === 'full';
    switch (this.phase) {
      case 'leave': return this._enter(full ? 'mischief' : 'pick');
      case 'mischief': case 'pick': return this._enter('keys');
      case 'keys': return this._enter('interrogate');
      case 'interrogate': return this._enter('truth');
      case 'truth': return this._enter('score');
      case 'score': return this.round >= this.players.length ? this._enter('final') : this._startRound();
    }
  }

  _step() {
    this.step++; this.t += STEP; this.now += STEP;
    for (const p of this.players) if (!p.on && !p.takeover && !p.bot) {
      p.offT += STEP;
      if (p.offT >= TAKEOVER) { p.takeover = true; p.brain = createBrain(p.brainRng); this._letGo(p); }
    }
    this._bots();
    switch (this.phase) {
      case 'mischief': this._stepShout(); this._stepDogs(true); this._stepCat(); this._stepCam(); this._autoBark(); if (this.step % THINK_EVERY === 0) this._record(); break;
      case 'keys': if (this.mode === 'full') this._stepDogs(false); this._autoBark(); break;
      case 'pick': this._stepPick(); this._autoBark(); break;
      case 'interrogate': this._stepAsk(); break;
    }
    for (const d of this.dogs.values()) if (d.cool > 0) d.cool -= STEP;
    if (this.phase === 'truth' || this.phase === 'score') {
      const humans = this.players.filter(p => p.on && !p.bot);
      if (humans.length && humans.every(p => p.ready)) return this._next();
    }
    if (this.t >= this.len - 1e-6 && !this.ask) this._next();
  }

  _bots() {
    if (this.phase === 'leave' || this.phase === 'truth' || this.phase === 'score') return;
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      if (!(p.bot || p.takeover) || (this.step + i) % THINK_EVERY) continue;
      const phase = this.phase;
      p.brain.easy = this.easyFirst && this.round === 1;
      for (const m of think(p.brain, this.viewFor(p.id), STEP * THINK_EVERY, p.brainRng)) this._apply(p, m);
      if (this.phase !== phase) return;                     // 主人送出後換階段，其他人下一輪再想
    }
  }

  _letGo(p) {
    const d = this.dogs.get(p.id);
    if (d) { d.mx = d.my = 0; d.want = false; this._stopBite(d); }
  }

  // ───────────── 輸入 ─────────────

  _apply(p, m) {
    if (!m || typeof m !== 'object' || this.done) return;
    const owner = p.id === this.ownerId, d = this.dogs.get(p.id), ph = this.phase;
    const roam = ph === 'mischief' || (ph === 'keys' && this.mode === 'full');
    switch (m.t ?? m.k) {                                   // 新指令也接受 {k:'shout'}、{k:'pickDone'} 的寫法
      case 'move': {
        if (!d || !roam || !num(m.x) || !num(m.y)) return;
        const x = clamp(m.x, -1, 1), y = clamp(m.y, -1, 1), l = Math.sqrt(x * x + y * y);
        if (l < 0.08) d.mx = d.my = 0; else { d.mx = l > 1 ? x / l : x; d.my = l > 1 ? y / l : y; }
        return;
      }
      case 'bite': {
        if (!d || ph !== 'mischief' || typeof m.on !== 'boolean') return;
        d.want = m.on; if (!m.on) this._stopBite(d);
        return;
      }
      case 'pick': {
        if (!d || ph !== 'pick' || d.busy || !this.objects.has(m.objId)) return;
        const o = this.objects.get(m.objId);
        if (o.owner !== null && o.owner !== p.id) { p.stats.taken++; return this._emit(p, { e: 'taken', objId: o.id }); }
        if (o.level >= 3 || this.left < PICK_TIME) return;
        if (o.owner === null && this._claimed(p.id) && !this._canMore()) return;   // 大家都有第一樣之前，不能拿第二樣
        o.owner = p.id; d.done = false; d.busy = { objId: o.id, left: PICK_TIME };   // 點下去就先占住
        return this._emitDogs({ e: 'chew', objId: o.id });
      }
      case 'pickDone': if (d && ph === 'pick' && !d.busy) d.done = true; return;
      case 'rub': {
        if (!d || ph !== 'keys' || this.mode !== 'quick' || m.target === p.id) return;
        const to = this.dogs.get(m.target);
        if (to && d.crumbs.length && d.cool <= 0 && to.cool <= 0) this._rub(d, to);
        return;
      }
      case 'bark': {
        if ((!d && !this.done) || !num(m.loud) || !num(m.pitch) || !num(m.dur) || m.dur <= 0) return;
        if (this.now - d.barkAt < 0.12) return;
        return this._bark(d, clamp(m.loud, 0, 1), clamp(m.pitch, 0, 1), clamp(m.dur, 0.05, 3));
      }
      case 'cam': {
        if (!owner || ph !== 'mischief' || this.looks < 1 || this.cam || !Number.isInteger(m.room) || !ROOMS[m.room]) return;
        this.looks--; this.cam = { room: m.room, state: 'warn', t: 0 };
        // 點窗的瞬間就拍下來，狗還來不及裝乖；之後內容不再變，連線端每張只要送一次
        this.photos.push({ kind: 'snap', room: m.room, at: r1(this.t), ...this._roomShot(m.room) });
        return this._emitAll({ e: 'camWarn', room: m.room });
      }
      case 'shout': {
        if (!owner || ph !== 'mischief' || this.shoutsLeft < 1 || this._shoutWait() > 0 || this.left < RULES.shoutLastCall) return;
        this.shoutsLeft--; this.shoutAt = this.t;
        this.shout = { state: 'warn', t: 0, heard: [] };
        this.shouts.push({ at: r1(this.t), heard: this.shout.heard });
        return this._emitAll({ e: 'shout' });
      }
      case 'knock':                                            // 純氣氛：敲門嚇狗，沒有規則效果
        if (!owner || !(ph === 'pick' || (ph === 'keys' && this.mode === 'full')) || this.now - this.knockAt < RULES.knockGap) return;
        this.knockAt = this.now;
        return this._emitAll({ e: 'knock' });
      case 'ask': {
        if (!owner || ph !== 'interrogate' || this.ask || this.asksLeft < 1 || this.left <= 0) return;
        const o = this.objects.get(m.objId);
        if (!o || !o.level) return;
        const first = !this.asked, total = first ? RULES.askFirst : RULES.askReact; this.asked = true;   // 整場第一題給比較久
        this.asksLeft--; this.ask = { objId: o.id, stage: 'react', left: total, total, first };
        for (const d of this.dogs.values()) { d.point = null; d.tail = 0; d.tailT = 0; d.tailSum = 0; d.tailN = 0; d.wag = new Tail(this.rng.next()); }
        return this._emitAll({ e: 'ask', objId: o.id });
      }
      case 'point': {
        if (!d || ph !== 'interrogate' || this.ask?.stage !== 'react' || m.target === p.id) return;
        if (m.target === 'cat' || this.dogs.has(m.target)) d.point = m.target;
        return;
      }
      case 'tail': {
        if (!d || ph !== 'interrogate' || this.ask?.stage !== 'react' || !this._tailForce(p.id) || !num(m.v)) return;
        d.tail = clamp(m.v, -1, 1); d.tailT = this.now;
        return;
      }
      case 'assign': {
        if (!owner || ph !== 'interrogate' || !this.objects.get(m.objId)?.level) return;
        if (m.to === null) { delete this.assign[m.objId]; return; }
        if (m.to !== 'cat') {
          if (!this.dogs.has(m.to)) return;
          let n = 0; for (const k in this.assign) if (k !== m.objId && this.assign[k] === m.to) n++;
          if (n >= RULES.maxAccuse) return;
        }
        this.assign[m.objId] = m.to;
        return;
      }
      case 'submit': if (owner && this._canJudge()) this._next(); return;
      case 'ready': if (ph === 'truth' || ph === 'score') p.ready = true; return;
    }
  }

  // ───────────── 拆家 ─────────────

  _stepDogs(canBite) {
    for (const d of this.dogs.values()) {
      d.moving = d.walked = false;
      if (canBite && d.want) this._bite(d); else d.auto = false;
      if (d.walked) d.moving = true;
      if (!d.biting && (d.mx || d.my)) {
        d.moving = true;
        d.x += d.mx * RULES.dogSpeed * STEP; this.byId.get(d.id).stats.walk += Math.abs(d.mx) * RULES.dogSpeed * STEP;
        d.y = clamp(d.y + d.my * RULES.dogSpeed * Y_SPEED * STEP, 2, 28);
        if (Math.abs(d.mx) > 0.1) d.dir = d.mx > 0 ? 1 : -1;
        if (d.x > 100) { if (d.room < 2) { d.room++; d.x -= 100; } } else if (d.x < 0) { if (d.room > 0) { d.room--; d.x += 100; } }
        d.x = clamp(d.x, d.room === 0 ? 4 : 0, d.room === 2 ? 96 : 100);
      }
      const watched = this.cam && this.cam.room === d.room;
      // 還在滑過去的 0.25 秒算走路：畫面上「正在咬」的狗一定已經站在東西前面
      d.act = d.biting ? (d.slide && d.slide.t < 1 ? 'walk' : 'bite') : d.moving ? 'walk' : watched ? 'sit' : 'idle';
      if (d.act === 'idle' && canBite) d.idle += STEP;
    }
    this._touch();
  }

  // 同房間最近的、能咬的東西（沒主人或自己的、未滿 3 級）
  _prey(d) {
    let best = null, bd = Infinity;
    for (const def of this.defs) if (def.room === d.room) {
      const o = this.objects.get(def.id), k = reach(d, def);
      if ((o.owner === null || o.owner === d.id) && o.level < 3 && k < bd) { bd = k; best = def; }
    }
    return best;
  }

  // 開咬的位置：東西旁邊、稍微靠前，畫面上才不會躲在東西後面。從哪邊來就站哪邊；靠牆或已經有狗就換邊
  _biteSpot(d, def) {
    const side = d.x >= def.x ? 1 : -1, y = Math.min(28, def.y + RULES.biteFront);
    const spots = [side, -side, side * 1.7, -side * 1.7].map(k => ({ x: def.x + k * RULES.biteSide, y: Math.min(28, y + (Math.abs(k) > 1 ? 2 : 0)) })).filter(s => s.x >= 5 && s.x <= 95);
    const taken = s => { for (const e of this.dogs.values()) if (e !== d && e.biting === def.id && e.slide && Math.abs(e.slide.x - s.x) < 4) return true; return false; };
    return spots.find(s => !taken(s)) ?? spots[0];
  }

  _slide(d, def) {
    const s = d.slide; if (!s || s.t >= 1) return;
    s.t = Math.min(1, s.t + STEP / RULES.biteSlide);
    const k = s.t * s.t * (3 - 2 * s.t);
    d.x = s.fx + (s.x - s.fx) * k; d.y = s.fy + (s.y - s.fy) * k;
    if (s.t >= 1) d.dir = def.x > d.x ? 1 : -1; else if (Math.abs(s.x - s.fx) > 1) d.dir = s.x > s.fx ? 1 : -1;
  }

  _bite(d) {
    if (!d.biting) {
      const best = this._prey(d), k = best ? reach(d, best) : 0;
      if (!best) {                                          // 這間房沒得咬：留在原地，提示一聲
        d.auto = false;
        if (!d.mx && !d.my && this.now - d.noAt >= 1) { d.noAt = this.now; this._emit(this.byId.get(d.id), { e: 'noTarget' }); }
        return;
      }
      if (k > (d.auto ? AUTO_STOP : RULES.biteRange)) {
        if (d.mx || d.my) d.auto = false;                   // 有推方向就聽玩家的
        else { d.auto = true; this._autoWalk(d, best); }
        return;
      }
      if (this.shout?.state === 'freeze') return;           // 定格時不能開始新的咬；手按著的話，結束後才咬
      d.auto = false;
      if (d.keep && d.keep.objId !== best.id) this._dropKeep(d);
      d.biting = best.id; d.chewT = 0; d.keep = null; d.slide = { ...this._biteSpot(d, best), fx: d.x, fy: d.y, t: 0 };
      if (Math.abs(d.slide.x - d.x) < 1 && Math.abs(d.slide.y - d.y) < 1) d.slide.t = 1 - 1e-9;   // 已經站好了就直接咬
    }
    const o = this.objects.get(d.biting), def = objById[o.id];
    this._slide(d, def);
    if (d.slide.t < 1) return;                              // 站定了才開始算進度
    if ((d.chewT -= STEP) <= 0) { d.chewT = 0.45; this._emitRoom(def.room, { e: 'chew', objId: o.id }); }
    if (this.rng.chance(def.noise[o.level] * RULES.noiseScale(this.players.length) * STEP)) this._noise(def.room);
    const pr = (o.prog.get(d.id) ?? 0) + STEP / def.lv[o.level];
    if (pr < 1 - 1e-9) { o.prog.set(d.id, pr); return; }
    this._levelUp(o, d);
    if (o.level >= 3) d.biting = null;                      // 咬滿了：手還按著就自動找下一個
  }

  // 按住咬但還太遠：自己走過去
  _autoWalk(d, def) {
    const dx = def.x - d.x, dy = (def.y - d.y) / Y_SPEED, l = Math.sqrt(dx * dx + dy * dy) || 1, s = Math.min(l, RULES.dogSpeed * STEP);
    d.x += dx / l * s; d.y = clamp(d.y + dy / l * s * Y_SPEED, 2, 28); d.walked = true;
    this.byId.get(d.id).stats.walk += Math.abs(dx) / l * s;
    if (Math.abs(dx) > 1) d.dir = dx > 0 ? 1 : -1;
  }

  _stopBite(d) {
    if (!d.biting) return;
    const o = this.objects.get(d.biting);
    // 沒滿第 1 級：進度清零；但因為喊話才鬆口的，先留著等牠回來
    if (!o.level) { if (this.shout) d.keep = { objId: o.id, until: this.shoutAt + RULES.shoutWarn + RULES.shoutFreeze + RULES.shoutGrace }; else o.prog.delete(d.id); }
    d.biting = null;
  }

  _dropKeep(d) {
    const o = this.objects.get(d.keep.objId);
    if (!o.level) o.prog.delete(d.id);
    d.keep = null;
  }

  _shoutWait() { return Math.max(0, RULES.shoutGap - (this.t - this.shoutAt)); }

  // 喊話：先給反應時間，再定格檢查；定格時還在咬的狗會被聽到（只說是誰，不說在哪、咬什麼）
  _stepShout() {
    for (const d of this.dogs.values()) if (d.keep && this.t > d.keep.until) this._dropKeep(d);
    const s = this.shout; if (!s) return;
    s.t += STEP;
    if (s.state === 'warn' && s.t >= RULES.shoutWarn - 1e-9) { s.state = 'freeze'; s.t = 0; }
    if (s.state !== 'freeze') return;
    if (s.t >= RULES.shoutFreeze - 1e-9) { this.shout = null; return; }
    for (const d of this.dogs.values()) if (d.biting && !s.heard.includes(d.id)) {
      s.heard.push(d.id);
      const p = this.byId.get(d.id), ev = { e: 'shoutHeard', id: d.id };
      p.stats.heard++; this._emit(p, ev); this._emit(this.byId.get(this.ownerId), ev);
    }
  }

  _shoutLeft() { const s = this.shout; return s ? r2(Math.max(0, (s.state === 'warn' ? RULES.shoutWarn : RULES.shoutFreeze) - s.t)) : 0; }

  _levelUp(o, d) {
    o.owner = d.id; o.level++; o.lastUp = this.t; o.prog.clear();
    const def = objById[o.id];
    if (this.rng.chance(def.face[o.level - 1]) && !d.crumbs.includes(def.crumb)) d.crumbs.push(def.crumb);
    this._emitDogs({ e: 'level', objId: o.id, level: o.level, id: d.id });
    if (o.level === 1) this._kickOthers(o, d.id);
  }

  _kickOthers(o, winner) {
    for (const e of this.dogs.values()) if (e.id !== winner && e.biting === o.id) {
      e.biting = null; this.byId.get(e.id).stats.taken++; this._emit(this.byId.get(e.id), { e: 'taken', objId: o.id });
    }
  }

  _noise(room) {
    if (this.now - this.noiseAt[room] < 1) return;          // 同房間 1 秒內的動靜算同一聲
    this.noiseAt[room] = this.now; this.noises.push({ at: this.now, room });
    this._emitAll({ e: 'noise', room });
  }

  // 碰到就蹭過去：每次接觸最多轉一次，要分開再碰才會有下一次
  _touch() {
    const ds = [...this.dogs.values()];
    for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) {
      const a = ds[i], b = ds[j], key = i * 10 + j;
      const k = a.room === b.room ? Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2) : 99;
      if (k > RULES.rubRange * 1.3) { this.pairs.delete(key); continue; }
      if (k > RULES.rubRange || this.pairs.has(key) || a.cool > 0 || b.cool > 0) continue;
      if (!a.crumbs.length && !b.crumbs.length) continue;
      if (!a.moving && !b.moving) continue;
      let from = a, to = b;
      if (!a.crumbs.length) { from = b; to = a; }
      // 兩邊都有：主動撞過去的那隻蹭給對方
      else if (b.crumbs.length && ((b.moving && !a.moving) || (a.moving && b.moving && this.rng.chance(0.5)))) { from = b; to = a; }
      this._rub(from, to); this.pairs.set(key, true);
    }
  }

  _rub(from, to) {
    for (const c of from.crumbs) if (!to.crumbs.includes(c)) to.crumbs.push(c);
    from.crumbs = []; from.cool = to.cool = RULES.rubCooldown;
    this.byId.get(from.id).stats.rubs++; this.byId.get(to.id).stats.gotRub++;
    this._emitDogs({ e: 'rub', from: from.id, to: to.id });
  }

  _catBreak(id, level) {
    const o = this.objects.get(id);
    o.owner = 'cat'; o.level = level; o.lastUp = this.t; o.prog.clear();
    this._kickOthers(o, 'cat');
    this._emitDogs({ e: 'catBreak', objId: id });
    if (this.mode === 'full') this._noise(objById[id].room);
  }

  _stepCat() {
    if (this.rng.chance(STEP / RULES.catNoiseEvery)) this._noise(this.cat.room);   // 貓走來走去也會撞倒東西
    stepCat(this.cat, STEP, {
      t: this.t, rng: this.rng, objects: this.objects,
      near: o => { for (const d of this.dogs.values()) if (d.room === o.room && Math.abs(d.x - o.x) < 16) return true; return false; },
      biting: id => { for (const d of this.dogs.values()) if (d.biting === id) return true; return false; },
      breakIt: (id, lv) => this._catBreak(id, lv),
    });
  }

  _stepCam() {
    const c = this.cam; if (!c) return;
    c.t += STEP;
    if (c.state === 'warn' && c.t >= RULES.camWarn - 1e-9) { c.state = 'on'; c.t = 0; for (const d of this.dogs.values()) if (d.act === 'sit') this.byId.get(d.id).stats.sat++; this._emitAll({ e: 'camOn', room: c.room }); }
    if (c.state !== 'on') return;
    if (c.t >= RULES.camOn - 1e-9) this.cam = null;
  }

  // 監視器看得到的東西：只有這間房，且不含「誰咬的」
  _roomShot(room) {
    return {
      dogs: [...this.dogs.values()].filter(d => d.room === room).map(d => ({ id: d.id, x: r1(d.x), y: r1(d.y), dir: d.dir, act: d.act, crumbs: d.crumbs.slice() })),
      cat: this._catView(room),
      objects: this.defs.filter(o => o.room === room).map(o => ({ id: o.id, level: this.objects.get(o.id).level })),
    };
  }

  _catView(room) {
    const c = this.cat;
    if (room !== undefined && c.room !== room) return null;
    return { room: c.room, x: r1(c.x), y: r1(c.y), dir: c.dir, act: c.act };
  }

  _record() {
    this.frames.push({ dogs: [...this.dogs.values()].map(d => ({ id: d.id, room: d.room, x: r1(d.x), y: r1(d.y), dir: d.dir, act: d.act })), cat: this._catView() });
  }

  // ───────────── 只玩審問：點東西 ─────────────

  _stepPick() {
    for (const d of this.dogs.values()) if (d.busy) {
      d.busy.left -= STEP;
      if (d.busy.left <= 1e-9) { const o = this.objects.get(d.busy.objId); d.busy = null; this._levelUp(o, d); }
    }
    const c = this.cat;
    if (!this._canMore()) c.hold = this.t + this.rng.range(0.8, 1.8);    // 開放後先讓狗挑，貓慢一步
    else if (c.plan.length && this.t >= c.plan[0] && this.t >= c.hold) this._catPick();
    // 每隻狗都說好了（斷線的不等）：提早結束
    if ([...this.dogs.values()].every(d => !d.busy && (d.done || !this._seated(d.id)))) this.len = Math.min(this.len, this.t);
  }

  _catPick() {
    const c = this.cat, free = [...this.objects.values()].filter(o => o.owner === null);
    if (!free.length || c.broken >= c.max) return;
    c.plan.shift(); c.broken++; c.hold = this.t + this.rng.range(1, 2.2);
    this._catBreak(this.rng.pick(free).id, this.rng.chance(0.4) ? 2 : 1);
  }

  _seated(pid) { const p = this.byId.get(pid); return p.on || p.bot || p.takeover; }
  _claimed(pid) { for (const o of this.objects.values()) if (o.owner === pid) return true; return false; }
  // 還沒動口的在線真人狗（說過「好了」的不算）
  _waiting() { return this.dogsP().filter(p => p.on && !p.bot && !this.dogs.get(p.id).done && !this._claimed(p.id)).map(p => p.id); }
  _canMore() { return this.left <= RULES.pickFree || !this._waiting().length; }

  // ───────────── 叫聲 ─────────────

  _bark(d, loud, pitch, dur) {
    d.barkAt = this.now; d.loud = loud; d.pitch = pitch;
    const st = this.byId.get(d.id).stats; st.barks++; st.loud += loud;
    const inHouse = this.mode === 'full' && ['leave', 'mischief', 'keys'].includes(this.phase);
    const ev = { e: 'bark', id: d.id, loud: r2(loud), pitch: r2(pitch), dur: r2(dur) };
    for (const p of this.players) this._emit(p, inHouse && p.id !== this.ownerId ? { ...ev, room: d.room } : ev);
  }

  _autoBark() {
    for (const p of this.players) {
      const d = this.dogs.get(p.id);
      if (!d || p.mic || this.now - d.barkAt < 3) continue;
      // 扣掉 3 秒間隔後仍維持平均 autoBarkEvery 秒一聲
      if (this.rng.chance(STEP / (RULES.autoBarkEvery - 3))) this._bark(d, this.rng.range(0.3, 0.8), this.rng.range(0.35, 0.65), this.rng.range(0.15, 0.4));
    }
  }

  // ───────────── 審問 ─────────────

  _stepAsk() {
    const a = this.ask; if (!a) return;
    a.left -= STEP;
    if (a.stage === 'react') {
      const o = this.objects.get(a.objId);
      for (const d of this.dogs.values()) {
        const force = this._tailForce(d.id);
        // 太久沒回報（斷線、分頁睡著）：尾巴自己晃，免得「不回報」變成裝無辜的捷徑
        const wag = d.wag.step(STEP, force, null);
        if (force && this.now - d.tailT > 0.7) d.tail = wag;
        if (a.total - a.left > 0.5) { d.tailSum += Math.abs(d.tail); d.tailN++; }
      }
      if (a.left > 1e-9) return;
      const points = {}, tails = {}, force = id => this._tailForce(id);
      for (const d of this.dogs.values()) {
        const p = this.byId.get(d.id);
        if (d.point) points[d.id] = d.point;
        tails[d.id] = r2(d.tailN ? d.tailSum / d.tailN : 0);
        if (o.owner === d.id && force(d.id)) { p.stats.guiltyAsks++; p.stats.guiltyTail += tails[d.id]; }
        if (d.point && d.point !== 'cat') this.byId.get(d.point).stats.pointedAt++;
        if (d.point === 'cat' && o.owner !== 'cat') p.stats.blameCat++;
        if (d.point && d.point !== o.owner) p.stats.lies++;
        else if (d.point && o.owner !== 'cat') p.stats.snitch++;
      }
      const rec = { objId: a.objId, points, tails }; this.log.push(rec);
      // 揭曉加碼：晃最大的那隻夠大、又明顯贏過第二名才點名（不管真兇是不是牠）
      const wag = Object.entries(tails).sort((x, y) => y[1] - x[1]), big = wag[0][1] >= RULES.wagBig, clear = wag[0][1] - (wag[1]?.[1] ?? 0) >= RULES.wagLead - 1e-9;
      a.guilty = { id: big && clear ? wag[0][0] : null, tie: big && !clear }; rec.guilty = a.guilty;
      a.stage = 'reveal'; a.left = RULES.askReveal;
      this._emitAll({ e: 'reveal' });
    } else if (a.left <= 1e-9) {
      this.ask = null;
      for (const d of this.dogs.values()) { d.point = null; d.tail = 0; }
    }
  }

  // 問過一次、而且沒在問話，就能判決
  _canJudge() { return this.phase === 'interrogate' && !this.ask && this.log.length > 0; }

  _tailForce(pid) {
    if (this.ask?.stage !== 'react' || (RULES.coneStillsTail && this.byId.get(pid).cone)) return 0;
    return this.objects.get(this.ask.objId).owner === pid ? RULES.guiltyTail : 1;
  }

  // ───────────── 判決與真相 ─────────────

  _broken() { return [...this.objects.values()].filter(o => o.level > 0); }

  _settle() {
    const items = this._broken().map(o => {
      const accused = this.assign[o.id] ?? 'cat', hit = accused === o.owner, it = { objId: o.id, level: o.level, culprit: o.owner, accused, hit };
      const asks = this.log.filter(l => l.objId === o.id);
      it.asked = asks.length > 0;
      it.dur = !it.asked ? RULES.truthQuick : !hit ? RULES.truthMiss : o.owner === 'cat' ? RULES.truthCat : RULES.truthHit;
      if (asks.length) it.points = Object.assign({}, ...asks.map(l => l.points));   // 同一件問兩次：以最後指的為準
      it.believed = Object.keys(it.points ?? {}).filter(id => it.points[id] === accused);
      it.tricked = hit ? [] : it.believed.slice();            // 主人信了、但其實是假話
      it.clip = this._clip(o);
      return it;
    }).sort((a, b) => a.asked - b.asked || spice(a) - spice(b));   // 沒問過的先快快播完，最精彩的壓軸
    let at = 0; for (const it of items) { it.at = r2(at); at += it.dur; }
    const betrayals = items.flatMap(i => Object.entries(i.points ?? {}).filter(([from, to]) => i.culprit !== 'cat' && from !== i.culprit && to === i.culprit).map(([from, to]) => ({ from, to, objId: i.objId })));
    const own = this.byId.get(this.ownerId);
    let seized = 0;
    const results = this.dogsP().map(p => {
      const mine = items.filter(i => i.culprit === p.id), s = p.stats, worth = a => a.reduce((n, i) => n + RULES.points[i.level - 1], 0);
      // 只沒收被說中的那幾件；指的跟判決一樣有賞；被冤枉有補償
      const kept = worth(mine.filter(i => !i.hit)), lost = worth(mine.filter(i => i.hit)), caught = lost > 0;
      const wrong = items.filter(i => i.accused === p.id && !i.hit).length;
      const tricked = items.filter(i => i.tricked.includes(p.id)).length;
      const believed = (items.filter(i => i.believed.includes(p.id)).length - tricked) * RULES.believed.true + tricked * RULES.believed.lie, framed = wrong ? RULES.framedTreat : 0;
      seized += lost; p.nextCone = caught;
      s.dogRounds++; s.bites += mine.length; s.levels += mine.reduce((a, i) => a + i.level, 0);
      s.framed += wrong; s.believed += believed; s.tricked += tricked; s.kept += kept; s.lost += lost; s.best = Math.max(s.best, kept);
      for (const i of mine) { s.fav[i.objId] = (s.fav[i.objId] ?? 0) + 1; if (i.level === 3) s.wrecks++; else if (i.level === 1) s.nibbles++; }
      if (!mine.length) s.cleanRounds++; else if (caught) s.caught++; else s.escaped++;
      return { id: p.id, treats: kept + lost, caught, kept, lost, believed, tricked, framed, gain: kept + believed + framed };
    });
    for (const ph of this.photos) for (const d of ph.dogs) if (d.act === 'bite') this.byId.get(d.id).stats.onCam++;
    const byDogs = items.filter(i => i.culprit !== 'cat'), hits = byDogs.filter(i => i.hit).length;
    own.stats.ownItems += byDogs.length; own.stats.ownHits += hits; own.stats.ownCat += byDogs.filter(i => i.accused === 'cat').length;
    if (byDogs.length && !hits) own.stats.ownBlank = 1;
    const story = pickStory(items, this.lastStory); this.lastStory = story?.k;
    this.truth = { objects: this.defs.map(({ id }) => ({ id, level: this.objects.get(id).level })), items, betrayals, results, ownerGain: seized, seized, story, storyAt: r2(at) };
    this.history.push({
      round: this.round, ownerId: this.ownerId, results, ownerGain: seized, betrayals, story,
      items: items.map(({ clip, ...r }) => r), bites: Object.fromEntries(results.map(r => [r.id, items.filter(i => i.culprit === r.id).length])),
      idle: Object.fromEntries([...this.dogs.values()].map(d => [d.id, d.idle])),
      log: this.log, shouts: this.shouts.map(s => s.heard.length), noises: this.noises.length, truthLen: this.truth.storyAt + (story ? RULES.truthStory : 0), named: this.log.map(l => l.guilty), photoBite: this.photos.some(p => p.dogs.some(d => d.act === 'bite')),
    });
  }

  // 最後一次升級前後共 3 秒，收尾留一點「剛得手」的畫面
  _clip(o) {
    if (this.mode !== 'full' || !this.frames.length) return null;
    const room = objById[o.id].room, n = CLIP_SEC * REC_FPS;
    const up = Math.ceil(o.lastUp * REC_FPS - 1e-6) - 1;      // 升級後的第一格（第 i 格是 (i+1)/10 秒）
    const end = clamp(up + 6, Math.min(n, this.frames.length), this.frames.length), from = Math.max(0, end - n);
    return {
      room, fps: REC_FPS, upAt: clamp(up - from, 0, n - 1),
      frames: this.frames.slice(from, end).map(f => ({
        dogs: f.dogs.filter(d => d.room === room).map(({ room: _, ...d }) => d),
        cat: f.cat.room === room ? f.cat : null,
      })),
    };
  }

  // ───────────── 事件 ─────────────

  _emit(p, ev) { if (p.bot) return; if (p.queue.length >= 300) p.queue.shift(); p.queue.push(ev); }
  _emitAll(ev) { for (const p of this.players) this._emit(p, ev); }
  _emitDogs(ev) { for (const p of this.players) if (p.id !== this.ownerId) this._emit(p, ev); }
  _emitRoom(room, ev) { for (const d of this.dogs.values()) if (d.room === room) this._emit(this.byId.get(d.id), ev); }

  // ───────────── 給單一玩家看的畫面 ─────────────

  viewFor(pid) {
    const me = this.byId.get(pid); if (!me) return null;
    const ph = this.phase, owner = pid === this.ownerId, full = this.mode === 'full';
    const v = {
      phase: ph, mode: this.mode, left: r2(this.left), total: r2(this.len), now: r2(this.now),
      round: this.round, rounds: this.players.length, ownerId: this.ownerId,
      me: { id: pid, role: owner ? 'owner' : 'dog' },
      players: this.players.map(p => ({ id: p.id, name: p.name, dog: p.dog, bot: p.bot || p.takeover, on: p.on, score: p.score, cone: p.cone, ready: (ph === 'truth' || ph === 'score') && (p.ready || p.bot || !p.on) })),
    };
    const before = ph === 'leave' || ph === 'mischief' || ph === 'pick' || ph === 'keys';
    if (before && owner) {
      if (full && ph !== 'leave') v.office = this._office();
      else v.waiting = { hint: ph === 'leave' ? '你出門了，家裡交給狗狗們' : ph === 'keys' ? '鑰匙插進門了，狗狗們正在裝沒事' : '家裡好像有點太安靜' };
    }
    if (before && !owner) {
      if (full) v.house = this._house(pid);
      else if (ph !== 'leave') {
        const b = this.dogs.get(pid).busy;
        v.pick = {
          objects: this.defs.map(({ id }) => { const o = this.objects.get(id); return { id, owner: o.owner, level: o.level }; }),
          waiting: this._waiting(), canMore: this._canMore(), done: [...this.dogs.values()].filter(d => d.done).map(d => d.id),
          busy: b ? { objId: b.objId, left: r2(b.left) } : null,
          dogs: [...this.dogs.values()].map(d => ({ id: d.id, crumbs: d.crumbs.slice() })),
        };
      }
    }
    if (ph === 'interrogate') {
      v.court = this._court(pid);
      if (!owner && this.ask?.stage === 'react') v.tailForce = this._tailForce(pid);
    }
    if (!owner && (before || v.court)) {
      v.mine = this._broken().filter(o => o.owner === pid).map(o => o.id);
      v.truthMap = Object.fromEntries(this._broken().map(o => [o.id, o.owner]));
    }
    if (ph === 'truth') v.truth = this.truth;
    if (ph === 'score' || ph === 'final') v.score = this.scoreView;
    return v;
  }

  _house(pid) {
    return {
      dogs: [...this.dogs.values()].map(d => ({ id: d.id, room: d.room, x: r1(d.x), y: r1(d.y), dir: d.dir, act: d.act, crumbs: d.crumbs.slice(), barkAt: r2(d.barkAt) })),
      cat: this._catView(),
      objects: this.defs.map(({ id }) => {
        const o = this.objects.get(id);
        return { id, owner: o.owner, level: o.level, prog: r2(o.prog.get(pid) ?? Math.max(0, ...o.prog.values())) };
      }),
      cam: this.cam ? { room: this.cam.room, state: this.cam.state } : null,
      shout: this.shout ? { phase: this.shout.state, left: this._shoutLeft(), heard: this.shout.heard.includes(pid) } : null,
    };
  }

  _office() {
    const c = this.cam;
    return {
      looks: this.looks,
      // 三扇窗：最近一次動靜的時間（now 的時鐘，沒有過是 -99）、熱度＝最近 3 秒吵不吵
      rooms: ROOMS.map((_, i) => ({ noiseAt: r2(this.noiseAt[i]), hot: r2(clamp(this.noises.reduce((s, n) => s + (n.room === i ? Math.max(0, 1 - (this.now - n.at) / 3) : 0), 0) / 1.5, 0, 1)) })),
      // left＝這一次喊話還剩幾秒（結束是 0）；shoutsLeft＝還能喊幾次；shoutWait＝再幾秒才能喊
      shouts: this.shouts.map((s, i) => ({ at: s.at, heard: s.heard.slice(), left: this.shout && i === this.shouts.length - 1 ? r2(this._shoutLeft() + (this.shout.state === 'warn' ? RULES.shoutFreeze : 0)) : 0 })),
      shoutsLeft: this.shoutsLeft, shoutWait: r2(this._shoutWait()),
      cam: c ? { room: c.room, state: c.state } : null,
      // 點下去先看到定格的那一瞬間（snap，亮燈前 0.7 秒也停在這格），亮燈後才是直播
      live: c ? (snap => ({ room: c.room, ...(c.state === 'on' ? this._roomShot(c.room) : { dogs: snap.dogs, cat: snap.cat, objects: snap.objects }), snap }))(this.photos[this.photos.length - 1]) : null,
      photos: this.photos.slice(),
    };
  }

  _court(pid) {
    const a = this.ask, reveal = a?.stage === 'reveal';
    return {
      objects: this._broken().map(o => ({ id: o.id, level: o.level })),
      dogs: [...this.dogs.values()].map(d => ({
        id: d.id, crumbs: d.crumbs.slice(), cone: this.byId.get(d.id).cone,
        barkAt: r2(d.barkAt), loud: r2(d.loud), pitch: r2(d.pitch), tail: r2(d.tail),
        point: reveal || d.id === pid ? d.point : null, pointed: d.point !== null,
      })),
      asksLeft: this.asksLeft, ask: a ? { objId: a.objId, stage: a.stage, left: r2(Math.max(0, a.left)), total: a.total, first: a.first, ...(reveal ? { guilty: { ...a.guilty } } : {}) } : null,
      log: this.log.map(l => ({ objId: l.objId, points: { ...l.points }, tails: { ...l.tails } })),
      photos: this.photos.slice(), heard: [...new Set(this.shouts.flatMap(s => s.heard))], assign: { ...this.assign },
      canJudge: pid === this.ownerId && this._canJudge(), max: RULES.maxAccuse,
    };
  }
}
