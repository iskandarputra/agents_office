"""Where everything is. Override with environment variables to build somewhere else."""

import os

HERE = os.path.dirname(os.path.abspath(__file__)) + "/"
BUILD = os.path.join(os.environ.get("OFFICE_BUILD", HERE + "build"), "")  # scratch files, safe to delete
SITE = os.path.join(os.environ.get("OFFICE_SITE", HERE + "../site"), "")  # the page that gets the results
KHRONOS = HERE + "source/khronos/"  # three sample models, included
ROCKETBOX = os.path.join(os.environ.get("ROCKETBOX", HERE + "source/rocketbox"), "Assets", "")  # fetched by people/fetch.sh
TEX = BUILD + "tex/"
BAKE = BUILD + "bake/"
for d in (BUILD, TEX, BAKE, SITE + "tex/", SITE + "people/"):
    os.makedirs(d, exist_ok=True)
