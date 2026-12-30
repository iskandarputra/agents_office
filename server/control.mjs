// Answers and messages you give on the page, on their way to a session. Only for sessions connected with --control.
// Everything here lives in memory: it is never written to a file, and /api/state and /api/stream never carry it.
// Two keys keep the sides apart. The hook uses the token in config.json. The page needs a key that is made at every start and
// exists only in the running office and in the link it prints, so an agent that can read your files still can't answer for you.
import crypto from 'node:crypto';
const same = (a, b) => {
  const x = crypto.createHash('sha256').update(String(a || '')).digest(),
    y = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(x, y);
};
export const LIMIT = { ask: 1e6, say: 20000, asks: 200, waits: 200 };
export const NOT_NOW = 'This session can’t take a message right now. Try again when it has finished its turn.';
/** A key that is only in memory, and how one window gets it. */
export class Key {
  constructor() {
    this.renew();
  }
  /** From now on nobody has it. */
  renew() {
    this.key = crypto.randomBytes(24).toString('hex');
    this.code = null;
  }
  ok(k) {
    return !!k && same(k, this.key);
  }
  /** For opening a window: a command line can be seen by other programs, so it carries a code that works once and not for long. */
  once(now = Date.now(), ms = 60e3) {
    this.code = { c: crypto.randomBytes(24).toString('hex'), until: now + ms, used: false };
    return this.code.c;
  }
  /** The key for the first who brings the code. If somebody brings it again, one of the two wasn't your window: nobody keeps the key. */
  trade(c, now = Date.now()) {
    const o = this.code;
    if (!o || !same(c, o.c)) return null;
    if (o.used) {
      this.renew();
      return null;
    }
    o.used = true;
    return now < o.until ? this.key : null;
  }
}
export class Control extends Key {
  /** cleared(agent): a question is gone. told(session): a message was handed to it. changed(): what the page shows is different. */
  constructor({ cleared = () => {}, told = () => {}, changed = () => {} } = {}) {
    super();
    this.asks = new Map();
    this.waits = new Map();
    Object.assign(this, { cleared, told, changed });
  }
  /** A session's hook asks. reply(decision) answers it. Returns what to call when the hook goes away, or null. */
  ask(x, reply) {
    if (!x || typeof x.session !== 'string' || !x.session || typeof x.tool !== 'string' || this.asks.size >= LIMIT.asks) return null;
    const id = crypto.randomUUID(),
      input = x.input && typeof x.input === 'object' ? x.input : {},
      agent = typeof x.agent === 'string' && x.agent ? x.agent : x.session;
    this.asks.set(id, { id, session: x.session, agent, tool: x.tool, input, at: Date.now(), reply });
    this.changed();
    return (expired) => {
      if (!this.asks.delete(id)) return;
      if (!expired) this.gone(agent); // answered where the session runs
      this.changed();
    };
  }
  gone(agent) {
    if (![...this.asks.values()].some((a) => a.agent === agent)) this.cleared(agent);
  }
  /** The feed says that this one goes on, so it was answered in the terminal. A question of the last moment may be ahead of the feed. */
  over(agent, now = Date.now()) {
    const l = [...this.asks.values()].filter((a) => a.agent === agent && now - a.at > 3000);
    for (const a of l) {
      this.asks.delete(a.id);
      a.reply(null);
    }
    if (l.length) this.changed();
  }
  /** Your answer. Returns an error in plain words, or null. */
  answer({ id, allow, note, answers } = {}) {
    const a = this.asks.get(id);
    if (!a) return 'This was already answered.';
    if (typeof allow !== 'boolean') return 'Say yes or no.';
    const d = { behavior: allow ? 'allow' : 'deny' };
    if (!allow) d.message = (typeof note === 'string' && note.trim().slice(0, LIMIT.say)) || 'The user said no.';
    else if (a.tool === 'AskUserQuestion') {
      const list = Array.isArray(a.input.questions) ? a.input.questions : [],
        out = {};
      for (const q of list) {
        const v = answers && Object.hasOwn(answers, q.question) ? answers[q.question] : '';
        if (typeof v !== 'string' || !v.trim()) return 'Answer every question first.';
        out[q.question] = v.slice(0, 4000);
      }
      if (!list.length) return 'I can’t read this question. Answer it in the session.';
      d.updatedInput = { ...a.input, answers: out };
    }
    this.asks.delete(id);
    a.reply(d);
    this.gone(a.agent);
    this.changed();
    return null;
  }
  /** A session's hook waits for a message. Only the newest one per session stays. */
  wait(session, reply) {
    if (typeof session !== 'string' || !session || (!this.waits.has(session) && this.waits.size >= LIMIT.waits)) return null;
    const old = this.waits.get(session);
    this.waits.set(session, reply);
    old?.(null);
    this.changed();
    return () => {
      if (this.waits.get(session) !== reply) return;
      this.waits.delete(session);
      this.changed();
    };
  }
  say({ session, text } = {}) {
    const w = this.waits.get(session);
    if (typeof text !== 'string' || !text.trim()) return 'Write something first.';
    if (text.length > LIMIT.say) return 'That is too long.';
    if (!w) return NOT_NOW;
    this.waits.delete(session);
    w(text.trim());
    this.told(session);
    this.changed();
    return null;
  }
  /** The session has ended. */
  end(session) {
    const w = this.waits.get(session);
    this.waits.delete(session);
    w?.(null);
  }
  /** For the page with the key: the whole request, so that you can see what you allow. */
  view() {
    return {
      asks: [...this.asks.values()].map(({ reply, ...a }) => a),
      open: [...this.waits.keys()],
    };
  }
  /** For everybody: changes when there's something new. Only random numbers and session ids, never what was asked. */
  get rev() {
    return `${[...this.asks.keys()].join()}|${[...this.waits.keys()].join()}`;
  }
}
