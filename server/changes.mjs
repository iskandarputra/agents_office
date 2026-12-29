// What is different in a session's folder since the last commit, through the git on this computer. For the window with the key only.
// Nothing here loses work: Undo puts the change into git's stash, where it can be brought back from.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
export const LIMIT = { files: 300, diff: 300e3 };
const env = () => {
  const e = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_EDITOR: 'true', LC_ALL: 'C' };
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_PREFIX', 'GIT_COMMON_DIR']) delete e[k];
  return e;
};
/** Runs git. Paths are taken as they are, never as patterns, and a project can't bring its own program for showing changes. */
const git = (cwd, args, { quiet = true, timeout = 15e3 } = {}) =>
  new Promise((ok) =>
    execFile(
      'git',
      ['--literal-pathspecs', '-c', 'core.fsmonitor=false', '-c', 'core.quotePath=false', ...args],
      { cwd, encoding: 'utf8', maxBuffer: 3e7, timeout, windowsHide: true, env: { ...env(), ...(quiet && { GIT_OPTIONAL_LOCKS: '0' }) } },
      (e, out, err) => ok({ bad: !!e, missing: e?.code === 'ENOENT', late: !!e?.killed, out: out || '', err: String(err || '').trim() }),
    ),
  );
const said = (r) => (r.late ? 'Git took too long, so it was stopped.' : (r.err || r.out.trim() || 'Git didn’t do it.').split('\n').slice(-8).join('\n').slice(0, 800));
/** Changes when the file does, so that you never undo or commit something you haven't seen. */
const mark = (f) => {
  try {
    const s = fs.lstatSync(f);
    return `${s.size}-${Math.round(s.mtimeMs)}`;
  } catch {
    return 'gone';
  }
};
/** { root, branch, files: [{ path, state, mark, plus, minus }], more } or { none } or { error }. */
export async function look(dir) {
  if (!dir || !fs.existsSync(dir)) return { none: 'I don’t know this session’s folder.' };
  const top = await git(dir, ['rev-parse', '--show-toplevel']);
  if (top.missing) return { none: 'This needs git, and it isn’t on this computer.' };
  if (top.bad) return { none: 'This folder isn’t under git, so there’s nothing to compare it with.' };
  const root = top.out.replace(/\r?\n$/, ''),
    [st, head, br] = await Promise.all([
      git(root, ['status', '--porcelain=v1', '-z', '-uall', '--no-renames']),
      git(root, ['rev-parse', '--verify', '-q', 'HEAD']),
      git(root, ['symbolic-ref', '--short', '-q', 'HEAD']),
    ]);
  if (st.bad) return { error: said(st) };
  const files = st.out
      .split('\0')
      .filter(Boolean)
      .map((l) => {
        const c = l.slice(0, 2),
          p = l.slice(3);
        return { path: p, state: /U|AA|DD/.test(c) ? 'conflict' : c === '??' || c[0] === 'A' ? 'new' : c.includes('D') ? 'deleted' : 'changed', fresh: c === '??', mark: mark(path.join(root, p)) };
      }),
    some = files.slice(0, LIMIT.files);
  if (!head.bad) {
    const n = await git(root, ['diff', '--numstat', '-z', '--no-renames', '--no-ext-diff', '--no-textconv', 'HEAD', '--']),
      by = new Map(n.out.split('\0').filter(Boolean).map((l) => [l.split('\t').slice(2).join('\t'), l.split('\t')]));
    for (const f of some) if (by.has(f.path)) [f.plus, f.minus] = by.get(f.path).slice(0, 2).map((x) => (x === '-' ? null : Number(x)));
  }
  return { root, branch: br.out.trim(), first: head.bad, files: some, more: files.length - some.length };
}
/** One file's change as text. */
export async function diff(dir, file) {
  const l = await look(dir),
    f = l.files?.find((x) => x.path === file);
  if (!f) return { error: 'This file isn’t changed any more.' };
  const at = path.join(l.root, f.path);
  let text = '';
  if (f.fresh || l.first) {
    const s = fs.lstatSync(at, { throwIfNoEntry: false });
    if (!s) return { error: 'This file is gone.' };
    if (s.isSymbolicLink()) text = `+${fs.readlinkSync(at)}`;
    else if (!s.isFile()) return { mark: f.mark, note: 'This is a folder with a project of its own.' };
    else if (s.size > LIMIT.diff) return { mark: f.mark, note: 'This file is too long to show here.' };
    else {
      const b = fs.readFileSync(at);
      if (b.includes(0)) return { mark: f.mark, note: 'This isn’t a text file.' };
      text = b.toString('utf8').replace(/\n$/, '').split('\n').map((x) => `+${x}`).join('\n');
    }
  } else {
    const r = await git(l.root, ['diff', '--no-renames', '--no-ext-diff', '--no-textconv', '--no-color', 'HEAD', '--', f.path]);
    if (r.bad) return { error: said(r) };
    if (/^Binary files /m.test(r.out)) return { mark: f.mark, note: 'This isn’t a text file.' };
    const i = r.out.indexOf('\n@@');
    text = i < 0 ? r.out : r.out.slice(i + 1);
  }
  return text.length > LIMIT.diff ? { mark: f.mark, note: 'This change is too long to show here.' } : { mark: f.mark, text };
}
/** The files somebody chose, if they are still as they were seen. want: [{ path, mark }] */
async function chosen(dir, want) {
  const l = await look(dir);
  if (!l.files) return { error: l.error || l.none };
  if (!Array.isArray(want) || !want.length) return { error: 'Choose a file first.' };
  const files = [];
  for (const w of want) {
    const f = l.files.find((x) => x.path === w?.path);
    if (!f || f.mark !== w.mark) return { error: `${path.basename(String(w?.path))} has changed since you looked. Look again first.` };
    if (f.state === 'conflict') return { error: `${path.basename(f.path)} has a conflict. That needs git itself.` };
    files.push(f);
  }
  return { l, files, paths: files.map((f) => f.path) };
}
let busy = Promise.resolve();
const alone = (f) => (busy = busy.then(f, f)); // two clicks must not meet in git
export const undo = (dir, want) =>
  alone(async () => {
    const { error, l, files, paths } = await chosen(dir, want);
    if (error) return { error };
    if (l.first) return { error: 'There’s no commit yet to go back to.' };
    const gone = files.filter((f) => f.state === 'deleted').map((f) => f.path);
    if (gone.length) await git(l.root, ['reset', '-q', '--', ...gone], { quiet: false }); // git can't stash what was deleted with "git rm"
    const was = (await git(l.root, ['rev-parse', '-q', '--verify', 'refs/stash'])).out.trim(),
      r = await git(l.root, ['stash', 'push', '-q', '--include-untracked', '-m', 'Undone in the Agent office', '--', ...paths], { quiet: false, timeout: 60e3 }),
      id = (await git(l.root, ['rev-parse', '-q', '--verify', 'refs/stash'])).out.trim();
    if (r.bad || !id || id === was) return { error: said(r) };
    return { undone: id };
  });
