// 每局開頭：清楚告訴你這局是主人還是狗；以及「只玩審問」時主人的等待畫面
import { h, btn, press, canvas, begin, Layer, clamp, back, text } from './dom.js'
import { Shell } from './shell.js'
import { drawDogFace, drawOwnerFeet } from './deps.js'
import { heightWall } from './wall.js'
import { sfx } from './sfx.js'
import { fatText, label } from './type.js'
import { door } from './office.js'

export class Intro extends Shell {
  constructor(app) { super(app, 'intro'); this.s = app.session; this.cv = canvas('full'); this.wall = new Layer((c, w, H) => heightWall(c, w, H, { floor: 0.9 })); this.stage.append(this.cv) }
  frame(t) {
    const v = this.s.view; if (!v) return; this.t0 ??= t; const k = t - this.t0, own = v.me.role === 'owner', me = v.players.find(p => p.id === v.me.id), boss = v.players.find(p => p.id === v.ownerId)
    this.time(null); this.say(v.rounds > 1 ? `第 ${v.round} 局，總共 ${v.rounds} 局` : '')
    const g = begin(this.cv); if (!g) return; const { ctx, w, h: H } = g; this.wall.paint(ctx, w, H, t)
    const wide = w > H, s = wide ? H * 0.64 : Math.min(w * 0.78, H * 0.5), cx = w / 2, cy = H * (wide ? 0.55 : 0.56)
    if (own) drawOwnerFeet(ctx, cx, H * 0.9 - s * 0.62, s * 1.05, { t, leg: 320 })
    else drawDogFace(ctx, me.dog, cx, cy, s, { t, mood: me.cone ? 'sad' : 'innocent', bark: 0, cone: me.cone, tail: Math.sin(t * 7) * 0.6, tailAmp: 0.22, look: { x: Math.sin(t) * 0.5, y: 0 } })
    const a = back(k * 2.2); ctx.save(); ctx.translate(w / 2, H * (wide ? 0.12 : 0.14)); ctx.scale(a, a); ctx.rotate(-0.03)
    fatText(ctx, own ? '這局你是主人' : '這局你是狗', 0, 0, wide ? Math.min(110, H * 0.15) : Math.min(62, w * 0.145), { fill: own ? '#bfe0ff' : '#ffcf24', drop: own ? '#2f74d0' : '#e23b3b', wobble: 0.8, maxW: w * 0.88 }); ctx.restore()
    if (k > 0.7) { const q = clamp((k - 0.7) * 4), fs = wide ? Math.min(34, H * 0.045) : Math.min(22, w * 0.05); ctx.globalAlpha = q
      const lines = own ? ['你先去上班，回家再抓兇手'] : [`主人 ${boss.name} 一出門就開咬`, me.cone ? '戴羞恥圈：這局尾巴不會洩漏祕密' : null].filter(Boolean)
      lines.forEach((l, i) => label(ctx, l, w / 2, H * 0.9 - (lines.length - 1 - i) * fs * 1.9, fs, { bg: i ? '#e23b3b' : '#2a2025' })); ctx.globalAlpha = 1 }
  }
}

const TIPS = ['說中哪一件，那一件的點心就歸你', '咬過東西的狗，尾巴比較難壓住', '嘴邊有碎屑，可能是別人蹭上去的', '狗指的不一定是真的，牠們會聯手騙你', '處長也會弄壞東西，別冤枉狗', '每隻狗最多只能算牠兩件']
export class Waiting extends Shell {
  constructor(app) { super(app, 'waiting'); this.s = app.session; this.cv = canvas('full'); this.tip = h('p', { class: 'tip' }); this.knocked = -9; this.bang = btn('敲門嚇牠們', null, { cls: 'big yellow', t: 'knock', sfx: 'grab' }); this.stage.append(this.cv, h('div', { class: 'wait-f' }, this.tip, this.bang))
    const knock = () => { const v = this.s.view; if (!v || v.phase !== 'pick' || this.app.t - this.knocked < 0.25) return; this.knocked = this.app.t; this.n = (this.n || 0) + 1; sfx('knock'); this.app.buzz(40); this.app.shake(5); this.s.send({ t: 'knock' }) }; press(this.cv, knock); press(this.bang, knock); this.i0 = Math.floor(Math.random() * TIPS.length) }
  frame(t) {
    const v = this.s.view; if (!v) return; this.t0 ??= t; const keys = v.phase === 'keys'
    this.time(this.s.left(), { quiet: true }); if (keys && this.s.left() < 1.3 && !this.opened) { this.opened = 1; sfx('door'); setTimeout(() => sfx('ownerSigh'), 700) }
    this.say(keys ? '到家了！裡面好像有腳步聲……' : this.n ? '再敲幾下，嚇嚇牠們' : '狗狗正在做壞事，敲門嚇牠們')
    this.bang.hidden = keys
    text(this.tip, TIPS[(this.i0 + Math.floor((t - this.t0) / 4.5)) % TIPS.length])
    const g = begin(this.cv); if (g) door(g.ctx, g.w, g.h, t, keys ? clamp((1.2 - this.s.left()) / 1.2) : 0, t - this.knocked)
  }
}

// 半路加入：等下一場
export class Late extends Shell {
  constructor(app) { super(app, 'late'); this.s = app.session; this.cv = canvas('full'); this.wall = new Layer((c, w, H) => heightWall(c, w, H)); this.stage.append(this.cv) }
  frame(t) { this.time(null); this.say('這場玩到一半，結束就換你加入'); const g = begin(this.cv); if (!g) return; const me = this.s.player(this.s.me); this.wall.paint(g.ctx, g.w, g.h, t); const s = Math.min(g.w * 0.8, g.h * 0.6); drawDogFace(g.ctx, me ? me.dog : 'yuan', g.w / 2, g.h * 0.55, s, { t, mood: 'sleep', bark: 0, tail: Math.sin(t) * 0.2, tailAmp: 0.22, look: { x: 0, y: 0 } }) }
}
