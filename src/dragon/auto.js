// When nobody holds the reins he flies for himself: slow loops round the place where he was left, over roofs and hills, never far away.
import { clamp, lerp, sstep } from '../engine/core.js'; import { ORG } from '../world/isle.js'; import { land } from './flyer.js';
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), ease = (dt, r) => 1 - Math.exp(-dt * r);
export class Auto {
  constructor(fly) { this.home = { x: fly.pos.x + ORG.x, z: fly.pos.z + ORG.z }; this.t = 0; this.wy = 0; this.side = Math.random() < .5 ? -1 : 1; this.next(fly); }
  // the next place to pass over: mostly onward round the loop, now and then across it
  next(fly) { const a = Math.atan2(fly.pos.x + ORG.x - this.home.x, fly.pos.z + ORG.z - this.home.z) + this.side * (.9 + Math.random() * .9), r = 170 + Math.random() * 330; this.x = this.home.x + Math.sin(a) * r; this.z = this.home.z + Math.cos(a) * r; this.up = 38 + Math.random() ** 1.6 * 110; this.left = 22; if (Math.random() < .22) this.side *= -1; }
  steer(dt, fly, aim) {
    this.t += dt; this.left -= dt; const p = fly.pos, g_ = this.goal; if (g_) { /* somewhere to be: he makes straight for it, then circles there */ this.x = g_.x; this.z = g_.z; this.up = 95; this.home = { x: p.x + ORG.x, z: p.z + ORG.z }; } if (fly.ground) return { yaw: aim.yaw, pitch: 0, lift: this.t > 1.2 ? 1 : 0, turn: 0 };
    const dx = this.x - ORG.x - p.x, dz = this.z - ORG.z - p.z, d = Math.hypot(dx, dz); if (!this.goal && (d < 85 || this.left < 0)) this.next(fly);
    /* he turns his head slowly, and the rest of him follows */ const e = wrap(Math.atan2(-dx, -dz) - aim.yaw); const m = g_ ? .6 : .32; this.wy = lerp(this.wy, clamp(e * (g_ ? 1.1 : .7), -m, m), ease(dt, g_ ? 3 : 1.1)); aim.yaw = wrap(aim.yaw + this.wy * dt);
    let g = land(p.x, p.z); for (const s of [2, 4, 7]) g = Math.max(g, land(p.x + fly.vel.x * s, p.z + fly.vel.z * s)); const h = g + this.up - p.y; aim.pitch = lerp(aim.pitch, clamp(h / 95, -.30, .38) + .05 * Math.sin(this.t * .37), ease(dt, .9));
    return { yaw: aim.yaw, pitch: aim.pitch, lift: 0, turn: 0, /* a long way is flown fast, and he slows down in good time to be seen arriving */ boost: !!g_ && d > 2200 && Math.abs(e) < .5, soar: !!g_ && d > 5000 && Math.abs(e) < .3, thrust: !!g_ || h > 22 || Math.sin(this.t * .21) > .25 };
  }
}
