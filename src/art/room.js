// 房間：同一個家的三間房。線條用暖棕色、對比壓低，讓狗與物品跳出來。
// 家具位置用寬度比例、尺寸用同一個單位 k，所以 1:1 到 2.4:1 都不會被拉扁。
import { TAU, hatch, blob, cached, clamp, curve, deviceScale, dot, hash, inkOpen, lerp, limb, line, oval, pen, rng, shape, trace, withPen } from './pen.js';

const LINE = '#8a5f49';
const R = [
  { wall: '#f0bf93', wall2: '#eab483', wains: '#f7dfbf', floor: '#dfb283', floor2: '#d3a271', plank: '#c08d5e', side: '#e0a678', rug: '#c9705a', rug2: '#e9b48a', accent: '#c9705a' },
  { wall: '#c5d3ac', wall2: '#b9c99e', wains: '#f3ecd2', floor: '#e3c79b', floor2: '#d6cfa9', plank: '#b99a6c', side: '#afc096', rug: '#dd9f4c', rug2: '#f3d79c', accent: '#7f9c73' },
  { wall: '#bfb8da', wall2: '#b2aad0', wains: '#eee3ea', floor: '#d9b190', floor2: '#cda17f', plank: '#b88a68', side: '#a9a0c8', rug: '#8c82b6', rug2: '#d5cbe6', accent: '#8c82b6' },
];
const WOOD = '#c98f5f', WOOD2 = '#b27a4c', WOOD3 = '#dda977', CREAM = '#fbf0da';

// 版面：地板線在 55%，左右牆往內收
function layout(w, h) {
  const k = Math.min(h / 340, w / 400), fy = h * 0.55, mx = Math.min(w * 0.115, h * 0.17), sy = h * 0.9;
  return { k, fy, mx, sy };
}
export function floorPos(roomIndex, x, y, w, h) {
  const { k, fy, mx, sy } = layout(w, h), d = clamp(y / 30, -0.1, 1.1);
  // 扁房間（手機直式一次看三間）橫向有空位，狗和物品放大到最多 1.28 倍；接近方形的房間不變
  const fat = clamp((w / 400) / (h / 340), 1, 1.28);
  const py = fy + h * 0.05 + d * h * 0.36;
  const inset = Math.max(0, mx * (1 - (py - fy) / (sy - fy))) + 14 * k; // 牆腳斜線以內
  return { px: lerp(inset, w - inset, x / 100), py, scale: k * fat * (0.72 + 0.24 * d) };
}

export function drawRoom(ctx, roomIndex, w, h, o = {}) {
  const i = ((roomIndex % 3) + 3) % 3, ds = deviceScale(ctx);
  const c = cached(`room${i}|${Math.round(w * ds)}|${Math.round(h * ds)}`, w * ds, h * ds, (g) => { g.scale(ds, ds); paintRoom(g, i, w, h); });
  ctx.drawImage(c, 0, 0, w, h);
  alive(ctx, i, w, h, o.t || 0);
  const dim = o.dim === true ? 0.5 : clamp(o.dim || 0);
  if (dim) { ctx.fillStyle = `rgba(38,24,44,${dim * 0.8})`; ctx.fillRect(0, 0, w, h); }
}

// 會動的小東西：時鐘鐘擺、鍋子蒸氣、星星眨眼（便宜，不進快取）
function alive(ctx, i, w, h, t) {
  const L = layout(w, h), { k, fy } = L;
  withPen({ ink: LINE }, () => {
    if (i === 0) { const x = clockX(w, L), y = fy - 165 * k; ctx.save(); ctx.translate(x, y + 17 * k); ctx.rotate(Math.sin(t * 3) * 0.3); ctx.scale(k, k); line(ctx, [[0, 0], [0, 20]], 2.6); dot(ctx, 0, 22, 5, LINE); dot(ctx, 0, 22, 3.2, '#f3bd3a'); ctx.restore(); }
    if (i === 2) { const [x, y] = winPos(w, L); for (let s = 0; s < 4; s++) { const a = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.4 + s * 1.7)); ctx.globalAlpha = a; dot(ctx, x + [-24, -8, 20, 27][s] * k, y + [-22, 14, 18, -6][s] * k, 1.9 * k, '#fff6d8'); } ctx.globalAlpha = 1; }
  });
}
const clockX = (w, L) => (w / L.k > 640 ? w * 0.56 : w * 0.575);
const winPos = (w, L) => [w * (w / L.k > 640 ? 0.4 : 0.36), L.fy - 118 * L.k];

