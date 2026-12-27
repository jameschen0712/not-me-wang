// 主人上班偷看手機：動靜圖、通知、三台只能看一次的攝影機
import { h, canvas, begin, cls, text, clear, clamp, btn } from './dom.js'
import { Shell } from './shell.js'
import { ROOMS, dogById, RULES } from '../data.js'
import { paintRoom, recTag, room } from './scene.js'
import { drawTimeline } from './timeline.js'
import { fatText, label, FONT } from './type.js'
import { sfx } from './sfx.js'

export class Office extends Shell {
  constructor(app) {
    super(app, 'office'); const s = this.s = app.session; this.pulse = [-9, -9, -9]; this.n = -1
    this.push = h('div', { class: 'push' }); this.tl = canvas('tl'); this.big = canvas('cam-cv')
    this.tiles = ROOMS.map((r, i) => { const cv = canvas('cam-t'); return { cv, b: h('button', { type: 'button', class: 'camb', 'data-t': 'cam-' + i, 'aria-label': `偷看${r.name}`, onclick: () => { if (!this.v || !this.v.office.looks) return; sfx('camwarn'); s.send({ t: 'cam', room: i }) } }, cv, h('b', null, r.name)) } })
    this.cams = h('div', { class: 'cams' }, this.tiles.map(x => x.b)); this.view = h('div', { class: 'camview' }, this.big); this.note = h('p', { class: 'camnote' })
    this.stage.append(h('div', { class: 'phone' }, h('div', { class: 'ph-head' }, h('b', null, '看家'), h('span', null, '上班中，螢幕別被老闆看到')),
      this.push, h('div', { class: 'tl-w' }, this.tl), h('div', { class: 'cam-w' }, this.note, this.cams, this.view)))
  }
  event(e, app) {
    if (e.e === 'noise') { this.pulse[e.room] = app.t; sfx('notify'); app.buzz(30) } else if (e.e === 'camOn') sfx('camon')
    else if (e.e === 'phase' && e.phase === 'keys') sfx('keys')
  }
  frame(t) {
    const v = this.v = this.s.view, o = v && v.office; if (!o) return; const left = this.s.left(), now = v.total - left, keys = v.phase === 'keys'
    if (keys) return this.home(t, v)
    this.time(left, { hurry: 10 })
    const P = id => v.players.find(p => p.id === id)
    if (o.feed.length !== this.n) { this.n = o.feed.length
      const last = o.feed.slice(-3).reverse(); clear(this.push, last.length ? last.map((f, i) => h('div', { class: 'nt ' + f.kind + (i ? '' : ' new') }, h('span', null, `${Math.round(f.at)} 秒`), h('b', null, f.kind === 'noise' ? `${ROOMS[f.room].name}有動靜！` : `${dogById[P(f.id).dog].name}叫了一聲`))) : h('div', { class: 'nt quiet' }, h('b', null, '目前很安靜，有點可疑'))) }
    const g = begin(this.tl); if (g) drawTimeline(g.ctx, g.w, g.h, { feed: o.feed, total: RULES.time.mischief, now, players: v.players, photo: o.photo, t })
    const cam = o.cam, live = o.live, showing = cam || o.photo
    cls(this.view, 'on', !!showing); cls(this.cams, 'off', !!showing)
    const hint = o.feed.filter(f => f.kind === 'noise' && now - f.at < 5).pop()
    if (cam && cam.state === 'warn') this.say(`正在打開${ROOMS[cam.room].name}的鏡頭……`)
    else if (live) this.say('快看！誰沒在動、誰在咬？', 'bad')
    else if (o.photo) this.say(left < 12 ? '準備下班，回家抓兇手' : '照片存好了，繼續聽動靜')
    else if (o.looks) this.say(hint ? `${ROOMS[hint.room].name}剛剛有聲音，要看嗎？` : left < 20 ? '再不看就來不及了！' : '只能偷看一間，挑好時機再點')
    text(this.note, showing ? (live ? '直播中' : cam ? '連線中' : `${Math.round(o.photo.at)} 秒拍到的照片`) : '偷看機會剩 1 次')
    if (!showing) this.tiles.forEach((x, i) => { const g = begin(x.cv); if (!g) return; const { ctx, w, h: H } = g; room(ctx, i, 0, 0, w, H, 0, 0.3); const k = t - this.pulse[i]
      ctx.fillStyle = 'rgba(32,40,48,.3)'; ctx.fillRect(0, 0, w, H)
      if (k < 1.6) { for (let q = 0; q < 3; q++) { const a = clamp(k * 1.4 - q * 0.25); if (a <= 0 || a >= 1) continue; ctx.strokeStyle = `rgba(255,207,36,${1 - a})`; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(w / 2, H * 0.45, a * w * 0.5, 0, 7); ctx.stroke() } fatText(ctx, '有動靜', w / 2, H * 0.42, Math.min(22, w * 0.2), { fill: '#ffcf24', wobble: 0.7 }) }
      cls(x.b, 'hot', k < 1.6) })
    else { const g = begin(this.big); if (!g) return; const { ctx, w, h: H } = g
      if (cam && cam.state === 'warn') { ctx.fillStyle = '#20282e'; ctx.fillRect(0, 0, w, H); for (let i = 0; i < 260; i++) { ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.4})`; ctx.fillRect(Math.random() * w, Math.random() * H, 14, 2) } fatText(ctx, '連線中', w / 2, H / 2, 34, { wobble: 0.5 }) }
      else { const sh = live || o.photo; paintShot(ctx, w, H, sh, v, t, live); recTag(ctx, w, H, t, live ? `直播 ${ROOMS[sh.room].name}` : `照片 ${ROOMS[sh.room].name}`, !!live) } }
  }
  home(t, v) {
    if (!this.kc) { this.kc = canvas('keys-cv'); clearStage(this.stage, h('div', { class: 'keysw' }, this.kc, btn('轉鑰匙', () => { this.turn = (this.turn || 0) + 1; this.tt = this.app.t; sfx('keys') }, { cls: 'big yellow', t: 'turnkey' }))) }
    this.time(this.s.left(), { quiet: true }); this.say('到家了！裡面好像有腳步聲……')
    const g = begin(this.kc); if (g) drawDoor(g.ctx, g.w, g.h, t, t - (this.tt ?? -9), v)
  }
}
function clearStage(st, el) { st.textContent = ''; st.append(el) }
export function paintShot(ctx, w, H, sh, v, t, live) {
  const P = id => v.players.find(p => p.id === id)
  paintRoom(ctx, sh.room, 0, 0, w, H, { objects: sh.objects, dogs: sh.dogs.map(d => ({ ...d, room: sh.room, dir: d.dir || 1, dog: P(d.id).dog, cone: P(d.id).cone, bark: 0 })), cat: sh.cat }, live ? t : 1, { names: true })
}
// 門口：鑰匙孔、門縫裡的影子跑來跑去
export function drawDoor(ctx, w, H, t, since) {
  ctx.fillStyle = '#e9f0e4'; ctx.fillRect(0, 0, w, H); ctx.fillStyle = '#83c3a8'; ctx.fillRect(0, H * 0.5, w, H * 0.5); ctx.fillStyle = '#2f7d63'; ctx.fillRect(0, H * 0.5, w, 5)
  const dw = Math.min(w * 0.72, H * 0.62), x = (w - dw) / 2, y = H * 0.06, dh = H * 0.86, j = since < 0.3 ? Math.sin(since * 60) * 3 : 0
  ctx.save(); ctx.translate(j, 0); ctx.lineJoin = 'round'; ctx.strokeStyle = '#2a2025'; ctx.lineWidth = 6; ctx.fillStyle = '#b4392f'; ctx.fillRect(x, y, dw, dh); ctx.strokeRect(x, y, dw, dh)
  ctx.lineWidth = 4; ctx.fillStyle = '#c94a3e'; for (const [a, b] of [[0.08, 0.06], [0.54, 0.06], [0.08, 0.56], [0.54, 0.56]]) { ctx.fillRect(x + dw * a, y + dh * b, dw * 0.38, dh * 0.34); ctx.strokeRect(x + dw * a, y + dh * b, dw * 0.38, dh * 0.34) }
  // 倒著貼的春聯和門牌
  const ds = dw * 0.17, dy = y + dh * 0.25; ctx.save(); ctx.translate(x + dw / 2, dy); ctx.rotate(Math.PI / 4); ctx.fillStyle = '#ff5a48'; ctx.fillRect(-ds, -ds, ds * 2, ds * 2); ctx.strokeRect(-ds, -ds, ds * 2, ds * 2); ctx.restore()
  ctx.fillStyle = '#2a2025'; ctx.font = `900 ${ds * 1.5}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('春', x + dw / 2, dy + ds * 0.06)
  label(ctx, '汪公館', x + dw / 2, y + dh * 0.5, dw * 0.075, { bg: '#1f5fae', line: '#fff', r: 3 })
  const kx = x + dw * 0.87, ky = y + dh * 0.485; ctx.fillStyle = '#e9b45c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(kx, ky, dw * 0.055, 0, 7); ctx.fill(); ctx.stroke()
  ctx.save(); ctx.translate(kx, ky); ctx.rotate((since < 0.4 ? Math.sin(since * 16) * 0.8 : 0) + Math.sin(t * 7) * 0.05); ctx.fillStyle = '#dfe5e8'; ctx.beginPath(); ctx.ellipse(0, dw * 0.12, dw * 0.055, dw * 0.075, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillRect(-dw * 0.015, 0, dw * 0.03, dw * 0.06); ctx.restore(); ctx.restore()
  // 門縫下的影子
  const by = y + dh; ctx.fillStyle = '#ffe9a8'; ctx.fillRect(x + 6, by - 12, dw - 12, 12); ctx.fillStyle = '#2a2025'
  for (let i = 0; i < 4; i++) { const q = (Math.sin(t * (2.1 + i * 0.7) + i * 2) + 1) / 2; for (const d of [0, 14]) ctx.fillRect(x + 12 + q * (dw - 50) + d, by - 12, 8, 12) }
  ctx.fillStyle = '#5b3f2a'; ctx.fillRect(0, by, w, H - by); if (Math.sin(t * 1.7) > 0.3) fatText(ctx, Math.sin(t * 0.6) > 0 ? '咚咚咚！' : '沙沙沙……', w / 2, by - 44, Math.min(30, w * 0.08), { wobble: 1 })
}
