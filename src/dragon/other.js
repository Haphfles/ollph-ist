// Another player's dragon. It has the same body and the same way of moving as one's own, but instead of being flown it is shown a tenth of a second or so in the past, between the last two things its player said.
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, scene } from '../engine/core.js'; import { ORG } from '../world/isle.js'; import { Dragon } from '../characters/dragon.js'; import { wearDragon } from '../characters/dragon-game.js'; import { COATS, GROWN } from '../characters/dragon-age.js'; import { clean } from '../characters/dragon-genes.js'; import { Flyer, heading, SPIRE } from './flyer.js'; import { CORE } from './rig.js';
const TAU = Math.PI * 2, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), LATE = .14, BASIC = ['position', 'normal', 'aUV', 'aCol', 'aMat'];
// ---- one move, 48 bytes
const i16 = v => clamp(Math.round(v), -32767, 32767), u8 = v => Math.round(clamp(v) * 255);
export function pack(f, vel, look, o) {
  const d = new DataView(new ArrayBuffer(48)); d.setUint8(0, 1); d.setUint8(1, (f.ground ? 1 : 0) | (f.cling ? 2 : 0) | (o.fire ? 4 : 0) | (f.catch ? 8 : 0) | (o.away ? 16 : 0)); d.setUint16(2, Math.floor(o.t * 1000) & 65535, true); [f.pos.x + ORG.x, f.pos.z + ORG.z, f.pos.y].forEach((v, i) => d.setInt32(4 + i * 4, Math.round(v * 100), true)); [vel.x, vel.y, vel.z].forEach((v, i) => d.setInt16(16 + i * 2, i16(v * 10), true));
  [f.yaw, f.pitch, f.body, f.roll].forEach((v, i) => d.setInt16(22 + i * 2, i16(v * 1e4), true)); d.setInt16(30, i16(f.v * 10), true); d.setInt16(32, i16(Math.atan2(-look.x, -look.z) * 1e4), true); d.setInt16(34, i16(Math.asin(clamp(look.y, -1, 1)) * 1e4), true); [f.amp, f.eff, f.k, f.legK ?? 1, f.tuck, f.ph, o.age].forEach((v, i) => d.setUint8(36 + i, u8(v || 0))); d.setInt8(43, clamp(Math.round(f.wy * 50), -127, 127)); d.setUint16(44, clamp(Math.round((f.hy || 0) * 100), 0, 65535), true); d.setInt16(46, i16((f.vy || 0) * 100), true); return new Uint8Array(d.buffer);
}
export function unpack(b) {
  if (b.length < 48 || b[0] !== 1) return null; const d = new DataView(b.buffer, b.byteOffset, b.length), g = (o, k) => d.getInt16(o, true) / k, F = b[1], u = i => b[36 + i] / 255; return { ground: !!(F & 1), cling: !!(F & 2), fire: !!(F & 4), catch: F & 8 ? 1 : 0, away: !!(F & 16), ms: d.getUint16(2, true), x: d.getInt32(4, true) / 100, z: d.getInt32(8, true) / 100, y: d.getInt32(12, true) / 100, vx: g(16, 10), vy: g(18, 10), vz: g(20, 10), yaw: g(22, 1e4), pitch: g(24, 1e4), body: g(26, 1e4), roll: g(28, 1e4), v: g(30, 10), ly: g(32, 1e4), lp: g(34, 1e4), amp: u(0), eff: u(1), k: u(2), legK: u(3), tuck: u(4), ph: u(5), age: u(6), wy: d.getInt8(43) / 50, hy: d.getUint16(44, true) / 100, up: g(46, 100) };
}
// ---- the body. The great dragon is one shape for all who fly it; a hatched one has its own head, horns and wings, so its shape is its own
const bare = g => { const q = new THREE.BufferGeometry(); for (const k of BASIC) q.setAttribute(k, g.attributes[k]); q.setIndex(g.index); q.userData = { ...g.userData }; return q; }, copy = D => D.geo.map(l => ({ skin: bare(l.skin), shell: bare(l.shell) })); let great = null;
class Beast extends Flyer {
  // how large he is belongs to him alone; the game asks only how large one's own is
  setSize(s, low = 0) { this.s = s; this.low = low; this.walk.size(s); }
}
export class Other {
  constructor(D, bones, id, me) {
    this.id = id; this.S = []; this.off = null; this.last = null; this.mark = 0; this.seen = false; this.ready = false; this.far = 0; this.jawed = false; this.me = me; const own = !!me.genes, dr = this.dr = new Dragon({}), old = !own && great, geo = own ? copy(D) : great ||= copy(D); dr.geos = geo; dr.lod = -1; dr.setLod = k => { if (k === dr.lod) return; dr.lod = k; dr.skin.geometry = geo[k].skin; dr.shell.geometry = geo[k].shell; }; dr.setLod(1); this.own = own;
    const f = this.fly = new Beast({ meta: D.meta, geo: old ? [] : geo }, dr, bones); if (own) { this.genes = clean(me.genes, Object.keys(COATS)); f.rig.bare(dr); this.him = wearDragon({ genes: this.genes, age: me.age || 0 }, f, dr, { A: bones.A, m: { ...bones.m, facepose: { ...bones.m.facepose } } /* a body writes in this one, so each has a copy */ }); this.age = me.age || 0; f.setSize(this.him.size, this.him.body.mid.y - CORE.y); } for (const m of dr.mesh) { m.visible = false; for (const k of [m.material, m.material.userData.depth]) k.defines.VIEWM = '.75'; /* he moves on his own, not along with the eye */ }
  }
  get size() { return this.fly.s; }
  get fire() { return clamp(this.fly.s ** .8, .3, 1.15); }
  show(v) { if (v === this.seen) return; this.seen = v; for (const m of this.dr.mesh) m.visible = v; }
  hear(m, now) {
    const L = this.last; m.t = L ? L.t + (((m.ms - L.ms) & 65535) / 1000) : m.ms / 1000; const d = now - m.t; /* his clock against ours: the quickest message is the truest */ this.off = this.off === null || Math.abs(d - this.off) > 2 ? d : Math.min(this.off + .004, d); this.last = m; this.S.push(m); if (this.S.length > 24) this.S.shift();
  }
  // where he was a moment ago
  at(now) {
    const S = this.S, T = now - this.off - LATE; while (S.length > 2 && S[1].t <= T) S.shift(); const a = S[0], b = S[1]; if (!b || T <= a.t) { const e = clamp(T - a.t, 0, .35); return { ...a, x: a.x + a.vx * e, y: a.y + a.vy * e, z: a.z + a.vz * e }; } const h = b.t - a.t, gap = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); if (T >= b.t || gap > 40 + 2.2 * h * Math.max(Math.abs(a.v), Math.abs(b.v))) { const e = clamp(T - b.t, 0, .35); return { ...b, x: b.x + b.vx * e, y: b.y + b.vy * e, z: b.z + b.vz * e }; }
    const u = (T - a.t) / h, o = { ...(u < .5 ? a : b) }, u2 = u * u, u3 = u2 * u, A = 2 * u3 - 3 * u2 + 1, B = (u3 - 2 * u2 + u) * h, C = 1 - A, E = (u3 - u2) * h, soft = h < .45; for (const [k, v] of [['x', 'vx'], ['y', 'vy'], ['z', 'vz']]) { o[k] = soft ? A * a[k] + B * a[v] + C * b[k] + E * b[v] : lerp(a[k], b[k], u); o[v] = lerp(a[v], b[v], u); } for (const k of ['pitch', 'body', 'roll', 'v', 'lp', 'amp', 'eff', 'k', 'legK', 'tuck', 'wy', 'hy', 'up']) o[k] = lerp(a[k], b[k], u); for (const k of ['yaw', 'ly']) o[k] = wrap(a[k] + wrap(b[k] - a[k]) * u); const dp = b.ph - a.ph; o.ph = (a.ph + (dp > .5 ? dp - 1 : dp < -.5 ? dp + 1 : dp) * u + 1) % 1; return o;
  }
  update(dt, now, eye) {
    const f = this.fly; if (!this.last) return; const s = this.at(now); this.now = s; const P = f.pos, x = s.x - ORG.x, z = s.z - ORG.z, leap = Math.hypot(x - P.x, s.y - P.y, z - P.z) > 40 + Math.abs(s.v) * .5; P.set(x, s.y, z); this.far = P.distanceTo(eye); const near = this.far < 2600; this.show(this.ready && near); f.vel.set(s.vx, s.vy, s.vz); if (!near || !this.ready) { this.jawed = false; f.walk.on = false; return; }
    if (leap || !this.was) { f.walk.on = f.walk.hold = false; f.hist.length = 0; } if (s.cling !== f.cling) f.walk.hold = false; if (!s.ground) f.walk.on = false; this.was = true;
    if (this.own && Math.abs(s.age - this.age) > .006) { this.age = s.age; this.him.body.setAge(Math.min(1, s.age)); f.setSize(this.him.size, this.him.body.mid.y - CORE.y); }
    f.t += dt; for (const k of ['yaw', 'pitch', 'body', 'roll', 'v', 'amp', 'eff', 'k', 'legK', 'tuck', 'wy', 'hy', 'ph', 'ground', 'cling', 'catch']) f[k] = s[k]; f.vy = s.up; f.aoa = f.body - f.pitch;
    if (s.cling) { const T = f.tip(f.tp ||= V3()); f.walk.grip(dt, f, T, h => SPIRE.r(SPIRE.h - h), Math.abs(s.up) > .1 || Math.abs(s.wy) > .1); f.heave = f.hv = 0; } else if (s.ground) { f.walk.step(dt, f, Math.abs(s.v) > .1 || Math.abs(s.wy) > .05); f.heave = f.hv = 0; } else { const lift = Math.sin(f.ph * TAU) * f.amp; f.hv += ((lift * .62 - f.heave) * 60 - f.hv * 9) * dt; f.heave += f.hv * dt; }
    f.pose(dt, heading(s.ly, s.lp), s.fire); this.dr.setLod(this.far > 34 ? 1 : 0);
  }
  shift(dx, dz) { this.fly.shift(dx, dz); this.fly.M.elements[12] -= dx; this.fly.M.elements[14] -= dz; for (const v of [this.dr.probe.o, this.dr.pos]) { v.x -= dx; v.z -= dz; } }
  leave() { for (const m of this.dr.mesh) { scene.remove(m); const g = m.geometry; if (m !== this.dr.skin && m !== this.dr.shell) g.dispose(); } this.fly.rig.tex.dispose(); this.him?.body.tex.dispose(); if (this.own) for (const l of this.dr.geos) for (const g of [l.skin, l.shell]) { /* what every dragon shares stays on the card */ for (const k of BASIC) g.deleteAttribute(k); g.index = null; g.dispose(); } }
}
export { GROWN };
