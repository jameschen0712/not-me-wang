"""敲門、斷線的狗、換玩法要確認、換畫面後 0.8 秒防誤按、半路加入。"""
from ui_lib import *
with Rig() as R:
    h = R.page('phone', name='小明'); T(h, 'host').click(); T(h, 'go').click(); T(h, 'start').wait_for(timeout=20000); code = T(h, 'code').inner_text(); P = [h]
    for nm in ['阿美', '大雄']: p = R.page('small', url=BASE + f'&room={code}', name=nm); T(p, 'go').click(); T(p, 'start').wait_for(timeout=20000); P.append(p)
    T(h, 'mode-quick').click(); h.wait_for_timeout(1000); h.evaluate("__test.session.start('p0',3)"); [until(p, "v.phase==='pick'") for p in P]
    h.locator('.waiting canvas').click(); P[1].locator('.alarm.on').wait_for(timeout=2000); shot(P[1], 'z-knock-dog'); h.wait_for_timeout(500); h.locator('.waiting canvas').click(); shot(h, 'z-knock-owner'); print('敲門 OK')
    late = R.page('phone', url=BASE + f'&room={code}', name='晚到'); T(late, 'go').click(); late.locator('.late').wait_for(timeout=20000); late.wait_for_timeout(400); shot(late, 'z-late'); print('半路加入 OK')
    until(h, "v.phase==='interrogate'", 40000); P[2].context.close(); h.wait_for_function("__test.view.players.some(p=>!p.on)", timeout=15000); h.wait_for_timeout(400); shot(h, 'z-off'); assert h.locator('.ok.off.on').count() == 1; print('斷線小牌 OK')
    h.evaluate('__test.speed(12)'); until(h, "v.phase==='score'", 90000); T(h, 'ready').click(); assert view(h, "v.phase==='score'&&!v.players[0].ready"), '剛換畫面不該能按'
    until(h, "v.phase==='final'", 200000); h.evaluate('__test.speed(1)'); h.wait_for_timeout(1000); T(h, 'tolobby').click(); h.wait_for_timeout(300); shot(h, 'z-confirm'); T(h, 'tolobby-yes').click(); T(P[1], 'start').wait_for(timeout=8000); T(late, 'start').wait_for(timeout=8000); print('回大廳 OK，玩家', h.locator('.pl b').all_inner_texts()); print(R.errors)
