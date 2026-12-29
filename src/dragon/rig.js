// The dragon's skeleton in flight. Bones and weights come from the Blender rig (assets/dragon_rig.bin, made by tools/dragon_rig.py); this
// file only poses them.
import * as THREE from 'three';
import { V3, lerp, sstep } from '../engine/core.js'; import { bindBones } from '../characters/dragon-rig.js';
const Qt = () => new THREE.Quaternion(), UP = V3(0, 1, 0);
export const CORE = V3(0, 2.45, -.4); // the point the animal turns about
const rx = a => Qt().setFromAxisAngle(V3(1, 0, 0), a), ry = a => Qt().setFromAxisAngle(UP, a), rz = a => Qt().setFromAxisAngle(V3(0, 0, 1), a);
// turn one frame (direction, up) onto another
const basis = (d, u) => { const z = d.clone().normalize(), x = V3().crossVectors(u, z).normalize(), y = V3().crossVectors(z, x); return new THREE.Matrix4().makeBasis(x, y, z); }, frame = (d, u) => Qt().setFromRotationMatrix(basis(d, u));
export class Rig {
  constructor(D, F) { // D: the model, F: loadBones()
    const J = D.meta.joints, id = this.id = {}, v = a => V3(...a), B = this.B = F.m.bones.map((b, i) => { const n = b.n.replace('.', ''); id[n] = i; return { n, p: id[b.p?.replace('.', '')] ?? -1, o: v(b.h) }; }), nb = B.length, o = n => B[id[n]].o; this.NT = B.filter(b => /^tail/.test(b.n)).length; this.NN = B.filter(b => /^neck/.test(b.n)).length; this.reach = 1; for (const b of B) b.neck = /^(neck[1-9]|head)$/.test(b.n); /* these may slide a little apart as the neck stretches */ bindBones(D.geo, F.A); this.tuck = F.m.tuck; this.slack(D.geo, F.A);
    this.data = new Float32Array(nb * 12); this.tex = new THREE.DataTexture(this.data, 3, nb, THREE.RGBAFormat, THREE.FloatType); this.q = B.map(() => Qt()); this.x = B.map(b => b.o.clone()); this.set = B.map(() => Qt()); this.hd = v(D.meta.head.f); this.hu = v(D.meta.head.u);
    // resting frames of the left limbs; the right side is always the mirror image
    const wn = V3().crossVectors(v(J.finger3_tip).sub(v(J.wing_wrist)), v(J.finger1_tip).sub(v(J.wing_wrist))).normalize(); if (wn.y < 0) wn.negate(); const F0 = this.F0 = {}, rest = (n, to, u) => { const d = to.clone().sub(o(n + 'L')).normalize(); F0[n] = frame(d, u).invert(); }; rest('up', o('foreL'), wn); rest('fore', v(J.wing_wrist), wn); for (let k = 0; k < 4; k++) { rest('f' + k + 'a', o('f' + k + 'bL'), wn); rest('f' + k + 'b', o('f' + k + 'cL'), wn); rest('f' + k + 'c', v(J['finger' + k + '_tip']), wn); } const X = V3(1, 0, 0); rest('arm', o('farmL'), X); rest('farm', o('handL'), X); rest('hand', v(J.arm_ball), X); rest('thigh', o('shinL'), X); rest('shin', o('footL'), X); rest('foot', o('toesL'), X); rest('toes', o('toesL').clone().add(V3(0, 0, 1)), X);
  }
  // the loose skin between wing and flank: how far it is drawn in, and the way it faces, once the wing is folded away
  slack(geos, A) { this.uTuck = { value: 0 }; geos.forEach((g, j) => { const k = j ? 'lod1' : 'skin', f = c => new Float32Array(A(k + '_s' + c).slice().buffer), v = new Uint32Array(A(k + '_si').slice().buffer), d = f('d'), n = f('n'), N = g.skin.attributes.normal, P = new Float32Array(N.count * 3), M = new Float32Array(N.count * 3); for (let i = 0; i < N.count; i++) { M[i * 3] = N.getX(i); M[i * 3 + 1] = N.getY(i); M[i * 3 + 2] = N.getZ(i); } v.forEach((a, i) => { P.set(d.subarray(i * 3, i * 3 + 3), a * 3); M.set(n.subarray(i * 3, i * 3 + 3), a * 3); }); g.skin.setAttribute('aTk', new THREE.BufferAttribute(P, 3)); g.skin.setAttribute('aTn', new THREE.BufferAttribute(M, 3)); }); }
  // wings laid along the back, 0 to 1, over whatever they were doing
  fold(f) { this.uTuck.value = sstep(.25, 1, f); if (f < .001) return; const id = this.id; for (const n in this.tuck) { const lag = n[0] === 'f' && n !== 'fore' ? sstep(.12, 1, f) : sstep(0, .9, f), q = (this.tq ||= {})[n] ||= frame(V3(...this.tuck[n][0]), V3(...this.tuck[n][1])).multiply(this.F0[n]); this.set[id[n + 'L']].slerp(q, lag); this.set[id[n + 'R']].slerp((this.tm ||= Qt()).set(q.x, -q.y, -q.z, q.w), lag); } }
  // make a dragon built for standing still follow the bones instead
  // the shape as it came, before this: another body, built from species and age, brings its own way of following the bones
  bare(dr) { for (const m of dr.mesh) for (const k of [m.material, m.material.userData.depth]) k.vertexShader = k.userData.plain; }
  wear(dr) { for (const m of dr.mesh) for (const k of [m.material, m.material.userData.depth]) { k.userData.plain = k.vertexShader; k.defines = { ...k.defines, SKIN: 1, BONETEX: 1, VIEWM: '.65' }; k.uniforms.tBones = { value: this.tex }; if (m === dr.skin) { k.uniforms.uTuck = this.uTuck; k.vertexShader = k.vertexShader.replace('in vec4 aJ;', 'uniform float uTuck; in vec3 aTk,aTn; in vec4 aJ;').replace('mat4 B=bone(', 'p+=aTk*uTuck; n=normalize(mix(n,aTn,uTuck));\n  mat4 B=bone('); } k.needsUpdate = true; } }
  put(n, s, q) { const t = this.set[this.id[n + (s > 0 ? 'L' : 'R')]]; s > 0 ? t.copy(q) : t.set(q.x, -q.y, -q.z, q.w); }
  aim(n, s, d, u, k = 1) { const q = frame(d, u).multiply(this.F0[n]); if (k < 1) q.slerp(Qt(), 1 - k); this.put(n, s, q); }
  // one wing. e, e2, e3: lift at shoulder, elbow, wrist; fold 0 spread .. 1 swept back; tw: trailing edge up; bend: finger curl; k: 0 standing .. 1 flying
  wing(s, { e, e2, e3, fold, tw, bend, k }) {
    const D = Math.PI / 180, dir = (az, el, t) => { const v = V3(Math.cos(az * D), 0, -Math.sin(az * D)).applyQuaternion(rx(t)), z = rz(el); return [v.applyQuaternion(z), V3(0, 1, 0).applyQuaternion(rx(t)).applyQuaternion(z)]; }; this.aim('up', s, ...dir(lerp(34, 62, fold), e, tw * .3), k); this.aim('fore', s, ...dir(lerp(-24, -66, fold), e + e2, tw * .5), k); const A = [112, 80, 48, 18], Z = [101, 95, 89, 82]; for (let f = 0; f < 4; f++) for (let c = 0; c < 3; c++) this.aim('f' + f + 'abc'[c], s, ...dir(lerp(A[f], Z[f], Math.min(1, fold * 1.1)) + c * (f === 3 ? 7 : 2) * (1 - fold), e + e2 + e3 + bend * (c + .4) * (f > 1 ? 1 : .5), tw + bend * .55 * (c + .5) * (f < 3 ? 1 : .3)), k);
  }
  leg(s, k, swing = 0) { const X = V3(1, 0, 0), d = (x, y, z) => V3(x, y + swing * .10, z); this.aim('thigh', s, d(.30, -.60, -.62), X, k); this.aim('shin', s, d(.02, -.16, -1), X, k); this.aim('foot', s, d(0, -.34, -.94), X, k); this.aim('toes', s, d(0, -.62, -.78), X, k); }
  arm(s, k, swing = 0) { const X = V3(1, 0, 0), d = (x, y, z) => V3(x, y + swing * .08, z); this.aim('arm', s, d(.24, -.42, -.88), X, k); this.aim('farm', s, d(-.05, -.42, .90), X, k); this.aim('hand', s, d(0, -.94, .20), X, k); }
  // bones are set in the animal's own space, then placed in the world
  place(M, Q) { const m = new THREE.Matrix4(), d = this.data, t = V3(), q = Qt(), S = V3(1, 1, 1); this.B.forEach((b, i) => { if (b.p >= 0) this.x[i].copy(b.o).sub(this.B[b.p].o).multiplyScalar(b.neck ? this.reach : 1).applyQuaternion(this.set[b.p]).add(this.x[b.p]); t.copy(b.o).negate().applyQuaternion(this.set[i]).add(this.x[i]).applyMatrix4(M); q.copy(Q).multiply(this.set[i]); const e = m.compose(t, q, S).elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) d[i * 12 + r * 4 + c] = e[c * 4 + r]; }); this.tex.needsUpdate = true; this.M = M; }
  // where a point of the resting model is now
  at(n, p, o = V3()) { const i = typeof n === 'string' ? this.id[n] : n, d = this.data, k = i * 12; return o.set(d[k] * p.x + d[k + 1] * p.y + d[k + 2] * p.z + d[k + 3], d[k + 4] * p.x + d[k + 5] * p.y + d[k + 6] * p.z + d[k + 7], d[k + 8] * p.x + d[k + 9] * p.y + d[k + 10] * p.z + d[k + 11]); }
  dir(n, v, o = V3()) { const d = this.data, k = this.id[n] * 12; return o.set(d[k] * v.x + d[k + 1] * v.y + d[k + 2] * v.z, d[k + 4] * v.x + d[k + 5] * v.y + d[k + 6] * v.z, d[k + 8] * v.x + d[k + 9] * v.y + d[k + 10] * v.z); }
}
export { rx, ry, rz, frame, Qt };
