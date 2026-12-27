// 正面大門：紅門、歪掉的春字、門牌。open 0＝只有門縫漏光，1＝全開。
import { INK, blob, cached, clamp, curve, deviceScale, dot, inkOpen, layer, lerp, line, oval, pen, rng, shape, trace, withPen } from './pen.js';
import { drawGlyph } from './glyph.js';
import { drawCat } from './cat.js';
import { drawOwnerHand } from './owner.js';
import { drawRoom, floorPos } from './room.js';
import { drawObject } from './objects.js';
import { drawDogFace } from './dog-face.js';
import { drawCatFace } from './cat.js';
const FONT = '"PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei","Heiti TC",sans-serif';
const W = 116, H = 200, F = 10; // 門洞寬高、門框厚

function leaf(g) { // 門扇本體（平面圖），開門時再切條做透視
  shape(g, [[1, 1, 1], [W / 2, 0], [W - 1, 1, 1], [W, H / 2], [W - 1, H - 1, 1], [W / 2, H], [1, H - 1, 1], [0, H / 2]], { fill: '#b4392f', w: 3.4, in: c => { blob(c, [[W * 0.86, 0], [W + 4, 0], [W + 4, H + 4], [W * 0.9, H + 4]], '#962c25'); } });
  for (const [x, y, h] of [[10, 12, 70], [64, 11, 71], [10, 116, 68], [64, 117, 67]]) shape(g, [[x, y, 1], [x + 42, y + 1, 1], [x + 41, y + h, 1], [x + 1, y + h - 1, 1]], { fill: '#c94a3e', w: 2.8, n: 3, in: c => { line(c, [[x + 3, y + h], [x + 4, y + 4], [x + 40, y + 4]], 3, '#db6a5a', 1, 1); } });
  g.save(); g.translate(W / 2, 47); g.rotate(-0.09);
  shape(g, [[0, -29, 1], [28, 0, 1], [1, 29, 1], [-28, 1, 1]], { fill: '#ff5a48', w: 3, n: 3, in: c => shape(c, [[0, -24, 1], [23, 0, 1], [1, 24, 1], [-23, 1, 1]], { w: 1.4, ink: '#ffcf24', n: 3 }) });
  drawGlyph(g, '春', 0, 0.5, 27, INK); g.restore();
  shape(g, [[34, 94, 1], [83, 95, 1], [82, 109, 1], [35, 108, 1]], { fill: '#1f5fae', w: 2.6, n: 3 });
  g.fillStyle = '#fffef8'; g.font = `900 11px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('汪公館', 58.5, 102.4);
  shape(g, oval(W - 12, 101, 6.4, 6.4, 2, 0.03), { fill: '#e9b45c', w: 2.8 }); dot(g, W - 14, 99, 1.8, '#fff3cf');
  // 門底有被抓過的痕跡
  for (let i = 0; i < 4; i++) line(g, [[70 + i * 5, 150 + i * 2], [68 + i * 5, 162], [69 + i * 5, 174 - i * 2]], 1.8, '#7d211b');
}

// (cx,cy) 中心、size＝含門框總高。behind(ctx, x, y, w, h) 可自訂門後畫面（已裁切好）；不給就是一屋子暖光和坐著等你的處長
export function drawDoor(ctx, cx, cy, size, o = {}) {
  const t = o.t || 0, kn = clamp(o.knock || 0), op = clamp(o.open || 0), e = op * op * (3 - 2 * op), S = size / (H + F * 2);
  ctx.save(); ctx.translate(cx, cy); ctx.scale(S, S); ctx.translate(-W / 2, -H / 2 + F / 2);
  withPen({ k: pen.k * clamp(Math.pow(300 / Math.max(40, size), 0.3), 0.8, 1.5), lod: 1 }, () => {
    // 門框
    shape(ctx, [[-F, H + 2, 1], [-F - 1, -F, 1], [W / 2, -F - 1.4], [W + F, -F, 1], [W + F, H + 2, 1]], { fill: '#8a5f3f', w: 3.6, n: 4, in: c => blob(c, [[W + 2, -F], [W + F + 3, -F], [W + F + 3, H + 6], [W + 2, H + 6]], '#6f4a30') });
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    ctx.fillStyle = '#ffe9a8'; ctx.fillRect(0, 0, W, H);
    if (op > 0.02) {
      if (o.behind) o.behind(ctx, 0, 0, W, H);
      else {
        const g = ctx.createRadialGradient(W * 0.6, H * 0.55, 8, W * 0.6, H * 0.6, H * 0.75); g.addColorStop(0, '#fffbe6'); g.addColorStop(0.55, '#ffe08a'); g.addColorStop(1, '#f0a850'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#d99a5c'; ctx.fillRect(0, H * 0.84, W, H * 0.16); line(ctx, [[0, H * 0.84], [W, H * 0.84]], 2.4, '#8a5f49', 1, 1);
        drawCat(ctx, W * 0.6, H * 0.94, 0.78, { t, act: 'sit', dir: 1 });
      }
    } else { // 還沒開：門縫下有腳影跑來跑去
      // knock 1→0：敲門瞬間四隻腳一起彈離地面，落地時打滑
      const leap = kn > 0.35 ? Math.sin((1 - kn) / 0.65 * Math.PI) : 0, slip = kn > 0 && kn <= 0.35 ? Math.sin(kn * 60) * 3 * kn : 0, fr = kn > 0 ? 0 : t;
      for (let i = 0; i < 4; i++) { const q = (Math.sin((fr || Math.floor(t)) * (2.1 + i * 0.7) + i * 2) + 1) / 2, x = 6 + q * (W - 30) + slip, y = H - leap * (8 + i * 2); for (const d of [0, 9]) { ctx.fillStyle = INK; ctx.fillRect(x + d + 0.6, y - 12, 4.4, 11); dot(ctx, x + d + 3.4, y - 1.6, 4, INK, 2.4); } }
    }
    ctx.restore();
    // 門扇：左邊是鉸鏈，往外開。邊緣離觀眾越近越高
    const jig = op < 0.03 ? Math.max(0, Math.sin(t * 2.3)) * Math.sin(t * 47) * 0.5 + Math.sin(t * 90) * 1.6 * kn : 0, gap = 1.6 + jig * 0.4;
    const fx = lerp(W - gap, W * 0.1, e), grow = Math.sin(e * Math.PI * 0.62) * 0.13, bottom = H - 9 + (kn > 0.75 ? -1 : 0), ds = deviceScale(ctx);
    const q = Math.min(6, Math.ceil(ds * 4) / 4), c = cached(`leaf|${q}`, (W + 8) * q, (H + 8) * q, g => { g.scale(q, q); g.translate(4, 4); withPen({ k: 1 }, () => leaf(g)); });
    if (op < 0.005) ctx.drawImage(c, -4 + jig, -4 - 0.5, W + 8 - gap, bottom + 8);
    else {
      const N = 30, thick = Math.sin(clamp(e * 1.2) * Math.PI / 2) * 6 * (fx > 0 ? 1 : 1);
      // 門的厚度
      const yT = -grow * H * 0.5, yB = bottom + grow * H * 0.42;
      shape(ctx, [[fx - 1, yT, 1], [fx + thick, yT + thick * 0.3, 1], [fx + thick, yB - thick * 0.2, 1], [fx - 1, yB, 1]], { fill: '#7d211b', w: 3, n: 3 });
      for (let i = 0; i < N; i++) {
        const a = i / N, b = (i + 1) / N, z = u => u * (1 + grow) / (1 + grow * u); // 近大遠小
        const xa = lerp(0, fx, z(a)), xb = lerp(0, fx, z(b)), k = grow * (z(a) + z(b)) / 2, y0 = -k * H * 0.5, y1 = bottom + k * H * 0.42, x = Math.min(xa, xb), w = Math.abs(xb - xa) + 0.35;
        ctx.drawImage(c, (4 + a * W) * q, 2 * q, Math.max(1, W * q / N), (H + 4) * q, x, y0 - 2, w, y1 - y0 + 4);
      }
      ctx.fillStyle = `rgba(60,16,20,${0.36 * e})`; ctx.beginPath(); trace(ctx, [0, 0, fx, yT, fx, yB, 0, bottom]); ctx.fill();
    }
    // 漏出來的光
    ctx.save(); const pulse = 0.85 + Math.sin(t * 3) * 0.15;
    const wide = Math.max(0, W - fx), al = (0.42 + 0.2 * e) * pulse;
    const lg = ctx.createLinearGradient(0, H, 0, H + 60); lg.addColorStop(0, `rgba(255,214,110,${al})`); lg.addColorStop(1, 'rgba(255,214,110,0)'); ctx.fillStyle = lg;
    ctx.beginPath(); trace(ctx, [Math.max(0, fx) - 3, H, W + 3, H, W + 26 + wide * 0.3, H + 60, Math.max(0, fx) - 16 - wide * 0.4, H + 60]); ctx.fill();
    if (op < 0.4) { const sg = ctx.createLinearGradient(W - 4, 0, W + F, 0); sg.addColorStop(0, `rgba(255,226,140,${0.5 * pulse})`); sg.addColorStop(1, 'rgba(255,214,110,0)'); ctx.fillStyle = sg; ctx.fillRect(W - 1, 3, F, H - 4); }
    ctx.restore();
    if (kn > 0.3 && op < 0.03) for (const [x, q] of [[18, 0], [46, 1], [78, 2], [100, 3]]) line(ctx, [[x, H + 5 + (q % 2) * 2], [x + (x - 58) * 0.12, H + 13 + kn * 5]], 3 * kn + 0.6);
    if (op < 0.03) { // 插在鎖孔上晃的鑰匙
      ctx.save(); ctx.translate(W - 12 - gap * 0.8, 100); ctx.rotate(Math.sin(t * 9) * 0.22 + jig);
      line(ctx, [[0, 0], [0, 9]], 3); shape(ctx, oval(0, 14, 5, 5, 3), { w: 2.6, fill: '#cfd6da' }); dot(ctx, 0, 14, 2, '#b4392f');
      for (const r of [-0.5, 0.25]) { ctx.save(); ctx.translate(0, 17); ctx.rotate(r + Math.sin(t * 13 + r * 5) * 0.2); shape(ctx, [[-3.4, 0, 1], [3.4, 0, 1], [2, 7, 1], [2, 19, 1], [5, 19, 1], [5, 22, 1], [-1.4, 23, 1], [-2, 7, 1]], { fill: r < 0 ? '#e9b45c' : '#cfd6da', w: 2.2, n: 2 }); ctx.restore(); }
      ctx.restore();
    }
  });
  ctx.restore();
}
void curve; void inkOpen; void layer; void rng;

// 門外的樓梯間：主人站的地方。牆、日光燈、鞋櫃、雨傘桶、信箱、腳踏墊，配一扇 drawDoor。直式只露一點，寬螢幕兩側才不會空
export function drawDoorScene(ctx, w, h, o = {}) {
  const t = o.t || 0, fy = h * 0.9, dh = Math.min(h * 0.8, w * 1.36), u = dh / 420, cx = w / 2, dw = dh * 0.31, ds = deviceScale(ctx);
  const bg = cached(`hall|${Math.round(w)}x${Math.round(h)}|${ds.toFixed(2)}`, w * ds, h * ds, g => {
    g.scale(ds, ds); withPen({ k: 1, ink: '#5b463c' }, () => {
      g.fillStyle = '#efe3c6'; g.fillRect(0, 0, w, h); const wy = fy - 150 * u; g.fillStyle = '#7fae9c'; g.fillRect(0, wy, w, fy - wy); g.fillStyle = '#5d8c7b'; g.fillRect(0, wy - 5 * u, w, 6 * u);
      const sz = 38 * u; for (let y = 0; y * sz < fy - wy; y++) for (let x = Math.floor(-cx / sz) - 1; x * sz < w - cx; x++) { g.fillStyle = (x + y) % 3 ? 'rgba(255,255,255,.05)' : 'rgba(255,255,255,.13)'; g.fillRect(cx + x * sz + 1, wy + y * sz + 1, sz - 2, Math.min(sz - 2, fy - wy - y * sz)); }
      g.fillStyle = '#b9a488'; g.fillRect(0, fy, w, h - fy); line(g, [[0, fy], [w, fy]], 4 * u, undefined, 1, 1); for (let i = -9; i < 10; i++) line(g, [[cx + i * 62 * u, fy + 2], [cx + i * 92 * u, h]], 2 * u, '#9a8567', 1, 1);
      const L = cx - dw - 24 * u, Rr = cx + dw + 24 * u; // 門框兩側
      // 左：鞋櫃，上面一盆小仙人掌與鑰匙盤
      const box = (x, y, bw, bh, c, k = 4) => shape(g, [[x, y, 1], [x + bw, y - 1, 1], [x + bw + 1, y + bh, 1], [x - 1, y + bh, 1]], { fill: c, w: k * u, n: 3, in: q => { q.fillStyle = 'rgba(60,30,20,.14)'; q.fillRect(x + bw * 0.8, y - 4, bw * 0.3, bh + 8); } });
      const sx = L - 170 * u; box(sx, fy - 118 * u, 150 * u, 116 * u, '#c98f5f'); for (const y of [-78, -40]) line(g, [[sx + 4 * u, fy + y * u], [sx + 146 * u, fy + y * u]], 4 * u, undefined, 1, 1);
      const shoe = (x, y, c, f = 1) => shape(g, [[x - 15 * u * f, y, 1], [x - 15 * u * f, y - 15 * u], [x - 4 * u * f, y - 14 * u], [x + 5 * u * f, y - 8 * u], [x + 16 * u * f, y - 6 * u], [x + 17 * u * f, y, 1]], { fill: c, w: 3 * u });
      [['#4f7fb8', 34, -81], ['#4f7fb8', 66, -81], ['#d9573f', 112, -81], ['#6d5a4c', 34, -43], ['#6d5a4c', 68, -43], ['#e6c25a', 110, -43], ['#8d7aa0', 40, -5], ['#8d7aa0', 76, -5], ['#c9b48e', 118, -5]].forEach(([c, x, y]) => shoe(sx + x * u, fy + y * u, c));
      shape(g, [[sx + 24 * u, fy - 146 * u, 1], [sx + 56 * u, fy - 146 * u, 1], [sx + 51 * u, fy - 119 * u, 1], [sx + 29 * u, fy - 119 * u, 1]], { fill: '#e08a4e', w: 3.4 * u, n: 3 }); shape(g, oval(sx + 40 * u, fy - 164 * u, 14 * u, 20 * u, 3, 0.05), { fill: '#7fae5f', w: 3.4 * u }); for (const [x, y] of [[36, -172], [45, -160], [37, -152]]) line(g, [[sx + (x - 3) * u, fy + y * u], [sx + (x + 3) * u, fy + (y - 3) * u]], 2 * u, '#fff8ea', 1, 1);
      // 樓下鄰居貼的公告
      g.save(); g.translate(sx + 84 * u, fy - 246 * u); g.rotate(-0.05); shape(g, [[-44 * u, -56 * u, 1], [44 * u, -56 * u, 1], [45 * u, 56 * u, 1], [-44 * u, 57 * u, 1]], { fill: '#fffaf0', w: 3 * u, n: 3 }); g.fillStyle = '#b4392f'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${17 * u}px ${FONT}`; g.fillText('請小聲一點', 0, -38 * u); for (const q of [-1, 1]) shape(g, oval(q * 17 * u, 2 * u, 6 * u, 13 * u, q + 3, 0.05, 10, q * -0.25), { fill: '#8a6a5c', w: 2.4 * u }); shape(g, oval(0, 2 * u, 16 * u, 16 * u, 3, 0.05), { fill: '#e8b98a', w: 2.6 * u }); for (const q of [-1, 1]) dot(g, q * 6 * u, -2 * u, 2 * u, '#5b463c'); dot(g, 0, 8 * u, 5 * u, '#8f2521', 4 * u); line(g, [[-24 * u, -18 * u], [24 * u, 22 * u]], 5 * u, '#e23b3b', 1, 1); g.fillStyle = '#5b463c'; g.font = `800 ${11.5 * u}px ${FONT}`; g.fillText('樓下鄰居 敬上', 0, 40 * u); g.restore();
      // 右：信箱、電鈴、雨傘桶
      for (let i = 0; i < 4; i++) { const x = Rr + (34 + (i % 2) * 62) * u, y = fy - (322 - (i >> 1) * 52) * u; box(x, y, 56 * u, 46 * u, i === 1 ? '#c94a3e' : '#cfd6da', 3); line(g, [[x + 12 * u, y + 14 * u], [x + 44 * u, y + 14 * u]], 5 * u, undefined, 1, 1); if (i === 1) shape(g, [[x + 14 * u, y - 7 * u, 1], [x + 46 * u, y - 10 * u, 1], [x + 44 * u, y + 14 * u, 1], [x + 14 * u, y + 14 * u, 1]], { fill: '#fffaf0', w: 2.4 * u, n: 2 }); }
      const ux = Rr + 74 * u; for (const [dx, a, c] of [[-10, -0.16, '#e6c25a'], [8, 0.05, '#4f7fb8'], [20, 0.2, '#d9573f']]) { g.save(); g.translate(ux + dx * u, fy - 40 * u); g.rotate(a); shape(g, [[-9 * u, 0, 1], [-7 * u, -62 * u], [0, -84 * u, 1], [7 * u, -62 * u], [9 * u, 0, 1]], { fill: c, w: 3.4 * u }); line(g, [[0, -84 * u], [0, -104 * u], [9 * u, -112 * u], [15 * u, -102 * u]], 5 * u, undefined, 1, 0.8); g.restore(); }
      shape(g, [[ux - 34 * u, fy - 66 * u, 1], [ux + 36 * u, fy - 66 * u, 1], [ux + 28 * u, fy - 2 * u, 1], [ux - 26 * u, fy - 2 * u, 1]], { fill: '#8fa9b8', w: 4 * u, n: 3 });
      if (w > 1000 * u) for (const s of [-1, 1]) { const x = cx + s * Math.min(w * 0.43, 560 * u); line(g, [[x, 0], [x, fy]], 22 * u, '#c9b48e', 1, 1); line(g, [[x + 6 * u, 0], [x + 6 * u, fy]], 6 * u, '#ab9470', 1, 1); }
      // 日光燈與光暈
      g.fillStyle = 'rgba(255,252,220,.26)'; g.beginPath(); g.moveTo(cx - 90 * u, 0); g.lineTo(cx + 90 * u, 0); g.lineTo(cx + 260 * u, fy); g.lineTo(cx - 260 * u, fy); g.fill();
      // 腳踏墊
      shape(g, [[cx - 104 * u, fy + 8 * u, 1], [cx + 104 * u, fy + 8 * u, 1], [cx + 122 * u, Math.min(h - 3, fy + 40 * u), 1], [cx - 122 * u, Math.min(h - 3, fy + 40 * u), 1]], { fill: '#a98a5e', w: 4 * u, n: 3 });
    });
  });
  ctx.drawImage(bg, 0, 0, w, h);
  const flick = (t % 7) < 0.12 || ((t % 7) > 0.2 && (t % 7) < 0.26); if (flick) { ctx.fillStyle = 'rgba(40,30,40,.16)'; ctx.fillRect(0, 0, w, h); } // 老公寓的燈會閃
  drawDoor(ctx, cx, fy + 5 * u - dh / 2, dh, { t, open: o.open, behind: o.behind, knock: o.knock });
  if (o.knock > 0) { const k = clamp(o.knock), S = dh * 0.44, near = k > 0.8 ? 1 : k > 0.5 ? 1 - Math.sin((0.8 - k) / 0.3 * Math.PI) * 0.6 : k > 0.42 ? 1 : k / 0.42 * 0.5; drawOwnerHand(ctx, cx + dh * 0.07 + (k < 0.42 ? (1 - k / 0.42) * S * 1.4 : 0), fy - dh * 0.47 + (k < 0.42 ? (1 - k / 0.42) * S * 1.1 : 0), S, { pose: 'knock', k: near, t, reach: 900 }); } // 叩、叩，手收回去
  return { door: { x: cx, y: fy - dh / 2, h: dh }, floor: fy };
}

