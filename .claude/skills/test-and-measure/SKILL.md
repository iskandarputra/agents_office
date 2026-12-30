---
name: test-and-measure
description: Test the Agent office and measure how smoothly it runs. Use before finishing any change, when something looks wrong or slow, or after updating three.js, Claude Code or Codex.
---

# Test and measure

| After changing | Run |
|---|---|
| `server/`, `hook/`, `bin/`, `clients/` | `npm test` |
| `site/index.html`, `main.js`, `feed.js`, `usage.js`, `work.js`, `alerts.js` | `node tools/ui.mjs` |
| `sim.js`, `live.js`, `people.js`, `nav.js` | `node tools/soak.mjs` and `node tools/soak.mjs --live --seed 3` |
| `palette.js`, `activity.js`, `focus.js` | `npm test`, `node tools/ui.mjs powerups` |
| `tools/preview.mjs`, `opening.js`, `office.js` | `npm test`, `node tools/ui.mjs preview` |
| `cast.js`, `who.js`, `site/people/` | `npm test`, `node tools/ui.mjs people`, and `node tools/soak.mjs` with `--live` and with `--off` |
| `fx.js`, `air.js`, `core.js` | `node tools/ui.mjs demo`, then pictures with `--quality 3`, by day and `--evening` |
| `site/js/fun/` | `node tools/ui.mjs offduty`, `node tools/soak.mjs --off`, and `node tools/soak.mjs --live` with `--mode quiet` too |
| `site/js/robot/`, `roles.js` | `node tools/ui.mjs robots`, and `node tools/soak.mjs` plain, with `--live` and with `--off` |
| `update/`, or before you hand out a version | `npm test`, then the steps under "A new version" |
| Anything you can see | `node tools/shots.mjs`, then look at the pictures |

Run `npm install` in `tools/` once. On Linux with an Intel or AMD processor a small browser comes with it. Elsewhere, set `CHROME` to your Chrome's path.

## Pictures

```bash
node tools/shots.mjs                              # seven views, demo
node tools/shots.mjs --live --ui                  # seven views, with live agents and panels
node tools/shots.mjs --evening
node tools/shots.mjs --person Ben --dist 0.9 --quality 3
node tools/shots.mjs --at 13,1.7,6.7 --to 17.6,1.3,7.9
```

They go to `tools/out/`. Before a risky change, copy the folder to compare afterwards. Look for sunlight in corners, dark seams, floating objects, flat faces, text that is cut off.

## Speed

```bash
node tools/speed.mjs --chrome      # opens your own Chrome, uses your graphics card
node tools/gpu.mjs                 # the same card without a window: what each effect costs, and what the opening waits for
```

- The aim is under 16 ms a frame at quality 3 on a computer with its own graphics card, and at quality 1 or 2 on a laptop.
- Without `--chrome` it draws on the processor. Those numbers say nothing about a real computer, except when you compare before and after on the same machine.
- While you use it, the About window shows the frame rate and quality.
- Usual costs, largest first: resolution, contact shadows, floor reflection, sun shadow, number of people. Turn them off in the browser console to compare: `office.Q.ao = false`, `office.Q.level = 2; office.size()`.

## A new version

1. Raise `version` in `package.json` and `CITATION.cff`.
2. `node tools/make-update.mjs ../the-old-version ../agent-office-update` packs the update.
3. Try it on copies: an untouched old version, one with your own edit, and one that is connected. Then run it with `--undo`.

## With the real tools

Unit tests use recordings. After a new version of Claude Code or Codex, also try the real thing with a separate settings folder:

```bash
export AGENT_OFFICE_DIR=/tmp/office-try CLAUDE_CONFIG_DIR=/tmp/claude-try
mkdir -p /tmp/claude-try && node bin/office.mjs connect && node bin/office.mjs start --port 4400 &
claude          # sign in, ask it to read a file, run a command, and use a helper
node bin/office.mjs status
cut -c1-200 /tmp/office-try/events.jsonl
```

You should see it arrive, work, ask, finish and leave. None of your words should be in the file. Then open Usage: the number of requests in `usage.jsonl` should match what you did, and limits should show after the first answer on a subscription.

To check answering from the page, use `connect --control` there and open the link with `#key=`. In Claude Code's normal permission mode, try: allow, refuse with a note, a question with choices, an answer in the terminal while the page shows it too, a message after a turn. `claude -p` must finish as fast as without it, and no `office-answer.mjs` may be left after you close the terminal.

## After updating three.js

Change the version in `tools/package.json` and `pipeline/people/package.json`, run `npm install` in `tools/`, then `node tools/vendor.mjs`. `patch()` in `core.js` replaces pieces of three.js' own shader text. If a piece was renamed, nothing fails, but the light looks wrong. Compare pictures from before.
