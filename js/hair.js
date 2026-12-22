// Strand hair, brows, lashes and eyeballs.
import * as THREE from 'three';
import { bandP } from './head.js';
import { NOISE } from './skin.js';
import { Q } from './quality.js';

export function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function strandMaterial(color, width, { shine = 1, root = .3 } = {}) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { col: { value: new THREE.Color(color) }, w: { value: width }, shine: { value: shine }, root: { value: root }, keyDir: { value: V(-.5, .6, .7).normalize() }, dim: { value: 1 } },
    vertexShader: `attribute vec3 aT;attribute vec4 aS;attribute vec3 aN;uniform float w;varying vec3 vT,vV,vN;varying vec3 vS;
      void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vec3 T=normalize(mat3(modelViewMatrix)*aT),Vw=normalize(-mv.xyz);vec3 s=normalize(cross(T,Vw)+vec3(1e-4));float tp=pow(1.-aS.y,.55);float ww=max(w*aS.w*tp,-mv.z*.00028);mv.xyz+=s*aS.x*ww*.5;
      vT=T;vV=Vw;vN=normalize(normalMatrix*aN);vS=aS.xyz;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform vec3 col,keyDir;uniform float shine,root,dim;varying vec3 vT,vV,vN;varying vec3 vS;
      float sp(vec3 T,vec3 L,float sh,float e){vec3 t=normalize(T+vN*sh);vec3 H=normalize(L+vV);float d=dot(t,H);return pow(sqrt(max(0.,1.-d*d)),e);}
      void main(){vec3 T=normalize(vT),L=normalize((viewMatrix*vec4(keyDir,0.)).xyz),L2=normalize((viewMatrix*vec4(.75,.55,-.75,0.)).xyz);vec3 N=normalize(vN+cross(T,vV)*vS.x*.6);float r=vS.z;
      vec3 c=col*mix(.62,1.4,fract(r*7.3));float tl=dot(T,L);float df=sqrt(max(0.,1.-tl*tl))*smoothstep(-.35,.8,dot(N,L));float amb=.34+.26*N.y;float occ=mix(root,1.,smoothstep(0.,.4,vS.y));
      vec3 o=c*(df*1.45+amb*.85)*occ;float g=smoothstep(-.1,.5,dot(N,L))*occ*shine;o+=(sp(T,L,-.08+r*.08,90.)*vec3(.20)+sp(T,L,.12+r*.1,22.)*(c*.9+.015))*g;
      o+=sp(T,L2,.0,40.)*(c*.8+.05)*smoothstep(0.,.8,dot(N,L2)+.25)*occ*shine;gl_FragColor=vec4(o*dim,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
}
// strands: array of {p:[Vector3], r, w}, all with the same point count
export function strandGeo(strands, centre) {
  const n = strands.length, m = strands[0].p.length, pos = new Float32Array(n * m * 6), T = new Float32Array(n * m * 6), N = new Float32Array(n * m * 6), S = new Float32Array(n * m * 8), idx = new Uint32Array(n * (m - 1) * 6); let k = 0, q = 0; const t = V(), c = V();
  for (let i = 0; i < n; i++) { const s = strands[i]; for (let j = 0; j < m; j++) { const a = s.p[Math.max(0, j - 1)], b = s.p[Math.min(m - 1, j + 1)], p = s.p[j]; t.subVectors(b, a); if (t.lengthSq() < 1e-9) t.set(0, 1e-3, 0); t.normalize(); if (s.n) c.copy(s.n); else c.subVectors(p, centre).normalize();
    for (let e = 0; e < 2; e++, k++) { pos.set([p.x, p.y, p.z], k * 3); T.set([t.x, t.y, t.z], k * 3); N.set([c.x, c.y, c.z], k * 3); S.set([e ? 1 : -1, j / (m - 1), s.r, s.w ?? 1], k * 4); if (j < m - 1 && !e) { idx.set([k, k + 1, k + 3, k, k + 3, k + 2], q); q += 6; } } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.BufferAttribute(T, 3)); g.setAttribute('aN', new THREE.BufferAttribute(N, 3)); g.setAttribute('aS', new THREE.BufferAttribute(S, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}

const C = V(0, 5, 0);
class Skull { // radius lookup by direction
  constructor(head) { const W = this.W = 80, H = this.H = 44; this.g = new Float32Array((W + 1) * (H + 1)); const tris = head.subset((x, y, z) => y > -7 && !(Math.abs(x) > 7.6 && y < 4 && z > -2.2 && z < 2)); const d = V(), slice = head.sectors(C, V(1, 0, 0), V(0, 0, 1), tris, W);
    for (let j = 0; j <= H; j++) for (let i = 0; i < W; i++) { const a = i / W * 6.2832, b = j / H * Math.PI; d.set(Math.sin(b) * Math.sin(a), Math.cos(b), Math.sin(b) * Math.cos(a)); const h = j / H < .82 ? head.hit(C, d, { arr: head.rest, tris: slice[i], fromInside: true }) : null; this.g[j * (W + 1) + i] = h ? Math.min(h.t, 14) : 8.5; if (i === 0) this.g[j * (W + 1) + W] = this.g[j * (W + 1)]; }
    for (let j = 0; j <= H; j++) this.g[j * (W + 1) + W] = this.g[j * (W + 1)]; }
  R(d) { let a = Math.atan2(d.x, d.z) / 6.283185; if (a < 0) a += 1; const x = Math.min(a * this.W, this.W - 1e-3), y = Math.min(Math.acos(Math.max(-1, Math.min(1, d.y))) / Math.PI * this.H, this.H - 1e-3), i = x | 0, j = y | 0, u = x - i, v = y - j, W = this.W + 1, g = this.g; return (g[j * W + i] * (1 - u) + g[j * W + i + 1] * u) * (1 - v) + (g[(j + 1) * W + i] * (1 - u) + g[(j + 1) * W + i + 1] * u) * v; }
  proj(p, lift) { const d = V().subVectors(p, C).normalize(); return d.multiplyScalar(this.R(d) + lift).add(C); }
}

export function buildHair(head, style, color, seed) {
  const group = new THREE.Group(); const skull = new Skull(head), rand = rng(seed + 11);
  if (style === 'bald') return { group, skull };
  const T = head.parts.skin.tri, cn = head.canon, rs = head.rest, cand = []; let area = 0;
  const top = (x, y, z) => bandP(x, y, z) > .5, nape = (x, y, z) => z < -1.9 && bandP(x, y, z) < -.7 && y > -4.6 && !(Math.abs(x) > 7.3 && z > -3.2);
  for (let t = 0; t < T.length; t += 3) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { const i = T[t + k] * 3; x += cn[i] / 3; y += cn[i + 1] / 3; z += cn[i + 2] / 3; } const tp = top(x, y, z); if (!tp && !nape(x, y, z)) continue;
    const a = V().fromArray(rs, T[t] * 3), b = V().fromArray(rs, T[t + 1] * 3), c = V().fromArray(rs, T[t + 2] * 3), ar = b.clone().sub(a).cross(c.clone().sub(a)).length(); area += ar; cand.push([area, a, b, c, tp]); }
  const pick = () => { const r = rand() * area; let lo = 0, hi = cand.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; cand[m][0] < r ? lo = m + 1 : hi = m; } const [, a, b, c, tp] = cand[lo]; let u = rand(), v = rand(); if (u + v > 1) { u = 1 - u; v = 1 - v; } return { p: a.clone().multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(c, v), tp }; };
  const noise = (p, s, k) => Math.sin(p.x * s + k) * Math.sin(p.y * s * 1.13 + k * 2.1) + Math.sin(p.z * s * .91 + k * 1.7) * Math.sin(p.x * s * .7 - k);
  const out = []; const small = Q.hair, wide = Math.min(1.5, Math.pow(small, -.5)); let width = .055;
  const bunC = skull.proj(V(0, 12, -11), 1.9);
  if (style === 'slick' || style === 'bun') {
    const N = 15000 * small, M = 9; width = .075;
    for (let i = 0; i < N; i++) { const { p, tp } = i % 4 ? pick() : (() => { let q; for (let z = 0; z < 60; z++) { q = pick(); if (q.tp && bandP(q.p.x, q.p.y, q.p.z) < 1.5) break; } return q; })(), len = style === 'bun' ? 30 : 11 + rand() * 7, lift = .25 + rand() * (style === 'bun' ? .4 : 1.0) + .22 * noise(p, .9, seed), pts = [skull.proj(p, -.05)]; let q = p.clone(); const st = len / (M - 1), wv = rand() * 6;
      for (let j = 1; j < M; j++) { const t = j / (M - 1), nrm = q.clone().sub(C).normalize(); let f;
        if (style === 'bun') { f = bunC.clone().sub(q); const L = f.length(); if (L < 2) { pts.push(q.clone().lerp(bunC, .3)); continue; } f.normalize(); if (!tp && bandP(q.x, q.y, q.z) > -2.1) { pts.push(pts[pts.length - 1].clone()); continue; } q.addScaledVector(f, Math.min(L * .24, st)); }
        else { f = tp ? V(-q.x * .02 + noise(p, 1.4, 3) * .10, -.12, -1) : V(noise(p, 1.4, 3) * .08, -1, -.15); f.addScaledVector(nrm, -f.dot(nrm)).normalize(); q.addScaledVector(f, st); }
        q = skull.proj(q, 0); const w2 = .06 * Math.sin(t * 9 + wv); pts.push(skull.proj(q, lift * Math.min(1, t * 6) + w2)); }
      out.push({ p: pts, r: rand() }); }
    if (style === 'bun') for (let i = 0; i < 2600 * small; i++) { const ax = V(rand() - .5, rand() - .5, rand() * .7).normalize(), a = V(rand() - .5, rand() - .5, rand() - .5).cross(ax).normalize(), b = ax.clone().cross(a), R = 2.35 + rand() * .4, z = (rand() - .5) * 2.6, rr = Math.sqrt(Math.max(.2, R * R - z * z)), ph = rand() * 6.28, sp = 1.6 + rand(); const pts = []; for (let j = 0; j < M; j++) { const u = ph + j / (M - 1) * sp; pts.push(bunC.clone().addScaledVector(ax, z + .3 * Math.sin(u * 2)).addScaledVector(a, Math.cos(u) * rr).addScaledVector(b, Math.sin(u) * rr)); } const mid = pts[4].clone().sub(bunC).normalize(); out.push({ p: pts, r: rand(), n: mid }); }
  } else if (style === 'crop') {
    const N = 21000 * small, M = 5; width = .058;
    for (let i = 0; i < N; i++) { const { p, tp } = pick(), n = p.clone().sub(C).normalize(), hi = THREE.MathUtils.smoothstep(p.y, 5, 11.5), len = (tp ? .7 + 2.1 * hi : .5) * (.75 + .5 * rand()); const d = n.clone().multiplyScalar(.75).add(V(noise(p, 1.6, seed) * .38, .15 + hi * .25, -.42 + noise(p, 1.3, seed + 4) * .3)).add(V(rand() - .5, rand() - .5, rand() - .5).multiplyScalar(.28)).normalize(); const pts = []; for (let j = 0; j < M; j++) { const t = j / (M - 1); pts.push(p.clone().addScaledVector(d, t * len).add(V(0, -.22 * len, -.35 * len).multiplyScalar(t * t))); } out.push({ p: pts, r: rand() }); }
  } else if (style === 'buzz') {
    const N = 26000 * small; width = .034;
    for (let i = 0; i < N; i++) { const { p } = pick(), n = p.clone().sub(C).normalize(), d = n.add(V((rand() - .5) * .8, (rand() - .5) * .8 - .3, (rand() - .5) * .8)).normalize(), len = .28 + rand() * .2; out.push({ p: [p, p.clone().addScaledVector(d, len * .5), p.clone().addScaledVector(d, len)], r: rand() }); }
  } else if (style === 'curly') {
    const N = 7600 * small, M = 16; width = .085;
    for (let i = 0; i < N; i++) { const { p, tp } = pick(), n = p.clone().sub(C).normalize(), len = (tp ? 4.4 : 2.6) * (.55 + .5 * rand()) + .5 * noise(p, .9, 2), d = n.clone().add(V((rand() - .5) * .7, (rand() - .5) * .7 + .1, (rand() - .5) * .7 - .1)).normalize(), a = V(rand() - .5, rand() - .5, rand() - .5).cross(d).normalize(), b = d.clone().cross(a), rad = .16 + rand() * .2, turns = (2.2 + rand() * 2) * 6.28, ph = rand() * 6.28, pts = []; for (let j = 0; j < M; j++) { const t = j / (M - 1); pts.push(p.clone().addScaledVector(d, len * t).addScaledVector(a, Math.cos(ph + t * turns) * rad * Math.min(1, t * 5)).addScaledVector(b, Math.sin(ph + t * turns) * rad * Math.min(1, t * 5))); } out.push({ p: pts, r: rand() }); }
  }
  const mesh = new THREE.Mesh(strandGeo(out, C), strandMaterial(color, width * wide, { shine: style === 'curly' ? .5 : style === 'buzz' ? .4 : 1, root: style === 'curly' ? .16 : .34 })); mesh.frustumCulled = false; group.add(mesh); group.userData.strands = [mesh];
  if (style !== 'buzz') { // dark under-volume so the scalp never shows through
    const lift = { slick: .12, bun: .10, crop: .2, curly: 1.5 }[style], g = new THREE.SphereGeometry(1, 72, 40, 0, Math.PI * 2, 0, Math.PI * .72), P = g.attributes.position, d = V(); for (let i = 0; i < P.count; i++) { d.fromBufferAttribute(P, i).normalize(); const r = skull.R(d); const q = d.clone().multiplyScalar(r).add(C), b = bandP(q.x, q.y, q.z); let l = THREE.MathUtils.lerp(-3, lift, THREE.MathUtils.smoothstep(b, .2, 1.3)); if (q.z < -2.4 && b < 0) l = Math.max(l, THREE.MathUtils.lerp(-3, lift * .5, THREE.MathUtils.smoothstep(q.y, -4.6, -3.2) * THREE.MathUtils.smoothstep(-q.z, 2.4, 3.6))); P.setXYZ(i, d.x * (r + l) + C.x, d.y * (r + l) + C.y, d.z * (r + l) + C.z); } g.computeVertexNormals();
    const cap = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(.28), roughness: 1, side: THREE.DoubleSide })); cap.castShadow = true; group.add(cap);
    if (style === 'bun') { const s = new THREE.Mesh(new THREE.SphereGeometry(2.3, 24, 16), cap.material); s.position.copy(bunC); group.add(s); } }
  return { group, skull };
}

// Brows and lashes: every strand point is pinned to skin triangles, so they move with the expression.
export class FacialHair {
  constructor(head, look) {
    this.head = head; const rand = rng(look.seed + 77), cn = head.canon; this.sets = []; this.group = new THREE.Group();
    const front = head.subset((x, y, z) => z > 5 && y > 3.6 && y < 8.2 && Math.abs(x) < 7.4), o = V(), d = V(0, 0, -1);
    const cells = new Map(); for (let t = 0; t < front.length; t += 3) { const xs = [0, 1, 2].map(k => cn[front[t + k] * 3]), ys = [0, 1, 2].map(k => cn[front[t + k] * 3 + 1]); for (let i = Math.floor(Math.min(...xs) * 2); i <= Math.floor(Math.max(...xs) * 2); i++) for (let j = Math.floor(Math.min(...ys) * 2); j <= Math.floor(Math.max(...ys) * 2); j++) { const k = i + ',' + j; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(front[t], front[t + 1], front[t + 2]); } }
    const pin = (x, y) => head.hit(o.set(x, y, 30), d, { arr: cn, tris: cells.get(Math.floor(x * 2) + ',' + Math.floor(y * 2)) || [] });
    const strands = [], line = [[.95, 5.45], [1.35, 5.75], [2.41, 6.0], [3.79, 6.1], [4.93, 5.78], [5.95, 5.0]], th = look.brow ?? 1;
    const curve = new THREE.CatmullRomCurve3(line.map(p => V(p[0], p[1], 0)));
    for (const side of [1, -1]) for (let i = 0; i < 430 * th; i++) { const t = Math.pow(rand(), .82), c = curve.getPoint(t), tg = curve.getTangent(t), prof = (.38 * (1 - Math.pow(t, 2.2) * .8) * Math.min(1, .5 + t * 4)) * (.7 + .3 * th), s = (rand() + rand()) - 1; if (rand() > .25 + t * 9) continue; const x = c.x - tg.y * s * prof + (rand() - .5) * .12, y = c.y + tg.x * s * prof;
      const up = THREE.MathUtils.lerp(1.15, -.12, Math.min(1, t * 1.5)) - s * .35 + (rand() - .5) * .3, a = Math.atan2(tg.y, tg.x) + up, len = (.55 + .4 * rand()) * (1 - .3 * t), pts = [];
      for (let j = 0; j < 4; j++) { const u = j / 3, b = a - u * .35 * Math.sign(up), h = pin(side * (x + Math.cos(b) * len * u), y + Math.sin(b) * len * u); if (!h) break; pts.push(h); } if (pts.length === 4) strands.push({ a: pts, lift: [0, .035, .05, .035], r: rand(), w: .7 + rand() * .5 }); }
    this.add(strands, new THREE.Color(look.browColor ?? look.hair).multiplyScalar(.6), .027, front);
    // lashes ride on the scanned lash strips
    const L = head.parts.lashes, par = Int32Array.from(L.src.keys()), find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }; for (let i = 0; i < L.idx.length; i += 3) { par[find(L.idx[i])] = find(L.idx[i + 1]); par[find(L.idx[i + 1])] = find(L.idx[i + 2]); }
    const comps = {}; for (let i = 0; i < L.idx.length; i += 3) (comps[find(L.idx[i])] ??= []).push(i); const lash = [];
    for (const k in comps) { const tr = comps[k]; let u0 = 9, u1 = -9, v0 = 9, v1 = -9; for (const t of tr) for (let q = 0; q < 3; q++) { const i = L.idx[t + q]; u0 = Math.min(u0, L.uv[i * 2]); u1 = Math.max(u1, L.uv[i * 2]); v0 = Math.min(v0, L.uv[i * 2 + 1]); v1 = Math.max(v1, L.uv[i * 2 + 1]); }
      const loc = (u, v) => { for (const t of tr) { const [a, b, c] = [0, 1, 2].map(q => L.idx[t + q]), U = L.uv, ax = U[a * 2], ay = U[a * 2 + 1], bx = U[b * 2] - ax, by = U[b * 2 + 1] - ay, cx = U[c * 2] - ax, cy = U[c * 2 + 1] - ay, D = bx * cy - by * cx; if (Math.abs(D) < 1e-12) continue; const px = u - ax, py = v - ay, w1 = (px * cy - py * cx) / D, w2 = (bx * py - by * px) / D; if (w1 >= -.01 && w2 >= -.01 && w1 + w2 <= 1.01) return { v: [L.src[a], L.src[b], L.src[c]], w: [1 - w1 - w2, w1, w2] }; } return null; };
      const um = (u0 + u1) / 2, pa = loc(um, v0 + (v1 - v0) * .04), pb = loc(um, v1 - (v1 - v0) * .04); if (!pa || !pb) continue; const A = head.at(pa, cn), B = head.at(pb, cn), e = A.x > 0 ? 0 : 1, ec = V(...head.meta.eyes[e].slice(0, 3)), flip = A.distanceTo(ec) > B.distanceTo(ec); const upper = A.y > 3.55;
      const cnt = upper ? 30 : 9; for (let i = 0; i < cnt; i++) { const u = u0 + (u1 - u0) * (.02 + .96 * (i + rand() * .8) / cnt), du = (rand() - .5) * .05 * (u1 - u0), le = (upper ? .6 : .35) + rand() * .35, pts = []; for (let j = 0; j < 5; j++) { const t = j / 4 * le * .97 + .01, h = loc(THREE.MathUtils.clamp(u + du * t, u0, u1), flip ? v1 - (v1 - v0) * t : v0 + (v1 - v0) * t); if (!h) break; pts.push(h); } if (pts.length === 5) lash.push({ a: pts, lift: [0, 0, 0, 0, 0], r: rand(), w: upper ? .9 : .4 }); } }
    if (lash.length) this.add(lash, new THREE.Color('#0c0807'), .036);
    this.update();
  }
  add(strands, color, width) {
    const m = strands[0].a.length, g = strandGeo(strands.map(s => ({ p: s.a.map(a => this.head.at(a)), r: s.r, w: s.w })), V(0, 2, 2)); g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.aT.setUsage(THREE.DynamicDrawUsage);
    const mesh = new THREE.Mesh(g, strandMaterial(color, width, { shine: .35, root: .75 })); mesh.frustumCulled = false; this.group.add(mesh); this.sets.push({ strands, m, g });
  }
  update() { const p = Array.from({ length: 5 }, () => V()), n = V(), t = V();
    for (const { strands, m, g } of this.sets) { const P = g.attributes.position, T = g.attributes.aT; let k = 0;
      for (const s of strands) { for (let j = 0; j < m; j++) { this.head.at(s.a[j], this.head.cur, p[j]); if (s.lift[j]) p[j].addScaledVector(this.head.normalAt(s.a[j], n), s.lift[j]); }
        for (let j = 0; j < m; j++) { t.subVectors(p[Math.min(m - 1, j + 1)], p[Math.max(0, j - 1)]); for (let e = 0; e < 2; e++, k++) { P.array[k * 3] = p[j].x; P.array[k * 3 + 1] = p[j].y; P.array[k * 3 + 2] = p[j].z; T.array[k * 3] = t.x; T.array[k * 3 + 1] = t.y; T.array[k * 3 + 2] = t.z; } } }
      P.needsUpdate = T.needsUpdate = true; } }
}

export function buildEyes(head, irisColor) {
  const g = new THREE.SphereGeometry(1, 72, 54); g.rotateX(Math.PI / 2); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const z = P.getZ(i), a = Math.acos(Math.max(-1, Math.min(1, z))), b = THREE.MathUtils.smoothstep(.62 - a, 0, .62); const r = 1 + .115 * b; P.setXYZ(i, P.getX(i) * r, P.getY(i) * r, z * r); } g.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({ roughness: .3, clearcoat: 1, clearcoatRoughness: .03, ior: 1.38 }); const uni = { iris: { value: new THREE.Color(irisColor) }, uPupil: { value: .34 }, uGaze: { value: new THREE.Vector2() }, uCry: { value: 0 } };
  mat.onBeforeCompile = s => { Object.assign(s.uniforms, uni); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vE=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz-position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vE;uniform vec3 iris;uniform float uPupil;uniform vec2 uGaze;uniform float uCry;float gA;' + NOISE).replace('#include <map_fragment>', /* glsl */`
      vec3 o=normalize(vO);vec3 e=normalize(vE);const float IR=.405;vec2 q=o.xy/IR;float r0=length(q);
      vec2 pq=q-e.xy/max(e.z,.35)*.26*smoothstep(1.05,.3,r0);float r=length(pq),an=atan(pq.y,pq.x);
      float vein=smoothstep(.60,.76,fbm(vec3(o.xy*7.,3.)+2.*vn(vO*5.)))*smoothstep(.45,.85,abs(o.x));vec3 sc=mix(vec3(.74,.70,.66),vec3(.70,.42,.36),smoothstep(.45,1.,abs(o.x))*.6);sc=mix(sc,vec3(.6,.16,.12),vein*(.5+.4*uCry));sc=mix(sc,sc*vec3(1.05,.72,.70),uCry*.8);
      float fib=fbm(vec3(cos(an)*9.,sin(an)*9.,r*1.6)),fib2=vn(vec3(cos(an)*26.,sin(an)*26.,r*3.));
      vec3 ic=iris*(.45+1.15*fib*fib2+.35*fib);ic=mix(ic,iris*vec3(1.6,1.15,.7)+.02,smoothstep(.62,.36,r)*.5);ic*=1.-.85*smoothstep(.76,1.,r);ic*=mix(1.,1.7,smoothstep(.3,-.6,pq.y)*.6);
      ic*=smoothstep(uPupil-.02,uPupil+.07,r);float lim=smoothstep(.93,1.10,r0+.02*fib);
      diffuseColor.rgb=mix(ic,sc,lim);
      vec2 l=o.xy+uGaze;gA=1.-.72*smoothstep(.02,.30,l.y)-.35*smoothstep(-.18,-.42,l.y);gA*=1.-.55*smoothstep(.45,.92,abs(l.x));gA=max(gA,.12);`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=gA;reflectedLight.directDiffuse*=gA;clearcoatSpecularIndirect*=mix(.6,1.3,gA);reflectedLight.indirectSpecular*=gA;'); };
  const eyes = head.eyes.map(e => { const m = new THREE.Mesh(g, mat); m.position.set(e.x, e.y, e.z); m.scale.setScalar(e.w * .985); m.receiveShadow = true; return m; });
  return { eyes, uni };
}
