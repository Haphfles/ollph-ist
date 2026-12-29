// Puts a dragon exported from the Dragon Creator (Export for game) into Dragonfire. The game keeps flying him exactly as before, with its own poses: this only gives those poses his body, skin, horns and extra parts.
//   const made = await readDragon('./assets/dragons/name.game.json');   // the file, or anything else the creator saves
//   const him = wearDragon(made, fly, dr, bones);                       // fly: the Flyer, dr: its Dragon, bones: what loadBones() gave
// Call it straight after the Flyer is made, before the game compiles its shaders. him.wear(made) changes him for another later on; him.size is his size against the original.
import * as THREE from 'three';
import { V3, clamp, sstep } from '../engine/core.js'; import { DragonRig } from './dragon-rig.js'; import { COATS, GROWN, STAGE, LIFT } from './dragon-age.js'; import { clean } from './dragon-genes.js';
const FORMAT = 1, CORE = V3(0, 2.45, -.4), SEAT = V3(0, 3.62, .02), rx = a => new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), a); // CORE is the point the game turns him about, SEAT where the rider sits, both on the original
// every setting is written out, not only the changed ones, so that he stays the same even if a neutral value in the creator is changed one day
export const packDragon = ({ name, age, genes }) => { const g = clean(genes, Object.keys(COATS)); for (const k in g) if (typeof g[k] === 'number') g[k] = +g[k].toFixed(3); return { kind: 'dragon', use: 'game', version: FORMAT, name: name || 'Unnamed', stage: STAGE(age), age, genes: g }; };
export function checkDragon(o) { if (!o || o.kind !== 'dragon' || !o.genes || typeof o.genes !== 'object') throw Error('Not a dragon file'); if (o.version > FORMAT) throw Error('This dragon was made by a newer creator'); return { name: String(o.name || ''), age: Number.isFinite(o.age) ? clamp(o.age, 0, 1) : GROWN, genes: clean(o.genes, Object.keys(COATS)) }; }
export async function readDragon(url) { const r = await fetch(url); if (!r.ok) throw Error('No dragon at ' + url); return checkDragon(await r.json()); }
// the creator's body, posed by the game's bones
class Body extends DragonRig {
  stand() { return this.M; }
  constructor(fly, dr, bones) { super(dr, bones.m, bones.A); this.fly = fly; this.own = fly.rig; this.mid = V3(); this.from = this.own.B.map(b => b.n.replace(/([LR])$/, '.$1')); this.t0 = fly.t; this.move = 'still'; }
  wear(o) { const g = checkDragon({ kind: 'dragon', ...o }); this.setGenes(g.genes); this.setAge(g.age); const b = this.B[this.id.belly]; this.mid.copy(CORE).sub(b.r).applyMatrix3(b.S).add(b.H); this.name = g.name; }
  // M and Q are where the game has put the original; he goes there by the middle of his own body, and near the ground by his own feet
  follow(M, Q) {
    const f = this.fly, h = f.alt, k = f.k, dt = clamp(f.t - this.t0, 0, .1); this.t0 = f.t; this.t += dt; const P = CORE.clone().applyMatrix4(M); P.y += (this.mid.y - CORE.y) * (1 - sstep(4, 16, h)); this.M.compose(P, Q, V3(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(-this.mid.x, -this.mid.y, -this.mid.z));
    const yaw = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), this.dr.yaw + Math.PI); this.att.copy(yaw).invert().multiply(Q); this.abs = {}; this.from.forEach((n, i) => { this.abs[n] = this.own.set[i].clone(); });
    if (this.age.tailUp) { let a = 0; for (let i = 0; i < 9; i++) { a += (this.age.tailUp + .06) * LIFT[i] * (1 - .8 * k); this.abs['tail' + i].multiply(rx(a)); } }
    this.loc = { chest: new THREE.Quaternion() }; this.k = k; this.fw = clamp((f.jaw - .15) * 1.4, 0, 1); this.br = null; this.huff = 0; this.setToes(0, .45 * k, .25 * k); this.express(dt); this.place(); this.age.un.uFoot.value.x = f.pos.y - h;
  }
  // a point of the original, on him. The rider stays the size of a man: seat and feet go by the dragon, hands and eyes by the seat
  find(n, p, o = V3()) { const q = V3(p.x, p.y, p.z); if (n === 'chest' && Math.abs(p.x) < .4 && p.y > 3.7) { this.at(n, SEAT, o); return o.add(q.sub(SEAT).applyQuaternion(this.turn(n))); } if (n === 'head') { const a = this.age, y = a.un.uBent.value; if (y) q.lerp(a.bend(q.clone()), y); q.add(a.morph(V3(p.x, p.y, p.z))).sub(p); } return this.at(n, q, o); }
  turn(n) { const i = this.id[n]; return (this.tq ||= new THREE.Quaternion()).setFromAxisAngle(V3(0, 1, 0), this.dr.yaw + Math.PI).multiply(this.att).multiply(this.q[i]); }
}
export function wearDragon(made, fly, dr, bones) {
  const b = new Body(fly, dr, bones), own = fly.rig, place = own.place.bind(own), name = n => (typeof n === 'number' ? own.B[n].n : n).replace(/([LR])$/, '.$1'); b.wear(made);
  own.place = (M, Q) => { place(M, Q); b.follow(M, Q); }; own.at = (n, p, o) => b.find(name(n), p, o); own.dir = (n, v, o = V3()) => o.copy(v).applyQuaternion(b.turn(name(n)));
  if (own.M) b.follow(fly.M, fly.q); return { wear: o => b.wear(o), get size() { return b.size; }, get name() { return b.name; }, body: b };
}
