// The terminal at the bottom: your own shell, or one of your AI tools in a folder you choose. The server runs it (server/terminal.mjs),
// and only for the page with the key. It goes on when it's hidden or the window is closed. Drawn by xterm.js, loaded on first use.
const $ = (i) => document.getElementById(i),
  KEY = 'agent-office.folders';
const el = (t, c, ...x) => {
  const e = document.createElement(t);
  if (c) e.className = c;
  e.append(...x.filter((y) => y || y === 0));
  return e;
};
const button = (c, fn, ...x) => {
  const b = el('button', c, ...x);
  b.type = 'button';
  b.onclick = fn;
  return b;
};
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** The folders used last, the newest first. They stay in this browser. */
export const recent = (l, add) => [add, ...l.filter((x) => typeof x === 'string' && x !== add)].filter(Boolean).slice(0, 5);
const saved = () => {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(l) ? l.filter((x) => typeof x === 'string').slice(0, 5) : [];
  } catch {
    return [];
  }
};
export class Terminal {
  /** page: what main.js lends: { key(), opening(), say, find(term): the person who works in that terminal } */
  constructor(page) {
    this.page = page;
    this.list = [];
    this.at = ''; // the one in front, '' for a new one
    this.views = new Map(); // id: { term, fit, box }
    this.needs = new Set();
    this.queue = Promise.resolve();
    this.text = new Map();
    const box = $('term');
    $('termb').onclick = () => (box.hidden ? this.show() : this.hide());
    $('termx').onclick = () => this.hide();
    $('termbig').onclick = () => {
      const on = box.classList.toggle('big');
      $('termbig').setAttribute('aria-pressed', on);
      $('termbig').textContent = on ? 'Smaller' : 'Larger';
      this.fit();
      this.views.get(this.at)?.term.focus();
    };
    $('termend').onclick = () => this.end();
    $('termnew').onclick = () => this.go('');
    // what you type here is not for the office: no walking, no shortcuts
    for (const e of ['keydown', 'keyup']) box.addEventListener(e, (x) => x.stopPropagation());
    const f = $('termf');
    let wait = 0;
    f.oninput = () => {
      clearTimeout(wait);
      wait = setTimeout(async () => {
        const r = await this.ask(`/folders?at=${encodeURIComponent(f.value)}`);
        if (Array.isArray(r)) $('termfl').replaceChildren(...r.map((x) => Object.assign(document.createElement('option'), { value: x })));
      }, 120);
    };
    new ResizeObserver(() => this.fit()).observe($('termv'));
  }
  get open() {
    return !$('term').hidden;
  }
  async ask(path = '', body) {
    try {
      const r = await fetch(`api/terminal${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { 'x-office-key': this.page.key() || '', ...(body ? { 'content-type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
        cache: 'no-store',
      });
      return await r.json();
    } catch {
      return { error: 'The office program isn’t running. Open the office again.' };
    }
  }
  /** id: a terminal to bring to the front. */
  async show(id) {
    $('term').hidden = false;
    $('termb').setAttribute('aria-expanded', true);
    document.body.classList.add('terming');
    await this.page.opening();
    this.now = await this.ask();
    const no = this.now.error || (!this.now.on && 'Terminals are switched off. You can switch them on in Settings, Set up.') || this.now.missing || '';
    $('termno').textContent = no;
    $('termno').hidden = !no;
    $('termgo').hidden = !!no;
    if (this.now.error) return this.draw();
    this.list = this.now.list;
    if (!this.stream) this.watch();
    this.start();
    this.go(id || (this.list.some((t) => t.id === this.at) ? this.at : this.list.at(-1)?.id || ''));
  }
  hide() {
    $('term').hidden = true;
    $('termb').setAttribute('aria-expanded', false);
    document.body.classList.remove('terming');
    $('termb').focus({ preventScroll: true });
  }
  /** What can be started. */
  start() {
    const go = (tool) => async () => {
      for (const b of $('termt').children) b.disabled = true;
      const cwd = $('termf').value.trim() || '~',
        r = await this.ask('/open', { tool, cwd, ...this.space() });
      for (const b of $('termt').children) b.disabled = false;
      $('termsaid').textContent = r.error || '';
      if (!r.id) return;
      try {
        localStorage.setItem(KEY, JSON.stringify(recent(saved(), cwd)));
      } catch {
        // then it isn't remembered
      }
      this.go(r.id);
    };
    $('termt').replaceChildren(
      ...(this.now.tools || []).map((t) => button('', go(t.id), el('b', '', t.name), el('small', '', t.connected ? 'Shows in the office' : 'Works, but nobody shows it. Connect it in Settings'))),
      button('', go(''), el('b', '', 'Just a terminal'), el('small', '', 'Your own shell')),
    );
    const l = saved();
    if (!$('termf').value) $('termf').value = l[0] || '~';
    $('termr').hidden = l.length < 2;
    $('termr').replaceChildren(...l.map((x) => button('', () => ($('termf').value = x), x)));
  }
  /** The terminals of this office, as they come. One connection for all of them. */
  async watch() {
    this.stream = true;
    try {
      const r = await fetch('api/terminal/stream', { headers: { 'x-office-key': this.page.key() || '' }, cache: 'no-store' });
      if (!r.ok) throw 0;
      const from = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let rest = '';
      for (;;) {
        const { done, value } = await from.read();
        if (done) break;
        const l = (rest + value).split('\n\n');
        rest = l.pop();
        for (const m of l) if (m.startsWith('data: ')) await this.take(JSON.parse(m.slice(6)));
      }
    } catch {
      // below
    }
    this.stream = false;
    if (!this.open) return;
    setTimeout(async () => {
      if (this.stream || !this.open) return;
      const r = await this.ask();
      if (r.error) {
        this.list = [];
        $('termno').textContent = r.error;
        $('termno').hidden = false;
        $('termgo').hidden = true;
        this.go('');
      }
      this.watch();
    }, 1500);
  }
  async take(m) {
    if (m.list) {
      this.list = m.list;
      for (const [id, v] of this.views)
        if (!m.list.some((t) => t.id === id)) {
          v.term.dispose();
          v.box.remove();
          this.views.delete(id);
        }
      if (this.at && !m.list.some((t) => t.id === this.at)) this.go(m.list.at(-1)?.id || '');
      else this.draw();
      return;
    }
    const v = await this.view(m.id);
    if (!m.first) return v.term.write(bytes(m.d));
    // what was shown before. Questions that programs asked the terminal then must not be answered again
    v.still = true;
    v.term.reset();
    v.term.write(bytes(m.d), () => {
      v.still = false;
      this.fit(true);
    });
  }
  /** The screen of one terminal, made when it's first needed. */
  async view(id) {
    if (this.views.has(id)) return this.views.get(id);
    this.lib ||= Promise.all([import('../vendor/xterm/xterm.mjs'), import('../vendor/xterm/addon-fit.mjs')]);
    const [X, F] = await this.lib;
    if (this.views.has(id)) return this.views.get(id);
    const box = el('div', 'tscreen'),
      term = new X.Terminal({
        fontFamily: 'ui-monospace,"Cascadia Mono","SF Mono",Menlo,Consolas,"DejaVu Sans Mono",monospace',
        fontSize: 13,
        lineHeight: 1.15,
        scrollback: 5000,
        cursorBlink: !matchMedia('(prefers-reduced-motion:reduce)').matches,
        theme: { background: '#14181a', foreground: '#e6eaea', cursor: '#e6eaea', selectionBackground: '#3d5a66' },
      }),
      fit = new F.FitAddon(),
      v = { term, fit, box, still: false };
    this.views.set(id, v);
    box.hidden = id !== this.at;
    $('termv').append(box);
    term.loadAddon(fit);
    term.open(box);
    term.onData((d) => v.still || this.write(id, d));
    term.onBinary((d) => v.still || this.write(id, d));
    term.onResize(({ cols, rows }) => this.ask('/size', { id, cols, rows }));
    term.attachCustomKeyEventHandler((e) => {
      const cmd = (e.ctrlKey || e.metaKey) && !e.altKey,
        k = e.key.toLowerCase();
      if (cmd && k === 'c' && (e.shiftKey || term.hasSelection())) {
        if (e.type === 'keydown' && term.hasSelection()) {
          navigator.clipboard?.writeText(term.getSelection()).catch(() => this.page.say("The browser didn't allow copying."));
          term.clearSelection();
        }
        e.preventDefault();
        return false;
      }
      if (cmd && k === 'v') return false; // the browser pastes
      return true;
    });
    // a picture can't be typed, but tools such as Claude Code fetch it themselves when they get Ctrl+V
    box.addEventListener(
      'paste',
      (e) => {
        if (e.clipboardData && !e.clipboardData.getData('text') && e.clipboardData.files.length) {
          e.preventDefault();
          e.stopPropagation();
          this.write(id, '\x16');
        }
      },
      true,
    );
    return v;
  }
  /** Keys go out one after the other, however long each takes. */
  write(id, d) {
    const had = this.text.has(id);
    this.text.set(id, (this.text.get(id) || '') + d);
    if (had) return;
    this.queue = this.queue.then(async () => {
      const all = this.text.get(id);
      this.text.delete(id);
      for (let i = 0; i < all.length; i += 1e5) {
        const r = await this.ask('/write', { id, text: all.slice(i, i + 1e5) });
        if (r.error) return this.page.say(r.error);
      }
    });
  }
  space() {
    const v = $('termv');
    return { cols: Math.max(20, Math.floor((v.clientWidth - 24) / 7.85)), rows: Math.max(5, Math.floor((v.clientHeight - 16) / 17)) };
  }
  /** again: it was drawn for another size, so whatever runs in it should draw itself afresh. */
  fit(again) {
    const v = this.views.get(this.at);
    if (!v || !this.open || v.box.hidden) return;
    const { cols, rows } = v.term;
    v.fit.fit();
    if (again && v.term.cols === cols && v.term.rows === rows && rows > 6) {
      this.ask('/size', { id: this.at, cols, rows: rows - 1 }).then(() => this.ask('/size', { id: this.at, cols: v.term.cols, rows: v.term.rows }));
    }
  }
  async go(id) {
    this.at = id;
    this.sure = false;
    this.draw();
    if (!id) return;
    const v = await this.view(id);
    if (this.at !== id) return;
    for (const [k, x] of this.views) x.box.hidden = k !== id;
    this.fit();
    v.term.focus();
  }
  async end() {
    const t = this.list.find((x) => x.id === this.at);
    if (!t) return;
    if (!t.over && !this.sure) {
      this.sure = true;
      $('termend').textContent = 'End what runs here?';
      return setTimeout(() => {
        this.sure = false;
        this.draw();
      }, 4000);
    }
    await this.ask('/close', { id: t.id });
  }
  /** The feed: who works in which terminal, and who needs you. */
  agents(list) {
    const n = new Set(list.filter((a) => a.term && a.state === 'need').map((a) => a.term));
    if (n.size === this.needs.size && [...n].every((x) => this.needs.has(x))) return;
    this.needs = n;
    if (this.open) this.draw();
  }
  draw() {
    const t = this.list.find((x) => x.id === this.at);
    $('termtabs').replaceChildren(
      ...this.list.map((x) => {
        const b = button(this.needs.has(x.id) ? 'need' : '', () => this.go(x.id), el('b', '', x.name), ` ${x.folder}`);
        b.setAttribute('aria-pressed', x.id === this.at);
        if (this.needs.has(x.id)) b.append(el('span', 'sr', ', needs you'));
        if (x.over) b.append(el('small', '', x.over.code ? 'ended with an error' : 'ended'));
        return b;
      }),
    );
    $('termnew').setAttribute('aria-pressed', !t);
    $('termn').hidden = !!t;
    $('termv').hidden = !t;
    $('termend').hidden = !t;
    if (!this.sure) $('termend').textContent = t?.over ? 'Close it' : 'End';
  }
}
