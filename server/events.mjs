// The one event format the office understands. Any agent tool can feed the office by sending these. See docs/EVENTS.md.
export const TYPES = new Set([
  'agent.arrive',
  'agent.leave',
  'turn.start',
  'turn.end',
  'turn.failed',
  'turn.stopped',
  'tool.start',
  'tool.end',
  'tool.error',
  'input.needed',
  'input.cleared',
  'notes.tidy',
  'notes.done',
  'task.add',
  'task.done',
  'tokens.used',
]);
export const KINDS = new Set(['edit', 'read', 'run', 'web', 'plan', 'delegate', 'other']);
const str = (v, n) =>
  typeof v === 'string' && v.trim()
    ? v
        .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ')
        .trim()
        .slice(0, n)
    : undefined;

/** Returns a clean event, or null when the input isn't one. Unknown fields are dropped. */
export function clean(e, now = Date.now()) {
  if (!e || typeof e !== 'object' || !TYPES.has(e.type)) return null;
  const agent = str(e.agent, 200);
  if (!agent) return null;
  const ts = Number.isFinite(e.ts) ? Math.min(e.ts, now + 5000) : now;
  const o = { v: 1, type: e.type, agent, ts, source: str(e.source, 40) || 'other' };
  for (const [k, n] of [
    ['parent', 200],
    ['account', 40],
    ['project', 80],
    ['name', 60],
    ['role', 60],
    ['job', 40],
    ['text', 200],
    ['tool', 60],
    ['call', 100],
    ['model', 60],
    ['provider', 60],
    ['billing', 10],
    ['via', 120],
    ['term', 12], // the office's own terminal it runs in
    ['computer', 24], // only the server sets this, see take() in server.mjs
  ]) {
    const v = str(e[k], n);
    if (v) o[k] = v;
  }
  if (KINDS.has(e.kind)) o.kind = e.kind;
  if (o.billing && !['plan', 'api'].includes(o.billing)) delete o.billing;
  if (e.type === 'tokens.used') for (const k of ['in', 'out', 'read', 'write', 'cost']) if (e[k] > 0 && e[k] < 1e12) o[k] = +e[k];
  if (o.parent === o.agent) delete o.parent;
  return o;
}
