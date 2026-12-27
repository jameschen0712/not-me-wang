// 「本局名場面」明信片，1080×1350。
/* 資料：
{
  owner: '小明',                       // 主人（玩家）的名字
  dogs: [{ id, dog, name, crumbs, cone }],  // 在場的狗 1～5 隻。id＝玩家 id、dog＝'yuan' 等、name＝玩家取的名字（1～8 字）
  cat: true|false|undefined,          // 要不要畫處長；不給就自動（被指到、或他是真兇才出場）
  obj: 'sofa', level: 1..3,           // 被審的那樣東西
  points: { [狗的 id]: 目標 id 或 'cat' },   // 這次問話誰指誰；沒指的不用給
  liar: id 或 'cat' 或 null,          // 真兇，頭上蓋章
  title: '…',                         // 一句話；不給就自動寫（例如「沒有一隻狗指對」）
  date: '2026.12.28'                  // 可省略
}
view 對應：court.log[i] 給 obj 與 points；truthMap／truth.items 的 culprit 給 liar。 */
import { INK, blob, clamp, dot, line, oval, shape, withPen } from './pen.js';
import { drawDogArm, drawDogFace } from './dog-face.js';
import { drawCatFace } from './cat.js';
import { drawObject } from './objects.js';
import { drawOwnerHand } from './owner.js';
import { drawLogo } from './glyph.js';

const FONT = '"PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei","Heiti TC",sans-serif';
export const POSTCARD_URL = 'jameschen0712.github.io/not-me-wang';
const NAMES = { sofa: '沙發', slipper: '拖鞋', cake: '肉泥蛋糕', plant: '盆栽', paper: '衛生紙', pillow: '枕頭', beanbag: '懶骨頭', chair: '木椅', trash: '垃圾桶', flour: '麵粉袋', shoe: '皮鞋', bear: '布偶熊' };
// 每種隻數的站位 [x, y, 臉大小]，y 是臉的中心
const SEATS = {
  1: [[540, 830, 560]], 2: [[290, 840, 480], [790, 840, 480]],
  3: [[236, 850, 390], [540, 838, 380], [846, 850, 390]],
  4: [[290, 638, 304], [790, 638, 304], [290, 960, 304], [790, 960, 304]],
  5: [[300, 638, 298], [780, 638, 298], [196, 960, 298], [540, 960, 298], [884, 960, 298]],
  6: [[196, 638, 296], [540, 638, 296], [884, 638, 296], [196, 960, 296], [540, 960, 296], [884, 960, 296]],
};

function text(ctx, s, x, y, size, o = {}) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.textAlign = o.align || 'center'; ctx.textBaseline = 'middle'; const w8 = o.weight || 900;
  ctx.font = `${w8} ${size}px ${FONT}`; const tw = ctx.measureText(s).width; if (o.max && tw > o.max) { size *= o.max / tw; ctx.font = `${w8} ${size}px ${FONT}`; }
  if (o.drop) { ctx.strokeStyle = o.drop; ctx.lineWidth = size * 0.24; ctx.strokeText(s, x, y + size * 0.1); }
  if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = size * (o.sw || 0.22); ctx.strokeText(s, x, y); }
  ctx.fillStyle = o.fill || INK; ctx.fillText(s, x, y); ctx.restore(); return Math.min(tw, o.max || tw);
}
function wall(ctx) {
  ctx.fillStyle = '#e9f0e4'; ctx.fillRect(0, 0, 1080, 1350); ctx.fillStyle = '#83c3a8'; ctx.fillRect(0, 800, 1080, 360); ctx.fillStyle = '#2f7d63'; ctx.fillRect(0, 796, 1080, 10);
  for (let i = 0; i < 12; i++) { const y = 1110 - i * 62, low = y > 800; ctx.fillStyle = low ? 'rgba(255,255,255,.5)' : 'rgba(47,125,99,.36)'; ctx.fillRect(0, y, 1080, 4); ctx.fillStyle = low ? 'rgba(255,255,255,.28)' : 'rgba(47,125,99,.2)'; ctx.fillRect(0, y - 31, 1080, 2); for (const [x, al] of [[14, 'left'], [1066, 'right']]) text(ctx, String(20 + i * 10), x, y - 17, 22, { align: al, weight: 800, fill: low ? '#fff' : '#2f7d63' }); }
  ctx.fillStyle = '#b79a6b'; ctx.fillRect(0, 1112, 1080, 60); ctx.fillStyle = '#5b3f2a'; ctx.fillRect(0, 1108, 1080, 8);
}
function stamp(ctx, s, x, y, size, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.font = `900 ${size}px ${FONT}`; const w = ctx.measureText(s).width + size * 0.6, h = size * 1.5;
  const box = (q, fill, stroke, lw) => { ctx.beginPath(); ctx.moveTo(-w / 2 + q, -h / 2 + q + 2); ctx.lineTo(w / 2 - q, -h / 2 + q - 2); ctx.lineTo(w / 2 - q + 1, h / 2 - q + 1); ctx.lineTo(-w / 2 + q - 1, h / 2 - q); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); } };
  box(-size * 0.1, '#fffef8', INK, size * 0.05); box(size * 0.03, null, '#d62f2f', size * 0.1); box(size * 0.14, null, '#d62f2f', size * 0.03); text(ctx, s, 0, size * 0.04, size, { fill: '#d62f2f', stroke: '#d62f2f', sw: 0.04 }); ctx.restore();
}

