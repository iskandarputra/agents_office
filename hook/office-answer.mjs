#!/usr/bin/env node
// Only in Claude Code's settings if you chose "connect --control". Lets you answer and write to a session on the office page.
//   ask:  a question is open. Waits for your answer on the page and hands it over. The question in the terminal stays open too;
//         if you answer there first, Claude Code ends this program.
//   wait: a turn is over. Waits for a message from the page and wakes the session with it (exit code 2, asyncRewake).
// It decides nothing itself. Whenever anything is wrong it says nothing, and Claude Code goes on as if it weren't there.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile, execFileSync } from 'node:child_process';
import { dataDir } from '../server/paths.mjs';
const what = process.argv[2],
  arg = (n) => {
    const i = process.argv.indexOf(n);
    return i < 0 ? null : process.argv[i + 1];
  },
  quit = () => process.exit(0),
  end = Date.now() + (Number(arg('--for')) || 3600) * 1000 - 5000;
process.on('uncaughtException', quit);
process.on('unhandledRejection', quit);
// "claude -p" and programs built on it have nobody in front of them and expect an answer at once
if (/^sdk/.test(process.env.CLAUDE_CODE_ENTRYPOINT || '') && !remote()) quit();
for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, quit);
// Claude Code ends this program with itself. If it was killed, nobody does, so look now and then whether it's still there.
const parent = process.ppid,
  alive = (pid) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch (e) {
      return e.code === 'EPERM';
    }
  };
let above = 0; // Claude Code itself, when a shell stands between
if (process.platform !== 'win32')
  execFile('ps', ['-o', 'ppid=', '-p', String(parent)], (e, out) => {
    above = e ? 0 : Number(out) || 0;
  });
setInterval(() => {
  if (process.ppid !== parent || !alive(parent) || (above > 1 && !alive(above))) quit();
}, 10000).unref();
let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => {
  raw += d;
});
process.stdin.on('end', async () => {
  const h = JSON.parse(raw),
    file = path.join(arg('--data') || dataDir(), 'config.json');
  if (!h.session_id || !['ask', 'wait'].includes(what) || (what === 'wait' && h.agent_id)) return quit();
  const newest = what === 'wait' ? newestOf(path.dirname(file), String(h.session_id)) : () => true;
  const body = JSON.stringify(
    what === 'ask'
      ? { session: h.session_id, agent: h.agent_id ? `${h.session_id}/${h.agent_id}` : h.session_id, tool: h.tool_name, input: h.tool_input }
      : { session: h.session_id },
  );
  if (what === 'ask' && h.tool_name === 'Bash') watch(String(h.tool_input?.command || ''));
  // the office may be closed or start again while this waits
  while (Date.now() < end) {
    const r = await post(file, body);
    if (r?.done) return quit();
    if (r?.decision) {
      const out = JSON.stringify({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: r.decision } });
      return process.stdout.write(out, quit);
    }
    if (r?.text) return process.stderr.write(`The user wrote this on their Agent office page, for this session:\n\n${r.text}\n`, () => process.exit(2));
    await new Promise((a) => setTimeout(a, 2000));
    if (!newest()) return quit();
  }
  quit();
});
/** You said yes in the terminal: Claude Code doesn't tell this program, and a command can run for minutes. But then the command runs, as a
 *  child of Claude Code that wasn't there before. Only looked for here, and nothing of it is sent anywhere. */
function watch(command) {
  // Claude Code puts the command into quotes, so look for its longest plain piece
  const piece = (command.match(/[\w./:=@%+, -]{6,}/g) || []).sort((a, b) => b.length - a.length)[0];
  if (!piece || process.platform === 'win32') return;
  let first = null;
  const look = () =>
    execFile('ps', ['-ww', '-A', '-o', 'pid=,ppid=,args='], { encoding: 'utf8', maxBuffer: 3e7, timeout: 4000 }, (e, out) => {
      if (e && !out) return;
      const l = new Set();
      for (const x of out.split('\n')) {
        const m = /^\s*(\d+)\s+(\d+)\s/.exec(x);
        if (m && [parent, above].includes(+m[2]) && +m[1] > 1 && ![process.pid, parent].includes(+m[1]) && x.includes(piece)) l.add(m[1]);
      }
      if (first && [...l].some((p) => !first.has(p))) quit();
      first ??= l;
    });
  look();
  setInterval(look, 2500).unref();
}
/** Remote Control starts sessions the way programs do, but you are there, in the Claude app. The app keeps showing the question too, and
 *  whichever answer comes first counts. A "claude -p" that such a session starts inherits the marker, so the program itself is checked. */
function remote() {
  if (process.env.CLAUDE_CODE_ENVIRONMENT_KIND !== 'bridge' || process.platform === 'win32') return false;
  const see = (pid) => {
    try {
      const m = /^\s*(\d+)\s+(.*)$/s.exec(execFileSync('ps', ['-ww', '-o', 'ppid=,args=', '-p', String(pid)], { encoding: 'utf8', timeout: 2000 }));
      return { up: +m[1], args: m[2] };
    } catch {
      return { up: 0, args: '' };
    }
  };
  let p = see(process.ppid);
  if (p.args.includes('office-answer.mjs')) p = see(p.up); // a shell stands between
  return /\s--sdk-url[\s=]/.test(p.args);
}
/** One of these starts after every turn. The office sends the older ones away, but while it's closed nobody does, and they'd add up for a
 *  day. So the newest leaves its number in a small file, and the others go when they see it. Says whether this is still the newest. */
function newestOf(dir, session) {
  const f = path.join(dir, `waiting-${createHash('sha256').update(session).digest('hex').slice(0, 16)}`),
    me = String(process.pid),
    mine = () => {
      try {
        return fs.readFileSync(f, 'utf8') === me;
      } catch {
        return false; // a newer one was here and has left
      }
    };
  try {
    fs.writeFileSync(f, me, { mode: 0o600 });
  } catch {
    return () => true; // no place for the file: wait as before
  }
  process.on('exit', () => {
    try {
      if (mine()) fs.unlinkSync(f);
    } catch {
      // gone already
    }
  });
  return mine;
}
function post(file, body) {
  return new Promise((ok) => {
    let cfg, late;
    const a = (x) => {
      clearTimeout(late); // or each try while the office is closed stays in memory until the end
      ok(x);
    };
    try {
      cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      return a(null);
    }
    const r = http.request(
      {
        host: '127.0.0.1',
        port: cfg.port,
        path: `/api/control/${what}`,
        method: 'POST',
        headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), authorization: `Bearer ${cfg.token}` },
      },
      (s) => {
        let b = '';
        s.setEncoding('utf8');
        s.on('data', (d) => {
          b += d;
        });
        s.on('error', () => a(null));
        s.on('end', () => {
          if (s.statusCode >= 400 && s.statusCode < 500) return a({ done: true }); // an office that doesn't do this
          try {
            a(JSON.parse(b));
          } catch {
            a(null);
          }
        });
      },
    );
    r.on('error', () => a(null));
    late = setTimeout(() => r.destroy(), Math.max(1000, end - Date.now())).unref();
    r.end(body);
  });
}
