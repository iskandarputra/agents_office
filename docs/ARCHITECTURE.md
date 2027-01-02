# How it fits together

```
Claude Code ─┐ hook/office-hook.mjs       server/server.mjs                       site/js
Codex ───────┤  (server/sources/*)   ┌──────────────────────────┐   ┌─────────────────────────────────┐
             ├──── POST /api/events ─► events.mjs   check, trim  │   │ feed.js   receives the picture  │
Your scripts ┘  (clients, "send")    │ state.mjs    who does what├──►│ live.js   moves the people      │
                                     │ events.jsonl  last 12 h   │SSE│ main.js   draws, camera, panels │
                                     └──────────────────────────┘   └─────────────────────────────────┘
```

1. Something happens in a session. Claude Code runs `hook/office-hook.mjs` in the background and gives it the details.
2. The hook keeps a short description ("Editing cart.ts"), drops the rest, and sends an event to `127.0.0.1`.
3. `events.mjs` checks the event. `state.mjs` works out each agent's state from the events. This is the only place that decides what an agent is doing.
4. The page gets the whole picture again after every change, over one open connection (`/api/stream`). There are no partial updates to merge.
5. `live.js` compares the picture with the people in the room and lets the bodies catch up.

## Server

| File | Job |
|---|---|
| `bin/office.mjs` | The commands |
| `server/paths.mjs` | Where the office keeps its files; creates the token |
| `server/connect.mjs` | Adds and removes hook entries in `settings.json` or `hooks.json`, with a backup |
| `server/sources/claude-code.mjs` | Claude Code message to events; also names providers |
| `server/sources/codex.mjs` | The same for Codex, with its own tool names |
| `server/sources/antigravity.mjs` | The same for the Antigravity CLI |
| `server/sources/gemini.mjs`, `qwen.mjs`, `copilot.mjs` | The same for these. `tools.mjs` has the words for steps they share |
| `server/sources/opencode.mjs`, `hook/office-opencode.mjs` | OpenCode has plugins instead of hooks: ours runs inside it and sends events itself |
| `server/terminal.mjs` | The terminals in the office |
| `server/tasks.mjs` | The task board: what is to do, runs and is done |
| `server/remote.mjs`, `cert.mjs`, `site/phone/` | The page for your phone, its certificate |
| `server/tray.mjs`, `tray-linux.js`, `pack/Tray.swift`, `pack/Start.cs` | The icon near the clock |
| `server/autostart.mjs` | Starting with the computer |
| `server/plugins.mjs`, `site/plugin/`, `site/js/plugins.js` | Plugins, see `docs/PLUGINS.md` |
| `server/update.mjs` | Looks for a newer version on GitHub, every 15 minutes, and notices when a newer one is installed than the one that runs |
| `server/radio.mjs` | Plays one station's stream. The page may load only from the office, so the sound comes through here. Needs the page's key; the address it gives back is random and good for that station only |
| `server/control.mjs` | Open questions and messages from the page, in memory only |
| `hook/office-answer.mjs` | Waits inside Claude Code for your answer or message |
| `server/roles.mjs` | The role you chose for a folder. Runs in the hook, see `docs/ROBOTS.md` |
| `server/events.mjs` | The event format. Unknown fields are dropped here |
| `server/state.mjs` | Events to agents. `RULES` holds the time limits |
| `server/usage.mjs`, `server/sources/telemetry.mjs`, `litellm.mjs`, `codex-account.mjs` | Limits and tokens, see `docs/USAGE.md` |
| `server/work.mjs` | Time worked and waited per project, see `docs/USAGE.md` |
| `server/costs.mjs` | Asks LiteLLM every few hours, keeps costs and budgets, see `docs/USAGE.md` |
| `server/brief.mjs` | What happened since you last looked, and milestones |
| `server/replay.mjs` | The saved events of 12 hours as at most about 120 pictures of the office |
| `server/server.mjs` | Web server, live stream, activity log |

**Addresses.** `POST /api/events` needs the token. `GET /api/state` gives the picture once, `GET /api/stream` keeps sending it. `GET /api/usage` gives limits and tokens, `GET /api/work` time per project. `GET /api/costs`, `/api/notices`, `/api/brief`, `/api/github` and `/api/replay` serve the views with those names. `POST /api/costs/settings` and `/check` work only from the office's own page. Everything else is a file from `site/`.

