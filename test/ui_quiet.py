"""坐在一起時，狗的手機在拆家／挑東西階段不能播會洩漏自己行為的聲音；主人的手機照常；汪鍵按下就出聲。"""
from ui_lib import *
OK = {'shout', 'camwarn', 'camon', 'keys', 'door', 'ownerSigh', 'knock', 'tick', 'bell'}
JS = "__test.log.splice(0).filter(x=>x[1]).map(x=>x[0])"
with Rig() as R:
    h = R.page('phone', name='小明'); T(h, 'host').click(); T(h, 'go').click(); T(h, 'start').wait_for(timeout=20000); code = T(h, 'code').inner_text()
    g = R.page('phone', url=BASE + f'&room={code}', name='阿美'); T(g, 'go').click(); T(g, 'start').wait_for(timeout=20000); T(h, 'addbot').click(); h.wait_for_timeout(300)
    for together in [False, True]:
        T(h, 'sit-together' if together else 'sit-apart').click(); shot(h, 'q-lobby')
        for mode in ['full', 'quick']:
            T(h, 'mode-' + mode).click(); h.wait_for_timeout(300); [p.evaluate("__test.log.on=true;__test.log.length=0;window.B=[];navigator.vibrate=x=>{B.push(x);return true}") for p in (h, g)]
            h.evaluate("__test.session.start('p0',7)"); until(g, "v.me.role==='dog'&&(v.phase==='mischief'||v.phase==='pick')"); g.evaluate("__test.log.length=0")
            if mode == 'full': g.keyboard.down('Space'); g.wait_for_timeout(11000); g.keyboard.up('Space')
            else:
                g.locator('.pk').nth(2).click(); g.wait_for_timeout(2200); T(g, 'pickdone').click(); T(h, 'knock').click(); h.wait_for_timeout(300); shot(h, 'q-knock'); shot(g, 'q-pick')
            got, own, vib = g.evaluate(JS), h.evaluate(JS), g.evaluate('B.length'); leak = [x for x in got if x not in OK]
            print('坐一起' if together else '各自玩', mode, '狗播了', sorted(set(got)), '主人播了', sorted(set(own)), '震動', vib); assert bool(leak) != together, leak; assert vib > 0
            h.evaluate('__test.speed(12)'); until(h, 'v.court', 60000); h.evaluate('__test.speed(1)'); h.evaluate('__test.session.toLobby()'); T(g, 'start').wait_for(); h.wait_for_timeout(300)
    print(R.errors)
