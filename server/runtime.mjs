// Only for the installed app. Claude Code starts the hooks long after the app was opened, so they need a place that stays: an
// AppImage runs from a new folder each time, and macOS may do the same with an app. There the hooks and Node are copied next to the
// office's own files. On Windows and with the .deb the installed folder stays, and nothing is copied.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureDir } from './paths.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
/** What the build wrote: { kind, version }, or null when this runs from the folder. */
export function packed(root = ROOT) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, 'packed.json'), 'utf8'));
  } catch {
    return null;
  }
}
/** Where the hooks are for good: { node, root, moved }, or null when they can stay where they are. */
export function settle({ root = ROOT, node = process.execPath, data = ensureDir() } = {}) {
  const p = packed(root);
  if (!p || !['appimage', 'mac'].includes(p.kind)) return null;
  const to = path.join(data, 'runtime'),
    exe = path.join(to, 'node'),
    mark = path.join(to, 'version'),
    want = `${p.version} ${process.versions.node} ${p.build || ''}`;
  let have = '';
  try {
    have = fs.readFileSync(mark, 'utf8');
  } catch {
    // the first time
  }
  if (have !== want) {
    const t = `${to}.new`;
    fs.rmSync(t, { recursive: true, force: true });
    fs.mkdirSync(path.join(t, 'site', 'js'), { recursive: true, mode: 0o700 });
    fs.copyFileSync(node, path.join(t, 'node'));
    fs.chmodSync(path.join(t, 'node'), 0o755);
    for (const d of ['hook', 'server']) fs.cpSync(path.join(root, d), path.join(t, d), { recursive: true });
    fs.copyFileSync(path.join(root, 'site', 'js', 'roles.js'), path.join(t, 'site', 'js', 'roles.js'));
    fs.copyFileSync(path.join(root, 'package.json'), path.join(t, 'package.json'));
    fs.writeFileSync(path.join(t, 'version'), want);
    fs.rmSync(`${to}.old`, { recursive: true, force: true });
    if (fs.existsSync(to)) fs.renameSync(to, `${to}.old`); // a hook that is running keeps its file
    fs.renameSync(t, to);
    fs.rmSync(`${to}.old`, { recursive: true, force: true });
  }
  return { node: exe, root: to };
}
