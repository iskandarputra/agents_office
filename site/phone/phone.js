// The page on your phone (server/remote.mjs): who needs you, the whole question, and your answer. It asks every 3 seconds while it shows.
import { request } from './js/control.js';
import { lines } from './js/lines.js';
const $ = (i) => document.getElementById(i),
  KEY = 'agent-office.phone',
  OWN = 'agent-office.phone.says',
  SAYS = ['Continue', 'Run the tests', 'Explain what you did', 'Commit this'];
const el = (t, c, ...x) => {
  const e = document.createElement(t);
  if (c) e.className = c;
  e.append(...x.filter((y) => y || y === 0));
  return e;
};
const button = (text, fn, main) => {
  const b = el('button', main ? 'main' : '', text);
  b.type = 'button';
  b.onclick = fn;
  return b;
};
// kept while the phone page is on, so that you can close the tab and come back. The office makes a new key each time you switch it on
let key = localStorage.getItem(KEY) || '',
  rows = new Map(),
  shown = new Map(),
  over = false;
const STATE = { need: 'Needs you', work: 'Working', think: 'Thinking', idle: 'Finished, waiting for you', failed: 'Stopped by an error', quiet: 'Quiet' };
async function ask(what, body) {
  try {
    const r = await fetch(`api/${what}`, { method: body ? 'POST' : 'GET', headers: { 'x-office-key': key, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), cache: 'no-store' }),
      j = await r.json();
    if (r.status === 401 || r.status === 410) over = true;
    if (what === 'now') paint(r.ok ? j : null);
    return r.ok ? j : { error: j.error || 'That didn’t work.' };
  } catch {
    if (what === 'now') paint(null);
    return { error: 'Your computer can’t be reached. Is it on, in the same network, and is the phone page still switched on?', away: true };
  }
}
/** Everything around the cards: whether the computer answers, how long each has been like this, and the number in the tab. */
let asked = 0;
function paint(r) {
  document.body.className = over ? 'new' : r ? 'on' : 'away';
  $('live').textContent = r ? 'Connected' : 'Not connected';
  if (!r) return;
  day(r.today, r.time);
  const ago = (t) => {
    const s = Math.max(0, r.time - t) / 1000;
    return !t || s < 45 ? '' : s < 3570 ? `${Math.max(1, Math.round(s / 60))} min` : `${Math.round(s / 3600)} h`;
  };
  // the cards of this answer are made right after this
  setTimeout(() => {
    for (const [l, m] of [[r.asks.map((a) => [a.id, a.at]), shown], [r.agents.map((a) => [a.id, a.since]), rows]])
      for (const [id, t] of l) {
        const e = (m.get(id)?.box || m.get(id))?.querySelector('time');
        if (e) e.textContent = ago(t);
      }
    for (const g of GROUPS) $(g).hidden = !$(g).lastElementChild.childElementCount;
  });
  document.title = r.asks.length ? `(${r.asks.length}) Agent office` : 'Agent office';
  if (r.asks.length > asked) navigator.vibrate?.(60);
  asked = r.asks.length;
}
const GROUPS = ['gneed', 'gwork', 'gdone', 'gquiet'],
  group = (x) => ({ need: 'gneed', work: 'gwork', think: 'gwork', idle: 'gdone', failed: 'gdone' })[x.state] || 'gquiet';
