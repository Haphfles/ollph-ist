// The soundtrack of Godless, standing in until this game has its own: a low drone on A, bells in a long echo, a warm chord while the sun is low, and a
// dark voice under the fire. Notes, levels and echo are the ones in that game's 05-audio.js. Nothing is recorded.
import { U, clamp, sstep } from '../engine/core.js';
const KEY = 'ollpheist-music', LEVEL = 1.15, CALM = [196, 220, 262, 294, 330, 392], DARK = [98, 131, 147, 196, 220];
export class Music {
  constructor() { this.on = 1; try { this.on = localStorage.getItem(KEY) === '0' ? 0 : 1; } catch { } this.x = null; this.next = 14; this.rest = 0; this.place = null; this.down = false; }
  start(x) {
    if (this.x || !x) return; this.x = x; const g = v => { const q = x.createGain(); q.gain.value = v; return q; }, osc = (f, t = 'sine') => { const o = x.createOscillator(); o.type = t; o.frequency.value = f; o.start(); return o; }, m = this.m = g(0); m.connect(x.destination); m.gain.linearRampToValueAtTime(this.on * LEVEL, x.currentTime + 4);
    const d = this.fx = x.createDelay(2), f = g(.62), w = g(.55); d.delayTime.value = .61; d.connect(f).connect(d); d.connect(w).connect(m); [55, 82.4, 110.2, 164.6].forEach((h, i) => osc(h, i ? 'sine' : 'triangle').connect(g(.05 / (1 + i * .6))).connect(m));
    const l = x.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 300; this.low = l; this.v = g(0); osc(73, 'sawtooth').connect(l); osc(146.7).connect(l); l.connect(this.v).connect(m); this.v.connect(d); this.sun = g(0); [330, 415.3, 494, 660].forEach((h, i) => osc(h * (1 + (i - 1.5) * .0012)).connect(g(.03 / (1 + i * .4))).connect(this.sun)); this.sun.connect(m); this.sun.connect(d);
    document.addEventListener('visibilitychange', () => this.level()); this.bell(523, .06, 5); this.bell(659, .05, 6, .22); this.bell(784, .05, 7, .5);
  }
  level() { if (this.x) { const g = this.m.gain, t = this.x.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(this.on && !document.hidden ? LEVEL : 0, t, .15); } }
  mute() { this.on ^= 1; try { localStorage.setItem(KEY, String(this.on)); } catch { } this.level(); return this.on; }
  bell(f, v = .06, l = 3, wait = 0) { const x = this.x; if (!x || !this.on) return; const t = x.currentTime + wait; [1, 2.76, 5.4].forEach((k, i) => { const o = x.createOscillator(), g = x.createGain(); o.frequency.value = f * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v / (1 + i * 2.5), t + .012); g.gain.exponentialRampToValueAtTime(1e-4, t + l / (1 + i)); o.connect(g).connect(this.m); g.connect(this.fx); o.start(t); o.stop(t + l); o.onended = () => g.disconnect(); }); this.next = Math.max(this.next, 7); }
  // s: { fire: is he breathing, ground: is he standing, place: the name on the screen }
  update(dt, s) {
    const x = this.x; if (!x) return; const t = x.currentTime, n = U.uNight.value, y = U.uSunDir.value.y; this.v.gain.setTargetAtTime(s.fire ? .10 : 0, t, s.fire ? .15 : .35); this.low.frequency.setTargetAtTime(s.fire ? 620 : 120, t, .2); this.sun.gain.setTargetAtTime((1 - n) * (1 - sstep(.10, .55, y)) * .7, t, 1.5); this.rest -= dt; this.next -= dt;
    if (s.ground !== this.down) { this.down = s.ground; this.bell(s.ground ? 147 : 220, .08, s.ground ? 7 : 5); } /* down, or away */
    if (s.place !== this.place) { if (this.place !== null && s.place && this.rest < 0) { this.bell(262, .09, 7); this.bell(392, .07, 7, .22); this.rest = 25; } this.place = s.place; } /* somewhere with a name */
    if (this.next < 0) { const L = n > .5 || U.uRain.value > .3 ? DARK : CALM, i = Math.floor(Math.random() * L.length); this.bell(L[i], .05 + Math.random() * .025, 7); if (Math.random() < .4) this.bell(L[clamp(i + (Math.random() < .5 ? 2 : -2), 0, L.length - 1)], .04, 6, .61); this.next = 8 + Math.random() * 12; }
  }
}
