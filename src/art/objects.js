// 受害物品（這裡六樣，另外六樣在 objects2.js），0 完好 → 3 慘不忍睹。原點＝物品底部中央的地面點，單位與 drawDog 相同。
// 可互動感：深墨粗線＋奶油色貼紙邊（背景家具只有細棕線）。圖案依尺寸快取。
import { drawExtra, EXTRA } from './objects2.js';
import { INK, TAU, blob, cached, clamp, cloud, curve, deviceScale, dot, hash, lerp, limb, line, oval, pen, rng, shape, withPen } from './pen.js';

const BOX = { sofa: [-170, -130, 340, 190], slipper: [-128, -80, 256, 135], cake: [-115, -135, 230, 195], plant: [-110, -165, 220, 210], paper: [-135, -135, 270, 190], pillow: [-130, -115, 260, 175], ...EXTRA.box };
const DRAW = { sofa, slipper, cake, plant, paper, pillow, ...drawExtra({ tuft, scrap, bites, spring, toothRow, pawPrint, pawMark, bone, shadow }) };

export function drawObject(ctx, id, level, px, py, scale, o = {}) {
  const fn = DRAW[id]; if (!fn) return;
  const lv = clamp(Math.round(level || 0), 0, 3), t = o.t || 0, b = BOX[id];
  const ds = deviceScale(ctx) * scale, q = Math.max(0.2, Math.ceil(ds * 8) / 8); // 尺寸分級，走動縮放時不會一直重畫
  const c = cached(`${id}${lv}|${q}`, b[2] * q, b[3] * q, (g) => {
    g.scale(q, q); g.translate(-b[0], -b[1]);
    withPen({ k: clamp(Math.pow(1.4 / q, 0.3), 0.85, 1.5) }, () => {
      withPen({ halo: { color: '#fff8e6', width: 4.4 } }, () => fn(g, lv));
      fn(g, lv);
    });
  });
  ctx.save(); ctx.translate(px, py); ctx.scale(scale, scale);
  if (o.shake) { const a = o.shake === true ? 1 : o.shake; ctx.translate(Math.sin(t * 57) * 2.2 * a, -Math.abs(Math.sin(t * 43)) * 2 * a); ctx.rotate(Math.sin(t * 49) * 0.025 * a); }
  ctx.drawImage(c, b[0], b[1], b[2], b[3]);
  if (lv) floaters(ctx, id, lv, t);
  ctx.restore();
}
function shadow(ctx, rx, ry = 9, x = 0, y = 0) { if (pen.halo) return; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fillStyle = 'rgba(70,35,30,.22)'; ctx.fill(); }

// 還在飄的棉絮、羽毛、果蠅：讓高等級更熱鬧
function floaters(ctx, id, lv, t) {
  if (id === 'sofa' || id === 'pillow') for (let i = 0; i < lv * 2; i++) {
    const p = (t * 0.16 + hash(i * 3 + 1)) % 1, x = (hash(i + 2) - 0.5) * 170 + Math.sin(t * 1.3 + i * 2) * 13, y = -118 + p * 112;
    ctx.save(); ctx.globalAlpha *= Math.sin(p * Math.PI); ctx.translate(x, y); ctx.rotate(Math.sin(t * 1.3 + i * 2) * 0.7); id === 'pillow' ? feather(ctx, 0, 0, 10, 0.3) : tuft(ctx, 0, 0, 4.6, i); ctx.restore();
  }
  if (EXTRA.float[id]) EXTRA.float[id](ctx, lv, t);
  if (id === 'cake' && lv === 3) for (let i = 0; i < 2; i++) { const a = t * (2.3 + i) + i * 3; dot(ctx, Math.cos(a) * 26, -72 + Math.sin(a * 1.7) * 12, 1.8, INK); }
}
function tuft(ctx, x, y, r, s = 1) { shape(ctx, cloud(x, y, r * 1.2, r, 7, s, 0.24), { raw: true, fill: '#fffdf6', w: 2.6, in: c => blob(c, oval(x + r * 0.3, y + r * 0.6, r, r * 0.5), '#e2d8cc') }); }
function feather(ctx, x, y, l, a) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); shape(ctx, [[-l * 0.9, 1], [-l * 0.5, -l * 0.46], [l * 0.3, -l * 0.52], [l * 1.1, -l * 0.3, 1], [l * 0.7, l * 0.16, 1], [l * 0.36, l * 0.1, 1], [l * 0.1, l * 0.4], [-l * 0.6, l * 0.36]], { fill: '#fffdf6', w: 2.2 }); line(ctx, [[-l * 1.6, l * 0.24], [-l * 0.6, 0], [l * 0.4, -l * 0.2]], 1.6, '#8a7a72'); ctx.restore(); }
function scrap(ctx, x, y, r, col, s) { shape(ctx, [0, 1, 2, 3, 4].map(i => { const a = i / 5 * TAU + s, q = r * (0.7 + hash(s * 7 + i) * 0.6); return [x + Math.cos(a) * q, y + Math.sin(a) * q * 0.7, 1]; }), { fill: col, w: 2.4, n: 2 }); }
function bites(ctx, pts, r, col) { for (const [x, y, k = 1] of pts) shape(ctx, cloud(x, y, r * k, r * k * 0.9, 5, x, 0.25), { raw: true, fill: col, w: 2.6 }); }

