// 只玩審問的快速版：點東西就咬；主人回來時點別隻狗把碎屑蹭過去
import { h, btn, canvas, begin, cls, text, clamp } from './dom.js'
import { Shell } from './shell.js'
import { RULES, CRUMBS, objById, dogById } from '../data.js'
import { drawDogFace, drawBehindDoor } from './deps.js'
import { objectIn, badge, drawTreat } from './bits.js'
import { fatText } from './type.js'
import { sfx } from './sfx.js'
const PICK = 1.6

export class Pick extends Shell {
  constructor(app) {
    super(app, 'pick'); const s = this.s = app.session; this.fx = {}
    this.cards = []; this.grid = h('div', { class: 'pk-grid' })
    this.treat = h('b', null, '0'); this.cv = canvas('rub-cv'); this.slots = h('div', { class: 'rub-slots' }); this.rub = h('div', { class: 'rub' }, this.cv, this.slots)
    this.stat = h('div', { class: 'pk-stat' }, h('span', null, '到手的點心'), this.treat, this.done = btn('咬夠了', () => { s.send({ t: 'pickDone' }); this.said = true }, { cls: 'yellow small', t: 'pickdone' }))
    this.alarm = h('div', { class: 'alarm knock', role: 'alert' }, '咚咚！'); this.stage.append(this.grid, this.rub, this.stat, this.alarm); this.knock = -9
  }
  build(p) {
    const sig = p.objects.map(o => o.id).join(); if (sig === this.sig) return; this.sig = sig
    this.cards = p.objects.map(({ id }) => { const o = objById[id], cv = canvas('pk-cv'), sub = h('small'); return { o, cv, sub, b: h('button', { type: 'button', class: 'pk', 'data-t': 'pick-' + id, onclick: () => this.tap(id) }, cv, h('b', null, o.name), sub) } })
    this.grid.replaceChildren(...this.cards.map(c => c.b))
  }
  tap(id) {
    const v = this.s.view, p = v.pick; if (!p || p.busy) return; const q = p.objects.find(x => x.id === id)
    if ((q.owner && q.owner !== v.me.id) || q.level >= 3) return sfx('deny')
    if (!q.owner && p.canMore === false && p.objects.some(x => x.owner === v.me.id)) { sfx('deny'); this.flash = { m: `等${(p.waiting || []).map(q => dogById[v.players.find(x => x.id === q).dog].name).join('、') || '大家'}先咬`, at: this.app.t }; return }
    sfx('chew', { obj: id }); this.said = false; this.s.send({ t: 'pick', objId: id })
  }
  event(e, app) {
    const v = this.s.view
    if (e.e === 'knock') { this.knock = app.t; sfx('knock'); app.shake(20); app.buzz(120) }
    else if (e.e === 'level') { this.fx[e.objId] = app.t; if (e.id === v.me.id) { sfx('level', { level: e.level }); app.shake(4) } }
    else if (e.e === 'catBreak') { this.fx[e.objId] = app.t; sfx('catBreak') } else if (e.e === 'taken') { sfx('deny'); this.flash = { m: '慢了一步，被搶走了', at: app.t } }
    else if (e.e === 'rub') { sfx('rub'); this.rubbed = { ...e, at: app.t } }
  }
  frame(t) {
    const v = this.s.view, p = v && v.pick; if (!p) return; const keys = v.phase === 'keys', me = v.me.id, mine = p.dogs.find(d => d.id === me), P = id => v.players.find(q => q.id === id)
    cls(this.grid, 'off', keys); cls(this.rub, 'on', keys); this.time(this.s.left(), { hurry: 5 })
    const pts = p.objects.reduce((a, o) => a + (o.owner === me && o.level ? RULES.points[o.level - 1] : 0), 0); text(this.treat, String(pts))
    if (keys) return this.rubFrame(t, v, p, mine, P)
    const kn = t - this.knock < 1; cls(this.alarm, 'on', kn)
    this.build(p); const said = this.said || (p.done && p.done.includes(me)); text(this.done.querySelector('.lb'), said ? '等其他狗' : '咬夠了'); this.done.disabled = said || !!p.busy; cls(this.done, 'hide', !pts)
    const fl = this.flash && t - this.flash.at < 1.4
    this.say(kn ? '主人在敲門！' : fl ? this.flash.m : p.busy ? `正在咬${objById[p.busy.objId].name}……` : said ? '等其他狗咬完，想再咬也可以' : pts ? (p.canMore === false && p.waiting && p.waiting.length ? `等${p.waiting.map(id => id === me ? '你' : dogById[P(id).dog].name).join('、')}先咬，同一樣可以再咬` : '可以再咬，也可以停手裝乖') : '點一樣，咬下去！', kn || fl ? 'bad' : '')
    for (const c of this.cards) { const o = p.objects.find(x => x.id === c.o.id), g = begin(c.cv), own = o.owner && o.level ? o.owner : null, busy = p.busy && p.busy.objId === o.id
      const other = o.owner && o.owner !== me; cls(c.b, 'other', other); cls(c.b, 'mine', o.owner === me); cls(c.b, 'busy', busy); cls(c.b, 'hold', (p.busy && !busy) || (!o.owner && pts && p.canMore === false))
      text(c.sub, other ? (o.owner === 'cat' ? '處長弄壞的' : `${dogById[P(o.owner).dog].name}咬的`) : o.level >= 3 ? '咬到最爛了' : '')
      if (!g) continue; const { ctx, w, h: H } = g, k = t - (this.fx[o.id] ?? -9), s = Math.min(w, H) * 0.74
      objectIn(ctx, o.id, o.level, w / 2, H * 0.5, s, { t, shake: busy ? 1 : k < 0.4 ? 1 - k / 0.4 : 0 })
      if (own) badge(ctx, own === 'cat' ? 'cat' : P(own).dog, w - 24, 24, 38, own === me ? '#ffcf24' : '#fff8ea')
      if (busy) { ctx.lineCap = 'round'; ctx.strokeStyle = '#2a2025'; ctx.lineWidth = 13; const R = Math.min(w, H) * 0.42; ctx.beginPath(); ctx.arc(w / 2, H / 2, R, -Math.PI / 2, -Math.PI / 2 + clamp(1 - p.busy.left / PICK, 0.01, 1) * 6.283); ctx.stroke(); ctx.strokeStyle = '#e23b3b'; ctx.lineWidth = 8; ctx.stroke() }
      for (let i = 0; i < 3; i++) if (o.owner === me || !o.owner) drawTreat(ctx, 21, H - 15 - i * 24, 12, 0, i < o.level ? '#e9b45c' : 'rgba(42,32,37,.12)')
    }
  }
  rubFrame(t, v, p, mine, P) {
    const ids = p.dogs.map(d => d.id).filter(id => id !== v.me.id), has = mine.crumbs.length, r = this.rubbed && t - this.rubbed.at < 1.6 ? this.rubbed : null
    const nm = id => dogById[P(id).dog].name
    this.say(r && r.from === v.me.id ? `蹭給${nm(r.to)}了！` : r && r.to === v.me.id ? `${nm(r.from)}蹭到你臉上！快蹭回去！` : has ? '主人回來了！點一隻狗，把碎屑蹭給牠' : '你很乾淨，小心別人來蹭', has ? 'bad' : 'good')
    if (this._ids !== ids.join()) { this._ids = ids.join(); this.slots.textContent = ''; this.slots.style.setProperty('--n', ids.length); ids.forEach(id => this.slots.append(h('button', { type: 'button', class: 'rub-b', 'data-t': 'rub-' + id, 'aria-label': `蹭給${nm(id)}`, onclick: () => { this.s.send({ t: 'rub', target: id }) } }, h('b', null, nm(id)), h('small', null, P(id).name)))) }
    const left = this.s.left(); if (left < 1.6) { this.say('主人進門了，裝乖！', 'bad'); cls(this.slots, 'gone', true); const g = begin(this.cv); if (g) drawBehindDoor(g.ctx, g.w, g.h, { t, open: clamp((1.2 - left) / 1.2), knock: 0, dog: P(v.me.id).dog, others: ids.map(id => P(id).dog), crumbs: mine.crumbs, objects: p.objects.filter(o => o.level) }); return }
    const g = begin(this.cv); if (!g) return; const { ctx, w, h: H } = g; ctx.fillStyle = '#ffd98a'; ctx.fillRect(0, 0, w, H); ctx.fillStyle = '#e9b45c'; ctx.fillRect(0, H * 0.46, w, 6); ctx.fillStyle = '#d99c4b'; ctx.fillRect(0, H * 0.46 + 6, w, H)
    const cr = id => p.dogs.find(d => d.id === id).crumbs, n = ids.length, cw = w / n, s1 = Math.min(cw * 0.96, H * 0.34)
    ids.forEach((id, i) => { const hit = r && (r.to === id || r.from === id); drawDogFace(ctx, P(id).dog, cw * (i + 0.5) + (hit ? Math.sin(t * 40) * 4 : 0), H * 0.24, s1, { t: t + i, mood: hit && r.to === id ? 'shock' : 'innocent', bark: this.app.voiceOf(id).b, crumbs: cr(id), cone: P(id).cone, tail: Math.sin(t * 5 + i) * 0.4, tailAmp: 0.22, look: { x: 0, y: 0.4 } }) })
    const s2 = Math.min(w * 0.66, H * 0.42); drawDogFace(ctx, P(v.me.id).dog, w / 2, H * 0.69, s2, { t, mood: has ? 'shock' : 'smug', bark: 0, crumbs: mine.crumbs, cone: P(v.me.id).cone, tail: Math.sin(t * 9) * 0.6, tailAmp: 0.22, look: { x: 0, y: -0.5 } })
    fatText(ctx, has ? `你臉上有${mine.crumbs.map(c => CRUMBS[c].name.slice(0, 2)).join('、')}碎屑` : '你臉上很乾淨', w / 2, H * 0.94, Math.min(26, w * 0.06), { fill: has ? '#ffcf24' : '#fff8ea' })
  }
}