function rect(ctx, x, y, w, h, o, sk = 1) { // 手繪方塊：四角微歪
  const s = (x * 7 + y * 3 + w) | 0, j = n => (hash(s + n) - 0.5) * 3 * sk;
  return shape(ctx, [[x + j(1), y + j(2), 1], [x + w / 2, y + j(3) * 0.6], [x + w + j(4), y + j(5), 1], [x + w + j(9) * 0.4, y + h / 2], [x + w + j(6), y + h + j(7), 1], [x + w / 2, y + h + j(10) * 0.5], [x + j(8), y + h + j(9), 1]], { n: 4, ...o });
}

function paintRoom(ctx, i, w, h) {
  const C = R[i], L = layout(w, h), { k, fy, mx, sy } = L;
  withPen({ ink: LINE, k: 1, off: 2.2 * k }, () => {
    // 牆
    ctx.fillStyle = C.wall; ctx.fillRect(0, 0, w, h);
    wallpaper(ctx, i, w, fy, k, C, mx);
    // 天花板線
    ctx.fillStyle = C.wains; ctx.fillRect(0, 0, w, 7 * k); line(ctx, [[0, 7.5 * k], [w / 2, 8.4 * k], [w, 7.2 * k]], 2.2 * k, LINE, 1, 1);
    // 地板
    ctx.beginPath(); trace(ctx, [mx, fy, w - mx, fy, w, sy, w, h, 0, h, 0, sy]); ctx.fillStyle = C.floor; ctx.fill();
    floor(ctx, i, w, h, L, C);
    // 側牆（含門）
    for (const s of [-1, 1]) sideWall(ctx, i, s, w, h, L, C);
    // 牆裙與踢腳板
    ctx.fillStyle = C.wains; ctx.fillRect(mx, fy - 52 * k, w - mx * 2, 52 * k);
    line(ctx, [[mx, fy - 52 * k], [w / 2, fy - 53 * k], [w - mx, fy - 52 * k]], 3 * k, LINE, 1, 1);
    const step = 34 * k, n = Math.floor((w - mx * 2) / step), off = (w - mx * 2 - n * step) / 2;
    ctx.globalAlpha = 0.35; for (let a = 0; a <= n; a++) line(ctx, [[mx + off + a * step, fy - 49 * k], [mx + off + a * step + hash(a) * 2, fy - 12 * k]], 2 * k, LINE, 1, 1); ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff8ea'; ctx.fillRect(mx, fy - 10 * k, w - mx * 2, 10 * k);
    line(ctx, [[mx, fy - 10 * k], [w - mx, fy - 10.5 * k]], 2.2 * k, LINE, 1, 1);
    line(ctx, [[mx, fy], [w / 2, fy + 0.8 * k], [w - mx, fy]], 3.6 * k, LINE, 1, 1);
    // 牆角的排線陰影
    for (const s of [-1, 1]) { const hx = s < 0 ? mx + 5 * k : w - mx - 24 * k; ctx.globalAlpha = 0.55; for (let y = 24 * k; y < fy - 70 * k; y += 34 * k) hatch(ctx, hx + hash(y) * 4 * k, y, 4, 17 * k, 6 * k, s < 0 ? -0.6 : 0.6, C.side, 2 * k); ctx.globalAlpha = 1; }
    [living, kitchen, bedroom][i](ctx, w, h, L, C);
    // 前緣壓一條暗邊，把視線收在地板中間
    const g = ctx.createLinearGradient(0, h * 0.86, 0, h); g.addColorStop(0, 'rgba(120,70,50,0)'); g.addColorStop(1, 'rgba(120,70,50,.22)'); ctx.fillStyle = g; ctx.fillRect(0, h * 0.86, w, h * 0.14);
  });
}

function wallpaper(ctx, i, w, fy, k, C, mx) {
  const s = 46 * k;
  for (let y = 0, r = 0; y < fy; y += s * 0.8, r++) for (let x = (r % 2) * s / 2; x < w + s; x += s) {
    const X = x + (hash(r * 31 + x) - 0.5) * 4 * k, Y = y + s * 0.5;
    if (i === 0) { blob(ctx, oval(X, Y, 4.2 * k, 6 * k, r + x, 0.12, 8, 0.4), C.wall2); blob(ctx, oval(X + 6 * k, Y - 5 * k, 3 * k, 4.6 * k, x, 0.12, 8, -0.5), C.wall2); }
    else if (i === 1) { ctx.fillStyle = C.wall2; ctx.fillRect(X - 1.2 * k, y, 2.4 * k, s * 0.5); }
    else { line(ctx, [[X - 5 * k, Y], [X + 5 * k, Y]], 3 * k, C.wall2, 0.4, 0.4); line(ctx, [[X, Y - 6 * k], [X, Y + 6 * k]], 3 * k, C.wall2, 0.4, 0.4); }
  }
}

