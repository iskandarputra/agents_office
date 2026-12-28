// The way in: an opening in the east wall, a short hallway behind it, and a glass door that swings when somebody comes near.
import * as THREE from 'three';
const Z = -2.75,
  W = 1.04,
  H = 2.16,
  X = 18,
  z0 = Z - W / 2,
  z1 = Z + W / 2;
/** Cuts the opening out of the baked wall and skirting. */
export const cut = (s) => {
  s.fragmentShader = s.fragmentShader.replace(
    'void main() {',
    `void main() { if (vWp.x > 17.9 && vWp.y < ${H.toFixed(2)} && vWp.z > ${z0.toFixed(2)} && vWp.z < ${z1.toFixed(2)}) discard;`,
  );
};
export function entrance(scene, ceil, glow) {
  const g = new THREE.Group();
  scene.add(g);
  const shade = (w, h, base, f) => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const x = c.getContext('2d'),
      im = x.createImageData(128, 128);
    for (let j = 0; j < 128; j++)
      for (let i = 0; i < 128; i++) {
        const k = Math.max(0, f(i / 127, 1 - j / 127)) + (Math.random() - 0.5) * 0.012,
          o = (j * 128 + i) * 4;
        for (let n = 0; n < 3; n++) im.data[o + n] = Math.min(255, 255 * Math.sqrt(Math.max(0, base[n] * k)));
        im.data[o + 3] = 255;
      }
    x.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.LinearSRGBColorSpace;
    return t;
  };
  const lit = [],
    plane = (w, h, base, f, pos, rot) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: shade(w, h, base, f) }));
      m.material.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace(
          '#include <map_fragment>',
          '#include <map_fragment>\n diffuseColor.rgb *= diffuseColor.rgb;',
        );
      };
      m.position.set(...pos);
      m.rotation.set(...rot);
      m.castShadow = true;
      m.material.shadowSide = THREE.DoubleSide;
      g.add(m);
      lit.push(m);
      return m;
    };
  const D = 1.75,
    A = -5.2,
    B = -0.7,
    L = B - A,
    cz = (A + B) / 2,
    cx = X + 0.1 + D / 2,
    e = (u, k = 0.14) => 1 - Math.exp(-u / k) * 0.55,
    lamp = (u, c, s) => Math.exp(-((u - c) ** 2) / s);
  // light falls from two round ceiling lights; edges and corners are darker
  const pool = (u) => 0.48 + 0.62 * (lamp(u, 0.28, 0.03) + lamp(u, 0.74, 0.03));
  plane(D, L, [0.36, 0.24, 0.15], (u, v) => pool(v) * e(u) * e(1 - u) * 0.95, [cx, 0.002, cz], [-Math.PI / 2, 0, 0]);
  const cl = plane(D, L, [0.62, 0.61, 0.58], (u, v) => pool(v) * 0.62 * e(u) * e(1 - u), [cx, 2.6, cz], [Math.PI / 2, 0, 0]);
  ceil.push(cl);
  plane(
    L,
    2.6,
    [0.66, 0.64, 0.6],
    (u, v) => pool(u) * e(v, 0.1) * e(1 - v, 0.1) * (0.7 + 0.4 * v),
    [X + 0.1 + D, 1.3, cz],
    [0, -Math.PI / 2, 0],
  );
  plane(D, 2.6, [0.1, 0.19, 0.18], (u, v) => 0.75 * e(v) * e(1 - v) * e(u) * e(1 - u), [cx, 1.3, A], [0, 0, 0]);
  plane(D, 2.6, [0.1, 0.19, 0.18], (u, v) => 0.75 * e(v) * e(1 - v) * e(u) * e(1 - u), [cx, 1.3, B], [0, Math.PI, 0]);
  for (const s of [
    [z0 - A, (A + z0) / 2],
    [B - z1, (B + z1) / 2],
  ])
    plane(s[0], 2.6, [0.6, 0.58, 0.54], (u, v) => 0.62 * e(v) * e(1 - v), [X + 0.1, 1.3, s[1]], [0, Math.PI / 2, 0]);
  for (const f of [0.26, 0.72]) {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.03, 32),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.7, 2.1) }),
    );
    m.position.set(cx, 2.585, A + L * f);
    g.add(m);
    ceil.push(m);
  }
  // frame, lining and leaf
  const black = new THREE.MeshStandardMaterial({ color: 0x101213, roughness: 0.45, metalness: 0.3, envMapIntensity: 0.5 }),
    box = (w, h, d, x, y, z, p = g) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), black);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      p.add(m);
      return m;
    };
  box(0.16, H + 0.05, 0.05, X + 0.045, (H + 0.05) / 2, z0 - 0.005);
  box(0.16, H + 0.05, 0.05, X + 0.045, (H + 0.05) / 2, z1 + 0.005);
  box(0.16, 0.05, W + 0.06, X + 0.045, H + 0.015, Z);
  box(0.16, 0.012, W, X + 0.045, 0.004, Z);
  const leaf = new THREE.Group();
  leaf.position.set(X + 0.06, 0, z1 - 0.025);
  g.add(leaf);
  const lw = W - 0.06,
    r = 0.055;
  box(0.04, H - 0.05, r, 0, H / 2 - 0.01, -r / 2, leaf);
  box(0.04, H - 0.05, r, 0, H / 2 - 0.01, -lw + r / 2, leaf);
  box(0.04, r, lw, 0, H - 0.06, -lw / 2, leaf);
  box(0.04, 0.11, lw, 0, 0.07, -lw / 2, leaf);
  const hd = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, 0.46, 14),
    new THREE.MeshStandardMaterial({ color: 0xc9cbc9, metalness: 1, roughness: 0.3 }),
  );
  hd.position.set(-0.05, 1.08, -lw + 0.09);
  leaf.add(hd);
  const pane = new THREE.Mesh(
    new THREE.PlaneGeometry(lw - 0.1, H - 0.22),
    new THREE.MeshStandardMaterial({
      color: 0x9fb4b0,
      transparent: true,
      opacity: 0.16,
      roughness: 0.06,
      metalness: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  pane.rotation.y = Math.PI / 2;
  pane.position.set(0, H / 2 + 0.02, -lw / 2);
  leaf.add(pane);
  return {
    leaf,
    k: 0,
    light(tod) {
      for (const m of lit) m.material.color.setScalar(0.95 + 0.35 * (1 - tod));
    },
  };
}
