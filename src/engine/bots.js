// 電腦玩家。只看得到 viewFor(自己)，回傳要送出的 input；不碰引擎內部狀態。
// 要像人：會猶豫、有反應延遲、會貪心、會手忙腳亂，主人的推理也會看走眼。
import { RULES, ROOMS, objById, reach } from '../data.js';
import { Tail, Hand } from './tailsim.js';

// 主人推理的準度（調難度只動這裡）
export const OWNER_SKILL = { fog: 0.3, crumb: 1.0, tail: 8, point: 0.3, photo: 5, heard: 0.6, cat: { 2: -0.4, 3: -0.3, 4: -0.6, 5: -0.4 }, calmTail: 0.33 };
// cat＝多願意算給貓（依狗的數量，負的＝寧可算給狗）：狗少時貓真的做得多；狗多時貓頂多一件，猜狗比較划算

const inReach = (d, o) => d.room === o.room && reach(d, o) <= RULES.biteRange;
const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;

// 壓尾巴的手法，比例當作一般朋友局的樣子
const HAND_KINDS = ['steady', 'shaky', 'over', 'hold', 'free'], HAND_ODDS = [0.28, 0.32, 0.15, 0.2, 0.05];

// 新手第一局的電腦主人：線索看得比較不準、比較常怪貓、最多喊一次
export const EASY = { sharp: 0.35, fog: 1.1, cat: 1.2, shouts: 1 };

export function createBrain(rng) {
  return {
    // 個性：整場不變
    greed: rng.range(0.15, 1), nerve: rng.range(0, 1), honest: rng.range(0, 0.4),
    hand: HAND_KINDS[rng.weighted(HAND_ODDS)], chatty: rng.range(0.5, 1.5), sharp: rng.range(0.75, 1.25),
    grudge: {}, mem: { heard: [] },                             // 記仇簿；當主人時對這局的印象
    key: '', m: {},
  };
}

export function think(b, v, dt, rng) {
  const key = `${v.round}/${v.phase}`;
  if (b.key !== key) {
    if (v.phase === 'leave' || b.memRound !== v.round) { b.memRound = v.round; b.mem = { heard: [] }; } b.key = key; b.m = { t: 0, wait: rng.range(0.3, 1.2) }; }
  // 有真人在場時節奏放慢約 25%（真人要讀畫面）；全電腦的模擬不受影響
  const m = b.m; m.pace = v.players.some(p => !p.bot && p.on) && (v.phase === 'mischief' || v.phase === 'pick') ? 0.75 : 1;
  m.t += dt; m.wait -= dt * m.pace;
  const out = [];
  if (v.me.role === 'owner') {
    if (v.phase === 'mischief') ownerWatch(b, m, v, rng, out);
    else if (v.phase === 'pick' || (v.phase === 'keys' && v.office)) ownerKnock(m, v, rng, out);
    else if (v.phase === 'interrogate') ownerAsk(b, m, v, rng, out);
  } else if (v.phase === 'mischief') dogMischief(b, m, v, dt, rng, out);
  else if (v.phase === 'keys') (v.house ? dogKeys : dogKeysQuick)(b, m, v, rng, out);
  else if (v.phase === 'pick') dogPick(b, m, v, rng, out);
  else if (v.phase === 'interrogate') dogCourt(b, m, v, dt, rng, out);
  return out;
}

// ───────────── 共用：走路、咬 ─────────────

function steer(m, x, y, out) {
  x = Math.round(x * 100) / 100; y = Math.round(y * 100) / 100;
  if (Math.abs((m.mx ?? 0) - x) < 0.04 && Math.abs((m.my ?? 0) - y) < 0.04 && !(x === 0 && y === 0 && (m.mx || m.my))) return;
  m.mx = x; m.my = y; out.push({ t: 'move', x, y });
}
const halt = (m, out) => steer(m, 0, 0, out);
function chew(m, on, out) { if (!!m.on !== on) { m.on = on; out.push({ t: 'bite', on }); } }

