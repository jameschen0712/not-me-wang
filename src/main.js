// 進入點：決定現在該顯示哪個畫面、把聲音與震動接上、處理斷線提示
import { RULES, ROOMS, dogById, VERSION } from './data.js'
import { lastRoom, normalizeCode } from './ui/deps.js'
import { h, btn, store, still, quality, freeCanvases, toast, sheet, closeSheet, dropSheet, markScreen, sheetFrame, hasSheet, text, cls } from './ui/dom.js'
import { sfx, barkSound, music, unlock, volume, setSecret, log } from './ui/sfx.js'
import { mic } from './ui/mic.js'
import { HostSession, GuestSession } from './ui/session.js'
import { Home, nameSheet } from './ui/home.js'
import { Lobby } from './ui/lobby.js'
import { Howto } from './ui/howto.js'
import { House } from './ui/house.js'
import { Office } from './ui/office.js'
import { Intro, Waiting, Late } from './ui/intro.js'
import { Pick } from './ui/pick.js'
import { Court } from './ui/court.js'
import { Truth } from './ui/truth.js'
import { Gavel } from './ui/gavel.js'
import { Score, Final } from './ui/score.js'
import { setupPhone, wake, awake, guardBack, checkFresh, reload, inApp, BROWSER } from './ui/compat.js'
import { BUILD } from './net/protocol.js'

const params = new URLSearchParams(location.search)
const root = document.getElementById('app')

