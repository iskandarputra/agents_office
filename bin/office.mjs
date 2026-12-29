#!/usr/bin/env node
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { config, dataDir, ensureDir } from '../server/paths.mjs';
import { createOffice } from '../server/server.mjs';
import { TYPES } from '../server/events.mjs';
import * as C from '../server/connect.mjs';
import { canSeeSteps } from '../server/sources/antigravity.mjs';
import { ROLES, folders, role, rolesFile } from '../server/roles.mjs';
const [cmd = 'help', ...rest] = process.argv.slice(2),
  all = (n) => rest.flatMap((x, i) => (x === n && rest[i + 1] ? [rest[i + 1]] : [])),
  one = (n) => all(n)[0],
  has = (n) => rest.includes(n);
const VALUE = [
    '--port',
    '--dir',
    '--account',
    '--agent',
    '--name',
    '--text',
    '--kind',
    '--call',
    '--project',
    '--model',
    '--parent',
    '--source',
    '--job',
  ],
  known = {
    start: ['--port'],
    connect: ['--dir', '--account', '--detail', '--no-usage', '--control'],
    disconnect: ['--dir'],
    status: [],
    settings: ['--account', '--detail'],
    send: VALUE.slice(3),
    roles: [],
    help: [],
  };
const fail = (m) => {
    console.error(m);
    process.exit(1);
  },
  words = rest.filter((x, i) => !x.startsWith('--') && !VALUE.includes(rest[i - 1]));
if (Number(process.versions.node.split('.')[0]) < 20) fail(`This needs Node.js 20 or newer. You have ${process.versions.node}.`);
if (known[cmd])
  for (const x of rest)
    if (x.startsWith('--') && !known[cmd].includes(x))
      fail(`I don't know the option ${x}. Run "node bin/office.mjs help" to see them all.`);
const tool = () => {
  const t = { antigravity: 'agy' }[words[0]] || words[0] || 'claude';
  if (!C.TOOLS[t]) fail(`I can connect claude, codex or agy, not ${t}. For anything else, see docs/EVENTS.md.`);
  return t;
};
/** Which agy is installed, or nothing. */
const agyVersion = () => {
  const r = spawnSync('agy', ['--version'], { encoding: 'utf8', timeout: 8000, shell: process.platform === 'win32' });
  return /\d+\.\d+\.\d+/.exec(r.stdout || '')?.[0];
};
const linked = () => config().linked || [],
  remember = (t, d, on) => {
    const dir = path.dirname(C.file(d, t)),
      l = linked().filter((x) => !(x.tool === t && x.dir === dir));
    if (on) l.push({ tool: t, dir, ...(has('--no-usage') ? { usage: false } : {}), ...(has('--control') ? { control: true } : {}) });
    config({ linked: l });
  };
