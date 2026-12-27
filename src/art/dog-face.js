// 審問用的正面半身：這個遊戲最重要的一張臉。畫布以 200×200 為單位，中心在 (0,0)。
import { SPEC, chewColors } from './dog-spec.js';
import { INK, TAU, blob, clamp, cloud, deviceScale, curve, dot, hash, hatch, inkClosed, inkOpen, layer, lerp, limb, line, oval, pen, shape, trace, union, withPen } from './pen.js';

// 表情表。brow 負值＝八字、正值＝倒豎；ear 1＝豎直、-1＝往後貼
export const MOOD = {
  neutral:  { p: 0.56, lid: 0.1, brow: -0.05, ear: 0, mouth: 'w' },
  innocent: { p: 0.8, grow: 1.16, brow: -0.42, by: -5, tilt: 0.2, ear: 0.35, mouth: 'tiny', shine: 1, ly: -0.12 },
  sad:      { p: 0.72, grow: 1.05, lid: 0.2, la: -0.35, brow: -0.62, by: -1, ear: -0.8, mouth: 'wobble', tears: 1, ly: 0.25, shine: 1 },
  angry:    { p: 0.34, lid: 0.3, la: 0.42, brow: 0.55, by: 7, ear: -0.5, mouth: 'grit', steam: 1 },
  away:     { p: 0.42, grow: 1.06, lid: 0.12, brow: -0.3, by: -3, lx: -0.95, ly: -0.12, turn: -7, tilt: -0.06, ear: -0.35, mouth: 'whistle', sweat: 2 },
  bark:     { p: 0.4, brow: 0.3, by: -2, ear: 0.5, mouth: 'open' },
  shock:    { p: 0.17, grow: 1.32, brow: -0.25, by: -13, ear: 1, mouth: 'gape', sweat: 1, bolt: 1 },
  smug:     { p: 0.5, lid: 0.46, lb: 0.14, brow: 0.12, by: 1, lx: 0.55, ly: 0.05, tilt: -0.1, ear: 0.1, mouth: 'smirk', lift: 1 },
  busted:   { p: 0.2, grow: 1.26, brow: -0.3, by: -10, ear: 0.9, mouth: 'hold', sweat: 1 }, // 嘴裡還咬著東西，被當場看到
  proud:    { shut: 'joy', proud: 1, brow: 0.12, by: -7, tilt: -0.13, ear: 0.55, mouth: 'grin' }, // 贏了：笑到眼睛不見。連冤冤都不裝了
  evil:     { p: 0.44, lid: 0.42, la: 0.3, lb: 0.1, proud: 1, brow: 0.5, by: 3, lx: 0.45, tilt: -0.12, ear: 0.2, mouth: 'grin' }, // 騙成功的奸笑
  grudge:   { p: 0.5, lid: 0.34, la: 0.34, brow: 0.42, by: 4, tilt: 0.07, ear: -0.3, mouth: 'puff' }, // 不服氣：鼓著臉瞪人
  sleep:    { shut: 'sleep', brow: -0.12, by: 5, tilt: 0.1, ear: -0.6, mouth: 'sleep', zzz: 1 },
};

export function drawDogFace(ctx, dogId, cx, cy, size, o = {}) {
  if (!SPEC[dogId]) dogId = 'yuan';
  const S = SPEC[dogId], t = o.t || 0, m = MOOD[o.mood] || MOOD.neutral;
  const bark = clamp(o.mood === 'bark' ? 0.12 + (o.bark || 0) * 0.88 : (o.bark || 0) > 0.06 ? o.bark : 0);
  const tail = clamp(o.tail || 0, -1, 1), amp = clamp(o.tailAmp || 0), cone = !!o.cone;
  const crumbs = o.crumbs || [];
  // 小尺寸時線條加粗，64px 也看得清楚
  const k = clamp(Math.pow(120 / Math.max(20, size), 0.3), 0.92, 1.55);
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(size / 200, size / 200);
  const u = deviceScale(ctx);
  withPen({ k: k * pen.k, lod: u < 0.9 ? 0.5 : u < 1.8 ? 0.67 : 1 }, () => {
    const seed = dogId.charCodeAt(0) + dogId.charCodeAt(1);
    const breathe = Math.sin(t * (o.mood === 'sleep' ? 1.6 : 2.4) + seed);
    if (amp > 0.25) { const a = (amp - 0.25) * 5; ctx.translate(Math.sin(t * 53 + seed) * a, Math.sin(t * 61) * a * 0.4); }
    if (dogId === 'chili' && o.mood !== 'sleep') ctx.translate(Math.sin(t * 44) * 0.6, 0); // 吉娃娃永遠在抖
    ctx.save(); ctx.translate(-8, 0);
    const pd = pointVec(o.pointDir);
    faceTail(ctx, dogId, S, t, cone ? 0 : tail, cone ? 0 : amp, cone);
    bust(ctx, dogId, S, t, breathe, pd, o.hide);
    const fs = S.fs * (cone ? (dogId === 'chili' ? 0.84 : 0.92) : 1);
    const hop = bark * 6;
    if (cone) coneBack(ctx, t);
    ctx.save();
    ctx.translate(0, -10 - hop + breathe * 0.7);
    ctx.rotate((m.tilt || 0) * (dogId === 'dou' ? -1 : 1) + (S.howl ? 0 : Math.sin(t * 31) * 0.03 * bark));
    ctx.scale(fs * (1 - bark * 0.03), fs * (1 + bark * 0.03));
    head(ctx, dogId, S, m, { t, bark, look: o.look, mood: o.mood, crumbs, cone, amp, seed, crown: o.crown, chew: o.crumbColor, still: o.blink === false }); // blink:false＝定格圖不要剛好眨眼
    ctx.restore();
    if (cone) layer(ctx, 'coneF', -90, 14, 176, 50, coneFront);
    if (pd) pointingPaw(ctx, dogId, S, pd, t);
    ctx.restore();
    if (amp > 0.45 && !cone) sweatDrops(ctx, t, amp > 0.75 ? 3 : 2, 60, -46);
  });
  ctx.restore();
}

function pointVec(d) {
  if (d == null) return null;
  if (typeof d === 'object') { const l = Math.hypot(d.x, d.y); return l > 1e-3 ? { x: d.x / l, y: d.y / l } : null; }
  if (d === 'left' || d === -1) return { x: -1, y: 0 };
  if (d === 'right' || d === 1) return { x: 1, y: 0 };
  if (d === 'up') return { x: 0, y: -1 };
  if (d === 'down') return { x: 0, y: 1 };
  return typeof d === 'number' ? { x: Math.cos(d), y: Math.sin(d) } : null;
}

// ───────── 尾巴 ─────────
function faceTail(ctx, id, S, t, v, amp, limp) {
  ctx.save();
  ctx.translate(40 * S.body.bw * 0.86 + 9, 84);
  // 休息角度 38 度往右上，左右各擺 42 度
  const base = limp ? 1.75 : 0.64 + v * 0.62;
  const len = { yuan: 72, mochi: 50, awoo: 66, chili: 66, sugar: 76, dou: 60 }[id];
  const lag = limp ? 0.3 : -v * 0.5 + 0.12;
  const pts = [[0, 6]];
  let a = base, x = 0, y = 0;
  for (let i = 1; i <= 4; i++) { x += Math.sin(a) * len / 4; y -= Math.cos(a) * len / 4; pts.push([x, y]); a += lag * 0.35 + (id === 'sugar' ? -0.3 : id === 'awoo' ? 0.34 : 0); }
  if (amp > 0.12) { // 殘影線，讓晃動看得見
    for (const s of [-1, 1]) {
      const g = base + s * (0.34 + amp * 0.12), r1 = len * 0.62, r2 = len * 1.02;
      line(ctx, [[Math.sin(g) * r1, -Math.cos(g) * r1], [Math.sin(g + s * 0.06) * (r1 + r2) / 2, -Math.cos(g + s * 0.06) * (r1 + r2) / 2], [Math.sin(g) * r2, -Math.cos(g) * r2]], 3.4 * amp + 1.2);
    }
  }
  const W = 4.4;
  if (id === 'yuan') limb(ctx, pts, [8, 7.5, 6.5, 5], { fill: S.fur, w: W, in: c => tip(c, pts, 3, 17, S.mark) });
  else if (id === 'mochi') limb(ctx, pts, [9, 15, 17, 12, 3], { fill: S.fur, w: W, in: c => tip(c, pts, 4, 20, S.mark) });
  else if (id === 'awoo') limb(ctx, pts, [10, 18, 21, 17, 5], { fill: S.fur, w: W, in: c => { tip(c, pts, 4, 24, S.mark); line(c, pts.map(p => [p[0] + 9, p[1] + 6]), 12, S.shade); } });
  else if (id === 'chili') limb(ctx, pts, [4.5, 4, 3.6, 2.6], { fill: S.fur, w: W, in: c => tip(c, pts, 4, 12, S.mark) });
  else if (id === 'sugar') limb(ctx, pts, [7, 6.5, 6, 4.5, 2], { fill: S.fur, w: W, in: c => tip(c, pts, 4, 16, S.mark) });
  else { limb(ctx, pts, [5, 5, 5], { fill: S.muzzle, w: W }); const e = pts[4]; const f = cloud(e[0], e[1], 19, 18, 8, 5, 0.22, v * 0.5); shape(ctx, f, { raw: true, fill: S.fur, w: W, in: c => blob(c, oval(e[0] + 6, e[1] + 9, 16, 11), S.shade) }); curl(ctx, e[0] - 4, e[1] - 3, 5, S.deep); }
  ctx.restore();
}
function tip(ctx, pts, i, r, color) { const p = pts[i]; blob(ctx, oval(p[0], p[1], r, r, 3, 0.12), color); }
export function curl(ctx, x, y, r, color, w = 2.4) {
  line(ctx, [[x - r, y + r * 0.4], [x - r * 0.4, y - r * 0.8], [x + r * 0.8, y - r * 0.3], [x + r * 0.4, y + r * 0.7], [x - r * 0.2, y + r * 0.3]], w, color);
}

