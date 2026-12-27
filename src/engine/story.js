// 真相最後的故事頁：從這局的真相裡挑一件最精彩的事，沒有就 null。
export function pickStory(items, last) {
  const c = [], add = (score, s) => c.push({ score: score - (s.k === last ? 1.2 : 0), s });   // 上一局演過的類型，這局稍微讓開
  for (const i of items) {
    const pts = Object.entries(i.points ?? {}), { objId, culprit, accused, level } = i;
    if (accused !== 'cat' && !i.hit) {
      const by = pts.filter(([, to]) => to === accused).map(([from]) => from);
      if (by.length >= 2) add(5 + by.length + level * 0.2, { k: 'gang', objId, victim: accused, by });
      if (by.includes(culprit)) add(5 + level * 0.3, { k: 'liar', objId, liar: culprit, victim: accused });
    }
    if (i.hit && culprit !== 'cat') for (const [from, to] of pts) if (to === culprit) { add(3.6 + level * 0.3, { k: 'betray', objId, from, to }); break; }
    for (const [a, b] of pts) if (a < b && i.points[b] === a) { add(3.4 + level * 0.1, { k: 'mutual', objId, a, b }); break; }
  }
  const dogs = new Set(items.map(i => i.culprit).filter(id => id !== 'cat'));
  for (const dog of dogs) { const mine = items.filter(i => i.culprit === dog); if (mine.length >= 2 && mine.every(i => !i.hit)) add(2.4 + mine.length, { k: 'perfect', dog, n: mine.length }); }
  c.sort((a, b) => b.score - a.score);
  return c[0]?.s ?? null;
}

// 一件東西的真相有多精彩：騙到越多人、冤枉了狗、有人互指，就越後面播
export function spice(i) {
  const p = i.points ?? {}, mutual = Object.keys(p).some(a => p[p[a]] === a);
  return i.tricked.length * 2 + (!i.hit && i.accused !== 'cat' ? 1.5 : 0) + (mutual ? 1 : 0) + i.level * 0.1;
}
