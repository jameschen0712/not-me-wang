// 頒獎典禮：由後往前揭曉，冠軍最後。冠軍歪皇冠抱骨頭堆，二三名不服氣，最後一名戴羞恥圈坐角落，處長在旁邊看戲。
import { INK, blob, cached, clamp, deviceScale, dot, hash, lerp, line, oval, shape, withPen } from './pen.js';
import { drawDogFace, paw } from './dog-face.js';
import { SPEC } from './dog-spec.js';
import { drawCatFace } from './cat.js';
import { bone } from './objects.js';

const FONT = '"PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei","Heiti TC",sans-serif';
export const CEREMONY = { win: 2.3, end: 3 }; // 秒：冠軍跳出來的時間、全部演完的時間（音效與標題對這個）
const back = k => { k = clamp(k); return 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2; };
const COL = ['#e23b3b', '#ffcf24', '#2f74d0', '#83c3a8', '#fffdf6', '#f08a8c'];
const GRUMBLE = ['我不服！', '有內幕！', '重算一次！', '主人偏心！', '讓牠的啦'];

function nameText(ctx, s, x, y, maxW, f, color) { // 放不下就拆兩行，再放不下才縮
  ctx.font = `900 ${f}px ${FONT}`; const ch = [...String(s || '')]; let rows = [ch.join('')];
  if (ctx.measureText(rows[0]).width > maxW && ch.length > 3) { const m = Math.ceil(ch.length / 2); rows = [ch.slice(0, m).join(''), ch.slice(m).join('')]; }
  const wide = Math.max(...rows.map(r => ctx.measureText(r).width)); if (wide > maxW) { f *= maxW / wide; ctx.font = `900 ${f}px ${FONT}`; }
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; rows.forEach((r, i) => ctx.fillText(r, x, y + (i - (rows.length - 1) / 2) * f * 1.12)); return f;
}
function stage(g, w, h, base, u) { // 布幕與舞台（不動的部分）
  shape(g, [[-9, base, 1], [w + 9, base, 1], [w + 9, h + 9, 1], [-9, h + 9, 1]], { fill: '#8a5a36', w: 4 * u, n: 3 });
  for (let i = 0; i < 5; i++) line(g, [[w * (0.1 + i * 0.2) + (i - 2) * 6 * u, base + 3], [w * (0.1 + i * 0.2) + (i - 2) * 20 * u, h]], 2 * u, '#6f4527', 1, 1);
  const cw = Math.min(w * 0.085, 70 * u);
  for (const s of [-1, 1]) { const X = v => (s < 0 ? v : w - v); shape(g, [[X(-12), -12, 1], [X(cw * 1.5), -12, 1], [X(cw * 1.15), h * 0.3], [X(cw * 0.62), h * 0.56], [X(cw * 0.9), base + 5 * u, 1], [X(-12), base + 7 * u, 1]], { fill: '#c23a30', w: 4.4 * u, in: c => { for (const q of [0.2, 0.62, 1.02]) line(c, [[X(cw * q * 1.35), -10], [X(cw * q), h * 0.3], [X(cw * q * 0.56), h * 0.55], [X(cw * q * 0.85), base + 6 * u]], 5 * u, '#98271f', 1, 1); } }); shape(g, oval(X(cw * 0.42), h * 0.56, cw * 0.42, 6 * u, 3, 0.05), { fill: '#ffcf24', w: 3 * u }); }
  const n = Math.max(6, Math.round(w / (64 * u))), d = w / n, ph = h * 0.06 + 6 * u; for (let i = 0; i < n; i++) shape(g, [[i * d - 1, -12, 1], [(i + 1) * d + 1, -12, 1], [(i + 1) * d, ph * 0.55, 1], [(i + 0.5) * d, ph], [i * d, ph * 0.55, 1]], { fill: i % 2 ? '#c23a30' : '#d9483c', w: 3.4 * u }); 
  line(g, [[0, ph * 0.42], [w, ph * 0.42]], 5 * u, '#ffcf24', 1, 1);
}
function pile(g, n) { // 骨頭堆：後面三根斜插、前面疊兩排，越多點心堆越高
  const back = [[-30, -30, -0.9], [2, -38, -1.4], [32, -31, 0.95]], mid = [[-40, -16, 0.35], [-6, -20, -0.2], [30, -17, 0.25], [54, -12, -0.7]], front = [[-56, -3, -0.35], [-24, -2, 0.12], [12, -4, -0.12], [45, 0, 0.3]];
  for (const [x, y, r] of [...(n > 7 ? back : []), ...(n > 4 ? mid : mid.slice(0, 2)), ...front]) bone(g, x, y, 17, r);
}

