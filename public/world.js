/** Everything that is drawn: courtyard, characters, pots, fire. No rules in here. */
import * as T from './three.js';
import { W, H, C, wx, wz, key } from './sim.js';
export { T };
export const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
export const COL = ['#d93a2b', '#2b63d0', '#8b3cc0', '#2a3436'], HAT = ['#f0c55f', '#9cc9f5', '#dcb0f5', '#eef0ea'];
export const ren = new T.WebGLRenderer({ canvas: document.getElementById('view'), antialias: true, powerPreference: 'high-performance' });
let wide = 0, ratio = Math.min(devicePixelRatio || 1, 2); ren.setPixelRatio(ratio); ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap;
export const scene = new T.Scene(), cam = new T.PerspectiveCamera(62, 1, .1, 220); scene.fog = new T.Fog('#f9c9a0', 34, 95);
scene.add(new T.HemisphereLight('#fff1dc', '#3f8f8a', 1.7));
const sun = new T.DirectionalLight('#ffe2b0', 3); sun.position.set(-14, 24, 10); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 60 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; scene.add(sun);
export const boom = new T.PointLight('#ff8a3a', 0, 16, 1.4); boom.position.y = 1.6; scene.add(boom);
/** Slow computer: fewer pixels first, then no shadows. */
export function lighter() { if (ratio > 1) ratio = 1; else if (ratio > .8) ratio = .8; else if (sun.castShadow) { sun.castShadow = false; } else if (ratio > .6) ratio = .6; else return; ren.setPixelRatio(ratio); size(); }
export function size() { const w = innerWidth, h = innerHeight; ren.setSize(w, h, false); cam.aspect = w / h; cam.fov = (w < h ? 74 : 60) + wide; cam.updateProjectionMatrix(); }
/** The view opens up a little at a run. */
export function widen(to, dt) { const w = wide + (to - wide) * Math.min(1, dt * 4); if (Math.abs(w - wide) < .005) return; cam.fov += w - wide; wide = w; cam.updateProjectionMatrix(); }
addEventListener('resize', size); size();

const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .75, ...o });
const M = { teal: mat('#16888a', { roughness: .28 }), tealD: mat('#0f5c60', { roughness: .4 }), wall: mat('#e58a5e'), cap: mat('#fbe3c0'), skin: mat('#c98a5e'), boot: mat('#4a2c22'), scarf: mat('#fff6e6'), basket: mat('#a4672f'), clay: mat('#b9532f'), coal: mat('#ff9a2e', { emissive: '#ff5a10', emissiveIntensity: 1.6 }), cactus: mat('#4f9a3c'), cactusD: mat('#397a2f'), flower: mat('#ff6f8b'), plum: mat('#6b2f5b'), plumD: mat('#47203f'), bone: mat('#fff0d2'), eye: mat('#fff', { roughness: .2 }), pupil: mat('#1b1b1b', { roughness: .2 }), leaf: mat('#2f7a63'), leaf2: mat('#4a9a6c'), hill: mat('#d9784f'), hill2: mat('#c05c48') };
const COAT = COL.map((c) => mat(c)), HATM = HAT.map((c) => mat(c)), DISC = { pot: mat('#e2452b'), reach: mat('#ffb020'), shoe: mat('#13777a') };
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
const cache = new Map(), geo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const rbox = (w, h, d, b = .1) => geo(`r${w},${h},${d},${b}`, () => { const s = new T.Shape(), x = w / 2 - b, y = d / 2 - b; s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); const g = new T.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 3 }); g.translate(0, 0, b); g.rotateX(-Math.PI / 2); return g; });
const ball = (r, s = 14) => geo(`b${r},${s}`, () => new T.SphereGeometry(r, s, Math.round(s * .7))), cyl = (a, b, h, s = 14, y = 0) => geo(`c${a},${b},${h},${s},${y}`, () => new T.CylinderGeometry(a, b, h, s).translate(0, y, 0));
const mesh = (g, m, p, x = 0, y = 0, z = 0, sh = true) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = sh; o.receiveShadow = true; p?.add(o); return o; };
const d3 = new T.Object3D(), tc = new T.Color(), c0 = new T.Color();
const put = (o, k, x, y, z, s = 1, sy = s, r = 0) => { d3.position.set(x, y, z); d3.scale.set(s, sy, s); d3.rotation.set(0, r, 0); d3.updateMatrix(); o.setMatrixAt(k, d3.matrix); };
const inst = (g, m, n, sh = true) => { const o = new T.InstancedMesh(g, m, n); o.castShadow = sh; o.receiveShadow = true; o.frustumCulled = false; scene.add(o); return o; };
const strew = (g, m, list, sh) => { const o = inst(g, m, list.length, sh); list.forEach((e, k) => { put(o, k, e.x, e.y || 0, e.z, e.s || 1, e.sy || e.s || 1, e.r || 0); if (e.c) o.setColorAt(k, tc.set(e.c)); }); return o; };

