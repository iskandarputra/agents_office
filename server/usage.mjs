// Counts tokens and remembers plan limits. Subscription, API and LiteLLM figures are kept apart and never added together.
import fs from 'node:fs';
const SLOT = 10 * 60e3,
  HOUR = 3600e3,
  DAY = 24 * HOUR,
  KEEP = 8 * DAY,
  PACE = 90 * 60e3,
  LONG = 100 * DAY; // for the Work view, as long as work.mjs keeps times
const COUNTS = ['in', 'out', 'read', 'write', 'n', 'cost'];
const num = (v, max = 1e15) => (Number.isFinite(+v) && +v > 0 ? Math.min(+v, max) : 0);
const zero = () => ({ in: 0, out: 0, read: 0, write: 0, n: 0, cost: 0, guess: false });
const add = (a, b) => {
  for (const k of COUNTS) a[k] += b[k] || 0;
  a.guess ||= !!b.guess;
  return a;
};
/** The windows Claude Code and Codex report, in the order they are shown. */
export const WINDOWS = { five_hour: '5 hours', seven_day: 'Week', spend_limit: 'Spend limit' };
export const hostOf = (u) => {
  try {
    const x = new URL(u);
    return `${x.hostname.replace(/^(localhost|\[::1\])$/, '127.0.0.1')}:${x.port || (x.protocol === 'https:' ? 443 : 80)}`;
  } catch {
    return '';
  }
};

