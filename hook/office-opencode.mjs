// Runs inside OpenCode, as its plugin: a small file in OpenCode's plugins folder loads this one. It tells the office on this computer
// what happens, and nothing else. It changes nothing in OpenCode, never waits for the office and never fails.
import fs from 'node:fs';
import path from 'node:path';
import { OpenCode } from '../server/sources/opencode.mjs';
import { dataDir } from '../server/paths.mjs';
import { projectOf } from '../server/project.mjs';
import { folders, roleOf, NONE } from '../server/roles.mjs';
import { answers } from './opencode-answer.mjs';
export async function plugin(input, { data = dataDir(), account, detail = false, control = false } = {}) {
  const dir = input?.directory || process.cwd(),
    say = new OpenCode({ account, detail, project: projectOf('', dir) }),
    term = /^[0-9a-f]{12}$/.test(process.env.AGENT_OFFICE_TERMINAL || '') ? process.env.AGENT_OFFICE_TERMINAL : undefined;
  // "opencode run" has nobody in front of it and expects an answer at once
  const page = control && !process.argv.slice(1, 4).includes('run') ? answers({ client: input?.client, data }) : null,
    quietly = (f) => {
      try {
        if (page) f();
      } catch {
        // OpenCode goes on without the page
      }
    };
  let list = [],
    timer = null,
    last = Promise.resolve();
  const post = async () => {
    timer = null;
    const l = list.splice(0, 200);
    if (!l.length) return;
    try {
      const cfg = JSON.parse(fs.readFileSync(path.join(data, 'config.json'), 'utf8')),
        job = roleOf(folders(data), dir) || NONE; // the role you chose for this folder. The folder itself stays here
      for (const e of l) {
        if (term) e.term = term;
        if (!e.parent) e.job = job;
      }
      const r = await fetch(`http://127.0.0.1:${cfg.port}/api/events`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.token}` },
        body: JSON.stringify(l),
        signal: AbortSignal.timeout(1000),
      });
      await r.arrayBuffer();
    } catch {
      // the office is closed
    }
  };
  const send = (f) => {
    try {
      const l = f();
      if (!l.length) return;
      list.push(...l);
      if (list.length > 400) list.splice(0, list.length - 400);
      timer ||= setTimeout(() => (last = last.then(post)), 25);
    } catch {
      // a message of a kind this doesn't know
    }
  };
  return {
    event: async ({ event }) => {
      send(() => say.event(event));
      quietly(() => page.event(event, say.all.get(event?.properties?.sessionID)?.parent));
    },
    'chat.message': async (i, o) => {
      quietly(() => page.busy(i.sessionID));
      send(() => say.message(i, detail ? o?.parts?.find((p) => p.type === 'text')?.text : ''));
    },
    'tool.execute.before': async (i, o) => {
      quietly(() => page.step(i, o?.args));
      send(() => say.before(i, o?.args));
    },
    'tool.execute.after': async (i) => {
      quietly(() => page.after(i));
      send(() => say.after(i));
    },
    'experimental.session.compacting': async (i) => send(() => [say.make(i.sessionID, 'notes.tidy')]),
    dispose: async () => {
      quietly(() => page.end());
      send(() => say.end());
      clearTimeout(timer);
      await last.then(post);
    },
  };
}