function floor(ctx, i, w, h, L, C) {
  const { k, fy, mx, sy } = L;
  ctx.save(); ctx.beginPath(); trace(ctx, [mx, fy, w - mx, fy, w, sy, w, h, 0, h, 0, sy]); ctx.clip();
  const vx = w / 2, vy = fy - h * 0.62, at = (x, y) => vx + (x - vx) * ((y - vy) / (fy - vy));
  const rows = [0, 0.1, 0.23, 0.4, 0.62, 0.9].map(r => fy + (h - fy) * r / 0.9);
  const st = 44 * k, n = Math.ceil(w / st) + 2;
  if (i === 1) { // 廚房：棋盤磚
    for (let r = 0; r < rows.length - 1; r++) for (let a = -n; a < n; a++) if ((a + r) % 2 === 0) { const y1 = rows[r], y2 = rows[r + 1], x1 = vx + a * st, x2 = x1 + st; ctx.beginPath(); trace(ctx, [at(x1, y1), y1, at(x2, y1), y1, at(x2, y2), y2, at(x1, y2), y2]); ctx.fillStyle = C.floor2; ctx.fill(); }
  } else { // 木地板：同一批木頭
    const rd = rng(i + 4);
    for (let r = 0; r < rows.length - 1; r++) { const y1 = rows[r], y2 = rows[r + 1]; if (r % 2) { ctx.fillStyle = C.floor2; ctx.globalAlpha = 0.45; ctx.fillRect(0, y1, w, y2 - y1); ctx.globalAlpha = 1; }
      line(ctx, [[0, y1], [w * 0.5, y1 + 1], [w, y1]], 1.8 * k, C.plank, 1, 1);
      for (let x = rd() * 120 * k; x < w; x += (110 + rd() * 120) * k) { line(ctx, [[x, y1], [at(x, y2) * 0.02 + x * 0.98, y2]], 1.8 * k, C.plank, 1, 1); if (rd() > 0.4) line(ctx, [[x + 24 * k, (y1 + y2) / 2], [x + 44 * k, (y1 + y2) / 2 - 1], [x + 62 * k, (y1 + y2) / 2 + 1]], 1.3 * k, C.plank, 0.2, 0.2); } }
  }
  // 地毯
  const cx = w * (i === 1 ? 0.5 : 0.53), cy = fy + (h - fy) * 0.56, rx = Math.min(w * 0.31, 190 * k), ry = (h - fy) * 0.27;
  blob(ctx, oval(cx + 2 * k, cy + 4 * k, rx * 1.02, ry * 1.04, 3, 0.015, 16), 'rgba(110,60,40,.16)');
  ctx.globalAlpha = 0.72;
  shape(ctx, oval(cx, cy, rx, ry, 3, 0.015, 16), { fill: C.rug2, w: 2.6 * k });
  if (i === 2) { blob(ctx, oval(cx, cy, rx * 0.84, ry * 0.8, 5, 0.02, 16), C.rug); blob(ctx, oval(cx, cy, rx * 0.68, ry * 0.62, 6, 0.02, 16), C.rug2); }
  else if (i === 1) { for (let a = -4; a <= 4; a++) line(ctx, [[cx + a * rx * 0.21, cy - ry * 0.8 * Math.sqrt(1 - (a * 0.21) ** 2)], [cx + a * rx * 0.215, cy + ry * 0.8 * Math.sqrt(1 - (a * 0.21) ** 2)]], 7 * k, C.rug, 0.7, 0.7); }
  else { blob(ctx, oval(cx, cy, rx * 0.88, ry * 0.86, 5, 0.02, 16), C.rug); blob(ctx, oval(cx, cy, rx * 0.78, ry * 0.74, 6, 0.02, 16), C.rug2); blob(ctx, oval(cx, cy, rx * 0.46, ry * 0.44, 7, 0.02, 14), C.rug); blob(ctx, oval(cx, cy, rx * 0.37, ry * 0.34, 8, 0.02, 14), C.rug2); }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// 側牆：斜的一片，有門洞通往隔壁；客廳左邊是大門、臥室右邊是衣櫃牆
function sideWall(ctx, i, s, w, h, L, C) {
  const { k, fy, mx, sy } = L, X = v => (s < 0 ? v : w - v);
  ctx.beginPath(); trace(ctx, [X(0), 0, X(mx), 0, X(mx), fy, X(0), sy]); ctx.fillStyle = C.side; ctx.fill();
  ctx.beginPath(); trace(ctx, [X(0), sy - 72 * k, X(mx), fy - 52 * k, X(mx), fy, X(0), sy]); ctx.fillStyle = tone(C.wains, -14); ctx.fill();
  line(ctx, [[X(0), sy - 72 * k], [X(mx), fy - 52 * k]], 2.6 * k, LINE, 1, 1);
  const next = i + s, has = next >= 0 && next <= 2, front = i === 0 && s < 0;
  const yb = x => lerp(sy, fy, x / mx); // 牆腳線
  if (has || front) {
    const a = mx * 0.14, b = mx * 0.8, ta = yb(a) - 208 * k, tb = yb(b) - 172 * k;
    const N = has ? R[next] : { wall: WOOD, floor: WOOD, side: WOOD2 };
    shape(ctx, [[X(a - 5 * k), yb(a) + 2 * k, 1], [X(a - 5 * k), ta - 7 * k, 1], [X(b + 5 * k), tb - 7 * k, 1], [X(b + 5 * k), yb(b) + 1 * k, 1]], { fill: CREAM, w: 3.4 * k, n: 4 });
    shape(ctx, [[X(a), yb(a), 1], [X(a), ta, 1], [X(b), tb, 1], [X(b), yb(b), 1]], { fill: has ? N.wall : '#b5574a', w: 3 * k, n: 4, in: c => {
      if (has) { // 看得到隔壁房間的牆色和地板
        c.fillStyle = N.wains; c.fillRect(X(s < 0 ? 0 : mx), fy - 60 * k, mx, 60 * k);
        c.beginPath(); trace(c, [X(0), sy, X(0), fy + 6 * k, X(mx), fy - 14 * k, X(mx), sy]); c.fillStyle = N.floor; c.fill();
        line(c, [[X(0), fy + 6 * k], [X(mx), fy - 14 * k]], 2.6 * k);
        blob(c, [[X(a), ta], [X(a + mx * 0.16), ta], [X(a + mx * 0.12), yb(a)], [X(a), yb(a)]], 'rgba(90,50,50,.16)');
      } else { // 大門
        shape(c, [[X(a + mx * 0.12), ta + 26 * k, 1], [X(b - mx * 0.1), tb + 24 * k, 1], [X(b - mx * 0.1), tb + 74 * k, 1], [X(a + mx * 0.12), ta + 86 * k, 1]], { fill: '#c96a5a', w: 2 * k, n: 3 });
        dot(c, X(b - mx * 0.1), fy - 34 * k, 5 * k, LINE); dot(c, X(b - mx * 0.1), fy - 35 * k, 3.4 * k, '#f3bd3a');
      }
    } });
    // 腳踏墊：告訴你這裡可以走；顏色就是隔壁房間的主色
    const mc = has ? N.accent : '#a98a5e';
    shape(ctx, [[X(b + 3 * k), yb(b) + 7 * k, 1], [X(b + 40 * k), yb(b) + 9 * k, 1], [X(a + 46 * k), yb(a) + 1 * k, 1], [X(a + 5 * k), yb(a) - 2 * k, 1]], { fill: mc, w: 2.6 * k, n: 3, in: c => { const px = X((a + b) / 2 + 23 * k), py = (yb(a) + yb(b)) / 2 + 5 * k; dot(c, px, py + 2 * k, 6 * k, CREAM, 3 * k); for (const g of [-6, -2, 2, 6]) dot(c, px + g * k, py - (4 - Math.abs(g) * 0.35) * k, 1.8 * k, CREAM, 1.3 * k); } });
  } else { // 臥室右牆：窄衣櫃鏡
    const a = mx * 0.2, b = mx * 0.74; shape(ctx, [[X(a), yb(a) - 188 * k], [X((a + b) / 2), yb((a + b) / 2) - 186 * k], [X(b), yb(b) - 158 * k], [X(b), yb(b) - 40 * k], [X(a), yb(a) - 48 * k]], { fill: '#dfe6ee', w: 6 * k, ink: WOOD2, in: c => blob(c, [[X(a), yb(a) - 100 * k], [X(b), yb(b) - 150 * k], [X(b), yb(b) - 120 * k], [X(a), yb(a) - 66 * k]], '#f2f5f8') });
  }
  line(ctx, [[X(0), sy], [X(mx), fy]], 3.6 * k, LINE, 1, 1); line(ctx, [[X(mx), 0], [X(mx), fy]], 3 * k, LINE, 1, 1);
}
function tone(hex, d) { const n = parseInt(hex.slice(1), 16), f = s => clamp(((n >> s) & 255) + d, 0, 255); return `rgb(${f(16)},${f(8)},${f(0)})`; }

// ───── 共用家具語彙：圓角木櫃＋外八短腳＋圓把手 ─────
function cabinet(ctx, x, y, W, H, k, doors, col = WOOD) {
  for (const s of [0.1, 0.9]) limb(ctx, [[x + W * s, y - 12 * k], [x + W * s + (s < 0.5 ? -4 : 4) * k, y]], [4 * k, 2.6 * k], { fill: WOOD2, w: 2.6 * k });
  rect(ctx, x, y - H - 9 * k, W, H, { fill: col, w: 3 * k, in: c => { c.fillStyle = WOOD2; c.globalAlpha = 0.45; c.fillRect(x, y - 9 * k - H * 0.14, W, H); c.globalAlpha = 1; } }, k);
  rect(ctx, x - 4 * k, y - H - 14 * k, W + 8 * k, 7 * k, { fill: WOOD3, w: 2.8 * k }, k);
  const dw = (W - 6 * k) / doors;
  for (let d = 0; d < doors; d++) { rect(ctx, x + 3 * k + d * dw + 3 * k, y - H - 1 * k, dw - 6 * k, H - 14 * k, { w: 2 * k }, k); dot(ctx, x + 3 * k + d * dw + (d % 2 ? 11 * k : dw - 11 * k), y - H * 0.5 - 6 * k, 2.8 * k, LINE); }
}
function frame(ctx, x, y, W, H, k, draw, tilt = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(k, k);
  rect(ctx, -W / 2, -H / 2, W, H, { fill: WOOD, w: 2.8 }); rect(ctx, -W / 2 + 5, -H / 2 + 5, W - 10, H - 10, { fill: CREAM, w: 2, in: draw });
  ctx.restore();
}
function curtainWindow(ctx, x, y, k, sky, cur, night) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  rect(ctx, -44, -44, 88, 90, { fill: CREAM, w: 3 });
  rect(ctx, -37, -37, 74, 76, { fill: sky, w: 2.4, in: c => { if (night) { dot(c, 8, -14, 12, '#fbeec4'); dot(c, 13, -18, 10.5, sky); } else { blob(c, oval(-14, -8, 18, 8, 2, 0.1), '#fff'); blob(c, [[-40, 24], [-16, 12], [10, 24], [40, 14], [40, 44], [-40, 44]], '#a9c08a'); } } });
  line(ctx, [[0, -37], [0, 38]], 3.6, CREAM, 1, 1); line(ctx, [[-1.6, -37], [-1.6, 38]], 1.6); line(ctx, [[-37, 0], [37, 1]], 3.6, CREAM, 1, 1); line(ctx, [[-37, 1.6], [37, 2.6]], 1.6);
  for (const s of [-1, 1]) shape(ctx, [[s * 60, -54], [s * 26, -54], [s * 28, -20], [s * 40, 14], [s * 46, 54], [s * 62, 56], [s * 63, 0]], { fill: cur, w: 2.8, in: c => { for (const q of [36, 47]) line(c, [[s * q, -54], [s * (q + 4), 0], [s * (q + 8), 58]], 2, LINE, 0.5, 0.5); } });
  line(ctx, [[-70, -54], [0, -56], [70, -54]], 4.6, WOOD2, 1, 1); dot(ctx, -70, -54, 4, WOOD2); dot(ctx, 70, -54, 4, WOOD2);
  ctx.restore();
}
function lampShade(ctx, x, y, k, tall, col) { // 立燈／床頭燈
  line(ctx, [[x, y], [x, y - tall * k]], 4 * k, WOOD2, 1, 1); shape(ctx, oval(x, y - 1 * k, 13 * k, 4 * k, 2), { fill: WOOD2, w: 2.4 * k });
  ctx.globalAlpha = 0.16; for (const r of [62, 48, 34]) blob(ctx, oval(x, y - (tall - 2) * k, r * k, r * 0.92 * k, r, 0.05), '#fff2c4'); ctx.globalAlpha = 1;
  shape(ctx, [[x - 11 * k, y - (tall + 26) * k, 1], [x + 12 * k, y - (tall + 27) * k, 1], [x + 23 * k, y - (tall - 6) * k, 1], [x, y - (tall - 9) * k], [x - 22 * k, y - (tall - 6) * k, 1]], { fill: col, w: 2.8 * k });
}
function books(ctx, x, y, k, n, seed) { let cx = x; const pal = ['#c9705a', '#d9a456', '#8fa27f', '#9a8fbd', '#e8d6b4']; for (let i = 0; i < n; i++) { const bw = (6 + hash(seed + i) * 5) * k, bh = (18 + hash(seed + i * 3) * 11) * k; rect(ctx, cx, y - bh, bw, bh, { fill: pal[(i + seed) % 5], w: 2 * k }, k * 0.6); cx += bw + 0.6 * k; } }
// 遠處剪影小狗畫像：這家人真的很愛狗
function pupPortrait(c, col, ear) { blob(c, [[-20, 26], [-14, 6], [14, 6], [20, 26]], col); blob(c, oval(0, -2, 13, 12, 2), col); for (const s of [-1, 1]) blob(c, [[s * 8, -10], [s * 18, -14], [s * 19, 4], [s * 12, 4]], ear); dot(c, -5, -3, 1.8, LINE); dot(c, 5, -3, 1.8, LINE); dot(c, 0, 3, 2.6, LINE, 2); }

