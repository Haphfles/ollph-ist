// The battle between dragons online: what fire does to whom, who fell to whom, and the score. The rooms only pass these few bytes on, so every player keeps his own health and his own points and tells the others.
import { V3, clamp } from '../engine/core.js'; import { K } from '../engine/fx.js'; import { heading } from './flyer.js';
export const GOAL = 500; const KILL = 100, HELP = 50, HEAL = 12, REST = 6, SHIELD = 5, FALL = 2.8, END = 10, BITE = .22, BASE = { h: 100, pts: 0, ko: 0, dn: 0, safe: true, down: false, round: 0 };
const $ = q => document.querySelector(q), R = () => Math.random() * 2 - 1;
export class Battle {
  // n: the online game. n.g also gives fx, audio, shake(k), roar(), rise(): put him back on a roof
  constructor(n) { this.n = n; this.S = new Map(); this.room = ''; this.left = -1e9; this.me = { ...BASE }; this.give = new Map(); this.owe = new Map(); this.t = 0; this.fall = 0; this.red = 0; this.hitT = 0; this.over = null; this.said = ''; this.el = $('#board'); this.clean(); }
  get on() { return this.n.on && this.S.size > 0; }
  get down() { return this.fall > 0; }
  clean() { Object.assign(this.me, BASE, { round: this.me.round }); this.owe.clear(); this.give.clear(); this.shield = SHIELD; this.calm = 9; this.over = null; this.alone = 0; this.told = -9; this.fresh = true; }
  // back in the same sky within five minutes: the points are still his
  enter(room) { this.S.clear(); this.give.clear(); if (room !== this.room || this.t - this.left > 300) { this.me.round = 0; this.clean(); } this.room = room; this.fresh = true; }
  gone(id) { this.S.delete(id); this.owe.delete(id); this.give.delete(id); this.left = this.t; }
  name(id) { return id === this.n.id ? 'You' : this.n.P.get(id)?.me.name || 'Someone'; }
  send(...b) { const w = this.n.ws; if (this.n.on && w?.readyState === 1) w.send(new Uint8Array(b)); }
  // ---- what the others say. 2: how he stands; 3: he fell, to whom, and who helped; 4: his fire touched somebody
  hear(id, b) {
    if (!this.n.P.has(id)) return; const u = i => b[i] | b[i + 1] << 8;
    if (b[0] === 2 && b.length >= 9) { const r = u(5), q = this.S.get(id) || {}; this.S.set(id, Object.assign(q, { safe: !!(b[1] & 1), down: !!(b[1] & 2), h: Math.min(100, b[2]), pts: u(3), round: r, ko: b[7], dn: b[8] })); if (r > this.me.round) this.next(r); if (r === this.me.round && q.pts >= GOAL) this.win(id); }
    if (b[0] === 3 && b.length >= 5 && u(3) === this.me.round && !this.over) { const mine = b[1] === this.n.id, help = b[2] >> this.n.id & 1, who = this.name(id), q = this.S.get(id); if (q) { q.down = true; q.h = 0; } if (mine) { this.me.ko++; this.gain(KILL); this.n.g.say(`You brought down ${who}  +${KILL}`); this.ding(1); } else if (help) { this.gain(HELP); this.n.g.say(`You helped bring down ${who}  +${HELP}`); this.ding(.7); } else this.n.g.say(b[1] === 255 ? `${who} fell` : `${this.name(b[1])} brought down ${who}`); }
    if (b[0] === 4 && b.length >= 3 && b[1] === this.n.id) this.hurt(id, Math.min(25, b[2] / 4));
  }
  gain(n) { this.me.pts = Math.min(65000, this.me.pts + n); this.fresh = true; if (this.me.pts >= GOAL) this.win(this.n.id); }
  hurt(id, d) {
    const m = this.me; if (m.safe || this.down || this.over || !d) return; m.h -= d; this.calm = 0; this.red = Math.min(1, this.red + .22 + d * .03); this.fresh = true; const o = this.owe.get(id) || { d: 0 }; o.d = (this.t - o.t > 12 ? 0 : o.d) + d; o.t = this.t; this.owe.set(id, o); this.n.g.shake(.3); if (document.body.classList.contains('touch')) navigator.vibrate?.(40);
    if (m.h > 0) return; m.h = 0; m.dn++; m.down = true; this.fall = FALL; let help = 0; for (const [k, q] of this.owe) if (k !== id && q.d >= 25 && this.t - q.t < 12) help |= 1 << k; this.owe.clear(); this.give.clear(); this.send(3, id, help, m.round & 255, m.round >> 8); this.n.g.say(`${this.name(id)} brought you down`); this.n.g.shake(1); this.n.g.roar();
  }
  // ---- somebody has won: everyone sees it for ten seconds, and then it starts again from nothing
  win(id) { if (this.over) return; this.over = { t: END }; this.give.clear(); const e = $('#win'); e.querySelector('b').textContent = id === this.n.id ? 'You rule the sky' : `${this.name(id)} rules the sky`; e.classList.add('on'); this.ding(id === this.n.id ? 1 : .5); this.fresh = true; }
  next(r) { this.me.round = r; const s = this.over; this.clean(); this.fall = 0; if (s) this.n.g.say('A new battle begins'); $('#win').classList.remove('on'); }
  ding(k) { const x = this.n.g.audio.x; if (!x) return; [392, 587, 784].forEach((f, i) => { const o = x.createOscillator(), a = x.createGain(), T = x.currentTime + i * .09; o.type = 'triangle'; o.frequency.value = f; a.gain.setValueAtTime(0, T); a.gain.linearRampToValueAtTime(.12 * k, T + .015); a.gain.exponentialRampToValueAtTime(1e-4, T + .7); o.connect(a).connect(x.destination); o.start(T); o.stop(T + .75); }); }
  // ---- every frame. safe: nobody has the reins, so nobody may burn him, and he burns nobody
  update(dt, safe, gap = 1) {
    /* real seconds, so that a slow computer does not hold up the others */ { const t = this.n.now; dt = Math.min(1, t - (this.at ?? t)); this.at = t; } this.t += dt; const m = this.me, g = this.n.g; this.hitT = Math.max(0, this.hitT - dt); this.red = Math.max(0, this.red - dt * .9);
    if (this.fall > 0) { this.smoke(dt, g.fly.pos, g.fly.vel, g.fly.s, 1); if (this.fall !== 1e-3 && (this.fall -= dt) <= 0) { this.fall = 1e-3; /* held here until he stands on a roof again */ const r = m.round; g.rise().then(() => { this.fall = 0; if (m.round === r) { m.h = 100; m.down = false; } this.shield = SHIELD; this.fresh = true; }); } }
    this.shield = Math.max(0, this.shield - dt); const was = m.safe; m.safe = safe || this.shield > 0; if (m.safe !== was) this.fresh = true; this.calm += dt; if (this.calm > REST && !this.down && m.h < 100) m.h = Math.min(100, m.h + HEAL * dt);
    if (!this.on) { if ((this.alone += dt) > 20 && (m.pts || m.ko || m.dn)) this.clean(); } else this.alone = 0;
    if (this.over && (this.over.t -= dt) <= 0) this.next(m.round + 1); else if (this.over) { const s = `The next battle starts in ${Math.ceil(this.over.t)}`, e = $('#win span'); if (e.textContent !== s) e.textContent = s; }
    for (const o of this.n.P.values()) { const q = this.S.get(o.id); if (q && o.seen && (q.down || q.h < 40)) this.smoke(dt, o.fly.pos, o.fly.vel, o.size, q.down ? 1 : .35); } if (!this.down && m.h < 40) this.smoke(dt, g.fly.pos, g.fly.vel, g.fly.s, .2);
    if (this.on && !this.down && !this.over && !safe) this.burn(); if (this.n.on && this.n.P.size) this.tell(); /* whoever is here is told, heard from or not: somebody has to speak first */ { /* the picture may have black bands above and below: keep inside it */ const y = Math.round((1 - gap) / 2 * innerHeight); if (y !== this.band) document.documentElement.style.setProperty('--band', (this.band = y) + 'px'); } this.draw();
  }
  // his own burning gas against every other body: each parcel bites once, and then rolls along with whoever it caught
  burn() {
    const { fire } = this.n.g, A = V3(), B = V3(), F = V3(); for (const o of this.n.P.values()) { const q = this.S.get(o.id); if (!q || !o.seen || q.down) continue; const f = o.fly, s = o.size; f.heart(A); heading(f.yaw, f.body || 0, F); B.copy(A).addScaledVector(F, 5.5 * s); A.addScaledVector(F, -5 * s); const dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, L = dx * dx + dy * dy + dz * dz; let n = 0;
      for (const p of fire.P) { if (p.by >= 0 || p.bit) continue; const x = p.p.x - A.x, y = p.p.y - A.y, z = p.p.z - A.z, u = clamp((x * dx + y * dy + z * dz) / L), r = 3.4 * s + Math.min(3, p.r) * .7; if ((x - dx * u) ** 2 + (y - dy * u) ** 2 + (z - dz * u) ** 2 > r * r) continue; p.bit = true; n++; p.life = Math.min(p.life, p.t + .3 + Math.random() * .25); p.v.multiplyScalar(.3).addScaledVector(f.vel, .7); }
      if (!n || q.safe) continue; const d = n * BITE; this.give.set(o.id, (this.give.get(o.id) || 0) + d); q.h = Math.max(1, q.h - d); if (this.hitT < .05) this.n.g.audio.noise(0, .07, 1900, 3, .22, 'bandpass', .002); this.hitT = .16; }
  }
  tell() {
    const m = this.me, t = this.n.now, gap = t - this.told; if (t - (this.gave ?? -9) > .25) { let best = null; for (const [id, d] of this.give) if (d >= .25 && (!best || d > best[1])) best = [id, d]; if (best) { const v = Math.min(100, Math.floor(best[1] * 4)); this.give.set(best[0], best[1] - v / 4); this.send(4, best[0], v); this.gave = t; } }
    if (gap > (this.fresh ? .4 : 1.5)) { this.fresh = false; this.told = t; this.send(2, (m.safe ? 1 : 0) | (m.down ? 2 : 0), Math.ceil(m.h), m.pts & 255, m.pts >> 8, m.round & 255, m.round >> 8, Math.min(255, m.ko), Math.min(255, m.dn)); }
  }
  smoke(dt, p, v, s, k) { this.sm = Math.min(12, (this.sm || 0) + dt * 46 * k); for (; this.sm > 1; this.sm--) { const c = .015 + Math.random() * .03, at = V3(p.x + R() * 2 * s, p.y + (R() * 1.2 + 1) * s, p.z + R() * 2 * s); this.n.g.fx.add(K.DUST, at, V3(v.x * .25 + R(), 1.5 + Math.random() * 2, v.z * .25 + R()), .7 * s, 1.6 + Math.random() * 1.6, [c, c * .96, c * .93], .5, { grow: (2.4 + Math.random() * 2) * s, drag: 1.2, wind: .7 }); if (k > .5 && Math.random() < .6) this.n.g.fx.add(K.SPARK, at, V3(v.x * .5 + R() * 5, R() * 4 + 2, v.z * .5 + R() * 5), .03, .6 + Math.random() * .8, [40, 13, 2.4], 1, { g: 3, drag: 1.2, st: .02 }); } }
  // ---- the board: first to five hundred, everyone in order, and how much life is left
  draw() {
    const m = this.me, on = this.on, b = document.body.classList; if (this.shown !== on) { this.shown = on; this.el.hidden = !on; } const red = this.down ? .85 : Math.max(this.red * .8, on && m.h < 35 ? .35 : 0), rs = red.toFixed(2); if (rs !== this.rs) $('#hurt').style.opacity = this.rs = rs; const hit = this.hitT > 0; if (hit !== this.lit) b.toggle('hit', this.lit = hit); if (!on) { if ($('#win').classList.contains('on') && !this.over) $('#win').classList.remove('on'); return; }
    const L = [{ id: this.n.id, me: true, name: this.n.me().name, pts: m.pts }]; for (const [id, q] of this.S) L.push({ id, name: this.name(id), pts: q.round === m.round ? q.pts : 0 }); L.sort((x, y) => y.pts - x.pts || x.id - y.id); const s = JSON.stringify(L); if (s !== this.said) { this.said = s; const u = this.el.querySelector('ol'); u.textContent = ''; const small = b.contains('touch') ? 3 : 8, i0 = L.findIndex(q => q.me); L.forEach((q, i) => { if (i >= small && !q.me || i === small - 1 && i0 >= small) return; const li = document.createElement('li'); for (const t of [i + 1, q.name, q.pts]) { const e = document.createElement('span'); e.textContent = t; li.append(e); } if (q.me) li.className = 'me'; u.append(li); }); }
    const h = Math.ceil(m.h); if (h !== this.hh) { this.hh = h; const e = this.el.querySelector('u'); e.style.width = h + '%'; e.classList.toggle('low', h < 35); } if (m.safe !== this.ss) this.el.classList.toggle('safe', this.ss = m.safe);
  }
}
