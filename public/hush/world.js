/** Everything that is drawn in Hushmarket: the town, the crowd, marks and puffs. No rules in here. */
import * as T from '../three.js';
import { W, H, C, wx, wz, HOUSES, FOUNTAIN, TREES, STALLS, BENCHES, OUTFITS } from './sim.js';
export { T };
export const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, rnd = (a, b) => a + Math.random() * (b - a);
export const ren = new T.WebGLRenderer({ canvas: document.getElementById('view'), antialias: true, powerPreference: 'high-performance' });
let ratio = Math.min(devicePixelRatio || 1, 2), wide = 0; ren.setPixelRatio(ratio); ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap;
export const scene = new T.Scene(), cam = new T.PerspectiveCamera(60, 1, .1, 200); scene.background = new T.Color('#bfe0e6'); scene.fog = new T.Fog('#d6e8e4', 30, 95);
const lights = (s) => { s.add(new T.HemisphereLight('#f4fbff', '#8f8a86', 1.9)); const l = new T.DirectionalLight('#fff0cf', 2.9); l.position.set(-16, 26, 12); s.add(l); return l; };
const sun = lights(scene); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 28, bottom: -28, near: 1, far: 75 }); sun.shadow.bias = -.0007; sun.shadow.normalBias = .04;
export function lighter() { if (ratio > 1) ratio = 1; else if (ratio > .8) ratio = .8; else if (sun.castShadow) sun.castShadow = false; else if (ratio > .6) ratio = .6; else return; ren.setPixelRatio(ratio); size(); }
export function size() { const w = innerWidth, h = innerHeight; ren.setSize(w, h, false); cam.aspect = w / h; cam.fov = (w < h ? 74 : 60) + wide; cam.updateProjectionMatrix(); }
export function widen(to, dt) { const w = wide + (to - wide) * Math.min(1, dt * 4); if (Math.abs(w - wide) < .005) return; cam.fov += w - wide; wide = w; cam.updateProjectionMatrix(); }
addEventListener('resize', size);

const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .8, ...o }), white = () => mat('#ffffff');
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
const d3 = new T.Object3D(), tc = new T.Color();
/** Many copies of one shape: list of {x,y,z,sx,sy,sz,r,c}. */
const many = (g, m, list, sh = true) => { const o = new T.InstancedMesh(g, m, list.length); list.forEach((e, k) => { d3.position.set(e.x, e.y || 0, e.z); d3.scale.set(e.sx ?? 1, e.sy ?? 1, e.sz ?? 1); d3.rotation.set(0, e.r || 0, 0); d3.updateMatrix(); o.setMatrixAt(k, d3.matrix); if (e.c) o.setColorAt(k, tc.set(e.c)); }); o.castShadow = sh; o.receiveShadow = true; scene.add(o); return o; };
const box = new T.BoxGeometry(1, 1, 1).translate(0, .5, 0), ball = (r, s = 12) => new T.SphereGeometry(r, s, Math.round(s * .7)), cyl = (a, b, h, s = 14, y = 0) => new T.CylinderGeometry(a, b, h, s).translate(0, y, 0);
const prism = (() => { const s = new T.Shape(); s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(0, 1); s.closePath(); return new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5); })();

