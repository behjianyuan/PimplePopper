// Facial hair and nose hair: growing it, and every way of getting rid of it.
import * as THREE from 'three';
import { strandGeo, strandMaterial, rng } from './hair.js';
import { BlackField } from './blackheads.js';
import { Q } from './quality.js';
import { sfx, buzz } from './audio.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { lerp, clamp, smoothstep } = THREE.MathUtils;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

export const KITS = {
  beard: {
    tweezers: { name: 'Tweezers', hint: 'Press on the hair, then pull away', irritate: .3 },
    razor: { name: 'Razor blade', hint: 'Drag over the hair. Go too fast and you will nick the skin.', irritate: .25 },
    shaver: { name: 'Electric razor', hint: 'Drag over the hair. The second pass gets it smooth.', irritate: .05 },
    thread: { name: 'Threading', hint: 'Drag back and forth over the hair', irritate: .4 },
    wax: { name: 'Brazilian wax', hint: 'Drag to spread warm wax over the hair', irritate: .9 },
  },
  black: { // tools only: no bare or gloved fingers anywhere in this one
    extractor: { name: 'Extractor loop', hint: 'Press and hold the loop over a blackhead', irritate: .3 },
    vacuum: { name: 'Pore vacuum', hint: 'Hold it on the skin and glide slowly', irritate: .35 },
    scrubber: { name: 'Skin scrubber', hint: 'Scrape the blade back and forth', irritate: .2 },
    tweezers: { name: 'Tweezers', hint: 'Press on a blackhead, then pull away', irritate: .25 },
    wax: { name: 'Pore strip', hint: 'Tap the nose to stick a strip on', irritate: .4 },
  },
  nose: {
    fingers: { name: 'Fingers', hint: 'Press on a hair, then pull away. Some slip through.', irritate: .5 },
    tweezers: { name: 'Tweezers', hint: 'Press on a hair, then pull away', irritate: .35 },
    trimmer: { name: 'Nose trimmer', hint: 'Press and hold on a nostril', irritate: .05 },
    scissors: { name: 'Scissors', hint: 'Tap the hairs to snip them', irritate: .02 },
    wax: { name: 'Brazilian wax', hint: 'Tap a nostril to put the wax stick in', irritate: .9 },
  },
};

// Where a beard grows, on the reference head. Returns [density, length].
function beardAt(x, y, z) {
  const m = Math.abs(x);
  if (m < 2.75 && y < -2.3 && y > -4.55 && z > 8.6 && ((m / 2.75) ** 2 + ((y + 3.45) / 1.12) ** 2) < 1) return [0, 0]; // lips
  let d = 0, l = 0; const put = (a, b) => { if (a > d) { d = a; l = b; } };
  if (z > 9 && y > -2.75 && y < -1.35 && m < 2.9) put(smoothstep(2.9 - m, 0, .5) * smoothstep(y, -2.8, -2.5) * (1 - smoothstep(y, -1.75, -1.4)) * 1.7, .95); // moustache
  const line = -1.9 - Math.max(0, 5.2 - m) * .42; // cheek line dips towards the mouth
  if (z > 2.6 && y < line + .3 && y > -8.4 && m > 1.6) put(smoothstep(line + .3 - y, 0, .7) * smoothstep(y, -8.6, -7.6) * smoothstep(z, 2.6, 3.8), .8);
  if (m <= 2.9 && y < -4.6 && y > -8.4 && z > 6) put(smoothstep(-4.55 - y, 0, .3) * smoothstep(y, -8.6, -7.8) * 1.5, 1.3); // chin
  if (m <= 2.9 && m > 2.4 && y <= -2.6 && y >= -4.8 && z > 8) put(.9, .8);
  if (m > 5.9 && z > 1.7 && z < 4.6 && y > -2.4 && y < 2.6) put(smoothstep(2.7 - y, 0, .8) * .9, .5); // sideburns
  if (m < .95 && y > 5.05 && y < 6.05 && z > 9.5) put(.55 * (1 - m / 1.1), .42); // the join between the brows
  return [d, l];
}

