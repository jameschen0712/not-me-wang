// 首頁：冤冤舉著牌子站在身高線前拍嫌犯照
import { h, btn, canvas, begin, Layer, store, toast, sheet, still, clamp } from './dom.js'
import { drawDogFace, normalizeCode } from './deps.js'
import { fatText, FONT } from './type.js'
import { heightWall } from './wall.js'
import { sfx, barkSound } from './sfx.js'

export class Home {
  constructor(app) {
    this.app = app; this.poke = -9; this.look = { x: 0, y: 0 }
    this.cv = canvas('hero', { role: 'img', 'aria-label': '不是我汪。一隻看起來很冤枉的狗正在拍嫌犯照' })
    this.wall = new Layer((c, w, H) => heightWall(c, w, H, { floor: 0.8 }))
    this.cv.addEventListener('pointerdown', e => { this.poke = this.t; barkSound('yuan', { loud: 0.6, pitch: 0.6, dur: 0.35 }) })
    this.el = h('div', { class: 'home' }, this.cv,
      h('div', { class: 'home-b' },
        h('p', { class: 'tagline' }, '狗狗咬壞家裡，主人回來抓兇手。叫朋友用手機一起玩。'),
        btn('開房間', () => this.name('host'), { cls: 'big yellow', t: 'host', sfx: 'start' }),
        btn('加入房間', () => this.name('join'), { cls: 'big white', t: 'join' }),
        h('div', { class: 'home-s' },
          btn('自己先試玩', () => app.solo(), { cls: 'text', t: 'solo' }),
          btn('怎麼玩', () => app.howto(), { cls: 'text', t: 'howto' }),
          btn('設定', () => app.settings(), { cls: 'text', t: 'set' }))))
    this.el.addEventListener('pointermove', e => { this.look = { x: clamp(e.clientX / innerWidth * 2 - 1, -1, 1), y: clamp(e.clientY / innerHeight * 2 - 0.8, -1, 1) } })
  }
  name(kind, code) { nameSheet(this.app, kind, code) }
  frame(t) {
    this.t = t; const g = begin(this.cv); if (!g) return
    const { ctx, w, h: H } = g; this.wall.paint(ctx, w, H, t)
    const p = t - this.poke, bark = p < 0.4 ? Math.sin(p / 0.4 * Math.PI) : 0
    const wide = w > H * 1.15, cyc = t % 9, mood = p < 1.6 ? 'sad' : cyc > 7 ? 'away' : 'innocent'
    const size = Math.min(w * 0.72, H * 0.5), cx = w / 2, bw = Math.min(w * 0.9, size * 1.5), bh = bw * 0.36, by = Math.min(H * 0.8, H - bh - 16), cy = by - size * 0.52
    const look = cyc > 7 ? { x: 1, y: -0.2 } : this.look, sway = still() ? 0 : Math.sin(t * 1.4)
    drawDogFace(ctx, 'yuan', cx, cy, size, { t, mood, bark, crumbs: ['white'], tail: Math.sin(t * (p < 2 ? 11 : 3.2)) * (p < 2 ? 0.9 : 0.35), tailAmp: 0.22, look })
    // 舉牌
    ctx.save(); ctx.translate(cx, by); ctx.rotate(sway * 0.012 - 0.02)
    ctx.fillStyle = '#2a2025'; board(ctx, -bw / 2 - 5, -5, bw + 10, bh + 14); ctx.fillStyle = '#2f3a3a'; board(ctx, -bw / 2, 0, bw, bh)
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.strokeRect(-bw / 2 + 9, 9, bw - 18, bh - 18)
    fatText(ctx, '不是我汪', 0, bh * 0.53, bh * 0.62, { fill: '#ffcf24', stroke: '#2a2025', drop: '#e23b3b', wobble: 1, maxW: bw * 0.86 })
    // 兩隻前腳搭在牌子上緣
    for (const s of [-1, 1]) { ctx.save(); ctx.translate(s * bw * 0.36, 1); ctx.fillStyle = '#f4efe6'; ctx.strokeStyle = '#2a2025'; ctx.lineWidth = 3.5; const r = size * 0.085
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.15, r, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.lineWidth = 2.5; for (const k of [-0.35, 0.35]) { ctx.beginPath(); ctx.moveTo(k * r, r * 0.9); ctx.lineTo(k * r, r * 0.35); ctx.stroke() } ctx.restore() }
    ctx.restore(); void wide
  }
}
function board(ctx, x, y, w, h) { ctx.beginPath(); const r = 10; ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.fill() }

// 只問需要的：開房間問名字；加入問房號＋名字；從邀請連結來只問名字
export function nameSheet(app, kind, code) {
  const needCode = kind === 'join' && !code
  const name = h('input', { class: 'inp', id: 'nm', maxlength: 8, autocomplete: 'nickname', enterkeyhint: 'go', placeholder: '例如：小明', value: store.get('name', '') })
  const cd = h('input', { class: 'inp code', id: 'cd', maxlength: 6, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', inputmode: 'text', enterkeyhint: 'next', placeholder: '4 碼' })
  const err = h('p', { class: 'err', role: 'alert' })
  const go = btn(kind === 'host' ? '開房間' : '加入', async () => {
    const n = name.value.trim(); let c = code
    if (needCode) { c = normalizeCode(cd.value); if (!c) { err.textContent = '房號是 4 碼英文和數字，看一下朋友的畫面'; sfx('deny'); cd.focus(); return } }
    if (!n) { err.textContent = '先取個名字，朋友才知道是你'; sfx('deny'); name.focus(); return }
    store.set('name', n); err.textContent = ''; go.disabled = true; form.classList.add('busy'); st.textContent = kind === 'host' ? '正在開房間……' : '正在找房間……'
    const e = kind === 'host' ? await app.hostGame(n) : await app.joinGame(c, n)
    go.disabled = false; form.classList.remove('busy'); st.textContent = ''
    if (e) { err.textContent = e; sfx('deny') }
  }, { cls: 'big yellow', t: 'go', sfx: 'start' })
  const st = h('p', { class: 'busy-t', role: 'status' })
  const form = h('form', { class: 'nform', onsubmit: e => { e.preventDefault(); go.click() } },
    needCode ? [h('label', { for: 'cd' }, '房號'), cd] : null, h('label', { for: 'nm' }, '你的名字'), name, err, st, go)
  sheet(code ? `加入房間 ${code}` : kind === 'host' ? '開一個新房間' : '加入朋友的房間', form)
  setTimeout(() => (needCode ? cd : name).focus(), 60); void toast
}
