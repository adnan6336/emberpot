/** The player's side: input, own movement, smoothing of everyone else, camera, sound, menus. The rules are in sim.js. */
import { Sim, W, H, C, CFG, MAXP, SPIRAL, wx, wz, ci, cj, key, clamp, cellAt, reachCells, slide } from './sim.js';
import { Net, roomCode } from './net.js';
import * as V from './world.js';
const $ = (i) => document.getElementById(i), { T, rnd, calm } = V, coarse = matchMedia('(pointer:coarse)').matches;
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } }, sess = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch { return null; } };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }; // names from other people only ever go in as text
const dot = (s) => { const d = el('span', 'dot'); d.style.background = V.COL[s]; return d; };

/* ---------- state ---------- */
const G = { me: 0, mode: 'coop', round: 1, phase: 'idle', cd: 0, left: 0, wall: 0, wins: 3, grid: [], pots: new Map(), flames: [], foes: new Map(), ups: new Map(), pl: new Map(), fall: new Map(), solo: null, acc: 0, time: 0, shake: 0, dirty: true, room: null };
const P = { x: 0, z: 0, f: 0, mv: 0, sentAt: 0, last: '', on: false }; // me, moved here without waiting for the network
const L = { yaw: 0, pitch: .46, idle: 9, top: false, want: false, k: 0, follow: +(store('ep.follow') ?? 1), mouse: +(store('ep.mouse') ?? 1) }; // follow, mouse: the player's own settings
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // shortest way round
let view = 'home', tmpN = 0;
const setView = (v) => { view = v; document.body.dataset.view = v; if (v !== 'play') document.pointerLockElement && document.exitPointerLock(); if (v === 'home') { loadRooms(); G.room = null; } };
const mine = () => G.pl.get(G.me), at = (i, j) => cellAt(G.grid, i, j), potAt = (i, j) => { for (const p of G.pots.values()) if (p.i === i && p.j === j) return p; };
const nameOf = (s) => s === G.me ? 'You' : G.pl.get(s)?.n ?? 'Someone';
let toastT = 0; const toast = (t, s = 1.7) => { $('toast').textContent = t; $('toast').style.opacity = 1; toastT = s; };
let noteT; const note = (t, ms = 4000) => { clearTimeout(noteT); $('note').textContent = t; $('note').hidden = !t; if (t && ms) noteT = setTimeout(() => { $('note').hidden = true; }, ms); };

/* ---------- sound ---------- */
let ac, mute = store('ep.mute') === '1';
const audio = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch { /* no sound here */ } };
function tone(f, f2, d, type = 'sine', v = .2) { if (!ac || mute) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(ac.destination); o.start(); o.stop(t + d); }
let nb; function blastSnd(v) { if (!ac || mute) return; if (!nb) { const n = ac.sampleRate * .5 | 0; nb = ac.createBuffer(1, n, ac.sampleRate); const d = nb.getChannelData(0); for (let k = 0; k < n; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / n) ** 2; } const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; f.type = 'lowpass'; f.frequency.value = 700; g.gain.value = v; s.connect(f).connect(g).connect(ac.destination); s.start(); tone(120, 38, .4, 'sine', v * .8); }
const chime = (list) => list.forEach((n, k) => setTimeout(() => tone(n, n, .3, 'triangle', .16), k * 110));

