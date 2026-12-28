// Clicks through the page like a person would: views, list, selecting, moving, a question, the live office, a phone.
import assert from 'node:assert/strict';
import path from 'node:path';
import { open, step, OUT } from './browser.mjs';
import { crowd, gone, spend } from './crowd.mjs';
const test = { q: 1, manual: 1, dpr: 1, samples: 0, cube: 64 },
  text = (p, s) => p.textContent(s),
  shown = (p, s) => p.isVisible(s),
  shot = (p, n) => p.screenshot({ path: path.join(OUT, `ui-${n}.png`), timeout: 120000 });
const ok = [],
  check = (name, fn) =>
    fn().then(
      () => {
        ok.push(name);
        console.log('✓', name);
      },
      (e) => {
        console.log('✗', name, '\n  ', e.message.split('\n').slice(0, 6).join('\n   '));
        process.exitCode = 1;
      },
    );
const only = process.argv[2],
  part = async (name, options, fn) => {
    if (only && only !== name) return;
    const o = await open(options);
    try {
      await step(o.page, 1);
      await fn(o.page, o.office);
      await check(`${name}: no errors on the page`, async () =>
        assert.deepEqual(
          o.errors.filter((e) => !/ERR_|EventSource|Failed to load/.test(e)),
          [],
        ),
      );
    } finally {
      await o.close().catch(() => {});
    }
  };

