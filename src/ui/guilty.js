// 揭曉後的屁股大特寫，三種結果：
//   guilty.id 有值         → 那一隻放大到滿版，蓋「心虛」
//   guilty.id 是 null      → 全部狗的屁股並排（2～5 顆），一起回頭偷看，蓋「都很可疑」
//   全場都很穩（最大 < STEADY）→ 改成綠底「夾得真緊」；有任何一隻「有點晃」就不會說牠穩，才不跟晃動紀錄打架
//
//   const shot = new GuiltyShot()
//   shot.start(dogs, guilty, t)
//     dogs   = [{ id, dog, name, amp, from }]  場上全部的狗，照畫面順序；貓不要放
//              dog 'yuan'…；name 畫在屁股下面的字；amp＝log 的 tails[id]（0..1）；from={x,y,s} 可省略：那隻在畫面上的中心與臉大小
//     guilty = court.ask.guilty，也就是 { id|null, tie }；沒給就自己從 amp 挑
//     t      = 畫面時間
//   if (shot.draw(ctx, w, h, t)) …             每格畫在最上層；true＝還在演，false＝演完了（或沒開始）
//   shot.stop()                                換階段時硬停
//   舊寫法 shot.start(dog, name, amp, t, from?) 還能用（只演單顆）
//   GuiltyShot.LENGTH（1.48 秒）單顆與並排一樣長，揭曉 3 秒裡第 1.5 秒開始剛好演完；STEADY 要跟晃動紀錄「很穩」的門檻一致
import { drawDogRear } from '../art/index.js'
import { fatText, stamp, label, FONT } from './type.js'
import { clamp, lerp, back, still } from './dom.js'
import { sfx } from './sfx.js'