// ───────── 胸口與前腳 ─────────
// hide：'left'|'right'|'both' 收起前腳（介面自己畫手、或把手搭在牌子上時用）
function bust(ctx, id, S, t, br, pd, hide) {
  const armL = (!!pd && pd.x < 0) || hide === 'left' || hide === 'both', armR = (!!pd && pd.x >= 0) || hide === 'right' || hide === 'both';
  ctx.save(); ctx.scale(1, 1 + br * 0.008);
  layer(ctx, 'bust' + id + (armL ? 'L' : '') + (armR ? 'R' : ''), -76, 18, 152, 90, c => bustPaint(c, id, S, armL, armR));
  ctx.restore();
}
function bustPaint(ctx, id, S, armL, armR) {
  const w = S.body.bw, W = 4.6;
  // 後腳掌從兩側露出
  for (const s of [-1, 1]) shape(ctx, oval(s * 41 * w, 91, 13 * Math.max(0.72, w), 8, s, 0.05), { fill: id === 'sugar' ? S.mark : id === 'mochi' || id === 'awoo' ? S.mark : S.fur, w: W * 0.9 });
  const top = 26, body = [[-24 * w, top], [-37 * w, 48], [-45 * w, 74], [-40 * w, 95], [0, 98], [41 * w, 95], [46 * w, 72], [37 * w, 47], [24 * w, top]];
  const paint = c => {
    blob(c, [[20 * w, 30], [52 * w, 60], [54 * w, 104], [12 * w, 104], [30 * w, 74]], S.shade);
    hatch(c, -40 * w, 62, 4, 11 * w, 6, 0.5, S.shade, 2.2);
    if (id === 'mochi') blob(c, [[-20, 24], [-27, 52], [-20, 84], [0, 104], [22, 84], [28, 52], [20, 24]], S.mark);
    if (id === 'awoo') blob(c, [[-26, 24], [-34, 54, 1], [-24, 60], [-28, 76, 1], [-18, 80], [0, 100], [20, 82], [30, 76, 1], [25, 60], [35, 52, 1], [26, 24]], S.mark);
    if (id === 'sugar') { blob(c, [[-14, 30], [-19, 48], [-6, 58], [0, 52], [7, 58], [19, 48], [14, 30]], S.mark); }
    if (id === 'chili') { blob(c, [[-12, 24], [-14, 60], [0, 78], [14, 60], [12, 24]], S.muzzle); blob(c, oval(-24, 80, 9, 12, 2, 0.15), S.mark); }
  };
  if (id === 'dou') {
    shape(ctx, cloud(0, 66, 40 * w + 4, 36, 13, 9, 0.16), { raw: true, fill: S.fur, w: W, in: c => blob(c, oval(20, 84, 40, 30), S.shade) });
    curl(ctx, -22, 62, 6, S.deep); curl(ctx, 20, 74, 6, S.deep); curl(ctx, -2, 80, 5, S.deep);
  } else shape(ctx, body, { fill: S.fur, w: W, in: paint });
  if (id === 'mochi' || id === 'awoo') for (const s of [-1, 1]) line(ctx, [[s * 9, 52], [s * 6, 58], [s * 2, 60]], 2.4, S.shade);
  // 前腳
  const lx = 14 * w + 2, lw = id === 'chili' ? 5 : id === 'mochi' ? 9.5 : id === 'awoo' ? 10.5 : 8;
  for (const s of [-1, 1]) {
    if ((s < 0 && armL) || (s > 0 && armR)) continue;
    const foot = 94, sock = id === 'sugar' || id === 'mochi' || id === 'awoo';
    const spine = [[s * lx * 1.08, 60], [s * lx * 1.02, 76], [s * lx, foot - 4]];
    if (id === 'dou') { limb(ctx, spine, [5, 4.6], { fill: S.muzzle, w: W, open: true }); shape(ctx, cloud(s * lx, 84, 12, 9, 7, s + 4, 0.2), { raw: true, fill: S.fur, w: W * 0.8 }); }
    else limb(ctx, spine, [lw * 1.12, lw * 0.95, lw], { fill: S.fur, w: W, open: true, in: c => { if (sock) blob(c, oval(s * lx, 92, 22, id === 'sugar' ? 19 : 24, 2, 0.08), S.mark); } });
    paw(ctx, s * lx, foot, lw * 1.32, lw * 0.82, sock ? S.mark : id === 'dou' ? S.muzzle : S.fur, W * 0.9);
  }
  // 項圈／領巾
  if (id === 'mochi') {
    shape(ctx, [[-30, 36, 1], [0, 44], [30, 36, 1], [16, 56], [2, 70, 1], [-14, 57]], { fill: S.collar, w: W * 0.9, in: c => { for (const [x, y] of [[-14, 46], [0, 54], [14, 46], [2, 64], [-26, 40], [27, 40]]) dot(c, x, y, 2.6, '#fff6e4'); } });
  } else if (id === 'chili') {
    shape(ctx, [[-17, 38], [0, 45], [17, 38], [17, 46], [0, 53], [-17, 46]], { fill: S.collar, w: W * 0.8 });
    for (const x of [-11, 0, 11]) shape(ctx, [[x - 3.6, 48 - Math.abs(x) * 0.25, 1], [x, 58 - Math.abs(x) * 0.2, 1], [x + 3.6, 48 - Math.abs(x) * 0.25, 1]], { fill: '#e9e4dc', w: 2.4 });
  } else if (id !== 'dou') {
    const cw = 27 * w;
    shape(ctx, [[-cw, 36], [0, 46], [cw, 36], [cw + 1, 45], [0, 56], [-cw - 1, 45]], { fill: S.collar, w: W * 0.85 });
    if (id === 'yuan') { shape(ctx, oval(2, 61, 8.5, 8.5, 4, 0.05), { fill: '#f3bd3a', w: 3 }); boneMark(ctx, 2, 61, 4.6); }
    if (id === 'awoo') shape(ctx, [[-7, 52, 1], [7, 53, 1], [6, 66], [0, 70, 1], [-6, 65]], { fill: '#e8eef0', w: 3 });
    if (id === 'sugar') { for (let i = -3; i <= 3; i++) line(ctx, [[i * 7 - 2, 50 - Math.abs(i) * 2.6], [i * 7 + 3, 43 - Math.abs(i) * 2.4]], 2.2); }
  }
}
function boneMark(ctx, x, y, r) { line(ctx, [[x - r * 0.7, y + r * 0.4], [x + r * 0.7, y - r * 0.4]], 2.6); dot(ctx, x - r * 0.8, y + r * 0.3, 1.6, INK); dot(ctx, x + r * 0.8, y - r * 0.3, 1.6, INK); }
export function paw(ctx, x, y, rx, ry, fill, W) {
  shape(ctx, [[x - rx, y + ry * 0.3], [x - rx * 0.7, y - ry * 0.85], [x + rx * 0.1, y - ry], [x + rx * 0.8, y - ry * 0.7], [x + rx * 1.05, y + ry * 0.35], [x + rx * 0.7, y + ry], [x - rx * 0.7, y + ry]], { fill, w: W });
  line(ctx, [[x - rx * 0.32, y + ry * 0.1], [x - rx * 0.36, y + ry * 0.8]], W * 0.6);
  line(ctx, [[x + rx * 0.36, y + ry * 0.1], [x + rx * 0.4, y + ry * 0.8]], W * 0.6);
}
// 伸出去指人的前腳：很長、很理直氣壯
function pointingPaw(ctx, id, S, d, t) {
  const s = d.x < 0 ? -1 : 1, sx = s * 24 * Math.max(0.75, S.body.bw), sy = 56, len = 66 + Math.sin(t * 13) * 2.5;
  arm(ctx, id, S, sx, sy, sx + d.x * len, sy + d.y * len * (d.y > 0 ? 0.55 : 1));
}
const ARM = { chili: 6, dou: 6 };
function arm(ctx, id, S, sx, sy, ex, ey) {
  const L = Math.hypot(ex - sx, ey - sy) || 1, d = { x: (ex - sx) / L, y: (ey - sy) / L }, s = d.x < 0 ? -1 : 1;
  const lw = ARM[id] || 9.5, sock = id === 'sugar' || id === 'mochi' || id === 'awoo';
  const sag = Math.min(26, L * 0.09) * s, mid = [(sx + ex) / 2 - d.y * sag, (sy + ey) / 2 + d.x * sag];
  const col = sock ? S.mark : id === 'dou' ? S.muzzle : S.fur, base = id === 'dou' ? S.muzzle : S.fur;
  if (!pen.halo) dot(ctx, sx - d.x * 5, sy - d.y * 5, lw * 1.28, base); // 肩膀圓頭，接在身上不會有切口
  limb(ctx, [[sx - d.x * 6, sy - d.y * 6], mid, [ex, ey]], [lw * 1.3, lw, lw * 0.95], { fill: base, w: 4.6, open: true, in: c => {
    line(c, [[sx, sy + lw * 0.8], [mid[0], mid[1] + lw * 0.8], [ex, ey + lw * 0.8]], lw * 0.7, S.shade, 0.1, 1);
    if (sock) blob(c, oval(ex, ey, 27, 27), S.mark); if (id === 'chili') blob(c, oval(mid[0], mid[1], 9, 7, 2, 0.15), S.mark);
  } });
  if (id === 'dou') shape(ctx, cloud(lerp(mid[0], ex, 0.35), lerp(mid[1], ey, 0.35), 13, 12, 7, 3, 0.2), { raw: true, fill: S.fur, w: 3.6 });
  // 手掌：一根指頭伸出來
  ctx.save(); ctx.translate(ex, ey); ctx.rotate(Math.atan2(d.y, d.x)); if (d.x < 0) ctx.scale(1, -1);
  const r = lw * 1.45;
  shape(ctx, [[-r * 0.7, -r * 0.7], [r * 0.2, -r], [r * 0.7, -r * 0.62], [r * 1.9, -r * 0.6], [r * 2.15, -r * 0.2], [r * 1.8, r * 0.12], [r * 0.95, r * 0.2], [r * 0.9, r * 0.75], [r * 0.1, r], [-r * 0.8, r * 0.7]], { fill: col, w: 4.4 });
  line(ctx, [[r * 0.35, r * 0.18], [r * 0.95, r * 0.2]], 3);
  line(ctx, [[r * 0.2, r * 0.55], [r * 0.72, r * 0.6]], 2.6);
  ctx.restore();
  // 指出去的力道線
  for (const g of [-0.32, 0, 0.32]) { const a = Math.atan2(d.y, d.x) + g, r1 = r * 2.7, r2 = r1 + 9; line(ctx, [[ex + Math.cos(a) * r1, ey + Math.sin(a) * r1], [ex + Math.cos(a) * r2, ey + Math.sin(a) * r2]], 3.6); }
}
// 從 (x0,y0) 一路伸到指尖 (x1,y1) 的長手，跨格子指人用。faceSize 傳那隻狗 drawDogFace 的 size，粗細就會一致；k 0..1 伸出多少
export function drawDogArm(ctx, dogId, x0, y0, x1, y1, faceSize, k = 1) {
  if (!SPEC[dogId]) dogId = 'yuan';
  const S = SPEC[dogId], u = faceSize / 200, L = Math.hypot(x1 - x0, y1 - y0) || 1, tipLen = (ARM[dogId] || 9.5) * 1.45 * 2.1 * u, q = Math.max(4 * u, L * k - tipLen) / L;
  ctx.save(); ctx.translate(x0, y0); ctx.scale(u, u);
  withPen({ k: clamp(Math.pow(120 / Math.max(20, faceSize), 0.3), 0.92, 1.55) }, () => arm(ctx, dogId, S, 0, 0, (x1 - x0) * q / u, (y1 - y0) * q / u));
  ctx.restore();
}

