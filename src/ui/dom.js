// 畫面共用的小工具：建立元素、按鈕、畫布、提示、底部抽屜
import { sfx } from './sfx.js'
import { iconSVG } from './deps.js'

export function h(tag, props, ...kids) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue
    if (k === 'class') el.className = v
    else if (k === 'html') el.innerHTML = v
    else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b)
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else el.setAttribute(k, v === true ? '' : v)
  }
  add(el, kids)
  return el
}
function add(el, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue
    if (Array.isArray(k)) add(el, k)
    else el.append(k.nodeType ? k : document.createTextNode(k))
  }
}
export function clear(el, ...kids) { el.textContent = ''; add(el, kids); return el }
export function text(el, s) { if (el._t !== s) { el._t = s; el.textContent = s } }
export function cls(el, name, on) { on = !!on; if (el['_c' + name] !== on) { el['_c' + name] = on; el.classList.toggle(name, on) } }
export function css(el, k, v) { if (el['_s' + k] !== v) { el['_s' + k] = v; el.style.setProperty(k, v) } }

export function icon(name, color = 'currentColor', size) {
  const s = h('span', { class: 'ic', 'aria-hidden': 'true' })
  try { s.innerHTML = iconSVG(name, color) } catch { /* 沒有這個圖示就留白 */ }
  if (size) s.style.fontSize = size + 'px'
  return s
}

// 剛換畫面時，手指可能還在上一個畫面的節奏裡：o.guard 的按鈕 0.8 秒內不理會
let changed = -1e9
export const markScreen = () => { changed = performance.now() }
export const fresh = () => performance.now() - changed < 800
// 不等 click：第二根手指不會產生 click，壓著尾巴時也要能點別隻狗。鍵盤操作照樣走 click
export function press(el, fn) {
  el.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); fn(e) })
  el.addEventListener('click', e => { if (e.detail === 0) fn(e) })
  return el
}
// 所有按鈕都走這裡：按下有聲音、會往下沉
export function btn(label, onclick, o = {}) {
  const b = h('button', { type: 'button', class: 'btn ' + (o.cls || ''), 'aria-label': o.aria, 'data-t': o.t },
    o.icon ? icon(o.icon) : null, typeof label === 'string' ? h('span', { class: 'lb' }, label) : label)
  b.addEventListener('pointerdown', () => { if (!b.disabled) sfx(o.sfx || 'tap') })
  b.addEventListener('click', e => { if (b.disabled || (o.guard && fresh())) return; onclick && onclick(e) })
  return b
}

const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(es => {
  for (const e of es) { e.target._w = e.contentRect.width; e.target._h = e.contentRect.height }
}) : null
export function canvas(className, attrs) {
  const c = h('canvas', { class: className, ...attrs })
  ro && ro.observe(c)
  return c
}
// 畫質：0 正常、1 解析度降到 1.5、2 再降到 1.25 並且每秒只畫 30 格。手機跑不動時自動往下降（見 main.js）
export const quality = { level: 0 }
export const dprNow = () => Math.min(window.devicePixelRatio || 1, [2, 1.5, 1.25][quality.level])
// iPhone 的畫布記憶體有總量上限，換畫面時把舊畫布縮成 0，不等系統慢慢回收
const layers = new Set()
export function freeCanvases(el) {
  for (const l of layers) l.free(); layers.clear()
  if (el) for (const c of el.querySelectorAll('canvas')) { ro && ro.unobserve(c); c.width = c.height = 0 }
}
// 每格呼叫：依裝置像素調整大小、清空，回傳 {ctx,w,h}；還沒排版好就回傳 null
export function begin(c, keep) {
  const w = c._w ?? c.clientWidth, hh = c._h ?? c.clientHeight
  if (!w || !hh) return null
  const dpr = dprNow()
  const W = Math.round(w * dpr), H = Math.round(hh * dpr)
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
  const ctx = c._ctx || (c._ctx = c.getContext('2d'))
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (!keep) ctx.clearRect(0, 0, w, hh)
  return { ctx, w, h: hh, dpr }
}
// 不常變的背景先畫到離屏畫布
export class Layer {
  constructor(draw, every = 0) { this.draw = draw; this.every = every; this.key = null }
  paint(ctx, w, h, t, key = '') {
    const dpr = dprNow(); layers.add(this)
    const k = `${Math.round(w)}x${Math.round(h)}|${dpr}|${key}|${this.every ? Math.floor(t / this.every) : 0}`
    if (k !== this.key) {
      this.key = k
      const c = this.c || (this.c = document.createElement('canvas'))
      c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr))
      const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0)
      this.draw(x, w, h, t)
    }
    ctx.drawImage(this.c, 0, 0, w, h)
  }
  free() { this.key = null; if (this.c) { this.c.width = this.c.height = 0; this.c = null } }
}

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v
export const lerp = (a, b, k) => a + (b - a) * k
export const easeOut = t => 1 - (1 - clamp(t)) ** 3
export const back = t => { t = clamp(t); const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2 }

export const store = {
  get(k, d) { try { const v = localStorage.getItem('nmw.' + k); return v == null ? d : JSON.parse(v) } catch { return d } },
  set(k, v) { try { localStorage.setItem('nmw.' + k, JSON.stringify(v)) } catch { /* 無痕模式存不了就算了 */ } },
}

let toastEl, toastT
export function toast(msg, ms = 2600) {
  if (!toastEl) { toastEl = h('div', { class: 'toast', role: 'status' }); document.body.append(toastEl) }
  toastEl.textContent = msg; toastEl.classList.add('on')
  clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), ms)
}

// 底部抽屜（手機）／置中紙張（電腦）
let openSheet = null
export function sheet(title, body, o = {}) {
  closeSheet()
  const close = () => { if (openSheet && openSheet.wrap === wrap) { openSheet = null; wrap.remove(); o.onclose && o.onclose() } }
  const paper = h('section', { class: 'paper ' + (o.cls || ''), role: 'dialog', 'aria-label': title || '說明', tabindex: '-1' },
    title ? h('header', { class: 'paper-h' }, h('h2', null, title), o.lock ? null : btn('關掉', close, { cls: 'mini ghost', t: 'close' })) : null,
    h('div', { class: 'paper-b' }, body))
  const wrap = h('div', { class: 'sheet' }, h('div', { class: 'shade', onclick: () => o.lock || close() }), paper)
  document.getElementById('app').append(wrap)
  openSheet = { wrap, close, frame: o.frame, keep: o.keep }
  paper.focus({ preventScroll: true })
  return close
}
export function closeSheet() { openSheet && openSheet.close() }
// 換階段、開始問話時一律收起抽屜，不准蓋住遊戲；只有「確定要離開嗎」留著，不然按不到
export function dropSheet() { if (openSheet && !openSheet.keep) openSheet.close() }
export function sheetFrame(t, dt) { openSheet && openSheet.frame && openSheet.frame(t, dt) }
export const hasSheet = () => !!openSheet