// 走到某間房的某個點；到了回傳 true
function goTo(m, me, room, x, y, near, out) {
  const tx = room > me.room ? 108 : room < me.room ? -8 : x;
  const dx = tx - me.x, dy = y - me.y;
  if (room === me.room && Math.sqrt(dx * dx + dy * dy) <= near) { halt(m, out); return true; }
  // 前後走比較慢，所以把前後方向放大一點才會走成直線
  const vx = dx, vy = dy / 0.6, l = Math.sqrt(vx * vx + vy * vy) || 1;
  steer(m, vx / l * m.pace, vy / l * m.pace, out);
  return false;
}
const far = (me, room, x) => Math.abs((room * 100 + x) - (me.room * 100 + me.x));

function barkMaybe(b, m, rng, out, rate, dt) {
  if (rng.chance(rate * b.chatty * dt)) out.push({ t: 'bark', loud: rng.range(0.3, 0.95), pitch: clamp(0.5 + rng.gauss() * 0.13, 0, 1), dur: rng.range(0.12, 0.6) });
}

// ───────────── 狗：拆家 ─────────────

// 電腦狗的胃口：基本想吃幾塊、貪心的再多幾塊
export const APPETITE = { base: 0.5, greed: 2.7 };
// 這局打算吃幾塊點心（goal）、最多動幾樣東西（cap）。狗越多越懂得見好就收，偶爾整局裝乖
function appetite(b, m, dogs, rng) {
  if (m.goal !== undefined) return;
  m.goal = Math.max(1, Math.round(APPETITE.base + b.greed * APPETITE.greed + rng.gauss() * 0.9));
  const more = clamp(1.25 / dogs - 0.03 + (b.greed - 0.57) * 0.5, 0.04, 0.9);
  m.cap = rng.chance(0.05) ? 0 : 1;
  while (m.cap && m.cap < 4 && rng.chance(m.cap === 1 ? more : more * 0.6)) m.cap++;
  m.wide = rng.next();                                        // 想每樣咬一口，還是一件咬到爛
}

function chooseObject(b, m, v, me, rng) {
  const mineN = v.mine.length;
  const opts = [];
  for (const o of v.house.objects) {
    if ((o.owner !== null && o.owner !== v.me.id) || o.level >= 3) continue;
    if (o.owner === null && mineN >= m.cap) continue;
    const def = objById[o.id], go = far(me, def.room, def.x) / RULES.dogSpeed;
    if (go + def.lv[o.level] > v.left - 0.8) continue;
    let w = 2 / (1 + go * 0.45 + def.lv[o.level] * 0.12);
    if (o.owner === v.me.id) w *= (0.35 + b.greed) * (o.level === 2 ? 0.6 : 1) * (1.5 - m.wide);
    else {
      w *= mineN === 0 ? 2 : (mineN === 1 ? 0.4 + b.greed * 0.7 : b.greed * 0.7) * (0.5 + m.wide);
      if (v.house.dogs.some(d => d.id !== v.me.id && inReach(d, def))) w *= 0.25;   // 有人在旁邊就不湊熱鬧
    }
    if (v.house.cam?.room === def.room) w *= 0.2;
    opts.push({ id: o.id, w: w * rng.range(0.6, 1.5) });
  }
  return opts.length ? opts[rng.weighted(opts.map(o => o.w))].id : null;
}

