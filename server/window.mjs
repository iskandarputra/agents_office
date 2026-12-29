// Opens the office in a window of its own, with the Chrome, Edge or Brave that is already there. Otherwise in the usual browser.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const onPath = (names, env, exists) =>
  names.flatMap((n) => (env.PATH || '').split(path.delimiter).map((d) => d && path.join(d, n))).find((f) => f && exists(f));
/** The command that opens an address, and whether it gives the office its own window. */
export function browser(url, { platform = process.platform, env = process.env, exists = fs.existsSync } = {}) {
  const app = ['--start-maximized', `--app=${url}`]; // counts only when the browser isn't open yet, so the page enlarges its window too
  if (platform === 'darwin') {
    const l = ['Google Chrome', 'Microsoft Edge', 'Brave Browser', 'Chromium'],
      n = l.find((x) => exists(`/Applications/${x}.app`) || exists(path.join(env.HOME || '', 'Applications', `${x}.app`)));
    return n ? { cmd: '/usr/bin/open', args: ['-na', n, '--args', ...app], own: true } : { cmd: '/usr/bin/open', args: [url], own: false };
  }
  if (platform === 'win32') {
    const at = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean),
      f = ['Google\\Chrome\\Application\\chrome.exe', 'Microsoft\\Edge\\Application\\msedge.exe', 'BraveSoftware\\Brave-Browser\\Application\\brave.exe']
        .flatMap((x) => at.map((d) => `${d}\\${x}`))
        .find(exists);
    return f ? { cmd: f, args: app, own: true } : { cmd: 'rundll32.exe', args: ['url.dll,FileProtocolHandler', url], own: false };
  }
  const f = onPath(['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'microsoft-edge-stable', 'brave-browser'], env, exists);
  return f ? { cmd: f, args: app, own: true } : { cmd: 'xdg-open', args: [url], own: false };
}
/** Returns false when nothing could be started. */
export function openWindow(url) {
  const b = browser(url);
  return new Promise((ok) => {
    try {
      const c = spawn(b.cmd, b.args, { detached: true, stdio: 'ignore' });
      c.on('error', () => ok(false));
      c.on('spawn', () => {
        c.unref();
        ok(true);
      });
    } catch {
      ok(false);
    }
  });
}
