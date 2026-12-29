// Where the office keeps its own files: a private token, the port it runs on, and its activity log.
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
export const PORT = 4317;
export const dataDir = () =>
  process.env.AGENT_OFFICE_DIR ||
  path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'agent-office');
/** A path the way people write it: ~ for their own folder. */
export const short = (p) => {
  const h = os.homedir();
  return p === h ? '~' : p.startsWith(h + path.sep) ? '~' + p.slice(h.length) : p;
};
/** Accounts are told apart by their settings folder: ~/.claude is "default", ~/.claude-work is "claude-work". */
export const accountOf = (dir, home) =>
  dir && path.resolve(dir) !== path.join(os.homedir(), home) ? path.basename(path.resolve(dir)).replace(/^\./, '') : 'default';
export function ensureDir() {
  const d = dataDir();
  fs.mkdirSync(d, { recursive: true, mode: 0o700 });
  return d;
}
export function config(patch) {
  const f = path.join(ensureDir(), 'config.json');
  let c = {};
  try {
    c = JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    /* first run */
  }
  const n = {
    port: PORT,
    token: crypto.randomBytes(24).toString('hex'),
    usageToken: crypto.randomBytes(24).toString('hex'),
    ...c,
    ...patch,
  };
  for (const k of ['token', 'usageToken']) n[k] ||= crypto.randomBytes(24).toString('hex');
  if (JSON.stringify(n) !== JSON.stringify(c)) {
    const t = `${f}.${process.pid}`;
    fs.writeFileSync(t, JSON.stringify(n, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(t, f);
  }
  return n;
}