const app = {
  session: null, screen: null, key: '', t: 0, voices: {}, shakeK: 0, set: { sfx: true, music: true, shake: true, ...store.get('set', {}) },

  show(key, make) {
    if (this.key === key) return; const old = this.screen; this.screen = null
    try { old && old.destroy && old.destroy() } catch (e) { console.error(e) }
    dropSheet(); markScreen(); this.key = key
    try { this.screen = make() } catch (e) { this.screen = null; this.trouble(e, true); return }
    this.root2.replaceChildren(this.screen.el); this.root2.scrollTop = 0; freeCanvases(old && old.el)
  },
  // ── 出錯時 ──：先重開同一個畫面；還是不行就給一張說明，遊戲進到下一段會自己接回來。房間從頭到尾都不關
  trouble(e, hard) {
    const now = performance.now(); if (this.err !== String(e)) { this.err = String(e); console.error(e) }
    if (!hard && now - (this.errAt || 0) > 1500) { this.errAt = now; this.errN = 0 } if (!hard && ++this.errN < 20) return
    this.errN = 0; this.errAt = 0; const s = this.session, key = this.key
    if (!hard && this.fixed !== key) { this.fixed = key; this.key = ''; if (s && s.lobby) this.route(true); else this.home(); return }
    if (key === 'home' && hard) return
    this.gavel.stop(); this.screen = { el: h('div', { class: 'oops' }, h('h2', null, '畫面打結了'), h('p', null, s ? '遊戲還在繼續，下一個階段會自己接回來。' : '重新整理就會好。'),
      s && s.host && s.view ? btn('帶大家回大廳', () => { this.fixed = ''; s.toLobby() }, { cls: 'big yellow', t: 'oops-lobby' }) : btn(s && !s.host ? '重新整理，回到房間' : '重新整理', () => { window.__leaving = true; reload() }, { cls: 'big yellow', t: 'oops-reload' }),
      btn('回首頁', () => this.home(), { cls: 'white', t: 'oops-home' })) }
    this.root2.replaceChildren(this.screen.el)
  },
  home(msg, title) { closeSheet(); this.gavel.stop(); this.drop(); this.show('home' + Math.random(), () => new Home(this)); music('lobby'); if (msg) sheet(title || '回到首頁了', h('div', { class: 'msg' }, h('p', null, msg), btn('知道了', closeSheet, { cls: 'big yellow', t: 'ok' }))) },
  drop() { if (this.session) { const s = this.session; this.session = null; s.on({}); s.close() } mic.disable(); this.net(null); wake(false) },

  // ── 開始一場 ──
  attach(s) {
    this.session = s
    s.on({ trouble: e => this.trouble(e), sorry: () => toast('這場出了問題，先回到大廳，再按一次開始就好', 5000), lobby: () => this.route(), view: () => this.route(), event: e => this.event(e), yap: e => this.heard(e), hush: n => { mic.v && mic.v.forget && mic.v.forget(n); const u = this.voices[s.me]; if (u) u.at = -99 }, start: () => { this.fresh = true; wake(true) }, tolobby: () => { this.key = ''; this.route() },
      net: (st, why) => this.netState(st, why), full: () => this.home('這個房間已經 6 個人了，換一間或請房主再開一間。', '房間滿了') })
  },
  async hostGame(name) { this.netFail = false; const s = new HostSession({ name, dog: store.get('dog'), online: true }); try { await s.open() } catch (e) { return netText(e, 'host') } this.attach(s); this.enter(); return null },
  async joinGame(code, name) { this.netFail = false; const s = new GuestSession({ code, name }); this.attach(s); try { await s.open() } catch (e) { this.session = null; return netText(e, 'join') } const t0 = performance.now(); while (!s.lobby && !s.ended && performance.now() - t0 < 8000) await new Promise(r => setTimeout(r, 50))
    if (!s.lobby) { s.close(); this.session = null; return '連上了，但房主沒有回應。請房主把遊戲畫面打開再試一次。' } history.replaceState(null, '', keepPeer()); if (s.odd) toast('你和房主的網頁不是同一版。玩起來怪怪的話，兩邊都重新整理', 6000); this.enter(); return null },
  solo() { const s = new HostSession({ name: store.get('name', '') || '我', dog: store.get('dog'), online: false }); s.addBot(true); s.addBot(true); s.addBot(true); this.attach(s); this.enter() },
  // 第一次玩先看三頁說明，再進大廳
  enter() { closeSheet(); music('lobby'); guardBack(true); if (!this.session.lobby.solo) wake(true); if (store.get('seen') || this.session.view) return this.route(true); this.show('howto', () => new Howto(this, () => { this.key = ''; this.route(true) })) },
  howto() { this.show('howto', () => new Howto(this, () => this.home())) },

  route(force) {
    const s = this.session; if (!s || !s.lobby || (this.key === 'howto' && !force && !s.view)) return
    const v = s.view, me = s.player(s.me); if (me && me.dog) store.set('dog', me.dog)
    if (!v) { if (s.lobby.playing && me && me.wait) return this.show('late', () => new Late(this)); if (s.lobby.playing) return; this.show('lobby', () => new Lobby(this)); this.screen.lobby && this.screen.lobby(s.lobby); return }
    const own = v.me.role === 'owner', p = v.phase, r = v.round + (own ? 'o' : 'd')
    const [key, C] = p === 'leave' ? ['intro', Intro] : p === 'mischief' || (p === 'keys' && v.mode === 'full') ? (own ? ['office', Office] : ['house', House]) : p === 'pick' || p === 'keys' ? (own ? ['waiting', Waiting] : ['pick', Pick])
      : p === 'interrogate' || p === 'verdict' ? ['court', Court] : p === 'truth' ? ['truth', Truth] : p === 'score' ? ['score', Score] : ['final', Final]
    // 判決出來：先敲木槌（房主那邊會等它敲完才開始播真相）
    if (p === 'truth' && this._ph === 'interrogate' + v.round && v.truth && v.truth.items.length) this.gavel.start(this.t); else if (p !== 'truth') this.gavel.stop()
    this.show(key + r + (p === 'final' ? s.nGame || 0 : ''), () => new C(this))
    if (this._ph !== p + v.round) { this._ph = p + v.round; dropSheet(); this.tune = { leave: 'lobby', mischief: 'mischief', pick: 'mischief', keys: 'mischief', interrogate: 'interrogate', verdict: 'interrogate', truth: 'truth', score: 'lobby', final: 'lobby' }[p]; this.rate = p === 'keys' ? 1.35 : 1; music(this.tune, { rate: this.rate }); if (p === 'verdict') sfx('bell') }
    if (['mischief', 'pick', 'interrogate', 'verdict'].includes(p)) { const r = v.left < 10 ? 1.35 : 1; if (r !== this.rate) { this.rate = r; music(this.tune, { rate: r }) } }
  },
  event(e) {
    if (e.e === 'bark') this.heard(e); if (this.screen && this.screen.event) this.screen.event(e, this)
  },
  // ── 叫聲 ──
  heard(e) {
    const s = this.session, v = s.view, me = e.id === s.me, now = this.t; if (me && now - (this.mine || -9) < 0.9) return   // 自己剛叫過，已經播了
    this.voices[e.id] = { at: now, loud: e.loud, pitch: e.pitch, dur: Math.max(0.18, e.dur) }
    const p = (v ? v.players : s.lobby.players).find(q => q.id === e.id), L = s.player(e.id); if (!p) return
    if (s.lobby.together && L && L.mic && !p.bot) return                                                // 坐在一起：真人的聲音已經聽得到
    barkSound(p.dog, { loud: e.loud, pitch: e.pitch, dur: e.dur, pan: e.room != null && !s.lobby.together ? (e.room - 1) * 0.5 : 0 })
  },
  // o.played：聲音已經從這支手機播過了（按住汪鍵時），只要送出去
  bark(b, o = {}) { const s = this.session; if (!s) return; if (b.loud == null) return; this.mine = this.t; this.voices[s.me] = { at: this.t - (o.played ? b.dur : 0), ...b, dur: Math.max(0.18, b.dur) }; const p = s.player(s.me); if (p && !o.played && !(s.lobby.together && b.snr != null)) barkSound(p.dog, b); s.bark(b) },
  testBark() { this.bark({ loud: 0.7, pitch: 0.35 + Math.random() * 0.35, dur: 0.3 }) },
  voiceOf(id) { const u = this.voices[id]; if (!u) return { at: -99, loud: 0, pitch: 0.5, b: 0 }; const k = (this.t - u.at) / u.dur; u.b = k >= 0 && k < 1 ? Math.min(1, 0.45 + u.loud * 0.6) * Math.sin(Math.min(1, k * 1.05) * Math.PI) ** 0.5 : 0; return u },

  // ── 震動 ──
  shake(n) { if (this.set.shake && !still()) this.shakeK = Math.max(this.shakeK, n) },
  buzz(ms) { if (this.set.shake) try { navigator.vibrate && navigator.vibrate(ms) } catch { /* 有些手機沒有 */ } },

  settings() {
    const row = (k, name, sub) => { const b = h('button', { type: 'button', class: 'switch' + (this.set[k] ? ' on' : ''), role: 'switch', 'aria-checked': String(this.set[k]), 'data-t': 'set-' + k, onclick: () => { this.set[k] = !this.set[k]; store.set('set', this.set); b.classList.toggle('on', this.set[k]); b.setAttribute('aria-checked', String(this.set[k])); applyVolume(); sfx('tap') } }, h('i'), h('span', null, h('b', null, name), sub ? h('small', null, sub) : null)); return b }
    const micB = btn(mic.status === 'on' ? '關掉麥克風' : '打開麥克風', () => { mic.toggle(); closeSheet() }, { cls: 'white', icon: 'mic', t: 'set-mic' })
    sheet('設定', h('div', { class: 'setl' }, row('mute', '我的手機不出聲', '麥克風照常能用'), row('sfx', '音效和狗叫'), row('music', '背景音樂'), row('shake', '畫面震動'), this.session ? micB : null, this.session ? btn('離開房間', () => this.leaveAsk(), { cls: 'ghost', t: 'set-leave' }) : null, h('small', { class: 'ver' }, `版本 ${VERSION}・${BUILD}`)))
  },
  leaveAsk() { const s = this.session, solo = s && s.lobby && s.lobby.solo; if (solo && !s.view) return this.home(); const over = s && (!s.view || s.view.phase === 'final'); markScreen(); sheet(s && s.host && !solo ? '離開的話，房間會關掉' : '要離開嗎？', h('div', { class: 'msg' }, h('p', null, s && s.host && !solo ? '大家會一起回到首頁。' : solo ? '這場試玩不會保留。' : over ? '之後想玩，再點一次邀請連結。' : '你的狗會交給電腦繼續玩。'), btn('離開', () => this.home(), { cls: 'big red', t: 'leave-yes', guard: true }), btn('留下來', closeSheet, { cls: 'white', t: 'leave-no' })), { keep: true }) },

  // ── 連線狀況 ──
  net(msg) { cls(this.bar, 'on', !!msg); if (msg) text(this.bar, msg) },
  netState(st, why) {
    if (st === 'retry') this.net('斷線了，正在接回去……'); else if (st === 'hostretry') this.net('新朋友暫時進不來，正在重新接上……'); else if (st === 'open') this.net(null)
    else if (st === 'lost') { const m = { closed: ['房主離開了，這個房間已經關掉。', '這場結束了'], kicked: ['房主把你請出房間了。', '離開房間了'], replaced: ['你在另一個分頁打開了同一個房間，這邊先停下來。', '換到另一個分頁了'], gone: ['一直接不回房間。確認網路後，用同一個房號再加入一次。', '連線斷了'] }[why] || ['連線斷了，用同一個房號再加入一次。', '連線斷了']; this.home(m[0], m[1]) }
  },
}
function netText(e, kind) {
  const c = e && e.code; app.netFail = !['notfound', 'full'].includes(c)
  if (c === 'version') return e.detail === 'me' ? '你的網頁是舊版的。重新整理一次再加入。' : '房主的網頁是舊版的。請房主重新整理，再開一間新的。'
  if (c === 'unsupported') return inApp ? `這個 App 裡不能連線。用 ${BROWSER} 打開這個網址就可以。` : '這個瀏覽器不能連線。換成最新的 Safari 或 Chrome 再試。'
  if (c === 'notfound') return '找不到這個房間。房號可能打錯，或房主已經關掉了。'
  if (c === 'full') return e.detail === 'playing' ? '這間正在玩，等他們玩完再加入。' : '這個房間已經滿了，最多 6 個人。'
  // 房號對、房主也在，但兩支手機的網路互相擋住：最有效的是大家連同一個 Wi-Fi
  if (kind === 'join' && (c === 'timeout' && e.detail === 'direct' || c === 'network' && e.detail === 'closed')) return '找到房間了，但兩邊的網路接不起來。大家連同一個 Wi-Fi 最穩；連不上就請房主開熱點給大家。'
  if (c === 'timeout') return '連不到配對伺服器。公司或學校的網路可能擋住了，關掉 Wi-Fi 改用行動網路再試。'
  if (c === 'network') return navigator.onLine === false ? '手機現在沒有網路。連上網路後再按一次。' : '配對伺服器沒有回應。等一下再按一次，或換個網路試試。'
  return kind === 'join' ? '加入失敗，再按一次試試。' : '開不了房間，再按一次試試。'
}
function keepPeer() { const p = new URLSearchParams(); for (const k of ['peer', 'test']) if (params.get(k)) p.set(k, params.get(k)); const s = p.toString(); return location.pathname + (s ? '?' + s : '') }
function applyVolume() { const on = !app.set.mute; volume({ sfx: on && app.set.sfx ? 1 : 0, music: on && app.set.music ? 1 : 0 }) }

