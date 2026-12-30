// Shared uniforms, noise tables, GLSL library and material factory.
import * as THREE from 'three';
import { GROUND, DISP } from '../world/ground.js'; import { offs, isleU, ISLE_GL } from '../world/isle.js';
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const hash = (a, b, c = 0) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

const N = 256, r = rng(1337);
export const TAB = new Float32Array(N * N);
{ const G = new Float32Array(N * N); for (let i = 0; i < G.length; i++) G[i] = r();
  // R(x,y)=G(x+37,y+239): lets one bilinear fetch return two z-slices of 3D noise
  var rg = new Float32Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const R = G[((y + 239) & 255) * N + ((x + 37) & 255)]; TAB[y * N + x] = R; rg.set([R, G[y * N + x], 0, 1], (y * N + x) * 4); } }
const texF = new THREE.DataTexture(rg, N, N, THREE.RGBAFormat, THREE.FloatType);
texF.wrapS = texF.wrapT = THREE.RepeatWrapping; texF.needsUpdate = true;
const half = new Uint16Array(rg.length); for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(rg[i]);
const texH = new THREE.DataTexture(half, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
texH.wrapS = texH.wrapT = THREE.RepeatWrapping; texH.minFilter = texH.magFilter = THREE.LinearFilter; texH.needsUpdate = true;

// the dragon game sees the same land from the air: detail is spent by height, and the ground can burn
export const AIR = globalThis.document?.documentElement?.dataset?.game === 'dragon', QS = new URLSearchParams(globalThis.location?.search || '');
// Leprechaun War's second place is a room: flat floor, no land around it
export const INDOOR = globalThis.document?.documentElement?.dataset?.game === 'leprechauns' && QS.get('place') === 'office';
// a phone or tablet gets the same land with lighter shading
export const LITE = AIR && !QS.has('full') && (QS.has('lite') || !!globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').matches);
const u = v => ({ value: v });
export const U = {
  uTab: u(texF), uTabL: u(texH), uTime: u(0), uFrame: u(0), uCamPos: u(V3()), uCamF: u(V3()), uRes: u(new THREE.Vector2(1, 1)),
  uSunDir: u(V3(-.80, .56, .10).normalize()), uSunCol: u(V3(22, 20, 17)),
  uSkyA: u(null), uSkyB: u(null), uSkyMix: u(0), uSH: u(Array.from({ length: 9 }, () => V3())),
  uSh0: u(null), uSh1: u(null), uShM0: u(new THREE.Matrix4()), uShM1: u(new THREE.Matrix4()),
  uFlashPos: u(V3()), uFlashCol: u(V3()), uWind: u(new THREE.Vector2(1.6, .7)),
  uWet: u(.45), uSnow: u(0), uRain: u(0), uFall: u(new THREE.Vector2()), uHaze: u(1), uMist: u(1), uNight: u(0), uCv: u(0), uSunR: u(V3(0, 1, 0)), uMoonR: u(V3(0, -1, 0)), uTorchP: u(V3()), uTorchD: u(V3(0, 0, -1)), uTorchK: u(0),
  uHM: u(null), uHMC: u(new THREE.Vector2()), uFA: u(Array.from({ length: 32 }, () => new THREE.Vector4())), uFB: u(Array.from({ length: 32 }, () => new THREE.Vector4())), uFN: u(0),
  uRip: u(Array.from({ length: 12 }, () => new THREE.Vector4())),
  tGnd: u(null), uGC: u(new THREE.Vector2()),
  uAlt: u(0), uMistY: u(0), uBurn: u(null), uGlow: u(null), uBurnB: u(new THREE.Vector4(1, 1, 0, 0)), tPlan: u(null), tFar: u(null), tLit: u(null), uPB: u(new THREE.Vector4(1, 1, 0, 0)), uWB: u(new THREE.Vector4(1, 1, 0, 0)), uTO: u(new THREE.Vector4()), tCld: u(null), uCld: u(V3(0, 0, 0)), uShK: u(.3),
};

export const NOISE = /*glsl*/`
uniform sampler2D uTab, uTabL; uniform float uTime, uFrame, uWet, uSnow, uRain;${AIR ? ' uniform vec2 uOrg;' : ''}
#define sat(x) clamp(x,0.,1.)
float vn(vec2 p){ vec2 fl=floor(p); ivec2 i=ivec2(fl); vec2 f=p-fl; f=f*f*f*(f*(f*6.-15.)+10.);
  float a=texelFetch(uTab,i&255,0).r,b=texelFetch(uTab,(i+ivec2(1,0))&255,0).r,c=texelFetch(uTab,(i+ivec2(0,1))&255,0).r,d=texelFetch(uTab,(i+ivec2(1,1))&255,0).r;
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
float vn3(vec3 p){ vec3 i=floor(p),f=p-i; f=f*f*(3.-2.*f); vec2 uv=(i.xy+vec2(37.,239.)*i.z)+f.xy; vec2 g=textureLod(uTabL,(uv+.5)/256.,0.).yx; return mix(g.x,g.y,f.z); }
// same noise from one filtered fetch: for colour and masks, not for anything geometry depends on
float vq(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*f*(f*(f*6.-15.)+10.); return textureLod(uTabL,(i+f+.5)/256.,0.).r; }
float fbm2(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*vq(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s/.9375; }
float fbm3(vec3 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*vn3(p); p=p.yzx*2.03+3.1; a*=.5; } return s/.9375; }
float h11(float n){ return fract(sin(n*91.345)*47453.5453); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float ign(vec2 p){ p+=5.588238*mod(uFrame,64.); return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
// value noise with exact derivatives (x = value, yzw = gradient)
vec4 nd(vec3 p){ vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.),v=30.*f*f*(f*(f-2.)+1.); ivec2 c=ivec2(i.xy+vec2(37.,239.)*i.z);
  vec2 A=texelFetch(uTabL,c&255,0).yx,B=texelFetch(uTabL,(c+ivec2(1,0))&255,0).yx,C=texelFetch(uTabL,(c+ivec2(0,1))&255,0).yx,D=texelFetch(uTabL,(c+ivec2(1,1))&255,0).yx;
  float a=A.x,b=B.x,k=C.x,d=D.x,e=A.y,g=B.y,h=C.y,j=D.y,k1=b-a,k2=k-a,k3=e-a,k4=a-b-k+d,k5=a-k-e+h,k6=a-b-e+g,k7=-a+b+k-d+e-g-h+j;
  return vec4(a+k1*u.x+k2*u.y+k3*u.z+k4*u.x*u.y+k5*u.y*u.z+k6*u.z*u.x+k7*u.x*u.y*u.z,v*vec3(k1+k4*u.y+k6*u.z+k7*u.y*u.z,k2+k5*u.z+k4*u.x+k7*u.z*u.x,k3+k6*u.x+k5*u.y+k7*u.x*u.y)); }
const mat3 OCT=mat3(0.,1.62,1.22,-1.62,.73,-.97,-1.22,-.97,1.30);
// Musgrave ridged multifractal and plain fBm. Octaves stop at the pixel footprint px, so there is never a texture to blur or tile.
vec4 ridged(vec3 p,float px,int o,float H){ float a=.5,w=1.,f=1.,s=0.,t=0.; vec3 g=vec3(0); mat3 J=mat3(1.); for(int i=0;i<o;i++){ float fd=1.-smoothstep(.3,.8,f*px); if(fd<=0.){ s+=a*w*.45; break; } vec4 n=nd(J*p+float(i)*7.3); float r=1.-abs(n.x*2.-1.),sg=n.x>.5?-2.:2.; s+=a*w*mix(.45,r*r,fd); g+=a*w*fd*2.*r*sg*(n.yzw*J); w=sat(r*r*1.9+.08); a*=H; J=OCT*J; f*=2.03; } return vec4(s,g); }
vec4 fbmd(vec3 p,float px,int o,float H){ float a=.5,f=1.,s=0.; vec3 g=vec3(0); mat3 J=mat3(1.); for(int i=0;i<o;i++){ float fd=1.-smoothstep(.3,.8,f*px); if(fd<=0.) { s+=a*.5; break; } vec4 n=nd(J*p+float(i)*5.1); s+=a*mix(.5,n.x,fd); g+=a*fd*(n.yzw*J); a*=H; J=OCT*J; f*=2.03; } return vec4(s,g); }
vec3 qrot(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
`;

// The world: identical maths in world.js for collision
const LAND = /*glsl*/`
uniform vec4 uFA[32]; uniform vec4 uFB[32]; uniform int uFN;
uniform highp sampler2D tMap; uniform float uMapOn;
// drawn map: road distance, river distance (negative in the water), water level, cleared land
vec4 mapF(vec2 p){ if(uMapOn<.5||max(abs(p.x),abs(p.y))>255.) return vec4(24.,24.,0.,0.); vec2 t=(p+256.)*2.-.5; ivec2 i=ivec2(floor(t)); vec2 f=fract(t); return mix(mix(texelFetch(tMap,i,0),texelFetch(tMap,i+ivec2(1,0),0),f.x),mix(texelFetch(tMap,i+ivec2(0,1),0),texelFetch(tMap,i+ivec2(1,1),0),f.x),f.y); }
${AIR ? 'float roadG(vec2 p){ return 200.; }' : 'float roadG(vec2 p){ float o=26.+14.*sin(p.y*.013)+7.*sin(p.y*.031+1.); return abs(mod(p.x-o+160.,320.)-160.); }'}
float roadD(vec2 p){ vec4 m=mapF(p); return min(roadG(p)+m.a*200.,m.r); }
vec2 warpQ(vec2 p){ return p+vec2(vn(p/83.+7.3),vn(p/83.+31.7))*18.-9.; }
${AIR ? 'float lowH(vec2 p){ return isle(p); }' : 'float lowH(vec2 p){ return 26.*(vn(p/270.+.37)-.5)+8.*(vn(p/97.+5.21)-.5)+1.7*(vn(p/33.+9.7)-.5); }'}
// h, mud, tarmac, wetland
vec4 world(vec2 p){
  ${AIR ? 'vec4 mp=vec4(24.,24.,0.,0.); float lo=lowH(p); if(gI.y<0.) return vec4(gI.w,0.,0.,0.); float fm=smoothstep(.45,.65,gI.z),rd=roadG(p)+(1.-fm)*200.,off=smoothstep(1.9,4.5,rd)*smoothstep(0.,9.,gI.y);' : 'vec4 mp=mapF(p); float rd=min(roadG(p)+mp.a*200.,mp.r), lo=lowH(p), off=smoothstep(1.9,4.5,rd);'}
  float h=lo+off*(.55*(vn(p/9.1+3.3)-.5)+.2*(vn(p/2.9+1.7)-.5));
  h+=.07*(1.-smoothstep(0.,1.9,rd)); float dr=smoothstep(.34,.66,vn(p/11.+4.4)); h-=(.06+.24*dr)*exp(-(rd-2.9)*(rd-2.9)/.22);
  float n1=vn(p/3.7+2.2), mud=smoothstep(.6,.78,vn(p/19.+11.3)*.72+n1*.28);
  ${AIR ? 'mud=0.; ' : ''}mud=max(mud,.9*smoothstep(1.1,.2,abs(rd-2.3)+n1*.6+.75*(1.-dr)));
  if(mp.g<12.){ float k=smoothstep(2.4,4.,rd),bk=mp.b+.30+.18*n1,hb=mix(bk,h,smoothstep(.3,12.,mp.g)),bd=mp.b-.14-.72*smoothstep(0.,-1.8,mp.g)-.22*n1; h=mix(h,mix(bd,hb,smoothstep(-.9,1.1,mp.g+(n1-.5)*.8)),k); mud=max(mud,k*smoothstep(1.7,.2,mp.g+(n1-.5)*1.4)); }
  for(int i=0;i<uFN;i++){ vec4 a=uFA[i],b=uFB[i]; vec2 ab=a.zw-a.xy; float d=length(p-a.xy-ab*clamp(dot(p-a.xy,ab)/(dot(ab,ab)+1e-5),0.,1.)), x=d/b.x;
    if(x>3.) continue;
    if(b.z<.5) h=mix(b.y,h,smoothstep(1.,1.9,x));
    else if(b.z<1.5){ float w=max(0.,1.-x*x); float e=(x-1.12)/.27; h+=-b.y*w*sqrt(w)+b.y*.3*exp(-e*e)*(.6+.8*n1); mud=max(mud,smoothstep(1.95,1.15,x+(n1-.5)*.7)); }
    else if(b.z<2.5){ float e=(x-1.35)/.38; h+=-b.y*smoothstep(1.,.5,x+(n1-.5)*.12)+b.y*.36*exp(-e*e)*(.55+.9*n1); mud=max(mud,smoothstep(2.6,1.6,x+(n1-.5)*.8)); }
    else mud=max(mud,b.y*smoothstep(1.,.35,x+(n1-.5)*.7)); }
  float tar=smoothstep(1.75,1.55,rd+(vn(p*1.7)-.5)*.35);
  return vec4(h,mud*(1.-tar),tar,max(smoothstep(.55,.68,vn(p/23.+40.1)*.8+n1*.2),smoothstep(3.6,1.2,mp.g+n1))*(1.-mud)*off); }
`;
const W_ = AIR ? offs((ISLE_GL + LAND).replace('vn(p*1.7)', 'vn(p/.5882353+0.)')) : LAND; export const WORLD = AIR ? isleU() + W_ : W_;
export const HM = /*glsl*/`
uniform sampler2D uHM; uniform vec2 uHMC;
vec4 hmap(vec2 p){ vec2 t=(p-uHMC)/.25+256.; t=clamp(t,vec2(1.),vec2(510.)); vec2 f=fract(t); ivec2 i=ivec2(t);
  return mix(mix(texelFetch(uHM,i,0),texelFetch(uHM,i+ivec2(1,0),0),f.x),mix(texelFetch(uHM,i+ivec2(0,1),0),texelFetch(uHM,i+ivec2(1,1),0),f.x),f.y); }
`;
// what has burned (r), what is burning (g), and the light the flames throw on everything near them; 1024 m square, wrapped round
const BURN = !AIR ? '' : /*glsl*/`
#define AIR
uniform sampler2D uBurn,uGlow; uniform vec4 uBurnB; uniform float uAlt;
bool burnIn(vec2 p){ return p.x>uBurnB.x&&p.y>uBurnB.y&&p.x<uBurnB.z&&p.y<uBurnB.w; }
vec2 burnAt(vec2 p){ return burnIn(p)?textureLod(uBurn,p/1024.,0.).rg:vec2(0); }
vec3 fireGlow(vec3 w,vec3 n){ if(!burnIn(w.xz)) return vec3(0); vec2 g=textureLod(uGlow,w.xz/1024.,0.).rg; return g.r<.002?vec3(0):vec3(1.,.34,.07)*g.r*exp(-max(0.,w.y-g.g)*.13)*(.7-.3*n.y); }
`;
// beyond the two shadow maps a street still lies in the shadow of its houses: walk towards the sun over the town plan and see whether one is in the way
const TW = (LITE ? 4 : 8) * 1024, FARSH = '\n#ifndef TOWNMAPS\n#define TOWNMAPS\nuniform sampler2D tPlan,tFar,tLit; uniform vec4 uPB,uWB,uTO;\n#endif\n' + /*glsl*/`float gHt=99.; float farSh(vec3 w){ if(gHt>9.||w.x<uPB.x+40.||w.z<uPB.y+40.||w.x>uPB.z-40.||w.z>uPB.w-40.) return 1.; vec2 d=uSunDir.xz/max(uSunDir.y,.14)*(10.-gHt); float j=ign(gl_FragCoord.xy),s=1.; for(int i=0;i<${LITE ? 3 : 5};i++){ float a=textureLod(tPlan,(w.xz+d*(float(i)+.25+.75*j)/${LITE ? 3 : 5}.)/${TW}.+uTO.xy,0.).a*15.94; s=min(s,smoothstep(.1,1.3,a)); } return s; }`;
export const LIGHT = BURN + /*glsl*/`
uniform vec3 uCamPos,uSunDir,uSunCol,uFlashPos,uFlashCol; uniform vec3 uSH[9];
uniform sampler2D uSkyA,uSkyB; uniform float uSkyMix; uniform float uCv,uTorchK,uNight,uHaze,uMist; uniform vec3 uTorchP,uTorchD; uniform highp sampler2DShadow uSh0,uSh1; uniform mat4 uShM0,uShM1; uniform vec2 uWind;
const float PI=3.14159265;
vec3 skyTex(vec3 d,float l){ vec2 uv=vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/PI+.5); vec3 a=textureLod(uSkyA,uv,l).rgb; return uSkyMix>.001?mix(a,textureLod(uSkyB,uv,l).rgb,uSkyMix):a; }
vec3 irr(vec3 n){ return max(vec3(.0),uSH[0]*.282095+uSH[1]*.488603*n.y+uSH[2]*.488603*n.z+uSH[3]*.488603*n.x+uSH[4]*1.092548*n.x*n.y+uSH[5]*1.092548*n.y*n.z+uSH[6]*.315392*(3.*n.z*n.z-1.)+uSH[7]*1.092548*n.x*n.z+uSH[8]*.546274*(n.x*n.x-n.y*n.y)); }
#ifdef PROBE
uniform vec3 uLP[9]; uniform float uPG;
vec3 irrL(vec3 n){ return max(vec3(.0),uLP[0]*.282095+uLP[1]*.488603*n.y+uLP[2]*.488603*n.z+uLP[3]*.488603*n.x+uLP[4]*1.092548*n.x*n.y+uLP[5]*1.092548*n.y*n.z+uLP[6]*.315392*(3.*n.z*n.z-1.)+uLP[7]*1.092548*n.x*n.z+uLP[8]*.546274*(n.x*n.x-n.y*n.y)); }
// what a surface mirrors: sky only where there is sky, otherwise the ground and walls around it
vec3 envL(vec3 R,float rough){ vec3 a=irrL(R),b=irr(R); float up=smoothstep(-.10-.5*rough,.12+.5*rough,R.y); return mix(a/PI,skyTex(normalize(vec3(R.x,max(R.y,.02),R.z)),rough*7.+1.)*min(1.,dot(a,vec3(.3,.6,.1))/(dot(b,vec3(.3,.6,.1))+1e-4)),up); }
#endif
${AIR ? `// cloud shadows are painted once into a small map that follows him, then only looked up
uniform sampler2D tCld; uniform vec3 uCld; uniform float uShK;
float cloudSh(vec2 p){ vec2 q=(p-uCld.xy)*uCld.z; vec2 e=abs(q-.5); float v=textureLod(tCld,q,0.).r; return mix(uShK,1.,mix(v,.75,smoothstep(.44,.5,max(e.x,e.y)))); }` : 'float cloudSh(vec2 p){ return mix(.3,1.,smoothstep(.74-uCv*.35,.60-uCv*.35,fbm2(p/210.+uWind*uTime*.006+vec2(3.1,8.4)))); }'}
vec3 torch(vec3 w){ if(uTorchK<=0.) return vec3(0); vec3 d=w-uTorchP; float l2=dot(d,d),c=dot(d,uTorchD)/sqrt(l2); return vec3(1.,.97,.90)*uTorchK*(smoothstep(.955,.992,c)+.16*smoothstep(.80,.95,c))/(l2+.6); }
float shTap(vec3 w){ vec3 a=(uShM0*vec4(w,1.)).xyz; if(all(lessThan(abs(a-.5),vec3(.49)))) return textureLod(uSh0,a,0.); a=(uShM1*vec4(w,1.)).xyz; if(all(lessThan(abs(a-.5),vec3(.49)))) return textureLod(uSh1,a,0.); return 1.; }
#ifdef FRAG
float gMicro=1.;${AIR ? FARSH : ''}
float shadow(vec3 w,vec3 n){
  float r=ign(gl_FragCoord.xy)*6.2832; vec3 a=(uShM0*vec4(w+n*.034,1.)).xyz; float s=0.;
  if(all(lessThan(abs(a-.5),vec3(.48)))){ for(int i=0;i<${LITE ? 4 : 8};i++){ float t=float(i)*2.39996+r,q=sqrt((float(i)+.5)/${LITE ? 4 : 8}.); s+=textureLod(uSh0,a+vec3(cos(t),sin(t),0.)*q*.00085,0.); } return s/${LITE ? 4 : 8}.; }
  a=(uShM1*vec4(w+n*.17,1.)).xyz; if(all(lessThan(abs(a-.5),vec3(.49)))){ for(int i=0;i<5;i++){ float t=float(i)*2.39996+r,q=sqrt((float(i)+.5)/5.); s+=textureLod(uSh1,a+vec3(cos(t),sin(t),0.)*q*.0007,0.); } return s/5.; }
  return ${AIR ? 'farSh(w)' : '1.'}; }
struct Surf{ vec3 alb; float rough; float metal; float ao; float trans; vec3 N; float spec; };
float D_(float a,float nh){ float a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
float G_(float a,float nv,float nl){ float k=a*.5; return .25/((nv*(1.-k)+k)*(nl*(1.-k)+k)); }
vec3 brdf(Surf s,vec3 V,vec3 L,vec3 f0){ vec3 H=normalize(V+L); float nl=sat(dot(s.N,L)),nv=abs(dot(s.N,V))+.02,nh=sat(dot(s.N,H)),vh=sat(dot(V,H)); float a=max(.03,s.rough*s.rough);
  vec3 F=f0+(1.-f0)*pow(1.-vh,5.); return (s.alb*(1.-s.metal)*(1.-F)/PI+F*min(D_(a,nh),60.)*G_(a,nv,nl))*nl; }
vec3 shade(Surf s,vec3 w,vec3 gn){
  vec3 V=normalize(uCamPos-w); vec3 f0=mix(vec3(.04*s.spec),s.alb,s.metal);
  // specular AA from normal variance
  vec3 dx=dFdx(s.N),dy=dFdy(s.N); s.rough=sqrt(sqrt(min(1.,pow(s.rough,4.)+min(.18,.5*(dot(dx,dx)+dot(dy,dy))))));
  float sh=(dot(gn,uSunDir)>0.||s.trans>0.)?shadow(w,gn):0.; vec3 sun=uSunCol*cloudSh(w.xz)*sh*gMicro;
  vec3 c=brdf(s,V,uSunDir,f0)*sun*mix(1.,s.ao,.5);
  if(s.trans>0.){ float t=pow(sat(dot(V,-uSunDir)),3.)*1.4+.45*sat(-dot(s.N,uSunDir)*.6+.4); c+=s.alb*s.alb*3.2*s.trans*t*sun/PI; }
  vec3 L=uFlashPos-w; float d2=dot(L,L); if(uFlashCol.x>0.) c+=brdf(s,V,L/sqrt(d2),f0)*uFlashCol/(d2+.05);
  if(uTorchK>0.){ vec3 t=torch(w); if(t.x>1e-4) c+=brdf(s,V,normalize(uTorchP-w),f0)*t; }
  float nv=sat(dot(s.N,V)); vec3 R=reflect(-V,s.N); vec4 r=s.rough*vec4(-1,-.0275,-.572,.022)+vec4(1,.0425,1.04,-.04); float a4=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y; vec2 ab=vec2(-1.04,1.04)*a4+r.zw;
  float so=sat(pow(nv+s.ao,exp2(-16.*s.rough-1.))-1.+s.ao); so*=sat(1.+1.2*dot(R,gn));
  #ifdef PROBE
  float lo=PROBE==2?1.:mix(.45,1.,smoothstep(-.02,.55,w.y-uPG)); // close to the ground the grass itself hides the sky
  c+=irrL(s.N)*s.alb*(1.-s.metal)*s.ao*lo/PI*(1.+.25*s.trans);
  c+=envL(R,s.rough)*(f0*ab.x+ab.y)*so*lo;
  #else
  c+=irr(s.N)*s.alb*(1.-s.metal)*s.ao/PI*(1.+.25*s.trans);
  c+=skyTex(R,s.rough*7.+1.)*(f0*ab.x+ab.y)*so;
  #endif
${AIR ? '  c+=fireGlow(w,s.N)*(s.alb*(1.-s.metal)+.02);\n' : ''}  return c; }
#endif
`;

const VERT = BURN + /*glsl*/`
#ifdef INST
in vec4 iPos; in vec4 iQuat; in vec4 iDat;
#endif
#ifdef SCATTER
in vec4 iRnd; uniform vec2 uScat; // tile size, fade
#endif
#ifdef SKIN
in vec4 aJ; in vec4 aWt;
#ifdef BONETEX
uniform highp sampler2D tBones; mat4 bone(int i){ vec4 a=texelFetch(tBones,ivec2(0,i),0),b=texelFetch(tBones,ivec2(1,i),0),c=texelFetch(tBones,ivec2(2,i),0); return transpose(mat4(a,b,c,vec4(0,0,0,1))); }
#else
uniform mat4 uBones[25]; mat4 bone(int i){ return uBones[i]; }
#endif
#endif
in float aMat; in vec4 aCol; in vec2 aUV; out vec2 vUV;
uniform vec3 uCamPos,uCamF; uniform vec2 uWind;
out vec3 vW,vN,vL,vLN; flat out vec4 vQ; out vec4 vI; flat out float vMat; out vec4 vCol;
void main(){
  vec3 p=position,n=normal; vL=p; vLN=n; vQ=vec4(0,0,0,1); vI=vec4(0); vMat=aMat; vCol=aCol; vUV=aUV;
  #ifdef SKIN
  mat4 B=bone(int(aJ.x))*aWt.x; if(aWt.y>0.) B+=bone(int(aJ.y))*aWt.y; if(aWt.z>0.) B+=bone(int(aJ.z))*aWt.z; if(aWt.w>0.) B+=bone(int(aJ.w))*aWt.w; vW=(B*vec4(p,1.)).xyz; vN=normalize(mat3(B)*n);
  #elif defined(SCATTER)
  vec2 q=mod(iRnd.xy*uScat.x-uCamPos.xz,uScat.x)-uScat.x*.5+uCamPos.xz; float sc=1.; vec4 hm=hmap(q); vec2 c=q-uCamPos.xz; float dist=length(c);
  float fade=smoothstep(uScat.x*.5,uScat.x*.4,dist); vec4 rq=vec4(0,sin(iRnd.z*3.1416),0,cos(iRnd.z*3.1416)); vec3 off=vec3(0);
  SCATTER_CODE
  sc*=fade; vI=vec4(iRnd.zw,hm.yz);
${AIR ? '  sc*=1.-.95*burnAt(q).r;\n' : ''}  if(sc<.02||dot(c,uCamF.xz)<-3.${AIR ? '-uAlt*2.' : ''}){ gl_Position=vec4(2,2,2,1); return; }
  vQ=rq; off.y+=disp(q,hm,dist); vW=vec3(q.x,hm.x,q.y)+off+qrot(rq,p*sc); vN=qrot(rq,n);
  #elif defined(INST)
  vQ=iQuat; vI=iDat;
  #ifdef BLOCK
  { vec2 k=mix(iDat.zw,vec2(1.),lessThan(iDat.zw,vec2(.01))); p.xy*=k; n=normalize(vec3(n.xy/k,n.z)); vL=p; vLN=n; }
  #endif
  vW=iPos.xyz+qrot(iQuat,p*iPos.w); vN=qrot(iQuat,n);
  #ifdef WINDY
  { float k=WINDY*p.y*iPos.w; float t=uTime*1.3+iPos.x*.3+iPos.z*.2; if(aMat<.5) vW+=vN*length(vW-uCamPos)*.00065; vW.xz+=uWind*k*k*.0009*(1.+.6*sin(t)+.4*sin(t*2.7+p.x)); vW+=aCol.w*.02*sin(uTime*vec3(5.,6.1,4.3)+vW.zxy*3.); }
  #endif
  #else
  vW=(modelMatrix*vec4(p,1.)).xyz; vN=normalize(mat3(modelMatrix)*n);
  #ifdef THIN
  vW+=vN*max(0.,length(vW-uCamPos)*.00072-.006); // never thinner than a pixel
  #endif
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
}`;

const FRAG = /*glsl*/`
layout(location=0) out highp vec4 oC;
#ifdef SHADOW
#ifdef CUT
uniform sampler2D tHair; in vec2 vUV; void main(){ if(texture(tHair,vUV).a<.35) discard; oC=vec4(1.); }
#else
void main(){ oC=vec4(1.); }
#endif
#else
in vec3 vW,vN,vL,vLN; flat in vec4 vQ; in vec4 vI; flat in float vMat; in vec4 vCol; in vec2 vUV; uniform mat4 modelMatrix;
vec3 gLN;
vec3 bumpH(float h,vec3 N){ vec3 sx=dFdx(vW),sy=dFdy(vW),R1=cross(sy,N),R2=cross(N,sx); float d=dot(sx,R1); return normalize(abs(d)*N-sign(d)*(dFdx(h)*R1+dFdy(h)*R2)); }
vec3 toW(vec3 nl,vec3 gn){
  #ifdef SKIN
  return normalize(gn+(nl-gLN));
  #elif defined(INST)||defined(SCATTER)
  return normalize(qrot(vQ,nl));
  #else
  return normalize(mat3(modelMatrix)*nl);
  #endif
}
SURF_DECL
void main(){
  vec3 gn=normalize(vN); gLN=normalize(vLN);
  #ifdef TWOSIDE
  if(dot(gn,uCamPos-vW)<0.) { gn=-gn; gLN=-gLN; }
  #endif
  Surf s; s.alb=vec3(.5); s.rough=.85; s.metal=0.; s.ao=1.; s.trans=0.; s.N=gn; s.spec=1.; vec3 emi=vec3(0);
  SURF_CODE
  if(VIEWM>.6){ float wt=sat(uWet*1.7-.75); s.alb*=mix(1.,.60,wt*(1.-s.metal)); s.rough=mix(s.rough,s.rough*.42,wt*sat(.45+gn.y*.6)); }
${AIR ? '  if(VIEWM>.9){ vec2 b=burnAt(vW.xz); if(b.x>.004){ float n=fbm3(vW*3.1),k=smoothstep(.15,.6,b.x+(n-.5)*.5); s.alb=mix(s.alb,vec3(.012,.011,.010)*(.6+n),k*.94); s.trans*=1.-k; s.rough=mix(s.rough,.95,k); emi+=vec3(2.6,.46,.05)*k*b.y*smoothstep(.58,.82,fbm3(vW*5.+vec3(0.,uTime*.25,0.))); } }\n' : ''}  #ifndef WATER
  if(uSnow>.01&&VIEWM>.6){ float sk=VIEWM>.9?1.:.45,nz=fbm3(vW*5.),q=s.N.y*.45+gn.y*.6+uSnow*.85-1.02+(nz-.5)*.75; float k=smoothstep(0.,.16,q)*sat(uSnow*2.5)*sk; if(k>0.){ vec4 g=fbmd(vW*38.,length(fwidth(vW))*38.,4,.55); s.alb=mix(s.alb,vec3(.80,.83,.88)*(.9+.16*g.x),k); s.rough=mix(s.rough,.72,k); s.metal*=1.-k; s.trans*=1.-.6*k; s.ao=mix(s.ao,1.,k*.6); s.N=normalize(mix(s.N,normalize(gn+vec3(0,.35,0)-g.yzw*.10),k)); } }
  #endif
  oC=vec4(min(shade(s,vW,gn)+emi,vec3(400.)),VIEWM);
}
#endif
`;

export const probeU = () => ({ uLP: { value: Array.from({ length: 9 }, () => V3()) }, uPG: { value: 0 } }), VIEWP = probeU();
export function makeMat({ surf = '', decl = '', scatter = '', defines = {}, uniforms = {}, side = THREE.FrontSide, view = false }) {
  if (view) uniforms = { ...uniforms, ...VIEWP }; if (view || uniforms.uLP) defines = { ...defines, PROBE: view ? 2 : 1 };
  const mk = shadow => {
    const D = { ...defines, FRAG: 1, VIEWM: view ? '0.' : defines.VMU ? 'uVM' : defines.SKIN ? '.75' : '1.' }; if (shadow) D.SHADOW = 1;
    const vert = NOISE + (defines.SCATTER ? HM + GROUND + DISP : '') + VERT.replace('SCATTER_CODE', scatter + (AIR && scatter ? ' if(hm.z>1.01) sc=0.; ' : ''));
    const frag = shadow ? FRAG : NOISE + LIGHT + FRAG.replace('SURF_DECL', decl).replace('SURF_CODE', surf);
    return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, defines: D, uniforms: { ...U, ...uniforms }, side: shadow ? THREE.DoubleSide : side });
  };
  const m = mk(false); m.userData = { depth: mk(true) }; return m;
}
export const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = true;
export const shadowed = []; // {mesh, level} level: 1 near only, 2 near+far
export function add(mesh, shadowLevel = 2) {
  mesh.frustumCulled = false; mesh.userData.main = mesh.material; if (shadowLevel) mesh.userData.depth = mesh.material.userData.depth; mesh.userData.sl = shadowLevel; scene.add(mesh); return mesh;
}
export function fsq() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; }
const quadCam = new THREE.Camera(), quadScene = new THREE.Scene(), quad = new THREE.Mesh(fsq()); quad.frustumCulled = false; quadScene.add(quad);
export function pass(renderer, material, target) { quad.material = material; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); }
export function passMat(frag, uniforms = {}, defines = {}, opts = {}) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, defines: { FRAG: 1, ...defines }, uniforms: { ...U, ...uniforms }, depthTest: false, depthWrite: false, vertexShader: 'out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'in vec2 vUv; layout(location=0) out highp vec4 oC;\n' + frag, ...opts });
}
export function RT(w, h, o = {}) { return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o }); }
