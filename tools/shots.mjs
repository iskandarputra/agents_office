// Takes pictures of the office into tools/out/.
//   node shots.mjs                         all views of the demo
//   node shots.mjs --live --ui             the live room with a test crowd, with the panels showing
//   node shots.mjs --person Ben --dist .9  a person up close (name as in the list)
//   node shots.mjs --at 13,1.7,6.7 --to 17.6,1.3,7.9   from one point to another (metres: x along the windows, height, depth)
//   node shots.mjs --weather rain          clear, overcast or rain
import { open, options, step, OUT } from './browser.mjs';
import { crowd } from './crowd.mjs';
import path from 'node:path';
const o = options({
  live: false,
  ui: false,
  evening: false,
  weather: '',
  person: '',
  dist: 1,
  side: 0.5,
  at: '',
  to: '',
  quality: 2,
  seconds: 5,
  width: 1120,
  height: 630,
  name: 'shot',
  chrome: false,
});
const { page, office, errors, close } = await open({
  live: o.live,
  width: o.width,
  height: o.height,
  real: o.chrome,
  test: { q: o.quality, manual: 1, dpr: 1, samples: 4 },
});
if (o.live) {
  office.take(crowd());
  await page.waitForTimeout(600);
  await step(page, 25);
}
if (o.weather) await page.evaluate((w) => document.querySelector(`#picw [data-w=${w}]`).click(), o.weather);
await step(page, o.seconds);
if (o.evening)
  await page.evaluate(() => {
    const t = document.getElementById('tod');
    t.value = t.min;
    t.dispatchEvent(new Event('input'));
  });
if (!o.ui) await page.addStyleTag({ content: '.ui,#panel{display:none!important}' });
const views = o.person || o.at ? [o.person || 'point'] : ['overview', 'desks', 'meeting', 'kitchen', 'lounge', 'board', 'lobby', 'lab', 'robots'];
for (const v of views) {
  const found = await page.evaluate(
    ([v, o]) => {
      const f = window.office,
        n = (s) => s.split(',').map(Number);
      if (o.at) f.look(n(o.at), n(o.to));
      else if (o.person) {
        const a = f.agents.find((a) => a.name.toLowerCase() === v.toLowerCase());
        if (!a) return f.agents.map((a) => a.name);
        const p = f.camera.position.clone(),
          y = a.p.yaw + o.side;
        a.p.B.Head.getWorldPosition(p);
        f.look([p.x + Math.sin(y) * o.dist, p.y + 0.08, -(p.z + Math.cos(y) * o.dist)], [p.x, p.y, -p.z]);
      } else document.querySelector(`#views [data-v=${v}]`).click();
      Object.assign(f.cam, { az: f.goal.az, po: f.goal.po, d: f.goal.d, sd: undefined });
      f.cam.t.copy(f.goal.t);
      f.frame(16);
      f.frame(16, true);
      f.renderer.getContext().finish();
      return null;
    },
    [v, o],
  );
  if (found) {
    console.log(`No one is called ${v}. In the room: ${found.join(', ')}`);
    break;
  }
  const f = path.join(OUT, `${o.name}-${v.replace(/\W/g, '_')}${o.evening ? '-evening' : ''}.png`);
  await page.screenshot({ path: f, timeout: 120000 });
  console.log(f);
}
if (errors.length) {
  console.log('Problems:', errors);
  process.exitCode = 1;
}
await close();
