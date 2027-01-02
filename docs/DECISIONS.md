# Decisions

What was chosen, why, and what would be a reason to change it.

## Look

- **Light is worked out in advance; sun, people and screens are live.** Realism comes mostly from bounced light, and a browser can't path trace a room like this at 60 frames a second. The price is that moving furniture means computing the light again (about 35 minutes without a graphics card). Look again when WebGPU ray tracing works in ordinary browsers.
- **three.js with WebGL 2.** Runs in any current browser with nothing to install. WebGPU support on Linux still depends on the graphics card. Unity for the web has no live bounced light. Unreal needs a rented graphics machine for each viewer.
- **People from Microsoft Rocketbox.** The best set found that has matching recorded movements and may be put on a web page. MetaHuman looks better, but its full licence couldn't be read. Renderpeople's terms bar files that visitors can extract. They look right across a room and like game characters up close. Of its 115 people, 65 are here. Children, soldiers, police, firefighters in masks and people in swimwear or party clothes were left out.
- **Hands placed on the keyboard by calculation.** The set has no typing recording.
- **Light maps at 3072 pixels.** At 2048, table edges and cabinet doors looked soft. 4096 would add about 5 MB and some phones refuse textures that large.
- **Small parts get light per vertex.** In a light map, anything narrower than about five pixels picks up its neighbours' light and shows bright or dark lines.
- **Two sets of light, day and lamps.** The slider mixes them, so any time of day works without another computation.

## Behaviour

