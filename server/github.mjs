// Pull requests of the repositories you listed with "github". It asks GitHub's own program, gh, which has your sign-in: the office
// never sees or keeps a key. It only reads, and GitHub gets nothing but the name of the repository.
import { execFile } from 'node:child_process';
const MIN = 60e3,
  EVERY = 5 * MIN;
export const isRepo = (x) => typeof x === 'string' && /^[A-Za-z0-9][\w.-]*\/[A-Za-z0-9_.][\w.-]*$/.test(x) && x.length < 140;
const gh = (args) =>
  new Promise((ok, no) =>
    execFile('gh', args, { timeout: 20000, maxBuffer: 2e7, env: { ...process.env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1' } }, (e, out, err) => {
      if (e) no(Object.assign(e, { err }));
      else ok(out);
    }),
  );
/** All checks of a pull request in one word. */
export function checks(l) {
  if (!Array.isArray(l) || !l.length) return 'none';
  const s = l.map((c) => String(c.conclusion || c.state || c.status || '').toUpperCase());
  if (s.some((x) => ['FAILURE', 'ERROR', 'TIMED_OUT', 'STARTUP_FAILURE', 'ACTION_REQUIRED'].includes(x))) return 'failed';
  return s.every((x) => ['SUCCESS', 'NEUTRAL', 'SKIPPED', 'CANCELLED', 'STALE'].includes(x)) ? 'passed' : 'running';
}
const link = (u) => (/^https:\/\//.test(u) ? u : '');
export class GitHub {
  /** repos() gives the list. It is asked each time, so a change counts at once. */
  constructor({ repos = () => [], run = gh } = {}) {
    Object.assign(this, { repos, run });
    this.by = new Map(); // repository: { open, merged, error }
    this.at = null;
    this.tried = 0;
  }
  get list() {
    return this.repos().filter(isRepo).slice(0, 20);
  }
  /** Asks at most every five minutes. The page calls this, so nothing is asked while no page is open. */
  async check(now = Date.now()) {
    const l = this.list;
    if (this.busy || !l.length || (now - this.tried < EVERY && l.every((r) => this.by.has(r)))) return;
    this.busy = true;
    this.tried = now;
    try {
      await Promise.all(l.map(async (r) => this.by.set(r, await this.read(r))));
      this.at = now;
    } finally {
      this.busy = false;
    }
  }
  async read(repo) {
    try {
      const [a, b] = await Promise.all([
        this.run(['pr', 'list', '-R', repo, '--state', 'open', '--limit', '30', '--json', 'number,title,url,isDraft,reviewDecision,headRefOid,statusCheckRollup,createdAt']),
        this.run(['pr', 'list', '-R', repo, '--state', 'merged', '--limit', '10', '--json', 'number,title,url,mergedAt']),
      ]);
      return {
        open: JSON.parse(a).map((p) => ({
          n: p.number,
          title: String(p.title).slice(0, 140),
          url: link(p.url),
          draft: !!p.isDraft,
          review: p.reviewDecision === 'APPROVED' ? 'approved' : p.reviewDecision === 'CHANGES_REQUESTED' ? 'changes' : '',
          checks: checks(p.statusCheckRollup),
          head: String(p.headRefOid || '').slice(0, 12),
          at: Date.parse(p.createdAt) || null,
        })),
        merged: JSON.parse(b)
          .map((p) => ({ n: p.number, title: String(p.title).slice(0, 140), url: link(p.url), at: Date.parse(p.mergedAt) || 0 }))
          .sort((x, y) => y.at - x.at),
        error: null,
      };
    } catch (e) {
      const t = `${e.err || ''}`;
      return {
        open: [],
        merged: [],
        error:
          e.code === 'ENOENT'
            ? "GitHub's program gh isn't installed. The office uses it to read pull requests."
            : /auth login|not logged|401/i.test(t)
              ? 'gh is not signed in. Run gh auth login.'
              : /could not resolve|404|not found/i.test(t)
                ? "GitHub doesn't know this repository, or you may not see it."
                : "GitHub didn't answer.",
      };
    }
  }
  report(now = Date.now()) {
    const l = this.list;
    if (!l.length) return { state: 'none' };
    return {
      state: this.at === null ? 'wait' : 'ok',
      now,
      at: this.at,
      repos: l.filter((r) => this.by.has(r)).map((r) => ({ repo: r, ...this.by.get(r) })),
    };
  }
  /** Failed checks, once for each new version of a pull request. */
  notices() {
    return this.list.flatMap((r) => (this.by.get(r)?.open || []).filter((p) => p.checks === 'failed' && !p.draft).map((p) => ({ id: `checks-${r}-${p.n}-${p.head}`, kind: 'checks' })));
  }
  /** Merged in the last two hours: worth a small celebration. */
  marks(now = Date.now()) {
    return this.list.flatMap((r) => (this.by.get(r)?.merged || []).filter((p) => p.at > now - 120 * MIN).map((p) => ({ id: `merge-${r}-${p.n}`, kind: 'merge', project: r.split('/')[1] })));
  }
}
