import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { PEOPLE, GROUPS, cast, keyOf } from '../site/js/cast.js';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { clean } from '../server/events.mjs';
import { State } from '../server/state.mjs';
import { createOffice } from '../server/server.mjs';
import { fromHook, program, service, maker } from '../server/sources/claude-code.mjs';
import { fromCodex, patched } from '../server/sources/codex.mjs';
import { fromGemini } from '../server/sources/gemini.mjs';
import { fromQwen } from '../server/sources/qwen.mjs';
import { fromCopilot } from '../server/sources/copilot.mjs';
import { OpenCode } from '../server/sources/opencode.mjs';
import { Updates, newer, fileFor } from '../server/update.mjs';
import { pace } from '../site/js/pace.js';
import { pack } from '../pipeline/pack.mjs';
import { merge, write as writeNames } from '../tools/contributors.mjs';
import { missing, find, surroundings, folders as subfolders, tidyName, typed, Switches, LIMIT as TERM } from '../server/terminal.mjs';
import { rows as teamRows, sum as teamSum } from '../site/js/team.js';
import { Kept } from '../server/kept.mjs';
import { recent, mood, beside, numbered } from '../site/js/terminal.js';
import { Keys, coded, shortcut, maybeFiles } from '../site/js/termkeys.js';
import { talk, last, lines, tidy } from '../server/talk.mjs';
import { finished, Looked } from '../site/js/turn.js';
import { numbered as lineNumbers, message, kind } from '../site/js/notes.js';
import * as changes from '../server/changes.mjs';
import { Tasks, slug } from '../server/tasks.mjs';
import { shape, answers } from '../hook/opencode-answer.mjs';
import { together as grouped, blocks } from '../site/js/session.js';
import * as C from '../server/connect.mjs';
import { Control } from '../server/control.mjs';
import { fromAgy, canSeeSteps } from '../server/sources/antigravity.mjs';
import { fromAgyUsage } from '../server/sources/antigravity-account.mjs';
import { projectOf } from '../server/project.mjs';
import { Phone, phoneUrl, hours } from '../server/phone.mjs';
import { GitHub, checks, isRepo } from '../server/github.mjs';
import { weekly, weeklyText, weeklyCsv } from '../site/js/work.js';
import * as S from '../server/setup.mjs';
import { browser, openWeb, place } from '../server/window.mjs';
import { settle } from '../server/runtime.mjs';
import { Machine, memLinux, memMac, gpuNvidia, gpuMac } from '../server/machine.mjs';
import { rows } from '../site/js/machine.js';
import { times } from '../site/js/clock.js';
import { address, MALAYSIA } from '../site/js/fun/radio.js';
import { VERSION, waiting, wait } from '../site/js/update.js';
import { atWork } from '../site/js/opening.js';
import { ROLES, folders, role, roleOf } from '../server/roles.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)),
  tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'office-')),
  fx = (n) => JSON.parse(fs.readFileSync(path.join(here, 'fixtures', n), 'utf8'));
// Windows has no such rights on a file: there the folder of the user is private
const onlyMine = (f) => process.platform === 'win32' || assert.equal(fs.statSync(f).mode & 0o077, 0);
const E = (type, x = {}) => clean({ type, agent: 's', ts: x.ts ?? Date.now(), project: 'shop', ...x }, Date.now() + 1e9),
  play = (l, s = new State()) => {
    l.forEach((e) => s.feed(e));
    return s;
  },
  one = (s) => s.snapshot()[0];

test('events: unknown types, missing agents and control characters are dealt with', () => {
  assert.equal(clean({ type: 'nope', agent: 'a' }), null);
  assert.equal(clean({ type: 'turn.end' }), null);
  assert.equal(clean(null), null);
  const e = clean({ type: 'tool.start', agent: 'a', text: 'x\u0000\n\u202ey' + 'z'.repeat(500), kind: 'bogus', secret: 'no' });
  assert.equal(e.text.length, 200);
  assert.ok(e.text.startsWith('x y'));
  assert.equal(e.kind, undefined);
  assert.equal(e.secret, undefined);
});
test('commands show only the program', () => {
  for (const [c, p] of [
    ['FOO=secret npm test', 'npm'],
    ['cd /x && git push origin', 'git'],
    ['cd /x/y\nnpm test', 'npm'],
    ['export A="b c"\nexport D=e; node x.mjs', 'node'],
    ['sudo -k', ''],
    ['/usr/bin/python3 a.py --key=abc', 'python3'],
    ['"$X" y', ''],
    ['cat <<EOF', 'cat'],
    [undefined, ''],
  ])
    assert.equal(program(c), p, String(c));
});
test('Claude Code: recorded messages from a real session', () => {
  const all = fx('hooks-interactive.json').flatMap((h) => fromHook(h, { now: 1 })),
    t = all.map((e) => e.type);
  for (const x of ['agent.arrive', 'turn.start', 'tool.start', 'input.needed', 'tool.end', 'turn.stopped', 'agent.leave'])
    assert.ok(t.includes(x), x);
  assert.ok(all.every((e) => clean(e)));
  assert.ok(all.every((e) => e.project === 'shop-api'));
  assert.equal(all.find((e) => e.type === 'input.needed').text, 'Needs permission: running rm');
});
test('Claude Code: messages, code and answers never leave the hook', () => {
  const S = 'TOPSECRET',
    base = { session_id: 'a', cwd: '/w/app' };
  const l = [
    { hook_event_name: 'UserPromptSubmit', prompt: S },
    { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: `echo ${S}`, description: S } },
    { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: '/w/app/a.js', content: S } },
    { hook_event_name: 'PostToolUse', tool_name: 'Read', tool_response: S },
    { hook_event_name: 'PreToolUse', tool_name: 'WebFetch', tool_input: { url: `https://x.org/?k=${S}`, prompt: S } },
    { hook_event_name: 'Stop', last_assistant_message: S },
    { hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: `rm ${S}` } },
    { hook_event_name: 'TaskCreated', task_subject: S },
    { hook_event_name: 'Notification', notification_type: 'agent_needs_input', message: S },
  ];
  for (const h of l) assert.ok(!JSON.stringify(fromHook({ ...base, ...h })).includes(S), h.hook_event_name + (h.tool_name || ''));
});
test('Claude Code: helpers belong to their session', () => {
  const [e] = fromHook({
    session_id: 'a',
    agent_id: 'b',
    agent_type: 'Explore',
    cwd: '/w/app',
    hook_event_name: 'SubagentStart',
  });
  assert.deepEqual([e.type, e.agent, e.parent, e.name], ['agent.arrive', 'a/b', 'a', 'Explore']);
});
test('providers are recognised without looking at keys', () => {
  assert.equal(service('https://api.deepseek.com/anthropic'), 'DeepSeek');
  assert.equal(service('https://api.anthropic.com'), undefined);
  assert.equal(service('https://user:pw@gate.example/x'), 'gate.example');
  assert.equal(service(''), undefined);
  assert.equal(maker('deepseek-flash[1m]'), 'DeepSeek');
  assert.equal(maker('claude-x'), 'Anthropic');
  assert.equal(maker(undefined), undefined);
});
test('Codex: recorded messages from the real tool', () => {
  const all = fx('hooks-codex.json').flatMap((h) => fromCodex(h, { now: 1 }));
  assert.ok(all.every((e) => clean(e) && e.source === 'codex'));
  assert.deepEqual(
    all.filter((e) => e.type === 'tool.start').map((e) => [e.kind, e.text]),
    [
      ['run', 'Running ls'],
      ['edit', 'Editing notes.txt'],
    ],
  );
  assert.ok(!JSON.stringify(all).includes('secret'));
  assert.equal(patched('*** Add File: a/b.c\n*** Delete File: d.e'), '2 files');
});

test('state: a normal turn', () => {
  const s = play([E('agent.arrive', { ts: 1 }), E('turn.start', { ts: 2 })]);
  assert.equal(one(s).state, 'think');
  s.feed(E('tool.start', { ts: 3, call: '1', kind: 'edit', text: 'Editing a.js' }));
  assert.deepEqual([one(s).state, one(s).kind, one(s).text], ['work', 'edit', 'Editing a.js']);
  s.feed(E('tool.end', { ts: 4, call: '1' }));
  assert.equal(one(s).state, 'think');
  s.feed(E('turn.end', { ts: 5 }));
  assert.equal(one(s).state, 'idle');
  s.feed(E('agent.leave', { ts: 6 }));
  assert.equal(s.snapshot().length, 0);
});
test('state: a step whose end arrives first does not stay open', () => {
  const s = play([
    E('turn.start', { ts: 1 }),
    E('tool.end', { ts: 30, call: '1' }),
    E('tool.start', { ts: 20, call: '1', text: 'x' }),
  ]);
  assert.equal(one(s).running, 0);
  assert.equal(one(s).state, 'think');
});
test('state: a permission question stays until that tool goes on', () => {
  const s = play([
    E('turn.start', { ts: 1 }),
    E('tool.start', { ts: 2, call: '1', tool: 'Read' }),
    E('tool.start', { ts: 3, call: '2', tool: 'Bash' }),
    E('input.needed', { ts: 4, tool: 'Bash', text: 'Needs permission: running git' }),
  ]);
  s.feed(E('tool.end', { ts: 5, call: '1', tool: 'Read' }));
  assert.equal(one(s).state, 'need');
  s.feed(E('input.needed', { ts: 6, text: 'Needs your permission' }));
  assert.equal(one(s).need, 'Needs permission: running git');
  s.feed(E('tool.end', { ts: 7, call: '2', tool: 'Bash' }));
  assert.equal(one(s).state, 'think');
});
test('state: a question stays while another step with the same tool ends beside it', () => {
  const bash = (command, id, name = 'PreToolUse') => ({ session_id: 's', cwd: '/x/shop', hook_event_name: name, tool_name: 'Bash', tool_input: { command }, tool_use_id: id }),
    run = (...l) => {
      const s = new State();
      l.forEach((h, i) => fromHook(h, { now: 1000 + i * 10 }).forEach((e) => s.feed(clean(e, 1e6))));
      return one(s);
    },
    ask = (c) => bash(c, undefined, 'PermissionRequest'),
    end = (c, id) => bash(c, id, 'PostToolUse');
  for (const a of ['npm test', 'git log']) {
    const l = [bash(a, '1'), bash('git push', '2'), ask('git push'), end(a, '1')];
    assert.equal(run(...l).state, 'need', a);
    assert.equal(run(...l, end('git push', '2')).state, 'think', a);
  }
  // the one that was asked about ends first: the other one doesn't keep you waving
  assert.equal(run(bash('npm test', '1'), bash('git push', '2'), ask('git push'), end('git push', '2')).state, 'work');
  // you said no and it went on: a step that began later shows that the question is over
  const s = play([E('turn.start', { ts: 1 }), E('tool.start', { ts: 2, call: '1', tool: 'Bash', text: 'Running git' }), E('input.needed', { ts: 3, tool: 'Bash', text: 'Needs permission: running git' })]);
  s.feed(E('tool.start', { ts: 9000, call: '2', tool: 'Bash', text: 'Running git' }));
  s.feed(E('tool.end', { ts: 9500, call: '2', tool: 'Bash' }));
  assert.notEqual(one(s).state, 'need');
});
test('state: what arrives after the end of its turn starts nothing again', () => {
  for (const end of ['turn.end', 'turn.stopped', 'turn.failed'])
    for (const [type, x] of [['input.needed', { tool: 'Bash' }], ['input.needed', {}], ['tool.start', { call: '1', text: 'x' }], ['tool.end', { call: '1' }]])
      for (const early of [1, 100, 3000]) {
        const s = play([E('turn.start', { ts: 1000 }), E(end, { ts: 9000 })]),
          was = one(s).state;
        s.feed(E(type, { ts: 9000 - early, ...x }));
        assert.deepEqual([one(s).state, one(s).running], [was, 0], `${end}, ${type}, ${early}`);
        s.feed(E('turn.start', { ts: 9500 }));
        s.feed(E('input.needed', { ts: 9600, tool: 'Bash' }));
        assert.equal(one(s).state, 'need');
      }
});
test('state: a full office takes nobody else, and stays open', () => {
  const s = new State({ max: 2 });
  for (const a of ['a', 'b']) s.feed(E('agent.arrive', { agent: a }));
  s.feed(E('agent.arrive', { agent: 'c/x', parent: 'c' }));
  assert.equal(s.snapshot().length, 2);
});
test('state: two sessions in one folder get different names, helpers leave with their session', () => {
  const s = play([
    E('agent.arrive', { agent: 'a', ts: 1 }),
    E('agent.arrive', { agent: 'b', ts: 2 }),
    E('agent.arrive', { agent: 'a/x', parent: 'a', name: 'Explore', ts: 3 }),
  ]);
  assert.deepEqual(
    s.snapshot().map((a) => a.name),
    ['shop', 'shop 2', 'Explore'],
  );
  s.feed(E('turn.end', { agent: 'a', ts: 4 }));
  assert.equal(one(s).text, 'Waiting for a helper');
  s.feed(E('agent.leave', { agent: 'a', ts: 5 }));
  assert.deepEqual(
    s.snapshot().map((a) => a.name),
    ['shop 2'],
  );
});
test('state: late news does not bring back someone who left', () => {
  const s = play([E('agent.arrive', { ts: 1000 }), E('agent.leave', { ts: 2000 }), E('tool.end', { ts: 1990, call: '1' })]);
  assert.equal(s.snapshot().length, 0);
});
test('state: silence becomes unknown, then the agent is forgotten; an answered question is never guessed', () => {
  const now = Date.now(),
    m = 60e3,
    s = play([E('turn.start', { ts: now - 11 * m })]);
  s.tick(now);
  assert.equal(one(s).state, 'quiet');
  s.feed(E('tool.start', { ts: now, call: '1' }));
  assert.equal(one(s).state, 'work');
  s.tick(now + 200 * m);
  assert.equal(s.snapshot().length, 0);
  const q = play([E('input.needed', { ts: now - 120 * m })]);
  q.tick(now);
  assert.equal(one(q).state, 'need');
});

const get = (port, p, h = {}, o = {}) =>
  new Promise((ok, no) => {
    const r = http.request({ host: '127.0.0.1', port, path: p, headers: h, ...o }, (s) => {
      let b = '';
      s.on('data', (d) => {
        b += d;
      });
      s.on('end', () => ok({ code: s.statusCode, body: b, headers: s.headers }));
    });
    r.on('error', no);
    r.end(o.body);
  });
test('server: only this computer, only with the token, only its own pages', async () => {
  const d = tmp(),
    o = createOffice({ token: 'tok', log: path.join(d, 'l.jsonl') }),
    p = await o.listen(0),
    ev = JSON.stringify({ type: 'agent.arrive', agent: 'a', name: 'A' }),
    post = (h) => get(p, '/api/events', { 'content-length': ev.length, ...h }, { method: 'POST', body: ev });
  try {
    assert.equal(o.server.address().address, '127.0.0.1');
    assert.equal((await post({})).code, 401);
    assert.equal((await post({ authorization: 'Bearer nope' })).code, 401);
    assert.equal((await post({ authorization: 'Bearer tok' })).code, 200);
    assert.equal((await get(p, '/api/state', { host: 'evil.example' })).code, 403);
    assert.equal((await get(p, '/api/state', { 'sec-fetch-site': 'cross-site' })).code, 403);
    const s = await get(p, '/api/state');
    assert.equal(JSON.parse(s.body).agents[0].name, 'A');
    assert.equal(s.headers['access-control-allow-origin'], undefined);
    for (const x of ['/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/js/../../package.json'])
      assert.ok([403, 404].includes((await get(p, x)).code), x);
    assert.equal((await get(p, '/%')).code, 400);
    assert.equal((await get(p, '/')).code, 200);
  } finally {
    await o.close();
  }
  const again = createOffice({ token: 'tok', log: path.join(d, 'l.jsonl') });
  assert.equal(again.state.snapshot()[0].name, 'A');
  onlyMine(path.join(d, 'l.jsonl'));
});
test('server: a strange address or message gets an answer and never closes the office', async () => {
  const o = createOffice({ token: 'tok', usageToken: 'use', computers: () => { throw new TypeError('SECRET'); } }),
    p = await o.listen(0),
    said = [],
    was = console.error;
  console.error = (...x) => said.push(x.join(' '));
  try {
    for (const x of ['//', '/%00', '/js/%00.js', '/%'])
      for (const h of [{}, { 'sec-fetch-site': 'cross-site' }]) assert.equal((await get(p, x, h)).code, 400, x);
    const tell = (body) => get(p, '/api/usage/telemetry', { authorization: 'Bearer use' }, { method: 'POST', body });
    for (const x of ['5', '{"resourceLogs":5}', '{"resourceLogs":[null,{"scopeLogs":{}}]}', '{"resourceLogs":[{"scopeLogs":[{"logRecords":[null,{"attributes":7},{"attributes":[null]}]}]}]}'])
      assert.equal((await tell(x)).code, 200, x);
    // whatever else goes wrong inside: this request fails, the next one doesn't, and what was sent isn't printed
    assert.equal((await get(p, '/api/events', { authorization: 'Bearer other' }, { method: 'POST', body: '[]' })).code, 500);
    assert.equal(said.length, 1);
    assert.ok(!said[0].includes('SECRET'));
    // the same for what fails after the whole message is here
    o.state.feed = () => { throw new TypeError('SECRET'); };
    assert.equal((await get(p, '/api/events', { authorization: 'Bearer tok' }, { method: 'POST', body: '{"type":"turn.end","agent":"a"}' })).code, 500);
    assert.equal((await get(p, '/api/state')).code, 200);
  } finally {
    console.error = was;
    await o.close();
  }
});
test('settings: a file with a typo is kept, a running office goes on with what it knew, and Set up says so', async () => {
  const d = tmp(),
    f = path.join(d, 'config.json'),
    bin = path.join(here, '..', 'bin', 'office.mjs'),
    env = { ...process.env, AGENT_OFFICE_DIR: d },
    kept = () => fs.readdirSync(d).filter((x) => x.startsWith('config-broken-')),
    node = (code) => spawnSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...env, P: new URL('../server/paths.mjs', import.meta.url).href, S: new URL('../server/setup.mjs', import.meta.url).href, F: f }, encoding: 'utf8' }),
    typo = '{ "token": "mine", "github": ["a/b"], }';
  fs.writeFileSync(f, typo);
  const r = spawnSync(process.execPath, [bin, 'github'], { env, encoding: 'utf8' });
  assert.equal(kept().length, 1);
  assert.equal(fs.readFileSync(path.join(d, kept()[0]), 'utf8'), typo);
  onlyMine(path.join(d, kept()[0]));
  assert.ok(r.stderr.includes(kept()[0]) && !r.stderr.includes('mine'));
  assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).lost, kept()[0]);
  const v = node('const S = await import(process.env.S); const a = (await S.view()).lost; await S.change("updates", { on: false }); console.log(JSON.stringify([a, (await S.view()).lost]))');
  assert.deepEqual(JSON.parse(v.stdout), [kept()[0], ''], v.stderr);
  // while it runs: reading changes nothing, writing keeps both
  fs.writeFileSync(f, '{"port":4400,"token":"t","usageToken":"u"}');
  const w = node(`import fs from 'node:fs';
    const { config } = await import(process.env.P), f = process.env.F, out = [];
    config();
    fs.writeFileSync(f, '{ oops');
    out.push(config().port, fs.readFileSync(f, 'utf8'));
    config({ github: ['a/b'] });
    console.log(JSON.stringify([...out, JSON.parse(fs.readFileSync(f, 'utf8'))]));`);
  assert.deepEqual(JSON.parse(w.stdout), [4400, '{ oops', { port: 4400, token: 't', usageToken: 'u', github: ['a/b'] }], w.stderr);
  assert.equal(kept().length, 2);
});
test('connect and disconnect leave other settings as they were', () => {
  const d = tmp(),
    f = path.join(d, 'settings.json'),
    before = { theme: 'dark', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'say done' }] }] } };
  fs.writeFileSync(f, JSON.stringify(before));
  C.connect(d);
  C.connect(d);
  const j = JSON.parse(fs.readFileSync(f));
  assert.equal(j.hooks.Stop.length, 2, 'connecting twice adds it once');
  assert.equal(j.hooks.PreToolUse[0].hooks[0].async, true);
  assert.ok(!j.hooks.SessionEnd[0].hooks[0].async);
  assert.ok(C.connected(d));
  C.disconnect(d);
  assert.deepEqual(JSON.parse(fs.readFileSync(f)), before);
  fs.writeFileSync(f, '{ broken');
  assert.throws(() => C.connect(d), /left it alone/);
  assert.equal(fs.readFileSync(f, 'utf8'), '{ broken');
  const c = tmp();
  C.connect(c, { tool: 'codex' });
  assert.ok(fs.readFileSync(path.join(c, 'hooks.json'), 'utf8').includes('--source codex'));
  C.disconnect(c, 'codex');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(c, 'hooks.json'))), {});
});
test('the hook delivers, stays silent, and never fails when the office is closed', async () => {
  const d = tmp(),
    env = { ...process.env, AGENT_OFFICE_DIR: d, ANTHROPIC_BASE_URL: 'https://api.deepseek.com/anthropic' },
    o = createOffice({ token: 'tok' }),
    port = await o.listen(0);
  fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify({ port, token: 'tok' }));
  const run = (input, e = env) =>
    new Promise((ok) => {
      const c = spawn(process.execPath, [C.HOOK], { env: e });
      let out = '';
      c.stdout.on('data', (x) => {
        out += x;
      });
      c.stderr.on('data', (x) => {
        out += x;
      });
      c.on('close', (code) => ok({ code, out }));
      c.stdin.end(input);
    });
  try {
    assert.deepEqual(
      await run(
        JSON.stringify({
          session_id: 'z',
          cwd: '/w/app',
          hook_event_name: 'SessionStart',
          source: 'startup',
          model: 'deepseek-flash',
        }),
      ),
      { code: 0, out: '' },
    );
    const a = o.state.snapshot()[0];
    assert.deepEqual([a.name, a.provider, a.model], ['app', 'DeepSeek', 'deepseek-flash']);
    assert.deepEqual(await run('not json'), { code: 0, out: '' });
  } finally {
    await o.close();
  }
  assert.deepEqual(await run('{"session_id":"z","hook_event_name":"Stop"}'), { code: 0, out: '' });
  assert.deepEqual(await run('{"session_id":"z","hook_event_name":"Stop"}', { ...env, AGENT_OFFICE_DIR: path.join(d, 'none') }), {
    code: 0,
    out: '',
  });
});
test(
  'the Python helper reports a turn',
  { skip: spawnSync('python3', ['--version']).status !== 0 && 'Python 3 is not installed' },
  async () => {
    const d = tmp(),
      o = createOffice({ token: 'tok' }),
      port = await o.listen(0);
    fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify({ port, token: 'tok' }));
    const code = `import sys;sys.path.insert(0,${JSON.stringify(path.join(here, '..', 'clients'))})\nfrom agent_office import Agent\na=Agent("Prices");a.__enter__()\nwith a.turn():\n  with a.step("web","Reading prices"): pass\nh=a.helper("Checker");h.__enter__()`;
    try {
      await new Promise((ok, no) => {
        const c = spawn('python3', ['-c', code], { env: { ...process.env, AGENT_OFFICE_DIR: d }, stdio: 'inherit' });
        c.on('close', (x) => (x ? no(new Error('python failed')) : ok()));
      });
      const s = o.state.snapshot();
      assert.deepEqual(
        s.map((a) => [a.name, a.tools, a.parent ? 1 : 0]),
        [
          ['Prices', 1, 0],
          ['Checker', 0, 1],
        ],
      );
    } finally {
      await o.close();
    }
  },
);

import { Usage, hostOf } from '../server/usage.mjs';
import { range, sum, summary, csv } from '../site/js/work.js';
import { together, dayOf } from '../server/work.mjs';
import { fromTelemetry } from '../server/sources/telemetry.mjs';
import { fromLiteLLM, readLiteLLM } from '../server/sources/litellm.mjs';
import { fromCodexAccount } from '../server/sources/codex-account.mjs';
import { paidPerToken } from '../server/sources/claude-code.mjs';
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, `${x} is not ${y}`),
  NOW = Date.parse('2026-12-27T12:00:00'),
  req = (x) => ({
    ts: Date.now(),
    session: 's',
    agent: 's',
    model: 'claude-sample-1',
    in: 10,
    out: 5,
    read: 100,
    write: 20,
    ...x,
  });
