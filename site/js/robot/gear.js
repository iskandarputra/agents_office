// Things for the robots and for three of the roles: charging dock, fleet screen, electronics bench, small kits on desks, cups.
// Like everything in fun/things.js they take their light from the probes, so nothing has to be baked again.
import * as THREE from 'three';
import { patch, cube6 } from '../core.js';
import { drawFleet } from './fleet.js';
const V = THREE.Vector3;
/** Where they stand, in floor-plan metres. nav.js has the same places as furniture to walk around. */
export const DOCK = { x: 5.62, y: 9.55, sx: 5.99, sy: 9.55, fx: 1, fy: 0 }, // s: where the robot stands, f: which way it faces
  PAD = { x: 5.7, y: 10.5 },
  FLEET = { x: 5.72, y: 8.15 },
  BENCH = { x: 17.55, y: 4.95, w: 1.8, d: 0.72, h: 0.92 };
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d),
  cyl = (r, h, n = 24, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n),
  tube = (p, r, n = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new V(...q))), n, r, 7);
const picture = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return { c: c.getContext('2d'), t, w, h };
};
const glow = (t, e = 1) =>
  new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.22, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: e, envMapIntensity: 0.5 });
/** A flat piece that shows one part of a picture (all from 0 to 1, from the top left). */
function pane(w, h, u0, v0, u1, v1) {
  const g = new THREE.PlaneGeometry(w, h),
    a = g.attributes.uv;
  for (let i = 0; i < 4; i++) a.setXY(i, a.getX(i) ? u1 : u0, 1 - (a.getY(i) ? v0 : v1));
  return g;
}
export class Gear {
  constructor(things) {
    this.T = things;
    this.kits = new Map();
    this.cups = [];
    this.fleet();
    this.dock();
    this.bench();
    for (let i = 0; i < 4; i++) this.cup(i);
    // coffee running from the machine into a cup
    this.stream = new THREE.Mesh(cyl(0.0022, 0.075, 8), new THREE.MeshStandardMaterial({ color: 0x2a140a, roughness: 0.2 }));
    this.stream.position.set(7.11, 0.985, -10.49);
    this.stream.visible = false;
    things.scene.add(this.stream);
    this.robot = things.pick('coffee', 6, 0.95, -9.5, 0.62, 1.85, 0.62);
    things.light();
  }
  /** Puts the right things on the desks and redraws the screens, a few times a second and only when they can be seen. */
  update(dt, sim, cam) {
    this.clock = (this.clock || 0) + dt;
    if ((this.kitT = (this.kitT || 0) - dt) < 0) {
      this.kitT = 0.4;
      for (const s of sim.seats) if (s.kind === 'desk') this.kit(s, sim.agents.find((a) => (sim.demo ? a.desk === s.id : a.home === s))?.job);
    }
    const seen = (x, y, z, r) => cam.position.distanceTo(P.set(x, y, z)) < r && P.project(cam).z < 1 && Math.abs(P.x) < 1.4 && Math.abs(P.y) < 1.5;
    if ((this.mapT = (this.mapT || 0) - dt) < 0 && this.source) {
      const near = seen(FLEET.x, 1.45, -FLEET.y, 9);
      this.mapT = near ? 0.2 : 1.5;
      drawFleet(this.map.c, this.source);
      this.map.t.needsUpdate = true;
    }
    if ((this.labT = (this.labT || 0) - dt) < 0 && (!this.labT0 || seen(BENCH.x, 1.2, -BENCH.y, 7))) {
      this.labT = 0.12;
      this.labT0 = 1;
      this.drawLab(this.clock, !!this.using);
    }
  }
  // ---- the big screen with the robots on it
  fleet() {
    const T = this.T,
      g = T.group(FLEET.x, -FLEET.y, 1.2),
      dark = T.mat(g, { color: 0x17191b, roughness: 0.42, metalness: 0.3 }),
      steel = T.mat(g, { color: 0x6f7476, roughness: 0.35, metalness: 0.8 });
    g.rotation.y = Math.PI / 2;
    this.map = picture(1200, 690);
    T.add(g, box(1.44, 0.84, 0.045), dark, 0, 1.45, 0);
    T.add(g, box(0.5, 0.4, 0.05), dark, 0, 1.4, -0.04);
    for (const s of [-1, 1]) {
      T.add(g, box(0.045, 1.2, 0.045), steel, s * 0.3, 0.75, -0.07);
      T.add(g, box(0.05, 0.035, 0.42), steel, s * 0.3, 0.075, 0);
      for (const z of [-0.18, 0.18]) T.add(g, cyl(0.03, 0.022, 18), dark, s * 0.3, 0.031, z, 0, 0, Math.PI / 2);
    }
    T.add(g, box(0.6, 0.05, 0.03), steel, 0, 0.45, -0.07);
    T.add(g, tube([[0.1, 1.2, -0.08], [0.12, 0.7, -0.12], [0.2, 0.2, -0.13], [0.24, 0.02, -0.17]], 0.006), dark);
    T.fuse(g);
    this.screen = glow(this.map.t, 1.05);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.805), this.screen);
    m.position.set(0, 1.45, 0.0235);
    g.add(m);
    T.shade(g, 1.0, 0.6, 0.45);
    T.pick('fleet', FLEET.x, 1.45, -FLEET.y, 0.12, 0.86, 1.46);
  }
  // ---- where the robots charge
  dock() {
    const T = this.T,
      g = T.group(DOCK.x, -DOCK.y, 0.8),
      white = T.mat(g, { color: 0xe4e2dc, roughness: 0.38, clear: true }),
      dark = T.mat(g, { color: 0x1b1e20, roughness: 0.5 }),
      orange = T.mat(g, { color: 0xd9602f, roughness: 0.45 });
    g.rotation.y = Math.PI / 2;
    T.add(g, box(0.4, 1.28, 0.07), white, 0, 0.66, -0.06);
    T.add(g, box(0.3, 1.1, 0.02), dark, 0, 0.68, -0.018);
    T.add(g, box(0.5, 0.022, 0.62), dark, 0, 0.012, 0.29);
    T.add(g, box(0.5, 0.004, 0.03), orange, 0, 0.0245, 0.585);
    for (const s of [-1, 1]) T.add(g, box(0.035, 0.06, 0.03), orange, s * 0.06, 1.0, 0);
    T.fuse(g);
    this.level = new THREE.MeshStandardMaterial({ color: 0x0a0d0d, emissive: 0x46d6a4, emissiveIntensity: 1.6, roughness: 0.4 });
    const bar = (this.bar = new THREE.Mesh(box(0.022, 0.6, 0.006).translate(0, 0.3, 0), this.level));
    bar.position.set(0.12, 0.42, -0.005);
    g.add(bar);
    T.shade(g, 0.8, 0.95, 0.5, 0, 0.28);
    // a flat plate for the tray robot
    const p = T.group(PAD.x, -PAD.y, 0.3);
    T.add(p, cyl(0.24, 0.012, 48, 0.232), T.mat(p, { color: 0x1b1e20, roughness: 0.5 }), 0, 0.016, 0);
    T.add(p, new THREE.TorusGeometry(0.2, 0.004, 6, 60), T.mat(p, { color: 0xd9602f, roughness: 0.45 }), 0, 0.022, 0, Math.PI / 2);
  }
  // ---- the electronics bench
  bench() {
    const T = this.T,
      { w: W, d: D, h: H } = BENCH,
      g = T.group(BENCH.x, -BENCH.y, 1.05),
      M = (c, r = 0.5, m = 0) => T.mat(g, { color: c, roughness: r, metalness: m }),
      top = T.mat(g, { map: T.R.tex.oak_c || T.R.tex.walnut_c, color: 0xd8c7ae, roughness: 0.5 }),
      frame = M(0x24282a, 0.45, 0.35),
      mat = M(0x2f5f63, 0.8),
      grey = M(0xb9bcb9, 0.42),
      dark = M(0x1a1c1e, 0.45),
      steel = M(0x9aa0a2, 0.3, 0.85),
      green = M(0x1d6b45, 0.42),
      gold = M(0xc9a24a, 0.35, 0.8),
      yellow = M(0xe0a02a, 0.5),
      red = M(0xb5382c, 0.5),
      A = (geo, m, ...at) => T.add(g, geo, m, ...at);
    g.rotation.y = -Math.PI / 2; // its front looks into the room; from there, +x is to the right
    this.benchAt = g;
    A(box(W, 0.035, D), top, 0, H - 0.0175, 0);
    for (const s of [-1, 1]) {
      A(box(0.05, H - 0.035, 0.05), frame, s * (W / 2 - 0.06), (H - 0.035) / 2, 0.28);
      A(box(0.05, 1.72, 0.05), frame, s * (W / 2 - 0.06), 0.86, -0.29);
      A(box(0.04, 0.04, 0.55), frame, s * (W / 2 - 0.06), 0.12, 0);
      A(box(0.03, 0.03, 0.26), frame, s * (W / 2 - 0.06), 1.26, -0.17);
    }
    A(box(W - 0.12, 0.04, 0.04), frame, 0, 0.12, -0.28);
    A(box(W - 0.1, 0.022, 0.27), top, 0, 1.29, -0.19); // shelf for the instruments
    A(box(W - 0.1, 0.022, 0.2), top, 0, 1.7, -0.22);
    A(box(W - 0.16, 0.34, 0.012), M(0x3b4143, 0.7), 0, 1.09, -0.315); // back board
    A(box(1.05, 0.003, 0.52), mat, -0.08, H + 0.0016, 0.06);
    A(box(0.42, 0.42, 0.5), grey, 0.6, 0.36, -0.02); // drawers below
    for (const y of [0.24, 0.38, 0.52]) A(box(0.16, 0.012, 0.012), dark, 0.6, y, 0.236);
    // oscilloscope
    const s = -0.5,
      up = 1.301;
    A(box(0.38, 0.215, 0.13), grey, s, up + 0.12, -0.2);
    A(box(0.365, 0.2, 0.012), dark, s, up + 0.12, -0.133);
    for (let i = 0; i < 4; i++) A(cyl(0.0075, 0.02, 14), steel, s - 0.12 + i * 0.05, up + 0.03, -0.122, Math.PI / 2);
    for (let i = 0; i < 6; i++) A(cyl(0.011, 0.018, 16), grey, s + 0.118 + (i % 2) * 0.036, up + 0.19 - Math.floor(i / 2) * 0.052, -0.121, Math.PI / 2);
    // power supply
    A(box(0.21, 0.16, 0.22), dark, -0.08, up + 0.085, -0.2);
    A(box(0.2, 0.15, 0.008), grey, -0.08, up + 0.085, -0.088);
    A(cyl(0.013, 0.02, 18), dark, -0.13, up + 0.052, -0.078, Math.PI / 2);
    A(cyl(0.013, 0.02, 18), dark, -0.09, up + 0.052, -0.078, Math.PI / 2);
    A(cyl(0.007, 0.022, 12), red, -0.05, up + 0.035, -0.078, Math.PI / 2);
    A(cyl(0.007, 0.022, 12), dark, -0.02, up + 0.035, -0.078, Math.PI / 2);
    // small drawers with parts
    A(box(0.5, 0.25, 0.15), M(0x31566a, 0.55), 0.46, up + 0.127, -0.21);
    const clearish = [M(0xcfd8d8, 0.25), M(0xbcc8c6, 0.25)];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) A(box(0.074, 0.05, 0.012), clearish[(i * 3 + j) % 2], 0.258 + i * 0.081, up + 0.036 + j * 0.06, -0.133);
    // boxes and coils of wire on top
    const bins = [red, yellow, M(0x2d5f93, 0.55), grey];
    for (let i = 0; i < 6; i++) A(box(0.13, 0.1, 0.16), bins[(i * 5) % 4], -0.7 + i * 0.16, 1.762, -0.22);
    for (let i = 0; i < 3; i++) A(new THREE.TorusGeometry(0.045, 0.017, 8, 28), [red, dark, green][i], 0.42 + i * 0.13, 1.73, -0.2, Math.PI / 2);
    // soldering station with its iron
    A(box(0.13, 0.095, 0.15), M(0x24506e, 0.45), 0.6, H + 0.05, -0.16);
    A(cyl(0.013, 0.014, 18), dark, 0.63, H + 0.045, -0.08, Math.PI / 2);
    A(cyl(0.045, 0.012, 24), dark, 0.6, H + 0.008, 0.08);
    A(tube([[0.6, H + 0.02, 0.08], [0.6, H + 0.06, 0.06], [0.6, H + 0.095, 0.025]], 0.017, 12), steel);
    A(tube([[0.56, H + 0.03, -0.085], [0.47, H + 0.012, 0.0], [0.36, H + 0.007, 0.06], [0.2, H + 0.006, 0.16]], 0.0035), dark);
    A(cyl(0.028, 0.05, 24), M(0xa9adad, 0.35, 0.7), 0.75, H + 0.026, 0.02); // solder
    A(cyl(0.035, 0.005, 24), dark, 0.75, H + 0.054, 0.02);
    // a board in a holder, others next to it
    A(box(0.2, 0.012, 0.03), steel, -0.05, H + 0.02, 0.24);
    for (const k of [-1, 1]) A(box(0.012, 0.06, 0.03), steel, -0.05 + k * 0.095, H + 0.045, 0.24);
    this.board(g, -0.05, H + 0.066, 0.24, green, dark, steel, gold, 0.17, 0.11);
    this.board(g, -0.42, H + 0.006, 0.16, green, dark, steel, gold, 0.12, 0.09, 0.4);
    this.board(g, -0.36, H + 0.006, 0.0, M(0x20436b, 0.42), dark, steel, gold, 0.1, 0.07, -0.25);
    // leads from the instruments to the board
    A(tube([[-0.05, up + 0.035, -0.07], [-0.03, up - 0.07, -0.02], [-0.02, H + 0.13, 0.12], [-0.06, H + 0.078, 0.205]], 0.0028), red);
    A(tube([[-0.02, up + 0.035, -0.07], [0.01, up - 0.08, -0.01], [0.02, H + 0.12, 0.13], [-0.01, H + 0.078, 0.205]], 0.0028), dark);
    A(tube([[-0.62, up + 0.03, -0.11], [-0.6, up - 0.12, 0.0], [-0.35, H + 0.12, 0.17], [-0.13, H + 0.085, 0.24]], 0.003), grey);
    // multimeter
    A(box(0.085, 0.032, 0.17), yellow, -0.66, H + 0.017, 0.14, 0, 0.25);
    A(box(0.07, 0.006, 0.15), dark, -0.66, H + 0.034, 0.14, 0, 0.25);
    A(cyl(0.018, 0.008, 20), grey, -0.655, H + 0.04, 0.165);
    // lamp on an arm
    A(tube([[-0.78, H, -0.24], [-0.79, 1.14, -0.2], [-0.62, 1.24, 0.02], [-0.3, 1.27, 0.14]], 0.008), steel);
    A(new THREE.TorusGeometry(0.07, 0.013, 10, 40), dark, -0.24, 1.265, 0.15, Math.PI / 2);
    T.fuse(g);
    // light under the shelf
    const led = new THREE.Mesh(box(1.2, 0.008, 0.02), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff1de, emissiveIntensity: 1.7 }));
    led.position.set(0, 1.275, -0.08);
    g.add(led);
    // one picture for all displays: the scope on the left, the numbers on the right
    this.lab = picture(512, 192);
    const m = glow(this.lab.t, 1.1),
      p = (w, h, x, y, z, ...uv) => {
        const q = new THREE.Mesh(pane(w, h, ...uv), m);
        q.position.set(x, y, z);
        g.add(q);
      };
    p(0.23, 0.144, s - 0.045, up + 0.128, -0.1265, 0, 0, 0.6, 1);
    p(0.13, 0.045, -0.095, up + 0.118, -0.0835, 0.62, 0, 1, 0.45);
    p(0.055, 0.03, 0.59, H + 0.066, -0.084, 0.62, 0.5, 1, 1);
    // the iron, taken out of its holder while somebody solders
    const I = (this.iron = new THREE.Group());
    const grip = new THREE.Mesh(cyl(0.0085, 0.12, 16, 0.0105), dark),
      rod = new THREE.Mesh(cyl(0.0015, 0.055, 10, 0.004), steel);
    rod.position.y = -0.085;
    I.add(grip, rod);
    I.traverse((o) => (o.castShadow = o.isMesh));
    this.ironRest();
    T.shade(g, W + 0.1, D + 0.1, 0.55);
    T.pick('bench', BENCH.x, 1.3, -BENCH.y, 0.7, 0.9, BENCH.w);
  }
  ironRest() {
    this.benchAt.add(this.iron);
    this.iron.position.set(0.6, BENCH.h + 0.125, 0.0);
    this.iron.rotation.set(-0.72, 0, 0);
  }
  /** A circuit board with chips, sockets and pins. */
  board(g, x, y, z, pcb, dark, steel, gold, w, d, ry = 0) {
    const T = this.T,
      c = Math.cos(ry),
      s = Math.sin(ry),
      put = (geo, m, a, h, b, r = 0) => T.add(g, geo, m, x + a * c + b * s, y + h, z - a * s + b * c, 0, ry + r);
    put(box(w, 0.0016, d), pcb, 0, 0, 0);
    put(box(w * 0.2, 0.0025, w * 0.2), dark, -w * 0.05, 0.002, 0);
    put(box(w * 0.1, 0.002, w * 0.08), dark, w * 0.22, 0.002, -d * 0.2);
    put(box(w * 0.08, 0.002, w * 0.12), dark, w * 0.25, 0.002, d * 0.16);
    put(box(w * 0.7, 0.008, 0.005), dark, 0, 0.005, d * 0.44);
    put(box(w * 0.68, 0.0012, 0.0022), gold, 0, 0.0095, d * 0.44);
    put(box(w * 0.7, 0.008, 0.005), dark, 0, 0.005, -d * 0.44);
    put(box(0.013, 0.007, 0.011), steel, -w * 0.45, 0.004, 0);
    put(box(0.01, 0.009, 0.016), dark, -w * 0.42, 0.005, d * 0.25);
    for (let i = 0; i < 7; i++) put(box(0.003, 0.0018, 0.0018), i % 2 ? steel : gold, -w * 0.3 + i * w * 0.095, 0.0016, (i % 3) * 0.006 - d * 0.32);
    for (let i = 0; i < 2; i++) put(cyl(0.0035, 0.007, 12), steel, -w * 0.28 + i * 0.012, 0.004, d * 0.3);
  }
  // ---- what stands on a desk for a role
  /** job: embedded, electronics, fleet, or nothing. seat: one of the desks. */
  kit(seat, job) {
    const k = this.kits.get(seat.id);
    if ((k?.job || '') === (job || '')) return;
    if (k) {
      k.g.removeFromParent();
      this.T.lit.splice(this.T.lit.indexOf(k.g), 1);
      k.g.traverse((o) => o.geometry?.dispose());
      this.kits.delete(seat.id);
    }
    if (!KITS.has(job) || !seat.origin) return;
    const T = this.T,
      c = Math.cos(seat.rz),
      s = Math.sin(seat.rz),
      lx = 0.61,
      ly = 0.115,
      g = T.group(seat.origin[0] + lx * c - ly * s, -(seat.origin[1] + lx * s + ly * c), 0.8),
      M = (col, r = 0.5, m = 0) => T.mat(g, { color: col, roughness: r, metalness: m }),
      dark = M(0x17191b, 0.45),
      steel = M(0xa0a5a7, 0.32, 0.8),
      gold = M(0xc9a24a, 0.35, 0.8),
      y = 0.7415,
      A = (geo, m, ...at) => T.add(g, geo, m, ...at);
    g.rotation.y = seat.rz;
    if (job === 'fleet') {
      // a tablet with the robots on it, and a radio
      A(box(0.2, 0.008, 0.14), dark, -0.02, y + 0.052, -0.02, 0.95);
      A(box(0.07, 0.05, 0.02), steel, -0.02, y + 0.025, -0.045, -0.3);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.186, 0.107), this.screen);
      m.position.set(-0.02, y + 0.0553, -0.0168);
      m.rotation.x = 0.95 - Math.PI / 2;
      A(box(0.05, 0.028, 0.045), dark, 0.115, y + 0.014, 0.01);
      A(box(0.04, 0.1, 0.024), M(0x2c3033, 0.5), 0.115, y + 0.07, 0.01, -0.1);
      A(cyl(0.004, 0.07, 10), dark, 0.128, y + 0.15, 0.002, -0.1);
      A(box(0.02, 0.012, 0.002), M(0xe07b2e, 0.5), 0.115, y + 0.09, 0.0235, -0.1);
      T.fuse(g);
      g.add(m);
    } else {
      A(box(0.29, 0.0015, 0.18), M(0x2f5f63, 0.8), 0, y, 0);
      if (job === 'embedded') {
        const blue = M(0x1b4c78, 0.42),
          wires = [dark, M(0xb5382c), M(0xe0a02a), M(0x2d8f5a), steel];
        this.board(g, -0.045, y + 0.008, 0.01, blue, dark, steel, gold, 0.13, 0.085, 0.08);
        A(box(0.062, 0.014, 0.036), dark, 0.095, y + 0.008, -0.03, 0, -0.2); // debugger
        A(box(0.02, 0.0012, 0.012), M(0xe07b2e, 0.5), 0.095, y + 0.0155, -0.03, 0, -0.2);
        for (let i = 0; i < 5; i++) A(tube([[0.066, y + 0.008, -0.03 + i * 0.0026], [0.045, y + 0.02, -0.03 + i * 0.0026], [0.018, y + 0.012, -0.02 + i * 0.0026]], 0.0012, 10), wires[i]);
        // both go to the computer behind the screens
        A(tube([[-0.106, y + 0.012, 0.0], [-0.135, y + 0.005, -0.04], [-0.1, y + 0.004, -0.2], [-0.13, y + 0.004, -0.42], [-0.2, y + 0.004, -0.55]], 0.0022, 30), dark);
        A(tube([[0.125, y + 0.008, -0.037], [0.143, y + 0.004, -0.1], [0.12, y + 0.004, -0.36], [0.0, y + 0.004, -0.55]], 0.0022, 30), dark);
      } else {
        this.board(g, -0.06, y + 0.006, 0.02, M(0x1d6b45, 0.42), dark, steel, gold, 0.11, 0.08, -0.1);
        A(box(0.07, 0.028, 0.14), M(0xe0a02a, 0.5), 0.08, y + 0.015, 0.0, 0, -0.15);
        A(box(0.058, 0.004, 0.125), dark, 0.08, y + 0.03, 0.0, 0, -0.15);
        A(cyl(0.014, 0.007, 18), steel, 0.08, y + 0.035, 0.018);
        A(tube([[0.066, y + 0.03, 0.06], [0.03, y + 0.02, 0.085], [-0.04, y + 0.012, 0.075], [-0.06, y + 0.012, 0.045]], 0.0018, 20), M(0xb5382c));
      }
      T.fuse(g);
    }
    T.R.probes.sample(g.position.x, 0.8, g.position.z, g.userData.ac);
    this.kits.set(seat.id, { g, job });
  }
  noKits() {
    for (const id of [...this.kits.keys()]) this.kit({ id }, null);
  }
  // ---- cups
  cup(i) {
    const T = this.T,
      ac = cube6(),
      g = new THREE.Group(),
      side = (x) => new THREE.Vector2(...x),
      M = (o, k) => patch(new THREE.MeshPhysicalMaterial(o), 'p', { ac, key: 'cup' + k });
    this.cupGeo ??= new THREE.LatheGeometry(
      [[0, 0], [0.03, 0], [0.0355, 0.004], [0.0385, 0.03], [0.0395, 0.088], [0.0385, 0.0905], [0.0365, 0.088], [0.0355, 0.03], [0.03, 0.007], [0, 0.007]].map(side),
      36,
    );
    this.coffeeGeo ??= new THREE.CircleGeometry(0.0362, 28).rotateX(-Math.PI / 2);
    const body = new THREE.Mesh(this.cupGeo, M({ color: [0xb0603a, 0x31595c, 0xd9d5cb, 0xc48f35][i % 4], roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.2 }, 'b')),
      coffee = new THREE.Mesh(this.coffeeGeo, M({ color: 0x24110a, roughness: 0.18 }, 'c'));
    body.castShadow = body.receiveShadow = true;
    g.add(body, coffee);
    T.softMap || T.shade(g, 0.1, 0.1, 0).removeFromParent();
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.125, 0.125).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: T.softMap, color: 0, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    sh.position.y = 0.0015;
    T.R.thin.push(sh);
    g.add(sh);
    T.scene.add(g);
    const c = { i, g, body, coffee, sh, ac, level: 0 };
    this.cups.push(c);
    return c;
  }
  /** level: 0 empty to 1 full. */
  fill(c, level) {
    c.level = level;
    c.coffee.visible = level > 0.03;
    c.coffee.position.y = 0.012 + 0.064 * level;
    c.coffee.scale.setScalar(0.86 + 0.12 * level);
  }
  // ---- the bench's displays
  drawLab(t, on) {
    const { c, t: tx } = this.lab;
    c.fillStyle = '#07120f';
    c.fillRect(0, 0, 512, 192);
    c.strokeStyle = 'rgba(120,170,160,.22)';
    c.lineWidth = 1;
    c.beginPath();
    for (let i = 1; i < 10; i++) c.moveTo(i * 30.7, 0), c.lineTo(i * 30.7, 192);
    for (let i = 1; i < 6; i++) c.moveTo(0, i * 32), c.lineTo(307, i * 32);
    c.stroke();
    const wave = (col, y, f) => {
      c.strokeStyle = col;
      c.lineWidth = 2.4;
      c.beginPath();
      for (let x = 0; x <= 306; x += 2) {
        const v = y - f(x);
        x ? c.lineTo(x, v) : c.moveTo(x, v);
      }
      c.stroke();
    };
    const j = Math.sin(t * 1.7) * 1.2;
    wave('#f0c445', 66, (x) => ((x + 9) % 62 < 31 ? 30 : -14) + Math.exp(-((x + 9) % 31) / 3) * 9 * ((x + 9) % 62 < 31 ? 1 : -1) + j * 0.3);
    wave('#54c8e8', 146, (x) => Math.sin((x + j) * 0.1) * 22 * (0.8 + 0.2 * Math.sin(x * 0.017 + t * 0.6)));
    c.fillStyle = '#0a0f0e';
    c.fillRect(312, 0, 200, 192);
    c.font = '600 44px ui-monospace, Menlo, Consolas, monospace';
    c.fillStyle = '#7ff0a8';
    c.fillText('5.00 V', 326, 42);
    c.fillStyle = '#f0c445';
    c.fillText(`${(0.21 + Math.sin(t * 0.8) * 0.012).toFixed(2)} A`, 326, 82);
    c.font = '600 72px ui-monospace, Menlo, Consolas, monospace';
    c.fillStyle = '#ff8e5a';
    c.fillText(on ? '350' : '--', 340, 172);
    tx.needsUpdate = true;
  }
}
const P = new V();
const KITS = new Set(['embedded', 'electronics', 'fleet']);