**Protection.** The server listens on 127.0.0.1 only. It refuses other host names (so a website can't reach it through a trick address), and refuses `/api/` requests that a browser marks as coming from another site. Events need the token from `config.json`, which only your user account can read. Every request, also the part after its body has arrived, runs in `guard()` in `server.mjs`: an error there answers that one request with 500 and never closes the office.

**Answering.** Only with `connect --control`. `office-answer.mjs ask` is a `PermissionRequest` hook. It posts the question to `/api/control/ask`, which stays open until you answer; if you answer in the terminal first, Claude Code ends the hook and the question goes from the page. `office-answer.mjs wait` starts in the background after each turn (`asyncRewake`) and holds `/api/control/wait` open; a message ends it with exit code 2, which wakes the session. Both use the token. The page reads `GET /api/control` and posts to `/answer` and `/say` with the header `x-office-key`. The stream carries only a string that changes when there is something new to fetch. If the office is closed, both hooks try again every 2 seconds. The office keeps only the newest `wait` of a session; while it is closed, a file `waiting-…` next to `config.json` with the newest one's process number tells the others to leave. Its name is a hash of the session's id, and it goes when that `wait` ends.

**One session.** `POST /api/control/talk`, `/last` (only what you asked last and its last message, with the numbers of that turn), `/changes`, `/undo`, `/back`, `/commit`, `/say` and `/stop` work on `{ session }`, with `x-office-key`. Notes on changed lines (`site/js/notes.js`) are only in the page and go out through `/say`. `talk.mjs` finds the file or, for OpenCode, the database in which the tool keeps that session, and reads its end. The folder comes from there or from the terminal; it isn't in the events. `changes.mjs` runs git with paths taken literally and without the project's own diff programs. Each file carries a mark of its size and time, so what changed after you looked can't be undone or committed.

**A new task** is `POST /api/terminal/open` with `task`, which the tool gets as its first message (`ASK` in `terminal.mjs`), or `again` to go on with the last session. On Windows it's typed once the session shows up, because `cmd` would read parts of a text as commands. `say` goes to the waiting hook if there is one, and otherwise types into the terminal as a paste, looks once more that nothing is asked, and presses Enter.

**Accounts.** `accounts()` in `setup.mjs` lists the settings folders of a tool. The page names one by its folder, and only a folder in that list is taken. A terminal starts the tool with `CLAUDE_CONFIG_DIR` or `CODEX_HOME` set to it, after your shell's own files. For the main account the variable is taken away, because a tool looks in other places once it's set.

**The board.** `GET /api/tasks` and `POST /add`, `/start`, `/remove`, `/bring` and `/night` need `x-office-key`. A task runs in a terminal like any other session. `Tasks.look()` runs every 2 seconds: a step is over when its session has had a turn, asks nothing, has no helper and was calm for 5 seconds. Then the next step starts, in the same folder. `night()` keeps in memory which tasks may start by themselves, and `next()` starts them one at a time. One that waits for you doesn't stop the others, but keeps its folder. The stream carries only a number that changes with the board.

**Copies.** `copy()` in `changes.mjs` makes a git worktree in `.agent-office/` inside the project, on a branch `office/…`, and lists that folder in `.git/info/exclude`. `bring()` merges the branch and takes the merge back when it doesn't fit. `drop()` never forces: files that aren't committed keep the copy, and commits that aren't in the project keep the branch.

**The hook** speaks to the office through `node:net`: loading `node:http` alone took longer than all of its own code.

**The lock.** `Lock` in `lock.mjs` keeps a scrypt hash and decides when it's locked: pages say `POST /api/lock/here` when they are used. While it's locked, `handle()` answers 423 to everything but `GOES_ON`, the page's files and `/api/lock`; `/api/state` and the feed have no agents, and the terminals' streams end. The page's key stays the same and counts again afterwards. `open` needs the password, `now`, `here` and `set` the page's key. `shut` and `reset` take the token, for the command line, and give nothing back.

**The phone page.** `POST /api/setup/remote` needs the page's key and starts a second server: HTTPS, on one address of your own network. What it has is listed in `remote.mjs`, and nothing of the main server. `Key` in `control.mjs` gives it a key of its own for a code that works once; a second use takes the key from both. It hands answers to the same `Control.answer()` and messages to the same `say` as the page. `cert.mjs` writes the certificate, because Node can sign but not make one.

**The icon** is a separate small program, because Node can't draw one. It gets one line, `number <tab> text <tab> name of Quit`, and says `open` or `quit`. It ends when its input ends. **Started with the computer**, `app --background` opens no window and prints nothing: a printed link would put the key into a log.

**Plugins** are served as a page with `Content-Security-Policy: sandbox`, framed without `allow-same-origin`. The page has only our script (`site/plugin/frame.js`), which runs the plugin in a worker and draws the blocks it answers with. A worker has no WebRTC, which a policy can't block in every browser.

**OpenCode answers** through its plugin (`hook/opencode-answer.mjs`): it posts to `/api/control/ask` and `/wait` like Claude Code's hook, and hands your answer to OpenCode with the client that plugins get.

**Terminals.** `server/terminal.mjs` starts them: with `script`, which Linux and macOS have, or with node-pty in the Windows app. `/api/terminal` answers only with `x-office-key`, for reading too, so the token isn't enough. `GET /stream` sends what they show, `/folders?at=` lists a folder's folders and `/folders?find=` searches your own files by folder name (kept in memory for a minute), `POST /open`, `/write`, `/size` and `/close` do the rest. The last 400 kB of each stay in memory for a page that opens later. A terminal has `AGENT_OFFICE_TERMINAL` in its environment; the hooks pass it on as `term`, and that is how a person leads to their terminal. When one ends, its sessions leave.

**What the page may run.** The page comes with a Content-Security-Policy: only its own files, and the inline scripts by their hash. A name from the feed can't become code that uses the key.

**States.** `need` (waiting for you), `quiet` (silent for too long, so unknown), `work` (a tool is running), `think` (in a turn, no tool), `failed`, `idle` (turn over). When several apply, `settle()` picks the first in this order.

**Restart.** The log is replayed when the server starts, so the room is as you left it. Sessions that ran in the office's terminals leave, because they ended with it. `server/kept.mjs` keeps which ones were open, in `terminals.json`, written at each change. `POST /api/terminal/carry` opens one again.

## The app and Set up

- `node bin/office.mjs` starts the office and opens it with `server/window.mjs`: a window of the Chrome, Edge or Brave that is there, or else the usual browser.
- A command line can be read by other programs, so the window gets a code, not the key. `Control.once()` makes it, and the page swaps it at `/api/open`. It works once, for a minute. If it's used a second time, the key is replaced and nobody has it.
- The running program gives its key to nobody. Opening the office again therefore ends the old one (`/api/quit`, with the token) and starts afresh. If terminals run in it, it isn't ended: it opens the new window itself, with a new code.
- `site/js/windows.js` has what all windows share, and Settings: each section is a dialog of its own, and the list of sections moves into the open one.
- `site/js/setup.js` is the page, `server/setup.mjs` does the work, also for the commands. `/api/setup` needs the page's key, for reading too: a computer that comes in through a tunnel can open the page, but must not change anything here.
- `pack/build.mjs` puts Node and the office into an installer, `.github/workflows/apps.yml` builds and tries each on its own system. See [APPS.md](APPS.md). `server/runtime.mjs` copies the hooks to a place that stays, for the AppImage and macOS.

## Page

| File | Job |
|---|---|
| `main.js` | Renderer, picture effects, quality steps, camera, list, panel, name tags, start-up |
| `opening.js` | What the page says while it loads. The picture is the room itself, taken by `tools/opening.mjs` from where the camera starts. The bar goes by how long the last start took on this browser |
| `machine.js` | How busy the computer is, top right. Asks `/api/machine` every 3 seconds while the page is visible. `server/machine.mjs` measures only then, and keeps nothing |
| `side.js` | Folds the sidebar away and back, and remembers it in the browser |
| `palette.js` | Search (Ctrl+K). It only presses what's on the page already |
| `activity.js` | The feed's window, how long sessions waited, and what happens when one finishes. From the masked feed, only in memory |
| `focus.js` | The focus timer |
| `clock.js` | Time and date in the same box, and the time in other cities |
| `feed.js` | Live connection. Swap it to use another backend |
| `office.js` | `call()`: every request to the office program goes through it |
| `PREVIEW` in `office.js` | True on a website made by `tools/preview.mjs`: always the demo, no question to an office program. Such pages have `data-preview` on `<html>`; `.ispreview` and `.nopreview` show and hide things there. `robot.bin` and `play.bin` come after the opening there (`followUp()` in `main.js`), and `tight.js` reads the files that `tools/tight.mjs` wrote closer |
| `demo.js` | `DemoOffice`: the demo's invented office program. It has the feed, the terminals, the board, questions, conversations and settings, and answers like `server.mjs`. The rest of the page can't tell the difference |
| `sim.js` | `Office`: seats, walking, sitting, props |
| `live.js` | `Live`: real agents on top of `Office`. Door, seats, poses for each kind of work |
| `people.js` | `Person`: model, animation, hands on the keyboard, gaze, blinking |
| `usage.js` | Limits in the corner, and the Usage view |
| `work.js` | The Work view: time per project, summary, CSV |
| `costs.js` | The API costs view, and the same on a wall |
| `brief.js` | The brief and who brings it, milestones |
| `replay.js` | Plays the last hours. The real feed goes on behind it and ends it when a session starts or needs you |
| `yours.js` | Moods, presenting (`Mask`), walls, pictures, alert rules, saving and loading choices |
| `alerts.js` | The tab's title and the browser's alerts |
| `control.js` | Answering and writing in the panel |
| `update.js` | Says that there's a newer version, and what to do with its file. Asks `/api/update`, never GitHub |
| `session.js` | The conversation and the changes of one session |
| `terminal.js` | The terminals, drawn with xterm.js, which loads on first use. At most two show at once |
| `rest()` in `main.js` | Saver. A large terminal stops the page's drawing loop. A timer refreshes the list at the left twice a second, and moves people only while someone whose session ended is still on the way out |
| `lock.js` | The lock screen, its button, and Settings, Lock |
| `termlook.js`, `termset.js` | How they look: every setting with what it allows, and Settings, Terminal. `server/termconf.mjs` reads `terminal.conf` and Ghostty's settings with the same list, and sends the page only cleaned values |
| `termlook.js` | The terminal's colours, sizes and height, and keeping them in the browser |
| `you.js` | Your own character: walking, both cameras, what you can do with people and things |
| `nav.js` | Free floor as a 10 cm grid, and paths across it |
| `room.js` | Loads the room, glass, view outside, sunlight |
| `core.js` | Reads the packed files, and the shared material code (light maps, probes, skin) |
| `screens.js` | Monitors, wall board, meeting screen, whiteboard, pictures |
| `entrance.js` | The glass door, the lift in the lobby, the signs |
| `fx.js` | Light shafts, reflections on tables and metal, motion blur |
| `air.js` | Steam, solder smoke, running water, dust in the sun |
| `cast.js` | The 65 characters, who you chose for a project or for the office, and the order in which the others turn up |
| `who.js` | The window where you choose |
| `fun/` | The office off duty, see `docs/OFF-DUTY.md` |
| `robot/`, `roles.js` | Both robots, fleet screen, the lab's displays and roles, see `docs/ROBOTS.md` |

**Behaviour** is written as generator functions. `*life(a)` is one person's day; each `yield` waits for the next frame and returns the seconds that passed. `yield* this.walk(a, x, z, yaw)` runs until they arrive.

**One frame:** `sim.update()` moves everyone, `person.post()` corrects hands, gaze and eyelids, `moveCamera()` eases the camera, the sun shadow and the floor reflection are drawn, then the room, contact shadows, glow and colour grading.

**Light** comes from four places:

| Light | How | Moves with the day slider |
|---|---|---|
| Sun, direct | Live, with shadows from people and chairs | yes |
| Sky, and sunlight after its first bounce | Light maps `lm_*_D.jpg`, or per vertex for small parts | yes |
| Party colours and mirror ball | `mood()` and `spots()` in `core.js` tint the lamp light by place, with no extra lamps | no |
| Lamps | Light maps `lm_*_L.jpg`, or per vertex | gets stronger in the evening |
| Light on people and chairs | 19 × 9 × 3 grid of probes, six directions each | both |

**Quality** starts at 3 and steps down when frames are slow. 3 has contact shadows and full resolution. 2 has a smaller reflection. 1 has no floor reflection and a lower resolution. See `size()` in `main.js`.

**For tests,** set `window.__test` before the page loads. `window.office` then gives access to everything. In the demo, `?demo=work` opens the working day and `?demo` the office off duty. Options: `q` (quality), `manual` (draw only when told), `dpr`, `samples`, `cube`, `view`, `demo`.