// ───────── 頭 ─────────
export const HEAD = {
  yuan: [[-6, -47], [22, -48], [42, -30], [52, -2], [58, 24], [44, 43], [10, 50], [-30, 48], [-56, 35], [-61, 12], [-50, -20], [-32, -42]],
  mochi: [[0, -41], [27, -40], [46, -22], [60, 4], [63, 24], [46, 41], [20, 48], [0, 49], [-21, 48], [-47, 41], [-63, 23], [-60, 3], [-46, -22], [-27, -40]],
  awoo: [[0, -48], [28, -46], [47, -22], [52, 2], [66, 16, 1], [53, 21], [62, 35, 1], [44, 36], [24, 49], [0, 53], [-24, 49], [-44, 36], [-62, 36, 1], [-53, 21], [-67, 15, 1], [-52, 1], [-47, -22], [-28, -46]],
  chili: [[0, -47], [34, -44], [57, -20], [55, 8], [34, 26], [19, 42], [0, 46], [-19, 42], [-35, 26], [-55, 8], [-57, -20], [-34, -44]],
  sugar: [[0, -42], [26, -42], [44, -24], [49, -2], [38, 20], [23, 44], [0, 54], [-23, 44], [-38, 20], [-49, -2], [-44, -24], [-26, -42]],
  dou: [[0, -36], [30, -32], [43, -8], [40, 16], [28, 38], [0, 50], [-28, 38], [-40, 16], [-43, -8], [-30, -32]],
};

