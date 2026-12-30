// Flying with the head: turn it and he turns, tilt it and he leans over, nod and he dives. An open mouth breathes fire, leaning in to the screen hurries him on, leaning back slows him down and lands him, and a look up at the sky takes off.
import { clamp } from '../engine/core.js';
const ease = (dt, k) => 1 - Math.exp(-dt * k), past = (v, d, f) => Math.sign(v) * clamp((Math.abs(v) - d) / (f - d)), mid = L => [...L].sort((a, b) => a - b)[L.length >> 1];
export class Head {
  // say: a word about how it is going. rate: pictures a second
  constructor(say, rate = 24) { this.say = say; this.rate = rate; this.on = this.seen = this.want = false; this.f = { x: 0, y: 0, r: 0, z: 0, m: 0 }; this.x = this.y = this.r = 0; this.fire = false; this.near = 0; this.up = false; this.gone = 9; this.rest = null; this.L = []; this.ms = 0; this.run = 0; }
  // the camera is only ever opened by this, and it is closed again by stop()
  async start() {
    if (this.want) return true; this.want = true; const id = ++this.run, dead = () => id !== this.run; if (!navigator.mediaDevices?.getUserMedia) { this.want = false; this.say(isSecureContext ? 'This browser has no camera to offer' : 'The camera works on the https address only'); return false; } this.say('Asking for the camera');
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: this.rate, max: 30 } } }); if (dead()) { for (const t of s.getTracks()) t.stop(); return false; } this.cam = s; s.getVideoTracks()[0].addEventListener('ended', () => { if (!dead()) { this.stop(); this.say('The camera was turned off'); } }); const v = this.v = document.createElement('video'); v.muted = v.playsInline = true; v.srcObject = s; await v.play(); if (dead()) return false; }
    catch (e) { if (dead()) return false; this.stop(); this.say(e.name === 'NotAllowedError' ? 'The camera was not allowed' : e.name === 'NotFoundError' ? 'No camera was found' : 'The camera would not start'); return false; }
    this.say('Getting ready, about 7 MB the first time'); const ok = await new Promise(r => { const w = this.w = new Worker(new URL('./head-worker.js', import.meta.url), { type: 'module' }); w.onerror = () => r(false); w.onmessage = e => { const d = e.data; if (d.ready) r(true); else if (d.fail) { console.warn('head:', d.fail); if (this.on) { this.stop(); this.say('Lost the face tracker'); } r(false); } else this.hear(d); }; w.postMessage({ init: 1 }); });
    if (dead()) return false; if (!ok) { this.stop(); this.say('The face tracker could not be fetched'); return false; } this.on = true; this.level(); this.busy = false; this.pump(id); this.say(''); return true;
  }
  stop() { this.run++; this.want = this.on = this.seen = false; for (const t of this.cam?.getTracks() || []) t.stop(); this.w?.terminate(); if (this.v) this.v.srcObject = null; this.cam = this.w = this.v = null; this.x = this.y = this.r = this.near = 0; this.fire = this.up = false; this.gone = 9; }
  // the way he sits and looks in the next moment is straight ahead
  level() { this.rest = null; this.L = []; this.x = this.y = this.r = this.near = 0; this.fire = this.up = false; }
  // one small picture at a time, never a queue, and a rest as long as the work itself where that is slow
  pump(id) {
    let last = 0; const go = async () => { if (id !== this.run) return; const v = this.v, t = performance.now(), due = Math.max(1000 / this.rate - 4, Math.min(150, this.ms * 2)); if (!this.busy && !this.nap && v.readyState >= 2 && t - last >= due && !document.hidden) { last = t; this.busy = true; try { const s = 320 / Math.max(v.videoWidth, v.videoHeight), pic = await createImageBitmap(v, { resizeWidth: Math.round(v.videoWidth * s), resizeHeight: Math.round(v.videoHeight * s), resizeQuality: 'low' }); if (id !== this.run) return pic.close(); this.w.postMessage({ pic }, [pic]); } catch { this.busy = false; } } if (v.paused) v.play().catch(() => { }); /* by the clock: some phones stop telling of new pictures once the video is out of sight */ setTimeout(go, Math.max(8, due - (performance.now() - last))); }; go();
  }
  hear({ out, ms }) {
    this.busy = false; this.ms += (ms - this.ms) * (ms < this.ms ? .4 : this.ms ? .1 : 1); if (!out) { this.seen = false; return; } this.seen = true; this.gone = 0; this.raw = out;
    if (!this.rest) { this.L.push(out); if (this.L.length < 9) return; this.rest = Object.fromEntries(Object.keys(out).map(k => [k, mid(this.L.map(o => o[k]))])); this.rest.m = Math.min(this.rest.m, .06); this.L = []; }
    const R = this.rest, f = this.f; f.x = past(out.x - R.x, .07, .44); f.r = past(out.r - R.r, .09, .46); { const y = out.y - R.y; f.y = past(y, .05, y > 0 ? .36 : .32); } f.z = out.z / R.z; f.m = out.m - R.m;
    /* open to begin, nearly shut to end, so a word or a smile does not set anything alight */ this.fire = f.m > (this.fire ? .075 : .11); this.near = f.z < (this.near > 0 ? .90 : .83) ? 1 : f.z > (this.near < 0 ? 1.10 : 1.18) ? -1 : 0;
    /* people sink into their chairs: what is nearly straight ahead slowly becomes it */ if (!f.x && !f.r && Math.abs(f.y) < .3 && !this.near) for (const k of ['x', 'y', 'r', 'z']) R[k] += (out[k] - R[k]) * .004;
  }
  // ground: on his feet, where a look up means off we go, but only after the head has been level there
  update(dt, ground) {
    this.gone += dt; const f = this.f, k = this.on && this.rest && this.gone < .6 ? 1 : 0, e = ease(dt, k ? 11 : 3); this.x += (f.x * k - this.x) * e; this.y += (f.y * k * (this.near < 0 ? .25 : 1) - this.y) * e; this.r += (f.r * k - this.r) * e; if (!k) { this.fire = false; this.near = 0; }
    if (!ground) { this.set = false; this.look = 0; this.up = false; } else { if (Math.abs(f.y) < .35 && this.near >= 0) this.set = true; else if (this.near < 0) this.set = false; /* leaning back lifts the chin as well */ this.look = this.set && k && f.y > .7 ? (this.look || 0) + dt : 0; this.up = this.look > .3; }
  }
  get flying() { return this.on && !!this.rest && this.gone < 3; }
  // how fast he should come round, -1 to 1 and right is more
  get turn() { const v = clamp(this.x + this.r * .7, -1.15, 1.15); return v * (.4 + .6 * Math.min(1, Math.abs(v))); }
}
