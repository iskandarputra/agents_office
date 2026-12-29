// Only when you chose to answer from the page: lets you answer and write to an OpenCode session there. It runs inside OpenCode, next to
// office-opencode.mjs. A question stays open in OpenCode too, and whichever answer comes first counts. It decides nothing itself:
// without your answer nothing is sent, and when anything is wrong OpenCode goes on as if this weren't there.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
// OpenCode's names for a step, in the words the page knows. What isn't in here is shown as it is
const SHAPE = {
  bash: ['Bash', {}],
  write: ['Write', { filePath: 'file_path' }],
  edit: ['Edit', { filePath: 'file_path', oldString: 'old_string', newString: 'new_string' }],
  webfetch: ['WebFetch', {}],
};
/** The whole request: what the step gets, and what OpenCode says about it. */
export function shape(p, step) {
  const [tool, names] = (step && Object.hasOwn(SHAPE, step.tool) && SHAPE[step.tool]) || [step?.tool || p.permission || 'step', {}],
    input = Object.fromEntries(Object.entries(step?.args || {}).map(([k, v]) => [names[k] || k, v])),
    own = Object.values(input).map(String);
  for (const [k, v] of Object.entries(p.metadata || {})) if (!own.includes(String(v)) && !(k in input)) input[k] = v;
  const l = (p.patterns || []).filter((x) => !own.includes(String(x)));
  // asked for something else than the step itself, such as a folder outside the project
  if (l.length && (!step || p.permission !== step.tool)) input[`allows ${p.permission}`] = l.join('\n');
  return { tool, input };
}
export function answers({ client, data }) {
  const steps = new Map(), // call: { tool, args }
    asks = new Map(), // question: its open request
    waits = new Map(), // session: its open request
    raw = client?._client;
  if (!raw?.post) return null; // another OpenCode than this was made for
  const post = (what, body, signal) =>
    new Promise((ok) => {
      let cfg;
      try {
        cfg = JSON.parse(fs.readFileSync(path.join(data, 'config.json'), 'utf8'));
      } catch {
        return ok(null);
      }
      const text = JSON.stringify(body),
        r = http.request({ host: '127.0.0.1', port: cfg.port, path: `/api/control/${what}`, method: 'POST', signal, headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text), authorization: `Bearer ${cfg.token}` } }, (s) => {
          let b = '';
          s.setEncoding('utf8');
          s.on('data', (d) => (b += d));
          s.on('error', () => ok(null));
          s.on('end', () => {
            if (s.statusCode >= 400 && s.statusCode < 500) return ok({ done: true });
            try {
              ok(JSON.parse(b));
            } catch {
              ok(null);
            }
          });
        });
      r.on('error', () => ok(null));
      r.on('socket', (s) => s.unref?.()); // OpenCode can close while this waits
      r.end(text);
    });
  /** Asks the office until there's an answer. It may be closed, or start again. */
  const until = async (map, id, what, body, then) => {
    map.get(id)?.abort();
    const c = new AbortController();
    map.set(id, c);
    while (!c.signal.aborted) {
      const r = await post(what, body, c.signal);
      if (c.signal.aborted || r?.done) break;
      if (r) {
        await Promise.resolve(then(r)).catch(() => {});
        break;
      }
      await new Promise((a) => setTimeout(a, 2000).unref?.());
    }
    if (map.get(id) === c) map.delete(id);
  };
  const drop = (map, id) => (map.get(id)?.abort(), map.delete(id));
  return {
    step(i, args) {
      steps.set(i.callID, { tool: i.tool, args });
      if (steps.size > 200) steps.delete(steps.keys().next().value);
    },
    after: (i) => steps.delete(i.callID),
    busy: (id) => drop(waits, id),
    /** parent: the session that a helper belongs to. */
    event(e, parent) {
      const p = e?.properties || {},
        id = p.sessionID;
      if (e.type === 'permission.asked')
        until(asks, p.id, 'ask', { session: parent || id, agent: id, ...shape(p, steps.get(p.tool?.callID)) }, ({ decision: d }) =>
          d && raw.post({ url: '/permission/{requestID}/reply', path: { requestID: p.id }, headers: { 'content-type': 'application/json' }, body: d.behavior === 'allow' ? { reply: 'once' } : { reply: 'reject', message: d.message } }),
        );
      else if (e.type === 'question.asked')
        until(
          asks,
          p.id,
          'ask',
          { session: parent || id, agent: id, tool: 'AskUserQuestion', input: { questions: (p.questions || []).map((q) => ({ question: q.question, options: q.options, multiSelect: !!q.multiple })) } },
          ({ decision: d }) =>
            d &&
            (d.behavior === 'allow'
              ? raw.post({ url: '/question/{requestID}/reply', path: { requestID: p.id }, headers: { 'content-type': 'application/json' }, body: { answers: (p.questions || []).map((q) => [d.updatedInput.answers[q.question]]) } })
              : raw.post({ url: '/question/{requestID}/reject', path: { requestID: p.id } })),
        );
      else if (['permission.replied', 'question.replied', 'question.rejected'].includes(e.type)) drop(asks, p.requestID || p.id);
      else if (e.type === 'session.idle' && !parent)
        until(waits, id, 'wait', { session: id }, ({ text }) =>
          text && raw.post({ url: '/session/{id}/prompt_async', path: { id }, headers: { 'content-type': 'application/json' }, body: { parts: [{ type: 'text', text }] } }),
        );
      else if (e.type === 'session.deleted') drop(waits, p.info?.id || id);
    },
    end() {
      for (const m of [asks, waits]) for (const k of [...m.keys()]) drop(m, k);
    },
  };
}
