// 每局計分與最終結果
import { h, btn, canvas, begin, Layer, clamp, back, clear, text, toast, sheet, closeSheet, cls } from './dom.js'
import { Shell } from './shell.js'
import { dogById, RULES } from '../data.js'
import { drawLogo, drawCeremony } from './deps.js'
import { heightWall } from './wall.js'
import { fatText, label, FONT, rr } from './type.js'
import { badge, head, tie } from './bits.js'
import { sfx } from './sfx.js'
import { openPostcard, roundOf, cardData } from './postcard.js'
import { drawPostcard } from '../art/index.js'

const INK = '#2a2025', LIE = RULES.believed?.lie ?? 2

const CSS = `.sc-f { position: absolute; left: 0; right: 0; bottom: 0; display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; justify-content: center; gap: 14px; padding: 10px calc(14px + var(--sr)) calc(14px + var(--sb)) calc(14px + var(--sl)); border-top: 5px solid var(--ink); background: var(--green-d); }
.sc-f.solo { grid-template-columns: minmax(0, 480px); }
.sc-card { position: relative; padding: 0; border: 4px solid var(--ink); background: #2f7d63; height: clamp(120px, 25vh, 250px); aspect-ratio: 4 / 5; cursor: pointer; transform: rotate(-2.5deg); box-shadow: 4px 5px 0 rgba(28, 20, 26, .5); animation: sc-in .35s .5s cubic-bezier(.2, 1.5, .5, 1) both; }
.sc-card img { display: block; width: 100%; height: 100%; }
.sc-r { display: grid; gap: 10px; min-width: 0; } .sc-r p { color: #fff; font-weight: 800; font-size: 16px; line-height: 1.35; } .sc-r .btn { width: 100%; }
@keyframes sc-in { from { transform: rotate(9deg) scale(.4); opacity: 0; } }
@media (min-aspect-ratio: 1/1) { .sc-f { left: auto; top: 0; width: min(36%, 380px); grid-template-columns: minmax(0, 1fr); align-content: center; justify-items: center; gap: 18px; border-top: 0; border-left: 6px solid var(--ink); padding: 14px calc(18px + var(--sr)) calc(14px + var(--sb)) 18px; } .sc-card { height: min(48vh, 420px); } .sc-f.solo { grid-template-columns: minmax(0, 1fr); } .sc-r { width: 100%; text-align: center; } }
@media (min-aspect-ratio: 1/1) and (max-height: 430px) { .sc-f { width: 240px; gap: 8px; padding: 8px 12px; } .sc-card { height: 176px; } .sc-r { gap: 6px; } .sc-r p { font-size: 14px; } }`
const CHIP = { kept: ['#2f7d63', '#fffef8'], lost: ['#e23b3b', '#fffef8'], plus: ['#ffcf24', '#2a2025'], trick: ['#8a3fa8', '#fffef8'], sad: ['#2f74d0', '#fffef8'], none: ['#d8cdbb', '#5b463c'] }

