// 首頁大圖：客廳被拆爛了，六隻狗排排坐，每一隻都不是我。
import { INK, blob, cached, clamp, cloud, curve, deviceScale, dot, hash, lerp, limb, line, oval, pen, shape, withPen } from './pen.js';
import { drawRoom, floorPos } from './room.js';
import { drawObject } from './objects.js';
import { drawDogFace } from './dog-face.js';
import { drawLogo } from './glyph.js';

function strip(ctx, pts, r) { // 掛滿牆的衛生紙
  limb(ctx, pts, [r, r * 1.05, r], { fill: '#fffdf6', w: r * 0.42, cap: false, ink: '#8a7568' });
  const f = curve(pts, false, 6); for (let i = 6; i < f.length - 4; i += 6) { const dx = f[i + 2] - f[i], dy = f[i + 3] - f[i + 1], d = Math.hypot(dx, dy) || 1; line(ctx, [[f[i] + dy / d * r * 0.7, f[i + 1] - dx / d * r * 0.7], [f[i] - dy / d * r * 0.7, f[i + 1] + dx / d * r * 0.7]], r * 0.17, '#c9bdb2', 0.6, 0.6); }
}
// 各隻狗的戲：平常的表情、多久演一次「看別的地方」
const ACT = { yuan: ['innocent', ['white']], mochi: ['away', ['brown']], awoo: ['innocent', []], chili: ['shock', []], sugar: ['neutral', ['white']], dou: ['smug', ['brown']] };

/* o.t 秒；o.bottom 留給按鈕的高度（預設 260，矮畫面自動縮）；o.top 留給標題的高度（不給就自動）；o.logo:true 直接把標題字畫好
   o.look {x,y} 眼睛跟著手指；o.bark {yuan:0..1,…} 點到誰誰叫；o.moods {yuan:'sad',…} 臨時換表情
   回傳 { title:{x,y,w,h}, dogs:[{id,x,y,r}], bottom }，標題位置與點擊範圍都用它 */
