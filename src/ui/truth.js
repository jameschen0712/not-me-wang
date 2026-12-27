// 真相大公開。每一件：嘴上說的（當時真的有狗指了誰才演）→ 實際上（監視影片）→ 蓋章；最後一頁講這局最精彩的故事。
// 沒問過的（items[i].asked === false）直接從「實際上」開始，3 秒內演完。最後一件會先停一下：關燈、鼓聲、鏡頭推近，才揭曉。
// 時間都由引擎給：items[i].at／dur、storyAt。
import { h, btn, canvas, begin, Layer, clamp, back, easeOut, lerp, text } from './dom.js'
import { Shell } from './shell.js'
import { objById, dogById, ROOMS, RULES } from '../data.js'
import { drawDogFace, drawCatFace, drawDogArm } from './deps.js'
import { heightWall } from './wall.js'
import { fatText, stamp, label, rr, FONT } from './type.js'
import { objectIn, badge, reach, drawTreat, tie, head } from './bits.js'
import { paintRoom, recTag } from './scene.js'
import { sfx } from './sfx.js'

const RED = '#e23b3b', INK = '#2a2025', YEL = '#ffcf24', PAPER = '#fff8ea'

export class Truth extends Shell {
  constructor(app) {
    super(app, 'truth'); this.s = app.session; this.cv = canvas('full'); this.wall = new Layer((c, w, H) => heightWall(c, w, H, { num: true, floor: 0.93 })); this.did = {}; this.fake = {}
    this.skip = btn('跳過', () => { this.s.send({ t: 'ready' }); this.rdy = true }, { cls: 'white small', t: 'ready', guard: true })
    this.stage.append(this.cv, h('div', { class: 'truth-f' }, this.skip))
  }
  once(k, f) { if (!this.did[k]) { this.did[k] = 1; f() } }
  who(v, id) { return id === 'cat' ? { n: '處長', dog: 'cat', p: null } : (p => ({ n: dogById[p.dog].name, dog: p.dog, p }))(v.players.find(q => q.id === id)) }
  face(ctx, v, id, x, y, s, o) { const q = this.who(v, id); if (id === 'cat') drawCatFace(ctx, x, y, s, { t: o.t }); else drawDogFace(ctx, q.dog, x, y, s, { mood: 'innocent', bark: 0, tail: 0, tailAmp: 0.22, look: { x: 0, y: 0 }, ...o, cone: o.cone ?? q.p.cone }) }
  // a 伸長手指著 b
  accuse(ctx, v, a, b, A, B, t, k, o = {}) {
    const m = reach(A, B, o.off || 0), lx = clamp((B.cx - A.cx) / A.f, -1, 1), ly = clamp((B.cy - A.cy) / A.f, -1, 1)
    if (o.target !== false) this.face(ctx, v, b, B.cx, B.cy, B.f, { t, mood: o.bmood || 'shock', tail: Math.sin(t * 10) * 0.6, look: { x: -lx, y: -ly } })
    if (a === 'cat') return this.face(ctx, v, a, A.cx, A.cy, A.f, { t })
    this.face(ctx, v, a, A.cx, A.cy, A.f, { t, mood: o.mood || 'smug', hide: m.side, bark: o.bark || 0, tail: Math.sin(t * 6) * 0.5, look: { x: lx, y: ly } })
    drawDogArm(ctx, this.who(v, a).dog, m.x0, m.y0, m.x1, m.y1, A.f, clamp(back(k), 0.02, 1.2))
  }