/* ---- town ---- */
{
  const pave = cv(256, 256, (g) => { g.fillStyle = '#b9b2a6'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) { g.fillStyle = ['#d8d1c3', '#cfc7b8', '#ded8cb', '#c9c2b5'][Math.random() * 4 | 0]; g.beginPath(); g.roundRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28, 6); g.fill(); } }); pave.wrapS = pave.wrapT = T.RepeatWrapping; pave.repeat.set(W / 2, H / 2);
  const ground = new T.Mesh(new T.PlaneGeometry(W * C, H * C).rotateX(-Math.PI / 2), mat('#fff', { map: pave })); ground.receiveShadow = true; scene.add(ground); const out = new T.Mesh(new T.CircleGeometry(140, 40).rotateX(-Math.PI / 2), mat('#8fae83')); out.position.y = -.1; scene.add(out);
  const wall = [], roof = [], win = [], frame = [], door = [], chim = [], PL = ['#f7f0e2', '#f3dfc6', '#e8ece6', '#f6e3d8', '#efe6cf'], RF = ['#2d5f8a', '#a8412f', '#38747a', '#8c4a35', '#355a86'];
  const house = (cx, cz, w, d, h, sides, along) => { // w along x, d along z
    const c = PL[Math.random() * 5 | 0], r = RF[Math.random() * 5 | 0]; wall.push({ x: cx, z: cz, sx: w, sy: h, sz: d, c }); const rh = Math.min(w, d) * .5 + .4; roof.push(along ? { x: cx, y: h, z: cz, sx: d + .7, sy: rh, sz: w + .5, r: Math.PI / 2, c: r } : { x: cx, y: h, z: cz, sx: w + .7, sy: rh, sz: d + .5, c: r }); chim.push({ x: cx + w * .22, y: h + rh * .3, z: cz + d * .1, sx: .5, sy: rh * .9, sz: .5, c: '#b98b74' });
    for (const s of sides) { const hz = s === 'N' || s === 'S', len = hz ? w : d, n = Math.max(1, Math.round(len / 2)), sg = s === 'S' || s === 'E' ? 1 : -1, dr = Math.random() * n | 0; for (let k = 0; k < n; k++) for (let f = 0; f < (h > 5.4 ? 2 : 1) + 1; f++) { const o = (k + .5) / n * len - len / 2, y = f * 2.3 + .9; if (y + 1.2 > h) continue; const p = (off) => hz ? { x: cx + o, z: cz + sg * (d / 2 + off) } : { x: cx + sg * (w / 2 + off), z: cz + o }; if (!f && k === dr) { door.push({ ...p(.02), y: 0, sx: hz ? 1 : .12, sy: 1.9, sz: hz ? .12 : 1, c: r }); continue; } frame.push({ ...p(0), y: y - .08, sx: hz ? .95 : .12, sy: 1.26, sz: hz ? .12 : .95, c: r }); win.push({ ...p(.03), y, sx: hz ? .75 : .1, sy: 1.1, sz: hz ? .1 : .75, c: Math.random() < .25 ? '#ffd98a' : '#5b7f92' }); } }
  };
  for (const [i, j, w, d] of HOUSES) { const x = wx(i) - 1, z = wz(j) - 1; house(x + w - 0, z + d, w * 2 - .1, d * 2 - .1, rnd(4.8, 5.8), ['N', 'S', 'E', 'W'], w >= d); }
  const run = (len, f) => { let p = 0; while (p < len) { let w = Math.min(len - p, 4 + (Math.random() * 3 | 0) * 1); if (len - p - w < 3) w = len - p; f(p + w / 2, w); p += w; } }, X = W * C / 2, Z = H * C / 2, D = 6;
  run(W * C, (p, w) => { house(-X + p, -Z + 2 - D / 2, w - .06, D, rnd(4.6, 7.6), ['S'], false); }); run(W * C, (p, w) => { house(-X + p, Z - 2 + D / 2, w - .06, D, rnd(4.6, 7.6), ['N'], false); }); run(H * C - 4, (p, w) => { house(-X + 2 - D / 2, -Z + 2 + p, D, w - .06, rnd(4.6, 7.6), ['E'], true); }); run(H * C - 4, (p, w) => { house(X - 2 + D / 2, -Z + 2 + p, D, w - .06, rnd(4.6, 7.6), ['W'], true); });
  many(box, white(), wall); many(prism, white(), roof); many(box, white(), chim); many(box, white(), door, false); many(box, white(), frame, false); many(box, mat('#fff', { roughness: .3 }), win, false);
  const post = [], counter = [], good = [], awn = [[], [], []], ST = [['#d8412f', '#fff4e0'], ['#2b78a8', '#fff4e0'], ['#e3a227', '#fff4e0']]; let q = 0;
  for (const [i, j, w, h, s] of STALLS) {
    const cx = wx(i) + w - 1, cz = wz(j) + h - 1, [dx, dz] = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[s], hz = dz !== 0, L = 4; counter.push({ x: cx + dx * .35, z: cz + dz * .35, sx: hz ? L - .3 : 1.1, sy: 1, sz: hz ? 1.1 : L - .3, c: '#9a6a42' });
    for (const a of [-1, 1]) for (const b of [-.8, .85]) post.push({ x: cx + (hz ? a * 1.85 : dx * b), z: cz + (hz ? dz * b : a * 1.85), sx: .12, sy: b > 0 ? 2.24 : 2.58, sz: .12, c: '#6f4a2e' }); awn[q % 3].push({ x: cx, y: 2.5, z: cz, r: Math.atan2(dx, dz) });
    const G = [['#e2512f', .15], ['#f0b02e', .17], ['#6aa84a', .16], ['#8b4a9c', .13], ['#f3e6c4', .19], ['#d97b34', .16]]; for (let k = 0; k < 16; k++) { const [c, r] = G[(q + (k / 4 | 0)) % 6], o = -1.65 + (k + .5) / 16 * 3.3, u = dx || dz ? .35 + rnd(-.28, .3) : 0; good.push({ x: cx + (hz ? o : dx * u), y: 1 + r * .8, z: cz + (hz ? dz * u : o), sx: r, sy: r, sz: r, c }); } q++;
  }
  many(box, white(), counter); many(box, white(), post); many(ball(1, 10), white(), good, false);
  const ag = new T.BoxGeometry(4.3, .07, 2.5); ag.rotateX(.2); awn.forEach((l, k) => { if (!l.length) return; const t = cv(128, 16, (g) => { for (let n = 0; n < 8; n++) { g.fillStyle = ST[k][n % 2]; g.fillRect(n * 16, 0, 16, 16); } }); many(ag, mat('#fff', { map: t, side: T.DoubleSide }), l); });
  many(cyl(.16, .24, 2.4, 8, 1.2), mat('#7a5437'), TREES.map(([i, j]) => ({ x: wx(i), z: wz(j) }))); many(cyl(1, 1.05, .35, 12, .17), mat('#c5bcae'), TREES.map(([i, j]) => ({ x: wx(i), z: wz(j) }))); const lv = []; for (const [i, j] of TREES) for (let k = 0; k < 6; k++) { const s = rnd(.8, 1.25); lv.push({ x: wx(i) + rnd(-.9, .9), y: 2.9 + rnd(0, 1.5), z: wz(j) + rnd(-.9, .9), sx: s, sy: s * .9, sz: s, c: ['#5f9e55', '#74b062', '#4f8d4d'][k % 3] }); } many(new T.IcosahedronGeometry(1, 1), white(), lv);
  const bs = [], bl = []; for (const [i, j, s] of BENCHES) { const [dx, dz] = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[s], hz = dz !== 0, x = wx(i), z = wz(j); bs.push({ x: x + dx * .2, y: .48, z: z + dz * .2, sx: hz ? 1.8 : .6, sy: .1, sz: hz ? .6 : 1.8 }, { x: x - dx * .15, y: .75, z: z - dz * .15, sx: hz ? 1.8 : .1, sy: .45, sz: hz ? .1 : 1.8 }); for (const a of [-.7, .7]) bl.push({ x: x + (hz ? a : dx * .15), z: z + (hz ? dz * .15 : a), sx: hz ? .12 : .5, sy: .5, sz: hz ? .5 : .12 }); } many(box, mat('#a8703f'), bs); many(box, mat('#4b4f55'), bl);
  const fx = wx(FOUNTAIN[0]) + 1, fz = wz(FOUNTAIN[1]) + 1, st = mat('#cdc6ba'), add = (g, m, y) => { const o = new T.Mesh(g, m); o.position.set(fx, y, fz); o.castShadow = o.receiveShadow = true; scene.add(o); return o; }; add(cyl(2, 2.1, .7, 28, .35), st, 0); add(cyl(1.75, 1.75, .04, 28), mat('#6fc3d6', { roughness: .1 }), .72); add(cyl(.28, .4, 1.9, 12, .95), st, 0); add(cyl(.95, .3, .35, 20), st, 1.95); add(cyl(.85, .85, .03, 20), mat('#8fd6e4', { roughness: .1 }), 2.13); add(ball(.28), st, 2.35);
  const flags = [], FC = ['#d8412f', '#f0b02e', '#2b78a8', '#fff4e0', '#5f9e55']; for (const [x0, z0, x1, z1] of [[-13, -9, 0, -1], [0, -1, 13, -9], [-13, 9, 0, 1], [0, 1, 13, 9]]) for (let k = 1; k < 16; k++) { const u = k / 16; flags.push({ x: x0 + (x1 - x0) * u, y: 5 - Math.sin(u * Math.PI) * 1.1 - .3, z: z0 + (z1 - z0) * u, sx: .42, sy: -.5, sz: .04, r: -Math.atan2(z1 - z0, x1 - x0), c: FC[k % 5] }); } many(prism, mat('#fff', { side: T.DoubleSide }), flags, false);
}

