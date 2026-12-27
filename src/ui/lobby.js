// 大廳：房號、邀請、選狗、試叫、開始
import { h, btn, canvas, begin, clear, text, cls, css, toast, sheet, icon } from './dom.js'
import { DOGS, RULES, dogById } from '../data.js'
import { drawDogFace } from './deps.js'
import { drawQR } from './qr.js'
import { mic, MIC_TEXT } from './mic.js'
import { sfx } from './sfx.js'
import { external, inApp, isIOS, BROWSER } from './compat.js'

export class Lobby {
  constructor(app) {
    this.app = app; const s = app.session, host = s.host; this.solo = s.lobby.solo
    this.dogs = DOGS.map(d => {
      const cv = canvas('dog-cv'), who = h('span', { class: 'dog-who' })
      const b = h('button', { type: 'button', class: 'dog', 'data-t': 'dog-' + d.id, 'aria-label': `選${d.name}`, onclick: () => this.pick(d) }, cv, h('b', null, d.name), who)
      return { d, cv, who, b }
    })
    this.trait = h('p', { class: 'trait' })
    this.micB = btn('開麥克風', () => { mic.toggle() }, { cls: 'white micb', icon: 'mic', t: 'mic' })
    this.meter = h('i'); this.micT = h('p', { class: 'mic-t' })
    this.count = h('p', { class: 'count' }); this.list = h('div', { class: 'plist' })
    this.startB = btn('開始', () => this.start(), { cls: 'big yellow', t: 'start', sfx: 'bell', guard: true })
    this.modeB = [['quick', '快玩', '約 7 分鐘'], ['full', '完整版', '約 10 分鐘']].map(([k, a, b]) => {
      const x = h('button', { type: 'button', class: 'seg-b', 'data-t': 'mode-' + k, onclick: () => { sfx('tap'); host ? s.set('mode', k) : toast('只有房主可以改玩法') } }, h('b', null, a), h('small', null, b)); return [k, x]
    })
    // 坐在一起：偷咬的手機不出聲（不然主人聽得出是誰），朋友對麥克風叫的聲音也不重播
    this.sitB = [[true, '坐在一起'], [false, '各自在家']].map(([k, a]) => [k, h('button', { type: 'button', class: 'seg-b', 'data-t': 'sit-' + (k ? 'together' : 'apart'), onclick: () => { sfx('tap'); host ? s.set('together', k) : toast('只有房主可以改') } }, h('b', null, a))]); this.sitT = h('p', { class: 'sit-t' })
    this.tog = h('div', { class: 'sit' }, h('div', { class: 'seg', role: 'group', 'aria-label': '怎麼玩' }, this.sitB.map(x => x[1])), this.sitT)
    const top = this.solo
      ? h('header', { class: 'lob-top solo' }, h('h1', null, '自己先試玩'), h('p', null, '電腦會當你的狗友和主人'))
      : h('header', { class: 'lob-top' }, h('div', { class: 'room' }, h('span', null, '房號'), h('strong', { class: 'code', 'data-t': 'code' }, s.lobby.code || s.code)),
        this.tog, h('div', { class: 'inv' }, btn('複製邀請連結', () => this.copy(), { cls: 'white', t: 'copy', icon: 'link' }), btn('QR code', () => this.qr(), { cls: 'white', t: 'qr' })))
    this.el = h('div', { class: 'lobby' + (this.solo ? ' is-solo' : '') },
      h('div', { class: 'lob-bar' }, btn('離開', () => app.leaveAsk(), { cls: 'mini ghost', t: 'leave' }), btn('', () => app.settings(), { cls: 'gear', aria: '設定', icon: 'settings', t: 'gear' })),
      h('div', { class: 'lob-main' }, top,
        h('section', { class: 'sec pick-dog' }, h('h2', null, '選你的狗'), h('div', { class: 'dogs' }, this.dogs.map(x => x.b)), this.trait,
          h('div', { class: 'mic-row' }, this.micB, h('div', { class: 'meter', 'aria-hidden': 'true' }, this.meter)), this.micT,
          isIOS ? h('p', { class: 'mic-t mute' }, '沒有聲音的話，看一下 iPhone 側邊的靜音鍵') : null),
        h('section', { class: 'sec who' }, h('h2', null, this.count), this.list)),
      h('footer', { class: 'lob-foot' }, h('div', { class: 'seg', role: 'group', 'aria-label': '玩法' }, this.modeB.map(x => x[1])), this.startB))
    this.lobby(s.lobby)
  }
  link() { const u = new URL(location.href); const peer = u.searchParams.get('peer'); u.search = ''; u.hash = ''; u.searchParams.set('room', this.app.session.lobby.code); if (peer) u.searchParams.set('peer', peer); return external(u).toString() }
  async copy() {
    const s = this.link(), ok = '連結複製好了，貼給朋友'
    try { await navigator.clipboard.writeText(s); toast(ok); return } catch { /* 改用舊方法 */ }
    const i = h('input', { value: s, class: 'offscreen' }); document.body.append(i); i.select(); let done = false
    try { done = document.execCommand('copy') } catch { /* 不行就給他自己複製 */ } i.remove()
    if (done) toast(ok); else sheet('把這個連結傳給朋友', h('p', { class: 'linktext' }, s))
  }
  qr() {
    const c = canvas('qr'); let done = false
    sheet('讓朋友用手機相機掃', h('div', { class: 'qr-wrap' }, c, h('strong', { class: 'code' }, this.app.session.lobby.code)), { frame: () => { if (done) return; const g = begin(c); if (g) { drawQR(g.ctx, this.link(), 0, 0, Math.min(g.w, g.h)); done = true } } })
  }
  pick(d) {
    const L = this.L, o = L.players.find(p => p.dog === d.id), s = this.app.session
    if (o && o.id === s.me) return this.app.testBark()
    if (o && !o.bot) { sfx('deny'); return toast(`${d.name}被${o.name}選走了`) }
    sfx('grab'); s.pickDog(d.id)
  }
  start() {
    const s = this.app.session, n = RULES.minPlayers - s.lobby.players.filter(p => p.on || p.bot).length
    if (!s.host) return
    if (n > 0) for (let i = 0; i < n; i++) s.addBot()
    s.start()
  }
  lobby(L) {
    this.L = L; const s = this.app.session, me = L.players.find(p => p.id === s.me), live = L.players.filter(p => p.bot || p.on), n = live.length, need = RULES.minPlayers - n
    for (const x of this.dogs) {
      const p = L.players.find(q => q.dog === x.d.id); x.p = p
      cls(x.b, 'mine', p && p.id === s.me); cls(x.b, 'taken', p && p.id !== s.me); text(x.who, p ? (p.id === s.me ? '你' : p.name) : '')
      x.b.setAttribute('aria-pressed', String(!!(p && p.id === s.me)))
    }
    if (me) text(this.trait, `${dogById[me.dog].name}：${dogById[me.dog].trait}`)
    text(this.count, `玩家 ${n} 人`)
    const canBot = s.host && L.players.length < RULES.maxPlayers
    clear(this.list, L.players.map(p => h('div', { class: 'pl' + (p.on || p.bot ? '' : ' off'), style: { '--c': dogById[p.dog] ? dogById[p.dog].color : '#ccc' } },
      h('b', null, p.name), h('small', null, [p.id === L.hostId && !L.solo ? '房主' : null, p.id === s.me ? '你' : null, p.bot ? '電腦' : null, !p.bot && !p.on ? '斷線中' : null].filter(Boolean).join('、') || dogById[p.dog].name),
      p.mic ? h('span', { class: 'pl-mic', title: '麥克風開著' }, icon('mic')) : null,
      p.bot && s.host ? h('button', { type: 'button', class: 'x', 'aria-label': `移除${p.name}`, 'data-t': 'rmbot', onclick: () => { sfx('drop'); s.removeBot(p.id) } }, '移除') : null)),
    canBot ? h('button', { type: 'button', class: 'pl add', 'data-t': 'addbot', onclick: () => { sfx('grab'); s.addBot() } }, '補一個電腦玩家') : null)
    const N = Math.min(3, Math.max(0, L.players.length - 3)), MIN = { quick: [5, 7, 9, 11], full: [7, 9, 11, 13] }   // 人越多局數越多
    for (const [k, b] of this.modeB) { text(b.lastChild, `約 ${MIN[k][N]} 分鐘`); cls(b, 'on', L.mode === k); b.setAttribute('aria-pressed', String(L.mode === k)) }
    for (const [k, b] of this.sitB) { const on = !!L.together === k; cls(b, 'on', on); cls(b, 'fixed', !s.host); b.setAttribute('aria-pressed', String(on)) }
    text(this.sitT, L.together ? '偷咬東西時手機不會出聲，只會震動' : '每支手機都會播出所有聲音')
    const lb = this.startB.querySelector('.lb')
    if (s.host) { text(lb, need > 0 ? `還差 ${need} 人，補電腦開始` : '開始'); this.startB.disabled = false }
    else { text(lb, L.playing ? '這場結束就換你加入' : '等房主按開始'); this.startB.disabled = true }
  }
  frame(t) {
    this.t = t; const app = this.app
    text(this.micT, inApp && ['denied', 'none', 'unsupported'].includes(mic.status) ? `這個 App 裡打不開麥克風，用 ${BROWSER} 開就可以。按鈕叫也能玩` : MIC_TEXT[mic.status]); cls(this.micB, 'on', mic.status === 'on'); text(this.micB.querySelector('.lb'), mic.status === 'on' ? '關麥克風' : mic.status === 'asking' ? '等你允許' : '開麥克風')
    css(this.meter, '--v', String(Math.round(Math.min(1, mic.level) * 50) / 50))
    for (const x of this.dogs) { const g = begin(x.cv); if (!g) continue
      const v = x.p && app.voiceOf(x.p.id), mine = x.p && x.p.id === app.session.me
      drawDogFace(g.ctx, x.d.id, g.w / 2, g.h * 0.54, Math.min(g.w, g.h) * 0.86, { t: t + x.d.name.length, mood: v && v.b > 0 ? 'bark' : mine ? 'smug' : 'neutral', bark: v ? v.b : 0, tail: Math.sin(t * (mine ? 9 : 3)) * (mine ? 0.7 : 0.3), tailAmp: 0.22, look: { x: 0, y: 0 } }) }
  }
}
