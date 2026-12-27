// 主人：永遠不露臉。只看得到西裝袖子的手、和站在門口打拍子的藍白拖。
import { INK, blob, clamp, dot, lerp, limb, line, oval, pen, shape, withPen } from './pen.js';
const SK = '#f3c79f', SS = '#dda479', NAIL = '#ffe6d3', SUIT = '#2f5f9e', SUIT2 = '#234a80', CUFF = '#fffdf6';
const kOf = size => clamp(Math.pow(120 / Math.max(20, size), 0.3), 0.92, 1.55);

// 沿 +x 方向伸進來的袖子：從 -reach 到 x1，袖口在 x1
function sleeve(ctx, x1, y, r, reach, watch) {
  shape(ctx, [[x1 - 14, y - r * 0.78, 1], [x1 + 8, y - r * 0.74, 1], [x1 + 9, y + r * 0.76, 1], [x1 - 14, y + r * 0.8, 1]], { fill: CUFF, w: 4.4, n: 3 });
  shape(ctx, [[-reach, y - r * 1.25, 1], [(x1 - reach) / 2, y - r * 1.12], [x1 - 8, y - r, 1], [x1 - 6, y + r * 1.02, 1], [(x1 - reach) / 2, y + r * 1.16], [-reach, y + r * 1.3, 1]], { fill: SUIT, w: 5, in: c => { blob(c, [[-reach, y + r * 0.4], [x1, y + r * 0.35], [x1, y + r * 1.4], [-reach, y + r * 1.6]], SUIT2); } });
  line(ctx, [[x1 - 46, y - r * 0.9], [x1 - 38, y - r * 0.2], [x1 - 44, y + r * 0.3]], 3.2);
  for (const q of [-0.45, 0]) { dot(ctx, x1 - 18, y + r * (0.5 + q * 0.6), 4, INK); dot(ctx, x1 - 18.6, y + r * (0.5 + q * 0.6) - 0.6, 2.5, '#e9b45c'); }
  void watch;
}
const finger = (ctx, pts, r, w = 4.4) => limb(ctx, pts, [r * 1.08, r, r * 0.92], { fill: SK, w, open: true });
function nail(ctx, x, y, r, a) { shape(ctx, oval(x, y, r, r * 0.74, 2, 0.03, 8, a), { fill: NAIL, w: 2.4 }); }

