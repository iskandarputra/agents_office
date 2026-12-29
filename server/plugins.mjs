// Plugins: small views that somebody wrote for the office, each in a folder of its own under "plugins" next to config.json:
// plugin.json with a name and one sentence, and main.js. A plugin runs in a worker inside a frame that is sealed off, so it
// can't reach the office, its key, your files or the internet. It gets what everybody in the room sees, and answers with text to show.
// Which ones may run is up to the page, where you allow one exact version. Nothing of a plugin ever runs in this program.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const FRAME = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'site', 'plugin'),
  MAX = 500e3,
  NAME = /^[a-z0-9][a-z0-9-]{0,39}$/,
  text = (x, n) => (typeof x === 'string' ? x.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : ''),
  hash = (...x) => crypto.createHash('sha256').update(x.join('\0')).digest('hex');
/** One plugin as it is now, or null. mark is another one as soon as a letter of it changes. */
export function plugin(dir, id) {
  if (!dir || !NAME.test(id || '')) return null;
  try {
    const at = (f) => path.join(dir, id, f),
      read = (f) => {
        if (!fs.statSync(at(f)).isFile() || fs.statSync(at(f)).size > MAX) throw 0;
        return fs.readFileSync(at(f), 'utf8');
      },
      about = read('plugin.json'),
      code = read('main.js'),
      j = JSON.parse(about);
    return { id, name: text(j.name, 40) || id, about: text(j.about, 200), mark: hash(about, code), code };
  } catch {
    return null;
  }
}
export function plugins(dir) {
  let l = [];
  try {
    l = fs.readdirSync(dir).sort().slice(0, 100);
  } catch {
    // none yet
  }
  return l.map((id) => plugin(dir, id)).filter(Boolean).slice(0, 30);
}
/** The page in the frame: { html, policy }. The policy holds even when somebody opens the address by itself. */
export function frame(p) {
  const code = JSON.stringify(p.code).replace(/</g, '\\u003c'), // only read there, and handed to a worker
    own = fs.readFileSync(path.join(FRAME, 'frame.js'), 'utf8'),
    css = fs.readFileSync(path.join(FRAME, 'frame.css'), 'utf8');
  return {
    html: `<!doctype html><html lang="en"><meta charset="utf-8"><title>Plugin</title><style>${css}</style><main id="root"></main><script id="code" type="application/json">${code}</script><script>${own}</script></html>`,
    // the worker has this policy too, so it can't connect to anything
    policy: `sandbox allow-scripts; default-src 'none'; script-src 'sha256-${crypto.createHash('sha256').update(own).digest('base64')}'; worker-src blob:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'`,
  };
}