export class Score extends Shell {
  constructor(app) {
    super(app, 'score'); this.s = app.session; this.cv = canvas('full'); this.wall = new Layer((c, w, H) => heightWall(c, w, H, { num: false, floor: 0.985 }))
    this.go = btn('下一局', () => { this.s.send({ t: 'ready' }); this.rdy = true }, { cls: 'big yellow', t: 'ready', guard: true })
    // 名場面卡直接亮出來，點了放大、可以傳
    this.tip = h('p', null, '本局名場面，點一下傳給朋友'); this.card = h('button', { type: 'button', class: 'sc-card', 'data-t': 'postcard', 'aria-label': '看本局名場面', onclick: () => openPostcard(app) }); this.foot = h('div', { class: 'sc-f solo' }, h('div', { class: 'sc-r' }, this.go)); this.stage.append(h('style', null, CSS), this.cv, this.foot)
    setTimeout(() => this.thumb(), 60)
  }
  thumb() {
    const r = roundOf(this.s), data = r && r.truth && r.truth.items.length ? cardData(r) : null; if (!data) return
    const c = document.createElement('canvas'); c.width = 432; c.height = 540; try { drawPostcard(c.getContext('2d'), 432, 540, data) } catch (e) { console.error(e); return }
    this.card.append(h('img', { src: c.toDataURL('image/png'), alt: '' })); this.foot.classList.remove('solo'); this.foot.prepend(this.card); this.go.before(this.tip)
  }
  // 這局每一塊點心怎麼來的
  why(v, r) {
    const T = this.s.lastTruth, q = T && T.results.find(x => x.id === r.id)
    // 有「+」的加起來就是這局的分數；沒收的是被拿走的，不加
    if (r.id === v.ownerId) { const n = T ? T.seized ?? T.ownerGain : r.gain; return [n ? ['kept', `沒收 +${n}`] : ['none', '沒收 0']] }
    if (!q) return []
    const tr = (q.tricked || 0) * LIE, bel = (q.believed || 0) - tr   // 引擎：tricked 是騙成功幾次；believed 是兩種加起來的塊數
    const L = []; if (q.kept) L.push(['kept', `留住 +${q.kept}`]); if (tr) L.push(['trick', `騙到 +${tr}`]); if (bel) L.push(['plus', `信了 +${bel}`]); if (q.lost) L.push(['lost', `沒收 ${q.lost}`])
    return L.length ? L : [['none', '沒咬東西']]
  }
  // 標籤排版：字一律不小於 13px，放不下就換第二行。mode one＝名字下面一行、two＝名字下面兩行、side＝名字在左、標籤在右
  plan(ctx, all, rh, room, nameW) {
    const lay = (C, cf, W) => { ctx.font = `800 ${cf}px ${FONT}`; const rows = [[]]; let x = 0; for (const c of C) { const cw = ctx.measureText(c[1]).width + 11; if (x && x + cw > W) { rows.push([]); x = 0 } rows[rows.length - 1].push({ c, x, w: cw }); x += cw + 4 } return rows }
    const go = (mode, W, max, hi) => { for (let cf = hi; cf >= 13; cf--) { const R = all.map(C => lay(C, cf, W)); if (R.every(r => r.length <= max)) return { mode, cf, R } } }
    return (rh >= 54 && go('one', room, 1, Math.min(26, Math.floor(rh * 0.24)))) || (rh >= 76 && go('two', room, 2, Math.min(18, Math.floor((rh * 0.29 - 3) / 1.55 + 0.6)))) || go('side', room - nameW, 1, Math.min(18, Math.floor(rh * 0.3))) || go('side', room - nameW, 2, clamp(Math.floor(((rh - 9) / 2 - 3) / 1.55), 13, 18)) || { mode: 'side', cf: 13, R: all.map(C => lay(C, 13, room - nameW)) }
  }
  frame(t) {
    const v = this.s.view, sc = v && v.score; if (!sc) return; this.t0 ??= t; const k = t - this.t0, P = id => v.players.find(p => p.id === id), rows = [...sc.rows].sort((a, b) => b.after - a.after || b.gain - a.gain), last = v.round >= v.rounds
    const nxt = v.players[(v.players.findIndex(p => p.id === v.ownerId) + 1) % v.players.length], me = P(v.me.id); this.time(null)
    this.say(last ? '最後一局結束，準備頒獎！' : nxt.id === v.me.id ? '下一局換你當主人' : `下一局主人：${dogById[nxt.dog].name}（${nxt.name}）`); text(this.go.querySelector('.lb'), me.ready || this.rdy ? '等其他人……' : last ? '看頒獎' : '下一局'); this.go.disabled = !!(me.ready || this.rdy)
    const g = begin(this.cv); if (!g) return; const { ctx, w: w0, h: H0 } = g; this.wall.paint(ctx, w0, H0, t)
    const wide = w0 > H0, w = wide ? w0 - this.foot.offsetWidth : w0, H = wide ? H0 : H0 - this.foot.offsetHeight, flat = H < 430, tf = Math.min(flat ? 27 : 42, w * 0.095, H * 0.09), top = tf * 1.75
    fatText(ctx, `第 ${v.round} 局結算`, w / 2, tf * 0.95, tf, { fill: '#ffcf24', drop: '#e23b3b', wobble: 0.6 })
    const W = Math.min(w - 16, 860), x0 = (w - W) / 2, rh = Math.min((H - top - 6) / rows.length, 128), y0 = top + Math.max(0, (H - top - rh * rows.length) * 0.35)
    const S1 = Math.min(rh * 0.9, 104), rw = clamp(W * 0.25, 84, 176), room = W - S1 * 1.16 - rw - 4, fs0 = clamp(rh * 0.27, 15, 27); ctx.font = `900 ${fs0}px ${FONT}`; const NW = ctx.measureText('小辣椒').width + 10, PL = this.plan(ctx, rows.map(r => this.why(v, r)), rh, room, NW), side = PL.mode === 'side', two = PL.mode === 'two', lh = PL.cf * 1.55 + 3, fs = two ? Math.min(fs0, (rh - 15 - lh * 2) * 0.95) : fs0
    rows.forEach((r, i) => {
      const p = P(r.id), y = y0 + rh * i, a = clamp((k - i * 0.1) * 4), own = r.id === v.ownerId, s = S1, mid = y + rh * 0.48; ctx.save(); ctx.globalAlpha = a; ctx.translate((1 - a) * -40, 0)
      ctx.fillStyle = INK; ctx.fillRect(x0, y + 3, W, rh - 6); ctx.fillStyle = r.id === v.me.id ? '#ffe27a' : '#fff8ea'; ctx.fillRect(x0 + 3, y + 6, W - 6, rh - 13)
      const C = this.why(v, r), lost = C.some(c => c[0] === 'lost'); head(ctx, p.dog, x0 + s * 0.56, mid, s, r.gain > 0 && !(lost && r.gain < 2) ? 'proud' : own ? 'neutral' : 'sad'); if (own) tie(ctx, x0 + s * 0.52, mid + s * 0.24, s * 0.24)
      const nx = x0 + s * 1.16, sub = side && rh >= 46, y1 = side ? (sub ? mid - fs * 0.48 : mid) : two ? y + 7 + (rh - 15 - lh * 2) / 2 : y + rh * 0.31, y2 = side ? mid : two ? y + rh - 9 - lh : y + rh * 0.68
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = INK; ctx.font = `900 ${fs}px ${FONT}`; const nm = dogById[p.dog].name; ctx.fillText(nm, nx, y1); const nw = ctx.measureText(nm).width; ctx.font = `700 ${Math.max(13, fs * 0.7)}px ${FONT}`; ctx.fillStyle = '#6b5a50'; if (!side) ctx.fillText(own ? `${p.name}　這局的主人` : p.name, nx + nw + 9, y1 + 1, Math.max(40, room - nw - 10)); else if (sub) { ctx.font = `700 13px ${FONT}`; ctx.fillText(p.name, nx, mid + fs * 0.62, NW - 6) }
      // 一塊一塊的來源
      const cf = PL.cf, L = PL.R[i], cx0 = side ? nx + NW : nx; let j = 0
      L.forEach((row, ri) => row.forEach(({ c: [c, tx], x, w: W1 }) => { const b = back(clamp((k - 0.4 - i * 0.1 - j++ * 0.12) * 5)), [bg, fg] = CHIP[c]; if (b <= 0.01) return; ctx.save(); ctx.translate(cx0 + x + W1 / 2, y2 + (ri - (L.length - 1) / 2) * lh); ctx.scale(b, b); ctx.fillStyle = bg; rr(ctx, -W1 / 2, -cf * 0.775, W1, cf * 1.55, 5); ctx.fill(); ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.font = `800 ${cf}px ${FONT}`; ctx.fillText(tx, 0, 1); ctx.restore() }))
      // 右邊：這局 +幾、總共幾塊
      const ga = clamp((k - 0.9 - i * 0.1) * 2); if (r.gain > 0 && ga > 0) this['g' + i] ||= (sfx('treat'), 1); const tx = x0 + W - 12, f2 = Math.min(rw * 0.34, rh * 0.5, 50); ctx.textAlign = 'right'; ctx.fillStyle = INK; ctx.font = `900 ${f2}px ${FONT}`; const tot = String(Math.round(r.before + r.gain * ga)); ctx.fillText(tot, tx, mid + 1); const tw = ctx.measureText(tot).width; ctx.font = `900 ${Math.max(18, f2 * 0.78)}px ${FONT}`; ctx.fillStyle = r.gain ? '#c4261f' : '#9a8d80'; if (ga > 0) ctx.fillText(`+${r.gain}`, tx - tw - 8, mid + 2); ctx.restore()
    })
  }
}

