import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { U } from './core.js';
import { loadRoom } from './room.js';
import { loadPeople, damp, wrap } from './people.js';
import { Sim, ROSTER, STATE } from './sim.js';
import { Live } from './live.js';
import { officeFeed, hasFeed } from './feed.js';
import { Screens } from './screens.js';
import { startUsage, tokensOf, short } from './usage.js';

const $ = (i) => document.getElementById(i),
  T = window.__test || {},
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TOTAL = +document.body.dataset.bytes;
let got = 0;
const progress = (n) => {
  got += n;
  const p = Math.min(1, got / TOTAL);
  $('bar').style.width = p * 100 + '%';
  $('mb').textContent = `${(Math.min(got, TOTAL) / 1e6).toFixed(0)} of ${(TOTAL / 1e6).toFixed(0)} MB`;
};

// ---------------------------------------------------------------- renderer
const canvas = $('view');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (e) {
  $('msg').textContent =
    'This browser could not start 3D graphics. Turn on hardware acceleration, or open the page in Chrome, Edge or Firefox on a computer.';
  throw e;
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.NoToneMapping;
renderer.info.autoReset = false;
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(50, 1, 0.06, 160);
scene.background = new THREE.Color(0.62, 0.62, 0.6);
const composer = new EffectComposer(
  renderer,
  new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: T.samples ?? 4 }),
);
composer.addPass(new RenderPass(scene, camera));
// soft contact shadows where people, chairs and small things touch; only at full quality and inside the room
const ao = new GTAOPass(scene, camera, 256, 256);
ao.updateGtaoMaterial({
  radius: 0.22,
  distanceExponent: 1.4,
  thickness: 0.6,
  scale: 1.15,
  samples: 12,
  distanceFallOff: 0.6,
  screenSpaceRadius: false,
});
ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1.4, rings: 2, samples: 12 });
ao.blendIntensity = 0.72;
ao.enabled = false;
composer.addPass(ao);
{
  const draw = ao.render.bind(ao);
  ao.render = (...x) => {
    const off = [];
    const hide = (o) => {
      if (o?.visible) {
        o.visible = false;
        off.push(o);
      }
    };
    room.panes.forEach(hide);
    hide(room.view);
    hide(sim.blob);
    hide(ring);
    caps.forEach(hide);
    room.thin.forEach(hide);
    for (const a of sim.agents) for (const m of a.p.meshes) if (m.material.alphaTest) hide(m);
    draw(...x);
    off.forEach((o) => {
      o.visible = true;
    });
  };
}
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.05, 0.55, 1.6);
composer.addPass(bloom);
const grade = new ShaderPass(
  new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      toneMappingExposure: { value: 1.2 },
      time: { value: 0 },
      asp: { value: 1 },
      warm: { value: 0 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float time,asp,warm; varying vec2 vUv;
    #include <tonemapping_pars_fragment>
    float h(vec2 p){ p=fract(p*vec2(443.897,441.423)); p+=dot(p,p.yx+19.19); return fract((p.x+p.y)*p.x); }
    void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; vec2 d=(vUv-.5)*vec2(min(asp,1.6),1.); c*=1.-dot(d,d)*.34; c=AgXToneMapping(max(c,0.));
      c=clamp(c,0.,1.); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.16); c=pow(max(c,0.),vec3(1.13))*1.07;
      c=mix(c*12.92, 1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055, step(.0031308,c)); c+=(h(vUv*vec2(1920.,1080.)+fract(time)*61.)-.5)*.018; gl_FragColor=vec4(c,1.); }`,
    toneMapped: false,
  }),
);
grade.renderToScreen = true;
composer.addPass(grade);

// ---------------------------------------------------------------- quality: starts high, steps down only if frames are slow
const Q = { level: T.q ?? 3, auto: T.q === undefined, res: 1, mirror: true };
const mir = new THREE.WebGLRenderTarget(8, 8, {
  type: THREE.HalfFloatType,
  generateMipmaps: true,
  minFilter: THREE.LinearMipmapLinearFilter,
});
U.tMir.value = mir.texture;
function size() {
  const w = innerWidth,
    h = innerHeight,
    cap = [0, 0.8, 1.25, 2][Q.level];
  const pr = (T.dpr ?? Math.min(devicePixelRatio || 1, cap)) * Q.res;
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = w < h ? 68 : 50;
  camera.updateProjectionMatrix();
  grade.uniforms.asp.value = w / h;
  const s = Math.min(1, 1100 / (w * pr)) * (Q.level > 2 ? 1 : 0.6);
  mir.setSize(Math.round(w * pr * s), Math.round(h * pr * s));
  Q.mirror = Q.level > 1;
  U.uMirLod.value = 5.2 + Math.log2(Math.max(0.4, mir.width / 1100));
}
addEventListener('resize', size);

// ---------------------------------------------------------------- camera: goals set by input, eased every frame
const cam = { t: new THREE.Vector3(8.2, 1.15, -5.6), az: 0.95, po: 1.36, d: 6.2, k: 3 },
  goal = { t: new THREE.Vector3(8.2, 1.15, -5.6), az: 0.95, po: 1.36, d: 6.2 };
let follow = null,
  tour = 0;
// eye and target in floor-plan metres (x, height, y)
const VIEWS = {
  overview: { e: [9, 13.2, -8.6], t: [9, 0, 5.2] },
  desks: { e: [15.9, 1.75, 7.35], t: [9.4, 1.0, 4.2] },
  meeting: { e: [5.0, 1.72, 7.0], t: [2.7, 1.1, 9.5] },
  kitchen: { e: [11.9, 1.75, 7.2], t: [8.1, 1.05, 10.1] },
  lounge: { e: [6.7, 1.6, 4.9], t: [2.1, 0.72, 2.4] },
  board: { e: [13.0, 1.72, 6.75], t: [17.6, 1.35, 7.9] },
};
function look(e, t, k = 2.4) {
  const d = new THREE.Vector3(e[0] - t[0], e[1] - t[1], -(e[2] - t[2]));
  goal.t.set(t[0], t[1], -t[2]);
  goal.d = d.length();
  goal.po = Math.acos(d.y / goal.d);
  goal.az = cam.az + wrap(Math.atan2(d.x, d.z) - cam.az);
  cam.k = k;
}
function view(n) {
  follow = null;
  tour = 0;
  const v = VIEWS[n];
  let e = v.e;
  if (n === 'overview' && innerWidth < innerHeight) e = [9, 21, -13];
  look(e, v.t);
  mark(n);
}
const mark = (n) => document.querySelectorAll('#views button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === n));
const keys = {},
  drag = { on: 0, moved: 0 },
  ptr = new Map();
let pinch = 0;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  ptr.set(e.pointerId, [e.clientX, e.clientY]);
  drag.on = 1;
  drag.moved = 0;
  drag.pan = e.button === 2 || e.shiftKey;
  cam.k = 11;
  tour = 0;
  canvas.focus({ preventScroll: true });
});
canvas.addEventListener('pointermove', (e) => {
  hover.x = e.clientX;
  hover.y = e.clientY;
  if (!ptr.has(e.pointerId)) return;
  const p = ptr.get(e.pointerId),
    dx = e.clientX - p[0],
    dy = e.clientY - p[1];
  ptr.set(e.pointerId, [e.clientX, e.clientY]);
  drag.moved += Math.abs(dx) + Math.abs(dy);
  cam.k = 11;
  if (ptr.size === 2) {
    const [a, b] = [...ptr.values()],
      q = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch) zoom(pinch / q);
    pinch = q;
    pan(dx / 2, dy / 2);
    return;
  }
  if (drag.pan) pan(dx, dy);
  else {
    goal.az -= dx * 0.0052;
    goal.po = THREE.MathUtils.clamp(goal.po - dy * 0.0045, 0.18, 1.72);
  }
  if (drag.moved > 6) mark('');
});
const up = (e) => {
  ptr.delete(e.pointerId);
  if (ptr.size < 2) pinch = 0;
  if (!ptr.size) {
    drag.on = 0;
    if (drag.moved < 7 && e.type === 'pointerup') pickAt(e.clientX, e.clientY);
  }
};
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    zoom(Math.exp(THREE.MathUtils.clamp(e.deltaY, -120, 120) * 0.0013));
    cam.k = 9;
    tour = 0;
    mark('');
  },
  { passive: false },
);
const zoom = (f) => {
  goal.d = THREE.MathUtils.clamp(goal.d * f, 0.9, 24);
};
const pan = (dx, dy) => {
  follow = null;
  const s = goal.d * 0.0014,
    a = goal.az;
  goal.t.x += (-dx * Math.cos(a) - dy * Math.sin(a)) * s;
  goal.t.z += (dx * Math.sin(a) - dy * Math.cos(a)) * s;
  bound();
};
const bound = () => {
  goal.t.x = THREE.MathUtils.clamp(goal.t.x, 0.5, 17.5);
  goal.t.z = THREE.MathUtils.clamp(goal.t.z, -10.5, -0.5);
  goal.t.y = THREE.MathUtils.clamp(goal.t.y, 0, 2.6);
};
addEventListener('keydown', (e) => {
  if (/INPUT|BUTTON|SUMMARY/.test(e.target.tagName) && !/^Escape$/.test(e.key)) return;
  keys[e.key.toLowerCase()] = 1;
  if (e.key === 'Escape') select(null);
  if (/^Arrow/.test(e.key)) e.preventDefault();
});
addEventListener('keyup', (e) => {
  delete keys[e.key.toLowerCase()];
});
addEventListener('blur', () => {
  for (const k in keys) delete keys[k];
});
const eye = new THREE.Vector3(),
  LO = new THREE.Vector3(0.35, 0.25, -10.7),
  HI = new THREE.Vector3(17.7, 3.05, -0.45);
function moveCamera(dt) {
  const f = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0),
    r = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
  if (f || r) {
    follow = null;
    tour = 0;
    cam.k = 8;
    const s = 3.2 * dt,
      a = cam.az;
    goal.t.x += (-Math.sin(a) * f + Math.cos(a) * r) * s;
    goal.t.z += (-Math.cos(a) * f - Math.sin(a) * r) * s;
    bound();
    mark('');
  }
  if (tour && !calm) goal.az += dt * 0.035;
  if (follow) {
    follow.p.B.Spine2.getWorldPosition(goal.t);
    goal.t.y = follow.seat ? 1.0 : 1.18;
  }
  const k = cam.k;
  cam.t.x = damp(cam.t.x, goal.t.x, k, dt);
  cam.t.y = damp(cam.t.y, goal.t.y, k, dt);
  cam.t.z = damp(cam.t.z, goal.t.z, k, dt);
  cam.az = damp(cam.az, goal.az, k, dt);
  cam.po = damp(cam.po, goal.po, k, dt);
  cam.d = damp(cam.d, goal.d, k, dt);
  eye.set(Math.sin(cam.po) * Math.sin(cam.az), Math.cos(cam.po), Math.sin(cam.po) * Math.cos(cam.az));
  let d = cam.d;
  if (goal.d < 8.2)
    for (const a of ['x', 'y', 'z']) {
      const v = eye[a];
      if (v > 1e-4) d = Math.min(d, Math.max(0.4, (HI[a] - cam.t[a]) / v));
      else if (v < -1e-4) d = Math.min(d, Math.max(0.4, (LO[a] - cam.t[a]) / v));
    }
  cam.sd = cam.sd === undefined ? d : d < cam.sd ? damp(cam.sd, d, 14, dt) : damp(cam.sd, d, 6, dt);
  camera.position.copy(cam.t).addScaledVector(eye, cam.sd);
  camera.lookAt(cam.t);
  camera.updateMatrixWorld();
}

// ---------------------------------------------------------------- floor reflection
const vc = new THREE.PerspectiveCamera(),
  pl = new THREE.Plane(),
  cp = new THREE.Vector4(),
  qv = new THREE.Vector4(),
  bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
function reflect() {
  const on = Q.mirror && camera.position.y > 0.1 && camera.position.y < 3.4;
  U.uMirOn.value = on ? 1 : 0;
  if (!on) return;
  const p = camera.position,
    tg = cam.t;
  vc.position.set(p.x, -p.y, p.z);
  vc.up.set(0, -1, 0).multiplyScalar(-1);
  vc.up.set(0, 1, 0);
  const f = new THREE.Vector3(tg.x - p.x, -(tg.y - p.y), tg.z - p.z).add(vc.position);
  vc.lookAt(f);
  vc.updateMatrixWorld();
  vc.projectionMatrix.copy(camera.projectionMatrix);
  U.uMirM.value.copy(bias).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
  pl.set(new THREE.Vector3(0, 1, 0), -0.03).applyMatrix4(vc.matrixWorldInverse);
  cp.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
  const m = vc.projectionMatrix,
    e = m.elements;
  qv.set((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  cp.multiplyScalar(2 / cp.dot(qv));
  e[2] = cp.x;
  e[6] = cp.y;
  e[10] = cp.z + 1;
  e[14] = cp.w;
  room.room.userData.floor.visible = false;
  sim.blob.visible = false;
  for (const g of room.panes) g.visible = false;
  ring.visible = false;
  renderer.setRenderTarget(mir);
  renderer.clear();
  renderer.render(scene, vc);
  renderer.setRenderTarget(null);
  room.room.userData.floor.visible = true;
  sim.blob.visible = true;
  for (const g of room.panes) g.visible = true;
  ring.visible = !!sel;
}

// ---------------------------------------------------------------- time of day and reflections of the room
let room,
  sim,
  scr,
  env,
  pm,
  cube,
  cubeCam,
  tod = 1,
  envDirty = 0;
const ring = new THREE.Mesh(
  new THREE.RingGeometry(0.36, 0.395, 64).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0x35c7a5, transparent: true, opacity: 0.9, depthWrite: false }),
);
ring.renderOrder = 2;
ring.visible = false;
scene.add(ring);
function light(v) {
  // v: 1 = mid-morning, 0 = after dark
  tod = v;
  const d = Math.pow(v, 1.7);
  U.uDay.value = 0.012 + d * 0.988;
  U.uDayCol.value.setRGB(1, 1, 1).lerp(new THREE.Color(0.62, 0.78, 1.25), 1 - v);
  if (v > 0.25 && v < 0.8) U.uDayCol.value.multiply(new THREE.Color(1.08, 0.97, 0.86));
  U.uLamp.value = 1.12 - 0.3 * v;
  const s = Math.max(0, (v - 0.22) / 0.78);
  room.sun.intensity = 8.5 * s * s;
  room.sun.color.setRGB(1, 0.72 + 0.17 * s, 0.44 + 0.3 * s);
  room.view.material.uniforms.day.value = d;
  grade.uniforms.toneMappingExposure.value = 1.14 + (1 - v) * 0.2;
  for (const m of room.glow) m.emissiveIntensity = m.userData.e * (m.userData.e < 1 ? 1.4 - 0.6 * v : 1);
  scr.dm.emissiveIntensity = 0.72 + 0.5 * v;
  envDirty = 1;
  scr.light(room.probes);
  room.door?.light(v);
  for (const q of sim.seats) q.lit = 0;
}
function captureEnv() {
  envDirty = 0;
  const old = env,
    h = sim.agents.map((a) => a.p.root);
  h.forEach((o) => {
    o.visible = false;
  });
  for (const g of room.panes) g.visible = false;
  ring.visible = false;
  const c = ceilHidden;
  showCeil(true);
  const mo = U.uMirOn.value;
  U.uMirOn.value = 0;
  cubeCam.position.copy(U.uEnvPos.value);
  cubeCam.update(renderer, scene);
  env = pm.fromCubemap(cube.texture);
  scene.environment = env.texture;
  old?.dispose();
  room.glass.uniforms.env.value = cube.texture;
  U.uMirOn.value = mo;
  if (c) showCeil(false);
  h.forEach((o) => {
    o.visible = true;
  });
  for (const g of room.panes) g.visible = true;
  ring.visible = !!sel;
}
let ceilHidden = false;
function showCeil(on) {
  ceilHidden = !on;
  for (const m of room.ceil) {
    m.material.colorWrite = on;
    m.material.depthWrite = on;
  }
}

// ---------------------------------------------------------------- picking, selection and panels
const hover = { x: -1, y: -1, a: null },
  ray = new THREE.Raycaster(),
  caps = [];
let sel = null;
function hit(x, y) {
  ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
  const h = ray.intersectObjects(caps, false)[0];
  return h ? h.object.userData.a : null;
}
function pickAt(x, y) {
  const a = hit(x, y);
  if (a) select(a);
}
function select(a) {
  sel = a;
  follow = a;
  ring.visible = !!a;
  document.body.classList.toggle('open', !!a);
  $('panel').hidden = !a;
  if (!a) {
    followed();
    return;
  }
  tour = 0;
  mark('');
  cam.k = 2.6;
  const seated = !!a.seat,
    off = seated ? (a.state === 'meet' || a.home?.kind === 'meet' ? 0.9 : 2.45) : 0.55;
  let best = null;
  for (const s of [1, -1])
    for (const o of [off, off + 0.5, off - 0.5, 1.6]) {
      const az = a.p.yaw + o * s,
        d = seated ? 2.5 : 3.0,
        x = a.p.pos.x + Math.sin(az) * d,
        z = a.p.pos.z + Math.cos(az) * d,
        out = Math.max(0, 0.5 - x, x - 17.5) + Math.max(0, z + 0.6, -10.5 - z),
        wall = (a.p.pos.x < 5.4 && a.p.pos.z < -6) !== (x < 5.4 && z < -6) ? 2 : 0,
        c = out * 3 + wall + Math.abs(wrap(az - cam.az)) * 0.12 + Math.abs(o - off) * 0.4;
      if (!best || c < best.c) best = { c, az, d };
    }
  goal.az = cam.az + wrap(best.az - cam.az);
  goal.d = best.d;
  goal.po = seated ? 1.18 : 1.36;
  followed();
  $('list')
    .querySelectorAll('button')
    .forEach((b) => b.setAttribute('aria-current', b.dataset.i == a.i));
  panel(true);
  if (innerWidth < 760) document.body.classList.remove('roster');
}
const followed = () => {
  const b = $('follow'),
    on = follow && follow === sel;
  b.setAttribute('aria-pressed', !!on);
  b.textContent = on ? 'Following' : 'Follow';
};
const el = (t, c, x) => {
  const e = document.createElement(t);
  if (c) e.className = c;
  if (x !== undefined) e.textContent = x;
  return e;
};
let last = '';
function panel(force) {
  const a = sel;
  if (!a) return;
  followed();
  if (a.real) return livePanel(a);
  const st = STATE[a.state],
    key = a.state + a.task + a.doing + a.log[0]?.t + (a.q ? 1 : 0);
  $('pbar').style.width = Math.round(a.prog * 100) + '%';
  $('ppc').textContent = Math.round(a.prog * 100) + '%';
  if (!force && key === last) return;
  last = key;
  $('pname').textContent = a.name;
  $('prole').textContent = a.role;
  $('pstate').textContent = st[0];
  $('pstate').style.setProperty('--c', st[1]);
  $('ptask').textContent = a.task;
  $('pdoing').textContent = a.doing[0].toUpperCase() + a.doing.slice(1);
  $('ask').hidden = !a.q;
  if (a.q) {
    $('askq').textContent = a.q.q;
    const [y, n] = $('askb').children;
    y.textContent = a.q.yes;
    n.textContent = a.q.no;
  }
  $('plog').replaceChildren(
    ...a.log.slice(0, 6).map((l) => {
      const li = el('li'),
        s = Math.max(0, Math.round(sim.clock - l.t));
      li.append(el('span', '', l.text), el('time', '', s < 60 ? 'just now' : `${Math.floor(s / 60)} min ago`));
      return li;
    }),
  );
}
function roster() {
  if (live) header();
  const W = sim.waiting || [];
  $('more').hidden = !W.length;
  if (W.length)
    $('more').textContent =
      `${W.length} more ${W.length > 1 ? 'are' : 'is'} working, but the room is full: ${W.map((x) => `${x.name} (${x.text})`).join(', ')}`;
  const need = sim.agents.filter(asks).length + (sim.waiting || []).filter((x) => x.state === 'need').length;
  $('need').textContent = need ? (need > 1 ? `${need} agents need you` : '1 agent needs you') : 'Nobody is waiting on you';
  $('need').classList.toggle('on', !!need);
  $('rosterb').classList.toggle('on', !!need);
  const order = [...sim.agents].sort((a, b) => (asks(b) ? 1 : 0) - (asks(a) ? 1 : 0) || a.i - b.i),
    L = $('list');
  order.forEach((a, i) => {
    const b = a.btn,
      s = STATE[a.state];
    if (L.children[i] !== b.parentNode) L.insertBefore(b.parentNode, L.children[i]);
    if (b._s !== a.state + a.doing + a.name) {
      b._s = a.state + a.doing + a.name;
      b.children[1].textContent = a.name;
      b.classList.toggle('sub', !!a.d?.parent);
      b.children[0].style.background = s[1];
      b.children[2].textContent = asks(a)
        ? 'Needs you'
        : a.state === 'work' || a.real
          ? a.doing[0].toUpperCase() + a.doing.slice(1)
          : s[0];
      b.classList.toggle('need', asks(a));
    }
  });
}
const asks = (a) => !!a.q || a.state === 'need',
  tv = new THREE.Vector3();
const boxes = [];
function tags() {
  boxes.length = 0;
  for (const a of sim.agents) {
    a.p.B.Head.getWorldPosition(tv);
    a.far = (a === sel ? -9 : asks(a) ? -5 : a === hover.a ? -7 : 0) + tv.distanceTo(camera.position) - (a.shown ? 0.35 : 0);
  }
  for (const a of [...sim.agents].sort((x, y) => x.far - y.far)) {
    a.p.B.Head.getWorldPosition(tv);
    tv.y += a.seat ? 0.27 : 0.29;
    const d = tv.distanceTo(camera.position);
    tv.project(camera);
    const on = tv.z < 1 && Math.abs(tv.x) < 1.05 && Math.abs(tv.y) < 1.05,
      t = a.tag;
    const big = a === sel || a === hover.a || asks(a);
    const o = !on ? 0 : big ? 1 : d < 7 ? 1 : d > 13 && camera.position.y < 3.4 ? 0.0 : 0.85;
    const X = ((tv.x + 1) / 2) * innerWidth,
      Y = ((1 - tv.y) / 2) * innerHeight,
      w = (a.tw || 90) / 2 + 2,
      vis = o && (big || !boxes.some((b) => Math.abs(b[0] - X) < b[2] + w && Math.abs(b[1] - Y) < 27));
    a.shown = !!vis;
    t.style.opacity = vis ? o : 0;
    t.style.visibility = vis ? 'visible' : 'hidden';
    if (!vis) continue;
    boxes.push([X, Y, w]);
    t.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) translate(-50%,-100%)`;
    t.style.zIndex = big ? 5 : 1;
    t.classList.toggle('full', !!big);
    const c = STATE[a.state],
      key = a.state + a.name + (a.real ? a.doing : '');
    if (t._s !== key) {
      t._s = key;
      t.children[1].textContent = a.name;
      t.style.setProperty('--c', c[1]);
      t.children[2].textContent = a.real ? a.doing : c[0];
      t.classList.toggle('need', a.state === 'need');
      a.tw = 0;
    }
    if (!a.tw || a.tb !== big) {
      a.tb = big;
      a.tw = t.offsetWidth;
    }
  }
}