/* ---- people: every body part is one shape drawn many times, so a crowd costs little ---- */
const SKIN = ['#f0c8a0', '#d9a273', '#b97d50', '#8b5a38', '#e8b88c'], HATS = [
  [[cyl(.08, .62, .28, 18, .02), 1]], [[cyl(.3, .32, .16, 16, .02), 1], [cyl(.25, .25, .04, 12).translate(0, -.05, -.2), 1]], [[ball(.36, 14).scale(1, 1.05, 1.02).translate(0, -.2, .07), 1]], [[cyl(.2, .27, .36, 16, .12), 1]],
  [[cyl(.6, .6, .05, 20, -.03), 1], [cyl(.26, .3, .26, 16, .1), 1]], [[ball(.35, 14).scale(1, .62, 1).translate(0, .02, 0), 1]],
];
const N = 72, M4 = () => new T.Matrix4(), mB = M4(), mL = M4(), mO = M4(), pos = new T.Vector3(), quat = new T.Quaternion(), eul = new T.Euler(), scl = new T.Vector3(), one = new T.Vector3(1, 1, 1), zero = M4().makeScale(0, 0, 0);
export class Crowd {
  constructor(to, n = N, sh = true) {
    this.n = n; const mk = (g) => { const o = new T.InstancedMesh(g, white(), n); o.castShadow = sh; o.receiveShadow = true; o.frustumCulled = false; to.add(o); for (let k = 0; k < n; k++) { o.setMatrixAt(k, zero); o.setColorAt(k, tc.set('#fff')); } return o; };
    this.coat = mk(cyl(.24, .46, .95, 16, .62)); this.trim = mk(cyl(.463, .48, .12, 16, .2)); this.scarf = mk(cyl(.26, .3, .14, 14, 1.06)); this.head = mk(ball(.27, 16)); this.eye = [mk(ball(.04, 6)), mk(ball(.04, 6))]; this.foot = [mk(box.clone().scale(.2, .2, .36)), mk(box.clone().scale(.2, .2, .36))]; const arm = cyl(.08, .12, .5, 10, -.21); this.arm = [mk(arm), mk(arm)]; this.hats = HATS.map((h) => h.map(([g]) => mk(g))); this.all = [this.coat, this.trim, this.scarf, this.head, ...this.eye, ...this.foot, ...this.arm, ...this.hats.flat()]; this.shown = 0;
  }
  /** @param list {id,o,x,z,f,v,a,w,hide,reach} where w is the walk phase and mv how much it is moving */
  draw(list, time) {
    let k = 0; const set = (o, c) => { o.setMatrixAt(k, mO); if (c) o.setColorAt(k, tc.set(c)); };
    for (const p of list) {
      if (p.hide || k >= this.n) continue; const O = OUTFITS[p.o], mv = p.mv ?? 0, s = Math.sin(p.w), c = Math.cos(p.w), sit = p.a === 2, h = ((p.id * 2654435761) >>> 0) / 4294967296, size = .96 + h * .1, run = p.v === 2 ? 1 : 0;
      quat.setFromEuler(eul.set(0, p.f, 0)); mB.compose(pos.set(p.x, sit ? .02 : 0, p.z), quat, scl.setScalar(size));
      const part = (x, y, z, rx, rz, sx = one) => { mL.compose(pos.set(x, y, z), quat.setFromEuler(eul.set(rx, 0, rz)), sx); return mL; }, bob = Math.abs(s) * .06 * mv + Math.sin(time * 1.8 + p.id) * .008, lean = sit ? .05 : p.a === 1 ? -.1 - Math.sin(time * .7 + p.id) * .05 : -(.05 + run * .2) * mv;
      for (let q = 0; q < 2; q++) { const g = q ? -1 : 1; mO.multiplyMatrices(mB, part(g * .17, Math.max(0, (q ? c : -c)) * .16 * mv + (sit ? .3 : 0), sit ? -.5 : g * s * (.24 + run * .12) * mv, 0, 0)); set(this.foot[q], '#3d2a20'); }
      const base = M4().multiplyMatrices(mB, part(0, bob, 0, lean, s * .04 * mv)); const on = (o, x, y, z, rx, rz, col, sc) => { mO.multiplyMatrices(base, part(x, y, z, rx, rz, sc)); set(o, col); };
      on(this.coat, 0, 0, 0, 0, 0, O.coat); on(this.trim, 0, 0, 0, 0, 0, O.trim); on(this.scarf, 0, 0, 0, 0, 0, O.trim); const skin = SKIN[h * 5 | 0]; on(this.head, 0, 1.34, 0, 0, 0, skin); on(this.eye[0], -.1, 1.36, -.25, 0, 0, '#1d1a18'); on(this.eye[1], .1, 1.36, -.25, 0, 0, '#1d1a18');
      const up = p.reach > 0 ? 1.7 : 0, sw = s * (.55 + run * .5) * mv, br = p.a === 1 ? .55 + Math.sin(time * 1.3 + p.id * 2) * .3 : sit ? .5 : 0; on(this.arm[0], -.33, .98, 0, -sw + br, -.28, O.coat); on(this.arm[1], .33, .98, 0, Math.max(sw + br, up), .28, O.coat);
      this.hats.forEach((g, t) => g.forEach((o) => { if (t === O.hat) on(o, 0, 1.56, 0, 0, 0, O.hc); else o.setMatrixAt(k, zero); })); k++;
    }
    const was = this.shown; this.shown = k; for (; k < was; k++) for (const o of this.all) o.setMatrixAt(k, zero); for (const o of this.all) { o.count = Math.max(1, this.shown); o.instanceMatrix.needsUpdate = true; o.instanceColor.needsUpdate = true; if (!this.shown) o.setMatrixAt(0, zero); }
  }
}
export const crowd = new Crowd(scene);
/** Small pictures of the outfits for the cards on screen. */
export const FACES = (() => {
  const s = new T.Scene(), c = new T.PerspectiveCamera(30, .8, .1, 20), one1 = new Crowd(s, 1, false); s.background = new T.Color('#f7ecd4'); lights(s); c.position.set(1.1, 1.75, -4); c.lookAt(0, .92, 0); ren.setPixelRatio(1); ren.setSize(160, 200, false);
  const out = OUTFITS.map((_, o) => { one1.draw([{ id: 3, o, x: 0, z: 0, f: 0, v: 0, a: 0, w: 0 }], 0); ren.render(s, c); return ren.domElement.toDataURL('image/png'); }); ren.setPixelRatio(ratio); return out;
})(); size();

