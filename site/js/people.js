// People: Microsoft Rocketbox avatars (MIT) with their own motion capture, plus hand, head and blink corrections on top.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { getJSON, unb64, tex, patch, cube6 } from './core.js';

const V = THREE.Vector3,
  Q = THREE.Quaternion;
const v1 = new V(),
  v2 = new V(),
  v3 = new V(),
  v4 = new V(),
  v5 = new V(),
  q1 = new Q(),
  q2 = new Q(),
  q3 = new Q(),
  m1 = new THREE.Matrix4();
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt); // frame-rate independent easing
export const wrap = (a) => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};

function buildClips(g) {
  const buf = unb64(g.data),
    out = {};
  for (const [name, c] of Object.entries(g.clips)) {
    const n = c.n,
      times = new Float32Array(n),
      k = c.keep.length,
      raw = new Int16Array(buf, c.q, n * k * 4),
      tracks = [];
    for (let i = 0; i < n; i++) times[i] = (i * c.dur) / (n - 1);
    c.keep.forEach((b, j) => {
      const a = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) for (let x = 0; x < 4; x++) a[i * 4 + x] = raw[(i * k + j) * 4 + x] / 32767;
      tracks.push(new THREE.QuaternionKeyframeTrack(g.bones[b] + '.quaternion', times, a));
    });
    for (const [b, q] of Object.entries(c.cons))
      tracks.push(
        new THREE.QuaternionKeyframeTrack(
          g.bones[b] + '.quaternion',
          [0],
          q.map((x) => x / 32767),
        ),
      );
    tracks.push(new THREE.VectorKeyframeTrack('Bip01.position', times, new Float32Array(buf.slice(c.p, c.p + n * 12))));
    const clip = new THREE.AnimationClip(name, c.dur, tracks);
    out[name] = { clip, ...c, root: c.r !== undefined ? new Float32Array(buf.slice(c.r, c.r + n * 12)) : null };
  }
  return out;
}

export async function loadPeople(ids, onBytes, base = '') {
  const [clipsJ, pj] = await Promise.all([getJSON(base + 'clips.json', onBytes), getJSON(base + 'people.json', onBytes)]);
  const clips = { m: buildClips(clipsJ.m), f: buildClips(clipsJ.f) },
    L = new GLTFLoader(),
    out = {};
  await Promise.all(
    ids.map(async (id) => {
      const g = await L.parseAsync(unb64(pj[id]), ''),
        P = base + 'people/' + id + '_',
        o = { flipY: true, repeat: false, aniso: 8 },
        c = { ...o, srgb: true };
      const mats = {};
      g.scene.traverse((x) => {
        if (x.isMesh) mats[x.material.name] = 1;
      });
      const t = {};
      const jobs = [
        ['bc', 'body_color', c],
        ['bn', 'body_normal', o],
        ['br', 'body_specular', o],
        ['hc', 'head_color', c],
        ['hn', 'head_normal', o],
        ['hr', 'head_specular', o],
      ];
      if (mats.opacity) jobs.push(['oc', 'opacity', c]);
      await Promise.all(
        jobs.map(async ([k, f, q]) => {
          t[k] = await tex(P + f + '.webp', q);
          onBytes?.(1.2e5);
        }),
      );
      // mark the eyeballs by the bones that move them, so they can be shaded wet instead of like skin
      g.scene.traverse((x) => {
        if (!x.isSkinnedMesh || x.material.name !== 'head') return;
        const eye = new Set(x.skeleton.bones.flatMap((b, i) => (/(^|_)[LR]Eye$/.test(b.name) ? [i] : []))),
          si = x.geometry.attributes.skinIndex,
          sw = x.geometry.attributes.skinWeight,
          e = new Float32Array(si.count);
        for (let i = 0; i < si.count; i++)
          for (let k = 0; k < 4; k++) if (eye.has(si.getComponent(i, k)) && sw.getComponent(i, k) > 0.5) e[i] = 1;
        x.geometry.setAttribute('aEye', new THREE.BufferAttribute(e, 1));
      });
      out[id] = { scene: g.scene, t };
    }),
  );
  return { clips, avatars: out };
}

/** Movements that only the off-duty office needs; kept in a file of their own. */
export async function addClips(lib, url = 'play.json', onBytes) {
  const j = await getJSON(url, onBytes);
  for (const g of ['m', 'f']) Object.assign(lib.clips[g], buildClips(j[g]));
}

