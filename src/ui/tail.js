// 尾巴物理（只在自己的裝置上跑）。a = 尾巴位置 -1..1，0 是壓在正中間。
// 尾巴自己會想搖：一陣一陣往某一邊衝。手指放上去會安靜一點，但要往反方向拉才壓得住。
export class Tail {
  constructor(seed = 1) { this.a = 0; this.v = 0; this.t = seed * 7.3; this.sum = 0; this.n = 0 }
  // finger: null（沒壓著）或 -1..1（手指離正中間多遠）
  step(dt, force, finger) {
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) this._s(Math.min(left, 1 / 120), force, finger)
    this.sum += Math.abs(this.a) * dt; this.n += dt
    return this.a
  }
  _s(dt, force, finger) {
    this.t += dt; const t = this.t
    if (!force) { this.a *= 1 - dt * 8; this.v = 0; return }
    // 推力：兩個不成比例的慢波＋偶爾一陣急衝
    const gust = Math.max(0, Math.sin(t * 0.9 + Math.sin(t * 0.37) * 2)) ** 3
    this.push = Math.sin(t * 3.1 + Math.sin(t * 1.3) * 1.4) * (0.62 + gust * 0.7) + Math.sin(t * 7.7) * 0.16
    const held = finger != null
    const spring = held ? 26 : 9, damp = held ? 7.5 : 2.2, wag = held ? 17 : 21
    this.v += (this.push * wag * force + (held ? finger * 40 : 0) - this.a * spring - this.v * damp) * dt
    this.a += this.v * dt
    if (this.a > 1) { this.a = 1; this.v *= -0.35 } else if (this.a < -1) { this.a = -1; this.v *= -0.35 }
  }
  get mean() { return this.n ? this.sum / this.n : 0 }
}
