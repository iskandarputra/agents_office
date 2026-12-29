// Checks a built app the way a person uses it: open it, connect Claude Code on the setup page, and see a session come in.
//   node pack/smoke.mjs FOLDER      the folder that holds node and app
// Everything goes to empty folders, never to real settings.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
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
