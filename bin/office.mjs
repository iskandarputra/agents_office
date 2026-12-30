#!/usr/bin/env node
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { PORT, config, dataDir, ensureDir } from '../server/paths.mjs';
import { createOffice } from '../server/server.mjs';
import { TYPES } from '../server/events.mjs';
import * as C from '../server/connect.mjs';
import { canSeeSteps } from '../server/sources/antigravity.mjs';
import * as S from '../server/setup.mjs';
import { openWindow, openWeb, openFile } from '../server/window.mjs';
import { packed, settle } from '../server/runtime.mjs';
import { Lock } from '../server/lock.mjs';
import { ROLES, folders, role, rolesFile } from '../server/roles.mjs';
const [cmd = 'app', ...rest] = process.argv.slice(2),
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
    '--quiet',
    '--key',
  ],
  known = {
    app: ['--port', '--no-window', '--background'],
    start: ['--port'],
    stop: ['--port'],
    connect: ['--dir', '--account', '--detail', '--no-usage', '--control'],
    disconnect: ['--dir'],
    status: [],
    settings: ['--account', '--detail'],
    send: VALUE.slice(3, -2),
    roles: [],
    lock: [],
    computers: [],
    join: ['--key', '--port'],
    leave: [],
    phone: ['--quiet'],
    github: [],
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
  if (!C.TOOLS[t]) fail(`I can connect ${Object.keys(C.TOOLS).join(', ')}, not ${t}. For anything else, see docs/EVENTS.md.`);
  return t;
};
const linked = S.linked;
/** Whoever answers at a port: the office, something else, or nobody. */
const there = async (port) => {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/state`, { signal: AbortSignal.timeout(1500) });
    return Array.isArray((await r.json()).agents) ? 'office' : 'other';
  } catch (e) {
    return e.cause?.code === 'ECONNREFUSED' ? '' : 'other';
  }
};
const version = () => {
  try {
    return JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  } catch {
    return ''; // an update is just replacing it
  }
};
const make = async (quit, restart = null) => {
  const agyThere = !!(await S.agyVersion());
  return createOffice({
    token: config().token,
    usageToken: config().usageToken,
    log: path.join(ensureDir(), 'events.jsonl'),
    usageFile: path.join(ensureDir(), 'usage.jsonl'),
    workFile: path.join(ensureDir(), 'work.jsonl'),
    costsFile: path.join(ensureDir(), 'costs.json'),
    openFile: path.join(ensureDir(), 'terminals.json'),
    tasksFile: path.join(ensureDir(), 'tasks.json'),
    budgetFile: path.join(ensureDir(), 'budget.json'),
    computers: () => config().computers || [],
    phone: () => config().phone,
    github: { repos: () => config().github || [] },
    litellm: process.env.LITELLM_BASE_URL && { url: process.env.LITELLM_BASE_URL, key: process.env.LITELLM_API_KEY },
    // asked each time, so that connecting on the page counts at once
    codex: () =>
      linked()
        .filter((x) => x.tool === 'codex' && x.usage !== false)
        .map((x) => x.dir),
    agy: () => linked().some((x) => x.tool === 'agy' && x.usage !== false) || (!linked().some((x) => x.tool === 'agy') && agyThere),
    setup: S,
    quit,
    restart,
    lock: { file: path.join(ensureDir(), 'lock.json') },
    termconf: { file: path.join(dataDir(), 'terminal.conf') },
    terminal: () => config().terminal !== false,
    tray: () => config().tray !== false && !has('--no-window'),
    pluginDir: path.join(dataDir(), 'plugins'),
    updates: { version: version(), installed: version, kind: packed()?.kind || null, on: () => config().updates !== false },
    web: openWeb,
    show: openFile,
    dropDir: path.join(dataDir(), 'dropped'),
    window: (code) => openWindow(`http://127.0.0.1:${config().port}/#open=${code}`),
  });
};
const stopWith = (o) => {
  let closing = false,
    after = null;
  const end = async () => {
    if (closing) process.exit(0);
    closing = true;
    await o().close();
    after?.();
    process.exit(0);
  };
  process.on('SIGINT', end);
  process.on('SIGTERM', end);
  process.on('SIGHUP', end); // the terminal it was started in was closed
  /** Closes this office and starts the one that is installed now. Only after closing: the new one would leave to an office that is still there. */
  end.again = () => {
    after = () => spawn(process.execPath, [process.argv[1], 'app', ...rest.filter((x) => x !== '--background')], { detached: true, stdio: 'ignore' }).unref();
    return end();
  };
  return end;
};
const joined = () =>
  config().joined &&
  fail(`This computer reports to the office on your other one, as "${config().joined}". Open http://127.0.0.1:${config().port} while the tunnel is up. To have an office here instead, run: node bin/office.mjs leave`);
