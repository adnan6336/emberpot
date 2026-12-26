/** Hushmarket rules. Runs in the room on Cloudflare (online) and in the browser (solo).
 *  Players hide among villagers. The server never tells a browser which villager is a player, so nobody can cheat by looking at the data. */
export const VER = 'h1', MAXP = 4, W = 26, H = 20, C = 2;
export const CFG = { walk: 2.4, run: 5.4, radius: .42, crowd: 44, tick: 50, reach: 2.6, back: 4, cool: 30 };
export const POWERS = { magpie: ['Magpie', 'Quick change', 'Swap into another outfit.'], owl: ['Owl', 'Sharp eyes', 'Marks everyone who ran in the last 12 seconds.'], fox: ['Fox', 'Decoy', 'Makes a villager bolt, so others chase them.'], mole: ['Mole', 'Tunnel', 'Dig forward, even under a stall.'] };
export const OUTFITS = [
  { n: 'Red coat, straw hat', coat: '#c8372d', trim: '#f4e3c1', hat: 0, hc: '#e9bf5a' }, { n: 'Blue coat, flat cap', coat: '#2c5fb3', trim: '#dfe8f2', hat: 1, hc: '#27384f' },
  { n: 'Green coat, white hood', coat: '#3c8550', trim: '#f3efe2', hat: 2, hc: '#f3efe2' }, { n: 'Yellow coat, red fez', coat: '#e2a82b', trim: '#7a3b1d', hat: 3, hc: '#a8261f' },
  { n: 'Purple coat, wide black hat', coat: '#7a4196', trim: '#e9d9ef', hat: 4, hc: '#26222b' }, { n: 'White coat, orange turban', coat: '#eee9dd', trim: '#8f8a7c', hat: 5, hc: '#e8742a' },
  { n: 'Brown coat, green hood', coat: '#7d5233', trim: '#e2c79c', hat: 2, hc: '#2f6b48' }, { n: 'Pink coat, blue turban', coat: '#df7d98', trim: '#fff1f3', hat: 5, hc: '#2f6fb5' },
];
/* ---- the town: [column, row, width, depth] in cells; d is the side people stand on ---- */
export const HOUSES = [[4, 4, 4, 3], [18, 4, 4, 3], [4, 13, 4, 3], [18, 13, 4, 3]], FOUNTAIN = [12, 9, 2, 2], TREES = [[8, 2], [21, 2], [3, 17], [15, 17], [2, 9], [23, 10]];
export const STALLS = [[2, 2, 2, 1, 'S'], [15, 2, 2, 1, 'S'], [10, 5, 2, 1, 'S'], [14, 5, 2, 1, 'S'], [8, 8, 1, 2, 'E'], [17, 8, 1, 2, 'W'], [8, 11, 1, 2, 'E'], [17, 11, 1, 2, 'W'], [10, 14, 2, 1, 'N'], [14, 14, 2, 1, 'N'], [9, 17, 2, 1, 'N'], [20, 17, 2, 1, 'N']];
export const BENCHES = [[11, 7, 'S'], [14, 7, 'S'], [11, 12, 'N'], [14, 12, 'N'], [2, 6, 'E'], [23, 6, 'W'], [2, 13, 'E'], [23, 14, 'W']];
const DV = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
export const wx = (i) => (i - (W - 1) / 2) * C, wz = (j) => (j - (H - 1) / 2) * C, ci = (x) => Math.round(x / C + (W - 1) / 2), cj = (z) => Math.round(z / C + (H - 1) / 2), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const TALL = (() => { // height of what stands in each cell; 0 is open ground
  const g = new Float32Array(W * H), put = ([i, j, w = 1, h = 1], v) => { for (let y = j; y < j + h; y++) for (let x = i; x < i + w; x++) g[y * W + x] = v; };
  put([0, 0, W, 1], 6); put([0, H - 1, W, 1], 6); put([0, 0, 1, H], 6); put([W - 1, 0, 1, H], 6); HOUSES.forEach((h) => put(h, 6)); put(FOUNTAIN, 1.2); TREES.forEach((t) => put(t, 1)); STALLS.forEach((s) => put(s, 2.6)); BENCHES.forEach((b) => put(b, .8)); return g;
})();
export const tall = (i, j) => i < 0 || j < 0 || i >= W || j >= H ? 6 : TALL[j * W + i];
/** Places to stop: x, z, facing, kind (1 stand and look, 2 sit), and where you step off to. */
export const SPOTS = (() => {
  const o = [], add = (x, z, dx, dz, k, ox, oz) => o.push({ x, z, f: Math.atan2(-dx, -dz), k, ox, oz });
  for (const [i, j, w, h, d] of STALLS) for (let y = j; y < j + h; y++) for (let x = i; x < i + w; x++) { const [a, b] = DV[d], px = wx(x) + a * 1.55, pz = wz(y) + b * 1.55; add(px, pz, -a, -b, 1, px, pz); }
  for (const [i, j, d] of BENCHES) { const [a, b] = DV[d]; for (const s of [-.45, .45]) add(wx(i) + a * .2 + b * s, wz(j) + b * .2 + a * s, a, b, 2, wx(i) + a * 1.55 + b * s, wz(j) + b * 1.55 + a * s); }
  const [fi, fj] = FOUNTAIN; for (const [x, y, a, b] of [[fi, fj, 0, -1], [fi + 1, fj, 0, -1], [fi, fj + 1, 0, 1], [fi + 1, fj + 1, 0, 1], [fi, fj, -1, 0], [fi, fj + 1, -1, 0], [fi + 1, fj, 1, 0], [fi + 1, fj + 1, 1, 0]]) { const px = wx(x) + a * 1.6, pz = wz(y) + b * 1.6; add(px, pz, -a, -b, 1, px, pz); }
  return o;
})();
export function slide(x, z) {
  const R = CFG.radius, i0 = ci(x), j0 = cj(z);
  for (let n = 0; n < 2; n++) for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) { if (!tall(i, j)) continue; const cx = wx(i), cz = wz(j), nx = clamp(x, cx - 1, cx + 1), nz = clamp(z, cz - 1, cz + 1), dx = x - nx, dz = z - nz, d = Math.hypot(dx, dz); if (d < R && d > 1e-5) { x = nx + dx / d * R; z = nz + dz / d * R; } }
  return [x, z];
}
const OPEN = []; for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) if (!tall(i, j)) OPEN.push([i, j]);
const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.random() * a.length | 0], dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clear = (x0, z0, x1, z1) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / .45); for (let k = 1; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n; for (const [a, b] of [[.4, .4], [-.4, .4], [.4, -.4], [-.4, -.4]]) if (tall(ci(x + a), cj(z + b))) return false; } return true; };
function route(x0, z0, x1, z1) { // shortest way on the grid, loosened a little so that people do not walk in straight file
  const s = cj(z0) * W + ci(x0), e = cj(z1) * W + ci(x1), from = new Int16Array(W * H).fill(-1), q = [s]; from[s] = s; if (tall(e % W, e / W | 0)) return null;
  const D = Math.random() < .5 ? [1, -1, W, -W] : [W, -W, 1, -1]; for (let k = 0; k < q.length && from[e] < 0; k++) { const c = q[k]; for (const d of D) { const n = c + d; if (n >= 0 && n < W * H && from[n] < 0 && !TALL[n]) { from[n] = c; q.push(n); } } } if (from[e] < 0) return null;
  const p = [[x1, z1]]; for (let c = from[e]; c !== s && p.length < 200; c = from[c]) p.push([wx(c % W) + rnd(-.45, .45), wz(c / W | 0) + rnd(-.45, .45)]); return p.reverse();
}
const BOTS = ['Baker', 'Miller', 'Tinker', 'Weaver'];

