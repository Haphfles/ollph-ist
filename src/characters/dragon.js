// A dragon to ride. The mesh is built by tools/dragon.py; every bit of surface below is worked out, nothing is painted. Occlusion is stored per vertex; the face and the body have detail maps that dragon-face.js and dragon-skin.js work out on the graphics card at load.
// The skin reads the resting shape (vL), so scales stay put on the animal once it is rigged: add SKIN and bones as for the horse.
import * as THREE from 'three';
import { V3, makeMat, add, U, probeU } from '../engine/core.js'; import { Probe } from '../engine/light.js'; import { faceMaps } from './dragon-face.js'; import { bodyMaps, SC, HM } from './dragon-skin.js';
const D = {};
// The file lists the first triangle of every quad, then the second of every quad. Drawn like that the card works the same vertices out again and again,
// so put quads that share corners next to each other (Tipsify: finish the fan round one vertex, move on to a neighbour still in the card's cache). Same triangles, same picture.
function tidy(ix, C = 20) {
  const n = ix.length / 6, Q = new Uint32Array(n * 4); let nv = 0; for (let i = 0; i < n; i++) { const t = [ix[i * 3], ix[i * 3 + 1], ix[i * 3 + 2]], a = i * 3 + n * 3; let d = t[0]; for (let k = 0; k < 3; k++) if (!t.includes(ix[a + k])) d = ix[a + k]; Q.set([...t, d], i * 4); nv = Math.max(nv, ...t, d); } nv++;
  const at = new Uint32Array(nv + 1); for (const v of Q) at[v + 1]++; for (let v = 0; v < nv; v++) at[v + 1] += at[v]; const adj = new Uint32Array(Q.length), fill = at.slice(), live = new Int32Array(nv); for (let i = 0; i < Q.length; i++) { adj[fill[Q[i]]++] = i >> 2; live[Q[i]]++; }
  const seen = new Int32Array(nv).fill(-1e6), done = new Uint8Array(n), out = new Uint32Array(ix.length), old = []; let time = 0, o = 0, next = 0, f = 0;
  while (f >= 0) { const near = []; for (let j = at[f]; j < at[f + 1]; j++) { const q = adj[j]; if (done[q]) continue; done[q] = 1; for (let k = 0; k < 4; k++) { const v = Q[q * 4 + k]; near.push(v); old.push(v); live[v]--; if (time - seen[v] > C) seen[v] = time++; } for (let k = 0; k < 3; k++) { out[o + k] = ix[q * 3 + k]; out[o + 3 + k] = ix[(q + n) * 3 + k]; } o += 6; }
    f = -1; let best = -1; for (const v of near) if (live[v] > 0) { const p = time - seen[v] + 2 * live[v] <= C ? time - seen[v] : 0; if (p > best) { best = p; f = v; } } while (f < 0 && old.length) { const v = old.pop(); if (live[v] > 0) f = v; } while (f < 0 && next < nv) { if (live[next] > 0) f = next; next++; } }
  return out;
}
export async function loadDragon(renderer, url = './assets/dragon.bin') {
  if (D.meta) return D; const buf = await fetch(url).then(r => { if (!r.ok) throw Error('dragon.bin'); return r.arrayBuffer(); }), n = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), T = { f4: Float32Array, i2: Int16Array, u1: Uint8Array, u4: Uint32Array };
  const A = k => { const [o, t, c] = meta.arrays[k]; return new T[t](buf, 4 + n + o, c); }, geo = (k, ix = k + '_idx') => { const g = new THREE.BufferGeometry(), at = (n, a, s, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, s, norm)); at('position', A(k + '_pos'), 3); at('normal', A(k + '_nrm'), 4, true); at('aUV', A(k + '_uv'), 2); at('aCol', A(k + '_col'), 4, true); at('aMat', Float32Array.from(A(k + '_mat')), 1); g.setIndex(new THREE.BufferAttribute(A(ix), 1)); g.userData.rig = A(k + '_rig'); return g; };
  D.meta = meta; D.geo = [{ skin: geo('skin'), shell: geo('shell') }, { skin: geo('lod1'), shell: geo('shell', 'shell1_idx') }]; D.face = faceMaps(renderer, D.geo[0].skin, meta); D.body = bodyMaps(renderer); for (const l of D.geo) for (const g of [l.skin, l.shell]) g.setIndex(new THREE.BufferAttribute(tidy(g.index.array), 1)); return D;
}
export const COMMON = /*glsl*/`
#define HIDE ${HM.toFixed(3)}
#define SCN ${SC}.
uniform float uSSS; uniform vec3 uWrist,uEyeC,uHO,uHF; uniform vec2 uFaceU; uniform sampler2D uFaceG,uFaceT,tScG,tScT,tHiG,tHiT;
vec3 X1,X2; float PX; // object-space step across one pixel, and its size in metres
void setup(){ X1=dFdx(vL); X2=dFdy(vL); PX=max(length(X1),length(X2)); }
// gradient of a surface coordinate, in object space
vec3 gradOf(float a,float b){ vec3 p2=cross(X2,gLN),p1=cross(gLN,X1); float d=dot(X1,p2); return (p2*a+p1*b)/(abs(d)<1e-13?1e-13:d); }
// a slope given in object space, carried onto the surface however it has been moved, turned or skinned
vec3 relief(vec3 G,vec3 N){ vec3 sx=dFdx(vW),sy=dFdy(vW),a=cross(sy,N),b=cross(N,sx); float d=dot(sx,a); vec3 g=(a*dot(G,X1)+b*dot(G,X2))*sign(d)/max(abs(d),1e-13); float l=length(g); return normalize(N-g*min(1.,1.5/max(l,1e-4))); }
// Bare hide from its map, laid on from the three sides. Returns slope in object space; cw = crevices, wear, tone, fine shade
vec3 hide(vec3 p,vec3 n,out vec4 cw){ vec3 b=abs(n); b=max(b-.22,0.); b*=b; b/=b.x+b.y+b.z; p/=HIDE; vec3 dx=X1/HIDE,dy=X2/HIDE,g=vec3(0); cw=vec4(0);
  if(b.x>.02){ vec4 a=textureGrad(tHiG,p.yz,dx.yz,dy.yz),t=textureGrad(tHiT,p.yz,dx.yz,dy.yz); g.yz+=b.x*(a.xy-.5)*4.; cw+=b.x*vec4(a.zw,t.yw); }
  if(b.y>.02){ vec4 a=textureGrad(tHiG,p.xz+.37,dx.xz,dy.xz),t=textureGrad(tHiT,p.xz+.37,dx.xz,dy.xz); g.xz+=b.y*(a.xy-.5)*4.; cw+=b.y*vec4(a.zw,t.yw); }
  if(b.z>.02){ vec4 a=textureGrad(tHiG,p.xy+.71,dx.xy,dy.xy),t=textureGrad(tHiT,p.xy+.71,dx.xy,dy.xy); g.xy+=b.z*(a.xy-.5)*4.; cw+=b.z*vec4(a.zw,t.yw); } return g; }
// Pebbled scales anywhere in space: distance to the nearest wall between two, with its slope. S = towards the middle of this one, id = its numbers
float pebble(vec3 p,out vec3 g,out vec3 S,out vec4 id){ vec3 q=p-.5,i=floor(q); float a=9.,b=9.; vec3 A=vec3(0),B=vec3(0); id=vec4(0); for(int n=0;n<8;n++){ vec3 c=i+vec3(n&1,n>>1&1,n>>2); vec2 h=h22(c.xy+c.z*17.17),k=h22(c.zx+c.y*31.7+5.); vec3 d=p-c-.5-(vec3(h,k.x)-.5)*.72; float l=dot(d,d); if(l<a){ b=a; B=A; a=l; A=d; id=vec4(h,k); } else if(l<b){ b=l; B=d; } } vec3 w=B-A; float L=max(length(w),1e-4); g=w/L; S=A; return (b-a)*.5/L; }
// ---- light under the skin
// Red travels furthest. On a curved body that bends light round the edge of shadow by an angle of distance / radius; the relief is blurred by the same amount, so red sees the smoothest skin.
vec3 lapped(vec3 nl,vec3 s){ return .5*(nl+sqrt(nl*nl+s*s))/(.5*(1.+sqrt(1.+s*s))); }
vec3 under(vec3 alb,vec3 N,vec3 gn,vec3 reach,float thinness,vec3 blood,float ao){
  if(uSSS<=0.) return vec3(0);
  float bend=length(fwidth(gn))/max(length(fwidth(vW)),1e-6); vec3 s=clamp(reach*min(bend,14.),.02,.75); vec3 k=clamp(vec3(.80,.45,.25)+s*.4,0.,.95);
  vec3 L=uSunDir; vec3 nl=vec3(dot(normalize(mix(N,gn,k.r)),L),dot(normalize(mix(N,gn,k.g)),L),dot(normalize(mix(N,gn,k.b)),L)); float hard=sat(dot(N,L)),sh=shadow(vW,gn);
  vec3 soft=pow(vec3(sh),vec3(.55,.90,1.10)); vec3 sun=uSunCol*cloudSh(vW.xz); vec3 c=max(lapped(nl,s)*soft-hard*sh,vec3(-.30*hard*sh))*alb*(.35+.65*ao); // never takes away most of the red, or steep rims facing the sun turn blue
  // straight through: Beer-Lambert over the slab, seen from the dark side
  if(thinness>.02){ float back=sat(-dot(gn,L)*.75+.25),through=back>0.?shadow(vW+L*.09,L):0.; vec3 V=normalize(uCamPos-vW); float f=.55+1.3*pow(sat(dot(V,-L)),4.); c+=blood*thinness*back*through*f; }
  return uSSS*c*sun/PI; }
`;
const SKIN = /*glsl*/`
  setup(); vec3 P=vL; vec3 Q=vec3(abs(P.x),P.yz); float ao=vCol.r,mouth=smoothstep(.62,.92,vCol.g),belly=sat(vCol.g*2.)*(1.-smoothstep(.55,.7,vCol.g)),web=smoothstep(.42,.80,vCol.b),chart=vCol.a*(1.-web); vec3 G=vec3(0); float cav=1.,idc=.5,edge=0.,warm=0.;
  vec4 big=fbmd(P*1.35+7.,PX*1.35,4,.55),mid=fbmd(P*7.,PX*7.,4,.55); float bare=(1.-web)*(1.-mouth);
  vec4 hi; vec3 hG=hide(P,gLN,hi); float fold=0.;
  // Where one kind of scale gives way to another the taller one wins, so they knit together instead of showing through each other
  float wBelly=smoothstep(.44,.56,belly+(mid.x-.5)*.18)*step(.01,chart),wc=smoothstep(.06,.94,chart+((mid.x-.5)*.75+(big.x-.5)*.35)*smoothstep(0.,.3,chart)*smoothstep(1.,.7,chart))*(1.-web);
  // overlapping scales along the body and limbs, from their map
  if(wc*bare>.01&&wBelly<.99){ vec2 dX=vec2(dFdx(vUV.y),-dFdx(vUV.x)*.86)*3./SCN,dY=vec2(dFdy(vUV.y),-dFdy(vUV.x)*.86)*3./SCN; vec3 gu=gradOf(dFdx(vUV.x),dFdy(vUV.x)),gv=gradOf(dFdx(vUV.y),dFdy(vUV.y)); float lu=length(gu)+1e-6,lv=length(gv)+1e-6; vec2 p=vec2(vUV.y,-vUV.x*.86)*3./SCN; vec4 g=textureGrad(tScG,p,dX,dY),t=textureGrad(tScT,p,dX,dY); vec2 q=(g.xy-.5)*4.; wc=smoothstep(.34,.66,wc+(t.y-.5)*5.*wc*(1.-wc)); /* they thin out one by one, not along a line */ float w=wc*(1.-wBelly); G+=w*(gv/lv*q.x-gu/lu*q.y); cav=mix(cav,g.z,w); edge=mix(edge,g.w,w); idc=mix(idc,t.y,w); warm=mix(warm,t.z,w); }
  // broad plates under the throat, belly and tail: ridged where they grew, scraped and split along their edges
  if(wBelly>.01){ vec3 gu=gradOf(dFdx(vUV.x),dFdy(vUV.x)),gv=gradOf(dFdx(vUV.y),dFdy(vUV.y)); float lu=length(gu)+1e-6,lv=length(gv)+1e-6; float y=-vUV.x*.92+.25*cos((vUV.y-16.)*.35)+(mid.x-.5)*.05+(big.x-.5)*.16,f=fract(y),id=h11(floor(y)),px=PX*lu*.92,fd=1.-smoothstep(.12,.5,px),nk=vq(vec2(vUV.y*3.1+id*40.,id*9.)); float up=smoothstep(0.,.09,f),lip=smoothstep(.90-.10*nk*nk,1.,f); float slope=(1.0*(1.-smoothstep(0.,.17,f))-1.15*smoothstep(.88,1.,f)+.10)*fd;
    float pr=px*22.,rw=1.-smoothstep(.25,.7,pr); vec4 gr=fbmd(vec3(f*22.+(mid.x-.5)*2.5,vUV.y*.8,id*31.),max(pr,PX*lv*.8),3,.55),sc=ridged(vec3(vUV.y*7.,f*1.7,id*53.),max(PX*lv*7.,px*1.7),4,.55);
    vec3 b=gu/lu*(slope-gr.y*.11)+gv/lv*sc.y*.10; G-=wBelly*b; cav=mix(cav,mix(.80,(.18+.82*up)*mix(1.,.62,lip*lip)*mix(1.,.80,smoothstep(.55,.90,sc.x))*(.90+.18*gr.x),fd),wBelly); idc=mix(idc,sat(id*.6+.2+(gr.x-.5)*.35-(sc.x-.4)*.25+(mid.x-.5)*.6),wBelly); edge=mix(edge,fd*smoothstep(.70,.93,f)*(1.-lip)*(.35+.65*nk),wBelly); warm=mix(warm,.4*sc.x,wBelly); }
  // the face, from its own maps: slope of the relief and wear in one, crevices, tone, warmth and soft bare skin in the other
  float wf=step(.0,dot(P-uHO,uHF)+.12)*step(3.,P.y)*smoothstep(uFaceU.x+.6,uFaceU.x+3.6,vUV.x)*bare; vec4 fT=vec4(1.,.5,0.,0.),fG=vec4(0.); if(wf>.005){ vec2 fu=vec2((vUV.x-uFaceU.x)/(uFaceU.y-uFaceU.x),vUV.y/16.); fG=texture(uFaceG,fu); fT=texture(uFaceT,fu); vec3 g=(fG.xyz-.5)*4.; g.x*=P.x<0.?-1.:1.; G=mix(G,g,wf); cav=mix(cav,fT.r,wf); hG*=1.-wf; hi=mix(hi,vec4(1.,0.,.5,.5),wf); idc=mix(idc,fT.g,wf); edge=mix(edge,fG.w,wf); wBelly*=1.-wf; belly*=1.-wf*.8; }
  // plates packed edge to edge where the rows run out: shoulders, hips, joints, feet. Each is slightly tipped, with a rounded rim and hide between
  float wp=(1.-wc)*bare*(1.-wBelly)*(1.-wf); if(wp>.01){ float fine=smoothstep(.38,.62,smoothstep(.62,.26,P.y)+(mid.x-.5)*.5); vec3 w=P+big.yzw*.010+mid.yzw*.0011; vec3 g=vec3(0); float cv=0.,ic=0.,eg=0.,wm=0.; for(int o=0;o<2;o++){ float k=o==0?1.-fine:fine,F=o==0?24.:43.; if(k<.01) continue; float fd=1.-smoothstep(.16,.55,PX*F); if(fd<=0.){ cv+=k*.80; ic+=k*.5; eg+=k*.12; continue; } vec3 n,S; vec4 id; float d=pebble(w*F+float(o)*11.3,n,S,id),nn=dot(n,gLN); n-=gLN*nn; nn=max(sqrt(1.-nn*nn),.12); n/=nn; d=d/nn+(hi.w-.5)*.035; float t=sat((d-.025)/.24),lp=smoothstep(.0,.055,d);
      g+=k*fd*(n*(1.-t)*1.75*step(.025,d)+((id.xyz-.5)*.55+vec3(0.,.04,-.20))*t+S*.35*t); cv+=k*mix(.80,(.12+.88*lp)*mix(.62,1.,t),fd); ic+=k*mix(.5,id.w,fd); eg+=k*mix(.12,lp*smoothstep(.95,.35,t)*(.25+.75*smoothstep(.35,.7,mid.x)),fd); wm+=k*fd*id.x*id.x*.8; } G+=wp*g; cav=mix(cav,cv,wp); idc=mix(idc,ic,wp); edge=mix(edge,eg*.7,wp); warm=mix(warm,wm,wp); }
  // skin gathers into long folds where a limb meets the body and along the flanks
  { vec4 w=ridged(vec3(P.x*1.6,P.y*2.0,P.z*6.2)+big.yzw*.10,PX*6.2,3,.5); float k=bare*(1.-wf)*(1.-wBelly)*(.30+.70*(1.-wc)); fold=smoothstep(.45,.95,w.x)*k; G+=vec3(1.6,2.0,6.2)*w.yzw*.032*k; cav*=1.-.30*fold; }
  // and the grain of the hide over all of it, deepest between the plates
  { float k=bare*mix(mix(.62,.36,wc),.95,wBelly)*(1.+.5*(1.-cav)); G+=hG*k; cav*=mix(1.,hi.x,k); idc=sat(idc+(hi.z-.5)*.55*k*2.); edge=max(edge,hi.y*.35*k); }
  // colour: slate and verdigris above, horn and clay below, darker down the spine
  float dorsal=smoothstep(5.,0.,vUV.y)*smoothstep(.15,1.,vCol.a+(mid.x-.5)*.5*(1.-vCol.a))*mix(1.,.45,smoothstep(.50,.80,Q.x)),n=big.x*.65+mid.x*.35; vec3 a=mix(vec3(.018,.032,.037),vec3(.060,.096,.094),smoothstep(.30,.68,n)); a=mix(a,vec3(.135,.112,.066),smoothstep(.55,.78,mid.x*.6+fbm3(P*2.6+20.)*.55)*.55); a=mix(a,vec3(.022,.030,.034),dorsal*.55); a*=.52+.92*idc; a=mix(a,vec3(.135,.100,.058)*(.6+.7*idc),smoothstep(.45,1.,warm)*.42);
  a=mix(a,mix(vec3(.24,.175,.098),vec3(.36,.285,.175),n)*(.78+.35*idc),max(wBelly,smoothstep(.1,.6,belly)*.55)); a=mix(a,mix(vec3(.30,.29,.245),vec3(.46,.40,.29),wBelly),edge*.46); a*=mix(vec3(.22,.175,.15),vec3(1.),smoothstep(.10,.90,cav));
  if(wf>.005){ vec3 c=mix(vec3(.020,.032,.037),vec3(.092,.122,.124),fT.g*.75+.25*n); c=mix(c,vec3(.165,.118,.066),fT.b*.72); c*=mix(.70,1.22,smoothstep(1.5,10.,vUV.y+(big.x-.5)*6.)); c=mix(c,vec3(.34,.325,.27),fG.w*.55); c=mix(c,vec3(.030,.026,.027),fT.a*.85); c*=mix(vec3(.24,.19,.165),vec3(1.),smoothstep(.10,.90,fT.r)); a=mix(a,c,wf); } vec3 reach=mix(vec3(.020,.009,.005),vec3(.034,.012,.006),wf),blood=vec3(0); float thin=vCol.b*(1.-web); blood=vec3(.42,.07,.025); s.rough=mix(.46,.66,smoothstep(.3,.8,mid.x))-.08*idc+.22*(1.-cav)-.07*edge+.10*(hi.w-.5); s.rough=mix(s.rough,.50-.10*fG.w+.22*(1.-fT.r)-.20*fT.a,wf);
  // wing membrane: leather over blood. Veins branch out from the wrist and creases gather along the fingers
  if(web>.01){ vec3 d=Q-uWrist; float r=length(d); vec3 u=d/max(r,.05); vec4 v1=ridged(vec3(u*5.5+d*.32)+3.,PX*6./max(r,.6),4,.52),v2=ridged(P*4.2+big.yzw*.25,PX*4.2,4,.55),cr=fbmd(vec3(u*46.)+d*.8,PX*46./max(r,.5),4,.6),lv=vec4(hi.x,0.,0.,0.); float vein=max(smoothstep(.42,.72,v1.x),smoothstep(.46,.76,v2.x)*.8);
    G=mix(G,hG*.60-v2.yzw*.022+(cr.yzw-u*dot(cr.yzw,u))*.13-v1.yzw*.03,web); vec3 m=mix(vec3(.050,.027,.019),vec3(.105,.058,.036),smoothstep(.3,.7,n)); m=mix(m,vec3(.060,.040,.036),smoothstep(.55,.95,mid.x+.12)*.5); m*=.72+.5*cr.x; m*=1.-.55*vein; a=mix(a,m,web); cav=mix(cav,.72+.28*lv.x,web); s.rough=mix(s.rough,.50+.14*cr.x,web); reach=mix(reach,vec3(.03,.013,.007),web);
    vec3 dep=vec3(1.05,2.75,4.6)*(.62+1.25*vein+.7*mid.x); blood=mix(blood,vec3(.46,.30,.20)*exp(-dep*.60),web); thin=mix(thin,1.,web); }
  if(mouth>.01){ vec4 w=ridged(P*42.,PX*42.,3,.5); a=mix(a,mix(vec3(.13,.028,.030),vec3(.30,.085,.075),w.x)*mix(1.,.16,smoothstep(.0,.8,vUV.x-uFaceU.y+.5)),mouth); G=mix(G,-w.yzw*.12,mouth); s.rough=mix(s.rough,.20,mouth); cav=mix(cav,1.,mouth); reach=mix(reach,vec3(.06,.02,.012),mouth); ao*=mix(1.,.8,mouth); }
  G-=gLN*dot(G,gLN); s.N=relief(G,gn); s.alb=a; s.ao=ao*mix(.55,1.,cav); gMicro=mix(.55,1.,cav); s.spec=.95; emi=under(a,s.N,gn,reach,thin,blood,s.ao);
`;
export const SHELL = /*glsl*/`
  setup(); vec3 P=vL,G=vec3(0); float ao=vCol.r,t=vCol.g,id=vCol.b,cav=1.; int k=int(vMat+.5); vec3 reach=vec3(.02,.009,.005),blood=vec3(0); float thin=0.; vec2 q=vUV; vec3 gu=gradOf(dFdx(q.x),dFdy(q.x)),gv=gradOf(dFdx(q.y),dFdy(q.y)); gu/=max(1.,length(gu)); gv/=max(1.,length(gv)); s.N=gn; // both are in metres, so no steeper than 1
  if(k==1||k==5){ // horn: laid down in rings, split along the grain, polished at the tip
    vec4 f=fbmd(vec3(q.y*210.,q.x*7.,id*37.),PX*210.,4,.6),r=fbmd(vec3(q.x*(k==5?20.:58.),q.y*3.,id*91.),PX*58.,3,.55),m=fbmd(P*9.+id*20.,PX*9.,4,.55); float wear=smoothstep(.05,.75,t);
    if(k==1){ G+=gv*f.y*.0011*210.*.16*(1.2-t)+gu*r.y*.0022*58.*(1.-wear)*1.5; vec3 lo=vec3(.045,.036,.029),hi=mix(vec3(.21,.165,.105),vec3(.30,.255,.18),id); s.alb=mix(lo,hi,smoothstep(.0,.55,t+(m.x-.5)*.55)); s.alb=mix(s.alb,vec3(.040,.032,.027),smoothstep(.62,1.,t+(m.x-.5)*.3)*.85); s.alb*=(.62+.62*f.x)*(.62+.55*r.x); cav=.7+.3*r.x; s.rough=mix(.56,.30,wear)+.16*(f.x-.5); thin=smoothstep(.72,1.,t)*.4; blood=vec3(.13,.055,.022); s.alb=mix(mix(vec3(.030,.042,.045),vec3(.10,.115,.105),r.x),s.alb,smoothstep(.06,.30,t+(r.x-.5)*.16)); s.alb*=mix(.55,1.,smoothstep(0.,.12,t)); }
    else { s.alb=mix(vec3(.42,.31,.16),vec3(.60,.545,.42),smoothstep(.05,.45,t+(m.x-.5)*.4))*(.8+.3*f.x); G+=gv*f.y*.02; s.rough=.22; reach=vec3(.03,.018,.010); thin=.3; blood=vec3(.4,.22,.10); } }
  else if(k==2){ // the big keeled plates down the back of the neck
    vec4 hi; vec3 hG=hide(P,gLN,hi); float x=vCol.a,n=fbm3(P*1.35+7.)*.65+fbm3(P*7.)*.35; vec4 m=fbmd(P*26.+id*9.,PX*26.,4,.58),g=ridged(vec3(q.y*70.,q.x*26.,id*55.),PX*70.,4,.55); float ring=t*17.+m.x*2.6,rw=1.-smoothstep(.2,.7,PX*150.); G+=gu*.0013*cos(ring*6.2832)*17.*6.2832/.16*.09*rw-(gv*g.y*70.+gu*g.z*26.)*.0016-m.yzw*.075; G+=hG*.32;
    vec3 a=mix(vec3(.024,.037,.040),vec3(.064,.090,.088),smoothstep(.32,.66,n)); a*=.62+.75*id; a=mix(a,vec3(.120,.098,.060),smoothstep(.55,.95,fract(id*7.31))*.5*(.4+m.x)); float keel=exp(-x*x*34.)*smoothstep(.1,.5,t),rim=smoothstep(.72,.99,max(t,x*x*.96)); a=mix(a,vec3(.27,.245,.185),sat(rim*.75*(.35+m.x)+keel*.38)); a*=mix(.34,1.,smoothstep(.0,.34,t))*(.50+.90*g.x)*(.78+.40*hi.z)*mix(.70,1.,hi.x); a=mix(a,vec3(.30,.28,.22),hi.y*.30); s.alb=a; cav=mix(.55,1.,smoothstep(0.,.4,t))*hi.x; s.rough=.50+.22*(1.-m.x)-.08*keel+.12*(1.-hi.x); reach=vec3(.022,.009,.005); thin=rim*.12; blood=vec3(.17,.055,.024); }
  else if(k==3){ vec4 w=ridged(P*42.,PX*42.,3,.5); s.alb=mix(vec3(.16,.035,.036),vec3(.33,.10,.085),w.x); G-=w.yzw*.12; s.rough=.2; reach=vec3(.06,.02,.012); }
  else { // eye: slit pupil, folded iris, wet cornea
    vec2 e=q; float r=length(e),a=atan(e.y,e.x),fr=vq(vec2(a*14.,r*5.))*.6+vq(vec2(a*37.,r*9.+4.))*.4; float I=smoothstep(.80,.72,r); float slit=length(vec2(e.x/.11,e.y/.60)); vec3 ir=mix(vec3(.40,.21,.028),vec3(.13,.030,.007),smoothstep(.18,.70,r+(fr-.5)*.35)); ir*=.30+1.0*fr*fr*1.6; ir*=mix(1.,.10,smoothstep(.55,.78,r)); ir*=smoothstep(.85,1.12,slit); s.alb=mix(vec3(.05,.030,.020),ir,I); s.rough=.05; s.spec=1.; s.ao=ao; ao=min(1.,ao*1.3); emi=ir*I*.03*irr(vec3(0,1,0))*ao; reach=vec3(.02,.01,.004); }
  if(k!=4){ G-=gLN*dot(G,gLN); s.N=relief(G,gn); } s.ao=ao*cav; gMicro=mix(.6,1.,cav); emi+=under(s.alb,s.N,gn,reach,thin,blood,s.ao);
`;
export class Dragon {
  constructor(o = {}) {
    const m = D.meta, e = m.eye.c; this.sss = { value: 1 }; const un = { ...(this.lu = probeU()), uSSS: this.sss, uWrist: { value: V3(...m.joints.wing_wrist) }, uEyeC: { value: V3(...e) }, uHO: { value: V3(...m.head.o) }, uHF: { value: V3(...m.head.f) }, uFaceU: { value: new THREE.Vector2(m.face.u0, m.face.u1) }, uFaceG: { value: D.face.relief }, uFaceT: { value: D.face.tone }, tScG: { value: D.body.scale.relief }, tScT: { value: D.body.scale.tone }, tHiG: { value: D.body.hide.relief }, tHiT: { value: D.body.hide.tone } }, mk = (g, surf) => { const q = add(new THREE.Mesh(g, makeMat({ surf, decl: COMMON, uniforms: un })), 2); return q; };
    this.root = new THREE.Group(); this.skin = mk(D.geo[0].skin, SKIN); this.shell = mk(D.geo[0].shell, SHELL); this.mesh = [this.skin, this.shell]; this.geos = D.geo; this.lod = 0; this.pos = V3(o.x || 0, o.y || 0, o.z || 0); this.yaw = o.a || 0; this.joints = m.joints; this.meta = m; this.probe = new Probe(this.lu); this.place();
  }
  // yaw 0 looks along -z, like the player and the horse
  place() { for (const q of this.mesh) { q.position.copy(this.pos); q.rotation.y = this.yaw + Math.PI; q.updateMatrixWorld(true); } }
  at(p, o = V3()) { return o.set(...p).applyMatrix4(this.skin.matrixWorld); }
  setLod(k) { if (k === this.lod) return; this.lod = k; this.skin.geometry = D.geo[k].skin; this.shell.geometry = D.geo[k].shell; }
  update(world, sky, eye) { if (eye) this.setLod(eye.distanceTo(this.pos) > 32 ? 1 : 0); this.probe.update(world, sky, this.pos, 2.4, 4); }
  // edges of the quads as modelled, without the diagonals that triangles add
  wire() { const g = this.skin.geometry, x = g.index.array, n = x.length / 6, s = new Set(), L = []; for (let i = 0; i < n; i++) { const a = [x[i * 6], x[i * 6 + 1], x[i * 6 + 2]], b = [x[i * 6 + 3], x[i * 6 + 4], x[i * 6 + 5]]; for (const [t, u] of [[a, b], [b, a]]) for (let k = 0; k < 3; k++) { const p = t[k], q = t[(k + 1) % 3]; if (u.includes(p) && u.includes(q)) continue; const h = Math.min(p, q) * 1048576 + Math.max(p, q); if (!s.has(h)) { s.add(h); L.push(p, q); } } } const w = new THREE.BufferGeometry(); w.setAttribute('position', g.attributes.position); w.setAttribute('normal', g.attributes.normal); w.setIndex(new THREE.BufferAttribute(new Uint32Array(L), 1)); return w; }
}