  frame(t, dt) {
    const v = this.s.view, T = v && v.truth; if (!T) return; const g = begin(this.cv); if (!g) return; const { ctx, w, h: H } = g, flat = w > H && H < 430, U = flat ? H - 58 : H   // 橫放手機：最下面留給按鈕
    this.time(null); const e = v.total - this.s.left(), n = T.items.length, end = T.storyAt ?? n * 5; this.wall.paint(ctx, w, H, t); void dt
    const mine = v.players.find(p => p.id === v.me.id), done = !!(mine.ready || this.rdy); text(this.skip.querySelector('.lb'), done ? '等其他人看完' : e < end ? '跳過' : '看完了'); this.skip.disabled = done
    if (!n) { this.say('這局什麼都沒壞，主人好感動', 'good'); drawCatFace(ctx, w / 2, U * 0.5, Math.min(w, U) * 0.6, { t }); return }
    let i = T.items.findIndex((it, k) => e < (it.at ?? k * 5) + (it.dur ?? 5)); if (i < 0) i = e < end || !T.story ? n - 1 : n
    if (i < n) { const it = T.items[i]; this.item(ctx, w, U, v, T, it, i, n, Math.min(e - (it.at ?? i * 5), (it.dur ?? 5) - 0.02), it.dur ?? 5, t) } else this.story(ctx, w, flat ? U + 40 : H, v, T.story, e - end, t)
  }

  // 只玩審問沒有監視影片：照真相補拍一段（真兇走過去、咬、得手）
  clip(it) {
    if (it.clip) return it.clip; if (this.fake[it.objId]) return this.fake[it.objId]
    const o = objById[it.objId], s = o.x < 50 ? 1 : -1, cat = it.culprit === 'cat', frames = []
    for (let f = 0; f < 30; f++) { const w = clamp(f / 9), x = o.x + s * lerp(44, cat ? 11 : 15, w), act = f < 9 ? 'walk' : cat ? 'swipe' : f < 24 ? 'bite' : 'idle', me = { x, y: Math.min(28, o.y + 2), dir: -s, act }; frames.push(cat ? { dogs: [], cat: me } : { dogs: [{ id: it.culprit, ...me }], cat: null }) }
    return this.fake[it.objId] = { room: o.room, fps: 10, upAt: 22, frames }
  }

