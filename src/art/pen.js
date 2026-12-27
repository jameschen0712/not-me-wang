// 畫筆：手繪感的基本筆觸。所有角色、物品、房間都透過這裡畫，線條才會是同一隻手畫的。
// 重點：外框不是等寬的 stroke，而是「左上細、右下粗」的墨線，邊緣帶一點不規則。
export const INK = '#2a2025';
export const PAPER = '#fff8ea';
export const TAU = Math.PI * 2;

export const lerp = (a, b, k) => a + (b - a) * k;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
export function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// 全域筆況：ink 線色、k 線寬倍率、halo 時只畫外圈（給可互動物品的貼紙白邊用）
export const pen = { ink: INK, k: 1, halo: null, off: 0, lod: 1 }; // off：色塊錯版的位移，像套色沒對準的繪本
export function withPen(set, fn) {
  const old = { ...pen };
  Object.assign(pen, set);
  try { fn(); } finally { Object.assign(pen, old); }
}

// 控制點 [x, y, 尖角?] → 平滑曲線取樣（扁平陣列）
export function curve(pts, closed = true, n = 6) { return sample(pts, closed, pen.lod === 1 ? n : Math.max(2, Math.round(n * pen.lod))); }
function sample(pts, closed, n) {
  const L = pts.length, out = [], segs = closed ? L : L - 1;
  for (let i = 0; i < segs; i++) {
    const p1 = pts[i], p2 = pts[(i + 1) % L];
    const p0 = closed ? pts[(i - 1 + L) % L] : pts[Math.max(0, i - 1)];
    const p3 = closed ? pts[(i + 2) % L] : pts[Math.min(L - 1, i + 2)];
    const d1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const d2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) || 1e-4;
    const d3 = Math.hypot(p3[0] - p2[0], p3[1] - p2[1]);
    const a = p1[2] ? 0 : d2 / (d1 + d2), b = p2[2] ? 0 : d2 / (d2 + d3);
    const m1x = (p2[0] - p0[0]) * a, m1y = (p2[1] - p0[1]) * a;
    const m2x = (p3[0] - p1[0]) * b, m2y = (p3[1] - p1[1]) * b;
    for (let k = 0; k < n; k++) {
      const s = k / n, s2 = s * s, s3 = s2 * s;
      const h1 = 2 * s3 - 3 * s2 + 1, h2 = s3 - 2 * s2 + s, h3 = -2 * s3 + 3 * s2, h4 = s3 - s2;
      out.push(h1 * p1[0] + h2 * m1x + h3 * p2[0] + h4 * m2x, h1 * p1[1] + h2 * m1y + h3 * p2[1] + h4 * m2y);
    }
  }
  if (!closed) out.push(pts[L - 1][0], pts[L - 1][1]);
  return out;
}

export function trace(ctx, f, close = true) {
  ctx.moveTo(f[0], f[1]);
  for (let i = 2; i < f.length; i += 2) ctx.lineTo(f[i], f[i + 1]);
  if (close) ctx.closePath();
}

// 封閉外框：兩圈多邊形夾出粗細變化
export function inkClosed(ctx, f, W, color = pen.ink, seed = 0) {
  const n = f.length / 2;
  let area = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
  const o = area > 0 ? 1 : -1;
  W *= pen.k;
  const A = new Array(n * 2), B = new Array(n * 2), fr = 1 / (W * 3.4 + 1e-6);
  let run = 0;
  for (let i = 0; i < n; i++) {
    const a = ((i - 1 + n) % n) * 2, b = ((i + 1) % n) * 2;
    let tx = f[b] - f[a], ty = f[b + 1] - f[a + 1];
    const d = Math.hypot(tx, ty) || 1; tx /= d; ty /= d;
    const nx = ty * o, ny = -tx * o; // 朝外
    const press = clamp((nx * 0.42 + ny * 0.9) * 0.5 + 0.5);
    const w = W * (0.46 + 0.82 * press * press + 0.1 * Math.sin(run * fr * 0.37 + seed * 2.3));
    const x = f[i * 2], y = f[i * 2 + 1];
    run += Math.hypot(f[b] - x, f[b + 1] - y);
    const a1 = w * 0.55 + W * 0.07 * Math.sin(run * fr + seed * 1.7), b1 = w * 0.45 + W * 0.07 * Math.sin(run * fr * 0.77 + seed * 3.1);
    A[i * 2] = x + nx * a1; A[i * 2 + 1] = y + ny * a1;
    const r = (n - 1 - i) * 2;
    B[r] = x - nx * b1; B[r + 1] = y - ny * b1;
  }
  ctx.beginPath(); trace(ctx, A); trace(ctx, B);
  ctx.fillStyle = color; ctx.fill();
}

