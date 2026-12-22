import * as THREE from 'three';
import { HeadModel, bandP } from './head.js';
import { Skin, MAX_P } from './skin.js';
import { buildHair, buildEyes, FacialHair, rng } from './hair.js';
import { TOOLS, ToolSet } from './tools.js';
import { Fx } from './fx.js';
import { sfx, sound, unlock } from './audio.js';
import { FACES, randomFace } from './faces.js';
import { Q, level, dropLevel } from './quality.js';

const $ = s => document.querySelector(s), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { lerp, clamp, smoothstep } = THREE.MathUtils;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- stage
const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.msaa, preserveDrawingBuffer: false });
canvas.addEventListener('webglcontextlost', e => { // graphics crashed: reload once at each lighter level, then explain
  e.preventDefault(); if (dropLevel()) { location.reload(); return; }
  document.body.dataset.mode = 'loading'; $('#loadbar').parentElement.hidden = true; $('#loadmsg').textContent = 'The graphics stopped working on this device. Close other tabs and apps, then refresh the page.';
});
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 1, 300);
{ // painted backdrop
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d'), r = g.createRadialGradient(256, 215, 20, 256, 256, 400); r.addColorStop(0, '#9cc3ba'); r.addColorStop(.45, '#5f938a'); r.addColorStop(1, '#1f4642'); g.fillStyle = r; g.fillRect(0, 0, 512, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; scene.background = t; }
{ // softbox studio, used for reflections and fill light
  const env = new THREE.Scene(), box = (x, y, z, w, h, col, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
  env.add(new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color('#7e9994').multiplyScalar(.42), side: THREE.BackSide })));
  box(-22, 20, 24, 20, 20, '#fff1e2', 7); box(28, 6, 16, 12, 24, '#dff0ff', 1.7); box(0, 38, 0, 26, 18, '#ffffff', 2.6); box(24, 14, -26, 12, 26, '#d8ecff', 2); box(-26, 8, -24, 10, 24, '#ffe6d2', 2.5); box(0, -30, 14, 34, 18, '#caa58f', .7);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, .03).texture; scene.environmentIntensity = .62; }
const key = new THREE.DirectionalLight('#fff0df', 2.5); key.castShadow = true; key.shadow.mapSize.set(Q.key, Q.key); key.shadow.radius = 4; key.shadow.bias = -.0006; key.shadow.normalBias = .09; key.shadow.intensity = .82; Object.assign(key.shadow.camera, { left: -17, right: 17, top: 19, bottom: -20, near: 10, far: 110 }); scene.add(key, key.target);
const KEY = V(-22, 27, 40), rim = new THREE.DirectionalLight('#d5ecff', .7); rim.position.set(30, 18, -28); rim.castShadow = Q.rim > 0; if (!Q.rim) rim.intensity = .3; rim.shadow.mapSize.set(Q.rim || 1, Q.rim || 1); rim.shadow.radius = 5; rim.shadow.bias = -.001; rim.shadow.normalBias = .12; Object.assign(rim.shadow.camera, { left: -18, right: 18, top: 20, bottom: -20, near: 10, far: 90 }); scene.add(rim); key.position.copy(KEY);