const IN = 0.24, HOLD = 1.02, OUT = 0.22, STEADY = 0.25
export class GuiltyShot {
  static LENGTH = IN + HOLD + OUT
  static STEADY = STEADY
  static pick(tails) { let id = null, m = 0.05; for (const k in tails || {}) if (tails[k] > m) { m = tails[k]; id = k } return id }
  start(dogs, guilty, a, b, from) {
    let t = a, all
    if (!Array.isArray(dogs)) { all = [{ id: 0, dog: dogs, name: guilty, amp: a, from }]; t = b; guilty = { id: 0 } }
    else all = dogs.map(d => ({ ...d, amp: clamp(d.amp || 0) }))
    if (!all.length) { this.q = null; return }
    const id = guilty ? guilty.id : GuiltyShot.pick(Object.fromEntries(all.map(d => [d.id, d.amp]))), one = all.find(d => d.id === id) || (all.length === 1 ? all[0] : null)
    this.q = { show: one ? [one] : all.slice(0, 5), one: !!one, calm: Math.max(...(one ? [one] : all).map(d => clamp(d.amp || 0))) < STEADY, at: t }; this.did = 0; sfx('whoosh')
  }
  stop() { this.q = null }
  get on() { return !!this.q }
  // 並排的位置：排一排或兩排（後排少、前排多），看哪種屁股比較大；同一排可以疊到三成。回傳 top＝印章可以用到哪裡
  static grid(n, w, h, top, ls) {
    const H = h - top * 0.86, lb = ls * 1.6, need = m => (m - 1) * 0.68 + 0.98, plan = rows => { const f = rows > 1 ? Math.ceil(n / 2) : n; return { rows, f, s: Math.min(w / need(f), (H - lb * rows) / (rows * 0.98)) } }
    const pile = { rows: 1, f: 3, s: Math.min(w / 2.02, (H - lb) / 1.3) }   // 三隻：中間那隻墊高、躲在兩隻後面
    if (n === 3 && pile.s > Math.max(plan(1).s, plan(2).s)) { const s = pile.s, y = h - lb - s * 0.5 - (H - lb - s * 1.3) * 0.35, cw = Math.min((w - s * 0.98) / 2, s * 0.6); return [-1, 0, 1].map(o => ({ x: w / 2 + o * cw, y: o ? y : y - s * 0.32, s, cw: s * 0.7, side: o > 0 ? -1 : 1, z: o ? 1 : 0 })) }
    const G = n < 3 ? plan(1) : [plan(1), plan(2)].sort((p, q) => q.s - p.s)[0], { rows, f, s } = G, free = Math.max(0, H - (s * 0.98 + lb) * rows), step = rows < 2 && n === 2 ? Math.min(free, s * 0.22) : 0, gap = rows > 1 ? Math.min(free / 3, s * 0.16) : 0, y1 = h - lb - s * 0.5 - (free - step - gap) * 0.3
    return Array.from({ length: n }, (_, i) => { const back = i < n - f, m = back ? n - f : f, c = back ? i : i - (n - f), cw = m > 1 ? Math.min((w - s * 0.98) / (m - 1), s * 1.2) : w, off = c - (m - 1) / 2; return { x: w / 2 + off * cw, y: y1 - (back ? s * 0.98 + lb + gap : 0) - (step && !c ? step : 0), s, cw: Math.min(cw, w), side: off <= 0 ? 1 : -1, z: (back ? 0 : 10) - Math.abs(off) + (step && c ? 1 : 0) } })
  }
  draw(ctx, w, h, t) {
    const q = this.q; if (!q) return false
    const e = t - q.at; if (e >= GuiltyShot.LENGTH || e < -0.1) { this.q = null; return false }
    const k = e < IN ? back(e / IN) : e < IN + HOLD ? 1 : 1 - clamp((e - IN - HOLD) / OUT) ** 2, a = clamp(e / 0.12) * clamp((GuiltyShot.LENGTH - e) / OUT), { calm, one, show } = q, n = show.length
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip()
    // 放射線背景：綠＝很穩、紅＝心虛、黃＝都很可疑
    const [bg, ray] = calm ? ['#9fd8b8', '#b6e4c9'] : one ? ['#ff8f73', '#ffb08a'] : ['#f5b52e', '#ffcf5a']
    ctx.globalAlpha = a; ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); ctx.fillStyle = ray; const R = Math.hypot(w, h)
    for (let i = 0; i < 14; i++) { const g = i / 14 * 6.283 + t * 0.5; ctx.beginPath(); ctx.moveTo(w / 2, h * 0.52); ctx.lineTo(w / 2 + Math.cos(g) * R, h * 0.52 + Math.sin(g) * R); ctx.lineTo(w / 2 + Math.cos(g + 0.22) * R, h * 0.52 + Math.sin(g + 0.22) * R); ctx.fill() }
    ctx.globalAlpha = 1; const zoom = still() ? 1 : 1 + clamp((e - IN) / HOLD) * (one ? 0.07 : 0.04), full = Math.min(h * 0.94, w * 1.2), ls = one ? clamp(w * 0.06, 18, 34) : clamp(w * 0.036, 13, 24), top = one ? 0 : Math.min(h * 0.24, w * 0.2), on = e > IN + 0.16 && k > 0.7
    const spots = one ? [{ x: w / 2, y: h * 0.52, s: full, cw: w }] : GuiltyShot.grid(n, w, h, top, ls), peek = clamp((e - IN - 0.3) * 8) * clamp((IN + HOLD - e) * 8)
    show.map((d, i) => [d, i]).sort((p, q) => (spots[p[1]].z || 0) - (spots[q[1]].z || 0)).forEach(([d, i]) => {   // 後排先畫，前排中間那隻最上面
      const g = spots[i], f = d.from || { x: g.x, y: g.y, s: g.s * 0.5 }, size = lerp((f.s || g.s * 0.5) * 0.8, g.s, k), amp = clamp(d.amp || 0), sh = still() || calm ? 0 : Math.sin(t * 70 + i) * size * 0.006
      drawDogRear(ctx, d.dog, lerp(f.x, g.x, k) + sh, lerp(f.y, g.y, k), size * zoom, { t: t + (one ? 0 : i * 0.13), tail: Math.sin(t * (calm ? 5 : 17) + i * 1.7) * clamp(0.25 + amp * 1.1, 0.25, one ? 1 : 0.8), force: one ? 1.8 : 1.2, side: g.side || 1, sweat: calm ? 0 : clamp(0.4 + amp), peek })
    })
    ctx.font = `800 ${ls}px ${FONT}`; const slim = !one && show.some((d, i) => ctx.measureText(d.name).width + ls > spots[i].cw)   // 有一個擠不下就全部只寫狗名
    if (on) show.forEach((d, i) => { const g = spots[i]; label(ctx, slim ? d.name.split('（')[0] : d.name, g.x, one ? Math.min(h - ls * 0.95, g.y + full * 0.5 + ls) : g.y + g.s * 0.5 + ls * 0.85, ls, { bg: '#2a2025', fg: '#ffcf24' }) })
    if (e > IN + 0.16 && this.did < 1) { this.did = 1; sfx('stamp') }
    if (on) {
      const s = Math.min(w * 0.2, h * 0.17, 150), p = clamp((e - IN - 0.16) / 0.13), txt = calm ? '夾得真緊' : one ? '心虛' : '都很可疑'
      stamp(ctx, txt, w * (one ? calm ? 0.42 : 0.28 : 0.5), one ? h * 0.17 : top * 0.5, one ? calm ? s * 0.7 : s : Math.min(top * 0.48, w * 0.15, 104), calm ? '#2f7d63' : '#d62f2f', p, one && !calm ? -0.16 : -0.06)
    } else if (e < IN + 0.16 && e > 0.1) fatText(ctx, !one ? '到底是誰……' : calm ? '最會晃的是……' : '晃最大的是……', w / 2, h * 0.12, Math.min(w * 0.085, 48), { fill: '#fffef8', wobble: 0.5, maxW: w * 0.9 })
    ctx.restore(); return true
  }
}
