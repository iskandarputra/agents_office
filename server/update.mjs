// Is there a newer version? Every 15 minutes it opens the address of the newest release on GitHub, which forwards to the page of that
// version, and reads only where it leads. That isn't GitHub's API, where 60 requests an hour is all that everybody behind one company
// network gets together. The API is asked once for each new version, for what's new in it.
// The request says nothing about you, your computer or your sessions. It installs nothing; the page offers the file.
const REPO = 'iskandarputra/agents_office',
  API = `https://api.github.com/repos/${REPO}/releases/tags/v`,
  PAGE = `https://github.com/${REPO}/releases`,
  EVERY = 15 * 60e3;
const parts = (v) => /^v?(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(String(v))?.slice(1).map(Number);
/** Whether a is newer than b. Anything that isn't a plain version is not. */
export function newer(a, b) {
  const x = parts(a),
    y = parts(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
/** The file for this kind of installation, or ''. */
export const fileFor = (names, kind, arch = process.arch) =>
  names.find((n) => ({ deb: arch === 'x64' ? /-amd64\.deb$/ : /-arm64\.deb$/, appimage: new RegExp(`-${arch}\\.AppImage$`), mac: arch === 'arm64' ? /-mac-apple\.dmg$/ : /-mac-intel\.dmg$/, win: /-setup\.exe$/ })[kind]?.test(n)) || '';
/** The lines under "New" in the release's text, without its markup. */
export function news(text) {
  const own = /^##\s+New\s*$([\s\S]*?)(?=^##\s|$(?![\s\S]))/m.exec(String(text || '').replace(/\r/g, ''))?.[1] || '';
  return own
    .split('\n')
    .filter((l) => /^[-*]\s/.test(l))
    .map((l) => l.replace(/^[-*]\s+/, '').replace(/\*\*|`/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').slice(0, 220))
    .slice(0, 6);
}
export class Updates {
  /** version: the one that runs. installed(): the one on the disk, which is newer after an update until the office starts again. kind: how it was installed, null when it runs from its folder. on(): whether the user wants this. */
  constructor({ version, kind = null, arch, on = () => true, get = fetch, installed = () => '' } = {}) {
    Object.assign(this, { version, kind, arch, on, get, installed });
    this.found = null;
    this.at = null; // the last answer
    this.tried = 0;
    this.error = false;
  }
  start() {
    if (!this.version) return;
    this.first = setTimeout(() => this.check(), 20e3);
    this.timer = setInterval(() => this.check(), EVERY);
    this.first.unref();
    this.timer.unref();
  }
  end() {
    clearTimeout(this.first);
    clearInterval(this.timer);
  }
  /** asked: somebody clicked, so it also asks when the regular look is off. */
  async check(asked = false, now = Date.now()) {
    if (!this.version || (!asked && !this.on()) || this.busy || now - this.tried < 10e3) return;
    this.busy = true;
    this.tried = now;
    try {
      const r = await this.ask(`${PAGE}/latest`, { method: 'HEAD', redirect: 'manual' }),
        to = r.headers.get('location') || '',
        v = to.startsWith(`${PAGE}/tag/`) && parts(to.slice(PAGE.length + 5))?.join('.');
      if (!v) throw new Error(`${r.status}`);
      // the addresses are made here and not taken from an answer
      if (this.found?.version !== v) this.found = { version: v, page: `${PAGE}/tag/v${v}`, file: '', get: '', news: [] };
      if (newer(v, this.version) && !this.found.read) await this.read(this.found, now);
      this.at = now;
      this.error = false;
    } catch {
      this.error = true; // no network, or GitHub asks to wait. The next look comes anyway
    } finally {
      this.busy = false;
    }
  }
  ask(url, o) {
    return this.get(url, { ...o, headers: { 'user-agent': 'agent-office', ...o?.headers }, signal: AbortSignal.timeout(10e3) });
  }
  /** What's new, and which file is right here. If GitHub asks to wait, the page of the version has to do until an hour later. */
  async read(f, now) {
    if (now - (f.tried || 0) < 3600e3) return;
    f.tried = now;
    try {
      const r = await this.ask(API + f.version, { headers: { accept: 'application/vnd.github+json' } });
      if (!r.ok) return;
      const j = await r.json(),
        names = (Array.isArray(j.assets) ? j.assets : []).map((a) => String(a?.name)).filter((n) => /^[\w.-]{1,100}$/.test(n));
      f.file = fileFor(names, this.kind, this.arch);
      f.get = f.file && `${PAGE}/download/v${f.version}/${f.file}`;
      f.news = news(j.body);
      f.read = true;
    } catch {
      // the page of the version is enough
    }
  }
  report() {
    const { read, tried, ...next } = this.found || {},
      there = this.installed(),
      installed = newer(there, this.version) ? there : '';
    return { version: this.version || '', installed, kind: this.kind, on: this.on(), at: this.at, error: this.error, next: newer(next.version, installed || this.version) ? next : null };
  }
}