// 手。(cx,cy)＝hold 的捏點／point 的指尖／stop 的掌心／drumming 的桌面中心
// angle：point 指的方向（弧度，預設朝下）；from：drumming 從 'right'|'left' 伸進來；reach：袖子長度（單位，200＝一個 size）
export function drawOwnerHand(ctx, cx, cy, size, o = {}) {
  const t = o.t || 0, pose = o.pose || 'point', reach = o.reach || 420;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(size / 200, size / 200);
  withPen({ k: pen.k * kOf(size), lod: 1 }, () => {
    if (pose === 'hold') {
      ctx.rotate(Math.sin(t * 2.1) * 0.03);
      ctx.save(); ctx.rotate(Math.PI / 2 + 0.06); sleeve(ctx, -92, -14, 30, reach); ctx.restore();
      finger(ctx, [[30, -62], [30, -30], [6, -5]], 10); // 拇指在後
      shape(ctx, [[-12, -92], [32, -92], [44, -66], [42, -38], [28, -24], [4, -28], [-16, -44], [-20, -72]], { fill: SK, w: 5, in: c => blob(c, [[20, -100], [50, -90], [50, -20], [16, -20], [30, -56]], SS) });
      for (const [x, y] of [[36, -34], [38, -46], [38, -58]]) limb(ctx, [[x - 26, y + 1], [x - 8, y + 5], [x + 3, y]], [7, 7.4, 7], { fill: SK, w: 3.8, open: true });
      finger(ctx, [[-12, -70], [-26, -36], [-5, -4]], 10.4); nail(ctx, -7, -9, 5, 0.7);
      line(ctx, [[-22, -42], [-17, -39]], 2.6);
    } else if (pose === 'knock') { // 敲門的拳頭：從右下伸進來，(cx,cy) 是指節敲到的點。k 0..1＝離門多近（1 是敲到）
      const k = clamp(o.k ?? 1); ctx.translate((1 - k) * 46, (1 - k) * 34); ctx.rotate(0.62 + (1 - k) * 0.12); ctx.scale(-1, 1);
      sleeve(ctx, -96, 4, 31, reach);
      shape(ctx, [[-98, -22], [-74, -32], [-40, -34], [-16, -24], [-8, 0], [-16, 26], [-44, 34], [-78, 32], [-98, 24]], { fill: SK, w: 5, in: c => blob(c, [[-104, 14], [-60, 18], [-6, 10], [-6, 44], [-104, 44]], SS) });
      for (const y of [-22, -7, 8, 22]) limb(ctx, [[-44, y], [-20, y - 2], [-8, y + 1]], [7.6, 8.8, 7.4], { fill: SK, w: 3.8, open: true });
      limb(ctx, [[-76, -20], [-54, -16], [-38, 2]], [11.4, 10.4, 9], { fill: SK, w: 4.4, open: true }); nail(ctx, -40, 0, 4.8, 0.9);
      if (k > 0.8) for (const a of [-0.9, -0.3, 0.3, 0.9]) line(ctx, [[8 + Math.cos(a) * 8, Math.sin(a) * 34], [8 + Math.cos(a) * 26, Math.sin(a) * 54]], 5.4);
    } else if (pose === 'stop') {
      ctx.rotate(Math.sin(t * 3) * 0.04);
      ctx.save(); ctx.translate(0, 0); ctx.rotate(-Math.PI / 2); sleeve(ctx, -84, 2, 32, reach); ctx.restore();
      for (const [x, y, x2, r] of [[-27, -40, -33, 9.6], [-9.5, -60, -11, 10.4], [9.5, -57, 11, 10.4], [27, -42, 33, 9.2]]) limb(ctx, [[x, 16], [(x + x2) / 2, (y + 16) / 2], [x2, y]], [r, r, r * 0.95], { fill: SK, w: 4.6, open: true, in: c => blob(c, [[x + r * 0.5, 20], [x2 + r * 0.55, y], [x2 + r * 2, y], [x + r * 2, 20]], SS) });
      limb(ctx, [[26, 52], [50, 34], [62, 8]], [13, 10.4, 9], { fill: SK, w: 4.6, open: true });
      shape(ctx, [[-37, 10], [0, 4], [36, 10], [40, 38], [30, 74], [0, 80], [-30, 74], [-40, 40]], { fill: SK, w: 0, in: c => { blob(c, [[36, 0], [44, 40], [30, 84], [-10, 84], [18, 60]], SS); } });
      if (!pen.halo) { line(ctx, [[-37, 12], [-40, 40], [-29, 76]], 5, INK, 0.7, 0.7); line(ctx, [[33, 62], [30, 76]], 5, INK, 0.4, 0.8); line(ctx, [[-26, 34], [0, 26], [28, 34]], 3, '#a86a4a'); line(ctx, [[-22, 50], [4, 44], [20, 62]], 3, '#a86a4a'); line(ctx, [[22, 38], [8, 54], [10, 72]], 3, '#a86a4a'); }
      for (const a of [-2.5, -2.05, -1.1, -0.65]) { const q = 88 + Math.sin(t * 9) * 2; line(ctx, [[Math.cos(a) * q, Math.sin(a) * q + 4], [Math.cos(a) * (q + 13), Math.sin(a) * (q + 13) + 4]], 5); }
    } else if (pose === 'drumming') {
      if (o.from === 'left') ctx.scale(-1, 1);
      if (!pen.halo) { ctx.beginPath(); ctx.ellipse(14, 3, 72, 7, 0, 0, 7); ctx.fillStyle = 'rgba(70,35,30,.2)'; ctx.fill(); }
      ctx.save(); ctx.translate(0, -34); ctx.rotate(Math.PI + 0.05); sleeve(ctx, -88, 0, 29, reach); ctx.restore();
      limb(ctx, [[62, -26], [38, -14], [14, -9]], [11, 9.6, 8.6], { fill: SS, w: 4.4 }); // 拇指
      const beat = (i) => { const p = (t * 1.5 + i * 0.13) % 1; return p < 0.52 ? Math.sin(p / 0.52 * Math.PI) : 0; };
      shape(ctx, [[86, -54], [92, -34], [84, -16], [50, -18], [18, -34], [6, -50], [26, -66], [60, -66]], { fill: SK, w: 5, in: c => blob(c, [[90, -30], [50, -32], [10, -44], [10, -10], [90, -10]], SS) });
      for (let i = 3; i >= 0; i--) { // 小指先敲、食指最後，標準的不耐煩
        const u = beat(3 - i), bx = 12 + i * 15, by = -48 - (1 - Math.abs(i - 1.4) * 0.5) * 5, tx = -30 + i * 19, ty = -8 - u * 24;
        limb(ctx, [[bx + 9, by + 7], [lerp(bx, tx, 0.62) - 4, by + 2 - u * 7], [tx, ty]], [10.4, 9.8, 8.4], { fill: SK, w: 4.4, open: true }); nail(ctx, tx - 3, ty + 0.5, 4.6, 1.1);
        if (u === 0 && (t * 1.5 + (3 - i) * 0.13) % 1 < 0.62) for (const s of [-1, 1]) line(ctx, [[tx + s * 11, 0], [tx + s * 17, -6]], 3.2);
      }
    } else {
      const a = o.angle ?? Math.PI / 2, jab = Math.sin(t * 11) * 2.4;
      ctx.rotate(a); if (Math.cos(a) < -0.01) ctx.scale(1, -1); ctx.translate(jab, 0);
      sleeve(ctx, -102, 6, 30, reach);
      shape(ctx, [[-100, -18], [-78, -27], [-52, -20], [-36, -4], [-38, 24], [-58, 34], [-84, 33], [-100, 24]], { fill: SK, w: 5, in: c => blob(c, [[-104, 16], [-70, 20], [-34, 8], [-34, 40], [-104, 40]], SS) });
      for (const [x, y, r] of [[-46, 28, 7.6], [-39, 17, 8.4], [-37, 5, 8.6]]) limb(ctx, [[x - 26, y + 1], [x - 6, y], [x + 1, y + 1]], [r * 0.9, r, r * 0.9], { fill: SK, w: 3.8, open: true });
      limb(ctx, [[-70, -10], [-40, -9], [-10, 0]], [11.4, 10.4, 9.2], { fill: SK, w: 4.6, open: true }); nail(ctx, -5, -3.4, 5.2, 0.2); line(ctx, [[-41, -17], [-39, -10]], 2.6);
      limb(ctx, [[-84, -14], [-62, -12], [-42, 4]], [11, 10, 8.4], { fill: SK, w: 4.4, open: true });
      for (const g of [-0.42, 0, 0.42]) line(ctx, [[14 + Math.abs(g) * -4, g * 34], [26 - Math.abs(g) * 6, g * 56]], 4.4);
    }
  });
  ctx.restore();
}