export function ears(ctx, id, S, e, cone, t, front, back) { // back：從後腦勺看，不畫耳朵內側
  const bk = back ? 'bk' : '';
  const W = 4.8, sq = cone ? 0.74 : 1;
  if (id === 'yuan') {
    if (front) { // 招牌黑耳：垂在前面
      ctx.save(); ctx.translate(-40, -34); ctx.rotate(0.1 + e * 0.32 + Math.sin(t * 2.1) * 0.02); ctx.scale(sq, sq);
      layer(ctx, 'earA', -48, -24, 68, 106, ctx => shape(ctx, [[12, -10], [-4, -17], [-22, -8], [-35, 18], [-41, 50], [-35, 70], [-22, 73], [-11, 58], [-7, 32], [2, 10]], { fill: S.mark, w: W, in: c => { blob(c, [[-22, 0], [-33, 26], [-29, 34], [-16, 8]], '#574e54'); hatch(c, -36, 46, 4, 15, 6, 0.5, '#574e54', 2.4); } }));
      ctx.restore();
    } else { // 另一隻白耳：半立、耳尖折下來
      ctx.save(); ctx.translate(34, -36); ctx.rotate(0.16 - e * 0.24); ctx.scale(sq, sq); const fold = e < 0.75;
      layer(ctx, 'earB' + fold + bk, -24, -62, 68, 88, ctx => {
      shape(ctx, [[-17, 6], [-10, -24], [2, -46], [14, -50], [24, -34], [25, -6], [18, 16]], { fill: S.fur, w: W, in: c => { if (!back) blob(c, [[-6, 6], [-1, -22], [8, -34], [16, -10], [12, 10]], S.earIn); } });
      if (fold) shape(ctx, [[-1, -45], [9, -53], [22, -46], [35, -27], [36, -16, 1], [22, -21], [8, -32]], { fill: S.shade, w: W * 0.9 });
      });
      ctx.restore();
    }
    return;
  }
  if (id === 'dou') {
    if (!front) return;
    for (const s of [-1, 1]) {
      ctx.save(); ctx.translate(s * 42, -16); ctx.rotate(-s * (0.16 + e * 0.35 + Math.sin(t * 2.3 + s) * 0.02)); ctx.scale(s * sq, sq);
      layer(ctx, 'earD' + s, -18, -16, 60, 88, ctx => {
        shape(ctx, cloud(11, 28, 19, 33, 11, 12 + s, 0.2, 0.4), { raw: true, fill: S.ear, w: W, in: c => blob(c, oval(20, 42, 17, 26), S.deep) });
        curl(ctx, 6, 16, 5.5, '#6a3b22'); curl(ctx, 12, 36, 6, '#6a3b22');
      });
      ctx.restore();
    }
    return;
  }
  if (front) return;
  const E = { // 根部、旋轉基準、輪廓（右耳，向上為負）
    mochi: { x: 34, y: -26, r: 0.3, pts: [[-19, 8], [-13, -26], [0, -56], [8, -60], [16, -48], [23, -18], [20, 12]], inn: [[-9, 4], [-5, -22], [5, -44], [13, -20], [12, 6]] },
    awoo: { x: 29, y: -32, r: 0.14, pts: [[-17, 6], [-10, -24], [3, -52, 1], [15, -26], [20, 10]], inn: [[-8, 4], [-3, -20], [4, -36, 1], [10, -16], [11, 6]] },
    chili: { x: 40, y: -22, r: 0.82, pts: [[-24, 4], [-23, -30], [-8, -60], [4, -71], [17, -54], [25, -22], [22, 8]], inn: [[-14, 2], [-13, -28], [-2, -52], [6, -56], [15, -28], [13, 4]] },
    sugar: { x: 29, y: -30, r: 0.24, pts: [[-14, 6], [-10, -22], [1, -53, 1], [13, -28], [18, 10]], inn: [[-6, 2], [-3, -20], [2, -37], [8, -16], [9, 4]] },
  }[id];
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(s * E.x, E.y); ctx.scale(s * sq, sq); ctx.rotate(E.r - e * 0.22 + (e < 0 ? -e * 0.55 : 0) + Math.sin(t * 2 + s * 2) * 0.015);
    if (cone && s > 0) ctx.transform(1, 0, -0.35, 1, 0, 0);
    let pts = E.pts;
    if (id === 'sugar' && s < 0) pts = [[-14, 6], [-10, -22], [1, -53, 1], [6, -42], [2, -33, 1], [12, -27, 1], [14, -18], [18, 10]]; // 左耳缺一角
    layer(ctx, 'ear' + id + (id === 'sugar' ? s : '') + bk, -34, -82, 72, 104, ctx => shape(ctx, pts, { fill: S.ear, w: W, in: c => { if (!back) blob(c, E.inn, S.earIn); if (id === 'mochi' || id === 'chili') blob(c, [[8, 10], [16, -30], [28, -30], [28, 12]], S.shade); if (id === 'chili') blob(c, oval(2, -66, 16, 13), S.mark); } }));
    ctx.restore();
  }
}

function headPaint(c, id, S) {
  // 右下的陰影色塊，手繪感的來源之一
  const sh = [[62, -30], [44, 6], [22, 34], [-20, 44], [-40, 52], [20, 66], [80, 50]];
  if (id === 'yuan') { blob(c, [[66, -10], [50, 14], [28, 38], [-20, 47], [-40, 56], [20, 70], [80, 50]], S.shade); hatch(c, 40, -20, 4, 12, 7, 0.9, S.deep); }
  if (id === 'mochi') {
    blob(c, sh, S.shade); hatch(c, -50, -8, 3, 11, 6, -0.9, S.shade, 2.2);
    blob(c, [[-5, -46], [-6, -22], [-16, 2], [-48, 18], [-58, 34], [-40, 56], [0, 60], [42, 56], [60, 34], [48, 18], [16, 2], [7, -22], [6, -46]], S.mark);
    blob(c, [[66, 26], [42, 38], [10, 47], [20, 60], [70, 50]], '#ecd6b8');
  }
  if (id === 'awoo') {
    blob(c, [[0, -14, 1], [-9, -28], [-24, -33], [-38, -20], [-42, 2], [-70, 12], [-72, 50], [0, 70], [72, 50], [70, 12], [42, 2], [38, -20], [24, -33], [9, -28]], S.mark);
    blob(c, [[72, 18], [50, 26], [28, 44], [0, 52], [20, 66], [76, 54]], '#d9dbe0');
  }
  if (id === 'chili') {
    blob(c, sh, S.shade);
    blob(c, [[-62, -30], [-40, -50], [-14, -36], [-8, -8], [-22, 20], [-48, 22], [-64, 4]], S.mark);
    blob(c, [[0, 4], [20, 16], [22, 36], [0, 52], [-22, 36], [-20, 16]], S.muzzle);
    blob(c, oval(33, -36, 9, 6, 3, 0.15, 10, 0.4), S.mark);
  }
  if (id === 'sugar') {
    blob(c, [[56, -20], [38, 4], [24, 34], [0, 50], [30, 66], [64, 30]], S.shade);
    for (const s of [-1, 1]) blob(c, [[s * 52, 2], [s * 32, 10], [s * 13, 13], [s * 10, 30], [s * 14, 60], [s * 40, 46]], S.mark);
    blob(c, [[-14, 36], [0, 42], [14, 36], [16, 62], [-16, 62]], S.mark);
    blob(c, [[-34, -34], [-14, -39], [-20, -30], [-38, -20]], '#6d6368');
  }
  if (id === 'dou') blob(c, [[0, 6], [21, 14], [26, 34], [0, 56], [-26, 34], [-21, 14]], S.muzzle);
}

export function head(ctx, id, S, m, a) {
  const { t, bark, seed } = a, W = 5.2;
  const e = lerp(m.ear || 0, 0.7, bark * 0.7) + Math.sin(t * 40) * 0.1 * bark;
  const turn = m.turn || 0;
  ears(ctx, id, S, e, a.cone, t, false);
  const gape = m.mouth === 'gape' && !bark;
  const open = gape ? 0.62 : bark; // 嘴巴開合
  const howl = S.howl && bark > 0;
  if (open > 0) jaw(ctx, id, S, open, gape || howl, W);
  if (id === 'yuan') cowlick(ctx, m, e, t);
  layer(ctx, 'head' + id, -76, -86, 152, 146, ctx => {
    shape(ctx, HEAD[id], { fill: S.fur, w: W, seed, in: c => headPaint(c, id, S) });
    if (id === 'dou') {
      shape(ctx, cloud(0, -45, 40, 27, 11, 21, 0.18, 0.2), { raw: true, fill: S.fur, w: W, in: c => { blob(c, oval(14, -26, 36, 14), S.shade); } });
      curl(ctx, -17, -50, 7, S.deep); curl(ctx, 12, -58, 7, S.deep); curl(ctx, 24, -40, 5, S.deep);
      bow(ctx, 18, -66, 1, S.collar);
    }
    if (id === 'awoo') { line(ctx, [[-7, -47], [-3, -36]], 3, S.deep); line(ctx, [[7, -47], [3, -36]], 3, S.deep); }
  });

  ctx.save(); ctx.translate(turn, 0);
  if (id !== 'yuan') blob(ctx, [[0, S.my - 24], [19, S.my - 16], [24, S.my], [12, S.my + 8], [-12, S.my + 8], [-24, S.my], [-19, S.my - 16]].map(([x, y]) => [x * (id === 'chili' ? 0.72 : 0.9), y]), id === 'sugar' ? S.fur : S.muzzle);
  eyes(ctx, id, S, m, a);
  mouth(ctx, id, S, m, a, open, gape, howl);
  crumbBits(ctx, a.crumbs, S.my + (open > 0 ? 2 + open * 8 : 0), S, open);
  ctx.restore();
  ears(ctx, id, S, e, a.cone, t, true);
  if (a.crown) crown(ctx, id, clamp(a.crown), t);
  effects(ctx, S, m, a);
}
// 歪皇冠。k 0..1 從天上掉下來、彈一下
const CROWN_Y = { yuan: -50, mochi: -43, awoo: -49, chili: -47, sugar: -43, dou: -68 };
function crown(ctx, id, k, t) {
  const fall = k < 0.6 ? 1 - (k / 0.6) ** 2 : Math.sin((k - 0.6) / 0.4 * Math.PI) * 0.1;
  ctx.save(); ctx.translate(5, CROWN_Y[id] - fall * 150); ctx.rotate(0.24 + fall * 0.8 + Math.sin(t * 5) * 0.02); ctx.scale(1.12, 1.12);
  shape(ctx, [[-23, 3, 1], [-29, -25, 1], [-14, -12, 1], [0, -33, 1], [14, -12, 1], [29, -25, 1], [23, 3, 1], [0, 7]], { fill: '#ffcf24', w: 4.6, in: c => { blob(c, [[6, -34], [34, -30], [30, 10], [2, 10]], '#f0a51f'); blob(c, [[-30, -4], [0, -1], [30, -4], [30, 12], [-30, 12]], '#e23b3b'); } });
  line(ctx, [[-24, -5], [0, -2], [24, -5]], 3); for (const [x, y] of [[-29, -26], [0, -34], [29, -26]]) shape(ctx, oval(x, y, 4.6, 4.6, 2), { fill: '#fff6d8', w: 2.8 }); for (const x of [-12, 0, 12]) dot(ctx, x, 1.6, 2.3, '#fff6d8');
  ctx.restore();
}
// 冤冤的呆毛：跟著心情垮掉、炸開、打結
function cowlick(ctx, m, e, t) {
  const sw = Math.sin(t * 2.2) * 1.5, k = m.mouth;
  const p = k === 'gape' ? [[0, -44], [1, -60], [0, -76]] : k === 'grit' ? [[0, -44], [7, -54, 1], [-5, -60, 1], [8, -70]] : k === 'wobble' || k === 'sleep' ? [[0, -44], [3, -56], [15, -59], [23, -50 + sw * 0.5]] : [[0, -44], [-3, -58], [7, -68], [18 + sw, -62], [15 + sw, -54]];
  line(ctx, p, 7, INK, 1, 0.4); line(ctx, [[-8, -44], [-13, -54], [-10, -60]], 5.4, INK, 1, 0.4);
}
export function bow(ctx, x, y, k, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(0.22); ctx.scale(k, k);
  for (const s of [-1, 1]) shape(ctx, [[0, -1], [s * 9, -11], [s * 20, -10], [s * 18, 1], [s * 20, 10], [s * 9, 9]], { fill: color, w: 3.6, in: c => blob(c, [[s * 3, 2], [s * 20, 2], [s * 20, 12], [s * 4, 12]], '#6f47a6') });
  shape(ctx, oval(0, 0, 5.5, 6.5, 2), { fill: '#a684d8', w: 3.2 });
  ctx.restore();
}

