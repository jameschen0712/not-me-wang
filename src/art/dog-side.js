// 側面全身：拆家時在房間裡走動的狗。單位：scale=1 時中型犬約 95px 高，(px,py)＝四腳中心的地面點。
import { SPEC, chewColors } from './dog-spec.js';
import { MOOD, curl, drop, head as frontHead } from './dog-face.js';
import { INK, TAU, blob, clamp, cloud, curve, deviceScale, dot, hash, inkOpen, layer, lerp, limb, limbOutline, line, oval, pen, shape, trace, union, withPen } from './pen.js';

export function groundShadow(ctx, x, y, rx, ry) {
  if (pen.halo) return;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fillStyle = 'rgba(70,35,30,.2)'; ctx.fill();
}

// pose（蓋過 act）：
//   'busted'   被主人喊到：咬到一半整隻僵住。k 0..1＝慢慢轉頭看鏡頭的進度（不給＝已經轉過來），crumbColor 是嘴裡的贓物
//   'innocent' 裝沒事：坐好、眼神飄來飄去、吹口哨、冒一滴汗
export function drawDog(ctx, dogId, px, py, scale, o = {}) {
  if (!SPEC[dogId]) dogId = 'yuan';
  const S = SPEC[dogId], B = S.side, t = o.t || 0, inno = o.pose === 'innocent', busted = o.pose === 'busted', act = inno ? 'sit' : busted ? 'busted' : o.act || 'idle', dir = o.dir === -1 ? -1 : 1, bark = clamp(o.bark || 0);
  const seed = dogId.charCodeAt(0);
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(scale * dir, scale);
  const kk = clamp(Math.pow(1 / Math.max(0.2, scale), 0.35), 0.85, 1.5);
  const u = deviceScale(ctx);
  withPen({ k: pen.k * kk, lod: u < 1 ? 0.5 : u < 2.2 ? 0.67 : 1 }, () => {
    groundShadow(ctx, 0, 0, B.L * 0.62 + 14, 6 + B.T * 0.08);
    if (busted) ctx.translate(Math.sin(t * 58) * 0.7, 0); // 僵住，但整隻在抖
    if (dogId === 'chili' && act !== 'sleep') ctx.translate(Math.sin(t * 46) * 0.45, 0);
    const P = pose(dogId, B, act, t + hash(seed) * 3, bark);
    if (act === 'sleep') { sleeping(ctx, dogId, S, B, t, o); return; }
    sideTail(ctx, dogId, S, P, t);
    legs(ctx, dogId, S, B, P, true);
    torso(ctx, dogId, S, B, P);
    legs(ctx, dogId, S, B, P, false);
    if (act === 'sit') layer(ctx, 'haunch' + dogId, -B.L * 0.7, -B.T * 1.3 - 10, B.L * 1.3 + 20, B.T * 1.3 + 18, c => haunch(c, dogId, S, B));
    neckAndHead(ctx, dogId, S, B, P, act, t, bark, o);
    if (inno || busted) { const q = (t * (inno ? 0.55 : 0.9)) % 1; drop(ctx, P.head.x - B.r * 1.15, P.head.y - B.r * 0.7 + q * q * 26, B.r * 0.13 * (1 - q * 0.4), 0.3); }
    if (act === 'bite') debris(ctx, P, t, chewColors(o.crumbColor));
  });
  ctx.restore();
}

// 各種姿勢的骨架
function pose(id, B, act, t, bark) {
  const { L, leg, T } = B, top = -(leg + T);
  const P = { dy: 0, rot: 0, legs: [], head: {}, tail: {} };
  const back = -L / 2, front = L / 2;
  if (act === 'walk') {
    const ph = t * B.speed, st = Math.min(15, leg * 0.62 + 3), lift = Math.min(9, leg * 0.42);
    P.dy = -Math.abs(Math.sin(ph)) * (leg < 14 ? 3 : 2.4);
    P.rot = Math.sin(ph * 2) * 0.018;
    const f = (hx, off) => ({ hx, x: hx + Math.sin(ph + off) * st, y: -Math.max(0, Math.cos(ph + off)) * lift });
    P.legs = [f(front - 5, 0), f(back + 5, Math.PI * 0.92), f(front - 1, Math.PI), f(back + 11, Math.PI * 1.92)];
    P.head = { x: front + B.hx, y: top - B.hy + Math.sin(ph * 2 + 0.6) * 1.8, r: Math.sin(ph * 2) * 0.05 };
    P.tail = { a: -0.75 + Math.sin(ph) * 0.25 };
  } else if (act === 'bite') {
    const sh = Math.sin(t * 24), low = Math.min(leg * 0.62, 20);
    P.rot = 0.16 + low * 0.004; P.dy = low * 0.32; P.shake = sh;
    P.legs = [{ hx: front - 5, x: front + 9, y: 0 }, { hx: back + 5, x: back + 1, y: 0 }, { hx: front, x: front + 17, y: 0 }, { hx: back + 10, x: back + 9, y: 0 }];
    P.head = { x: front + B.hx + 7 + Math.abs(sh) * 1.5, y: top - B.hy + low + T * 0.36 + Math.cos(t * 24) * 1.6, r: 0.3 + sh * 0.3 };
    P.tail = { a: -0.35 + Math.sin(t * 20) * 0.4 };
  } else if (act === 'busted') {
    const low = Math.min(leg * 0.5, 16);
    P.rot = 0.13 + low * 0.003; P.dy = low * 0.32;
    P.legs = [{ hx: front - 5, x: front + 9, y: 0 }, { hx: back + 5, x: back + 1, y: 0 }, { hx: front, x: front + 17, y: 0 }, { hx: back + 10, x: back + 9, y: 0 }];
    P.head = { x: front + B.hx + 5, y: top - B.hy + low * 0.5 + T * 0.2, r: 0.12 };
    P.tail = { a: -0.05 }; // 尾巴直直僵在半空
  } else if (act === 'sit') {
    P.sit = true;
    P.legs = [{ hx: front * 0.42, x: front * 0.5, y: 0 }, null, { hx: front * 0.42 + 6, x: front * 0.5 + 8, y: 0 }, null];
    P.head = { x: front * 0.36 + B.hx * 0.62, y: top - T * 0.42 - B.hy * 0.72 + Math.sin(t * 2) * 0.6, r: -0.16 };
    P.tail = { a: -1.45 };
  } else {
    const br = Math.sin(t * 2.6);
    P.legs = [{ hx: front - 5, x: front - 4, y: 0 }, { hx: back + 5, x: back + 4, y: 0 }, { hx: front + 1, x: front + 4, y: 0 }, { hx: back + 11, x: back + 12, y: 0 }];
    P.dy = br * 0.5;
    P.head = { x: front + B.hx, y: top - B.hy + br * 0.8, r: Math.sin(t * 0.9) * 0.04 };
    P.tail = { a: -0.7 + Math.sin(t * 7) * 0.3 };
  }
  if (bark) { P.head.r -= bark * (id === 'awoo' ? 0.75 : 0.26); P.head.y -= bark * 3; if (id === 'awoo') P.head.x -= bark * 5; }
  return P;
}