// ───── 沙發 ─────
function sofa(ctx, lv) {
  const F = '#d9573f', S = '#b23f2f', H = '#ea7a5d', WD = '#a8703f';
  shadow(ctx, 112, 11, 0, 2);
  const leg = (x, d) => limb(ctx, [[x, -14], [x + d, -1]], [6, 4], { fill: WD, w: 3.6 });
  if (lv < 3) {
    leg(-84, -5); leg(84, 5);
    const sag = lv === 2 ? 8 : 0;
    // 靠背
    shape(ctx, [[-82, -30], [-86, -80 + sag], [-70, -97 + sag], [-20, -99 + sag * 1.6], [30, -101 + sag * 0.4], [70, -97], [86, -80], [82, -30]], { fill: F, w: 5, in: c => { blob(c, [[-90, -50], [0, -58], [90, -50], [90, -20], [-90, -20]], S); blob(c, [[-70, -92 + sag], [-30, -94 + sag], [-40, -88 + sag], [-68, -84 + sag]], H); } });
    line(ctx, [[1, -97 + sag], [0, -78], [1, -54]], 3.4);
    for (const x of [-42, 43]) if (!(lv === 2 && x < 0)) dot(ctx, x, -76, 3.4, INK);
    // 坐墊
    for (const s of [-1, 1]) {
      if (lv === 2 && s > 0) continue;
      shape(ctx, [[s * 3, -48], [s * 40, -52], [s * 72, -48], [s * 75, -34], [s * 70, -24], [s * 4, -24]], { fill: H, w: 4.4, in: c => blob(c, [[s * 0, -31], [s * 80, -34], [s * 80, -18], [s * 0, -18]], F) });
    }
    if (lv === 2) { // 右坐墊被拖走，露出彈簧
      shape(ctx, [[3, -46], [74, -48], [74, -24], [3, -24]], { fill: '#6b2c26', w: 4 });
      for (const [x, a] of [[20, -0.2], [42, 0.3], [62, -0.1]]) spring(ctx, x, -26, 34 + a * 22, a);
    }
    // 底座與扶手
    shape(ctx, [[-86, -26, 1], [0, -23], [86, -26, 1], [84, -11], [0, -8], [-84, -11]], { fill: S, w: 4.6 });
    for (const s of [-1, 1]) shape(ctx, [[s * 74, -10], [s * 70, -44], [s * 73, -62], [s * 88, -68], [s * 103, -60], [s * 104, -36], [s * 98, -10]], { fill: F, w: 5, in: c => { if (s > 0) blob(c, [[96, -70], [94, -40], [90, -6], [110, -6], [110, -64]], S); else blob(c, [[-98, -58], [-86, -64], [-80, -58], [-94, -50]], H); } });
    // 冤冤色抱枕
    if (lv < 2) shape(ctx, [[-66, -74, 1], [-44, -72], [-28, -78, 1], [-29, -58], [-26, -42, 1], [-46, -45], [-65, -40, 1], [-63, -57]], { fill: '#f3bd3a', w: 4, in: c => { for (const [x, y] of [[-54, -64], [-40, -56], [-54, -48], [-38, -70]]) dot(c, x, y, 3, '#fff6e4'); } });
    if (lv >= 1) { // 扶手被啃出洞
      bites(ctx, [[-92, -62], [-103, -50, 0.8], [-82, -58, 0.7]], 9, '#fffdf6');
      line(ctx, [[-94, -44], [-98, -32], [-92, -22]], 3.4); line(ctx, [[-86, -46], [-84, -36]], 3);
      for (const [x, y, r] of [[-112, -8, 8], [-124, 4, 6], [-98, 8, 7]]) tuft(ctx, x, y, r, x);
      toothRow(ctx, 40, -46, 5, F);
    }
    if (lv === 2) {
      shape(ctx, [[-62, -78, 1], [-50, -88, 1], [-44, -76, 1], [-30, -86, 1], [-26, -70, 1], [-36, -58, 1], [-46, -64, 1], [-58, -56, 1]], { fill: '#fffdf6', w: 4 });
      tuft(ctx, -48, -72, 12, 3); tuft(ctx, -34, -66, 9, 5); tuft(ctx, -56, -62, 8, 8);
      shape(ctx, [[82, 2, 1], [104, -4], [134, 4, 1], [138, 18], [112, 24], [86, 18]], { fill: H, w: 4.4 }); bites(ctx, [[134, 6], [126, 18, 0.7]], 8, '#fffdf6');
      for (const [x, y, r] of [[-70, 14, 11], [-30, 12, 8], [10, 16, 12], [52, 12, 9], [70, 26, 7], [-104, 22, 7], [-8, 28, 6]]) tuft(ctx, x, y, r, x);
      for (const [x, y] of [[-50, 28], [34, 28], [-86, 32]]) scrap(ctx, x, y, 8, F, x);
    }
  } else {
    // 只剩骨架
    limb(ctx, [[-84, -14], [-90, 0]], [6, 4], { fill: WD, w: 3.6 }); limb(ctx, [[80, -8], [96, 6]], [6, 4], { fill: WD, w: 3.6 });
    const beam = (a, b, r = 5) => limb(ctx, [a, [(a[0] + b[0]) / 2 + 1, (a[1] + b[1]) / 2 + 1.5], b], [r, r * 0.9, r], { fill: WD, w: 4, in: c => line(c, [[a[0], a[1] + 2], [b[0], b[1] + 2]], 2, '#7d4f29', 0.6, 0.6) });
    beam([-80, -18], [-84, -96]); beam([82, -14], [88, -86]); beam([0, -18], [-2, -94], 4); beam([-86, -94], [40, -98]); beam([38, -98], [90, -74], 4.4);
    beam([-82, -58], [82, -52], 4);
    for (const s of [-1, 1]) { beam([s * 98, -10], [s * 100, -54]); }
    beam([-102, -54], [-80, -56], 4);
    for (const [x, a, l] of [[-56, -0.25, 40], [-30, 0.15, 52], [-6, -0.1, 34], [24, 0.35, 58], [54, -0.2, 40]]) spring(ctx, x, -20, l, a);
    beam([-102, -16], [102, -13], 7);
    // 掛著的碎布
    shape(ctx, [[-88, -100, 1], [-62, -102, 1], [-60, -84, 1], [-68, -72, 1], [-72, -84, 1], [-82, -66, 1]], { fill: F, w: 4 }); shape(ctx, [[62, -60, 1], [82, -58, 1], [80, -40, 1], [74, -46, 1], [66, -34, 1]], { fill: F, w: 3.8 }); shape(ctx, [[92, -58, 1], [110, -56, 1], [112, -34, 1], [104, -40, 1], [96, -30, 1]], { fill: S, w: 3.8 });
    // 棉花海
    const r = rng(5); const P = []; for (let i = 0; i < 30; i++) { const a = i / 30; P.push([-132 + a * 264 + (r() - 0.5) * 22, -4 + r() * 34, 7 + r() * 10]); } P.sort((a, b) => a[1] - b[1]);
    P.forEach(([x, y, q], i) => { tuft(ctx, x, y, q, i); if (i % 6 === 2) scrap(ctx, x + 12, y + 4, 9, i % 4 ? F : '#f3bd3a', i); });
  }
}
function spring(ctx, x, y, l, a) { const p = []; for (let i = 0; i <= 14; i++) { const s = i / 14; p.push([x + a * l * s + Math.sin(i * Math.PI / 2 * 1.0) * 7, y - l * s]); } if (pen.halo) { line(ctx, p, 4); return; } line(ctx, p, 5.4, INK, 1, 1); line(ctx, p, 2.4, '#d8dfe2', 1, 1); }
function toothRow(ctx, x, y, n, col) { for (let i = 0; i < n; i++) line(ctx, [[x + i * 5, y], [x + i * 5 + 2, y + 4]], 2.2); }

