// The conversation of a session, for the window with the key. Every tool keeps its sessions in files of its own on this computer. This
// reads one when you open it, and keeps nothing: no copy, no log, nothing in /api/state or /api/stream.
// Written from files that the tools really made: Claude Code 2.1, Codex 0.180, OpenCode 1.19, Gemini CLI 0.74, Copilot CLI 1.0, Qwen Code 0.34.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { defaultDir } from './connect.mjs';
import { linked } from './setup.mjs';
const require = createRequire(import.meta.url);
export const LIMIT = { read: 3e6, messages: 120, text: 20000, step: 300 };
/** The tool's name in connect.mjs for the name in the events. */
export const TOOL = { 'claude-code': 'claude', codex: 'codex', opencode: 'opencode', gemini: 'gemini', copilot: 'copilot', qwen: 'qwen', antigravity: 'agy' };
const ID = /^[\w-]{6,80}$/;
const list = (d) => {
  try {
    return fs.readdirSync(d);
  } catch {
    return [];
  }
};
const there = (f) => fs.existsSync(f) && f;
const inEach = (dir, ...rest) => list(dir).map((p) => there(path.join(dir, p, ...rest))).find(Boolean);
/** Where a tool keeps this session, or undefined. */
const FILE = {
  claude: (d, id) => inEach(path.join(d, 'projects'), `${id}.jsonl`),
  qwen: (d, id) => inEach(path.join(d, 'projects'), 'chats', `${id}.jsonl`),
  copilot: (d, id) => there(path.join(d, 'session-state', id, 'events.jsonl')),
  gemini(d, id) {
    const tmp = path.join(d, 'tmp');
    for (const p of list(tmp))
      for (const f of list(path.join(tmp, p, 'chats')))
        if (f.endsWith(`${id.slice(0, 8)}.jsonl`)) {
          const at = path.join(tmp, p, 'chats', f);
          if (part(at, 0, 2000).includes(`"${id}"`)) return at;
        }
  },
  codex(d, id) {
    // year, month, day. The newest first
    const down = (dir, n) => {
      for (const x of list(dir).sort().reverse()) {
        const at = path.join(dir, x);
        if (n) {
          const f = down(at, n - 1);
          if (f) return f;
        } else if (x.endsWith(`${id}.jsonl`)) return at;
      }
    };
    return down(path.join(d, 'sessions'), 3);
  },
};
function part(f, from, n) {
  const h = fs.openSync(f, 'r');
  try {
    const b = Buffer.alloc(n);
    return b.subarray(0, fs.readSync(h, b, 0, n, from)).toString('utf8');
  } finally {
    fs.closeSync(h);
  }
}
const texts = (c, key = 'text') => (typeof c === 'string' ? c : (Array.isArray(c) ? c : []).map((x) => (typeof x?.[key] === 'string' && !x.thought ? x[key] : '')).filter(Boolean).join('\n\n'));
/** One step in a line: the tool's name and what it was used on. */
const step = (name, input) => {
  let i = input;
  if (typeof i === 'string')
    try {
      i = JSON.parse(i);
    } catch {
      // a plain text
    }
  const v = typeof i === 'string' ? i : i?.description || i?.command || i?.cmd || i?.file_path || i?.filePath || i?.path || i?.pattern || i?.query || i?.url || i?.prompt || '';
  return `${String(name || 'Step').replace(/^mcp__(.+?)__/, '$1: ').replace(/_/g, ' ')}${v ? `: ${Array.isArray(v) ? v.join(' ') : v}` : ''}`;
};
/** What the tools add to a conversation by themselves, in the user's name. */
const added = (s) => /^\s*<(system-reminder|session_context|environment_context|user_instructions|permissions|local-command|command-|task-notification|current_datetime)|^\s*(Caveat: |# AGENTS\.md)/.test(s);
// each gives [who, text, id?] for a line. A later line with the same id takes the place of the earlier one
const LINE = {
  claude(j) {
    if (j.isMeta || j.isSidechain || !['user', 'assistant'].includes(j.type)) return [];
    const c = j.message?.content;
    if (j.type === 'user') return [['you', texts(c)]];
    return typeof c === 'string' ? [['agent', c]] : (c || []).map((b) => (b.type === 'text' ? ['agent', b.text] : b.type === 'tool_use' ? ['step', step(b.name, b.input)] : null));
  },
  qwen(j) {
    if (!['user', 'assistant'].includes(j.type)) return [];
    return (j.message?.parts || []).map((p) => (p.functionCall ? ['step', step(p.functionCall.name, p.functionCall.args)] : p.text && !p.thought ? [j.type === 'user' ? 'you' : 'agent', p.text] : null));
  },
  gemini(j) {
    if (j.type === 'user') return [['you', texts(j.content), j.id]];
    if (j.type !== 'gemini') return [];
    return [['agent', texts(j.content), j.id], ...(j.toolCalls || []).map((t) => ['step', step(t.name, t.args), t.id])];
  },
  copilot(j) {
    const d = j.data || {};
    if (d.parentToolCallId || j.agentId) return []; // a helper
    if (j.type === 'user.message') return [['you', d.content]];
    if (j.type === 'assistant.message') return [['agent', d.content], ...(d.toolRequests || []).map((t) => ['step', step(t.name, t.arguments)])];
    return [];
  },
  codex(j) {
    const p = j.payload || {};
    if (j.type !== 'response_item') return [];
    if (p.type === 'message' && ['user', 'assistant'].includes(p.role)) return (Array.isArray(p.content) ? p.content : []).map((c) => [p.role === 'user' ? 'you' : 'agent', c?.text]);
    if (['function_call', 'custom_tool_call'].includes(p.type)) return [['step', step(p.name, p.arguments || p.input)]];
    return [];
  },
};
/** Puts lines together: what isn't a message goes, and only the last ones stay. */
export function tidy(rows) {
  const out = [],
    by = new Map();
  for (const x of rows) {
    if (!x) continue;
    const [who, text, id] = x,
      s = typeof text === 'string' ? text.trim() : '';
    if (!s || (who === 'you' && added(s))) continue;
    const most = who === 'step' ? LIMIT.step : LIMIT.text,
      m = { who, text: s.length > most ? `${s.slice(0, most)}…` : s },
      key = id && `${who} ${id}`;
    if (key && by.has(key)) Object.assign(by.get(key), m);
    else {
      out.push(m);
      if (key) by.set(key, m);
    }
  }
  return out;
}
export function lines(tool, text) {
  const rows = [];
  for (const l of text.split('\n')) {
    if (!l) continue;
    try {
      rows.push(...LINE[tool](JSON.parse(l)));
    } catch {
      // half a line, or one of a kind this doesn't know
    }
  }
  return tidy(rows);
}
/** What you asked last, and the last thing it said after that. */
export function last(messages) {
  const at = messages.findLastIndex((m) => m.who === 'you');
  return { asked: messages[at]?.text || '', said: messages.slice(at + 1).findLast((m) => m.who === 'agent')?.text || '' };
}
const cwdIn = (text) => {
  const m = /"cwd":("(?:[^"\\]|\\.)*")/.exec(text);
  return m ? JSON.parse(m[1]) : '';
};
/** OpenCode has a database. Opened for reading only. */
function openCode(id) {
  const base = process.env.XDG_DATA_HOME || path.join(require('node:os').homedir(), '.local', 'share'),
    f = there(path.join(base, 'opencode', 'opencode.db'));
  if (!f) return null;
  let db;
  try {
    db = new (require('node:sqlite').DatabaseSync)(f, { readOnly: true });
  } catch {
    return null; // a Node before 22.13
  }
  try {
    const s = db.prepare('select directory from session where id = ?').get(id);
    if (!s) return null;
    const rows = db
      .prepare('select m.data as m, p.data as p from part p join message m on m.id = p.message_id where p.session_id = ? order by p.time_created desc, p.id desc limit 600')
      .all(id)
      .reverse();
    return {
      folder: s.directory,
      messages: tidy(
        rows.map((r) => {
          const p = JSON.parse(r.p);
          if (p.type === 'tool') return ['step', step(p.tool, p.state?.input)];
          return p.type === 'text' && !p.synthetic ? [JSON.parse(r.m).role === 'user' ? 'you' : 'agent', p.text] : null;
        }),
      ),
    };
  } catch {
    return null;
  } finally {
    db.close();
  }
}
/** Where a session is saved: { dir: the account's folder, folder: where it was started }, or null. also: one more account to look in. */
export function where(source, id, also) {
  const tool = Object.hasOwn(TOOL, source) ? TOOL[source] : '';
  if (!FILE[tool] || !ID.test(String(id))) return null;
  for (const dir of new Set([also, defaultDir(tool), ...linked().filter((x) => x.tool === tool).map((x) => x.dir)].filter(Boolean))) {
    const f = FILE[tool](dir, id);
    try {
      if (f) return { dir, folder: cwdIn(part(f, 0, 65536)) };
    } catch {
      // it can't be read
    }
  }
  return null;
}
/** The conversation of a session: { folder, messages, more }, or null when there's none to read. */
export function talk(source, id, dirs) {
  const tool = Object.hasOwn(TOOL, source) ? TOOL[source] : '';
  if (!tool || !ID.test(String(id))) return null;
  if (tool === 'opencode') {
    const o = openCode(id);
    return o && cut(o);
  }
  if (!FILE[tool]) return null;
  for (const d of new Set(dirs || [defaultDir(tool), ...linked().filter((x) => x.tool === tool).map((x) => x.dir)])) {
    const f = FILE[tool](d, id);
    if (!f) continue;
    try {
      const size = fs.statSync(f).size,
        head = part(f, 0, 65536);
      // a long session's file can be huge. Its end is what matters
      let n = LIMIT.read,
        got = [];
      for (;;) {
        const text = part(f, Math.max(0, size - n), Math.min(size, n));
        got = lines(tool, size > n ? text.slice(text.indexOf('\n') + 1) : text);
        if (got.length >= 30 || n >= size || n >= LIMIT.read * 8) break;
        n *= 3;
      }
      const own = path.join(path.dirname(f), '..', '.project_root'); // Gemini CLI writes the folder next to its sessions
      return cut({ folder: tool === 'gemini' && fs.existsSync(own) ? fs.readFileSync(own, 'utf8').trim() : cwdIn(head), messages: got, more: size > n });
    } catch {
      return null;
    }
  }
  return null;
}
const cut = (o) => ({ ...o, more: o.more || o.messages.length > LIMIT.messages, messages: o.messages.slice(-LIMIT.messages) });
