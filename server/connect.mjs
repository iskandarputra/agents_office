// Adds or removes the office's entries in the settings of the AI tools. It changes only its own entries and keeps a backup.
// OpenCode and Copilot CLI read every file in a folder, so there the office has a file of its own and touches no other.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { accountOf } from './paths.mjs';
import { HOOKS } from './sources/claude-code.mjs';
import { CODEX_HOOKS } from './sources/codex.mjs';
import { AGY_HOOKS } from './sources/antigravity.mjs';
import { GEMINI_HOOKS } from './sources/gemini.mjs';
import { QWEN_HOOKS } from './sources/qwen.mjs';
import { COPILOT_HOOKS } from './sources/copilot.mjs';
// signs: what a settings folder of another account has in it, such as ~/.claude-work. Only old conversations don't make an account.
// bin: the program. mark: a file that shows the tool is there, when its folder also belongs to something else
export const TOOLS = {
  claude: {
    name: 'Claude Code',
    bin: 'claude',
    env: 'CLAUDE_CONFIG_DIR',
    home: '.claude',
    signs: ['settings.json', '.claude.json', '.credentials.json'],
    file: 'settings.json',
    events: HOOKS,
    sync: ['SessionEnd'],
  },
  codex: {
    name: 'Codex',
    bin: 'codex',
    env: 'CODEX_HOME',
    home: '.codex',
    signs: ['config.toml', 'auth.json'],
    file: 'hooks.json',
    events: CODEX_HOOKS,
    sync: ['SessionEnd', 'Interrupt'],
  },
  opencode: {
    name: 'OpenCode',
    bin: 'opencode',
    env: 'OPENCODE_CONFIG_DIR',
    home: path.join('.config', 'opencode'),
    file: path.join('plugins', 'agent-office.js'),
    own: true,
  },
  gemini: {
    name: 'Gemini CLI',
    bin: 'gemini',
    home: '.gemini',
    file: 'settings.json',
    mark: 'settings.json', // Antigravity uses the same folder
    events: GEMINI_HOOKS,
    wait: { name: 'agent-office', timeout: 5000 }, // milliseconds here
  },
  copilot: {
    name: 'Copilot CLI',
    bin: 'copilot',
    env: 'COPILOT_HOME',
    home: '.copilot',
    file: path.join('hooks', 'agent-office.json'),
    own: true,
  },
  qwen: {
    name: 'Qwen Code',
    bin: 'qwen',
    env: 'QWEN_HOME',
    home: '.qwen',
    file: 'settings.json',
    events: QWEN_HOOKS,
    sync: ['SessionEnd'],
  },
  agy: {
    name: 'Antigravity',
    bin: 'agy',
    home: path.join('.gemini', 'config'),
    file: 'hooks.json',
    group: 'agent-office', // agy keeps hooks in named groups
  },
};
const HERE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// an installed app can be somewhere else each time it runs, so it keeps a copy of the hooks in one place, see runtime.mjs
let node = process.execPath;
export let HOOK = path.join(HERE, 'hook', 'office-hook.mjs'),
  ANSWER = path.join(HERE, 'hook', 'office-answer.mjs'),
  STATUS = path.join(HERE, 'hook', 'office-status.mjs'),
  PLUGIN = path.join(HERE, 'hook', 'office-opencode.mjs');
export function place(o) {
  node = o.node;
  [HOOK, ANSWER, STATUS, PLUGIN] = ['office-hook.mjs', 'office-answer.mjs', 'office-status.mjs', 'office-opencode.mjs'].map((f) => path.join(o.root, 'hook', f));
}
export const MARKS = ['office-hook.mjs', 'office-answer.mjs'];
const q = (s) => `"${s.replace(/(["\\$`])/g, '\\$1')}"`;
const ps = (s) => `'${s.replace(/'/g, "''")}'`; // for PowerShell
export const command = (o, quote = q) =>
  [
    quote(node),
    quote(HOOK),
    ...(o.tool && o.tool !== 'claude' ? ['--source', o.tool] : []),
    ...(o.account ? ['--account', quote(o.account)] : []),
    ...(o.data ? ['--data', quote(o.data)] : []),
    ...(o.detail ? ['--detail'] : []),
  ].join(' ');
// Answering and writing from the page, only with --control. The question waits next to the one in the terminal, a message wakes the session.
const ASK = 3600,
  WAIT = 86400;
