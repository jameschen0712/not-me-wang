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