// 電腦大螢幕的最終頁：右欄放寬、字放大，才不會空一大片
const FIN = `@media (min-aspect-ratio: 1/1) and (min-height: 600px) { .final .fin-r { width: min(44%, 600px); gap: 16px; padding: 20px 28px; } .final .awards { gap: 14px; } .final .aw { grid-template-columns: clamp(72px, 11vh, 104px) 1fr; gap: 16px; padding: 12px 18px 12px 12px; border-width: 4px; } .final .aw-cv { width: 100%; height: auto; aspect-ratio: 1; } .final .aw b { display: block; font-size: clamp(25px, 3.4vh, 34px); line-height: 1.25; margin: 0; } .final .aw span { font-size: clamp(19px, 2.4vh, 24px); } .final .aw span small { font-size: .82em; } .final .aw p { font-size: clamp(18px, 2.3vh, 23px); line-height: 1.4; } .final .fin-b { gap: 16px; margin-top: 6px; } .final .fin-b .btn.big { min-height: 76px; font-size: 30px; } .final .fin-b .row .btn { min-height: 58px; font-size: 20px; } }`

export class Final extends Shell {
  constructor(app) {
    super(app, 'final'); const s = this.s = app.session; this.cv = canvas('full'); this.box = h('div', { class: 'awards' }); this.podium = h('div', { class: 'pod' }, this.cv)
    this.stage.append(h('style', null, FIN), h('div', { class: 'fin' }, this.podium, h('div', { class: 'fin-r' }, this.box, h('div', { class: 'fin-b' }, s.host ? btn('再來一場', () => s.again(), { cls: 'big yellow', t: 'again', sfx: 'bell', guard: true }) : h('p', { class: 'wait' }, '房主按「再來一場」就會直接開始'), h('div', { class: 'row' }, btn('分享結果', () => this.share(), { cls: 'white', t: 'share' }), btn('名場面', () => openPostcard(app), { cls: 'white', t: 'postcard', guard: true }), s.host ? btn('換玩法', () => sheet('帶大家回大廳？', h('div', { class: 'msg' }, h('p', null, '回大廳可以換狗、換玩法。這場的分數會清掉。'), btn('帶大家回去', () => { closeSheet(); s.toLobby() }, { cls: 'big yellow', t: 'tolobby-yes' }), btn('留在這裡', closeSheet, { cls: 'white' }))), { cls: 'white', t: 'tolobby', guard: true }) : btn('離開', () => app.leaveAsk(), { cls: 'white', t: 'leave', guard: true }))))))
  }
  frame(t) {
    const v = this.s.view, sc = v && v.score; if (!sc) return; this.t0 ??= t; const k = t - this.t0, P = id => v.players.find(p => p.id === id); this.time(null); 
    const win = (sc.winnerIds || []).map(id => `${dogById[P(id).dog].name}（${P(id).name}）`); if (!this.won) this.say('頒獎典禮開始！'); else this.say(win.length > 1 ? `平手！${win.join('、')}一起贏` : `${win[0]}贏了！`, 'good')
    if (!this.built && sc.awards) { this.built = 1; const cvs = []; clear(this.box, sc.awards.map(a => { const c = canvas('aw-cv'); cvs.push([c, P(a.id).dog]); return h('div', { class: 'aw' }, c, h('div', null, h('b', null, a.title), h('span', null, `${dogById[P(a.id).dog].name} `, h('small', null, P(a.id).name)), h('p', null, a.why))) })); this.cvs = cvs }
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
