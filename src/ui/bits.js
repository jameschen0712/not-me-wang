// 介面自己畫的小零件：指人的角度、點心、物品縮圖、尾巴晃動紀錄
import { drawObject } from './deps.js'
const INK = '#2a2025'

// 從 A 狗指向 B：{cx,cy,f} 是臉的中心與大小。指尖停在對方臉的外緣；off＝好幾隻指同一隻時錯開的角度
export function reach(A, B, off = 0) {
  const s = B.cx < A.cx - 5 ? -1 : 1, x0 = A.cx + s * A.f * 0.12, y0 = A.cy + A.f * 0.27, hx = B.cx - B.f * 0.04, hy = B.cy + B.f * 0.02
  const a = Math.atan2(hy - y0, hx - x0) + off, ux = Math.cos(a), uy = Math.sin(a), R = B.f * (uy > 0.5 ? 0.45 : 0.37)
  return { x0, y0, x1: hx - ux * R, y1: hy - uy * R, side: s < 0 ? 'left' : 'right' }
}
// 骨頭餅乾
export function drawTreat(ctx, x, y, s, rot = -0.4, color = '#e9b45c') {
  if (s <= 0) return
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.lineJoin = 'round'
  const p = () => { ctx.beginPath(); ctx.moveTo(-s * 0.6, -s * 0.24); ctx.lineTo(s * 0.6, -s * 0.24); ctx.arc(s * 0.78, -s * 0.3, s * 0.3, Math.PI * 0.85, Math.PI * 0.35); ctx.arc(s * 0.78, s * 0.3, s * 0.3, -Math.PI * 0.35, -Math.PI * 0.85); ctx.lineTo(-s * 0.6, s * 0.24); ctx.arc(-s * 0.78, s * 0.3, s * 0.3, -Math.PI * 0.15, Math.PI * 1.35); ctx.arc(-s * 0.78, -s * 0.3, s * 0.3, Math.PI * 0.65, Math.PI * 0.15); ctx.closePath() }
  p(); ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, s * 0.28); ctx.stroke(); ctx.fillStyle = color; ctx.fill()
  ctx.fillStyle = 'rgba(122,74,42,.45)'; for (const q of [-0.35, 0, 0.35]) { ctx.beginPath(); ctx.arc(q * s, 0, s * 0.07, 0, 7); ctx.fill() }
  ctx.restore()
}
// 把物品塞進一個方框裡（自動量出圖的大小）
const box = {}
function measure(id, level) {
  const k = id + level; if (box[k]) return box[k]
  const S = 400, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true })
  drawObject(x, id, level, S / 2, S * 0.7, 1, { t: 0, shake: 0 })
  const d = x.getImageData(0, 0, S, S).data; let a = S, b = S, e = 0, f = 0
  for (let j = 0; j < S; j += 2) for (let i = 0; i < S; i += 2) if (d[(j * S + i) * 4 + 3] > 40) { if (i < a) a = i; if (i > e) e = i; if (j < b) b = j; if (j > f) f = j }
  if (e <= a) { a = 150; e = 250; b = 180; f = 280 }
  return box[k] = { cx: (a + e) / 2 - S / 2, cy: (b + f) / 2 - S * 0.7, s: Math.max(e - a, f - b), w: e - a, h: f - b, top: S * 0.7 - b }
}
export const objTop = (id, level) => measure(id, level).top   // 物品最高點離地多高（scale=1）
export function objectIn(ctx, id, level, cx, cy, size, o = {}) {
  const m = measure(id, level), k = o.fit ? Math.min(size / m.w, o.fit / m.h) : size / m.s
  drawObject(ctx, id, level, cx - m.cx * k, cy - m.cy * k, k, { t: o.t || 0, shake: o.shake || 0 })
}
// 小狗頭（先畫好存起來，很多地方會重複用）
import { drawDogFace, drawCatFace } from './deps.js'
let heads = {}, headPx = 0
export function head(ctx, dog, x, y, s, mood = 'innocent') {
  const S = Math.ceil(s / 16) * 16, k = dog + S + mood
  if (!heads[k]) {
    if ((headPx += S * S * 4) > 5e6) { for (const q in heads) heads[q].width = heads[q].height = 0; heads = {}; headPx = S * S * 4 }   // 不同大小越積越多，超過約 20MB 就整批重來
    const c = document.createElement('canvas'); c.width = c.height = S * 2; const g = c.getContext('2d'); g.scale(2, 2)
    if (dog === 'cat') drawCatFace(g, S / 2, S * 0.54, S * 0.9, { t: 0 }); else drawDogFace(g, dog, S / 2, S * 0.54, S * 0.9, { t: 0.5, mood, bark: 0, tail: 0, tailAmp: 0, look: { x: 0, y: 0 } }); heads[k] = c }
  ctx.drawImage(heads[k], x - s / 2, y - s / 2, s, s)
}
export function badge(ctx, dog, x, y, s, bg = '#fff8ea') {
  ctx.save(); ctx.fillStyle = bg; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, s * 0.07); ctx.beginPath(); ctx.arc(x, y, s / 2, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, s / 2 - 1, 0, 7); ctx.clip(); head(ctx, dog, x, y + s * 0.05, s); ctx.restore()
}
// 尾巴晃多大：像測謊機的鋸齒線
export const wagColor = v => v < 0.25 ? '#2f7d63' : v < 0.45 ? '#c77a12' : '#e23b3b'
export function wagLine(ctx, x, y, w, h, v) {
  ctx.save(); ctx.strokeStyle = wagColor(v); ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.beginPath(); const n = 9; ctx.moveTo(x, y)
  for (let i = 1; i <= n; i++) ctx.lineTo(x + i / n * w, i === n ? y : y + (i % 2 ? -1 : 1) * h / 2 * Math.min(1, v * 1.35 + 0.06) * (0.65 + 0.35 * Math.abs(Math.sin(i * 2.7)))); ctx.stroke(); ctx.restore()
}
// 領帶：這局當主人的標誌
export function tie(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = '#2f74d0'; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2.5, s * 0.06); ctx.lineJoin = 'round'
  ctx.beginPath(); ctx.moveTo(-s * 0.12, s * 0.16); ctx.lineTo(-s * 0.22, s * 0.78); ctx.lineTo(0, s); ctx.lineTo(s * 0.22, s * 0.78); ctx.lineTo(s * 0.12, s * 0.16); ctx.closePath(); ctx.fill(); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(-s * 0.2, -s * 0.04); ctx.lineTo(s * 0.2, -s * 0.04); ctx.lineTo(s * 0.12, s * 0.2); ctx.lineTo(-s * 0.12, s * 0.2); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore()
}
