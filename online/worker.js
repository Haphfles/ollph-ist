// The room at Cloudflare. Each room is one Durable Object; it sleeps, and costs nothing, while nobody in it says anything.
import { DurableObject } from 'cloudflare:workers'; import { Table, roomName } from './room.js';
export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.table = new Table((s, d) => s.serializeAttachment(d)); for (const s of ctx.getWebSockets()) this.table.add(s, s.deserializeAttachment()); }
  async fetch() { const [a, b] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(b); this.table.add(b); return new Response(null, { status: 101, webSocket: a }); }
  webSocketMessage(s, d) { this.table.hear(s, d); }
  webSocketClose(s) { this.table.drop(s); }
  webSocketError(s) { this.table.drop(s); }
}
export default {
  async fetch(q, env) {
    const u = new URL(q.url), room = roomName(u.searchParams.get('room')); if (u.pathname !== '/play') return new Response('Ollphéist online\n', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    if (q.headers.get('upgrade')?.toLowerCase() !== 'websocket' || !room) return new Response('This address is for the game\n', { status: 426 });
    // SITES in wrangler.toml: the pages that may use this server, so that nobody else can spend its free allowance
    const ok = (env.SITES || '').split(',').map(s => s.trim()).filter(Boolean); if (ok.length && !ok.includes(q.headers.get('origin'))) return new Response('Not from here\n', { status: 403 });
    return env.ROOM.get(env.ROOM.idFromName(room)).fetch(q);
  }
};
