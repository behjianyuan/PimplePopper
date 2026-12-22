// Blackheads: dark plugs sitting in pores across the nose and the inner cheeks. Same interface as HairField.
import * as THREE from 'three';
import { rng } from './hair.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { smoothstep, clamp } = THREE.MathUtils, UP = V(0, 0, 1), HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

// How likely a blackhead is at a point on the reference head: tip and wings, then the sides, then a little onto the cheeks.
function density(x, y, z, nx, ny) {
  const m = Math.abs(x); if (z < 7.8 || y < -1.05 || y > 3.6 || m > 4.5 || ny < -.62) return 0;
  if (m > .28 && nx * Math.sign(x) < -.2) return 0; // inside of the nostril
  if (m > .2 && m < 1.4 && y < -.25 && z < 12) return 0; // nostril rim
  if (y > 1.9 && m > 1.5) return 0; // eye corners
  const tip = Math.exp(-(((x / 1.15) ** 2) + ((y - .35) / .95) ** 2) * .8), wing = Math.exp(-(((m - 1.45) / .6) ** 2) - ((y + .2) / .8) ** 2), side = m < 2.2 ? .5 * (1 - smoothstep(y, 1.4, 3.5)) : 0;
  const cheek = m >= 1.9 ? .42 * (1 - smoothstep(m, 2.3, 4.4)) * (1 - smoothstep(Math.abs(y - .3), .8, 1.7)) : 0;
  return Math.max(tip, wing, side, cheek);
}

