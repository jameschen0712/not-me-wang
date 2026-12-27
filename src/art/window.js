// 主人看家用的窗戶：從外面看自己家。窗簾拉上、裡面亮著燈，裡面發生什麼事全靠聽和影子。
// 影子是通用的狗，看不出是哪一隻（主人不該從這裡知道兇手）。
import { INK, TAU, blob, cached, clamp, deviceScale, dot, hash, lerp, line, oval, pen, shape, withPen } from './pen.js';

const FONT = '"PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei","Heiti TC",sans-serif';
const K = [
  { name: '客廳', cur: '#d9694f', dark: '#b34a36', hi: '#ee8d70', glow: '#ffd98a', glow2: '#f6a95c', frame: '#fff3dc', sign: '#c23a30' },
  { name: '廚房', cur: '#f1cf57', dark: '#d2a52c', hi: '#fff0a8', glow: '#fff6c9', glow2: '#cfe0a0', ink: '#6b3f0c', frame: '#fffdf4', sign: '#4f8a4c' },
  { name: '臥室', cur: '#7d74b8', dark: '#5b5394', hi: '#a49cd8', glow: '#ffdcb0', glow2: '#a48fc6', frame: '#f1ecf8', sign: '#5b4fa0' },
];
const WORDS = [['沙沙……', '窸窣……'], ['咔嗞！', '咔咔咔'], ['匡啷！', '砰！']];

// 玻璃（窗簾後面）的範圍：呼叫端要自己畫房間或對齊按鈕時用
export function windowPane(x, y, w, h) {
  const u = Math.min(w / 220, h / 150), s = 15 * u;
  return { x: x + s, y: y + s + 2 * u, w: w - s * 2, h: h - s * 2 - 13 * u, u };
}
const DOGS = [ // 影子：趴在窗簾上、跑過去、咬著東西甩
  [[-37, 6], [-38, -24], [-27, -38], [-33, -52], [-42, -80, 1], [-22, -67], [0, -70], [22, -67], [42, -80, 1], [33, -52], [27, -38], [38, -24], [37, 6]],
  [[-50, -30], [-64, -50], [-55, -52], [-41, -38], [-10, -40], [14, -44], [20, -64, 1], [30, -53], [42, -66, 1], [46, -50], [64, -43], [64, -33], [45, -29], [35, -20], [46, 0, 1], [35, 1], [18, -16], [-14, -16], [-30, 3], [-41, 1], [-33, -17], [-48, -22]],
  [[-52, -26], [-60, -54], [-51, -54], [-43, -36], [-10, -34], [10, -32], [10, -54, 1], [21, -44], [33, -54, 1], [38, -38], [54, -26], [70, -32, 1], [78, -16, 1], [64, -10, 1], [70, 0, 1], [52, -10], [34, -12], [30, 3], [19, 3], [16, -12], [-20, -12], [-24, 3], [-36, 3], [-38, -14]],
];

