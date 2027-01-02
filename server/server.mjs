// A small web server for this computer only: it takes in events, keeps the current picture, and sends it to open office pages.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { clean } from './events.mjs';
import { State } from './state.mjs';
import { Usage } from './usage.mjs';
import { Work, dayOf } from './work.mjs';
import { Machine } from './machine.mjs';
import { Control, LIMIT, NOT_NOW } from './control.mjs';
import { talk, last, TOOL } from './talk.mjs';
import * as changes from './changes.mjs';
import { Tasks } from './tasks.mjs';
import { TOOLS } from './connect.mjs';
import { Terminals, missing, find, home, folders as subfolders } from './terminal.mjs';
import { TermConf } from './termconf.mjs';
import { Lock } from './lock.mjs';
import { Costs } from './costs.mjs';
import { brief } from './brief.mjs';
import { GitHub } from './github.mjs';
import { Updates } from './update.mjs';
import { Radio } from './radio.mjs';
import { Phone } from './phone.mjs';
import { Remote } from './remote.mjs';
import { Turns } from './turns.mjs';
import { Tray, line } from './tray.mjs';
import { plugin, plugins, frame } from './plugins.mjs';
import { frames, readEvents } from './replay.mjs';
import { fromTelemetry } from './sources/telemetry.mjs';
import { readLiteLLM } from './sources/litellm.mjs';
import { readCodexAccount } from './sources/codex-account.mjs';
import { readAgyAccount } from './sources/antigravity-account.mjs';
import { accountOf } from './paths.mjs';
const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'site');
const TYPE = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
};

