// The task board: what you want done, by which tool, in which folder. A task runs in a terminal of the office, so it's a session like
// any other, with your tool's own rules about what it may do. When it asks something, it waits for you.
// The board is in a file, because it should be there tomorrow. What starts by itself is not: agents can write files, so only what you
// switched on while this office runs starts without a click, and with exactly the words that you saw then.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ASK, home, plain, short } from './terminal.mjs';
import { TOOLS } from './connect.mjs';
import * as git from './changes.mjs';
export const LIMIT = { tasks: 200, text: 20000, steps: 4 };
const CALM = 5000, // this long without work means that a turn is really over
  LATE = 3 * 60e3; // without anybody by then, it's waiting in its terminal, for example to be trusted
export const slug = (text, id) =>
  `${text.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32).replace(/-$/, '') || 'task'}-${id.slice(0, 4)}`;
const step = (x) => {
  const text = plain(typeof x?.text === 'string' ? x.text : '');
  return Object.hasOwn(ASK, x?.tool || '') && text && text.length <= LIMIT.text ? { tool: x.tool, text } : null;
};
export class Tasks {
  /** agents(): everybody as in state.mjs. busy(dir): somebody works there. hold(tool, percent, account): why nothing should start now, or ''. */
  constructor({ file = null, terminals, agents, busy = () => false, hold = () => '', changed = () => {} }) {
    Object.assign(this, { file, terminals, agents, busy, hold, changed });
    this.all = new Map();
    this.shift = null; // { at, until, percent, ids, held }
    this.rev = 0;
    try {
      for (const t of JSON.parse(fs.readFileSync(file, 'utf8')))
        if (/^[0-9a-f]{12}$/.test(t?.id) && step(t) && typeof t.dir === 'string') {
          const then = (Array.isArray(t.then) ? t.then : []).map(step).filter(Boolean).slice(0, LIMIT.steps);
          const run = t.state === 'run';
          this.all.set(t.id, {
            ...step(t), account: typeof t.account === 'string' ? t.account.slice(0, 500) : '', id: t.id, dir: t.dir, then, at: Number(t.at) || Date.now(), ended: Number(t.ended) || 0, step: Number.isInteger(t.step) ? Math.max(0, Math.min(t.step, then.length)) : 0,
            copy: !!t.copy, made: git.isCopy(t.made) ? t.made : null, state: run ? 'stopped' : ['todo', 'done', 'failed', 'stopped'].includes(t.state) ? t.state : 'todo', note: run ? 'The office was closed while it ran.' : String(t.note || '').slice(0, 300),
          });
        }
    } catch {
      // no board yet
    }
  }
  save() {
    this.rev++;
    this.changed();
    if (!this.file) return;
    const t = `${this.file}.tmp`;
    fs.writeFileSync(t, JSON.stringify([...this.all.values()].map(({ term, session, begun, ...x }) => x), null, 1), { mode: 0o600 });
    fs.renameSync(t, this.file);
  }
  /** The name of its account, or '' when the tool has only one. */
  account(t) {
    return (t.account && this.terminals.tools().find((x) => x.id === t.tool)?.accounts?.find((x) => x.dir === t.account)?.name) || '';
  }
  /** Where it works. */
  dir(t) {
    return t.made ? path.join(t.made.work, t.made.sub) : t.dir;
  }
  /** also: a second tool that gets the same. Each then has a copy of its own. Returns { error } or { ids, term, error }. */
  async add({ text, tool, account = '', dir, copy, then, also, start } = {}) {
    const first = step({ text, tool }),
      more = (Array.isArray(then) ? then : []).slice(0, LIMIT.steps),
      steps = more.map(step),
      at = home(dir);
    if (!plain(String(text || ''))) return { error: 'Write what it should do first.' };
    if (!first || steps.includes(null)) return { error: 'That tool can’t be given a task, or the text is too long.' };
    if (!fs.statSync(at, { throwIfNoEntry: false })?.isDirectory()) return { error: `There’s no folder at ${at}.` };
    if (also && (!Object.hasOwn(ASK, also) || also === tool)) return { error: 'Choose another tool for the second one.' };
    if (this.all.size + (also ? 2 : 1) > LIMIT.tasks) return { error: 'The board is full. Remove something first.' };
    const have = this.terminals.tools(),
      no = [tool, also, ...steps.map((s) => s.tool)].filter(Boolean).find((x) => !have.find((h) => h.id === x)?.connected);
    if (no) return { error: `Connect ${TOOLS[no].name} in Settings, Set up first. Without that, the board can’t tell when it’s done.` };
    const mine = have.find((h) => h.id === tool).accounts || [],
      who = mine.find((x) => x.dir === account);
    if (account && !who) return { error: 'That account isn’t on this computer any more. Look in Settings, Set up.' };
    if (who && !who.connected) return { error: `Connect ${TOOLS[tool].name}, ${who.name} in Settings, Set up first. Without that, the board can’t tell when it’s done.` };
    if (copy || also) {
      const bad = await git.canCopy(at);
      if (bad) return { error: bad };
    }
    const ids = [tool, also].filter(Boolean).map((x) => {
      const id = crypto.randomBytes(6).toString('hex');
      this.all.set(id, { id, text: first.text, tool: x, account: x === tool ? account : '', dir: at, copy: !!(copy || also), made: null, then: steps, step: 0, state: 'todo', note: '', at: Date.now(), ended: 0 });
      return id;
    });
    this.save();
    if (!start) return { ids };
    const got = [];
    for (const id of ids) got.push(await this.start(id));
    return { ids, term: got[0].term, error: got.find((x) => x.error)?.error };
  }
  /** Starts it, or its next step. */
  async start(id) {
    const t = this.all.get(id);
    if (!t) return { error: 'This task isn’t on the board any more.' };
    if (t.state === 'run' || t.starting) return { error: 'It’s already running.' };
    t.starting = true;
    try {
      if (t.copy && !t.made) {
        const r = await git.copy(t.dir, slug(t.text, t.id));
        if (r.error) return this.end(t, 'failed', r.error), r;
        t.made = r;
      }
      if (['done', 'failed', 'stopped'].includes(t.state)) t.step = 0;
      return this.go(t);
    } finally {
      delete t.starting;
    }
  }
  go(t) {
    const s = t.step ? t.then[t.step - 1] : t;
    this.room();
    const r = this.terminals.open({ tool: s.tool, account: s.tool === t.tool ? t.account : '', cwd: this.dir(t), task: s.text });
    if (r.error) this.end(t, 'failed', r.error);
    else {
      Object.assign(t, { state: 'run', note: '', term: r.id, session: '', begun: Date.now(), ended: 0 });
      this.save();
    }
    return { term: r.id, error: r.error };
  }
  /** Only so many terminals fit. Those of tasks that ended long ago make room; their conversations stay readable where the tool keeps them. */
  room() {
    const l = this.terminals.list();
    if (l.length < 10) return;
    const old = [...this.all.values()].filter((t) => t.state !== 'run' && t.term && l.some((x) => x.id === t.term)).sort((a, b) => a.ended - b.ended)[0];
    if (old) this.terminals.do('close', { id: old.term });
  }
  end(t, state, note = '') {
    Object.assign(t, { state, note: String(note).slice(0, 300), ended: Date.now() });
    this.save();
  }
  who(t) {
    return t.term && this.agents().find((a) => a.term === t.term && !a.parent && !a.computer);
  }
  /** Looks how the running ones are doing. Called every few seconds and is quick. */
  async look(now = Date.now()) {
    for (const t of this.all.values()) {
      if (t.state !== 'run') continue;
      const a = this.who(t),
        term = this.terminals.all.get(t.term);
      if (a && t.session !== a.id) {
        t.session = a.id;
        this.save();
      }
      if (!term || term.over) this.end(t, 'stopped', t.session ? 'Its terminal was closed.' : 'It ended before it began to work.');
      else if (a && a.turns && !a.need && ['idle', 'failed'].includes(a.state) && now - a.since > CALM && !this.agents().some((x) => x.parent === a.id)) {
        if (a.failed) this.end(t, 'failed', 'Stopped by an error.');
        else if (a.stopped) this.end(t, 'stopped', 'You stopped it.');
        else if (t.step < t.then.length) {
          t.step++;
          this.go(t); // the hand-over that you set up with the task
        } else this.end(t, 'done');
      }
    }
    if (!this.running) {
      this.running = true;
      await this.next(now).finally(() => (this.running = false));
    }
  }
  /** What you switched on: the tasks of the board one after another. */
  async next(now) {
    const s = this.shift;
    if (!s || now < s.at) return;
    const todo = s.ids.map((id) => this.all.get(id)).filter((t) => t?.state === 'todo'),
      run = [...this.all.values()].filter((t) => t.state === 'run'),
      waits = (t) => !!this.who(t)?.need || (!t.session && now - t.begun > LATE);
    if (now >= s.until || !todo.length) return this.night(null);
    if (run.some((t) => !waits(t))) return;
    // one that waits for you keeps its folder. Another may only work elsewhere or in a copy
    const t = todo.find((x) => x.copy || (!run.some((y) => this.dir(y) === x.dir) && !this.busy(x.dir))),
      held = t ? this.hold(t.tool, s.percent, this.account(t)) : 'What’s left needs a folder where somebody is still busy.';
    if (held !== s.held) {
      s.held = held;
      this.save();
    }
    if (!held) await this.start(t.id);
  }
  /** at, until: times. null switches it off. */
  night(x) {
    if (!x) {
      if (this.shift) {
        this.shift = null;
        this.save();
      }
      return {};
    }
    const now = Date.now(),
      at = Math.max(now, Number(x.at) || 0),
      until = Number(x.until) || at + 8 * 3600e3,
      ids = [...this.all.values()].filter((t) => t.state === 'todo').map((t) => t.id);
    if (!ids.length) return { error: 'There’s nothing to do on the board.' };
    if (at > now + 24 * 3600e3 || until <= at || until > at + 24 * 3600e3) return { error: 'Choose a time within a day.' };
    this.shift = { at, until, percent: Math.min(100, Math.max(10, Number(x.percent) || 80)), ids, held: '' };
    this.save();
    return {};
  }
  async bring(id) {
    const t = this.all.get(id);
    if (!t?.made) return { error: 'This task has no copy.' };
    if (t.state === 'run') return { error: 'It’s still running.' };
    if (this.busy(t.made.root) || this.busy(t.made.work)) return { error: 'Someone is working in this folder. Wait until they’re done.' };
    const r = await git.bring(t.made, t.text.split('\n')[0]);
    if (!r.error) {
      t.note = `Brought into ${r.into}.`;
      this.save();
    }
    return r;
  }
  async remove(id) {
    const t = this.all.get(id);
    if (!t) return {};
    if (t.starting) return { error: 'It’s just starting.' };
    if (t.made) {
      const dirty = await git.left(t.made);
      if (dirty) return { error: dirty };
    }
    if (t.term && this.terminals.all.has(t.term)) this.terminals.do('close', { id: t.term });
    let kept = '';
    if (t.made) {
      await new Promise((ok) => setTimeout(ok, 800)); // what ran in there lets go of it
      const r = await git.drop(t.made);
      if (r.error) {
        this.end(t, 'stopped', r.error);
        return r;
      }
      kept = r.kept;
    }
    this.all.delete(id);
    this.save();
    return { kept };
  }
  /** For the page with the key. */
  async view() {
    const name = (t, tool) => `${TOOLS[tool].name}${tool === t.tool && this.account(t) ? `, ${this.account(t)}` : ''}`;
    const list = await Promise.all(
      [...this.all.values()].map(async (t) => {
        const a = this.who(t);
        return {
          id: t.id, text: t.text, tool: t.tool, name: name(t, t.tool), dir: short(t.dir), folder: path.basename(t.dir), then: t.then.map((s) => ({ ...s, name: name(t, s.tool) })), step: t.step, state: t.state, note: t.note, ended: t.ended,
          copy: t.copy, made: t.made && { branch: t.made.branch, ...(await git.about(t.made)) }, session: a?.id || '', term: this.terminals.all.has(t.term) ? t.term : '', need: !!a?.need,
          late: t.state === 'run' && !a && Date.now() - t.begun > 20e3,
        };
      }),
    );
    return { list, shift: this.shift && { at: this.shift.at, until: this.shift.until, percent: this.shift.percent, held: this.shift.held, left: this.shift.ids.filter((id) => this.all.get(id)?.state === 'todo').length } };
  }
  /** Numbers for the brief. */
  since(t0) {
    const l = [...this.all.values()].filter((t) => t.ended > t0);
    return { done: l.filter((t) => t.state === 'done').length, failed: l.filter((t) => t.state === 'failed').length };
  }
}