export class Usage {
  constructor({ file = null, litellm = '' } = {}) {
    this.file = file;
    this.gate = hostOf(litellm);
    this.buckets = new Map();
    this.sessions = new Map();
    this.limitsBy = new Map();
    this.past = new Map(); // how each limit filled up since its last reset, to see how fast
    this.seen = new Set();
    this.since = null;
    this.extra = {};
    if (file && fs.existsSync(file)) this.load();
  }
  load() {
    for (const l of fs.readFileSync(this.file, 'utf8').split('\n')) {
      try {
        const j = JSON.parse(l);
        if (j.r) this.request(j.r, true);
        else if (j.s) this.session(j.s[0], j.s[1], true);
        else if (j.l) this.limits(j.l, true);
      } catch {
        /* a cut-off or unknown line */
      }
    }
    this.trim();
    this.save();
  }
  save() {
    if (!this.file) return;
    const used = new Set([...this.buckets.values()].map((b) => b.session)),
      l = [
        ...[...this.sessions].filter(([k]) => used.has(k)).map((s) => ({ s })),
        ...[...this.limitsBy.values()].map((x) => ({ l: x })),
        ...[...this.buckets.values()].map((r) => ({ r })),
      ];
    const t = `${this.file}.tmp`;
    fs.writeFileSync(t, l.map((x) => JSON.stringify(x) + '\n').join(''), { mode: 0o600 });
    fs.renameSync(t, this.file);
    this.lines = 0;
  }
  write(x) {
    if (!this.file) return;
    fs.appendFileSync(this.file, JSON.stringify(x) + '\n', { mode: 0o600 });
    if (++this.lines > 20000) {
      this.trim();
      this.save();
    }
  }
  trim(now = Date.now()) {
    for (const [k, b] of this.buckets) if (b.ts < now - LONG) this.buckets.delete(k);
  }
  /** One answer from a model. The same request id is counted once. */
  request(r, loading) {
    if (!r?.session || !Number.isFinite(r.ts) || r.ts < Date.now() - LONG || r.ts > Date.now() + HOUR) return false;
    if (r.id) {
      const id = `${r.session} ${r.id}`;
      if (this.seen.has(id)) return false;
      this.seen.add(id);
      if (this.seen.size > 20000) this.seen.delete(this.seen.values().next().value);
    }
    const b = {
      ts: Math.floor(r.ts / SLOT) * SLOT,
      session: String(r.session).slice(0, 200),
      agent: String(r.agent || r.session).slice(0, 300),
      model: String(r.model || '').slice(0, 80),
      provider: String(r.provider || '').slice(0, 60),
      n: num(r.n) || 1,
    };
    for (const k of ['in', 'out', 'read', 'write', 'cost']) b[k] = num(r[k]);
    if (r.guess) b.guess = true;
    const k = [b.ts, b.agent, b.model].join('|'),
      old = this.buckets.get(k);
    if (old) add(old, b);
    else this.buckets.set(k, b);
    this.since = Math.min(this.since ?? Infinity, b.ts);
    if (!loading) this.write({ r: { ...b, ts: r.ts } });
    return true;
  }
  /** What is known about a session: how it is paid for, where it sends requests, its folder. */
  session(id, x, loading) {
    const o = this.sessions.get(id) || {},
      n = { ...o };
    for (const k of ['billing', 'via', 'provider', 'project', 'name', 'account', 'source'])
      if (x[k]) n[k] = String(x[k]).slice(0, 80);
    if (o.billing === 'plan' && !x.via) n.billing = 'plan'; // seen limits are proof; a key in the environment is only a hint
    if (JSON.stringify(n) === JSON.stringify(o)) return;
    this.sessions.set(id, n);
    if (!loading) this.write({ s: [id, n] });
  }
  limits(x, loading) {
    const w = {};
    for (const k of Object.keys(WINDOWS)) {
      const v = x.windows?.[k];
      if (v && Number.isFinite(v.used))
        w[k] = { used: Math.max(0, Math.min(100, +v.used)), resets: num(v.resets) || null, minutes: num(v.minutes) || undefined };
    }
    if (!Object.keys(w).length) return false;
    const o = {
      source: String(x.source || 'claude-code').slice(0, 40),
      account: String(x.account || 'default').slice(0, 40),
      at: num(x.at) || Date.now(),
      windows: w,
    };
    this.limitsBy.set(`${o.source}/${o.account}`, o);
    for (const [k, v] of Object.entries(w)) {
      const id = `${o.source}/${o.account}/${k}`,
        l = this.past.get(id) || [],
        p = l.at(-1);
      if (p && o.at < p.at) continue;
      if (p && (v.used < p.used - 0.5 || Math.abs((v.resets || 0) - (p.resets || 0)) > 300)) l.length = 0; // it has started again
      l.push({ at: o.at, used: v.used, resets: v.resets });
      this.past.set(id, l.filter((x) => x.at > o.at - PACE));
    }
    if (x.session && (w.five_hour || w.seven_day))
      this.session(x.session, { billing: 'plan', account: o.account, source: o.source }, loading);
    if (!loading) this.write({ l: o });
    return true;
  }
  /** When a limit is used up at the pace of the last hour and a half. null: not before it resets, or too little to go by. */
  full(l, k, now = Date.now()) {
    const p = this.past.get(`${l.source}/${l.account}/${k}`) || [],
      a = p[0],
      b = p.at(-1);
    if (!a || b.used >= 100 || b.at < now - 20 * 60e3 || b.at - a.at < 10 * 60e3 || b.used - a.used < 2) return null;
    const t = b.at + ((100 - b.used) * (b.at - a.at)) / (b.used - a.used);
    return b.resets && t < b.resets * 1000 ? Math.max(t, now) : null;
  }
  /** Limits that could run out within the hour. */
  notices(now = Date.now()) {
    return [...this.limitsBy.values()].flatMap((l) =>
      Object.entries(l.windows).flatMap(([k, w]) => {
        const at = this.full(l, k, now);
        return at && at - now < HOUR
          ? [{ id: `limit-${l.source}-${l.account}-${k}-${Math.round(w.resets / 3600)}`, kind: 'limit', source: l.source, window: WINDOWS[k], at }]
          : [];
      }),
    );
  }
  /** plan: paid by a subscription. api: paid per token. litellm: counted by LiteLLM instead. unknown: signed in, but no limits seen yet. */
  group(id) {
    const s = this.sessions.get(id) || {};
    if (this.gate && s.via === this.gate) return 'litellm';
    return s.billing === 'plan' || s.billing === 'api' ? s.billing : 'unknown';
  }
  /** Tokens per day and project, for the Work view. What LiteLLM counts is left out: it doesn't know projects. */
  projects() {
    const o = new Map();
    for (const b of this.buckets.values()) {
      const s = this.sessions.get(b.session) || {},
        g = this.group(b.session),
        d = new Date(b.ts).setHours(0, 0, 0, 0),
        project = s.project || s.name || 'Session',
        k = `${d} ${project}`;
      if (g === 'litellm') continue;
      if (!o.has(k)) o.set(k, { ts: d, project, groups: {} });
      const t = (o.get(k).groups[g] ??= { tokens: 0, cost: 0 });
      t.tokens += b.in + b.write + b.out;
      if (g === 'api' && !s.via) t.cost += b.cost;
    }
    return [...o.values()];
  }
  report(now = Date.now()) {
    const day = new Date(now);
    day.setHours(0, 0, 0, 0);
    const from = { h5: now - 5 * HOUR - SLOT, today: +day, d7: now - 7 * DAY },
      groups = {},
      agents = {},
      span = () => ({ h5: zero(), today: zero(), d7: zero() });
    const put = (o, b) => {
      for (const k in from) if (b.ts >= from[k]) add(o[k], b);
    };
    for (const b of this.buckets.values()) {
      if (b.ts < now - KEEP) continue;
      const s = this.sessions.get(b.session) || {},
        g = (groups[this.group(b.session)] ??= { total: span(), models: {}, sessions: {} });
      if (s.via && b.cost) b.cost = 0; // sent somewhere else, so Claude's list prices say nothing about it
      put(g.total, b);
      put(
        (g.models[b.model || 'Unknown model'] ??= {
          name: b.model || 'Unknown model',
          provider: s.provider || b.provider,
          ...span(),
        }),
        b,
      );
      put(
        (g.sessions[b.session] ??= {
          id: b.session,
          name: s.name || s.project || 'Session',
          account: s.account,
          source: s.source,
          ...span(),
        }),
        b,
      );
      add((agents[b.agent] ??= zero()), b);
    }
    const top = (o) =>
      Object.values(o)
        .filter((x) => x.d7.n)
        .sort((a, b) => b.d7.in + b.d7.out + b.d7.write - a.d7.in - a.d7.out - a.d7.write)
        .slice(0, 12);
    return {
      now,
      since: this.since,
      limits: [...this.limitsBy.values()]
        .filter((l) => l.at > now - KEEP)
        .map((l) => ({
          ...l,
          windows: Object.entries(l.windows).map(([id, w]) => ({
            id,
            name: WINDOWS[id],
            ...w,
            over: !!w.resets && w.resets * 1000 < now,
            full: this.full(l, id, now),
          })),
        })),
      groups: Object.fromEntries(
        Object.entries(groups).map(([k, g]) => [k, { ...g, models: top(g.models), sessions: top(g.sessions) }]),
      ),
      agents,
      ...this.extra,
    };
  }
}
