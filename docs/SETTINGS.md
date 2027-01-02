# Settings

## Commands

| Command | Options |
|---|---|
| none, or `app` | Opens the office in its own window, and starts it first if needed. `--port 4400`, `--no-window` (prints a link instead) |
| `start` | `--port 4400` (remembered). Runs the office and opens nothing |
| `stop` | `--port 4400`, if it isn't the usual one. Closes the office that went on after its window was closed |
| `connect [claude\|codex\|opencode\|gemini\|copilot\|qwen\|agy]` | `--dir FOLDER` (repeat it for more accounts), `--account NAME`, `--detail`, `--no-usage`, `--control` (Claude Code and OpenCode) |
| `disconnect [claude\|codex\|opencode\|gemini\|copilot\|qwen\|agy]` | `--dir FOLDER`. Without options it disconnects everything |
| `phone [new\|ADDRESS\|test\|off]` | `--quiet 22-7`. A message to your phone, see below |
| `github OWNER/NAME ...` | Repositories whose pull requests show. `github off` stops it |
| `computers [add\|remove NAME]` | Other computers whose sessions show here |
| `join NAME`, `leave` | On such a computer: `--key` and `--port`, as `computers add` prints them |
| `lock [now\|reset]` | Whether the screen lock is on. `now` locks the running office, `reset` takes the lock and its password off |
| `roles` | Makes `roles.json`, or lists the roles in it |
| `status` | |
| `settings [claude\|codex\|opencode\|gemini\|copilot\|qwen\|agy]` | Prints the hook entries without changing a file, to add by hand. Takes `--account` and `--detail` |
| `send TYPE` | `--name`, `--text`, `--kind`, `--call`, `--project`, `--model`, `--parent`, `--agent`, `--source`, `--job` |

Everything from `connect` to `computers` is also on the page, under **Set up**. That needs the office's own window, or the link with `#key=` that `start` prints: any other page only watches. In the installed app the command is `agent-office` in `/opt/agent-office` (`.deb`), or the AppImage itself, with the same words behind it.

Without `--dir`, `connect` uses `CLAUDE_CONFIG_DIR` or `~/.claude`, `CODEX_HOME` or `~/.codex`, `OPENCODE_CONFIG_DIR` or `~/.config/opencode`, `~/.gemini` (`gemini`), `COPILOT_HOME` or `~/.copilot`, `QWEN_HOME` or `~/.qwen`, and `~/.gemini/config` for `agy`. OpenCode and Copilot get a file of their own there; the others get entries in their settings.

Other accounts of Claude Code and Codex are found by their folder's name, such as `~/.claude-work`, and by a settings or sign-in file in it, which isn't read. `status` lists those that aren't connected. The switches under Claude Code in **Set up** are for all its accounts; `connect --dir` sets one apart.

`--detail` also shows your messages and task names. They stay on this computer, and they are written to the activity log.

`--control` lets you answer and write to sessions on the page. Open the link with `#key=` that `start` prints; the key stays in that tab until the office closes. Running `connect` again without it takes it away.

## Terminal