export class Sim {
  /** @param o {mins, bots:boolean, players:[{slot,name,power}]} */
  constructor(o) {
    this.o = o; this.t = 0; this.ids = 1; this.events = []; this.priv = new Map(); this.phase = 'count'; this.timer = 4; this.left = o.mins * 60; this.done = null; this.folk = new Map(); this.taken = new Set(); this.soon = []; this.late = [];
    for (let k = 0; k < CFG.crowd; k++) { const [i, j] = pick(OPEN); this.villager(wx(i), wz(j), k % OUTFITS.length); }
    this.players = o.players.map((p) => ({ slot: p.slot, name: p.name, power: p.power, bot: false })); if (o.bots) for (let s = 0; s < MAXP && this.players.length < MAXP; s++) if (!this.players.some((p) => p.slot === s)) this.players.push({ slot: s, name: BOTS[s], power: 'magpie', bot: true });
    for (const p of this.players) { Object.assign(p, { pts: 0, got: 0, lost: 0, calm: 1, stun: 0, cd: 0, cool: 0, back: 0, target: null, body: null, budget: 3, seen: 0, urge: 0, gone: false }); this.priv.set(p.slot, []); this.enter(p, true); }
    for (const p of this.players) this.aim(p); this.events = []; for (const p of this.players) this.tell(p, this.full(p, 'start'));
  }
  emit(e) { this.events.push(e); }
  tell(p, e) { if (!p.bot && !p.gone) this.priv.get(p.slot).push(e); }
  villager(x, z, o) { const f = { id: this.ids++, o, x, z, sx: x, sz: z, f: rnd(-3, 3), v: 0, a: 0, who: null, spot: -1, ran: -99, path: null, wait: rnd(0, 5), stuck: 0, bolt: 0, look: null, pace: rnd(.94, 1.04) }; this.folk.set(f.id, f); return f; }
  /** A player slips into a villager who was already walking around. */
  enter(p, first) {
    const hunters = this.players.filter((q) => q.target === p && q.body), list = [...this.folk.values()].filter((f) => !f.who && f.a !== 2 && !f.bolt && (first ? this.players.every((q) => !q.body || dist(q.body, f) > 9) : hunters.every((q) => dist(q.body, f) > 13)));
    const f = pick(list.length ? list : [...this.folk.values()].filter((q) => !q.who)); f.who = p; p.body = f; p.stun = 0; p.calm = 1; p.urge = 0; if (!p.bot) { this.release(f); f.a = 0; f.v = 0; f.path = null; }
    if (!first) { this.tell(p, { e: 'body', id: f.id, o: f.o, x: f.x, z: f.z, f: f.f }); for (const q of this.players) if (q.target === p) this.tell(q, { e: 'target', o: f.o, why: 'back' }); }
  }
  aim(p, quiet) {
    let c = this.players.filter((q) => q !== p && !q.gone); if (!c.length) { p.target = null; return; } const old = p.target; if (c.length > 1) c = c.filter((q) => q !== old); const soft = c.filter((q) => q.target !== p); if (soft.length) c = soft;
    const n = (q) => this.players.filter((r) => r !== p && !r.gone && r.target === q).length, m = Math.min(...c.map(n)); p.target = pick(c.filter((q) => n(q) === m)); p.urge = 0; if (!quiet) this.tell(p, { e: 'target', o: p.target.body?.o ?? -1, why: 'new' });
  }
  full(p, why = 'back') { return { e: 'full', why, phase: this.phase, timer: this.timer, mins: this.o.mins, me: p.body?.id ?? 0, power: p.power, back: p.back, target: p.target?.body?.o ?? -1, folk: [...this.folk.values()].map((f) => [f.id, f.o, +f.sx.toFixed(1), +f.sz.toFixed(1), +f.f.toFixed(2)]), pl: this.players.filter((q) => !q.gone).map((q) => [q.slot, q.name, q.bot ? 1 : 0]) }; }
  common() {
    const k = []; for (const f of this.folk.values()) k.push(f.id, Math.round(f.sx * 20), Math.round(f.sz * 20), Math.round(turn(f.f) * 20), f.v, f.a);
    const s = JSON.stringify({ t: 's', c: Math.round(this.t * 1000), l: Math.ceil(this.left), k, b: this.players.filter((p) => !p.gone).map((p) => [p.slot, p.pts]), e: this.events }); this.events = []; return s.slice(0, -1);
  }
  own(slot) {
    const p = this.players.find((q) => q.slot === slot), m = this.priv.get(slot) ?? []; this.priv.set(slot, []); if (!p) return `,"p":${JSON.stringify(m)}}`; let ang = 99, band = -1, near = 0;
    const b = p.body, t = p.target?.body; if (b && t) { const d = dist(b, t); band = d > 26 ? 0 : d > 17 ? 1 : d > 11 ? 2 : d > 6.5 ? 3 : 4; if (band < 4) ang = Math.round(Math.atan2(-(t.x - b.x), -(t.z - b.z)) / (Math.PI / 12)); } if (b) for (const q of this.players) if (q.target === p && q.body && q.stun <= 0 && dist(q.body, b) < 9) near = Math.max(near, q.body.v === 2 ? 2 : 1);
    return `,"y":${JSON.stringify([ang, band, near, Math.round(p.calm * 100), +Math.max(0, p.cd).toFixed(1), +Math.max(0, p.stun).toFixed(1), +Math.max(0, p.back).toFixed(1)])},"p":${JSON.stringify(m)}}`;
  }