// ---------------------------------------------------------------- person
const pivot = new THREE.Group(), body = new THREE.Group(); pivot.position.y = -11; body.position.y = 11; pivot.add(body); scene.add(pivot);
let head, skin, eyes, brows, dress = null, skull, look = null; const tools = new ToolSet(), fx = new Fx(body); body.add(tools.root);
const towelTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = rng(5); g.fillStyle = '#777'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 2600; i++) { const v = 60 + r() * 190 | 0; g.fillStyle = `rgb(${v},${v},${v})`; const x = r() * 128, y = r() * 128; g.beginPath(); g.ellipse(x, y, 1.1, 2.1, r() * 3, 0, 7); g.fill(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; })();
const towel = color => new THREE.MeshPhysicalMaterial({ color, roughness: 1, bumpMap: towelTex, bumpScale: 3.2, sheen: .6, sheenRoughness: .7, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff'), .5), side: THREE.DoubleSide });

function setFace(l) {
  look = l; head.setIdentity(l.id); skin.setLook(l);
  if (dress) { body.remove(dress); dress.traverse(o => { if (o.geometry && !o.userData.keep) o.geometry.dispose(); }); }
  dress = new THREE.Group(); body.add(dress);
  const h = buildHair(head, l.style, l.hair, l.seed); skull = h.skull; dress.add(h.group);
  brows = new FacialHair(head, l); dress.add(brows.group);
  const e = buildEyes(head, l.iris); eyes = e; e.eyes.forEach(m => dress.add(m));
  const bandUp = V(0, 1, -.43), tris = head.subset((x, y, z) => Math.abs(bandP(x, y, z)) < 3.2 && !(Math.abs(x) > 7.6 && y < 4 && z > -2.2 && z < 2.2));
  const band = new THREE.Mesh(head.wrap({ center: V(0, 5.5, 0), up: bandUp, half: 1.42, thick: .42, lift: l.style === 'curly' ? .10 : .06, tris, fold: .05 }), towel(l.band)); band.castShadow = band.receiveShadow = true; dress.add(band);
  { // spa robe: collar roll plus a draped shell over the shoulders
    const mat = towel('#eef3f1'), shell = towel('#eef3f1'); shell.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aCanon;varying vec3 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC=aCanon;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC;').replace('#include <map_fragment>', 'if(vC.y+vC.z*.17>-12.9)discard;'); };
    let dy = 0, dz = 0, m = 0; for (let i = 0; i < 14062; i++) { const q = head.canon, y = q[i * 3 + 1]; if (Math.abs(y + 12.6 + q[i * 3 + 2] * .17) < .8) { dy += head.rest[i * 3 + 1] - y; dz += head.rest[i * 3 + 2] - q[i * 3 + 2]; m++; } } dy /= m || 1; dz /= m || 1;
    const sk = head.parts.skin, g = new THREE.BufferGeometry(), idx = [], cn = sk.geo.attributes.aCanon.array; for (let t = 0; t < sk.idx.length; t += 3) { let y = 0, z = 0; for (let k = 0; k < 3; k++) { y += cn[sk.idx[t + k] * 3 + 1] / 3; z += cn[sk.idx[t + k] * 3 + 2] / 3; } if (y < -12 - z * .17) idx.push(sk.idx[t], sk.idx[t + 1], sk.idx[t + 2]); }
    const P = sk.geo.attributes.position.array.slice(), N = sk.geo.attributes.normal.array; for (let i = 0; i < P.length; i++) P[i] += N[i] * .38; g.setAttribute('position', new THREE.BufferAttribute(P, 3)); const uv = new Float32Array(P.length / 3 * 2); for (let i = 0; i < uv.length / 2; i++) { uv[i * 2] = P[i * 3] * .8; uv[i * 2 + 1] = (P[i * 3 + 1] + P[i * 3 + 2]) * .6; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aCanon', new THREE.BufferAttribute(cn.slice(), 3)); g.setIndex(idx); g.computeVertexNormals(); const robe = new THREE.Mesh(g, shell); robe.receiveShadow = true; dress.add(robe);
    const nk = head.subset((x, y) => y < -8.8), c = new THREE.Mesh(head.wrap({ center: V(0, -12.6 + dy, .5 + dz), up: V(0, 1, .17), half: 1.25, thick: .95, lift: .12, tris: nk, fold: .10, rows: 14 }), mat); c.castShadow = c.receiveShadow = true; dress.add(c); }
  lastKey = ''; if (tools) tools.models.vacuum.g.visible = tools.kind === 'vacuum';
}

// ---------------------------------------------------------------- expression
const face = { blink: 0, nextBlink: 2, wince: 0, side: 0, smile: 0, sad: 0, brow: 0, puff: 0, gx: 0, gy: 0, tx: 0, ty: 0, nextLook: 1 }; let target = { wince: 0, side: 0, smile: .08, sad: 0, brow: 0 }, lastKey = '';
function animateFace(t, dt) {
  const f = face; for (const k in target) f[k] = damp(f[k], target[k], k === 'wince' ? 11 : 5, dt);
  f.nextBlink -= dt; if (f.nextBlink < 0) { f.nextBlink = 2.2 + Math.random() * 3.8; f.blinkT = 0; } if (f.blinkT !== undefined) { f.blinkT += dt; const b = f.blinkT / .24; f.blink = b < 1 ? Math.sin(Math.min(1, b * 1.15) * Math.PI) : 0; if (b >= 1) f.blinkT = undefined; }
  f.nextLook -= dt; if (f.nextLook < 0) { f.nextLook = .8 + Math.random() * 2.4; f.tx = (Math.random() - .5) * .16; f.ty = (Math.random() - .5) * .09; }
  let gx = f.tx, gy = f.ty; if (gaze) { gx = clamp(gaze.x * .55, -.42, .42) + f.tx * .25; gy = clamp(gaze.y * .25, -.2, .13) + f.ty * .25; } f.gx = damp(f.gx, gx, 16, dt); f.gy = damp(f.gy, gy, 16, dt);
  const L = clamp(f.wince * (1 + f.side * .8), 0, 1), R = clamp(f.wince * (1 - f.side * .8), 0, 1), br = Math.sin(t * 1.1) * .02, ld = Math.max(0, -f.gy) * .9;
  const w = { eyeBlink_L: clamp(Math.max(f.blink, L * .85) + ld * .5, 0, 1), eyeBlink_R: clamp(Math.max(f.blink, R * .85) + ld * .5, 0, 1), eyeSquint_L: L * .9 + f.smile * .35, eyeSquint_R: R * .9 + f.smile * .35, eyeWide_L: Math.max(0, f.brow) * .3, eyeWide_R: Math.max(0, f.brow) * .3, cheekSquint_L: L * .9 + f.smile * .5, cheekSquint_R: R * .9 + f.smile * .5, browDown_L: L * .85, browDown_R: R * .85, browInnerUp_L: f.sad * .7 + f.brow * .5, browInnerUp_R: f.sad * .7 + f.brow * .5, noseSneer_L: L * .55, noseSneer_R: R * .55, mouthStretch_L: L * .7, mouthStretch_R: R * .7, mouthSmile_L: f.smile, mouthSmile_R: f.smile * .93, mouthFrown_L: f.sad * .55 + L * .15, mouthFrown_R: f.sad * .55 + R * .15, jawOpen: f.wince * .07, mouthLeft: L > R ? (L - R) * .22 : 0, mouthRight: R > L ? (R - L) * .22 : 0, cheekPuff_L: br, cheekPuff_R: br };
  const k = Object.values(w).map(v => Math.round(v * 250)).join(); if (k !== lastKey) { lastKey = k; head.pose(w); brows.update(); }
  eyes.eyes.forEach((m, i) => m.rotation.set(-f.gy, f.gx + (i ? .025 : -.025), 0, 'YXZ')); eyes.uni.uGaze.value.set(Math.sin(f.gx), Math.sin(f.gy)); eyes.uni.uPupil.value = .33 + .015 * Math.sin(t * .7) + f.wince * .06;
  const a = calm ? 0 : 1; pivot.rotation.set((Math.sin(t * .9) * .006 + f.wince * .02) * a, (Math.sin(t * .37) * .014 - f.side * f.wince * .05) * a, (Math.sin(t * .53) * .008 - f.side * f.wince * .03) * a); pivot.position.y = -11 + Math.sin(t * 1.35) * .05 * a;
}
let gaze = null;

// ---------------------------------------------------------------- camera
const HOME = { yaw: 0, pitch: .03, dist: 66, at: V(0, 1.2, 0) }; const view = { yaw: .5, pitch: .05, dist: 78, at: HOME.at.clone(), sx: 0, sy: 0 }; const want = { yaw: 0, pitch: .03, dist: 66, at: HOME.at.clone(), sx: 0, sy: 0 };
let mode = 'loading', W = 1, H = 1; const free = { yaw: 0, pitch: .03, dist: 66 };
function fit() { return HOME.dist * Math.max(1, .74 / (W / H)); }
function updateCamera(dt, t) {
  const k = view.k ?? 4.5; for (const p of ['yaw', 'pitch', 'dist', 'sx', 'sy']) view[p] = damp(view[p], want[p], k, dt); view.at.lerp(want.at, 1 - Math.exp(-k * dt)); poseCamera(view);
}
function poseCamera(v) { const c = Math.cos(v.pitch); camera.position.set(Math.sin(v.yaw) * c, Math.sin(v.pitch), Math.cos(v.yaw) * c).multiplyScalar(v.dist).add(v.at); camera.lookAt(v.at); if (v.sx || v.sy) camera.setViewOffset(W, H, v.sx * W, v.sy * H, W, H); else camera.clearViewOffset(); camera.updateMatrixWorld(); }
function goHome() { want.yaw = free.yaw; want.pitch = free.pitch; want.dist = free.dist; want.at.copy(HOME.at); }
function focusOn(p, close = .36) { const n = p.nRest, q = p.rest; want.yaw = clamp(Math.atan2(n.x, n.z) * .85, -1.45, 1.45); want.pitch = clamp(Math.asin(clamp(n.y, -1, 1)) * .55, -.55, .6); want.dist = Math.max(free.dist * close, 15 + p.r * 14); want.at.copy(q); }
function resize() { W = innerWidth; H = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, Q.ratio)); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); free.dist = fit(); layout(); }
function layout() { const wide = W / H > 1; if (mode === 'setup') { want.sx = wide ? -.17 : 0; want.sy = wide ? 0 : .20; want.dist = fit() * (wide ? 1.02 : 1.28); } else { want.sx = 0; want.sy = wide ? .035 : .05; if (!held) goHome(); } }

