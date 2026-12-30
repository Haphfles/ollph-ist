// A phone in the hand steers the dragon on this screen. What it says arrives here; what the game needs to know is read once a frame.
import { Wire } from './wire.js'; import { draw } from './qr.js'; import { code } from './rooms.js';
const NEAR = /^(localhost|127\.0\.0\.1)$/, KEY = 'ollpheist-pad', keep = v => { try { if (v === undefined) return sessionStorage.getItem(KEY); v ? sessionStorage.setItem(KEY, v) : sessionStorage.removeItem(KEY); } catch { return null; } };
export class Phone {
  // on: change() when it comes, goes or steers another way; press() for a button while nobody flies; act(name)
  constructor(el, on) {
    this.el = el; this.on_ = on; this.wire = null; this.here = false; this.x = this.y = this.sx = this.sy = 0; this.b = 0; this.tilt = false; this.move = false; this.at = -1e9; this.want = 0; this.turn = 0; this.said = ''; el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-x]')) this.show(false); });
    /* a page that is loaded again finds its phone again */ if (keep()) { this.code = keep(); this.ring(); }
  }
  // is there a hand on the other end, and was it heard from just now?
  get on() { return this.here && performance.now() - this.at < 2500; }
  get far() { return Math.max(Math.abs(this.sx), Math.abs(this.sy) * .8); }
  ring() { this.wire ||= new Wire('Screen', this.code, { here: v => { this.here = v; if (v) { this.at = performance.now(); this.seq = null; this.n = undefined; this.told = ''; } this.look(); }, word: b => this.word(b) }); }
  // the card with the code. way: 1 stick, 2 motion
  async ask(way) {
    this.want = way; this.turn = this.turn + 1 & 63; this.told = ''; if (this.on) return; this.code ||= code(); keep(this.code); this.show(true); const p = this.el.querySelector('p'), pic = this.el.querySelector('.qr'); this.state('Getting ready'); let base = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, 'pad.html');
    if (NEAR.test(location.hostname)) { /* a phone cannot open "localhost": the local server opens a small door for it on the Wi-Fi */ try { const r = await fetch('/pad-door'); if (!r.ok) throw 0; base = (await r.json()).url; } catch { pic.innerHTML = ''; return this.state('This computer is not on a Wi-Fi network'); } }
    const u = `${base}#${this.code}${way === 2 ? '-m' : ''}`; pic.innerHTML = draw(u); pic.dataset.url = u; p.textContent = NEAR.test(location.hostname) && way === 2 ? 'Point your phone’s camera at the code. On this test address only the joystick works: phones share their movement only with the game’s own web address.' : 'Point your phone’s camera at the code and open the link.'; this.state('Waiting for your phone'); this.ring();
  }
  show(v) { this.el.hidden = !v; if (!v) return; this.el.querySelector('.x').focus?.({ preventScroll: true }); }
  state(t) { this.el.querySelector('small').textContent = t; }
  stop() { keep(''); this.show(false); if (!this.wire) return; this.wire.close(); this.wire = null; this.here = false; this.b = this.x = this.y = this.sx = this.sy = 0; this.look(); }
  look() { const k = `${this.on}${this.tilt}`; if (k === this.was) return; this.was = k; if (this.on) this.show(false); this.on_.change(this.on); }
  // kind, count, across, along, buttons, what it is doing, and small requests with a number so that none is done twice
  word(b) {
    if (b[0] !== 9 || b.length < 8) return; if (this.seq != null && (b[1] - this.seq & 255) > 200) return; this.seq = b[1]; this.at = performance.now(); const s = v => (v << 24 >> 24) / 127, was = this.b; this.x = s(b[2]); this.y = s(b[3]); this.b = b[5] & 4 ? 0 : b[4]; this.tilt = !!(b[5] & 1); this.move = !!(b[5] & 2); if (b[5] & 4) { this.x = this.y = 0; } this.look();
    if (b[6] !== this.n) { const old = this.n; this.n = b[6]; if (old !== undefined && b[7]) this.on_.act(b[7]); } if (this.b & ~was) this.on_.press(this.b & ~was);
  }
  // back to the phone: is he flying, does he stand
  tell(live, ground, first, burn) { const n = performance.now(), w = Uint8Array.of(2, (live ? 1 : 0) | (ground ? 2 : 0) | (first ? 4 : 0) | (burn ? 8 : 0), this.turn << 2 | this.want), k = w.join(); if (!this.here || k === this.told && n - this.sent < 4000 || n - this.sent < 70) return; if (this.wire?.send(w)) { this.told = k; this.sent = n; } }
  // every frame, as if it were a mouse and keys. free: whether the reins are his
  feed(ms, key, dt, ground, free, cross, low) {
    const e = 1 - Math.exp(-dt * 14), c = v => v * (.35 + .65 * v * v), on = this.on; if (!on) { this.b = this.x = this.y = 0; } this.sx += (this.x - this.sx) * e; this.sy += (this.y - this.sy) * e; if (this.tilt) { if (free) ms.dx += this.sx * (.4 + .6 * Math.abs(this.sx)) * 860 * dt; } else { ms.dx += c(this.sx) * 860 * dt; if (!ground) ms.dy += c(this.sy) * 620 * dt; }
    const K = this.b, fire = K & 1, race = K & 2, slow = K & 4, sup = K & 8, y = this.y, go = ground ? this.tilt ? y > .4 ? 1 : y < -.5 ? -1 : 0 : y < -.93 ? 2 : y < -.3 ? 1 : y > .5 ? -1 : 0 : 0; if (ground !== this.g) { this.g = ground; this.held = race; } if (!race) this.held = 0; const r = race && !this.held;
    const S = { fire: !!fire, Space: !!(ground && r), KeyW: ground ? go > 0 : !!r, ShiftLeft: ground ? go > 1 : !!r, KeyS: ground ? go < 0 || !!slow : !!slow, KeyQ: !!sup && !ground, KeyC: !!(slow && this.tilt && !ground && low) }, q = Object.values(S).join(); if (q === this.q) return; this.q = q; ms.f = S.fire; for (const k in S) if (k !== 'fire') key[k] = S[k];
  }
}