export const back = (dir, id) =>
  alone(async () => {
    const l = await look(dir);
    if (!l.root) return { error: l.none || l.error };
    const n = (await git(l.root, ['stash', 'list', '--format=%H'])).out.split('\n').indexOf(String(id));
    if (!/^[0-9a-f]{40,64}$/.test(String(id)) || n < 0) return { error: 'This was already brought back.' };
    const r = await git(l.root, ['stash', 'pop', '-q', `stash@{${n}}`], { quiet: false, timeout: 60e3 });
    return r.bad ? { error: `${said(r)}\nThe change is still safe in git’s stash.` } : {};
  });
export const commit = (dir, want, message) =>
  alone(async () => {
    if (typeof message !== 'string' || !message.trim()) return { error: 'Write what this change does first.' };
    const { error, l, files, paths } = await chosen(dir, want);
    if (error) return { error };
    const fresh = files.filter((f) => f.fresh).map((f) => f.path);
    if (fresh.length) {
      const a = await git(l.root, ['add', '--', ...fresh], { quiet: false });
      if (a.bad) return { error: said(a) };
    }
    // only these files, whatever else is prepared. The project's own checks run, as always
    const r = await git(l.root, ['commit', '-q', '-m', message.trim().slice(0, 5000), '--only', '--', ...paths], { quiet: false, timeout: 180e3 });
    if (r.bad) {
      if (fresh.length && !l.first) await git(l.root, ['reset', '-q', '--', ...fresh], { quiet: false });
      return { error: said(r) };
    }
    return { commit: (await git(l.root, ['rev-parse', '--short', 'HEAD'])).out.trim() };
  });