// ---------------------------------------------------------------- pimples
let pimples = [], active = null, held = false, squeeze = 0, sqAx = V(1, 0, 0), tool = 'fingers', stats = {};
const zones = [[0, 6.6, 10.4, 3.6, 1.5, 3, 1.1], [3.9, -.3, 8.8, 2, 2.4, 3, 1.25], [0, 1, 12.4, 1.1, 2, 2, .7], [0, -6, 10.6, 1.9, 1.1, 2, 1.2], [4.6, -4.2, 7.6, 1.7, 1.7, 2.5, .8], [0, 4.7, 11, .8, .8, 2, .4]];
function allowed(x, y, z, nz) { const m = Math.abs(x); if (z < 3.4 || y > 8.3 || y < -8 || m > 7.2 || bandP(x, y, z) > -1.9) return 0; if (m > .6 && m < 5.4 && y > 2.2 && y < 6.75) return 0; if (m < 3.2 && y < -1.9 && y > -4.95) return 0; if (m < 1.9 && y < -.35 && y > -2.2 && z > 9.8) return 0; if (y < -6.6 && z < 8) return 0; let s = .06; for (const [cx, cy, cz, rx, ry, rz, w] of zones) s = Math.max(s, w * Math.exp(-(((m - cx) / rx) ** 2) - ((y - cy) / ry) ** 2 - ((z - cz) / rz) ** 2)); return s; }
function scatter(n, seed = Math.random() * 1e6 | 0) {
  const rand = rng(seed), T = head.parts.skin.tri, c = head.canon, r = head.rest, list = []; let sum = 0;
  for (let t = 0; t < T.length; t += 3) { const [a, b, d] = [0, 1, 2].map(k => V().fromArray(c, T[t + k] * 3)), g = a.clone().add(b).add(d).divideScalar(3), nn = b.sub(a).cross(d.sub(a)), ar = nn.length(); if (nn.z / ar < .12) continue; const w = allowed(g.x, g.y, g.z) * ar; if (w > 0) { sum += w; list.push([sum, t]); } }
  const out = []; let tries = 0; while (out.length < n && tries++ < 9000) { const q = rand() * sum; let lo = 0, hi = list.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; list[m][0] < q ? lo = m + 1 : hi = m; } const t = list[lo][1]; let u = rand(), v = rand(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const a = { tri: t, v: [T[t], T[t + 1], T[t + 2]], w: [1 - u - v, u, v] }, k = rand(), kind = k < .5 ? 'white' : k < .7 ? 'black' : k < .9 ? 'red' : 'cyst', sz = rand(), rad = { white: .30 + .2 * sz, black: .19 + .09 * sz, red: .32 + .2 * sz, cyst: .56 + .2 * sz }[kind], rest = head.at(a, r); if (out.some(p => p.rest.distanceTo(rest) < (p.r + rad) * 1.35 + .16)) continue;
    const nR = (() => { const [x, y, z] = a.v.map(i => V().fromArray(r, i * 3)); return y.sub(x).cross(z.sub(x)).normalize(); })();
    const p = { a, kind, r: rad, rest, nRest: nR, seed: rand(), press: 0, contents: 1, popped: false, done: false, wound: 0, blood: 0, patch: 0, care: 0, irritation: 0 }; p.h0 = { white: .30, black: .05, red: .34, cyst: .42 }[kind] * rad; p.red0 = { white: .72, black: .18, red: .95, cyst: 1.0 }[kind]; p.head0 = { white: .46, black: .42, red: 0, cyst: .26 }[kind] * rad; p.h = p.h0; p.red = p.red0; p.head = p.head0; out.push(p); }
  return out;
}
const pos = p => head.at(p.a), nor = p => head.normalAt(p.a);
const left = () => pimples.filter(p => !p.done).length;