function wall(g, i, w, h, u, P) { // 外牆小磁磚、窗框、窗台與每間房自己的小東西（不動的部分）
  const c = K[i]; g.fillStyle = '#b98a72'; g.fillRect(0, 0, w, h); const tw = 26 * u, th = 11 * u;
  for (let r = 0; r * th < h; r++) for (let x = -(r % 2) * tw / 2; x < w; x += tw) { g.fillStyle = hash(r * 31 + x) > 0.62 ? '#c99b82' : hash(r * 17 + x) > 0.7 ? '#a97b64' : '#bf9079'; g.fillRect(x + 0.8 * u, r * th + 0.8 * u, tw - 1.6 * u, th - 1.6 * u); }
  shape(g, [[P.x - 9 * u, P.y - 9 * u, 1], [P.x + P.w / 2, P.y - 10 * u], [P.x + P.w + 9 * u, P.y - 9 * u, 1], [P.x + P.w + 9 * u, P.y + P.h + 9 * u, 1], [P.x - 9 * u, P.y + P.h + 9 * u, 1]], { fill: c.frame, w: 4.4 * u, n: 4 });
  shape(g, [[P.x - 14 * u, P.y + P.h + 7 * u, 1], [P.x + P.w + 14 * u, P.y + P.h + 7 * u, 1], [P.x + P.w + 12 * u, P.y + P.h + 17 * u, 1], [P.x - 12 * u, P.y + P.h + 17 * u, 1]], { fill: '#e9d8bd', w: 4 * u, n: 4 });
}
function sill(g, i, u, P) { // 畫在窗簾前面：一眼分得出哪間
  const y = P.y + P.h + 8 * u, R = P.x + P.w - 6 * u;
  if (i === 0) { // 客廳：一排紅花
    shape(g, [[R - 62 * u, y - 15 * u, 1], [R, y - 15 * u, 1], [R - 5 * u, y + 2 * u, 1], [R - 57 * u, y + 2 * u, 1]], { fill: '#8f5a3a', w: 3.4 * u, n: 3 });
    for (let k = 0; k < 5; k++) { const x = R - (54 - k * 11.5) * u, yy = y - (24 + (k % 2) * 7) * u; line(g, [[x, y - 14 * u], [x, yy]], 2.6 * u, '#4a8646', 1, 1); shape(g, oval(x, yy, 6.4 * u, 6 * u, k, 0.14), { fill: k % 2 ? '#fff3dc' : '#e8483c', w: 2.6 * u }); dot(g, x, yy, 1.8 * u, '#f3bd3a'); }
  } else if (i === 1) { // 廚房：晾著的鍋鏟與青蔥盆
    shape(g, [[R - 34 * u, y - 19 * u, 1], [R - 4 * u, y - 19 * u, 1], [R - 9 * u, y + 2 * u, 1], [R - 29 * u, y + 2 * u, 1]], { fill: '#e08a4e', w: 3.4 * u, n: 3 }); for (const [dx, a] of [[-26, -5], [-20, 0], [-14, 4], [-10, 9]]) line(g, [[R + dx * u, y - 18 * u], [R + (dx + a * 0.5) * u, y - 34 * u], [R + (dx + a) * u, y - 46 * u]], 4.4 * u, '#4f9a4a', 1, 0.4);
    shape(g, [[R - 66 * u, y - 24 * u, 1], [R - 42 * u, y - 24 * u, 1], [R - 43 * u, y + 2 * u, 1], [R - 65 * u, y + 2 * u, 1]], { fill: '#d9573f', w: 3.4 * u, n: 3 }); shape(g, [[R - 68 * u, y - 28 * u, 1], [R - 40 * u, y - 28 * u, 1], [R - 41 * u, y - 22 * u, 1], [R - 67 * u, y - 22 * u, 1]], { fill: '#fff3dc', w: 3 * u, n: 2 });
  } else { // 臥室：鬧鐘
    const x = R - 20 * u, yy = y - 14 * u; for (const s of [-1, 1]) { line(g, [[x + s * 8 * u, yy + 9 * u], [x + s * 12 * u, y + 2 * u]], 3.6 * u, undefined, 1, 1); shape(g, oval(x + s * 10 * u, yy - 14 * u, 6 * u, 5 * u, s + 3, 0.05, 10, s * 0.6), { fill: '#f3bd3a', w: 3 * u }); } shape(g, oval(x, yy, 15 * u, 15 * u, 3, 0.03, 12), { fill: '#fffdf4', w: 4.4 * u }); line(g, [[x, yy], [x, yy - 9 * u]], 3 * u); line(g, [[x, yy], [x + 6 * u, yy + 3 * u]], 3 * u);
    shape(g, [[x - 58 * u, y - 7 * u, 1], [x - 24 * u, y - 7 * u, 1], [x - 25 * u, y + 2 * u, 1], [x - 57 * u, y + 2 * u, 1]], { fill: '#8fd0c4', w: 3 * u, n: 2 }); shape(g, [[x - 54 * u, y - 15 * u, 1], [x - 26 * u, y - 14 * u, 1], [x - 27 * u, y - 7 * u, 1], [x - 55 * u, y - 7 * u, 1]], { fill: '#f08a8c', w: 3 * u, n: 2 });
  }
}
function pattern(c, i, x0, x1, P, u, k) { // 花色：直條、格子、月亮星星（跟著窗簾一起縮）
  const W = x1 - x0;
  if (i === 0) { for (let q = 0.14; q < 1; q += 0.24) { c.fillStyle = K[0].hi; c.globalAlpha *= 0.5; c.fillRect(x0 + W * q, P.y - 9, W * 0.07, P.h + 18); c.globalAlpha /= 0.5; } }
  else if (i === 1) { c.fillStyle = 'rgba(255,253,240,.55)'; const s = 13 * u; for (let q = 0; q < 1; q += 2 * s / (P.w / 2)) c.fillRect(x0 + W * q, P.y - 9, W * s / (P.w / 2), P.h + 18); for (let y = P.y; y < P.y + P.h; y += s * 2) c.fillRect(x0, y, W, s); }
  else for (let r = 0; r * 27 * u < P.h; r++) for (let q = 0; q < 5; q++) { const x = x0 + W * ((q + 0.3 + (r % 2) * 0.5) / 5), y = P.y + (14 + r * 27) * u, f = Math.max(0.2, k); if ((q + r) % 2) { dot(c, x, y, 5 * u * f, '#ffe9a8', 5 * u); dot(c, x + 2.6 * u * f, y - 1.4 * u, 4.4 * u * f, K[2].cur, 4.4 * u); } else { line(c, [[x - 3.4 * u * f, y], [x + 3.4 * u * f, y]], 2.2 * u, '#cfc8f2', 1, 1); line(c, [[x, y - 3.4 * u], [x, y + 3.4 * u]], 2.2 * u, '#cfc8f2', 1, 1); } }
}

