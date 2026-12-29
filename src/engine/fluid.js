// Real 3D Navier-Stokes smoke: 64^3 grid stored as an 8x8 slice atlas, follows the player, collides with the ground.
import * as THREE from 'three';
import { U, NOISE, HM, passMat, pass, RT } from './core.js';
export const CELL = .11, N = 64;
export const FSAMP = /*glsl*/`
vec4 at(sampler2D t,vec3 c){ c=clamp(c,vec3(.5),vec3(63.5)); float z=c.z-.5,z0=floor(z),f=z-z0; vec2 a=(c.xy+vec2(mod(z0,8.),floor(z0/8.))*64.)/512.; float z1=min(z0+1.,63.); vec2 b=(c.xy+vec2(mod(z1,8.),floor(z1/8.))*64.)/512.; return mix(textureLod(t,a,0.),textureLod(t,b,0.),f); }
`;
const HEAD = NOISE + HM + FSAMP + /*glsl*/`
uniform sampler2D tV,tD,tP,tDiv; uniform vec3 uOrg,uShift; uniform float uDt; uniform vec2 uWind; uniform vec4 sP[12],sV[12],sC[12]; uniform int sN;
vec3 cell(){ vec2 g=floor(gl_FragCoord.xy); vec2 s=floor(g/64.); return vec3(g-s*64.,s.y*8.+s.x)+.5; }
vec4 ft(sampler2D t,vec3 c){ ivec3 i=clamp(ivec3(c),ivec3(0),ivec3(63)); return texelFetch(t,ivec2(i.x+(i.z%8)*64,i.y+(i.z/8)*64),0); }
vec3 wpos(vec3 c){ return uOrg+c*${CELL}; }
bool solid(vec3 c){ vec3 w=wpos(c); return w.y<hmap(w.xz).x; }
`;
export class Fluid {
  constructor(r) {
    this.r = r; const o = {}; this.v = [RT(512, 512, o), RT(512, 512, o)]; this.d = [RT(512, 512, o), RT(512, 512, o)]; this.p = [RT(512, 512, o), RT(512, 512, o)]; this.div = RT(512, 512, o);
    this.u = { tV: { value: null }, tD: { value: null }, tP: { value: null }, tDiv: { value: null }, uOrg: { value: new THREE.Vector3() }, uShift: { value: new THREE.Vector3() }, uDt: { value: .016 }, sN: { value: 0 } }; for (const k of ['sP', 'sV', 'sC']) this.u[k] = { value: Array.from({ length: 12 }, () => new THREE.Vector4()) };
    const m = s => passMat(HEAD + s, this.u), W = `vec3(uWind.x,0.,uWind.y)*(.35+.5*vn(vec2(uTime*.5,3.)))`;
    this.mV = m(`void main(){ vec3 c=cell(); if(solid(c)){ oC=vec4(0); return; } vec3 s=c+uShift; vec3 v=ft(tV,s).xyz; vec3 b=s-v*uDt/${CELL}; vec4 q=at(tV,b); v=q.xyz; vec4 d=at(tD,s);
      // vorticity confinement
      #define CU(o) length(vec3(at(tV,s+o+vec3(0,1,0)).z-at(tV,s+o-vec3(0,1,0)).z,at(tV,s+o+vec3(0,0,1)).x-at(tV,s+o-vec3(0,0,1)).x,at(tV,s+o+vec3(1,0,0)).y-at(tV,s+o-vec3(1,0,0)).y))
      if(d.x+d.y>.004){ vec3 g=vec3(CU(vec3(1,0,0))-CU(vec3(-1,0,0)),CU(vec3(0,1,0))-CU(vec3(0,-1,0)),CU(vec3(0,0,1))-CU(vec3(0,0,-1))); vec3 dx=at(tV,s+vec3(1,0,0)).xyz-at(tV,s-vec3(1,0,0)).xyz,dy=at(tV,s+vec3(0,1,0)).xyz-at(tV,s-vec3(0,1,0)).xyz,dz=at(tV,s+vec3(0,0,1)).xyz-at(tV,s-vec3(0,0,1)).xyz; vec3 w=vec3(dy.z-dz.y,dz.x-dx.z,dx.y-dy.x); v+=uDt*5.*cross(normalize(g+1e-5),w);
        vec3 wp=wpos(c); float t=uTime*.7; v+=uDt*2.6*(vec3(vn3(wp*1.7+t),vn3(wp*1.7+t+20.),vn3(wp*1.7+t+40.))-.5); }
      v.y+=uDt*(d.z*5.-d.y*1.1); vec3 wd=${W}; v=mix(v,wd,1.-exp(-uDt*.7));
      vec3 w=wpos(c); for(int i=0;i<sN;i++){ vec3 r=w-sP[i].xyz; float k=exp(-dot(r,r)/(sP[i].w*sP[i].w)); v=mix(v,sV[i].xyz+normalize(r+1e-4)*sV[i].w,min(1.,k)); }
      vec3 e=min(c,64.-c); if(min(e.x,min(e.y,e.z))<1.5) v=wd; oC=vec4(clamp(v,-30.,30.),0.); }`);
    this.mDiv = m(`void main(){ vec3 c=cell(); oC=vec4(.5*(ft(tV,c+vec3(1,0,0)).x-ft(tV,c-vec3(1,0,0)).x+ft(tV,c+vec3(0,1,0)).y-ft(tV,c-vec3(0,1,0)).y+ft(tV,c+vec3(0,0,1)).z-ft(tV,c-vec3(0,0,1)).z)); }`);
    this.mP = m(`void main(){ vec3 c=cell(); oC=vec4((ft(tP,c+vec3(1,0,0)).x+ft(tP,c-vec3(1,0,0)).x+ft(tP,c+vec3(0,1,0)).x+ft(tP,c-vec3(0,1,0)).x+ft(tP,c+vec3(0,0,1)).x+ft(tP,c-vec3(0,0,1)).x-ft(tDiv,c).x)/6.); }`);
    this.mPr = m(`void main(){ vec3 c=cell(); vec3 v=ft(tV,c).xyz; v-=.5*vec3(ft(tP,c+vec3(1,0,0)).x-ft(tP,c-vec3(1,0,0)).x,ft(tP,c+vec3(0,1,0)).x-ft(tP,c-vec3(0,1,0)).x,ft(tP,c+vec3(0,0,1)).x-ft(tP,c-vec3(0,0,1)).x); if(solid(c)) v=vec3(0); else if(solid(c-vec3(0,1,0))) v.y=max(v.y,0.); oC=vec4(v,0); }`);
    // density: x smoke, y dust, z heat
    this.mD = m(`void main(){ vec3 c=cell(); vec3 v=ft(tV,c).xyz; vec4 d=at(tD,c+uShift-v*uDt/${CELL}); d*=exp(-uDt*vec4(.75,.55,2.2,0.)); d=max(vec4(0),d-uDt*vec4(.006,.006,.02,0)); vec3 w=wpos(c); for(int i=0;i<sN;i++){ vec3 r=w-sP[i].xyz; d+=vec4(sC[i].xyz,0)*exp(-dot(r,r)/(sP[i].w*sP[i].w)); } vec3 s=c+uShift; vec3 e=min(min(s,64.-s),min(c,64.-c)); d*=smoothstep(0.,4.,min(e.x,min(e.y,e.z))); if(solid(c)) d*=.8; oC=min(d,vec4(8.)); }`);
    for (const t of [...this.v, ...this.d, ...this.p, this.div]) { r.setRenderTarget(t); r.setClearColor(0, 0); r.clear(); }
    this.q = []; this.idle = 9; this.org = null;
  }
  // amounts are per-event; p,r metres, v m/s, push = radial velocity
  emit(p, r, v, push, smoke, dust, heat) { this.q.push([p.x, p.y, p.z, r, v.x, v.y, v.z, push, smoke, dust, heat]); if (this.q.length > 60) this.q.shift(); this.idle = 0; }
  update(dt, cam, fwd) {
    const u = this.u, h = N * CELL / 2, c = [cam.x + fwd.x * 2.1 - h, cam.y - h * .72, cam.z + fwd.z * 2.1 - h].map(x => Math.floor(x / CELL / 4) * 4); if (!this.org) this.org = c; u.uShift.value.set(c[0] - this.org[0], c[1] - this.org[1], c[2] - this.org[2]); this.org = c; u.uOrg.value.set(c[0] * CELL, c[1] * CELL, c[2] * CELL);
    this.idle += dt; this.active = this.idle < 9; if (!this.active) { this.q.length = 0; return; } u.uDt.value = Math.min(dt, .033); const n = Math.min(12, this.q.length); u.sN.value = n; for (let i = 0; i < n; i++) { const s = this.q.shift(); u.sP.value[i].set(s[0], s[1], s[2], s[3]); u.sV.value[i].set(s[4], s[5], s[6], s[7]); u.sC.value[i].set(s[8], s[9], s[10], 0); }
    const R = this.r, sw = k => this[k].reverse(); u.tV.value = this.v[0].texture; u.tD.value = this.d[0].texture; pass(R, this.mV, this.v[1]); sw('v'); u.tV.value = this.v[0].texture; pass(R, this.mDiv, this.div); u.tDiv.value = this.div.texture;
    for (let i = 0; i < 12; i++) { u.tP.value = this.p[0].texture; pass(R, this.mP, this.p[1]); sw('p'); } u.tP.value = this.p[0].texture; pass(R, this.mPr, this.v[1]); sw('v'); u.tV.value = this.v[0].texture; pass(R, this.mD, this.d[1]); sw('d');
  }
}
