// Radio: plays one station's stream. The page may only load from the office itself, so the sound comes through here. It asks the
// address that you chose and nothing else, and says nothing about you or your sessions. The station sees your internet address.
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
const LIST = /mpegurl|scpls/i,
  SOUND = /^(audio\/|application\/ogg)/i,
  WAIT = 10e3;
const web = (s) => {
  const u = URL.canParse(String(s)) ? new URL(s) : null;
  return u && /^https?:$/.test(u.protocol) ? u.href : '';
};
export class Radio {
  constructor({ get = fetch } = {}) {
    this.get = get;
    this.now = null; // { id, url, type, body, stop }
  }
  /** Returns { body, type, stop } or { error }. */
  async reach(url, again = true) {
    const stop = new AbortController(),
      late = setTimeout(() => stop.abort(), WAIT);
    try {
      const r = await this.get(url, { headers: { 'user-agent': 'agent-office' }, signal: stop.signal }),
        type = (r.headers.get('content-type') || '').split(';')[0].trim();
      if (!r.ok || !r.body) throw 0;
      if (LIST.test(type) || (!SOUND.test(type) && /\.(m3u|pls)$/i.test(new URL(url).pathname))) {
        let text = '';
        for await (const d of r.body) if ((text += Buffer.from(d).toString('utf8')).length > 65536) break;
        stop.abort();
        if (/#EXT-X-/.test(text)) return { error: 'This kind of address (HLS) can’t be played here. Look for one that ends in .mp3, .aac or .ogg.' };
        const to = web(/https?:\/\/[^\s"<>]+/i.exec(text)?.[0]);
        return again && to ? this.reach(to, false) : { error: 'There’s no station in that list.' };
      }
      if (!SOUND.test(type)) {
        stop.abort();
        return { error: 'That’s a web page, not a stream. Look for the address of the sound itself.' };
      }
      return { body: r.body, type: type.replace(/aacp$/i, 'aac'), stop };
    } catch {
      stop.abort();
      return { error: 'That station doesn’t answer. Try again later, or check the address.' };
    } finally {
      clearTimeout(late);
    }
  }
  /** Returns { id } to play, or { error }. */
  async tune(address) {
    const url = web(address),
      n = (this.asked = (this.asked || 0) + 1);
    this.off();
    if (!url) return { error: 'An address starts with https:// or http://.' };
    const x = await this.reach(url);
    if (x.error) return x;
    if (n !== this.asked) return x.stop.abort(), { error: 'Another station was chosen.' };
    const now = (this.now = { id: crypto.randomBytes(16).toString('hex'), url, ...x });
    // nobody came to listen
    now.late = setTimeout(() => now.body && this.now === now && this.off(), WAIT);
    now.late.unref();
    return { id: now.id };
  }
  /** The sound, for whoever has the id. A browser may ask again when it was paused. */
  async pipe(id, r) {
    const t = this.now;
    if (!t || t.id !== id) return r.writeHead(404).end();
    let x = t.body ? { body: t.body, type: t.type, stop: t.stop } : null;
    t.body = null;
    clearTimeout(t.late);
    if (!x) {
      t.stop.abort();
      x = await this.reach(t.url);
      if (x.error || this.now !== t) return x.stop?.abort(), r.writeHead(502).end();
      t.stop = x.stop;
    }
    r.writeHead(200, { 'content-type': x.type, 'cache-control': 'no-store' });
    const s = Readable.fromWeb(x.body);
    s.on('error', () => r.destroy());
    r.on('close', () => x.stop.abort());
    s.pipe(r);
  }
  off() {
    clearTimeout(this.now?.late);
    this.now?.stop.abort();
    this.now = null;
  }
}
