/** Cloudflare Worker. Static files come from ./public. /ws/<CODE> goes to one Durable Object per room, by WebSocket or,
 *  where those are blocked, by ordinary requests to /ws/<CODE>/web. /rooms lists the rooms whose host made them public. */
import { DurableObject } from 'cloudflare:workers';
import { RoomCore } from './room.mjs';
import { WebLinks } from './web.mjs';
export class Room extends DurableObject {
  core = null; web = new WebLinks(); shown = false;
  room(code) {
    if (this.core) return this.core;
    const core = new RoomCore(code, {
      onEmpty: () => { if (this.core === core) this.core = null; },
      onChange: (info) => { if (!info && !this.shown) return; this.shown = !!info; const l = this.env.LOBBY.get(this.env.LOBBY.idFromName('all')); this.ctx.waitUntil((info ? l.show(info) : l.hide(code)).catch(() => {})); },
    }); return (this.core = core);
  }
  async fetch(q) {
    const u = new URL(q.url), code = u.pathname.slice(4, 9); if (u.pathname.endsWith('/web')) return this.web.handle(q, () => this.room(code));
    const pair = new WebSocketPair(), ws = pair[1]; ws.accept();
    const core = this.room(code), c = { send: (t) => { try { ws.send(t); } catch { /* already gone */ } }, close: () => { try { ws.close(1000, 'closed'); } catch { /* already gone */ } } };
    if (core.join(c, Object.fromEntries(u.searchParams))) { ws.addEventListener('message', (e) => core.message(c, e.data)); const bye = () => core.leave(c); ws.addEventListener('close', bye); ws.addEventListener('error', bye); }
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
}
/** The list of public rooms. Kept in memory: every public room repeats itself every 25 seconds. */
export class Lobby extends DurableObject {
  rooms = new Map();
  async show(r) { this.rooms.set(r.code, { ...r, at: Date.now() }); }
  async hide(code) { this.rooms.delete(code); }
  async list() { const old = Date.now() - 65000; for (const [k, r] of this.rooms) if (r.at < old) this.rooms.delete(k); return [...this.rooms.values()].sort((a, b) => b.at - a.at).slice(0, 40).map(({ at, ...r }) => r); }
}
export default {
  async fetch(q, env) {
    const u = new URL(q.url); if (u.pathname === '/rooms') return Response.json(await env.LOBBY.get(env.LOBBY.idFromName('all')).list(), { headers: { 'cache-control': 'no-store' } });
    const m = u.pathname.match(/^\/ws\/([A-Z]{5})(\/web)?$/); if (!m) return env.ASSETS.fetch(q);
    if (m[2] ? q.method !== 'POST' : q.headers.get('Upgrade') !== 'websocket') return new Response('This address is for game connections.', { status: 426 });
    const o = q.headers.get('Origin'); let ok = !o; try { ok ||= new URL(o).host === u.host; } catch { /* not an address */ } if (!ok) return new Response('Wrong origin', { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(q);
  },
};
