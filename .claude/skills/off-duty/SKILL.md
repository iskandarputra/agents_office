---
name: off-duty
description: Change what people in the Agent office do when no session needs them. Use to add or tune an activity, a game, music, the party, or the setting for who stays.
---

# Off duty

Read `docs/OFF-DUTY.md` first. It has the files, the steps for a new activity, and how people change between work and rest.

Three rules decide whether a change is right:

1. Nobody off duty may look like an agent. No task, state, usage, count or dark tag.
2. A new session gets its person at once. `node tools/soak.mjs --live` prints `toDesk`, the seconds until people sit. About 8 is usual.
3. An activity can stop at any moment. Clean up in `tidy()`.

## Try it

```bash
node bin/office.mjs start            # then open /?demo
```

In the browser console, `office.fun` is the off-duty office:

```js
office.fun.send(office.fun.off()[0], 'arcade')   // somebody does something now
office.fun.setParty(true)
office.fun.program = 'film'; office.fun.film = { t: 0, T: 98 }
office.fun.tennis.score
```

## Common changes

| To change | Where |
|---|---|
| How long people stay at something | `a.until` in `life()` |
| How often there's a match, film or party | `this.bag` in `plan()` |
| How hard your opponent is | `k` in `shoot()` in `tennis.js` |
| How fast Bean Drop gets | `level`, and `v` in `update()` in `arcade.js` |
| What you can do yourself while walking | `GO`, `acts()` and `near()` in `site/js/you.js` |
| A new tune | an entry in `TUNES`, and an option in `#tune` in `index.html` |
| The party colours | `MOOD` in `core.js`, and the same numbers in `moodAt()` |

Keep lights slow. Never add flashes: they can harm people with epilepsy.

## Check

```bash
node tools/ui.mjs offduty && node tools/ui.mjs calm && node tools/ui.mjs you
node tools/soak.mjs --off && node tools/soak.mjs --live --mode quiet
```

Then look at it: `office.fun.scenes()` lists the camera positions worth a picture.
