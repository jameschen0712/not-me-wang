// 主人喊話：「不准咬！」。只看得到一張噴口水的大嘴、鬍渣和領帶。
import { INK, TAU, blob, cached, clamp, deviceScale, dot, hash, line, oval, pen, shape, withPen } from './pen.js';
import { drawGlyph } from './glyph.js';

const SK = '#f3c79f', SS = '#dda479', SUIT = '#2f5f9e', SUIT2 = '#234a80', RED = '#e23b3b';
const pop = k => { k = clamp(k); return k <= 0 ? 0 : 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2); }; // 衝過頭再彈回來

function burst(ctx, rx, ry, n, amp, seed, t, fill, w) {
  const p = [];
  for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU + seed, out = i % 2 === 0, q = out ? 1 + (hash(i + seed) - 0.3) * amp + Math.sin(t * 23 + i * 2) * 0.012 : 1 - amp * 0.62; p.push([Math.cos(a) * rx * q, Math.sin(a) * ry * q, 1]); }
  shape(ctx, p, { fill, w, n: 2 });
}
function glyph(ctx, ch, x, y, s, rot, k, t, i) {
  const z = 1 + (1 - clamp(k)) * 0.8; if (k <= 0) return;
  ctx.save(); ctx.translate(x + Math.sin(t * 47 + i) * 1.4, y + Math.cos(t * 41 + i * 2) * 1.4); ctx.rotate(rot); ctx.scale(z, z);
  // 墨色外框＋橘色厚度＋白字，整顆快取（每字要疊三十幾次，不能每格重畫）
  const q = Math.min(4, Math.ceil(deviceScale(ctx) / z * 5) / 5), R = s * 0.5 + 34;
  const c = cached(`shout${ch}|${s}|${q}`, R * 2 * q, R * 2 * q, g => {
    g.scale(q, q); g.translate(R, R);
    for (const dy of [7, 0]) for (let a = 0; a < 16; a++) drawGlyph(g, ch, Math.cos(a / 16 * TAU) * 8, Math.sin(a / 16 * TAU) * 8 + dy, s, INK);
    drawGlyph(g, ch, 0, 7, s, '#ffb51f'); drawGlyph(g, ch, 0, 3, s, '#ffb51f'); drawGlyph(g, ch, 0, 0, s, '#fffef6');
  });
  ctx.drawImage(c, -R, -R, c.width / q, c.height / q);
  ctx.restore();
}

