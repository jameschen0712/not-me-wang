// 尾巴手感的唯一來源：真人的裝置、電腦狗、斷線自動晃，全部用這一份，主人看到的難度才會一致。
// a＝尾巴位置 -1..1（0 在正中間）。尾巴像有自己的主意，慢慢往一邊飄，偶爾突然抽一下。
//   不碰：很會甩。手指按中間不動：普通。看著尾巴往反方向輕輕拉：最穩。用力過頭或亂甩：反而更晃。
import { hashSeed, makeRng } from './rng.js';

export const TAIL = {
  force: 0.56,             // 真兇多出來的力道實際吃進多少（1.8 倍全吃的話，一眼就看穿）
  spread: 0.33,            // 每次問話天生好壓難壓的差別
  drive: 1.5, slow: [1.5, 2.3], fast: [3.6, 5], mix: 0.3,   // 尾巴自己想飄的力道、兩個波的快慢（每秒幾弧度）、快波占比
  hold: { drive: 1, spring: 2.6, damp: 0.9, pull: 12 },   // 手指放著：黏、慢、會跟著手指走
  free: { spring: 2.6, damp: 0.5, drive: 1.6 }, // 沒人壓：同樣的力晃更大
  dead: 0.05,              // 手指離中間很近時當作在正中間
  jerk: 1.15,              // 突然抽動的力道
  lag: 0.09,               // 假想真人：手跟上想法要多久
};
const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;

export class Tail {
  constructor(seed = 1) {
    const r = makeRng(hashSeed('tail', String(seed)));
    this.a = 0; this.t = 0; this.push = 0; this.sum = 0; this.n = 0; this.kick = 0;
    this.luck = 1 + this._c(r.gauss() * TAIL.spread, 0.6);
    this.w = [r.range(...TAIL.slow), r.range(...TAIL.fast)]; this.p = [r.range(0, 6.28), r.range(0, 6.28)];
    // 5 秒內抽動 1～2 次，都在第一秒之後
    this.jerks = [{ at: r.range(1.3, 2.9), s: r.chance(0.5) ? 1 : -1 }];
    if (r.chance(0.6)) this.jerks.push({ at: r.range(3.2, 4.5), s: r.chance(0.5) ? 1 : -1 });
  }
  _c(v, m) { return clamp(v, -m, m); }
  // finger：null（沒壓著）或 -1..1（手指離正中間多遠）；force：1＝無辜、1.8＝真兇、0＝戴羞恥圈
  step(dt, force, finger) {
    for (let left = Math.min(dt, 0.1); left > 1e-9; left -= 1 / 120) this._s(Math.min(left, 1 / 120), force, finger);
    this.sum += Math.abs(this.a) * dt; this.n += dt;
    return this.a;
  }
  _s(dt, force, finger) {
    if (!force) { this.a *= 1 - dt * 8; return; }
    this.t += dt;
    const t = this.t, held = finger !== null && finger !== undefined, K = held ? TAIL.hold : TAIL.free;
    const power = (1 + (force - 1) * TAIL.force) * this.luck;
    // 第一秒溫和，之後越來越難
    const ramp = t < 1 ? 0.45 + 0.2 * t : Math.min(1.35, 0.65 + (t - 1) * 0.19);
    this.push = (Math.sin(t * this.w[0] + this.p[0]) + TAIL.mix * Math.sin(t * this.w[1] + this.p[1])) * TAIL.drive * ramp * power;
    for (const j of this.jerks) if (!j.done && t >= j.at) { j.done = true; this.kick = j.s * TAIL.jerk * power * 4; }
    this.kick *= Math.max(0, 1 - dt * 6);
    const f = held ? clamp(finger, -1, 1) : 0, pull = held ? Math.sign(f) * Math.max(0, Math.abs(f) - TAIL.dead) * K.pull : 0;
    this.a += ((this.push + this.kick) * K.drive + pull - this.a * K.spring) / K.damp * dt;
    this.a = clamp(this.a, -1, 1);
  }
  get mean() { return this.n ? this.sum / this.n : 0; }
}

// 假想真人的手：看到的是一會兒之前的尾巴，手會抖，也可能拉過頭
export const HANDS = {
  steady: { delay: [0.18, 0.22], gain: [0.26, 0.42], shake: 0.02 },   // 手穩：輕輕往反方向拉
  shaky:  { delay: [0.21, 0.26], gain: [0.2, 0.48], shake: 0.07 },   // 手抖
  over:   { delay: [0.23, 0.28], gain: [0.65, 0.95], shake: 0.04 },   // 過度修正
  hold:   { still: 0.06 },                                            // 按著不動（不會剛好在正中間）
  free:   { none: true },                                             // 不碰
  thrash: { wild: true },                                             // 亂甩
};

export class Hand {
  constructor(kind, rng) {
    const h = HANDS[kind]; this.kind = kind; this.h = h; this.rng = rng; this.past = []; this.f = 0; this.t = 0; this.noise = 0; this.goal = 0; this.next = 0;
    this.start = rng.range(0.25, 0.7);                                  // 看到問話到手指放上去
    if (h.delay) { this.delay = rng.range(...h.delay); this.gain = rng.range(...h.gain); }
    if (h.still !== undefined) this.f = rng.gauss() * h.still;
  }
  step(dt, a) {
    const h = this.h, r = this.rng; this.t += dt;
    if (h.none || this.t < this.start) { this.past.push([this.t, a]); return null; }
    if (h.still !== undefined) return clamp(this.f, -1, 1);
    if (h.wild) { if (this.t >= this.next) { this.next = this.t + r.range(0.12, 0.35); this.goal = (this.goal > 0 ? -1 : 1) * r.range(0.5, 1); } this.f += (this.goal - this.f) * Math.min(1, dt * 18); return this.f; }
    this.past.push([this.t, a]);
    while (this.past.length > 1 && this.past[1][0] <= this.t - this.delay) this.past.shift();
    this.noise += (-this.noise * 5) * dt + r.gauss() * h.shake * Math.sqrt(10 * dt);
    this.f += (-this.past[0][1] * this.gain - this.f) * Math.min(1, dt / TAIL.lag);
    return clamp(this.f + this.noise, -1, 1);
  }
}