function eyes(ctx, id, S, m, a) {
  const { t, bark, look } = a, E = S.eye;
  // 眨眼：壓扁 → 一條彎彎的眼皮線＋睫毛 → 壓扁，全程約 0.13 秒
  const bt = (3.7 - (t + a.seed * 1.37) % 3.7), blink = m.shut || bark || m.mouth === 'gape' || m.mouth === 'hold' || a.still || bt > 0.13 ? 0 : bt > 0.1 || bt < 0.03 ? 1 : 2, L0 = S.cool ? '#171013' : INK;
  const shutBark = bark > 0.42 && !S.cool;
  const g = (m.grow || 1) * (S.cool ? Math.min(1.12, m.grow || 1) : 1);
  const by = E.y - bark * 5;
  for (const s of [-1, 1]) {
    const big = s < 0 ? E.asym : 1, rx = E.rx * g * big, ry = E.ry * g * big * (blink === 1 ? 0.5 : 1), x = s * E.x * (g > 1.2 ? 1.06 : 1), y = by;
    if (m.shut === 'sleep') { line(ctx, [[x - rx * 0.9, y + 2], [x, y + 8], [x + rx * 0.9, y + 1]], 5, S.line === INK ? INK : '#171013'); if (S.lash) lashes(ctx, x, y + 3, rx, 6, s, true); }
    else if (m.shut === 'joy') { line(ctx, [[x - rx * 0.95, y + 5], [x - rx * 0.42, y - 5.5], [x + rx * 0.42, y - 5.5], [x + rx * 0.95, y + 5]], 6, L0, 0.6, 0.6); if (S.lash) lashes(ctx, x, y - 2, rx, ry * 0.6, s, false); }
    else if (blink === 2) { // 閉上的那一瞬間
      line(ctx, [[x - rx * 0.95, y - 1], [x - rx * 0.4, y + 5.5], [x + rx * 0.4, y + 5.5], [x + rx * 0.95, y - 1]], 5.2, L0, 0.55, 0.55);
      for (const [q, dy] of [[0.35, 6], [0.78, 3.4]]) line(ctx, [[x + s * rx * q, y + dy], [x + s * (rx * q + 3.4), y + dy + 5.4]], 3, L0, 0.9, 0.3);
    }
    else if (shutBark && S.howl) line(ctx, [[x - rx, y + 1], [x - rx * 0.5, y + 9], [x + rx * 0.5, y + 9], [x + rx, y + 1]], 5.6, INK, 0.6, 0.6); // 阿嗚：陶醉地嚎
    else if (shutBark) { // > <
      line(ctx, [[x - s * -rx * 0.75, y - 9], [x - s * rx * 0.55, y + 1, 1], [x + s * rx * 0.8, y + 9]], 6, S.cool ? '#171013' : INK, 0.6, 0.6);
    } else {
      shape(ctx, oval(x, y, rx, ry, a.seed + s, 0.025, 12), { fill: '#fffef9', w: 4 });
      // 瞳孔
      const cool = S.cool ? Math.min(m.p, 0.62) : m.p, pr = Math.min(rx, ry) * cool;
      const jig = m.mouth === 'gape' || m.mouth === 'hold' ? Math.sin(t * 37 + s) * 1.2 : 0;
      const lx = clamp(look ? look.x : m.lx || 0, -1, 1), ly = clamp(look ? look.y : m.ly || 0, -1, 1);
      const px = x + lx * (rx - pr - 1.5) + jig, py = y + ly * (ry - pr - 1.5) + (m.lid > 0.3 && !look ? ry * 0.18 : 0);
      const iris = s > 0 && S.iris2 ? S.iris2 : S.iris;
      if (m.p > 0.3) { dot(ctx, px, py, pr, INK, pr * 1.06); dot(ctx, px, py, pr * 0.84, iris); dot(ctx, px, py, pr * (S.iris2 ? 0.46 : 0.6), '#1c1316'); dot(ctx, px - pr * 0.34, py - pr * 0.38, pr * 0.3, '#fff'); if (m.shine) { dot(ctx, px + pr * 0.36, py + pr * 0.34, pr * 0.2, '#fff'); dot(ctx, px + pr * 0.1, py - pr * 0.62, pr * 0.1, '#fff'); } }
      else dot(ctx, px, py, pr, '#1c1316');
      // 眼皮：沿眼框切一塊
      let lid = Math.max(m.lid || 0, S.cool && !m.shine && m.mouth !== 'gape' && m.mouth !== 'hold' ? 0.36 : 0);
      let la = m.la || 0;
      if (S.wrong && !m.proud && m.mouth !== 'gape' && m.mouth !== 'hold') { lid = Math.max(lid * 0.85, m.shine && !m.tears ? 0.1 : 0.2); la = la > 0 ? 0.12 : -0.36; }
      if (lid > 0.02) lidCut(ctx, x, y, rx, ry, lid, la * -s, lidColor(id, S, s), false);
      const lb = Math.max(m.lb || 0, m.tears ? 0.14 : 0);
      if (lb) lidCut(ctx, x, y, rx, ry, lb, 0, lidColor(id, S, s), true);
      if (S.lash && lid < 0.9) lashes(ctx, x, y - ry + 2 * ry * Math.min(lid, 0.4), rx, ry, s, false);
      if (m.tears) blob(ctx, [[x - rx * 0.8, y + ry * 0.45], [x, y + ry * 0.62], [x + rx * 0.8, y + ry * 0.45], [x + rx * 0.5, y + ry * 0.95], [x - rx * 0.5, y + ry * 0.95]], '#8fd2ee');
    }
    // 眉毛
    const B = S.brow, lift = m.lift ? (s > 0 ? -9 : 3) : 0;
    let ang = m.brow || 0;
    if (B.fix && m.proud) ang = m.shut ? 0.2 : 0.42; else if (B.fix) ang = Math.min(B.fix + (ang > 0 ? 0.1 : ang * 0.35), -0.3); // 冤冤：再兇也是八字眉
    if (bark && !B.fix) ang = lerp(ang, S.cool ? 0.1 : 0.4, bark);
    const gy = (g - 1) * E.ry, y0 = B.y + (m.by || 0) * (B.fix ? 0.7 : 1) - gy * 0.8 + lift - bark * 6, x0 = s * (E.x + 1);
    const c = Math.cos(ang), n = Math.sin(ang), L = B.len / 2;
    const tw = B.fix && (a.mood === 'sad' || a.mood === 'innocent') ? Math.sin(t * 9 + s) * 0.7 : 0;
    const inn = [x0 - s * L * c, y0 + n * L + tw], out = [x0 + s * L * c, y0 - n * L];
    const mid = [x0, y0 - (id === 'sugar' ? 1 : 3.4)];
    if (id === 'sugar') { blob(ctx, oval(x0, y0, 8, 5.4, 3, 0.08, 10, -s * ang * 0.9), B.color); }
    else {
      if (B.ink) line(ctx, [inn, mid, out], B.w + 4.4, INK, 0.5, 0.35);
      line(ctx, [inn, mid, out], B.w, B.color, 0.72, 0.4);
    }
  }
  if (m.mouth === 'grit' || (bark > 0.3 && !S.cool)) { line(ctx, [[-4, E.y - 10], [-2, E.y - 4]], 2.8, S.cool ? '#171013' : INK); line(ctx, [[5, E.y - 10], [3, E.y - 4]], 2.8, S.cool ? '#171013' : INK); }
}
function lidColor(id, S, s) { return id === 'chili' && s < 0 ? '#8f5232' : S.lid; }
function lashes(ctx, x, y, rx, ry, s, down) {
  for (const [k, l] of [[0.55, 8], [0.85, 9], [1.08, 7]]) { const d = down ? 1 : -1; line(ctx, [[x + s * rx * k * 0.92, y + (down ? 4 - k * 2 : k * k * 6)], [x + s * (rx * k + 5), y + (down ? 4 - k * 2 : k * k * 6) + d * l * 0.7]], 3.4, INK, 0.9, 0.3); }
}
function lidCut(ctx, x, y, rx, ry, k, rot, color, bottom) {
  k = clamp(k, 0, 1);
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); if (bottom) ctx.scale(1, -1);
  const yy = -1 + 2 * k, a = Math.asin(clamp(yy, -1, 1));
  ctx.beginPath(); ctx.ellipse(0, 0, rx * 1.02, ry * 1.02, 0, Math.PI - a, TAU + a); ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  const hw = Math.cos(a) * rx;
  ctx.restore();
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); if (bottom) ctx.scale(1, -1);
  const f = []; for (let i = 0; i <= 14; i++) { const g = Math.PI - a + (i / 14) * (Math.PI + 2 * a); f.push(Math.cos(g) * rx, Math.sin(g) * ry); }
  inkOpen(ctx, f, 4, INK, 0.8, 0.8);
  if (hw > 2) line(ctx, [[-hw - 1, yy * ry], [0, yy * ry + (bottom ? 1 : 1.5)], [hw + 1, yy * ry]], bottom ? 3 : 4.6, INK, 0.8, 0.8);
  ctx.restore();
}

