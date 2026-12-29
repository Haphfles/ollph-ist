// One sky shared by up to eight dragons. It knows nothing about dragons: it hands out seats, says who is here, and passes every move on to the others.
// The same rules run in two places: on this computer (online/local.mjs) and at Cloudflare (online/worker.js).
export const SEATS = 8, FORMAT = 1, QUIET = 45e3;
export const roomName = s => String(s || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24);
const word = s => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069<>]/g, '').trim().slice(0, 16) || 'Dragon';
// what a player may say about himself: a name, and the dragon he made if he made one
const tidy = o => { const g = o && typeof o.genes === 'object' && !Array.isArray(o.genes) ? o.genes : null; return { name: word(o?.name), genes: g && JSON.stringify(g).length < 2500 ? g : null, age: Math.min(1, Math.max(0, +o?.age || 0)) }; };
export class Table {
  // keep(socket, data): remembered with the socket if the host puts the room to sleep
  constructor(keep = () => { }) { this.keep = keep; this.at = new Map(); }
  add(s, was) { this.at.set(s, { id: was?.id ?? -1, me: was?.me || null, seen: Date.now(), n: 30, m: 6, t: Date.now() }); }
  drop(s) { const p = this.at.get(s); if (!this.at.delete(s) || p.id < 0) return; this.tell({ t: 'out', id: p.id }); }
  tell(o, but) { const d = typeof o === 'object' && !(o instanceof Uint8Array) ? JSON.stringify(o) : o; for (const [s, p] of this.at) if (s !== but && p.id >= 0) try { s.send(d); } catch { } }
  end(s, code, why) { this.drop(s); try { s.close(code, why); } catch { } }
  // whoever has not been heard from for a while has gone, whatever his connection says
  sweep() { const now = Date.now(); for (const [s, p] of [...this.at]) if (now - p.seen > QUIET) this.end(s, 4003, 'quiet'); }
  hear(s, d) {
    const p = this.at.get(s); if (!p) return; const now = Date.now(), dt = (now - p.t) / 1000; p.t = p.seen = now; p.n = Math.min(30, p.n + dt * 18); p.m = Math.min(6, p.m + dt * .8);
    if (typeof d !== 'string') { const b = d instanceof Uint8Array ? d : new Uint8Array(d); if (p.id < 0 || b.length < 2 || b.length > 80 || (p.n -= 1) < 0) return; const o = new Uint8Array(b.length + 1); o[0] = p.id; o.set(b, 1); return this.tell(o, s); }
    if (d.length > 4000 || (p.m -= 1) < 0) return this.end(s, 4004, 'too much'); let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return;
    if (m.t === 'hi' && p.id < 0) {
      if (m.v !== FORMAT) return this.end(s, 4002, 'version'); this.sweep(); const used = new Set([...this.at.values()].map(q => q.id)); let id = 0; while (used.has(id)) id++; if (id >= SEATS) return this.end(s, 4001, 'full');
      p.id = id; p.me = tidy(m.me); this.keep(s, { id, me: p.me }); s.send(JSON.stringify({ t: 'you', id, all: [...this.at].filter(([q, o]) => q !== s && o.id >= 0).map(([, o]) => ({ id: o.id, me: o.me })) })); this.tell({ t: 'in', id, me: p.me }, s);
    } else if (m.t === 'me' && p.id >= 0) { p.me = tidy(m.me); this.keep(s, { id: p.id, me: p.me }); this.tell({ t: 'me', id: p.id, me: p.me }, s); }
  }
}
