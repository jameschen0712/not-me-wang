// 房間場景：狗端的家、主人的直播、照片、真相影片，都用同一套畫法
import { drawRoom, floorPos, drawObject, drawDog, drawCat } from './deps.js'
import { dogById, objById, ROOMS } from '../data.js'
import { Layer, clamp, lerp } from './dom.js'
import { label, FONT } from './type.js'

const layers = {}
export function room(ctx, i, x, y, w, h, t, dim = 0) {
  const k = `${i}|${dim}|${Math.round(w)}x${Math.round(h)}`
  const L = layers[k] || (Object.keys(layers).length > 14 && Object.keys(layers).forEach(q => { layers[q].free(); delete layers[q] }), layers[k] = new Layer((c, W, H, T) => drawRoom(c, i, W, H, { t: T, dim }), 0.5))
  ctx.save(); ctx.translate(x, y); L.paint(ctx, w, h, t, k); ctx.restore()
}
export const pos = (i, x, y, w, h) => floorPos(i, x, y, w, h)

// ents: {dogs:[{id(玩家),dog,x,y,dir,act,crumbs,cone,bark,name,me}], cat, objects:[{id,level,shake,hot}]}
export function paintRoom(ctx, i, X, Y, W, H, e, t, o = {}) {
  ctx.save(); ctx.beginPath(); ctx.rect(X, Y, W, H); ctx.clip()
  room(ctx, i, X, Y, W, H, t, o.dim || 0)
  ctx.translate(X, Y)
  const list = []
  for (const ob of e.objects || []) { const d = objById[ob.id]; if (d.room === i) list.push({ y: d.y - 0.5, f: () => { const p = floorPos(i, d.x, d.y, W, H); o.under && o.under(ob, d, p); drawObject(ctx, ob.id, ob.level || 0, p.px, p.py, p.scale, { t, shake: ob.shake || 0 }) } }) }
  if (e.cat && (e.cat.room == null || e.cat.room === i)) list.push({ y: e.cat.y, f: () => { const p = floorPos(i, e.cat.x, e.cat.y, W, H); drawCat(ctx, p.px, p.py, p.scale, { t, act: e.cat.act, dir: e.cat.dir }) } })
  for (const d of e.dogs || []) list.push({ y: d.y, f: () => {
    const p = floorPos(i, d.x, d.y, W, H); d._p = p
    if (d.me) { ctx.save(); ctx.fillStyle = 'rgba(255,207,36,.55)'; ctx.strokeStyle = '#ffcf24'; ctx.lineWidth = 3; const r = 26 * p.scale * (1 + Math.sin(t * 5) * 0.05); ctx.beginPath(); ctx.ellipse(p.px, p.py, r * 1.35, r * 0.46, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore() }
    drawDog(ctx, d.dog, p.px, p.py, p.scale, { t: t + (d.dog.length * 0.37), act: d.act, dir: d.dir, crumbs: d.crumbs, cone: d.cone, bark: d.bark || 0, pose: d.pose || undefined, crumbColor: d.act === 'bite' || d.pose === 'busted' ? nearest(e.objects, i, d) : null })
  } })
  list.sort((a, b) => a.y - b.y).forEach(q => q.f())
  const tags = mine => { for (const d of e.dogs || []) { if (!d._p || d.anon || !!d.me !== mine || (o.names === 'me' && !d.me)) continue
    const s = clamp(W / 27, 12, 18) + (d.me ? 2 : 0), y = d._p.py - dogTop(d.dog, d.act) * d._p.scale - 13
    label(ctx, d.me ? '你' : dogById[d.dog].name, clamp(d._p.px, 26, W - 26), Math.max(12, y), s, d.me ? { bg: '#ffcf24', fg: '#2a2025', line: '#2a2025' } : { bg: 'rgba(42,32,37,.78)' }) } }
  if (o.names) tags(false)
  o.over && o.over(ctx, W, H)
  if (o.names) tags(true)   // 自己的牌子永遠在最上面
  ctx.restore()
}
// 每隻狗站著多高（畫一次量出來），名牌才不會蓋到臉
const tops = {}
export function dogTop(id, act = 'idle') {
  const k = id + (act === 'sit' ? 's' : ''); if (tops[k]) return tops[k]
  const S = 260, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }); drawDog(x, id, S / 2, S - 30, 1, { t: 0, act: act === 'sit' ? 'sit' : 'idle', dir: 1, crumbs: [], bark: 0 })
  const d = x.getImageData(0, 0, S, S).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) return tops[k] = S - 30 - Math.floor(i / 4 / S)
  return tops[k] = 95
}

// 位置平滑：追著最新的位置跑，換房間就直接跳
export class Smooth {
  constructor() { this.m = {} }
  step(list, dt, rate = 14) {
    const out = [], seen = {}
    for (const d of list) {
      let s = this.m[d.id]; seen[d.id] = 1
      if (!s || s.room !== d.room || Math.abs(s.x - d.x) > 25) s = this.m[d.id] = { x: d.x, y: d.y, room: d.room }
      const k = 1 - Math.exp(-dt * rate); s.x = lerp(s.x, d.x, k); s.y = lerp(s.y, d.y, k)
      out.push({ ...d, x: s.x, y: s.y })
    }
    for (const k of Object.keys(this.m)) if (!seen[k]) delete this.m[k]
    return out
  }
}

// 拍立得／直播上的電視雜訊與標籤
export function recTag(ctx, w, h, t, text, live) {
  ctx.save(); ctx.font = `800 ${Math.max(12, Math.min(20, h * 0.09))}px ${FONT}`; ctx.textBaseline = 'top'
  ctx.fillStyle = 'rgba(20,16,18,.12)'; for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1.4)
  if (live && Math.floor(t * 2) % 2 === 0) { ctx.fillStyle = '#e8342e'; ctx.beginPath(); ctx.arc(20, 21, 7, 0, 7); ctx.fill() }
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2a2025'; ctx.lineWidth = 4; ctx.lineJoin = 'round'
  const x = live ? 34 : 14; ctx.strokeText(text, x, 12); ctx.fillText(text, x, 12); ctx.restore()
}
function nearest(objects, room, d) { let b = null, k = 1e9; for (const o of objects || []) { const q = objById[o.id]; if (q.room !== room) continue; const s = Math.hypot(q.x - d.x, q.y - d.y); if (s < k) { k = s; b = o.id } } return b }
export const roomName = i => ROOMS[i].name
