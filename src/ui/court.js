// 審問與判決：嫌犯指認照。這是整個遊戲最重要的畫面。
import { h, btn, press, markScreen, dropSheet, canvas, begin, Layer, cls, text, clear, clamp, back, sheet, still, css } from './dom.js'
import { Shell } from './shell.js'
import { RULES, ROOMS, objById, dogById } from '../data.js'
import { drawDogFace, drawCatFace, drawDogArm, drawOwnerHand, drawDogRear, dogRearTail } from './deps.js'
import { heightWall } from './wall.js'
import { fatText, label, rr, FONT } from './type.js'
import { objectIn, badge, reach, wagLine, wagColor } from './bits.js'
import { GuiltyShot } from './guilty.js'
import { paintShot } from './office.js'
import { recTag } from './scene.js'
import { Tail } from './tail.js'
import { sfx, tailSound, holdBark } from './sfx.js'
import { mic } from './mic.js'

const stuck = d => d.cone && RULES.coneStillsTail   // 舊規則：戴圈的狗尾巴不晃
const nameOf = (v, id) => id === 'cat' ? '處長' : dogById[v.players.find(p => p.id === id).dog].name

export class Court extends Shell {
  constructor(app) {
    super(app, 'court'); this.s = app.session; const v = this.s.view, own = this.own = v.me.role === 'owner'
    this.sel = null; this.tail = new Tail(Math.random() * 9); this.finger = null; this.tailAt = 0; this.sm = {}; this.revealAt = -9; this.askAt = -9; this.full = {}
    this.evs = h('div', { class: 'evs' }); this.askC = canvas('ask-cv'); this.askBar = h('i'); this.askB = h('div', { class: 'askb', 'aria-live': 'assertive' }, this.askC, h('div', { class: 'askt' }, this.askBar))
    this.cv = canvas('line-cv'); this.slotW = h('div', { class: 'slots' }); this.wallB = h('div', { class: 'line' }, this.cv, this.slotW)
    this.wall = new Layer((c, w, H, T) => heightWall(c, w, H, { rows: this.rows ? this.rows.length : 1, floor: 0.9 }))
    this.panel = h('div', { class: 'panel' }); this.ghost = canvas('dragev'); this.ghost.hidden = true
    this.stage.append(h('div', { class: 'top' }, this.evs, this.askB), this.wallB, this.panel, this.ghost)
    this.shotC = canvas('shot'); this.shotC.hidden = true; this.wallB.append(this.shotC); this.shot = new GuiltyShot()
    own ? this.ownerPanel() : this.dogPanel()
    this.key = e => this.onKey(e); addEventListener('keydown', this.key); addEventListener('keyup', this.key)
  }
  destroy() { this.shot.stop(); if (this.hold && this.hold.k) this.hold.k.end(); this.hold = null; removeEventListener('keydown', this.key); removeEventListener('keyup', this.key); this.ghost.remove() }

