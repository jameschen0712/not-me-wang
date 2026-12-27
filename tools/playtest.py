#!/usr/bin/env python3
"""《不是我汪》多瀏覽器實玩工具（真的點、真的拖；內部狀態只拿來讀）。

先決條件：建置好的副本＋ node tools/serve.mjs 8791 9791
用法：
  python3 tools/playtest.py game  [--mode full|quick] [--speed 1] [--again] [--tag 名稱]   4 台裝置打完一整場
  python3 tools/playtest.py solo  [--mode full|quick]        一個人試玩（什麼都不懂的新手視角，只看畫面）
  python3 tools/playtest.py break                             重新整理、離開、房主切分頁、中途加入、只剩電腦
  python3 tools/playtest.py layout [--players 6] [--sizes p360,l844]  每個畫面 × 多種尺寸（橫放、小手機、鍵盤彈出、滿 6 人）
  python3 tools/playtest.py touch                             雙指同按、拖完再點、改判
共用參數：--base http://127.0.0.1:8791 --peer 127.0.0.1:9791 --out /tmp/pt/shots --chrome /usr/bin/google-chrome
輸出：截圖在 --out/<tag>/，問題清單 <tag>/report.json，過程印在畫面上。
"""
import argparse, asyncio, json, math, os, random, sys, time
from playwright.async_api import async_playwright

DEVICES = {
    'A390': dict(viewport=dict(width=390, height=844), has_touch=True, is_mobile=True),
    'B390': dict(viewport=dict(width=390, height=844), has_touch=True, is_mobile=True),
    'C360': dict(viewport=dict(width=360, height=640), has_touch=True, is_mobile=True),
    'D1440': dict(viewport=dict(width=1440, height=900)),
}
NAMES = {'A390': '小明', 'B390': '阿芳', 'C360': '王大明先生你好', 'D1440': 'Jay'}

# ── 注入頁面的探針：攔每一份 view／事件，檢查主人有沒有拿到不該有的東西 ──
PROBE = r"""
(() => {
  const P = window.__pt = { leaks: [], ev: [], phases: [], gaps: [], errs: [], says: [], last: 0 };
  const SECRET = new Set(['truthMap','mine','tailForce','culprit','owner','prog','house','pick','clip','stats','order','seed','lastUp','brain']);
  const BADEV = new Set(['level','chew','taken','rub','catBreak']);
  const leak = (w, x) => { if (P.leaks.length < 60 && !P.leaks.some(l => l.w === w)) P.leaks.push({ w, x: JSON.stringify(x).slice(0, 200) }) };
  const walk = (o, path, f) => { if (!o || typeof o !== 'object') return; for (const k in o) { f(k, o[k], path + '.' + k); walk(o[k], path + '.' + k, f) } };
  const check = (v, ev) => {
    const before = !['truth', 'score', 'final'].includes(v.phase);
    if (v.me.role === 'owner' && before) {
      walk(v, 'view', (k, x, p) => { if (SECRET.has(k) && x != null) leak(`主人 ${v.phase} 拿到 ${p}`, x) });
      for (const e of ev || []) { if (BADEV.has(e.e)) leak(`主人 ${v.phase} 收到事件 ${e.e}`, e); if (e.e === 'bark' && e.room != null) leak(`主人 ${v.phase} 的叫聲帶房間`, e) }
      const dom = document.getElementById('app').innerText; if (/只有狗看得到|你咬了|你什麼都沒咬/.test(dom)) leak(`主人 ${v.phase} 的文字露餡`, dom.slice(0, 150));
    }
    if (v.me.role === 'dog' && v.court && v.court.ask && v.court.ask.stage === 'react') for (const d of v.court.dogs) if (d.id !== v.me.id && d.point) leak('狗在反應期看到別人指誰', d);
    if (before && v.truth) leak(`${v.phase} 就拿到 truth`, 1);
    if (v.office && v.office.live) walk(v.office.live, 'live', (k, x, p) => { if (k === 'room' && x !== v.office.live.room) leak('直播看到別間房', x) });
  };
  const hook = () => {
    const s = window.__test && window.__test.app.session; if (!s || s.__pt) return; s.__pt = 1; const take = s.take.bind(s);
    s.take = (v, ev) => { const now = performance.now(); if (P.last && now - P.last > 700) P.gaps.push([v.phase, Math.round(now - P.last)]); P.last = now;
      try { check(v, ev) } catch (e) { P.errs.push(String(e)) }
      const id = v.round + '/' + v.phase; if (P.phases[P.phases.length - 1]?.id !== id) P.phases.push({ id, at: Date.now() });
      for (const e of ev || []) P.ev.push(e.e); if (P.ev.length > 4000) P.ev.splice(0, 2000); return take(v, ev) } };
  setInterval(hook, 5);
  let said = ''; setInterval(() => { const e = document.querySelector('.say'); const s = e ? e.textContent : ''; if (s !== said) { said = s; P.says.push([Date.now(), window.__test && window.__test.app.key, s]) } }, 100);
  // 量畫面更新率
  let n = 0, t0 = performance.now(); const raf = () => { n++; const t = performance.now(); if (t - t0 > 1000) { P.fps = Math.round(n * 1000 / (t - t0)); n = 0; t0 = t } requestAnimationFrame(raf) }; requestAnimationFrame(raf);
})();
"""

STATE = r"""() => { const t = window.__test, a = t && t.app; if (!a) return null; const s = a.session, v = s && s.view, L = s && s.lobby;
  const r = { key: a.key, sheet: !!document.querySelector('.sheet'), me: s && s.me, host: !!(s && s.host), lobby: L && { n: L.players.length, on: L.players.filter(p => p.on || p.bot).length, playing: L.playing, code: L.code, players: L.players.map(p => [p.id, p.name, p.dog, p.bot, p.on, !!p.wait]) }, fps: window.__pt.fps };
  if (v) { const { truth, ...w } = v; r.v = w; r.truthN = truth && truth.items.length; r.left = s.left(); r.tail = a.screen && a.screen.tail ? a.screen.tail.a : 0; if (truth) r.truth = { items: truth.items.map(({ clip, ...q }) => ({ ...q, clip: clip && clip.frames.length })), betrayals: truth.betrayals, results: truth.results, ownerGain: truth.ownerGain } }
  return r }"""

