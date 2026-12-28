#!/usr/bin/env python3
"""Rebuilds the room and people. Run "python make.py --help".

Order matters: each step uses the results of the ones before it.
  textures  surface textures             under 1 min
  model     the furnished room           under 1 min    build/office.blend, layout.json, mats.json
  bake      joins, unwraps, small parts  5 min    build/bake/geo.blend and V_*.npy
  split     thin parts                   2 min    build/bake/geo2.blend
  light     path-traced light maps      25 min    build/bake/{A,B}_{S,U,L}.npy
  denoise   cleans the light maps        under 1 min    site/tex/lm_*.jpg
  room      packs the room               1 min    site/room.json and site/tex/*.webp
  chair     the desk chair               1 min    site/chair.json
  street    the view outside            10 min    site/tex/city_*.webp
  people    people and movements         2 min    needs people/fetch.sh and "npm install" in people/
Times are from 4 processor cores without a graphics card.
"""

import argparse
import os
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
STEPS = {
    "textures": lambda q, hq, hi: [["textures.py"]],
    "model": lambda q, hq, hi: [["model.py"]],
    "bake": lambda q, hq, hi: [["bake.py", "8" if q else ("128" if hq else "96")]],
    "split": lambda q, hq, hi: [["split.py", "8" if q else ("192" if hq else "128")]],
    "light": lambda q, hq, hi: [["lightmaps.py", *(["1024", "2"] if q else ["4096" if hi else "3072", "64" if hq else "16"])]],
    "denoise": lambda q, hq, hi: [["denoise.py"]],
    "room": lambda q, hq, hi: [["export.py"]],
    "chair": lambda q, hq, hi: [["chair.py"]],
    "street": lambda q, hq, hi: [
        ["street.py", "day", "640" if q else "2560"],
        ["street.py", "dusk", "640" if q else "2560"],
        ["street.py", "sky", "640" if q else "2560"],
        ["street_tex.py"],
    ],
    "people": lambda q, hq, hi: [["people/people.mjs"], ["people/clips.mjs"], ["people/textures.py"]],
}
ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("steps", nargs="+", choices=[*STEPS, "all"], help='steps to run, or "all" for everything except people')
ap.add_argument("--quick", action="store_true", help="rough light and a small street, to check a change in a few minutes")
ap.add_argument("--hq", action="store_true", help="high-quality 64-sample light maps for cleaner shadows")
ap.add_argument("--4k", dest="hi", action="store_true", help="4096x4096 light maps (uses more GPU memory)")
a = ap.parse_args()
todo = [s for s in STEPS if s in a.steps or ("all" in a.steps and s != "people")]
for s in todo:
    for c in STEPS[s](a.quick, a.hq, a.hi):
        t = time.time()
        print(f'== {s}: {" ".join(c)}', flush=True)
        r = subprocess.run([sys.executable if c[0].endswith(".py") else "node", os.path.join(HERE, c[0]), *c[1:]], cwd=HERE)
        if r.returncode:
            sys.exit(f'{c[0]} stopped with an error. Fix it, then run: python make.py {" ".join(todo[todo.index(s):])}')
        print(f"== {s} took {time.time() - t:.0f} s", flush=True)
