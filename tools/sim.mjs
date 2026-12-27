// 全電腦玩家跑大量整場，印出平衡數字。用法：node tools/sim.mjs [每組場數=300] [full|quick|both]
import { Game } from '../src/engine/engine.js';
import { DOGS } from '../src/data.js';

const N = Number(process.argv[2]) || 300, which = process.argv[3] ?? 'both';
const pct = (a, b) => b ? (a / b * 100).toFixed(1).padStart(5) + '%' : '    —';
const avg = (a, b, d = 2) => b ? (a / b).toFixed(d) : '—';

export function runMatch(n, mode, seed) {
  const players = DOGS.slice(0, n).map((d, i) => ({ id: 'p' + i, name: d.name, dog: d.id, bot: true }));
  const g = new Game({ mode, seed, players });
  for (let i = 0; i < 3000 && !g.done; i++) g.tick(1);
  if (!g.done) throw new Error('整場跑不完');
  return g;
}

// 一組（人數＋模式）的所有平衡數字
export function stats(n, mode, N, from = 1) {
  const s = { N, rounds: 0, dogs: 0, items: 0, hits: 0, by: {}, broken: 0, cat: 0, all6: 0, net: 0, parts: { kept: 0, believed: 0, framed: 0 }, lost: 0, zero: 0, zero2: 0, pairs: 0, own: 0, blank: 0, idle: 0, time: 0,
    asked: 0, major: 0, majorOk: 0, snitch: 0, points: 0, photo: 0, shoutN: 0, shoutHeard: 0, lv: 0, story: {}, inc: {}, win: Array(n).fill(0), streak: 0, titles: {}, perObj: {}, noise: 0, truthLen: 0, named: 0, namedOk: 0, tie: 0 };
  const inc = (k, v) => { const c = s.inc[k] ??= [0, 0]; c[0] += v; c[1]++; };
  for (let k = 0; k < N; k++) {
    const g = runMatch(n, mode, k + from); s.time += g.now;
    const zeros = {}, worst = {};
    for (const r of g.history) {
      s.rounds++; s.broken += r.items.length; s.all6 += r.items.length === 6; s.cat += r.items.filter(i => i.culprit === 'cat').length; s.own += r.ownerGain; s.blank += !r.ownerGain; s.photo += r.photoBite;
      s.noise += r.noises; s.truthLen += r.truthLen;
      for (const l of r.log) { const g = l.guilty, c = r.items.find(i => i.objId === l.objId).culprit; if (g.id) { s.named++; s.namedOk += g.id === c; } s.tie += g.tie; }
      for (const h of r.shouts) { s.shoutN++; s.shoutHeard += h; }
      s.story[r.story?.k ?? '無'] = (s.story[r.story?.k ?? '無'] ?? 0) + 1; s.snitch += r.betrayals.length;
      for (const i of r.items) {
        if (i.culprit !== 'cat') { s.items++; s.hits += i.hit; s.lv += i.level; const o = s.perObj[i.objId] ??= [0, 0]; o[0]++; o[1] += i.hit ? 0 : i.level; }
        if (i.points) {
          s.asked++; const cnt = {}; for (const id in i.points) { cnt[i.points[id]] = (cnt[i.points[id]] ?? 0) + 1; s.points++; }
          const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]);
          if (top[0] && top[0][1] >= 2 && top[0][1] > (top[1]?.[1] ?? 0)) { s.major++; s.majorOk += top[0][0] === i.culprit; }   // 多數指同一個
        }
      }
      for (const d of r.results) {
        s.dogs++; s.net += d.gain; s.lost += d.lost; for (const p in s.parts) s.parts[p] += d[p]; s.idle += r.idle[d.id]; s.zero += d.gain === 0;
        if (zeros[d.id] !== undefined) { s.pairs++; s.zero2 += zeros[d.id] && d.gain === 0; } zeros[d.id] = d.gain === 0;
        const b = r.bites[d.id], c = s.by[b] ??= [0, 0]; c[1]++; c[0] += d.caught; inc(b >= 3 ? '3+' : String(b), d.gain);
      }
    }
    const w = g.scoreView.winnerIds; for (const id of w) s.win[g.order.indexOf(id)] += 1 / w.length;
    for (const a of g.scoreView.awards) s.titles[a.title] = (s.titles[a.title] ?? 0) + 1;
  }
  return s;
}

if (process.argv[1]?.endsWith('sim.mjs')) for (const mode of which === 'both' ? ['full', 'quick'] : [which]) {
  console.log(`\n═══ ${mode === 'full' ? '完整版' : '快玩'}，每組 ${N} 場 ═══`);
  for (const n of [3, 4, 5, 6]) {
    const s = stats(n, mode, N), net = s.net / s.dogs;
    console.log(`\n【${n} 人】一場 ${avg(s.time / 60, N, 1)} 分鐘`);
    console.log(`  每件判中 ${pct(s.hits, s.items)}｜狗每局淨賺 ${avg(s.net, s.dogs)}（留住 ${avg(s.parts.kept, s.dogs)}＋主人信了 ${avg(s.parts.believed, s.dogs)}＋冤枉 ${avg(s.parts.framed, s.dogs)}；被沒收 ${avg(s.lost, s.dogs)}）｜主人 ${avg(s.own, s.rounds)}＝狗的 ${(s.own / s.rounds / net).toFixed(2)} 倍`);
    console.log(`  狗整局 0 分 ${pct(s.zero, s.dogs)}，連兩局 0 分 ${pct(s.zero2, s.pairs)}｜咬 0/1/2/3+ 件的平均收入 ${['0', '1', '2', '3+'].map(k => s.inc[k] ? `${avg(...s.inc[k])}(${s.inc[k][1]})` : '—').join(' ')}`);
    console.log(`  被說中過的狗：咬 1/2/3 件 ${[1, 2, 3].map(b => pct(...(s.by[b] ?? [0, 0]))).join(' ')}｜主人空手 ${pct(s.blank, s.rounds)}`);
    console.log(`  多數指同一個時指對 ${pct(s.majorOk, s.major)}（占問話 ${pct(s.major, s.asked)}）｜每題指人 ${avg(s.points, s.asked)}，供出真兇每局 ${avg(s.snitch, s.rounds)}`);
    console.log(`  每局壞 ${avg(s.broken, s.rounds)} 件（貓 ${avg(s.cat, s.rounds)}，六件全壞 ${pct(s.all6, s.rounds)}），狗咬的平均 ${avg(s.lv, s.items)} 級｜拍到正在咬 ${pct(s.photo, s.rounds)}｜喊 ${avg(s.shoutN, s.rounds, 1)} 次、一次聽到 ${avg(s.shoutHeard, s.shoutN)} 隻｜閒置 ${avg(s.idle, s.dogs, 1)} 秒`);
    console.log(`  動靜每局 ${avg(s.noise, s.rounds, 1)} 次｜真相 ${avg(s.truthLen, s.rounds, 1)} 秒｜點名心虛 ${pct(s.named, s.asked)}（真的是牠 ${pct(s.namedOk, s.named)}）、不相上下 ${pct(s.tie, s.asked)}`);
    console.log(`  勝率（依當主人順序）${s.win.map(w => pct(w, N)).join(' ')}｜故事 ${Object.entries(s.story).sort((a, b) => b[1] - a[1]).map(([k, c]) => `${k} ${(c / s.rounds * 100).toFixed(0)}%`).join(' ')}`);
    if (process.argv.includes('--titles')) console.log('  頭銜', Object.entries(s.titles).sort((a, b) => b[1] - a[1]).map(([t, c]) => `${t}×${c}`).join(' '));
  }
}
