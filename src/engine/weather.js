// Clock, sun and moon, weather state, and everything that falls from the sky.
import * as THREE from 'three';
import { U, NOISE, LIGHT, HM, V3, clamp, lerp, sstep, rng, scene } from './core.js'; import { PRE } from './fx.js';
export const WEATHER = {
  clear: { label: 'Clear', cv: -.13, sun: 1, haze: .8, mist: .6, wet: .42, rain: 0, snow: 0, cover: 0, wind: 1 },
  cloud: { label: 'Broken cloud', cv: .0, sun: 1, haze: 1.1, mist: .8, wet: .48, rain: 0, snow: 0, cover: 0, wind: 1.1 },
  fog: { label: 'Fog', cv: .12, sun: .34, haze: 9, mist: 3.5, wet: .6, rain: 0, snow: 0, cover: 0, wind: .35 },
  rain: { label: 'Rain', cv: .34, sun: .07, haze: 2.6, mist: 1.6, wet: 1, rain: 1, snow: 0, cover: 0, wind: 1.9 },
  snow: { label: 'Snow', cv: .30, sun: .035, haze: 3.0, mist: 1.2, wet: .55, rain: 0, snow: 1, cover: 1, wind: .9 },
};
const LAT = 53.3 * Math.PI / 180, DEC = 6 * Math.PI / 180, body = (h, d) => { const H = (h - 12) / 12 * Math.PI, e = -Math.cos(d) * Math.sin(H), n = Math.cos(LAT) * Math.sin(d) - Math.sin(LAT) * Math.cos(d) * Math.cos(H), u = Math.sin(LAT) * Math.sin(d) + Math.cos(LAT) * Math.cos(d) * Math.cos(H); return [e, n, u]; };
// world bearing chosen so the mid-morning sun rakes across the opening view from the left
const B0 = body(10, DEC), ROT = Math.atan2(.10, -.80) - Math.atan2(-B0[1], B0[0]), dir = (h, d) => { const [e, n, u] = body(h, d), a = Math.atan2(-n, e) + ROT, r = Math.hypot(e, n); return V3(Math.cos(a) * r, u, Math.sin(a) * r); };
const E0 = V3(30, 30.5, 31.5), trans = y => { const el = Math.asin(y) * 57.3, m = 1 / (Math.max(0, y) + .15 * Math.pow(Math.max(.1, el + 3.885), -1.253)); return V3(.0464 + .07, .108 + .075 + .02, .265 + .08).multiplyScalar(-m * .92).toArray().map(Math.exp); };
export class Env {
  constructor(hour = 9.4, kind = 'cloud') { this.hour = this.goal = hour; this.rate = 1 / 100; this.set(kind, true); this.off = V3(); this.auto = false; this.shift = 150; this.day = 0; }
  set(kind, now) { this.kind = kind; this.want = WEATHER[kind]; if (now) this.s = { ...this.want }; }
  at(h) { h = ((h % 24) + 24) % 24; const sun = dir(h, DEC), moon = dir(h + 11.2, .16), nk = sstep(-.03, -.12, sun.y); return { sun, moon, sunE: E0.clone(), moonE: V3(.62, .80, 1.12).multiplyScalar(.30 * nk * sstep(-.02, .1, moon.y)) }; }
  jumpTo(h) { let d = (h - this.goal) % 24; if (d > 12) d -= 24; if (d < -12) d += 24; this.goal += d; }
  update(dt, cam, vel) {
    this.goal += dt * this.rate; this.hour += (this.goal - this.hour) * (1 - Math.exp(-dt * 2.6)); const w = this.want, s = this.s, k = (a, t) => s[a] += (w[a] - s[a]) * (1 - Math.exp(-dt / t)); k('cv', 1.4); k('sun', 1.2); k('haze', 2.5); k('mist', 3); k('rain', 2); k('snow', 2); k('wind', 3); k('wet', w.wet > s.wet ? 5 : 16); k('cover', w.cover > s.cover ? 7 : 9);
    if (this.auto && (this.shift -= dt) < 0) { this.shift = 130 + Math.random() * 160; const o = Object.keys(WEATHER).filter(x => x !== this.kind && (x !== 'snow' || Math.random() < .5)); this.set(o[Math.floor(Math.random() * o.length)]); this.changed = true; }
    const q = this.at(this.hour), h = ((this.hour % 24) + 24) % 24, day = sstep(-.02, .06, q.sun.y), dawn = Math.exp(-(((h - 6.9) / 1.7) ** 2)) + .6 * Math.exp(-(((h - 18.2) / 1.5) ** 2)), L = q.sun.y > -.03 ? 0 : 1; this.night = 1 - sstep(-.12, .05, q.sun.y); this.h = h;
    const D = L ? q.moon : q.sun, C = L ? V3(.80, .92, 1.12).multiplyScalar(q.moonE.z / 1.12 * 2.7) : V3(...trans(q.sun.y)).multiply(E0).multiplyScalar(day); D.y = Math.max(D.y, .03); U.uSunDir.value.copy(D.normalize()); U.uSunCol.value.copy(C).multiplyScalar(s.sun); U.uSunR.value.copy(this.at(this.hour).sun); U.uMoonR.value.copy(q.moon); U.uNight.value = this.night; U.uCv.value = s.cv;
    U.uWet.value = s.wet; U.uSnow.value = s.cover; U.uRain.value = s.rain; U.uFall.value.set(s.rain, s.snow); U.uHaze.value = s.haze * (1 + .5 * dawn); U.uMist.value = s.mist * (.7 + 2.2 * dawn + .5 * this.night); U.uWind.value.set(1.6, .7).multiplyScalar(s.wind);
    const wi = U.uWind.value; this.off.y -= dt * 8.6; this.off.x += wi.x * dt * 1.1; this.off.z += wi.y * dt * 1.1; this.sn ||= V3(); this.sn.y -= dt * 1.15; this.sn.x += wi.x * dt * .55; this.sn.z += wi.y * dt * .55; for (const o of [this.off, this.sn]) for (const a of ['x', 'y', 'z']) o[a] %= 1232;
    if (this.un) { this.un.uOR.value.copy(this.off); this.un.uOS.value.copy(this.sn); this.un.uVel.value.set(wi.x * 1.1 - vel.x, -8.6, wi.y * 1.1 - vel.z); this.rainM.visible = s.rain > .02 || s.snow > .02; this.splM.visible = s.rain > .05; this.rainM.geometry.instanceCount = Math.floor(13000 * Math.max(s.rain, s.snow)); this.splM.geometry.instanceCount = Math.floor(1500 * s.rain); }
  }
  build(post) {
    const g = v => ({ value: v }), quad = n => { const q = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4), r = rng(n); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); for (let i = 0; i < a.length; i++) a[i] = r(); q.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); return q; }; const un = this.un = { ...U, ...post.u, uOR: g(V3()), uOS: g(V3()), uVel: g(V3(0, -8, 0)) };
    const VL = NOISE + LIGHT.replace('#ifdef FRAG', '#ifdef NOPE'), DF = `uniform sampler2D tDepth; uniform mat4 uP; uniform vec2 uOPx; layout(location=0) out highp vec4 oC; float occ(float z,float s){ float d=textureLod(tDepth,gl_FragCoord.xy*uOPx,0.).r; return sat((uP[3][2]/(d*2.-1.+uP[2][2])-z)/s); }`;
    const lit = `vec3 lit(vec3 w,float k){ vec3 r=normalize(w-uCamPos); float mu=dot(r,uSunDir); return uSunCol*shTap(w)*(.03+.22*pow(sat(mu),6.))*k+irr(vec3(0,1,0))*.34+torch(w)*.12+uFlashCol*.05/(dot(uFlashPos-w,uFlashPos-w)+.3); }`;
    const m = new THREE.ShaderMaterial({ ...PRE, uniforms: un, vertexShader: VL + lit + `uniform vec3 uOR,uOS,uVel; uniform vec2 uFall,uOPx; uniform mat4 uP; in vec4 aR; out vec2 q; out vec4 vC; out float vZ; flat out float vS; void main(){ q=position.xy; float snow=step(uFall.x,uFall.y); vS=snow; float B=snow>.5?11.:14.; vec3 p=aR.xyz*B*vec3(1.,1.,1.)+(snow>.5?uOS+.35*vec3(sin(uTime*(.7+aR.w)+aR.x*40.),.3*sin(uTime*1.3+aR.y*30.),cos(uTime*(.6+aR.z)+aR.y*50.)):uOR); vec3 c=uCamPos; p=mod(p-c+B*.5,B)-B*.5+c; vec4 v=viewMatrix*vec4(p,1.); vZ=-v.z; float px=vZ*uOPx.y/uP[1][1]*2.;
      float w,a; vec2 e; if(snow>.5){ w=.0035+.006*aR.w*aR.w; float w2=max(w,px*.75); a=min(1.,w*w/(w2*w2)*1.6)*.9; e=q*w2; } else { w=.0011; float w2=max(w,px*.5); a=w/w2*.50*(.5+.5*aR.w); vec2 ax=(mat3(viewMatrix)*uVel).xy; float l=max(length(ax),.01); ax/=l; e=ax*q.x*min(l*.0085,.12)*(.7+.6*aR.w)+vec2(-ax.y,ax.x)*q.y*w2; }
      v.xy+=e; gl_Position=projectionMatrix*v; float d=length(p-c); a*=smoothstep(.35,1.1,d)*smoothstep(B*.5,B*.38,d); if(vZ<.12||a<.004) gl_Position=vec4(2,2,2,1); vC=vec4(lit(p,snow>.5?1.5:1.)*(snow>.5?1.25:1.),a); }`,
      fragmentShader: NOISE + DF + `in vec2 q; in vec4 vC; in float vZ; flat in float vS; void main(){ float a=vC.a*(vS>.5?smoothstep(1.,.35,length(q)):(1.-q.y*q.y)*smoothstep(1.,.5,abs(q.x)))*occ(vZ,.03); if(a<.003) discard; oC=vec4(vC.rgb*a,a); }` });
    this.rainM = new THREE.Mesh(quad(13000), m); this.rainM.frustumCulled = false; post.precip.add(this.rainM);
    // splashes: each instance re-seeds itself somewhere new every time it dies
    const s = new THREE.ShaderMaterial({ ...PRE, uniforms: un, vertexShader: VL + HM + lit + `in vec4 aR; out vec2 q; out vec4 vC; out float vZ,vT; void main(){ q=position.xy; float t=uTime*3.4+aR.z*7.,k=floor(t); vT=t-k; vec2 p=mod(h22(aR.xy*917.+k*1.37)*16.-uCamPos.xz,16.)-8.+uCamPos.xz; vec4 h=hmap(p); vec3 w=vec3(p.x,h.x+.012,p.y); float s=(.006+.017*aR.w)*(.35+.9*sqrt(vT)); vec4 v=viewMatrix*vec4(w,1.); v.xy+=vec2(q.x,q.y*.6+.55)*s; vZ=-v.z; gl_Position=projectionMatrix*v; if(vZ<.2) gl_Position=vec4(2,2,2,1); vC=vec4(lit(w,1.),(1.-vT)*(1.-vT)*.26); }`,
      fragmentShader: NOISE + DF + `in vec2 q; in vec4 vC; in float vZ,vT; void main(){ float r=length(vec2(q.x,q.y*.9+.35)); float c=smoothstep(.34,.0,abs(r-.70))*smoothstep(-.4,.3,q.y)*(.35+.65*vn(vec2(q.x*4.+vZ*31.,vZ*7.)))+.6*smoothstep(.16,.02,length(vec2(q.x,q.y-vT*1.1+.4))); float a=vC.a*sat(c)*occ(vZ,.05); if(a<.004) discard; oC=vec4(vC.rgb*1.3*a,a); }` });
    this.splM = new THREE.Mesh(quad(1500), s); this.splM.frustumCulled = false; post.precip.add(this.splM);
  }
}
