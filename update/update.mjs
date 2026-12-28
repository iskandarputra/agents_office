#!/usr/bin/env node
// Brings an Agent office folder to a newer version. Needs only Node.js 20 or newer.
//
//   node update.mjs FOLDER            looks first, saves a backup, then updates
//   node update.mjs FOLDER --check    only says what would happen
//   node update.mjs FOLDER --undo     puts everything back to before the last update
//
// A file you changed yourself is never overwritten without a word: where both changes fit together it keeps yours and adds
// the new ones, otherwise it stops before touching anything and lists the files. Then you can choose:
//   --take-new    use the new version of those files (yours stay in the backup)
//   --keep-mine   leave those files as they are
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)),
  args = process.argv.slice(2),
  flag = (n) => args.includes('--' + n),
  say = (...x) => console.log(...x),
  stop = (...x) => {
    console.error(...x);
    process.exit(1);
  };
const known = ['check', 'undo', 'take-new', 'keep-mine'],
  odd = args.filter((a) => a.startsWith('--') && !known.includes(a.slice(2)));
if (odd.length) stop(`Don't know ${odd.join(' ')}. Options: ${known.map((k) => '--' + k).join(' ')}`);
const folder = args.find((a) => !a.startsWith('--'));
if (!folder) stop('Say which folder your office is in, for example:\n  node update.mjs ~/Documents/agent-office');
const root = path.resolve(folder),
  at = (p) => path.join(root, ...p.split('/')),
  hash = (b) => crypto.createHash('sha256').update(b).digest('hex'),
  read = (f) => (fs.existsSync(f) ? fs.readFileSync(f) : null),
  BACK = path.join(root, '.update-backup');
let pkg;
try {
  pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
} catch {
  /* said below */
}
if (pkg?.name !== 'agent-office') stop(`${root} isn't an Agent office folder: it has no package.json of the office.`);
/** Writes through a second file, so that a file is either the old one or the new one, never half of it. */
const put = (f, b, mode) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const t = `${f}.part-${process.pid}`;
  fs.writeFileSync(t, b, mode === undefined ? {} : { mode });
  fs.renameSync(t, f);
};
const drop = (f) => {
  fs.rmSync(f, { force: true });
  // take away folders that are empty now
  for (let d = path.dirname(f); d.startsWith(root + path.sep); d = path.dirname(d)) {
    if (fs.readdirSync(d).length) break;
    fs.rmdirSync(d);
  }
};
function restore(dir) {
  const r = JSON.parse(fs.readFileSync(path.join(dir, 'record.json'), 'utf8')),
    later = [];
  for (const x of r.files) {
    const now = read(at(x.path));
    if (now && hash(now) !== x.wrote && !(x.had && hash(now) === x.had)) {
      put(path.join(dir, 'after', ...x.path.split('/')), now);
      later.push(x.path);
    }
    if (x.had) put(at(x.path), fs.readFileSync(path.join(dir, 'before', ...x.path.split('/'))), x.mode);
    else if (now) drop(at(x.path));
  }
  return { r, later };
}

if (flag('undo')) {
  const L = fs.existsSync(BACK) ? fs.readdirSync(BACK).filter((d) => fs.existsSync(path.join(BACK, d, 'record.json'))) : [];
  if (!L.length) stop('There is no update to undo in this folder.');
  const dir = path.join(BACK, L.sort().at(-1)),
    { r, later } = restore(dir);
  fs.renameSync(path.join(dir, 'record.json'), path.join(dir, 'undone.json'));
  say(`Back to version ${r.from}. Reload the office page.`);
  if (later.length)
    say(
      `You had changed ${later.length} of these files since the update. Those versions are in ${path.join(dir, 'after')}:\n  ${later.join('\n  ')}`,
    );
  process.exit(0);
}

const M = JSON.parse(fs.readFileSync(path.join(here, 'manifest.json'), 'utf8')),
  fresh = (p) => fs.readFileSync(path.join(here, 'files', ...p.split('/')));
for (const x of M.files) if (hash(fresh(x.path)) !== x.new) stop('This update package is damaged. Please download it again.');
const plan = [],
  clash = [],
  merged = [];
