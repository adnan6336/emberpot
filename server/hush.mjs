/** Rooms for Hushmarket. Seats, host, reconnecting and the public list come from room.mjs. */
import { RoomCore } from './room.mjs';
import { Sim, VER, POWERS } from '../public/hush/sim.js';
export class HushRoom extends RoomCore {
  beat2 = 0;
  get ver() { return VER; }
  defaults() { return { mode: 'hush', mins: 5, bots: true, open: false }; }
  apply(s, n) { if ([3, 5, 8].includes(n.mins)) s.mins = n.mins; if (typeof n.bots === 'boolean') s.bots = n.bots; }
  ready(n) { return this.set.bots || n > 1; }
  extra(s) { return s.power ?? 'magpie'; }
  make(on) { this.beat2 = 0; return new Sim({ mins: this.set.mins, bots: this.set.bots, players: on.map((k) => ({ slot: k, name: this.seats[k].name, power: this.seats[k].power ?? 'magpie' })) }); }
  play(k, m) {
    if (m.t === 'm') this.sim?.move(k, m); else if (m.t === 'tag') this.sim?.tag(k, m.id); else if (m.t === 'rest') this.sim?.rest(k); else if (m.t === 'pow') this.sim?.power(k);
    else if (m.t === 'pick') { if (Object.hasOwn(POWERS, m.p) && !this.sim) { this.seats[k].power = m.p; this.changed(); } } else return false; return true;
  }
  again(s) { const k = this.seats.indexOf(s), p = this.sim.players.find((q) => q.slot === k); if (p) this.sim.priv.set(k, [this.sim.full(p)]); }
  /** Ten times a second. Everyone gets the same crowd; the second half is private: your own compass and messages. */
  send() { if (this.beat2++ % 2 && !this.sim.done) return; const t = this.sim.common(); this.seats.forEach((s, k) => { if (s?.play && s.c) this.put(s, t + this.sim.own(k)); }); }
}