function dogMischief(b, m, v, dt, rng, out) {
  const h = v.house, me = h.dogs.find(d => d.id === v.me.id);
  appetite(b, m, h.dogs.length, rng);
  m.state ??= 'think';
  barkMaybe(b, m, rng, out, 1 / 28, dt);

  // 紅燈亮在我這間：愣一下才停得住，手腳慢的會被拍到
  const spotted = h.cam?.room === me.room;
  if (spotted && m.state !== 'freeze') {
    m.shock ??= rng.range(0.25, 0.95) - b.nerve * 0.12;
    m.shock -= dt;
    if (m.shock <= 0) { chew(m, false, out); halt(m, out); m.state = 'freeze'; m.wait = rng.range(0.3, 1.1); return; }
  }
  if (!spotted) m.shock = undefined;

  // 主人喊「不准咬」：嘴巴停下來要一點時間；快升級時會想賭一把
  if (h.shout) {
    if (m.shoutIn === undefined) {
      const o = m.on && h.objects.find(o => o.id === m.obj);
      m.shoutIn = o && o.prog > 0.7 && rng.chance(b.greed * 0.7) ? 9 : rng.range(0.45, 1.3);
    }
    m.shoutIn -= dt;
    if (m.on && m.shoutIn <= 0) { chew(m, false, out); m.sent = false; m.state = 'hush'; m.wait = rng.range(0.15, 0.6); return; }
  } else m.shoutIn = undefined;

  switch (m.state) {
    case 'hush':                                               // 等風頭過了，回去咬同一樣
      if (!h.shout && m.wait <= 0) m.state = 'go';
      return;

    case 'freeze':
      if (h.cam) return;
      if (m.wait <= 0) m.state = 'think';
      return;

    case 'think': {
      if (m.wait > 0) return;
      const got = h.objects.reduce((s, o) => s + (o.owner === v.me.id ? RULES.points[o.level - 1] ?? 0 : 0), 0);
      if (me.crumbs.length && !m.rubbed && rng.chance(0.5)) { m.state = 'rub'; m.until = m.t + rng.range(4, 8); return; }
      m.rubbed = false;
      const id = got < m.goal ? chooseObject(b, m, v, me, rng) : null;
      if (!id) { m.state = 'stroll'; m.until = m.t + rng.range(4, 9); m.to = null; return; }
      const def = objById[id];
      m.obj = id; m.state = 'go'; m.ox = clamp(def.x + rng.range(-5, 5), 4, 96); m.oy = clamp(def.y + rng.range(-2, 4), 3, 27);
      return;
    }

    case 'go': {
      const def = objById[m.obj], o = h.objects.find(o => o.id === m.obj);
      if (o.owner !== null && o.owner !== v.me.id) { halt(m, out); m.state = 'think'; m.wait = rng.range(0.3, 1); return; }
      if (h.cam && h.cam.room === def.room && me.room !== def.room) { halt(m, out); return; }   // 先別走進鏡頭
      if (goTo(m, me, def.room, m.ox, m.oy, 2.5, out)) { m.state = 'bite'; m.wait = rng.range(0.1, 0.5); m.lv = o.level; }
      return;
    }

    case 'bite': {
      if (m.wait > 0 || (h.shout && !m.on)) return;
      const o = h.objects.find(o => o.id === m.obj);
      if ((o.owner !== null && o.owner !== v.me.id) || o.level >= 3) { chew(m, false, out); m.state = 'think'; m.wait = rng.range(0.3, 1.1); return; }
      if (m.on) m.sent += dt;                                  // 剛開口會先滑到定位，等一下才判斷有沒有咬到
      if (m.on && me.act !== 'bite' && m.sent > 0.6) { chew(m, false, out); m.sent = false; m.state = 'think'; m.wait = rng.range(0.3, 0.8); return; }
      if (o.level > m.lv) {
        m.lv = o.level;
        const got = h.objects.reduce((s, q) => s + (q.owner === v.me.id ? RULES.points[q.level - 1] ?? 0 : 0), 0);
        const time = v.left > objById[m.obj].lv[o.level] + 0.5;
        if (!time || got >= m.goal || rng.chance(0.3 - b.greed * 0.2 + m.wide * 0.4)) { m.stopAt = m.t + rng.range(0.3, 0.9); }
      }
      if (m.stopAt && m.t >= m.stopAt) { m.stopAt = 0; chew(m, false, out); m.sent = false; m.state = 'think'; m.wait = rng.range(0.3, 1.2); return; }
      if (!m.on) m.sent = 0;
      chew(m, true, out);
      return;
    }

    case 'rub': {
      const prey = h.dogs.filter(d => d.id !== v.me.id && Math.abs(d.room - me.room) <= 1).sort((a, z) => far(me, a.room, a.x) - far(me, z.room, z.x))[0];
      if (!me.crumbs.length || m.t > m.until || !prey) { halt(m, out); m.state = 'think'; m.rubbed = true; m.wait = rng.range(0.2, 0.6); return; }
      goTo(m, me, prey.room, prey.x, prey.y, 1, out);
      return;
    }

    case 'stroll': {
      // 吃飽了：到處晃、湊過去看別人，偶爾坐一下，看到沾碎屑的就閃
      if (m.t > m.until) { m.goal += rng.chance(0.15 + b.greed * 0.35) ? rng.int(3) : 0; m.state = 'think'; m.wait = 0; return; }
      const dirty = !me.crumbs.length && h.dogs.find(d => d.id !== v.me.id && d.crumbs.length && d.act === 'walk' && d.room === me.room && Math.abs(d.x - me.x) < 22);
      if (dirty && b.nerve > 0.35) { const x = me.x + (me.x >= dirty.x ? 25 : -25); m.to = { room: me.room, x: clamp(x, 5, 95), y: clamp(me.y + rng.range(-8, 8), 4, 27) }; m.wait = 0; }
      if (m.wait > 0) return;
      if (!m.to) {
        const pal = rng.chance(0.4) ? rng.pick(h.dogs) : null;
        const room = pal ? pal.room : clamp(me.room + rng.int(3) - 1, 0, 2);
        m.to = { room, x: pal ? clamp(pal.x + rng.range(-20, 20), 6, 94) : rng.range(8, 92), y: rng.range(5, 27) };
      }
      if (goTo(m, me, m.to.room, m.to.x, m.to.y, 2, out)) { m.to = null; m.wait = rng.range(0.3, 1.6); }
      return;
    }
  }
}