function jaw(ctx, id, S, b, tall, W) {
  const k = S.bark, H = (16 + 50 * b * k) * (tall ? 1.08 : 1), w = tall ? 19 + 9 * b : 22 + 17 * b * k, y = S.my;
  const col = id === 'sugar' || id === 'mochi' || id === 'awoo' || id === 'chili' ? S.muzzle : id === 'dou' ? S.muzzle : S.fur;
  shape(ctx, [[-w - 9, y - 8], [-w - 8, y + H * 0.55], [-w * 0.55, y + H + 7], [0, y + H + 11], [w * 0.55, y + H + 7], [w + 8, y + H * 0.55], [w + 9, y - 8]], { fill: col, w: W, in: c => blob(c, [[w + 14, y], [w * 0.5, y + H + 4], [-w * 0.5, y + H + 8], [0, y + H + 20], [w + 20, y + H]], id === 'awoo' ? '#d9dbe0' : S.shade) });
}

function mouth(ctx, id, S, m, a, open, gape, howl) {
  const y = S.my, t = a.t, L = S.cool ? '#171013' : INK, nr = S.nr;
  const up = open * 7, ny = y - 11 - up;
  // 嘴套（吻部）
  const mw = { yuan: 25, mochi: 22, awoo: 24, chili: 17, sugar: 21, dou: 20 }[id];
  const drawMuzzle = () => blob(ctx, [[0, y - 10 - up], [mw * 0.5, y - 9 - up], [mw * 1.0, y - 1 - up * 0.5], [mw * 0.72, y + 9 - up * 0.3], [0, y + 5 - up * 0.4], [-mw * 0.72, y + 9 - up * 0.3], [-mw * 1.0, y - 1 - up * 0.5], [-mw * 0.5, y - 9 - up]], id === 'sugar' ? S.fur : S.muzzle);
  if (open > 0) {
    const k = S.bark, H = (16 + 50 * open * k) * (gape || howl ? 1.05 : 1), w = gape || howl ? 15 + 9 * open : 19 + 17 * open * k;
    const top = y - 2 - up * 0.4;
    const pts = [[-w, top + 2], [-w * 0.45, top + 5], [0, top], [w * 0.45, top + 5], [w, top + 2], [w * 0.98, top + H * 0.6], [w * 0.5, top + H], [0, top + H + 2], [-w * 0.5, top + H], [-w * 0.98, top + H * 0.6]];
    shape(ctx, pts, { fill: '#6e1f2c', w: 4.6, in: c => {
      blob(c, oval(0, top + H * 0.34, w * 0.6, H * 0.3), '#43101a');
      if (H > 26 && !gape) { // 小舌頭（懸雍垂），越大聲抖越兇
        const q = Math.sin(t * 50) * 2 * open; limb(c, [[0, top], [q * 0.5, top + H * 0.16], [q, top + H * 0.28]], [3, 3, 4.4], { fill: '#e2707a', w: 2.6 });
      }
      const tg = Math.sin(t * 24) * 3 * open;
      shape(c, [[-w * 0.72, top + H * 1.1], [-w * 0.62, top + H * 0.72], [-w * 0.2, top + H * 0.6 + tg * 0.4], [0, top + H * 0.66], [w * 0.2, top + H * 0.6 - tg * 0.4], [w * 0.62, top + H * 0.72], [w * 0.72, top + H * 1.1]], { fill: '#f08a8c', w: 3 });
      line(c, [[0, top + H * 0.72], [0, top + H]], 2.6, '#c9565f');
    } });
    if (!howl) for (const s of [-1, 1]) { // 牙
      const th = gape ? 6 : 9 + 5 * open;
      shape(ctx, [[s * w * 0.88, top + 2, 1], [s * w * 0.68, top + th + 3, 1], [s * w * 0.46, top + 4, 1]], { fill: '#fffdf4', w: 2.8 });
      if (!gape) shape(ctx, [[s * w * 0.8, top + H * 0.8, 1], [s * w * 0.66, top + H * 0.8 - th * 0.7, 1], [s * w * 0.46, top + H * 0.93, 1]], { fill: '#fffdf4', w: 2.6 });
    }
    drawMuzzle();
    line(ctx, [[-w - 3, top - 1], [-w * 0.45, top + 5], [0, top], [w * 0.45, top + 5], [w + 3, top - 1]], 4.6, L, 0.6, 0.6);
    if (open > 0.35 && !gape) spit(ctx, t, w, top + H * 0.5, open);
  } else {
    const c = (pts, w = 4.4) => line(ctx, pts, w, L);
    const blep = (x, y0, l) => { shape(ctx, [[x - 6, y0], [x - 7, y0 + l * 0.7], [x, y0 + l], [x + 7, y0 + l * 0.65], [x + 6, y0]], { fill: '#f08a8c', w: 3.2 }); line(ctx, [[x, y0 + 1], [x + 0.4, y0 + l * 0.55]], 2, '#c9565f'); };
    const kind = S.wrong && (m.mouth === 'w' || m.mouth === 'tiny') ? 'pout' : m.mouth;
    if (kind === 'w' || kind === 'tiny') {
      const q = kind === 'tiny' ? 0.62 : 1;
      if (S.blep) blep(4, y + 5, 14);
      c([[0, ny + 5], [0, y + 1]]);
      c([[-17 * q, y + 1], [-9 * q, y + 7 * q + 1], [0, y + 1, 1], [9 * q, y + 7 * q + 1], [17 * q, y + 1]], 4.6);
    } else if (kind === 'pout') { // 冤冤的平常臉：嘴角垮、下唇噘
      const q = m.mouth === 'tiny' ? 0.72 : 1;
      c([[0, ny + 6], [0, y + 3]]);
      c([[-16 * q, y + 12], [-9 * q, y + 5], [0, y + 3.5], [10 * q, y + 5], [18 * q, y + 13]], 5.2);
      c([[-5, y + 14], [1, y + 12.5], [7, y + 14.5]], 3.2);
    } else if (kind === 'wobble') {
      const q = Math.sin(t * 17) * 1.1;
      c([[0, ny + 5], [0, y]]);
      c([[-19, y + 13], [-12, y + 5 + q], [-6, y + 8 - q], [0, y + 4 + q], [6, y + 8 - q], [12, y + 5 + q], [19, y + 13]], 5);
      c([[-7, y + 17], [0, y + 15], [7, y + 17]], 3);
      if (S.blep) blep(4, y + 6, 11);
    } else if (kind === 'grit') {
      const gw = S.nr * 2.5 + 2, q = Math.sin(t * 38) * 0.6;
      shape(ctx, [[-gw, y + 1 + q], [-gw * 0.5, y - 3], [0, y - 1], [gw * 0.5, y - 3], [gw, y + 1 + q], [gw * 0.9, y + 14], [0, y + 12], [-gw * 0.9, y + 14]], { fill: '#fffdf4', w: 4.4 });
      line(ctx, [[-gw * 0.92, y + 7], [0, y + 5.5], [gw * 0.92, y + 7]], 2.8, L, 0.8, 0.8);
      for (const x of [-0.62, -0.3, 0, 0.3, 0.62]) line(ctx, [[x * gw, y - 1], [x * gw * 0.96, y + 12.4]], 2.4, L, 0.8, 0.8);
      for (const s of [-1, 1]) line(ctx, [[s * (gw + 3), y - 6], [s * (gw + 7), y + 2], [s * (gw + 4), y + 11]], 3, L);
    } else if (kind === 'hold') { // 咬著不放：門牙卡在贓物上，還往下掉渣
      const col = chewColors(a.chew), q = Math.sin(t * 43) * 0.5;
      shape(ctx, [[-20, y + 3, 1], [-8, y], [8, y], [21, y + 3, 1], [25, y + 15], [18, y + 25, 1], [11, y + 19, 1], [5, y + 31, 1], [-3, y + 21, 1], [-11, y + 27, 1], [-15, y + 17, 1], [-25, y + 16, 1]].map(([p, r, z]) => [p, r + q, z]), { fill: col[0], w: 4.4, in: g => { blob(g, [[4, y + 2], [30, y], [30, y + 34], [8, y + 34]], 'rgba(60,30,30,.16)'); if (col[2]) blob(g, oval(-9, y + 15, 5, 4, 2, 0.1), col[2]); } });
      c([[-24, y + 2], [-12, y + 6], [0, y + 1, 1], [12, y + 6], [24, y + 2]], 5);
      for (const s of [-1, 1]) shape(ctx, [[s * 10 - 4.4, y + 4, 1], [s * 10, y + 13, 1], [s * 10 + 4.4, y + 4, 1]], { fill: '#fffdf4', w: 2.8 });
      const p = t * 0.8 % 1; for (const [dx, o2] of [[-12, 0], [14, 0.5]]) { const v = (p + o2) % 1; ctx.save(); ctx.globalAlpha *= 1 - v; shape(ctx, [[dx - 3, y + 30 + v * 26, 1], [dx + 3, y + 28 + v * 26, 1], [dx + 1, y + 35 + v * 26, 1]], { fill: col[1] || col[0], w: 2.4, n: 2 }); ctx.restore(); }
    } else if (kind === 'grin') { // 咧嘴大笑
      const q = Math.sin(t * 13) * 0.8, W = S.nr * 1.5 + 11;
      shape(ctx, [[-W, y, 1], [-W * 0.5, y + 4], [0, y + 2], [W * 0.5, y + 4], [W, y, 1], [W * 0.82, y + 14 + q], [0, y + 24 + q], [-W * 0.82, y + 14 + q]], { fill: '#6e1f2c', w: 4.8, in: g => { shape(g, [[-W * 0.7, y + 26], [-W * 0.3, y + 14 + q], [W * 0.3, y + 14 + q], [W * 0.7, y + 26]], { fill: '#f08a8c', w: 3 }); blob(g, [[-W, y - 4], [W, y - 4], [W * 0.9, y + 6.5], [0, y + 8.5], [-W * 0.9, y + 6.5]], '#fffdf4'); line(g, [[-W * 0.9, y + 6.5], [0, y + 8.5], [W * 0.9, y + 6.5]], 2.4, L, 1, 1); } });
      for (const s of [-1, 1]) line(ctx, [[s * (W - 1), y - 5], [s * (W + 4), y - 1], [s * (W + 2), y + 4]], 4, L);
      for (const s of [-1, 1]) dot(ctx, s * (S.eye.x + 13), S.eye.y + 17, 6.5, 'rgba(240,120,110,.55)', 4.4);
    } else if (kind === 'puff') { // 鼓臉
      const q = Math.sin(t * 9) * 0.6;
      c([[0, ny + 5], [0, y + 1]]); c([[-10, y + 9], [-4, y + 4 + q], [3, y + 7 - q], [10, y + 3]], 5);
      for (const s of [-1, 1]) { const x = s * (S.eye.x + 11); dot(ctx, x, y - 1, 9, 'rgba(236,110,100,.42)', 7); line(ctx, [[x - s * 5, y + 9], [x + s * 5, y + 7], [x + s * 9, y - 2]], 3.2, L); }
    } else if (kind === 'whistle') {
      const q = 1 + Math.sin(t * 7) * 0.12;
      shape(ctx, oval(-9, y + 5, 5.4 * q, 6 * q, 2), { fill: '#6e1f2c', w: 4.2 });
      c([[4, y + 4], [10, y + 2]], 3);
      note(ctx, -62 - ((t * 16) % 18), y - 2 - ((t * 22) % 24), 1 - ((t % 1.1) / 1.1) * 0.3, L);
    } else if (kind === 'smirk') {
      if (S.blep) blep(10, y + 6, 11);
      c([[0, ny + 5], [0, y + 2]]);
      c([[-12, y + 4], [0, y + 7], [14, y + 3], [24, y - 9]], 5.4);
      c([[21, y - 13], [28, y - 9]], 3.4);
      shape(ctx, [[10, y + 5, 1], [13, y + 13, 1], [18, y + 1, 1]], { fill: '#fffdf4', w: 2.6 });
    } else if (kind === 'sleep') {
      c([[0, ny + 5], [0, y + 1]]);
      shape(ctx, [[-10, y + 3], [0, y], [11, y + 3], [7, y + 11 + Math.sin(t * 1.6) * 2], [-5, y + 11 + Math.sin(t * 1.6) * 2]], { fill: '#6e1f2c', w: 4 });
      blob(ctx, [[8, y + 6], [13, y + 9], [13, y + 20 + Math.sin(t * 1.6) * 3], [9, y + 22 + Math.sin(t * 1.6) * 3], [7, y + 12]], '#a9dcf0');
    }
  }
  // 鼻子
  shape(ctx, [[-nr * 1.12, ny - nr * 0.35], [-nr * 0.5, ny - nr * 0.78], [nr * 0.5, ny - nr * 0.78], [nr * 1.12, ny - nr * 0.35], [nr * 0.72, ny + nr * 0.38], [0, ny + nr * 0.78], [-nr * 0.72, ny + nr * 0.38]], { fill: S.nose, w: 2.6 });
  blob(ctx, oval(-nr * 0.4, ny - nr * 0.32, nr * 0.34, nr * 0.2, 1, 0.05, 8, -0.3), '#8d7f86');
  if (m.shut === 'sleep') { const r = 5 + (Math.sin(t * 1.6) + 1) * 5; dot(ctx, nr + r * 0.8, ny + 2 - r * 0.2, r + 1.6, INK); dot(ctx, nr + r * 0.8, ny + 2 - r * 0.2, r, '#d7eef6'); dot(ctx, nr + r * 0.5, ny - r * 0.4, r * 0.25, '#fff'); }
}
function note(ctx, x, y, a, c) {
  ctx.save(); ctx.globalAlpha *= clamp(a, 0, 1);
  dot(ctx, x - 3, y + 6, 4.4, c, 3.6); line(ctx, [[x + 0.6, y + 6], [x + 1, y - 8]], 3, c, 1, 1); line(ctx, [[x + 1, y - 8], [x + 8, y - 5], [x + 8, y]], 3.4, c, 1, 0.4);
  ctx.restore();
}
export function drop(ctx, x, y, r, rot = 0, fill = '#9fdcf5') {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  shape(ctx, [[0, -r * 1.7, 1], [r * 0.85, -r * 0.1], [r * 0.6, r * 0.85], [0, r * 1.1], [-r * 0.6, r * 0.85], [-r * 0.85, -r * 0.1]], { fill, w: 2.8 });
  dot(ctx, -r * 0.25, r * 0.25, r * 0.24, '#fff');
  ctx.restore();
}
function spit(ctx, t, w, y, b) {
  for (let i = 0; i < 6; i++) {
    const s = i % 2 ? 1 : -1, p = (t * 1.9 + i * 0.37) % 1, d = p * 46 * b;
    drop(ctx, s * (w * 0.7 + d), y - 8 + i * 5 - d * 0.35 + p * p * 34, (3 + hash(i) * 2.6) * (1 - p * 0.5), s * (1.1 + p), '#d9f1fa');
  }
}
function sweatDrops(ctx, t, n, x, y) {
  for (let i = 0; i < n; i++) { const p = (t * 0.9 + i * 0.41) % 1, s = i % 2 ? -1.35 : 1; drop(ctx, s * (x - 8 + p * 14), y - 8 + i * 6 + p * 26 - Math.sin(p * 3) * 10, 5.6 * (1 - p * 0.4), -s * 0.5); }
}

