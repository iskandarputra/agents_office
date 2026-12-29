// Opens the office in a window of its own, with the Chrome, Edge or Brave that is already there. Otherwise in the usual browser.
// The window gets a browser profile of its own in the office's folder, so it has nothing to do with your tabs, accounts and extensions.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { dataDir } from './paths.mjs';
const onPath = (names, env, exists) =>
  names.flatMap((n) => (env.PATH || '').split(path.delimiter).map((d) => d && path.join(d, n))).find((f) => f && exists(f));
const usual = (url, platform) =>
  platform === 'darwin' ? { cmd: '/usr/bin/open', args: [url], own: false } : platform === 'win32' ? { cmd: 'rundll32.exe', args: ['url.dll,FileProtocolHandler', url], own: false } : { cmd: 'xdg-open', args: [url], own: false };
/** The command that opens an address, and whether it gives the office its own window. */
export function browser(url, { platform = process.platform, env = process.env, exists = fs.existsSync, profile = path.join(dataDir(), 'window') } = {}) {
  // --start-maximized counts only for the first window, so the page enlarges its window too. Chrome's own requests, such as its look for
  // updates, are off here: they're your own browser's business. "own" tells the page that links have to go to your usual browser
  const app = [`--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--hide-crash-restore-bubble', '--disable-background-networking', '--start-maximized', `--app=${url}${url.includes('#') ? '&own' : ''}`];
  if (platform === 'darwin') {
    const l = ['Google Chrome', 'Microsoft Edge', 'Brave Browser', 'Chromium'],
      n = l.find((x) => exists(`/Applications/${x}.app`) || exists(path.join(env.HOME || '', 'Applications', `${x}.app`)));
    return n ? { cmd: '/usr/bin/open', args: ['-na', n, '--args', ...app], own: true } : usual(url, platform);
  }
  if (platform === 'win32') {
    const at = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean),
      f = ['Google\\Chrome\\Application\\chrome.exe', 'Microsoft\\Edge\\Application\\msedge.exe', 'BraveSoftware\\Brave-Browser\\Application\\brave.exe']
        .flatMap((x) => at.map((d) => `${d}\\${x}`))
        .find(exists);
    return f ? { cmd: f, args: app, own: true } : usual(url, platform);
  }
  const f = onPath(['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'microsoft-edge-stable', 'brave-browser'], env, exists);
  if (!f) return usual(url, platform);
  // a browser from Snap may not write into a hidden folder, so it opens the office with your own profile
  const snap = /chromium/.test(f) && (f.startsWith('/snap/') || exists('/snap/bin/chromium'));
  return { cmd: f, args: snap ? ['--start-maximized', `--app=${url}`] : app, own: true };
}
/** Opens the office. Returns false when nothing could be started. */
export const openWindow = (url) => run(browser(url));
/** Opens a website in your usual browser. */
export function openWeb(url) {
  const u = URL.canParse(String(url)) ? new URL(url) : null;
  return u && /^https?:$/.test(u.protocol) ? run(usual(u.href, process.platform)) : Promise.resolve(false);
}
function run(b) {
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
