// The Giant's Causeway: some forty thousand basalt columns stepping down into the sea, and the walls of taller columns in the cliffs behind.
// Every column is an uneven six-sided prism. Its corners are worked out on the graphics card from where its neighbours stand, so all of them fit
// together with no picture or model behind them; this file only decides where columns stand and how high. The bays themselves are cut in isle.js.
import * as THREE from 'three';
import { U, LITE, NOISE, LIGHT, scene, add, clamp, lerp, sstep } from '../engine/core.js'; import { ORG, RIV, isle, bay, BAYS, ORGAN, vn } from './isle.js';
const fl = Math.floor, C = [94300, -205660], A = .56, S3 = Math.sqrt(3) / 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// each arm of the causeway: points along its back as x, z, half width, height
const ARMS = [
  [[94366, -205602, 30, 4.6], [94358, -205640, 36, 6.6], [94352, -205682, 28, 8.8], [94347, -205722, 28, 7.0], [94336, -205762, 18, 4.6], [94323, -205800, 10, 2.4], [94315, -205836, 7, -.9]],
  [[94402, -205618, 20, 2.6], [94392, -205650, 24, 3.4], [94373, -205700, 13, 3.0]],
  [[94241, -205470, 17, 4.2], [94233, -205495, 13, 3.2], [94227, -205522, 9, 1.0], [94223, -205538, 6, -1]],
  [[94205, -205466, 12, 3.0], [94207, -205488, 9, 1.8], [94211, -205505, 6, -.8]],
  [[94292, -205508, 10, 2.4], [94302, -205560, 9, 3.4], [94299, -205606, 12, 3.2], [94316, -205650, 14, 3.8]],
], BOX = [94185, -205848, 94432, -205448];
// the same dice in both languages
const dice = (i, j) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) >>> 0; h = Math.imul(h ^ h >>> 13, 1274126177) >>> 0; return (h ^ h >>> 16) >>> 0; };
const DICE = `uint dice(ivec2 q){ uint h=uint(q.x)*374761393u+uint(q.y)*668265263u; h=(h^(h>>13))*1274126177u; return h^(h>>16); }
vec2 site(ivec2 q,int k){ uint h=dice(q*k); return ${A.toFixed(3)}*float(k)*(vec2(float(q.x)+.5*float(q.y),float(q.y)*${S3.toFixed(7)})+(vec2(float(h&1023u),float((h>>10)&1023u))/1023.-.5)*.40); }
vec2 mid3(vec2 a,vec2 b,vec2 c){ b-=a; c-=a; float d=2.*(b.x*c.y-b.y*c.x),B=dot(b,b),D=dot(c,c); return a+vec2(c.y*B-b.y*D,b.x*D-c.x*B)/d; }`;
const siteX = (i, j, h) => A * (i + .5 * j + ((h & 1023) / 1023 - .5) * .4), siteZ = (j, h) => A * (j * S3 + ((h >> 10 & 1023) / 1023 - .5) * .4);
// how high the pavement stands here before it breaks into columns, or null off it
function crest(x, z) {
  let best = null; const wob = 9 * (vn(x / 23 + 3.1, z / 23 + 7.7) - .5) + 4 * (vn(x / 7 + 1.3, z / 7 + 4.1) - .5); for (const P of ARMS) for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), w = lerp(a[2], b[2], t) + wob; if (d > w) continue; const u = d / w, h = lerp(a[3], b[3], t), y = (h + 1.6) * (1 - Math.pow(u, 2.2)) - 1.6 + .5 * (1 - u); if (best === null || y > best) best = y; }
  return best;
}
const VERT = `${DICE}
#ifdef CLIFF
in vec4 iA,iB;
#else
in vec4 iA; uniform int uK;
#endif
out vec3 vW,vL,vN; out vec2 vE; flat out vec4 vK; flat out vec2 vS;
void main(){ int c=int(position.x),k=c%6; float top=position.y,rim=position.z; vec2 s,q,q2; float y;
#ifdef CLIFF
  /* standing in the cliff: one long column, a little out of true */ float sd=iB.z; s=iA.xz; for(int e=0;e<2;e++){ int g=(k+(e==0?0:c>17?5:1))%6; float a=iB.y+float(g)*1.0472+(h11(sd*37.+float(g))-.5)*.5,r=iB.x*(.90+.22*h11(sd*71.+float(g)*3.)); vec2 o=s+vec2(cos(a),sin(a))*r; if(e==0) q=o; else q2=o; } if(top>.5&&rim<.5) q=s; vec2 ln=vec2(cos(sd*40.),sin(sd*40.))*iB.w; y=top>.5?iA.y+iA.w:iA.y; q+=ln*(y-iA.y); q2+=ln*(y-iA.y); s+=ln*(y-iA.y); vK=vec4(sd,iA.y+iA.w,iA.w,0.);
#else
  /* where three neighbours meet is a corner shared by all three */ ivec2 id=ivec2(iA.xy)/uK; ivec2 N[7]=ivec2[](ivec2(1,0),ivec2(0,1),ivec2(-1,1),ivec2(-1,0),ivec2(0,-1),ivec2(1,-1),ivec2(1,0)); s=site(id,uK); vec2 a=site(id+N[k],uK),b=site(id+N[k+1],uK),d=site(id+N[c>17?(k+5)%6:(k+2)%6],uK); q=mid3(s,a,b); q2=c>17?mid3(s,d,a):mid3(s,b,d); q+=normalize(s-q)*.008; q2+=normalize(s-q2)*.008; if(top>.5&&rim<.5) q=s; y=top>.5?iA.z:min(iA.z-.3*float(uK)*float(uK-1),iA.w); vK=vec4(float(dice(id)&65535u)/65535.,iA.z,iA.z-iA.w,1.);
#endif
  if(position.x>11.5){ vec2 e=q2-q; vN=normalize(vec3(e.y,0.,-e.x)); if(dot(vN.xz,q-s)<0.) vN=-vN; } else vN=vec3(0.,1.,0.);
  vL=vec3(q.x,y,q.y); vS=s; vE=vec2(rim,position.x>17.5?1.:0.); vW=(modelMatrix*vec4(vL,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const FRAG = `layout(location=0) out highp vec4 oC; in vec3 vW,vL,vN; in vec2 vE; flat in vec4 vK; flat in vec2 vS;