const sockOf = id => id === 'sugar' || id === 'mochi' || id === 'awoo';

function legs(ctx, id, S, B, P, far) {
  const W = 3.8, top = -(B.leg + B.T * 0.42);
  // 陣列 0,1＝近側前後腳；2,3＝遠側
  for (const i of far ? [3, 2] : P.sit ? [0] : [1, 0]) {
    const l = P.legs[i]; if (!l) continue;
    const hind = i % 2 === 1, lw = B.lw * (far ? 0.92 : 1), hy = top + P.dy + (P.rot && !hind ? B.T * 0.16 : 0);
    const kx = (l.hx + l.x) / 2 + (hind ? -4.5 : 2) * (B.leg / 28), ky = (l.y - B.leg * 0.5) - (l.y < 0 ? 2 : 0);
    const col = far ? S.shade : id === 'dou' ? S.muzzle : S.fur;
    const spine = [[l.hx, hy], [l.hx * 0.6 + kx * 0.4, hy * 0.4 + ky * 0.6], [kx, ky], [l.x, l.y - lw * 0.55]];
    limb(ctx, spine, [lw * (hind ? 1.95 : 1.5), lw * 1.35, lw * 0.92, lw * 0.95], { fill: col, w: W, open: true, in: c => {
      if (sockOf(id)) blob(c, oval(l.x, l.y - lw * 0.4, lw * 2.4, id === 'sugar' ? B.leg * 0.44 : B.leg * 0.62, 2, 0.08), far ? tint(S.mark) : S.mark);
    } });
    const pc = sockOf(id) ? (far ? tint(S.mark) : S.mark) : id === 'dou' ? S.muzzle : col, r = lw * 1.25;
    shape(ctx, [[l.x - r * 0.8, l.y], [l.x - r * 0.8, l.y - r * 0.75], [l.x + r * 0.2, l.y - r * 1.05], [l.x + r * 1.25, l.y - r * 0.6], [l.x + r * 1.35, l.y]], { fill: pc, w: W * 0.95 });
    if (lw > 4) line(ctx, [[l.x + r * 0.66, l.y - r * 0.5], [l.x + r * 0.7, l.y - 0.5]], 2);
    if (id === 'dou') shape(ctx, cloud(l.x * 0.7 + kx * 0.3, l.y - 11, 9, 7.6, 7, i + 2, 0.22), { raw: true, fill: far ? S.shade : S.fur, w: W * 0.85 });
  }
}
const tint = c => ({ '#d9a05c': '#b57f41', '#fff6e4': '#e0ccae', '#fbfaf5': '#cfd3da' }[c] || c);

