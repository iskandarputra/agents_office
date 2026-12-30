// Token counts from Claude Code's own telemetry (OpenTelemetry logs as JSON). Only "api_request" records are used, and of
// those only the fields below. Everything else, such as account names, is dropped here and never stored.
// https://code.claude.com/docs/en/monitoring-usage (checked with Claude Code 2.1.358)
import { maker } from './claude-code.mjs';
const list = (v) => (Array.isArray(v) ? v : []);
const value = (v) => v?.stringValue ?? v?.intValue ?? v?.doubleValue;
export function fromTelemetry(body, now = Date.now()) {
  const out = [];
  for (const r of list(body?.resourceLogs))
    for (const s of list(r?.scopeLogs))
      for (const l of list(s?.logRecords)) {
        const a = Object.fromEntries(list(l?.attributes).map((x) => [x?.key, value(x?.value)]));
        if (a['event.name'] !== 'api_request' || !a['session.id']) continue;
        const session = String(a['session.id']),
          provider = maker(a.model),
          t = Date.parse(a['event.timestamp']);
        out.push({
          ts: Number.isFinite(t) ? t : Math.round(Number(l.timeUnixNano) / 1e6) || now,
          id: a.request_id || `${a['event.timestamp']}-${a['event.sequence']}`,
          session,
          agent: a.agent_id ? `${session}/${a.agent_id}` : session,
          model: a.model,
          provider,
          in: a.input_tokens,
          out: a.output_tokens,
          read: a.cache_read_tokens,
          write: a.cache_creation_tokens,
          ...(provider === 'Anthropic' ? { cost: a.cost_usd, guess: true } : {}), // Claude Code prices everything as if it were Claude
        });
      }
  return out;
}
