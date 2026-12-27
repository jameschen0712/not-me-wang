// 麥克風分析核心：純函式／純狀態機，不碰瀏覽器，node 可測。
// 餵進最近約 43ms 的波形，吐出「一聲一聲」的狗叫事件。
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;

/** 降頻到約 12kHz（先平均再取樣）並去掉直流 */
export function decimate(buf, rate) {
  const k = Math.max(1, Math.round(rate / 12000)), n = Math.floor(buf.length / k), o = new Float32Array(n); let mean = 0;
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < k; j++) s += buf[i * k + j]; o[i] = s / k; mean += o[i]; }
  mean /= n || 1; for (let i = 0; i < n; i++) o[i] -= mean;
  return { x: o, rate: rate / k };
}
/** 音高（McLeod 法）。回傳 {f, clear}；clear 越接近 1 越像有音高的聲音（人聲），雜訊約 0.2～0.5 */
export function detectPitch(x, rate, fmin = 75, fmax = 1100) {
  const lo = Math.max(2, Math.floor(rate / fmax)), hi = Math.min(Math.floor(x.length * 0.6), Math.ceil(rate / fmin)), nsdf = new Float32Array(hi + 2);
  for (let t = 1; t <= hi + 1; t++) { let ac = 0, m = 0; for (let i = 0; i + t < x.length; i++) { const a = x[i], b = x[i + t]; ac += a * b; m += a * a + b * b; } nsdf[t] = m > 1e-12 ? 2 * ac / m : 0; }
  let t = 1; while (t <= hi && nsdf[t] > 0) t++; // 跳過 0 附近的主峰
  const peaks = []; let top = 0;
  for (t = Math.max(t, lo); t <= hi; t++) if (nsdf[t] > 0 && nsdf[t] >= nsdf[t - 1] && nsdf[t] > nsdf[t + 1]) { peaks.push(t); if (nsdf[t] > top) top = nsdf[t]; }
  const p = peaks.find(q => nsdf[q] >= top * 0.88); if (!p) return { f: 0, clear: 0 };
  const a = nsdf[p - 1], b = nsdf[p], c = nsdf[p + 1], d = a - 2 * b + c, off = d ? clamp((a - c) / (2 * d), -0.5, 0.5) : 0;
  return { f: rate / (p + off), clear: b };
}

/** 去掉手機喇叭放不出來的低音，算音量（dB） */
export function levelDb(x, rate) {
  const k = Math.exp(-2 * Math.PI * 300 / rate); let px = 0, y = 0, e = 0;
  for (const v of x) { y = k * (y + v - px); px = v; e += y * y; }
  return 10 * Math.log10(e / (x.length || 1) + 1e-10);
}

/**
 * 認得自己喇叭的聲音。每格餵「現在正要放出去的波形」，它會：
 * 1) 學會這支手機喇叭漏進麥克風多少（跟音量鍵、有沒有戴耳機、消回音好不好有關），門檻跟著抬高
 * 2) 記住剛剛放出去的音高，麥克風聽到一樣的音高又不夠大聲，就當作是自己
 */
