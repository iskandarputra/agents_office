# Agent office

A realistic 3D office where the people are your AI agents. When a Claude Code session is working, someone sits at a desk and types. When it needs your permission, they stand up and wave.

It runs on your own computer. It only watches: it can't approve, stop or change anything in a session.

## Start

You need [Node.js](https://nodejs.org) 20 or newer. There is nothing to install and no key to enter.

```bash
node bin/office.mjs connect    # once: lets Claude Code tell the office what it's doing
node bin/office.mjs start      # opens the office at http://127.0.0.1:4317
```

Open that address in Chrome, Edge, Firefox or Safari on a computer with a graphics card. Sessions you start from now on walk in through the door. A session that was already open may need a restart before it shows up.

`connect` adds entries to Claude Code's `settings.json`: hooks for activity, a status line for limits, and an address for token counts. It keeps everything else in that file, passes your own status line through, and saves a copy of the old version next to it. It works with a normal Claude subscription login. The office never uses your login.

To look around without connecting anything, open `http://127.0.0.1:4317/?demo`.

## What you see

| In the room | What it means |
|---|---|
| Typing at a desk | Editing files or planning |
| Reading, hand on the mouse | Reading files or web pages |
| Watching the screen | Running a command |
| Leaning back, looking around | Thinking |
| Standing and waving, orange tag | Needs you: a permission or a question |
| Sitting still, "No news" | Nothing heard for 10 minutes (45 during a long step) |
| Coffee, sofa, window, bookshelf | Finished, waiting for your next message |
| A second person near a desk | A helper (subagent) of that session. It hands over its result, then leaves |

The board on the wall and the meeting room screen show the same live information. Code on the desk monitors is decoration.

## Usage

The bars in the corner show your 5-hour and weekly limits. Click them for tokens by model and by session, for 5 hours, today or 7 days. Subscription work and API work are listed apart.

Limits appear after the first answer in a session on a Claude subscription. Tokens are counted from the moment you connect. If you run [LiteLLM](https://docs.litellm.ai) for your API work, the office can show its numbers too. See [docs/USAGE.md](docs/USAGE.md).

## Other AI

| You use | What to do |
|---|---|
| **More than one Claude Code account** | `node bin/office.mjs connect --dir ~/.claude-work --account work` |
| **DeepSeek or another service through Claude Code** | Nothing extra. The panel shows the service and model. |
| **Codex** | `node bin/office.mjs connect codex`, then type `/hooks` in Codex and trust the entries that end in `office-hook.mjs` |
| **Your own script with an API key** | Use `clients/agent_office.py`. `examples/api_agent.py` is a complete example. |
| **Anything that can run a command** | `node bin/office.mjs send tool.start --name "Backup" --text "Copying files" --kind run` |

Your API keys stay where they are now. The office never asks for one.

## What it can see

The office gets tool names, file names, website names and the first word of commands. Your messages, code, command arguments and the AI's answers are removed before anything is sent, and it is only sent to this computer. Token counts hold only numbers and model names. Add `--detail` to `connect` if you want your messages and task names to show as well.

## Stop or remove

Press Ctrl+C to close the office. Your agents carry on as normal.

```bash
node bin/office.mjs disconnect   # takes its entries out of the settings again
node bin/office.mjs status       # what is connected, and who is in the office
```

If you move this folder, run `connect` again. Its own files are in `~/.local/share/agent-office`.

## Something isn't right

- **Nobody comes in:** run `node bin/office.mjs status`. Then restart the session, and send it a message.
- **It moves slowly:** turn on hardware acceleration in the browser settings. The page also lowers its own quality when frames are slow.
- **The port is in use:** `node bin/office.mjs start --port 4400`

## For developers

Start with [CLAUDE.md](CLAUDE.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Credits and licences are in [LICENSES.md](LICENSES.md).
