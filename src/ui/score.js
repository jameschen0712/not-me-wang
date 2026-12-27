// 每局計分與最終結果
import { h, btn, canvas, begin, Layer, clamp, back, clear, text, toast, sheet, cls } from './dom.js'
import { Shell } from './shell.js'
import { dogById } from '../data.js'
import { drawDogFace, drawLogo } from './deps.js'
import { heightWall } from './wall.js'
import { fatText, label, FONT } from './type.js'
import { drawTreat, badge, head } from './bits.js'
import { sfx } from './sfx.js'
import { openPostcard } from './postcard.js'

export class Score extends Shell {
  constructor(app) { super(app, 'score'); this.s = app.session; this.cv = canvas('full'); this.wall = new Layer((c, w, H) => heightWall(c, w, H, { num: false, floor: 0.94 })); this.go = btn('下一局', () => { this.s.send({ t: 'ready' }); this.rdy = true }, { cls: 'big yellow', t: 'ready' }); this.stage.append(this.cv, h('div', { class: 'score-f' }, btn('存下名場面', () => openPostcard(app), { cls: 'white', t: 'postcard', icon: 'camera' }), this.go)) }
  frame(t) {
    const v = this.s.view, sc = v && v.score; if (!sc) return; this.t0 ??= t; const k = t - this.t0, P = id => v.players.find(p => p.id === id), rows = [...sc.rows].sort((a, b) => b.after - a.after || b.gain - a.gain), last = v.round >= v.rounds
    const nxt = v.players[(v.players.findIndex(p => p.id === v.ownerId) + 1) % v.players.length], me = P(v.me.id); this.time(null)
    this.say(last ? '最後一局結束，準備頒獎！' : nxt.id === v.me.id ? '下一局換你當主人' : `下一局主人是${nxt.name}`); text(this.go.querySelector('.lb'), me.ready || this.rdy ? '等其他人……' : last ? '看頒獎' : '下一局'); this.go.disabled = !!(me.ready || this.rdy)
    const g = begin(this.cv); if (!g) return; const { ctx, w, h: H } = g; this.wall.paint(ctx, w, H, t)
    fatText(ctx, `第 ${v.round} 局結算`, w / 2, 44, Math.min(40, w * 0.095), { fill: '#ffcf24', drop: '#e23b3b', wobble: 0.6 })
    const W = Math.min(w - 20, 720), x0 = (w - W) / 2, top = 84, rh = Math.min((H - top - 96) / rows.length, 100)
    rows.forEach((r, i) => { const p = P(r.id), y = top + rh * i, a = clamp((k - i * 0.12) * 4), own = r.id === v.ownerId; ctx.save(); ctx.globalAlpha = a; ctx.translate((1 - a) * -40, 0)
      ctx.fillStyle = '#2a2025'; ctx.fillRect(x0, y + 5, W, rh - 9); ctx.fillStyle = r.id === v.me.id ? '#ffe27a' : '#fff8ea'; ctx.fillRect(x0 + 3, y + 8, W - 6, rh - 15); const s = rh * 0.86; head(ctx, p.dog, x0 + s * 0.6, y + rh * 0.46, s, r.gain > 0 ? 'smug' : 'sad')
      ctx.fillStyle = '#2a2025'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; const nx = x0 + s * 1.16, fs = clamp(rh * 0.28, 15, 21); ctx.font = `900 ${fs}px ${FONT}`; const lt = this.s.lastTruth && this.s.lastTruth.results.find(q => q.id === r.id), sub = own ? '這局是主人' : lt && lt.caught ? '被抓到，點心沒收' : lt && lt.bonus ? (lt.bonus.kind === 'clean' ? '什麼都沒咬，清白獎' : '被冤枉了，給補償') : dogById[p.dog].name, thin = rh < 62
      const f1 = thin ? 18 : fs; ctx.font = `900 ${f1}px ${FONT}`; ctx.fillText(p.name, nx, y + rh * (thin ? 0.5 : 0.36), W * 0.3); const nw = Math.min(W * 0.3, ctx.measureText(p.name).width); ctx.font = `700 ${Math.max(13, fs * 0.68)}px ${FONT}`; ctx.fillText(sub, thin ? nx + nw + 10 : nx, y + rh * (thin ? 0.5 : 0.66), W * 0.34)
      const sh = Math.min(r.gain, 6), ga = clamp((k - 0.7 - i * 0.12) * 2); for (let q = 0; q < sh; q++) drawTreat(ctx, x0 + W * 0.52 + q * Math.min(24, W * 0.04), y + rh * 0.5, 9 * back(clamp(ga * 2 - q * 0.15))); if (r.gain > 0 && ga > 0) this['g' + i] ||= (sfx('treat'), 1)
      ctx.textAlign = 'right'; ctx.font = `900 ${fs}px ${FONT}`; ctx.fillStyle = r.gain ? '#c4261f' : '#7b6f66'; ctx.fillText(r.gain ? `+${r.gain}` : '沒拿到', x0 + W - 74, y + rh * 0.5); ctx.fillStyle = '#2a2025'; ctx.font = `900 ${fs * 1.7}px ${FONT}`; ctx.fillText(String(Math.round(r.before + r.gain * ga)), x0 + W - 18, y + rh * 0.51); ctx.restore() })
  }
}

