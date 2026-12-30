// The breath as a real fluid: a 51 m box of burning gas on a 64^3 grid. Heat lifts it, it cools into black soot, and it rolls round whatever stands in the way.
import * as THREE from 'three';
import { U, NOISE, LITE, passMat, pass, RT } from '../engine/core.js'; import { FSAMP } from '../engine/fluid.js'; import { ORG } from '../world/isle.js'; import { land } from './flyer.js';
export const CELL = .8; const N = 64, MAXS = 12, fl = Math.floor, R = () => Math.random() * 2 - 1;
const HEAD = NOISE + FSAMP + /*glsl*/`
uniform sampler2D tV,tD,tP,tDiv,tSol; uniform vec3 uFOrg,uShift; uniform float uDt; uniform vec2 uWind; uniform vec4 sP[${MAXS}],sV[${MAXS}],sC[${MAXS}]; uniform int sN;
vec3 cell(){ vec2 g=floor(gl_FragCoord.xy),s=floor(g/64.); return vec3(g-s*64.,s.y*8.+s.x)+.5; }
vec4 ft(sampler2D t,vec3 c){ ivec3 i=clamp(ivec3(c),ivec3(0),ivec3(63)); return texelFetch(t,ivec2(i.x+(i.z%8)*64,i.y+(i.z/8)*64),0); }
vec3 wpos(vec3 c){ return uFOrg+c*${CELL}; }
bool solid(vec3 c){ return uFOrg.y+c.y*${CELL}<texelFetch(tSol,clamp(ivec2(c.xz),ivec2(0),ivec2(63)),0).r; }
`;
export class Blaze {
  constructor(r) {
    this.r = r; this.cell = CELL; this.active = false; this.idle = 99; this.org = null; this.want = null; this.q = []; this.acc = 0; this.H = new Map(); this.sh = [0, 0, 0]; const n = LITE ? 4 : 512 /* never fed on a phone */, mk = () => RT(n, n, {}); this.v = [mk(), mk()]; this.d = [mk(), mk()]; this.p = [mk(), mk()]; this.div = mk(); const g = v => ({ value: v });
    this.sol = new THREE.DataTexture(new Float32Array(N * N), N, N, THREE.RedFormat, THREE.FloatType); this.sol.needsUpdate = true; const u = this.u = { tV: g(null), tD: g(null), tP: g(null), tDiv: g(null), tSol: g(this.sol), uFOrg: g(new THREE.Vector3()), uShift: g(new THREE.Vector3()), uDt: g(.03), sN: g(0) }; u.uOrg = u.uFOrg; for (const k of ['sP', 'sV', 'sC']) u[k] = g(Array.from({ length: MAXS }, () => new THREE.Vector4())); const { uOrg, ...own } = u, m = s => passMat(HEAD + s, own);
    this.mV = m(`float cu(vec3 c){ return length(vec3(ft(tV,c+vec3(0,1,0)).z-ft(tV,c-vec3(0,1,0)).z-ft(tV,c+vec3(0,0,1)).y+ft(tV,c-vec3(0,0,1)).y,ft(tV,c+vec3(0,0,1)).x-ft(tV,c-vec3(0,0,1)).x-ft(tV,c+vec3(1,0,0)).z+ft(tV,c-vec3(1,0,0)).z,ft(tV,c+vec3(1,0,0)).y-ft(tV,c-vec3(1,0,0)).y-ft(tV,c+vec3(0,1,0)).x+ft(tV,c-vec3(0,1,0)).x)); }
      void main(){ vec3 c=cell(); if(solid(c)){ oC=vec4(0); return; } vec3 s=c+uShift,v=ft(tV,s).xyz; v=at(tV,s-v*uDt/${CELL}).xyz; vec4 d=at(tD,s); vec3 wd=vec3(uWind.x,0.,uWind.y)*.8;
      if(d.x+d.z>.01){ vec3 dx=ft(tV,s+vec3(1,0,0)).xyz-ft(tV,s-vec3(1,0,0)).xyz,dy=ft(tV,s+vec3(0,1,0)).xyz-ft(tV,s-vec3(0,1,0)).xyz,dz=ft(tV,s+vec3(0,0,1)).xyz-ft(tV,s-vec3(0,0,1)).xyz,w=vec3(dy.z-dz.y,dz.x-dx.z,dx.y-dy.x),g=vec3(cu(s+vec3(1,0,0))-cu(s-vec3(1,0,0)),cu(s+vec3(0,1,0))-cu(s-vec3(0,1,0)),cu(s+vec3(0,0,1))-cu(s-vec3(0,0,1))); v+=uDt*2.4*cross(normalize(g+1e-5),w); vec3 q=c*.17+uShift*0.; float t=uTime*.9; v+=uDt*(14.*min(1.,d.z)+4.)*(vec3(vn3(q*2.+t),vn3(q*2.+t+20.),vn3(q*2.+t+40.))-.5); }
      v.y+=uDt*(min(d.z,2.)*15.+min(d.x,2.)*1.3); v=mix(v,wd,1.-exp(-uDt*.55)); for(int i=0;i<sN;i++){ vec3 r=wpos(c)-sP[i].xyz; float k=exp(-dot(r,r)/(sP[i].w*sP[i].w)); v=mix(v,sV[i].xyz,min(1.,k*sV[i].w)); }
      vec3 e=min(c,64.-c); if(min(e.x,min(e.y,e.z))<1.5) v=wd; oC=vec4(clamp(v,-60.,60.),0.); }`);
    this.mDiv = m(`void main(){ vec3 c=cell(); oC=vec4(.5*(ft(tV,c+vec3(1,0,0)).x-ft(tV,c-vec3(1,0,0)).x+ft(tV,c+vec3(0,1,0)).y-ft(tV,c-vec3(0,1,0)).y+ft(tV,c+vec3(0,0,1)).z-ft(tV,c-vec3(0,0,1)).z)-uDt*1.0*min(1.5,ft(tD,c+uShift).z)); }`);
    this.mP = m(`void main(){ vec3 c=cell(); oC=vec4((ft(tP,c+vec3(1,0,0)).x+ft(tP,c-vec3(1,0,0)).x+ft(tP,c+vec3(0,1,0)).x+ft(tP,c-vec3(0,1,0)).x+ft(tP,c+vec3(0,0,1)).x+ft(tP,c-vec3(0,0,1)).x-ft(tDiv,c).x)/6.); }`);
    this.mPr = m(`void main(){ vec3 c=cell(),v=ft(tV,c).xyz; v-=.5*vec3(ft(tP,c+vec3(1,0,0)).x-ft(tP,c-vec3(1,0,0)).x,ft(tP,c+vec3(0,1,0)).x-ft(tP,c-vec3(0,1,0)).x,ft(tP,c+vec3(0,0,1)).x-ft(tP,c-vec3(0,0,1)).x); if(solid(c)) v=vec3(0); else { if(solid(c-vec3(0,1,0))) v.y=max(v.y,0.); if(solid(c+vec3(1,0,0))) v.x=min(v.x,0.); if(solid(c-vec3(1,0,0))) v.x=max(v.x,0.); if(solid(c+vec3(0,0,1))) v.z=min(v.z,0.); if(solid(c-vec3(0,0,1))) v.z=max(v.z,0.); } oC=vec4(v,0); }`);
    // x soot, z heat. What cools turns to soot
    this.mD = m(`void main(){ vec3 c=cell(),v=ft(tV,c).xyz,s=c+uShift; vec4 d=at(tD,s-v*uDt/${CELL}); float h=d.z,h1=max(0.,h*exp(-uDt*2.1)-uDt*.12); d.x=d.x*exp(-uDt*.36)+(h-h1)*.80; d.x=max(0.,d.x-uDt*.012); d.z=h1; vec3 w=wpos(c); for(int i=0;i<sN;i++){ vec3 r=w-sP[i].xyz; float k=exp(-dot(r,r)/(sP[i].w*sP[i].w)); d.z=max(d.z,sC[i].z*k); d.x+=max(0.,1.3-d.x)*min(1.,sC[i].x*k); } vec3 e=min(min(s,64.-s),min(c,64.-c)); d*=smoothstep(0.,4.,min(e.x,min(e.y,e.z))); if(solid(c)) d*=.7; oC=min(d,vec4(4.)); }`);
    this.wipe();
  }
  wipe() { const r = this.r; r.setClearColor(0, 0); for (const t of [...this.v, ...this.d, ...this.p, this.div]) { r.setRenderTarget(t); r.clear(); } r.setRenderTarget(null); }
  emit() { }
  shift(dx, dz) { for (const o of [this.org, this.want]) if (o) { o[0] -= dx / CELL; o[2] -= dz / CELL; } if (this.org) this.u.uFOrg.value.set(this.org[0] * CELL, this.org[1] * CELL, this.org[2] * CELL); for (const s of this.q) { s[0] -= dx; s[2] -= dz; } }
  leave() { this.org = this.want = null; this.idle = 99; this.active = false; this.q.length = 0; this.H.clear(); }
  // how high things stand, remembered per 1.6 m
  heights() { const [x0, , z0] = this.org, A = this.sol.image.data, H = this.H; if (H.size > 9000) H.clear(); for (let j = 0; j < N; j += 2) for (let i = 0; i < N; i += 2) { const x = (x0 + i + 1) * CELL, z = (z0 + j + 1) * CELL, k = fl((x + ORG.x) / 1.6) * 1048576 + fl((z + ORG.z) / 1.6); let h = H.get(k); if (h === undefined) H.set(k, h = land(x, z)); A[j * N + i] = A[j * N + i + 1] = A[(j + 1) * N + i] = A[(j + 1) * N + i + 1] = h; } this.sol.needsUpdate = true; }
  // follow the breath while he breathes, then stay with the smoke
  feed(dt, fire, on, m, d) {
    if (on) { const c = [m.x + d.x * 25, m.y + d.y * 24 + 5, m.z + d.z * 25], g = Math.min(land(c[0], c[2]), m.y); c[1] = Math.max(c[1], g + 22); this.want = c.map(v => fl((v / CELL - N / 2) / 4) * 4); this.idle = 0; } else this.idle += dt; if (!this.want) return; const o = this.want, a = o[0] * CELL + 3, b = o[2] * CELL + 3, w = N * CELL - 6, inside = (x, z) => x > a && z > b && x < a + w && z < b + w; const P = fire.P; if (P.length && this.idle < 2.5) for (let i = 0; i < 9; i++) { const o = P[fl(Math.random() * P.length)]; if (o.t < .22) continue; const u = o.t / o.life; this.q.push([o.p.x, o.p.y, o.p.z, Math.max(.45 + .9 * fire.k, o.r * .72), o.v.x, o.v.y, o.v.z, .55, .05 * fire.k + .28 * fire.k * u * u, 0, .85 * fire.k * (1 - .55 * u)]); }
    const T = fire.torch; if (T.length) for (let i = 0; i < 2; i++) { const o = T[fl(Math.random() * T.length)]; if (!o.k || !inside(o.x, o.z)) continue; this.idle = Math.min(this.idle, 3); const k = (o.w || 1) * .8; this.q.push([o.x + R() * k, o.y + Math.min(o.h, 22) * .95 + 1, o.z + R() * k, 1.8, R(), 5, R(), .3, .22 * o.k, 0, .30 * o.k]); }
    if (fire.on.length && Math.random() < .7) { const o = fire.on[fl(Math.random() * fire.on.length)]; if (o.k && inside(o.x, o.z)) { this.idle = Math.min(this.idle, 5); this.q.push([o.x, o.y + 1.3, o.z, 1.6, R(), 3, R(), .2, .14 * o.k, 0, .16 * o.k]); } }
    if (this.q.length > MAXS * 2) this.q.splice(0, this.q.length - MAXS * 2);
  }
  update(dt) {
    const was = this.active; this.active = !!this.want && this.idle < 11; if (!this.active) { if (was) { this.wipe(); this.org = this.want = null; } this.q.length = 0; return; } this.acc += dt; if (this.acc < .024) return; const u = this.u, c = this.want, h = Math.min(this.acc, .05); this.acc = 0;
    if (!this.org || Math.abs(c[0] - this.org[0]) + Math.abs(c[1] - this.org[1]) + Math.abs(c[2] - this.org[2]) > 90) { this.wipe(); this.org = [...c]; this.heights(); u.uShift.value.set(0, 0, 0); } else { u.uShift.value.set(c[0] - this.org[0], c[1] - this.org[1], c[2] - this.org[2]); const mv = c.some((v, i) => v !== this.org[i]); this.org = [...c]; if (mv) this.heights(); } u.uFOrg.value.set(c[0] * CELL, c[1] * CELL, c[2] * CELL);
    u.uDt.value = h; const n = Math.min(MAXS, this.q.length); u.sN.value = n; for (let i = 0; i < n; i++) { const s = this.q.pop(); u.sP.value[i].set(s[0], s[1], s[2], s[3]); u.sV.value[i].set(s[4], s[5], s[6], s[7]); u.sC.value[i].set(s[8], s[9], s[10], 0); } this.q.length = 0;
    const r = this.r, sw = k => this[k].reverse(); u.tV.value = this.v[0].texture; u.tD.value = this.d[0].texture; pass(r, this.mV, this.v[1]); sw('v'); u.tV.value = this.v[0].texture; pass(r, this.mDiv, this.div); u.tDiv.value = this.div.texture; for (let i = 0; i < 8; i++) { u.tP.value = this.p[0].texture; pass(r, this.mP, this.p[1]); sw('p'); } u.tP.value = this.p[0].texture; pass(r, this.mPr, this.v[1]); sw('v'); u.tV.value = this.v[0].texture; pass(r, this.mD, this.d[1]); sw('d');
  }
}