function living(ctx, w, h, L, C) {
  const { k, fy, mx } = L, wide = w / k;
  // 沙發後面：兩幅畫＋時鐘；右邊電視櫃
  const sx = floorPos(0, 30, 7, w, h).px;
  frame(ctx, sx - 30 * k, fy - 142 * k, 58, 66, k, c => { c.fillStyle = '#f3d7ae'; c.fillRect(-40, -40, 80, 80); pupPortrait(c, '#fff8ea', '#8a6a5c'); }, -0.03);
  frame(ctx, sx + 32 * k, fy - 150 * k, 46, 42, k, c => { c.fillStyle = '#cfdcc0'; c.fillRect(-40, -40, 80, 80); blob(c, [[-24, 22], [-8, -4], [4, 10], [14, 0], [26, 22]], '#8fa27f'); dot(c, 10, -9, 4, '#f3bd3a'); }, 0.04);
  const cx = clockX(w, L), cy = fy - 165 * k;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k); shape(ctx, [[-17, -10], [0, -28, 1], [17, -10], [19, 18], [-19, 18]], { fill: WOOD, w: 2.8 }); dot(ctx, 0, 1, 13, LINE); dot(ctx, 0, 1, 11, CREAM); line(ctx, [[0, 1], [0, -7]], 2.4); line(ctx, [[0, 1], [6, 4]], 2.4); ctx.restore();
  const tw = Math.min(150, wide * 0.3), tx = w * 0.79 - tw * k / 2 - (wide < 460 ? 4 * k : 0);
  cabinet(ctx, tx, fy + 6 * k, tw * k, 36 * k, k, 3);
  // 電視
  rect(ctx, tx + tw * 0.14 * k, fy - 108 * k, tw * 0.72 * k, 58 * k, { fill: '#7d6a66', w: 3 * k, in: c => blob(c, [[tx, fy - 108 * k], [tx + tw * 0.5 * k, fy - 112 * k], [tx + tw * 0.3 * k, fy - 46 * k], [tx, fy - 46 * k]], '#8f7b76') }, k);
  line(ctx, [[tx + tw * 0.4 * k, fy - 48 * k], [tx + tw * 0.6 * k, fy - 48 * k]], 5 * k, LINE, 0.8, 0.8);
  const lampX = w * (wide > 560 ? 0.585 : 0.575); lampShade(ctx, lampX, fy + 5 * k, k, 74, '#f6d38a');
  if (wide > 620) { const bx = mx + 22 * k; cabinet(ctx, bx, fy + 6 * k, 62 * k, 96 * k, k, 1, WOOD); rect(ctx, bx + 7 * k, fy - 92 * k, 48 * k, 34 * k, { fill: WOOD2, w: 2 * k }, k); books(ctx, bx + 10 * k, fy - 58 * k, k, 5, 2); rect(ctx, bx + 7 * k, fy - 52 * k, 48 * k, 34 * k, { fill: WOOD2, w: 2 * k }, k); books(ctx, bx + 12 * k, fy - 18 * k, k, 4, 7); }
  if (wide > 720) frame(ctx, w * 0.68, fy - 140 * k, 44, 52, k, c => { c.fillStyle = '#e9c9b8'; c.fillRect(-40, -40, 80, 80); c.scale(0.8, 0.8); pupPortrait(c, '#8f7b76', '#6b5a57'); }, 0.03);
}

