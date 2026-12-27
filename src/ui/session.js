// 一場聚會：房主（含單人試玩）跑引擎；其他人只送輸入、收畫面。
// 兩種 Session 對畫面長得一樣：lobby、view、me、send()、on 回呼。
import { Game, hostRoom, joinRoom } from './deps.js'
import { DOGS, RULES } from '../data.js'
import { store } from './dom.js'
import { GAVEL } from './gavel.js'
import { createArbiter, createQuota } from '../net/crosstalk.js'

const BOT_NAMES = ['阿福', '來旺', '小虎', '多多', '旺財', '肉包', '布丁']
const SNAP = 1 / 14            // 對外送畫面的間隔（秒）
// 控制字元、換方向的字元會把別人的畫面弄亂；用 [...] 切才不會把表情符號切成一半
const cleanName = s => [...(typeof s === 'string' ? s : '').slice(0, 99).replace(/[\u0000-\u001f\u007f\u200b\u200c\u200e\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 8).join('').trim() || '無名'
const num = (v, lo, hi, d) => typeof v === 'number' && v === v ? Math.min(hi, Math.max(lo, v)) : d

class Base {
  constructor() { this.lobby = null; this.view = null; this.me = null; this.viewAt = 0; this.cb = {}; this.state = 'open' }
  on(cb) { this.cb = cb }
  // 畫面出錯不能拖累遊戲：房主的迴圈還要繼續把畫面送給大家
  emit(name, ...a) { try { this.cb[name] && this.cb[name](...a) } catch (e) { this.cb.trouble ? this.cb.trouble(e) : console.error(e) } }
  // 收到新畫面
  take(view, events) { this.view = view; if (view.truth) this.lastTruth = view.truth; if (view.court) { this.lastCourt = view.court; this.lastTruth = null } else if (view.phase === 'leave') this.lastCourt = this.lastTruth = null; this.viewAt = performance.now(); this.emit('view', view); if (events && events.length) for (const e of events) this.emit('event', e) }
  // 兩次更新之間，倒數照樣往下走
  left() { return this.view ? Math.max(0, (this.view.left ?? 0) - Math.min(1.5, (performance.now() - this.viewAt) / 1000) * (this.speed || 1)) : 0 }
  player(id) { return this.lobby && this.lobby.players.find(p => p.id === id) }
}

// 背景分頁的 setInterval 會被瀏覽器放慢，用 worker 敲節拍
function ticker(ms, fn) {
  try {
    const url = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${ms})`], { type: 'text/javascript' }))
    const w = new Worker(url); w.onmessage = fn
    let alive = false; const first = () => { alive = true }; w.addEventListener('message', first, { once: true })
    const fallback = setTimeout(() => { if (!alive) { w.terminate(); id = setInterval(fn, ms) } }, 1500); let id
    return () => { clearTimeout(fallback); clearInterval(id); w.terminate(); URL.revokeObjectURL(url) }
  } catch { const id = setInterval(fn, ms); return () => clearInterval(id) }
}

export class HostSession extends Base {
  constructor({ name, dog, online }) {
    super(); this.host = true; this.arb = createArbiter(); this.quota = createQuota(); this.fuss = createQuota({ burst: 12, rate: 4 }); this.online = online; this.me = 'p0'; this.game = null; this.speed = 1; this.sent = {}; this.nb = 0
    this.lobby = { code: null, solo: !online, hostId: 'p0', mode: store.get('mode2', 'quick'), together: online, playing: false,
      players: [{ id: 'p0', name: cleanName(name), dog: dog || 'yuan', bot: false, mic: false, on: true }] }
  }
  async open() {
    if (!this.online) return this
    this.net = await hostRoom({ onJoin: (pid, info) => this.join(pid, info || {}), onLeave: (pid, w) => this.leave(pid, w && w.left), onMsg: (pid, m) => this.msg(pid, m), onState: s => this.emit('net', s === 'open' ? 'open' : 'hostretry') })
    this.lobby.code = this.net.code
    return this
  }
  freeDog() { const used = new Set(this.lobby.players.map(p => p.dog)); return (DOGS.find(d => !used.has(d.id)) || {}).id }
  join(pid, { name }) {
    const L = this.lobby; let p = this.player(pid); delete this.sent[pid]
    if (p) { p.on = true; p.name = cleanName(name || p.name); clearTimeout(p._t); this.game && this.game.setConnected(pid, true) }
    else {
      // 滿了就先請一隻電腦玩家讓位
      if (L.players.length >= RULES.maxPlayers) { const b = !L.playing && L.players.filter(q => q.bot).pop(); if (b) this.removeBot(b.id, true); else { this.net.send(pid, { k: 'full' }); return } }
      p = { id: pid, name: cleanName(name), dog: this.freeDog(), bot: false, mic: false, on: true, wait: L.playing }
      L.players.push(p)
    }
    this.sync()
  }
  leave(pid, forGood) {
    const p = this.player(pid); if (!p) return
    p.on = false; p.mic = false
    const drop = () => { if (!p.on) { this.lobby.players = this.lobby.players.filter(q => q !== p); this.sync() } }
    if (this.game && !p.wait) { if (this.game.setMic) this.game.setMic(pid, false); this.game.setConnected(pid, false); p.gone = forGood }
    else if (forGood) drop(); else p._t = setTimeout(() => { if (!this.lobby.playing) drop() }, 12000)
    this.sync()
  }
  msg(pid, m) {
    if (!m || typeof m !== 'object') return
    if (m.k === 'in') this.input(pid, m.m)
    else if (m.k === 'dog') { if (this.fuss(pid, performance.now() / 1000)) this.setDog(pid, m.dog) }   // 每換一次就要通知所有人，連點太快的不理
    else if (m.k === 'mic') { const p = this.player(pid); if (!p) return; clearTimeout(p._m); if (this.fuss(pid, performance.now() / 1000)) this.setMic(pid, !!m.on); else p._m = setTimeout(() => this.setMic(pid, !!m.on), 1000) }
    else if (m.k === 'yap') this.yap(pid, m)
  }
  input(pid, m) { if (!this.game || !m || typeof m !== 'object') return; m.t === 'bark' ? this.hear(pid, m) : this.game.input(pid, m) }
  // 每一聲叫都先過這裡。坐在一起又開麥時，同一個人的聲音會被好幾支手機聽到，等 0.25 秒比一比，只留真正叫的那隻
  hear(pid, m) {
    const now = performance.now() / 1000, p = this.player(pid), playing = this.game && this.view && this.view.phase !== 'final', ref = !!m.ref || (playing && pid === this.view.ownerId)
    const shared = this.lobby.together && p && p.mic && this.arb.push(pid, m, now, ref)
    if (!shared) { if (!ref) this.pass(pid, m, now); return }
    this.arb.hurry(this.lobby.players.filter(q => q.mic && q.on && !q.bot).length, now); this.settle()
  }
  settle() {
    clearTimeout(this.arbT); const now = performance.now() / 1000, o = this.arb.tick(now)
    for (const x of o.pass) this.pass(x.pid, x.bark, now)
    for (const x of o.hush) if (x.pid === this.me) this.emit('hush', x.bark.n); else this.net && this.net.send(x.pid, { k: 'hush', n: x.bark.n })
    const wait = this.arb.next(now); if (wait != null) this.arbT = setTimeout(() => this.settle(), Math.max(8, wait * 1000 + 2))
  }
  pass(pid, m, now) {
    if (!this.quota(pid, now, m.snr != null ? 2 : 1)) return   // 連按、洗版：超過額度就不轉給大家
    if (this.game && this.view && this.view.phase !== 'final') this.game.input(pid, { t: 'bark', loud: m.loud, pitch: m.pitch, dur: m.dur }); else this.tell(pid, m)
  }
  send(m) { this.input(this.me, m) }
  // 大廳試叫
  yap(pid, m) { this.hear(pid, m) }
  tell(pid, m) {
    const o = { k: 'yap', id: pid, loud: num(m.loud, 0, 1, 0), pitch: num(m.pitch, 0, 1, 0), dur: num(m.dur, 0.05, 3, 0.3) }
    this.net && this.net.broadcast(o); if (pid !== this.me) this.emit('yap', o)
  }
  bark(b) { this.hear(this.me, b) }
  refer(b) { this.hear(this.me, { ...b, ref: 1 }) }   // 主人的手機聽到主人說話：只拿來比對，不會讓狗叫
  setDog(pid, dog) { const p = this.player(pid); if (!p || this.lobby.playing || !DOGS.some(d => d.id === dog)) return
    const o = this.lobby.players.find(q => q.dog === dog); if (o && o !== p) { if (!o.bot) return; o.dog = p.dog } p.dog = dog; this.sync() }
  pickDog(dog) { this.setDog(this.me, dog) }
  setMic(pid, on) { const p = this.player(pid); if (!p || p.mic === on) return; p.mic = on; this.game && this.game.setMic && this.game.setMic(pid, on); this.sync() }
  mic(on) { this.setMic(this.me, on) }
  set(k, v) { this.lobby[k] = v; if (k === 'mode') store.set('mode2', v); this.sync() }
  addBot(quiet) {
    const L = this.lobby; if (L.players.length >= RULES.maxPlayers) return
    const name = BOT_NAMES.find(n => !L.players.some(p => p.name === n)) || '小白'
    L.players.push({ id: 'b' + (++this.nb), name, dog: this.freeDog(), bot: true, mic: false, on: true }); quiet || this.sync()
  }
  removeBot(id, quiet) { const L = this.lobby, b = id ? this.player(id) : L.players.filter(p => p.bot).pop(); if (b) L.players = L.players.filter(p => p !== b); quiet || this.sync() }
  sync() {
    const L = this.lobby; this.emit('lobby', L)
    if (this.net) for (const p of L.players) if (!p.bot && p.id !== this.me && p.on) this.net.send(p.id, { k: 'lobby', you: p.id, lobby: { ...L, players: L.players.map(({ _t, _m, ...q }) => q) } })
  }
  // 開始／再來一場
  start(firstOwner, seed) {
    const L = this.lobby
    L.players = L.players.filter(p => p.bot || p.on); L.players.forEach(p => { p.wait = false; if (!p.dog) p.dog = this.freeDog() })
    if (L.players.length < RULES.minPlayers) return this.sync()
    // 試玩的第一局讓電腦當主人；多人的第一場隨機抽
    if (!L.players.some(p => p.id === firstOwner)) { const c = L.solo ? L.players.filter(p => p.bot) : L.players; firstOwner = (c.length ? c : L.players)[Math.floor(Math.random() * (c.length || L.players.length))].id }
    this.stopLoop && this.stopLoop()
    this.game = new Game({ mode: L.mode, seed: seed ?? Math.floor(Math.random() * 2 ** 31), players: L.players.map(p => ({ id: p.id, name: p.name, dog: p.dog, bot: p.bot, mic: p.mic })), firstOwner, easyFirst: L.solo })
    L.playing = true; this.wait = 0; this.was = null; this.sent = {}; this.sync(); this.emit('start')
    this.last = performance.now(); this.acc = 0; this.stopLoop = ticker(33, () => this.loop()); this.loop()
  }
  again() {
    const v = this.view, rows = v && v.score && v.score.rows
    while (this.lobby.players.filter(p => p.bot || p.on).length < RULES.minPlayers) this.addBot(true)   // 有人先走、不夠人：補電腦，不要按了沒反應
    const lastId = rows && [...rows].sort((a, b) => a.after - b.after)[0]?.id
    this.start(lastId)
  }
  toLobby() { this.stopLoop && this.stopLoop(); this.stopLoop = null; this.game = null; this.view = null; const L = this.lobby; L.playing = false
    L.players = L.players.filter(p => p.bot || p.on); L.players.forEach(p => { p.wait = false }); this.net && this.net.broadcast({ k: 'tolobby' }); this.sync(); this.emit('tolobby') }
  // 引擎出錯：偶爾一次就跳過那一格；一直錯就把大家帶回大廳，房間和人都留著
  loop() {
    try { this.step(); this.bad = 0 } catch (e) {
      this.bad = (this.bad || 0) + 1; if (this.bad === 1) console.error(e)
      if (this.bad > 40) { this.bad = 0; this.toLobby(); this.emit('sorry') }
    }
  }
  step() {
    const g = this.game; if (!g) return
    const now = performance.now()
    // 切到背景時節拍會變慢，用時間差補；手機整個睡著時最多補 3 秒，等於幫大家按暫停
    const dt = Math.min(3, (now - this.last) / 1000) * this.speed; this.last = now
    // 剛判決：停一下讓每支手機敲木槌，真相才從頭開始播
    const gavel = () => { if (this.was === 'interrogate' && g.phase === 'truth' && g.truth && g.truth.items.length) this.wait = GAVEL; this.was = g.phase }
    gavel()   // 主人按下判決時就換階段了，不是在 tick 裡，所以前後都要看
    if (this.wait > 0) this.wait -= dt; else if (dt > 0) { g.tick(dt); gavel() }
    this.take(g.viewFor(this.me), g.drainEvents(this.me))
    this.acc += dt / this.speed
    const slow = this.view.phase === 'truth' || this.view.phase === 'score' || this.view.phase === 'final'
    if (this.acc < (slow ? 0.25 : SNAP)) return
    this.acc = 0
    for (const p of this.lobby.players) {
      if (p.bot || p.id === this.me || p.wait) continue
      const ev = g.drainEvents(p.id); if (!p.on || !this.net) continue
      try { this.net.send(p.id, { k: 'v', v: this.slim(p.id, g.viewFor(p.id)), ev }) } catch (e) { console.error(e) }
    }
  }
  // 真相影片和照片很大又不會變：同一份只送一次，之後送代號
  slim(pid, v) {
    const s = this.sent[pid] || (this.sent[pid] = {})
    const once = (box, key, tag) => { if (!box || !box[key]) return; const id = tag; if (s[key] === id) box[key] = { same: id }; else { s[key] = id; box[key] = { ...box[key], tag: id } } }
    once(v, 'truth', 't' + v.round)
    if (v.office) once(v.office, 'photo', 'p' + v.round); if (v.court) once(v.court, 'photo', 'p' + v.round)
    const got = s.pics || (s.pics = {})   // 照片：每張只送一次
    for (const box of [v.office, v.court]) if (box && Array.isArray(box.photos)) box.photos = box.photos.map((p, i) => { const id = `p${v.round}.${i}`; if (got[id]) return { same: id }; got[id] = 1; return { ...p, tag: id } })
    return v
  }
  close() { clearTimeout(this.arbT); this.stopLoop && this.stopLoop(); this.net && this.net.close(); this.net = null; this.game = null }
}

export class GuestSession extends Base {
  constructor({ code, name }) { super(); this.code = code; this.name = cleanName(name); this.cache = {}; this.state = 'joining'; this.lastMsg = 0 }
  async open() {
    this.net = await joinRoom(this.code, { name: this.name, onMsg: m => this.msg(m), onState: (s, why) => { this.state = s; if (s === 'lost') this.ended = true; this.emit('net', s, why) } })
    this.code = this.net.code; this.odd = this.net.odd
    this.state = 'open'; return this
  }
  msg(m) {
    this.lastMsg = performance.now()
    if (m.k === 'lobby') { this.lobby = m.lobby; this.me = m.you; this.emit('lobby', this.lobby) }
    else if (m.k === 'v') { this.fill(m.v); const first = !this.view; this.take(m.v, m.ev); if (first) this.emit('start') }
    else if (m.k === 'yap') { if (m.id !== this.me) this.emit('yap', m) }
    else if (m.k === 'hush') this.emit('hush', m.n)   // 剛剛那聲是隔壁的人叫的：把自己的狗收掉
    else if (m.k === 'tolobby') { this.view = null; this.emit('tolobby') }
    else if (m.k === 'full') { this.ended = true; this.emit('full') }
  }
  fill(v) {
    const back = (box, key) => { if (!box || !box[key]) return; if (box[key].same) box[key] = this.cache[box[key].same] || null; else if (box[key].tag) this.cache[box[key].tag] = box[key] }
    for (const box of [v.office, v.court]) if (box && box.photos) { box.photos.forEach((_, i) => back(box.photos, i)); box.photos = box.photos.filter(Boolean) }
    back(v, 'truth'); back(v.office, 'photo'); back(v.court, 'photo')
  }
  put(m) { try { this.net && this.net.send(m) } catch { /* 斷線中 */ } }
  send(m) { this.put({ k: 'in', m }) }
  bark(b) { if (this.view && this.view.phase !== 'final') this.send({ t: 'bark', ...b }); else this.put({ k: 'yap', ...b }) }
  refer(b) { this.bark({ ...b, ref: 1 }) }
  pickDog(dog) { this.put({ k: 'dog', dog }) }
  mic(on) { this.put({ k: 'mic', on }) }
  // 房主多久沒消息了（手機鎖屏、切走）
  silent() { return this.view && this.lastMsg && !this.ended ? (performance.now() - this.lastMsg) / 1000 : 0 }
  close() { this.ended = true; this.net && this.net.close(); this.net = null }
}
