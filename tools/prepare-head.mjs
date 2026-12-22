// Packs USC-ICT ICT-FaceKit .obj files into assets/head.bin + head.json.
// Only needed to rebuild the asset:  node tools/prepare-head.mjs <folder with FaceXModel objs>
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const src = process.argv[2];
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets');
const N_ID = 20;
const EXPR = ['browDown_L','browDown_R','browInnerUp_L','browInnerUp_R','cheekPuff_L','cheekPuff_R','cheekSquint_L','cheekSquint_R','eyeBlink_L','eyeBlink_R','eyeSquint_L','eyeSquint_R','eyeWide_L','eyeWide_R','jawOpen','mouthFrown_L','mouthFrown_R','mouthSmile_L','mouthSmile_R','mouthStretch_L','mouthStretch_R','mouthLeft','mouthRight','noseSneer_L','noseSneer_R'];
const read = n => fs.readFileSync(path.join(src, n + '.obj'), 'utf8').split('\n');
const verts = lines => { const a = []; for (const l of lines) if (l.startsWith('v ')) { const p = l.split(/\s+/); a.push(+p[1], +p[2], +p[3]); } return Float32Array.from(a); };

const lines = read('generic_neutral_mesh');
const V = verts(lines), vt = [], groups = {}; let mat;
for (const l of lines) {
  const p = l.trim().split(/\s+/);
  if (p[0] === 'vt') vt.push([+p[1], +p[2]]);
  else if (p[0] === 'usemtl') mat = p[1];
  else if (p[0] === 'f') (groups[mat] ??= []).push(p.slice(1).map(c => c.split('/').map(x => x - 1)));
}
// keep everything but the eyeballs, which the game models itself
const keep = i => i < 21451 || i > 24590;
const remap = new Int32Array(V.length / 3).fill(-1); let n = 0; const order = [];
for (let i = 0; i < V.length / 3; i++) if (keep(i)) { remap[i] = n++; order.push(i); }

