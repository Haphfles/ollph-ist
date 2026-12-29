// The name of the game, as tall as the sky and standing behind him on the opening shot: drawn in the last pass, under a mask of the dragon.
import * as THREE from 'three'; import { V3, clamp, lerp } from '../engine/core.js';
export class Title {
  constructor(post) { this.post = post; this.k = 0; this.r = 3.6; this.u = post.u; this.load(); }
  async load() {
    const F = '300px "Godless Cut"', T = 'Ollphéist'; try { await document.fonts.load(F, T); } catch { } const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = F; const m = g.measureText(T), l = m.actualBoundingBoxLeft, w = l + m.actualBoundingBoxRight, a = m.actualBoundingBoxAscent, h = a + m.actualBoundingBoxDescent, p = 40, s = 2048 / (w + p * 2);
    c.width = 2048; c.height = Math.round((h + p * 2) * s); g.scale(s, s); g.font = F; g.fillStyle = '#fff'; g.fillText(T, l + p, a + p); const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; this.r = c.width / c.height; this.u.tTitle.value = t; this.ready = true;
  }
  // always the same size in the same place, the middle of the screen: on the opening shot the camera is what moves, to frame him around it
  box() { const A = this.u.uAsp.value, b = this.u.uBand.value, H = Math.min((innerHeight <= 480 ? .29 : .42) * b, Math.min(.94, 1.62 / A) * A / this.r); return { x: .5, y: .5 + H * .04, w: H * this.r / A, h: H }; }
  // on: whether it should be there. first: the opening shot, where it stands behind him. dim: a panel is open in front of it
  update(dt, on, first, dim = 1) {
    const K = on && this.ready ? dim : 0, M = this.u.uTitleM; if (!this.k) M.value = first ? 1 : 0; else M.value = clamp(M.value + dt * (first ? 3 : -.6)); this.k = lerp(this.k, K, 1 - Math.exp(-dt * (K > this.k ? 1.5 : 4.5))); if (this.k < .002 && !K) this.k = 0; this.u.uTitleK.value = this.k; if (!this.k) return;
    const b = this.box(); this.u.uTitle.value.set(b.x, b.y, b.w, b.h);
  }
  // how far the camera has to turn, right and up, for his head to clear the top of the letters and his body to fall between the P and the H
  frame(cam, eye, q, fly, out) {
    const b = this.box(), t = Math.tan(cam.fov * Math.PI / 360), A = this.u.uAsp.value, I = q.clone().invert(), p = fly.rig.at('belly', V3(0, 2.4, -.6)).sub(eye).applyQuaternion(I), h = fly.rig.at('head', V3(0, 4.0, 3.6)).sub(eye).applyQuaternion(I); if (p.z > -1 || h.z > -1) return out;
    const X = (b.x - b.w * .013) * 2 - 1, Y = Math.min(b.y + b.h * .34 + .05, .5 + this.u.uBand.value * .42) * 2 - 1; out.x = clamp(Math.atan(p.x / -p.z) - Math.atan(X * t * A), -.5, .5); out.y = clamp(Math.atan(h.y / -h.z) - Math.atan(Y * t), -.5, .5); return out;
  }
}