const long = (ms) => (ms < 60e3 ? 'under a minute' : ms < 3600e3 ? `${Math.round(ms / 60e3)} min` : `${Math.floor(ms / 3600e3)} h ${Math.round((ms % 3600e3) / 60e3)} min`);
/** The day in numbers. It's only made again when one has changed. */
let days = '';
function day(d, now) {
  const mark = JSON.stringify(d);
  if (mark === days) return;
  days = mark;
  $('today').hidden = !d;
  if (!d) return;
  const t = d.tasks,
    n = (x, words) => el('div', 'n', el('strong', '', x), el('small', '', words));
  $('sums').replaceChildren(...[n(d.work < 60e3 ? '0 min' : long(d.work), 'agents worked today'), n(String(t.done), 'tasks done today'), n(String(t.todo + t.run), t.run ? `on the board, ${t.run} running` : 'on the board')]);
  $('limits').replaceChildren(
    ...d.limits.flatMap((l) =>
      l.windows.map((w) => {
        const bar = el('i'),
          far = w.resets * 1000 - now;
        bar.style.setProperty('--used', `${Math.min(100, w.used)}%`);
        return el('div', `lim${w.used >= 90 ? ' high' : ''}`, el('span', '', `${l.name}${l.account ? `, ${l.account}` : ''}`, el('small', '', `${w.name}${far > 0 ? `, new in ${far < 48 * 3600e3 ? long(far) : `${Math.round(far / 864e5)} days`}` : ''}`)), el('b', '', `${w.used}%`), bar);
      }),
    ),
  );
}
/** Says that your answer has arrived. */
function done(text) {
  $('done').innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.500 4.500 4.500L19 7.500"/></svg>';
  $('done').append(text);
  $('done').classList.add('show');
  clearTimeout(done.t);
  done.t = setTimeout(() => $('done').classList.remove('show'), 2200);
}
function question(a) {
  const box = el('section', 'card need', el('b', '', el('span', '', `${a.name} needs you`), el('time'))),
    row = el('div', 'row'),
    note = el('small'),
    go = (body) => async () => {
      for (const b of row.children) b.disabled = true;
      const x = body(),
        r = await ask('answer', { id: a.id, ...x });
      if (!r.error) return done(x.answers ? 'Answer sent' : x.allow ? 'Allowed' : 'Not allowed'), look();
      note.textContent = r.error;
      for (const b of row.children) b.disabled = false;
    };
  let yes;
  if (a.tool === 'AskUserQuestion') {
    const get = (a.input.questions || []).map((q, n) => {
      const f = el('fieldset', '', el('legend', '', q.question)),
        all = (q.options || []).map((o) => {
          const i = el('input');
          i.type = q.multiSelect ? 'checkbox' : 'radio';
          i.name = `${a.id}${n}`;
          i.value = o.label;
          f.append(el('label', '', i, el('span', '', o.label, o.description && el('small', '', o.description))));
          return i;
        }),
        own = el('input');
      own.type = 'text';
      own.placeholder = 'Something else';
      own.setAttribute('aria-label', `Something else: ${q.question}`);
      own.oninput = () => own.value && !q.multiSelect && all.forEach((x) => (x.checked = false));
      if (!q.multiSelect) all.forEach((x) => (x.onchange = () => (own.value = '')));
      f.append(own);
      box.append(f);
      return [q.question, () => [...all.filter((x) => x.checked).map((x) => x.value), own.value.trim()].filter(Boolean).join(', ')];
    });
    yes = button('Send answer', go(() => ({ allow: true, answers: Object.fromEntries(get.map(([k, f]) => [k, f()])) })), true);
    row.append(yes, button('Don’t answer', go(() => ({ allow: false, note: 'The user does not want to answer this.' }))));
  } else {
    const { old_string: was, new_string: now, ...others } = a.input || {},
      edit = a.tool === 'Edit' && typeof was === 'string' && typeof now === 'string',
      { title, parts } = request(a.tool, edit ? others : a.input),
      plan = a.tool === 'ExitPlanMode',
      why = el('input');
    box.append(el('p', '', title));
    for (const [k, v] of parts) {
      if (k) box.append(el('small', '', k));
      const p = el('pre', '', v);
      p.tabIndex = 0;
      p.setAttribute('role', 'region');
      p.setAttribute('aria-label', k || title);
      box.append(p);
    }
    if (edit) {
      const p = el('pre', 'diff', ...lines(was, now).map(([s, t]) => el('span', s === '-' ? 'out' : s === '+' ? 'in' : '', `${s} ${t}\n`)));
      p.tabIndex = 0;
      p.setAttribute('role', 'region');
      p.setAttribute('aria-label', 'What changes');
      box.append(el('small', '', 'Lines with - go away, lines with + are new'), p);
    }
    why.type = 'text';
    why.placeholder = plan ? 'What should change?' : 'Why not, or what to do instead';
    why.setAttribute('aria-label', why.placeholder);
    yes = button(plan ? 'Go ahead' : 'Allow once', go(() => ({ allow: true })), true);
    row.append(yes, button(plan ? 'Keep planning' : 'Don’t allow', go(() => ({ allow: false, note: why.value }))));
    box.append(why);
  }
  box.append(row, note);
  yes.disabled = true; // not by a tap that was meant for something else
  yes.classList.add('wait');
  setTimeout(() => (yes.classList.remove('wait'), (yes.disabled = false)), 900);
  return box;
}
function session(a) {
  let sending = false, writable = !!a.write, edits = 0;
  const text = el('small'),
    t = el('textarea'),
    said = el('small'),
    send = button('Send', async () => {
      const draft = t.value, revision = edits;
      if (sending || !writable || !draft.trim()) return;
      sending = true;
      send.disabled = true;
      try {
        const r = await ask('say', { session: a.id, text: draft });
        said.textContent = r.error || 'Sent.';
        if (!r.error && edits === revision && t.value === draft) t.value = '';
      } finally {
        sending = false;
        send.disabled = !writable;
        look();
      }
    }, true),
    chips = el('div', 'chips'),
    more = el('details', '', el('summary', '', 'Write to it'), chips, t, send, said),
    did = el('small', 'did'),
    stop = button('Stop', async () => {
      if (!stop.sure) {
        stop.textContent = 'Stop it now?';
        stop.sure = setTimeout(() => ((stop.sure = 0), (stop.textContent = 'Stop')), 4000);
        return;
      }
      clearTimeout(stop.sure);
      stop.sure = 0;
      stop.disabled = true;
      stop.textContent = 'Stop';
      const r = await ask('stop', { session: a.id });
      stop.disabled = false;
      if (r.error) wrong.textContent = r.error;
      else (done('Stopped'), look());
    }),
    wrong = el('small', 'wrong'),
    box = el('section', 'card', el('b', '', el('span', '', a.name), el('time')), text, did, stop, wrong, more);
  stop.className = 'stop';
  more.ontoggle = () => more.open && says(chips, t, () => edits++);
  t.oninput = () => edits++;
  t.rows = 3;
  t.maxLength = 20000;
  t.setAttribute('aria-label', `Write to ${a.name}`);
  return { box, set(x) {
    did.textContent = x.did ? `${x.did.steps} ${x.did.steps === 1 ? 'step' : 'steps'}${x.did.files ? `, ${x.did.files} ${x.did.files === 1 ? 'file' : 'files'} changed` : ''}, ${long(x.did.ms)}` : '';
    stop.hidden = !x.stop;
    if (!x.stop) wrong.textContent = '';
    const g = $(group(x)).lastElementChild;
    if (box.parentNode !== g && !box.contains(document.activeElement)) g.append(box); // never from under your fingers
    text.textContent = STATE[x.state] ? `${STATE[x.state]}${['work'].includes(x.state) && x.text ? `: ${x.text}` : ''}` : x.text;
    box.className = `card ${STATE[x.state] ? x.state : ''}`;
    more.hidden = !x.write && !t.value;
    writable = !!x.write;
    send.disabled = sending || !writable;
  } };
}
/** Sentences that you often write. A tap puts one into the field, and you send it. Your own stay on this phone. */
const own = () => {
  try {
    const l = JSON.parse(localStorage.getItem(OWN));
    return Array.isArray(l) ? l.filter((x) => typeof x === 'string' && x).slice(0, 12) : [];
  } catch {
    return [];
  }
};
function says(box, t, changed) {
  const keep = (l) => (localStorage.setItem(OWN, JSON.stringify(l.slice(0, 12))), says(box, t, changed)),
    mine = own();
  box.replaceChildren(
    ...[...SAYS, ...mine].map((s) => {
      const b = button(s, () => ((t.value = t.value.trim() ? `${t.value.trimEnd()}\n${s}` : s), changed(), t.focus()));
      if (!mine.includes(s) || SAYS.includes(s)) return b;
      const x = button('×', () => keep(mine.filter((y) => y !== s)));
      x.setAttribute('aria-label', `Remove “${s}”`);
      return el('span', 'mine', b, x);
    }),
    button('+ Keep what I wrote', () => {
      const s = t.value.trim();
      if (!s || s.length > 200) return done(s ? 'That is too long to keep' : 'Write it first');
      if (![...SAYS, ...mine].includes(s)) keep([s, ...mine]);
    }),
  );
}
/** A task for the board. It waits there until you start it on your computer. */
$('addb').onclick = async () => {
  const f = $('add');
  f.hidden = !f.hidden;
  $('addb').setAttribute('aria-expanded', !f.hidden);
  if (f.hidden) return;
  const r = await ask('form'),
    had = $('addp').value,
    no = r.error || (!r.tools.length ? 'Connect one of your AI tools on your computer first.' : !r.places.length ? 'No project is open on your computer. Open one there first.' : '');
  $('adds').textContent = no;
  $('addgo').disabled = !!no;
  if (no) return;
  for (const [id, l] of [['addp', r.places], ['addt', r.tools]]) $(id).replaceChildren(...l.map((x) => new Option(x.name, x.id)));
  if (r.places.some((x) => x.id === had)) $('addp').value = had;
};
$('add').onsubmit = async (e) => {
  e.preventDefault();
  const text = $('addx').value;
  if (!text.trim() || $('addgo').disabled) return;
  $('addgo').disabled = true;
  const r = await ask('task', { text, tool: $('addt').value, place: $('addp').value });
  $('addgo').disabled = false;
  $('adds').textContent = r.error || '';
  if (r.error) return;
  $('addx').value = '';
  $('add').hidden = true;
  $('addb').setAttribute('aria-expanded', false);
  done('It’s on the board');
  look();
};
/** Cards stay as they are while you write in them. Only what is new or gone changes. */
function sync(map, box, list, make) {
  for (const [id, v] of map) if (!list.some((x) => x.id === id)) (v.box || v).remove(), map.delete(id);
  for (const x of list) {
    if (!map.has(x.id)) {
      const v = make(x);
      map.set(x.id, v);
      if (box) box.append(v.box || v);
    }
    map.get(x.id).set?.(x);
  }
}
let looking = false, lookAgain = false;
async function look() {
  if (!key || over) return;
  if (looking) { lookAgain = true; return; }
  looking = true;
  try {
    const r = await ask('now');
    if (r.error) {
      $('said').textContent = r.error;
      if (over) {
        localStorage.removeItem(KEY);
        $('asks').replaceChildren();
        for (const g of GROUPS) $(g).lastElementChild.replaceChildren();
        $('today').hidden = true;
      }
      return;
    }
    $('said').textContent = r.asks.length ? (r.asks.length === 1 ? 'One question for you.' : `${r.asks.length} questions for you.`) : r.agents.some((a) => a.state === 'need') ? 'One needs you at your computer.' : r.agents.length ? 'Nobody needs you right now.' : 'No session is running.';
    sync(shown, $('asks'), r.asks, question);
    sync(rows, null, r.agents.filter((a) => !r.asks.some((q) => q.session === a.id)), session);
  } finally {
    looking = false;
    if (lookAgain) { lookAgain = false; void look(); }
  }
}
const code = location.hash.slice(1);
if (/^[0-9a-f]{48}$/.test(code)) {
  history.replaceState(null, '', location.pathname);
  const r = await ask('open', { code });
  if (r.key) localStorage.setItem(KEY, (key = r.key));
  else {
    key = '';
    $('said').textContent = r.error;
  }
}
if (!key) {
  document.body.className = 'new';
  if (!code) $('said').textContent = 'Connect this phone.';
}
addEventListener('hashchange', () => location.reload()); // another code, in the same tab
await look();
setInterval(() => document.hidden || look(), 3000);
document.addEventListener('visibilitychange', () => document.hidden || look());
