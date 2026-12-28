// Runs the room for ten simulated minutes and reports anyone who gets stuck, jumps or stays too long.
//   node soak.mjs            the demo
//   node soak.mjs --live     agents that arrive, work, ask and leave at random, among people off duty (--seed changes the story)
//   node soak.mjs --off      nobody works: an off-duty evening with parties, photos and somebody clicking around
import { open, options } from './browser.mjs';
const o = options({ live: false, off: false, mode: 'always', seed: 1, minutes: 10 });
const { page, errors, close } = await open({
  live: o.live,
  width: 320,
  height: 240,
  day: o.off ? 'off' : 'work',
  test: { q: 1, manual: 1, samples: 0, cube: 32 },
});
const r = await page.evaluate(async ({ live, off, mode, seed, minutes }) => {
  const S = office.sim,
    eye = office.camera.position,
    out = { problems: [], joined: 0, left: 0, most: 0, close: 0 },
    dt = 1 / 30,
    at = {},
    walk = {},
    did = {},
    toDesk = [];
  let q = seed * 7919,
    L = [],
    n = 0;
  const R = () => (q = (q * 16807) % 2147483647) / 2147483647,
    pick = (a) => a[Math.floor(R() * a.length)],
    bad = (...x) => {
      if (out.problems.length < 15) out.problems.push(x.join(' '));
    };
  // somebody at the page changes characters all the time
  const looks = { changed: 0, seen: new Set(), loaded: 0 },
    all = [...office.who.tiles.keys()];
  const choose = () => {
    const a = pick(S.agents);
    if (a.off || a.leaving) {
      if (!S.fun || !off) return;
      office.who.a = null;
      if (R() < 0.3) office.cast.setCrew(R() < 0.5 ? null : [...new Set([pick(all), pick(all), pick(all), pick(all)])].filter(Boolean));
      else office.who.pick(pick(all.filter(Boolean)));
    } else {
      office.who.a = a;
      office.who.pick(pick(all));
    }
    looks.changed++;
  };
  S.lib.warm = null;
  const make = (parent) => ({
    id: `x${++n}`,
    parent: parent || null,
    source: 'claude-code',
    account: 'default',
    project: 'p',
    name: `n${n}`,
    role: 'r',
    job: pick(['', '', 'embedded', 'electronics', 'fleet', 'Night shift']),
    state: 'work',
    text: 'Editing a.js',
    kind: 'edit',
    need: null,
    since: Date.now(),
    order: n,
    turns: 1,
    tools: 3,
    errors: 0,
    tasks: 0,
    done: 0,
    log: [],
    helpers: 0,
  });
  const send = () => {
    for (const a of L) a.helpers = L.filter((b) => b.parent === a.id).length;
    S.feed({ now: Date.now(), events: 9, agents: L.map((x) => ({ ...x })) });
  };
  if (S.fun) S.fun.mode = mode;
  if (live) {
    const join = S.onJoin,
      leave = S.onLeave;
    S.onJoin = (a) => {
      if (!a.off) out.joined++;
      join(a);
    };
    S.onLeave = (a) => {
      if (!a.off) out.left++;
      delete at[a.i];
      leave(a);
    };
    L = [make(), make(), make()];
    send();
  }
  // the robots: where they are, whether the coffee robot gets on with its work, and what happens to the cups
  const C = S.coffee,
    bot = { x: C.g.pos.x, z: C.g.pos.z, t: 0, job: '', since: 0 };
  out.coffee = { ordered: 0, served: 0, close: 0, foot: 0, lowest: 1 };
  C.onOrder = (o) => {
    out.coffee.ordered++;
    if (live && o.by === 'them' && !o.who.off && o.who.d.state === 'work') bad('ordered by itself while its session works:', o.who.name);
  };
  const robots = (t, k) => {
    const g = C.g,
      p = g.pos,
      on = `${t.toFixed(0)} s, ${p.x.toFixed(1)} ${(-p.z).toFixed(1)}, ${C.job}`;
    if (!isFinite(p.x + p.z + g.yaw + S.tray.p.x + S.tray.p.z)) bad('a robot is lost:', on);
    if (Math.hypot(p.x - bot.x, p.z - bot.z) > 0.06) bad('the coffee robot jumped:', on);
    bot.x = p.x;
    bot.z = p.z;
    if (C.job !== bot.job) Object.assign(bot, { job: C.job, since: t });
    else if (t - bot.since > 150 && !/^(Waiting|Charging|Off)/.test(C.job)) {
      bad('the coffee robot does not finish:', on);
      bot.since = t;
    }
    if (g.miss > 0.12) bad('a foot is not where it should be:', g.miss.toFixed(2), on);
    out.coffee.foot = Math.max(out.coffee.foot, +g.miss.toFixed(3));
    out.coffee.lowest = Math.min(out.coffee.lowest, +C.battery.toFixed(2));
    if (C.cups.some((c) => (c.at === 'hand') !== (c === C.cup) && c.at === 'hand')) bad('a cup hangs in the air:', on);
    if (k % 6 === 0) for (const a of S.agents) if (!a.seat && a.p.pos.distanceTo(p) < 0.36) out.coffee.close++;
  };
  for (let k = 0; k < (minutes * 60) / dt; k++) {
    const t = k * dt;
    // ten minutes pass in seconds here, so wait for characters that are loading instead of simulating a very slow computer
    if (k % 30 === 0 && S.lib.coming.size) await Promise.all(S.lib.coming.values());
    if (k % 660 === 330) choose();
    if (k % 30 === 0) {
      const L = S.agents.map((a) => a.av);
      for (const x of L) looks.seen.add(x);
      looks.loaded = Math.max(looks.loaded, Object.keys(S.lib.avatars).length);
      for (const a of S.agents) {
        const twin = S.agents.find((b) => b !== a && b.av === a.av);
        a.twin = twin ? (a.twin || 0) + 1 : 0;
        if (a.twin === 40) bad('two people look the same for 40 s:', a.name, twin.name, a.av, t.toFixed(0));
        a.wants = a.want ? (a.wants || 0) + 1 : 0;
        if (a.wants === 60) bad('still waits for another look after a minute:', a.name, a.want, a.kind, t.toFixed(0));
      }
    }
    if (k === (minutes * 30) / dt) C.battery = Math.min(C.battery, 0.24); // the second half starts with a low battery
    if (k % 1500 === 900) C.order(pick(S.agents) || {}); // somebody at the page asks for a coffee
    if (k % 7000 === 5000) C.setOn(false);
    if (k % 7000 === 5600) C.setOn(true);
    if (live && k % 45 === 0) {
      const u = R(),
        roots = L.filter((a) => !a.parent);
      if (u < 0.1 && L.length < 17) L.push(make(R() < 0.55 && roots.length ? pick(roots).id : null));
      else if (u < 0.17 && L.length > 3) {
        const a = pick(L);
        L = L.filter((b) => b !== a && b.parent !== a.id);
      } else if (L.length) {
        const a = pick(L);
        a.state = pick(['work', 'work', 'think', 'idle', 'idle', 'need', 'failed', 'quiet']);
        a.kind = a.state === 'work' ? pick(['edit', 'run', 'read', 'web', 'plan', 'delegate']) : null;
        a.text = a.state;
        a.need = a.state === 'need' ? 'x' : null;
      }
      send();
    }
    if (off && k % 900 === 450) {
      // somebody at the page tries things
      const f = S.fun,
        u = R(),
        a = pick(f.off());
      if (u < 0.12) f.setParty(!f.party);
      else if (u < 0.25) f.startPhoto('you');
      else if (u < 0.4) f.playTennis(R() < 0.5 ? a : undefined);
      else if (u < 0.5) f.stopTennis();
      else if (u < 0.65) S.tray.call(2 + R() * 14, -(1 + R() * 9));
      else if (u < 0.75) f.my ? f.stopArcade() : f.playArcade();
      else f.ask(a, pick(['wave', 'cheer', 'dance']));
    }
    S.update(dt, eye);
    robots(t, k);
    office.gear.update(dt, S, office.camera);
    out.most = Math.max(out.most, S.agents.length);
    if (S.fun) {
      const reals = S.agents.filter((a) => !a.off);
      if (reals.length + S.fun.off().length > Math.max(S.fun.cap + 3, reals.length + 1))
        bad('too many people:', S.agents.length, t.toFixed(0));
      for (const a of S.agents)
        if (a.off) {
          did[a.kind] = (did[a.kind] || 0) + dt;
          if (a.d.id || S.ids.has(a.d.id) || a.home) bad('off duty but tied to a session:', a.name, t.toFixed(0));
        } else if (a.d.state === 'work' && !a.leaving) {
          if (a.seat === a.home) {
            if (a.called) toDesk.push(t - a.called);
            a.called = 0;
          } else {
            a.called ||= t;
            if (t - a.called > 45) {
              bad('work waits, 45 s and not at the desk:', a.name, a.kind, t.toFixed(0));
              a.called = t;
            }
          }
        } else a.called = 0;
      if (k % 30 === 0)
        for (const a of S.agents)
          if (!a.p.hook && a.p.mdl.position.lengthSq()) bad('left hanging after a game:', a.name, a.kind, t.toFixed(0));
    }
    for (const a of S.agents) {
      const p = a.p.pos,
        was = at[a.i],
        on = `${a.name} at ${t.toFixed(0)} s, ${p.x.toFixed(1)} ${(-p.z).toFixed(1)}, ${a.state}`;
      if (!isFinite(p.x + p.z + a.p.yaw)) bad('lost its position:', on);
      if (was && Math.hypot(was.x - p.x, was.z - p.z) > 0.12) bad('jumped:', on);
      at[a.i] = { x: p.x, z: p.z };
      if (a.q && (a.waits = (a.waits || 0) + dt) > 20) {
        S.answer(a, a.q.yes);
        a.waits = 0;
      }
      if (a.p.cur === 'walk') {
        const l = (walk[a.i] ??= { x: p.x, z: p.z, t });
        if (Math.hypot(p.x - l.x, p.z - l.z) > 0.25) Object.assign(l, { x: p.x, z: p.z, t });
        else if (t - l.t > 6) {
          bad('stuck while walking:', on);
          l.t = t;
        }
      } else delete walk[a.i];
      if (a.leaving) {
        a.since0 ??= t;
        if (t - a.since0 > 60) {
          bad('still here 60 s after leaving:', on);
          a.since0 = t;
        }
      } else a.since0 = undefined;
    }
    if (k % 6 === 0)
      for (let i = 0; i < S.agents.length; i++)
        for (let j = i + 1; j < S.agents.length; j++) if (S.agents[i].p.pos.distanceTo(S.agents[j].p.pos) < 0.36) out.close++;
  }
  out.coffee.served = C.served;
  if (S.fun) {
    out.did = Object.fromEntries(Object.entries(did).map(([k, v]) => [k, Math.round(v)]));
    out.offDuty = S.fun.off().length;
    out.matches = Object.values(S.fun.league).reduce((n, x) => n + x.won, 0);
    toDesk.sort((a, b) => a - b);
    if (toDesk.length)
      out.toDesk = { times: toDesk.length, usual: +toDesk[toDesk.length >> 1].toFixed(1), longest: +toDesk.at(-1).toFixed(1) };
  }
  out.looks = { changed: looks.changed, seen: looks.seen.size, loaded: looks.loaded };
  if (live)
    out.end = `${S.agents.filter((a) => !a.off && !a.leaving).length} in the room, ${S.waiting.length} waiting for a place, ${L.length} expected`;
  return out;
}, o);
console.log(JSON.stringify(r, null, 1));
if (errors.length) console.log('Page errors:', errors);
if (r.problems.length || errors.length) process.exitCode = 1;
await close();