/* ---------- messages from the room (or from the solo game) ---------- */
const clock = { best: null, late: 0, c: 0 };
const send = (m) => { if (G.solo) { if (m.t === 'm') G.solo.move(0, m); else if (m.t === 'd') G.solo.drop(0, m.i, m.j); } else net.send(m); };
function onSnap(m) {
  const now = performance.now(), o = m.c - now; if (clock.best === null || m.c < clock.c - 500) { clock.best = o; clock.late = 0; } clock.c = m.c; clock.best = Math.max(clock.best - .4, o); clock.late = Math.max(clock.best - o, clock.late * .975);
  for (const e of m.e) onEvent(e); G.left = m.l;
  for (const [s, x, z, f, v, alive, inv, lives, pts, pots, reach, speed] of m.p) { const p = G.pl.get(s); if (!p) continue; Object.assign(p, { lives, pts, pots, reach, speed, inv }); p.buf.push({ c: m.c, x, z, f, v }); if (p.buf.length > 40) p.buf.shift(); }
  for (const [id, x, z] of m.f) { const f = G.foes.get(id); if (f) { f.buf.push({ c: m.c, x, z }); if (f.buf.length > 40) f.buf.shift(); } }
  board();
}
/** Where something was a moment ago. The delay grows by itself when updates arrive unevenly (backup links), so movement stays smooth. */
function sample(buf) {
  if (!buf.length) return null; const t = performance.now() + clock.best - clamp(65 + clock.late, 65, 700); while (buf.length > 2 && buf[1].c <= t) buf.shift(); const a = buf[0], b = buf[1]; if (!b || t <= a.c) return a; const q = clamp((t - a.c) / (b.c - a.c), 0, 1); if (Math.hypot(b.x - a.x, b.z - a.z) > 4) return b;
  return { x: a.x + (b.x - a.x) * q, z: a.z + (b.z - a.z) * q, f: a.f === undefined ? 0 : a.f + Math.atan2(Math.sin(b.f - a.f), Math.cos(b.f - a.f)) * q, v: b.v ?? 0 };
}
function clear() { for (const m of [G.pots, G.foes, G.ups, G.pl]) { for (const o of m.values()) o.g && V.drop(o.g); m.clear(); } G.flames = []; G.fall.clear(); }
function addPot(e) { const g = V.makePot(e.o); g.position.set(wx(e.i), 0, wz(e.j)); const p = { ...e, g, inside: Math.max(Math.abs(P.x - wx(e.i)), Math.abs(P.z - wz(e.j))) < 1.5 }; G.pots.set(e.id, p); return p; }
function addUp(id, i, j, k) { const g = V.makeUp(k); g.position.set(wx(i), 0, wz(j)); G.ups.set(id, { g, i, j, k }); }
const UPN = { pot: 'One more pot', reach: 'Longer reach', shoe: 'Faster feet' };
const EV = {
  full(e) {
    clear(); Object.assign(G, { mode: e.mode, round: e.round, phase: e.phase, cd: e.timer, left: e.left, wall: e.wall, wins: e.wins, dirty: true, grid: [...e.grid].map(Number) });
    for (const p of e.pl) if (!p.gone) { const [lives, pts, pots, reach, speed] = p.st; G.pl.set(p.s, { n: p.n, g: V.makeHero(p.s, p.s === G.me ? '' : p.n), alive: p.a, w: p.w, lives, pts, pots, reach, speed, inv: 0, buf: [], x: p.x, z: p.z }); }
    e.pots.forEach(addPot); e.foes.forEach(([id, kind, x, z]) => { const g = V.makeFoe(kind); g.position.set(x, 0, z); G.foes.set(id, { g, kind, buf: [], x, z }); }); e.ups.forEach((u) => addUp(...u));
    const m = e.pl.find((p) => p.s === G.me); if (m) { Object.assign(P, { x: m.x, z: m.z, f: m.f, mv: 0, on: m.a, last: '' }); L.yaw = m.f; L.pitch = .46; L.idle = 9; sm.set(P.x, 0, P.z); } L.top = P.on ? L.want : true;
    if (view !== 'play') { setView('play'); if (!coarse && !document.pointerLockElement) note('Click the game to look around with the mouse.', 5000); } if (e.why === 'round') { $('sTw').hidden = e.mode !== 'versus'; G.said = 9; }
  },
  go() { G.phase = 'play'; toast('Go!', .8); tone(520, 1040, .25, 'triangle', .2); },
  pot(e) { const t = e.o === G.me && [...G.pots].find(([id, p]) => typeof id === 'string' && p.i === e.i && p.j === e.j); if (t) { G.pots.delete(t[0]); G.pots.set(e.id, { ...t[1], ...e, tmp: 0 }); } else { addPot(e); const h = G.pl.get(e.o); if (h) h.g.duck = .25; } },
  nopot(e) { if (e.p === G.me) for (const [id, p] of G.pots) if (typeof id === 'string' && p.i === e.i && p.j === e.j) { V.drop(p.g); G.pots.delete(id); } },
  burst(e) {
    const p = G.pots.get(e.id); if (p) { V.drop(p.g); G.pots.delete(e.id); } for (const [i, j] of e.c) { V.fire(i, j); G.flames.push({ i, j, t: CFG.flame }); } for (const [i, j] of e.b) { G.grid[key(i, j)] = 0; G.dirty = true; V.spray(wx(i), .7, wz(j), '#e0a552', '#8a5424', 8); }
    const x = wx(e.i), z = wz(e.j), d = Math.hypot(x - P.x, z - P.z); G.shake = Math.max(G.shake, clamp(1.1 - d / 16, .12, 1)); V.boom.position.set(x, 1.6, z); V.boom.intensity = 90; blastSnd(clamp(.8 - d / 30, .15, .7));
  },
  up(e) { addUp(e.id, e.i, e.j, e.k); },
  take(e) { const u = G.ups.get(e.id); if (u) { V.drop(u.g); G.ups.delete(e.id); } if (e.p === G.me) { toast(UPN[e.k], 1.1); tone(600, 1200, .18, 'triangle', .2); } },
  hit(e) { if (e.p === G.me) { flash(); toast('Careful!', .9); } },
  out(e) {
    const p = G.pl.get(e.p); if (!p) return; p.alive = false; const o = e.p === G.me ? P : p; V.spray(o.x, 1, o.z, V.COL[e.p], V.HAT[e.p], 22); tone(320, 70, .5, 'sawtooth', .15);
    if (e.p === G.me) { P.on = false; flash(); L.top = true; toast(G.mode === 'coop' ? 'You are out until the next courtyard' : 'You are out', 2.2); } else if (e.why === 'left') { toast(p.n + ' left', 1.4); } else toast(e.by === G.me ? 'You got ' + p.n : p.n + ' is out', 1.4);
  },
  foe(e) { const f = G.foes.get(e.id); if (!f) return; V.spray(f.x, .8, f.z, f.kind ? '#9a4a84' : '#79c65f', f.kind ? '#47203f' : '#397a2f', 16); V.drop(f.g); G.foes.delete(e.id); tone(500, 150, .25, 'square', .07); },
  wall(e) { const k = key(e.i, e.j); if (!G.wall) toast('The walls are closing in', 1.8); G.wall = e.n; G.grid[k] = 1; G.fall.set(k, 7); G.dirty = true; for (const [id, p] of G.pots) if (p.i === e.i && p.j === e.j) { V.drop(p.g); G.pots.delete(id); } for (const [id, u] of G.ups) if (u.i === e.i && u.j === e.j) { V.drop(u.g); G.ups.delete(id); } },
  fix(e) { if (e.p === G.me) { P.x = e.x; P.z = e.z; } },
  end(e) { G.phase = 'over'; for (const [s, w] of e.wins) { const p = G.pl.get(s); if (p) p.w = w; } if (e.w === -2) { toast('Courtyard clear', 2.6); chime([523, 659, 784, 1046]); } else if (e.w >= 0) { toast(e.w === G.me ? 'You win the round' : nameOf(e.w) + ' wins the round', 3); if (e.w === G.me) chime([523, 659, 784, 1046]); } else toast(G.mode === 'coop' ? 'The creatures win' : 'Nobody wins this round', 2.6); },
  match(e) {
    const list = [...G.pl].map(([s, p]) => ({ s, ...p })).sort((a, b) => (G.mode === 'versus' ? b.w - a.w : 0) || b.pts - a.pts); $('eT').textContent = G.mode === 'versus' ? (e.w === G.me ? 'You win!' : e.w >= 0 ? nameOf(e.w) + ' wins' : 'Match over') : 'Burnt out';
    $('eP').textContent = G.mode === 'versus' ? (e.why === 'left' ? 'The other players left the match.' : `First to ${G.wins} round${G.wins > 1 ? 's' : ''}.`) : `You reached courtyard ${e.round}.`;
    $('eL').replaceChildren(...list.map((p) => { const d = el('div'); d.append(dot(p.s), el('b', '', p.s === G.me && !G.solo ? p.n + ' (you)' : p.n), el('span', '', (G.mode === 'versus' ? `${p.w} won, ` : '') + p.pts + ' points')); return d; })); $('again').textContent = G.solo ? 'Play again' : 'Back to the room'; if (e.w === G.me) chime([523, 659, 784, 1046, 1318]); setView('end');
  },
};
const onEvent = (e) => EV[e.e]?.(e);
const flash = () => { G.shake = .9; $('hurt').style.opacity = .9; setTimeout(() => { $('hurt').style.opacity = 0; }, 170); tone(260, 90, .35, 'sawtooth', .16); };
let boardKey = ''; function board() {
  const list = [...G.pl], k = JSON.stringify(list.map(([s, p]) => [s, p.lives, p.alive, p.w, p.pts, p.n])); if (k !== boardKey) { boardKey = k; $('board').replaceChildren(...list.map(([s, p]) => { const d = el('div', (s === G.me ? 'me ' : '') + (p.alive ? '' : 'out')); d.append(dot(s), el('span', 'nm', p.n), el('span', 'hp', p.alive ? '♥'.repeat(p.lives) : 'out'), el('span', 'sc', G.mode === 'versus' ? p.w : p.pts)); return d; })); }
  const m = mine(); if (m) { $('sP').textContent = Math.max(0, m.pots - [...G.pots.values()].filter((p) => p.o === G.me).length); $('sR').textContent = m.reach; } $('sT').textContent = G.left > 0 ? G.left + ' s' : 'now';
}