function pickPimple(cx, cy, reach = 30) { // nearest pimple to the pointer that faces the camera
  let best = null, bd = 1e9; const q = V(), n = V(); for (const p of pimples) { if (p.done) continue; body.localToWorld(q.copy(pos(p))); n.copy(nor(p)).transformDirection(body.matrixWorld); if (n.dot(camera.position.clone().sub(q).normalize()) < .08) continue; const e = q.clone().project(camera), dx = (e.x * .5 + .5) * W - cx, dy = (.5 - e.y * .5) * H - cy, d = Math.hypot(dx, dy), rp = p.r / camera.position.distanceTo(q) * H * 2.35; if (d < Math.max(reach, rp * 1.5) && d < bd) { bd = d; best = p; } } return best; }
const ray = new THREE.Raycaster();
function skinHit(cx, cy) { ray.setFromCamera({ x: cx / W * 2 - 1, y: 1 - cy / H * 2 }, camera); const o = body.worldToLocal(ray.ray.origin.clone()), d = ray.ray.direction.clone().transformDirection(body.matrixWorld.clone().invert()); return head.hit(o, d); }

function begin(p) { if (held || !p || p.done) return; active = p; held = true; focusOn(p); const s = clamp(p.rest.x / 3.5, -1, 1); target.side = s; clearTimeout(homeTimer); $('#hint').classList.add('gone'); }
let homeTimer; function end(delay = 1100) { if (!held) return; held = false; target.wince = 0; clearTimeout(homeTimer); homeTimer = setTimeout(() => { if (mode === 'pop' && !held) { goHome(); } }, delay); }

let tick = 0;
function updatePimples(dt, t) {
  const down = V(0, -1, 0); const p = active;
  if (p) {
    const cfg = TOOLS[tool];
    if (held && !p.done) {
      if (!p.popped) { p.press = Math.min(1, p.press + dt * cfg.rate[p.kind] * (1 - p.r * .35)); target.wince = .12 + p.press * p.press * .75 * (tool === 'needle' ? .8 : 1); tick -= dt; if (tick < 0) { tick = .11; tool === 'vacuum' ? sfx.suck() : sfx.strain(p.press); } if (p.press >= 1) pop(p); }
      else { p.contents = Math.max(0, p.contents - dt * cfg.flow / (.75 + p.r * 2.6)); target.wince = .45 * p.contents + .1; tick -= dt; if (tick < 0) { tick = .13 + Math.random() * .1; tool === 'vacuum' ? sfx.suck() : sfx.squish(); if (p.kind !== 'black' && Math.random() < .5) fx.burst(pos(p), nor(p), 1, 5, .05, ['#e9dda2', '#d98f77']); } if (p.contents <= 0) finish(p); }
    } else if (!p.popped) p.press = Math.max(0, p.press - dt * 1.6);
    if (!held && p.press <= 0 && !p.popped) active = null;
  }
  for (const q of pimples) {
    if (q.popped) { const c = q.contents, sq = q === active && held ? 1 : 0; q.h = damp(q.h, q.h0 * (.16 + .75 * c), 9, dt); q.head = damp(q.head, 0, 14, dt); q.wound = damp(q.wound, 1 - q.care * .25, 6, dt); q.red = damp(q.red, clamp(q.red0 * .5 + .22 + q.irritation + sq * .2, 0, 1.15), 3, dt); if (q.done) { q.bt = (q.bt ?? 0) + dt; const b = q.kind === 'black' ? 0 : q.bt < 1 ? smoothstep(q.bt, .1, 1) * (.35 + .65 * q.seed) : (1 - smoothstep(q.bt, 3, 4.5)) * (.35 + .65 * q.seed); q.blood = b; } }
    else { const k = q.press * q.press, j = k * .06 * Math.sin(t * 55 + q.seed * 9); q.h = q.h0 * (1 + k * 1.15 + j) + (q.kind === 'black' ? k * .06 : 0); q.head = q.head0 * (1 + k * .5) + (q.head0 ? 0 : k * q.r * .45); q.red = q.red0 + k * .25; }
    if (q.rope) { const flowing = q === active && held && q.contents > 0; q.rope.step(dt, flowing ? (.9 + q.r * 2.4) * TOOLS[tool].flow : 0, porePos(q), nor(q), down); if (!q.rope.busy) q.rope = null; }
  }
  fx.update(dt, down); skin.setPimples(pimples);
  const sq = p && held ? (p.popped ? .75 : p.press) : 0; squeeze = damp(squeeze, sq, 14, dt); if (p) { const U = skin.u.uSq.value; const push = tool === 'extractor' || tool === 'needle' ? -1 : 1; U.set(p.rest.x, p.rest.y, p.rest.z, squeeze * push); skin.u.uSqAx.value.copy(sqAx); }
}
const porePos = p => pos(p).addScaledVector(nor(p), p.h * .8 + squeeze * (tool === 'extractor' || tool === 'needle' ? -.2 : .14));
function pop(p) {
  p.popped = true; p.press = 1; p.irritation = TOOLS[tool].irritate * (.6 + .8 * p.seed) * (TOOLS[tool].rate[p.kind] < .6 ? 1.5 : 1); stats.irr = (stats.irr || 0) + p.irritation; const big = p.kind === 'cyst' ? 1 : p.kind === 'red' ? .5 : .2, at = porePos(p), n = nor(p); sfx.pop(big);
  if (p.kind !== 'black') fx.burst(at, n, 10 + big * 26, 13 + big * 13, .055 + big * .05, ['#efe4ae', '#e6d68f', '#f3ecc9', p.kind === 'white' ? '#efe4ae' : '#b8332a']);
  const suck = tool === 'vacuum' ? n.clone().multiplyScalar(1.5) : null; p.rope = fx.rope(at, n, { white: .30, black: .24, red: .26, cyst: .27 }[p.kind] * p.r, { white: '#f6e3b4', black: '#d3b98a', red: '#efcf9f', cyst: '#efd08a' }[p.kind], suck);
  shake = calm ? 0 : .25 + big * .4; if (navigator.vibrate) navigator.vibrate(18 + big * 25);
}
let shake = 0;
function finish(p) { p.done = true; stats.n = (stats.n || 0) + 1; stats[tool] = (stats[tool] || 0) + 1; const r = p.rope; if (r) setTimeout(() => r.release(nor(p)), 260); sfx.done(); target.brow = .5; setTimeout(() => target.brow = 0, 700); count(); end(1000); if (!left()) setTimeout(allPopped, 1700); }
function count() { const n = left(); $('#count').textContent = n; $('#countlabel').textContent = n === 1 ? 'pimple left' : 'pimples left'; $('#bar').style.transform = `scaleX(${pimples.length ? 1 - n / pimples.length : 0})`; }

