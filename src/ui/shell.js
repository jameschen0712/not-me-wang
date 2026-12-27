// 遊戲中的外框：上方一排（時間、一句提示、設定），下面是舞台
import { h, btn, text, cls, css, canvas, begin, icon } from './dom.js'
import { sfx } from './sfx.js'

export class Shell {
  constructor(app, name) {
    this.app = app
    this.clock = h('b', { class: 'clock-n' }, '')
    this.clockBox = h('div', { class: 'clock', role: 'timer' }, this.clock)
    this.line = h('p', { class: 'say', 'aria-live': 'polite' })
    this.gear = btn('', () => app.settings(), { cls: 'gear', aria: '設定', t: 'gear', icon: 'settings' })
    this.stage = h('main', { class: 'stage' })
    this.el = h('div', { class: 'play ' + name }, h('header', { class: 'bar' }, this.clockBox, this.line, this.gear), this.stage)
    this.lastSec = null
  }
  // 畫面同一時間只給一句提示
  say(msg, tone = '') { if (this._m === msg + tone) return; this._m = msg + tone; this.line.textContent = msg; this.line.className = 'say ' + tone; void this.line.offsetWidth; this.line.classList.add('pop') }
  time(left, o = {}) {
    if (left == null) { this.clockBox.style.visibility = 'hidden'; return }
    this.clockBox.style.visibility = ''
    const s = Math.ceil(left - 0.05); text(this.clock, String(Math.max(0, s))); const hurry = s <= (o.hurry ?? 5) && s > 0
    cls(this.clockBox, 'hurry', hurry)
    if (hurry && s !== this.lastSec && !o.quiet) sfx('tick'); this.lastSec = s
  }
}
export { h, btn, text, cls, css, canvas, begin, icon }