- **It only watches until you say otherwise.** Up to 1.6 it could do nothing else, because approving something in a 3D scene without seeing the full command is easy to get wrong. Since 1.7 you can switch answering on. The panel then shows the full command, and the button works only after a moment, so a click meant for something else can't allow it.
- **Remote Control sessions may be answered, programs not.** Both start as `sdk-cli`. Remote Control sets `CLAUDE_CODE_ENVIRONMENT_KIND=bridge`, but a `claude -p` started inside such a session inherits it, so the hook also looks for `--sdk-url` in the command line of the Claude Code that started it. The app shows the question at the same time, so nothing waits for the office.
- **Another computer comes through an SSH tunnel**, so the office can go on listening on 127.0.0.1 only. Each has its own key, which is good for events and nothing else, and the server puts the computer's name in front of its session ids. It can't speak for a session here.
- **The phone gets one sentence without a name**, because it passes through a server that isn't yours. ntfy needs no account and no package.
- **Pull requests come through `gh`**, so the office never holds a GitHub key.
- **A project is where the session was started**, not where its last command ran, and a worktree counts as its repository.
- **Answers go through Claude Code's own hooks**, not through a remote-controlled terminal. The question in the terminal stays open, so nothing is lost when the office is closed.
- **Two keys.** The hook's token is in a file that agents can read. If it were enough to answer, an agent could allow its own commands. So the page has a key of its own, which exists only in the running office and in the link it prints.
- **No "always allow", no answers from alerts.** Lasting permissions belong in Claude Code's settings, and an alert has no room for a whole command.
- **A page message isn't disguised as typing.** Claude Code marks it as a hook's notice. The office doesn't try to get around that.
- **You are a visitor.** Your character is in no count and no list. If you could be mistaken for a session, the room would stop telling the truth.
- **What an agent does comes only from the feed.** Once a scene may invent activity, nothing in it can be trusted. Decoration (code on monitors) is named as decoration in the About window.
- **Silence means unknown, not failed.** A long test run and a crashed session look the same from outside.
- **People leave their desks only when they are idle.** Then a glance at the desks tells you who is working.
- **People off duty have names, not sessions.** Up to version 1.0, everybody in the live office stood for an agent, so an idle office was empty. Now others may be there too. They're told apart by a light tag with an outlined dot and a first name, by their own list under "Off duty", and by a panel that says "Off duty, not a session". They have no id, task, state or usage, and the feed and the counts never see them.
- **A new session takes somebody from the room instead of bringing a new person in.** It's faster (about 8 seconds to the desk, usually), and it shows that work has started. Afterwards that person goes back to relaxing.
- **While others work, the fun gets quieter.** No parties, no film, softer music. A party that you started goes on. "Only when nobody works" and "Nobody" are there for people who want less.
- **An idle session's person joins in too.** Their tag keeps the session's name. New work brings them back.
- **Few things, done properly.** Table tennis has a ball that flies in true arcs and players who step and swing to meet it. More activities with canned movements would look worse.
- **Games, music, film and the robot are original.** Nothing to license, nothing to download.
- **The coffee robot is a real one.** Apollo's shape, joints and limits are public under Apache 2.0, so it looks and bends like a machine that exists. Its steps are calculated: recordings of people would slide or bend it in ways its joints can't. People keep their recordings.
- **A working person never orders coffee by themselves.** In the live office they stand for a session, and the session didn't ask. You can ask for them.
- **Roles come from a file, never from a guess.** A folder called "firmware" may be a website. The file is read in the hook, so that folder paths never leave it.
- **The fleet screen shows simulated data and says so.** It reads one small object, so real robots can be connected without touching the drawing.
- **The lab is a room of its own, and its light is computed.** Soldering and solvents need extraction, and a bench among the desks looked like a prop. Instruments that stand still are part of the model, so their shadows are right and they cost almost nothing. Only the displays and the iron are drawn by the page.
- **Effects use what is drawn already.** Light shafts and dust read the sun's shadow map. Reflections and motion blur read the depth and normals of the contact shadow pass. The room is never drawn an extra time for them.
- **Every effect can be switched off** under Picture, and Automatic drops them first when a computer is slow.
- **Everything outside is made by our own code, with no pictures and no models.** The sky, the city, the trees and the paving are calculated when the page starts. That gives real depth when the camera moves, light that follows the time of day, and nothing to download. A photo of a street was tried: things close to the camera lay flat on the ground, and the user wanted everything to be ours.
- **The office is the upper floor of a two-storey building in a city.** A park with a lake, a meadow and an old street of brick houses were tried before. A green plaza across the road keeps the view calm, and the towers behind it show that this is a place of work.
- **No cars.** They drew the eye more than anything else in the street and looked the least real.
- **Surroundings can be switched off, and then they aren't built at all.** Hiding them would save drawing but no memory. When they're on, they're drawn only through a window or from the street. With the roof off, the building stands alone, as a model. Its ground floor always stays: without it the office would float.
- **The people on the ground floor belong to the building.** They have no name tag and are in no list or count, so nobody takes them for agents. They aren't in `sim.all` either: they are updated only while the ground floor can be seen.
- **Clay Engine isn't used.** It makes games for the desktop, can't make a page for a browser, is closed, and its runtime can't be passed on under MIT.
- **Rain on the windows is drawn in the glass, not as particles.** Each drop is a small lens that bends the view outside. Drops are measured in metres, so they keep their size from near and far, and those too small to see still mottle the glass.
- **Smoke only where there's a reason:** over fresh coffee, at the soldering iron, at the running tap.
- **Fleet screen and chargers aren't in the light maps.** They take their light from the probes, like the table tennis table.
- **People come and go by lift.** Before, they appeared in an empty hallway. A lift explains where they come from, and its doors hide the moment they appear.
- **Off duty, a chair is only borrowed.** People may sit at any desk that no session has. If a session needs that desk, the person who sits there takes it, which is also the quickest way.
- **One material for the page: frosted glass.** The room stays visible behind it. There is one strong colour, amber, and it only means that something needs you. The glass turns solid on slow computers, and for people who ask their system for less transparency.
- **Portraits instead of coloured dots in the list.** They are taken from the 3D people by `tools/faces.mjs`. Ready-made files are needed since the window for choosing shows people who aren't loaded.
- **Sound only after a click.** Browsers require it, and an office page should be quiet by default.
- **One file per character, loaded when needed.** All 65 are 58 MB, and in memory they would take over a gigabyte on the graphics card. Ten load at the start, as before, and looks nobody has are thrown out again except for a few spares.
- **A choice belongs to the project's name.** That's what the page already shows, so nothing new has to leave the hook. A project keeps several choices, one for each session that runs at the same time. Nobody appears twice: choosing a character somebody else has swaps the two.
- **The purpose comes first.** "What is this for?" was the first question of everyone new, so the README, the first visit and About answer it before anything else, including who doesn't need it.
- **Alerts point, they don't answer.** A wave is no use behind another window. The alert names the session and nothing more, because it can appear on a locked or shared screen. An approve button would break the first rule.
- **Alerts about money name no project and no amount.** They follow the same rule as the others: they can show on a shared screen.
- **A replay can't be taken for now.** The bar, the header and the big board say so, answering is off, and a real session that starts or needs you ends it.
- **Presenting hides names before they reach the room.** One place (`Mask`) changes the picture from the feed, so no list, tag, screen or alert has to remember to hide anything.
- **Milestones are for requests and for not letting sessions wait.** Never for hours or spending: nobody should work or pay more for confetti.
- **Work counts the agents' time and says so.** No hourly rate and no invoice total: agents' hours aren't the user's hours, and a ready-made amount would invite billing them as such. Where time is uncertain it's left out, so the number is rather too low than too high.
- **Uniforms only come when you choose them.** A pilot at a desk is fun if you wanted one, and puzzling if you didn't.
- **Ten people in total off duty and working, thirteen at most when all have work.** A fuller room costs frames. The 65 characters take turns: each day starts with others, and now and then one goes home and another comes in.
- **Thirteen places.** That's eight desks and five meeting chairs. More agents are in the list without a person. A second floor would be the way to grow.
- **At most six helpers of one session get a person.** Otherwise one session with twenty helpers takes every seat, and a full room costs frames. A sign over its desk lists all of them, so nobody is left out.

