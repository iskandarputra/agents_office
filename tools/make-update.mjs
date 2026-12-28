// Makes an update package out of two versions of this folder, for people who already have the older one.
//   node tools/make-update.mjs ../agent-office-1.0.0 ../agent-office-update     old version, where to put the package
// The package holds update/update.mjs, the new and changed files, and the old text files so that local edits can be merged.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
  [old, out] = process.argv.slice(2).map((p) => path.resolve(p));
if (!out || fs.existsSync(out)) throw new Error('Give the folder of the old version and a new folder that does not exist yet.');
const SKIP = new Set(['node_modules', 'out', '.git', '.update-backup', '__pycache__', 'update.log']),
  walk = (d, p = '') =>
    fs
      .readdirSync(path.join(d, p), { withFileTypes: true })
      .flatMap((e) =>
        SKIP.has(e.name) || ['pipeline/build', 'pipeline/source/rocketbox', 'pipeline/source/menagerie'].includes(p + e.name)
          ? []
          : e.isDirectory()
            ? walk(d, p + e.name + '/')
            : [p + e.name],
      ),
  hash = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'),
  copy = (a, b) => {
    fs.mkdirSync(path.dirname(b), { recursive: true });
    fs.copyFileSync(a, b);
  },
  version = (d) => JSON.parse(fs.readFileSync(path.join(d, 'package.json'), 'utf8')).version,
  A = new Set(walk(old)),
  files = [];
for (const p of walk(root).sort()) {
  const n = hash(path.join(root, p)),
    o = A.has(p) ? hash(path.join(old, p)) : null;
  A.delete(p);
  if (n === o) continue;
  files.push({ path: p, old: o, new: n });
  copy(path.join(root, p), path.join(out, 'files', p));
  if (o && /\.(m?js|json|md|html|py|txt|sh)$/.test(p)) copy(path.join(old, p), path.join(out, 'base', p));
}
if (A.size) console.log('Only in the old version, and left alone by the update:', [...A].join(', '));
const m = { from: version(old), to: version(root), restart: files.some((f) => /^(server|hook|bin)\//.test(f.path)), files };
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(m, null, 1));
copy(path.join(root, 'update/update.mjs'), path.join(out, 'update.mjs'));
console.log(`${m.from} to ${m.to}: ${files.length} files, ${files.filter((f) => !f.old).length} new. In ${out}`);
