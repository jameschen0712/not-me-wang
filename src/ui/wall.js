// 派出所的牆：上半白、下半機關綠，加上量身高的橫線
import { FONT } from './type.js'
export const WALL = { top: '#e9f0e4', line: '#2f7d63', low: '#83c3a8', low2: '#74b598', floor: '#c9b48e' }
export function heightWall(ctx, w, h, o = {}) {
  const { step = 10, floor = 0.86, wains = 0.55, num = true, rows = 1 } = o
  ctx.fillStyle = WALL.top; ctx.fillRect(0, 0, w, h)
  const rh = h / rows
  for (let r = 0; r < rows; r++) {
    const y0 = r * rh
    ctx.fillStyle = WALL.top; ctx.fillRect(0, y0, w, rh)
    ctx.fillStyle = WALL.low; ctx.fillRect(0, y0 + rh * wains, w, rh * (1 - wains))
    ctx.fillStyle = WALL.line; ctx.fillRect(0, y0 + rh * wains, w, 5)
    const n = Math.max(4, Math.min(13, Math.round(rh / 36))), gap = rh * floor / n
    ctx.font = `800 ${Math.max(11, Math.min(17, gap * 0.42))}px ${FONT}`; ctx.textBaseline = 'middle'
    for (let i = 0; i < n; i++) {
      const y = y0 + rh * floor - i * gap, low = y > y0 + rh * wains
      ctx.fillStyle = low ? 'rgba(255,255,255,.5)' : 'rgba(47,125,99,.42)'; ctx.fillRect(0, y - 1, w, 2.5)
      ctx.fillStyle = low ? 'rgba(255,255,255,.3)' : 'rgba(47,125,99,.25)'; ctx.fillRect(0, y - gap / 2 - 0.5, w, 1)
      if (num && y - 9 > y0 + 6) { ctx.fillStyle = low ? '#fff' : '#2f7d63'; ctx.textAlign = 'left'; ctx.fillText(String(i * step + 20), 6, y - 9); ctx.textAlign = 'right'; ctx.fillText(String(i * step + 20), w - 6, y - 9) }
    }
    ctx.fillStyle = '#b79a6b'; ctx.fillRect(0, y0 + rh * floor, w, rh * (1 - floor)); ctx.fillStyle = '#5b3f2a'; ctx.fillRect(0, y0 + rh * floor, w, 5)
    ctx.fillStyle = 'rgba(91,63,42,.16)'; for (let x = (r * 40) % 90; x < w; x += 90) ctx.fillRect(x, y0 + rh * floor, 3, rh)
  }
}