// 最後 8 秒：有碎屑的找人蹭，乾淨的躲
function dogKeys(b, m, v, rng, out) {
  if (m.wait > 0) return;
  const h = v.house, me = h.dogs.find(d => d.id === v.me.id);
  const others = h.dogs.filter(d => d.id !== v.me.id).sort((a, z) => far(me, a.room, a.x) - far(me, z.room, z.x));
  if (me.crumbs.length && others.length) { goTo(m, me, others[0].room, others[0].x, others[0].y, 0.5, out); return; }
  const threat = others.find(d => d.crumbs.length);
  if (threat && far(me, threat.room, threat.x) < 30) {
    let away = me.room * 100 + me.x >= threat.room * 100 + threat.x ? 1 : -1;
    if (me.room === 0 && me.x < 8) away = 1; else if (me.room === 2 && me.x > 92) away = -1;
    steer(m, away, me.y > 15 ? -0.3 : 0.3, out);
  } else if (!m.to || goTo(m, me, m.to.room, m.to.x, m.to.y, 2, out)) m.to = { room: me.room, x: rng.range(15, 85), y: rng.range(6, 26) };
}

function dogKeysQuick(b, m, v, rng, out) {
  if (m.wait > 0) return;
  m.wait = rng.range(0.5, 1.8);
  const me = v.pick.dogs.find(d => d.id === v.me.id);
  if (!me.crumbs.length || rng.chance(0.25)) return;
  const others = v.pick.dogs.filter(d => d.id !== v.me.id);
  if (others.length) out.push({ t: 'rub', target: rng.pick(others).id });
}

function dogPick(b, m, v, rng, out) {
  appetite(b, m, v.pick.dogs.length, rng);
  if (!m.begun) { m.begun = true; m.first = rng.range(2, 7); }   // 第一樣在 2～7 秒之間才出手
  if (m.t < m.first) return;
  if (v.pick.busy) { m.wait = rng.range(0.2, 0.9); return; }
  if (m.wait > 0) return;
  m.wait = rng.range(0.3, 0.9);
  const got = v.pick.objects.reduce((s, o) => s + (o.owner === v.me.id && o.level ? RULES.points[o.level - 1] : 0), 0);
  const full = got >= m.goal, opts0 = v.pick.objects.filter(o => o.owner === v.me.id && o.level < 3);
  if (full || (!opts0.length && v.mine.length >= m.cap)) {
    // 吃飽了：偶爾再貪一口，不然就說「好了」
    if (full && m.cap && !v.pick.done.includes(v.me.id) && rng.chance(0.08 + b.greed * 0.15)) m.goal += 1;
    else if (!v.pick.done.includes(v.me.id)) out.push({ t: 'pickDone' });
    return;
  }
  const opts = v.pick.objects.filter(o => ((o.owner === null && v.mine.length < m.cap && (v.pick.canMore || !v.mine.length)) || o.owner === v.me.id) && o.level < 3);
  if (!opts.length) { if (v.pick.canMore && !v.pick.objects.some(o => o.owner === null) && !v.pick.done.includes(v.me.id)) out.push({ t: 'pickDone' }); return; }
  out.push({ t: 'pick', objId: opts[rng.weighted(opts.map(o => o.owner === null ? (v.mine.length ? 0.2 + m.wide * 0.9 : 2) : 1.4 - m.wide))].id });
}

