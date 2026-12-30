// How much memory the page takes on your computer, and what it is made of.
//   node tools/memory.mjs [seconds]      uses the Chrome that is installed, without a window, on the graphics card
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { createOffice } from '../server/server.mjs';
const wait = +process.argv[2] || 20,
  o = createOffice({ token: 't' }),
  port = await o.listen(0),
  b = await chromium.launch({ channel: process.env.CHROME ? undefined : 'chrome', executablePath: process.env.CHROME, headless: true, args: [...(process.platform === 'linux' ? ['--use-angle=gl-egl'] : []), '--ignore-gpu-blocklist', '--enable-gpu'] }),
  p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(),
  MB = (x) => Math.round(x / 1048576);
p.on('pageerror', (e) => console.log('!', e.message));
const c = await p.context().newCDPSession(p),
  B = await b.newBrowserCDPSession(),
  t = Date.now();
await p.goto(`http://127.0.0.1:${port}/?demo=work`);
await p.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 100000 });
console.log('opened after', Date.now() - t, 'ms');
async function look(name) {
  const h = await c.send('Runtime.getHeapUsage'),
    { processInfo } = await B.send('SystemInfo.getProcessInfo'),
    r = {};
  if (process.platform === 'linux')
    for (const x of processInfo) {
      try {
        const s = fs.readFileSync(`/proc/${x.id}/smaps_rollup`, 'utf8'),
          v = (k) => +(s.match(new RegExp(`^${k}:\\s+(\\d+)`, 'm'))?.[1] || 0) / 1024;
        r[x.type] = Math.max(r[x.type] || 0, Math.round(v('Pss')));
      } catch {}
    }
  console.log(name, JSON.stringify({ objects: MB(h.usedSize), buffers: MB(h.backingStorageSize || 0), processes: r }));
}
await look('at once  ');
await p.waitForTimeout(wait * 1000);
await look('later    ');
console.log(
  await p.evaluate(() => {
    const f = window.office,
      seen = new Set(),
      r = { geometry: 0, clips: 0, pictures: 0, canvases: 0, buffer: 0 },
      by = {},
      add = (k, a) => {
        const b = a?.buffer || a;
        if (!b?.byteLength || seen.has(b)) return;
        seen.add(b);
        r[k] += b.byteLength;
      },
      im = (t, n) => {
        const i = t?.isTexture && t.image;
        if (!i || seen.has(i) || !i.width) return;
        seen.add(i);
        const s = i.width * i.height * 4;
        r[i instanceof HTMLCanvasElement ? 'canvases' : 'pictures'] += s;
        by[n] = (by[n] || 0) + s;
      };
    f.scene.traverse((x) => {
      if (x.geometry) for (const a of [...Object.values(x.geometry.attributes), x.geometry.index]) add('geometry', a?.array || a?.data?.array);
      for (const m of [x.material].flat()) if (m) for (const k in m) im(m[k], k);
    });
    for (const k in f.U || {}) im(f.U[k]?.value, k);
    const L = f.lib || f.people;
    if (L?.clips) for (const g of Object.values(L.clips)) for (const q of Object.values(g)) for (const t of q.clip.tracks) (add('clips', t.times), add('clips', t.values));
    if (L?.avatars) for (const a of Object.values(L.avatars)) { for (const k in a.t) im(a.t[k], 'people ' + k); a.scene.traverse((x) => x.geometry && Object.values(x.geometry.attributes).forEach((q) => add('geometry', q.array || q.data?.array))); }
    const M = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v / 1048576)]).filter((e) => e[1]).sort((a, b) => b[1] - a[1]));
    return JSON.stringify({ held: M(r), pictures: M(by), three: f.renderer.info.memory, avatars: L?.avatars && Object.keys(L.avatars).length });
  }),
);
await c.send('HeapProfiler.collectGarbage');
await p.waitForTimeout(2500);
await look('collected');
await b.close();
await o.close();