test('the page and everything it imports are in the project', () => {
  const site = path.join(here, '..', 'site'),
    seen = new Set(),
    go = (f) => {
      if (seen.has(f)) return;
      seen.add(f);
      const t = fs.readFileSync(f, 'utf8');
      for (const m of t.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
        const p =
          m[1] === 'three'
            ? path.join(site, 'vendor/three/build/three.module.js')
            : m[1].startsWith('three/addons/')
              ? path.join(site, 'vendor/three/examples/jsm', m[1].slice(13))
              : m[1].startsWith('.')
                ? path.join(path.dirname(f), m[1])
                : null;
        if (p) go(p);
      }
    };
  go(path.join(site, 'js/main.js'));
  assert.ok(seen.size > 20);
  for (const f of [
    'room.bin',
    'chair.bin',
    'clips.bin',
    'play.bin',
    'robot.bin',
    'tex/lm_A_D.jpg',
    'vendor/font/instrument-sans.woff2',
  ])
    assert.ok(fs.existsSync(path.join(site, f)), f);
});
test('the room is drawn often while you use it, and less while you only have it in view', () => {
  const p = (idle, focus, active = false) => pace({ idle, focus, active });
  assert.equal(p(0, true), 0);
  assert.equal(p(10e3, true), 11); // 144 a second become 72, 60 stay 60
  assert.equal(p(90e3, true), 30);
  assert.equal(p(10e3, false), 30);
  assert.equal(p(90e3, true, true), 0, 'never while you walk or play');
});
test('the packed files: everything they point at is inside, and names keep their letters', () => {
  const read = (b) => {
    const j = b.readUInt32LE(0);
    assert.equal((j + 4) % 8, 0);
    return [JSON.parse(b.subarray(4, 4 + j).toString()), b.length - 4 - j];
  };
  for (const n of ['room', 'chair', 'robot']) {
    const [j, size] = read(fs.readFileSync(path.join(here, `../site/${n}.bin`)));
    for (const e of j.meshes) assert.ok(e.pos + e.n * 8 <= size && e.idx + e.ic * (e.i32 ? 4 : 2) <= size, `${n} ${e.name}`);
  }
  for (const n of ['clips', 'play']) {
    const [j, size] = read(fs.readFileSync(path.join(here, `../site/${n}.bin`)));
    for (const g of ['m', 'f']) for (const c of Object.values(j[g].clips)) assert.ok(j[g].data % 4 === 0 && j[g].data + c.p + c.n * 12 <= size, n);
  }
  const b = pack({ meshes: [], name: 'Büro' }, Buffer.from([1, 2, 3, 4]));
  assert.deepEqual(read(b), [{ meshes: [], name: 'Büro' }, 4]);
});
test('every character has a name of its own and all its files, and no file is left over', () => {
  const dir = path.join(here, '..', 'site/people'),
    have = new Set(fs.readdirSync(dir)),
    made = JSON.parse(fs.readFileSync(path.join(here, '../pipeline/people/people.json'), 'utf8')).map((x) => x.split('/')[1]);
  assert.ok(PEOPLE.length >= 48);
  assert.deepEqual(PEOPLE.map((p) => p.id).sort(), made.sort());
  assert.equal(new Set(PEOPLE.map((p) => p.name)).size, PEOPLE.length);
  for (const p of PEOPLE) {
    assert.ok(p.name && p.wears && GROUPS[p.group], p.id);
    const b = fs.readFileSync(path.join(dir, p.id + '.glb')),
      parts = new Set(JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()).materials.map((m) => m.name)),
      need = [p.id + '.glb', p.id + '_face.webp'];
    for (const n of parts)
      need.push(
        ...(n === 'opacity' ? ['opacity'] : [n + '_color', n + '_normal', ...(n === 'body' || n === 'head' ? [n + '_specular'] : [])]).map(
          (f) => `${p.id}_${f}.webp`,
        ),
      );
    for (const f of need) assert.ok(have.delete(f), f);
  }
  assert.deepEqual([...have], []);
});
test('choosing characters: one each, several for one project, the demo apart from real sessions', () => {
  const [a, b, c] = PEOPLE.map((p) => p.id),
    web = keyOf({ real: true, name: 'website 2', d: { id: 's1', project: 'website', name: 'website 2' } });
  assert.equal(web, 'project:website');
  assert.equal(keyOf({ real: true, d: { id: 's2', parent: 's1', name: 'Explore 3' } }), 'helper:Explore');
  assert.equal(keyOf({ name: 'Mira' }), 'demo:Mira');
  cast.choose(web, a);
  cast.choose(web, b);
  assert.equal(cast.wanted(web), a);
  assert.equal(cast.wanted(web, new Set([a])), b);
  assert.equal(cast.wanted(web, new Set([a, b])), null);
  assert.ok(!cast.order('x').includes(a), 'kept for the session it was chosen for');
  cast.choose('project:api', a);
  assert.deepEqual(cast.by[web], [b]);
  cast.choose('demo:Mira', b);
  assert.deepEqual(cast.by[web], [b]);
  cast.choose(web, c, b);
  assert.deepEqual(cast.by[web], [c]);
  cast.choose(web, null, c);
  assert.equal(cast.by[web], undefined);
  assert.ok(cast.order('x').every((id) => PEOPLE.find((p) => p.id === id).group !== 'uniform'));
  cast.setCrew(['Chef_Female_01']);
  assert.deepEqual(cast.order('x', true), ['Chef_Female_01']);
  assert.equal(cast.order('x')[0], 'Chef_Female_01');
  cast.setCrew([]);
  assert.equal(cast.crew, null);
});
test('usage: a recording of the real telemetry, counted once, with nothing private kept', () => {
  const l = fromTelemetry(fx('telemetry.json')).map((r) => ({ ...r, ts: Date.now() })),
    u = new Usage();
  assert.equal(l.length, 10);
  assert.ok(!JSON.stringify(l).includes('TOPSECRET'));
  for (const r of [...l, ...l]) u.request(r);
  const r = u.report(),
    t = r.groups.unknown.total.today;
  assert.deepEqual([t.n, t.in, t.out, t.read, t.write], [10, 100, 50, 1000, 200]);
  near(t.cost, 0.0026);
  assert.equal(Object.keys(r.agents).length, 2, 'the helper is counted on its own');
  assert.equal(r.groups.unknown.sessions.length, 1);
  assert.deepEqual(fromTelemetry({}), []);
  assert.deepEqual(fromTelemetry(null), []);
});
test('usage: subscription and API work stay apart, and limits are proof of a subscription', () => {
  const u = new Usage({ litellm: 'http://localhost:4000/v1' });
  for (const s of ['a', 'b', 'c', 'd']) u.request(req({ session: s, agent: s, cost: 1, guess: true }));
  u.session('a', { billing: 'api' });
  u.limits({ session: 'a', windows: { five_hour: { used: 12.5, resets: Date.now() / 1000 + 60 } } });
  u.session('b', { billing: 'api', via: 'api.deepseek.com:443' });
  u.session('c', { billing: 'api', via: hostOf('http://127.0.0.1:4000') });
  const g = u.report().groups;
  assert.deepEqual(Object.keys(g).sort(), ['api', 'litellm', 'plan', 'unknown']);
  for (const k in g) assert.equal(g[k].total.today.n, 1, k);
  assert.equal(g.api.total.today.cost, 0, 'no Claude price for another service');
  u.session('a', { billing: 'api' });
  assert.equal(u.group('a'), 'plan');
});
test('usage: missing limits stay missing, and a limit that has reset is not shown as used', () => {
  const u = new Usage();
  assert.equal(u.limits({ windows: {} }), false);
  assert.equal(u.limits({ windows: { five_hour: { used: null } } }), false);
  assert.deepEqual(u.report().limits, []);
  u.limits({ windows: { five_hour: { used: 80, resets: Date.now() / 1000 - 5 }, seven_day: { used: 140 } } });
  const [l] = u.report().limits;
  assert.deepEqual(
    l.windows.map((w) => [w.id, w.used, w.over]),
    [
      ['five_hour', 80, true],
      ['seven_day', 100, false],
    ],
  );
});
test('usage: periods, old counts and a restart', () => {
  const file = path.join(tmp(), 'u.jsonl'),
    u = new Usage({ file }),
    h = 3600e3;
  u.session('s', { billing: 'api', project: 'shop' });
  u.request(req({ id: '1' }));
  u.request(req({ id: '2', ts: Date.now() - 6 * h }));
  u.request(req({ id: '3', ts: Date.now() - 100 * h }));
  assert.equal(u.request(req({ id: '4', ts: Date.now() - 300 * h })), true, 'kept for the Work view');
  assert.equal(u.request(req({ id: '5', ts: Date.now() - 2500 * h })), false);
  u.limits({ windows: { seven_day: { used: 3 } } });
  fs.appendFileSync(file, '{"r":{"ts":');
  for (const x of [u, new Usage({ file }), new Usage({ file })]) {
    const r = x.report();
    assert.deepEqual(
      [r.groups.api.total.h5.n, r.groups.api.total.d7.n, r.groups.api.sessions[0].name, r.limits[0].windows[0].used],
      [1, 3, 'shop', 3],
    );
  }
  onlyMine(file);
});
// two in the afternoon yesterday, so that no test runs across midnight
const noon = () => new Date(Date.now() - 24 * 3600e3).setHours(14, 0, 0, 0),
  MIN = 60e3;
const shift = (o, list) => {
  const t0 = noon();
  o.take(list.map(([min, agent, type, x]) => ({ agent, type, ts: t0 + min * MIN, ...x })));
};
const row = (o, name) => o.work.report(o.usage.projects()).days[0].projects.find((p) => p.name === name);
test('work: time per project, work side by side counted once, waiting apart', () => {
  assert.equal(together([[0, 10], [5, 8], [20, 30], [9, 12]]), 22);
  const o = createOffice({ token: 't' });
  shift(o, [
    [0, 'a', 'turn.start', { project: 'shop' }],
    [0, 'b', 'turn.start', { project: 'shop' }],
    [1, 'x', 'turn.start', { project: 'blog' }],
    [4, 'x', 'turn.end'],
    [5, 'a', 'input.needed', { text: 'May I?' }],
    [6, 'b', 'turn.end'],
    [25, 'a', 'input.cleared'],
    [27, 'a', 'turn.end'],
    [90, 'a', 'turn.start', { role: 'auto' }],
    [91, 'a', 'turn.end'],
  ]);
  const p = row(o, 'shop');
  assert.deepEqual([p.work / MIN, p.wait / MIN, p.asks, p.sessions], [9, 20, 2, 2]);
  const d = o.work.report().days[0];
  assert.deepEqual([d.day, d.work / MIN, d.asks], [dayOf(noon()), 9, 3], 'the day counts projects side by side once');
});
test('work: silence is not counted, and a helper counts for its session', () => {
  const o = createOffice({ token: 't' });
  shift(o, [
    [0, 'a', 'turn.start', { project: 'shop' }],
    [30, 'a', 'turn.start', { project: 'shop' }],
    [31, 'a', 'turn.end'],
    [31, 'a/h', 'agent.arrive', { parent: 'a', name: 'Explore' }],
    [36, 'a/h', 'agent.leave', { parent: 'a' }],
    [40, 'a', 'agent.leave'],
  ]);
  const p = row(o, 'shop');
  assert.deepEqual([p.work / MIN, p.sessions], [6, 1]);
});
test('work: what is going on now counts at once, but not for longer than somebody can be silent', () => {
  const o = createOffice({ token: 't' }),
    ts = Date.now() - 5 * MIN,
    all = (now) => o.work.report([], now).days.reduce((n, d) => n + d.work, 0) / MIN;
  o.take([{ type: 'turn.start', agent: 'a', project: 'shop', ts }]);
  near(all(ts + 5 * MIN), 5);
  assert.equal(all(ts + 11 * MIN), 0);
});
test('work: a restart adds nothing twice, and nothing private is kept', () => {
  const d = tmp(),
    f = { token: 't', log: path.join(d, 'e.jsonl'), workFile: path.join(d, 'w.jsonl') },
    t0 = Date.now() - 50 * MIN,
    ev = (min, type, x) => ({ agent: 'a', project: 'shop', type, ts: t0 + min * MIN, ...x }),
    first = [
      ev(0, 'turn.start', { text: 'TOPSECRET' }),
      ev(4, 'tool.start', { text: 'Editing TOPSECRET.ts', call: '1' }),
      ev(6, 'tool.end', { call: '1' }),
    ];
  fs.writeFileSync(f.log, first.map((x) => JSON.stringify(x) + '\n').join(''));
  const total = (o) => {
    const l = o.work.report().days.flatMap((x) => x.projects);
    return [l.reduce((n, p) => n + p.work, 0) / MIN, l.reduce((n, p) => n + p.asks, 0)];
  };
  const a = createOffice(f);
  assert.deepEqual(total(a), [6, 1]);
  a.work.end();
  const b = createOffice(f);
  assert.deepEqual(total(b), [6, 1]);
  b.take([ev(9, 'turn.end')]);
  assert.deepEqual(total(b), [9, 1]);
  assert.deepEqual(total(createOffice({ ...f, log: null })), [9, 1], 'saved');
  const kept = fs.readFileSync(f.workFile, 'utf8');
  assert.ok(!kept.includes('TOPSECRET'));
  onlyMine(f.workFile);
});
test('work: tokens stay apart by how they are paid, and unknown time is missing, not 0', () => {
  const o = createOffice({ token: 't' }),
    ts = noon();
  o.usage.session('a', { billing: 'plan', project: 'shop' });
  o.usage.session('b', { billing: 'api', project: 'shop' });
  o.usage.request(req({ session: 'a', agent: 'a', ts, cost: 5 }));
  o.usage.request(req({ session: 'b', agent: 'b', ts, cost: 2 }));
  const p = row(o, 'shop');
  assert.deepEqual([p.work, p.wait, p.asks], [null, null, null]);
  assert.deepEqual([p.tokens.plan.cost, p.tokens.api.cost], [0, 2]);
  assert.ok(p.tokens.plan.tokens > 0);
});
test('work: a summary or file for one project says nothing about another, and unknown stays empty', () => {
  const p = (name, x) => ({ name, work: 90 * MIN, wait: 5 * MIN, asks: 4, sessions: 1, tokens: { api: { tokens: 10, cost: 1.5 } }, ...x }),
    r = {
      days: [
        { day: '2026-03-02', work: 120 * MIN, wait: 10 * MIN, asks: 8, projects: [p('acme'), p('=cmd()')] },
        { day: '2026-03-01', work: 0, wait: 0, asks: 0, projects: [p('acme', { work: null, wait: null, asks: null, sessions: null })] },
      ],
    },
    d = ['2026-03-01', '2026-03-31'];
  assert.deepEqual([sum(r, d).all.work / MIN, sum(r, d).all.days], [120, 1], 'side by side counts once');
  const one = summary(r, d, 'acme') + csv(r, d, 'acme');
  assert.ok(!one.includes('cmd'));
  assert.match(one, /acme: AI agents worked 1 h 30 min on 1 day, 4 requests, about \$3\.00 for the API \(estimate\)/);
  assert.match(one, /2026-03-01,acme,,,,,,10,,1\.5\r\n2026-03-02,acme,90,5,4,1,/);
  assert.match(csv(r, d, ''), /,'=cmd\(\),/, 'a spreadsheet must not run a name');
  assert.deepEqual(range('last', new Date(2026, 0, 31)), ['2025-12-01', '2025-12-31']);
  assert.deepEqual(range('month', new Date(2026, 2, 9)), ['2026-03-01', '2026-03-09']);
  assert.deepEqual(range('week', new Date(2026, 2, 3)), ['2026-02-25', '2026-03-03']);
});
test('paying per token is recognised without reading a key', () => {
  assert.equal(paidPerToken({}), undefined);
  assert.equal(paidPerToken({ ANTHROPIC_API_KEY: 'x' }), 'api');
  assert.equal(paidPerToken({ ANTHROPIC_BASE_URL: 'https://api.deepseek.com/anthropic' }), 'api');
  assert.equal(paidPerToken({ ANTHROPIC_BASE_URL: 'https://api.anthropic.com' }), undefined);
});
test('LiteLLM: a reply in its own format', () => {
  const r = fromLiteLLM([fx('litellm-daily.json')], NOW);
  assert.deepEqual([r.total.today.in, r.total.today.out, r.total.today.read, r.total.d7.n], [21000, 8000, 8000, 60]);
  near(r.total.d7.cost, 1.42);
  assert.equal(r.models[0].name, 'deepseek/deepseek-flash');
});
test('LiteLLM: pages, errors, and the key goes nowhere else', async () => {
  const seen = [],
    reply = (status, body) => ({ status, ok: status === 200, json: async () => body, text: async () => JSON.stringify(body) }),
    page = fx('litellm-daily.json');
  const ok = await readLiteLLM({
    url: 'http://localhost:4000/v1',
    key: 'sk-KEY',
    now: NOW,
    get: async (u, o) => {
      seen.push([String(u), o]);
      return reply(200, { ...page, metadata: { has_more: seen.length < 2 } });
    },
  });
  assert.equal(ok.total.d7.n, 120);
  assert.equal(seen.length, 2);
  assert.match(seen[0][0], /^http:\/\/localhost:4000\/user\/daily\/activity\?start_date=2026-12-21&end_date=2026-12-27/);
  assert.equal(seen[0][1].redirect, 'error');
  assert.ok(!seen[0][0].includes('sk-KEY'));
  assert.ok(!JSON.stringify(ok).includes('sk-KEY'));
  for (const [s, b, m] of [
    [401, {}, /didn't accept the key/],
    [500, { error: 'DB not connected' }, /no database/],
    [502, {}, /502/],
  ])
    assert.match((await readLiteLLM({ url: 'http://x', key: 'k', get: async () => reply(s, b) })).message, m);
  assert.match(
    (
      await readLiteLLM({
        url: 'http://x',
        key: 'k',
        get: async () => {
          throw new Error('k');
        },
      })
    ).message,
    /didn't answer/,
  );
  assert.match((await readLiteLLM({ url: 'http://x' })).message, /LITELLM_API_KEY/);
  assert.match((await readLiteLLM({ url: 'file:///etc/passwd', key: 'k' })).message, /not a web address/);
});
test('Codex: limits and daily tokens', () => {
  const r = fromCodexAccount(
    {
      rateLimits: {
        primary: { usedPercent: 40, windowDurationMins: 300, resetsAt: 5 },
        secondary: { usedPercent: 9, windowDurationMins: 10080 },
      },
    },
    {
      dailyUsageBuckets: [
        { startDate: '2026-12-27', tokens: 7 },
        { startDate: '2026-12-22', tokens: 5 },
        { startDate: '2026-12-01', tokens: 99 },
      ],
    },
    NOW,
  );
  assert.deepEqual([r.windows.five_hour.used, r.windows.seven_day.used, r.today, r.d7], [40, 9, 7, 12]);
  assert.deepEqual(
    fromCodexAccount({ rateLimits: { primary: { usedPercent: 3, windowDurationMins: 10080 } } }, null, NOW).windows,
    { seven_day: { used: 3, resets: undefined, minutes: 10080 } },
  );
});
test('connect adds usage, keeps your own status line, and puts everything back', () => {
  const o = { usage: true, port: 4317, usageToken: 'ut' },
    read = (d) => JSON.parse(fs.readFileSync(path.join(d, 'settings.json'), 'utf8')),
    before = { statusLine: { type: 'command', command: 'echo "it\'s mine" | cat', padding: 2 }, env: { A: '1' } },
    d = tmp();
  fs.writeFileSync(path.join(d, 'settings.json'), JSON.stringify(before));
  C.connect(d, o);
  assert.deepEqual(C.connect(d, o).skipped, []);
  const j = read(d);
  assert.equal(j.statusLine.padding, 2);
  assert.equal(j.statusLine.command.match(/office-status/g).length, 1, 'connecting twice wraps once');
  assert.equal(j.env.OTEL_EXPORTER_OTLP_LOGS_PROTOCOL, 'http/json');
  assert.equal(j.env.A, '1');
  C.disconnect(d);
  assert.deepEqual(read(d), before);
  const e = tmp(),
    own = { env: { OTEL_EXPORTER_OTLP_ENDPOINT: 'http://mine' } };
  fs.writeFileSync(path.join(e, 'settings.json'), JSON.stringify(own));
  assert.match(C.connect(e, o).skipped.join(), /already sends its telemetry/);
  assert.deepEqual(read(e).env, own.env);
  C.disconnect(e);
  assert.deepEqual(read(e), own);
  const f = tmp();
  C.connect(f, {});
  assert.equal(read(f).statusLine, undefined);
});
test('the status line passes everything through and reports the limits', async () => {
  const d = tmp(),
    o = createOffice({ token: 'tok', usageToken: 'ut' }),
    port = await o.listen(0);
  fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify({ port, token: 'tok' }));
  const run = (args, input) =>
      new Promise((ok) => {
        const c = spawn(process.execPath, [C.STATUS, '--data', d, ...args]);
        let out = '';
        c.stdout.on('data', (x) => {
          out += x;
        });
        c.on('close', (code) => ok([code, out]));
        c.stdin.end(input);
      }),
    limits = JSON.stringify({
      session_id: 'q',
      model: { display_name: 'M' },
      rate_limits: {
        five_hour: { used_percentage: 23.5, resets_at: Date.now() / 1000 + 99 },
        seven_day: { used_percentage: 41.2 },
      },
    });
  try {
    assert.deepEqual(await run([], limits), [0, '5-hour limit 24% used, week 41% used\n']);
    assert.deepEqual(
      o.usage.report().limits[0].windows.map((w) => w.used),
      [23.5, 41.2],
    );
    assert.equal(o.usage.group('q'), 'plan');
    const then = (c) => ['--then', Buffer.from(c).toString('base64')];
    assert.deepEqual(await run(then('cat; exit 3'), limits), [3, limits]);
    assert.deepEqual(await run([], '{"model":{"display_name":"M"}}'), [0, 'M\n']);
    const tel = JSON.stringify(fx('telemetry.json')),
      post = (t) =>
        get(
          port,
          '/api/usage/telemetry?account=work',
          { authorization: `Bearer ${t}`, 'content-length': Buffer.byteLength(tel) },
          { method: 'POST', body: tel },
        );
    assert.equal((await post('tok')).code, 401, 'each address has its own token');
    assert.equal((await post('ut')).code, 200);
    assert.equal((await get(port, '/api/events', { authorization: 'Bearer ut' }, { method: 'POST' })).code, 401);
    assert.equal((await get(port, '/api/usage', { 'sec-fetch-site': 'cross-site' })).code, 403);
  } finally {
    await o.close();
  }
  assert.deepEqual(await run([], limits), [0, '5-hour limit 24% used, week 41% used\n'], 'the same with the office closed');
});
test('tokens from your own script, and work through LiteLLM is not counted twice', () => {
  const o = createOffice({ token: 't', litellm: { url: 'http://127.0.0.1:4000', key: 'k' } });
  o.take([
    { type: 'agent.arrive', agent: 'a', name: 'Mine', source: 'python' },
    { type: 'tokens.used', agent: 'a', name: 'Mine', call: '1', in: 10, out: 4, read: 2, model: 'm' },
    { type: 'tokens.used', agent: 'b', name: 'Other', via: '127.0.0.1:4000', call: '2', in: 5 },
    { type: 'tokens.used', agent: 'a', call: '3', in: -5, out: 'x' },
  ]);
  const g = o.usage.report().groups;
  assert.deepEqual([g.api.total.today.in, g.api.sessions[0].name, g.litellm.total.today.in], [10, 'Mine', 5]);
});
test('an added tool is told apart by its name', () => {
  assert.match(C.command({ tool: 'codex' }), /--source codex/);
  assert.doesNotMatch(C.command({ tool: 'claude' }), /--source/);
  C.TOOLS['demo-cli'] = { ...C.TOOLS.codex, name: 'Demo' };
  assert.match(C.command({ tool: 'demo-cli' }), /--source demo-cli/);
  delete C.TOOLS['demo-cli'];
});

test('update: backs up, keeps your own edits, stops when both changed the same place, and can be undone', () => {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'office-update-')),
    pack = path.join(T, 'pack'),
    w = (d, f, t) => {
      fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true });
      fs.writeFileSync(path.join(d, f), t);
    },
    r = (d, f) => fs.readFileSync(path.join(d, f), 'utf8'),
    sha = (t) => crypto.createHash('sha256').update(t).digest('hex'),
    run = (d, ...a) =>
      spawnSync(process.execPath, [path.join(here, '..', 'update', 'update.mjs'), d, ...a], { encoding: 'utf8' }),
    lines = (a, z) => Array.from({ length: 20 }, (_, i) => (i === 0 ? a : i === 19 ? z : `// ${i}`)).join('\n') + '\n',
    old = {
      'package.json': '{"name":"agent-office","version":"1.0.0"}',
      'a.js': lines('let a = 1;', 'let z = 1;'),
      'same.js': 'x',
    },
    neu = {
      'package.json': '{"name":"agent-office","version":"1.1.0"}',
      'a.js': lines('let a = 2;', 'let z = 1;'),
      'new/b.js': 'let b;',
    };
  // the script reads its package from its own folder, so the test makes a whole package
  fs.mkdirSync(pack);
  fs.copyFileSync(path.join(here, '..', 'update', 'update.mjs'), path.join(pack, 'update.mjs'));
  const go = (d, ...a) => spawnSync(process.execPath, [path.join(pack, 'update.mjs'), d, ...a], { encoding: 'utf8' });
  for (const [f, t] of Object.entries(neu)) {
    w(path.join(pack, 'files'), f, t);
    if (old[f]) w(path.join(pack, 'base'), f, old[f]);
  }
  w(
    pack,
    'manifest.json',
    JSON.stringify({
      from: '1.0.0',
      to: '1.1.0',
      files: Object.entries(neu).map(([p, t]) => ({ path: p, old: old[p] ? sha(old[p]) : null, new: sha(t) })),
    }),
  );
  const make = (n, x = {}) => {
    const d = path.join(T, n);
    for (const [f, t] of Object.entries({ ...old, ...x })) w(d, f, t);
    return d;
  };
  // untouched
  const A = make('clean');
  assert.equal(go(A, '--check').status, 0);
  assert.equal(r(A, 'a.js'), old['a.js'], 'only looks');
  assert.equal(go(A).status, 0);
  for (const f in neu) assert.equal(r(A, f), neu[f]);
  assert.match(go(A).stdout, /already version 1\.1\.0/);
  assert.equal(go(A, '--undo').status, 0);
  for (const f in old) assert.equal(r(A, f), old[f]);
  assert.ok(!fs.existsSync(path.join(A, 'new')));
  // an edit somewhere else in the same file
  const git = !spawnSync('git', ['--version']).error,
    mine = lines('let a = 1;', 'let z = 9;'),
    B = make('edit', { 'a.js': mine });
  if (git) {
    assert.equal(go(B).status, 0);
    assert.equal(r(B, 'a.js'), lines('let a = 2;', 'let z = 9;'));
    assert.match(go(B).stdout, /already/);
    go(B, '--undo');
    assert.equal(r(B, 'a.js'), mine);
  }
  // the same line changed on both sides
  const C = make('clash', { 'a.js': lines('let a = 5;', 'let z = 1;') }),
    q = go(C);
  assert.equal(q.status, 2);
  assert.match(q.stdout, /a\.js/);
  assert.match(r(C, 'package.json'), /1\.0\.0/, 'nothing was changed');
  assert.ok(!fs.existsSync(path.join(C, '.update-backup')));
  assert.equal(go(C, '--take-new').status, 0);
  assert.equal(r(C, 'a.js'), neu['a.js']);
  go(C, '--undo');
  assert.match(r(C, 'a.js'), /a = 5/);
  // not an office
  w(path.join(T, 'other'), 'package.json', '{"name":"x"}');
  assert.equal(go(path.join(T, 'other')).status, 1);
  assert.equal(run(path.join(T, 'other')).status, 1);
  fs.rmSync(T, { recursive: true });
});
test('off duty: agents are counted without the people who relax', () => {
  // a reminder for whoever changes the page: sim.agents holds everybody, sim.real only the agents
  const main = fs.readFileSync(path.join(here, '..', 'site/js/main.js'), 'utf8'),
    fun = fs.readFileSync(path.join(here, '..', 'site/js/fun/fun.js'), 'utf8'),
    live = fs.readFileSync(path.join(here, '..', 'site/js/live.js'), 'utf8');
  assert.match(main, /rows\(sim\.stats\.agents/, 'the list comes from the feed');
  assert.match(main, /if \(!a\.off && !shows\.has\(a\)\)/);
  assert.match(live, /if \(this\.real\.length >= ROOM_FOR\)/);
  assert.doesNotMatch(fun, /stats\.agents|fetch\(/, 'the off-duty office neither writes to the feed nor calls anyone');
});

test('roles: only what you listed, the closest folder wins, and nothing is guessed', () => {
  const home = os.homedir(),
    F = {
      '~/work/firmware': 'embedded',
      '~/work/firmware/board': 'Electronics engineer',
      '/srv/robots/': 'fleet',
      warehouse: 'fleet',
      '~/own': 'Night shift',
      '~/off': 'none',
      '~/bad': 7,
    };
  for (const [d, r] of [
    [home + '/work/firmware', 'embedded'],
    [home + '/work/firmware/src/drivers', 'embedded'],
    [home + '/work/firmware/board/rev2', 'electronics'],
    [home + '/work/firmware-old', ''],
    [home + '/work', ''],
    ['/srv/robots', 'fleet'],
    ['/somewhere/warehouse', 'fleet'],
    ['/somewhere/warehouse/src', ''],
    [home + '/own/x', 'Night shift'],
    [home + '/off', ''],
    [home + '/bad', ''],
    ['/home/x/embedded', ''],
    [undefined, ''],
  ])
    assert.equal(roleOf(F, d), r, String(d));
  assert.equal(role('constructor'), 'constructor'); // your own words, not something from inside JavaScript
  assert.ok(['embedded', 'electronics', 'fleet'].every((k) => ROLES[k]));
  assert.deepEqual(folders(tmp()), {});
  const d = tmp();
  fs.writeFileSync(path.join(d, 'roles.json'), '{ "folders": ');
  assert.deepEqual(folders(d), {});
});
test('roles: the hook sends the role, never the folder, and a broken file changes nothing', async () => {
  const d = tmp(),
    got = [],
    s = http.createServer((q, r) => {
      let b = '';
      q.on('data', (x) => (b += x));
      q.on('end', () => {
        got.push(b);
        r.end('{}');
      });
    });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify({ port: s.address().port, token: 't' }));
  const set = (t) => fs.writeFileSync(path.join(d, 'roles.json'), t),
    run = (cwd, x = {}, env = {}) =>
      new Promise((ok) => {
        const c = spawn(process.execPath, [C.HOOK], { env: { ...process.env, CLAUDE_PROJECT_DIR: '', AGENT_OFFICE_DIR: d, ...env } });
        let out = '';
        c.stdout.on('data', (y) => (out += y));
        c.stderr.on('data', (y) => (out += y));
        c.on('close', (code) => ok({ code, out }));
        c.stdin.end(JSON.stringify({ session_id: 'r', cwd, hook_event_name: 'UserPromptSubmit', prompt: 'TOPSECRET', ...x }));
      });
  const silent = { code: 0, out: '' },
    last = () => JSON.parse(got.at(-1));
  try {
    set(JSON.stringify({ folders: { '/private/place/firmware': 'embedded' } }));
    assert.deepEqual(await run('/private/place/firmware/src'), silent);
    assert.equal(last()[0].job, 'embedded');
    assert.ok(!/private|place|TOPSECRET/.test(got.at(-1)));
    // a session that has stepped into another folder keeps the role of its project
    assert.deepEqual(await run('/elsewhere', {}, { CLAUDE_PROJECT_DIR: '/private/place/firmware' }), silent);
    assert.equal(last()[0].job, 'embedded');
    assert.ok(!/private|place/.test(got.at(-1)));
    assert.deepEqual(await run('/elsewhere'), silent);
    assert.equal(last()[0].job, 'none');
    assert.deepEqual(await run('/private/place/firmware', { agent_id: 'h', agent_type: 'Explore', hook_event_name: 'SubagentStart' }), silent);
    assert.equal(last()[0].job, undefined);
    set('not json');
    assert.deepEqual(await run('/private/place/firmware'), silent);
    assert.equal(last()[0].job, 'none');
  } finally {
    s.close();
  }
});
test('roles: a session shows the role it was given, and loses it again', () => {
  const s = play([E('agent.arrive', { job: 'fleet' }), E('turn.start')]);
  assert.equal(one(s).job, 'fleet');
  s.feed(E('tool.start', { text: 'Editing a.c', call: '1' }));
  assert.equal(one(s).job, 'fleet');
  s.feed(E('turn.end', { job: 'none' }));
  assert.equal(one(s).job, '');
  assert.equal(one(play([E('agent.arrive')])).job, '');
});
test('robots: the fleet screen says its data is simulated, and the service never touches a session', async () => {
  const js = (f) => fs.readFileSync(path.join(here, '..', 'site/js', f), 'utf8');
  assert.match(js('robot/fleet.js'), /this\.label = 'Simulated'/);
  assert.match(js('fun/ui.js'), /Simulated, not a real robot/);
  for (const f of ['robot/coffee.js', 'robot/tray.js', 'robot/fleet.js', 'robot/gear.js']) assert.doesNotMatch(js(f), /fetch\(|\.d\.|WebSocket/, f);
});
test('contributors: new ones are added at the end, nobody is lost, and README and About agree', () => {
  assert.deepEqual(merge(['b'], [{ login: 'a' }, { login: 'B' }, { login: 'x[bot]', type: 'Bot' }, { login: 'claude' }, null, { login: '"><script>' }, { login: 'a' }]), ['b', 'a']);
  const root = path.join(here, '..'),
    names = JSON.parse(fs.readFileSync(path.join(root, 'site/contributors.json'), 'utf8')),
    readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.equal(readme, writeNames(readme, names));
  assert.ok(names.includes('iskandarputra'));
});
test('the licence and every credit are where they have to be', () => {
  const at = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'),
    own = at('LICENSE'),
    page = at('site/index.html'),
    pkg = JSON.parse(at('package.json'));
  assert.match(own, /^MIT License\n\nCopyright \(c\) 2026 Iskandar Putra/);
  assert.equal(at('site/LICENSE.txt'), own, 'the page can be shared without the rest');
  for (const who of ['Iskandar Putra', 'Microsoft', 'Wayfair', 'Darmstadt Graphics Group', 'Apptronik', 'three.js', 'Instrument Sans']) {
    assert.ok(page.includes(who), `${who} in the About window`);
    assert.ok(at('LICENSES.md').includes(who), `${who} in LICENSES.md`);
  }
  for (const f of ['site/LICENSE-rocketbox.txt', 'site/LICENSE-apollo.txt', 'site/vendor/three/LICENSE', 'site/vendor/font/LICENSE']) assert.ok(at(f).length > 900, f);
  assert.equal(pkg.license, 'MIT');
  assert.ok(at('CITATION.cff').includes(`version: ${pkg.version}`));
});

// ---- answering from the page
const ANSWER = path.join(here, '..', 'hook', 'office-answer.mjs'),
  hookRun = (args, input, env) => {
    const c = spawn(process.execPath, args, { env: { ...process.env, CLAUDE_CODE_ENTRYPOINT: 'cli', CLAUDE_CODE_ENVIRONMENT_KIND: '', ...env } });
    const o = { c, out: '', err: '' };
    c.stdout.on('data', (x) => (o.out += x));
    c.stderr.on('data', (x) => (o.err += x));
    o.done = new Promise((ok) => c.on('close', (code) => ok({ code, out: o.out, err: o.err })));
    c.stdin.end(JSON.stringify(input));
    return o;
  },
  until = async (f) => {
    for (let i = 0; i < 100; i++) {
      if (f()) return;
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.fail('it never happened');
  };
test('answers: what was asked is handed over once, and every question needs an answer', () => {
  const got = [],
    cleared = [],
    c = new Control({ cleared: (a) => cleared.push(a) });
  assert.equal(c.ask({ session: 's' }, () => {}), null);
  c.ask({ session: 's', tool: 'Bash', input: { command: 'ls' } }, (d) => got.push(d));
  const id = c.view().asks[0].id;
  assert.match(c.answer({ id }), /yes or no/, 'silence is never a yes');
  assert.equal(got.length, 0);
  assert.equal(c.answer({ id, allow: false, note: ' use mkdir ' }), null);
  assert.deepEqual(got.pop(), { behavior: 'deny', message: 'use mkdir' });
  assert.match(c.answer({ id, allow: true }), /already/);
  assert.deepEqual(cleared, ['s']);
  const input = { questions: [{ question: 'Colour?' }, { question: 'Size?' }] };
  c.ask({ session: 's', agent: 's/h', tool: 'AskUserQuestion', input }, (d) => got.push(d));
  const q = c.view().asks[0];
  assert.equal(q.agent, 's/h');
  assert.match(c.answer({ id: q.id, allow: true, answers: { 'Colour?': 'Red' } }), /every question/);
  assert.equal(c.answer({ id: q.id, allow: true, answers: { 'Colour?': 'Red', 'Size?': 'Big', other: 'x' } }), null);
  assert.deepEqual(got.pop(), { behavior: 'allow', updatedInput: { ...input, answers: { 'Colour?': 'Red', 'Size?': 'Big' } } });
  // answered in the terminal: the hook goes away
  const left = c.ask({ session: 's', tool: 'Bash' }, () => assert.fail('nobody answered here'));
  left();
  assert.equal(c.view().asks.length, 0);
});
test('answers: a message reaches the newest wait of a session, and only when there is one', () => {
  const c = new Control(),
    got = [];
  assert.match(c.say({ session: 's', text: 'hi' }), /right now/);
  const old = c.wait('s', (x) => got.push(['old', x]));
  c.wait('s', (x) => got.push(['new', x]));
  old();
  assert.deepEqual(c.view().open, ['s'], 'the old one leaving does not close the new one');
  assert.match(c.say({ session: 's', text: ' ' }), /Write something/);
  assert.equal(c.say({ session: 's', text: 'hi' }), null);
  assert.deepEqual(got, [
    ['old', null],
    ['new', 'hi'],
  ]);
  c.wait('s', (x) => got.push(['end', x]));
  c.end('s');
  assert.deepEqual(got.pop(), ['end', null]);
});
test('answers: the page needs its own key, and nothing asked or written is kept or shown to others', async () => {
  const d = tmp(),
    log = path.join(d, 'l.jsonl'),
    o = createOffice({ token: 'tok', log }),
    port = await o.listen(0),
    api = (p, h, x) =>
      get(port, '/api/control' + p, { ...h, ...(x ? { 'content-type': 'application/json' } : {}) }, x ? { method: 'POST', body: JSON.stringify(x) } : {}),
    me = { 'x-office-key': o.control.key };
  fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify({ port, token: 'tok' }));
  try {
    o.take([{ type: 'agent.arrive', agent: 's', project: 'shop', source: 'claude-code' }]);
    o.take([{ type: 'input.needed', agent: 's', text: 'Needs permission: running curl', source: 'claude-code' }]);
    const h = hookRun([ANSWER, 'ask', '--for', '60', '--data', d], {
      session_id: 's',
      tool_name: 'Bash',
      tool_input: { command: 'curl SECRETCMD' },
    });
    await until(() => o.control.asks.size);
    // the token of the hooks is in a file that agents can read, so it must not be enough to answer
    for (const bad of [{}, { 'x-office-key': 'nope' }, { 'x-office-key': 'tok' }, { authorization: 'Bearer tok' }]) {
      assert.equal((await api('', bad)).code, 401);
      assert.equal((await api('/answer', bad, { id: [...o.control.asks.keys()][0], allow: true })).code, 401);
      assert.equal((await api('/say', bad, { session: 's', text: 'x' })).code, 401);
    }
    assert.equal((await api('', { ...me, 'sec-fetch-site': 'cross-site' })).code, 403);
    assert.equal((await api('/ask', me, { session: 's', tool: 'Bash' })).code, 401);
    const all = JSON.parse((await api('', me)).body);
    assert.equal(all.asks[0].input.command, 'curl SECRETCMD', 'you see all of what you allow');
    assert.equal((await api('/answer', me, { id: all.asks[0].id, allow: true })).code, 200);
    const r = await h.done;
    assert.equal(r.code, 0);
    assert.deepEqual(JSON.parse(r.out), {
      hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } },
    });
    assert.equal(o.state.snapshot()[0].need, null, 'the question is gone at once');
    const w = hookRun([ANSWER, 'wait', '--for', '60', '--data', d], { session_id: 's' });
    await until(() => o.control.waits.size);
    assert.equal((await api('/say', me, { session: 's', text: 'SECRETMSG' })).code, 200);
    const m = await w.done;
    assert.equal(m.code, 2);
    assert.match(m.err, /SECRETMSG/);
    assert.equal(m.out, '');
    await new Promise((r) => setTimeout(r, 100));
    const kept = fs.readdirSync(d).map((f) => fs.readFileSync(path.join(d, f), 'utf8'));
    for (const x of [...kept, (await get(port, '/api/state')).body]) {
      assert.doesNotMatch(x, /SECRET/);
      assert.ok(!x.includes(o.control.key), 'the key is in no file and no answer');
    }
  } finally {
    await o.close();
  }
});
test('answers: the hook never holds up a program, a helper or a closed terminal', async () => {
  const d = tmp(),
    o = createOffice({ token: 'tok' }),
    port = await o.listen(0),
    s = { session_id: 's', tool_name: 'Bash', tool_input: {} };
  fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify({ port, token: 'tok' }));
  try {
    for (const [args, input, env] of [
      ['ask', s, { CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' }],
      ['wait', s, { CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' }],
      ['wait', { ...s, agent_id: 'h' }],
      ['nonsense', s],
    ])
      assert.deepEqual(await hookRun([ANSWER, args, '--data', d], input, env).done, { code: 0, out: '', err: '' });
    fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify({ port, token: 'wrong' }));
    assert.deepEqual(await hookRun([ANSWER, 'ask', '--data', d], s).done, { code: 0, out: '', err: '' });
    fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify({ port, token: 'tok' }));
    const h = hookRun([ANSWER, 'ask', '--data', d], s);
    await until(() => o.control.asks.size);
    h.c.kill('SIGTERM'); // answered in the terminal. Windows ends a program without asking it
    assert.deepEqual(await h.done, { code: process.platform === 'win32' ? null : 0, out: '', err: '' });
    await until(() => !o.control.asks.size);
  } finally {
    await o.close();
  }
});
test('answers: while the office is closed, only the newest wait of a session stays', async () => {
  const d = tmp(),
    left = () => fs.readdirSync(d).filter((f) => f.startsWith('waiting-')),
    note = () => left().map((f) => fs.readFileSync(path.join(d, f), 'utf8')),
    wait = async (session_id) => {
      const h = hookRun([ANSWER, 'wait', '--for', '60', '--data', d], { session_id });
      await until(() => note().includes(String(h.c.pid)));
      return h;
    };
  // nobody listens here
  const gone = createOffice({ token: 'tok' }),
    port = await gone.listen(0);
  await gone.close();
  fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify({ port, token: 'tok' }));
  const other = await wait('PRIVATE-other'),
    old = [await wait('s'), await wait('s')],
    last = await wait('s');
  let o;
  try {
    for (const h of old) assert.deepEqual(await h.done, { code: 0, out: '', err: '' });
    assert.deepEqual([last.c.exitCode, other.c.exitCode], [null, null], 'the newest of each session waits on');
    assert.equal(left().length, 2);
    assert.ok(!left().join().includes('PRIVATE'), 'the file does not name the session');
    // the office opens, and a message still arrives
    o = createOffice({ token: 'tok' });
    await o.listen(port);
    await until(() => o.control.waits.size === 2);
    assert.equal(o.control.say({ session: 's', text: 'hi' }), null);
    const m = await last.done;
    assert.equal(m.code, 2);
    assert.match(m.err, /hi/);
    other.c.kill('SIGTERM');
    await other.done;
    if (process.platform !== 'win32') assert.deepEqual(left(), [], 'nothing stays behind');
  } finally {
    for (const h of [other, ...old, last]) h.c.kill();
    await o?.close();
  }
});
test('answers: a yes in the terminal takes the question off the page, while the command still runs', async (t) => {
  if (process.platform === 'win32') return t.skip('no ps');
  const d = tmp(),
    o = createOffice({ token: 'tok' }),
    port = await o.listen(0),
    cmd = `sleep 7; echo "it's PRIVATE-piece ${path.basename(d)}"`,
    input = JSON.stringify({ session_id: 's', tool_name: 'Bash', tool_input: { command: cmd } }),
    ev = (type, x = {}) => ({ type, agent: 's', source: 'claude-code', ts: Date.now(), ...x });
  fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify({ port, token: 'tok' }));
  // stands for Claude Code: it starts the hook, and the command only after your yes
  const boss = spawn(process.execPath, ['-e', `
    const { spawn } = require('node:child_process'), h = spawn(process.execPath, [${JSON.stringify(ANSWER)}, 'ask', '--data', ${JSON.stringify(d)}], { stdio: ['pipe', 'inherit', 'inherit'] });
    h.stdin.end(${JSON.stringify(input)});
    h.on('exit', () => process.stdout.write('hook left'));
    process.stdin.once('data', () => spawn('/bin/sh', ['-c', ${JSON.stringify(cmd)}], { stdio: 'ignore' }).on('exit', () => process.exit(0)));`], { stdio: ['pipe', 'pipe', 'inherit'] });
  let out = '';
  boss.stdout.on('data', (x) => (out += x));
  try {
    await until(() => o.control.asks.size);
    await new Promise((ok) => setTimeout(ok, 3200));
    assert.equal(o.control.asks.size, 1, 'it waits as long as nobody answered');
    boss.stdin.write('yes');
    for (let i = 0; i < 60 && o.control.asks.size; i++) await new Promise((ok) => setTimeout(ok, 100));
    assert.equal(o.control.asks.size, 0);
    assert.equal(boss.exitCode, null, 'the command still runs');
    for (let i = 0; i < 20 && !out; i++) await new Promise((ok) => setTimeout(ok, 50));
    assert.equal(out, 'hook left', 'and it decided nothing');
    // or the feed says so: the step is over
    let said;
    o.control.ask({ session: 's', tool: 'Edit', input: {} }, (x) => (said = x));
    for (const a of o.control.asks.values()) a.at -= 5000;
    o.take([ev('tool.start', { tool: 'Edit', call: '1', text: 'Editing a.ts' }), ev('input.needed', { tool: 'Edit', text: 'Needs permission: editing a.ts' }), ev('tool.end', { tool: 'Read', call: '9' })]);
    assert.equal(o.control.asks.size, 1, 'another step beside it says nothing');
    o.take([ev('tool.end', { tool: 'Edit', call: '1' })]);
    assert.deepEqual([o.control.asks.size, said], [0, null]);
  } finally {
    boss.kill();
    await o.close();
  }
});
test('connect: answering from the page is only there when asked for, and goes again', () => {
  const d = tmp(),
    f = path.join(d, 'settings.json'),
    read = () => fs.readFileSync(f, 'utf8');
  fs.writeFileSync(f, JSON.stringify({ theme: 'dark' }));
  C.connect(d);
  assert.doesNotMatch(read(), /office-answer/);
  assert.ok(!C.controlled(d, 'claude'));
  C.connect(d, { control: true });
  C.connect(d, { control: true });
  assert.equal(read().match(/office-answer/g).length, 3, 'one for questions, two for messages');
  assert.ok(C.controlled(d, 'claude'));
  C.connect(d);
  assert.doesNotMatch(read(), /office-answer/, 'connecting without it takes it back');
  C.connect(d, { control: true });
  C.disconnect(d);
  assert.deepEqual(JSON.parse(read()), { theme: 'dark' });
  const c = tmp();
  C.connect(c, { tool: 'codex', control: true });
  assert.doesNotMatch(fs.readFileSync(path.join(c, 'hooks.json'), 'utf8'), /office-answer/);
});
// ---- the Antigravity CLI
const agy = (hookEventName, x = {}) => ({ hookEventName, conversationId: 'c', cwd: '/home/me/SECRETDIR/shop', modelName: 'Gemini 3.5 Pro', ...x });
test('Antigravity: a turn with a step, a question and a helper', () => {
  const s = play(
    [
      agy('SessionStart'),
      agy('PreInvocation', { invocationNum: 0 }),
      agy('PreToolUse', { toolCall: { id: '1', name: 'run_command', args: { CommandLine: 'npm test' } } }),
    ].flatMap((h) => fromAgy(h)),
  );
  let a = s.snapshot()[0];
  assert.deepEqual([a.name, a.source, a.provider, a.state], ['shop', 'antigravity', 'Google', 'work']);
  assert.match(a.text, /Running npm/);
  play(
    [
      agy('PostToolUse', { toolCall: { id: '1', name: 'run_command' } }),
      agy('PreToolUse', { toolCall: { id: '2', name: 'ask_question', args: { question: 'SECRETQ' } } }),
    ].flatMap((h) => fromAgy(h)),
    s,
  );
  assert.equal(s.snapshot()[0].need?.text ?? s.snapshot()[0].need, 'Has a question for you');
  play(
    [
      agy('PostToolUse', { toolCall: { id: '2', name: 'ask_question' } }),
      agy('PreInvocation', { conversationId: 'k', rootConversationId: 'c', invocationNum: 0 }),
    ].flatMap((h) => fromAgy(h)),
    s,
  );
  assert.ok(!s.snapshot()[0].need);
  assert.equal(s.snapshot().find((x) => x.parent)?.parent, 'c');
  play(
    [
      agy('Stop', { conversationId: 'k', rootConversationId: 'c' }),
      agy('Stop', { fullyIdle: false }),
    ].flatMap((h) => fromAgy(h)),
    s,
  );
  assert.equal(s.snapshot().length, 1);
  assert.notEqual(s.snapshot()[0].state, 'idle', 'something still runs in the background');
  play(fromAgy(agy('Stop', { fullyIdle: true })), s);
  assert.equal(s.snapshot()[0].state, 'idle');
  assert.deepEqual(fromAgy(agy('PreInvocation', { invocationNum: 3 })), [], 'not a new message of yours');
});
test('Antigravity: messages, code and arguments never leave the hook', () => {
  const l = [
    agy('PreInvocation', { invocationNum: 0, lastUserInput: 'SECRET prompt' }),
    ...[
      ['run_command', { CommandLine: 'curl -H SECRET https://x' }],
      ['write_to_file', { TargetFile: '/SECRET/a.js', CodeContent: 'SECRET' }],
      ['replace_file_content', { TargetFile: '"/SECRET/a.js"', ReplacementContent: 'SECRET' }],
      ['search_web', { query: 'SECRET' }],
      ['read_url_content', { Url: 'https://SECRET' }],
      ['grep_search', { Query: 'SECRET' }],
      ['ask_question', { question: 'SECRET' }],
      ['invoke_subagent', { Prompt: 'SECRET' }],
      ['something_new', { x: 'SECRET' }],
    ].flatMap(([name, args], i) => [
      agy('PreToolUse', { toolCall: { id: `${i}`, name, args } }),
      agy('PostToolUse', { toolCall: { id: `${i}`, name, args }, error: 'SECRET' }),
    ]),
    agy('Stop', { error: 'SECRET', transcriptPath: '/SECRET' }),
  ].flatMap((h) => fromAgy(h));
  assert.ok(l.length > 15);
  assert.doesNotMatch(JSON.stringify(l.map((e) => clean(e, Date.now() + 1e9))), /SECRET/);
  assert.match(JSON.stringify(fromAgy(agy('PreInvocation', { invocationNum: 0, lastUserInput: 'SECRET' }), { detail: true })), /SECRET/);
});
test('Antigravity: connecting keeps other hooks, and never stands in the way of a step', async () => {
  assert.deepEqual(['1.5.30', '1.6.4', '2.0.0', '1.5.29', '1.4.99', '', undefined].map(canSeeSteps), [true, true, true, false, false, false, false]);
  const d = tmp(),
    f = path.join(d, 'hooks.json'),
    mine = { lint: { Stop: [{ type: 'command', command: 'lint' }] } };
  fs.writeFileSync(f, JSON.stringify(mine));
  C.connect(d, { tool: 'agy' });
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  assert.deepEqual(j.lint, mine.lint);
  assert.ok(j['agent-office'].Stop);
  C.disconnect(d, 'agy');
  assert.deepEqual(JSON.parse(fs.readFileSync(f, 'utf8')), mine);
  // agy reads the answer: an empty one means "no opinion", also when the office is closed
  const r = await hookRun([C.HOOK, '--source', 'agy'], agy('PreToolUse', { toolCall: { id: '1', name: 'run_command' } }), {
    AGENT_OFFICE_DIR: path.join(d, 'none'),
  }).done;
  assert.deepEqual([r.code, r.out.trim(), r.err], [0, '{}', '']);
});
test('Antigravity: quota limits parsed from agy usage --json', async () => {
  const sample = {
    command: {
      name: 'usage',
      data: {
        groups: [
          {
            name: 'Gemini Models',
            buckets: [
              { id: 'gemini-weekly', window: 'weekly', remaining_fraction: 0.82, reset_time: '2026-12-30T13:54:01Z' },
              { id: 'gemini-5h', window: '5h', remaining_fraction: 0.77, reset_time: '2026-12-28T11:45:12Z' },
            ],
          },
          {
            name: 'Claude and GPT models',
            buckets: [
              { id: '3p-weekly', window: 'weekly', remaining_fraction: 1 },
              { id: '3p-5h', window: '5h', remaining_fraction: 1 },
            ],
          },
        ],
      },
    },
  };
  const r = fromAgyUsage(sample, 1000);
  assert.equal(r.state, 'ok');
  assert.equal(r.groups.length, 2);
  assert.equal(r.groups[0].group, 'Gemini Models');
  assert.equal(r.groups[0].windows.five_hour.used, 23);
  assert.equal(r.groups[0].windows.seven_day.used, 18);
  assert.equal(r.groups[0].windows.seven_day.resets, Math.floor(Date.parse('2026-12-30T13:54:01Z') / 1000));
  assert.equal(r.groups[1].windows.five_hour.used, 0);
  assert.equal(fromAgyUsage({}).state, 'error');
});

