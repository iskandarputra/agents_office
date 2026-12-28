// Turns each Rocketbox person into a compact file, site/people/<name>.glb. Names on the command line build only those people.
import { THREE, RB, SITE, PEOPLE, load } from './fbx.mjs';
import fs from 'fs';
import path from 'path';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
globalThis.FileReader = class {
  readAsArrayBuffer(b) {
    b.arrayBuffer().then((r) => {
      this.result = r;
      this.onloadend();
    });
  }
  readAsDataURL(b) {
    b.arrayBuffer().then((r) => {
      this.result = 'data:application/octet-stream;base64,' + Buffer.from(r).toString('base64');
      this.onloadend();
    });
  }
};
const only = process.argv.slice(2),
  L = PEOPLE.filter((p) => !only.length || only.includes(p.split('/')[1])),
  DIR = path.join(SITE, 'people');
fs.mkdirSync(DIR, { recursive: true });
/** Smaller numbers where nobody sees the difference: this halves the file. */
function pack(g) {
  const A = THREE.BufferAttribute,
    n = g.attributes.position.count,
    out = (k, T, f) => {
      const a = g.attributes[k];
      g.setAttribute(k, new A(T.from(a.array, f), a.itemSize, true));
    };
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k);
  out('normal', Int16Array, (x) => Math.round(x * 32767));
  if (g.attributes.uv.array.every((x) => x >= 0 && x <= 1)) out('uv', Uint16Array, (x) => Math.round(x * 65535));
  const w = g.attributes.skinWeight.array,
    W = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    // the four weights of a point must still add up to exactly 1
    const v = [0, 1, 2, 3].map((k) => w[i * 4 + k]),
      s = v[0] + v[1] + v[2] + v[3] || 1,
      b = v.map((x) => Math.round((x / s) * 255));
    b[b.indexOf(Math.max(...b))] += 255 - b.reduce((x, y) => x + y);
    W.set(b, i * 4);
  }
  g.setAttribute('skinWeight', new A(W, 4, true));
  g.setAttribute('skinIndex', new A(Uint8Array.from(g.attributes.skinIndex.array), 4));
  if (n < 65536) g.setIndex(new A(Uint16Array.from(g.index.array), 1));
}
let all = 0;
for (const p of L) {
  const n = p.split('/')[1];
  const o = load(RB + `Avatars/${p}/Export/${n}.fbx`);
  let sk;
  o.traverse((x) => {
    if (x.isSkinnedMesh) sk = x;
  });
  for (const c of [...sk.children]) sk.remove(c);
  // group->material order
  const g = sk.geometry;
  const mats = [].concat(sk.material);
  // rebuild sorted by material
  const N = g.attributes.position.count;
  const by = mats.map(() => []);
  (g.groups.length ? g.groups : [{ start: 0, count: N, materialIndex: 0 }]).forEach((q) => {
    for (let i = q.start; i < q.start + q.count; i++) by[q.materialIndex].push(i);
  });
  const ng = new THREE.BufferGeometry();
  const ord = by.flat();
  for (const k in g.attributes) {
    const a = g.attributes[k];
    const it = a.itemSize;
    let arr = new (k === 'skinIndex' ? Uint16Array : Float32Array)(ord.length * it);
    ord.forEach((s, i) => {
      for (let c = 0; c < it; c++) arr[i * it + c] = a.array[s * it + c];
    });
    ng.setAttribute(k, new THREE.BufferAttribute(arr, it));
  }
  const mg = mergeVertices(ng, 1e-4);
  let s = 0;
  by.forEach((b, i) => {
    if (b.length) mg.addGroup(s, b.length, i);
    s += b.length;
  });
  pack(mg);
  sk.geometry = mg;
  sk.material = mats.map((m) => {
    const x = new THREE.MeshStandardMaterial();
    x.name = m.name.split('_').pop();
    return x;
  });
  sk.name = 'body';
  const hip = o.getObjectByName('Bip01');
  o.children.filter((c) => c.isLight).forEach((c) => o.remove(c));
  o.traverse((x) => {
    x.children.filter((c) => c.isLight).forEach((c) => x.remove(c));
  });
  const buf = await new GLTFExporter().parseAsync(o, { binary: true, onlyVisible: false });
  fs.writeFileSync(path.join(DIR, n + '.glb'), Buffer.from(buf));
  all += buf.byteLength;
  const bb = new THREE.Box3().setFromObject(o);
  console.log(
    n,
    mg.attributes.position.count,
    mg.index.count / 3,
    sk.material.map((m) => m.name),
    'hipY',
    hip.position.y.toFixed(1),
    'h',
    bb.max.y.toFixed(0),
    ((buf.byteLength / 1024) | 0) + 'KB',
  );
}
console.log(L.length, 'people,', (all / 1e6).toFixed(1), 'MB');
