// 貓：在屋裡走動、坐著發呆，時間到了就去弄壞一件沒人佔的東西。
import { RULES, objById } from '../data.js';

const SPEED = 20;

// 把預定要動手的時刻平均撒在整段時間裡，開場一段時間內一定不動手
export function planCat(rng, players, total, firstAt, lastAt) {
  const max = RULES.catObjects(players);
  // 上限只是最多：有時會偷懶少做，人多只輪到一件的時候偶爾整局都沒動手
  const n = max === 1 ? (rng.chance(0.3) ? 0 : 1) : Math.max(rng.chance(0.1) ? 0 : 1, max - rng.weighted([0.2, 0.35, 0.3, 0.15]));
  const slot = (lastAt - firstAt) / n;
  const plan = [];
  for (let i = 0; i < n; i++) plan.push(Math.min(total, firstAt + slot * i + (i ? slot * rng.range(0.1, 0.8) : Math.min(slot, total * 0.08) * rng.next())));
  return { max, plan };
}

export function newCat(rng, players, total, mode) {
  // 先讓狗各挑一件。完整版從安靜期快結束時起身，揮爪至少 1.6 秒，所以一定過了安靜期才算數
  const first = mode === 'quick' ? 2.6 : RULES.catQuiet - 1;
  return {
    room: rng.int(3), x: rng.range(20, 80), y: rng.range(8, 26), dir: 1, act: 'sit',
    ...planCat(rng, players, total, first, total - (mode === 'quick' ? 3 : 10)), broken: 0,
    hold: 0, job: null, goal: null, rest: rng.range(1, 3),
  };
}

// env: { t, rng, objects:Map, biting(objId)->bool, breakIt(objId, level) }
export function stepCat(c, dt, env) {
  const { rng } = env;
  const free = id => { const o = env.objects.get(id); return o.owner === null && !env.biting(id); };

  if (!c.job && c.plan.length && env.t >= c.plan[0] && c.broken < c.max) {
    const opts = [...env.objects.keys()].filter(free).map(id => objById[id]);
    if (opts.length) {
      c.plan.shift();
      const o = opts[rng.weighted(opts.map(o => (env.near(o) ? 0.3 : 1) / (1 + Math.abs(o.room - c.room))))];
      c.job = { id: o.id, phase: 'go', left: 0, want: rng.chance(0.4) ? 2 : 1 };
    }
  }

  if (c.job) {
    const o = env.objects.get(c.job.id), def = objById[c.job.id];
    if (c.job.phase === 'go') {
      // 有狗先動口了：貓懶得搶，換一件
      if (!free(c.job.id)) { c.plan.unshift(env.t + rng.range(0.5, 2)); c.job = null; c.act = 'sit'; c.rest = 0.8; return; }
      if (walkTo(c, def.room, def.x + (c.room === def.room ? (c.x >= def.x ? 1 : -1) : c.room > def.room ? 1 : -1) * RULES.biteSide, Math.min(28, def.y + RULES.biteFront), dt)) { c.job.phase = 'swipe'; c.job.left = rng.range(1.6, 2.6); }
      return;
    }
    c.act = 'swipe'; c.dir = def.x >= c.x ? 1 : -1;
    if (o.owner === null && !free(c.job.id)) { c.plan.unshift(env.t + rng.range(0.5, 2)); c.job = null; c.act = 'sit'; c.rest = 0.8; return; }
    if (o.owner !== null && o.owner !== 'cat') { c.job = null; return; }
    c.job.left -= dt;
    if (c.job.left <= 0) {
      const lv = o.level + 1;
      if (lv === 1) c.broken++;
      env.breakIt(c.job.id, lv);
      if (lv < c.job.want) c.job.left = rng.range(1.6, 2.4);
      else { c.job = null; c.rest = rng.range(1, 2.5); c.act = 'sit'; }
    }
    return;
  }

  if (c.rest > 0) { c.rest -= dt; c.act = 'sit'; return; }
  if (!c.goal) {
    const room = Math.max(0, Math.min(2, c.room + (rng.chance(0.45) ? (rng.chance(0.5) ? 1 : -1) : 0)));
    c.goal = { room, x: rng.range(12, 88), y: rng.range(6, 27) };
  }
  if (walkTo(c, c.goal.room, c.goal.x, c.goal.y, dt)) { c.goal = null; c.rest = rng.range(0.8, 3.5); }
}

function walkTo(c, room, x, y, dt) {
  c.act = 'walk';
  const tx = room > c.room ? 106 : room < c.room ? -6 : x;
  const dx = tx - c.x, dy = y - c.y, d = Math.sqrt(dx * dx + dy * dy);
  if (room === c.room && d < 1.2) return true;
  const s = Math.min(d, SPEED * dt);
  c.x += dx / d * s; c.y += dy / d * s * 0.6;
  if (Math.abs(dx) > 0.5) c.dir = dx > 0 ? 1 : -1;
  if (c.x > 100) { c.room++; c.x -= 100; } else if (c.x < 0) { c.room--; c.x += 100; }
  return false;
}