function autoTitle(d, nameOf) {
  const ps = Object.entries(d.points || {}), right = ps.filter(([f, to]) => to === d.liar && f !== d.liar), lie = d.points && d.points[d.liar];
  if (lie) return `${nameOf(d.liar)}咬的，還敢指${nameOf(lie)}`;
  if (!d.liar) return '到底是誰？';
  if (!right.length) return d.liar === 'cat' ? '都不是狗，是處長！' : '沒有一隻狗指對';
  return right.length === 1 ? `只有${nameOf(right[0][0])}說實話` : right.length === ps.length ? '大家都指對了，牠還裝' : `${right.length} 隻狗指對了`;
}

export function drawPostcard(ctx, w, h, d) {
  const pts = d.points || {}, dogs = (d.dogs || []).slice(0, 5), showCat = d.cat ?? (d.liar === 'cat' || Object.values(pts).includes('cat'));
  const cast = [...dogs]; if (showCat) cast.splice(Math.min(cast.length, cast.length >= 5 ? 5 : cast.length), 0, { id: 'cat', cat: true, name: '處長' });
  const seats = SEATS[Math.max(1, Math.min(6, cast.length))], at = {}; cast.forEach((c, i) => { at[c.id] = { x: seats[i][0], y: seats[i][1], f: seats[i][2], c }; });
  const nameOf = id => (at[id] ? at[id].c.name : id === 'cat' ? '處長' : '');
  const S = Math.max(w / 1080, h / 1350);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip(); ctx.translate((w - 1080 * S) / 2, (h - 1350 * S) / 2); ctx.scale(S, S);
  wall(ctx);
  // 上方紅色大標：這是誰咬的？
  withPen({ k: 1.6 }, () => {
    shape(ctx, [[-30, -30, 1], [1110, -30, 1], [1110, 262, 1], [540, 282], [-30, 268, 1]], { fill: '#e23b3b', w: 9, n: 8 });
    text(ctx, `${d.owner || '主人'}問：`, 56, 58, 46, { align: 'left', fill: '#fff6e4', max: 700 });
    ctx.save(); ctx.translate(540, 168); ctx.rotate(-0.025); [...'這是誰咬的？'].forEach((ch, i) => { ctx.save(); ctx.translate((i - 2.5) * 166, [2, -5, 4, -6, 3, -4][i]); ctx.rotate([-0.05, 0.03, -0.03, 0.05, -0.04, 0.09][i]); text(ctx, ch, 0, 0, 158, { fill: '#ffcf24', stroke: INK, drop: INK, sw: 0.2 }); ctx.restore(); }); ctx.restore();
  });
  // 證物：主人的手從右邊指著
  const three = cast.length <= 3, oy = three ? 530 : 456, os = (three ? 1.5 : 1.06) * ({ sofa: 0.96, beanbag: 1.02, flour: 1.06, trash: 1.02, paper: 1.02, plant: 1.02, bear: 1.12, chair: 1.1 }[d.obj] || 1.22);
  withPen({ k: 1.3 }, () => {
    const pw = three ? 500 : 352, ph = three ? 280 : 196, py = oy - ph * 0.42, px = three ? 520 : 480;
    ctx.save(); ctx.translate(px, py); ctx.rotate(-0.02);
    shape(ctx, [[-pw / 2, -ph / 2, 1], [pw / 2, -ph / 2 + 3, 1], [pw / 2 + 2, ph / 2, 1], [-pw / 2 - 3, ph / 2 - 2, 1]], { fill: '#fff8ea', w: 6, n: 4 });
    ctx.save(); ctx.beginPath(); ctx.rect(-pw / 2 + 6, -ph / 2 + 6, pw - 12, ph - 12); ctx.clip(); drawObject(ctx, d.obj, d.level || 1, 0, ph * 0.29, os, { t: 2.1 }); ctx.restore();
    ctx.restore();
    // 左邊的證物牌
    const lx = (px - pw / 2) / 2 + 2; ctx.save(); ctx.translate(lx, py + 4); ctx.rotate(-0.05); shape(ctx, [[-104, -56, 1], [104, -58, 1], [106, 56, 1], [-105, 58, 1]], { fill: '#ffcf24', w: 6, n: 4 }); text(ctx, '證物', 0, -28, 32, { fill: INK, weight: 800 }); text(ctx, NAMES[d.obj] || '', 0, 20, 56, { fill: INK, max: 188 }); ctx.restore();
    drawOwnerHand(ctx, px + pw / 2 + 26, py + 6, three ? 330 : 250, { pose: 'point', angle: Math.PI - 0.04, t: 0.14, reach: 700 });
  });
  // 名牌先畫在腳邊、狗、長手、章
  const order = Object.values(at).sort((a, b) => a.y - b.y), hit = {}; for (const to of Object.values(pts)) hit[to] = (hit[to] || 0) + 1;
  // 上下互指時一隻走左邊、一隻走右邊，手才不會疊在一起
  const sideOf = (a, b) => (Math.abs(b.x - a.x) < 40 ? (a.x > 540 ? -1 : 1) * (b.y > a.y ? -1 : 1) : b.x > a.x ? 1 : -1);
  for (const a of order) {
    const c = a.c, to = at[pts[c.id]], guilty = d.liar === c.id;
    if (c.cat) drawCatFace(ctx, a.x, a.y, a.f * 0.98, { t: 1 });
    else drawDogFace(ctx, c.dog, a.x + a.f * 0.03, a.y, a.f, { t: 1.32, blink: false, mood: guilty ? (to ? 'smug' : 'away') : (hit[c.id] || 0) >= 2 || (hit[c.id] && !to) ? 'shock' : to ? 'angry' : 'innocent', crumbs: c.crumbs || [], cone: c.cone, hide: to ? (sideOf(a, to) > 0 ? 'right' : 'left') : undefined, tail: guilty ? 0.7 : 0, tailAmp: guilty ? 0.4 : 0, look: to ? { x: clamp((to.x - a.x) / 260, -1, 1), y: clamp((to.y - a.y) / 260, -0.15, 1) } : undefined });
  }
  const used = {}; let busy = 0; // busy：手從真兇頭的哪一側來，章就蓋另一側
  for (const a of order) {
    const to = at[pts[a.c.id]]; if (!to || a.c.cat || to === a) continue;
    const s = sideOf(a, to), n = (used[to.c.id] = (used[to.c.id] || 0) + 1) - 1, f = a.f, sx = a.x + s * f * (Math.abs(to.y - a.y) > 60 && Math.abs(to.x - a.x) < 120 ? 0.27 : 0.14), sy = a.y + f * 0.29;
    let ex, ey;
    if (Math.abs(to.y - a.y) < 60) { ex = to.x - s * to.f * 0.25; ey = to.y + to.f * (0.2 + n * 0.1); } // 同一排：指胸口，不擋臉
    else if (to.y > a.y) { const q = clamp((a.x - to.x) / 340, -1, 1); ex = to.x + q * to.f * 0.33 + (Math.abs(q) < 0.2 ? s * to.f * 0.37 : 0) + n * 18; ey = to.y - to.f * (Math.abs(q) < 0.2 ? 0.2 : 0.24); } // 指下面那排：從頭頂或側面
    else { const q = clamp((a.x - to.x) / 340, -1, 1); ex = to.x + (Math.abs(q) < 0.2 ? s * to.f * 0.3 : q * to.f * 0.27) + n * 18; ey = to.y + to.f * 0.3; } // 指上面那排：從腳邊
    if (to.c.id === d.liar && ey < to.y - to.f * 0.1) busy += Math.sign(ex - to.x);
    drawDogArm(ctx, a.c.dog, sx, sy, ex, ey, f);
  }
  for (const a of order) { const c = a.c, s = a.f / 300; ctx.save(); ctx.translate(a.x, a.y + a.f * 0.5 + 4); ctx.font = `900 ${34 * Math.min(1.2, s)}px ${FONT}`; const tw = Math.min(ctx.measureText(c.name).width, a.f * 0.92), bh = 50 * Math.min(1.2, s), bw = tw + 34, g = d.liar === c.id; ctx.fillStyle = INK; ctx.fillRect(-bw / 2 - 4, -bh / 2 - 4, bw + 8, bh + 8); ctx.fillStyle = g ? '#e23b3b' : c.cat ? '#fff8ea' : '#ffcf24'; ctx.fillRect(-bw / 2, -bh / 2, bw, bh); text(ctx, c.name, 0, 2, 34 * Math.min(1.2, s), { fill: g ? '#fffef8' : INK, max: a.f * 0.92 }); ctx.restore(); }
  const L = at[d.liar]; if (L) { const q = busy > 0 || (three && L.x > 800) ? -1 : 1, sx = clamp(L.x + q * L.f * (three ? 0.29 : 0.34), 96, 984); stamp(ctx, '真兇', sx, L.y - L.f * (three ? 0.36 : 0.3), L.f * 0.2, q * 0.17); }
  // 頁尾：標題字、網址
  withPen({ k: 1.6 }, () => shape(ctx, [[-30, 1166, 1], [540, 1158], [1110, 1168, 1], [1110, 1390, 1], [-30, 1390, 1]], { fill: '#2f7d63', w: 9, n: 8 }));
  drawLogo(ctx, 248, 1260, 430, { t: 1.7 });
  text(ctx, d.title || autoTitle(d, nameOf), 1040, 1218, 48, { align: 'right', fill: '#ffcf24', max: 540 });
  text(ctx, POSTCARD_URL, 1040, 1276, 31, { align: 'right', fill: '#fffef8', weight: 800, max: 540 });
  text(ctx, ['換你來抓兇手', d.date].filter(Boolean).join('　'), 1040, 1320, 26, { align: 'right', fill: '#bfe6d3', weight: 700, max: 540 });
  ctx.restore();
}
void line; void oval; void dot; void blob;
