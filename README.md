<p align="center">
  <img src="docs/header.jpg" alt="Agent office: a two-storey office building in the evening, with people working behind the windows">
</p>

<h1 align="center">Agent office</h1>

<p align="center">
  <b>See all your AI coding agents at once, as people in a 3D office.<br>When one waves, it needs you.</b>
</p>

<p align="center">
  <a href="https://github.com/iskandarputra/agents_office/releases/latest"><img src="https://img.shields.io/github/v/release/iskandarputra/agents_office?style=flat-square&label=release&color=f5a03a" alt="Latest release"></a>
  <a href="https://github.com/iskandarputra/agents_office/releases/latest"><img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-262c30?style=flat-square" alt="For Windows, macOS and Linux"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-262c30?style=flat-square" alt="MIT licence"></a>
  <a href="#your-data-stays-with-you"><img src="https://img.shields.io/badge/runs%20on-your%20computer-262c30?style=flat-square" alt="Runs on your computer"></a>
</p>

<p align="center">
  <a href="https://github.com/iskandarputra/agents_office/releases/latest"><b>Download</b></a> &nbsp;·&nbsp;
  <a href="https://iskandarputra.github.io/agents_office/"><b>Try it in your browser</b></a> &nbsp;·&nbsp;
  <a href="#start">Start</a> &nbsp;·&nbsp;
  <a href="docs/GUIDE.md">Guide</a> &nbsp;·&nbsp;
  <a href="docs/USE-CASES.md">Use cases</a> &nbsp;·&nbsp;
  <a href="#for-developers">For developers</a>
</p>

---

Every person at a desk is one of your real sessions. The office runs on your computer, and by itself it only watches.

**Works with** Claude Code · Codex · OpenCode · Gemini CLI · Copilot CLI · Qwen Code · Antigravity · your own scripts

![The office with several sessions at their desks, plan limits on the left and the rooms at the bottom](docs/office.jpg)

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

Only want to look? [Try it in your browser](https://iskandarputra.github.io/agents_office/), without installing anything. It loads about 17 MB, after you click. In the office itself, click **See the demo**. It works like the real one, and everyone in it is invented.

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
- **Take a break.** [Walk around](docs/GUIDE.md#walk-around), play table tennis, or go down to the street for some [fresh air](docs/GUIDE.md#outside-and-the-ground-floor).

Everything is explained in the **[guide](docs/GUIDE.md)**. For ideas on using it with clients or in talks, see [use cases](docs/USE-CASES.md).

<table>
  <tr>
    <td width="50%"><img src="docs/question.jpg" alt="A session asks if it may run a command, with Allow once and Don't allow"></td>
    <td width="50%"><img src="docs/terminal.jpg" alt="The terminal in the office, with a shell that has run some tests"></td>
  </tr>
  <tr>
    <td align="center"><b>Answer a question</b> without looking for its window</td>
    <td align="center"><b>Your own shell</b> and your AI tools, right there</td>
  </tr>
</table>

<table>
  <tr>
    <td width="33%"><img src="docs/overview.jpg" alt="The whole building from above, with its rooms"></td>
    <td width="33%"><img src="docs/night.jpg" alt="The office at night, with the city behind the windows"></td>
    <td width="33%"><img src="docs/ground.jpg" alt="The ground floor with a front desk, a lounge and a coffee bar"></td>
  </tr>
  <tr>
    <td align="center"><b>From above:</b> every room at once</td>
    <td align="center"><b>At night:</b> the city lights up</td>
    <td align="center"><b>Downstairs:</b> front desk and coffee bar</td>
  </tr>
</table>
## Your data stays with you

- The office gets tool names, file names and the first word of commands. Messages, code and answers stay out, unless you switch on more.
- Nothing about your sessions is sent anywhere, unless you set that up yourself. It looks on GitHub for a new version, and you can switch that off.
- It never asks for an API key and never uses your login.

More in [what it can see](docs/GUIDE.md#what-it-can-see).

## Something isn't right

- **Nobody comes in:** restart the session and send it a message. Check that its tool says **Connected** in **Set up**.
- **It looks like Chrome:** it is. The office uses the Chrome, Edge or Brave you already have, which keeps the app small. Its window is separate from your tabs, accounts and extensions.
- **It moves slowly:** turn on hardware acceleration in your browser, or open **Settings**, **Picture**, and choose **Light** or switch off **Surroundings**.
- **The port is in use:** another office is open, perhaps the installed one. Quit it, or run `node bin/office.mjs start --port 4400`.

What isn't done or tested yet is in [known gaps](docs/KNOWN-GAPS.md).

## For developers

[How it fits together](docs/ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md) · [Write a plugin](docs/PLUGINS.md) · [Send your own events](docs/EVENTS.md) · [All settings](docs/SETTINGS.md)

## Contributors

Thank you to everyone who has made this office better. You're welcome to [join in](CONTRIBUTING.md).

<!-- contributors: written by tools/contributors.mjs -->
<p>
  <a href="https://github.com/iskandarputra"><img src="https://github.com/iskandarputra.png?size=96" width="48" height="48" alt="iskandarputra" title="iskandarputra"></a>
  <a href="https://github.com/omnmlr"><img src="https://github.com/omnmlr.png?size=96" width="48" height="48" alt="omnmlr" title="omnmlr"></a>
</p>
<!-- /contributors -->

## Licence

Made by [Iskandar Putra](https://github.com/iskandarputra). © 2026, [MIT License](LICENSE): use, change, share and sell it, and keep the licence text with every copy.

The people, some furniture, the robot's shape, the fonts, three.js and the terminal were made by others, see [LICENSES.md](LICENSES.md). This project isn't made or approved by Anthropic, OpenAI or any other company named here.
