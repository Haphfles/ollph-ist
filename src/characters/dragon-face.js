// Detail maps for the dragon's face, worked out once on the graphics card when it loads, so far more can go into them than could be done every frame.
// The head is drawn flat, laid out by its scale chart (u from neck to lips, v from crown to chin; both halves share it), with a height for every point. A second pass turns heights into slopes, crevices and wear.
import * as THREE from 'three';
import { NOISE, V3, passMat, pass } from '../engine/core.js';
const HEIGHT = /*glsl*/`
precision highp float; precision highp int; in vec3 vH; in vec2 vC; layout(location=0) out vec4 oP; layout(location=1) out vec4 oT; uniform vec3 uE,uN,uHP[NHORN]; uniform vec4 uHD[NHORN]; uniform float uLip;
vec3 h33(vec3 p){ vec3 q=fract(p*vec3(.1031,.1030,.0973)+.071); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yxx)*q.zyx); }
// closed cells: distance to the nearest wall, the seed and a number for each cell
float cells(vec3 p,out vec3 seed,out vec3 id){ vec3 i=floor(p),m=vec3(0); float a=9.; vec3 r=vec3(0); for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec3 c=i+vec3(x,y,z),s=c+.5+(h33(c+91.)-.5)*.80-p; float d=dot(s,s); if(d<a){ a=d; r=s; m=c; } } float e=9.; for(int z=-2;z<=2;z++) for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec3 c=m+vec3(x,y,z),s=c+.5+(h33(c+91.)-.5)*.80-p,d=s-r; if(dot(d,d)>1e-5) e=min(e,dot(.5*(s+r),normalize(d))); } seed=p+r; id=h33(m+7.3); return e; }
float band(float x,float a,float b,float s){ return smoothstep(a-s,a+s,x)*(1.-smoothstep(b-s,b+s,x)); }
float seg(vec3 p,vec3 a,vec3 b){ p-=a; b-=a; return length(p-b*clamp(dot(p,b)/dot(b,b),0.,1.)); }
void main(){
  const float W=.0006; vec3 p=vec3(abs(vH.x),vH.yz); float du=uLip-vC.x; vec4 n1=fbmd(p*3.1+4.,W,4,.55),n2=fbmd(p*13.+9.,W,4,.55); vec3 q=p+(n2.yzw)*.0022+n1.yzw*.006;
  // where things are
  vec2 ed=vec2((p.z-uE.z)/1.35,(p.y-uE.y)/(p.y>uE.y?.95:.80)); float eye=length(ed)*1.12+max(0.,.09-p.x)*2.,nos=length((p-uN)*vec3(1.,1.1,.9));
  float brow=min(seg(p,vec3(.24,.34,.18),vec3(.265,.29,.46)),min(seg(p,vec3(.265,.29,.46),vec3(.22,.20,.71)),seg(p,vec3(.22,.20,.71),vec3(.15,.11,.90)))),spine=min(min(seg(p,vec3(.345,.165,.06),vec3(.345,.05,.46)),seg(p,vec3(.395,.015,.07),vec3(.36,-.04,.47))),min(seg(p,vec3(.375,-.14,.07),vec3(.35,-.15,.36)),seg(p,vec3(.325,-.29,.15),vec3(.31,-.27,.42))));
  float wBrow=smoothstep(.085,.035,brow),wSpine=smoothstep(.085,.03,spine)*smoothstep(.42,.12,p.z),wEye=smoothstep(.135,.085,eye),wNos=smoothstep(.125,.070,nos),up=smoothstep(-.08,.04,p.y),wSnarl=up*band(p.z,.80,1.04,.05)*(1.-wNos)*smoothstep(.24,.17,p.x);
  // scales: a mosaic of plates, each split again where the face is finer
  float fine=max(max(smoothstep(.26,.09,eye),smoothstep(.22,.08,nos)),max(smoothstep(3.6,1.4,du),.60*smoothstep(.50,.85,p.z))); vec3 seed,id,st=vec3(1.,1.,.80); float lv=fine*1.25+(n1.x-.5)*1.5,F=lv<.18?21.:lv<.62?31.:lv<1.02?45.:64.,rim=min(min(abs(lv-.18),abs(lv-.62)),abs(lv-1.02))*.10,e=min(cells(q*st*F+F,seed,id)/F,rim),sz=1./F,tn=id.x; vec3 c=(seed-F)/F/st;
  float gap=.0010+.030*sz,t=sat((e-gap*.4)/(sz*.36)),dome=1.-(1.-t)*(1.-t),big=sz*21.; float h=dome*(.0022+.0085*big)+(tn-.5)*.0035*big+dot(q-c,vec3(.10,.10,-.26))*t,crack=smoothstep(0.,gap,e);
  // two rows of square plates along each lip
  float lw=smoothstep(1.62,1.38,du)*smoothstep(-.10,.02,du); if(lw>0.){ float row=du<.86?0.:1.,k=vC.y*(row<.5?1.75:2.2)+row*.37,j=floor(k),jl=(h11(j+row*57.)-.5)*.34,jr=(h11(j+1.+row*57.)-.5)*.34,x0=j+jl,x1=j+1.+jr; if(k<x0){ x1=x0; x0=j-1.+(h11(j-1.+row*57.)-.5)*.34; j-=1.; } else if(k>x1){ x0=x1; j+=1.; x1=j+1.+(h11(j+1.+row*57.)-.5)*.34; } float y0=row<.5?.02:.86,y1=row<.5?.86:1.52,ex=min(k-x0,x1-k)*.060,ey=min(du-y0,y1-du)*.044,le=min(ex,ey)+(n2.x-.5)*.0025,lt=sat(le/.011),r=h11(j*3.1+row*19.); float lh=(1.-(1.-lt)*(1.-lt))*.0095+(r-.5)*.003; h=mix(h,lh,lw); tn=mix(tn,r,lw); crack=mix(crack,smoothstep(0.,.0022,le),lw); }
  // skin that folds: creases run along the brow and out into the horns, round the eye and nostril, and across the bridge of the nose where the lip is drawn up
  float strA=ridged(q*vec3(46.,46.,9.)+3.,W,4,.55).x,strB=ridged(q*vec3(24.,40.,11.)+8.,W,4,.5).x; float a1=max(wBrow*.6,wSpine); h=mix(h,h*.45-(strA-.45)*.0125-(strB-.4)*.0060,a1); crack=mix(crack,smoothstep(.86,.55,strA),a1*.8);
  float ea=atan(ed.y,ed.x),er=eye*170.+3.2*(n2.x-.5)*2.+1.2*sin(ea*2.); float ering=.5+.5*sin(er); ering=1.-pow(1.-ering,2.2); h=mix(h,h*.28+ering*.0060+smoothstep(.075,.058,eye)*.004,wEye*.88); crack=mix(crack,.25+.75*ering,wEye*.8);
  float nr=.5+.5*sin(nos*150.+(n2.x-.5)*6.); nr=1.-pow(1.-nr,2.); h=mix(h,h*.55+nr*.0042,wNos*.75); crack=mix(crack,.35+.65*nr,wNos*.6);
  float sn=.5+.5*sin((p.z+.42*p.x-.10*p.y)*128.+(n1.x-.5)*9.+(n2.x-.5)*2.); sn=1.-pow(1.-sn,2.4); h+=(sn-.6)*.0085*wSnarl; crack*=mix(1.,.40+.60*sn,wSnarl*.75);
  // skin drawn up onto the horns: scales run out into long ridges that carry on into the keratin
  for(int i=0;i<NHORN;i++){ float r=uHD[i].w; vec3 q0=p-uHP[i],dr=uHD[i].xyz; float ax=dot(q0,dr); vec3 rd=q0-dr*ax; float rl=length(rd),w=(1.-smoothstep(1.5,2.75,(rl+max(-ax,0.)*.55)/r+(n2.x-.5)*.9))*smoothstep(.45,1.,rl/r+(n2.x-.5)*.5); if(w<.01) continue; vec3 e1=normalize(cross(dr,vec3(0.,1.,.3))),e2=cross(dr,e1); float an=atan(dot(rd,e2),dot(rd,e1)),z=ax/r,N=floor(9.+r*95.),wob=(n1.x-.5)*7.+(n2.x-.5)*3.2,g1=abs(sin(.5*N*an+wob)),g2=abs(sin(1.5*N*an-wob*1.7+z*.6+float(i))); g1=1.-pow(1.-g1,3.); g2=1.-pow(1.-g2,2.5); float bk=smoothstep(.25,.6,n2.x); // long folds, split by finer ones
    h=mix(h,h*.55*sat(1.-z*.6)+(g1-.6)*.0125*(.55+r*4.)+(g2-.6)*.0042*bk,w); crack=mix(crack,min(crack+.35,1.)*(.18+.82*g1)*(.60+.40*mix(1.,g2,bk)),w*.95); tn=mix(tn,.30+.45*g1,w*.6); a1=max(a1,w); }
  // age: cracks across the plates, pits, pores and grain
  vec3 s3,i3; float ck=cells(q*vec3(1.,1.,.7)*105.+n2.yzw*.25,s3,i3)/105.; h-=(1.-smoothstep(0.,.0017,ck))*.0013*crack*step(.35,i3.y); float g1=ridged(p*70.+2.,W,4,.6).x,g2=fbm3(p*190.),g3=fbm3(p*420.); h+=(g2-.5)*.0021+(g3-.5)*.0010-(g1-.45)*.0024; h+=(n2.x-.5)*.006;
  float warm=smoothstep(.50,.72,n1.x*.62+n2.x*.38)*.75+.35*wNos+.45*smoothstep(.95,1.15,p.z)*up+.25*a1; tn=sat(tn*.8+.1+(g2-.5)*.5-(g1-.45)*.35); float soft=max(smoothstep(.082,.060,eye),smoothstep(.066,.046,nos)); crack*=smoothstep(.022,.050,nos); soft=max(soft,smoothstep(.10,-.06,du));
  oP=vec4(vH,h); oT=vec4(crack,tn,sat(warm),1.+min(soft,.999)); }
`;
const SLOPE = /*glsl*/`
precision highp float; uniform sampler2D tP,tT; layout(location=1) out highp vec4 oT; uniform mat3 uH;
void main(){ ivec2 N=textureSize(tP,0)-1,I=ivec2(gl_FragCoord.xy); vec4 t=texelFetch(tT,I,0);
  if(t.a<.5){ for(int r=1;r<=24&&t.a<.5;r++) for(int k=0;k<8;k++){ float a=float(k)*.7854; ivec2 J=clamp(I+ivec2(round(vec2(cos(a),sin(a))*float(r))),ivec2(0),N); vec4 u=texelFetch(tT,J,0); if(u.a>.5){ t=u; I=J; break; } } } // spread past the edges, for the smaller mip levels
  if(t.a<.5){ oC=vec4(.5,.5,.5,0.); oT=vec4(1.,.5,0.,0.); return; }
  #define AT(d) texelFetch(tP,clamp(I+(d),ivec2(0),N),0)
  #define OK(d) step(.5,texelFetch(tT,clamp(I+(d),ivec2(0),N),0).a)
  vec4 c=AT(ivec2(0)); ivec2 X=ivec2(1,0),Y=ivec2(0,1); vec4 a=AT(X)*OK(X)+c*(1.-OK(X))-(AT(-X)*OK(-X)+c*(1.-OK(-X))),b=AT(Y)*OK(Y)+c*(1.-OK(Y))-(AT(-Y)*OK(-Y)+c*(1.-OK(-Y)));
  // slope in space, from the way height and position change across the map
  vec3 n=cross(a.xyz,b.xyz); float d=dot(n,n); vec3 g=d>1e-24?(cross(b.xyz,n)*a.w+cross(n,a.xyz)*b.w)/d:vec3(0); g*=min(1.,1.7/max(length(g),1e-5)); g=uH*g;
  float lu=length(a.xyz)*.5+1e-6,lv=length(b.xyz)*.5+1e-6,lo=0.,hi=0.; vec2 R=vec2(1./lu,1./lv); for(int k=0;k<24;k++){ float an=float(k)*2.39996,r=sqrt((float(k)+.5)/24.); vec2 o=vec2(cos(an),sin(an))*r; ivec2 o1=ivec2(round(clamp(o*R*.0045,-60.,60.))),o2=ivec2(round(clamp(o*R*.016,-90.,90.))); lo+=(OK(o1)>.5?AT(o1).w:c.w)-c.w; hi+=(OK(o2)>.5?AT(o2).w:c.w)-c.w; } lo/=24.; hi/=24.;
  float cav=clamp(1.-max(lo,0.)*330.-max(hi,0.)*120.,0.,1.)*mix(.25,1.,t.r),wear=clamp(-lo*420.-hi*90.-.12,0.,1.);
  oC=vec4(g*.25+.5,wear); oT=vec4(cav,t.g,t.b,t.a-1.); }
`;
export function faceMaps(r, geo, meta, S = 2048, T = 4096) {
  const h = meta.head, o = V3(...h.o), up = V3(...h.u), fw = V3(...h.f), side = V3(1, 0, 0), into = p => { const q = V3(...p).sub(o); return V3(Math.abs(q.dot(side)), q.dot(up), q.dot(fw)); }, was = r.getRenderTarget(), auto = r.autoClear;
  const a = new THREE.WebGLRenderTarget(S, T, { count: 2, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }), b = new THREE.WebGLRenderTarget(S, T, { count: 2, type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false }); for (const t of b.textures) t.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy());
  // the left half of the head only: the right half has the same chart
  const P = geo.attributes.position, UV = geo.attributes.aUV, C = geo.attributes.aCol, X = geo.index.array, ix = []; for (let i = 0; i < X.length; i += 3) { let ok = 1; for (let k = 0; k < 3; k++) { const v = X[i + k], q = (P.getX(v) - o.x) * fw.x + (P.getY(v) - o.y) * fw.y + (P.getZ(v) - o.z) * fw.z; if (P.getX(v) < -1e-5 || q < -.35 || P.getY(v) < 3 || UV.getX(v) < meta.face.u0 - 1 || UV.getX(v) > meta.face.u1 + .4) { ok = 0; break; } } if (ok) ix.push(X[i], X[i + 1], X[i + 2]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('aUV', UV); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1));
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthTest: false, depthWrite: false, defines: { FRAG: 1, NHORN: meta.face.horns.length }, uniforms: { uO: { value: o }, uUp: { value: up }, uFw: { value: fw }, uR: { value: new THREE.Vector2(meta.face.u0, meta.face.u1) }, uE: { value: into(meta.eye.c) }, uN: { value: into(meta.face.nostril) }, uLip: { value: meta.face.lip }, uHP: { value: meta.face.horns.map(h => V3(h[0], h[1], h[2])) }, uHD: { value: meta.face.horns.map(h => new THREE.Vector4(h[3], h[4], h[5], h[6])) } }, vertexShader: 'in vec2 aUV; out vec3 vH; out vec2 vC; uniform vec3 uO,uUp,uFw; uniform vec2 uR; void main(){ vec3 q=position-uO; vH=vec3(q.x,dot(q,uUp),dot(q,uFw)); vC=aUV; gl_Position=vec4((aUV.x-uR.x)/(uR.y-uR.x)*2.-1.,aUV.y/8.-1.,0.,1.); }', fragmentShader: NOISE + HEIGHT });
  const me = new THREE.Mesh(g, m), sc = new THREE.Scene(); me.frustumCulled = false; sc.add(me); const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.autoClear = false; r.setRenderTarget(a); r.setClearColor(0, 0); r.clear(); r.render(sc, new THREE.Camera());
  const sl = passMat(SLOPE, { tP: { value: a.textures[0] }, tT: { value: a.textures[1] }, uH: { value: new THREE.Matrix3().set(1, up.x, fw.x, 0, up.y, fw.y, 0, up.z, fw.z) } }); pass(r, sl, b); r.setRenderTarget(was); r.setClearColor(cc, ca); r.autoClear = auto; a.dispose(); m.dispose(); sl.dispose(); g.dispose(); sc.clear(); return { relief: b.textures[0], tone: b.textures[1], target: b };
}
