// 有種子的亂數：同一個 seed 永遠得到同一串結果。引擎與電腦玩家只能用這個，不准用 Math.random。
export function hashSeed(...parts) {
  let h = 2166136261 >>> 0;
  for (const ch of parts.join('|')) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}

export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const r = {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    int: n => Math.floor(next() * n),
    chance: p => next() < p,
    pick: arr => arr[Math.floor(next() * arr.length)],
    // 近似常態分布（平均 0、標準差約 1），避免 log／cos 在不同瀏覽器有誤差
    gauss: () => { let s = 0; for (let i = 0; i < 6; i++) s += next(); return (s - 3) * 1.414; },
    shuffle(arr) {
      const out = arr.slice();
      for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
      return out;
    },
    // 依權重抽一個索引
    weighted(ws) {
      let sum = 0; for (const w of ws) sum += Math.max(0, w);
      let x = next() * sum;
      for (let i = 0; i < ws.length; i++) { x -= Math.max(0, ws[i]); if (x < 0) return i; }
      return ws.length - 1;
    },
  };
  return r;
}