// ---------------------------------------------------------------- healing
const CARE = { cream: { name: 'Healing cream', hint: 'Rub cream over every red spot', done: 'cream' }, gel: { name: 'Aloe gel', hint: 'Smooth gel over every red spot', done: 'gel' }, patch: { name: 'Pimple patches', hint: 'Tap each red spot to cover it', done: 'patches' } }; let care = null, painting = false;
const uncared = () => pimples.filter(p => !p.care).length;
function allPopped() { if (mode !== 'pop') return; setMode('offer'); sfx.finale(); target.smile = .35; free.yaw = 0; free.pitch = .03; goHome(); }
function startCare(k) { care = k; setMode('care'); skin.u.uGel.value = k === 'gel' ? 1 : 0; tools.blob.material.color.set(k === 'gel' ? '#a9e6cf' : '#f6f3ec'); $('#hint').textContent = CARE[k].hint; $('#hint').classList.remove('gone'); careCount(); }
function careCount() { const n = uncared(); $('#count').textContent = n; $('#countlabel').textContent = n === 1 ? 'spot to treat' : 'spots to treat'; $('#bar').style.transform = `scaleX(${1 - n / pimples.length})`; if (!n && !careDone) { careDone = true; $('#hint').classList.add('gone'); setTimeout(() => heal(), 1300); } }
let careDone = false, ct = 0;
function applyCare(cx, cy) { if (careDone) return; if (care === 'patch') { let best = null, bd = 44; const q = V(); for (const p of pimples) { if (p.care) continue; body.localToWorld(q.copy(pos(p))); const n = nor(p).transformDirection(body.matrixWorld); if (n.dot(camera.position.clone().sub(q).normalize()) < .05) continue; const e = q.project(camera), d = Math.hypot((e.x * .5 + .5) * W - cx, (.5 - e.y * .5) * H - cy); if (d < bd) { bd = d; best = p; } } if (best) { best.care = 1; best.patching = true; sfx.stick(); careCount(); } return; }
  const h = skinHit(cx, cy); if (!h) return; const uv = skin.head.uvAt(h); if (uv[0] >= .5) return; const c = head.at(h, head.rest); skin.dab(uv[0], uv[1], 40); let ch = false; for (const p of pimples) if (!p.care && p.rest.distanceTo(c) < 1.15 + p.r * .4) { p.care = 1; ch = true; } if (performance.now() - ct > 120) { ct = performance.now(); sfx.cream(); } if (ch) careCount(); }

let healT = -1, before, after;
function heal() { if (mode === 'heal') return; setMode('heal'); healT = 0; free.yaw = 0; free.pitch = .03; goHome(); target.smile = .1; pimples.forEach(p => p.start = { red: p.red, wound: p.wound, h: p.h }); }
function updateHeal(dt) { const T = calm ? 3 : 6; healT += dt; const k = clamp(healT / T, 0, 1), days = 7; $('#day').textContent = 'Day ' + Math.min(days, 1 + Math.floor(k * days)); const ph = k * days * Math.PI * 2; if (!calm) { const s = Math.sin(ph / 1); key.position.set(KEY.x + 26 * Math.sin(ph), KEY.y + 6 * Math.cos(ph), KEY.z); const day = .72 + .28 * Math.cos(ph); key.intensity = 2.5 * day; scene.environmentIntensity = .62 * (.7 + .3 * Math.cos(ph)); }
  skin.u.uCream.value = 1 - smoothstep(k, .02, .34); for (const p of pimples) { const e = smoothstep(k, .08 + p.seed * .2, .72 + p.seed * .24), res = p.care ? .015 : .30 + p.irritation * .5; p.red = lerp(p.start.red, res, e); p.wound = lerp(p.start.wound, p.care ? 0 : .22, e); p.h = lerp(p.start.h, 0, e); p.blood = 0; if (p.patch) p.patch = 1 - smoothstep(k, .62, .74); }
  skin.setPimples(pimples); if (k >= 1) { healT = -1; key.position.copy(KEY); key.intensity = 2.5; scene.environmentIntensity = .62; target.smile = .55; setTimeout(showResult, 900); } }

