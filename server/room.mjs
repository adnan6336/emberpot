/** One room: up to four seats, the host's settings, and the running match. Knows nothing about how players are connected. */
import { Sim, VER, MAXP, CFG } from '../public/sim.js';
const GRACE = { lobby: 8000, match: 30000 }; // how long an unplugged player keeps the seat
const clean = (s) => String(s ?? '').replace(/[^\p{L}\p{N} _.\-']/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Player';
export class RoomCore {
  /** @param io {onEmpty(), onChange(info|null)} */
  constructor(code, io) { this.code = code; this.io = io; this.seats = [null, null, null, null]; this.host = 0; this.set = this.defaults(); this.sim = null; this.tmr = null; this.last = 0; this.care = setInterval(() => this.sweep(), 2000); this.born = Date.now(); this.dead = false; this.beat = 0; }
  /* What another game on the same rooms changes: see hush.mjs */
  get ver() { return VER; }
  defaults() { return { mode: 'versus', wins: 3, lives: 2, foes: true, open: false }; }
  apply(s, n) { if (['versus', 'coop'].includes(n.mode)) s.mode = n.mode; if ([1, 2, 3, 5].includes(n.wins)) s.wins = n.wins; if ([1, 2, 3].includes(n.lives)) s.lives = n.lives; if (typeof n.foes === 'boolean') s.foes = n.foes; }
  ready(n) { return this.set.mode === 'coop' || n > 1; }
  make(on) { return new Sim({ ...this.set, players: on.map((k) => ({ slot: k, name: this.seats[k].name })) }); }
  extra() { return null; }
  play(k, m) { if (m.t === 'm') this.sim?.move(k, m); else if (m.t === 'd') this.sim?.drop(k, m.i, m.j); else return false; return true; }
  again(s) { this.put(s, { t: 's', e: [this.sim.full()], p: [], f: [], c: Math.round(this.sim.t * 1000), l: Math.ceil(this.sim.left) }); }
  get people() { return this.seats.filter(Boolean); }
  info() { return { code: this.code, name: this.seats[this.host]?.name ?? '', n: this.people.length, mode: this.set.mode, busy: !!this.sim }; }
  put(s, m) { if (s.c) s.c.send(typeof m === 'string' ? m : JSON.stringify(m)); }
  all(m) { const t = JSON.stringify(m); for (const s of this.people) this.put(s, t); }
  changed() {
    this.all({ t: 'room', code: this.code, host: this.host, set: this.set, busy: !!this.sim, seats: this.seats.map((s) => s && { name: s.name, on: !!s.c, play: s.play, x: this.extra(s) }) }); this.list();
  }
  list() { this.beat = Date.now(); this.io.onChange?.(this.set.open && this.people.some((s) => s.c) ? this.info() : null); }
  bye(c, why) { c.send(JSON.stringify({ t: 'bye', why })); c.close(); return false; }

  join(c, q) {
    if (q.v !== this.ver) return this.bye(c, 'version'); const pid = String(q.pid ?? ''); if (!/^[0-9a-f]{32}$/.test(pid)) return this.bye(c, 'bad');
    let k = this.seats.findIndex((s) => s && s.pid === pid);
    if (k >= 0) { const s = this.seats[k], old = s.c; s.c = c; s.name = clean(q.name); if (old && old !== c) old.close(); }
    else {
      if (q.create ? this.people.length : !this.people.length) { const r = this.bye(c, q.create ? 'taken' : 'none'); this.sweep(); return r; }
      k = this.seats.findIndex((s) => !s || (!s.c && !s.play)); if (k < 0) return this.bye(c, 'full'); this.seats[k] = { pid, name: clean(q.name), c, off: 0, play: false }; if (this.people.length === 1) { this.host = k; this.set.open = !!q.open; }
    }
    const s = this.seats[k]; s.off = 0; this.put(s, { t: 'you', seat: k }); this.changed(); if (this.sim && s.play) this.again(s); return true;
  }
  leave(c) { const s = this.people.find((q) => q.c === c); if (!s) return; s.c = null; s.off = Date.now(); this.hosts(); this.changed(); }
  hosts() { if (!this.seats[this.host]?.c) { const k = this.seats.findIndex((s) => s?.c); if (k >= 0) this.host = k; } }
  quit(k) { const s = this.seats[k]; if (!s) return; this.sim?.leave(k); const c = s.c; s.c = null; this.seats[k] = null; c?.close(); this.hosts(); this.changed(); if (!this.people.length) this.end(); }
  sweep() {
    const now = Date.now(); this.seats.forEach((s, k) => { if (s && !s.c && now - s.off > (this.sim && s.play ? GRACE.match : GRACE.lobby)) this.quit(k); });
    if (!this.people.length) this.end(); else if (now - this.beat > 25000) this.list();
  }
  end() { if (this.dead) return; this.dead = true; clearInterval(this.care); this.stop(); this.io.onChange?.(null); this.io.onEmpty(); }

  message(c, text) {
    const k = this.seats.findIndex((s) => s && s.c === c); if (k < 0 || typeof text !== 'string' || text.length > 600) return; let m; try { m = JSON.parse(text); } catch { return; } if (!m || typeof m !== 'object') return;
    if (this.play(k, m)) return;
    if (m.t === 'ping') this.put(this.seats[k], { t: 'pong', at: m.at }); else if (m.t === 'quit') this.quit(k);
    else if (k !== this.host) return;
    else if (m.t === 'set' && !this.sim && m.set) { this.apply(this.set, m.set); if (typeof m.set.open === 'boolean') this.set.open = m.set.open; this.changed(); }
    else if (m.t === 'kick' && m.seat !== k && this.seats[m.seat]) { const s = this.seats[m.seat]; if (s.c) s.c.send(JSON.stringify({ t: 'bye', why: 'kicked' })); this.quit(m.seat); }
    else if (m.t === 'start' && !this.sim) this.start();
    else if (m.t === 'stop' && this.sim) { this.stop(); this.changed(); }
  }
  start() {
    const on = this.seats.map((s, k) => s && s.c ? k : -1).filter((k) => k >= 0); if (!on.length || !this.ready(on.length)) return;
    this.seats.forEach((s) => { if (s) s.play = !!s.c; }); this.sim = this.make(on); this.last = Date.now(); this.changed(); this.tmr = setInterval(() => this.step(), CFG.tick); this.send();
  }
  stop() { clearInterval(this.tmr); this.tmr = null; this.sim = null; this.seats.forEach((s) => { if (s) s.play = false; }); }
  step() { let d = Math.min(400, Date.now() - this.last); this.last = Date.now(); while (d > 0 && this.sim.phase !== 'done') { const q = Math.min(d, 50); this.sim.tick(q / 1000); d -= q; } this.send(); if (this.sim.done) { this.stop(); this.changed(); } }
  send() { const t = JSON.stringify(this.sim.snap()); for (const s of this.people) if (s.play) this.put(s, t); }
}
