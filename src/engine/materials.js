// Live cloth, gunmetal, zinc and timber: yarns, scratches, spangle and growth rings evaluated per pixel. Nothing is baked.
// Cloth. p in metres, k = yarns per metre, px = pixel footprint in metres, s = relief. Sets cR (shade), cA (occlusion) and returns the object-space normal.
export const CLOTH = /*glsl*/`
float cR=.9,cA=.85;
vec3 weave(vec2 u,float f1,float f2,float rip){ vec2 i=floor(u),f=u-i-.5; bool up=mod(i.x+i.y,2.)<.5; vec2 c=up?f:f.yx; float id=up?i.x:i.y+57.,al=up?i.y:i.x; id=mod(id,4095.); float r1=fract(id*.754877+.13),big=step(mod(id,5.),.5)*rip;
  float tk=(.80+.24*r1+.16*(vq(vec2(id*3.7,(al+c.y)*.11))-.5)+.22*big)*.5,x=c.x/tk,pr=max(0.,1.-x*x),cr=cos(c.y*3.14159),b=.34+.66*cr; float tw=sin((c.y*1.5+c.x*1.1)*6.2832*1.7+id)*f2;
  vec2 g=abs(x)<1.?vec2(-2.*x/tk*b,-.66*3.14159*sin(c.y*3.14159)*pr):vec2(0); g+=vec2(.45,.6)*tw*pr; return vec3((pr*b*(1.+.18*big)+tw*.07*pr)*f1,(up?g:g.yx)*f1); }
vec3 cloth(vec3 p,float k,float px,float s,float rip){ float t=px*.7*k,f1=1.-smoothstep(.36,1.05,t),f2=1.-smoothstep(.06,.16,t),f3=(1.-smoothstep(.8,2.2,t))*rip; vec4 W=fbmd(p*k*.046,t*.046,3,.58); vec3 G=W.yzw*.10,w=pow(abs(gLN),vec3(6.)); w/=w.x+w.y+w.z; w=max(vec3(0),w-.08); w/=w.x+w.y+w.z; float H=0.,R=0.;
  if(f3>0.||f1>0.) for(int a=0;a<3;a++){ float wa=a==0?w.x:a==1?w.y:w.z; if(wa<=0.) continue; vec2 u=(a==0?p.zy:a==1?p.xz:p.xy)*k; u+=.30*W.yz; vec3 h=f1>0.?weave(u,f1,f2,rip):vec3(0); vec2 fr=fract(u/5.-.1+.5)-.5,d=abs(fr)*5.,l=1.-smoothstep(vec2(.35),vec2(.75),d); R+=wa*max(l.x,l.y)*f3; H+=wa*h.x; vec2 g=h.yz*.15-sign(fr)*smoothstep(.15,.5,d)*smoothstep(1.,.6,d)*.20*f3; G+=wa*(a==0?vec3(0.,g.y,g.x):a==1?vec3(g.x,0.,g.y):vec3(g,0.)); }
  cR=(mix(.90,.69,f1)+.42*H+.08*R)*(.85+.28*W.x); cA=mix(.84,.52,f1)+.62*H; G-=gLN*dot(G,gLN); return normalize(gLN-G*s); }
`;
// Hairline scratches on the face a point lies on, long axis along the barrel. Returns 0..1
export const SCRATCH = /*glsl*/`
float scratch(vec3 p,float px){ vec3 w=abs(gLN); vec2 q=w.x>w.y&&w.x>w.z?p.zy:w.y>w.z?p.zx:p.xy; float s=0.; for(int i=0;i<3;i++){ float fi=float(i),N=i==0?2100.:i==1?1300.:800.,f=1.-smoothstep(.5,1.3,N*px*.7); if(f<=0.) continue; float a=i==0?.12:i==1?-.55:1.05,c=cos(a),n=sin(a); vec2 u=vec2(c*q.x+n*q.y,c*q.y-n*q.x); u.y+=u.x*u.x*(1.5-fi)*1.4+.0012*vq(u*90.); float l=floor(u.y*N); vec2 h=h22(vec2(l,fi*31.)); float x=u.x*(26.+30.*h.x)+h.y*50.,e=floor(x); vec2 k=h22(vec2(l+7.,e)); float on=step(.90,k.x); x-=e; s=max(s,on*f*(.35+.65*k.y)*(1.-abs(fract(u.y*N)*2.-1.))*smoothstep(0.,.2,x)*smoothstep(1.,.5,x)); } return s; }
`;
// Sawn and round timber cut from a solid log. c = metres (across, across, along the grain); g = slope in the same axes
export const TIMBER = /*glsl*/`
void timber(vec3 c,float sd,float px,out vec3 a,out vec3 g,out float h,out float ck){ float j=step(1e-4,vCol.y); vec2 of=j*vec2(.035+.05*fract(vCol.y*17.),.06*fract(vCol.y*43.)); vec3 o=vec3(sd,sd*1.7,sd*2.3);
  vec4 W=fbmd(vec3(c.xy*11.,c.z*1.9)+o,px*11.,3,.5),F=fbmd(vec3(c.xy*230.,c.z*8.)+o+W.x*3.,px*230.,4,.62),K=vec4(1.,0.,0.,0.),K2=K; if(px<.02) K=nd(vec3(c.xy*24.,c.z*1.35)+o+W.x*1.3); if(px<.006) K2=nd(vec3(c.xy*61.,c.z*3.1)+o+9.);
  float r=length(c.xy-of)+W.x*.016,fr=1.-smoothstep(.25,.6,px*170.),t=fract(r*170.),lw=smoothstep(.35,.92,t)*smoothstep(1.,.96,t); lw=mix(.36,lw,fr);
  float d1=K.x-.5,d2=K2.x-.5,m=smoothstep(.47,.66,W.x),w1=.013*m+px*7.,w2=.014+px*12.,c1=m*exp(-d1*d1/(w1*w1)),c2=.55*exp(-d2*d2/(w2*w2))*smoothstep(.62,.45,W.x); ck=max(c1,c2);
  h=.5*F.x+.25*lw-ck; g=F.yzw*vec3(230.,230.,8.)*.00034*(.6+.8*W.x)+K.yzw*vec3(24.,24.,1.35)*2.*d1/(w1*w1)*c1*.0005+K2.yzw*vec3(61.,61.,3.1)*2.*d2/(w2*w2)*c2*.0002;
  a=mix(vec3(.115,.088,.062),vec3(.335,.285,.215),sat(F.x*1.15-.10+.22*(1.-lw))); a=mix(a,vec3(.235,.226,.208)*(.55+.9*F.x),smoothstep(.30,.62,W.x)*.72); a*=mix(1.,.70,lw*.8); a*=1.-.78*ck; }
// slope in any set of surface coordinates, carried to a world normal
vec3 slopeN(vec3 c,vec3 g,vec3 N){ vec3 d1=dFdx(vW),d2=dFdy(vW),p2=cross(d2,N),p1=cross(N,d1); float dt=dot(d1,p2); vec3 G=(p2*dot(g,dFdx(c))+p1*dot(g,dFdy(c)))/(abs(dt)<1e-12?1e-12:dt); float l=length(G); return normalize(N-G*min(1.,1.6/max(l,1e-4))); }
`;