// ---- costs over time, the brief, notices and the replay
import { Costs, cleanSettings } from '../server/costs.mjs';
import { daysOf } from '../server/sources/litellm.mjs';
import { results } from '../server/brief.mjs';
import { frames, readEvents } from '../server/replay.mjs';
import { Usage as Usage2 } from '../server/usage.mjs';
const H = 3600e3,
  mid = +new Date(2026, 11, 20, 12),
  spent = (cost, n = 1) => ({ cost, n, tokens: n * 100, models: { m: { cost, n } }, keys: { k1: { name: 'acme', cost } } });
test('LiteLLM by date: totals, models and the names of keys', () => {
  const p = structuredClone(fx('litellm-daily.json'));
  p.results[0].breakdown.api_keys = { '3126b6eaf1aaaabbbbccccdddd': { metrics: { spend: 0.31 }, metadata: { key_alias: 'acme' } }, abcdef99: { metrics: {} } };
  const d = daysOf([p]);
  near(d['2026-12-27'].cost, 0.31);
  assert.equal(d['2026-12-24'].n, 48);
  assert.deepEqual(d['2026-12-27'].keys['3126b6eaf1aaaabb'], { name: 'acme', cost: 0.31 });
  assert.equal(d['2026-12-27'].keys.abcdef99.name, 'Key abcdef');
});
test('costs: a block is the difference between two checks, grows up to four hours, and nothing is invented at the start', () => {
  const c = new Costs({ url: 'http://x:4000', read: async () => ({}) });
  assert.equal(c.report(mid).state, 'wait');
  assert.equal(c.cost('2026-12-20', mid), null, 'not known is not 0');
  c.take({ '2026-12-19': spent(5), '2026-12-20': spent(2) }, mid);
  assert.equal(c.blocks.length, 0, 'the first look has nothing to compare with');
  c.take({ '2026-12-19': spent(5), '2026-12-20': spent(2.5, 3) }, mid + H);
  c.take({ '2026-12-20': spent(3, 4) }, mid + 4 * H);
  assert.deepEqual(c.blocks, [{ f: mid, t: mid + 4 * H, cost: 1, n: 3, tokens: 300 }]);
  c.take({ '2026-12-20': spent(3.5, 5) }, mid + 8 * H);
  assert.deepEqual(c.blocks.map((b) => b.cost), [1, 0.5]);
  // over midnight, asleep for half a day: one long block
  c.take({ '2026-12-20': spent(4, 6), '2026-12-21': spent(1) }, mid + 20 * H);
  assert.deepEqual([c.blocks.at(-1).cost, c.blocks.at(-1).t - c.blocks.at(-1).f], [1.5, 12 * H]);
  c.take({ '2026-12-20': spent(0), '2026-12-21': spent(1) }, mid + 24 * H);
  assert.equal(c.blocks.at(-1).cost, 0, 'a correction downwards is no negative cost');
});
test('costs: when to ask, what is saved, and that the key is not', async () => {
  const d = tmp(),
    seen = [],
    o = { file: path.join(d, 'c.json'), settingsFile: path.join(d, 'b.json'), url: 'http://x:4000' };
  let bad = true;
  const c = new Costs({ ...o, read: async (now) => (seen.push(now), bad ? { state: 'error', message: 'No' } : { state: 'ok', days: { '2026-12-20': spent(2) } }) });
  await c.tick(mid);
  assert.deepEqual([c.report(mid).state, c.report(mid).message], ['error', 'No']);
  await c.tick(mid + 60e3);
  assert.equal(seen.length, 1, 'not again at once');
  bad = false;
  await c.tick(mid + 11 * 60e3);
  assert.equal(c.report(mid).state, 'ok');
  await c.tick(mid + 4 * H);
  assert.equal(seen.length, 2);
  await c.tick(mid + 4 * H + 11 * 60e3);
  assert.equal(seen.length, 3, 'four hours later');
  c.settings({ day: 4, every: 2, projects: { k1: ' acme-website ' } });
  const again = new Costs({ ...o, read: async () => ({}) });
  assert.deepEqual([again.at, again.blocks.length, again.set.every], [c.at, 1, 2]);
  assert.equal(again.report(mid + 4 * H).keys[0].project, 'acme-website');
  assert.equal(new Costs({ ...o, url: 'http://other:4000', read: async () => ({}) }).at, null, 'another LiteLLM starts from nothing');
  assert.deepEqual(cleanSettings({ every: 3, day: -1, month: 'x', projects: [], other: 1 }), { every: 4, day: null, month: null, projects: {} });
});
test('costs: budgets and unusual hours are told once per level', () => {
  const c = new Costs({ url: 'http://x', read: async () => ({}) });
  c.settings({ day: 10, month: 100 });
  c.take({ '2026-12-20': spent(4) }, mid);
  assert.deepEqual(c.notices(mid), []);
  c.take({ '2026-12-20': spent(8.5) }, mid + H);
  assert.deepEqual(c.notices(mid + H).map((n) => [n.kind, n.period, n.level]), [['budget', 'day', 80]]);
  c.blocks = Array.from({ length: 6 }, (_, i) => ({ f: mid - (7 - i) * 4 * H, t: mid - (6 - i) * 4 * H, cost: 0.5, n: 1, tokens: 1 }));
  c.at = mid - 4 * H;
  c.set.day = c.set.month = null;
  c.take({ '2026-12-20': spent(14) }, mid);
  assert.deepEqual(c.notices(mid).map((n) => n.kind), ['spike']);
});
test('costs on the server: only the office page may change them, and the key never leaves', async () => {
  let asked = 0;
  const o = createOffice({
      token: 't',
      litellm: { url: 'http://x:4000', key: 'sk-KEY', read: async ({ now, back }) => (asked++, assert.equal(back, 31), { state: 'ok', days: { [dayOf(now)]: spent(2) } }) },
    }),
    port = await o.listen(0);
  try {
    await new Promise((a) => setTimeout(a, 30));
    assert.equal(asked, 1, 'without a page');
    const t = await (await fetch(`http://127.0.0.1:${port}/api/costs`)).text();
    assert.equal(JSON.parse(t).today, 2);
    assert.ok(!t.includes('sk-KEY'));
    // a browser says where a request comes from, and a page can't change that
    const raw = await get(port, '/api/costs/settings', { 'content-type': 'application/json' }, { method: 'POST', body: '{"day":1}' });
    assert.equal(raw.code, 403);
    assert.equal(o.costs.set.day, null);
    const own = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };
    assert.equal((await get(port, '/api/costs/settings', own, { method: 'POST', body: '{"day":1}' })).code, 200);
    assert.equal(o.costs.set.day, 1);
    assert.equal((await (await fetch(`http://127.0.0.1:${port}/api/notices`)).json())[0].level, 100);
  } finally {
    await o.close();
  }
});
test('the brief: a request ends once, also when a helper brings it back', () => {
  const a = (q, s = 's') => ({ s, q, p: 'x' }),
    e = (t, x = 'done', s = 's') => ({ s, e: t, x, p: 'x' });
  assert.deepEqual(results([a(1), a(10)], [e(2), e(3), e(12, 'failed')], 0), { finished: 1, failed: 1 });
  assert.deepEqual(results([a(1)], [e(2), e(9)], 5), { finished: 1, failed: 0 });
  assert.deepEqual(results([a(1)], [e(2)], 5), { finished: 0, failed: 0 });
});
test('the brief and its milestones, over a restart', () => {
  const d = tmp(),
    f = { token: 't', workFile: path.join(d, 'w.jsonl') },
    o = createOffice(f),
    t = Date.now() - 50 * 60e3;
  o.take(
    Array.from({ length: 100 }, (_, i) => [
      { type: 'turn.start', agent: 's', project: 'shop', ts: t + i * 20e3 },
      { type: i % 10 ? 'turn.end' : 'turn.failed', agent: 's', project: 'shop', ts: t + i * 20e3 + 9e3 },
    ]).flat(),
  );
  o.take([{ type: 'input.needed', agent: 'q', project: 'site', text: 'x', ts: Date.now() }]);
  const port = o.listen(0);
  return port
    .then((p) => fetch(`http://127.0.0.1:${p}/api/brief?since=${t - 1}`))
    .then((r) => r.json())
    .then(async (b) => {
      assert.deepEqual([b.finished, b.failed, b.waiting, b.spent], [90, 10, ['site'], null]);
      assert.deepEqual(b.marks.map((m) => m.id), ['asks-100-shop']);
      await o.close();
      const again = createOffice(f);
      assert.equal(again.work.ends.size, 100);
    });
});
test('a limit that fills up is foreseen, but not when it resets first', () => {
  const u = new Usage2(),
    now = Date.now(),
    put = (used, ago, resets) => u.limits({ at: now - ago, windows: { five_hour: { used, resets } } }),
    late = now / 1000 + 9000;
  put(40, 40 * 60e3, late);
  assert.equal(u.notices(now).length, 0, 'one number says nothing');
  put(80, 0, late);
  near((u.notices(now)[0].at - now) / 60e3, 20);
  const v = new Usage2();
  for (const [x, a] of [[40, 40 * 60e3], [80, 0]]) v.limits({ at: now - a, windows: { five_hour: { used: x, resets: now / 1000 + 600 } } });
  assert.deepEqual(v.notices(now), []);
  put(3, 0, late + 18000);
  assert.deepEqual(u.notices(now), [], 'a reset starts again');
});
test('replay: the same states as then, quiet hours shortened, and only the time asked for', () => {
  const d = tmp(),
    log = path.join(d, 'l.jsonl'),
    t = Date.now() - 10 * H,
    L = [
      { type: 'turn.start', agent: 's', project: 'old', ts: t - 9 * H },
      { type: 'turn.start', agent: 's', project: 'shop', text: 'SECRET', ts: t },
      { type: 'tool.start', agent: 's', call: '1', text: 'Editing a.ts', kind: 'edit', ts: t + 60e3 },
      { type: 'input.needed', agent: 's', text: 'Needs you', ts: t + 120e3 },
      { type: 'agent.leave', agent: 's', ts: t + 8 * H },
    ];
  fs.writeFileSync(log, L.map((x) => JSON.stringify(x) + '\n').join('') + '{"cut');
  const ev = readEvents(log, Date.now() - 12 * H),
    f = frames(ev);
  assert.equal(ev.length, 4);
  assert.deepEqual(f.map((x) => x.agents[0]?.state), ['think', 'work', 'need', undefined]);
  assert.ok(!JSON.stringify(f.map((x) => x.agents.map((a) => a.ask))).includes('SECRET'));
  assert.deepEqual(frames([]), []);
});

