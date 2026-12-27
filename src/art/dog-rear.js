// 自己的屁股：尾巴操作區用。從背後看，心虛的屁股、管不住的尾巴、偶爾回頭偷看你壓得怎樣。
// 畫布以 240×190 為單位、中心 (0,0)；size＝高度（190 單位），寬約 size*1.26。
import { SPEC } from './dog-spec.js';
import { HEAD, MOOD, bow, coneBack, coneFront, curl, drop, ears, head } from './dog-face.js';
import { INK, blob, clamp, cloud, deviceScale, dot, hatch, layer, limb, line, oval, pen, shape, withPen } from './pen.js';

const PIVOT = [0, 36], SWING = 1.02, LEAN = 0.15, FIT = 0.94;
const T = { // 尾巴：長度、各段半徑
  yuan: { l: 106, w: [13, 12.5, 11.5, 10, 7.5] }, mochi: { l: 74, w: [14, 23, 27, 22, 6] }, awoo: { l: 104, w: [14, 24, 29, 25, 6] },
  chili: { l: 108, w: [7.5, 6.6, 6, 5, 3.6] }, sugar: { l: 108, w: [11.5, 11, 9.6, 7.6, 3] }, dou: { l: 88, w: [7.5, 7, 7, 7] },
};
const BW = { yuan: 1, mochi: 1.24, awoo: 1.16, chili: 0.72, sugar: 0.92, dou: 0.9 };

// 尾巴根部與尖端在畫布上的位置，介面要畫安全區扇形或手指提示時對齊用
export function dogRearTail(dogId, cx, cy, size, tail = 0) {
  const u = size / 190 * FIT, v = clamp(tail, -1, 1), a = v * (SWING + LEAN), l = (T[dogId] || T.yuan).l * u, h = (93 - PIVOT[1]) * u;
  const x = cx + v * 5 * u + Math.sin(v * LEAN) * h, y = cy + 93 * size / 190 - Math.cos(v * LEAN) * h;
  return { x, y, len: l, angle: a, swing: SWING + LEAN, tipX: x + Math.sin(a) * l, tipY: y - Math.cos(a) * l };
}

export function drawDogRear(ctx, dogId, cx, cy, size, o = {}) {
  if (!SPEC[dogId]) dogId = 'yuan';
  const S = SPEC[dogId], id = dogId, t = o.t || 0, v = clamp(o.tail || 0, -1, 1), wild = Math.abs(v), force = o.force ?? 1, limp = force === 0, cone = o.cone ?? limp;
  const sweat = o.sweat === true ? 1 : clamp(o.sweat ?? (limp ? 0 : clamp((wild - 0.35) * 1.5) + (force > 1 ? 0.25 : 0)));
  ctx.save(); ctx.translate(cx, cy); ctx.scale(size / 190, size / 190);
  const u = deviceScale(ctx);
  withPen({ k: pen.k * clamp(Math.pow(170 / Math.max(40, size), 0.3), 0.85, 1.4), lod: u < 0.8 ? 0.5 : u < 1.6 ? 0.67 : 1 }, () => {
    // 忍得很用力：整隻發抖；尾巴甩出去時屁股被拖著歪過去，一隻腳離地
    const shake = limp ? 0 : 0.35 + wild * 1.6 + (force > 1 ? 0.35 : 0);
    ctx.translate(0, 93); ctx.scale(FIT, FIT); ctx.translate(Math.sin(t * 51) * shake + v * 5, 0); ctx.rotate(v * LEAN); ctx.scale(1 + wild * 0.03, 1 - wild * 0.05 + Math.sin(t * 2.6) * 0.008); ctx.translate(0, -93);
    shadow(ctx, 66 * BW[id]);
    headPart(ctx, id, S, t, v, wild, cone, o.peek, o.side);
    foot(ctx, id, S, -1, Math.max(0, v - 0.35) * 13); foot(ctx, id, S, 1, Math.max(0, -v - 0.35) * 13);
    layer(ctx, 'rear' + id, -98, -44, 196, 142, c => rump(c, id, S));
    // 屁股臉紅＋夾緊的線
    if (!limp && (wild > 0.3 || force > 1)) { const a = clamp(wild * 0.9 + (force > 1 ? 0.25 : 0)), w = BW[id]; ctx.save(); ctx.globalAlpha *= a * (id === 'sugar' ? 0.75 : 0.6); for (const s of [-1, 1]) blob(ctx, oval(s * 35 * w, 66, 12 * w, 7, s + 3, 0.05), '#ef6f6a'); ctx.restore(); for (const s of [-1, 1]) for (const k of [-1, 0, 1]) line(ctx, [[s * 35 * w + k * 6 - 2, 69], [s * 35 * w + k * 6 + 2, 62]], 2.2, '#c0433f'); }
    const q = wild * 2 + 1; for (const s of [-1, 1]) line(ctx, [[s * (7 + q), 53], [s * (12 + q), 50], [s * (17 + q), 51]], 2.8, S.cool ? '#171013' : INK);
    tail(ctx, id, S, t, v, wild, limp);
    if (sweat > 0.05) for (let i = 0; i < 2 + Math.round(sweat * 4); i++) { const p = (t * 1.15 + i * 0.37) % 1, s = i % 2 ? 1 : -1; drop(ctx, s * (54 * BW[id] + 8 + p * 24), 24 + (i % 3) * 13 - Math.sin(p * 3) * 16 + p * 16, (4.4 + sweat * 2.6) * (1 - p * 0.5), s * (0.5 + p * 0.5)); }
  });
  ctx.restore();
}
function shadow(ctx, rx) { ctx.beginPath(); ctx.ellipse(0, 91, rx + 14, 8, 0, 0, 7); ctx.fillStyle = 'rgba(70,35,30,.2)'; ctx.fill(); }

