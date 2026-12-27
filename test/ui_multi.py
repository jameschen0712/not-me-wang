"""四個分頁連線玩：2 支手機、1 支小手機、1 台電腦。用法 python3 test/ui_multi.py full|quick"""
import sys, time, random; from ui_lib import *
mode = sys.argv[1] if len(sys.argv) > 1 else 'full'
with Rig() as R:
    host = R.page('phone', name='小明'); T(host, 'host').click(); shot(host, f'm-{mode}-name'); T(host, 'go').click(); T(host, 'start').wait_for(timeout=20000); host.wait_for_timeout(300)
    code = T(host, 'code').inner_text(); print('房號', code); shot(host, f'm-{mode}-lobby1')
    T(host, 'qr').click(); host.wait_for_timeout(400); shot(host, f'm-{mode}-qr'); T(host, 'close').click()
    T(host, 'mode-' + mode).click()
    P = [host]
    for sz, nm in [('phone', '阿美'), ('small', '大雄哥哥'), ('pc', '小美')]:
        p = R.page(sz, url=BASE + f'&room={code}', name=nm); assert p.locator('#cd').count() == 0; shot(p, f'm-{mode}-join-{sz}'); T(p, 'go').click(); T(p, 'start').wait_for(timeout=20000); P.append(p)
    P[1].wait_for_timeout(500); T(P[1], 'dog-sugar').click(); P[1].wait_for_timeout(300); T(P[2], 'dog-sugar').click(); P[2].wait_for_timeout(400); shot(P[2], f'm-{mode}-lobby-small'); shot(P[3], f'm-{mode}-lobby-pc'); shot(host, f'm-{mode}-lobby2')
    print([o for p in P for o in overflow(p)]); assert '等房主' in T(P[2], 'start').inner_text()
    T(host, 'start').click(); names = ['h', 'p', 's', 'c']
    def snap(tag):
        for p, n in zip(P, names): shot(p, f'm-{mode}-{tag}-{n}')
        o = [(n, x) for p, n in zip(P, names) for x in overflow(p)]
        if o: print(tag, o)
    for rnd in range(1, 5):
        for p in P: until(p, f'v.round==={rnd}&&v.phase!=="leave"', 60000)
        own = next(p for p in P if view(p, 'v.me.role') == 'owner'); dogs = [p for p in P if p is not own]; print('局', rnd, '主人', own.tag)
        assert view(own, '!v.house&&!v.truthMap&&!v.mine&&!v.pick'); full = rnd <= 2
        if mode == 'full':
            for i, d in enumerate(dogs): d.keyboard.down('Space'); d.keyboard.down(['ArrowRight', 'ArrowLeft', 'ArrowRight'][i]); d.keyboard.down(['ArrowUp', 'ArrowDown', 'ArrowDown'][i])
            host.wait_for_timeout(1500); snap(f'{rnd}-mis')
            for i, d in enumerate(dogs): d.keyboard.up(['ArrowUp', 'ArrowDown', 'ArrowDown'][i])
            host.wait_for_timeout(2500)
            for i, d in enumerate(dogs): d.keyboard.up(['ArrowRight', 'ArrowLeft', 'ArrowRight'][i])
            rm = view(dogs[0], 'v.house.dogs.find(d=>d.id===v.me.id).room'); T(own, f'cam-{rm}').click(); host.wait_for_timeout(350); snap(f'{rnd}-warn'); host.wait_for_timeout(1200); snap(f'{rnd}-live')
            T(own, 'shout').click(); host.wait_for_timeout(500); snap(f'{rnd}-shout'); dogs[0].keyboard.up('Space'); host.wait_for_timeout(900); snap(f'{rnd}-heard'); print('  嘴巴沒停：', view(own, 'v.office.shouts[0].heard.length')); 
            for d in dogs: d.keyboard.up('Space')
            host.evaluate('__test.speed(8)')
        else:
            for k in range(3):
                for d in dogs:
                    o = view(d, "v.pick&&!v.pick.busy&&(v.pick.objects.find(o=>o.owner===v.me.id&&o.level<3)||v.pick.objects.find(o=>!o.owner)||{}).id")
                    if o: T(d, 'pick-' + o).click()
                host.wait_for_timeout(700); 
                if k == 0: snap(f'{rnd}-pick')
                host.wait_for_timeout(1200)
        for p in P: until(p, "v.phase==='keys'", 60000)
        host.evaluate('__test.speed(1)'); host.wait_for_timeout(500); snap(f'{rnd}-keys')
        for p in P: until(p, "v.phase==='interrogate'", 60000)
        if mode == 'full': assert len(set(view(p, 'JSON.stringify(v.court.photos.map(q=>[q.room,q.at,q.dogs.length]))') for p in P)) == 1; print('  照片', view(P[-1], 'v.court.photos.length'))
        assert [view(p, '!!v.court.canJudge') for p in P] == [False] * len(P)
        host.wait_for_timeout(900)
        for q in range(1 if rnd > 1 else 2):
            host.evaluate('__test.speed(0.35)'); own.locator('.ev').nth(q).click(); T(own, 'ask').click(); 
            for d in dogs: until(d, "v.court.ask&&v.court.ask.stage==='react'")
            for i, d in enumerate(dogs): d.locator('.slot:not(.me)').nth(i % 3).click(); 
            b = T(dogs[0], 'bark').bounding_box(); dogs[0].mouse.move(b['x'] + 30, b['y'] + b['height'] - 20); dogs[0].mouse.down(); host.wait_for_timeout(500); snap(f'{rnd}-react{q}'); dogs[0].mouse.up(); assert own.locator('.bet').count() == 0, '主人看得到賭注就洩密了'; assert all(d.locator('.bet').count() == 3 for d in dogs)
            until(own, "v.court.ask&&v.court.ask.stage==='reveal'"); host.wait_for_timeout(900); snap(f'{rnd}-reveal{q}'); host.evaluate('__test.speed(1)'); until(own, '!v.court.ask'); host.wait_for_timeout(900)
        own.locator('.ev').nth(0).click(); own.locator('.slot').nth(0).click(); own.wait_for_timeout(900); snap(f'{rnd}-verdict'); T(own, 'submit').click()
        for p in P: until(p, "v.phase==='truth'")
        same = [view(p, 'JSON.stringify(v.truth.items.map(i=>[i.objId,i.culprit,i.hit,i.clip&&i.clip.frames.length,i.believed]))') for p in P]; assert len(set(same)) == 1, same
        if full: host.wait_for_timeout(1500); snap(f'{rnd}-truth-a'); host.wait_for_timeout(1700); snap(f'{rnd}-truth-b'); host.wait_for_timeout(1500); snap(f'{rnd}-truth-c')
        host.wait_for_timeout(900)
        for p in P: T(p, 'ready').click()
        for p in P: until(p, "v.phase==='score'", 20000)
        host.wait_for_timeout(1500); snap(f'{rnd}-score')
        for p in P: T(p, 'ready').click()
    for p in P: until(p, "v.phase==='final'", 30000)
    host.wait_for_timeout(1500); snap('final')
    with host.expect_download() as d: host.evaluate("Object.defineProperty(navigator,'canShare',{value:undefined})"); T(host, 'share').click()
    d.value.save_as(f'{OUT}/m-{mode}-share.png')
    last = view(host, "[...v.score.rows].sort((a,b)=>a.after-b.after)[0].id"); T(host, 'again').click(); until(P[2], "v.phase==='leave'&&v.round===1"); assert view(P[2], 'v.ownerId') == last; print('再來一場：上一場最後一名先當主人 OK')
    # 斷線與回來：重新整理要回到同一個位子
    pid = view(P[1], 'v.me.id'); P[1].reload(); until(P[1], 'true', 20000); assert view(P[1], 'v.me.id') == pid; print('重新整理後回到原位 OK'); P[1].wait_for_timeout(300); shot(P[1], f'm-{mode}-back')
    # 有人離開、房主離開
    until(P[2], "v.phase!=='leave'"); P[2].wait_for_timeout(500); host.evaluate('__test.speed(0.3)')   # 換階段會收抽屜，等進了下一階段再開
    T(P[2], 'gear').click(); P[2].wait_for_timeout(200); shot(P[2], f'm-{mode}-settings'); T(P[2], 'set-leave').click(); P[2].wait_for_timeout(950); T(P[2], 'leave-yes').click(); T(P[2], 'host').wait_for(); host.wait_for_timeout(600)
    T(host, 'gear').click(); T(host, 'set-leave').click(); host.wait_for_timeout(950); shot(host, f'm-{mode}-hostleave'); T(host, 'leave-yes').click(); T(P[3], 'ok').wait_for(timeout=15000); shot(P[3], f'm-{mode}-closed'); print('房主離開有提示 OK')
    q = R.page('phone', url=BASE + '&room=ACDF'.replace('A', '4'), name='路人'); T(q, 'go').click(); q.wait_for_selector('.err:not(:empty)', timeout=30000); shot(q, f'm-{mode}-notfound'); print('找不到房間：', q.locator('.err').inner_text())
    print('錯誤：', R.errors[:20]); sys.exit(1 if R.errors else 0)
