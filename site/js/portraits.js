// Small pictures of the people for the list and the panel, taken from the 3D people themselves. One per look, once.
import * as THREE from 'three';
const N = 112,
  V = THREE.Vector3,
  AX = [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1],
  done = new Map();
let rt, cam, buf, cv;
const curve = (x) => {
  x = Math.max(0, (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081)); // a soft shoulder for bright skin
  return x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055;
};
/** Returns the address of a picture, or null while there is none yet. Takes at most one picture for each call. */
export function portrait(a, renderer, scene) {
  if (done.has(a.av)) return done.get(a.av);
  const p = a.p,
    head = p.B.Head;
  if (p.mv || !p.root.visible) return null;
  rt ??= new THREE.WebGLRenderTarget(N * 2, N * 2, { type: THREE.HalfFloatType, samples: 4 });
  cam ??= new THREE.PerspectiveCamera(22, 1, 0.1, 20);
  buf ??= new Uint16Array(N * N * 16);
  // where the face looks: the axis of the head bone that points the way the body faces
  const q = head.getWorldQuaternion(new THREE.Quaternion()),
    best = (d) => {
      let b = null,
        k = -2;
      for (let i = 0; i < 18; i += 3) {
        const v = new V(AX[i], AX[i + 1], AX[i + 2]).applyQuaternion(q);
        if (v.dot(d) > k) [b, k] = [v, v.dot(d)];
      }
      return b;
    },
    f = best(new V(Math.sin(p.yaw), 0, Math.cos(p.yaw))),
    up = best(new V(0, 1, 0)),
    at = head.getWorldPosition(new V()).addScaledVector(up, 0.045);
  cam.up.copy(up);
  cam.position.copy(at).addScaledVector(f, 1.02).addScaledVector(new V().crossVectors(up, f), 0.24);
  cam.lookAt(at);
  cam.updateMatrixWorld();
  const hid = scene.children.filter((o) => o.visible && o !== p.root && !o.isLight),
    bg = scene.background,
    fog = scene.fog;
  for (const o of hid) o.visible = false;
  scene.background = null;
  scene.fog = null;
  const alpha = renderer.getClearAlpha();
  renderer.setClearAlpha(0);
  renderer.setRenderTarget(rt);
  renderer.clear();
  renderer.render(scene, cam);
  renderer.readRenderTargetPixels(rt, 0, 0, N * 2, N * 2, buf);
  renderer.setRenderTarget(null);
  renderer.setClearAlpha(alpha);
  scene.background = bg;
  scene.fog = fog;
  for (const o of hid) o.visible = true;
  // the same brightness for everyone, whatever the time of day and place
  const h = THREE.DataUtils.fromHalfFloat,
    S = N * 2;
  let sum = 0,
    n = 0;
  for (let y = S * 0.38; y < S * 0.68; y += 3)
    for (let x = S * 0.38; x < S * 0.62; x += 3) {
      const i = ((y | 0) * S + (x | 0)) * 4,
        l = h(buf[i]) * 0.3 + h(buf[i + 1]) * 0.6 + h(buf[i + 2]) * 0.1;
      if (l > 0.002) ((sum += l), n++);
    }
  if (!n) return null;
  const e = 0.36 / (sum / n);
  cv ??= document.createElement('canvas');
  cv.width = cv.height = S;
  const c = cv.getContext('2d'),
    im = c.createImageData(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = ((S - 1 - y) * S + x) * 4,
        o = (y * S + x) * 4,
        s = Math.min(1, h(buf[i + 3])),
        v = y / S;
      const back = [196 - 62 * v, 199 - 60 * v, 200 - 58 * v];
      for (let k = 0; k < 3; k++) im.data[o + k] = 255 * Math.min(1, curve(h(buf[i + k]) * e)) * (s > 0 ? 1 : 0) + back[k] * (1 - s);
      im.data[o + 3] = 255;
    }
  c.putImageData(im, 0, 0);
  const url = cv.toDataURL('image/jpeg', 0.86);
  done.set(a.av, url);
  return url;
}