class HairField {
  constructor(head, kind, amt, look) {
    this.head = head; this.kind = kind; const rand = rng(look.seed + 401), M = this.M = kind === 'nose' ? 9 : 5, S = [], roots = [], C = head.canon, T = head.parts.skin.tri, col = new THREE.Color(look.hair).multiplyScalar(kind === 'nose' ? .28 : .7);
    if (kind === 'beard') {
      const list = []; let sum = 0; for (let t = 0; t < T.length; t += 3) { const p = [0, 1, 2].map(k => V().fromArray(C, T[t + k] * 3)), g = p[0].clone().add(p[1]).add(p[2]).divideScalar(3), n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])), a = n.length(), [d, l] = beardAt(g.x, g.y, g.z); if (d <= 0 || a < 1e-9 || n.z / a < -.35 || n.y / a < -.72 || (g.y < 3 && n.y / a > .55) || (n.x * g.x + n.z * (g.z - 2)) / a < .05 * Math.hypot(g.x, g.z - 2)) continue; /* skip the inside of the mouth and under the jaw */ sum += a * d; list.push([sum, t, n.divideScalar(a)]); }
      const N = Math.round((900 + 2300 * amt) * Q.hair), L = .28 + 1.5 * amt;
      for (let i = 0; i < N * 2.6 && S.length < N; i++) { const q = rand() * sum; let lo = 0, hi = list.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; list[m][0] < q ? lo = m + 1 : hi = m; } const [, t, n] = list[lo]; let u = rand(), v = rand(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const a = { tri: t, v: [T[t], T[t + 1], T[t + 2]], w: [1 - u - v, u, v] }, c = head.at(a, C), [d, l] = beardAt(c.x, c.y, c.z); if (rand() * 1.7 > d) continue;
        const brow = c.y > 4, len = brow ? .45 + .25 * rand() : L * l * (.65 + .5 * rand()), out = V(c.x * .06 + (rand() - .5) * .35, -.75 + (rand() - .5) * .25, .1 + (rand() - .5) * .3), wave = rand() * 6, p = []; if (brow) out.set((rand() - .5) * 1.4, .7, 0);
        for (let j = 0; j < M; j++) { const s = j / (M - 1), k = s * len; p.push(n.clone().multiplyScalar(k * (.62 - .4 * s) * (c.z > 9 ? .72 : 1) + .02 * Math.sin(s * 3)).addScaledVector(out, k * (.45 + .6 * s)).add(V(Math.sin(wave + s * 4) * .05 * len, 0, 0))); }
        roots.push(a); S.push({ p, r: rand(), n, w: .8 + .5 * rand() }); }
    } else {
      const N = Math.round(14 + 66 * amt), L = .16 + 1.25 * amt;
      for (const s of [1, -1]) { let made = 0, tries = 0; while (made < N && tries++ < N * 8) { const a = rand() * 6.283, h = head.hit(V(s * .72, -.95 + .5 * rand(), 11.05), V(Math.cos(a), .15 * rand(), Math.sin(a)), { arr: C }); if (!h || h.t > .95) continue; // rooted on the nostril walls
        const root = head.at(h, C), len = L * (.45 + .8 * rand()), q = rand() * 6.283, w = Math.sqrt(rand()), ex = V(s * .72 + Math.cos(q) * w * .27, -1.02, 11.05 + Math.sin(q) * w * .3), tip = ex.clone().add(V(Math.cos(q) * w * .55 + (rand() - .5) * .5, -.85, .25 + Math.sin(q) * w * .45 + (rand() - .5) * .5).multiplyScalar(len)), mid = ex.clone().lerp(tip, .5).add(V(rand() - .5, 0, rand() - .5).multiplyScalar(.1 + .32 * len)), cv = new THREE.CatmullRomCurve3([root, root.clone().lerp(ex, .5).add(V((rand() - .5) * .16, .06, (rand() - .5) * .16)), ex, mid, tip]); roots.push(h); S.push({ p: Array.from({ length: M }, (_, j) => cv.getPoint(j / (M - 1)).sub(root)), r: rand(), n: V(s * .2, -.3, 1).normalize(), w: .8 + .5 * rand(), side: s }); made++; } }
    }
    const n = this.n = S.length; this.S = S; this.roots = roots; this.alive = new Uint8Array(n).fill(1); this.len = new Float32Array(n).fill(1); this.cool = new Float32Array(n); this.off = new Float32Array(n * M * 3); this.pull = new Float32Array(n * 3); this.fly = new Float32Array(n * 3); this.rest = new Float32Array(n * 3); this.left = n;
    S.forEach((s, i) => { s.p.forEach((p, j) => p.toArray(this.off, (i * M + j) * 3)); head.at(roots[i], head.rest).toArray(this.rest, i * 3); });
    const g = this.geo = strandGeo(S, V()); for (const k of ['position', 'aT']) g.attributes[k].setUsage(THREE.DynamicDrawUsage); this.mesh = new THREE.Mesh(g, strandMaterial(col, kind === 'nose' ? .03 : (.032 + .02 * amt) * Math.min(1.5, Q.hair ** -.5), { shine: kind === 'nose' ? .3 : .55, root: kind === 'nose' ? .25 : .5 })); this.mesh.frustumCulled = false; this.dirty = true; this.update();
  }
  update(force) {
    if (!this.dirty && !force) return; this.dirty = false; const { M, n, off, len, pull, fly, head } = this, P = this.geo.attributes.position.array, T = this.geo.attributes.aT.array, cur = head.cur; let k = 0; const pt = new Float32Array(M * 3);
    for (let i = 0; i < n; i++) { const a = this.roots[i], [v0, v1, v2] = a.v, [w0, w1, w2] = a.w, l = len[i], i3 = i * 3; const rx = cur[v0 * 3] * w0 + cur[v1 * 3] * w1 + cur[v2 * 3] * w2 + fly[i3], ry = cur[v0 * 3 + 1] * w0 + cur[v1 * 3 + 1] * w1 + cur[v2 * 3 + 1] * w2 + fly[i3 + 1], rz = cur[v0 * 3 + 2] * w0 + cur[v1 * 3 + 2] * w1 + cur[v2 * 3 + 2] * w2 + fly[i3 + 2];
      for (let j = 0; j < M; j++) { const f = j / (M - 1), e = f * Math.sqrt(f), o = (i * M + j) * 3, q = j * 3; pt[q] = rx + off[o] * l + pull[i3] * e; pt[q + 1] = ry + off[o + 1] * l + pull[i3 + 1] * e; pt[q + 2] = rz + off[o + 2] * l + pull[i3 + 2] * e; }
      for (let j = 0; j < M; j++) { const a0 = Math.max(0, j - 1) * 3, b0 = Math.min(M - 1, j + 1) * 3, q = j * 3; for (let e = 0; e < 2; e++, k += 3) { P[k] = pt[q]; P[k + 1] = pt[q + 1]; P[k + 2] = pt[q + 2]; T[k] = pt[b0] - pt[a0]; T[k + 1] = pt[b0 + 1] - pt[a0 + 1]; T[k + 2] = pt[b0 + 2] - pt[a0 + 2]; } } }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.aT.needsUpdate = true;
  }
  kill(i, len = 0) { if (this.alive[i]) { this.alive[i] = 0; this.left--; } this.len[i] = len; this.dirty = true; }
  near(rest, r) { const o = [], R = this.rest, q = r * r; for (let i = 0; i < this.n; i++) if (this.alive[i]) { const x = R[i * 3] - rest.x, y = R[i * 3 + 1] - rest.y, z = R[i * 3 + 2] - rest.z; if (x * x + y * y + z * z < q) o.push(i); } return o; }
  point(i, j, out = V()) { this.head.at(this.roots[i], this.head.cur, out); const o = (i * this.M + j) * 3, l = this.len[i]; out.x += this.off[o] * l; out.y += this.off[o + 1] * l; out.z += this.off[o + 2] * l; return out; }
}

