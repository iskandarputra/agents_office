// Answering from your phone. The only part of the office that listens on your network, and only while you have it switched on.
// It's a server of its own with a page of its own (site/phone): it shows who needs you, takes your answers and messages,
// stops a session, puts a task on the board without starting it, and can do nothing else. No terminals, no files, no conversations, no settings. Its key is not the page's key, and is only in memory.
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Key, LIMIT } from './control.mjs';
import { certificate } from './cert.mjs';
const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'site'),
  FILES = { '/': ['phone/index.html', 'text/html; charset=utf-8'], '/phone.js': ['phone/phone.js', 'text/javascript; charset=utf-8'], '/font.woff2': ['vendor/font/instrument-sans.woff2', 'font/woff2'], '/js/control.js': ['js/control.js', 'text/javascript; charset=utf-8'], '/js/office.js': ['js/office.js', 'text/javascript; charset=utf-8'], '/js/lines.js': ['js/lines.js', 'text/javascript; charset=utf-8'], '/icon.png': ['phone/icon.png', 'image/png'], '/app.json': ['phone/app.json', 'application/manifest+json'] },
  CALLS = { '/api/open': 'POST', '/api/now': 'GET', '/api/form': 'GET', '/api/answer': 'POST', '/api/say': 'POST', '/api/stop': 'POST', '/api/task': 'POST' },
  HOURS = 12;
const OWN = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/, // private networks, and the range that Tailscale uses
  MADE_UP = /^(docker|br-|veth|virbr|vmnet|vboxnet|lxc|cni|flannel|utun)|vEthernet|VirtualBox|VMware/i;
const networks = () => {
  try {
    return os.networkInterfaces();
  } catch {
    return {}; // a sandbox can refuse to tell. Then there's no page for a phone, and Set up still works
  }
};
/** This computer's addresses in your own networks. Never one that the internet can reach. */
export const addresses = (all = networks()) =>
  Object.entries(all).flatMap(([name, l]) => (MADE_UP.test(name) ? [] : (l || []).filter((x) => !x.internal && (x.family === 'IPv4' || x.family === 4) && OWN.test(x.address)).map((x) => x.address)));
