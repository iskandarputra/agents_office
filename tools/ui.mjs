// Clicks through the page like a person would: views, list, selecting, moving, a question, the live office, a phone.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ghosttyPlaces } from '../server/termconf.mjs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { TOOLS } from '../server/connect.mjs';
import { open, step, start, OUT } from './browser.mjs';
import { makePreview, servePreview } from './preview.mjs';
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
          o.errors.filter((e) => !/ERR_|EventSource|Failed to load|No picture of|may close only the windows/.test(e) &&
            !(name === 'evidence' && e.startsWith('Canvas2D: Multiple readback operations using getImageData are faster with the willReadFrequently attribute set to true.'))),
          [],
        ),
      );
    } finally {
      await o.close().catch(() => {});
    }
  };

/** The sessions have ended: everyone gets up, goes home or stays, and the others come in, as long as that takes. */
const relaxed = async (p) => {
  await p.evaluate(async () => {
    const S = office.sim;
    for (let i = 0; i < 6000 && (S.real.length || S.agents.length < 10 || S.fun.off().some((a) => a.going)); i++) {
      S.update(1 / 30, office.camera.position);
      if (i % 60 === 0) await new Promise((ok) => setTimeout(ok, 5));
    }
  });
  await step(p, 1);
};
/** What can be clicked: on the page, in the terminal and in the settings. Not what depends on who is around, or on what you have set up. */
async function buttons(p, before) {
  before?.();
  await p.waitForFunction(() => office.sim.real.length > 3);
  await p.waitForFunction(() => !document.getElementById('boardb').hidden && !document.getElementById('mach').hidden, null, { timeout: 15000 });
  // User-chosen private evidence is deliberately absent from the invented demo.
  const all = (at) => p.evaluate((at) => [...document.querySelectorAll(`${at} :is(button,input,select,textarea,summary)`)].filter((b) => b.id && b.offsetParent !== null && !/^(dayw|dayo|pstart|pend|offh|offset|costv|pullv|updk|updo|evattach|evview|evclear)$/.test(b.id)).map((b) => b.id).sort(), at),
    out = {};
  await step(p, 1);
  out.page = await all('body');
  await p.click('#termb');
  await p.waitForFunction(() => ['termgo', 'termv'].some((x) => document.getElementById(x).offsetParent));
  await p.waitForTimeout(500);
  if (await shown(p, '#termv')) await p.click('#termnew');
  out.terminal = await all('#term');
  await p.click('#termb');
  await p.click('#gear');
  for (const b of ['yoursb', 'termsetb', 'locksetb', 'alertsb', 'plugsb', 'pic', 'about']) {
    await p.click(`#${b}`);
    await p.waitForTimeout(150);
    out[b] = await all('dialog[open]');
  }
  await p.keyboard.press('Escape');
  return out;
}
await part('demo', { test }, async (p) => {
  await check('demo: says it is a demo', async () => assert.match(await text(p, '#mode'), /demo|sample/i));
  await check('demo: the brief is there and says it is made up', async () => {
    await p.click('#briefb');
    assert.match(await text(p, '#briefw'), /^Made up/);
    assert.match(await text(p, '#briefl'), /website is waiting for you/);
    await shot(p, 'demo-brief');
    await p.click('#briefweek');
    await p.waitForFunction(() => document.getElementById('work').open);
    assert.match(await text(p, '#workb'), /7 days before/);
    await shot(p, 'weeks');
    await p.click('#workx');
    await p.click('#briefx');
  });
  await check('demo: pull requests are samples, in the view and on the wall', async () => {
    await p.click('#pullv');
    assert.match(await text(p, '#pullb'), /made up[^]*Checks failed/);
    await shot(p, 'pulls');
    await p.click('#pullx');
  });
  await check('demo: the sidebar folds away, stays so, and comes back', async () => {
    await p.click('#sidex');
    assert.deepEqual([await shown(p, '#side'), await shown(p, '#rosterb')], [false, true]);
    await shot(p, 'folded');
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('agent-office.side')).folded), true);
    await p.click('#rosterb');
    assert.deepEqual([await shown(p, '#side'), await shown(p, '#rosterb')], [true, false]);
    await p.evaluate(() => document.activeElement.blur());
    await p.keyboard.press('b');
    assert.ok(!(await shown(p, '#side')));
    await p.keyboard.press('b');
    assert.ok(await shown(p, '#side'));
  });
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
      office.view('desks');
    });
    await step(p, 1);
    await p.click('#need');
    await step(p, 2);
    assert.ok(await shown(p, '#ask'));
    assert.match(await text(p, '#askc'), /git push origin/);
    await p.waitForTimeout(900);
    await p.click('#askc .btn.main');
    await p.waitForFunction(() => document.getElementById('ask').hidden);
    await p.keyboard.press('Escape');
  });
  await check('demo: About says what this is for, and Work shows made-up numbers as made up', async () => {
    await p.click('#gear');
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
    await p.click('#gear');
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
  await check('demo: settings open again where you left them, change section in place, and close three ways', async () => {
    const open = () => p.evaluate(() => [...document.querySelectorAll('dialog[open]')].map((d) => d.id).join());
    await p.click('#gear');
    assert.equal(await open(), 'picd');
    await p.click('#yoursb');
    await p.waitForFunction(() => document.querySelectorAll('dialog[open]').length === 1);
    assert.equal(await open(), 'yours');
    assert.ok((await shown(p, '#setupb')) && (await shown(p, '#alertsb')) && (await shown(p, '#plugsb')), 'the same settings as in the live office');
    await p.keyboard.press('Escape');
    assert.equal(await open(), '');
    await p.click('#gear');
    assert.equal(await open(), 'yours');
    await p.mouse.click(1270, 10); // beside the window
    assert.equal(await open(), '');
    await p.click('#gear');
    await p.click('#yoursx');
    assert.equal(await open(), '');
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
  await check('demo: the terminal, the board, a conversation and Set up work, and nothing of it leaves the page', async () => {
    const asked = [],
      see = (r) => /\/api\//.test(r.url()) && asked.push(r.url());
    p.on('request', see);
    const rows = () => p.evaluate(() => [...document.querySelectorAll('.tscreen:not([hidden]) .xterm-rows > div')].map((x) => x.textContent.replace(/\u00a0/g, ' ')).join('\n')),
      sees = async (re) => {
        for (let i = 0; i < 80 && !re.test(await rows()); i++) await p.waitForTimeout(100);
        assert.match(await rows(), re);
      };
    await p.click('#termb');
    await sees(/This is the demo/);
    await shot(p, 'demo-terminal');
    await p.click('#termnew');
    await p.click('#termd button:has-text("projects")');
    await p.click('#termd button:has-text("website")');
    await p.click('#termt button:last-child');
    await sees(/Type help/);
    await p.keyboard.type('npm test\n');
    await sees(/2 passed/);
    await p.keyboard.type('exit\n');
    await p.waitForFunction(() => !/website/.test(document.getElementById('termtabs').textContent)); // a shell that you leave takes its tab along
    await p.click('#termb');
    // a task from the form: somebody comes in and does it
    await p.click('#taskb');
    await p.waitForSelector('#termt button');
    await p.fill('#termask', 'Try a darker header');
    await p.click('#termt button:has-text("Claude Code")');
    await p.waitForFunction(() => office.sim.real.some((a) => a.d.term && a.d.id === 'pretend-11'));
    if (await p.evaluate(() => !document.getElementById('term').hidden)) await p.click('#termb');
    await p.click('#boardb');
    await p.waitForFunction(() => /Working[^]*Try a darker header/.test(document.getElementById('boardl').textContent));
    await shot(p, 'demo-board');
    await p.click('#boardx');
    await p.evaluate(() => [...document.querySelectorAll('#list button')].find((b) => b.children[1].textContent === 'shop-api').click());
    await step(p, 1);
    await p.click('#ptalk');
    await p.waitForFunction(() => /every item/.test(document.getElementById('talkl').textContent));
    await p.click('#talkx');
    await p.click('#pchg');
    await p.waitForFunction(() => /cart\.ts/.test(document.getElementById('chgl').textContent));
    await p.click('#chgl li:first-child > button');
    await p.click('.diff .plus >> nth=1');
    await p.keyboard.type('What if the count is missing?');
    await p.keyboard.press('Enter');
    await p.focus('.diff pre');
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('Enter');
    await p.keyboard.type('Not this one');
    await p.keyboard.press('Escape');
    assert.ok(await shown(p, '#chgd'), 'Esc leaves the note, not the window');
    assert.equal(await p.locator('#notel li').count(), 1);
    await p.click('.diff .minus');
    await p.keyboard.type('Good riddance');
    await shot(p, 'note');
    await p.click('#chgx'); // what you were writing is still there when you come back
    await p.click('#pchg');
    await p.waitForSelector('#chgl li');
    await p.click('#notes summary');
    assert.match(await text(p, '#notem'), /1\. src\/cart\.ts, line 13 before the change, which was removed:\n   > for [^]*Good riddance\n\n2\. src\/cart\.ts, line 14:\n   > sum \+= [^]*What if the count is missing\?$/);
    await p.click('#chgl li:first-child > button');
    await p.waitForSelector('.diff .noted');
    assert.equal(await p.locator('.diff .noted').count(), 2);
    await p.click('#noteb');
    await p.waitForTimeout(200);
    await shot(p, 'notes');
    const whole = await text(p, '#notem');
    // its turn would take a minute or two: end it
    await p.evaluate(async () => (await import('/js/office.js')).call('api/control/stop', { method: 'POST', body: JSON.stringify({ session: office.sel.d.id }) }));
    await p.waitForFunction(() => !document.getElementById('notego').disabled, null, { timeout: 8000 });
    await p.click('#notego');
    await p.waitForFunction(() => /^Sent to shop-api/.test(document.getElementById('notesaid').textContent));
    assert.ok(!(await shown(p, '#notes')));
    await p.click('#chgx');
    await p.click('#ptalk');
    await p.waitForFunction(() => /Good riddance/.test(document.getElementById('talkl').textContent));
    assert.ok(whole.includes('Good riddance'));
    await p.click('#talkx');
    await p.keyboard.press('Escape');
    await p.click('#gear');
    await p.click('#setupb');
    await p.waitForFunction(() => document.getElementById('setup').open && /Claude Code/.test(document.getElementById('stools').textContent));
    assert.match(await text(p, '#setup'), /Nothing you change here touches your computer/);
    await shot(p, 'demo-setup');
    await p.click('#setupx');
    assert.ok(await shown(p, '#mach'));
    p.off('request', see);
    assert.deepEqual(asked, [], 'the demo asks no office program');
  });
  await check('demo: evening and About work', async () => {
    await p.evaluate(() => {
      const t = document.getElementById('tod');
      t.value = 0;
      t.dispatchEvent(new Event('input'));
    });
    await step(p, 1);
    await p.click('#gear');
    await p.click('#about');
    await step(p, 0.3);
    assert.ok(await shown(p, '#info'));
    await shot(p, 'about');
    await p.click('#infox');
  });
});
if (!only || only === 'same') {
  // the demo has to look like the live office: the same people in both, and then the same buttons
  const seen = [];
  await part('same', { test, live: true, server: { terminal: () => true } }, async (p, office) => {
    // tools of its own: some fields show only with a connected one, and this computer may have none
    office.terminals.tools = () => [{ id: 'claude', name: 'Claude Code', connected: true, accounts: [] }, { id: 'codex', name: 'Codex', connected: true, accounts: [] }];
    await p.goto(`${new URL(p.url()).origin}/#open=${office.control.once()}`);
    await p.reload();
    await p.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 240000 });
    const { events } = await (await fetch(`${new URL(p.url()).origin}/api/state`)).json();
    assert.equal(events, 0);
    seen.push(await buttons(p, () => office.take(crowd())));
  });
  await part('same', { test }, async (p) => {
    seen.push(await buttons(p));
    await check('same: the demo has every button, panel and setting of the live office', async () => {
      const [live, demo] = seen;
      for (const k of Object.keys(live)) {
        const not = (x, y) => x[k].filter((b) => !y[k].includes(b)).join();
        assert.equal(not(live, demo), '', `${k}: only in the live office`);
        assert.equal(not(demo, live), '', `${k}: only in the demo`);
      }
    });
  });
}
{
  // the real setup, with empty folders in place of real settings
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'office-setup-')),
    old = Object.fromEntries(['AGENT_OFFICE_DIR', 'CLAUDE_CONFIG_DIR', 'CODEX_HOME', 'HOME', 'USERPROFILE'].map((k) => [k, process.env[k]]));
  if (!only || only === 'setup') {
    Object.assign(process.env, { AGENT_OFFICE_DIR: path.join(d, 'data'), CLAUDE_CONFIG_DIR: path.join(d, 'claude'), CODEX_HOME: path.join(d, 'codex'), HOME: d, USERPROFILE: d });
    fs.mkdirSync(process.env.CLAUDE_CONFIG_DIR);
    const S = await import('../server/setup.mjs'),
      settings = () => fs.readFileSync(path.join(d, 'claude', 'settings.json'), 'utf8'),
      said = (p, r) => p.waitForFunction((r) => new RegExp(r).test(document.getElementById('setupsaid').textContent), r, { timeout: 15000 });
    let gone = 0,
      again = 0,
      disk = '';
    const V = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version,
      webs = [];
    const R = 'https://github.com/iskandarputra/agents_office/releases/tag/v',
      github = async (url) =>
        url.endsWith('/latest') ? { status: 302, headers: new Headers({ location: `${R}9.1.0` }) } : { ok: true, status: 200, json: async () => ({ body: '## New\n- **Something** you will like\n- <b>Not</b> markup\n', assets: [{ name: 'agent-office-9.1.0-amd64.deb' }, { name: 'agent-office-9.1.0-arm64.deb' }] }) };
    await part('setup', { test, live: true, server: { setup: S, web: async (u) => webs.push(u), terminal: () => true, remote: { find: () => ['127.0.0.1'] }, pluginDir: path.join(d, 'plugins'), quit: () => gone++, restart: () => again++, updates: { version: V, installed: () => disk, kind: 'deb', get: github } } }, async (p, office) => {
      await check('setup: a window without the key only watches, and says so', async () => {
        await p.click('#hook');
        await p.waitForSelector('#setupno:not([hidden])');
        assert.match(await text(p, '#setupno'), /can only watch/);
        assert.ok(!(await shown(p, '#stools')));
      });
      await check('setup: the code in the address is swapped for the key, and the page opens by itself', async () => {
        await p.goto(`${new URL(p.url()).origin}/#open=${office.control.once()}&own`);
        await p.reload();
        await p.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 240000 });
        await step(p, 1);
        assert.equal(new URL(p.url()).hash, '');
        await p.evaluate(() => window.office.setup.first());
        assert.ok(await shown(p, '#setup'));
        assert.ok(!(await shown(p, '#sclaude')));
        await shot(p, 'setup');
      });
      await check('setup: one click connects Claude Code, and its switches show', async () => {
        await p.click('#stools [aria-label="Connect Claude Code"]');
        await said(p, 'Connected. Start Claude Code');
        assert.match(settings(), /office-hook/);
        assert.ok(await shown(p, '#sclaude'));
        assert.deepEqual([await p.isChecked('#sanswer'), await p.isChecked('#susage'), await p.isChecked('#sdetail')], [false, true, false]);
        await p.check('#sanswer');
        await said(p, 'On, for sessions');
        assert.match(settings(), /office-answer/);
        await p.uncheck('#sanswer');
        await said(p, 'Saved');
        assert.doesNotMatch(settings(), /office-answer/);
        await shot(p, 'setup-on');
      });
      await check('setup: phone, repositories and another computer', async () => {
        await p.check('#sphone');
        await p.waitForSelector('#sphoneo:not([hidden])');
        assert.match(await text(p, '#sauton'), /another folder/);
        assert.ok(await p.isDisabled('#sauto'));
        assert.match(await text(p, '#sphoneu'), /^https:\/\/ntfy\.sh\/office-/);
        assert.ok(await shown(p, '#sphoneq svg'));
        await p.locator('#sphoneo').scrollIntoViewIfNeeded();
        await shot(p, 'setup-alert');
        await p.fill('#srepos', 'nonsense');
        await p.click('#sgit button');
        await said(p, "doesn't look like a repository");
        await p.click('#setup summary');
        await p.fill('#spcn', 'laptop');
        await p.click('#spc button');
        await p.waitForSelector('#spcs code');
        assert.match(await text(p, '#spcl'), /laptop/);
        await shot(p, 'setup-more');
        await p.click('#spcl button');
        await said(p, "can't report here");
        await p.uncheck('#sphone');
        await p.waitForSelector('#sphoneo', { state: 'hidden' });
      });
      await check('setup: a phone scans the code, sees the whole question and answers it', async () => {
        await p.check('#sremote');
        await p.waitForSelector('#sremoteq svg');
        assert.match(await text(p, '#sremotes'), /^Scan this/);
        await p.locator('#sremoteo').scrollIntoViewIfNeeded();
        await shot(p, 'setup-remote');
        const { url } = await office.remote.on(), // the code in the picture is only good for one phone
          ctx = await p.context().browser().newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true, deviceScaleFactor: 2 }),
          m = await ctx.newPage(),
          bad = [];
        m.on('pageerror', (e) => bad.push(e.message));
        try {
          office.take([
            { type: 'agent.arrive', agent: 'ph1', project: 'shop-api', source: 'claude-code', ts: Date.now() - 500000 },
            { type: 'agent.arrive', agent: 'ph2', project: 'website', source: 'claude-code', ts: Date.now() - 500000 },
          ]);
          const t0 = Date.now(),
            turn = (agent) => [['turn.start', 400], ['tool.start', 300], ['tool.end', 200], ['turn.end', 1]].map(([type, s]) => ({ type, agent, source: 'claude-code', ts: t0 - s * 1000, ...(type[1] === 'o' ? { call: '1', kind: 'edit', text: 'Editing a.js' } : {}) }));
          let got = null,
            told = '';
          const review = 'Publish the package\n' + Array.from({ length: 40 }, (_, i) => `Review detail ${i + 1}`).join('\n');
          office.control.ask({ session: 'ph1', tool: 'Bash', input: { command: 'npm publish --tag <b>next</b>', description: review } }, (d) => (got = d));
          office.control.wait('ph2', (x) => (told = x));
          await m.goto(url);
          await m.waitForSelector('.need button.main:not([disabled])');
          assert.equal(new URL(m.url()).hash, '');
          assert.match(await text(m, '#asks'), /shop-api needs you.*npm publish --tag <b>next<\/b>.*Publish the package/s);
          const command = m.locator('.need pre').first(),
            details = m.locator('.need pre').nth(1);
          assert.equal(await command.getAttribute('tabindex'), '0');
          assert.equal(await command.getAttribute('role'), 'region');
          assert.equal(await command.getAttribute('aria-label'), 'Run this command?');
          assert.equal(await details.getAttribute('tabindex'), '0');
          assert.equal(await details.getAttribute('role'), 'region');
          assert.equal(await details.getAttribute('aria-label'), 'What it says this does');
          assert.equal(await details.textContent(), review);
          await details.focus();
          await m.keyboard.press('End');
          await m.waitForFunction(() => { const e = document.activeElement; return e?.scrollTop > 0 && e.scrollTop >= e.scrollHeight - e.clientHeight - 2; });
          await details.evaluate((e) => { e.scrollTop = 0; e.blur(); });
          await shot(m, 'phone-page');
          await m.click('.need button.main');
          await m.waitForSelector('.need', { state: 'detached' });
          assert.equal(await text(m, '#done'), 'Allowed');
          await m.waitForTimeout(500);
          await shot(m, 'phone-answered');
          assert.deepEqual(got, { behavior: 'allow' });
          const c = m.locator('.rows .card', { hasText: 'website' });
          await c.locator('summary').click();
          await c.locator('.chips button', { hasText: 'Run the tests' }).click();
          assert.equal(await c.locator('textarea').inputValue(), 'Run the tests');
          assert.equal(told, '', 'a tap only fills the field');
          await c.locator('textarea').fill('Go on');
          await c.locator('button', { hasText: 'Keep what I wrote' }).click();
          assert.equal(await c.locator('.mine').count(), 1);
          await shot(m, 'phone-says');
          await c.locator('.mine button').nth(1).click();
          assert.equal(await c.locator('.mine').count(), 0);
          await c.locator('button.main').click();
          await m.waitForFunction(() => /Sent/.test(document.querySelector('main').textContent));
          assert.equal(told, 'Go on');
          // an edit in colours, what a session did, the day, stopping with a second tap, and a task for the board
          const stopped = [],
            tasks = [],
            { can, stop, form, task, today } = office.remote;
          Object.assign(office.remote, { can: (id) => id === 'ph1' && !stopped.length, stop: async (id) => void stopped.push(id), form: () => ({ tools: [{ id: 'claude', name: 'Claude Code' }], places: [{ id: 'x1', name: 'shop-api' }] }), task: async (j) => void tasks.push(j), today: () => ({ work: 5.2 * 3600e3, tasks: { todo: 2, run: 1, done: 4 }, limits: [{ name: 'Claude Code', account: 'work', windows: [{ name: 'Week', used: 92, resets: Date.now() / 1000 + 90000 }, { name: '5 hours', used: 31, resets: Date.now() / 1000 + 5000 }] }] }) });
          office.take([{ type: 'turn.start', agent: 'ph1', source: 'claude-code' }, { type: 'agent.arrive', agent: 'ph3', project: 'docs', source: 'claude-code', ts: t0 - 500000 }, ...turn('ph3')]);
          await m.waitForFunction(() => /1 step, 1 file changed, 7 min/.test(document.getElementById('gdone').textContent) && /92%/.test(document.getElementById('today').textContent));
          await m.evaluate(() => scrollTo(0, 0));
          await shot(m, 'phone-day');
          const s = m.locator('#gwork .card', { hasText: 'shop-api' }).locator('.stop');
          await s.click();
          assert.deepEqual([await s.textContent(), stopped.length], ['Stop it now?', 0]);
          await s.click();
          await m.waitForFunction(() => document.getElementById('done').textContent === 'Stopped');
          assert.deepEqual(stopped, ['ph1']);
          await m.click('#addb');
          await m.waitForFunction(() => document.getElementById('addp').options.length === 1);
          await m.fill('#addx', 'Try a darker header');
          await shot(m, 'phone-task');
          await m.click('#addgo');
          await m.waitForFunction(() => document.getElementById('done').textContent === 'It’s on the board');
          assert.deepEqual(tasks, [{ text: 'Try a darker header', tool: 'claude', place: 'x1' }]);
          office.control.ask({ session: 'ph1', tool: 'Edit', input: { file_path: '/shop/a.js', old_string: 'const a = 1;\nlet b = 2;\nrun(a);', new_string: 'const a = 1;\nlet b = 3;\nlet c = 4;\nrun(a);', replace_all: true } }, () => {});
          await m.waitForSelector('.diff');
          assert.equal(await m.locator('.diff').textContent(), '  const a = 1;\n- let b = 2;\n+ let b = 3;\n+ let c = 4;\n  run(a);\n');
          assert.match(await text(m, '#asks'), /a\.js[^]*replace all/);
          await m.evaluate(() => scrollTo(0, 0));
          await m.waitForTimeout(1000);
          await shot(m, 'phone-edit');
          assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing sticks out sideways');
          // closed and opened again: still connected
          const again = await ctx.newPage();
          await again.goto(url.split('#')[0]);
          await again.waitForFunction(() => document.body.className === 'on');
          await again.close();
          Object.assign(office.remote, { can, stop, form, task, today });
          await p.waitForFunction(() => /Your phone is connected/.test(document.getElementById('sremotes').textContent));
          await shot(p, 'setup-remote-on');
          const m2 = await (await p.context().browser().newContext({ viewport: { width: 390, height: 844 }, isMobile: true, ignoreHTTPSErrors: true })).newPage();
          await m2.goto(url.split('#')[0]);
          await m2.waitForFunction(() => document.body.className === 'new');
          await shot(m2, 'phone-new');
          await m2.close();
          await p.uncheck('#sremote');
          await p.waitForSelector('#sremoteo', { state: 'hidden' });
          await m.waitForFunction(() => /can’t be reached/.test(document.getElementById('said').textContent), null, { timeout: 15000 });
          assert.deepEqual(bad, []);
        } finally {
          await ctx.close();
          office.take([{ type: 'agent.leave', agent: 'ph1' }, { type: 'agent.leave', agent: 'ph2' }]);
        }
      });
      await check('setup: a plugin runs only after your yes, and can’t reach anything', async () => {
        const at = path.join(d, 'plugins'),
          put = (id, name, code) => {
            fs.mkdirSync(path.join(at, id), { recursive: true });
            fs.writeFileSync(path.join(at, id, 'plugin.json'), JSON.stringify({ name, about: 'A test' }));
            fs.writeFileSync(path.join(at, id, 'main.js'), code);
          },
          frame = () => p.frames().find((f) => /\/plugin\?/.test(f.url())),
          base = new URL(p.url()).origin;
        fs.cpSync(new URL('../examples/plugins/longest-wait', import.meta.url), path.join(at, 'longest-wait'), { recursive: true });
        put('nosy', 'Nosy', `const r = [], t = async (n, f) => { try { await f(); r.push(n); } catch { r.push('no ' + n); } };
          (async () => {
          await t('fetch', () => fetch('${base}/api/state'));
          await t('internet', () => fetch('https://example.com', { mode: 'no-cors' }));
          await t('socket', () => new Promise((ok, no) => { const s = new WebSocket('ws://127.0.0.1:${new URL(base).port}'); s.onerror = no; s.onopen = ok; }));
          await t('page', () => document.title);
          await t('rtc', () => new RTCPeerConnection());
          await t('database', () => new Promise((ok, no) => { const q = indexedDB.open('x'); q.onsuccess = ok; q.onerror = no; }));
          await t('import', () => import('${base}/js/control.js'));
          await t('script', () => importScripts('${base}/js/qr.js'));
          await t('eval', () => eval('1'));
          await t('worker', () => new Promise((ok, no) => { const w = new Worker(URL.createObjectURL(new Blob(['fetch("https://example.com",{mode:"no-cors"}).then(()=>postMessage(1),()=>postMessage(0))']))); w.onmessage = (e) => (e.data ? ok() : no()); w.onerror = no; }));
          office.on((x) => [r.join(', '), { text: '<img src=x>' + JSON.stringify(x) }]);
          })();`);
        await p.click('#plugsb');
        await p.waitForSelector('#plugsl li');
        assert.equal(frame(), undefined);
        assert.ok(!(await shown(p, '#plugsl button:has-text("Show")')));
        const row = (n) => p.locator('#plugsl li', { hasText: n });
        await row('Longest wait').getByText('Allow').click();
        await row('Nosy').getByText('Allow').click();
        await shot(p, 'plugins');
        office.take([{ type: 'agent.arrive', agent: 'pl1', project: 'shop-api', source: 'claude-code' }, { type: 'input.needed', agent: 'pl1', text: 'Asks something' }]);
        await row('Longest wait').getByText('Show').click();
        await p.waitForTimeout(700);
        assert.match(await frame().locator('#root').textContent(), /shop-api(has just asked|has waited)/);
        await shot(p, 'plugin');
        await p.click('#plugx');
        await p.waitForTimeout(100);
        assert.equal(frame(), undefined, 'it ends with its window');
        await p.click('#gear');
        await p.click('#plugsb');
        await row('Nosy').getByText('Show').click();
        await p.waitForTimeout(1700);
        const said = await frame().locator('#root').textContent();
        assert.match(said, /^no fetch, no internet, no socket, no page, no rtc, no database, no import, no script, no eval, no worker<img src=x>/);
        assert.doesNotMatch(said, /pl1/);
        await p.click('#plugx');
        // another version needs another yes
        put('nosy', 'Nosy', 'office.show("new")');
        await p.click('#gear');
        await p.click('#plugsb');
        await p.waitForFunction(() => /It has changed since you allowed it/.test(document.getElementById('plugsl').textContent));
        office.take([{ type: 'agent.leave', agent: 'pl1' }]);
        await p.click('#setupb');
      });
      await check('setup: speaking fills the field, sends nothing, and needs a yes', async () => {
        await p.evaluate(() => {
          window.webkitSpeechRecognition = window.SpeechRecognition = class {
            static available = async () => window.__local || 'unavailable';
            start() {
              window.__rec = this;
            }
            stop() {
              this.stopped = true;
            }
          };
        });
        assert.equal(await p.locator('.mic:not([hidden])').count(), 0);
        await p.click('#yoursb');
        assert.match(await text(p, '#yvoicen'), /Switch it on to see/);
        await p.check('#yvoice');
        await p.waitForFunction(() => /Google or Microsoft/.test(document.getElementById('yvoicen').textContent));
        await p.waitForFunction(() => document.querySelectorAll('.mic:not([hidden])').length === 3);
        await p.click('#yoursx');
        await p.click('#taskb');
        await p.fill('#termask', 'Fix the login');
        await p.click('#termask + .mic');
        await p.waitForFunction(() => window.__rec);
        await p.evaluate(() => window.__rec.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'and test it' }], { isFinal: true })] }));
        assert.equal(await p.inputValue('#termask'), 'Fix the login and test it');
        await shot(p, 'voice');
        assert.equal(office.terminals.running, 0);
        await p.click('#termx');
        await p.waitForFunction(() => window.__rec.stopped);
        await p.click('#gear');
        await p.click('#setupb').catch(() => {});
      });
      await check('setup: a newer version is offered, with the right file, and can wait', async () => {
        await p.click('#about');
        assert.match(await text(p, '#infoh'), new RegExp(`Version ${V}.*Iskandar Putra`, 's'));
        await shot(p, 'about');
        // the office's own window has a browser profile where nobody is signed in, so links go to your usual browser
        await p.click('#infoh a:last-child');
        for (let i = 0; i < 40 && !webs.length; i++) await p.waitForTimeout(50);
        assert.deepEqual([webs, p.context().pages().length], [['https://github.com/iskandarputra/agents_office'], 1]);
        await p.click('#updk');
        await p.waitForFunction(() => document.getElementById('updt').textContent === 'Version 9.1.0 is here');
        assert.match(await p.getAttribute('#updg', 'href'), /download\/v9\.1\.0\/agent-office-9\.1\.0-(amd|arm)64\.deb$/);
        assert.match(await text(p, '#updl'), /Something you will like.*<b>Not<\/b> markup/s);
        assert.match(await text(p, '#updc'), /^sudo apt install \.\/agent-office-9/);
        await shot(p, 'update');
        await p.click('#infox');
        assert.ok(await shown(p, '#upd'));
        await shot(p, 'update-side');
        await p.click('#upd');
        await p.click('#upds');
        assert.ok(!(await shown(p, '#upd')));
        await p.click('#setupb');
      });
      await check('setup: a version that is installed but does not run yet says so, and restarts', async () => {
        disk = '8.0.0';
        await p.evaluate(() => document.getElementById('setup').close());
        await p.click('#gear').catch(() => {});
        await p.click('#about');
        await p.waitForSelector('#updre:not([hidden])');
        assert.match(await text(p, '#updrt'), new RegExp(`8\\.0\\.0 is installed, but ${V} still runs`));
        await shot(p, 'restart');
        await p.evaluate(() => (window.close = () => (window.__closed = true)));
        await p.click('#updrb');
        await p.waitForFunction(() => window.__closed);
        for (let i = 0; i < 40 && !again; i++) await p.waitForTimeout(50);
        assert.equal(again, 1);
        disk = '';
        await p.click('#infox');
        assert.match(await text(p, '#upd'), /Restart for version 8\.0\.0/);
      });
      await check('setup: the radio plays, makes room, and stops with the sound', async () => {
        const { createServer } = await import('node:http');
        const head = Buffer.alloc(44);
        head.write('RIFF'), head.writeUInt32LE(0x7fffffff, 4), head.write('WAVEfmt ', 8), head.writeUInt32LE(16, 16), head.writeUInt16LE(1, 20), head.writeUInt16LE(1, 22);
        head.writeUInt32LE(8000, 24), head.writeUInt32LE(16000, 28), head.writeUInt16LE(2, 32), head.writeUInt16LE(16, 34), head.write('data', 36), head.writeUInt32LE(0x7fffff00, 40);
        const st = createServer((q, r) => {
          r.writeHead(200, { 'content-type': 'audio/wav' });
          r.write(head);
          const t = setInterval(() => r.write(Buffer.alloc(16000)), 100);
          r.on('close', () => clearInterval(t));
        });
        await new Promise((ok) => st.listen(0, '127.0.0.1', ok));
        try {
          await p.click('#funb');
          assert.match(await text(p, '#radfree'), /Creative Commons/);
          await p.selectOption('#radw', 'own');
          await p.click('#radp');
          assert.match(await text(p, '#radn'), /Paste the address/);
          await p.fill('#rada', `http://127.0.0.1:${st.address().port}/`);
          await p.click('#radp');
          await p.waitForFunction(() => /is playing/.test(document.getElementById('radn').textContent), null, { timeout: 20000 });
          assert.deepEqual([await text(p, '#radp'), await p.getAttribute('#snd', 'aria-pressed')], ['Stop', 'true']);
          await p.locator('#radf').scrollIntoViewIfNeeded();
          await shot(p, 'radio');
          await p.click('#sndq');
          assert.deepEqual([await text(p, '#radp'), await p.getAttribute('#snd', 'aria-pressed')], ['Play', 'false']);
          await p.click('#radmy summary');
          const n = webs.length;
          await p.click('#radl a >> nth=0');
          for (let i = 0; i < 40 && webs.length === n; i++) await p.waitForTimeout(50);
          assert.equal(webs.at(-1), 'https://radio.rtm.gov.my/');
          await p.locator('#radmy').scrollIntoViewIfNeeded();
          await shot(p, 'radio-my');
          await p.click('#funx');
        } finally {
          st.closeAllConnections();
          st.close();
        }
        await p.evaluate(() => window.office.setup.show());
      });
      await check('setup: another account shows by itself, connects on its own, and can be chosen for a task', async () => {
        const at = path.join(d, '.claude-work');
        fs.mkdirSync(at);
        fs.writeFileSync(path.join(at, 'settings.json'), '{}');
        await p.evaluate(() => (document.getElementById('setup').close(), window.office.setup.show()));
        await p.waitForSelector('#stools [aria-label="Connect Claude Code, work"]');
        await p.locator('#stools').scrollIntoViewIfNeeded();
        await shot(p, 'setup-accounts');
        await p.click('#stools [aria-label="Connect Claude Code, work"]');
        await said(p, 'Connected. Start Claude Code');
        assert.match(fs.readFileSync(path.join(at, 'settings.json'), 'utf8'), /--account \\"work\\"/);
        // New task has a button for each, and starts the one you click
        const was = [office.terminals.tools, office.terminals.open];
        let got = null;
        office.terminals.tools = () => [{ id: 'claude', name: 'Claude Code', connected: true, accounts: [{ dir: '~/claude', name: 'main', connected: true }, { dir: '~/.claude-work', name: 'work', connected: true }] }];
        office.terminals.open = (x) => ((got = x), { error: 'Not in this check.' });
        try {
          await p.click('#setupx');
          await p.click('#termb');
          await p.locator('#termt button', { hasText: 'Claude Code, work' }).waitFor() /* the buttons of last time show until the server has answered */;
          assert.deepEqual(await p.locator('#termt b').allTextContents(), ['Claude Code, main', 'Claude Code, work', 'Just a terminal']);
          await p.waitForFunction(() => document.getElementById('termin').title);
          await shot(p, 'terminal-accounts');
          await p.click('#termt button:nth-child(2)');
          await p.waitForFunction(() => /Not in this check/.test(document.getElementById('termsaid').textContent));
          assert.deepEqual([got.tool, got.account], ['claude', '~/.claude-work']);
        } finally {
          [office.terminals.tools, office.terminals.open] = was;
        }
        await p.click('#termx');
        await p.evaluate(() => window.office.setup.show());
        await p.click('#stools [aria-label="Disconnect Claude Code, work"]');
        await said(p, 'Claude Code, work is disconnected');
        assert.match(settings(), /office-hook/, 'the other account stays connected');
        fs.rmSync(at, { recursive: true });
        await p.evaluate(() => (document.getElementById('setup').close(), window.office.setup.show()));
        await p.waitForSelector('#stools [aria-label="Disconnect Claude Code"]');
      });
      await check('setup: disconnecting takes everything out again, and Quit closes the office', async () => {
        await p.click('#stools [aria-label="Disconnect Claude Code"]');
        await said(p, 'is disconnected');
        assert.doesNotMatch(settings(), /office-/);
        await p.click('#setupq');
        await p.waitForTimeout(500);
        assert.equal(gone, 1);
      });
    });
    for (const [k, v] of Object.entries(old)) if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  }
  fs.rmSync(d, { recursive: true, force: true });
}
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
  await check('live: how busy the computer is, with details, and it can be switched off', async () => {
    await p.waitForSelector('#mach:not([hidden])', { timeout: 15000 });
    await p.waitForFunction(() => /CPU/.test(document.getElementById('machb').textContent), null, { timeout: 15000 });
    assert.match(await text(p, '#machb'), /Memory\d+%/);
    await p.click('#machb');
    assert.match(await text(p, '#machl'), /GB of \d+ GB/);
    assert.match(await text(p, '#machc'), /\d[:.]\d\d/);
    assert.match(await text(p, '#machz'), /Today.*20\d\d.*Tokyo/s);
    await shot(p, 'machine');
    await p.click('#machb');
    await p.click('#gear');
    await p.click('#yoursb');
    await p.click('#ymachine');
    await p.waitForSelector('#machp', { state: 'hidden', timeout: 8000 });
    assert.ok(await shown(p, '#machc'), 'the clock stays');
    await shot(p, 'clock');
    await p.click('#yclock');
    await p.waitForSelector('#mach', { state: 'hidden', timeout: 8000 });
    await p.click('#yclock');
    await p.click('#ymachine');
    await p.waitForSelector('#machp:not([hidden])', { timeout: 8000 });
    await p.click('#yoursx');
  });
  await check('live: the opening greets, says what it does, and when something fails offers to try again', async () => {
    const q = await p.context().newPage();
    await q.route('**/js/main.js', (r) => new Promise((ok) => setTimeout(ok, 1500)).then(() => r.abort()).catch(() => {}));
    await q.goto(p.url(), { waitUntil: 'commit' });
    await q.waitForSelector('#hi:not(:empty)');
    assert.match(await text(q, '#hi'), /^Good (morning|afternoon|evening)|^Hello/);
    assert.doesNotMatch(await text(q, '#load'), /\bMB\b|%/);
    await q.waitForSelector('#again:not([hidden])', { timeout: 15000 });
    assert.match(await text(q, '#msg'), /could not load/);
    await q.close();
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
    assert.ok(!(await shown(p, '#askb')) && !(await shown(p, '#askc')) && !(await shown(p, '#say')), 'nothing to answer with unless it was switched on');
    assert.match(await text(p, '#askq'), /Switch it on in Settings/);
    await shot(p, 'needs-you');
  });
  await check('live: who has finished comes next, until you look at them, and N goes there', async () => {
    const rows = () => p.evaluate(() => [...document.querySelectorAll('#list button')].map((b) => [b.children[1].textContent, b.className.trim(), b.children[2].textContent]));
    await p.keyboard.press('Escape');
    await step(p, 0.5);
    let l = await rows();
    assert.deepEqual(l[1], ['shop-api 2', 'turn', 'Finished, your turn']);
    await p.keyboard.press('n');
    assert.equal(await p.evaluate(() => office.sel.d.name), 'website', 'questions first');
    await p.keyboard.press('n');
    await step(p, 0.5);
    assert.equal(await p.evaluate(() => office.sel.d.name), 'shop-api 2');
    l = await rows();
    assert.deepEqual(l[1].slice(0, 2), ['shop-api 2', ''], 'looked at, and still in its place');
    assert.ok(!(await shown(p, '#pdid')), 'its words need the key');
    await p.keyboard.press('Escape');
    await step(p, 0.5);
  });
  await check('live: the panel at the right gets wider when you drag its edge, and stays so', async () => {
    const wide = () => p.evaluate(() => document.getElementById('panel').offsetWidth),
      open = () => p.evaluate(() => office.select(office.sim.ids.get('s1'))),
      drag = async (by) => {
        const b = await p.locator('#pgrip').boundingBox(),
          y = b.y + b.height / 2;
        await p.mouse.move(b.x + 6, y);
        await p.mouse.down();
        await p.mouse.move(b.x + 6 + by / 2, y + 9);
        await p.mouse.move(b.x + 6 + by, y);
        await p.mouse.up();
      };
    assert.ok(!(await shown(p, '#pgrip')), 'no edge without a panel');
    await open();
    await step(p, 1);
    await p.waitForTimeout(300);
    const first = await wide(),
      eye = await p.evaluate(() => office.camera.position.toArray());
    await drag(-150);
    assert.equal(await wide(), first + 150);
    assert.deepEqual(await p.evaluate(() => office.camera.position.toArray()), eye, 'the room stays still');
    await shot(p, 'panel-wide');
    const kept = await p.evaluate(() => localStorage.getItem('agent-office.wide'));
    assert.equal(kept, String(first + 150));
    await drag(-2000);
    const apart = await p.evaluate(() => [document.getElementById('side'), document.getElementById('panel')].map((x) => x.getBoundingClientRect()).reduce((a, b) => b.left - a.right));
    assert.ok(apart > 0, 'it never covers the list');
    await p.focus('#pgrip');
    const most = await wide();
    await p.keyboard.press('ArrowRight');
    assert.equal(await wide(), most - 40);
    await p.dblclick('#pgrip');
    assert.equal(await wide(), first);
    assert.equal(await p.evaluate(() => localStorage.getItem('agent-office.wide')), null);
    await p.evaluate(() => document.activeElement.blur());
    await p.keyboard.press('Escape');
    await step(p, 0.5);
    assert.ok(!(await shown(p, '#pgrip')));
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
  await check('live: with --control and the link, you answer and write on the page', async () => {
    await p.evaluate(() => office.select(office.sim.real.find((a) => a.name === 'website')));
    await step(p, 1);
    const id = await p.evaluate(() => office.sel.d.id),
      got = [];
    office.control.ask({ session: id, tool: 'Bash', input: { command: 'git push', description: '<b>Send it</b>', timeout: 5 } }, (d) => got.push(d));
    await p.waitForFunction(() => office.control.there);
    await step(p, 0.5);
    assert.match(await text(p, '#askq'), /open the office again/, 'without the key there is still nothing to click');
    assert.ok(!(await shown(p, '#askc')));
    await p.evaluate((k) => {
      office.control.key = k;
      return office.control.load();
    }, office.control.key);
    await step(p, 0.5);
    assert.deepEqual(await p.locator('#askc pre').allTextContents(), ['git push', '<b>Send it</b>', '5'], 'all of it, as text');
    assert.ok(await p.isDisabled('#askc .btn.main'), 'not at once, so no click by accident');
    await p.fill('#askc input', 'not yet');
    await step(p, 1);
    assert.equal(await p.inputValue('#askc input'), 'not yet', 'what you type stays');
    await shot(p, 'answer');
    await p.click('#askc .btn:not(.main)');
    await p.waitForFunction(() => document.getElementById('askc').hidden);
    assert.deepEqual(got.pop(), { behavior: 'deny', message: 'not yet' });
    const input = { questions: [{ question: 'Which?', options: [{ label: 'One' }, { label: 'Two' }], multiSelect: true }] };
    office.control.ask({ session: id, tool: 'AskUserQuestion', input }, (d) => got.push(d));
    await p.waitForFunction(() => document.querySelector('#askc fieldset') || (office.frame(16), false));
    await p.click('#askc label:nth-of-type(1)');
    await p.click('#askc label:nth-of-type(2)');
    await p.fill('#askc input[type=text]', 'Three');
    await p.click('#askc .btn.main');
    await p.waitForFunction(() => document.getElementById('askc').hidden);
    assert.equal(got.pop().updatedInput.answers['Which?'], 'One, Two, Three');
    assert.ok(await p.isDisabled('#saygo'), 'nobody waits for a message yet');
    office.control.wait(id, (x) => got.push(x));
    await p.waitForFunction(() => !document.getElementById('saygo').disabled || (office.frame(16), false));
    await p.fill('#sayt', 'wasd e v');
    await p.press('#sayt', 'Enter');
    await p.waitForFunction(() => !document.getElementById('sayt').value);
    assert.equal(got.pop(), 'wasd e v');
    assert.equal(await p.evaluate(() => office.you.on), false, 'typing does not walk');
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
      ['firmware', 'Embedded software engineer'],
      ['radio-tools', 'Electronics engineer'],
      ['fleet-planner', 'Fleet management engineer'],
    ]) {
      await p.click(`#list button:has(b:text-is("${n}"))`);
      assert.ok((await text(p, '#facts')).includes(r), n);
    }
  });
  await check('robots: Bring coffee, from the click to the empty cup', async () => {
    await p.click('#list button:has(b:text-is("shop-api"))');
    await p.evaluate(() => ((office.sim.coffee.next = 1e9), (office.sim.coffee.queue.length = 0)));
    assert.equal(await text(p, '#pcofb'), 'Bring coffee');
    await p.click('#pcofb');
    assert.ok(await p.isDisabled('#pcofb'));
    assert.match(await text(p, '#pcofb'), /ordered|in line|on its way/i);
    assert.ok(await run("C.cups.some((c) => c.at === 'table' && c.who?.name === 'shop-api')"), 'the cup arrives');
    const d = await p.evaluate(() => {
      const c = office.sim.coffee.cups.find((c) => c.who?.name === 'shop-api'),
        s = office.agents.find((a) => a.name === 'shop-api').home;
      return Math.hypot(c.g.position.x - s.x, c.g.position.z - s.z);
    });
    assert.ok(d < 1.1, `on the desk, ${d.toFixed(2)} m from the chair`);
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
    await p.evaluate(() => office.sim.coffee.order(office.agents.find((a) => a.name === 'shop-api')));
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
    await p.click('#list button:has(b:text-is("docs"))');
    await step(p, 0.5);
    await p.click('#pcofb');
    await p.click('#funb');
    await p.click('#cofon');
    assert.equal(await p.evaluate(() => office.sim.coffee.queue.length), 0);
    assert.match(await p.evaluate(() => localStorage.getItem('agent-office.offduty')), /"coffee":false/);
    await shot(p, 'coffee-setting');
    await p.click('#funx');
    await p.click('#list button:has(b:text-is("docs"))');
    await step(p, 0.5);
    assert.ok(!(await shown(p, '#pcof')));
    assert.ok(await run("C.charging && C.cups.every((c) => c.at === 'home') && /Off duty/.test(C.job)", 500), 'it finishes and stays at its charger');
    await p.click('#funb');
    await p.click('#cofon');
    await p.click('#funx');
    assert.equal(await p.evaluate(() => office.sim.coffee.on), true);
  });
});
const till = async (p, f, secs = 40) => {
    for (let i = 0; i < secs && !(await p.evaluate(f)); i++) await step(p, 1);
    const y = () => (({ a, to }) => JSON.stringify([a.p.pos, a.p.cur, !!a.seat, !!a.p.mv, to, document.getElementById('toast').textContent]))(office.you);
    assert.ok(await p.evaluate(f), `not within ${secs} s: ${f} ${await p.evaluate(y)}`);
  },
  pose = (p) => p.evaluate(() => (({ x, z }) => ({ x, z, yaw: office.you.a.p.yaw, seat: !!office.you.a.seat }))(office.you.a.p.pos)),
  walkIn = async (p, mouse = false) => {
    await p.evaluate((m) => (office.you.set.mouse = m), mouse);
    await p.click('#youb');
    await p.waitForFunction(() => office.you.on);
    await step(p, 1);
  };