AUDIT = r"""() => { const out = [], W = innerWidth, H = innerHeight, seen = new Set();
  const vis = e => { const c = getComputedStyle(e); if (c.visibility === 'hidden' || c.display === 'none' || +c.opacity < .05) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 };
  const top = document.querySelector('.sheet'), nm = e => (e.dataset && e.dataset.t) || e.className || e.tagName, add = (k, e, x) => { const s = k + '|' + nm(e) + '|' + x; if (!seen.has(s)) { seen.add(s); out.push([k, String(nm(e)), (e.innerText || e.getAttribute('aria-label') || '').slice(0, 24).replace(/\n/g, '/'), x]) } };
  const scr = e => { for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p); if (/auto|scroll/.test(o.overflowY) && p.scrollHeight > p.clientHeight + 1) return p } return null };
  for (const b of document.querySelectorAll('button, input, canvas[data-t]')) { if (!vis(b) || (top && !top.contains(b))) continue; const r = b.getBoundingClientRect(), sc = scr(b);
    if (r.width < 43.5 || r.height < 43.5) add('太小', b, `${Math.round(r.width)}x${Math.round(r.height)}`);
    if (r.left < -1 || r.right > W + 1 || (!sc && (r.top < -1 || r.bottom > H + 1))) add('超出畫面', b, `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)} / ${W}x${H}`);
    const x = r.left + r.width / 2, y = r.top + r.height / 2; if (x > 0 && y > 0 && x < W && y < H && !b.disabled) { const e = document.elementFromPoint(x, y); if (e && e !== b && !b.contains(e)) { const q = sc && sc.getBoundingClientRect(); if (!q || (y > q.top && y < q.bottom)) add('被蓋住', b, '被 ' + nm(e)) } } }
  for (const e of document.querySelectorAll('#app *')) { if (!vis(e) || e.children.length && ![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) continue; if (!e.textContent.trim() || e.tagName === 'CANVAS' || (top && !top.contains(e))) continue; const c = getComputedStyle(e), r = e.getBoundingClientRect();
    if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth && c.display !== 'inline') add(c.textOverflow === 'ellipsis' ? '文字變…' : '文字過寬', e, `${e.scrollWidth}>${e.clientWidth}`);
    if (e.scrollHeight > e.clientHeight + 4 && c.overflow === 'hidden') add('文字過高', e, `${e.scrollHeight}>${e.clientHeight}`);
    if (r.right > W + 2 || r.left < -2) add('文字出界', e, `${Math.round(r.left)}..${Math.round(r.right)}`);
    if (parseFloat(c.fontSize) < 12) add('字太小', e, c.fontSize) }
  if (document.documentElement.scrollWidth > W + 1) out.push(['整頁可橫捲', '', '', String(document.documentElement.scrollWidth)]);
  return out }"""


class Hand:
    """手指（多點觸控，走 CDP）或滑鼠。座標都是 CSS px。"""
    def __init__(self, page, cdp, touch): self.p, self.c, self.touch, self.f = page, cdp, touch, {}
    async def _send(self, kind): await self.c.send('Input.dispatchTouchEvent', dict(type=kind, touchPoints=[dict(x=x, y=y, id=i, radiusX=9, radiusY=9) for i, (x, y) in self.f.items()]))
    async def down(self, x, y, i=0):
        if self.touch: self.f[i] = (x, y); await self._send('touchStart')
        else: await self.p.mouse.move(x, y); await self.p.mouse.down()
    async def move(self, x, y, i=0):
        if self.touch:
            if i in self.f: self.f[i] = (x, y); await self._send('touchMove')
        else: await self.p.mouse.move(x, y)
    async def up(self, i=0):
        if self.touch:
            if i in self.f: x, y = self.f.pop(i); await self.c.send('Input.dispatchTouchEvent', dict(type='touchEnd', touchPoints=[dict(x=x, y=y, id=i)]))   # touchEnd 只列「放開的那根」
        else: await self.p.mouse.up()
    async def tap(self, x, y, i=7, hold=0.05): await self.down(x, y, i); await asyncio.sleep(hold); await self.up(i)


