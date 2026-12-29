// Detail maps for the dragon's body, worked out once on the graphics card when it loads, like the ones for his face. Both repeat without a seam.
// scale: a patch of SC x SC overlapping scales, laid like slates, each with growth rings, a keel, splits, chipped edges and pits.
// hide: a patch of bare hide HM metres across: fine cracked grain, wrinkles and pores, laid over everything else.
// Each is a pair: slope of the relief (xy), crevices (z) and wear (w); then tone, warmth and a fine shade.
import * as THREE from 'three';
import { NOISE, passMat, pass } from '../engine/core.js';
export const SC = 16, HM = .30;
const HEIGHT = /*glsl*/`
layout(location=1) out highp vec4 oT; uniform float uN;
vec2 hp(vec2 c,float n,float s){ return h22(mod(c,n)+s*37.1+.5); }
// noise that repeats every n cells
float pn(vec2 p,float n,float s){ vec2 i=floor(p),f=p-i; f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(hp(i,n,s).x,hp(i+vec2(1,0),n,s).x,f.x),mix(hp(i+vec2(0,1),n,s).x,hp(i+vec2(1,1),n,s).x,f.x),f.y); }
float pf(vec2 u,vec2 n,int o,float s){ float a=.5,t=0.,w=0.; for(int i=0;i<o;i++){ vec2 p=u*n,c=floor(p),f=p-c; f=f*f*(3.-2.*f); float A=h21(mod(c,n)+s*17.3),B=h21(mod(c+vec2(1,0),n)+s*17.3),C=h21(mod(c+vec2(0,1),n)+s*17.3),D=h21(mod(c+vec2(1,1),n)+s*17.3); t+=a*mix(mix(A,B,f.x),mix(C,D,f.x),f.y); w+=a; a*=.55; n*=2.; s+=3.; } return t/w; }
float pr(vec2 u,vec2 n,int o,float s){ float a=.5,t=0.,w=0.; for(int i=0;i<o;i++){ float r=1.-abs(pf(u,n,1,s)*2.-1.); t+=a*r*r; w+=a; a*=.55; n*=2.; s+=5.; } return t/w; }
// closed cells: distance to the nearest wall, and a number for each
float pc(vec2 p,float n,float s,out vec2 id){ vec2 i=floor(p),m=i,r=vec2(0); float a=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 c=i+vec2(x,y),d=c+.5+(hp(c,n,s)-.5)*.86-p; float l=dot(d,d); if(l<a){ a=l; r=d; m=c; } } float e=9.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 c=m+vec2(x,y),d=c+.5+(hp(c,n,s)-.5)*.86-p,k=d-r; if(dot(k,k)>1e-5) e=min(e,dot(.5*(d+r),normalize(k))); } id=hp(m,n,s+9.); return e; }
void main(){ vec2 u=gl_FragCoord.xy/uN; float h=0.,crack=1.,tone=.5,warm=0.,fine=.5;
#if KIND==0
  const float N=${SC}.; vec2 p=u*N; vec2 wb=vec2(pf(u,vec2(N*1.5),3,1.),pf(u,vec2(N*1.5),3,2.))-.5; float n2=pf(u,vec2(N*5.),4,5.),g=pf(u,vec2(N*22.),3,8.); p+=wb*.16; float r=floor(p.y); crack=.15;
  for(int i=2;i>=0;i--){ float k=r-float(i),o=mod(k,2.)*.5; bool hit=false; float best=-1.; vec2 q=vec2(0),H=vec2(0),H2=vec2(0); float E=0.,T=0.,X=0.;
    for(int j=-1;j<=1;j++){ float c=floor(p.x-o+.5)+o+float(j); vec2 id=vec2(mod(c,N)*2.,mod(k,N)),a=h22(id+3.7),b=h22(id+71.3); float len=2.02+.42*a.x,x0=c+(b.x-.5)*.13,t=(p.y-k-(b.y-.5)*.16)/len; if(t>1.||t<-.1) continue; t=max(t,0.); float w=(.555+.10*a.y)*pow(max(0.,1.-pow(t,2.7)),.62)*(.80+.20*smoothstep(0.,.45,t)); float x=p.x-x0; if(abs(x)>=w) continue; float e=min((w-abs(x))*(.55+.45*smoothstep(1.,.5,t)),(1.-t)*len*.62); e-=smoothstep(.60,.80,pf(u+a*.31,vec2(N*4.),3,11.))*.075*step(.35,b.x); if(e<=0.) continue; if(e>best){ best=e; hit=true; q=vec2(x,p.y-k); H=a; H2=b; E=e; T=t; X=x/w; } }
    if(!hit) continue; float rim=sat(E/.095); rim=sqrt(1.-(1.-rim)*(1.-rim)); // a thick, rounded lip
    float dome=(1.-X*X); h=(.10+.34*T+.19*dome)*rim+(H.y-.5)*.09+q.x*(H2.y-.5)*.16; h+=.050*exp(-X*X*30.)*smoothstep(.15,.6,T)*rim*step(.25,H2.x);
    float rg=E*34.+n2*5.+wb.x*5.; rg=.5+.5*sin(rg); rg=1.-pow(1.-rg,2.2); h+=(rg-.6)*.017*smoothstep(.02,.10,E)*(1.-.75*smoothstep(.16,.42,E));
    float st=pr(u+H*.37,vec2(N*7.,N*1.5),3,21.); h-=smoothstep(.45,.9,st)*.024*(.4+.6*T);
    vec2 ci; float ck=pc(p*5.+n2*.7,N*5.,31.,ci),cm=step(.46,h21(H*91.+floor(ci*3.)))*smoothstep(.02,.10,E); float cl=1.-smoothstep(0.,.07,ck); h-=cl*.020*cm;
    float sp=1.-smoothstep(.0,.030,abs(q.x-(H2.y-.5)*.3+(n2-.5)*.22)); sp*=step(.80,H.x)*smoothstep(.45,.75,T); h-=sp*.09; // now and then one has split
    float pit=smoothstep(.62,.80,pf(u,vec2(N*11.),2,41.)); h-=pit*.015; crack=smoothstep(0.,.045,E)*(1.-.45*cl*cm)*(1.-.7*sp)*(1.-.25*pit)*mix(.72,1.,rg*.6+.4); tone=H.x*.72+.14+(g-.5)*.35-(st-.4)*.22-pit*.12; warm=smoothstep(.55,.95,H2.y)*.7+.35*smoothstep(.10,.0,E)+(n2-.5)*.5; break; }
  h+=(n2-.5)*.030+(g-.5)*.020; fine=g;
#else
  // metres. Leather grain: small cells inside larger ones, with creases running through them
  vec2 w=(vec2(pf(u,vec2(9.),4,1.),pf(u,vec2(9.),4,2.))-.5)*.035; vec2 v=u+w,i1,i2; float a=pc(v*30.,30.,3.,i1),b=pc(v*78.,78.,4.,i2),c1=smoothstep(0.,.17,a),c2=smoothstep(0.,.22,b),cr=pr(v,vec2(7.,11.),4,6.),g=pf(u,vec2(150.),2,7.),n=pf(u,vec2(12.),4,9.);
  float k=smoothstep(.35,.65,n); h=(c1*(.6+.8*i1.x))*.0011+c2*.00050*(.5+i2.x)-smoothstep(.50,.92,cr)*.0021+(g-.5)*.00045+(n-.5)*.003; h-=smoothstep(.10,.0,length(fract(v*39.)-.5)-.05)*step(.62,h21(mod(floor(v*39.),39.)))*.0007; h/=HMT; crack=mix(.62,1.,c1)*mix(.80,1.,c2)*(1.-.5*smoothstep(.55,.95,cr)); tone=.5+(i1.y-.5)*.5+(g-.5)*.4-(cr-.4)*.3; warm=n; fine=g;
#endif
  oC=vec4(h,0.,0.,1.); oT=vec4(crack,sat(tone),sat(warm),sat(fine)); }
`;
const SLOPE = /*glsl*/`
precision highp float; layout(location=1) out highp vec4 oT; uniform highp sampler2D tP; uniform sampler2D tT; uniform float uK; uniform vec4 uA;
void main(){ int M=textureSize(tP,0).x-1; ivec2 I=ivec2(gl_FragCoord.xy); vec4 t=texelFetch(tT,I,0);
  #define AT(d) texelFetch(tP,(I+(d))&M,0).x
  float c=AT(ivec2(0)); vec2 g=vec2(AT(ivec2(1,0))-AT(ivec2(-1,0)),AT(ivec2(0,1))-AT(ivec2(0,-1)))*.5*uK; g*=min(1.,1.8/max(length(g),1e-5));
  float lo=0.,hi=0.; for(int k=0;k<32;k++){ float an=float(k)*2.39996,r=sqrt((float(k)+.5)/32.); vec2 o=vec2(cos(an),sin(an))*r; lo+=AT(ivec2(round(o*uA.x)))-c; hi+=AT(ivec2(round(o*uA.y)))-c; } lo/=32.; hi/=32.;
  float cav=clamp(1.-max(lo,0.)*uA.z-max(hi,0.)*uA.w,0.,1.)*mix(.25,1.,t.r),wear=clamp((-lo*1.3-hi*.8)*uA.z-.10,0.,1.);
  oC=vec4(g*.25+.5,cav,wear); oT=t; }
`;
export function bodyMaps(r) {
  const was = r.getRenderTarget(), make = (kind, N, k, near, far, a, b) => {
    const h = new THREE.WebGLRenderTarget(N, N, { count: 2, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }), o = new THREE.WebGLRenderTarget(N, N, { count: 2, type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, depthBuffer: false });
    for (const t of o.textures) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy()); }
    const m = passMat('precision highp float;\n' + NOISE + HEIGHT, { uN: { value: N } }, { KIND: kind, HMT: HM.toFixed(3) }), s = passMat(SLOPE, { tP: { value: h.textures[0] }, tT: { value: h.textures[1] }, uK: { value: k }, uA: { value: new THREE.Vector4(near, far, a, b) } }); pass(r, m, h); pass(r, s, o); h.dispose(); m.dispose(); s.dispose(); return { relief: o.textures[0], tone: o.textures[1] }; };
  // how many texels one unit of height covers: scales are measured in scales, hide in patches
  const out = { scale: make(0, 2048, 2048 / SC, 11, 42, 9, 3.6), hide: make(1, 1024, 1024, 5, 22, 95, 30) }; r.setRenderTarget(was); return out;
}