// ---------------------------------------------------------------- before / after
function snap(expr) { const vis = tools.root.visible; tools.root.visible = false; const [w, h] = Q.snap, sW = W, sH = H; W = w; H = h; renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); const pr = pivot.rotation.clone(); pivot.rotation.set(0, 0, 0); lastKey = ''; head.pose(expr); brows.update(); eyes.eyes.forEach(m => m.rotation.set(0, 0, 0)); eyes.uni.uGaze.value.set(0, 0); poseCamera({ yaw: 0, pitch: .03, dist: 59, at: V(0, 1.6, 0), sx: 0, sy: 0 }); scene.updateMatrixWorld(true); renderer.render(scene, camera); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(canvas, 0, 0); pivot.rotation.copy(pr); W = sW; H = sH; tools.root.visible = vis; renderer.setPixelRatio(Math.min(devicePixelRatio, Q.ratio)); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); return c; }
function showResult() { after = snap({ mouthSmile_L: .5, mouthSmile_R: .47, cheekSquint_L: .3, cheekSquint_R: .3, eyeSquint_L: .12, eyeSquint_R: .12 }); $('#imgA').src = after.toDataURL('image/jpeg', .93); $('#imgB').src = before.toDataURL('image/jpeg', .93); const treated = pimples.every(p => p.care); $('#verdict').textContent = treated ? 'Clear skin' : 'Popped, but still marked'; const fav = Object.keys(TOOLS).sort((a, b) => (stats[b] || 0) - (stats[a] || 0))[0]; const irr = (stats.irr || 0) / pimples.length; $('#stats').innerHTML = [['Pimples popped', pimples.length], ['Favourite tool', TOOLS[fav].name], ['Skin irritation', irr < .2 ? 'Low' : irr < .36 ? 'Medium' : 'High'], ['Aftercare', care && treated ? CARE[care].name : 'Skipped']].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''); $('#tip').textContent = treated ? '' : 'Those marks would have faded with cream, gel or patches.'; setSplit(50); setMode('result'); sfx.finale(); }
function setSplit(v) { $('#compare').style.setProperty('--s', v + '%'); $('#split').value = v; }
function save() { const g = document.createElement('canvas'); g.width = 1920; g.height = 1290; const c = g.getContext('2d'); c.fillStyle = '#12302d'; c.fillRect(0, 0, 1920, 1290); c.drawImage(before, 0, 0, 960, 1200); c.drawImage(after, 960, 0, 960, 1200); c.fillStyle = '#fff'; c.font = '700 42px "Segoe UI",system-ui,sans-serif'; c.textAlign = 'center'; c.fillText('Before', 480, 1262); c.fillText('After', 1440, 1262); g.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'pimple-popper.jpg'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/jpeg', .92); }

// ---------------------------------------------------------------- flow
function setMode(m) { mode = m; document.body.dataset.mode = m; layout(); tools.root.visible = false; if (m === 'care') tools.use('cream'); if (m === 'pop') tools.use(tool); }
function start() { unlock(); stats = {}; care = null; careDone = false; active = null; held = false; fx.clear(); skin.clearCream(); skin.u.uCream.value = 1; pimples = scatter(+$('#amount').value); skin.setPimples(pimples); before = snap({ mouthFrown_L: .35, mouthFrown_R: .35, browInnerUp_L: .45, browInnerUp_R: .45 }); free.yaw = 0; free.pitch = .03; target = { wince: 0, side: 0, smile: 0, sad: .25, brow: 0 }; setMode('pop'); count(); selectTool('fingers'); $('#hint').textContent = 'Press and hold a pimple. Drag anywhere else to turn the head.'; $('#hint').classList.remove('gone'); }
function toSetup() { pimples = []; preview(); fx.clear(); skin.clearCream(); target = { wince: 0, side: 0, smile: .08, sad: 0, brow: 0 }; setMode('setup'); want.yaw = -.22; want.pitch = .03; want.at.copy(HOME.at); }
function preview() { const n = +$('#amount').value; $('#amountout').textContent = n + (n < 10 ? ', a few' : n < 20 ? ', a bad week' : n < 31 ? ', a full breakout' : ', wall to wall'); pimples = scatter(n, 1234 + (look?.seed | 0)); skin.setPimples(pimples); }
function selectTool(k) { tool = k; if (mode === 'pop') tools.use(k); document.querySelectorAll('#dock [data-tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === k)); if (mode === 'pop' && stats.n) { $('#hint').textContent = TOOLS[k].hint; $('#hint').classList.remove('gone'); clearTimeout(selectTool.t); selectTool.t = setTimeout(() => $('#hint').classList.add('gone'), 2200); } }
function nextSpot() { const list = pimples.filter(p => mode === 'care' ? !p.care : !p.done); if (!list.length) return null; const p = list.sort((a, b) => Math.abs(Math.atan2(a.nRest.x, a.nRest.z) - want.yaw) - Math.abs(Math.atan2(b.nRest.x, b.nRest.z) - want.yaw))[0]; clearTimeout(homeTimer); focusOn(p, .5); return p; }

// ---------------------------------------------------------------- input
const ptr = { x: -1, y: -1, on: false, type: 'mouse' }; let drag = null; const touches = new Map(); let pinch = 0;
canvas.addEventListener('pointerdown', e => { unlock(); canvas.setPointerCapture(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]); ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = true; ptr.type = e.pointerType;
  if (touches.size === 2) { end(0); painting = false; drag = null; const [a, b] = [...touches.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); return; }
  if (mode === 'pop' && e.button === 0) { const p = pickPimple(e.clientX, e.clientY, e.pointerType === 'touch' ? 38 : 26); if (p) { begin(p); return; } }
  if (mode === 'care' && e.button === 0 && skinHit(e.clientX, e.clientY)) { painting = care !== 'patch'; applyCare(e.clientX, e.clientY); if (painting) return; }
  drag = [e.clientX, e.clientY]; });
canvas.addEventListener('pointermove', e => { const px = ptr.x, py = ptr.y; ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = true; ptr.type = e.pointerType; if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom(pinch / d); pinch = d; free.yaw = want.yaw = clamp(want.yaw - (e.clientX - px) / W * 1.6, -1.5, 1.5); return; }
  if (painting) { const n = Math.ceil(Math.hypot(e.clientX - px, e.clientY - py) / 14); for (let i = 1; i <= n; i++) applyCare(lerp(px, e.clientX, i / n), lerp(py, e.clientY, i / n)); }
  if (drag && ['pop', 'care', 'setup'].includes(mode)) { clearTimeout(homeTimer); want.yaw = clamp(want.yaw - (e.clientX - drag[0]) * .0062, -1.5, 1.5); want.pitch = clamp(want.pitch + (e.clientY - drag[1]) * .004, -.6, .65); free.yaw = want.yaw; free.pitch = want.pitch; drag = [e.clientX, e.clientY]; } });
const up = e => { touches.delete(e.pointerId); painting = false; drag = null; if (held) end(); if (e.pointerType !== 'mouse') ptr.on = false; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { if (!touches.size) ptr.on = false; }); canvas.addEventListener('contextmenu', e => e.preventDefault());
function zoom(f) { if (!['pop', 'care'].includes(mode) || held) return; clearTimeout(homeTimer); free.dist = clamp(want.dist * f, 22, fit() * 1.25); if (want.at.distanceTo(HOME.at) > 1 && f > 1) want.at.lerp(HOME.at, .15); want.dist = free.dist; } canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .0011)); }, { passive: false });
addEventListener('keydown', e => { if (e.target.matches?.('input')) return; const keys = Object.keys(TOOLS); if (mode === 'pop' && keys[+e.key - 1]) selectTool(keys[+e.key - 1]); if (e.key.toLowerCase() === 'n' && (mode === 'pop' || mode === 'care')) kb = nextSpot(); if (e.code === 'Space' && !e.repeat && !e.target.matches?.('button')) { e.preventDefault(); if (mode === 'pop') { if (!kb || kb.done) kb = nextSpot(); begin(kb); } else if (mode === 'care') { const p = kb && !kb.care ? kb : nextSpot(); if (p) { p.care = 1; if (care === 'patch') { p.patching = true; sfx.stick(); } else { const uv = head.uvAt(p.a); for (let i = 0; i < 6; i++) skin.dab(uv[0], uv[1], 46); sfx.cream(); } careCount(); kb = nextSpot(); } } } if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && ['pop', 'care', 'setup'].includes(mode)) { free.yaw = want.yaw = clamp(want.yaw + (e.key === 'ArrowLeft' ? -.3 : .3), -1.5, 1.5); } }); addEventListener('keyup', e => { if (e.code === 'Space') end(); }); let kb = null; addEventListener('blur', () => end(0));

