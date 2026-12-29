// Takes the pictures in README.md again, into docs/. Everybody in them is invented: they show the demo, which looks like the
// live office.   node readme.mjs            all of them, or name some
// The terminal is a real one with your own shell, so look at what it shows: the name of your computer or folder can be in it.
//   PICTURE_FOLDER=some/project node readme.mjs terminal
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { open, step } from './browser.mjs';
import { crowd, spend } from './crowd.mjs';
const docs = path.join(path.dirname(fileURLToPath(import.meta.url)), '../docs'),
  only = process.argv.slice(2);
const click = (name) => (p) => p.evaluate((n) => [...document.querySelectorAll('#list button')].find((b) => b.children[1].textContent === n).click(), name);
const shots = {
  header: { size: [1920, 800], tod: 12, from: [3.5, -2.3, -17], to: [12.8, -1.1, -1], bare: true, out: true },
  office: { size: [1920, 1080], tod: 100, view: 'desks' },
  question: { size: [1920, 1080], tod: 60, view: 'meeting', then: click('website') },
  terminal: { size: [1920, 1080], tod: 100, view: 'desks', shell: true },
  ground: { size: [1600, 900], tod: 85, view: 'ground', bare: true, out: true },
  night: { size: [1600, 900], tod: 0, from: [13.2, 1.75, 7.2], to: [8.2, 1.35, 0], bare: true },
  overview: { size: [1600, 900], tod: 100, view: 'overview', bare: true },
};
/** A shell in the terminal at the bottom, in the live office with made-up sessions. */
async function shell(p, office, port) {
  await p.goto(`http://127.0.0.1:${port}/#open=${office.control.once()}`);
  await p.reload();
  await p.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 240000 });
  await p.waitForTimeout(1900);
  office.take(crowd());
  spend(office.usage);
  await p.waitForTimeout(500);
  await step(p, 20);
  await p.click('#termb');
  await p.waitForSelector('#termt button');
  await p.evaluate(() => {
    office.terminal.look_.height = 760;
    office.terminal.dress();
  });
  await p.fill('#termf', process.env.PICTURE_FOLDER || '~');
  await p.press('#termf', 'Enter');
  await p.waitForTimeout(700);
  await p.click('#termt button:last-child');
  await p.waitForSelector('.tscreen .xterm-rows');
  await p.waitForTimeout(5000);
  await p.keyboard.type('npm test\n');
  await p.waitForTimeout(3500);
}
for (const [name, s] of Object.entries(shots)) {
  if (only.length && !only.includes(name)) continue;
  const { page: p, office, port, errors, close } = await open({
    live: !!s.shell,
    server: { terminal: () => !!s.shell },
    width: s.size[0],
    height: s.size[1],
    test: { q: 3, manual: 1, dpr: 1, samples: 4 },
  });
  if (s.shell) await shell(p, office, port);
  else await step(p, 20);
  if (s.bare) await p.addStyleTag({ content: '.ui,.card,#panel,#tags,#toast,#mach{display:none!important}' });
  await s.then?.(p);
  const set = () =>
    p.evaluate((s) => {
      const f = window.office,
        t = document.getElementById('tod');
      t.value = s.tod;
      t.dispatchEvent(new Event('input'));
      window.pose = () => {
        if (s.view === 'meeting') f.view('meeting');
        else s.view ? f.view(s.view) : f.look(s.from, s.to);
        Object.assign(f.cam, { az: f.goal.az, po: f.goal.po, d: f.goal.d, sd: undefined });
        f.cam.t.copy(f.goal.t);
      };
      pose();
      f.frame(16, true);
    }, { tod: s.tod, view: s.view, from: s.from, to: s.to });
  await set();
  if (s.out) {
    await p.evaluate(() => (office.staff.may = true));
    // the people on the ground floor load once it is seen
    await p.waitForFunction(() => (office.frame(50, false, true), true) && office.staff.people.filter((o) => o.p).length > 3, null, { timeout: 60000, polling: 400 }).catch(() => console.log('few staff'));
    await p.evaluate(() => { for (let i = 0; i < 40; i++) office.frame(50, false, true); });
    await set();
  }
  await p.waitForTimeout(1500);
  await p.evaluate(() => {
    for (let i = 0; i < 4; i++) (pose(), office.frame(0, true));
    office.frame(0);
    office.renderer.getContext().finish();
  });
  await p.screenshot({ path: path.join(docs, name + '.jpg'), type: 'jpeg', quality: 86, timeout: 170000, animations: 'disabled' });
  console.log(name, errors);
  await close();
}
