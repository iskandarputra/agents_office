<img src="site/icon.svg" width="76" alt="">

# Agent office

**See all your AI coding agents at once, as people in a 3D office. When one waves, it needs you.**

![The office with several sessions at their desks, plan limits on the left and the rooms at the bottom](docs/office.jpg)

Every person at a desk is one of your real sessions: Claude Code, Codex, OpenCode, Gemini CLI, Copilot CLI, Qwen Code, Antigravity or your own script. It runs on your computer and by itself only watches.

## Start

**1. Get the app** from [Releases](https://github.com/iskandarputra/agents_office/releases/latest). It has everything in it.

| | Get | Then |
|---|---|---|
| **Windows** | `agent-office-…-setup.exe` | Open it. Windows may warn because the app isn't signed: click **More info**, then **Run anyway** |
| **macOS** 13.5 or newer | `…-mac-apple.dmg` (M1 and newer) or `…-mac-intel.dmg` | Drag it to Applications and open it. The first time macOS stops it: open **System Settings**, **Privacy & Security**, and click **Open Anyway** |
| **Ubuntu, Debian** | `…-amd64.deb` | Open it, or `sudo apt install ./agent-office-*.deb` |
| **Other Linux** | `…-x64.AppImage` | Allow it to run as a program in its properties, then double-click it |

**2. Connect your tools.** **Set up** opens by itself. Click **Connect** next to each tool you use.

**3. Start a session** as you always do, or click **New task** in the office. Someone walks in and sits down. Sessions that were already open need a restart.

Closing the window doesn't stop the office. **Settings**, **Set up**, **Quit the office** does.

<details>
<summary><b>Start it with Node.js instead</b></summary>

You need Node.js 20 or newer. There's nothing to install.

```bash
git clone https://github.com/iskandarputra/agents_office.git
cd agents_office
node bin/office.mjs
```

All commands are in [docs/SETTINGS.md](docs/SETTINGS.md).

</details>

Only want to look? Click **See the demo** in the office. Everyone in it is invented.

## What you see

| In the room | What it means |
|---|---|
| Typing, reading or watching the screen | The session is working |
| Leaning back | It's thinking |
| **Waving, with an orange tag** | **It needs an answer from you** |
| A dark tag that says finished | It's waiting for your next message |
| A second person near the desk | A helper of that session |
| A light tag with a first name | Off duty. Not a session |

## What you can do

- **Never miss a question.** Click the bell for an alert when a session needs you. You can [answer on the page](docs/GUIDE.md#answer-from-the-page) or [from your phone](docs/GUIDE.md#from-your-phone), once you switch that on.
- **Work from here.** [Start tasks](docs/GUIDE.md#work-from-the-office), queue them on a board, read the conversation, and commit or undo changes.
- **Use the built-in [terminal](docs/GUIDE.md#terminal),** two side by side if you like.
- **Know your limits.** See your 5-hour and weekly [limits, tokens](docs/GUIDE.md#usage) and [API costs](docs/USAGE.md#litellm), for each account.
- **Show what was done.** [Work](docs/GUIDE.md#work) counts the agents' hours for each project, ready to copy or save.
- **Catch up.** **Brief** says what happened while you were away, and **Replay** shows the last 12 hours in a minute.
- **Take a break.** [Walk around](docs/GUIDE.md#walk-around), play table tennis, or have the robot bring you a coffee.

Everything is explained in the **[guide](docs/GUIDE.md)**. For ideas on using it with clients or in talks, see [use cases](docs/USE-CASES.md).

![The whole office from above: desks, meeting room, kitchen, lounge, lobby and electronics lab](docs/overview.jpg)

## Your data stays with you

- The office gets tool names, file names and the first word of commands. Messages, code and answers stay out, unless you switch on more.
- Nothing about your sessions is sent anywhere, unless you set that up yourself. It looks on GitHub for a new version, and you can switch that off.
- It never asks for an API key and never uses your login.

More in [what it can see](docs/GUIDE.md#what-it-can-see).

## Something isn't right

- **Nobody comes in:** restart the session and send it a message. Check that its tool says **Connected** in **Set up**.
- **It looks like Chrome:** it is. The office uses the Chrome, Edge or Brave you already have, which keeps the app small. Its window is separate from your tabs, accounts and extensions.
- **It moves slowly:** turn on hardware acceleration in your browser, or choose **Light** in **Settings**, **Picture**.
- **The port is in use:** another office is open, perhaps the installed one. Quit it, or run `node bin/office.mjs start --port 4400`.

What isn't done or tested yet is in [known gaps](docs/KNOWN-GAPS.md).

## For developers

[How it fits together](docs/ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md) · [Write a plugin](docs/PLUGINS.md) · [Send your own events](docs/EVENTS.md) · [All settings](docs/SETTINGS.md)

## Licence

Made by [Iskandar Putra](https://github.com/iskandarputra). © 2026, [MIT License](LICENSE): use, change, share and sell it, and keep the licence text with every copy.

The people, some furniture, the robot's shape, the fonts, three.js and the terminal were made by others, see [LICENSES.md](LICENSES.md). This project isn't made or approved by Anthropic, OpenAI or any other company named here.