/* (x,y,w,h) 整塊範圍（含外牆），寬扁或直立都可以。
   room 0..2；noise 0..1 動靜大小（給平滑過的值最好看）；open 0..1 拉開窗簾（1＝完全收到窗框外側，玻璃範圍內沒有任何東西擋住）；behind(ctx,x,y,w,h) 畫窗簾後面的房間（已裁切），沒給就是一片燈光
   word 不給＝依 noise 自動挑「沙沙／咔嗞！／匡啷！」，給字串＝用那個字，給 ''＝不要字
   looksLeft 給數字就在左下角畫幾隻眼睛（還能偷看幾次）；label:false 不要房名牌
   回傳玻璃範圍 {x,y,w,h,u} */
export function drawWindow(ctx, x, y, w, h, o = {}) {
  const i = clamp(o.room | 0, 0, 2), c = K[i], t = o.t || 0, noise = clamp(o.noise || 0), op = clamp(o.open || 0), e = op * op * (3 - 2 * op), P = windowPane(0, 0, w, h), u = P.u, ds = deviceScale(ctx);
  ctx.save(); ctx.translate(x, y); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  const bg = cached(`win${i}|${Math.round(w)}x${Math.round(h)}|${ds.toFixed(2)}`, w * ds, h * ds, g => { g.scale(ds, ds); withPen({ k: 1 }, () => wall(g, i, w, h, u, P)); });
  const sh = noise * (1 - e * 0.7), jx = Math.sin(t * 61) * 3.4 * u * sh * sh, jy = Math.abs(Math.sin(t * 47)) * -2.6 * u * sh * sh;
  ctx.drawImage(bg, 0, 0, w, h);
  if (sh > 0.35) { ctx.drawImage(bg, 0, 0, bg.width, bg.height, jx, jy, w, h); }
  ctx.translate(jx, jy); ctx.rotate(Math.sin(t * 53) * 0.008 * sh);
  withPen({ k: 1 }, () => {
    ctx.save(); ctx.beginPath(); ctx.rect(P.x, P.y, P.w, P.h); ctx.clip();
    // 燈光
    const g = ctx.createRadialGradient(P.x + P.w * 0.5, P.y + P.h * 0.5, 4, P.x + P.w * 0.5, P.y + P.h * 0.5, Math.max(P.w, P.h) * 0.62); g.addColorStop(0, c.glow); g.addColorStop(1, c.glow2); ctx.fillStyle = g; ctx.fillRect(P.x, P.y, P.w, P.h);
    if (o.behind && op > 0.01) o.behind(ctx, P.x, P.y, P.w, P.h);
    // 兩片窗簾
    const mid = P.x + P.w / 2, half = P.w / 2 + 3 * u, sw = (s, q) => Math.sin(t * 1.3 + q * 2 + s) * 1.4 * u + Math.sin(t * 23 + q * 5) * 3 * u * sh;
    if (e < 0.97) for (const s of [-1, 1]) {   // 全開時完全滑出玻璃，不擋裡面任何東西
      const X = v => mid + s * lerp(half * v, half * (1.06 + v * 0.16), e), y0 = P.y - 6 * u, y1 = P.y + P.h - 3 * u, pts = [[X(-0.02), y0, 1], [X(-0.03) + sw(s, 1), P.y + P.h * 0.5], [X(-0.02) + sw(s, 2), y1, 1]];
      for (let q = 1; q < 6; q++) pts.push([X(q / 5 - 0.1), y1 + 5 * u], [X(q / 5), y1 - 1 * u]); pts.push([X(1.05), y0, 1]);
      ctx.globalAlpha = 0.96; shape(ctx, pts, { fill: c.cur, w: 3.8 * u, n: 4, in: k => {
        pattern(k, i, X(0), X(1), P, u, 1 - e * 0.75);
        for (let q = 0; q < 5; q++) { const fx = X(q / 5 + 0.13); line(k, [[fx, y0], [fx + sw(s, q) * 0.8, P.y + P.h * 0.5], [fx + sw(s, q + 1) * 0.5, y1 + 6 * u]], 6.5 * u * (1 - e * 0.5), c.dark, 0.5, 1); }
        // 中間透出來的光
        const lg = k.createRadialGradient(mid, P.y + P.h * 0.62, 3, mid, P.y + P.h * 0.62, P.w * 0.42); lg.addColorStop(0, 'rgba(255,236,170,.5)'); lg.addColorStop(1, 'rgba(255,236,170,0)'); k.fillStyle = lg; k.fillRect(P.x, P.y, P.w, P.h);
      } }); ctx.globalAlpha = 1;
    }
    // 影子：越吵越大、撞得越用力
    let dogX = mid;
    if (noise > 0.06 && e < 0.5) {
      const beat = t * (0.7 + noise * 0.5), n = Math.floor(beat), p = beat - n, which = noise > 0.62 ? (n % 2 ? 0 : 2) : noise > 0.28 ? 1 + (n % 2) : 1, dir = hash(n * 3 + i) > 0.5 ? 1 : -1;
      const run = which === 1, cx = run ? mid + dir * lerp(-0.62, 0.62, p) * P.w : mid + (hash(n + 7 * i) - 0.5) * P.w * 0.46, push = run ? 1 : Math.sin(clamp(p * 1.15) * Math.PI) ** 0.5, S = u * (0.72 + noise * 0.36) * Math.min(1.5, P.h / u / 104) * (0.7 + 0.3 * push), base = P.y + P.h + (run ? -2 : 8) * u + (which === 0 ? (1 - push) * 60 * u : 0);
      dogX = cx;
      ctx.save(); ctx.translate(cx + Math.sin(t * 37) * 2.2 * u * noise, base + (run ? -Math.abs(Math.sin(t * 13)) * 6 * u : 0)); ctx.scale(S * dir, S); if (which === 2) ctx.rotate(Math.sin(t * 21) * 0.09);
      ctx.globalAlpha = clamp(0.46 + noise * 0.36) * (run ? Math.min(1, Math.sin(p * Math.PI) * 3) : push); const ink = i === 1 ? '#7a4a12' : i === 2 ? '#2c2558' : '#5e1d16'; blob(ctx, DOGS[which], ink);
      if (which === 0 && noise > 0.5) { // 整隻撲上來：布料繃緊、兩個腳印凸出來
        withPen({ ink }, () => { for (const q of [-1, 1]) { shape(ctx, oval(q * 46, -56, 13, 12, q + 3), { fill: c.hi, w: 4 }); for (const a of [-0.8, 0, 0.8]) dot(ctx, q * 46 + a * 8, -61 + Math.abs(a) * 3, 2.6, ink); for (const a of [-0.9, -0.3, 0.3]) line(ctx, [[q * (60 + Math.abs(a) * 2), -56 + a * 16], [q * 82, -56 + a * 34]], 4, ink, 0.8, 0.2); } });
      }
      ctx.restore();
    }
    ctx.restore();
    // 全開：窗簾束在窗框外側
    if (e > 0.6) for (const s of [-1, 1]) {
      const k = clamp((e - 0.6) / 0.35), x0 = s < 0 ? P.x - 2.4 * u : P.x + P.w + 2.4 * u, W1 = 11.5 * u * k, y0 = P.y - 5 * u, y1 = P.y + P.h + 3 * u, ym = P.y + P.h * 0.62;
      shape(ctx, [[x0, y0, 1], [x0 + s * W1, y0, 1], [x0 + s * W1 * 0.95, P.y + P.h * 0.35], [x0 + s * W1 * 0.55, ym], [x0 + s * W1, y1, 1], [x0, y1, 1]], { fill: c.cur, w: 3 * u, n: 4, in: q => { line(q, [[x0 + s * W1 * 0.5, y0], [x0 + s * W1 * 0.4, ym], [x0 + s * W1 * 0.55, y1]], 3 * u, c.dark, 0.6, 1); } });
      line(ctx, [[x0, ym], [x0 + s * W1 * 0.62, ym]], 4 * u * k, c.hi, 1, 1);
    }
    // 窗格與窗桿
    if (e < 0.98) { ctx.globalAlpha = 1 - e; line(ctx, [[mid, P.y], [mid, P.y + P.h]], 5 * u, c.frame, 1, 1); ctx.globalAlpha = 1; }
    line(ctx, [[P.x - 2 * u, P.y + 0.5 * u], [P.x + P.w + 2 * u, P.y + 0.5 * u]], 5 * u, INK, 1, 1);
    shape(ctx, [[P.x, P.y, 1], [P.x + P.w, P.y, 1], [P.x + P.w, P.y + P.h, 1], [P.x, P.y + P.h, 1]], { w: 4 * u, n: 3 });
    // 玻璃反光
    if (e < 0.6) { ctx.globalAlpha = 0.24 * (1 - e); blob(ctx, [[P.x + 10 * u, P.y + 8 * u, 1], [P.x + 30 * u, P.y + 8 * u, 1], [P.x + 12 * u, P.y + 44 * u, 1], [P.x + 6 * u, P.y + 36 * u, 1]], '#fff', 2); ctx.globalAlpha = 1; }
    const sb = cached(`sill${i}|${Math.round(w)}x${Math.round(h)}|${ds.toFixed(2)}`, w * ds, h * ds, k => { k.scale(ds, ds); withPen({ k: 1 }, () => sill(k, i, u, P)); }); if (e < 0.7) { ctx.globalAlpha = 1 - clamp((e - 0.25) / 0.45); ctx.drawImage(sb, 0, (sh > 0.3 ? -Math.abs(Math.sin(t * 31)) * 4 * u * sh : 0) + e * 30 * u, w, h); ctx.globalAlpha = 1; } // 偷看時收起來，不擋住房間裡的東西
    // 窗台上的東西會跳
    // 震動線
    if (sh > 0.3) for (const s of [-1, 1]) for (const q of [0.28, 0.5, 0.72]) { const X = s < 0 ? P.x - 9 * u : P.x + P.w + 9 * u, Y = P.y + P.h * q; line(ctx, [[X + s * 2 * u, Y], [X + s * (3 + 6 * sh) * u, Y + (q - 0.5) * 14 * u]], 3.6 * u * sh + 1); }
    if (o.label !== false) { ctx.font = `900 ${15 * u}px ${FONT}`; const tw = ctx.measureText(c.name).width + 14 * u, X = P.x + 2 * u, Y = P.y - (11 + 5 * e) * u; shape(ctx, [[X, Y, 1], [X + tw, Y - 1 * u, 1], [X + tw + 1 * u, Y + 21 * u, 1], [X, Y + 22 * u, 1]], { fill: c.sign, w: 3.4 * u, n: 2 }); ctx.fillStyle = '#fffef8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(c.name, X + tw / 2, Y + 11.4 * u); }
    if (o.looksLeft != null && e < 0.3) for (let k = 0; k < o.looksLeft; k++) { const X = P.x + (18 + k * 27) * u, Y = P.y + P.h - 13 * u; shape(ctx, [[X - 12 * u, Y], [X, Y - 8.4 * u], [X + 12 * u, Y], [X, Y + 8.4 * u]], { fill: '#fffef8', w: 3 * u }); dot(ctx, X + Math.sin(t * 1.7) * 2.4 * u, Y, 4.4 * u, INK); dot(ctx, X + Math.sin(t * 1.7) * 2.4 * u - 1.4 * u, Y - 1.6 * u, 1.4 * u, '#fff'); }
    // 狀聲詞：越吵越大
    const lv = noise > 0.62 ? 2 : noise > 0.28 ? 1 : 0, word = o.word ?? (noise > 0.06 ? WORDS[lv][Math.floor(t * 0.7) % 2] : '');
    if (word && e < 0.4) {
      const f = Math.min((19 + noise * 27) * u * (P.h > P.w * 1.2 ? 1.35 : 1), (P.w * 0.8) / Math.max(2, [...word].length)), tw = f * [...word].length * 0.94, b = (t * (1.4 + noise)) % 1, z = 1 + Math.max(0, 0.25 - b) * noise * 1.4;
      ctx.save(); ctx.translate(clamp(dogX > mid ? mid - P.w * 0.2 : mid + P.w * 0.2, P.x + tw / 2, P.x + P.w - tw / 2), P.y + P.h * (P.h > P.w ? 0.34 : 0.27)); ctx.rotate(-0.09 + Math.sin(t * 41) * 0.03 * noise); ctx.scale(z, z); ctx.font = `900 ${f}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.strokeStyle = INK; ctx.lineWidth = f * 0.27; ctx.strokeText(word, 0, f * 0.05); ctx.fillStyle = lv === 2 ? '#ffcf24' : lv ? '#ffffff' : '#f3e6cf'; ctx.fillText(word, 0, 0); if (lv === 2) { ctx.strokeStyle = '#e23b3b'; ctx.lineWidth = f * 0.03; ctx.strokeText(word, 0, 0); } ctx.restore();
    }
  });
  ctx.restore(); void TAU; void pen;
  return { x: x + P.x, y: y + P.y, w: P.w, h: P.h, u };
}