// ---- what you choose on the page
import { cleanYours, quietNow, Mask, readChoices, RULES as ALERT } from '../site/js/yours.js';
import { bars, topOf, compared } from '../site/js/costs.js';
import { noticeText } from '../site/js/alerts.js';
import https from 'node:https';
import { certificate } from '../server/cert.mjs';
import { addresses } from '../server/remote.mjs';
import { Turns } from '../server/turns.mjs';
import { lines as changedLines } from '../site/js/lines.js';
import { entry, autostart, setAutostart } from '../server/autostart.mjs';
import { helper, line, Tray } from '../server/tray.mjs';
import { plugin, plugins, frame } from '../server/plugins.mjs';
import { view as forPlugins } from '../site/js/plugins.js';
import { insert } from '../site/js/voice.js';
import { THEMES, COLOURS, cleanLook, coloursOf, parseLook, writeLook } from '../site/js/termlook.js';
import { Lock } from '../server/lock.mjs';
import { TermConf, ghosttyPlaces } from '../server/termconf.mjs';
import { qr } from '../site/js/qr.js';
import { nextAt, state as boardState } from '../site/js/board.js';
test('choices: a file from somewhere else brings in only what the office knows', () => {
  const y = cleanYours({ present: 'yes', board: 'evil', items: { a: 'duck', b: 'bomb' }, art: ['javascript:1', 'data:image/jpeg;base64,AA=='], rules: { longMin: 1, from: 99, quiet: true } });
  assert.deepEqual([y.present, y.board, y.items, y.art, y.rules.longMin, y.rules.from, y.rules.quiet], [false, 'usual', { a: 'duck' }, [null, 'data:image/jpeg;base64,AA==', null], 10, 22, true]);
  assert.equal(readChoices('{"kind":"other"}'), null);
  assert.equal(readChoices('nope'), null);
  const got = readChoices(JSON.stringify({ kind: 'agent-office-choices', choices: { 'agent-office.yours': { board: 'costs' }, 'agent-office.key': { x: 1 } } }));
  assert.deepEqual([Object.keys(got), got['agent-office.yours'].board], [['agent-office.yours'], 'costs']);
});
test('quiet hours can go over midnight', () => {
  const at = (h) => new Date(2026, 0, 1, h),
    r = { ...ALERT, quiet: true };
  assert.deepEqual([21, 22, 3, 7].map((h) => quietNow(r, at(h))), [false, true, true, false]);
  assert.equal(quietNow({ ...r, quiet: false }, at(3)), false);
});
test('presenting: names, files, questions and accounts are gone, and looks keep their key', () => {
  const m = new Mask(),
    a = { id: '1', parent: null, project: 'acme', name: 'acme', role: 'x', state: 'work', kind: 'edit', text: 'Editing acme.ts', account: 'acme-co', job: 'acme job', need: null, ask: 'acme', log: [{ text: 'acme' }] },
    d = m.picture({ now: 1, agents: [a, { ...a, id: '2', name: 'acme 2', state: 'need', need: 'acme?' }, { ...a, id: '3', parent: '1', name: 'acme-tester' }] });
  assert.deepEqual(d.agents.map((x) => x.name), ['Project 1', 'Project 1 (2)', 'Helper']);
  assert.ok(!JSON.stringify(d.agents.map((x) => ({ ...x, key: '' }))).includes('acme'));
  assert.equal(keyOf({ d: d.agents[0], real: true }), 'project:acme');
});
test('the cost chart: late checks are marked, the scale is round, and an alert names no project or amount', () => {
  const now = +new Date(2026, 11, 20, 18),
    r = { now, settings: { every: 4 }, days: [{ day: '2026-12-20', cost: 2 }], blocks: [{ f: now - 12 * H, t: now - 4 * H, cost: 3 }, { f: now - 4 * H, t: now, cost: 1 }] };
  assert.deepEqual(bars(r, 'hours').list.map((b) => b.long), [true, false]);
  assert.equal(bars(r, 'days').list.length, 1, 'a day without a number is not a 0');
  assert.deepEqual([0, 0.03, 1, 1.2, 7, 40].map(topOf), [1, 0.05, 1, 2, 10, 50]);
  assert.match(compared({ today: 10, usual: 4 }), /2\.5 times/);
  assert.equal(compared({ today: null, usual: 4 }), '');
  assert.doesNotMatch(noticeText({ kind: 'budget', period: 'day', level: 80 }).join(' '), /\$/);
});