const answer = (what, secs, o, x) => ({
  hooks: [
    {
      type: 'command',
      command: [q(node), q(ANSWER), what, '--for', secs, ...(o.data ? ['--data', q(o.data)] : [])].join(' '),
      ...x,
      timeout: secs,
    },
  ],
});
export const controls = (o) => ({
  PermissionRequest: [answer('ask', ASK, o)],
  SessionStart: [answer('wait', WAIT, o, { asyncRewake: true })],
  Stop: [answer('wait', WAIT, o, { asyncRewake: true })],
});
// Everything runs in the background, except the goodbye: the tool would close before a background goodbye is sent.
export const hooks = (o) => {
  const h = watch(o);
  if (o.control && (o.tool || 'claude') === 'claude') for (const [e, g] of Object.entries(controls(o))) h[e] = [...h[e], ...g];
  return h;
};
// agy waits for its hooks, so this one ends as soon as the office has the news
const watchAgy = (o) => {
  const h = { type: 'command', command: command(o), timeout: 5 };
  return Object.fromEntries(
    Object.entries(AGY_HOOKS)
      .filter(([e]) => e !== 'PreToolUse' || o.steps)
      .map(([e, tools]) => [e, [tools ? { matcher: '', hooks: [h] } : h]]),
  );
};
/** The office's own file in a tool's folder. */
function ownFile(o) {
  if (o.tool === 'copilot') {
    // Copilot refuses a step when the hook before it fails, for example after the office was deleted. So this one can't fail
    const hooks = Object.fromEntries(
      COPILOT_HOOKS.map((e) => [e, [{ type: 'command', bash: `${command(o)} --event ${e} || true`, powershell: `& ${command(o, ps)} --event ${e}; exit 0`, timeoutSec: 5 }]]),
    );
    return JSON.stringify({ version: 1, hooks }, null, 2) + '\n';
  }
  const x = { data: o.data, account: o.account, detail: o.detail || undefined, control: o.control || undefined };
  return `// Agent office: shows your OpenCode sessions in the office on this computer. To remove it, disconnect OpenCode in the office's
// settings, or delete this file.
export const AgentOffice = async (input) => {
  try {
    return await (await import(${JSON.stringify(pathToFileURL(PLUGIN).href)})).plugin(input, ${JSON.stringify(x)});
  } catch {
    return {}; // the office was moved or removed
  }
};
`;
}
const ownText = (dir, t) => {
  try {
    return fs.readFileSync(file(dir, t), 'utf8');
  } catch {
    return '';
  }
};
/** What goes into the file, for printing. */
export const settings = (o) => TOOLS[o.tool || 'claude'].own ? ownFile(o) : (TOOLS[o.tool || 'claude'].group ? { [TOOLS[o.tool].group]: watchAgy(o) } : { hooks: hooks(o) });
const watch = (o) =>
  Object.fromEntries(
    TOOLS[o.tool || 'claude'].events.map((e) => [
      e,
      [
        {
          hooks: [
            {
              type: 'command',
              command: o.tool === 'gemini' && process.platform === 'win32' ? `& ${command(o, ps)}` : command(o),
              ...(TOOLS[o.tool || 'claude'].wait || TOOLS[o.tool || 'claude'].sync.includes(e) ? TOOLS[o.tool || 'claude'].wait || { timeout: 3 } : { async: true, timeout: 5 }),
            },
          ],
        },
      ],
    ]),
  );
export const defaultDir = (t = 'claude') =>
  (TOOLS[t].env && process.env[TOOLS[t].env]) ||
  (t === 'opencode' && process.env.XDG_CONFIG_HOME && path.join(process.env.XDG_CONFIG_HOME, 'opencode')) ||
  path.join(os.homedir(), TOOLS[t].home);
/** Settings folders of other accounts, by the usual way to name them: ~/.claude-work next to ~/.claude. */
export function besides(t) {
  const { signs, home } = TOOLS[t],
    h = os.homedir();
  if (!signs) return [];
  try {
    return fs
      .readdirSync(h)
      .filter((n) => n.startsWith(home) && /^[-_.][\p{L}\p{N}][\p{L}\p{N} _.-]{0,30}$/u.test(n.slice(home.length)) && signs.some((s) => fs.existsSync(path.join(h, n, s))))
      .sort()
      .map((n) => path.join(h, n));
  } catch {
    return [];
  }
}
const onPath = (bin) =>
  (process.env.PATH || '').split(path.delimiter).some((d) => d && ['', '.exe', '.cmd'].some((x) => fs.existsSync(path.join(d, bin + x))));
