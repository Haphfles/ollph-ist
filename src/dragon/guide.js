// The place he was asked to find: a mark that hangs over it in the world, or waits at the edge of the picture while he looks another way.
import { V3, clamp } from '../engine/core.js'; import { ORG } from '../world/isle.js'; import { lowH } from '../world/world.js';
export const span = d => d < 1000 ? Math.max(10, Math.round(d / 10) * 10) + ' m' : d < 10000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 1000) + ' km';
export class Guide {
  constructor(el, say) { this.el = el; this.say = say; this.to = null; this.d = Infinity; el.innerHTML = '<i></i><svg viewBox="-24 -24 48 48" aria-hidden="true"><path class="d" d="M0-13 13 0 0 13-13 0z"/><path class="o" d="M0-5.5 5.5 0 0 5.5-5.5 0z"/><path class="a" d="M17-7 24 0 17 7"/></svg><p><b></b><span></span></p>'; [this.stem, this.svg, this.p] = el.children; this.way = el.querySelector('.a'); [this.b, this.s] = this.p.children; }
  set(t) { this.to = t; this.d = Infinity; this.el.hidden = !t; if (t) this.b.textContent = t.name; }
  update(cam, fly, band) {
    const t = this.to; if (!t) return; const x = t.x - ORG.x, z = t.z - ORG.z; this.d = Math.hypot(x - fly.pos.x, z - fly.pos.z); if (this.d < (t.r || 260)) { this.set(null); this.say(t.name); this.arrived?.(t); return; }
    const I = cam.matrixWorld.clone().invert(), f = 1 / Math.tan(cam.fov * Math.PI / 360), W = innerWidth, H = innerHeight, g = lowH(x, z), top = V3(x, g + (t.h || 90), z).applyMatrix4(I), foot = V3(x, g, z).applyMatrix4(I), back = top.z > -1; let u = top.x * f / cam.aspect / Math.max(1, Math.abs(top.z)), v = top.y * f / Math.max(1, Math.abs(top.z)); if (back) { u = (Math.sign(top.x) || 1) * 9; v = 0; }
    /* off to one side or behind: wait at the edge and point the way */ const mx = 1 - 210 / W, my = band * (1 - 150 / H), out = Math.abs(u) > mx || Math.abs(v) > my, a = Math.atan2(-v * H, u * W); u = clamp(u, -mx, mx); v = clamp(v, -my, my); const px = (.5 + u / 2) * W, py = (.5 - v / 2) * H; this.el.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`; this.way.style.display = out ? '' : 'none'; if (out) this.way.setAttribute('transform', `rotate(${(a * 57.3).toFixed(1)})`);
    const l = out || foot.z > -1 ? 0 : (.5 - foot.y * f / -foot.z / 2) * H - py; this.stem.style.height = l > 26 ? Math.min(l - 13, H) + 'px' : 0; const s = span(this.d); if (s !== this.shown) this.s.textContent = this.shown = s;
  }
}
