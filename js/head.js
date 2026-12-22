// Loads the packed head model, blends identity + expression shapes, and answers geometry questions.
import * as THREE from 'three';

export const bandP = (x, y, z) => y - 0.43 * z - 5.5; // signed distance-ish from the headband's plane (canonical space)

export class HeadModel {
  static async load(base = 'assets/', onProgress = () => {}) {
    const meta = await (await fetch(base + 'head.json')).json();
    const res = await fetch(base + 'head.bin');
    if (!res.ok) throw new Error('Head model did not load');
    const total = 5.0e6, reader = res.body.getReader(), bits = []; let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; bits.push(value); got += value.length; onProgress(Math.min(1, got / total)); }
    const all = new Uint8Array(got); let o = 0; for (const b of bits) { all.set(b, o); o += b.length; }
    return new HeadModel(meta, all.buffer);
  }
  constructor(meta, buf) {
    this.meta = meta; this.n = meta.count;
    const f32 = r => new Float32Array(buf, ...r), u16 = r => new Uint16Array(buf, ...r), i16 = r => new Int16Array(buf, ...r);
    this.canon = f32(meta.pos); this.aoSrc = new Uint8Array(buf, ...meta.ao);
    this.ids = meta.ids.map(m => ({ s: m.s, d: i16(m.d), eyes: m.eyes }));
    this.expr = {}; for (const k in meta.expr) { const e = meta.expr[k]; this.expr[k] = { s: e.s, i: u16(e.i), d: i16(e.d) }; }
    this.rest = new Float32Array(this.n * 3); this.cur = new Float32Array(this.n * 3); this.nor = new Float32Array(this.n * 3);
    this.parts = {};
    for (const k in meta.parts) {
      const p = meta.parts[k], src = u16(p.src), uv = f32(p.uv), idx = u16(p.idx), g = new THREE.BufferGeometry();
      const mk = (size) => new THREE.BufferAttribute(new Float32Array(src.length * size), size);
      g.setAttribute('position', mk(3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', mk(3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aRest', mk(3)); g.setAttribute('aCanon', mk(3)); g.setAttribute('aAO', mk(1));
      g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 30);
      const tri = new Uint16Array(idx.length); for (let i = 0; i < idx.length; i++) tri[i] = src[idx[i]];
      const c = g.attributes.aCanon.array, a = g.attributes.aAO.array;
      for (let i = 0; i < src.length; i++) { for (let j = 0; j < 3; j++) c[i * 3 + j] = this.canon[src[i] * 3 + j]; a[i] = this.aoSrc[src[i]] / 255; }
      this.parts[k] = { src, uv, idx, tri, geo: g };
    }
    this.eyes = [new THREE.Vector4(), new THREE.Vector4()];
  }
  setIdentity(w) {
    this.rest.set(this.canon);
    w.forEach((c, k) => { const m = this.ids[k]; if (!m || !c) return; const f = c * m.s; for (let i = 0; i < this.rest.length; i++) this.rest[i] += m.d[i] * f; });
    this.eyes.forEach((e, i) => { const v = [...this.meta.eyes[i]]; w.forEach((c, k) => { if (this.ids[k]) this.ids[k].eyes[i].forEach((d, j) => { v[j] += c * d; }); }); e.set(...v); });
    for (const k in this.parts) { const p = this.parts[k], a = p.geo.attributes.aRest; for (let i = 0; i < p.src.length; i++) for (let j = 0; j < 3; j++) a.array[i * 3 + j] = this.rest[p.src[i] * 3 + j]; a.needsUpdate = true; }
    this.pose({});
  }
  pose(weights) {
    const { cur, rest, nor } = this; cur.set(rest);
    for (const k in weights) { const w = weights[k], e = this.expr[k]; if (!e || Math.abs(w) < 0.004) continue; const f = w * e.s;
      for (let q = 0, m = e.i.length; q < m; q++) { const i = e.i[q] * 3, d = q * 3; cur[i] += e.d[d] * f; cur[i + 1] += e.d[d + 1] * f; cur[i + 2] += e.d[d + 2] * f; } }
    nor.fill(0);
    for (const k of ['skin', 'gums', 'teeth']) { const T = this.parts[k].tri;
      for (let t = 0; t < T.length; t += 3) { const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3;
        const ux = cur[b] - cur[a], uy = cur[b + 1] - cur[a + 1], uz = cur[b + 2] - cur[a + 2], vx = cur[c] - cur[a], vy = cur[c + 1] - cur[a + 1], vz = cur[c + 2] - cur[a + 2];
        const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
        nor[a] += x; nor[a + 1] += y; nor[a + 2] += z; nor[b] += x; nor[b + 1] += y; nor[b + 2] += z; nor[c] += x; nor[c + 1] += y; nor[c + 2] += z; } }
    for (let i = 0; i < nor.length; i += 3) { const l = 1 / (Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1); nor[i] *= l; nor[i + 1] *= l; nor[i + 2] *= l; }
    for (const k of ['skin', 'gums', 'teeth']) { const p = this.parts[k], P = p.geo.attributes.position, N = p.geo.attributes.normal, s = p.src;
      for (let i = 0, j = 0; i < s.length; i++, j += 3) { const q = s[i] * 3; P.array[j] = cur[q]; P.array[j + 1] = cur[q + 1]; P.array[j + 2] = cur[q + 2]; N.array[j] = nor[q]; N.array[j + 1] = nor[q + 1]; N.array[j + 2] = nor[q + 2]; }
      P.needsUpdate = N.needsUpdate = true; }
  }
  // brute-force ray hit on skin; arr picks which pose. firstOut: nearest hit whose surface faces along the ray (from inside)
  hit(o, d, { arr = this.cur, tris = this.parts.skin.tri, fromInside = false } = {}) {
    let best = 1e9, bt = -1, bu = 0, bv = 0;
    for (let t = 0; t < tris.length; t += 3) {
      const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3;
      const e1x = arr[b] - arr[a], e1y = arr[b + 1] - arr[a + 1], e1z = arr[b + 2] - arr[a + 2], e2x = arr[c] - arr[a], e2y = arr[c + 1] - arr[a + 1], e2z = arr[c + 2] - arr[a + 2];
      const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (fromInside ? det > -1e-10 : det < 1e-10) continue;
      const f = 1 / det, sx = o.x - arr[a], sy = o.y - arr[a + 1], sz = o.z - arr[a + 2], u = (sx * px + sy * py + sz * pz) * f; if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d.x * qx + d.y * qy + d.z * qz) * f; if (v < 0 || u + v > 1) continue;
      const r = (e2x * qx + e2y * qy + e2z * qz) * f; if (r > 0 && r < best) { best = r; bt = t; bu = u; bv = v; }
    }
    return bt < 0 ? null : { t: best, tri: bt, w: [1 - bu - bv, bu, bv], v: [tris[bt], tris[bt + 1], tris[bt + 2]] };
  }
  at(anchor, arr = this.cur, out = new THREE.Vector3()) {
    out.set(0, 0, 0); for (let k = 0; k < 3; k++) { const i = anchor.v[k] * 3, w = anchor.w[k]; out.x += arr[i] * w; out.y += arr[i + 1] * w; out.z += arr[i + 2] * w; } return out;
  }
  normalAt(anchor, out = new THREE.Vector3()) { return this.at(anchor, this.nor, out).normalize(); }
  uvAt(anchor) { const p = this.parts.skin, u = [0, 0]; for (let k = 0; k < 3; k++) { const i = p.idx[anchor.tri + k] * 2; u[0] += p.uv[i] * anchor.w[k]; u[1] += p.uv[i + 1] * anchor.w[k]; } return u; }
  // triangles of the skin whose canonical centre passes a test
  subset(test) { const T = this.parts.skin.tri, c = this.canon, o = []; for (let t = 0; t < T.length; t += 3) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { const i = T[t + k] * 3; x += c[i] / 3; y += c[i + 1] / 3; z += c[i + 2] / 3; } if (test(x, y, z)) o.push(T[t], T[t + 1], T[t + 2]); } return Uint16Array.from(o); }

  // Buckets triangles by angle around an axis, so a ray at angle i only tests its own slice.
  sectors(c, X, Z, tris, seg) {
    const out = Array.from({ length: seg }, () => []), P = this.rest, TAU = Math.PI * 2;
    for (let t = 0; t < tris.length; t += 3) {
      const a = [0, 1, 2].map(k => { const i = tris[t + k] * 3, x = P[i] - c.x, y = P[i + 1] - c.y, z = P[i + 2] - c.z; return Math.atan2(x * X.x + y * X.y + z * X.z, x * Z.x + y * Z.y + z * Z.z); });
      for (let k = 1; k < 3; k++) { while (a[k] - a[0] > Math.PI) a[k] -= TAU; while (a[0] - a[k] > Math.PI) a[k] += TAU; }
      let lo = Math.min(...a), hi = Math.max(...a); if (hi - lo > 2.2) { lo = 0; hi = TAU; }
      const i0 = Math.floor(lo / TAU * seg), i1 = Math.min(i0 + seg - 1, Math.ceil(hi / TAU * seg)); for (let i = i0; i <= i1; i++) out[((i % seg) + seg) % seg].push(tris[t], tris[t + 1], tris[t + 2]);
    }
    return out;
  }

  // Fabric strip wrapped around the head: a real swept surface that hugs whoever's skull this is.
  wrap({ center, up, half, thick, lift = 0.05, seg = 144, rows = 12, tris, fold = 0 }) {
    const U = up.clone().normalize(), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3().crossVectors(X, U).normalize(), R = [], slice = this.sectors(center, X, Z, tris, seg);
    const o = new THREE.Vector3(), d = new THREE.Vector3();
    for (let r = 0; r <= rows; r++) { const s = r / rows * 2 - 1, row = [];
      o.copy(center).addScaledVector(U, s * half);
      for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2; d.copy(X).multiplyScalar(Math.sin(a)).addScaledVector(Z, Math.cos(a)); const h = this.hit(o, d, { arr: this.rest, tris: slice[i], fromInside: true }); row.push(h ? h.t : NaN); }
      for (let i = 0; i < seg; i++) if (Number.isNaN(row[i])) { let k = 1; while (k < seg && Number.isNaN(row[(i + k) % seg]) && Number.isNaN(row[(i - k + seg) % seg])) k++; row[i] = row[(i + k) % seg] || row[(i - k + seg) % seg] || 8; }
      let q = row; for (let it = 0; it < 4; it++) q = q.map((v, i) => Math.max(v * .5 + q[(i + 1) % seg] * .25 + q[(i + seg - 1) % seg] * .25, row[i] - .03)); R.push(q); }
    const pos = [], uv = [], idx = [];
    for (let r = 0; r <= rows; r++) { const s = r / rows * 2 - 1; o.copy(center).addScaledVector(U, s * half);
      for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; d.copy(X).multiplyScalar(Math.sin(a)).addScaledVector(Z, Math.cos(a));
        const bump = fold * (Math.sin(a * 7 + s * 3) * .5 + Math.sin(a * 17 - s * 5) * .3) * (1 - s * s);
        const t = R[r][i % seg] + lift + (thick + bump) * Math.pow(1 - Math.pow(Math.abs(s), 3.2), .6);
        pos.push(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t); uv.push(i / seg * 30, (s + 1) * half * .75);
        if (r < rows && i < seg) { const k = r * (seg + 1) + i; idx.push(k, k + 1, k + seg + 2, k, k + seg + 2, k + seg + 1); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const N = g.attributes.normal; for (let r = 0; r <= rows; r++) { const a = r * (seg + 1), b = a + seg; const v = new THREE.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
    return g;
  }
}
