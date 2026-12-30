// Opens the office in a window of its own, with the Chrome, Edge or Brave that is already there. Otherwise in the usual browser.
// The window gets a browser profile of its own in the office's folder, so it has nothing to do with your tabs, accounts and extensions.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dataDir } from './paths.mjs';
const onPath = (names, env, exists) =>
  names.flatMap((n) => (env.PATH || '').split(':').map((d) => d && path.posix.join(d, n))).find((f) => f && exists(f));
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
// Pictures, films, sound and plain text only show something. Whatever could run as a program, on any system, isn't here
const SHOWS = /\.(png|jpe?g|gif|webp|bmp|heic|avif|pdf|mp4|m4v|mov|webm|mkv|mp3|wav|ogg|m4a|flac|txt|md|log|csv|json|ya?ml|toml)$/i;
// Code and settings. Only ever opened as text: a program for them could run them
const CODE = /\.(m?[jt]sx?|cjs|py|rb|go|rs|c|h|cc|cpp|hpp|java|kt|swift|php|lua|sql|css|scss|less|html?|svg|xml|vue|sh|bash|zsh|fish|ps1|bat|conf|cfg|cff|ini|env|lock|diff|patch|tex|rst|gitignore|editorconfig)$/i;
const words = (p) => {
  if (path.extname(p) && !CODE.test(p) && !/^\.[\w-]+$/.test(path.basename(p))) return false;
  const b = Buffer.alloc(4096),
    f = fs.openSync(p, 'r');
  try {
    return !b.subarray(0, fs.readSync(f, b, 0, 4096, 0)).includes(0);
  } finally {
    fs.closeSync(f);
  }
};
/** What to start for a link to a file: { cmd, args, folder: only its folder is shown }, or { error }. An agent can print any link, so a click never starts a program. */
export function place(url, { platform = process.platform, host = os.hostname(), editor = textEditor } = {}) {
  const u = URL.canParse(String(url)) ? new URL(url) : null;
  if (u?.protocol !== 'file:') return { error: 'That isn’t a file.' };
  if (u.hostname && u.hostname !== 'localhost' && u.hostname !== host.toLowerCase()) return { error: 'That file is on another computer.' };
  let p, dir, text;
  try {
    u.hostname = '';
    p = fs.realpathSync(fileURLToPath(u)); // where it really leads, so a name can't hide what it is
    const s = fs.statSync(p);
    dir = s.isDirectory();
    text = s.isFile() && !SHOWS.test(p) && words(p);
  } catch {
    return { error: 'That file isn’t there any more.' };
  }
  if (text) {
    if (platform === 'darwin') return { cmd: '/usr/bin/open', args: ['-t', p], folder: false };
    if (platform === 'win32') return { cmd: 'notepad.exe', args: [p], folder: false };
    const e = editor();
    if (e) return { cmd: 'gtk-launch', args: [e, p], folder: false };
  }
  const whole = dir ? platform !== 'darwin' || !path.extname(p) : SHOWS.test(p); // on a Mac, a program is a folder
  if (platform === 'darwin') return { cmd: '/usr/bin/open', args: whole ? [p] : ['-R', p], folder: !whole };
  if (platform === 'win32') return { cmd: 'explorer.exe', args: [whole ? p : path.dirname(p)], folder: !whole };
  return { cmd: 'xdg-open', args: [whole ? p : path.dirname(p)], folder: !whole };
}
/** The program that you use for plain text on Linux, or '' when it can't be found or would run in a terminal that nobody sees. */
function textEditor() {
  const r = spawnSync('xdg-mime', ['query', 'default', 'text/plain'], { encoding: 'utf8', timeout: 3000 }),
    id = String(r.stdout || '').trim();
  if (!/^[\w.-]+\.desktop$/.test(id) || spawnSync('sh', ['-c', 'command -v gtk-launch']).status !== 0) return '';
  const at = [process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local/share'), ...(process.env.XDG_DATA_DIRS || '/usr/local/share:/usr/share').split(':'), '/var/lib/snapd/desktop'].map((d) => path.join(d, 'applications', id)).find((f) => fs.existsSync(f));
  return at && !/^Terminal=true/m.test(fs.readFileSync(at, 'utf8')) ? id : '';
}
/** Opens a file or folder of this computer with the program that you use for it. */
export async function openFile(url) {
  const b = place(url);
  if (b.error) return b;
  return (await run(b)) ? { folder: b.folder } : { error: 'I couldn’t open that.' };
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
