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

if (process.argv[1]?.endsWith('sim.mjs')) for (const mode of which === 'both' ? ['full', 'quick'] : [which]) {
  console.log(`\n═══ ${mode === 'full' ? '完整版' : '只玩審問'}，每組 ${N} 場 ═══`);
  for (const n of [3, 4, 5, 6]) {
    const s = { rounds: 0, dogs: 0, biters: 0, caught: 0, by: {}, broken: 0, cat: 0, blank: 0, idle: 0, bet: 0, asks: 0, photo: 0, lv: 0, dogItems: 0, hits: 0, time: 0 };
    const win = Array(n).fill(0), pts = Array(n).fill(0), titles = {};
    for (let k = 0; k < N; k++) {
      const g = runMatch(n, mode, k + 1);
      s.time += g.now;
      for (const r of g.history) {
        s.rounds++; s.broken += r.items.length; s.cat += r.items.filter(i => i.culprit === 'cat').length;
        const mine = r.items.filter(i => i.culprit !== 'cat'), hits = mine.filter(i => i.hit).length;
        s.dogItems += mine.length; s.hits += hits; s.lv += mine.reduce((a, i) => a + i.level, 0);
        if (!hits) s.blank++;
        s.bet += r.betrayals.length; s.photo += r.photoBite;
        for (const d of r.results) {
          s.dogs++; s.idle += r.idle[d.id];
          const b = r.bites[d.id]; const c = s.by[b] ??= [0, 0]; c[1]++;
          if (b) { s.biters++; if (d.caught) { s.caught++; c[0]++; } }
        }
      }
      const w = g.scoreView.winnerIds;
      for (const id of w) win[g.order.indexOf(id)] += 1 / w.length;
      for (const p of g.players) pts[g.order.indexOf(p.id)] += p.score;
      for (const a of g.scoreView.awards) titles[a.title] = (titles[a.title] ?? 0) + 1;
    }
    console.log(`\n【${n} 人】平均一場 ${avg(s.time / 60, N, 1)} 分鐘`);
    console.log(`  狗被抓率（有咬的狗）${pct(s.caught, s.biters)}｜咬 1/2/3/4+ 樣：${[1, 2, 3].map(b => `${pct(...(s.by[b] ?? [0, 0]))}(${s.by[b]?.[1] ?? 0})`).join(' ')} ${pct(...Object.entries(s.by).filter(([b]) => b > 3).reduce((a, [, c]) => [a[0] + c[0], a[1] + c[1]], [0, 0]))}｜一口沒咬 ${pct(s.by[0]?.[1] ?? 0, s.dogs)}`);
    console.log(`  每局壞 ${avg(s.broken, s.rounds)} 件（貓 ${avg(s.cat, s.rounds)}），狗咬的平均 ${avg(s.lv, s.dogItems)} 級｜主人單件準度 ${pct(s.hits, s.dogItems)}｜主人一件沒抓到 ${pct(s.blank, s.rounds)}`);
    console.log(`  出賣每局 ${avg(s.bet, s.rounds)} 次｜拍到正在咬 ${pct(s.photo, s.rounds)}｜狗閒置 ${avg(s.idle, s.dogs, 1)} 秒`);
    console.log(`  勝率（依當主人順序）${win.map(w => pct(w, N)).join(' ')}｜平均點心 ${pts.map(p => avg(p, N, 1)).join(' ')}`);
    if (process.argv.includes('--titles')) console.log('  頭銜', Object.entries(titles).sort((a, b) => b[1] - a[1]).map(([t, c]) => `${t}×${c}`).join(' '));
  }
}
