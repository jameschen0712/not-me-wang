#!/usr/bin/env python3
"""把一整局「真的會聽到的聲音」離線錄成檔案，並檢查吵不吵、空不空、重複不重複。
1) 開真的遊戲（單人試玩、自己這位照電腦玩家的想法送輸入，不能設成電腦，否則引擎不發事件給他），記下畫面真正呼叫了哪些聲音、在第幾秒。 2) 用同一套 Sound 接到 OfflineAudioContext 重演。
用法 python3 test/audio_match.test.py [輸出資料夾=/tmp/audio] [dog|owner|both] [--replay 只重演上次的紀錄]"""
import base64, collections, json, os, subprocess, sys, time, wave
import numpy as np
from playwright.sync_api import sync_playwright
from scipy.signal import butter, sosfilt
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8812
A = [a for a in sys.argv[1:] if not a.startswith('--')]; OUT = A[0] if A else '/tmp/audio'; WHO = A[1] if len(A) > 1 else 'both'; REPLAY = '--replay' in sys.argv; os.makedirs(OUT, exist_ok=True)
ok = True
def check(n, c, info=''):
    global ok; ok &= bool(c); print(('PASS ' if c else 'FAIL ') + n, info, flush=True)
WRAP = """import { sound } from './src/audio/sound.js'; window.LOG=[]; const T=()=>performance.now()/1000;
for (const k of ['play','bark','music','tail']) { const o = sound[k]; let last=0; sound[k] = function(...a){ if(k!=='tail'||a[0]||last){ LOG.push([T(),k,...JSON.parse(JSON.stringify(a.map(x=>x??null)))]); if(k==='tail')last=a[0]; } }; }"""
RENDER = """async([log,sec])=>{ const {Sound}=await import('/src/audio/sound.js'); const c=new OfflineAudioContext(2,Math.ceil(sec*44100),44100);
 class Off extends Sound{ get ready(){return true} _stopSong(){ clearInterval(this.timer); const s=this.song; if(s?.bus) s.bus.gain.setTargetAtTime(0,this.ctx.currentTime,0.12) }
  _startSong(t){ super._startSong(t); clearInterval(this.timer); const s=this.song; while(s.warm<s.t.notes.length) this._note(s,s.t.notes[s.warm++]) }
  _start(b,o={},at=0){ for(const s of this.voices) if(s._end<this.ctx.currentTime) this.voices.delete(s); const s=super._start(b,o,at); s._end=this.ctx.currentTime+b.duration/(o.rate||1); played.push([this.ctx.currentTime,o.vol??1,b.duration]); return s } }
 const played=[]; let seed=5; Math.random=()=>(seed=seed*48271%2147483647)/2147483647; const s=new Off(); s._wire(c); s.unlocked=true; let i=0; const heard=[];
 const step=()=>{ const t=c.currentTime; while(i<log.length&&log[i][0]<=t+0.001){ const [at,k,...a]=log[i++]; const n=played.length; s[k](...a); if(played.length>n) heard.push([t,k==='bark'?'bark:'+a[0]:k==='tail'?'wag':a[0]]) } if(s.song) s._tick(s.song); };
 const arm=t=>{ if(t<sec-0.1) c.suspend(t).then(()=>{ step(); arm(t+0.05); c.resume() }) }; step(); arm(0.05);
 const b=await c.startRendering(), L=b.getChannelData(0), R=b.getChannelData(1), o=new Int16Array(L.length*2); let clip=0; for(let j=0;j<L.length;j++){ if(Math.abs(L[j])>0.99||Math.abs(R[j])>0.99)clip++; o[2*j]=Math.max(-1,Math.min(1,L[j]))*32767; o[2*j+1]=Math.max(-1,Math.min(1,R[j]))*32767 }
 window.pcm=new Uint8Array(o.buffer); return {n:pcm.length,heard,clip} }"""
def record(br, who):
    js = subprocess.run(['node_modules/.bin/esbuild', '--bundle', '--format=esm', '--loader=js'], input=WRAP + "\nimport { createBrain, think } from './src/engine/bots.js'; import { makeRng } from './src/engine/rng.js'; window.auto = s => { const r = makeRng(9), b = createBrain(r); let bk = 0; setInterval(() => { const v = s.view; if (!v || v.phase === 'final') return; for (const m of think(b, v, 0.1, r)) if (m.t === 'bark') __test.app.bark(m); else if (m.t !== 'ready') s.send(m); if (v.me.role === 'dog' && (bk += 0.1) > 6) { bk = 0; __test.app.bark({ loud: 0.3 + 0.6 * r.next(), pitch: 0.25 + 0.5 * r.next(), dur: 0.2 + 0.4 * r.next() }); } }, 100); };\nawait import('./src/main.js');", cwd=ROOT, capture_output=True, text=True, check=True).stdout
    pg = br.new_page(viewport={'width': 390, 'height': 780}); pg.route('**/app.js*', lambda r: r.fulfill(content_type='text/javascript', body=js)); pg.add_init_script("localStorage.setItem('seen','1');")
    pg.goto(f'http://127.0.0.1:{PORT}/?test=1'); pg.wait_for_function('window.__test'); pg.evaluate("__test.seen()"); pg.evaluate('__test.app.solo()'); time.sleep(2)
    pg.evaluate("own=>{const s=__test.session;while(s.lobby.players.length<5)s.addBot(true);LOG.length=0;__test.app._ph=null;window.T0=performance.now()/1000;s.start(own?'p0':s.lobby.players[1].id,77);auto(s);window.PH=[];setInterval(()=>{const p=s.view&&s.view.phase;if(p&&(!PH.length||PH.at(-1)[1]!==p))PH.push([performance.now()/1000-T0,p])},50)}", who == 'owner')
    t = time.time()
    while time.time() - t < 420:
        time.sleep(2); v = pg.evaluate('({r:__test.view&&__test.view.round,p:__test.view&&__test.view.phase})')
        if v['r'] and v['r'] > 1: break
    log, ph, t0 = pg.evaluate('[LOG,PH,T0]'); pg.close(); end = next(a for i, (a, p) in enumerate(ph) if i > 1 and p == 'leave')
    log = [[a - t0, *r] for a, *r in log if a - t0 < end]; json.dump([log, ph, end], open(f'{OUT}/{who}.json', 'w')); return log, ph, end
