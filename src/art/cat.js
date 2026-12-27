// 貓「處長」：灰胖、條碼頭、紅領帶。家裡真正的主管。
import { INK, TAU, blob, clamp, curve, dot, inkOpen, lerp, limb, line, oval, pen, shape, withPen } from './pen.js';
import { groundShadow } from './dog-side.js';
const C = { fur: '#a4a3ad', shade: '#84838f', deep: '#5d5b68', belly: '#d9d7dc', white: '#f6f3ee', ear: '#e3aeb0', eye: '#d8c23a', tie: '#b3322c', nose: '#c4757c' };

function stripes(c, L) { for (const p of L) line(c, p, 7, C.deep, 0.9, 0.15); }
function tie(ctx, x, y, k, sway = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.rotate(sway);
  shape(ctx, [[-5, 5, 1], [5, 5, 1], [9, 26], [1, 36, 1], [-8, 27]], { fill: C.tie, w: 3.4, in: c => { for (let i = 0; i < 3; i++) line(c, [[-12, 12 + i * 9], [12, 18 + i * 9]], 3, '#e2a24a', 1, 1); } });
  shape(ctx, [[-7, -4, 1], [7, -4, 1], [5, 6, 1], [-5, 6, 1]], { fill: '#8f2521', w: 3.2, n: 3 });
  ctx.restore();
}
// 頭：正面，圓餅臉、半閉眼、條碼頭
function catHead(ctx, t, o = {}) {
  const W = 4.8, tw = Math.sin(t * 1.3) > 0.93 ? 0.14 : 0;
  for (const s of [-1, 1]) { ctx.save(); ctx.translate(s * 34, -30); ctx.scale(s, 1); ctx.rotate(0.12 + (s > 0 ? tw : 0)); shape(ctx, [[-18, 8], [-8, -14], [6, -30, 1], [15, -8], [18, 14]], { fill: C.fur, w: W, in: c => blob(c, [[-6, 4], [4, -18], [10, 6]], C.ear) }); ctx.restore(); }
  shape(ctx, [[0, -38], [30, -35], [52, -14], [58, 12], [44, 34], [16, 42], [-16, 42], [-45, 34], [-59, 12], [-52, -14], [-30, -35]], { fill: C.fur, w: W + 0.4, in: c => {
    blob(c, [[64, -10], [48, 18], [20, 34], [-20, 40], [0, 60], [70, 50]], C.shade);
    blob(c, [[0, 2], [15, 8], [30, 24], [18, 46], [-18, 46], [-31, 24], [-15, 8]], C.white);
    for (const s of [-1, 1]) stripes(c, [[[s * 66, 2], [s * 50, 3], [s * 42, 6]], [[s * 66, 16], [s * 50, 15], [s * 43, 17]]]);
  } });
  // 條碼頭：三撮從左旁分到右
  for (const [x, l] of [[-19, 0], [-3, 1], [13, 2]]) line(ctx, [[x - 9, -35 + l * 1.4], [x - 2, -45 + l], [x + 9, -43 + l * 1.2], [x + 17, -30 + l]], 4.6, C.deep, 0.9, 0.2);
  // 眼：永遠半閉
  const bl = t % 4.7 > 4.58, lx = o.lookx || 0;
  for (const s of [-1, 1]) {
    const x = s * 24, y = -3, rx = 15, ry = 13;
    if (bl) { line(ctx, [[x - rx - 1, y], [x - rx * 0.4, y + 5.4], [x + rx * 0.4, y + 5.4], [x + rx + 1, y]], 5.2, INK, 0.6, 0.6); for (const q of [0.45, 0.85]) line(ctx, [[x + s * rx * q, y + 5.6 - q * 3], [x + s * (rx * q + 3.4), y + 10.6 - q * 3]], 2.8, INK, 0.9, 0.3); line(ctx, [[x - 9, y + ry + 3], [x, y + ry + 5], [x + 9, y + ry + 3]], 2.4, C.deep); continue; }
    shape(ctx, oval(x, y, rx, ry, s + 4, 0.02, 12), { fill: C.eye, w: 4 });
    dot(ctx, x + lx * 7, y + 5, 3.6, '#1c1316', 7); dot(ctx, x + lx * 7 - 1.4, y + 2.4, 1.4, '#fff');
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, Math.PI - 0.06, TAU + 0.06); ctx.closePath(); ctx.fillStyle = C.shade; ctx.fill();
    line(ctx, [[x - rx, y - 4], [x, y - ry - 1], [x + rx, y - 4]], 3.6, INK, 0.8, 0.8);
    line(ctx, [[x - rx - 2, y - (s > 0 ? 1 : -1)], [x, y + 0.6], [x + rx + 2, y + (s > 0 ? 1 : -1)]], 5, INK, 0.8, 0.8);
    line(ctx, [[x - 9, y + ry + 3], [x, y + ry + 5], [x + 9, y + ry + 3]], 2.4, C.deep); // 眼袋
  }
  shape(ctx, [[-6, 11], [6, 11], [0, 18]], { fill: C.nose, w: 3 });
  line(ctx, [[0, 18], [0, 23]], 3.4);
  line(ctx, [[-17, 30], [-9, 25], [0, 24], [9, 25], [17, 30]], 4.6); // 嘴角往下
  for (const s of [-1, 1]) for (const k of [0, 1]) line(ctx, [[s * 34, 20 + k * 7], [s * 52, 18 + k * 9], [s * 72, 19 + k * 13]], 2.6, INK, 0.9, 0.1);
}

