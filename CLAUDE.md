# Agent office

A 3D office that shows live AI agents as people. Local Node server, plain JavaScript page with three.js, Blender scripts for the room. No build step and no dependencies to run it.

## Commands

```bash
npm test                              # unit tests, no browser, about 2 s
node bin/office.mjs                   # opens the office in its own window, with Set up
node bin/office.mjs start             # http://127.0.0.1:4317, add /?demo or /?demo=work for the demo
node tools/crowd.mjs                  # sends made-up agents to the running office (--gone removes them)
cd tools && npm install               # once, for the browser checks below
node tools/ui.mjs                     # clicks through the page: demo, same, powerups, preview, live, outside, people, robots, offduty, phone, calm, you, yours, evidence, evidence-demo, setup, team, stopped, files, terminal, saver, lock, lockdemo (name one to run only that)
node tools/soak.mjs --live            # ten simulated minutes; also run it with --off, and with neither
node tools/shots.mjs --live --ui      # pictures in tools/out/, look at them after any visual change
node tools/memory.mjs                 # how much memory the page takes, and for what
node tools/gpu.mjs                    # what the opening and each effect cost on your graphics card
npm run preview                       # the demo as a website: makes it in tools/out/preview and opens it
cd pipeline && python make.py --help  # rebuilds the room; needs requirements.txt
```

To try things without touching the real office, set `AGENT_OFFICE_DIR` to an empty folder.

## Layout

