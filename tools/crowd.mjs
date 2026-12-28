// A believable set of live agents, for the checks. "node tools/crowd.mjs" sends it to the office you have running.
import { fileURLToPath } from 'node:url';
const S = (agent, x) => ({ source: 'claude-code', account: 'default', agent, ...x });
const root = (id, project, x = {}) => [
  S(id, { type: 'agent.arrive', project, provider: 'Anthropic', ...x }),
  S(id, { type: 'turn.start', project, ...x }),
];
const tool = (id, kind, text, x = {}) => S(id, { type: 'tool.start', kind, text, call: `${id}-1`, ...x });
const helper = (id, parent, name, kind, text) => [
  S(id, { type: 'agent.arrive', parent, name }),
  tool(id, kind, text, { parent, name }),
];
export const crowd = () => [
  ...root('s1', 'shop-api', { job: 'none' }),
  tool('s1', 'edit', 'Editing cart.ts'),
  ...root('s2', 'radio-tools', { job: 'electronics' }),
  tool('s2', 'run', 'Running pytest'),
  ...root('s3', 'website'),
  S('s3', { type: 'input.needed', text: 'Needs permission: running git' }),
  ...root('s4', 'shop-api', { account: 'work', provider: 'DeepSeek', job: 'fleet' }),
  S('s4', { type: 'turn.end' }),
  ...root('s5', 'firmware', { source: 'codex', provider: 'OpenAI', job: 'embedded' }),
  tool('s5', 'read', 'Reading uart.c', { source: 'codex' }),
  ...helper('s1/h1', 's1', 'Explore', 'read', 'Searching the files'),
  ...helper('s1/h2', 's1', 'test-runner', 'run', 'Running npm'),
  ...helper('s2/h3', 's2', 'Explore', 'web', 'Reading docs.python.org'),
];
export const gone = () => ['s1', 's2', 's3', 's4', 's5'].map((id) => S(id, { type: 'agent.leave' }));
/** Usage to go with the crowd: a subscription near its 5-hour limit, and a little API work. */
export function spend(usage) {
  const now = Date.now(),
    r = (session, agent, model, n, ago = 0) =>
      usage.request({
        ts: now - ago,
        id: `${agent}-${ago}`,
        session,
        agent,
        model,
        in: 900 * n,
        out: 1500 * n,
        read: 90000 * n,
        write: 6000 * n,
        cost: 0.02 * n,
        guess: true,
      });
  usage.limits({
    source: 'claude-code',
    session: 's1',
    windows: { five_hour: { used: 63.4, resets: now / 1000 + 5400 }, seven_day: { used: 91, resets: now / 1000 + 2 * 86400 } },
  });
  usage.limits({
    source: 'claude-code',
    session: 's2',
    windows: { five_hour: { used: 64, resets: now / 1000 + 5400 }, seven_day: { used: 91, resets: now / 1000 + 2 * 86400 } },
  });
  usage.session('s4', { billing: 'api', via: 'api.deepseek.com:443' });
  r('s1', 's1', 'claude-sample', 9);
  r('s1', 's1/h1', 'claude-sample', 3);
  r('s2', 's2', 'claude-sample', 5, 26 * 3600e3);
  r('s4', 's4', 'deepseek-flash', 4);
  usage.extra.litellm = {
    state: 'ok',
    at: now,
    total: {
      today: { in: 21000, out: 8000, read: 0, write: 0, n: 12, cost: 0.31 },
      d7: { in: 90000, out: 41000, read: 0, write: 0, n: 60, cost: 1.42 },
    },
    models: [
      {
        name: 'deepseek/deepseek-flash',
        today: { in: 21000, out: 8000, read: 0, write: 0, n: 12, cost: 0.31 },
        d7: { in: 90000, out: 41000, read: 0, write: 0, n: 60, cost: 1.42 },
      },
    ],
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { config } = await import('../server/paths.mjs'),
    c = config();
  const r = await fetch(`http://127.0.0.1:${c.port}/api/events`, {
    method: 'POST',
    headers: { authorization: `Bearer ${c.token}`, 'content-type': 'application/json' },
    body: JSON.stringify(process.argv.includes('--gone') ? gone() : crowd()),
  }).catch(() => null);
  console.log(r?.ok ? 'Sent.' : "The office isn't running. Start it with: npm start");
}
