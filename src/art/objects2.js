// 第二組受害物品：懶骨頭、木椅、垃圾桶、麵粉袋、皮鞋、布偶熊。規則同 objects.js：原點＝底部中央地面點。
import { INK, TAU, blob, clamp, cloud, dot, hash, lerp, limb, line, oval, pen, rng, shape } from './pen.js';

export const EXTRA = {
  box: { beanbag: [-150, -110, 300, 165], chair: [-125, -140, 250, 185], trash: [-150, -145, 300, 190], flour: [-140, -140, 280, 190], shoe: [-125, -95, 250, 140], bear: [-130, -125, 260, 180] },
  float: {
    beanbag(ctx, lv, t) { for (let i = 0; i < lv * 3; i++) { const p = (t * 0.8 + hash(i * 5 + 2)) % 1, x = (hash(i + 4) - 0.5) * 150, y = -Math.abs(Math.sin(p * Math.PI)) * (18 + hash(i) * 26) + 8; bead(ctx, x + p * 12, y, 2.6); } }, // 保麗龍粒一直彈
    trash(ctx, lv, t) {
      if (lv > 1) for (const x of [-34, 26]) { ctx.save(); ctx.globalAlpha *= 0.75; const q = t * 2 + x; line(ctx, [[x + Math.sin(q) * 4, -78], [x + Math.sin(q + 1.4) * 6, -92], [x + Math.sin(q + 2.8) * 6, -106], [x + Math.sin(q + 4.2) * 4, -120]], 4, '#86a04a', 0.3, 0.3); ctx.restore(); }
      for (let i = 0; i < lv; i++) { const a = t * (2.2 + i * 0.6) + i * 2.3, x = Math.cos(a) * (30 + i * 12), y = -78 + Math.sin(a * 1.7) * 16; dot(ctx, x, y, 2.4, INK, 2); ctx.globalAlpha *= 0.6; dot(ctx, x - 2, y - 2.4, 2, '#fff', 1.3); dot(ctx, x + 2, y - 2.4, 2, '#fff', 1.3); ctx.globalAlpha /= 0.6; }
    },
    flour(ctx, lv, t) { for (let i = 0; i < lv * 2; i++) { const p = (t * 0.22 + i / (lv * 2)) % 1, r = 9 + p * 15; ctx.save(); ctx.globalAlpha *= Math.sin(p * Math.PI) * 0.72; blob(ctx, oval((hash(i + 1) - 0.5) * 130 + Math.sin(t + i) * 5, (lv === 3 ? -44 : -20) - p * 60, r * 1.3, r, i, 0.12), '#fffdf8'); ctx.restore(); } },
    bear(ctx, lv, t) { for (let i = 0; i < lv; i++) { const p = (t * 0.17 + hash(i * 3 + 5)) % 1; ctx.save(); ctx.globalAlpha *= Math.sin(p * Math.PI); shape(ctx, cloud((hash(i + 8) - 0.5) * 130 + Math.sin(t * 1.4 + i) * 10, -100 + p * 96, 5.6, 4.8, 6, i, 0.24), { raw: true, fill: '#fffdf6', w: 2.2 }); ctx.restore(); } },
  },
};
function bead(ctx, x, y, r) { if (pen.halo) return; dot(ctx, x, y, r + 1.2, INK); dot(ctx, x, y, r, '#fffef9'); if (r > 2.7) dot(ctx, x + r * 0.25, y + r * 0.35, r * 0.5, '#e3dcd4'); }

