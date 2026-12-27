// 每局計分與最終結果
import { h, btn, canvas, begin, Layer, clamp, back, clear, text, toast, sheet, closeSheet, cls } from './dom.js'
import { Shell } from './shell.js'
import { dogById } from '../data.js'
import { drawLogo, drawCeremony } from './deps.js'
import { heightWall } from './wall.js'
import { fatText, label, FONT } from './type.js'
import { drawTreat, badge, head } from './bits.js'
import { sfx } from './sfx.js'
import { openPostcard } from './postcard.js'

export class Score extends Shell {
  constructor(app) { super(app, 'score'); this.s = app.session; this.cv = canvas('full'); this.wall = new Layer((c, w, H) => heightWall(c, w, H, { num: false, floor: 0.94 })); this.go = btn('下一局', () => { this.s.send({ t: 'ready' }); this.rdy = true }, { cls: 'big yellow', t: 'ready', guard: true }); this.stage.append(this.cv, h('div', { class: 'score-f' }, btn('存下名場面', () => openPostcard(app), { cls: 'white', t: 'postcard', icon: 'camera' }), this.go)) }
  frame(t) {
    const v = this.s.view, sc = v && v.score; if (!sc) return; this.t0 ??= t; const k = t - this.t0, P = id => v.players.find(p => p.id === id), rows = [...sc.rows].sort((a, b) => b.after - a.after || b.gain - a.gain), last = v.round >= v.rounds
    const nxt = v.players[(v.players.findIndex(p => p.id === v.ownerId) + 1) % v.players.length], me = P(v.me.id); this.time(null)
    this.say(last ? '最後一局結束，準備頒獎！' : nxt.id === v.me.id ? '下一局換你當主人' : `下一局主人是${nxt.name}`); text(this.go.querySelector('.lb'), me.ready || this.rdy ? '等其他人……' : last ? '看頒獎' : '下一局'); this.go.disabled = !!(me.ready || this.rdy)
    const g = begin(this.cv); if (!g) return; const { ctx, w, h: H } = g; this.wall.paint(ctx, w, H, t)
    fatText(ctx, `第 ${v.round} 局結算`, w / 2, 44, Math.min(40, w * 0.095), { fill: '#ffcf24', drop: '#e23b3b', wobble: 0.6 })
    const W = Math.min(w - 20, w > 1000 && H > 700 ? 900 : 720), x0 = (w - W) / 2, top = 84, rh = Math.min((H - top - 96) / rows.length, w > 1000 ? 124 : 100)
    rows.forEach((r, i) => { const p = P(r.id), y = top + rh * i, a = clamp((k - i * 0.12) * 4), own = r.id === v.ownerId; ctx.save(); ctx.globalAlpha = a; ctx.translate((1 - a) * -40, 0)
      ctx.fillStyle = '#2a2025'; ctx.fillRect(x0, y + 5, W, rh - 9); ctx.fillStyle = r.id === v.me.id ? '#ffe27a' : '#fff8ea'; ctx.fillRect(x0 + 3, y + 8, W - 6, rh - 15); const s = rh * 0.86; head(ctx, p.dog, x0 + s * 0.6, y + rh * 0.46, s, r.gain > 0 ? 'proud' : own ? 'neutral' : 'sad')
      ctx.fillStyle = '#2a2025'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; const nx = x0 + s * 1.16, fs = clamp(rh * 0.28, 15, 26); ctx.font = `900 ${fs}px ${FONT}`; const lt = this.s.lastTruth && this.s.lastTruth.results.find(q => q.id === r.id), sub = own ? '這局是主人' : lt && lt.caught ? '點心被沒收' : lt && lt.bonus ? (lt.bonus.kind === 'clean' ? '什麼都沒咬，清白獎' : '被冤枉了，給補償') : dogById[p.dog].name, thin = rh < 62
      const f1 = thin ? 18 : fs; ctx.font = `900 ${f1}px ${FONT}`; const bx = x0 + W - 74 - fs * 3.3, room = Math.max(60, bx - nx - 14); ctx.fillText(p.name, nx, y + rh * (thin ? 0.5 : 0.36), room); const nw = Math.min(W * 0.3, ctx.measureText(p.name).width); ctx.font = `700 ${Math.max(13, fs * 0.68)}px ${FONT}`; ctx.fillText(sub, thin ? nx + nw + 10 : nx, y + rh * (thin ? 0.5 : 0.66), thin ? W * 0.34 : room)
      const ga = clamp((k - 0.7 - i * 0.12) * 2); if (r.gain) drawTreat(ctx, bx + fs * 0.9, y + rh * 0.5, fs * 0.62 * back(clamp(ga * 1.6))); if (r.gain > 0 && ga > 0) this['g' + i] ||= (sfx('treat'), 1)
      ctx.textAlign = 'right'; ctx.font = `900 ${fs}px ${FONT}`; ctx.fillStyle = r.gain ? '#c4261f' : '#7b6f66'; ctx.fillText(r.gain ? `×${r.gain}` : '沒拿到', x0 + W - 74, y + rh * 0.5); ctx.fillStyle = '#2a2025'; ctx.font = `900 ${fs * 1.7}px ${FONT}`; ctx.fillText(String(Math.round(r.before + r.gain * ga)), x0 + W - 18, y + rh * 0.51); ctx.restore() })
  }
}

