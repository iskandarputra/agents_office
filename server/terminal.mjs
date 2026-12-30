// Terminals inside the office: a shell, or one of your AI tools in a folder of yours. Only for the page with the key, like answering.
// What is typed and shown stays in memory and goes only to that page: never into a file, the log, /api/state or /api/stream.
// A terminal goes on when the window is closed, and ends with the office. Which ones were open is kept, see kept.mjs.
//
// Node has no terminal of its own. Linux and macOS come with a program that makes one, "script". On Windows the installed app
// brings node-pty along, see pack/build.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { spawn, spawnSync, execFile } from 'node:child_process';
import { TOOLS, connected, defaultDir } from './connect.mjs';
import { linked, accounts } from './setup.mjs';
import { short } from './paths.mjs';
import { Kept, lives } from './kept.mjs';
import { talk } from './talk.mjs';
export const LIMIT = { open: 12, keep: 1e6, write: 2e5, drop: 200e6, task: 20000, wait: 10e3 };
const WIN = process.platform === 'win32',
  MAC = process.platform === 'darwin',
  require = createRequire(import.meta.url),
  num = (v, d, lo, hi) => (Number.isInteger(v) ? Math.min(hi, Math.max(lo, v)) : d),
  sh = (s) => `'${s.replace(/'/g, `'\\''`)}'`;
let native; // node-pty, or null
const pty = () => {
  if (native !== undefined) return native;
  native = null;
  for (const f of ['../vendor/node-pty/lib/index.js', 'node-pty'])
    try {
      return (native = require(f));
    } catch {
      // not in this copy of the office
    }
  return native;
};
/** The person's own shell. Another program may be set as one, but only a known kind can be asked to run a command. */
const shell = () => {
  const s = process.env.SHELL;
  return s && path.isAbsolute(s) && fs.existsSync(s) ? s : fs.existsSync('/bin/bash') ? '/bin/bash' : '/bin/sh';
};
const usual = () => (/^(ba|z|fi|k|da|)sh$/.test(path.basename(shell())) ? shell() : fs.existsSync('/bin/bash') ? '/bin/bash' : '/bin/sh');
const has = () => (process.env.PATH || '').split(path.delimiter).some((d) => d && fs.existsSync(path.join(d, 'script')));
// How each tool takes a first message and stays open, and how it goes on with the last session of a folder
export const ASK = { claude: (t) => ['--', t], codex: (t) => ['--', t], opencode: (t) => [`--prompt=${t}`], gemini: (t) => [`--prompt-interactive=${t}`], copilot: (t) => [`--interactive=${t}`], qwen: (t) => [`--prompt-interactive=${t}`] };
const AGAIN = { claude: ['--continue'], codex: ['resume', '--last'], opencode: ['--continue'], gemini: ['--resume=latest'], qwen: ['--continue'] }; // Copilot's own can end up in another folder
/** What you wrote, without the characters that a terminal takes as keys. */
export const plain = (t) => String(t).replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '').trim();
/** Why there can't be a terminal here, or ''. */
export const missing = () =>
  WIN
    ? pty() ? '' : 'On Windows the terminal comes with the installed app. This office was started from its folder.'
    : has() ? '' : 'The terminal needs the program "script". On Debian and Ubuntu it is in the package bsdutils, on Fedora in util-linux-script.';
/** What a new terminal gets to know. Not that it was started by another agent, or its tools would think they run inside it. */
export function surroundings(id, env = process.env) {
  const e = { ...env, TERM: 'xterm-256color', COLORTERM: 'truecolor', AGENT_OFFICE_TERMINAL: id };
  for (const k of Object.keys(e)) if (/^(CLAUDECODE|CLAUDE_CODE_(ENTRYPOINT|SESSION_ID|SSE_PORT|CHILD_SESSION)|APPDIR|APPIMAGE|ARGV0|OWD|TERM_PROGRAM.*)$/.test(k)) delete e[k];
  if (!WIN && !/UTF-?8/i.test(e.LC_ALL || e.LC_CTYPE || e.LANG || '')) e.LC_CTYPE = MAC ? 'UTF-8' : 'C.UTF-8'; // an app opened from a menu may have none
  return e;
}
/** A name for a dropped file that means nothing to a shell and stays in its folder. */
export const tidyName = (n) => {
  const s = path.posix.basename(String(n || '').replaceAll('\\', '/')).normalize('NFC').replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^[.-]+/, ''),
    ext = /\.\w{1,8}$/.exec(s)?.[0] || '';
  return (s.slice(0, s.length - ext.length).slice(0, 60) || 'file') + ext;
};
/** A path as you'd type it. */
export const typed = (p, win = WIN) => (win ? (/[^\w:\\.-]/.test(p) ? `"${p}"` : p) : p.replace(/[^\p{L}\p{N}_@%+=:,./-]/gu, '\\$&'));
export const home = (p) => {
  const s = String(p || '~').trim().replace(/^~(?=$|[\\/])/, () => os.homedir());
  return path.isAbsolute(s) ? path.normalize(s) : path.join(os.homedir(), s);
};
const isDir = (p) => {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
};
export { short };
const PROJECT = ['.git', 'package.json', 'pyproject.toml', 'Cargo.toml', 'go.mod', 'pom.xml', 'composer.json'];
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
/** The folders in a folder, for choosing one by clicking: { at, up, list }. What's typed may still be half a name: then only those that begin with it. */
export function folders(typed) {
  let at = home(typed),
    start = '';
  if (!isDir(at)) [at, start] = [path.dirname(at), path.basename(at).toLowerCase()];
  try {
    const list = fs
      .readdirSync(at, { withFileTypes: true })
      .filter((d) => !d.name.startsWith('.') && d.name.toLowerCase().startsWith(start) && (d.isDirectory() || (d.isSymbolicLink() && isDir(path.join(at, d.name)))))
      .map((d) => ({ name: d.name, path: short(path.join(at, d.name)) }))
      .sort(byName)
      .slice(0, 400);
    for (const x of list) if (PROJECT.some((f) => fs.existsSync(path.join(home(x.path), f)))) x.project = true;
    return { at: short(at), up: path.dirname(at) === at ? '' : short(path.dirname(at)), list, half: !!start };
  } catch {
    return { at: short(at), up: '', list: [], half: true };
  }
}
// Where nobody keeps projects, or where only looking makes macOS ask for permission
const SKIP = new Set(['node_modules', 'Library', 'AppData', 'snap', 'dist', 'build', 'target', 'vendor', '__pycache__', 'venv', 'Applications', 'Music', 'Movies', 'Pictures']);
let seen = { at: 0, all: null };
/** Every folder within reach of the person's own one. Read when somebody searches, kept for a minute, never written down. */
async function everything(root) {
  const all = [],
    until = Date.now() + 4000;
  let level = [{ dir: root, left: 6 }];
  while (level.length && all.length < 60e3 && Date.now() < until) {
    const next = [];
    for (let i = 0; i < level.length && Date.now() < until; i += 32)
      await Promise.all(
        level.slice(i, i + 32).map(async ({ dir, left }) => {
          const l = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []),
            project = l.some((d) => PROJECT.includes(d.name));
          if (dir !== root) all.push({ name: path.basename(dir), path: short(dir), ...(project && { project }) });
          const deeper = Math.min(left - 1, project ? 1 : 9); // in a project, only its own parts
          if (deeper >= 0) for (const d of l) if (d.isDirectory() && !d.name.startsWith('.') && !SKIP.has(d.name)) next.push({ dir: path.join(dir, d.name), left: deeper });
        }),
      );
    level = next;
  }
  return all;
}
/** Folders with these words in their name or on the way to them. Projects and close matches first. */
export async function find(text, root = os.homedir()) {
  const words = String(text || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return { list: [] };
  if (!seen.all || seen.root !== root || Date.now() - seen.at > 60e3) seen = { at: Date.now(), root, all: everything(root) };
  const above = short(root).length; // what the folders above are called says nothing
  const score = (x) => {
    const n = x.name.toLowerCase(),
      p = x.path.slice(above).toLowerCase();
    if (!words.every((w) => p.includes(w)) || !words.some((w) => n.includes(w))) return 0;
    return 1 + (n === words.join(' ') ? 8 : 0) + (n.startsWith(words[0]) ? 4 : 0) + (x.project ? 5 : 0) + 3 / x.path.split(/[\\/]/).length;
  };
  return {
    list: (await seen.all)
      .map((x) => [score(x), x])
      .filter(([k]) => k)
      .sort((a, b) => b[0] - a[0] || byName(a[1], b[1]))
      .slice(0, 60)
      .map(([, x]) => x),
  };
}
const LASTS = new Set([1, 7, 25, 47, 1000, 1002, 1003, 1004, 1006, 1047, 1049, 2004, 2031]);
/**
 * What a program switched on long ago still counts, such as the mouse, or its own screen. When old output is let go, this keeps those switches,
 * so a window that opens again shows the program right.
 */
export class Switches {
  constructor() {
    this.clear();
  }
  clear() {
    this.modes = new Map();
    this.keys = [];
    this.says = new Map(); // title and colours
  }
  /** d: output that is let go. Returns its end when that is only the beginning of something: it belongs to what comes next. */
  take(d) {
    const s = d.toString('latin1'),
      half = /(?:\x1b(?:\[[0-?]*[ -/]*|\][^\x07\x1b]{0,4000}\x1b?|P[^\x1b]{0,4000}|[ -/]*)?|[\xc2-\xdf]|[\xe0-\xef][\x80-\xbf]?|[\xf0-\xf4][\x80-\xbf]{0,2})$/.exec(s),
      end = half ? half.index : s.length;
    for (const m of s.slice(0, end).matchAll(/\x1b(?:(c)|\[\?([\d;]+)([hl])|\[([<>=])(\d*)(?:;\d*)?u|\](\d+)(?:;([^\x07\x1b]{0,500}))?(?:\x07|\x1b\\))/g)) {
      const [, reset, modes, on, op, n, osc, text] = m;
      if (reset) this.clear();
      else if (modes) {
        for (const x of modes.split(';').map(Number)) if (LASTS.has(x)) (this.modes.delete(x), this.modes.set(x, on));
      } else if (op === '>') this.keys = [...this.keys.slice(-31), n || '0'];
      else if (op === '<') this.keys.splice(Math.max(0, this.keys.length - (Number(n) || 1)));
      else if (op === '=') this.keys[Math.max(0, this.keys.length - 1)] = n || '0';
      else if (/^(0|2|10|11|12)$/.test(osc) && text && text !== '?') this.says.set(osc === '0' ? '2' : osc, text);
      else if (/^11[012]$/.test(osc)) this.says.delete(osc.slice(1));
    }
    return d.subarray(end);
  }
  /** The same switches again, for a new window. */
  again() {
    const usual = (x) => (x === 7 || x === 25 ? 'h' : 'l');
    return Buffer.from(
      [...[...this.modes].filter(([x, on]) => on !== usual(x)).map(([x, on]) => `\x1b[?${x}${on}`), ...this.keys.map((n) => `\x1b[>${n}u`), ...[...this.says].map(([n, t]) => `\x1b]${n};${t}\x07`)].join(''),
      'latin1',
    );
  }
}
/** Starts a real terminal. Returns { write, size, kill }. */
function start({ id, bin, args = [], set, cwd, cols, rows, data, born = () => {}, exit }) {
  const env = surroundings(id),
    // your shell's own files may choose an account too, so this comes after them
    line = bin && [...(set ? ['env', ...(set[1] ? [sh(set.join('='))] : ['-u', set[0]])] : []), bin, ...args.map(sh)].join(' ');
  if (set && WIN) {
    if (set[1]) env[set[0]] = set[1];
    else for (const k of Object.keys(env)) if (k.toUpperCase() === set[0]) delete env[k];
  }
  if (pty()) {
    const p = WIN
      ? pty().spawn(bin ? env.ComSpec || 'cmd.exe' : 'powershell.exe', bin ? ['/c', bin, ...args] : ['-NoLogo'], { name: 'xterm-256color', cols, rows, cwd, env })
      : pty().spawn(bin ? usual() : shell(), bin ? ['-lic', `exec ${line}`] : ['-l'], { name: 'xterm-256color', cols, rows, cwd, env });
    born(p.pid);
    p.onData((d) => data(Buffer.from(d, 'utf8')));
    p.onExit((e) => exit(e.signal ? 128 + e.signal : e.exitCode));
    return { write: (d) => p.write(d), size: (c, r) => p.resize(c, r), kill: () => p.kill(), hold: (on) => (on ? p.pause() : p.resume()) };
  }
  // the first thing it says is which terminal it got and which process runs in it, needed for its size and for closing it
  const run = bin ? `${sh(usual())} -lic ${sh(`exec ${line}`)}` : `${sh(shell())} -l`,
    inner = `printf '\\033]777;%s;%s\\007' "$(tty)" "$$"; stty rows ${rows} cols ${cols}; exec ${run}`,
    // Node's pipes are sockets, and "script" on macOS stops at once when it reads from one. cat in between makes it a real pipe.
    // When script is over, the whole group goes, or cat would wait for one more key
    p = MAC
      ? spawn('/bin/sh', ['-c', 'cat | { script -q /dev/null /bin/sh -c "$1"; echo $? >&3; kill 0; }', 'office', inner], { cwd, env: { ...env, SHELL: '/bin/sh' }, stdio: ['pipe', 'pipe', 'ignore', 'pipe'], detached: true })
      : spawn('script', ['-qfec', inner, '/dev/null'], { cwd, env: { ...env, SHELL: '/bin/sh' }, stdio: ['pipe', 'pipe', 'ignore'] });
  let tty = '',
    pid = 0,
    head = Buffer.alloc(0),
    want = null,
    said = '',
    over = false;
  p.stdio[3]?.on('data', (d) => (said += d));
  const size = (c, r) => (tty ? execFile('stty', [MAC ? '-f' : '-F', tty, 'rows', String(r), 'cols', String(c)], () => {}) : (want = [c, r])),
    end = (code) => {
      if (over) return;
      over = true;
      exit(code);
    };
  p.stdout.on('data', (d) => {
    if (tty) return data(d);
    head = Buffer.concat([head, d]);
    const s = head.toString('latin1'),
      m = /\x1b\]777;(\/dev\/[\w/.-]+);(\d+)\x07/.exec(s);
    if (!m) {
      if (head.length > 5000) (tty = 'none'), data(head);
      return;
    }
    [, tty, pid] = m;
    pid = Number(pid);
    born(pid);
    const rest = head.subarray(m.index + m[0].length);
    if (rest.length) data(rest);
    if (want) size(...want);
  });
  p.stdin.on('error', () => {});
  p.on('error', () => end(-1));
  p.on('close', (code) => end(said ? Number(said) || 0 : code ?? 137));
  const signal = (n, s) => {
    try {
      process.kill(n, s);
    } catch {
      // it's gone
    }
  };
  const stop = () => {
    if (over) return;
    if (pid) signal(-pid, 'SIGKILL'); // a tool that doesn't listen
    MAC ? signal(-p.pid, 'SIGKILL') : p.kill('SIGKILL');
  };
  return {
    write: (d) => p.stdin.write(d),
    size,
    hold: (on) => (on ? p.stdout.pause() : p.stdout.resume()),
    // what a closed terminal window does: everything in it is told to hang up, and the terminal itself goes
    kill: () => {
      if (pid) signal(pid, 'SIGHUP');
      setTimeout(stop, 700).unref();
    },
  };
}
const shown = (id) => {
  try {
    return [defaultDir(id), ...linked().filter((x) => x.tool === id).map((x) => x.dir)].some((d) => connected(d, id));
  } catch {
    return false; // its settings can't be read
  }
};
export class Terminals {
  /** on: whether the user wants terminals. ended(id): one is over. */
  constructor({ on = () => true, ended = () => {}, file = null, dropDir = null, kept = new Kept({ file }) } = {}) {
    Object.assign(this, { on, ended, kept, dropDir });
    this.all = new Map();
    this.pages = new Set(); // { r, key }
    this.known = null;
  }
  /** Which of the tools can be started. Asked in your own shell, because an app opened from a menu knows fewer places. */
  tools() {
    const tell = () =>
      this.known.list.map((t) => {
        // an account that the office doesn't know could be anything, such as an old copy. Set up shows those
        const l = accounts(t.id).filter((x) => x.main || x.connected);
        return { ...t, connected: shown(t.id), accounts: l.length > 1 || (l[0] && l[0].dir !== path.resolve(defaultDir(t.id))) ? l.map((x) => ({ dir: short(x.dir), name: x.name, connected: x.connected })) : [] };
      });
    if (this.known && Date.now() - this.known.at < 60e3) return tell();
    const all = Object.entries(TOOLS);
    let have = [];
    if (WIN) have = all.filter(([, t]) => spawnSync('where', [t.bin], { timeout: 3000 }).status === 0).map(([id]) => id);
    else {
      const r = spawnSync(usual(), ['-lic', all.map(([id, t]) => `command -v ${t.bin} >/dev/null 2>&1 && echo "office:${id}"`).join('; ')], { encoding: 'utf8', timeout: 6000, stdio: ['ignore', 'pipe', 'ignore'], env: surroundings('') });
      have = [...String(r.stdout || '').matchAll(/office:(\w+)/g)].map((m) => m[1]);
    }
    this.known = { at: Date.now(), list: all.filter(([id]) => have.includes(id)).map(([id, t]) => ({ id, name: t.name })) };
    return tell();
  }
  list() {
    return [...this.all.values()].map((t) => {
      const { id, tool, name, account, at, over } = t,
        cwd = this.here(t);
      return { id, tool, name, account, folder: path.basename(cwd) || cwd, dir: short(cwd), at, over };
    });
  }
  /** The folder it's in now, after every cd. Only Linux tells; elsewhere it's the one it started in. */
  here(t) {
    if (process.platform !== 'linux' || !t.pid || t.over) return t.now || t.cwd;
    try {
      const d = fs.readlinkSync(`/proc/${t.pid}/cwd`);
      return isDir(d) ? d : t.cwd;
    } catch {
      return t.now || t.cwd;
    }
  }
  /** Which of these words are files or folders, seen from where the terminal is: their addresses, or null. */
  files(id, words) {
    const t = this.all.get(id);
    if (!t || !Array.isArray(words)) return { list: [] };
    const at = this.here(t);
    return {
      list: words.slice(0, 12).map((w) => {
        if (typeof w !== 'string' || !w || w.length > 500 || w.includes('\0')) return null;
        const p = /^~(?=[\\/]|$)/.test(w) ? path.join(os.homedir(), w.slice(1)) : path.resolve(at, w);
        return !/^([\\/]{2})/.test(p) && fs.existsSync(p) ? pathToFileURL(p).href : null;
      }),
    };
  }
  /** What the page shows: also the ones that stopped when the office closed. */
  shown() {
    return [...this.stopped(), ...this.list()];
  }
  /** was: { can: its conversation can be opened again, busy: it was in the middle of something }. */
  stopped() {
    if (!this.on()) return [];
    return [...this.kept.old.values()].map((r) => {
      if (!r.look) {
        const can = !!this.kept.place(r),
          tool = can ? r.by : r.tool,
          l = tool && r.account ? accounts(tool) : [];
        r.look = { tool, name: tool ? TOOLS[tool].name : 'Terminal', account: (l.length > 1 && l.find((x) => x.dir === r.account)?.name) || '', was: { can, busy: can && r.busy } };
      }
      return { id: r.id, ...r.look, folder: path.basename(r.cwd) || r.cwd, dir: short(r.cwd), at: r.at, over: null };
    });
  }
  /** Opens one that stopped, with its conversation when there is one. Only ever after a click. */
  async carry({ id, cols, rows }) {
    const r = this.kept.old.get(id);
    if (!r || r.opening) return { error: 'That one is open again already, or was removed.' };
    // two of the same would write into one conversation, so the one that nobody can see any more ends first
    if (lives(r.pid, id)) {
      r.opening = true;
      try {
        process.kill(r.pid, 'SIGHUP');
        for (let i = 0; i < 30 && lives(r.pid, id); i++) await new Promise((ok) => setTimeout(ok, 100));
      } catch {
        // it has just ended
      }
      r.opening = false;
      if (lives(r.pid, id)) return { error: 'It still runs, from before the office closed, and doesn’t want to end. Wait a little and try again.' };
      if (this.kept.old.get(id) !== r) return { error: 'That one is open again already, or was removed.' };
    }
    const at = this.kept.place(r),
      got = at ? this.open({ tool: r.by, account: at.dir, cwd: at.folder || r.cwd, cols, rows }, r.session) : this.open({ tool: r.tool, account: r.account, cwd: r.cwd, cols, rows });
    if (got.error) return got;
    this.kept.drop(id);
    this.tell({ list: this.shown() });
    return got;
  }
  /** The last things said in one that stopped, read when you ask for it. */
  last({ id }) {
    const r = this.kept.old.get(id),
      at = r && this.kept.place(r),
      l = (at && talk('claude-code', r.session, [at.dir])?.messages) || [];
    return { messages: ['you', 'agent'].map((w) => l.findLast((m) => m.who === w && m.text)).filter(Boolean).map((m) => ({ who: m.who, text: m.text.slice(0, 1500) })) };
  }
  /** Something happened in a session on this computer. */
  heard(e) {
    if (this.kept.heard(e)) this.tell({ list: this.shown() });
  }
  get running() {
    return [...this.all.values()].filter((t) => !t.over).length;
  }
  /** session: the one to go on with, only from carry(). account: the settings folder of the account, when there's more than one. task: what the tool should do first. again: go on with the last session in this folder. */
  open({ tool = '', account = '', cwd, cols, rows, task = '', again = false } = {}, session = '') {
    if (!this.on()) return { error: 'Terminals are switched off in Settings, Set up.' };
    const no = missing();
    if (no) return { error: no };
    if (tool && !Object.hasOwn(TOOLS, tool)) return { error: 'I don’t know that tool.' };
    const who = tool && account && TOOLS[tool].env ? accounts(tool).find((x) => x.dir === home(account)) : null;
    if (account && !who) return { error: 'That account isn’t on this computer any more. Look in Settings, Set up.' };
    if (this.all.size >= LIMIT.open) return { error: `There are already ${LIMIT.open} terminals. Close one first.` };
    const dir = home(cwd);
    if (!isDir(dir)) return { error: `There’s no folder at ${dir}.` };
    const first = typeof task === 'string' ? plain(task) : '';
    if (first.length > LIMIT.task) return { error: 'That is too long.' };
    if ((first && !ASK[tool]) || (again && !AGAIN[tool])) return { error: `${tool ? TOOLS[tool].name : 'A plain terminal'} can’t start like that. Start it without, and write in the terminal.` };
    // "cmd" on Windows would take parts of a text as commands. There it's typed when the tool is ready, see ready()
    const args = [...(session ? ['--resume', session] : []), ...(again ? AGAIN[tool] : []), ...(first && !WIN ? ASK[tool](first) : [])],
      id = crypto.randomBytes(6).toString('hex'),
      t = { id, tool, first: WIN ? first : '', name: tool ? TOOLS[tool].name : 'Terminal', account: who?.name || '', cwd: dir, at: Date.now(), over: null, buf: [], n: 0, old: new Switches(), pid: 0 };
    try {
      t.p = start({
        id,
        bin: tool && TOOLS[tool].bin,
        args,
        set: who && [TOOLS[tool].env, who.main ? '' : who.dir], // for the main one, a tool looks in other places when its folder is named
        cwd: dir,
        cols: num(cols, 100, 20, 500),
        rows: num(rows, 30, 5, 200),
        data: (d) => this.out(t, d),
        born: (pid) => setImmediate(() => ((t.pid = pid), this.kept.born(id, pid))), // on Windows it's known before this returns
        exit: (code) => {
          t.over = { code };
          this.kept.ended(id, code);
          // a shell that you left takes its tab along, as everywhere. One that fails at once stays, so you can read why. kept forgets it too, unless the computer is shutting down
          if (!tool && Date.now() - t.at > 500) {
            this.all.delete(id);
            this.undrop(id);
          }
          this.tell({ list: this.shown() });
          this.ended(id);
        },
      });
    } catch (e) {
      return { error: `The terminal didn’t start: ${e.message}` };
    }
    this.all.set(id, t);
    this.kept.began({ ...t, dir: who?.dir }, session);
    this.tell({ list: this.shown() });
    return { id };
  }
  out(t, d) {
    t.buf.push(d);
    t.n += d.length;
    while (t.n > LIMIT.keep && t.buf.length > 1) {
      const rest = t.old.take(t.buf[0]);
      t.n -= t.buf.shift().length - rest.length;
      if (rest.length) t.buf[0] = Buffer.concat([rest, t.buf[0]]);
    }
    t.look ||= setTimeout(() => {
      t.look = null;
      const now = this.here(t);
      if (this.all.get(t.id) !== t || now === t.now) return;
      t.now = now;
      this.tell({ list: this.shown() });
    }, 400).unref();
    this.tell({ id: t.id, d: d.toString('base64') }, t);
  }
  tell(x, from) {
    const s = `data: ${JSON.stringify(x)}\n\n`;
    for (const p of this.pages) {
      if (!p.ok()) {
        p.r.end();
        this.pages.delete(p);
      } else if (!p.r.write(s) && from && !from.held) {
        // the page can't keep up with this much text, so the program waits, as in every terminal
        from.held = true;
        from.p.hold(true);
        // but not for ever: a window that hangs mustn't stop the work. When it's back it gets everything anew
        const wait = setTimeout(() => p.r.destroy(), LIMIT.wait);
        const on = () => {
          clearTimeout(wait);
          p.r.off('drain', on);
          p.r.off('close', on);
          from.held = false;
          from.p.hold(false);
        };
        p.r.once('drain', on);
        p.r.once('close', on);
      }
    }
  }
  /** Nobody looks any more: the office was locked. What runs goes on. */
  leave() {
    for (const p of this.pages) p.r.end();
    this.pages.clear();
  }
  /** A page looks. It gets what was shown before, then everything new. ok(): its key still counts. */
  watch(r, ok) {
    const p = { r, ok };
    r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    r.write(`data: ${JSON.stringify({ list: this.shown() })}\n\n`);
    for (const t of this.all.values()) r.write(`data: ${JSON.stringify({ id: t.id, first: true, d: Buffer.concat([t.old.again(), ...t.buf]).toString('base64') })}\n\n`);
    this.pages.add(p);
    const beat = setInterval(() => (ok() ? r.write(': still here\n\n') : r.end()), 20e3);
    beat.unref();
    r.on('close', () => {
      clearInterval(beat);
      this.pages.delete(p);
    });
  }
  /** The terminal that a session runs in, if it was started here as that tool. A shell isn't enough: what's typed could end up as a command. */
  of(a, tool) {
    const t = a?.term && !a.parent && !a.computer && this.all.get(a.term);
    return t && !t.over && t.tool && t.tool === tool ? t : null;
  }
  /** Types a message for a session and sends it. free(): its turn is over and it asks nothing. Looked at twice, because Enter would answer a question. */
  type(t, text, free) {
    const s = plain(text);
    if (!s) return Promise.resolve('Write something first.');
    if (s.length > LIMIT.task) return Promise.resolve('That is too long.');
    if (t.typing || !free()) return Promise.resolve('It can’t take a message right now. Try again when it has finished its turn.');
    t.typing = true;
    t.p.write(`\x1b[200~${s}\x1b[201~`);
    return new Promise((ok) =>
      setTimeout(() => {
        t.typing = false;
        if (t.over) return ok('That session has ended.');
        if (!free()) return ok('It started something just then. Your message is in its terminal and wasn’t sent.');
        t.p.write('\r');
        ok(null);
      }, 300),
    );
  }
  /** On Windows: the first message, once the tool says that it's there. */
  ready(a, tool, free) {
    const t = this.of(a, tool);
    if (!t?.first) return;
    const s = t.first;
    t.first = '';
    setTimeout(() => !t.over && this.type(t, s, free), 1500).unref();
  }
  /** Stops what it's doing, like the Esc key does. OpenCode wants it twice. */
  stop(t) {
    t.p.write('\x1b');
    if (t.tool === 'opencode') setTimeout(() => !t.over && t.p.write('\x1b'), 250).unref();
  }
  /**
   * A file that you dropped on a terminal. A browser doesn't say where it was, so its copy gets a place, for you alone, until the terminal is closed.
   * Returns { text: that place, to be typed }.
   */
  async drop(id, name, from) {
    const t = this.all.get(id);
    if (!t || t.over) return { error: 'That terminal is closed.' };
    if (!this.dropDir) return { error: 'This office can’t take files.' };
    const big = { error: `That file is too large. The most is ${LIMIT.drop / 1e6} MB.` };
    if (Number(from.headers?.['content-length']) > LIMIT.drop) return big;
    const dir = path.join(this.dropDir, t.id),
      { name: base, ext } = path.parse(tidyName(name));
    let f, file;
    try {
      if (!this.swept) for (const d of await fs.promises.readdir(this.dropDir).catch(() => [])) if (/^[0-9a-f]{12}$/.test(d) && !this.all.has(d)) this.undrop(d); // from an office that was killed
      this.swept = true;
      await fs.promises.mkdir(dir, { recursive: true, mode: 0o700 });
      for (let i = 1; !file; i++)
        try {
          f = path.join(dir, `${base}${i > 1 ? `-${i}` : ''}${ext}`);
          file = await fs.promises.open(f, 'wx', 0o600);
        } catch (e) {
          if (e.code !== 'EEXIST' || i > 999) throw e;
        }
      let n = 0;
      for await (const d of from) {
        if ((n += d.length) > LIMIT.drop) throw big;
        await file.writeFile(d);
      }
      await file.close();
      if (this.all.get(id) !== t) {
        this.undrop(id);
        return { error: 'That terminal is closed.' };
      }
      return { text: typed(f) };
    } catch (e) {
      await file?.close().catch(() => {});
      if (file) await fs.promises.rm(f, { force: true }).catch(() => {});
      return e === big ? big : { error: 'That file couldn’t be copied.' };
    }
  }
  undrop(id) {
    if (this.dropDir) fs.rmSync(path.join(this.dropDir, id), { recursive: true, force: true });
  }
  /** Returns { error } or something for the page. */
  do(what, j) {
    if (what === 'open') return this.open(j);
    if (what === 'last') return this.last(j);
    if (what === 'remove') {
      if (this.kept.old.has(j.id)) this.kept.drop(j.id);
      this.tell({ list: this.shown() });
      return {};
    }
    const t = this.all.get(j.id);
    if (!t) return { error: 'That terminal is closed.' };
    if (what === 'write') {
      if (typeof j.text !== 'string' || j.text.length > LIMIT.write) return { error: 'That is too long.' };
      if (!t.over) t.p.write(j.text);
      return {};
    }
    if (what === 'files') return this.files(j.id, j.words);
    if (what === 'size') {
      const c = num(j.cols, 0, 20, 500),
        r = num(j.rows, 0, 5, 200);
      if (c && r && !t.over) t.p.size(c, r);
      return {};
    }
    if (what === 'close') {
      if (!t.over) t.p.kill();
      this.all.delete(t.id);
      this.undrop(t.id);
      this.kept.drop(t.id);
      this.tell({ list: this.shown() });
      return {};
    }
    return null;
  }
  /** Everything ends, and gets a moment to save what it has to. */
  async end() {
    this.kept.end();
    const l = [...this.all.values()].filter((t) => !t.over);
    for (const t of l) t.p.kill();
    for (let i = 0; i < 24 && l.some((t) => !t.over); i++) await new Promise((ok) => setTimeout(ok, 40));
    for (const p of this.pages) p.r.end();
    for (const id of this.all.keys()) this.undrop(id);
    this.all.clear();
  }
}
