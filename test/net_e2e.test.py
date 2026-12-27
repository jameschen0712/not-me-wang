#!/usr/bin/env python3
"""連線實測：開真的 Chrome、真的 PeerServer。用法 python3 test/net_e2e.test.py [秒數=60]
（不會被 npm test 自動執行，因為要跑兩分鐘左右）"""
import json, os, signal, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB, PEER = 8191, 9291
SECS = int(sys.argv[1]) if len(sys.argv) > 1 else 60
BASE = f'http://localhost:{WEB}/__net.html'
JS = subprocess.run(['node_modules/.bin/esbuild', '--bundle', '--format=iife', '--global-name=net', 'src/net/net.js'], cwd=ROOT, capture_output=True, text=True, check=True).stdout
TMP = tempfile.mktemp(suffix='.js'); open(TMP, 'w').write(JS)
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print(('PASS ' if cond else 'FAIL ') + name, info, flush=True)
FREEZE = 's=>{setTimeout(()=>{const e=Date.now()+s*1000;while(Date.now()<e);},50)}'
HOST = '''async()=>{ window.log=[]; window.T=()=>Date.now();
 window.h=await net.hostRoom({onJoin:(p,i)=>log.push(['join',p,i.name,!!i.back,T()]),onLeave:(p,i)=>log.push(['leave',p,!!i.left,T()]),onMsg:(p,m)=>log.push(['msg',p,m]),onState:s=>log.push(['state',s,T()])}); return h.code }'''
