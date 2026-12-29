// The dragon on foot. Each foot is set down on one spot of the real ground and stays there while the body passes over it; then it is lifted, swung
// and put down where the body is going to be. The legs are worked out from the feet, so nothing slides, from a slow walk up to a run.
import { V3, clamp, lerp, sstep } from '../engine/core.js'; import { ry, rx, rz, Qt, frame } from './rig.js';
const Y = V3(0, 1, 0), X = V3(1, 0, 0), TAU = Math.PI * 2, bump = (a, b, c, x) => sstep(a, b, x) * (1 - sstep(b, c, x));
export class Walk {
  constructor(rig, D, land) {
    this.rig = rig; this.s = 1; /* a smaller dragon takes the same steps in a world that is larger by as much, so everything in here is measured in his own size */ this.land = (x, z) => land(x * this.s, z * this.s) / this.s; this.ph = 0; this.w = 0; this.on = false; this.f = 0; this.fall = []; this.sp = 0; const o = n => rig.B[rig.id[n + 'L']].o.clone(), J = D.meta.joints;
    this.legs = [[1, 1, 0, 0], [0, 1, .75, .5], [1, -1, .5, .5], [0, -1, .25, 1]].map(([hind, s, o0, o1]) => { const n = hind ? ['thigh', 'shin', 'foot'] : ['arm', 'farm', 'hand'], L = { hind, s, o0, o1, n, root: o(n[0]), knee: o(n[1]), ank: o(n[2]), ball: hind ? o('toes') : V3(...J.arm_ball), at: V3(), from: V3(), to: V3(), yaw: 0, y0: 0, y1: 0, down: true, k: -1, lift: 0, u: 0 }; L.l1 = L.root.distanceTo(L.knee); L.l2 = L.knee.distanceTo(L.ank); L.up = L.ank.clone().sub(L.ball); const k = L.ank.clone().sub(L.root).normalize(); L.pole = L.knee.clone().sub(L.root); L.pole.addScaledVector(k, -L.pole.dot(k)).normalize(); L.home = V3(L.ball.x * s * .95, 0, L.ball.z + (hind ? .10 : -.04)); return L; });
  }
  spot(L, x, z, yaw, o) { o.copy(L.home).applyQuaternion(ry(yaw + Math.PI)); o.x += x; o.z += z; o.y = this.land(o.x, o.z); return o; }
  // him, in those measures
  fit(f) { const s = this.s; if (s === 1) return f; const o = this.f1 ||= { pos: V3() }; o.pos.copy(f.pos).multiplyScalar(1 / s); o.v = f.v / s; o.wy = f.wy; o.yaw = f.yaw; o.hy = f.hy / s; o.vy = (f.vy || 0) / s; return o; }
  size(s) { const k = this.s / s; if (k === 1) return; this.s = s; for (const L of this.legs) { for (const v of [L.at, L.from, L.to]) v.multiplyScalar(k); L.gh *= k; L.h0 *= k; } }
  start(f) { f = this.fit(f); this.on = true; this.hold = false; this.ph = .3; for (const L of this.legs) { this.spot(L, f.pos.x, f.pos.z, f.yaw, L.at); L.yaw = f.yaw; L.down = true; L.k = -1; L.lift = 0; } }
  shift(dx, dz) { dx /= this.s; dz /= this.s; for (const L of this.legs) for (const v of [L.at, L.from, L.to]) { v.x -= dx; v.z -= dz; } }
  // how far on he will be, t seconds from now
  ahead(f, t) { const m = f.yaw + f.wy * t / 2; return [f.pos.x - Math.sin(m) * f.v * t, f.pos.z - Math.cos(m) * f.v * t, f.yaw + f.wy * t]; }
  step(dt, f, go) {
    if (!this.on) this.start(f); f = this.fit(f); const sp = this.sp = Math.max(Math.abs(f.v), Math.abs(f.wy) * 1.5), run = this.run = sstep(3.2, 6.5, sp), T = clamp(2.05 * Math.pow(1.15 / Math.max(sp, .3), .62), .56, 2.05), D = lerp(.66, .46, run); this.T = T; this.ph = (this.ph + dt / T) % 1; this.D = D; this.fall.length = 0;
    for (const L of this.legs) {
      L.u = (this.ph + lerp(L.o0, L.o1, run)) % 1; const off = this.spot(L, f.pos.x, f.pos.z, f.yaw, this.t ||= V3()).distanceTo(L.at), down = L.u < D || L.down && !go && sp < .25 && off < .16;
      if (L.down && !down) { L.down = false; L.from.copy(L.at); L.y0 = L.yaw; } if (!L.down && down) { L.down = true; L.at.copy(L.to); L.yaw = L.y1; this.fall.push(L); }
      if (L.down) { L.k = -1; L.lift = 0; if (off > 4) { L.at.copy(this.t); L.yaw = f.yaw; } continue; }
      const s = (L.u - D) / (1 - D), [x, z, y] = this.ahead(f, (1 - s) * (1 - D) * T + D * T / 2), k = sstep(.05, .95, s); this.spot(L, x, z, y, L.to); L.y1 = y; L.at.lerpVectors(L.from, L.to, k); L.yaw = L.y0 + (Math.atan2(Math.sin(y - L.y0), Math.cos(y - L.y0))) * k; L.k = s;
      /* up and over whatever stands in between */ const h = this.land(L.at.x, L.at.z), step = Math.max(0, h - L.at.y); L.lift = (.16 + .20 * run) * Math.pow(Math.sin(Math.PI * clamp(s)), 1.4) * clamp(.35 + L.from.distanceTo(L.to), 0, 1) + step * Math.sin(Math.PI * clamp(s));
    }
    const g = (a, b) => (this.legs[a].at.y + this.legs[b].at.y) / 2; this.y = (g(0, 1) + g(2, 3)) / 2 * this.s; this.tip = clamp((g(1, 3) - g(0, 2)) / 3.1, -.75, .75); this.lean = clamp((g(0, 1) - g(2, 3)) / 2.1, -.45, .45);
  }
  // four feet round a pole: hands above, hind feet below, a little to either side. Each holds one spot of the steel until it is lifted and set higher, lower or further round.
  // T: the tip. Heights are metres down from it, so nothing here cares where the map is measured from
  grip(dt, f, T, rad, go) {
    if (this.s !== 1) { const s = this.s, r0 = rad; f = this.fit(f); T = (this.t1 ||= V3()).copy(T).multiplyScalar(1 / s); rad = h => r0(h * s) / s; }
    const fresh = !this.hold; this.on = false; this.hold = true; this.fall.length = 0; const v = f.vy || 0, sp = this.sp = Math.max(Math.abs(v), Math.abs(f.wy) * 1.7), run = this.run = sstep(3.4, 6.5, sp), P = this.T = clamp(1.75 * Math.pow(1.15 / Math.max(sp, .3), .62), .5, 1.9), D = this.D = lerp(.66, .52, run), low = sstep(.5, 7, f.hy), turn = a => Math.atan2(Math.sin(a), Math.cos(a)); this.ph = (this.ph + dt / P) % 1;
    for (const L of this.legs) {
      L.u = (this.ph + L.o0) % 1; const h0 = f.hy + (L.hind ? 4.15 + .25 * low : 1.15 - .15 * low) + (L.s > 0 ? .28 : 0), a0 = f.yaw - L.s * lerp(1, .82, low); if (fresh) { L.gh = h0; L.ga = a0; L.down = true; } const off = Math.hypot(L.gh - h0, turn(L.ga - a0) * rad(h0)), down = L.u < D || L.down && !go && sp < .25 && off < .16; L.n1 ||= V3();
      if (L.down && !down) { L.down = false; L.h0 = L.gh; L.a0 = L.ga; } if (!L.down && down) { L.down = true; this.fall.push(L); } if (L.down) { L.k = -1; L.lift = 0; if (off > 2.6) { L.gh = h0; L.ga = a0; } }
      else { const s = L.k = (L.u - D) / (1 - D), t = (1 - s) * (1 - D) * P + D * P / 2, k = sstep(.05, .95, s); L.gh = lerp(L.h0, Math.max(.3, h0 + v * t), k); L.ga = L.a0 + turn(a0 + f.wy * t - L.a0) * k; L.lift = .30 * Math.pow(Math.sin(Math.PI * clamp(s)), 1.3); }
      const r = rad(L.gh); L.n1.set(Math.sin(L.ga), 0, Math.cos(L.ga)); L.at.set(T.x + L.n1.x * r, T.y - L.gh, T.z + L.n1.z * r); L.yaw = f.yaw;
    }
  }
  // the back and the tail give with every step
  sway(f) { const R = this.rig, S = R.set, I = R.id, w = this.w, a = this.ph * TAU, go = clamp(this.sp / 1.4) * w, b = clamp(f.wy * .35, -.3, .3) * w, s = Math.sin; S[I.belly].multiply(ry(b * .7 + .045 * go * s(a + 2.6))).multiply(rx(.05 * go * this.run * s(2 * a))); S[I.pelvis].multiply(ry(b * 1.3 + .07 * go * s(a + 2.9))).multiply(rz(.045 * go * s(a + .5))).multiply(rx(.09 * go * this.run * s(2 * a - .6))); for (let n = 0; n < R.NT; n++) S[I['tail' + n]].premultiply(ry(b * 1.3 + go * (.03 + .010 * n) * s(a + 2.3 - n * .62))); for (let n = 0; n < R.NN; n++) S[I['neck' + n]].multiply(rx(.028 * go * s(2 * a - .5 - n * .24))); }
  // legs, from where the feet are. M: where the body has been put, Q: how it is turned
  pose(M, Q) {
    const w = this.w; if (w < .002) return; if (this.s !== 1) { const P = V3(0, 2.45, -.4).applyMatrix4(M), y = P.y, e = (M = M.clone()).elements, k = 1 / this.s; e[12] += P.x * k - P.x; e[14] += P.z * k - P.z; e[13] += this.hold ? y * k - y : (y - 2.45) * k + 2.45 - y; } const R = this.rig, S = R.set, I = R.id, B = R.B, inv = M.clone().invert(), iq = Q.clone().invert(), sp = clamp(this.sp / 1.2) * (this.hold ? .45 : 1), c0 = B[I.chest].o, c1 = B[I.belly].o.clone().sub(c0).applyQuaternion(S[I.chest]).add(c0), c2 = B[I.pelvis].o.clone().sub(B[I.belly].o).applyQuaternion(S[I.belly]).add(c1);
    for (const L of this.legs) {
      const m = v => V3(v.x * L.s, v.y, v.z), mq = q => L.s > 0 ? q : Qt().set(q.x, -q.y, -q.z, q.w), hip = L.hind ? 'pelvis' : 'chest', A = m(m(L.root).sub(B[I[hip]].o).applyQuaternion(S[I[hip]]).add(L.hind ? c2 : c0)), s = L.k, up = s >= 0, st = clamp(L.u / this.D), e = .3, l = this.land, n = V3(l(L.at.x - e, L.at.z) - l(L.at.x + e, L.at.z), 2 * e, l(L.at.x, L.at.z - e) - l(L.at.x, L.at.z + e)).normalize(); if (n.y < .75) n.lerp(Y, .7).normalize(); if (this.hold) n.copy(L.n1);
      /* heel up at the end of a step, the foot folded back as it leaves and opened again to meet the ground */ const big = L.hind ? 1 : .8, roll = sp * big * (up ? lerp(.45, 1.0, sstep(0, .32, s)) * (1 - sstep(.36, .88, s)) - .16 * bump(.6, .92, 1.001, s) : .45 * sstep(.66, 1, st)), hang = sp * (up ? .75 * bump(0, .3, .85, s) : 0);
      const flat = iq.clone().multiply(Qt().setFromUnitVectors(Y, n)).multiply(ry(L.yaw + Math.PI)), foot = flat.clone().multiply(rx(roll)), ball = L.at.clone(); if (this.hold) ball.addScaledVector(n, .10 + L.lift); else ball.y += L.ball.y - .03 + L.lift + (up ? .45 * Math.sin(Math.max(0, roll)) : L.hind ? .03 * roll : .16 * Math.sin(Math.max(0, roll))); ball.applyMatrix4(inv);
      const T = m(m(L.up).applyQuaternion(foot).add(ball)), d = T.clone().sub(A), len = clamp(d.length(), .5, L.l1 + L.l2 - .004); d.normalize(); T.copy(A).addScaledVector(d, len); const c = (L.l1 * L.l1 + len * len - L.l2 * L.l2) / (2 * L.l1 * len), po = L.pole.clone().addScaledVector(d, -L.pole.dot(d)).normalize(), K = A.clone().addScaledVector(d, L.l1 * c).addScaledVector(po, L.l1 * Math.sqrt(Math.max(0, 1 - c * c)));
      const put = (k, q) => S[I[k + (L.s > 0 ? 'L' : 'R')]].slerp(q, w), aim = (k, v) => put(k, mq(frame(v, X).multiply(R.F0[k]))); aim(L.n[0], K.clone().sub(A)); aim(L.n[1], T.clone().sub(K)); put(L.n[2], foot); if (L.hind) put('toes', flat.clone().multiply(rx(hang)));
    }
  }
}
