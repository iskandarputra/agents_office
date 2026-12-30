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
const good = new Map(); // what was last read or written, per file
/**
 * The office's own settings, with what `patch` changes. A file that can't be understood, for example after a typo, is never just
 * replaced: a running office goes on with what it knew, and before anything is written the file is kept under another name.
 */
export function config(patch) {
  const f = path.join(ensureDir(), 'config.json');
  let c = {},
    raw = null,
    lost;
  try {
    raw = fs.readFileSync(f, 'utf8');
  } catch (e) {
    if (e.code !== 'ENOENT') {
      if (good.has(f) && !patch) return structuredClone(good.get(f));
      throw new Error(`I can't read the office's settings in ${short(f)}: ${e.code || e.message}`);
    }
    /* first run */
  }
  if (raw !== null) {
    try {
      c = JSON.parse(raw);
    } catch {
      c = null;
    }
    if (!c || typeof c !== 'object' || Array.isArray(c)) {
      const had = good.get(f);
      if (had && !patch) return structuredClone(had);
      const kept = path.join(path.dirname(f), `config-broken-${Date.now()}.json`);
      fs.writeFileSync(kept, raw, { mode: 0o600 });
      c = structuredClone(had || {});
      if (!had) {
        lost = path.basename(kept);
        console.error(`The office couldn't read its settings, so it begins with new ones. Your old ones are in ${short(kept)}. To get them back, correct that file, close the office and rename it to config.json.`);
      }
      raw = null;
    }
  }
  const n = {
    port: PORT,
    token: crypto.randomBytes(24).toString('hex'),
    usageToken: crypto.randomBytes(24).toString('hex'),
    ...c,
    ...(lost ? { lost } : {}), // Set up says so until something is set up again
    ...patch,
  };
  for (const k of ['token', 'usageToken']) n[k] ||= crypto.randomBytes(24).toString('hex');
  if (raw === null || JSON.stringify(n) !== JSON.stringify(c)) {
    const t = `${f}.${process.pid}`;
    fs.writeFileSync(t, JSON.stringify(n, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(t, f);
  }
  good.set(f, structuredClone(n));
  return n;
}