// 開放線條：頭尾收尖的毛筆線。t0 / t1 = 起點、終點的粗細比例
export function inkOpen(ctx, f, W, color = pen.ink, t0 = 0.35, t1 = 0.35) {
  const n = f.length / 2;
  if (n < 2) return;
  W *= pen.k;
  const A = [], B = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1) * 2, b = Math.min(n - 1, i + 1) * 2;
    let tx = f[b] - f[a], ty = f[b + 1] - f[a + 1];
    const d = Math.hypot(tx, ty) || 1; tx /= d; ty /= d;
    const s = i / (n - 1), bell = Math.sqrt(Math.max(0, Math.sin(Math.PI * s)));
    const end = s < 0.5 ? t0 : t1;
    const w = W * 0.5 * (end + (1 - end) * bell) * (1 + 0.08 * Math.sin(i * 0.9 + f[0]));
    A.push(f[i * 2] - ty * w, f[i * 2 + 1] + tx * w);
    B.push(f[i * 2] + ty * w, f[i * 2 + 1] - tx * w);
  }
  ctx.beginPath();
  ctx.moveTo(A[0], A[1]);
  for (let i = 2; i < A.length; i += 2) ctx.lineTo(A[i], A[i + 1]);
  const e = (n - 1) * 2, dx = f[e] - f[e - 2], dy = f[e + 1] - f[e - 1], cap = (W * 0.5 * t1) / (Math.hypot(dx, dy) || 1);
  ctx.quadraticCurveTo(f[e] + dx * cap, f[e + 1] + dy * cap, B[e], B[e + 1]);
  for (let i = B.length - 4; i >= 0; i -= 2) ctx.lineTo(B[i], B[i + 1]);
  ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
}

function haloPath(ctx, f, close, extra = 0) {
  ctx.beginPath(); trace(ctx, f, close);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = ctx.fillStyle = pen.halo.color;
  ctx.lineWidth = pen.halo.width * 2 + extra;
  ctx.stroke();
  if (close) ctx.fill();
}

// 主要造型：底色 → 裡面的花紋與陰影（clip） → 墨線
export function shape(ctx, pts, o = {}) {
  const f = o.raw ? pts : curve(pts, true, o.n || 6);
  if (pen.halo) { haloPath(ctx, f, true); return f; }
  const off = pen.off;
  if (off) { ctx.save(); ctx.translate(off, off * 0.8); }
  if (o.fill) { ctx.beginPath(); trace(ctx, f); ctx.fillStyle = o.fill; ctx.fill(); }
  if (o.in) { ctx.save(); ctx.beginPath(); trace(ctx, f); ctx.clip(); o.in(ctx); ctx.restore(); }
  if (off) ctx.restore();
  if (o.w !== 0) inkClosed(ctx, f, o.w || 4, o.ink || pen.ink, o.seed || pts.length);
  return f;
}
// 鉛筆排線：在暗面刷幾筆，手繪感。(x,y) 起點，n 條，每條長 l、間距 gap、角度 a
export function hatch(ctx, x, y, n, l, gap, a, color, w = 1.8) {
  if (pen.halo) return;
  const c = Math.cos(a), s = Math.sin(a);
  for (let i = 0; i < n; i++) {
    const q = l * (0.7 + hash(i * 3 + x) * 0.5), ox = x - s * gap * i + (hash(i + y) - 0.5) * gap * 0.8, oy = y + c * gap * i;
    line(ctx, [[ox, oy], [ox + c * q * 0.5 + s * 0.8, oy + s * q * 0.5 - c * 0.8], [ox + c * q, oy + s * q]], w, color, 0.7, 0.2);
  }
}
// 只有底色、不描線
export function blob(ctx, pts, fill, n = 6) {
  if (pen.halo) return;
  ctx.beginPath(); trace(ctx, curve(pts, true, n)); ctx.fillStyle = fill; ctx.fill();
}
export function line(ctx, pts, w = 3, color, t0, t1) {
  const f = curve(pts, false, 6);
  if (pen.halo) { haloPath(ctx, f, false, w); return; }
  inkOpen(ctx, f, w, color || pen.ink, t0, t1);
}

// 沿著骨架長出來的肢體／尾巴。widths 是半徑。回傳輪廓（扁平陣列，從起點左側繞到起點右側）
export function limbOutline(spine, widths, cap = true, n = 5) {
  const f = sample(spine, false, n), m = f.length / 2, A = [], B = [];
  const wAt = (s) => { const x = s * (widths.length - 1), i = Math.min(widths.length - 2, Math.floor(x)); return lerp(widths[i], widths[i + 1], x - i); };
  let ex = 0, ey = 0;
  for (let i = 0; i < m; i++) {
    const a = Math.max(0, i - 1) * 2, b = Math.min(m - 1, i + 1) * 2;
    let tx = f[b] - f[a], ty = f[b + 1] - f[a + 1];
    const d = Math.hypot(tx, ty) || 1; tx /= d; ty /= d; ex = tx; ey = ty;
    const w = wAt(i / (m - 1));
    A.push(f[i * 2] + ty * w, f[i * 2 + 1] - tx * w);
    B.push(f[i * 2] - ty * w, f[i * 2 + 1] + tx * w);
  }
  if (cap) {
    const w = widths[widths.length - 1], x = f[m * 2 - 2], y = f[m * 2 - 1];
    for (let k = 1; k < 6; k++) {
      const g = (k / 6) * Math.PI, c = Math.cos(g), s = Math.sin(g);
      A.push(x + ey * w * c + ex * w * s, y - ex * w * c + ey * w * s);
    }
  }
  for (let i = B.length - 2; i >= 0; i -= 2) A.push(B[i], B[i + 1]);
  return A;
}
export function limb(ctx, spine, widths, o = {}) {
  const f = limbOutline(spine, widths, o.cap !== false);
  if (pen.halo) { haloPath(ctx, f, true); return f; }
  ctx.beginPath(); trace(ctx, f); ctx.fillStyle = o.fill; ctx.fill();
  if (o.in) { ctx.save(); ctx.beginPath(); trace(ctx, f); ctx.clip(); o.in(ctx); ctx.restore(); }
  if (o.w !== 0) (o.open ? inkOpen(ctx, f, (o.w || 4) * 1.05, o.ink || pen.ink, 0.7, 0.7) : inkClosed(ctx, f, o.w || 4, o.ink || pen.ink, o.seed || 1));
  return f;
}