function createEcho() {
  let out = [], mic = [], fast = [], slow = [], human = -9; const HOLD = 0.4; // 喇叭到麥克風的延遲（含多數藍牙）都在 0.4 秒內
  const pick = (a, q) => [...a].sort((x, y) => x - y)[Math.floor(a.length * q)], hasF = f => { for (const o of out) if (o.f) { const r = Math.abs(Math.log2(f / o.f)); if (r < 0.045 || Math.abs(r - 1) < 0.03) return true; } return false; };
  return {
    top: -100, leak: -6,
    push(buf, rate, t) {
      const d = buf ? decimate(buf, rate) : null, db = d ? levelDb(d.x, d.rate) : -100, f = db > -62 ? detectPitch(d.x, d.rate) : null;
      out.push({ t, db, f: f && f.clear > 0.5 ? f.f : 0 }); while (out[0].t < t - HOLD) out.shift();
      this.top = -100; for (const o of out) if (o.db > this.top) this.top = o.db;
    },
    /** 學漏音量。f＝麥克風聽到的音高（沒有就 0）；音高跟喇叭對不起來＝有真人在講話，那段不拿來學 */
    learn(t, micDb, f) {
      if (f && !hasF(f)) human = t;
      mic.push({ t, db: micDb }); while (mic[0].t < t - HOLD) mic.shift();
      if (this.top < -56) return;
      let m = -100; for (const o of mic) if (o.db > m) m = o.db; const r = m - this.top;
      if (t - human > HOLD + 0.05) { fast.push(r); if (fast.length > 70) fast.shift(); }
      slow.push(r); if (slow.length > 900) slow.shift();
      // 還沒學夠之前假設漏很大；之後看最近約 1.5 秒，再用 20 秒的低標保底（音高偶爾會對不起來）
      this.leak = fast.length < 25 ? Math.max(-6, fast.length ? fast[fast.length - 1] : -6) : Math.min(12, Math.max(pick(fast, 0.6), slow.length > 300 ? pick(slow, 0.2) : -99));
    },
    /** 預計漏進來的音量 */
    get expect() { return this.top > -56 ? this.top + this.leak : -100; },
    matches: hasF,
  };
}

export const TUNING = {
  over: 10,        // 比底噪大幾 dB 才算出聲
  busyOver: 9,     // 自己的喇叭正在播狗叫時，再多要求幾 dB（沒有喇叭波形可比對時用）
  echoOver: 7,     // 要比「自己喇叭漏進來的」大幾 dB
  echoSame: 20,    // 音高跟喇叭正在放的一樣時，要大幾 dB 才算真人
  quiet: -65,      // 底噪低於這個就當成這個（降噪會把底噪壓到假的低）
  minDb: -58,      // 絕對最小音量
  clear: 0.72,     // 音高清楚程度
  minLen: 0.07,    // 有音高的部分至少多長（鍵盤、碰撞聲過不了）
  gap: 0.09,       // 靜這麼久就算這一聲結束
  maxLen: 0.68,    // 一聲最長
  cutAfter: 0.2,   // 至少叫這麼久才准從音節凹處切開
  dip: 4.5,        // 音量掉多少 dB 算音節凹處
};

/**
 * 建立偵測器。push(buf, rate, t, speaker) → { level, barks:[{loud,pitch,dur,snr,hz,n}] }
 * speaker：{buf, rate}＝喇叭正在放的波形（最準）；或 true／false＝有沒有在播。
 * snr、hz 給串音裁判用；n 是流水號，被裁掉時呼叫 forget(n)，別人的聲音才不會混進「平常的你」。
 */
