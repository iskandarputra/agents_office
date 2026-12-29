// The folder a session belongs to. It runs inside the hook, and only the folder's name goes to the office, never the path.
import fs from 'node:fs';
import path from 'node:path';
/** Where the session was started, not where its last command ran. A git worktree counts as the project it was made from. */
export function projectOf(start, cwd) {
  const dir = start || cwd;
  if (typeof dir !== 'string' || !dir) return '';
  try {
    // in a worktree .git is a small file that points to the real one
    const m = /^gitdir: (.+?)[\\/]\.git[\\/]worktrees[\\/]/m.exec(fs.readFileSync(path.join(dir, '.git'), 'utf8'));
    if (m) return path.resolve(dir, m[1]);
  } catch {
    // an ordinary folder, or one that is gone
  }
  return dir;
}