export function drawCatFace(ctx, cx, cy, size, o = {}) {
  const t = o.t || 0, k = clamp(Math.pow(120 / Math.max(20, size), 0.3), 0.92, 1.55);
  ctx.save(); ctx.translate(cx, cy); ctx.scale(size / 200, size / 200);
  withPen({ k }, () => {
    const g = Math.sin(t * 1.2) * 0.3;
    limb(ctx, [[62, 92], [84, 78], [86, 52], [76 + g * 12, 34], [84 + g * 22, 18]], [11, 10, 9.5, 8.5, 6.5], { fill: C.fur, w: 4.6, in: c => { for (const y of [70, 52, 34]) line(c, [[60, y], [110, y - 4]], 7, C.deep, 1, 1); } });
    shape(ctx, [[-34, 22], [-60, 50], [-76, 80], [-66, 97], [0, 99], [66, 97], [76, 80], [61, 50], [34, 22]], { fill: C.fur, w: 5, in: c => { blob(c, [[30, 30], [72, 70], [84, 104], [20, 104], [44, 76]], C.shade); blob(c, [[0, 26], [28, 40], [36, 74], [22, 104], [-22, 104], [-36, 74], [-28, 40]], C.belly); stripes(c, [[[-80, 62], [-60, 60], [-48, 64]], [[-84, 78], [-64, 76], [-52, 80]], [[82, 62], [62, 60], [50, 64]], [[84, 78], [66, 76], [54, 80]]]); } });
    for (const s of [-1, 1]) { shape(ctx, oval(s * 19, 91, 17, 9.5, s, 0.04), { fill: C.white, w: 4.4 }); line(ctx, [[s * 14, 90], [s * 13, 97]], 2.6); line(ctx, [[s * 24, 90], [s * 25, 97]], 2.6); }
    tie(ctx, 0, 40, 1.08);
    ctx.save(); ctx.translate(0, -16 + Math.sin(t * 1.8) * 0.8); catHead(ctx, t, { lookx: Math.sin(t * 0.5) * 0.6 }); ctx.restore();
  });
  ctx.restore();
}

