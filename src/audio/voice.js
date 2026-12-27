// 麥克風 → 狗叫事件。聲音只在這台裝置的記憶體裡算一算就丟掉：不錄音、不上傳，對外只有幾個數字：loud／pitch／dur（叫聲）與 snr／hz（判斷是不是隔壁的人在叫）。
import { createDetector } from './voice-core.js';
import { sound } from './sound.js';

export class VoiceError extends Error {
  /** code：denied（不給用）｜none（沒有麥克風或被別的 App 占用）｜unsupported（瀏覽器不能） */
  constructor(code, detail) { super(detail || code); this.name = 'VoiceError'; this.code = code; }
}
const session = type => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* 舊版 iOS 沒有 */ } };

export async function createVoice({ onBark, onLevel } = {}) {
  const md = navigator.mediaDevices, AC = window.AudioContext || window.webkitAudioContext;
  if (!md?.getUserMedia || !AC) throw new VoiceError('unsupported', window.isSecureContext === false ? '需要 https' : '');
  // iOS：先說「我要邊播邊收」，開麥後音效才不會變小聲或跑到聽筒
  session('play-and-record');
  const ask = audio => md.getUserMedia({ audio, video: false });
  let stream;
  try {
    // 消回音：免得喇叭裡的狗叫又被自己的麥克風收到。關自動增益：才分得出大小聲。
    try { stream = await ask({ echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1 }); }
    catch (e) { if (e.name !== 'OverconstrainedError' && e.name !== 'TypeError') throw e; stream = await ask(true); }
  } catch (e) {
    session('auto');
    const code = { NotAllowedError: 'denied', SecurityError: 'denied', PermissionDeniedError: 'denied', NotFoundError: 'none', DevicesNotFoundError: 'none', NotReadableError: 'none', AbortError: 'none', TrackStartError: 'none' }[e.name] || 'unsupported';
    throw new VoiceError(code, e.name);
  }

  let ctx, src, an, zero, stopped = false, muted = false, reopening = false;
  const det = createDetector();
  function wire() {
    if (!ctx || ctx.state === 'closed') ctx = new AC();
    src = ctx.createMediaStreamSource(stream); an = ctx.createAnalyser(); an.fftSize = ctx.sampleRate > 50000 ? 4096 : 2048; an.smoothingTimeConstant = 0;
    zero = ctx.createGain(); zero.gain.value = 0; src.connect(an); an.connect(zero); zero.connect(ctx.destination); // Safari 要接到出口才會動；音量 0，不會放出來
    stream.getAudioTracks()[0]?.addEventListener('ended', () => reopen());
  }
  function unwire() { try { src.disconnect(); an.disconnect(); zero.disconnect(); } catch { /* 已斷 */ } }
  const wake = () => { if (!stopped && ctx.state !== 'running') ctx.resume()?.catch?.(() => {}); };
  // 來電之後 iOS 偶爾會卡在「中斷」怎麼叫都不醒：回來 1.5 秒還沒動，下一次碰螢幕就換一個新的
  let stuckAt = 0;
  const touch = () => {
    if (stopped || reopening) return; if (ctx.state === 'running') { stuckAt = 0; return; }
    wake(); const now = Date.now(); if (!stuckAt) { stuckAt = now; return; } if (now - stuckAt < 1500) return;
    stuckAt = 0; let fresh; try { fresh = new AC(); } catch { return; }
    unwire(); const old = ctx; ctx = fresh; try { old.close()?.catch?.(() => {}); } catch { /* 已經壞了 */ } det.reset(); wire(); wake();
  };
  // iOS 來電、切 App 之後，麥克風可能被系統收走 → 回到前景時重新拿
  async function reopen(force) {
    if (stopped || reopening || document.visibilityState === 'hidden') return;
    const tr = stream.getAudioTracks()[0]; if (tr && tr.readyState === 'live' && !(tr.muted && force)) return wake();
    reopening = true;
    try { session('play-and-record'); const s = await ask({ echoCancellation: true, noiseSuppression: true, autoGainControl: false }); if (stopped) { s.getTracks().forEach(t => t.stop()); return; } unwire(); stream.getTracks().forEach(t => t.stop()); stream = s; if (muted) s.getAudioTracks().forEach(t => { t.enabled = false; }); det.reset(); wire(); wake(); }
    catch { /* 拿不回來就安靜；使用者可以重開麥克風 */ } finally { reopening = false; }
  }
  // 切回來先等系統自己把麥克風還來；1.5 秒後還是啞的（被別的 App 拿走過）才重新要
  const onVis = () => { if (document.visibilityState === 'visible') { wake(); reopen(); setTimeout(() => reopen(true), 1500); } };

  try { wire(); wake(); }
  catch (e) { stream.getTracks().forEach(t => t.stop()); ctx?.close?.(); session('auto'); throw new VoiceError('unsupported', String(e)); }

  let buf = new Float32Array(an.fftSize), shown = 0;
  const timer = setInterval(() => {
    if (muted || ctx.state !== 'running') { if (shown) onLevel?.(shown = 0); return; }
    if (buf.length !== an.fftSize) buf = new Float32Array(an.fftSize);
    an.getFloatTimeDomainData(buf);
    const { level, barks } = det.push(buf, ctx.sampleRate, ctx.currentTime, sound.listen() || sound.busy);
    if (Math.abs(level - shown) > 0.01 || (!level && shown)) onLevel?.(shown = level < 0.02 ? 0 : level);
    for (const b of barks) onBark?.(b);
  }, 20);
  document.addEventListener('visibilitychange', onVis);
  for (const e of ['pointerup', 'touchend']) window.addEventListener(e, touch, { passive: true });

  return {
    stop() {
      if (stopped) return; stopped = true; clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis); for (const e of ['pointerup', 'touchend']) window.removeEventListener(e, touch);
      unwire(); stream.getTracks().forEach(t => t.stop()); ctx.close()?.catch?.(() => {}); session('auto');
    },
    /** 靜音：連分析都停（不是只有不送出）。 */
    setMuted(v) { muted = !!v; stream.getAudioTracks().forEach(t => { t.enabled = !muted; }); det.reset(); if (muted) onLevel?.(shown = 0); },
    /** 房主判定這一聲是隔壁的人叫的 */
    forget(n) { det.forget(n); },
    get muted() { return muted; },
  };
}
