// 狗的拆家畫面（完整版的拆家與「主人回來了」都用這個）
import { h, canvas, begin, cls, text, clamp, lerp, icon, css } from './dom.js'
import { Shell } from './shell.js'
import { OBJECTS, RULES, ROOMS, objById, dogById, CRUMBS } from '../data.js'
import { paintRoom, pos, Smooth } from './scene.js'
import { drawTreat, badge, objTop } from './bits.js'
import { label, fatText, FONT } from './type.js'
import { sfx } from './sfx.js'

const KEY = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }
const JOY = 46

export class House extends Shell {
  constructor(app) {
    super(app, 'house'); this.s = app.session; this.keys = new Set(); this.m = { x: 0, y: 0 }; this.sent = { x: 0, y: 0, at: 0 }; this.bite = false
    this.smooth = new Smooth(); this.fx = []; this.born = null
    this.cv = canvas('home-cv')
    this.treat = h('b', null, '0'); this.crumbs = h('span', { class: 'cr' })
    this.stat = h('div', { class: 'hstat' }, h('span', { class: 'st' }, h('span', { class: 'bone' }, icon('bone')), this.treat), this.crumbs)
    this.biteB = h('button', { type: 'button', class: 'bite', 'data-t': 'bite', 'aria-label': '按住來咬' }, h('span', null, '咬'))
    this.joy = h('div', { class: 'joy' }, h('i')); this.alarm = h('div', { class: 'alarm', role: 'alert' })
    this.hint = h('p', { class: 'joyhint' }, matchMedia('(pointer: coarse)').matches ? '手指放這邊拖，走路' : '方向鍵走路，按住空白鍵咬')
    this.stage.append(this.cv, this.hint, this.joy, this.stat, this.biteB, this.alarm)
    const st = this.stage, b = this.biteB
    st.addEventListener('pointerdown', e => { if (e.target === b || b.contains(e.target) || this.jid != null) return; e.preventDefault(); this.jid = e.pointerId; try { st.setPointerCapture(e.pointerId) } catch { /* 合成事件 */ }
      const r = st.getBoundingClientRect(); this.jo = { x: clamp(e.clientX - r.left, 60, r.width - 60), y: Math.min(e.clientY - r.top, r.height - 56), l: r.left, t: r.top }; this.joy.style.transform = `translate(${this.jo.x}px,${this.jo.y}px)`; this.joy.classList.add('on'); this.jmove(e) })
    st.addEventListener('pointermove', e => { if (e.pointerId === this.jid) this.jmove(e) })
    const up = e => { if (e.pointerId !== this.jid) return; this.jid = null; this.jv = null; this.joy.classList.remove('on') }
    st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up)
    const on = e => { e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId) } catch { /* 合成事件 */ } this.setBite(true) }, off = e => { e.stopPropagation(); this.setBite(false) }
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('contextmenu', e => e.preventDefault())
    this.kd = e => { if (e.target.tagName === 'INPUT') return; if (KEY[e.code]) { this.keys.add(e.code); e.preventDefault() } else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) this.setBite(true) } }
    this.ku = e => { this.keys.delete(e.code); if (e.code === 'Space') this.setBite(false) }
    this.blur = () => { this.keys.clear(); this.jid = null; this.jv = null; this.joy.classList.remove('on'); this.setBite(false) }
    addEventListener('keydown', this.kd); addEventListener('keyup', this.ku); addEventListener('blur', this.blur)
  }
  destroy() { removeEventListener('keydown', this.kd); removeEventListener('keyup', this.ku); removeEventListener('blur', this.blur) }
  jmove(e) { const x = e.clientX - this.jo.l - this.jo.x, y = e.clientY - this.jo.t - this.jo.y, d = Math.hypot(x, y) || 1, k = Math.min(1, d / JOY); this.jv = d < 7 ? { x: 0, y: 0 } : { x: x / d * k, y: y / d * k }; this.joy.firstChild.style.transform = `translate(${x / d * Math.min(d, JOY)}px,${y / d * Math.min(d, JOY)}px)` }
  setBite(on) { if (this.bite === on) return; this.bite = on; cls(this.biteB, 'on', on); this.s.send({ t: 'bite', on }) }

  me(v) { return v.house.dogs.find(d => d.id === v.me.id) }
  // 自己的狗：照引擎同樣的走法先在本機動，再慢慢對齊房主的位置
  predict(sv, dt) {
    const p = this.p || (this.p = { ...sv }), m = this.m, moving = (m.x || m.y) && sv.act !== 'bite'
    if (moving) {
      p.x += m.x * RULES.dogSpeed * dt; p.y = clamp(p.y + m.y * RULES.dogSpeed * 0.6 * dt, 2, 28)
      if (p.x > 100 && p.room < 2) { p.room++; p.x -= 100 } else if (p.x < 0 && p.room > 0) { p.room--; p.x += 100 }
      p.x = clamp(p.x, p.room === 0 ? 4 : 0, p.room === 2 ? 96 : 100); if (Math.abs(m.x) > 0.1) p.dir = m.x > 0 ? 1 : -1
    } else p.dir = sv.dir
    const gx = sv.room * 100 + sv.x, px = p.room * 100 + p.x, ex = gx - px, ey = sv.y - p.y
    if (Math.abs(ex) > 26 || Math.abs(ey) > 16) { p.room = sv.room; p.x = sv.x; p.y = sv.y }
    else { const k = 1 - Math.exp(-dt * (moving ? 1.6 : 9)); let nx = px + ex * k; p.room = clamp(Math.floor(nx / 100), 0, 2); if (nx >= 300) p.room = 2; p.x = nx - p.room * 100; p.y = lerp(p.y, sv.y, k) }
    return { ...sv, room: p.room, x: p.x, y: p.y, dir: p.dir, act: sv.act === 'bite' ? 'bite' : moving ? 'walk' : sv.act === 'walk' ? 'idle' : sv.act }
  }
  drive(t) {
    let x = 0, y = 0; for (const k of this.keys) { x += KEY[k][0]; y += KEY[k][1] }
    if (!x && !y && this.jv) ({ x, y } = this.jv); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l }
    this.m = { x, y }; const s = this.sent, diff = Math.hypot(x - s.x, y - s.y)
    if (diff > 0.02 && (t - s.at > 0.05 || (!x && !y))) { this.sent = { x, y, at: t }; this.s.send({ t: 'move', x: +x.toFixed(2), y: +y.toFixed(2) }) }
  }
  layout(w, H) {
    const tall = H > w * 1.02, g = 5
    if (tall) { const ctl = clamp(H * 0.2, 118, 170), rh = Math.min((H - ctl - g * 2) / 3, w * 0.62); return ROOMS.map((_, i) => ({ x: 0, y: i * (rh + g), w, h: rh })) }
    const touch = matchMedia('(pointer: coarse)').matches, rw = (w - g * 2) / 3, rh = Math.min(touch ? H : H - 104, rw * 1.36); const y = Math.max(0, (H - (touch ? 0 : 104) - rh) / 2)
    return ROOMS.map((_, i) => ({ x: i * (rw + g), y, w: rw, h: rh }))
  }
  event(e, app) {
    const v = app.session.view, now = app.t
    if (e.e === 'level') { const o = objById[e.objId]; this.fx.push({ k: 'level', o, at: now, mine: e.id === v.me.id, lv: e.level }); if (e.id === v.me.id) { sfx('level', { level: e.level }); app.shake(4) } }
    else if (e.e === 'chew') { sfx('chew', { obj: e.objId }); this.fx.push({ k: 'chew', o: objById[e.objId], at: now }) }
    else if (e.e === 'taken') { sfx('deny'); this.flash = { m: '這個已經有主了，咬別的', at: now } }
    else if (e.e === 'rub') { sfx('rub'); const d = v.players.find(p => p.id === (e.from === v.me.id ? e.to : e.from)); if (e.from === v.me.id) this.flash = { m: `碎屑蹭給${dogById[d.dog].name}了！`, at: now, tone: 'good' }; else if (e.to === v.me.id) this.flash = { m: `${dogById[d.dog].name}把碎屑蹭到你臉上！`, at: now, tone: 'bad' } }
    else if (e.e === 'catBreak') { sfx('break', { obj: e.objId }); this.fx.push({ k: 'cat', o: objById[e.objId], at: now }) }
    else if (e.e === 'noise') this.fx.push({ k: 'noise', room: e.room, at: now })
    else if (e.e === 'camWarn') { sfx('camwarn'); app.buzz(120) } else if (e.e === 'camOn') sfx('camon')
  }
  frame(t, dt) {
    const v = this.s.view; if (!v || !v.house) return; this.born ??= t
    this.drive(t); if ((this.m.x || this.m.y) && !this.moved) { this.moved = t } cls(this.hint, 'off', (this.moved && t - this.moved > 0.8) || v.phase === 'keys'); const hs = v.house, sv = this.me(v), me = this.predict(sv, dt), left = this.s.left(), keys = v.phase === 'keys'
    const near = this.near(me, hs, v), cam = hs.cam, here = cam && cam.room === me.room
    this.time(left, { hurry: keys ? 8 : 10 })
    // 一句提示：緊急的優先
    const fl = this.flash && t - this.flash.at < 1.8 ? this.flash : null
    if (here) this.say(cam.state === 'warn' ? '主人要看了！放開手別動！' : '主人正在看！不准動！', 'bad')
    else if (cam) this.say(`主人在看${ROOMS[cam.room].name}，這裡安全`, 'good')
    else if (fl) this.say(fl.m, fl.tone || '')
    else if (keys) this.say(sv.crumbs.length ? '主人回來了！撞別的狗，把碎屑蹭掉！' : '主人回來了！離臉上有碎屑的狗遠一點！', 'bad')
    else if (sv.act === 'bite') { const o = hs.objects.find(q => q.owner === me.id && q.id === (near && near.id)); this.say(o && o.level ? `${objById[o.id].name}已經到手，再咬更值錢` : '別放手！咬滿一圈才算你的') }
    else if (near && near.st === 'other') this.say(`${near.d.name}是${near.who}咬的，咬別的`)
    else if (near && near.st === 'done') this.say(`${near.d.name}咬到最爛了，換下一樣`)
    else if (near) this.say(near.lv ? `按住「咬」，把${near.d.name}咬得更爛` : `按住「咬」，咬${near.d.name}`)
    else this.say(left < 12 ? '主人快回來了！' : sv.crumbs.length ? '臉上有碎屑！碰別的狗就能蹭過去' : '走到東西旁邊去咬')
    cls(this.alarm, 'on', !!here); cls(this.alarm, 'live', here && cam.state === 'on'); if (here) text(this.alarm, cam.state === 'warn' ? '裝乖！' : '不准動！')
    cls(this.biteB, 'ready', near && (near.st === 'free' || near.st === 'mine') && !here); cls(this.biteB, 'hide', keys)
    const pts = hs.objects.reduce((a, o) => a + (o.owner === me.id && o.level ? RULES.points[o.level - 1] : 0), 0)
    if (this._pts !== pts) { if (this._pts != null) { this.treat.parentNode.classList.remove('bump'); void this.treat.offsetWidth; this.treat.parentNode.classList.add('bump') } this._pts = pts; this.treat.textContent = pts }
    const ck = sv.crumbs.join(); if (ck !== this._ck) { this._ck = ck; this.crumbs.textContent = ''; sv.crumbs.forEach(c => this.crumbs.append(h('span', { class: 'chip ' + c }, h('i'), CRUMBS[c].name))) }

    const g = begin(this.cv); if (!g) return; const { ctx, w, h: H } = g, rs = this.layout(w, H); this.rs = rs
    const bot = rs[2].y + rs[2].h; css(this.stage, '--roomsb', Math.round(H - bot) + 'px')
    const arrow = t - this.born < 3.5 && !keys
    const others = this.smooth.step(hs.dogs.filter(d => d.id !== me.id), dt), dogs = [...others, me].map(d => { const p = v.players.find(q => q.id === d.id); return { ...d, dog: p.dog, cone: p.cone, me: d.id === me.id, anon: arrow && d.id === me.id, bark: this.app.voiceOf(d.id).b } })
    const cat = this.catS || (this.catS = new Smooth()); const [ct] = cat.step([{ ...hs.cat, id: 'cat' }], dt)
    this.fx = this.fx.filter(f => t - f.at < 1.4)
    rs.forEach((r, i) => {
      const chew = {}; for (const f of this.fx) if ((f.k === 'chew' || f.k === 'cat') && t - f.at < 0.3) chew[f.o.id] = 1 - (t - f.at) / 0.3
      const hot = near && near.d.room === i ? near : null
      paintRoom(ctx, i, r.x, r.y, r.w, r.h, { objects: hs.objects.map(o => ({ ...o, shake: chew[o.id] || 0 })), dogs: dogs.filter(d => d.room === i), cat: ct }, t, {
        names: true, under: (ob, d, p) => { if (hot && hot.id === ob.id && (hot.st === 'free' || hot.st === 'mine')) glow(ctx, p, t) },
        over: (c, W, Hh) => this.over(c, i, W, Hh, hs, v, t, near, me, cam) })
    })
    if (here) { const q = H > w * 1.02 ? rs[me.room === 1 ? 0 : 1] : null; css(this.alarm, 'top', Math.round(q ? q.y + q.h * 0.28 : rs[0].y + rs[0].h * 0.08) + 'px')
      ctx.save(); const r = rs[me.room], on = cam.state === 'on' || Math.floor(t * 9) % 2; ctx.strokeStyle = on ? '#e23b3b' : '#ffcf24'; ctx.lineWidth = 10; ctx.strokeRect(r.x + 5, r.y + 5, r.w - 10, r.h - 10); ctx.restore() }
    const r = rs[me.room], mp = pos(me.room, me.x, me.y, r.w, r.h)
    // 剛開場用大箭頭指出自己
    if (arrow) { const y = r.y + mp.py - 100 * mp.scale - 22 + Math.sin(t * 9) * 5; ctx.save(); ctx.translate(clamp(r.x + mp.px, 60, w - 60), Math.max(40, y - 14)); fatText(ctx, '這隻是你', 0, -16, 24, { fill: '#ffcf24', wobble: 0.4 }); ctx.fillStyle = '#ffcf24'; ctx.strokeStyle = '#2a2025'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-10, 7); ctx.lineTo(10, 7); ctx.lineTo(0, 21); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore() }
  }
  near(me, hs, v) {
    let best = null, bd = RULES.biteRange + 2.5
    for (const d of OBJECTS) if (d.room === me.room) { const k = Math.hypot(d.x - me.x, d.y - me.y); if (k <= bd) { bd = k; best = d } }
    if (!best) return null
    const o = hs.objects.find(q => q.id === best.id), mine = o.owner === me.id, free = o.owner == null
    return { id: o.id, d: best, lv: o.level, prog: o.prog, st: free ? 'free' : mine ? (o.level >= 3 ? 'done' : 'mine') : 'other', who: o.owner === 'cat' ? '處長' : o.owner && !mine ? dogById[v.players.find(p => p.id === o.owner).dog].name : '' }
  }
  over(ctx, i, W, H, hs, v, t, near, me, cam) {
    // 房間名稱與出口
    ctx.save(); ctx.textBaseline = 'middle'; label(ctx, ROOMS[i].name, 34, 17, 13, { bg: 'rgba(42,32,37,.72)' })
    const door = (x, txt, dir) => { const y = pos(i, 50, 24, W, H).py; ctx.font = `800 12px ${FONT}`; const tw = ctx.measureText(txt).width, bw = tw + 26, X = dir > 0 ? W - bw : 0; ctx.fillStyle = 'rgba(255,248,234,.92)'; ctx.strokeStyle = '#2a2025'; ctx.lineWidth = 2
      ctx.beginPath(); if (dir > 0) { ctx.moveTo(X, y - 11); ctx.lineTo(W - 11, y - 11); ctx.lineTo(W - 1, y); ctx.lineTo(W - 11, y + 11); ctx.lineTo(X, y + 11) } else { ctx.moveTo(bw, y - 11); ctx.lineTo(11, y - 11); ctx.lineTo(1, y); ctx.lineTo(11, y + 11); ctx.lineTo(bw, y + 11) } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#2a2025'; ctx.textAlign = 'center'; ctx.fillText(txt, X + bw / 2 + (dir > 0 ? -4 : 4), y + 0.5) }
    if (me.room === i) { if (i < 2) door(W, ROOMS[i + 1].name, 1); if (i > 0) door(0, ROOMS[i - 1].name, -1) }
    // 誰咬的（狗都在現場，看得到）
    for (const o of hs.objects) { const d = objById[o.id]; if (d.room !== i) continue; const p = pos(i, d.x, d.y, W, H), hot = near && near.id === o.id
      const y = Math.max(26, p.py - objTop(o.id, o.level) * p.scale - 14), side = hot ? (me.x > d.x ? -1 : 1) * 24 : 0
      if (hot && near.st !== 'other') ring(ctx, p.px + side, y, o, t, me)
      else if (o.level) { const own = o.owner === 'cat' ? null : v.players.find(q => q.id === o.owner); token(ctx, p.px, y, own, o.level, t, own && own.id === me.id) }
      else if (o.prog > 0) ring(ctx, p.px, y, o, t, me, 0.62)
    }
    for (const f of this.fx) { const k = t - f.at
      if (f.k === 'level' && f.o.room === i) { const p = pos(i, f.o.x, f.o.y, W, H); ctx.globalAlpha = clamp(2.6 - k * 2); if (f.mine) for (let q = 0; q < f.lv; q++) drawTreat(ctx, p.px + (q - (f.lv - 1) / 2) * 30, p.py - 70 * p.scale - k * 30, 13); ctx.globalAlpha = 1 }
      if (f.k === 'cat' && f.o.room === i && k < 1) { const p = pos(i, f.o.x, f.o.y, W, H); fatText(ctx, '匡啷！', p.px, Math.max(24, p.py - 50 * p.scale - k * 14), 20, { fill: '#fff8ea', wobble: 1 }) }
      if (f.k === 'noise' && f.room === i && k < 0.8) { ctx.globalAlpha = 1 - k / 0.8; ctx.strokeStyle = '#ffcf24'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, W - 6, H - 6); fatText(ctx, '好大聲！', W / 2, 22, 18, { fill: '#ffcf24', wobble: 0.6 }); ctx.globalAlpha = 1 } }
    if (cam && cam.room === i && me.room !== i) label(ctx, '主人在看', W / 2, 18, 14, { bg: '#e23b3b' })
    ctx.restore()
  }
}
function glow(ctx, p, t) { ctx.save(); const r = 34 * p.scale; const g = ctx.createRadialGradient(p.px, p.py - r * 0.4, 0, p.px, p.py - r * 0.4, r * (1.7 + Math.sin(t * 6) * 0.12)); g.addColorStop(0, 'rgba(255,232,120,.95)'); g.addColorStop(0.55, 'rgba(255,214,60,.5)'); g.addColorStop(1, 'rgba(255,214,60,0)'); ctx.fillStyle = g; ctx.fillRect(p.px - r * 2, p.py - r * 2.4, r * 4, r * 4); ctx.restore() }
function ring(ctx, x, y, o, t, me, k = 1) {
  const R = 19, mine = o.owner === me.id; ctx.save(); ctx.translate(x, y); ctx.scale(k, k); x = y = 0; ctx.lineCap = 'round'
  ctx.fillStyle = '#fff8ea'; ctx.strokeStyle = '#2a2025'; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill(); ctx.stroke()
  ctx.strokeStyle = '#d8cdb8'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.stroke()
  if (o.level < 3 && o.prog > 0) { ctx.strokeStyle = '#e23b3b'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + o.prog * Math.PI * 2); ctx.stroke() }
  ctx.font = `900 15px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#2a2025'; ctx.fillText(o.level >= 3 ? '滿' : `${(mine ? o.level : 0) + 1}級`, x, y + 1)
  if (mine) for (let i = 0; i < o.level; i++) { ctx.beginPath(); ctx.arc(x + (i - (o.level - 1) / 2) * 11, y + 27, 4.4, 0, 7); ctx.fillStyle = '#e23b3b'; ctx.strokeStyle = '#2a2025'; ctx.lineWidth = 2; ctx.fill(); ctx.stroke() }
  ctx.restore(); void t
}
function token(ctx, x, y, own, level, t, mine) {
  const s = 30; ctx.save(); badge(ctx, own ? own.dog : 'cat', x, y, s * 1.1, mine ? '#ffcf24' : '#fff8ea'); ctx.fillStyle = '#e23b3b'; ctx.strokeStyle = '#2a2025'
  for (let i = 0; i < level; i++) { ctx.beginPath(); ctx.arc(x + (i - (level - 1) / 2) * 9, y + s * 0.62, 3.6, 0, 7); ctx.fillStyle = '#e23b3b'; ctx.fill(); ctx.lineWidth = 1.8; ctx.stroke() }
  ctx.restore()
}
