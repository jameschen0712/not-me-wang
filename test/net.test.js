import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCode, normalizeCode, encode, decoder, Seats, peerServerFrom, cleanName, errorCode, CODE_LENGTH } from '../src/net/protocol.js';

test('房號：4 碼、沒有易混淆字、打字寬鬆', () => {
  for (let i = 0; i < 2000; i++) {
    const c = makeCode();
    assert.equal(c.length, CODE_LENGTH);
    assert.doesNotMatch(c, /[0O1IL2Z5S8BUVAE]/);
    assert.equal(normalizeCode(c.toLowerCase()), c);
  }
  assert.equal(normalizeCode(' ｃd-3 f '), 'CD3F');
  for (const bad of ['', null, undefined, 'ABCD', 'CDF', 'CDFGH', '../x', {}]) assert.equal(normalizeCode(bad), null);
});

test('切包：大小訊息都能還原，壞資料不會出事', () => {
  const feed = decoder();
  const big = { k: 'm', d: { t: '汪'.repeat(90000), q: '"\\😀'.repeat(5000) } };
  let got; const frames = encode(big);
  assert.ok(frames.length > 5);
  for (const f of frames) { assert.ok(Buffer.byteLength(f) < 65536); got = feed(f); }
  assert.deepEqual(got, big);
  assert.deepEqual(feed(encode({ a: 1 })[0]), { a: 1 });
  for (const bad of ['', 'J{', 'Jnull', 'J5', 'C1,5,9|x', 'C1,0,999999|x', 'zzz', 42, null, new ArrayBuffer(4)]) assert.equal(feed(bad), undefined);
  const a = encode(big); feed(a[0]); assert.equal(feed(a[2]), undefined); // 漏一塊就整則丟掉
  assert.deepEqual(feed(encode({ b: 2 })[0]), { b: 2 });
  assert.equal(encode(big).map(decoder(65536)).filter(Boolean).length, 0); // 客人送超大訊息會被拒收
});

test('座位：同 token 拿回同一 pid；滿了、鎖門、久未回來', () => {
  const s = new Seats(2);
  const a = s.claim('tokA', '甲', 0); a.seat.on = true;
  const b = s.claim('tokB', '乙', 0); b.seat.on = true;
  assert.notEqual(a.seat.pid, b.seat.pid);
  assert.equal(s.claim('tokC', '丙', 0), null);
  a.seat.on = false; a.seat.goneAt = 1000;
  assert.equal(s.claim('tokC', '丙', 5000), null);
  assert.equal(s.claim('tokA', '甲2', 5000).seat.pid, a.seat.pid);
  assert.equal(s.claim('tokA', '甲2', 5000).back, true);
  s.locked = true; assert.equal(s.claim('tokC', '丙', 99999), null);
  s.locked = false;
  const c = s.claim('tokC', '丙', 99999);
  assert.equal(c.evicted.pid, a.seat.pid);
  assert.notEqual(c.seat.pid, a.seat.pid); // pid 不重複使用
});

test('?peer= 只接受本機與區網', () => {
  assert.deepEqual(peerServerFrom('?peer=localhost:9191'), { host: 'localhost', port: 9191, path: '/', secure: false });
  assert.ok(peerServerFrom('?peer=192.168.1.5:9000'));
  for (const bad of ['', '?peer=evil.com:443', '?peer=10.evil.com:80', '?peer=localhost', '?peer=172.32.0.1:80']) assert.equal(peerServerFrom(bad), null);
});

test('名字清理與錯誤代碼', () => {
  assert.equal(cleanName('  小\u202e明\n '), '小明');
  assert.equal(cleanName(''), '無名狗');
  assert.equal([...cleanName('汪'.repeat(50))].length, 12);
  assert.equal(errorCode('peer-unavailable'), 'notfound');
  assert.equal(errorCode('socket-error'), 'network');
});
