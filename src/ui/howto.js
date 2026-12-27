// 第一次玩的三頁說明：一頁一句話＋一張動畫
import { h, btn, canvas, begin, Layer, store, clamp, lerp, easeOut, back } from './dom.js'
import { drawDog, drawDogFace, drawRoom, drawDogArm, drawDogRear, dogRearTail, drawObject, drawOwnerHand } from './deps.js'
import { heightWall } from './wall.js'
import { fatText, stamp, label } from './type.js'
import { reach, drawTreat } from './bits.js'

const INK = '#2a2025', YEL = '#ffcf24', RED = '#e23b3b'
// 直式：圖放大一點；橫式（電腦、橫放手機）：圖在左、字和按鈕在右
const CSS = `.howto { max-width: none; } .how-cv { max-height: 122vw; } .how-p { min-height: 4.2em; }
@media (min-aspect-ratio: 1/1) { .howto { display: grid; grid-template-columns: minmax(0, 1.75fr) minmax(0, 1fr); grid-template-rows: auto 1fr auto; gap: 14px clamp(20px, 4vw, 64px); padding: calc(clamp(12px, 5vh, 56px) + var(--st)) calc(clamp(16px, 5vw, 88px) + var(--sr)) calc(clamp(12px, 5vh, 56px) + var(--sb)) calc(clamp(16px, 5vw, 88px) + var(--sl)); } .howto .how-cv { grid-column: 1; grid-row: 1 / 4; height: 100%; max-height: none; } .howto .how-top { grid-column: 2; grid-row: 1; } .howto .how-p { grid-column: 2; align-self: center; min-height: 0; font-size: clamp(20px, 3.1vw, 44px); } .howto > .btn { grid-column: 2; } }
@media (min-aspect-ratio: 1/1) and (min-height: 600px) { .howto > .btn { min-height: 84px; font-size: 32px; } .howto .dots i { width: 20px; height: 20px; } .howto .how-top .btn { font-size: 19px; padding: 10px 18px; } }`
const box = (c, x, y, w, h, f) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); f(w, h); c.restore() }

