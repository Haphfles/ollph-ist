// Take-off, a lap in the air and a landing, for the viewer: he crouches, throws himself up off his hind legs, beats round the field and comes back down where he left.
import * as THREE from 'three';
import { V3, clamp, lerp } from '../engine/core.js';
const Q = () => new THREE.Quaternion(), X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1), rx = a => Q().setFromAxisAngle(X, a), ry = a => Q().setFromAxisAngle(Y, a), rz = a => Q().setFromAxisAngle(Z, a), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
// a smooth curve through [time, value] pairs that never overshoots them
export function curve(K) { const n = K.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((K[i + 1][1] - K[i][1]) / (K[i + 1][0] - K[i][0])); for (let i = 0; i < n; i++) m.push(i === 0 || i === n - 1 || d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])); return t => { if (t <= K[0][0]) return K[0][1]; if (t >= K[n - 1][0]) return K[n - 1][1]; let i = 0; while (t > K[i + 1][0]) i++; const h = K[i + 1][0] - K[i][0], u = (t - K[i][0]) / h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * K[i][1] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * K[i + 1][1] + (u3 - u2) * h * m[i + 1]; }; }
const R = 15, TOP = 12.5, FAST = 9, UP = 6.5, IN = 5.5, OUT = 2.0; // circle he flies, height, speed; seconds of take-off, of approach before the hind feet touch, and of settling after
const HOP = .98, PUSH = 1.16; // when the fore feet, then the hind feet, leave the ground
// take-off, from the start. h: height of the body over standing, v: speed, p: nose up, radians
const T = { h: curve([[0, 0], [.35, -.28], [.78, -.62], [1.0, -.05], [1.2, .85], [1.7, 2.1], [2.6, 4.4], [4, 8.4], [5.5, 11.6], [UP, TOP]]), v: curve([[0, 0], [.72, 0], [1.0, 1.8], [1.3, 3.8], [2.5, 6.2], [5, 8.6], [UP, FAST]]), p: curve([[0, 0], [.45, -.05], [.78, .06], [1.0, .40], [1.35, .56], [2.1, .42], [3.6, .24], [UP, .06]]) };
// landing, from the moment the hind feet touch
const L_ = { h: curve([[-IN, TOP], [-4.3, 10.9], [-2.8, 7.2], [-1.6, 3.7], [-.7, 1.55], [0, .38], [.28, -.12], [.62, -.46], [1.1, -.14], [1.7, 0]]), v: curve([[-IN, FAST], [-3.2, 7.4], [-1.6, 4.3], [-.7, 2.2], [0, 1.0], [.45, .35], [.9, 0]]), p: curve([[-IN, .04], [-3.4, .10], [-1.9, .40], [-.8, .64], [0, .50], [.30, .27], [.62, -.05], [1.05, -.03], [1.6, 0]]) };
const area = (f, a, b) => { let s = 0; const n = 400; for (let i = 0; i < n; i++) s += f(a + (i + .5) * (b - a) / n); return s * (b - a) / n; };
const S0 = area(T.v, 0, UP), S1 = area(L_.v, -IN, 0), S2 = area(L_.v, 0, 1); export const CRUISE = (2 * Math.PI * R - S0 - S1 - S2) / FAST, TOUCH = UP + CRUISE + IN, END = TOUCH + OUT;
export class Leap {
  constructor(rig, walk) { this.rig = rig; this.walk = walk; this.on = false; this.t = 0; this.rate = .62; this.amp = 1; this.bias = 0; this.wing = 0; this.tail = 0; this.air = this.h = this.pitch = this.bank = this.v = 0; this.hold = true; this.bottom = 1; this.k = 1; }
  start() {
    const d = this.rig.dr; this.on = true; this.t = 0; this.s = 0; this.y0 = d.pos.y; this.yaw0 = d.yaw; this.p0 = d.pos.clone(); this.wing = 0; this.prints(); }
  // a small dragon flies a small circle, sooner over: sizes go with his legs, times with their square root
  prints() {
    const d = { yaw: this.yaw0, pos: this.p0 }, k = this.k = this.walk.k; this.c = V3(-Math.cos(d.yaw) * R * k, 0, Math.sin(d.yaw) * R * k).add(d.pos);
    // both the footprints he leaves and the ones he comes back to
    for (const L of this.walk.legs) { L.at = V3(L.ball.x * L.s, 0, L.ball.z).applyQuaternion(ry(d.yaw + Math.PI)).add(d.pos); L.at.y = this.walk.ground(L.at.x, L.at.z); L.yaw = d.yaw; }
  }
  // moves the body along its path; returns false once he is standing again
  step(dt) {
    const rig = this.rig, d = rig.dr; if (this.walk.k !== this.k) this.prints(); const k = this.k, t = this.t += dt / Math.sqrt(k); if (t >= END) { this.on = false; d.pos.copy(this.p0); d.yaw = this.yaw0; rig.att.identity(); d.place(); return false; }
    const u = t - TOUCH, up = t < UP, land = u > -IN, C = up ? T : L_, x = up ? t : u, mid = !up && !land, v = mid ? FAST : C.v(x), G = rig.age.g, flat = rig.age.plain ? 0 : clamp((1 - G.legs) * 1.4 + (G.tail - 1) * .6, 0, .6); /* long and low: he crouches and rears less, for his tail's sake */ let h = mid ? TOP : C.h(x), p = mid ? lerp(.06, .04, (t - UP) / CRUISE) : C.p(x); if (h < 0) h *= 1 - flat; p *= 1 - flat * (1 - ss(2, 5, h));
    this.s = up ? area(T.v, 0, t) : mid ? S0 + (t - UP) * FAST : 2 * Math.PI * R - S2 - area(L_.v, u, 0); if (u > 0) this.s = 2 * Math.PI * R - S2 + area(L_.v, 0, Math.min(u, 1));
    const a = this.s / R; d.yaw = this.yaw0 + a; d.pos.set(this.c.x + Math.cos(d.yaw) * R * k, this.y0 + h * k, this.c.z - Math.sin(d.yaw) * R * k); this.v = v; this.pitch = p; this.air = ss(PUSH, PUSH + .9, t) * (1 - ss(-.9, 0, u)); this.bank = this.air * Math.min(.42, v * v / (9.8 * R)) * ss(3, 7, h);
    rig.att.copy(rz(-this.bank)).multiply(rx(-p)); d.place();
    // the wings go up while he crouches, and the first hard stroke comes with the push. He beats hard to climb, glides round the far side, and beats hard and high to stop
    this.wing = ss(.12, .74, t) * (1 - ss(.35, 1.25, u)); const glide = ss(UP - .5, UP + 1, t) * (1 - ss(TOUCH - IN - .8, TOUCH - IN + .4, t)); this.amp = lerp(1.12, .22, glide) * (1 - .35 * ss(-.2, .5, u)); this.rate = t < .80 ? 0 : 1 / Math.sqrt(k) * (ss(.80, 1.0, t) * lerp(lerp(1.15, .72, ss(2, 5, t)), .40, glide) + .30 * ss(-2.6, -1.2, u)); this.bias = .10 * glide + .24 * ss(-2.4, -.9, u); this.hold = t < .80; this.bottom = lerp(.06, .92, ss(3.5, 11.5, h)); this.bias += .20 * (1 - ss(2, 6, h)) * this.wing; this.h = h; return true;
  }
  // legs, neck and tail for this moment, over the flight pose
  pose() {
    const rig = this.rig, t = this.t, u = t - TOUCH, p = this.pitch, inv = ry(rig.dr.yaw + Math.PI).multiply(rig.att).invert(), low = 1 - ss(2.5, 6, (this.rig.dr.pos.y - this.y0) / this.k);
    for (const L of this.walk.legs) {
      const off = L.hind ? PUSH : HOP, td = L.hind ? 0 : .34, down = u < -3 ? 1 - ss(off, off + (L.hind ? .75 : .55), t) : ss(td - 1.95, td - .95, u); if (down < .001) { rig.footToes[(L.hind ? 'h' : 'f') + (L.s > 0 ? '.L' : '.R')] = undefined; continue; }
      const push = u < -3 ? (L.hind ? 1.05 * ss(.80, PUSH, t) : .75 * ss(.74, HOP, t)) : -.22 * ss(td - .7, td - .2, u) * (1 - ss(td - .06, td + .10, u)), reach = u > -3 ? ss(td - 1, td - .3, u) * (1 - ss(td + .1, td + .6, u)) : 0, flat = inv.clone().multiply(this.walk.lie(L)), ball = L.at.clone(); ball.y += L.ball.y - .03 * rig.size + (L.hind ? 0 : .10 * this.walk.pk * Math.sin(Math.max(push, 0)));
      this.walk.limb(L, { ball: rig.toRoot(ball), flat, roll: push, flatT: L.hind ? 0 : clamp(push, 0, 1), hang: u < -3 ? .9 * ss(PUSH + .10, PUSH + .5, t) : push, spread: .35 + .65 * reach, grip: u < -3 ? .5 * ss(off, off + .35, t) : 0, curl: 0, w: down });
    }
    // the head stays level and watches where he is going to land; the tail lifts clear when his hips drop
    const look = .22 * ss(-3.5, -1.5, u) * (1 - ss(-.2, .6, u)); for (let i = 0; i < 5; i++) { const k = (i + 1) / 6; rig.abs['neck' + i].premultiply(rz(this.bank * k)).multiply(rx((p + look) * k * .95)); } rig.abs.head.premultiply(rz(this.bank)).multiply(rx(p + look));
    const lift = Math.max(p, 0) * (1 + 1.7 * low) + Math.max(0, -this.h) * .42, sh = [.34, .30, .22, .12, .02, 0, 0, 0, 0]; for (let i = 0; i < 9; i++) rig.loc['tail' + i].premultiply(rx(sh[i] * lift)).premultiply(ry(-.035 * this.air));
  }
}