// ───────────── 狗：審問 ─────────────

function dogCourt(b, m, v, dt, rng, out) {
  remember(b, m, v);
  const c = v.court, a = c.ask;
  if (!a || a.stage !== 'react') { m.ask = null; barkMaybe(b, m, rng, out, a ? 0.05 : 0.035, dt); return; }
  if (m.ask !== a.objId) {
    m.ask = a.objId; m.at = 0;
    m.pointAt = rng.range(0.7, a.total * 0.8); m.barkIn = rng.range(0.3, 1.6);
    m.wag = new Tail(rng.next()); m.hand = new Hand(rng.chance(0.85) ? b.hand : rng.pick(HAND_KINDS), rng);
    m.target = whom(b, v, a.objId, rng);
  }
  m.at += dt;
  if (m.target && m.at >= m.pointAt) { out.push({ t: 'point', target: m.target }); m.target = rng.chance(0.12) ? whom(b, v, a.objId, rng) : null; m.pointAt = m.at + rng.range(0.4, 1); }
  if (m.at >= m.barkIn) {
    m.barkIn = m.at + rng.range(0.6, 2.2) / b.chatty;
    out.push({ t: 'bark', loud: rng.range(0.4, 1), pitch: clamp(0.5 + rng.gauss() * 0.16, 0, 1), dur: rng.range(0.12, 0.7) });
  }
  if (v.tailForce) {
    // 跟真人玩同一條尾巴：看著尾巴、慢半拍、手會抖
    for (let k = 0; k < 6; k++) m.wag.step(dt / 6, v.tailForce, m.hand.step(dt / 6, m.wag.a));
    out.push({ t: 'tail', v: m.wag.a });
  }
}

// 電腦狗指人的習慣（調「多數決準不準」只動這裡）
export const POINT = { betray: 6.5, crumb: 1.4, heard: 0.8, cone: 0.4, grudge: 1.8, cat: 0.5, realCat: 1.6 };

// 主人信了真話 +1、信了假話 +2：出賣真兇最可信，栽贓看起來最像的（同色碎屑、嘴巴沒停）賺比較多，還有人是在記仇
function whom(b, v, objId, rng) {
  if (rng.chance(0.05)) return null;                          // 裝傻不指
  const truth = v.truthMap[objId], me = v.me.id, crumb = objById[objId].crumb, level = v.court.objects.find(o => o.id === objId).level;
  const s = id => v.players.find(p => p.id === id)?.score ?? 0, ids = v.court.dogs.map(d => d.id).filter(id => id !== me);
  const lead = Math.max(...ids.map(s)), opts = [];
  for (const d of v.court.dogs) {
    if (d.id === me) continue;
    let w = 1 + (d.crumbs.includes(crumb) ? POINT.crumb : 0) + (v.court.heard.includes(d.id) ? POINT.heard : 0) + (d.cone ? POINT.cone : 0) + (b.grudge[d.id] ?? 0) * POINT.grudge;
    if (s(d.id) === lead && lead > s(me)) w += 0.5;           // 分數最高的先拉下來
    if (d.id === truth) w += truth === me ? 0 : POINT.betray * (0.4 + b.honest * 3);
    opts.push({ id: d.id, w });
  }
  if (truth === 'cat') opts.push({ id: 'cat', w: POINT.realCat * opts.length / 2 });
  else if (level < 3) opts.push({ id: 'cat', w: POINT.cat });
  return opts.length ? opts[rng.weighted(opts.map(o => o.w))].id : null;
}

// 記仇：誰指過我，記一筆；過一陣子會淡掉
function remember(b, m, v) {
  const L = v.court.log; m.logged ??= 0;
  for (; m.logged < L.length; m.logged++) {
    for (const id in b.grudge) b.grudge[id] *= 0.7;
    const pts = L[m.logged].points;
    for (const from in pts) if (pts[from] === v.me.id) b.grudge[from] = Math.min(2, (b.grudge[from] ?? 0) + 1);
  }
}

// ───────────── 主人 ─────────────

// 閒著就敲敲門，嚇嚇狗
function ownerKnock(m, v, rng, out) {
  m.knock ??= rng.range(1.5, 7);
  if (m.t >= m.knock) { m.knock = m.t + rng.range(2.5, 7); if (rng.chance(0.6)) out.push({ t: 'knock' }); }
}