export function drawExtra({ tuft, scrap, bites, spring, toothRow, pawPrint, pawMark, bone, shadow }) {
  // ───── 懶骨頭：洩氣 → 剩一張皮、保麗龍海 ─────
  function beads(ctx, n, seed, fx, r0 = 2.4) { if (pen.halo) return; const r = rng(seed), P = []; for (let i = 0; i < n; i++) P.push([...fx(r, i), r0 + r() * 1.6]); P.sort((a, b) => a[1] - b[1]).forEach(p => bead(ctx, ...p)); }
  function beanbag(ctx, lv) {
    const F = '#9cc23c', S = '#74982a', H = '#bcdc68';
    shadow(ctx, [68, 80, 96, 118][lv], 11, 0, 1);
    if (lv < 2) {
      if (lv) beads(ctx, 46, 3, r => [38 + r() * 62, -2 + r() * 24]);
      shape(ctx, [[-60, -6], [-68, -30], [-52, -58], [-26, -78], [-4, -88], [14, -86], [34, -70], [58, -50], [68, -26], [60, -5], [20, 1], [-30, 1]], { fill: F, w: 5, in: c => { blob(c, [[70, -50], [44, -24], [0, -12], [-60, -14], [-70, 6], [70, 6]], S); blob(c, [[-46, -48], [-26, -68], [-14, -68], [-34, -40]], H); } });
      line(ctx, [[-4, -84], [-22, -56], [-28, -22]], 3.6); line(ctx, [[8, -84], [26, -56], [34, -20]], 3.6); line(ctx, [[2, -84], [4, -60], [2, -40]], 3);
      shape(ctx, oval(4, -87, 9, 5, 2), { fill: '#fff6d8', w: 3.8 });
      line(ctx, [[-12, -8], [4, -12], [18, -8]], 3);
      if (lv) { shape(ctx, [[40, -30, 1], [50, -40, 1], [54, -30, 1], [66, -32, 1], [60, -20, 1], [66, -10, 1], [52, -12, 1], [44, -8, 1], [44, -20, 1]], { fill: '#fffdf6', w: 3.8 }); beads(ctx, 14, 6, r => [46 + r() * 16, -30 + r() * 20], 2.2); toothRow(ctx, -44, -22, 5); }
      return;
    }
    if (lv === 2) { // 洩了一半的氣，往一邊癱下去
      beads(ctx, 90, 5, r => { const a = r() * TAU, q = Math.sqrt(r()); return [22 + Math.cos(a) * q * 104, 8 + Math.sin(a) * q * 22]; });
      shape(ctx, [[-74, -4], [-80, -20], [-62, -40], [-40, -46], [-30, -58], [-14, -60], [-6, -46], [16, -40], [38, -30, 1], [30, -22, 1], [42, -14, 1], [34, -4], [-20, 2]], { fill: F, w: 5, in: c => { blob(c, [[60, -26], [0, -16], [-50, -14], [-80, 6], [60, 6]], S); blob(c, [[-62, -30], [-44, -38], [-36, -32], [-56, -22]], H); } });
      shape(ctx, oval(-24, -60, 8, 4.6, 2, 0.04, 10, -0.3), { fill: '#fff6d8', w: 3.6 }); line(ctx, [[-26, -54], [-40, -34], [-44, -14]], 3.4); line(ctx, [[-18, -54], [-8, -34], [-10, -12]], 3.4); line(ctx, [[8, -36], [14, -24], [12, -10]], 3);
      shape(ctx, [[28, -28, 1], [44, -26, 1], [58, -14, 1], [48, -10, 1], [54, 0, 1], [34, 0, 1], [38, -12, 1]], { fill: '#fffdf6', w: 3.6 }); beads(ctx, 40, 9, r => [32 + r() * 44, -22 + r() * 26]);
      scrap(ctx, 88, 12, 8, F, 2); scrap(ctx, -88, 14, 7, F, 5); return;
    }
    // 只剩一張皮，像被放掉的氣球；雪堆上還有一個狗躺過的凹洞
    shape(ctx, cloud(0, -10, 112, 34, 17, 4, 0.12), { raw: true, fill: '#fffef9', w: 4.2, in: c => { blob(c, [[-120, 4], [0, 14], [120, 0], [120, 40], [-120, 40]], '#e3dcd4'); } });
    beads(ctx, 260, 8, r => { const a = r() * TAU, q = Math.sqrt(r()); return [Math.cos(a) * q * 110, -8 + Math.sin(a) * q * 31]; });
    beads(ctx, 70, 11, r => [-138 + r() * 276, 14 + r() * 30]);
    shape(ctx, [[-50, -30, 1], [-30, -44], [-14, -40, 1], [-2, -54], [12, -56], [16, -42, 1], [34, -46, 1], [30, -32], [54, -30, 1], [40, -18], [48, -4, 1], [22, -10, 1], [8, 2, 1], [-4, -12, 1], [-26, -2, 1], [-28, -16, 1], [-54, -10, 1], [-42, -22]], { fill: F, w: 4.8, in: c => { blob(c, [[60, -26], [0, -20], [-60, -14], [-50, 6], [60, 6]], S); blob(c, [[-32, -36], [-16, -34], [-24, -26]], H); } });
    shape(ctx, oval(6, -55, 8, 4.6, 2, 0.04, 10, 0.3), { fill: '#fff6d8', w: 3.6 }); line(ctx, [[2, -48], [-10, -34], [-8, -20]], 3); line(ctx, [[14, -48], [22, -34], [18, -20]], 3);
    beads(ctx, 26, 13, r => [-52 + r() * 104, -26 + r() * 26]);
  }

  // ───── 木椅：漆成藍色，啃掉的地方露出原木色 ─────
  const RAW = '#ecc78f', RAW2 = '#cf9f62';
  function gnawed(ctx, x, y, w, up) { // 被啃尖的斷面，像鉛筆
    const s = up ? -1 : 1; shape(ctx, [[x - w, y, 1], [x - w * 0.6, y + s * 6, 1], [x - w * 0.2, y + s * 4, 1], [x + w * 0.1, y + s * 11, 1], [x + w * 0.5, y + s * 5, 1], [x + w, y, 1]], { fill: RAW, w: 3.4, n: 2 });
  }
  function shaving(ctx, x, y, r, a) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); shape(ctx, [[-r, 0, 1], [-r * 0.2, -r * 0.34, 1], [r, -r * 0.16, 1], [r * 0.3, r * 0.34, 1]], { fill: hash(x) > 0.3 ? RAW : '#4f86d8', w: 2.4, n: 2 }); ctx.restore(); }
  function dust(ctx, x, y, a, s) { shape(ctx, cloud(x, y, a, a * 0.36, 9, s, 0.14), { raw: true, fill: RAW, w: 3.4, in: c => { blob(c, oval(x + a * 0.2, y + a * 0.24, a, a * 0.18), RAW2); if (!pen.halo) for (let i = 0; i < 9; i++) dot(c, x + (hash(i + s) - 0.5) * a * 1.5, y + (hash(i * 3 + s) - 0.6) * a * 0.5, 1.7, i % 2 ? '#fff0cf' : RAW2); } }); }
  function chair(ctx, lv) {
    const F = '#4f86d8', S = '#3763ab', H = '#7ba8ea';
    const stick = (pts, r, far) => limb(ctx, pts, r, { fill: far ? S : F, w: 4.2, in: c => line(c, pts.map(p => [p[0] + r[0] * 0.55, p[1]]), r[0] * 0.7, S, 1, 1) });
    if (lv < 3) {
      shadow(ctx, lv < 2 ? 42 : 50, 8, 0, 1);
      if (lv === 2) { dust(ctx, 34, 5, 26, 3); dust(ctx, -44, 7, 17, 5); }
      ctx.save(); if (lv === 2) { ctx.translate(4, 0); ctx.rotate(0.2); ctx.translate(0, -2); }
      stick([[-22, -48], [-23, -16]], [4.6, 4.2], true); stick([[24, -48], [25, lv === 2 ? -26 : -16]], [4.6, 4.2], true);
      // 椅背
      for (const s of [-1, 1]) stick([[s * 24, -46], [s * 26, -80], [s * 28, -112]], [5, 4.8, 5]);
      if (lv === 2) { stick([[-12, -58], [-13, -78]], [3.6, 3.6]); gnawed(ctx, -13, -80, 4.4, true); stick([[12, -56], [13, -92]], [3.6, 3.6]); }
      else for (const x of [-11, 11]) stick([[x, -56], [x * 1.1, -92]], [3.6, 3.6]);
      shape(ctx, lv === 2 ? [[-34, -116], [-10, -121], [6, -119, 1], [2, -110, 1], [10, -106, 1], [4, -96, 1], [-14, -94], [-34, -94]] : [[-35, -115], [0, -122], [35, -115], [34, -94], [0, -97], [-34, -94]], { fill: F, w: 4.6, in: c => { blob(c, [[-40, -100], [0, -104], [40, -100], [40, -88], [-40, -88]], S); line(c, [[-26, -112], [-6, -116]], 3, H, 1, 1); } });
      if (lv < 2) { shape(ctx, [[0, -102, 1], [-8, -110], [-4, -115], [0, -111, 1], [4, -115], [8, -110]], { fill: '#fff6d8', w: 2.8 }); } // 椅背的愛心孔
      else shape(ctx, [[4, -118, 1], [2, -110, 1], [10, -106, 1], [4, -96, 1], [13, -100, 1], [15, -108, 1], [11, -114, 1]], { fill: RAW, w: 3, n: 2 });
      // 椅面
      shape(ctx, [[-33, -52, 1], [30, -53, 1], [39, -39, 1], [-38, -37, 1]], { fill: H, w: 4.4, n: 4, in: c => blob(c, [[10, -54], [44, -54], [44, -34], [20, -34]], F) }); shape(ctx, [[-38, -39, 1], [39, -40, 1], [38, -31, 1], [-37, -30, 1]], { fill: S, w: 4.2, n: 4 });
      stick([[-32, -32], [-34, -2]], [5.4, 4.8]);
      if (lv === 0) stick([[33, -32], [35, -2]], [5.4, 4.8]);
      if (lv === 1) { stick([[33, -32], [34, -22]], [5.4, 5]); limb(ctx, [[34, -22], [34.4, -12]], [3.4, 2.8], { fill: RAW, w: 3.6 }); stick([[34.6, -10], [35, -2]], [4.6, 4.8]); toothRow(ctx, -12, -36, 5); bites(ctx, [[-37, -112, 0.8]], 7, RAW); }
      if (lv === 2) { stick([[33, -32], [33, -20]], [5.4, 5]); gnawed(ctx, 33, -19, 5.4, false); }
      ctx.restore();
      if (lv === 1) for (const [x, y, a] of [[48, 2, 0.4], [58, 10, -0.5], [44, 13, 1.2], [24, 10, 0]]) shaving(ctx, x, y, 8, a);
      if (lv === 2) { ctx.save(); ctx.translate(74, 4); ctx.rotate(1.2); stick([[0, -16], [0, 14]], [4.6, 4.4]); gnawed(ctx, 0, 15, 4.8, false); ctx.restore(); for (const [x, y, a] of [[-70, 6, 0.4], [-60, 18, -0.5], [2, 16, 1.2], [58, 20, 0], [94, 14, 2]]) shaving(ctx, x, y, 9, a); }
      return;
    }
    // 驕傲地立在木屑山上的，最後一隻腳
    shadow(ctx, 92, 12, 0, 6); dust(ctx, -48, 8, 44, 3); dust(ctx, 50, 10, 42, 6); dust(ctx, 0, 0, 58, 9);
    stick([[-1, -66], [1, -8]], [8.6, 7.4]); gnawed(ctx, -1, -66, 9.4, true); line(ctx, [[-8, -44], [-1, -41]], 2.8); line(ctx, [[-7, -36], [1, -33]], 2.8); bites(ctx, [[8, -26, 0.8]], 7, RAW);
    dust(ctx, 0, 14, 40, 12);
    ctx.save(); ctx.translate(-66, -8); ctx.rotate(-0.35); shape(ctx, [[-26, -12], [2, -16, 1], [-2, -6, 1], [8, -2, 1], [0, 10, 1], [-26, 10]], { fill: F, w: 4.2, in: c => blob(c, [[-30, 2], [10, 0], [10, 14], [-30, 14]], S) }); shape(ctx, [[-14, 5, 1], [-20, -2], [-17, -6], [-14, -3, 1], [-11, -6], [-8, -2]], { fill: '#fff6d8', w: 2.4 }); ctx.restore();
    ctx.save(); ctx.translate(72, 0); ctx.rotate(1.25); stick([[0, -12], [0, 10]], [4.6, 4.6]); gnawed(ctx, 0, 11, 5, false); gnawed(ctx, 0, -13, 5, true); ctx.restore();
    const r = rng(7); for (let i = 0; i < 15; i++) shaving(ctx, -104 + r() * 208, 12 + r() * 22, 7 + r() * 5, r() * 6); for (const [x, y] of [[-34, 26], [30, 30]]) pawPrint(ctx, x, y, RAW2);
  }

  // ───── 垃圾桶 ─────
  function fish(ctx, x, y, k, a) { // 魚骨頭：整副，頭上還有死魚眼
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(k, k); const B = '#fff8e8';
    for (const q of [-10, -1, 8]) line(ctx, [[q - 2, -9 + Math.abs(q) * 0.2], [q, 0], [q - 2, 9 - Math.abs(q) * 0.2]], 7, INK, 1, 1); line(ctx, [[-20, 0], [18, 0]], 8, INK, 1, 1);
    shape(ctx, [[-19, 0], [-30, -11, 1], [-27, 0, 1], [-31, 10, 1]], { fill: B, w: 3.4 });
    for (const q of [-10, -1, 8]) line(ctx, [[q - 2, -9 + Math.abs(q) * 0.2], [q, 0], [q - 2, 9 - Math.abs(q) * 0.2]], 3.2, B, 1, 1); line(ctx, [[-20, 0], [18, 0]], 3.8, B, 1, 1);
    shape(ctx, [[14, -9], [26, -9], [36, 0, 1], [30, 3, 1], [34, 6, 1], [24, 10], [14, 9]], { fill: B, w: 3.4 }); line(ctx, [[20, -5], [25, 0]], 2); line(ctx, [[25, -5], [20, 0]], 2); ctx.restore();
  }
  function banana(ctx, x, y, k, a) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(k, k); for (const [p, q] of [[[[0, -8], [-16, -4], [-24, 10]], 5], [[[0, -8], [16, -4], [24, 9]], 5], [[[0, -8], [3, 4], [-3, 14]], 5.4]]) limb(ctx, p, [q, q, 1.6], { fill: '#f3cf3c', w: 3.2 }); shape(ctx, [[-3, -9], [-2, -18], [3, -18], [4, -9]], { fill: '#8a6a2a', w: 2.8 }); ctx.restore(); }
  function core(ctx, x, y, k, a) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(k, k); shape(ctx, [[-9, -12], [9, -12], [3, 0], [9, 12], [-9, 12], [-3, 0]], { fill: '#fff3cf', w: 3 }); for (const s of [-1, 1]) shape(ctx, [[-10, s * 12], [0, s * 16], [10, s * 12], [0, s * 9]], { fill: '#d9573f', w: 2.8 }); line(ctx, [[0, -15], [3, -22]], 3); dot(ctx, 0, 0, 1.8, INK); ctx.restore(); }
  function can(ctx, x, y, k, a) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(k, k); shape(ctx, [[-9, -13, 1], [9, -13, 1], [10, 13, 1], [-10, 13, 1]], { fill: '#d9573f', w: 3.2, n: 3, in: c => blob(c, [[-12, -5], [12, -5], [12, 5], [-12, 5]], '#fff6e4', 2) }); shape(ctx, oval(0, -13, 9.4, 3.6, 2), { fill: '#6b5a57', w: 3 }); shape(ctx, oval(8, -21, 8.4, 6, 3), { fill: '#d8dfe2', w: 2.8 }); ctx.restore(); }
  function wad(ctx, x, y, r, s) { shape(ctx, [0, 1, 2, 3, 4, 5, 6].map(i => { const a = i / 7 * TAU, q = r * (0.8 + hash(i + s) * 0.4); return [x + Math.cos(a) * q, y + Math.sin(a) * q * 0.86, i % 2]; }), { fill: '#fffdf6', w: 2.8 }); line(ctx, [[x - r * 0.4, y], [x, y - r * 0.3], [x + r * 0.3, y + r * 0.2]], 1.8, '#b9ada2'); }
  function bin(ctx, o = {}) { // 直立時底在 0；open：看得到桶口
    const F = '#8fb0bf', S = '#658797', H = '#bcd4de';
    shape(ctx, [[-32, -70, 1], [32, -70, 1], [26, -3, 1], [0, 2], [-26, -3, 1]], { fill: F, w: 4.8, n: 5, in: c => { blob(c, [[12, -74], [40, -74], [36, 6], [6, 6]], S); line(c, [[-22, -62], [-18, -8]], 5, H, 1, 1); } });
    for (const x of [-9, 6, 19]) line(ctx, [[x * 1.05, -60], [x * 0.86, -10]], 2.6, S === '#658797' ? '#4a6877' : INK, 0.6, 0.6);
    if (o.dent) { line(ctx, [[-28, -36], [-12, -30], [-24, -20]], 3.4); bites(ctx, [[26, -26], [23, -14, 0.7]], 9, '#3d4d55'); }
    if (o.open) shape(ctx, oval(0, -70, 33, 8, 3, 0.02, 12), { fill: '#3d4d55', w: 4.4 });
  }
  function lid(ctx, x, y, a, bent) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); shape(ctx, [[-37, 0], [-26, -11], [0, -15], [26, -11], [37, 0, bent ? 1 : 0], ...(bent ? [[22, -2, 1], [16, 6, 1]] : []), [0, 5]], { fill: '#f0913c', w: 4.6, in: c => blob(c, [[4, -16], [40, -10], [40, 8], [-10, 8]], '#cf6f22') }); line(ctx, [[-9, -13], [-7, -22], [7, -22], [9, -13]], 4.6); if (bent) toothRow(ctx, -20, -8, 4); ctx.restore(); }
  function trash(ctx, lv) {
    shadow(ctx, [34, 38, 88, 104][lv], 9, 0, 2);
    if (lv === 0) { bin(ctx); lid(ctx, 0, -70, 0); return; }
    if (lv === 1) { bin(ctx, { open: true }); banana(ctx, -20, -72, 0.9, -0.1); fish(ctx, 13, -90, 0.86, -1.2); shape(ctx, [[-32, -68], [0, -62], [32, -68], [31, -58], [0, -54], [-31, -58]], { fill: '#8fb0bf', w: 0 }); line(ctx, [[-33, -69], [0, -61.5], [33, -69]], 4.4); banana(ctx, -24, -64, 0.8, 0.3); lid(ctx, 48, -8, 1.05); wad(ctx, -46, 4, 9, 3); core(ctx, -62, 10, 0.7, 0.8); return; }
    if (lv === 2) { // 整桶放倒，廚餘流出來
      ctx.save(); ctx.translate(-22, -4); ctx.rotate(-1.52); ctx.translate(26, 0); ctx.restore();
      ctx.save(); ctx.translate(72, -28); ctx.rotate(-1.62); bin(ctx, { open: true }); ctx.restore();
      shape(ctx, cloud(-34, 6, 50, 17, 12, 5, 0.18), { raw: true, fill: '#a9804c', w: 3.6, in: c => { blob(c, oval(-30, 16, 50, 10), '#855f34'); blob(c, oval(-46, 0, 20, 4), '#c49b62'); } });
      wad(ctx, -4, -8, 11, 2); banana(ctx, -34, -8, 1.05, 0.15); fish(ctx, -72, 8, 1.05, 0.35); core(ctx, -8, 14, 0.8, 1.2); can(ctx, 26, 14, 0.78, 1.3); wad(ctx, -104, 14, 9, 7); lid(ctx, -98, -10, -0.75); pawPrint(ctx, -56, 30, '#855f34'); pawPrint(ctx, 60, 26, '#855f34'); pawPrint(ctx, 84, 32, '#855f34'); return;
    }
    // 桶子倒扣、蓋子咬爛、整個禮拜的垃圾都出來見人
    shape(ctx, cloud(0, 6, 116, 25, 19, 8, 0.14), { raw: true, fill: '#a9804c', w: 4, in: c => { blob(c, oval(20, 24, 116, 14), '#855f34'); for (const [x, y] of [[-60, -4], [30, -2], [-10, 6]]) blob(c, oval(x, y, 20, 4), '#c49b62'); } });
    can(ctx, 76, -12, 0.95, 0.25); wad(ctx, 98, 0, 12, 4); wad(ctx, -92, -4, 13, 9); can(ctx, -66, -8, 0.85, -0.5);
    ctx.save(); ctx.translate(4, 0); ctx.rotate(0.12); ctx.scale(1, -1); ctx.translate(0, 70); bin(ctx, { dent: true }); ctx.restore();
    banana(ctx, -4, -72, 1.2, -0.12); // 桶底戴著香蕉皮
    fish(ctx, -46, 14, 1.3, -0.12); lid(ctx, 62, 18, 0.2, true); core(ctx, 12, 22, 0.9, 1.4); banana(ctx, -104, 26, 0.85, 0.4); core(ctx, 112, 24, 0.7, -0.5); wad(ctx, 34, 32, 8, 6); for (const [x, y] of [[-74, 38], [-10, 40], [86, 40]]) pawPrint(ctx, x, y, '#855f34');
  }

  // ───── 麵粉袋 ─────
  function wheat(ctx, x, y, k) { ctx.save(); ctx.translate(x, y); ctx.scale(k, k); line(ctx, [[0, 14], [0, -8]], 3, '#c98a2e', 1, 1); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) blob(ctx, oval(s * 4.6, -6 + i * 6, 4.4, 2.6, i, 0.04, 8, -s * 0.8), '#e2a43a'); blob(ctx, oval(0, -12, 2.6, 4.6), '#e2a43a'); ctx.restore(); }
  function powder(ctx, x, y, a, b, s, w = 3.2) { shape(ctx, cloud(x, y, a, b, 13, s, 0.12), { raw: true, fill: '#fffefa', w, ink: '#9b8a80', in: c => blob(c, oval(x + a * 0.15, y + b * 0.75, a, b * 0.45), '#ebe4dc') }); }
  function sack(ctx, d) { // d：0 完好、1 破角、2 癱一半
    const F = '#fbf1dc', S = '#dcc9a6', B = '#d9573f', top = d === 2 ? 26 : 0;
    shape(ctx, [[-32, 0, 1], [-37, -30], [-33, -62 + top], [-28, -72 + top], [0, -74 + top * 1.2], [28, -72 + top], [33, -62 + top], [37, -30], [32, 0, 1], [0, 3]], { fill: F, w: 4.8, in: c => { blob(c, [[14, -80], [44, -80], [44, 8], [8, 8], [22, -30]], S); blob(c, [[-44, -52 + top * 0.6], [0, -48 + top * 0.6], [44, -52 + top * 0.6], [44, -42 + top * 0.6], [0, -38 + top * 0.6], [-44, -42 + top * 0.6]], B); blob(c, [[-44, -10], [0, -7], [44, -10], [44, -4], [0, -1], [-44, -4]], B); } });
    if (d < 2) { shape(ctx, [[-29, -71, 1], [-34, -86], [-14, -82, 1], [0, -89], [14, -82, 1], [34, -86], [29, -71, 1], [0, -74]], { fill: F, w: 4.4, in: c => blob(c, [[6, -90], [40, -90], [34, -70], [4, -70]], S) }); line(ctx, [[-30, -72], [0, -76], [30, -72]], 5, '#a8703f', 1, 1); }
    wheat(ctx, 0, -22 + top * 0.1, d === 2 ? 0.8 : 1);
  }
  function flour(ctx, lv) {
    if (lv < 2) {
      shadow(ctx, 42, 8, 0, 1); if (lv) { powder(ctx, 46, 6, 28, 9, 3); }
      sack(ctx, lv); if (lv) { shape(ctx, [[24, -4, 1], [22, -20, 1], [30, -16, 1], [38, -26, 1], [44, -8, 1], [36, 0, 1]], { fill: '#fffefa', w: 3.4 }); powder(ctx, 44, 0, 15, 7, 6, 2.8); toothRow(ctx, -26, -30, 4); pawPrint(ctx, 74, 16, '#fffefa', 6); pawPrint(ctx, 90, 8, '#fffefa', 6); }
      return;
    }
    if (lv === 2) {
      shadow(ctx, 70, 10, 4, 2); powder(ctx, 10, 10, 86, 19, 4); sack(ctx, 2);
      shape(ctx, [[-31, -44, 1], [-20, -56, 1], [-12, -46, 1], [0, -58, 1], [10, -46, 1], [22, -54, 1], [31, -42, 1], [16, -34], [-16, -34]], { fill: '#fffefa', w: 4 }); // 袋口爆開
      powder(ctx, 34, 0, 24, 12, 9, 3); powder(ctx, -40, 6, 18, 8, 5, 3); for (const [x, y] of [[-84, 26], [-104, 18], [104, 24], [92, 34]]) pawPrint(ctx, x, y, '#fffefa', 6.5); return;
    }
    // 整包爆開：滿地白，中間一個狗形空白，袋子掛在旁邊
    ctx.save(); ctx.scale(0.84, 0.88);
    powder(ctx, 4, -4, 128, 47, 4, 3.6); powder(ctx, -104, 26, 26, 9, 7, 2.8); powder(ctx, 106, 28, 24, 9, 2, 2.8);
    snowDog(ctx, 22, 4);
    ctx.save(); ctx.translate(-92, -34); ctx.rotate(-0.5); shape(ctx, [[-28, 14, 1], [-30, -12], [-24, -30, 1], [-14, -20, 1], [-6, -36, 1], [4, -22, 1], [16, -30, 1], [22, -10, 1], [14, 2, 1], [26, 16, 1], [0, 18]], { fill: '#fbf1dc', w: 4.4, in: c => { blob(c, [[6, -40], [30, -30], [30, 24], [0, 24]], '#dcc9a6'); blob(c, [[-34, -10], [30, -6], [30, 2], [-34, 0]], '#d9573f'); } }); wheat(ctx, -8, 10, 0.6); ctx.restore();
    for (const [x, y] of [[98, -4], [112, -14]]) pawPrint(ctx, x, y, '#c9bdb2', 5.4); scrap(ctx, 74, 30, 8, '#fbf1dc', 3); scrap(ctx, -40, 36, 7, '#d9573f', 6); ctx.restore();
  }
  function snowDog(ctx, x, y) { // 在麵粉裡滾過的大字型：真的把麵粉挖掉，露出地板
    // 側躺的狗剪影（命案現場那種）
    const P = [[-38, -14], [-46, -24], [-58, -30], [-62, -24], [-52, -14], [-45, -4], [-46, 10], [-52, 25, 1], [-39, 26, 1], [-32, 10], [-28, 9], [-28, 25, 1], [-16, 26, 1], [-14, 8], [14, 8], [14, 25, 1], [26, 26, 1], [27, 8], [32, 6], [36, 24, 1], [48, 23, 1], [43, 2], [48, -10], [62, -9], [72, -13], [74, -21], [62, -27], [54, -36], [44, -38], [36, -47, 1], [28, -34], [27, -22], [18, -16], [-10, -16]];
    ctx.save(); ctx.translate(x, y);
    if (pen.halo) { ctx.restore(); return; }
    ctx.save(); ctx.globalCompositeOperation = 'destination-out'; blob(ctx, P, '#000'); ctx.restore();
    ctx.save(); ctx.globalAlpha = 0.5; blob(ctx, P, '#5a3a30'); ctx.restore();
    shape(ctx, P, { w: 3.6 }); if (!pen.halo) { line(ctx, [[57, -26], [62, -20]], 2.6, '#fffefa', 1, 1); line(ctx, [[62, -26], [57, -20]], 2.6, '#fffefa', 1, 1); }
    ctx.restore();
  }

  // ───── 皮鞋：一隻很貴的皮鞋，吊牌到死都還在 ─────
  function tag(ctx, x, y, a, sx, sy) { line(ctx, [[sx, sy], [(sx + x) / 2, (sy + y) / 2 + 5], [x, y]], 2.4); ctx.save(); ctx.translate(x, y); ctx.rotate(a); shape(ctx, [[-4, -3, 1], [4, -3, 1], [12, 5, 1], [12, 25, 1], [-12, 25, 1], [-12, 5, 1]], { fill: '#fff6d8', w: 3, n: 3 }); dot(ctx, 0, 2.6, 2, INK); line(ctx, [[-7, 12], [7, 12]], 2.6, '#d9573f', 1, 1); ctx.restore(); if (pen.halo) return; ctx.save(); ctx.translate(x, y); ctx.rotate(a); for (const [q, w] of [[-5, 0], [0, 0], [5, 0]]) dot(ctx, q, 18.6 + w, 1.9, '#d9573f', 2.6); ctx.restore(); }
  function shoe(ctx, lv) {
    const F = '#a34d26', S = '#75331a', H = '#dd8d56', SO = '#3a2723', IN = '#5a2a1c';
    ctx.save(); ctx.scale(1.12, 1.12);
    if (lv < 3) {
      shadow(ctx, 58, 8, 2, 1);
      if (lv === 2) { // 鞋底掉下來，張著大嘴，鞋釘像牙齒
        shape(ctx, [[-50, -9, 1], [-46, 0], [-30, 1, 1], [-26, -4, 1], [6, 0], [34, 9], [64, 8], [66, 0], [40, -3], [10, -9]], { fill: SO, w: 4.2 });
        shape(ctx, [[-6, -8], [20, -4], [50, 1], [58, -6], [46, -20], [-4, -16]], { fill: '#43101a', w: 0 }); shape(ctx, [[4, -7], [26, -11], [48, -3], [60, 2], [76, 4], [74, 12], [54, 9], [24, 0]], { fill: '#f08a8c', w: 3.4 }); // 舌頭其實是鞋舌
        for (const x of [14, 25, 36]) shape(ctx, [[x - 3, -5 + (x - 14) * 0.2, 1], [x, -12 + (x - 14) * 0.2, 1], [x + 3, -4 + (x - 14) * 0.2, 1]], { fill: '#e8edef', w: 2.2, n: 2 });
      } else shape(ctx, [[-50, -9, 1], [-48, 1, 1], [-26, 1, 1], [-23, -3, 1], [4, 1], [50, 1], [62, -4], [60, -10], [0, -9]], { fill: SO, w: 4.2 });
      const up = lv === 2 ? -9 : 0;
      const pts = lv === 0 ? [[-51, -9, 1], [-54, -32], [-48, -56, 1], [-30, -58], [-14, -54, 1], [2, -38], [26, -32], [50, -26], [63, -14], [61, -8, 1], [0, -8]] : lv === 1 ? [[-51, -9, 1], [-54, -32], [-48, -56, 1], [-30, -58], [-14, -54, 1], [2, -38], [24, -33], [38, -30, 1], [36, -22, 1], [45, -21, 1], [46, -12, 1], [55, -8, 1], [0, -8]] : [[-51, -9, 1], [-54, -32], [-48, -50, 1], [-40, -46, 1], [-34, -56, 1], [-24, -48, 1], [-14, -56, 1], [2, -40], [24, -38], [44, -36, 1], [44, -28, 1], [54, -28, 1], [56, -18, 1], [40, -17], [10, -12], [-10, -8, 1]];
      shape(ctx, pts, { fill: F, w: 4.8, in: c => { blob(c, [[-60, -20], [-20, -18], [20, -20], [70, -18], [70, 0], [-60, 0]], S); blob(c, [[34, -28 + up], [48, -22 + up], [54, -16 + up], [40, -20 + up]], H); blob(c, [[-46, -48], [-38, -50], [-42, -28], [-48, -30]], H); } });
      if (lv < 2) shape(ctx, [[-49, -56], [-30, -60], [-13, -54], [-28, -50]], { fill: IN, w: 3.8 });
      line(ctx, [[-20, -10], [-16, -28], [4, -37]], 3); line(ctx, [[22, -33 + up * 0.4], [18, -20], [24, -10]], 3); // 沖孔雕花
      if (!pen.halo && lv < 2) for (const [x, y] of [[27, -27], [26, -20], [28, -14]]) dot(ctx, x, y, 1.6, '#4c1f10');
      for (const [x, y] of lv === 2 ? [[-6, -46]] : [[-11, -49], [-4, -43], [3, -38]]) { line(ctx, [[x - 6, y + 7], [x + 5, y - 1]], 4.4, INK, 1, 1); line(ctx, [[x - 5.4, y + 6.4], [x + 4.4, y - 0.4]], 2, '#f0dcb4', 1, 1); }
      const lace = p => { line(ctx, p, 5, INK, 1, 0.8); line(ctx, p, 2.4, '#f0dcb4', 1, 0.8); };
      if (lv === 0) { lace([[-10, -46], [-22, -54], [-24, -42], [-12, -44]]); lace([[-10, -46], [2, -56], [6, -46], [-8, -44]]); line(ctx, [[36, -22], [46, -18]], 2.4, '#ffd9b0'); }
      if (lv === 1) { lace([[-10, -46], [-24, -38], [-20, -22], [-28, -12]]); bites(ctx, [[47, -18], [40, -28, 0.7]], 6.4, '#e9c48f'); for (const [x, y] of [[70, 0], [78, 10], [62, 12]]) scrap(ctx, x, y, 6, F, x); toothRow(ctx, -40, -16, 4); }
      if (lv === 2) { lace([[-8, -44], [-30, -30], [-60, -6], [-78, 6], [-66, 16], [-84, 20]]); for (const [x, y, c] of [[84, 14, F], [-20, 14, F], [4, 20, '#e9c48f'], [36, 22, SO], [-46, 18, F]]) scrap(ctx, x, y, 7, c, x); }
      tag(ctx, -66, lv === 2 ? -34 : -40, 0.25, -51, -50);
    } else { // 只剩鞋底、鞋帶，和完好無缺的吊牌
      shadow(ctx, 72, 10, 0, 4);
      shape(ctx, [[-54, -8], [-52, -17], [-34, -20], [-16, -13], [4, -14, 1], [8, -8, 1], [14, -15, 1], [36, -18], [48, -15, 1], [50, -9, 1], [57, -11, 1], [60, -3], [46, 7], [32, 7, 1], [28, 1, 1], [22, 7, 1], [-4, 4], [-22, 3], [-40, 7], [-52, 3]], { fill: SO, w: 4.6, in: c => { blob(c, [[-46, -10], [-34, -14], [-18, -8], [10, -7], [36, -12], [50, -5], [36, 2], [0, -1], [-36, 2]], '#d9b07a'); } });
      for (const [x, y] of [[-40, -6], [-32, -9], [-32, -2], [28, -8], [38, -5]]) { dot(ctx, x, y, 2.8, INK, 2.2); dot(ctx, x - 0.5, y - 0.5, 1.3, '#e8edef'); }
      const lace = p => { line(ctx, p, 6.4, INK, 1, 1); line(ctx, p, 3.2, '#f0dcb4', 1, 1); };
      lace([[-20, -10], [-34, -34], [-14, -50], [6, -36], [-6, -22], [-24, -32], [-10, -58], [18, -56], [30, -34], [12, -20], [34, -10], [66, -24], [84, -8], [74, 10], [92, 18]]); lace([[8, -30], [28, -48], [44, -32], [26, -24]]);
      for (const [x, y] of [[92, 18], [-20, -10]]) shape(ctx, [[x - 4, y - 3, 1], [x + 7, y - 2, 1], [x + 7, y + 3, 1], [x - 4, y + 3, 1]], { fill: '#c9d3d8', w: 2.4, n: 2 });
      tag(ctx, -76, -22, 0.5, -52, -14); if (!pen.halo) for (const [x, y] of [[-96, -28], [-56, -32]]) { line(ctx, [[x - 5, y], [x + 5, y]], 2.4); line(ctx, [[x, y - 6], [x, y + 6]], 2.4); }
      const r = rng(6); for (let i = 0; i < 10; i++) scrap(ctx, -84 + r() * 172, 14 + r() * 14, 4 + r() * 4, i % 3 ? F : '#e9c48f', i); if (!pen.halo) { blob(ctx, oval(14, 20, 20, 5, 3, 0.1), 'rgba(170,220,238,.85)'); dot(ctx, 8, 19, 3, '#fff', 1.3); }
    }
    ctx.restore();
  }

  // ───── 布偶熊：從頭到尾表情都沒變，這才是笑點 ─────
  const BF = '#dda04a', BS = '#b87a2c', BM = '#ffe9c0';
  function bearHead(ctx, x, y, a, o = {}) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    for (const s of [-1, 1]) { if (o.noEar === s) { tuft(ctx, s * 21, -19, 7.5, 4); continue; } shape(ctx, oval(s * 22, -19, 10.5, 10, s + 3), { fill: BF, w: 4.2, in: c => blob(c, oval(s * 22, -17, 6, 5.6), BM) }); }
    shape(ctx, [[0, -27], [20, -23], [31, -6], [28, 12], [12, 22], [-12, 22], [-28, 12], [-31, -6], [-20, -23]], { fill: BF, w: 4.8, in: c => { blob(c, [[36, -14], [24, 10], [0, 20], [-20, 24], [20, 34], [44, 14]], BS); } });
    shape(ctx, oval(0, 8, 13, 9.6, 3), { fill: BM, w: 3 }); shape(ctx, [[-5, 2], [5, 2], [0, 7.6]], { fill: '#5a3a30', w: 2.4 }); line(ctx, [[0, 7], [0, 10]], 2.4); line(ctx, [[-7, 10], [0, 14], [7, 10]], 3); // 永遠微笑
    const btn = (bx, by) => { shape(ctx, oval(bx, by, 5.8, 5.8, 2, 0.02), { fill: '#4a3a40', w: 2.6 }); if (!pen.halo) for (const [p, q] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) dot(ctx, bx + p, by + q, 0.95, '#fff'); };
    btn(-13, -6); if (o.eye) { shape(ctx, [[9, -10, 1], [17, -2, 1]], { w: 0 }); line(ctx, [[9, -10], [17, -2]], 2.4); line(ctx, [[17, -10], [9, -2]], 2.4); line(ctx, [[14, -4], [20, 8], [16, 18], [21, 28]], 2.2, '#6b4a30', 1, 1); btn(21, 32); } else btn(13, -6);
    ctx.restore();
  }
  function bow(ctx, x, y) { for (const s of [-1, 1]) shape(ctx, [[x, y], [x + s * 15, y - 9], [x + s * 14, y + 8]], { fill: '#d9443f', w: 3.4 }); shape(ctx, oval(x, y, 4.4, 5, 2), { fill: '#f07a6a', w: 3 }); }
  const arm = (ctx, p, r = 9) => { const e = p[p.length - 1]; limb(ctx, p, [r * 0.9, r, r * 1.1], { fill: BF, w: 4.2, in: c => blob(c, oval(e[0], e[1] + 1, r * 0.66, r * 0.6), BM) }); };
  function bear(ctx, lv) {
    shadow(ctx, [44, 50, 74, 96][lv], 9, 0, 2);
    const leg = s => shape(ctx, oval(s * 27, -10, 14.5, 12.5, s + 2, 0.03, 10, s * 0.3), { fill: BF, w: 4.4, in: c => blob(c, oval(s * 29, -9, 8.4, 7.6), BM) });
    if (lv < 3) {
      const lean = lv === 2 ? 0.1 : 0; ctx.save(); ctx.rotate(lean);
      if (lv < 2) arm(ctx, [[-20, -42], [-32, -34], [-37, -22]]); else tuft(ctx, -23, -38, 9, 2);
      arm(ctx, [[20, -42], [32, -34], [37, -22]]);
      shape(ctx, [[-15, -50], [-26, -30], [-27, -10], [-14, 0], [14, 0], [27, -10], [26, -30], [15, -50]], { fill: BF, w: 4.8, in: c => { blob(c, oval(0, -20, 16, 17), BM); blob(c, [[20, -50], [18, -20], [4, 4], [40, 4], [40, -50]], BS + 'aa'); } });
      leg(-1); leg(1);
      if (lv === 1) toothRow(ctx, -8, -16, 4);
      if (lv === 2) { shape(ctx, [[-10, -34, 1], [-2, -28, 1], [8, -36, 1], [6, -22, 1], [14, -14, 1], [2, -12, 1], [-6, -6, 1], [-8, -18, 1], [-16, -22, 1]], { fill: '#fffdf6', w: 3.8 }); tuft(ctx, 0, -20, 11, 5); tuft(ctx, 6, -8, 8, 8); tuft(ctx, -6, -4, 7, 3); }
      bow(ctx, 0, -49); bearHead(ctx, 0, -72, lv === 2 ? 0.16 : lv === 1 ? -0.06 : 0, { noEar: lv ? -1 : 0, eye: lv === 2 }); ctx.restore();
      if (lv === 1) { ctx.save(); ctx.translate(-58, 0); ctx.rotate(-0.7); shape(ctx, oval(0, 0, 10, 9, 3), { fill: BF, w: 4, in: c => blob(c, oval(0, 2, 5.6, 5), BM) }); ctx.restore(); tuft(ctx, -46, 8, 6.5, 2); tuft(ctx, 48, 6, 5.5, 6); }
      if (lv === 2) { arm(ctx, [[-52, 4], [-66, 2], [-80, 8]]); tuft(ctx, -48, 5, 7.5, 1); for (const [x, y, q] of [[-28, 14, 9], [30, 14, 8], [58, 8, 10], [76, 16, 7], [4, 20, 8], [-92, 18, 6]]) tuft(ctx, x, y, q, x); }
      return;
    }
    // 頭端坐在自己的棉花堆上，旁邊一隻斷手還在比讚
    const r = rng(3); for (let i = 0; i < 9; i++) tuft(ctx, -76 + i * 19 + r() * 6, 0 - Math.sin(i / 8 * Math.PI) * 24, 15 + r() * 6, i);
    for (const [x, y, q] of [[-22, -30, 15], [2, -36, 15], [26, -30, 15]]) tuft(ctx, x, y, q, x);
    bow(ctx, 0, -42); bearHead(ctx, 0, -64, -0.05, { noEar: 1 });
    ctx.save(); ctx.translate(74, -16); limb(ctx, [[2, 18], [0, 0], [2, -16]], [9, 9.4, 10], { fill: BF, w: 4.2 }); limb(ctx, [[-2, -18], [-6, -28]], [5.4, 5], { fill: BF, w: 3.8 }); shape(ctx, oval(4, -16, 10, 9, 2), { fill: BF, w: 4, in: c => blob(c, oval(5, -15, 5.6, 5), BM) }); for (const s of [-1, 0, 1]) line(ctx, [[s * 12, -40 + Math.abs(s) * 4], [s * 17, -48 + Math.abs(s) * 6]], 3); ctx.restore();
    // 扁掉的身體攤在前面，像浴巾
    shape(ctx, [[-86, 10, 1], [-70, 0], [-50, 6, 1], [-46, -4, 1], [-34, 8, 1], [-18, 8], [-10, 18, 1], [-26, 24], [-22, 34, 1], [-44, 28], [-62, 36, 1], [-66, 24], [-88, 26, 1], [-76, 18]], { fill: BF, w: 4.2, in: c => { blob(c, oval(-46, 18, 17, 7), BM); } });
    for (let i = 0; i < 9; i++) tuft(ctx, -104 + r() * 214, 16 + r() * 20, 5 + r() * 5, i + 3);
    shape(ctx, oval(28, 14, 13, 9, 2, 0.03, 10, 0.2), { fill: BF, w: 4.2, in: c => blob(c, oval(29, 14, 7.4, 5.4), BM) }); // 一隻腳
    scrap(ctx, 56, 26, 7, BF, 2); scrap(ctx, -6, 30, 6, BF, 5);
  }
  void spring; void pawMark; void bone; void lerp; void clamp;
  return { beanbag, chair, trash, flour, shoe, bear };
}
