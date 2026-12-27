// 介面自己畫的小零件：伸出去指人的腳、點心、汗、物品縮圖、尾巴晃動紀錄
import { drawObject } from './deps.js'
const INK = '#2a2025'

export function drawPaw(ctx, x0, y0, x1, y1, k, color, mark, r) {
  const x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k, a = Math.atan2(y1 - y0, x1 - x0)
  const mx = (x0 + x) / 2, my = (y0 + y) / 2 + Math.abs(x - x0) * 0.12
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  const arm = () => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x, y) }
  arm(); ctx.strokeStyle = INK; ctx.lineWidth = r * 1.9 + 7; ctx.stroke(); arm(); ctx.strokeStyle = color; ctx.lineWidth = r * 1.9; ctx.stroke()
  ctx.translate(x, y); ctx.rotate(a)
  ctx.fillStyle = color; ctx.strokeStyle = INK; ctx.lineWidth = 3.5
  ctx.beginPath(); ctx.ellipse(r * 0.3, 0, r * 1.45, r * 1.2, 0, 0, 7); ctx.fill(); ctx.stroke()
  ctx.beginPath(); ctx.ellipse(r * 1.75, -r * 0.1, r * 1.0, r * 0.42, 0, 0, 7); ctx.fill(); ctx.stroke()   // 伸出來指人的那根腳趾
  ctx.fillStyle = mark; ctx.beginPath(); ctx.ellipse(r * 0.55, 0, r * 0.6, r * 0.75, 0, 0, 7); ctx.fill()
  ctx.lineWidth = 2.5; for (const s of [-0.5, 0.45]) { ctx.beginPath(); ctx.moveTo(r * 0.95, s * r); ctx.lineTo(r * 1.55, s * r * 1.05); ctx.stroke() }
  ctx.restore()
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
export function sweat(ctx, x, y, s, t) {
  ctx.save(); ctx.fillStyle = '#7fd0f0'; ctx.strokeStyle = INK; ctx.lineWidth = 2
  for (let i = 0; i < 3; i++) { const k = (t * 1.3 + i * 0.34) % 1, sx = x + (i - 1) * s * 0.42 + (i === 1 ? s * 0.32 : 0), sy = y + k * s * 0.4; ctx.globalAlpha = 1 - k * 0.7; const r = s * 0.075
    ctx.beginPath(); ctx.moveTo(sx, sy - r * 2); ctx.quadraticCurveTo(sx + r * 1.5, sy + r * 0.4, sx, sy + r); ctx.quadraticCurveTo(sx - r * 1.5, sy + r * 0.4, sx, sy - r * 2); ctx.fill(); ctx.stroke() }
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
const heads = {}
export function head(ctx, dog, x, y, s, mood = 'innocent') {
  const S = Math.ceil(s / 16) * 16, k = dog + S + mood
  if (!heads[k]) { const c = document.createElement('canvas'); c.width = c.height = S * 2; const g = c.getContext('2d'); g.scale(2, 2)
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