- `server/sources/*.mjs` turn one tool's messages into events. `server/events.mjs` is the event format. `server/state.mjs` turns events into agents. `server/server.mjs` serves both.
- `server/usage.mjs` counts tokens and holds plan limits. `hook/office-status.mjs` is the status line that brings the limits. `site/js/usage.js` shows them.
- `server/work.mjs` keeps how long agents worked and waited per project, `site/js/work.js` shows it, `site/js/alerts.js` tells you when a session needs you. What all this is for: `docs/USE-CASES.md`.
- `hook/office-hook.mjs` runs inside Claude Code, Codex, Gemini CLI, Copilot CLI, Qwen Code and Antigravity. `server/connect.mjs` installs it.
- `server/control.mjs`, `hook/office-answer.mjs` and `site/js/control.js` let the user answer and write to Claude Code from the page, only after `connect --control`. See "Answering" in `docs/ARCHITECTURE.md`.
- `site/js/session.js` has the conversation and the changes of one session. `server/talk.mjs` reads the files in which each tool keeps its sessions, `server/changes.mjs` asks git. `hook/opencode-answer.mjs` answers OpenCode.
- `site/js/turn.js` says which sessions have finished and are new to you, for the list and N. Their card, **What happened**, is `recap()` in `session.js`.
- `site/js/notes.js` has the notes on lines in Changes: only in the page's memory, sent as one message that shows before.
- `site/js/evidence.js` has the image that the user shares on a session's monitor: only in this page's memory, never sent or saved. `shared()` in `screens.js` draws it, and `evidence` in `main.js` says who may have one.
- `server/terminal.mjs` and `site/js/terminal.js` have the terminals in the office, and New task, `server/kept.mjs` which ones were open when the office closed, `site/js/termlook.js` their looks, `site/js/termkeys.js` their keys, `site/js/termset.js` Settings, Terminal, `server/termconf.mjs` the file `terminal.conf`. `hook/office-opencode.mjs` is the plugin that runs inside OpenCode, `server/sources/tools.mjs` the words for steps that several tools share.
- `server/tasks.mjs` and `site/js/board.js` have the task board. The copies (git worktrees) are in `server/changes.mjs`.
- `server/remote.mjs`, `server/cert.mjs` and `site/phone/` have the page for a phone, `server/turns.mjs` what a turn did in numbers, `site/js/lines.js` the lines that an edit changes. `server/tray.mjs` has the icon near the clock, `server/autostart.mjs` starting with the computer, `site/js/voice.js` speaking.
- `server/lock.mjs` and `site/js/lock.js` have the screen lock.
- `server/plugins.mjs`, `site/plugin/` and `site/js/plugins.js` have plugins, see `docs/PLUGINS.md`.
- `server/update.mjs` looks for a newer version, `site/js/update.js` shows it.
- `server/setup.mjs` and `site/js/setup.js` have Set up, for the page and the commands. `server/window.mjs` opens the window, `server/runtime.mjs` keeps the installed app's hooks in a place that stays, `pack/` builds the installers.
- `site/js/opening.js` and `#load` in `index.html` have the opening, `tools/opening.mjs` takes its two pictures (again after the room, light or first view changed). `server/machine.mjs` and `site/js/machine.js` show how busy the computer is.
- `server/costs.mjs` asks LiteLLM every 4 hours and keeps budgets, `site/js/costs.js` shows them. `server/brief.mjs` and `site/js/brief.js` have the brief, `server/replay.mjs` and `site/js/replay.js` the replay.
- `server/github.mjs` and `site/js/pulls.js` have pull requests, `server/phone.mjs` the message to a phone, `server/project.mjs` a session's project name. Other computers: `computers` and `join` in `bin/office.mjs`, `take()` in `server.mjs`.
- `site/js/team.js` has the rows of the list and how many helpers of one session get a person, `site/js/teamsign.js` the sign over the desk of a big team and the dots to its helpers.
- `site/js/side.js` folds the sidebar away and has the edge that makes the panels at the right wider. `site/js/clock.js` has the clock, in the same box as `machine.js`. `server/radio.mjs` and `site/js/fun/radio.js` have the radio.
- `site/js/palette.js` has search (Ctrl+K), `site/js/activity.js` the activity feed, `site/js/focus.js` the focus timer.
- `tools/preview.mjs` makes the preview for a website, with `tools/tight.mjs` for smaller packed files (`site/js/tight.js` reads them), `.github/workflows/preview.yml` publishes it, `PREVIEW` in `site/js/office.js` says that the page is one. `pipeline/preview_pictures.py` makes its smaller pictures, for phones, into `tools/light/`, which isn't in git.
- `site/js/yours.js` has moods, presenting, walls, pictures, alert rules and the file with the user's choices.
- `site/js/you.js` is the user's own character (Walk).
- `site/js/sim.js` has the room's behaviour (`Office`). `site/js/live.js` has the agents (`Live`). `site/js/demo.js` is the demo's invented office program, and `site/js/office.js` chooses between it and the real one.
- `site/js/fun/` has the office off duty: activities, games, sound, and its part of the page. See `docs/OFF-DUTY.md`.
- `site/js/robot/` has the coffee robot, the tray robot, the fleet screen and what the electronics lab shows. `server/roles.mjs` and `site/js/roles.js` have the roles. See `docs/ROBOTS.md`.
- `site/js/main.js` has the renderer, camera and panels. `fx.js` has light shafts, reflections on tables and motion blur, `air.js` steam, smoke, water and dust. `cast.js` has the list of characters and what the user chose, `who.js` the window for choosing. `room.js`, `people.js`, `core.js`, `screens.js`, `entrance.js` and `nav.js` have the rest. All styles are in `site/index.html`.
- `site/js/town.js` has the city outside, `outside.js` the building seen from there, `ground.js` the ground floor and its staff, `street.js` where things are. All of it is made by code: no pictures, no models. The staff are never agents and not in `sim.all`. The city and the terrace exist only with Surroundings on (`LOOK.outside`), and `beyond()` in `main.js` draws them only where they can be seen.
- `pipeline/` makes `site/room.bin`, `chair.bin`, `clips.bin`, `play.bin`, `robot.bin`, `tex/` and `people/`. Never edit those by hand. `tools/faces.mjs` takes the small pictures of people, `*_face.webp`. The office is in `model.py`, the electronics lab in `lab.py`, the lobby with the lift in `lobby.py`.
- `site/icon.svg` is the logo: the letters a and o overlapping, the o in orange. `node tools/icon.mjs` makes `pack/icon*.png` from it, `server/tray-linux.js` draws a plain version for the icon near the clock.
- `site/contributors.json` and the pictures in `README.md` are written by `tools/contributors.mjs`, after every merge by the workflow `contributors`. Never edit them by hand.
- `clients/` and `examples/` are for people's own scripts.
- `update/update.mjs` brings an older folder up to date. `tools/make-update.mjs` packs it.