/* ---------- room connection and menus ---------- */
const WHY = { full: 'That room already has four players.', none: 'There is no room with that code. Check it, or create a new one.', version: 'The game was updated. Reload the page to join.', kicked: 'The host removed you from the room.', bad: 'Could not join. Reload the page and try again.' };
const net = new Net((m) => {
  if (m.t === 's') return onSnap(m);
  if (m.t === 'you') { G.me = m.seat; G.solo = null; sess('ep.room', net.code); note(net.way ? 'WebSocket is blocked on this network, so the game is using its backup link.' : '', 6000); }
  else if (m.t === 'room') { G.room = m; if (location.hash.slice(1) !== m.code) history.replaceState(null, '', '#' + m.code); if (view === 'home' || (view === 'play' && !m.busy && G.phase !== 'over')) setView('room'); drawRoom(); }
  else if (m.t === 'drop') note(net.seated ? 'Connection lost. Joining again...' : m.way === 'socket' ? 'Connecting...' : 'Trying the backup link...', 0);
  else if (m.t === 'lost') gone('Could not reach the room. Check your internet connection and try again.'); else if (m.t === 'bye') gone(WHY[m.why] ?? 'The room closed.');
});
function gone(text) { net.close(); sess('ep.room', ''); history.replaceState(null, '', location.pathname + location.search); clear(); note(''); showcase(); setView('home'); $('msg').textContent = text; busy(false); }
const busy = (b) => { for (const k of ['create', 'solo']) $(k).disabled = b; $('joinF').querySelector('button').disabled = b; };
const myName = () => { const n = $('name').value.trim() || 'Player ' + (10 + Math.random() * 89 | 0); $('name').value = n; store('ep.name', n); return n; };
function connect(code, create) { audio(); busy(true); note('Connecting...', 0); net.tries = 0; net.connect(code, myName(), create); }
$('create').onclick = () => connect(roomCode(), true);
$('joinF').onsubmit = (e) => { e.preventDefault(); const c = $('code').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 5) { $('msg').textContent = 'A room code has five letters.'; return; } connect(c, false); };
$('solo').onclick = $('again').onclick = () => { audio(); if (view === 'end' && !G.solo) { drawRoom(); setView(G.room ? 'room' : 'home'); return; } soloStart(); };
function soloStart() { G.me = 0; clock.best = null; G.solo = new Sim({ mode: 'coop', wins: 1, lives: 3, foes: true, players: [{ slot: 0, name: myName() }] }); G.acc = 0; lock(); onSnap(G.solo.snap()); }
const leave = () => { if (G.solo) { G.solo = null; clear(); showcase(); setView('home'); } else gone('You left the room.'); }; $('leave').onclick = $('eLeave').onclick = leave;
let sure = 0; $('quit').onclick = () => { if (performance.now() - sure < 2500) { $('quit').textContent = 'Leave'; sure = 0; leave(); } else { sure = performance.now(); $('quit').textContent = 'Tap again to leave'; setTimeout(() => { $('quit').textContent = 'Leave'; }, 2500); } };
$('copy').onclick = async () => { const u = location.origin + location.pathname + '#' + G.room.code; try { await navigator.clipboard.writeText(u); $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy invite link'; }, 1500); } catch { note(u, 12000); } };
const OPT = { oMode: 'mode', oWins: 'wins', oLives: 'lives', oFoes: 'foes', oOpen: 'open' };
for (const [id, k] of Object.entries(OPT)) $(id).onchange = (e) => { const v = e.target.value; net.send({ t: 'set', set: { [k]: k === 'mode' ? v : k === 'foes' || k === 'open' ? !!v : +v } }); };
$('start').onclick = () => { audio(); lock(); net.send({ t: 'start' }); };
function drawRoom() {
  const r = G.room; if (!r) return; busy(false); const host = r.host === G.me, n = r.seats.filter((s) => s?.on).length; document.body.dataset.mode = r.set.mode; $('rCode').textContent = r.code;
  $('seats').replaceChildren(...r.seats.map((s, k) => { const d = el('div', s ? '' : 'empty'); if (!s) { d.append('Open seat'); return d; } d.append(dot(k), el('b', '', s.name + (k === G.me ? ' (you)' : '')), el('span', 'small', !s.on ? 'reconnecting' : k === r.host ? 'host' : '')); if (host && k !== G.me) { const b = el('button', '', 'Remove'); b.onclick = () => net.send({ t: 'kick', seat: k }); d.append(b); } return d; }));
  for (const [id, k] of Object.entries(OPT)) { $(id).value = typeof r.set[k] === 'boolean' ? (r.set[k] ? '1' : '') : r.set[k]; $(id).disabled = !host || r.busy; }
  const few = r.set.mode === 'versus' && n < 2; $('start').hidden = !host || r.busy; $('start').disabled = few; $('rMsg').textContent = r.busy ? 'A match is running. You will play in the next one.' : few ? 'Versus needs at least two players. Send the invite link to a friend.' : host ? 'Ready when you are.' : 'Waiting for the host to start.';
}
async function loadRooms() {
  if (view !== 'home' || document.hidden) return; let list = null; try { const r = await fetch('rooms', { cache: 'no-store' }); if (r.ok) list = await r.json(); } catch { /* offline */ }
  if (!list?.length) { $('rooms').replaceChildren(el('p', '', list ? 'No open rooms right now. Create one and invite friends.' : 'The room list cannot be reached.')); return; }
  $('rooms').replaceChildren(...list.map((r) => { const d = el('div'), b = el('button', '', 'Join'); b.disabled = r.n >= MAXP; b.setAttribute('aria-label', 'Join ' + r.name); b.onclick = () => connect(r.code, false); d.append(el('b', '', r.name + "'s room"), el('span', 'small', `${r.mode === 'versus' ? 'Versus' : 'Together'}, ${r.n} of ${MAXP}`), b); return d; }));
}
setInterval(loadRooms, 8000); document.addEventListener('visibilitychange', loadRooms);

/* ---------- input ---------- */
const K = {}, joy = { x: 0, y: 0, id: null }; let locked = false, lookId = null, lx = 0, ly = 0; const vw = $('view');
const swing = (a) => { L.yaw += a; L.idle = 0; }, look = (dx, dy) => { dx *= L.mouse; dy *= L.mouse; swing(-dx * .0028); L.pitch = clamp(L.pitch + dy * .0022, .1, 1.2); }, flip = () => { L.top = !L.top; if (P.on) L.want = L.top; };
addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey || view !== 'play') return; if (/^(Space|Arrow)/.test(e.code)) e.preventDefault(); if (e.repeat) return; K[e.code] = 1; if (e.code === 'Space') dropPot(); if (e.code === 'KeyV') flip(); if (e.code === 'KeyM') { mute = !mute; store('ep.mute', mute ? '1' : '0'); toast(mute ? 'Sound off' : 'Sound on', 1); } });
addEventListener('keyup', (e) => { K[e.code] = 0; }); addEventListener('blur', () => { for (const k in K) K[k] = 0; }); document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === vw; if (locked) note(''); });
function lock() { if (coarse) return; try { vw.requestPointerLock?.()?.catch?.(() => {}); } catch { /* not allowed here */ } }
vw.addEventListener('pointerdown', (e) => { if (view !== 'play') return; audio(); if (e.pointerType === 'mouse') { if (locked) { if (e.button === 0) dropPot(); } else { lock(); lookId = e.pointerId; lx = e.clientX; ly = e.clientY; } return; } try { vw.setPointerCapture(e.pointerId); } catch { /* fine */ } if (e.clientX < innerWidth * .45 && joy.id === null) { joy.id = e.pointerId; moveJoy(e); } else { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; } });
function moveJoy(e) { const r = $('stick').getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 46, y = (e.clientY - r.top - r.height / 2) / 46; const n = Math.max(1, Math.hypot(x, y)); joy.x = x / n; joy.y = y / n; $('knob').style.transform = `translate(${joy.x * 36}px,${joy.y * 36}px)`; }
addEventListener('pointermove', (e) => { if (view !== 'play') return; if (locked) look(clamp(e.movementX, -120, 120), clamp(e.movementY, -120, 120)); else if (e.pointerId === joy.id) moveJoy(e); else if (e.pointerId === lookId) { const m = e.pointerType === 'mouse' ? 1 : 1.7; look((e.clientX - lx) * m, (e.clientY - ly) * m); lx = e.clientX; ly = e.clientY; } });
const lift = (e) => { if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; $('knob').style.transform = ''; } if (e.pointerId === lookId) lookId = null; }; addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
$('bDrop').addEventListener('pointerdown', (e) => { e.preventDefault(); audio(); dropPot(); }); $('bView').addEventListener('pointerdown', (e) => { e.preventDefault(); flip(); });