function kitchen(ctx, w, h, L, C) {
  const { k, fy, mx } = L, wide = w / k;
  // 磁磚帶
  const y0 = fy - 108 * k; ctx.fillStyle = '#f6f0dc'; ctx.fillRect(mx, y0, w - mx * 2, 50 * k);
  for (let a = 0; mx + a * 17 * k < w - mx; a++) line(ctx, [[mx + a * 17 * k, y0], [mx + a * 17 * k, y0 + 50 * k]], 1.3 * k, '#d5c9a8', 1, 1);
  for (let r = 0; r <= 3; r++) line(ctx, [[mx, y0 + r * 16.6 * k], [w - mx, y0 + r * 16.6 * k]], 1.3 * k, '#d5c9a8', 1, 1);
  line(ctx, [[mx, y0], [w - mx, y0]], 2.4 * k, LINE, 1, 1);
  const x0 = mx + 10 * k, fw = 62 * k, x1 = w - mx - 8 * k; // 冰箱在右
  const cw = x1 - fw - 10 * k - x0, d = Math.max(3, Math.round(cw / (54 * k)));
  cabinet(ctx, x0, fy + 6 * k, cw, 46 * k, k, d);
  // 爐子＋鍋
  const ox = x0 + cw * 0.72; rect(ctx, ox - 27 * k, fy - 44 * k, 54 * k, 42 * k, { fill: '#d8d3c4', w: 2.8 * k }, k); rect(ctx, ox - 19 * k, fy - 32 * k, 38 * k, 22 * k, { fill: '#8a7770', w: 2.4 * k }, k); for (const s of [-1, 0, 1]) dot(ctx, ox + s * 13 * k, fy - 38 * k, 2.6 * k, LINE);
  shape(ctx, [[ox - 18 * k, fy - 74 * k, 1], [ox + 18 * k, fy - 74 * k, 1], [ox + 16 * k, fy - 53 * k], [ox, fy - 51 * k], [ox - 16 * k, fy - 53 * k]], { fill: '#d98d5a', w: 2.8 * k }); shape(ctx, [[ox - 19 * k, fy - 75 * k], [ox, fy - 83 * k], [ox + 19 * k, fy - 75 * k], [ox, fy - 72 * k]], { fill: '#e5a878', w: 2.6 * k }); dot(ctx, ox, fy - 85 * k, 3.4 * k, LINE);
  // 水槽窗
  curtainWindow(ctx, x0 + cw * 0.3, fy - 146 * k, k * 0.76, '#cfe4ea', '#f2d28d');
  // 吊架＋廚具
  const hx = ox, hy = fy - 150 * k; line(ctx, [[hx - 34 * k, hy], [hx + 34 * k, hy]], 4 * k, WOOD2, 1, 1);
  line(ctx, [[hx - 22 * k, hy], [hx - 22 * k, hy + 18 * k]], 3 * k, LINE, 1, 1); dot(ctx, hx - 22 * k, hy + 25 * k, 9.5 * k, LINE); dot(ctx, hx - 22 * k, hy + 25 * k, 7.4 * k, '#a9988c');
  line(ctx, [[hx, hy], [hx, hy + 20 * k]], 3 * k, LINE, 1, 1); shape(ctx, oval(hx, hy + 26 * k, 5 * k, 8 * k, 1), { fill: WOOD3, w: 2 * k });
  line(ctx, [[hx + 21 * k, hy], [hx + 21 * k, hy + 16 * k]], 3 * k, LINE, 1, 1); rect(ctx, hx + 14 * k, hy + 16 * k, 14 * k, 17 * k, { fill: '#cfc6b4', w: 2 * k }, k);
  // 冰箱
  shape(ctx, [[x1 - fw, fy + 6 * k, 1], [x1 - fw, fy - 122 * k], [x1 - fw + 10 * k, fy - 132 * k], [x1 - 10 * k, fy - 132 * k], [x1, fy - 122 * k], [x1, fy + 6 * k, 1]], { fill: '#efe7cf', w: 3.2 * k, in: c => { c.fillStyle = 'rgba(160,120,90,.2)'; c.fillRect(x1 - 12 * k, fy - 140 * k, 14 * k, 160 * k); } });
  line(ctx, [[x1 - fw, fy - 84 * k], [x1, fy - 84 * k]], 2.8 * k, LINE, 1, 1); for (const y of [-98, -66]) line(ctx, [[x1 - fw + 9 * k, fy + y * k], [x1 - fw + 9 * k, fy + (y + 14) * k]], 4 * k, LINE, 0.9, 0.9);
  rect(ctx, x1 - fw * 0.52, fy - 70 * k, 18 * k, 20 * k, { fill: '#f3bd8a', w: 1.8 * k }, k); dot(ctx, x1 - fw * 0.52 + 9 * k, fy - 70 * k, 2.4 * k, '#c9705a'); line(ctx, [[x1 - fw * 0.5, fy - 60 * k], [x1 - fw * 0.5 + 10 * k, fy - 61 * k]], 1.6 * k);
  if (wide > 620) { const qx = x0 + cw * 0.5; rect(ctx, qx - 34 * k, fy - 152 * k, 68 * k, 6 * k, { fill: WOOD3, w: 2.4 * k }, k); for (let a = 0; a < 3; a++) { rect(ctx, qx - 28 * k + a * 20 * k, fy - 172 * k, 15 * k, 20 * k, { fill: ['#d9a456', '#c9705a', '#8fa27f'][a], w: 2.2 * k }, k); rect(ctx, qx - 29 * k + a * 20 * k, fy - 176 * k, 17 * k, 5 * k, { fill: CREAM, w: 1.8 * k }, k); } }
}