## Rules

- The office only watches, unless the user chose `connect --control`. Then a session gets exactly what the user clicked or wrote, and nothing else: no answer by default, by timer or from an alert, no "always allow". The whole request is shown before it can be allowed.
- What is asked and answered stays in memory: never in a file, the log, `/api/state` or `/api/stream`. The page's key is made at each start and never written to a file, because agents can read files. The token in `config.json` must not be enough to answer. `/api/setup` needs the page's key too, and a command line gets only a code that works once.
- `hook/office-hook.mjs` must never print, block or fail. Claude Code reads what a hook prints. The one exception: for Antigravity it prints `{}`, which means "no opinion". `hook/office-answer.mjs` may wait and print, but only the user's answer, and it leaves at once for `claude -p` (not for Remote Control, where the user is there) and when anything is wrong.
- Messages, code, answers and command arguments must not leave the hook unless `--detail` is on (or, for an open question, `--control`). A new source needs a test for that.
- A conversation and a folder's changes are read only when the user opens them, only for the page's key, and never kept, logged or put into `/api/state`. Undo goes into git's stash, never away. Undo and commit take only files that are still as the user saw them, and not while somebody works in that folder.
- A message is typed into a terminal only when that tool was started there by the office, its turn is over and nothing is asked, checked again right before Enter: Enter would say yes to a question.
- A link in a terminal may be printed by an agent: a click on a file never starts a program, see `place()` in `server/window.mjs`. A file dropped on a terminal is the only thing from a terminal that is written down: a copy in `dropped/`, for the user alone, deleted with that terminal.
- `terminals.json` says which terminals were open: the tool, the account's folder, the folder, the session's id and times, never what was typed or shown. Nothing in it starts without a click, and a click opens only that tool in that folder with that session.
- `terminal.conf` holds only looks. Never let it start a program, type a text or set a key: agents can write files. A new line in it goes into `KNOWN` and `LINES` in `termlook.js`, and is checked there.
- The board's words are in `tasks.json`, because the user put them there. What may start by itself is only in memory, and only what was on the board when the user switched it on. A task never answers a question, and a copy or a branch with work that isn't in the project is never deleted.
- A terminal opens only for the page's key, never for the token. What is typed and shown stays in memory and goes to that page only. The page runs only its own scripts (`policy()` in `server.mjs`): don't loosen that.
- Never add subscription usage and API usage together. Show a missing number as missing, not as 0, and call every cost an estimate.
- Work time is the agents' time, never called yours. Leave uncertain time out. A summary or file for one project never names another one. An alert names the session and nothing else: it can show on a shared screen. An alert about costs or limits names no project and no amount.
- Listen on 127.0.0.1 only. The one exception is the phone page, on one address of the user's own network, encrypted, off at every start, and switched on only with the page's key. It answers questions, takes messages, stops a session, puts a task on the board that never starts by itself, and shows numbers of the day. It gets projects by name, never a path. Never give it terminals, files, conversations or settings.
- While it's locked, the office program refuses a page everything that isn't in `GOES_ON` in `server.mjs`: never rely on the page to hide it. The lock screen gets a number and no name. The password is never kept, logged or sent back. Tools and hooks go on.
- A plugin gets what the room shows, through `view()` in `site/js/plugins.js`, and returns text. Never give it a page, a connection, ids, questions or the key. The yes to one exact version stays in the browser, never in a file.
- Speech goes into a text field and is never sent by itself. Say on screen when it leaves the computer.
- The radio asks a station only after a click, with the page's key, and sends nothing but `agent-office`. A station gets built in only when its terms allow playing in other programs. All others are links to their own pages.
- Never print the page's key in `app --background`: the output can end up in a log.
- Never send agent data anywhere else, and never ask for or store an API key. Two exceptions, both only when the user set them up: the phone gets "A session needs you" or "may be stuck" and never a name, and `gh` is asked about the repositories the user listed. The look for a new version goes to GitHub too: it adds nothing about the user, installs nothing, and can be switched off. Another computer comes in through a tunnel, with a key that is good for events only.
- Panels, windows and pop-ups are all the same frosted glass: use the variables `--glass`, `--thick`, `--box`, `--edge` and `--lift` in the styles, never a colour of your own. Small grey text must stay readable over a dark and a bright room. A running terminal stays solid, and with Light quality everything does. A window is `dialog.win` with `.wh` (title, close), `.wb` (scrolls) and `.wf` (what you can do). Rows that belong together go in a `.box`. A setting goes into a section of Settings (`site/js/windows.js`), not into a new window. Colour is for states and for what needs the user, not for decoration.
- The demo is the live office with invented data. Never write `if demo` for what a button or a person does: add the answer to `demo.js`. All requests go through `call()` in `office.js`. `node tools/ui.mjs same` compares the buttons.
- What an agent is doing comes only from the feed. Animation may lag behind it, but must never make something up. Invented content belongs in the demo, or to people who are off duty.
- The preview is the demo and nothing else: it never asks an office program, and nothing on it may need one. Hide such a thing with `.nopreview`. Only the published website may count visits, with `tools/counter.js`: never the app, never what somebody does, and the page says so.
- What the user types or saves goes into `localStorage` under `place(…)`, so that the demo never mixes with their own.
- A click on a quick reply may send only its own words, never what the user was writing.
- A replay shows saved events only, always says it's a replay, and ends when a real session starts or needs the user. While presenting, `Mask` in `yours.js` takes names out of the feed: anything new that shows a project must take its data from there or be hidden by `.present`.
- Off-duty people are never agents. They have `a.off`, a first name and `a.says`, and no id, task, state, usage or desk of their own (`a.home`). They stay out of `stats`, the counts, `#list` and the board of sessions, and their tags look different. When you count or list agents, use `sim.real`, not `sim.agents`.
- A session that starts gets a person at once, whatever that person was doing. Nothing off duty may delay it.
- The user's character is `sim.you`, never in `sim.agents`. Use `sim.all` only for bodies: drawing, looks, walking around each other. It never moves a session's person, and gives up its seat when a session needs it.
- Robots only serve people. They never read or delay a session, and the tray robot never visits or distracts somebody whose session works. Someone whose session works gets a coffee only when the user asks for it. Robot data on screen says "Simulated".
- A role comes only from the user's `roles.json`, or from an event's `job`. Never guess one. The folder's path stays in the hook, and only the role is sent.
- Characters are looks and nothing more. A choice stays in the browser under a name that's on the page anyway (project, kind of helper), never a folder path or an id. It must not touch or delay a session.
- Running the office must not need `npm install`. Browser and Blender packages stay in `tools/` and `pipeline/`.
- The project is under MIT, © Iskandar Putra. Keep `LICENSE`, `site/LICENSE.txt` (the same text) and the credits in About. Work by others needs a licence that allows changing, sharing and selling, a line in `LICENSES.md` and a credit in About.
- Words on screen: plain, short sentences. No internal names.

