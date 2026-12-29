// Starting with the computer, in the way each system has for it. Without a window: agents show from the first one on, and the
// icon near the clock says when somebody needs you. It takes nothing but one small file or, on Windows, one entry of yours.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { packed } from './runtime.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
  RUN = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run',
  ID = 'io.github.iskandarputra.agent-office',
  xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
  // the rules for Exec in a .desktop file: quoted, with \ " ` $ behind a backslash, twice for the file itself, and % doubled
  quoted = (s) => `"${s.replace(/[\\"`$]/g, '\\$&').replace(/\\/g, '\\\\').replace(/%/g, '%%')}"`;
/** What to write where, or { no: why it can't be }. */
export function entry({ platform = process.platform, env = process.env, home = os.homedir(), root = ROOT, node = process.execPath, kind = packed(root)?.kind || '' } = {}) {
  if (env.AGENT_OFFICE_DIR) return { no: 'This office uses another folder for its files.' };
  const office = [node, path.join(root, 'bin', 'office.mjs'), 'app', '--background'];
  if (platform === 'win32') {
    const exe = path.join(root, '..', 'Agent Office.exe');
    return kind === 'win' ? { value: `"${exe}" --background` } : { no: 'On Windows this needs the installed app.' };
  }
  if (platform === 'darwin') {
    if (root.includes('/AppTranslocation/')) return { no: 'Move Agent Office to your Applications folder first, then open it from there.' };
    return {
      file: path.join(home, 'Library', 'LaunchAgents', `${ID}.plist`),
      text: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${ID}</string>
<key>ProgramArguments</key><array>${office.map((x) => `<string>${xml(x)}</string>`).join('')}</array>
<key>RunAtLoad</key><true/>
</dict></plist>
`,
    };
  }
  const run = kind === 'appimage' && env.APPIMAGE ? [env.APPIMAGE, 'app', '--background'] : office;
  return {
    file: path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'autostart', 'agent-office.desktop'),
    // TryExec: once the office is gone, the entry does nothing
    text: `[Desktop Entry]\nType=Application\nName=Agent Office\nComment=See which AI agent needs you\nTryExec=${run[0]}\nExec=${run.map(quoted).join(' ')}\nTerminal=false\n`,
  };
}
const reg = (...a) => execFileSync('reg.exe', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
/** { on, no }: no says why it can't be switched on. */
export function autostart(e = entry()) {
  if (e.no) return { on: false, no: e.no };
  if (e.file) return { on: fs.existsSync(e.file) };
  try {
    return { on: reg('query', RUN, '/v', 'AgentOffice').includes('AgentOffice') };
  } catch {
    return { on: false };
  }
}
/** Returns why it didn't work, or ''. */
export function setAutostart(on, e = entry()) {
  if (e.no) return e.no;
  try {
    if (!e.file) on ? reg('add', RUN, '/v', 'AgentOffice', '/t', 'REG_SZ', '/d', e.value, '/f') : autostart(e).on && reg('delete', RUN, '/v', 'AgentOffice', '/f');
    else if (on) {
      fs.mkdirSync(path.dirname(e.file), { recursive: true });
      fs.writeFileSync(e.file, e.text);
    } else fs.rmSync(e.file, { force: true });
    return '';
  } catch {
    return 'That couldn’t be saved.';
  }
}