function bedroom(ctx, w, h, L, C) {
  const { k, fy, mx } = L, wide = w / k;
  const [wx, wy] = winPos(w, L); curtainWindow(ctx, wx, wy, k, '#5f6699', '#e6c4d2', true);
  // 床（右後）：床頭板同一批木頭
  const bw = 142 * k, bx = Math.min(w - mx - bw - 6 * k, w * 0.71 - bw / 2 + 10 * k), by = fy + 8 * k;
  shape(ctx, [[bx, by, 1], [bx - 2 * k, by - 92 * k], [bx + bw * 0.2, by - 108 * k], [bx + bw * 0.5, by - 112 * k], [bx + bw * 0.8, by - 108 * k], [bx + bw + 2 * k, by - 92 * k], [bx + bw, by, 1]], { fill: WOOD, w: 3.2 * k });
  for (let a = 1; a < 5; a++) line(ctx, [[bx + bw * a / 5, by - 98 * k], [bx + bw * a / 5, by - 40 * k]], 2 * k, WOOD2, 0.8, 0.8);
  shape(ctx, [[bx + 5 * k, by - 4 * k, 1], [bx + 4 * k, by - 50 * k], [bx + 20 * k, by - 62 * k], [bx + bw * 0.5, by - 65 * k], [bx + bw - 20 * k, by - 62 * k], [bx + bw - 4 * k, by - 50 * k], [bx + bw - 5 * k, by - 4 * k, 1]], { fill: '#efe5ee', w: 3 * k, in: c => { blob(c, [[bx - 10, by - 34 * k], [bx + bw * 0.3, by - 40 * k], [bx + bw * 0.7, by - 34 * k], [bx + bw + 10, by - 41 * k], [bx + bw + 10, by + 10], [bx - 10, by + 10]], '#a79cc9'); for (let a = 0; a < 9; a++) dot(c, bx + (10 + a * 16) * k, by - (12 + (a % 2) * 12) * k, 2.8 * k, '#c9c0e0'); } });
  for (const s of [0.04, 0.96]) limb(ctx, [[bx + bw * s, by - 6 * k], [bx + bw * s, by + 4 * k]], [5 * k, 4 * k], { fill: WOOD2, w: 2.6 * k });
  // 床頭櫃＋燈
  const nx = bx - 50 * k; cabinet(ctx, nx, by - 2 * k, 38 * k, 36 * k, k, 1); lampShade(ctx, nx + 19 * k, by - 52 * k, k, 24, '#f6d38a');
  frame(ctx, bx + bw * 0.5, fy - 146 * k, 62, 40, k, c => { c.fillStyle = '#e9d6c8'; c.fillRect(-40, -40, 80, 80); c.translate(-13, 2); c.scale(0.62, 0.62); pupPortrait(c, '#d9a05c', '#a06a3a'); c.translate(42, 0); pupPortrait(c, '#8f7b76', '#6b5a57'); }, -0.02);
  // 左邊矮櫃／衣櫃
  const cw = (wide > 520 ? 84 : 58) * k, cx = mx + 12 * k; if (cx + cw < wx - 40 * k || wide > 430) { cabinet(ctx, cx, fy + 6 * k, cw, (wide > 620 ? 112 : 54) * k, k, wide > 520 ? 2 : 1); if (wide <= 620) books(ctx, cx + 8 * k, fy - 62 * k, k, 4, 3); }
}
