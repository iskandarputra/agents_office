# How the room, light and people are made

Everything the page loads from `site/` that isn't code comes from `pipeline/`. You only need this to change the room, the light or the people.

## Set up

Built with Python 3.13, Blender 5.3.1 as a Python module, and Node.js 22 on Linux.

```bash
cd pipeline
python3.13 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt        # Blender's module takes about 1 GB on disk
python make.py all --quick             # a rough version, about 6 minutes on 4 cores
python make.py all                     # the real one, about 45 minutes on 4 cores
node ../tools/page-size.mjs            # corrects the loading bar
```

People come from Microsoft Rocketbox, which is too large to include:

```bash
sh people/fetch.sh                     # about 7 GB, at a fixed version
(cd people && npm install)
python make.py people
```

The coffee robot comes from the public description of Apptronik's Apollo, about 70 MB on disk:

```bash
sh robot/fetch.sh                      # at a fixed version
(cd robot && npm install)
node robot/robot.mjs                   # writes site/robot.json, about a minute
```

It simplifies each part twice, once for close up and once for shadows, reflections and far away. It leaves out nothing that moves, and adds simple hands with fingers.

`make.py` writes straight into `site/`. To keep the current room while you try things, set `OFFICE_SITE=/tmp/try/`. Scratch files go to `pipeline/build/`.

Run one step or several: `python make.py model bake split light denoise room`.

## Steps

| Step | Script | Makes |
|---|---|---|
| `textures` | `textures.py` | Wood, carpet, plaster, concrete, marble, felt and fabric, from noise |
| `model` | `model.py`, `lab.py`, `lobby.py`, `lib.py` | `build/office.blend`: the furnished room. `layout.json`: lamps, seats, glass, screens. `mats.json`: surfaces |
| `bake` | `bake.py`, `light.py` | Joins everything by surface, lays it out for light maps, and computes light for the probe grid and very small parts |
| `split` | `split.py` | Finds parts narrower than 5 pixels in the light map and gives them light per vertex |
| `light` | `lightmaps.py`, `light.py` | Six light maps: sky (S), sun after its first bounce (U) and lamps (L), for the shell (A) and the furniture (B) |
| `denoise` | `denoise.py` | Fills the gaps, removes noise, adds S and U, and saves `site/tex/lm_*.jpg` |
| `room` | `export.py`, `pack.py` | `site/room.json` and the textures as WebP |
| `chair` | `chair.py` | `site/chair.json`. Chairs move, so they aren't in the light maps |
| `street` | `street.py`, `street_tex.py` | The view outside: a park with a lake, seen from the second storey, by day and at dusk, and where the sky is. The page draws the sky itself (`room.js`) |
| `people` | `people/*.mjs`, `people/textures.py` | one `.glb` and the pictures for each person in `site/people/`, `clips.json`, `play.json` (movements for off duty) |

Which steps you need:

| You changed | Run |
|---|---|
| A surface texture | `textures room` |
| A tint or roughness in `lib.py` | `model room`, and the light too if the colour changed much |
| Furniture, walls or lamps | `model bake split light denoise room` |
| Lamps, sun or sky in `light.py` | `bake split light denoise room` |
| Light map cleaning | `denoise` |

## Light

- Lengths are metres. The light is in real proportions, not real units: only the balance between sky, sun and lamps matters. `RD` and `RL` in `site/js/core.js` give the brightest value a light map can hold, and must match `R` in `denoise.py`. `RV` in `export.py` does the same for light per vertex and is saved in `room.json`.
- Light maps are 3072 × 3072 with 16 samples per pixel, then cleaned with Blender's noise removal. For more samples: `python lightmaps.py 3072 64`, then `make.py denoise`.
- Direct sun is left out, because the page draws it live. `SUN` in `site/js/room.js` and in `light.py` must stay the same direction.
- The page checks nothing: if light maps and `room.json` come from different runs of `bake`, the light lands in the wrong places. Always run `room` after `bake`.

## Packed files

`room.json` and `chair.json` hold a list of meshes and one block of numbers. `pack.py` writes them and `geom()` in `core.js` reads them. Positions are stored as whole numbers within each mesh's own box. Mesh names are `kind__group__surface`: kind `l` has a light map, `v` has light per vertex.

`clips.json` holds the movements for men and women separately, 15 or 30 frames a second. Bones that don't move in a clip are stored once.

## Fragile spots

- `export.py` finds the pictures inside the three sample models by the names Blender gives them, like `Image_2.004`. Adding a model or changing the order in `model.py` shifts those names. Print `[i.name for i in bpy.data.images]` and correct them.
- `light.py` creates objects whose names start with `a`, `sun` and `portal`, and the scripts pick them by that name.
- Everything is random with a fixed seed, so a change early in `model.py` can move books and leaves further on.
