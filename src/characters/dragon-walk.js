// The dragon's walk, for the viewer. Each foot is put down on one spot of the ground and stays there while the body passes over it; then it is lifted, swung and
// put down where the body is going to be. The legs are worked out from the feet, so nothing slides, and the toes stay flat while the heel comes up behind them.
import * as THREE from 'three';
import { V3, clamp, lerp } from '../engine/core.js';
const Q = () => new THREE.Quaternion(), X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1), rx = a => Q().setFromAxisAngle(X, a), ry = a => Q().setFromAxisAngle(Y, a), rz = a => Q().setFromAxisAngle(Z, a), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, bump = (a, b, c, x) => ss(a, b, x) * (1 - ss(b, c, x)), TAU = Math.PI * 2;
export const STRIDE = 2.35, PACE = 2.05, DUTY = .66, BEND = 1 / 6; // metres a cycle, seconds a cycle, share of it a foot is down, and the curve he walks (a circle 6 m in radius)
const SINK = .03;
export class Walk {
  constructor(rig, ground) {
    this.rig = rig; this.ground = ground; this.ph = 0; this.v = 0; this.on = false; this.w = 0; const b = n => rig.B[rig.id[n]], P = (n, k = 'H') => b(n)[k].clone();
    const leg = (hind, s, off, old) => { const [a, c, d] = hind ? ['thigh', 'shin', 'foot'] : ['arm', 'farm', 'hand'], L = { ...(old || { u: 0, lift: 0, k: -1 }), hind, s, off, n: [a, c, d], root: P(a + '.L'), knee: P(c + '.L'), ank: P(d + '.L'), ball: P(d + '.L', 'T'), top: null }; L.l1 = L.root.distanceTo(L.knee); L.l2 = L.knee.distanceTo(L.ank); L.up = L.ank.clone().sub(L.ball); const k = L.ank.clone().sub(L.root).normalize(); L.pole = L.knee.clone().sub(L.root); L.pole.addScaledVector(k, -L.pole.dot(k)).normalize(); L.home = V3(L.ball.x * s * .93, 0, L.ball.z + (hind ? .10 : -.04) * rig.size); return L; };
    this.leg = leg; this.legs = [leg(1, 1, 0), leg(0, 1, .75), leg(1, -1, .5), leg(0, -1, .25)]; /* left hind, left fore, right hind, right fore */ this.long = this.legs[1].l1 + this.legs[1].l2; this.k = this.pk = 1;
  }
  // he has grown: legs, stride and pace go with him. Small animals step quicker
  fit() { this.legs = this.legs.map(L => this.leg(L.hind, L.s, L.off, L)); this.k = (this.legs[1].l1 + this.legs[1].l2) / this.long; this.pk = this.rig.age.paw; }
  // where a point of the resting animal stands on the ground, for a body at p facing yaw
  spot(L, p, yaw, o = V3()) { o.copy(L.home).applyQuaternion(ry(yaw + Math.PI)); o.x += p.x; o.z += p.z; o.y = this.ground(o.x, o.z); return o; }
  // the body t seconds from now
  ahead(t) { const d = this.rig.dr, B = BEND / this.k, y = d.yaw + this.v * B * t, m = d.yaw + this.v * B * t / 2; return [V3(d.pos.x - Math.sin(m) * this.v * t, 0, d.pos.z - Math.cos(m) * this.v * t), y]; }
  start() { const d = this.rig.dr; this.on = true; this.ph = .30; this.v = this.aim = 0; this.y0 = d.pos.y; for (const L of this.legs) { L.at = V3(L.ball.x * L.s, 0, L.ball.z).applyQuaternion(ry(d.yaw + Math.PI)).add(d.pos); L.at.y = this.ground(L.at.x, L.at.z); L.yaw = d.yaw; L.down = true; } }
  // go: keep walking. Otherwise he slows, brings his feet back under him and stands
  step(dt, go) {
    const rig = this.rig, d = rig.dr, k_ = this.k, TIME = PACE * Math.sqrt(k_), SPEED = STRIDE * k_ / TIME; if (go && !this.on) this.start(); if (!this.on && this.w < .001) { this.w = 0; return 0; }
    if (this.on) {
      const e = 1 - Math.exp(-dt * 3); this.aim = lerp(this.aim, go ? SPEED : 0, e); this.v = lerp(this.v, this.aim, e); /* eased twice, so he neither starts nor stops with a jerk */ this.ph = (this.ph + dt / TIME) % 1; const dy = this.v * BEND / k_ * dt; d.yaw += dy / 2; d.pos.x -= Math.sin(d.yaw) * this.v * dt; d.pos.z -= Math.cos(d.yaw) * this.v * dt; d.yaw += dy / 2; let away = 0;
      for (const L of this.legs) {
        L.u = (this.ph + L.off) % 1; const [hp, hy] = this.ahead(0), off = this.spot(L, hp, hy).distanceTo(L.at), down = L.u < DUTY || (L.down && !go && this.v < .12 * k_ && off < .10 * k_); /* a foot already in its place is not lifted again when he is stopping */ away = Math.max(away, down ? off / k_ : 1);
        if (L.down && !down) { L.down = false; L.from = L.at.clone(); L.yaw0 = L.yaw; } if (!L.down && down) { L.down = true; L.at.copy(L.to || L.at); L.yaw = L.yaw1 ?? L.yaw; }
        if (!L.down) { const s = (L.u - DUTY) / (1 - DUTY), [p, y] = this.ahead((1 - s) * (1 - DUTY) * TIME + DUTY * TIME / 2); L.to = this.spot(L, p, y, L.to); L.yaw1 = y; const k = ss(.06, .94, s); L.at.lerpVectors(L.from, L.to, k); L.yaw = lerp(L.yaw0, L.yaw1, k); L.k = s; L.at.y = lerp(L.from.y, L.to.y, k); L.lift = .13 * (1 + .45 * rig.age.un.uTeen.value) * k_ * Math.pow(Math.sin(Math.PI * clamp(s, 0, 1)), 1.5) * clamp(.35 + L.from.distanceTo(L.to) / k_, 0, 1); } else { L.k = -1; L.lift = 0; }
      }
      let y = 0; for (const L of this.legs) y += L.at.y / 4; d.pos.y = lerp(d.pos.y, y - SINK * rig.size, 1 - Math.exp(-dt * 5)); if (!go && this.v < .03 * k_ && away < .12) this.on = false; d.place();
    }
    this.bend = lerp(this.bend || 0, this.on ? this.v / SPEED : 0, 1 - Math.exp(-dt * 1.6)); this.w = clamp(this.w + (this.on ? dt * 1.6 : -dt * .8), 0, 1); return ss(0, 1, this.w);
  }
  // body, legs, toes and tail for this moment. w: how much of it shows
  pose(w) {
    const rig = this.rig, d = rig.dr, L4 = this.legs, k_ = this.k, pk = this.pk, a = this.ph * TAU, go = this.v / (STRIDE * k_ / (PACE * Math.sqrt(k_))), S = Math.sin, C = Math.cos, bend = BEND * this.bend, yawW = d.yaw + Math.PI, inv = ry(-yawW);
    // the ground under the fore feet against the hind feet, and left against right
    const g = (p, q) => (L4[p].at.y + L4[q].at.y) / 2, pitch = clamp(-(g(1, 3) - g(0, 2)) / (3.2 * rig.size), -.2, .2), roll = clamp((g(0, 1) - g(2, 3)) / (2.1 * rig.size), -.15, .15);
    const wob = 1 + 1.1 * Math.max(0, rig.age.un.uYoung.value) + .35 * rig.age.un.uTeen.value; /* the little one waddles */ const chest = ry(.035 * wob * go * S(a + 1.2)).multiply(rx(pitch + .012 * go * S(2 * a + .6))).multiply(rz(roll + .030 * wob * go * S(a + 1.5))), belly = ry(-bend * .7 + .045 * wob * go * S(a + 2.6)), pelvis = ry(-bend * .7 + .035 * wob * go * S(a + 2.9)).multiply(rz(.045 * wob * go * S(a + .5)));
    rig.off.set(.055 * go * S(a + 1.5), -.055 - .035 * wob * go * C(2 * a + .4), 0).multiplyScalar(w * rig.size); const mixq = (n, q) => { (rig.loc[n] ||= Q()).slerp(q, w); }; mixq('chest', chest); mixq('belly', belly); mixq('pelvis', pelvis);
    for (let i = 0; i < 9; i++) mixq('tail' + i, ry(-bend * .62 + go * (.030 + .004 * i) * S(a + 2.3 - i * .62)).multiply(rx(-pitch * .12 + .014 * go * S(2 * a - i * .5) + (i > 4 ? -.018 : .010))));
    // the head is carried level and looks into the turn; each neck joint gives a little with the step
    for (let i = 0; i < 5; i++) { const u = (i + 1) / 6; rig.abs['neck' + i].slerp(ry(bend * 1.5 * u + .030 * go * S(a + 1.9 - u) * (1 - u)).multiply(rx([.05, .10, .12, .11, .08][i] + .030 * go * S(2 * a - .5 - u * 1.4) * (1 - u * .5))), w); } rig.abs.head.slerp(ry(bend * 1.9).multiply(rx(.04 + .012 * go * S(2 * a - 2.2))), w);
    // where the shoulder and hip have got to
    const x = {}, q = {}; for (const n of ['chest', 'belly', 'pelvis']) { const b = rig.B[rig.id[n]], p = b.p >= 0 && rig.B[b.p]; q[n] = (p ? q[p.n].clone() : Q()).multiply(rig.loc[n]); x[n] = p ? b.H.clone().sub(p.H).applyQuaternion(q[p.n]).add(x[p.n]) : b.H.clone().add(rig.off); }
    for (const L of L4) {
      const u = L.u, sw = L.k >= 0, s = sw ? L.k : 0, st = clamp(u / DUTY, 0, 1), amt = clamp(go * 1.3, 0, 1), hip = L.hind ? 'pelvis' : 'chest', R = V3(L.root.x * L.s, L.root.y, L.root.z).sub(rig.B[rig.id[hip]].H).applyQuaternion(q[hip]).add(x[hip]); L.top = R;
      // heel up at the end of a step, foot folded back as it leaves, opened to meet the ground
      const roll_ = amt * (sw ? (L.hind ? lerp(.55, 1.0, ss(0, .32, s)) : lerp(.62, 1.30, ss(0, .34, s))) * (1 - ss(.36, .88, s)) - .16 * bump(.6, .92, 1.001, s) : (L.hind ? .55 : .62) * ss(.66, 1, st));
      if (!sw) L.lift = 0; const flat = inv.clone().multiply(this.lie(L));
      const hang = amt * (sw ? .75 * bump(0, .30, .85, s) - .12 * bump(.6, .92, 1.001, s) : 0), grip = amt * (sw ? .42 * bump(.05, .38, .85, s) : .05 * ss(.55, 1, st)), flatT = L.hind ? 0 : sw ? roll_ * (1 - ss(0, .30, s)) : roll_;
      // toes that point down need room: the foot peels off upwards, so their ends leave the ground last and never go into it
      const point = clamp((L.hind ? hang : roll_ - flatT) + grip * .7, 0, 1.5); const ball = L.at.clone(); ball.y += L.ball.y - SINK * rig.size + L.lift + pk * .56 * Math.sin(point) * (sw ? 1 : 0) + (L.hind ? 0 : pk * .10 * Math.sin(clamp(flatT, 0, 1.5))); this.limb(L, { ball: rig.toRoot(ball), flat, roll: roll_, flatT, hang, w, grip, spread: amt * (sw ? .8 * ss(.6, .95, s) : .8 - .45 * ss(.1, .4, st)), curl: amt * (sw ? .40 * bump(.02, .35, .85, s) : 0) });
    }
  }
  // how a foot lies on the ground, in the world
  lie(L) { const g = this.ground, e = .3 * this.k, n = V3(g(L.at.x - e, L.at.z) - g(L.at.x + e, L.at.z), 2 * e, g(L.at.x, L.at.z - e) - g(L.at.x, L.at.z + e)).normalize(); return Q().setFromUnitVectors(Y, n).multiply(ry(L.yaw + Math.PI)); }
  // one leg, from where its foot is. ball: the foot, flat: how the ground lies there, both as the resting body sees them; roll: heel up; flatT: how far the fore toes bend back to stay flat; w: how much of it shows
  limb(L, { ball, flat, roll, flatT, hang, spread, grip, curl, w }) {
    const rig = this.rig, foot = flat.clone().multiply(rx(roll)), R = L.top || V3(L.root.x * L.s, L.root.y, L.root.z), ank = V3(L.up.x * L.s, L.up.y, L.up.z).applyQuaternion(foot).add(ball), M = v => V3(v.x * L.s, v.y, v.z), mq = k => L.s > 0 ? k : Q().set(k.x, -k.y, -k.z, k.w), A = M(R), T = M(ank), D = T.clone().sub(A), len = clamp(D.length(), .5 * this.k, L.l1 + L.l2 - .004 * this.k); D.normalize(); T.copy(A).addScaledVector(D, len);
    const c = (L.l1 * L.l1 + len * len - L.l2 * L.l2) / (2 * L.l1 * len), po = L.pole.clone().addScaledVector(D, -L.pole.dot(D)).normalize(), K = A.clone().addScaledVector(D, L.l1 * c).addScaledVector(po, L.l1 * Math.sqrt(Math.max(0, 1 - c * c)));
    const put = (n, k) => { const o = rig.abs[n + (L.s > 0 ? '.L' : '.R')]; o.slerp(mq(k), w); }; put(L.n[0], rig.aim(L.n[0], K.clone().sub(A), X)); put(L.n[1], rig.aim(L.n[1], T.clone().sub(K), X)); put(L.n[2], mq(foot)); if (L.hind) put('toes', mq(flat.clone().multiply(rx(hang))));
    // toes: flat on the ground until they leave it, loosely closed in the air, spread to land
    rig.footToes[(L.hind ? 'h' : 'f') + (L.s > 0 ? '.L' : '.R')] = { w, flat: flatT, spread, grip, curl };
  }
}
