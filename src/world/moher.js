// What people built on the Cliffs of Moher: O'Brien's Tower on the highest headland, and the old signal tower out on Hag's Head. The cliffs themselves are part of the ground (isle.js, world.js).
import * as THREE from 'three';
import { V3, makeMat, add, scene } from '../engine/core.js'; import { Builder } from '../engine/geo.js'; import { ORG, isle } from './isle.js';
const T4 = (x, y, z, a = 0) => new THREE.Matrix4().makeRotationY(a).setPosition(x, y, z), box = (B, w, h, d, x, y, z, a = 0, m = 0) => B.add(new THREE.BoxGeometry(w, h, d), T4(x, y, z, a), m), drum = (B, r0, r1, h, x, y, z, n = 40, m = 0) => B.add(new THREE.CylinderGeometry(r1, r0, h, n, 1), T4(x, y + h / 2, z), m);
// a round tower with a slimmer stair turret against it, both with battlements
function obrien() {
  const B = new Builder(), crown = (r, y, x, z, n, w, h) => { drum(B, r, r + .16, .34, x, y - .34, z); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; box(B, w, h, .42, x + Math.sin(a) * (r - .06), y + h / 2, z + Math.cos(a) * (r - .06), a); } };
  drum(B, 3.75, 3.45, 11.2, 0, -3, 0); crown(3.45, 8.2, 0, 0, 14, .92, .95); drum(B, 1.42, 1.30, 13.9, 3.2, -3, 1.5, 24); crown(1.30, 10.9, 3.2, 1.5, 7, .62, .72);
  for (const [a, y, w, h] of [[.4, 1.1, 1.05, 2.2], [2.0, 4.9, .6, 1.5], [3.4, 4.9, .6, 1.5], [4.7, 4.9, .6, 1.5], [5.9, 4.9, .6, 1.5], [3.4, 1.5, .5, 1.2], [5.0, 1.5, .5, 1.2]]) { const r = 3.75 - (y + 3) * .027; box(B, w, h, .3, Math.sin(a) * (r - .08), y, Math.cos(a) * (r - .08), a, 1); box(B, w + .5, .26, .36, Math.sin(a) * r, y + h / 2 + .13, Math.cos(a) * r, a); box(B, w + .36, .16, .40, Math.sin(a) * r, y - h / 2 - .08, Math.cos(a) * r, a); }
  drum(B, 6.4, 6.2, 3.5, .8, -3.1, .4, 48); return { g: B.build(), top: [[3.3, 8.1], [6.2, .4]], r: 7 };
}
// square, roofless and broken down at one corner
function signal() {
  const B = new Builder(), H = [8.4, 7.1, 8.0, 5.2]; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, n = 7; for (let i = 0; i < n; i++) { const u = (i + .5) / n - .5, h = H[k] + (H[(k + 1) % 4] - H[k]) * (u + .5) + ((i * 7 + k * 5) % 4) * .28 - .4, hole = i === 3; const x = Math.sin(a) * 2.9 + Math.cos(a) * u * 6, z = Math.cos(a) * 2.9 - Math.sin(a) * u * 6; if (hole) { box(B, .87, 3 + 1.2, .8, x, -.9, z, a); box(B, .87, h - 3.4, .8, x, 3.4 + (h - 3.4) / 2, z, a); } else box(B, .87, h + 3, .8, x, h / 2 - 1.5, z, a); } } return { g: B.build(), top: [], r: 4 };
}
const SITES = [[-95834.5, 46513.5, obrien], [-98215, 49165, signal]];
class Moher {
  init() {
    this.mat = makeMat({ decl: 'float ch(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); }', surf: `vec3 n0=normalize(vLN); float a=atan(vL.x,vL.z),R=length(vL.xz); bool rd=abs(n0.y)<.5; vec2 u=abs(n0.y)>.6?vL.xz:vec2(abs(n0.x)>abs(n0.z)?vL.z:vL.x,vL.y); if(rd&&abs(dot(n0,normalize(vec3(vL.x,0.,vL.z))))>.97&&R>3.) u.x=a*R; float px=length(fwidth(u)),row=floor(u.y/.27+.35*(vn(u*.7)-.5)); u.x+=ch(vec2(row,3.))*.9; float w=.42+.34*ch(vec2(row,9.)),c=floor(u.x/w); vec2 f=vec2(fract(u.x/w)*w,fract(u.y/.27+.35*(vn(vec2(u.x-ch(vec2(row,3.))*.9,u.y)*.7)-.5))*.27),e=min(f,vec2(w,.27)-f); float id=ch(vec2(c,row)),far=smoothstep(.05,.22,px),j=mix(smoothstep(.004,.030,min(e.x,e.y)+.010*(vn(u*17.)-.5)),.82,far),g=fbm3(vL*5.3+id*9.),k=fbm3(vL*31.);
      s.alb=mix(vec3(.150,.135,.112),vec3(.300,.272,.225),mix(id,.5,far)*.6+g*.5)*(.72+.5*k); s.alb=mix(s.alb,vec3(.225,.150,.095),.45*step(.78,id)*(1.-far)); s.alb=mix(vec3(.070,.064,.055),s.alb,j); s.alb=mix(s.alb,vec3(.42,.42,.36),.55*smoothstep(.60,.72,fbm3(vL*2.1+4.))); s.alb=mix(s.alb,vec3(.33,.24,.06),.5*smoothstep(.66,.74,vn3(vL*6.3))*smoothstep(.2,.8,n0.y+.5)); s.rough=.92; s.ao=(.45+.55*j)*mix(.55,1.,smoothstep(-.2,1.4,vL.y)); vec3 q=vec3(vn3(vL*23.),vn3(vL*23.+7.),vn3(vL*23.+13.))-.5; s.N=normalize(gn+q*.5*(1.-far)+vec3(0.,(f.y<.05?-1.:f.y>.22?1.:0.)*.35*(1.-far),0.)); if(vMat>.5){ s.alb=vec3(.012,.011,.010); s.rough=.5; s.ao=.6; }` });
    this.at = SITES.map(([x, z, make]) => { const o = make(), m = add(new THREE.Mesh(o.g, this.mat), 2); m.visible = false; return { ...o, x, z, m, y: null }; });
  }
  // how high he would stand, if he came down on one
  top(x, z) { for (const o of this.at || []) if (o.y !== null) { const d = Math.hypot(x + ORG.x - o.x, z + ORG.z - o.z); if (d < o.r) for (const [r, y] of o.top) if (d < r) return o.y + y; } return null; }
  update(p) { for (const o of this.at) { const x = o.x - ORG.x, z = o.z - ORG.z, d = this.d = Math.hypot(p.x - x, p.z - z); if (d > 6000) { o.m.visible = false; o.y = null; continue; } if (d < 1500 || o.y === null) o.y = isle(x, z)[0]; o.m.position.set(x, o.y, z); o.m.updateMatrixWorld(); o.d = d; } }
  cull(vis) { for (const o of this.at) { o.m.visible = o.y !== null && o.y > 20 && vis(o.m.position.x, o.y + 4, o.m.position.z, 14); o.m.userData.sl = o.d < 400 ? 2 : 0; } }
}
export const moher = new Moher();