// ---------------------------------------------------------------- start
async function start() {
  live = !T.demo && !/[?&]demo\b/.test(location.search) && (await hasFeed());
  document.body.classList.toggle('live', live);
  header();
  startUsage(live);
  const all = [...new Set(ROSTER.map((r) => r.av))];
  const [r, lib] = await Promise.all([loadRoom(scene, progress), loadPeople(all, progress)]);
  room = r;
  $('msg').textContent = 'Setting the lights';
  sim = live ? new Live(lib, room, scene) : new Sim(lib, room, scene);
  scr = new Screens(room, scene);
  pm = new THREE.PMREMGenerator(renderer);
  cube = new THREE.WebGLCubeRenderTarget(T.cube ?? 256, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  cubeCam = new THREE.CubeCamera(0.05, 160, cube);
  const cg = new THREE.CapsuleGeometry(0.3, 1.15, 3, 8),
    cm = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const join = (a) => {
    const c = new THREE.Mesh(cg, cm);
    c.userData.a = a;
    c.layers.set(3);
    scene.add(c);
    caps.push(c);
    a.cap = c;
    const t = el('div', 'tag');
    t.append(el('i'), el('b', '', a.name), el('span', '', ''));
    $('tags').append(t);
    a.tag = t;
    const li = el('li'),
      b = el('button');
    b.type = 'button';
    b.dataset.i = a.i;
    b.append(el('i'), el('b', '', a.name), el('span', '', a.role));
    b.onclick = () => select(a);
    li.append(b);
    $('list').append(li);
    a.btn = b;
  };
  sim.onJoin = join;
  sim.onLeave = (a) => {
    if (sel === a) {
      select(null);
      view('desks'); // don't leave the camera staring at the door
    }
    if (hover.a === a) hover.a = null;
    a.cap.removeFromParent();
    caps.splice(caps.indexOf(a.cap), 1);
    a.tag.remove();
    a.btn.parentNode.remove();
  };
  sim.agents.forEach(join);
  ray.layers.set(3);
  sim.onEvent = () => {};
  size();
  light(1);
  sim.update(1 / 60, camera.position);
  renderer.shadowMap.needsUpdate = true;
  captureEnv();
  captureEnv();
  moveCamera(1);
  look(...Object.values(T.view || { e: [15.9, 1.72, 7.35], t: [9.4, 1.0, 4.4] }), 1.5);
  if (!T.view) {
    cam.az = goal.az - 0.5;
    cam.po = goal.po - 0.1;
    cam.d = goal.d + 1.5;
    cam.t.copy(goal.t);
  } else {
    Object.assign(cam, { az: goal.az, po: goal.po, d: goal.d, sd: undefined });
    cam.t.copy(goal.t);
  }
  $('msg').textContent = 'Warming up';
  await renderer.compileAsync(scene, camera);
  tour = T.view ? 0 : 1;
  if (live) {
    const first = new Promise((ok) => {
      stopFeed = officeFeed().start({
        onStatus: (x) => {
          if (x !== link) {
            link = x;
            header();
          }
        },
        onData: (d) => {
          offset = Date.now() - d.now;
          sim.feed(d);
          header();
          ok();
        },
      });
    });
    await Promise.race([first, new Promise((ok) => setTimeout(ok, 3000))]);
  }
  window.office = {
    sim,
    room,
    scene,
    camera,
    renderer,
    cam,
    goal,
    view,
    look,
    select,
    light,
    Q,
    size,
    frame,
    scr,
    agents: sim.agents,
    get sel() {
      return sel;
    },
    U,
  };
  frame(0, true);
  frame(16);
  document.body.classList.add('ready');
  if (!T.manual) requestAnimationFrame(loop);
}
let live = false,
  link = 'lost',
  offset = 0,
  stopFeed = null;
const TOOLS = { 'claude-code': 'Claude Code', codex: 'Codex' };
function header() {
  const n = sim?.stats?.agents?.length || 0,
    h = $('mode'),
    e = $('empty');
  $('dot').className = !live ? 'demo' : link === 'live' ? 'on' : 'off';
  h.textContent = !live
    ? 'Demo with invented agents'
    : link !== 'live'
      ? 'The office program has stopped. Trying again'
      : n
        ? `Live, ${n} agent${n > 1 ? 's' : ''}`
        : 'Live, nobody is here yet';
  $('need').hidden = live && !n;
  e.hidden = !(live && link === 'live' && !n);
  const s = sim?.stats;
  $('emptyt').textContent = s?.events
    ? "Everyone has gone home. Start Claude Code and they'll come back."
    : "Start Claude Code, or send a message in a session that's open, and someone will walk in.";
  $('hook').hidden = !!s?.events;
}
const ago = (ms) => {
    const s = Math.max(0, ms / 1000);
    return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : `${Math.floor(s / 3600)} h ago`;
  },
  lasted = (ms) => {
    const s = Math.max(0, ms / 1000);
    return s < 60
      ? `${Math.round(s)} s`
      : s < 3600
        ? `${Math.floor(s / 60)} min`
        : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
  };
function livePanel(a) {
  // what a real agent's card says; every word comes from the feed
  const d = a.d,
    st = STATE[a.state],
    now = Date.now() - offset,
    boss = d.parent && sim.stats.agents.find((x) => x.id === d.parent),
    kids = sim.stats.agents.filter((x) => x.parent === d.id),
    used = tokensOf(d.id);
  $('pname').textContent = d.name;
  $('prole').textContent = [
    TOOLS[d.source] || d.role,
    boss ? `helper of ${boss.name}` : d.account !== 'default' ? d.account : '',
    d.provider &&
    !(d.source === 'claude-code' && d.provider === 'Anthropic') &&
    !(d.source === 'codex' && d.provider === 'OpenAI')
      ? d.provider
      : '',
  ]
    .filter(Boolean)
    .join(', ');
  $('pstate').textContent = `${st[0]} for ${lasted(now - d.since)}`;
  $('pstate').style.setProperty('--c', st[1]);
  $('pth').textContent = 'Now';
  $('ptask').textContent = d.text;
  $('pdoing').textContent = d.ask ? `You asked: ${d.ask}` : '';
  $('prog').hidden = !d.tasks;
  if (d.tasks) {
    const v = Math.min(1, d.done / d.tasks);
    $('pbar').style.width = v * 100 + '%';
    $('ppc').textContent = `${d.done} of ${d.tasks}`;
  }
  $('ask').hidden = !d.need;
  if (d.need) {
    $('askq').textContent = 'Answer it where this session is running. The office only watches.';
    $('askb').hidden = true;
  }
  const f = [
    ['Folder', d.project],
    ['Model', d.model],
    ['AI service', d.provider],
    ['Tokens', used && `${short(used.in + used.write)} in, ${short(used.out)} out`],
    ['Steps taken', d.tools],
    ['Failed steps', d.errors],
    ['Helpers', kids.map((k) => k.name).join(', ')],
  ].filter((x) => x[1]);
  $('facts').hidden = false;
  $('facts').replaceChildren(...f.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]));
  $('plogh').textContent = 'Recent activity';
  $('plog').replaceChildren(
    ...d.log.slice(0, 8).map((l) => {
      const li = el('li');
      li.append(el('span', '', l.text), el('time', '', ago(now - l.ts)));
      return li;
    }),
  );
}
let prev = 0,
  ft = [],
  fn = 0;