function updateTool(dt, t) {
  const right = V(1, 0, 0).applyQuaternion(camera.quaternion).transformDirection(body.matrixWorld.clone().invert()); let show = false; document.body.classList.toggle('tooling', false);
  if (mode === 'pop') { const hov = !held && ptr.on && ptr.type === 'mouse' && !drag ? pickPimple(ptr.x, ptr.y) : null, p = held ? active : hov; canvas.style.cursor = held ? 'none' : hov ? 'none' : drag ? 'grabbing' : 'grab'; if (p) { show = true; const n = nor(p), sq = held ? squeeze : 0; if (held) { sqAx.copy(right).addScaledVector(n, -right.dot(n)).normalize(); } tools.lift = damp(tools.lift ?? 1.2, held ? 0 : .8 + p.r * .5, held ? 13 : 9, dt); const push = tool === 'extractor' || tool === 'needle' ? -.2 : .1; const pr = held ? (p.popped ? lerp(1, .8, .5 + .5 * Math.sin(t * 5)) : p.press) : 0; tools.place(pos(p).addScaledVector(n, push * sq + (tool === 'needle' ? p.h * .8 : 0) + (tool === 'tweezers' ? p.h * .6 : 0)), n, right, p.r, pr, tools.lift, held && p.press > .5 && !p.popped ? Math.sin(t * 48) * .012 * p.press : 0); } else tools.lift = 1.4; gaze = null; if (ptr.on && ptr.type === 'mouse') gaze = { x: ptr.x / W * 2 - 1, y: 1 - ptr.y / H * 2 }; if (held) { const e = body.localToWorld(pos(active)); gaze = { x: clamp(e.x / 7, -1, 1), y: clamp((e.y - 3.5) / 7, -1, 1) }; } }
  else if (mode === 'care') { canvas.style.cursor = 'grab'; if (ptr.on && care !== 'patch' && !drag && !careDone) { const h = skinHit(ptr.x, ptr.y); if (h) { canvas.style.cursor = 'none'; show = true; tools.lift = damp(tools.lift ?? 1, painting ? 0 : .7, 14, dt); tools.place(head.at(h), head.normalAt(h), right, .3, 0, tools.lift); } } gaze = ptr.on ? { x: ptr.x / W * 2 - 1, y: 1 - ptr.y / H * 2 } : null; }
  else { gaze = mode === 'setup' && ptr.on ? { x: (ptr.x / W * 2 - 1) - .3, y: 1 - ptr.y / H * 2 } : null; canvas.style.cursor = mode === 'setup' ? 'grab' : 'default'; }
  tools.root.visible = show;
}