  /* ---- from players ---- */
  get(slot) { const p = this.players.find((q) => q.slot === slot); return p && p.body && !p.gone && this.phase === 'play' ? p : null; }
  move(slot, m) {
    const p = this.get(slot); if (!p || m.id !== p.body.id) return; const { x, z, f, v } = m, b = p.body; if (![x, z, f, v].every(Number.isFinite)) return;
    p.budget = Math.min(3.5, p.budget + (this.t - p.seen) * CFG.run * 1.25); p.seen = this.t; const d = Math.hypot(x - b.x, z - b.z);
    if (p.stun > 0 || (d > p.budget + (b.a ? 2.5 : .3)) || tall(ci(x), cj(z))) { if (d > .4) this.tell(p, { e: 'fix', x: b.x, z: b.z }); return; }
    if (b.a) { this.release(b); b.a = 0; b.sx = x; b.sz = z; } p.budget -= d; b.x = x; b.z = z; b.f = turn(f); b.v = v >= 2 ? 2 : v > 0 ? 1 : 0; if (b.v === 2) b.ran = this.t;
  }
  rest(slot) { const p = this.get(slot); if (!p || p.stun > 0) return; const b = p.body; let best = -1, bd = 2.6; SPOTS.forEach((s, k) => { const d = Math.hypot(s.ox - b.x, s.oz - b.z); if (!this.taken.has(k) && d < bd) { bd = d; best = k; } }); if (best < 0) { this.tell(p, { e: 'busy' }); return; } this.settle(b, best); this.tell(p, { e: 'rest', x: b.x, z: b.z, f: b.f, a: b.a }); }
  tag(slot, id) {
    const p = this.get(slot), f = this.folk.get(id); if (!p || !f || p.stun > 0 || p.cool > 0 || f === p.body) return; if (dist(p.body, f) > CFG.reach + 1.1) { this.tell(p, { e: 'far' }); return; } p.cool = .7; const q = f.who; this.emit({ e: 'reach', id: p.body.id });
    if (q && p.target === q) this.caught(p, q);
    else if (q && q.target === p) { q.stun = 4; p.pts += 60; this.emit({ e: 'mark', id: f.id, s: 4 }); this.tell(p, { e: 'saved', n: q.name }); this.tell(q, { e: 'stunned', n: p.name, s: 4 }); }
    else { p.stun = 1.6; p.pts = Math.max(0, p.pts - 30); p.calm = 0; this.emit({ e: 'mark', id: p.body.id, s: 6 }); this.tell(p, { e: 'wrong' }); this.startle(p.body, 6); }
  }
  caught(p, q) {
    const b = q.body, behind = Math.abs(turn(Math.atan2(-(b.x - p.body.x), -(b.z - p.body.z)) - b.f)) < 1, calm = Math.round(p.calm * 10) * 10, pts = 100 + calm + (behind ? 50 : 0); p.pts += pts; p.got++; q.lost++; q.body = null; q.back = CFG.back; this.release(b); this.folk.delete(b.id);
    this.emit({ e: 'gone', id: b.id }); this.emit({ e: 'feed', by: p.slot, to: q.slot }); this.tell(p, { e: 'good', n: q.name, pts, calm, behind }); this.tell(q, { e: 'caught', n: p.name }); this.startle(b, 6); this.soon.push({ at: this.t + rnd(1, 3), o: b.o }); this.aim(p);
    for (const r of this.players) if (r.target === q) this.tell(r, { e: 'target', o: -1, why: 'away' });
  }
  power(slot) {
    const p = this.get(slot); if (!p || p.stun > 0 || p.cd > 0) return; const b = p.body;
    if (p.power === 'magpie') { this.dress(p); }
    else if (p.power === 'owl') this.tell(p, { e: 'eyes', ids: [...this.folk.values()].filter((f) => f !== b && this.t - f.ran < 12).map((f) => f.id) });
    else if (p.power === 'fox') { const list = [...this.folk.values()].filter((f) => !f.who && f.a !== 2 && dist(f, b) < 16).sort((x, y) => (x.o === b.o ? 0 : 8) + dist(x, b) - (y.o === b.o ? 0 : 8) - dist(y, b)), f = list[0]; if (!f) { this.tell(p, { e: 'busy' }); return; } this.release(f); f.a = 0; f.bolt = 4.5; const far = OPEN.filter(([i, j]) => Math.hypot(wx(i) - b.x, wz(j) - b.z) > 18), [i, j] = pick(far.length ? far : OPEN); f.path = route(f.x, f.z, wx(i), wz(j)); f.wait = 0; this.tell(p, { e: 'decoy' }); }
    else { let hit = null; for (let d = 7.5; d >= 3 && !hit; d -= .5) { const x = b.x - Math.sin(b.f) * d, z = b.z - Math.cos(b.f) * d; if (!tall(ci(x), cj(z))) hit = slide(x, z); } if (!hit) { this.tell(p, { e: 'busy' }); return; } this.release(b); b.a = 0; this.emit({ e: 'dig', x: b.x, z: b.z, x2: hit[0], z2: hit[1] }); [b.x, b.z] = hit; b.sx = b.x; b.sz = b.z; this.tell(p, { e: 'fix', x: b.x, z: b.z, dug: 1 }); }
    p.cd = CFG.cool; this.tell(p, { e: 'used' });
  }
  dress(p) { const b = p.body, o = pick(OUTFITS.map((_, k) => k).filter((k) => k !== b.o)); b.o = o; this.emit({ e: 'dress', id: b.id, o }); this.late.push({ at: this.t + 9, p, o }); } // the hunter hears about it later
  leave(slot) { const p = this.players.find((q) => q.slot === slot); if (!p || p.gone) return; p.gone = true; if (p.body) { p.body.who = null; p.body.wait = 1; p.body = null; } for (const q of this.players) if (q.target === p) this.aim(q); }