Terminals in the office are on, for the page with the key only. **Settings**, **Set up** switches them off; that is `"terminal": false` in `config.json`. The folders you used last stay in the browser. Click through the folders, type a path, or write a name to search under your home folder. The letters are MesloLGSDZ Nerd Font Bold, which comes with the office. Ctrl+Shift+C or Ctrl+C with a selection copies, Ctrl+V pastes. The other keys are in the [guide](GUIDE.md#terminal).

### terminal.conf

How the terminals look is in **Settings**, **Terminal**, and stays in the browser. A file named `terminal.conf` in the office's folder counts before that, line by line. **Make the file** writes one with what you chose. An open page follows a change within a few seconds. The names are Ghostty's:

| Line | What |
|---|---|
| `theme = midnight` | `office`, `midnight`, `forest`, `paper`, or the name of a Ghostty theme if Ghostty is on this computer |
| `font-family = "JetBrains Mono"` | A font on this computer. The first one counts |
| `font-size = 14` | 8 to 32, in pixels. Ghostty counts in points, so its 12 is 16 here, except on a Mac |
| `adjust-cell-height = 15%` | Higher lines, 0% to 100% |
| `adjust-cell-width = 0.5` | Pixels between letters, 0 to 10 |
| `cursor-style = bar` | `bar`, `block` or `underline` |
| `cursor-style-blink = true` | Never blinks on a computer that asks for less motion |
| `copy-on-select = true` | Copies what you mark |
| `scrollback-limit-lines = 5000` | At most 50000, for each terminal |
| `background`, `foreground`, `cursor-color`, `cursor-text`, `selection-background`, `selection-foreground` | Colours like `#1d1f21` |
| `palette = 1=#cc6666` | The 16 colours that programs use, 0 to 15 |

Every other line is left out, and Settings names it. The file can't start a program, type a text or set keys: your agents can write files, and it must not become a way to run something. Text that would be hard to read on its background is still made clearer.

## New versions

Every 15 minutes the office asks GitHub which version is the newest, and shows a line at the left when it isn't yours. **Settings**, **About** has what's new, the file for your computer and **Check now**. It installs nothing. Like any visit to a web page, GitHub sees your internet address, and nothing about you or your sessions is added. The switch there turns it off; that is `"updates": false` in `config.json`.

## Radio

Nothing is asked until you press Play. Then the office program connects to that station and to nothing else, and says only that it is `agent-office`. The station sees your internet address. The address of your own station stays in the browser.

## Your phone

`phone new` makes an address at [ntfy.sh](https://ntfy.sh) that nobody can guess. Follow it in the ntfy app. When a session has waited a minute for you, or may be stuck, you get "A session needs you." It never says which one, because the message leaves this computer and passes through somebody else's server. Whoever knows the address can read along. Your own ntfy server works too: `phone https://ntfy.example.com/something-long`. It works while the office program runs, also without an open page.

## Pull requests

`github owner/name` shows open pull requests, their checks and what was merged, under **Pull requests** and on a wall if you choose it in **Settings**, **Office**. The office asks through GitHub's own program `gh`, which has your sign-in. It only reads, every 5 minutes, and only while a page is open.

## Another computer

The office still listens on its own computer only. An SSH tunnel brings the news from the other one:

1. Here: `node bin/office.mjs computers add laptop`. It prints the next lines with a key.
2. On the laptop, in its own copy of the folder: `join`, then `connect`.
3. Here, and leave it open: `ssh -N -R 4317:127.0.0.1:4317 you@laptop`

Its sessions show as "shop-api on laptop". Its key lets it say what its sessions do, and nothing else: no limits or token counts, and you can't answer them from the page. While the tunnel is open, whoever uses that computer can also look at this office.

## The preview

```bash
npm run preview                    # makes it and opens it in your browser. Ctrl+C ends it
node tools/preview.mjs             # only makes tools/out/preview, about 100 MB of plain files
node tools/preview.mjs some/folder # an empty folder, or an earlier preview
python pipeline/preview_pictures.py # once before, for smaller pictures. Needs Pillow
```

Without the smaller pictures the preview works too, but it loads about 15 MB more and can take too much memory for a phone. The workflow for GitHub Pages makes them by itself. The app always has the big ones.
The demo as a website, for people who want to look before they install. Put the folder on any file server, in a subfolder too. Opening `index.html` from the disk doesn't work: browsers don't allow it for such a page. It always opens the demo's working day (`?demo=off` for the evening), never asks for an office program, and loads nothing from elsewhere. A visit loads about 17 MB where the host compresses files, as GitHub does, and about 32 MB elsewhere. The page says so and waits for a click first; until then it's about 1.4 MB. The office opens after about 14 MB. The coffee robot and the lively off-duty movements come after that. The radio and speaking aren't in it, because they need more than files.

`.github/workflows/preview.yml` puts it on GitHub Pages when a new version comes to `main`. It does nothing until you switch Pages on: the repository's **Settings**, **Pages**, **Source: GitHub Actions**.

To count visits, make a free account at [Umami](https://umami.is) and add the website there. Then put its tracking code into the repository's **Settings**, **Secrets and variables**, **Actions**, **Variables**, under the name `PREVIEW_COUNTER`, and run the workflow `preview` again. The page then says that visits are counted. It tells Umami which page was opened and which website led there, once a visit, without cookies, and nothing for people whose browser asks not to be tracked. Umami's own script isn't loaded. Without that variable nothing is counted, and the app never counts anything.

## Environment

| Name | For |
|---|---|
| `AGENT_OFFICE_DIR` | Where the office keeps its files. Default `~/.local/share/agent-office` |
| `XDG_DATA_HOME` | Used for that default, if set |
| `LITELLM_BASE_URL`, `LITELLM_API_KEY` | API usage from LiteLLM, read when the office starts. See `docs/USAGE.md` |
| `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` | `examples/api_agent.py` only |
| `CHROME` | A browser for the checks in `tools/` |
| `OFFICE_BUILD`, `OFFICE_SITE`, `ROCKETBOX` | Other folders for the pipeline. The checks in `tools/` also open the page from `OFFICE_SITE` |

## On the page

| What | Where | Remembered |
|---|---|---|
| Who stays and relaxes: everyone who's free, only when nobody works, nobody | Off duty | yes |
| How busy the computer is, mood, presenting without names, what the walls show, your pictures, which alerts and quiet hours, the morning brief | Settings: Office and Alerts | yes |
| The screen lock: password, after how long, at the start, the number on the lock screen, a reminder | Settings: Lock | yes, in `lock.json`. It starts off |
| Saver: whether the office stops being drawn while the terminal is large | the Saver button in a large terminal | yes, it starts on |
| The terminal's font, colours, cursor and more. Its height: drag the upper edge | Settings: Terminal | yes, or in `terminal.conf` |
| A thing on a project's desk | Click its person, then On the desk | yes |
| Budget, how often to ask LiteLLM, which project a key belongs to | API costs | yes, in `budget.json` |
| Alerts when a session needs you or is finished | the bell next to "Nobody is waiting on you" | yes |
| Who is in the office: anyone, or the people you choose | People | yes |
| The character of a session's project, or a kind of helper | Click them, then Change character | yes |
| How you look when you walk around, and through whose eyes | Walk | yes |
| Coffee service on or off | Off duty, or click the coffee robot | yes |
| Which record plays, volume, background sounds | Off duty | yes |
| Light or dark panels | Settings: Office | yes |
| Quality, weather, style, match local time | Settings: Picture | yes. It starts with Light quality and your local time |
| Pinned folders and saved prompts | New task | yes |
| Your own quick replies | A session's panel | yes |
| The focus timer, and how many today | Top right | the timer until you close the window, the number for the day |
| Your best Bean Drop score | Off duty | yes |
| Sound on or off | the speaker button | no, it starts off |
| Time of day | the slider | no. With **Match local time**, which starts on, it follows your clock |

The page keeps these in the browser. **Settings**, **Office**, **Save my choices** puts them in a file for another browser. The office's own window has a browser profile of its own (`window` in the office's folder), so it keeps its own choices. A computer that asks for less motion gets no moving camera and no moving party lights.

## Files

| File | Holds |
|---|---|
| `config.json` | Port, whether terminals are on, whether to look for new versions, private tokens, what is connected, other computers and their keys, the phone's address, repositories |
| `terminal.conf` | How the terminals look, only if you made it |
| `lock.json` | The screen lock, only while it's on: its settings, your reminder, and a scrypt hash of the password, never the password. If it can't be read, the office stays locked until `lock reset` |
| `roles.json` | The role you chose for each project folder, see `docs/ROBOTS.md` |
| `usage.jsonl` | Limits of the last 8 days, token counts of the last 100 |
| `work.jsonl` | How long agents worked and waited per project and when requests ended, last 100 days. Times, project names and session ids, no text |
| `costs.json` | Costs from LiteLLM, last 100 days: totals per day, model and key name. Never a key |
| `tasks.json` | The task board: the words of each task you wrote, its tools, folder and state. Remove a task and its words are gone. No conversation, and not what you allowed to start by itself |
| `plugins/` | Plugins that you put there. Which ones may run is kept in the browser |
| `budget.json` | Budgets, and the projects you gave to LiteLLM keys |
| `events.jsonl` | The last 12 hours of events. Starts a new file at 8 MB and keeps one old one |

If `config.json` can't be read, for example after a typo, the office keeps it as `config-broken-….json` and begins with new settings. Set up says so. To get the old ones back, correct that file, close the office and rename it to `config.json`. An office that is already running goes on with the settings it knew.

To start fresh, close the office and delete `events.jsonl`.

## In the code

| What | Where |
|---|---|
| Time limits | `RULES` in `server/state.mjs` |
| How many people fit | `ROOM_FOR` in `site/js/live.js`. More are listed as waiting |
| How many people relax | `cap` in `site/js/fun/fun.js`: 10, or 7 on a phone and on slow computers |
| What they like, where they stand | `LIKES`, `GROUPS`, `DANCE`, `WATCH`, `POSE` in `site/js/fun/fun.js` |
| How often something happens | `plan()` in `site/js/fun/fun.js` |
| Coffee: orders at once, low battery, tables | `MOST`, `LOW`, `TABLES` in `site/js/robot/coffee.js` |
| Music | `TUNES` in `site/js/fun/sound.js` |
| Camera views | `VIEWS` in `site/js/main.js` |
| Contact shadows, glow, colours | `ao`, `bloom` and `grade` in `site/js/main.js` |
| When quality steps down | the frame loop in `site/js/main.js` |
| State names and colours | `STATE` in `site/js/sim.js` |
