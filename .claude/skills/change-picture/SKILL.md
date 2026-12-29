---
name: change-picture
description: Change or add a picture effect in the Agent office, such as shadows, sky, reflections, light shafts, steam and smoke, bloom, motion blur, film grain, skin, leaves or the color grade. Use when the page should look better, softer, brighter or more real, or when an effect looks wrong or costs too much.
---

# Change the picture

Read the table in `docs/PICTURE.md` first. It says where each effect is and at which quality it draws.

## Rules

- **Draw the room once.** Use what is there: the sun's shadow map, and the depth and normals of the contact shadow pass (`ao`).
- Something that costs time belongs to Full (`Q.level > 2`), and gets a switch: a name in `LOOK` in `main.js` and a line in `#pico` in `index.html`.
- New materials and lights change what `prepare()` in `main.js` has to get ready before the first picture. If `renderer.info.programs.length` jumps (it was 76), materials are made twice and the opening gets slow.
- No flashing. Nothing that moves by itself for somebody who asked for less motion (`calm`).
- A new pass goes in before `bloom`, with `composer.insertPass`. It must work with bright values above 1.
- A new opaque material needs `patch()`, or it leaves 1 in the picture's alpha and gets no reflections. Glass, tags and particles are hidden while `ao` draws: add new ones to `ao.render` in `main.js`.
- `patch()` and the soft shadows replace text inside three.js' shaders. If a replacement finds nothing, nothing fails.

## Look at it

Compare the same view before and after, by day and in the evening:

```bash
node tools/shots.mjs --quality 3 --name before
node tools/shots.mjs --quality 3 --evening --name before-evening
node tools/shots.mjs --person Ben --dist 0.9 --quality 3     # skin and hair
```

The default is quality 2, which hides most effects. Without a graphics card, quality 3 takes over a second a frame, so never judge speed there: `node tools/speed.mjs --chrome` on a real computer.

Then run `node tools/ui.mjs demo`, and update the table in `docs/PICTURE.md`.