// (cx,cy) 中心、w 寬、總高約 w*1.3。k 0..1 出現進度（建議 0.35 秒走完），之後 k 固定 1、t 繼續走就會一直抖和噴口水
export function drawShout(ctx, cx, cy, w, o = {}) {
  const t = o.t || 0, k = clamp(o.k ?? 1);
  if (k <= 0) return;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(w / 400, w / 400);
  withPen({ k: pen.k * clamp(Math.pow(360 / Math.max(80, w), 0.3), 0.85, 1.5), lod: 1 }, () => {
    const up = pop(k * 1.7), yell = clamp(k * 2) * (0.88 + 0.12 * Math.sin(t * 19)), sh = Math.sin(t * 53) * 1.6 * k;
    // 臉的下半部：從爆炸框後面探出來
    ctx.save(); ctx.translate(sh, (1 - up) * 230);
    shape(ctx, [[-196, 262, 1], [-176, 222], [-110, 196], [-52, 184], [52, 184], [112, 197], [178, 224], [196, 262, 1]], { fill: SUIT, w: 6, in: c => { blob(c, [[60, 180], [210, 210], [210, 270], [40, 270]], SUIT2); } });
    shape(ctx, [[-60, 178, 1], [60, 178, 1], [44, 262, 1], [-44, 262, 1]], { fill: '#fffdf6', w: 5 });
    shape(ctx, [[-52, 172, 1], [52, 172, 1], [40, 206], [0, 218], [-40, 206]], { fill: SS, w: 0 });
    for (const s of [-1, 1]) shape(ctx, [[s * 62, 172, 1], [s * 4, 216, 1], [s * 34, 240, 1], [s * 78, 196, 1]], { fill: '#fffdf6', w: 5 });
    const sw = Math.sin(t * 9) * 0.12; ctx.save(); ctx.translate(0, 214); ctx.rotate(sw); shape(ctx, [[-10, 12, 1], [10, 12, 1], [21, 50, 1], [-21, 50, 1]], { fill: '#b3322c', w: 5, in: c => { for (let i = 0; i < 3; i++) line(c, [[-30, 18 + i * 14], [30, 28 + i * 14]], 5, '#e2a24a', 1, 1); } }); shape(ctx, [[-14, -4, 1], [14, -4, 1], [10, 14, 1], [-10, 14, 1]], { fill: '#8f2521', w: 4.6, n: 3 }); ctx.restore();
    // 下巴隨嘴巴撐開
    const jy = 30 * yell;
    shape(ctx, [[-108, 40], [-112, 96], [-96, 140 + jy * 0.6], [-52, 172 + jy], [0, 182 + jy], [52, 172 + jy], [97, 140 + jy * 0.6], [112, 96], [108, 40], [0, 20]], { fill: SK, w: 6, in: c => { blob(c, [[70, 30], [120, 60], [112, 150], [40, 210], [-60, 200], [20, 176], [78, 128]], SS); for (let i = 0; i < 34; i++) { const a = 0.35 + hash(i) * 2.45, r = 0.8 + hash(i + 40) * 0.16; dot(c, Math.cos(a) * 104 * r, 88 + Math.sin(a) * (88 + jy) * r, 2, '#9c6a48'); } } });
    const mw = 74, top = 78, H = 48 + 46 * yell;
    shape(ctx, [[-mw * 1.02, top + H * 0.62], [-mw * 0.8, top + 16], [-mw * 0.4, top - 2], [0, top + 2], [mw * 0.4, top - 2], [mw * 0.8, top + 16], [mw * 1.02, top + H * 0.62], [mw * 0.9, top + H * 0.94], [mw * 0.4, top + H * 0.92], [0, top + H * 0.96], [-mw * 0.4, top + H * 0.92], [-mw * 0.9, top + H * 0.94]], { fill: '#6e1f2c', w: 6.6, in: c => {
      blob(c, oval(0, top + H * 0.42, 44, H * 0.34), '#43101a');
      const q = Math.sin(t * 46) * 3; shape(c, [[-5, top - 4], [5, top - 4], [7 + q, top + H * 0.34], [q, top + H * 0.42], [-7 + q, top + H * 0.34]], { fill: '#e2707a', w: 4 });
      shape(c, [[-54, top + H * 1.2], [-46, top + H * 0.78], [-14, top + H * 0.66 + q * 0.6], [0, top + H * 0.74], [14, top + H * 0.66 - q * 0.6], [46, top + H * 0.78], [54, top + H * 1.2]], { fill: '#f08a8c', w: 4.4 });
      shape(c, [[-74, top + 30, 1], [-50, top - 6, 1], [50, top - 6, 1], [74, top + 30, 1], [56, top + 38], [28, top + 24], [0, top + 22], [-28, top + 24], [-56, top + 38]], { fill: '#fffdf4', w: 4.4 }); for (const x of [-46, -23, 0, 23, 46]) line(c, [[x * 0.92, top - 4], [x, top + 22 + Math.abs(x) * 0.22]], 3, INK, 0.9, 0.9);
      shape(c, [[-64, top + H + 10, 1], [64, top + H + 10, 1], [58, top + H * 0.94 - 12], [0, top + H * 0.94 - 15], [-58, top + H * 0.94 - 12]], { fill: '#fffdf4', w: 4 }); for (const x of [-38, -19, 0, 19, 38]) line(c, [[x, top + H * 0.94 - 13], [x, top + H + 6]], 2.8);
    } });
    for (const s of [-1, 1]) { line(ctx, [[s * 66, 66], [s * 90, 96], [s * 94, 132 + jy * 0.4]], 5.4); line(ctx, [[s * 20, 160 + jy * 0.9], [s * 8, 156 + jy * 0.9]], 4); }
    ctx.restore();
    // 爆炸框（蓋住鼻子以上：主人永遠不露臉）
    ctx.save(); ctx.translate(-sh * 0.8, -92); ctx.scale(up, up); ctx.rotate(-0.03 + Math.sin(t * 31) * 0.006);
    burst(ctx, 194, 168, 17, 0.3, 0.2, t, INK, 5); burst(ctx, 184, 158, 17, 0.3, 0.2, t, RED, 5.4); burst(ctx, 158, 136, 15, 0.24, 1.1, t + 3, '#ffcf24', 5);
    ctx.restore();
    const g = i => clamp((k - 0.22 - i * 0.14) / 0.24);
    glyph(ctx, '不', -84, -158, 142, -0.1, g(0), t, 0); glyph(ctx, '准', 78, -168, 138, 0.06, g(1), t, 1); glyph(ctx, '咬', -58, -18, 162, -0.05, g(2), t, 2); glyph(ctx, '！', 92, -8, 144, 0.14, g(3), t, 3);
    // 口水
    if (k > 0.5) for (let i = 0; i < 15; i++) { const p = (t * (1.1 + hash(i) * 0.7) + hash(i + 9)) % 1, a = -0.5 + hash(i + 3) * (Math.PI + 1), d = 60 + p * 165, r = (5 + hash(i + 5) * 7) * (1 - p * 0.55), x = Math.cos(a) * d, y = 118 + Math.sin(a) * d * 0.62 + p * p * 40; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(Math.sin(a) * 0.62 + p * 0.5, Math.cos(a)) - Math.PI / 2 + Math.PI); shape(ctx, [[0, -r * 1.9, 1], [r * 0.85, 0], [r * 0.5, r * 0.9], [-r * 0.5, r * 0.9], [-r * 0.85, 0]], { fill: '#c9ecf8', w: 3.6 }); ctx.restore(); }
  });
  ctx.restore();
}
