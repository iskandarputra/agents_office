// Everything there is to set up, for the page and for the commands. It changes the office's config.json and the settings of the
// tools you connect, and nothing else. Whoever can call this could also run the commands: it opens no way to answer a session.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import * as C from './connect.mjs';
import { config, accountOf, short } from './paths.mjs';
import { canSeeSteps } from './sources/antigravity.mjs';
import { phoneUrl, newTopic, hours, post } from './phone.mjs';
import { isRepo } from './github.mjs';
import { autostart, setAutostart } from './autostart.mjs';
export class Wrong extends Error {} // words for the person, not a bug
const run = (cmd, args) =>
  new Promise((ok) =>
    execFile(cmd, args, { encoding: 'utf8', timeout: 8000, shell: process.platform === 'win32' && cmd === 'agy' }, (e, out) => ok({ out: out || '', missing: e?.code === 'ENOENT', bad: !!e })),
  );
export const agyVersion = async () => /\d+\.\d+\.\d+/.exec((await run('agy', ['--version'])).out)?.[0];
const dataArg = () => process.env.AGENT_OFFICE_DIR && path.resolve(process.env.AGENT_OFFICE_DIR);
export const linked = () => config().linked || [];
/** The choices of a connection: from the tool's own settings, and for Codex and Antigravity what the office noted about limits. */
const now = (x) => {
  try {
    if (C.connected(x.dir, x.tool)) {
      const o = C.chosen(x.dir, x.tool);
      return { ...o, usage: o.usage ?? x.usage !== false };
    }
  } catch {
    // unreadable: connecting says so
  }
  return { usage: x.usage !== false };
};
/** The accounts of a tool on this computer, one for each settings folder: { dir, name, main, connected, broken }. */
export function accounts(tool) {
  const t = C.TOOLS[tool],
    main = path.join(os.homedir(), t.home),
    l = linked().filter((x) => x.tool === tool).map((x) => x.dir),
    seen = new Set(),
    real = (d) => {
      try {
        return fs.realpathSync(d);
      } catch {
        return '';
      }
    },
    all = (t.signs ? [main, C.defaultDir(tool), ...l, ...C.besides(tool)] : l.length ? l : [C.defaultDir(tool)]).map(C.folder).filter((d) => {
      const r = real(d);
      return r && !seen.has(r) && seen.add(r);
    });
  return (all.length ? all : [C.defaultDir(tool)]).map((dir) => {
    let on = false,
      name,
      broken = '';
    try {
      on = C.connected(dir, tool);
      name = on && C.chosen(dir, tool).account;
    } catch (e) {
      broken = e.message;
    }
    return { dir, main: dir === main, name: name || (dir === main ? 'main' : on ? accountOf(dir, t.home) : accountOf(dir, t.home).replace(new RegExp(`^${t.home.slice(1)}[-_.]`), '')), connected: on, broken };
  });
}
const remember = (tool, dir, o) => {
  const at = C.folder(dir),
    l = linked().filter((x) => !(x.tool === tool && x.dir === at));
  if (o)
    l.push({ tool, dir: at, ...(o.usage === false ? { usage: false } : {}), ...(o.control ? { control: true } : {}) });
  config({ linked: l });
};
/** Puts the office into one settings folder of a tool. */
export async function connect(tool, dir, { usage = true, control = false, detail = false, account, steps } = {}) {
  const c = config();
  if (c.joined && control) throw new Wrong('Sessions on a joined computer can be watched, not answered.');
  if (control && !['claude', 'opencode'].includes(tool)) throw new Wrong(`Answering from the page works with Claude Code and OpenCode.`);
  if (tool === 'agy' && steps === undefined) steps = canSeeSteps(await agyVersion());
  const o = { tool, account, detail, control, steps, data: dataArg(), usage: usage && !c.joined, port: c.port, usageToken: c.usageToken },
    r = C.connect(dir, o);
  remember(tool, dir, { usage, control, detail, account });
  return r;
}
export function disconnect(tool, dir) {
  const r = C.disconnect(dir, tool);
  remember(tool, dir, null);
  return r;
}
/** After the port or the office's own place has changed, the settings of the tools have to say so. */
export const renew = (x) => connect(x.tool, x.dir, now(x));
export const phone = {
  set(what, quiet) {
    const p = config().phone;
    if (what === 'off') return config({ phone: undefined }), null;
    const url = what === 'new' ? newTopic() : what ? phoneUrl(what) : p?.url;
    if (!url) throw new Wrong(what ? 'That has to be a whole address that starts with https, for example one from ntfy.' : 'Set it up first.');
    if (quiet && quiet !== 'off' && !hours(quiet)) throw new Wrong('Quiet hours look like this: 22-7');
    return config({ phone: { url, quiet: quiet === undefined ? p?.quiet || null : hours(quiet) } }).phone;
  },
  async test() {
    const p = config().phone;
    if (!p?.url) throw new Wrong('Set it up first.');
    try {
      await post(p.url, 'This is a test from your Agent office.');
    } catch (e) {
      throw new Wrong(`${new URL(p.url).host} didn't take it. ${e.message}`);
    }
  },
};
export function github(list) {
  const bad = list.find((x) => !isRepo(x));
  if (bad) throw new Wrong(`${bad} doesn't look like a repository. Write it like this: owner/name`);
  config({ github: list.length ? [...new Set(list)] : undefined });
}
export const computers = {
  add(name) {
    const l = config().computers || [];
    if (!/^[\p{L}\p{N}][\p{L}\p{N} _.-]{0,23}$/u.test(name || '')) throw new Wrong('Give it a short name, for example laptop.');
    if (l.some((x) => x.name === name)) throw new Wrong(`There's already a computer called ${name}.`);
    const token = crypto.randomBytes(24).toString('hex'),
      { port } = config({ computers: [...l, { name, token }] });
    return {
      there: [`node bin/office.mjs join "${name}" --key ${token} --port ${port}`, 'node bin/office.mjs connect'],
      here: `ssh -N -R ${port}:127.0.0.1:${port} YOU@${name.replace(/\s+/g, '-')}`,
    };
  },
  remove(name) {
    const l = config().computers || [];
    if (!l.some((x) => x.name === name)) throw new Wrong(`There's no computer called ${name || '(no name given)'}.`);
    config({ computers: l.filter((x) => x.name !== name) });
  },
};
let gh = { at: 0 };
/** What is set up now. No token is in it. */
export async function view() {
  const c = config();
  if (c.github?.length && Date.now() - gh.at > 60e3) {
    const r = await run('gh', ['auth', 'status']);
    gh = { at: Date.now(), state: r.missing ? 'missing' : r.bad ? 'signin' : 'ok' };
  }
  return {
    tools: Object.entries(C.TOOLS).map(([id, t]) => {
      const l = linked().filter((x) => x.tool === id),
        all = accounts(id),
        on = all.filter((x) => x.connected).map((x) => x.dir);
      return {
        id,
        name: t.name,
        found: all.some((x) => C.found(x.dir, id)),
        connected: on.length > 0,
        accounts: on.length,
        broken: all.find((x) => x.broken)?.broken || '',
        list: all.length > 1 ? all.map((x) => ({ ...x, broken: !!x.broken, dir: short(x.dir) })) : [],
        ...Object.fromEntries(['control', 'detail', 'usage'].map((k) => [k, on.length > 0 && on.every((d) => now({ tool: id, ...l.find((x) => x.dir === d), dir: d })[k])])),
      };
    }),
    lost: c.lost || '', // the name under which settings that couldn't be read were kept
    terminal: c.terminal !== false,
    updates: c.updates !== false,
    autostart: autostart(),
    tray: c.tray !== false,
    phone: c.phone ? { url: c.phone.url, quiet: c.phone.quiet || null } : null,
    github: { repos: c.github || [], gh: c.github?.length ? gh.state : '' },
    computers: (c.computers || []).map((x) => x.name),
  };
}
const words = (x) => (Array.isArray(x) ? x.filter((y) => typeof y === 'string') : []);
/** What the page may ask for. Returns something to show, or nothing. */
export async function change(what, j) {
  const got = await make(what, j);
  if (config().lost) config({ lost: undefined }); // seen, and set up again
  return got;
}
async function make(what, j) {
  const tool = Object.hasOwn(C.TOOLS, j.tool || '') ? j.tool : null,
    all = tool && j.dir ? accounts(tool) : [],
    one = all.find((x) => x.dir === C.folder(String(j.dir)));
  if (tool && j.dir && !one) throw new Wrong('That account isn’t on this computer any more.');
  const dirs = one ? [{ ...linked().find((x) => x.tool === tool && x.dir === one.dir), tool, dir: one.dir }] : tool && (linked().some((x) => x.tool === tool) ? linked().filter((x) => x.tool === tool) : [{ tool, dir: C.defaultDir(tool) }]);
  if (what === 'connect' || what === 'options') {
    if (!tool) throw new Wrong('I don’t know that tool.');
    const o = {};
    if (one && !one.connected) {
      // the switches on the page are for all accounts of a tool, so a new one begins with what they say
      const on = all.filter((x) => x.connected).map((x) => now({ ...linked().find((y) => y.tool === tool && y.dir === x.dir), tool, dir: x.dir }));
      if (on.length) for (const k of ['usage', 'control', 'detail']) o[k] = on.every((x) => x[k]);
      if (!one.main) o.account = one.name;
    }
    for (const k of ['usage', 'control', 'detail']) if (typeof j[k] === 'boolean') o[k] = j[k];
    const skipped = [];
    for (const x of dirs) skipped.push(...(await connect(tool, x.dir, { ...now(x), ...o })).skipped);
    return { skipped };
  }
  if (what === 'disconnect') {
    if (!tool) throw new Wrong('I don’t know that tool.');
    for (const x of dirs) disconnect(tool, x.dir);
  } else if (what === 'phone') phone.set(j.on === false ? 'off' : typeof j.url === 'string' && j.url ? j.url : config().phone ? '' : 'new', typeof j.quiet === 'string' ? j.quiet : undefined);
  else if (what === 'phone-test') await phone.test();
  else if (what === 'terminal') config({ terminal: j.on === false ? false : undefined });
  else if (what === 'autostart') {
    const no = setAutostart(j.on !== false);
    if (no) throw new Wrong(no);
  } else if (what === 'tray') config({ tray: j.on === false ? false : undefined });
  else if (what === 'updates') config({ updates: j.on === false ? false : undefined });
  else if (what === 'github') {
    github(words(j.repos));
    gh.at = 0;
  } else if (what === 'computer-add') return computers.add(j.name);
  else if (what === 'computer-remove') computers.remove(j.name);
  else throw new Wrong('I don’t know that setting.');
}
