#!/usr/bin/env node
// Called by Claude Code, Codex, Gemini CLI, Qwen Code, Copilot CLI or Antigravity when something happens in a session. It tells the office on this computer, and nothing else.
// It never prints, never blocks and never fails, so they behave exactly as they would without it. The one exception is Antigravity,
// which expects an answer from every hook: it gets {}, which means "no opinion".
import net from 'node:net'; // not node:http, which takes longer to load than everything else here
import path from 'node:path';
import fs from 'node:fs';
import { fromHook, service, paidPerToken } from '../server/sources/claude-code.mjs';
import { fromCodex } from '../server/sources/codex.mjs';
import { fromAgy } from '../server/sources/antigravity.mjs';
import { fromGemini } from '../server/sources/gemini.mjs';
import { fromQwen } from '../server/sources/qwen.mjs';
import { fromCopilot } from '../server/sources/copilot.mjs';
import { dataDir, accountOf } from '../server/paths.mjs';
import { hostOf } from '../server/usage.mjs';
import { projectOf } from '../server/project.mjs';
import { folders, roleOf, NONE } from '../server/roles.mjs';
let now = Date.now();
const done = () => process.exit(0);
setTimeout(done, 1500).unref();
process.on('uncaughtException', done);
process.on('unhandledRejection', done);
const arg = (n) => {
  const i = process.argv.indexOf(n);
  return i < 0 ? null : process.argv[i + 1];
};
const from = arg('--source') || 'claude',
  agy = from === 'agy',
  claude = from === 'claude',
  READ = { claude: fromHook, codex: fromCodex, agy: fromAgy, gemini: fromGemini, qwen: fromQwen, copilot: fromCopilot },
  // the tool's own settings folder, to tell accounts apart
  HOME = { codex: ['CODEX_HOME', '.codex'], claude: ['CLAUDE_CONFIG_DIR', '.claude'], qwen: ['QWEN_HOME', '.qwen'], copilot: ['COPILOT_HOME', '.copilot'] };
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
  // when it happened, if the tool says so: two hooks can overtake each other
  const at = new Date(said.timestamp || 0).getTime();
  if (at <= now && at > now - 5000) now = at;
  const [dir, home] = HOME[from] || [],
    account = arg('--account') || accountOf(dir && process.env[dir], home);
  const list = (READ[from] || fromHook)(said, {
    account,
    now,
    project: projectOf(claude ? process.env.CLAUDE_PROJECT_DIR : '', said.cwd),
    detail: process.argv.includes('--detail'),
    provider: !claude ? undefined : service(process.env.ANTHROPIC_BASE_URL),
    billing: !claude ? undefined : paidPerToken(process.env),
    via: !claude || !service(process.env.ANTHROPIC_BASE_URL) ? undefined : hostOf(process.env.ANTHROPIC_BASE_URL),
  }, arg('--event'));
  if (!list.length) return done();
  // the role you chose for this folder. The folder itself stays here
  const map = folders(data),
    job = roleOf(map, claude ? process.env.CLAUDE_PROJECT_DIR : '') || roleOf(map, said.cwd || said.workspacePaths?.[0]) || NONE;
  // started in a terminal of the office: which one, so that the page can take you there. Not for a "claude -p" that the session in it
  // started: that one has a session of its own, and the terminal isn't its
  const term = !(claude && /^sdk/.test(process.env.CLAUDE_CODE_ENTRYPOINT || '')) && /^[0-9a-f]{12}$/.test(process.env.AGENT_OFFICE_TERMINAL || '') ? process.env.AGENT_OFFICE_TERMINAL : undefined;
  for (const e of list) {
    if (term) e.term = term;
    if (!e.parent) e.job = job;
  }
  const body = JSON.stringify(list),
    s = net.connect(Number(cfg.port), '127.0.0.1');
  s.setTimeout(1000, done);
  s.on('error', done);
  s.on('data', done); // it has arrived
  s.on('close', done);
  s.end(`POST /api/events HTTP/1.1\r\nhost: 127.0.0.1\r\ncontent-type: application/json\r\ncontent-length: ${Buffer.byteLength(body)}\r\nauthorization: Bearer ${cfg.token}\r\nconnection: close\r\n\r\n${body}`);
});
