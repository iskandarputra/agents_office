// Copies the parts of three.js that the page uses into site/vendor/three. Run after changing the version or adding an import.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)),
  src = path.join(here, 'node_modules/three'),
  site = path.join(here, '../site'),
  dst = path.join(site, 'vendor/three'),
  seen = new Set();
fs.rmSync(dst, { recursive: true, force: true });
function take(rel) {
  if (seen.has(rel)) return;
  seen.add(rel);
  const t = fs.readFileSync(path.join(src, rel), 'utf8');
  fs.mkdirSync(path.dirname(path.join(dst, rel)), { recursive: true });
  fs.writeFileSync(path.join(dst, rel), t);
  for (const m of t.matchAll(/(?:from|import)\s*['"](\.[^'"]+)['"]/g)) take(path.join(path.dirname(rel), m[1]));
}
take('build/three.module.js');
for (const f of fs.readdirSync(path.join(site, 'js')))
  for (const m of fs.readFileSync(path.join(site, 'js', f), 'utf8').matchAll(/from\s*['"]three\/addons\/([^'"]+)['"]/g))
    take(`examples/jsm/${m[1]}`);
fs.copyFileSync(path.join(src, 'LICENSE'), path.join(dst, 'LICENSE'));
console.log(`${seen.size} files, three.js ${JSON.parse(fs.readFileSync(path.join(src, 'package.json'), 'utf8')).version}`);
