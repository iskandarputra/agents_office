# Robots and roles

Two robots work in the office: the humanoid coffee robot and the small tray robot. Both are simulated. They work in the live office and in the demo, on a working day and off duty. They serve people and know nothing about sessions.

| File in `site/js/robot/` | Job |
|---|---|
| `body.js` | `Body`: builds the robot from `site/robot.bin`, turns its joints, and solves an arm or leg to reach a place (`reach()`) |
| `gait.js` | `Gait`: walking, standing, bending, the working hand and the head. Nothing is recorded |
| `coffee.js` | `Coffee`: orders, trips, cups, battery, giving way |
| `tray.js` | `Tray`: the tray robot's rounds, its snacks and its charger |
| `gear.js` | `Gear`: fleet screen, charger, things on desks, cups |
| `lab.js` | `Lab`: the displays in the electronics lab, the soldering iron, the sign on the glass, the places to stand |
| `fleet.js` | `Simulated`: the data for the fleet screen. `drawFleet()`: the screen itself |
| `bench.js` | Somebody soldering at the bench |

`main.js` `open()` makes both for each kind of day. `Office.update()` moves them, and puts them in `sim.bodies` so that people walk around them.

## The electronics lab

A glass room next to the desks, with its own windows and a sliding door that stands open. The room, its light and all equipment are baked into the model (`pipeline/lab.py`). The page draws the displays, because they move.

- **Bench:** oscilloscope, signal generator, multimeter, power supply, spectrum analyser, microscope, soldering station, hot air, and an arm that takes the solder fumes away
- **Fume hood:** glass front that slides, lamp, airflow display, a pipe that leads outside
- **Test table:** logic analyser, a second signal generator, a robot joint
- **Side bench:** computer with a circuit diagram, reflow oven, 3D printer, tools on the wall

What the displays show is decoration, and is the same whatever a session does. Off duty, people build little things there. A real session's person never goes there by themselves.

To add a display: put the device in `lab.py`, call `display(id, …)` for it, give the id a place in `AT` and a drawing in `draw()` in `lab.js`. The numbers at the top of `lab.js`, `lab.py` and `RECT` in `nav.js` must agree.

## The coffee service

`life()` in `coffee.js` decides what is next, in this order:

1. Battery under 22%: charge, to 50% if somebody waits, otherwise to 95%.
2. An order and a clean cup: make a coffee, carry it, put it down.
3. An empty cup: collect it, rinse it, put it away.
4. Nothing: wait in the kitchen for a moment, then stand at the charger.

There are four cups and at most six orders. Your orders come before the ones people make themselves.

**Who orders.** Only people off duty or with an idle session. Someone whose session works gets a coffee only when you click **Bring coffee**. `lazy()` has that rule; keep it, because a real agent's person must not do things its session didn't cause.

**Where the cup goes.** The person's desk, left of the keyboard. Without a desk, the nearest table in `TABLES`. Somebody off duty who stands nearby fetches it and drinks it (`treat()` in `fun/fun.js`).

**Giving way.** It slows down and stops for people, then looks for another way every second or so. It keeps away while somebody sits down or gets up at the desk it wants to reach. After 16 seconds it gives up and tries again. People on their way to a session don't wait for it.

**Off.** The setting is **Coffee service** under Off duty. The robot finishes the cup in its hand, collects the others, and stays at its charger.

**Fault messages** on the fleet screen come from what really happens to the robot in the room: "Battery low" and "Way blocked, waiting".

## The tray robot

It takes nine snacks round to people who are off duty or whose session is resting, never to somebody whose session works. It stops in front of somebody who stands, and at the right hand of somebody who sits. `snack()` in `fun/fun.js` lets somebody off duty take one: bending down to it, or reaching over from the chair. Whoever is too far away or has their hands full only looks at it, so no snack disappears by itself. With one left it gets new ones from the kitchen. Somebody who gets a session leaves at once, and the robot goes on.

## A feed from real robots

The fleet screen only uses the object in `office.gear.source`. Make one with the same two parts, and set it in `open()` in `main.js` in place of `new Simulated(sim)`:

```js
const mine = {
  label: 'Live',
  read: () => ({
    robots: [{ id: 'r1', name: 'Loader 1', x: 4.2, y: 7.0, yaw: 0, battery: 0.8, charging: false, job: 'Moving a pallet', fault: '', path: [] }],
    chargers: [],
    orders: null,
  }),
};
```

- `x` and `y` are metres on the office floor plan, `yaw` is radians. For another building, change `plan()` in `fleet.js` too.
- An unknown battery is `null`, never 0.
- The screen draws three cards. More robots show on the map only.
- `read()` must return at once. Fetch in the background and keep the last answer.
- The label must say what the data is. Never call simulated data live. The two robots in the room stay simulated; their cards say so.
- Only read. The office watches.

## Movement

`Gait` moves in steps. A foot that stands stays exactly where it is, and the pelvis, back and arms follow. The caller sets the place and direction (`pos`, `yaw`), the speed `v`, the turning speed `w` and the metres left to go.

- Turn at most about 1.15 radians a second. The hips can't follow faster than that.
- Move a hand target smoothly (`hand()`, `carry()`), never in a jump.
- Joint limits come from the real robot's description.
- `miss` and `handMiss` say how far a foot or the hand is from where it should be. `tools/soak.mjs` reports a foot that is off by more than 12 cm.

## Roles

| Role | Short name | In the room |
|---|---|---|
| Embedded software engineer | `embedded` | Dev board and debugger on the desk, firmware and signals on the screens, sometimes at the test table or the bench in the lab |
| Electronics engineer | `electronics` | Board and multimeter on the desk, schematic and board layout on the screens, the bench in the electronics lab |
| Fleet management engineer | `fleet` | Tablet and radio on the desk, map and battery history on the screens, the fleet screen |

In the demo, `radio-tools`, `firmware` and `fleet-planner` have them. For real sessions you choose, in `roles.json`:

```bash
node bin/office.mjs roles     # makes the file, or shows what's in it
```

```json
{ "folders": {
    "~/work/firmware": "embedded",
    "~/work/boards": "electronics",
    "warehouse": "fleet",
    "~/work/site": "frontend" } }
```

- A path also covers the folders inside it. The longest path that fits wins.
- A name without a slash means any folder with that name.
- Other roles, and your own words up to 40 characters, show as text in the panel.
- A folder that isn't listed has no role. The office never guesses one.
- The hook reads the file (`server/roles.mjs`) and sends only the role. The folder's path stays in the hook.

A role changes the desk, the panel, and the pictures on the monitors, which are decoration. It never changes what a session is said to be doing, and never sends its person to the bench or the fleet screen.

To add a role: `ROLES` in `site/js/roles.js`. For things on the desk add it to `KITS` and `kit()` in `gear.js`, for the monitors to `FOR` in `screens.js`.

## The model

The body and joints are those of Apollo by Apptronik, from its public description (Apache 2.0). `pipeline/robot/robot.mjs` simplifies it, adds hands with moving fingers, and writes `site/robot.bin`. See `docs/PIPELINE.md`.