// 碎屑：白＝蓬鬆棉花團（左嘴角），褐＝有稜角的碎塊（右嘴角）。兩層外框，深淺毛色都看得見
export function crumbBits(ctx, crumbs, my, S, open = 0) {
  const has = c => crumbs && crumbs.includes(c), out = open * 14;
  if (has('white')) {
    const P = [[-37 - out, my - 6, 6.4], [-16 - out * 0.8, my + 15, 6.4], [-38 - out, my + 9, 5], [-27 - out, my + 4, 9.6]];
    P.forEach(([x, y, r], i) => shape(ctx, cloud(x, y, r * 1.18, r * 1.08, 6, i + 3, 0.2), { raw: true, fill: '#ffffff', w: 4.4, in: c => blob(c, oval(x + r * 0.4, y + r * 0.8, r, r * 0.6), '#d9d2ce') }));
    for (const [x, y] of [P[0], P[3]]) line(ctx, [[x - 3.4, y + 1], [x, y - 2.4], [x + 3.4, y + 1.4], [x + 1, y + 3.4]], 2, '#a99a8c');
  }
  if (has('brown')) {
    const P = [[37 + out, my - 5, 6], [17 + out * 0.8, my + 15, 6], [39 + out, my + 11, 4.8], [28 + out, my + 4, 9]];
    const poly = ([x, y, r], i, k) => { const p = []; for (let j = 0; j < 5; j++) { const a = j / 5 * TAU + i * 1.7, q = r * k * (0.82 + hash(i * 5 + j) * 0.4); p.push([x + Math.cos(a) * q, y + Math.sin(a) * q, 1]); } return p; };
    P.forEach((p, i) => blob(ctx, poly([p[0], p[1], p[2] + 3.6], i, 1), '#fff6e4', 2));
    P.forEach((p, i) => { shape(ctx, poly(p, i, 1), { fill: '#7b4a2a', w: 2.8, n: 2 }); dot(ctx, p[0] - p[2] * 0.25, p[1] - p[2] * 0.3, p[2] * 0.22, '#b67c4e'); });
  }
}