const PARTS = { skin: ['M_Face', 'M_BackHead'], gums: ['M_GumsTongue'], teeth: ['M_Teeth'], lashes: ['M_EyeLashes'], tear: ['M_LacrimalFluid'], occ: ['M_EyeOcclusion'] };
const chunks = []; let off = 0; const meta = { count: n, parts: {}, ids: [], expr: {} };
const put = arr => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const pad = (4 - b.length % 4) % 4; const r = [off, arr.length]; chunks.push(b, Buffer.alloc(pad)); off += b.length + pad; return r; };
const pos = new Float32Array(n * 3); order.forEach((o, i) => { for (let k = 0; k < 3; k++) pos[i * 3 + k] = V[o * 3 + k]; });
meta.pos = put(pos);
const tris = {};
for (const k in PARTS) {
  const map = new Map(), sv = [], uv = [], idx = [];
  for (const m of PARTS[k]) for (const f of groups[m]) {
    const c = f.map(([v, t]) => { const key = v + '/' + t; if (!map.has(key)) { map.set(key, sv.length); sv.push(remap[v]); let u = vt[t][0]; uv.push(k === 'skin' ? u / 2 : u % 1, vt[t][1]); } return map.get(key); });
    for (let i = 2; i < c.length; i++) idx.push(c[0], c[i - 1], c[i]);
  }
  meta.parts[k] = { src: put(Uint16Array.from(sv)), uv: put(Float32Array.from(uv)), idx: put(Uint16Array.from(idx)) };
  tris[k] = idx.map(i => sv[i]);
}
// ---------- ambient occlusion on the neutral head
{
  const T = [...tris.skin, ...tris.gums, ...tris.teeth], nt = T.length / 3;
  const P = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  const A = new Float64Array(nt * 9), C = new Float64Array(nt * 3), nor = new Float64Array(n * 3);
  const sub = (a, b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]], cr = (a, b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  for (let t = 0; t < nt; t++) { const q = [0,1,2].map(k => P(T[t*3+k])); const g = cr(sub(q[1],q[0]), sub(q[2],q[0]));
    q.forEach((p, k) => p.forEach((x, j) => { A[t*9+k*3+j] = x; C[t*3+j] += x/3; nor[T[t*3+k]*3+j] += g[j]; })); }
  const ids = Uint32Array.from({ length: nt }, (_, i) => i), nodes = [];
  const build = (s, e) => { const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]; for (let i=s;i<e;i++) for (let k=0;k<9;k++){const x=A[ids[i]*9+k],j=k%3; if(x<lo[j])lo[j]=x; if(x>hi[j])hi[j]=x;}
    const id = nodes.length, nd = { lo, hi, s, e, l: -1, r: -1 }; nodes.push(nd);
    if (e - s > 6) { const ax = [0,1,2].sort((a,b)=>(hi[b]-lo[b])-(hi[a]-lo[a]))[0]; ids.subarray(s,e).sort((a,b)=>C[a*3+ax]-C[b*3+ax]); const m=(s+e)>>1; nd.l=build(s,m); nd.r=build(m,e);} return id; };
  build(0, nt);
  const MAX = 7, st = new Int32Array(64);
  const cast = (o, d) => { let best = MAX, sp = 0; st[sp++] = 0; const iv = [1/d[0],1/d[1],1/d[2]];
    while (sp) { const nd = nodes[st[--sp]]; let a = 0, b = best; for (let k=0;k<3;k++){ let x=(nd.lo[k]-o[k])*iv[k], y=(nd.hi[k]-o[k])*iv[k]; if(x>y){const z=x;x=y;y=z;} if(x>a)a=x; if(y<b)b=y; } if (a > b) continue;
      if (nd.l >= 0) { st[sp++] = nd.l; st[sp++] = nd.r; continue; }
      for (let i=nd.s;i<nd.e;i++){ const q=ids[i]*9, e1x=A[q+3]-A[q],e1y=A[q+4]-A[q+1],e1z=A[q+5]-A[q+2],e2x=A[q+6]-A[q],e2y=A[q+7]-A[q+1],e2z=A[q+8]-A[q+2];
        const px=d[1]*e2z-d[2]*e2y,py=d[2]*e2x-d[0]*e2z,pz=d[0]*e2y-d[1]*e2x,det=e1x*px+e1y*py+e1z*pz; if(Math.abs(det)<1e-12)continue; const f=1/det,sx=o[0]-A[q],sy=o[1]-A[q+1],sz=o[2]-A[q+2],u=(sx*px+sy*py+sz*pz)*f; if(u<0||u>1)continue;
        const qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x,v=(d[0]*qx+d[1]*qy+d[2]*qz)*f; if(v<0||u+v>1)continue; const t=(e2x*qx+e2y*qy+e2z*qz)*f; if(t>1e-4&&t<best)best=t; } }
    return best; };
  const ao = new Uint8Array(n).fill(255), R = 72;
  for (let i = 0; i < n; i++) { let nn=[nor[i*3],nor[i*3+1],nor[i*3+2]]; const l=Math.hypot(...nn); if(!l) continue; nn=nn.map(x=>x/l);
    const h=Math.abs(nn[1])<.9?[0,1,0]:[1,0,0]; let t=cr(h,nn); const tl=Math.hypot(...t); t=t.map(x=>x/tl); const b=cr(nn,t), o=P(i).map((x,k)=>x+nn[k]*.03); let s=0;
    for (let r=0;r<R;r++){ const u=(r+.5)/R, ph=r*2.399963+i*1.7, sr=Math.sqrt(u), cz=Math.sqrt(1-u), x=Math.cos(ph)*sr, y=Math.sin(ph)*sr; const h=cast(o,[0,1,2].map(k=>t[k]*x+b[k]*y+nn[k]*cz)); s+=h>=MAX?1:.6*(h/MAX); }
    ao[i]=Math.round(255*s/R); }
  meta.ao = put(ao);
}
// ---------- eyeballs: sphere fit on the back of each sclera
const eyeIdx = [[21451, 22220], [23021, 23790]];
const fit = P => eyeIdx.map(([a, b]) => { // linear least squares sphere
  let zmid = 0; for (let i=a;i<=b;i++) zmid += V[i*3+2]; zmid/=b-a+1;
  const M = Array.from({length:4},()=>new Float64Array(5));
  for (let i=a;i<=b;i++) if (V[i*3+2] < zmid + .6) { const p=[P[i*3],P[i*3+1],P[i*3+2]], r=[...p.map(x=>2*x),1], y=p[0]**2+p[1]**2+p[2]**2; for(let j=0;j<4;j++){for(let k=0;k<4;k++)M[j][k]+=r[j]*r[k];M[j][4]+=r[j]*y;} }
  for(let c=0;c<4;c++){let p=c;for(let r=c+1;r<4;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;[M[c],M[p]]=[M[p],M[c]];for(let r=0;r<4;r++)if(r!==c){const f=M[r][c]/M[c][c];for(let k=c;k<5;k++)M[r][k]-=f*M[c][k];}}
  const c=[0,1,2].map(j=>M[j][4]/M[j][j]), w=M[3][4]/M[3][3]; return [...c, Math.sqrt(w+c[0]**2+c[1]**2+c[2]**2)]; });
meta.eyes = fit(V);
if (process.argv[3]) { const [c] = [meta.eyes[0]]; const prof = {}; for (let i=21451;i<=22220;i++){const d=[0,1,2].map(k=>V[i*3+k]-c[k]);const r=Math.hypot(...d),a=Math.round(Math.acos(d[2]/r)*57.3/5)*5;(prof[a]??=[]).push(r);} console.log('eye',meta.eyes,Object.entries(prof).map(([a,r])=>a+':'+(r.reduce((x,y)=>x+y)/r.length).toFixed(3)).join(' ')); }
const quant = (d) => { let m=0; for(const x of d) m=Math.max(m,Math.abs(x)); return [m/32767, Int16Array.from(d,x=>Math.round(x/m*32767))]; };
for (let k = 0; k < N_ID; k++) {
  const W = verts(read('identity' + String(k).padStart(3, '0'))); const d = new Float32Array(n * 3); let rms=0;
  order.forEach((o, i) => { for (let j=0;j<3;j++) {d[i*3+j] = W[o*3+j]-V[o*3+j]; rms+=d[i*3+j]**2;} });
  const [s, q] = quant(d); const e = fit(W);
  meta.ids.push({ s, d: put(q), eyes: e.map((x, i) => x.map((y, j) => y - meta.eyes[i][j])) });
  if (process.argv[3]) console.log('id', k, 'rms', Math.sqrt(rms/n).toFixed(3), 'max', (s*32767).toFixed(2));
}
for (const name of EXPR) {
  const W = verts(read(name)), idx = [], d = [];
  order.forEach((o, i) => { const x=W[o*3]-V[o*3],y=W[o*3+1]-V[o*3+1],z=W[o*3+2]-V[o*3+2]; if (x*x+y*y+z*z > 1e-6) { idx.push(i); d.push(x,y,z); } });
  const [s, q] = quant(d); meta.expr[name] = { s, i: put(Uint16Array.from(idx)), d: put(q) };
}
fs.writeFileSync(path.join(out, 'head.bin'), Buffer.concat(chunks)); fs.writeFileSync(path.join(out, 'head.json'), JSON.stringify(meta));
console.log('wrote', (off / 1e6).toFixed(2), 'MB,', n, 'vertices');
