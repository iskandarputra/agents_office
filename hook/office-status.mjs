#!/usr/bin/env node
// Claude Code's status line. It tells the office how much of the 5-hour and weekly limits is used, then shows your own
// status line as before (--then), or a short line with the limits if you had none.
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { dataDir, accountOf } from '../server/paths.mjs';
const arg = (n) => {
  const i = process.argv.indexOf(n);
  return i < 0 ? null : process.argv[i + 1];
};
let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => {
  raw += d;
});
process.stdin.on('end', async () => {
  let j = {};
  try {
    j = JSON.parse(raw);
  } catch {
    /* shown below as far as possible */
  }
  const w = {},
    r = j.rate_limits || {};
  for (const k of ['five_hour', 'seven_day', 'spend_limit'])
    if (Number.isFinite(r[k]?.used_percentage)) w[k] = { used: r[k].used_percentage, resets: r[k].resets_at };
  const [code] = await Promise.all([show(j, w), tell(j, w)]);
  process.exit(code);
});
function show(j, w) {
  const mine = arg('--then');
  if (mine)
    return new Promise((ok) => {
      const c = spawn(Buffer.from(mine, 'base64').toString('utf8'), { shell: bash() || true, stdio: ['pipe', 'inherit', 'inherit'] });
      c.on('error', () => ok(1));
      c.on('close', (x) => ok(x ?? 1));
      c.stdin.on('error', () => {});
      c.stdin.end(raw);
    });
  const p = (x) => `${Math.round(x.used)}%`,
    l = [w.five_hour && `5-hour limit ${p(w.five_hour)} used`, w.seven_day && `week ${p(w.seven_day)} used`].filter(Boolean);
  console.log(l.length ? l.join(', ') : j.model?.display_name || 'Claude Code');
  return Promise.resolve(0);
}
/** On Windows, Claude Code runs a status line in Git Bash when that is there, so yours was written for it. */
function bash() {
  const e = process.env;
  if (process.platform !== 'win32') return null;
  return [e.CLAUDE_CODE_GIT_BASH_PATH, ...[e.ProgramFiles, e['ProgramFiles(x86)'], e.LOCALAPPDATA && path.join(e.LOCALAPPDATA, 'Programs')].map((d) => d && path.join(d, 'Git', 'bin', 'bash.exe'))].find((f) => f && fs.existsSync(f));
}
function tell(j, windows) {
  return new Promise((ok) => {
    try {
      if (!Object.keys(windows).length) return ok();
      const cfg = JSON.parse(fs.readFileSync(path.join(arg('--data') || dataDir(), 'config.json'), 'utf8')),
        body = JSON.stringify({
          source: 'claude-code',
          account: arg('--account') || accountOf(process.env.CLAUDE_CONFIG_DIR, '.claude'),
          session: j.session_id,
          windows,
        });
      const q = http.request(
        {
          host: '127.0.0.1',
          port: cfg.port,
          path: '/api/usage/limits',
          method: 'POST',
          timeout: 700,
          headers: {
            'content-type': 'application/json',
            'content-length': Buffer.byteLength(body),
            authorization: `Bearer ${cfg.token}`,
          },
        },
        (s) => {
          s.resume();
          s.on('end', ok);
        },
      );
      q.on('error', ok);
      q.on('timeout', () => q.destroy());
      q.end(body);
    } catch {
      ok();
    }
  });
}
