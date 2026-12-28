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
          o.errors.filter((e) => !/ERR_|EventSource|Failed to load|No picture of/.test(e)),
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
    for (const v of ['overview', 'desks', 'meeting', 'kitchen', 'lounge', 'board', 'robots']) {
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
  await check('demo: About says what this is for, and Work shows made-up numbers as made up', async () => {
    assert.ok(!(await shown(p, '#alert')), 'nothing to be alerted about');
    await p.click('#about');
    await p.click('#why');
    assert.match(await text(p, '#hello'), /Someone waves/);
    assert.ok(await shown(p, '#hello .isdemo'));
    await shot(p, 'hello');
    await p.click('#hellox');
    await p.click('#workv');
    assert.match(await text(p, '#workb'), /numbers are made up/);
    await p.click('#workper [data-p=month]');
    await p.selectOption('#workp', 'website');
    assert.equal(await p.locator('#workb tbody tr').count(), 1);
    await shot(p, 'work');
    const [f] = await Promise.all([p.waitForEvent('download'), p.click('#works')]);
    assert.match(f.suggestedFilename(), /^sample-work-website-.*\.csv$/);
    await p.click('#workx');
  });
  await check('demo: Picture switches effects off, and remembers it', async () => {
    await p.click('#pic');
    await step(p, 0.2);
    assert.ok(await shown(p, '#picd'));
    await p.click('#picq [data-q=full]');
    await p.click('#pico [name=air]');
    await shot(p, 'picture');
    const kept = await p.evaluate(() => JSON.parse(localStorage.getItem('agent-office.picture')));
    assert.deepEqual([kept.quality, kept.air, kept.shafts], ['full', false, true]);
    await p.click('#picx');
  });
  await check('demo: every effect draws at full quality', async () => {
    const r = await p.evaluate(() => {
      const f = office,
        was = f.Q.level;
      Object.assign(f.LOOK, { shafts: true, mirrors: true, motion: true, air: true, soft: true });
      f.Q.level = 3;
      f.size();
      f.view('lounge');
      Object.assign(f.cam, { az: f.goal.az, po: f.goal.po, d: f.goal.d, sd: undefined });
      f.cam.t.copy(f.goal.t);
      f.frame(40);
      f.goal.az += 0.02; // a small turn: a jump would count as a cut and isn't blurred
      f.cam.az = f.goal.az;
      f.frame(40);
      const on = [f.fx.enabled, f.motion.enabled, f.U.uSoft.value, f.air.dust.visible, !!f.fx.sun.shadow.map.depthTexture],
        bad = f.renderer.info.programs.filter((x) => x.diagnostics && !x.diagnostics.runnable).length;
      f.Q.level = was;
      f.size();
      return [...on, bad];
    });
    assert.deepEqual(r, [true, true, 1, true, true, 0]);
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
    assert.match(await text(p, '#mode'), /no session is running/);
    await shot(p, 'empty');
  });
  await check('live: with no session everyone is off duty, and nobody counts as an agent', async () => {
    assert.equal(await p.locator('#list li').count(), 0);
    assert.equal(await p.locator('#offlist li').count(), 10);
    assert.ok(!(await shown(p, '#need')));
    const s = await p.evaluate(() => ({
      stats: office.sim.stats.agents.length,
      ids: office.sim.ids.size,
      tied: office.agents.filter((a) => a.d.id || a.home).length,
    }));
    assert.deepEqual(s, { stats: 0, ids: 0, tied: 0 });
  });
  await check('live: agents come in', async () => {
    office.take(crowd());
    await p.waitForTimeout(700);
    await step(p, 25);
    assert.equal(await p.locator('#list li').count(), 8);
    assert.equal(await p.evaluate(() => office.sim.real.length), 8);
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
    assert.deepEqual(
      await p.locator('#list b').allTextContents(),
      ['website', 'shop-api', 'Explore', 'test-runner', 'radio-tools', 'Explore', 'shop-api 2', 'firmware'],
      'helpers stand under their session',
    );
    await p.click('#list li:nth-child(7) button');
    await step(p, 1);
    assert.match(await text(p, '#facts'), /DeepSeek/);
    assert.match(await text(p, '#facts'), /Fleet management engineer/, 'the role chosen for its folder');
  });
  await check('live: a role puts things on the desk, and no role is made up', async () => {
    assert.deepEqual(await p.evaluate(() => [...office.gear.kits.values()].map((k) => k.job).sort()), ['electronics', 'embedded', 'fleet']);
    await p.click('#list li:nth-child(2) button');
    await step(p, 0.5);
    assert.doesNotMatch(await text(p, '#facts'), /Role/);
  });
  await check('live: someone who works gets a coffee only when you ask', async () => {
    assert.ok(await p.evaluate(() => office.sim.coffee.lazy().every((a) => a.off || a.state === 'rest')));
    await p.click('#pcofb');
    assert.match(await text(p, '#pcofb'), /Coffee ordered|in line|on its way/);
    assert.equal(await p.evaluate(() => office.sim.coffee.queue.concat(office.sim.coffee.now || []).some((o) => o.who === office.sel)), true);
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
  await check('live: Work counts time per project, and one project can be shown alone', async () => {
    const t0 = Date.now() - 1000;
    office.take([
      { type: 'turn.start', agent: 'w1', project: 'client-a', ts: t0 },
      { type: 'agent.leave', agent: 'w1', ts: t0 + 900 },
    ]);
    await p.click('#workv');
    await p.waitForFunction(() => /client-a/.test(document.getElementById('workb').textContent));
    assert.match(await text(p, '#workb'), /shop-api/);
    await p.selectOption('#workp', 'client-a');
    assert.doesNotMatch(await text(p, '#workb'), /shop-api/);
    assert.match(await text(p, '#workb'), /under 1 min/);
    await p.click('#workx');
  });
  await check('live: alerts come only when switched on and when you look elsewhere', async () => {
    await p.evaluate(() => {
      window.told = [];
      window.Notification = class {
        static permission = 'granted';
        static requestPermission = async () => 'granted';
        constructor(t) {
          told.push(t);
        }
        close() {
          told.push('closed');
        }
      };
      document.hasFocus = () => false;
    });
    assert.match(await p.title(), /^\(1\) needs you/);
    const ask = async (type) => {
      office.take([{ type, agent: 's1', text: 'Needs permission: TOPSECRET' }]);
      await p.waitForTimeout(400);
      return p.evaluate(() => told.splice(0));
    };
    assert.deepEqual(await ask('input.needed'), [], 'off until you switch it on');
    await ask('input.cleared');
    await p.click('#alert');
    assert.equal(await p.getAttribute('#alert', 'aria-pressed'), 'true');
    assert.deepEqual(await ask('input.needed'), ['shop-api needs you']);
    assert.match(await p.title(), /^\(2\) need you/);
    assert.deepEqual(await ask('input.cleared'), ['closed']);
    await p.evaluate(() => (document.hasFocus = () => true));
    assert.deepEqual(await ask('input.needed'), [], 'not while you look at the office');
    await ask('input.cleared');
    await p.click('#alert');
  });
  await check('live: agents leave', async () => {
    office.take(gone());
    await p.waitForTimeout(700);
    await step(p, 60);
    assert.equal(await p.locator('#list li').count(), 0);
    assert.equal(await p.evaluate(() => office.sim.real.length), 0);
    assert.ok((await p.locator('#offlist li').count()) >= 8, 'they stay and relax');
  });
  await check('live: the setting empties the office, is remembered, and fills it again', async () => {
    await p.click('#funb');
    await p.click('#funmode input[value=off]');
    await step(p, 75);
    assert.equal(await p.evaluate(() => office.agents.length), 0);
    assert.match(await text(p, '#mode'), /nobody is here/);
    assert.match(await p.evaluate(() => localStorage.getItem('agent-office.offduty')), /"mode":"off"/);
    await p.click('#funmode input[value=always]');
    for (let i = 0; i < 15; i++) {
      await step(p, 5);
      await p.evaluate(() => Promise.all(office.sim.lib.coming.values())); // characters load in real time
    }
    assert.equal(await p.evaluate(() => office.agents.length), 10);
    await p.click('#funx');
  });
  await check('live: a closed office is noticed', async () => {
    await office.close();
    await p.waitForTimeout(6000);
    await step(p, 1);
    assert.match(await text(p, '#mode'), /not running|lost|closed|reconnect|stopped/i);
    await shot(p, 'closed');
  });
});
await part('robots', { test }, async (p) => {
  const run = (cond, most = 400) =>
      p.evaluate(
        ([c, n]) => {
          const S = office.sim,
            C = S.coffee,
            ok = new Function('S', 'C', `return ${c}`);
          let i = 0;
          while (!ok(S, C) && i++ < n * 20) S.update(0.05, office.camera.position);
          return ok(S, C);
        },
        [cond, most],
      ),
    robot = () =>
      p.evaluate(() => {
        const v = office.sim.coffee.g.pos.clone();
        v.y = 1.05;
        v.project(office.camera);
        return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
      });
  await check('robots: three people have the new roles, with their things on the desk', async () => {
    await step(p, 1);
    assert.deepEqual(await p.evaluate(() => [...office.gear.kits.values()].map((k) => k.job).sort()), ['electronics', 'embedded', 'fleet']);
    for (const [n, r] of [
      ['Tom', 'Embedded software engineer'],
      ['Ben', 'Electronics engineer'],
      ['Omar', 'Fleet management engineer'],
    ]) {
      await p.click(`#list button:has(b:text-is("${n}"))`);
      assert.equal(await text(p, '#prole'), r);
    }
  });
  await check('robots: Bring coffee, from the click to the empty cup', async () => {
    await p.click('#list button:has(b:text-is("Mira"))');
    await p.evaluate(() => ((office.sim.coffee.next = 1e9), (office.sim.coffee.queue.length = 0)));
    assert.equal(await text(p, '#pcofb'), 'Bring coffee');
    await p.click('#pcofb');
    assert.ok(await p.isDisabled('#pcofb'));
    assert.match(await text(p, '#pcofb'), /ordered|in line|on its way/i);
    assert.ok(await run("C.cups.some((c) => c.at === 'table' && c.who?.name === 'Mira')"), 'the cup arrives');
    const d = await p.evaluate(() => {
      const c = office.sim.coffee.cups.find((c) => c.who?.name === 'Mira'),
        s = office.sim.seats[office.agents.find((a) => a.name === 'Mira').desk];
      return Math.hypot(c.g.position.x - s.x, c.g.position.z - s.z);
    });
    assert.ok(d < 1.1, `on her desk, ${d.toFixed(2)} m from the chair`);
    await step(p, 3);
    assert.equal(await text(p, '#pcofb'), 'Has a coffee');
    assert.ok(await run("C.cups.every((c) => c.at === 'home')"), 'the empty cup goes back');
    await p.keyboard.press('Escape');
  });
  await check('robots: clicking the coffee robot shows its job and battery', async () => {
    await run("C.job !== 'x' && C.charging", 300);
    await p.click('#views [data-v=robots]');
    await step(p, 3);
    const at = await robot();
    await p.mouse.click(at.x, at.y);
    await step(p, 0.6);
    assert.equal(await text(p, '#thingt'), 'Coffee robot');
    assert.match(await text(p, '#thingl'), /Charging|Waiting/);
    assert.match(await text(p, '#thingl'), /Battery \d+%/);
    assert.match(await text(p, '#thingl'), /Simulated/);
    await shot(p, 'robot-card');
    await p.click('#thingb button:first-child');
    await step(p, 2);
    assert.ok(!(await shown(p, '#thing')));
  });
  await check('robots: a low battery sends it to its charger, and the fault shows', async () => {
    await p.evaluate(() => office.sim.coffee.order(office.agents.find((a) => a.name === 'Mira')));
    assert.ok(await run('/^Taking/.test(C.job)'), 'it carries a cup');
    await p.evaluate(() => (office.sim.coffee.battery = 0.1));
    assert.ok(await run("C.fault === 'Battery low'"), 'it brings the cup first, then says so');
    assert.ok(await run('C.charging && C.battery > 0.3'), 'it charges');
    const r = await p.evaluate(() => office.gear.source.read());
    assert.deepEqual(
      r.robots.map((x) => [x.name, typeof x.battery, typeof x.job, typeof x.fault]),
      [
        ['Coffee robot', 'number', 'string', 'string'],
        ['Tray robot', 'number', 'string', 'string'],
      ],
    );
  });
  await check('robots: the service can be turned off and on, and that is remembered', async () => {
    await p.click('#list button:has(b:text-is("Lena"))');
    await step(p, 0.5);
    await p.click('#pcofb');
    await p.click('#funb');
    await p.click('#cofon');
    assert.equal(await p.evaluate(() => office.sim.coffee.queue.length), 0);
    assert.match(await p.evaluate(() => localStorage.getItem('agent-office.offduty')), /"coffee":false/);
    await shot(p, 'coffee-setting');
    await p.click('#funx');
    await p.click('#list button:has(b:text-is("Lena"))');
    await step(p, 0.5);
    assert.ok(!(await shown(p, '#pcof')));
    assert.ok(await run("C.charging && C.cups.every((c) => c.at === 'home') && /Off duty/.test(C.job)", 500), 'it finishes and stays at its charger');
    await p.click('#funb');
    await p.click('#cofon');
    await p.click('#funx');
    assert.equal(await p.evaluate(() => office.sim.coffee.on), true);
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
await part('offduty', { test, day: 'off' }, async (p) => {
  await check('offduty: the demo opens on people relaxing and follows them', async () => {
    assert.equal(await p.getAttribute('#dayo', 'aria-pressed'), 'true');
    assert.equal(await p.locator('#offlist li').count(), 10);
    assert.equal(await p.getAttribute('#jfollow', 'aria-pressed'), 'true');
  });
  await check('offduty: a person waves when asked', async () => {
    await p.evaluate(() => document.querySelector('#offlist li:nth-child(5) button').click());
    await step(p, 2);
    assert.match(await text(p, '#prole'), /not a session/);
    assert.ok(!(await shown(p, '#plog')), 'nothing that looks like a session');
    await p.click('#pwave');
    await step(p, 1);
    await p.keyboard.press('Escape');
  });
  await check('offduty: table tennis with the keyboard, Escape stops it', async () => {
    await p.click('#funb');
    await p.click('#jtennis');
    await step(p, 25);
    assert.match(await text(p, '#huds'), /You \d+ : \d+ \w+/);
    const a = await p.evaluate(() => office.fun.tennis.batZ);
    await p.keyboard.down('ArrowRight');
    await step(p, 0.6);
    await p.keyboard.up('ArrowRight');
    assert.ok((await p.evaluate(() => office.fun.tennis.batZ)) < a - 0.2);
    await shot(p, 'tennis');
    await p.keyboard.press('Escape');
    await step(p, 0.5);
    assert.ok(!(await shown(p, '#hud')));
    assert.equal(await p.evaluate(() => office.fun.my), null);
  });
  await check('offduty: Bean Drop with the keyboard, to the end and again', async () => {
    await p.click('#funb');
    await p.click('#jarcade');
    const a = await p.evaluate(() => office.fun.game.x);
    await p.keyboard.down('ArrowLeft');
    await step(p, 0.5);
    await p.keyboard.up('ArrowLeft');
    assert.ok((await p.evaluate(() => office.fun.game.x)) < a - 40);
    await p.evaluate(() => (office.fun.game.lives = 0));
    await step(p, 0.3);
    assert.ok(await shown(p, '#arcgo'));
    await p.click('#arcgo');
    await step(p, 0.3);
    assert.equal(await p.evaluate(() => office.fun.game.lives), 3);
    await p.keyboard.press('Escape');
    await step(p, 0.3);
    assert.equal(await p.evaluate(() => office.fun.my), null);
  });
  await check('offduty: a party changes the light and gives it back', async () => {
    const light = () => p.evaluate(() => [office.U.uMood.value.x, office.U.uDay.value]),
      a = await light();
    await p.click('#funb');
    await p.click('#jparty');
    await step(p, 9);
    const b = await light();
    assert.ok(b[0] > 0.8 && b[1] < a[1] * 0.2, `${b}`);
    await shot(p, 'party');
    await p.click('#funb');
    await p.click('#jparty');
    await step(p, 12);
    const c = await light();
    assert.ok(c[0] < 0.01 && Math.abs(c[1] - a[1]) < 0.02, `${c}`);
    await p.click('#funx');
  });
  await check('offduty: a photo of the people', async () => {
    await p.evaluate(() => office.ui.photo());
    await step(p, 34);
    await p.waitForTimeout(700);
    assert.ok(await shown(p, '#photo'));
    await shot(p, 'photo');
    await p.click('#photox');
  });
  await check('offduty: a new session gets a person, and they come back afterwards', async () => {
    await p.click('#pstart');
    await step(p, 0.5);
    assert.match(await text(p, '#toast'), /heading to a desk/);
    assert.equal(await p.locator('#list li').count(), 1);
    assert.equal(await p.locator('#offlist li').count(), 9);
    await step(p, 25);
    assert.ok(await p.evaluate(() => office.sim.real[0].seat === office.sim.real[0].home));
    await p.click('#pend');
    await step(p, 8);
    assert.equal(await p.locator('#offlist li').count(), 10);
  });
  await check('offduty: free time at a desk, and a session takes that desk at once', async () => {
    const r = await p.evaluate(() => {
      const S = office.sim,
        F = S.fun,
        run = (s) => {
          for (let i = 0; i < s * 30; i++) S.update(1 / 30, office.camera.position);
        },
        a = F.off().find((x) => !x.seat && x.kind !== 'tennis');
      F.setParty(false);
      F.send(a, 'desk');
      run(30);
      const sat = !!a.pc && a.seat?.kind === 'desk' && /game|chess|video|Drawing|trip/.test(a.says),
        s = a.seat,
        d = { id: 'x1', parent: null, name: 'web', state: 'work', kind: 'edit', text: 'Editing', log: [], tools: 0, errors: 0, since: Date.now(), order: 1 };
      const got = S.join(d, s, true);
      run(1);
      const out = [sat, got === a, a.off, a.seat === s, a.pc];
      a.leaving = true;
      run(20);
      return [...out, a.off];
    });
    assert.deepEqual(r, [true, true, false, true, null, true]);
  });
  await check('offduty: a chat in the meeting room, not about work', async () => {
    const r = await p.evaluate(() => {
      const S = office.sim,
        F = S.fun;
      F.film = null;
      for (const a of F.off().filter((x) => x.kind !== 'tennis').slice(0, 3)) F.send(a, 'meeting');
      // they walk there from anywhere, so wait for the chat instead of looking at one moment
      let L = [];
      for (let i = 0; i < 90 * 30 && !(L.length > 1 && L.some((a) => a.seat)); i++) {
        S.update(1 / 30, office.camera.position);
        L = F.council.who.filter((a) => a.there);
      }
      return [L.length > 1, L.every((a) => a.says === F.council.topic.says), L.filter((a) => a.seat?.kind === 'meet').length > 0];
    });
    assert.deepEqual(r, [true, true, true]);
  });
  await check('offduty: the demo switches to a working day and back', async () => {
    await p.click('#dayw');
    await step(p, 2);
    assert.equal(await p.locator('#list li').count(), 10);
    assert.equal(await p.locator('#offlist li').count(), 0);
    await p.click('#dayo');
    await step(p, 2);
    assert.equal(await p.locator('#offlist li').count(), 10);
  });
});
await part('people', { test, live: true }, async (p) => {
  const names = ['website', 'api', 'website'],
    sess = (n) => names.slice(0, n).map((name, i) => ({ id: `p${i}`, parent: null, project: name, name: i === 2 ? 'website 2' : name, role: 'Claude Code', state: 'work', kind: 'edit', text: 'Editing', log: [], order: i, since: Date.now() })),
    feed = (n) => p.evaluate((L) => office.take({ now: Date.now(), events: 1, agents: L }), sess(n)),
    who = (i) => p.evaluate((i) => office.sim.ids.get('p' + i)?.av, i),
    // lets a character load, then moves the room on
    until = async (fn, arg, s = 40) => {
      for (let i = 0; i < s; i++) {
        if (await p.evaluate(fn, arg)) return true;
        await step(p, 1);
      }
      return false;
    },
    ready = () => p.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 60000 }).then(() => p.waitForTimeout(1300)),
    tile = (n) => `#whol button:has(b:text-is("${n}"))`,
    calls = [];
  p.on('request', (r) => r.method() !== 'GET' && calls.push(r.url()));
  await check('people: dozens of characters, in groups', async () => {
    await p.click('#people');
    assert.ok((await p.locator('#whol button:visible').count()) >= 48);
    await p.click('#whog [data-g=business]');
    const n = await p.locator('#whol button:visible').count();
    assert.ok(n > 5 && n < 20);
    await p.click('#whog [data-g=all]');
    assert.equal(await p.evaluate(() => [...document.querySelectorAll('#whol button[aria-pressed=true]')].length), 10);
    await p.waitForTimeout(400);
    await shot(p, 'people');
  });
  await check('people: the arrow keys move through them', async () => {
    await p.locator('#whol button[tabindex="0"]').focus();
    await p.keyboard.press('Home');
    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('ArrowRight');
    assert.equal(await p.evaluate(() => document.activeElement.querySelector('b').textContent), 'Hana');
  });
  await check('people: only the ones you choose stay, and the page remembers them', async () => {
    await p.evaluate(() => office.cast.setCrew(['Male_Adult_09', 'Female_Adult_03']));
    await p.click(tile('Lin'));
    assert.match(await text(p, '#whon'), /Lin is coming in/);
    assert.equal(await p.getAttribute('#whom [data-m=mine]', 'aria-pressed'), 'true');
    await p.click('#whox');
    assert.ok(
      await until(() => office.agents.length === 3 && office.agents.map((a) => a.name).sort().join() === 'Kenji,Lin,Mei', null, 90),
      await p.evaluate(() => office.agents.map((a) => a.name).join()),
    );
    await p.reload();
    await ready();
    assert.deepEqual(await p.evaluate(() => office.agents.map((a) => a.name).sort()), ['Kenji', 'Lin', 'Mei']);
    await p.evaluate(() => office.cast.setCrew(null));
  });
  await check('people: a character chosen for a session changes at once, and nobody appears twice', async () => {
    await feed(2);
    await step(p, 1);
    await p.click('#list li:first-child button');
    await step(p, 1);
    await p.click('#plook');
    assert.match(await text(p, '#whot'), /website/);
    await p.click(tile('Erik'));
    await p.click('#whox');
    assert.ok(await until(() => office.sim.ids.get('p0').av === 'Construction_Male_07'), 'changed');
    assert.match(await p.getAttribute('#pface', 'style'), /Construction_Male_07/);
    assert.ok(await p.evaluate(() => new Set(office.agents.map((a) => a.want || a.av)).size === office.agents.length));
    await step(p, 8);
    await shot(p, 'character');
  });
  await check('people: a second session of the project gets somebody else, and its own choice', async () => {
    await feed(3);
    await step(p, 1);
    assert.notEqual(await who(2), await who(0));
    await p.evaluate(() => ((office.who.a = office.sim.ids.get('p2')), office.who.pick('Medical_Male_01')));
    assert.ok(await until(() => office.sim.ids.get('p2').av === 'Medical_Male_01'), 'changed');
    assert.equal(await who(0), 'Construction_Male_07');
    assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('agent-office.people')).by), {
      'project:website': ['Construction_Male_07', 'Medical_Male_01'],
    });
  });
  await check('people: a new session gets a person at once, even if its character has to load', async () => {
    await p.reload();
    await ready();
    const r = await p.evaluate((L) => {
      const had = office.sim.lib.has('Construction_Male_07');
      office.take({ now: Date.now(), events: 1, agents: L });
      const a = office.sim.ids.get('p0');
      return [had, !!a, !!a?.p];
    }, sess(1));
    assert.deepEqual(r, [false, true, true]);
    assert.ok(await until(() => office.sim.ids.get('p0').av === 'Construction_Male_07'), 'remembered');
  });
  await check('people: a character that cannot load changes nothing', async () => {
    await p.route('**/Pilot_Male_01*', (r) => r.abort());
    const was = await who(0);
    await p.evaluate(() => office.sim.look(office.sim.ids.get('p0'), 'Pilot_Male_01'));
    await p.waitForTimeout(500);
    await step(p, 2);
    assert.deepEqual([await who(0), await p.evaluate(() => office.sim.ids.get('p0').want)], [was, null]);
  });
  await check('people: looks nobody has leave the memory again, and nothing is sent anywhere', async () => {
    const n = await p.evaluate(async () => {
      const lib = office.sim.lib;
      for (const id of office.cast.order('x').filter((x) => !lib.has(x)).slice(0, 8)) await lib.load(id);
      return Object.keys(office.sim.lib.avatars).length;
    });
    await step(p, 30);
    const m = await p.evaluate(() => [Object.keys(office.sim.lib.avatars).length, office.agents.length]);
    assert.ok(m[0] < n && m[0] <= m[1] + 5, `${n} to ${m}`);
    assert.deepEqual(calls, []);
  });
});
await part('calm', { test, day: 'off', calm: true, width: 390, height: 780 }, async (p) => {
  await check('calm: no moving camera, no party by itself, colours stand still', async () => {
    assert.equal(await p.getAttribute('#jfollow', 'aria-pressed'), 'false');
    const m = await p.evaluate(() => {
      office.fun.setParty(true);
      for (let i = 0; i < 200; i++) office.sim.update(0.05, office.camera.position);
      return [office.fun.calm, office.U.uMood.value.y];
    });
    assert.deepEqual(m, [true, 0]);
  });
  await check('calm: fewer people on a phone, and the card fits', async () => {
    assert.equal(await p.evaluate(() => office.agents.length), 7);
    await p.click('#funb');
    await step(p, 0.3);
    assert.ok((await p.evaluate(() => document.documentElement.scrollWidth)) <= 390);
    await shot(p, 'phone-offduty');
  });
});
console.log(`${ok.length} checks passed`);
process.exit();
