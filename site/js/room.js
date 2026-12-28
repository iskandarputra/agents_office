// The room: baked meshes, glass, view outside, live screens and pictures.
import * as THREE from 'three';
import { entrance, cut } from './entrance.js';
import { U, getJSON, unb64, tex, geom, patch, Probes, cube6 } from './core.js';

export const SUN = new THREE.Vector3(-0.42, -0.52, -0.78).normalize(); // direction sunlight travels

const SPECIAL = {
  sofa__GlamVelvetSofa_fabric_navy: (t) =>
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0.016, 0.035, 0.075),
      roughness: 0.8,
      normalMap: t.sofa_n,
      normalScale: new THREE.Vector2(0.8, 0.8),
      sheen: 1,
      sheenColor: new THREE.Color(0.1, 0.19, 0.36),
      sheenRoughness: 0.42,
    }),
  sofa__GlamVelvetSofa_feet: () =>
    new THREE.MeshStandardMaterial({ color: new THREE.Color(0.75, 0.55, 0.32), metalness: 1, roughness: 0.32 }),
  sofa__GlamVelvetSofa_legs: () => new THREE.MeshStandardMaterial({ color: new THREE.Color(0.02, 0.02, 0.02), roughness: 0.4 }),
  sheen__fabric_Mystere_Mango_Velvet: (t) =>
    new THREE.MeshPhysicalMaterial({
      map: t.sheen_c,
      color: new THREE.Color(0.56, 0.15, 0.065),
      roughness: 0.85,
      normalMap: t.sheen_n,
      sheen: 1,
      sheenColor: new THREE.Color(0.36, 0.11, 0.05),
      sheenRoughness: 0.4,
    }),
  sheen__wood_Brown: (t) =>
    new THREE.MeshStandardMaterial({ map: t.swood_c, color: new THREE.Color(0.16, 0.085, 0.045), roughness: 0.45 }),
  sheen__metal: () => new THREE.MeshStandardMaterial({ color: new THREE.Color(0.28, 0.26, 0.23), metalness: 1, roughness: 0.35 }),
  pplant__base: (t) => new THREE.MeshStandardMaterial({ map: t.pot_c, normalMap: t.pot_n, roughness: 0.8 }),
  pplant__leaves: (t) =>
    new THREE.MeshStandardMaterial({
      map: t.pleaf_c,
      normalMap: t.pleaf_n,
      roughness: 0.5,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    }),
};

