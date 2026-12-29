// Flying with others: who is here, what we tell them, and what they tell us. The rooms themselves are in the folder "online".
import * as THREE from 'three';
import { V3, clamp } from '../engine/core.js'; import { ORG } from '../world/isle.js'; import { brief } from '../characters/dragon-genes.js'; import { Other, pack, unpack, GROWN } from './other.js'; import { span } from './guide.js';
// The address of the rooms on the internet. Games opened from this computer or this Wi-Fi use the rooms in the local server instead.
const HOME = 'wss://ollpheist-online.rafael19ferla.workers.dev';
const $ = q => document.querySelector(q), KEY = 'ollpheist-player', FORMAT = 1, HALL = 'oconnell-', here = location.protocol === 'http:' && /^(localhost|127\.0\.0\.1|10\.[\d.]+|192\.168\.[\d.]+|172\.(1[6-9]|2\d|3[01])\.[\d.]+|[\w-]+\.local)$/.test(location.hostname), SERVER = here ? `ws://${location.host}` : HOME, code = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), v => 'abcdefghjkmnpqrstuvwxyz23456789'[v % 31]).join(''), clean = s => String(s || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24), HIDDEN = 20e3, IDLE = 300;
const recall = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } }, esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
export class Online {
  // g: fly, D, bones, fire, r, cam, nest, say(text), go(place), start(), landed()
  constructor(g) {
    this.g = g; this.P = new Map(); this.id = -1; this.ws = null; this.on = false; this.room = ''; this.friends = clean(new URLSearchParams(location.search).get('room')); this.t0 = performance.now(); this.sent = -9; this.vel = V3(); this.prev = V3(); this.can = !!SERVER && 'WebSocket' in window; this.key = ''; this.tries = 0; this.acc = 0; this.el = $('#p-net'); $('#bar [data-p=net]').hidden = !this.can; if (!this.can) return; this.panel();
    document.addEventListener('visibilitychange', () => { clearTimeout(this.nap); if (document.hidden) { if (this.room) this.nap = setTimeout(() => { this.back = this.room; this.quit(); }, HIDDEN); } else if (this.back) { const r = this.back; this.back = ''; this.join(r, true); } }); addEventListener('pagehide', () => this.quit());
  }
  get now() { return (performance.now() - this.t0) / 1000; }
  // ---- the panel
  panel() {
    const el = this.el; el.addEventListener('submit', e => { e.preventDefault(); this.press('go'); }); el.addEventListener('click', e => { const n = e.target.closest('button')?.dataset.n; if (n && n !== 'go') this.press(n); }); el.addEventListener('input', e => { if (e.target.name === 'who') { this.name = e.target.value.trim().slice(0, 16); try { localStorage.setItem(KEY, this.name); } catch { } } }); this.name = recall() || this.g.nest.saved?.name || ''; this.draw();
  }
  link(r) { return `${location.origin}${location.pathname}?room=${r}`; }
  draw() {
    const el = this.el, n = this.P.size; if (!this.room) { el.innerHTML = `<form><h2>${this.friends ? 'Your friends are waiting' : 'Fly with others'}</h2><p>${this.friends ? 'You were sent a link to a sky of their own.' : 'Up to eight dragons share the sky over O’Connell Street.'}</p><label>Your name<input name="who" maxlength="16" autocomplete="off" spellcheck="false" value="${esc(this.name || '')}"></label><button class="egg" data-n="go">${this.friends ? 'Join them' : 'Fly online'}</button><button type="button" class="alt" data-n="${this.friends ? 'all' : 'mine'}">${this.friends ? 'Fly with everyone instead' : 'Only with friends'}</button></form>`; return; }
    const mine = !this.room.startsWith(HALL); el.innerHTML = `<h2>${!this.on ? 'Joining' : n ? `${n + 1} dragons here` : 'Nobody else yet'}</h2>${this.on && !n ? `<p>${mine ? 'Send your friends the link and they will arrive here.' : 'Others will arrive as they join. A link brings your friends to this sky.'}</p>` : ''}<ul>${[...this.P.values()].map(o => `<li><span>${esc(o.me.name)}</span><i data-w="${o.id}"></i></li>`).join('')}</ul><button class="egg" data-n="copy">Copy the link for friends</button><input class="ln" readonly hidden aria-label="Link for friends" value="${esc(this.link(this.room))}"><button class="alt" data-n="off">Fly alone again</button>`;
  }
  async press(n) {
    if (n === 'copy') { const t = this.link(this.room), i = this.el.querySelector('.ln'); try { await navigator.clipboard.writeText(t); this.el.querySelector('[data-n=copy]').textContent = 'Link copied'; } catch { i.hidden = false; i.select(); } return; }
    if (n === 'off') { this.quit(); this.friends = ''; this.draw(); return; } document.activeElement?.blur?.(); const r = n === 'mine' ? code() : n === 'all' ? '' : this.friends; if (n === 'all') this.friends = ''; if (n === 'mine') { this.fresh = true; } this.g.start(); this.join(r);
  }
  // ---- coming and going
  me() { const N = this.g.nest, own = N.own; return { name: this.name || (own && N.saved.name) || 'Dragon', genes: own ? brief(N.saved.genes) : null, age: own ? N.age : GROWN }; }
  join(room, quiet, k = 1) {
    this.drop(); this.room = room || HALL + k; this.want = room; this.draw(); const ws = this.ws = new WebSocket(`${SERVER}/play?room=${this.room}`); ws.binaryType = 'arraybuffer'; const slow = setTimeout(() => ws.close(), 9000);
    ws.onopen = () => { const m = this.me(); this.key = JSON.stringify([m.name, m.genes]); ws.send(JSON.stringify({ t: 'hi', v: FORMAT, me: m })); };
    ws.onmessage = e => { if (ws !== this.ws) return; if (typeof e.data !== 'string') { const b = new Uint8Array(e.data), o = this.P.get(b[0]), m = o && unpack(b.subarray(1)); if (m) o.hear(m, this.now); return; } let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'you') { clearTimeout(slow); this.on = true; this.id = m.id; this.tries = 0; this.sent = -9; for (const o of m.all) this.meet(o.id, o.me); if (!quiet) { this.g.arrive(m.id); const n = m.all.length; this.g.say(this.fresh ? 'Your own sky. The link is under Online' : n ? `${n} ${n > 1 ? 'dragons' : 'dragon'} here already` : 'You are the first one here'); this.fresh = false; } this.draw(); }
      if (m.t === 'in') { this.meet(m.id, m.me); this.g.say(`${this.P.get(m.id).me.name} is here`); this.draw(); } if (m.t === 'me') { const o = this.P.get(m.id), S = o && [o.S, o.last, o.off]; this.meet(m.id, m.me); const q = this.P.get(m.id); if (S && q !== o) [q.S, q.last, q.off] = S; this.draw(); } if (m.t === 'out') { const o = this.P.get(m.id); if (o) { this.g.say(`${o.me.name} has left`); this.lose(m.id); this.draw(); } } };
    ws.onclose = e => { clearTimeout(slow); if (ws !== this.ws) return; const was = this.on; this.drop(); if (e.code === 4001 && !room && k < 40) return this.join('', quiet, k + 1); if (e.code === 4001) { this.g.say('That sky is full'); this.room = ''; } else if (e.code === 4002) { this.g.say('Reload the page to fly online'); this.room = ''; } else if (this.tries++ < 4) { if (was) this.g.say('Connection lost, trying again'); const r = this.room; this.redo = setTimeout(() => this.join(r.startsWith(HALL) ? '' : r, was || quiet), 1000 * 2 ** (this.tries - 1)); } else { this.g.say('Could not reach the others. You are flying alone'); this.room = ''; this.tries = 0; } this.draw(); };
  }
  drop() { clearTimeout(this.redo); const w = this.ws; this.ws = null; this.on = false; this.id = -1; if (w && w.readyState < 2) w.close(1000); for (const id of [...this.P.keys()]) this.lose(id); }
  quit() { clearTimeout(this.nap); this.drop(); this.room = ''; this.tries = 0; this.draw(); }
  meet(id, me) {
    if (!Number.isInteger(id) || id < 0 || id > 15 || !me) return; me = { name: String(me.name || 'Dragon').slice(0, 16), genes: me.genes && typeof me.genes === 'object' ? me.genes : null, age: clamp(+me.age || 0) }; const old = this.P.get(id); if (old && JSON.stringify(old.me.genes) === JSON.stringify(me.genes)) { old.me = me; old.tag.querySelector('b').textContent = me.name; return; } this.lose(id); const { D, bones, r, cam } = this.g, o = new Other(D, bones, id, me); this.P.set(id, o);
    o.tag = document.createElement('div'); o.tag.innerHTML = '<p><b></b><span></span></p><svg viewBox="-12 -12 24 24" aria-hidden="true"><path d="M-3-7 5 0-3 7"/></svg>'; o.tag.querySelector('b').textContent = me.name; $('#who').append(o.tag);
    /* his shaders are made ready before he is shown, so that nobody's game stops when he arrives */ const S = new THREE.Scene(); for (const m of o.dr.mesh) for (const k of [m.material, m.material.userData.depth]) S.add(new THREE.Mesh(m.geometry, k)); r.compileAsync(S, cam).catch(() => { }).then(() => { o.ready = true; });
  }
  lose(id) { const o = this.P.get(id); if (!o) return; this.P.delete(id); o.leave(); o.tag.remove(); }
  shift(dx, dz) { for (const o of this.P.values()) o.shift(dx, dz); this.prev.x -= dx; this.prev.z -= dz; }
  // ---- every frame. gaze: where his head is turned; spit: is he breathing fire; away: nobody has the reins
  update(dt, { eye, gaze, spit, away, idle, busy, sky, world, gap }) {
    const { fly, fire } = this.g; if (!this.room) return; { const p = fly.pos, k = 1 - Math.exp(-dt * 14); if (this.prev.distanceTo(p) > 60 + fly.v * dt * 3) this.vel.set(0, 0, 0); else for (const c of ['x', 'y', 'z']) this.vel[c] += ((p[c] - this.prev[c]) / dt - this.vel[c]) * k; this.prev.copy(p); }
    if (this.on && this.ws.readyState === 1 && !busy) this.tellAll(gaze, spit, away); if (idle > IDLE && this.on) { this.quit(); this.g.say('You left the others after five quiet minutes'); return; }
    const now = this.now, K = fire.k; for (const o of this.P.values()) { o.update(dt, now, eye); if (!o.seen) continue; const f = o.fly; o.dr.probe.update(world, sky, f.pos, .6, 4); const on = o.now.fire && f.jaw > .55; if (on && o.far < 900) { fire.k = o.fire; if (!o.jawed) fire.burst(f.mouth, f.jet, f.vel); fire.spit(dt, f.mouth, f.jet, f.vel); } else if (o.jawed) { fire.k = o.fire; fire.gasp(f.mouth, f.jet, f.vel); } o.jawed = on; } fire.k = K; this.tags(gap);
  }
  tellAll(gaze, spit, away) {
    const f = this.g.fly, t = this.now, d = t - this.sent; if (d < .099) return; const still = !spit && !this.spat && f.ground && Math.abs(f.v) < .05 && Math.abs(f.wy) < .02 && !(f.vy > .05 || f.vy < -.05) && this.vel.length() < .05; if (still && d < 1) return; this.sent = d < .15 ? this.sent + .1 : t; this.spat = spit; const N = this.g.nest; this.ws.send(pack(f, this.vel, gaze, { fire: spit, away, t, age: N.own ? N.age : GROWN }));
    if ((this.acc += d) > 2) { this.acc = 0; const m = this.me(), k = JSON.stringify([m.name, m.genes]); if (k !== this.key && !N.on) { this.key = k; this.ws.send(JSON.stringify({ t: 'me', me: m })); } for (const i of this.el.querySelectorAll('[data-w]')) { const o = this.P.get(+i.dataset.w); i.textContent = o?.last ? span(o.far) : ''; } }
  }
  // a name over every head, and an arrow at the edge of the picture towards the nearest one who is out of it
  tags(band = 1) {
    const { cam } = this.g, I = cam.matrixWorld.clone().invert(), f = 1 / Math.tan(cam.fov * Math.PI / 360), W = innerWidth, H = innerHeight, L = [...this.P.values()].filter(o => o.last && o.ready), v = V3(); let best = null; for (const o of L) { v.copy(o.fly.pos); v.y += 4.6 * o.size + 1 + o.far * .012; v.applyMatrix4(I); const q = Math.max(1, Math.abs(v.z)); o.u = v.x * f / cam.aspect / q; o.w = v.y * f / q; if (v.z > -1) { o.u = (Math.sign(v.x) || 1) * 9; o.w = 0; } o.out = Math.abs(o.u) > .97 || Math.abs(o.w) > band * .96; if (o.out && (!best || o.far < best.far)) best = o; }
    for (const o of L) { const e = o.tag, on = !o.out || o === best && !L.some(q => !q.out); if (o.shown !== on) { o.shown = on; e.style.display = on ? 'block' : ''; } if (!on) continue; const mx = 1 - 130 / W, my = band * (1 - 130 / H), a = Math.atan2(-o.w * H, o.u * W), x = (.5 + (o.out ? clamp(o.u, -mx, mx) : o.u) / 2) * W, y = (.5 - (o.out ? clamp(o.w, -my, my) : o.w) / 2) * H; e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; e.style.opacity = o.out ? .8 : clamp(1.25 - o.far / 9000, .35, 1); e.classList.toggle('out', o.out); if (o.out) e.lastChild.style.transform = `rotate(${a.toFixed(2)}rad)`; const s = o.far > 150 ? span(o.far) : ''; if (s !== o.said) e.querySelector('span').textContent = o.said = s; }
  }
  // the loudest breath besides one's own: how loud, and which way
  breath(eye, yaw) { let g = 0, p = 0; for (const o of this.P.values()) if (o.jawed) { const k = 26 / (o.far + 18); if (k > g) { g = k; p = Math.sin(Math.atan2(o.fly.pos.x - eye.x, -(o.fly.pos.z - eye.z)) + yaw) * .7; } } return [Math.min(.8, g), p]; }
}