const PAGES = [
  // 一、同一張沙發，越咬越爛，右上角的點心一塊一塊變多
  ['主人出門了，快咬！咬得越爛，點心越多。', (o, c, w, H, t) => {
    o.a.paint(c, w, H, t); const k = t % 5.4, lv = k < 0.9 ? 0 : k < 2.2 ? 1 : k < 3.5 ? 2 : 3, at = [0, 0.9, 2.2, 3.5][lv], pop = clamp((k - at) * 3), chew = k < 3.5, u = Math.min(w / 340, H / 330), y = H * 0.8
    drawObject(c, 'sofa', lv, w * 0.5 + 40 * u, y, 1.12 * u, { t, shake: chew ? 0.6 : 0 })
    drawDog(c, 'yuan', w * 0.5 - 96 * u, y + 24 * u, 1.24 * u, { t, act: chew ? 'bite' : 'sit', dir: 1, crumbColor: 'sofa', crumbs: lv ? ['white'] : [] })
    const f = Math.min(w * 0.17, H * 0.15), ty = f * 0.95
    c.fillStyle = 'rgba(42,32,37,.78)'; c.fillRect(0, ty - f * 0.72, w, f * 1.5)
    for (let i = 0; i < 3; i++) { const on = lv > i, z = on && lv === i + 1 ? back(pop) : 1; c.globalAlpha = on ? 1 : 0.28; drawTreat(c, w * 0.5 + (i - 1.35) * f * 1.45 - f * 0.3, ty, f * 0.46 * Math.max(0.05, z), -0.4, on ? '#e9b45c' : '#cfc3b4'); c.globalAlpha = 1 }
    if (lv) fatText(c, `×${lv}`, w * 0.5 + f * 2.05, ty, f * 0.95 * (0.7 + 0.3 * back(pop)), { fill: YEL, stroke: INK, drop: RED })
    if (lv && pop < 1) fatText(c, ['', '咔嗞！', '嘶啦！', '匡啷！'][lv], w * 0.5 + 30 * u, y - 150 * u, 40 * u * back(pop * 2), { fill: '#fffef8', wobble: 1 })
  }],
  // 二、上面是大家看到的你，下面是你自己的屁股
  ['被問「誰咬的？」就壓住尾巴、大聲叫、指別人！', (o, c, w, H, t) => {
    const tall = H > w * 0.62, aw = tall ? w : w * 0.56, ah = tall ? H * 0.54 : H, k = t % 5.2, r = clamp((k - 2) * 5), bark = k > 0.5 && k < 1.9 ? Math.max(0, Math.sin((k - 0.5) * 9)) : k > 3 && k < 4.6 ? Math.max(0, Math.sin(k * 9)) * 0.7 : 0
    box(c, 0, 0, aw, ah, (W, h9) => {
      o.b.paint(c, W, h9, t); const s = Math.min(W * 0.5, h9 * 0.82), A = { cx: W * 0.26, cy: h9 * 0.55, f: s }, B = { cx: W * 0.77, cy: h9 * 0.55, f: s }
      drawDogFace(c, 'yuan', B.cx, B.cy, s, { t, mood: r ? 'shock' : 'innocent', look: { x: -1, y: 0 } }); drawDogFace(c, 'mochi', A.cx, A.cy, s, { t, mood: r ? 'angry' : 'away', bark, crumbs: ['brown'], hide: r ? 'right' : null, tail: 0, look: { x: 1, y: 0 } })
      if (r) { const q = reach(A, B); drawDogArm(c, 'mochi', q.x0, q.y0, q.x1, q.y1, s, back(r)) } if (bark > 0.25) fatText(c, '汪！', W * 0.5, h9 * 0.17, Math.min(W * 0.13, h9 * 0.2) * (0.9 + bark * 0.2), { fill: YEL, stroke: INK, drop: RED, wobble: 1 })
    })
    const x = tall ? 0 : aw, y = tall ? ah : 0, W = w - x, h9 = H - y
    box(c, x, y, W, h9, () => { // 手指反方向壓住尾巴：先亂甩，壓住就穩
      const held = clamp((k - 0.9) * 2.5) * clamp((4.9 - k) * 4), wag = Math.sin(t * 5.6) * lerp(0.95, 0.12, held), s = Math.min(h9 * 0.96, W / 1.3); c.fillStyle = held > 0.6 ? '#9fd8b8' : '#ffc2a6'; c.fillRect(0, 0, W, h9)
      drawDogRear(c, 'mochi', W / 2, h9 * 0.53, s, { t, tail: wag, force: 1, sweat: 1 - held, peek: held > 0.6 ? 0 : 1 }); const q = dogRearTail('mochi', W / 2, h9 * 0.53, s, wag), fx = lerp(W * 0.9, q.tipX + s * 0.13, held), fy = lerp(h9 * 0.3, q.tipY + s * 0.12, held)
      for (const [R, col] of [[0.115, INK], [0.095, '#fffef8'], [0.05, RED]]) { c.beginPath(); c.arc(fx, fy, s * R, 0, 7); c.fillStyle = col; c.fill() } label(c, '你的尾巴', tall ? W * 0.17 : W * 0.5, tall ? h9 * 0.14 : h9 * 0.08, clamp(W * 0.05, 15, 30))
      if (held > 0.9) stamp(c, '穩住！', W * (tall ? 0.18 : 0.24), h9 * (tall ? 0.72 : 0.2), Math.min(s * 0.13, 34), '#2f7d63', easeOut((k - 1.4) * 5)) })
    c.fillStyle = INK; tall ? c.fillRect(0, ah - 2, w, 5) : c.fillRect(aw - 2, 0, 5, H)
  }],
  // 三、三種結局，三格漫畫
  ['主人說中的，點心歸他。他信了你指的 +1，被你騙到 +2！', (o, c, w, H, t) => {
    const tall = H > w * 0.62, n = 3, W = tall ? w : w / n, h9 = tall ? H / n : H, k = t % 5, cap = Math.min(tall ? h9 * 0.17 : W * 0.115, 40)
    const cell = (i, bg, ray, name, f) => box(c, tall ? 0 : W * i, tall ? h9 * i : 0, W, h9, () => {
      const cx = W * (tall ? 0.3 : 0.5), cy = h9 * (tall ? 0.56 : 0.52), R = Math.hypot(W, h9); c.fillStyle = bg; c.fillRect(0, 0, W, h9); c.fillStyle = ray; for (let q = 0; q < 12; q++) { const g = q / 12 * 6.283 + t * 0.1; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(g) * R, cy + Math.sin(g) * R); c.lineTo(cx + Math.cos(g + 0.26) * R, cy + Math.sin(g + 0.26) * R); c.fill() }
      f(cx, cy, tall ? h9 * 0.92 : Math.min(W * 0.92, h9 * 0.56)); const pop = back(clamp((k - 0.3 - i * 0.7) * 4)); if (pop > 0.02) { c.save(); c.translate(tall ? W * 0.73 : W / 2, tall ? h9 * 0.24 : h9 * 0.11); c.scale(pop, pop); label(c, name, 0, 0, cap, { bg: INK, fg: '#fffef8', r: 4 }); c.restore() } })
    const plus = (s9, i, x, y, f) => { const p = back(clamp((k - 0.7 - i * 0.7) * 4)); if (p > 0.02) fatText(c, s9, x, y, f * p, { fill: YEL, stroke: INK, drop: RED }) }
    cell(0, '#7fb8d8', '#93c6e2', '主人說中了', (x, y, s) => { const hx = tall ? W * 0.82 : W * 0.72, hy = tall ? h9 * 0.76 : h9 * 0.86; drawDogFace(c, 'mochi', x, y, s, { t, mood: 'sad', cone: true }); drawOwnerHand(c, hx, hy, s * (tall ? 0.7 : 0.5), { t, pose: 'stop', reach: 700 }); for (let q = 0; q < 3; q++) { const a = (k * 0.7 + q / 3) % 1; drawTreat(c, lerp(x + s * 0.2, hx + s * 0.05, a), lerp(y + s * 0.1, hy, a) - Math.sin(a * Math.PI) * s * 0.22, s * 0.075 * Math.sin(Math.min(1, a * 4) * Math.PI / 2) * (a > 0.92 ? 0.4 : 1), a * 5) } })
    cell(1, '#f3b13c', '#f8c35c', '他信了你指的', (x, y, s) => { drawDogFace(c, 'awoo', x, y, s, { t, mood: 'proud', tail: Math.sin(t * 12) * 0.7 }); plus('+1', 1, tall ? W * 0.68 : W * 0.4, h9 * (tall ? 0.63 : 0.86), s * 0.36); drawTreat(c, tall ? W * 0.86 : W * 0.68, h9 * (tall ? 0.63 : 0.86), s * 0.11 * back(clamp((k - 1.6) * 4))) })
    cell(2, '#8a3fa8', '#9b53b8', '你騙到他了！', (x, y, s) => { drawDogFace(c, 'yuan', x, y, s, { t, mood: 'evil', tail: Math.sin(t * 14) * 0.9 }); plus('+2', 2, tall ? W * 0.68 : W * 0.38, h9 * (tall ? 0.63 : 0.86), s * 0.44); for (const q of [0, 1]) drawTreat(c, (tall ? W * 0.86 : W * 0.7) + (q - 0.5) * s * 0.07, h9 * (tall ? 0.63 : 0.86) + (q - 0.5) * s * 0.2, s * 0.115 * back(clamp((k - 2.3 - q * 0.15) * 4)), -0.4 + q * 0.5) })
    c.fillStyle = INK; for (const i of [1, 2]) tall ? c.fillRect(0, h9 * i - 2.5, w, 5) : c.fillRect(W * i - 2.5, 0, 5, H)
  }],
]
export class Howto {
  constructor(app, done) {
    this.done = () => { store.set('seen', 1); done() }; this.i = 0
    this.a = new Layer((c, w, H) => drawRoom(c, 0, w, H, { t: 0, dim: 0 })); this.b = new Layer((c, w, H) => heightWall(c, w, H))
    this.cv = canvas('how-cv', { 'aria-hidden': 'true' }); this.p = h('p', { class: 'how-p' }); this.dots = PAGES.map(() => h('i'))
    this.next = btn('下一頁', () => { if (++this.i >= PAGES.length) this.done(); else this.show() }, { cls: 'big yellow', t: 'next' })
    this.el = h('div', { class: 'howto' }, h('style', null, CSS), h('div', { class: 'how-top' }, h('div', { class: 'dots', 'aria-hidden': 'true' }, this.dots), btn('跳過', () => this.done(), { cls: 'mini ghost', t: 'skip' })), this.cv, this.p, this.next)
    this.show()
  }
  show() { this.p.textContent = PAGES[this.i][0]; this.dots.forEach((d, j) => d.classList.toggle('on', j === this.i)); this.next.querySelector('.lb').textContent = this.i === PAGES.length - 1 ? '知道了' : '下一頁'; this.t0 = null }
  frame(t) { this.t0 ??= t; const g = begin(this.cv); if (g) PAGES[this.i][1](this, g.ctx, g.w, g.h, t - this.t0) }
}