// ── 起動 ──
app.root2 = h('div', { class: 'view' }); app.bar = h('div', { class: 'netbar', role: 'status' }); app.gavel = new Gavel(app); root.replaceChildren(app.root2, app.gavel.cv, app.bar)
app.session = null; mic.onbark = b => { const s = app.session, v = s && s.view; if (!s) return; if (v && v.me.role === 'owner' && v.phase !== 'final') { if (s.lobby.together) s.refer(b); return } app.bark(b) }
setSecret(() => { const s = app.session, v = s && s.view; return !!(v && s.lobby.together && v.me.role === 'dog' && ['mischief', 'pick', 'keys'].includes(v.phase)) }, p => app.buzz(p))
mic.onchange = st => { const s = app.session; if (s) s.mic(st === 'on'); if (['denied', 'none', 'unsupported'].includes(st) && app.key !== 'lobby') toast('麥克風打不開，用畫面上的「汪」也能玩', 3500) }
addEventListener('pointerdown', () => { unlock(); applyVolume() }, { capture: true }); addEventListener('keydown', () => unlock(), { once: true })
setupPhone({ askLeave: () => { const s = app.session; if (!s || !s.lobby) return false; app.leaveAsk(); return !!app.session } })
document.addEventListener('visibilitychange', () => { const s = app.session; if (!s) return; if (document.visibilityState === 'visible') { if (s.host && s.online && s.view && app.awayAt && Date.now() - app.awayAt > 2500) toast('你是房主，切走的時候大家都會卡住', 4000) } else app.awayAt = Date.now() })
addEventListener('beforeunload', e => { const s = app.session; if (s && s.host && s.online && s.lobby.players.some(p => !p.bot && p.on && p.id !== s.me) && !window.__test && !window.__leaving) { e.preventDefault(); e.returnValue = '' } })

