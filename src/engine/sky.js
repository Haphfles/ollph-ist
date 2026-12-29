// HDR sky for any hour: raymarched atmosphere (Rayleigh, Mie, ozone), lit volumetric clouds. Baked progressively into half-float panoramas and cross-faded.
// rgb = radiance without the discs, a = how much of the sun, moon and stars gets through the cloud.
import * as THREE from 'three';
import { U, NOISE, passMat, pass, RT, V3 } from './core.js';
const W = 2048, H = 1024, STRIPS = 512;
const SKY = NOISE + /*glsl*/`
uniform vec3 uS,uM,uSE,uME; uniform vec2 uWind; uniform float uT,uCv,uGS,uDr;
const float PI=3.14159265,R0=6360.,R1=6420.; const vec3 bR=vec3(5.8,13.5,33.1)*1e-3,bO=vec3(.65,1.88,.085)*1e-3; const float bM=5.5e-3;
float hg(float c,float g){ float g2=g*g; return (1.-g2)/(4.*PI*pow(1.+g2-2.*g*c,1.5)); }
float sph(vec3 p,vec3 d,float r){ float b=dot(p,d),c=dot(p,p)-r*r,q=b*b-c; return q<0.?-1.:-b+sqrt(q); }
vec3 ext(float h){ return bR*exp(-h/8.)+bM*1.1*exp(-h/1.2)+bO*max(0.,1.-abs(h-25.)/15.); }
vec3 od(vec3 p,vec3 d){ float b=dot(p,d),q=b*b-dot(p,p)+R0*R0; float sh=(b<0.&&q>0.)?smoothstep(0.,900.,q)*4.:0.; float L=sph(p,d,R1); vec3 s=vec3(sh); float a=0.; for(int i=1;i<=7;i++){ float e=L*pow(float(i)/7.,2.); s+=ext(max(0.,length(p+d*(a+e)*.5)-R0))*(e-a); a=e; } return s; }
vec3 sunAt(vec3 S,float h){ return exp(-od(vec3(0,R0+h,0),S)); }
vec3 atmo(vec3 d,vec3 S,vec3 E){ vec3 p=vec3(0,R0+.15,0); d.y=max(d.y,.004); d=normalize(d); float L=sph(p,d,R1),mu=dot(d,S),pr=.0597*(1.+mu*mu),pm=hg(mu,.78)*.75+hg(mu,.2)*.25,a=0.; vec3 T=vec3(0),c=vec3(0);
  for(int i=1;i<=24;i++){ float e=L*pow(float(i)/24.,2.2),ds=e-a; vec3 q=p+d*(a+e)*.5; float h=max(0.,length(q)-R0); vec3 st=ext(h)*ds; vec3 o=od(q,S); vec3 r=bR*exp(-h/8.); float m=bM*exp(-h/1.2); c+=exp(-T-st*.5)*((r*pr+m*pm)*exp(-o)+(r+m)*.075*exp(-o*.32))*ds; T+=st; a=e; } return c*E; }
float dens(vec3 p,bool hi){ float a=(p.y-900.)/1500.; if(a<0.||a>1.) return 0.; vec3 q=p; q.xz+=uWind*uT*9.; q*=1./1050.;
  float cov=vn3(q*.35+4.)*.6+vn3(q*.9+9.)*.4; float b=vn3(q)*.5+vn3(q*2.1+1.7)*.27+vn3(q*4.3+5.)*.14; if(hi) b+=vn3(q*9.+2.)*.08+vn3(q*19.)*.045+vn3(q*39.)*.02; else b+=.07;
  float shape=smoothstep(0.,.12,a)*smoothstep(1.,.35,a); return max(0.,b*1.15+cov*.62-.945+uCv-(1.-shape)*.5)*2.6; }
void main(){
  float el=(vUv.y-.5)*PI, az=(vUv.x-.5)*2.*PI; vec3 d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az)); bool nt=uME.x>0.;
  #define AT(D) (atmo(D,uS,uSE)+(nt?atmo(D,uM,uME):vec3(0.))+vec3(.0016,.0024,.0042))
  vec3 zen=AT(vec3(0,1,0)),hor=AT(normalize(vec3(d.x,.03,d.z))),sc=sunAt(uS,1.6)*uSE,mc=nt?sunAt(uM,1.6)*uME:vec3(0); vec3 za=mix(vec3(dot(zen,vec3(.21,.72,.07))),zen,.45)*2.6; float cl=smoothstep(.0,.4,uCv);
  if(d.y<-.02){ vec3 g=mix(vec3(.085,.095,.053),vec3(.72,.76,.82),uGS)*((sc*max(0.,uS.y)+mc*max(0.,uM.y))/PI*(1.-.85*cl)*2.+za*1.2); oC=vec4(mix(hor,g,smoothstep(-.02,-.12,d.y)),0.); return; }
  vec3 sky=AT(d); float mu=dot(d,uS),mm=dot(d,uM);
  float y=max(d.y,.012); float t0=900./y,t1=min(2400./y,t0+16000.); t0=min(t0,45000.); const int NS=72; float ds=(t1-t0)/float(NS), t=t0+ds*h21(gl_FragCoord.xy); float T=1.; vec3 L=vec3(0);
  vec3 ambT=sky*.4+za*1.25, ambB=za*mix(.95,.62,cl)+hor*.12; float phase=mix(hg(mu,.8),hg(mu,-.15),.45)*1.6+.05,phm=mix(hg(mm,.8),hg(mm,-.15),.45)*1.6+.05; float cd=t1; vec3 kd=uS.y>-.06?uS:uM; if(uS.y<=-.06&&!nt) kd=vec3(0,1,0);
  for(int i=0;i<NS;i++){ vec3 p=d*t; float e=dens(p,true); if(e>.002){ cd=min(cd,t); float o=0.; float sl=55.; vec3 lp=p,kk=normalize(vec3(kd.x,max(kd.y,.10),kd.z)); for(int j=0;j<5;j++){ lp+=kk*sl; o+=dens(lp,j<2)*sl; sl*=1.75; }
      float ex=e*.011; float beer=exp(-o*.010)+.32*exp(-o*.0026)+.06*exp(-o*.0007); float pw=1.-.65*exp(-e*5.); float a=(p.y-900.)/1500.; vec3 S=(sc*phase+mc*phm)*beer*pw*2.1+mix(ambB,ambT,sat(a*1.5))*.62; float tr=exp(-ex*ds); L+=T*S*(1.-tr); T*=tr; if(T<.02) break; } t+=ds; }
  float haze=exp(-min(cd,t1)/26000.)*smoothstep(.0,.13,d.y); vec3 c=mix(sky,L+sky*T,haze); T=mix(1.,T,smoothstep(.0,.05,d.y));
  c=mix(hor*.96,c,smoothstep(-.02,.05,d.y));
  if(uDr>0.){ /* a low sun sets the sky alight: amber round it, rose further out, deep violet overhead and behind */ float w=uDr*smoothstep(.30,.12,uS.y)*smoothstep(-.14,-.02,uS.y),up=max(d.y,0.),l=dot(c,vec3(.27,.60,.13)),n=smoothstep(-.25,.95,mu)*smoothstep(.85,.02,up); float f=smoothstep(.0,.55,up); vec3 k=mix(mix(vec3(1.34,.74,.62),vec3(.60,.38,.62),f),mix(vec3(1.62,.78,.30),vec3(1.42,.66,.52),smoothstep(.02,.40,up)),n); c=mix(c,l*k*mix(mix(.80,.34,f),1.05,n),w*.88); }
  oC=vec4(min(c,vec3(400.)),T*T*T);
}`;
export class Sky {
  constructor(renderer, env) {
    this.r = renderer; this.env = env; const o = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping }, g = v => ({ value: v });
    this.rt = [0, 1, 2].map(() => RT(W, H, o)); this.un = { uT: g(0), uS: g(V3()), uM: g(V3()), uSE: g(V3()), uME: g(V3()), uCv: g(0), uGS: g(0), uDr: g(0) }; this.mat = passMat(SKY, this.un);
    this.small = RT(32, 16, { type: THREE.FloatType }); this.copy = passMat('uniform sampler2D tS; void main(){ oC=vec4(min(textureLod(tS,vUv,5.).rgb,vec3(60.)),1.); }', { tS: { value: null } });
    this.T = 0; this.order = [0, 1, 2]; this.strip = 0; this.fast = 0; this.m0 = 0; this.aim(0, 0); this.bakeAll(0); this.sh = [this.calcSH(0)]; this.aim(70, 10); this.bakeAll(1); this.sh.push(this.calcSH(1)); this.nextT = 140; this.aim(140, 20); this.bind(0);
  }
  aim(T, ahead) { const u = this.un, s = this.env.at(this.env.goal + ahead * this.env.rate); u.uT.value = T; u.uS.value.copy(s.sun); u.uM.value.copy(s.moon); u.uSE.value.copy(s.sunE); u.uME.value.copy(s.moonE); u.uCv.value = this.env.want.cv; u.uGS.value = this.env.want.cover; u.uDr.value = this.env.drama || 0; }
  strips(rt, a, b) { rt.scissorTest = true; rt.scissor.set(0, a, W, b - a); rt.viewport.set(0, 0, W, H); pass(this.r, this.mat, rt); }
  bakeAll(i) { const rt = this.rt[i]; rt.texture.generateMipmaps = false; for (let y = 0; y < H; y += 64) { if (y + 64 >= H) rt.texture.generateMipmaps = true; this.strips(rt, y, y + 64); this.r.getContext().flush(); } }
  // the hour or the weather was changed by hand: finish the current blend, then rush two fresh skies through
  jump() { if (this.fast) { this.again = true; return; } this.m0 = this.m; this.strip = 0; this.fast = 2; this.aim(this.nextT, 0); }
  calcSH(i) {
    this.copy.uniforms.tS.value = this.rt[i].texture; pass(this.r, this.copy, this.small); const b = new Float32Array(32 * 16 * 4); this.r.readRenderTargetPixels(this.small, 0, 0, 32, 16, b);
    const sh = Array.from({ length: 9 }, () => V3());
    for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) { const el = ((y + .5) / 16 - .5) * Math.PI, az = ((x + .5) / 32 - .5) * 2 * Math.PI, dx = Math.cos(el) * Math.cos(az), dy = Math.sin(el), dz = Math.cos(el) * Math.sin(az), w = Math.cos(el) * (Math.PI / 16) * (2 * Math.PI / 32), o = (y * 32 + x) * 4, c = V3(b[o], b[o + 1], b[o + 2]);
      const Y = [.282095, .488603 * dy, .488603 * dz, .488603 * dx, 1.092548 * dx * dy, 1.092548 * dy * dz, .315392 * (3 * dz * dz - 1), 1.092548 * dx * dz, .546274 * (dx * dx - dy * dy)], A = [3.1416, 2.0944, 2.0944, 2.0944, .7854, .7854, .7854, .7854, .7854]; for (let k = 0; k < 9; k++) sh[k].addScaledVector(c, Y[k] * A[k] * w); }
    sh.rad = b; return sh;
  }
  // brightness of the sky towards one direction, from the last small copy of each sky
  look(i, d, out) { const x = Math.min(31, Math.floor((Math.atan2(d.z, d.x) / 6.2831853 + .5) * 32)), y = Math.min(15, Math.floor((Math.asin(d.y) / Math.PI + .5) * 16)), o = (y * 32 + x) * 4, a = this.sh[0].rad, b = this.sh[1].rad, m = this.m; return out.set(a[o] + (b[o] - a[o]) * m, a[o + 1] + (b[o + 1] - a[o + 1]) * m, a[o + 2] + (b[o + 2] - a[o + 2]) * m); }
  bind(m) { this.m = m; const [a, b] = this.order; U.uSkyA.value = this.rt[a].texture; U.uSkyB.value = this.rt[b].texture; U.uSkyMix.value = m; const A = this.sh[0], B = this.sh[1]; for (let k = 0; k < 9; k++) U.uSH.value[k].lerpVectors(A[k], B[k], m); }
  update() { // one thin strip per frame: volumetric clouds for almost nothing
    const n = this.fast ? 10 : 1, c = this.order[2], rt = this.rt[c], h = H / STRIPS, a = this.strip, b = Math.min(STRIPS, a + n), last = b === STRIPS; rt.texture.generateMipmaps = last; this.strips(rt, a * h, b * h);
    if (last) { const s = this.calcSH(c); this.sh = [this.sh[1], s]; this.order = [this.order[1], c, this.order[0]]; this.strip = 0; this.m0 = 0; this.nextT += this.fast ? 6 : 70; if (this.fast) this.fast--; if (this.again) { this.again = false; this.fast = 2; } this.aim(this.nextT, this.fast ? 0 : 17); } else this.strip = b;
    this.bind(this.m0 + (1 - this.m0) * this.strip / STRIPS);
  }
}