export async function loadRoom(scene, onBytes, base = '') {
  const names = [
    'floor_c',
    'floor_n',
    'floor_r',
    'carpet_c',
    'carpet_n',
    'rug_c',
    'rug_n',
    'plaster_n',
    'concrete_c',
    'concrete_n',
    'concrete_r',
    'oak_c',
    'oak_n',
    'oak_r',
    'walnut_c',
    'marble_c',
    'felt_c',
    'felt_n',
    'fabric_c',
    'fabric_n',
    'pot_c',
    'pot_n',
    'sheen_c',
    'sheen_n',
    'sofa_n',
    'pleaf_c',
    'pleaf_n',
    'swood_c',
  ];
  const T = {},
    lm = {};
  const [json, chairJ, cityD, cityN] = await Promise.all([
    getJSON(base + 'room.json', onBytes),
    getJSON(base + 'chair.json', onBytes),
    tex(base + 'tex/city_day.webp', { srgb: true, repeat: false }),
    tex(base + 'tex/city_dusk.webp', { srgb: true, repeat: false }),
    ...names.map((n) =>
      tex(base + `tex/${n}.webp`, { srgb: n.endsWith('_c') }).then((t) => {
        T[n] = t;
        onBytes?.(2e5);
      }),
    ),
    ...['A_D', 'A_L', 'B_D', 'B_L'].map((n) =>
      tex(base + `tex/lm_${n}.jpg`, { srgb: true, repeat: false, aniso: 1 }).then((t) => {
        t.generateMipmaps = false;
        t.minFilter = THREE.LinearFilter;
        lm[n] = t;
        onBytes?.(1.5e6);
      }),
    ),
  ]);
  const buf = unb64(json.data),
    probes = new Probes(json.probes, json.layout.probes),
    M = json.mats;
  const glow = [],
    ceil = [],
    room = new THREE.Group();
  scene.add(room);

  const make = (e) => {
    const k = e.mat,
      d = M[k];
    let m;
    if (SPECIAL[k]) m = SPECIAL[k](T);
    else {
      m = new THREE.MeshStandardMaterial({ roughness: d.r ? 1 : (d.rough ?? 0.5), metalness: d.metal || 0 });
      m.color.setRGB(...(d.tint || [1, 1, 1]));
      if (d.c) m.map = T[d.c];
      if (d.r) m.roughnessMap = T[d.r];
      if (d.n) {
        m.normalMap = T[d.n];
        m.normalScale.setScalar(d.n === 'plaster_n' ? 0.13 : d.ns);
      }
      if (d.leaf) m.side = THREE.DoubleSide;
      if (d.emit || d.emit2) {
        m.emissive.copy(m.color);
        m.userData.e = d.emit ? (k === 'glowwarm' ? 5 : 7) : 0.85;
        if (d.emit) m.color.setScalar(0.02);
        glow.push(m);
      }
    }
    m.dithering = true;
    m.envMapIntensity = 1;
    patch(m, e.kind, {
      lmD: lm[e.atlas + '_D'],
      lmL: lm[e.atlas + '_L'],
      range: json.range,
      col: e.col !== undefined,
      mirror: k === 'floor',
      ...(e.grp === 'arch' && (k === 'accent' || k === 'blackmatte') ? { extra: cut, key: 'cut' } : {}),
    });
    return m;
  };
  for (const e of json.meshes) {
    if (e.mat === 'sheen__label') continue;
    const m = new THREE.Mesh(geom(e, buf), make(e));
    m.name = e.name;
    m.matrixAutoUpdate = false;
    if (e.grp === 'arch' && e.mat === 'felt') m.material.color.multiplyScalar(0.3);
    m.castShadow = !M[e.mat]?.emit && e.mat !== 'floor';
    m.receiveShadow = true;
    if (e.grp === 'ceil') ceil.push(m);
    if (e.mat === 'floor') room.userData.floor = m;
    room.add(m);
  }
  // task chair, one light set per chair because chairs move
  const cb = unb64(chairJ.data),
    cg = chairJ.meshes.map((e) => [e.mat, geom(e, cb)]);
  const chairMat = (k, ac, tint) => {
    const d = M[k],
      m = new THREE.MeshStandardMaterial({ roughness: d.rough ?? 0.5, metalness: d.metal || 0 });
    m.color.setRGB(...(k === 'fabric' && tint ? tint : d.tint));
    if (d.c) {
      m.map = T[d.c];
      m.normalMap = T[d.n];
      m.normalScale.setScalar(d.ns);
    }
    return patch(m, 'p', { ac, ao: true });
  };
  const makeChair = (tint) => {
    const g = new THREE.Group(),
      ac = cube6();
    g.userData.ac = ac;
    for (const [k, ge] of cg) {
      const m = new THREE.Mesh(ge, chairMat(k, ac, tint));
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    scene.add(g);
    return g;
  };

  // view outside: a rendered street panorama for day and dusk
  const sg = new THREE.SphereGeometry(70, 48, 24, 0, Math.PI, Math.PI / 4, Math.PI / 2);
  const view = new THREE.Mesh(
    sg,
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { a: { value: cityD }, b: { value: cityN }, day: { value: 1 } },
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform sampler2D a,b; uniform float day; void main(){ vec3 n=normalize(d);
      vec2 uv=vec2(.5-atan(n.x,n.z)/3.14159265, asin(n.y)/1.57079633+.5);
      vec3 c=mix(texture2D(b,uv).rgb*1.15, texture2D(a,uv).rgb*3.2, day); gl_FragColor=vec4(c,1.); }`,
    }),
  );
  view.position.set(9, 1.7, 1);
  view.frustumCulled = false;
  scene.add(view);

  // glass partitions: reflection only, stronger at a grazing angle, with a faint manifestation band
  const gm = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { env: { value: null }, band: { value: 1 }, uEnvPos: U.uEnvPos, uBoxMin: U.uBoxMin, uBoxMax: U.uBoxMax },
    vertexShader:
      'varying vec3 w,n; varying vec2 u; void main(){ u=uv; vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; n=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: `varying vec3 w,n; varying vec2 u; uniform samplerCube env; uniform float band; uniform vec3 uEnvPos,uBoxMin,uBoxMax;
      void main(){ vec3 v=normalize(w-cameraPosition), N=normalize(n); float c=abs(dot(v,N)); vec3 r=reflect(v,N);
        vec3 s=mix(vec3(1e-4),r,step(1e-4,abs(r))), f=max((uBoxMax-w)/s,(uBoxMin-w)/s); vec3 b=w+r*min(min(f.x,f.y),f.z)-uEnvPos;
        float F=.05+.95*pow(1.-c,5.); vec3 e=textureCube(env,b).rgb;
        float bd=band*smoothstep(.0,.004,u.y-.345)*smoothstep(.0,.004,.40-u.y)*step(.35,fract(u.x*60.));
        float al=clamp(F+.025+bd*.32,0.,1.); gl_FragColor=vec4((e*F+vec3(.75)*bd*.2)/max(al,.001),al); }`,
  });
  const clear = gm.clone();
  clear.uniforms = { ...gm.uniforms, band: { value: 0 } };
  const panes = [];
  const pane = (p, s, rz, band) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s[0], s[1]), band ? gm : clear);
    m.position.set(p[0], p[2], -p[1]);
    m.rotation.y = rz;
    m.renderOrder = 3;
    scene.add(m);
    panes.push(m);
  };
  json.layout.glass.forEach((g) => pane(g.p, g.s, g.rz, g.band));
  pane([9, 0.01, 1.8], [18, 3.4], 0);

  // sunlight: real time, so people and chairs cast true shadows through the window frames
  const sun = new THREE.DirectionalLight(new THREE.Color(1, 0.89, 0.74), 8.5);
  sun.position
    .copy(SUN)
    .multiplyScalar(-24)
    .add(new THREE.Vector3(9, 1.5, -5));
  sun.target.position.set(9, 1.5, -5);
  scene.add(sun, sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.012;
  sun.shadow.radius = 2.2;
  const sc = sun.shadow.camera;
  Object.assign(sc, { left: -11, right: 11, top: 7.1, bottom: -6.5, near: 4, far: 44 });
  sc.updateProjectionMatrix();

  // unseen boxes outside the shell, so no sunlight slips through its corners
  const block = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.DoubleSide });
  for (const [x, y, z, w, h, d] of [
    [9, 3.95, -5.5, 19.4, 0.7, 11.9],
    [20.4, 1.8, -5.5, 0.7, 5.2, 11.4],
    [18.05, 1.8, -7.2, 0.1, 4.4, 8.4],
    [18.05, 1.8, -1.1, 0.1, 4.4, 2.6],
    [-0.35, 1.8, -5.5, 0.7, 4.4, 11.4],
    [9, 1.8, -11.35, 19.4, 4.4, 0.7],
  ]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), block);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.renderOrder = -1;
    scene.add(m);
  }

  const door = entrance(scene, ceil, glow),
    thin = [];
  scene.traverse((o) => {
    if (o.isMesh && (o.material.transparent || o.material.alphaTest || o.material.colorWrite === false)) thin.push(o);
  });
  return { door, thin, json, layout: json.layout, probes, room, ceil, glow, makeChair, sun, view, glass: gm, panes, tex: T };
}