// 電腦主人偷看的本事：guess 越大越常挑錯窗，slow 越大越慢半拍
export const WATCH = { guess: 1, slow: 1 };
// 主人只看得到三扇窗在不在震，沒有精確的時間表
function ownerWatch(b, m, v, rng, out) {
  const f = v.office, hot = f.rooms.map(r => r.hot), loud = Math.max(...hot), busy = hot.indexOf(loud);
  // 喊完聽到誰的嘴巴沒停：順便記得那時候哪間最吵（人的印象，不一定記得住）
  f.shouts.forEach((s, i) => { if (s.left > 0) for (const id of s.heard) if (!b.mem.heard.some(h => h.i === i && h.id === id)) b.mem.heard.push({ i, id, room: loud > 0.2 && rng.chance(0.75) ? busy : null }); });

  const canShout = f.shoutsLeft > (b.easy ? RULES.shouts - EASY.shouts : 0);
  if (canShout && !f.shoutWait && !f.cam && !m.shoot && v.left > RULES.shoutLastCall + 1) {
    if (m.yell) { if (m.t >= m.yell) { m.yell = 0; m.yellFrom = m.t + rng.range(6, 11); out.push({ t: 'shout' }); } }
    else if (m.t > (m.yellFrom ??= rng.range(3, 11)) && rng.chance(loud > 0.6 ? 0.25 : loud > 0.2 ? 0.1 : v.left < 16 ? 0.03 : 0)) m.yell = m.t + rng.range(0.3, 0.9);
  }
  if (!f.looks || f.cam || m.yell) return;
  if (m.shoot) { if (m.t >= m.shoot.at) { out.push({ t: 'cam', room: m.shoot.room }); m.last = m.shoot.room; m.shoot = null; m.from = m.t + rng.range(6, 12); } return; }
  m.from ??= rng.range(3, 14);
  const late = v.left < 6 + f.looks * 5;                      // 再不看就沒機會了
  if (m.t < m.from && !late) return;
  if (loud > 0.3 && rng.chance(0.3)) m.shoot = { room: rng.weighted(hot.map(h => h + WATCH.guess)), at: m.t + rng.range(WATCH.slow, WATCH.slow + 0.9) };   // 三扇窗都在響，不一定挑得準，也不一定來得及
  else if (late && rng.chance(0.15)) m.shoot = { room: rng.weighted(hot.map((h, i) => h + (i === m.last ? 0.1 : 0.4))), at: m.t + rng.range(0.2, 1) };
}

// 每件東西對每個嫌疑人的可疑程度（越高越像）。全部來自主人看得到的線索。
export function suspicion(v, fogOf, sharp = 1, blameCat = 0, mem = { heard: [] }) {
  const c = v.court, K = OWNER_SKILL, n = c.dogs.length;
  const catShare = clamp(RULES.catObjects(n + 1) * 0.6 / Math.max(1, c.objects.length), 0.05, 0.9);
  const table = {};
  for (const o of c.objects) {
    const def = objById[o.id], row = {};
    // 貓最多弄到 2 級，咬爛成 3 級的一定是狗
    row.cat = o.level >= 3 ? -99 : Math.log(catShare / ((1 - catShare) / n)) + (K.cat[n] ?? 0) + blameCat + fogOf(o.id, 'cat');
    for (const d of c.dogs) {
      let s = fogOf(o.id, d.id);
      if (d.crumbs.includes(def.crumb)) s += K.crumb * sharp;
      else if (!d.crumbs.length) s -= 0.35 * sharp;
      for (const p of c.photos) {
        const shot = p.dogs.find(q => q.id === d.id);
        if (!shot || p.room !== def.room) continue;
        const d0 = reach(shot, def);
        if (shot.act === 'bite') s += d0 <= RULES.biteRange ? K.photo : -0.5;
        else if (d0 <= RULES.biteRange) s += 0.5;
        if (shot.crumbs.includes(def.crumb)) s += 0.5 * sharp;
      }
      // 喊話時嘴巴沒停：一定有在咬東西；要是記得那時哪間在吵，那間的東西更可疑
      if (c.heard.includes(d.id)) {
        const rooms = mem.heard.filter(h => h.id === d.id && h.room !== null).map(h => h.room);
        s += K.heard * sharp * (rooms.includes(def.room) ? 1 : rooms.length ? 0.1 : 0.4);
      }
      for (const l of c.log) {
        if (l.objId === o.id && !(d.cone && RULES.coneStillsTail)) {
          // 跟「一般人壓著尾巴大概晃多少」比；大家都很穩的話，戴羞恥圈看不到尾巴的那隻反而可疑
          // 有的狗天生愛晃：同一局別次問話牠晃多大，也拿來當牠的平常值
          const rest = c.log.filter(q => q.objId !== o.id).map(q => q.tails[d.id] ?? 0), n = rest.length;
          const usual = (K.calmTail * 2 + rest.reduce((a, x) => a + x, 0)) / (2 + n);
          s += K.tail * sharp * ((l.tails[d.id] ?? 0) - usual);
        }
        if (l.objId === o.id) for (const from in l.points) if (l.points[from] === d.id) s += K.point;
      }
      row[d.id] = s;
    }
    table[o.id] = row;
  }
  return table;
}

