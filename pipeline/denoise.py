"""Fills the gaps between islands, removes the noise and writes the light maps the page loads."""

import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import *
import numpy as np
import os
import sys
import bpy
from scipy.ndimage import distance_transform_edt as edt, label

B = BAKE
O = SITE + "tex/"
R = 3.0
from PIL import Image


def denoise(x):
    sc = bpy.context.scene
    h, w = x.shape[:2]
    im = bpy.data.images.new("n", w, h, float_buffer=True)
    im.colorspace_settings.name = "Non-Color"
    a = np.ones((h, w, 4), "f")
    a[..., :3] = x
    im.pixels.foreach_set(a.ravel())
    im.filepath_raw = BUILD + f"n{os.getpid()}.exr"
    im.file_format = "OPEN_EXR"
    im.save()
    im = bpy.data.images.load(BUILD + f"n{os.getpid()}.exr", check_existing=False)
    im.colorspace_settings.name = "Non-Color"
    g = bpy.data.node_groups.new("c", "CompositorNodeTree")
    sc.compositing_node_group = g
    i = g.nodes.new("CompositorNodeImage")
    i.image = im
    d = g.nodes.new("CompositorNodeDenoise")
    g.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    o = g.nodes.new("NodeGroupOutput")
    try:
        d.inputs["HDR"].default_value = True
    except Exception:
        pass
    g.links.new(i.outputs[0], d.inputs["Image"])
    g.links.new(d.outputs[0], o.inputs[0])
    if not sc.camera:
        c = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
        sc.collection.objects.link(c)
        sc.camera = c
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 1
    sc.render.resolution_x = w
    sc.render.resolution_y = h
    sc.render.resolution_percentage = 100
    sc.render.use_compositing = True
    sc.render.compositor_device = "CPU"
    sc.view_settings.view_transform = "Raw"
    sc.render.image_settings.file_format = "OPEN_EXR"
    sc.render.image_settings.color_depth = "32"
    sc.render.filepath = BUILD + f"d{os.getpid()}.exr"
    bpy.ops.render.render(write_still=True)
    r = bpy.data.images.load(BUILD + f"d{os.getpid()}.exr", check_existing=False)
    r.colorspace_settings.name = "Non-Color"
    b = np.empty(w * h * 4, "f")
    r.pixels.foreach_get(b)
    return b.reshape(h, w, 4)[..., :3].copy()


def load(n):
    f = B + n + ".npy"
    return np.load(f) if os.path.exists(f) else None


def coverage(a, N):
    # a texel counts only when its centre lies inside a face, which is exactly what the baker writes
    M = np.zeros((N, N), bool)
    for o in GEO:
        if (o.name.split("__")[1] in ("arch", "ceil")) != (a == "A"):
            continue
        me = o.data
        me.calc_loop_triangles()
        uv = np.empty(len(me.loops) * 2, "f")
        me.uv_layers["LM"].data.foreach_get("uv", uv)
        uv = uv.reshape(-1, 2).astype("d") * N - 0.5
        for t in me.loop_triangles:
            p = uv[list(t.loops)]
            x0, y0 = np.maximum(np.floor(p.min(0)).astype(int), 0)
            x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int), N - 1)
            d = (p[1, 0] - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (p[1, 1] - p[0, 1])
            if x1 < x0 or y1 < y0 or abs(d) < 1e-9:
                continue
            X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
            u = ((X - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (Y - p[0, 1])) / d
            v = ((p[1, 0] - p[0, 0]) * (Y - p[0, 1]) - (X - p[0, 0]) * (p[1, 1] - p[0, 1])) / d
            M[y0 : y1 + 1, x0 : x1 + 1] |= (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
    return M


def grow(x, m):
    # Mirrors each island outward. Repeating its edge instead would draw streaks that the denoiser keeps and spreads inward.
    i = edt(~m, return_distances=False, return_indices=True)
    g = np.indices(m.shape)
    r = np.clip(2 * i - g, 0, np.array(m.shape)[:, None, None] - 1)
    n = label(m)[0]
    same = n[r[0], r[1]] == n[i[0], i[1]]
    i = np.where(same, r, i)
    return x[i[0], i[1]]


rng = np.random.default_rng(1)
GEO = []
bpy.ops.wm.open_mainfile(filepath=B + "geo2.blend")
GEO = [o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("l__")]
MASK = {a: coverage(a, load(a + "_S").shape[0]) for a in "AB"}
for a in "AB":
    s, u, l = load(a + "_S"), load(a + "_U"), load(a + "_L")
    for k, x in (("D", None if s is None else (s + (u if u is not None else 0))), ("L", l)):
        if x is None:
            continue
        cov = MASK[a]
        m = cov & ~(np.isnan(x).any(-1))
        x = np.clip(grow(np.nan_to_num(x), m), 0, 40)
        x = denoise(x.astype("f"))
        e = np.clip(x / R, 0, 1)
        e = np.where(e <= 0.0031308, e * 12.92, 1.055 * np.maximum(e, 1e-9) ** (1 / 2.4) - 0.055) * 255

        # after denoising, grow islands outward again so nothing bleeds in from a neighbour
        j = edt(~m, return_distances=False, return_indices=True)
        e = e[j[0], j[1]]
        e = np.clip(np.floor(e + rng.random(e.shape[:2])[..., None]), 0, 255).astype("uint8")[::-1]
        im = Image.fromarray(e)
        im.save(O + f"lm_{a}_{k}.jpg", quality=94, subsampling=0, optimize=True)
        print(
            a,
            k,
            "clipped",
            (x > R).mean().round(4),
            "zero",
            ((x.sum(-1) <= 0) & m).mean().round(3),
            os.path.getsize(O + f"lm_{a}_{k}.jpg") / 1e6,
        )
