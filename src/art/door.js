// 正面大門：紅門、歪掉的春字、門牌。open 0＝只有門縫漏光，1＝全開。
import { INK, blob, cached, clamp, curve, deviceScale, dot, inkOpen, layer, lerp, line, oval, pen, rng, shape, trace, withPen } from './pen.js';
import { drawGlyph } from './glyph.js';
import { drawCat } from './cat.js';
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
  const t = o.t || 0, op = clamp(o.open || 0), e = op * op * (3 - 2 * op), S = size / (H + F * 2);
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
      ctx.fillStyle = INK; for (let i = 0; i < 4; i++) { const q = (Math.sin(t * (2.1 + i * 0.7) + i * 2) + 1) / 2, x = 6 + q * (W - 26); ctx.fillRect(x, H - 6, 4, 6); ctx.fillRect(x + 8, H - 6, 4, 6); }
    }
    ctx.restore();
    // 門扇：左邊是鉸鏈，往外開。邊緣離觀眾越近越高
    const jig = op < 0.03 ? Math.max(0, Math.sin(t * 2.3)) * Math.sin(t * 47) * 0.5 : 0, gap = 1.6 + jig * 0.4;
    const fx = lerp(W - gap, W * 0.1, e), grow = Math.sin(e * Math.PI * 0.62) * 0.13, bottom = H - 4.5, ds = deviceScale(ctx);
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
  drawDoor(ctx, cx, fy + 5 * u - dh / 2, dh, { t, open: o.open, behind: o.behind });
  return { door: { x: cx, y: fy - dh / 2, h: dh }, floor: fy };
}