function torsoPts(id, B, P) {
  const { L, leg, T, chest, tuck } = B, h = L / 2;
  if (P.sit) {
    const t2 = leg + T;
    return [[-h * 0.7, -1], [-h * 0.92, -T * 0.42], [-h * 0.72, -T * 0.95], [-h * 0.25, -t2 * 0.88], [h * 0.12, -t2 * 1.16], [h * 0.5, -t2 * 1.2], [h * 0.74, -t2 * 0.86], [h * 0.66, -t2 * 0.55], [h * 0.42, -leg * 0.62], [h * 0.1, -5]];
  }
  const p = [[-h - 6, -leg - T * 0.55], [-h + 2, -leg - T * 0.97], [-h * 0.3, -leg - T * 0.93], [h * 0.45, -leg - T * 0.97], [h + 1, -leg - T * 1.04], [h + 10, -leg - T * 0.62], [h + 3, -leg - T * 0.1 + chest], [h * 0.35, -leg + chest * 0.5], [-h * 0.25, -leg - tuck], [-h + 5, -leg - T * 0.06]];
  const c = Math.cos(P.rot), s = Math.sin(P.rot), oy = -leg - T * 0.5;
  return p.map(([x, y]) => [x * c - (y - oy) * s, x * s + (y - oy) * c + oy + P.dy]);
}
function torso(ctx, id, S, B, P) {
  const w = B.L + 60, h = (B.leg + B.T) * 1.5 + 26, oy = -B.leg - B.T * 0.5;
  ctx.save();
  if (!P.sit) { ctx.translate(0, oy + P.dy); ctx.rotate(P.rot); ctx.translate(0, -oy); }
  layer(ctx, 'torso' + id + (P.sit ? 'S' : ''), -w / 2, -h + 12, w, h, c => torsoPaint(c, id, S, B, { sit: P.sit, rot: 0, dy: 0 }));
  ctx.restore();
}
function torsoPaint(ctx, id, S, B, P) {
  const pts = torsoPts(id, B, P), { L, leg, T } = B, h = L / 2, W = 4.2;
  const at = (x, y) => { const c = Math.cos(P.rot), s = Math.sin(P.rot), oy = -leg - T * 0.5; return P.sit ? [x, y] : [x * c - (y - oy) * s, x * s + (y - oy) * c + oy + P.dy]; };
  const map = a => a.map(([x, y, z]) => [...at(x, y), z]);
  if (id === 'dou') { // 剃過的腰 + 蓬鬆的胸與屁股
    if (!P.sit) {
      shape(ctx, pts, { fill: S.muzzle, w: W });
      const r = at(-h + 1, -leg - T * 0.56), c = at(h * 0.62, -leg - T * 0.58);
      shape(ctx, cloud(r[0], r[1], 15, 15, 8, 6, 0.18), { raw: true, fill: S.fur, w: W, in: x => blob(x, oval(r[0] + 5, r[1] + 11, 15, 9), S.shade) });
      shape(ctx, cloud(c[0], c[1], 22, 19.5, 11, 3, 0.16), { raw: true, fill: S.fur, w: W, in: x => blob(x, oval(c[0] + 6, c[1] + 14, 24, 12), S.shade) });
      curl(ctx, c[0] - 6, c[1] - 3, 4.5, S.deep, 2); curl(ctx, c[0] + 7, c[1] + 5, 4, S.deep, 2); curl(ctx, r[0], r[1], 4, S.deep, 2);
    } else {
      shape(ctx, pts, { fill: S.muzzle, w: W });
      shape(ctx, cloud(h * 0.36, -(leg + T) * 0.86, 18, 22, 11, 3, 0.16), { raw: true, fill: S.fur, w: W });
      curl(ctx, h * 0.3, -(leg + T) * 0.86, 5, S.deep, 2);
    }
    return;
  }
  shape(ctx, pts, { fill: S.fur, w: W, in: c => {
    if (P.sit) {
      blob(c, [[-h, 4], [-h * 0.3, -T * 0.3], [h * 0.3, -T * 0.5], [h * 0.5, 6]], S.shade);
      if (id === 'mochi' || id === 'awoo') blob(c, [[h * 0.95, -(leg + T) * 1.3], [h * 0.36, -(leg + T) * 1.1], [h * 0.4, -(leg + T) * 0.6], [h * 0.2, -4], [h, -4]], S.mark);
      if (id === 'sugar') blob(c, oval(h * 0.7, -(leg + T) * 0.8, 10, 12), S.mark);
      if (id === 'chili') blob(c, oval(-h * 0.4, -T * 0.8, 9, 7, 2, 0.15), S.mark);
      return;
    }
    blob(c, map([[-h - 10, -leg - T * 0.24], [-h * 0.3, -leg - T * 0.3], [h * 0.5, -leg - T * 0.14], [h + 14, -leg - T * 0.3], [h + 10, -leg + 14], [-h, -leg + 12]]), S.shade);
    if (id === 'mochi') { blob(c, map([[h * 0.42, -leg - T * 1.2], [h * 0.38, -leg - T * 0.7], [h * 0.62, -leg - T * 0.2], [h * 0.3, -leg + 8], [h + 20, -leg + 8], [h + 20, -leg - T]]), S.mark); blob(c, map([[-h - 12, -leg - T * 0.36], [-h + 6, -leg - T * 0.24], [-h + 4, -leg + 8], [-h - 12, -leg + 8]]), S.mark); }
    if (id === 'awoo') blob(c, map([[h + 14, -leg - T * 0.9], [h * 0.86, -leg - T * 0.6, 1], [h * 0.72, -leg - T * 0.34], [h * 0.45, -leg - T * 0.36, 1], [h * 0.2, -leg - T * 0.18], [-h * 0.2, -leg - T * 0.24, 1], [-h * 0.6, -leg - T * 0.1], [-h, -leg + 14], [h + 16, -leg + 14]]), S.mark);
    if (id === 'sugar') { blob(c, map([[h + 14, -leg - T * 0.7], [h * 0.92, -leg - T * 0.5], [h * 0.86, -leg], [h + 10, -leg + 10]]), S.mark); blob(c, map([[-h * 0.6, -leg - T * 0.84], [h * 0.2, -leg - T * 0.84], [h * 0.1, -leg - T * 0.74], [-h * 0.5, -leg - T * 0.72]]), '#6d6368'); }
    if (id === 'chili') { blob(c, map(oval(-h * 0.35, -leg - T * 0.86, 8.5, 6, 2, 0.15)), S.mark); blob(c, map(oval(h * 0.5, -leg - T * 0.5, 5, 4.4, 5, 0.15)), S.mark); }
  } });
}
function haunch(ctx, id, S, B) {
  const h = B.L / 2, x = -h * 0.34, r = B.T * 0.52 + B.leg * 0.12, sock = sockOf(id), W = 3.8;
  const fx = h * 0.16;
  shape(ctx, oval(fx, -B.lw * 0.75, B.lw * 2, B.lw * 0.85, 4, 0.05), { fill: sock ? S.mark : id === 'dou' ? S.muzzle : S.fur, w: W });
  if (id === 'dou') { shape(ctx, cloud(x, -r * 0.92, r, r * 0.9, 9, 6, 0.18), { raw: true, fill: S.fur, w: W }); curl(ctx, x, -r * 0.9, 5, S.deep, 2); return; }
  const f = shape(ctx, [[x - r, -r * 0.5], [x - r * 0.5, -r * 1.6], [x + r * 0.4, -r * 1.65], [x + r * 1.05, -r * 0.9], [x + r * 0.85, -r * 0.1], [x, 0], [x - r * 0.8, -1]], { fill: S.fur, w: 0, in: c => blob(c, [[x - r, 0], [x, -r * 0.4], [x + r * 1.2, -r * 0.6], [x + r, 4]], S.shade) });
  if (f && !pen.halo) line(ctx, [[x - r * 0.5, -r * 1.55], [x + r * 0.4, -r * 1.65], [x + r * 1.05, -r * 0.9], [x + r * 0.85, -r * 0.1], [x, 0], [x - r * 0.9, -1]], W, INK, 0.2, 0.8);
}

function sideTail(ctx, id, S, P, t) {
  const B = S.side, h = B.L / 2, W = 3.8;
  const c = Math.cos(P.rot), s = Math.sin(P.rot), oy = -B.leg - B.T * 0.5, x0 = -h - 1, y0 = -B.leg - B.T * 0.8;
  const bx = P.sit ? -h * 0.74 : x0 * c - (y0 - oy) * s, by = P.sit ? -6 : x0 * s + (y0 - oy) * c + oy + P.dy;
  const len = { yuan: 34, mochi: 17, awoo: 44, chili: 27, sugar: 42, dou: 26 }[id];
  const bend = { yuan: 0.24, mochi: 0.05, awoo: 0.62, chili: 0.12, sugar: 0.5, dou: 0.02 }[id];
  let a = P.tail.a, x = bx, y = by; const pts = [[bx + 5, by + 3]];
  for (let i = 0; i < 4; i++) { x += Math.sin(a) * len / 4; y -= Math.cos(a) * len / 4; pts.push([x, y]); a += bend * (P.sit ? 0.3 : 1); }
  const wd = { yuan: [5, 4.6, 4, 3], mochi: [6, 9.5, 9.5, 3], awoo: [6, 11, 13, 10, 3], chili: [3, 2.6, 2.3, 1.8], sugar: [4.6, 4.2, 3.4, 1.6], dou: [3.2, 3, 3] }[id];
  const e = pts[4];
  limb(ctx, pts, wd, { fill: id === 'dou' ? S.muzzle : S.fur, w: W, in: c2 => { const r = { yuan: 12, mochi: 10, awoo: 13, chili: 7, sugar: 8 }[id]; if (r) blob(c2, oval(e[0], e[1], r, r, 3, 0.1), S.mark); } });
  if (id === 'dou') shape(ctx, cloud(e[0], e[1], 10.5, 10, 7, 5, 0.22), { raw: true, fill: S.fur, w: W });
}

