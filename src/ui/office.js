// 主人拆家時的畫面：站在自己家外面，看三扇拉上窗簾的窗戶。哪間吵，哪扇就震
import { h, canvas, begin, cls, text, clamp, btn, press } from './dom.js'
import { Shell } from './shell.js'
import { ROOMS, dogById } from '../data.js'
import { paintRoom } from './scene.js'
import { badge } from './bits.js'
import { fatText, label } from './type.js'
import { drawDoorScene, drawCatMess, drawWindow } from './deps.js'
import { sfx } from './sfx.js'

export class Office extends Shell {
  constructor(app) {
    super(app, 'office'); const s = this.s = app.session; this.kick = [-9, -9, -9]; this.noise = [0, 0, 0]; this.open = [0, 0, 0]; this.seen = []; this.bang = -9
    this.wins = ROOMS.map((r, i) => { const cv = canvas('win-cv'), b = h('button', { type: 'button', class: 'win', 'data-t': 'cam-' + i, 'aria-label': `偷看${r.name}` }, cv); press(b, () => this.peek(i)); return { cv, b } })
    this.shoutB = btn('', () => { const n = this.v && shoutInfo(this.v.office); if (!n || !n.left || n.cool > 0) return; app.shake(14); app.buzz(120); sfx('shout'); s.send({ t: 'shout' }) }, { cls: 'big red shout', t: 'shout', sfx: 'grab' }); this.shoutB.hidden = true
    this.mouths = h('div', { class: 'mouths' })
    this.stage.append(h('div', { class: 'yard' }, h('div', { class: 'wins' }, this.wins.map(x => x.b)), this.mouths, h('div', { class: 'obar' }, this.shoutB)))
  }
  peek(i) { const o = this.v && this.v.office; if (!o || this.v.phase !== 'mischief' || o.cam) return; if (!o.looks) { sfx('deny'); this.note = { m: '偷看用完了，用喊的！', at: this.app.t }; return } sfx('camwarn'); this.snapAt = this.app.t; this.s.send({ t: 'cam', room: i }) }
  event(e, app) {
    if (e.e === 'noise') { this.kick[e.room] = app.t; sfx('notify'); app.buzz(30) } else if (e.e === 'camOn') sfx('camon')
    else if (e.e === 'shoutHeard') { const p = this.s.view.players.find(q => q.id === e.id); if (!p) return; sfx('shoutHeard'); app.shake(8); this.caught = { m: `${dogById[p.dog].name}的嘴巴沒停！`, at: app.t }; if (!this.seen.includes(e.id)) { this.seen.push(e.id); const cv = canvas('mouth-cv'); cv._d = p.dog; this.mouths.append(h('span', null, cv, '嘴巴沒停')) } }
    else if (e.e === 'shout') this.quiet = app.t
    else if (e.e === 'phase' && e.phase === 'keys') sfx('keys')
  }
  frame(t, dt) {
    const v = this.v = this.s.view, o = v && v.office; if (!o) return; const left = this.s.left()
    if (v.phase === 'keys') return this.home(t, v)
    this.time(left, { hurry: 10 }); const cam = o.cam, raw = o.live, froze = !!(raw && (cam && cam.state === 'warn' || t - (this.snapAt ?? -9) < 1.2)), live = raw && (froze ? raw.snap || raw : raw), S = shoutInfo(o), rooms = o.rooms || []
    if (live) this.last = live
    this.shoutB.hidden = !S; if (S) { const cool = S.cool > 0; this.shoutB.disabled = !S.left || cool; text(this.shoutB.querySelector('.lb'), !S.left ? '喉嚨喊啞了' : cool ? `再等 ${Math.ceil(S.cool)} 秒` : '大喊：不准咬！'); this.shoutB.dataset.n = S.left ? `剩 ${S.left} 次` : '' }
    const got = this.caught && t - this.caught.at < 2.4 ? this.caught : null, nt = this.note && t - this.note.at < 1.8 ? this.note : null
    if (this.quiet && !(o.shouts || []).some(s => s.left > 0) && t - this.quiet > 0.5) { if (!got) sfx('shoutSafe'); this.quiet = 0 }
    // 每扇窗的吵鬧程度：平滑追上，剛有聲音時一定看得出來
    ROOMS.forEach((_, i) => { const k = t - this.kick[i], hot = rooms[i] ? rooms[i].hot : 0, goal = Math.max(hot, k < 1.4 ? 0.5 : 0); this.noise[i] += (goal - this.noise[i]) * Math.min(1, dt * (goal > this.noise[i] ? 12 : 2.4)); const to = cam && cam.room === i ? 1 : 0; this.open[i] = clamp(this.open[i] + (to ? 1 : -1) * dt * (to ? 6 : 4)) })
    const loud = this.noise.indexOf(Math.max(...this.noise)), any = this.noise[loud] > 0.25
    if (got) this.say(got.m, 'bad'); else if (nt) this.say(nt.m)
    else if ((o.shouts || []).some(s => s.left > 0)) this.say('聽聽看，誰的嘴巴沒停……')
    else if (live) { const n = froze ? live.dogs.filter(d => d.act === 'bite').length : -1; this.say(n < 0 ? '牠們急忙坐好……' : n ? '拍到了！嘴巴正在咬！' : live.dogs.length ? '沒拍到在咬，動作真快' : '這間沒有狗', n > 0 ? 'bad' : '') } else if (cam) this.say('偷偷拉開窗簾……')
    else if (left < 6) this.say('準備開門，抓兇手！')
    else this.say(o.looks ? (any ? `${ROOMS[loud].name}好吵！點窗戶偷看` : `點窗戶偷看，還有 ${o.looks} 次`) : any ? `${ROOMS[loud].name}好吵！` : '照片拍好了，再聽聽動靜')
    this.wins.forEach((x, i) => { const on = !!(live && live.room === i); cls(x.b, 'live', on); cls(x.b, 'spent', !o.looks && !on)
      const g = begin(x.cv); if (!g) return; const sh = this.last && this.last.room === i ? this.last : null, op = this.open[i]
      const glass = drawWindow(g.ctx, 0, 0, g.w, g.h, { t, room: i, noise: cam && cam.room === i ? 0 : this.noise[i], open: op, looksLeft: i === 0 ? o.looks : undefined, behind: (c, X, Y, W, H) => { c.save(); c.translate(X, Y); if (sh) paintShot(c, W, H, sh, v, t, !froze, froze); else { c.fillStyle = '#2a2025'; c.fillRect(0, 0, W, H) } c.restore() } })
      if (on && glass) { const f = clamp(glass.w * 0.055, 14, 26); label(g.ctx, froze ? '點下那瞬間' : '直播中', glass.x + glass.w - f * (froze ? 3.2 : 2.2), glass.y + f * 1.15, f, froze ? { bg: '#ffcf24', fg: '#2a2025', line: '#2a2025' } : { bg: '#e23b3b' }) }
    })
    for (const cv of this.mouths.querySelectorAll('canvas')) { const g = begin(cv); if (g) badge(g.ctx, cv._d, g.w / 2, g.h / 2, g.w * 0.94, '#ff9d8f') }
  }
  home(t, v) {
    const left = this.s.left(); if (!this.kc) { this.kc = canvas('keys-cv'); this.stage.replaceChildren(h('div', { class: 'keysw' }, this.kc, btn('敲門嚇牠們', () => { this.bang = this.app.t; sfx('knock'); this.app.buzz(40); this.s.send({ t: 'knock' }) }, { cls: 'big yellow', t: 'turnkey', sfx: 'grab' }))) }
    this.time(left, { quiet: true }); if (left < 1.3 && !this.opened) { this.opened = 1; sfx('door'); setTimeout(() => sfx('ownerSigh'), 700) }
    this.say(left < 1.2 ? '我回來了！' : '到家了！裡面好像有腳步聲……')
    const g = begin(this.kc); if (g) door(g.ctx, g.w, g.h, t, clamp((1.2 - left) / 1.2), t - this.bang)
  }
}
// 喊話剩幾次、冷卻幾秒（引擎沒給就不顯示這顆鈕）
export function shoutInfo(o) { return o && o.shoutsLeft != null ? { left: o.shoutsLeft, cool: o.shoutWait || 0 } : null }
// ring：圈出正在咬的嘴（定格照用）
export function paintShot(ctx, w, H, sh, v, t, live, ring) {
  const P = id => v.players.find(p => p.id === id)
  const dogs = sh.dogs.map(d => ({ ...d, room: sh.room, dir: d.dir || 1, dog: P(d.id).dog, cone: P(d.id).cone, pose: d.act === 'sit' ? 'innocent' : null, bark: 0 }))
  paintRoom(ctx, sh.room, 0, 0, w, H, { objects: sh.objects, dogs, cat: sh.cat }, live ? t : 1, { names: true, over: ring ? c => { for (const d of dogs) if (d.act === 'bite' && d._p) { const q = d._p, R = 27 * q.scale * (1 + Math.sin(t * 9) * 0.06), x = q.px + d.dir * 62 * q.scale, y = q.py - 22 * q.scale; for (const [col, lw] of [['#2a2025', 9], ['#ff3b30', 5]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.ellipse(x, y, R * 1.15, R, -0.2, 0, 7); c.stroke() } } } : null })
}
// 門口：敲門、最後門打開（open 0..1；since＝離上次敲門幾秒）
export function door(ctx, w, H, t, open, since = 9) {
  drawDoorScene(ctx, w, H, { t, open, knock: clamp(1 - since / 0.7), behind: (c, x, y, W, h2) => drawCatMess(c, x, y, W, h2, { t }) })
  if (since < 0.7) { ctx.globalAlpha = clamp(2.4 - since * 3.4); fatText(ctx, '咚咚！', w / 2, H * 0.2, Math.min(80, w * 0.2) * (1 + since * 0.3), { wobble: 1, fill: '#ffcf24', drop: '#e23b3b' }); ctx.globalAlpha = 1 }
}
