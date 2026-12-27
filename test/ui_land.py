"""手機橫放：每個關鍵按鈕都要真的按得到（在畫面裡、上面沒有東西蓋住）。"""
from ui_lib import *
HIT = """s => { const e = document.querySelector(s); if (!e) return 'none'; const r = e.getBoundingClientRect(), p = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && e.contains(p) }"""
def hit(p, t): assert p.evaluate(HIT, f'[data-t="{t}"]') is True, (p.tag, t, '按不到')
with Rig() as R:
    for sz in ['se', 'land']:
        p = R.page(sz, name='小明'); p.wait_for_timeout(700); shot(p, f'l-home-{sz}'); [hit(p, t) for t in ['host', 'join', 'solo', 'howto', 'set']]; print(sz, overflow(p))
        h = R.page(sz, name='小明'); T(h, 'host').click(); T(h, 'go').click(); T(h, 'start').wait_for(timeout=20000); h.wait_for_timeout(400); shot(h, f'l-lobby-{sz}'); [hit(h, 'dog-' + d) for d in ['yuan', 'mochi', 'awoo', 'chili', 'sugar', 'dou']]; [hit(h, t) for t in ['start', 'mode-quick', 'leave', 'gear', 'copy']]; print(overflow(h)); h.context.close()
        T(p, 'solo').click(); T(p, 'mode-full').click(); [T(p, 'addbot').click() for _ in range(2)]; p.evaluate("__test.session.start('b1',7)"); until(p, "v.phase==='mischief'"); p.wait_for_timeout(600); hit(p, 'bite'); shot(p, f'l-house-{sz}'); p.evaluate('__test.speed(8)')
        until(p, "v.court&&v.court.ask&&v.court.ask.stage==='react'", 60000); p.evaluate('__test.speed(0.3)'); p.wait_for_function('__test.app.screen.step >= 2', timeout=12000); p.wait_for_timeout(200); hit(p, 'tail'); hit(p, 'bark'); shot(p, f'l-react-{sz}'); p.evaluate('__test.speed(8)'); until(p, "v.phase==='truth'", 60000); p.evaluate('__test.speed(1)'); p.wait_for_timeout(5200); hit(p, 'ready'); shot(p, f'l-truth-{sz}')
        T(p, 'ready').click(); until(p, "v.phase==='score'"); p.wait_for_timeout(1500); hit(p, 'ready'); hit(p, 'postcard'); shot(p, f'l-score-{sz}'); print(overflow(p))
        p.evaluate("__test.session.start('p0',11);__test.speed(8)"); until(p, "v.phase==='interrogate'", 60000); p.evaluate('__test.speed(0.5)'); p.wait_for_timeout(1000); p.locator('.ev').first.click(); p.wait_for_timeout(200); hit(p, 'ask'); shot(p, f'l-own-{sz}'); assert p.evaluate(HIT, '[data-t=submit]') is not True, '還沒問過話不該能判決'; T(p, 'ask').click(); until(p, 'v.court.log.length&&!v.court.ask', 40000); p.evaluate('__test.speed(1)'); p.wait_for_timeout(900); hit(p, 'submit'); hit(p, 'log'); shot(p, f'l-own2-{sz}'); print(overflow(p))
        p.evaluate('__test.speed(60)'); until(p, "v.phase==='final'", 200000); p.evaluate('__test.speed(1)'); p.wait_for_timeout(4500); [hit(p, t) for t in ['again', 'share', 'postcard', 'tolobby']]; shot(p, f'l-final-{sz}'); T(p, 'again').click(); until(p, "v.phase==='leave'"); p.context.close(); print(sz, 'OK')
    print(R.errors)