// 後腳：腳底朝後，看得到肉球
function foot(ctx, id, S, s, lift) {
  const w = BW[id], r = id === 'chili' ? 11 : id === 'awoo' ? 18 : 15.5, x = s * (50 * w + 3), y = 82 - lift, sock = id === 'sugar' || id === 'mochi' || id === 'awoo';
  ctx.save(); ctx.translate(x, y); ctx.rotate(s * (0.34 + lift * 0.04));
  shape(ctx, [[-r * 0.7, r * 0.5], [-r * 0.9, -r * 0.2], [-r * 0.55, -r * 0.9], [0, -r * 1.05], [r * 0.6, -r * 0.88], [r * 0.9, -r * 0.2], [r * 0.7, r * 0.55], [0, r * 0.75]], { fill: sock ? S.mark : id === 'dou' ? S.muzzle : S.fur, w: 4.4 });
  const pad = id === 'yuan' || id === 'mochi' || id === 'chili' ? '#e59a94' : '#3a2c30';
  dot(ctx, 0, r * 0.12, r * 0.42, pad, r * 0.34); for (const a of [-0.55, 0, 0.55]) dot(ctx, a * r, -r * (0.58 - Math.abs(a) * 0.3), r * 0.17, pad, r * 0.2);
  ctx.restore();
}

function rump(ctx, id, S) {
  const w = BW[id], W = 5, L = S.cool ? '#171013' : INK;
  // 背＋兩瓣屁股，正中間有一條很心虛的縫
  const body = [[0, -20], [-25 * w, -17], [-43 * w, 2], [-57 * w, 28], [-68 * w, 55], [-60 * w, 81], [-32 * w, 92], [-3, 86], [3, 86], [34 * w, 92], [62 * w, 80], [69 * w, 54], [58 * w, 27], [44 * w, 1], [26 * w, -17]];
  if (id === 'dou') {
    shape(ctx, body, { fill: S.muzzle, w: W, in: c => blob(c, [[20, -40], [60, 20], [70, 100], [10, 100], [40, 40]], '#c98d64') });
    for (const s of [-1, 1]) { shape(ctx, cloud(s * 32, 58, 33, 31, 11, 6 + s, 0.17), { raw: true, fill: S.fur, w: W, in: c => blob(c, oval(s * 32 + 9, 80, 32, 18), S.shade) }); curl(ctx, s * 38, 50, 7, S.deep); curl(ctx, s * 24, 72, 6, S.deep); }
    line(ctx, [[0, 44], [1.5, 64], [0, 86]], 4.4);
    shape(ctx, cloud(0, -8, 38, 19, 10, 8, 0.2), { raw: true, fill: S.fur, w: W, in: c => blob(c, oval(8, 4, 36, 10), S.shade) });
    return;
  }
  shape(ctx, body, { fill: S.fur, w: W, in: c => {
    blob(c, [[30 * w, -40], [80 * w, 20], [84 * w, 104], [18 * w, 104], [48 * w, 72], [44 * w, 24]], S.shade);
    if (id === 'mochi') { // 柯基的愛心屁股
      blob(c, [[0, 56, 1], [-14, 36], [-38, 34], [-56, 54], [-46, 78], [-22, 98], [0, 104], [22, 98], [46, 78], [56, 54], [38, 34], [14, 36]], S.mark); blob(c, [[60, 56], [44, 82], [16, 92], [20, 104], [70, 100]], '#ecd6b8');
    }
    if (id === 'awoo') { blob(c, [[0, 44, 1], [-18, 50], [-30, 62, 1], [-34, 72], [-46, 80, 1], [-46, 104], [46, 104], [46, 80, 1], [34, 72], [30, 62, 1], [18, 50]], S.mark); for (const s of [-1, 1]) { line(c, [[s * 30, 8], [s * 34, 18], [s * 32, 26]], 3.4, S.deep);  } }
    if (id === 'sugar') { blob(c, [[0, 40], [-16, 48], [-18, 70], [-8, 100], [8, 100], [18, 70], [16, 48]], S.mark); blob(c, [[-40, 8], [-28, -6], [-26, 6], [-42, 26]], '#6d6368'); }
    if (id === 'chili') { blob(c, oval(-24, 34, 13, 11, 3, 0.15), S.mark); blob(c, oval(20, -6, 9, 7, 5, 0.15), S.mark); blob(c, oval(34, 66, 8, 9, 2, 0.15), S.mark); }
    if (id === 'yuan') hatch(c, -50, 26, 5, 14, 7, 0.7, S.shade, 2.4);
  } });
  line(ctx, [[0, 44], [2, 64], [0, 87]], 5, L, 0.3, 0.8);
  for (const s of [-1, 1]) line(ctx, [[s * 30 * w, 91], [s * 44 * w, 88], [s * 54 * w, 78]], 3, L, 0.2, 0.3);
}

