// The terminal's settings file, terminal.conf in the office's own folder, and what can be taken over from Ghostty. It's only about looks:
// site/js/termlook.js knows every line that counts, and none of them starts a program or types a text. The page gets the cleaned
// values and the names of lines that can't be used, never the text of a file.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cleanLook, parseLook, writeLook } from '../site/js/termlook.js';
import { short } from './paths.mjs';
const MOST = 65536;
/** The text of a small, real file, or null. */
const read = (f) => {
  try {
    const s = fs.statSync(f);
    return s.isFile() && s.size <= MOST ? fs.readFileSync(f, 'utf8') : null;
  } catch {
    return null;
  }
};
/** Where Ghostty keeps its settings, and where its themes are. */
export function ghosttyPlaces(env = process.env, home = os.homedir(), system = process.platform) {
  const own = path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'ghostty'),
    dirs = [own, ...(system === 'darwin' ? [path.join(home, 'Library', 'Application Support', 'com.mitchellh.ghostty')] : [])];
  return {
    files: dirs.flatMap((d) => ['config', 'config.ghostty'].map((f) => path.join(d, f))),
    themes: [
      path.join(own, 'themes'),
      ...(system === 'darwin' ? ['/Applications/Ghostty.app/Contents/Resources/ghostty/themes'] : [path.join(home, '.local', 'share', 'ghostty', 'themes'), '/usr/share/ghostty/themes', '/usr/local/share/ghostty/themes']),
    ],
    points: system === 'darwin' ? 1 : 4 / 3, // a point on a Mac is one of our pixels, elsewhere there are 96 pixels to 72 points
  };
}
export class TermConf {
  constructor({ file = null, places = ghosttyPlaces() } = {}) {
    Object.assign(this, { file, places });
    this.mark = null;
  }
  /** A look from the text of a file, with the colours of a Ghostty theme if it names one. */
  look(text, o) {
    const { look, left, theme } = parseLook(text, o);
    if (!theme) return { look, left };
    // one for light and one for dark: the terminal has only one look, so the dark one
    const name = (/(?:^|,)\s*dark:([^,]+)/.exec(theme)?.[1] || theme).trim(),
      t = /^[^/\\]{1,100}$/.test(name) && !/^\.+$/.test(name) ? this.places.themes.map((d) => read(path.join(d, name))).find((x) => x !== null) : null;
    if (typeof t !== 'string') return { look, left: [...left, 'theme'] };
    return { look: { ...look, colours: { ...parseLook(t).look.colours, ...look.colours } }, left };
  }
  /** For the page. look: what the file decides, null without a file. */
  view() {
    this.mark = null; // a page knows this now, so the next look has to say what is there then, even if it was the same before
    const text = this.file && read(this.file),
      there = !!this.file && fs.existsSync(this.file);
    return {
      path: this.file ? short(this.file) : '',
      ...(typeof text === 'string' ? this.look(text) : { look: null, left: [] }),
      bad: there && typeof text !== 'string',
      ghostty: this.places.files.some((f) => fs.existsSync(f)),
    };
  }
  /** What the page should know when the file has changed since the last look, otherwise null. */
  changed() {
    let m = '';
    try {
      const s = fs.statSync(this.file);
      m = `${s.mtimeMs} ${s.size} ${s.ino}`;
    } catch {
      // no file
    }
    const now = this.mark !== m ? this.view() : null;
    this.mark = m;
    return now;
  }
  /** Reads Ghostty's own settings. It changes nothing there, and nothing here either: the page takes over what it gets. */
  ghostty() {
    const l = this.places.files.map(read).filter((x) => x !== null);
    if (!l.length) return { error: 'I found no Ghostty settings on this computer.' };
    return this.look(l.join('\n'), { points: this.places.points });
  }
  /** Puts a look into the file. Never over one that is there. */
  make(look) {
    if (!this.file) return { error: 'This office has no folder for it.' };
    try {
      fs.writeFileSync(this.file, writeLook(cleanLook(look)), { flag: 'wx', mode: 0o600 });
    } catch (e) {
      return { error: e.code === 'EEXIST' ? 'There is a file already. Change it there, or delete it first.' : `The file couldn’t be written: ${e.code || e.message}` };
    }
    return this.view();
  }
}
