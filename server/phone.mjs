// A message to your phone when a session has waited for a minute, through ntfy or anything that takes the same kind of message.
// Off unless you set it up with "phone". It leaves this computer, so it says that a session needs you and nothing else: no name,
// project, question or number of tokens. It never answers anything.
import crypto from 'node:crypto';
const MIN = 60e3,
  WAIT = MIN,
  RETRY = 5 * MIN;
/** An address that may be used, or null: https, or http on this computer. */
export function phoneUrl(x) {
  try {
    const u = new URL(x);
    if (u.username || u.password || u.pathname.length < 2) return null;
    return u.protocol === 'https:' || (u.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(u.hostname)) ? u.href : null;
  } catch {
    return null;
  }
}
/** Whoever knows an ntfy address can read along, so it has to be one that nobody guesses. */
export const newTopic = () => {
  const L = 'abcdefghjkmnpqrstuvwxyz23456789', // without letters that look alike: you type this on a phone
    s = Array.from({ length: 15 }, () => L[crypto.randomInt(L.length)]).join('');
  return `https://ntfy.sh/office-${s.slice(0, 5)}-${s.slice(5, 10)}-${s.slice(10)}`;
};
/** "22-7" to hours, or null. */
export function hours(x) {
  const m = /^(\d{1,2})-(\d{1,2})$/.exec(x || ''),
    [f, t] = m ? [+m[1], +m[2]] : [];
  return m && f < 24 && t < 24 && f !== t ? { from: f, to: t } : null;
}
const quiet = (q, now) => {
  const h = new Date(now).getHours();
  return !!q && (q.from < q.to ? h >= q.from && h < q.to : h >= q.from || h < q.to);
};
export async function post(url, text, get = fetch) {
  const r = await get(url, {
    method: 'POST',
    headers: { 'content-type': 'text/plain; charset=utf-8', title: 'Agent office' },
    body: text,
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  await r.body?.cancel?.();
  if (!r.ok) throw new Error(`It answered with an error (${r.status}).`);
}
export class Phone {
  /** set() gives { url, quiet } or nothing. It is asked each time, so a change counts at once. */
  constructor({ set = () => null, get } = {}) {
    Object.assign(this, { set, get });
    this.told = null;
    this.tried = 0;
  }
  /** Call often with the agents of now. */
  async look(agents, now = Date.now()) {
    const s = this.set(),
      url = phoneUrl(s?.url),
      need = agents.filter((a) => a.state === 'need').map((a) => `need ${a.id} ${a.since}`),
      stuck = agents.filter((a) => a.stuck).map((a) => `stuck ${a.id} ${a.stuck}`);
    // whatever was already going on when this began isn't news
    if (!url || !this.told) return void (this.told = new Set([...need, ...stuck]));
    for (const k of this.told) if (!need.includes(k) && !stuck.includes(k)) this.told.delete(k);
    if (this.busy || now - this.tried < RETRY || quiet(s.quiet, now)) return;
    const long = agents.filter((a) => a.state === 'need' && now - a.since >= WAIT).map((a) => `need ${a.id} ${a.since}`),
      n = long.filter((k) => !this.told.has(k)),
      m = stuck.filter((k) => !this.told.has(k));
    if (!n.length && !m.length) return;
    this.busy = true;
    try {
      await post(url, n.length ? (n.length > 1 ? `${n.length} sessions need you.` : 'A session needs you.') : 'A session may be stuck.', this.get);
      for (const k of [...n, ...m]) this.told.add(k);
    } catch {
      this.tried = now; // no connection: again in a few minutes
    } finally {
      this.busy = false;
    }
  }
}