## Pitfalls

- Plan coordinates are metres: x along the windows, y into the room, z up. In three.js that point is `(x, z, -y)`. `yawOf()` converts a direction.
- `site/js/nav.js` has its own list of furniture to walk around. Moving furniture in `pipeline/model.py` means changing that list, and often `PLACES` in `sim.js`.
- The terrace (z above 0) and the office are on one walking map but on two floors. `route()` never joins them: people go through `across()` in `sim.js`, robots stay upstairs. Whatever looks for people near it must check `sim.level()` or `sim.below()`.
- The page's materials are three.js materials changed by text replacement in `core.js` `patch()`. A new three.js version can break it silently, so compare pictures before and after.
- The sun's shadow map is read as plain depth (`BasicShadowMap`): `core.js` makes the shadows soft, and `fx.js` and `air.js` look up what is in the sun. Another shadow type breaks all three.
- Materials of the room write how smooth they are into the picture's alpha, for the reflections in `fx.js`. A new opaque material without `patch()` leaves 1, which means none.
- Copilot CLI refuses a step when a hook before it fails, so its command ends with `|| true`. Its `permissionRequest` also comes for steps it allows itself: only the notification counts as a question.
- Background messages can arrive out of order. `state.mjs` handles an end that comes before its start; keep that when you change it.
- The checks draw on the graphics card with the installed Chrome. `SOFT=1` draws on the processor instead, which takes about 4 cores.
- `tex()` in `core.js` closes a picture once it's on the graphics card: `t.image` is null then. Whatever needs its pixels must take them before.
- Without a graphics card, quality 3 takes over a second a frame. Use quality 2 or 1 in checks, and never judge speed there.
- Somebody off duty may sit in any free chair. A new session can still get that chair, and then that person becomes its agent, see `freeSeat()` and `call()` in `live.js`.
- With Saver (`rest()` in `main.js`) `frame()` doesn't run. Whatever the list at the left needs must come from the feed or from `aside()`, not from a frame.
- An activity can be cut off at any `yield`. Clean up in `tidy()` in `fun/fun.js`, not at the end of the activity.
- A movement that keeps a bone still doesn't write it again each frame. Changes made to bones after it add up unless they're undone, see `Untouched` in `fun/moves.js`.
- The shoulders hang from the neck in the people's skeleton. Turning the neck after the hands were placed moves the hands; `aim()` in `people.js` turns only the head then.
- The coffee robot's feet stay planted only if it turns slowly (1.15 radians a second) and its hand targets move without jumps.
- Ten characters load at the start, the others while the page runs. `lib.avatars` holds only some of them: ask `lib.has()`, or use `look()` in `sim.js`, which waits. A new person never waits for a picture.
- A person's body can be replaced at any moment (`wear()` in `people.js`). Don't keep bones or meshes of `a.p` from one frame to the next, unless a `hook` is set or the body moves into a chair: `can()` waits for those.
- While the page loads, its code blocks drawing for seconds. In the opening only `opacity` and `transform` may move, by CSS animation; anything moved by code stands still then.
- After changing files in `site/tex`, `site/people` or the big JSON files, run `node tools/page-size.mjs`.

