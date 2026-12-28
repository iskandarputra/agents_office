---
name: change-room
description: Change the Agent office room itself and compute its light again. Use for moving or adding furniture, walls, lamps or plants, changing colours and materials, the view outside, or fixing marks, seams or wrong brightness in the light.
---

# Change the room

Read `docs/PIPELINE.md` for setup and for which steps a change needs.

## Without computing light

- Contents of screens, whiteboard and pictures: `site/js/screens.js`
- Light shafts, reflections, motion blur: `site/js/fx.js`. Steam, smoke, water, dust: `site/js/air.js`. Sky and clouds: `view` in `site/js/room.js`. Softness of shadows: top of `patch` in `site/js/core.js`. Look at them with quality 3
- Glow, contrast, exposure, contact shadows: `bloom`, `grade`, `ao` in `site/js/main.js`
- Special surfaces of the sofa, reading chairs and plant: `SPECIAL` in `site/js/room.js`
- Glass door, lift doors, signs: `site/js/entrance.js`
- Displays in the lab: `site/js/robot/lab.js`

## With new light

1. **Model it** in `pipeline/model.py`, near similar things. The lab is in `lab.py` and the lobby in `lobby.py`; both come last, so changes there move nothing else. Use the shapes from `lib.py`: `box`, `cyl`, `lathe`, `tube`, `pad`, `leaves`. Lengths are metres: x along the windows, y into the room, z up. Surfaces are the names in `M` in `lib.py`.
   - Imported models go through `imp()`. Put the file and its licence in `pipeline/source/`, and credit it in `LICENSES.md` and the About window. Read "Fragile spots" in `docs/PIPELINE.md` first.
   - Add new things near the end if you can, above the line that writes `layout.json`. What comes after the file is saved is lost. Earlier changes shift the random placement of what follows.
2. **Keep the page in step:**
   - `RECT` and `DISC` in `site/js/nav.js`, so people walk around it
   - `PLACES` in `site/js/sim.js`, if a standing spot is now blocked
   - `VIEWS` in `site/js/main.js`, if it blocks a camera
3. **Try it roughly.** This keeps the real room as it is:
   ```bash
   cp -r site /tmp/try-site
   cd pipeline
   OFFICE_SITE=/tmp/try-site OFFICE_BUILD=/tmp/try-build python make.py textures model bake split light denoise room --quick
   cd .. && OFFICE_SITE=/tmp/try-site node tools/shots.mjs --at 13,1.7,6.7 --to 17.6,1.3,7.9
   ```
   Copy your changed `site/js` files to the try folder too.
4. **Compute the real light:** `python make.py model bake split light denoise room`, about 35 minutes on 4 cores.
5. `node tools/page-size.mjs`, then the checks below.

## When the light looks wrong

| You see | Cause |
|---|---|
| Light in entirely wrong places | `room.json` and the light maps are from different runs. Run `split light denoise room` |
| Dashes along edges | The margin. Look at `grow()` in `denoise.py` |
| Dark or bright lines on thin parts | They're wider than the limit in `split.py`. Raise `PX` |
| Blotches on large walls | Too few samples. `python lightmaps.py 3072 64`, then `make.py denoise` |
| Black object | Its faces point inward, or it stands inside something |
| Sunlight through a corner | The blocker boxes and shadow camera in `room.js` |

## Check

```bash
node tools/shots.mjs && node tools/shots.mjs --evening   # look at all of them
node tools/ui.mjs && node tools/soak.mjs --live
```