export class Remote {
  /**
   * control: open questions. agents(): what the page shows. say(session, text), stop(session), task({ text, tool, place }): an error in words, or nothing.
   * can(id): whether it can be stopped now. did(id): its last turn in numbers. today(): numbers of the day. form(): tools and projects, by name.
   */
  constructor({ control, agents, say, stop = () => 'That isn’t possible here.', task = stop, can = () => false, did = () => null, today = () => null, form = () => ({ tools: [], places: [] }), find = addresses, changed = () => {} }) {
    Object.assign(this, { control, agents, say, stop, task, can, did, today, form, find, changed });
    this.key = new Key();
    this.server = null;
  }
  /** Returns { error } or { url }: the address with a code that lets one phone in. Asked again, it lets in another instead. */
  async on(want, port = 4318) {
    const l = this.find(),
      ip = l.includes(want) ? want : l[0];
    if (!ip) return { error: 'This computer isn’t in a home or office network right now.' };
    if (this.server && this.ip !== ip) this.off();
    if (!this.server) {
      const s = https.createServer({ ...certificate(ip), minVersion: 'TLSv1.2', requestTimeout: 15e3, headersTimeout: 10e3 }, (q, r) => {
        try {
          this.serve(q, r);
        } catch {
          r.destroy(); // one bad request must not close the office
        }
      });
      s.maxConnections = 24;
      s.on('tlsClientError', () => {}); // the phone's first look at a certificate that it doesn't know
      const listen = (p) => new Promise((a, b) => s.once('error', b).listen(p, ip, () => (s.off('error', b), a())));
      try {
        await listen(port).catch(() => listen(0)); // something else has it
      } catch {
        return { error: 'The office couldn’t open a place for your phone in this network.' };
      }
      s.on('error', () => this.off());
      this.server = s;
      this.ip = ip;
      this.port = s.address().port;
      this.end = setTimeout(() => this.off(), HOURS * 3600e3);
      this.end.unref();
    }
    this.key.renew();
    this.paired = false;
    this.changed();
    return { url: `https://${ip}:${this.port}/#${this.key.once(Date.now(), 5 * 60e3)}` };
  }
  off() {
    const s = this.server;
    this.server = null;
    this.key.renew();
    this.paired = false;
    clearTimeout(this.end);
    s?.close();
    s?.closeAllConnections?.();
    if (s) this.changed();
  }
  view() {
    return { on: !!this.server, paired: !!this.paired, at: this.server ? `${this.ip}:${this.port}` : '', networks: this.find(), hours: HOURS };
  }
  /** What the phone sees. Never a folder's path. Only sessions of this computer: the others can't be answered. */
  now() {
    const l = this.agents(),
      { asks, open } = this.control.view(),
      name = (id) => l.find((a) => a.id === id)?.name || 'A session';
    return {
      time: Date.now(),
      today: this.today(),
      asks: asks.map((a) => ({ id: a.id, name: name(a.agent), session: a.session, tool: a.tool, input: a.input, at: a.at })),
      agents: l
        .filter((a) => !a.parent && !a.computer)
        .map((a) => ({ id: a.id, name: a.name, state: a.state, since: a.since, text: a.text, stop: this.can(a.id), did: ['idle', 'failed'].includes(a.state) ? this.did(a.id) : null, write: open.includes(a.id) || (!!a.term && !a.need && ['idle', 'failed'].includes(a.state)) })),
    };
  }
  serve(q, r) {
    const send = (code, body, type = 'application/json') => {
      r.writeHead(code, {
        'content-type': type,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
        'x-frame-options': 'DENY',
        'cross-origin-resource-policy': 'same-origin',
        'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; font-src 'self'; img-src 'self' data:; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      });
      r.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
    };
    const no = (code, error) => (q.resume(), send(code, { error }));
    if (q.headers.host !== `${this.ip}:${this.port}`) return no(403, 'Not this address');
    const at = q.url.split('?')[0],
      file = Object.hasOwn(FILES, at) && FILES[at];
    if (q.method === 'GET' && file) return send(200, fs.readFileSync(path.join(SITE, file[0])), file[1]);
    if (!Object.hasOwn(CALLS, at)) return no(404, 'Not found');
    const from = q.headers['sec-fetch-site'];
    if (from && from !== 'same-origin') return no(403, 'Not allowed from another site');
    if (at !== '/api/open' && !this.key.ok(q.headers['x-office-key'])) return no(401, 'This phone isn’t connected any more. Scan the code on your computer again.');
    if (CALLS[at] === 'GET') return q.method === 'GET' ? send(200, at === '/api/now' ? this.now() : this.form()) : no(405, 'Read only');
    if (q.method !== 'POST' || !/^application\/json\b/.test(q.headers['content-type'] || '')) return no(405, 'Post only');
    let b = '';
    q.setEncoding('utf8');
    q.on('data', (d) => (b.length <= LIMIT.say * 4 ? (b += d) : 0));
    q.on('end', async () => {
      let j;
      try {
        j = JSON.parse(b);
      } catch {
        return send(400, { error: 'Not JSON' });
      }
      if (!j || typeof j !== 'object') return send(400, { error: 'Not JSON' });
      if (at === '/api/open') {
        const was = this.key.key,
          key = this.key.trade(j.code);
        this.paired = !!key || (this.paired && was === this.key.key); // a second use of the code takes the key from the first
        this.changed();
        return send(key ? 200 : 410, key ? { key } : { error: 'This code was used before or is too old. Make a new one on your computer.' });
      }
      try {
        const id = String(j.session || ''),
          e = at === '/api/answer' ? this.control.answer(j) : at === '/api/say' ? await this.say(id, j.text) : at === '/api/stop' ? await this.stop(id) : await this.task(j);
        send(e ? 409 : 200, e ? { error: e } : {});
      } catch {
        send(500, { error: 'That didn’t work.' });
      }
    });
  }
}
