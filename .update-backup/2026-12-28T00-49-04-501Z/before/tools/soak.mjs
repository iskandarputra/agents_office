// Runs the room for ten simulated minutes and reports anyone who gets stuck, jumps or stays too long.
//   node soak.mjs            the demo
//   node soak.mjs --live     agents that arrive, work, ask and leave at random (--seed changes the story)
import { open, options } from './browser.mjs';
const o = options({ live: false, seed: 1, minutes: 10 });
const { page, errors, close } = await open({
  live: o.live,
  width: 320,
  height: 240,
  test: { q: 1, manual: 1, samples: 0, cube: 32 },
});
const r = await page.evaluate(({ live, seed, minutes }) => {
  const S = office.sim,
    eye = office.camera.position,
    out = { problems: [], joined: 0, left: 0, most: 0, close: 0 },
    dt = 1 / 30,
    at = {},
    walk = {};
  let q = seed * 7919,
    L = [],
    n = 0;
  const R = () => (q = (q * 16807) % 2147483647) / 2147483647,
    pick = (a) => a[Math.floor(R() * a.length)],
    bad = (...x) => {
      if (out.problems.length < 15) out.problems.push(x.join(' '));
    };
  const make = (parent) => ({
    id: `x${++n}`,
    parent: parent || null,
    source: 'claude-code',
    account: 'default',
    project: 'p',
    name: `n${n}`,
    role: 'r',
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
  if (live) {
    const join = S.onJoin,
      leave = S.onLeave;
    S.onJoin = (a) => {
      out.joined++;
      join(a);
    };
    S.onLeave = (a) => {
      out.left++;
      leave(a);
    };
    L = [make(), make(), make()];
    send();
  }
  for (let k = 0; k < (minutes * 60) / dt; k++) {
    const t = k * dt;
    if (live && k % 45 === 0) {
      const u = R(),
        roots = L.filter((a) => !a.parent);
      if (u < 0.1 && L.length < 17) L.push(make(R() < 0.55 && roots.length ? pick(roots).id : null));
      else if (u < 0.17 && L.length > 3) {
        const a = pick(L);
        L = L.filter((b) => b !== a && b.parent !== a.id);
      } else {
        const a = pick(L);
        a.state = pick(['work', 'work', 'think', 'idle', 'idle', 'need', 'failed', 'quiet']);
        a.kind = a.state === 'work' ? pick(['edit', 'run', 'read', 'web', 'plan', 'delegate']) : null;
        a.text = a.state;
        a.need = a.state === 'need' ? 'x' : null;
      }
      send();
    }
    S.update(dt, eye);
    out.most = Math.max(out.most, S.agents.length);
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
  if (live)
    out.end = `${S.agents.filter((a) => !a.leaving).length} in the room, ${S.waiting.length} waiting for a place, ${L.length} expected`;
  return out;
}, o);
console.log(JSON.stringify(r, null, 1));
if (errors.length) console.log('Page errors:', errors);
if (r.problems.length || errors.length) process.exitCode = 1;
await close();
