#!/usr/bin/env python3
"""整場耐用測試：6 人完整版、1 倍速、真 WebRTC、真引擎。用法 python3 test/net_soak.test.py [最多幾分鐘=40]
不開遊戲畫面（省 CPU），但用的是真的 src/ui/session.js：1 個房主＋5 個客人，客人照自己收到的畫面做決定。
中途：2 人重新整理、1 人切背景 20 秒、1 人離開。量每人每秒流量和房主總上行。"""
import json, os, signal, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); WEB, PEER = 8811, 9811
MAXMIN = float(sys.argv[1]) if len(sys.argv) > 1 else 40
ENTRY = """import { HostSession, GuestSession } from './src/ui/session.js'; import { createBrain, think } from './src/engine/bots.js'; import { makeRng } from './src/engine/rng.js';
export { HostSession, GuestSession };
export function autoplay(s, seed) { const r = makeRng(seed), b = createBrain(r); setInterval(() => { const v = s.view; if (!v || s.ended) return; try { for (const m of think(b, v, 0.2, r)) s.send(m); if (v.phase === 'truth' || v.phase === 'score') { } if (v.court && v.court.ask && v.court.ask.stage === 'react') s.send({ t: 'tail', v: Math.round(Math.sin(performance.now() / 90) * 100) / 100 }); } catch (e) { (window.err ||= []).push(String(e)); } }, 200); }"""
SERVER = """import {PeerServer} from 'peer'; import http from 'node:http'; import fs from 'node:fs'; const [js, web, peer] = process.argv.slice(1);
const page = `<meta charset=utf-8><script>window.up=0;window.err=[];addEventListener('error',e=>err.push(e.message));window.pcs=[];const O=RTCPeerConnection;window.RTCPeerConnection=function(...a){const p=new O(...a);pcs.push(p);return p};RTCPeerConnection.prototype=O.prototype;
const S=RTCDataChannel.prototype.send;RTCDataChannel.prototype.send=function(d){up+=typeof d==='string'?new TextEncoder().encode(d).length:d.byteLength;return S.call(this,d)};
window.wire=async()=>{let n=0;for(const p of pcs)if(p.connectionState==='connected')for(const r of (await p.getStats()).values())if(r.type==='transport')n+=r.bytesSent;return n}</script><script src=/x.js></script>`;
PeerServer({ port: +peer, host: '0.0.0.0', path: '/' });
http.createServer((q, r) => { const j = q.url.includes('.js'); r.setHeader('content-type', j ? 'text/javascript' : 'text/html'); r.end(j ? fs.readFileSync(js) : page); }).listen(+web, '0.0.0.0');"""
js = subprocess.run(['node_modules/.bin/esbuild', '--bundle', '--format=iife', '--global-name=G', '--loader=js'], input=ENTRY, cwd=ROOT, capture_output=True, text=True, check=True).stdout
TMP = tempfile.mktemp(suffix='.js'); open(TMP, 'w').write(js)
srv = subprocess.Popen(['node', '--input-type=module', '-e', SERVER, TMP, str(WEB), str(PEER)], cwd=ROOT, stdout=subprocess.DEVNULL); time.sleep(1.5)
ok = True
def check(n, c, info=''):
    global ok; ok &= bool(c); print(('PASS ' if c else 'FAIL ') + n, info, flush=True)
