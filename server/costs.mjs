// Remembers what LiteLLM says work has cost, also while no page is open. LiteLLM only knows totals per day, so what a few hours
// cost is the difference between two checks. A check that didn't happen makes one longer block, never a guess at how to split it.
import fs from 'node:fs';
import { dayOf } from './work.mjs';
import { hostOf } from './usage.mjs';
const MIN = 60e3,
  HOUR = 60 * MIN,
  DAY = 24 * HOUR,
  KEEP = 100 * DAY,
  RETRY = 10 * MIN;
export const LEVELS = [100, 80, 50];
export const EVERY = [1, 2, 4, 6, 12, 24];
const sum = (l, k = 'cost') => l.reduce((n, x) => n + (x[k] || 0), 0),
  round = (n) => Math.round(n * 1e6) / 1e6,
  median = (l) => {
    const s = [...l].sort((a, b) => a - b),
      m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
const readJSON = (f) => {
    try {
      return JSON.parse(fs.readFileSync(f, 'utf8')) || {};
    } catch {
      return {};
    }
  },
  writeJSON = (f, x) => {
    const t = `${f}.tmp`;
    fs.writeFileSync(t, JSON.stringify(x, null, 1) + '\n', { mode: 0o600 });
    fs.renameSync(t, f);
  };
/** Budgets, how often to look, and which project a LiteLLM key belongs to. Anything else is dropped. */
export function cleanSettings(x, old = {}) {
  const o = { every: 4, day: null, month: null, projects: {}, ...old };
  if (!x || typeof x !== 'object') return o;
  if (EVERY.includes(+x.every)) o.every = +x.every;
  for (const k of ['day', 'month'])
    if (x[k] === null || x[k] === '') o[k] = null;
    else if (Number.isFinite(+x[k]) && +x[k] > 0 && +x[k] < 1e7) o[k] = +x[k];
  if (x.projects && typeof x.projects === 'object' && !Array.isArray(x.projects))
    // only the ones that are named change; an empty name takes one away
    o.projects = Object.fromEntries(
      Object.entries({ ...o.projects, ...x.projects })
        .filter(([k, v]) => k !== '__proto__' && k.length <= 200 && typeof v === 'string' && v.trim())
        .slice(0, 200)
        .map(([k, v]) => [k, v.trim().slice(0, 80)]),
    );
  return o;
}

export class Costs {
  /** read() asks LiteLLM for the last 31 days, see readLiteLLM(). Without it there is nothing to collect. */
  constructor({ file = null, settingsFile = null, url = '', read = null } = {}) {
    Object.assign(this, { file, settingsFile, read, host: hostOf(url) });
    this.days = {}; // date: { cost, n, tokens, models: { name: cost }, keys: { id: { name, cost } } }
    this.blocks = []; // { f: from, t: to, cost, n, tokens }
    this.at = null; // the last check that worked
    this.error = null;
    this.tried = 0;
    this.set = cleanSettings(settingsFile ? readJSON(settingsFile) : null);
    const j = file ? readJSON(file) : {};
    // another LiteLLM has other totals: comparing the two would invent costs
    if (j.host === this.host && j.days && Array.isArray(j.blocks)) Object.assign(this, { days: j.days, blocks: j.blocks, at: j.at || null });
  }
  settings(x) {
    this.set = cleanSettings(x, this.set);
    if (this.settingsFile) writeJSON(this.settingsFile, this.set);
  }
  /** Where the block that is still growing began. */
  get open() {
    const b = this.blocks.at(-1);
    return b && b.t === this.at && b.t - b.f < this.set.every * HOUR * 0.95 ? b : null;
  }
  get next() {
    return this.at === null ? 0 : (this.open?.f ?? this.at) + this.set.every * HOUR;
  }
  /** Call often. It asks only when it's time, so a computer that slept catches up when it wakes. */
  tick(now = Date.now()) {
    if (this.read && now >= this.next && now - this.tried >= RETRY) return this.check(now);
  }
  async check(now = Date.now()) {
    if (!this.read || this.busy) return;
    this.busy = true;
    this.tried = now;
    try {
      const r = await this.read(now);
      if (r.state !== 'ok') this.error = r.message;
      else {
        this.error = null;
        this.take(r.days, now);
      }
    } catch {
      this.error = 'Something went wrong while reading costs.';
    } finally {
      this.busy = false;
    }
  }
  /** days: the newest totals for each date. */
  take(days, now = Date.now()) {
    if (this.at !== null && now > this.at) {
      const more = (k) => Math.max(0, Object.entries(days).reduce((n, [d, x]) => n + x[k] - (this.days[d]?.[k] || 0), 0)),
        b = { cost: round(more('cost')), n: more('n'), tokens: more('tokens') },
        o = this.open;
      if (o && now - o.f <= this.set.every * HOUR * 1.1) Object.assign(o, { t: now, cost: round(o.cost + b.cost), n: o.n + b.n, tokens: o.tokens + b.tokens });
      else this.blocks.push({ f: this.at, t: now, ...b });
    }
    Object.assign(this.days, days);
    this.at = now;
    const old = dayOf(now - KEEP);
    for (const d of Object.keys(this.days)) if (d < old) delete this.days[d];
    this.blocks = this.blocks.filter((b) => b.t > now - KEEP);
    if (this.file) writeJSON(this.file, { host: this.host, at: this.at, days: this.days, blocks: this.blocks });
  }
  /** What a day has cost. null: not known. LiteLLM may already be in tomorrow, because it can count in another time zone. */
  cost(day, now = Date.now()) {
    if (this.at === null) return null;
    const checked = dayOf(this.at);
    if (day > checked) return null;
    if (day === dayOf(now)) return round(sum(Object.entries(this.days).flatMap(([d, x]) => (d >= day ? [x] : []))));
    // the last check came before that day was over, or the day is older than what was ever asked for
    if (day === checked || (!this.days[day] && day < dayOf(this.at - 29 * DAY))) return null;
    return this.days[day]?.cost ?? 0; // LiteLLM leaves out days on which nothing was used
  }
  report(now = Date.now()) {
    if (!this.read) return { state: 'none' };
    const today = dayOf(now),
      month = today.slice(0, 7),
      dates = Object.keys(this.days).sort(),
      inMonth = dates.filter((d) => d.slice(0, 7) >= month).map((d) => [d, this.days[d]]),
      before = dates.filter((d) => d < today && d >= dayOf(now - 14 * DAY) && this.days[d].n).map((d) => this.days[d].cost),
      fresh = this.at !== null && dayOf(this.at).slice(0, 7) === month,
      spent = fresh ? round(sum(inMonth.map((x) => x[1]))) : null;
    // at the pace since the first day with work this month, once there are three days to go by
    let guess = null;
    const first = inMonth.find((x) => x[1].n)?.[0];
    if (first && fresh) {
      const [y, m, d] = first.split('-').map(Number),
        run = (now - new Date(y, m - 1, d)) / DAY,
        left = (new Date(new Date(now).getFullYear(), new Date(now).getMonth() + 1, 1) - now) / DAY;
      if (run >= 3) guess = spent + (spent / run) * left;
    }
    const models = {},
      keys = {};
    for (const [, x] of inMonth) {
      for (const [k, c] of Object.entries(x.models || {})) {
        const o = (models[k] ??= { name: k, cost: 0, n: 0 });
        o.cost += c.cost;
        o.n += c.n;
      }
      for (const [k, c] of Object.entries(x.keys || {})) {
        const o = (keys[k] ??= { id: k, name: c.name, project: this.set.projects[k] || '', cost: 0 });
        o.name = c.name;
        o.cost += c.cost;
      }
    }
    const top = (o) => Object.values(o).sort((a, b) => b.cost - a.cost);
    return {
      state: this.at === null ? (this.error ? 'error' : 'wait') : 'ok',
      message: this.error,
      now,
      at: this.at,
      next: this.next,
      today: this.cost(today, now),
      usual: before.length >= 4 ? median(before) : null,
      month: spent,
      guess,
      blocks: this.blocks.filter((b) => b.t > now - 7 * DAY),
      days: dates.slice(-31).map((d) => ({ day: d, cost: this.days[d].cost })),
      models: top(models).slice(0, 12),
      keys: top(keys).slice(0, 50),
      settings: { every: this.set.every, day: this.set.day, month: this.set.month },
    };
  }
  /** Per day, for the projects you gave a key to. */
  projects() {
    if (!this.read || this.at === null) return null;
    return Object.entries(this.days).flatMap(([day, x]) => {
      const by = {};
      for (const [k, c] of Object.entries(x.keys || {})) if (this.set.projects[k]) by[this.set.projects[k]] = (by[this.set.projects[k]] || 0) + c.cost;
      return Object.entries(by).map(([project, cost]) => ({ day, project, cost: round(cost) }));
    });
  }
  /** What is worth telling about, each with an id so that it is told once. */
  notices(now = Date.now()) {
    if (!this.read || this.at === null) return [];
    const r = this.report(now),
      out = [];
    for (const [period, used, max, key] of [
      ['day', r.today, this.set.day, dayOf(now)],
      ['month', r.month, this.set.month, dayOf(now).slice(0, 7)],
    ]) {
      const level = max && used !== null && LEVELS.find((l) => used >= (max * l) / 100);
      if (level) out.push({ id: `budget-${period}-${key}-${max}-${level}`, kind: 'budget', period, level });
    }
    if (this.set.month && r.guess > this.set.month && r.month < this.set.month)
      out.push({ id: `forecast-${dayOf(now).slice(0, 7)}-${this.set.month}`, kind: 'forecast' });
    const b = this.blocks.at(-1),
      usual = this.blocks.slice(-43, -1).filter((x) => x.cost > 0 && x.t - x.f >= this.set.every * HOUR * 0.5);
    if (b && b.t > now - this.set.every * HOUR && usual.length >= 6) {
      const long = Math.max(1, (b.t - b.f) / (this.set.every * HOUR)); // hours that were slept through may hold more
      if (b.cost >= 1 && b.cost > 3 * long * median(usual.map((x) => x.cost))) out.push({ id: `spike-${b.f}`, kind: 'spike', from: b.f });
    }
    return out;
  }
}
