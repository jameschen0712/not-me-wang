"""畫面測試共用：開瀏覽器、截圖、收集錯誤。先跑 node tools/serve.mjs 8282 9292"""
import os
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8282/?peer=localhost:9292&test=1'
OUT = os.environ.get('UI_OUT', '/tmp/ui'); os.makedirs(OUT, exist_ok=True)
SIZES = {'phone': (390, 844), 'small': (360, 640), 'pc': (1440, 900), 'land': (844, 390), 'se': (667, 375)}

class Rig:
    def __enter__(self):
        self.pw = sync_playwright().start()
        self.b = self.pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'])
        self.errors = []; return self
    def __exit__(self, *a): self.b.close(); self.pw.stop()
    def page(self, size='phone', url=BASE, seen=True, name='玩家', **kw):
        w, h = SIZES[size]; touch = size != 'pc'
        c = self.b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=kw.pop('dpr', 1), has_touch=touch, is_mobile=touch, locale='zh-TW', **kw)
        if seen: c.add_init_script("try{localStorage.setItem('nmw.seen','1')}catch(e){}")
        c.add_init_script(f"try{{localStorage.setItem('nmw.name',JSON.stringify('{name}'))}}catch(e){{}}")
        p = c.new_page(); p.tag = f'{name}/{size}'
        p.on('pageerror', lambda e: self.errors.append((p.tag, 'pageerror', str(e)[:300])))
        p.on('console', lambda m: self.errors.append((p.tag, m.type, m.text[:300])) if m.type in ('error', 'warning') else None)
        p.goto(url); p.wait_for_selector('[data-t=host],[data-t=go]'); return p

def shot(p, name): p.screenshot(path=f'{OUT}/{name}.png')
def T(p, t): return p.locator(f'[data-t="{t}"]')
def view(p, expr): return p.evaluate(f'(() => {{ const v = window.__test.view; return v ? ({expr}) : null }})()')
def until(p, expr, ms=30000): p.wait_for_function(f'(() => {{ const v = window.__test.view; return !!(v && ({expr})) }})()', timeout=ms, polling=50)
def send(p, m): p.evaluate('m => window.__test.send(m)', m)
def overflow(p):
    """找出被切掉的文字與太小的按鈕"""
    return p.evaluate('''() => { const out = []; const W = innerWidth, H = innerHeight
      for (const b of document.querySelectorAll('button')) { const r = b.getBoundingClientRect(); if (!r.width || getComputedStyle(b).visibility === 'hidden') continue; if (r.width < 43.5 || r.height < 43.5) out.push(['小按鈕', b.innerText || b.getAttribute('aria-label'), Math.round(r.width) + 'x' + Math.round(r.height)]); const sc = b.closest('.lob-main,.paper'); if (!sc && (r.left < -1 || r.right > W + 1 || r.bottom > H + 1 || r.top < -1)) out.push(['超出畫面', b.innerText || b.getAttribute('aria-label'), [r.left, r.top, r.right, r.bottom].map(Math.round).join()]) }
      for (const e of document.querySelectorAll('b,p,span,small,strong,h1,h2,h3,label,em')) { if (e.children.length > 1 || !e.innerText) continue; const s = getComputedStyle(e); if (s.visibility === 'hidden') continue; const r = e.getBoundingClientRect(); if (!r.width) continue; if (e.scrollWidth > e.clientWidth + 2 && s.display !== 'inline') out.push(['字被切', e.innerText]); if (parseFloat(s.fontSize) < 13) out.push(['字太小', e.innerText, s.fontSize]); const q = e.closest('.lob-main,.paper'); if (!q && (r.right > W + 1 || r.left < -1)) out.push(['字超出', e.innerText]) }
      return out }''')