await part('demo', { test }, async (p) => {
  await check('demo: says it is a demo', async () => assert.match(await text(p, '#mode'), /demo|sample/i));
  await check('demo: every view opens', async () => {
    for (const v of ['overview', 'desks', 'meeting', 'kitchen', 'lounge', 'board']) {
      await p.click(`#views [data-v=${v}]`);
      await step(p, 0.5);
    }
  });
  await check('demo: choosing someone in the list opens their panel, Escape closes it', async () => {
    await p.click('#list li:nth-child(3) button');
    await step(p, 2);
    assert.ok(await shown(p, '#panel'));
    assert.ok((await text(p, '#pname')).length > 1);
    await p.keyboard.press('Escape');
    assert.ok(!(await shown(p, '#panel')));
  });
  await check('demo: clicking someone in the room selects them', async () => {
    await p.click('#views [data-v=meeting]');
    await step(p, 3);
    const at = await p.evaluate(() => {
      let best = null;
      for (const a of office.agents) {
        const v = a.p.pos.clone();
        v.y = 1.1;
        v.project(office.camera);
        const x = ((v.x + 1) / 2) * innerWidth,
          y = ((1 - v.y) / 2) * innerHeight;
        if (v.z < 1 && document.elementFromPoint(x, y)?.id === 'view') {
          const d = a.p.pos.distanceTo(office.camera.position);
          if (!best || d < best.d) best = { x, y, d };
        }
      }
      return best;
    });
    assert.ok(at, 'someone is in view');
    await p.mouse.click(at.x, at.y);
    await step(p, 1);
    assert.ok(await shown(p, '#panel'));
    await p.keyboard.press('Escape');
  });
  await check('demo: drag, wheel and W move the camera', async () => {
    const g = () => p.evaluate(() => [office.goal.az, office.goal.d, office.goal.t.x + office.goal.t.z]),
      a = await g();
    await p.mouse.move(700, 300);
    await p.mouse.down();
    await p.mouse.move(820, 330, { steps: 5 });
    await p.mouse.up();
    const b = await g();
    assert.notEqual(a[0], b[0]);
    await p.mouse.wheel(0, 300);
    await step(p, 0.3);
    const c = await g();
    assert.notEqual(b[1], c[1]);
    await p.keyboard.down('w');
    await step(p, 1);
    await p.keyboard.up('w');
    assert.notEqual(c[2], (await g())[2]);
  });
  await check('demo: a question can be found and answered', async () => {
    await p.evaluate(() => {
      for (let i = 0; i < 72000 && !office.sim.agents.some((a) => a.q); i++) office.sim.update(1 / 60, office.camera.position);
    });
    await step(p, 1);
    await p.click('#need');
    await step(p, 2);
    assert.ok(await shown(p, '#ask'));
    await p.click('#askb button:first-child');
    await step(p, 1);
    assert.ok(!(await shown(p, '#ask')));
  });
  await check('demo: evening and About work', async () => {
    await p.evaluate(() => {
      const t = document.getElementById('tod');
      t.value = 0;
      t.dispatchEvent(new Event('input'));
    });
    await step(p, 1);
    await p.click('#about');
    await step(p, 0.3);
    assert.ok(await shown(p, '#info'));
    await shot(p, 'about');
    await p.click('#infox');
  });
});
await part('live', { test, live: true }, async (p, office) => {
  await check('live: an empty office says how to connect', async () => {
    assert.ok(await shown(p, '#empty'));
    await shot(p, 'empty');
  });
  await check('live: agents come in', async () => {
    office.take(crowd());
    await p.waitForTimeout(700);
    await step(p, 25);
    assert.equal(await p.locator('#list li').count(), 8);
    assert.equal(await p.evaluate(() => office.agents.length), 8);
    assert.ok(!(await shown(p, '#empty')));
  });
  await check('live: who needs you comes first', async () => {
    assert.match(await text(p, '#need'), /1 agent needs you/);
    await p.click('#need');
    await step(p, 3);
    assert.equal(await text(p, '#pname'), 'website');
    assert.match(await text(p, '#panel'), /Needs permission: running git/);
    assert.ok(!(await shown(p, '#askb')), 'the office only watches, so there are no answer buttons');
    await shot(p, 'needs-you');
  });
  await check('live: another provider is named', async () => {
    await p.click('#list li:nth-child(4) button');
    await step(p, 1);
    assert.match(await text(p, '#facts'), /DeepSeek/);
  });
  await check('live: usage keeps subscription, API and LiteLLM apart', async () => {
    assert.match(await text(p, '#use'), /Usage/);
    spend(office.usage);
    await p.click('#use');
    await p.waitForTimeout(3200);
    const t = await text(p, '#ubody');
    assert.match(t, /Week91%/);
    assert.match(t, /Claude subscription/);
    assert.match(t, /API keys and other services/);
    assert.match(t, /estimated by LiteLLM/);
    assert.doesNotMatch(t, /estimated by Claude Code/, 'no Claude price for another service');
    await shot(p, 'usage');
    await p.click('#uper [data-p=d7]');
    assert.match(await text(p, '#ubody'), /\$1\.42/);
    await p.click('#usex');
    assert.match(await text(p, '#use'), /64%/);
    await p.click('#list li:nth-child(2) button');
    await step(p, 0.5);
    assert.match(await text(p, '#facts'), /62K in, 14K out/);
    await p.click('#views [data-v=meeting]');
    await step(p, 4);
    await shot(p, 'meeting-usage');
  });
  await check('live: agents leave', async () => {
    office.take(gone());
    await p.waitForTimeout(700);
    await step(p, 60);
    assert.equal(await p.locator('#list li').count(), 0);
    assert.equal(await p.evaluate(() => office.agents.length), 0);
  });
  await check('live: a closed office is noticed', async () => {
    await office.close();
    await p.waitForTimeout(6000);
    await step(p, 1);
    assert.match(await text(p, '#mode'), /not running|lost|closed|reconnect|stopped/i);
    await shot(p, 'closed');
  });
});
await part('phone', { test, width: 390, height: 780, dark: true }, async (p) => {
  await check('phone: nothing sticks out sideways', async () =>
    assert.ok((await p.evaluate(() => document.documentElement.scrollWidth)) <= 390),
  );
  await check('phone: the list opens and closes when you choose', async () => {
    await p.click('#rosterb');
    await step(p, 0.3);
    await shot(p, 'phone-list');
    await p.click('#list li:nth-child(2) button');
    await step(p, 2);
    assert.ok(await shown(p, '#panel'));
    await shot(p, 'phone');
  });
});
console.log(`${ok.length} checks passed`);
process.exit();
