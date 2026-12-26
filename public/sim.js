/** Emberpot rules. The same file runs in the room on Cloudflare (online) and in the browser (solo).
 *  Each player's own browser moves that player; everything else (pots, fire, hits, crates, creatures, rounds) is decided here. */
export const VER = '1';                 // raise this when messages or rules change, so old open tabs are told to reload
export const W = 15, H = 13, C = 2, MAXP = 4;
export const CFG = { crateChance: .6, fuse: 2.4, flame: .55, speed: 5.4, maxSpeed: 8, dropChance: .4, round: 120, wallEvery: .32, radius: .58, tick: 50 };
export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const wx = (i) => (i - (W - 1) / 2) * C, wz = (j) => (j - (H - 1) / 2) * C, ci = (x) => Math.round(x / C + (W - 1) / 2), cj = (z) => Math.round(z / C + (H - 1) / 2);
export const key = (i, j) => j * W + i, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const cellAt = (grid, i, j) => i < 0 || j < 0 || i >= W || j >= H ? 1 : grid[key(i, j)];
/** Cells a pot will burn. Stone stops the fire; a crate burns and stops it. */
export function reachCells(grid, i, j, r) {
  const out = [[i, j]];
  for (const [a, b] of DIRS) for (let n = 1; n <= r; n++) { const x = i + a * n, y = j + b * n, v = cellAt(grid, x, y); if (v === 1) break; out.push([x, y]); if (v === 2) break; }
  return out;
}
/** Pushes a round body out of blocked cells, so it slides along walls and round corners. */
export function slide(blocked, x, z) {
  const R = CFG.radius, i0 = ci(x), j0 = cj(z);
  for (let pass = 0; pass < 2; pass++) for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
    if (!blocked(i, j)) continue; const cx = wx(i), cz = wz(j), nx = clamp(x, cx - .92, cx + .92), nz = clamp(z, cz - .92, cz + .92), dx = x - nx, dz = z - nz, d = Math.hypot(dx, dz);
    if (d < R && d > 1e-5) { x = nx + dx / d * R; z = nz + dz / d * R; }
  }
  return [x, z];
}
/** Order in which the walls close in at the end of a long versus round: from the outside, round and round. */
export const SPIRAL = (() => { const o = []; let a = 1, b = 1, c = W - 2, d = H - 2; while (a <= c && b <= d) { for (let i = a; i <= c; i++) o.push([i, b]); for (let j = b + 1; j <= d; j++) o.push([c, j]); if (d > b) for (let i = c - 1; i >= a; i--) o.push([i, d]); if (c > a) for (let j = d - 1; j > b; j--) o.push([a, j]); a++; b++; c--; d--; } return o; })();
const CORNERS = [[1, H - 2, 0], [W - 2, 1, Math.PI], [W - 2, H - 2, 0], [1, 1, Math.PI]], FRONT = [[7, H - 2, 0], [5, H - 2, 0], [9, H - 2, 0], [3, H - 2, 0]];
const r2 = (v) => Math.round(v * 100) / 100, pick = (a) => a[Math.random() * a.length | 0];
const UPS = ['pot', 'pot', 'reach', 'reach', 'shoe'];

export class Sim {
  /** @param o {mode:'versus'|'coop', wins, lives, foes:boolean, players:[{slot,name}]} */
  constructor(o) {
    this.o = o; this.t = 0; this.events = []; this.ids = 1; this.round = 0; this.done = null;
    this.players = o.players.map((p) => ({ slot: p.slot, name: p.name, x: 0, z: 0, f: 0, v: 0, lives: o.lives, alive: true, pts: 0, wins: 0, pots: 1, reach: 2, speed: CFG.speed, inv: 0, got: [], budget: 3, seen: 0 }));
    this.nextRound();
  }
  emit(e) { this.events.push(e); }
  at(i, j) { return cellAt(this.grid, i, j); }
  potAt(i, j) { return this.pots.find((p) => p.i === i && p.j === j); }
  get versus() { return this.o.mode === 'versus'; }