  // ── 主人的面板 ──
  ownerPanel() {
    this.pc = canvas('pick-cv'); this.askBtn = btn('問：這是誰咬的？', () => { if (this.sel) { this.s.send({ t: 'ask', objId: this.sel }); this.sel = null } }, { cls: 'big red', t: 'ask', sfx: 'grab', guard: true })
    this.submit = btn('', () => this.doSubmit(), { t: 'submit', guard: true }); this.watch = h('p', { class: 'watch' }); this.lie = canvas('lie'); this.guide = h('p', { class: 'guide' }); this.quota = h('p', { class: 'quota' }, h('span', null, '還能問'), h('b', null, ''))
    this.askRow = h('div', { class: 'askrow' }, this.pc, this.askBtn)
    this.photoB = btn('照片', () => this.showPhoto(), { cls: 'white doc', t: 'photo', icon: 'camera', guard: true }); this.logB = btn('問話紀錄', () => this.showLog(), { cls: 'white doc', t: 'log', icon: 'question', guard: true })
    this.panel.append(this.watch, this.lie, this.quota, this.guide, this.askRow, h('div', { class: 'prow' }, h('div', { class: 'docs' }, this.photoB, this.logB), this.submit))
  }
  doSubmit() {
    const c = this.s.view.court; if (!this.judge(c)) return
    if (!Object.keys(c.assign).length && !this.sure) { this.sure = this.app.t; return sfx('deny') }
    this.s.send({ t: 'submit' }); this.sure = null
  }
  judge(c) { return c.canJudge ?? (this.s.view.phase === 'verdict' || !c.asksLeft) }
  // ── 狗的面板：左邊壓尾巴、右邊叫 ──
  dogPanel() {
    this.tc = canvas('tail-cv', { 'data-t': 'tail', 'aria-label': '左右拖，把尾巴壓在中間' }); this.info = h('div', { class: 'secret' }); this.infoB = h('div', { class: 'info' }, this.info); this.cue = h('p', { class: 'cue' }); this.cueC = canvas('', { 'aria-hidden': 'true' }); Object.assign(this.cueC.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', opacity: '.38', pointerEvents: 'none' }); this.cueC.hidden = true; this.cue.style.textShadow = '0 0 6px #1d5a45, 0 0 6px #1d5a45, 0 2px 10px #1d5a45'
    this.bc = canvas('bark-cv'); this.bark = h('button', { type: 'button', class: 'barkpad', 'data-t': 'bark', 'aria-label': '按住叫，越久越長，越上面聲音越高' }, this.bc)
    this.panel.classList.add('dogp'); this.panel.append(this.left = h('div', { class: 'left' }, this.infoB, this.tc), this.bark, this.cueC, this.cue)
    const tc = this.tc, set = e => { const r = tc.getBoundingClientRect(); this.finger = clamp((e.clientX - r.left - r.width / 2) / (r.width * 0.42), -1, 1) }
    tc.addEventListener('pointerdown', e => { e.preventDefault(); this.tid = e.pointerId; try { tc.setPointerCapture(e.pointerId) } catch { /* 合成事件 */ } set(e); sfx('grab') })
    tc.addEventListener('pointermove', e => { if (e.pointerId === this.tid) set(e) })
    const up = e => { if (e.pointerId === this.tid) { this.tid = null; this.finger = null } }; tc.addEventListener('pointerup', up); tc.addEventListener('pointercancel', up)
    const b = this.bark, pt = e => { const r = b.getBoundingClientRect(); if (this.hold) this.slide(clamp(1 - (e.clientY - r.top) / r.height, 0.04, 0.96)) }
    b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId) } catch { /* 合成事件 */ } const r = b.getBoundingClientRect(); this.grip(clamp(1 - (e.clientY - r.top) / r.height, 0.04, 0.96)) }); b.addEventListener('pointermove', pt)
    const end = () => this.woof(); b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end); b.addEventListener('contextmenu', e => e.preventDefault())
  }
  grip(pitch) { if (this.hold) this.woof(); const v = this.s.view; this.hold = { at: this.app.t, pitch, k: holdBark(v.players.find(p => p.id === v.me.id).dog, { pitch }) } }
  slide(pitch) { const q = this.hold; if (!q) return; q.pitch = pitch; q.k && q.k.set(pitch) }
  woof() { const q = this.hold; if (!q) return; this.hold = null; const own = q.k && q.k.end(), dur = clamp(own || this.app.t - q.at, 0.16, 1.3); this.app.bark({ loud: clamp(0.55 + dur * 0.35, 0, 1), pitch: q.pitch, dur }, { played: true }) }
  onKey(e) {
    if (this.own || (e.target && e.target.tagName === 'INPUT')) return; const dn = e.type === 'keydown', c = e.code
    if (c === 'ArrowLeft' || c === 'KeyA' || c === 'ArrowRight' || c === 'KeyD') { const s = c === 'ArrowLeft' || c === 'KeyA' ? -1 : 1; if (dn) this.kf = s; else if (this.kf === s) this.kf = 0; e.preventDefault(); this.kOn = true }
    else if (c === 'Space') { e.preventDefault(); if (dn && !e.repeat) this.grip(this.kp ?? 0.5); else if (!dn) this.woof() }
    else if (c === 'ArrowUp' || c === 'ArrowDown') { this.kp = dn ? (c === 'ArrowUp' ? 0.85 : 0.15) : 0.5; this.slide(this.kp) }
  }

  // ── 證物 ──
  buildEvidence(v) {
    const sig = v.court.objects.map(o => o.id + o.level).join(); if (sig === this._ev) return; this._ev = sig
    this.ev = v.court.objects.map(o => {
      const cv = canvas('ev-cv'), tag = h('small'), b = h('button', { type: 'button', class: 'ev' + (objById[o.id].name.length > 3 ? ' long' : ''), 'data-t': 'ev-' + o.id, 'aria-label': `證物：${objById[o.id].name}` }, cv, h('b', null, objById[o.id].name), tag), it = { o, cv, tag, b }
      if (this.own) this.dragger(b, it); else b.addEventListener('click', () => { sfx('tap'); this.poke = { id: o.id, at: this.app.t } })
      return it
    })
    this.evs.style.setProperty('--n', Math.max(4, this.ev.length)); clear(this.evs, this.ev.map(e => e.b))
  }
  dragger(b, it) {
    let st = null
    b.addEventListener('pointerdown', e => { st = { x: e.clientX, y: e.clientY, id: e.pointerId }; try { b.setPointerCapture(e.pointerId) } catch { /* 合成事件 */ } })
    b.addEventListener('pointermove', e => { if (!st || e.pointerId !== st.id) return
      if (!st.drag && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 9 && this.canAssign()) { st.drag = true; this.sel = it.o.id; this.drag = it.o; this.ghost.hidden = false; sfx('grab') }
      if (st.drag) { const r = this.stage.getBoundingClientRect(); this.ghost.style.transform = `translate(${e.clientX - r.left - 48}px,${e.clientY - r.top - 66}px)`; this.over = this.slotAt(e.clientX, e.clientY - 14) } })
    const end = e => { if (!st) return; const d = st.drag; st = null; if (d) { this.ghost.hidden = true; this.drag = null; const to = this.over; this.over = null; if (to && e.type === 'pointerup') this.assign(it.o.id, to); this.sel = null; this.skip = performance.now() } }
    b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end)
    b.addEventListener('click', () => { if (performance.now() - (this.skip ?? -999) < 90) return   // 滑鼠拖完會多一個 click；手指不會
      if (this.s.view.court.ask) return; sfx('grab'); this.sel = this.sel === it.o.id ? null : it.o.id })
  }
  canAssign() { const v = this.s.view; return this.own && v.court && !v.court.ask }
  slotAt(x, y) { for (const s of this.slots || []) { const r = s.b.getBoundingClientRect(); if (x > r.left && x < r.right && y > r.top && y < r.bottom) return s.id } return null }
  assign(objId, to) {
    const v = this.s.view, a = v.court.assign; if (to !== 'cat' && a[objId] !== to && Object.entries(a).filter(([k, x]) => k !== objId && x === to).length >= (v.court.max || RULES.maxAccuse)) { this.full[to] = this.app.t; sfx('deny'); this.app.buzz(60); this.note = { m: `${nameOf(v, to)}已經滿了，先拿掉一件`, at: this.app.t, tone: 'bad' }; return }
    const off = a[objId] === to && to !== 'cat'; sfx('drop'); this.s.send({ t: 'assign', objId, to: off ? null : to }); this.landed = { objId, to, at: this.app.t }
  }
  tapSlot(id) {
    const v = this.s.view, c = v.court
    if (this.own) { if (c.ask) return; if (!this.sel) { sfx('deny'); this.note = { m: '先點上面一樣證物', at: this.app.t }; return } const s = this.sel; this.sel = null; return this.assign(s, id) }
    if (c.ask && c.ask.stage === 'react') { if (id === v.me.id) { this.note = { m: '不能指自己，指別人！', at: this.app.t }; return } sfx('point'); this.my = id; this.s.send({ t: 'point', target: id }) }
    else this.note = { m: '等主人問話，才能指人', at: this.app.t }
  }

  // ── 指認牆 ──
  buildSlots(v) {
    if (this.slots) return
    this.slots = [...v.court.dogs.map(d => d.id), 'cat'].map(id => {
      const me = id === v.me.id, p = v.players.find(q => q.id === id), stick = h('div', { class: 'sticks' }), nm = h('b', null, nameOf(v, id)), st = h('span', { class: 'ok' }, '想好了'), mo = h('span', { class: 'mouth' }, '嘴巴沒停'), wag = canvas('wagc'), kit = h('span', { class: 'kit' }, stick, this.own ? wag : null), bet = this.own || me ? null : h('span', { class: 'bet' }, h('b'), h('i'))
      const b = h('button', { type: 'button', class: 'slot' + (me ? ' me' : ''), 'data-t': 'slot-' + (id === 'cat' ? 'cat' : id), 'aria-label': nameOf(v, id) }, st, mo, h('span', { class: 'foot' }, h('span', { class: 'plate' }, nm, h('small', null, id === 'cat' ? '貓' : me ? '你' : p.name)), kit, bet))
      press(b, () => this.tapSlot(id)); return { id, b, stick, st, mo, wag, bet, nm, kit }
    })
    clear(this.slotW, this.slots.map(s => s.b))
  }
  place(w, H) {
    const n = this.slots.length, sig = `${Math.round(w)}x${Math.round(H)}`; if (sig === this._pl) return; this._pl = sig
    const wide = w / n > H * 0.42 || w > H * 1.7
    const rows = this.rows = wide ? [n] : n === 3 ? [2, 1] : n === 4 ? [2, 2] : n === 5 ? [3, 2] : [3, 3], rh = H / rows.length; let i = 0
    const cw = Math.min(w / Math.max(...rows), wide ? 460 : w); rows.forEach((c, r) => { const x0 = (w - cw * c) / 2; for (let k = 0; k < c; k++) { const s = this.slots[i++]; s.x = x0 + cw * k; s.y = rh * r; s.w = cw; s.h = rh; Object.assign(s.b.style, { left: s.x + 'px', top: s.y + 'px', width: cw + 'px', height: rh + 'px' }) } })
    const size = cw < 104 ? 'tiny' : cw < 160 ? 'slim' : cw < 260 ? 'mid' : 'wide', pl = { tiny: this.own ? 88 : 68, slim: 50, mid: this.own ? 58 : 46, wide: this.own ? 66 : 54 }[size], f = Math.min(cw * (size === 'wide' ? 1.14 : size === 'slim' ? 1.13 : 0.98), (rh - pl) * 0.9); this.cw = cw
    for (const s of this.slots) { s.cx = s.x + s.w / 2; s.cy = s.y + (rh - pl) * 0.5; s.f = s.id === 'cat' ? f * 0.86 : f; for (const k of ['tiny', 'slim', 'mid', 'wide']) cls(s.b, k, k === size)
      s.nm.style.fontSize = size === 'slim' && cw < 128 && s.nm.textContent.length > 2 ? '13px' : ''; s.kit.parentNode.style.gap = size === 'slim' ? '2px' : '' }
    this.size = size
  }

  event(e, app) {
    if (e.e === 'ask') { dropSheet(); this.nudge = false; this.shot.stop(); this.sel = null; this.step = 0; this.stepAt = this.askAt = app.t; this.my = null; this.tail = new Tail(Math.random() * 40); this.heard = {}; sfx('ask'); setTimeout(() => sfx('ownerAsk'), 350); app.buzz(80) }
    else if (e.e === 'reveal') { this.shotDid = false; this.revealAt = app.t; sfx('reveal'); app.shake(16); app.buzz(160) }
    else if (e.e === 'bark') { (this.heard || (this.heard = {}))[e.id] = app.t }
  }
  mood(d, v, t) {
    const c = v.court, a = c.ask, u = this.app.voiceOf(d.id), rec = t - u.at, sm = this.sm[d.id]
    if (d.id === v.me.id && this.hold) return ['bark', 0.5 + Math.min(0.5, t - this.hold.at)]
    if (a && a.stage === 'reveal') { const n = c.dogs.filter(q => q.point === d.id).length; return [n ? 'shock' : 'angry', u.b] }
    if (rec < 1.5) return [u.loud > 0.72 && u.b > 0 ? 'bark' : u.pitch > 0.6 ? 'sad' : u.pitch < 0.4 ? 'angry' : u.b > 0 ? 'bark' : 'neutral', u.b]
    if (a && a.stage === 'react') { if (sm && sm.wild > 0.62) return ['shock', 0]; if (t - this.askAt > 1.1 && !(this.heard && this.heard[d.id] > this.askAt)) return ['away', 0] }
    return ['neutral', u.b]
  }

  frame(t, dt) {
    const v = this.s.view, c = v && v.court; if (!c) return; const a = c.ask, react = a && a.stage === 'react', reveal = a && a.stage === 'reveal', verdict = v.phase === 'verdict', P = id => v.players.find(p => p.id === id)
    if (this._ph !== v.phase + !!a) { this._ph = v.phase + !!a; markScreen(); this.sure = null }
    this.buildEvidence(v); this.buildSlots(v); this.time(this.s.left(), { hurry: 10, quiet: !!a })
    cls(this.el, 'asking', !!a); cls(this.el, 'react', react); cls(this.el, 'verdict', verdict)
    const aLeft = a ? Math.max(0, a.left - (performance.now() - this.s.viewAt) / 1000) : 0
    if (!this.own) { cls(this.el, 'betting', react && !!v.truthMap); if (react) { this.lesson(v, c, a, t); this.stakes(v, a) } }
    this.talk(v, c, a, t, react, reveal, verdict)
    this.tailFrame(v, t, dt, react)

    // 證物列
    for (const e of this.ev) { const to = c.assign[e.o.id], who = !this.own && v.truthMap && v.truthMap[e.o.id]
      cls(e.b, 'sel', this.sel === e.o.id); cls(e.b, 'mine', v.mine && v.mine.includes(e.o.id)); cls(e.b, 'given', to && to !== 'cat'); text(e.tag, to ? nameOf(v, to) : verdict ? '沒選' : '')
      const g = begin(e.cv); if (!g) continue; objectIn(g.ctx, e.o.id, e.o.level, g.w / 2, g.h / 2, g.w * 1.02, { fit: g.h * 0.86, t, shake: this.sel === e.o.id ? 0.25 : 0 }); if (who) badge(g.ctx, who === 'cat' ? 'cat' : P(who).dog, g.w - 13, 13, 25, who === v.me.id ? '#ffcf24' : '#fff8ea') }
    if (this.drag) { const g = begin(this.ghost); if (g) objectIn(g.ctx, this.drag.id, this.drag.level, g.w / 2, g.h / 2, g.w * 0.9, { t, shake: 0.4 }) }
    if (a) { const g = begin(this.askC); if (g) { const { ctx, w, h: H } = g, k = back((t - this.askAt) * 3.2), s = Math.min(H * 1.35, w * 0.25), sz = Math.min(H * 0.62, 74, (w * 0.96 - s) / 6.5), tw = sz * 6.4, x0 = (w - s - tw) / 2; const hx = x0 + s * 0.5, hy = H * 0.3 - (1 - Math.min(1, k)) * H; ctx.save(); ctx.translate(hx, hy); ctx.rotate(Math.sin(t * 3.2) * 0.06); objectIn(ctx, a.objId, c.objects.find(o => o.id === a.objId).level, 0, H * 0.36, s * 0.92, { fit: H * 0.66, t }); ctx.restore(); drawOwnerHand(ctx, hx, hy, H * 1.15, { t, pose: 'hold' }); fatText(ctx, '這是誰咬的？', x0 + s + tw / 2, H / 2, sz * Math.min(1, k), { fill: '#ffcf24', drop: '#e23b3b', wobble: 0.8 }) }
      css(this.askBar, 'transform', `scaleX(${(react ? aLeft / (a.total || RULES.askReact) : 0).toFixed(3)})`) }

    // 指認牆
    const g = begin(this.cv); if (!g) return; const { ctx, w, h: H } = g; this.cvW = w; this.place(w, H); this.wall.paint(ctx, w, H, t, String(this.rows))
    // 伸腳互指：全部一起。會經過第三隻狗的手先畫在大家後面，才不會蓋住臉
    const rk = (t - this.revealAt) * 3.4, arms = []
    if (reveal) c.dogs.forEach(d => { if (!d.point) return; const L = c.dogs.filter(q => q.point === d.point); arms.push(this.arm(d.id, d.point, back(rk), P, (L.indexOf(d) - (L.length - 1) / 2) * 0.34)) })
    else if (react && !this.own) { const me = c.dogs.find(d => d.id === v.me.id), to = this.my || me.point; if (to) arms.push(this.arm(me.id, to, 0.95 + Math.sin(t * 8) * 0.03, P, 0)) }
    const draw = q => drawDogArm(ctx, q.dog, q.x0, q.y0, q.x1, q.y1, q.f, clamp(q.k, 0.05, 1.06)); this.hands = Object.fromEntries(arms.map(q => [q.id, q.side]))
    arms.filter(q => q.far).forEach(draw); for (const s of this.slots) this.suspect(ctx, s, v, c, t, dt, react, reveal); arms.filter(q => !q.far).forEach(draw); if (this.own) for (const s of this.slots) if (s.id !== 'cat') this.card(s, c, c.dogs.find(q => q.id === s.id))
    const low = this.size === 'slim', vs = clamp(this.cw * (low ? 0.15 : 0.14), 17, 34); for (const s of this.slots) css(s.kit, 'visibility', low && reveal ? 'hidden' : 'visible')
    if (reveal) for (const s of this.slots) { const n = c.dogs.filter(d => d.point === s.id).length; if (n && rk > 1) fatText(ctx, n === 1 ? '1 票' : `${n} 票`, s.x + s.w - vs * (low ? 1.3 : 1.35), low ? s.y + s.h - vs * 0.9 - 4 : s.y + vs * 0.72 + 3, vs, { fill: '#e23b3b', stroke: '#fff8ea', outer: 0.3, wobble: 0.5 }) }
    if (!this.own) this.blame(v, c, ctx, t)
    if (react && this.nudge) { const L = this.slots.filter(q => q.id !== v.me.id), q = L[Math.floor((t - this.askAt) / 1.1) % L.length], k = (t - this.askAt) / 1.1 % 1, dip = Math.sin(Math.min(1, k * 1.6) * Math.PI) * 16; drawOwnerHand(ctx, q.cx + q.f * 0.1, q.cy + q.f * 0.16 + 14 - dip, clamp(q.f * 1.1, 90, 210), { t: 0, pose: 'point', angle: -Math.PI / 2 - 0.35, reach: 260 }) }
    this.shotFrame(v, c, t, reveal)
    if (!this.own) this.barkFrame(t)
    else this.ownerFrame(v, c, a, t, react, reveal, verdict, aLeft)
  }
  // 狗都在現場，知道是誰咬的：指之前就看得到這樣說能賺多少
  stakes(v, a) {
    const who = v.truthMap && v.truthMap[a.objId], pay = RULES.believed || { true: 1, lie: 2 }; if (!who) return
    for (const s of this.slots) if (s.bet) { const honest = s.id === who; cls(s.bet, 'honest', honest); text(s.bet.firstChild, honest ? '說實話' : '騙他'); text(s.bet.lastChild, `+${honest ? pay.true : pay.lie}`); cls(s.b, 'chosen', this.my === s.id) }
  }
  // 整場第一題分步教：先點狗 → 尾巴 → 汪；之後的題目三樣一起
  lesson(v, c, a, t) {
    const first = a.first ?? (v.round === 1 && !c.log.length); if (!first) { this.step = 3; return }
    const me = c.dogs.find(d => d.id === v.me.id), k = t - this.stepAt
    this.nudge = this.step === 0 && !this.my && !me.point && t - this.askAt > Math.min(7, (a.total || 9) - 2)
    for (const s of this.slots) cls(s.b, 'nudge', this.nudge && s.id !== v.me.id)
    if (this.step === 0 && (this.my || me.point)) { this.step = 1; this.stepAt = t; this.tail = new Tail(Math.random() * 40); sfx('grab') }
    else if (this.step === 1 && k > 2) { this.step = 2; this.stepAt = t; sfx('grab') }
  }
  // 主人把證物掛到我身上：手機震一下、閃紅、喊一句（真有咬的那句只有自己看得到）
  blame(v, c, ctx, t) {
    const now = Object.entries(c.assign).filter(([, x]) => x === v.me.id).map(([k]) => k), s = this.slots.find(q => q.id === v.me.id); if (!s) return
    if (this.had) { const add = now.find(k => !this.had.includes(k)); if (add) { this.hit = { at: t, guilty: !!(v.mine && v.mine.includes(add)) }; sfx('drop'); this.app.buzz([80, 50, 80]); this.app.shake(8) } } this.had = now
    const k = this.hit ? t - this.hit.at : 9; cls(s.b, 'struck', k < 1.5); if (k < 1.7) fatText(ctx, this.hit.guilty ? '完了……' : '冤枉啊！', clamp(s.cx, s.w * 0.4, s.cx + s.w), s.cy - s.f * 0.3, clamp(s.f * 0.22, 24, 52) * back(k * 4), { fill: this.hit.guilty ? '#bfe0ff' : '#ffcf24', drop: '#e23b3b', wobble: 1, maxW: s.w * 0.98 })
  }
  // 揭曉後 1.5 秒：全場晃最大的那顆屁股
  shotFrame(v, c, t, reveal) {
    const L = c.log[c.log.length - 1]
    if (reveal && !this.shotDid && L && t - this.revealAt > 1.5) {   // 先讓大家看清楚誰指誰
      this.shotDid = true; const dogs = c.dogs.map(d => { const p = v.players.find(q => q.id === d.id), s = this.slots.find(q => q.id === d.id); return { id: d.id, dog: p.dog, name: `${dogById[p.dog].name}（${p.name}）`, amp: L.tails[d.id] || 0, from: { x: s.cx, y: s.cy, s: s.f } } })
      this.shot.start(dogs, c.ask.guilty, t); this.shotC.hidden = false }
    if (this.shotC.hidden) return; const g = begin(this.shotC); if (g && !this.shot.draw(g.ctx, g.w, g.h, t)) this.shotC.hidden = true
  }
  arm(from, to, k, P, off) {
    const A = this.slots.find(s => s.id === from), B = this.slots.find(s => s.id === to), r = reach(A, B, off)
    const far = this.slots.some(s => { if (s === A || s === B) return false; const L = Math.hypot(r.x1 - r.x0, r.y1 - r.y0), q = clamp(((s.cx - r.x0) * (r.x1 - r.x0) + (s.cy - r.y0) * (r.y1 - r.y0)) / (L * L)); return Math.hypot(r.x0 + (r.x1 - r.x0) * q - s.cx, r.y0 + (r.y1 - r.y0) * q - s.cy) < s.f * 0.42 })
    return { ...r, id: from, dog: P(from).dog, f: A.f, k, far: far || r.y1 < r.y0 - Math.abs(r.x1 - r.x0) }
  }
  suspect(ctx, s, v, c, t, dt, react, reveal) {
    const sh = t - (this.full[s.id] ?? -9), dx = sh < 0.5 ? Math.sin(sh * 50) * 8 * (1 - sh * 2) : 0, over = this.over === s.id, target = this.own && (this.sel || this.drag)
    cls(s.b, 'over', over); cls(s.b, 'can', !!target || (react && !this.own && s.id !== v.me.id)); cls(s.b, 'pointed', false)
    const mine = Object.entries(c.assign).filter(([, to]) => to === s.id).map(([k]) => k), max = s.id === 'cat' ? 0 : c.max || RULES.maxAccuse, sig = mine.join() + '|' + max
    if (s.sig !== sig) { const grew = s.sig != null && mine.length > (s.n || 0); s.sig = sig; s.n = mine.length; clear(s.stick, mine.map(id => { const cv = canvas('stk'); cv._o = c.objects.find(o => o.id === id); return cv }), Array.from({ length: Math.max(0, max - mine.length) }, () => h('i', { class: 'stk none' }))); if (grew) { s.stick.classList.remove('pop'); void s.stick.offsetWidth; s.stick.classList.add('pop') } }
    cls(s.b, 'fullup', max > 0 && mine.length >= max); cls(s.mo, 'on', !react && !reveal && !!(c.heard && c.heard.includes(s.id)))
    for (const cv of s.stick.children) { if (!cv._o) continue; const g = begin(cv); if (g) objectIn(g.ctx, cv._o.id, cv._o.level, g.w / 2, g.h / 2, g.w * 0.84) }
    if (s.id === 'cat') { cls(s.st, 'on', false); return drawCatFace(ctx, s.cx + dx, s.cy, s.f, { t }) }
    const d = c.dogs.find(q => q.id === s.id), me = s.id === v.me.id, p = v.players.find(q => q.id === s.id), m = this.sm[s.id] || (this.sm[s.id] = { a: 0, wild: 0 })
    const goal = me ? this.tail.a : react ? d.tail : Math.sin(t * 3 + s.x) * 0.14; m.a += (goal - m.a) * Math.min(1, dt * 18); m.wild += ((react ? Math.abs(goal) : 0) - m.wild) * Math.min(1, dt * 2.6)
    const off = p.on === false; let [mood, bark] = this.mood(d, v, t); if (off) { mood = 'sleep'; bark = 0 } const tgt = reveal && d.point ? this.slots.find(q => q.id === d.point) : null
    const hop = bark > 0 && !still() ? -bark * s.f * 0.05 : 0
    ctx.save(); if (off) ctx.globalAlpha = 0.5
    drawDogFace(ctx, p.dog, s.cx + dx, s.cy + hop, s.f, { t: t + s.x, mood, bark, crumbs: d.crumbs, cone: d.cone, tail: m.a, tailAmp: clamp(m.wild * 1.1, 0.12, 1), hide: this.hands[s.id], look: tgt ? { x: clamp((tgt.cx - s.cx) / 120, -1, 1), y: clamp((tgt.cy - s.cy) / 120, -1, 1) } : mood === 'away' ? { x: 1, y: -0.3 } : { x: 0, y: 0.1 } })
    ctx.restore(); text(s.st, off ? '斷線了' : '想好了'); cls(s.st, 'off', off); cls(s.st, 'on', off || (react && (d.pointed || (me && this.my))))
    if (bark > 0.05) { const u = this.app.voiceOf(s.id); fatText(ctx, u.pitch > 0.6 ? '嗚～' : u.pitch < 0.4 ? '吼！' : '汪！', clamp(s.cx + s.f * 0.4, 0, (this.cvW || 9999) - clamp(s.f * (0.12 + u.loud * 0.1), 16, 40) * 1.5), s.cy - s.f * 0.36, clamp(s.f * (0.12 + u.loud * 0.1), 16, 40), { wobble: 1, fill: '#fff8ea' }) }
    // 每次問話尾巴晃多大
  }
  // 晃動紀錄卡（只有主人有）：貼著自己的名牌，一題一格，寫「穩／晃／猛」，不必靠顏色分辨
  card(s, c, d) {
    const n = c.log.length; cls(s.wag, 'on', !!n); if (!n) return; css(s.wag, '--n', String(n)); const g = begin(s.wag); if (!g) return; const { ctx, w, h: H } = g, cw = w / n, pic = H > 38, top = pic ? 27 : 0
    c.log.forEach((l, i) => { const X = cw * i, V = l.tails[d.id] || 0, st = stuck(d); if (pic) objectIn(ctx, l.objId, 1, X + cw / 2, 14, cw * 0.9, { fit: 23 })
      ctx.fillStyle = st ? '#2a2025' : V < 0.25 ? '#2f7d63' : V < 0.45 ? '#a35d08' : '#cf2b2b'; ctx.fillRect(X + (i ? 1 : 0), top, cw - (i ? 1 : 0), H - top); ctx.fillStyle = '#fff'; ctx.font = `900 ${pic ? 20 : Math.min(14, cw - 1)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(st ? '圈' : V < 0.25 ? '穩' : V < 0.45 ? '晃' : '猛', X + cw / 2 + (i ? 0.5 : 0), top + (H - top) / 2 + 1) })
  }
  talk(v, c, a, t, react, reveal, verdict) {
    const nt = this.note && t - this.note.at < 1.9 ? this.note : null, boss = `主人 ${v.players.find(p => p.id === v.ownerId).name} `
    if (nt) return this.say(nt.m, nt.tone || '')
    if (reveal) { const n = {}; c.dogs.forEach(d => { if (d.point) n[d.point] = (n[d.point] || 0) + 1 }); const top = Object.entries(n).sort((x, y) => y[1] - x[1])[0]; const who = c.dogs.filter(d => d.point); return this.say(!top ? '沒有一隻狗敢說話' : who.length === 1 ? `只有${nameOf(v, who[0].id)}敢指人` : top[1] > 1 ? `${top[1]} 隻狗都指${nameOf(v, top[0])}！` : '大家指的都不一樣！', 'bad') }
    if (this.own) { if (react) return this.say('看誰的尾巴壓不住！', 'bad')
      const j = this.judge(c), n = c.asksLeft; if (this.sel) return this.say(n && !verdict ? '問大家，或直接點兇手' : '點兇手，把這件掛上去')
      if (!c.log.length && n) return this.say('點一樣證物，問大家是誰咬的'); if (j && this.s.left() < 12) return this.say('時間快到了，按「判決！」', 'bad')
      return this.say(n ? `把證物掛到兇手身上，還能問 ${n} 次` : '把證物掛到兇手身上，然後判決') }
    if (react) { const me = c.dogs.find(d => d.id === v.me.id), pt = this.my || me.point, wild = Math.abs(this.tail.a) > 0.6 && this.step > 0 && !stuck(me)
      if (this.step === 0) return this.say('誰咬的？點一隻狗！'); if (this.step === 1) return this.say('換尾巴！往反方向輕輕拉'); if (this.step === 2 && t - this.stepAt < 1.6) return this.say('再按「汪」，喊冤！')
      return this.say(wild ? '尾巴壓不住了！' : !pt ? '點一隻狗，說是牠咬的！' : '壓好尾巴，再叫兩聲', wild ? 'bad' : '') }
    const on = Object.entries(c.assign).filter(([, x]) => x === v.me.id).map(([k]) => objById[k].name)
    if (on.length) return this.say(`${boss}把${on.join('、')}掛你身上，快喊冤！`, 'bad')
    this.say(!c.log.length ? `${boss}正在挑要問哪一件` : c.asksLeft ? `${boss}在想是誰，叫兩聲喊冤` : `${boss}要判決了，快喊冤`)
  }
  ownerFrame(v, c, a, t, react, reveal, verdict, aLeft) {
    cls(this.panel, 'watching', !!a); cls(this.panel, 'lying', reveal); text(this.watch, react ? String(Math.ceil(aLeft)) : ''); if (reveal) this.lies(v, c, t)
    const j = this.judge(c), show = !a && this.sel && c.asksLeft > 0 && !verdict, pics = c.photos || (c.photo ? [c.photo] : [])
    cls(this.askRow, 'on', show); if (show) { const o = c.objects.find(q => q.id === this.sel); const g = begin(this.pc); if (g) objectIn(g.ctx, o.id, o.level, g.w / 2, g.h / 2, g.h * 0.9, { t, shake: 0.2 }) }
    text(this.guide, !a && !show && !j ? '從上面挑一樣，問問牠們' : ''); this.quota.hidden = !!a || !!show || !c.asksLeft; text(this.quota.lastChild, String(c.asksLeft)); this.photoB.hidden = !pics.length; this.logB.hidden = !c.log.length; this.submit.hidden = !j || !!show; const last = !c.asksLeft; cls(this.submit, 'big', last); cls(this.submit, 'yellow', last); cls(this.submit, 'white', !last)
    if (this.sure && t - this.sure > 3) this.sure = null
    const none = c.objects.filter(o => !c.assign[o.id]).length; text(this.submit.querySelector('.lb'), this.sure ? '全部算處長的？再按一次' : none && none < c.objects.length ? `判決！（${none} 件算處長）` : '判決！')
  }
  // 測謊機：這一題每隻狗的尾巴晃多大
  lies(v, c, t) {
    const g = begin(this.lie), L = c.log[c.log.length - 1]; if (!g || !L) return; const { ctx, w, h: H } = g, n = c.dogs.length, cw = w / n, k = clamp((t - this.revealAt) * 1.6)
    ctx.fillStyle = '#fff8ea'; ctx.fillRect(0, 0, w, H); ctx.fillStyle = 'rgba(47,125,99,.18)'; for (let y = 10; y < H; y += 12) ctx.fillRect(0, y, w, 1.5)
    c.dogs.forEach((d, i) => { const x = cw * i, s = Math.min(38, cw * 0.36), V = L.tails[d.id] || 0; if (i) { ctx.fillStyle = '#2a2025'; ctx.fillRect(x - 1, 0, 2, H) } const word = stuck(d) ? '戴著圈' : V < 0.25 ? '很穩' : V < 0.45 ? '有點晃' : '晃很大', thin = cw < 88; badge(ctx, v.players.find(p => p.id === d.id).dog, thin ? x + cw / 2 : x + s / 2 + 6, thin ? H * 0.2 : H * 0.32, thin ? H * 0.34 : s); if (thin) { ctx.fillStyle = stuck(d) ? '#2a2025' : wagColor(V); ctx.font = `900 14px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(word, x + cw / 2, H * 0.5) } else { ctx.fillStyle = stuck(d) ? '#2a2025' : wagColor(V); ctx.font = `900 ${Math.min(17, cw * 0.155)}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(word, x + s + 11, H * 0.32) }
      if (!stuck(d)) { ctx.save(); ctx.beginPath(); ctx.rect(x, 0, cw * k, H); ctx.clip(); wagLine(ctx, x + 8, H * (thin ? 0.8 : 0.76), cw - 16, H * (thin ? 0.3 : 0.36), V); ctx.restore() } })
  }
  tailFrame(v, t, dt, react) {
    if (this.own) return; const step = react ? this.step ?? 3 : 0, me = v.players.find(p => p.id === v.me.id)
    cls(this.tc, 'on', !react || step > 0); cls(this.tc, 'toy', !react); cls(this.left, 'toy', !react); cls(this.infoB, 'on', !react); cls(this.cue, 'on', react && step === 0); this.cueC.hidden = !(react && step === 0); cls(this.panel, 'teach', react && step < 2); if (react && step === 0) text(this.cue, '點上面的一隻狗，說是牠咬的')
    if (this.kOn && this.tid == null) { this.kv = (this.kv || 0) + ((this.kf || 0) - (this.kv || 0)) * Math.min(1, dt * 14); this.finger = this.kv }
    if (!react) {   // 沒在問話：尾巴隨便甩著玩（只有自己的畫面，不影響線索）
      const m = v.mine || []; text(this.info, m.length ? `你咬了${m.map(i => objById[i].name).join('、')}，別露餡` : '你什麼都沒咬，理直氣壯！')
      const held = this.tid != null || !!this.kf; this.tail.step(dt, 0.55, held ? clamp((this.finger || 0) * 1.5, -1.5, 1.5) : null); if (held) tailSound(this.tail.a)
      const g = begin(this.tc); if (g) drawTailPad(g.ctx, g.w, g.h, this.tail, 0.55, held ? this.finger : null, dogById[me.dog], t, true); return }
    // 第一題還沒教到尾巴時，尾巴只輕輕晃，不算玩家的錯
    const f = (v.tailForce ?? 1) * (step === 0 ? 0.3 : 1)
    this.tail.step(dt, f, this.finger); tailSound(f ? this.tail.a : 0); if (t - this.tailAt > 0.09) { this.tailAt = t; this.s.send({ t: 'tail', v: +this.tail.a.toFixed(2) }) }
    if (step === 0) { const g = begin(this.cueC); if (g) { const z = Math.min(g.h * 1.02, g.w * 0.8); drawDogRear(g.ctx, me.dog, g.w / 2, g.h - z * 0.5, z, { t, tail: this.tail.a, force: 1 }) } return }
    const g = begin(this.tc); if (!g) return; drawTailPad(g.ctx, g.w, g.h, this.tail, f, this.finger, dogById[me.dog], t)
  }
  barkFrame(t) {
    const g = begin(this.bc); if (!g) return; const { ctx, w, h: H } = g, q = this.hold; const c = mic.status === 'on'
    const gr = ctx.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#ffe27a'); gr.addColorStop(1, '#f09a2c'); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, H)
    ctx.fillStyle = 'rgba(42,32,37,.78)'; ctx.font = `800 13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('高：裝可憐', w / 2, 16); ctx.fillText('低：兇巴巴', w / 2, H - 15)
    const y = q ? H * (1 - q.pitch) : H / 2, L = q ? Math.min(1, (t - q.at) / 1.3) : 0; if (q) { ctx.strokeStyle = '#2a2025'; ctx.lineWidth = 3; for (let i = 0; i < 3; i++) { ctx.globalAlpha = 1 - ((t * 3 + i / 3) % 1); ctx.beginPath(); ctx.arc(w / 2, y, 14 + ((t * 3 + i / 3) % 1) * w * 0.5, 0, 7); ctx.stroke() } ctx.globalAlpha = 1 }
    fatText(ctx, q ? '汪' + '～'.repeat(Math.floor(L * 3)) : '汪', w / 2, clamp(y, 40, H - 40), Math.min(w * 0.42, H * 0.3) * (1 + L * 0.25), { fill: '#fff8ea', drop: '#e23b3b', maxW: w * 0.92 }); if (c && !q) { ctx.fillStyle = '#2a2025'; ctx.font = `800 12px ${FONT}`; ctx.fillText('對手機叫也行', w / 2, H * 0.74) }
    if (q && t - q.at > 1.3) this.woof()
  }

  // ── 隨時可以翻的資料 ──
  showPhoto() {
    const c0 = this.s.view.court, L = c0.photos || (c0.photo ? [c0.photo] : []), cvs = L.map(p => [canvas('ph-big'), p])
    sheet('偷看拍到的照片', h('div', { class: 'pics' }, cvs.map(([c, p]) => h('div', { class: 'polaroid' }, c, h('p', { class: 'cap' }, `${ROOMS[p.room].name}，出門後 ${Math.round(p.at)} 秒`)))), { frame: t => { const v = this.s.view; for (const [c, p] of cvs) { const g = begin(c); if (g) { paintShot(g.ctx, g.w, g.h, p, v, t, false, true); recTag(g.ctx, g.w, g.h, t, ROOMS[p.room].name, false) } } } })
  }
  showLog() {
    const v = this.s.view, L = v.court.log; if (!L.length) return void sheet('問話紀錄', h('p', { class: 'cap big' }, '還沒問過話。問完會記下每隻狗指了誰、尾巴晃多大。'))
    const cvs = []; const mk = (cl, f) => { const c = canvas(cl); cvs.push([c, f]); return c }
    sheet('問話紀錄', h('div', { class: 'log' }, L.map(l => h('section', { class: 'lg' }, h('h3', null, mk('lg-o', (x, w, H) => objectIn(x, l.objId, 2, w / 2, H / 2, w * 0.95)), `${objById[l.objId].name}是誰咬的？`), v.court.dogs.map(d => { const w0 = l.tails[d.id] || 0; return h('div', { class: 'lr' }, mk('lg-h', (x, w, H) => badge(x, v.players.find(p => p.id === d.id).dog, w / 2, H / 2, w * 0.92)), h('b', null, nameOf(v, d.id)), h('span', null, l.points[d.id] ? `指${nameOf(v, l.points[d.id])}` : '沒指人'), mk('lg-w', (x, w, H) => stuck(d) ? 0 : wagLine(x, 4, H / 2, w - 8, H * 0.8, w0)), h('em', { style: { color: wagColor(w0) } }, stuck(d) ? '戴圈' : w0 < 0.25 ? '很穩' : w0 < 0.45 ? '有點晃' : '晃很大')) })))), { frame: () => { for (const q of cvs) if (!q.done) { const g = begin(q[0]); if (g) { q[1](g.ctx, g.w, g.h); q.done = true } } } })
  }
}
// 壓尾巴：從背後看自己的狗，手指左右拖來抵住
function drawTailPad(ctx, w, H, T, f, finger, dog, t, toy) {
  const size = Math.min(H * 0.94, w * 0.84), cx = w / 2, cy = H - size * 0.5, R = dogRearTail(dog.id, cx, cy, size, 0), far = w + H
  ctx.fillStyle = f && !toy ? '#f7a48b' : '#83c3a8'; ctx.fillRect(0, 0, w, H)
  const wedge = (k, col) => { const a = R.swing * k; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(R.x, R.y); ctx.lineTo(R.x - Math.sin(a) * far, R.y - Math.cos(a) * far); ctx.lineTo(R.x + Math.sin(a) * far, R.y - Math.cos(a) * far); ctx.closePath(); ctx.fill() }
  if (f && !toy) { wedge(0.62, '#ffe08a'); wedge(0.27, '#9fd8b8') }
  drawDogRear(ctx, dog.id, cx, cy, size, { t, tail: T.a, force: f })
  if (toy && finger == null) return
  if (!f) return void label(ctx, '戴著羞恥圈，這次不用壓', w / 2, 17, Math.min(17, w * 0.065))
  if (finger != null) { const fx = cx + finger * w * 0.42; ctx.fillStyle = 'rgba(42,32,37,.22)'; ctx.fillRect(fx - 2, 0, 4, H); ctx.fillStyle = '#fff8ea'; ctx.strokeStyle = '#2a2025'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(fx, H * 0.62, 16, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#e23b3b'; ctx.beginPath(); ctx.arc(fx, H * 0.62, 7.5, 0, 7); ctx.fill() }
  else { label(ctx, w < 240 ? '往反方向輕拉' : '尾巴往哪甩，就往反方向輕輕拉', w / 2, 16, w < 240 ? Math.min(16, w * 0.115) : Math.min(17, w * 0.054)); const k = Math.sin(t * 5) * w * 0.16; ctx.fillStyle = '#fff8ea'; ctx.strokeStyle = '#2a2025'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx + k, H * 0.68, 13, 0, 7); ctx.fill(); ctx.stroke() }
}