const mine = (port, o) => `http://127.0.0.1:${port}/#key=${o.control.key}`,
  SECRET = "The link works until the office closes. Whoever has it can let your agents run commands, so don't share it.";
/** Asks the office on this port to close: 'closed', 'opened' when terminals run in it and it showed its window instead, or 'no'. */
async function leave(port) {
  const r = await fetch(`http://127.0.0.1:${port}/api/quit`, { method: 'POST', headers: { authorization: `Bearer ${config().token}` } }).catch(() => null);
  if (!r?.ok) return 'no';
  if ((await r.json().catch(() => ({}))).opened) return 'opened';
  for (let i = 0; i < 40 && (await there(port)); i++) await new Promise((ok) => setTimeout(ok, 100));
  return 'closed';
}
/** Starts the office if it isn't running and opens it in its own window. This is what the installed app does. */
async function app() {
  joined();
  const c = config(),
    place = settle();
  if (place) C.place(place);
  let port = one('--port') ? Number(one('--port')) : c.port || PORT;
  if (!Number.isInteger(port) || port < 1 || port > 65535) fail('The port must be a number from 1 to 65535.');
  const show = async (hash = '') => {
    const url = `http://127.0.0.1:${port}/${hash}`;
    return !has('--no-window') && openWindow(url);
  };
  if (has('--background') && (await there(port)) === 'office') return; // started with the computer, and somebody was faster
  if ((await there(port)) === 'office') {
    // the page's key is only in the running program, which gives it to nobody. So for a window that can do more than watch, start afresh
    const r = await leave(port);
    if (r === 'no') return show();
    if (r === 'opened') return; // terminals are open there, so it stays and has opened the window
  }
  // on another port than last time: the one from before must not go on beside this one, with the same files
  if (c.port && c.port !== port && (await there(c.port)) === 'office' && (await leave(c.port)) === 'opened') return;
  let o;
  const end = stopWith(() => o);
  o = await make(end, has('--no-window') ? null : end.again);
  for (let i = 0; ; i++)
    try {
      await o.listen(port);
      break;
    } catch (e) {
      if (e.code !== 'EADDRINUSE' || i > 20) throw e;
      // started twice at the same moment, and the other one was faster. Two would write the same files
      if ((await there(port)) === 'office') {
        if (!has('--background')) await show();
        process.exit(0);
      }
      port++; // something else has it
    }
  if (c.port !== port || place || packed()) {
    config({ port });
    // the tools hold the port and the place of the hooks. Only what isn't right any more is written again
    for (const x of linked())
      try {
        if (C.connected(x.dir, x.tool) && (c.port !== port || !C.current(x.dir, x.tool))) await S.renew(x);
      } catch {
        // an unreadable settings file: Set up says so
      }
  }
  if (has('--background')) return; // it says nothing: what a program prints at the start can end up in a file, and the link has the key
  if (await show(`#open=${o.control.once()}`)) console.log(`The office is open at http://127.0.0.1:${port}\nLeave this running. Press Ctrl+C to close the office.`);
  else console.log(`The office is running. Open it in a browser with this link:\n  ${mine(port, o)}\n${SECRET}\nPress Ctrl+C to close the office.`);
}
try {
  if (cmd === 'app') await app();
  else if (cmd === 'start') {
    joined();
    const want = one('--port'),
      port = want === undefined ? config().port : Number(want);
    if (!Number.isInteger(port) || port < 1 || port > 65535) fail('The port must be a number from 1 to 65535.');
    // the one that runs already uses the same files
    if (port !== config().port && (await there(config().port)) === 'office')
      fail(`The office is already running at http://127.0.0.1:${config().port}. To close it, run: node bin/office.mjs stop\nFor a second one with files of its own, set AGENT_OFFICE_DIR to another folder.`);
    let o;
    stopWith(() => o);
    o = await make(null);
    try {
      await o.listen(port);
    } catch (e) {
      fail(
        e.code === 'EADDRINUSE'
          ? (await there(port)) === 'office'
            ? `The office is already running at http://127.0.0.1:${port}. It goes on when its window is closed. To close it, run: node bin/office.mjs stop`
            : `Another program uses port ${port}. To use another port, add --port 4400.`
          : e.message,
      );
    }
    if (config().port !== port) {
      config({ port });
      if (linked().some((x) => x.tool === 'claude'))
        console.log('The port has changed. Run "node bin/office.mjs connect" again so that token counts find it.');
    }
    console.log(`The office is open at http://127.0.0.1:${port}\nLeave this window open. Press Ctrl+C to close the office.`);
    console.log(`\nTo set it up and answer your sessions on the page, open it with this link instead:\n  ${mine(port, o)}\n${SECRET}`);
    if (!linked().length) console.log('\nNothing is connected yet. Use that link, or run: node bin/office.mjs connect');
  } else if (cmd === 'stop') {
    const port = one('--port') ? Number(one('--port')) : config().port;
    if ((await there(port)) !== 'office') console.log(`No office is running at http://127.0.0.1:${port}.`);
    else
      console.log(
        {
          closed: 'The office is closed. Your agents carry on as normal.',
          opened: 'Something runs in its terminals, so it stays open and has shown its window. Close it there: Settings, Set up, Quit.',
          no: 'That office was started in a terminal. Close it there with Ctrl+C.',
        }[await leave(port)],
      );
  } else if (cmd === 'connect') {
    config();
    const t = tool(),
      d = all('--dir');
    if (!d.length) d.push(C.defaultDir(t));
    const away = !!config().joined; // limits and answering stay with the office's own computer
    if (away && has('--control')) fail('Sessions on a joined computer can be watched, not answered. Leave out --control.');
    if (one('--account') && d.length > 1) fail('Use --account with one --dir at a time.');
    if (has('--control') && !['claude', 'opencode'].includes(t))
      fail(`Answering from the page works with Claude Code and OpenCode. Connect ${C.TOOLS[t].name} without --control to watch it.`);
    const steps = t === 'agy' ? await S.agyVersion() : undefined;
    for (const x of d) {
      const r = await S.connect(t, x, { account: one('--account'), detail: has('--detail'), usage: !has('--no-usage'), control: has('--control'), steps: canSeeSteps(steps) });
      for (const m of r.skipped) console.log(`  Left out ${m}.`);
      console.log(
        `Connected ${C.TOOLS[t].name}: ${r.file}${r.backup ? `\n  Your earlier settings are saved in ${r.backup}` : ''}`,
      );
    }
    if (t === 'claude' && !has('--no-usage') && !away)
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
      const r = S.disconnect(x.tool, x.dir);
      console.log(
        r.changed
          ? `Disconnected ${C.TOOLS[x.tool].name}: ${r.file}${r.backup ? `\n  The version before this is saved in ${r.backup}` : ''}`
          : `Nothing to remove in ${r.file}`,
      );
    }
  } else if (cmd === 'settings') {
    const s = C.settings({
      tool: tool(),
      steps: true,
      account: one('--account'),
      detail: has('--detail'),
      data: process.env.AGENT_OFFICE_DIR && path.resolve(process.env.AGENT_OFFICE_DIR),
    });
    console.log(typeof s === 'string' ? s : JSON.stringify(s, null, 2)); // OpenCode and Copilot CLI have a file for it
  } else if (cmd === 'status') {
    const c = config();
    if (!linked().length) console.log('Nothing is connected yet.');
    for (const x of linked()) {
      let on = false,
        may = false;
      try {
        on = C.connected(x.dir, x.tool);
        may = ['claude', 'opencode'].includes(x.tool) && C.controlled(x.dir, x.tool);
      } catch {
        /* unreadable */
      }
      console.log(`${C.TOOLS[x.tool].name}: ${on ? 'connected' : 'not connected any more'}${may ? ', and you can answer from the page' : ''} (${C.file(x.dir, x.tool)})`);
    }
    for (const t of ['claude', 'codex'])
      for (const x of S.accounts(t)) if (!x.main && !x.connected && !linked().some((y) => y.tool === t && y.dir === x.dir)) console.log(`${C.TOOLS[t].name}: another account in ${x.dir}, not connected`);
    try {
      const s = await (await fetch(`http://127.0.0.1:${c.port}/api/state`, { signal: AbortSignal.timeout(1500) })).json();
      console.log(
        s.locked
          ? `The office is running at http://127.0.0.1:${c.port}, and it's locked.`
          : `The office is running at http://127.0.0.1:${c.port} with ${s.agents.length} agent${s.agents.length === 1 ? '' : 's'}.`,
      );
      for (const a of s.agents) console.log(`  ${a.name}: ${a.text}`);
    } catch {
      console.log("The office isn't running. Start it with: node bin/office.mjs start");
    }
  } else if (cmd === 'lock') {
    const what = words[0] || '',
      port = config().port,
      file = path.join(dataDir(), 'lock.json'),
      ask = async (path, init) => {
        const r = await fetch(`http://127.0.0.1:${port}/api/lock${path}`, { signal: AbortSignal.timeout(3000), ...init }),
          j = await r.json();
        if (!r.ok) fail(r.status === 404 ? 'The office that is running is older than the lock. Close it, then try again.' : j.error);
        return j;
      },
      send = (path) => ask(path, { method: 'POST', headers: { authorization: `Bearer ${config().token}` } }),
      runs = (await there(port)) === 'office';
    if (!['', 'now', 'reset'].includes(what)) fail('Use lock, lock now or lock reset.');
    if (what === 'now') {
      if (!runs) fail("The office isn't running.");
      await send('/shut');
      console.log('The office is locked.');
    } else if (what === 'reset') {
      const { was } = runs ? await send('/reset') : new Lock({ file }).reset();
      console.log(was ? 'The lock is off and its password is gone. You can set a new one in Settings, Lock.' : 'The lock is off already.');
    } else {
      const v = runs ? await ask('') : new Lock({ file });
      console.log(!v.on ? 'The lock is off. To use it, set a password in Settings, Lock.' : `The lock is on${runs ? (v.locked ? ', and the office is locked' : ', and the office is open') : ''}.\nIf you have forgotten the password: node bin/office.mjs lock reset`);
    }
  } else if (cmd === 'computers') {
    const l = config().computers || [],
      [what, name = ''] = words;
    if (what === 'add') {
      const r = S.computers.add(name);
      console.log(`Added ${name}. Now, on ${name}, in its own copy of this folder:

  ${r.there.join('\n  ')}

Then keep a tunnel open from here to there:

  ${r.here}

The key lets ${name} tell this office what its sessions do, and nothing else. While the tunnel is open, whoever uses ${name} can also look at
this office, so add only computers you trust.`);
    } else if (what === 'remove') {
      S.computers.remove(name);
      console.log(`${name} can't report here any more. Its people leave after a while.`);
    } else if (what) fail('Use computers, computers add NAME or computers remove NAME.');
    else console.log(l.length ? `May report to this office: ${l.map((x) => x.name).join(', ')}` : 'Only this computer reports to this office. To add another: node bin/office.mjs computers add laptop');
  } else if (cmd === 'join') {
    const c = config(),
      port = Number(one('--port') || c.port);
    if (!words[0] || !/^[0-9a-f]{48}$/.test(one('--key') || '')) fail('Copy the whole line that "computers add" printed on the computer with the office.');
    if (!Number.isInteger(port) || port < 1 || port > 65535) fail('The port must be a number from 1 to 65535.');
    config({ joined: words[0], port, token: one('--key') });
    console.log(`Sessions here now show in the office on your other computer, as long as the tunnel is open.${linked().length ? '' : ' Nothing is connected here yet, so run: node bin/office.mjs connect'}`);
  } else if (cmd === 'leave') {
    if (!config().joined) fail("This computer doesn't report to another one.");
    config({ joined: undefined, token: undefined });
    console.log('This computer has its own office again. Start it with: node bin/office.mjs start');
  } else if (cmd === 'phone') {
    const what = words[0],
      where = (x) => new URL(x).host,
      hush = (p) => (p.quiet ? ` Quiet from ${p.quiet.from}:00 to ${p.quiet.to}:00.` : '');
    if (what === 'off') {
      S.phone.set('off');
      console.log('No more messages to your phone.');
    } else if (what === 'test') {
      await S.phone.test();
      console.log(`Sent through ${where(config().phone.url)}. If nothing arrives, check that the app follows the right address.`);
    } else if (what || has('--quiet')) {
      const p = S.phone.set(what || '', one('--quiet'));
      console.log(`When a session has waited a minute for you, or may be stuck, ${where(p.url)} gets a message for your phone. It says only that, never which session or project.${hush(p)}
In the ntfy app, follow this address and don't share it: whoever knows it can read along.

  ${p.url}

To try it: node bin/office.mjs phone test`);
    } else {
      const p = config().phone;
      console.log(p ? `Messages go through ${where(p.url)}.${hush(p)}\n  ${p.url}` : 'No messages go to your phone. To set it up: node bin/office.mjs phone new');
    }
  } else if (cmd === 'github') {
    const l = config().github || [];
    if (words[0] === 'off') {
      S.github([]);
      console.log('The office asks GitHub for nothing any more.');
    } else if (words.length) {
      S.github(words);
      const { gh } = (await S.view()).github;
      console.log(`The office shows pull requests of ${words.join(', ')}. It asks GitHub through gh, only reads, and only while a page is open.`);
      if (gh === 'missing') console.log("GitHub's program gh isn't installed yet. Get it from https://cli.github.com, then run gh auth login.");
      else if (gh === 'signin') console.log("gh isn't signed in yet. Run: gh auth login");
    } else console.log(l.length ? `Pull requests of ${l.join(', ')}` : 'No repositories yet. Add yours: node bin/office.mjs github owner/name');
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

  (nothing)                    Open the office in its own window. Everything can be set up there

All of this also works without the window:

  start [--port 4317]          Run the office and print its address
  stop                         Close the office that runs in the background
  connect [TOOL]               Let the office see that tool's activity: claude, codex, opencode, gemini, copilot, qwen
                               or agy. Without a name it's Claude Code
          [--dir FOLDER]       A different settings folder. Repeat it for more than one account
          [--account NAME]     What to call this account in the office
          [--detail]           Also show your messages and task names
          [--control]          Also answer and write to sessions on the page (Claude Code, OpenCode)
          [--no-usage]         Leave out plan limits and token counts
  disconnect [TOOL]            Remove the office from its settings. Without a name from all of them
  roles                        Choose a role for each project folder
  lock [now|reset]             Whether the screen lock is on. Lock now, or take it off when you forgot the password
  status                       Check what is connected and running
  settings [TOOL]              Print the settings instead of changing any file
  github OWNER/NAME [...]      Show pull requests of these repositories (needs gh). "github off" stops it
  phone new                    A message to your phone when a session waits for you
        [ADDRESS|test|off]     Your own ntfy address, a test, or no more messages
        [--quiet 22-7]         Hours without messages
  computers [add|remove NAME]  Let sessions on another computer of yours show here
  join, leave                  On that other computer: report to this office, or stop
  send TYPE --name WHO [...]   Report something from your own script. See docs/EVENTS.md

The office keeps its own files in ${dataDir()}.`);
    if (!['help', '--help', '-h'].includes(cmd)) process.exit(1);
  }
} catch (e) {
  fail(e.message);
}
