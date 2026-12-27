// 小型 QR code 產生器：位元組模式、容錯 M、版本 1～10（最多 213 位元組，邀請連結夠用）
const EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26]           // 每區塊容錯碼數
const NB = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5]                      // 區塊數
const TOTAL = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346]  // 總碼數
const ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]]

const mul = (a, b) => { let r = 0; for (let i = 7; i >= 0; i--) { r = (r << 1) ^ ((r >> 7) * 0x11d); r ^= ((b >> i) & 1) * a } return r }
function rsGen(n) {
  const g = new Array(n).fill(0); g[n - 1] = 1; let root = 1
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { g[j] = mul(g[j], root); if (j + 1 < n) g[j] ^= g[j + 1] } root = mul(root, 2) }
  return g
}
function rs(data, g) {
  const r = new Array(g.length).fill(0)
  for (const b of data) { const f = b ^ r.shift(); r.push(0); g.forEach((c, i) => { r[i] ^= mul(c, f) }) }
  return r
}

export function qr(str) {
  const bytes = [...new TextEncoder().encode(str)]
  let v = 1; while (v <= 10 && (TOTAL[v] - EC[v] * NB[v]) * 8 < 4 + (v < 10 ? 8 : 16) + bytes.length * 8) v++
  if (v > 10) throw new Error('連結太長')
  const cap = TOTAL[v] - EC[v] * NB[v], bits = []
  const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1) }
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8))
  put(0, Math.min(4, cap * 8 - bits.length)); while (bits.length % 8) bits.push(0)
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2))
  for (let p = 0xec; data.length < cap; p ^= 0xec ^ 0x11) data.push(p)
  // 分塊、加容錯、交錯
  const nb = NB[v], short = nb - TOTAL[v] % nb, len = Math.floor(TOTAL[v] / nb) - EC[v], g = rsGen(EC[v]), blocks = []
  for (let i = 0, k = 0; i < nb; i++) { const d = data.slice(k, k + len + (i < short ? 0 : 1)); k += d.length; blocks.push([d, rs(d, g)]) }
  const out = []
  for (let i = 0; i <= len; i++) for (const [d] of blocks) if (i < d.length) out.push(d[i])
  for (let i = 0; i < EC[v]; i++) for (const [, e] of blocks) out.push(e[i])
  // 畫格子
  const n = v * 4 + 17, m = Array.from({ length: n }, () => new Array(n).fill(false)), fn = Array.from({ length: n }, () => new Array(n).fill(false))
  const set = (x, y, d) => { m[y][x] = !!d; fn[y][x] = true }
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0) }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy
    if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, d !== 2 && d !== 4)
  }
  const al = ALIGN[v]
  al.forEach((ax, i) => al.forEach((ay, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
  }))
  const format = mask => {
    const d = mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >> 9) * 0x537)   // 容錯 M 的代碼是 00
    const b = ((d << 10) | r) ^ 0x5412, bit = i => (b >> i) & 1
    for (let i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8))
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i))
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i)); set(8, n - 8, true)
  }
  format(0)
  if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >> 11) * 0x1f25); const b = (v << 12) | r; for (let i = 0; i < 18; i++) { const c = (b >> i) & 1, a = n - 11 + i % 3, q = Math.floor(i / 3); set(a, q, c); set(q, a, c) } }
  let k = 0
  for (let right = n - 1; right >= 1; right -= 2) { if (right === 6) right = 5
    for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? n - 1 - vert : vert
      if (!fn[y][x] && k < out.length * 8) { m[y][x] = !!((out[k >> 3] >> (7 - (k & 7))) & 1); k++ }
    } }
  const M = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2]
  const flip = i => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fn[y][x] && M[i](x, y) === 0) m[y][x] = !m[y][x] }
  let best = 0, low = Infinity
  for (let i = 0; i < 8; i++) { flip(i); format(i); const p = penalty(m, n); if (p < low) { low = p; best = i } flip(i) }
  flip(best); format(best)
  return m
}
function penalty(m, n) {
  let p = 0, dark = 0
  for (let a = 0; a < n; a++) for (const at of [i => m[a][i], i => m[i][a]]) {
    let run = 0, c = null, s = ''
    for (let i = 0; i < n; i++) { const d = at(i); s += d ? 1 : 0; if (d === c) { run++; if (run === 5) p += 3; else if (run > 5) p++ } else { c = d; run = 1 } }
    for (let i = 0; i + 11 <= n; i++) { const w = s.slice(i, i + 11); if (w === '10111010000' || w === '00001011101') p += 40 }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (m[y][x]) dark++; if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) p += 3 }
  return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10
}
export function drawQR(ctx, str, x, y, size, color = '#14332c') {
  const m = qr(str), n = m.length, q = 3, s = size / (n + q * 2)
  ctx.fillStyle = '#fff'; ctx.fillRect(x, y, size, size); ctx.fillStyle = color
  m.forEach((row, j) => row.forEach((d, i) => { if (d) ctx.fillRect(x + (i + q) * s, y + (j + q) * s, s + 0.4, s + 0.4) }))
}