/* ---- surroundings and floor: never change ---- */
mesh(new T.SphereGeometry(150, 24, 16), new T.MeshBasicMaterial({ side: T.BackSide, fog: false, map: cv(8, 256, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); [[0, '#3fa3a8'], [.3, '#9fd0bd'], [.44, '#ffe0ae'], [.52, '#f9b287'], [1, '#e58a5e']].forEach((s) => q.addColorStop(...s)); g.fillStyle = q; g.fillRect(0, 0, w, h); }) }), scene, 0, 0, 0, false).receiveShadow = false;
mesh(new T.CircleGeometry(120, 48).rotateX(-Math.PI / 2), mat('#e8a570'), scene, 0, -.35, 0, false);
{
  const hs = [], a1 = [], a2 = [], tiles = [], wall = [], col = ['#f6ead2', '#efdfc2', '#f9f0dd', '#ead7b8'];
  for (let k = 0; k < 34; k++) { const a = k / 34 * 6.283, r = rnd(78, 56); hs.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: -1, s: rnd(14, 8), sy: rnd(17, 6), r: rnd(6) }); }
  for (let k = 0; k < 70; k++) { const a = rnd(6.283), r = rnd(42, 24); (k % 2 ? a1 : a2).push({ x: Math.cos(a) * r * 1.05, z: Math.sin(a) * r, y: -.35, s: rnd(1.3, .8), sy: rnd(1.6, .9) }); }
  strew(new T.ConeGeometry(1, 1, 6).translate(0, .5, 0), M.hill, hs.filter((_, k) => k % 2), false); strew(new T.ConeGeometry(1, 1, 5).translate(0, .5, 0), M.hill2, hs.filter((_, k) => !(k % 2)), false); strew(new T.ConeGeometry(1, 5, 8).translate(0, 2.7, 0), M.leaf, a1, false); strew(new T.SphereGeometry(1.4, 10, 8).translate(0, 1.1, 0), M.leaf2, a2, false);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = wx(i), z = wz(j); if (!i || !j || i === W - 1 || j === H - 1) wall.push({ x, z }); else tiles.push({ x, z, y: -.2, c: (i + j) % 2 ? col[(i * 7 + j) % 2] : col[2 + (i + j * 5) % 2] }); }
  mesh(new T.BoxGeometry(W * C, .3, H * C), mat('#c79a72'), scene, 0, -.23, 0, false); strew(rbox(1.94, .2, 1.94, .03), mat('#fff'), tiles, false); strew(rbox(2, .4, 2, .05), M.wall, wall); strew(rbox(2.02, .16, 2.02, .06), M.cap, wall.map((p) => ({ ...p, y: .36 })));
}
/* ---- crates and pillars: redrawn from the grid when it changes ---- */
const crateTex = cv(128, 128, (g) => { g.fillStyle = '#c98a3c'; g.fillRect(0, 0, 128, 128); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const o = (x + y) % 2; g.fillStyle = o ? '#e0a552' : '#b87830'; g.fillRect(x * 16 + 1, y * 16 + (o ? 3 : 1), 14, o ? 10 : 14); } g.strokeStyle = '#7c4a1c'; g.lineWidth = 10; g.strokeRect(5, 5, 118, 118); });
const crates = inst(new T.BoxGeometry(1.7, 1.35, 1.7).translate(0, .675, 0), mat('#fff', { map: crateTex }), W * H), stone = [[rbox(1.8, 1.25, 1.8, .16), M.teal, 0], [rbox(1.96, .25, 1.96, .08), M.cap, 0], [rbox(1.5, .22, 1.5, .08), M.tealD, 1.22], [ball(.42), M.cap, 1.6]].map(([g, m, y]) => ({ o: inst(g, m, W * H), y }));
export function drawGrid(grid, fall) {
  let n = 0, m = 0;
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const k = key(i, j), v = grid[k]; if (v === 2) put(crates, n++, wx(i), 0, wz(j), 1, 1, ((i * 31 + j * 17) % 4) * Math.PI / 2 + ((i * 13 + j * 7) % 9 - 4) * .02); if (v === 1) { const y = fall?.get(k) ?? 0; for (const s of stone) put(s.o, m, wx(i), s.y + y, wz(j)); m++; } }
  crates.count = n; crates.instanceMatrix.needsUpdate = true; for (const s of stone) { s.o.count = m; s.o.instanceMatrix.needsUpdate = true; }
}
/* ---- characters ---- */
export function makeHero(slot, name) {
  const g = new T.Group(), p = {}, coat = COAT[slot];
  p.fl = mesh(rbox(.26, .26, .42, .08), M.boot, g, -.2); p.fr = mesh(rbox(.26, .26, .42, .08), M.boot, g, .2); const b = p.body = new T.Group(); g.add(b);
  mesh(cyl(.27, .52, .85), coat, b, 0, .66, 0); mesh(cyl(.3, .33, .16), M.scarf, b, 0, 1.08, 0); p.al = mesh(cyl(.09, .14, .5, 10, -.2), coat, b, -.38, .98, 0); p.ar = mesh(cyl(.09, .14, .5, 10, -.2), coat, b, .38, .98, 0);
  mesh(ball(.3), M.skin, b, 0, 1.32, 0); for (const s of [-1, 1]) mesh(ball(.045, 8), M.pupil, b, s * .12, 1.33, -.28);
  mesh(cyl(.1, .74, .3, 20), HATM[slot], b, 0, 1.58, 0); mesh(cyl(.24, .5, .17, 20), coat, b, 0, 1.63, 0); mesh(cyl(.02, .2, .16, 14), HATM[slot], b, 0, 1.75, 0);
  mesh(cyl(.3, .24, .5, 12), M.basket, b, 0, .84, .42); mesh(ball(.2, 10), M.clay, b, -.06, 1.12, .42); mesh(ball(.1, 8), M.coal, b, -.06, 1.28, .42); p.sc = mesh(rbox(.16, .06, .75, .02).clone().translate(0, 0, .37), M.scarf, b, .24, 1.08, .2);
  if (name) { const t = cv(256, 64, (c) => { c.font = '34px Lilita,Impact,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 9; c.lineJoin = 'round'; c.strokeStyle = COL[slot]; c.fillStyle = '#fff6e6'; c.strokeText(name, 128, 34, 240); c.fillText(name, 128, 34, 240); }), s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false, fog: false, sizeAttenuation: false })); s.scale.set(.24, .06, 1); s.position.y = 2.6; s.renderOrder = 5; g.add(s); }
  g.scale.setScalar(1.05); g.p = p; g.anim = rnd(6); g.duck = 0; scene.add(g); return g;
}
export function poseHero(g, dt, time, mv, speed) {
  g.anim += dt * (4 + mv * speed * 1.7); g.duck = Math.max(0, g.duck - dt); const p = g.p, s = Math.sin(g.anim), c = Math.cos(g.anim);
  p.fl.position.z = s * .34 * mv; p.fr.position.z = -s * .34 * mv; p.fl.position.y = Math.max(0, -c) * .2 * mv; p.fr.position.y = Math.max(0, c) * .2 * mv;
  p.body.position.y = Math.abs(s) * .08 * mv + Math.sin(time * 2.5) * .015 - g.duck * .9; p.body.rotation.x = -.14 * mv - g.duck * 1.2; p.body.rotation.z = s * .05 * mv; p.al.rotation.set(-s * .9 * mv, 0, -.35); p.ar.rotation.set(s * .9 * mv, 0, .35); p.sc.rotation.set(.9 - mv * .75 + Math.sin(time * 9) * .12 * mv, Math.sin(time * 7) * .2 * mv, 0);
}
export function makeFoe(kind) {
  const g = new T.Group(), b = new T.Group(); g.add(b);
  if (kind) { mesh(ball(.62, 16), M.plum, b, 0, .62, 0).scale.set(1, .72, 1.15); mesh(cyl(.64, .68, .14, 16), M.plumD, b, 0, .42, 0); for (const s of [-1, 1]) mesh(cyl(0, .12, .6, 8), M.bone, b, s * .36, 1.02, -.5).rotation.set(-.7, 0, -s * .5); }
  else { mesh(ball(.56, 12), M.cactus, b, 0, .76, 0).scale.y = 1.15; for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283, r = mesh(ball(.09, 6), M.cactusD, b, Math.cos(a) * .5, .76, Math.sin(a) * .5, false); r.scale.y = 6; } mesh(cyl(.24, 0, .26, 6), M.flower, b, .12, 1.5, 0); }
  const y = kind ? .8 : .92, z = kind ? -.62 : -.53; for (const s of [-1, 1]) { mesh(ball(.15, 10), M.eye, b, s * .2, y, z); mesh(ball(.075, 8), M.pupil, b, s * .18, y - .01, z - .11); mesh(rbox(.28, .07, .08, .02), kind ? M.plumD : M.cactusD, b, s * .2, y + .13, z - .08).rotation.z = s * .35; }
  g.f = [-1, 1].map((s) => mesh(rbox(.26, .18, .36, .06), kind ? M.plumD : M.cactusD, g, s * .26)); g.b = b; g.a = rnd(6); scene.add(g); return g;
}
export function poseFoe(g, dt, mv) { g.a += dt * 8; g.b.position.y = Math.abs(Math.sin(g.a)) * .12 * mv; g.b.rotation.z = Math.sin(g.a) * .09 * mv; g.f.forEach((m, k) => { m.position.z = Math.sin(g.a + k * 3.14) * .2 * mv; }); }
const potG = new T.LatheGeometry([[0, 0], [.3, 0], [.52, .24], [.55, .45], [.42, .68], [.32, .76], [.4, .88], [.36, .9], [.28, .78]].map((a) => new T.Vector2(...a)), 18);
export function makePot(slot) { const g = new T.Group(); mesh(potG, M.clay, g); mesh(ball(.3, 10), M.coal, g, 0, .8, 0).scale.y = .5; if (slot >= 0) mesh(cyl(.57, .57, .12, 18), COAT[slot], g, 0, .42, 0); scene.add(g); return g; }
export function makeUp(t) {
  const g = new T.Group(), b = new T.Group(); mesh(cyl(.62, .62, .1, 20), DISC[t], g, 0, .08, 0); b.position.y = .55; g.add(b);
  if (t === 'pot') { mesh(potG, M.clay, b, 0, -.25, 0).scale.setScalar(.75); mesh(ball(.2, 8), M.coal, b, 0, .36, 0); } else if (t === 'reach') for (const r of [0, Math.PI / 2]) mesh(rbox(1, .2, .24, .06), M.coal, b).rotation.y = r; else { mesh(rbox(.34, .5, .34, .08), M.tealD, b, 0, 0, .12); mesh(rbox(.34, .24, .66, .08), M.tealD, b, 0, 0, -.04); }
  g.b = b; scene.add(g); return g;
}
export const drop = (g) => { scene.remove(g); g.traverse((o) => { if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); } }); };
/* ---- fire, smoke, splinters ---- */
const PN = 900, parts = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshBasicMaterial({ fog: false }), PN), pd = []; parts.frustumCulled = false; scene.add(parts); for (let k = 0; k < PN; k++) { pd.push({ t: 0 }); put(parts, k, 0, 0, 0, 0); parts.setColorAt(k, tc.set('#fff')); }
let pi = 0; export function puff(x, y, z, o) { const p = pd[pi = (pi + 1) % PN]; Object.assign(p, { x, y, z, vx: 0, vy: 0, vz: 0, g: 0, s0: .2, s1: .6, t: .5, c0: '#ffd83a', c1: '#ff2f00' }, o); p.d = p.t; }
export function stepParts(dt) {
  pd.forEach((p, k) => { if (p.t <= 0) return; p.t -= dt; const q = Math.min(1, Math.max(0, 1 - p.t / p.d)); p.vy -= p.g * dt; p.x += p.vx * dt; p.y = Math.max(.05, p.y + p.vy * dt); p.z += p.vz * dt; put(parts, k, p.x, p.y, p.z, p.t <= 0 ? 0 : (p.s0 + (p.s1 - p.s0) * Math.sqrt(q)) * (q > .6 ? (1 - q) / .4 : 1)); parts.setColorAt(k, c0.set(p.c0).lerp(tc.set(p.c1), q)); });
  parts.instanceMatrix.needsUpdate = true; parts.instanceColor.needsUpdate = true;
}
export function fire(i, j) { const x = wx(i), z = wz(j); for (let n = 0; n < 8; n++) puff(x + rnd(.7, -.7), rnd(.9, .1), z + rnd(.7, -.7), { vy: rnd(3, .8), vx: rnd(1, -1), vz: rnd(1, -1), s0: rnd(.5, .3), s1: rnd(.75, .45), t: rnd(.6, .35) }); for (let n = 0; n < 2; n++) puff(x + rnd(.6, -.6), 1, z + rnd(.6, -.6), { vy: rnd(1.8, .8), s0: .15, s1: rnd(.55, .35), t: rnd(1.1, .7), c0: '#7a5a50', c1: '#cdb6a2' }); }
export function spray(x, y, z, a, b, n = 12) { for (let k = 0; k < n; k++) puff(x, y, z, { vx: rnd(4.5, -4.5), vy: rnd(7, 2.5), vz: rnd(4.5, -4.5), g: 14, s0: .2, s1: .1, t: rnd(1, .5), c0: a, c1: b }); }
/* ---- floor lanes that will burn ---- */
const LN = 160; export const laneMat = new T.MeshBasicMaterial({ color: '#ff4a1c', transparent: true, opacity: .5, depthWrite: false }); const lanes = new T.InstancedMesh(new T.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2), laneMat, LN); lanes.frustumCulled = false; lanes.count = 0; scene.add(lanes);
export function drawLanes(cells) { let k = 0; for (const [i, j] of cells) { if (k >= LN) break; put(lanes, k++, wx(i), .03, wz(j)); } lanes.count = k; lanes.instanceMatrix.needsUpdate = true; }
export const render = () => ren.render(scene, cam);