// 橢圓控制點，帶一點歪
export function oval(x, y, rx, ry, seed = 0, wob = 0.04, n = 10, rot = 0) {
  const p = [], c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, k = 1 + (hash(seed * 7.7 + i * 1.3) - 0.5) * 2 * wob;
    const u = Math.cos(a) * rx * k, v = Math.sin(a) * ry * k;
    p.push([x + u * c - v * s, y + u * s + v * c]);
  }
  return p;
}
// 雲朵／捲毛輪廓（扁平取樣，配 raw:true 用）
export function cloud(x, y, rx, ry, bumps, seed = 0, amp = 0.16, phase = 0) {
  const out = [], per = 8;
  for (let i = 0; i < bumps; i++) { // 每個鼓包圓而飽滿、大小與間隔都不一樣
    const big = 0.7 + hash(seed * 3.1 + i) * 0.6, a0 = i + (hash(seed * 5.3 + i) - 0.5) * 0.34, a1 = i + 1 + (hash(seed * 5.3 + (i + 1) % bumps) - 0.5) * 0.34;
    for (let k = 0; k < per; k++) {
      const u = k / per, a = (lerp(a0, a1, u) / bumps) * TAU + phase, r = 1 - amp * 0.75 + amp * big * Math.pow(Math.sin(u * Math.PI), 0.62);
      out.push(x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r);
    }
  }
  return out;
}
// 一組圖形合成一個剪影：先全部描邊、再全部填色，接縫就不會有多餘的線
export function union(ctx, outlines, fill, W) {
  if (pen.halo) { for (const f of outlines) haloPath(ctx, f, true); return; }
  W *= pen.k;
  ctx.lineJoin = 'round';
  ctx.fillStyle = ctx.strokeStyle = pen.ink;
  ctx.save(); ctx.translate(W * 0.1, W * 0.2);
  ctx.lineWidth = W * 1.25;
  for (const f of outlines) { ctx.beginPath(); trace(ctx, f); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = fill;
  for (const f of outlines) { ctx.beginPath(); trace(ctx, f); ctx.fill(); }
}
export function dot(ctx, x, y, r, color, ry = r) {
  if (pen.halo) return;
  ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.01, r), Math.max(0.01, ry), 0, 0, TAU); ctx.fillStyle = color; ctx.fill();
}

// 離屏快取（LRU，以總像素量控管記憶體，約 96MB 上限）
const store = new Map();
let used = 0;
const BUDGET = 24e6;
export function cached(key, w, h, draw) {
  let c = store.get(key);
  if (c) { store.delete(key); store.set(key, c); return c; }
  w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h));
  c = typeof document !== 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(w, h);
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  store.set(key, c); used += w * h;
  for (const [k, v] of store) { if (used <= BUDGET || k === key) break; store.delete(k); used -= v.width * v.height; v.width = v.height = 0; }
  return c;
}
// 目前 ctx 一單位等於幾個實體像素（含 devicePixelRatio 與呼叫端縮放）
export function deviceScale(ctx) {
  const m = ctx.getTransform ? ctx.getTransform() : { a: 1, b: 0 };
  return Math.max(0.05, Math.hypot(m.a, m.b));
}
// 不會變形的部位（頭殼、耳朵、身體）存成小圖，每格只要貼上；會動的五官、腿、尾巴才即時畫。
// 尺寸以 1.15 倍分級，走遠走近不會一直重畫。
const STEP = Math.log(1.15);
export function layer(ctx, key, x, y, w, h, draw) {
  if (pen.halo) { draw(ctx); return; }
  const e = Math.ceil(Math.log(deviceScale(ctx)) / STEP - 0.02), q = Math.exp(e * STEP), kk = Math.round(pen.k * 16);
  const c = cached(`${key}|${e}|${kk}`, w * q, h * q, (g) => { g.scale(q, q); g.translate(-x, -y); withPen({ lod: 1 }, () => draw(g)); });
  ctx.drawImage(c, x, y, c.width / q, c.height / q);
}
