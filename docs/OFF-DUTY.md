# Off duty

What people do when no session needs them. All of it is in `site/js/fun/`, and works the same in the live office and in the demo.

| File | Job |
|---|---|
| `fun.js` | `Fun`: who is there, what each person does, the evening's programme, party lights |
| `things.js` | The objects: table, arcade machine, record player, mirror ball, robot, confetti, paper plane |
| `tennis.js` | Ball, rally, points and the players' bodies |
| `arcade.js` | `BeanDrop`, the arcade game. People in the room and you play the same one |
| `moves.js` | Hands and feet placed by calculation: `Stance`, `limb()`, `grip()`, `doze()` |
| `sound.js` | Music and sounds, made from oscillators and noise |
| `radio.js` | The radio in the Off duty card, and the links to Malaysian stations. `server/radio.mjs` fetches the sound |
| `screens.js` | Results on the wall board, the film, the clock in the meeting room |
| `ui.js` | The Off duty card, your own games, the photo, the camera that follows the fun |

`live.js` has the change between working and relaxing. `core.js` has the party colours.

When you open the brief, `report()` sends the nearest free person to you, and `do_report()` lasts until you close it. They stay off duty the whole time, and a session can call them away.

Your own character is in `site/js/you.js`. When you talk to somebody off duty, they do the activity `do_you()`.

The tray robot is in `site/js/robot/tray.js`, because it also works on the demo's working day. The coffee robot is in `docs/ROBOTS.md`.

## Who is who

`sim.agents` holds everybody in the room. `sim.real` holds only people who stand for an agent.

| | Agent | Off duty |
|---|---|---|
| `a.off` | `false` | `true` |
| `a.d` | the agent from the feed | `{ id: null, state: 'off' }` |
| `a.name` | session or helper | a first name |
| `a.home` | their desk | `null` |
| What they're doing | `a.doing`, from the feed | `a.says`, from `SAYS` |
| Tag, list | dark, `#list` | light, `#offlist` |

## From relaxing to work and back

1. The feed names a new agent. `Live.join()` asks `call()` for the nearest person who's off duty, or the one the user chose for that project. If that character isn't in the room, the nearest person starts walking at once and changes on the way. The person becomes that agent at once: name, tag, list, panel.
2. `swap()` ends the activity. If the person is halfway into a chair, it finishes that first. `tidy()` puts the bat, mug or phone down.
3. `life()` walks them to the desk a little faster than usual.
4. When the session ends, `goodbye()` hands over a helper's result. `Fun.room()` says whether they can stay. If so, `free()` makes them a relaxing person again. If not, they leave through the door.

**Taking turns.** When nobody works, somebody goes home every few minutes and a person you haven't seen yet comes in (`staff()` in `fun.js`). If the user picked people for the office, only those come (`cast.crew`), and `bring()` lets a newly picked one in right away.

An agent with an open session and nothing to do joins in after 20 to 45 seconds (`a.playing`). They keep the session's name, and `Live.update()` calls them back when the state changes.

With nobody free, a new agent walks in through the door, as before.

## At a desk and in the meeting room

- `do_desk`: a game, chess, a video, a drawing or a trip to plan. `PC` has the list, and `funDesk()` in `screens.js` the pictures. Everyone has a desk they like. `a.pc` says what's on the screen.
- `do_meeting`: up to six people around the table, one of them may stand at the display. `TOPICS` has what they talk about, never work, and the display shows it with their votes. A film ends the talk, and they stay for it.
- People with an open session do neither, because their desk and its screen belong to the session.
- A new session may get a chair that somebody off duty sits in. That person then becomes its agent, so nobody has to walk.

## Down to the street

`do_outside` in `fun.js` sends people down for some air, only with Surroundings on. `down()`, `up()` and `across()` in `sim.js` take them through the lobby, the lift and the entrance. While `a.trip` is set, no session gets that person: somebody upstairs is quicker. If a session needs exactly that look, a second person with the same look comes at once, see `call()` in `live.js`. When it rains, everybody comes in.

The terrace and the office are on one walking map, but `route()` and `nearest()` in `nav.js` never lead from one floor to the other. The robots stay upstairs.

The staff and guests on the ground floor (`Staff` in `ground.js`) are not off-duty people and not agents. Add somebody in `POSTS`.

## The programme

`Fun.plan()` switches between everyone doing their own thing (`mix`) and something shared: `match`, `dance`, `film`, `meeting`, `party`. While somebody works it stays at `mix`. `can()` gives each activity a weight for the moment, `LIKES` a preference for each person. Every minute or so there's a small surprise: a paper plane, the robot, a group photo.

## Add an activity

1. Write `*do_name(a)` in `fun.js`. Walk with `yield* this.sim.walk(a, x, z, yaw)`, then set `a.there = true`. Loop with `const dt = yield`, until `this.clock > a.until`.
2. Add it to `can()` with a weight, and to `SAYS` with the words people see.
3. Put everything that must be undone in `tidy(a)`. An activity can be cut off at any `yield`.
4. A new object needs a shape in `things.js`, a rectangle in `RECT` in `nav.js`, and `this.pick()` if it can be clicked. Give it materials with `this.mat(group, …)`, so it takes the light of its place.
5. Add a camera position to `scenes()`, so "Follow the fun" finds it.
6. Run `node tools/soak.mjs --off` and `node tools/soak.mjs --live`. They report anyone who gets stuck, jumps, or comes to the desk too late.

## Cost

Measured without a graphics card at 640×360, the room with the new objects takes as long to draw as before, within what the measurement varies (desks 725 and 699 ms, kitchen 583 and 604, lounge 519 and 500). If frames are slow, three people leave first, and only then does the picture get lighter. Screens draw only when the camera can see them.
