// Limits and daily tokens of a Codex account, asked from Codex itself: "codex app-server" answers questions over its input and
// output. Codex uses its own sign-in for this. The office never sees it. https://learn.chatgpt.com/docs/app-server (Codex 0.180.0)
import { spawn } from 'node:child_process';
const nearest = (m) => (m && m > 24 * 60 ? 'seven_day' : 'five_hour');
export function fromCodexAccount(limits, usage, now = Date.now()) {
  const windows = {},
    l = limits?.rateLimitsByLimitId?.codex || limits?.rateLimits;
  for (const w of [l?.primary, l?.secondary])
    if (w && Number.isFinite(w.usedPercent))
      windows[nearest(w.windowDurationMins)] = { used: w.usedPercent, resets: w.resetsAt, minutes: w.windowDurationMins };
  const d = usage?.dailyUsageBuckets,
    day = (n) => {
      const t = new Date(now - n * 864e5);
      return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    };
  return {
    state: 'ok',
    at: now,
    windows,
    ...(Array.isArray(d)
      ? {
          today: d.filter((b) => b.startDate.slice(0, 10) === day(0)).reduce((a, b) => a + b.tokens, 0),
          d7: d.filter((b) => b.startDate.slice(0, 10) >= day(6)).reduce((a, b) => a + b.tokens, 0),
        }
      : {}),
  };
}
export const readCodexAccount = ({ dir, command = 'codex', args = ['app-server'], wait = 20000 }) =>
  new Promise((done) => {
    const got = {};
    let c,
      buf = '',
      over = false;
    const end = (x) => {
        if (over) return;
        over = true;
        clearTimeout(t);
        c?.kill();
        done(x);
      },
      t = setTimeout(() => end({ state: 'error', message: "Codex didn't answer.", at: Date.now() }), wait);
    try {
      c = spawn(command, args, {
        env: { ...process.env, ...(dir ? { CODEX_HOME: dir } : {}) },
        stdio: ['pipe', 'pipe', 'ignore'],
      });
    } catch {
      return end({ state: 'error', message: "Codex isn't installed here.", at: Date.now() });
    }
    const say = (x) => c.stdin.write(JSON.stringify(x) + '\n');
    c.stdin.on('error', () => {});
    c.on('error', () => end({ state: 'error', message: "Codex isn't installed here.", at: Date.now() }));
    c.on('close', () => end({ state: 'error', message: 'Codex closed without answering.', at: Date.now() }));
    c.stdout.setEncoding('utf8').on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        let m;
        try {
          m = JSON.parse(buf.slice(0, i));
        } catch {
          m = {};
        }
        buf = buf.slice(i + 1);
        if (m.id === 1) {
          say({ method: 'initialized' });
          say({ id: 2, method: 'account/rateLimits/read' });
          say({ id: 3, method: 'account/usage/read' });
        }
        if (m.id === 2 || m.id === 3) got[m.id] = m;
        if (got[2] && got[3])
          return end(
            got[2].result
              ? fromCodexAccount(got[2].result, got[3].result)
              : {
                  state: 'error',
                  message: /auth|login|sign/i.test(got[2].error?.message)
                    ? 'Codex shows limits only when it is signed in with a ChatGPT plan.'
                    : "Codex couldn't read its limits.",
                  at: Date.now(),
                },
          );
      }
    });
    say({
      id: 1,
      method: 'initialize',
      params: { clientInfo: { name: 'agent_office', title: 'Agent office', version: '1.0.0' } },
    });
  });
