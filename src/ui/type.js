// 綜藝字卡：用粗圓筆畫把系統黑體撐胖，再包外框，每個字可以歪一點
export const FONT = '"PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei","Heiti TC",sans-serif'
// 蘋果的蘋方只到半粗，要多描一圈才夠胖；其他系統的黑體本身就夠重
const FAT = /iP(hone|ad|od)|Macintosh/.test(navigator.userAgent) ? 0.055 : 0.015
const tilt = [-0.07, 0.05, -0.03, 0.08, -0.05, 0.04, -0.06]

export function fatText(ctx, str, x, y, size, o = {}) {
  const { fill = '#fffef8', stroke = '#14332c', drop = null, wobble = 0, align = 'center', gap = 0.02, maxW } = o
  ctx.save()
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'
  const chars = [...str]
  const set = s => { ctx.font = `900 ${s}px ${FONT}` }
  set(size)
  let ws = chars.map(c => ctx.measureText(c).width + size * (gap + 0.05)), W = ws.reduce((a, b) => a + b, 0)
  if (maxW && W > maxW) { size *= maxW / W; set(size); ws = ws.map(v => v * maxW / W); W = maxW }
  let cx = align === 'center' ? x - W / 2 : align === 'right' ? x - W : x
  const pos = chars.map((c, i) => { const p = cx + ws[i] / 2; cx += ws[i]; return p })
  const outer = size * (o.outer ?? 0.2), inner = size * (o.fat ?? FAT)
  const pass = fn => chars.forEach((c, i) => {
    ctx.save(); ctx.translate(pos[i], y + (wobble ? Math.sin(i * 2.4) * size * 0.05 * wobble : 0)); ctx.rotate(tilt[i % 7] * wobble)
    fn(c, i); ctx.restore()
  })
  if (drop) pass(c => { ctx.strokeStyle = drop; ctx.lineWidth = outer; ctx.strokeText(c, 0, size * 0.09); ctx.strokeText(c, 0, size * 0.05) })
  if (outer) pass(c => { ctx.strokeStyle = stroke; ctx.lineWidth = outer; ctx.strokeText(c, 0, 0) })
  pass((c, i) => { const f = Array.isArray(fill) ? fill[i % fill.length] : fill; ctx.fillStyle = ctx.strokeStyle = f; ctx.lineWidth = inner; ctx.strokeText(c, 0, 0); ctx.fillText(c, 0, 0) })
  ctx.restore()
  return W
}

// 印章：抓到！／冤枉！
export function stamp(ctx, str, x, y, size, color, k = 1, rot = -0.14) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); const s = 1 + (1 - k) * 1.6; ctx.scale(s, s); ctx.globalAlpha *= Math.min(1, k * 1.6)
  ctx.font = `900 ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  const w = ctx.measureText(str).width + size * 0.7, hh = size * 1.55
  ctx.fillStyle = '#fffef8'; rr(ctx, -w / 2 - 6, -hh / 2 - 6, w + 12, hh + 12, size * 0.22); ctx.fill()
  ctx.strokeStyle = color; ctx.lineWidth = size * 0.1; rr(ctx, -w / 2, -hh / 2, w, hh, size * 0.16); ctx.stroke()
  ctx.lineWidth = size * 0.03; rr(ctx, -w / 2 + size * 0.11, -hh / 2 + size * 0.11, w - size * 0.22, hh - size * 0.22, size * 0.08); ctx.stroke()
  ctx.fillStyle = color; ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.05; ctx.strokeText(str, 0, size * 0.04); ctx.fillText(str, 0, size * 0.04)
  ctx.restore()
}
export function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath()
}
export function label(ctx, str, x, y, size, o = {}) {
  ctx.save(); ctx.font = `800 ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  const w = ctx.measureText(str).width + size * 0.9, hh = size * 1.5
  ctx.fillStyle = o.bg || '#14332c'; rr(ctx, x - w / 2, y - hh / 2, w, hh, o.r ?? size * 0.3); ctx.fill()
  if (o.line) { ctx.strokeStyle = o.line; ctx.lineWidth = 2; ctx.stroke() }
  ctx.fillStyle = o.fg || '#fffef8'; ctx.fillText(str, x, y + size * 0.05); ctx.restore(); return w
}
