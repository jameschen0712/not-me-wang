// 自己畫的胖字：每一筆都是一條粗胖的肢體，不靠系統字型，所以每台手機長得一樣。格子 100×100。
import { INK, blob, cached, clamp, cloud, deviceScale, dot, line, limbOutline, oval, shape, trace, withPen } from './pen.js';

const G = {
  不: { r: 9.4, s: [[[3, 33], [22, 18], [50, 12], [78, 17], [98, 32]], [[56, 20], [40, 44], [7, 65]], [[53, 40], [54, 68], [51, 95]], [[66, 46], [80, 54], [94, 68]]] },
  是: { r: 7.2, s: [[[26, 6], [25, 24], [27, 43]], [[26, 7], [50, 5], [77, 7]], [[77, 7], [78, 24], [76, 43]], [[27, 42], [50, 43], [76, 42]], [[5, 56], [48, 54], [96, 57]], [[52, 56], [51, 72], [52, 86]], [[54, 71], [68, 70], [84, 71]], [[30, 66], [25, 80], [8, 95]], [[22, 82], [44, 93], [95, 93]]] },
  我: { r: 7.6, s: [[[44, 7], [30, 14], [10, 17]], [[4, 37], [48, 34], [96, 36]], [[30, 15], [31, 50], [30, 88], [16, 89]], [[6, 70], [28, 64], [48, 54]], [[58, 6], [61, 46], [76, 78], [92, 91], [95, 76]], [[86, 50], [70, 71], [46, 90]], [[74, 11], [82, 15], [89, 23]]] },
  // 三點水跟右半同色同粗細、連在一起：飛濺的水滴形，外側尖、內側胖
  汪: { r: 8, s: [[[45, 12], [70, 10], [96, 13]], [[47, 45], [70, 43], [94, 45]], [[41, 91], [70, 90], [100, 92]], [[70, 12], [71, 28], [70, 44]], [[4, 1], [13, 5], [24, 15]], [[-3, 35], [7, 39], [19, 48]], [[0, 96], [11, 85], [26, 68]]], w: { 4: [0.62, 1.02, 1.32], 5: [0.62, 1.02, 1.32], 6: [1.3, 1.1, 0.72] } },
  准: { r: 6.6, s: [[[8, 16], [17, 24], [22, 34]], [[6, 82], [16, 72], [26, 52]], [[51, 4], [44, 22], [30, 41]], [[44, 28], [44, 60], [44, 95]], [[65, 4], [71, 11], [73, 20]], [[44, 27], [68, 26], [95, 27]], [[45, 47], [68, 46], [91, 47]], [[45, 66], [68, 65], [91, 66]], [[44, 88], [70, 87], [99, 88]], [[69, 27], [69, 58], [69, 87]]] },
  咬: { r: 6.8, s: [[[6, 28], [7, 50], [9, 74]], [[6, 28], [20, 27], [36, 28]], [[36, 28], [36, 50], [34, 72]], [[9, 71], [22, 71], [34, 70]], [[66, 3], [70, 10], [72, 19]], [[45, 26], [71, 24], [99, 26]], [[60, 36], [54, 46], [44, 54]], [[80, 35], [88, 43], [97, 53]], [[87, 52], [72, 77], [42, 97]], [[54, 54], [70, 76], [98, 95]]] },
  '！': { r: 10, s: [[[51, 6], [50, 34], [48, 62]], [[47, 90], [48, 90], [49, 90]]] },
  春: { r: 5.8, s: [[[18, 15], [50, 13], [82, 15]], [[24, 28], [50, 27], [76, 28]], [[8, 42], [50, 40], [92, 42]], [[50, 4], [45, 30], [30, 50], [8, 66]], [[56, 42], [72, 54], [92, 65]], [[33, 57], [32, 76], [33, 94]], [[33, 57], [50, 56], [69, 57]], [[69, 57], [70, 76], [69, 94]], [[34, 75], [68, 75]], [[34, 92], [68, 92]]] },
};
function strokes(ctx, ch, color, grow = 0) {
  const g = G[ch]; ctx.fillStyle = color;
  g.s.forEach((p, i) => { const r = g.r + grow, q = i % 2 ? 1.06 : 0.97; const v = (g.w && g.w[i]) || [1.08, 0.92, 1.05], f = limbOutline(p, v.map(k => r * k * q), true, 8); ctx.beginPath(); trace(ctx, f); ctx.fill(); ctx.beginPath(); ctx.ellipse(p[0][0], p[0][1], r * v[0] * 0.98, r * v[0] * 0.95, 0, 0, 7); ctx.fill(); });
}
export function drawGlyph(ctx, ch, x, y, s, color) { ctx.save(); ctx.translate(x - s / 2, y - s / 2); ctx.scale(s / 100, s / 100); strokes(ctx, ch, color); ctx.restore(); }