await part('you', { test, day: 'off' }, async (p) => {
  await check('you: Walk puts you in the office, and you count as nobody', async () => {
    const n = await p.evaluate(() => [office.agents.length, office.sim.real.length]);
    await walkIn(p);
    assert.deepEqual(await p.evaluate(() => [office.agents.length, office.sim.real.length]), n);
    assert.ok((await shown(p, '#youbar')) && !(await shown(p, '#views')));
    assert.doesNotMatch(await p.evaluate(() => JSON.stringify(office.sim.stats)), /"You"/);
    assert.equal(await p.evaluate(() => office.agents.some((a) => a.av === office.you.a.av)), false, 'a look of your own');
  });
  await check('you: the keys walk, and walls and furniture stop you', async () => {
    await p.evaluate(() => office.you.run(office.you.walkTo(9.4, -4.9)));
    await till(p, () => !office.you.to && Math.hypot(office.you.a.p.pos.x - 9.4, office.you.a.p.pos.z + 4.9) < 0.1);
    for (const k of ['w', 'd', 's', 'a']) {
      await p.keyboard.down(k);
      await step(p, 5);
      await p.keyboard.up(k);
      const q = await p.evaluate(async () => (await import('./js/nav.js')).free(office.you.a.p.pos.x, office.you.a.p.pos.z));
      assert.ok(q, `on free floor after ${k}`);
    }
    const b = await pose(p);
    await step(p, 1);
    const c = await pose(p);
    assert.ok(Math.hypot(b.x - c.x, b.z - c.z) < 0.3, 'you stop when you let go');
  });
  await check('you: sit, stand up with E, solder nothing twice, coffee in the hand', async () => {
    await p.evaluate(() => {
      // nobody off duty may take the sofa first: that is right in the office, but not what this checks
      const f = office.fun,
        can = f.can;
      f.can = function () {
        const { sofa, nap, ...o } = can.call(this);
        return o;
      };
      window.sofasBack = () => (f.can = can);
      for (const a of f.off()) if (['sofa', 'nap'].includes(a.kind)) f.send(a, 'chat');
    });
    await till(p, () => office.sim.sofas.some((s) => !s.who)); // all three can be taken: somebody has to get up first
    await p.evaluate(() => office.you.run(office.you.sit(office.sim.sofas.find((s) => !s.who))));
    await till(p, () => office.you.a.seat && !office.you.a.p.mv);
    await p.evaluate(() => window.sofasBack());
    await p.keyboard.press('e');
    await till(p, () => !office.you.a.seat && !office.you.a.p.mv, 8);
    await p.evaluate(() => office.you.run(office.you.visit('kitchen', office.you.coffee())));
    await till(p, () => !!office.you.a.prop);
  });
  await check('you: through your eyes, and back', async () => {
    await p.keyboard.press('v');
    await step(p, 1);
    const s = await p.evaluate(() => [office.camera.position.y, office.you.a.p.root.visible]);
    assert.ok(s[0] > 1.4 && s[0] < 1.85, `eyes at ${s[0]}`);
    assert.equal(s[1], false);
    const y = await p.evaluate(() => office.you.yaw);
    await p.mouse.move(700, 300);
    await p.mouse.down();
    await p.mouse.move(800, 300, { steps: 3 });
    await p.mouse.up();
    assert.notEqual(await p.evaluate(() => office.you.yaw), y);
    await shot(p, 'your-eyes');
    await p.keyboard.press('v');
    await step(p, 1);
    assert.equal(await p.evaluate(() => office.you.a.p.root.visible), true);
  });
  await check('you: somebody off duty talks with you, and goes on afterwards', async () => {
    await p.evaluate(() => {
      window.o = office.fun.off().find((a) => a.p.pos.z < 0 && !['tennis', 'photo', 'walk', 'arcade', 'meeting'].includes(a.kind)); // from the terrace it's a long walk
      office.you.person(o, 600, 300);
    });
    await p.click('#thingb button');
    await till(p, () => office.you.a.coming === o && !o.p.mv);
    // from the far end it takes longer than they'd wait for somebody who isn't coming, and no robot takes them away meanwhile
    const r = await p.evaluate(() => {
      const y = office.you.a, run = y.run;
      y.run = null; // as if it were a long way
      for (let i = 0; i < 30 * 30; i++) office.sim.update(1 / 30, office.camera.position);
      office.fun.snack(o, office.sim.tray);
      y.run = run;
      return [o.kind, office.fun.spare(0, 0).includes(o)];
    });
    assert.deepEqual(r, ['you', false]);
    await till(p, () => o.kind === 'you' && o.there);
    await step(p, 3);
    await shot(p, 'talking');
    await p.keyboard.down('s');
    await step(p, 1.5);
    await p.keyboard.up('s');
    await step(p, 4);
    assert.notEqual(await p.evaluate(() => o.kind), 'you');
  });
  await check('you: a session that needs your chair gets it', async () => {
    await p.evaluate(() => {
      const y = office.you;
      window.s = office.sim.seats.find((s) => s.kind === 'desk' && !s.who && !y.taken(s));
      y.run(y.sit(s));
    });
    await till(p, () => office.you.a.seat === s && !office.you.a.p.mv);
    await p.evaluate(() => {
      for (let i = 0; i < 9; i++) document.getElementById('pstart').click();
    });
    await step(p, 25);
    const r = await p.evaluate(() => {
      const o = office.sim.real.find((a) => a.home === s);
      return { real: office.sim.real.length, taken: !!o, me: office.you.a.seat === s, who: !o || s.who === o || !o.seat };
    });
    assert.ok(r.real >= 5, JSON.stringify(r));
    assert.ok(!(r.taken && r.me) && r.who, JSON.stringify(r));
  });
  await check('you: change your look, leave with Escape, and the page remembers', async () => {
    await p.click('#youlook');
    await p.locator('#whol button').nth(6).click();
    const id = await p.evaluate(() => office.you.set.look);
    assert.ok(id);
    await p.click('#whox');
    await p.waitForFunction(() => office.you.a.av === office.you.set.look || (office.frame(16), false), null, { timeout: 20000 });
    await p.keyboard.press('Escape');
    if (await p.evaluate(() => office.you.on)) await p.keyboard.press('Escape');
    await step(p, 1);
    assert.deepEqual(await p.evaluate(() => [office.you.on, office.sim.all.length === office.agents.length, office.sim.seats.some((s) => s.who?.you)]), [
      false,
      true,
      false,
    ]);
    assert.ok(await shown(p, '#views'));
    assert.equal(JSON.parse(await p.evaluate(() => localStorage.getItem('agent-office.you'))).look, id);
  });
  await check('you: with Mouse look the mouse turns you directly, and gives itself back when something needs it', async () => {
    await p.evaluate(() => office.you.leave());
    await walkIn(p, true);
    const aiming = (on) => p.waitForFunction((on) => office.you.aiming === on, on, { timeout: 5000 }),
      yaw = () => p.evaluate(() => (office.you.first ? office.you.yaw : office.goal.az));
    await aiming(true);
    for (const first of [false, true]) {
      await p.evaluate((f) => office.you.see(f), first);
      await p.mouse.move(400, 300);
      await p.waitForTimeout(100);
      const a = await yaw();
      await p.mouse.move(520, 300, { steps: 4 }); // no button is down
      await p.waitForTimeout(100);
      const d = await p.evaluate(([a, b]) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), [a, await yaw()]);
      assert.ok(d < -0.1, `turned by ${d}`); // to the right
      await step(p, 1);
      await shot(p, first ? 'walk-mouse-eyes' : 'walk-mouse');
    }
    // a panel takes the mouse, and closing it gives it back to the room
    await p.evaluate(() => document.getElementById('alertd').showModal());
    await step(p, 0.2);
    await aiming(false);
    await p.evaluate(() => document.getElementById('alertd').close());
    await step(p, 0.2);
    await aiming(true);
    // M switches to dragging, and leaving gives the mouse back
    await p.keyboard.press('m');
    await aiming(false);
    assert.equal(await p.getAttribute('#youmouse', 'aria-pressed'), 'false');
    await p.keyboard.press('m');
    await aiming(true);
    await p.evaluate(() => office.you.leave());
    await aiming(false);
  });
});
await part('phone', { test, width: 390, height: 780, dark: true }, async (p) => {
  await check('phone: nothing sticks out sideways', async () =>
    assert.ok((await p.evaluate(() => document.documentElement.scrollWidth)) <= 390),
  );
  await check('phone: Walk fits, and tapping the floor walks', async () => {
    await p.click('#youb');
    await p.waitForFunction(() => office.you.on);
    await step(p, 1);
    const b = await p.locator('#youbar').boundingBox();
    assert.ok(b.x >= 0 && b.x + b.width <= 390, JSON.stringify(b));
    const a = await p.evaluate(() => ({ ...office.you.a.p.pos }));
    await p.mouse.click(150, 560);
    await step(p, 4);
    const c = await p.evaluate(() => ({ ...office.you.a.p.pos, card: !document.getElementById('thing').hidden }));
    assert.ok(c.card || Math.hypot(a.x - c.x, a.z - c.z) > 0.2, JSON.stringify([a, c]));
    await shot(p, 'phone-you');
    await p.evaluate(() => {
      office.you.leave();
      office.select(null); // the tap may have hit somebody
    });
    await step(p, 1);
  });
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
  await check('offduty: the demo replays a made-up day, says so, and goes back', async () => {
    await p.click('#replayb');
    await p.waitForFunction(() => office.replay.on);
    await step(p, 0.3);
    assert.match(await text(p, '#mode'), /made-up/);
    assert.match(await text(p, '#replayt'), /made-up day/);
    await p.waitForFunction(() => office.sim.real.length > 0, null, { timeout: 15000 });
    await p.click('#replayx');
    await p.click('#dayw');
    await p.waitForFunction(() => document.body.dataset.day === 'work');
    await p.click('#replayb');
    await p.waitForFunction(() => office.replay.on);
    await p.click('#replayx');
    await p.waitForFunction(() => document.body.dataset.day === 'work' && !office.replay.on);
    await p.click('#dayo');
    await p.waitForFunction(() => document.body.dataset.day === 'off');
    await relaxed(p);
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
        a = F.off().find((x) => !x.seat && !x.trip && x.kind !== 'tennis');
      F.setParty(false);
      // the coffee robot may call them away in between
      for (let i = 0; i < 5 && !(a.pc && a.seat); i++) {
        F.send(a, 'desk');
        run(30);
      }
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
  await check('offduty: somebody called while coming back from the street is free for a session again', async () => {
    const r = await p.evaluate(async () => {
      const S = office.sim,
        a = S.fun.off().find((x) => !x.seat && !x.trip && x.kind !== 'tennis'),
        run = async (s, end = () => false) => {
          for (let i = 0; i < s * 30 && !end(); i++) {
            S.update(1 / 30, office.camera.position);
            if (i % 90 === 0) await new Promise((ok) => setTimeout(ok, 2));
          }
        };
      S.fun.send(a, 'outside');
      await run(90, () => S.below(a));
      const down = S.below(a);
      S.fun.send(a, 'coffee');
      await run(120, () => a.trip && !S.below(a) && a.p.pos.x < 18);
      S.fun.send(a, 'desk');
      await run(1);
      return [down, S.below(a), a.trip];
    });
    assert.deepEqual(r, [true, false, false]);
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
    await p.click('#dayo');
    await relaxed(p);
    assert.equal(await p.locator('#list li').count(), 0);
    const stay = await p.evaluate(() => office.fun.off().length); // people come and go
    assert.ok(stay >= 8 && stay <= 10, `${stay} people`);
  });
});
await part('outside', { test, day: 'off' }, async (p) => {
  await check('outside: staff on the ground floor are no agents and in no list', async () => {
    await p.click('[data-v="ground"]');
    await step(p, 1);
    await p.waitForFunction(() => office.staff.people.filter((o) => o.p).length > 1, null, { timeout: 40000 });
    const r = await p.evaluate(() => ({ in: office.staff.people.some((o) => office.sim.agents.some((a) => a.p === o.p)), list: document.querySelectorAll('#offlist li').length }));
    assert.deepEqual(r, { in: false, list: 10 });
  });
  await check('outside: the two new views show the street and the ground floor', async () => {
    for (const v of ['outside', 'ground']) {
      await p.click(`[data-v="${v}"]`);
      await step(p, 1);
      assert.ok(await p.evaluate(() => office.camera.position.y < -0.5 && office.room.out.within.visible), v);
    }
    await p.click('[data-v="overview"]');
    await step(p, 1);
    assert.ok(await p.evaluate(() => office.camera.position.y > 1));
  });
  await check('outside: what stands still on the ground floor is joined, and the doors and chairs are not', async () => {
    const r = await p.evaluate(() => {
      const o = office.room.out,
        n = (g) => g.children.filter((m) => m.isMesh).length,
        x = () => JSON.stringify(o.group.children.map((c) => c.position.x)),
        shut = x();
      o.open(1);
      const lift = x();
      o.open(0);
      o.door(1);
      const door = x();
      o.door(0);
      return { within: n(o.within), group: n(o.group), yard: n(o.yard), chairs: o.within.children.filter((c) => c.userData.ac).length, lift: lift !== shut, door: door !== shut };
    });
    assert.ok(r.within < 40 && r.group < 40 && r.yard < 20, JSON.stringify(r));
    assert.deepEqual([r.chairs, r.lift, r.door], [9, true, true]);
  });
  await check('outside: from inside it is drawn only while a window is in the picture, and never with the roof off', async () => {
    const at = (e, t) =>
      p.evaluate(([e, t]) => {
        const f = office;
        f.look(e, t);
        Object.assign(f.cam, { az: f.goal.az, po: f.goal.po, d: f.goal.d, sd: undefined });
        f.cam.t.copy(f.goal.t);
        f.frame(16);
        return [f.room.country.group, f.room.view, f.room.out.yard, f.room.out.group].map((o) => o.visible);
      }, [e, t]);
    assert.deepEqual(await at([9, 1.65, 4], [9, 1.3, 0]), [true, true, true, false], 'at a window');
    assert.deepEqual(await at([9, 1.65, 4], [9, 1.3, 9]), [false, false, false, false], 'back to the windows');
    assert.deepEqual(await at([13, 1.7, 2.5], [8.5, 1.4, 10]), [false, false, false, false], 'towards the kitchen');
    assert.deepEqual(await at([9, 2.5, 20], [9, 1, 6]), [false, false, true, true], 'low, behind the kitchen wall');
    assert.deepEqual(await at([10.9, 17.6, -11], [10.9, 0, 5.1]), [false, false, true, true], 'from above');
  });
  await check('outside: however you drag and zoom, the camera stays above the office floor, and shows no city through walls', async () => {
    const bad = await p.evaluate(() => {
      const f = office,
        L = [];
      for (const d of [3, 7, 9, 14, 22])
        for (const po of [0.3, 1.2, 1.55, 1.72])
          for (let az = 0; az < 6.2; az += 0.6) {
            f.goal.t.set(11, 0.2, -4);
            Object.assign(f.goal, { d, po, az });
            Object.assign(f.cam, { d, po, az, sd: undefined });
            f.cam.t.copy(f.goal.t);
            f.frame(16, true);
            const c = f.camera.position,
              inside = c.x > 0 && c.x < 22.9 && c.z < 0 && c.z > -11 && c.y < 3.4;
            if (c.y < 0.15 || (f.room.country.group.visible && !inside)) L.push([d, po, az, ...c.toArray()]);
          }
      return L;
    });
    assert.deepEqual(bad, []);
  });
  await check('outside: from inside, nothing beside or behind the office is drawn', async () => {
    const r = await p.evaluate(() => {
      const f = office;
      f.look([9, 1.65, 4], [9, 1.3, 0]);
      Object.assign(f.cam, { az: f.goal.az, po: f.goal.po, d: f.goal.d, sd: undefined });
      f.cam.t.copy(f.goal.t);
      f.frame(16);
      const L = f.room.country.group.children.filter((o) => o.userData.box),
        seen = L.filter((o) => o.visible);
      return { some: seen.length > 5, less: seen.length < L.length * 0.7, behind: seen.filter((o) => o.userData.box.max.z < 0).length };
    });
    assert.deepEqual(r, { some: true, less: true, behind: 0 });
  });
  await check('outside: somebody goes down, out, and comes back; robots and everybody else stay on their floor', async () => {
    const r = await p.evaluate(() => {
      const S = office.sim,
        eye = office.camera.position,
        a = S.fun.off().find((x) => !x.trip && !x.seat) || S.fun.off().find((x) => !x.trip),
        out = { down: false, terrace: false, back: false, floating: 0, robot: 0 };
      S.fun.send(a, 'outside');
      for (let i = 0; i < 9000 && !out.back; i++) {
        S.update(1 / 20, eye);
        const q = a.p.pos;
        if (q.y < -1) out.down = true;
        if (q.y < -1 && q.z > 0.6) out.terrace = true;
        if (out.terrace && q.y > -0.1) out.back = true;
        if (S.agents.some((x) => x.p.pos.y > -1 && x.p.pos.z > 0.05)) out.floating++;
        if (S.tray.p.z > -0.05 || (S.coffee && S.coffee.g.pos.z > -0.05)) out.robot++;
      }
      return out;
    });
    assert.deepEqual(r, { down: true, terrace: true, back: true, floating: 0, robot: 0 });
  });
  await check('outside: Surroundings can be switched off and on, and off takes it out of memory', async () => {
    const count = () => p.evaluate(() => (office.frame(16, true), { full: office.room.country.full, tri: office.room.country.group.children.reduce((n, o) => n + ((o.geometry.index?.count || 0) / 3) * (o.geometry.instanceCount === Infinity ? 1 : o.geometry.instanceCount || 1), 0), staff: office.staff.people.length })),
      set = (on) =>
        p.evaluate((v) => {
          const b = document.querySelector('#pico [name=outside]');
          if (b.checked !== v) b.click();
        }, on);
    const was = await count();
    // somebody is outside at that moment
    await p.evaluate(() => {
      const S = office.sim;
      S.fun.send(S.fun.off().find((x) => !x.trip), 'outside');
      for (let i = 0; i < 3000 && !S.agents.some((x) => S.below(x)); i++) S.update(1 / 20, office.camera.position);
    });
    await set(false);
    const off = await count();
    assert.deepEqual(await p.evaluate(() => [!!office.room.out.yard, office.sim.agents.some((x) => x.trip || office.sim.below(x))]), [false, false], 'nothing and nobody is left outside');
    assert.ok(!(await shown(p, '[data-v="outside"]')));
    assert.equal(off.full, false);
    assert.equal(off.staff, was.staff);
    assert.ok(was.tri > 0);
    assert.equal(off.tri, 0);
    assert.ok(await shown(p, '[data-v="ground"]'), 'the building keeps its ground floor');
    assert.equal(await p.evaluate(() => office.room.out.yard), null);
    assert.equal(JSON.parse(await p.evaluate(() => localStorage.getItem('agent-office.picture'))).outside, false);
    await set(true);
    assert.equal((await count()).full, true);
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
const spent = { cost: 2.5, n: 9, tokens: 4000, models: { 'sample/large': { cost: 2.5, n: 9 } }, keys: { k1: { name: 'acme key', cost: 2.5 } } },
  key = (t) => {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },
  office = {
    log: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'office-ui-')), 'events.jsonl'),
    github: {
      repos: () => ['me/secret-client'],
      run: async (a) => JSON.stringify(a.includes('open') ? [{ number: 3, title: 'Fix the secret thing', url: 'https://github.com/me/secret-client/pull/3', headRefOid: 'a', statusCheckRollup: [{ conclusion: 'FAILURE' }] }] : []),
    },
    litellm: { url: 'http://localhost:4000', key: 'sk-KEY', read: async ({ now }) => ({ state: 'ok', days: { [key(now)]: structuredClone(spent) } }) },
  };
await part('yours', { test, live: true, server: office }, async (p, office) => {
  p.setDefaultTimeout(10000);
  const t0 = Date.now() - 3 * 3600e3;
  office.take([
    { type: 'turn.start', agent: 'old', project: 'secret-client', ts: t0 },
    { type: 'tool.start', agent: 'old', call: '1', kind: 'edit', text: 'Editing plan.ts', ts: t0 + 60e3 },
    { type: 'turn.end', agent: 'old', ts: t0 + 120e3 },
    { type: 'agent.leave', agent: 'old', ts: t0 + 180e3 },
    { type: 'turn.start', agent: 's9', project: 'secret-client', name: 'secret-client' },
    { type: 'tool.start', agent: 's9', call: '2', kind: 'edit', text: 'Editing plan.ts' },
  ]);
  await p.waitForTimeout(500);
  await step(p, 12);
  await check('yours: costs from LiteLLM, a budget, and the key stays away', async () => {
    await p.waitForFunction(() => !document.getElementById('costv').hidden, null, { timeout: 8000 });
    assert.match(await text(p, '#costv'), /\$2\.50 today/);
    await p.click('#costv');
    assert.match(await text(p, '#costb'), /takes two checks/);
    await p.fill('#cday', '3');
    await p.selectOption('#cevery', '2');
    await p.click('#costsave');
    await p.waitForFunction(() => /\$2\.50 of \$3\.00/.test(document.getElementById('costb').textContent));
    assert.deepEqual([office.costs.set.day, office.costs.set.every], [3, 2]);
    await p.fill('.ckeys input', 'secret-client');
    await p.press('.ckeys input', 'Tab');
    await p.waitForFunction(() => /By project/.test(document.getElementById('costb').textContent));
    assert.deepEqual(office.costs.set.projects, { k1: 'secret-client' });
    office.costs.tried = 0;
    office.costs.at -= 1800e3;
    spent.cost = 2.9;
    await p.click('#costgo');
    await p.waitForSelector('.cbar');
    assert.match(await p.getAttribute('.cbar', 'aria-label'), /\$0\.40/);
    await shot(p, 'costs');
    assert.ok(!(await p.content()).includes('sk-KEY'));
    await p.click('#costx');
  });
  await check('yours: a budget is told once', async () => {
    await p.evaluate(() => {
      office.yours.set.rules.checks = false; // one at a time, and this is about the budget
      return office.told();
    });
    assert.match(await text(p, '#toast'), /passed 80% of today's budget/);
    await p.evaluate(() => ((document.getElementById('toast').textContent = ''), office.told()));
    assert.equal(await text(p, '#toast'), '');
  });
  await check('yours: the brief is there at once, and whoever brings it is no agent', async () => {
    const n = await p.evaluate(() => office.sim.real.length);
    await p.click('#briefb');
    await p.waitForFunction(() => !document.getElementById('brief').hidden);
    assert.match(await text(p, '#briefl'), /1 request finished/);
    assert.match(await text(p, '#briefl'), /today has cost about \$2\.90/);
    assert.match(await text(p, '#briefs'), /not a session/);
    await step(p, 10);
    assert.deepEqual(await p.evaluate(() => [office.fun.reporter?.off, office.fun.reporter?.kind, office.sim.real.length]), [true, 'report', n]);
    await shot(p, 'brief');
    await p.click('#briefx');
    await step(p, 2);
    assert.equal(await p.evaluate(() => office.agents.filter((a) => a.kind === 'report').length), 0, 'they go back to what they like');
  });
  await check('yours: a session takes whoever brings the brief', async () => {
    await p.click('#briefb');
    await p.waitForFunction(() => office.fun.reporter);
    await p.evaluate(() => {
      const a = office.fun.reporter;
      for (const o of office.sim.agents) if (o.off && o !== a) o.going = true; // nobody else is free
      window.was = a;
    });
    office.take([{ type: 'turn.start', agent: 's10', project: 'next' }]);
    await p.waitForFunction(() => office.sim.ids.has('s10'));
    assert.equal(await p.evaluate(() => office.sim.ids.get('s10') === was && !was.off), true);
    await p.click('#briefx');
    await p.evaluate(() => office.agents.forEach((o) => (o.going = false)));
    office.take([{ type: 'agent.leave', agent: 's10' }]);
    await p.waitForTimeout(300);
  });
  await check('yours: a replay says so, and a new session ends it', async () => {
    await p.click('#replayb');
    await p.waitForFunction(() => office.replay.on);
    await step(p, 0.3);
    assert.match(await text(p, '#mode'), /not live/);
    assert.match(await text(p, '#replayt'), /^Replay, /);
    office.take([{ type: 'turn.start', agent: 's11', project: 'urgent' }]);
    await p.waitForFunction(() => !office.replay.on);
    assert.match(await text(p, '#toast'), /urgent has started/);
    await step(p, 0.3);
    assert.match(await text(p, '#mode'), /^Live/);
    assert.deepEqual(await p.evaluate(() => office.sim.stats.agents.map((a) => a.name).sort()), ['secret-client', 'urgent']);
  });
  await check('yours: a thing on the desk belongs to the project', async () => {
    await p.evaluate(() => office.select(office.sim.ids.get('s9')));
    await step(p, 0.5);
    await p.selectOption('#pitem', 'duck');
    await step(p, 1);
    assert.deepEqual(await p.evaluate(() => [...office.gear.items.values()].map((x) => x.what)), ['duck']);
  });
  await check('yours: presenting takes every name and file off the page', async () => {
    const look = await p.evaluate(() => office.sim.ids.get('s9').av);
    await p.click('#gear');
    await p.click('#yoursb');
    await p.click('#ypresent');
    await p.click('#yoursx');
    await step(p, 1.5);
    await p.evaluate(() => office.select(office.sim.ids.get('s9'))); // the panel too
    await step(p, 0.5);
    const seen = await p.evaluate(() => {
      const c = [];
      for (const e of document.querySelectorAll('#side,#tags,#panel,#toast,title')) c.push(e.innerText || e.textContent);
      return c.join(' ') + JSON.stringify(office.sim.stats.agents.map((a) => ({ ...a, key: '' }))) + JSON.stringify(office.gear.plates.map((x) => x.key));
    });
    assert.deepEqual(seen.match(/.{0,60}(secret-client|urgent|plan\.ts).{0,40}/gs), null);
    assert.match(seen, /Project 1/);
    assert.equal(await p.evaluate(() => office.sim.ids.get('s9').av), look, 'the same person');
    assert.deepEqual(await p.evaluate(() => [...office.gear.items.values()].map((x) => x.what)), ['duck'], 'the same desk');
    for (const s of ['#workv', '#costv', '#pullv', '#briefb', '#use']) assert.ok(!(await shown(p, s)), s);
    await shot(p, 'presenting');
    await p.evaluate(() => office.select(null));
    await p.click('#gear');
    await p.click('#yoursb');
    await p.click('#ypresent');
    await p.click('#yoursx');
    await step(p, 0.5);
    assert.match(await text(p, '#list'), /secret-client/);
  });
  await check('yours: a session that keeps failing is said to be stuck', async () => {
    for (let i = 0; i < 4; i++)
      office.take([
        { type: 'tool.start', agent: 's9', call: `f${i}`, kind: 'run', text: 'Running npm' },
        { type: 'tool.error', agent: 's9', call: `f${i}` },
      ]);
    await p.waitForFunction(() => /secret-client may be stuck/.test(document.getElementById('toast').textContent));
    await p.evaluate(() => office.select(office.sim.ids.get('s9')));
    await step(p, 0.3);
    assert.match(await text(p, '#facts'), /keeps failing/);
    await p.evaluate(() => office.select(null));
  });
  await check('yours: pull requests on the wall, without names while presenting', async () => {
    await p.click('#pullv');
    await p.waitForFunction(() => /Fix the secret thing/.test(document.getElementById('pullb').textContent));
    assert.equal(await p.getAttribute('#pullb a', 'href'), 'https://github.com/me/secret-client/pull/3');
    await p.click('#pullx');
    const drawn = (on) =>
      p.evaluate((on) => {
        const o = [],
          P = CanvasRenderingContext2D.prototype,
          f = P.fillText;
        P.fillText = function (t, ...x) {
          o.push(t);
          return f.call(this, t, ...x);
        };
        office.yours.set.board = 'pulls';
        office.yours.set.present = on;
        office.scr.drawBoard(office.sim);
        P.fillText = f;
        office.yours.set.present = false;
        office.yours.set.board = 'usual';
        return o.join('|');
      }, on);
    assert.match(await drawn(false), /secret/);
    const hid = await drawn(true);
    assert.match(hid, /Checks failed/);
    assert.doesNotMatch(hid, /secret/);
  });
  await check('yours: a mood changes light and people, the walls show costs, a picture hangs', async () => {
    await p.click('#gear');
    await p.click('#yoursb');
    await p.click('#moods [data-m=night]');
    await p.selectOption('#yboard', 'costs');
    const png = await p.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = c.height = 40;
      const x = c.getContext('2d');
      x.fillStyle = '#ff0000';
      x.fillRect(0, 0, 40, 40);
      return c.toDataURL('image/png').split(',')[1];
    });
    await p.setInputFiles('#yfile', []);
    await p.evaluate(() => (office.yours.slot = 1));
    await p.setInputFiles('#yfile', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await p.waitForFunction(() => office.yours.set.art[1]);
    await p.waitForTimeout(300);
    const r = await p.evaluate(() => {
      const x = document.createElement('canvas').getContext('2d');
      x.drawImage(office.scr.prints[1].c.canvas, 0, 0);
      const red = x.getImageData(250, 100, 1, 1).data[0] > 240;
      return [office.LOOK.theme, office.ui.set.mode, office.yours.set.board, red];
    });
    assert.deepEqual(r, ['noc', 'always', 'costs', true]);
    await shot(p, 'yours');
  });
  await check('yours: choices go into a file and come back, and another file is refused', async () => {
    const [f] = await Promise.all([p.waitForEvent('download'), p.click('#ysave')]),
      j = fs.readFileSync(await f.path(), 'utf8');
    assert.equal(JSON.parse(j).choices['agent-office.yours'].items['project:secret-client'], 'duck');
    await p.setInputFiles('#yjson', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
    await p.waitForFunction(() => /wasn't made/.test(document.getElementById('ysaid').textContent));
  });
});
const locking = {
  /** Sets a password in Settings, Lock. */
  async on(p) {
    await p.evaluate(() => document.getElementById('gear').click());
    await p.waitForSelector('dialog[open]');
    await p.click('#locksetb');
    await p.waitForSelector('#lsfirst', { state: 'visible' });
    await p.fill('#lsp1', 'blue door');
    await p.fill('#lsp2', 'blue dor');
    await p.click('#lsnew button');
    assert.match(await text(p, '#lssaid'), /aren’t the same/);
    await p.fill('#lsp2', 'blue door');
    await p.fill('#lshint0', 'the one at home');
    await p.click('#lsnew button');
    await p.waitForSelector('#lsset', { state: 'visible' });
  },
  async open(p, word = 'blue door') {
    await p.fill('#lockp', word);
    await p.keyboard.press('Enter');
  },
  shut: (p, timeout = 20000) => p.waitForFunction(() => document.getElementById('lockd').open && document.activeElement.id === 'lockp', null, { timeout }),
  free: (p) => p.waitForFunction(() => !document.getElementById('lockd').open, null, { timeout: 20000 }),
};
await part('evidence-demo', { test }, async (p) => {
  await check('shared evidence is absent in the demo', async () => {
    await p.click('#list li:nth-child(2) button');
    await step(p, 0.5);
    assert.equal(await shown(p, '#evidence'), false);
    assert.equal(await p.evaluate(() => office.scr.evidenceLayer.children.length), 0);
  });
});
await part('evidence', { test, live: true }, async (p, office) => {
  const secret = 'synthetic-evidence-label-only',
    add = (id, project) => office.take([{ type: 'turn.start', agent: id, project, source: 'codex' }]),
    count = () => p.evaluate(() => office.scr.evidenceLayer.children.length),
    select = async (project) => {
      await p.locator('#list li button').filter({ hasText: project }).first().click();
      await step(p, 0.5);
    },
    makeImage = (w,h) => p.evaluate(([w,h]) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d');
      x.fillStyle = '#ef12ac';
      x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = '#ffe900';
      x.fillRect(0, 0, 20, 20);
      return c.toDataURL('image/png').split(',')[1];
    }, [w,h]),
    image = await makeImage(120,80),
    share = async (label = secret, data = image) => {
      await p.click('#evattach');
      await p.fill('#evlabel', label);
      await p.setInputFiles('#evfile', { name: 'synthetic-evidence-filename.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
      await p.click('#evsubmit');
      await p.waitForSelector('#evdialog', { state: 'hidden', timeout: 10000 });
      await step(p, 0.5);
    },
    noPicture = async () => {
      assert.equal(await count(), 0);
      assert.equal(await p.locator('#evcanvas').evaluate((c) => c.width * c.height), 0);
    },
    sent = [];
  p.on('request', (q) => sent.push([q.method(), q.url(), q.postData()]));
  add('one-evidence', 'evidence-one'); add('two-evidence', 'evidence-two');
  await p.waitForFunction(() => office.sim.ids.get('one-evidence') && office.sim.ids.get('two-evidence'));
  await step(p, 25);
  await select('evidence-one');
  await check('shared evidence requires an authorized live local session', async () => {
    assert.equal(await shown(p, '#evidence'), false);
    await p.evaluate((key) => (sessionStorage.setItem('agent-office.key', key), (office.control.key = key)), office.control.key);
    await step(p, 0.5);
    assert.ok(await shown(p, '#evattach'));
    assert.equal(await shown(p, '#evview'), false);
  });
  await check('share a chosen picture only on the selected secondary monitor and view it at full resolution', async () => {
    await share();
    assert.equal(await count(), 1);
    const result = await p.evaluate(() => {
      const a = office.sim.ids.get('one-evidence'), other = office.sim.ids.get('two-evidence');
      const only = office.scr.evidenceLayer.children[0], c = only.material.map.image.getContext('2d');
      const rgba = [...c.getImageData(256, 140, 1, 1).data];
      return [office.scr.evidenceSurfaces.get(a.home.id).mesh === only, !office.scr.evidenceSurfaces.get(other.home.id)?.mesh, rgba];
    });
    assert.deepEqual(result, [true, true, [239, 18, 172, 255]]);
    await shot(p, 'evidence-desk');
    await p.click('#evview');
    assert.deepEqual(await p.locator('#evcanvas').evaluate((c) => [c.width, c.height, ...c.getContext('2d').getImageData(60, 40, 1, 1).data]), [120, 80, 239, 18, 172, 255]);
    assert.match(await text(p, '#evcaption'), /synthetic-evidence-label-only/);
    await shot(p, 'evidence-view');
    await p.click('#evclose');
    assert.equal(await p.locator('#evcanvas').evaluate((c) => c.width * c.height), 0);
    await select('evidence-two');
    assert.equal(await shown(p, '#evview'), false);
    await select('evidence-one');
  });
  await check('4K and tall shared pictures use bounded monitor textures and tiled views', async () => {
    await share('4K screenshot', await makeImage(3840,2160));
    await p.click('#evview');
    assert.equal(await text(p,'#evtitle'),'Shared image');
    assert.deepEqual(await p.locator('#evcanvas').evaluate(c=>[c.width,c.height]),[3840,2160]);
    await p.click('#evclose');
    await share('long screenshot', await makeImage(1080,6000));
    await p.click('#evview');
    const parts=await p.locator('#evpicture canvas').evaluateAll(list=>list.map(c=>[c.width,c.height,...c.getContext('2d').getImageData(c.width-1,c.height-1,1,1).data]));
    assert.deepEqual(parts,[[1080,4096,239,18,172,255],[1080,1904,239,18,172,255]]);
    await p.click('#evclose');
    assert.equal(await p.locator('#evpicture .evtile').count(),0);
    assert.ok(await p.locator('#evidence').evaluate(el=>parseFloat(getComputedStyle(el).marginTop)>=8));
    await share();
  });
  await check('same live session retains its shared image during an idle break', async () => {
    office.take([{type:'turn.end',agent:'one-evidence',source:'codex'}]);
    await p.waitForFunction(()=>office.sim.ids.get('one-evidence')?.state==='rest');
    const moved=await p.evaluate(()=>{
      const a=office.sim.ids.get('one-evidence'); a.breakAt=0;
      for(let i=0;i<600 && a.seat===a.home;i++) office.sim.update(.05,office.camera.position);
      return a.seat!==a.home;
    });
    assert.ok(moved,'idle agent leaves desk');
    await step(p,.5);
    assert.equal(await count(),1);
    office.take([{type:'turn.start',agent:'one-evidence',source:'codex',project:'evidence-one'}]);
    await p.waitForFunction(()=>office.sim.ids.get('one-evidence')?.state==='think');
    await step(p,1);
  });
  await check('actual connection loss hides shared images and short same-session reconnect restores them', async () => {
    await p.click('#evview');
    // Drop existing SSE sockets at the real HTTP server; browser offline mode does not
    // reliably close an already-established EventSource connection.
    office.server.closeAllConnections();
    await p.waitForFunction(()=>office.scr.evidenceLayer.children.length===0 && !document.getElementById('evdialog').open,null,{timeout:5000});
    await noPicture();
    await p.waitForFunction(()=>office.scr.evidenceLayer.children.length===1,null,{timeout:9000});
    await step(p,.5);
    assert.ok(await shown(p,'#evview'));
  });
  await check('shared image bytes, label and filename stay out of requests, browser storage and the event feed', async () => {
    const keys = await p.evaluate(() => Object.entries(localStorage).concat(Object.entries(sessionStorage)));
    assert.doesNotMatch(JSON.stringify(keys), /synthetic-evidence|data:image\/png/);
    assert.doesNotMatch(JSON.stringify(sent), /synthetic-evidence|data:image\/png/);
    const response = await p.request.get(new URL('/api/state', p.url()).href);
    assert.ok(response.ok());
    assert.doesNotMatch(await response.text(), /synthetic-evidence|data:image\/png/);
    // the panel of a finished session asks for its last message, and says only which session
    const asked = sent.filter(([m, u]) => m === 'POST' && /api\/control\//.test(u));
    for (const [, u, body] of asked) assert.deepEqual([new URL(u).pathname, Object.keys(JSON.parse(body))], ['/api/control/last', ['session']]);
  });
  await check('single-monitor desks can show their own evidence without covering a request for input', async () => {
    await select('evidence-two');
    const single = await p.evaluate(() => !office.scr.evidenceSurfaces.get(office.sim.ids.get('two-evidence').home.id).secondary);
    assert.ok(single);
    await share('another synthetic image');
    assert.equal(await count(), 2);
    office.take([{ type: 'input.needed', agent: 'two-evidence', source: 'codex', text: 'Synthetic permission request' }]);
    await p.waitForFunction(() => office.scr.evidenceLayer.children.length === 1);
    await step(p, 0.5);
    assert.match(await text(p, '#panel'), /Synthetic permission request/);
    assert.equal(await shown(p, '#evclear'), true);
    await p.click('#evclear');
    assert.equal(await count(), 1);
    await select('evidence-one');
  });
  await check('presenting removes private images and the full-size dialogue; leaving presenting never restores them', async () => {
    await p.click('#evview');
    await p.evaluate(() => { const x = document.getElementById('ypresent'); x.checked = true; x.dispatchEvent(new Event('change')); });
    await noPicture();
    assert.equal(await shown(p, '#evdialog'), false);
    await p.evaluate(() => { const x = document.getElementById('ypresent'); x.checked = false; x.dispatchEvent(new Event('change')); });
    await select('evidence-one');
    assert.equal(await shown(p, '#evview'), false);
  });
  await check('locking removes shared images; unlock does not restore them', async () => {
    await share();
    assert.equal(await count(),1);
    await locking.on(p);
    await p.keyboard.press('Control+Shift+L');
    await locking.shut(p);
    await noPicture();
    await locking.open(p);
    await locking.free(p);
    await p.click('#locksetx');
    await select('evidence-one');
    assert.equal(await shown(p, '#evview'), false);
  });
  await check('remove or session departure clears the actual monitor; another session never inherits it', async () => {
    await share();
    await p.click('#evclear');
    assert.ok(await p.locator('#view').evaluate((c) => c.classList.contains('evidence-flush')));
    await step(p, 0.5);
    assert.ok(!(await p.locator('#view').evaluate((c) => c.classList.contains('evidence-flush'))));
    await noPicture();
    await share();
    office.take([{ type: 'agent.leave', agent: 'one-evidence', source: 'codex' }]);
    await p.waitForFunction(() => office.scr.evidenceLayer.children.length === 0);
    await step(p, 25);
    add('three-evidence', 'evidence-three');
    await p.waitForFunction(() => office.sim.ids.get('three-evidence'));
    await step(p, 25);
    await select('evidence-three');
    assert.equal(await shown(p, '#evview'), false);
    await noPicture();
  });
});
await part('lock', { test, live: true, server: { terminal: () => true, lock: {} } }, async (p, office) => {
  const top = () => p.evaluate(() => [[20, 20], [300, 200], [900, 300], [640, 700]].every(([x, y]) => document.elementFromPoint(x, y)?.closest('#lockd')));
  await check('lock: off until you set a password, in Settings', async () => {
    assert.ok(!(await shown(p, '#lockb')));
    await p.keyboard.press('Control+Shift+L');
    assert.ok(!(await shown(p, '#lockd')));
    await p.evaluate((k) => (sessionStorage.setItem('agent-office.key', k), (office.control.key = k)), office.control.key);
    office.take([{ type: 'turn.start', agent: 'one', project: 'shop-api', source: 'codex' }]);
    await p.waitForFunction(() => office.sim.ids.get('one'));
    await locking.on(p);
    assert.equal(await p.inputValue('#lsmin'), '10');
    await p.selectOption('#lsmin', '5');
    await p.waitForFunction(() => document.getElementById('lssaid').textContent === 'Saved.');
    assert.equal(office.lock.set.minutes, 5);
    await shot(p, 'lock-settings');
  });
  await check('lock: it covers everything, also open windows, and Esc doesn’t close it', async () => {
    assert.ok(await shown(p, '#lockset'));
    await p.keyboard.press('Control+Shift+L');
    await locking.shut(p);
    assert.ok(office.lock.locked && (await top()));
    for (let i = 0; i < 4; i++) await p.keyboard.press('Escape');
    await p.waitForTimeout(100);
    assert.ok(await top());
    // a window that opens later doesn't come before it
    await p.evaluate(() => document.getElementById('alertd').showModal());
    await p.waitForTimeout(100);
    assert.ok(await top());
    await p.evaluate(() => document.getElementById('alertd').close());
    office.take([{ type: 'input.needed', agent: 'one', project: 'shop-api', source: 'codex', text: 'May I?' }]);
    await p.waitForFunction(() => document.getElementById('lockn').textContent === '1 session needs you', null, { timeout: 8000 });
    assert.equal(await p.title(), '(1) Agent office, locked');
    await shot(p, 'lock');
    await locking.open(p, 'wrong');
    await p.waitForFunction(() => /isn’t the password/.test(document.getElementById('locksaid').textContent));
    await locking.open(p);
    await locking.free(p);
    await p.evaluate(() => document.getElementById('lockset').close());
    await p.waitForFunction(() => office.sim.ids.get('one')?.state === 'need');
    await step(p, 1);
    assert.equal(await text(p, '#need'), '1 agent needs you');
  });
  await check('lock: a terminal is back as you left it', async () => {
    await p.click('#termb');
    await p.waitForSelector('#termgo', { state: 'visible' });
    await p.click('#termt >> text=Just a terminal');
    await p.waitForFunction(() => office.terminal.at && document.querySelector('#termv .xterm'), null, { timeout: 20000 });
    const at = await p.evaluate(() => office.terminal.at);
    await p.evaluate(() => office.terminal.views.get(office.terminal.at).term.focus());
    await p.keyboard.press('Control+Shift+L');
    await locking.shut(p);
    await p.waitForTimeout(2200); // long enough for the page to notice that the terminals are gone
    assert.equal(office.terminals.running, 1, 'what runs goes on');
    await locking.open(p);
    await locking.free(p);
    await p.waitForFunction((at) => office.terminal.at === at && document.querySelector('#termv').offsetParent, at, { timeout: 8000 });
    await p.click('#termb');
  });
  await check('lock: what a session said isn’t left behind the lock, and comes back after it', async () => {
    office.take([{ type: 'input.cleared', agent: 'one', project: 'shop-api', source: 'codex' }, { type: 'turn.end', agent: 'one', project: 'shop-api', source: 'codex' }]);
    await p.waitForFunction(() => office.sim.ids.get('one')?.d.state === 'idle');
    await p.evaluate(() => office.select(office.sim.ids.get('one')));
    await step(p, 1);
    await p.waitForFunction(() => /nothing to read/.test(document.getElementById('pdid').textContent));
    await p.keyboard.press('Control+Shift+L');
    await locking.shut(p);
    await p.waitForTimeout(1200); // the list goes on behind the lock
    assert.equal(await text(p, '#pdid'), '');
    await locking.open(p);
    await locking.free(p);
    await step(p, 1);
    await p.waitForFunction(() => /nothing to read/.test(document.getElementById('pdid').textContent));
    await p.evaluate(() => office.select(null));
  });
  await check('lock: by itself after a while, and a page that is loaded again shows nothing before the password', async () => {
    office.lock.seen -= 6 * 60e3;
    await locking.shut(p);
    await p.reload();
    await locking.shut(p, 60000);
    assert.ok(!/shop-api/.test(await p.content()));
    await locking.open(p);
    await locking.free(p);
    await p.waitForFunction(() => document.body.classList.contains('ready') && office.sim.ids.get('one'), null, { timeout: 100000 });
  });
  await check('lock: it says when it’s about to lock, and any movement starts the time again at once', async () => {
    const near = async (s) => {
      await p.waitForTimeout(5200); // the page tells the office at most every 5 seconds
      office.lock.seen = Date.now() - (office.lock.set.minutes * 60 - s) * 1000;
      await p.evaluate((ms) => (office.lock.last = Date.now() - ms), (office.lock.set.minutes * 60 - s) * 1000);
      await p.waitForSelector('#lockwarn:not([hidden])', { timeout: 5000 });
    };
    await near(20);
    assert.match(await text(p, '#lockwarn'), /locks in 1\d s|locks in 20 s/);
    await shot(p, 'lock-soon');
    await p.mouse.move(500, 300);
    await p.waitForSelector('#lockwarn', { state: 'hidden', timeout: 500 });
    await p.waitForTimeout(300);
    assert.ok(Date.now() - office.lock.seen < 1000, 'the office knows at once');
    // three seconds before the end is early enough, and a mouse that lies still isn't somebody
    await near(3);
    await p.mouse.move(520, 310);
    await p.waitForTimeout(3500);
    assert.ok(!office.lock.locked);
  });
  await check('lock: the reset opens it, and it can be switched off', async () => {
    await p.click('#lockb');
    await locking.shut(p);
    office.lock.reset();
    await locking.free(p);
    assert.ok(!(await shown(p, '#lockb')));
    await locking.on(p);
    await p.fill('#lsoffp', 'nope');
    await p.click('#lsoff button');
    await p.waitForFunction(() => /isn’t the password/.test(document.getElementById('lssaid').textContent));
    await p.fill('#lsoffp', 'blue door');
    await p.click('#lsoff button');
    await p.waitForSelector('#lsfirst', { state: 'visible' });
    assert.equal(office.lock.on, false);
  });
});
await part('lockdemo', { test, width: 390, height: 780, dark: true }, async (p) => {
  await check('lock: works the same in the demo, and on a small screen', async () => {
    await locking.on(p);
    await shot(p, 'lock-settings-small');
    await p.click('#lsnow');
    await locking.shut(p);
    await p.click('#lockforgot summary');
    assert.match(await text(p, '#lockhint'), /the one at home/);
    await shot(p, 'lock-small');
    await locking.open(p);
    await locking.free(p);
  });
});
// here the page draws by itself, as it does for you
await part('saver', { test: { q: 1, dpr: 0.5, samples: 0, cube: 64 }, live: true, server: { terminal: () => true } }, async (p, office) => {
  const drawn = () => p.evaluate(() => office.renderer.info.render.frame),
    during = async (ms) => {
      const n = await drawn();
      await p.waitForTimeout(ms);
      return (await drawn()) - n;
    },
    draws = (n) => p.waitForFunction((n) => office.renderer.info.render.frame > n, n, { timeout: 20000 }),
    pressed = () => p.getAttribute('#termsave', 'aria-pressed');
  await check('saver: a large terminal stops the room, and the list at the left goes on', async () => {
    await p.goto(`${new URL(p.url()).origin}/#key=${office.control.key}`);
    await p.reload();
    await p.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 240000 });
    office.take([{ type: 'turn.start', agent: 'one', project: 'shop-api', source: 'codex' }]);
    await p.waitForFunction(() => /shop-api/.test(document.getElementById('list').textContent), null, { timeout: 20000 });
    await draws(await drawn());
    await p.evaluate(() => document.getElementById('termb').click());
    await p.waitForSelector('#termgo', { state: 'visible' });
    assert.ok(!(await shown(p, '#termsave')), 'only a large terminal covers the room');
    await draws(await drawn());
    await p.evaluate(() => document.getElementById('termbig').click());
    assert.ok(await shown(p, '#termsave'));
    assert.equal(await pressed(), 'true', 'on unless you switch it off');
    assert.equal(await during(1500), 0);
    assert.ok(!(await shown(p, '#view')));
    // a session that comes, asks and goes
    office.take([{ type: 'turn.start', agent: 'two', project: 'website', source: 'codex' }]);
    await p.waitForFunction(() => /website/.test(document.getElementById('list').textContent));
    office.take([{ type: 'input.needed', agent: 'two', project: 'website', source: 'codex', text: 'May I?' }]);
    await p.waitForFunction(() => /1 agent needs you/.test(document.getElementById('need').textContent));
    await shot(p, 'saver');
    office.take([{ type: 'agent.leave', agent: 'two' }]);
    await p.waitForFunction(() => !/website/.test(document.getElementById('list').textContent), null, { timeout: 20000 });
    assert.equal(await during(800), 0);
  });
  await check('saver: off draws the room again, is remembered, and a smaller terminal always shows it', async () => {
    const click = (id) => p.evaluate((id) => document.getElementById(id).click(), id);
    await click('termsave');
    assert.deepEqual([await pressed(), await shown(p, '#view')], ['false', true]);
    await draws((await drawn()) + 2);
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('agent-office.term')).saver), false);
    await click('termsave');
    assert.equal(await during(800), 0);
    await click('termbig');
    assert.ok(!(await shown(p, '#termsave')));
    await draws((await drawn()) + 2);
    await click('termbig');
    assert.equal(await during(800), 0);
    await click('termx');
    await draws((await drawn()) + 2);
    // hidden and shown again it is still large, and on and off in a hurry never leaves two clocks running
    await click('termb');
    assert.equal(await during(800), 0);
    const calls = await p.evaluate(async () => {
      for (let i = 0; i < 6; i++) document.getElementById('termsave').click();
      document.getElementById('termsave').click();
      const real = window.requestAnimationFrame;
      let n = 0, frames = 0;
      window.requestAnimationFrame = (f) => (/resting/.test(String(f)) && n++, real(f));
      const count = () => (frames++, real(count));
      real(count);
      await new Promise((ok) => setTimeout(ok, 1500));
      window.requestAnimationFrame = real;
      return n / frames;
    });
    assert.ok(calls < 1.3, `${calls} loops at once`);
  });
});
const conf = fs.mkdtempSync(path.join(os.tmpdir(), 'office-conf-')),
  places = ghosttyPlaces({}, conf, 'linux');
fs.mkdirSync(path.dirname(places.files[0]), { recursive: true });
fs.writeFileSync(places.files[0], 'font-size = 12\ncursor-style = underline\nbackground = #101820\nbackground-opacity = 0.9\n');
await part('team', { test, live: true }, async (p, office) => {
  const e = (x) => ({ source: 'claude-code', account: 'default', project: 'shop-api', ts: Date.now(), ...x }),
    k = (i, x) => e({ agent: `s1/h${i}`, parent: 's1', name: ['Explore', 'test-runner', 'reviewer'][i % 3], ...x }),
    rowsNow = () => p.evaluate(() => [...document.querySelectorAll('#list>li')].filter((x) => !x.hidden).length);
  office.take([e({ type: 'agent.arrive', agent: 's1' }), e({ type: 'turn.start', agent: 's1' })]);
  office.take(Array.from({ length: 22 }, (_, i) => [k(i, { type: 'agent.arrive' }), k(i, { type: 'tool.start', kind: 'read', text: `Reading file${i}.ts`, call: `c${i}` })]).flat());
  office.take([20, 21].map((i) => k(i, { type: 'agent.leave' })));
  await p.waitForFunction(() => office.sim.stats.agents.length === 21);
  await step(p, 1);
  await check('team: twenty helpers are one row, and leave seats for others', async () => {
    assert.equal(await rowsNow(), 2);
    assert.match(await text(p, '#list .team'), /20 helpers\s*20 working, 2 done/);
    assert.equal(await p.evaluate(() => office.sim.real.length), 7);
    assert.match(await text(p, '#more'), /14 work without a seat/);
  });
  await check('team: it unfolds to all of them, and folds again', async () => {
    await p.click('#list .team');
    assert.equal(await rowsNow(), 22);
    assert.equal(await p.getAttribute('#list .team', 'aria-expanded'), 'true');
    await shot(p, 'team');
    await p.click('#list .team');
    assert.equal(await rowsNow(), 2);
  });
  await check('team: one without a seat that needs you shows, and its question is at its session', async () => {
    const id = await p.evaluate(() => office.sim.waiting[0].id);
    office.take([k(Number(id.split('h')[1]), { agent: id, type: 'input.needed', text: 'Needs permission: running git', tool: 'Bash' })]);
    await p.waitForFunction(() => office.sim.waiting.some((d) => d.state === 'need'));
    await step(p, 1);
    assert.equal(await rowsNow(), 3);
    await p.click('#need');
    await step(p, 1);
    assert.equal(await text(p, '#pname'), 'shop-api');
    assert.match(await text(p, '#ptask'), /: Needs permission: running git/);
    assert.ok(await shown(p, '#ask'));
  });
  await check('team: when the session goes, nothing of it stays', async () => {
    office.take([e({ type: 'agent.leave', agent: 's1' })]);
    await p.waitForFunction(() => !office.sim.stats.agents.length);
    await step(p, 1);
    assert.equal(await p.locator('#list .team, #list .away').count(), 0);
  });
});
{
  // what stopped with the office: tabs that are still there, and nothing that starts by itself
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'office-stopped-')),
    file = path.join(d, 'terminals.json'),
    one = (c, x) => ({ id: c.repeat(12), tool: '', account: '', cwd: d, at: 1, by: '', session: '', busy: false, ...x });
  fs.writeFileSync(file, JSON.stringify([one('a', { tool: 'claude' }), one('b')]));
  await part('stopped', { test, live: true, server: { terminal: () => true, openFile: file } }, async (p, office) => {
    await p.goto(`${new URL(p.url()).origin}/#open=${office.control.once()}`);
    await p.reload();
    await p.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 240000 });
    await check('stopped: the button says how many, before you open anything', async () => {
      await p.waitForSelector('#termold:not([hidden])');
      assert.equal(await text(p, '#termold'), '2 stopped');
      assert.equal(office.terminals.running, 0);
    });
    await check('stopped: the tab says what happened, and one click opens it', async () => {
      await p.click('#termb');
      await p.waitForSelector('#termwas:not([hidden])');
      assert.match(await text(p, '#wast'), /^Terminal in office-stopped-.* stopped when the office closed$/);
      assert.ok(!(await shown(p, '#termend')) && !(await shown(p, '#termv')) && !(await shown(p, '#wasall')));
      await shot(p, 'stopped');
      await p.click('#wasgo');
      await p.waitForSelector('.tscreen:not([hidden]) .xterm-rows');
      assert.equal(office.terminals.running, 1);
      assert.ok(!(await shown(p, '#termwas')));
      assert.equal(await text(p, '#termold'), '1 stopped');
    });
    await check('stopped: two quick clicks on the two halves open one shell, and presenting never stops the room', async () => {
      await p.evaluate(() => (document.getElementById('termsplit').click(), document.getElementById('termsplit').click()));
      await p.waitForFunction(() => document.querySelectorAll('.tscreen:not([hidden])').length === 2);
      await p.waitForTimeout(400);
      assert.equal(office.terminals.running, 2);
      await p.click('#termbig');
      assert.ok(await p.evaluate(() => document.body.classList.contains('saving')));
      const present = (on) => p.evaluate((x) => ((document.getElementById('ypresent').checked = x), document.getElementById('ypresent').onchange({ target: { checked: x } })), on);
      await present(true);
      await p.waitForFunction(() => !document.body.classList.contains('saving'));
      await present(false);
      await p.waitForFunction(() => document.body.classList.contains('saving'));
      await p.click('#termbig');
    });
    await check('stopped: Ctrl+Enter starts the same one as last time', async () => {
      await p.click('#termnew');
      await p.click('#termt button:last-child');
      await p.waitForFunction(() => document.querySelectorAll('#termtabs .ttab').length === 4);
      await p.click('#termnew');
      await p.waitForSelector('#termt .last');
      await p.press('#termask', 'Control+Enter');
      await p.waitForFunction(() => document.querySelectorAll('#termtabs .ttab').length === 5);
    });
    await check('stopped: Remove takes it away for good', async () => {
      await p.click('.ttab.was button');
      await p.waitForSelector('#termwas:not([hidden])');
      await p.click('#wasoff');
      await p.waitForFunction(() => !document.querySelector('.ttab.was') && document.getElementById('termold').hidden);
      assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).length, 4);
    });
  });
  fs.rmSync(d, { recursive: true, force: true });
}
{
  // files: dropped on a terminal, links to them, and lines further apart than usual, as many people have them in Ghostty
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'office-files-')),
    seen = [];
  await part('files', { test, live: true, server: { terminal: () => true, dropDir: path.join(d, 'dropped'), show: (u) => (seen.push(u), { folder: false }) } }, async (p, office) => {
    await p.goto(`${new URL(p.url()).origin}/#open=${office.control.once()}`);
    await p.reload();
    await p.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 240000 });
    const { id } = office.terminals.open({ cwd: d }),
      lines = () => p.evaluate(() => { const b = office.terminal.views.get(office.terminal.at).term.buffer.active; return Array.from({ length: b.length }, (_, i) => b.getLine(i).translateToString(true)).join('\n'); }),
      sees = async (re) => {
        for (let i = 0; i < 60; i++) {
          if (re.test(await lines())) return;
          await p.waitForTimeout(100);
        }
        assert.fail(`${re} in ${(await lines()).trim()}`);
      },
      gl = () => p.evaluate((id) => !!office.terminal.views.get(id).gl, id),
      print = (s) => (fs.writeFileSync(path.join(d, 'out'), s), p.keyboard.type('clear; cat out\n'));
    await p.click('#termb');
    await p.waitForSelector('.tscreen:not([hidden]) .xterm-screen');
    await p.evaluate(() => office.terminal.term?.focus());
    await p.click('.tscreen .xterm-screen');
    await check('files: with taller lines, tables and labels have no gaps', async () => {
      assert.equal(await gl(), false, 'only when it is needed');
      await p.evaluate(() => office.terminal.choose({ line: 1.15, size: 15 }));
      await p.waitForFunction((id) => office.terminal.views.get(id).gl, id);
      await print('\x1b[97m│ one\n│ two\n│ three\n│ four\x1b[0m\n\x1b[38;5;183m\ue0b6\x1b[48;5;183;30m main \x1b[0;38;5;183m\ue0b4\x1b[0m\n');
      await sees(/│ four/);
      await p.waitForTimeout(400);
      await shot(p, 'terminal-lines');
      const r = await p.evaluate(() => { const s = document.querySelector('.tscreen:not([hidden]) .xterm-screen').getBoundingClientRect(), t = office.terminal.views.get(office.terminal.at).term; return { x: s.x, y: s.y + 1, width: Math.floor(s.width / t.cols), height: Math.floor((s.height / t.rows) * 4) - 2 }; }),
        png = (await p.screenshot({ clip: r })).toString('base64');
      const dark = await p.evaluate(async (png) => {
        const i = new Image();
        i.src = `data:image/png;base64,${png}`;
        await i.decode();
        const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d');
        c.drawImage(i, 0, 0);
        const px = c.getImageData(0, 0, i.width, i.height).data;
        return Math.min(...Array.from({ length: i.height }, (_, y) => Math.max(...Array.from({ length: i.width }, (_, x) => px[(y * i.width + x) * 4]))));
      }, png);
      assert.ok(dark > 120, `a gap in the line: ${dark}`);
    });
    await check('files: Ctrl+click opens the file behind a name, a click asks first', async () => {
      await print('\x1b]8;;file:///tmp/my%20folder\x1b\\my-folder\x1b]8;;\x1b\\\n');
      await sees(/^my-folder/m);
      const at = await p.evaluate(() => { const s = document.querySelector('.tscreen:not([hidden]) .xterm-screen').getBoundingClientRect(); return [s.x + 25, s.y + 10]; });
      await p.mouse.move(at[0] + 90, at[1] + 90);
      await p.mouse.move(...at, { steps: 4 });
      await p.waitForFunction(() => document.getElementById('termdir').textContent === 'Leads to /tmp/my folder');
      await p.keyboard.down('Control');
      await p.mouse.click(...at);
      await p.keyboard.up('Control');
      await p.waitForTimeout(300);
      assert.deepEqual(seen.splice(0), ['file:///tmp/my%20folder']);
      await p.mouse.click(...at);
      await p.waitForSelector('#termlink:not([hidden])');
      assert.deepEqual(seen, []);
      await p.click('#termlinko');
      await p.waitForTimeout(300);
      assert.deepEqual(seen.splice(0), ['file:///tmp/my%20folder']);
    });
    await check('files: a name in the text opens with Ctrl+click, when that file is there', async () => {
      const at = await p.evaluate(() => { const s = document.querySelector('.tscreen:not([hidden]) .xterm-screen').getBoundingClientRect(), t = office.terminal.views.get(office.terminal.at).term; return [s.x + (s.width / t.cols) * 1.5, s.y + 10, s.width / t.cols]; });
      fs.writeFileSync(path.join(d, 'a.txt'), '');
      await print('see a.txt:12 and b.txt\n');
      await sees(/^see a\.txt/m);
      await p.mouse.move(at[0] + 200, at[1] + 90);
      await p.mouse.move(at[0] + at[2] * 5, at[1], { steps: 4 });
      await p.waitForFunction(() => /^Ctrl\+click opens .*a\.txt$/.test(document.getElementById('termdir').textContent));
      await p.mouse.click(at[0] + at[2] * 5, at[1]);
      await p.waitForTimeout(200);
      assert.deepEqual(seen, [], 'a plain click only goes into the terminal');
      await p.keyboard.down('Control');
      await p.mouse.click(at[0] + at[2] * 5, at[1]);
      await p.keyboard.up('Control');
      await p.waitForTimeout(300);
      assert.match(seen.splice(0).join(), /^file:.*\/a\.txt$/);
    });
    await check('files: emoji are two wide, a program gets Shift+Enter when it asks, and may copy but not read', async () => {
      await print('猫|\n😀|\n👩‍💻|\n❤️|\n🇲🇾|\né|\n');
      await sees(/^é\|/m);
      assert.deepEqual(await p.evaluate(() => { const b = office.terminal.views.get(office.terminal.at).term.buffer.active; return Array.from({ length: 6 }, (_, y) => Array.from({ length: 5 }, (_, x) => b.getLine(y).getCell(x).getChars()).indexOf('|')); }), [2, 2, 2, 2, 2, 1]);
      const keys = path.join(d, 'keys');
      await p.keyboard.type(`clear; stty raw -echo; printf '\\033[>5u\\033[?u\\033]52;c;?\\007\\033]52;c;aGkgdGhlcmU=\\007'; head -c 13 > keys; printf '\\033[<u'; stty sane\n`);
      await p.waitForTimeout(500);
      await p.keyboard.press('Shift+Enter');
      await p.keyboard.press('Enter');
      for (let i = 0; i < 40 && fs.statSync(keys).size < 13; i++) await p.waitForTimeout(50);
      assert.equal(JSON.stringify(fs.readFileSync(keys, 'latin1')), JSON.stringify('\x1b[?1u\x1b[13;2u\r'));
    });
    await check('files: the right mouse button, and the shortcuts of Ghostty', async () => {
      const tabs = () => p.locator('#termtabs .ttab').count(),
        at = () => p.evaluate(() => office.terminal.at);
      await p.click('.tscreen .xterm-screen', { button: 'right' });
      assert.match(await text(p, '#termmenu'), /^Paste[^]*Select all[^]*Two next to each other/);
      await shot(p, 'terminal-menu');
      await p.keyboard.press('Escape');
      assert.ok(!(await shown(p, '#termmenu')));
      await p.keyboard.press('Control+Shift+KeyO');
      await p.waitForFunction(() => document.querySelectorAll('.tscreen:not([hidden])').length === 2);
      assert.equal(await tabs(), 2);
      const second = await at();
      await p.keyboard.press('Control+Alt+ArrowLeft');
      await p.waitForFunction((x) => office.terminal.at !== x, second);
      await p.keyboard.press('Control+Tab');
      await p.waitForFunction((x) => office.terminal.at === x, second);
      await p.keyboard.press('Alt+1');
      await p.waitForFunction((x) => office.terminal.at === x, id);
      await p.keyboard.press('Alt+2');
      await p.waitForFunction((x) => office.terminal.at === x, second);
      await p.waitForTimeout(700);
      await p.keyboard.type('exit\n');
      await p.waitForFunction(() => document.querySelectorAll('#termtabs .ttab').length === 1);
      await p.waitForFunction((x) => office.terminal.at === x, id);
      await p.keyboard.press('Control+Shift+KeyT');
      await p.waitForSelector('#termask');
      await p.click('#termtabs .ttab button');
      await p.waitForFunction((x) => office.terminal.at === x, id);
    });
    await check('files: a dropped picture is copied, and its place is typed but not sent', async () => {
      const drag = (type) => p.evaluate((type) => {
        const t = new DataTransfer();
        t.items.add(new File([new Uint8Array([1, 2, 3])], 'My photo.png', { type: 'image/png' }));
        const e = new DragEvent(type, { dataTransfer: t, bubbles: true, cancelable: true });
        document.querySelector('.tscreen:not([hidden]) .xterm-screen').dispatchEvent(e);
        return e.defaultPrevented;
      }, type);
      await p.click('.tscreen .xterm-screen');
      await p.keyboard.type('clear\n');
      assert.ok(await drag('dragover'));
      await p.waitForSelector('.tscreen.drop');
      await shot(p, 'terminal-drop');
      assert.ok(await drag('drop'));
      await sees(/My-photo\.png $|My-photo\.png/);
      const f = path.join(d, 'dropped', id, 'My-photo.png');
      assert.deepEqual([...fs.readFileSync(f)], [1, 2, 3]);
      assert.equal(await p.locator('.tscreen.drop').count(), 0);
      await p.keyboard.press('Control+C');
      await p.evaluate(() => office.terminal.choose({ line: 1 }));
      await p.waitForFunction((id) => !office.terminal.views.get(id).gl && document.querySelector('.tscreen:not([hidden]) .xterm-rows'), id);
      office.terminals.do('close', { id });
      assert.ok(!fs.existsSync(f));
    });
  });
  fs.rmSync(d, { recursive: true, force: true });
}
await part('terminal', { test, live: true, server: { terminal: () => true, termconf: { file: path.join(conf, 'terminal.conf'), places } } }, async (p, office) => {
  const rows = () => p.evaluate(() => [...office.terminal.views.values()].filter((v) => !v.box.hidden).flatMap(({ term }) => Array.from({ length: term.rows }, (_, i) => term.buffer.active.getLine(term.buffer.active.viewportY + i)?.translateToString(true) || '')).join('\n')), // with taller lines there are no letters in the page
    sees = async (re) => {
      for (let i = 0; i < 80; i++) {
        if (re.test(await rows())) return;
        await p.waitForTimeout(100);
      }
      assert.fail(`${re} isn't in:\n${await rows()}`);
    };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'office-term-'));
  fs.mkdirSync(path.join(dir, 'shop-api'));
  const ready = () => p.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 240000 });
  await check('terminal: a window without the key gets none', async () => {
    await p.click('#termb');
    await p.waitForSelector('#termno:not([hidden])');
    assert.match(await text(p, '#termno'), /can only watch/);
    assert.ok(!(await shown(p, '#termgo')));
  });
  await check('terminal: the start screen offers tools, a shell and folders', async () => {
    await p.goto(`${new URL(p.url()).origin}/#open=${office.control.once()}`);
    await p.reload();
    await ready();
    await p.waitForTimeout(1900);
    await p.click('#termb');
    await p.waitForSelector('#termt button');
    assert.match(await text(p, '#termt'), /Just a terminal/);
    // type half a path, click a folder, and go back up
    await p.fill('#termf', path.join(dir, 'sho'));
    await p.waitForFunction(() => /shop-api/.test(document.getElementById('termd').textContent));
    await p.click('#termd button:has-text("shop-api")');
    await p.waitForFunction(() => document.getElementById('termin').textContent === 'shop-api' && !document.getElementById('termf').value);
    assert.match(await text(p, '#termd'), /No folders in here/);
    await p.click('#termc button:nth-last-of-type(2)');
    await p.waitForFunction(() => /^office-term-/.test(document.getElementById('termin').textContent));
    assert.match(await text(p, '#termd'), /shop-api/);
    // your own folders, and a search that finds nothing
    await p.fill('#termf', '~');
    await p.press('#termf', 'Enter');
    await p.waitForFunction(() => document.getElementById('termin').textContent === 'your home folder');
    await p.fill('#termf', 'no folder has this name');
    await p.waitForFunction(() => /No folder with that name/.test(document.getElementById('termd').textContent), null, { timeout: 9000 });
  });
  await check('terminal: a shell answers, and its keys do nothing in the room', async () => {
    await p.fill('#termf', path.join(dir, 'shop-api'));
    await p.press('#termf', 'Enter');
    await p.waitForFunction(() => document.getElementById('termin').textContent === 'shop-api');
    await p.click('#termt button:last-child');
    await p.waitForSelector('.tscreen .xterm-rows');
    const tags = await p.evaluate(() => office.LOOK.tags);
    await p.keyboard.type('echo hello-$((40+2)); basename "$PWD"; echo "t=$AGENT_OFFICE_TERMINAL"\n');
    await sees(/hello-42/);
    await sees(/\nshop-api/);
    assert.equal(await p.evaluate(() => office.LOOK.tags), tags);
    await shot(p, 'terminal');
    assert.ok(await p.evaluate(() => document.getElementById('term').getBoundingClientRect().bottom < document.getElementById('dock').getBoundingClientRect().top));
  });
  await check('terminal: the person who works in it leads to it, and waves on its tab', async () => {
    const id = office.terminals.list()[0].id;
    office.take([{ type: 'turn.start', agent: 'a', project: 'shop-api', source: 'opencode', term: id }, { type: 'input.needed', agent: 'a', project: 'shop-api', source: 'opencode', term: id, text: 'Needs permission: running git' }]);
    await p.waitForSelector('#termtabs .need');
    await p.click('#termx');
    assert.ok(!(await shown(p, '#term')));
    await step(p, 1);
    await p.evaluate(() => office.select(office.sim.ids.get('a')));
    await step(p, 1);
    assert.match(await text(p, '#askq'), /in its terminal/);
    assert.match(await text(p, '#prole'), /OpenCode/);
    await p.click('#pterm');
    await sees(/hello-42/);
    const apart = await p.evaluate(() => document.getElementById('panel').getBoundingClientRect().bottom <= document.getElementById('term').getBoundingClientRect().top);
    await shot(p, 'terminal-person');
    assert.ok(apart, 'the panel lies over the terminal');
  });
  await check('terminal: the conversation and the changes of that session, undone and brought back', async () => {
    const id = office.terminals.list()[0].id,
      cwd = path.join(dir, 'shop-api'),
      git = (...a) => execFileSync('git', a, { cwd });
    // a session as Claude Code saves it, in a settings folder of its own
    const home = path.join(dir, 'claude', 'projects', 'p');
    fs.mkdirSync(home, { recursive: true });
    process.env.CLAUDE_CONFIG_DIR = path.join(dir, 'claude');
    const say = (type, content) => JSON.stringify({ type, cwd, message: { content } }) + '\n',
      f = path.join(home, 'session-1.jsonl');
    fs.writeFileSync(f, say('user', 'Make the <b>button</b> blue') + say('assistant', [{ type: 'tool_use', name: 'Edit', input: { file_path: 'button.css' } }, { type: 'text', text: 'It is blue now:\n```css\n.button { color: blue }\n```\nAnything else?' }]));
    git('init', '-q', '-b', 'main');
    for (const [k, v] of [['user.name', 't'], ['user.email', 't@t'], ['commit.gpgsign', 'false']]) git('config', k, v);
    fs.writeFileSync(path.join(cwd, 'button.css'), '.button {\n  color: red;\n}\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'first');
    fs.writeFileSync(path.join(cwd, 'button.css'), '.button {\n  color: blue;\n}\n');
    fs.writeFileSync(path.join(cwd, 'notes.md'), 'new\n');
    office.take([{ type: 'turn.start', agent: 'session-1', project: 'shop-api', source: 'claude-code', term: id }, { type: 'turn.end', agent: 'session-1', project: 'shop-api', source: 'claude-code', term: id }]);
    await p.click('#termx');
    await step(p, 1);
    await p.evaluate(() => office.select(office.sim.ids.get('session-1')));
    await step(p, 1);
    assert.ok(!(await shown(p, '#pstop')), 'nothing to stop');
    await p.waitForSelector('#pdid .said');
    assert.match(await text(p, '#pdid'), /What happened[^]*You askedMake the <b>button<\/b> blue[^]*It saidIt is blue now/);
    assert.equal(await text(p, '#pdid pre'), '.button { color: blue }');
    await shot(p, 'session');
    const state = await p.evaluate(async () => JSON.stringify([await (await fetch('api/state')).json(), { ...localStorage }]));
    assert.doesNotMatch(state, /It is blue now|<b>button/, 'its words are only on the page');
    await p.keyboard.press('Escape');
    assert.equal(await text(p, '#pdid'), '', 'and gone with the panel');
    await p.evaluate(() => office.select(office.sim.ids.get('session-1')));
    await step(p, 1);
    await p.click('#ptalk');
    await p.waitForSelector('#talkl article.agent');
    assert.match(await text(p, '#talkl'), /Make the <b>button<\/b> blue[^]*1 step[^]*It is blue now/);
    assert.equal(await text(p, '#talkl pre'), '.button { color: blue }');
    fs.appendFileSync(f, say('user', 'Thanks'));
    await p.waitForFunction(() => /Thanks/.test(document.getElementById('talkl').textContent), null, { timeout: 15000 });
    await p.waitForTimeout(300);
    await shot(p, 'conversation');
    await p.fill('#talkt', 'Now green');
    await p.click('#talkgo'); // it runs in a plain shell, where words could become commands
    await p.waitForFunction(() => /can’t take a message/.test(document.getElementById('toast').textContent));
    assert.equal(await p.inputValue('#talkt'), 'Now green');
    await p.click('#talkx');
    await p.waitForFunction(() => !document.getElementById('talkl').textContent); // nothing of it stays on the page
    await p.click('#pchg');
    await p.waitForSelector('#chgl li');
    assert.match(await text(p, '#chgp'), /branch main/);
    assert.equal(await p.locator('#chgl li').count(), 2);
    await p.click('#chgl li:first-child > button');
    await p.waitForSelector('.diff .plus');
    assert.match(await text(p, '.diff .minus'), /color: red/);
    await p.click('.diff .plus');
    await p.keyboard.type('Use the <b>variable</b>');
    await p.keyboard.press('Enter');
    assert.match(await text(p, '#notel'), /button\.css, line 2[^]*Use the <b>variable<\/b>/);
    await p.click('#notego'); // a plain shell: refused, and the note stays
    await p.waitForFunction(() => /can’t take a message/.test(document.getElementById('notesaid').textContent));
    assert.equal(await p.locator('#notel li').count(), 1);
    await p.click('#notel button');
    assert.ok(!(await shown(p, '#notes')));
    await shot(p, 'changes');
    await p.uncheck('#chgl li:nth-child(2) input');
    await p.click('#chgu');
    assert.match(await text(p, '#chgu'), /Really/);
    assert.match(fs.readFileSync(path.join(cwd, 'button.css'), 'utf8'), /blue/);
    await p.click('#chgu');
    await p.waitForSelector('#chgb:not([hidden])');
    assert.match(fs.readFileSync(path.join(cwd, 'button.css'), 'utf8'), /red/);
    assert.ok(fs.existsSync(path.join(cwd, 'notes.md')));
    await p.click('#chgb');
    await p.waitForFunction(() => document.querySelectorAll('#chgl li').length === 2);
    assert.match(fs.readFileSync(path.join(cwd, 'button.css'), 'utf8'), /blue/);
    await p.check('#chgl li:first-child input');
    await p.fill('#chgm', 'Blue button');
    await p.click('#chgc');
    await p.waitForFunction(() => /Committed as/.test(document.getElementById('chgsaid').textContent));
    assert.match(String(git('log', '-1', '--format=%s')), /Blue button/);
    await p.click('#chgx');
    office.take([{ type: 'agent.leave', agent: 'session-1' }]);
    delete process.env.CLAUDE_CONFIG_DIR;
    await p.click('#termb');
    await sees(/hello-42/);
  });
  await check('terminal: a new task starts a tool, and the person who walks in is chosen', async () => {
    const was = office.terminals.tools,
      bin = TOOLS.qwen.bin;
    fs.writeFileSync(path.join(dir, 'tool'), `#!${process.execPath}\nconsole.log('GOT ' + process.argv[2]); process.stdin.resume();`, { mode: 0o755 });
    TOOLS.qwen.bin = path.join(dir, 'tool');
    office.terminals.tools = () => [{ id: 'qwen', name: 'Qwen Code', connected: true }];
    try {
      await p.click('#termx');
      await p.click('#close').catch(() => {});
      await p.click('#taskb');
      await p.waitForSelector('#termt button');
      await p.fill('#termask', 'Write the "readme"');
      await shot(p, 'task');
      await p.click('#termt button:first-child');
      await sees(/GOT --prompt-interactive=Write the "readme"/);
      const t = office.terminals.list().at(-1);
      office.take([{ type: 'turn.start', agent: 'session-2', project: 'shop-api', source: 'qwen', term: t.id }]);
      await p.waitForSelector('#term', { state: 'hidden' });
      await step(p, 1);
      await p.waitForSelector('#pstop:not([hidden])');
      assert.equal(await p.inputValue('#termask'), '');
      office.terminals.do('close', { id: t.id });
      await p.click('#termb');
      await sees(/hello-42/);
    } finally {
      TOOLS.qwen.bin = bin;
      office.terminals.tools = was;
    }
  });
  await check('terminal: the board: put there, started in a copy, handed over, brought in and removed', async () => {
    const was = office.terminals.tools,
      bins = [TOOLS.qwen.bin, TOOLS.codex.bin],
      cwd = path.join(dir, 'shop-api'),
      git = (...a) => String(execFileSync('git', a, { cwd }));
    TOOLS.qwen.bin = TOOLS.codex.bin = path.join(dir, 'tool');
    office.terminals.tools = () => ['qwen', 'codex'].map((id) => ({ id, name: TOOLS[id].name, connected: true }));
    const turn = (id, source, term, end) => office.take([{ type: end ? 'turn.end' : 'turn.start', agent: id, project: 'shop-api', source, term }]),
      card = () => text(p, '#boardl');
    try {
      git('stash', '-q', '-u');
      office.tasks.all.clear(); // the one from before
      await p.click('#termx');
      await p.click('#taskb');
      await p.waitForFunction(() => document.querySelectorAll('#termt button').length === 3);
      await p.fill('#termask', 'Write a <i>readme</i>\nand keep it short');
      await p.check('#termlater');
      await p.check('#termcopy');
      await p.selectOption('#termthen', 'codex');
      await p.waitForSelector('#termthent:not([hidden])');
      assert.match(await text(p, '#termway'), /board.*copy.*Then Codex does/);
      await p.check('#termag'); // that doesn't go with the others, so they go off, and back
      assert.ok(!(await p.isChecked('#termlater')) && !(await p.isVisible('#termthent')));
      await p.check('#termlater');
      assert.ok(!(await p.isChecked('#termag')));
      await p.check('#termcopy');
      await p.selectOption('#termthen', 'codex');
      await shot(p, 'task-more');
      await p.setViewportSize({ width: 390, height: 844 });
      await p.waitForTimeout(300);
      await shot(p, 'task-more-phone');
      await p.setViewportSize({ width: 1280, height: 720 });
      await p.click('#termt button:first-child');
      await p.waitForSelector('#boardl li');
      assert.match(await card(), /To do.*Write a <i>readme<\/i>/s);
      assert.match(await card(), /Qwen Code in shop-api · in a copy of its own · then Codex/);
      assert.equal(office.tasks.all.size, 1);
      const t = [...office.tasks.all.values()][0];
      assert.equal(t.state, 'todo');
      assert.match(await text(p, '#boardb'), /Tasks 1/);
      await p.waitForTimeout(350);
      await shot(p, 'board');
      await p.click('#boardl .tacts button:first-child');
      await p.waitForFunction(() => /Working/.test(document.getElementById('boardl').textContent));
      fs.writeFileSync(path.join(t.made.work, 'README.md'), 'short\n');
      turn('board-1', 'qwen', t.term);
      turn('board-1', 'qwen', t.term, true);
      await office.tasks.look(Date.now() + 9000);
      assert.equal(t.step, 1);
      turn('board-2', 'codex', t.term);
      turn('board-2', 'codex', t.term, true);
      await office.tasks.look(Date.now() + 9000);
      await p.waitForFunction(() => /Finished.*Done.*1 file not committed/s.test(document.getElementById('boardl').textContent));
      await shot(p, 'board-done');
      await p.click('#boardl button:has-text("Changes")');
      await p.waitForSelector('#chgl li');
      assert.match(await text(p, '#chgp'), /branch office\/write-a-i-readme/);
      await p.fill('#chgm', 'Readme');
      await p.click('#chgc');
      await p.waitForFunction(() => /Committed as/.test(document.getElementById('chgsaid').textContent));
      await p.click('#chgx');
      await p.click('#boardb');
      await p.click('#boardl button:has-text("Bring into main")');
      await p.waitForFunction(() => /1 commit brought into main/.test(document.getElementById('boards').textContent));
      assert.equal(fs.readFileSync(path.join(cwd, 'README.md'), 'utf8'), 'short\n');
      await p.click('#boardl button:has-text("Remove")');
      assert.equal(office.tasks.all.size, 1);
      await p.click('#boardl button:has-text("Remove with its copy")');
      await p.waitForFunction(() => /Nothing here yet/.test(document.getElementById('boardl').textContent));
      assert.ok(!fs.existsSync(t.made.work));
      await p.click('#boardx');
      for (const x of office.terminals.list().filter((y) => y.tool)) office.terminals.do('close', { id: x.id });
      await p.click('#termb');
      await sees(/hello-42/);
    } finally {
      [TOOLS.qwen.bin, TOOLS.codex.bin] = bins;
      office.terminals.tools = was;
    }
  });
  await check('terminal: it goes on while the page is away, and shows what was there', async () => {
    await p.waitForFunction(() => document.activeElement?.closest('.tscreen'));
    await p.keyboard.type('sleep 1; echo later-$((50+5))\n');
    await sees(/sleep 1; echo later-/); // the keys have gone out
    await p.reload();
    await ready();
    await p.waitForTimeout(1900);
    await p.click('#termb');
    await sees(/hello-42[^]*later-55/);
    const count = () => p.evaluate(() => document.querySelectorAll('.tscreen:not([hidden]) .xterm-rows > div').length),
      small = await count();
    await p.click('#termbig');
    await p.waitForTimeout(500);
    const big = await count();
    assert.ok(big > small + 5, `${small} rows, then ${big}`);
    await p.keyboard.type('stty size\n');
    await sees(new RegExp(`\\n${big} \\d+`));
    await p.click('#termbig');
  });
  await check('terminal: two next to each other, a search, colours, size and height', async () => {
    const cells = () => p.evaluate(() => [...document.querySelectorAll('.tscreen:not([hidden]) .xterm-rows')].map((x) => x.children.length)),
      one = office.terminals.list()[0].id;
    await p.keyboard.type("clear; for i in 1 2 3; do printf '\\033[3%dmneedle %d\\033[0m see https://example.com/docs\\n' $i $i; done; ls --color=always /\n");
    await sees(/needle 3/);
    await p.keyboard.press('Control+Shift+F');
    await p.waitForSelector('#termfb:not([hidden])');
    await p.keyboard.type('needle');
    await p.waitForFunction(() => / of \d/.test(document.getElementById('termfn').textContent));
    const n = await text(p, '#termfn');
    await p.keyboard.press('Shift+Enter');
    await p.waitForFunction((n) => document.getElementById('termfn').textContent !== n, n);
    await shot(p, 'terminal-find');
    await p.keyboard.press('Escape');
    assert.ok(!(await shown(p, '#termfb')));
    // a click opens an address, and the line below says so first
    await p.evaluate(() => (window.went = [], office.terminal.web = (u) => went.push(u)));
    const went = () => p.evaluate(() => went.splice(0)),
      at = await p.evaluate(() => {
        const r = [...document.querySelectorAll('.tscreen:not([hidden]) .xterm-rows > div')].find((x) => /needle 2/.test(x.textContent)).getBoundingClientRect(),
          w = document.querySelector('.tscreen:not([hidden]) .xterm-screen').getBoundingClientRect().width / office.terminal.views.get(office.terminal.at).term.cols;
        return [r.left + w * 20, r.top + r.height / 2];
      });
    await p.mouse.move(at[0] - 5, at[1]);
    await p.mouse.move(...at, { steps: 4 });
    await p.waitForFunction(() => /Click to open https:\/\/example\.com\/docs$/.test(document.getElementById('termdir').textContent));
    await p.mouse.click(...at);
    await p.waitForTimeout(200);
    assert.deepEqual(await went(), ['https://example.com/docs']);
    // words over an address: first you see where they lead
    await p.keyboard.type("clear; printf '\\033]8;;https://elsewhere.example/x\\033\\\\my-bank\\033]8;;\\033\\\\\\n'\n");
    await sees(/^my-bank/m);
    const w = await p.evaluate(() => {
      const r = [...document.querySelectorAll('.tscreen:not([hidden]) .xterm-rows > div')].find((x) => /^my-bank/.test(x.textContent)).getBoundingClientRect();
      return [r.left + 20, r.top + r.height / 2];
    });
    await p.mouse.move(w[0] + 60, w[1] + 60);
    await p.mouse.move(...w, { steps: 4 });
    await p.waitForFunction(() => /^Leads to https:\/\/elsewhere/.test(document.getElementById('termdir').textContent));
    await p.mouse.click(...w);
    await p.waitForSelector('#termlink:not([hidden])');
    assert.equal(await text(p, '#termlinkt'), 'https://elsewhere.example/x');
    assert.deepEqual(await went(), []);
    await shot(p, 'terminal-link');
    await p.click('#termlinko');
    assert.deepEqual(await went(), ['https://elsewhere.example/x']);
    assert.ok(!(await shown(p, '#termlink')));
    // Ctrl and the wheel change the letters, and the page stays as it is
    const letters = () => p.evaluate(() => [office.terminal.looks().size, devicePixelRatio, innerWidth]),
      as = await letters();
    await p.mouse.move(...at);
    await p.keyboard.down('Control');
    for (let i = 0; i < 3; i++) await p.mouse.wheel(0, -100);
    await p.waitForFunction((n) => office.terminal.looks().size === n + 3, as[0]);
    for (let i = 0; i < 3; i++) await p.mouse.wheel(0, 100);
    await p.waitForFunction((n) => office.terminal.looks().size === n, as[0]);
    await p.keyboard.up('Control');
    await p.mouse.wheel(0, -100); // without Ctrl it only scrolls
    await p.waitForTimeout(150);
    assert.deepEqual(await letters(), as);
    // side by side: a new shell in the same folder
    await p.click('#termsplit');
    await p.waitForFunction(() => document.querySelectorAll('.tscreen:not([hidden])').length === 2);
    await p.waitForTimeout(700);
    await p.keyboard.type('echo right-$((1+1)); basename "$PWD"\n');
    await sees(/right-2\nshop-api/);
    assert.equal(office.terminals.running, 2);
    await p.click('.tscreen:not(.at) .xterm-screen');
    await p.waitForFunction((id) => office.terminal.at === id, one);
    await p.keyboard.type('echo left-$((1+1))\n');
    await sees(/left-2/);
    office.take([{ type: 'agent.leave', agent: 'a' }, { type: 'tool.start', agent: 'busy', project: 'shop-api', source: 'codex', term: one, kind: 'run', text: 'Running npm test' }]);
    await p.waitForSelector('#termtabs .busy');
    assert.match(await text(p, '#termdoes'), /Running npm/);
    await shot(p, 'terminal-two');
    // pictures of block letters have no gaps between the lines, and the frame takes the colour that a shell chose
    const back = () => p.evaluate(() => getComputedStyle(document.getElementById('term')).backgroundColor),
      usual = await back();
    await p.keyboard.type(`clear; printf '\\033]11;#1c1e28\\007'; for i in 1 2 3 4 5; do printf '\\033[97m\\342\\226\\210\\342\\226\\210\\342\\226\\210\\033[0m\\n'; done\n`);
    await sees(/███\n███\n███\n███\n███/);
    await p.waitForTimeout(300);
    assert.equal(await back(), 'rgb(28, 30, 40)');
    await shot(p, 'terminal-blocks');
    const span = await p.evaluate(() => {
      const r = [...document.querySelectorAll('.tscreen.at .xterm-rows>div')].filter((x) => /^███/.test(x.textContent)).map((x) => x.getBoundingClientRect());
      return { x: r[0].x + 8, y: r[0].y + 3, width: 1, height: r.at(-1).bottom - r[0].y - 6 };
    });
    const png = (await p.screenshot({ clip: span })).toString('base64');
    const dark = await p.evaluate(async (png) => {
      const i = new Image();
      i.src = `data:image/png;base64,${png}`;
      await i.decode();
      const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d');
      c.drawImage(i, 0, 0);
      return Math.min(...c.getImageData(0, 0, 1, i.height).data.filter((_, k) => k % 4 === 0));
    }, png);
    assert.ok(dark > 170, `a gap between the lines: ${dark}`);
    await p.keyboard.type(`printf '\\033]111\\007'; echo left-$((1+1))\n`);
    await p.waitForFunction((u) => getComputedStyle(document.getElementById('term')).backgroundColor === u, usual);
    const [a] = await cells();
    await p.keyboard.press('Control+=');
    await p.waitForFunction((a) => document.querySelector('.tscreen:not([hidden]) .xterm-rows').children.length < a, a);
    await p.keyboard.press('Control+0');
    await p.waitForFunction((a) => document.querySelector('.tscreen:not([hidden]) .xterm-rows').children.length === a, a);
    // the edge
    const h = () => p.evaluate(() => document.getElementById('term').offsetHeight),
      was = await h(),
      g = await p.locator('#termgrip').boundingBox();
    await p.mouse.move(g.x + 100, g.y + 4);
    await p.mouse.down();
    await p.mouse.move(g.x + 100, g.y - 60, { steps: 4 });
    await p.mouse.up();
    assert.ok(Math.abs((await h()) - was - 64) < 3, `${was}, then ${await h()}`);
    await p.dblclick('#termgrip', { position: { x: 100, y: 4 } });
    assert.equal(await h(), was);
    // colours, from Settings
    await p.click('#gear');
    await p.click('#termsetb');
    await p.selectOption('#ytheme', 'paper');
    await shot(p, 'terminal-settings');
    await p.click('#termsetx');
    await p.waitForTimeout(300);
    await shot(p, 'terminal-paper');
    await p.evaluate(() => (document.getElementById('ytheme').value = 'office', document.getElementById('ytheme').onchange({ target: { value: 'office' } })));
    office.take([{ type: 'agent.leave', agent: 'busy' }]);
    // the cross on a tab asks first
    await p.click('#termtabs .ttab:nth-child(2) .tx');
    assert.match(await text(p, '#termend'), /End what runs here/);
    assert.equal(office.terminals.running, 2);
    await p.click('#termend');
    await p.waitForFunction(() => document.querySelectorAll('.ttab').length === 1 && document.querySelectorAll('.tscreen:not([hidden])').length === 1);
    await sees(/left-2/);
    // back to the newest line
    await p.keyboard.type('seq 200\n');
    await sees(/\n200\n/);
    await p.mouse.move(700, 480);
    await p.mouse.wheel(0, -900);
    await p.click('.tlow:not([hidden])');
    await sees(/\n200\n/);
  });
  await check('terminal: its settings show at once, come from Ghostty, and a file decides when there is one', async () => {
    const file = path.join(conf, 'terminal.conf'),
      set = () => p.evaluate(() => { const o = office.terminal.views.get(office.terminal.at).term.options; return { size: o.fontSize, cursor: o.cursorStyle, line: o.lineHeight, history: o.scrollback, back: o.theme.background, red: o.theme.red }; }),
      until = (k, v) => p.waitForFunction(([k, v]) => { const o = office.terminal.views.get(office.terminal.at).term.options; return (k === 'back' ? o.theme.background : o[k]) === v; }, [k, v], { timeout: 20000 }).catch(async () => assert.fail(`${k} isn't ${v}: ${JSON.stringify(await set())}, file there: ${fs.existsSync(file)}, the page knows ${JSON.stringify(await p.evaluate(() => [office.terminal.conf?.look, office.terminal.zoom, office.terminal.stream]))}`));
    await p.click('#gear');
    await p.click('#termsetb');
    await p.selectOption('#tscursor', 'block');
    await p.selectOption('#tsline', '1.2');
    await p.selectOption('#tshist', '20000');
    await p.fill('#tsfont', 'No Such Font');
    await p.press('#tsfont', 'Enter');
    await p.waitForFunction(() => /can’t find this font/.test(document.getElementById('tsfontn').textContent));
    await p.fill('#tsfont', '');
    await p.press('#tsfont', 'Enter');
    await p.evaluate(() => { const i = document.getElementById('tsc-red'); i.value = '#ff2244'; i.onchange(); });
    assert.deepEqual(await set(), { size: 13, cursor: 'block', line: 1.2, history: 20000, back: '#15191b', red: '#ff2244' });
    await shot(p, 'terminal-looks');
    await p.click('#tsghost');
    await p.waitForFunction(() => /Left out: background-opacity/.test(document.getElementById('tssaid').textContent));
    assert.deepEqual(await set(), { size: 16, cursor: 'underline', line: 1.2, history: 20000, back: '#101820', red: '#f2777a' });
    await p.check('#tscopy');
    await p.click('#tsmake');
    await p.waitForSelector('#tsfile:not([hidden])');
    assert.ok(await p.isDisabled('#ysize'));
    assert.ok(!(await shown(p, '#tsown')));
    // the file is changed while the page is open
    fs.writeFileSync(file, 'font-size = 18\nbackground = #203040\ncopy-on-select = true\ncommand = touch /tmp/no\n');
    await until('fontSize', 18);
    await until('back', '#203040');
    await p.waitForFunction(() => /can’t use these lines: command/.test(document.getElementById('tsfile').textContent));
    assert.deepEqual([await p.isDisabled('#ysize'), await p.isDisabled('#tscursor')], [true, false]);
    await p.locator('#termset .wb').evaluate((e) => (e.scrollTop = 0));
    await shot(p, 'terminal-file');
    await p.click('#termsetx');
    // the keys for the size still work, and go back to what the file says
    await p.click('.tscreen.at .xterm-screen');
    await p.keyboard.press('Control+=');
    await until('fontSize', 20);
    await p.keyboard.press('Control+0');
    await until('fontSize', 18);
    // copying by marking
    await p.keyboard.type('clear; echo copy-$((40+2))\n');
    await sees(/^copy-42/);
    await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => (window.got = t) } }));
    const r = await p.evaluate(() => { const b = document.querySelector('.tscreen.at .xterm-screen').getBoundingClientRect(), n = office.terminal.views.get(office.terminal.at).term.rows; return [b.left + 12, b.top + b.height / n / 2]; });
    await p.mouse.dblclick(...r);
    await p.waitForFunction(() => /copy/.test(window.got || ''));
    // without the file the page decides again, also while Settings is closed
    fs.rmSync(file);
    await until('fontSize', 16);
    assert.equal((await set()).cursor, 'underline');
  });
  await check('terminal: ending asks once, and then it is gone', async () => {
    await p.click('#termend');
    assert.match(await text(p, '#termend'), /End what runs here/);
    assert.equal(office.terminals.running, 1);
    await p.click('#termend');
    await p.waitForSelector('#termtabs button', { state: 'detached' });
    assert.equal(office.terminals.running, 0);
    assert.ok(await shown(p, '#termgo'));
    await p.click('#termx');
  });
  fs.rmSync(dir, { recursive: true, force: true });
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
await part('powerups', { test }, async (p) => {
  await check('powerups: search finds what you type, runs it, and leaves Ctrl+K to a terminal', async () => {
    await p.keyboard.press('Control+k');
    assert.match(await text(p, '#cmdl .cmditem'), /website/); // it needs you
    await p.keyboard.type('rain');
    assert.doesNotMatch(await text(p, '#cmdl'), /firmware|billing/);
    await p.fill('#cmdi', 'keyboard short');
    await p.keyboard.press('Enter');
    assert.deepEqual([await shown(p, '#cmdp'), await shown(p, '#keysd')], [false, true]);
    await p.keyboard.press('Escape');
    await p.evaluate(() => {
      const t = document.createElement('div');
      t.className = 'xterm';
      t.tabIndex = 0;
      t.id = 'faketerm';
      document.body.append(t);
      t.focus();
    });
    await p.keyboard.press('Control+k');
    assert.equal(await shown(p, '#cmdp'), false);
    await p.evaluate(() => document.getElementById('faketerm').remove());
  });
  await check('powerups: a quick reply never sends or loses what you were writing', async () => {
    const said = await p.evaluate(async () => {
      const c = office.control,
        t = document.getElementById('sayt'),
        go = document.getElementById('saygo'),
        sent = [],
        was = c.send;
      c.send = async (w, b) => (sent.push(b.text), true);
      c.who = 'x';
      const tap = async (v) => {
        go.disabled = false;
        t.value = v;
        document.querySelector('#saychips .sgo').click();
        await new Promise((ok) => setTimeout(ok, 20));
        return t.value;
      };
      const out = [await tap(''), await tap('Wait, first look at the log.')];
      c.send = was;
      t.value = '';
      c.who = null;
      return { out, sent };
    });
    assert.deepEqual(said, { out: ['', 'Wait, first look at the log. Continue'], sent: ['Continue'] });
  });
  await check('powerups: what you save in the demo stays in the demo', async () => {
    await p.click('#taskb');
    await p.waitForSelector('#termask', { state: 'visible' });
    await p.fill('#termask', 'Look over the docs');
    await p.click('#termrecs');
    assert.match(await text(p, '#termrec'), /Look over the/);
    assert.deepEqual(await p.evaluate(() => ['agent-office.recipes', 'agent-office.recipes.demo'].map((k) => !!localStorage.getItem(k))), [false, true]);
    await p.click('#termb');
  });
  await check('powerups: a tab dragged over a terminal is not text', async () => {
    const types = await p.evaluate(() => {
      const t = office.terminal,
        was = t.list;
      t.list = [1, 2].map((n) => ({ id: `t${n}`, name: 'Shell', folder: 'x', dir: '~/x' }));
      t.draw();
      const d = new DataTransfer();
      document.querySelector('#termtabs .ttab').dispatchEvent(new DragEvent('dragstart', { dataTransfer: d, bubbles: true }));
      const r = [...d.types];
      document.querySelector('#termtabs .ttab').dispatchEvent(new DragEvent('dragend', { bubbles: true }));
      t.moveTab('t1', 't2', true);
      const order = t.list.map((x) => x.id);
      t.list = was;
      t.draw();
      return { r, order };
    });
    assert.deepEqual(types, { r: ['application/x-office-tab'], order: ['t2', 't1'] });
  });
  await check('powerups: the feed and the timer', async () => {
    await p.click('#feedb');
    assert.match(await text(p, '#feeds'), /Waiting now/);
    await p.click('#feedx');
    await p.evaluate(() => office.focus.open());
    await p.click('#fgo');
    assert.equal(await text(p, '#fgo'), 'Pause');
    assert.ok(await shown(p, '#machf'));
    await p.click('#freset');
    await p.setViewportSize({ width: 390, height: 844 });
    assert.ok(await p.evaluate(() => [...document.querySelectorAll('#machd *')].every((e) => e.getBoundingClientRect().right <= innerWidth)), 'all of it fits on a phone');
    await shot(p, 'timer-phone');
    await p.setViewportSize({ width: 1280, height: 720 });
  });
});
await part('powerups', { day: 'off', test }, async (p) => {
  await check('powerups: a snack is taken by a hand that reaches the bowl, from a robot that is there', async () => {
    const l = await p.evaluate(async () => {
      const S = office.sim,
        T = S.tray,
        V = S.agents[0].p.pos.constructor,
        out = [],
        take = T.takeSnack.bind(T);
      let look = null;
      T.takeSnack = () => {
        const a = T.serving;
        look = () => {
          a.p.root.updateMatrixWorld(true);
          out.push({ who: a.name, sits: !!a.seat, off: !!a.off, hand: a.p.B.R_Hand.getWorldPosition(new V()).distanceTo(T.bowlPos(new V())) });
        };
        take();
      };
      const until = performance.now() + 40e3;
      for (let i = 0; i < 24000 && out.length < 6 && performance.now() < until; i++) {
        const f = look;
        look = null;
        S.update(1 / 30, office.camera.position);
        f?.();
        if (i % 200 === 0) await new Promise((ok) => setTimeout(ok));
      }
      T.restock();
      for (let i = 0; i < 6000 && T.snacks < 9; i++) S.update(1 / 30, office.camera.position);
      return { out, full: T.snacks };
    });
    assert.ok(l.out.length >= 3, `only ${l.out.length} snacks`);
    for (const x of l.out) assert.ok(x.off && x.hand < 0.36, `${x.who}: ${x.hand.toFixed(2)} m from the bowl`);
    assert.equal(l.full, 9);
  });
});
// the preview: only files, in a subfolder of a website, and nothing that answers
if (!only || only === 'preview') {
  const dir = path.join(OUT, 'preview'),
    asked = [];
  let bytes = 0;
  makePreview(dir);
  const web = await servePreview(dir, { under: '/agents_office/', seen: (what, size) => (asked.push(what), (bytes += size)) }),
    at = new URL(web.url).origin,
    b = await start(false),
    visit = async (o) => {
      const p = await (await b.newContext(o)).newPage(),
        wrong = [];
      p.on('pageerror', (e) => wrong.push(e.message));
      p.on('console', (m) => m.type() === 'error' && wrong.push(m.text()));
      p.on('request', (q) => /^https?:/.test(q.url()) && !q.url().startsWith(at) && wrong.push(`went to ${q.url()}`));
      await p.goto(web.url);
      return { p, wrong };
    },
    ready = (p) => p.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 60000 }),
    go = async (p) => (await p.click('#loadgo'), ready(p));
  try {
    const { p, wrong } = await visit({ viewport: { width: 1280, height: 720 } });
    await check('preview: opens the working day after a click, says so, and leads to the download', async () => {
      await p.waitForSelector('#loadgo', { state: 'visible' });
      await p.waitForTimeout(800);
      assert.ok(bytes < 2e6, `${bytes} before the click`);
      await go(p);
      await p.waitForSelector('#hello[open]');
      assert.match(await p.innerText('#hello'), /preview with invented people/);
      await shot(p, 'preview-hello');
      await p.click('#hellox');
      assert.match(await text(p, '#mode'), /^Demo, \d+ invented agents/);
      assert.match(await p.getAttribute('#getit', 'href'), /releases\/latest$/);
      assert.ok(await shown(p, '#getit'));
      await shot(p, 'preview');
    });
    await check('preview: what can’t work there isn’t shown, the rest does', async () => {
      await p.click('#funb');
      assert.deepEqual([await shown(p, '#tune'), await shown(p, '#radp')], [true, false]);
      await p.keyboard.press('Escape');
      await p.click('#taskb');
      await p.waitForSelector('#termask', { state: 'visible' });
      assert.equal(await p.locator('.mic:visible').count(), 0);
      await p.click('#termb');
    });
    await check('preview: the robot and the lively movements come once the office is open', async () => {
      await p.waitForFunction(() => office.sim.coffee, null, { timeout: 30000 });
      const at = (f) => asked.findIndex((x) => x.endsWith(f));
      assert.ok(at('/play.bin') > at('/room.bin') && at('/robot.bin') > at('/play.bin'));
      assert.equal(await p.evaluate(() => office.gear.cups.every((c) => c.g.visible)), true);
      const m = await p.evaluate(() => {
        const q = office.sim.agents[0].p,
          x = [q.C.dance.n !== q.C.idle2.n, q.C.sofaYawn.dur > 0];
        q.play('dance');
        return [...x, q.a('dance').getClip() === q.C.dance.clip];
      });
      assert.deepEqual(m, [true, true, true]);
    });
    await check('preview: needs no more than it says, asks for no office, and goes nowhere else', async () => {
      assert.ok(bytes < 20e6, `${Math.round(bytes / 1e6)} MB`);
      console.log(`  ${Math.round(bytes / 1e6)} MB for the first visit`);
      assert.deepEqual(asked.filter((x) => /\/api\/|^POST/.test(x)), []);
      assert.deepEqual(wrong, []);
    });
    await p.context().close();
    bytes = 0;
    const m = await visit({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await check('preview: a phone says how much there is, and waits', async () => {
      await m.p.waitForSelector('#loadgo', { state: 'visible' });
      assert.match(await text(m.p, '#loadsize'), /17 MB/);
      await m.p.waitForTimeout(1200);
      assert.ok(bytes < 2e6, `${bytes} before the click`);
      await shot(m.p, 'preview-phone-asks');
      await m.p.click('#loadgo');
      await ready(m.p);
      await m.p.click('#hellox');
      await m.p.waitForTimeout(1500);
      await shot(m.p, 'preview-phone');
      assert.deepEqual(m.wrong, []);
    });
    await check('preview: says so when a phone closed the page while it loaded, and not when you left', async () => {
      const says = async () => (await m.p.waitForSelector('#loadgo', { state: 'visible' }), text(m.p, '#loadsize'));
      await m.p.reload();
      assert.match(await says(), /17 MB/);
      await m.p.evaluate(() => sessionStorage.setItem('agent-office.loading', '1'));
      await m.p.evaluate(() => addEventListener('pagehide', () => sessionStorage.setItem('agent-office.loading', '1'))); // as if it never ran
      await m.p.reload();
      assert.match(await says(), /^Loading stopped last time/);
      await m.p.reload();
      assert.match(await says(), /17 MB/);
    });
    await m.p.context().close();
    makePreview(dir, '00000000-0000-4000-8000-000000000000');
    await check('preview: with a counter it says so, tells of the visit once, and goes on when that is blocked', async () => {
      // stands in for Umami: nothing of this check goes there
      for (const [how, no] of [['answers'], ['blocked'], ['answers', true]]) {
        const c = await b.newContext({ viewport: { width: 1280, height: 720 } }),
          sent = [],
          bad = [];
        if (no) await c.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { get: () => '1' }));
        await c.route(/umami/, (r) => {
          if (r.request().method() === 'POST') sent.push([r.request().url(), r.request().postDataJSON()]);
          return how === 'blocked' ? r.abort() : r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, json: {} });
        });
        const p = await c.newPage();
        p.on('pageerror', (e) => bad.push(e.message));
        p.on('console', (l) => l.type() === 'error' && !/ERR_FAILED/.test(l.text()) && bad.push(l.text()));
        await p.goto(`${web.url}?demo=work`, { referer: 'https://news.example/a/private/page?x=1' });
        await go(p);
        await p.waitForSelector('#hello[open]');
        assert.match(await p.innerText('#hello'), /Visits are counted with Umami/);
        assert.doesNotMatch(await p.innerText('#hello'), /Nothing leaves/);
        await shot(p, 'preview-counted');
        const visit = { website: '00000000-0000-4000-8000-000000000000', hostname: '127.0.0.1', url: '/agents_office/', referrer: 'https://news.example', title: 'Preview' };
        assert.deepEqual(sent, no ? [] : [['https://gateway.umami.is/api/send', { type: 'event', payload: visit }]]);
        assert.deepEqual(bad, []);
        await c.close();
      }
    });
  } finally {
    await b.close();
    web.close();
  }
}
console.log(`${ok.length} checks passed`);
process.exit();
