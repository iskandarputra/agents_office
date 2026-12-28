# Decisions

What was chosen, why, and what would be a reason to change it.

## Look

- **Light is worked out in advance; sun, people and screens are live.** Realism comes mostly from bounced light, and a browser can't path trace a room like this at 60 frames a second. The price is that moving furniture means computing the light again (about 35 minutes without a graphics card). Look again when WebGPU ray tracing works in ordinary browsers.
- **three.js with WebGL 2.** Runs in any current browser with nothing to install. WebGPU support on Linux still depends on the graphics card. Unity for the web has no live bounced light. Unreal needs a rented graphics machine for each viewer.
- **People from Microsoft Rocketbox.** The best set found that has matching recorded movements and may be put on a web page. MetaHuman looks better, but its full licence couldn't be read. Renderpeople's terms bar files that visitors can extract. They look right across a room and like game characters up close.
- **Hands placed on the keyboard by calculation.** The set has no typing recording.
- **Light maps at 3072 pixels.** At 2048, table edges and cabinet doors looked soft. 4096 would add about 5 MB and some phones refuse textures that large.
- **Small parts get light per vertex.** In a light map, anything narrower than about five pixels picks up its neighbours' light and shows bright or dark lines.
- **Two sets of light, day and lamps.** The slider mixes them, so any time of day works without another computation.

## Behaviour

- **The office only watches.** Approving something from a 3D scene, without seeing the full command, would be easy to get wrong.
- **What an agent does comes only from the feed.** Once a scene may invent activity, nothing in it can be trusted. Decoration (code on monitors) is named as decoration in the About window.
- **Silence means unknown, not failed.** A long test run and a crashed session look the same from outside.
- **People go for coffee only when they are idle.** Then a glance at the desks tells you who is working.
- **Thirteen places.** That's eight desks and five meeting chairs. More agents are listed by name as waiting for a place. A second floor would be the way to grow.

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
- **Unknown stays unknown.** A session that hasn't reported limits isn't guessed to be a subscription.

## Tried and dropped

| Tried | Why not |
|---|---|
| Blender's own margin around light map islands | With several objects in one image it writes over neighbours. `denoise.py` fills the margin instead |
| Repeating the edge pixels as margin | Drew streaks that the noise removal kept. The margin is now a mirror image of the inside |
| One light map for everything | Shelves and cables took most of the space |
| Environment reflections on rough surfaces | Bright patches where the light doesn't reach. Rough surfaces now reflect the stored light around them |
| Shiny hair | Grey strips. Hair is now nearly matte |
| Rendering at the frame rate of a slow computer | Everyone moved in slow motion. Time now catches up in steps of 50 ms |