def loud(x, sr, win):  # 去掉手機放不出的低音後的響度
    y = sosfilt(butter(2, 250, 'hp', fs=sr, output='sos'), x.mean(1)); n = int(win * sr); k = len(y) // n; return 10 * np.log10((y[:k * n].reshape(k, n) ** 2).mean(1) + 1e-12)
def run(xs, f):  # 最長連續幾格符合
    best = cur = at = 0
    for i, v in enumerate(xs):
        cur = cur + 1 if f(v) else 0
        if cur > best: best, at = cur, i - cur + 1
    return best, at
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1', '-d', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
try:
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/bin/google-chrome')
        for who in ('dog', 'owner') if WHO == 'both' else (WHO,):
            log, ph, end = json.load(open(f'{OUT}/{who}.json')) if REPLAY else record(br, who)
            print(f'\n── {"狗" if who == "dog" else "主人"}的耳朵：{end:.0f} 秒，', ' '.join(f'{b}@{a:.0f}' for a, b in ph if a < end)); pg = br.new_page(); pg.goto(f'http://127.0.0.1:{PORT}/tools/audio-preview.html'); r = pg.evaluate(RENDER, [log, end + 1]); raw = b''
            for i in range(0, r['n'], 3_000_000): raw += base64.b64decode(pg.evaluate("i=>{let s='';const a=pcm.subarray(i,i+3000000);for(let j=0;j<a.length;j+=8192)s+=String.fromCharCode(...a.subarray(j,j+8192));return btoa(s)}", i))
            pg.close(); x = np.frombuffer(raw, np.int16).reshape(-1, 2) / 32768
            with wave.open(f'{OUT}/{who}.wav', 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(44100); w.writeframes(raw)
            q = loud(x, 44100, .5); at = lambda t: next((b for a, b in reversed(ph) if a <= t), '')
            print('階段平均響度：', {b: round(float(10 * np.log10((10 ** (q[int(a * 2):max(int(a * 2) + 1, int(min(e, end) * 2))] / 10)).mean())), 1) for (a, b), (e, _) in zip(ph, ph[1:] + [[end, '']]) if a < end})
            check('沒有破音', r['clip'] == 0, r['clip']); n, i = run(q, lambda v: v > -19); check('沒有連續 8 秒以上太吵', n < 16, f'最長 {n/2}s，在 {i/2:.0f}s {at(i/2)}')
            n, i = run(q, lambda v: v < -42); check('沒有連續 8 秒以上太空', n < 16, f'最長 {n/2}s，在 {i/2:.0f}s {at(i/2)}')
            ev = [e for e in r['heard'] if e[0] < end]; T = np.array([e[0] for e in ev if e[1] not in ('wag', 'tap')]); gap = max(np.diff(np.concatenate([[0], T, [end]]))); gi = int(np.argmax(np.diff(np.concatenate([[0], T, [end]])))); g0 = ([0] + list(T))[gi]; print(f'只剩配樂最久 {gap:.1f}s，從 {g0:.0f}s 起（{at(g0)}）')
            fine = loud(x, 44100, .05)
            for t, k, *a in log:
                if k == 'music' and 1 < t < end - 2: i = int(t * 20); d = [float(np.median(fine[max(0, i - 30):i])), float(fine[i:i + 24].min()), float(np.median(fine[i + 10:i + 50]))]; print(f'  換場 {t:.0f}s → {a[0]} {(a[1] or {}).get("rate", 1)}：前 {d[0]:.0f}、最空 {d[1]:.0f}、後 {d[2]:.0f} dB')
            c = collections.Counter(e[1] for e in ev); print('次數：', dict(c.most_common(30)))
            for nme, k in c.items():
                ts = np.array([e[0] for e in ev if e[1] == nme]); w = max(int(((ts >= s) & (ts < s + 5)).sum()) for s in ts); lim = {'chew': 16, 'wag': 14, 'treat': 14, 'tick': 6, 'tap': 14}.get(nme, 7)
                if w > lim: check(f'{nme} 5 秒內重複太多', False, f'{w} 次')
                if k > 12: g = np.diff(ts); g = g[g < 2]; print(f'  {nme}：間隔中位數 {np.median(g):.2f}s、變化 {g.std():.2f}s、5 秒內最多 {w} 次') if len(g) else None
        br.close()
    if WHO == 'both': subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'{OUT}/dog.wav', '-i', f'{OUT}/owner.wav', '-filter_complex', '[0][1]concat=n=2:v=0:a=1', '-b:a', '160k', f'{OUT}/match.mp3'], check=True); print(f'{OUT}/match.mp3')
finally:
    srv.terminate(); srv.wait()
print('全部通過' if ok else '有失敗'); sys.exit(0 if ok else 1)
