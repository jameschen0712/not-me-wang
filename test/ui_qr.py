"""把 qr.js 產生的圖交給 OpenCV 解碼，確認手機真的掃得到。"""
import json, subprocess, os, sys
import numpy as np, cv2
here = os.path.dirname(os.path.abspath(__file__))
urls = ['A', 'https://a.tw/?room=AB', 'https://jameschen0712.github.io/not-me-wang/?room=K7QF', 'http://localhost:8282/?peer=localhost:9292&room=K7QF&test=1',
        'https://example.com/' + 'x' * 90, 'https://example.com/' + 'y7' * 60, 'https://example.com/' + 'z' * 180]
out = json.loads(subprocess.check_output(['node', os.path.join(here, 'ui_qr.mjs'), *urls]))
bad = 0
for u, m in zip(urls, out):
    a = np.array([[255 - 255 * int(c) for c in r] for r in m], np.uint8)
    a = np.pad(a, 4, constant_values=255); a = np.kron(a, np.ones((8, 8), np.uint8))
    got = cv2.QRCodeDetector().detectAndDecode(a)[0]
    ok = got == u; bad += not ok
    print('OK ' if ok else 'BAD', len(m), u[:60], '' if ok else repr(got))
sys.exit(bad)