class Player:
    def __init__(self, run, tag, page, ctx, touch, name):
        self.run, self.tag, self.page, self.ctx, self.touch, self.name = run, tag, page, ctx, touch, name
        self.rng = random.Random(tag + str(run.a.seed)); self.st = None; self.shots = set(); self.audits = {}; self.stop = False; self.reset()
        self.acts = 0; self.lastAct = time.time(); self.play = True; self.clip = {}
    def reset(self): self.joy = None; self.biting = False; self.keys = set(); self.goal = None; self.asked = None; self.pend = 0; self.greed = {}
    async def init(self):
        self.cdp = await self.ctx.new_cdp_session(self.page); self.h = Hand(self.page, self.cdp, self.touch)
        self.page.on('console', lambda m: m.type in ('error', 'warning') and self.run.log(self.tag, 'console.' + m.type, m.text[:300]))
        self.page.on('pageerror', lambda e: self.run.log(self.tag, 'pageerror', str(e)[:400]))
    async def state(self):
        try: self.st = await self.page.evaluate(STATE)
        except Exception as e: self.st = None; self.run.note(f'{self.tag} 讀不到狀態 {str(e)[:80]}')
        return self.st
    async def shot(self, name, full=False):
        if (name in self.shots) or self.page.is_closed(): return
        self.shots.add(name); p = f'{self.run.dir}/{name}-{self.tag}.png'
        try:
            await self.page.screenshot(path=p); a = await self.page.evaluate(AUDIT)
            for x in a: self.run.audit(self.tag, name, x)
        except Exception as e: self.run.note(f'截圖失敗 {name} {self.tag} {str(e)[:80]}')
    async def box(self, sel):
        """真正看得到、按得到的位置；按不到就記下來"""
        return await self.page.evaluate("""s => { const e = [...document.querySelectorAll(s)].find(e => { const r = e.getBoundingClientRect(); return r.width && getComputedStyle(e).visibility !== 'hidden' }); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2, dis: !!e.disabled } }""", sel)
    async def tap(self, t, fx=.5, fy=.5, hold=.05, wait=0, finger=7):
        sel = t if t[0] in '.#[' else f'[data-t="{t}"]'; end = time.time() + wait
        while True:
            b = await self.box(sel)
            if b and not b['dis']: break
            if time.time() > end: return False
            await asyncio.sleep(.1)
        x, y = b['x'] + b['w'] * fx, b['y'] + b['h'] * fy; vp = self.page.viewport_size
        if not (0 <= x < vp['width'] and 0 <= y < vp['height']) or await self.page.evaluate("([s, x, y]) => { const b = document.querySelector(s), e = document.elementFromPoint(x, y); return !!(b && e && e !== b && !b.contains(e) && b.closest('.lob-main')) }", [sel, x, y]):   # 捲到看得見再按
            await self.page.evaluate("s => document.querySelector(s).scrollIntoView({block:'center'})", sel); b = await self.box(sel); x, y = b['x'] + b['w'] * fx, b['y'] + b['h'] * fy
        await self.h.tap(x, y, finger, hold); self.acts += 1; self.lastAct = time.time(); return True

    # ── 主迴圈 ──
    async def loop(self):
        ph = None
        while not self.stop:
            st = await self.state()
            if not st: await asyncio.sleep(.3); continue
            v = st.get('v')
            if st['key'] == 'howto': await self.shot('00-howto'); await self.tap('next'); await asyncio.sleep(.25); continue
            if v and self.play:
                if ph != (v['round'], v['phase']):
                    ph = (v['round'], v['phase']); self.enter = time.time(); await self.release(); self.reset()
                try: await getattr(self, 'do_' + v['phase'])(st, v)
                except Exception as e:
                    if 'closed' in str(e): return
                    self.run.note(f'{self.tag} {v["phase"]} 操作例外 {type(e).__name__} {str(e)[:120]}'); await asyncio.sleep(.3)
            await asyncio.sleep(.06)
    async def release(self):
        for i in list(self.h.f): await self.h.up(i)
        if not self.touch:
            for k in list(self.keys): await self.page.keyboard.up(k)
            if self.biting: await self.page.keyboard.up('Space')
        self.biting = False
    def rn(self, v): return f"r{v['round']}{'o' if v['me']['role'] == 'owner' else 'd'}"
    def since(self): return time.time() - self.enter

    async def do_leave(self, st, v):
        if self.since() * self.run.a.speed > 1.5: await self.shot(self.rn(v) + '-1leave')
        await asyncio.sleep(.1)

    # 走路：手機用浮動搖桿、電腦用方向鍵
    async def walk(self, dx, dy):
        if self.touch:
            if dx == dy == 0:
                if self.joy: await self.h.up(1); self.joy = None
                return
            if not self.joy:
                vp = self.page.viewport_size; self.joy = (96, vp['height'] - 90); await self.h.down(*self.joy, 1)
            await self.h.move(self.joy[0] + dx * 52, self.joy[1] + dy * 52, 1)
        else:
            want = set()
            if dx > .3: want.add('ArrowRight')
            if dx < -.3: want.add('ArrowLeft')
            if dy > .3: want.add('ArrowDown')
            if dy < -.3: want.add('ArrowUp')
            for k in self.keys - want: await self.page.keyboard.up(k)
            for k in want - self.keys: await self.page.keyboard.down(k)
            self.keys = want
    async def bite(self, on):
        if on == self.biting: return
        self.biting = on
        if self.touch:
            if on: b = await self.box('[data-t=bite]'); b and await self.h.down(b['cx'], b['cy'], 2)
            else: await self.h.up(2)
        else: await (self.page.keyboard.down('Space') if on else self.page.keyboard.up('Space'))
    async def go(self, me, room, x, y, near=4.5):
        gx = (room - me['room']) * 100 + x - me['x']; gy = y - me['y']
        if abs(gx) > 14: gy *= .4
        d = math.hypot(gx, gy)
        if d < near: await self.walk(0, 0); return True
        k = min(1, max(.35, d / 14)); await self.walk(gx / d * k, gy / d * k); return False

    async def do_mischief(self, st, v):
        n = self.rn(v)
        if v['me']['role'] == 'owner': return await self.office(st, v)
        hs = v['house']; me = next(d for d in hs['dogs'] if d['id'] == v['me']['id']); cam = hs['cam']; s = v['total'] - v['left']
        if s > 1.2: await self.shot(n + '-2house-start')
        if cam and cam['room'] == me['room']:
            await self.walk(0, 0); await self.bite(False)
            if cam['state'] == 'on': await self.shot(n + '-2house-camera')
            return
        sh = hs.get('shout')
        if sh:   # 主人大喊：一半的機會來不及放嘴
            if not self.greed.get('slow' + str(int(s // 8)), None): self.greed['slow' + str(int(s // 8))] = self.rng.choice(['y', 'n'])
            if self.greed['slow' + str(int(s // 8))] == 'n': await self.walk(0, 0); await self.bite(False)
            return await self.shot(n + ('-2house-shout-caught' if sh.get('heard') else '-2house-shout'))
        if s > 30: await self.shot(n + '-2house-mid')
        if v['left'] < 9: await self.shot(n + '-2house-late')
        if me['act'] == 'bite' and self.biting: await self.shot(n + '-2house-bite')
        ob = self.run.objs; g = self.goal; o = next((o for o in hs['objects'] if o['id'] == g), None) if g else None
        if not o or (o['owner'] and o['owner'] != v['me']['id']) or o['level'] >= self.greed.setdefault(g, self.rng.choice([1, 2, 2, 3])):
            await self.bite(False); free = [o for o in hs['objects'] if o['owner'] is None]
            if not free or v['left'] < 6 or sum(o['owner'] == v['me']['id'] for o in hs['objects']) >= 2: self.goal = None; return await self.wander(v, hs, me)
            self.goal = min(free, key=lambda o: abs((ob[o['id']]['room'] - me['room']) * 100 + ob[o['id']]['x'] - me['x']) + self.rng.random() * 40)['id']; return
        q = ob[g]
        if me['act'] == 'bite': return
        if await self.go(me, q['room'], q['x'], q['y']):
            if self.biting and time.time() - self.pend > .8: await self.bite(False); return
            if not self.biting: await self.bite(True); self.pend = time.time()
    async def wander(self, v, hs, me):
        t = [d for d in hs['dogs'] if d['id'] != me['id']]
        if me['crumbs']: d = min(t, key=lambda d: abs((d['room'] - me['room']) * 100 + d['x'] - me['x'])); await self.go(me, d['room'], d['x'], d['y'], 2)
        else: await self.walk(0, 0)
    async def office(self, st, v):
        o = v['office']; n = self.rn(v); s = v['total'] - v['left']
        if s > 1.5: await self.shot(n + '-2office-start')
        if o['looks'] and s > 24:
            await self.shot(n + '-2office-before'); ns = [f for f in o['feed'] if f['kind'] == 'noise']; await self.tap(f"cam-{ns[-1]['room'] if ns else 1}"); await asyncio.sleep(.2); return
        if o['live']: await self.shot(n + '-2office-live'); return
        if any(x['left'] > 0 for x in o.get('shouts', [])): await self.shot(n + '-2office-shouting')
        elif o.get('shoutsLeft') and not o.get('shoutWait') and v['left'] > 6 and s > 12 and not o['cam'] and o['feed'] and o['feed'][-1]['kind'] == 'noise' and s - o['feed'][-1]['at'] < 2: await self.tap('shout'); await asyncio.sleep(.3)
        if o['photo'] and not o['cam']: await self.shot(n + '-2office-photo')
    async def do_keys(self, st, v):
        n = self.rn(v)
        if self.since() * self.run.a.speed > 1.2: await self.shot(n + '-3keys')
        if v['me']['role'] == 'owner': await self.tap('turnkey'); await asyncio.sleep(.5); return
        if v.get('house'): hs = v['house']; me = next(d for d in hs['dogs'] if d['id'] == v['me']['id']); return await self.wander(v, hs, me)
        p = v['pick']; me = next(d for d in p['dogs'] if d['id'] == v['me']['id'])
        if me['crumbs']: await self.tap('rub-' + self.rng.choice([d['id'] for d in p['dogs'] if d['id'] != me['id']])); await asyncio.sleep(.35)
    async def do_pick(self, st, v):
        n = self.rn(v); s = v['total'] - v['left']
        if s > 2.2: await self.shot(n + '-2pick')
        if s > 9: await self.shot(n + '-2pick-late')
        if v['me']['role'] == 'owner': return
        p = v['pick']
        if p['busy']: return await self.shot(n + '-2pick-busy')
        mine = [o for o in p['objects'] if o['owner'] == v['me']['id'] and o['level'] < 3]; free = [o for o in p['objects'] if o['owner'] is None]; got = sum(o['level'] for o in p['objects'] if o['owner'] == v['me']['id'])
        if got >= 4 or v['left'] < 2: return
        o = self.rng.choice(mine + free) if mine + free else None
        if o: await self.tap('pick-' + o['id']); await asyncio.sleep(.25)

    # ── 審問 ──
    async def do_interrogate(self, st, v):
        c = v['court']; n = self.rn(v); a = c['ask']; own = v['me']['role'] == 'owner'
        if not a and not c['log']: await self.shot(n + '-4court')
        if a and a['stage'] == 'reveal' and a['left'] < 2.2: await self.shot(n + f"-4reveal{len(c['log'])}")
        if own:
            if a:
                if a['stage'] == 'react' and a['left'] < 2: await self.shot(n + '-4react')
                return
            if self.run.a.docs and c['log'] and self.asked != 'docs': self.asked = 'docs'; await self.docs(n)
            if v['left'] > 3 and c['asksLeft']:
                left = [o['id'] for o in c['objects'] if o['id'] not in [l['objId'] for l in c['log']]] or [o['id'] for o in c['objects']]
                await asyncio.sleep(1.0 / self.run.a.speed); await self.tap('ev-' + left[0]); await asyncio.sleep(.3); await self.shot(n + '-4picked')
                if not await self.tap('ask', wait=1): self.run.issue(self.tag, '問話按鈕沒出現', n)
                await asyncio.sleep(.3)
            elif not c['asksLeft']: await self.judge(v, c, n)
        else:
            await self.react(st, v, c, a, n)
    async def docs(self, n):
        for t in ('timeline', 'photo', 'log'):
            if await self.tap(t): await asyncio.sleep(.35); await self.shot(f'{n}-4doc-{t}'); await self.tap('close', wait=1); await asyncio.sleep(.15)
    async def react(self, st, v, c, a, n):
        if not a or a['stage'] != 'react':
            if self.joy: await self.h.up(3); self.joy = None
            if a is None and self.rng.random() < .03: await self.tap('bark', fy=self.rng.random() * .8 + .1, hold=.2)
            return
        me = next(d for d in c['dogs'] if d['id'] == v['me']['id']); b = await self.box('[data-t=tail]')
        if b and not me['cone'] and self.touch:
            x, y = b['cx'] - max(-1, min(1, st['tail'] * 1.5)) * b['w'] * .4, b['cy']
            if not self.joy: self.joy = 1; await self.h.down(x, y, 3)
            else: await self.h.move(x, y, 3)
        key = (v['round'], len(c['log']))
        if self.asked != key:
            self.asked = key; others = [d['id'] for d in c['dogs'] if d['id'] != v['me']['id']] + ['cat']; await self.tap('slot-' + self.rng.choice(others)); self.pend = time.time()
        elif self.pend and time.time() - self.pend > .5: self.pend = 0; await self.tap('bark', fy=.25, hold=.2)
        if a['left'] < 2: await self.shot(n + '-4react')
    async def judge(self, v, c, n):
        """把證物拖到兇手身上（奇數件用拖、偶數件用點）"""
        todo = [o['id'] for o in c['objects'] if o['id'] not in c['assign']]; cnt = {}
        for t in c['assign'].values(): cnt[t] = cnt.get(t, 0) + 1
        dogs = [d['id'] for d in c['dogs'] if cnt.get(d['id'], 0) < 2]
        if self.asked == 'judged' or not todo or not dogs:
            if self.asked != 'judged': self.asked = 'judged'; await self.shot(n + '-5assigned'); return
            await asyncio.sleep(.6 / self.run.a.speed); await self.tap('submit'); await asyncio.sleep(.3); return
        o, to = todo[0], self.rng.choice(dogs); a, b = await self.box(f'[data-t="ev-{o}"]'), await self.box(f'[data-t="slot-{to}"]')
        if not a or not b: return
        if len(todo) % 2:
            await self.h.down(a['cx'], a['cy'], 4)
            for k in range(1, 7): await self.h.move(a['cx'] + (b['cx'] - a['cx']) * k / 6, a['cy'] + (b['cy'] - a['cy']) * k / 6, 4); await asyncio.sleep(.02)
            await self.shot(n + '-5dragging'); await self.h.up(4)
        else: await self.h.tap(a['cx'], a['cy']); await asyncio.sleep(.15); await self.h.tap(b['cx'], b['cy'])
        await asyncio.sleep(.35); s = await self.state(); got = ((s.get('v') or {}).get('court') or {}).get('assign', {}).get(o)
        if got != to and s.get('v', {}).get('phase') == v['phase']: self.run.issue(self.tag, f'{"拖" if len(todo) % 2 else "點"}證物 {o}→{to} 沒成功（結果 {got}）', n)
    async def do_verdict(self, st, v):
        n = self.rn(v); await self.shot(n + '-5verdict')
        if v['me']['role'] == 'owner': return await self.judge(v, v['court'], n)
        if self.rng.random() < .1: await self.tap('bark', fy=.3, hold=.25)
    async def do_truth(self, st, v):
        n = self.rn(v); e = v['total'] - v['left']; per = 6 if v['mode'] == 'full' else 4.5; k = st['truthN'] or 0; i = int(e / per); f = e / per - i
        if i < k:
            if i < 2 or i == k - 1: await self.shot(f'{n}-6truth{i}-{"a" if f < .25 else "b" if f < .66 else "c"}')
        elif e > per * k + 2.5: await self.shot(n + '-6truth-betray')
        if self.run.a.skip and e > per * k + 3.2: await self.tap('ready')
        await asyncio.sleep(.12)
    async def do_score(self, st, v):
        n = self.rn(v)
        if self.since() > 1.6: await self.shot(n + '-7score'); self.run.a.speed <= 3 and self.run.fast <= 3 and await self.tap('ready')
        await asyncio.sleep(.2)
    async def do_final(self, st, v):
        await asyncio.sleep(1.8); await self.shot(f'8final{self.run.gameno}'); await asyncio.sleep(.5)


class Run:
    def __init__(self, a, tag): self.a, self.dir, self.items, self.t0, self.gameno = a, f'{a.out}/{tag}', dict(logs=[], audits={}, issues=[], sync=[]), time.time(), 1; self.fast = 1; os.makedirs(self.dir, exist_ok=True); self.pl = {}
    def note(self, s): print(f'[{time.time() - self.t0:6.1f}] {s}', flush=True)
    def log(self, tag, k, t):
        if 'GL Driver' in t or 'willReadFrequently' in t: return
        self.items['logs'].append([tag, k, t]); self.note(f'!! {tag} {k}: {t}')
    def issue(self, tag, s, where=''): self.items['issues'].append([tag, s, where]); self.note(f'?? {tag} {s} {where}')
    def audit(self, tag, name, x): k = f'{tag}|{x[0]}|{x[1]}|{x[2]}'; self.items['audits'].setdefault(k, [name, x[3], 0])[2] += 1
    def url(self, room=None): return f'{self.a.base}/?peer={self.a.peer}&test=1' + (f'&room={room}' if room else '')
    async def start(self, pw):
        self.pw = pw; self.b = await pw.chromium.launch(executable_path=self.a.chrome, args=['--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--disable-features=WebRtcHideLocalIpsWithMdns'])
    async def player(self, tag, dev=None, name=None, room=None, seen=False):
        d = dict(dev or DEVICES[tag]); ctx = await self.b.new_context(locale='zh-TW', device_scale_factor=self.a.dpr, **d); await ctx.add_init_script(PROBE)
        if seen: await ctx.add_init_script("localStorage.setItem('nmw.seen','1')")
        p = Player(self, tag, await ctx.new_page(), ctx, bool(d.get('has_touch')), name or NAMES.get(tag, tag)); await p.init(); self.pl[tag] = p; await p.page.goto(self.url(room)); await p.page.wait_for_function('window.__test'); 
        self.objs = await p.page.evaluate("fetch('src/data.js').then(r=>r.text()).then(t=>import(URL.createObjectURL(new Blob([t],{type:'text/javascript'})))).then(m=>m.objById)"); return p
    async def host(self, p, mode=None):
        await p.shot('00-home'); await p.tap('host'); await asyncio.sleep(.3); await p.shot('00-namesheet'); await p.page.fill('#nm', p.name); await p.tap('go'); await self.lobby(p)
        if mode: await p.tap('mode-' + mode)
        return p.st['lobby']['code']
    async def join(self, p):
        await p.page.wait_for_selector('#nm'); await asyncio.sleep(.2); await p.shot('00-joinsheet'); await p.page.fill('#nm', p.name); await p.tap('go'); await self.lobby(p)
    async def lobby(self, p, sec=15):
        end = time.time() + sec
        while time.time() < end:
            s = await p.state()
            if s and s['key'] == 'howto': await p.shot('00-howto'); await p.tap('next'); await asyncio.sleep(.2); continue
            if s and s['key'] == 'lobby': return True
            await asyncio.sleep(.15)
        err = await p.page.evaluate("document.querySelector('.err')?.textContent"); self.issue(p.tag, f'{sec} 秒進不了大廳：{err}'); return False
    async def monitor(self, until):
        """每半秒比對四台是不是同一個階段、同一份畫面"""
        bad = 0; last = None
        while not until():
            await asyncio.sleep(.5); ss = {t: p.st for t, p in self.pl.items() if p.st and p.st.get('v') and not p.stop}
            if not ss: continue
            ph = {t: f"{s['v']['round']}/{s['v']['phase']}" for t, s in ss.items()}
            if len(set(ph.values())) > 1: bad += 1; bad > 3 and self.items['sync'].append(['階段不同步', ph])
            else:
                bad = 0; p0 = next(iter(ph.values()))
                if p0 != last: last = p0; self.note(p0 + ' fps ' + ' '.join(f"{t}:{s['fps']}" for t, s in ss.items()))
    async def over(self, limit=900):
        """等到所有人都到結局"""
        end = time.time() + limit
        while time.time() < end:
            ss = [p.st for p in self.pl.values() if not p.stop]
            if ss and all(s and s.get('v') and s['v']['phase'] == 'final' for s in ss): return True
            await asyncio.sleep(.4)
        self.issue('*', f'{limit} 秒沒打完', str([(t, p.st and p.st.get('v') and p.st['v']['phase']) for t, p in self.pl.items()])); return False
    async def finish(self):
        for t, p in self.pl.items():
            if p.page.is_closed(): continue
            try: r = await p.page.evaluate('({leaks:__pt.leaks,gaps:__pt.gaps,errs:__pt.errs,says:__pt.says,phases:__pt.phases})')
            except Exception: continue
            self.items.setdefault('probe', {})[t] = r
            for l in r['leaks']: self.issue(t, '洩漏：' + l['w'], l['x'])
            big = [g for g in r['gaps'] if g[1] > 1200]; big and self.note(f'{t} 畫面停頓 {big[:8]}')
        json.dump(self.items, open(self.dir + '/report.json', 'w'), ensure_ascii=False, indent=1)
        self.note('── 版面檢查 ──'); [print('  ', k, v) for k, v in sorted(self.items['audits'].items())]
        self.note(f"── 結果 ── console {len(self.items['logs'])}、問題 {len(self.items['issues'])}、不同步 {len(self.items['sync'])}"); [print('  ', i) for i in self.items['issues'] + self.items['sync'][:6]]
        await self.b.close()


async def game(r, a):
    A = await r.player('A390'); code = await r.host(A, a.mode); r.note('房號 ' + str(code)); await A.shot('01-lobby-alone')
    others = [t for t in DEVICES if t != 'A390'][:a.players - 1]
    for t in others: await r.join(await r.player(t, room=code))
    await asyncio.sleep(1); await asyncio.gather(*[p.shot('01-lobby') for p in r.pl.values()])
    await A.tap('start'); await A.page.evaluate(f'__test.speed({a.speed})'); done = []
    tasks = [asyncio.create_task(p.loop()) for p in r.pl.values()] + [asyncio.create_task(r.monitor(lambda: bool(done)))]
    ok = await r.over(1200 / a.speed + 300); await asyncio.sleep(3)
    if ok and a.again:
        r.gameno = 2; await A.tap('again'); await asyncio.sleep(1); await A.page.evaluate(f'__test.speed({a.speed})'); await asyncio.sleep(6 / a.speed); s = await A.state(); r.note(f"再玩一場：{s['v']['phase']} 主人 {s['v']['ownerId']}"); ok = await r.over(1200 / a.speed + 300); await asyncio.sleep(3)
    done.append(1); [setattr(p, 'stop', True) for p in r.pl.values()]; await asyncio.wait(tasks, timeout=5)


async def solo(r, a):
    """單人試玩：只截圖＋照操作走。主人局也自己玩。"""
    p = await r.player('A390'); await asyncio.sleep(.5); await p.shot('s0-home'); await p.tap('solo'); await asyncio.sleep(.5)
    for i in range(3):
        await asyncio.sleep(.9); await p.shot(f's1-howto{i}'); await p.tap('next'); await asyncio.sleep(.2)
    await r.lobby(p); await p.shot('s2-lobby'); a.mode and await p.tap('mode-' + a.mode); await p.tap('start'); await p.page.evaluate(f'__test.speed({a.speed})')
    done = []; ts = [asyncio.create_task(p.loop()), asyncio.create_task(r.monitor(lambda: bool(done)))]; await r.over(1200 / a.speed + 200); done.append(1); await asyncio.sleep(3); p.stop = True; await asyncio.wait(ts, timeout=5)


SIZES = {'p390': (390, 844), 'p360': (360, 640), 'p320': (320, 568), 'l844': (844, 390), 'l667': (667, 375), 'tab768': (768, 1024), 'd1920': (1920, 1000)}

async def layout(r, a):
    """一台裝置單人開局塞滿 6 人，停住時間，把每個畫面換成各種尺寸各拍一張（這裡允許用 __test.send 推進流程）。"""
    p = await r.player('A390', dict(viewport=dict(width=390, height=844), has_touch=True, is_mobile=True)); pg = p.page; sizes = {k: v for k, v in SIZES.items() if not a.sizes or k in a.sizes.split(',')}
    async def snap(name):
        for k, (w, h) in sizes.items():
            await pg.set_viewport_size(dict(width=w, height=h)); await asyncio.sleep(.55); f = f'{r.dir}/{name}-{k}.png'; await pg.screenshot(path=f)
            for x in await pg.evaluate(AUDIT): r.audit(k, name, x)
        await pg.set_viewport_size(dict(width=390, height=844)); r.note('拍好 ' + name)
    async def until(expr, speed=3, limit=150):
        await pg.evaluate(f'__test.speed({speed})')
        try: await pg.wait_for_function(expr, timeout=limit * 1000, polling=30)
        except Exception: r.issue('layout', '等不到 ' + expr)
        await pg.evaluate('__test.speed(0)'); await asyncio.sleep(.3)
    send = lambda m: pg.evaluate('m => __test.send(m)', m)
    ph = lambda q: f"__test.view && __test.view.phase === '{q}'"
    await snap('00home'); await p.tap('set'); await asyncio.sleep(.3); await snap('01set'); await p.tap('close'); await asyncio.sleep(.2)
    await p.tap('host'); await asyncio.sleep(.3)
    for nm, (w, h) in dict(kb390=(390, 508), kb360=(360, 370), kbland=(844, 190)).items():   # 鍵盤彈出後剩下的高度
        await pg.set_viewport_size(dict(width=w, height=h)); await asyncio.sleep(.4); await pg.screenshot(path=f'{r.dir}/02name-{nm}.png'); [r.audit(nm, '02name', x) for x in await pg.evaluate(AUDIT)]
    await pg.set_viewport_size(dict(width=390, height=844)); await p.tap('close'); await asyncio.sleep(.2); await p.tap('join'); await asyncio.sleep(.3)
    for nm, (w, h) in dict(kb390=(390, 508), kb360=(360, 370)).items():
        await pg.set_viewport_size(dict(width=w, height=h)); await asyncio.sleep(.4); await pg.screenshot(path=f'{r.dir}/02join-{nm}.png'); [r.audit(nm, '02join', x) for x in await pg.evaluate(AUDIT)]
    await pg.set_viewport_size(dict(width=390, height=844)); await p.tap('close'); await asyncio.sleep(.2); await p.tap('howto'); await asyncio.sleep(1.4); await snap('03howto'); await p.tap('skip'); await asyncio.sleep(.3)
    p.name = '王大明先生你好'; await p.tap('host'); await asyncio.sleep(.2); await pg.fill('#nm', p.name); await p.tap('go'); await r.lobby(p)
    for _ in range(a.players - 1): await p.tap('addbot'); await asyncio.sleep(.15)
    await snap('04lobby'); await p.tap('qr'); await asyncio.sleep(.5); await snap('05qr'); await p.tap('close'); await asyncio.sleep(.2); await p.tap('mode-' + a.mode)
    await pg.evaluate("__test.app.session.start('p0', 7)"); full = a.mode == 'full'   # 指定自己先當主人，兩種角色的畫面都拍得到
    for rd, who in ((1, 'o'), (2, 'd')):
        n = f'{rd}{who}'; await until(ph('leave') + f' && __test.view.round === {rd} && __test.view.left < 3.2', 1); await snap(n + '1leave')
        if full:
            if who == 'o': await until(ph('mischief') + ' && __test.view.left < 34'); await snap(n + '2office'); await send(dict(t='cam', room=1)); await until('__test.view.office.live', 1); await snap(n + '2live')
            else: await until(ph('mischief') + ' && __test.view.left < 40'); await snap(n + '2house')
        else: await until(ph('pick') + ' && __test.view.left < 7'); await snap(n + '2pick')
        await until(ph('keys') + ' && __test.view.left < 6'); await snap(n + '3keys'); await until(ph('interrogate') + ('' if who == 'o' else ' && !__test.view.court.ask')); await snap(n + '4court')
        if who == 'o':
            first = await pg.evaluate('__test.view.court.objects[0].id'); await p.tap('ev-' + first); await asyncio.sleep(.3); await snap(n + '4picked'); await p.tap('ask')
        await until("__test.view.court && __test.view.court.ask && __test.view.court.ask.stage === 'react' && __test.view.court.ask.left < 1.5", 1); await snap(n + '4react')
        await until("__test.view.court && __test.view.court.ask && __test.view.court.ask.stage === 'reveal' && __test.view.court.ask.left < 2", 1); await snap(n + '4reveal')
        if who == 'o':
            await until('!__test.view.court.ask', 1)
            await pg.evaluate("() => { const v = __test.view, d = v.court.dogs.map(x => x.id); v.court.objects.forEach((o, i) => __test.send({ t: 'assign', objId: o.id, to: d[Math.floor(i / 2) % d.length] })) }")
            for t in ('timeline', 'photo', 'log'):
                if await p.tap(t): await asyncio.sleep(.4); await snap(n + '4doc-' + t); await p.tap('close'); await asyncio.sleep(.2)
            await send(dict(t='submit')); await until(ph('verdict'), 1); await snap(n + '5verdict'); await send(dict(t='submit'))
        else: await until(ph('verdict') + ' && Object.keys(__test.view.court.assign).length > 1'); await snap(n + '5verdict')
        per = 6 if full else 4.5
        for i, f in ((0, .15), (0, .6), (0, .95), (1, .95)): await until(ph('truth') + f' && __test.view.total - __test.view.left >= {per * (i + f)}', 1); await snap(f'{n}6truth{i}-{f}')
        await until(ph('truth') + ' && __test.view.left < 1.5'); await snap(n + '6truth-end'); await until(ph('score'), 1); await pg.evaluate('__test.speed(.01)'); await asyncio.sleep(2); await snap(n + '7score')
    await pg.evaluate("__test.speed(8); window.__rd = setInterval(() => { const v = __test.view; if (v && ['truth','score'].includes(v.phase)) __test.send({ t: 'ready' }) }, 200)"); await until(ph('final'), 8, 200); await asyncio.sleep(2.5); await snap('8final')


async def broken(r, a):
    """意外狀況：重新整理、離開、房主凍住、中途加入、只剩電腦、房主離開。"""
    A = await r.player('A390', seen=True); code = await r.host(A, a.mode); B = await r.player('B390', room=code, seen=True); await r.join(B); C = await r.player('C360', room=code, seen=True); await r.join(C)
    await A.tap('start'); loops = [asyncio.create_task(p.loop()) for p in (A, B, C)]; mon = asyncio.create_task(r.monitor(lambda: False))
    async def look(p, tag):
        s = await p.state(); v = s and s.get('v'); bar = await p.page.evaluate("[document.querySelector('.netbar.on')?.textContent, document.querySelector('.toast.on')?.textContent, document.querySelector('.sheet')?.innerText, document.querySelector('.say')?.textContent].map(x => x || '')")
        r.note(f"   {tag} {p.tag}: 畫面={s and s['key']} 階段={v and v['phase']} 左={s and s.get('left') and round(s['left'])} 訊息={bar}"); return s
    async def phase(p, q, limit=120):
        end = time.time() + limit
        while time.time() < end:
            if p.st and p.st.get('v') and p.st['v']['phase'] == q: return True
            await asyncio.sleep(.1)
        r.issue(p.tag, f'等不到 {q}'); return False
    await phase(A, 'interrogate'); await asyncio.sleep(2)
    r.note('① B 重新整理'); B.play = False; t = time.time(); await B.page.reload(); await B.page.wait_for_function('window.__test'); await asyncio.sleep(.6); await B.shot('b1-reload-0.6s')
    while time.time() - t < 20 and not ((await B.state()) or {}).get('v'): await asyncio.sleep(.1)
    r.note(f'   B 回到遊戲花了 {time.time() - t:.1f} 秒'); await asyncio.sleep(1); await look(B, '重整後'); await B.shot('b1-reload-back'); B.reset(); B.play = True
    r.note('② 中途加入 E'); E = await r.player('E390', DEVICES['A390'], '晚到的人', code, seen=True); await E.page.wait_for_selector('#nm'); await E.page.fill('#nm', '晚到的人'); await E.tap('go'); await asyncio.sleep(3); await look(E, '中途加入'); await E.shot('b2-late')
    r.note('③ C 直接關掉分頁'); C.stop = True; await C.page.close(); await asyncio.sleep(3); await look(A, 'C 走後 3 秒'); await A.shot('b3-left-3s'); r.note('   名單 ' + str(A.st['lobby']['players'])); await asyncio.sleep(9); await A.state(); r.note('   12 秒後 C 是電腦代打？ ' + str([p for p in (A.st.get('v') or {}).get('players', []) if p['name'].startswith('王大')])); await A.shot('b3-left-12s')
    r.note('④ 房主手機睡著 7 秒'); 
    before = (B.st.get('v') or {}).get('phase'); A.play = False; A.stop = True; loops[0].cancel(); await asyncio.sleep(.3); L0 = (await A.state())['left']
    # 主執行緒整個停住 7 秒＝手機鎖屏／切到別的 App
    await A.page.evaluate("setTimeout(() => { const e = Date.now() + 7000; while (Date.now() < e); }, 50)"); await asyncio.sleep(5); await look(B, '凍住 5 秒'); await B.shot('b4-host-frozen'); await asyncio.sleep(4); r.note(f"   睡 7 秒後倒數 {L0:.0f} → {(await A.state())['left']:.0f}"); A.stop = False; loops[0] = asyncio.create_task(A.loop()); await look(B, '醒來後'); await look(A, '醒來後'); await A.shot('b4-host-awake'); A.play = True
    r.note('⑤ 打到最後（加速）'); r.fast = 6; await A.page.evaluate('__test.speed(6)'); await phase(B, 'final', 300); await asyncio.sleep(3); await look(E, '結局時'); await E.shot('b5-late-final')
    await A.tap('again'); await asyncio.sleep(2.5); await A.page.evaluate('__test.speed(1)'); await look(E, '再來一場'); s = await look(A, '再來一場'); r.note('   名單 ' + str([(p['name'], p['bot'], p['on']) for p in s['v']['players']])); E.st and E.st.get('v') or r.issue('E', '再來一場後，中途加入的人沒有進到遊戲'); await E.shot('b5-late-again')
    r.note('⑥ 其他真人都走，只剩房主'); 
    for p in (B, E):
        p.stop = True; await asyncio.sleep(.3); await p.tap('gear'); await asyncio.sleep(.4); await p.shot('b6-settings'); await p.tap('set-leave'); await asyncio.sleep(.4); await p.shot('b6-leaveask'); await p.tap('leave-yes'); await asyncio.sleep(.5); await look(p, '離開後')
    await asyncio.sleep(1.5); await look(A, '只剩房主'); await A.page.evaluate('__test.speed(6)'); ok = await phase(A, 'final', 300); r.note(f'   只剩電腦能打完：{ok}'); await asyncio.sleep(2.5); await A.shot('b6-alone-final')
    r.note('⑦ 換狗換玩法回大廳、房主離開'); await A.tap('tolobby'); await asyncio.sleep(1); await look(A, '回大廳'); await A.shot('b7-lobby'); await E.page.goto(r.url(code)); await E.page.wait_for_function('window.__test'); await asyncio.sleep(3); await look(E, '再加入'); await E.shot('b7-rejoin')
    if (E.st or {}).get('key') != 'lobby': await E.page.fill('#nm', '晚到的人'); await E.tap('go'); await asyncio.sleep(3); await look(E, '再加入2')
    A.stop = True; await asyncio.sleep(.3); await A.page.reload(); await A.page.wait_for_function('window.__test'); await asyncio.sleep(4); await look(A, '房主重整'); await A.shot('b7-host-reload'); await look(E, '房主重整 4 秒'); await E.shot('b7-guest-after-host-gone'); await asyncio.sleep(12); await look(E, '房主重整 16 秒'); await E.shot('b7-guest-16s')
    mon.cancel()


async def touch(r, a):
    """手指操作的死角：雙指同時按、拖完再點、快速連點、尾巴＋指人＋叫 三件事一起做。"""
    A = await r.player('A390', seen=True); code = await r.host(A, 'quick'); B = await r.player('B390', room=code, seen=True); await r.join(B); await A.tap('addbot'); await asyncio.sleep(.3); await A.page.evaluate("__test.app.session.start('p0')"); await A.page.evaluate('__test.speed(4)')
    await B.page.wait_for_function("__test.view && __test.view.phase === 'interrogate'", timeout=60000); await A.page.evaluate('__test.speed(1)'); await asyncio.sleep(.5)
    if (await B.state())['v']['me']['role'] == 'owner': A, B = B, A
    s = await A.state(); ob = [o['id'] for o in s['v']['court']['objects']]; await A.tap('ev-' + ob[0]); await asyncio.sleep(.3); await A.tap('ask'); await asyncio.sleep(.7)
    b = await B.box('[data-t=tail]'); await B.h.down(b['cx'], b['cy'], 1); await asyncio.sleep(.3); await B.tap('slot-cat', finger=2); await asyncio.sleep(.4); s = await B.state(); c = s['v']['court']; me = next(d for d in c['dogs'] if d['id'] == s['me']); r.note(f"一手壓尾巴、另一手點嫌犯：point={me['point']}"); me['point'] or r.issue('B', '一手壓著尾巴時，另一手點嫌犯沒有反應')
    n0 = await B.page.evaluate("__pt.ev.filter(e=>e==='bark').length"); await B.tap('bark', finger=3, hold=.25); await asyncio.sleep(.4); r.note(f"一手壓尾巴、另一手叫：叫聲事件 +{await B.page.evaluate('__pt.ev.filter(e=>e===' + chr(34) + 'bark' + chr(34) + ').length') - n0}")
    await B.h.up(1); await asyncio.sleep(.1); await B.tap('slot-cat'); await asyncio.sleep(.4); s = await B.state(); c = s['v']['court']; me = next((d for d in c['dogs'] if d['id'] == s['me']), {}); r.note(f"放開尾巴後再點：point={me.get('point')}")
    await A.page.wait_for_function('__test.view.court && !__test.view.court.ask', timeout=15000); await asyncio.sleep(.4); dog = [d['id'] for d in c['dogs']]
    async def drag(o, to):
        x, y = await A.box(f'[data-t="ev-{o}"]'), await A.box(f'[data-t="slot-{to}"]'); await A.h.down(x['cx'], x['cy'], 4)
        for k in range(1, 9): await A.h.move(x['cx'] + (y['cx'] - x['cx']) * k / 8, x['cy'] + (y['cy'] - x['cy']) * k / 8, 4); await asyncio.sleep(.03)
        await A.h.up(4); await asyncio.sleep(.35)
    async def asg(): return (await A.state())['v']['court']['assign']
    await drag(ob[0], dog[0]); r.note('拖第一件：' + str(await asg())); await A.tap('ev-' + ob[1]); await asyncio.sleep(.3); sel = await A.page.evaluate('__test.app.screen.sel'); r.note(f'拖完馬上點另一件：選到 {sel}'); sel == ob[1] or r.issue('A', '拖完一件之後，下一次點證物會被吃掉（要點兩次）')
    if sel != ob[1]: await A.tap('ev-' + ob[1]); await asyncio.sleep(.2)
    await A.tap('slot-' + dog[0]); await asyncio.sleep(.3); r.note('點選指派：' + str(await asg()))
    if len(ob) > 2: await drag(ob[2], dog[0]); r.note('第三件給同一隻：' + str(await asg()) + ' 提示：' + await A.page.evaluate("document.querySelector('.say').textContent")); await A.shot('t-third')
    x = await A.box(f'[data-t="ev-{ob[0]}"]'); await A.h.down(x['cx'], x['cy'], 4)
    for k in range(6): await A.h.move(x['cx'], x['cy'] + k * 4, 4)
    await A.h.up(4); await asyncio.sleep(.3); r.note('拖一點點又放開：' + str(await asg()))
    await drag(ob[0], 'cat'); r.note('改拖給貓：' + str(await asg())); await A.tap('submit'); await asyncio.sleep(.3); r.note('按不問了第一下：' + await A.page.evaluate("document.querySelector('[data-t=submit]').innerText + '／' + __test.view.phase")); await A.shot('t-sure')
    r.note('── 「看頒獎」連點兩下會不會按到結局畫面的別顆 ──'); H = A if A.st['host'] else B; await H.page.evaluate("__test.speed(8); setInterval(() => { const v = __test.view; if (v && v.phase === 'truth') __test.send({ t: 'ready' }) }, 100)"); await H.page.wait_for_function("__test.view.phase === 'score' && __test.view.round === __test.view.rounds", timeout=120000); await H.page.evaluate('__test.speed(.2)'); await asyncio.sleep(1.2); b = await H.box('[data-t=ready]'); await H.shot('t-score-last')
    o = B if H is A else A; await o.tap('ready'); await asyncio.sleep(.5); await H.h.tap(b['cx'], b['cy']); await asyncio.sleep(.22); await H.h.tap(b['cx'], b['cy']); await asyncio.sleep(1.2); s = await H.state(); r.note(f"   連點中央：{s['key']} {s.get('v') and s['v']['phase']}"); s.get('v') or r.issue('A', '「看頒獎」連點兩下，全場被帶回大廳'); await H.shot('t-final')
    f = {t: await H.box(f'[data-t={t}]') for t in ('again', 'share', 'tolobby')}; r.note(f"   看頒獎 y {b['y']:.0f}~{b['y'] + b['h']:.0f}；結局按鈕 " + str({k: (round(q['x']), round(q['y']), round(q['x'] + q['w']), round(q['y'] + q['h'])) for k, q in f.items() if q}))


async def main():
    q = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); q.add_argument('what', choices=['game', 'solo', 'break', 'layout', 'touch'])
    for k, d in dict(base='http://127.0.0.1:8791', peer='127.0.0.1:9791', out='/tmp/pt/shots', chrome='/usr/bin/google-chrome', mode='full', tag='', sizes='').items(): q.add_argument('--' + k, default=d)
    q.add_argument('--speed', type=float, default=1); q.add_argument('--dpr', type=float, default=1); q.add_argument('--players', type=int, default=4); q.add_argument('--seed', type=int, default=1)
    q.add_argument('--again', action='store_true'); q.add_argument('--docs', action='store_true', help='主人審問時打開三份資料截圖'); q.add_argument('--skip', action='store_true', help='真相看完就按「看完了」'); a = q.parse_args()
    r = Run(a, a.tag or f'{a.what}-{a.mode}')
    async with async_playwright() as pw:
        await r.start(pw)
        try: await globals()[{'break': 'broken'}.get(a.what, a.what)](r, a)
        finally: await r.finish()

if __name__ == '__main__': asyncio.run(main())