function deduce(b, m, v, rng) {
  // 看走眼的程度一局固定，不會每次想都跳來跳去
  const fog = b.fogRound === v.round ? b.fog : (b.fogRound = v.round, b.fog = {});
  const f = (o, w) => fog[`${o}/${w}`] ??= rng.gauss() * (b.easy ? EASY.fog : OWNER_SKILL.fog);
  const table = suspicion(v, f, b.easy ? EASY.sharp : b.sharp, b.easy ? EASY.cat : 0, b.mem), plan = {}, used = {};
  const cells = [];
  for (const o in table) {
    const vals = Object.entries(table[o]), sum = vals.reduce((s, [, x]) => s + Math.exp(x), 0);
    for (const [who, x] of vals) cells.push({ o, who, p: Math.exp(x) / sum });
  }
  cells.sort((a, z) => z.p - a.p);
  for (const { o, who } of cells) {
    if (plan[o] || (who !== 'cat' && (used[who] ?? 0) >= RULES.maxAccuse)) continue;
    plan[o] = who; used[who] = (used[who] ?? 0) + 1;
  }
  return { plan, cells };
}

// 照目前想法改一件；都一致就回傳 false。先清空再改，才不會撞到每隻 2 件的上限
function assignOne(v, plan, out) {
  const cur = v.court.assign;
  const wrong = v.court.objects.filter(o => plan[o.id] && cur[o.id] !== plan[o.id]);
  if (!wrong.length) return false;
  const count = who => Object.values(cur).filter(x => x === who).length;
  const ok = wrong.find(o => plan[o.id] === 'cat' || count(plan[o.id]) < RULES.maxAccuse);
  if (ok) out.push({ t: 'assign', objId: ok.id, to: plan[ok.id] });
  else out.push({ t: 'assign', objId: wrong.find(o => cur[o.id])?.id ?? wrong[0].id, to: null });
  return true;
}

function ownerAsk(b, m, v, rng, out) {
  const c = v.court;
  // 給真人看畫面和吵架的時間：開場至少 3 秒才問，每次揭曉後再等 2～4 秒
  const human = v.players.some(p => !p.bot && p.on);
  if (!m.opened) { m.opened = true; m.wait = rng.range(3, 4.5); }
  if (c.ask) { m.wait = human ? rng.range(2, 4) : rng.range(1.4, 3.2); return; }
  if (m.wait > 0) return;
  if (c.asksLeft > 0) {
    // 先問還猜不準又咬得兇的
    const asked = new Set(c.log.map(l => l.objId)), { cells } = deduce(b, m, v, rng);
    const opts = c.objects.filter(o => !asked.has(o.id)).map(o => {
      const best = Math.max(...cells.filter(x => x.o === o.id).map(x => x.p));
      return { id: o.id, w: (1.15 - best) * (0.6 + o.level * 0.5) };
    });
    if (opts.length) { out.push({ t: 'ask', objId: opts[rng.weighted(opts.map(o => o.w * o.w))].id }); return; }
  }
  m.wait = rng.range(0.6, 1.5);
  if (!assignOne(v, deduce(b, m, v, rng).plan, out)) out.push({ t: 'submit' });
}
