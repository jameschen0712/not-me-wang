#!/usr/bin/env python3
"""用遊戲自己的美術重新產生 icon-180.png、icon-512.png、og.png。
用法：python3 tools/make-icons.py（需要 playwright 與 Chrome；CHROME 環境變數可指定路徑）
favicon.svg 是手寫的簡化版冤冤，16px 也看得懂，不由這支產生。"""
import base64, functools, http.server, os, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

JS = r'''async () => {
  const A = await import('/src/art/index.js'), { heightWall } = await import('/src/ui/wall.js');
  const make = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c.toDataURL('image/png').split(',')[1]; };
  // 大頭：滿版黃底（系統會自己切圓角），冤冤的臉佔滿
  const icon = (x, w) => {
    x.fillStyle = '#ffcf24'; x.fillRect(0, 0, w, w);
    x.save(); x.translate(w / 2, w / 2); x.fillStyle = '#ffdc5a'; for (let i = 0; i < 12; i++) { x.rotate(Math.PI / 6); x.beginPath(); x.moveTo(0, 0); x.lineTo(-w * 0.13, -w); x.lineTo(w * 0.13, -w); x.fill(); } x.restore();
    A.drawDogFace(x, 'yuan', w * 0.585, w * 0.645, w * 1.17, { t: 2.2, mood: 'neutral', tail: 1, look: { x: 0, y: -0.15 } });
  };
  // 名場面：三隻狗互指，處長旁觀
  const og = (x, w, h) => {
    heightWall(x, w, h, { floor: 0.9, wains: 0.5, num: false });
    const F = { mochi: [222, 408, 400], yuan: [610, 402, 430], awoo: [966, 402, 400] };
    const at = (d, u, v) => [F[d][0] + F[d][2] * u, F[d][1] + F[d][2] * v];
    const face = (d, o) => A.drawDogFace(x, d, ...F[d], { t: 1.32, ...o });
    face('mochi', { mood: 'angry', hide: 'right', tail: -0.4 });
    face('awoo', { mood: 'shock', hide: 'left', tail: 0.4 });
    face('yuan', { mood: 'innocent', crumbs: ['white'], hide: 'right', tail: -1, look: { x: 0, y: 0 } });
    const arm = (d, u, v, X, Y) => A.drawDogArm(x, d, ...at(d, u, v), X, Y, F[d][2]);
    arm('mochi', 0.15, 0.29, ...at('yuan', -0.36, 0.16));
    arm('awoo', -0.19, 0.29, ...at('yuan', 0.26, 0.05));
    arm('yuan', 0.1, 0.3, ...at('awoo', -0.3, 0.33));
    A.drawLogo(x, w / 2, 118, 700, { t: 0.35 });
  };
  return { 'icon-180.png': make(180, 180, icon), 'icon-512.png': make(512, 512, icon), 'og.png': make(1200, 630, og) };
}'''

srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
    pg = b.new_page(); pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/docs/SPEC.md')
    for name, data in pg.evaluate(JS).items():
        with open(os.path.join(ROOT, name), 'wb') as f: f.write(base64.b64decode(data))
        print(name, os.path.getsize(os.path.join(ROOT, name)))
    b.close()
srv.shutdown()