// 開門那一刻（主人的手機）：給 drawDoorScene／drawDoor 的 behind 用。一片狼藉，正中間端坐一隻貓
//   objects：[{id, level}]，給這局真的壞掉的東西（最多挑 4 樣）；不給就用沙發、盆栽、衛生紙
export function drawCatMess(ctx, x, y, w, h, o = {}) {
  const t = o.t || 0, list = (o.objects && o.objects.length ? [...o.objects].sort((a, b) => b.level - a.level) : [{ id: 'sofa', level: 3 }, { id: 'plant', level: 3 }, { id: 'paper', level: 3 }]).slice(0, 4), k = Math.min(h / 340, w / 210);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x, y);
  ctx.save(); ctx.translate(-w * 0.4, 0); drawRoom(ctx, 0, w * 1.8, h, { t }); ctx.restore();
  [[0.24, 0.66, 0.62], [0.82, 0.7, 0.6], [0.16, 0.86, 0.6], [0.88, 0.92, 0.56]].forEach(([a, b, s], i) => { if (list[i]) drawObject(ctx, list[i].id, list[i].level, w * a, h * b, k * s, { t }); });
  const g = ctx.createRadialGradient(w / 2, h * 0.7, 4, w / 2, h * 0.7, h * 0.5); g.addColorStop(0, 'rgba(255,248,205,.72)'); g.addColorStop(1, 'rgba(255,240,180,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  drawCatFace(ctx, w * 0.5, h * 0.78, Math.min(w * 0.78, h * 0.42), { t });
  ctx.restore();
}

