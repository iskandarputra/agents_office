# Guide

Everything the office can do, one part at a time. New here? Start with the [README](../README.md).

- **Every day:** [What you see](#what-you-see), [The rooms](#the-rooms), [Find anything](#find-anything), [Work from the office](#work-from-the-office), [Terminal](#terminal), [Activity feed and focus timer](#activity-feed-and-focus-timer), [Work](#work), [Usage](#usage)
- **Answering:** [Answer from the page](#answer-from-the-page), [From your phone](#from-your-phone), [Speak instead of typing](#speak-instead-of-typing)
- **Your office:** [Off duty](#off-duty), [Walk around](#walk-around), [People](#people), [Coffee robot](#coffee-robot), [Picture](#picture), [Roles](#roles), [Plugins](#plugins)
- **Setting up:** [Connect your tools](#connect-your-tools), [Your phone, pull requests and other computers](#your-phone-pull-requests-and-other-computers), [Always there](#always-there), [What it can see](#what-it-can-see), [Update](#update), [Stop or remove](#stop-or-remove), [Something isn't right](#something-isnt-right)

## What you see

| In the room | What it means |
|---|---|
| Typing at a desk | Editing files or planning |
| Reading, hand on the mouse | Reading files or web pages |
| Watching the screen | Running a command |
| Leaning back, looking around | Thinking |
| Standing and waving, orange tag | Needs you: a permission or a question |
| Sitting still, "No news" | Nothing heard for 10 minutes (45 during a long step) |
| A dark tag that says it's finished, and the person relaxes with the others | The session is open and waiting for your next message |
| A light tag with a first name | Off duty. Not a session |
| A second person near a desk | A helper (subagent) of that session. It hands over its result, then leaves |
| Dots between people | Click a session or a helper: they lead from one to the other |
| A sign over a desk | A session with more than 6 helpers. Six have a person, the sign and the list at the left show all of them |
| **20 helpers** in the list | More than 4 helpers are one row. Click it to see each. One that needs you always shows |

Desk monitors display live project status and activity telemetry, the wall Operations Board tracks active sessions with a live event ticker, and the dry-erase whiteboard updates dynamically as work progresses.

## The rooms

Start from the roofless **Overview** cutaway to see the entire floorplan at once, then drag, scroll-zoom, or jump to any space from the bottom dock: **Desks**, **Meeting** room, **Kitchen** (with espresso bar and table tennis), **Lounge** (sofas and Bean Drop arcade), **Board** (live Operations wall, blinking 42U server rack, and world-clock bar), **Lobby** (elevator, RFID door reader, and custom brand wall), **Lab** (electronics workbench, oscilloscope, probe station, and fume hood), **Robots** (live fleet telemetry screen and humanoid coffee robot), and **CCTV** (`CAM-01 · FL-02` overhead floor feed).

### Outside and the ground floor

The office is the upper floor of a building in the city. **Ground floor** shows the café, the front desk and the lounge. **Outside** shows it from the street. The staff and guests there belong to the building: they are never agents, and they aren't in any list. People who are off duty go down for some fresh air, and so can you while you walk around: go to the lift in the lobby. After dark the street lamps and the windows of the city light up.

To save memory and graphics, switch off **Surroundings** in **Settings**, **Picture**. Then there is only the building and the sky: no city, street or terrace is made, and nobody goes out. While it's on, the city is drawn only when you're outside or a window is in the picture, and not in the overview.

## Find anything

Press **Ctrl+K** (Cmd+K on a Mac), or click the magnifying glass beside the title. Type a few letters to go to a session, an open terminal, a folder, a place in the office or a setting, or to change the light, the weather or the sounds. Whoever needs you is at the top. In a terminal, Ctrl+K belongs to the terminal.

**?** shows all keys. **N** goes to the next session that needs you, and then to those that have finished. Inside a question, Ctrl+Enter is **Allow once**, after the same short wait as the button.

## Work from the office

In the office's own window, **New task** at the left starts one: choose a folder, write what to do, and click a tool. Its terminal shows until someone walks in for it, in case it asks something first, such as whether you trust the folder. **Go on with the last session** carries on where one stopped.

**Finished, your turn:** in the list, sessions that have finished come right after those that need you, the longest first, with how long they've waited. Click one, or press **N**, and its panel shows **What happened**: how many steps it took and files it changed, what you asked, and its last message. **Changes** and a place to answer are right below. Once you've looked, it goes back to its place in the list. The office remembers that in this browser, as an id and a time.

Click a person for:

- **Conversation:** what you and it said, and a place to write back. It's read from the tool's own files when you open it, and the office keeps no copy
- **Changes:** what's different in its folder since the last commit. Look at each file, commit the ones you choose, or undo them. What you undo can be brought back
- **Notes on changes:** in **Changes**, open a file and click a line to write what should be different there. Enter adds the note. **Send** gives all of them to the session as one message, with the file, the number and the text of each line. **Show the whole message** has every word it gets. While the session works or asks something it can't take them, and **Copy** always works. Notes you haven't sent are gone when you close or reload the page
- **Stop:** for a session that runs in the office's terminal
- **Share an image:** choose a PNG or JPEG (up to 12 MiB, 16384 pixels on either side and 16 megapixels) and give it a short label. It appears on that local session's reserved desktop monitor, including when the person takes a break. There is no image on a desk belonging to another person, and a request for input still shows. **View image** opens the picture (large images may use scaled or tiled previews); **Remove image** takes it away.

A shared image isn't a live screen or a claim that a task is done. Only the image you choose is read, never your folders or terminal, and no copy is sent to the office program or kept after the page closes. A connection loss immediately hides the picture; it can return within ten seconds only after reconnection confirms the same authorized session and desk. Departure, another occupant, desk reassignment, a longer disconnection, lock, replay or presenting clears it. It isn't in the demo, phone page, plugins, events or the office's own photos. Anyone who can see your current office page may see the image, so share only what you are happy to show.


**Choose how it starts** with the buttons under the task. The line below them says what will happen:

- **Continue last** goes on with the last session in that folder
- **For later** puts it on the board. **Tasks** at the left shows what's to do, what runs and what's done. Start one there, or let them all run **one after another**, now or tonight, until a time you choose. It starts nothing new when a plan's limit gets close or your budget is used up. What ran is in the brief in the morning
- **Own copy.** Its changes stay apart from yours, on a branch, until you click **Bring into**. The folder needs git and one commit
- **Second one** gets the same task, each in its own copy, and keep the better result
- **Hand over** when it's done, for example to another tool that looks it over

**Pinned folders:** the star beside a folder keeps it at the top. **Saved prompts:** four are there to begin with, and **+ Save** keeps what you wrote. A click only fills in the text. Both stay in this browser.

**Tasks** can be searched and filtered. **Use again** opens a new task with the same words and folder.

A task gets no more rights than you gave the tool. When it asks something, it waits for you, at night too. Nothing starts by itself after you restart the office.

You can write to a session started here with any tool but Antigravity. For one started elsewhere, switch on **Answer from this page** below.

## Terminal

Click **Terminal** at the bottom of the page. Choose a folder (click through them, search by name, or type a path), then one of your AI tools or just a shell. You can have up to 12, each on its own tab.

- **Two next to each other:** the button with two halves. It takes the terminal you were in before, or opens a shell in the same folder. Click one to type in it.
- **Find:** the magnifying glass, or Ctrl+Shift+F.
- **Links** open with a click, in your usual browser. When other words stand over an address, you see first where they lead, and can open or copy it. Ctrl+click (Cmd on a Mac) opens those at once. Names of files that are really there, such as `site/app.js:12`, open with Ctrl+click, and so do the links to files that some shells print. Texts and code open in your text editor. For a program you get its folder, so a click never starts one.
- **Drop a picture or another file** on a terminal, and its place is typed there, for Claude Code and others to read. You press Enter. It's a copy, up to 200 MB, deleted when you close that terminal or the office.
- **Size:** drag the upper edge, double-click it for the usual height. Ctrl with the mouse wheel, or with + and -, changes the letters, Ctrl+0 brings them back. Font, colours, cursor and more are in **Settings**, **Terminal**, see [How it looks](#how-the-terminal-looks).
- **Larger:** the button with two arrows. While the terminal is large, **Saver** is on: the office behind it isn't drawn at all, which leaves the computer more power for your work. The list at the left goes on as always. Click **Saver** to see the office behind it again; the office remembers what you chose.
- **Shift+Enter** starts a new line in Claude Code and other programs that can tell it from Enter.
- **The right mouse button** has copy, paste, find and more. When a program uses the mouse itself, hold Shift.
- **Shortcuts**, as in Ghostty:

  | Keys | What they do |
  | --- | --- |
  | Ctrl+Tab, Ctrl+PageDown, Ctrl+Shift+Right | Next tab. Alt+Shift+Right works too |
  | Alt+1 to Alt+8, Alt+9 | That tab, the last one |
  | Ctrl+Shift+T, Ctrl+Shift+W | New, End |
  | Ctrl+Shift+O, Ctrl+Alt+arrow | Two next to each other, go to the other one |
  | Ctrl+Shift+Enter | Larger |
  | Ctrl+Shift+C, Ctrl+Shift+V, Ctrl+Shift+A | Copy, paste, mark everything |
  | Shift+PageUp, Shift+Home, Shift+End | Scroll, to the top, to the end |

  In a tab of your usual browser, the browser keeps some of them for itself. Use the office's own window.
- **The folder** on a tab follows `cd` on Linux, and a second terminal opens there. `exit` closes a plain terminal.
- A program can copy something for you, and the office says so. It can't read what you copied.
- **The sign on a tab** shows how its session is: moving bars while it works, a turning ring while it thinks, a tick when it's done, a bell when it needs you, red after an error. The line at the bottom says it in words, and **See who does it** goes to the person.
- **Move a tab** by dragging it, or with Alt+Left and Alt+Right when it's selected with the keyboard.
- **A folder** dropped on a terminal types its place, if your browser says where it is. Many don't, and then the office tells you.
- When a session needs you, click the person and choose their terminal to answer there. This works for every connected tool.
- Closing the terminal or the window ends nothing: it goes on and is there when you open it again. **End** ends it.
- **After a restart** of the office or the computer, the tabs are still there. Click one, then **Carry on**: Claude Code opens with the same conversation. Other tools, and a plain terminal, start anew in the same folder. What was on the screen, and commands that ran, don't come back. Nothing starts before you click. **Remove** forgets the tab, never the conversation.
- **Ctrl+Enter** in a new task gives it to the same tool as last time.
- It needs the office's own window, or the link with `#key=`. **Whoever has that link can use your terminals.** What is typed and shown is never written to a file.
- To switch it off: **Settings**, **Set up**.

### How the terminal looks

**Settings**, **Terminal** has a sample that shows each change at once:

- **Letters:** any font that is on this computer, its size, the height of a line and the space between letters. It says when it can't find a font.
- **Colours:** four sets, and your own on top of them.
- **Cursor**, how many lines you can scroll back, and copying what you mark without Ctrl+C.
- **Take over from Ghostty** reads your Ghostty settings and its theme, and says what it left out. It changes nothing in Ghostty.
- **Make the file** puts all of it into `terminal.conf`, if you'd rather write it. Then the file decides, and a change shows within a few seconds. The lines are in [SETTINGS.md](SETTINGS.md#terminalconf).
- Linux and macOS have what it needs. On Windows it comes with the installed app.

## Activity feed and focus timer

**Feed**, at the bottom of the list, shows what sessions did since you opened this page: who started, asked, finished or stopped by an error, and how long they waited for you on average. Click a line to go to that session. **Copy summary** puts it on the clipboard as text, with the names of your projects in it. None of it is saved, and it's closed while you present.

**The focus timer** is in the box at the top right: 25 or 50 minutes, or a 5 minute break. Its time shows beside the clock while it runs, and at the end it says how many sessions finished something meanwhile.

The list shows how long each session has been working or waiting. In a session's panel, the small bars are its steps in the last 12 minutes, and a click on the folder's name copies it.

## Work

Click **Work** on the left for today, 7 days, this month or last month. **Two weeks** compares each project's last 7 days with the 7 before:

- **Worked** is the time agents worked. It isn't your own time. Two sessions side by side in one project count once.
- **Waited** is how long sessions stood still because they needed an answer from you. Alerts help to bring it down.
- **Requests** is how often you gave them something to do.

Time is counted while the office program runs, and kept for 100 days on this computer. It stores project names and times, never what was said or done. Two folders with the same name count as one project.

## Usage

The bars in the corner show the plan limits reported by **Claude Code**, **Codex** and **Antigravity (`agy`)**. Click them to open Usage. Where a tool reports individual token counts, the view shows them by model and session for 5 hours, today or 7 days. Subscription work and API work are listed apart.

Claude Code limits appear after the first answer in a session on a Claude subscription, and its token counts start when you connect. After `connect codex`, the office asks `codex app-server` for the limits of a signed-in ChatGPT plan. When Codex reports token totals, they are shown for today and 7 days, not per session or for 5 hours. Antigravity limits are polled automatically via `agy usage --json` when `agy` is installed. If you run [LiteLLM](https://docs.litellm.ai) for your API work, the office can show its numbers too. See [docs/USAGE.md](USAGE.md).

## Answer from the page

Off until you switch it on, and for Claude Code and interactive OpenCode sessions on this computer. Choose the tool you use:

```bash
node bin/office.mjs connect claude --control   # Claude Code
node bin/office.mjs connect opencode --control # OpenCode
```

Restart the office and any sessions that were already open. If starting with Node.js, `node bin/office.mjs start` prints a second link, ending in `#key=…`. Other tools need to be answered in their terminal; `opencode run` does not take answers from the page.

Use the office's own window, or open that private link. When somebody waves, click them: you see the whole command, file change, plan or question, and answer it there. Under it you can write to a session that has finished its turn. A click on a quick reply, such as **Continue**, sends it at once. If you've already written something, it's added to that instead, and you send it. **+ Save** keeps your own. The question in the terminal stays open as well, and the first answer counts.

- **Whoever has the link can let your agents run commands.** Don't share it. It changes at every start.
- A message from the page reaches Claude marked as a notice from a hook, not as something you typed. Claude can act on it, but may not take it as your permission. Type important yeses in the terminal.
- It can't type into a session while it works, or allow something for good. Only a session that runs in the office's terminal can be stopped from here.
- Run `connect` for the same tool (and account folder, if you specified one) without `--control`, then restart that tool's sessions to take it back.

## From your phone

**Settings**, **Set up**, **Answer from my phone**: scan the code, and a small page on your phone shows who needs you. You see the whole question there and answer it. When a session asks to change a file, the lines that go are red and the new ones green.

- **Write to a session** that has finished its turn. Tap a sentence such as "Run the tests" to put it into the field, change it if you like, then tap **Send**. **Keep what I wrote** makes your own sentence a button on this phone.
- **What it did:** how many steps the last turn took, how many files changed and how long it was.
- **Stop** a session that runs in the office's terminal. It asks once more before it does.
- **New task for later** puts a task on the board, for a project that is open on your computer or already on the board. It never starts by itself: you start it on the computer. To speak instead of typing, use the microphone of your phone's keyboard.
- **Today:** how long agents worked, your tasks, and how much of each plan's limit is used.
- **Get told when one needs you:** switch on **Message my phone** below it and scan the second code. The message says only that a session needs you. Then open the phone page again; it stays connected while it's switched on.

- Off until you switch it on, and off again when you quit the office, or after 12 hours. The code works for one phone, once, for 5 minutes.
- Your phone has to be in the same network as the computer. If the computer is in several, choose the right one under the code. Its browser warns once about the certificate, because the office makes it itself.
- **Whoever has your phone's page can let your agents run commands.** Switch it on only in a network you trust. It can't open terminals or files, read conversations or change settings. It sees the names of your projects, never their folders' paths.
- If your phone can't reach the computer, its firewall may block port 4318.

## Lock the office

For when you walk away and the office stays open. It's off until you set a password in **Settings**, **Lock**.

- **It locks** when nobody has used the office for a while (10 minutes, or what you choose), when the office starts, and when you click the lock in the sidebar or press Ctrl+Shift+L. Moving the mouse, clicking or typing in the office starts that time again, and 30 seconds before the end it says so. Work in other programs doesn't count. It also locks with the window closed, and after the computer has slept.
- **Locked**, the page shows the time and how many sessions need you, never which. Every open window of the office is locked, and one password opens them all. Alerts say only "A session needs you".
- **Everything goes on:** sessions, tasks and what runs in terminals. After you unlock, your terminal is back where it was.
- **Five wrong passwords** cost half a minute, five more a minute, and so on up to five minutes.
- **A reminder**, if you write one, shows under **Forgot the password?** Anybody at the lock screen can read it.
- **Forgot it?** In the office's folder, run `node bin/office.mjs lock reset`. That takes the lock off without closing anything. `lock now` locks it from the command line, for example with a shortcut of your system.

**What it can't do:** somebody who can use the rest of your computer can get around it, with that same command for example, and so can an agent that runs there. Lock your computer as well. A phone that you connected goes on working while the office is locked.

## Speak instead of typing

**Settings**, **Office**, **Speak instead of typing** puts a microphone beside the text fields. What you say goes into the field, and you send it yourself. Chrome can do this on your computer once you let it get what it needs. Otherwise your browser sends what you say to its maker, Google or Microsoft, and the switch says so.

## Off duty

People without a session relax. They have a light name tag, and they never count as agents. When a session starts, one of them gets up and goes to a desk.

Click **Off duty** at the bottom of the page to:

- play table tennis against someone, or Bean Drop on the arcade machine
- throw a party, take a photo, change the record, or call the tray robot
- turn on **Follow the fun**, so the camera moves to whatever is going on
- choose who stays: everyone who's free, people only when nobody works, or nobody

### Radio

**Off duty**, **Radio** plays [TheRadio.CC](https://theradio.cc/), a station whose music is all under Creative Commons licences. Choose **Another station** to paste the address of a stream you may listen to (`.mp3`, `.aac` or `.ogg`, not HLS). The record player makes room, and the sound button at the bottom stops both. It plays only in the office's own window.

**Malaysian stations** opens the stations' own pages in your usual browser. None of them was found to allow playing in other programs, so the office doesn't.

The station sees your internet address and that you listen, like any radio on the internet. It learns nothing about your sessions.

### Background sounds

Rain, a keyboard and a café, each as loud as you like, or one of the three sets. They're made on this computer, need no internet, and play only while sound is on.

### Other things to click

You can also click a person, the table, the arcade machine, the record player or the tray robot, which can follow you or get new snacks. Double-click the floor to call it there. Sound is off until you turn it on.

## Walk around

Click **Walk** and you're in the office yourself. Move the mouse to look around, as in a game, and walk with W A S D (Shift is faster). The dot in the middle shows what a click uses: people, chairs, things and the floor. Or press E next to them: sit down, get a coffee, solder, play table tennis, talk to people who are off duty. Press V to see through your own eyes. Esc gives the mouse back, for example to use the sidebar, and a click on the room takes it again. If you'd rather drag, press M or switch off **Mouse look**. Walk up to a session's person and their panel opens. **Your look** changes who you are. You aren't a session, and never count as one.

## People

There are 65 characters. Ten are in the office at once, and they take turns, so you meet others every day.

- **For a session:** click its person and choose **Change character**. Sessions in that project get it from then on. With two sessions in one project, each keeps its own. It works for helpers too.
- **For the office:** click **People** at the bottom of the page and pick who you like to see. The first one you pick or take away switches from **Anyone** to **My choice**. Uniforms (a chef, pilots, site workers) only turn up if you pick them.

Your choices stay in this browser, and they only change looks.

## Coffee robot

A humanoid robot makes coffee in the kitchen, brings it to people and collects the empty cups. Click a person and choose **Bring coffee**, or click the robot to see its job and battery. People with nothing to do also order by themselves. The **Robots** view shows both robots on the big screen. They are simulated and never touch a session.

To turn it off, open **Off duty** and clear **Coffee service**.

## Picture

Open **Settings**, **Picture** to tune visual quality, atmosphere, and office modes:

- **Quality:** it starts with Light, which any computer can draw. Automatic, Balanced, or Full (`4K` soft shadows, native GTAO, screen-space reflections, volumetric light shafts, motion blur, steam and dust — see [docs/PICTURE.md](PICTURE.md))
- **Light or dark panels:** in **Settings**, **Office**. **System** follows your computer, **Match room** follows the evening in the office
- **Weather:** Clear, Overcast, or Rain (animated rain shader on glass + muffled rain audio)
- **Floor style:** Studio HQ, Robotics R&D, or Operations NOC (dark operational screens, cool lighting, and motorized glare-control window blinds)
- **How busy your computer is:** CPU, memory and graphics card, top right. Click it for more, or switch it off in Settings
- **Sidebar:** the button beside its title, or B, folds it away, and the same brings it back. While it's away, a small button at the top left says when somebody needs you.
- **Panels at the right:** drag their left edge to make them wider or narrower. Double-click it for the usual width. With the keyboard: Tab to the edge, then the left and right arrows. This browser remembers it. On a phone they always take the whole width.
- **Clock and date:** top right, before how busy the computer is. Click it for the time in other cities. **Settings**, **Office** switches either off. A phone shows its own clock.
- **Office controls:** spatial office sounds (typing, coffee machine, rain, lift), **Match local time** (sunlight and indoor lamps follow your real clock; on at the start), **Smart director** (auto-frames active agents and alerts), and **Office name** (custom branding on the lobby wall and board)

## Roles

Give your sessions a role by project folder:

```bash
node bin/office.mjs roles     # makes roles.json and says where it is
```

```json
{ "folders": { "~/work/firmware": "embedded", "~/work/boards": "electronics", "~/work/warehouse": "fleet" } }
```

Those three put their own things on the desk and the monitors. Any other words show in the panel. A folder that isn't listed has no role. If the office was open when you updated, start it again. More in [docs/ROBOTS.md](ROBOTS.md).

## Plugins

**Settings**, **Plugins**: small views that other people wrote, or you. A plugin sees the names of your sessions and what they're doing. It can't answer them, read files or go online, and each version needs your yes. How to write one: [docs/PLUGINS.md](PLUGINS.md).

## Connect your tools

**Set up** in the office does this with one click for each tool. As commands:

| You use | What to do |
|---|---|
| **More than one Claude Code account** | Folders such as `~/.claude-work` show under **Set up** by themselves, each with its own **Connect**. Any other: `node bin/office.mjs connect --dir FOLDER --account NAME`. **New task** then has a button for each account |
| **DeepSeek or another service through Claude Code** | Nothing extra. The panel shows the service and model. |
| **Codex** | `node bin/office.mjs connect codex`, then type `/hooks` in Codex and trust the entries that end in `office-hook.mjs` |
| **Antigravity CLI (`agy`)** | `node bin/office.mjs connect agy`, then restart `agy`. Shows live sessions and steps (1.5.30+) plus automatic 5-hour & weekly quota tracking via `agy usage --json`. See [known gaps](KNOWN-GAPS.md) |
| **OpenCode** | `node bin/office.mjs connect opencode`, then restart it. Adds one plugin file |
| **Gemini CLI** | `node bin/office.mjs connect gemini`, then restart it |
| **GitHub Copilot CLI** | `node bin/office.mjs connect copilot`, then restart it. Adds one hooks file |
| **Qwen Code** | `node bin/office.mjs connect qwen`, then restart it |
| **Your own script with an API key** | Use `clients/agent_office.py`. `examples/api_agent.py` is a complete example. |
| **Anything that can run a command** | `node bin/office.mjs send tool.start --name "Backup" --text "Copying files" --kind run` |

Your API keys stay where they are now. The office never asks for one.

`connect` adds entries to the tool's own settings: hooks for activity and, for Claude Code, a status line for limits and an address for token counts. It keeps everything else in that file, passes your own status line through, and saves a copy of the old version next to it. The office never uses your login.

## Your phone, pull requests and other computers

All three are off until you set them up. [docs/SETTINGS.md](SETTINGS.md) says how, and what leaves your computer.

```bash
node bin/office.mjs phone new              # "A session needs you" on your phone, never which one
node bin/office.mjs github owner/name      # pull requests and their checks, on a wall too
node bin/office.mjs computers add laptop   # sessions of another computer in this office
```

## Always there

- **Start with the computer:** **Settings**, **Set up**. The office then starts without a window, so no session is missed.
- **Icon near the clock:** how many sessions need you, a way back to the window, and Quit. It's in the installed apps, and on Linux with GNOME or KDE where `gjs` is installed.

## What it can see

The office gets tool names, file names, website names and the first word of commands. Your messages, code, command arguments and the AI's answers are removed before anything is sent, and it is only sent to this computer. Token counts hold only numbers and model names. Add `--detail` to `connect` if you want your messages and task names to show as well.

With `--control`, open questions and your messages also pass through the office program, because you couldn't judge a command you can't see. They stay in its memory, are written to no file, and are only given to the page with the key.

## Update

The office looks for a new version every 15 minutes and tells you at the left. **Settings**, **About** has the file for your computer and what to do with it. You can switch the look off there.

After installing it, the office has to start again. If something still runs in one of its terminals, it stays open, also when you close its window, and so the old version goes on. The office then says **Restart for version …** at the left. That stops what runs in its terminals, and asks first. You can carry on afterwards.

With git, run `git pull`, start the office again and reload the page.

Without git, an update comes as a small package. It checks for files you changed, saves a backup, and can be undone:

```bash
node update.mjs /path/to/agent-office           # looks first, then updates
node update.mjs /path/to/agent-office --undo    # goes back
```

You don't need to run `connect` again.

## Stop or remove

**Settings**, **Set up**, **Quit the office** closes it. If you started it in a terminal, press Ctrl+C there. Your agents carry on as normal.

```bash
node bin/office.mjs disconnect   # takes its entries out of the settings again
node bin/office.mjs status       # what is connected, and who is in the office
```

If you move this folder, run `connect` again. Its own files are in `~/.local/share/agent-office`.

## Something isn't right

- **Nobody comes in:** run `node bin/office.mjs status`. Then restart the session, and send it a message.
- **It moves slowly:** turn on hardware acceleration in the browser settings. The page also lowers its own quality when frames are slow.
- **The port is in use:** `node bin/office.mjs start --port 4400`
