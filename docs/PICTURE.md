# The picture

Every effect on the page, where it is, and how it's switched off. Three quality levels: 1 Light, 2 Balanced, 3 Full. "All" means at every level.

| Effect | How it's done here | Where | Level | Switch under Picture |
|---|---|---|---|---|
| Textures | Wood, carpet, plaster, concrete, marble, felt and fabric, calculated from noise in Blender | `pipeline/textures.py`, `site/tex/` | all | |
| Light of the room | Calculated ahead in Blender as light maps for sky, sun and lamps, mixed by time of day | `pipeline/lightmaps.py`, `patch()` in `core.js` | all | |
| Ambient occlusion | Large corners are in the light maps. Where people, chairs and small things touch, it's calculated for each frame at half size (GTAO), and `LightPass` puts it into the picture | `ao` in `main.js` | 3 | |
| HDR sky | Calculated with the sky's real range of brightness and drifting clouds. It isn't a photo (HDRI). The park outside is a picture | `sky()` in `room.js` | all | |
| Soft shadows | Sharper near the thing that casts them, softer further away | top of `patch` in `core.js` | 3, below that a small even blur | Soft shadows |
| Translucency | Leaves glow with the sun behind them | `leaf()` in `core.js` | all | |
| Screen space reflections | On tables, counters and metal | `LightPass` in `fx.js` | 3 | Reflections on tables |
| Planar reflection | The floor is a true mirror picture, blurred by how rough it is | `reflect()` in `main.js` | 2 and 3 | |
| Particles | Steam over coffee, solder smoke that the hood draws in, water at the tap, dust in the sun | `air.js` | all | Steam, smoke and dust |
| Rain on the windows | Drops are small lenses that show the view outside upside down. They grow, run down in fits and starts, leave a thin line of water and take the drops in their way with them. From far, drops too small to see mottle the glass | `rain.js`, the facade glass in `room.js` | all, with the view bent by each drop at 3 | Drops on the windows |
| Bloom | A little glow around lamps, windows and glints | `bloom` in `main.js` | all | |
| Motion blur | Only while the camera moves, and never for somebody who asked for less motion | `MotionPass` in `fx.js` | 3 | Motion blur |
| Noise | Fine film grain, stronger in the dark. It also hides steps in smooth areas | last line of `grade` in `main.js` | all | |
| Subsurface scattering | Skin only: red light reaches further into the shade than blue. This is an approximation, not a simulation of light inside the skin | `skin()` in `core.js` | all | |
| Volumetric light | Sunbeams in the air, from the sun's shadow map | `LightPass` in `fx.js` | 3 | Light shafts |
| Color grade | AgX tone curve, cooler shadows, warmer lights, a little darker towards the edges | `grade` in `main.js` | all | |

They are drawn in this order: room, contact shadows, light shafts and reflections, motion blur, bloom, color grade with noise.

Automatic starts at Full and steps down when frames are slow: first a picture of 85% size, then no shafts, table reflections and motion blur, then a lower level, which also ends the contact shadows, then fewer people off duty. While you work in another window it draws half as often.

Sunbeams are calculated at a third of the size and the floor's mirror picture is at most 640 pixels wide, because both are blurred afterwards.

## What it can't do

- Screen space reflections show only what is in the picture already.
- Particles, screens and glass get no reflections of their own on tables.
- Speed was measured on one graphics card, see `docs/KNOWN-GAPS.md`. `node tools/gpu.mjs` says what each effect costs on yours.

`node tools/ui.mjs demo` checks that every effect draws at Full. How they look has to be seen: skill `change-picture`.
