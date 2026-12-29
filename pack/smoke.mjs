// Checks a built app the way a person uses it: open it, connect Claude Code on the setup page, and see a session come in.
//   node pack/smoke.mjs FOLDER      the folder that holds node and app
// Everything goes to empty folders, never to real settings.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const at = path.resolve(process.argv[2]),
  node = path.join(at, process.platform === 'win32' ? 'node.exe' : 'node'),
  bin = path.join(at, 'app', 'bin', 'office.mjs'),
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'office smoke ')), // with spaces, like many real names
  claude = path.join(tmp, 'claude'),
  env = { ...process.env, AGENT_OFFICE_DIR: path.join(tmp, 'data'), CLAUDE_CONFIG_DIR: claude },
  port = 4700 + Math.floor(Math.random() * 200),
  url = `http://127.0.0.1:${port}`,
  wait = (ms) => new Promise((ok) => setTimeout(ok, ms)),
  state = async () => (await fetch(`${url}/api/state`)).json(),
  up = async () => {
    for (let i = 0; i < 80; i++) {
      try {
        return await state();
      } catch {
        await wait(250);
      }
    }
    throw new Error('The office did not start.');
  },
  post = async (what, j) =>
    fetch(`${url}/api/setup/${what}`, { method: 'POST', headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', 'x-office-key': key }, body: JSON.stringify(j) }).then(async (r) => {
      const x = await r.json();
      assert.equal(r.status, 200, JSON.stringify(x));
      return x;
    });
fs.mkdirSync(claude);
const office = spawn(node, [bin, 'app', '--no-window', '--port', String(port)], { env, stdio: ['ignore', 'pipe', 'inherit'] });
let out = '',
  key = '';
office.stdout.on('data', (d) => (out += d));
try {
  await up();
  for (let i = 0; i < 40 && !key; i++) {
    await wait(100);
    key = /#key=([0-9a-f]+)/.exec(out)?.[1] || '';
  }
  assert.equal((await fetch(url)).status, 200);
  const s = await post('connect', { tool: 'claude' });
  assert.equal(s.tools.find((t) => t.id === 'claude').connected, true);
  const hook = JSON.parse(fs.readFileSync(path.join(claude, 'settings.json'), 'utf8')).hooks.UserPromptSubmit[0].hooks[0].command,
    { kind } = JSON.parse(fs.readFileSync(path.join(at, 'app', 'packed.json'), 'utf8'));
  console.log(`hook: ${hook}`);
  if (['appimage', 'mac'].includes(kind)) assert.ok(hook.includes('runtime'), 'the hooks need a place that stays');
  // Claude Code runs hooks in a shell; on Windows that is Git Bash
  const sh = process.platform === 'win32' ? 'C:\\Program Files\\Git\\bin\\bash.exe' : '/bin/sh',
    r = spawnSync(sh, ['-c', hook], { env, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: 's1', cwd: path.join(tmp, 'shop-api'), prompt: 'PRIVATE' }) });
  assert.deepEqual([r.status, r.stdout, r.stderr], [0, '', '']);
  await wait(300);
  const { agents } = await state();
  assert.deepEqual(agents.map((a) => [a.project, a.state]), [['shop-api', 'think']]);
  assert.ok(!JSON.stringify(agents).includes('PRIVATE'));
  // a terminal: open one, type something, and see the answer of a real shell
  const term = (p, body) => fetch(`${url}/api/terminal${p}`, { method: body ? 'POST' : 'GET', headers: { 'x-office-key': key, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }),
    stream = await term('/stream');
  let shown = '';
  (async () => {
    let rest = '';
    for await (const c of stream.body.pipeThrough(new TextDecoderStream())) {
      const l = (rest + c).split('\n\n');
      rest = l.pop();
      for (const m of l.filter((x) => x.startsWith('data: ')).map((x) => JSON.parse(x.slice(6)))) if (m.d) shown += Buffer.from(m.d, 'base64');
    }
  })().catch(() => {});
  const opened = await (await term('/open', { cwd: tmp, cols: 90, rows: 25 })).json();
  assert.ok(opened.id, JSON.stringify(opened));
  await term('/write', { id: opened.id, text: process.platform === 'win32' ? 'echo "sum=$(40+2) $env:AGENT_OFFICE_TERMINAL"\r' : 'echo "sum=$((40+2)) $AGENT_OFFICE_TERMINAL"\r' });
  for (let i = 0; i < 120 && !shown.includes(`sum=42 ${opened.id}`); i++) await wait(250);
  assert.ok(shown.includes(`sum=42 ${opened.id}`), `The terminal said: ${JSON.stringify(shown.slice(-800))}`);
  assert.equal((await term('/size', { id: opened.id, cols: 100, rows: 30 })).status, 200);
  assert.equal((await term('/close', { id: opened.id })).status, 200);
  await wait(1000);
  console.log('The terminal works.');
  // the icon near the clock starts, takes a line and leaves. Linux needs a desktop for it
  const { helper } = await import(pathToFileURL(path.join(at, 'app', 'server', 'tray.mjs')).href),
    icon = process.platform !== 'linux' && helper();
  if (process.platform !== 'linux') {
    assert.ok(icon, 'the program for the icon is missing');
    const c = spawn(icon.cmd, icon.args, { stdio: ['pipe', 'pipe', 'inherit'] });
    let said = '';
    c.stdout.on('data', (d) => (said += d));
    for (let i = 0; i < 60 && !said.includes('ready'); i++) await wait(250);
    assert.match(said, /^ready/);
    c.stdin.write('2\t2 sessions need you\tQuit\n');
    await wait(500);
    assert.equal(c.exitCode, null);
    c.stdin.end();
    await Promise.race([new Promise((ok) => c.on('exit', ok)), wait(5000).then(() => (c.kill(), Promise.reject(new Error('The icon stayed.'))))]);
    console.log('The icon works.');
  }
  // starting with the computer changes a real setting, so only on a machine that is thrown away afterwards
  if (process.env.CI) {
    const A = await import(pathToFileURL(path.join(at, 'app', 'server', 'autostart.mjs')).href),
      e = A.entry(),
      steps = [A.setAutostart(true, e), A.autostart(e).on, A.setAutostart(false, e), A.autostart(e).on];
    assert.deepEqual(steps, ['', true, '', false], JSON.stringify([e, steps]));
    console.log('Starting with the computer works.');
  }
  await post('disconnect', { tool: 'claude' });
  assert.ok(!fs.readFileSync(path.join(claude, 'settings.json'), 'utf8').includes('office-hook'));
  await post('quit', {});
  await new Promise((ok, no) => {
    office.on('exit', ok);
    setTimeout(() => no(new Error('It did not close.')), 5000);
  });
  console.log('The app opens, connects, shows a session and closes.');
} finally {
  office.kill();
}
