// Light that belongs to a place. Every horse and person feels the light around them with a handful of rays:
// open sky where it can be seen, and otherwise the ground, wall, hedge or tree in the way, lit as it is lit.
import { V3, U, TAB, clamp, lerp, sstep } from './core.js'; import { H, world as land, waterAt } from '../world/world.js'; import { MAP } from '../world/map.js';
const N = 48, DIR = [], Y = [], A = [3.1416, 2.0944, 2.0944, 2.0944, .7854, .7854, .7854, .7854, .7854], W = 4 * Math.PI / N;
for (let i = 0; i < N; i++) { const y = 1 - (2 * i + 1) / N, r = Math.sqrt(1 - y * y), a = i * 2.399963, x = Math.cos(a) * r, z = Math.sin(a) * r; DIR.push(V3(x, y, z)); Y.push([.282095, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)]); }
const B9 = n => [.282095, .488603 * n.y, .488603 * n.z, .488603 * n.x, 1.092548 * n.x * n.y, 1.092548 * n.y * n.z, .315392 * (3 * n.z * n.z - 1), 1.092548 * n.x * n.z, .546274 * (n.x * n.x - n.y * n.y)];
const COL = { stone: [.20, .19, .17], bush: [.040, .048, .022], wood: [.075, .065, .050], grass: [.050, .066, .022], mud: [.058, .042, .029], tar: [.055, .055, .055], snow: [.78, .80, .84] };
const vq = (x, y) => { const i = Math.floor(x), j = Math.floor(y), s = t => t * t * t * (t * (t * 6 - 15) + 10), u = s(x - i), v = s(y - j), T = (a, b) => TAB[(b & 255) * 256 + (a & 255)]; return lerp(lerp(T(i, j), T(i + 1, j), u), lerp(T(i, j + 1), T(i + 1, j + 1), u), v); };
const cloud = (x, z) => { const w = U.uWind.value, t = U.uTime.value * .006; let px = x / 210 + w.x * t + 3.1, py = z / 210 + w.y * t + 8.4, s = 0, a = .5; for (let i = 0; i < 4; i++) { s += a * vq(px, py); const q = 1.6 * px - 1.2 * py + 7.3; py = 1.2 * px + 1.6 * py + 7.3; px = q; a *= .5; } const c = U.uCv.value * .35; return lerp(.3, 1, 1 - sstep(.60 - c, .74 - c, s / .9375)); };
const _n = V3(), _c = V3();
export class Probe {
  constructor(u) { this.u = u; this.L = DIR.map(() => null); this.i = 0; this.o = V3(1e9, 0, 0); this.S = []; this.C = []; this.sun = 1; this.age = 0; }
  gather(world, p) { this.room = world.room; this.o.copy(p); this.age = 0; const near = (x, z, r) => (x - p.x) ** 2 + (z - p.z) ** 2 < r * r; this.S = world.seg.filter(s => { const ex = s.bx - s.ax, ez = s.bz - s.az, t = clamp(((p.x - s.ax) * ex + (p.z - s.az) * ez) / (ex * ex + ez * ez + 1e-6)); return near(s.ax + ex * t, s.az + ez * t, 20); }); this.C = world.cyl.filter(c => near(c.x, c.z, 16)).map(c => ({ ...c, y: H(c.x, c.z), k: c.r / .26 })); }
  // light arriving from one direction: out = colour, returns how much open sky is left
  ray(o, d, out) {
    if (this.room) return this.room(o, d, out);
    let t = 1e9, m = null, thru = 1; for (const s of this.S) { const ex = s.bx - s.ax, ez = s.bz - s.az, l = Math.hypot(ex, ez), nx = -ez / l, nz = ex / l, dn = d.x * nx + d.z * nz; if (Math.abs(dn) < 1e-4) continue; const q = -((o.x - s.ax) * nx + (o.z - s.az) * nz) / dn; if (q < 0 || q > t) continue; const x = o.x + d.x * q, z = o.z + d.z * q, a = ((x - s.ax) * ex + (z - s.az) * ez) / (l * l), y = o.y + d.y * q; if (a < 0 || a > 1 || y > H(x, z) + s.h) continue; t = q; m = s.m === 'bush' ? 'bush' : 'stone'; const sg = dn > 0 ? -1 : 1; _n.set(nx * sg, .15, nz * sg).normalize(); }
    for (const c of this.C) { const ox = o.x - c.x, oz = o.z - c.z, a = d.x * d.x + d.z * d.z + 1e-6, b = ox * d.x + oz * d.z, D = b * b - a * (ox * ox + oz * oz - c.r * c.r); if (D > 0) { const q = (-b - Math.sqrt(D)) / a; if (q > 0 && q < t && o.y + d.y * q < c.y + c.h) { t = q; m = 'wood'; _n.set(-d.x, 0, -d.z).normalize(); } } if (c.m === 'wood' && d.y > 0) { const R = 2.3 * c.k, oy = o.y - c.y - 4.6 * c.k, b2 = ox * d.x + oy * d.y + oz * d.z, D2 = b2 * b2 - (ox * ox + oy * oy + oz * oz - R * R); if (D2 > 0 && -b2 + Math.sqrt(D2) > 0) thru *= 1 - .5 * Math.min(1, Math.sqrt(D2) / R * 1.3); } }
    if (d.y < -.02) { const g = H(o.x, o.z), q = Math.max(.1, o.y - g) / -d.y; if (q < t) { t = Math.min(q, 60); const x = o.x + d.x * t, z = o.z + d.z * t, w = land(x, z); m = MAP.rivers.length && waterAt(x, z) !== null ? 'water' : w[2] > .5 ? 'tar' : w[1] > .4 ? 'mud' : 'grass'; _n.set(0, 1, 0); } }
    if (!m) return thru; if (m === 'water') { out.set(0, 0, 0); return .12; }
    const c = COL[m], sn = U.uSnow.value * clamp(_n.y * 1.3), s = U.uSunDir.value, b = B9(_n), E = _c.set(0, 0, 0); for (let k = 0; k < 9; k++) E.addScaledVector(U.uSH.value[k], b[k]); E.multiplyScalar(m === 'grass' ? .75 : .85); E.addScaledVector(U.uSunCol.value, Math.max(0, _n.dot(s)) * this.sun * (d.y < -.8 ? .35 : m === 'grass' ? .8 : 1)); out.set(E.x * lerp(c[0], COL.snow[0], sn), E.y * lerp(c[1], COL.snow[1], sn), E.z * lerp(c[2], COL.snow[2], sn)).multiplyScalar(1 / Math.PI); out.max(V3()); return 0;
  }
  update(world, sky, p, h = 1.1, n = 5) {
    const o = V3(p.x, 0, p.z), g = H(p.x, p.z), first = !this.L[0]; o.y = Math.max(p.y, g) + h; if (++this.age > 50 || o.distanceToSquared(this.o) > 6) this.gather(world, o); const s = U.uSunDir.value, q = V3(), sv = (s.y > 0 ? this.ray(o, s, q) : 0) * cloud(o.x, o.z); this.sun = first ? sv : lerp(this.sun, sv, .12);
    for (let k = first ? N : n; k--;) { const i = this.i = (this.i + 1) % N, c = V3(), v = this.ray(o, DIR[i], c), l = this.L[i]; if (l) { l.c.lerp(c, .6); l.v = lerp(l.v, v, .6); } else this.L[i] = { c, v }; }
    // only what differs from open sky is added, so standing in the open costs no accuracy
    const F = this.u.uLP.value, S = U.uSH.value; for (let k = 0; k < 9; k++) F[k].copy(S[k]); for (let i = 0; i < N; i++) { const l = this.L[i], v = sky.look(i, DIR[i], q); v.multiplyScalar(l.v - 1).add(l.c); const y = Y[i]; for (let k = 0; k < 9; k++) F[k].addScaledVector(v, y[k] * A[k] * W); } this.u.uPG.value = g;
  }
}