export function drawCat(ctx, px, py, scale, o = {}) {
  const t = o.t || 0, act = o.act || 'sit', dir = o.dir === -1 ? -1 : 1;
  scale *= 0.86; // 胖，但沒有比中型犬高
  ctx.save(); ctx.translate(px, py); ctx.scale(scale * dir, scale);
  withPen({ k: pen.k * clamp(Math.pow(1 / Math.max(0.2, scale), 0.35), 0.85, 1.5) }, () => {
    const W = 4.2;
    groundShadow(ctx, 0, 0, 42, 8);
    if (act === 'walk') {
      const ph = t * 7, by = -Math.abs(Math.sin(ph)) * 2;
      limb(ctx, [[-34, -30 + by], [-52, -36], [-56, -56], [-46 + Math.sin(t * 2) * 5, -74]], [6, 6, 5.6, 4.4], { fill: C.fur, w: W, in: c => { for (const y of [-40, -52, -64]) line(c, [[-70, y], [-36, y]], 5, C.deep, 1, 1); } });
      const leg = (x, off, far) => { const fx = x + Math.sin(ph + off) * 8, fy = -Math.max(0, Math.cos(ph + off)) * 5; limb(ctx, [[x, -22], [(x + fx) / 2, -10], [fx, fy - 5]], [9, 7, 6], { fill: far ? C.shade : C.fur, w: W, open: true }); shape(ctx, oval(fx + 2, fy - 4, 8.5, 5, 3), { fill: far ? '#d8d2cc' : C.white, w: W * 0.9 }); };
      leg(26, Math.PI, true); leg(-18, Math.PI * 1.9, true);
      const j = Math.sin(ph * 2) * 1.6; // 肚子晃
      shape(ctx, [[-42, -30 + by], [-36, -52 + by], [-10, -58 + by], [20, -56 + by], [38, -44 + by], [38, -24 + by], [22, -11 + by + j], [-6, -6 + by + j], [-32, -12 + by]], { fill: C.fur, w: W, in: c => { blob(c, [[-50, -18], [0, -20 + j], [44, -26], [40, 6], [-40, 6]], C.belly); stripes(c, [[[-24, -64], [-22, -46], [-26, -38]], [[-8, -64], [-6, -46], [-9, -36]], [[8, -64], [9, -48], [6, -38]]]); } });
      leg(-24, Math.PI * 0.9, false); leg(20, 0, false);
      ctx.save(); ctx.translate(39, -54 + by); ctx.scale(0.5, 0.5); ctx.rotate(Math.sin(ph) * 0.04); tie(ctx, -8, 34, 1, 0.3 + Math.sin(ph) * 0.2); catHead(ctx, t, { lookx: 0.7 }); ctx.restore();
      return;
    }
    // 坐姿（梨形），揮掌時伸手把東西推出去
    const sw = act === 'swipe' ? (t * 0.9) % 1 : 0, push = act === 'swipe' ? (sw < 0.55 ? sw / 0.55 * 0.35 : sw < 0.7 ? lerp(0.35, 1, (sw - 0.55) / 0.15) : lerp(1, 0, (sw - 0.7) / 0.3)) : 0;
    const g = Math.sin(t * 1.3);
    limb(ctx, [[-28, -8], [-46, -7], [-56, -16], [-52 + g * 5, -30]], [6, 6, 5.4, 4], { fill: C.fur, w: W, in: c => { line(c, [[-46, -20], [-46, 4]], 5, C.deep, 1, 1); line(c, [[-64, -20], [-40, -18]], 5, C.deep, 1, 1); } });
    shape(ctx, [[-14, -64], [-30, -40], [-40, -14], [-34, 0], [32, 0], [38, -14], [28, -42], [16, -64]], { fill: C.fur, w: W, in: c => { blob(c, [[8, -60], [26, -40], [28, -12], [16, 4], [-10, 4], [-8, -36]], C.belly); stripes(c, [[[-46, -34], [-28, -33], [-18, -36]], [[-48, -20], [-32, -19], [-20, -23]]]); } });
    for (const x of [-10, 14]) { if (x > 0 && act === 'swipe') continue; shape(ctx, oval(x + 2, -4, 10, 5.4, x, 0.04), { fill: C.white, w: W * 0.9 }); }
    ctx.save(); ctx.translate(4, -72 + g * 0.4); ctx.scale(0.5, 0.5);
    tie(ctx, 4, 38, 1); ctx.rotate(act === 'swipe' ? -0.05 : 0); catHead(ctx, t, { lookx: act === 'swipe' ? -0.5 : 0.35 }); ctx.restore();
    if (act === 'swipe') {
      const x = 34 + push * 26, y = -34 + push * 4;
      limb(ctx, [[14, -44], [26, -42 + push * 3], [x, y]], [8, 7, 6.4], { fill: C.fur, w: W, open: true, in: c => line(c, [[24, -60], [25, -20]], 5, C.deep, 1, 1) });
      shape(ctx, oval(x + 3, y, 8.5, 7.4, 2, 0.05), { fill: C.white, w: W * 0.95 }); line(ctx, [[x + 6, y - 3], [x + 11, y - 2]], 2); line(ctx, [[x + 6, y + 1.6], [x + 11, y + 2]], 2);
      if (push > 0.6) for (const a of [-0.5, 0, 0.5]) line(ctx, [[x + 17 + Math.cos(a) * 2, y + Math.sin(a) * 13], [x + 26 + Math.cos(a) * 3, y + Math.sin(a) * 19]], 3.4);
    }
  });
  ctx.restore();
}