const STRIP_U = 30, STRIP_V = 9;
export class HairGame {
  // ctx: { head, body, skin, tools, fx, camera, size(), feel, squeeze(rest, axis, k), hint(text, ms), count(), finish(), nick(anchor), towel }
  constructor(ctx) { Object.assign(this, ctx); this.field = null; this.fly = []; this.bloom = []; this.spots = []; this.reset();
    const hairs = document.createElement('canvas'); hairs.width = 256; hairs.height = 128; const g = hairs.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 128); this.stripCanvas = hairs; this.stripTex = new THREE.CanvasTexture(hairs);
    this.uB = { value: 0 }; const mat = this.stripMat = new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: .95, side: THREE.DoubleSide, bumpMap: this.towel, bumpScale: 1.2 }); mat.onBeforeCompile = s => { s.uniforms.tH = { value: this.stripTex }; s.uniforms.uB = this.uB; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aUV;varying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=aUV;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vS;uniform sampler2D tH;uniform float uB;').replace('#include <map_fragment>', 'float glue=smoothstep(.0,.05,vS.x-.14)*smoothstep(0.,.06,vS.y)*smoothstep(0.,.06,1.-vS.y);if(!gl_FrontFacing){vec3 h=texture2D(tH,vS).rgb;diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.62,.27,.05),vec3(.80,.80,.76),uB)*h,glue);}else diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.68,.42),glue*.35*(1.-uB));').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gl_FrontFacing?.95:mix(.95,.18,glue);'); };
    const geo = new THREE.BufferGeometry(), nv = STRIP_U * STRIP_V; geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage)); const uv = [], a = [], ix = []; for (let i = 0; i < STRIP_U; i++) for (let j = 0; j < STRIP_V; j++) { uv.push(i / 9, j / 9); a.push(i / (STRIP_U - 1), j / (STRIP_V - 1)); if (i < STRIP_U - 1 && j < STRIP_V - 1) { const k = i * STRIP_V + j; ix.push(k, k + 1, k + STRIP_V, k + 1, k + STRIP_V + 1, k + STRIP_V); } } geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('aUV', new THREE.Float32BufferAttribute(a, 2)); geo.setIndex(ix); this.strip = new THREE.Mesh(geo, mat); this.strip.castShadow = this.strip.receiveShadow = true; this.strip.frustumCulled = false; this.strip.visible = false; this.body.add(this.strip);
  }
  reset() { this.act = null; this.wax = null; this.fly.length = 0; this.bloom.length = 0; this.spots = []; this.stats = { rips: 0, fails: 0, irr: 0, by: {} }; this.was = null; this.lift = 1; this.press = 0; this.over = false; this.tool = 'fingers'; if (this.strip) this.strip.visible = false; buzz(false); }
  grow(kind, amt, look) { this.clear(); this.reset(); this.kind = kind; this.amt = amt; this.field = kind === 'black' ? new BlackField(this.head, amt, look) : new HairField(this.head, kind, amt, look); this.uB.value = kind === 'black' ? 1 : 0; this.field.sq = this.skin.u; this.body.add(this.field.mesh); }
  clear() { if (this.field) { this.body.remove(this.field.mesh); if (this.field.dispose) this.field.dispose(); else { this.field.geo.dispose(); this.field.mesh.material.dispose(); } this.field = null; } }
  select(k) { if (this.act?.type === 'grip') this.letGo(); this.act = null; buzz(false); this.tool = k; }
  pct() { return this.field ? Math.ceil(100 * this.field.left / this.field.n) : 0; }

  // ---- screen helpers
  scr(p) { const [W, H] = this.size(), q = this.body.localToWorld(p.clone()).project(this.camera); return [(q.x * .5 + .5) * W, (.5 - q.y * .5) * H]; }
  wpp(p) { const [, H] = this.size(); return 2 * Math.tan(this.camera.fov * Math.PI / 360) * this.camera.position.distanceTo(this.body.localToWorld(p.clone())) / H; }
  axes() { const q = this.body.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(this.camera.quaternion); return { r: V(1, 0, 0).applyQuaternion(q), u: V(0, 1, 0).applyQuaternion(q), f: V(0, 0, 1).applyQuaternion(q) }; }
  drag3(a, x, y) { const { r, u } = this.axes(), k = this.wpp(a.at); return r.multiplyScalar((x - a.x) * k).addScaledVector(u, (a.y - y) * k); }
  nostril(s) { const c = V(s * .72, -.86, 11.05), Z = this._nz ??= {}; const h = Z[s] ??= this.head.hit(V(s * .72, -1.95, 11.05), V(0, 1, 0), { arr: this.head.canon }); return this.head.at(h).add(c.sub(this.head.at(h, this.head.canon))); }

  // ---- skin reactions
  px(a) { const S = this.head.parts.skin, u = [0, 1, 2].map(k => { const i = S.idx[a.tri + k] * 2; return [S.uv[i] * 2, S.uv[i + 1]]; }), p = a.v.map(i => V().fromArray(this.head.rest, i * 3)); const ua = Math.abs((u[1][0] - u[0][0]) * (u[2][1] - u[0][1]) - (u[1][1] - u[0][1]) * (u[2][0] - u[0][0])), pa = p[1].sub(p[0]).cross(p[2].sub(p[0])).length(); return Math.sqrt(ua / Math.max(pa, 1e-6)) * 1024; }
  flush(a, r, k, slow = false) { const uv = this.head.uvAt(a); if (uv[0] >= .5) return; const px = clamp(this.px(a) * r, 3, 150); if (slow) this.bloom.push({ uv, px, k, t: 0 }); else this.skin.paint(uv[0], uv[1], px, `0,255,0`, k); }
  spot(a) { const rest = this.head.at(a, this.head.rest); if (this.spots.length > 14 || this.spots.some(s => s.rest.distanceTo(rest) < 1.7)) return; const p = a.v.map(i => V().fromArray(this.head.rest, i * 3)); this.spots.push({ a, rest, nRest: p[1].sub(p[0]).cross(p[2].sub(p[0])).normalize(), r: .4, care: 0 }); }

  // ---- input
  down(x, y, type) {
    if (this.over) return false; const touch = type === 'touch'; this.touch = touch;
    if (this.tool === 'wax' && this.wax?.ready) { const g = this.wax.grab(); if (!this.onWax(x, y, touch ? 60 : 40)) return false; if (this.wax.busy > 0) return true; this.act = { type: 'grip', x, y, at: g, cx: x, cy: y, log: [[performance.now(), x, y]], peak: 0 }; sfx.stick(); this.feel.brace(1); return true; }
    if (this.wax) return true;
    if (this.kind === 'nose') return this.downNose(x, y);
    const h = this.cast(x, y); if (!h) return false; const rest = this.head.at(h, this.head.rest); if (!this.field.near(rest, this.kind === 'black' ? .75 : 1.1).length) return false; // bare skin: let the drag turn the head
    if (this.kind === 'black') {
      if (this.tool === 'wax') { this.layNose(h); return true; }
      if (this.tool !== 'tweezers') { this.act = { type: 'work', h, x, y, moved: 0 }; if (this.tool === 'scrubber') buzz(true, 2.4); if (this.tool === 'vacuum') buzz(true, .8); return true; }
      const ids = this.field.near(rest, .42).slice(0, 2); this.act = { type: 'pull', ids, x, y, h, at: ids.length ? this.field.point(ids[0], 1) : this.head.at(h), rest }; if (ids.length) sfx.tap(); return true; }
    if (this.tool === 'fingers' || this.tool === 'tweezers') { const fi = this.tool === 'fingers', cap = Math.max(fi ? 70 : 45, this.field.n * (fi ? .08 : .05)), ids = this.field.near(rest, fi ? 1.1 : .78).slice(0, cap); this.act = { type: 'pull', ids, x, y, h, at: this.head.at(h), rest }; if (ids.length) sfx.tap(); return true; }
    if (this.tool === 'wax') { this.act = { type: 'spread', dabs: [], path: 0 }; this.spread(h, rest); return true; }
    this.act = { type: 'sweep', h, x, y, t: performance.now() }; if (this.tool === 'shaver') buzz(true, 1); this.sweep(h, rest, 0); return true;
  }
  downNose(x, y) {
    let side = 0, bd = 1e9, c; for (const s of [1, -1]) { const n = this.nostril(s), q = this.scr(n), d = Math.hypot(q[0] - x, q[1] - y); if (d < bd) { bd = d; side = s; c = n; } } if (bd > Math.max(70, 1.7 / this.wpp(c))) return false; const F = this.field;
    if (this.tool === 'wax') { if (!this.idsOf(side).length) { this.hint('That nostril is already clear'); return true; } this.startStick(side); return true; }
    const order = this.idsOf(side).map(i => { const q = this.scr(F.point(i, F.M - 2)); return [Math.hypot(q[0] - x, q[1] - y), i]; }).sort((a, b) => a[0] - b[0]).map(q => q[1]);
    if (this.tool === 'trimmer') { this.act = { type: 'trim', side, t: 0 }; buzz(true, 1.5); return true; }
    if (this.tool === 'scissors') { this.act = { type: 'snip', side, at: c, x, y, t: 0 }; sfx.snip(); order.slice(0, 7).forEach(i => { this.clip(F.point(i, F.M - 2)); F.kill(i, .42); }); this.spotNose(side); this.changed(); return true; }
    this.act = { type: 'pull', ids: order.slice(0, this.tool === 'fingers' ? 9 : 5), x, y, at: order.length ? F.point(order[0], F.M - 2) : c, side }; return true;
  }
  idsOf(side) { const o = []; for (let i = 0; i < this.field.n; i++) if (this.field.alive[i] && this.field.S[i].side === side) o.push(i); return o; }
  move(x, y) {
    const a = this.act; if (!a) return; const now = performance.now();
    if (a.type === 'pull') { const d = this.drag3(a, x, y), L = d.length(); a.d = L; const F = this.field; if (this.kind === 'black') for (const i of a.ids) F.ext[i] = Math.min(1, L * 1.1); for (const i of a.ids) { F.pull[i * 3] = d.x; F.pull[i * 3 + 1] = d.y; F.pull[i * 3 + 2] = d.z; } F.dirty = true; a.dir = d; if (a.ids.length) { this.feel.brace(Math.min(1, L * .7)); if (L > (this.kind === 'black' ? .8 : this.tool === 'fingers' ? 1.35 : 1)) this.pluck(a, d); } return; }
    if (a.type === 'grip') { a.cx = x; a.cy = y; a.log.push([now, x, y]); while (a.log.length > 2 && now - a.log[0][0] > 80) a.log.shift(); const [t0, x0, y0] = a.log[0], dt = Math.max(12, now - t0), sp = Math.hypot(x - x0, y - y0) / dt * 1000, dist = Math.hypot(x - a.x, y - a.y); a.speed = sp; a.peak = Math.max(a.peak, sp); if ((this.kind === 'black' ? dist > 60 : sp >= this.need() && dist > 40)) this.rip(this.drag3(a, x, y)); else if (dist > Math.min(...this.size()) * .42) this.fail(); return; }
    const h = this.cast(x, y); if (!h) return; const rest = this.head.at(h, this.head.rest);
    if (a.type === 'work') { const p = this.head.at(a.h, this.head.rest); a.moved += p.distanceTo(rest); if (this.tool === 'scrubber') { const k = Math.ceil(p.distanceTo(rest) / .25); for (let i = 1; i <= k && k < 30; i++) this.work(p.clone().lerp(rest, i / k), .3); } a.h = h; return; }
    if (a.type === 'spread') { const p = a.last; if (!p || p.distanceTo(rest) > .22) this.spread(h, rest); }
    else if (a.type === 'sweep') { const sp = Math.hypot(x - a.x, y - a.y) / Math.max(8, now - a.t) * 1000, from = this.cast(a.x, a.y), n = Math.min(8, Math.ceil(Math.hypot(x - a.x, y - a.y) / 16)); for (let i = 1; i <= n; i++) { const q = i === n || !from ? h : this.cast(lerp(a.x, x, i / n), lerp(a.y, y, i / n)); if (q) this.sweep(q, this.head.at(q, this.head.rest), sp); } a.x = x; a.y = y; a.t = now; a.h = h; }
  }
  up() { const a = this.act; this.act = null; buzz(false); if (!a) return; if (a.type === 'pull') { for (const i of a.ids) this.field.pull.fill(0, i * 3, i * 3 + 3); this.field.dirty = true; } if (a.type === 'grip') { this.act = a; Math.hypot(a.cx - a.x, a.cy - a.y) > 14 && this.kind !== 'black' ? this.fail() : this.letGo(); } if (a.type === 'spread') this.lay(a); }

  // ---- blackheads
  work(rest, amount) { // push every plug under the tool a little further out
    const F = this.field, k = this.tool, R = { extractor: .4, vacuum: .52, scrubber: .62 }[k]; let c = 0; F.held ??= new Set(); for (const i of F.near(rest, R)) { F.held.add(i); F.ext[i] += amount * (.6 + .8 * F.S[i].k); F.dirty = true; if (F.ext[i] >= 1) { this.pop1(i); c++; } }
    if (c) this.changed(); return c; }
  pop1(i, dir) { const F = this.field, a = F.roots[i], n = this.head.normalAt(a, V()), k = this.tool, v = dir ? dir.clone().multiplyScalar(9) : n.multiplyScalar(k === 'vacuum' ? 16 : 3.5).add(V(Math.random() - .5, k === 'scrubber' ? -2 : 0, 0)); F.ext[i] = 1; F.release(i, v); this.flush(a, .16, .4); if (Math.random() < .3) this.spot(a); this.irritate(1); const now = performance.now(); if (now - (this.ts || 0) > 45) { this.ts = now; sfx.pluck(.12); } this.feel.wince(.22, F.rest[i * 3]); }
  layNose(h) { // a strip across the whole nose, or a short one on the cheek
    const H = this.head, c = H.at(h, H.canon), wide = Math.abs(c.x) < 2.1, cx = wide ? 0 : c.x, w = wide ? 2.5 : 1, y = clamp(c.y, -.35, 2.6), dabs = []; for (let i = 0; i <= 10; i++) { const q = H.hit(V(cx + (i / 5 - 1) * w, y, 30), V(0, 0, -1), { arr: H.canon }); if (q) dabs.push({ h: q, rest: H.at(q, H.rest) }); } this.lay({ dabs }); }

  // ---- everyday tools
  clip(p) { if (Math.random() < .5) this.fx.burst(p, V(0, -.3, 1), 1, 3, .028, [this.field.mesh.material.uniforms.col.value]); }
  changed() { this.count(); const F = this.field, by = this.stats.by; by[this.tool] = (by[this.tool] || 0) + (this.was ?? F.n) - F.left; this.was = F.left; if (!this.over && F.left / F.n <= (this.kind === 'black' ? 0 : .03) && !this.wax) { this.over = true; for (let i = 0; i < F.n; i++) if (F.alive[i]) F.kill(i); buzz(false); this.act = null; this.count(); setTimeout(() => { if (this.field === F) this.finish(); }, 1500); } }
  spotNose(s) { const h = this.head.hit(V(s * 1.15, -.35, 30), V(0, 0, -1), { arr: this.head.canon }); if (h) this.spot(h); }
  pluck(a, d) { const F = this.field, finger = this.tool === 'fingers', got = a.ids.filter(() => !finger || Math.random() > .4); a.ids.forEach(i => F.pull.fill(0, i * 3, i * 3 + 3)); if (this.kind === 'black') { this.act = null; const v = d.clone().normalize(); got.forEach(i => this.pop1(i, v)); this.changed(); return; } for (const i of got) { this.flush(F.roots[i], this.kind === 'nose' ? .3 : .16, .5); F.alive[i] = 0; F.left--; } this.fly.push({ ids: got, v: d.clone().normalize().multiplyScalar(26), t: 0, keep: d.clone() }); F.dirty = true; this.irritate(got.length); if (got.length) { if (a.h) { this.spot(a.h); this.flush(a.h, .55, .2); } else { this.spotNose(a.side); this.noseFlush(a.side, .16, .8); } sfx.pluck(Math.min(1, got.length / 20)); this.feel.wince(this.kind === 'nose' ? .95 : .5 + got.length / 90, a.at.x); if (this.kind === 'nose') this.feel.tear(Math.sign(a.at.x) || 1); } else { sfx.squish(); this.hint('They slipped. Try again.'); } this.act = null; this.changed(); }
  irritate(n) { const F = this.field; if (F) this.stats.irr += n / F.n * KITS[this.kind][this.tool].irritate; }
  sweep(h, rest, speed) { const F = this.field, k = this.tool, now = performance.now(), R = { razor: .82, shaver: .85, thread: .6 }[k], ids = F.near(rest, R); let c = 0; const gone = [];
    for (const i of ids) { if (k === 'thread') { if (Math.random() < .55) continue; } if (k === 'shaver' && F.len[i] > .2) { F.len[i] = .16; F.cool[i] = now + 260; F.dirty = true; if (c++ < 3) this.clip(F.point(i, 2)); continue; } if (k === 'shaver' && now < F.cool[i]) continue; if (c++ < 3) this.clip(F.point(i, 2)); gone.push(i); F.kill(i); }
    this.irritate(gone.length); if (c) this.spot(h);
    if (k === 'razor') { if (c && now - (this.ts || 0) > 70) { this.ts = now; sfx.scrape(); } if (c) this.flush(h, .8, .018); if (c && speed > (this.touch ? 1500 : 2300) && now - (this.tn || 0) > 700) { this.tn = now; this.nick(h); this.feel.wince(.7, rest.x); this.stats.irr += .06; } }
    else if (k === 'thread' && c) { if (now - (this.ts || 0) > 60) { this.ts = now; sfx.pluck(.15); } for (const i of gone.slice(0, 12)) this.flush(F.roots[i], .15, .4); this.flush(h, .6, .05); this.feel.wince(.42, rest.x); }
    if (c) this.changed(); }

  // ---- waxing
  need() { return (this.touch ? 900 : 1300) + 550 * this.amt; } // pull speed, in pixels a second, that rips it clean
  spread(h, rest) { const a = this.act; if (a.last) { a.path += a.last.distanceTo(rest); if (a.path > 8) { this.act = null; this.lay(a); return; } } a.last = rest.clone(); a.dabs.push({ h, rest: rest.clone() }); const uv = this.head.uvAt(h); if (uv[0] < .5) this.skin.paint(uv[0], uv[1], clamp(this.px(h) * 1.3, 6, 200), '0,0,255', .55); sfx.cream(); }
  lay(a) { const F = this.field, ids = new Set(), bk = this.kind === 'black'; for (const d of a.dabs) for (const i of F.near(d.rest, bk ? .95 : 1.5)) if (!bk || Math.random() > .15) ids.add(i); if (!ids.size || !a.dabs.length) { this.skin.wipeWax(); this.hint(bk ? 'That area is already clear' : 'No hair there. Spread the wax over some hair.'); return; }
    const H = this.head, c = V(), n = V(); a.dabs.forEach(d => { c.add(H.at(d.h)); n.add(H.normalAt(d.h)); }); c.divideScalar(a.dabs.length); n.normalize(); let A = H.at(a.dabs[a.dabs.length - 1].h).sub(H.at(a.dabs[0].h)); if (A.length() < .8) A = this.axes().r; A.addScaledVector(n, -A.dot(n)).normalize(); let lo = 0, hi = 0, wd = 0; const B = n.clone().cross(A); a.dabs.forEach(d => { const q = H.at(d.h).sub(c), s = q.dot(A); lo = Math.min(lo, s); hi = Math.max(hi, s); wd = Math.max(wd, Math.abs(q.dot(B))); }); lo -= bk ? .5 : 1.35; hi += bk ? .5 : 1.35; wd = bk ? .95 : Math.min(2.9, wd + 1.45); if (c.clone().addScaledVector(A, hi).x * Math.sign(c.x || 1) < c.clone().addScaledVector(A, lo).x * Math.sign(c.x || 1)) { A.negate(); B.negate(); [lo, hi] = [-hi, -lo]; } // tab ends up on the outer side
    const tab = (hi - lo) * .16, len = hi - lo + tab, pts = [], o = V(), d = n.clone().negate(), box = c.clone(), near = this.nearTris(c, len); let prev = 0;
    for (let i = 0; i < STRIP_U; i++) { const s = i / (STRIP_U - 1), u = hi + tab - s * len; for (let j = 0; j < STRIP_V; j++) { const v = (j / (STRIP_V - 1) * 2 - 1) * wd; o.copy(c).addScaledVector(A, u).addScaledVector(B, v).addScaledVector(n, 5); const h = H.hit(o, d, { tris: near }), z = h ? clamp(5 - h.t, -3.2, 1.6) : prev; if (j === STRIP_V >> 1) prev = z; const e = o.clone().addScaledVector(n, z - 5); if (h) e.addScaledVector(H.normalAt(h), .17); pts.push(e); } }
    for (let it = 0; it < 3; it++) for (let i = 1; i < STRIP_U - 1; i++) for (let j = 0; j < STRIP_V; j++) { const p = pts[i * STRIP_V + j], q = pts[(i - 1) * STRIP_V + j].clone().add(pts[(i + 1) * STRIP_V + j]).multiplyScalar(.5), k = q.sub(p).dot(n); if (k > 0) p.addScaledVector(n, k * .7); }
    const g = this.stripCanvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 128); this.stripTex.needsUpdate = true;
    const list = [...ids].map(i => ({ i, s: clamp((hi + tab - F.point(i, 0).sub(c).dot(A)) / len, 0, 1) }));
    const w = this.wax = { type: 'strip', pts, n, A, B, len, f: .13, tf: .13, ids: list, dabs: a.dabs, ready: true, busy: .45, t: 0, bend: n.clone().multiplyScalar(.75).addScaledVector(A, .65).normalize(), out: V(), grab: () => this.stripPoint(0, STRIP_V >> 1), centre: () => pts[(STRIP_U >> 1) * STRIP_V + (STRIP_V >> 1)].clone() }; w.out.copy(w.bend); if (bk) { w.ready = false; w.dry = 2.2; } else list.forEach(q => { F.len[q.i] *= .35; }); F.dirty = true; this.strip.visible = true; this.strip.position.set(0, 0, 0); this.strip.scale.setScalar(1); this.drawStrip(); sfx.stick(); this.feel.nervous(); this.hint(bk ? 'Letting it dry onto the pores' : 'Grab the loose end and yank it. Fast.', bk ? 2200 : 5000); }
  nearTris(c, len) { const T = this.head.parts.skin.tri, P = this.head.cur, o = [], R = (len * .8 + 2) ** 2; for (let t = 0; t < T.length; t += 3) { const i = T[t] * 3; if ((P[i] - c.x) ** 2 + (P[i + 1] - c.y) ** 2 + (P[i + 2] - c.z) ** 2 < R) o.push(T[t], T[t + 1], T[t + 2]); } return o; }
  stripPoint(i, j) { const w = this.wax, s = i / (STRIP_U - 1); if (s >= w.f) return w.pts[i * STRIP_V + j].clone(); const k = w.f * (STRIP_U - 1), a = Math.floor(k), b = Math.min(STRIP_U - 1, a + 1), F = w.pts[a * STRIP_V + j].clone().lerp(w.pts[b * STRIP_V + j], k - a), L = (w.f - s) * w.len, r = .35, g = Math.min(1, L / (r * 2)); return F.addScaledVector(w.A, L * (1 - g) * .8).addScaledVector(w.n, Math.min(L, r) * .5 * g).addScaledVector(w.out, L * g); }
  drawStrip() { const P = this.strip.geometry.attributes.position; for (let i = 0; i < STRIP_U; i++) for (let j = 0; j < STRIP_V; j++) { const p = this.stripPoint(i, j); P.setXYZ(i * STRIP_V + j, p.x, p.y, p.z); } P.needsUpdate = true; this.strip.geometry.computeVertexNormals(); }
  // The real cursor stays visible whenever the tool on screen is not the thing following the mouse.
  cursor(x, y) { const a = this.act, w = this.wax; if (a?.type === 'grip') return 'grabbing'; if (a?.type === 'trim' || a?.type === 'snip') return 'default'; if (!w) return null; if (!w.ready) return w.rip === undefined ? 'progress' : 'default'; return this.onWax(x, y, 40) ? 'grab' : 'default'; }
  // Is this point on the stick or strip, give or take some pixels? All of it can be grabbed.
  onWax(x, y, pad) { const w = this.wax, near = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], k = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / Math.max(1, dx * dx + dy * dy), 0, 1); return Math.hypot(a[0] + dx * k - x, a[1] + dy * k - y) < pad; };
    if (w.type === 'stick') { const o = this.nostril(w.side).add(w.off); return near(this.scr(o), this.scr(o.clone().addScaledVector(w.dir0, 5.6))); }
    for (let i = 0; i < STRIP_U - 1; i += 3) for (const j of [0, STRIP_V >> 1, STRIP_V - 1]) if (near(this.scr(this.stripPoint(i, j)), this.scr(this.stripPoint(Math.min(STRIP_U - 1, i + 3), j)))) return true; return false; }
  // Hang the stick as steeply as it can go without cutting through this face's lips.
  stickDir(side) { const o = this.nostril(side).add(V(0, .12, 0)), tris = this.nearTris(o, 4), out = V(0, -.3, .95).normalize(), make = a => V(side * .06, -Math.sin(a), Math.cos(a)).normalize();
    for (let a = .85; a > .12; a -= .06) { const d = make(a); let clear = true; for (let t = .8; t < 5 && clear; t += .3) for (const x of [-.2, .2]) { const h = this.head.hit(o.clone().addScaledVector(d, t).add(V(x, -.14, -.1)), out, { tris, fromInside: true }); if (h && h.t < 3) { clear = false; break; } } if (clear) return make(a - .06); } return make(.1); }
  startStick(side) { const ids = this.idsOf(side), dir = this.stickDir(side); this.wax = { dir0: dir, type: 'stick', side, ids: ids.map(i => ({ i })), t: 0, set: 0, busy: 0, ready: false, off: V(), grab: () => this.nostril(side).addScaledVector(dir, 3).add(this.wax.off), centre: () => this.nostril(side).add(V(0, -.6, .3)) }; sfx.squish(); this.feel.nervous(); this.hint('Hold on. Letting the wax set.', 1500); }
  letGo() { const w = this.wax; this.act = null; if (w) { w.tf = .13; w.back = 1; } }
  fail() { const a = this.act, w = this.wax; if (!a || !w) return; const r = a.peak / this.need(); this.act = null; this.stats.fails++; this.stats.irr += .05; w.back = 1; w.tf = Math.min(.3, .13 + this.stats.fails * .03); w.busy = .7; const side = w.type === 'stick' ? w.side : Math.sign(w.centre().x) || 1; if (w.type === 'strip') { for (const d of w.dabs) if (Math.random() < .5) this.flush(d.h, 1, .10); } else this.noseFlush(side, .12, .9); sfx.tug(); this.feel.beg(side); this.hint(r > .7 ? 'So close. It is still stuck. Yank it faster.' : 'Too slow. It is still stuck. Yank it in one quick pull.', 3600); }
  noseFlush(s, k, r, slow) { for (const [x, y] of [[1.25, -.25], [.95, .55], [.35, .2], [1.55, -1.05], [.8, -1.75], [1.9, .1]]) { const h = this.head.hit(V(s * x, y, 30), V(0, 0, -1), { arr: this.head.canon }); if (h) this.flush(h, r, k, slow); } }
  rip(d) { const w = this.wax, F = this.field; this.act = null; this.stats.rips++; this.hint(''); const dir = d.normalize(); w.ready = false; w.rip = 0; w.dir = dir.clone(); this.irritate(w.ids.length); const side = w.type === 'stick' ? w.side : Math.sign(w.centre().x) || 1; sfx.rip(this.kind === 'black' ? 1.6 : w.type === 'stick' ? .6 : 1);
    if (this.kind === 'black') { w.out.copy(dir).addScaledVector(w.n, Math.max(.5, .7 - dir.dot(w.n))).normalize(); const g = this.stripCanvas.getContext('2d'), mid = w.pts[(STRIP_U >> 1) * STRIP_V + (STRIP_V >> 1)]; for (const { i, s } of w.ids) { const x = s * 256, y = clamp(F.point(i, 0).sub(mid).dot(w.B) / 1.9 + .5, .08, .92) * 128, L = 5 + F.S[i].L * 14, q = Math.random() * 6.3, R = 1.6 + F.S[i].r * 22; g.lineCap = 'round'; g.lineWidth = R * 1.3; g.strokeStyle = '#d9b978'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(q) * L, y + Math.sin(q) * L); g.stroke(); g.fillStyle = '#23140c'; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); this.flush(F.roots[i], .2, .35, true); } this.stripTex.needsUpdate = true; w.dabs.forEach((q, k) => { this.flush(q.h, .8, .07, true); if (k % 3 === 0) this.spot(q.h); }); this.feel.wince(.75, dir.x); if (navigator.vibrate) navigator.vibrate(30); return; }
    if (w.type === 'strip') { w.out.copy(dir).addScaledVector(w.n, Math.max(.35, .5 - dir.dot(w.n))).normalize(); const g = this.stripCanvas.getContext('2d'); g.strokeStyle = '#' + F.mesh.material.uniforms.col.value.clone().multiplyScalar(.6).getHexString(); g.lineWidth = 1.1; w.ids.forEach(({ i, s }) => { const v = F.point(i, 0).sub(w.pts[(STRIP_U >> 1) * STRIP_V + (STRIP_V >> 1)]).dot(w.B) / 4.2 + .5, x = s * 256, y = clamp(v, .06, .94) * 128, q = Math.random() * 6.3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(q) * 6, y + Math.sin(q) * 6, x + Math.cos(q + .6) * 13, y + Math.sin(q + .6) * 11); g.stroke(); }); this.stripTex.needsUpdate = true; for (const q of w.dabs) { this.flush(q.h, 1.55, .30, true); this.spot(q.h); } w.ids.forEach(({ i }, k) => { if (k % 3 === 0) this.flush(F.roots[i], .17, .5, true); }); }
    else { this.noseFlush(side, .5, 1.25, true); this.spotNose(side); const ids = w.ids.map(q => q.i); ids.forEach(i => { F.alive[i] = 0; F.left--; }); this.fly.push({ ids, v: dir.clone().multiplyScalar(34), t: 0, keep: V() }); }
    this.feel.pain(side, w.type === 'stick' ? 1 : clamp(.7 + w.ids.length / 900, .7, 1)); if (navigator.vibrate) navigator.vibrate([30, 20, 60]); }

  // ---- per frame
  update(dt, t, hover) {
    const F = this.field; if (!F) return; const w = this.wax, a = this.act;
    if (a?.type === 'work') { const p = this.head.at(a.h, this.head.rest), k = this.tool; if (k !== 'scrubber') this.work(p, dt * (k === 'extractor' ? 1.5 : 1.15)); a.tick = (a.tick || 0) - dt; if (a.tick < 0) { a.tick = .13; if (k === 'extractor') sfx.strain(.3); else if (k === 'vacuum') sfx.suck(); if (k === 'vacuum') this.flush(a.h, .45, .03); } this.feel.brace(.35); }
    F.step?.(dt);
    for (let k = this.fly.length - 1; k >= 0; k--) { const f = this.fly[k]; f.t += dt; f.keep.addScaledVector(f.v, dt); for (const i of f.ids) f.keep.toArray(F.fly, i * 3); if (f.t > .28) { for (const i of f.ids) { F.len[i] = 0; F.fly.fill(0, i * 3, i * 3 + 3); } this.fly.splice(k, 1); } F.dirty = true; }
    if (this.bloom.length) { for (let k = this.bloom.length - 1; k >= 0; k--) { const b = this.bloom[k]; b.t += dt; if (b.t > .22) { b.acc = (b.acc || 0) + dt / 1.1 * b.k * 1.6; if (b.acc > .03) { this.skin.paint(b.uv[0], b.uv[1], b.px, '0,255,0', Math.min(.3, b.acc)); b.acc = 0; } } if (b.t > 1.35) this.bloom.splice(k, 1); } }
    if (a?.type === 'trim') { a.t += dt; const ids = this.idsOf(a.side), n = Math.max(1, Math.ceil(ids.length * dt * 3)); for (let k = 0; k < n && ids.length; k++) { const i = ids.splice(Math.random() * ids.length | 0, 1)[0]; this.clip(F.point(i, F.M - 2)); F.kill(i, .42); } this.spotNose(a.side); this.feel.tickle(); this.changed(); }
    let tug = 0, tugAt = null, ax = null;
    if (a?.type === 'pull' && a.ids.length && a.rest) { tug = Math.min(1, (a.d || 0) * .8); tugAt = a.rest; ax = V(1, 0, 0); }
    if (a?.type === 'work' && this.tool !== 'scrubber') { tug = this.tool === 'extractor' ? -.8 : .5; tugAt = this.head.at(a.h, this.head.rest); ax = V(1, 0, 0); }
    if (w) { w.t += dt; w.busy = Math.max(0, w.busy - dt);
      if (w.type === 'strip') {
        if (w.dry > 0) { w.dry -= dt; if (w.dry <= 0) { w.ready = true; sfx.stick(); this.hint('Dry. Grab the strip and peel it off.', 4000); } }
        if (w.rip !== undefined) { w.rip += dt; w.f = Math.min(1, .15 + w.rip / (this.kind === 'black' ? .5 : .15)); for (const q of w.ids) if (!q.done && q.s < w.f) { q.done = true; F.kill(q.i); } if (w.f >= 1) { if (!w.free) { w.free = 0; w.vel = w.out.clone().multiplyScalar(48); this.skin.wipeWax(); } w.free += dt; w.vel.y -= 55 * dt; this.strip.position.addScaledVector(w.vel, dt); this.strip.scale.setScalar(Math.max(.01, 1 - smoothstep(w.free, .55, .95))); if (w.free > (this.kind === 'black' ? 1.1 : .95)) { this.strip.visible = false; this.wax = null; for (const q of w.ids) if (F.alive[q.i]) F.kill(q.i); this.changed(); } } }
        else if (a?.type === 'grip') { const d = this.drag3(a, a.cx, a.cy), L = d.length(); if (L > .05) w.out.lerp(d.clone().normalize().addScaledVector(w.n, .7).normalize(), 1 - Math.exp(-dt * 16)).normalize(); w.f = damp(w.f, .13 + Math.min(.12, L * .02), 10, dt); tug = Math.min(1, L * .3); const c = w.dabs[w.dabs.length >> 1]; tugAt = c.rest; ax = w.A; this.feel.brace(Math.min(1, .4 + L * .15)); }
        else { w.f = damp(w.f, w.tf, 7, dt); w.out.lerp(w.bend, 1 - Math.exp(-dt * 7)).normalize(); }
        if (this.wax) this.drawStrip(); }
      else { if (!w.ready && w.rip === undefined) { w.set += dt / 1.3; if (w.set >= 1) { w.ready = true; sfx.stick(); this.hint('Set. Now yank the stick down. Fast.', 5000); } }
        if (w.rip !== undefined) { w.rip += dt; w.off.addScaledVector(w.dir, dt * 60); if (w.rip > .4) { this.wax = null; this.changed(); } }
        else { const g = a?.type === 'grip' ? this.drag3(a, a.cx, a.cy).multiplyScalar(.12).clampLength(0, .4) : V(); w.off.lerp(g, 1 - Math.exp(-dt * 12)); for (const q of w.ids) w.off.toArray(F.pull, q.i * 3); F.dirty = true; if (a?.type === 'grip') this.feel.brace(1); } } }
    this.squeeze(tugAt, ax, tug); F.update(); if (this.meter) { const on = a?.type === 'grip' && this.kind !== 'black'; this.meter(on, on ? (performance.now() - a.log[a.log.length - 1][0] > 120 ? 0 : a.speed || 0) / this.need() : 0); }
    this.poseTool(dt, t, hover);
  }
  poseTool(dt, t, hover) {
    const T = this.tools, a = this.act, w = this.wax, { r, u, f } = this.axes(); let model = this.tool === 'wax' && this.kind === 'black' ? 'porestrip' : this.tool, pos = null, n = null, press = 0, wob = 0; T.root.visible = false; const down = !!a;
    if (this.over && !w) return;
    if (this.tool === 'wax') { if (this.kind !== 'black') model = 'spatula';
      if (w?.type === 'stick') { model = 'waxstick'; pos = this.nostril(w.side).add(w.off).add(V(0, .12, 0)); n = w.dir0; this.lift = 0; press = w.rip !== undefined ? 1 : 0; }
      else if (w) { if (!w.ready || !(a?.type === 'grip' || hover)) return; const g = this.stripPoint(1, STRIP_V >> 1), q = this.scr(g); if (a?.type !== 'grip' && Math.hypot(q[0] - hover.x, q[1] - hover.y) > 110) return; model = 'tweezers'; pos = g; n = f.clone().addScaledVector(w.out, .4).normalize(); press = 1; this.lift = -.15; } }
    if (!pos && a?.type === 'pull') { pos = a.at.clone().addScaledVector(a.dir || V(), 1); n = this.kind === 'nose' ? f.clone().addScaledVector(V(0, -1, 0), .5).normalize() : this.head.normalAt(a.h).lerp(f, .4).normalize(); if (this.kind === 'beard') pos.addScaledVector(n, .25); else if (this.kind === 'black') pos.addScaledVector(n, .08); press = 1; this.lift = 0; }
    if (!pos && (a?.type === 'trim' || a?.type === 'snip')) { pos = a.type === 'trim' ? this.nostril(a.side).add(V(Math.sin(t * 5) * .1, .1, Math.cos(t * 4) * .1)) : a.at.clone().add(V(0, -.25, .2)); n = f.clone().multiplyScalar(.6).addScaledVector(V(0, -1, 0), .8).normalize(); a.t += a.type === 'snip' ? dt : 0; press = a.type === 'snip' ? Math.min(1, a.t * 9) : 1; wob = Math.sin(t * 90) * .012; this.lift = 0; }
    if (!pos) { if (!hover) return;
      if (this.kind === 'nose') { let b = null, bd = 1e9; for (const s of [1, -1]) { const c = this.nostril(s), q = this.scr(c), d = Math.hypot(q[0] - hover.x, q[1] - hover.y); if (d < bd) { bd = d; b = c; } } if (bd > Math.max(70, 1.7 / this.wpp(b))) return; const q = this.scr(b), k = this.wpp(b); pos = b.addScaledVector(r, (hover.x - q[0]) * k).addScaledVector(u, (q[1] - hover.y) * k); n = f.clone().multiplyScalar(.6).addScaledVector(V(0, -1, 0), .8).normalize(); if (model === 'spatula') model = 'waxstick'; this.lift = damp(this.lift, .9, 10, dt); }
      else { const h = this.cast(hover.x, hover.y); if (!h) return; pos = this.head.at(h); n = this.head.normalAt(h).lerp(f, .15).normalize(); this.lift = damp(this.lift, down ? .02 : .8, 15, dt); press = down ? 1 : 0; if ((this.tool === 'shaver' || this.tool === 'scrubber') && down) wob = Math.sin(t * 95) * .012; } }
    T.use(model); T.root.visible = true; T.place(pos, n, r, .22, press, this.lift, wob); return true;
  }
  randomSpot() { const F = this.field, o = []; for (let i = 0; i < F.n; i++) if (F.alive[i]) o.push(i); if (!o.length) return null; let i = o[0], bn = -1; for (let k = 0; k < 14; k++) { const j = o[Math.random() * o.length | 0], n = F.near(V().fromArray(F.rest, j * 3), this.kind === 'black' ? .7 : 1.6).length; if (n > bn) { bn = n; i = j; } } const a = F.roots[i], p = a.v.map(k => V().fromArray(this.head.rest, k * 3)); return { a, i, rest: V().fromArray(F.rest, i * 3), nRest: p[1].sub(p[0]).cross(p[2].sub(p[0])).normalize(), r: .5 }; }
  keyAct() { if (this.over || this.wax) return; const s = this.randomSpot(); if (!s) return; const F = this.field, ids = this.kind === 'nose' ? this.idsOf(F.S[s.i].side).slice(0, 8) : F.near(s.rest, this.kind === 'black' ? .5 : 1.3); if (this.kind === 'black') { ids.forEach(i => this.pop1(i)); this.changed(); return; } ids.forEach(i => { this.flush(F.roots[i], .15, .4); F.kill(i); }); this.irritate(ids.length); this.kind === 'nose' ? this.spotNose(F.S[s.i].side) : this.spot(s.a); sfx.pluck(.5); this.feel.wince(.6, s.rest.x); this.changed(); }
}