/** Which scripts the page may run: its own files and the few lines inside it. A name or a text from outside can never become one. */
const policies = new Map();
/** What a page of the office may load and run: its own scripts, and nothing from elsewhere. Also for the preview (tools/preview.mjs). */
export const policyOf = (html) => {
  const own = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`);
  return `default-src 'self'; script-src 'self' ${own.join(' ')}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'`;
};
function policy(f, mark) {
  const had = policies.get(f);
  if (had?.mark === mark) return had.text;
  const text = policyOf(fs.readFileSync(f, 'utf8'));
  policies.set(f, { mark, text });
  return text;
}
export function createOffice({
  token,
  usageToken = null,
  usageFile = null,
  workFile = null,
  litellm = null,
  costsFile = null,
  budgetFile = null,
  tasksFile = null,
  openFile = null, // which terminals were open, see kept.mjs
  computers = () => [], // others that may report here: { name, token }
  phone = () => null,
  remote: remoteSet = {}, // for tests: { find }
  tray: icon = null, // whether there should be an icon near the clock
  pluginDir = null,
  github = {},
  updates = {}, // { version, kind, on }, see update.mjs. Without a version it never asks
  setup = null, // setup.mjs, when the page may set things up
  quit = null, // closes the office program
  restart = null, // closes it and starts the installed one
  lock: lockSet = {}, // { file }: the screen lock, see lock.mjs
  termconf = {}, // { file }: the terminal's settings file, see termconf.mjs
  terminal = () => false, // whether the page may open terminals
  web = null, // opens a website in the usual browser
  show = null, // opens a file or folder of this computer, see window.mjs
  dropDir = null, // where files that you drop on a terminal are, until it's closed
  window: openAgain = null, // opens another window of this office, with a code for it
  codex = [],
  codexCommand,
  agy = false,
  agyCommand,
  log = null,
  rules,
  keepHours = 12,
  site = SITE,
} = {}) {
  const codexDirs = typeof codex === 'function' ? codex : () => codex,
    agyOn = typeof agy === 'function' ? agy : () => agy;
  const turns = new Turns();
  const usage = new Usage({ file: usageFile, litellm: litellm?.url });
  const machine = new Machine();
  const work = new Work({ file: workFile, rules });
  const costs = new Costs({
    file: costsFile,
    settingsFile: budgetFile,
    url: litellm?.url,
    read: litellm?.url ? (now) => (litellm.read || readLiteLLM)({ ...litellm, now, back: 31 }) : null,
  });
  const radio = new Radio(),
    fresh = new Updates(updates),
    pulls = new GitHub(github),
    pocket = new Phone(typeof phone === 'function' ? { set: phone } : phone);
  const state = new State(rules),
    clients = new Set();
  let timer = null,
    size = 0,
    ver = 0,
    count = 0,
    lastEvent = 0;
  if (log && fs.existsSync(log)) {
    // carry on where the last run stopped
    const from = Date.now() - keepHours * 3600e3,
      keep = [];
    for (const l of fs.readFileSync(log, 'utf8').split('\n')) {
      if (!l) continue;
      try {
        const e = clean(JSON.parse(l));
        if (e && e.ts > from) {
          state.feed(e);
          work.feed(e, state);
          keep.push(l);
          lastEvent = Math.max(lastEvent, e.ts);
        }
      } catch {
        /* a cut-off last line */
      }
    }
    const t = log + '.tmp';
    fs.writeFileSync(t, keep.length ? keep.join('\n') + '\n' : '', { mode: 0o600 });
    fs.renameSync(t, log);
    size = fs.statSync(log).size;
    state.tick();
  }
  const msg = () =>
    `id: ${++ver}\ndata: ${JSON.stringify(
      lock.locked
        ? { now: Date.now(), lock: true, locked: true, agents: [] }
        : { now: Date.now(), events: count, lastEvent, control: control.rev, tasks: tasks.rev, lock: lock.on, agents: state.snapshot() },
    )}\n\n`;
  const push = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      const m = msg();
      for (const c of clients) c.write(m);
    }, 40);
  };
  const record = (e) => {
    if (!log) return;
    const l = JSON.stringify(e) + '\n';
    size += l.length;
    lines += l;
    write();
  };
  // one write after the other, or the order in the file isn't the order it happened in
  let lines = '',
    writing = false;
  const write = () => {
    if (writing || !lines) return;
    writing = true;
    const l = lines;
    lines = '';
    fs.appendFile(log, l, { mode: 0o600 }, () => {
      const on = () => ((writing = false), write());
      if (size <= 8e6) return on();
      size = 0;
      fs.rename(log, log + '.1', on);
    });
  };
  const written = async () => {
    for (let i = 0; i < 100 && (writing || lines); i++) await new Promise((ok) => setTimeout(ok, 10));
  };
  // answering from the page, for sessions connected with --control. See control.mjs
  const tell = (agent, type, x) => {
    const a = state.agents.get(agent);
    if (a) take([{ type, agent, parent: a.parent || undefined, source: a.source, account: a.account, ts: Date.now(), ...x }]);
  };
  const control = new Control({
    cleared: (agent) => tell(agent, 'input.cleared'),
    told: (session) => tell(session, 'turn.start'),
    changed: () => push(),
  });
  const lock = new Lock({
    ...lockSet,
    need: () => state.snapshot().filter((a) => a.state === 'need').length,
    changed: () => {
      if (lock.locked) terminals.leave(); // what they show goes to nobody until you're back
      push();
    },
  });
  const conf = new TermConf(termconf);
  const terminals = new Terminals({
    on: terminal,
    file: openFile,
    dropDir,
    // a session can't say goodbye when its terminal is closed
    ended: (id) => {
      for (const a of state.snapshot()) if (a.term === id && !a.parent) tell(a.id, 'agent.leave');
    },
  });
  const count_ = (e) => {
    const session = e.parent || e.agent;
    if (e.billing || e.via) usage.session(session, { ...e, name: undefined });
    else if (e.type === 'agent.arrive' && !e.parent)
      usage.session(session, {
        project: e.project,
        name: e.source === 'claude-code' || e.source === 'codex' ? undefined : e.name,
        provider: e.provider,
        account: e.account,
        source: e.source,
      });
    if (e.type === 'tokens.used') {
      usage.session(session, {
        billing: 'api',
        source: e.source,
        provider: e.provider,
        project: e.project,
        name: e.parent ? undefined : e.name,
      });
      usage.request({ ...e, session, agent: e.agent, id: e.call });
    }
  };
  // another computer's clock may be off. The fastest of its last messages says by how much
  const clocks = new Map(),
    late = (name, ts, now) => {
      const l = clocks.get(name) || clocks.set(name, []).get(name);
      l.push(now - ts);
      if (l.length > 20) l.shift();
      const off = Math.min(...l);
      return Math.abs(off) > 2000 ? off : 0;
    };
  /** from: the name of another computer. Its sessions keep to themselves: it can't speak for one that runs here. */
  const take = (list, from = '') => {
    let n = 0,
      bad = 0;
    for (const x of list) {
      const now = Date.now(),
        e = clean(from && Number.isFinite(x?.ts) ? { ...x, ts: x.ts + late(from, x.ts, now) } : x);
      if (!e) {
        bad++;
        continue;
      }
      delete e.computer;
      if (from) {
        delete e.term;
        e.computer = from;
        for (const k of ['agent', 'parent']) if (e[k]) e[k] = `${from}~${e[k]}`;
      }
      n++;
      count++;
      lastEvent = Math.max(lastEvent, e.ts);
      record(e);
      count_(e);
      if (state.feed(e)) push();
      work.feed(e, state);
      if (!from) (terminals.heard(e), turns.feed(e));
      if (/^(tool\.(end|error)|turn\.|agent\.leave)/.test(e.type) && !state.agents.get(e.agent)?.need) control.over(e.agent);
      if (e.type === 'agent.leave' && !e.parent && !state.agents.has(e.agent)) control.end(e.agent);
      if (e.type === 'agent.arrive' && e.term) terminals.ready(state.agents.get(e.agent), TOOL[e.source], () => free(e.agent));
    }
    return { accepted: n, rejected: bad };
  };
  // LiteLLM every minute, Codex every ten, and only while someone is looking
  const every = (ms, name, read) => {
    let last = 0,
      busy = false;
    return () => {
      if (busy || Date.now() - last < ms) return;
      busy = true;
      last = Date.now();
      read()
        .then((x) => {
          usage.extra[name] = x;
        })
        .catch(() => {
          usage.extra[name] = { state: 'error', message: 'Something went wrong while reading usage.', at: Date.now() };
        })
        .finally(() => {
          busy = false;
        });
    };
  };
  const when = (on, f) => () => on() && f();
  const ask = [
    ...(litellm?.url ? [every(60e3, 'litellm', () => readLiteLLM(litellm))] : []),
    ...(typeof codex === 'function' || codex.length
      ? [
          when(() => codexDirs().length, every(600e3, 'codex', async () => {
            const all = await Promise.all(
              codexDirs().map(async (dir) => ({
                account: accountOf(dir, '.codex'),
                ...(await readCodexAccount({ dir, ...codexCommand })),
              })),
            );
            for (const a of all) if (a.state === 'ok') usage.limits({ source: 'codex', account: a.account, windows: a.windows });
            return all;
          })),
        ]
      : []),
    ...(agy
      ? [
          when(agyOn, every(300e3, 'agy', async () => {
            const r = await readAgyAccount(agyCommand);
            if (r.state === 'ok')
              for (const g of r.groups) usage.limits({ source: 'antigravity', account: g.group, windows: g.windows, at: r.at });
            return r;
          })),
        ]
      : []),
  ];
  const ok = (a, t = token) => {
    const b = Buffer.from(String(a || '')),
      c = Buffer.from(`Bearer ${t}`);
    return !!t && b.length === c.length && crypto.timingSafeEqual(b, c);
  };
  const send = (r, code, body, type = 'application/json') => {
    r.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
    r.end(typeof body === 'string' ? body : JSON.stringify(body));
  };
  /** One request that goes wrong gets an answer that says so. Without this it would close the office, and everything in its terminals. */
  const guard = (r, f) => {
    const oops = (e) => {
      console.error(`A request failed: ${e?.name || 'Error'} ${String(e?.stack || '').match(/^\s+at .*$/m)?.[0].trim() || ''}`); // where, never what: a message can hold what was sent
      if (!r.headersSent) send(r, 500, { error: 'That didn’t work.' });
      else r.destroy();
    };
    try {
      const x = f();
      if (typeof x?.then === 'function') x.then(null, oops);
    } catch (e) {
      oops(e);
    }
  };

  /** The turn of a session is over, and neither it nor a helper asks something. */
  const free = (id) => {
    const l = state.snapshot().filter((a) => a.id === id || a.parent === id),
      a = l.find((x) => x.id === id);
    return !!a && ['idle', 'failed'].includes(a.state) && l.every((x) => !x.need && (x === a || x.state !== 'work'));
  };
  /** What the page does with one session. Only for the page with the key. */
  const WITH = {
    async say(a, j) {
      if (control.waits.has(a.id)) return control.say({ session: a.id, text: j.text });
      const t = terminals.of(a, TOOL[a.source]);
      if (t) return terminals.type(t, j.text ?? '', () => free(a.id));
      return a.term && terminals.all.has(a.term) ? 'It was started by hand in a terminal, so it can’t take a message from here. Write to it there.' : NOT_NOW;
    },
    stop(a) {
      const t = terminals.of(a, TOOL[a.source]);
      if (!t) return 'It can only be stopped where it’s running.';
      if (a.need) return 'It asks you something. Answer that first.';
      if (!['work', 'think'].includes(state.view(a).state)) return 'It isn’t doing anything right now.';
      terminals.stop(t);
      return null;
    },
    talk: (a) => talk(a.source, a.id) || { error: a.source === 'antigravity' ? 'Antigravity keeps its conversations in a form that the office can’t read.' : 'There’s nothing to read yet.' },
    /** Only the end of it, with the numbers of that turn. */
    last(a) {
      const x = WITH.talk(a);
      return x.error ? x : { ...last(x.messages), did: turns.of(a.id) };
    },
    changes: (a, j, dir) => (typeof j.file === 'string' ? changes.diff(dir, j.file) : changes.look(dir)),
    undo: (a, j, dir) => (busyAt(dir) ? BUSY : changes.undo(dir, j.files)),
    back: (a, j, dir) => (busyAt(dir) ? BUSY : changes.back(dir, j.id)),
    commit: (a, j, dir) => (busyAt(dir) ? BUSY : changes.commit(dir, j.files, j.message)),
  };
  const BUSY = 'Someone is working in this folder. Wait until they’re done, so that nothing gets mixed up.';
  /** The folder a session was started in. It's looked up here when it's needed, and not sent with the events. */
  const folderOf = (a) => terminals.of(a, TOOL[a.source])?.cwd || talk(a.source, a.id)?.folder || '';
  // a copy lies inside the project and is still a place of its own
  const which = (p) => /[\\/]\.agent-office[\\/]([^\\/]+)/.exec(p)?.[1] || '',
    near = (a, b) => !!a && !!b && which(a) === which(b) && [[a, b], [b, a]].some(([x, y]) => !path.relative(x, y).startsWith('..') && !path.isAbsolute(path.relative(x, y))),
    busyAt = (dir) =>
    state.snapshot().some((a) => !a.parent && !a.computer && ['work', 'think', 'need'].includes(a.state) && near(folderOf(a), dir));
  const tasks = new Tasks({
    file: tasksFile,
    terminals,
    agents: () => [...state.agents.values()],
    busy: (dir) => busyAt(dir),
    // what a plan's limit or your budget says. A limit that nobody has told us can't hold anything back
    hold(tool, percent, account) {
      const now = Date.now();
      for (const l of usage.limitsBy.values())
        for (const w of Object.values(l.windows)) if (TOOL[l.source] === tool && (!account || (l.account || 'default') === (account === 'main' ? 'default' : account)) && w.used >= percent && (w.resets || 0) * 1000 > now) return `Waiting: ${Math.round(w.used)}% of a plan’s limit is used.`;
      return costs.notices().some((n) => n.kind === 'budget' && n.level >= 100) ? 'Waiting: your budget is used up.' : '';
    },
    changed: () => push(),
  });
  const board = async (what, j) => {
    if (what === '') return tasks.view();
    if (what === 'add') return terminal() ? tasks.add(j) : { error: 'Terminals are switched off in Settings, Set up.' };
    if (what === 'start') return tasks.start(j.id);
    if (what === 'remove') return tasks.remove(j.id);
    if (what === 'bring') return tasks.bring(j.id);
    if (what === 'night') return tasks.night(j.off ? null : j);
    return null;
  };
  /** Projects that a phone may name in a task: those that are open or on the board. It gets their names, and an id that means nothing elsewhere. */
  const salt = crypto.randomBytes(16);
  const places = () => {
    const dirs = [...terminals.list().map((t) => home(t.dir)), ...[...state.agents.values()].filter((a) => !a.parent && !a.computer).map(folderOf), ...[...tasks.all.values()].map((t) => t.dir)].filter((d) => d && !which(d) && d !== os.homedir()),
      all = [...new Set(dirs)];
    return all.slice(0, 40).map((dir) => {
      const name = path.basename(dir);
      return { dir, id: crypto.createHmac('sha256', salt).update(dir).digest('hex').slice(0, 16), name: all.some((d) => d !== dir && path.basename(d) === name) ? `${path.basename(path.dirname(dir))}/${name}` : name };
    });
  };
  const day = { at: 0, view: null };
  const remote = new Remote({
    control,
    agents: () => state.snapshot(),
    say: async (session, text) => {
      const x = await withSession('say', { session, text });
      return typeof x === 'string' ? x : x.error;
    },
    stop: async (session) => {
      const x = await withSession('stop', { session });
      return typeof x === 'string' ? x : x.error;
    },
    can(id) {
      const a = state.agents.get(id);
      return !!a && !a.need && ['work', 'think'].includes(state.view(a).state) && !!terminals.of(a, TOOL[a.source]);
    },
    did: (id) => turns.of(id),
    today: () => {
      if (Date.now() - day.at < 15e3) return day.view; // the phone asks every 3 seconds
      const d = work.report().days.find((x) => x.day === dayOf(Date.now())),
        l = [...tasks.all.values()],
        midnight = new Date().setHours(0, 0, 0, 0);
      day.at = Date.now();
      return (day.view = {
        work: d?.work || 0,
        tasks: { todo: l.filter((t) => t.state === 'todo').length, run: l.filter((t) => t.state === 'run').length, done: l.filter((t) => t.state === 'done' && t.ended >= midnight).length },
        limits: usage
          .report()
          .limits.map((x) => ({ name: TOOLS[TOOL[x.source]]?.name || x.source, account: x.account && x.account !== 'default' ? x.account : '', windows: x.windows.filter((w) => !w.over).map((w) => ({ name: w.name || '', used: Math.round(w.used), resets: w.resets || 0 })) }))
          .filter((x) => x.windows.length),
      });
    },
    form: () => ({ tools: terminal() ? terminals.tools().filter((t) => t.connected).map(({ id, name }) => ({ id, name })) : [], places: places().map(({ id, name }) => ({ id, name })) }),
    // it only gets onto the board. What starts by itself was there when you switched that on, so this never does
    task: async ({ text, tool, place }) => {
      const at = places().find((x) => x.id === place);
      if (!at) return 'Choose a project first.';
      const r = await board('add', { text, tool, dir: at.dir });
      day.at = 0;
      return r.error;
    },
    ...remoteSet,
  });
  const tray = icon && openAgain && quit ? new Tray({ open: () => openAgain(control.once()), quit }) : null,
    showTray = () => {
      if (!tray) return;
      icon() ? tray.start() : tray.stop();
      tray.tell(line(state.snapshot(), terminals.running));
    };
  const withSession = async (what, j) => {
    if (j.task) {
      const t = tasks.all.get(j.task);
      if (!t || !['changes', 'undo', 'back', 'commit'].includes(what)) return 'This task isn’t on the board any more.';
      return (await WITH[what](null, j, tasks.dir(t))) || {};
    }
    const a = state.agents.get(j.session);
    if (!a || a.parent) return 'This session has ended.';
    if (a.computer) return 'This session runs on another computer.';
    return (await WITH[what](a, j, ['changes', 'undo', 'back', 'commit'].includes(what) ? folderOf(a) : '')) || {};
  };
  const controls = (q, r, what) => {
    const hook = ['/ask', '/wait'].includes(what),
      page = ['', '/answer'].includes(what) || Object.hasOwn(WITH, what.slice(1));
    if (!hook && !page) return send(r, 404, { error: 'Not found' });
    if (hook ? !ok(q.headers.authorization) : !control.ok(q.headers['x-office-key'])) {
      q.resume();
      return send(r, 401, { error: hook ? 'Wrong or missing token' : 'Open the link that the office printed when it started.' });
    }
    if (what === '') return q.method === 'GET' ? send(r, 200, control.view()) : send(r, 405, { error: 'Read only' });
    if (q.method !== 'POST') return send(r, 405, { error: 'Post only' });
    const parts = [];
    let n = 0;
    q.on('data', (d) => {
      n += d.length;
      if (n <= LIMIT.ask) parts.push(d);
    });
    q.on('end', () => guard(r, () => {
      if (n > LIMIT.ask) return send(r, 413, { error: 'Too large' });
      let j;
      try {
        j = JSON.parse(Buffer.concat(parts).toString('utf8')) || {};
      } catch {
        return send(r, 400, { error: 'Not JSON' });
      }
      if (page) {
        return void Promise.resolve(what === '/answer' ? control.answer(j) || {} : withSession(what.slice(1), j)).then(
          (x) => (typeof x === 'string' ? send(r, 409, { error: x }) : send(r, x.error ? 409 : 200, x)),
          () => send(r, 500, { error: 'That didn’t work.' }),
        );
      }
      // stays open until you answer, or until the hook goes away
      const at = Date.now(),
        reply = (x) => send(r, 200, x === null ? { done: true } : what === '/ask' ? { decision: x } : { text: x }),
        left = what === '/ask' ? control.ask(j, reply) : control.wait(j.session, reply);
      if (!left) return send(r, 400, { error: 'Not a question I know' });
      r.on('close', () => left(Date.now() - at > 3580e3));
    }));
  };

  /** Terminals: only for the page with the key, reading too. */
  const term = (q, r, url) => {
    const what = url.pathname.replace(/^\/api\/(terminal|tasks)\/?/, '');
    if (!control.ok(q.headers['x-office-key'])) {
      q.resume();
      return send(r, 401, { error: OPEN });
    }
    const onBoard = url.pathname.startsWith('/api/tasks');
    if (q.method === 'GET') {
      if (onBoard) return what === '' ? board('').then((x) => send(r, 200, x)) : send(r, 404, { error: 'Not found' });
      if (what === '') return send(r, 200, { on: terminal(), missing: missing(), tools: terminal() ? terminals.tools() : [], list: terminals.shown(), conf: conf.view() });
      if (what === 'stopped') return send(r, 200, { n: terminals.stopped().length });
      if (what === 'settings') return send(r, 200, conf.view());
      if (what === 'folders') return url.searchParams.has('find') ? find(url.searchParams.get('find').slice(0, 200)).then((x) => send(r, 200, x)) : send(r, 200, subfolders(url.searchParams.get('at')));
      if (what === 'stream') {
        const key = control.key;
        return terminals.watch(r, () => control.key === key && !lock.locked);
      }
      return send(r, 404, { error: 'Not found' });
    }
    if (q.method === 'POST' && what === 'drop' && !onBoard && q.headers['content-type'] === 'application/octet-stream')
      return void terminals.drop(url.searchParams.get('id'), url.searchParams.get('name'), q).then((x) => {
        q.resume();
        send(r, x.error ? 409 : 200, x);
      });
    if (q.method !== 'POST' || !/^application\/json\b/.test(q.headers['content-type'] || '')) {
      q.resume();
      return send(r, 405, { error: 'Post JSON only' });
    }
    let b = '';
    q.setEncoding('utf8');
    q.on('data', (d) => {
      if (b.length <= 2e6) b += d;
    });
    q.on('end', () => guard(r, () => {
      let j;
      try {
        j = JSON.parse(b);
      } catch {
        return send(r, 400, { error: 'Not JSON' });
      }
      j = j && typeof j === 'object' ? j : {};
      if (onBoard)
        return void board(what || '-', j).then(
          (x) => send(r, !x ? 404 : x.error && !x.ids ? 409 : 200, x || { error: 'Not found' }),
          () => send(r, 500, { error: 'That didn’t work.' }),
        );
      if (what === 'carry')
        return void terminals.carry(j).then(
          (x) => send(r, x.error ? 409 : 200, x),
          () => send(r, 500, { error: 'That didn’t work.' }),
        );
      if (what === 'show')
        return void Promise.resolve(show ? show(j.url) : { error: 'I couldn’t open that.' }).then(
          (x) => send(r, x.error ? 409 : 200, x),
          () => send(r, 500, { error: 'That didn’t work.' }),
        );
      const got = what === 'ghostty' ? conf.ghostty() : what === 'settings' ? conf.make(j.look) : terminals.do(what, j);
      send(r, !got ? 404 : got.error ? 409 : 200, got || { error: 'Not found' });
    }));
  };
  /** Budgets and "Refresh now": only from the office's own page, never from another site or a plain form. */
  const OPEN = quit
    ? 'This window can only watch. Close it and open the office again.'
    : 'This window can only watch, because the office was started in a terminal. Close it there with Ctrl+C, then open the office again.';
  const versions = () => ({ ...fresh.report(), restart: !!restart, running: terminals.running });
  const ours = (q, r, what) => {
    if (q.headers['sec-fetch-site'] !== 'same-origin' || !/^application\/json\b/.test(q.headers['content-type'] || '')) {
      q.resume();
      return send(r, 403, { error: 'Only the office page can do this' });
    }
    let b = '';
    q.setEncoding('utf8');
    q.on('data', (d) => {
      if (b.length <= 65536) b += d;
    });
    q.on('end', () => guard(r, async () => {
      if (b.length > 65536) return send(r, 413, { error: 'Too large' });
      let j;
      try {
        j = JSON.parse(b || '{}');
      } catch {
        return send(r, 400, { error: 'Not JSON' });
      }
      if (what === 'open') {
        const key = control.trade(j?.code);
        return send(r, key ? 200 : 410, key ? { key } : { error: 'This link was used before or is too old' });
      }
      if (what.startsWith('setup/')) {
        if (!control.ok(q.headers['x-office-key'])) return send(r, 401, { error: OPEN });
        if (what === 'setup/update-check') {
          await fresh.check(true);
          return send(r, 200, versions());
        }
        if (what === 'setup/web') return (await web?.(j?.url)) ? send(r, 200, {}) : send(r, 409, { error: 'I couldn’t open that in your browser.' });
        if (what === 'setup/restart') {
          if (!restart) return send(r, 409, { error: 'Close it where you started it, and start it again.' });
          send(r, 200, {});
          return setTimeout(restart, 100);
        }
        if (what === 'setup/radio') {
          const x = await radio.tune(j?.url);
          return send(r, x.error ? 409 : 200, x);
        }
        if (what === 'setup/remote') {
          const x = j?.on === false ? (remote.off(), {}) : await remote.on(j?.ip);
          return send(r, x.error ? 409 : 200, { ...x, remote: remote.view() });
        }
        if (!setup) return send(r, 404, { error: 'Not found' });
        if (what === 'setup/quit') {
          if (!quit) return send(r, 409, { error: 'Close it where you started it.' });
          send(r, 200, {});
          return setTimeout(quit, 100);
        }
        try {
          const got = await setup.change(what.slice(6), j && typeof j === 'object' ? j : {});
          showTray();
          return send(r, 200, { ...(await setup.view()), got });
        } catch (e) {
          return send(r, 409, { error: e.message });
        }
      }
      if (what === 'settings') costs.settings(j);
      else if (what === 'check') {
        if (Date.now() - costs.tried > 15e3) await costs.check();
      } else return send(r, 404, { error: 'Not found' });
      send(r, 200, costs.report());
    }));
  };

  /** The lock: anybody at the page may look whether it's locked and try the password. The rest needs the page's key. */
  const locks = (q, r, what) => {
    if (what === '' && q.method === 'GET') {
      lock.check();
      return send(r, 200, lock.view());
    }
    if (q.method !== 'POST') return send(r, 405, { error: 'Post only' });
    // the command line. It gets no key, so whoever uses it can still answer nothing
    if (['reset', 'shut'].includes(what)) {
      q.resume();
      if (!ok(q.headers.authorization)) return send(r, 401, { error: 'Wrong or missing token' });
      const x = lock[what]();
      return send(r, x.error ? 409 : 200, x);
    }
    if (q.headers['sec-fetch-site'] !== 'same-origin' || !/^application\/json\b/.test(q.headers['content-type'] || '')) {
      q.resume();
      return send(r, 403, { error: 'Only the office page can do this' });
    }
    let b = '';
    q.setEncoding('utf8');
    q.on('data', (d) => {
      if (b.length <= 8192) b += d;
    });
    q.on('end', () => guard(r, async () => {
      if (b.length > 8192) return send(r, 413, { error: 'Too large' });
      let j;
      try {
        j = JSON.parse(b || '{}');
      } catch {
        return send(r, 400, { error: 'Not JSON' });
      }
      j = j && typeof j === 'object' ? j : {};
      let x;
      if (what === 'open') x = await lock.open(j.password);
      else if (!['here', 'now', 'set'].includes(what)) return send(r, 404, { error: 'Not found' });
      else if (!control.ok(q.headers['x-office-key'])) return send(r, 401, { error: OPEN });
      else if (lock.check()) return send(r, 423, { error: SHUT });
      else x = what === 'here' ? lock.here() : what === 'now' ? lock.shut() : await lock.change(j);
      send(r, x.error ? 409 : 200, x);
    }));
  };
  const SHUT = 'The office is locked.',
    // what goes on while it's locked: what the tools tell the office, their questions, and closing it from the command line
    GOES_ON = ['/api/events', '/api/usage/telemetry', '/api/usage/limits', '/api/control/ask', '/api/control/wait', '/api/quit', '/api/open', '/api/stream', '/api/state'];
  const handle = (q, r) => {
    r.setHeader('x-content-type-options', 'nosniff');
    r.setHeader('referrer-policy', 'no-referrer');
    r.setHeader('cross-origin-resource-policy', 'same-origin');
    r.setHeader('x-frame-options', 'SAMEORIGIN'); // nobody else's page may put the office under your mouse
    // only pages opened from this computer's own address may talk to the office, so a website you visit can't read it
    const h = String(q.headers.host || '').replace(/:\d+$/, '');
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(h)) return send(r, 403, { error: 'Open the office at http://127.0.0.1' });
    const sf = q.headers['sec-fetch-site'];
    let url;
    try {
      url = new URL(q.url, 'http://x');
    } catch {
      return send(r, 400, 'Bad address', 'text/plain');
    }
    if (sf && sf !== 'same-origin' && sf !== 'none' && url.pathname.startsWith('/api/'))
      return send(r, 403, { error: 'Not allowed from another site' });
    if (url.pathname === '/api/lock' || url.pathname.startsWith('/api/lock/')) return locks(q, r, url.pathname.slice(10));
    if (lock.check() && (url.pathname.startsWith('/api/') || url.pathname === '/plugin') && !GOES_ON.includes(url.pathname)) {
      q.resume();
      return send(r, 423, { error: SHUT });
    }
    const known = (a) => computers().find((c) => c?.token && c.name && ok(a, c.token))?.name || '';
    const telemetry = url.pathname === '/api/usage/telemetry',
      limits = url.pathname === '/api/usage/limits';
    if ((url.pathname === '/api/events' || telemetry || limits) && q.method === 'POST') {
      // another computer may tell what its sessions do, and nothing more
      const own = ok(q.headers.authorization, telemetry ? usageToken : token),
        from = !own && !telemetry && !limits ? known(q.headers.authorization) : '';
      if (!own && !from) {
        q.resume();
        return send(r, 401, { error: 'Wrong or missing token' });
      }
      let b = '',
        n = 0,
        big = false;
      q.setEncoding('utf8');
      q.on('data', (d) => {
        n += d.length;
        if (n > (telemetry ? 8e6 : 262144)) {
          big = true;
          b = '';
        } else b += d;
      });
      q.on('end', () => guard(r, () => {
        if (big) return send(r, 413, { error: 'Too large' });
        let j;
        try {
          j = JSON.parse(b);
        } catch {
          return send(r, 400, { error: 'Not JSON' });
        }
        if (limits) return send(r, usage.limits(j || {}) ? 200 : 400, {});
        if (telemetry) {
          const account = url.searchParams.get('account') || 'default';
          for (const x of fromTelemetry(j)) {
            usage.session(x.session, { account, source: 'claude-code' });
            usage.request(x);
          }
          return send(r, 200, {});
        }
        const l = Array.isArray(j) ? j : [j];
        if (l.length > 500) return send(r, 413, { error: 'At most 500 events at once' });
        const o = take(l, from);
        send(r, o.accepted || !o.rejected ? 200 : 400, o);
      }));
      return;
    }
    if (url.pathname === '/api/quit' && q.method === 'POST') {
      // the app was started again and takes over
      q.resume();
      if (!quit || !ok(q.headers.authorization)) return send(r, 401, { error: 'Wrong or missing token' });
      // not while something runs in a terminal: this one goes on and opens the window itself
      if (terminals.running && openAgain) return openAgain(control.once()).then((o) => send(r, 200, { opened: o }));
      send(r, 200, {});
      return setTimeout(quit, 100);
    }
    if ((url.pathname === '/api/open' || url.pathname.startsWith('/api/setup/')) && q.method === 'POST') return ours(q, r, url.pathname.slice(5));
    if (url.pathname.startsWith('/api/costs/') && q.method === 'POST') return ours(q, r, url.pathname.slice(11));
    if (url.pathname === '/api/terminal' || url.pathname.startsWith('/api/terminal/') || url.pathname === '/api/tasks' || url.pathname.startsWith('/api/tasks/')) return term(q, r, url);
    if (url.pathname.startsWith('/api/control')) return controls(q, r, url.pathname.slice(12));
    if (q.method !== 'GET' && q.method !== 'HEAD') return send(r, 405, { error: 'Read only' });
    if (url.pathname === '/api/state')
      return send(r, 200, lock.locked ? { now: Date.now(), pages: clients.size, locked: true, agents: [] } : { now: Date.now(), events: count, lastEvent, pages: clients.size, agents: state.snapshot() });
    if (url.pathname === '/api/usage') {
      ask.forEach((f) => f());
      return send(r, 200, usage.report());
    }
    if (url.pathname === '/api/work') return send(r, 200, { ...work.report(usage.projects()), litellm: costs.projects() });
    if (url.pathname === '/api/costs') return send(r, 200, costs.report());
    if (url.pathname === '/api/notices') return send(r, 200, [...costs.notices(), ...usage.notices(), ...pulls.notices()]);
    if (url.pathname === '/api/setup') {
      if (!setup) return send(r, 404, { error: 'Not found' });
      // only for the user's own window: a computer that reports here through a tunnel can open the page too
      if (!control.ok(q.headers['x-office-key'])) return send(r, 401, { error: OPEN });
      return setup.view().then((x) => send(r, 200, { ...x, remote: remote.view(), hasTray: !!tray, quit: !!quit, litellm: !!litellm?.url, terminals: terminals.running }), (e) => send(r, 500, { error: e.message }));
    }
    if (url.pathname === '/api/plugins') {
      if (!control.ok(q.headers['x-office-key'])) return send(r, 401, { error: OPEN });
      return send(r, 200, { folder: pluginDir || '', list: plugins(pluginDir).map(({ code, ...x }) => x) });
    }
    if (url.pathname === '/plugin') {
      const p = plugin(pluginDir, url.searchParams.get('id'));
      if (!p || p.mark !== url.searchParams.get('mark')) return send(r, 404, 'Not found', 'text/plain');
      const x = frame(p);
      r.writeHead(200, { 'content-type': TYPE['.html'], 'cache-control': 'no-store', 'x-dns-prefetch-control': 'off', 'content-security-policy': x.policy });
      return r.end(x.html);
    }
    if (url.pathname === '/api/update') return send(r, 200, versions());
    if (url.pathname.startsWith('/api/radio/') && q.method === 'GET') return radio.pipe(url.pathname.slice(11), r);
    if (url.pathname === '/api/machine') return machine.report().then((x) => send(r, 200, x));
    if (url.pathname === '/api/github') {
      pulls.check();
      return send(r, 200, pulls.report());
    }
    if (url.pathname === '/api/brief') {
      const now = Date.now(),
        n = Number(url.searchParams.get('since')),
        since = Math.min(now, Math.max(now - 7 * 24 * 3600e3, n > 0 ? n : now - 24 * 3600e3));
      return send(r, 200, brief({ work, agents: state.snapshot(), costs, github: pulls, tasks, since, now }));
    }
    if (url.pathname === '/api/replay')
      return send(r, 200, { now: Date.now(), hours: keepHours, frames: log ? frames(readEvents(log, Date.now() - keepHours * 3600e3), { rules }) : [] });
    if (url.pathname === '/api/stream') {
      r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      r.write('retry: 1500\n\n' + msg());
      clients.add(r);
      const beat = setInterval(() => r.write(': still here\n\n'), 20e3);
      q.on('close', () => {
        clearInterval(beat);
        clients.delete(r);
      });
      return;
    }
    if (url.pathname.startsWith('/api/')) return send(r, 404, { error: 'Not found' });
    let p;
    try {
      p = path.normalize(path.join(site, decodeURIComponent(url.pathname)));
    } catch {
      return send(r, 400, 'Bad address', 'text/plain');
    }
    if (p.includes('\0')) return send(r, 400, 'Bad address', 'text/plain');
    if (p !== site && !p.startsWith(site + path.sep)) return send(r, 403, 'Not allowed', 'text/plain');
    if (url.pathname.endsWith('/')) p = path.join(p, 'index.html');
    fs.stat(p, (e, s) => guard(r, () => {
      if (e || !s.isFile()) return send(r, 404, 'Not found', 'text/plain');
      const tag = `"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"`;
      if (q.headers['if-none-match'] === tag) {
        r.writeHead(304, { etag: tag });
        return r.end();
      }
      r.writeHead(200, {
        'content-type': TYPE[path.extname(p)] || 'application/octet-stream',
        'content-length': s.size,
        etag: tag,
        ...(path.extname(p) === '.html' ? { 'content-security-policy': policy(p, tag) } : {}),
        'cache-control': 'no-cache',
      });
      if (q.method === 'HEAD') return r.end();
      fs.createReadStream(p)
        .on('error', () => r.destroy())
        .pipe(r);
    }));
  };
  const server = http.createServer((q, r) => guard(r, () => handle(q, r)));
  const tick = setInterval(() => {
    if (state.tick()) push();
    pocket.look(state.snapshot());
  }, 15e3);
  tick.unref();
  const steady = setInterval(() => {
    lock.check();
    tasks.look().catch(() => {});
    const c = terminals.pages.size ? conf.changed() : null;
    if (c) terminals.tell({ conf: c });
    if (tray?.on) tray.tell(line(state.snapshot(), terminals.running));
  }, 2000);
  steady.unref();
  let look = null; // for costs: once a minute it sees whether it's time to ask
  return {
    server,
    state,
    usage,
    work,
    control,
    terminals,
    tasks,
    costs,
    lock,
    pulls,
    phone: pocket,
    remote,
    tray,
    take,
    listen: (port) =>
      new Promise((a, b) => {
        server.once('error', b);
        server.listen(port, '127.0.0.1', () => {
          server.off('error', b);
          // what ran in the office's terminals ended with it, and couldn't say so
          for (const a of state.snapshot()) if (a.term && !a.parent && !terminals.all.has(a.term)) tell(a.id, 'agent.leave');
          pocket.look(state.snapshot()); // what already waits isn't news, everything after this is
          fresh.start();
          showTray();
          if (costs.read) {
            if (costs.at === null || Date.now() - costs.at > 10 * 60e3) costs.check();
            look = setInterval(() => costs.tick(), 60e3);
            look.unref();
          }
          a(server.address().port);
        });
      }),
    close: async () => {
        clearInterval(tick);
        clearInterval(steady);
        clearInterval(look);
        clearTimeout(timer);
        work.end();
        fresh.end();
        radio.off();
        remote.off();
        tray?.stop();
        await terminals.end();
        await written();
        for (const c of clients) c.end();
        await new Promise((a) => {
          server.close(a);
          server.closeAllConnections?.();
        });
      },
  };
}
