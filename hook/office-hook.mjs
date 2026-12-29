#!/usr/bin/env node
// Called by Claude Code, Codex or Antigravity when something happens in a session. It tells the office on this computer, and nothing else.
// It never prints, never blocks and never fails, so they behave exactly as they would without it. The one exception is Antigravity,
// which expects an answer from every hook: it gets {}, which means "no opinion".
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fromHook, service, paidPerToken } from '../server/sources/claude-code.mjs';
import { fromCodex } from '../server/sources/codex.mjs';
import { fromAgy } from '../server/sources/antigravity.mjs';
import { dataDir, accountOf } from '../server/paths.mjs';
import { hostOf } from '../server/usage.mjs';
import { projectOf } from '../server/project.mjs';
import { folders, roleOf, NONE } from '../server/roles.mjs';
const now = Date.now(),
  done = () => process.exit(0);
setTimeout(done, 1500).unref();
process.on('uncaughtException', done);
process.on('unhandledRejection', done);
const arg = (n) => {
  const i = process.argv.indexOf(n);
  return i < 0 ? null : process.argv[i + 1];
};
const from = arg('--source') || 'claude',
  codex = from === 'codex',
  agy = from === 'agy',
  claude = !codex && !agy;
if (agy) process.stdout.write('{}');
let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => {
  raw += d;
});
process.stdin.on('end', () => {
  const data = arg('--data') || dataDir(),
    cfg = JSON.parse(fs.readFileSync(path.join(data, 'config.json'), 'utf8')),
    said = JSON.parse(raw);
  const dir = codex ? process.env.CODEX_HOME : claude ? process.env.CLAUDE_CONFIG_DIR : undefined,
    home = codex ? '.codex' : '.claude',
    account = arg('--account') || accountOf(dir, home);
  const list = (codex ? fromCodex : agy ? fromAgy : fromHook)(said, {
    account,
    now,
    project: projectOf(claude ? process.env.CLAUDE_PROJECT_DIR : '', said.cwd),
    detail: process.argv.includes('--detail'),
    provider: !claude ? undefined : service(process.env.ANTHROPIC_BASE_URL),
    billing: !claude ? undefined : paidPerToken(process.env),
    via: !claude || !service(process.env.ANTHROPIC_BASE_URL) ? undefined : hostOf(process.env.ANTHROPIC_BASE_URL),
  });
  if (!list.length) return done();
  // the role you chose for this folder. The folder itself stays here
  const map = folders(data),
    job = roleOf(map, claude ? process.env.CLAUDE_PROJECT_DIR : '') || roleOf(map, said.cwd || said.workspacePaths?.[0]) || NONE;
  for (const e of list) if (!e.parent) e.job = job;
  const body = JSON.stringify(list),
    r = http.request(
      {
        host: '127.0.0.1',
        port: cfg.port,
        path: '/api/events',
        method: 'POST',
        timeout: 1000,
        headers: {
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(body),
          authorization: `Bearer ${cfg.token}`,
        },
      },
      (s) => {
        s.resume();
        s.on('end', done);
      },
    );
  r.on('error', done);
  r.on('timeout', done);
  r.end(body);
});
