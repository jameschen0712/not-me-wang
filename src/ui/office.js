// 主人上班偷看手機：動靜圖、通知、三台只能看一次的攝影機
import { h, canvas, begin, cls, text, clear, clamp, btn } from './dom.js'
import { Shell } from './shell.js'
import { ROOMS, dogById, RULES } from '../data.js'
import { paintRoom, recTag, room } from './scene.js'
import { drawTimeline } from './timeline.js'
import { fatText } from './type.js'
import { drawDoor } from './deps.js'
import { sfx } from './sfx.js'

export class Office extends Shell {
  constructor(app) {
    super(app, 'office'); const s = this.s = app.session; this.pulse = [-9, -9, -9]; this.n = -1
    this.push = h('div', { class: 'push' }); this.tl = canvas('tl'); this.big = canvas('cam-cv')
    this.tiles = ROOMS.map((r, i) => { const cv = canvas('cam-t'); return { cv, b: h('button', { type: 'button', class: 'camb', 'data-t': 'cam-' + i, 'aria-label': `偷看${r.name}`, onclick: () => { if (!this.v || !this.v.office.looks) return; sfx('camwarn'); s.send({ t: 'cam', room: i }) } }, cv, h('b', null, r.name)) } })
    this.shoutB = btn('', () => { const n = this.v && shoutInfo(this.v.office); if (!n || !n.left || n.cool > 0) return; app.shake(14); app.buzz(120); sfx('shout'); s.send({ t: 'shout' }) }, { cls: 'big red shout', t: 'shout', sfx: 'grab' }); this.shoutB.hidden = true
    this.cams = h('div', { class: 'cams' }, this.tiles.map(x => x.b)); this.view = h('div', { class: 'camview' }, this.big); this.note = h('p', { class: 'camnote' })
    this.stage.append(h('div', { class: 'phone' }, h('div', { class: 'ph-head' }, h('b', null, '看家'), h('span', null, '上班中，螢幕別被老闆看到')),
      this.push, h('div', { class: 'tl-w' }, this.tl), h('div', { class: 'cam-w' }, this.note, this.cams, h('div', { class: 'after' }, this.view, this.shoutB))))
  }
  event(e, app) {
    if (e.e === 'noise') { this.pulse[e.room] = app.t; sfx('notify'); app.buzz(30) } else if (e.e === 'camOn') sfx('camon')
    else if (e.e === 'shoutHeard') { const v = this.v; sfx('shoutHeard'); app.shake(8); this.caught = { m: `${dogById[v.players.find(p => p.id === e.id).dog].name}的嘴巴沒停！`, at: app.t } }
    else if (e.e === 'shout') { this.quiet = app.t }
    else if (e.e === 'phase' && e.phase === 'keys') sfx('keys')
  }
  frame(t) {
    const v = this.v = this.s.view, o = v && v.office; if (!o) return; const left = this.s.left(), now = v.total - left, keys = v.phase === 'keys'
    if (keys) return this.home(t, v)
    this.time(left, { hurry: 10 })
    const P = id => v.players.find(p => p.id === id)
    const sig = o.feed.length + ':' + o.feed.reduce((a, f) => a + (f.heard ? f.heard.length : 0), 0); if (sig !== this.n) { this.n = sig
      // 清單只留動靜、喊話、偷看；叫聲只畫在時間軸上
      const L = o.feed.flatMap(f => f.kind === 'noise' ? [[f.at, 'noise', `${ROOMS[f.room].name}有動靜！`]] : f.kind === 'shout' ? [[f.at, 'me', '你大喊：不准咬！'], ...(f.heard || []).map(id => [f.at, 'bad', `${dogById[P(id).dog].name}的嘴巴沒停！`])] : f.kind === 'cam' ? [[f.at, 'me', `你偷看了${ROOMS[f.room].name}`]] : [])
      const last = L.slice(-3).reverse(); clear(this.push, last.length ? last.map((f, i) => h('div', { class: 'nt ' + f[1] + (i ? '' : ' new') }, h('span', null, `${Math.round(f[0])} 秒`), h('b', null, f[2]))) : h('div', { class: 'nt quiet' }, h('b', null, '目前很安靜，有點可疑'))) }
    const g = begin(this.tl); if (g) drawTimeline(g.ctx, g.w, g.h, { feed: o.feed, total: RULES.time.mischief, now, players: v.players, photo: o.photo, t })
    const cam = o.cam, live = o.live, showing = cam || o.photo
    cls(this.view, 'on', !!showing); cls(this.cams, 'off', !!showing); cls(this.el, 'looked', !!o.photo && !live)
    const S = shoutInfo(o); this.shoutB.hidden = !S; if (S) { const cool = S.cool > 0; this.shoutB.disabled = !S.left || cool; text(this.shoutB.querySelector('.lb'), !S.left ? '喉嚨喊啞了' : cool ? `再等 ${Math.ceil(S.cool)} 秒` : '大喊：不准咬！'); this.shoutB.dataset.n = S.left ? `剩 ${S.left} 次` : '' }
    const got = this.caught && t - this.caught.at < 2.6 ? this.caught : null
    if (this.quiet && !S0(o) && t - this.quiet > 0.5) { if (!got) sfx('shoutSafe'); this.quiet = 0 }
    const hint = o.feed.filter(f => f.kind === 'noise' && now - f.at < 5).pop()
    if (got) this.say(got.m, 'bad')
    else if (S0(o)) this.say('聽聽看，誰的嘴巴沒停……')
    else if (cam && cam.state === 'warn') this.say(`正在打開${ROOMS[cam.room].name}的鏡頭……`)
    else if (live) this.say('快看！誰沒在動、誰在咬？', 'bad')
    else if (o.photo) this.say(left < 12 ? '準備下班，回家抓兇手' : S && S.left && !(S.cool > 0) ? (hint ? `${ROOMS[hint.room].name}有動靜，要喊嗎？` : '有動靜就大喊，嚇他們一跳') : '照片存好了，繼續聽動靜')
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
    this.time(this.s.left(), { quiet: true }); if (this.s.left() < 2.8 && !this.opened) { this.opened = 1; sfx('door'); setTimeout(() => sfx('ownerSigh'), 700) }
    this.say(this.s.left() < 2.8 ? '我回來了！' : '到家了！裡面好像有腳步聲……')
    const g = begin(this.kc); if (g) door(g.ctx, g.w, g.h, t, clamp((v.total - this.s.left() - 5.2) / 2.4), t - (this.tt ?? -9))
  }
}
function clearStage(st, el) { st.textContent = ''; st.append(el) }
const S0 = o => (o.shouts || []).some(s => s.left > 0)
// 喊話剩幾次、冷卻幾秒（引擎沒給就不顯示這顆鈕）
export function shoutInfo(o) { return o && o.shoutsLeft != null ? { left: o.shoutsLeft, cool: o.shoutWait || 0, now: (o.shouts || []).find(s => s.left > 0) } : null }
export function paintShot(ctx, w, H, sh, v, t, live) {
  const P = id => v.players.find(p => p.id === id)
  paintRoom(ctx, sh.room, 0, 0, w, H, { objects: sh.objects, dogs: sh.dogs.map(d => ({ ...d, room: sh.room, dir: d.dir || 1, dog: P(d.id).dog, cone: P(d.id).cone, pose: d.act === 'sit' ? 'innocent' : null, bark: 0 })), cat: sh.cat }, live ? t : 1, { names: true })
}
// 門口：鑰匙聲中門慢慢打開
export function door(ctx, w, H, t, open, since = 9) {
  ctx.fillStyle = '#e9f0e4'; ctx.fillRect(0, 0, w, H); ctx.fillStyle = '#83c3a8'; ctx.fillRect(0, H * 0.5, w, H * 0.5); ctx.fillStyle = '#2f7d63'; ctx.fillRect(0, H * 0.5, w, 5); const fy = H * 0.93
  ctx.fillStyle = '#5b3f2a'; ctx.fillRect(0, fy, w, H - fy); const S = Math.min(H * 0.88, w * 1.5), j = since < 0.3 ? Math.sin(since * 60) * 3 : 0
  drawDoor(ctx, w / 2 + j, fy - S / 2 + S * 0.012, S, { t, open })
  if (!open && Math.sin(t * 1.7) > 0.3) fatText(ctx, Math.sin(t * 0.6) > 0 ? '咚咚咚！' : '沙沙沙……', w / 2, H * 0.8, Math.min(32, w * 0.08), { wobble: 1 })
}
