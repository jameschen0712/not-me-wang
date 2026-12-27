// 各家手機瀏覽器的眉角：App 內建瀏覽器、軟鍵盤、下拉重整、返回手勢、螢幕常亮、舊網頁。這裡的東西壞掉都不能影響遊戲。
import { h, btn, sheet, toast } from './dom.js'

const UA = navigator.userAgent || ''
export const isIOS = /iP(hone|ad|od)/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1)
const isAndroid = /Android/.test(UA)
/** 在哪個 App 的內建瀏覽器裡：line｜meta（FB、Messenger、IG、Threads）｜other｜null */
export const inApp = /\bLine\//i.test(UA) ? 'line' : /FBAN|FBAV|FB_IAB|FBIOS|Instagram|Messenger|Barcelona/.test(UA) ? 'meta' : /MicroMessenger|TikTok|musical_ly|BytedanceWebview|Twitter/.test(UA) || (isAndroid && /; wv\)/.test(UA)) ? 'other' : null
export const BROWSER = isIOS ? 'Safari' : 'Chrome'

/** 邀請連結：從 LINE 點開時直接用手機的瀏覽器開（LINE 官方參數，其他地方打開沒有作用） */
export function external(u) { u = new URL(u); u.searchParams.set('openExternalBrowser', '1'); return u }

/** 跳出 App 內建瀏覽器。跳不出去的（iPhone 的 IG、Messenger）只能教他自己按 */
export function escapeApp(code) {
  const u = new URL(location.href); u.hash = ''; if (code) u.searchParams.set('room', code)
  if (inApp === 'line') { location.href = external(u).toString(); return }
  if (isAndroid) { location.href = `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;action=android.intent.action.VIEW;end`; return }
  sheet(`用 ${BROWSER} 打開`, h('div', { class: 'msg' }, h('p', null, `點畫面角落的「⋯」或分享圖示，選「在瀏覽器中開啟」。`), h('p', { class: 'linktext' }, u.toString()),
    btn('複製網址', async () => { try { await navigator.clipboard.writeText(u.toString()); toast(`複製好了，貼到 ${BROWSER}`) } catch { toast('按住上面的網址就能複製') } }, { cls: 'big yellow', t: 'esc-copy' })))
}
/** 內建瀏覽器才會有的一行提示；一般瀏覽器回傳 null */
export function appTip(code) {
  return inApp ? h('div', { class: 'apptip' }, h('p', null, `用 ${BROWSER} 打開比較順，麥克風也比較不會被擋`), btn('換過去', () => escapeApp(code), { cls: 'mini white', t: 'escape' })) : null
}

/** 把做好的圖交給玩家：能分享就分享，不能就下載；App 內建瀏覽器兩種都常常沒反應，改成顯示出來讓他長按 */
export const canShare = file => { try { return matchMedia('(pointer: coarse)').matches && !!navigator.canShare && navigator.canShare({ files: [file] }) } catch { return false } }
export async function giveImage(file, { text, say = '圖片存好了' } = {}) {
  if (canShare(file)) { try { await navigator.share({ files: [file], title: '不是我汪', ...(text ? { text } : {}) }); return } catch (e) { if (e && e.name === 'AbortError') return } }
  if (inApp) {
    const src = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = () => r(''); f.readAsDataURL(file) })
    if (src) return void sheet('按住圖片，存到手機', h('img', { class: 'saveimg', src, alt: '按住就能存' }))
  }
  const u = URL.createObjectURL(file), a = h('a', { href: u, download: file.name }); document.body.append(a); a.click(); a.remove(); toast(say); setTimeout(() => URL.revokeObjectURL(u), 9000)
}

// ── 螢幕常亮 ──
// iPhone 的規定：第一次要在點擊當下申請，不然會被拒絕；切走再回來也會失效。所以記住「想要」，每次放開手指都補一次。
let want = false, lock = null, asking = false
async function hold() {
  if (!want || lock || asking || !navigator.wakeLock || document.visibilityState !== 'visible') return
  asking = true
  try { const l = await navigator.wakeLock.request('screen'); if (!want) l.release().catch(() => {}); else { lock = l; l.addEventListener('release', () => { if (lock === l) lock = null }) } } catch { /* 省電模式或舊手機不給 */ } finally { asking = false }
}
export function wake(on) { want = !!on; if (on) hold(); else if (lock) { const l = lock; lock = null; l.release().catch(() => {}) } }
export const awake = () => !!lock