/* t：從典禮開始算的秒數（畫靜態圖就傳 9）。ranks：[{ id, dog, name, treats, place }]，place 從 1 起算、平手同號，3～6 名，順序不拘
   回傳 { revealed:[已揭曉的 id], win:冠軍出來了沒, done } */
export function drawCeremony(ctx, w, h, o = {}) {
  const t = Math.max(0, o.t ?? 9), R = [...(o.ranks || [])].sort((a, b) => a.place - b.place); if (!R.length) return { revealed: [], win: false, done: true };
  const maxP = R[R.length - 1].place, champs = R.filter(r => r.place === 1), tail = maxP > 1 ? R.filter(r => r.place === maxP) : [], corner = tail.length === 1 ? tail[0] : null, mid = R.filter(r => r.place > 1 && r !== corner);
  // 站位：冠軍中間，其他左右輪流往外排，角落在最右邊
  const left = [], right = []; mid.forEach((r, i) => (i % 2 ? right.push(r) : left.unshift(r)));
  const cwC = champs.length > 2 ? 1.12 : champs.length === 2 ? 1.34 : R.length > 4 ? 1.6 : 1.8, cols = [...left.map(r => [r, 1]), ...champs.map(r => [r, cwC]), ...right.map(r => [r, 1])]; if (corner || maxP > 1 && R.length < 6) cols.push([corner, 1.22]);
  const pad = Math.min(w * 0.03, 26), total = cols.reduce((a, c) => a + c[1], 0), unit = Math.min((w - pad * 2) / total, h * 0.42), x0 = (w - unit * total) / 2, u = clamp(Math.min(w / 390, h / 330), 0.7, 2.4);
  const nh = clamp(h * 0.17, 50, 104), base = h - nh, big = Math.min(unit * cwC * 1.42, h * (champs.length > 1 ? 0.4 : 0.45), (base - h * 0.25) / 1.16), small = Math.min(unit * 1.42, big * 0.8, h * 0.34);
  const slots = []; let cx = x0; for (const [r, k] of cols) { slots.push({ r, x: cx + unit * k / 2, w: unit * k }); cx += unit * k; }
  const champX = slots.filter(s => champs.includes(s.r)).reduce((a, s) => a + s.x, 0) / champs.length;
  // 揭曉時間：後面的先出場
  const queue = [...R].reverse().filter(r => r.place > 1), step = queue.length ? Math.min(0.5, 1.95 / queue.length) : 0, at = {}; queue.forEach((r, i) => { at[r.id] = 0.15 + i * step; }); champs.forEach((r, i) => { at[r.id] = CEREMONY.win + i * 0.12; });
  const win = t >= CEREMONY.win, wk = clamp((t - CEREMONY.win) * 3), ds = deviceScale(ctx);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  // 光芒
  ctx.fillStyle = win ? '#ffe08a' : '#5d4a72'; ctx.fillRect(0, 0, w, h); const ry = base - h * 0.42; ctx.fillStyle = win ? '#ffd052' : '#54426a'; const rl = Math.hypot(w, h);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + t * 0.12; ctx.beginPath(); ctx.moveTo(champX, ry); ctx.lineTo(champX + Math.cos(a) * rl, ry + Math.sin(a) * rl); ctx.lineTo(champX + Math.cos(a + 0.26) * rl, ry + Math.sin(a + 0.26) * rl); ctx.fill(); }
  if (win) { dot(ctx, champX, ry, big * 0.62, 'rgba(255,250,225,.75)'); }
  const bg = cached(`stage|${Math.round(w)}x${Math.round(h)}|${ds.toFixed(2)}`, w * ds, h * ds, g => { g.scale(ds, ds); withPen({ k: 1 }, () => stage(g, w, h, base, u)); });
  ctx.drawImage(bg, 0, 0, w, h);
  if (!win) { ctx.fillStyle = 'rgba(38,24,52,.42)'; ctx.fillRect(0, 0, w, h); const now = [...queue].reverse().find(r => t >= at[r.id]), s = slots.find(q => q.r === now) || { x: champX }, sx = t > CEREMONY.win - 0.42 ? champX + Math.sin(t * 22) * unit * 0.4 : s.x; ctx.fillStyle = 'rgba(255,240,180,.4)'; ctx.beginPath(); ctx.moveTo(sx - 8 * u, 0); ctx.lineTo(sx + 8 * u, 0); ctx.lineTo(sx + unit * 0.8, base + 4 * u); ctx.lineTo(sx - unit * 0.8, base + 4 * u); ctx.fill(); }
  const confetti = (from, to) => { if (!win) return; const e = t - CEREMONY.win; for (let i = from; i < to; i++) { const v = 0.16 + hash(i) * 0.16, p = (e * v + hash(i + 40)) % 1.1, y = p * h * 1.05 - 12, x = hash(i + 7) * w + Math.sin(e * 2 + i) * 14 * u; if (e * v < p - 0.02 && e < 5) { if (e * v + hash(i + 40) < 1.1 && hash(i + 40) > e * 0.9) continue; } if (from && y > base - 4) continue; ctx.save(); ctx.translate(x, y); ctx.rotate(e * 3 + i); ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(e * 5 + i))); ctx.fillStyle = COL[i % 6]; const z = (4 + hash(i + 3) * 3.4) * u; ctx.fillRect(-z / 2, -z * 0.8, z, z * 1.6); ctx.restore(); } };
  const count = Math.round(clamp(w * h / 5200, 26, 70)); confetti(0, count >> 1);
  // 台階、狗
  const tall = p => h * (p === 1 ? 0.25 : p === 2 ? 0.17 : p === 3 ? 0.12 : p === 4 ? 0.085 : 0.06), draw = slots.map((s, i) => ({ ...s, i })).sort((a, b) => ((a.r && a.r.place) === 1) - ((b.r && b.r.place) === 1));
  const bubbles = [];
  for (const s of draw) {
    const r = s.r;
    if (!r || r === corner) { cornerSeat(ctx, s, r, { t, u, base, unit, small, h, k: r ? clamp((t - at[r.id]) * 4.5) : 1, look: champX }); continue; }
    const k = clamp((t - at[r.id]) * 4.5), up = k ? back(k) : 0, hb = lerp(h * 0.05, tall(r.place), up), top = base - hb, one = r.place === 1, f = one ? big : small, bw = s.w - (unit > 90 ? 8 : 4);
    if (k) { // 狗從台子後面彈出來
      const hop = one && win && !o.still ? Math.abs(Math.sin(t * 5.2 + s.i)) * f * 0.035 : 0, dy = top - f * 0.47 + (1 - up) * f * 0.8 - hop; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, top + 2); ctx.clip();
      const side = Math.sign(champX - s.x) || 1, last = tail.includes(r);
      drawDogFace(ctx, r.dog, s.x + f * 0.035, dy, f, one ? { t: t + s.i, mood: 'proud', blink: false, crown: clamp((t - CEREMONY.win - 0.28) * 2.6), hide: 'both', tail: Math.sin(t * 15) * 0.9, tailAmp: 0.2 } : { t: t + s.i, mood: win ? (last ? 'sad' : 'grudge') : 'innocent', cone: last && maxP > 2, tail: win ? -0.3 : Math.sin(t * 6) * 0.4, look: win ? { x: side, y: -0.5 } : undefined });
      ctx.restore();
      if (one) { const z = f / 200, n = r.treats || 0, pk = n > 7 ? 9 : n > 4 ? 6 : 1, pc = cached(`pile${pk}|${(ds * z).toFixed(2)}`, 180 * z * ds * 1.2, 90 * z * ds * 1.2, g => { const e = z * ds * 1.2; g.scale(e, e); g.translate(90, 74); pile(g, pk); }); ctx.drawImage(pc, s.x - 90 * z, top - 74 * z - hop * 0.4, 180 * z, 90 * z); const S = SPEC[r.dog], pcol = ['sugar', 'mochi', 'awoo'].includes(r.dog) ? S.mark : r.dog === 'dou' ? S.muzzle : S.fur; ctx.save(); ctx.translate(s.x, top - f * 0.15 - hop); ctx.scale(z, z); for (const e of [-1, 1]) paw(ctx, e * 25, 0, 11, 8.4, pcol, 4.4); ctx.restore(); }
      else if (win && !last) bubbles.push([s.x, dy - f * 0.5, bubbles.length]);
    }
    withPen({ k: u * 0.9 }, () => shape(ctx, [[s.x - bw / 2, top, 1], [s.x + bw / 2, top + 1, 1], [s.x + bw / 2, base + 3 * u, 1], [s.x - bw / 2, base + 3 * u, 1]], { fill: k ? (one ? '#ffcf24' : '#fff8ea') : '#8d7aa0', w: 4, n: 3, in: c => { c.fillStyle = 'rgba(120,60,30,.16)'; c.fillRect(s.x + bw * 0.32, top, bw * 0.2, hb + 9); } }));
    const nf = clamp(hb * 0.62, 15 * u, 74 * u); ctx.font = `900 ${nf}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = INK; ctx.fillText(k ? String(r.place) : '？', s.x, top + hb * 0.54 + (one ? f * 0.01 : 0));
    if (k) plate(ctx, s.x, s.w, r, base, nh, u, one);
  }
  confetti(count >> 1, count);
  // 不服氣的一句話，輪流講
  if (bubbles.length && t > CEREMONY.end) { const e = t - CEREMONY.end, i = Math.floor(e / 2.4) % bubbles.length, k = (e % 2.4) / 2.4, [x, y] = bubbles[i]; if (k < 0.8 && h > 230) bubble(ctx, GRUMBLE[(i + Math.floor(e / 2.4 / bubbles.length) * 2) % GRUMBLE.length], x, Math.max(y, h * 0.13), clamp(unit * 0.21, 13, 26), w, back(k * 9)); }
  if (win && wk < 1) { ctx.fillStyle = `rgba(255,255,255,${(1 - wk) * 0.8})`; ctx.fillRect(0, 0, w, h); }
  ctx.restore();
  return { revealed: R.filter(r => t >= at[r.id]).map(r => r.id), win, done: t >= CEREMONY.end };
}
function plate(ctx, x, w, r, base, nh, u, one) {
  const f = Math.max(12.5, Math.min(clamp(w * 0.2, 13, one ? 30 : 25), (nh - 7 * u) / 3.25)), y = base + 7 * u; nameText(ctx, r.name, x, y + (nh - 7 * u) * 0.34, w - 6, f, one ? '#ffcf24' : '#fff8ea');
  ctx.font = `800 ${Math.max(12, f * 0.76)}px ${FONT}`; ctx.fillStyle = one ? '#fff8ea' : '#f0d3ae'; ctx.fillText(`${r.treats} 塊`, x, y + (nh - 7 * u) * 0.8);
}
function bubble(ctx, s, x, y, f, w, k) {
  ctx.save(); ctx.font = `900 ${f}px ${FONT}`; const bw = ctx.measureText(s).width + f * 1.1, bh = f * 1.75, X = clamp(x, bw / 2 + 5, w - bw / 2 - 5); ctx.translate(X, y); ctx.scale(k, k);
  withPen({ k: f / 18 }, () => shape(ctx, [[-bw / 2, -bh / 2], [0, -bh / 2 - 2], [bw / 2, -bh / 2], [bw / 2 + 2, 0], [bw / 2, bh / 2], [x - X + f * 0.45, bh / 2, 1], [x - X, bh / 2 + f * 0.6, 1], [x - X - f * 0.35, bh / 2, 1], [-bw / 2, bh / 2], [-bw / 2 - 2, 0]], { fill: '#fffef8', w: 3.4 })); ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, 0, f * 0.05); ctx.restore();
}
// 角落：處長坐在高腳椅上吃爆米花看戲，最後一名戴著羞恥圈坐在牠腳邊
function cornerSeat(ctx, s, r, { t, u, base, unit, small, h, k, look }) {
  const c = Math.min(unit * 0.98, h * 0.27), sy = r ? base - Math.min(unit * 0.98, h * 0.26) : base - h * 0.08, cy = sy - c * 0.46;
  withPen({ k: u * 0.9 }, () => { for (const q of [-0.26, 0.26]) line(ctx, [[s.x + q * c * 0.8, sy], [s.x + q * c * 1.15, base + 2]], 6 * u, '#7a4c2c', 1, 1); shape(ctx, [[s.x - c * 0.36, sy - 2, 1], [s.x + c * 0.36, sy - 2, 1], [s.x + c * 0.38, sy + 6 * u, 1], [s.x - c * 0.38, sy + 6 * u, 1]], { fill: '#c98f5f', w: 3.4, n: 3 }); });
  drawCatFace(ctx, s.x, cy, c, { t: t + 2 });
  ctx.save(); ctx.translate(s.x - c * 0.17, cy + c * 0.36); ctx.scale(c / 200, c / 200); withPen({ k: 1.2 }, () => { // 爆米花
    for (const [x, y, q] of [[-22, -34, 11], [-6, -42, 13], [12, -38, 12], [24, -31, 10]]) shape(ctx, oval(x, y, q, q * 0.9, x, 0.14), { fill: '#fff6d8', w: 3.4 });
    shape(ctx, [[-32, -31, 1], [32, -31, 1], [24, 26, 1], [-24, 26, 1]], { fill: '#fffdf6', w: 4.4, in: g => { for (const x of [-22, 0, 22]) blob(g, [[x - 5, -36], [x + 5, -36], [x * 0.78 + 4, 30], [x * 0.78 - 4, 30]], '#e23b3b'); } });
    const p = (t * 0.55) % 1; if (p < 0.4) { const e = p / 0.4; shape(ctx, oval(lerp(0, 32, e), lerp(-42, -92, e) - Math.sin(e * Math.PI) * 34, 8, 7, 3, 0.14), { fill: '#fff6d8', w: 3 }); } });
  ctx.restore();
  if (!r || !k) return;
  const f = Math.min(unit * 1.2, h * 0.3); drawDogFace(ctx, r.dog, s.x + f * 0.03, base + 4 * u - f * 0.46 + (1 - back(k)) * f, f, { t, mood: 'sad', cone: true });
  plate(ctx, s.x, s.w, r, base, h - base, u, false); void look; void small;
}