JOIN = '''async([code,name])=>{ window.msgs=[]; window.st=[]; try{ window.c=await net.joinRoom(code,{name,onMsg:m=>msgs.push([Date.now(),m]),onState:(s,w)=>st.push([s,w||null,Date.now()])}); return {pid:c.pid} }catch(e){ return {code:e.code,detail:e.detail} } }'''
# 自己起 PeerServer 並綁 0.0.0.0：tools/serve.mjs 綁 ::，在沒有 IPv6 的機器上會起不來。網頁也要真的由 localhost 提供，否則 Chrome 的區網存取限制會擋掉 WebSocket。
SERVER = """import {PeerServer} from 'peer'; import http from 'node:http'; import fs from 'node:fs';
const [js, web, peer] = process.argv.slice(1);
const page = `<meta charset=utf-8><script>window.dcs=[];const P=RTCPeerConnection.prototype,o=P.createDataChannel;P.createDataChannel=function(...a){const d=o.apply(this,a);dcs.push(d);return d}</script><script src=/__net.js></script>`;
PeerServer({ port: +peer, host: '0.0.0.0', path: '/' });
http.createServer((q, r) => { const j = q.url.includes('.js'); r.setHeader('content-type', j ? 'text/javascript' : 'text/html'); r.end(j ? fs.readFileSync(js) : page); }).listen(+web, '0.0.0.0');"""
srv = subprocess.Popen(['node', '--input-type=module', '-e', SERVER, TMP, str(WEB), str(PEER)], cwd=ROOT, stdout=subprocess.DEVNULL)
time.sleep(1.5)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
        errs = []
        def page(q=f'?peer=localhost:{PEER}'):
            ctx = b.new_context()
            pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(BASE + q); return pg
        def until(f, t=15):
            s = time.time()
            while time.time() - s < t:
                if f(): return time.time() - s
                time.sleep(.1)
            return None
        host = page(); code = host.evaluate(HOST); print('房號', code)
        gs = [page() for _ in range(5)]
        t = time.time(); r = gs[0].evaluate(JOIN, ['CCCC', 'x']); check('找不到房間', r.get('code') == 'notfound', f'{r} {time.time()-t:.1f}s')
        t = time.time(); r = gs[0].evaluate(JOIN, ['abc', 'x']); check('格式錯誤立即回報', r.get('code') == 'notfound' and time.time() - t < .5, r)
        dead = page('?peer=localhost:99'); t = time.time(); r = dead.evaluate(JOIN, [code, 'x']); check('牽線伺服器連不上', r.get('code') == 'network', f'{r} {time.time()-t:.1f}s')
        # 撞號：先讓亂數產生跟現有房間一樣的房號
        host2 = page(); A = 'CDFGHJKMNPQRTWXY34679'
        host2.evaluate('''(idx)=>{const o=crypto.getRandomValues.bind(crypto);let n=0;crypto.getRandomValues=a=>{o(a);if(a.length===4&&n++===0)idx.forEach((v,i)=>a[i]=v);return a}}''', [A.index(c) for c in code])
        c2 = host2.evaluate(HOST); check('撞號自動換', c2 != code, c2)
        t = time.time(); pids = [g.evaluate(JOIN, [code.lower(), f'狗{i}'])['pid'] for i, g in enumerate(gs)]
        check('5 人加入', len(set(pids)) == 5, f'{pids} 平均 {(time.time()-t)/5:.2f}s')
        x = page(); r = x.evaluate(JOIN, [code, '第七人']); check('房間滿了', r.get('code') == 'full', r)
        for i, g in enumerate(gs): g.evaluate("i=>c.send({t:'bark',i})", i)
        check('客人送訊息', until(lambda: host.evaluate("log.filter(l=>l[0]=='msg').length") == 5))
        big = host.evaluate("()=>{const m={big:'汪'.repeat(120000)};h.broadcast(m);return m.big.length}")
        check('36 萬位元組大訊息', until(lambda: all(g.evaluate("msgs.some(m=>m[1].big?.length===120000)") for g in gs)))
        for g in gs: g.evaluate('msgs.length=0')
        print(f'廣播 15Hz × {SECS}s ...', flush=True)
        n = host.evaluate('''secs=>new Promise(res=>{let n=0,t0=performance.now();const pad='x'.repeat(3000);const iv=setInterval(()=>{while(performance.now()-t0>=n*1000/15&&n<secs*15){h.broadcast({n,at:Date.now(),pad});n++}if(n>=secs*15){clearInterval(iv);res(n)}},10)})''', SECS)
        time.sleep(1)
        for i, g in enumerate(gs):
            s = g.evaluate('''()=>{const l=msgs.map(m=>m[0]-m[1].at).sort((a,b)=>a-b);let gap=0,order=true;for(let i=1;i<msgs.length;i++){gap=Math.max(gap,msgs[i][0]-msgs[i-1][0]);if(msgs[i][1].n!==msgs[i-1][1].n+1)order=false}return{got:msgs.length,p50:l[l.length>>1],p99:l[Math.floor(l.length*.99)],gap,order,st}}''')
            check(f'廣播 {pids[i]}', s['got'] == n and s['order'] and not s['st'], s)
        # 重新整理的人
        g = gs[1]; g.reload(); r = g.evaluate(JOIN, [code, '狗1']); check('重新整理拿回同一 pid', r.get('pid') == pids[1], r)
        check('房主看到 back', host.evaluate("p=>log.some(l=>l[0]=='join'&&l[1]==p&&l[3])", pids[1]))
        # 手機切背景 9 秒
        g = gs[2]; # 用卡死主執行緒來模擬：計時器停、訊息堆著，回來才一次處理
        host.evaluate('log.length=0'); g.evaluate(FREEZE, 9)
        dt = until(lambda: host.evaluate("p=>log.some(l=>l[0]=='leave'&&l[1]==p)", pids[2])); check('客人進背景，房主知道', dt, f'{dt and round(dt,1)}s')
        
        dt = until(lambda: host.evaluate("p=>log.some(l=>l[0]=='join'&&l[1]==p&&l[3])", pids[2])); check('客人回來，同一 pid', dt is not None, f'{dt and round(dt,1)}s')
        check('回來後收得到', until(lambda: (host.evaluate("p=>h.send(p,{again:1})", pids[2]), g.evaluate("msgs.some(m=>m[1].again)"))[1]) is not None)
        # 通道真的壞掉 → 自動重連
        g = gs[3]; host.evaluate('log.length=0'); g.evaluate('dcs.at(-1).close()')
        dt = until(lambda: g.evaluate("st.map(x=>x[0]).join()") == 'retry,open'); check('通道斷掉自動重連', dt is not None and g.evaluate('c.pid') == pids[3], f'{dt and round(dt,1)}s')
        g.evaluate("()=>{st.length=0}")
        host.evaluate(FREEZE, 9); time.sleep(8)
        s = g.evaluate('st.map(x=>x[0])'); check('房主進背景 8 秒：客人顯示重連而不是散場', s == ['retry'], s)
        dt = until(lambda: all(q.evaluate('c.state') == 'open' for q in gs), 30); check('房主回來，全員恢復', dt is not None, f'{dt and round(dt,1)}s')
        time.sleep(2); check('恢復後 pid 都沒變', [q.evaluate('c.pid') for q in gs] == pids and host.evaluate('h.peers().filter(p=>p.on).length') == 5, host.evaluate('h.peers()'))
        host.evaluate("h.broadcast({after:1})"); check('恢復後廣播到得了', until(lambda: all(q.evaluate("msgs.some(m=>m[1].after)") for q in gs)) is not None)
        # 主動離開、鎖門、踢人
        gs[4].evaluate('c.close()'); check('主動離開釋出位子', until(lambda: host.evaluate('h.peers().length') == 4) is not None)
        host.evaluate('h.setLocked(true)'); r = x.evaluate(JOIN, [code, '遲到']); check('開始後新的人進不來', r.get('code') == 'full' and r.get('detail') == 'playing', r)
        host.evaluate('p=>h.kick(p)', pids[0]); check('被請出去', until(lambda: gs[0].evaluate("st.some(s=>s[0]=='lost'&&s[1]=='kicked')")) is not None)
        # 房主重新整理
        rest = gs[1:4]
        for q in rest: q.evaluate('st.length=0')
        t0 = host.evaluate('Date.now()'); host.reload()
        dt = until(lambda: all(q.evaluate("st.some(s=>s[0]=='lost')") for q in rest)); check('房主重新整理，10 秒內 lost', dt is not None and dt < 10, [q.evaluate('st') for q in rest] + [t0])
        # 房主關分頁：正常關，以及「再見」沒送到（當機／被系統砍掉；分不出是不是切到背景，所以會多等一下）
        for bad, limit in ((False, 10), (True, 60)):
            host = page(); code = host.evaluate(HOST); gs = [page() for _ in range(3)]
            for i, g in enumerate(gs): g.evaluate(JOIN, [code, f'乙{i}'])
            if bad: host.evaluate("()=>{RTCDataChannel.prototype.send=()=>{}}")
            t = time.time(); host.close()
            dt = until(lambda: all(q.evaluate("st.some(s=>s[0]=='lost')") for q in gs), limit)
            check('房主當機，60 秒內放棄' if bad else '房主關閉，10 秒內 lost', dt is not None, f'{dt and round(dt,1)}s {gs[0].evaluate("st.map(s=>s.slice(0,2))")}')
        check('沒有未處理的錯誤', not errs, errs[:3])
        b.close()
finally:
    srv.send_signal(signal.SIGTERM); srv.wait(); os.unlink(TMP)
print('全部通過' if ok else '有失敗'); sys.exit(0 if ok else 1)