  /* ---- villagers ---- */
  release(f) { if (f.spot >= 0) { this.taken.delete(f.spot); if (f.a === 2) { f.x = f.sx = SPOTS[f.spot].ox; f.z = f.sz = SPOTS[f.spot].oz; } f.spot = -1; } }
  settle(f, k) { this.release(f); const s = SPOTS[k]; f.spot = k; this.taken.add(k); f.x = s.x; f.z = s.z; f.f = s.f; f.a = s.k; f.v = 0; f.path = null; }
  startle(at, r) { for (const f of this.folk.values()) if (!f.who && f.a !== 2 && !f.bolt && dist(f, at) < r) { f.look = Math.atan2(-(at.x - f.x), -(at.z - f.z)); f.wait = Math.max(f.wait, rnd(.8, 2)); f.v = 0; } }
  plan(f) {
    f.goal = -1; const p = f.who?.bot ? f.who : null, r = Math.random(); let x, z;
    if (p?.target?.body && Math.random() < .62) { const b = p.target.body; for (let n = 0; n < 12; n++) { x = b.x + rnd(-5, 5); z = b.z + rnd(-5, 5); if (!tall(ci(x), cj(z))) break; x = undefined; } }
    if (x === undefined) { if (r < .5) { const k = Math.random() * SPOTS.length | 0; if (!this.taken.has(k)) { f.goal = k; x = SPOTS[k].ox; z = SPOTS[k].oz; } } if (x === undefined) { const [i, j] = pick(OPEN); x = wx(i) + rnd(-.5, .5); z = wz(j) + rnd(-.5, .5); } }
    f.path = route(f.x, f.z, x, z); if (!f.path) f.wait = .5;
  }
  walk(f, dt) {
    if (f.wait > 0) { f.wait -= dt; f.v = 0; if (f.look !== null) { f.f = turn(f.f + clamp(turn(f.look - f.f), -5 * dt, 5 * dt)); if (Math.abs(turn(f.look - f.f)) < .05) f.look = null; } if (f.wait <= 0 && f.a) { this.release(f); f.a = 0; } return; }
    if (!f.path) { this.plan(f); return; }
    while (f.path.length > 1 && clear(f.x, f.z, f.path[1][0], f.path[1][1])) f.path.shift(); const [tx, tz] = f.path[0]; let dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz);
    if (d < .35) { f.path.shift(); if (!f.path.length) { f.path = null; if (f.goal >= 0 && !this.taken.has(f.goal)) { this.settle(f, f.goal); f.wait = rnd(4, 15); } else { f.wait = Math.random() < .5 ? 0 : rnd(.4, 3.5); if (Math.random() < .3) f.look = f.f + rnd(-1.8, 1.8); } } return; }
    for (const g of this.folk.values()) { if (g === f) continue; const ax = f.x - g.x, az = f.z - g.z, q = ax * ax + az * az; if (q < 1.3 && q > 1e-4) { const k = (1.14 - Math.sqrt(q)) * 1.5; dx += (ax / Math.sqrt(q) - az * .5) * k * d; dz += (az / Math.sqrt(q) + ax * .5) * k * d; } } // steps around others
    const want = turn(Math.atan2(-dx, -dz) - f.f), run = f.bolt > 0; f.f = turn(f.f + clamp(want * (1 - Math.exp(-dt * 9)), -9 * dt, 9 * dt)); const sp = (run ? CFG.run : CFG.walk * f.pace) * Math.max(.3, Math.cos(want)); const x0 = f.x, z0 = f.z; [f.x, f.z] = slide(f.x - Math.sin(f.f) * sp * dt, f.z - Math.cos(f.f) * sp * dt); f.v = run ? 2 : 1; if (run) { f.ran = this.t; f.bolt -= dt; }
    f.stuck = Math.hypot(f.x - x0, f.z - z0) < sp * dt * .25 ? f.stuck + dt : 0; if (f.stuck > .8) { f.stuck = 0; f.path = null; f.wait = rnd(.2, 1); } else if (!run && Math.random() < dt * .035) { f.wait = rnd(.3, 2.2); if (Math.random() < .4) f.path = null; if (Math.random() < .5) f.look = f.f + rnd(-2.5, 2.5); } else if (!f.who && !run && Math.random() < dt * .0012) f.bolt = rnd(1, 2.5); // people stop, change their mind, and now and then hurry
  }
  think(p, dt) { // a computer hunter: behaves like a villager until it is close, then takes its chance
    const b = p.body, t = p.target?.body; if (!t || p.stun > 0) return; const h = this.players.find((q) => q.target === p && q.body && q.stun <= 0 && dist(q.body, b) < 2.6); if (h && this.t - h.body.ran < 4 && Math.random() < dt * .7) { this.tag(p.slot, h.body.id); return; }
    if (dist(b, t) < 2.5) { if (b.a !== 2) p.urge += dt; if (p.urge > (p.nerve ??= rnd(1.2, 3.5))) { p.urge = 0; p.nerve = rnd(1.2, 3.5); const same = [...this.folk.values()].filter((f) => f !== b && f !== t && f.o === t.o && dist(f, b) < 3.4); this.tag(p.slot, same.length && Math.random() < .35 ? pick(same).id : t.id); } } else p.urge = Math.max(0, p.urge - dt * .5);
  }
  tick(dt) {
    this.t += dt; if (this.phase === 'done') return; for (const f of this.folk.values()) if (!f.who || f.who.bot) { if (!(f.who?.stun > 0)) this.walk(f, dt); else f.v = 0; } // the crowd is already moving during the countdown
    for (const f of this.folk.values()) if (f.who && !f.who.bot) { f.sx += (f.x - f.sx) * .4; f.sz += (f.z - f.sz) * .4; } else { f.sx = f.x; f.sz = f.z; }
    if (this.phase === 'count') { if ((this.timer -= dt) <= 0) { this.phase = 'play'; this.players.forEach((p) => { p.seen = this.t; }); this.emit({ e: 'go' }); } return; }
    if (this.phase === 'over') { if ((this.timer -= dt) <= 0) { this.phase = 'done'; this.done = {}; this.emit({ e: 'match', list: this.players.filter((p) => !p.gone).map((p) => [p.slot, p.name, p.pts, p.got, p.lost]) }); } return; }
    for (const p of this.players) { if (p.gone) continue; p.stun -= dt; p.cool -= dt; p.cd -= dt; if (!p.body) { if ((p.back -= dt) <= 0) this.enter(p); continue; } const b = p.body; if (!p.bot && this.t - p.seen > 1.6 && !b.a) b.v = 0; p.calm = clamp(p.calm + dt * (b.v === 2 ? -.45 : b.a ? .2 : .1), 0, 1); if (p.bot) this.think(p, dt); }
    for (const s of this.soon.filter((q) => q.at <= this.t)) { this.soon.splice(this.soon.indexOf(s), 1); const edge = OPEN.filter(([i, j]) => i === 1 || j === 1 || i === W - 2 || j === H - 2), [i, j] = pick(edge), f = this.villager(wx(i), wz(j), s.o); f.wait = 0; this.emit({ e: 'new', id: f.id, o: f.o, x: f.x, z: f.z }); }
    for (const l of this.late.filter((q) => q.at <= this.t)) { this.late.splice(this.late.indexOf(l), 1); if (l.p.body?.o === l.o) for (const q of this.players) if (q.target === l.p) this.tell(q, { e: 'target', o: l.o, why: 'dress' }); }
    const here = this.players.filter((p) => !p.gone), humans = here.filter((p) => !p.bot); if ((this.left -= dt) <= 0 || here.length < 2 || !humans.length) { this.left = Math.max(0, this.left); this.phase = 'over'; this.timer = 2.5; this.emit({ e: 'end' }); }
  }
}
