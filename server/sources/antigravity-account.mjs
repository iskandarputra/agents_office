// Account quota limits of the Antigravity CLI ("agy"), asked from agy itself via "agy usage --json".
// agy uses its own sign-in for this; the office never sees credentials.
import { spawn } from 'node:child_process';

const windowKey = (w) => (w === '5h' ? 'five_hour' : w === 'weekly' ? 'seven_day' : null);

export function fromAgyUsage(raw, now = Date.now()) {
  const groups = raw?.command?.data?.groups || raw?.groups;
  if (!Array.isArray(groups) || !groups.length)
    return { state: 'error', message: "Antigravity didn't return any quota groups.", at: now };
  const out = [];
  for (const g of groups) {
    if (!g?.name || !Array.isArray(g.buckets)) continue;
    const windows = {};
    for (const b of g.buckets) {
      const k = windowKey(b?.window);
      if (!k || !Number.isFinite(b.remaining_fraction)) continue;
      const used = Math.max(0, Math.min(100, (1 - b.remaining_fraction) * 100));
      const ms = b.reset_time ? Date.parse(b.reset_time) : NaN;
      windows[k] = {
        used: Math.round(used * 10) / 10,
        resets: Number.isFinite(ms) ? Math.floor(ms / 1000) : null,
      };
    }
    if (Object.keys(windows).length) out.push({ group: String(g.name).slice(0, 40), windows });
  }
  return out.length
    ? { state: 'ok', at: now, groups: out }
    : { state: 'error', message: "Antigravity didn't report 5-hour or weekly limits.", at: now };
}

export const readAgyAccount = ({ command = 'agy', args = ['usage', '--json'], wait = 15000 } = {}) =>
  new Promise((done) => {
    let c,
      out = '',
      err = '',
      over = false;
    const end = (x) => {
        if (over) return;
        over = true;
        clearTimeout(t);
        try {
          c?.kill();
        } catch {
          /* already exited */
        }
        done(x);
      },
      t = setTimeout(() => end({ state: 'error', message: "Antigravity didn't answer.", at: Date.now() }), wait);
    try {
      c = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch {
      return end({ state: 'error', message: "Antigravity CLI isn't installed here.", at: Date.now() });
    }
    c.on('error', () => end({ state: 'error', message: "Antigravity CLI isn't installed here.", at: Date.now() }));
    c.stdout.setEncoding('utf8').on('data', (d) => {
      if (out.length < 262144) out += d;
    });
    c.stderr.setEncoding('utf8').on('data', (d) => {
      if (err.length < 16384) err += d;
    });
    c.on('close', (code) => {
      if (code !== 0)
        return end({
          state: 'error',
          message: /login|auth|sign/i.test(err + out)
            ? 'Sign in with "agy login" to see Antigravity limits.'
            : "Antigravity couldn't read its limits.",
          at: Date.now(),
        });
      try {
        end(fromAgyUsage(JSON.parse(out)));
      } catch {
        end({ state: 'error', message: "Antigravity returned an unexpected reply.", at: Date.now() });
      }
    });
  });
