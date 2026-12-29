// Roofs built the way they are built. Thatch: wisps of straw laid in overlapping courses from the eave up, combed and
// trimmed, then a wrap-over ridge pinned with hazel rods and finished with a row of straw knots. Slate: split, dressed
// and hung one by one. The surface shader only adds what is smaller than a straw or a slate.
import { V3, clamp, lerp, sstep } from '../engine/core.js';
import { M4, n3 } from '../engine/geo.js';

// { X half length, Z half depth, top(x,z) straw surface, an slope angle }
export function thatch(B, { X, Z, top, an, r, lod = 0 }) {
  const c = Math.cos(an), zc = Z + .335, lc = zc / c, rho = .11, am = 1.42, R = () => r() * 2 - 1, up = V3(), pt = V3();
  // point on the coat: l metres down from the ridge, h above the straw. Rolls over at the eave and at the gables
  const at = (x, l, sd, h) => { const de = Math.max(0, Math.abs(x) - X + .02), dy = -.5 * de * de / .11; let y, z, ny, nz;
    if (l <= lc) { z = Math.max(0, l * c); y = top(x, z); const s = (top(x, z + .04) - top(x, Math.max(0, z - .04))) / (z < .04 ? z + .04 : .08), q = Math.hypot(1, s); ny = 1 / q; nz = z < .001 ? 0 : -s / q; }
    else { const y0 = top(x, zc), a = Math.min(am, an + (l - lc) / rho), re = Math.max(0, l - lc - (am - an) * rho); z = zc + rho * (Math.sin(a) - Math.sin(an)) + re * Math.cos(a); y = y0 - rho * (Math.cos(an) - Math.cos(a)) - re * Math.sin(a); ny = Math.cos(a); nz = Math.sin(a); }
    up.set(Math.sign(x) * Math.min(1, de / .11) * .9, ny, nz * sd).normalize(); return pt.set(x, y + dy, sd * z).addScaledVector(up, h); };
  const uvs = () => { while (B.u.length < B.count * 2) B.u.push(0); };
  // one wisp: a crowned ribbon whose tail lifts off the course below. vCol: -, id, metres across, metres from the tail
  const wisp = (x, l0, len, w, h0, h1, sd, expo, skew, n = 3, fold = 0) => { const id = r() * .98 + .01, b0 = B.count, sm = lod ? 2 : 3; uvs(); for (let j = 0; j <= n + (fold ? 1 : 0); j++) { const t = Math.min(1, j / n), l = l0 + len * t, h = lerp(h0, h1, t * t) - (j > n ? fold : 0); for (let i = 0; i < sm; i++) { const a = i / (sm - 1) * 2 - 1, xx = x + a * w * .5 + skew * t * len, p = at(xx, l, sd, h - (lod ? 0 : a * a * w * .16)), nn = up.clone(); nn.x += a * (lod ? .15 : .42); B.vert(p, nn.normalize(), 8, [0, id, a * w * .5, len * (1 - t) + (fold ? .035 : 0)]); B.u.push(expo, 1); } }
    for (let j = 0; j < n + (fold ? 1 : 0); j++) for (let i = 0; i < sm - 1; i++) { const q = b0 + j * sm + i; sd > 0 ? B.i.push(q, q + sm, q + 1, q + 1, q + sm, q + sm + 1) : B.i.push(q, q + 1, q + sm, q + 1, q + sm + 1, q + sm); } };
  const E = lod ? .30 : .118, W = lod ? .105 : .050, LE = lc + .40, XE = X + .115;
  for (const sd of [1, -1]) { let row = 0; for (let tail = LE; tail > .34; tail -= E, row++) { const Wr = lod && row < 2 ? .036 : W, n = Math.ceil(2 * XE / (Wr * .80)), step = row % 3 === 0; for (let i = 0; i <= n; i++) { const x = clamp(-XE + (i + (row % 2) * .5 + R() * .3) * 2 * XE / n, -XE, XE), wav = (n3(x * 1.1 + 3, row * .7, sd * 5) - .5) * .06, eave = row === 0 ? .03 * r() - .02 : 0, t = tail + wav + R() * (lod ? .05 : .042) + eave, len = Math.min(t, (lod ? .56 : .36) + r() * .08);
        wisp(x, t - len, len, Wr * (.65 + r() * .75), -.012, (step ? .024 : .010) + r() * r() * .016, sd, E, R() * .13); } } }
  // ridge: bundles bent over the top, three layers so the trimmed edge has thickness, cut to points
  const edge = x => .52 + .13 * Math.abs(((x / .92 + 50) % 1) * 2 - 1), wr = lod ? .10 : .046;
  for (let k = 0; k < (lod ? 1 : 3); k++) { const n = Math.ceil(2 * XE / (wr * .72)); for (let i = 0; i <= n; i++) { const x = clamp(-XE + (i + r() * .6) * 2 * XE / n, -XE, XE); for (const sd of [1, -1]) wisp(x, 0, edge(x) + (2 - k) * .012 + R() * .008, wr * (.9 + r() * .35), .024 + k * .018 + r() * .006, .014 + k * .020 + r() * .005, sd, 1.2, R() * .03, 4, .034); } }
  // hazel: long rods held by crossed spars
  const rod = (pts, rad = .0085) => { const n0 = B.count; B.tube(pts, pts.map((_, i) => rad * (1 - .25 * i / pts.length)), lod ? 4 : 7, 18, () => [1, r(), 0, 0], !lod); return n0; };
  const band = (l0, l1, h, sp) => { for (const sd of [1, -1]) { for (const l of [l0, l1]) for (let x = -X; x < X; x += 1.9) { const e = Math.min(X + .06, x + 2.02), y = R() * .008; rod(Array.from({ length: 6 }, (_, i) => { const xx = lerp(x, e, i / 5); return at(xx, l + y + (n3(xx * 2, l * 9, sd) - .5) * .03, sd, h + (i === 0 || i === 5 ? .006 : 0)).clone(); })); }
      const n = Math.round(2 * X / sp); for (let i = 0; i < n; i++) for (const q of [0, 1]) { const x0 = lerp(-X, X, (i + q) / n), x1 = lerp(-X, X, (i + 1 - q) / n), P = []; for (let k = 0; k <= 3; k++) P.push(at(lerp(x0, x1, k / 3) + R() * .006, lerp(l0 - .02, l1 + .02, k / 3), sd, h + .010 + q * .008).clone()); rod(P, .0065); } } };
  band(.20, .44, .064, .31); band(lc - .36, lc - .08, .034, .36);
  // straw rope and knots along the crest
  const crest = x => at(x, 0, 1, .066).clone(), nr = lod ? 10 : 60; B.tube(Array.from({ length: nr + 1 }, (_, i) => crest(lerp(-XE + .02, XE - .02, i / nr))), Array(nr + 1).fill(.021), lod ? 5 : 9, 17);
  for (let x = -X + .02, i = 0; x < X + .02; x += lod ? .36 : .18, i++) { const k = crest(x), tl = R() * .02, P = []; for (let j = 0; j <= 9; j++) { const t = j / 9 * Math.PI * 1.5 - .25 * Math.PI; P.push(V3(k.x + tl * j / 9 + .016 * Math.sin(j / 9 * 6.28), k.y + .020 + Math.sin(t) * .036, Math.cos(t) * .046)); } B.tube(P, P.map((_, j) => .0165 * (1 - .15 * Math.abs(j / 9 * 2 - 1))), lod ? 5 : 8, 17, () => [1, r(), 0, 0], true); }
}

