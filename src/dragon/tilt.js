// Two things from the way the phone is held. In flight, if the player asks for it, tipping the phone steers him.
// And the opening screen follows the phone: turn or tip it and the view turns with it, as if the screen were a window he sits outside.
import * as THREE from 'three'; import { clamp } from '../engine/core.js';
const Q = () => new THREE.Quaternion(), RAD = Math.PI / 180, DOWN = -.75, UP = .5;
export class Tilt {
  // ask: the button for phones that only share their movement once the player says yes (iPhone, iPad)
  constructor(ask) {
    this.yaw = this.pitch = 0; this.x = this.y = 0; this.on = false; this.moved = -1e9; this.was = null; this.ask = ask; /* steering: whether it is wanted, how the phone is held when he should fly straight, and how far it is tipped from there, -1 to 1 */ this.fly = this.heard = false; this.rest = null; this.tx = this.ty = this.sx = this.sy = 0; const E = globalThis.DeviceOrientationEvent; if (!E) return;
    addEventListener('deviceorientation', e => this.feel(e)); if (typeof E.requestPermission !== 'function' || !isSecureContext) return;
    ask.hidden = false; ask.addEventListener('click', async e => { e.stopPropagation(); /* this tap is not the one that takes off */ try { await E.requestPermission(); } catch { } ask.hidden = true; });
  }
  // iPhones and iPads share their movement only once the player has said yes, and only during a tap
  async allow() { const E = globalThis.DeviceOrientationEvent; if (!E) return false; if (typeof E.requestPermission !== 'function') return true; try { return await E.requestPermission() === 'granted' || !!this.was; } catch { return !!this.was; } }
  // from now on, the way the phone is held at this moment is straight ahead
  level() { this.rest = null; this.tx = this.ty = this.sx = this.sy = 0; }
  // up: which way is up, seen from the phone. Like a steering wheel from side to side, and a joystick to and fro
  hand(up, c, n, a) { const y = up.x * n + up.y * c, r = Math.asin(clamp(up.y * n - up.x * c, -1, 1)), p = Math.atan2(y, up.z); if (!this.rest || this.rest.a !== a) this.rest = { r, p, a }; const w = v => Math.atan2(Math.sin(v), Math.cos(v)), f = v => { const s = Math.min(1, Math.max(0, Math.abs(v) - .09) / .91); return Math.sign(v) * s; }; const q = this.quick || 1; /* how much a little tip counts for */ this.tx = f(w(r - this.rest.r) / .50 * q); this.ty = f(w(this.rest.p - p) / .44 * q); }
  // on his feet, straight ahead is measured afresh from how the phone is held as he lands, and in the air again it is as it was before
  foot(on) { on = !!on; if (on === this.down) return; this.down = on; if (on) { this.air = this.rest; this.level(); } else if (this.air) { this.rest = this.air; this.air = null; } }
  steer(dt) { const e = 1 - Math.exp(-dt * 12); this.sx += (this.tx - this.sx) * e; this.sy += (this.ty - this.sy) * e; }
  feel(e) {
    if (e.beta === null || e.gamma === null) return; if (!this.ask.hidden) this.ask.hidden = true; const q = Q().setFromEuler(new THREE.Euler(e.beta * RAD, e.gamma * RAD, (e.alpha || 0) * RAD, 'ZXY')), a = (screen.orientation?.angle ?? globalThis.orientation ?? 0) * RAD, was = this.was; this.was = q; this.heard = true; if (this.fly) { this.hand(new THREE.Vector3(0, 0, 1).applyQuaternion(q.clone().invert()), Math.cos(a), Math.sin(a), a); if (was && was.angleTo(q) > .0015) this.moved = performance.now(); } if (!was || a !== this.a || !this.on) { this.a = a; return; }
    /* how far it turned since the last word from it, measured across, up and out of the screen */
    const d = was.clone().invert().multiply(q); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); const s = Math.hypot(d.x, d.y, d.z); if (s < 1e-6) return; const k = 2 * Math.atan2(s, d.w) / s; if (s * k > .8) return; /* a jump, not a hand */ const c = Math.cos(a), n = Math.sin(a), rx = (d.x * c - d.y * n) * k, ry = (d.x * n + d.y * c) * k, rz = d.z * k;
    /* held upright, turning round is a turn about the screen's height; lying flat, it is a turn like a steering wheel. Both count, and so does tipping one side */
    const g = new THREE.Vector3(0, 0, 1).applyQuaternion(q.clone().invert()), up = g.x * n + g.y * c; this.yaw += ry + rz * clamp(g.z / (1 + Math.max(0, up)), -1, 1); this.pitch = clamp(this.pitch + rx, DOWN, UP); if (s * k > .0015) this.moved = performance.now();
  }
  get busy() { return performance.now() - this.moved < 600; }
  // on: whether the view is the phone's to move. Each time it is handed over, the way the phone is held then is straight ahead
  update(dt, on) { if (on && !this.on) { this.yaw = this.pitch = this.x = this.y = 0; this.was = null; } this.on = on; const e = 1 - Math.exp(-dt * 11); this.x += (this.yaw - this.x) * e; this.y += (this.pitch - this.y) * e; }
}
