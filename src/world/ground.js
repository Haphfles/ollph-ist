// Live soil and grass. Every pixel evaluates cellular clods, Musgrave fBm and blade streaks with exact slopes: nothing is baked, nothing tiles.
export const GROUND = /*glsl*/`
vec3 nd2(vec2 p){ vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.),v=30.*f*f*(f*(f-2.)+1.); ivec2 c=ivec2(i);
  float a=texelFetch(uTab,c&255,0).r,b=texelFetch(uTab,(c+ivec2(1,0))&255,0).r,k=texelFetch(uTab,(c+ivec2(0,1))&255,0).r,d=texelFetch(uTab,(c+ivec2(1,1))&255,0).r,k4=a-b-k+d;
  return vec3(a+(b-a)*u.x+(k-a)*u.y+k4*u.x*u.y,v*vec2(b-a+k4*u.y,k-a+k4*u.x)); }
vec3 fbmd2(vec2 p,float px,int o,float H){ float a=.5,f=1.,s=0.; vec2 g=vec2(0); mat2 J=mat2(1.); for(int i=0;i<o;i++){ float fd=1.-smoothstep(.3,.8,f*px); if(fd<=0.){ s+=a*.5; break; } vec3 n=nd2(J*p+float(i)*5.1); s+=a*mix(.5,n.x,fd); g+=a*fd*(n.yz*J); a*=H; J=mat2(1.6,1.2,-1.2,1.6)*J; f*=2.; } return vec3(s,g); }
vec4 h42(vec2 p){ vec4 q=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099)); q+=dot(q,q.wzxy+33.33); return fract((q.xxyz+q.yzzw)*q.zywx); }
// broken lumps: uneven six-sided cells with tilted, bevelled tops. x = height, yz = slope, w = id
vec4 clod(vec2 p,float s,float den){ vec2 b=floor(p-.5); vec4 B=vec4(0); for(int j=0;j<4;j++){ vec2 c=b+vec2(j&1,j>>1); vec4 k=h42(mod(c,1024.)+s*17.); if(k.w>den) continue;
  float sz=mix(.27,.62,k.z*k.z),kw=k.w/den,an=kw*40.,ca=cos(an),sa=sin(an); mat2 R=mat2(ca,-sa,sa,ca); vec2 r=R*(p-c-.5-(k.xy-.5)*2.*min(.5,1.-1.15*sz))/sz;
  vec3 m=.90+.40*fract(kw*vec3(7.,13.,29.)),m2=.90+.40*fract(kw*vec3(17.,41.,53.)),d=vec3(r.x,-.5*r.x+.866*r.y,-.5*r.x-.866*r.y),q1=d*m,q2=-d*m2; float a1=max(q1.x,max(q1.y,q1.z)),a2=max(q2.x,max(q2.y,q2.z)),dm=1.-max(a1,a2); if(dm<=0.) continue;
  vec2 tl=(fract(kw*vec2(91.,67.))-.5)*1.1; float tp=.70+dot(r,tl),sd=dm*2.5,t=sat(.5+(sd-tp)/.7),h=(mix(sd,tp,t)-.175*4.*t*(1.-t)*.5)*sz; if(h>B.x){ vec3 w=a1>a2?step(a1,q1)*m:-step(a2,q2)*m2; vec2 gl=mix(-2.5*vec2(w.x-.5*(w.y+w.z),.866*(w.y-w.z)),tl,t); B=vec4(h,gl*R,fract(kw*131.)); } } return B; }
// Large lumps are drawn into a rolling map around the player (one strip at a time as they walk): x = height, yz = slope, w = lump tint
uniform sampler2D tGnd; uniform vec2 uGC; const float GW=25.6;
vec4 lumps(vec2 p,float f1,float f2){ vec3 n0=nd2(p*1.9),n1=nd2(p*5.1+9.); vec2 w=p+.05*vec2(n0.x,n1.x); vec4 c1=vec4(.1,0.,0.,.5),c2=c1; if(f1>0.) c1=mix(c1,clod(w*5.,1.,.55),f1); if(f2>0.) c2=mix(c2,clod(w*12.,2.,.62),f2); float k=1.-.55*sat(c1.x*5.);
  return vec4((n0.x*.6+n1.x*.4)*.34+c1.x*.36+c2.x*.25*k+.04,(n0.yz*1.14+n1.yz*2.04)*.34+c1.yz*1.8+c2.yz*3.*k,c2.w*sat(c2.x*6.)); }
// p in metres, px = pixel footprint in metres. g = d(height)/d(metre)
void soil(vec2 p,float px,out vec3 a,out float h,out vec2 g,out float r,out float ao){
  vec4 L,c3=vec4(.1,0.,0.,.5),c4=c3,c5=c3,f=1.-smoothstep(vec4(.22),vec4(.62),vec4(12.,27.,60.,130.)*px); vec2 e=abs(p-uGC); float in1=1.-smoothstep(11.3,12.2,max(e.x,e.y)); if(in1<1.) L=lumps(p,1.-smoothstep(.3,.8,5.*px),f.x); if(in1>0.){ vec4 l=textureLod(tGnd,p/GW,0.); l.yz*=mix(.45,1.,f.x); L=in1<1.?mix(L,l,in1):l; }
  vec3 gr=fbmd2(p*17.+3.,px*17.,5,.62); vec2 v=p+.010*gr.x; if(f.y>0.) c3=mix(c3,clod(v*27.,3.,.70),f.y); if(f.z>0.) c4=mix(c4,clod(v*60.,4.,.72),f.z); if(f.w>0.) c5=mix(c5,clod(v*130.,5.,.75),f.w);
  h=L.x+c3.x*.13+c4.x*.07+c5.x*.026+(gr.x-.5)*.10; g=L.yz+c3.yz*3.5+c4.yz*4.2+c5.yz*3.4+gr.yz*1.7; float n0=vq(p*1.9);
  float dry=smoothstep(.24,.74,h-(n0-.5)*.14+.22*(gr.x-.5)); a=mix(vec3(.034,.026,.020),vec3(.128,.102,.077),dry); a*=.72+.24*(L.w+c3.w*sat(c3.x*8.))+.46*gr.x; a*=mix(vec3(1.),vec3(1.07,.98,.88),n0);
  float st=step(.965,c3.w)*sat(c3.x*9.),s2=step(.965,c4.w)*sat(c4.x*9.); a=mix(a,mix(vec3(.08,.074,.066),vec3(.17,.155,.135),gr.x),st); a=mix(a,vec3(.14,.13,.11),s2);
  r=mix(.80,.97,dry)-.22*st; ao=mix(.34,1.,smoothstep(.12,.46,h))*mix(.72,1.,smoothstep(0.,.06,c3.x+c4.x*.5)); }
// short sward: seven overlaid directions of tapering, curved blades over tussocks. g is a slope (no units)
void turfS(vec2 p,float px,out vec3 a,out float h,out vec2 g,out float ao){ vec3 T=fbmd2(p*3.1,px*3.1,5,.56); float t=T.x/.96,fb=1.-smoothstep(.55,1.5,64.*px),hh=.52,y=.55; g=T.yz*3.1*.05;
  if(fb>0.){ float H=0.,Y=0.; vec2 G=vec2(0),pw=p+.03*vec2(T.x,T.y*.3); const mat2 M=mat2(-.7374,.6755,-.6755,-.7374); mat2 R=mat2(1.); for(int i=0;i<7;i++){ float fi=float(i); vec2 u=(R*pw+fi*1.73)*vec2(78.,7.5); u.x+=1.1*sin(u.y*.8+fi*2.); float c=floor(u.x),x=u.x-c-.5; u.y+=h21(vec2(mod(c,1024.),fi))*61.; float rw=floor(u.y),s=u.y-rw; vec2 k=h22(vec2(mod(c,1024.),mod(rw,1024.))+fi*7.);
      float wd=mix(.52,.10,s*s)*(.7+.5*k.y),d=x/wd; if(k.x>.42&&abs(d)<1.){ float l=(.25+.75*k.x)*(1.-.62*abs(d))*smoothstep(0.,.18,s)*(1.-.45*s); if(l>H){ H=l; Y=k.y; G=(vec2(-d*1.0,(k.x-.5)*.5))*R; } } R=M*R; }
    hh=mix(hh,H,fb); y=mix(y,Y,fb); g+=G*fb; }
  h=hh*.60+t*.36+.01; vec3 gc=mix(vec3(.050,.080,.019),vec3(.118,.155,.038),y),dc=mix(vec3(.17,.135,.062),vec3(.25,.21,.115),y); a=mix(gc,dc,smoothstep(.45,.75,t*.65+y*.42)); a=mix(vec3(.034,.030,.014),a,smoothstep(.10,.60,hh)); ao=mix(.42,1.,smoothstep(.08,.62,hh)); }
// soil on loose clods, in object space
void soil3(vec3 p,float px,out vec3 a,out vec3 g,out float ao){ vec4 A=ridged(p*21.,px*21.,4,.55),B=fbmd(p*48.+5.,px*48.,5,.62); float h=.55*(1.-A.x)+.6*B.x; g=-A.yzw*21.*.0045+B.yzw*48.*.0034; a=mix(vec3(.026,.020,.015),vec3(.098,.077,.057),smoothstep(.28,.72,h))*(.72+.5*B.x); ao=mix(.5,1.,smoothstep(.22,.55,h)); }
`;
// ground swell shared by the terrain mesh and everything standing on it: x = metres, yz = slope
export const DISP = /*glsl*/`
vec3 dispG(vec2 p,vec4 w,float dist){ float f=(1.-smoothstep(14.,24.,dist))*(1.-.62*uSnow)*(1.-w.z); if(f<=0.) return vec3(0); vec3 a=nd2(p*1.7+3.),b=nd2(p*4.3+11.); a.x-=.5; b.x-=.5; float n=1.-smoothstep(4.,7.,dist); return f*(mix(.030,.105,w.y)*vec3(a.x,a.yz*1.7)+n*mix(.020,.040,w.y)*vec3(b.x,b.yz*4.3)); }
float disp(vec2 p,vec4 w,float dist){ return dispG(p,w,dist).x; }`;
