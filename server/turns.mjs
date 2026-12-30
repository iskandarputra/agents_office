// What a session did in its last turn, in numbers: how many steps, how many files it changed, how long it took. For the phone page.
// Only in memory. The names of steps are kept while the turn runs, to count each file once, and never handed out.
export class Turns {
  constructor() {
    this.all = new Map();
  }
  feed(e) {
    if (e.type === 'agent.leave') return void this.all.delete(e.agent);
    if (e.parent) return;
    if (e.type === 'turn.start' && e.role !== 'auto') return void this.all.set(e.agent, { from: e.ts, to: 0, steps: 0, files: new Set(), open: new Map() });
    const t = this.all.get(e.agent);
    if (!t || e.ts < t.from) return;
    const call = e.call || e.tool || 'tool';
    if (e.type === 'tool.start') {
      t.steps++;
      t.to = 0;
      if (e.kind === 'edit') t.open.set(call, e.text || call);
    } else if (e.type === 'tool.end') {
      if (t.open.has(call)) t.files.add(t.open.get(call));
      t.open.delete(call);
    } else if (e.type === 'tool.error') t.open.delete(call);
    else if (/^turn\.(end|stopped|failed)$/.test(e.type)) t.to = e.ts;
  }
  /** { steps, files, ms } of a turn that is over, or null. */
  of(id) {
    const t = this.all.get(id);
    return t?.to && t.steps ? { steps: t.steps, files: t.files.size, ms: Math.max(0, t.to - t.from) } : null;
  }
}
