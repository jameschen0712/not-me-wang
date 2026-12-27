// 真相大公開：一件一件播。先唸判決、停頓、播影片、蓋章，最後公布誰出賣了誰。
import { h, btn, canvas, begin, Layer, clamp, back, easeOut, lerp, cls, text } from './dom.js'
import { Shell } from './shell.js'
import { objById, dogById, ROOMS, RULES } from '../data.js'
import { drawDogFace, drawCatFace, drawDogArm } from './deps.js'
import { heightWall } from './wall.js'
import { fatText, stamp, label } from './type.js'
import { objectIn, badge, reach, drawTreat, tie } from './bits.js'
import { paintRoom, recTag } from './scene.js'
import { sfx } from './sfx.js'
import { openPostcard } from './postcard.js'

export class Truth extends Shell {
  constructor(app) {
    super(app, 'truth'); this.s = app.session; this.cv = canvas('full'); this.wall = new Layer((c, w, H) => heightWall(c, w, H, { num: true, floor: 0.93 })); this.did = {}; this.shown = new Set()
    this.skip = btn('看完了', () => { this.s.send({ t: 'ready' }); this.rdy = true }, { cls: 'white small', t: 'ready', guard: true }); this.stage.append(this.cv, h('div', { class: 'truth-f' }, this.card = btn('存下名場面', () => openPostcard(app), { cls: 'yellow small', t: 'postcard', icon: 'camera' }), this.skip))
  }
  once(k, f) { if (!this.did[k]) { this.did[k] = 1; f() } }
  // 每件演多久由規則決定；沒讀到常數時用總長反推
  plan(v) { const n = v.truth.items.length, per = (v.mode === 'full' ? RULES.truthItemFull : RULES.truthItemQuick) ?? (n ? (v.total - 7) / n : 0); return { n, per } }
  frame(t, dt) {
    const v = this.s.view, T = v && v.truth; if (!T) return; const g = begin(this.cv); if (!g) return; const { ctx, w, h: H } = g
    this.time(null); const e = v.total - this.s.left(), { n, per } = this.plan(v), i = Math.floor(e / (per || 1)); this.wall.paint(ctx, w, H, t)
    const mine = v.players.find(p => p.id === v.me.id); const lb = this.skip.querySelector('.lb'); text(lb, mine.ready || this.rdy ? '等其他人看完' : i < n ? '跳過' : '看完了'); this.skip.disabled = !!(mine.ready || this.rdy)
    this.card.hidden = i < n && n > 0
    if (n && i < n) this.item(ctx, w, H, v, T, T.items[i], i, n, e - i * per, per, t)
    else this.betray(ctx, w, H, v, T, e - n * per, t); void dt
  }
  who(v, id) { return id === 'cat' ? { n: '處長', dog: 'cat', p: null } : (p => ({ n: dogById[p.dog].name, dog: p.dog, p }))(v.players.find(q => q.id === id)) }
  face(ctx, v, id, x, y, s, o) { const q = this.who(v, id); if (id === 'cat') drawCatFace(ctx, x, y, s, { t: o.t }); else drawDogFace(ctx, q.dog, x, y, s, { mood: 'innocent', bark: 0, tail: 0, tailAmp: 0.22, look: { x: 0, y: 0 }, cone: o.cone ?? q.p.cone, ...o }) }

