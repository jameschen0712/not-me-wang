// 判決的瞬間：全部手機同時演木槌「判決！」，演完才進真相
import { canvas, begin, clamp, back, still } from './dom.js'
import { fatText, rr } from './type.js'
import { sfx } from './sfx.js'
export const GAVEL = 0.8, HIT = 0.24
export class Gavel {
  constructor(app) { this.app = app; this.cv = canvas('gavel', { role: 'img', 'aria-label': '判決！' }); this.cv.hidden = true; this.at = null }
  start(t) { this.at = t; this.did = false; this.cv.hidden = false; sfx('ownerVerdict') }
  busy(t) { return this.at != null && t - this.at < GAVEL }   // 演出中：底下的真相先別開演
  stop() { this.at = null; this.cv.hidden = true }
  frame(t) {
    if (this.at == null) return; const k = t - this.at; if (k > GAVEL + 0.12) return this.stop()
    if (k > HIT && !this.did) { this.did = true; sfx('stamp'); this.app.shake(20); this.app.buzz(160) }
    const g = begin(this.cv); if (!g) return; const { ctx, w, h: H } = g, u = Math.min(w, H * 0.8) / 400, hit = k > HIT
    ctx.fillStyle = '#e23b3b'; ctx.fillRect(0, 0, w, H); ctx.save(); ctx.translate(w / 2, H * 0.62); ctx.fillStyle = hit ? '#ffcf24' : '#c92f31'; for (let i = 0; i < 14; i++) { ctx.rotate(Math.PI / 7); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w + H, -60 * u); ctx.lineTo(w + H, 150 * u); ctx.fill() } ctx.restore()
    ctx.save(); ctx.translate(w / 2, H * 0.62); ctx.scale(u, u); ctx.lineJoin = 'round'; ctx.strokeStyle = '#2a2025'; ctx.lineWidth = 7
    const box = (x, y, W, Hh, r, c) => { ctx.fillStyle = c; rr(ctx, x, y, W, Hh, r); ctx.fill(); ctx.stroke() }
    box(-120, 62, 240, 34, 10, '#8a5a36'); box(-88, 38, 176, 28, 8, '#c98f5f')                         // 底座
    const swing = still() ? 0 : hit ? Math.max(0, 0.22 - (k - HIT)) * Math.sin((k - HIT) * 30) * 0.5 : 1.15 * (1 - (k / HIT) ** 2)
    ctx.save(); ctx.translate(178, 0); ctx.rotate(swing); ctx.translate(-178, 0); box(-10, -20, 205, 24, 11, '#c98f5f'); box(-62, -62, 96, 98, 12, '#a86a3f'); box(-74, -66, 24, 106, 8, '#e9b45c'); box(22, -66, 24, 106, 8, '#e9b45c'); ctx.restore()   // 槌
    if (hit) { ctx.lineWidth = 8; ctx.lineCap = 'round'; const q = Math.min(1, (k - HIT) * 6); for (const a of [-2.75, -2.4, -0.75, -0.4]) { ctx.beginPath(); ctx.moveTo(Math.cos(a) * 130, 40 + Math.sin(a) * 110); ctx.lineTo(Math.cos(a) * (130 + 46 * q), 40 + Math.sin(a) * (110 + 40 * q)); ctx.stroke() } } ctx.restore()
    if (hit) fatText(ctx, '判決！', w / 2, H * 0.3, 118 * u * back(clamp((k - HIT) * 6)), { fill: '#fff8ea', drop: '#2a2025', wobble: 1, maxW: w * 0.92 })
  }
}