// ───────── 頭（側面，臉朝右，以 r=1 為單位）─────────
const SIDE = {
  yuan: [[-0.98, 0.05], [-0.78, -0.62], [-0.2, -0.98], [0.42, -0.88], [0.8, -0.5], [1.08, -0.22], [1.45, -0.14], [1.6, 0.14], [1.42, 0.46], [0.9, 0.7], [0.3, 0.86], [-0.4, 0.88], [-0.86, 0.6]],
  mochi: [[-1.05, 0.2], [-0.86, -0.5], [-0.3, -0.84], [0.35, -0.76], [0.74, -0.36], [1.12, -0.06], [1.5, 0.02], [1.6, 0.22], [1.32, 0.46], [0.82, 0.62], [0.35, 0.84], [-0.35, 0.92], [-0.92, 0.7]],
  awoo: [[-0.96, 0], [-0.76, -0.62], [-0.2, -0.92], [0.4, -0.84], [0.76, -0.42], [1.08, -0.16], [1.56, -0.08], [1.7, 0.16], [1.45, 0.44], [0.9, 0.6], [0.3, 0.72], [-0.14, 1.12, 1], [-0.42, 0.8], [-0.86, 1, 1], [-0.88, 0.5]],
  chili: [[-1.02, -0.1], [-0.82, -0.72], [-0.2, -1.04], [0.44, -0.92], [0.82, -0.44], [0.96, 0.06], [1.24, 0.2], [1.3, 0.42], [1.05, 0.6], [0.6, 0.72], [0, 0.78], [-0.62, 0.62]],
  sugar: [[-0.98, 0], [-0.76, -0.6], [-0.2, -0.86], [0.4, -0.74], [0.8, -0.36], [1.2, -0.18], [1.78, -0.04], [1.86, 0.18], [1.6, 0.4], [1, 0.56], [0.4, 0.78], [-0.4, 0.84], [-0.86, 0.54]],
  dou: [[-0.8, 0.1], [-0.6, -0.5], [0, -0.7], [0.5, -0.5], [0.78, -0.14], [1.2, 0.02], [1.72, 0.08], [1.8, 0.3], [1.5, 0.48], [0.9, 0.56], [0.3, 0.74], [-0.4, 0.7]],
};
const FACE = { // 近眼、遠眼、眼徑、鼻、嘴角
  yuan: { e: [0.3, -0.22], f: [0.82, -0.28], r: 0.25, n: [1.52, -0.04], m: [0.62, 0.42] },
  mochi: { e: [0.28, -0.14], f: [0.72, -0.18], r: 0.21, n: [1.52, 0.08], m: [0.6, 0.36] },
  awoo: { e: [0.32, -0.2], f: [0.77, -0.22], r: 0.21, n: [1.62, 0.02], m: [0.62, 0.36] },
  chili: { e: [0.22, -0.2], f: [0.76, -0.24], r: 0.33, n: [1.24, 0.26], m: [0.56, 0.46] },
  sugar: { e: [0.36, -0.16], f: [0.76, -0.16], r: 0.19, n: [1.8, 0.06], m: [0.7, 0.32] },
  dou: { e: [0.26, -0.02], f: [0.72, -0.08], r: 0.22, n: [1.74, 0.16], m: [0.66, 0.36] },
};

function sideEar(ctx, id, S, near, act, t, bark, cone) {
  const W = 0.155, col = near ? S.ear : S.shade, L = f => layer(ctx, 'sear' + id + near, -0.95, -1.75, 1.8, 3.5, f);
  const flap = act === 'walk' ? Math.sin(t * S.side.speed * 2) * 0.1 : act === 'bite' ? Math.sin(t * 24 + 1) * 0.3 : Math.sin(t * 2) * 0.02;
  ctx.save();
  if (id === 'yuan') {
    if (near) { ctx.translate(-0.3, -0.62); ctx.rotate(0.1 + flap * 1.6 + bark * 0.4); L(ctx => shape(ctx, [[0.2, -0.22], [-0.12, -0.28], [-0.4, -0.04], [-0.6, 0.5], [-0.62, 1.12], [-0.4, 1.3], [-0.16, 1.1], [0.02, 0.6], [0.14, 0.2]], { fill: S.mark, w: W, in: c => blob(c, [[-0.36, 0.06], [-0.5, 0.5], [-0.4, 0.62], [-0.2, 0.14]], '#4d454b') })); }
    else { ctx.translate(0.24, -0.78); ctx.rotate(-0.12 - flap); ctx.scale(0.82, 0.82); L(ctx => { shape(ctx, [[-0.3, 0.1], [-0.24, -0.5], [-0.02, -0.96], [0.2, -0.98], [0.38, -0.6], [0.36, 0.2]], { fill: S.fur, w: W * 1.15, in: c => blob(c, [[-0.08, 0], [-0.04, -0.5], [0.14, -0.56], [0.2, 0.1]], S.earIn) }); shape(ctx, [[-0.02, -0.94], [0.16, -1.06], [0.44, -0.8], [0.62, -0.42, 1], [0.34, -0.5], [0.16, -0.66]], { fill: S.shade, w: W * 1.1 }); }); }
  } else if (id === 'dou') {
    if (near) { ctx.translate(-0.56, -0.42); ctx.rotate(flap * 1.5 + 0.12); L(ctx => { shape(ctx, cloud(-0.02, 0.6, 0.38, 0.66, 9, 4, 0.2, 0.3), { raw: true, fill: S.ear, w: W, in: c => blob(c, oval(0.14, 0.9, 0.34, 0.5), S.deep) }); curl(ctx, -0.04, 0.4, 0.15, '#6a3b22', 0.09); }); }
  } else {
    const E = { mochi: { n: [-0.3, -0.6, -0.12], f: [0.32, -0.72, 0.14], p: [[-0.34, 0.2], [-0.26, -0.5], [-0.02, -1.08], [0.14, -1.1], [0.3, -0.5], [0.36, 0.1]] },
      awoo: { n: [-0.28, -0.62, -0.16], f: [0.26, -0.8, 0.12], p: [[-0.3, 0.2], [-0.22, -0.4], [0.04, -0.98, 1], [0.24, -0.44], [0.32, 0.12]] },
      chili: { n: [-0.44, -0.56, -0.5], f: [0.32, -0.86, 0.34], p: [[-0.4, 0.2], [-0.44, -0.6], [-0.14, -1.28], [0.1, -1.36], [0.34, -0.7], [0.36, 0.1]] },
      sugar: { n: [-0.24, -0.6, -0.1], f: [0.28, -0.72, 0.16], p: [[-0.28, 0.2], [-0.2, -0.42], [0.06, -1.04, 1], [0.24, -0.46], [0.32, 0.14]] } }[id];
    const q = near ? E.n : E.f, back = cone || act === 'bite' ? -0.4 : 0;
    ctx.translate(q[0], q[1]); ctx.rotate(q[2] + flap + back);
    L(ctx => shape(ctx, E.p, { fill: col, w: W, in: c => { blob(c, E.p.map(([x, y]) => [x * 0.55 + 0.06, y * 0.72 + 0.02]), S.earIn); if (id === 'chili') blob(c, oval(0, -1.3, 0.34, 0.26), S.mark); } }));
  }
  ctx.restore();
}