/* ---------- me ---------- */
const report = () => { P.sentAt = performance.now(); send({ t: 'm', x: +P.x.toFixed(2), z: +P.z.toFixed(2), f: +P.f.toFixed(2), v: +P.mv.toFixed(1), r: G.round }); };
function dropPot() {
  const m = mine(), i = ci(P.x), j = cj(P.z); if (!P.on || !m || G.phase !== 'play' || at(i, j) || potAt(i, j) || [...G.pots.values()].filter((p) => p.o === G.me).length >= m.pots) return;
  addPot({ id: 'tmp' + tmpN++, i, j, r: m.reach, o: G.me, t: CFG.fuse, tmp: performance.now() }); m.g.duck = .25; tone(190, 120, .12, 'triangle', .25); report(); send({ t: 'd', i, j }); board(); // shown at once; the room confirms it
}
/** Chase camera, as in open-world games. You always run relative to the camera, and it glides round behind the way you are really moving:
 *  sideways bends your path into a curve, straight back runs towards the camera, and along a wall it lines up with the wall. The mouse always wins. */
function chase(vx, vz, share, dt) {
  const free = clamp((L.idle - .7) / .6, 0, 1); if (share < .3 || !free) return;
  const d = turn(Math.atan2(-vx, -vz) - L.yaw); L.yaw += Math.sin(d) * (Math.abs(d) > 2.6 ? .4 : 1) * 2.3 * L.follow * share * free * dt;
  if (L.idle > 2) L.pitch += (.46 - L.pitch) * Math.min(1, dt * 1.2);
}
function stepMe(dt) {
  let f = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0) - joy.y, r = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0) + joy.x; const n = Math.hypot(f, r); if (n > 1) { f /= n; r /= n; }
  if (K.KeyQ || K.KeyE) swing(((K.KeyQ ? 1 : 0) - (K.KeyE ? 1 : 0)) * dt * 2.4); L.idle += dt; const go = P.on && G.phase !== 'count' && G.phase !== 'idle', m = go ? Math.min(1, n) : 0; P.mv += (m - P.mv) * Math.min(1, dt * 12); if (!P.on) return;
  const x0 = P.x, z0 = P.z, sp = mine()?.speed ?? CFG.speed;
  if (m > .05) { // the body turns towards where you steer and runs where it faces, so turns are round and not jerky
    const d = turn((L.top ? 0 : L.yaw) + Math.atan2(-r, f) - P.f); P.f = turn(P.f + clamp(d * (1 - Math.exp(-dt * 16)), -dt * 15, dt * 15)); const go = P.mv * Math.max(.25, Math.cos(turn(d))) * sp * dt; P.x -= Math.sin(P.f) * go; P.z -= Math.cos(P.f) * go;
  }
  for (const p of G.pots.values()) if (p.inside && Math.max(Math.abs(P.x - wx(p.i)), Math.abs(P.z - wz(p.j))) > 1.5) p.inside = false;
  [P.x, P.z] = slide((i, j) => { if (at(i, j)) return true; const p = potAt(i, j); return !!p && !p.inside; }, P.x, P.z);
  if (m > .05 && !L.top) chase(P.x - x0, P.z - z0, Math.min(1, Math.hypot(P.x - x0, P.z - z0) / (sp * dt)), dt);
  const now = performance.now(), k = P.x.toFixed(2) + P.z.toFixed(2) + (P.mv > .1); if (go && now - P.sentAt > 48 && (k !== P.last || now - P.sentAt > 1000)) { P.last = k; report(); }
}