// one hand-dressed slate, hung with its tail towards sd*z. vCol: bevel, id, distance to the tail; vUV: metres on the face
export function slate(B, m, w, l, th, sd, r, lod) {
  const id = r(); if (lod) { B.add(new THREE_BOX(w, th, l), m, 2, [0, id, .1, 1]); while (B.u.length < B.count * 2) B.u.push(0); return; }
  const J = k => (r() * 2 - 1) * k, O = [], hw = w / 2, hl = l / 2, cut = [r() < .16 ? .02 + r() * .035 : .004, r() < .16 ? .02 + r() * .035 : .004]; O.push([-hw, -hl], [0, -hl], [hw, -hl]); for (let i = 1; i < 4; i++) O.push([hw + J(.003), lerp(-hl, hl, i / 4)]); O.push([hw + J(.002), hl - cut[0]]); for (let i = 0; i < 6; i++) { const t = i / 5; O.push([lerp(hw - cut[0], -hw + cut[1], t), hl + J(.0045)]); } O.push([-hw + J(.002), hl - cut[1]]); for (let i = 3; i > 0; i--) O.push([-hw + J(.003), lerp(-hl, hl, i / 4)]);
  const n = O.length, nm = V3(), v = V3(), wind = J(.004), bow = J(.003), put = (x, y, z, nx, ny, nz, bev, tail) => { v.set(x, y + wind * x / hw * z / hl + bow * (x * x) / (hw * hw), z * sd).applyMatrix4(m); nm.set(nx, ny, nz * sd).transformDirection(m); B.vert(v, nm, 2, [bev, id, tail, 1]); B.u.push(x, z); return B.count - 1; }, tri = (a, b, c) => sd > 0 ? B.i.push(a, b, c) : B.i.push(a, c, b); while (B.u.length < B.count * 2) B.u.push(0);
  const ins = .0045 + r() * .003, cen = put(0, th / 2, 0, 0, 1, 0, 0, hl), T = O.map(([x, z]) => put(x * (1 - ins / hw), th / 2, z * (1 - ins / hl), 0, 1, 0, 0, hl - z)); for (let i = 0; i < n; i++) tri(cen, T[(i + 1) % n], T[i]);
  for (let i = 0; i < n; i++) { const a = O[i], b = O[(i + 1) % n], q = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(a[1] - b[1]) / q, nz = -(b[0] - a[0]) / q, s = [a, b].flatMap(([x, z]) => [put(x * (1 - ins / hw), th / 2, z * (1 - ins / hl), nx * .7, .7, nz * .7, 1, hl - z), put(x, -th / 2, z, nx, .25, nz, 1, hl - z)]); tri(s[0], s[2], s[1]); tri(s[2], s[3], s[1]); }
}
import { BoxGeometry as THREE_BOX } from 'three';