export class Final extends Shell {
  constructor(app) {
    super(app, 'final'); const s = this.s = app.session; this.cv = canvas('full'); this.box = h('div', { class: 'awards' }); this.podium = h('div', { class: 'pod' }, this.cv)
    this.stage.append(h('div', { class: 'fin' }, this.podium, h('div', { class: 'fin-r' }, this.box, h('div', { class: 'fin-b' }, s.host ? btn('再來一場', () => s.again(), { cls: 'big yellow', t: 'again', sfx: 'bell', guard: true }) : h('p', { class: 'wait' }, '房主按「再來一場」就會直接開始'), h('div', { class: 'row' }, btn('分享結果', () => this.share(), { cls: 'white', t: 'share' }), btn('名場面', () => openPostcard(app), { cls: 'white', t: 'postcard', guard: true }), s.host ? btn('換玩法', () => sheet('帶大家回大廳？', h('div', { class: 'msg' }, h('p', null, '回大廳可以換狗、換玩法。這場的分數會清掉。'), btn('帶大家回去', () => { closeSheet(); s.toLobby() }, { cls: 'big yellow', t: 'tolobby-yes' }), btn('留在這裡', closeSheet, { cls: 'white' }))), { cls: 'white', t: 'tolobby', guard: true }) : btn('離開', () => app.leaveAsk(), { cls: 'white', t: 'leave', guard: true }))))))
  }
  frame(t) {
    const v = this.s.view, sc = v && v.score; if (!sc) return; this.t0 ??= t; const k = t - this.t0, P = id => v.players.find(p => p.id === id); this.time(null); 
    const win = (sc.winnerIds || []).map(id => P(id).name); if (!this.won) this.say('頒獎典禮開始！'); else this.say(win.length > 1 ? `平手！${win.join('、')}一起贏` : `${win[0]}贏了！`, 'good')
    if (!this.built && sc.awards) { this.built = 1; const cvs = []; clear(this.box, sc.awards.map(a => { const c = canvas('aw-cv'); cvs.push([c, P(a.id).dog]); return h('div', { class: 'aw' }, c, h('div', null, h('b', null, a.title), h('span', null, P(a.id).name), h('p', null, a.why))) })); this.cvs = cvs }
    for (const [c, d] of this.cvs || []) { const g = begin(c); if (g) badge(g.ctx, d, g.w / 2, g.h / 2, g.w * 0.94) }
    const g = begin(this.cv); if (!g) return; const st = drawCeremony(g.ctx, g.w, g.h, { t: k, ranks: ranks(v) }); if (st && st.win && !this.won) { this.won = true; sfx('win'); this.app.shake(8) } if (st && st.done) this.over = true; cls(this.box, 'wait-win', !this.over)
  }
  async share() {
    const v = this.s.view, c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d'); drawShare(x, 1080, 1350, v)
    const blob = await new Promise(r => c.toBlob(r, 'image/png')); if (!blob) return toast('這台裝置做不出圖片，直接截圖也可以'); const file = new File([blob], '不是我汪.png', { type: 'image/png' })
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: '不是我汪' }); return } catch (e) { if (e && e.name === 'AbortError') return } }
    const u = URL.createObjectURL(blob), a = h('a', { href: u, download: '不是我汪.png' }); document.body.append(a); a.click(); a.remove(); toast('圖片存到下載資料夾了'); setTimeout(() => URL.revokeObjectURL(u), 9000)
  }
}
const ranks = v => v.score.rows.map(r => { const p = v.players.find(q => q.id === r.id); return { id: r.id, dog: p.dog, name: p.name, treats: r.after, place: 1 + v.score.rows.filter(q => q.after > r.after).length } })
export function drawShare(ctx, W, H, v) {
  heightWall(ctx, W, H, { num: false, floor: 0.985, wains: 0.44 }); drawLogo(ctx, W / 2, 116, 640, { t: 0 }); ctx.save(); ctx.translate(56, 196); ctx.beginPath(); ctx.rect(0, 0, W - 112, 570); ctx.clip(); drawCeremony(ctx, W - 112, 570, { t: 9, ranks: ranks(v) }); ctx.restore(); ctx.strokeStyle = '#2a2025'; ctx.lineWidth = 6; ctx.strokeRect(56, 196, W - 112, 570)
  v.score.awards.forEach((a, i) => { const y = 790 + i * 164, p = v.players.find(q => q.id === a.id); ctx.fillStyle = '#2a2025'; ctx.fillRect(56, y, W - 112, 148); ctx.fillStyle = '#fff8ea'; ctx.fillRect(61, y + 5, W - 122, 138); badge(ctx, p.dog, 140, y + 74, 116, '#ffcf24'); ctx.fillStyle = '#c4261f'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = `900 42px ${FONT}`; ctx.fillText(a.title, 222, y + 46, 500); ctx.fillStyle = '#2a2025'; ctx.font = `800 34px ${FONT}`; ctx.textAlign = 'right'; ctx.fillText(p.name, W - 90, y + 46, 260); ctx.textAlign = 'left'; ctx.font = `600 28px ${FONT}`; ctx.fillText(a.why, 222, y + 102, W - 310) })
  label(ctx, '叫朋友一起來喊冤', W / 2, H - 46, 32)
}
