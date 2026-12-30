// What was open in the office's terminals, so that it can be opened again after the office or the computer was restarted.
// The file has the tool, the account's folder, the folder it works in, the session's id and times. Never what was typed or shown.
// It's written when something changes, not at the end: a crash or a power cut has no end. Nothing in it starts by itself. Agents can
// write files, so what is read here is checked, and a click can only open the tool in that folder with that one session.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { TOOLS } from './connect.mjs';
import { TOOL, where } from './talk.mjs';
export const MOST = 12;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i; // strict: it ends up in a command line, where "--something" would be an option
const OVER = new Set(['turn.end', 'turn.failed', 'turn.stopped']);
const text = (x, n = 1000) => (typeof x === 'string' && x.length <= n && !/[\x00-\x1f]/.test(x) ? x : '');
/** Whether this process still runs in that terminal: after a crash of the office a tool can go on where nobody sees it. */
export function lives(pid, id) {
  if (!pid || process.platform === 'win32') return false;
  try {
    const env = process.platform === 'linux' ? fs.readFileSync(`/proc/${pid}/environ`, 'latin1') : execFileSync('ps', ['eww', '-o', 'command=', '-p', String(pid)], { encoding: 'latin1', timeout: 2000, stdio: ['ignore', 'pipe', 'ignore'] });
    return env.includes(`AGENT_OFFICE_TERMINAL=${id}`); // another program may have got the same number since
  } catch {
    return false;
  }
}
export class Kept {
  /** grace: something that ended is kept this long. When the computer shuts down, tools end politely just before the office does. */
  constructor({ file = null, grace = 10e3, find = where } = {}) {
    Object.assign(this, { file, grace, find });
    this.live = new Map(); // what runs now
    this.old = new Map(); // what ran when the office ended
    this.closed = false;
    this.timer = null;
    let l = [];
    try {
      if (file) l = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      // nothing was open, or it can't be read
    }
    for (const x of (Array.isArray(l) ? l : []).slice(-MOST)) {
      if (!/^[0-9a-f]{12}$/.test(x?.id) || !path.isAbsolute(text(x.cwd))) continue;
      const known = (t) => (Object.hasOwn(TOOLS, t || '') ? t : ''),
        r = { id: x.id, tool: known(x.tool), account: text(x.account), cwd: x.cwd, at: Number(x.at) || 0, by: known(x.by), session: UUID.test(x.session) ? x.session : '', busy: !!x.busy, pid: Number.isInteger(x.pid) && x.pid > 1 ? x.pid : 0, ts: 0, gone: 0, left: 0 };
      this.old.set(r.id, r);
    }
  }
  /** Where the session of one that stopped is saved: { dir, folder }, or null when it can't be opened again. */
  place(r) {
    return (r.by === 'claude' && r.session && this.find('claude-code', r.session, r.account)) || null;
  }
  began({ id, tool, dir = '', cwd, at }, session = '') {
    this.live.set(id, { id, tool, account: dir, cwd, at, by: session ? tool : '', session, busy: false, pid: 0, ts: 0, gone: 0, left: 0 });
    this.save();
  }
  /** Which process runs in it. */
  born(id, pid) {
    const r = this.live.get(id);
    if (!r || !(pid > 1)) return;
    r.pid = pid;
    this.save();
  }
  /** An event of this computer. Returns whether one that stopped is open again elsewhere. */
  heard(e) {
    if (e.parent) return false;
    const by = Object.hasOwn(TOOL, e.source) ? TOOL[e.source] : '',
      starts = e.type === 'agent.arrive' || e.type === 'turn.start';
    let back = false;
    // somebody opened it by hand. What a dying one still says comes from its old terminal and doesn't count
    if (starts) for (const r of this.old.values()) if (r.session === e.agent && r.id !== e.term) back = this.old.delete(r.id);
    const r = this.live.get(e.term);
    if (r && by && !(r.tool && r.tool !== by)) this.follow(r, e, by, starts);
    if (back) this.save();
    return back;
  }
  follow(r, e, by, starts) {
    const was = JSON.stringify([r.session, r.busy, r.left]);
    if (e.type === 'agent.leave') {
      // in a shell, the tool was closed and the shell goes on. A tool's own terminal ends by itself, or it goes on with a new session
      if (!r.tool && r.session === e.agent) r.left = Date.now();
    } else if (e.ts >= r.ts) {
      if (e.agent !== r.session) {
        if (!starts || !UUID.test(e.agent)) return;
        Object.assign(r, { session: e.agent, by, busy: false });
      }
      r.ts = e.ts;
      if (starts) r.left = 0;
      if (e.type === 'turn.start') r.busy = true;
      else if (OVER.has(e.type)) r.busy = false;
    }
    if (JSON.stringify([r.session, r.busy, r.left]) !== was) this.save();
  }
  /** A terminal ended by itself. From 128 on it was ended from outside: then it's worth opening again. */
  ended(id, code) {
    const r = this.live.get(id);
    if (!r || this.closed || code >= 128 || (code && r.session && Date.now() - r.at < 15e3)) return; // or it didn't even start
    r.gone = Date.now();
    this.save();
  }
  /** You closed it. */
  drop(id) {
    const had = this.live.delete(id) || this.old.delete(id);
    if (had) this.save();
    return had;
  }
  save() {
    if (this.closed) return;
    const now = Date.now(),
      past = (t) => t && now - t >= this.grace;
    for (const r of this.live.values()) {
      if (past(r.gone)) this.live.delete(r.id);
      else if (past(r.left)) Object.assign(r, { session: '', by: '', busy: false, left: 0 });
    }
    clearTimeout(this.timer);
    const next = Math.min(...[...this.live.values()].flatMap((r) => [r.gone, r.left]).filter(Boolean));
    if (next < Infinity) (this.timer = setTimeout(() => this.save(), Math.max(20, next + this.grace - now))).unref();
    if (!this.file) return;
    const t = `${this.file}.${process.pid}.tmp`;
    try {
      fs.writeFileSync(t, JSON.stringify([...this.old.values(), ...this.live.values()].map(({ ts, gone, left, ...x }) => x), null, 1), { mode: 0o600 });
      fs.renameSync(t, this.file);
    } catch {
      // a full disk mustn't stop a terminal or an event
      fs.rmSync(t, { force: true });
    }
  }
  /** The office closes. From here on everything ends because of that, so the file stays as it is. */
  end() {
    this.closed = true;
    clearTimeout(this.timer);
  }
}
