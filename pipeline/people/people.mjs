// Turns the Rocketbox people into compact GLB files inside site/people.json.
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
const L = PEOPLE,
  PJ = {};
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
  PJ[n] = Buffer.from(buf).toString('base64');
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
const out = path.join(SITE, 'people.json');
fs.writeFileSync(out, JSON.stringify(PJ));
console.log('people.json', (fs.statSync(out).size / 1e6).toFixed(1), 'MB');