// 腳：西裝褲＋藍白拖。地面在 cy + size*0.4；tap 不給就自動打拍子，給 0..1 則自己控制腳尖抬多高；leg＝褲管往上畫多長
export function drawOwnerFeet(ctx, cx, cy, size, o = {}) {
  const t = o.t || 0, leg = o.leg || 180;
  ctx.save(); ctx.translate(cx, cy + size * 0.4); ctx.scale(size / 200, size / 200);
  withPen({ k: pen.k * kOf(size), lod: 1 }, () => {
    const p = (t * 1.9) % 1, up = o.tap != null && typeof o.tap === 'number' ? clamp(o.tap) : p < 0.6 ? Math.sin(p / 0.6 * Math.PI) : 0;
    const hit = o.tap == null && p >= 0.6 && p < 0.8;
    if (!pen.halo) { ctx.beginPath(); ctx.ellipse(6, 1, 104, 9, 0, 0, 7); ctx.fillStyle = 'rgba(70,35,30,.24)'; ctx.fill(); }
    foot(ctx, -58, 0, leg, 0, t); foot(ctx, 24, 5, leg, up, t);
    if (hit) for (const [a, b, c, d] of [[108, 2, 122, 6], [106, -10, 119, -16], [98, -20, 107, -30]]) line(ctx, [[a, b], [c, d]], 5);
  });
  ctx.restore();
}
function foot(ctx, x, y, leg, up, t) {
  ctx.save(); ctx.translate(x, y);
  // 腳跟是支點，腳尖抬起來再拍下去
  ctx.save(); ctx.translate(-14, 0); ctx.rotate(-up * 0.42); ctx.translate(14, 0);
  shape(ctx, [[-28, -10], [0, -9], [40, -10], [72, -12], [80, -5], [72, 1], [20, 1], [-24, 1], [-31, -4]], { fill: '#2f74d0', w: 4.6, in: c => blob(c, [[-40, -12], [90, -14], [90, -6], [-40, -5]], '#fffdf6') });
  const curlUp = up * 5 + Math.sin(t * 3 + x) * 0.6; // 腳趾也很不耐煩
  for (let i = 3; i >= 0; i--) limb(ctx, [[48 + i * 2, -20 - i * 2.4], [66 + i * 1.4, -17 - i * 2.6 - curlUp * 0.6]], [6.4, 5.8 - i * 0.3], { fill: i ? SS : SK, w: 3.6 });
  shape(ctx, [[-26, -11], [-30, -28], [-20, -52], [6, -56], [18, -36], [44, -30], [62, -22], [58, -10], [20, -9]], { fill: SK, w: 4.8, in: c => blob(c, [[-34, -14], [20, -18], [64, -14], [64, -4], [-34, -4]], SS) });
  limb(ctx, [[50, -18], [66, -17], [74, -17 - curlUp]], [8.6, 8.4, 7.6], { fill: SK, w: 4.2, open: true }); nail(ctx, 77, -20.5 - curlUp, 4.4, 0.5);
  // 藍白拖的帶子
  shape(ctx, [[14, -4, 1], [22, -28], [34, -40], [48, -38], [58, -24], [60, -5, 1], [44, -8], [28, -6]], { fill: '#2f74d0', w: 4.4, in: c => { blob(c, [[44, -44], [66, -30], [66, 0], [50, 0]], '#1f58a6'); line(c, [[16, -22], [38, -30], [62, -16]], 4.6, '#fffdf6', 1, 1); } });
  ctx.restore();
  // 褲管：蓋住腳踝，抬腳時跟著皺
  shape(ctx, [[-37, -leg, 1], [28, -leg, 1], [25, -100 - up * 2], [27, -46 - up * 5, 1], [0, -40 - up * 3], [-35, -44, 1], [-33, -100]], { fill: SUIT, w: 5, in: c => { blob(c, [[6, -leg], [40, -leg], [40, -30], [10, -36], [16, -100]], SUIT2); } });
  line(ctx, [[-30, -57], [-10, -52 - up * 2], [4, -55 - up * 3]], 3.2); line(ctx, [[-5, -leg + 6], [-4, -72]], 2.4, SUIT2);
  ctx.restore();
}