try {
  if (cmd === 'start') {
    const want = one('--port'),
      port = want === undefined ? config().port : Number(want);
    if (!Number.isInteger(port) || port < 1 || port > 65535) fail('The port must be a number from 1 to 65535.');
    const o = createOffice({
      token: config().token,
      usageToken: config().usageToken,
      log: path.join(ensureDir(), 'events.jsonl'),
      usageFile: path.join(ensureDir(), 'usage.jsonl'),
      workFile: path.join(ensureDir(), 'work.jsonl'),
      costsFile: path.join(ensureDir(), 'costs.json'),
      budgetFile: path.join(ensureDir(), 'budget.json'),
      litellm: process.env.LITELLM_BASE_URL && { url: process.env.LITELLM_BASE_URL, key: process.env.LITELLM_API_KEY },
      codex: linked()
        .filter((x) => x.tool === 'codex' && x.usage !== false)
        .map((x) => x.dir),
      agy:
        linked().some((x) => x.tool === 'agy' && x.usage !== false) ||
        (!linked().some((x) => x.tool === 'agy' && x.usage === false) && !!agyVersion()),
    });
    try {
      await o.listen(port);
    } catch (e) {
      fail(
        e.code === 'EADDRINUSE'
          ? `Port ${port} is already in use. The office may already be running at http://127.0.0.1:${port}. To use another port, add --port 4400.`
          : e.message,
      );
    }
    if (config().port !== port) {
      config({ port });
      if (linked().some((x) => x.tool === 'claude'))
        console.log('The port has changed. Run "node bin/office.mjs connect" again so that token counts find it.');
    }
    console.log(`The office is open at http://127.0.0.1:${port}\nLeave this window open. Press Ctrl+C to close the office.`);
    if (linked().some((x) => x.control))
      console.log(
        `\nTo answer and write to your sessions on the page, open it with this link instead:\n  http://127.0.0.1:${port}/#key=${o.control.key}\nIt works until the office closes. Whoever has it can let your agents run commands, so don't share it.`,
      );
    if (!linked().length)
      console.log('\nNothing is connected yet. To see your Claude Code sessions, run: node bin/office.mjs connect');
    let closing = false;
    const end = async () => {
      if (closing) process.exit(0);
      closing = true;
      await o.close();
      process.exit(0);
    };
    process.on('SIGINT', end);
    process.on('SIGTERM', end);
  } else if (cmd === 'connect') {
    config();
    const t = tool(),
      d = all('--dir');
    if (!d.length) d.push(C.defaultDir(t));
    if (one('--account') && d.length > 1) fail('Use --account with one --dir at a time.');
    if (has('--control') && t !== 'claude')
      fail(`Answering from the page works with Claude Code only. Connect ${C.TOOLS[t].name} without --control to watch it.`);
    const steps = t === 'agy' ? agyVersion() : undefined;
    for (const x of d) {
      const r = C.connect(x, {
        tool: t,
        account: one('--account'),
        detail: has('--detail'),
        data: process.env.AGENT_OFFICE_DIR && path.resolve(process.env.AGENT_OFFICE_DIR),
        usage: !has('--no-usage'),
        control: has('--control'),
        steps: canSeeSteps(steps),
        port: config().port,
        usageToken: config().usageToken,
      });
      remember(t, x, true);
      for (const m of r.skipped) console.log(`  Left out ${m}.`);
      console.log(
        `Connected ${C.TOOLS[t].name}: ${r.file}${r.backup ? `\n  Your earlier settings are saved in ${r.backup}` : ''}`,
      );
    }
    if (t === 'claude' && !has('--no-usage'))
      console.log(
        "Usage is on: your plan limits come from the status line, token counts from Claude Code's own telemetry. Both go only to this computer.",
      );
    if (t === 'agy') {
      console.log(
        canSeeSteps(steps)
          ? `Found agy ${steps}. Sessions you start from now on will show. Type /hooks in agy to see the office there.`
          : `${steps ? `Your agy ${steps} is older than 1.5.30` : "I couldn't find out which agy you have"}, so the office leaves out what it does step by step: older versions refuse a step when a hook has no opinion. With 1.5.30 or newer, run this command again.`,
      );
      console.log("agy doesn't tell anybody when it waits for a permission, so nobody waves for that.");
    }
    if (has('--control'))
      console.log(
        `You can now answer questions and write to these sessions on the page. Start the office again and open the link it prints. Sessions that are open already need a restart.\nTo take this back, run connect without --control.`,
      );
    if (t === 'codex')
      console.log(
        'Codex asks you to approve new hooks once. Open Codex, type /hooks, and trust the ones that end in office-hook.mjs.',
      );
    console.log(
      has('--detail')
        ? 'Your messages and task names will show in the office. They stay on this computer.'
        : 'The office gets tool names, file names, site names and the first word of commands. It never gets your messages, code or answers.',
    );
  } else if (cmd === 'disconnect') {
    const d = all('--dir'),
      l = d.length
        ? d.map((dir) => ({ tool: tool(), dir }))
        : words.length
          ? linked().filter((x) => x.tool === tool())
          : linked();
    if (!l.length) l.push({ tool: tool(), dir: C.defaultDir(tool()) });
    for (const x of l) {
      const r = C.disconnect(x.dir, x.tool);
      remember(x.tool, x.dir, false);
      console.log(
        r.changed
          ? `Disconnected ${C.TOOLS[x.tool].name}: ${r.file}\n  The version before this is saved in ${r.backup}`
          : `Nothing to remove in ${r.file}`,
      );
    }
  } else if (cmd === 'settings')
    console.log(
      JSON.stringify(
        C.settings({
          tool: tool(),
          steps: true,
          account: one('--account'),
          detail: has('--detail'),
          data: process.env.AGENT_OFFICE_DIR && path.resolve(process.env.AGENT_OFFICE_DIR),
        }),
        null,
        2,
      ),
    );
  else if (cmd === 'status') {
    const c = config();
    if (!linked().length) console.log('Nothing is connected yet.');
    for (const x of linked()) {
      let on = false,
        may = false;
      try {
        on = C.connected(x.dir, x.tool);
        may = x.tool === 'claude' && C.controlled(x.dir, x.tool);
      } catch {
        /* unreadable */
      }
      console.log(`${C.TOOLS[x.tool].name}: ${on ? 'connected' : 'not connected any more'}${may ? ', and you can answer from the page' : ''} (${C.file(x.dir, x.tool)})`);
    }
    try {
      const s = await (await fetch(`http://127.0.0.1:${c.port}/api/state`, { signal: AbortSignal.timeout(1500) })).json();
      console.log(
        `The office is running at http://127.0.0.1:${c.port} with ${s.agents.length} agent${s.agents.length === 1 ? '' : 's'}.`,
      );
      for (const a of s.agents) console.log(`  ${a.name}: ${a.text}`);
    } catch {
      console.log("The office isn't running. Start it with: node bin/office.mjs start");
    }
  } else if (cmd === 'roles') {
    const f = rolesFile(ensureDir()),
      fresh = !fs.existsSync(f);
    if (fresh) fs.writeFileSync(f, JSON.stringify({ folders: {} }, null, 2) + '\n', { mode: 0o600 });
    else
      try {
        JSON.parse(fs.readFileSync(f, 'utf8'));
      } catch (e) {
        fail(`${f} isn't valid JSON, so nobody has a role now. ${e.message}`);
      }
    const L = Object.entries(folders(dataDir()));
    console.log(`${fresh ? 'Made' : 'Roles are in'} ${f}\n`);
    for (const [k, v] of L) console.log(`  ${k}: ${ROLES[role(v)] || role(v) || 'no role'}`);
    if (!L.length)
      console.log(`Add your project folders to it, for example:

  { "folders": {
      "~/work/firmware": "embedded",
      "~/work/boards": "electronics",
      "~/work/warehouse": "fleet" } }`);
    console.log(`\nRoles you can use: ${Object.keys(ROLES).join(', ')}, or your own words.
Folders inside a listed folder have the same role. A folder that isn't listed has none.
A change shows with the next thing a session does.`);
  } else if (cmd === 'send') {
    const type = words[0],
      name = one('--name'),
      agent = one('--agent') || name;
    if (!TYPES.has(type))
      fail(
        `Say what happened, for example: send tool.start --name "Backup" --text "Copying files"\nIt can be one of: ${[...TYPES].join(', ')}`,
      );
    if (!agent) fail('Add --name so the office knows who this is about.');
    const e = { type, agent, name, source: one('--source') || 'script' };
    for (const k of ['text', 'kind', 'call', 'project', 'model', 'parent']) if (one('--' + k)) e[k] = one('--' + k);
    if (one('--job')) e.job = role(one('--job')) || 'none';
    const b = JSON.stringify(e),
      c = config();
    const r = http.request(
      {
        host: '127.0.0.1',
        port: c.port,
        path: '/api/events',
        method: 'POST',
        timeout: 1500,
        headers: {
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(b),
          authorization: `Bearer ${c.token}`,
        },
      },
      (s) => {
        s.resume();
        if (s.statusCode !== 200) fail('The office did not accept that.');
      },
    );
    r.on('timeout', () => r.destroy());
    r.on('error', () => {
      /* the office is closed: scripts carry on as normal */
    });
    r.end(b);
  } else {
    console.log(`Agent office

  start [--port 4317]          Open the office on this computer
  connect [claude|codex|agy]   Let the office see that tool's activity. Without a name it's Claude Code
          [--dir FOLDER]       A different settings folder. Repeat it for more than one account
          [--account NAME]     What to call this account in the office
          [--detail]           Also show your messages and task names
          [--control]          Also answer and write to sessions on the page (Claude Code)
          [--no-usage]         Leave out plan limits and token counts
  disconnect [claude|codex|agy]
                               Remove the office from their settings
  roles                        Choose a role for each project folder
  status                       Check what is connected and running
  settings [claude|codex|agy]  Print the settings instead of changing any file
  send TYPE --name WHO [...]   Report something from your own script. See docs/EVENTS.md

The office keeps its own files in ${dataDir()}.`);
    if (!['help', '--help', '-h'].includes(cmd)) process.exit(1);
  }
} catch (e) {
  fail(e.message);
}