// ───── 拖鞋 ─────
function slip(ctx, x, y, rot, mode, flip = 1) {
  const F = '#4f9aa8', S = '#38798a', SO = '#e9c48f';
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(flip, 1);
  const sole = mode === 'half' ? [[-34, -2], [-30, -13], [-6, -14, 1], [0, -8, 1], [4, -12, 1], [8, -2, 1], [2, 6], [-28, 8]] : mode === 'sole' ? [[-37, -2], [-30, -14], [-12, -15, 1], [-8, -9, 1], [-3, -14, 1], [16, -12], [22, -7, 1], [28, -12, 1], [36, -1], [30, 9, 1], [22, 4, 1], [14, 10], [-28, 9]] : [[-37, -2], [-30, -13], [0, -15], [28, -13], [38, -1], [28, 9], [-28, 9]];
  shape(ctx, sole.map(([a, b, c]) => [a, b + 5, c]), { fill: '#a8703f', w: 3.8 });
  shape(ctx, sole, { fill: SO, w: 3.6, in: c => { blob(c, oval(-18, -3, 13, 7), '#d3a86d'); } });
  if (mode === 'sole') { for (const [a, b] of [[-20, 0], [2, 1], [13, -3], [-4, -5]]) dot(ctx, a, b, 3, INK, 2.4); }
  if (mode === 'ok' || mode === 'nib') {
    shape(ctx, [[-2, 9], [-7, -8], [2, -24], [18, -26], [34, -17], [41, -2], [34, 10], [16, 13]], { fill: F, w: 4.4, in: c => { blob(c, [[10, 12], [40, -6], [48, 16], [0, 20]], S); blob(c, [[2, -16], [12, -23], [18, -20], [6, -10]], '#8cc6cd'); } });
    line(ctx, [[-2, 8], [-6, -8], [3, -23]], 5, '#fff6e4', 0.8, 0.8); line(ctx, [[1, 8], [-3, -8], [6, -23]], 2.4);
    pawMark(ctx, 20, -7, 5.4);
    if (mode === 'nib') { bites(ctx, [[37, -11], [40, 0, 0.8]], 7, '#fff3dc'); toothRow(ctx, 8, 3, 4); }
  }
  if (mode === 'flap') { // 鞋面整片掀開
    shape(ctx, [[-4, 6, 1], [-8, -6], [-16, -26], [-10, -44], [6, -50, 1], [10, -40, 1], [18, -46, 1], [18, -34, 1], [27, -32, 1], [16, -18], [10, 4, 1]], { fill: F, w: 4.4, in: c => blob(c, [[10, 6], [14, -20], [28, -34], [30, 8]], S) });
    pawMark(ctx, 2, -28, 5); for (const [a, b] of [[14, 4], [20, 0], [26, 3]]) line(ctx, [[a, b], [a + 3, b - 7], [a + 1, b - 11]], 2.2, '#fff6e4');
    bites(ctx, [[35, -4, 0.9], [28, 7, 0.7]], 7, '#c98f55');
  }
  ctx.restore();
}
function pawMark(ctx, x, y, r) { const c = '#fff6e4'; dot(ctx, x, y + r * 0.35, r * 0.75, c, r * 0.6); for (const [a, b] of [[-0.9, -0.35], [-0.3, -0.85], [0.4, -0.85], [0.95, -0.35]]) dot(ctx, x + a * r, y + b * r, r * 0.3, c, r * 0.36); }
function slipper(ctx, lv) {
  const F = '#4f9aa8';
  shadow(ctx, 70, 12, 0, 4);
  ctx.save(); ctx.scale(1.16, 1.16);
  if (lv === 0) { slip(ctx, -18, -12, -0.08, 'ok'); slip(ctx, 20, 6, 0.05, 'ok'); }
  if (lv === 1) { slip(ctx, -22, -13, -0.3, 'ok'); slip(ctx, 20, 7, 0.08, 'nib'); for (const [x, y] of [[62, 0], [70, 10], [56, 16]]) scrap(ctx, x, y, 5.5, F, x); }
  if (lv === 2) { slip(ctx, -26, -14, -0.5, 'nib', -1); slip(ctx, 20, 6, 0.1, 'flap'); for (const [x, y, c] of [[62, -4, F], [72, 10, '#e9c48f'], [50, 18, F], [-10, 20, '#a8703f'], [-52, 14, F], [-66, 2, '#e9c48f']]) scrap(ctx, x, y, 7, c, x); }
  if (lv === 3) { // 一隻只剩鞋底、一隻只剩半截、鞋面被扯成布條
    const rag = (pts, r, col) => { limb(ctx, pts, [r, r * 1.2, r, r * 0.5], { fill: col, w: 3.4, in: c => line(c, pts, 1.8, '#8cc6cd', 0.8, 0.8) }); };
    rag([[-88, 6], [-70, -8], [-54, 6], [-36, -4]], 5, F); rag([[52, -14], [66, -30], [82, -18], [74, -2], [92, 8]], 5.4, F);
    slip(ctx, 18, 0, 0.14, 'sole'); slip(ctx, -40, -14, -0.75, 'half');
    const r = rng(9); for (let i = 0; i < 14; i++) scrap(ctx, -84 + r() * 170, 10 + r() * 20, 4 + r() * 5, [F, '#e9c48f', '#38798a', '#a8703f'][i % 4], i);
    shape(ctx, [[-14, -26, 1], [-2, -44, 1], [6, -36, 1], [20, -48, 1], [24, -32, 1], [38, -34, 1], [28, -18, 1], [14, -22, 1], [4, -14, 1]], { fill: F, w: 3.8, in: c => blob(c, [[10, -14], [22, -30], [40, -36], [36, -10]], '#38798a') }); pawMark(ctx, 11, -31, 5.4);
    // 口水
    if (!pen.halo) { blob(ctx, oval(-8, 22, 17, 5, 3, 0.1), 'rgba(170,220,238,.85)'); dot(ctx, -13, 21, 3, '#fff', 1.3); }
  }
  ctx.restore();
}