export class BlackField {
  constructor(head, amt, look) {
    this.head = head; this.kind = 'black'; this.M = 2; const rand = rng(look.seed + 907), C = head.canon, T = head.parts.skin.tri, list = [], roots = [], S = [], R = head.rest; let sum = 0;
    for (let t = 0; t < T.length; t += 3) { const p = [0, 1, 2].map(k => V().fromArray(C, T[t + k] * 3)), g = p[0].clone().add(p[1]).add(p[2]).divideScalar(3), n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])), a = n.length(); if (a < 1e-9 || n.z / a < .02) continue; const d = density(g.x, g.y, g.z, n.x / a, n.y / a); if (d > .02) { sum += a * d; list.push([sum, t]); } }
    // Only keep spots that some allowed view of the head can see square enough to work on.
    const near = head.nosePatch ??= head.subset((x, y, z) => z > 7 && y > -2 && y < 4.5 && Math.abs(x) < 5), views = [0, .6, -.6, 1.15, -1.15].map(a => V(-Math.sin(a), 0, -Math.cos(a)));
    const seen = (a, p) => { const [x, y, z] = a.v.map(i => V().fromArray(R, i * 3)), n = y.sub(x).cross(z.sub(x)).normalize(); return views.some(d => { if (-n.dot(d) < .35) return false; const h = head.hit(p.clone().addScaledVector(d, -20), d, { arr: R, tris: near }); return h && Math.abs(h.t - 20) < .06; }); };
    const N = Math.round(26 + 234 * amt), pts = []; let tries = 0;
    while (S.length < N && tries++ < N * 30) { const q = rand() * sum; let lo = 0, hi = list.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; list[m][0] < q ? lo = m + 1 : hi = m; } const t = list[lo][1]; let u = rand(), v = rand(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const a = { tri: t, v: [T[t], T[t + 1], T[t + 2]], w: [1 - u - v, u, v] }, rest = head.at(a, R), r = .024 + .042 * rand() ** 2.2;
      if (pts.some(b => b.distanceTo(rest) < .11 + r) || !seen(a, rest)) continue; pts.push(rest); roots.push(a); S.push({ r, L: .22 + .4 * rand(), k: rand(), tw: (rand() - .5) * .7, tz: (rand() - .5) * .7 }); }
    const n = this.n = this.left = S.length; this.S = S; this.roots = roots; this.alive = new Uint8Array(n).fill(1); this.len = new Float32Array(n).fill(1); this.ext = new Float32Array(n); this.pull = new Float32Array(n * 3); this.fly = new Float32Array(n * 3); this.rest = new Float32Array(n * 3); pts.forEach((p, i) => p.toArray(this.rest, i * 3)); this.out = []; this.closed = 0;
    const mk = (g, o) => { const m = new THREE.InstancedMesh(g, new THREE.MeshPhysicalMaterial(o), n); m.frustumCulled = false; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; }, body = new THREE.CylinderGeometry(.8, 1, 1, 9, 5); body.rotateX(Math.PI / 2); body.translate(0, 0, .5); { const P = body.attributes.position; for (let i = 0; i < P.count; i++) { const z = P.getZ(i), w = 1 + .16 * Math.sin(z * 11) + .1 * Math.sin(z * 23); P.setX(i, P.getX(i) * w + .35 * Math.sin(z * 3)); P.setY(i, P.getY(i) * w); } body.computeVertexNormals(); }
    this.pore = mk(new THREE.SphereGeometry(1, 14, 8), { color: '#fff', roughness: .85 }); this.plug = mk(body, { color: '#ead9a6', roughness: .38, clearcoat: .3 }); this.cap = mk(new THREE.SphereGeometry(1, 12, 9), { color: '#fff', roughness: .42, clearcoat: .35, clearcoatRoughness: .4 });
    const c = new THREE.Color(), sk = new THREE.Color(look.skin), dark = sk.getHSL({}).l < .4; S.forEach((s, i) => { this.cap.setColorAt(i, c.set('#1a0f09').lerp(new THREE.Color(dark ? '#120a06' : '#6b4a2e'), s.k * .85)); this.pore.setColorAt(i, c.copy(sk).multiplyScalar(.5).lerp(new THREE.Color('#4a2016'), .25)); });
    this.mesh = new THREE.Group(); this.mesh.add(this.pore, this.plug, this.cap); this.dirty = true; this.update();
  }
  dispose() { for (const m of [this.pore, this.plug, this.cap]) { m.geometry.dispose(); m.material.dispose(); m.dispose(); } }
  update(force) {
    const sq = this.sq?.uSq.value, ax = this.sq?.uSqAx.value, W = sq ? sq.w : 0; if (Math.abs(W) > .001 || this.wasSq) this.dirty = true; this.wasSq = Math.abs(W) > .001;
    if (!this.dirty && !force) return; this.dirty = false; const p = V(), n = V(), d = V(), q = new THREE.Quaternion(), s = V(), m = new THREE.Matrix4(), e = V();
    for (let i = 0; i < this.n; i++) { const a = this.roots[i], S = this.S[i], r = S.r; this.head.at(a, this.head.cur, p); this.head.normalAt(a, n);
      if (W) { const dx = this.rest[i * 3] - sq.x, dy = this.rest[i * 3 + 1] - sq.y, dz = this.rest[i * 3 + 2] - sq.z, f = Math.exp(-(dx * dx + dy * dy + dz * dz) / 1.3), up = Math.max(W, 0), al = dx * ax.x + dy * ax.y + dz * ax.z; p.addScaledVector(ax, -al * .42 * f * up).addScaledVector(n, f * (.16 * up + .22 * Math.min(W, 0))); } // same bulge the skin shader applies while a tool presses
      q.setFromUnitVectors(UP, n); const open = this.alive[i] ? 1.22 : .7 * (1 - this.closed); this.pore.setMatrixAt(i, open > .05 ? m.compose(e.copy(p), q, s.set(r * open, r * open, r * (this.alive[i] ? .22 : .16))) : HIDE);
      const x = this.ext[i], l = this.len[i]; if (l <= .01) { this.plug.setMatrixAt(i, HIDE); this.cap.setMatrixAt(i, HIDE); continue; }
      const h = x * S.L; d.copy(n); if (x > .02) { d.x += S.tw * x * .6 + this.pull[i * 3] * 1.2; d.y += S.tz * x * .6 - x * x * .15 + this.pull[i * 3 + 1] * 1.2; d.z += this.pull[i * 3 + 2] * 1.2; d.normalize(); q.setFromUnitVectors(UP, d); } p.x += this.fly[i * 3]; p.y += this.fly[i * 3 + 1]; p.z += this.fly[i * 3 + 2];
      this.plug.setMatrixAt(i, h > .012 ? m.compose(p, q, s.set(r * .72 * l, r * .72 * l, h * l)) : HIDE); this.cap.setMatrixAt(i, m.compose(e.copy(p).addScaledVector(d, h * l), q, s.set(r * .95 * l, r * .95 * l, r * (.42 + .3 * Math.min(1, x * 3)) * l))); }
    for (const k of [this.pore, this.plug, this.cap]) k.instanceMatrix.needsUpdate = true;
  }
  kill(i, len = 0) { if (this.alive[i]) { this.alive[i] = 0; this.left--; } this.len[i] = len; this.dirty = true; }
  release(i, vel) { if (!this.alive[i]) return; this.alive[i] = 0; this.left--; this.ext[i] = Math.max(.9, this.ext[i]); this.out.push({ i, v: vel, t: 0 }); }
  step(dt) { // loose plugs fall away; half-squeezed ones sink back
    for (let k = this.out.length - 1; k >= 0; k--) { const o = this.out[k], i = o.i; o.t += dt; o.v.y -= 26 * dt; this.fly[i * 3] += o.v.x * dt; this.fly[i * 3 + 1] += o.v.y * dt; this.fly[i * 3 + 2] += o.v.z * dt; this.len[i] = 1 - smoothstep(o.t, .25, .5); if (o.t > .5) { this.len[i] = 0; this.out.splice(k, 1); } this.dirty = true; }
    for (let i = 0; i < this.n; i++) if (this.alive[i] && this.ext[i] > 0 && !this.held?.has(i)) { this.ext[i] = Math.max(0, this.ext[i] - dt * .5); this.dirty = true; } this.held = null; }
  close(k) { this.closed = Math.max(this.closed, clamp(k, 0, 1)); this.dirty = true; } // pores shrink while healing
  near(rest, r) { const o = [], R = this.rest, q = r * r; for (let i = 0; i < this.n; i++) if (this.alive[i]) { const x = R[i * 3] - rest.x, y = R[i * 3 + 1] - rest.y, z = R[i * 3 + 2] - rest.z, d = x * x + y * y + z * z; if (d < q) o.push([d, i]); } return o.sort((a, b) => a[0] - b[0]).map(a => a[1]); }
  point(i, j, out = V()) { this.head.at(this.roots[i], this.head.cur, out); if (j) out.addScaledVector(this.head.normalAt(this.roots[i], V()), this.ext[i] * this.S[i].L); return out; }
}