function neckAndHead(ctx, id, S, B, P, act, t, bark, o) {
  const H = P.head, r = B.r, cone = o.cone, W = 4.2 / r, F = FACE[id];
  // 脖子：填色蓋住身體的線，只留兩側墨線
  const nx = P.sit ? B.L * 0.18 : B.L * 0.36 - (P.rot ? 2 : 0), ny = P.sit ? -(B.leg + B.T) * 0.92 : -(B.leg + B.T * 0.56) + P.dy + (P.rot ? B.T * 0.28 : 0);
  const nw = r * (id === 'sugar' ? 0.5 : id === 'chili' ? 0.4 : id === 'dou' ? 0.38 : 0.56);
  if (id !== 'dou') {
    const nf = limb(ctx, [[nx, ny], [lerp(nx, H.x, 0.55), lerp(ny, H.y, 0.5) + 2], [H.x - r * 0.15, H.y + r * 0.2]], [nw * 1.15, nw * 1.12, nw], { fill: S.fur, w: 0, in: c => { if (id === 'mochi' || id === 'awoo') blob(c, [[nx + 8, ny + 30], [H.x - 3, H.y + r * 0.9], [H.x + r * 1.4, H.y + r * 0.6], [H.x + r * 1.4, ny + 40]], S.mark); else if (id !== 'sugar') blob(c, [[nx + 10, ny + 30], [H.x + 2, H.y + r * 0.8], [H.x + r * 1.4, H.y + r], [H.x + r * 1.4, ny + 40]], S.shade); } });
    // 只描露在身體外的兩側（單側 11 個取樣點，前 3 點在身體裡）
    if (!pen.halo) { const m = 11, n2 = nf.length / 2; inkOpen(ctx, nf.slice(8, m * 2), 4.2, INK, 0.1, 0.9); inkOpen(ctx, nf.slice((n2 - m) * 2, n2 * 2 - 4), 4.2, INK, 0.9, 0.1); }
    // 項圈
    const cx = lerp(nx, H.x, 0.62), cy = lerp(ny, H.y, 0.55) + r * 0.22, a = Math.atan2(H.y - ny, H.x - nx) + Math.PI / 2;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(a * 0.8);
    if (id === 'mochi') shape(ctx, [[-nw * 1.3, -4, 1], [0, 0], [nw * 1.35, -5, 1], [nw * 0.95, 13, 1], [0, 7]], { fill: S.collar, w: 3.4, in: c => { for (const [x, y] of [[-8, 2], [3, 5], [12, 3]]) dot(c, x, y, 1.8, '#fff6e4'); } });
    else shape(ctx, [[-nw * 1.2, -4], [0, -1], [nw * 1.2, -4], [nw * 1.25, 3], [0, 6.5], [-nw * 1.25, 3]], { fill: S.collar, w: 3.2 });
    if (id === 'yuan') shape(ctx, oval(nw * 0.7, 10, 5, 5, 2), { fill: '#f3bd3a', w: 2.6 });
    ctx.restore();
  }
  let bust = 0;
  if (act === 'busted') {
    const k = clamp(o.k ?? 1), v = clamp((k - 0.3) / 0.5), turn = v * v * (3 - 2 * v); bust = 1;
    if (turn > 0.5) { // 轉過來了：正面的臉，嘴裡還咬著
      const q = r / 50, sq = 0.62 + 0.38 * Math.sin((turn - 0.5) * Math.PI), look = clamp((k - 0.8) * 8);
      ctx.save(); ctx.translate(H.x - r * 0.1, H.y); ctx.rotate(0.12 * (1 - look) + 0.05); ctx.scale(q * sq, q);
      withPen({ k: pen.k * 0.62 / q * (0.8 + r / 150) }, () => frontHead(ctx, id, S, MOOD.busted, { t, bark: 0, look: { x: (1 - look) * 0.9, y: 0.1 * look }, mood: 'busted', crumbs: o.crumbs || [], cone: false, amp: 0, seed: id.charCodeAt(0), chew: o.crumbColor }));
      ctx.restore(); return;
    }
    ctx.save(); ctx.translate(H.x, H.y); ctx.scale(0.62 + 0.38 * Math.cos(turn * Math.PI), 1); ctx.translate(-H.x, -H.y);
  }
  ctx.save(); ctx.translate(H.x, H.y); ctx.rotate(H.r); ctx.scale(r, r);
  if (cone) layer(ctx, 'sconeB', 0.8, -2, 1.3, 4.1, c => sideCone(c, W, true));
  sideEar(ctx, id, S, false, act, t, bark, cone);
  // 下巴（叫或咬時打開）
  const open = act === 'bite' ? 0.14 + Math.abs(P.shake) * 0.1 : bust ? 0.2 : bark;
  if (open > 0.03) {
    const [mx, my] = F.m, tipx = F.n[0] - 0.08, a = open * 0.85 * (S.bark > 1 ? 1.2 : 1);
    const jx = mx + Math.cos(a) * (tipx - mx), jy = my + 0.12 + Math.sin(a) * (tipx - mx);
    const k = Math.hypot(jx - mx, jy - my), ux = (jx - mx) / k, uy = (jy - my) / k;
    shape(ctx, [[mx - 0.5, my + 0.1], [mx - 0.1, my + 0.5], [mx + ux * k * 0.6 - uy * 0.32, my + uy * k * 0.6 + ux * 0.3], [jx - uy * 0.16, jy + 0.16], [jx + 0.06, jy - 0.02], [mx + ux * k * 0.5, my + uy * k * 0.5]], { fill: id === 'yuan' ? S.fur : S.muzzle, w: W });
    const roof = F.n[1] + 0.36;
    shape(ctx, [[mx - 0.1, my, 1], [mx + (tipx - mx) * 0.6, lerp(my, roof, 0.6)], [tipx, roof, 1], [jx, jy, 1], [mx + ux * k * 0.5, my + uy * k * 0.5 + 0.08], [mx, my + 0.12]], { fill: '#6e1f2c', w: W * 0.8, in: c => blob(c, [[mx + 0.1, my + 0.3], [mx + ux * k * 0.6 + 0.04, my + uy * k * 0.6 - 0.14], [jx - 0.04, jy - 0.08], [jx, jy + 0.3], [mx, my + 0.6]], '#f08a8c') });
    shape(ctx, [[jx - 0.2, jy - 0.06, 1], [jx - 0.12, jy - 0.26, 1], [jx - 0.02, jy, 1]], { fill: '#fffdf4', w: 0.08 });
  }
  layer(ctx, 'shead' + id, -1.35, -2, 3.5, 3.4, ctx => {
    shape(ctx, SIDE[id], { fill: S.fur, w: W * 1.05, in: c => sidePaint(c, id, S) });
    if (id === 'dou') { shape(ctx, cloud(-0.04, -0.9, 0.82, 0.62, 9, 21, 0.2, 0.2), { raw: true, fill: S.fur, w: W, in: c => blob(c, oval(0.2, -0.48, 0.7, 0.3), S.shade) }); curl(ctx, -0.26, -0.98, 0.18, S.deep, 0.09); curl(ctx, 0.3, -1.04, 0.16, S.deep, 0.09); ctx.save(); ctx.translate(-0.3, -1.36); ctx.rotate(-0.25); for (const s of [-1, 1]) shape(ctx, [[0, 0], [s * 0.24, -0.26], [s * 0.48, -0.2], [s * 0.44, 0.16], [s * 0.2, 0.2]], { fill: S.collar, w: 0.13 }); shape(ctx, oval(0, 0, 0.13, 0.15), { fill: '#a684d8', w: 0.11 }); ctx.restore(); }
  });
  if (open > 0.03) { shape(ctx, [[F.n[0] - 0.34, F.n[1] + 0.34, 1], [F.n[0] - 0.26, F.n[1] + 0.58, 1], [F.n[0] - 0.14, F.n[1] + 0.32, 1]], { fill: '#fffdf4', w: 0.08 }); }
  if (id === 'yuan') { const q = act === 'walk' ? Math.sin(t * 20) * 0.05 : 0; line(ctx, [[-0.12, -0.9], [-0.2, -1.18], [-0.02, -1.38], [0.2 + q, -1.28], [0.16 + q, -1.12]], 0.2, INK, 1, 0.4); }
  sideFeatures(ctx, id, S, F, act, t, bark, open, chewColors(o.crumbColor)[0], o.pose === 'innocent');
  sideEar(ctx, id, S, true, act, t, bark, cone);
  sideCrumbs(ctx, o.crumbs, F, S);
  if (cone) layer(ctx, 'sconeF', -1, -2, 2.8, 4.1, c => sideCone(c, W, false));
  if (act === 'sit') whistle(ctx, F, t, S);
  if (bark > 0.35) for (let i = -1; i <= 1; i++) { const a = i * 0.42 + 0.2, R = 1.95 + Math.sin(t * 40 + i) * 0.06; line(ctx, [[0.2 + Math.cos(a) * R, 0.1 + Math.sin(a) * R], [0.2 + Math.cos(a) * (R + 0.4 * bark), 0.1 + Math.sin(a) * (R + 0.4 * bark)]], 0.17); }
  ctx.restore();
  if (bust) ctx.restore();
}
function sidePaint(c, id, S) {
  blob(c, [[1.5, 0.5], [0.6, 0.52], [-0.2, 0.62], [-1, 0.3], [-1, 1.4], [1.5, 1.2]], S.shade);
  if (id === 'mochi') blob(c, [[0.52, -1.1], [0.66, -0.4], [0.5, 0], [-0.2, 0.32], [-0.5, 0.7], [0, 1.2], [2, 1], [2, -0.4], [0.86, -0.5]], S.mark);
  if (id === 'awoo') { blob(c, [[0.62, -0.66], [0.3, -0.66], [0, -0.4], [0.02, 0], [-0.4, 0.16], [-0.8, 0.5], [-1, 1.3], [2, 1.2], [2, -0.4], [1.1, -0.2], [0.78, -0.4]], S.mark); blob(c, [[1.05, -0.34], [1.5, -0.2], [1.6, -0.02], [1.1, -0.06]], '#c6ccd6'); }
  if (id === 'chili') { blob(c, [[-1.2, -0.6], [-0.3, -1.2], [0.4, -0.9], [0.56, -0.3], [0.3, 0.14], [-0.3, 0.2], [-1, 0.2]], S.mark); blob(c, [[0.86, 0], [0.7, 0.4], [0.4, 0.9], [1.5, 0.9], [1.5, 0]], S.muzzle); }
  if (id === 'sugar') { blob(c, [[1.9, 0.26], [1.2, 0.14], [0.6, 0.12], [0.1, 0.24], [-0.1, 0.6], [0.2, 1], [1.8, 0.8]], S.mark); blob(c, [[-0.5, -0.66], [0.1, -0.78], [0, -0.62], [-0.5, -0.46]], '#6d6368'); }
  if (id === 'dou') blob(c, [[0.7, -0.3], [0.5, 0.2], [0.1, 0.8], [2, 0.8], [2, -0.2]], S.muzzle);
}
function sideFeatures(ctx, id, S, F, act, t, bark, open, chew, inno) {
  const L = S.cool ? '#171013' : INK, r = F.r, bust = act === 'busted', bite = act === 'bite', sit = act === 'sit';
  const wx = inno ? clamp(Math.sin(t * 1.1) * 1.6, -1, 1) : -1, wy = inno ? Math.sin(t * 1.7) * 0.7 - 0.2 : -0.25; // 裝沒事時眼神到處飄，就是不看你
  const blinkT = (t * 0.3 + hash(id.length * 3 + id.charCodeAt(1))) % 1, blink = !bite && !bust && !bark && !sit && blinkT > 0.96;
  for (const far of [true, false]) {
    const [x, y] = far ? F.f : F.e, rr = (far ? r * 0.8 : r) * (bust ? 1.32 : 1), rx = far ? rr * 0.72 : rr * 0.92;
    if ((bite && !S.cool) || (bark > 0.5 && !S.cool)) line(ctx, [[x - rx, y - rr * 0.5], [x + rx * 0.8, y + rr * 0.1, 1], [x - rx, y + rr * 0.65]], 0.17, L, 0.6, 0.6);
    else if (blink) line(ctx, [[x - rx, y], [x, y + rr * 0.3], [x + rx, y]], 0.15, L, 0.6, 0.6);
    else {
      shape(ctx, oval(x, y, rx, rr, far ? 2 : 3, 0.03), { fill: '#fffef9', w: 0.125 });
      const pr = rr * (bust ? 0.24 : id === 'chili' ? 0.58 : 0.56), lx = sit ? wx * 0.9 : bust ? 0.2 : 0.35, ly = sit ? wy : 0.05, px = x + lx * (rx - pr * 0.9), py = y + ly * (rr - pr);
      dot(ctx, px, py, pr * 0.88, S.iris2 ? (far ? S.iris2 : S.iris) : '#1c1316', pr); if (S.iris2) dot(ctx, px, py, pr * 0.5, '#1c1316'); dot(ctx, px - pr * 0.3, py - pr * 0.4, pr * 0.28, '#fff');
      if (!bust && (S.cool || S.lash || S.wrong)) { const k = S.cool ? 0.42 : 0.2; blob(ctx, [[x - rx * 1.05, y - rr * (1 - 2 * k)], [x - rx * 0.8, y - rr * 0.95], [x, y - rr * 1.1], [x + rx * 0.8, y - rr * 0.95], [x + rx * 1.05, y - rr * (1 - 2 * k)]], S.lid); line(ctx, [[x - rx * 1.1, y - rr * (1 - 2 * k)], [x + rx * 1.1, y - rr * (1 - 2 * k)]], 0.13, L, 0.8, 0.8); }
      if (S.lash) line(ctx, [[x - rx * 0.9, y - rr * 0.6], [x - rx * 1.6, y - rr * 1.2]], 0.1, L, 1, 0.3);
    }
    // 眉
    const by = y - rr - (id === 'yuan' ? 0.13 : 0.16) - (sit ? 0.06 : 0), bl = far ? 0.16 : 0.24;
    if (id === 'yuan') line(ctx, far ? [[x - bl * 0.9, by - 0.1], [x, by - 0.06], [x + bl, by + 0.16]] : [[x - bl * 1.2, by + 0.18], [x - 0.05, by], [x + bl, by - 0.14]], 0.25, S.brow.color, 0.7, 0.7);
    else if (id === 'sugar') blob(ctx, oval(x - (far ? 0.06 : 0), by + (far ? 0.05 : 0), far ? 0.09 : 0.17, 0.11), S.mark);
    else if (id !== 'dou' && !far) { const d = bite ? 0.12 : sit ? -0.1 : 0; line(ctx, [[x - bl, by - d], [x, by - 0.05], [x + bl, by + d]], 0.15, id === 'awoo' ? S.deep : S.brow.color, 0.7, 0.5); }
  }
  if (S.wrong && !bite && bark < 0.5) { const [x, y] = F.e; shape(ctx, [[x + 0.12, y + r * 0.9, 1], [x + 0.22, y + r * 0.9 + 0.2], [x + 0.12, y + r * 0.9 + 0.3], [x + 0.02, y + r * 0.9 + 0.2]], { fill: '#9fdcf5', w: 0.09 }); }
  // 鼻、嘴
  const [nx, ny] = F.n, [mx, my] = F.m, q = id === 'chili' ? 0.7 : 1;
  shape(ctx, oval(nx, ny, 0.2 * q, 0.165 * q, 3, 0.06), { fill: S.nose, w: 0.07 }); dot(ctx, nx - 0.04, ny - 0.06, 0.05 * q, '#8d7f86');
  if (open <= 0.03 && !sit) { line(ctx, [[nx - 0.02, ny + 0.16], [nx - 0.12, ny + 0.36], [lerp(nx, mx, 0.5), Math.max(ny + 0.42, my + 0.02)], [mx, my + (id === 'yuan' ? 0.1 : 0.02)], [mx - 0.08, my + (id === 'yuan' ? 0.24 : -0.08)]], 0.125, L); if (S.blep) { shape(ctx, [[nx - 0.36, ny + 0.36], [nx - 0.4, ny + 0.62], [nx - 0.24, ny + 0.72], [nx - 0.12, ny + 0.56], [nx - 0.14, ny + 0.34]], { fill: '#f08a8c', w: 0.1 }); } }
  if (bite || bust) { // 咬緊牙，嘴裡叼著碎料
    shape(ctx, [[nx - 0.16, ny + 0.34], [nx + 0.2, ny + 0.22], [nx + 0.5, ny + 0.4], [nx + 0.42, ny + 0.74], [nx + 0.1, ny + 0.66]], { fill: chew, w: 0.12 });
    line(ctx, [[nx + 0.12, ny + 0.4], [nx + 0.34, ny + 0.5]], 0.07, 'rgba(60,40,40,.4)');
  }
}
function whistle(ctx, F, t, S) {
  const [nx, ny] = F.n, q = 1 + Math.sin(t * 7) * 0.15;
  shape(ctx, oval(nx - 0.2, ny + 0.42, 0.12 * q, 0.13 * q), { fill: '#6e1f2c', w: 0.11 });
  for (let i = 0; i < 2; i++) { const p = (t * 0.7 + i * 0.5) % 1, x = nx + 0.35 + p * 0.7, y = ny - p * 1; ctx.save(); ctx.globalAlpha *= Math.sin(p * Math.PI); dot(ctx, x, y, 0.15, INK, 0.12); line(ctx, [[x + 0.12, y], [x + 0.13, y - 0.5]], 0.1, INK, 1, 1); if (i) line(ctx, [[x + 0.13, y - 0.5], [x + 0.36, y - 0.36]], 0.12, INK, 1, 0.4); ctx.restore(); }
}
function sideCrumbs(ctx, crumbs, F, S) {
  if (!crumbs || !crumbs.length) return;
  const [nx, ny] = F.n;
  if (crumbs.includes('white')) { const P = [[nx - 0.86, ny + 0.44, 0.13], [nx - 0.36, ny + 0.62, 0.13], [nx - 0.62, ny + 0.5, 0.2]]; P.forEach(([x, y, r], i) => shape(ctx, cloud(x, y, r * 1.2, r * 1.1, 6, i, 0.2), { raw: true, fill: '#ffffff', w: 0.13 })); }
  if (crumbs.includes('brown')) { const P = [[nx - 0.06, ny + 0.36, 0.17], [nx - 0.36, ny + 0.14, 0.14], [nx + 0.12, ny + 0.6, 0.11]]; const poly = (x, y, r, i) => [0, 1, 2, 3, 4].map(j => { const a = j / 5 * TAU + i, q = r * (0.85 + hash(i * 5 + j) * 0.35); return [x + Math.cos(a) * q, y + Math.sin(a) * q, 1]; }); P.forEach(([x, y, r], i) => blob(ctx, poly(x, y, r + 0.08, i), '#fff6e4', 2)); P.forEach(([x, y, r], i) => shape(ctx, poly(x, y, r, i), { fill: '#7b4a2a', w: 0.1, n: 2 })); }
}
function sideCone(ctx, W, back) {
  const X = 1.42;
  if (back) { shape(ctx, oval(X, 0.02, 0.42, 1.75, 4, 0.02, 14), { fill: '#c4d5da', w: W }); return; }
  ctx.save(); ctx.globalAlpha *= 0.62;
  blob(ctx, [[-0.72, 0.3], [-0.5, -0.3, 1], [X - 0.02, -1.72, 1], [X - 0.36, -0.8], [X - 0.42, 0.1], [X - 0.34, 1], [X, 1.76, 1], [-0.3, 1.05, 1]], '#eaf4f6'); ctx.restore();
  line(ctx, [[-0.5, -0.32], [X, -1.74]], W * 1.1, INK, 0.8, 0.8); line(ctx, [[-0.3, 1.06], [X, 1.77]], W * 1.2, INK, 0.8, 0.8);
  line(ctx, [[X, -1.73], [X - 0.36, -0.85], [X - 0.43, 0.06], [X - 0.35, 0.95], [X, 1.77]], W * 1.1, INK, 0.8, 0.8);
  line(ctx, [[-0.42, -0.1], [X - 0.36, -0.7]], 0.07, '#8ba6af'); line(ctx, [[-0.44, 0.9], [X - 0.34, 0.92]], 0.07, '#8ba6af');
  ctx.save(); ctx.translate(0.5, 0.98); ctx.rotate(0.3); for (const r of [0.6, -0.6]) { ctx.save(); ctx.rotate(r); shape(ctx, [[-0.3, -0.09, 1], [0.3, -0.1, 1], [0.32, 0.09, 1], [-0.28, 0.1, 1]], { fill: '#f3bd8a', w: 0.08, n: 2 }); ctx.restore(); } ctx.restore();
}
function debris(ctx, P, t, cols) {
  const x = P.head.x + 40, y = P.head.y + 22;
  for (let i = 0; i < 6; i++) {
    const p = (t * 1.7 + i / 6 + hash(i) * 0.2) % 1, s = i % 2 ? 1 : -0.6, dx = s * (8 + 36 * hash(i + 3)) * p, dy = -52 * (0.5 + hash(i + 9) * 0.6) * p + 74 * p * p, r = 2 + hash(i + 5) * 2.4;
    ctx.save(); ctx.translate(x + dx, y + dy); ctx.rotate(t * 7 + i); shape(ctx, [[-r, -r * 0.7], [r, -r, 1], [r * 0.8, r], [-r * 0.8, r * 0.8, 1]], { fill: cols[i % cols.length], w: 2, n: 2 }); ctx.restore();
  }
  for (const a of [-0.9, -0.3, 0.5]) { const r1 = 21 + Math.sin(t * 33 + a) * 3; line(ctx, [[x + Math.cos(a) * r1, y + Math.sin(a) * r1], [x + Math.cos(a) * (r1 + 8), y + Math.sin(a) * (r1 + 8)]], 3); }
}

