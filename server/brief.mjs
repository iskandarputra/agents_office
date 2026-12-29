// What happened since you last looked, from the same counts as the Work view. Numbers only; the page finds the words.
import { dayOf } from './work.mjs';
const DAY = 24 * 3600e3;
const MARKS = [100, 250, 500, 1000, 2500, 5000];
const day = (now, ago) => {
  const d = new Date(now);
  return dayOf(+new Date(d.getFullYear(), d.getMonth(), d.getDate() - ago, 12));
};
/** The last end of each request since then: a helper's result can end the same request more than once. */
export function results(asks, ends, since) {
  const by = new Map();
  for (const a of asks) (by.get(a.s) || by.set(a.s, []).get(a.s)).push({ t: a.q, p: a.p });
  for (const e of ends) (by.get(e.s) || by.set(e.s, []).get(e.s)).push({ t: e.e, p: e.p, x: e.x });
  let finished = 0,
    failed = 0;
  for (const l of by.values()) {
    let last = null;
    const count = () => {
      if (last && last.t > since) last.x === 'done' ? finished++ : failed++;
      last = null;
    };
    for (const x of l.sort((a, b) => a.t - b.t)) {
      if (!x.x) count();
      else last = x;
    }
    count();
  }
  return { finished, failed };
}
export function brief({ work, agents, costs, github, tasks, since, now = Date.now() }) {
  const r = work.report([], now),
    days = (from, to) => r.days.filter((d) => d.day >= day(now, from) && d.day <= day(now, to)),
    total = (l, k) => l.reduce((n, d) => n + d[k], 0),
    week = days(6, 0),
    waits = {},
    asks = [...work.asks.values()].sort((a, b) => a.q - b.q),
    marks = [],
    nth = {};
  for (const d of week) for (const p of d.projects) waits[p.name] = (waits[p.name] || 0) + (p.wait || 0);
  const most = Object.entries(waits).sort((a, b) => b[1] - a[1])[0];
  for (const a of asks) {
    const n = (nth[a.p] = (nth[a.p] || 0) + 1);
    if (MARKS.includes(n) && a.q > now - DAY) marks.push({ id: `asks-${n}-${a.p}`, kind: 'asks', n, project: a.p });
  }
  const y = day(now, 1),
    worked = r.days.find((d) => d.day === y);
  if (worked && worked.work > 3600e3 && worked.asks >= 5 && work.longestWait(y) < 10 * 60e3) marks.push({ id: `calm-${y}`, kind: 'calm' });
  return {
    now,
    since,
    ...results(asks, [...work.ends.values()], since),
    waiting: agents.filter((a) => a.state === 'need').map((a) => a.name),
    tasks: tasks?.since(since) || null,
    stuck: agents.filter((a) => a.stuck).map((a) => a.name),
    working: agents.filter((a) => !a.parent && ['work', 'think'].includes(a.state)).length,
    spent: costs.read && costs.at !== null ? { yesterday: costs.cost(y, now), today: costs.cost(day(now, 0), now) } : null,
    week: {
      work: total(week, 'work'),
      // only when the week before was counted from its first day
      before: r.since !== null && dayOf(r.since) <= day(now, 13) ? total(days(13, 7), 'work') : null,
      waited: most && most[1] >= 15 * 60e3 ? { project: most[0], ms: most[1] } : null,
    },
    marks: [...marks, ...(github?.marks(now) || [])],
  };
}