/** Your change and the new version together, if they don't touch the same lines. Uses git, if it's there. */
function together(p, mine) {
  const base = path.join(here, 'base', ...p.split('/'));
  if (!fs.existsSync(base)) return null;
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-office-'));
  try {
    const f = path.join(d, 'mine' + path.extname(p).replace(/^\.js$/, '.mjs'));
    fs.writeFileSync(f, mine);
    const r = spawnSync('git', ['merge-file', '-p', '-q', f, base, path.join(here, 'files', ...p.split('/'))], {
      maxBuffer: 1e9,
    });
    if (r.error || r.status !== 0) return null;
    if (/\.m?js$/.test(p)) {
      fs.writeFileSync(f, r.stdout);
      if (spawnSync(process.execPath, ['--check', f]).status !== 0) return null;
    }
    if (p.endsWith('.json')) JSON.parse(r.stdout.toString());
    return r.stdout;
  } catch {
    return null;
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
}
let done = 0;
for (const x of M.files) {
  const now = read(at(x.path)),
    h = now && hash(now);
  if (h === x.new) done++;
  else if (h === x.old || (!now && !x.old)) plan.push({ ...x, bytes: fresh(x.path) });
  else {
    const both = now && together(x.path, now);
    if (both?.equals(now)) done++;
    else if (both) {
      merged.push(x.path);
      plan.push({ ...x, bytes: both });
    } else if (flag('take-new')) plan.push({ ...x, bytes: fresh(x.path) });
    else clash.push(x.path);
  }
}
if (done === M.files.length) {
  say(`This office is already version ${M.to}. Nothing to do.`);
  process.exit(0);
}
if (pkg.version !== M.from && pkg.version !== M.to)
  stop(`This update is for version ${M.from}, and this office is version ${pkg.version}. Nothing was changed.`);
if (merged.length) say(`You changed these files. Your changes stay, and the new ones are added:\n  ${merged.join('\n  ')}`);
if (clash.length) {
  const t = `You changed these files in a place that the update also changes${clash.some((p) => !read(at(p))) ? ', or removed them' : ''}:\n  ${clash.join('\n  ')}`;
  if (!flag('keep-mine')) {
    say(t);
    say('\nNothing was changed. Choose one and run it again:');
    say('  --take-new    use the new versions (yours are saved in the backup)');
    say("  --keep-mine   leave these files as they are (the new parts that need them won't work)");
    process.exit(2);
  }
  say(t + '\nThey stay as they are.');
}
if (flag('check')) {
  say(`${plan.length} files would change (${plan.filter((x) => !x.old).length} of them new). Nothing was changed.`);
  process.exit(0);
}
const name = new Date().toISOString().replace(/[:.]/g, '-'),
  dir = path.join(BACK, name),
  rec = { from: pkg.version, to: M.to, at: new Date().toISOString(), files: [] };
for (const x of plan) {
  const f = at(x.path),
    was = read(f),
    mode = was ? fs.statSync(f).mode & 0o777 : undefined;
  if (was) put(path.join(dir, 'before', ...x.path.split('/')), was);
  rec.files.push({ path: x.path, had: was && hash(was), wrote: hash(x.bytes), mode });
}
put(path.join(dir, 'record.json'), JSON.stringify(rec, null, 1));
try {
  // package.json last, so that the version changes only when everything else is in place
  for (const x of [...plan].sort((a, b) => (a.path === 'package.json') - (b.path === 'package.json'))) {
    put(at(x.path), x.bytes, rec.files.find((r) => r.path === x.path).mode);
    if (hash(fs.readFileSync(at(x.path))) !== hash(x.bytes)) throw new Error(`${x.path} was not written correctly`);
  }
} catch (e) {
  restore(dir);
  stop(`The update didn't work and was taken back: ${e.message}`);
}
say(`Updated from ${rec.from} to ${M.to}: ${plan.length} files, ${plan.filter((x) => !x.old).length} of them new.`);
say(`Backup: ${dir}`);
say('Your connection to Claude Code, your settings and your activity log were not touched.');
say(
  M.restart
    ? 'Close the office and start it again, then reload the page.'
    : 'Reload the office page to see it. The office itself can keep running.',
);
say(
  `To go back:  node ${path.relative(process.cwd(), fileURLToPath(import.meta.url)) || 'update.mjs'} ${JSON.stringify(folder)} --undo`,
);