  item(ctx, w, H, v, T, it, i, n, e, per, t) {
    const o = objById[it.objId], A = this.who(v, it.accused), C = this.who(v, it.culprit), clip = it.clip, cat = it.culprit === 'cat', ask = per * (clip ? (cat ? 0.22 : 0.29) : cat ? 0.36 : 0.46), play = clip ? per * (cat ? 0.36 : 0.42) : 0, end = ask + play, tall = H > w
    this.say(e < end ? `第 ${i + 1} 件，共 ${n} 件` : it.hit ? (it.culprit === 'cat' ? '主人說對了，真的是貓' : `主人說對了！${C.n}的點心沒了`) : it.accused === 'cat' && it.culprit !== 'cat' ? `${C.n}偷偷鬆了一口氣` : `真兇是${C.n}`, e < end ? '' : it.hit ? 'good' : 'bad')
    const big = Math.min(54, w * 0.115)
    if (e < ask) {
      this.once('q' + i, () => sfx('drumroll', { dur: ask })); const k = back(e * 3), k2 = clamp((e - Math.min(0.8, ask * 0.4)) * 5), S = Math.min(w * (tall ? 0.86 : 0.4), H * (tall ? 0.36 : 0.66))
      const ox = tall ? w / 2 : w * 0.28, oy = tall ? H * 0.185 : H * 0.42, ny = tall ? H * 0.385 : oy + S * 0.52; objectIn(ctx, it.objId, it.level, ox, oy, S * 0.8 * k, { t, fit: (tall ? H * 0.27 : S * 0.8) * k }); fatText(ctx, o.name, ox, ny, Math.min(big * 1.35, H * 0.09), { wobble: 0.6 })
      if (k2) { this.once('a' + i, () => sfx('grab')); ctx.globalAlpha = k2; const fx = tall ? w / 2 : w * 0.7, fy = tall ? H * 0.755 : H * 0.5, s = Math.min(w * (tall ? 0.7 : 0.36), H * (tall ? 0.39 : 0.6)) * (0.94 + 0.06 * back(k2)); fatText(ctx, `主人說是${A.n}……`, fx, tall ? H * 0.5 : fy - s * 0.62, big * 0.72, { fill: '#ffcf24', wobble: 0.3, maxW: w * (tall ? 0.92 : 0.5) }); this.face(ctx, v, it.accused, fx + Math.sin(t * 46) * 1.6, fy, s, { t, mood: 'shock', tail: Math.sin(t * 14) * 0.7 }); ctx.globalAlpha = 1 }
      return
    }
    // 影片框（電視）
    const fw = tall ? Math.min(w * 0.94, H * 0.44 * 1.65) : Math.min(w * 0.64, H * 0.84 * 1.65), fh = fw * 0.6, fx = tall ? (w - fw) / 2 : w * 0.03, fy = tall ? H * 0.04 : (H - fh) * 0.4
    if (clip) {
      this.once('c' + i, () => sfx('tape')); const F = clip.frames, q = clamp((e - ask) / play), up = clip.upAt ?? Math.max(0, F.length - 5), fi = Math.min(F.length - 1, q * F.length * 1.04), a = F[Math.floor(fi)] || F[F.length - 1], b = F[Math.min(F.length - 1, Math.floor(fi) + 1)] || a, k = fi % 1, past = fi >= up
      if (past) this.once('u' + i, () => { sfx('break', { obj: it.objId }); this.app.shake(10) }); else if (Math.floor(fi / 4) !== this._ch) { this._ch = Math.floor(fi / 4); if (a && a.dogs.some(d => d.act === 'bite')) sfx('chew', { obj: it.objId }) }
      const mix = (x, y) => ({ ...x, x: lerp(x.x, y ? y.x : x.x, k), y: lerp(x.y, y ? y.y : x.y, k) })
      const dogs = a ? a.dogs.map(d => ({ ...mix(d, b.dogs.find(z => z.id === d.id)), dog: this.who(v, d.id).dog, cone: this.who(v, d.id).p.cone, me: false })) : [], puss = a && a.cat ? mix(a.cat, b.cat) : null
      const lv = id => id === it.objId ? it.level - (past ? 0 : 1) : 0
      ctx.fillStyle = '#2a2025'; ctx.fillRect(fx - 8, fy - 8, fw + 16, fh + 16); ctx.save(); ctx.translate(fx, fy); ctx.beginPath(); ctx.rect(0, 0, fw, fh); ctx.clip(); const z = past ? 1.12 : 1 + q * 0.06; ctx.translate(fw / 2, fh * 0.6); ctx.scale(z, z); ctx.translate(-fw / 2, -fh * 0.6)
      paintRoom(ctx, clip.room, 0, 0, fw, fh, { objects: (T.objects || T.items.map(x => ({ id: x.objId }))).filter(x => objById[x.id].room === clip.room).map(x => ({ id: x.id, level: lv(x.id), shake: x.id === it.objId && past && e < end ? 1 : 0 })), dogs, cat: puss }, t, { names: true }); ctx.restore(); ctx.save(); ctx.translate(fx, fy); recTag(ctx, fw, fh, t, `真相 ${ROOMS[clip.room].name}`, e < end); ctx.restore()
    }
    const k = e - end; if (e < end) { const s = tall ? Math.min(w * 0.66, H * 0.36) : Math.min(H * 0.5, w - fx - fw - 30), x = tall ? w / 2 : fx + fw + (w - fx - fw) / 2, y = tall ? fy + fh + (H - fy - fh) * 0.46 : H * 0.48; if (s > 70) { this.face(ctx, v, it.accused, x, y, s, { t, mood: 'shock', tail: Math.sin(t * 14) * 0.6, look: { x: tall ? 0 : -1, y: tall ? -1 : 0 } }); label(ctx, `主人說是${A.n}`, x, y + s * 0.56, Math.min(20, w * 0.045)) } return }
    this.once('s' + i, () => { sfx('stamp'); sfx(it.hit ? (it.culprit === 'cat' ? 'meow' : 'caught') : it.accused === 'cat' ? 'safe' : 'wronged'); this.app.shake(18); this.app.buzz(120) }); if (it.hit && it.culprit !== 'cat' && k > 0.7) this.once('p' + i, () => sfx('cone'))
    const reg = clip ? (tall ? { x: 0, y: fy + fh + 8, w, h: H - fy - fh - 8 } : { x: fx + fw, y: 0, w: w - fx - fw, h: H }) : { x: 0, y: 0, w, h: H }, wrong = !it.hit && it.accused !== it.culprit
    const cx = reg.x + reg.w / 2, two = wrong, s = clip ? Math.min(reg.w * (two ? 0.65 : 0.95), reg.h * (tall ? 0.66 : 0.72)) : Math.min(reg.w * (two ? 0.62 : 0.8), reg.h * (tall ? 0.5 : 0.58)), y = reg.y + reg.h * (clip ? (tall ? 0.45 : 0.47) : 0.56)
    if (two) { const vert = reg.w < reg.h * 0.8 && !tall, x1 = vert ? cx : cx - reg.w * 0.245, x2 = vert ? cx : cx + reg.w * 0.255, y1 = vert ? reg.y + reg.h * 0.3 : y, y2 = vert ? reg.y + reg.h * 0.72 : y, S = vert ? Math.min(reg.w * 0.8, reg.h * 0.38) : s
      this.face(ctx, v, it.accused, x1, y1, S, { t, mood: 'sad', tail: Math.sin(t * 3) * 0.2 }); this.face(ctx, v, it.culprit, x2, y2, S * (0.9 + 0.1 * back(k * 3)), { t, mood: 'smug', tail: Math.sin(t * 9) * 0.8 })
      label(ctx, `${A.n}沒做`, x1, y1 + S * 0.58, Math.min(26, reg.w * 0.06, 14 + reg.h * 0.02)); label(ctx, `是${C.n}做的`, x2, y2 + S * 0.58, Math.min(26, reg.w * 0.06, 14 + reg.h * 0.02), { bg: '#e23b3b' }) }
    else { const hitDog = it.culprit !== 'cat', cone = hitDog && k > 0.7; this.face(ctx, v, it.culprit, cx, y, s * (cone && k < 1 ? 1 + Math.sin((k - 0.7) * 10) * 0.08 : 1), { t, mood: 'sad', cone: cone || undefined, tail: cone ? 0 : Math.sin(t * 8) * 0.4, tailAmp: cone ? 0 : 0.22 })
      if (cone && k < 1.15) fatText(ctx, '啵！', cx + s * 0.5, y - s * 0.4, s * 0.2, { fill: '#fff8ea', wobble: 1 })
      label(ctx, hitDog ? `就是${C.n}` : '真的是處長', cx, y + s * 0.6, Math.min(28, reg.w * 0.07), { bg: '#e23b3b' })
      if (hitDog) { const own = v.players.find(p => p.id === v.ownerId), bx = clamp(cx + s * 0.72, 40, reg.x + reg.w - 34), by = reg.y + (!clip && tall ? reg.h * 0.31 : Math.max(34, reg.h * 0.13)), bs = Math.min(58, reg.h * 0.2); badge(ctx, own.dog, bx, by, bs, '#bfe0ff'); tie(ctx, bx, by + bs * 0.42, bs * 0.36); const m = RULES.points[it.level - 1]
        for (let q = 0; q < m; q++) { const a = clamp((k - 0.9 - q * 0.16) * 1.9); if (a > 0 && a < 1) drawTreat(ctx, lerp(cx, bx, a), lerp(y + s * 0.2, by, a) - Math.sin(a * Math.PI) * 50, 15, a * 6); if (a >= 1) this.once(`t${i}${q}`, () => sfx('treat')) } } }
    const sk = easeOut((k - 0.75) * 4)   // 印章蓋完縮到右上角，留出「誰在咬」
    const ss = Math.min(reg.w * 0.17, 84, reg.h * 0.2); stamp(ctx, it.hit ? (it.culprit === 'cat' ? '真的是貓' : '抓到！') : '冤枉！', clip ? lerp(fx + fw / 2, fx + fw * 0.79, sk) : w / 2, clip ? lerp(fy + fh * 0.5, fy + fh * 0.15, sk) : H * 0.14, clip ? Math.min(fw * 0.17, 100) * lerp(1, 0.5, sk) : ss * 1.1, it.hit ? (it.culprit === 'cat' ? '#2f7d63' : '#e23b3b') : '#2f74d0', easeOut(k * 6))
  }
  betray(ctx, w, H, v, T, e, t) {
    const B = T.betrayals; this.once('b', () => sfx('drum')); this.say(B.length ? '最後公布：誰出賣了誰' : '這局沒有狗出賣同伴'); const fs = Math.min(46, w * 0.105); fatText(ctx, B.length ? '誰出賣了誰' : '全員守口如瓶', w / 2, H * 0.09 + 10, fs, { fill: '#ffcf24', drop: '#e23b3b', wobble: 0.8, maxW: w * 0.92 })
    if (!B.length) { const ds = v.players.filter(p => p.id !== v.ownerId), cw = Math.min(w / ds.length, 260), x0 = (w - cw * ds.length) / 2; ds.forEach((p, i) => this.face(ctx, v, p.id, x0 + cw * (i + 0.5), H * 0.48, Math.min(cw * 0.96, H * 0.5), { t: t + i, mood: 'smug', tail: Math.sin(t * 6 + i) * 0.6 })); return }
    const n = Math.min(B.length, 6), cols = w > H * 1.2 && n > 2 ? 2 : 1, rows = Math.ceil(n / cols), top = H * 0.17 + 10, rh = Math.min((H - top - 84) / rows, rows === 1 ? 300 : 210), y0 = top + Math.max(0, (H - top - 84 - rh * rows) * 0.42), cw = Math.min(w / cols, 640), x0 = (w - cw * cols) / 2
    if (n === 1) { // 只有一筆：放大，斜著指過去
      const b = B[0], k = e - 0.35, tall = H > w; if (k < 0) return; this.once('br0', () => { sfx('reveal'); this.app.shake(12) }); const f = this.who(v, b.from), g = this.who(v, b.to), s = tall ? Math.min(w * 0.62, H * 0.36) : Math.min(H * 0.62, w * 0.36), A = { cx: w * (tall ? 0.31 : 0.28), cy: H * (tall ? 0.63 : 0.53), f: s }, C = { cx: w * (tall ? 0.69 : 0.72), cy: H * (tall ? 0.35 : 0.53), f: s }, m = reach(A, C)
      this.face(ctx, v, b.to, C.cx, C.cy, s, { t, mood: 'shock', tail: Math.sin(t * 10) * 0.6, look: { x: -1, y: tall ? 0.6 : 0 } }); this.face(ctx, v, b.from, A.cx, A.cy, s, { t, mood: 'smug', hide: 'right', tail: Math.sin(t * 6) * 0.5, look: { x: 1, y: tall ? -0.6 : 0 } }); drawDogArm(ctx, f.dog, m.x0, m.y0, m.x1, m.y1, s, back(k * 3)); label(ctx, `${f.n}出賣${g.n}（${objById[b.objId].name}）`, w / 2, tall ? H * 0.835 : H * 0.88, Math.min(28, w * 0.055)); return }
    B.slice(0, n).forEach((b, i) => { const k = e - 0.35 - i * 0.55; if (k < 0) return; this.once('br' + i, () => { sfx('reveal'); this.app.shake(8) }); const r = Math.floor(i / cols), c = i % cols, y = y0 + rh * (r + 0.42), s = Math.min(rh * 0.82, cw * 0.4), x = x0 + cw * c, xa = x + cw * 0.22, xb = x + cw * 0.78, f = this.who(v, b.from), g = this.who(v, b.to), q = back(k * 3)
      this.face(ctx, v, b.to, xb, y, s, { t, mood: 'shock', tail: Math.sin(t * 10) * 0.6, look: { x: -1, y: 0 } }); this.face(ctx, v, b.from, xa, y, s, { t, mood: 'smug', hide: 'right', tail: Math.sin(t * 6) * 0.5, look: { x: 1, y: 0 } }); const m = reach({ cx: xa, cy: y, f: s }, { cx: xb, cy: y, f: s }); drawDogArm(ctx, f.dog, m.x0, m.y0, m.x1, m.y1, s, q); label(ctx, `${f.n}出賣${g.n}（${objById[b.objId].name}）`, x + cw / 2, y + s * 0.56, Math.min(17, w * 0.042)) })
  }
}
void cls