const stats = { fps: 0, ms: 0 };
function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden) {
    prev = now;
    return;
  }
  const raw = now - (prev || now - 16);
  prev = now;
  tune(raw);
  let r = Math.min(raw, 500);
  while (r > 60) {
    frame(50, false, true);
    r -= 50;
  }
  frame(r);
}
function tune(ms) {
  ft.push(ms);
  if (ft.length < 50 && !(ft.length > 5 && ft.reduce((a, b) => a + b) > 2500)) return;
  const s = [...ft].sort((a, b) => a - b),
    med = s[s.length >> 1];
  stats.ms = med;
  stats.fps = 1000 / med;
  ft = [];
  $('fps').textContent = `${Math.round(stats.fps)} frames a second, ${['', 'light', 'balanced', 'full'][Q.level]} quality`;
  if (!Q.auto || ++fn < 2) return;
  if (med > 21) {
    if (Q.level > 1) Q.level -= med > 48 ? Q.level - 1 : 1;
    else if (Q.res > 0.6) Q.res = Math.max(0.6, Q.res - (med > 48 ? 0.4 : 0.15));
    else {
      $('slow').hidden = med < 90;
      return;
    }
    fn = 0;
    size();
  }
}
let acc = 0,
  fc = 0;
function frame(ms, first, dry) {
  const dt = ms / 1000;
  fc++;
  renderer.info.reset();
  sim.update(first ? 1 / 60 : dt, camera.position);
  moveCamera(dt);
  scr.update(first ? 1 : dt, sim);
  const hi = camera.position.y > 3.3 || camera.position.z > -0.3;
  if (hi !== ceilHidden) showCeil(!hi);
  scene.background.setRGB(0.6 * tod + 0.05, 0.6 * tod + 0.055, 0.59 * tod + 0.07);
  for (const a of sim.agents) {
    a.cap.position.set(a.p.pos.x, a.seat ? 0.7 : 0.88, a.p.pos.z);
    a.cap.updateMatrixWorld();
  }
  if (sel) {
    ring.position.set(sel.p.pos.x, 0.022, sel.p.pos.z);
    ring.material.color.set(asks(sel) ? 0xf09020 : 0x35c7a5);
  }
  if (Q.level > 1 || fc % 3 === 0) renderer.shadowMap.needsUpdate = true;
  if (envDirty && performance.now() - (captureEnv.t || 0) > 140) {
    captureEnv.t = performance.now();
    captureEnv();
  }
  if (!dry) {
    ao.enabled = Q.ao !== false && Q.level > 2 && !ceilHidden;
    reflect();
    grade.uniforms.time.value = calm ? 0 : (performance.now() / 1000) % 10;
    composer.render(dt);
  }
  acc += ms;
  tags();
  if (acc > 240 || first) {
    acc = 0;
    roster();
    panel();
    if (hover.x >= 0 && !drag.on) {
      hover.a = hit(hover.x, hover.y);
      canvas.style.cursor = hover.a ? 'pointer' : 'grab';
    }
  }
}
document.querySelectorAll('#views button').forEach((b) => (b.onclick = () => view(b.dataset.v)));
$('close').onclick = () => select(null);
$('follow').onclick = () => {
  follow = follow ? null : sel;
  followed();
};
[...$('askb').children].forEach(
  (b) =>
    (b.onclick = () => {
      if (sel) {
        sim.answer(sel, b.textContent);
        $('ask').hidden = true;
      }
    }),
);
$('need').onclick = () => {
  const a = sim.agents.filter(asks),
    b = a[(a.indexOf(sel) + 1) % a.length];
  if (b) select(b);
};
$('rosterb').onclick = () => document.body.classList.toggle('roster');
$('tod').oninput = (e) => light(+e.target.value / 100);
$('about').onclick = () => $('info').showModal();
$('infox').onclick = () => $('info').close();
start().catch((e) => {
  console.error(e);
  $('msg').textContent = 'The office could not load. Reload the page to try again.';
});