export class Final extends Shell {
  constructor(app) {
    super(app, 'final'); const s = this.s = app.session; this.cv = canvas('full'); this.wall = new Layer((c, w, H) => heightWall(c, w, H, { num: false, floor: 0.8 })); this.box = h('div', { class: 'awards' }); this.podium = h('div', { class: 'pod' }, this.cv)
    this.stage.append(h('div', { class: 'fin' }, this.podium, h('div', { class: 'fin-r' }, this.box, h('div', { class: 'fin-b' }, s.host ? btn('再來一場', () => s.again(), { cls: 'big yellow', t: 'again', sfx: 'bell' }) : h('p', { class: 'wait' }, '房主按「再來一場」就會直接開始'), h('div', { class: 'row' }, btn('分享結果', () => this.share(), { cls: 'white', t: 'share' }), btn('名場面', () => openPostcard(app), { cls: 'white', t: 'postcard' }), s.host ? btn('換玩法', () => s.toLobby(), { cls: 'white', t: 'tolobby' }) : btn('離開', () => app.leaveAsk(), { cls: 'white', t: 'leave' }))))))
  }
  frame(t) {
    const v = this.s.view, sc = v && v.score; if (!sc) return; this.t0 ??= t; const k = t - this.t0, P = id => v.players.find(p => p.id === id); this.time(null); if (k > 0.3) this['f'] ||= (sfx('win'), 1)
    const win = (sc.winnerIds || []).map(id => P(id).name); this.say(win.length > 1 ? `平手！${win.join('、')}一起贏` : `${win[0]}贏了！`, 'good')
    if (!this.built && sc.awards) { this.built = 1; const cvs = []; clear(this.box, sc.awards.map(a => { const c = canvas('aw-cv'); cvs.push([c, P(a.id).dog]); return h('div', { class: 'aw' }, c, h('div', null, h('b', null, a.title), h('span', null, P(a.id).name), h('p', null, a.why))) })); this.cvs = cvs }
    for (const [c, d] of this.cvs || []) { const g = begin(c); if (g) badge(g.ctx, d, g.w / 2, g.h / 2, g.w * 0.94) }
    const g = begin(this.cv); if (!g) return; this.wall.paint(g.ctx, g.w, g.h, t); podium(g.ctx, g.w, g.h, v, t, k)
  }
  async share() {
    const v = this.s.view, c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d'); drawShare(x, 1080, 1350, v)
    const blob = await new Promise(r => c.toBlob(r, 'image/png')); if (!blob) return toast('這台裝置做不出圖片，直接截圖也可以'); const file = new File([blob], '不是我汪.png', { type: 'image/png' })
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: '不是我汪' }); return } catch (e) { if (e && e.name === 'AbortError') return } }
    const u = URL.createObjectURL(blob), a = h('a', { href: u, download: '不是我汪.png' }); document.body.append(a); a.click(); a.remove(); toast('圖片存到下載資料夾了'); setTimeout(() => URL.revokeObjectURL(u), 9000)
  }
}
function podium(ctx, w, H, v, t, k, still) {
  const rows = [...v.score.rows].sort((a, b) => b.after - a.after), n = rows.length, best = rows[0].after, base = Math.min(H * 0.86, H - 54), gap = 6, cw = Math.min((w - 16) / n, 170), x0 = (w - cw * n) / 2
  // 冠軍在中間，其他往兩邊排
  const order = []; rows.forEach((r, i) => i % 2 ? order.push(r) : order.unshift(r)); order.forEach((r, i) => { const p = v.players.find(q => q.id === r.id), win = v.score.winnerIds.includes(r.id), rank = 1 + rows.filter(q => q.after > r.after).length, a = still ? 1 : back(clamp((k - 0.2 - (n - rank) * 0.18) * 2.2)), hh = (H * 0.1 + H * 0.24 * (best ? r.after / best : 0)) * a, x = x0 + cw * i, s = Math.min(cw * 1.02, H * 0.36) * (win ? 1.06 : 0.9)
    const hop = win && !still ? Math.abs(Math.sin(t * 5)) * 7 : 0; drawDogFace(ctx, p.dog, x + cw / 2, base - hh - s * 0.42 - hop, s, { t: t + i, mood: win ? 'smug' : rank === n ? 'sad' : 'innocent', bark: 0, tail: Math.sin(t * (win ? 11 : 3)) * (win ? 0.9 : 0.2), tailAmp: 0.22, look: { x: 0, y: 0 } })
    ctx.fillStyle = '#2a2025'; ctx.fillRect(x + gap / 2 - 3, base - hh - 3, cw - gap + 6, H - base + hh + 3); ctx.fillStyle = win ? '#ffcf24' : '#fff8ea'; ctx.fillRect(x + gap / 2, base - hh, cw - gap, H - base + hh); ctx.fillStyle = '#2a2025'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    const f = Math.min(cw * 0.2, 24, (H - base) * 0.42); ctx.font = `900 ${f}px ${FONT}`; ctx.fillText(p.name, x + cw / 2, base + (H - base) * 0.3, cw - 12); ctx.font = `800 ${f * 0.78}px ${FONT}`; ctx.fillText(`${r.after} 塊`, x + cw / 2, base + (H - base) * 0.72, cw - 10); if (hh > 26) { ctx.font = `900 ${Math.min(hh * 0.6, f * 1.8)}px ${FONT}`; ctx.fillText(String(rank), x + cw / 2, base - hh / 2 + 2) } })
}
export function drawShare(ctx, W, H, v) {
  heightWall(ctx, W, H, { num: false, floor: 0.985, wains: 0.44 }); drawLogo(ctx, W / 2, 116, 640, { t: 0 }); ctx.save(); ctx.translate(40, 190); podium(ctx, W - 80, 560, v, 1.2, 9, true); ctx.restore()
  v.score.awards.forEach((a, i) => { const y = 790 + i * 164, p = v.players.find(q => q.id === a.id); ctx.fillStyle = '#2a2025'; ctx.fillRect(56, y, W - 112, 148); ctx.fillStyle = '#fff8ea'; ctx.fillRect(61, y + 5, W - 122, 138); badge(ctx, p.dog, 140, y + 74, 116, '#ffcf24'); ctx.fillStyle = '#c4261f'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = `900 42px ${FONT}`; ctx.fillText(a.title, 222, y + 46, 500); ctx.fillStyle = '#2a2025'; ctx.font = `800 34px ${FONT}`; ctx.textAlign = 'right'; ctx.fillText(p.name, W - 90, y + 46, 260); ctx.textAlign = 'left'; ctx.font = `600 28px ${FONT}`; ctx.fillText(a.why, 222, y + 102, W - 310) })
  label(ctx, '叫朋友一起來喊冤', W / 2, H - 46, 32)
}
void sheet; void cls