## Live feed

- **Hooks, not reading transcripts.** Hooks are documented and carry exactly what is needed. Transcripts hold everything you wrote, and their format can change.
- **A command hook, not a web address hook.** The script removes private content before anything leaves the session's process, and it works without storing the office's main token in Claude Code's settings.
- **Hooks run in the background,** so a session never waits for the office. The goodbye is the exception: Claude Code would close before a background goodbye is sent. It has a limit of 3 seconds.
- **The whole picture after each change.** With a few dozen agents it's a few kilobytes, and a page that reconnects is right at once.
- **No packages to run it.** The hook is started for every step an agent takes, so it has to start fast, and fewer packages means less to trust.

## Usage

- **Limits from the status line.** It is the documented place where Claude Code gives them. Asking Anthropic with the person's login would mean handling that login.
- **Tokens from telemetry, not transcripts or the context window.** Telemetry reports each request once, with the helper that made it. The context window shows what is loaded now, not what was used.
- **LiteLLM is optional, and subscriptions stay out of it.** Nothing extra has to run for the main case, and a subscription priced per token would mislead.
- **Costs are collected by the program, not the page.** A page that is closed at night would leave holes. LiteLLM's daily totals are compared, because its list of single requests needs more rights and can be very long.
- **A budget only tells.** Stopping work is LiteLLM's job, and the office only watches.
- **Unknown stays unknown.** A session that hasn't reported limits isn't guessed to be a subscription.

## The app