// 開門那一刻（狗的手機）：自己在門後。門關著時僵住瞪大眼，光照進來的瞬間坐好、頭上長出光環、眼神飄走
//   open 0..1 跟主人那邊同步；dog 自己；others 其他狗的 id；crumbs 自己臉上的碎屑；objects 同上；knock 0..1 敲門嚇到跳
export function drawBehindDoor(ctx, w, h, o = {}) {
  const t = o.t || 0, op = clamp(o.open || 0), e = op * op * (3 - 2 * op), kn = clamp(o.knock || 0), wide = w > h, k = Math.min(w / 390, h / 600), good = op > 0.12;
  const rw = Math.max(w, h * 0.95), rx = (w - rw) / 2; ctx.save(); ctx.translate(rx, 0); drawRoom(ctx, 0, rw, h, { t }); ctx.restore(); // 直式就裁中間一段，家具才不會縮得很小
  const list = (o.objects && o.objects.length ? [...o.objects].sort((a, b) => b.level - a.level) : [{ id: 'sofa', level: 3 }, { id: 'plant', level: 3 }]).slice(0, 3);
  [[24, 5], [78, 7], [50, 1]].forEach(([a, b], i) => { if (!list[i]) return; const p = floorPos(0, a, b, rw, h); drawObject(ctx, list[i].id, list[i].level, wide ? p.px : w / 2 + (a - 50) / 50 * w * 0.66, p.py, p.scale * 1.05, { t }); });
  // 還沒開門：屋裡是暗的
  ctx.fillStyle = `rgba(34,24,52,${0.56 * (1 - e)})`; ctx.fillRect(0, 0, w, h);
  // 從右邊門縫射進來的光，和主人長長的影子
  const dx = w * (1.02 - 0.14 * e); ctx.fillStyle = `rgba(255,240,180,${0.3 + 0.32 * e})`; ctx.beginPath(); trace(ctx, [w, h * 0.12, w, h * 0.98, w * (0.92 - 1.2 * e), h * 1.05, w * (0.97 - 0.95 * e), h * 0.5]); ctx.fill();
  if (e > 0.25) { ctx.save(); ctx.globalAlpha = (e - 0.25) * 0.5; const X = w * 0.98; for (const s of [0, 1]) blob(ctx, [[X, h * (0.86 + s * 0.05), 1], [w * (0.52 - s * 0.03), h * (0.8 + s * 0.07), 1], [w * (0.52 - s * 0.03), h * (0.835 + s * 0.07), 1], [X, h * (0.9 + s * 0.05), 1]], '#4a3345', 2); blob(ctx, [[w * 0.56, h * 0.79], [w * 0.3, h * 0.77], [w * 0.16, h * 0.82], [w * 0.3, h * 0.9], [w * 0.56, h * 0.92]], '#4a3345'); ctx.restore(); }
  // 其他狗：在後面排好
  const S = Math.min(w * (wide ? 0.42 : 1), h * (wide ? 0.78 : 0.56)), cy = h * (wide ? 0.6 : 0.7), od = (o.others || []).slice(0, 4), oS = S * (wide ? 0.46 : 0.4), hop = kn > 0.35 ? Math.sin((1 - kn) / 0.65 * Math.PI) : 0;
  od.map((id, i) => [id, i]).reverse().forEach(([id, i]) => { const [ax, up] = (wide ? [[-0.38, 0], [0.31, 0], [-0.24, 0.5], [0.2, 0.5]] : [[-0.33, 0.25], [0.3, 0.25], [-0.19, 1.05], [0.17, 1.05]])[i], x = w / 2 + ax * w, y = cy - S * (wide ? 0.06 : 0.55) - up * oS * 0.5; drawDogFace(ctx, id, x, y - hop * oS * 0.16, oS, { t: t + i, mood: good ? 'away' : 'shock', tail: Math.sin(t * 8 + i) * 0.3, blink: false }); });
  const wob = Math.sin(t * 40) * (good ? 0.6 : 1.8) * k; drawDogFace(ctx, o.dog || 'yuan', w / 2 + S * 0.03 + wob, cy - hop * S * 0.14, S, { t, mood: good ? 'innocent' : 'shock', crumbs: o.crumbs || [], tail: good ? Math.sin(t * 5) * 0.2 : 0.6, look: good ? { x: Math.sin(t * 1.4) > 0 ? -0.9 : 0.2, y: -0.7 } : { x: 1, y: 0 }, blink: false });
  if (good) { // 天使光環：掉下來、戴歪
    const q = clamp((op - 0.12) * 5), hy = cy - S * (wide ? 0.53 : 0.475) - (1 - q) * S * 0.4 + Math.sin(t * 2.6) * 3 * k; ctx.save(); ctx.translate(w / 2 - S * 0.02, hy); ctx.rotate(-0.12 + Math.sin(t * 1.9) * 0.04); ctx.scale(S / 200, S / 200);
    for (const [c, lw] of [[INK, 13], ['#ffcf24', 7]]) { ctx.beginPath(); ctx.ellipse(0, 0, 40, 11, 0, 0, 7); ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.stroke(); } ctx.restore(); }
  // 門：從右邊往裡推開的門板邊緣
  withPen({ k: k * 1.2 }, () => { shape(ctx, [[dx, -10, 1], [w + 20, -10, 1], [w + 20, h + 10, 1], [dx + w * 0.02 * e, h + 10, 1]], { fill: '#b4392f', w: 5, n: 3, in: c => { blob(c, [[w * 0.96, -10], [w + 20, -10], [w + 20, h + 10], [w * 0.97, h + 10]], '#8f2a22', 2); } }); if (e > 0.1) { dot(ctx, dx + 16 * k, h * 0.52, 11 * k, INK); dot(ctx, dx + 16 * k, h * 0.52, 7.4 * k, '#e9b45c'); } });
}
