// 第一次玩的三頁說明：一頁一句話＋一張動畫
import { h, btn, canvas, begin, Layer, store, clamp, easeOut, back } from './dom.js'
import { drawDog, drawDogFace, floorPos, drawRoom, drawDogArm } from './deps.js'
import { heightWall } from './wall.js'
import { fatText, stamp } from './type.js'
import { reach, drawTreat, objectIn } from './bits.js'

const PAGES = [
  ['主人出門了，把家裡咬爛。咬越爛，點心越多。', (o, c, w, H, t) => {
    o.a.paint(c, w, H, t); const p = floorPos(0, 58, 21, w, H), q = floorPos(0, 40, 24, w, H), k = t % 3.6
    objectIn(c, 'pillow', k < 1.2 ? 1 : k < 2.4 ? 2 : 3, w * 0.74, H * 0.77, Math.min(w, H) * 0.46, { t, shake: 0.6 })
    drawDog(c, 'mochi', w * 0.36, H * 0.88, Math.min(w, H) / 210, { t, act: 'bite', dir: 1, crumbs: k > 1.2 ? ['white'] : [] }); void p; void q
    for (let i = 0; i < 3; i++) { const a = clamp((k - 0.6 - i * 0.9) * 2); if (a) drawTreat(c, w * (0.72 + i * 0.09), H * (0.4 - 0.14 * back(a)), w * 0.045 * back(a)) }
  }],
  ['主人問「這是誰咬的？」快壓住尾巴、叫兩聲、指別人！', (o, c, w, H, t) => {
    o.b.paint(c, w, H, t); const k = t % 4, r = clamp((k - 1.8) * 5), s = Math.min(w * 0.49, H * 0.72)
    const bk = k < 1.6 ? Math.max(0, Math.sin(k * 9)) : 0
    drawDogFace(c, 'mochi', w * 0.25, H * 0.52, s, { t, mood: k < 1.8 ? 'sad' : 'innocent', bark: bk, crumbs: ['brown'], tail: Math.sin(t * 12) * 0.9, tailAmp: 0.22, hide: r ? 'right' : null, look: { x: 1, y: 0 } })
    drawDogFace(c, 'yuan', w * 0.77, H * 0.52, s, { t, mood: r ? 'shock' : 'innocent', bark: 0, tail: Math.sin(t * 3) * 0.3, tailAmp: 0.22, look: { x: -1, y: 0 } })
    if (r) { const q = reach({ cx: w * 0.25, cy: H * 0.52, f: s }, { cx: w * 0.77, cy: H * 0.52, f: s }); drawDogArm(c, 'mochi', q.x0, q.y0, q.x1, q.y1, s, back(r)) }
  }],
  ['被主人說中，點心全部歸他。最後一起看真相！', (o, c, w, H, t) => {
    o.b.paint(c, w, H, t); const k = t % 4, s = Math.min(w * 0.8, H * 0.86), on = k > 1.3
    drawDogFace(c, 'mochi', w * 0.4, H * 0.55, s, { t, mood: on ? 'sad' : 'innocent', bark: 0, crumbs: ['brown'], cone: on, tail: on ? 0 : Math.sin(t * 8) * 0.6, tailAmp: 0.22, look: { x: 0, y: 0 } })
    if (on) stamp(c, '抓到！', w * 0.72, H * 0.24, Math.min(w, H) * 0.13, '#e23b3b', easeOut((k - 1.3) * 5))
    for (let i = 0; i < 3; i++) { const a = clamp((k - 1.7 - i * 0.18) * 1.6); if (a > 0 && a < 1) drawTreat(c, w * (0.4 + a * 0.6), H * (0.6 - Math.sin(a * 3) * 0.3), w * 0.05) }
  }],
]
export class Howto {
  constructor(app, done) {
    this.done = () => { store.set('seen', 1); done() }; this.i = 0
    this.a = new Layer((c, w, H) => drawRoom(c, 0, w, H, { t: 0, dim: 0 })); this.b = new Layer((c, w, H) => heightWall(c, w, H))
    this.cv = canvas('how-cv', { 'aria-hidden': 'true' }); this.p = h('p', { class: 'how-p' }); this.dots = PAGES.map(() => h('i'))
    this.next = btn('下一頁', () => { if (++this.i >= PAGES.length) this.done(); else this.show() }, { cls: 'big yellow', t: 'next' })
    this.el = h('div', { class: 'howto' }, h('div', { class: 'how-top' }, h('div', { class: 'dots', 'aria-hidden': 'true' }, this.dots), btn('跳過', () => this.done(), { cls: 'mini ghost', t: 'skip' })), this.cv, this.p, this.next)
    this.show()
  }
  show() { this.p.textContent = PAGES[this.i][0]; this.dots.forEach((d, j) => d.classList.toggle('on', j === this.i)); this.next.querySelector('.lb').textContent = this.i === PAGES.length - 1 ? '知道了，開始玩' : '下一頁'; this.t0 = null }
  frame(t) { this.t0 ??= t; const g = begin(this.cv); if (g) PAGES[this.i][1](this, g.ctx, g.w, g.h, t - this.t0) }
}
void fatText