/** Whether the tool seems to be on this computer. */
export const found = (dir, t = 'claude') => {
  const { group, mark, bin } = TOOLS[t];
  return fs.existsSync(group ? path.dirname(dir) : mark ? path.join(dir, mark) : dir) || onPath(bin);
};
/** A settings folder as a whole path. */
export const folder = (dir) => path.resolve(dir.replace(/^~(?=$|[\\/])/, os.homedir()));
export const file = (dir, t = 'claude') => path.join(folder(dir), TOOLS[t].file);
function read(f) {
  if (!fs.existsSync(f)) return {};
  const t = fs.readFileSync(f, 'utf8');
  if (!t.trim()) return {};
  let j;
  try {
    j = JSON.parse(t);
  } catch (e) {
    throw new Error(`${f} isn't valid JSON, so I left it alone. ${e.message}`);
  }
  if (!j || typeof j !== 'object' || Array.isArray(j) || (j.hooks && (typeof j.hooks !== 'object' || Array.isArray(j.hooks))))
    throw new Error(`${f} doesn't look like a settings file I know, so I left it alone.`);
  return j;
}
// Usage: Claude Code gives the limits to its status line, and token counts to an OpenTelemetry address. Both are its own settings.
const ENV = [
  'CLAUDE_CODE_ENABLE_TELEMETRY',
  'OTEL_LOGS_EXPORTER',
  'OTEL_EXPORTER_OTLP_LOGS_PROTOCOL',
  'OTEL_EXPORTER_OTLP_LOGS_ENDPOINT',
  'OTEL_EXPORTER_OTLP_LOGS_HEADERS',
];
const ours = (s) => String(s.env?.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT || '').includes('/api/usage/telemetry');
const telemetry = (s) => Object.keys({ ...s.env }).some((k) => k.startsWith('OTEL_') || k === 'CLAUDE_CODE_ENABLE_TELEMETRY');
function addUsage(s, o) {
  const skipped = [],
    l = s.statusLine,
    then = l?.type === 'command' && l.command;
  if (l && !then) skipped.push('limits, because the status line in this file is of a kind I do not know');
  else
    s.statusLine = {
      ...l,
      type: 'command',
      command: [
        q(node),
        q(STATUS),
        ...(o.account ? ['--account', q(o.account)] : []),
        ...(o.data ? ['--data', q(o.data)] : []),
        ...(then ? ['--then', Buffer.from(then).toString('base64')] : []),
      ].join(' '),
    };
  if (telemetry(s)) skipped.push('token counts, because this Claude Code already sends its telemetry somewhere else');
  else
    s.env = {
      ...s.env,
      CLAUDE_CODE_ENABLE_TELEMETRY: '1',
      OTEL_LOGS_EXPORTER: 'otlp',
      OTEL_EXPORTER_OTLP_LOGS_PROTOCOL: 'http/json',
      OTEL_EXPORTER_OTLP_LOGS_ENDPOINT: `http://127.0.0.1:${o.port}/api/usage/telemetry?account=${encodeURIComponent(o.account || accountOf(o.dir, '.claude'))}`,
      OTEL_EXPORTER_OTLP_LOGS_HEADERS: `Authorization=Bearer ${o.usageToken}`,
    };
  return skipped;
}
function stripUsage(o) {
  const c = o.statusLine?.command;
  if (typeof c === 'string' && c.includes('office-status.mjs')) {
    const then = /--then (\S+)/.exec(c);
    if (then) o.statusLine = { ...o.statusLine, command: Buffer.from(then[1], 'base64').toString('utf8') };
    else delete o.statusLine;
  }
  if (ours(o)) {
    o.env = Object.fromEntries(Object.entries(o.env).filter(([k]) => !ENV.includes(k)));
    if (!Object.keys(o.env).length) delete o.env;
  }
  return o;
}
const mine = (h) => typeof h?.command === 'string' && MARKS.some((m) => h.command.includes(m));
function strip(s) {
  const o = stripUsage({ ...s });
  if (!s.hooks) return o;
  const hk = {};
  for (const [e, g] of Object.entries(s.hooks)) {
    const l = Array.isArray(g)
      ? g
          .map((x) => (Array.isArray(x?.hooks) && x.hooks.some(mine) ? { ...x, hooks: x.hooks.filter((h) => !mine(h)) } : x))
          .filter((x) => !(Array.isArray(x?.hooks) && !x.hooks.length))
      : g;
    if (!Array.isArray(l) || l.length) hk[e] = l;
  }
  if (Object.keys(hk).length) o.hooks = hk;
  else delete o.hooks;
  return o;
}
function write(f, s) {
  const real = fs.existsSync(f) ? fs.realpathSync(f) : f;
  let mode = 0o600,
    bak = null;
  if (fs.existsSync(real)) {
    mode = fs.statSync(real).mode & 0o777;
    bak = `${real}.before-office-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    fs.copyFileSync(real, bak);
  }
  const t = `${real}.${process.pid}.tmp`;
  fs.writeFileSync(t, JSON.stringify(s, null, 2) + '\n', { mode });
  fs.renameSync(t, real);
  return bak;
}
export const connected = (dir, t) => {
  if (TOOLS[t || 'claude'].own) return ownText(dir, t).includes(t === 'opencode' ? 'office-opencode.mjs' : MARKS[0]);
  const s = read(file(dir, t)),
    g = TOOLS[t || 'claude'].group;
  if (g) return JSON.stringify(s[g] || '').includes(MARKS[0]);
  return Object.values(s.hooks || {})
    .flat()
    .some((g) => g?.hooks?.some?.(mine));
};
/** Whether this settings file lets you answer from the page. */
export const controlled = (dir, t) =>
  t === 'opencode'
    ? chosen(dir, t).control
    : !TOOLS[t || 'claude'].own &&
  Object.values(read(file(dir, t)).hooks || {})
    .flat()
    .some((g) => g?.hooks?.some?.((h) => typeof h?.command === 'string' && h.command.includes('office-answer.mjs')));
/** What was chosen when this settings file was connected, read from the file itself. */
export function chosen(dir, t = 'claude') {
  if (t === 'opencode') {
    const m = /\.plugin\(input, (\{.*\})\);/.exec(ownText(dir, t)),
      o = m ? JSON.parse(m[1]) : {};
    return { detail: !!o.detail, account: o.account, control: !!o.control, usage: undefined };
  }
  const s = read(file(dir, t)),
    c = (JSON.stringify(TOOLS[t].group ? s[TOOLS[t].group] || '' : s.hooks || '').match(/office-hook\.mjs.*?(?=[,}])/) || [''])[0],
    account = /--account (?:\\"(.*?)\\"|(\S+))/.exec(c);
  return {
    detail: c.includes('--detail'),
    account: account ? account[1] || account[2] : undefined,
    control: t === 'claude' && controlled(dir, t),
    usage: t === 'claude' ? ours(s) || String(s.statusLine?.command || '').includes('office-status.mjs') : undefined,
  };
}
/** Whether the hooks in this file are the ones of this office, at the place where they are now. */
export const current = (dir, t = 'claude') => {
  if (t === 'opencode') return ownText(dir, t).includes(JSON.stringify(pathToFileURL(PLUGIN).href));
  const s = read(file(dir, t)),
    all = JSON.stringify(TOOLS[t].group ? s[TOOLS[t].group] : s.hooks || '');
  // Gemini CLI uses PowerShell on Windows, which quotes differently
  return [HOOK, node].every((x) => [q, ps].some((quote) => all.includes(JSON.stringify(quote(x)).slice(1, -1))));
};
export function connect(dir, o = {}) {
  const f = file(dir, o.tool),
    { group: g, own } = TOOLS[o.tool || 'claude'];
  if (own) {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, ownFile(o), { mode: 0o600 });
    return { file: f, backup: null, skipped: [] };
  }
  if (g && fs.existsSync(path.dirname(path.dirname(f)))) fs.mkdirSync(path.dirname(f), { recursive: true }); // agy makes it only when needed
  if (!fs.existsSync(path.dirname(f)))
    throw new Error(
      `There's no folder at ${path.dirname(f)}. Is that where ${TOOLS[o.tool || 'claude'].name} keeps its settings?`,
    );
  if (g) return { file: f, backup: write(f, { ...read(f), [g]: watchAgy(o) }), skipped: [] };
  const s = strip(read(f));
  s.hooks = { ...s.hooks };
  for (const [e, g] of Object.entries(hooks(o))) s.hooks[e] = [...(s.hooks[e] || []), ...g];
  const skipped = (o.tool || 'claude') === 'claude' && o.usage ? addUsage(s, { ...o, dir }) : [];
  return { file: f, backup: write(f, s), skipped };
}
export function disconnect(dir, t) {
  const f = file(dir, t);
  if (!fs.existsSync(f) || !connected(dir, t)) return { file: f, changed: false };
  const { group: g, own } = TOOLS[t || 'claude'];
  if (own) {
    fs.rmSync(f);
    return { file: f, changed: true, backup: null };
  }
  if (g) {
    const { [g]: ours, ...rest } = read(f);
    return { file: f, changed: true, backup: write(f, rest) };
  }
  return { file: f, changed: true, backup: write(f, strip(read(f))) };
}