/* ---- puffs, marks, ring ---- */
const PN = 400, parts = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshBasicMaterial(), PN), pd = []; parts.frustumCulled = false; scene.add(parts); for (let k = 0; k < PN; k++) { pd.push({ t: 0 }); parts.setMatrixAt(k, zero); parts.setColorAt(k, tc.set('#fff')); } let pi = 0;
export function puff(x, y, z, col, n = 18, v = 2.5) { for (let k = 0; k < n; k++) { const p = pd[pi = (pi + 1) % PN]; Object.assign(p, { x: x + rnd(-.3, .3), y: y + rnd(-.3, .5), z: z + rnd(-.3, .3), vx: rnd(-v, v), vy: rnd(.3, v), vz: rnd(-v, v), s: rnd(.14, .36), t: rnd(.5, 1.1), c: col[k % col.length] }); p.d = p.t; } }
export function stepParts(dt) { pd.forEach((p, k) => { if (p.t <= 0) return; p.t -= dt; p.vx *= .94; p.vz *= .94; p.vy *= .95; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const q = 1 - p.t / p.d; mO.makeScale(...Array(3).fill(p.t <= 0 ? 0 : p.s * (.6 + q) * (q > .5 ? (1 - q) * 2 : 1))).setPosition(p.x, p.y, p.z); parts.setMatrixAt(k, mO); parts.setColorAt(k, tc.set(p.c)); }); parts.instanceMatrix.needsUpdate = true; parts.instanceColor.needsUpdate = true; }
const sign = (ch, bg) => cv(96, 96, (g) => { g.fillStyle = bg; g.beginPath(); g.arc(48, 48, 42, 0, 7); g.fill(); g.lineWidth = 6; g.strokeStyle = '#fff8e8'; g.stroke(); g.fillStyle = '#fff8e8'; g.font = '60px Lilita,Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 48, 52); });
const SG = { mark: sign('!', '#c8372d'), eyes: sign('?', '#6b3f8f') }, signs = Array.from({ length: 24 }, () => { const s = new T.Sprite(new T.SpriteMaterial({ depthTest: false, fog: false, sizeAttenuation: false })); s.visible = false; s.scale.setScalar(.055); s.renderOrder = 5; scene.add(s); return s; });
export function drawSigns(list, time) { signs.forEach((s, k) => { const m = list[k]; s.visible = !!m; if (!m) return; if (s.material.map !== SG[m.kind]) { s.material.map = SG[m.kind]; s.material.needsUpdate = true; } s.position.set(m.x, 2.35 + Math.sin(time * 5) * .07, m.z); }); }
export const ring = new T.Mesh(new T.RingGeometry(.5, .64, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#c8372d', transparent: true, opacity: .9, depthWrite: false })); ring.position.y = .04; ring.visible = false; scene.add(ring);
export const render = () => ren.render(scene, cam);
