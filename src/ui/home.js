// 首頁：主人不在家，客廳被咬爛，六隻狗排排坐裝無辜。點狗會叫。
import { h, btn, canvas, begin, store, toast, sheet, still, clamp } from './dom.js'
import { normalizeCode } from './deps.js'
import { drawHomeScene } from '../art/index.js'
import { sfx, barkSound } from './sfx.js'
import { appTip } from './compat.js'

// 直式：大圖鋪滿、按鈕疊在下方地板上；寬螢幕沿用 style.css 的右側面板
const CSS = `@media not all and (min-aspect-ratio: 1/1) {
  .home-s2 .hero { position: absolute; inset: 0; width: 100%; height: 100%; }
  .home-s2 .home-b { position: relative; margin-top: auto; border-top: 0; background: none; gap: 12px; }
  .home-s2 .tagline { justify-self: center; padding: 6px 14px; border: 3px solid var(--ink); background: var(--paper); font-size: 16px; text-align: center; }
  .home-s2 .home-s { margin: 0; border: 3px solid var(--ink); background: var(--paper); }
}`
// 每隻狗被點到的反應：[表情, 叫多久, 音高]
const REACT = { yuan: ['sad', 0.45, 0.62], mochi: ['shock', 0.3, 0.55], awoo: ['innocent', 1, 0.5], chili: ['angry', 0.28, 0.66], sugar: ['smug', 0.35, 0.4], dou: ['angry', 0.35, 0.55] }

export class Home {
  constructor(app) {
    this.app = app; this.t = 0; this.look = { x: 0, y: 0 }; this.hits = {}; this.last = null; this.dogs = []
    this.calm = still(); this.at = -9; this.n = 0; this.avg = 0; this.half = false
    this.cv = canvas('hero', { role: 'img', 'aria-label': '不是我汪。客廳被咬得亂七八糟，六隻狗排排坐裝無辜' })
    this.cv.addEventListener('pointerdown', e => this.poke(e))
    this.panel = h('div', { class: 'home-b' },
      h('p', { class: 'tagline' }, '狗狗咬壞家裡，主人回來抓兇手。叫朋友用手機一起玩。'),
      btn('開房間', () => this.name('host'), { cls: 'big yellow', t: 'host', sfx: 'bell' }),
      btn('加入房間', () => this.name('join'), { cls: 'big white', t: 'join' }),
      h('div', { class: 'home-s' },
        btn('自己先試玩', () => app.solo(), { cls: 'text', t: 'solo' }),
        btn('怎麼玩', () => app.howto(), { cls: 'text', t: 'howto' }),
        btn('設定', () => app.settings(), { cls: 'text', t: 'set' })))
    this.el = h('div', { class: 'home home-s2' }, h('style', null, CSS), this.cv, this.panel, appTip())
    this.el.addEventListener('pointermove', e => { this.look = { x: clamp(e.clientX / innerWidth * 2 - 1, -1, 1), y: clamp(e.clientY / innerHeight * 2 - 0.8, -1, 1) } })
  }
  name(kind, code) { nameSheet(this.app, kind, code) }
  // 點到哪隻就哪隻叫（前排優先）；點空地是冤冤被怪罪
  poke(e) {
    const d = this.dogs.find(q => Math.hypot(e.offsetX - q.x, e.offsetY - q.y) < q.r * 1.1), id = d ? d.id : 'yuan', [, dur, pitch] = REACT[id]
    this.hits[id] = this.t; this.last = { id, at: this.t }
    barkSound(id, { loud: 0.65, pitch: clamp(pitch + (Math.random() - 0.5) * 0.12), dur, pan: d ? clamp(d.x / (this.cv.clientWidth || 1) * 2 - 1, -1, 1) * 0.5 : 0 })
  }
  frame(t) {
    this.t = t; const now = performance.now(), gap = this.prev ? now - this.prev : 16; this.prev = now
    if (this.half && now - this.at < 30) return          // 太慢的裝置降到每秒 30 格；畫布不清，畫面照留
    const g = begin(this.cv); if (!g) return; this.at = now
    const { ctx, w, h: H } = g
    if (this.w !== w || this.H !== H || this.n % 40 === 0) { this.w = w; this.H = H; this.over = this.panel.offsetTop < H - 8 && this.panel.offsetWidth > w * 0.9; this.bottom = this.over ? H - this.panel.offsetTop : 0 }
    const bark = {}, moods = {}
    for (const id in this.hits) { const k = (t - this.hits[id]) / REACT[id][1]; if (k < 1) bark[id] = Math.sin(k * Math.PI) ** 0.6; else if (k > 6) delete this.hits[id] }
    // 有狗叫了：被點的那隻有反應，其他五隻立刻裝沒事
    if (this.last && t - this.last.at < 1.9) for (const id in REACT) moods[id] = id === this.last.id ? REACT[id][0] : 'away'
    this.dogs = drawHomeScene(ctx, w, H, { t: this.calm ? 1.3 : t, bottom: this.bottom, logo: true, look: this.look, bark, moods }).dogs
    // 量「這一格多久」：畫的時間與兩格的間隔取大的；前 20 格在做快取不算
    if (++this.n > 20 && !this.half && gap < 200) { this.avg += (Math.max(performance.now() - now, gap) - this.avg) * 0.08; if (this.n > 50 && this.avg > 20) this.half = true }
  }
}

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
    store.set('name', n); err.textContent = ''; alt.hidden = true; go.disabled = true; form.classList.add('busy'); st.textContent = kind === 'host' ? '正在開房間……' : '正在找房間，大約要幾秒……'
    const e = kind === 'host' ? await app.hostGame(n) : await app.joinGame(c, n)
    go.disabled = false; form.classList.remove('busy'); st.textContent = ''
    if (e) { err.textContent = e; sfx('deny'); alt.hidden = !app.netFail }
  }, { cls: 'big yellow', t: 'go', sfx: 'bell' })
  const st = h('p', { class: 'busy-t', role: 'status' }), alt = btn('先自己試玩', () => app.solo(), { cls: 'white', t: 'alt-solo' }); alt.hidden = true   // 連不上時的退路
  const form = h('form', { class: 'nform', onsubmit: e => { e.preventDefault(); go.click() } },
    needCode ? [h('label', { for: 'cd' }, '房號'), cd] : null, h('label', { for: 'nm' }, '你的名字'), name, err, st, go, alt, code ? appTip(code) : null)
  sheet(code ? `加入房間 ${code}` : kind === 'host' ? '開一個新房間' : '加入朋友的房間', form)
  setTimeout(() => (needCode ? cd : name).focus(), 60); void toast
}
