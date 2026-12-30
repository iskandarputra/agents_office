// The screen lock. Off until you set a password. While it's locked, the office program itself answers a page nothing but this:
// taking the lock screen off the page doesn't open anything. Sessions, terminals and tasks go on.
// It keeps people away from an office you left open. It can't keep out somebody who can use your files or a terminal of your computer.
import crypto from 'node:crypto';
import fs from 'node:fs';
export const MINUTES = [0, 1, 2, 5, 10, 15, 30, 60]; // 0: only by hand
export const LEAST = 4;
const MOST = 200,
  TRIES = 5, // wrong ones before you have to wait
  COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 2 ** 26 };
const FRESH = { minutes: 10, start: true, count: true, hint: '' },
  WRONG = 'That isn’t the password.';
const mash = (text, salt) => new Promise((ok, no) => crypto.scrypt(text.normalize('NFC'), Buffer.from(salt, 'hex'), 32, COST, (e, k) => (e ? no(e) : ok(k))));
const options = (x, was = FRESH) => ({
  minutes: MINUTES.includes(x?.minutes) ? x.minutes : was.minutes,
  start: typeof x?.start === 'boolean' ? x.start : was.start,
  count: typeof x?.count === 'boolean' ? x.count : was.count,
  hint: typeof x?.hint === 'string' ? x.hint.trim().slice(0, 100) : was.hint,
});
export class Lock {
  /** changed(): it was locked, opened, switched on or off. need(): how many sessions wait for you. */
  constructor({ file = null, changed = () => {}, need = () => 0, now = Date.now } = {}) {
    Object.assign(this, { file, changed, need, now });
    this.set = { ...FRESH };
    this.pass = null; // { salt, hash }
    this.broken = false; // the file is there and says nothing: better locked than open
    this.locked = false;
    this.wrong = 0;
    this.until = 0;
    this.seen = now();
    if (!file) return;
    let raw;
    try {
      raw = fs.readFileSync(file, 'utf8');
    } catch (e) {
      if (e.code === 'ENOENT') return;
    }
    try {
      const j = JSON.parse(raw);
      if (!/^[0-9a-f]{32}$/.test(j.salt) || !/^[0-9a-f]{64}$/.test(j.hash)) throw 0;
      this.pass = { salt: j.salt, hash: j.hash };
      this.set = options(j);
      this.locked = this.set.start || j.locked === true;
    } catch {
      this.broken = this.locked = true;
    }
  }
  get on() {
    return !!this.pass || this.broken;
  }
  save() {
    if (!this.file) return;
    if (!this.pass) return fs.rmSync(this.file, { force: true });
    const t = `${this.file}.${process.pid}`;
    fs.writeFileSync(t, JSON.stringify({ ...this.pass, ...this.set, locked: this.locked }, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(t, this.file);
  }
  /** For every page. Locked, it says only what the lock screen shows. */
  view() {
    const wait = Math.max(0, Math.ceil((this.until - this.now()) / 1000));
    if (!this.locked) {
      const left = this.pass && this.set.minutes ? Math.max(0, Math.ceil((this.seen + this.set.minutes * 60e3 - this.now()) / 1000)) : null; // seconds until it locks
      return { on: this.on, locked: false, ...this.set, wait, left };
    }
    return { on: true, locked: true, need: this.set.count ? this.need() : 0, hint: this.set.hint, wait, broken: this.broken };
  }
  /** Whether it's locked now. Asked before each answer, so that a computer that has slept is locked when it wakes up. */
  check() {
    if (!this.locked && this.pass && this.set.minutes && this.now() - this.seen >= this.set.minutes * 60e3) this.shut();
    return this.locked;
  }
  /** Somebody uses a page. */
  here() {
    if (!this.check()) this.seen = this.now();
    return {};
  }
  shut() {
    if (!this.on) return { error: 'Set a password first.' };
    if (!this.locked) {
      this.locked = true;
      this.save();
      this.changed();
    }
    return {};
  }
  /** null when it's right, otherwise what to say. Wrong ones cost time: five, then half a minute, then longer. */
  async test(text) {
    if (this.broken) return 'The file with the password can’t be read. Reset the lock, as described below.';
    if (typeof text !== 'string' || !text || text.length > MOST) return WRONG;
    const wait = Math.ceil((this.until - this.now()) / 1000);
    if (wait > 0) return `Too many wrong passwords. Try again in ${wait} seconds.`;
    // counted before it's known, so that many at once don't get more tries
    if (++this.wrong % TRIES === 0) this.until = this.now() + Math.min(300, 30 * 2 ** (this.wrong / TRIES - 1)) * 1000;
    const p = this.pass,
      k = p && (await mash(text, p.salt));
    if (!p || p !== this.pass || !crypto.timingSafeEqual(k, Buffer.from(p.hash, 'hex'))) return WRONG;
    this.wrong = this.until = 0;
    return null;
  }
  async open(text) {
    if (!this.locked) return this.view();
    const no = await this.test(text);
    if (no) return { error: no, wait: this.view().wait };
    this.locked = false;
    this.seen = this.now();
    this.save();
    this.changed();
    return this.view();
  }
  /** Settings. A new password, and switching it off, need the one from before. */
  async change(j) {
    const off = j.on === false,
      fresh = j.password !== undefined;
    if (!off && !fresh && !this.on) return { error: 'Set a password first.' };
    if (fresh && !off) {
      if (typeof j.password !== 'string' || j.password.length < LEAST) return { error: `Use at least ${LEAST} letters or numbers.` };
      if (j.password.length > MOST) return { error: 'That is too long.' };
    }
    if (this.on && (off || fresh)) {
      const no = await this.test(j.current);
      if (no) return { error: no };
    }
    const set = options(j, this.set),
      same = (a, b) => a.toLowerCase().includes(b.toLowerCase());
    if (fresh && !off && same(set.hint, j.password)) return { error: 'The reminder contains the password. Everybody who sees the lock screen can read it.' };
    if (!fresh && !off && set.hint && set.hint !== this.set.hint && crypto.timingSafeEqual(await mash(set.hint, this.pass.salt), Buffer.from(this.pass.hash, 'hex')))
      return { error: 'That is the password. Everybody who sees the lock screen can read the reminder.' };
    if (off) this.clear();
    else {
      if (fresh) {
        const salt = crypto.randomBytes(16).toString('hex');
        this.pass = { salt, hash: (await mash(j.password, salt)).toString('hex') };
      }
      this.set = set;
      this.seen = this.now();
      this.save();
    }
    this.changed();
    return this.view();
  }
  clear() {
    this.pass = null;
    this.broken = this.locked = false;
    this.wrong = this.until = 0;
    this.set = { ...FRESH };
    this.save();
  }
  /** For somebody who has forgotten the password: the command "lock reset". */
  reset() {
    const was = this.on;
    this.clear();
    if (this.file) fs.rmSync(this.file, { force: true });
    this.changed();
    return { was };
  }
}
