// 串音裁判：大家坐同一桌、每支手機都開麥時，一個人叫，好幾支手機都會聽到。房主把同一時間的叫聲擺在一起比，只留真正叫的那隻。
// 純邏輯，不碰時間與瀏覽器：呼叫端給「現在幾秒」。
// 判斷依據：snr（比那支手機自己的底噪大幾 dB）＋ hz（音高）。同一個人的聲音，每支手機聽到的音高幾乎一樣，只差大小聲。
export const CROSS = {
  window: 0.25,     // 第一支手機報到後，最多等幾秒再裁定
  slack: 0.12,      // 時間重疊判斷的寬容（網路抖動、各手機切段不同）
  tie: 2,           // 同一個聲音，差不到這麼多 dB → 分不出來，兩隻都叫
  other: 7,         // 音高不同（多半是兩個人同時出聲），要差這麼多才當成串音
  same: 0.09,       // 音高差幾個八度以內算同一個聲音
};
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;
const sameVoice = (a, b, tol) => { const r = Math.abs(Math.log2(a / b)); return r < tol || Math.abs(r - 1) < tol * 0.7; }; // 小聲時偶爾會聽錯一個八度

export function createArbiter(opts = {}) {
  const K = { ...CROSS, ...opts }; let wait = [], past = []; const pairs = new Map();
  /** 兩支手機麥克風靈敏度不同：同一個聲音在兩邊的差，會分成「他說」「我說」兩堆，中點就是靈敏度差。分不出兩堆就不校正 */
  function bias(i, j) {
    const flip = i > j, d = pairs.get(flip ? j + '|' + i : i + '|' + j); if (!d || d.length < 8) return 0;
    const s = [...d].sort((a, b) => a - b); let at = 0, gap = 0;
    for (let k = 3; k <= s.length - 3; k++) if (s[k] - s[k - 1] > gap) { gap = s[k] - s[k - 1]; at = k; }
    if (gap < 4) return 0;
    const mean = a => a.reduce((x, y) => x + y, 0) / a.length, lo = mean(s.slice(0, at)), hi = mean(s.slice(at)); if (hi - lo < 9) return 0;
    const c = Math.max(-15, Math.min(15, (lo + hi) / 2)); return flip ? -c : c;
  }
  function learn(a, b) { const flip = a.pid > b.pid, k = flip ? b.pid + '|' + a.pid : a.pid + '|' + b.pid, d = pairs.get(k) || []; d.push(flip ? b.snr - a.snr : a.snr - b.snr); if (d.length > 40) d.shift(); pairs.set(k, d); }
  const overlap = (a, b) => a.pid !== b.pid && a.from < b.to + K.slack && b.from < a.to + K.slack;
  /** b 是不是只是從 a 那邊漏過來的 */
  function leaks(a, b) { const d = a.snr - b.snr - bias(a.pid, b.pid); return d > (sameVoice(a.hz, b.hz, K.same) ? K.tie : K.other); }
  function judge(now) {
    const pass = [], hush = []; const near = [...wait, ...past];
    const ready = wait.filter(b => now >= b.due); if (!ready.length) return { pass, hush };
    for (const b of ready) {
      const rivals = near.filter(a => overlap(a, b));
      // 校正只看「其中一支就是說話的人的手機」的組合，第三個人說話時的差距沒有參考價值
      const twins = rivals.filter(a => sameVoice(a.hz, b.hz, K.same)).sort((x, y) => y.snr - bias(y.pid, b.pid) - x.snr + bias(x.pid, b.pid)), top = twins[0];
      if (top && !top.met.has(b)) { const boss = near.filter(x => overlap(x, top) && sameVoice(x.hz, top.hz, K.same)); if (!boss.some(x => x !== b && leaks(x, top))) { top.met.add(b); b.met.add(top); learn(top, b); } }
      // 被漏音的那支不能再拿來壓別人以外的判斷：只要有任何一支更像本人，就讓位
      (rivals.some(a => leaks(a, b)) ? hush : pass).push(b);
    }
    wait = wait.filter(b => !ready.includes(b)); past.push(...ready); past = past.filter(b => now - b.at < 1.5);
    const strip = b => ({ pid: b.pid, ref: b.ref, bark: b.bark });
    return { pass: pass.filter(b => !b.ref).map(strip), hush: hush.filter(b => !b.ref).map(strip) };
  }
  return {
    /** 放進一聲。ref＝只當比較對象（主人的手機：主人說話不該讓狗叫）。沒有麥克風數據（按鈕叫的）回傳 false，請直接放行 */
    push(pid, bark, now, ref = false) {
      const snr = num(bark.snr, 0, 90), hz = num(bark.hz, 40, 2000), dur = num(bark.dur, 0.05, 1); if (snr === null || hz === null || dur === null) return false;
      const b = { pid, bark, snr, hz, ref, at: now, from: now - dur, to: now, met: new Set() };
      // 跟著已經開張的那一批一起裁，免得一個接一個往後拖
      const lead = wait.find(a => overlap(a, b)); b.due = lead ? Math.max(lead.due, now + 0.02) : now + K.window; wait.push(b); return true;
    },
    /** 到時間的一起裁。回傳 { pass:[{pid,bark}], hush:[{pid,bark}] } */
    tick: judge,
    /** 還要等幾秒才有東西要裁；沒有就 null */
    next: now => wait.length ? Math.max(0, Math.min(...wait.map(b => b.due)) - now) : null,
    /** 所有開麥的人都報到了 → 不用等滿 */
    hurry(count, now) { const ids = new Set(wait.map(b => b.pid)); if (ids.size >= count) for (const b of wait) b.due = Math.min(b.due, now); },
  };
}

/** 防洗版：每人先有 burst 聲的額度，之後每秒補 rate 聲。k＝放寬幾倍（對麥克風說話本來就比按鈕密） */
export function createQuota({ burst = 5, rate = 1.6 } = {}) {
  const m = new Map();
  return (pid, now, k = 1) => { const q = m.get(pid) || { n: burst * k, t: now }; q.n = Math.min(burst * k, q.n + Math.max(0, now - q.t) * rate * k); q.t = now; m.set(pid, q); if (q.n < 1) return false; q.n--; return true; };
}