// ───── 肉泥蛋糕 ─────
function cake(ctx, lv) {
  const WD = '#c98f5f', WS = '#a8703f', ME = '#c07f60', M2 = '#985a42', ML = '#e2ab8c', CR = '#fff3dc', BR = '#d9573f';
  shadow(ctx, lv === 3 ? 78 : 50, 10, 0, 2);
  const legs = (skip) => { for (const [x, d] of [[0, 0], [-27, -7], [27, 7]]) if (x !== skip) limb(ctx, [[x, -34], [x + d, -2]], [5, 3.6], { fill: x ? WD : WS, w: 3.8 }); };
  const top = () => shape(ctx, [[-46, -40], [0, -45], [46, -40], [47, -33], [0, -28], [-47, -33]], { fill: WD, w: 4.4, in: c => { blob(c, [[-50, -34], [0, -32], [50, -34], [40, -24], [-40, -24]], WS); } });
  const plate = (x, y, r) => { ctx.save(); ctx.translate(x, y); ctx.rotate(r); shape(ctx, oval(0, 0, 42, 7, 2, 0.02, 12), { fill: '#eef3f4', w: 4 }); blob(ctx, oval(0, -1, 30, 3.6, 3), '#cfdadd'); ctx.restore(); };
  // 噴濺：扁平的一灘＋小點，不描粗線，才像肉泥
  const splat = (x, y, a, s, cream) => { const col = cream ? CR : ME; shape(ctx, cloud(x, y, a, a * 0.34, 8, s, 0.3), { raw: true, fill: col, w: 2.6, in: c => blob(c, oval(x - a * 0.3, y - a * 0.1, a * 0.4, a * 0.08), cream ? '#fff' : ML) }); if (pen.halo) return; for (let i = 0; i < 4; i++) dot(ctx, x + (hash(s + i) - 0.5) * a * 3, y + (hash(s * 3 + i) - 0.5) * a * 0.9, 1.6 + hash(i + s) * 2, col); };
  const layers = c => { blob(c, [[14, -96], [44, -90], [44, -40], [20, -40]], M2); line(c, [[-40, -61], [0, -58], [40, -61]], 6, CR, 1, 1); for (const [x, y] of [[-22, -52], [-8, -50], [12, -51], [24, -54], [-24, -72], [2, -70]]) dot(c, x, y, 2.4, ML); };
  const berry = (x, y) => { shape(ctx, [[x - 6, y], [x, y - 11], [x + 6, y], [x, y + 3]], { fill: BR, w: 3 }); };
  if (lv < 2) {
    legs(); top(); plate(0, -45, 0);
    // 有人從右邊咬了一大口：缺口是扇貝狀的齒痕
    const body = lv === 0 ? [[-33, -48], [-34, -80], [-20, -86], [20, -86], [34, -80], [33, -48], [0, -43]] : [[-33, -48], [-34, -80], [-20, -86], [2, -87, 1], [3, -76], [10, -73, 1], [9, -64], [17, -61, 1], [19, -53], [28, -51, 1], [30, -46], [0, -43]];
    shape(ctx, body, { fill: ME, w: 4.6, in: layers });
    const cr = lv === 0 ? [[-36, -82], [-20, -92], [18, -93], [36, -82], [35, -70], [27, -64], [20, -74], [10, -60], [1, -73], [-10, -66], [-18, -75], [-29, -61], [-36, -70]] : [[-36, -82], [-22, -92], [0, -93, 1], [2, -84], [5, -76, 1], [-2, -70], [-10, -64], [-18, -75], [-29, -61], [-36, -70]];
    shape(ctx, cr, { fill: CR, w: 4.2 });
    if (lv === 0) { berry(-22, -91); berry(22, -91); bone(ctx, 0, -101, 15, -0.12); }
    else { berry(-24, -91); bone(ctx, -6, -98, 13, 0.5); splat(48, 2, 15, 2); splat(32, 14, 8, 5, true); ctx.save(); ctx.translate(66, 10); ctx.rotate(1.9); berry(0, 0); ctx.restore(); }
  }
  if (lv === 2) {
    legs(); top(); plate(0, -45, 0.03);
    shape(ctx, [[-33, -47], [-36, -68], [-30, -80], [-22, -76, 1], [-20, -66], [-12, -66, 1], [-10, -56], [2, -58, 1], [8, -50], [20, -52, 1], [30, -45], [0, -42]], { fill: ME, w: 4.6, in: layers });
    shape(ctx, [[-38, -68], [-33, -84], [-23, -84, 1], [-24, -74], [-19, -68, 1], [-26, -62], [-34, -56]], { fill: CR, w: 4 });
    // 桌邊往下滴
    shape(ctx, [[14, -44], [40, -42], [38, -30], [34, -14], [29, -28], [24, -22], [18, -34]], { fill: ME, w: 3.4 }); shape(ctx, [[-44, -42], [-30, -43], [-32, -30], [-37, -18], [-42, -30]], { fill: CR, w: 3.2 });
    splat(-54, 4, 18, 3); splat(48, 10, 24, 6); splat(2, 20, 18, 8, true); splat(74, 24, 9, 4, true); bone(ctx, 78, -2, 14, 0.6); ctx.save(); ctx.translate(-76, 14); ctx.rotate(-1.8); berry(0, 0); ctx.restore();
    pawPrint(ctx, -30, 26, ME); pawPrint(ctx, 28, 32, ME);
  }
  if (lv === 3) { // 桌子四腳朝天、桌腳被啃短、盤子套在桌腳上，舔到發亮
    splat(-8, 6, 76, 3); splat(64, 18, 34, 6); splat(-72, 24, 24, 9); splat(6, 28, 34, 12, true);
    ctx.save(); ctx.translate(0, -2); ctx.rotate(0.07); ctx.scale(1, -1);
    shape(ctx, [[-46, 2], [0, -4], [46, 2], [47, 10], [0, 16], [-47, 10]], { fill: WS, w: 4.4, in: c => blob(c, oval(0, 12, 42, 6), WD) });
    limb(ctx, [[0, 12], [2, 44]], [5, 3.8], { fill: WS, w: 3.8 }); limb(ctx, [[-27, 10], [-38, 52]], [5, 3.8], { fill: WD, w: 3.8 });
    shape(ctx, [[22, 8], [32, 8], [38, 26, 1], [33, 24, 1], [32, 31, 1], [28, 24, 1], [25, 28, 1]], { fill: WD, w: 3.8 }); line(ctx, [[27, 19], [32, 20]], 2.2); ctx.restore();
    for (const [x, y, r] of [[50, -40, 0.6], [60, -28, 2]]) { ctx.save(); ctx.translate(x, y); ctx.rotate(r); shape(ctx, [[-4, -2, 1], [4, -3, 1], [3, 3, 1], [-3, 2, 1]], { fill: WD, w: 2.4, n: 2 }); ctx.restore(); }
    plate(-34, -38, -0.24); if (!pen.halo) { line(ctx, [[-56, -36], [-42, -40]], 2.6, '#fff', 0.7, 0.7); for (const [x, y, q] of [[-2, -62, 1], [-76, -50, 0.75]]) { line(ctx, [[x - 7 * q, y], [x + 7 * q, y]], 2.8); line(ctx, [[x, y - 8 * q], [x, y + 8 * q]], 2.8); } }
    splat(-6, -14, 20, 5); bone(ctx, 78, 2, 14, -0.5, true); ctx.save(); ctx.translate(26, 22); ctx.rotate(-1.4); berry(0, 0); ctx.restore();
    for (const [x, y] of [[-96, 36], [-40, 40], [48, 38], [84, 32], [96, 42]]) pawPrint(ctx, x, y, ME);
  }
}
export function bone(ctx, x, y, r, rot = 0, gnawed) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); const e = r, g = r * 0.42; shape(ctx, [[-e * 0.6, -g * 0.6], [e * 0.6, -g * 0.6], [e * 0.8, -g * 1.5], [e * 1.25, -g * 1.2], [e * 1.15, 0], [e * 1.28, g * 1.1], [e * 0.8, g * 1.5], [e * 0.6, g * 0.6], [-e * 0.6, g * 0.6], [-e * 0.8, g * 1.5], [-e * 1.28, g * 1.1], [-e * 1.15, 0], [-e * 1.25, -g * 1.2], [-e * 0.8, -g * 1.5]], { fill: '#fff8e8', w: 3.4 }); if (gnawed) { line(ctx, [[-3, -3], [-1, 3]], 2); line(ctx, [[3, -3], [4, 2]], 2); } ctx.restore(); }
function pawPrint(ctx, x, y, col, r = 5) { if (pen.halo) return; dot(ctx, x, y, r, col, r * 0.7); for (const a of [-0.9, -0.3, 0.3, 0.9]) dot(ctx, x + a * r * 1.1, y - r * (1.05 - Math.abs(a) * 0.45), r * 0.34, col, r * 0.3); }