  item(ctx, w, H, v, T, it, i, n, e, dur, t) {
    const o = objById[it.objId], C = this.who(v, it.culprit), A = this.who(v, it.accused), tall = H > w, cat = it.culprit === 'cat', easy = cat && it.hit, big = Math.min(tall ? w * 0.13 : H * 0.12, 62)
    if (easy) return this.quick(ctx, w, H, v, it, i, n, e, t, big)
    const quickie = it.asked === false, D = quickie ? Math.min(dur, 3) : dur, pts = it.points || {}
    // 誰說了什麼：狗做的就是牠自己指了誰；貓做的就挑一隻指錯、主人又信了的。沒人指就不演這拍
    const said = quickie ? null : cat ? Object.keys(pts).find(id => pts[id] === it.accused && pts[id] !== 'cat') || null : pts[it.culprit] ? it.culprit : null
    const say = said ? Math.min(1.15, D * 0.21) : 0, last = i === n - 1 && n > 1, hush = last ? Math.min(1, D * 0.2) : 0, play = D * (quickie ? 0.36 : 0.33) + hush * 0.25, end = say + hush + play, tag = (s, bg) => { const f = Math.min(big * 0.62, 34); ctx.save(); ctx.translate(tall ? w / 2 : w * (bg === YEL ? 0.16 : 0.325), Math.max(f, H * (tall ? 0.055 : 0.075))); ctx.rotate(-0.03); label(ctx, s, 0, 0, f, { bg, fg: bg === YEL ? INK : '#fffef8', line: INK, r: 4 }); ctx.restore() }
    this.say(e < end ? `第 ${i + 1} 件：${o.name}` : it.hit ? `主人說對了！這件的點心歸主人` : it.accused === 'cat' ? `${C.n}溜掉了，主人以為是貓` : `主人冤枉了${A.n}！`, e < end ? '' : it.hit ? 'good' : 'bad')

    // ── 一、嘴上說的 ──
    if (e < say) {
      this.once('q' + i, () => { sfx('grab') }); const to = pts[said], k = e * 5, f = tall ? Math.min(w * 0.58, H * 0.34) : Math.min(H * 0.62, w * 0.3)
      const ox = tall ? w / 2 : w * 0.16, oy = tall ? H * 0.215 : H * 0.45; objectIn(ctx, it.objId, it.level, ox, oy, (tall ? w * 0.5 : w * 0.24) * back(e * 5), { t, fit: tall ? H * 0.2 : H * 0.4 }); label(ctx, o.name, ox, oy + (tall ? H * 0.128 : H * 0.28), Math.min(26, big * 0.55))
      const P = { cx: tall ? w * 0.29 : w * 0.45, cy: tall ? H * 0.72 : H * 0.58, f }, Q = { cx: tall ? w * 0.74 : w * 0.81, cy: tall ? H * 0.68 : H * 0.55, f: f * 0.86 }
      this.accuse(ctx, v, said, to, P, Q, t, k, { mood: 'angry', bark: Math.abs(Math.sin(t * 13)) * 0.6, bmood: 'shock' })
      this.bubble(ctx, `是${this.who(v, to).n}咬的！`, tall ? w * 0.5 : w * 0.6, tall ? H * 0.455 : H * 0.17, Math.min(big * 0.8, 42), P.cx, back(e * 6), w)
      return tag('嘴上說的', YEL)
    }

    // ── 二、實際上：監視影片 ──
    const clip = this.clip(it), fw = tall ? Math.min(w * 0.95, H * 0.42 * 1.6) : Math.min(w * 0.6, H * 0.8 * 1.6), fh = fw / 1.62, fx = tall ? (w - fw) / 2 : w * 0.025, fy = tall ? H * 0.105 : Math.max(H * 0.115, (H - fh) * 0.5)
    const wait = e < say + hush, hk = hush ? clamp((e - say) / hush) : 1, F = clip.frames, q = clamp((e - say - hush) / play), up = clip.upAt ?? Math.max(0, F.length - 5), fi = Math.min(F.length - 1, q * F.length * 1.04), a = F[Math.floor(fi)] || F[F.length - 1], b = F[Math.min(F.length - 1, Math.floor(fi) + 1)] || a, fk = fi % 1, past = fi >= up
    if (wait) this.once('d' + i, () => sfx('drum')); else this.once('c' + i, () => sfx('tape')); if (wait); else if (past) this.once('u' + i, () => { sfx('break', { obj: it.objId }); this.app.shake(12) }); else if (Math.floor(fi / 4) !== this._ch) { this._ch = Math.floor(fi / 4); if (a && a.dogs.some(d => d.act === 'bite')) sfx('chew', { obj: it.objId }) }
    const mix = (x, y) => ({ ...x, x: lerp(x.x, y ? y.x : x.x, fk), y: lerp(x.y, y ? y.y : x.y, fk) }), dogs = a ? a.dogs.map(d => ({ ...mix(d, b.dogs.find(z => z.id === d.id)), dog: this.who(v, d.id).dog, cone: this.who(v, d.id).p.cone, me: false })).filter(() => !wait) : [], puss = !wait && a && a.cat ? mix(a.cat, b.cat) : null
    const star = cat ? puss : dogs.find(d => d.id === it.culprit), sx = star ? clamp(star.x / 100, 0.3, 0.7) : wait ? clamp(o.x / 100, 0.3, 0.7) : 0.5, z = wait ? 1 + hk * hk * 0.5 : past ? (last ? 1.5 : 1.34) : 1 + easeOut(q * 1.4) * (last ? 0.34 : 0.22)   // 鏡頭慢慢推向真兇
    ctx.fillStyle = INK; ctx.fillRect(fx - 7, fy - 7, fw + 14, fh + 14); ctx.save(); ctx.translate(fx, fy); ctx.beginPath(); ctx.rect(0, 0, fw, fh); ctx.clip(); ctx.save(); ctx.translate(fw * sx, fh * 0.72); ctx.scale(z, z); ctx.translate(-fw * sx, -fh * 0.72)
    paintRoom(ctx, clip.room, 0, 0, fw, fh, { objects: (T.objects || T.items.map(x => ({ id: x.objId }))).filter(x => objById[x.id].room === clip.room).map(x => ({ id: x.id, level: x.id === it.objId ? it.level - (past ? 0 : 1) : 0, shake: x.id === it.objId && past && e < end ? 1 : 0 })), dogs, cat: puss }, t, { names: true }); ctx.restore()
    if (wait) { const g9 = ctx.createRadialGradient(fw * sx, fh * 0.7, fh * 0.12, fw * sx, fh * 0.7, fw * 0.6); g9.addColorStop(0, 'rgba(24,16,28,.12)'); g9.addColorStop(1, `rgba(24,16,28,${0.55 + hk * 0.35})`); ctx.fillStyle = g9; ctx.fillRect(0, 0, fw, fh); fatText(ctx, '真兇是……', fw / 2, fh * 0.3, Math.min(fw * 0.13, 74) * (1 + hk * 0.12), { fill: YEL, stroke: INK, drop: RED, wobble: 0.5 }) }
    else if (last && e - say - hush < 0.18) { ctx.fillStyle = `rgba(255,253,240,${1 - (e - say - hush) / 0.18})`; ctx.fillRect(0, 0, fw, fh) }
    recTag(ctx, fw, fh, t, `真相 ${ROOMS[clip.room].name}`, e < end); ctx.restore()

    const reg = tall ? { x: 0, y: fy + fh + 10, w, h: H - fy - fh - 10 } : { x: fx + fw + 7, y: 0, w: w - fx - fw - 7, h: H }, rc = reg.x + reg.w / 2
    if (e < end) { const s = Math.min(reg.w * (tall ? 0.72 : 0.86), reg.h * 0.66), y = reg.y + reg.h * 0.46; this.face(ctx, v, it.accused, rc, y, s, { t, mood: 'shock', tail: Math.sin(t * 14) * 0.6, look: { x: tall ? 0 : -1, y: tall ? -1 : 0 } }); label(ctx, `主人判給${A.n}`, rc, y + s * 0.6, clamp(reg.w * 0.06, 16, 24)); return tag(wait ? '最後一件' : '實際上……', wait ? INK : RED) }

    // ── 三、蓋章 ──
    const k = e - end, wrong = !it.hit, dogWrong = wrong && it.accused !== 'cat', times = dogWrong ? T.items.slice(0, i + 1).filter(x => !x.hit && x.accused === it.accused).length : 0
    this.once('s' + i, () => { sfx('stamp'); sfx(it.hit ? 'caught' : dogWrong ? 'wronged' : 'safe'); this.app.shake(16 + times * 6); this.app.buzz(120) }); if (it.hit && k > 0.6) this.once('p' + i, () => sfx('cone'))
    const bel = it.believed || [], trick = bel.filter(id => (it.tricked || []).includes(id)), won = id => trick.includes(id), chips = trick.length ? Math.min(92, reg.h * 0.29) : bel.length ? Math.min(46, reg.h * 0.15) : 0, use = reg.h - Math.max(chips * (trick.length ? 1.32 : 1), tall ? 64 : 0), y = reg.y + use * 0.44, fs = clamp(reg.w * 0.058, 15, 26), spot = {}
    if (wrong) {
      const vert = !tall && reg.w < reg.h * 0.95, rh = reg.h - (trick.length ? chips * 1.15 : 0), s = vert ? Math.min(reg.w * 0.8, rh * 0.36) : Math.min(reg.w * 0.55, use * 0.76), p1 = vert ? [rc, reg.y + rh * 0.27] : [rc - reg.w * 0.245, y], p2 = vert ? [rc, reg.y + rh * 0.71] : [rc + reg.w * 0.25, y], kk = back(k * 4)
      this.face(ctx, v, it.accused, ...p1, s, { t, mood: dogWrong ? 'sad' : 'innocent', tail: 0 }); this.face(ctx, v, it.culprit, ...p2, s * (0.85 + 0.15 * kk), { t, mood: won(it.culprit) ? 'evil' : 'smug', tail: Math.sin(t * 11) * 0.8 }); spot[it.accused] = p1; spot[it.culprit] = p2
      label(ctx, `${A.n}沒做`, p1[0], p1[1] + s * 0.57, fs); label(ctx, `是${C.n}`, p2[0], p2[1] + s * 0.57, fs, { bg: RED })
    } else {
      const s = Math.min(reg.w * 0.86, (reg.h - chips) * 0.74), cone = k > 0.6; spot[it.culprit] = [rc, y]
      this.face(ctx, v, it.culprit, rc, y, s * (cone && k < 0.9 ? 1 + Math.sin((k - 0.6) * 10) * 0.08 : 1), { t, mood: 'sad', cone: cone || undefined, tail: 0 }); if (cone && k < 1.1) fatText(ctx, '啵！', rc - s * 0.42, y - s * 0.42, s * 0.2, { fill: PAPER, wobble: 1 }); label(ctx, `就是${C.n}`, rc, y + s * 0.585, fs, { bg: RED })
      const own = v.players.find(p => p.id === v.ownerId), bs = Math.min(60, reg.h * 0.2), bx = reg.x + reg.w - bs * 0.75, by = reg.y + bs * 0.7; badge(ctx, own.dog, bx, by, bs, '#bfe0ff'); tie(ctx, bx, by + bs * 0.42, bs * 0.36)
      for (let q2 = 0; q2 < RULES.points[it.level - 1]; q2++) { const a2 = clamp((k - 0.8 - q2 * 0.14) * 2); if (a2 > 0 && a2 < 1) drawTreat(ctx, lerp(rc, bx, a2), lerp(y + s * 0.2, by, a2) - Math.sin(a2 * Math.PI) * 50, 15, a2 * 6); if (a2 >= 1) this.once(`t${i}${q2}`, () => sfx('treat')) }
    }
    // 主人信了誰：指的跟判決一樣的狗 +1
    if (bel.length) {
      const lie = trick.length > 0, bx0 = tall ? 8 : reg.x + 6, bw = tall ? w - 118 : reg.w - 12, cs = lie ? clamp(chips * 0.58, 30, 54) : clamp(chips * 0.82, 26, 42), by0 = reg.y + reg.h - (lie ? cs * 0.62 : chips * 0.5) - 6, cap = lie ? 0 : cs * 2.3, cw = Math.min((bw - cap) / bel.length, cs * (lie ? 2.5 : 2.3))
      const txt9 = (s9, x9, f9, c9, m9) => { ctx.fillStyle = c9; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = `900 ${f9}px ${FONT}`; ctx.fillText(s9, x9, 1, m9) }
      if (k > 0.45) {
        ctx.save(); ctx.translate(bx0, by0); ctx.fillStyle = INK; rr(ctx, 0, -cs / 2 - 1, cap + cw * bel.length, cs + 5, cs * 0.3); ctx.fill(); if (!lie) txt9('主人信了', cs * 0.22, cs * 0.45, PAPER, cap - cs * 0.3); ctx.restore()
        if (lie) { this.once('lie' + i, () => { sfx('reveal'); this.app.shake(10) }); const z = back((k - 0.45) * 4), f9 = Math.min(cs * 0.72, bw / 5.4); ctx.save(); ctx.translate(bx0 + f9 * 2.7, by0 - cs * 0.5 - f9); ctx.rotate(-0.045 + Math.sin(t * 9) * 0.012); ctx.scale(z, z); fatText(ctx, '騙到主人！', 0, 0, f9, { fill: YEL, stroke: INK, drop: RED, wobble: 0.5 }); ctx.restore() }
      }
      bel.forEach((id, j) => { const a2 = clamp((k - 0.6 - j * 0.16) * 4), y2 = won(id); if (a2 <= 0) return; this.once(`b${i}${id}`, () => sfx('treat')); ctx.save(); ctx.translate(bx0 + cap + cw * j, by0 - Math.sin(a2 * Math.PI) * 18 - (y2 ? Math.abs(Math.sin(t * 7 + j)) * 3 : 0)); ctx.scale(back(a2), back(a2)); ctx.fillStyle = y2 ? RED : YEL; rr(ctx, 2, -cs / 2 + 1.5, cw - 5, cs - 1, cs * 0.24); ctx.fill(); head(ctx, this.who(v, id).dog, cs * 0.56, 0, cs * 1.08, y2 ? 'evil' : 'proud'); txt9(`+${y2 ? RULES.believed?.lie ?? 2 : RULES.believed?.true ?? 1}`, cs * 1.1, cs * (y2 ? (cw < cs * 2.1 ? 0.6 : 0.74) : 0.56), y2 ? '#fffef8' : INK, cw - cs * 1.16); ctx.restore() })
    }
    // 章：第二次以後被冤枉，越蓋越大
    const txt = it.hit ? '抓到！' : dogWrong ? (times > 2 ? '還是冤枉！' : times > 1 ? '又冤枉！' : '冤枉！') : '溜掉了！', S0 = fw * 0.17 * (1 + (times > 1 ? 0.22 * Math.min(times, 3) : 0)), sk = easeOut((k - (times > 1 ? 1.1 : 0.8)) * 4) * (times > 1 ? 0.62 : 1), sz = times > 1 ? 0.7 : 0.52
    stamp(ctx, txt, lerp(fx + fw / 2, fx + fw * 0.79, sk), lerp(fy + fh * 0.5, fy + fh * 0.17, sk), Math.min(S0, fw * 0.86 / (txt.length + 0.7)) * lerp(1, sz, sk / (times > 1 ? 0.62 : 1)), it.hit ? RED : dogWrong ? '#2f74d0' : '#c77a12', easeOut(k * 6))
  }
  // 真的是貓、主人也說是貓：兩拍帶過
  quick(ctx, w, H, v, it, i, n, e, t, big) {
    const o = objById[it.objId], tall = H > w, s = tall ? Math.min(w * 0.8, H * 0.46) : Math.min(H * 0.8, w * 0.4); this.say(e < 0.7 ? `第 ${i + 1} 件：${o.name}` : '主人說對了，真的是貓', e < 0.7 ? '' : 'good'); this.once('q' + i, () => sfx('grab'))
    const ox = tall ? w / 2 : w * 0.27, oy = tall ? H * 0.18 : H * 0.47; objectIn(ctx, it.objId, it.level, ox, oy, (tall ? w * 0.6 : w * 0.34) * back(e * 5), { t, fit: tall ? H * 0.235 : H * 0.5 }); label(ctx, o.name, ox, oy + (tall ? H * 0.137 : H * 0.34), Math.min(28, big * 0.6))
    this.face(ctx, v, 'cat', tall ? w / 2 : w * 0.7, tall ? H * 0.68 : H * 0.54, s * (0.9 + 0.1 * back(e * 4)), { t })
    if (e > 0.7) { this.once('s' + i, () => { sfx('stamp'); sfx('meow'); this.app.shake(8) }); stamp(ctx, '真的是貓', tall ? w * 0.5 : w * 0.7, tall ? H * 0.455 : H * 0.17, Math.min(big * 1.05, 64), '#2f7d63', easeOut((e - 0.7) * 6), -0.08) }
    const bel = it.believed || []; if (bel.length && e > 1) { this.once('b' + i, () => sfx('treat')); label(ctx, `主人信了${bel.map(id => this.who(v, id).n).join('、')} +${RULES.believed?.true ?? 1}`, tall ? w / 2 : w * 0.27, tall ? H * 0.375 : H * 0.92, clamp(w * 0.04, 14, 22), { bg: '#7a5a00' }) }
  }
  bubble(ctx, s, x, y, f, px, k, w) {
    ctx.save(); ctx.font = `900 ${f}px "PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei",sans-serif`; let bw = ctx.measureText(s).width + f * 1.2; if (bw > w * 0.94) { f *= w * 0.94 / bw; bw = w * 0.94; ctx.font = ctx.font.replace(/[\d.]+px/, f + 'px') } const bh = f * 1.8, X = clamp(x, bw / 2 + 8, w - bw / 2 - 8)
    ctx.translate(X, y); ctx.scale(k, k); ctx.lineJoin = 'round'; const tx = clamp(px - X, -bw * 0.36, bw * 0.36); ctx.beginPath(); ctx.moveTo(tx - f * 0.35, bh / 2 - 3); ctx.lineTo(tx - f * 0.1, bh / 2 + f * 0.75); ctx.lineTo(tx + f * 0.45, bh / 2 - 3); ctx.closePath(); ctx.fillStyle = '#fffef8'; ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke(); rr(ctx, -bw / 2, -bh / 2, bw, bh, f * 0.4); ctx.stroke(); ctx.fill(); ctx.beginPath(); ctx.moveTo(tx - f * 0.35, bh / 2 - 3); ctx.lineTo(tx - f * 0.1, bh / 2 + f * 0.75); ctx.lineTo(tx + f * 0.45, bh / 2 - 3); ctx.fill()
    ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, 0, f * 0.05); ctx.restore()
  }

  // ── 故事頁 ──
  story(ctx, w, H, v, S, e, t) {
    const N = id => this.who(v, id).n, k = e * 3, tall = H > w, cx = w / 2; this.once('story', () => { sfx('drum'); sfx('reveal'); this.app.shake(14) }); this.say('這局的大事', 'bad')
    const [one, two, bg, ray] = { gang: () => [S.by.length > 2 ? `${S.by.length} 隻狗聯手` : `${S.by.map(N).join('和')}聯手`, `陷害${N(S.victim)}`, '#e4553f', '#ef6f55'], liar: () => [`明明是${N(S.liar)}咬的`, `主人卻信了牠，怪${N(S.victim)}`, '#2f5f9e', '#3d73b8'], betray: () => [`${N(S.from)}出賣了${N(S.to)}`, '主人當場相信', '#5b4fa0', '#6f62b8'], mutual: () => [`${N(S.a)}和${N(S.b)}`, '互相指來指去', '#e08a2c', '#f0a245'], perfect: () => [`${N(S.dog)}咬了 ${S.n} 件`, '一件都沒被抓', '#2f7d63', '#3b9477'] }[S.k]()
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, H); ctx.fillStyle = ray; const R = Math.hypot(w, H), oy = H * (tall ? 0.56 : 0.6); for (let i = 0; i < 14; i++) { const g = i / 14 * 6.283 + t * 0.12; ctx.beginPath(); ctx.moveTo(cx, oy); ctx.lineTo(cx + Math.cos(g) * R, oy + Math.sin(g) * R); ctx.lineTo(cx + Math.cos(g + 0.22) * R, oy + Math.sin(g + 0.22) * R); ctx.fill() }
    ctx.save(); ctx.beginPath(); ctx.ellipse(cx, H * 1.02, w * 0.75, H * 0.2, 0, 0, 7); ctx.fillStyle = 'rgba(42,32,37,.22)'; ctx.fill(); ctx.restore()
    const f1 = Math.min(w * 0.125, H * (tall ? 0.085 : 0.13), 88), ty = Math.max(f1 * 0.8, H * (tall ? 0.1 : 0.11)); fatText(ctx, one, cx, ty, f1 * back(k), { fill: YEL, stroke: INK, drop: RED, wobble: 0.6, maxW: w * 0.94 }); if (e > 0.35) fatText(ctx, two, cx, ty + f1 * 1.25, f1 * 0.82 * back((e - 0.35) * 4), { fill: '#fffef8', stroke: INK, wobble: 0.5, maxW: w * 0.94 })
    const arm = (e - 0.55) * 2.6
    if (S.k === 'perfect') { // 骨頭山上的贏家
      const s = Math.min(w * (tall ? 0.86 : 0.42), H * 0.56), y = H * (tall ? 0.62 : 0.66); this.face(ctx, v, S.dog, cx, y - Math.abs(Math.sin(t * 5)) * s * 0.03, s, { t, mood: 'proud', crown: clamp((e - 0.4) * 2.6), cone: false, hide: 'both', tail: Math.sin(t * 14) * 0.9 }); for (let i = 0; i < 13; i++) drawTreat(ctx, cx + (i - 6) * s * 0.105, y + s * (0.49 - (i % 3) * 0.045), s * 0.075, (i * 1.7) % 3); return
    }
    const obj = objById[S.objId]; if (S.k === 'gang') {
      const by = S.by.slice(0, 5), n = by.length, s = tall ? Math.min(w * 0.5, H * 0.29) : Math.min(H * 0.5, w * 0.24), V = { cx, cy: H * (tall ? 0.56 : 0.64), f: s * (tall ? 1.02 : 1.06) }
      this.face(ctx, v, S.victim, V.cx, V.cy, V.f, { t, mood: e > 1 ? 'sad' : 'shock', tail: 0 })
      by.forEach((id, i) => { const side = i % 2 ? 1 : -1, row = i >> 1, P = tall ? { cx: cx + side * w * 0.31, cy: H * (0.4 + row * 0.42) + (row > 1 ? -H * 0.21 : 0), f: s * 0.8 } : { cx: cx + side * w * (0.24 + row * 0.15), cy: H * (0.6 + row * 0.08), f: s * 0.86 }; if (n === 2 && tall) P.cy = H * (i ? 0.8 : 0.38); this.accuse(ctx, v, id, S.victim, P, V, t + i, arm - i * 0.25, { target: false, mood: 'smug' }) })
    } else {
      const [a, b, m1, m2] = S.k === 'liar' ? [S.liar, S.victim, 'smug', 'sad'] : S.k === 'betray' ? [S.from, S.to, 'proud', 'shock'] : [S.a, S.b, 'angry', 'angry'], s = tall ? Math.min(w * 0.66, H * 0.36) : Math.min(H * 0.62, w * 0.34)
      const A = { cx: w * (tall ? 0.32 : 0.27), cy: H * (tall ? 0.75 : 0.63), f: s }, B = { cx: w * (tall ? 0.68 : 0.73), cy: H * (tall ? 0.43 : 0.6), f: s }
      if (S.k === 'mutual') { this.accuse(ctx, v, b, a, B, A, t, arm - 0.4, { target: false, mood: m2, bark: Math.abs(Math.sin(t * 9)) * 0.5 }); this.accuse(ctx, v, a, b, A, B, t, arm, { target: false, mood: m1, bark: Math.abs(Math.sin(t * 9 + 1.5)) * 0.5 }) }
      else { this.accuse(ctx, v, a, b, A, B, t, arm, { mood: m1, bmood: m2 }); if (S.k === 'liar' && e > 1.1) { this.once('lie', () => { sfx('stamp'); this.app.shake(14) }); stamp(ctx, '真兇', A.cx - s * 0.2, A.cy - s * 0.36, s * 0.2, '#d62f2f', easeOut((e - 1.1) * 6), -0.16) } }
      objectIn(ctx, S.objId, 3, tall ? w * 0.79 : cx, tall ? H * 0.77 : H * 0.86, Math.min(w * 0.3, H * 0.2), { t }); label(ctx, `為了${obj.name}`, tall ? w * 0.79 : cx, tall ? H * 0.85 : H * 0.965, clamp(w * 0.04, 13, 20), { bg: INK }); return
    }
    label(ctx, `為了${obj.name}`, cx, H * (tall ? 0.735 : 0.94), clamp(w * 0.042, 14, 20), { bg: INK })
  }
}
