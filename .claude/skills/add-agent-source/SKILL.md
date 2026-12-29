---
name: add-agent-source
description: Connect another AI tool, framework or script to the Agent office, or change how Claude Code or Codex activity is shown. Use when someone wants a new kind of agent in the room, or when an agent shows the wrong activity.
---

# Add an agent source

Read `docs/EVENTS.md` first. Then pick the smallest of these that works:

1. **A Python script or framework:** use `clients/agent_office.py`. Nothing in the office changes. For LangGraph or CrewAI, call it from their event listeners.
2. **Another language:** send the same JSON to `/api/events`. Copy the behaviour of `clients/agent_office.py`: send in the background, short timeout, ignore failures, never use a proxy.
3. **A tool that uses Anthropic's or OpenAI's API through Claude Code or Codex:** it already works. Only its name may be missing: add it to `maker()` or `service()` in `server/sources/claude-code.mjs`.
4. **A command line tool with its own hooks:** follow the steps below.

## A tool with hooks

1. **Record real messages.** Point the tool's hooks at a script that appends its input to a file, and run a short session with a file edit, a command, a failure, a question and a helper. Don't write the code from documentation alone; fields differ.
2. **Clean the recording** of names, paths and text, and save it as `test/fixtures/hooks-NAME.json`.
3. **Translate.** Create `server/sources/NAME.mjs`. If the messages look like Claude Code's, wrap `fromHook()` and only translate tool names, as `codex.mjs` does. `antigravity.mjs` is an example of a format of its own, `opencode.mjs` of a plugin. `tools.mjs` has the words for common steps. Otherwise return a list of events yourself.
4. **Use it in the hook.** In `hook/office-hook.mjs`, choose your function for `--source NAME`, and set `dir` and `home` to the tool's own settings folder, or its accounts get the wrong name.
5. **Install it.** Add an entry to `TOOLS` in `server/connect.mjs`: folder, settings file, events, and which ones must not run in the background. `command()` then adds `--source NAME` by itself. Add the name to the help text in `bin/office.mjs`. If the settings file isn't JSON with a `hooks` object, `connect()` and `disconnect()` need their own branch. A tool that reads a whole folder of hooks or plugins gets a file of its own: see `own` for Copilot and OpenCode.
6. **Name it on the page.** Add it to `TOOLS` in `site/js/main.js`, and to the names in `alerts.js` and `usage.js`. `bin` in `connect.mjs` puts it into the office's terminal.
7. **Test it** in `test/office.test.mjs`: the recording gives the right events, and a secret put in every text field never appears in them. Copy the two Claude Code tests.

## Its usage

Read `docs/USAGE.md`. If the tool reports tokens per request, send `tokens.used` events. If it reports plan limits, call `usage.limits()` in `server/server.mjs` as Codex does. Don't estimate a number the tool doesn't give, and don't read its login.

## Rules

- Keep only: tool names, file names without folders, website names, the first word of a command.
- The hook prints nothing and always ends with success. If a tool needs an answer, print the one that means "no opinion", as for Antigravity, and check since which version it means that.
- `text` is what people read. Start with a verb: "Reading uart.c".
- Use a `call` id for each step, or overlapping steps will end each other.

## Check

```bash
npm test
AGENT_OFFICE_DIR=/tmp/office-try node bin/office.mjs start --port 4400
AGENT_OFFICE_DIR=/tmp/office-try node bin/office.mjs status     # after a real session
grep -c "something you typed" /tmp/office-try/events.jsonl      # must be 0
```

`connect --dir FOLDER` with a spare settings folder keeps the person's own settings out of it.
Update the table in `README.md`, and say in `docs/KNOWN-GAPS.md` what you couldn't test.