// ───── 盆栽 ─────
// 長葉子：會彎、有破口。a 起始角度、bend 彎曲量
function leaf(ctx, x, y, l, a, bite, bend = 0.5) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  const at = (u, side, w) => { const g = bend * u, px = Math.sin(g * 0.6) * l * u, py = -Math.cos(g * 0.6) * l * u; return [px + Math.cos(g) * side * w, py + Math.sin(g) * side * w]; };
  const W = l * 0.17, end = bite ? 0.66 : 1, L = [], Rr = [];
  for (const [u, w] of [[0.18, 0.62], [0.42, 1], [0.66, 0.9], [0.86, 0.5]]) { if (u > end) break; L.push(at(u, -1, W * w)); Rr.unshift(at(u, 1, W * w)); }
  const tip = bite ? [[...at(0.7, -0.4, W), 1], [...at(0.56, -0.1, W), 1], [...at(0.72, 0.3, W), 1], [...at(0.6, 0.6, W), 1]] : [[...at(1, 0, 0), 1]];
  shape(ctx, [[0, 0, 1], ...L, ...tip, ...Rr], { fill: '#6aa957', w: 3.8, in: c => blob(c, [[0, 0], at(0.3, 0, 0), at(0.6, 0, 0), at(1, 0, 0), at(0.8, 3, W), at(0.3, 3, W)], '#4a8646') });
  line(ctx, [[0, 0], at(0.3, 0, 0), at(bite ? 0.5 : 0.8, 0, 0)], 2.4, '#2f5a33', 0.9, 0.3); ctx.restore();
}
function pot(ctx) {
  const P = '#e08a4e';
  shape(ctx, [[-25, -38], [25, -38], [20, -4], [12, 1], [-12, 1], [-20, -4]], { fill: P, w: 4.6, in: c => { blob(c, [[8, -40], [30, -40], [30, 6], [2, 6]], '#bd6a35'); line(c, [[-26, -20], [-16, -14], [-8, -21], [0, -14], [8, -21], [16, -14], [26, -20]], 4, '#fff6e4', 1, 1); } });
  shape(ctx, [[-30, -48], [0, -51], [30, -48], [30, -37], [0, -34], [-30, -37]], { fill: '#ef9c60', w: 4.4 });
}
function plant(ctx, lv) {
  const SO = '#7b4a2a', S2 = '#5d3620', S3 = '#96603a';
  const dirt = (x, y, r, s, h = 0.5) => shape(ctx, cloud(x, y, r, r * h, 9, s, 0.16), { raw: true, fill: SO, w: 3.4, in: c => { blob(c, oval(x - r * 0.2, y - r * h * 0.5, r * 0.6, r * h * 0.3), S3); for (let i = 0; i < 5; i++) dot(c, x + (hash(i + s) - 0.5) * r * 1.4, y + (hash(i * 3 + s) - 0.3) * r * h, 2.2, S2); } });
  shadow(ctx, lv < 2 ? 36 : 84, 9, 0, 1);
  if (lv < 2) {
    const b = lv === 1;
    leaf(ctx, -5, -50, 66, -0.72, false, -0.9); leaf(ctx, 5, -50, 66, 0.66, b, 0.9); leaf(ctx, -5, -50, 84, -0.3, b, -0.5); leaf(ctx, 6, -50, 80, 0.26, b, 0.6); leaf(ctx, 0, -50, 96, -0.04, false, 0.16); leaf(ctx, -9, -48, 44, -1.02, false, -0.9); leaf(ctx, 10, -48, 44, 1.02, b, 0.9);
    pot(ctx);
    if (b) { dirt(40, 4, 14, 1); dirt(60, 13, 8, 2); leaf(ctx, 56, -4, 34, 1.7, false, 0.3); leaf(ctx, -34, 10, 28, -1.3, true, -0.4); line(ctx, [[-13, -36], [-7, -27], [-13, -19], [-8, -10]], 2.8); }
  }
  if (lv === 2) { // 整盆側倒，土從盆口流出來
    dirt(-50, -4, 40, 3, 0.42);
    ctx.save(); ctx.translate(26, -24); ctx.rotate(-1.5); ctx.translate(0, 22);
    leaf(ctx, -6, -46, 60, -0.5, true, -0.6); leaf(ctx, 6, -46, 74, 0.34, true, 0.5); leaf(ctx, 0, -46, 80, -0.02, false, 0.3); pot(ctx); line(ctx, [[-14, -34], [-6, -24], [-12, -14], [-5, -4]], 3.2); ctx.restore();
    dirt(-36, 10, 34, 4, 0.36); dirt(-78, 14, 18, 5); leaf(ctx, 58, 14, 36, 1.4, false, 0.4); leaf(ctx, 20, 26, 28, 1.9, true); leaf(ctx, -84, 26, 30, -1.3, true, -0.4); for (const [x, y] of [[44, 26], [62, 30], [82, 22], [96, 30]]) pawPrint(ctx, x, y, SO);
  }
  if (lv === 3) {
    dirt(0, -4, 66, 3, 0.4); dirt(-62, 14, 34, 4, 0.4); dirt(58, 14, 36, 6, 0.4); dirt(0, 20, 44, 7, 0.34);
    const sh = (x, y, r, pts) => { ctx.save(); ctx.translate(x, y); ctx.rotate(r); shape(ctx, pts, { fill: '#e08a4e', w: 4.2, in: c => { blob(c, [[2, -30], [30, -30], [30, 30], [8, 30]], '#bd6a35'); line(c, [[-24, 2], [-12, 8], [0, 1], [12, 8], [24, 2]], 4, '#fff6e4', 1, 1); } }); ctx.restore(); };
    sh(-58, -14, -0.35, [[-24, 16, 1], [-28, -18, 1], [-14, -10, 1], [-4, -26, 1], [8, -8, 1], [18, -12, 1], [18, 16]]); sh(52, -10, 0.45, [[-20, 14], [-14, -16, 1], [-2, -6, 1], [10, -24, 1], [24, 12, 1]]); sh(90, 14, 1.2, [[-13, 9, 1], [-7, -11, 1], [13, -5, 1], [9, 10]]); sh(-96, 16, -1, [[-12, 8, 1], [0, -12, 1], [13, 7, 1]]);
    // 只剩一根光桿，頂著最後一片歪掉的葉子
    limb(ctx, [[0, -10], [-3, -34], [5, -60], [-2, -86]], [6.5, 5.4, 4.6, 3.6], { fill: '#6aa957', w: 4 }); line(ctx, [[-9, -42], [-3, -40]], 3); line(ctx, [[4, -56], [11, -54]], 3); line(ctx, [[-6, -70], [0, -70]], 3);
    leaf(ctx, -2, -86, 32, 0.9, false, 1); for (const s of [-1, 1]) line(ctx, [[s * 4, -12], [s * 15, -22], [s * 24, -14], [s * 30, -18]], 3.6, '#d9b48a', 0.9, 0.3);
    leaf(ctx, -30, 24, 34, -1.7, true, -0.5); leaf(ctx, 34, 28, 30, 1.8, true, 0.4); for (const [x, y] of [[-86, 34], [74, 36], [96, 30], [-14, 38], [8, 38]]) pawPrint(ctx, x, y, SO);
  }
}