const Y = '#ffcf24', Y2 = '#f2a81d', RED = '#e23b3b', PAD = 26;
const tint = (src, color) => { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d'); g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); return c; };

// 一個字：先做剪影（可以被咬掉），再往外長一圈墨邊與紅色厚度，邊框就會沿著齒痕走
function paintChar(g, ch, q) {
  const m = document.createElement('canvas'); m.width = g.canvas.width; m.height = g.canvas.height;
  const c = m.getContext('2d'); c.scale(q, q); c.translate(PAD, PAD);
  if (ch === '汪') { c.fillStyle = '#6e1f2c'; c.beginPath(); trace(c, [48, 46, 92, 46, 95, 90, 45, 90]); c.fill(); }
  strokes(c, ch, Y);
  if (ch === '我') { c.globalCompositeOperation = 'destination-out'; for (const [x, y, r] of [[103, 34, 15], [88, 43, 7], [89.5, 30.5, 6.5]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } }
  g.setTransform(1, 0, 0, 1, 0, 0);
  const ring = (src, r, dx, dy) => { for (const k of [1, 0.55]) for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; g.drawImage(src, dx + Math.cos(a) * r * k * q, dy + Math.sin(a) * r * k * q); } };
  const ink = tint(m, INK), red = tint(m, RED);
  ring(ink, 9.2, 0, 8 * q); ring(red, 5, 0, 8 * q); ring(red, 5, 0, 5 * q); ring(ink, 6.6, 0, 0);
  // 黃底＋下緣橘色陰影＋排線
  const face = document.createElement('canvas'); face.width = m.width; face.height = m.height; const f = face.getContext('2d'); f.drawImage(m, 0, 0);
  const sh = tint(m, Y2); f.globalCompositeOperation = 'source-atop'; f.drawImage(sh, 0, 0); f.drawImage(m, -1.6 * q, -3 * q); f.globalCompositeOperation = 'source-over';
  g.drawImage(face, 0, 0);
  g.setTransform(q, 0, 0, q, 0, 0); g.translate(PAD, PAD);
}

function gags(ctx, ch, t) { // 每個字的笑點（即時畫，才會動）
  if (ch === '不') { // 第一橫本身就是八字眉，右邊掛一滴冤枉淚
    const p = Math.sin(t * 2) * 1.2; shape(ctx, [[91, 72 + p, 1], [99, 86 + p], [91, 96 + p], [83, 86 + p]], { fill: '#8fd8f5', w: 4 });
  } else if (ch === '是') { // 「日」是兩隻心虛的眼睛
    const lx = Math.sin(t * 0.9) > -0.3 ? 1 : -1, x = 5 * lx;
    for (const s of [-1, 1]) { shape(ctx, oval(51 + s * 12.6, 25, 11.6, 11.4, s + 2, 0.02, 12), { fill: '#fffef9', w: 4 }); dot(ctx, 51 + s * 12.6 + x, 25.6, 5.6, INK, 6.2); dot(ctx, 49.4 + s * 12.6 + x, 22.6, 1.8, '#fff'); }
  } else if (ch === '汪') { // 「王」張嘴：上排牙、舌頭
    const b = Math.max(0, Math.sin(t * 5)) * 2.4;
    shape(ctx, [[56, 83], [58, 70 - b], [65, 65 - b], [71, 69 - b], [78, 65 - b], [86, 71 - b], [87, 83]], { fill: '#f08a8c', w: 3.4 }); line(ctx, [[71, 71 - b], [71, 81]], 2.6, '#c9565f');
    for (const [x, l] of [[53, 12], [64, 8], [78, 8], [89, 12]]) shape(ctx, [[x - 5.4, 52, 1], [x, 53 + l, 1], [x + 5.4, 52, 1]], { fill: '#fffdf4', w: 3 });
  }
}
const POSE = [[-0.07, 1], [0.04, -3], [-0.05, 3], [0.07, -2]];
// 標題字。w＝整排寬度，高約 w*0.31；(cx,cy) 是中心
export function drawLogo(ctx, cx, cy, w, o = {}) {
  const t = o.t || 0, S = w / 474;
  ctx.save(); ctx.translate(cx, cy - 4 * S); ctx.scale(S, S);
  const small = clamp(Math.pow(420 / Math.max(60, w), 0.25), 0.9, 1.3);
  withPen({ k: small, lod: 1 }, () => [...'不是我汪'].forEach((ch, i) => {
    const [rot, dy] = POSE[i], bark = i === 3 ? Math.max(0, Math.sin(t * 5)) * 0.045 : 0, shy = i === 2 ? Math.sin(t * 26) * (Math.sin(t * 1.1) > 0.6 ? 1.2 : 0) : 0;
    ctx.save(); ctx.translate([-172, -62, 47, 170][i] + shy, dy); ctx.rotate(rot + (i === 3 ? bark * 0.6 : 0)); ctx.scale(1 + bark, 1 + bark); ctx.translate(-50, -50);
    const q = Math.min(8, Math.ceil(deviceScale(ctx) * 6) / 6), c = cached(`logo${ch}|${q}`, (100 + PAD * 2) * q, (100 + PAD * 2) * q, (g) => paintChar(g, ch, q));
    ctx.drawImage(c, -PAD, -PAD, c.width / q, c.height / q);
    gags(ctx, ch, t); ctx.restore();
  }));
  ctx.restore();
}
void blob; void cloud;