export function drawHomeScene(ctx, w, h, o = {}) {
  const t = o.t || 0, bottom = o.bottom == null ? Math.min(260, h * 0.45) : Math.min(o.bottom, h * 0.6), use = h - bottom, one = w / use > 1.55;
  const tw = Math.min(w * 0.9, use * (one ? 0.95 : 1.1), 760), th = o.top ?? tw * 0.36 + 14;
  const title = { x: w / 2, y: th / 2 + 6, w: tw, h: th };
  // 狗的站位：寬螢幕一排六隻，直式前三後三
  const room = use - th, seats = [];
  if (one) { const f = Math.min(w / 6.1, room * 1.02), gap = Math.min(w / 6.1, f * 1.12); ['sugar', 'mochi', 'yuan', 'awoo', 'chili', 'dou'].forEach((id, i) => seats.push([id, w / 2 + (i - 2.5) * gap, use - f * 0.5 - (i % 2 ? 6 : 0), f])); }
  else { const f = Math.min(w * 0.43, room * 0.56), gap = Math.min(w * 0.305, f * 0.95); [['sugar', -1], ['awoo', 0], ['dou', 1]].forEach(([id, x]) => seats.push([id, w / 2 + x * gap * 0.98, use - f * 1.0, f * 0.92])); [['mochi', -1], ['yuan', 0], ['chili', 1]].forEach(([id, x]) => seats.push([id, w / 2 + x * gap * 1.03, use - f * (x ? 0.46 : 0.42), f * (x ? 1 : 1.12)])); }
  const topDog = Math.min(...seats.map(q => q[2] - q[3] * 0.47)); title.y = Math.max(title.y, topDog * 0.47); // 直式上方較空，標題往下放到中間
  // 房間：把牆腳線擺在後排狗的腰部
  const fy = Math.max(h * 0.552, use - (one ? seats[0][3] * 0.62 : seats[0][3] * 0.95)), Hr = Math.max(h, fy / 0.55), ds = deviceScale(ctx);
  const k = Math.min(Hr / 340, w / 400);
  drawRoom(ctx, 0, w, Hr, { t });
  const mess = cached(`home|${Math.round(w)}x${Math.round(h)}|${bottom}|${th | 0}|${ds.toFixed(2)}`, w * ds, h * ds, g => {
    g.scale(ds, ds);
    withPen({ k: 1 }, () => {
      const at = (x, y) => floorPos(0, x, y, w, Hr);
      // 標題後方打淡，字才跳得出來
      const lg = g.createRadialGradient(w / 2, title.y, 10, w / 2, title.y, tw * 0.62); lg.addColorStop(0, 'rgba(255,244,220,.62)'); lg.addColorStop(0.6, 'rgba(255,244,220,.34)'); lg.addColorStop(1, 'rgba(255,244,220,0)'); g.fillStyle = lg; g.fillRect(0, 0, w, h);
      // 抓痕與爪印爬上牆
      for (const [x, y] of [[0.24, 0.3], [0.86, 0.46]]) for (let i = 0; i < 4; i++) line(g, [[w * x + i * 9 * k, fy * (1 - y * 0.6)], [w * x + (i * 9 - 5) * k, fy * (1 - y * 0.6) + 20 * k], [w * x + (i * 9 - 4) * k, fy * (1 - y * 0.6) + (42 - i * 4) * k]], 3 * k, '#a86a4a', 0.4, 0.2);
      for (let i = 0; i < 6; i++) { const x = w * 0.62 + i * 15 * k, y = fy - (60 + i * 19) * k, c = '#a5714f'; dot(g, x, y, 4.6 * k, c, 3.8 * k); for (const q of [-1, -0.35, 0.35, 1]) dot(g, x + q * 4.8 * k, y - (5.6 - Math.abs(q) * 1.8) * k, 1.7 * k, c); }
      // 衛生紙：從畫框一路掛到燈，再拖到地上
      const T = Math.max(fy - 150 * k, Math.min(title.y + th * 0.42, fy - 92 * k)); strip(g, [[-10, T + 26 * k], [w * 0.16, T + 44 * k], [w * 0.36, T + 6 * k], [w * 0.52, T + 40 * k], [w * 0.7, T + 14 * k], [w + 10, T + 58 * k]], 8.5 * k); strip(g, [[w * 0.7, T + 14 * k], [w * 0.73, T + 70 * k], [w * 0.69, T + 120 * k], [w * 0.75, fy + 8 * k]], 7.5 * k);
      const put = (id, lv, x, y, s = 1) => { const p = at(x, y); drawObject(g, id, lv, p.px, p.py, p.scale * s, { t: 0 }); };
      if (one) { put('sofa', 3, 24, 1, 1.02); put('plant', 3, 83, 2); put('paper', 2, 62, 0); put('bear', 3, 47, 1); }
      else { put('sofa', 3, 27, 0, 1); put('plant', 3, 82, 1, 0.9); }
      // 前景地板：按鈕會蓋在這裡，只放零星的渣，邊緣熱鬧、中間留白
      const n = Math.round(10 + w / 60); for (let i = 0; i < n; i++) { const x = hash(i * 3 + 1) * w, y = lerp(use - 6, h, hash(i * 5 + 2) ** 1.3), r = (4 + hash(i + 7) * 6) * k; if (Math.abs(x - w / 2) < w * 0.3 && y > use + 14) continue; if (i % 3) shape(g, cloud(x, y, r * 1.2, r, 6, i, 0.24), { raw: true, fill: '#fffdf6', w: 2.4 * k }); else shape(g, [0, 1, 2, 3, 4].map(q => { const a = q / 5 * 6.28 + i, z = r * (0.7 + hash(i * 7 + q) * 0.6); return [x + Math.cos(a) * z, y + Math.sin(a) * z * 0.7, 1]; }), { fill: ['#d9573f', '#4f9aa8', '#7b4a2a'][i / 3 % 3 | 0], w: 2.4 * k, n: 2 }); }
    });
  });
  ctx.drawImage(mess, 0, 0, w, h);
  // 還在飄的羽毛與棉絮：罪證確鑿
  withPen({ k: 1 }, () => { for (let i = 0; i < 9; i++) { const p = (t * 0.07 + hash(i * 3)) % 1, x = hash(i + 11) * w + Math.sin(t * 0.9 + i * 2) * 16 * k, y = lerp(th * 0.7, use, p), r = (4.4 + hash(i) * 3) * k; ctx.save(); ctx.globalAlpha *= Math.sin(p * Math.PI); ctx.translate(x, y); ctx.rotate(Math.sin(t * 1.2 + i) * 0.7); shape(ctx, i % 2 ? [[-r * 1.5, 0], [0, -r * 0.7], [r * 1.6, -r * 0.3, 1], [r * 0.4, r * 0.6]] : cloud(0, 0, r, r * 0.86, 6, i, 0.24), { raw: !(i % 2), fill: '#fffdf6', w: 2.2 * k }); ctx.restore(); } });
  // 六隻狗：每 9 秒一起往門口瞄一眼（好像聽到鑰匙聲），嚇一跳，再若無其事
  const cyc = t % 9, scare = cyc > 7.2 && cyc < 8.1, whist = cyc >= 8.1;
  for (const [id, x, y, f] of seats) {
    const [base, crumbs] = ACT[id], bark = (o.bark && o.bark[id]) || 0, i = id.charCodeAt(0) + id.charCodeAt(1);
    const mood = (o.moods && o.moods[id]) || (scare ? 'shock' : whist ? 'away' : id === 'chili' ? (t % 5 < 1.2 ? 'shock' : 'innocent') : base);
    ctx.save(); ctx.beginPath(); ctx.ellipse(x - f * 0.03, y + f * 0.47, f * 0.33, f * 0.05, 0, 0, 7); ctx.fillStyle = 'rgba(80,35,30,.24)'; ctx.fill(); ctx.restore();
    drawDogFace(ctx, id, x, y + (scare ? -Math.abs(Math.sin((cyc - 7.2) * 9)) * f * 0.03 : 0), f, { t: t + i * 0.37, mood, bark, crumbs, tail: Math.sin(t * 2.4 + i) * 0.35, tailAmp: 0.1, look: scare ? { x: -1, y: 0 } : mood === 'away' || !o.look ? undefined : o.look });
  }
  if (o.logo) drawLogo(ctx, title.x, title.y, title.w, { t });
  return { title, dogs: seats.map(([id, x, y, f]) => ({ id, x, y, r: f * 0.4 })).reverse(), bottom };
}
void INK; void blob; void oval; void pen; void clamp;
