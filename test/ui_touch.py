"""多指觸控：一手壓尾巴、一手點狗、再加一指按汪；拆家一手走一手咬；手機拖完證物後下一次點要有反應。"""
from ui_lib import *
def center(p, sel): b = p.locator(sel).first.bounding_box(); return b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
class Fingers:
    def __init__(s, p): s.c = p.context.new_cdp_session(p); s.f = {}
    def _go(s, t): s.c.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in s.f.items()]})
    def down(s, i, x, y): s.f[i] = (x, y); s._go('touchStart')
    def move(s, i, x, y): s.f[i] = (x, y); s._go('touchMove')
    def lift(s): s.f = {}; s._go('touchEnd')   # CDP 只能一次放開全部手指
with Rig() as R:
    p = R.page('phone', name='小明'); T(p, 'solo').click(); T(p, 'start').wait_for(); T(p, 'mode-full').click(); F = Fingers(p)
    p.evaluate("__test.session.start('b1',7)"); until(p, "v.phase==='mischief'"); me = 'v.house.dogs.find(d=>d.id===v.me.id)'
    x0 = view(p, me + '.x+100*' + me + '.room'); F.down(1, 90, 760); F.move(1, 135, 760); p.wait_for_timeout(700); x1 = view(p, me + '.x+100*' + me + '.room'); assert x1 > x0 + 8, (x0, x1)
    F.down(2, *center(p, '[data-t=bite]')); p.wait_for_timeout(200); F.move(1, 90, 760); p.wait_for_function("(()=>{const v=__test.view;return v.house.dogs.find(d=>d.id===v.me.id).act==='bite'})()", timeout=9000); assert 'on' in T(p, 'bite').get_attribute('class'); F.lift(); print('走路＋咬 OK')
    p.evaluate('__test.speed(8)'); until(p, "v.court&&v.court.ask&&v.court.ask.stage==='react'&&v.court.ask.left>3", 90000); p.evaluate('__test.speed(0.3)'); p.wait_for_timeout(1500); assert p.evaluate('__test.app.screen.step') == 0, '沒點狗不該往下教'; F.down(9, *center(p, '.slot:not(.me) >> nth=1')); p.wait_for_timeout(80); F.lift(); p.wait_for_function('__test.app.screen.step >= 2', timeout=12000)   # 第一題分步教，等三樣都出現
    tx, ty = center(p, '[data-t=tail]'); F.down(1, tx, ty); p.wait_for_timeout(200); F.down(2, *center(p, '.slot:not(.me)')); p.wait_for_timeout(500)
    assert view(p, 'v.court.dogs.find(d=>d.id===v.me.id).point'), '第二指點狗沒反應'
    F.down(3, *center(p, '[data-t=bark]')); F.move(1, tx + 40, ty); p.wait_for_timeout(300); assert p.evaluate('!!__test.app.screen.hold && __test.app.screen.finger > 0.2'); shot(p, 'touch-react'); p.wait_for_timeout(1300); assert p.evaluate('__test.app.mine > 0'), '按住汪沒叫'; F.lift(); print('壓尾巴＋點狗＋汪 OK')
    p.evaluate("__test.session.start('p0',9)"); until(p, "v.phase==='mischief'&&v.me.role==='owner'"); p.evaluate('__test.speed(8)'); until(p, "v.phase==='interrogate'", 60000); p.evaluate('__test.speed(0.5)'); p.wait_for_timeout(300)
    ids = view(p, 'v.court.objects.map(o=>o.id)'); a = center(p, f'[data-t=ev-{ids[0]}]'); b = center(p, '.slot'); F.down(1, *a)
    for k in range(1, 9): F.move(1, a[0] + (b[0] - a[0]) * k / 8, a[1] + (b[1] - a[1]) * k / 8)
    p.wait_for_timeout(100); F.lift(); p.wait_for_timeout(300); assert view(p, f"v.court.assign['{ids[0]}']"), '拖曳沒成功'
    p.touchscreen.tap(*center(p, f'[data-t=ev-{ids[1]}]')); p.wait_for_timeout(250); assert 'sel' in T(p, 'ev-' + ids[1]).get_attribute('class'), '拖完後第一次點被吃掉'; print('拖完再點 OK'); print(R.errors)
