// The terminal at the bottom: your own shell, or one of your AI tools in a folder you choose. The server runs it (server/terminal.mjs),
// and only for the page with the key. It goes on when it's hidden or the window is closed. Drawn by xterm.js, loaded on first use.
const $ = (i) => document.getElementById(i),
  KEY = 'agent-office.folders';
const FONT = '"MesloLGSDZ Nerd Font"';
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
      wait = setTimeout(() => this.look(f.value), 160);
    };
    f.onkeydown = (e) => {
      const first = $('termd').querySelector('button');
      if (e.key === 'ArrowDown') first?.focus();
      else if (e.key === 'Enter') {
        clearTimeout(wait);
        this.look(f.value).then((exact) => exact || $('termd').querySelector('button')?.click());
      } else return;
      e.preventDefault();
    };
    $('termd').onkeydown = (e) => {
      const to = { ArrowDown: 'nextElementSibling', ArrowUp: 'previousElementSibling' }[e.key];
      if (!to) return;
      e.preventDefault();
      let b = document.activeElement[to];
      while (b && b.tagName !== 'BUTTON') b = b[to];
      (b || (e.key === 'ArrowUp' ? f : null))?.focus();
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
  /** For a new task: the place to choose a folder and say what to do. */
  async task() {
    await this.show();
    this.go('');
    $('termask').focus({ preventScroll: true });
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
      const cwd = this.cwd || '~',
        task = tool ? $('termask').value.trim() : '',
        again = !!tool && $('termag').checked,
        later = $('termlater').checked,
        more = later || $('termcopy').checked || $('termalso').value || $('termthen').value,
        known = this.now.tools.find((t) => t.id === tool),
        // a task with words goes over the board, which sees when it's done. A tool that nobody shows can't be seen there
        board = tool && (more || (task && !again && known?.connected && tool !== 'agy'));
      if (board && again) {
        for (const b of $('termt').children) b.disabled = false;
        return ($('termsaid').textContent = 'Going on with a session doesn’t work together with the other ways to start.');
      }
      const r = board
        ? await this.page.add({ tool, dir: cwd, text: task, start: !later, copy: $('termcopy').checked, also: $('termalso').value, then: $('termthen').value ? [{ tool: $('termthen').value, text: $('termthent').value }] : [] })
        : await this.ask('/open', { tool, cwd, task, again, ...this.space() });
      if (r.term) r.id = r.term;
      for (const b of $('termt').children) b.disabled = false;
      $('termsaid').textContent = r.error || '';
      if (r.ids) {
        for (const x of ['termlater', 'termcopy']) $(x).checked = false;
        for (const x of ['termalso', 'termthen']) $(x).value = '';
        $('termthent').hidden = true;
        $('termmore').open = false;
        if (!r.id) $('termask').value = '';
        if (later) this.hide(), this.page.board();
      }
      if (!r.id) return;
      if (tool) $('termask').value = '';
      $('termag').checked = false;
      if (task) this.waiting = r.id; // until its person walks in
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
    const can = (this.now.tools || []).filter((t) => t.connected && t.id !== 'agy');
    $('termmore').hidden = !can.length;
    for (const [id, none] of [['termalso', 'Nobody'], ['termthen', 'Nobody']]) {
      const was = $(id).value;
      $(id).replaceChildren(new Option(none, ''), ...can.map((t) => new Option(t.name, t.id)));
      $(id).value = can.some((t) => t.id === was) ? was : '';
    }
    $('termthen').onchange = () => ($('termthent').hidden = !$('termthen').value);
    $('termalso').onchange = () => $('termalso').value && ($('termcopy').checked = true);
    if (!this.cwd) this.into(saved()[0] || '~', true);
  }
  /** What the field says: a path, or words to search for. Returns whether it's a folder that is there. */
  async look(text) {
    const t = text.trim(),
      n = (this.asked = (this.asked || 0) + 1);
    if (!t) return this.into(this.cwd || '~', true), true;
    if (/^(~|[\\/]|[a-z]:)/i.test(t)) {
      const r = await this.ask(`/folders?at=${encodeURIComponent(t)}`);
      if (n !== this.asked || r.error) return false;
      if (!r.half) return this.show1(r), true;
      this.rows(r.list, 'No folder there begins like that.');
      return false;
    }
    if (!$('termd').querySelector('button')) this.rows([], 'Searching…');
    const r = await this.ask(`/folders?find=${encodeURIComponent(t)}`);
    if (n !== this.asked || r.error) return false;
    this.rows(r.list, 'No folder with that name in your own files. Click through the folders instead, or type its path.', true);
    return false;
  }
  /** Goes into a folder. It's the chosen one from then on. fresh: the ones used last show too. */
  async into(path, fresh) {
    const n = (this.asked = (this.asked || 0) + 1);
    let r = await this.ask(`/folders?at=${encodeURIComponent(path)}`);
    if (!r.error && r.half && path !== '~') r = await this.ask('/folders?at=~'); // it was moved or deleted
    if (n !== this.asked || r.error) return;
    $('termf').value = '';
    this.show1(r, fresh && saved().filter((x) => x !== r.at));
  }
  show1(r, last) {
    this.cwd = r.at;
    const parts = r.at.split(/[\\/]/),
      sep = r.at.includes('\\') ? '\\' : '/',
      crumbs = [];
    parts.forEach((x, i) => {
      if (!x && i) return;
      const to = parts.slice(0, i + 1).join(sep) + (i === 0 && x !== '~' ? sep : '');
      crumbs.push(el('span', '', i ? '›' : ''), button('', () => this.into(to), x === '~' ? 'Home' : x || 'Computer'));
    });
    if (parts[0] === '~') crumbs.unshift(button('', () => this.into(/^[a-z]:/i.test(r.up) ? r.up : '/'), 'Computer'), el('span', '', '›'));
    $('termc').replaceChildren(...crumbs);
    $('termin').textContent = r.at === '~' ? 'your home folder' : parts.filter(Boolean).at(-1) || 'Computer';
    $('termpath').textContent = r.at;
    this.rows(r.list, 'No folders in here.');
    if (last?.length) $('termd').prepend(el('h3', '', 'Used last'), ...last.map((x) => this.row({ name: x.split(/[\\/]/).pop(), path: x }, true)), el('h3', '', r.at === '~' ? 'Your folders' : 'In this folder'));
  }
  row(x, where) {
    const b = button('', () => this.into(x.path), el('span', '', x.name), el('small', '', where ? x.path.replace(/[\\/][^\\/]*$/, '') || '/' : x.project ? 'Project' : ''));
    b.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.500 6.500h6l2 2h9v10h-17z"/></svg>');
    b.title = x.path;
    return b;
  }
  rows(list, none, where) {
    $('termd').replaceChildren(...(list.length ? list.map((x) => this.row(x, where)) : [el('p', 'soft', none)]));
    $('termd').scrollTop = 0;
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
    // the letters first: xterm measures them once, when it starts
    this.lib ||= Promise.all([import('../vendor/xterm/xterm.mjs'), import('../vendor/xterm/addon-fit.mjs'), document.fonts.load(`700 13px ${FONT}`).catch(() => {})]);
    const [X, F] = await this.lib;
    if (this.views.has(id)) return this.views.get(id);
    const box = el('div', 'tscreen'),
      term = new X.Terminal({
        fontFamily: `${FONT},ui-monospace,"Cascadia Mono","SF Mono",Menlo,Consolas,"DejaVu Sans Mono",monospace`,
        fontWeight: 700, // the one that comes along
        fontWeightBold: 700,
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
    const a = this.waiting && list.find((x) => x.term === this.waiting && !x.parent);
    if (a) {
      const here = this.open && this.at === this.waiting;
      this.waiting = '';
      // the terminal has shown what it had to ask, such as whether you trust the folder. From here on there's a person for it
      if (here)
        setTimeout(() => {
          this.hide();
          this.page.came(a.id);
        }, 600);
    }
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