// 睡覺：捲成一條吐司
function sleeping(ctx, id, S, B, t, o) {
  const br = Math.sin(t * 1.6) * 1.2, w = B.L * 0.52 + 10, h = B.T * 0.95 + 4, W = 4.2, fur = S.fur;
  const e = [w * 0.55, -h * 0.4];
  if (id === 'dou') { shape(ctx, cloud(-4, -h * 0.55, w, h * 0.62 + br * 0.5, 13, 3, 0.15), { raw: true, fill: fur, w: W, in: c => blob(c, oval(6, -4, w, h * 0.35), S.shade) }); curl(ctx, -14, -h * 0.6, 5, S.deep, 2); curl(ctx, -26, -h * 0.4, 4, S.deep, 2); }
  else {
    shape(ctx, [[-w, -h * 0.42], [-w * 0.74, -h * 0.98 - br * 0.4], [-w * 0.2, -h * 1.12 - br], [w * 0.4, -h * 0.95 - br * 0.6], [w * 0.8, -h * 0.4], [w * 0.7, 0], [-w * 0.7, 0], [-w * 0.98, -h * 0.12]], { fill: fur, w: W, in: c => { blob(c, [[-w * 0.1, 6], [w * 0.1, -h * 0.3], [w, -h * 0.5], [w, 6]], S.shade); if (id === 'chili') blob(c, oval(-w * 0.2, -h * 0.95, 9, 6, 2, 0.15), S.mark); if (id === 'sugar') blob(c, [[-w * 0.6, -h * 0.96], [0, -h * 1.04], [0, -h * 0.94], [-w * 0.6, -h * 0.84]], '#6d6368'); } });
    line(ctx, [[-w * 0.34, -h * 0.72], [-w * 0.02, -h * 0.6], [w * 0.06, -h * 0.26], [-w * 0.1, -4]], W * 0.9, INK, 0.2, 0.6);
    shape(ctx, oval(w * 0.12, -5, 11, 5.4, 3, 0.05), { fill: sockOf(id) ? S.mark : fur, w: W * 0.9 });
  }
  // 尾巴從屁股繞到前面
  const tw = { yuan: 5, mochi: 7, awoo: 11, chili: 3, sugar: 4.6, dou: 3.4 }[id];
  if (id !== 'mochi') limb(ctx, [[-w * 0.94, -h * 0.34], [-w * 1.02, -tw * 1.1], [-w * 0.72, -tw * 0.7], [-w * 0.3, -tw * 0.9]], [tw * 0.8, tw, tw, tw * 0.6], { fill: id === 'dou' ? S.muzzle : fur, w: W * 0.9, in: c => { if (id !== 'dou') blob(c, oval(-w * 0.3, -tw, tw * 1.8, tw * 2), S.mark); } });
  else shape(ctx, oval(-w * 0.98, -h * 0.44, 8, 9, 3), { fill: S.mark, w: W * 0.9 });
  if (id === 'dou') shape(ctx, cloud(-w * 0.24, -8, 9, 8.4, 7, 5, 0.22), { raw: true, fill: fur, w: W });
  const r = B.r, F = FACE[id];
  ctx.save(); ctx.translate(e[0] + r * 0.3, e[1] - r * 0.1 + br * 0.4); ctx.rotate(0.12); ctx.scale(r * 0.94, r * 0.94);
  sideEar(ctx, id, S, false, 'sleep', t, 0, true);
  shape(ctx, SIDE[id], { fill: fur, w: W / r, in: c => sidePaint(c, id, S) });
  if (id === 'dou') shape(ctx, cloud(-0.04, -0.9, 0.82, 0.62, 9, 21, 0.2, 0.2), { raw: true, fill: S.fur, w: W / r });
  for (const [x, y] of [F.e, F.f]) line(ctx, [[x - F.r, y + 0.04], [x, y + 0.18], [x + F.r * 0.8, y + 0.02]], 0.14, S.cool ? '#171013' : INK, 0.6, 0.6);
  if (id === 'yuan') { line(ctx, [[-0.02, -0.34], [0.2, -0.52], [0.5, -0.62]], 0.24, S.brow.color, 0.7, 0.7); line(ctx, [[0.66, -0.58], [0.84, -0.5], [1, -0.32]], 0.2, S.brow.color, 0.7, 0.7); }
  shape(ctx, oval(F.n[0], F.n[1], 0.19, 0.16, 3), { fill: S.nose, w: 0.07 });
  line(ctx, [[F.n[0] - 0.1, F.n[1] + 0.3], [F.m[0], F.m[1]]], 0.12, S.cool ? '#171013' : INK);
  const q = 0.18 + (Math.sin(t * 1.6) + 1) * 0.12; dot(ctx, F.n[0] + 0.1 + q, F.n[1] - q * 0.3, q + 0.06, INK); dot(ctx, F.n[0] + 0.1 + q, F.n[1] - q * 0.3, q, '#d7eef6');
  sideEar(ctx, id, S, true, 'sleep', t, 0, true);
  sideCrumbs(ctx, o.crumbs, F, S);
  if (o.cone) { ctx.translate(-0.2, 0); sideCone(ctx, W / r, false); }
  ctx.restore();
  for (let i = 0; i < 2; i++) { const p = (t * 0.35 + i * 0.5) % 1, x = e[0] + r * 1.4 + p * 14, y = e[1] - r * 1 - p * 30, z = 3.5 + p * 4; ctx.save(); ctx.globalAlpha *= Math.sin(p * Math.PI); line(ctx, [[x - z, y - z, 1], [x + z, y - z, 1], [x - z, y + z, 1], [x + z, y + z, 1]], 3, INK, 0.8, 0.8); ctx.restore(); }
}
