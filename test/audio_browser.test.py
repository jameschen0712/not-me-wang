#!/usr/bin/env python3
"""聲音實測（真的 Chrome）：試聽頁、Web Audio 播放、配樂排程、暫停恢復、假麥克風。
用法 python3 test/audio_browser.test.py"""
import math, os, random, struct, subprocess, sys, tempfile, time, wave
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8822
ok = True
def check(n, c, info=''):
    global ok; ok &= bool(c); print(('PASS ' if c else 'FAIL ') + n, info, flush=True)
# 假麥克風：每 0.7 秒一個 0.3 秒的「啊」，中間安靜
wav = tempfile.mktemp(suffix='.wav'); random.seed(1)
with wave.open(wav, 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(48000); out = []; ph = 0
    for i in range(48000 * 7):
        t = i / 48000; u = t % .7; ph += 190 / 48000; s = random.gauss(0, 8)
        if u < .3: s += sum(math.sin(2 * math.pi * ph * k) / k * (1.6 if k in (4, 6) else 1) for k in range(1, 14)) * 5000 * math.sin(math.pi * u / .3) ** .5
        out.append(max(-32000, min(32000, int(s))))
    w.writeframes(struct.pack(f'<{len(out)}h', *out))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1', '-d', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
URL = f'http://127.0.0.1:{PORT}/tools/audio-preview.html'
# 在最後出口接一個錄音點，量真正放出來的聲音
TAP = '''()=>{const s=preview.sound,c=s.ctx,a=c.createAnalyser();a.fftSize=32768;s.out.connect(a);window.tap=()=>{const b=new Float32Array(32768);a.getFloatTimeDomainData(b);let p=0,e=0;for(const v of b){p=Math.max(p,Math.abs(v));e+=v*v}return{peak:p,db:10*Math.log10(e/b.length+1e-12)}}}'''
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-audio-capture={wav}'])
        pg = b.new_page(viewport={'width': 390, 'height': 844}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'favicon' not in m.text and '404' not in m.text else None)
        pg.goto(URL); check('解鎖前播放安靜略過', pg.evaluate("()=>{preview.sound.play('ask');preview.sound.bark('yuan');return !preview.sound.ctx}"))
        pg.click('#sfx button >> nth=0'); time.sleep(.4); check('點一下就解鎖', pg.evaluate('preview.sound.ready')); pg.evaluate(TAP)
        n = pg.locator('#sfx button').count(); quiet = []
        for i in range(n):
            time.sleep(.75); pg.evaluate("()=>{}"); name = pg.locator('#sfx button').nth(i).inner_text(); pg.locator('#sfx button').nth(i).click(); time.sleep(.45); r = pg.evaluate('tap()')
            if r['db'] < -60 or r['peak'] > .985: quiet.append((name, r))
        check(f'{n} 個音效都真的放出來', not quiet, quiet)
        for d in range(6): pg.locator('#dogs .row').nth(d).locator('button').first.click(); time.sleep(.3); r = pg.evaluate('tap()'); check(f'狗叫 {d+1}', r['db'] > -50, r)
        ms = pg.evaluate("()=>{const t=performance.now();for(let i=0;i<30;i++)preview.sound.bark(['yuan','awoo','chili','sugar','dou','mochi'][i%6],{loud:.8,pitch:.4,dur:.6});return{ms:(performance.now()-t)/30,n:preview.sound.voices.size}}"); check('狂叫：同時發聲數有上限、合成夠快', ms['n'] <= 16 and ms['ms'] < 25, ms); time.sleep(.5); r = pg.evaluate('tap()'); check('16 聲疊在一起也不破音', r['peak'] <= .985, r)
        time.sleep(3)
        # 配樂
        for i, name in enumerate(['lobby', 'mischief', 'interrogate', 'truth']):
            pg.locator('#music button').nth(i).click(); lo = []; time.sleep(1.2)
            for _ in range(6): time.sleep(.5); lo.append(round(pg.evaluate('tap()')['db'], 1))
            check(f'配樂 {name}', min(lo) > -65 and max(lo) < -18, lo)
        r = pg.evaluate("()=>{const s=preview.sound;s.music('mischief');const a=s.song;s.music('mischief',{rate:1.4});return a===s.song&&s.rate===1.4}"); check('加速不重頭', r)
        # 狗叫時配樂讓開，叫完回來
        time.sleep(.5); pg.evaluate("preview.sound.bark('awoo',{loud:.7,pitch:.5,dur:.5})"); time.sleep(.3); d = pg.evaluate('preview.sound.duckBus.gain.value'); time.sleep(3); u = pg.evaluate('preview.sound.duckBus.gain.value'); check('狗叫時配樂讓開再回來', d < .5 and u > .95, (round(d, 2), round(u, 2)))
        # 按住叫：一按就響、滑動變音高、放開就收；連按越來越小聲
        pg.evaluate("preview.sound.music(null)"); time.sleep(1.2); pg.evaluate("window.H=preview.sound.hold('mochi',{pitch:.3})"); time.sleep(.12); a = pg.evaluate('tap()')['db']; time.sleep(.3); pg.evaluate("H.set(.9)"); time.sleep(.3); r = pg.evaluate("({d:H.end(),v:preview.sound.voices.size})"); time.sleep(1.3); z = pg.evaluate("({db:tap().db,n:preview.sound.voices.size,busy:preview.sound.busy})")
        check('按住叫：馬上出聲、放開就停、回報長度', a > -60 and .6 < r['d'] < 1.0 and z['db'] < -60 and z['n'] == 0 and not z['busy'], (round(a), r, z))
        v = pg.evaluate("()=>{const s=preview.sound,o=s._start,l=[];s._start=function(b,x,y){l.push(x.vol);return o.call(s,b,x,y)};for(let i=0;i<9;i++)s.bark('yuan',{loud:.7,pitch:.5,dur:.2});delete s._start;return l}"); check('連按同一隻：後面越來越小聲', v[0] == 1 and v[-1] < .5, [round(x, 2) for x in v]); time.sleep(2); pg.evaluate("preview.sound.music('truth')"); time.sleep(.5)
        # 尾巴
        TAIL = "a=>new Promise(res=>{const s=preview.sound,o=s.play;let n=0;s.play=(...x)=>{if(x[0]==='wag')n++;return o.apply(s,x)};const t0=performance.now();const f=()=>{const t=(performance.now()-t0)/1000;if(t>2){delete s.play;return res(n)}s.tail(a*Math.sin(t*9));requestAnimationFrame(f)};f()})"
        a, z = pg.evaluate(TAIL, .1), pg.evaluate(TAIL, .9); check('尾巴壓住沒聲音、失控才咻', a == 0 and 3 <= z <= 8, (a, z)); time.sleep(.4); check('甩尾聲不會讓麥克風變遲鈍', not pg.evaluate('preview.sound.busy'))
        # 循環：把速度調到上限跑過接縫（mischief 約 34 秒 → 2 倍速 17 秒）
        pg.evaluate("preview.sound.music('mischief',{rate:2})"); s0 = pg.evaluate('preview.sound.song.i'); db = []; wrapped = False; last = -1
        for _ in range(45):
            time.sleep(.45); r = pg.evaluate('({i:preview.sound.song.i,...tap()})'); wrapped |= r['i'] < last; last = r['i']; db.append(r['db'])
        check('循環過接縫沒有斷音', wrapped and min(db[2:]) > -55, f'最小 {min(db[2:]):.0f} dB')
        # 中斷與恢復
        pg.evaluate('preview.sound.ctx.suspend()'); time.sleep(.6); check('被系統暫停後自己醒來', pg.evaluate('preview.sound.ready'))
        pg.evaluate("()=>{const c=preview.sound.ctx;window.old=c;Object.defineProperty(c,'state',{get:()=>'interrupted'});c.resume=()=>Promise.reject(new Error('x'));c.onstatechange()}")
        pg.click('h1'); time.sleep(1.6); check('叫不醒 → 標記重建', pg.evaluate('preview.sound.wantRebuild')); pg.click('h1'); time.sleep(.5)
        check('下一次觸碰重建並接著播配樂', pg.evaluate('preview.sound.ready&&preview.sound.ctx!==old&&!!preview.sound.song')); pg.evaluate(TAP); time.sleep(1.5); check('重建後有聲音', pg.evaluate('tap()')['db'] > -60)
        pg.evaluate('preview.sound.ctx.close()'); time.sleep(.2); pg.click('h1'); time.sleep(.4); check('context 被關掉也能救回來', pg.evaluate('preview.sound.ready'))
        pg.locator('#music button').last.click()
        # 麥克風
        pg.evaluate("async()=>{window.ev=[];window.lv=0;window.v=await preview.createVoice({onBark:b=>ev.push({...b,t:performance.now()}),onLevel:l=>lv=Math.max(lv,l)})}"); time.sleep(8.4)
        ev = pg.evaluate('ev'); check('假麥克風：約 0.7 秒一聲', 8 <= len(ev) <= 14, (len(ev), ev[3:5])); check('有音量條', pg.evaluate('lv') > .3)
        pg.evaluate('()=>{v.setMuted(true);ev.length=0}'); time.sleep(1.6); check('靜音後不再有事件', pg.evaluate('ev.length') == 0)
        pg.evaluate('()=>{v.setMuted(false)}'); time.sleep(2.5); check('取消靜音恢復', pg.evaluate('ev.length') > 0); pg.evaluate('v.stop()'); n0 = pg.evaluate('ev.length'); time.sleep(1.2); check('停止後不再有事件', pg.evaluate('ev.length') == n0)
        code = "async()=>{try{await preview.createVoice({});return 'ok'}catch(e){return e.code}}"
        for nm, want in (('NotAllowedError', 'denied'), ('NotFoundError', 'none'), ('NotReadableError', 'none')):
            pg.evaluate("n=>{navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('x',n))}", nm); r = pg.evaluate(code); check(f'{nm} → {want}', r == want, r)
        pg.evaluate("Object.defineProperty(navigator,'mediaDevices',{value:undefined})"); r = pg.evaluate(code); check('沒有 mediaDevices → unsupported', r == 'unsupported', r)
        check('沒有錯誤訊息', not errs, errs[:4]); pg.screenshot(path=os.path.join(tempfile.gettempdir(), 'audio-preview.png'))
        b.close()
finally:
    srv.terminate(); srv.wait(); os.unlink(wav)
print('全部通過' if ok else '有失敗'); sys.exit(0 if ok else 1)
