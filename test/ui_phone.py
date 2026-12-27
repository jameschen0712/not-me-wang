"""手機相容與防呆：內建瀏覽器提示、怪訊息、畫面壞掉自救、返回鍵、版本不同、舊網頁、打不開的退路。
用法：node tools/serve.mjs 8391 9391；PORT=8391 PEER=9391 python3 test/ui_phone.py"""
import os, re; import ui_lib; from ui_lib import *
P, Q = os.environ.get('PORT', '8282'), os.environ.get('PEER', '9292')
BASE = f'http://localhost:{P}/?peer=localhost:{Q}&test=1'
LINE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.8.0'
def ok(c, m): print('通過' if c else '失敗', m); assert c, m
with Rig() as R:
    # 1. LINE 內建瀏覽器：首頁與加入頁都有一行提示
    p = R.page('phone', url=BASE, user_agent=LINE); shot(p, 'ph-line-home'); ok(T(p, 'escape').count() == 1, 'LINE 首頁有提示'); ok(not [x for x in overflow(p) if x[0] != '字太小'], 'LINE 首頁沒有超出')
    ps = R.page('small', url=BASE + '&room=K7QF', user_agent=LINE); shot(ps, 'ph-line-join')
    with p.expect_navigation(): T(p, 'escape').click()
    ok('openExternalBrowser=1' in p.url, '按「換過去」會帶 LINE 的參數')
    # 2. 開房、加入、怪名字、怪訊息
    h = R.page('phone', url=BASE, name='房主'); ok(T(h, 'escape').count() == 0, '一般瀏覽器沒有提示'); T(h, 'host').click(); T(h, 'go').click(); T(h, 'start').wait_for(timeout=20000); code = T(h, 'code').inner_text()
    ok('openExternalBrowser=1' in h.evaluate('__test.app.screen.link()'), '邀請連結帶 LINE 參數')
    g = R.page('phone', url=BASE + '&room=' + code, name='<b>x'); T(g, 'go').click(); T(g, 'start').wait_for(timeout=20000); h.wait_for_timeout(400)
    ok(h.evaluate('document.querySelector(".plist b b") === null') and '<b>x' in h.inner_text('.plist'), '名字裡的標籤只當文字')
    bad = h.evaluate('''async () => { const s = __test.session, pid = s.lobby.players.find(p => p.id !== s.me).id
      const junk = [null, 1, 'x', [], {}, { k: 'in' }, { k: 'in', m: null }, { k: 'in', m: { t: 'bark', loud: 1e300, pitch: 'a', dur: 1e9 } }, { k: 'yap', loud: 1e9, dur: 1e9, pitch: {} }, { k: 'dog', dog: '__proto__' }, { k: 'dog', dog: {} }, { k: 'in', m: { t: 'pick', objId: '__proto__' } }, { k: 'in', m: { t: 'assign', objId: 'constructor', to: 'x' } }, { k: 'in', m: { t: 'point', target: {} } }, { k: 'in', m: { t: 'move', x: 1e308, y: -1e308 } }, { k: '__proto__' }]
      const errs = []; for (const m of junk) try { s.msg(pid, m) } catch (e) { errs.push(JSON.stringify(m) + e) }
      s.join('p9', { name: '\\u202e' + 'Z\\u0301\\u0301\\u0301\\u0301\\u0301'.repeat(500) }); s.join('p8', { name: {} }); const names = s.lobby.players.map(p => p.name); s.leave('p9', true); s.leave('p8', true)
      let n = 0; const old = s.sync; s.sync = function () { n++; return old.call(this) }; for (let i = 0; i < 300; i++) { s.msg(pid, { k: 'dog', dog: i % 2 ? 'chili' : 'sugar' }); s.msg(pid, { k: 'mic', on: !!(i % 2) }) } s.sync = old
      return { errs, names, n } }''')
    ok(not bad['errs'], '怪訊息不會丟例外'); ok(all(len(n) <= 12 for n in bad['names']), f"怪名字有修短 {bad['names']}"); ok(bad['n'] < 40, f"600 則洗版只轉發 {bad['n']} 次")
    g.evaluate('''() => { const s = __test.session; for (let i = 0; i < 400; i++) s.put({ k: 'yap', loud: 9e9, dur: 9e9, pitch: 5, x: 'y'.repeat(3000) }); s.put({ k: 'in', m: { t: 'x'.repeat(200000) } }) }'''); h.wait_for_timeout(1500)
    ok(h.evaluate('__test.session.lobby.players.filter(p => p.on && !p.bot).length') == 2, '洗版後兩人都還在')
    # 3. 返回鍵先問，不會直接離開
    h.evaluate('history.back()'); T(h, 'leave-no').wait_for(timeout=3000); ok(h.evaluate('!!__test.session'), '按返回還在房間'); T(h, 'leave-no').click(); h.evaluate('history.back()'); T(h, 'leave-no').wait_for(timeout=3000); T(h, 'leave-no').click(); print('螢幕常亮', h.evaluate('__test.awake()'))
    # 4. 畫面一直出錯：重開一次；再壞就給說明；下一階段自己接回來
    h.wait_for_timeout(950); T(h, 'start').click(); until(h, 'v.phase!=="leave"', 30000); n0 = len(R.errors)
    g.evaluate('() => { __test.app.screen.frame = () => { throw new Error("測試：畫面壞掉") } }'); g.wait_for_timeout(2500); ok(g.locator('.oops').count() == 0 and g.locator('.play').count() == 1, '壞一次會自己重開')
    g.evaluate('''() => { const a = __test.app; a._show = a.show; a.show = function (k, m) { if (this.key === k) return; this._show(k, () => { const s = m(); s.frame = () => { throw new Error("測試：一直壞") }; return s }) }; a.screen.frame = () => { throw new Error("測試：一直壞") } }'''); g.wait_for_timeout(4000); shot(g, 'ph-oops'); ok(g.locator('.oops').count() == 1, '一直壞就給說明')
    g.evaluate('() => { __test.app.show = __test.app._show }'); ph = view(g, 'v.phase + v.round'); h.evaluate('__test.speed(8)'); g.wait_for_function('p => __test.view && __test.view.phase + __test.view.round !== p', arg=ph, timeout=60000); g.wait_for_timeout(500); ok(g.locator('.oops').count() == 0, '下一階段自己接回來')
    # 引擎一直壞：回大廳，人都在
    h.evaluate('() => { __test.session.game.tick = () => { throw new Error("測試：引擎壞掉") } }'); T(h, 'start').wait_for(timeout=15000); T(g, 'start').wait_for(timeout=5000); ok(h.evaluate('__test.session.lobby.players.filter(p => p.on && !p.bot).length') == 2, '引擎壞掉回大廳，人都在')
    R.errors = [e for e in R.errors if '測試' not in e[2]]
    # 5. 版本不同
    js = open(os.path.join(os.path.dirname(__file__), '..', 'app.js'), encoding='utf8').read(); pv = re.findall(r'z:1,pv:([\w$]+)', js); print('pv', pv)
    def join(ver, tag):
        c = R.b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, locale='zh-TW'); c.add_init_script("try{localStorage.setItem('nmw.name','\"小美\"')}catch(e){}"); q = c.new_page()
        q.route('**/app.js*', lambda r: r.fulfill(body=re.sub(r'z:1,pv:[\w$]+', f'z:1,pv:{ver}', js), content_type='text/javascript')); q.goto(BASE + '&room=' + code); T(q, 'go').click(); q.wait_for_function('document.querySelector(".err") && document.querySelector(".err").textContent', timeout=20000); shot(q, tag); return q.inner_text('.err')
    e = join(9, 'ph-ver'); ok('舊版' in e, '協定不同：' + e)
    # 6. 首頁是舊的：自己換到新的，只換一次
    c = R.b.new_context(viewport={'width': 390, 'height': 844}, locale='zh-TW'); q = c.new_page(); seen = []
    def doc(r):
        u = r.request.url; seen.append(u)
        if '&u=' in u or '?t=' in u: return r.continue_()
        html = r.fetch().text(); r.fulfill(body=re.sub(r'app\.js\?v=\w+', 'app.js?v=0ld', html), content_type='text/html')
    q.route(re.compile(r'/(\?.*)?$'), doc); q.goto(BASE + '&room=K7QF'); q.wait_for_timeout(2500); ok(sum('&u=' in u for u in seen) == 1 and 'room=K7QF' in q.url and 'u=' not in q.url, '舊網頁自動換新，房號還在')
    # 7. 程式載不下來／瀏覽器太舊
    for tag, act, want in [('net', lambda r: r.abort(), '沒載完'), ('old', lambda r: r.fulfill(body='let let = ;', content_type='text/javascript'), '打不開')]:
        q = c.new_page(); q.route('**/app.js*', act); q.goto(BASE); q.wait_for_timeout(900); t = q.inner_text('.boot'); shot(q, 'ph-boot-' + tag); ok(want in t, '開不了的說明：' + t.replace('\n', ' '))
    # 8. 沒有 WebRTC
    q = c.new_page(); q.add_init_script('delete window.RTCPeerConnection; delete window.webkitRTCPeerConnection'); q.goto(BASE); T(q, 'host').click(); q.fill('#nm', '阿明'); T(q, 'go').click(); q.wait_for_function('document.querySelector(".err").textContent'); shot(q, 'ph-nortc'); ok(T(q, 'alt-solo').is_visible(), '不能連線：' + q.inner_text('.err')); T(q, 'alt-solo').click(); q.wait_for_function('!!__test.session', timeout=5000); ok(True, '可以改成自己試玩')
    print('錯誤', R.errors)
