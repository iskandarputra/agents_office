# Agent office

A 3D office that shows live AI agents as people. Local Node server, plain JavaScript page with three.js, Blender scripts for the room. No build step and no dependencies to run it.

## Commands

```bash
npm test                              # unit tests, no browser, about 2 s
node bin/office.mjs start             # http://127.0.0.1:4317, add /?demo for the demo
node tools/crowd.mjs                  # sends made-up agents to the running office (--gone removes them)
cd tools && npm install               # once, for the browser checks below
node tools/ui.mjs                     # clicks through the page: demo, live, phone
node tools/soak.mjs --live            # ten simulated minutes; also run it without --live
node tools/shots.mjs --live --ui      # pictures in tools/out/, look at them after any visual change
cd pipeline && python make.py --help  # rebuilds the room; needs requirements.txt
```

To try things without touching the real office, set `AGENT_OFFICE_DIR` to an empty folder.

## Layout

- `server/sources/*.mjs` turn one tool's messages into events. `server/events.mjs` is the event format. `server/state.mjs` turns events into agents. `server/server.mjs` serves both.
- `server/usage.mjs` counts tokens and holds plan limits. `hook/office-status.mjs` is the status line that brings the limits. `site/js/usage.js` shows them.
- `hook/office-hook.mjs` runs inside Claude Code and Codex. `server/connect.mjs` installs it.
- `site/js/sim.js` has the room's behaviour (`Office`) and the demo (`Sim`). `site/js/live.js` has the real agents (`Live`).
- `site/js/main.js` has the renderer, camera and panels. `room.js`, `people.js`, `core.js`, `screens.js`, `entrance.js` and `nav.js` have the rest.
- `pipeline/` makes `site/room.json`, `chair.json`, `clips.json`, `people.json`, `tex/` and `people/`. Never edit those by hand.
- `clients/` and `examples/` are for people's own scripts.

## Rules

- The office only watches. Never add anything that controls, approves or answers a session.
- The hook must never print, block or fail. Claude Code reads what a hook prints.
- Messages, code, answers and command arguments must not leave the hook unless `--detail` is on. A new source needs a test for that.
- Never add subscription usage and API usage together. Show a missing number as missing, not as 0, and call every cost an estimate.
- Listen on 127.0.0.1 only. Never send agent data anywhere else, and never ask for or store an API key.
- What an agent is doing comes only from the feed. Animation may lag behind it, but must never make something up. Invented content belongs in the demo.
- Running the office must not need `npm install`. Browser and Blender packages stay in `tools/` and `pipeline/`.
- Words on screen: plain, short sentences. No internal names.

## Pitfalls

- Plan coordinates are metres: x along the windows, y into the room, z up. In three.js that point is `(x, z, -y)`. `yawOf()` converts a direction.
- `site/js/nav.js` has its own list of furniture to walk around. Moving furniture in `pipeline/model.py` means changing that list, and often `PLACES` in `sim.js`.
- The page's materials are three.js materials changed by text replacement in `core.js` `patch()`. A new three.js version can break it silently, so compare pictures before and after.
- Background messages can arrive out of order. `state.mjs` handles an end that comes before its start; keep that when you change it.
- Without a graphics card, quality 3 takes over a second a frame. Use quality 2 or 1 in checks, and never judge speed there.
- After changing files in `site/tex`, `site/people` or the big JSON files, run `node tools/page-size.mjs`.

## More

- `docs/ARCHITECTURE.md`: how the parts fit together
- `docs/EVENTS.md`: the event format, for anything that feeds the office
- `docs/USAGE.md`: limits, tokens, LiteLLM
- `docs/PIPELINE.md`: how the room, light and people are made, with versions
- `docs/SETTINGS.md`: every option
- `docs/DECISIONS.md`: what was chosen and why, and what was tried
- `docs/KNOWN-GAPS.md`: what isn't done or tested
- `docs/RESEARCH.md`: the research behind the look
- Skills in `.claude/skills/`: `add-agent-source`, `change-people`, `change-room`, `test-and-measure`
