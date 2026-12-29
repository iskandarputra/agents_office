// OpenCode tells its plugins what happens. This turns that into office events, inside OpenCode, so that nothing else leaves it.
// Recorded with OpenCode 1.19.6. One plugin sees every session of its program, helpers too: they are sessions with a parent.
import path from 'node:path';
import { maker } from './claude-code.mjs';
import { tell, asks, QUESTION } from './tools.mjs';
const own = (s) => typeof s === 'string' && s.slice(0, 1).toUpperCase() + s.slice(1);
export class OpenCode {
  constructor({ account = 'default', project = '', detail = false } = {}) {
    Object.assign(this, { account, detail, project: path.basename(String(project).replace(/[\\/]+$/, '')) }); // the folder's name, never the path
    this.all = new Map(); // session: { parent, name }
    this.asked = new Map(); // question: { agent, tool }
    this.done = new Set(); // answers whose tokens were sent
  }
  make(id, type, x = {}, now = Date.now()) {
    const s = this.all.get(id) || this.all.set(id, {}).get(id);
    return {
      v: 1,
      type,
      ts: now,
      source: 'opencode',
      account: this.account,
      agent: id,
      project: this.project || undefined,
      ...(s.model ? { model: s.model, provider: maker(s.model) } : {}),
      ...(s.parent ? { parent: s.parent, name: s.name || 'Helper' } : {}),
      ...x,
    };
  }
  message(i, text) {
    if (!i?.sessionID || this.all.get(i.sessionID)?.parent) return [];
    const m = i.model?.modelID;
    return [this.make(i.sessionID, 'turn.start', { model: m, provider: maker(m), ...(this.detail && text ? { text } : {}) })];
  }
  before(i, args) {
    if (!i?.sessionID) return [];
    const [kind, text] = tell(i.tool, args);
    return [this.make(i.sessionID, 'tool.start', { kind, text, tool: i.tool, call: i.callID })];
  }
  after(i) {
    return i?.sessionID ? [this.make(i.sessionID, 'tool.end', { tool: i.tool, call: i.callID })] : [];
  }
  event(e) {
    const p = e?.properties || {},
      id = p.sessionID || p.info?.id;
    if (!id) return [];
    switch (e.type) {
      case 'session.created': {
        const i = p.info || {};
        this.all.set(id, i.parentID ? { parent: i.parentID, name: own(i.agent) || 'Helper' } : {});
        return [this.make(id, 'agent.arrive')];
      }
      case 'session.deleted':
        this.all.delete(id);
        return [this.make(id, 'agent.leave')];
      case 'session.idle':
        return [this.make(id, this.all.get(id)?.parent ? 'agent.leave' : 'turn.end')];
      case 'session.error':
        if (p.error?.name === 'MessageAbortedError') return [this.make(id, 'turn.stopped')];
        return [this.make(id, 'turn.failed', { text: 'Stopped by an error' })];
      case 'session.compacted':
        return [this.make(id, 'notes.done')];
      case 'permission.asked': {
        this.asked.set(p.id, id);
        const [, text] = tell(p.permission, p.metadata);
        return [this.make(id, 'input.needed', { text: asks(text) })];
      }
      case 'question.asked':
        this.asked.set(p.id, id);
        return [this.make(id, 'input.needed', { text: QUESTION })];
      case 'permission.replied':
      case 'question.replied':
      case 'question.rejected':
        this.asked.delete(p.requestID || p.id);
        return [this.make(id, 'input.cleared')];
      case 'message.part.updated': {
        // a step that failed has no other message
        const t = p.part;
        return t?.type === 'tool' && t.state?.status === 'error' ? [this.make(id, 'tool.error', { tool: t.tool, call: t.callID })] : [];
      }
      case 'message.updated': {
        const m = p.info,
          s = this.all.get(id) || this.all.set(id, {}).get(id);
        s.model = m?.modelID || m?.model?.modelID || s.model;
        // OpenCode puts a price on an answer only when it's paid by use. Without one it may be a subscription, so it isn't counted
        if (m?.role !== 'assistant' || !m.time?.completed || !(m.cost > 0) || !m.tokens || this.done.has(m.id)) return [];
        this.done.add(m.id);
        if (this.done.size > 500) this.done.delete(this.done.values().next().value);
        const t = m.tokens;
        return [
          this.make(id, 'tokens.used', {
            call: m.id,
            model: m.modelID,
            provider: maker(m.modelID) || m.providerID,
            in: t.input,
            out: (t.output || 0) + (t.reasoning || 0),
            read: t.cache?.read,
            write: t.cache?.write,
          }),
        ];
      }
    }
    return [];
  }
  /** OpenCode closes: everybody it brought goes home. */
  end() {
    return [...this.all].filter(([, s]) => !s.parent).map(([id]) => this.make(id, 'agent.leave'));
  }
}
