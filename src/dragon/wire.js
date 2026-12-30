// The line between a phone and the computer it steers. They meet in a room of their own; then, on the same Wi-Fi, they talk to each other directly,
// and the room only carries on when they cannot. Used by both ends: src/dragon/phone.js on the computer and src/dragon/pad-phone.js on the phone.
import { SERVER, FORMAT } from './rooms.js';
export class Wire {
  // who: 'Screen' or 'Phone'. on: here(bool), word(Uint8Array)
  constructor(who, room, on) { this.who = who; this.room = 'pad-' + room; this.on = on; this.id = -1; this.peer = -1; this.tries = 0; this.open(); }
  get direct() { return this.dc?.readyState === 'open'; }
  open() {
    if (this.done) return; const ws = this.ws = new WebSocket(`${SERVER}/play?room=${this.room}`); ws.binaryType = 'arraybuffer'; const slow = setTimeout(() => ws.close(), 9000);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hi', v: FORMAT, me: { name: this.who } }));
    ws.onmessage = e => { if (ws !== this.ws) return; if (typeof e.data !== 'string') { const b = new Uint8Array(e.data); if (b[0] === this.peer) this.on.word(b.subarray(1)); return; } let m; try { m = JSON.parse(e.data); } catch { return; } const other = p => p?.name === (this.who === 'Phone' ? 'Screen' : 'Phone');
      if (m.t === 'you') { clearTimeout(slow); this.tries = 0; this.id = m.id; const p = m.all.filter(o => other(o.me)).pop(); if (p) this.meet(p.id); } else if (m.t === 'in' && other(m.me)) this.meet(m.id); else if (m.t === 'me' && m.id === this.peer && m.me?.genes?.sdp) this.hear(m.me.genes); else if (m.t === 'out' && m.id === this.peer) { this.peer = -1; this.hang(); this.on.here(false); } };
    ws.onclose = () => { clearTimeout(slow); if (ws !== this.ws || this.done) return; this.ws = null; if (!this.direct && this.peer >= 0) { this.peer = -1; this.on.here(false); } this.redo = setTimeout(() => this.open(), Math.min(8000, 700 * 2 ** this.tries++)); };
  }
  meet(id) { this.hang(); this.peer = id; this.on.here(true); if (this.who === 'Phone') this.call(); }
  // ---- directly. No outside server is asked for anything, so this works between devices that share a network
  peerc() { if (!globalThis.RTCPeerConnection) return null; const pc = this.pc = new RTCPeerConnection(); pc.onconnectionstatechange = () => { if (pc === this.pc && /failed|closed/.test(pc.connectionState)) this.hang(); }; return pc; }
  take(dc) { dc.binaryType = 'arraybuffer'; dc.onmessage = e => { if (typeof e.data !== 'string') this.on.word(new Uint8Array(e.data)); }; this.dc = dc; }
  async tell(pc) { await new Promise(r => { if (pc.iceGatheringState === 'complete') return r(); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') r(); }); setTimeout(r, 1500); }); const d = pc.localDescription, s = JSON.stringify({ t: 'me', me: { name: this.who, genes: { kind: d.type, sdp: d.sdp } } }); if (pc === this.pc && s.length < 2400 && this.ws?.readyState === 1) this.ws.send(s); }
  async call() { const pc = this.peerc(); if (!pc) return; try { this.take(pc.createDataChannel('pad', { ordered: false, maxRetransmits: 0 })); await pc.setLocalDescription(await pc.createOffer()); await this.tell(pc); } catch { this.hang(); } }
  async hear(g) { try { if (g.kind === 'answer') { if (this.pc?.signalingState === 'have-local-offer') await this.pc.setRemoteDescription({ type: 'answer', sdp: g.sdp }); return; } if (g.kind !== 'offer' || this.who === 'Phone') return; this.hang(); const pc = this.peerc(); if (!pc) return; pc.ondatachannel = e => this.take(e.channel); await pc.setRemoteDescription({ type: 'offer', sdp: g.sdp }); await pc.setLocalDescription(await pc.createAnswer()); await this.tell(pc); } catch { this.hang(); } }
  hang() { const p = this.pc; this.pc = this.dc = null; try { p?.close(); } catch { } }
  send(b) { if (this.direct) { try { this.dc.send(b); return true; } catch { } } if (this.ws?.readyState === 1 && this.peer >= 0) { this.ws.send(b); return true; } return false; }
  close() { this.done = true; clearTimeout(this.redo); this.hang(); const w = this.ws; this.ws = null; if (w && w.readyState < 2) w.close(1000); }
}
