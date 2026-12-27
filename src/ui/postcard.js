// 「本局名場面」明信片：從這局的問話裡挑最好笑的一次，畫成一張可以傳給朋友的圖。
import { h, btn, sheet, toast } from './dom.js'
import { drawPostcard, POSTCARD_URL } from '../art/index.js'

const CSS = `.pc { display: grid; justify-items: center; gap: 14px; }
.pc-v { width: min(100%, calc((88vh - 200px) * .8)); width: min(100%, calc((88dvh - 200px) * .8)); aspect-ratio: 4 / 5; border: 4px solid var(--ink); background: #2f7d63; }
.pc-v img { display: block; width: 100%; height: 100%; -webkit-touch-callout: default; }
.pc .btn { width: 100%; }
@media (max-height: 520px) { .pc { grid-template-columns: auto 1fr; align-items: center; } .pc-v { width: calc((88vh - 116px) * .8); } }`

/* 整理一局的資料。session 需要 lastTruth（已有）與 lastCourt（審問／判決期間最後一次的 view.court）。
   沒有 lastCourt 時退回用 truth.betrayals，只看得到「指對的那幾隻」。 */
export function roundOf(session) {
  const v = session && session.view; if (!v || !session.lastTruth) return null
  return { truth: session.lastTruth, court: v.court || session.lastCourt || null, players: v.players, ownerId: v.ownerId }
}
// 最好笑的一次：真兇自己指別人最優先，再來是越多狗指錯越好；同分比互指、比壞得多嚴重
export function funniest({ truth, court }) {
  const items = Object.fromEntries(truth.items.map(i => [i.objId, i]))
  let log = (court && court.log || []).filter(l => items[l.objId])
  if (!log.length) log = truth.items.map(i => ({ objId: i.objId, points: Object.fromEntries(truth.betrayals.filter(b => b.objId === i.objId).map(b => [b.from, b.to])) }))
  let best = null
  for (const l of log) {
    const it = items[l.objId], ps = Object.entries(l.points || {}), wrong = ps.filter(([from, to]) => from !== it.culprit && to !== it.culprit).length
    const pairs = ps.filter(([from, to]) => l.points[to] === from).length / 2
    const score = (l.points && l.points[it.culprit] ? 1000 : 0) + wrong * 100 + ps.length * 10 + pairs * 5 + it.level
    if (!best || score > best.score) best = { score, objId: l.objId, points: l.points || {}, level: it.level, liar: it.culprit }
  }
  return best
}
export function cardData(r) {
  const best = funniest(r); if (!best) return null
  const seen = Object.fromEntries((r.court && r.court.dogs || []).map(d => [d.id, d])), d = new Date(), two = n => String(n).padStart(2, '0')
  return {
    owner: (r.players.find(p => p.id === r.ownerId) || {}).name, obj: best.objId, level: best.level, points: best.points, liar: best.liar,
    dogs: r.players.filter(p => p.id !== r.ownerId).map(p => ({ id: p.id, dog: p.dog, name: p.name, crumbs: (seen[p.id] || {}).crumbs || [], cone: !!(seen[p.id] || p).cone })),
    date: `${d.getFullYear()}.${two(d.getMonth() + 1)}.${two(d.getDate())}`,
  }
}

// roundData 可省略（自動從 app.session 取），或傳 roundOf() 的結果。沒有東西可畫就回傳 false，按鈕可以先用 cardData 判斷要不要出現
export function openPostcard(app, roundData) {
  const r = roundData || roundOf(app.session), data = r && r.truth && r.truth.items.length ? cardData(r) : null
  if (!data) { toast('這局什麼都沒壞，沒有名場面'); return false }
  let url = null, file = null, gone = false
  const can = f => matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [f] })
  const save = () => { const a = h('a', { href: url, download: file.name }); document.body.append(a); a.click(); a.remove(); toast('圖片存好了，傳給朋友吧') }
  const go = btn('傳給朋友', async () => {
    if (!file) return
    if (!can(file)) return save()
    try { await navigator.share({ files: [file], title: '不是我汪', text: `這是誰咬的？https://${POSTCARD_URL}/` }) } catch (e) { if (!e || e.name !== 'AbortError') save() }
  }, { cls: 'big yellow', t: 'pc-share' })
  go.disabled = true
  const view = h('div', { class: 'pc-v' })
  sheet('本局名場面', h('div', { class: 'pc' }, h('style', null, CSS), view, go), { cls: 'pc-p', onclose: () => { gone = true; url && setTimeout(() => URL.revokeObjectURL(url), 9000) } })
  // 先讓面板打開再畫；圖檔先備好，按下去才能立刻叫出分享選單（iOS 規定）
  requestAnimationFrame(() => setTimeout(() => {
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350
    const fail = () => { if (!gone) toast('這台裝置做不出圖片，直接截圖也可以') }
    try { drawPostcard(c.getContext('2d'), 1080, 1350, data) } catch (e) { console.error(e); return fail() }
    c.toBlob(b => {
      if (!b) return fail(); if (gone) return
      file = new File([b], '不是我汪.png', { type: 'image/png' }); url = URL.createObjectURL(b)
      view.append(h('img', { src: url, alt: `${data.owner}問這是誰咬的，狗狗互相指來指去` })); go.disabled = false
    }, 'image/png')
  }, 0))
  return true
}
