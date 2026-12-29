// Takes the two pictures the page opens with: the empty office in the evening and in the morning, from where the camera starts.
// The page fades from them into the room, so take them again after the room, the light or the first view has changed.
//   CHROME=/usr/bin/google-chrome node opening.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { open, step } from './browser.mjs';
const to = path.join(path.dirname(fileURLToPath(import.meta.url)), '../site/open');
fs.mkdirSync(to, { recursive: true });
// very wide, so that wide screens don't have to enlarge it
const o = await open({ live: true, calm: true, width: 2520, height: 1080, test: { q: 3, manual: 1, dpr: 1 } }),
  p = o.page;
await p.evaluate(() => (office.fun.mode = 'off'));
await step(p, 40); // everybody goes home
await p.addStyleTag({ content: '.ui,.card,#tags,#toast,#load{display:none!important}' });
await p.evaluate(() => {
  office.view('desks');
  const { goal, cam } = office;
  // the same step back as start() in main.js
  const s = { az: goal.az - 0.5, po: goal.po - 0.1, d: goal.d + 1.5 };
  window.pose = () => [cam, goal].forEach((c) => (Object.assign(c, s), c.t.copy(goal.t)));
});
for (const [name, day] of [['evening', 0], ['morning', 100]]) {
  await p.evaluate((v) => {
    const t = document.getElementById('tod');
    t.value = v;
    t.dispatchEvent(new Event('input'));
    for (let i = 0; i < 12; i++) (pose(), office.frame(0, true)); // time stands still, so that nothing moves between the pictures
  }, day);
  const png = (await p.screenshot({ timeout: 120000 })).toString('base64');
  const webp = await p.evaluate(async (b) => {
    const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${b}`)).blob()),
      c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height });
    c.getContext('2d').drawImage(i, 0, 0);
    return c.toDataURL('image/webp', 0.76).split(',')[1];
  }, png);
  fs.writeFileSync(path.join(to, `${name}.webp`), Buffer.from(webp, 'base64'));
  console.log(name, Math.round((webp.length * 3) / 4 / 1024), 'KB');
}
await o.close();
