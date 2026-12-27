// 動靜圖：三間房間各一條線，有聲音就跳起來；最下面一排是誰叫了（不知道在哪間）
import { ROOMS } from '../data.js'
import { badge } from './bits.js'
import { FONT } from './type.js'
const COL = ['#e23b3b', '#2f74d0', '#c77a12']
export function drawTimeline(ctx, w, h, { feed, total, now, players, photo, t }) {
  const L = 48, R = 12, W = w - L - R, axis = 20, lanes = 4, lh = (h - axis - 6) / lanes, X = s => L + s / total * W
  ctx.save(); ctx.fillStyle = '#fff8ea'; ctx.fillRect(0, 0, w, h); ctx.textBaseline = 'middle'; ctx.font = `800 14px ${FONT}`
  for (let i = 0; i < lanes; i++) { const y = 4 + lh * (i + 1); ctx.fillStyle = i % 2 ? '#fff8ea' : '#f1ead8'; ctx.fillRect(0, y - lh, w, lh); ctx.fillStyle = '#2a2025'; ctx.textAlign = 'left'; ctx.fillText(i < 3 ? ROOMS[i].name : '叫聲', 8, y - lh / 2) }
  ctx.fillStyle = '#2a2025'; ctx.textAlign = 'center'; ctx.font = `700 12px ${FONT}`
  for (let s = 0; s <= total; s += 10) { ctx.fillStyle = 'rgba(42,32,37,.3)'; ctx.fillRect(X(s), 4, 1.5, h - axis - 4); ctx.fillStyle = '#2a2025'; if (s % 20 === 0) ctx.fillText(s ? s + ' 秒' : '出門', clamp(X(s), 18, w - 22), h - axis / 2 + 1) } ctx.globalAlpha = 1
  const end = now == null ? total : now
  if (photo) { const y = 4 + lh * photo.room; ctx.fillStyle = 'rgba(255,207,36,.75)'; ctx.fillRect(X(Math.max(0, photo.at - 1.5)), y, Math.max(6, X(3) - X(0)), lh); ctx.fillStyle = '#2a2025'; ctx.font = `800 11px ${FONT}`; ctx.fillText('照片', clamp(X(photo.at), X(0) + 14, X(end) < X(photo.at) + 16 ? X(photo.at) - 14 : w - 14), y + 9) }
  for (let i = 0; i < 3; i++) { const base = 4 + lh * (i + 1) - 5, ev = feed.filter(f => f.kind === 'noise' && f.room === i); ctx.strokeStyle = COL[i]; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(X(0), base)
    const step = 2.2 / W * total; for (let s = 0; s <= end; s += step) { let a = 0; for (const f of ev) { const d = s - f.at; if (d > -0.4 && d < 1.6) a = Math.max(a, (d < 0 ? 1 + d / 0.4 : 1 - d / 1.6)) } ctx.lineTo(X(s), base - a * (lh - 11) * (0.6 + 0.4 * Math.abs(Math.sin(s * 9)))) } ctx.stroke() }
  const y = 4 + lh * 3.5, s = Math.min(lh * 0.98, 30); for (const f of feed) if (f.kind === 'bark') { const p = players.find(q => q.id === f.id); if (!p) continue; const x = clamp(X(f.at), L + s / 2, w - s / 2); badge(ctx, p.dog, x, y, s, '#ffcf24') }
  if (now != null) { ctx.strokeStyle = '#2a2025'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X(now), 2); ctx.lineTo(X(now), h - axis); ctx.stroke(); ctx.fillStyle = '#e23b3b'; ctx.beginPath(); ctx.arc(X(now), 6, 5 + Math.sin(t * 8), 0, 7); ctx.fill() }
  ctx.restore()
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v