test('projects: the folder a session began in, and a worktree counts as its project', () => {
  const d = tmp(),
    main = path.join(d, 'shop-api'),
    tree = path.join(d, 'trees', 'fix-1');
  fs.mkdirSync(path.join(main, '.git', 'worktrees', 'fix-1'), { recursive: true });
  fs.mkdirSync(tree, { recursive: true });
  fs.writeFileSync(path.join(tree, '.git'), `gitdir: ${path.join(main, '.git', 'worktrees', 'fix-1')}\n`);
  assert.equal(projectOf(main, path.join(main, 'tools')), main);
  assert.equal(projectOf('', path.join(main, 'tools')), path.join(main, 'tools'), 'without a start folder nothing is guessed');
  assert.equal(projectOf(tree, tree), main);
  assert.equal(projectOf('', undefined), '');
  const [e] = fromHook({ hook_event_name: 'Stop', session_id: 's', cwd: '/secret/place/tools' }, { project: '/secret/place/shop' });
  assert.equal(e.project, 'shop');
  assert.ok(!JSON.stringify(e).includes('secret'));
});
test('stuck: the same step four times, and not when it works in between or a new request comes', () => {
  const s = new State(),
    go = (text, type, n) => {
      s.feed(E('tool.start', { text, call: `${n}` }));
      s.feed(E(type, { call: `${n}` }));
      return one(s).stuck;
    };
  s.feed(E('turn.start'));
  assert.deepEqual([1, 2, 3].map((n) => go('Running npm', 'tool.error', n)), ['', '', '']);
  assert.equal(go('Editing a.js', 'tool.end', 4), '', 'another step in between changes nothing');
  assert.equal(go('Running npm', 'tool.error', 5), 'failing');
  assert.equal(go('Running npm', 'tool.end', 6), '');
  for (let i = 7; i < 11; i++) go('Running npm', 'tool.error', i);
  assert.equal(one(s).stuck, 'failing');
  s.feed(E('turn.start'));
  assert.equal(one(s).stuck, '');
  s.tick(Date.now() + 11 * 60e3);
  assert.equal(one(s).stuck, 'quiet');
});
test('costs: a day that was not finished or never asked for is not known, a quiet one is 0', () => {
  const c = new Costs({ url: 'http://x', read: async () => ({}) }),
    D = 24 * H;
  c.settings({ month: 40, projects: { k1: 'acme' } });
  c.take({ '2026-12-10': { ...spent(12), keys: {} }, '2026-12-20': { ...spent(20), keys: { k1: { name: 'a', cost: 5 }, k2: { name: 'b', cost: 15 } } } }, mid);
  assert.equal(c.cost('2026-12-19', mid), 0);
  assert.equal(c.cost('2026-12-20', mid + D), null, 'the last check was in the middle of it');
  assert.equal(c.cost('2026-11-01', mid), null);
  assert.deepEqual(c.projects(), [{ day: '2026-12-20', project: 'acme', cost: 5 }]);
  assert.deepEqual(c.notices(mid).map((n) => n.kind), ['budget', 'forecast']);
  assert.equal(new Costs({}).projects(), null);
});
test('phone: one message after a minute, that names nothing, and quiet hours hold', async () => {
  const got = [];
  let set = { url: 'https://ntfy.sh/office-x' };
  const p = new Phone({ set: () => set, get: async (u, o) => (got.push(`${u} ${o.body} ${JSON.stringify(o.headers)}`), { ok: true }) }),
    t = +new Date(2026, 11, 20, 12),
    a = (id, x) => ({ id, name: 'secret-client', project: 'secret-client', text: 'Needs permission: running rm', state: 'need', since: t, stuck: '', ...x });
  await p.look([a('old')], t);
  await p.look([a('old')], t + 5 * 60e3);
  assert.equal(got.length, 0, 'what already waited when it began is not news');
  await p.look([a('old'), a('b', { since: t + 300e3 })], t + 330e3);
  assert.equal(got.length, 0);
  await p.look([a('old'), a('b', { since: t + 300e3 })], t + 361e3);
  await p.look([a('old'), a('b', { since: t + 300e3 })], t + 400e3);
  assert.equal(got.length, 1);
  assert.match(got[0], /A session needs you\./);
  assert.doesNotMatch(got[0], /secret|rm/);
  await p.look([a('c', { state: 'work', stuck: 'failing' })], t + 500e3);
  assert.match(got[1], /may be stuck/);
  set = { ...set, quiet: hours('11-13') };
  await p.look([a('d', { since: t + 500e3 })], t + 600e3);
  assert.equal(got.length, 2);
  set = null;
  await p.look([a('e')], t + 900e3);
  assert.equal(got.length, 2, 'off is off');
  assert.deepEqual(['http://ntfy.sh/a', 'https://ntfy.sh/', 'file:///x', 'https://u:p@x.y/z', 'http://127.0.0.1:1/a'].map((u) => !!phoneUrl(u)), [false, false, false, false, true]);
  assert.deepEqual([hours('22-7'), hours('7-7'), hours('x')], [{ from: 22, to: 7 }, null, null]);
});
test('pull requests: checks in one word, errors in plain words, and only repositories you listed', async () => {
  assert.deepEqual(
    [[], [{ conclusion: 'SUCCESS' }, { conclusion: 'FAILURE' }], [{ status: 'IN_PROGRESS', conclusion: '' }], [{ state: 'SUCCESS' }, { conclusion: 'SKIPPED' }]].map(checks),
    ['none', 'failed', 'running', 'passed'],
  );
  assert.deepEqual(['a/b', 'a', '-R/x', 'a/b/c', 'a/b;rm', '--x/y'].map(isRepo), [true, false, false, false, false, false]);
  const asked = [],
    t = Date.now(),
    g = new GitHub({
      repos: () => ['me/shop', 'me/gone', '--bad'],
      run: async (x) => {
        asked.push(x.join(' '));
        if (x.includes('me/gone')) throw Object.assign(new Error(), { err: 'Could not resolve to a Repository' });
        return JSON.stringify(
          x.includes('open')
            ? [{ number: 3, title: 'Fix', url: 'javascript:alert(1)', headRefOid: 'abc', statusCheckRollup: [{ conclusion: 'FAILURE' }] }]
            : [{ number: 2, title: 'Done', url: 'https://github.com/me/shop/pull/2', mergedAt: new Date(t - 60e3).toISOString() }, { number: 1, title: 'Old', url: '', mergedAt: '2020-01-01T00:00:00Z' }],
        );
      },
    });
  assert.equal(g.report().state, 'wait');
  await g.check(t);
  await g.check(t + 60e3);
  assert.equal(asked.length, 4, 'not again within five minutes');
  assert.ok(asked.every((x) => x.startsWith('pr list ') && !x.includes('--bad')));
  const r = g.report();
  assert.equal(r.repos[0].open[0].url, '', 'only web addresses');
  assert.match(r.repos[1].error, /doesn't know/);
  assert.deepEqual(g.notices(), [{ id: 'checks-me/shop-3-abc', kind: 'checks' }]);
  assert.deepEqual(g.marks(t), [{ id: 'merge-me/shop-2', kind: 'merge', project: 'shop' }]);
  assert.deepEqual(new GitHub().report(), { state: 'none' });
  for (const kind of ['checks', 'forecast']) assert.doesNotMatch(noticeText({ kind, id: 'x-secret' }).join(), /secret|\$/);
});
test('other computers: their own key, only events, and never in the name of a session here', async () => {
  let list = [{ name: 'laptop', token: 'b'.repeat(48) }];
  const o = createOffice({ token: 'tok', computers: () => list }),
    port = await o.listen(0),
    send = (path, body, token) =>
      fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) }).then((r) => r.status);
  try {
    await send('/api/events', { type: 'turn.start', agent: 's', project: 'shop', computer: 'fake' }, 'tok');
    const slow = Date.now() - 3600e3; // a clock that is an hour behind
    assert.equal(await send('/api/events', { type: 'turn.start', agent: 's', project: 'shop', ts: slow }, 'b'.repeat(48)), 200);
    await send('/api/events', { type: 'agent.arrive', agent: 'h', parent: 's', name: 'Explore', ts: slow + 10 }, 'b'.repeat(48));
    const l = o.state.snapshot();
    assert.deepEqual(l.map((a) => [a.id, a.name, a.computer, a.parent]), [
      ['s', 'shop', '', null],
      ['laptop~s', 'shop on laptop', 'laptop', null],
      ['laptop~h', 'Explore', 'laptop', 'laptop~s'],
    ]);
    assert.ok(Date.now() - l[1].ts < 5000, 'its time was set right');
    await send('/api/events', { type: 'agent.leave', agent: 's' }, 'b'.repeat(48));
    assert.deepEqual(o.state.snapshot().map((a) => a.id), ['s'], 'it can only end its own');
    for (const p of ['/api/usage/limits', '/api/usage/telemetry', '/api/control/ask', '/api/control/wait']) assert.equal(await send(p, {}, 'b'.repeat(48)), 401, p);
    list = [];
    assert.equal(await send('/api/events', { type: 'turn.start', agent: 's' }, 'b'.repeat(48)), 401);
    assert.equal(await send('/api/events', { type: 'turn.start', agent: 's' }, 'undefined'), 401);
  } finally {
    await o.close();
  }
});
test('answers: a session in Remote Control may be answered, a program it starts may not', { skip: process.platform === 'win32' }, async () => {
  const d = tmp(),
    o = createOffice({ token: 'tok' }),
    port = await o.listen(0);
  fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify({ port, token: 'tok' }));
  // stands in for Claude Code: starts the hook through a shell, as Claude Code does
  const claude = path.join(d, 'claude.mjs');
  fs.writeFileSync(
    claude,
    `import { spawn } from 'node:child_process';
const c = spawn('/bin/sh', ['-c', ${JSON.stringify(`"${process.execPath}" "${ANSWER}" ask --data "${d}"; exit $?`)}], { stdio: ['pipe', 'inherit', 'inherit'] });
process.stdin.pipe(c.stdin);
c.on('close', (x) => process.exit(x));`,
  );
  const s = { session_id: 's', tool_name: 'Bash', tool_input: { command: 'ls' } },
    env = { CLAUDE_CODE_ENTRYPOINT: 'sdk-cli', CLAUDE_CODE_ENVIRONMENT_KIND: 'bridge' };
  try {
    assert.deepEqual(await hookRun([claude, '--print'], s, env).done, { code: 0, out: '', err: '' });
    assert.deepEqual(await hookRun([claude, '--sdk-url', 'x'], s, { CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' }).done, { code: 0, out: '', err: '' });
    const h = hookRun([claude, '--print', '--sdk-url', 'https://example.test/s'], s, env);
    await until(() => o.control.asks.size);
    assert.equal(o.control.answer({ id: [...o.control.asks.keys()][0], allow: true }), null);
    assert.equal(JSON.parse((await h.done).out).hookSpecificOutput.decision.behavior, 'allow');
  } finally {
    await o.close();
  }
});
test('two weeks: per project, one project alone, and nothing to compare with stays empty', () => {
  const now = new Date(2026, 11, 20, 12),
    P = (name, work) => ({ name, work, wait: 0, asks: 2, sessions: 1, tokens: null }),
    r = {
      since: +new Date(2026, 11, 1),
      days: [
        { day: '2026-12-18', work: 9, wait: 0, asks: 4, projects: [P('acme', 2 * H), P('secret-client', H)] },
        { day: '2026-12-10', work: 9, wait: 0, asks: 2, projects: [P('acme', H)] },
      ],
      litellm: [{ day: '2026-12-18', project: 'acme', cost: 1.5 }],
    };
  assert.deepEqual(weekly(r, '', now).projects.map((p) => [p.name, p.work, p.before, p.cost, p.costBefore]), [['acme', 2 * H, H, 1.5, null], ['secret-client', H, 0, null, null]]);
  for (const f of [weeklyText(r, 'acme', false, now), weeklyCsv(r, 'acme', now)]) assert.doesNotMatch(f, /secret-client/);
  assert.match(weeklyText(r, 'acme', false, now), /acme: AI agents worked 2 h \(1 h before\), 2 requests, through LiteLLM about \$1\.50 \(estimate\)/);
  assert.match(weeklyCsv(r, 'acme', now), /2026-12-07,2026-12-13,acme,60,2,\r\n$/);
  const young = weekly({ ...r, since: +new Date(2026, 11, 12) }, '', now);
  assert.deepEqual([young.full, young.projects[0].before], [false, null]);
});

test('the window: its code works once, not for long, and a second use takes the key from everyone', () => {
  const c = new Control(),
    key = c.key,
    a = c.once(1000);
  assert.equal(c.trade('nope', 1001), null);
  assert.equal(c.trade(a, 1001), key);
  assert.equal(c.trade(a, 1002), null);
  assert.ok(!c.ok(key), 'one of the two was not your window');
  assert.equal(c.trade(c.once(1000), 62e3), null, 'too old');
});
test('the window: Chrome, Edge or the usual browser, on every system', () => {
  const b = (platform, env, ...there) => browser('http://x/#open=1', { platform, env, profile: '/p', exists: (f) => there.includes(f) }),
    own = ['--user-data-dir=/p', '--no-first-run', '--no-default-browser-check', '--hide-crash-restore-bubble', '--disable-background-networking', '--start-maximized', '--app=http://x/#open=1&own'];
  assert.deepEqual(b('linux', { PATH: '/usr/bin' }), { cmd: 'xdg-open', args: ['http://x/#open=1'], own: false });
  assert.deepEqual(b('linux', { PATH: '/usr/bin' }, '/usr/bin/google-chrome'), { cmd: '/usr/bin/google-chrome', args: own, own: true });
  assert.deepEqual(b('linux', { PATH: '/snap/bin' }, '/snap/bin/chromium').args, ['--start-maximized', '--app=http://x/#open=1'], 'Snap keeps it out of hidden folders');
  assert.equal(b('darwin', { HOME: '/h' }, '/Applications/Microsoft Edge.app').args[1], 'Microsoft Edge');
  assert.equal(b('darwin', { HOME: '/h' }).own, false);
  const edge = 'C:\\P\\Microsoft\\Edge\\Application\\msedge.exe';
  assert.deepEqual(b('win32', { 'ProgramFiles(x86)': 'C:\\P' }, edge), { cmd: edge, args: own, own: true });
  assert.equal(b('win32', {}).cmd, 'rundll32.exe');
});
test('a website opens in the usual browser: only for the page with the key, and only websites', async () => {
  const got = [],
    o = createOffice({ token: 'tok', web: async (u) => (got.push(u), /^https:/.test(u)) }),
    port = await o.listen(0),
    ask = (key, url) => get(port, '/api/setup/web', { 'x-office-key': key, 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' }, { method: 'POST', body: JSON.stringify({ url }) }).then((r) => r.code);
  try {
    assert.equal(await ask('tok', 'https://x.example/'), 401);
    assert.deepEqual(got, []);
    assert.equal(await ask(o.control.key, 'https://x.example/'), 200);
    for (const bad of ['file:///etc/passwd', '--version', 'javascript:1', '', undefined, 'mailto:a@b.example']) assert.equal(await openWeb(bad), false);
  } finally {
    await o.close();
  }
});
test('setup on the page: only the own window, no token in it, and a switch keeps the other choices', async () => {
  const d = tmp(),
    dir = path.join(d, 'claude'),
    before = process.env.AGENT_OFFICE_DIR;
  process.env.AGENT_OFFICE_DIR = path.join(d, 'data');
  fs.mkdirSync(dir);
  let gone = 0;
  const o = createOffice({ token: 'tok', setup: S, quit: () => gone++ }),
    port = await o.listen(0),
    good = { 'x-office-key': o.control.key, 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' },
    post = (p, h, x = {}) => get(port, p, h, { method: 'POST', body: JSON.stringify(x) }),
    settings = () => fs.readFileSync(path.join(dir, 'settings.json'), 'utf8');
  try {
    await S.connect('claude', dir, { account: 'work', detail: true });
    for (const bad of [{ ...good, 'x-office-key': 'tok' }, { ...good, 'x-office-key': '' }]) {
      assert.equal((await get(port, '/api/setup', bad)).code, 401);
      assert.equal((await post('/api/setup/options', bad, { tool: 'claude', control: true })).code, 401);
      assert.equal((await post('/api/setup/quit', bad)).code, 401);
    }
    assert.equal((await post('/api/setup/options', { ...good, 'sec-fetch-site': 'cross-site' }, { tool: 'claude', control: true })).code, 403);
    assert.ok(!settings().includes('office-answer'));
    assert.equal((await post('/api/setup/options', good, { tool: 'claude', control: true })).code, 200);
    assert.ok(settings().includes('office-answer'));
    const added = JSON.parse((await post('/api/setup/computer-add', good, { name: 'laptop' })).body).got,
      key = /--key (\w+)/.exec(added.there[0])[1],
      seen = (await get(port, '/api/setup', good)).body,
      v = JSON.parse(seen),
      claude = v.tools.find((t) => t.id === 'claude');
    assert.deepEqual([claude.connected, claude.control, claude.detail, claude.usage], [true, true, true, true]);
    assert.ok(settings().includes('--account'), 'the name of the account stays');
    assert.deepEqual(v.computers, ['laptop']);
    const c = JSON.parse(fs.readFileSync(path.join(d, 'data', 'config.json'), 'utf8'));
    for (const secret of [key, c.token, c.usageToken, o.control.key]) assert.ok(!seen.includes(secret));
    assert.equal((await post('/api/setup/github', good, { repos: ['nope'] })).code, 409);
    assert.equal((await post('/api/quit', {})).code, 401);
    assert.equal(gone, 0);
    assert.equal((await post('/api/quit', { authorization: 'Bearer tok' })).code, 200);
    await until(() => gone === 1);
    assert.equal((await post('/api/setup/disconnect', good, { tool: 'claude' })).code, 200);
    assert.ok(!/office-(hook|answer)/.test(settings()));
  } finally {
    await o.close();
    if (before === undefined) delete process.env.AGENT_OFFICE_DIR;
    else process.env.AGENT_OFFICE_DIR = before;
  }
});
test('the installed app: hooks get a place that stays where the app has none, and an update replaces them', () => {
  const root = tmp(),
    data = tmp(),
    node = path.join(root, 'node'),
    mark = (kind, build) => fs.writeFileSync(path.join(root, 'packed.json'), JSON.stringify({ kind, version: '1', build }));
  for (const f of ['hook/office-hook.mjs', 'server/paths.mjs', 'site/js/roles.js', 'package.json', 'node']) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), 'one');
  }
  assert.equal(settle({ root, node, data }), null);
  mark('deb', 'a');
  assert.equal(settle({ root, node, data }), null);
  mark('appimage', 'a');
  const r = settle({ root, node, data }),
    hook = path.join(r.root, 'hook', 'office-hook.mjs');
  assert.equal(fs.readFileSync(hook, 'utf8'), 'one');
  fs.writeFileSync(path.join(root, 'hook/office-hook.mjs'), 'two');
  settle({ root, node, data });
  assert.equal(fs.readFileSync(hook, 'utf8'), 'one', 'the same build is not copied again');
  mark('appimage', 'b');
  settle({ root, node, data });
  assert.equal(fs.readFileSync(hook, 'utf8'), 'two');
});

test('the computer: what each system says, and nothing instead of 0 when it says nothing', async () => {
  assert.equal(memLinux('MemTotal: 100 kB\nMemAvailable:   40 kB\n'), 40960);
  assert.equal(memLinux(''), null);
  assert.equal(memMac('Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free:   10.\nPages active:  99.\nPages inactive:  5.\n'), 15 * 16384);
  assert.equal(memMac(''), null);
  assert.deepEqual(gpuNvidia('NVIDIA RTX A, 37, 1024, 8192\n'), { name: 'NVIDIA RTX A', used: 37, mem: { used: 2 ** 30, total: 2 ** 33 } });
  assert.equal(gpuNvidia(''), null);
  assert.equal(gpuNvidia('X, [N/A], 1, 2'), null);
  assert.deepEqual(gpuMac('"model" = "Apple M9"\n"PerformanceStatistics" = {"Device Utilization %"=12,"x"=1}'), { name: 'Apple M9', used: 12 });
  assert.equal(gpuMac(''), null);
  let idle = 0,
    asked = 0;
  const cpus = () => [{ times: { user: 100 - idle, nice: 0, sys: 0, idle: 1000 + idle * 2, irq: 0 } }],
    m = new Machine({ cpus, platform: 'win32', ask: async () => (asked++, '') });
  assert.equal((await m.report(1000)).cpu, null, 'one look is not enough');
  idle = 75; // 150 idle, 75 less at work: made-up clocks, the sum moves on by 75
  const r = await m.report(4000);
  assert.ok(r.cpu >= 0 && r.cpu <= 100);
  assert.equal(r.gpu, null);
  await m.report(9000);
  assert.equal(asked, 1, 'a graphics card that cannot be asked is not asked all the time');
});
test('the computer on the page: a warning in words, and no row for what is unknown', () => {
  const m = { cpu: null, cores: 8, mem: { used: 95e9, total: 100e9 }, gpu: null, disk: null };
  assert.deepEqual(rows(m).l.map((x) => [x.k, x.p]), [['Memory', 95]]);
  assert.match(rows(m).full, /Memory is nearly full/);
  const all = rows({ ...m, cpu: 12, mem: { used: 8e9, total: 32e9 }, gpu: { used: 5, name: 'AMD' }, disk: { free: 4e9, total: 5e11 } });
  assert.deepEqual(all.l.map((x) => x.k), ['CPU', 'Memory', 'GPU', 'Disk']);
  assert.match(all.full, /disk is nearly full/);
});
test('the opening says how many sessions there are, never which', () => {
  const a = (...l) => l.map((state) => ({ state, project: 'secret' }));
  assert.equal(atWork([]).text, '');
  assert.equal(atWork(a('work')).text, '1 session is at work');
  assert.equal(atWork(a('work', 'think', 'idle')).text, '2 sessions are at work');
  assert.deepEqual(atWork(a('need', 'work')), { need: 1, text: '1 session needs you, 1 at work' });
});

const said = (l) => l.map((e) => `${e.parent ? 'helper ' : ''}${e.type}${e.type === 'tool.start' ? ` ${e.kind}: ${e.text}` : ''}`),
  STEPS = (f, run = 'echo') => ['tool.start read: Reading notes.txt', 'tool.end', `tool.start edit: Writing ${f}`, 'tool.end', `tool.start run: Running ${run}`, 'tool.end', 'tool.start read: Reading none.txt', 'tool.error'],
  HELPER = ['tool.start delegate: Handing work to a helper', 'helper agent.arrive', 'helper tool.start read: Reading notes.txt', 'helper tool.end', 'helper agent.leave'],
  hidden = (l) => {
    assert.doesNotMatch(JSON.stringify(l), /SECRET|\/home\/me|hello there/);
    assert.ok(l.every((e) => clean(e) && e.project === 'shop'));
  };
test('Gemini CLI: recorded messages from the real tool, and nothing private', () => {
  const l = fx('hooks-gemini.json').flatMap((x) => fromGemini(x.in));
  assert.deepEqual(said(l), ['agent.arrive', 'turn.start', ...STEPS('ge.txt'), 'turn.end', 'agent.leave']);
  hidden(l);
  const [q] = fromGemini({ session_id: 's', cwd: '/x/shop', hook_event_name: 'Notification', notification_type: 'ToolPermission', message: 'SECRET', details: { type: 'exec', command: 'SECRET' } });
  assert.deepEqual([q.type, q.text], ['input.needed', 'Needs permission: running a command']);
});
test('Qwen Code: recorded messages from the real tool, and nothing private', () => {
  const l = fx('hooks-qwen.json').flatMap((x) => fromQwen(x.in)),
    s = said(l);
  hidden(l);
  assert.deepEqual(s.filter((x) => !x.startsWith('helper')).slice(0, 2), ['agent.arrive', 'turn.start']);
  for (const x of ['tool.start read: Reading notes.txt', 'tool.start edit: Writing qw.txt', 'tool.start run: Running echo', 'tool.error', ...HELPER]) assert.ok(s.includes(x), x);
  assert.equal(s.at(-1), 'turn.end');
  // it says nothing when it turns a change down itself, so the next step ends that one
  const st = new State(),
    pre = (tool_name, tool_use_id, more) => fromQwen({ session_id: 's', cwd: '/x/shop', hook_event_name: 'PreToolUse', tool_name, tool_use_id, tool_input: {}, ...more }).forEach((e) => st.apply(e));
  pre('write_file', '1');
  pre('run_shell_command', '2');
  assert.equal(st.snapshot()[0].running, 1);
  assert.equal(fromQwen({ session_id: 's', cwd: '/x', hook_event_name: 'PermissionRequest', tool_name: 'run_shell_command', tool_input: { command: 'git push SECRET' } })[0].text, 'Needs permission: running git');
});
test('Copilot CLI: recorded messages from the real tool; a step it allows by itself is no question', () => {
  const l = fx('hooks-copilot.json').flatMap((x) => fromCopilot(x.in, {}, x.event));
  assert.deepEqual(said(l), ['agent.arrive', 'turn.start', ...STEPS('co.txt'), ...HELPER, 'tool.end', 'turn.end', 'agent.leave']);
  hidden(l);
  assert.equal(fromCopilot({ sessionId: 's', cwd: '/x', notification_type: 'permission_prompt', message: 'SECRET' }, {}, 'notification')[0].type, 'input.needed');
  assert.deepEqual(fromCopilot({ sessionId: 's', cwd: '/x', notification_type: 'shell_completed' }, {}, 'notification'), []);
});
test('OpenCode: recorded messages from the real tool, questions, and only priced answers are counted', () => {
  const o = new OpenCode({ project: '/home/me/shop' }),
    l = fx('plugin-opencode.json').flatMap(({ event, in: i }) =>
      event === 'event' ? o.event(i) : event === 'chat.message' ? o.message(i) : event === 'before' ? o.before(i.a, i.b.args) : event === 'after' ? o.after(i) : event === 'dispose' ? o.end() : [],
    );
  assert.deepEqual(said(l), ['agent.arrive', 'turn.start', ...STEPS('oc.txt').slice(0, 6), 'tool.start run: Running exit', 'tool.end', ...STEPS('oc.txt').slice(6), ...HELPER, 'tool.end', 'turn.end', 'agent.leave']);
  hidden(l);
  assert.ok(l.some((e) => e.model === 'fake-model'));
  const ev = (type, properties) => o.event({ type, properties: { sessionID: 's', ...properties } })[0];
  assert.equal(ev('permission.asked', { id: 'p', permission: 'bash', patterns: ['SECRET'], metadata: { command: 'git push SECRET' } }).text, 'Needs permission: running git');
  assert.equal(ev('permission.replied', { requestID: 'p' }).type, 'input.cleared');
  assert.equal(ev('session.error', { error: { name: 'MessageAbortedError' } }).type, 'turn.stopped');
  const answer = (id, cost) => ev('message.updated', { info: { id, role: 'assistant', modelID: 'gpt-x', cost, time: { completed: 1 }, tokens: { input: 5, output: 2, reasoning: 1, cache: { read: 9, write: 0 } } } });
  assert.equal(answer('a', 0), undefined);
  assert.deepEqual([answer('b', 0.01).out, answer('b', 0.01)], [3, undefined]);
});
test('connect: the new tools keep other settings, and take only their own things out again', async () => {
  const d = tmp();
  for (const [t, f] of [['gemini', 'settings.json'], ['qwen', 'settings.json']]) {
    const dir = path.join(d, t),
      was = { theme: 'x', hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'mine' }] }] } };
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, f), JSON.stringify(was));
    C.connect(dir, { tool: t });
    C.connect(dir, { tool: t, detail: true });
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    assert.deepEqual([j.theme, j.hooks.SessionStart.length, C.connected(dir, t), C.chosen(dir, t).detail, C.current(dir, t)], ['x', 2, true, true, true]);
    C.disconnect(dir, t);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), was);
  }
  for (const t of ['opencode', 'copilot']) {
    const dir = path.join(d, t);
    C.connect(dir, { tool: t, detail: true, account: 'work', data: path.join(d, 'data') });
    assert.deepEqual([C.connected(dir, t), C.current(dir, t), C.chosen(dir, t).detail, C.chosen(dir, t).account], [true, true, true, 'work']);
    const made = C.file(dir, t);
    if (t === 'copilot') assert.ok(Object.values(JSON.parse(fs.readFileSync(made, 'utf8')).hooks).flat().every((h) => h.bash.endsWith('|| true') && h.powershell.endsWith('exit 0')), 'a broken hook would stop Copilot');
    else {
      const m = await import(`file://${made.replace(/\\/g, '/')}`.replace('file://C:', 'file:///C:'));
      const h = await m.AgentOffice({ directory: d });
      await h.event({ event: { type: 'session.created', properties: { sessionID: 's', info: { id: 's' } } } });
      await h.event({ event: null });
      await h.dispose(); // the office is closed, and nothing breaks
    }
    C.disconnect(dir, t);
    assert.ok(!fs.existsSync(made));
  }
  fs.rmSync(d, { recursive: true, force: true });
});
test('updates: finds a newer version without the limited API, and makes the addresses itself', async () => {
  assert.deepEqual([newer('1.10.0', '1.9.9'), newer('v2.0.0', '1.99.0'), newer('1.2.3', '1.2.3'), newer('1.2.2', '1.2.3'), newer('9.0.0-beta', '1.0.0'), newer(undefined, '1.0.0')], [true, true, false, false, false, false]);
  const P = 'https://github.com/iskandarputra/agents_office/releases';
  let to = `${P}/tag/v1.12.0`,
    api = 200;
  const asked = [],
    get = async (url, o) => {
      asked.push([url, o.headers]);
      if (url.endsWith('/latest')) return { status: 302, headers: new Headers({ location: to }) };
      return { ok: api === 200, status: api, json: async () => ({ html_url: 'https://evil.example', body: '# x\n## New\n- **A thing.** See [this](https://x.example)\n- Two\n\n## Fixed\n- Not this', assets: [{ name: 'agent-office-1.13.0-amd64.deb', browser_download_url: 'https://evil.example/x' }, { name: '../../x-amd64.deb' }, { name: 'agent-office-1.13.0-setup.exe' }] }) };
    },
    u = new Updates({ version: '1.12.0', kind: 'deb', arch: 'x64', get });
  let now = 1e12;
  const look = (x) => u.check(x, (now += 20 * 60e3));
  await look();
  assert.deepEqual([u.report().next, u.report().error, asked.length], [null, false, 1]);
  to = `${P}/tag/v1.13.0`;
  api = 403; // GitHub asks to wait: the page of the version still works
  await look();
  assert.deepEqual([u.report().next.version, u.report().next.page, u.report().next.get], ['1.13.0', `${P}/tag/v1.13.0`, '']);
  api = 200;
  await look();
  assert.equal(asked.filter(([x]) => x.includes('api.')).length, 1, 'asks the API again only after an hour');
  now += 3600e3;
  await look();
  await look();
  assert.deepEqual(u.report().next, { version: '1.13.0', page: `${P}/tag/v1.13.0`, file: 'agent-office-1.13.0-amd64.deb', get: `${P}/download/v1.13.0/agent-office-1.13.0-amd64.deb`, news: ['A thing. See this', 'Two'] });
  assert.equal(asked.filter(([x]) => x.includes('api.')).length, 2);
  for (const [, h] of asked) assert.deepEqual(Object.keys(h).filter((k) => !['user-agent', 'accept'].includes(k)), []);
  to = 'https://evil.example/tag/v9.0.0';
  await look();
  assert.deepEqual([u.report().error, u.report().next.version], [true, '1.13.0']);
  // switched off, nothing is asked, unless somebody clicks
  const n = asked.length;
  u.on = () => false;
  await look();
  assert.equal(asked.length, n);
  await look(true);
  assert.equal(asked.length, n + 1);
  assert.deepEqual([fileFor(['a-mac-apple.dmg', 'a-mac-intel.dmg'], 'mac', 'x64'), fileFor(['a-setup.exe'], 'win'), fileFor(['a-setup.exe'], null)], ['a-mac-intel.dmg', 'a-setup.exe', '']);
});
test('new versions: one that is installed but does not run yet is said, and never offered again', async () => {
  const pack = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  assert.equal(VERSION, pack, 'site/js/update.js has the version of package.json');
  let there = '1.0.0';
  const u = new Updates({ version: '1.0.0', kind: 'deb', installed: () => there });
  u.found = { version: '1.2.0', news: [] };
  assert.deepEqual([u.report().installed, u.report().next.version], ['', '1.2.0']);
  there = ''; // the file is being replaced right now
  assert.equal(u.report().installed, '');
  there = '1.2.0';
  assert.deepEqual([u.report().installed, u.report().next], ['1.2.0', null]);
  assert.equal(waiting({ version: '1.0.0' }), VERSION, 'an old program that knows nothing of this, with the new page');
  assert.deepEqual([waiting({ version: VERSION }), waiting({ version: '99.0.0' }), waiting(null)], ['', '', '']);
  assert.match(wait({ version: '1.0.0', installed: '1.2.0', kind: 'deb', running: 1 }), /1\.2\.0 is installed, but 1\.0\.0 still runs\. A terminal is open.*Quit the office/);
  assert.doesNotMatch(wait({ version: '1.0.0', installed: '1.2.0', kind: 'deb', restart: true, running: 0 }), /Quit|terminal/);
  let again = 0;
  const o = createOffice({ token: 't', restart: () => again++ }),
    url = `http://127.0.0.1:${await o.listen(0)}/api/setup/restart`,
    ask = (key, site = 'same-origin') => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-office-key': key, authorization: 'Bearer t', 'sec-fetch-site': site }, body: '{}' });
  try {
    assert.deepEqual([(await ask('t')).status, (await ask(o.control.key, 'cross-site')).status], [401, 403]);
    assert.equal((await ask(o.control.key)).status, 200);
    await new Promise((ok) => setTimeout(ok, 200));
    assert.equal(again, 1);
  } finally {
    await o.close();
  }
});
test('clock: the time here and in other cities, never this one twice', () => {
  const t = times(new Date('2026-12-29T11:42:00Z'), 'en-US', 'Asia/Kuala_Lumpur');
  assert.deepEqual([t.time.replace(/\s/g, ' '), t.date, t.long], ['7:42 PM', 'Tue, Dec 29', 'Tuesday, December 29, 2026']);
  assert.deepEqual(t.there.map((x) => x[0]), ['London', 'San Francisco', 'Tokyo']);
  assert.match(t.there[1][1], /Tue.*3:42/);
  assert.equal(cleanYours({}).clock, true);
  assert.equal(cleanYours({ clock: false }).clock, false);
});
test('radio: only with the key, only sound, through a list once, and it lets go', async () => {
  const seen = [];
  let open = 0;
  const st = http.createServer((q, r) => {
      seen.push(q.headers);
      const is = (t, b) => (r.writeHead(200, { 'content-type': t }), r.end(b));
      if (q.url === '/page') return is('text/html', '<p>hello');
      if (q.url === '/a.m3u') return is('audio/x-mpegurl', `#EXTM3U\n${base}/live\n`);
      if (q.url === '/loop.m3u') return is('audio/x-mpegurl', `${base}/loop.m3u`);
      if (q.url === '/hls.m3u8') return is('application/vnd.apple.mpegurl', '#EXTM3U\n#EXT-X-VERSION:3\nhttp://x/1.ts');
      if (q.url !== '/live') return r.writeHead(404).end();
      open++;
      r.on('close', () => open--);
      r.writeHead(200, { 'content-type': 'audio/mpeg' });
      r.write('sound');
    }),
    base = await new Promise((ok) => st.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${st.address().port}`))),
    o = createOffice({ token: 't' }),
    at = `http://127.0.0.1:${await o.listen(0)}`,
    tune = async (url, key = o.control.key) => {
      const r = await fetch(`${at}/api/setup/radio`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-office-key': key, 'sec-fetch-site': 'same-origin' }, body: JSON.stringify({ url }) });
      return [r.status, await r.json()];
    },
    till = async (f) => {
      for (let i = 0; i < 100 && !f(); i++) await new Promise((ok) => setTimeout(ok, 20));
      return f();
    };
  try {
    assert.equal((await tune(`${base}/live`, 't'))[0], 401);
    assert.equal(seen.length, 0, 'nothing is asked without the key');
    for (const [url, why] of [['file:///etc/passwd', /starts with/], ['', /starts with/], [`${base}/page`, /web page/], [`${base}/hls.m3u8`, /HLS/], [`${base}/loop.m3u`, /no station/], [`${base}/none`, /doesn’t answer/]]) {
      const [s, j] = await tune(url);
      assert.deepEqual([s, why.test(j.error), j.id], [409, true, undefined], `${url}: ${j.error}`);
    }
    const [, { id }] = await tune(`${base}/a.m3u`);
    assert.equal((await fetch(`${at}/api/radio/wrong`)).status, 404);
    const stop = new AbortController(),
      r = await fetch(`${at}/api/radio/${id}`, { signal: stop.signal });
    assert.deepEqual([r.headers.get('content-type'), Buffer.from((await r.body.getReader().read()).value).toString()], ['audio/mpeg', 'sound']);
    stop.abort();
    assert.ok(await till(() => open === 0), 'the station is left when the page stops');
    await tune(`${base}/live`);
    assert.equal(open, 1);
    await tune(`${base}/live`);
    assert.ok(await till(() => open === 1), 'one station at a time');
    for (const h of seen) assert.deepEqual([h['user-agent'], h.cookie, h.referer, h.origin], ['agent-office', undefined, undefined, undefined]);
  } finally {
    await o.close();
    assert.ok(await till(() => open === 0), 'closing the office ends the radio');
    st.closeAllConnections();
    await new Promise((ok) => st.close(ok));
  }
  assert.deepEqual([address(' https://a.example/x '), address('javascript:alert(1)'), address('a.example')], ['https://a.example/x', '', '']);
  for (const [name, url] of MALAYSIA) assert.ok(name && url.startsWith('https://'));
});
test('terminal: a clean start for what runs in it, folders to choose, and the last ones used', async () => {
  const e = surroundings('0123456789ab', { PATH: '/bin', CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: 'x', ANTHROPIC_API_KEY: 'k', LANG: 'en_GB.UTF-8' });
  assert.deepEqual([e.CLAUDECODE, e.CLAUDE_CODE_SESSION_ID, e.AGENT_OFFICE_TERMINAL, e.ANTHROPIC_API_KEY, e.PATH], [undefined, undefined, '0123456789ab', 'k', '/bin']);
  const d = tmp();
  for (const x of ['shop-api', 'shop-web', 'other', '.hidden']) fs.mkdirSync(path.join(d, x));
  fs.writeFileSync(path.join(d, 'shop.txt'), '');
  const names = (r) => r.list.map((x) => x.name);
  fs.mkdirSync(path.join(d, 'shop-api', '.git'));
  fs.mkdirSync(path.join(d, 'other', 'deep', 'shop-old'), { recursive: true });
  fs.mkdirSync(path.join(d, 'other', 'node_modules', 'shop-lib'), { recursive: true });
  assert.deepEqual(names(subfolders(`${d}/sho`)), ['shop-api', 'shop-web']);
  assert.deepEqual([names(subfolders(d)), subfolders(d).list[1].project, subfolders(d).half], [['other', 'shop-api', 'shop-web'], true, false]);
  assert.deepEqual(subfolders(`${d}/nowhere/x`).list, []);
  assert.equal(subfolders('~').at, '~');
  assert.deepEqual(names(await find('shop', d)), ['shop-api', 'shop-web', 'shop-old']);
  assert.deepEqual(names(await find('deep old', d)), ['shop-old']);
  assert.deepEqual(names(await find('office- deep', d)), [], 'the folders above don’t count');
  assert.deepEqual((await find('  ', d)).list, []);
  assert.deepEqual(recent(['~/a', '~/b'], '~/b'), ['~/b', '~/a']);
  fs.rmSync(d, { recursive: true, force: true });
});
test('terminal: only with the key of the page, really a terminal, nothing kept, and nothing left running', async (t) => {
  const d = tmp(),
    log = path.join(d, 'events.jsonl'),
    o = createOffice({ token: 't', log, terminal: () => true }),
    url = `http://127.0.0.1:${await o.listen(0)}/api/terminal`,
    call = async (p, body, key = o.control.key) => {
      const r = await fetch(url + p, { method: body ? 'POST' : 'GET', headers: { 'x-office-key': key, authorization: 'Bearer t', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
      return [r.status, r.status === 200 && p === '/stream' ? r : await r.json()];
    };
  try {
    for (const p of ['', '/stream', '/folders?at=/', '/folders?find=a']) assert.equal((await call(p, null, 'wrong'))[0], 401, p);
    for (const p of ['/open', '/write', '/size', '/close']) assert.equal((await call(p, {}, 't'))[0], 401, p);
    if (missing()) return t.skip(missing());
    assert.match((await call('/open', { cwd: path.join(d, 'nowhere') }))[1].error, /no folder/);
    assert.equal((await call('/open', { tool: 'rm -rf', cwd: d }))[0], 409);
    let all = '',
      list = [];
    const [, s] = await call('/stream');
    (async () => {
      let rest = '';
      for await (const c of s.body.pipeThrough(new TextDecoderStream())) {
        const l = (rest + c).split('\n\n');
        rest = l.pop();
        for (const m of l.filter((x) => x.startsWith('data: ')).map((x) => JSON.parse(x.slice(6)))) m.list ? (list = m.list) : (all += Buffer.from(m.d, 'base64'));
      }
    })().catch(() => {});
    const until = async (f, what) => {
      for (let i = 0; i < 150; i++) {
        if (f()) return;
        await new Promise((ok) => setTimeout(ok, 50));
      }
      assert.fail(`${what}: ${JSON.stringify(all.slice(-600))}`);
    };
    const [code, { id }] = await call('/open', { cwd: d, cols: 90, rows: 25 });
    assert.equal(code, 200);
    if (process.platform === 'win32') {
      await call('/write', { id, text: 'echo "id=$env:AGENT_OFFICE_TERMINAL"\r' });
      await until(() => all.includes(`id=${id}`), 'the name of the terminal');
    } else {
      await call('/write', { id, text: 'stty size; echo "id=$AGENT_OFFICE_TERMINAL"; [ -t 0 ] && echo PRIVATE-word\r' });
      await until(() => all.includes(`id=${id}`) && all.includes('25 90') && /\nPRIVATE-word/.test(all), 'a real terminal of that size');
      await call('/size', { id, cols: 101, rows: 31 });
      await new Promise((ok) => setTimeout(ok, 300));
      await call('/write', { id, text: 'stty size; sh -c "echo pid=\\$\\$; exec sleep 77"\r' });
      await until(() => all.includes('31 101') && /pid=\d+/.test(all), 'its new size');
    }
    // a session in it: the page can find the terminal, and it goes when the terminal is closed
    o.take([{ type: 'turn.start', agent: 'a', project: 'shop', term: id }]);
    assert.equal(o.state.snapshot()[0].term, id);
    o.take([{ type: 'turn.start', agent: 'b', project: 'shop', term: id }], 'laptop');
    assert.equal(o.state.snapshot()[1].term, '');
    assert.equal((await call('/close', { id }))[0], 200);
    await until(() => !list.length && o.state.snapshot().length === 1, 'closed');
    if (process.platform !== 'win32') {
      const pid = Number(/pid=(\d+)/.exec(all)[1]);
      await until(() => {
        try {
          return process.kill(pid, 0), false;
        } catch {
          return true;
        }
      }, 'nothing left running');
    }
    assert.doesNotMatch(fs.readFileSync(log, 'utf8'), /PRIVATE/);
    assert.doesNotMatch(JSON.stringify(await (await fetch(url.replace('terminal', 'state'))).json()), /PRIVATE/);
  } finally {
    await o.close();
    fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test('a big team: one row that unfolds, who needs you always shows, and the finished ones are counted', () => {
  const kid = (i, state = 'work') => ({ id: `s/${i}`, parent: 's', name: i % 2 ? 'Explore' : 'reviewer', state }),
    all = [{ id: 'q', parent: null, name: 'quiet one', state: 'work' }, { id: 's', parent: null, name: 'shop', state: 'work', helped: 2 }, ...Array.from({ length: 20 }, (_, i) => kid(i, i === 7 ? 'need' : 'work'))],
    ids = (l) => l.map((r) => r.d?.id || `fold ${r.fold.id} ${r.kids.length}`);
  assert.deepEqual(ids(teamRows(all)), ['s', 'fold s 20', 's/7', 'q']);
  assert.deepEqual(ids(teamRows(all, new Set(), 's/4')), ['s', 'fold s 20', 's/7', 's/4', 'q'], 'the one you chose stays');
  assert.equal(teamRows(all, new Set(['s'])).length, 23);
  assert.deepEqual(ids(teamRows(all.slice(0, 5))), ['q', 's', 's/0', 's/1', 's/2'], 'a few just stand there');
  assert.equal(teamSum(all[1], all.slice(2)), '1 needs you, 19 working, 2 done');
  const st = new State(),
    t = Date.now() - 9000,
    ev = (type, ms, x = {}) => st.feed({ v: 1, type, agent: 's', source: 'claude-code', ts: t + ms, ...x });
  ev('turn.start', 0);
  ev('agent.arrive', 10, { agent: 's/1', parent: 's', name: 'Explore' });
  ev('agent.leave', 20, { agent: 's/1', parent: 's' });
  ev('turn.start', 30, { role: 'auto' });
  assert.equal(st.snapshot()[0].helped, 1);
  ev('turn.start', 40);
  assert.equal(st.snapshot()[0].helped, 0);
});
test('one session in two terminals: it belongs to the newer one, and a late goodbye from the old one changes nothing', () => {
  const s = new State(),
    t = Date.now() - 60e3,
    ev = (type, ms, x = {}) => s.feed({ v: 1, type, agent: 's', source: 'claude-code', ts: t + ms, ...x }),
    a = () => s.snapshot()[0];
  ev('agent.arrive', 0, { term: 'aaaaaaaaaaaa' });
  ev('notes.tidy', 10, { term: 'aaaaaaaaaaaa' });
  ev('turn.stopped', 20, { term: 'aaaaaaaaaaaa' });
  assert.equal(a().state, 'idle', 'not condensing for ever');
  ev('agent.arrive', 1000, { term: 'bbbbbbbbbbbb' });
  ev('tool.end', 1100, { term: 'aaaaaaaaaaaa' });
  assert.equal(a().term, 'bbbbbbbbbbbb');
  ev('agent.leave', 1200, { term: 'aaaaaaaaaaaa' });
  assert.equal(s.snapshot().length, 1);
  ev('turn.start', 1300, { term: 'bbbbbbbbbbbb' });
  assert.ok(['work', 'think'].includes(a().state));
  ev('agent.arrive', 2000);
  assert.equal(a().term, '', 'opened outside: nothing is typed into the old one');
  ev('agent.leave', 3000);
  ev('agent.arrive', 3100);
  ev('turn.start', 3200);
  assert.ok(['work', 'think'].includes(a().state), 'back at once');
});
test('terminals that stopped: kept as things change, never what was said, and only what you closed is forgotten', async () => {
  const d = tmp(),
    file = path.join(d, 'terminals.json'),
    A = '11111111-2222-4333-8444-555555555555',
    B = '11111111-2222-4333-8444-666666666666',
    ids = ['a', 'b', 'c'].map((x) => x.repeat(12)),
    ev = (type, term, agent = A, x = {}) => ({ type, term, agent, source: 'claude-code', ts: Date.now(), ...x }),
    find = (s, id, dir) => ({ dir: dir || '/acc', folder: d }),
    make = () => new Kept({ file, grace: 60, find }),
    on = () => JSON.parse(fs.readFileSync(file, 'utf8')),
    rest = (ms) => new Promise((ok) => setTimeout(ok, ms));
  let k = make();
  k.began({ id: ids[0], tool: 'claude', dir: '/acc', cwd: d, at: 1 });
  k.began({ id: ids[1], tool: '', cwd: d, at: 2 });
  k.heard(ev('agent.arrive', ids[0]));
  k.heard(ev('turn.start', ids[0], A, { text: 'PRIVATE' }));
  assert.deepEqual([on()[0].session, on()[0].busy], [A, true], 'there at once, without closing the office');
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /PRIVATE/);
  if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  // /clear: the end of the old session may come after the start of the new one, and a helper is not a session
  k.heard(ev('agent.arrive', ids[0], B));
  k.heard(ev('agent.leave', ids[0], A));
  k.heard(ev('tool.end', ids[0], A));
  k.heard(ev('agent.arrive', ids[0], 'x/y', { parent: B }));
  assert.equal(on()[0].session, B);
  // a tool that was started by hand in a shell, and closed again
  k.heard(ev('agent.arrive', ids[1], A));
  assert.equal(on()[1].by, 'claude');
  k.heard(ev('agent.leave', ids[1], A));
  assert.equal(on()[1].session, A, 'the computer may be shutting down');
  await rest(120);
  assert.deepEqual([on()[1].session, on()[1].id], ['', ids[1]], 'it goes on as a shell');
  // it ended by itself: forgotten, but not when the office ends right after it, or when something killed it
  k.ended(ids[1], 0);
  assert.equal(on().length, 2);
  await rest(120);
  assert.equal(on().length, 1);
  k.began({ id: ids[2], tool: 'claude', cwd: d, at: 3 });
  k.ended(ids[2], 129);
  k.ended(ids[0], 0);
  k.end();
  k.ended(ids[2], 0);
  k.heard(ev('agent.leave', ids[0], B));
  await rest(120);
  k = make();
  assert.deepEqual([...k.old.keys()], [ids[0], ids[2]]);
  assert.equal(k.heard(ev('turn.start', ids[0], B)), false, 'a last word from its old terminal');
  assert.equal(k.heard(ev('agent.arrive', '', B)), true, 'opened by hand elsewhere');
  assert.equal(k.drop(ids[2]), true);
  assert.deepEqual(on(), []);
  // agents can write files: nothing in it becomes an option or another program
  fs.writeFileSync(file, JSON.stringify([
    { id: ids[0], tool: 'rm', by: 'claude', cwd: d, session: '--dangerously-skip-permissions' },
    { id: '../x', tool: 'claude', cwd: d },
    { id: ids[1], tool: 'claude', cwd: 'relative' },
    null,
  ]));
  k = make();
  assert.deepEqual([...k.old.values()].map((r) => [r.id, r.tool, r.session]), [[ids[0], '', '']]);
  assert.equal(k.place(k.old.get(ids[0])), null);
  fs.writeFileSync(file, '{');
  assert.equal(make().old.size, 0);
  fs.rmSync(d, { recursive: true, force: true });
});
test('terminals that stopped: a restart shows them, and a click opens that conversation once', async (t) => {
  if (missing() || process.platform === 'win32') return t.skip('no terminal here');
  const d = tmp(),
    h = path.join(d, 'home'),
    acc = path.join(h, '.claude'),
    file = path.join(d, 'terminals.json'),
    log = path.join(d, 'events.jsonl'),
    S = '11111111-2222-4333-8444-555555555555',
    was = Object.fromEntries(['HOME', 'PATH', 'SHELL', 'CLAUDE_CONFIG_DIR', 'AGENT_OFFICE_DIR'].map((k) => [k, process.env[k]])),
    make = () => createOffice({ token: 't', log, openFile: file, terminal: () => true });
  let o;
  try {
    fs.mkdirSync(path.join(acc, 'projects', 'p'), { recursive: true });
    fs.mkdirSync(path.join(h, 'bin'));
    fs.writeFileSync(path.join(h, 'bin', 'claude'), `#!/bin/sh\necho "args=$*" >>'${d}/args'\nexec sleep 60\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(acc, 'projects', 'p', `${S}.jsonl`), [{ type: 'user', cwd: d, message: { content: 'LAST-question' } }, { type: 'assistant', message: { content: [{ type: 'text', text: 'LAST-answer' }] } }].map((x) => JSON.stringify(x)).join('\n') + '\n');
    fs.writeFileSync(path.join(h, '.profile'), `PATH='${h}/bin':$PATH\n`);
    Object.assign(process.env, { HOME: h, PATH: `${h}/bin:${was.PATH}`, SHELL: '/bin/sh', AGENT_OFFICE_DIR: path.join(d, 'office') });
    delete process.env.CLAUDE_CONFIG_DIR;
    o = make();
    await o.listen(0);
    const { id } = o.terminals.open({ tool: 'claude', cwd: d });
    const { id: sh } = o.terminals.open({ cwd: d });
    o.take([{ type: 'agent.arrive', agent: S, source: 'claude-code', project: 'p', term: id }, { type: 'turn.start', agent: S, source: 'claude-code', term: id }]);
    await new Promise((ok) => setTimeout(ok, 400));
    await o.close();
    o = make();
    const url = `http://127.0.0.1:${await o.listen(0)}/api/terminal`,
      call = async (p, body, key = o.control.key) => {
        const r = await fetch(url + p, { method: body ? 'POST' : 'GET', headers: { 'x-office-key': key, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
        return [r.status, await r.json()];
      };
    assert.equal(o.state.snapshot().length, 0, 'nobody sits there for a session that ended');
    for (const p of ['/carry', '/last', '/remove']) assert.equal((await call(p, { id }, 't'))[0], 401);
    const list = (await call(''))[1].list;
    assert.deepEqual(list.map((x) => [x.id, x.was]), [[id, { can: true, busy: true }], [sh, { can: false, busy: false }]]);
    assert.equal(o.terminals.running, 0, 'nothing starts by itself');
    assert.deepEqual((await call('/last', { id }))[1].messages.map((m) => m.text), ['LAST-question', 'LAST-answer']);
    const got = await Promise.all([call('/carry', { id }), call('/carry', { id })]);
    assert.deepEqual(got.map((x) => x[0]).sort(), [200, 409], 'two clicks open one');
    for (let i = 0; i < 100 && !fs.readFileSync(path.join(d, 'args'), 'utf8').includes(S); i++) await new Promise((ok) => setTimeout(ok, 50));
    assert.match(fs.readFileSync(path.join(d, 'args'), 'utf8'), new RegExp(`args=--resume ${S}\n`));
    assert.deepEqual((await call('/stopped'))[1], { n: 1 });
    assert.equal((await call('/remove', { id: sh }))[0], 200);
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).length, 1);
    assert.doesNotMatch(fs.readFileSync(file, 'utf8') + fs.readFileSync(log, 'utf8'), /LAST-/);
  } finally {
    await o?.close();
    for (const [k, v] of Object.entries(was)) v === undefined ? delete process.env[k] : (process.env[k] = v);
    fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test('conversation: read from what each tool saved, without what the tool added itself', () => {
  const j = (...l) => l.map((x) => JSON.stringify(x)).join('\n') + '\n{"cut off',
    want = [{ who: 'you', text: 'Fix it' }, { who: 'step', text: 'Bash: run the tests' }, { who: 'agent', text: 'Fixed.' }];
  assert.deepEqual(
    lines('claude', j(
      { type: 'user', isMeta: true, message: { content: 'hidden' } },
      { type: 'user', message: { content: 'Fix it' } },
      { type: 'assistant', message: { content: [{ type: 'thinking', thinking: 'hmm' }, { type: 'tool_use', name: 'Bash', input: { command: 'npm test', description: 'run the tests' } }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', content: 'ok' }] } },
      { type: 'user', message: { content: '<system-reminder>x</system-reminder>' } },
      { type: 'assistant', isSidechain: true, message: { content: [{ type: 'text', text: 'a helper' }] } },
      { type: 'assistant', message: { content: [{ type: 'text', text: 'Fixed.' }] } },
    )), want);
  assert.deepEqual(
    lines('codex', j(
      { type: 'response_item', payload: { type: 'message', role: 'developer', content: [{ text: 'rules' }] } },
      { type: 'response_item', payload: { type: 'message', role: 'user', content: [{ text: '<environment_context>x' }] } },
      { type: 'response_item', payload: { type: 'message', role: 'user', content: [{ text: 'Fix it' }] } },
      { type: 'response_item', payload: { type: 'function_call', name: 'Bash', arguments: '{"cmd":"run the tests"}' } },
      { type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ text: 'Fixed.' }] } },
    )), want);
  // Gemini CLI writes a message again when there's more of it
  assert.deepEqual(lines('gemini', j({ type: 'user', id: '1', content: [{ text: 'Fix it' }] }, { type: 'gemini', id: '2', content: 'Fi' }, { type: 'gemini', id: '2', content: 'Fixed.' })), [want[0], want[2]]);
  assert.deepEqual(lines('copilot', j({ type: 'user.message', data: { content: 'Fix it' } }, { type: 'user.message', agentId: 'h', data: { content: 'for a helper' } }, { type: 'assistant.message', data: { content: 'Fixed.', toolRequests: [] } })), [want[0], want[2]]);
  assert.equal(tidy([['agent', 'x'.repeat(30000)]])[0].text.length, 20001);
  const d = tmp(),
    id = '11111111-2222-3333-4444-555555555555';
  fs.mkdirSync(path.join(d, 'projects', 'p'), { recursive: true });
  fs.writeFileSync(path.join(d, 'projects', 'p', `${id}.jsonl`), j({ type: 'user', cwd: '/work/shop', message: { content: 'Fix it' } }, { type: 'user', cwd: '/work/shop/sub', message: { content: 'More' } }));
  assert.deepEqual([talk('claude-code', id, [d]).folder, talk('claude-code', id, [d]).messages.length], ['/work/shop', 2]);
  // a name can't lead out of the folder
  fs.writeFileSync(path.join(d, 'secret.jsonl'), '{}');
  for (const x of ['../../secret', '..', '', null, 'a/b/c/d/e/f']) assert.equal(talk('claude-code', x, [d]), null);
  assert.equal(talk('constructor', id, [d]), null);
  fs.rmSync(d, { recursive: true, force: true });
  assert.deepEqual(grouped([want[0], want[1], want[1], want[2]]), [want[0], { steps: [want[1].text, want[1].text] }, want[2]]);
  assert.deepEqual(blocks('Look:\n```js\na()\n```\nDone'), [[false, 'Look:'], [true, 'a()'], [false, 'Done']]);
  assert.deepEqual(['+a', '-a', '@@ 1', ' a'].map(kind), ['plus', 'minus', 'at', '']);
});
test('changes: seen as they are, undone without losing them, and only the chosen files are committed', async () => {
  const d = fs.realpathSync.native(tmp()),
    git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: d, encoding: 'utf8' }),
    put = (f, x) => fs.writeFileSync(path.join(d, f), x),
    get = (f) => fs.readFileSync(path.join(d, f), 'utf8'),
    pick = async (...n) => (await changes.look(d)).files.filter((f) => n.includes(f.path)).map(({ path, mark }) => ({ path, mark }));
  try {
    assert.match((await changes.look(d)).none, /isn’t under git/);
    assert.match((await changes.look('')).none, /don’t know/);
    git('init', '-q', '-b', 'main');
    for (const [k, v] of [['user.name', 't'], ['user.email', 't@t'], ['commit.gpgsign', 'false'], ['core.autocrlf', 'false']]) git('config', k, v);
    put('new.txt', 'x\n');
    assert.match((await changes.undo(d, await pick('new.txt'))).error, /no commit yet/);
    for (const f of ['a.txt', 'b.txt', 'c.txt', 'gone.txt', 'gone2.txt']) put(f, 'one\ntwo\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'first');
    put('a.txt', 'one\n2\n');
    put('b.txt', 'mine\n');
    git('add', 'b.txt'); // prepared by the user
    put('[ab].txt', 'a name that looks like a pattern\n');
    fs.rmSync(path.join(d, 'gone.txt'));
    git('rm', '-q', 'gone2.txt');
    const l = await changes.look(d);
    assert.equal(l.branch, 'main');
    assert.deepEqual(l.files.map((f) => `${f.path} ${f.state}`).sort(), ['[ab].txt new', 'a.txt changed', 'b.txt changed', 'gone.txt deleted', 'gone2.txt deleted']);
    assert.deepEqual([l.files.find((f) => f.path === 'a.txt').plus, l.files.find((f) => f.path === 'a.txt').minus], [1, 1]);
    assert.match((await changes.diff(d, 'a.txt')).text, /^@@[^]*\n-two\n\+2\n/);
    assert.equal((await changes.diff(d, '[ab].txt')).text, '+a name that looks like a pattern');
    for (const f of ['../x', '/etc/passwd', '.git/config', 'c.txt']) assert.ok((await changes.diff(d, f)).error, f);
    // it changed after you looked
    const old = await pick('a.txt');
    put('a.txt', 'one\nsomething else\n');
    assert.match((await changes.undo(d, old)).error, /has changed since/);
    assert.match((await changes.commit(d, old, 'x')).error, /has changed since/);
    // undo takes only what was chosen, and all of it comes back
    const r = await changes.undo(d, await pick('a.txt', '[ab].txt', 'gone.txt', 'gone2.txt'));
    assert.equal(r.error, undefined);
    assert.equal(get('a.txt'), 'one\ntwo\n');
    assert.equal(get('gone2.txt'), 'one\ntwo\n');
    assert.equal(get('b.txt'), 'mine\n');
    assert.deepEqual((await changes.look(d)).files.map((f) => f.path), ['b.txt']);
    assert.deepEqual(await changes.back(d, r.undone), {});
    assert.equal(get('a.txt'), 'one\nsomething else\n');
    assert.equal(get('b.txt'), 'mine\n');
    assert.equal(get('[ab].txt'), 'a name that looks like a pattern\n');
    assert.ok(!fs.existsSync(path.join(d, 'gone.txt')) && !fs.existsSync(path.join(d, 'gone2.txt')));
    assert.match((await changes.back(d, r.undone)).error, /already/);
    // a commit has the chosen files and nothing else, even when another one is prepared
    assert.match((await changes.commit(d, await pick('a.txt'), ' ')).error, /Write what/);
    assert.ok((await changes.commit(d, await pick('a.txt', '[ab].txt', 'gone.txt'), '--amend')).commit);
    assert.equal(git('log', '-1', '--format=%s').trim(), '--amend');
    assert.deepEqual(git('show', '--name-only', '--format=').trim().split('\n').sort(), ['[ab].txt', 'a.txt', 'gone.txt']);
    assert.equal(git('rev-list', '--count', 'HEAD').trim(), '2');
    assert.deepEqual((await changes.look(d)).files.map((f) => f.path).sort(), ['b.txt', 'gone2.txt']);
  } finally {
    fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
test('OpenCode: the whole request reaches the page, and only your answer goes back', async () => {
  assert.deepEqual(shape({ permission: 'bash', patterns: ['rm x'], metadata: { command: 'rm x' } }, { tool: 'bash', args: { command: 'rm x', description: 'd' } }), { tool: 'Bash', input: { command: 'rm x', description: 'd' } });
  assert.deepEqual(shape({ permission: 'edit', patterns: ['a'], metadata: {} }, { tool: 'write', args: { filePath: '/p/a', content: 'x' } }), { tool: 'Write', input: { file_path: '/p/a', content: 'x', 'allows edit': 'a' } });
  assert.deepEqual(shape({ permission: 'external_directory', patterns: ['/etc/*'], metadata: {} }, { tool: 'read', args: { filePath: '/etc/x' } }), { tool: 'read', input: { filePath: '/etc/x', 'allows external_directory': '/etc/*' } });
  assert.deepEqual(shape({ permission: 'odd', patterns: ['p'], metadata: { a: 1 } }), { tool: 'odd', input: { a: 1, 'allows odd': 'p' } });
  assert.equal(answers({ client: {}, data: '' }), null);
  const d = tmp(),
    o = createOffice({ token: 't' }),
    port = await o.listen(0),
    sent = [],
    a = answers({ data: d, client: { _client: { post: async (x) => sent.push(x) } } }),
    until = async (f) => {
      for (let i = 0; i < 100 && !f(); i++) await new Promise((ok) => setTimeout(ok, 20));
      assert.ok(f());
    };
  fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify({ port, token: 't' }));
  try {
    const asked = (id) => a.event({ type: 'permission.asked', properties: { id, sessionID: 's', permission: 'bash', patterns: ['ls'], metadata: { command: 'ls' } } });
    asked('p1');
    await until(() => o.control.view().asks.length === 1);
    assert.equal(sent.length, 0);
    o.control.answer({ id: o.control.view().asks[0].id, allow: true });
    await until(() => sent.length === 1);
    assert.deepEqual([sent[0].path.requestID, sent[0].body], ['p1', { reply: 'once' }]);
    asked('p2');
    await until(() => o.control.view().asks.length === 1);
    o.control.answer({ id: o.control.view().asks[0].id, allow: false, note: 'no' });
    await until(() => sent.length === 2);
    assert.deepEqual(sent[1].body, { reply: 'reject', message: 'no' });
    // answered in OpenCode itself: it goes from the page, and nothing is sent
    asked('p3');
    await until(() => o.control.view().asks.length === 1);
    a.event({ type: 'permission.replied', properties: { requestID: 'p3', sessionID: 's' } });
    await until(() => !o.control.view().asks.length);
    a.event({ type: 'question.asked', properties: { id: 'q1', sessionID: 's', questions: [{ question: 'Which?', options: [{ label: 'A' }] }] } });
    await until(() => o.control.view().asks.length === 1);
    o.control.answer({ id: o.control.view().asks[0].id, allow: true, answers: { 'Which?': 'A' } });
    await until(() => sent.length === 3);
    assert.deepEqual(sent[2].body, { answers: [['A']] });
    a.event({ type: 'session.idle', properties: { sessionID: 's' } });
    await until(() => o.control.view().open.length === 1);
    o.control.say({ session: 's', text: 'go on' });
    await until(() => sent.length === 4);
    assert.deepEqual([sent[3].path.id, sent[3].body.parts[0].text], ['s', 'go on']);
  } finally {
    a.end();
    await o.close();
    fs.rmSync(d, { recursive: true, force: true });
  }
});
test('more accounts: found by their folder, connected one by one, and a task runs with the one you chose', async () => {
  const h = fs.realpathSync.native(tmp()),
    keys = ['HOME', 'USERPROFILE', 'AGENT_OFFICE_DIR', 'CLAUDE_CONFIG_DIR', 'SHELL'],
    old = keys.map((k) => process.env[k]),
    bin = C.TOOLS.claude.bin,
    at = (...x) => path.join(h, ...x),
    settings = (d) => fs.readFileSync(at(d, 'settings.json'), 'utf8'),
    list = () => S.accounts('claude').map((x) => [x.name, x.connected]);
  let o;
  try {
    Object.assign(process.env, { HOME: h, USERPROFILE: h, AGENT_OFFICE_DIR: at('data') });
    delete process.env.CLAUDE_CONFIG_DIR;
    for (const d of ['.claude', '.claude-work', '.claude-extra', '.claude-old', '.claudette']) fs.mkdirSync(at(d));
    for (const d of ['.claude', '.claude-work', '.claude-extra', '.claudette']) fs.writeFileSync(at(d, 'settings.json'), '{"theme":"dark"}');
    fs.mkdirSync(at('.claude-old', 'projects')); // only old conversations
    assert.deepEqual(list(), [['main', false], ['extra', false], ['work', false]]);
    await S.change('connect', { tool: 'claude', dir: '~/.claude' });
    await S.change('options', { tool: 'claude', control: true });
    assert.equal(settings('.claude-work'), '{"theme":"dark"}', 'the others stay as they are');
    await assert.rejects(S.change('connect', { tool: 'claude', dir: '~/.claudette' }), /isn’t on this computer/);
    await assert.rejects(S.change('connect', { tool: 'claude', dir: h }), /isn’t on this computer/);
    await S.change('connect', { tool: 'claude', dir: '~/.claude-work' });
    assert.match(settings('.claude-work'), /--account \\"work\\"/);
    assert.match(settings('.claude-work'), /office-answer/, 'it begins with the switches of the others');
    assert.doesNotMatch(settings('.claude-work'), /--detail/);
    assert.deepEqual(list(), [['main', true], ['work', true], ['extra', false]]);
    const v = (await S.view()).tools.find((t) => t.id === 'claude');
    assert.deepEqual([v.accounts, v.control, v.list.map((x) => x.dir)], [2, true, ['~/.claude', '~/.claude-work', '~/.claude-extra'].map((x) => x.replace('/', path.sep))]);
    if (!missing() && process.platform !== 'win32') {
      if (fs.existsSync('/bin/bash')) process.env.SHELL = '/bin/bash';
      fs.writeFileSync(at('.bash_profile'), 'export CLAUDE_CONFIG_DIR=/from/the/shell\n');
      fs.writeFileSync(at('tool'), `#!${process.execPath}\nrequire('fs').appendFileSync(${JSON.stringify(at('got'))},(process.env.CLAUDE_CONFIG_DIR??'none')+'\\n')`, { mode: 0o755 });
      C.TOOLS.claude.bin = at('tool');
      o = createOffice({ token: 't', terminal: () => true });
      const got = () => (fs.existsSync(at('got')) ? fs.readFileSync(at('got'), 'utf8').split('\n').filter(Boolean) : []);
      for (const [account, want] of [['~/.claude-work', at('.claude-work')], ['~/.claude', 'none']]) {
        const n = got().length;
        assert.ok(o.terminals.open({ tool: 'claude', account, cwd: h }).id);
        for (let i = 0; i < 100 && got().length === n; i++) await new Promise((ok) => setTimeout(ok, 50));
        assert.equal(got().at(-1), want);
      }
      assert.match(o.terminals.open({ tool: 'claude', account: '~/.claudette', cwd: h }).error, /isn’t on this computer/);
      assert.deepEqual(o.terminals.list().map((t) => t.account), ['work', 'main']);
    }
    await S.change('disconnect', { tool: 'claude', dir: '~/.claude-work' });
    assert.deepEqual([JSON.parse(settings('.claude-work')), S.accounts('claude').filter((x) => x.connected).length], [{ theme: 'dark' }, 1]);
  } finally {
    C.TOOLS.claude.bin = bin;
    o?.terminals.end();
    keys.forEach((k, i) => (old[i] === undefined ? delete process.env[k] : (process.env[k] = old[i])));
  }
});
test('the board: a task keeps its account, also when it hands over to the same tool, and waits for that account’s limit', async () => {
  const d = tmp(),
    opened = [],
    held = [],
    mine = [{ dir: '~/.claude', name: 'main', connected: true }, { dir: '~/.claude-work', name: 'work', connected: true }, { dir: '~/.claude-new', name: 'new', connected: false }],
    all = new Map(),
    b = new Tasks({
      terminals: { all, tools: () => [{ id: 'claude', connected: true, accounts: mine }, { id: 'codex', connected: true }], list: () => [], open: (x) => (all.set(`${opened.push(x)}`, {}), { id: `${opened.length}` }) },
      agents: () => [],
      hold: (...x) => (held.push(x), 'full'),
    }),
    add = (x) => b.add({ text: 'Do it', tool: 'claude', dir: d, ...x });
  assert.match((await add({ account: '/etc' })).error, /isn’t on this computer/);
  assert.match((await add({ account: '~/.claude-new' })).error, /Connect Claude Code, new/);
  const { ids } = await add({ account: '~/.claude-work', then: [{ tool: 'claude', text: 'b' }, { tool: 'codex', text: 'c' }] }),
    t = b.all.get(ids[0]);
  assert.deepEqual([(await b.view()).list[0]].map((x) => [x.name, ...x.then.map((y) => y.name)]), [['Claude Code, work', 'Claude Code, work', 'Codex']]);
  b.night({ percent: 80 });
  await b.next(Date.now() + 1);
  assert.deepEqual(held, [['claude', 80, 'work']]);
  for (const s of [0, 1, 2]) (t.step = s), b.go(t);
  assert.deepEqual(opened.map((x) => x.account), ['~/.claude-work', '~/.claude-work', '']);
});
test('a new task: its words reach the tool unchanged, and a message is typed only when nothing is asked', async (t) => {
  if (missing() || process.platform === 'win32') return t.skip('no terminal here');
  const d = tmp(),
    out = path.join(d, 'got'),
    bin = C.TOOLS.qwen.bin,
    o = createOffice({ token: 't', terminal: () => true }),
    url = `http://127.0.0.1:${await o.listen(0)}/api/control/`,
    call = async (p, body, key = o.control.key) => {
      const r = await fetch(url + p, { method: 'POST', headers: { 'x-office-key': key, authorization: 'Bearer t', 'content-type': 'application/json' }, body: JSON.stringify({ session: 'q-session', ...body }) });
      return [r.status, await r.json()];
    },
    typed = () => (fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : ''),
    until = async (f, what) => {
      for (let i = 0; i < 150; i++) {
        if (f()) return;
        await new Promise((ok) => setTimeout(ok, 50));
      }
      assert.fail(`${what}: ${JSON.stringify(typed())}`);
    },
    ev = (type, x) => o.take([{ type, agent: 'q-session', project: 'shop', source: 'qwen', term: id, ...x }]);
  let id = '';
  try {
    for (const p of ['talk', 'last', 'say', 'stop', 'changes', 'undo', 'back', 'commit']) assert.equal((await call(p, {}, 't'))[0], 401, p);
    assert.equal((await call('constructor', {}))[0], 404);
    // stands in for the tool: notes what it was started with and which keys it gets
    fs.writeFileSync(path.join(d, 'tool'), `#!${process.execPath}\nconst fs=require('fs');fs.appendFileSync(${JSON.stringify(out)},JSON.stringify(process.argv.slice(2))+'\\n');process.stdin.setRawMode(true);process.stdin.on('data',d=>fs.appendFileSync(${JSON.stringify(out)},JSON.stringify(String(d))+'\\n'));`, { mode: 0o755 });
    C.TOOLS.qwen.bin = path.join(d, 'tool');
    const task = `Don't "do" $(touch ${d}/bad) \`x\` \\ !! ;\n--yolo & second line`;
    assert.match(o.terminals.open({ cwd: d, task }).error, /can’t start like that/);
    ({ id } = o.terminals.open({ tool: 'qwen', cwd: d, task: task + '\x1b\x03', again: true }));
    await until(() => typed().includes('\n'), 'started');
    assert.deepEqual(JSON.parse(typed().split('\n')[0]), ['--continue', `--prompt-interactive=${task}`]);
    assert.ok(!fs.existsSync(path.join(d, 'bad')));
    fs.writeFileSync(out, '');
    ev('turn.start');
    assert.equal((await call('say', { text: 'too early' }))[0], 409);
    ev('input.needed', { text: 'Needs permission' });
    assert.equal((await call('say', { text: 'not a yes' }))[0], 409);
    assert.match((await call('stop'))[1].error, /Answer that first/);
    ev('input.cleared');
    ev('turn.end');
    assert.match((await call('stop'))[1].error, /isn’t doing anything/);
    assert.deepEqual(await call('say', { text: 'two\nlines\x1b[A' }), [200, {}]);
    await until(() => /\\r"/.test(typed()), 'the message');
    assert.equal(typed().split('\n').filter(Boolean).map((x) => JSON.parse(x)).join(''), '\x1b[200~two\nlines[A\x1b[201~\r');
    // a question comes up between the words and Enter
    fs.writeFileSync(out, '');
    const say = call('say', { text: 'words' });
    await until(() => typed().includes('words'), 'the words');
    ev('input.needed', { text: 'Needs permission' });
    assert.match((await say)[1].error, /wasn’t sent/);
    await new Promise((ok) => setTimeout(ok, 200));
    assert.doesNotMatch(typed(), /\\r/);
    ev('input.cleared');
    ev('turn.start');
    assert.equal((await call('stop'))[0], 200);
    await until(() => typed().includes('"\\u001b"'), 'Esc');
    // another tool's session, a helper and another computer can't use this terminal
    o.take([{ type: 'turn.end', agent: 'other-session', project: 'shop', source: 'codex', term: id }]);
    assert.equal((await call('say', { session: 'other-session', text: 'x' }))[0], 409);
    o.take([{ type: 'turn.end', agent: 'q', project: 'shop', source: 'qwen', term: id }], 'laptop');
    assert.match((await call('changes', { session: 'laptop~q' }))[1].error, /another computer/);
    assert.match((await call('changes'))[1].none, /isn’t under git/);
    // nobody may undo or commit while someone works in the folder
    assert.match((await call('undo', { files: [] }))[1].error, /is working in this folder/);
  } finally {
    C.TOOLS.qwen.bin = bin;
    await o.close();
    fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test('the board: only with the key of the page, and its times and words', async () => {
  const d = tmp(),
    file = path.join(d, 'tasks.json'),
    o = createOffice({ token: 't', tasksFile: file, terminal: () => false }),
    url = `http://127.0.0.1:${await o.listen(0)}/api/tasks`,
    call = async (p, body, headers) => {
      const r = await fetch(url + p, { method: body ? 'POST' : 'GET', headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
      return [r.status, await r.json()];
    },
    key = { 'x-office-key': o.control.key };
  try {
    for (const h of [{}, { authorization: 'Bearer t' }, { 'x-office-key': 't' }])
      for (const [p, body] of [[''], ['/add', { text: 'x', tool: 'claude', dir: d, start: true }], ['/start', { id: 'x' }], ['/night', { at: 0 }]]) assert.equal((await call(p, body, h))[0], 401);
    assert.deepEqual(await call('', null, key), [200, { list: [], shift: null }]);
    assert.match((await call('/add', { text: 'x', tool: 'claude', dir: d }, key))[1].error, /switched off/);
    assert.equal((await call('/other', {}, key))[0], 404);
    assert.ok(!fs.existsSync(file));
  } finally {
    await o.close();
    fs.rmSync(d, { recursive: true, force: true });
  }
  const at = (h, m = 0, day = 5) => +new Date(2026, 4, day, h, m);
  assert.deepEqual([nextAt('23:00', at(22)), nextAt('07:00', at(23)), nextAt('22:00', at(22)), nextAt('', at(1))], [at(23), at(7, 0, 6), at(22, 0, 6), 0]);
  const then = [{ name: 'Codex' }];
  assert.deepEqual(
    [{ state: 'todo' }, { state: 'run', step: 0 }, { state: 'run', step: 1 }, { state: 'run', step: 1, need: true }, { state: 'run', late: true }, { state: 'done' }, { state: 'failed' }].map((x) => boardState({ then, ...x })),
    ['', 'Working', 'Now with Codex', 'Needs you', 'Look at its terminal', 'Done', 'Didn’t work'],
  );
});
test('the board: own copies, hand-over, one after another, and nothing starts by itself after a restart', async () => {
  const d = fs.realpathSync.native(tmp()),
    file = path.join(d, 'tasks.json'),
    repo = path.join(d, 'shop'),
    git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8' }),
    people = [],
    opened = [],
    terms = new Map(),
    terminals = {
      all: terms,
      tools: () => ['claude', 'codex'].map((id) => ({ id, connected: true })).concat({ id: 'qwen', connected: false }),
      list: () => [...terms.values()],
      open(o) {
        const id = String(opened.push(o)).padStart(12, '0');
        terms.set(id, { id });
        return { id };
      },
      do: (what, j) => terms.delete(j.id),
    };
  let held = '',
    now = Date.now();
  const make = () => new Tasks({ file, terminals, agents: () => people, hold: () => held });
  let b = make();
  // a person for the newest terminal, and how it goes
  const comes = (x = {}) => people.push({ id: `s${opened.length}`, term: String(opened.length).padStart(12, '0'), parent: null, turns: 1, state: 'work', since: now, need: null, ...x }) && people.at(-1),
    ends = async (a, x = {}) => {
      Object.assign(a, { state: 'idle', since: now }, x);
      now += 6000;
      await b.look(now);
    },
    of = (id) => b.all.get(id);
  try {
    fs.mkdirSync(repo);
    git('init', '-q', '-b', 'main');
    for (const [k, v] of [['user.name', 't'], ['user.email', 't@t'], ['commit.gpgsign', 'false'], ['core.autocrlf', 'false']]) git('config', k, v);
    const base = { text: 'Fix: the "login"!', tool: 'claude', dir: repo };
    assert.match((await b.add({ ...base, copy: true })).error, /one commit/);
    fs.mkdirSync(path.join(repo, 'web'));
    fs.writeFileSync(path.join(repo, 'web', 'a.txt'), 'one\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'first');
    for (const [x, re] of [[{ text: ' ' }, /Write what/], [{ tool: 'agy' }, /can’t be given/], [{ tool: 'qwen' }, /Connect Qwen/], [{ dir: path.join(d, 'no') }, /no folder/], [{ also: 'claude' }, /another tool/], [{ then: [{ tool: 'rm', text: 'x' }] }, /can’t be given/]]) assert.match((await b.add({ ...base, ...x })).error, re);
    assert.equal(b.all.size, 0);
    // a copy, then handed over to another tool, once the first is really done
    const { ids: [one] } = await b.add({ ...base, dir: path.join(repo, 'web'), copy: true, then: [{ tool: 'codex', text: 'Review it' }], start: true }),
      m = of(one).made;
    assert.equal(m.branch, `office/fix-the-login-${one.slice(0, 4)}`);
    assert.equal(opened[0].cwd, path.join(repo, '.agent-office', m.branch.slice(7), 'web'));
    assert.equal(git('status', '--porcelain'), '', 'the copy doesn’t show in the project');
    const a = comes();
    await b.look(now);
    await ends(a, { need: { text: 'x' }, state: 'need' });
    await ends(a, { need: null, state: 'work' });
    assert.equal(opened.length, 1);
    a.state = 'idle';
    a.since = now;
    await b.look(now + 1000);
    assert.equal(opened.length, 1, 'not before it has been calm');
    await ends(a);
    assert.deepEqual([opened.length, opened[1].tool, opened[1].task, opened[1].cwd], [2, 'codex', 'Review it', opened[0].cwd]);
    await ends(comes());
    assert.equal(of(one).state, 'done');
    // nothing is lost: not committed, not brought in, a conflict
    fs.writeFileSync(path.join(opened[0].cwd, 'a.txt'), 'theirs\n');
    assert.match((await b.bring(one)).error, /aren’t committed/);
    assert.match((await b.remove(one)).error, /1 file that isn’t committed/);
    assert.ok(of(one) && fs.existsSync(m.work));
    const l = await changes.look(opened[0].cwd);
    assert.ok((await changes.commit(opened[0].cwd, l.files, 'theirs')).commit);
    fs.writeFileSync(path.join(repo, 'web', 'a.txt'), 'mine\n');
    git('commit', '-q', '-am', 'mine');
    assert.match((await b.bring(one)).error, /same lines as main in web\/a\.txt/);
    assert.equal(git('status', '--porcelain'), '');
    assert.equal(fs.readFileSync(path.join(repo, 'web', 'a.txt'), 'utf8'), 'mine\n');
    git('revert', '--no-edit', 'HEAD');
    assert.deepEqual(await b.bring(one), { into: 'main', commits: 1 });
    assert.equal(fs.readFileSync(path.join(repo, 'web', 'a.txt'), 'utf8'), 'theirs\n');
    assert.deepEqual(await b.remove(one), { kept: '' });
    assert.ok(!fs.existsSync(m.work) && !git('branch').includes('office/'));
    // the same for two, each in a copy. A branch that isn't in the project stays
    const two = (await b.add({ ...base, also: 'codex' })).ids;
    assert.equal(two.length, 2);
    await b.start(two[0]);
    await ends(comes(), { failed: true, state: 'failed' });
    assert.equal(of(two[0]).state, 'failed');
    fs.writeFileSync(path.join(of(two[0]).made.work, 'b.txt'), 'x\n');
    await changes.commit(of(two[0]).made.work, (await changes.look(of(two[0]).made.work)).files, 'b');
    assert.match((await b.remove(two[0])).kept, /^office\/fix/);
    // after a restart: the board is there, nothing runs, and what was switched on is off
    await b.start(two[1]);
    assert.deepEqual(b.night({ until: now + 3600e3 }), { error: 'There’s nothing to do on the board.' });
    const [q1, q2] = [(await b.add({ ...base, text: 'first' })).ids[0], (await b.add({ ...base, text: 'second' })).ids[0]];
    assert.deepEqual(b.night({ at: now + 1000, until: now + 3600e3 }), {});
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /shift|until|"term"|"session"/);
    onlyMine(file);
    b = make();
    assert.equal(b.shift, null);
    assert.deepEqual([of(two[1]).state, of(q1).state], ['stopped', 'todo']);
    const n = opened.length;
    now += 5000;
    await b.look(now);
    assert.equal(opened.length, n);
    // one after another, held back by a limit, and never two in the same folder
    now = Date.now();
    assert.deepEqual(b.night({ until: now + 3600e3 }), {});
    const later = (await b.add({ ...base, text: 'added later' })).ids[0];
    held = 'Waiting';
    await b.look(now + 10);
    assert.deepEqual([opened.length, b.shift.held], [n, 'Waiting']);
    held = '';
    await b.look(now + 20);
    assert.deepEqual([opened.length, opened.at(-1).task], [n + 1, 'first']);
    const w = comes();
    await b.look(now + 30);
    assert.equal(opened.length, n + 1);
    Object.assign(w, { need: { text: 'x' }, state: 'need' });
    await b.look(now + 40);
    assert.equal(opened.length, n + 1, 'its folder is still in use');
    await ends(w, { need: null });
    await b.look(now);
    assert.equal(opened.at(-1).task, 'second');
    await ends(comes());
    await b.look(now);
    assert.deepEqual([b.shift, of(q2).state, of(later).state], [null, 'done', 'todo'], 'only what was there when it was switched on');
    assert.deepEqual(b.since(0), { done: 2, failed: 0 });
    // a file that somebody else wrote can't point anywhere
    fs.writeFileSync(file, JSON.stringify([{ id: q1, text: 'x', tool: 'claude', dir: repo, made: { root: repo, work: d, branch: 'office/x', base: 'a'.repeat(40), sub: '' }, state: 'done' }, { id: '../x', text: 'x', tool: 'claude', dir: repo }]));
    b = make();
    assert.deepEqual([b.all.size, of(q1).made], [1, null]);
    assert.equal(slug('Ünïcode / ../.. $(x)', 'abcdef'), 'u-ni-code-x-abcd');
  } finally {
    fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test('the phone page: encrypted, a key of its own that a code gives once, and nothing but questions and messages', async () => {
  const net = (address, x = {}) => [{ address, family: 'IPv4', internal: false, ...x }];
  assert.deepEqual(
    addresses({ lo: net('127.0.0.1', { internal: true }), wlan0: net('192.168.1.7'), docker0: net('172.17.0.1'), eth0: net('8.8.4.4'), ts: net('100.101.1.2'), x: net('172.32.0.1'), six: net('fe80::1', { family: 'IPv6' }) }),
    ['192.168.1.7', '100.101.1.2'],
  );
  // a sandbox that doesn't tell its networks: none, and no error, because Set up asks for them too
  const real = os.networkInterfaces;
  os.networkInterfaces = () => {
    throw new Error('uv_interface_addresses');
  };
  try {
    assert.deepEqual(addresses(), []);
  } finally {
    os.networkInterfaces = real;
  }
  const o = createOffice({ token: 't', terminal: () => true, remote: { find: () => ['127.0.0.1'] } }),
    main = `http://127.0.0.1:${await o.listen(0)}`,
    pem = certificate('127.0.0.1').cert;
  assert.match(new crypto.X509Certificate(pem).subjectAltName, /127\.0\.0\.1/);
  try {
    // it can only be switched on with the page's key
    const sw = (key, body) => fetch(`${main}/api/setup/remote`, { method: 'POST', headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', 'x-office-key': key }, body: JSON.stringify(body) });
    assert.equal((await sw('t', { on: true })).status, 401);
    assert.equal(o.remote.view().on, false);
    const { url } = await (await sw(o.control.key, { on: true })).json(),
      { host, hash } = new URL(url),
      ca = await new Promise((ok) => {
        const c = https.get(`https://${host}/`, { rejectUnauthorized: false }, (r) => ok(r.socket.getPeerX509Certificate().toString()) && r.resume());
        c.on('error', ok);
      }),
      call = (p, { key, body, headers } = {}) =>
        new Promise((ok, no) => {
          // the certificate really is for this address, and signed as it should be
          const c = https.request(`https://${host}${p}`, { ca, servername: '', checkServerIdentity: (_, c) => (c.subjectaltname === 'IP Address:127.0.0.1' ? undefined : new Error('another address')), method: body ? 'POST' : 'GET', headers: { ...(key ? { 'x-office-key': key } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...headers } }, (r) => {
            let b = '';
            r.on('data', (d) => (b += d)).on('end', () => ok([r.statusCode, r.headers['content-type'] === 'application/json' ? JSON.parse(b) : b, r.headers]));
          });
          c.on('error', no);
          c.end(body && JSON.stringify(body));
        });
    const [s, html, h] = await call('/');
    assert.equal(s, 200);
    assert.match(html, /phone\.js/);
    assert.match(h['content-security-policy'], /default-src 'none'.*frame-ancestors 'none'/);
    // no other door, whatever key is brought
    for (const p of ['/api/state', '/api/terminal', '/api/setup', '/api/tasks', '/api/control', '/../server/server.mjs', '/index.html', '/js/main.js']) assert.equal((await call(p, { key: o.control.key }))[0], 404);
    assert.equal((await call('/', { headers: { host: 'evil.example' } }))[0], 403);
    for (const key of [undefined, 't', o.control.key]) assert.equal((await call('/api/now', { key }))[0], 401);
    assert.equal((await call('/api/open', { body: { code: 'x' } }))[0], 410);
    const code = hash.slice(1),
      key = (await call('/api/open', { body: { code } }))[1].key;
    assert.ok(key && key !== o.control.key);
    assert.equal(o.remote.view().paired, true);
    assert.equal((await fetch(`${main}/api/terminal`, { headers: { 'x-office-key': key } })).status, 401, 'the phone’s key opens nothing else');
    // the whole question, and the answer
    o.take([{ type: 'agent.arrive', agent: 's1', project: 'shop', source: 'claude-code' }]);
    let got = null;
    o.control.ask({ session: 's1', tool: 'Bash', input: { command: 'rm -rf build', description: 'Clean' } }, (d) => (got = d));
    const now = (await call('/api/now', { key }))[1];
    assert.deepEqual([now.asks[0].name, now.asks[0].input], ['shop', { command: 'rm -rf build', description: 'Clean' }]);
    assert.match((await call('/api/answer', { key, body: { id: now.asks[0].id } }))[1].error, /yes or no/);
    assert.equal(got, null);
    assert.equal((await call('/api/answer', { key, body: { id: now.asks[0].id, allow: true }, headers: { 'sec-fetch-site': 'cross-site' } }))[0], 403);
    assert.equal((await call('/api/answer', { key, body: { id: now.asks[0].id, allow: true } }))[0], 200);
    assert.deepEqual(got, { behavior: 'allow' });
    assert.equal((await call('/api/say', { key, body: { session: 's1', text: 'x' } }))[0], 409);
    let text = '';
    o.control.wait('s1', (x) => (text = x));
    assert.equal((await call('/api/say', { key, body: { session: 's1', text: ' go on ' } }))[0], 200);
    assert.equal(text, 'go on');
    // stopping, the day in numbers and a task: names and numbers, never a folder's path
    assert.match((await call('/api/stop', { key, body: { session: 's1' } }))[1].error, /only be stopped where/);
    assert.equal((await call('/api/stop', { body: { session: 's1' } }))[0], 401);
    assert.equal((await call('/api/stop', { key }))[0], 405);
    assert.equal((await call('/api/form'))[0], 401);
    const day = (await call('/api/now', { key }))[1];
    assert.deepEqual([day.agents[0].stop, day.today.tasks], [false, { todo: 0, run: 0, done: 0 }]);
    const work = fs.realpathSync(tmp());
    if (!missing()) o.terminals.open({ cwd: work });
    const form = (await call('/api/form', { key }))[1];
    if (!missing()) {
      assert.deepEqual(form.places.map((x) => x.name), [path.basename(work)]);
      assert.ok(!JSON.stringify([form, day]).includes(path.dirname(work)), 'no paths');
      o.terminals.known = { at: Date.now(), list: [] };
      assert.match((await call('/api/task', { key, body: { text: 'x', tool: 'claude', place: form.places[0].id } }))[1].error, /Connect Claude Code/);
      const { tools } = o.terminals;
      o.terminals.tools = () => [{ id: 'claude', name: 'Claude Code', connected: true, accounts: [] }];
      assert.equal((await call('/api/task', { key, body: { text: 'Try this', tool: 'claude', place: form.places[0].id, start: true, dir: '/etc' } }))[0], 200);
      const [t] = o.tasks.all.values();
      assert.deepEqual([t.text, t.state, t.dir, o.terminals.running], ['Try this', 'todo', work, 1], 'on the board, in that project, and not started');
      o.terminals.tools = tools;
    }
    for (const place of [work, '/etc', '../..', undefined]) assert.match((await call('/api/task', { key, body: { text: 'x', tool: 'claude', place } }))[1].error, /Choose a project/);
    // the same code again: one of the two wasn't your phone, so neither may go on
    assert.equal((await call('/api/open', { body: { code } }))[0], 410);
    assert.equal((await call('/api/now', { key }))[0], 401);
    assert.equal(o.remote.view().paired, false);
    await sw(o.control.key, { on: false });
    await assert.rejects(call('/'));
  } finally {
    await o.close();
  }
  const none = createOffice({ token: 't', remote: { find: () => [] } });
  assert.match((await none.remote.on()).error, /isn’t in a home or office network/);
  await none.close().catch(() => {});
});
test('starting with the computer: one entry, in each system’s own way, that says nothing', () => {
  const d = tmp(),
    at = (x) => entry({ home: d, root: '/opt/a b/app', node: '/opt/a b/node', kind: 'deb', env: {}, ...x });
  const l = at({ platform: 'linux' });
  assert.equal(l.file, path.join(d, '.config', 'autostart', 'agent-office.desktop'));
  assert.match(l.text, /^TryExec=\/opt\/a b\/node$/m);
  assert.ok(l.text.includes(`Exec="/opt/a b/node" "${path.join('/opt/a b/app', 'bin', 'office.mjs').replace(/\\/g, '\\\\\\\\')}" "app" "--background"`));
  assert.match(at({ platform: 'linux', kind: 'appimage', env: { APPIMAGE: '/home/x/50%$a.AppImage' } }).text, /^Exec="\/home\/x\/50%%\\\\\$a\.AppImage" "app" "--background"$/m);
  assert.match(at({ platform: 'darwin', root: '/A&B/app' }).text, /<string>[\/\\]A&amp;B/);
  assert.match(at({ platform: 'darwin', root: '/private/AppTranslocation/x/app' }).no, /Applications/);
  assert.match(at({ platform: 'win32', kind: 'win' }).value, /Agent Office\.exe" --background$/);
  assert.match(at({ platform: 'win32', kind: '' }).no, /installed app/);
  assert.ok(at({ env: { AGENT_OFFICE_DIR: 'x' } }).no);
  assert.deepEqual(autostart(l), { on: false });
  assert.equal(setAutostart(true, l), '');
  assert.deepEqual(autostart(l), { on: true });
  assert.equal(setAutostart(false, l), '');
  assert.deepEqual([autostart(l), fs.existsSync(l.file)], [{ on: false }, false]);
  fs.rmSync(d, { recursive: true, force: true });
});
test('the icon near the clock: numbers and no names, and it does what its menu says', async () => {
  const a = (state, parent) => ({ name: 'secret-shop', state, parent });
  assert.equal(line([]), '0\tNo session needs you\tQuit');
  assert.equal(line([a('work'), a('think'), a('need', 's')], 1), '0\t2 sessions are working\tQuit, and end 1 terminal');
  assert.equal(line([a('need'), a('work')], 2), '1\t1 session needs you\tQuit, and end 2 terminals');
  const yes = () => true;
  assert.equal(helper({ platform: 'linux', env: { PATH: '/usr/bin' }, exists: yes }), null, 'no desktop, no icon');
  assert.match(helper({ platform: 'linux', env: { PATH: '/usr/bin', DBUS_SESSION_BUS_ADDRESS: 'x' }, exists: yes }).cmd, /gjs$/);
  assert.match(helper({ platform: 'win32', kind: 'win', exists: yes }).cmd, /Agent Office\.exe$/);
  assert.equal(helper({ platform: 'darwin', kind: undefined, exists: yes }), null);
  const said = [],
    t = new Tray({ open: () => said.push('open'), quit: () => said.push('quit'), find: () => ({ cmd: process.execPath, args: ['-e', "process.stdin.on('data',d=>process.stdout.write(String(d).startsWith('1')?'open\\nqu':'it\\nother\\n')).on('end',()=>process.exit())"] }) });
  t.start();
  t.tell('1\tx\ty');
  for (let i = 0; i < 100 && said.length < 1; i++) await new Promise((ok) => setTimeout(ok, 30));
  t.tell('0\tx\ty');
  for (let i = 0; i < 100 && said.length < 2; i++) await new Promise((ok) => setTimeout(ok, 30));
  assert.deepEqual(said, ['open', 'quit']);
  t.stop();
  assert.equal(t.on, false);
});
test('plugins: sealed off, only the version you allowed, and they see what the room shows', async () => {
  const d = tmp(),
    put = (id, j, code) => {
      fs.mkdirSync(path.join(d, id), { recursive: true });
      fs.writeFileSync(path.join(d, id, 'plugin.json'), j);
      fs.writeFileSync(path.join(d, id, 'main.js'), code);
    };
  assert.deepEqual(plugins(path.join(d, 'no')), []);
  put('good', '{"name":"Good\\u202e one","about":"x"}', 'const a = 1 < 2; "</script><!--"');
  put('Bad Name', '{}', '');
  put('broken', '{', '');
  const l = plugins(d);
  assert.deepEqual(l.map((p) => [p.id, p.name]), [['good', 'Good one']]);
  assert.equal(plugin(d, '../good'), null);
  const f = frame(l[0]);
  assert.equal(f.html.match(/<\/script/g).length, 2, 'the plugin can’t end what it’s in');
  assert.ok(f.html.includes('const a = 1 \\u003c 2;'));
  assert.match(f.policy, /^sandbox allow-scripts; default-src 'none'/);
  assert.doesNotMatch(f.policy, /connect-src|allow-same-origin|script-src[^;]*unsafe/);
  const o = createOffice({ token: 't', pluginDir: d }),
    url = `http://127.0.0.1:${await o.listen(0)}`;
  try {
    assert.equal((await fetch(`${url}/api/plugins`, { headers: { authorization: 'Bearer t' } })).status, 401);
    const j = await (await fetch(`${url}/api/plugins`, { headers: { 'x-office-key': o.control.key } })).json();
    assert.deepEqual(Object.keys(j.list[0]), ['id', 'name', 'about', 'mark']);
    const get = () => fetch(`${url}/plugin?id=good&mark=${j.list[0].mark}`),
      r = await get();
    assert.match(r.headers.get('content-security-policy'), /^sandbox/);
    put('good', '{"name":"Good one","about":"x"}', 'other');
    assert.equal((await get()).status, 404, 'another version needs another yes');
  } finally {
    await o.close();
    fs.rmSync(d, { recursive: true, force: true });
  }
  const seen = forPlugins({ now: 1, tasks: 3, control: 'x', agents: [{ id: 'secret-id', name: 'shop', state: 'need', text: 'Needs you', need: 'q', ask: 'secret', account: 'secret', term: 'secret', source: 'codex' }] });
  assert.doesNotMatch(JSON.stringify(seen), /secret|control|tasks/);
  assert.equal(seen.agents[0].name, 'shop');
});
test('speaking and the code for the phone', () => {
  assert.deepEqual(insert('Fix it', 6, 6, ' now please '), { text: 'Fix it now please', at: 17 });
  assert.deepEqual(insert('a  c', 2, 2, 'b'), { text: 'a b c', at: 3 });
  assert.deepEqual(insert('', 0, 0, 'Hello'), { text: 'Hello', at: 5 });
  const m = qr(`https://192.168.100.100:65535/#${'0123456789ab'.repeat(4)}`);
  assert.deepEqual([m.length, m.every((r) => r.length === 37 && r.every((x) => x === 0 || x === 1)), m[29][8]], [37, true, 1]);
  assert.throws(() => qr('x'.repeat(107)), /Too long/);
});

test('the terminal: what a tab shows, which two you see, and only looks it knows', () => {
  assert.deepEqual(['need', 'work', 'think', 'idle', 'failed', 'quiet'].map((state) => mood({ state })), ['need', 'busy', 'busy', 'done', 'bad', '']);
  assert.equal(mood(undefined), '');
  const tab = (id, folder = 'shop') => ({ id, name: 'Terminal', folder }),
    nums = numbered([tab('a'), tab('b'), tab('c', 'blog')], new Map());
  assert.deepEqual([...nums], [['a', 1], ['b', 2], ['c', 1]]);
  assert.deepEqual([...numbered([tab('b'), tab('c', 'blog'), tab('d')], nums)], [['b', 2], ['c', 1], ['d', 1]], 'a tab keeps its number');
  assert.deepEqual([beside([], '', 'a'), beside(['a'], 'a', 'b'), beside(['a', 'b'], 'b', 'c'), beside(['a', 'b'], 'b', 'a')], [['a'], ['b'], ['a', 'c'], ['a', 'b']]);
  const usual = { theme: 'office', size: 13, font: '', line: 1, spacing: 0, cursor: 'bar', blink: true, history: 5000, copy: false, colours: {}, saver: true, height: 0 };
  assert.deepEqual(cleanLook(), usual);
  assert.deepEqual(cleanLook({ theme: '__proto__', size: 99, height: 'x', font: 'x";}', line: 9, spacing: -1, cursor: 'x', blink: 1, history: 1e9, copy: 'yes', colours: { red: 'url(x)', __proto__: { blue: '#fff' }, other: '#fff' }, command: 'x' }), usual);
  assert.deepEqual(cleanLook({ theme: 'paper', size: 15, height: 1 }), { ...usual, theme: 'paper', size: 15, height: 180 });
  // every colour can be read on its background
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0),
    contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  for (const [name, { colours: c }] of Object.entries(THEMES)) for (const k of ['foreground', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'brightBlack']) assert.ok(contrast(c[k], c.background) >= (k === 'brightBlack' ? 3 : 4.5), `${name} ${k}: ${contrast(c[k], c.background).toFixed(1)}`);
});

test('the terminal’s settings file: Ghostty’s names, only looks, and what it can’t use is said', () => {
  const all = { theme: 'forest', size: 16, font: 'JetBrains Mono', line: 1.15, spacing: 0.5, cursor: 'block', blink: false, history: 20000, copy: true, colours: Object.fromEntries(COLOURS.map((k, i) => [k, `#0000${(i + 16).toString(16)}`])), height: 0 };
  assert.deepEqual(parseLook(writeLook(all)), { look: Object.fromEntries(Object.entries(all).filter(([k]) => k !== 'height')), left: [], theme: '' }, 'written and read again it is the same');
  assert.deepEqual(parseLook(writeLook()).left, []);
  // nothing that runs or types something, whatever the file says. Agents can write files
  const r = parseLook('\ufeff# x\r\ncommand = rm -rf /\r\nkeybind = ctrl+t=text:rm\\n\r\nfont-size = 14\r\ninitial-command=x\nfont-family = a"; x\ncursor-style = block_hollow\npalette = 200=#fff\npalette = 1=#F00\nbackground = red\nforeground = abc\n<b>x</b> = 1\n__proto__ = 1\nfont-size = 900');
  assert.deepEqual(r, { look: { size: 14, colours: { red: '#ff0000', foreground: '#aabbcc' } }, left: ['command', 'keybind', 'initial-command', 'font-family', 'cursor-style', 'palette', 'background', 'a line that isn’t a setting', 'font-size'], theme: '' });
  assert.deepEqual(parseLook('font-family = A\nfont-family = B\nfont-size = 14\nfont-size =').look, { font: 'A' }, 'the first font counts, and an empty value is as usual');
  assert.deepEqual(parseLook('font-family = A\nfont-family = ""\nfont-family = "B C"').look, { font: 'B C' });
  assert.deepEqual([coloursOf(cleanLook({ colours: { background: '#ffffff' } })).light, coloursOf(cleanLook()).light], [true, false]);

  const d = tmp(),
    file = path.join(d, 'terminal.conf'),
    places = ghosttyPlaces({}, d, 'linux'),
    c = new TermConf({ file, places });
  places.themes.splice(1); // not those of this computer
  assert.deepEqual([c.view().look, c.view().ghostty, c.changed().look, c.changed()], [null, false, null, null]);
  assert.match(c.ghostty().error, /no Ghostty/);
  // what is made is private, and never written over one that is there
  assert.equal(c.make({ size: 15, font: 'A', command: 'x' }).look.size, 15);
  onlyMine(file);
  assert.equal(c.changed().look.font, 'A');
  assert.match(c.make({ size: 20 }).error, /already/);
  assert.ok(!fs.readFileSync(file, 'utf8').includes('command'));
  fs.rmSync(file);
  assert.equal(c.changed().look, null);
  // a file that came and went between two looks, but a page has seen it
  fs.writeFileSync(file, 'font-size = 18');
  assert.equal(c.view().look.size, 18);
  fs.rmSync(file);
  assert.equal(c.changed().look, null);
  assert.equal(c.changed(), null);
  fs.mkdirSync(file);
  assert.deepEqual([c.view().look, c.view().bad], [null, true]);
  fs.rmdirSync(file);
  // Ghostty: its sizes are points, the later file counts, a theme gives colours, and its files stay as they are
  fs.mkdirSync(places.themes[0], { recursive: true });
  fs.writeFileSync(places.files[0], 'font-size = 9\ntheme = light:Day,dark:Night\nbackground = #111111');
  fs.writeFileSync(places.files[1], 'font-size = 12\nwindow-padding-x = 4');
  fs.writeFileSync(path.join(places.themes[0], 'Night'), 'background = #000000\nforeground = #eeeeee\ncommand = x\nfont-size = 30');
  assert.deepEqual(c.ghostty(), { look: { size: 16, colours: { background: '#111111', foreground: '#eeeeee' } }, left: ['window-padding-x'] });
  assert.equal(new TermConf({ places: ghosttyPlaces({}, d, 'darwin') }).ghostty().look.size, 12);
  // a theme is a name, never a way to another file
  fs.writeFileSync(path.join(d, 'secret'), 'background = #123456');
  for (const t of ['../../../secret', path.join(d, 'secret'), '..', 'Nobody']) {
    fs.writeFileSync(file, `theme = ${t}`);
    assert.deepEqual([c.view().look, c.view().left], [{}, ['theme']], t);
  }
});
test('the terminal’s settings file: only for the page with the key, and a change reaches an open page', async () => {
  const d = tmp(),
    file = path.join(d, 'terminal.conf'),
    o = createOffice({ token: 'tok', terminal: () => true, termconf: { file, places: ghosttyPlaces({}, d, 'linux') } }),
    p = await o.listen(0),
    key = { 'x-office-key': o.control.key, 'content-type': 'application/json' },
    post = (what, body, h = key) => get(p, `/api/terminal/${what}`, h, { method: 'POST', body: JSON.stringify(body) });
  try {
    for (const h of [{}, { 'x-office-key': 'tok' }, { authorization: 'Bearer tok' }]) assert.equal((await get(p, '/api/terminal/settings', h)).code, 401);
    assert.equal((await post('settings', { look: {} }, { authorization: 'Bearer tok', 'content-type': 'application/json' })).code, 401);
    assert.equal((await post('ghostty', {})).code, 409);
    assert.ok(!fs.existsSync(file));
    const seen = new Promise((ok, no) => {
      const r = http.get({ host: '127.0.0.1', port: p, path: '/api/terminal/stream', headers: key }, (s) => {
        let b = '';
        s.on('data', (x) => (b += x) && b.includes('"size":18') && (ok(b), r.destroy()));
      });
      r.on('error', no);
      setTimeout(() => no(new Error('nothing came')), 9000).unref();
    });
    assert.equal((await post('settings', { look: { size: 18, saver: false } })).code, 200);
    assert.equal((await post('settings', { look: { size: 11 } })).code, 409);
    assert.match(await seen, /"size":18/);
    assert.equal(JSON.parse((await get(p, '/api/terminal', key)).body).conf.look.size, 18);
  } finally {
    await o.close();
  }
});

test('the screen lock: off at first, a password that is kept only as a hash, waiting after wrong ones, and a restart doesn’t open it', async () => {
  const file = path.join(tmp(), 'lock.json');
  let now = 1e12;
  const make = () => new Lock({ file, now: () => now }),
    l = make();
  assert.deepEqual([l.on, l.locked, l.check()], [false, false, false]);
  assert.ok(l.shut().error && !l.locked, 'without a password nobody could open it again');
  assert.ok((await l.change({ minutes: 5 })).error);
  assert.ok((await l.change({ password: 'abc' })).error);
  assert.match((await l.change({ password: 'blue door', hint: 'the Blue Door' })).error, /reminder/);
  assert.equal((await l.change({ password: 'blue door', minutes: 5, hint: 'at home' })).on, true);
  const raw = fs.readFileSync(file, 'utf8');
  assert.ok(!raw.includes('blue'));
  if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.match((await l.change({ hint: 'blue door' })).error, /password/);
  // nobody uses it for five minutes
  now += 4 * 60e3;
  l.here();
  now += 4 * 60e3;
  assert.equal(l.check(), false);
  now += 60e3;
  l.here(); // too late: the computer was asleep, for example
  assert.equal(l.locked, true);
  assert.deepEqual(Object.keys(l.view()).sort(), ['broken', 'hint', 'locked', 'need', 'on', 'wait']);
  assert.equal(make().locked, true);
  // wrong ones, also many at once
  const r = await Promise.all(Array.from({ length: 12 }, () => l.open('no')));
  assert.equal(r.filter((x) => /Too many/.test(x.error)).length, 7);
  assert.match((await l.open('blue door')).error, /Too many/, 'the right one has to wait as well');
  now += 30e3;
  assert.equal((await l.open('blue door')).locked, false);
  // by hand only, and not at the start: it stays as you left it
  await l.change({ minutes: 0, start: false });
  now += 1e9;
  assert.equal(l.check(), false);
  assert.equal(make().locked, false);
  l.shut();
  assert.equal(make().locked, true);
  await l.open('blue door');
  // another password, and off, need the one from before
  assert.ok((await l.change({ password: 'green' })).error);
  assert.ok((await l.change({ on: false })).error);
  assert.equal((await l.change({ password: 'green', current: 'blue door' })).on, true);
  l.shut();
  assert.ok((await l.open('blue door')).error);
  assert.equal((await l.open('green')).locked, false);
  assert.equal((await l.change({ on: false, current: 'green' })).on, false);
  assert.ok(!fs.existsSync(file));
  // a file that says nothing is locked, not open
  fs.writeFileSync(file, '{');
  const b = make();
  assert.ok(b.locked && (await b.open('x')).error);
  b.reset();
  assert.ok(!b.locked && !make().on);
});
test('the screen lock: the office program itself refuses a page everything, and the tools go on', async () => {
  const o = createOffice({ token: 'tok', terminal: () => true, lock: { file: path.join(tmp(), 'lock.json') } }),
    p = await o.listen(0),
    page = { 'x-office-key': o.control.key, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
    tool = { authorization: 'Bearer tok', 'content-type': 'application/json' },
    post = (url, body, h = page) => get(p, url, h, { method: 'POST', body: JSON.stringify(body) });
  try {
    await post('/api/events', { type: 'turn.start', agent: 'a', project: 'secret-shop' }, tool);
    assert.match((await get(p, '/api/state')).body, /secret-shop/);
    assert.equal((await post('/api/lock/set', { password: 'blue door' }, { ...page, 'x-office-key': 'tok' })).code, 401);
    assert.equal((await post('/api/lock/set', { password: 'blue door' }, { ...page, 'sec-fetch-site': 'cross-site' })).code, 403);
    assert.equal((await post('/api/lock/set', { password: 'blue door' })).code, 200);
    assert.equal((await get(p, '/api/terminal', page)).code, 200);
    const ended = new Promise((ok, no) => {
      http.get({ host: '127.0.0.1', port: p, path: '/api/terminal/stream', headers: page }, (s) => {
        s.once('data', () => post('/api/lock/now', {}));
        s.on('end', ok).resume();
      });
      setTimeout(() => no(new Error('the terminals were still shown')), 5000).unref();
    });
    await ended;
    for (const url of ['/api/control', '/api/terminal', '/api/terminal/stream', '/api/terminal/folders', '/api/tasks', '/api/setup', '/api/plugins', '/api/work', '/api/usage', '/api/costs', '/api/github', '/api/brief', '/api/replay', '/api/notices', '/plugin', '/api//terminal/../work'])
      assert.equal((await get(p, url, page)).code, 423, url);
    for (const url of ['/api/control/answer', '/api/control/say', '/api/terminal/open', '/api/tasks/add', '/api/setup/quit', '/api/lock/set', '/api/lock/here', '/api/lock/now']) assert.equal((await post(url, {})).code, 423, url);
    const s = JSON.parse((await get(p, '/api/state')).body);
    assert.deepEqual([s.locked, s.agents], [true, []]);
    // tools go on, and the lock screen gets a number and no name
    assert.equal((await post('/api/events', { type: 'input.needed', agent: 'a', text: 'May I?' }, tool)).code, 200);
    const seen = (await get(p, '/api/lock')).body;
    assert.equal(JSON.parse(seen).need, 1);
    assert.ok(!/secret|May I/.test(seen));
    const first = await new Promise((ok) => {
      const r = http.get({ host: '127.0.0.1', port: p, path: '/api/stream' }, (s) => s.once('data', (x) => (ok(String(x)), r.destroy())));
      r.on('error', () => {});
    });
    assert.ok(/"locked":true/.test(first) && !/secret|May I/.test(first));
    // opened with the password. The key from before counts again, and the token alone never opens
    assert.equal((await post('/api/lock/open', { password: 'no' })).code, 409);
    assert.equal((await post('/api/lock/open', { password: 'blue door' }, tool)).code, 403);
    assert.equal((await post('/api/lock/open', { password: 'blue door' })).code, 200);
    assert.equal((await get(p, '/api/control', page)).code, 200);
    // the command line: locks, and takes the lock off when the password is forgotten
    assert.equal((await post('/api/lock/reset', {}, page)).code, 401);
    assert.equal((await post('/api/lock/shut', {}, tool)).code, 200);
    assert.equal((await get(p, '/api/control', page)).code, 423);
    assert.equal((await post('/api/lock/reset', {}, tool)).code, 200);
    assert.deepEqual(JSON.parse((await get(p, '/api/lock')).body).on, false);
    assert.equal((await get(p, '/api/control', page)).code, 200);
  } finally {
    await o.close();
  }
});
test('the phone gets every file that its page loads', () => {
  const at = (f) => fs.readFileSync(new URL(`../site/${f}`, import.meta.url), 'utf8'),
    known = fs.readFileSync(new URL('../server/remote.mjs', import.meta.url), 'utf8'),
    seen = new Set(),
    look = (f) => {
      if (seen.has(f)) return;
      seen.add(f);
      for (const [, x] of at(f).matchAll(/^import [^'"]*['"](\.[^'"]+)['"]/gm)) look(path.posix.join(path.posix.dirname(f), x));
    };
  look('js/control.js');
  for (const [, x] of at('phone/phone.js').matchAll(/^import [^'"]*['"]\.\/([^'"]+)['"]/gm)) look(x);
  assert.ok(seen.has('js/office.js'));
  for (const f of seen) assert.ok(known.includes(`'/${f}'`), `${f} isn't in the list in remote.mjs`);
});

test('a link to a file: shows files and folders, never starts a program', () => {
  const d = fs.realpathSync(tmp()),
    at = (n) => new URL(`file://${pathToFileURL(path.join(d, n)).pathname}`).href,
    on = (n, platform = 'linux') => place(at(n), { platform, host: 'Mine', editor: () => editor }),
    text = ['run.sh', 'page.html', 'LICENSE'];
  let editor = '';
  for (const n of ['a b.png', 'run.sh', 'x.desktop', 'page.html', 'LICENSE']) fs.writeFileSync(path.join(d, n), 'words');
  fs.writeFileSync(path.join(d, 'program'), Buffer.from([127, 69, 76, 70, 0, 1]));
  for (const n of ['folder', 'Some.app']) fs.mkdirSync(path.join(d, n));
  assert.deepEqual(on('a b.png'), { cmd: 'xdg-open', args: [path.join(d, 'a b.png')], folder: false });
  assert.deepEqual(on('folder').args, [path.join(d, 'folder')]);
  for (const n of ['run.sh', 'x.desktop', 'page.html', 'LICENSE']) assert.deepEqual([on(n).args, on(n).folder], [[d], true], n);
  assert.deepEqual(on('run.sh', 'win32'), { cmd: 'notepad.exe', args: [path.join(d, 'run.sh')], folder: false });
  assert.deepEqual(on('run.sh', 'darwin').args, ['-t', path.join(d, 'run.sh')], 'as text, never run');
  editor = 'my.desktop';
  for (const n of text) assert.deepEqual(on(n), { cmd: 'gtk-launch', args: ['my.desktop', path.join(d, n)], folder: false }, n);
  for (const p of ['linux', 'win32', 'darwin']) for (const n of ['program', 'x.desktop']) assert.equal(on(n, p).folder, true, `${n} on ${p}`);
  assert.deepEqual(on('Some.app', 'darwin').args, ['-R', path.join(d, 'Some.app')]);
  if (process.platform !== 'win32') {
    fs.symlinkSync(path.join(d, 'run.sh'), path.join(d, 'nice.png'));
    assert.equal(on('nice.png').cmd, 'gtk-launch', 'a name can’t hide what it is');
    assert.equal(place(at('folder').replace('file://', 'file://mine'), { platform: 'linux', host: 'Mine' }).folder, false);
  }
  assert.match(on('gone.png').error, /isn’t there/);
  assert.match(place('file://server/share/x.png', { host: 'Mine' }).error, /another computer/);
  for (const u of ['javascript:alert(1)', 'https://example.com', '', null]) assert.ok(place(u).error, String(u));
});
test('a file dropped on a terminal: a copy with a harmless name, only with the key, gone with the terminal', async (t) => {
  assert.equal(tidyName('../../etc/My photo $(rm).PNG'), 'My-photo-rm-.PNG');
  assert.equal(tidyName('C:\\x\\-rf.png'), 'rf.png');
  assert.equal(tidyName('..'), 'file');
  assert.equal(tidyName('猫.png'), '猫.png');
  assert.equal(typed("/a b/it's.png", false), "/a\\ b/it\\'s.png");
  assert.equal(typed('C:\\a b\\x.png', true), '"C:\\a b\\x.png"');
  if (missing()) return t.skip(missing());
  const d = tmp(),
    dropDir = path.join(d, 'dropped'),
    old = path.join(dropDir, 'a'.repeat(12)),
    seen = [],
    o = createOffice({ token: 't', terminal: () => true, dropDir, show: (u) => (seen.push(u), { folder: true }) }),
    url = `http://127.0.0.1:${await o.listen(0)}/api/terminal`,
    put = async (q, body, key = o.control.key) => {
      const r = await fetch(`${url}/drop?${q}`, { method: 'POST', headers: { 'x-office-key': key, 'content-type': 'application/octet-stream' }, body });
      return [r.status, await r.json()];
    },
    most = TERM.drop;
  try {
    fs.mkdirSync(old, { recursive: true });
    const { id } = o.terminals.open({ cwd: d }),
      dir = path.join(dropDir, id),
      body = Buffer.alloc(3e5, 7);
    assert.equal((await put(`id=${id}&name=a.png`, body, 't'))[0], 401);
    assert.equal((await put('id=../..&name=a.png', body))[0], 409);
    assert.ok(!fs.existsSync(dir));
    assert.deepEqual(await put(`id=${id}&name=a%20b.png`, body), [200, { text: typed(path.join(dir, 'a-b.png')) }]);
    assert.deepEqual(await put(`id=${id}&name=a%20b.png`, 'x'), [200, { text: typed(path.join(dir, 'a-b-2.png')) }]);
    assert.ok(fs.readFileSync(path.join(dir, 'a-b.png')).equals(body));
    if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(dir, 'a-b.png')).mode & 0o777, 0o600);
    assert.ok(!fs.existsSync(old), 'left by an office that was killed');
    TERM.drop = 1000;
    assert.match((await put(`id=${id}&name=big.png`, body).catch(() => [0, { error: 'too large' }]))[1].error, /too large/);
    assert.deepEqual(fs.readdirSync(dir).sort(), ['a-b-2.png', 'a-b.png']);
    const show = (key) => fetch(`${url}/show`, { method: 'POST', headers: { 'x-office-key': key, 'content-type': 'application/json' }, body: '{"url":"file:///x"}' });
    assert.equal((await show('t')).status, 401);
    assert.deepEqual([await (await show(o.control.key)).json(), seen], [{ folder: true }, ['file:///x']]);
    o.terminals.do('close', { id });
    assert.ok(!fs.existsSync(dir));
  } finally {
    TERM.drop = most;
    await o.close();
    fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test('the terminal’s keys: Enter and Shift+Enter differ when a program asks, and shortcuts are those of Ghostty', () => {
  const key = (k, code = '', mods = '') => ({ key: k, code, ctrlKey: mods.includes('c'), altKey: mods.includes('a'), shiftKey: mods.includes('s'), metaKey: mods.includes('m') });
  assert.equal(coded(key('Enter')), '');
  assert.equal(coded(key('Enter', 'Enter', 's')), '\x1b[13;2u');
  assert.equal(coded(key('Escape')), '\x1b[27u');
  assert.equal(coded(key('c', 'KeyC', 'c')), '\x1b[99;5u');
  assert.equal(coded(key('?', 'Slash', 'cs')), '\x1b[47;6u');
  assert.equal(coded(key('å', 'KeyA', 'a')), '\x1b[97;3u', 'Option on a Mac');
  for (const e of [key('a', 'KeyA'), key('A', 'KeyA', 's'), key('ArrowUp', 'ArrowUp', 'c'), key('Shift', 'ShiftLeft', 's'), { ...key('q', 'KeyQ', 'ca'), getModifierState: () => true }]) assert.equal(coded(e), '');
  const k = new Keys();
  k.push('normal', 5);
  assert.equal(k.now('normal'), 1, 'only what it can do');
  assert.equal(k.now('alternate'), 0);
  k.push('normal', 0);
  k.pop('normal', 1);
  assert.equal(k.now('normal'), 1);
  k.pop('normal', 9);
  assert.equal(k.now('normal'), 0);
  const cut = (...x) => shortcut(key(...x), { tabs: 3, two: true });
  assert.deepEqual(cut('Tab', 'Tab', 'c'), ['tab', 1]);
  assert.deepEqual(cut('T', 'KeyT', 'cs'), ['new']);
  assert.deepEqual(cut('2', 'Digit2', 'a'), ['go', 2]);
  assert.deepEqual(cut('9', 'Digit9', 'a'), ['go', 3]);
  assert.equal(cut('5', 'Digit5', 'a'), null);
  assert.equal(shortcut(key('2', 'Digit2', 'a')), null, 'one tab: the shell gets it');
  for (const c of 'abcdefghijklmnopqrstuvwxyz') assert.equal(cut(c, `Key${c.toUpperCase()}`, 'c'), null, 'Ctrl and a letter belong to the shell');
  assert.deepEqual(maybeFiles('at site/js/a.js:12:3, see https://x.example/y (README.md) 1.18.0 and.').map((x) => x.text), ['site/js/a.js', 'README.md']);
});
test('a long session: what a program switched on still counts after its old output is gone', () => {
  const w = new Switches(),
    take = (s) => w.take(Buffer.from(s, 'latin1')).toString('latin1');
  assert.equal(take('hi\x1b[?2004h\x1b[?1049;1006h\x1b[>5u\x1b[?25l\x1b]0;my title\x07\x1b[?2026h'), '');
  assert.equal(w.again().toString(), '\x1b[?2004h\x1b[?1049h\x1b[?1006h\x1b[?25l\x1b[>5u\x1b]2;my title\x07');
  assert.equal(take('text\x1b[?10'), '\x1b[?10', 'half a code goes to what comes next');
  assert.equal(take('text\xe7\x8c'), '\xe7\x8c', 'half a letter too');
  take('\x1b[?1049l\x1b[?1006l\x1b[?25h\x1b[<u');
  assert.equal(w.again().toString(), '\x1b[?2004h\x1b]2;my title\x07');
  take('\x1bc');
  assert.equal(w.again().length, 0);
});
test('a shell: the folder follows cd, names of files are found there, and exit takes its tab along', async (t) => {
  if (missing() || process.platform !== 'linux') return t.skip('only Linux tells the folder');
  const d = fs.realpathSync(tmp()),
    o = createOffice({ token: 't', terminal: () => true }),
    until = async (f, what) => {
      for (let i = 0; i < 100; i++) {
        if (f()) return;
        await new Promise((ok) => setTimeout(ok, 50));
      }
      assert.fail(what);
    };
  fs.mkdirSync(path.join(d, 'sub'));
  fs.writeFileSync(path.join(d, 'sub', 'a.js'), '');
  try {
    const { id } = o.terminals.open({ cwd: d }),
      type = (text) => o.terminals.do('write', { id, text });
    await until(() => o.terminals.all.get(id).pid, 'it starts');
    type('cd sub\n');
    await until(() => o.terminals.list()[0].folder === 'sub', 'the folder');
    assert.deepEqual(o.terminals.do('files', { id, words: ['a.js', 'b.js', '../sub', 7, '//server/x'] }).list, [pathToFileURL(path.join(d, 'sub/a.js')).href, null, pathToFileURL(path.join(d, 'sub')).href, null, null]);
    await new Promise((ok) => setTimeout(ok, 1000));
    type('exit\n');
    await until(() => !o.terminals.all.size, 'the tab goes');
  } finally {
    await o.close();
    fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test('whose turn it is: finished sessions count until you look at them, and come after questions, the longest first', () => {
  const s = (id, state, since, x = {}) => ({ id, name: id, parent: null, state, since, turns: 1, need: null, helpers: 0, text: '', ...x }),
    kept = new Map(),
    store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) },
    a = s('a', 'work', 1),
    b = s('b', 'idle', 50),
    c = s('c', 'failed', 20),
    d = s('d', 'need', 90, { need: 'x' });
  assert.deepEqual([a, b, c, d].map(finished), [false, true, true, false]);
  for (const x of [{ turns: 0 }, { helpers: 1 }, { parent: 'a' }, { text: 'Stopped, waiting for you' }]) assert.equal(finished(s('e', 'idle', 1, x)), false, JSON.stringify(x));
  const l = new Looked(store),
    order = (sel = '') => teamRows([a, b, c, d], new Set(), sel, (x) => l.yours(x)).map((x) => x.d.id).join('');
  assert.equal(order(), 'dcba');
  l.look(c, true);
  assert.equal(l.fresh(c), false);
  assert.equal(order('c'), 'dcba', 'it keeps its place while its panel is open');
  l.let('b');
  assert.equal(order('b'), 'dbac');
  assert.equal(new Looked(store).fresh(c), false, 'remembered after loading the page again');
  assert.equal(l.fresh({ ...c, since: 300 }), true, 'its next turn is new');
  l.take([a, b]);
  assert.equal(new Looked(store).fresh(c), true, 'nothing is kept about sessions that are gone');
  assert.deepEqual([...kept.values()].join().match(/[a-z]+/g), null, 'only ids and times');
});
test('notes on changes: each line has the number it has in the file, and the message names it', () => {
  const at = (d) => lineNumbers(d).map((l) => [l.n, l.gone]);
  assert.deepEqual(at('@@ -3,3 +3,3 @@ f() {\n a\n-b\n+c\n d\n@@ -20 +21,2 @@\n-x\n+--y\n+z\n\\ No newline at end of file'), [[0, false], [3, false], [4, true], [4, false], [5, false], [0, false], [20, true], [21, false], [22, false], [0, false]]);
  assert.deepEqual(at('+a\n+@@ -1 +9 @@\n+'), [[1, false], [2, false], [3, false]], 'a new file, also one that looks like a change itself');
  assert.deepEqual(at('old mode 100644\nnew mode 100755'), [[0, false], [0, false]]);
  const n = { path: 'src/a.ts', n: 4, gone: false, text: '+  c()', note: 'Why?\nSay it.' };
  assert.equal(message([n, { ...n, n: 9, gone: true, text: '-' }]), 'Notes on the changes in this folder:\n\n1. src/a.ts, line 4:\n   > c()\n   Why?\n   Say it.\n\n2. src/a.ts, line 9 before the change, which was removed (empty)\n   Why?\n   Say it.');
  assert.equal(message([]), '');
});
test('the end of a conversation: what you asked last, and the last words after it', () => {
  const m = (who, text) => ({ who, text });
  assert.deepEqual(last([m('you', '1'), m('agent', 'a'), m('you', '2'), m('agent', 'b'), m('step', 's'), m('agent', 'c'), m('step', 't')]), { asked: '2', said: 'c' });
  assert.deepEqual(last([m('agent', 'old'), m('you', '2')]), { asked: '2', said: '' }, 'never the answer to something else');
  assert.deepEqual(last([m('agent', 'x')]), { asked: '', said: 'x' });
  assert.deepEqual(last([]), { asked: '', said: '' });
});

test('what a turn did, in numbers: each file once, no refused change, and nothing while it runs', () => {
  const t = new Turns(),
    ev = (type, ts, x = {}) => t.feed({ type, ts, agent: 's', ...x }),
    edit = (n, text, ok = true) => (ev('tool.start', n, { kind: 'edit', call: `${n}`, text }), ev(ok ? 'tool.end' : 'tool.error', n + 1, { call: `${n}` }));
  ev('turn.start', 1000);
  edit(1010, 'Editing a.js');
  edit(1020, 'Editing a.js');
  edit(1030, 'Editing b.js');
  edit(1040, 'Editing c.js', false);
  ev('tool.start', 1050, { kind: 'run', text: 'Running npm test' });
  ev('tool.start', 1060, { kind: 'edit', agent: 's/1', parent: 's' });
  assert.equal(t.of('s'), null);
  ev('turn.end', 61000);
  assert.deepEqual(t.of('s'), { steps: 5, files: 2, ms: 60000 });
  ev('turn.start', 62000);
  ev('turn.end', 63000);
  assert.equal(t.of('s'), null, 'only talked');
  ev('agent.leave', 64000);
  assert.equal(t.all.size, 0);
});
test('changed lines: every line of both texts is there, whatever their size', () => {
  const both = (a, b) => {
    const l = changedLines(a, b);
    assert.equal(l.filter(([s]) => s !== '+').map(([, t]) => t).join('\n'), a);
    assert.equal(l.filter(([s]) => s !== '-').map(([, t]) => t).join('\n'), b);
    return l.map(([s, t]) => s + t).join('|');
  };
  assert.equal(both('a\nb\nc', 'a\nx\nc'), ' a|-b|+x| c');
  assert.equal(both('a', 'a\na'), ' a|+a');
  both('', 'new\n');
  both('gone', '');
  both('a\nb\na\nb', 'b\na\nb\na');
  both('  x\n\n', '\tx\n');
  both(Array.from({ length: 700 }, (_, i) => `a${i}`).join('\n'), Array.from({ length: 700 }, (_, i) => `b${i}`).join('\n'));
});