  nextRound() {
    this.round++; this.grid = []; this.pots = []; this.flames = []; this.foes = []; this.ups = []; this.wall = 0; this.wallT = 0; this.phase = 'count'; this.timer = 3; this.left = CFG.round; this.layout = (this.round - 1) % 3;
    const spots = this.versus ? CORNERS : FRONT;
    this.players.forEach((p, k) => {
      const s = spots[this.versus && this.players.length > 1 ? (k + this.round - 1) % 4 : k]; p.x = wx(s[0]); p.z = wz(s[1]); p.f = s[2]; p.v = 0; p.inv = 1.5; p.budget = 3;
      if (this.versus) Object.assign(p, { lives: this.o.lives, pots: 1, reach: 2, speed: CFG.speed, got: [] }); else if (!p.alive) p.lives = 1;
      p.alive = !p.gone; p.i0 = s[0]; p.j0 = s[1];
    });
    const near = (i, j) => Math.min(...this.players.map((p) => Math.abs(i - p.i0) + Math.abs(j - p.j0))), free = [];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      let stone = !i || !j || i === W - 1 || j === H - 1 || (i % 2 === 0 && j % 2 === 0), open = false;
      if (this.layout === 1 && i > 4 && i < 10 && j > 3 && j < 9) { stone = false; open = true; }                                   // open square in the middle
      if (this.layout === 2 && ((i === 7 && (j === 2 || j === 10)) || (j === 6 && (i === 3 || i === 11)) || (i === 7 && j === 6))) stone = true; // longer walls
      let v = stone ? 1 : 0; const n = near(i, j);
      if (!v && n > 1 && !open && (n === 2 || Math.random() < CFG.crateChance)) v = 2; this.grid.push(v); if (!v && n > 5) free.push([i, j]);
    }
    const n = this.versus ? (this.o.foes ? 3 : 0) : Math.min(2 + this.round + this.players.length, 12);
    for (let k = 0; k < n && free.length; k++) {
      const [i, j] = free.splice(Math.random() * free.length | 0, 1)[0]; for (const [a, b] of DIRS) if (this.at(i + a, j + b) === 2) { this.grid[key(i + a, j + b)] = 0; break; }
      const kind = k % 3 === 2 ? 1 : 0; this.foes.push({ id: this.ids++, kind, i, j, ti: i, tj: j, q: 1, dir: null, sp: kind ? 1.35 : .95, wait: Math.random(), x: wx(i), z: wz(j) });
    }
    this.events = []; this.emit(this.full('round'));
  }
  /** Everything a browser needs to draw the match from nothing: sent at each round and after a reconnect. */
  full(why = 'back') {
    return { e: 'full', why, mode: this.o.mode, wins: this.o.wins, foesOn: this.o.foes, round: this.round, layout: this.layout, phase: this.phase, timer: this.timer, left: this.left, wall: this.wall, grid: this.grid.join(''),
      pl: this.players.map((p) => ({ s: p.slot, n: p.name, x: r2(p.x), z: r2(p.z), f: r2(p.f), a: p.alive, w: p.wins, gone: !!p.gone, st: this.stat(p) })),
      pots: this.pots.map((p) => ({ id: p.id, i: p.i, j: p.j, r: p.r, o: p.o, t: r2(p.t) })), foes: this.foes.map((f) => [f.id, f.kind, r2(f.x), r2(f.z)]), ups: this.ups.map((u) => [u.id, u.i, u.j, u.k]) };
  }
  stat(p) { return [p.lives, p.pts, p.pots, p.reach, r2(p.speed)]; }
  /** Small update, sent every tick. */
  snap() { const e = this.events; this.events = []; return { t: 's', c: Math.round(this.t * 1000), l: Math.ceil(this.left), p: this.players.filter((p) => !p.gone).map((p) => [p.slot, r2(p.x), r2(p.z), r2(p.f), r2(p.v), p.alive ? 1 : 0, p.inv > 0 ? 1 : 0, ...this.stat(p)]), f: this.foes.map((f) => [f.id, r2(f.x), r2(f.z)]), e }; }

  /* ---- from players ---- */
  move(slot, m) {
    const p = this.players.find((q) => q.slot === slot); if (!p || !p.alive || this.phase === 'count') return; const { x, z, f, v } = m; if (![x, z, f, v].every(Number.isFinite)) return; if (m.r !== this.round) return; // left over from the last round
    p.budget = Math.min(3.5, p.budget + (this.t - p.seen) * p.speed * 1.25); p.seen = this.t; const d = Math.hypot(x - p.x, z - p.z);
    if (d > p.budget + .3 || this.at(ci(x), cj(z))) { this.emit({ e: 'fix', p: slot, x: r2(p.x), z: r2(p.z) }); return; }
    p.budget -= d; p.x = x; p.z = z; p.f = f; p.v = clamp(v, 0, 1);
  }
  drop(slot, i, j) {
    const p = this.players.find((q) => q.slot === slot); if (!p || !p.alive || this.phase !== 'play') return; i |= 0; j |= 0;
    if (Math.hypot(wx(i) - p.x, wz(j) - p.z) > 2.6 || this.at(i, j) || this.potAt(i, j) || this.pots.filter((q) => q.o === slot).length >= p.pots) { this.emit({ e: 'nopot', p: slot, i, j }); return; }
    const q = { id: this.ids++, i, j, r: p.reach, o: slot, t: CFG.fuse }; this.pots.push(q); this.emit({ e: 'pot', ...q });
  }
  leave(slot) { const p = this.players.find((q) => q.slot === slot); if (!p || p.gone) return; p.gone = true; if (p.alive) { p.alive = false; this.emit({ e: 'out', p: slot, by: -1, why: 'left' }); } }

  /* ---- one step ---- */
  tick(dt) {
    this.t += dt;
    if (this.phase === 'count') { if ((this.timer -= dt) <= 0) { this.phase = 'play'; this.players.forEach((p) => { p.seen = this.t; p.budget = 1.5; }); this.emit({ e: 'go' }); } return; }
    if (this.phase === 'done') return;
    for (const p of this.players) p.inv = Math.max(0, p.inv - dt);
    for (const p of [...this.pots]) if ((p.t -= dt) <= 0) this.burst(p);
    this.flames = this.flames.filter((f) => (f.t -= dt) > 0); this.stepFoes(dt);
    if (this.phase === 'play') { this.players.forEach((p) => p.alive && this.touch(p)); if (this.versus) this.close(dt); this.check(); }
    else if ((this.timer -= dt) <= 0) { if (this.final) { this.phase = 'done'; this.done = this.final; this.emit({ e: 'match', ...this.final }); } else this.nextRound(); }
  }
  burst(p) {
    if (p.done) return; p.done = true; this.pots = this.pots.filter((q) => q !== p); const c = reachCells(this.grid, p.i, p.j, p.r), b = [], own = this.players.find((q) => q.slot === p.o);
    for (const [i, j] of c) { this.flames.push({ i, j, t: CFG.flame, o: p.o }); const k = key(i, j); if (this.grid[k] === 2) { this.grid[k] = 0; b.push([i, j]); if (own) own.pts += 10; } const q = this.potAt(i, j); if (q) q.t = Math.min(q.t, .09); }
    this.emit({ e: 'burst', id: p.id, i: p.i, j: p.j, c, b }); for (const [i, j] of b) if (Math.random() < CFG.dropChance) this.addUp(i, j, pick(UPS));
  }
  addUp(i, j, k) { const u = { id: this.ids++, i, j, k }; this.ups.push(u); this.emit({ e: 'up', ...u }); }
  touch(p) {
    const i = ci(p.x), j = cj(p.z), hot = this.flames.find((f) => f.i === i && f.j === j && f.t > .12 && (this.versus || f.o === p.slot)); // friends' fire is safe in co-op
    if (hot) this.hurt(p, hot.o); else if (this.foes.some((f) => Math.hypot(f.x - p.x, f.z - p.z) < 1)) this.hurt(p, -2);
    const u = this.ups.findIndex((q) => q.i === i && q.j === j);
    if (u >= 0 && p.alive) { const q = this.ups.splice(u, 1)[0]; if (q.k === 'pot') p.pots = Math.min(6, p.pots + 1); if (q.k === 'reach') p.reach = Math.min(8, p.reach + 1); if (q.k === 'shoe') p.speed = Math.min(CFG.maxSpeed, p.speed + .55); p.got.push(q.k); p.pts += 20; this.emit({ e: 'take', id: q.id, p: p.slot, k: q.k }); }
  }
  hurt(p, by, all) {
    if (!p.alive || (p.inv > 0 && !all)) return; p.lives = all ? 0 : p.lives - 1; p.inv = 2.2; const foe = this.players.find((q) => q.slot === by && q !== p); if (foe && this.versus) foe.pts += p.lives > 0 ? 50 : 150;
    if (p.lives > 0) { this.emit({ e: 'hit', p: p.slot, by }); return; }
    p.alive = false; this.emit({ e: 'out', p: p.slot, by }); // some of what they carried goes back into the courtyard
    const free = []; for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) if (!this.at(i, j) && !this.potAt(i, j) && !this.ups.some((u) => u.i === i && u.j === j) && !this.flames.some((f) => f.i === i && f.j === j)) free.push([i, j]);
    if (this.versus) for (const k of p.got.splice(0, 3)) if (free.length) { const [i, j] = free.splice(Math.random() * free.length | 0, 1)[0]; this.addUp(i, j, k); }
  }
  close(dt) { // walls close in when a round runs long
    this.left = Math.max(0, this.left - dt); if (this.left > 0) return; this.wallT -= dt; if (this.wallT > 0) return; this.wallT = CFG.wallEvery;
    while (this.wall < SPIRAL.length) {
      const [i, j] = SPIRAL[this.wall++], k = key(i, j); if (this.grid[k] === 1) continue; this.grid[k] = 1; this.pots = this.pots.filter((p) => p.i !== i || p.j !== j); this.ups = this.ups.filter((u) => u.i !== i || u.j !== j); this.emit({ e: 'wall', i, j, n: this.wall });
      for (const f of [...this.foes]) if (ci(f.x) === i && cj(f.z) === j || f.ti === i && f.tj === j) this.killFoe(f, -1); for (const p of this.players) if (p.alive && ci(p.x) === i && cj(p.z) === j) this.hurt(p, -3, true); break;
    }
  }
  check() {
    const here = this.players.filter((p) => !p.gone), up = here.filter((p) => p.alive); this.final = null;
    if (this.versus) {
      if (up.length > 1) { this.endT = 0; return; } this.endT = (this.endT || 0) + CFG.tick / 1000; if (this.endT < .7 && here.length > 1) return; // a moment for two players to go out together
      const w = up[0] ?? null; this.endT = 0; if (w) { w.wins++; w.pts += 100; } if (here.length < 2 || (w && w.wins >= this.o.wins)) this.final = { w: w ? w.slot : here[0]?.slot ?? -1, why: here.length < 2 ? 'left' : 'won' };
      this.phase = 'over'; this.timer = 3.5; this.emit({ e: 'end', w: w ? w.slot : -1, wins: this.players.map((p) => [p.slot, p.wins]) });
    } else if (!up.length) { this.final = { w: -1, round: this.round, why: 'lost' }; this.phase = 'over'; this.timer = 2.5; this.emit({ e: 'end', w: -1, wins: [] }); }
    else if (!this.foes.length) { up.forEach((p) => { p.pts += 200; }); this.phase = 'over'; this.timer = 3; this.emit({ e: 'end', w: -2, wins: [] }); }
  }

  /* ---- creatures ---- */
  killFoe(f, by) { this.foes.splice(this.foes.indexOf(f), 1); const p = this.players.find((q) => q.slot === by); if (p) p.pts += f.kind ? 250 : 100; this.emit({ e: 'foe', id: f.id, by }); }
  danger() { const s = new Set(); this.pots.forEach((p) => reachCells(this.grid, p.i, p.j, p.r).forEach((c) => s.add(key(...c)))); this.flames.forEach((f) => s.add(key(f.i, f.j))); return s; }
  chase(f, goals) {
    const seen = new Set([key(f.i, f.j)]), q = [[f.i, f.j, null, 0]];
    while (q.length) { const [i, j, first, n] = q.shift(); if (goals.has(key(i, j))) return first; if (n > 7) continue; for (const d of DIRS) { const a = i + d[0], b = j + d[1], k = key(a, b); if (this.at(a, b) || this.potAt(a, b) || seen.has(k)) continue; seen.add(k); q.push([a, b, first || d, n + 1]); } } return null;
  }
  stepFoes(dt) {
    if (!this.foes.length) return; const bad = this.danger(), goals = new Set(this.players.filter((p) => p.alive).map((p) => key(ci(p.x), cj(p.z))));
    for (const f of [...this.foes]) {
      if (f.wait > 0) f.wait -= dt;
      else if (f.q >= 1) {
        f.i = f.ti; f.j = f.tj; const isBad = (d) => bad.has(key(f.i + d[0], f.j + d[1])), open = DIRS.filter((d) => !this.at(f.i + d[0], f.j + d[1]) && !this.potAt(f.i + d[0], f.j + d[1])), safe = open.filter((d) => !isBad(d)), inBad = bad.has(key(f.i, f.j));
        let d = f.kind && !inBad ? this.chase(f, goals) : null; if (d && isBad(d)) d = null;
        const pool = safe.length ? (Math.random() < (f.kind ? .95 : .75) ? safe : open) : inBad ? open : [];
        if (!d && f.dir && pool.includes(f.dir) && Math.random() < .7) d = f.dir; if (!d && pool.length) d = pick(pool);
        if (d) { f.dir = d; f.ti = f.i + d[0]; f.tj = f.j + d[1]; f.q = 0; } else f.wait = .3;
      }
      if (f.q < 1) { f.q = Math.min(1, f.q + dt * f.sp); f.x = wx(f.i) + (wx(f.ti) - wx(f.i)) * f.q; f.z = wz(f.j) + (wz(f.tj) - wz(f.j)) * f.q; }
      const i = ci(f.x), j = cj(f.z), hot = this.flames.find((q) => q.i === i && q.j === j && q.t > .08); if (hot) this.killFoe(f, hot.o);
    }
  }
}