export function createDetector(opts = {}) {
  const K = { ...TUNING, ...opts };
  let hist = [], floor = -60, begun = -1, seg = null, lastEnd = -9, meanLog = 0, nPitch = 0, avgDb = -30, nLoud = 3, lastF = 0, level = 0, lastT = -1, serial = 0, undo = [];
  const echo = createEcho();

  function finish(t, out) {
    const s = seg; seg = null; lastEnd = t;
    if (!s || s.voiced < K.minLen) return;
    s.fs.sort((a, b) => a - b);
    const lg = Math.log2(s.fs[s.fs.length >> 1]);
    if (!nPitch) meanLog = lg;
    const was = { n: ++serial, meanLog, avgDb };
    const pitch = clamp(0.5 + (lg - meanLog) / 2);           // 高八度＝1，低八度＝0
    const w = Math.max(0.03, 1 / ++nPitch); meanLog += clamp(lg - meanLog, -0.5, 0.5) * w; // 故意裝聲音不會馬上變成「平常的你」
    const loud = clamp(0.5 + (s.top - avgDb) / 28);
    avgDb += (s.top - avgDb) * Math.max(0.03, 1 / ++nLoud);
    was.dm = meanLog - was.meanLog; was.da = avgDb - was.avgDb; undo.push(was); if (undo.length > 12) undo.shift();
    out.push({ n: serial, hz: Math.round(2 ** lg), snr: +Math.max(0, s.top - Math.max(floor, K.quiet)).toFixed(1), loud: +loud.toFixed(3), pitch: +pitch.toFixed(3), dur: +clamp(s.lastV - s.t0 + 0.03, 0.12, 0.7).toFixed(3) });
  }

  return {
    push(buf, rate, t, speaker = false) {
      const barks = [], dt = lastT < 0 ? 0.02 : clamp(t - lastT, 0, 0.1); if (t <= lastT) return { level, barks }; 
      if (lastT >= 0 && t - lastT > 0.5) { seg = null; hist = []; begun = -1; } // 剛從背景回來，重新聽底噪
      lastT = t; if (begun < 0) begun = t;
      const d = decimate(buf, rate), x = d.x; let e = 0; for (const v of x) e += v * v;
      const dB = 10 * Math.log10(e / (x.length || 1) + 1e-10);
      // 底噪＝最近 6 秒裡最安靜的時候：電扇、冷氣這種一直響的聲音會自己被當成底噪
      hist.push([t, dB]); while (hist[0][0] < t - 6) hist.shift();
      let min = 0; for (const h of hist) if (h[1] < min) min = h[1];
      const early = t - begun < 1; // 剛開麥還不知道環境多吵，先保守一點
      floor = clamp(early ? Math.max(min, -62) : min, -80, -26);
      const ref = speaker && speaker.buf, high = ref ? levelDb(x, d.rate) : 0, base = Math.max(floor + K.over, K.minDb) + (speaker === true ? K.busyOver : 0);
      const heard = dB > base ? detectPitch(x, d.rate) : { f: 0, clear: 0 };
      if (ref) { echo.push(speaker.buf, speaker.rate, t); echo.learn(t, high, heard.clear > K.clear ? heard.f : 0); }
      const over = ref ? high - echo.expect : 99, p = over > K.echoOver ? heard : { f: 0, clear: 0 };
      const steady = !lastF || Math.abs(Math.log2(p.f / lastF)) < 0.35;
      const voiced = p.clear > K.clear && p.f > 0 && (over > K.echoSame || !echo.matches(p.f)); lastF = voiced ? p.f : 0;
      level += (clamp((dB - floor - 4) / 34) - level) * (dB - floor > level * 34 ? 0.6 : 0.2);

      if (voiced && steady) {
        if (seg && seg.voiced > K.minLen) {
          const len = t - seg.t0;
          if (len >= K.maxLen) finish(t, barks);
          else if (len >= K.cutAfter && dB > seg.low + K.dip * 0.7 && seg.low < seg.top - K.dip) finish(t, barks); // 凹下去又起來＝下一個字
        }
        if (!seg) seg = { t0: t, lastV: t, voiced: 0, fs: [], top: -99, low: 99 };
        seg.voiced += dt; seg.lastV = t; seg.fs.push(p.f);
        if (dB > seg.top) { seg.top = dB; seg.low = dB; } else if (dB < seg.low) seg.low = dB;
      } else if (seg) {
        if (dB < seg.low) seg.low = dB;
        if (t - seg.lastV > (seg.voiced < K.minLen ? 0.045 : K.gap)) finish(t, barks);
      }
      return { level: clamp(level), barks };
    },
    /** 這一聲其實是別人的：把它對「平常的你」的影響拿掉 */
    forget(n) { const u = undo.find(x => x.n === n); if (!u) return; undo = undo.filter(x => x !== u); meanLog -= u.dm; avgDb -= u.da; nPitch = Math.max(1, nPitch - 1); nLoud = Math.max(3, nLoud - 1); },
    get leak() { return echo.leak; },
    reset() { seg = null; hist = []; begun = -1; level = 0; },
    get floor() { return floor; },
  };
}