function effects(ctx, S, m, a) {
  const { t, bark } = a;
  if (S.wrong && !m.tears && !m.shut && !m.proud && !bark) { const q = Math.sin(t * 1.9) * 0.8; drop(ctx, S.eye.x + 11, S.eye.y + 17 + q, 5.6, -0.12); } // 永遠掛著的那一滴
  if (m.tears) for (const s of [-1, 1]) { const p = (t * 0.7 + (s > 0 ? 0.45 : 0)) % 1; drop(ctx, s * (S.eye.x + 5), S.eye.y + 16 + p * 34, 5.4 * (0.6 + p * 0.6)); }
  if (m.sweat) sweatDrops(ctx, t, m.sweat, 52, -30);
  if (m.steam) for (const s of [-1, 1]) { const p = (t * 1.3 + (s > 0 ? 0.5 : 0)) % 1; ctx.save(); ctx.globalAlpha *= 1 - p * 0.8; const x = s * (S.nr + 12 + p * 24), y = S.my - 6 + p * 5, r = 4 + p * 7; shape(ctx, cloud(x, y, r * 1.2, r, 5, 2, 0.3), { raw: true, fill: '#fff', w: 2.6 }); ctx.restore(); }
  if (m.bolt) for (let i = -2; i <= 2; i++) { const g = -Math.PI / 2 + i * 0.34, r = 70 + Math.sin(t * 30 + i) * 2; line(ctx, [[Math.cos(g) * r, Math.sin(g) * r + 4], [Math.cos(g) * (r + 15), Math.sin(g) * (r + 15) + 4]], 5); }
  if (m.zzz) for (let i = 0; i < 2; i++) { const p = (t * 0.35 + i * 0.5) % 1, x = 44 + p * 26, y = -38 - p * 36, r = 5 + p * 6; ctx.save(); ctx.globalAlpha *= Math.sin(p * Math.PI); line(ctx, [[x - r, y - r, 1], [x + r, y - r, 1], [x - r, y + r, 1], [x + r, y + r, 1]], 4, INK, 0.8, 0.8); ctx.restore(); }
  if (bark > 0.5) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const g = (i - 1) * 0.3 + 0.35, r = 74 + Math.sin(t * 40 + i) * 3; line(ctx, [[s * Math.cos(g) * r, Math.sin(g) * r], [s * Math.cos(g) * (r + 13 * bark), Math.sin(g) * (r + 13 * bark)]], 5 * bark); }
}

// ───────── 羞恥圈 ─────────
export function coneBack(ctx, t) { ctx.save(); ctx.rotate(Math.sin(t * 1.7) * 0.012); layer(ctx, 'coneB', -100, -100, 202, 182, conePaint); ctx.restore(); }
function conePaint(ctx) {
  const cy = -8, wob = 0;
  shape(ctx, [[0, cy - 84], [46, cy - 76 + wob], [80, cy - 44], [92, cy - 2], [82, cy + 42], [48, cy + 72], [0, cy + 80], [-46, cy + 73], [-80, cy + 44], [-90, cy], [-78, cy - 46], [-44, cy - 75]], { fill: '#e4eef0', w: 5.4, in: c => {
    blob(c, [[92, cy - 30], [60, cy + 30], [10, cy + 66], [-60, cy + 60], [0, cy + 100], [100, cy + 80]], '#c4d5da');
    blob(c, oval(0, cy + 6, 62, 56), '#cfdee2');
    for (let i = 0; i < 12; i++) { const g = i / 12 * TAU + 0.2; line(c, [[Math.cos(g) * 50, cy + 4 + Math.sin(g) * 46], [Math.cos(g) * 86, cy + Math.sin(g) * 80]], 2.4, '#a9bfc6', 0.9, 0.9); }
    blob(c, [[-70, cy - 40], [-52, cy - 62], [-44, cy - 56], [-60, cy - 34]], '#fbffff');
  } });
  // 內圈厚邊
  inkOpen(ctx, curve([[-83, cy - 18], [-74, cy - 42], [-44, cy - 68], [0, cy - 77], [42, cy - 70], [72, cy - 42], [84, cy - 6]], false), 2.6, '#8ba6af');
}
export function coneFront(ctx) {
  const cy = -8;
  // 接縫、扣子、還有一塊補過的膠帶：看得出不是第一次戴
  line(ctx, [[58, cy + 38], [70, cy + 58]], 3);
  for (const [x, y] of [[57, cy + 47], [64, cy + 57]]) { dot(ctx, x, y, 4.4, INK); dot(ctx, x, y, 2.4, '#d9412f'); }
  ctx.save(); ctx.translate(-66, cy + 40); ctx.rotate(0.8);
  for (const r of [0.5, -0.7]) { ctx.save(); ctx.rotate(r); shape(ctx, [[-14, -4.5, 1], [14, -5, 1], [15, 4, 1], [-13, 5, 1]], { fill: '#f3bd8a', w: 2.8, n: 3 }); ctx.restore(); }
  dot(ctx, -2, 0, 1, INK); dot(ctx, 2, 1, 1, INK);
  ctx.restore();
}