void main(){ vec3 N=normalize(vN); float px=length(fwidth(vL)),sd=vK.x,h=vL.y,near=smoothstep(.10,.012,px); bool top=N.y>.5; vec2 of=vL.xz-vS; vec3 P=vL+vec3(sd*37.,sd*11.,sd*23.); Surf s; s.metal=0.; s.trans=0.; s.spec=1.; s.ao=1.; s.rough=.86;
  vec4 a=fbmd(P*3.1,px*3.1,5,.60),b=fbmd(P*21.,px*21.,4,.62); float big=fbm2(vL.xz/9.+3.),w2=fbm2(vL.xz/3.1+9.);
  /* black below the tide, ochre in the splash, grey above */
  vec3 grey=mix(vec3(.060,.058,.056),vec3(.185,.178,.166),sat(a.x*.8+sd*.35-.10)),ochre=mix(vec3(.110,.082,.046),vec3(.255,.190,.105),a.x),black=vec3(.012,.012,.013)*(.7+.9*a.x);
#ifdef CLIFF
  float tide=0.; s.alb=mix(grey*.62,ochre*.62,smoothstep(.50,.74,big*.6+a.x*.35+sd*.12)); float str=vn3(vec3(P.xz*3.,h*.22)); s.alb*=.62+.75*str; s.alb=mix(s.alb,vec3(.30,.305,.27),smoothstep(.60,.76,vn3(P*vec3(1.3,.45,1.3))+.14*b.x)*.45);
#else
  float ty=h+(w2-.5)*1.3+(sd-.5)*.5,tide=smoothstep(1.9,.7,ty); s.alb=mix(grey,ochre,smoothstep(.36,.62,big+.22*sd-.06)*smoothstep(6.5,1.6,ty)*.62); s.alb=mix(s.alb,black,tide); s.alb=mix(s.alb,vec3(.028,.036,.010),smoothstep(.55,.72,w2+.2*b.x)*smoothstep(.75,.2,ty)*smoothstep(-.4,.1,ty)*.8);
#endif
  if(top){ /* the tops are shallow dishes and domes, worn round at the rim */ float e=smoothstep(.80,1.,vE.x),dish=sd-.5,dr=dot(of,of); vec2 g=of*dish*1.1*near-of/(sqrt(dr)+.02)*-.55*e*near; vec3 n=vec3(g.x,1.,g.y)-vec3(a.y,0.,a.w)*.10*near-vec3(b.y,0.,b.w)*.055*near; N=normalize(n); s.alb*=mix(1.,.38,smoothstep(.90,1.,vE.x)*mix(.6,1.,near)); s.ao=mix(1.,.55,e); s.alb=mix(s.alb,vec3(.36,.36,.31),smoothstep(.63,.72,vn3(P*vec3(9.,1.,9.))*.6+vn3(P*31.)*.4)*.55*(1.-tide)*step(.25,fract(sd*9.)));
    float pud=smoothstep(.55,.90,dish*2.+.35*uWet+.35*tide)*smoothstep(.72,.50,vE.x+(a.x-.5)*.35)*near; N=normalize(mix(N,vec3(0.,1.,0.),pud)); s.alb*=mix(1.,.45,pud); s.rough=mix(s.rough,.05,pud); s.ao=mix(s.ao,1.,pud); }
  else { float u=abs(vE.y-.5)*2.,L=vK.w>.5?.34+.22*sd:.7+.9*sd,t=h/L+sd*7.+.10*sin(vE.y*3.+sd*20.),j=abs(fract(t)-.5)*2.,wj=clamp(px/L*2.,.035,.6),cut=smoothstep(1.-wj*2.2,1.-wj*.4,j)*min(1.,.05/wj)*step(.12,h11(floor(t+.5)+sd*50.)),ed=smoothstep(.72,1.,u); vec3 T=normalize(cross(vec3(0.,1.,0.),N)); N=normalize(N+T*sign(vE.y-.5)*(dot(T,of.x*vec3(1,0,0)+of.y*vec3(0,0,1))*(vE.y-.5)>0.?1.:-1.)*.55*ed*near-(a.yzw*.16+b.yzw*.06)*near); s.alb*=(.86+.28*h11(floor(t+.5)*1.7+sd*9.))*mix(1.,.30,cut)*mix(1.,.42,smoothstep(.86,1.,u)); s.ao=mix(1.,.5,ed)*mix(1.,.55,cut);
#ifdef CLIFF
    s.ao*=mix(.55,1.,smoothstep(0.,3.,h-vK.y+vK.z)); s.alb=mix(s.alb,vec3(.050,.066,.020)*(.5+a.x),smoothstep(1.6,0.,h-vK.y+vK.z+(a.x-.5)*3.)*.8);
#else
    s.ao*=mix(.20,1.,exp(-max(0.,vK.y-h)*1.5)); s.alb*=mix(.55,1.,exp(-max(0.,vK.y-h)*1.1));
#endif
  }
  s.rough=mix(s.rough,.34,max(tide*.85,uWet*.45)); s.alb*=mix(1.,.62,uWet*.6); s.N=N; if(uSnow>.01&&top){ float k=smoothstep(.2,.6,uSnow+(a.x-.5)*.6)*smoothstep(.6,1.6,h); s.alb=mix(s.alb,vec3(.80,.835,.885),k); s.rough=mix(s.rough,.75,k); }
  vec3 em=vec3(0); vec2 bn=burnAt(vW.xz); if(bn.r>.01){ float f=smoothstep(.1,.5,bn.r+(a.x-.5)*.3); s.alb=mix(s.alb,vec3(.014,.012,.011)*(.5+a.x),f*.9); s.rough=mix(s.rough,.95,f); /* stone does not burn, but the cracks hold the heat */ em=vec3(3.6,.60,.05)*f*bn.g*(.12+1.5*(top?smoothstep(.72,1.,vE.x):smoothstep(.8,1.,abs(vE.y-.5)*2.)))*smoothstep(.35,.7,vn3(vW*1.7+vec3(0.,uTime*.3,0.))); }
  gMicro=1.; oC=vec4(shade(s,vW,normalize(vN))+em,1.); }`;
// a prism as numbers only: which corner, top or foot, rim or middle. 0-11 the cap, 12+ the sides (12-17 left edge, 18-23 right edge)
function prism(inst) {
  const p = [0, 1, 0], ix = []; for (let k = 0; k < 6; k++) p.push(k, 1, 1); for (let k = 0; k < 6; k++) ix.push(0, 1 + (k + 1) % 6, 1 + k);
  for (let k = 0; k < 6; k++) { const o = p.length / 3; p.push(12 + k, 1, 1, 12 + k, 0, 1, 18 + (k + 1) % 6, 1, 1, 18 + (k + 1) % 6, 0, 1); ix.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); for (const k in inst) g.setAttribute(k, inst[k]); return g;
}
const mats = (def, un = {}) => { const u = { ...U, ...un }, M = sh => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, side: THREE.FrontSide, defines: { FRAG: 1, ...def, ...(sh ? { SHADOW: 1 } : {}) }, vertexShader: NOISE + LIGHT.split('#ifdef FRAG')[0] + VERT, fragmentShader: sh ? 'layout(location=0) out highp vec4 oC; void main(){ oC=vec4(1.); }' : NOISE + LIGHT + FRAG }), m = M(false); m.userData = { depth: M(true) }; return m; };
class Causeway {
  constructor() { this.meshes = []; this.on = false; this.x0 = fl((BOX[0] - C[0]) / A) - 300; this.z0 = fl((BOX[1] - C[1]) / A / S3) - 2; this.nz = fl((BOX[3] - BOX[1]) / A / S3) + 6; this.nx = fl((BOX[2] - BOX[0]) / A) + 700; this.h = null; }
  init() {
    this.m1 = [1, 2, 4].map(k => mats({}, { uK: { value: k } })); this.m2 = mats({ CLIFF: 1 });
    // one unseen column of each kind, so the card has the shaders ready long before he gets here
    const z = n => new THREE.InstancedBufferAttribute(new Float32Array(n), 4); for (const [g, m] of [[prism({ iA: z(4) }), this.m1[0]], [prism({ iA: z(4), iB: z(4) }), this.m2]]) { g.instanceCount = 0; add(new THREE.Mesh(g, m), 2).visible = false; }
  }
  // the top of the column under this point, or null
  top(x, z) {
    if (!this.h) return null; const gx = x + ORG.x, gz = z + ORG.z; if (gx < BOX[0] || gx > BOX[2] || gz < BOX[1] || gz > BOX[3]) return null; const X = gx - C[0], Z = gz - C[1], jf = Z / A / S3, j0 = Math.round(jf), i0 = Math.round(X / A - .5 * jf); let b = 1e9, r = null;
    for (let j = j0 - 1; j < j0 + 2; j++) for (let i = i0 - 1; i < i0 + 2; i++) { const h = dice(i, j), d = (siteX(i, j, h) - X) ** 2 + (siteZ(j, h) - Z) ** 2; if (d < b) { b = d; r = this.h[(j - this.z0) * this.nx + i - this.x0]; } } return r > -90 ? r : null;
  }
  // the real shoreline has to be on hand before anything can be placed on it
  ready() { const t = (x, z) => { if (x < RIV.x0 || x > RIV.x1 || z < RIV.z0 || z > RIV.z1) return false; return RIV.D[((fl(z / 8) & RIV.m) * RIV.w + (fl(x / 8) & RIV.m)) * 2] !== 65535; }; return [[94335, -205760], [94100, -205500], [94700, -205700], [93990, -205230], [94850, -206200], [95150, -206330]].every(p => t(...p)); }
  *lay() {
    const H = new Float32Array(this.nx * this.nz).fill(-99), CH = new Map(), S = 24; let n = 0; const ground = (x, z) => isle(x - ORG.x, z - ORG.z);
    for (let j = this.z0; j < this.z0 + this.nz; j++) { for (let i = Math.max(this.x0, fl((BOX[0] - C[0]) / A - .5 * j)); i < (BOX[2] - C[0]) / A - .5 * j; i++) { const h = dice(i, j), x = C[0] + siteX(i, j, h), z = C[1] + siteZ(j, h); let y = crest(x, z); if (y === null) continue; const r = (h >>> 20) / 4095;
      /* broad terraces, knots of columns that broke off together, then each one a little up or down */ y += 3.3 * (vn(x / 15 + 5.5, z / 15 + 1.7) - .5); const s = .85, q = y / s, f = fl(q); y = lerp(y, (f + sstep(.55, .95, q - f)) * s, .7); y += .62 * (vn(x / 2.6 + 9.1, z / 2.6 + 3.3) - .5) + .20 * (r - .5) + (r > .985 ? .22 : r < .02 ? -.35 : 0); const G = ground(x, z); if (y < -1.3 || G[1] > 0 && y < G[0] - .35) continue;
      H[(j - this.z0) * this.nx + i - this.x0] = y; const k = fl((x - C[0]) / S) + ',' + fl((z - C[1]) / S), c = CH.get(k) || CH.set(k, [[], [], []]).get(k), lv = !(i & 3) && !(j & 3) ? 0 : !(i & 1) && !(j & 1) ? 1 : 2, foot = G[1] > 0 ? Math.min(y - .5, G[0] - .5) : Math.min(y - .5, -1.6); c[lv].push(i, j, y, foot); n++; } if (!(j & 7)) yield; }
    /* only the part of a column that stands clear of its neighbours is ever seen, so that is all that gets drawn */ const at = (i, j) => { const v = H[(j - this.z0) * this.nx + i - this.x0]; return v === undefined || v < -90 ? null : v; };
    this.n = n; for (const c of CH.values()) { const a = new Float32Array(c.flat(2)); for (let q = 0; q < a.length; q += 4) { let lo = a[q + 2]; for (const [u, v] of [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]]) lo = Math.min(lo, at(a[q] + u, a[q + 1] + v) ?? a[q + 3]); a[q + 3] = lo - .12; } let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < a.length; i += 4) { const x = A * (a[i] + .5 * a[i + 1]), z = A * S3 * a[i + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } const g = prism({ iA: new THREE.InstancedBufferAttribute(a, 4) }), m = add(new THREE.Mesh(g, this.m1[0]), 2); m.visible = false; m.userData.c = [(x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 8, c[0].length / 4, (c[0].length + c[1].length) / 4, a.length / 4]; this.put(m); this.meshes.push(m); }
    yield; /* walls of columns: walk round each bowl along the foot of a cliff and stand them in ranks against it */
    const wall = function* (list, ci, q0, rise, o = {}) { const b = BAYS[ci], st = (o.w || 1.25) * (LITE ? 1.5 : 1), N = fl(6.2832 * b[2] / st), up = o.up || 8, a0 = o.a ?? -4, a1 = o.b ?? 4; let k = 0; for (let e = 0; e < N; e++) for (let r = 0; r < (o.n || (LITE ? 4 : 5)); r++) { const h = dice(e + ci * 5000 + fl(q0) * 77, r + 11), u = (h & 1023) / 1023, v = (h >>> 10 & 1023) / 1023, w = (h >>> 20) / 4095, t = (e + .5 * (r & 1) + (u - .5) * .3) / N * 6.2832 - Math.PI; if (t < a0 || t > a1) continue; const c = Math.cos(t), s = Math.sin(t), fold = o.w ? 0 : 5 * (vn(t * b[2] / 11 + ci * 40, q0 + .5) - .5) + 1.6 * (vn(t * b[2] / 3.5, q0 + 9.5) - .5), want = q0 + Math.min(0, fold) * (r < 2 ? 1 : .5) + r * st * .82 + (v - .5) * .3; let R = b[2] + want; for (let i = 0; i < 7; i++) R -= (bay(b[0] + c * R, b[1] + s * R)[0] - want) * .8; if (!(++k & 15)) yield; const x = b[0] + c * R, z = b[1] + s * R; if (Math.abs(bay(x, z)[0] - want) > 1) continue; if (BAYS.some((p, i) => i !== ci && Math.hypot(x - p[0], z - p[1]) - p[2] < Math.hypot(x - b[0], z - b[1]) - b[2])) continue; const G = ground(x, z); if (G[1] < 16) continue; const y0 = G[0], bx = b[0] + c * (R + up), bz = b[1] + s * (R + up), y1 = ground(bx, bz)[0], tall = y1 - ground(b[0] + c * (R - r * st - 1), b[1] + s * (R - r * st - 1))[0]; if (tall < 5) continue; const gap = vn(x / 27 + 2.2, z / 27 + 8.8), foot = ground(b[0] + c * (R - 1.4), b[1] + s * (R - 1.4))[0] - 1.6; if (gap < (o.gap ?? .36)) continue; const crest = o.w ? 0 : -7 * sstep(.55, .36, gap) - 3 * fl(3 * vn(t * b[2] / 8 + 3.3, ci + q0)) * (r < 3 ? 1 : .3);
      const full = y1 + crest + (o.crown ?? .4) + (w - .5) * 1.6 - foot, H = r === 0 ? full * lerp(.25, 1, sstep(.25, .75, v * .3 + vn(t * b[2] / 5, ci + 7.7) * .75)) : full * (r === 1 ? lerp(.8, 1, v) : 1); if (H < 2) continue; list.push(x - C[0], foot, z - C[1], Math.min(H, rise), st * .60 * (.92 + .2 * u), w * 6.28, h % 9973 / 9973, .012 * (v - .5)); } };
    const L = []; for (let i = 0; i < BAYS.length; i++) { const l = []; for (const [q, o] of [[1.8, {}], [20.8, { gap: .40 }]]) for (const _ of wall(l, i, q, 34, o)) yield; if (i === 1) { const t = Math.atan2(ORGAN[1] - BAYS[1][1], ORGAN[0] - BAYS[1][0]); for (const _ of wall(l, 1, -36.4, 14, { w: .82, a: t - .125, b: t + .125, up: 5, gap: 0, crown: .9 })) yield; } L.push(l); yield; }
    for (const [i, l] of L.entries()) { if (!l.length) continue; const b = new THREE.InstancedInterleavedBuffer(new Float32Array(l), 8), g = prism({ iA: new THREE.InterleavedBufferAttribute(b, 4, 0), iB: new THREE.InterleavedBufferAttribute(b, 4, 4) }); g.instanceCount = l.length / 8; const m = add(new THREE.Mesh(g, this.m2), 2); m.userData.wall = [BAYS[i][0] - C[0], BAYS[i][1] - C[1], BAYS[i][2] + 60]; this.put(m); this.meshes.push(m); } this.nw = L.reduce((a, l) => a + l.length / 8, 0); this.h = H;
  }
  // near ones first, so what they hide is never shaded
  put(m) { m.position.set(C[0] - ORG.x, 0, C[1] - ORG.z); m.updateMatrixWorld(); }
  shift() { for (const m of this.meshes) this.put(m); }
  drop() { for (const m of this.meshes) { scene.remove(m); m.geometry.dispose(); } this.meshes.length = 0; this.job = null; this.h = null; }
  // laid a little at a time as he comes near; cleared away once he is far off
  update(p, now) {
    const d = Math.hypot(p.x + ORG.x - C[0], p.z + ORG.z - C[1]); this.d = d; if (d > 9000) { if (this.meshes.length || this.job) this.drop(); return; } if (this.h) return; if (!this.job) { if (d > 5000 || !this.ready()) return; this.job = this.lay(); } const t = performance.now(); do { if (this.job.next().done) { this.job = null; break; } } while (now || performance.now() - t < 2.5);
  }
  cull(p, vis) {
    for (const m of this.meshes) { const w = m.userData.wall, X = m.position.x, Z = m.position.z; if (!this.h) { m.visible = false; continue; } if (w) { m.visible = this.d < (LITE ? 2600 : 5000) && vis(X + w[0], 40, Z + w[1], w[2] + 50); m.userData.sl = Math.hypot(X + w[0] - p.x, Z + w[1] - p.z) < w[2] + 200 ? 2 : 0; m.userData.lv = 9; continue; }
      const c = m.userData.c, x = X + c[0], z = Z + c[1], d = Math.max(0, Math.hypot(x - p.x, z - p.z, p.y - 3) - c[2]); m.visible = d < (LITE ? 1100 : 2600) && vis(x, 3, z, c[2]); const k = d > (LITE ? 130 : 360) ? 2 : d > (LITE ? 45 : 130) ? 1 : 0; m.material = m.userData.main = this.m1[k]; m.userData.depth = this.m1[k].userData.depth; m.geometry.instanceCount = c[5 - k]; m.renderOrder = -900 + Math.min(800, d); m.userData.sl = d < (LITE ? 60 : 200) ? 2 : 0; m.userData.lv = d < 24 ? 0 : 9; }
  }
}
export const causeway = new Causeway();