function tail(ctx, id, S, t, v, wild, limp) {
  const C = T[id], W = 5, pts = [[PIVOT[0], PIVOT[1] + 8]], seg = C.l / 5;
  let a = v * SWING * 0.72, x = PIVOT[0], y = PIVOT[1];
  const wob = limp ? 0 : Math.sin(t * 31) * (0.02 + wild * 0.05), bend = v * SWING * 0.14 + wob, own = id === 'sugar' ? -0.05 : id === 'awoo' ? 0.05 : 0;
  if (limp) { const q = C.l / 106; pts.length = 0; pts.push([0, 42], [16 * q, 46], [40 * q, 60], [66 * q, 78], [92 * q, 84], [112 * q, 82 + Math.sin(t * 1.4) * 1.5]); }
  else for (let i = 0; i < 5; i++) { x += Math.sin(a) * seg; y -= Math.cos(a) * seg; pts.push([x, y]); a += bend + (i > 2 ? own * 3 : 0); }
  if (!limp && wild > 0.6) { // 殘影線
    const g = v * SWING, s = -Math.sign(v); for (const [r, d] of [[0.72, 0.36], [0.95, 0.3], [0.84, 0.52]]) { const b = g + s * d, R = C.l * r; line(ctx, [[Math.sin(b - 0.1) * R, PIVOT[1] - Math.cos(b - 0.1) * R], [Math.sin(b) * R * 1.02, PIVOT[1] - Math.cos(b) * R * 1.02], [Math.sin(b + 0.1) * R, PIVOT[1] - Math.cos(b + 0.1) * R]], 2 + wild * 3); }
  }
  const e = pts[5], m = pts[4], mark = r => c => blob(c, oval(e[0], e[1], r, r, 3, 0.12), S.mark);
  if (id !== 'dou') dot(ctx, pts[0][0], pts[0][1] - 1, C.w[0] * 0.98, S.fur, C.w[0] * 0.7); // 根部圓頭，長在屁股上
  const shade = c => line(c, pts.map(p => [p[0] + C.w[1] * 0.75, p[1] + 4]), C.w[1] * 0.8, S.shade, 0.6, 0.4);
  if (id === 'dou') {
    dot(ctx, pts[0][0], pts[0][1], C.w[0], S.muzzle); limb(ctx, pts, C.w, { fill: S.muzzle, w: W, open: true });
    shape(ctx, cloud(e[0], e[1], 26, 24, 9, 5, 0.2, v * 0.5), { raw: true, fill: S.fur, w: W, in: c => blob(c, oval(e[0] + 7, e[1] + 13, 22, 14), S.shade) }); curl(ctx, e[0] - 6, e[1] - 4, 7, S.deep); curl(ctx, e[0] + 9, e[1] + 5, 5, S.deep);
  } else limb(ctx, pts, C.w, { fill: S.fur, w: W, open: true, in: c => { shade(c); mark({ yuan: 30, mochi: 24, awoo: 32, chili: 20, sugar: 24 }[id])(c); if (id === 'yuan') blob(c, oval(e[0] - 5, e[1] - 2, 3, 7, 2, 0.05), '#574e54'); } });
  if (!limp && wild > 0.86) for (const k of [-0.5, 0, 0.5]) { const g = Math.atan2(e[0] - m[0], m[1] - e[1]) + k, r = id === 'dou' || id === 'awoo' || id === 'mochi' ? 34 : 17; line(ctx, [[e[0] + Math.sin(g) * r, e[1] - Math.cos(g) * r], [e[0] + Math.sin(g) * (r + 10), e[1] - Math.cos(g) * (r + 10)]], 4); }
}

