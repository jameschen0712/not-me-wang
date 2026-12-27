// 整場結束的 3 個頭銜：全部依真實統計，why 一句白話、帶具體數字。
// 每個頭銜先找出「這項全場第一」的人，再看他領先多少、這頭銜多稀罕，加一點亂數，讓連玩幾場不會老是同三個。
import { objById } from '../data.js';

export function newStats() {
  return {
    bites: 0, levels: 0, wrecks: 0, nibbles: 0, fav: {}, // 咬壞幾件、共幾級、咬到 3 級幾件、只咬 1 級幾件、各樣咬過幾次
    cleanRounds: 0,               // 當狗卻一口都沒咬的局數
    escaped: 0, kept: 0, best: 0, // 有咬卻沒被抓的局數、因此留住的點心、單局最多留住幾塊
    caught: 0, lost: 0,           // 被抓的局數、被沒收的點心
    framed: 0, believed: 0, tricked: 0, pointedAt: 0,      // 不是牠咬的卻判給牠幾件、被別的狗指幾次
    snitch: 0, lies: 0, blameCat: 0, // 指出真兇、指錯人、明明是狗做的卻推給貓，各幾次
    guiltyTail: 0, guiltyAsks: 0, // 被問到自己做的事時，尾巴平均晃多大
    rubs: 0, gotRub: 0, taken: 0, // 蹭給別人、被別人蹭、想咬的被搶走，各幾次
    barks: 0, loud: 0, walk: 0,   // 叫幾聲、音量加總、左右走的距離（一間房寬 100）
    onCam: 0, sat: 0, heard: 0,   // 被監視器拍到正在咬、紅燈一亮就坐好、喊「不准咬」還沒停嘴，各幾次
    ownHits: 0, ownItems: 0, ownBlank: 0, ownCat: 0, // 當主人：判中、狗咬的件數、完全沒抓到、把狗做的算給貓
  };
}

const tail = s => s.guiltyTail / s.guiltyAsks;
const favOf = s => Object.entries(s.fav).sort((a, b) => b[1] - a[1])[0];