/* ---------- camera and mini map ---------- */
const eye = new T.Vector3(), tgt = new T.Vector3(), sm = new T.Vector3(), e2 = new T.Vector3(), t2 = new T.Vector3(); let camD = 5.9;
function stepCam(dt) {
  if (view !== 'play') { const a = calm ? .6 : G.time * .08 + .6; V.cam.position.set(Math.sin(a) * 17, 10, Math.cos(a) * 17); V.cam.lookAt(0, 0, 0); return; }
  L.k += ((L.top ? 1 : 0) - L.k) * Math.min(1, dt * 6); V.widen(calm || L.top || !P.on ? 0 : P.mv * 5, dt); let o = P; if (!P.on) for (const p of G.pl.values()) if (p.alive) { o = p; break; } const q = Math.min(1, dt * (P.on ? 10 : 5)); sm.x += (o.x - sm.x) * q; sm.z += (o.z - sm.z) * q;
  const cp = Math.cos(L.pitch), sp = Math.sin(L.pitch), dx = Math.sin(L.yaw) * cp, dz = Math.cos(L.yaw) * cp; let want = 5.9;
  for (let d = 1; d < want; d += .2) { const x = sm.x + dx * d, z = sm.z + dz * d; if (Math.abs(x) < W - 2 && Math.abs(z) < H - 2 && at(ci(x), cj(z)) && 1.5 + sp * d < 1.8) { want = Math.max(1.6, d - .3); break; } } camD += (want - camD) * Math.min(1, dt * (want < camD ? 16 : 4));
  tgt.set(sm.x - Math.sin(L.yaw) * 1.4, 1.5, sm.z - Math.cos(L.yaw) * 1.4); eye.set(sm.x + dx * camD, 1.5 + sp * camD, sm.z + dz * camD); const far = Math.max(24, 24 * 1.25 / V.cam.aspect); e2.set(0, far, far * .28); t2.set(0, 0, .6); eye.lerp(e2, L.k); tgt.lerp(t2, L.k);
  if (G.shake > 0 && !calm) { const s = G.shake * G.shake * .3; eye.x += rnd(s, -s); eye.y += rnd(s, -s); eye.z += rnd(s, -s); } V.cam.position.copy(eye); V.cam.lookAt(tgt);
}
const mc = $('map').getContext('2d');
function drawMap() {
  const g = mc, s = 22; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0f5558'; g.fillRect(0, 0, 300, 300); g.translate(150, 150); g.rotate(L.top ? 0 : L.yaw); g.scale(s / C, s / C); g.translate(-sm.x, -sm.z); // turned so that up is always forward
  const box = (i, j, c, q = 1.86) => { g.fillStyle = c; g.fillRect(wx(i) - q / 2, wz(j) - q / 2, q, q); }, disc = (x, z, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, z, r, 0, 7); g.fill(); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = at(i, j); box(i, j, v === 1 ? '#0a3a3d' : v === 2 ? '#d99a45' : '#f6ead2', v === 1 ? 2.02 : 1.86); }
  for (const p of G.pots.values()) reachCells(G.grid, p.i, p.j, p.r).forEach((c) => at(...c) !== 2 && box(...c, '#ff9b7a')); G.flames.forEach((f) => box(f.i, f.j, '#ff4a1c')); for (const u of G.ups.values()) disc(wx(u.i), wz(u.j), .6, '#13a0a4'); for (const p of G.pots.values()) disc(wx(p.i), wz(p.j), .7, '#7c2f16'); for (const f of G.foes.values()) disc(f.x, f.z, .6, f.kind ? '#6b2f5b' : '#3c8a2c');
  for (const [s, p] of G.pl) if (p.alive && s !== G.me) { disc(p.x, p.z, 1.05, '#fff6e6'); disc(p.x, p.z, .8, V.COL[s]); } if (P.on) { g.translate(P.x, P.z); g.rotate(-P.f); g.fillStyle = V.COL[G.me]; g.strokeStyle = '#fff6e6'; g.lineWidth = .35; g.beginPath(); g.moveTo(0, -1.5); g.lineTo(1.1, 1.1); g.lineTo(0, .5); g.lineTo(-1.1, 1.1); g.closePath(); g.fill(); g.stroke(); }
}

