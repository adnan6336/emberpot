/** Plays rooms over all three kinds of link at once. Needs "npm run dev" running in another terminal, or give another address. */
import WebSocket from 'ws';
const BASE = process.argv[2] ?? 'http://localhost:8787', wait = (ms) => new Promise((r) => setTimeout(r, ms)), hex = () => [...crypto.getRandomValues(new Uint8Array(16))].map((v) => v.toString(16).padStart(2, '0')).join('');
let bad = 0; const ok = (c, n) => { console.log(c ? 'ok  ' : 'FAIL', n); if (!c) bad++; };
class P { // a bare player
  constructor(way, code, o = {}) { Object.assign(this, { way, code, pid: o.pid ?? hex(), log: [], room: null, seat: -1, last: null, n: 0, got: 0, snaps: 0, open: true }); this.hello = { pid: this.pid, v: o.v ?? '1', name: o.name ?? way, create: o.create ? '1' : '', open: o.open ? '1' : '' }; this.go(); }
  take(t) { const m = JSON.parse(t); if (m.t === 'room') this.room = m; else if (m.t === 'you') this.seat = m.seat; else if (m.t === 's') { this.snaps++; this.last = m; for (const e of m.e) { this.log.push(e); if (e.e === 'full') this.full = e; } } else if (m.t === 'bye') this.why = m.why; else if (m.t === 'pong') this.pong = true; }
  url() { return `${BASE}/ws/${this.code}/web`; }
  async post(b) { return fetch(this.url(), { method: 'POST', body: JSON.stringify(b) }); }
  line(t) { if (!t || t[0] === ' ') return; if (t[0] === '#') { this.id = t.slice(1); return; } if (t === '!') { this.open = false; return; } this.got++; this.take(t); }
  async go() {
    if (this.way === 'socket') { this.ws = new WebSocket(`${BASE.replace(/^http/, 'ws')}/ws/${this.code}?` + new URLSearchParams(this.hello)); this.ws.on('message', (d) => this.take(String(d))); this.ws.on('close', () => { this.open = false; }); this.ws.on('error', () => { this.open = false; }); return; }
    if (this.way === 'stream') { const r = await this.post({ ...this.hello, mode: 'stream' }), d = new TextDecoder(); let rest = ''; this.rd = r.body.getReader(); for (;;) { const { done, value } = await this.rd.read(); if (done) break; const l = (rest + d.decode(value, { stream: true })).split('\n'); rest = l.pop(); l.forEach((t) => this.line(t)); } this.open = false; return; }
    let r = await this.post({ ...this.hello, mode: 'poll' }); while (this.open) { (await r.text()).split('\n').forEach((t) => this.line(t)); if (!this.open) break; r = await this.post({ mode: 'poll', id: this.id, after: this.got }); if (!r.ok) break; } this.open = false;
  }
  send(m) { const t = JSON.stringify(m); if (this.way === 'socket') this.ws.send(t); else return this.post({ mode: 'send', id: this.id, n: this.n++, m: [t] }); }
  me() { return this.last?.p.find((p) => p[0] === this.seat); }
}
const code = 'QA' + [...hex()].map((c) => 'ABCDEFGHJKLMNPQR'[parseInt(c, 16)]).join('').slice(0, 3);
const a = new P('socket', code, { create: 1, open: 1, name: 'Host<b>' }); await wait(500);
const b = new P('stream', code), c = new P('poll', code), d = new P('socket', code, { name: 'D' }); await wait(1200);
ok(a.room?.seats.filter(Boolean).length === 4, 'four players in one room, over socket, stream and poll'); ok(a.room.seats[0].name === 'Hostb', 'names are cleaned'); ok([a, b, c, d].every((p) => p.seat >= 0), 'everyone has a seat');
const e = new P('socket', code); await wait(400); ok(e.why === 'full', 'a fifth player is told the room is full'); const n = new P('socket', 'ZZZZZ'); await wait(300); ok(n.why === 'none', 'a wrong code is refused'); const o = new P('stream', code, { v: '0' }); await wait(300); ok(o.why === 'version', 'an old version is told to reload');
let rooms = await (await fetch(BASE + '/rooms')).json(); ok(rooms.some((r) => r.code === code && r.n === 4), 'the public room is listed');
b.send({ t: 'start' }); await wait(300); ok(!a.full, 'only the host can start'); a.send({ t: 'set', set: { lives: 1, wins: 1, foes: false, open: false } }); await wait(400); rooms = await (await fetch(BASE + '/rooms')).json(); ok(!rooms.some((r) => r.code === code), 'a private room is not listed'); ok(c.room.set.lives === 1, 'settings reach everyone');
a.send({ t: 'start' }); await wait(3600); ok([a, b, c, d].every((p) => p.full?.grid === a.full.grid), 'all four get the same courtyard'); ok([a, b, c, d].every((p) => p.log.some((x) => x.e === 'go')), 'all four get the start');
const s0 = [a, b, c, d].map((p) => p.snaps); await wait(2000); console.log('     updates in 2 s:', [a, b, c, d].map((p, i) => p.snaps - s0[i]).join(', '));
/* moving: allowed step, then a cheat */ const m = d.me(), step = d.full.grid[Math.round(m[2] / 2 + 6) * 15 + Math.round(m[1] / 2 + 7) + 1] === '0' ? .8 : -.8; d.send({ t: 'm', x: m[1] + step, z: m[2], f: 0, v: 1, r: 1 }); await wait(300); ok(Math.abs(a.last.p.find((p) => p[0] === d.seat)[1] - m[1] - step) < .02, 'others see a move'); d.send({ t: 'm', x: 0, z: 0, f: 0, v: 1, r: 1 }); await wait(200); ok(d.log.some((x) => x.e === 'fix' && x.p === d.seat), 'a jump across the map is refused');
/* reconnect in the match with the same identity on another kind of link */ d.ws.terminate(); await wait(400); ok(a.room.seats[d.seat] && !a.room.seats[d.seat].on, 'a dropped player keeps the seat'); const d2 = new P('stream', code, { pid: d.pid }); await wait(600); ok(d2.seat === d.seat && d2.full?.why === 'back', 'and comes back into the match over the backup link');
/* pots: b and c blow themselves up */ for (const p of [b, c]) { const q = p.me(); p.send({ t: 'd', i: Math.round(q[1] / 2 + 7), j: Math.round(q[2] / 2 + 6) }); } await wait(3400); ok(a.log.filter((x) => x.e === 'burst').length === 2, 'two pots burst'); ok(a.log.filter((x) => x.e === 'out').length === 2, 'two players are out');
{ const q = d2.me(); d2.send({ t: 'd', i: Math.round(q[1] / 2 + 7), j: Math.round(q[2] / 2 + 6) }); } await wait(7600); for (const p of [a, b, c, d2]) ok(p.log.find((x) => x.e === 'match')?.w === a.seat, `${p.way} player sees the same winner`); ok(!a.room.busy, 'the room is ready for another match');
/* host leaves */ a.send({ t: 'quit' }); await wait(500); ok(b.room.host !== a.seat && !b.room.seats[a.seat], 'someone else becomes host'); for (const p of [b, c, d2]) p.send({ t: 'quit' }); await wait(500); const z = new P('socket', code); await wait(300); ok(z.why === 'none', 'an empty room closes');
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
