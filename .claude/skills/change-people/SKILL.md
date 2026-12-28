---
name: change-people
description: Add or replace a person, change how characters are chosen, add a recorded movement, or change what people do for a kind of work or at a place in the Agent office. Use for anything about avatars, clothing, animation, poses, walking, gaze or demo characters.
---

# Change people or movement

## Change behaviour only

No rebuild is needed. Everything is in `site/js`:

- **Pose for a kind of work:** `atDesk()` in `live.js`. The table there maps `kind` to a pose. In a pose, `p.ikT` is 1 to put the hands on the keyboard, `p.typing` moves the fingers, `p.lookT` is how strongly the head follows `p.look`.
- **Needs you, breaks, leaving:** `raise()`, `pause()`, `goodbye()` in `live.js`.
- **Demo day and characters:** `ROSTER` and `Sim` in `sim.js`.
- **Standing places:** `PLACES` in `sim.js`, as `[x, y, facing x, facing y]` in plan metres. The spot must be free floor: check with `free(x, -y)` from `nav.js`.

Behaviour is a generator: `yield` waits one frame and gives back the seconds. Free seats and spots in a `finally`, and check `a.leaving` and `a.state` in every loop. Otherwise someone keeps drinking coffee while their agent waits for you.

## How a character is chosen

`cast` in `cast.js` holds what the user picked, in this browser only: `by` for a project, a kind of helper or a person in the demo, `crew` for the office. `order()` gives the looks for everyone else, in another order each day.

`Office.look(a, id)` in `sim.js` gives somebody another look. It loads the character, waits for `can()`, then `wear()` in `people.js` replaces the body while the movement goes on. `lib.trim()` frees looks nobody has.

## Add a person

1. Choose one from the Rocketbox `Assets/Avatars` folder. Add its path to `pipeline/people/people.json`, such as `Adults/Female_Adult_01`.
2. Fetch and build. Run in `pipeline/`:
   ```bash
   sh people/fetch.sh && (cd people && npm install) && python make.py people
   ```
   To build only one body: `node people/people.mjs Female_Adult_01`.
3. Add a line to the list in `site/js/cast.js`: the name without its folder, a first name nobody has, the group, and what they wear. People in `uniform` only turn up when somebody picks them.
4. `node tools/faces.mjs` takes the small picture. Look at `tools/out/faces.png`.
5. For the demo's working day, use the name as `av` in `ROSTER` in `sim.js`. `LIKES` in `fun/fun.js` gives somebody favourite activities.
6. `npm test` finds missing and left-over files. Run `node tools/page-size.mjs`.

A hat, glasses or tools are parts with a material of their own. They need `_color` and `_normal` pictures, which `textures.py` makes. Leave out children, weapons and hidden faces.

To take somebody away, remove them from `people.json` and `cast.js` and delete their files. A choice of somebody who's gone is ignored.

People from elsewhere need the same bone names as Rocketbox (`Bip01 ...`) and materials that end in `body`, `head` and `opacity` (hair), or the hands, gaze and hair won't work. Check the licence, and add it to `LICENSES.md` and the About window.

## Add a movement

1. Look through `pipeline/source/rocketbox/Assets/Animations`. Files exist for men and women (`m_`, `f_`); both are needed.
2. Add a line to `L` in `pipeline/people/clips.mjs`, or to `FUN` if only people off duty need it: `name: [folder + 'file', mode, frames per second]`.
   - `loop`: stays on the spot, from the `static` folder
   - `walk`: moves forward, from `xy`. Its speed is measured, so feet don't slide
   - `trans`: goes from one place to another, like sitting down, from `xyz`
3. Run `node pipeline/people/clips.mjs`, then use it with `p.play('name')`. For `trans`, use `p.move('name')`, and `p.startFor()` to find where to begin.

## Check

```bash
node tools/shots.mjs --person Ben --dist 0.9          # up close
node tools/shots.mjs --live --person website          # an agent that waves
node tools/ui.mjs people                              # the window for choosing
node tools/soak.mjs && node tools/soak.mjs --live     # nobody stuck or jumping, while characters keep changing
```

`tools/crowd.mjs` holds the test agents and what they do. Change a `kind` there to see its pose, and change it back. If a monitor hides the person, add `--side 1.2` or `--dist 2`. After changing what a pose means, update "What you see" in `README.md`.

Look at the pictures: feet on the floor, hands on the keys, hair without grey edges.