// ───── 衛生紙 ─────
function paper(ctx, lv) {
  const P = '#fffdf6', S = '#dcd3cb', WD = '#a8703f';
  const roll = (x, y, r, rot = 0, core = false) => { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); if (core) { shape(ctx, [[-20, -9], [20, -9], [23, 0], [20, 9], [-20, 9], [-23, 0]], { fill: '#d3a86d', w: 4, in: c => line(c, [[-12, -12], [0, 12]], 2, '#a8794a', 1, 1) }); shape(ctx, oval(20, 0, 5, 9, 2), { fill: '#8a5f38', w: 3.4 }); } else { shape(ctx, [[-r * 0.9, -r], [r * 0.75, -r], [r * 1.15, 0], [r * 0.75, r], [-r * 0.9, r], [-r * 1.25, 0]], { fill: P, w: 4.4, in: c => blob(c, [[-r * 1.3, r * 0.3], [r, r * 0.4], [r, r * 1.2], [-r * 1.3, r * 1.2]], S) }); shape(ctx, oval(r * 0.78, 0, r * 0.42, r * 0.98, 2, 0.02), { fill: P, w: 3.8 }); shape(ctx, oval(r * 0.78, 0, r * 0.17, r * 0.4, 3, 0.03), { fill: '#a8794a', w: 3 }); } ctx.restore(); };
  const strip = (pts, r = 8) => { limb(ctx, pts, [r, r, r * 1.05, r], { fill: P, w: 3.6, cap: false }); if (pen.halo) return; const f = curve(pts, false, 4); for (let i = 6; i < f.length - 4; i += 8) { const dx = f[i + 2] - f[i], dy = f[i + 3] - f[i + 1], d = Math.hypot(dx, dy) || 1; line(ctx, [[f[i] + dy / d * r * 0.7, f[i + 1] - dx / d * r * 0.7], [f[i] - dy / d * r * 0.7, f[i + 1] + dx / d * r * 0.7]], 1.6, '#b9ada2', 0.5, 0.5); } };
  const stand = () => { shape(ctx, oval(0, -4, 25, 6.5, 2, 0.02), { fill: WD, w: 4 }); limb(ctx, [[-16, -6], [-17, -56], [2, -58]], [3, 3, 3], { fill: WD, w: 3.6 }); };
  shadow(ctx, lv < 2 ? 34 : 88, lv < 2 ? 8 : 14, 0, 1);
  if (lv === 0) { stand(); roll(4, -44, 17); strip([[-8, -34], [-9, -24], [-8, -14]], 9); }
  if (lv === 1) { stand(); strip([[-8, -38], [-12, -14], [10, 6], [44, 2], [70, 12], [88, 6]], 9); roll(4, -44, 14); scrap(ctx, 78, 24, 6, P, 2); scrap(ctx, 56, 24, 5, P, 5); }
  if (lv === 2) { stand(); strip([[-10, -46], [-34, -24], [-58, -2], [-92, 6], [-76, 22], [-34, 20]], 9); strip([[96, 0], [60, -10], [34, 8], [66, 22], [24, 28], [-14, 26]], 9); strip([[0, -50], [22, -38], [28, -10], [50, 2]], 8); roll(4, -44, 9); for (const [x, y] of [[90, 26], [-100, 26], [-60, 34], [80, -18], [-44, 8]]) scrap(ctx, x, y, 7, P, x); }
  if (lv === 3) { // 一座紙山，架子插在山頂投降
    const r = rng(12);
    ctx.save(); ctx.translate(26, -70); ctx.rotate(0.5); limb(ctx, [[0, 30], [-1, -28], [18, -30]], [3.4, 3.4, 3.4], { fill: WD, w: 3.8 }); ctx.restore();
    shape(ctx, cloud(0, -28, 88, 50, 16, 6, 0.18), { raw: true, fill: P, w: 4.6, in: c => { blob(c, [[100, -40], [50, -10], [0, 4], [-60, 0], [-100, 10], [-90, 40], [100, 40]], S); } });
    strip([[-88, 8], [-68, -34], [-22, -62], [20, -66], [62, -38]], 9); strip([[-50, -12], [-14, -40], [36, -32], [80, -6], [116, 12]], 9); strip([[-118, 20], [-74, 12], [-34, 24], [8, 8], [48, 26], [96, 26]], 9); strip([[-66, -18], [-38, -30], [-8, -12], [30, -10], [58, 6]], 8);
    strip([[20, -100], [34, -84], [26, -70], [40, -56]], 7.5);
    roll(74, -20, 0, -0.5, true); bites(ctx, [[88, -30, 0.6]], 7, P); for (let i = 0; i < 12; i++) scrap(ctx, -112 + r() * 224, 14 + r() * 26, 5 + r() * 5, P, i); pawPrint(ctx, -34, 2, '#a99a8c', 6); pawPrint(ctx, -14, -48, '#a99a8c', 6);
  }
}

