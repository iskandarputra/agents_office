# Settings

## Commands

| Command | Options |
|---|---|
| `start` | `--port 4400` (remembered) |
| `connect [claude\|codex\|agy]` | `--dir FOLDER` (repeat it for more accounts), `--account NAME`, `--detail`, `--no-usage`, `--control` (Claude Code only) |
| `disconnect [claude\|codex\|agy]` | `--dir FOLDER`. Without options it disconnects everything |
| `roles` | Makes `roles.json`, or lists the roles in it |
| `status` | |
| `settings [claude\|codex\|agy]` | Prints the hook entries without changing a file, to add by hand. Takes `--account` and `--detail` |
| `send TYPE` | `--name`, `--text`, `--kind`, `--call`, `--project`, `--model`, `--parent`, `--agent`, `--source`, `--job` |

Without `--dir`, `connect` uses `CLAUDE_CONFIG_DIR` or `~/.claude`, `CODEX_HOME` or `~/.codex`, and `~/.gemini/config` for `agy`.

`--detail` also shows your messages and task names. They stay on this computer, and they are written to the activity log.

`--control` lets you answer and write to sessions on the page. Open the link with `#key=` that `start` prints; the key stays in that tab until the office closes. Running `connect` again without it takes it away.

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
| Mood, presenting without names, what the walls show, your pictures, which alerts and quiet hours, the morning brief | Yours | yes |
| A thing on a project's desk | Click its person, then On the desk | yes |
| Budget, how often to ask LiteLLM, which project a key belongs to | API costs | yes, in `budget.json` |
| Alerts when a session needs you or is finished | the bell next to "Nobody is waiting on you" | yes |
| Who is in the office: anyone, or the people you choose | People | yes |
| The character of a session's project, a kind of helper, or a person in the demo | Click them, then Change character | yes |
| How you look when you walk around, and through whose eyes | Walk | yes |
| Coffee service on or off | Off duty, or click the coffee robot | yes |
| Which record plays, volume | Off duty | yes |
| Your best Bean Drop score | Off duty | yes |
| Sound on or off | the speaker button | no, it starts off |
| Time of day | the slider | no |

The page keeps these in the browser. **Yours**, **Save my choices** puts them in a file for another browser. A computer that asks for less motion gets no moving camera and no moving party lights.

## Files

| File | Holds |
|---|---|
| `config.json` | Port, private tokens, what is connected |
| `roles.json` | The role you chose for each project folder, see `docs/ROBOTS.md` |
| `usage.jsonl` | Limits of the last 8 days, token counts of the last 100 |
| `work.jsonl` | How long agents worked and waited per project and when requests ended, last 100 days. Times, project names and session ids, no text |
| `costs.json` | Costs from LiteLLM, last 100 days: totals per day, model and key name. Never a key |
| `budget.json` | Budgets, and the projects you gave to LiteLLM keys |
| `events.jsonl` | The last 12 hours of events. Starts a new file at 8 MB and keeps one old one |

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
