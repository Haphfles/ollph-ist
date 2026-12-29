// Ways of filming the same world. L steps through them, ?look=storm starts with one, and otherwise every start brings a different one. A look sets how hard the light falls, how the lens behaves and how the print is graded.
import * as THREE from 'three';
import { U, LITE, NOISE, passMat, pass, RT, V3, lerp, clamp, sstep } from '../engine/core.js';
import { ORG } from '../world/isle.js';
// amb: how much the open sky fills the shadows. sun: strength and colour of direct light. cloud: more or less broken cloud. floor: light left under a cloud. haze, ev (stops), fov (degrees)
// film: [saturation, contrast, vignette, grain]. lens: [halation, streaks, picture shape or 0, silver kept in the print]. lo, hi: tint of shadows and lights. base: how much of the everyday grade stays
// old: a worn cinema lens and real film, 0 to 1 each: [how far straight lines bend, colour fringes, smears and dust on the glass, grain, specks and faded blacks]
export const LOOKS = {
  natural: { label: 'Natural', amb: .84, sun: [1.12, 1.09, 1.02], cloud: .08, floor: .17, haze: .85, ev: .16, fov: 0, film: [1.07, 1.03, .08, 0], lens: [.10, 0, 0, 0], lo: [0, 0, 0], hi: [0, 0, 0], base: 1 },
  epic: { label: 'Epic', amb: .50, sun: [1.42, 1.18, .92], cloud: .20, floor: .07, haze: 1.5, ev: .10, fov: 1, film: [1.10, 1.09, .34, .004], lens: [.52, 1.0, 2.2, .10], lo: [-.020, .006, .026], hi: [.034, .012, -.036], base: .7, old: [1, 1, 1, 1] },
  storm: { label: 'Storm light', amb: .42, sun: [1.30, 1.27, 1.22], cloud: .56, floor: .035, haze: 2.1, ev: 0, fov: -4, film: [.86, 1.14, .34, .008], lens: [.14, .25, 2.0, .20], lo: [-.016, .004, .022], hi: [.004, .006, .002], base: .5 },
  paint: { label: 'Oil painting', amb: .62, sun: [1.34, 1.18, .96], cloud: .18, floor: .08, haze: 1.2, ev: .12, fov: -3, film: [1.06, 1.02, 0, 0], lens: [.35, 0, 0, 0], lo: [0, 0, 0], hi: [0, 0, 0], base: .3, paint: true },
};
for (const k in LOOKS) LOOKS[k].old ||= [0, 0, 0, 0];
const KEYS = Object.keys(LOOKS), store = { get: () => { try { return localStorage.getItem('dragonfire-look'); } catch { return null; } }, set: k => { try { localStorage.setItem('dragonfire-look', k); } catch { } } };
const S = 512, W = 16384; // the cloud shadows: dots, and metres across
export class Looks {
  constructor(r, post, ask) {
    this.r = r; this.post = post; const g = v => ({ value: v }); this.k = LOOKS[ask] ? ask : this.other(store.get()); this.fixed = !!LOOKS[ask]; store.set(this.k); const L = this.L; this.now = { amb: L.amb, cloud: L.cloud, floor: L.floor, haze: L.haze, ev: L.ev, fov: L.fov, base: L.base, sun: [...L.sun], film: [...L.film], lens: [...L.lens], lo: [...L.lo], hi: [...L.hi], old: [...L.old] };
    this.cu = { uAt: g(new THREE.Vector2()), uTh: g(.6) }; this.cm = passMat(NOISE + 'uniform vec2 uAt,uWind; uniform float uTh; void main(){ vec2 p=(uAt+vUv*' + W + '.)/1300.+uWind*uTime*.004+vec2(3.1,8.4); p+=.10*(vec2(vq(p*3.1),vq(p*3.1+9.))-.5); float n=fbm2(p)*.93+(vq(p*13.)-.5)*.055+(vq(p*27.)-.5)*.03; oC=vec4(smoothstep(uTh+.055,uTh-.055,n)); }', this.cu); this.crt = RT(S, S, { type: THREE.UnsignedByteType }); U.tCld.value = this.crt.texture; this.n = 0; this.c = new THREE.Vector2();
    this.show = this.open = 0; this.oil = null; this.say = () => { };
  }
  get L() { return LOOKS[this.k]; }
  // a different one from last time, whichever comes up
  other(k) { const A = KEYS.filter(q => q !== k); return A[Math.floor(Math.random() * A.length)]; }
  // starting again: a new look, unless the player has chosen one
  shuffle() { if (!this.fixed) this.set(this.other(this.k)); }
  set(k) { if (!LOOKS[k] || k === this.k) return; this.k = k; store.set(k); this.post.reset = 1; if (this.L.paint) this.oil?.fresh(); this.say(this.L.label); }
  next() { this.fixed = true; this.set(KEYS[(KEYS.indexOf(this.k) + 1) % KEYS.length]); }
  update(dt, eye, cv) { // before the picture is drawn: ease from one way of filming to the next, and keep the cloud map under him
    const t = 1 - Math.exp(-dt * 5), N = this.now, L = this.L; for (const k in N) if (Array.isArray(N[k])) N[k] = N[k].map((v, i) => lerp(v, L[k][i], t)); else N[k] = lerp(N[k], L[k], t);
    /* the opening shot is lit like a poster: a harder, warmer sun, deeper shadows, a little less exposure */ const d = sstep(.035, .07, N.floor) /* storm light is dark enough already */, o = this.open = lerp(this.open, this.show, 1 - Math.exp(-dt * 1.2)); U.uSunCol.value.multiply(V3(...N.sun)).multiply(V3(1 + .45 * o, 1 + .22 * o, 1 - .05 * o)); U.uHaze.value *= N.haze; U.uShK.value = N.floor; const u = this.post.u; u.uFilm.value.fromArray(N.film); u.uLensK.value.fromArray(N.lens); if (!L.lens[2]) u.uLensK.value.z = 0; else u.uLensK.value.z = L.lens[2]; u.uOld.value.fromArray(N.old); u.uLo.value.fromArray(N.lo); u.uHi.value.fromArray(N.hi); u.uBase.value = N.base; u.uExpo.value = 2 ** (N.ev - .42 * o * d); u.uFilm.value.x += .10 * o; u.uFilm.value.y += .06 * o; u.uFilm.value.z += .14 * o;
    const q = W / S, x = Math.round((eye.x + ORG.x) / q) * q - W / 2, z = Math.round((eye.z + ORG.z) / q) * q - W / 2; if (this.n++ % 6 === 0 || Math.hypot(x - this.c.x, z - this.c.y) > 600) { this.c.set(x, z); this.cu.uAt.value.set(x, z); this.cu.uTh.value = .655 - .35 * (Math.max(cv, -.05) * .8 + N.cloud); pass(this.r, this.cm, this.crt); } U.uCld.value.set(this.c.x - ORG.x, this.c.y - ORG.z, 1 / W);
  }
  sky() { for (const c of U.uSH.value) c.multiplyScalar(this.now.amb * (1 - .34 * this.open * sstep(.035, .07, this.now.floor))); } // after the sky has laid out its light for this frame
  mood(o) { const n = U.uNight.value, low = 1 - sstep(.05, .42, U.uSunDir.value.y), rain = U.uRain.value, burn = this.post.u.uFire.value; blend(o, 'calm', 1); blend(o, 'noon', sstep(.42, .75, U.uSunDir.value.y) * .5); blend(o, 'gold', low * (1 - n) * .5); blend(o, 'snow', U.uSnow.value * (1 - n)); blend(o, 'night', n); blend(o, 'gather', sstep(.05, .3, U.uCv.value) * (1 - n * .6)); blend(o, 'storm', rain * (1 - n * .25)); blend(o, 'burn', clamp(burn) * .55); }
}
// ---- the oil painting, brought over from Godless. Two small passes find which way every shape runs, then three brushes, big to small, go over a soft base.
// A stroke takes one colour from the middle of itself, and gives way where it would ruin something that matters.
const PAL = { // shadow, middle, light, broken colour, [how far to go, contrast, saturation, exposure]
  calm: [[.10, .17, .16], [.50, .47, .27], [1, .88, .62], [.30, .52, .48], [.36, .24, 1.16, 1.08]], gather: [[.09, .13, .17], [.40, .45, .34], [.90, .90, .60], [.66, .48, .20], [.50, .34, 1.14, 1.20]], storm: [[.025, .075, .19], [.13, .33, .47], [.74, .88, .88], [.10, .50, .48], [.50, .40, 1.16, 1.35]], gold: [[.13, .11, .22], [.80, .46, .20], [1, .85, .50], [.60, .24, .50], [.46, .36, 1.26, 1.14]],
  night: [[.020, .035, .105], [.15, .21, .40], [1, .84, .60], [.12, .34, .44], [.48, .18, 1.10, 1.42]], burn: [[.07, .03, .05], [.62, .20, .07], [1, .72, .32], [.10, .28, .36], [.48, .46, 1.14, .92]], noon: [[.16, .09, .12], [.74, .52, .22], [1, .95, .74], [.24, .40, .52], [.40, .36, 1.16, 1.06]], snow: [[.055, .085, .17], [.33, .42, .56], [.93, .93, .90], [.62, .42, .40], [.42, .42, 1.10, .92]],
}, t4 = new THREE.Vector4(), blend = (o, k, w) => { if (w > .004) PAL[k].forEach((p, j) => o[j].lerp(t4.set(p[0], p[1], p[2], p[3] || 0), Math.min(1, w))); };
const LM = 'float lm(vec3 c){ return dot(c,vec3(.27,.60,.13)); } ', HN = 'float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } float pn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1.,0.)),f.x),mix(hh(i+vec2(0.,1.)),hh(i+1.),f.x),f.y); } ';
const GR = `uniform vec4 uPl[5]; vec3 grade(vec3 k){ float l=lm(k); vec3 r=l<.34?mix(uPl[0].rgb,uPl[1].rgb,smoothstep(0.,.34,l)):mix(uPl[1].rgb,uPl[2].rgb,smoothstep(.34,.86,l)); vec3 rc=r*(l+.012)/max(.02,lm(r)); float mx=max(k.r,max(k.g,k.b)),mn=min(k.r,min(k.g,k.b)),st=(mx-mn)/max(mx,.02);
  float gr=smoothstep(.0,.10,k.g-max(k.r,k.b)*.98); k=mix(k,vec3(lm(k))*vec3(1.02,1.02,.80),gr*.42);
  float wp=sign(uPl[1].r-uPl[1].b),wk=(k.r-k.b)/max(mx,.02); float own=max(smoothstep(.08,.34,-wp*wk)*smoothstep(.03,.12,mx),smoothstep(.45,.75,st)*smoothstep(.22,.55,k.r)*.8); k=mix(k,rc,uPl[4].x*(1.-own*.88)); k=mix(k,max(vec3(0.),mix(vec3(lm(k)),k,1.55)),own*.6); k*=uPl[4].w; vec3 c=min(k,vec3(1.)); k=mix(k,c*c*(3.-2.*c)+max(k-1.,vec3(0.)),uPl[4].y); l=lm(k); k=max(vec3(0.),mix(vec3(l),k,uPl[4].z)); return k+uPl[0].rgb*.11*pow(1.-clamp(l,0.,1.),6.); }
`;
export class Oil {
  constructor(r, post, looks) {
    this.r = r; this.post = post; this.k = looks; const g = v => ({ value: v }), u = this.u = { t: g(null), tSm: g(null), tDir: g(null), tHis: g(null), tP: g(null), tDepth: post.u.tDepth, uZ: g(new THREE.Vector2()), uW: g(new THREE.Vector2()), uS: g(new THREE.Vector2()), uM: g(new THREE.Vector2()), uN: g(1), uPl: g(PAL.calm.map(() => new THREE.Vector4())) }; this.first = 1; this.last = null;
    const M = s => passMat(s, u); this.mSm = M('uniform sampler2D t; uniform vec2 uW; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++) c+=min(textureLod(t,vUv+(vec2(float(i&1),float(i>>1))-.5)*uW*.5,0.).rgb,vec3(1.3)); oC=vec4(c*.25,1.); }');
    this.mDir = M(HN + `uniform sampler2D tSm; uniform vec2 uW,uS; float L(vec2 u){ return sqrt(max(0.,dot(textureLod(tSm,u,0.).rgb,vec3(.27,.60,.13)))); } void main(){ vec3 J=vec3(0.); for(int i=0;i<9;i++){ vec2 o=vec2(float(i%3)-1.,float(i/3)-1.)*2.1,u=vUv+o*uW; float gx=L(u+vec2(uW.x,0.))-L(u-vec2(uW.x,0.)),gy=L(u+vec2(0.,uW.y))-L(u-vec2(0.,uW.y)); J+=vec3(gx*gx,gy*gy,gx*gy); } J/=9.; float e=J.x+J.y; vec2 g=vUv*900.*vec2(uW.y/uW.x,1.)-uS; float n=(pn(g*.0045+3.)-.5)*3.4+(pn(g*.013)-.5)*1.1; vec2 q=vec2(-(J.x-J.y),-2.*J.z)+vec2(cos(n),sin(n))*.00006; oC=vec4(normalize(q+1e-9),sqrt(e),1.); }`);
    this.mPaint = M(LM + HN + GR + `uniform sampler2D t,tSm,tDir,tDepth,tHis; uniform vec2 uS,uM,uZ; uniform float uN;
      vec2 h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
      vec2 px; float sc; /* distances were measured before the lens bent the picture, so bend the question the same way */ vec2 lw(vec2 u){ vec2 a=vec2(px.y/px.x,1.),p=u*2.-1.; float r=max(length(p*a)/length(a),1e-3); return p*tan(r*.8)/(1.02963856*r)*.5+.5; } float dz(vec2 u){ u=lw(u); return uZ.y/(textureLod(tDepth,u,0.).r*2.-1.+uZ.x)*14.; }
      // which way the paint runs here: along the shape, or in slow sweeps where nothing is happening
      vec2 dir(vec2 u){ vec2 q=textureLod(tDir,u,0.).xy; return normalize(q.x>0.?vec2(1.001+q.x,q.y):vec2(q.y,1.001-q.x)); }
      float bris(vec2 q,float k){ return pn(vec2(q.x*2.2+k*50.,q.y*3.6+k*70.))*.70+pn(vec2(q.x*4.+k*20.,q.y*8.5+9.))*.30; }
      // one brush. Of the strokes that reach this point, the one laid last wins
      vec4 brush(vec2 g,float s,float fat,float seed,out float ht,out vec2 id,out vec2 at){ vec2 b=floor(g/s),bc=vec2(0.),bq=vec2(0.),bd=vec2(1.,0.); float top=-1.,bw=1.,l2=s*s*1.35; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 k=b+vec2(float(i),float(j)),r=h2(k+seed),c=(k+.5+(r-.5)*.85)*s; float pr=hh(k*1.7+seed+5.); if(pr<=top) continue; vec2 cu=(c+uS)*sc*px; vec2 e=g-c; if(dot(e,e)>l2) continue; vec2 d=dir(cu); float bend=(r.x-.5)*.5/s; vec2 q=vec2(dot(e,d),dot(e,vec2(-d.y,d.x))); q.y+=q.x*q.x*bend; float w=s*fat*(.75+.5*r.y),l=s*(.86+.22*r.x); if(abs(q.y)<w&&abs(q.x)<l){ float fr=pn(vec2(q.y*(7./w),pr*91.))*.42; if(abs(q.x)>l*(1.-fr*step(0.,q.x)-.12*fr)) continue; top=pr; bc=c; bq=vec2(q.x/l,q.y/w); id=k; bd=d; bw=w; } }
        if(top<0.){ ht=0.; at=vUv; id=vec2(0.); return vec4(0.); } at=(bc+uS)*sc*px; float ly=dot(vec2(-.6,.8),vec2(-bd.y,bd.x)),lx=dot(vec2(-.6,.8),bd),br=bris(bq,top); ht=(br-bris(bq-vec2(0.,ly*1.5/bw),top))*1.15+(smoothstep(.45,.92,bq.y)-smoothstep(.45,.92,-bq.y))*ly*.11+smoothstep(.6,.95,bq.x)*lx*.10; ht*=min(1.,s/13.); float dry=smoothstep(.25,1.,bq.x)*smoothstep(.62,.30,br); return vec4(textureLod(tSm,at,0.).rgb,1.-dry*.85); }
      void main(){ px=1./vec2(textureSize(t,0)); sc=1./(px.y*900.); vec2 f=vUv/(px*sc),g=f-uS; vec3 c0=min(textureLod(t,vUv,0.).rgb,vec3(1.4));
        vec2 d=dir(vUv); mat2 M=mat2(d.x,d.y,-d.y,d.x); float R=2.1*sc; vec3 S=vec3(0.); float Wt=0.; for(int q=0;q<4;q++){ vec2 sg=vec2(q==0||q==3?1.:-1.,q<2?1.:-1.); vec3 m=vec3(0.),w2=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(float(i&1),float(i>>1))*.62+.22; vec3 c=min(textureLod(t,vUv+M*(o*sg*vec2(2.2,.8))*R*px,0.).rgb,vec3(1.4)); m+=c; w2+=c*c; } m*=.25; w2=abs(w2*.25-m*m); float w=1./(1.+pow((w2.r+w2.g+w2.b)*900.,3.)); S+=m*w; Wt+=w; } vec3 k=S/Wt;
        float dl=lm(c0)-lm(k); k+=(c0-k)*clamp(smoothstep(.03,.12,dl)*.85+smoothstep(.05,.16,-dl)*.5,0.,1.);
        vec3 base=k; float H=0.,h1,det=textureLod(tDir,vUv,0.).z; vec2 id,at; float z0=dz(vUv); vec3 tint=vec3(1.); float bk=0.;
        for(int n=0;n<3;n++){ float s=n==0?28.:n==1?14.5:7.5; vec4 p=brush(g+float(n)*vec2(13.,7.),s,n==0?.34:n==1?.30:.28,float(n)*17.+3.,h1,id,at);
          float zz=abs(dz(at)/z0-1.); p.a*=1.-smoothstep(.07,.13,zz)*smoothstep(900.,300.,z0); float r=hh(id*2.3+float(n)*7.); float keep=n==0?1.:n==1?step(r,.50+2.*det):step(r,.16+3.4*det);
          vec3 df=abs(sqrt(p.rgb+.0004)-sqrt(base+.0004)); float far=max(df.r,max(df.g,df.b)),tol=n==0?.13:n==1?.105:.085; tol*=mix(.55,1.,smoothstep(.10,.55,sqrt(lm(base)))); float al=p.a*keep*(1.-smoothstep(tol*.45,tol*1.1,far)); if(al>0.){ vec2 z=h2(id+float(n)*31.); k=mix(k,p.rgb,al); tint=mix(tint,vec3(1.)+(z.x-.5)*(n==0?.24:.20)+(z.y-.5)*vec3(.13,.0,-.13),al); bk=mix(bk,step(.90,z.y)*(.5+.5*z.x),al); H=mix(H,h1,al); } }
        { float a=0.; for(int i=0;i<5;i++){ float an=float(i)*1.2566+.4; a+=smoothstep(1.10,1.45,dz(vUv+vec2(cos(an),sin(an))*6.*sc*px)/z0); } k*=1.-a*.2*.62*smoothstep(1400.,300.,z0); }
        k=grade(k*tint); float l=lm(k); k=mix(k,uPl[3].rgb*l/max(.05,lm(uPl[3].rgb)),bk*.24*smoothstep(.02,.12,l)*(1.-smoothstep(.75,1.,l)));
        float rl=clamp(H,-.20,.26); k*=1.+rl*(.35+.65*smoothstep(.02,.25,l)); k+=max(0.,rl-.06)*.16*smoothstep(.03,.3,l);
        // what the paint adds to the picture. It is remembered, and new strokes fade in over old ones
        vec4 o=vec4(k-grade(c0),lm(c0)),hs=textureLod(tHis,vUv-uM*sc*px,0.); float an=max(uN,.34+.66*smoothstep(.05,.16,abs(hs.a-o.a))); oC=mix(hs,o,an); oC.a=o.a; }`);
    this.mOut = M(LM + GR + 'uniform sampler2D t,tP; void main(){ vec2 px=1./vec2(textureSize(t,0)); float sc=1./(px.y*900.); vec2 f=gl_FragCoord.xy/sc,c=vUv-.5; vec3 k=max(vec3(0.),grade(min(textureLod(t,vUv,0.).rgb,vec3(1.4)))+textureLod(tP,vUv,0.).rgb*1.28); k*=1.+sin(f.x*1.7)*sin(f.y*1.7)*.018; k*=1.-.38*smoothstep(.16,.72,dot(c,c)*1.5); oC=vec4(pow(clamp(k,0.,1.),vec3(1./2.2)),1.); }');
  }
  fresh() { this.first = 1; }
  size(w, h) { if (this.w === w && this.h === h) return; for (const t of this.all || []) t.dispose(); this.w = w; this.h = h; const e = (k, o) => RT(Math.max(4, Math.round(w * k)), Math.max(4, Math.round(h * k)), o); this.src = e(1); this.sm = e(.25); this.di = e(.25); const k = LITE ? .5 : .62; this.hs = [e(k), e(k)]; this.all = [this.src, this.sm, this.di, ...this.hs]; this.u.uW.value.set(1 / this.sm.width, 1 / this.sm.height); this.first = 1; }
  target() { const c = this.r.domElement; this.size(c.width, c.height); return this.src; }
  draw(cam) {
    const u = this.u, P = cam.projectionMatrix.elements, r = this.r, e = new THREE.Euler().setFromRotationMatrix(cam.matrixWorld, 'YXZ'), F = 450 * P[5], S = u.uS.value, wr = a => a - 2 * Math.PI * Math.round(a / 2 / Math.PI); u.uZ.value.set(P[10], P[14]); u.t.value = this.src.texture; u.uM.value.set(0, 0);
    // the canvas turns with the dragon's head, so strokes stay on things and don't slide over them
    if (this.last) { const dx = clamp(wr(e.y - this.last.y) * F, -120, 120), dy = clamp(-(e.x - this.last.x) * F, -120, 120); S.x += dx; S.y += dy; u.uM.value.set(dx, dy); if (Math.abs(S.x) > 2e4 || Math.abs(S.y) > 2e4) { S.set(0, 0); this.first = 1; } } this.last = e;
    this.k.mood(u.uPl.value); pass(r, this.mSm, this.sm); u.tSm.value = this.sm.texture; pass(r, this.mDir, this.di); u.tDir.value = this.di.texture; u.uN.value = this.first; this.first = 0; u.tHis.value = this.hs[0].texture; pass(r, this.mPaint, this.hs[1]); u.tP.value = this.hs[1].texture; this.hs.reverse(); pass(r, this.mOut, null);
  }
}