// ---------------------------------------------------------------- loop
let last = 0, slow = 0, frames = 0; const step = (t, dt) => { animateFace(t, dt); scene.updateMatrixWorld(); if (mode !== 'heal' && mode !== 'result') updatePimples(dt, t); for (const p of pimples) if (p.patching) { p.patch = Math.min(1, p.patch + dt * 5); if (p.patch >= 1) p.patching = false; } if (healT >= 0 && mode === 'heal') updateHeal(dt); updateCamera(dt, t); if (shake > .002) { camera.position.x += Math.sin(t * 90) * shake * .12; camera.position.y += Math.cos(t * 77) * shake * .12; camera.updateMatrixWorld(); shake *= Math.exp(-dt * 11); } updateTool(dt, t); };
function frame(ms) { const t = ms / 1000, dt = Math.min(.05, t - last || .016); last = t; if (mode !== 'result') { step(t, dt); renderer.render(scene, camera); if (++frames > 60 && frames < 400) { slow = slow * .95 + dt * .05; if (frames === 399 && slow > .034) { renderer.setPixelRatio(1); renderer.setSize(W, H, false); key.shadow.mapSize.set(Math.min(1024, Q.key), Math.min(1024, Q.key)); key.shadow.map?.dispose(); key.shadow.map = null; } } } requestAnimationFrame(frame); }

async function boot() {
  try { head = await HeadModel.load('assets/', p => $('#loadbar').style.transform = `scaleX(${p})`); } catch (e) { $('#loadmsg').textContent = location.protocol === 'file:' ? 'Open this through a web server or GitHub Pages. Browsers block 3D files opened straight from disk.' : 'The face could not load. Check your connection and refresh.'; throw e; }
  await new Promise(r => setTimeout(r, 30)); skin = new Skin(renderer, head); body.add(skin.mesh);
  const mouth = new THREE.MeshPhysicalMaterial({ color: '#a8443f', roughness: .45, vertexColors: true }), ivory = new THREE.MeshPhysicalMaterial({ color: '#d9cfba', roughness: .4, vertexColors: true }); for (const [k, m] of [['gums', mouth], ['teeth', ivory]]) { const ao = head.parts[k].geo.attributes.aAO.array, vc = new Float32Array(ao.length * 3); ao.forEach((a, i) => vc.fill(Math.max(.35, Math.sqrt(a)), i * 3, i * 3 + 3)); head.parts[k].geo.setAttribute('color', new THREE.BufferAttribute(vc, 3)); const o = new THREE.Mesh(head.parts[k].geo, m); o.receiveShadow = true; body.add(o); }
  const row = $('#faces'); FACES.forEach((f, i) => { const b = document.createElement('button'); b.className = 'face'; b.type = 'button'; b.setAttribute('role', 'radio'); b.innerHTML = `<img src="assets/face-${i}.jpg" alt="" width="120" height="150"><span>${f.name}</span>`; b.onclick = () => choose(i); row.append(b); }); const sb = document.createElement('button'); sb.type = 'button'; sb.className = 'face any'; sb.setAttribute('role', 'radio'); sb.innerHTML = '<i aria-hidden="true">?</i><span>Surprise me</span>'; sb.onclick = () => choose(-1); row.append(sb);
  resize(); addEventListener('resize', resize); choose(0, true); toSetup(); Object.assign(view, { yaw: .55, dist: want.dist * 1.15, sx: want.sx, sy: want.sy }); requestAnimationFrame(frame);
}
function choose(i, quiet) { document.querySelectorAll('.face').forEach((b, k) => { const on = k === (i < 0 ? FACES.length : i); b.setAttribute('aria-checked', on); }); setFace(i < 0 ? randomFace() : FACES[i]); preview(); if (!quiet) { unlock(); sfx.tap(); } }

const ICON = { fingers: '<path d="M3 5c4 1 7 3 8 7M21 5c-4 1-7 3-8 7M3 11c3 .5 5 1.500 6 4M21 11c-3 .5-5 1.500-6 4"/><circle cx="12" cy="18" r="2.200"/>', extractor: '<ellipse cx="6.500" cy="17.500" rx="3" ry="3.500" transform="rotate(40 6.500 17.500)"/><path d="M9 15 20 4M14 8l2 2"/>', needle: '<path d="m4 20 7-7M10 11l3 3 7-7-3-3z"/>', tweezers: '<path d="M5 20c1-6 5-12 14-16M5 20c6-1 12-5 14-16"/>', vacuum: '<path d="M5 19l3-6 3 3zM8 13l7-9 5 5-9 7"/>' };
Object.entries(TOOLS).forEach(([k, v], i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.tool = k; b.title = `${v.name} (${i + 1})`; b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg><span>${v.name}</span>`; b.onclick = () => { unlock(); sfx.tap(); selectTool(k); }; $('#dock').append(b); });
$('#amount').addEventListener('input', preview); $('#start').onclick = start; $('#next').onclick = () => { kb = nextSpot(); }; $('#again').onclick = toSetup; $('#same').onclick = () => { toSetup(); start(); }; $('#save').onclick = save; $('#quit').onclick = toSetup; $('#split').addEventListener('input', e => setSplit(e.target.value)); document.querySelectorAll('[data-care]').forEach(b => b.onclick = () => { sfx.tap(); b.dataset.care === 'skip' ? heal() : startCare(b.dataset.care); }); $('#mute').onclick = () => { sound.on = !sound.on; $('#mute').setAttribute('aria-pressed', !sound.on); $('#mute').textContent = sound.on ? 'Sound on' : 'Sound off'; };
boot();
// hooks used by the automated play-through
if (location.hostname === 'localhost') window.__pp = { level, Q, THREE, scene, camera, renderer, view, want, FACES, setFace, start, begin, end, selectTool, startCare, heal, snap, scatter, step, get head() { return head; }, get skin() { return skin; }, get mode() { return mode; }, get pimples() { return pimples; }, get target() { return target; }, face, render: () => renderer.render(scene, camera), poseCamera, choose, tools, preview };
