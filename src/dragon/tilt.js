// The opening screen follows the phone: turn or tip it and the view turns with it, as if the screen were a window he sits outside.
import * as THREE from 'three'; import { clamp } from '../engine/core.js';
const Q = () => new THREE.Quaternion(), RAD = Math.PI / 180, DOWN = -.75, UP = .5;
export class Tilt {
  // ask: the button for phones that only share their movement once the player says yes (iPhone, iPad)
  constructor(ask) {
    this.yaw = this.pitch = 0; this.x = this.y = 0; this.on = false; this.moved = -1e9; this.was = null; this.ask = ask; const E = globalThis.DeviceOrientationEvent; if (!E) return;
    addEventListener('deviceorientation', e => this.feel(e)); if (typeof E.requestPermission !== 'function' || !isSecureContext) return;
    ask.hidden = false; ask.addEventListener('click', async e => { e.stopPropagation(); /* this tap is not the one that takes off */ try { await E.requestPermission(); } catch { } ask.hidden = true; });
  }
  feel(e) {
    if (e.beta === null || e.gamma === null) return; if (!this.ask.hidden) this.ask.hidden = true; const q = Q().setFromEuler(new THREE.Euler(e.beta * RAD, e.gamma * RAD, (e.alpha || 0) * RAD, 'ZXY')), a = (screen.orientation?.angle ?? globalThis.orientation ?? 0) * RAD, was = this.was; this.was = q; if (!was || a !== this.a || !this.on) { this.a = a; return; }
    /* how far it turned since the last word from it, measured across, up and out of the screen */
    const d = was.clone().invert().multiply(q); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); const s = Math.hypot(d.x, d.y, d.z); if (s < 1e-6) return; const k = 2 * Math.atan2(s, d.w) / s; if (s * k > .8) return; /* a jump, not a hand */ const c = Math.cos(a), n = Math.sin(a), rx = (d.x * c - d.y * n) * k, ry = (d.x * n + d.y * c) * k, rz = d.z * k;
    /* held upright, turning round is a turn about the screen's height; lying flat, it is a turn like a steering wheel. Both count, and so does tipping one side */
    const g = new THREE.Vector3(0, 0, 1).applyQuaternion(q.clone().invert()), up = g.x * n + g.y * c; this.yaw += ry + rz * clamp(g.z / (1 + Math.max(0, up)), -1, 1); this.pitch = clamp(this.pitch + rx, DOWN, UP); if (s * k > .0015) this.moved = performance.now();
  }
  get busy() { return performance.now() - this.moved < 600; }
  // on: whether the view is the phone's to move. Each time it is handed over, the way the phone is held then is straight ahead
  update(dt, on) { if (on && !this.on) { this.yaw = this.pitch = this.x = this.y = 0; this.was = null; } this.on = on; const e = 1 - Math.exp(-dt * 11); this.x += (this.yaw - this.x) * e; this.y += (this.pitch - this.y) * e; }
}