// ── 觸控與鍵盤 ──
const SCROLL = '.paper, .lob-main, .fin-r, .home-b, .sc-f'
function setupTouch() {
  let y0 = 0, x0 = 0
  addEventListener('touchstart', e => { const t = e.touches[0]; if (t) { y0 = t.clientY; x0 = t.clientX }
    // 按住畫布會跳出放大鏡、手指從邊緣滑進來會變成「上一頁」：遊戲畫布都走 pointer 事件，擋掉不影響操作
    const el = e.target; if (!e.cancelable || !el || !el.closest || el.closest('input')) return
    if (el.closest('.bite, .barkpad, .tail-cv, .house .stage') || (el.tagName === 'CANVAS' && !el.closest('button, .paper, .lob-main'))) e.preventDefault()
  }, { passive: false })
  // 下拉重新整理（舊 iOS 不理 overscroll-behavior）：真的能捲的地方才放行，捲到頂還往下拉也擋
  addEventListener('touchmove', e => {
    if (!e.cancelable || e.touches.length > 1) return
    const el = e.target && e.target.closest ? e.target.closest(SCROLL) : null, t = e.touches[0], dy = t.clientY - y0
    if (e.target && e.target.tagName === 'INPUT') return
    if (!el || el.scrollHeight <= el.clientHeight + 1 || (el.scrollTop <= 0 && dy > 0 && dy > Math.abs(t.clientX - x0))) e.preventDefault()
  }, { passive: false })
  document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('dblclick', e => e.preventDefault())
}
// 軟鍵盤打開時，把抽屜頂到鍵盤上面；收起來時把被 iOS 推歪的畫面歸位
function setupKeyboard() {
  const vv = window.visualViewport, root = document.documentElement; if (!vv) return
  const fit = () => {
    const a = document.activeElement, typing = a && a.tagName === 'INPUT', kb = typing && vv.scale < 1.05 ? Math.max(0, Math.round(innerHeight - vv.offsetTop - vv.height)) : 0
    root.style.setProperty('--kb', (kb > 80 ? kb : 0) + 'px'); if (kb > 80) { const p = a.closest('.paper'); if (p) requestAnimationFrame(() => a.scrollIntoView({ block: 'nearest' })) }
  }
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); addEventListener('focusin', () => setTimeout(fit, 300))
  addEventListener('focusout', () => setTimeout(() => { const a = document.activeElement; if (!a || a.tagName !== 'INPUT') { root.style.setProperty('--kb', '0px'); scrollTo(0, 0) } }, 60))
}

// ── 返回手勢／返回鍵：在房間裡先問一聲，不要一滑就把整桌人踢掉 ──
let guarded = false
export function guardBack(on) { if (on && !guarded) { guarded = true; try { history.pushState({ nmw: 1 }, '') } catch { /* 沒關係 */ } } }
function setupBack(ask) { addEventListener('popstate', () => { if (!guarded) return; guarded = false; if (ask()) guardBack(true) }) }

export function setupPhone({ askLeave }) {
  for (const f of [setupTouch, setupKeyboard, () => setupBack(askLeave)]) try { f() } catch (e) { console.error(e) }
  for (const e of ['pointerup', 'touchend', 'click']) addEventListener(e, hold, { passive: true, capture: true })
  document.addEventListener('visibilitychange', hold)
}

// ── 舊網頁 ──
// GitHub Pages 會讓瀏覽器把首頁留 10 分鐘。剛打開就問一次有沒有新版，有就換過去（已經在玩、在打字就不打擾）。
export async function checkFresh(params, idle) {
  try {
    const mine = /app\.js\?v=(\w+)/.exec(document.querySelector('script[src*="app.js"]').getAttribute('src')), now = Date.now()
    if (!mine) return false
    const r = await fetch(`${location.pathname}?t=${now}`, { cache: 'no-store' }); if (!r.ok) return false
    const m = /app\.js\?v=(\w+)/.exec(await r.text())
    if (!m || m[1] === mine[1] || params.get('u') === m[1] || !idle() || Date.now() - now > 6000) return false
    reload(m[1]); return true
  } catch { return false }
}
/** 換一個網址重新載入，才不會又拿到瀏覽器留著的舊首頁 */
export function reload(tag = Date.now().toString(36)) { const u = new URL(location.href); u.searchParams.set('u', tag); location.replace(u) }
