// Makes site/robot.json from the Apptronik Apollo description (Apache 2.0, see LICENSES.md): the robot's parts, much
// lighter than the originals, and its real joints with their limits. Get the originals with fetch.sh first.
//   node robot.mjs [--info]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { MeshoptSimplifier as S } from 'meshoptimizer';
import { MeshBVH } from 'three-mesh-bvh';
const here = path.dirname(fileURLToPath(import.meta.url)),
  SRC = process.env.APOLLO || path.join(here, '../source/menagerie/apptronik_apollo'),
  OUT = process.env.OFFICE_SITE || path.join(here, '../../site'),
  info = process.argv.includes('--info'),
  V = THREE.Vector3;
await S.ready;

// ---- the description: a tree of links with joints and parts
const xml = fs.readFileSync(path.join(SRC, 'apptronik_apollo.xml'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const nums = (s, d) => (s ? s.trim().split(/\s+/).map(Number) : d),
  files = {},
  links = [],
  parts = [];
const quat = (q) => new THREE.Quaternion(q[1], q[2], q[3], q[0]).normalize();
{
  const stack = [];
  let link = null,
    frame = null;
  for (const m of xml.matchAll(/<(\/?)([\w-]+)((?:\s+[\w-]+="[^"]*")*)\s*(\/?)>/g)) {
    const [, end, tag, at, self] = m,
      a = Object.fromEntries([...at.matchAll(/([\w-]+)="([^"]*)"/g)].map((x) => [x[1], x[2]]));
    if (tag === 'mesh' && a.file) files[a.file.split('/').pop().replace(/\.stl$/i, '')] = a.file;
    if (tag === 'body') {
      if (end) link = stack.pop();
      else {
        stack.push(link);
        const l = { name: a.name, parent: link?.name ?? null, p: nums(a.pos, [0, 0, 0]), q: quat(nums(a.quat, [1, 0, 0, 0])).toArray() };
        links.push(l);
        link = l;
        if (self) link = stack.pop();
      }
    }
    if (tag === 'joint' && link && a.range && a.name) Object.assign(link, { joint: a.name, axis: nums(a.axis), range: nums(a.range) });
    if (tag === 'frame') frame = end ? null : { p: nums(a.pos, [0, 0, 0]) };
    if (tag === 'geom' && a.mesh)
      parts.push({ link: link.name, mesh: a.mesh, light: a.class === 'visual_light', p: frame?.p || nums(a.pos, [0, 0, 0]), q: quat(nums(a.quat, [1, 0, 0, 0])), tip: !!frame });
  }
}
// fingers get two joints each, which the description leaves out: they close around the x axis of the hand
for (const s of ['l', 'r']) {
  const hand = s + '_wrist_pitch_link',
    F = parts.filter((p) => p.link === hand && /^idx-F/.test(p.mesh));
  const at = F.map((p) => [...p.p]);
  F.forEach((p, i) => {
    const k = i >> 1,
      base = at[k * 2],
      name = `${s}_finger${k}${p.tip ? 'b' : 'a'}`,
      o = p.tip ? p.p.map((v, j) => v - base[j]) : p.p;
    links.push({ name, parent: p.tip ? `${s}_finger${k}a` : hand, p: o, q: [0, 0, 0, 1], joint: name, axis: [s === 'l' ? -1 : 1, 0, 0], range: [0, 1.6] });
    p.link = name;
    p.p = [0, 0, 0];
  });
  const T = parts.filter((p) => p.link === hand && /^thumb/.test(p.mesh)),
    b = T[0].p;
  links.push({ name: s + '_thumb', parent: hand, p: b, q: [0, 0, 0, 1], joint: s + '_thumb', axis: [0, 0, s === 'l' ? 1 : -1], range: [-0.5, 1.6] });
  for (const p of T) {
    p.link = s + '_thumb';
    p.p = p.p.map((v, j) => v - b[j]);
  }
}
const used = links.filter((l) => l.joint || parts.some((p) => p.link === l.name) || links.some((c) => c.parent === l.name));

// ---- parts: weld, split into pieces, lighten
function stl(name) {
  const b = fs.readFileSync(path.join(SRC, 'assets', files[name])),
    n = b.readUInt32LE(80),
    P = [],
    I = [],
    seen = new Map();
  for (let i = 0; i < n; i++) {
    const t = [];
    for (let k = 0; k < 3; k++) {
      const o = 84 + i * 50 + 12 + k * 12,
        v = [b.readFloatLE(o), b.readFloatLE(o + 4), b.readFloatLE(o + 8)],
        key = v.map((x) => Math.round(x * 2e4)).join();
      let j = seen.get(key);
      if (j === undefined) {
        seen.set(key, (j = P.length / 3));
        P.push(...v);
      }
      t.push(j);
    }
    if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) I.push(...t);
  }
  return { P: new Float32Array(P), I: new Uint32Array(I) };
}
function pieces({ P, I }) {
  const up = Uint32Array.from({ length: P.length / 3 }, (_, i) => i),
    f = (i) => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    };
  for (let i = 0; i < I.length; i += 3) {
    up[f(I[i])] = f(I[i + 1]);
    up[f(I[i + 1])] = f(I[i + 2]);
  }
  const by = new Map();
  for (let i = 0; i < I.length; i += 3) {
    const k = f(I[i]);
    (by.get(k) || by.set(k, []).get(k)).push(I[i], I[i + 1], I[i + 2]);
  }
  return [...by.values()].map((L) => {
    const b = new THREE.Box3();
    for (const i of L) b.expandByPoint(new V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
    return { I: new Uint32Array(L), box: b, d: b.getSize(new V()).length(), s: b.getSize(new V()), c: b.getCenter(new V()) };
  });
}
if (info) {
  for (const n of new Set(parts.map((p) => p.mesh))) {
    const g = stl(n),
      L = pieces(g).sort((a, b) => b.d - a.d);
    console.log(n, parts.find((p) => p.mesh === n).light ? 'light' : 'dark', 'tris', g.I.length / 3, 'pieces', L.length);
    for (const c of L.slice(0, 7)) console.log('   ', c.I.length / 3, 'size', c.s.toArray().map((x) => x.toFixed(3)).join(' '), 'at', c.c.toArray().map((x) => x.toFixed(3)).join(' '));
  }
  process.exit();
}

// surfaces: white covers, graphite machinery, bare metal, the dark face
function surface(part, c, i) {
  if (part.mesh === 'afh_2_1_link') return c.c.x > 0.13 && c.s.z > 0.1 ? 'visor' : i === 0 ? 'shell' : 'dark';
  if (/^(idx|thumb|FB_palm)/.test(part.mesh)) return 'dark';
  if (/foot/.test(part.mesh)) return c.d > 0.2 ? 'dark' : 'metal';
  if (part.light) {
    if (/torso_link/.test(part.mesh) && c.c.x < -0.07 && c.s.y < 0.3) return 'dark';
    return c.d > (/wrist_roll/.test(part.mesh) ? 0.2 : 0.26) ? 'shell' : c.d > 0.12 ? 'dark' : 'metal';
  }
  return c.d > 0.06 ? 'dark' : 'metal';
}
const KEEP = 0.034, // pieces smaller than this are screws and pins
  ERR = 0.003, // how far the lighter surface may be from the original, in metres
  bins = new Map();
for (const part of parts) {
  const g = stl(part.mesh),
    m = new THREE.Matrix4().compose(new V(...part.p), part.q, new V(1, 1, 1));
  pieces(g)
    .sort((a, b) => b.d - a.d)
    .forEach((c, i) => {
      if (c.d < KEEP) return;
      const err = part.mesh.startsWith('idx') || part.mesh.startsWith('thumb') ? 0.0002 : (part.mesh === 'afh_2_1_link' ? 0.0007 : ERR) * Math.min(1, c.d / 0.2),
        [I] = S.simplify(c.I, g.P, 3, 0, err, ['ErrorAbsolute']),
        k = part.link + '|' + surface(part, c, i),
        b = bins.get(k) || bins.set(k, { link: part.link, mat: k.split('|')[1], T: [] }).get(k),
        v = new V();
      for (const j of I) b.T.push(...v.set(g.P[j * 3], g.P[j * 3 + 1], g.P[j * 3 + 2]).applyMatrix4(m));
    });
}
// ---- how much of the room each point sees past its own link; what sees nothing is inside and goes
const DIR = Array.from({ length: 48 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 48,
    r = Math.sqrt(1 - y * y),
    a = i * 2.399963;
  return new V(Math.cos(a) * r, y, Math.sin(a) * r);
});
const byLink = new Map();
for (const b of bins.values()) byLink.set(b.link, [...(byLink.get(b.link) || []), b]);
for (const L of byLink.values()) {
  const all = new THREE.BufferGeometry();
  all.setAttribute('position', new THREE.Float32BufferAttribute(L.flatMap((b) => b.T), 3));
  const bvh = new MeshBVH(all),
    ray = new THREE.Ray();
  for (const b of L) {
    const T = b.T,
      n = T.length / 9,
      fn = [];
    // smooth where the surface bends gently, crisp at edges
    const at = new Map(),
      key = (i) => [T[i * 3], T[i * 3 + 1], T[i * 3 + 2]].map((x) => Math.round(x * 1e4)).join();
    for (let f = 0; f < n; f++) {
      const [p, q, r] = [0, 1, 2].map((k) => new V().fromArray(T, f * 9 + k * 3));
      fn.push(q.sub(p).cross(r.sub(p)));
      for (let k = 0; k < 3; k++) (at.get(key(f * 3 + k)) || at.set(key(f * 3 + k), []).get(key(f * 3 + k))).push(f);
    }
    const out = { P: [], N: [], A: [], I: [] },
      seen = new Map();
    for (let f = 0; f < n; f++) {
      const u = fn[f].clone().normalize();
      if (!u.lengthSq()) continue;
      const c = [0, 1, 2].map((k) => {
        const N = new V();
        for (const o of at.get(key(f * 3 + k))) if (fn[o].dot(u) > 0.76 * fn[o].length()) N.add(fn[o]);
        N.normalize();
        const p = new V().fromArray(T, (f * 3 + k) * 3),
          id = key(f * 3 + k) + N.toArray().map((x) => Math.round(x * 40)).join();
        let j = seen.get(id);
        if (j === undefined) {
          let open = 0,
            sum = 0;
          for (const d of DIR) {
            const w = d.dot(N);
            if (w <= 0.05) continue;
            sum += w;
            ray.origin.copy(p).addScaledVector(N, 0.0015);
            ray.direction.copy(d);
            const h = bvh.raycastFirst(ray, THREE.DoubleSide);
            if (!h) open += w;
            else open += w * Math.min(1, h.distance / 0.25) * 0.6;
          }
          seen.set(id, (j = out.P.length / 3));
          out.P.push(...p);
          out.N.push(...N);
          out.A.push(open / sum);
        }
        return j;
      });
      if (Math.max(...c.map((j) => out.A[j])) > 0.14) out.I.push(...c);
    }
    b.out = out;
  }
}
// ---- pack: positions as whole numbers within each part's own box
const chunks = [];
let size = 0,
  tris = 0,
  coarse = 0;
const put = (a) => {
  while (size % 4) {
    chunks.push(Buffer.alloc(1));
    size++;
  }
  const o = size,
    b = Buffer.from(a.buffer, a.byteOffset, a.byteLength);
  chunks.push(b);
  size += b.length;
  return o;
};
const meshes = [];
for (const { link, mat, out } of bins.values()) {
  const map = new Map(),
    keep = [];
  const I = out.I.map((i) => {
    let j = map.get(i);
    if (j === undefined) {
      map.set(i, (j = keep.length));
      keep.push(i);
    }
    return j;
  });
  if (!I.length) continue;
  const lo = [9, 9, 9],
    hi = [-9, -9, -9];
  for (const i of keep)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], out.P[i * 3 + k]);
      hi[k] = Math.max(hi[k], out.P[i * 3 + k]);
    }
  const sp = hi.map((h, k) => Math.max(1e-6, h - lo[k])),
    n = keep.length,
    P = new Uint16Array(n * 4),
    N = new Int8Array(n * 4);
  keep.forEach((i, j) => {
    for (let k = 0; k < 3; k++) {
      P[j * 4 + k] = Math.round(((out.P[i * 3 + k] - lo[k]) / sp[k]) * 65535);
      N[j * 4 + k] = Math.round(out.N[i * 3 + k] * 127);
    }
    N[j * 4 + 3] = Math.round(out.A[i] * 127); // how open the place is
  });
  tris += I.length / 3;
  // a much lighter version over the same points, for shadows, reflections and a robot far away
  const F = new Float32Array(n * 3),
    weld = new Map(),
    first = new Uint32Array(n);
  keep.forEach((i, j) => {
    const p = [0, 1, 2].map((k) => (F[j * 3 + k] = out.P[i * 3 + k])),
      id = p.map((x) => Math.round(x * 1e5)).join();
    if (!weld.has(id)) weld.set(id, j);
    first[j] = weld.get(id);
  });
  const W = Uint32Array.from(I, (i) => first[i]).filter((_, i, a) => {
      const t = i - (i % 3);
      return a[t] !== a[t + 1] && a[t + 1] !== a[t + 2] && a[t] !== a[t + 2];
    }),
    size1 = Math.max(...sp),
    far = size1 < 0.05 && !/finger|thumb/.test(link) ? new Uint32Array(0) : S.simplify(W, F, 3, 0, 0.012, ['ErrorAbsolute', 'Permissive', 'Prune'])[0];
  coarse += far.length / 3;
  meshes.push({ fc: far.length, far: put(new Uint16Array(far)), link, mat, n, lo: lo.map((x) => +x.toFixed(5)), sp: sp.map((x) => +x.toFixed(5)), pos: put(P), nrm: put(N), ic: I.length, idx: put(new Uint16Array(I)) });
  if (n > 65535) throw new Error('too many points in ' + link);
}
fs.writeFileSync(path.join(OUT, 'robot.json'), JSON.stringify({ links: used, meshes, data: Buffer.concat(chunks).toString('base64') }));
console.log(`${tris} triangles (${coarse} from far away), ${meshes.length} parts, ${used.length} links, ${(fs.statSync(path.join(OUT, 'robot.json')).size / 1e6).toFixed(2)} MB`);
const per = {};
for (const m of meshes) per[m.link] = (per[m.link] || 0) + m.ic / 3;
console.log(per);
