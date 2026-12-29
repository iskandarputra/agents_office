"""Turns the street pictures into the textures the page loads."""

import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import *
import bpy
import numpy as np
import os
from PIL import Image

O = SITE + "tex/"
for m, rng in (("day", 3.2), ("dusk", 1.15)):
    f = BUILD + f"city_{m}.exr"
    if not os.path.exists(f):
        continue
    i = bpy.data.images.load(f)
    i.colorspace_settings.name = "Non-Color"
    w, h = i.size
    a = np.empty(w * h * 4, "f")
    i.pixels.foreach_get(a)
    a = a.reshape(h, w, 4)[::-1, :, :3].copy()
    print("##", m, w, h, np.percentile(a, [1, 25, 50, 75, 99]).round(3))
    y = (np.arange(h)[:, None] / h - 0.5) * np.pi / 2  # simple aerial haze: strongest at the horizon
    hz = np.exp(-((np.abs(y) / 0.10) ** 1.3))[..., None] * (0.12 if m == "day" else 0.18)  # a park: clear air
    sky = a[int(h * 0.30) : int(h * 0.36)].mean((0, 1))
    a = a * (1 - hz) + sky * hz * (1.05 if m == "day" else 1.3)
    if m == "day":
        a *= 1.0
    else:
        a *= np.clip(0.5 / np.percentile(a, 97), 0.2, 6)
    from scipy.ndimage import gaussian_filter as gf

    a = np.stack(
        [gf(a[..., k], w / 2560 * 1.5) for k in range(3)], -1
    )  # the camera is focused indoors, so the street is slightly soft
    if m == "day":
        a = a * 1.3 + 0.03
    e = np.clip(a / rng, 0, 1)
    e = np.where(e <= 0.0031308, e * 12.92, 1.055 * np.maximum(e, 1e-9) ** (1 / 2.4) - 0.055)
    Image.fromarray((e * 255 + 0.5).astype("uint8")).save(O + f"city_{m}.webp", quality=88)

# where the sky is. The page draws the sky itself there, with clouds
f = BUILD + "city_sky.exr"
if os.path.exists(f):
    from scipy.ndimage import gaussian_filter as gf

    i = bpy.data.images.load(f)
    w, h = i.size
    a = np.empty(w * h * 4, "f")
    i.pixels.foreach_get(a)
    a = 1 - np.clip(a.reshape(h, w, 4)[::-1, :, 3], 0, 1)
    a = gf(a, w / 2560 * 1.2)
    Image.fromarray((a * 255 + 0.5).astype("uint8")).save(O + "city_sky.webp", quality=90)
