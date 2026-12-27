// 整場結束的 3 個頭銜：全部依真實統計挑，why 用一句白話交代根據。
export function newStats() {
  return {
    bites: 0, levels: 0,          // 咬壞幾件、總共幾級
    dogRounds: 0, cleanRounds: 0, // 當狗幾局、其中一口都沒咬的局數
    escaped: 0, kept: 0,          // 有咬卻沒被抓的局數、因此留住的點心
    caught: 0, lost: 0,           // 被抓的局數、被沒收的點心
    framed: 0,                    // 被栽贓：不是牠咬的卻判給牠，幾件
    snitch: 0, lies: 0,           // 指了真兇、指了無辜的（狗或貓），各幾次
    guiltyTail: 0, guiltyAsks: 0, // 被問到自己做的事時，尾巴平均晃多大
    rubs: 0, barks: 0, onCam: 0,  // 蹭給別人幾次、叫幾聲、被監視器拍到正在咬
    ownHits: 0, ownItems: 0, ownBlank: 0, // 當主人：判中幾件狗做的、共幾件狗做的、完全沒抓到
  };
}

const top = (ps, f) => {
  let best = null;
  for (const p of ps) { const v = f(p.stats); if (v !== null && v > 0 && (!best || v > best.v)) best = { p, v }; }
  return best;
};

export function pickAwards(players) {
  const c = [];
  const add = (title, f, weight, why) => { const b = top(players, f); if (b) c.push({ id: b.p.id, title, why: why(b.p.stats), w: weight(b.p.stats) }); };

  add('最會裝無辜', s => s.escaped && s.kept, s => 2 + s.kept * 0.5 + s.escaped, s => `有 ${s.escaped} 局明明咬了東西卻全身而退，吞下 ${s.kept} 塊點心`);
  add('告密王', s => s.snitch, s => 1.5 + s.snitch * 1.5, s => `主人一問，就指出真兇 ${s.snitch} 次`);
  add('尾巴最誠實', s => s.guiltyAsks ? s.guiltyTail / s.guiltyAsks - 0.3 : null, s => 2 + 6 * (s.guiltyTail / s.guiltyAsks), s => `被問到自己咬的東西時，尾巴平均晃到 ${Math.round(s.guiltyTail / s.guiltyAsks * 100)}%`);
  add('被冤枉最多次', s => s.framed, s => 1.5 + s.framed * 1.3, s => `有 ${s.framed} 件不是牠做的，主人卻算在牠頭上`);
  add('最貪心', s => s.levels, s => 1 + s.levels * 0.3, s => `整場咬壞 ${s.bites} 件，加起來 ${s.levels} 塊點心的份量`);
  add('栽贓高手', s => s.rubs >= 2 ? s.rubs : null, s => 1 + s.rubs * 0.8, s => `把身上的碎屑蹭給別人 ${s.rubs} 次`);
  add('嘴巴最硬', s => s.lies >= 2 ? s.lies : null, s => 0.8 + s.lies * 0.7, s => `被問話時指錯人 ${s.lies} 次，臉都不紅`);
  add('鏡頭最愛的狗', s => s.onCam, s => 3 + s.onCam * 2, s => `正在咬的時候被監視器拍到 ${s.onCam} 次`);
  add('名偵探', s => s.ownHits >= 2 ? s.ownHits / s.ownItems : null, s => 1.5 + s.ownHits * 0.9, s => `當主人那局，狗咬的 ${s.ownItems} 件裡判中 ${s.ownHits} 件`);
  add('最好騙的主人', s => s.ownBlank && s.ownItems, s => 2.5 + s.ownItems * 0.5, s => `狗咬壞了 ${s.ownItems} 件，牠當主人一件都沒判中`);
  add('點心搬運工', s => s.lost, s => 1 + s.lost * 0.4, s => `辛苦咬來的 ${s.lost} 塊點心，全部被主人收走`);
  add('最愛講話', s => s.barks, s => 0.3 + s.barks * 0.05, s => `整場叫了 ${s.barks} 聲`);
  add('真的沒做', s => s.cleanRounds, s => 1.2 + s.cleanRounds, s => `有 ${s.cleanRounds} 局當狗，真的一口都沒咬`);
  c.sort((a, b) => b.w - a.w);

  // 先讓三個獎分給不同人，不夠再重複
  const out = [];
  for (const a of c) if (out.length < 3 && !out.some(o => o.id === a.id)) out.push(a);
  for (const a of c) if (out.length < 3 && !out.includes(a)) out.push(a);
  // 保底：整場什麼都沒發生也湊得出三個
  const quiet = players.slice().sort((a, b) => a.stats.barks - b.stats.barks);
  const spare = [
    p => ({ id: p.id, title: '最安靜', why: `整場只叫了 ${p.stats.barks} 聲` }),
    p => ({ id: p.id, title: '最乖', why: `整場只咬壞 ${p.stats.bites} 件` }),
    p => ({ id: p.id, title: '最佳室友', why: `碎屑只蹭給別人 ${p.stats.rubs} 次` }),
  ];
  for (let i = 0; out.length < 3; i++) out.push(spare[i](quiet[i % quiet.length]));
  return out.map(({ id, title, why }) => ({ id, title, why }));
}
