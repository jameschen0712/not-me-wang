// 播放層：把合成好的波形放出來、排配樂，以及處理手機切出去再回來的各種狀況。
import { SR, clamp } from './dsp.js';
import { synthBark } from './bark.js';
import { LEAD, createChew, createTail, sfxKey, sfxName, synthSfx, tonalChew, variants, wagOpts } from './sfx.js';
import { noteKey, synthNote, tune, tuneName } from './tunes.js';

const MAX_VOICES = 16, AHEAD = 0.25, MUSIC_GAIN = 0.36, DUCK = 0.4; // DUCK：狗叫、主人說話時配樂縮到四成
const HEAVY = ['reveal', 'ownerSigh', 'ownerAsk', 'ownerVerdict', 'shout', 'shoutHeard', 'shoutSafe', 'wronged', 'caught', 'win', 'keys', 'door'];

export class Sound {
  constructor() {
    this.ctx = null; this.vol = { sfx: 1, music: 1 }; this.voices = new Set(); this.pcm = new Map();
    this.song = null; this.rate = 1; this.wantRebuild = false; this.warned = new Set(); this.quietAt = 0; this.unlocked = false; this.lastV = {}; this.lastBark = {};
  }

  // ---- 音訊環境 ----
  /** 第一次點擊時呼叫（重複呼叫沒關係）。一定要在使用者的點擊事件裡呼叫，iOS 才會出聲。 */
  unlock() {
    this.unlocked = true; this._listen();
    if (!this.ctx || this.wantRebuild || this.ctx.state === 'closed') this._build();
    this._resume(true); this._warm();
  }
  /** 比較花時間的聲音趁空檔先算好，要用時才不會卡一下 */
  _warm() {
    if (this.warming) return; this.warming = true; const todo = HEAVY.flatMap(n => Array.from({ length: variants(n) }, (_, v) => [n, v]));
    const next = () => { const x = todo.shift(); if (!x) return; const k = sfxKey(x[0], {}, x[1]); if (!this.pcm.has(k)) this.pcm.set(k, synthSfx(x[0], {}, x[1])); setTimeout(next, 120); };
    setTimeout(next, 1500);
  }
  _duck(sec) {
    const t = this.ctx.currentTime, g = this.duckBus.gain, end = t + sec; if (end <= this.duckEnd) return; this.duckEnd = end;
    g.cancelScheduledValues(t); g.setTargetAtTime(DUCK, t, 0.02); g.setTargetAtTime(1, end, 0.25);
  }
  _build() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
    const old = this.ctx; this.wantRebuild = false; this.voices.clear();
    try { old && old.state !== 'closed' && old.close()?.catch?.(() => {}); } catch { /* 已經壞了 */ }
    let c; try { c = new AC({ latencyHint: 'interactive' }); } catch { return; }
    this._wire(c);
    c.onstatechange = () => { if (this.ctx === c && c.state !== 'running') this._resume(false); };
    if (this.song) this._startSong(this.song.t);
  }
  /** 接線：匯流排、壓縮、軟限幅。離線試聽（tools/match-audio）也用同一套，聽到的才會跟遊戲一樣 */
  _wire(c) {
    this.ctx = c; this.quietAt = 0; this.bufs = new Map(); // AudioBuffer 跟著 context 重建；波形（pcm）留著不用重算
    const comp = c.createDynamicsCompressor(); // 六隻狗同時叫也不會爆
    comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 12; comp.attack.value = 0.002; comp.release.value = 0.15;
    const trim = c.createGain(); trim.gain.value = 0.56; comp.connect(trim); // 壓縮器會自動加約 5dB，扣回來
    const soft = c.createWaveShaper(), k = new Float32Array(2049); // 最後一道：再怎麼疊都不會破音
    for (let i = 0; i < k.length; i++) { const x = i / 1024 - 1, a = Math.abs(x); k[i] = a <= 0.7 ? x : Math.sign(x) * (0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); }
    soft.curve = k; trim.connect(soft); soft.connect(c.destination); this.out = soft; this.ear = null;
    this.sfxBus = c.createGain(); this.sfxBus.gain.value = this.vol.sfx; this.sfxBus.connect(comp);
    this.musicBus = c.createGain(); this.musicBus.gain.value = this.vol.music * MUSIC_GAIN; this.duckBus = c.createGain(); this.musicBus.connect(this.duckBus); this.duckBus.connect(comp); this.duckEnd = 0;
  }
  _listen() {
    if (this.listening || typeof document === 'undefined') return; this.listening = true;
    const touch = () => { if (!this.unlocked) return; if (!this.ctx || this.wantRebuild || this.ctx.state === 'closed') this._build(); if (this.ctx && this.ctx.state !== 'running') this._resume(true); };
    for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(e, touch, { capture: true, passive: true });
    const back = () => { if (document.visibilityState === 'visible') { this._resume(false); setTimeout(() => this._check(), 700); } };
    document.addEventListener('visibilitychange', back); window.addEventListener('pageshow', back); window.addEventListener('focus', back);
  }
  _resume(gesture) {
    const c = this.ctx; if (!c || c.state === 'closed' || typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (c.state !== 'running') { try { c.resume()?.catch?.(() => {}); } catch { /* 等下一次觸碰 */ } }
    if (gesture) { // 放一個無聲的樣本，舊版 iOS 要這樣才真的解鎖
      try { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0); } catch { /* 沒關係 */ }
      clearTimeout(this.checkT); this.checkT = setTimeout(() => this._check(), 800);
    }
  }
  /** 有些 iOS 版本回來後會「說自己在播，其實時間不動」，或怎麼 resume 都不醒 → 下一次觸碰時整個重建 */
  _check() {
    const c = this.ctx; if (!c || c.state === 'closed' || typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const t = c.currentTime;
    setTimeout(() => { if (this.ctx === c && document.visibilityState !== 'hidden' && (c.state !== 'running' || c.currentTime === t)) this.wantRebuild = true; }, 400);
  }
  get ready() { return !!this.ctx && this.ctx.state === 'running'; }
  /** 現在喇叭是不是正在放狗叫或音效（麥克風用來提高門檻，免得自己觸發自己） */
  get busy() { return !!this.ctx && this.ctx.currentTime < this.quietAt + 0.12; }

  /** 麥克風用：現在喇叭正在放的波形。沒在播就回傳 null */
  listen() {
    if (!this.ready) return null;
    if (!this.ear) { this.ear = this.ctx.createAnalyser(); this.ear.fftSize = this.ctx.sampleRate > 50000 ? 4096 : 2048; this.out.connect(this.ear); this.earBuf = new Float32Array(this.ear.fftSize); }
    this.ear.getFloatTimeDomainData(this.earBuf); return { buf: this.earBuf, rate: this.ctx.sampleRate };
  }

  // ---- 播放 ----
  _buffer(key, make) {
    let b = this.bufs.get(key); if (b) return b;
    let p = this.pcm.get(key); if (!p) this.pcm.set(key, p = make());
    b = this.ctx.createBuffer(1, p.length, SR); b.getChannelData(0).set(p); this.bufs.set(key, b); return b;
  }
  _start(buffer, { vol = 1, pan = 0, rate = 1, soft = false } = {}, at = 0) {
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = buffer; s.playbackRate.value = clamp(rate, 0.25, 4); g.gain.value = clamp(vol, 0, 1.5); s.connect(g); s.out = g;
    let tail = g; if (pan && c.createStereoPanner) { tail = c.createStereoPanner(); tail.pan.value = clamp(pan, -1, 1); g.connect(tail); }
    tail.connect(this.sfxBus); s.start(at);
    if (this.voices.size >= MAX_VOICES) { const first = this.voices.values().next().value; this.voices.delete(first); try { first.stop(); } catch { /* 已停 */ } }
    this.voices.add(s); s.onended = () => { this.voices.delete(s); tail.disconnect(); };
    if (!soft) this.quietAt = Math.max(this.quietAt, c.currentTime + buffer.duration / rate);
    return s;
  }
  /**
   * 音效。opts：vol 0..1、pan -1..1、rate 播放速度；chew／break 用 obj（物品 id）或 mat（布偶熊另看 level）；drumroll 用 dur、pause（結尾安靜幾秒）；wag 用 amp；tick 用 last。
   * 聲音還沒解鎖時安靜略過，不會之後一次全部爆出來。
   */
  play(name, opts = {}) {
    if (!sfxName(name)) { if (!this.warned.has(name)) { this.warned.add(name); console.warn('沒有這個音效：' + name); } return; }
    if (!this.ready) return;
    opts = opts || {};
    const n = sfxName(name), k = variants(name); let v = Math.floor(Math.random() * k);
    if (k > 1) { if (v === this.lastV[n]) v = (v + 1) % k; this.lastV[n] = v; } // 不連續播同一個版本
    if (n === 'chew') { const c = (this.chewer ||= createChew())(opts.obj || opts.mat || '', this.ctx.currentTime, Math.random()); if (!c) return; opts = { ...opts, vol: c.vol * (opts.vol ?? 1), rate: c.rate, soft: !tonalChew(opts) }; }
    if (n === 'wag') opts = { ...wagOpts(opts.amp ?? 0.6), soft: true };
    this._start(this._buffer(sfxKey(name, opts, v), () => synthSfx(name, opts, v)), opts);
    if (LEAD.has(n)) this._duck(this._buffer(sfxKey(name, opts, v)).duration * 0.8);
  }
  /** 狗叫：每次都重新合成，所以沒有兩聲一模一樣 */
  bark(dogId, { loud = 0.6, pitch = 0.5, dur = 0.3, pan = 0, vol = 1 } = {}) {
    if (!this.ready) return;
    const now = this.ctx.currentTime, b0 = this.lastBark[dogId], quick = b0 && now >= b0.t && now - b0.t < 1.8, n = quick ? b0.n + 1 : 0;
    vol *= n < 4 ? 1 : Math.max(0.35, 1 - (n - 3) * 0.13); // 連按不停：越叫越小聲，停一下就恢復
    this.lastBark[dogId] = { t: now, n }; // 連續叫：招牌句 → 短 → 短 → 招牌句……
    const p = synthBark(dogId, { loud, pitch, dur, seed: Math.random() * 2 ** 32, short: n % 3 > 0 }), b = this.ctx.createBuffer(1, p.length, SR);
    b.getChannelData(0).set(p); this._start(b, { vol, pan }); this._duck(b.duration);
  }
  /**
   * 按住叫：一按就出聲，按多久叫多久，上下滑動音高跟著變。回傳 { set(pitch), end() }；end() 會收尾並回傳叫了幾秒。
   * 給「汪」鍵用：放開後把 dur 送給房主就好，自己這邊不要再播一次。
   */
  hold(dogId, { pitch = 0.5, loud = 0.8, max = 1.3 } = {}) {
    if (!this.ready) return { set() {}, end() { return 0; } };
    const c = this.ctx, t0 = c.currentTime, p = synthBark(dogId, { loud, pitch, dur: max, seed: Math.random() * 2 ** 32, held: true }), b = c.createBuffer(1, p.length, SR); b.getChannelData(0).set(p);
    const s = this._start(b, {}), end0 = this.quietAt; this._duck(max); let done = 0;
    return {
      set: v => { if (!done) s.playbackRate.setTargetAtTime(clamp(2 ** ((clamp(+v || 0) - pitch) * 1.5), 0.4, 2.5), c.currentTime, 0.04); },
      end: () => { if (done) return done; done = Math.min(max, Math.max(0.12, c.currentTime - t0)); const t = Math.max(c.currentTime, t0 + 0.13); s.out.gain.setTargetAtTime(0, t, 0.035); try { s.stop(t + 0.25); } catch { /* 已經叫完 */ } if (this.quietAt === end0) this.quietAt = t + 0.1; return done; },
    };
  }
  /** 問話反應期每格呼叫，給尾巴位置 -1..1；甩得大才會「咻」，幅度越大越高。壓住就沒聲音。 */
  tail(v) { if (!this.ready) return; const a = (this.tailer ||= createTail())(v, this.ctx.currentTime); if (a) this.play('wag', { amp: a }); }
  setVolume({ sfx, music } = {}) {
    if (sfx != null) this.vol.sfx = clamp(+sfx || 0); if (music != null) this.vol.music = clamp(+music || 0);
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, 0.02); this.musicBus.gain.setTargetAtTime(this.vol.music * MUSIC_GAIN, t, 0.05);
  }

  // ---- 配樂 ----
  /**
   * 換配樂（lobby｜mischief｜interrogate｜truth，也接受階段名稱）；null＝停。同一首重複叫不會重頭來。
   * opts.rate：速度，1.35＝最後 10 秒的緊張感（只變快、不變調，隨時可改）。
   */
  music(name, { rate = 1 } = {}) {
    const n = name && tuneName(name); this.rate = clamp(+rate || 1, 0.5, 2);
    if (name && !n && !this.warned.has('m' + name)) { this.warned.add('m' + name); console.warn('沒有這首配樂：' + name); }
    if (this.song && n === this.song.t.name) return;
    this._stopSong(); this.song = null;
    if (n) { const t = tune(n); this.song = { t }; if (this.ctx) this._startSong(t); }
  }
  _stopSong() {
    clearInterval(this.timer); const s = this.song; if (!s?.bus || !this.ctx) return;
    const t = this.ctx.currentTime; s.bus.gain.setTargetAtTime(0, t, 0.12); const b = s.bus; setTimeout(() => b.disconnect(), 900);
  }
  _startSong(t) {
    clearInterval(this.timer); const c = this.ctx, bus = c.createGain(); bus.connect(this.musicBus);
    const s = this.song = { t, bus, i: 0, beat: 0, clock: -1, warm: 0 };
    this.timer = setInterval(() => this._tick(s), 60);
  }
  _tick(s) {
    const c = this.ctx; if (this.song !== s || !this.ready) return;
    const now = c.currentTime, spb = 60 / s.t.bpm / this.rate;
    // 先把樂器慢慢算好（每格最多 8 毫秒），免得開頭卡住畫面
    if (s.warm < s.t.notes.length) { const t0 = performance.now(); while (s.warm < s.t.notes.length && performance.now() - t0 < 8) this._note(s, s.t.notes[s.warm++]); if (s.warm < Math.min(40, s.t.notes.length)) return; }
    if (s.clock < 0 || s.clock < now - 0.6) s.clock = now + 0.06; // 剛開始，或被系統凍住剛醒：從現在接著演，不補播
    const ahead = document.visibilityState === 'hidden' ? 1.6 : AHEAD; // 背景分頁計時器一秒才跳一次
    for (;;) {
      const e = s.t.notes[s.i], gap = (e.at - s.beat) * spb, at = s.clock + gap;
      if (at > now + ahead) break;
      s.clock = at; s.beat = e.at;
      const src = c.createBufferSource(), g = c.createGain(); src.buffer = this._note(s, e); g.gain.value = e.v; src.connect(g); g.connect(s.bus);
      src.start(Math.max(now, at + e.strum * 0.012)); src.onended = () => g.disconnect();
      if (++s.i >= s.t.notes.length) { s.i = 0; s.beat -= s.t.beats; }
    }
  }
  _note(s, e) { return this._buffer('n|' + noteKey(e, s.t.bpm), () => synthNote(e.inst, e.n, e.d * 60 / s.t.bpm)); }
}
export const sound = new Sound();