| Decision | Why |
|---|---|
| Installers with Node inside, and a window of the browser that is there | Nobody should need a terminal. The office is a local page, and this adds about 30 MB |
| No Electron | It brings a whole browser along, more than 100 MB, for a page that already runs in yours |
| No Tauri for now | It still needs Node for the server, and its Linux web view is weak at 3D. |
| Set up is on the page, and the commands stay | Same code behind both, so they can't differ |
| The office opens on a picture of itself | It turns into the room without a cut, and the wait shows something happening. No megabytes: that bar was full long before the office was ready. The new one goes by how long the last start took, so it has no number |
| The window opens as large as the screen | Asked for. Chrome's own option for it does nothing when Chrome is already open, so the page enlarges its window itself |
| People first in the sidebar, numbers pinned below | Who needs you is what the page is for. It used to come after five grey buttons |
| One Settings window | Set up, Picture, Yours and About were four places, and nobody knows which one has the switch |
| Windows aren't see-through | Text over a moving room is tiring to read, and blurring it costs drawing time |
| Terminals through `script`, and node-pty only in the Windows app | Running the office needs no `npm install`. Linux and macOS have a program that makes a terminal; Windows has none |
| Conversations are read from the tools' own files | They're complete, need no hook to send your words anywhere, and are there for sessions that began before the office did. The formats can change; then the window says there's nothing to read |
| Undo puts changes into git's stash | An undo that deletes is one wrong click away from lost work |
| Codex, Gemini CLI, Copilot CLI and Qwen Code are answered in their terminal | Their questions can't be answered from outside while they show too. Pressing keys for you would mean guessing which answer is marked |
| Terminals only with the page's key | A terminal can do everything you can. Agents can read the token's file, so the token mustn't open one |
| After a restart the tabs are there, and a click carries on | Starting them by themselves would let a file that agents can write start programs. A program that keeps terminals alive wouldn't survive a restart of the computer either |
| A terminal goes on when the window closes | Losing a long session to a closed window would be worse than one that goes on |
| OpenCode, Gemini CLI, Copilot CLI and Qwen Code | They tell what they do through hooks or plugins, and each could be run for real here. A tool without that would need its screen read, which is guessing |
| The page chooses folders itself, not the system's window | The browser gives a page a folder's name, never its path, and a terminal needs the path |
| MesloLGSDZ Nerd Font Bold in the terminal | Asked for. It has the symbols that many shells and tools draw. It comes along (1 MB) and loads when the terminal first opens |
| The window belongs to the Chrome that is there | A browser of its own would add 100 MB or more, and its own updates. It has a browser profile of its own, so your tabs, accounts and extensions stay out, and links go to your usual browser. The office tells Linux which window is its own, so the dock shows its icon |
| Not Tauri | Measured on an AMD laptop with the engine that it uses on Linux: 31 to 50 frames a second at Balanced and Full, where Chrome has 57 to 59, and three times as long to open. It needs half the memory. Electron would be as fast as Chrome, but brings 100 MB and browser updates that we'd have to release |
| Other accounts are shown, not connected | Connecting changes a tool's settings, and an account can belong to an employer. That takes a click for each |
| A click in a terminal opens an address that is written there, but words over an address show it first | An agent can print any text over any address. Opening links only with Ctrl was safe too, but looked broken |
| A line in the terminal is a little lower than its letters | Shells draw pictures and labels from block letters, which must touch from line to line. More space between the lines, as before, left gaps in them |
| `terminal.conf` holds only looks | Agents can write files. A command, a text or a key in it could make you run something that you never chose |
| The office program holds the lock, not the page | A cover on the page alone is gone after one line in the browser's tools |
| A forgotten password is reset from the command line, without the old one | There is no account and no mail to prove who you are. Whoever can run it can already read the office's files, and it gives nobody the page's key |
| The settings file uses Ghostty's names | People know them, and can copy lines. What it can't use, it names, instead of leaving it out in silence |
| The terminal is drawn as text, not by the graphics card | xterm.js can use WebGL, but the room already does, and a browser allows only a few of those at once. The exception: lines or letters further apart than usual. Table lines and coloured labels are letters and would leave gaps, so the graphics card draws the one or two terminals you see (`shapes()` in `terminal.js`) |
| New versions: follow the "latest" address, not GitHub's API | The API allows 60 requests an hour for one internet address, which a whole company can share. The address forwards to the newest version, and that is all it takes. The API is asked once per new version, for what's new |
| It tells about a new version and doesn't install it | A `.deb` needs your password, and the installers aren't signed, so a program that replaces itself would ask for trust it can't prove |
| The logo is the letters a and o, the o in front | Chosen from four, and overlapped so that they become one sign. The orange o is the agent that needs you: near the clock it's grey, and orange only when a session waits. Figures looked childish, and an angle with a point looked like an eye in a pyramid |
| Windows are glass too | Asked for. They're thicker than the panels, so that text stays readable. A running terminal stays solid, because its colours are chosen for one background |
| Malaysian stations are links, not players | No Malaysian station was found that allows playing in other programs or has an open licence, and the terms of the large ones couldn't be read. A link to their own page is always fine. TheRadio.CC plays only Creative Commons music and may be played in any player |
| The radio's sound goes through the office program | The page may load only from the office itself, and that rule is worth more than a radio |
| The page knows its own version | After an update the files are new while the old program still runs, for example because of an open terminal. The page can then say so, also to a program that is too old to know |
| The page lets go of a picture once the graphics card has it | Measured: unpacked they took over half of the page's 900 MB. If the card forgets them, for example after sleep, `again()` in `core.js` gets them back |
| No Rust | Measured: the server uses under a second of processor time an hour, and the page's code 1 ms of a frame. The time goes into the graphics card, which draws the same picture whatever language asks for it |
| Finished sessions stand right after those that need you | Questions are answered quickly, because somebody waves. Most of the waiting comes after a session has finished, and nothing pointed there. They aren't amber: that only means a question |
| The last message shows with one click | It's what you need to decide what comes next. It's read when you open the panel, with the page's key, and goes when you close it, lock or present |
| No Rust | Measured: the server uses under a second of processor time an hour, and the page's code 7 to 9 ms of a frame at Light. Most of that is three.js asking the browser to draw, thing by thing, so fewer things help and another language wouldn't |
| What stands still on the ground floor and the terrace is joined | Over 600 boxes with few materials. Measured at Light on a Radeon 860M: seen from above 554 draw calls instead of 1173, and 8.6 ms of the page's time instead of 11.9. The picture is the same. Doors, chairs and glass stay apart, see `join()` in `core.js` |
| The room's shadows aren't kept apart from the people's | Tried on paper and measured at Light on a Radeon 860M: drawing all shadows takes the card 2.4 ms and the page 1 ms, every fourth frame. Keeping those of still things means copying a picture of 4096 x 4096 each time, which takes the card 2.4 ms as well, and 64 MB more. Look again if the shadow map gets smaller or the room much fuller |
| Full keeps all its samples | Measured at 1920×1080 on a Radeon 860M, about 20 ms for a picture: the contact shadows take 1.8 ms, and 9 samples instead of 14 save nothing that shows. Half the bloom saves nothing either. What does save time can be seen: no smooth edges 4 ms, 85% size 2.4, harder sun shadows 1.8, no table reflections 1.3. Automatic already takes 85% size first. `noAO` in `tools/gpu.mjs` also switches off shafts and reflections, so it looks dearer than it is |
| No Bun | Measured: of the 48 ms that a hook took, 17 were Node starting and 12 loading `node:http`. The second is gone now, which saves about a third in a direct comparison. Bun would also have to be installed, and it can't draw faster: that's the browser and the graphics card |
| Only what you switched on in this run starts by itself | The board is in a file, and agents can write files. A task that somebody else put there waits for your click, and you see its words first |
| A copy lies inside its project | Tools ask whether you trust a folder. One that trusts the project trusts what is in it. Elsewhere, each copy would ask again |
| A limit or budget holds back new tasks, and stops none | Stopping in the middle leaves half-done files |
| At night a question waits | A "yes" from the office would be one you didn't give |
| The phone gets a server of its own | The main one can open terminals. A separate one with a few calls can't, whatever goes wrong |
| The phone's key stays in its browser while the page is on | A message on the phone opens a new tab, and scanning again each time would be a nuisance. Switching off, 12 hours or quitting the office makes it worthless |
| A task from the phone only waits on the board | Whoever has the phone shouldn't be able to start something in a folder that nobody looks at |
| The phone page is off at every start | A door to the network shouldn't stay open because somebody forgot it |
| A certificate made by the office, with a warning on the phone | Without one, others in the network could read along. A real one needs a name on the internet |
| The icon near the clock is a small program of each system | Node can't draw one, and a library for it would need `npm install` |
| Plugins return text and don't draw | The first try gave them a page. In Chromium 153's small build a page could still connect through WebRTC, although the policy forbids it |
| Your yes to a plugin stays in the browser | Agents can write files. One that could allow its own plugin would make the question pointless |
| The page never asks for the LiteLLM key | The office never stores a key. It stays in the environment |
| Quality starts with Light, and the light follows your clock | It runs well on any computer. Full is one click away in Settings, Picture |
| The preview is the same page with one sign in it, not a build of its own | `site/` already works from any file server. A second version would fall behind, as an earlier demo did |
| The preview asks before it loads | 17 MB can cost money on a phone, and many visitors only have a quick look. Until the click it's 1.4 MB |
| The preview's room and movements are written as differences (`tools/tight.mjs`) | gzip then makes 7.6 MB of them instead of 10.9, and the page gets the very same bytes back. The robot's file got bigger that way, so it stays plain. The app reads from this computer and has no use for it |
| In the preview the robot and the off-duty movements come after the office has opened | 3 MB less to wait for. Until then an everyday movement stands in for each |
| The preview has pictures of half the size and a smaller shadow map | With the full ones it took 875 MB on the graphics card, now 363 MB. Phones close a page that takes too much, without a word. At the size of a small window the two look the same |
| The website counts visits with a few lines of its own (`tools/counter.js`), not with Umami's script | The page runs only its own scripts, and this sends less: the page and the website that led there. The app never has it |
| Quick replies add to what you were writing instead of replacing it | A click must not lose or send your own words |

## Tried and dropped

| Tried | Why not |
|---|---|
| Blender's own margin around light map islands | With several objects in one image it writes over neighbours. `denoise.py` fills the margin instead |
| Repeating the edge pixels as margin | Drew streaks that the noise removal kept. The margin is now a mirror image of the inside |
| One light map for everything | Shelves and cables took most of the space |
| Environment reflections on rough surfaces | Bright patches where the light doesn't reach. Rough surfaces now reflect the stored light around them |
| Shiny hair | Grey strips. Hair is now nearly matte |
| Lamps that move for the party | Every extra lamp makes every material slower. Tinting the stored lamp light costs almost nothing |
| A demo with its own acting and its own card | It fell behind: no terminal, no board, no Set up. The demo now runs the live office's code against an invented office program |
| Leg movements from a recording for table tennis | None fits. The feet are planted by calculation and step when the body moves too far |
| Rendering at the frame rate of a slow computer | Everyone moved in slow motion. Time now catches up in steps of 50 ms |