// [頭銜, 稀罕程度, 比大小用的數值（0 或 null＝不夠格）, 說明]
export const TITLES = [
  ['最會裝無辜', 1.0, s => s.escaped >= 2 ? s.escaped : 0, s => `有 ${s.escaped} 局咬了東西都沒人發現，還跟著大家搖頭`],
  ['一夜致富', 1.0, s => s.best >= 4 ? s.best : 0, s => `單單一局就偷渡 ${s.best} 塊點心，嘴角還沒擦`],
  ['主人的軍師', 1.1, s => s.believed >= 3 ? s.believed : 0, s => `牠指誰主人就信誰，靠一張嘴賺了 ${s.believed} 塊`],
  ['騙術大師', 1.2, s => s.tricked >= 2 ? s.tricked : 0, s => `隨口亂指，主人居然信了 ${s.tricked} 次`],
  ['告密王', 1.1, s => s.snitch >= 2 ? s.snitch : 0, s => `主人才剛問完，牠就把真兇供出來，前後 ${s.snitch} 次`],
  ['尾巴最誠實', 1.05, s => s.guiltyAsks && tail(s) > 0.42 ? tail(s) : 0, s => `嘴巴說沒有，尾巴晃到 ${Math.round(tail(s) * 100)}%，全招了`],
  ['金獎影帝', 1.5, s => s.guiltyAsks && tail(s) < 0.3 ? 1 - tail(s) : 0, s => `明明就是牠咬的，尾巴只晃 ${Math.round(tail(s) * 100)}%，鎮定得可怕`],
  ['被冤枉最多次', 1.1, s => s.framed >= 2 ? s.framed : 0, s => `有 ${s.framed} 件真的不是牠，主人說「就是你」`],
  ['眾矢之的', 1.0, s => s.pointedAt >= 4 ? s.pointedAt : 0, s => `一有事大家就指牠，前後被指了 ${s.pointedAt} 次`],
  ['處長的仇人', 1.2, s => s.blameCat >= 2 ? s.blameCat : 0, s => `狗做的事推給貓 ${s.blameCat} 次，處長記住牠了`],
  ['嘴巴最硬', 0.9, s => s.lies >= 3 ? s.lies : 0, s => `指錯人 ${s.lies} 次，每次都說得很肯定`],
  ['最貪心', 0.9, s => s.bites >= 3 ? s.levels : 0, s => `咬壞 ${s.bites} 件，下巴應該很痠`],
  ['拆到只剩渣', 1.1, s => s.wrecks >= 2 ? s.wrecks : 0, s => `有 ${s.wrecks} 件被牠咬到認不出原本是什麼`],
  ['淺嚐就好', 1.2, s => s.nibbles >= 2 && !s.wrecks ? s.nibbles : 0, s => `${s.nibbles} 件都只咬一口就走，說是在減肥`],
  ['專情的狗', 1.1, s => { const f = favOf(s); return f && f[1] >= 2 ? f[1] : 0; }, s => { const [id, n] = favOf(s); return `前後咬了 ${n} 次${objById[id].name}，是真愛`; }],
  ['栽贓高手', 0.9, s => s.rubs >= 4 ? s.rubs : 0, s => `碎屑蹭給別人 ${s.rubs} 次，還順便說了聲借過`],
  ['會走路的黏毛滾輪', 0.8, s => s.gotRub >= 4 ? s.gotRub : 0, s => `被別人蹭了 ${s.gotRub} 次碎屑，走到哪黏到哪`],
  ['慢半拍', 1.1, s => s.taken >= 2 ? s.taken : 0, s => `想咬的東西被搶走 ${s.taken} 次，只能舔舔嘴`],
  ['鏡頭最愛的狗', 0.95, s => s.onCam, s => `嘴裡還咬著就被監視器拍到 ${s.onCam} 次，角度很好`],
  ['坐得最端正', 1.2, s => s.sat >= 2 ? s.sat : 0, s => `紅燈一亮馬上坐好，${s.sat} 次都像得過獎的乖狗`],
  ['嘴巴停不下來', 1.0, s => s.heard >= 2 ? s.heard : 0, s => `主人都喊「不准咬」了，還被聽到嚼了 ${s.heard} 次`],
  ['半夜跑酷', 0.8, s => s.walk >= 1500 ? s.walk : 0, s => `來回跑了 ${Math.round(s.walk / 100)} 間房的距離，樓下鄰居都知道`],
  ['名偵探', 1.2, s => s.ownHits >= 2 && s.ownHits / s.ownItems >= 0.6 ? s.ownHits / s.ownItems : 0, s => `當主人時狗咬了 ${s.ownItems} 件，牠判中 ${s.ownHits} 件`],
  ['最好騙的主人', 1.2, s => s.ownBlank ? s.ownItems : 0, s => `家裡被狗咬壞 ${s.ownItems} 件，牠一件都沒判中`],
  ['處長的黑粉', 1.3, s => s.ownCat >= 2 ? s.ownCat : 0, s => `當主人時，把狗做的 ${s.ownCat} 件算到處長頭上`],
  ['點心搬運工', 1.0, s => s.lost >= 3 ? s.lost : 0, s => `辛苦咬來的點心，有 ${s.lost} 塊是幫主人搬的`],
  ['社區廣播電台', 0.7, s => s.barks >= 10 ? s.barks : 0, s => `整場叫了 ${s.barks} 聲，里長要來關心了`],
  ['真的沒做', 0.85, s => s.cleanRounds, s => `有 ${s.cleanRounds} 局一口都沒咬，講了也沒人信`],
];

export function pickAwards(players, rng) {
  const c = [];
  for (const [title, rare, value, why] of TITLES) {
    const vs = players.map(p => Number(value(p.stats)) || 0), best = Math.max(...vs);
    if (best <= 0) continue;
    const tied = players.filter((_, i) => vs[i] === best), p = tied.length > 1 ? rng.pick(tied) : tied[0];
    const mean = (vs.reduce((a, b) => a + b, 0) - best) / Math.max(1, players.length - 1);
    const lead = Math.min(1, (best - mean) / best);          // 0＝大家都一樣，1＝只有牠有
    c.push({ id: p.id, title, why: why(p.stats), w: rare * (0.6 + 0.5 * lead) + rng.range(0, 0.9) });
  }
  c.sort((a, b) => b.w - a.w);

  // 三個獎盡量分給不同人，不夠再重複
  const out = [];
  for (const a of c) if (out.length < 3 && !out.some(o => o.id === a.id)) out.push(a);
  for (const a of c) if (out.length < 3 && !out.includes(a)) out.push(a);
  // 保底：整場什麼都沒發生也湊得出三個
  const quiet = players.slice().sort((a, b) => a.stats.barks - b.stats.barks);
  const spare = [
    p => ({ id: p.id, title: '省話一哥', why: `整場只叫了 ${p.stats.barks} 聲，惜字如金` }),
    p => ({ id: p.id, title: '最乖', why: `整場只咬壞 ${p.stats.bites} 件，主人感動到想哭` }),
    p => ({ id: p.id, title: '最佳室友', why: `碎屑只蹭給別人 ${p.stats.rubs} 次，很有禮貌` }),
  ];
  for (let i = 0; out.length < 3; i++) out.push(spare[i](quiet[i % quiet.length]));
  return out.map(({ id, title, why }) => ({ id, title, why }));
}