// 後腦勺 ↔ 回頭偷看。尾巴失控時一定回頭；平常每幾秒瞄一眼
function headPart(ctx, id, S, t, v, wild, cone, force, want) {
  const c = (t + id.length) % 5.4, auto = c < 0.22 ? c / 0.22 : c < 1.7 ? 1 : c < 1.92 ? (1.92 - c) / 0.22 : 0;
  const k = clamp(force != null ? +force : Math.max(auto, clamp((wild - 0.62) * 9))), face = k > 0.5;
  const side = want || (Math.sin(t * 0.58) > 0 ? 1 : -1), // 不跟著尾巴換邊，頭才不會左右亂跳
    sc = { yuan: 0.7, mochi: 0.62, awoo: 0.68, chili: 0.62, sugar: 0.68, dou: 0.66 }[id] * (S.fs || 1);
  ctx.save(); ctx.translate(side * k * 42, -37 - k * 4 + (id === 'dou' ? 4 : 0) + Math.sin(t * 2.6) * 0.8);
  ctx.rotate(side * k * 0.16); ctx.scale(sc * (0.6 + 0.4 * Math.abs(Math.cos(k * Math.PI))), sc);
  if (face) {
    const m = wild > 0.62 ? MOOD.shock : { ...MOOD.away, turn: -side * 7 };
    if (cone) { ctx.save(); ctx.scale(0.86, 0.86); coneBack(ctx, t); ctx.restore(); ctx.scale(0.86, 0.86); }
    head(ctx, id, S, m, { t, bark: 0, look: { x: -side * 0.95, y: 0.75 }, mood: 'away', crumbs: [], cone, amp: 0, seed: id.charCodeAt(0) });
    if (cone) coneFront(ctx);
  } else {
    ctx.scale(-1, 1); // 從背後看，左右耳要對調
    if (cone) { ears(ctx, id, S, 0.3, false, t, false, true); if (id === 'yuan' || id === 'dou') ears(ctx, id, S, 0.6, false, t, true, true); ctx.translate(0, 8); ctx.scale(0.72, 0.72); coneBack(ctx, t); shape(ctx, oval(0, 46, 30, 15, 3, 0.03), { fill: '#a9bfc6', w: 5 }); coneFront(ctx); }
    else {
      ears(ctx, id, S, 0.1 - wild * 0.6, false, t, false, true);
      layer(ctx, 'nape' + id, -78, -92, 156, 152, g => {
        shape(g, HEAD[id], { fill: S.fur, w: 5.6, in: q => {
          blob(q, [[-66, -10], [-48, 14], [-26, 38], [20, 47], [0, 70], [-80, 50]], S.shade);
          if (id === 'chili') blob(q, [[62, -30], [40, -50], [14, -36], [10, -6], [30, 16], [60, 14]], S.mark);
          if (id === 'awoo') { for (const s of [-1, 1]) blob(q, [[s * 70, 6], [s * 50, 12], [s * 42, 30], [s * 50, 60], [s * 80, 40]], S.mark); blob(q, [[-10, -50], [0, -20, 1], [10, -50]], S.deep); }
          if (id === 'mochi') hatch(q, 30, -20, 4, 13, 7, 0.9, S.shade, 2.6);
          if (id === 'sugar') blob(q, [[20, -36], [36, -26], [30, -18], [14, -30]], '#6d6368');
        } });
        if (id === 'dou') { shape(g, cloud(0, -30, 46, 42, 13, 21, 0.16, 0.2), { raw: true, fill: S.fur, w: 5.4, in: q => blob(q, oval(-12, 2, 42, 20), S.shade) }); curl(g, -17, -38, 8, S.deep); curl(g, 14, -46, 8, S.deep); curl(g, 4, -14, 7, S.deep); bow(g, 18, -66, 1, S.collar); }
      });
      if (id === 'yuan') { line(ctx, [[0, -44], [3, -58], [-7, -68], [-18 + Math.sin(t * 2.2) * 1.5, -62], [-15, -54]], 7, INK, 1, 0.4); }
      if (id === 'yuan' || id === 'dou') ears(ctx, id, S, 0.1 - wild * 0.6, false, t, true, true);
    }
  }
  ctx.restore();
}
