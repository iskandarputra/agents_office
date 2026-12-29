// The last hours again, in about a minute. The saved events go through the same State as when they happened, so a replay can't show
// anything that wasn't there. Long quiet stretches are shortened, and the clock shows that.
import fs from 'node:fs';
import { clean } from './events.mjs';
import { State } from './state.mjs';
const MIN = 60e3;
export function readEvents(log, from, to = Infinity) {
  const out = [];
  for (const f of [`${log}.1`, log]) {
    let t;
    try {
      t = fs.readFileSync(f, 'utf8');
    } catch {
      continue; // no older file yet
    }
    for (const l of t.split('\n')) {
      if (!l) continue;
      try {
        const e = clean(JSON.parse(l));
        if (e && e.ts > from && e.ts <= to) out.push(e);
      } catch {
        /* a cut-off line */
      }
    }
  }
  return out;
}
/** events in the order they arrived, to at most `most` pictures of the office. */
export function frames(events, { rules, most = 120, gap = 3 * MIN } = {}) {
  if (!events.length) return [];
  const s = new State(rules),
    at = []; // shortened time of each event
  let x = 0,
    clock = events[0].ts;
  for (const e of events) {
    x += Math.min(gap, Math.max(0, e.ts - clock));
    clock = Math.max(clock, e.ts);
    at.push(x);
  }
  const step = Math.max(x / most, 1),
    out = [];
  let was = '',
    end = events[0].ts;
  const shot = () => {
    s.tick(end);
    const agents = s.snapshot().map(({ log, ask, ended, ...a }) => ({ ...a, ask: '', log: log.slice(0, 1) })),
      now = JSON.stringify(agents.map((a) => [a.id, a.state, a.text]));
    if (now !== was) out.push({ ts: end, agents });
    was = now;
  };
  let next = step;
  events.forEach((e, i) => {
    if (at[i] > next) {
      shot();
      next = (Math.floor(at[i] / step) + 1) * step;
    }
    s.feed(e);
    end = Math.max(end, e.ts);
  });
  shot();
  return out;
}
