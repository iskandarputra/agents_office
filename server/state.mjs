// Current picture of every agent, built only from events. The 3D scene never decides what an agent is doing: it reads this.
const MIN = 60e3;
export const RULES = {
  quiet: 10 * MIN,
  quietTool: 45 * MIN,
  forgetIdle: 90 * MIN,
  forgetQuiet: 60 * MIN,
  forgetHelper: 20 * MIN,
  log: 24,
  stuck: 4, // the same step failed this often in a row
  max: 200,
};

export class State {
  constructor(rules = {}) {
    this.r = { ...RULES, ...rules };
    this.agents = new Map();
    this.seq = 0;
    this.gone = new Map();
    this.names = new Map();
    this.n = 0;
  }

  name(e) {
    // sessions are named after their folder; a second one in the same folder gets a number
    const base = (e.name || e.project || 'Session').slice(0, 40) + (e.computer && !e.parent ? ` on ${e.computer}` : '');
    if (e.parent) return base;
    const used = new Set([...this.agents.values()].filter((a) => !a.parent).map((a) => a.name));
    let n = base,
      i = 2;
    while (used.has(n)) n = `${base} ${i++}`;
    return n;
  }
  add(e) {
    if (this.agents.size >= this.r.max) return null;
    const a = {
      id: e.agent,
      parent: e.parent || null,
      source: e.source,
      account: e.account || 'default',
      term: '', // the office's own terminal it runs in, see terminal.mjs
      computer: e.computer || '', // another computer of yours, see "computers"
      project: e.project || this.agents.get(e.parent)?.project || '',
      name: this.name(e),
      role: (e.role !== 'auto' && e.role) || (e.parent ? 'Helper' : 'Session'),
      job: '', // the role you chose for its folder, see roles.mjs
      model: e.model || '',
      provider: e.provider || '',
      state: 'idle',
      text: '',
      kind: null,
      need: null,
      turn: false,
      over: 0, // when its last turn ended
      tidy: false,
      run: new Map(),
      first: e.ts,
      ts: e.ts,
      since: e.ts,
      order: this.n++,
      turns: 0,
      tools: 0,
      errors: 0,
      fails: null, // { text, n }: a step that keeps failing
      tasks: 0,
      done: 0,
      helped: 0, // helpers that finished since you last gave it something to do
      log: [],
    };
    if (e.parent) a.turn = true;
    this.agents.set(a.id, a);
    return a;
  }
  /** Applies one clean event. Returns true when something visible changed. */
  apply(e) {
    if (e.type === 'tokens.used') return false; // counted in usage.mjs; it says nothing about what the agent is doing
    const dead = this.gone.get(e.agent);
    if (dead && e.ts <= dead + 1500 && e.type !== 'agent.arrive') return false; // late messages from an agent that left
    if (e.type === 'agent.leave') {
      const a = this.agents.get(e.agent);
      this.gone.set(e.agent, e.ts);
      if (this.gone.size > 500) this.gone.delete(this.gone.keys().next().value);
      if (!a) return false;
      if (e.ts < a.first) return false;
      if (e.term && a.term && e.term !== a.term) return this.gone.delete(e.agent), false; // it goes on in another terminal
      const boss = this.agents.get(a.parent);
      if (boss) boss.helped++;
      this.drop(a);
      return true;
    }
    if (e.parent && !this.agents.has(e.parent)) {
      const boss = this.add({ ...e, agent: e.parent, parent: undefined, name: undefined });
      if (boss) boss.turn = true; // none when the office is full
    }
    let a = this.agents.get(e.agent),
      fresh = false;
    if (!a) {
      a = this.add(e);
      fresh = true;
      if (!a) return false;
    }
    if (e.model) a.model = e.model;
    if (e.provider) a.provider = e.provider;
    const starts = e.type === 'agent.arrive' || e.type === 'turn.start';
    if (e.type === 'agent.arrive' && !(e.ts <= dead)) this.gone.delete(e.agent);
    // one session can be open in two places. It belongs to where it was started last, or a message would be typed into the wrong one
    if (e.type === 'agent.arrive' && !a.parent && e.ts >= a.ts) a.term = e.term || '';
    else if (e.term && (fresh || starts || a.parent)) a.term = e.term;
    if (e.job) a.job = e.job === 'none' ? '' : e.job;
    if (e.project && !a.parent && !a.project) a.project = e.project;
    if (['turn.start', 'turn.end', 'turn.stopped', 'turn.failed'].includes(e.type)) a.fails = null;
    if (e.name && !a.parent && e.type === 'agent.arrive' && !a.name.startsWith(e.name)) a.name = this.name(e);
    const late = e.ts < a.ts - 250,
      before = e.ts < a.ts,
      past = !a.turn && e.ts < a.over; // from a turn that is over: it's written down, but nobody works or waits because of it
    a.ts = Math.max(a.ts, e.ts);
    const clear = () => {
      a.need = null;
    };
    switch (e.type) {
      case 'agent.arrive':
        if (!fresh && !a.parent && !before) {
          a.turn = false;
          a.run.clear();
          a.tidy = false;
          clear();
        }
        this.note(a, e, a.parent ? 'Joined to help' : 'Came in');
        break;
      case 'turn.start':
        a.turn = true;
        a.turns++;
        a.failed = a.stopped = a.tidy = false;
        a.run.clear();
        clear();
        if (e.role !== 'auto') {
          a.ask = e.text || '';
          a.helped = 0;
        }
        this.note(
          a,
          e,
          e.role === 'auto' ? "Picked up a helper's result" : e.text ? `You asked: ${e.text}` : 'You gave it something to do',
        );
        break;
      case 'turn.end':
        if (late) break;
        a.turn = false;
        a.over = e.ts;
        a.run.clear();
        clear();
        a.tidy = false;
        this.note(a, e, 'Finished its turn');
        break;
      case 'turn.stopped':
        if (late) break;
        a.turn = false;
        a.over = e.ts;
        a.stopped = true;
        a.tidy = false;
        a.run.clear();
        clear();
        this.note(a, e, 'You stopped it');
        break;
      case 'turn.failed':
        a.turn = false;
        a.over = e.ts;
        a.failed = true;
        a.tidy = false;
        a.run.clear();
        clear();
        a.errors++;
        this.note(a, e, e.text || 'Stopped by an error');
        break;
      case 'tool.start':
        if (past) {
          a.tools++;
          a.ended?.delete(e.call);
          this.note(a, e, e.text || 'Used a tool');
          break;
        }
        a.turn = true;
        // Qwen Code says nothing when it turns a change down itself. It never changes a file next to another step, so that one is over.
        if (a.source === 'qwen') for (const [k, s] of a.run) if (s.kind === 'edit') a.run.delete(k);
        a.failed = a.stopped = false;
        a.tools++;
        if (a.ended?.has(e.call)) {
          a.ended.delete(e.call);
        } else a.run.set(e.call || e.tool || 'tool', { text: e.text || 'Using a tool', kind: e.kind || 'other', tool: e.tool, ts: e.ts });
        if (a.need && !a.need.tool) clear();
        this.note(a, e, e.text || 'Used a tool');
        break;
      case 'tool.end':
      case 'tool.error': {
        const k = e.call || e.tool || 'tool',
          was = a.run.get(k),
          step = was?.text;
        if (step && e.type === 'tool.error') a.fails = { text: step, n: a.fails?.text === step ? a.fails.n + 1 : 1 };
        else if (step && a.fails?.text === step) a.fails = null;
        if (!a.run.delete(k) && e.call) {
          (a.ended ??= new Set()).add(k);
          if (a.ended.size > 40) a.ended.clear();
        }
        if (a.need && (!a.need.tool || (a.need.tool === e.tool && !this.asks(a, was)))) clear();
        if (e.type === 'tool.error') {
          a.errors++;
          this.note(a, e, 'That step failed');
        }
        a.turn ||= !late && !past;
        break;
      }
      case 'input.needed':
        if (past || (a.need && !e.tool)) break;
        a.turn = true;
        a.need = { text: e.text || 'Is waiting for you', tool: e.tool || null, ts: e.ts };
        this.note(a, e, a.need.text);
        break;
      case 'input.cleared':
        clear();
        break;
      case 'notes.tidy':
        a.tidy = true;
        this.note(a, e, 'Condensing its notes');
        break;
      case 'notes.done':
        a.tidy = false;
        break;
      case 'task.add':
        a.tasks++;
        if (e.text) this.note(a, e, `Planned: ${e.text}`);
        break;
      case 'task.done':
        a.done++;
        this.note(a, e, e.text ? `Done: ${e.text}` : 'Finished a planned step');
        break;
    }
    this.settle(a, e.ts);
    return true;
  }
  /**
   * A step with the tool that was asked about is over. Is the question still open for another one that runs beside it?
   * A question doesn't say which step it belongs to, only its tool and words like the step's. In doubt it stays: waving too long is better than not at all.
   */
  asks(a, over) {
    const { text, tool, ts } = a.need;
    if (over?.ts > ts + 1000) return false; // it began well after the question, so that was answered
    const own = (s) => text.toLowerCase().endsWith(s.text.toLowerCase()),
      left = [...a.run.values()].filter((s) => s.tool === tool);
    return over && own(over) ? left.some(own) : left.length > 0;
  }
  note(a, e, text) {
    a.log.unshift({ ts: e.ts, type: e.type, text });
    if (a.log.length > 1 && a.log[0].ts < a.log[1].ts) a.log.sort((x, y) => y.ts - x.ts);
    if (a.log.length > this.r.log) a.log.pop();
  }
  settle(a, now) {
    const last = [...a.run.values()].pop();
    let s,
      t,
      k = null;
    if (a.need) {
      s = 'need';
      t = a.need.text;
    } else if (a.quiet) {
      s = 'quiet';
      t = 'No news for a while';
    } else if (a.tidy) {
      s = 'think';
      t = 'Condensing its notes';
    } else if (last) {
      s = 'work';
      t = last.text;
      k = last.kind;
    } else if (a.turn) {
      s = 'think';
      t = 'Thinking';
    } else if (a.failed) {
      s = 'failed';
      t = 'Stopped by an error';
    } else {
      s = 'idle';
      t = a.stopped
        ? 'Stopped, waiting for you'
        : a.turns
          ? 'Finished, waiting for your next message'
          : 'Ready for your first message';
    }
    if (s !== a.state) a.since = now;
    a.state = s;
    a.text = t;
    a.kind = k;
  }
  drop(a) {
    this.agents.delete(a.id);
    for (const b of [...this.agents.values()]) if (b.parent === a.id) this.drop(b);
  }
  /** Agents that went silent are shown as unknown, never as failed or still working. Returns true on change. */
  tick(now = Date.now()) {
    let ch = false;
    for (const a of [...this.agents.values()]) {
      const q = now - a.ts,
        r = this.r;
      if (a.state === 'idle' || a.state === 'failed') {
        if (q > r.forgetIdle) {
          this.drop(a);
          ch = true;
        }
        continue;
      }
      if (a.state === 'need') {
        if (q > r.forgetIdle * 8) {
          this.drop(a);
          ch = true;
        }
        continue;
      }
      const busy = a.parent === null && [...this.agents.values()].some((b) => b.parent === a.id),
        lim = a.run.size || busy ? r.quietTool : r.quiet;
      if (q > lim + (a.parent ? r.forgetHelper : r.forgetQuiet)) {
        this.drop(a);
        ch = true;
      } else if (q > lim && !a.quiet) {
        a.quiet = true;
        this.settle(a, now);
        ch = true;
      }
    }
    return ch;
  }
  feed(e) {
    const a = this.agents.get(e.agent);
    if (a) a.quiet = false;
    const p = e.parent && this.agents.get(e.parent);
    if (p) {
      p.ts = Math.max(p.ts, e.ts);
      if (p.quiet) {
        p.quiet = false;
        this.settle(p, e.ts);
      }
    }
    return this.apply(e);
  }
  view(a) {
    const helpers = [...this.agents.values()].filter((b) => b.parent === a.id).length;
    if (a.state === 'idle' && helpers)
      return { ...this.view0(a), text: helpers > 1 ? `Waiting for ${helpers} helpers` : 'Waiting for a helper', helpers };
    return { ...this.view0(a), helpers };
  }
  view0(a) {
    const { run, ended, over, need, failed, stopped, tidy, quiet, turn, ask, fails, ...v } = a;
    return { ...v, stuck: a.quiet ? 'quiet' : fails?.n >= this.r.stuck && !need ? 'failing' : '', need: need ? need.text : null, running: run.size, ask: ask || '' };
  }
  snapshot() {
    return [...this.agents.values()].sort((a, b) => a.order - b.order).map((a) => this.view(a));
  }
}
