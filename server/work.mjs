// Remembers how long agents worked on each project, how long they waited for you, and what you asked for. It holds times and
// project names only, never what was said or done. Time without news isn't counted, and work side by side counts once.
import fs from 'node:fs';
import { RULES } from './state.mjs';
const DAY = 24 * 3600e3;
export const KEEP = 100 * DAY;
const KIND = { work: 'work', think: 'work', need: 'wait' };
const pad = (n) => String(n).padStart(2, '0');
/** The day on this computer's calendar, such as 2026-12-28. */
export const dayOf = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const midnight = (t) => {
  const d = new Date(t);
  return +new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); // days with a clock change are 23 or 25 hours long
};
/** The length of all spans [from, to] together, counting time they share once. */
export const together = (l) => {
  let sum = 0,
    end = -Infinity;
  for (const [f, t] of [...l].sort((a, b) => a[0] - b[0])) {
    if (t > end) sum += t - Math.max(f, end);
    end = Math.max(end, t);
  }
  return sum;
};

export class Work {
  constructor({ file = null, rules = {} } = {}) {
    this.file = file;
    this.r = { ...RULES, ...rules };
    this.spans = []; // { p: project, s: session, a: agent, k: 'work' or 'wait', f: from, t: to }
    this.asks = new Map(); // `session time` -> { p, s, q: time }
    this.ends = new Map(); // `session time` -> { p, s, e: time, x: 'done' or 'failed' }
    this.at = new Map(); // what each agent was doing at its last event
    this.open = new Map(); // spans that may still grow
    this.done = new Map(); // what is saved already, so that reading the activity log again after a restart adds nothing twice
    if (file && fs.existsSync(file)) this.load();
  }
  load() {
    const old = Date.now() - KEEP;
    for (const l of fs.readFileSync(this.file, 'utf8').split('\n')) {
      try {
        const j = JSON.parse(l);
        if (typeof j.p !== 'string' || typeof j.s !== 'string') continue;
        if (Number.isFinite(j.q) && j.q > old) this.asks.set(`${j.s} ${j.q}`, j);
        else if (Number.isFinite(j.e) && j.e > old) this.ends.set(`${j.s} ${j.e}`, j);
        else if (KIND[j.k === 'wait' ? 'need' : j.k] && j.t > j.f && j.t > old) {
          this.spans.push(j);
          this.done.set(j.a, Math.max(this.done.get(j.a) || 0, j.t));
        }
      } catch {
        /* a cut-off or unknown line */
      }
    }
    const t = `${this.file}.tmp`;
    fs.writeFileSync(t, [...this.asks.values(), ...this.ends.values(), ...this.spans].map((x) => JSON.stringify(x) + '\n').join(''), { mode: 0o600 });
    fs.renameSync(t, this.file);
  }
  write(x) {
    if (this.file) fs.appendFileSync(this.file, JSON.stringify(x) + '\n', { mode: 0o600 });
  }
  /** Call after state.feed(e), so that the state is the one this event led to. */
  feed(e, state) {
    if (e.type === 'tokens.used') return;
    for (const id of [e.agent, e.parent]) {
      if (!id) continue;
      const was = this.at.get(id),
        a = state.agents.get(id);
      if (was && e.ts < was.ts) continue; // arrived late
      if (was?.k && e.ts - was.ts <= was.max) this.add(was, e.ts);
      if (!a) {
        this.close(id);
        this.at.delete(id);
        continue;
      }
      const boss = state.agents.get(a.parent) || a,
        k = KIND[a.state] || null;
      if (!k) this.close(id);
      this.at.set(id, {
        id,
        ts: e.ts,
        k,
        p: boss.project || boss.name,
        s: boss.id,
        max: k === 'wait' ? this.r.forgetIdle * 8 : a.run.size ? this.r.quietTool : this.r.quiet,
      });
    }
    const a = state.agents.get(e.agent);
    if (e.type === 'turn.start' && e.role !== 'auto' && a && !a.parent && !this.asks.has(`${a.id} ${e.ts}`)) {
      const q = { p: a.project || a.name, s: a.id, q: e.ts };
      this.asks.set(`${q.s} ${q.q}`, q);
      this.write(q);
    }
    const x = { 'turn.end': 'done', 'turn.failed': 'failed' }[e.type];
    if (x && a && !a.parent && !this.ends.has(`${a.id} ${e.ts}`)) {
      const n = { p: a.project || a.name, s: a.id, e: e.ts, x };
      this.ends.set(`${n.s} ${n.e}`, n);
      this.write(n);
    }
  }
  /** The longest time one agent waited for you on a day, from when it asked. */
  longestWait(day) {
    const last = new Map();
    let most = 0;
    for (const x of [...this.spans].filter((x) => x.k === 'wait').sort((a, b) => a.f - b.f)) {
      const o = last.get(x.a),
        f = o && x.f - o.t < 1000 ? o.f : x.f; // long waits are saved in pieces
      last.set(x.a, { f, t: x.t });
      if (dayOf(x.f) === day || dayOf(x.t) === day) most = Math.max(most, x.t - f);
    }
    return most;
  }
  add(was, to) {
    const from = Math.max(was.ts, this.done.get(was.id) || 0);
    if (to <= from) return;
    const o = this.open.get(was.id);
    if (o && o.k === was.k && o.p === was.p && o.t === from && o.t - o.f < 10 * 60e3) o.t = to;
    else {
      this.close(was.id);
      const n = { p: was.p, s: was.s, a: was.id, k: was.k, f: from, t: to };
      this.open.set(was.id, n);
      this.spans.push(n);
    }
  }
  close(id) {
    const o = this.open.get(id);
    if (!o) return;
    this.open.delete(id);
    this.done.set(id, o.t);
    this.write(o);
  }
  end() {
    for (const id of [...this.open.keys()]) this.close(id);
  }
  /** Per day and project. Missing times are null: tokens can be known for a day from before times were kept. */
  report(tokens = [], now = Date.now()) {
    const old = now - KEEP,
      days = new Map();
    this.spans = this.spans.filter((x) => x.t > old);
    for (const [k, x] of this.ends) if (x.e <= old) this.ends.delete(k);
    const day = (k) => days.get(k) || days.set(k, { work: [], wait: [], asks: 0, projects: new Map() }).get(k),
      project = (d, p) =>
        d.projects.get(p) || d.projects.set(p, { work: [], wait: [], asks: 0, sessions: new Set(), tokens: null }).get(p);
    // what is going on right now counts already. If it turns out that nobody was there, it's never saved
    const live = [...this.at.values()]
      .filter((x) => x.k && now > x.ts && now - x.ts <= x.max)
      .map((x) => ({ p: x.p, s: x.s, k: x.k, f: Math.max(x.ts, this.done.get(x.id) || 0), t: now }));
    for (const x of [...this.spans, ...live])
      for (let f = x.f; f < x.t; ) {
        const t = Math.min(x.t, midnight(f)),
          d = day(dayOf(f)),
          p = project(d, x.p);
        d[x.k].push([f, t]);
        p[x.k].push([f, t]);
        p.sessions.add(x.s);
        f = t;
      }
    for (const [k, x] of this.asks) {
      if (x.q <= old) {
        this.asks.delete(k);
        continue;
      }
      const d = day(dayOf(x.q)),
        p = project(d, x.p);
      d.asks++;
      p.asks++;
      p.sessions.add(x.s);
    }
    for (const x of tokens) project(day(dayOf(x.ts)), x.project).tokens = x.groups;
    const known = (x, n) => (x.sessions?.size === 0 ? null : n);
    return {
      now,
      since: [...this.spans.map((x) => x.f), ...[...this.asks.values()].map((x) => x.q)].reduce((a, b) => Math.min(a ?? b, b), null),
      days: [...days]
        .sort((a, b) => (a[0] < b[0] ? 1 : -1))
        .map(([k, d]) => ({
          day: k,
          work: together(d.work),
          wait: together(d.wait),
          asks: d.asks,
          projects: [...d.projects].map(([name, p]) => ({
            name,
            work: known(p, together(p.work)),
            wait: known(p, together(p.wait)),
            asks: known(p, p.asks),
            sessions: known(p, p.sessions.size),
            tokens: p.tokens,
          })),
        })),
    };
  }
}
