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

export const TUNING = {
  over: 10,        // 比底噪大幾 dB 才算出聲
  busyOver: 9,     // 自己的喇叭正在播狗叫時，再多要求幾 dB
  minDb: -58,      // 絕對最小音量
  clear: 0.72,     // 音高清楚程度
  minLen: 0.07,    // 有音高的部分至少多長（鍵盤、碰撞聲過不了）
  gap: 0.09,       // 靜這麼久就算這一聲結束
  maxLen: 0.68,    // 一聲最長
  cutAfter: 0.2,   // 至少叫這麼久才准從音節凹處切開
  dip: 4.5,        // 音量掉多少 dB 算音節凹處
};

/** 建立偵測器。push(buf, rate, t, busy) → { level, barks:[{loud,pitch,dur}] } */
export function createDetector(opts = {}) {
  const K = { ...TUNING, ...opts };
  let hist = [], floor = -60, begun = -1, seg = null, lastEnd = -9, meanLog = 0, nPitch = 0, avgDb = -30, nLoud = 3, lastF = 0, level = 0, lastT = -1;

  function finish(t, out) {
    const s = seg; seg = null; lastEnd = t;
    if (!s || s.voiced < K.minLen) return;
    s.fs.sort((a, b) => a - b);
    const lg = Math.log2(s.fs[s.fs.length >> 1]);
    if (!nPitch) meanLog = lg;
    const pitch = clamp(0.5 + (lg - meanLog) / 2);           // 高八度＝1，低八度＝0
    const w = Math.max(0.03, 1 / ++nPitch); meanLog += clamp(lg - meanLog, -0.5, 0.5) * w; // 故意裝聲音不會馬上變成「平常的你」
    const loud = clamp(0.5 + (s.top - avgDb) / 28);
    avgDb += (s.top - avgDb) * Math.max(0.03, 1 / ++nLoud);
    out.push({ loud: +loud.toFixed(3), pitch: +pitch.toFixed(3), dur: +clamp(s.lastV - s.t0 + 0.03, 0.12, 0.7).toFixed(3) });
  }

  return {
    push(buf, rate, t, busy = false) {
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
      const need = Math.max(floor + K.over, K.minDb) + (busy ? K.busyOver : 0), loudEnough = dB > need;
      const p = loudEnough ? detectPitch(x, d.rate) : { f: 0, clear: 0 };
      const steady = !lastF || Math.abs(Math.log2(p.f / lastF)) < 0.35;
      const voiced = p.clear > K.clear && p.f > 0; lastF = voiced ? p.f : 0;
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
    reset() { seg = null; hist = []; begun = -1; level = 0; },
    get floor() { return floor; },
  };
}