const EYE = ['LEyeBlinkTop', 'REyeBlinkTop'];
export class Person {
  constructor(lib, id, scene, probes) {
    this.g = id.includes('Female') ? 'f' : 'm';
    this.C = lib.clips[this.g];
    this.probes = probes;
    const a = lib.avatars[id];
    this.root = new THREE.Group();
    const mdl = cloneSkinned(a.scene);
    mdl.scale.setScalar(0.01);
    this.root.add(mdl);
    this.mdl = mdl;
    scene.add(this.root);
    this.ac = cube6();
    this.B = {};
    this.meshes = [];
    mdl.traverse((o) => {
      if (o.isBone) this.B[o.name.replace('Bip01_', '')] = o;
      if (o.isSkinnedMesh) {
        const n = o.material.name,
          t = a.t;
        let m;
        if (n === 'opacity')
          m = new THREE.MeshPhysicalMaterial({
            map: t.oc,
            roughness: 0.8,
            specularIntensity: 0.18,
            envMapIntensity: 0.3,
            side: THREE.DoubleSide,
            alphaTest: 0.36,
            alphaToCoverage: true,
          });
        else if (n === 'head')
          m = new THREE.MeshPhysicalMaterial({
            map: t.hc,
            normalMap: t.hn,
            roughnessMap: t.hr,
            roughness: 0.82,
            sheen: 0.35,
            sheenColor: new THREE.Color(0.5, 0.22, 0.15),
            sheenRoughness: 0.55,
            specularIntensity: 0.7,
          });
        else m = new THREE.MeshStandardMaterial({ map: t.bc, normalMap: t.bn, roughnessMap: t.br, roughness: 1 });
        o.material = patch(m, 'p', { ac: this.ac, key: n, skin: n === 'head' });
        o.castShadow = o.receiveShadow = true;
        o.frustumCulled = false;
        this.meshes.push(o);
      }
    });
    this.mixer = new THREE.AnimationMixer(mdl);
    this.act = {};
    this.cur = null;
    this.yaw = 0;
    this.pos = this.root.position;
    this.ik = 0;
    this.ikT = 0;
    this.lookW = 0;
    this.lookT = 0;
    this.look = new V();
    this.lookS = new V();
    this.rest = {};
    for (const k of [...EYE, 'MJaw']) this.rest[k] = this.B[k]?.quaternion.clone();
    this.blink = Math.random() * 4;
    this.seed = Math.random() * 100;
    this.t = this.seed;
    // hand frames, measured from the rig itself: along the fingers, toward the index finger, out of the back of the hand
    this.hand = {};
    for (const s of ['L', 'R']) {
      const f = this.B[s + '_Finger2'].position.clone().normalize(),
        sd = this.B[s + '_Finger1'].position.clone().sub(this.B[s + '_Finger4'].position);
      sd.addScaledVector(f, -sd.dot(f)).normalize();
      const up = new V().crossVectors(f, sd);
      if (s === 'L') up.negate();
      this.hand[s] = { f, sd, up: up.normalize() };
    }
    this.fingers = {};
    for (const s of ['L', 'R']) this.fingers[s] = [1, 2, 3, 4].map((i) => this.B[`${s}_Finger${i}`]);
  }
  a(n) {
    return (this.act[n] ??= this.mixer.clipAction(this.C[n].clip));
  }
  play(n, { fade = 0.35, rate = 1, at = null, loop = true } = {}) {
    const x = this.a(n);
    if (this.cur === n) {
      x.timeScale = rate;
      return x;
    }
    x.reset();
    x.enabled = true;
    x.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    x.clampWhenFinished = true;
    x.timeScale = rate;
    x.setEffectiveWeight(1);
    if (at !== null) x.time = at * this.C[n].dur;
    if (this.cur) {
      x.fadeIn(fade);
      this.act[this.cur].fadeOut(fade);
    }
    x.play();
    this.cur = n;
    return x;
  }
  // play a clip that moves the body (sit, stand): the group follows the captured root path exactly
  move(n, rate = 1) {
    this.play(n, { loop: false, fade: 0.22, rate });
    this.mv = { n, x0: this.pos.x, z0: this.pos.z, y0: this.yaw, err: null };
    return this.mv;
  }
  startFor(n, tx, tz, tyaw) {
    // where to stand so that clip n ends exactly on the target
    const e = this.C[n].end,
      y0 = tyaw - e[2],
      c = Math.cos(y0),
      s = Math.sin(y0),
      x = e[0] / 100,
      z = e[1] / 100;
    return { x: tx - (x * c + z * s), z: tz - (-x * s + z * c), yaw: y0 };
  }
  setYaw(y) {
    this.yaw = y;
    this.root.rotation.y = y;
  }
  update(dt) {
    this.t += dt;
    this.mixer.update(dt);
    if (this.mv) {
      const c = this.C[this.mv.n],
        f = Math.min(1, this.act[this.mv.n].time / c.dur) * (c.n - 1),
        i = Math.min(c.n - 2, Math.floor(f)),
        t = f - i,
        r = c.root,
        L = (k) => r[i * 3 + k] * (1 - t) + r[i * 3 + 3 + k] * t;
      const x = L(0) / 100,
        z = L(1) / 100,
        co = Math.cos(this.mv.y0),
        si = Math.sin(this.mv.y0);
      this.pos.x = this.mv.x0 + x * co + z * si;
      this.pos.z = this.mv.z0 - x * si + z * co;
      this.setYaw(this.mv.y0 + L(2));
      this.mv.k = f / (c.n - 1);
      if (this.mv.k >= 0.999) this.mv = null;
    }
    this.root.rotation.y = this.yaw;
  }
  post(dt, near) {
    // corrections after the mocap pose
    this.ik = damp(this.ik, this.ikT, 6, dt);
    this.lookW = damp(this.lookW, this.lookT, 4, dt);
    if (near) {
      this.blink -= dt;
      const b = this.asleep ? 1.25 : this.blink < 0.16 && this.blink > 0 ? Math.sin((this.blink / 0.16) * Math.PI) : 0;
      if (this.blink < 0) this.blink = 1.8 + Math.random() * 4.5;
      for (const k of EYE)
        if (this.B[k]) {
          this.B[k].quaternion.copy(this.rest[k]);
          if (b) this.B[k].quaternion.multiply(q1.setFromAxisAngle(v1.set(0, 0, 1), -0.5 * b));
        }
      if (this.talking && this.B.MJaw)
        this.B.MJaw.quaternion
          .copy(this.rest.MJaw)
          .multiply(q1.setFromAxisAngle(v1.set(0, 0, 1), 0.09 * Math.max(0, Math.sin(this.t * 13) * Math.sin(this.t * 4.1 + 1))));
    }
    this.root.updateMatrixWorld(true);
    this.hook?.(dt); // a game or another activity may place hands and feet (see fun/moves.js)
    if (this.lookW > 0.02) this.aim(dt);
    if (this.ik > 0.01 && this.keys) for (const s of ['L', 'R']) this.type(s);
  }
  aim(dt) {
    const h = this.B.Head,
      n = this.B.Neck;
    this.lookS.lengthSq() ? this.lookS.lerp(this.look, 1 - Math.exp(-5 * dt)) : this.lookS.copy(this.look);
    h.getWorldPosition(v1);
    v2.copy(this.lookS).sub(v1).normalize();
    h.getWorldQuaternion(q1);
    v3.set(0, 1, 0).applyQuaternion(q1);
    const an = v3.angleTo(v2),
      mx = 0.75;
    if (an < 0.01) return;
    const k = Math.min(1, mx / an) * this.lookW * (an > 2 ? 0 : 1);
    q2.setFromUnitVectors(v3, v2);
    q3.identity().slerp(q2, k);
    // the shoulders hang from the neck, so it stays still while something has placed the hands
    for (const [b, w] of this.hook
      ? [[h, 0.85]]
      : [
          [n, 0.4],
          [h, 0.6],
        ]) {
      q2.identity().slerp(q3, w);
      b.getWorldQuaternion(q1).premultiply(q2);
      b.parent.getWorldQuaternion(q2).invert();
      b.quaternion.copy(q2.multiply(q1));
      b.updateMatrixWorld(true);
    }
  }
  type(s) {
    const L = s === 'L',
      B = this.B,
      U = B[s + '_UpperArm'],
      F = B[s + '_Forearm'],
      H = B[s + '_Hand'],
      k = this.keys,
      tt = this.t,
      sg = L ? 1 : -1,
      busy = this.typing ? 1 : 0;
    // target on the keyboard, drifting along the rows, with small taps while typing
    const slow = Math.sin(tt * 0.9 + (L ? 0 : 2)) * 0.028 * busy,
      tap = Math.max(0, Math.sin(tt * (L ? 11.3 : 12.7) + this.seed)) * 0.006 * busy;
    let along = (L ? -0.085 : 0.085) + slow;
    if (!L && this.mouse) along = 0.3;
    v4.copy(k.p)
      .addScaledVector(k.right, along)
      .addScaledVector(k.fwd, -0.115 + Math.sin(tt * 1.7 + sg) * 0.008 * busy);
    v4.y += 0.062 + tap;
    const s0 = [U.quaternion.clone(), F.quaternion.clone(), H.quaternion.clone()];
    U.getWorldPosition(v1);
    F.getWorldPosition(v2);
    H.getWorldPosition(v3);
    const la = v1.distanceTo(v2),
      lb = v2.distanceTo(v3),
      d = new V().subVectors(v4, v1),
      D = Math.min(d.length(), la + lb - 0.004);
    d.normalize();
    const cosA = THREE.MathUtils.clamp((la * la + D * D - lb * lb) / (2 * la * D), -1, 1),
      pole = new V(0, -1, 0).addScaledVector(k.right, sg * -0.45).addScaledVector(k.fwd, -0.25);
    pole.addScaledVector(d, -pole.dot(d)).normalize();
    const e = new V()
        .copy(v1)
        .addScaledVector(d, la * cosA)
        .addScaledVector(pole, la * Math.sqrt(1 - cosA * cosA)),
      end = new V().copy(v1).addScaledVector(d, D);
    const turn = (b, from, to) => {
      q1.setFromUnitVectors(from.normalize(), to.normalize());
      b.getWorldQuaternion(q2).premultiply(q1);
      b.parent.getWorldQuaternion(q3).invert();
      b.quaternion.copy(q3.multiply(q2));
      b.updateMatrixWorld(true);
    };
    turn(U, v5.subVectors(v2, v1).clone(), new V().subVectors(e, v1));
    H.getWorldPosition(v3);
    F.getWorldPosition(v2);
    turn(F, v5.subVectors(v3, v2).clone(), new V().subVectors(end, v2));
    // hand flat over the keys, fingers forward and slightly down
    const h = this.hand[s],
      f = new V()
        .copy(k.fwd)
        .addScaledVector(k.right, sg * 0.16)
        .add(new V(0, -0.2, 0))
        .normalize(),
      up = new V(0, 1, 0).addScaledVector(f, -f.y).normalize(),
      sd = new V().crossVectors(f, up);
    m1.makeBasis(h.f, h.sd, h.up);
    const W = new THREE.Matrix4().makeBasis(f, L ? sd : sd.clone().negate(), up);
    W.multiply(m1.clone().transpose());
    q1.setFromRotationMatrix(W);
    H.parent.getWorldQuaternion(q2).invert();
    H.quaternion.copy(q2.multiply(q1));
    if (this.ik < 0.99) {
      U.quaternion.copy(s0[0].slerp(U.quaternion, this.ik));
      F.quaternion.copy(s0[1].slerp(F.quaternion, this.ik));
      H.quaternion.copy(s0[2].slerp(H.quaternion, this.ik));
    }
    this.fingers[s].forEach((b, i) => {
      const p = Math.max(0, Math.sin(tt * (9 + i * 1.7) + i * 2.1 + (L ? 0 : 4))) ** 3 * busy;
      q1.setFromAxisAngle(v5.set(0, 0, 1), 0.22 + p * 0.26);
      b.quaternion.slerp(q2.copy(this.fr(s, i)).multiply(q1), this.ik);
      const c = b.children[0];
      if (c) c.quaternion.slerp(q2.identity().multiply(q1.setFromAxisAngle(v5, 0.42)), this.ik);
    });
    U.updateMatrixWorld(true);
  }
  fr(s, i) {
    this._f ??= {};
    return (this._f[s + i] ??= this.fingers[s][i].quaternion.clone());
  }
  light() {
    const p = this.B.Spine2.getWorldPosition(v1);
    this.probes.sample(p.x, p.y, p.z, this.ac);
  }
}
