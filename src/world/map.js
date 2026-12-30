// The drawn map: what the editor saves, turned into fields the ground shader and the collision code both read.
import * as THREE from 'three';
import { U, AIR, clamp, lerp, sstep, rng, hash } from '../engine/core.js';
export const N = 1024, CELL = .5, HALF = N * CELL / 2, FAR = 24; // 512 m square, half-metre grid
export const LINES = { road: { w: 3.5, curve: 1 }, river: { w: 5, curve: 1 }, wall: {}, hedge: {}, fence: {}, }, AREAS = { wood: 1, clear: 1 }, HOUSES = { stone: 2, thatch: 3, ruin: 0 };
export const MAP = { on: false, items: [], base: 'keep', rivers: [], lines: [], houses: [], trees: [], enemies: [], bridges: [], horses: [], start: null, f: null };
const M = AIR ? 2 : N /* nobody draws on the real map */, data = new Float32Array(M * M * 4), tex = new THREE.DataTexture(data, M, M, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; U.tMap = { value: tex }; U.uMapOn = { value: 0 };
// same lookup as mapF in core.js: road distance, river distance (negative in the water), water level, cleared land
const NONE = [FAR, FAR, 0, 0], out = [0, 0, 0, 0];
export function mapF(x, z) { if (!MAP.on || Math.max(Math.abs(x), Math.abs(z)) > HALF - 1) return NONE; const u = (x + HALF) / CELL - .5, v = (z + HALF) / CELL - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = (j * N + i) * 4, b = a + N * 4; for (let k = 0; k < 4; k++) out[k] = (data[a + k] * (1 - f) + data[a + 4 + k] * f) * (1 - g) + (data[b + k] * (1 - f) + data[b + 4 + k] * f) * g; return out; }
// evenly spaced points along a drawn line, rounded where the line is a road or a river
export function trace(p, curve, step = 1.2) {
  if (p.length < 2) return p.slice(); const Q = []; const at = (a, b, c, d, t) => curve ? .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t) : lerp(b, c, t);
  for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let k = 0; k < n; k++) Q.push([at(a[0], b[0], c[0], d[0], k / n), at(a[1], b[1], c[1], d[1], k / n)]); } Q.push(p[p.length - 1].slice()); return Q;
}
export const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const splat = (Q, val, R) => { for (let i = 0; i < Q.length - 1; i++) { const [ax, az] = Q[i], [bx, bz] = Q[i + 1], ex = bx - ax, ez = bz - az, l = ex * ex + ez * ez + 1e-9, r = (lo, hi) => [clamp(Math.floor((lo - R + HALF) / CELL), 0, N - 1), clamp(Math.ceil((hi + R + HALF) / CELL), 0, N - 1)], [x0, x1] = r(Math.min(ax, bx), Math.max(ax, bx)), [z0, z1] = r(Math.min(az, bz), Math.max(az, bz)); for (let j = z0; j <= z1; j++) for (let k = x0; k <= x1; k++) { const x = (k + .5) * CELL - HALF - ax, z = (j + .5) * CELL - HALF - az, t = clamp((x * ex + z * ez) / l), d = Math.hypot(x - ex * t, z - ez * t); if (d < R) val((j * N + k) * 4, d, i + t); } } };
// humpback bridges stand wherever a road meets the river
const RISE = 1.3; export const HUMP = u => RISE * .5 * (1 + Math.cos(Math.PI * clamp(u, -1, 1)));
export function deckAt(x, z, pad = .4) { for (const b of MAP.bridges) { const dx = x - b.x, dz = z - b.z, u = dx * b.cx + dz * b.cz, v = -dx * b.cz + dz * b.cx; if (Math.abs(u) <= b.L && Math.abs(v) <= b.W + pad) return lerp(b.y0, b.y1, (u / b.L + 1) / 2) + HUMP(u / b.L); } return null; }
function findBridges(low, roadX) {
  const roads = MAP.lines.filter(l => l.t === 'road').map(l => ({ Q: l.Q, w: l.w })); for (const n of [-1, 0, 1]) { const Q = []; for (let z = -HALF + 4; z <= HALF - 4; z += 1.5) { const x = roadX(z) + n * 320; if (Math.abs(x) < HALF - 4) Q.push([x, z]); } if (Q.length > 8) roads.push({ Q, w: 3.5, gen: true }); }
  for (const R of roads) { const Q = R.Q; for (const r of MAP.rivers) { let last = -99; for (let i = 0; i < Q.length - 1; i++) for (let k = 0; k < r.Q.length - 1; k++) { const [ax, az] = Q[i], [bx, bz] = Q[i + 1], [cx, cz] = r.Q[k], [dx, dz] = r.Q[k + 1], ex = bx - ax, ez = bz - az, fx = dx - cx, fz = dz - cz, D = ex * fz - ez * fx; if (Math.abs(D) < 1e-6) continue; const t = ((cx - ax) * fz - (cz - az) * fx) / D, u = ((cx - ax) * ez - (cz - az) * ex) / D; if (t < 0 || t >= 1 || u < 0 || u >= 1 || i - last < 7) continue;
    const X = ax + ex * t, Z = az + ez * t; if (R.gen && mapF(X, Z)[3] > .5) continue; const sn = Math.max(.5, Math.abs(D) / Math.hypot(ex, ez) / Math.hypot(fx, fz)), want = Math.min(16, r.w / sn + 4.8), walk = s => { let L = want, j = i, px = X, pz = Z; for (;;) { const n = Q[s > 0 ? j + 1 : j]; if (!n) return [px, pz]; const l = Math.hypot(n[0] - px, n[1] - pz); if (l >= L) return [lerp(px, n[0], L / l), lerp(pz, n[1], L / l)]; L -= l; px = n[0]; pz = n[1]; j += s; } }, A = walk(-1), B = walk(1), L = Math.hypot(B[0] - A[0], B[1] - A[1]) / 2; if (L < 3.5) continue; last = i;
    const b = { x: (A[0] + B[0]) / 2, z: (A[1] + B[1]) / 2, cx: (B[0] - A[0]) / 2 / L, cz: (B[1] - A[1]) / 2 / L, L, W: R.w / 2 + .15, span: Math.min(L - 2.6, r.w / sn + .5), lvl: r.y[k], y0: low(...A) + .08, y1: low(...B) + .08 }; b.off = clamp((X - b.x) * b.cx + (Z - b.z) * b.cz, -1.2, 1.2); MAP.bridges.push(b); } } }
  // under the deck there is only the river: no tarmac, no verge
  for (const b of MAP.bridges) { const R = b.L + 1, g = v => clamp(Math.round((v + HALF) / CELL), 0, N - 1); for (let j = g(b.z - R); j <= g(b.z + R); j++) for (let i = g(b.x - R); i <= g(b.x + R); i++) { const x = (i + .5) * CELL - HALF - b.x, z = (j + .5) * CELL - HALF - b.z, u = Math.abs(x * b.cx + z * b.cz), v = Math.abs(-x * b.cz + z * b.cx); if (u < b.L - .9 && v < b.W + 3) { const k = (j * N + i) * 4; data[k] = FAR; data[k + 3] = 1; } } }
}
export function setMap(m, low, roadX) {
  const items = (m?.items || []).filter(q => q.p ? q.p.length > 1 : Number.isFinite(q.x)); Object.assign(MAP, { items, base: m?.base === 'empty' ? 'empty' : 'keep', rivers: [], lines: [], houses: [], trees: [], enemies: [], bridges: [], horses: [], start: null }); MAP.on = items.length > 0 || MAP.base === 'empty'; U.uMapOn.value = MAP.on ? 1 : 0; if (!MAP.on) return;
  for (let i = 0; i < data.length; i += 4) { data[i] = data[i + 1] = FAR; data[i + 2] = 0; data[i + 3] = MAP.base === 'empty' ? 1 : 0; }
  if (MAP.base === 'empty') for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const e = Math.min(i, j, N - 1 - i, N - 1 - j) * CELL; if (e < 14) data[(j * N + i) * 4 + 3] = sstep(2, 14, e); }
  for (const q of items) {
    if (q.t === 'road') { const Q = trace(q.p, 1), w = (q.w || 3.5) / 2 - 1.75; splat(Q, (i, d) => { if (d - w < data[i]) data[i] = d - w; }, FAR + w); MAP.lines.push({ t: 'road', Q, w: q.w || 3.5 }); }
    else if (q.t === 'river') { let Q = trace(q.p, 1); if (low(...Q[0]) < low(...Q[Q.length - 1])) Q = Q.reverse(); // water runs downhill from the higher end
      const y = []; let m = 1e9; for (const p of Q) { m = Math.min(m - .004, low(p[0], p[1]) - .42); y.push(m); } for (let k = 0; k < 6; k++) for (let i = 1; i < y.length - 1; i++) y[i] = (y[i - 1] + y[i] * 2 + y[i + 1]) / 4;
      const w = (q.w || 5) / 2; splat(Q, (i, d, t) => { const e = d - w; if (e < data[i + 1]) { data[i + 1] = e; const k = Math.min(y.length - 2, Math.floor(t)); data[i + 2] = lerp(y[k], y[k + 1], t - k); } }, FAR + w); MAP.rivers.push({ Q, y, w }); }
    else if (q.t === 'clear') { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, z] of q.p) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } const g = v => clamp(Math.round((v + HALF) / CELL), 0, N - 1); for (let j = g(b); j <= g(d); j++) for (let i = g(a); i <= g(c); i++) if (inside(q.p, (i + .5) * CELL - HALF, (j + .5) * CELL - HALF)) data[(j * N + i) * 4 + 3] = 1; }
    else if (q.t === 'wall' || q.t === 'hedge' || q.t === 'fence') MAP.lines.push({ t: q.t, Q: trace(q.p, 0, q.t === 'fence' ? 2.4 : 2) });
    else if (q.t === 'house') MAP.houses.push({ x: q.x, z: q.z, a: q.a || 0, s: HOUSES[q.k] ?? 2 });
    else if (q.t === 'tree') MAP.trees.push({ x: q.x, z: q.z, k: q.k || 'ash', s: q.s || 1 });
    else if (q.t === 'wood') { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, z] of q.p) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } const G = 4.6; for (let j = Math.floor(b / G); j * G < d; j++) for (let i = Math.floor(a / G); i * G < c; i++) { const x = (i + .15 + .7 * hash(i, j, 91)) * G, z = (j + .15 + .7 * hash(i, j, 92)) * G, h = hash(i, j, 93); if (inside(q.p, x, z) && h < .86) MAP.trees.push({ x, z, k: h < .4 ? 'ash' : h < .62 ? 'ivy' : h < .8 ? 'haw' : 'snag', s: .8 + .5 * hash(i, j, 94) }); } }
    else if (q.t === 'enemy') MAP.enemies.push([q.x, q.z]); else if (q.t === 'start') MAP.start = q; else if (q.t === 'horse') MAP.horses.push(q);
  }
  findBridges(low, roadX);
  tex.needsUpdate = true;
}
