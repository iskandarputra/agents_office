"""Shrinks the Rocketbox pictures of the people and saves them as WebP."""

import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from paths import *
import glob
import json
from PIL import Image
from multiprocessing import Pool

R = ROCKETBOX + "Avatars/"
O = SITE + "people/"
os.makedirs(O, exist_ok=True)

NAMES = [x.split("/")[1] for x in json.load(open(HERE + "people/people.json"))]


def job(a):
    name, f = a
    b = os.path.basename(f)[:-4]
    k = b.split("_", 1)[1]
    k = k.removesuffix("_a").removesuffix("_blue")  # a few files have names of their own
    im = Image.open(f)
    part = k.split("_")[0]
    if part not in ("body", "head", "opacity"):
        # a hat, glasses, tools: small on screen, so half the size and no picture of the shine
        if k.endswith("specular"):
            return b, im.mode, im.size
        im = im.convert("RGBA" if part == "glasses" and "opacity" in k else "RGB")
        im.resize((512, 512), Image.LANCZOS).save(f"{O}{name}_{part}_{k.split('_')[-1]}.webp", quality=86, alpha_quality=95)
    elif k == "opacity_color":
        import numpy as np
        from scipy.ndimage import distance_transform_edt as edt

        a = np.array(im.convert("RGBA"))
        m = a[..., 3] > 150
        i = edt(~m, return_distances=False, return_indices=True)
        a[..., :3] = a[..., :3][i[0], i[1]]
        c = Image.fromarray(a[..., :3]).resize((1024, 1024), Image.LANCZOS)
        al = Image.fromarray(a[..., 3]).resize((1024, 1024), Image.LANCZOS)
        c.putalpha(al)
        c.save(f"{O}{name}_opacity.webp", quality=86, alpha_quality=95, exact=True)
    elif k.endswith("color"):
        im.convert("RGB").resize((1024, 1024), Image.LANCZOS).save(f"{O}{name}_{k}.webp", quality=88)
    elif k.endswith("normal"):
        im.convert("RGB").resize((1024, 1024), Image.LANCZOS).save(f"{O}{name}_{k}.webp", quality=86)
    elif k.endswith("specular"):
        g = im.convert("L").resize((512, 512), Image.LANCZOS).point(lambda v: int(max(70, 235 - v * 0.95)))
        Image.merge("RGB", (g, g, g)).save(f"{O}{name}_{k}.webp", quality=80)
    return b, im.mode, im.size


J = [(f.split("/")[-3], f) for f in sorted(glob.glob(R + "*/*/Textures/*.tga")) if f.split("/")[-3] in NAMES]
if __name__ == "__main__":
    with Pool(4) as p:
        r = p.map(job, J)
    print(len(r), "textures")