JOIN = "async([code,name,seed])=>{window.log=[];const s=new G.GuestSession({code,name});s.on({net:(a,b)=>log.push([a,b||'',Date.now()]),view:()=>{window.nv=(window.nv||0)+1;const n=performance.now();if(window.lv)window.gap=Math.max(window.gap||0,n-lv);window.lv=n}});await s.open();window.s=s;G.autoplay(s,seed);return s.net.pid}"
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome'); URL = f'http://localhost:{WEB}/?peer=localhost:{PEER}'
        def page(): c = b.new_context(); g = c.new_page(); g.goto(URL); return g
        host = page(); code = host.evaluate("async()=>{const s=new G.HostSession({name:'房主',dog:'yuan',online:true});await s.open();s.on({});window.s=s;s.set('mode','full');G.autoplay(s,7);return s.lobby.code}")
        gs = [page() for _ in range(5)]; pids = [g.evaluate(JOIN, [code, f'客人{i+1}', 100 + i]) for i, g in enumerate(gs)]; time.sleep(1)
        check('6 人到齊', host.evaluate('s.lobby.players.length') == 6, pids); host.evaluate("s.start('p0',4242)")
        phases, t0, last, done = {}, time.time(), None, set(); left = False
        def on(pid): return host.evaluate("p=>(s.view.players.find(x=>x.id===p)||{}).on", pid)
        while time.time() - t0 < MAXMIN * 60:
            time.sleep(1); el = time.time() - t0
            v = host.evaluate("async()=>({p:s.view.phase,r:s.view.round,n:s.view.players.length,up,wire:await wire(),t:performance.now()})")
            if last and v['p'] == last['p'] and v['wire'] >= last['wire']:
                dt = (v['t'] - last['t']) / 1000; e = phases.setdefault(v['p'], []); e.append(((v['up'] - last['up']) / dt / 1024, (v['wire'] - last['wire']) / dt / 1024))
            if last and v['r'] != last['r']: print(f'[{el:.0f}s] 第 {v["r"]} 局', flush=True)
            last = v
            if v['p'] == 'final': break
            if el > 40 and 1 not in done: done.add(1); gs[0].reload(); r = gs[0].evaluate(JOIN, [code, '客人1', 200]); time.sleep(1.5); check('拆家中重新整理：同一位子、畫面續接', r == pids[0] and on(r) and gs[0].evaluate('!!s.view'), f'{r} {v["p"]}')
            if el > 95 and 2 not in done: done.add(2); gs[1].reload(); r = gs[1].evaluate(JOIN, [code, '客人2', 201]); time.sleep(1.5); check('審問中重新整理：同一位子、畫面續接', r == pids[1] and on(r) and gs[1].evaluate('!!s.view'), f'{r} {v["p"]}')
            if el > 200 and 3 not in done:
                done.add(3); gs[2].evaluate("()=>{setTimeout(()=>{const e=Date.now()+20000;while(Date.now()<e);},30)}"); time.sleep(15); check('切背景 20 秒：房主知道他不在', on(pids[2]) is False)
                time.sleep(9); check('切背景 20 秒：回來續接', on(pids[2]) is True and gs[2].evaluate("s.state==='open'&&performance.now()-lv<1500"), gs[2].evaluate('log.map(x=>x[0])')); last = None
            if el > 300 and 4 not in done:
                done.add(4); gs[3].evaluate('s.close()'); time.sleep(12); check('有人離開：遊戲繼續、由電腦代打', host.evaluate("p=>{const q=s.view.players.find(x=>x.id===p);return !!q&&q.bot}", pids[3])); last = None
        check('整場打完', last and last['p'] == 'final', f'{(time.time()-t0)/60:.1f} 分鐘')
        time.sleep(2); fin = [g.evaluate("JSON.stringify([s.view&&s.view.phase,s.view&&s.view.score])") for g in gs[:3] + gs[4:]]; want = host.evaluate("JSON.stringify([s.view.phase,s.view.score])")
        check('所有人看到的最後結果和房主一致', all(f == want for f in fin))
        print('\n階段        資料KB/s  實際上行KB/s  尖峰（5 位客人合計）'); worst = 0
        for k, e in phases.items():
            a = sum(x[0] for x in e) / len(e); w = sum(x[1] for x in e) / len(e); m = max(x[1] for x in e); worst = max(worst, w); print(f'{k:12}{a:8.1f}{w:12.1f}{m:14.1f}')
        check('房主總上行 < 150KB/s', worst < 150, f'最高階段平均 {worst:.0f}KB/s，每位客人約 {worst/5:.1f}KB/s')
        for i, g in enumerate(gs): print(f'客人{i+1}', g.evaluate('({收到:nv,上行KB:Math.round(up/1024),最長空窗ms:Math.round(gap),log:log.map(x=>x[0]).join()})'))
        errs = [e for g in [host] + gs for e in g.evaluate('err')]; check('沒有錯誤', not errs, errs[:3]); b.close()
finally:
    srv.send_signal(signal.SIGTERM); srv.wait(); os.unlink(TMP)
print('全部通過' if ok else '有失敗'); sys.exit(0 if ok else 1)