## More

- `README.md` is the short front page: keep it that way. What a feature does goes into `docs/GUIDE.md`
- `docs/USE-CASES.md`: who it's for and how they use it. Check a new feature against it
- `docs/ARCHITECTURE.md`: how the parts fit together
- `docs/OFF-DUTY.md`: what people do when no session needs them, and how to add to it (skill: `off-duty`)
- `docs/ROBOTS.md`: the robots, the coffee service, roles, and how to connect real robots (skill: `robots-and-roles`)
- `docs/APPS.md`: the installers, and how to release
- `docs/PLUGINS.md`: how to write a plugin
- `docs/EVENTS.md`: the event format, for anything that feeds the office
- `docs/USAGE.md`: limits, tokens, LiteLLM
- `docs/PICTURE.md`: every picture effect, where it is and what it can't do (skill: `change-picture`)
- `docs/PIPELINE.md`: how the room, light and people are made, with versions
- `docs/SETTINGS.md`: every option
- `docs/DECISIONS.md`: what was chosen and why, and what was tried
- `docs/KNOWN-GAPS.md`: what isn't done or tested
- `docs/RESEARCH.md`: the research behind the look
- Skills in `.claude/skills/`: `add-agent-source`, `change-people`, `change-picture`, `change-room`, `off-duty`, `robots-and-roles`, `test-and-measure`
