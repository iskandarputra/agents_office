// The page that a plugin gets. The plugin itself runs in a worker: without a page, windows, WebRTC or, by the policy of this page,
// any connection. It answers with blocks of text, and only what is made of them here can show. See server/plugins.mjs.
(() => {
  const root = document.getElementById('root'),
    str = (x) => (typeof x === 'string' || typeof x === 'number' ? String(x).slice(0, 500) : ''),
    el = (t, x) => {
      const e = document.createElement(t);
      e.textContent = str(x);
      return e;
    },
    bad = (m) => root.replaceChildren(el('p', `This plugin has a mistake: ${str(m)}`));
  /** { title }, { text }, { value, label }, { list: [{ title, text, need }] } or { bar: 0 to 1, label } */
  const block = (b) => {
    if (typeof b === 'string') return el('p', b);
    if (!b || typeof b !== 'object') return '';
    if (Array.isArray(b.list)) {
      const u = document.createElement('ul');
      for (const x of b.list.slice(0, 100)) {
        const l = document.createElement('li');
        l.append(el('b', x?.title), el('small', x?.text));
        l.className = x?.need === true ? 'need' : '';
        u.append(l);
      }
      return u;
    }
    if (typeof b.bar === 'number') {
      const d = document.createElement('div'),
        p = document.createElement('progress');
      p.max = 1;
      p.value = Math.min(1, Math.max(0, b.bar || 0));
      p.setAttribute('aria-label', str(b.label));
      d.append(el('small', b.label), p);
      return d;
    }
    if (b.value !== undefined) {
      const d = document.createElement('div');
      d.className = 'value';
      d.append(el('b', b.value), el('small', b.label));
      return d;
    }
    return el(b.title !== undefined ? 'h2' : 'p', b.title ?? b.text);
  };
  const start = `const office = (() => { let f = null, last = null; const show = (x) => postMessage(x), call = () => { if (f && last) { const r = f(last); if (r !== undefined) show(r); } }; addEventListener('message', (e) => { last = e.data; call(); }); return Object.freeze({ show, on: (g) => { f = g; call(); }, again: call }); })();\n`;
  let w;
  try {
    w = new Worker(URL.createObjectURL(new Blob([start, JSON.parse(document.getElementById('code').textContent)], { type: 'text/javascript' })));
  } catch (e) {
    return bad(e.message);
  }
  let next = null;
  w.onmessage = (e) => {
    if (!next) requestAnimationFrame(() => (root.replaceChildren(...(Array.isArray(next) ? next : [next]).slice(0, 100).map(block)), (next = null)));
    next = e.data ?? '';
  };
  w.onerror = (e) => bad(e.message);
  addEventListener('message', (e) => e.source === parent && Array.isArray(e.data?.agents) && w.postMessage(e.data));
  parent.postMessage('ready', '*');
})();