export const ROOF = /*glsl*/`
// cut ends of straw: little tubes packed together
vec3 butt(vec2 p,float px,out float h){ vec2 q=p/.0062,i=floor(q),f=q-i; float b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y),r=o+.5+(h22(i+o)-.5)*.7-f; float d=dot(r,r); if(d<b){ b=d; id=h21(i+o+5.); } } b=sqrt(b); float v=1.-smoothstep(.0016,.0045,px),wall=smoothstep(.52,.40,b),hole=smoothstep(.20,.12,b)*step(.25,id); h=(wall-hole*.8)*v; vec3 c=mix(vec3(.36,.265,.135),vec3(.70,.55,.31),id); float cl=vn(p*38.),st=vn(vec2(p.x*3.,p.y*46.))*.6+.4*vn(vec2(p.x*9.,p.y*120.)); return c*mix(.60,mix(.16,1.,wall)*(1.-.72*hole),v)*mix(.62,1.15,cl)*mix(.40,1.25,st); }
void straw(inout Surf s,vec3 gn){ float px=length(fwidth(vL)),id=vCol.y,ac=vCol.z,al=vCol.w; vec3 tone=vec3(0.); float wt=fbm3(vL*vec3(.9,.5,.9)+3.),moss=fbm3(vL*2.6+20.);
  if(id<=0.){ vec3 an=abs(gLN); float h=0.; vec3 c; if(an.x>.55) c=butt(vL.zy,px,h); else if(gLN.y<.25) c=butt(vL.xz+vL.yy*vec2(0.,1.),px,h); else c=vec3(.085,.062,.034)*(.4+vn(vL.xz*90.)); s.alb=c*mix(vec3(1.),vec3(.62,.60,.58),smoothstep(.40,.65,wt)); s.rough=.92; s.spec=.4; s.ao=.85; s.N=bumpH(h*.0022,gn); return; }
  float E_=vUV.x,k=ac/.0046+id*211.,ik=floor(k),f=fract(k)-.5; vec2 hh=h22(vec2(ik,floor(id*4096.))); float v1=1.-smoothstep(.0011,.0034,px),v2=1.-smoothstep(.005,.016,px); float lk=ac/.0125+id*61.,il=floor(lk),lf=fract(lk)-.5,lh=h21(vec2(il,floor(id*4096.)+9.)),cl=vn(vec2(ac*85.+id*57.,al*5.+id*9.))*.5+lh*.5,le=.085*lh*lh+.10*lf*lf,end=le+mix(.004,.046*hh.x*hh.x,v1); if(E_>1.) end*=.35; if(al<end) discard;
  float wob=.18*sin(al*60.+hh.y*20.),x=clamp((f+wob*.5)*2.,-1.,1.),pr=sqrt(max(0.,1.-x*x*.92)),node=smoothstep(.0016,.0004,abs(fract(al*4.2+hh.y)-.5)/4.2)*step(.55,hh.x);
  vec3 c=mix(vec3(.255,.180,.085),vec3(.560,.425,.215),hh.y*.75+.25*cl); c=mix(c,vec3(.345,.300,.225),step(.72,hh.x)*.8); c=mix(c,vec3(.150,.095,.045),step(.90,fract(hh.x*7.))*.8); vec3 av=mix(vec3(.300,.222,.112),vec3(.430,.335,.180),cl); c=mix(av,c,v1); c*=mix(.86,1.10,fract(id*37.))*mix(1.,mix(.66,1.14,lh)*mix(1.,.72,smoothstep(.30,.5,abs(lf))),v2);
  float grey=smoothstep(.40,.66,wt+.10*(fract(id*91.)-.5)); c=mix(c,vec3(dot(c,vec3(.35,.5,.15)))*vec3(1.02,.96,.86)*.82,grey*.72); float tip=smoothstep(.055,.0,al-end); c*=mix(vec3(1.),vec3(1.16,1.12,1.04),tip*.8); c*=1.-.45*node*v1;
  c=mix(c,vec3(.070,.088,.024)*(.6+.8*cl),smoothstep(.60,.72,moss+.10*(cl-.5))*.75*smoothstep(-.1,.5,gn.y));
  float E=E_,sh=smoothstep(E*1.45,E*.55,al); s.alb=c*mix(.60,1.,pr*v1+1.-v1); s.ao=mix(.30,1.,sh)*mix(1.,mix(.40,1.,smoothstep(.15,.75,pr)),v1); s.rough=mix(.72,.88,grey); s.spec=.75; s.trans=.20;
  float dx=-1.7*x*v1-2.2*lf*v2*(1.-.5*v1)+(hh.x-.5)*.45*v1; s.N=slopeN(vec3(ac,al,0.),vec3(clamp(dx,-1.6,1.6),-.35*tip*v2,0.),gn); }
void slateS(inout Surf s,vec3 gn){ float px=length(fwidth(vL)),id=vCol.y,bv=vCol.x; vec3 q=vec3(vUV,id*37.); vec4 A=fbmd(vec3(q.x*11.,q.y*6.,q.z),px*11.,6,.52),C=fbmd(vec3(q.xy*95.,q.z),px*95.,4,.55); float n=A.x*7.+.25*C.x,st=floor(n),ed=fract(n),rv=st+smoothstep(.0,.10+px*30.,ed); // cleavage breaks off in thin sheets
  vec3 c=mix(vec3(.046,.052,.060),vec3(.092,.097,.103),fract(id*7.3)); c=mix(c,vec3(.074,.066,.076),step(.78,fract(id*13.1))*.7); c=mix(c,vec3(.064,.080,.070),step(.80,fract(id*19.7))*.8); c*=.72+.12*fract(st*.37+id)*2.+.45*C.x; c*=1.-.30*smoothstep(.10,.0,ed)*(1.-smoothstep(.002,.008,px)); c=mix(c,vec3(.165,.172,.180)*(.6+.8*C.x),bv*.65);
  float ru=smoothstep(.56,.70,fbm3(vec3(q.x*16.,q.y*3.,q.z+9.))); c=mix(c,vec3(.120,.074,.040),ru*.35); s.rough=.54+.20*C.x+.12*bv; s.spec=1.; s.ao=mix(1.,.55,smoothstep(.20,.34,vCol.z)); s.alb=c; s.N=bumpH(rv*.0011*(1.-bv)+C.x*.0006,gn);
  // crusts of lichen with a paler rim, moss in the joints
  vec2 lq=vW.xz*9.+vW.y*4.; lq+=.9*vec2(vn(lq*1.3),vn(lq*1.3+17.)); vec2 li=floor(lq); float lc_=smoothstep(.50,.66,fbm3(vW*1.3+40.)); float lb=9.,lh=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y),hh=h22(li+o),r=o+.2+.6*hh-fract(lq); float d=length(r)/(.08+.50*hh.x*hh.y)+1.5*(C.x-.5)+1.1*(A.x-.5); if(d<lb){ lb=d; lh=hh.y; } } float li2=smoothstep(1.,.9,lb)*step(1.-.62*lc_,fract(lh*17.)); s.alb=mix(s.alb,mix(vec3(.34,.345,.30),vec3(.36,.215,.035),step(.86,fract(lh*29.)))*(.40+.7*C.x)*mix(.72,1.1,smoothstep(.4,.95,lb)),li2*.85); s.rough=mix(s.rough,.92,li2);
  float mo=smoothstep(.52,.64,fbm3(vW*2.3+4.)+.13*smoothstep(.13,.25,vCol.z)+.12*(C.x-.5)-.05); s.alb=mix(s.alb,mix(vec3(.030,.044,.010),vec3(.105,.125,.030),C.x),mo); s.rough=mix(s.rough,.95,mo); s.N=normalize(s.N+mo*.5*(vec3(vn3(vL*160.),vn3(vL*160.+7.),vn3(vL*160.+13.))-.5)); }
void ropeS(inout Surf s,vec3 gn){ float px=length(fwidth(vL)),v=1.-smoothstep(.0012,.0045,px),k=vUV.x*3.+vUV.y*2.6,f=fract(k)-.5,pr=sqrt(max(0.,1.-3.4*f*f)); float a=vn(vec2(vUV.x*46.+vUV.y*30.,vUV.y*3.)),b=vn(vec2(vUV.x*90.+vUV.y*60.,vUV.y*5.+9.)); s.alb=mix(vec3(.200,.140,.070),vec3(.490,.375,.195),a*.6+b*.4)*mix(.85,.35+.75*pr,v); s.rough=.8; s.ao=mix(.8,.35+.65*pr,v); s.trans=.1; s.N=bumpH((pr*.004+b*.0010)*v,gn); }
void hazelS(inout Surf s,vec3 gn){ float px=length(fwidth(vL)),n=fbm3(vL*vec3(40.,160.,160.)),l=smoothstep(.70,.78,vn3(vL*vec3(150.,420.,420.))); s.alb=mix(vec3(.080,.045,.026),vec3(.205,.135,.080),n); s.alb=mix(s.alb,vec3(.36,.29,.20),l*.7); s.rough=.55+.2*n; s.N=bumpH((n*.0008+l*.0003)*(1.-smoothstep(.002,.006,px)),gn); }
`;
