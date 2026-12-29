# Event format

An event is one small JSON object that says what just happened to one agent. Anything that can send these can put people in the office.

```json
{ "type": "tool.start", "agent": "report-42", "name": "Report writer", "source": "my-script",
  "kind": "read", "text": "Reading sales.csv", "call": "1", "model": "deepseek-flash", "ts": 1798390000000 }
```

## Fields

| Field | Needed | Meaning |
|---|---|---|
| `type` | yes | One of the types below |
| `agent` | yes | An id that stays the same for this agent, up to 200 characters |
| `ts` | | When, in milliseconds. Now, if left out |
| `name` | | Shown above the person. The folder name, if left out |
| `role` | | Shown under the name. "Session" or "Helper", if left out |
| `job` | | A role: one from `site/js/roles.js`, or your own words up to 40 characters. `none` takes it away. The hook sets it from `roles.json` |
| `parent` | | The `agent` id it helps. It sits near them and hands over its result |
| `project` | | Folder or project |
| `source` | | Which tool sent it, such as `claude-code`, `codex`, `opencode`, `gemini`, `copilot`, `qwen`, `antigravity` or `my-script` |
| `account` | | To tell accounts apart |
| `model`, `provider` | | Shown in the panel |
| `billing` | | `api` or `plan`: how this agent is paid for |
| `via` | | Host and port its AI requests go to, so LiteLLM work isn't counted twice |
| `text` | | What it's doing, in a few words, up to 200 characters. **Shown on screen** |
| `kind` | | For `tool.start`: `edit`, `read`, `run`, `web`, `plan`, `delegate` or `other`. Decides the pose |
| `tool` | | The tool's own name. Links a question to the tool that asked |
| `call` | | An id shared by the start and the end of one step. Needed when steps overlap |
| `term` | | The office's own terminal it runs in, from `AGENT_OFFICE_TERMINAL`. Ignored when it comes from another computer |

Other fields are dropped. Never put keys, messages or file contents in `text`.

## Types

| Type | When | Effect |
|---|---|---|
| `agent.arrive` | It starts | Walks in. Optional: any other event also brings it in |
| `agent.leave` | It ends | Walks out, with its helpers |
| `turn.start` | It gets something to do | Thinking |
| `turn.end` | It has finished | Idle |
| `turn.stopped` | A person stopped it | Idle, "Stopped, waiting for you" |
| `turn.failed` | An error ended the turn | "Stopped by an error" |
| `tool.start` | A step begins | Working, with `text` and `kind` |
| `tool.end`, `tool.error` | The step ends | Thinking again; errors are counted |
| `input.needed` | It waits for a person | Stands up and waves |
| `input.cleared` | The answer came | Sits down again |
| `notes.tidy`, `notes.done` | It condenses its context | "Condensing its notes" |
| `task.add`, `task.done` | It plans or finishes an item | Counted |
| `tokens.used` | An answer came from a model | Counted in the Usage view. Fields `in` (new input), `out`, `read` (reused from cache), `write` (stored for reuse) |

## Sending

`POST http://127.0.0.1:4317/api/events` with one event or a list of up to 500, as JSON. Send the header `Authorization: Bearer TOKEN`. The port and token are in `~/.local/share/agent-office/config.json`, or in `AGENT_OFFICE_DIR` if that is set. Keep a short timeout and ignore failures, so your program works the same when the office is closed.

Ready-made ways:

- Python: `clients/agent_office.py`
- Any shell: `node bin/office.mjs send TYPE --name WHO --text WHAT --kind KIND`
- A new tool with hooks: see the skill `add-agent-source`

## Order and silence

- Events may arrive late or out of order. The time in `ts` decides.
- After 10 minutes without news, or 45 during a step, a working agent shows as "No news". After another hour it leaves, or after 20 minutes if it's a helper.
- An idle or stopped agent leaves after 90 minutes without news.
- A question stays open for up to 12 hours, because the office can't know whether you answered. It clears with `input.cleared`, or when the tool that asked goes on. If the question names no `tool`, the next step clears it.
- After `agent.leave`, late events for that id are ignored for a moment. `agent.arrive` always brings it back.
- At most 200 agents are followed at once.

These limits are in `RULES` in `server/state.mjs`.

## What the page receives

`GET /api/state` and each message on `/api/stream` hold `{ now, events, lastEvent, agents }`. Names are cut to 40 characters, and a second session with the same name gets a number. Each agent has `id`, `parent`, `name`, `role`, `project`, `source`, `account`, `model`, `provider`, `state`, `kind`, `text`, `need`, `ask` (your message, with `--detail`), `first`, `ts`, `since`, `order`, `turns`, `tools`, `errors`, `tasks`, `done`, `running`, `helpers` and `log`.
