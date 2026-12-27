// 「心虛」大特寫：問話揭曉後，全場尾巴晃最大的那顆屁股放大到滿版，蓋章，再縮回去。
//
//   const shot = new GuiltyShot()
//   shot.start(dog, name, amp, t, from?)   // dog='yuan'…、name 畫在屁股下面的名字、amp 0..1 平均晃動（log 的 tails[id]）、t=畫面時間
//                                          // from={x,y,s} 可省略：那隻狗在畫面上的中心與臉大小，會從那裡放大、縮回那裡
//   if (shot.draw(ctx, w, h, t)) …         // 每格畫在最上層；回傳 true＝還在演，false＝演完了（或沒開始）
//   shot.stop()                            // 換階段時硬停
//   GuiltyShot.pick(tails)                 // 從 {id: 晃動} 挑最大的 id；全場都沒晃回傳 null
import { drawDogRear } from '../art/index.js'
import { fatText, stamp, label } from './type.js'
import { clamp, lerp, back, still } from './dom.js'
import { sfx } from './sfx.js'

const IN = 0.24, HOLD = 1.15, OUT = 0.22
export class GuiltyShot {
  static LENGTH = IN + HOLD + OUT
  static pick(tails) { let id = null, m = 0.05; for (const k in tails || {}) if (tails[k] > m) { m = tails[k]; id = k } return id }
  start(dog, name, amp, t, from) { this.q = { dog, name, amp: clamp(amp || 0), at: t, from }; this.did = 0; sfx('whoosh') }
  stop() { this.q = null }
  get on() { return !!this.q }
  draw(ctx, w, h, t) {
    const q = this.q; if (!q) return false
    const e = t - q.at; if (e >= GuiltyShot.LENGTH || e < -0.1) { this.q = null; return false }
    const k = e < IN ? back(e / IN) : e < IN + HOLD ? 1 : 1 - clamp((e - IN - HOLD) / OUT) ** 2, a = clamp(e / 0.12) * clamp((GuiltyShot.LENGTH - e) / OUT), calm = q.amp < 0.2
    const f = q.from || { x: w / 2, y: h * 0.4, s: w * 0.3 }, full = Math.min(h * 0.94, w * 1.2), ls = clamp(w * 0.06, 18, 34), size = lerp((f.s || w * 0.3) * 0.8, full, k), cx = lerp(f.x, w / 2, k), cy = lerp(f.y, h * 0.52, k)
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip()
    // 放射線背景
    ctx.globalAlpha = a; ctx.fillStyle = calm ? '#9fd8b8' : '#ff8f73'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = calm ? '#b6e4c9' : '#ffb08a'; const R = Math.hypot(w, h)
    for (let i = 0; i < 14; i++) { const g = i / 14 * 6.283 + t * 0.5; ctx.beginPath(); ctx.moveTo(w / 2, h * 0.52); ctx.lineTo(w / 2 + Math.cos(g) * R, h * 0.52 + Math.sin(g) * R); ctx.lineTo(w / 2 + Math.cos(g + 0.22) * R, h * 0.52 + Math.sin(g + 0.22) * R); ctx.fill() }
    ctx.globalAlpha = 1; const zoom = still() ? 1 : 1 + clamp((e - IN) / HOLD) * 0.07, sh = still() || calm ? 0 : Math.sin(t * 70) * size * 0.006
    drawDogRear(ctx, q.dog, cx + sh, cy, size * zoom, { t, tail: Math.sin(t * (calm ? 5 : 17)) * clamp(0.25 + q.amp * 1.1, 0.25, 1), force: 1.8, side: 1, sweat: calm ? 0 : clamp(0.4 + q.amp), peek: clamp((e - IN - 0.3) * 8) * clamp((IN + HOLD - e) * 8) })
    if (e > IN + 0.16 && this.did < 1) { this.did = 1; sfx('stamp') }
    if (e > IN + 0.16 && k > 0.7) {
      const s = Math.min(w * 0.2, h * 0.17, 150), p = clamp((e - IN - 0.16) / 0.13)
      stamp(ctx, calm ? '夾得真緊' : '心虛', w * (calm ? 0.42 : 0.28), h * 0.17, calm ? s * 0.7 : s, calm ? '#2f7d63' : '#d62f2f', p, calm ? -0.06 : -0.16)
      label(ctx, q.name, w / 2, Math.min(h - ls * 0.95, h * 0.52 + full * 0.5 + ls), ls, { bg: '#2a2025', fg: '#ffcf24' })
    } else if (e < IN + 0.16 && e > 0.1) fatText(ctx, calm ? '最會晃的是……' : '晃最大的是……', w / 2, h * 0.12, Math.min(w * 0.085, 48), { fill: '#fffef8', wobble: 0.5, maxW: w * 0.9 })
    ctx.restore(); return true
  }
}