let last = performance.now()
// 自動降畫質：畫一格太久、或每秒連 22 格都不到，持續一陣子就降一級。只降不升，才不會忽清楚忽模糊。
// iPhone 低耗電模式本來就只給 30 格，所以門檻放在 45 毫秒，不會誤判。
const pace = { gap: 16, work: 4, at: 0, off: false }
function slowCheck(gap, work, now) {
  if (pace.off) return
  const rest = () => { pace.at = now; pace.gap = 16; pace.work = 4 }
  if (app.key !== pace.key || gap > 1000 || document.visibilityState === 'hidden') { pace.key = app.key; return rest() }   // 剛換畫面在準備圖、剛從背景回來，先不算
  if (now - pace.at < 1200) return
  const k = 1 - Math.exp(-gap / 900); pace.gap += (gap - pace.gap) * k; pace.work += (work - pace.work) * k
  if (quality.level < 2 && (pace.gap > 45 || pace.work > 20)) { quality.level++; rest(); pace.at += 3000; console.info('手機有點吃力，畫質降到', quality.level) }
}
function frame(now) {
  requestAnimationFrame(frame); const gap = now - last; if (quality.level > 1 && gap < 25) return   // 最低畫質：每秒 30 格就好，畫布沒清所以不會閃
  const dt = Math.min(0.1, Math.max(0, gap / 1000)), t0 = performance.now(); last = now; app.t += dt
  try { if (app.screen && app.screen.frame && !app.gavel.busy(app.t)) app.screen.frame(app.t, dt); sheetFrame(app.t, dt); app.gavel.frame(app.t) } catch (e) { app.trouble(e) }
  slowCheck(gap, performance.now() - t0, now)
  if (app.shakeK > 0.3) { app.shakeK *= Math.exp(-dt * 9); const a = app.shakeK; app.root2.style.transform = `translate(${(Math.random() - 0.5) * a}px,${(Math.random() - 0.5) * a}px)` } else if (app.shakeK) { app.shakeK = 0; app.root2.style.transform = '' }
  const s = app.session; if (s && s.silent && s.state === 'open') { const q = s.silent(); if (q > 2.5) { app.net('房主的畫面停住了，等他回來……'); app._sil = true } else if (app._sil) { app._sil = false; app.net(null) } }
}
if (params.get('test') === '1') pace.off = params.get('slow') !== '1'
if (params.get('test') === '1') window.__test = { quality, awake, pace, app, mic, log, get session() { return app.session }, get view() { return app.session && app.session.view }, send: m => app.session.send(m), speed: x => { if (app.session) app.session.speed = x }, seen: () => store.set('seen', 1) }

const code = normalizeCode(params.get('room') || ''), prev = lastRoom()
app.home()
if (prev && prev.code && (!code || prev.code === code)) { toast('正在回到剛剛的房間……', 6000); app.joinGame(prev.code, prev.name).then(e => { if (!e) toast('回到房間了', 1200); if (e && code) nameSheet(app, 'join', code); else if (e) toast('剛剛的房間已經結束了') }) }
else if (code) nameSheet(app, 'join', code)
else if (params.get('room')) toast('邀請連結的房號不對，請朋友再傳一次', 4000)
if (params.get('u')) history.replaceState(null, '', (() => { const u = new URL(location.href); u.searchParams.delete('u'); return u })())
checkFresh(params, () => { const a = document.activeElement; return !app.session && !(a && a.tagName === 'INPUT' && a.value !== a.defaultValue) && !document.querySelector('.nform.busy') })
requestAnimationFrame(frame); void RULES; void ROOMS; void dogById; void hasSheet
