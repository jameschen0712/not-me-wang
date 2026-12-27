// 房主端整合：真的 HostSession（不連網），確認裁判接對地方
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.document ??= { addEventListener() {}, createElement: () => ({ style: {}, getContext: () => null, classList: { add() {}, toggle() {} }, append() {}, setAttribute() {}, addEventListener() {} }), documentElement: { classList: { add() {} } } };
globalThis.window ??= globalThis; globalThis.location ??= { search: '' }; globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
// 先打包再載入（peerjs 在 node 裡不能直接 import）
const { build } = await import('esbuild'), out = await build({ entryPoints: [new URL('../src/ui/session.js', import.meta.url).pathname], bundle: true, format: 'esm', write: false, logLevel: 'error' });
const { HostSession } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const wait = ms => new Promise(r => setTimeout(r, ms));
function room() {
  const s = new HostSession({ name: '甲', dog: 'yuan', online: false }), sent = [], ev = []; s.net = { send: (p, m) => sent.push([p, m]), broadcast: m => sent.push(['*', m]), close() {} };
  s.lobby.players[0].mic = true; for (const [i, d] of [[1, 'mochi'], [2, 'awoo']]) s.lobby.players.push({ id: 'p' + i, name: 'n' + i, dog: d, bot: false, mic: true, on: true });
  s.lobby.together = true; s.on({ hush: n => ev.push(['hush', n]), yap: o => ev.push(['yap', o.id]) }); return { s, sent, ev, yaps: () => sent.filter(x => x[1].k === 'yap').map(x => x[1].id) };
}
const mic = (snr, n, hz = 200) => ({ loud: 0.6, pitch: 0.5, dur: 0.3, snr, hz, n });
test('大廳：隔壁漏過來的被收掉並通知那支手機，本人的才播給大家', async () => {
  const { s, sent, ev, yaps } = room(); s.bark(mic(22, 7)); s.yap('p1', mic(35, 3)); await wait(330);
  assert.deepEqual(yaps(), ['p1']); assert.ok(ev.some(x => x[0] === 'hush' && x[1] === 7));
  s.bark(mic(36, 8)); s.yap('p1', mic(20, 4)); await wait(330); assert.deepEqual(yaps(), ['p1', 'p0']); assert.ok(sent.some(x => x[0] === 'p1' && x[1].k === 'hush' && x[1].n === 4)); s.close();
});
test('沒坐在一起、或按鈕叫：馬上播，不用等', () => { const { s, yaps } = room(); s.bark({ loud: 1, pitch: 0.5, dur: 0.3 }); assert.deepEqual(yaps(), ['p0']); s.lobby.together = false; s.yap('p1', mic(10, 1)); assert.deepEqual(yaps(), ['p0', 'p1']); s.close(); });
test('遊戲中：主人說話只當比對，主人和漏音的狗都不叫；連按有上限', async () => {
  const { s } = room(); const got = []; s.game = { input: (p, m) => got.push([p, m]) }; s.view = { phase: 'interrogate', ownerId: 'p0' };
  s.refer(mic(38, 1)); s.input('p1', { t: 'bark', ...mic(25, 2) }); s.input('p2', { t: 'bark', ...mic(21, 3) }); await wait(600); assert.deepEqual(got, []);
  s.input('p1', { t: 'bark', ...mic(35, 4) }); await wait(330); assert.equal(got.length, 1); assert.deepEqual(Object.keys(got[0][1]).sort(), ['dur', 'loud', 'pitch', 't']);
  s.input('p1', { t: 'point', target: 'cat' }); assert.equal(got.at(-1)[1].t, 'point'); got.length = 0; for (let i = 0; i < 30; i++) s.input('p2', { t: 'bark', loud: 1, pitch: 0.5, dur: 0.2 }); assert.ok(got.length <= 6, String(got.length)); s.close();
});
