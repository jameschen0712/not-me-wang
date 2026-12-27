// 尾巴手感量測：用「假想真人」跑很多次 5 秒反應，看各種壓法晃多大、主人只看晃動分不分得出真兇。
// 用法：node tools/tail.mjs [次數=1500]
import { Tail, Hand, HANDS } from '../src/engine/tailsim.js';
import { makeRng } from '../src/engine/rng.js';
import { RULES } from '../src/data.js';

export function trial(kind, force, seed) {
  const T = new Tail(seed), H = new Hand(kind, makeRng(seed * 7 + 1)), dt = 1 / 60; let s = 0, n = 0, early = 0, late = 0, en = 0, ln = 0;
  for (let t = 0; t < RULES.askReact; t += dt) {
    const a = Math.abs(T.step(dt, force, H.step(dt, T.a)));
    if (t > 0.5) { s += a; n++; } if (t < 1) { early += a; en++; } if (t > 3) { late += a; ln++; }
  }
  return { mean: s / n, early: early / en, late: late / ln };
}
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
// 一隻真兇一隻無辜，挑晃比較大的那隻：猜對的機率
export const auc = (G, I) => { let w = 0; for (let k = 0; k < G.length; k++) for (let j = 0; j < 20; j++) { const i = I[(k * 13 + j * 37) % I.length]; w += G[k] > i ? 1 : G[k] === i ? 0.5 : 0; } return w / G.length / 20; };

export function measure(N, kinds = Object.keys(HANDS)) {
  const out = {};
  for (const kind of kinds) {
    const I = [], G = [];
    for (let k = 1; k <= N; k++) { I.push(trial(kind, 1, k)); G.push(trial(kind, RULES.guiltyTail, k + N * 3)); }
    const m = a => a.map(x => x.mean);
    out[kind] = { innocent: avg(m(I)), guilty: avg(m(G)), pick: auc(m(G), m(I)), early: avg(I.map(x => x.early)), late: avg(I.map(x => x.late)) };
  }
  return out;
}
if (process.argv[1]?.endsWith('tail.mjs')) {
  const r = measure(Number(process.argv[2]) || 1500), n = { steady: '輕輕反拉（手穩）', shaky: '輕輕反拉（手抖）', over: '反拉過頭', hold: '按中間不動', free: '完全不碰', thrash: '亂甩' };
  for (const k in r) { const x = r[k]; console.log(`${n[k].padEnd(10, '　')} 無辜 ${x.innocent.toFixed(2)}　真兇 ${x.guilty.toFixed(2)}　主人二選一猜對 ${(x.pick * 100).toFixed(0)}%　第一秒 ${x.early.toFixed(2)} → 後兩秒 ${x.late.toFixed(2)}`); }
}
