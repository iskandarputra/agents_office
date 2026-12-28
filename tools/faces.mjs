// Takes the small picture of every person for the list and for choosing characters: site/people/<name>_face.webp.
//   node faces.mjs                      everybody who has no picture yet
//   node faces.mjs --only Male_Adult_01 one person again          --all: everybody again
//   node faces.mjs --look               one picture of everybody in tools/out/faces.png, and nothing else
import { open, options, OUT } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PEOPLE } from '../site/js/cast.js';
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../site/people'),
  o = options({ only: '', all: false, look: false }),
  file = (id) => path.join(DIR, id + '_face.webp');
const L = o.look ? [] : PEOPLE.map((p) => p.id).filter((id) => (o.only ? id === o.only : o.all || !fs.existsSync(file(id))));
const { page, errors, close } = await open({ test: { q: 1, manual: 1, dpr: 1, samples: 0 }, width: 640, height: 400 });
if (L.length)
  await page.evaluate(async () => {
    const THREE = await import('three'),
      { Person } = await import('./js/people.js'),
      f = window.office,
      W = 256,
      H = 320,
      rt = new THREE.WebGLRenderTarget(W * 2, H * 2, { type: THREE.HalfFloatType, samples: 4 }),
      cam = new THREE.PerspectiveCamera(20, W / H, 0.1, 20),
      buf = new Uint16Array(W * H * 16);
    const curve = (x) => {
      x = Math.max(0, (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081)); // a soft shoulder for bright skin
      return x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055;
    };
    window.takeFace = async (id) => {
      if (!(await f.sim.lib.load(id))) throw new Error('No files for ' + id);
      const p = new Person(f.sim.lib, id, f.scene, f.room.probes);
      p.pos.set(9.4, 0, -5.9); // out of the sun, with the windows on one side
      p.setYaw(-2.5);
      p.play('idle', { fade: 0, at: 0.2 });
      p.update(0.016);
      p.root.updateMatrixWorld(true);
      p.light();
      const h = p.B.Head.getWorldPosition(new THREE.Vector3()),
        at = new THREE.Vector3(p.pos.x, h.y - 0.13, p.pos.z),
        y = p.yaw + 0.3;
      cam.position.set(at.x + Math.sin(y) * 2.35, at.y + 0.06, at.z + Math.cos(y) * 2.35);
      cam.lookAt(at);
      cam.updateMatrixWorld();
      const hid = f.scene.children.filter((x) => x.visible && x !== p.root && !x.isLight),
        bg = f.scene.background,
        r = f.renderer;
      hid.forEach((x) => (x.visible = false));
      f.scene.background = null;
      r.setClearAlpha(0);
      r.setRenderTarget(rt);
      r.clear();
      r.render(f.scene, cam);
      r.readRenderTargetPixels(rt, 0, 0, W * 2, H * 2, buf);
      r.setRenderTarget(null);
      f.scene.background = bg;
      hid.forEach((x) => (x.visible = true));
      p.root.removeFromParent();
      const g = THREE.DataUtils.fromHalfFloat,
        im = new ImageData(W * 2, H * 2);
      for (let v = 0; v < H * 2; v++)
        for (let u = 0; u < W * 2; u++) {
          const i = ((H * 2 - 1 - v) * W * 2 + u) * 4,
            q = (v * W * 2 + u) * 4,
            a = Math.min(1, g(buf[i + 3])),
            t = v / (H * 2),
            back = [206 - 58 * t, 209 - 56 * t, 210 - 54 * t];
          for (let k = 0; k < 3; k++) im.data[q + k] = 255 * Math.min(1, curve(g(buf[i + k]) * window.faceLight)) * a + back[k] * (1 - a);
          im.data[q + 3] = 255;
        }
      const c = document.createElement('canvas'),
        s = document.createElement('canvas');
      c.width = W * 2;
      c.height = H * 2;
      s.width = W;
      s.height = H;
      c.getContext('2d').putImageData(im, 0, 0);
      const d = s.getContext('2d');
      d.imageSmoothingQuality = 'high';
      d.drawImage(c, 0, 0, W, H);
      f.sim.lib.trim(f.sim.looks(), 1);
      return s.toDataURL('image/webp', 0.84).split(',')[1];
    };
    window.faceLight = 3;
  });
for (const id of L) fs.writeFileSync(file(id), Buffer.from(await page.evaluate((x) => window.takeFace(x), id), 'base64'));
if (L.length) console.log(L.length, 'pictures,', Math.round(L.reduce((a, id) => a + fs.statSync(file(id)).size, 0) / 1024), 'KB');
await page.setViewportSize({ width: 1420, height: 1330 });
await page.setContent(
  `<body style="margin:8px;font:11px sans-serif;display:grid;grid-template-columns:repeat(13,100px);gap:8px">${PEOPLE.map((p) => (fs.existsSync(file(p.id)) ? `<div><img width=100 src="data:image/webp;base64,${fs.readFileSync(file(p.id), 'base64')}"><br>${p.name}, ${p.wears}<br>${p.id}</div>` : p.id)).join('')}`,
);
await page.screenshot({ path: path.join(OUT, 'faces.png') });
console.log('See', path.join(OUT, 'faces.png'));
if (errors.length) console.log(errors.join('\n'));
await close();