/* ---------- every frame ---------- */
function step(dt) {
  G.time += dt; if (G.solo && view === 'play') { G.acc = Math.min(.25, G.acc + dt); while (G.solo && G.acc >= .05 && view === 'play') { G.acc -= .05; G.solo.tick(.05); onSnap(G.solo.snap()); } }
  if (view === 'play') {
    if (G.phase === 'count') { G.cd -= dt; const n = Math.ceil(G.cd); if (n > 0 && n < G.said) { G.said = n; toast((n === 3 ? (G.mode === 'versus' ? 'Round ' : 'Courtyard ') + G.round + ' in ' : '') + n, 1); tone(330, 330, .12, 'triangle', .15); } } stepMe(dt);
  }
  for (const [s, p] of G.pl) {
    if (s === G.me && view === 'play') { p.x = P.x; p.z = P.z; p.g.position.set(P.x, 0, P.z); p.g.rotation.y = P.f; V.poseHero(p.g, dt, G.time, P.mv, p.speed); }
    else { const q = sample(p.buf); if (q) { p.x = q.x; p.z = q.z; p.f = q.f; p.v = (p.v || 0) + (q.v - (p.v || 0)) * Math.min(1, dt * 12); } p.g.position.set(p.x, 0, p.z); p.g.rotation.y = p.f ?? 0; V.poseHero(p.g, dt, G.time, p.v || 0, p.speed); } p.g.visible = p.alive && !(p.inv && G.phase === 'play' && Math.sin(G.time * 28) > .35);
  }
  for (const f of G.foes.values()) { const q = sample(f.buf); let mv = .25; if (q) { const dx = q.x - f.x, dz = q.z - f.z; if (Math.hypot(dx, dz) > 1e-4) { mv = 1; const a = Math.atan2(-dx, -dz), r = f.g.rotation; r.y += Math.atan2(Math.sin(a - r.y), Math.cos(a - r.y)) * Math.min(1, dt * 9); } f.x = q.x; f.z = q.z; f.g.position.set(q.x, 0, q.z); } V.poseFoe(f.g, dt, mv); }
  const cells = new Map(); let soon = 9;
  for (const [id, p] of G.pots) { p.t = Math.max(0, p.t - dt); if (p.tmp && performance.now() - p.tmp > 3000) { V.drop(p.g); G.pots.delete(id); continue; } soon = Math.min(soon, p.t); const q = 1 - p.t / CFG.fuse, b = 1 + Math.sin(G.time * (8 + q * 22)) * (.04 + q * .08); p.g.scale.set(b, 2 - b, b); if (Math.random() < dt * (14 + q * 30)) V.puff(p.g.position.x + rnd(.2, -.2), .95, p.g.position.z + rnd(.2, -.2), { vy: rnd(3, 1.4), vx: rnd(.8, -.8), vz: rnd(.8, -.8), s0: .09, s1: .03, t: rnd(.6, .3) }); for (const c of reachCells(G.grid, p.i, p.j, p.r)) if (at(...c) !== 2) cells.set(key(...c), c); }
  if (G.mode === 'versus' && G.left <= 1 && view === 'play') for (let k = G.wall, n = 0; k < SPIRAL.length && n < 4; k++) if (at(...SPIRAL[k]) !== 1) { cells.set(key(...SPIRAL[k]), SPIRAL[k]); n++; soon = .5; }
  V.drawLanes(cells.values()); V.laneMat.opacity = .36 + .24 * Math.sin(G.time * (soon < .9 ? 26 : 9)); G.flames = G.flames.filter((f) => (f.t -= dt) > 0); for (const u of G.ups.values()) { u.g.b.rotation.y += dt * 2; u.g.b.position.y = .6 + Math.sin(G.time * 3) * .1; }
  if (G.fall.size) { for (const [k, y] of G.fall) { const n = y - dt * 24; if (n <= 0) { G.fall.delete(k); G.shake = Math.max(G.shake, .25); } else G.fall.set(k, n); } G.dirty = true; } if (G.dirty) { G.dirty = false; V.drawGrid(G.grid, G.fall); }
  V.boom.intensity *= Math.exp(-dt * 7); V.stepParts(dt); stepCam(dt); G.shake = Math.max(0, G.shake - dt * 2); if (toastT > 0 && (toastT -= dt) <= 0) $('toast').style.opacity = 0;
}
const draw = () => { V.render(); if (view === 'play') drawMap(); };
let frames = 0, fps = 0; setInterval(() => { const on = !G.solo && !net.closed; $('fps').textContent = fps ? 'FPS ' + fps : ''; $('ping').textContent = on && net.rtt ? 'Ping ' + Math.round(net.rtt) + ' ms' : ''; $('way').textContent = on && net.way ? 'Backup link' : ''; }, 500);
{ let t0 = performance.now(); setInterval(() => { const t = performance.now(); fps = Math.round(frames * 1000 / (t - t0)); frames = 0; t0 = t; }, 1000); }
for (const [id, k] of [['sFollow', 'follow'], ['sMouse', 'mouse']]) { $(id).value = L[k]; $(id).oninput = (e) => { L[k] = +e.target.value; store('ep.' + k, L[k]); }; }
$('opt').onclick = (e) => { $('opts').hidden = !$('opts').hidden; e.currentTarget.blur(); }; for (const id of ['sFollow', 'sMouse']) $(id).onchange = (e) => e.target.blur();
/** A courtyard to look at behind the menu. */
function showcase() { const s = new Sim({ mode: 'coop', wins: 1, lives: 3, foes: true, players: [0, 1, 2, 3].map((k) => ({ slot: k, name: '' })) }), e = s.full(); clock.best = null; G.grid = [...e.grid].map(Number); G.dirty = true; G.phase = 'idle'; for (const p of e.pl) G.pl.set(p.s, { n: '', g: V.makeHero(p.s, ''), alive: true, buf: [], x: p.x, z: p.z, f: Math.PI, speed: 5 }); e.foes.forEach(([id, kind, x, z]) => { const g = V.makeFoe(kind); g.position.set(x, 0, z); G.foes.set(id, { g, kind, buf: [], x, z }); }); }
const game = window.emberpot = { G, P, L, K, net, step, draw, dropPot, paused: false, get view() { return view; } };
let last = performance.now(), slow = 0, seen = 0;
function loop(t) { requestAnimationFrame(loop); const raw = t - last, dt = Math.min(.05, raw / 1000); last = t; if (game.paused) return; frames++; step(dt); draw(); if (raw < 250 && ++seen > 60) { slow += raw; if (seen >= 180) { if (slow / 120 > 24) V.lighter(); seen = 0; slow = 0; } } }
showcase(); $('name').value = store('ep.name') ?? ''; loadRooms();
{ const c = location.hash.slice(1).toUpperCase(); if (/^[A-Z]{5}$/.test(c)) { $('code').value = c; if (sess('ep.room') === c) connect(c, false); else { $('msg').textContent = `You are invited to room ${c}. Enter your name and press Join.`; (store('ep.name') ? $('joinF').querySelector('button') : $('name')).focus(); } } }
requestAnimationFrame(loop);
