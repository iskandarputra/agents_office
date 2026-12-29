// The icon near the clock: how many sessions need you, a way back to the window, and Quit. Node can't draw one, so a small program
// of each system does: gjs, which comes with GNOME, on Linux (tray-linux.js), and ones built with the app on Windows and macOS.
// They get numbers and never a name, and can say two words: open and quit. Without them the office works the same.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { packed } from './runtime.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)),
  ROOT = path.join(HERE, '..');
/** The program for the icon, or null. */
export function helper({ platform = process.platform, env = process.env, root = ROOT, kind = packed(root)?.kind, exists = fs.existsSync } = {}) {
  if (platform === 'linux') {
    const gjs = env.DBUS_SESSION_BUS_ADDRESS && (env.PATH || '').split(':').map((d) => d && path.join(d, 'gjs')).find((f) => f && exists(f));
    return gjs ? { cmd: gjs, args: ['-m', path.join(root, 'server', 'tray-linux.js')] } : null;
  }
  const f = platform === 'win32' && kind === 'win' ? path.join(root, '..', 'Agent Office.exe') : platform === 'darwin' && kind === 'mac' ? path.join(root, '..', 'tray') : '';
  return f && exists(f) ? { cmd: f, args: ['--tray'] } : null;
}
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** A line for the program: how many need you, what the menu says, and what quitting is called. */
export function line(agents, terminals = 0) {
  const l = agents.filter((a) => !a.parent),
    need = l.filter((a) => a.state === 'need').length,
    busy = l.filter((a) => ['work', 'think'].includes(a.state)).length;
  return [
    need,
    need ? count(need, 'session needs you', 'sessions need you') : busy ? count(busy, 'session is working', 'sessions are working') : 'No session needs you',
    terminals ? `Quit, and end ${count(terminals, 'terminal', 'terminals')}` : 'Quit',
  ].join('\t');
}
export class Tray {
  /** open(), quit(): what the menu does. */
  constructor({ open, quit, find = helper }) {
    Object.assign(this, { open, quit, find });
    this.last = '';
  }
  get on() {
    return !!this.child;
  }
  start() {
    const h = !this.child && this.find();
    if (!h) return;
    const c = spawn(h.cmd, h.args, { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    this.child = c;
    const over = () => {
      if (this.child === c) this.child = null;
    };
    c.on('error', over);
    c.on('exit', over);
    c.stdin.on('error', over);
    let rest = '';
    c.stdout.setEncoding('utf8').on('data', (d) => {
      const l = (rest + d).split(/\r?\n/);
      rest = l.pop().slice(-100);
      for (const x of l) if (this.child === c) x === 'open' ? this.open() : x === 'quit' && this.quit();
    });
    if (this.last) c.stdin.write(`${this.last}\n`);
  }
  tell(text) {
    if (text === this.last) return;
    this.last = text;
    this.child?.stdin.write(`${text}\n`);
  }
  stop() {
    const c = this.child;
    this.child = null;
    c?.stdin.end(); // it leaves when nobody talks to it any more
    if (c) setTimeout(() => c.kill(), 500).unref();
  }
}
