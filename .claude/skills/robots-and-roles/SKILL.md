---
name: robots-and-roles
description: Change the Agent office's coffee robot, tray robot, fleet screen, electronics bench or the roles people can have. Use for the coffee service, robot walking, batteries and faults, connecting a real robot feed, roles.json, or things on a desk that belong to a role.
---

# Robots and roles

Read `docs/ROBOTS.md` first.

## Rules

- Robots serve people. They never read, change or delay a session.
- Someone whose session works never orders by themselves. `lazy()` in `coffee.js` decides.
- Say "Simulated" wherever simulated robot data shows.
- A role comes only from `roles.json` or an event's `job`. Never guess it from a folder name or a file. The folder's path must not leave the hook.

## Try things

In the browser console:

```js
const c = office.sim.coffee
c.order(office.agents[0])        // Bring coffee
c.battery = 0.1                  // low battery
c.job; c.fault; c.queue
office.gear.source.read()        // what the fleet screen gets
office.view('robots'); office.view('lab'); office.view('bench'); office.view('probe'); office.view('hood'); office.view('fleet')
```

## Common changes

| To change | Where |
|---|---|
| Where cups may go | `TABLES` and `DESK()` in `coffee.js`. Heights must match the furniture |
| How often people order | `this.next` in `update()` in `coffee.js` |
| Battery | `LOW`, and the numbers in `update()` in `coffee.js` and `tray.js` |
| Walking speed | `top` in `go()`. Over 0.9 metres a second the steps get too long |
| How it stands and carries | `REST`, `WORK` in `gait.js`, `CARRY` in `coffee.js` |
| Places of the chargers and fleet screen | the top of `gear.js`, and `RECT` in `nav.js` |
| Lab: places, displays, iron | `lab.js`. The room and equipment: `pipeline/lab.py`, then the light again (skill: `change-room`) |
| The map | `drawFleet()` in `fleet.js` |
| Things on a desk | `kit()` in `gear.js` |

A trip can be cut off when the demo changes the day. Clean up in `end()`.

## Check

```bash
npm test
node tools/ui.mjs robots
node tools/soak.mjs && node tools/soak.mjs --live && node tools/soak.mjs --off
node tools/shots.mjs            # look at the robots view, and at a cup in the hand
```