// ───── 枕頭 ─────
function pillow(ctx, lv) {
  const F = '#f2b6c4', S = '#d98fa3', H = '#fbd6de';
  shadow(ctx, lv < 3 ? 52 : 86, 11, 0, 1);
  const stripe = c => { for (let i = -4; i < 6; i++) line(c, [[i * 17 - 8, -80], [i * 17, 6]], 5, H, 1, 1); };
  if (lv < 3) {
    const sag = lv * 9;
    shape(ctx, [[-52, -3, 1], [-47, -30], [-54, -62 + sag, 1], [-30, -59 + sag], [0, -62 + sag * 1.5], [30, -59 + sag], [55, -64 + sag * 0.7, 1], [48, -30], [54, -2, 1], [26, -5], [0, -2], [-26, -5]], { fill: F, w: 5, in: c => { stripe(c); blob(c, [[-60, -8], [-20, -18], [30, -12], [44, -50], [66, -60], [66, 6], [-60, 6]], S + '99'); } });
    line(ctx, [[-52, -3], [-42, -10]], 3); line(ctx, [[54, -2], [43, -10]], 3); line(ctx, [[-54, -62 + sag], [-42, -52 + sag]], 3); line(ctx, [[55, -64 + sag * 0.7], [43, -53 + sag]], 3);
    if (lv === 0) { line(ctx, [[-14, -34], [0, -30], [14, -35]], 2.6, S); }
    if (lv === 1) { bites(ctx, [[50, -56], [58, -44, 0.8]], 9, P0); toothRow(ctx, -24, -24, 5); for (const [x, y, a] of [[74, -8, 0.4], [92, 8, -0.5], [62, 14, 1]]) feather(ctx, x, y, 12, a); }
    if (lv === 2) {
      shape(ctx, [[-20, -48, 1], [-8, -34, 1], [-14, -22, 1], [0, -26, 1], [8, -10, 1], [14, -28, 1], [30, -24, 1], [18, -38, 1], [22, -50, 1], [4, -44, 1]], { fill: P0, w: 4.2 });
      tuft(ctx, 2, -36, 10, 3); tuft(ctx, 14, -30, 7, 6); feather(ctx, -4, -52, 12, -1); feather(ctx, 20, -56, 11, -0.6);
      bites(ctx, [[-54, -40], [-50, -52, 0.8]], 9, P0); const r = rng(4); for (let i = 0; i < 9; i++) feather(ctx, -88 + i * 21 + r() * 12, 6 + r() * 22, 11 + r() * 4, r() * 6);
    }
  } else {
    const r = rng(8); for (let i = 0; i < 9; i++) tuft(ctx, -80 + i * 20 + r() * 8, -2 - Math.sin(i / 8 * Math.PI) * 20 + r() * 8, 13 + r() * 6, i);
    // 扁掉的枕頭套，掛在羽毛堆上
    shape(ctx, [[-56, -8, 1], [-46, -26], [-58, -40, 1], [-34, -36], [-14, -48, 1], [-6, -34, 1], [8, -44, 1], [14, -28], [40, -40, 1], [36, -20], [52, -6, 1], [30, -10, 1], [22, 4, 1], [6, -10, 1], [-10, 6, 1], [-22, -8, 1], [-36, 4, 1]], { fill: F, w: 4.8, in: c => { stripe(c); blob(c, [[-60, -4], [0, -16], [60, -14], [60, 10], [-60, 10]], S + '99'); } });
    for (const [x, y] of [[-30, -22], [20, -22]]) shape(ctx, oval(x, y, 6, 5, x, 0.15), { fill: '#8c4a5b', w: 3 });
    for (let i = 0; i < 15; i++) feather(ctx, -108 + (i * 47) % 216 + r() * 10, 4 + i * 2, 11 + r() * 5, r() * 6); feather(ctx, -2, -56, 13, -1.4);
  }
}
const P0 = '#fffdf6';
