"""Packs the room for the page: shapes, light per vertex, probe grid, surfaces and textures."""

import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import *
import bpy
import numpy as np
import json
import os
from pack import Pack

B = BAKE
O = SITE
bpy.ops.wm.open_mainfile(filepath=B + "geo2.blend")
P = Pack()
RV = 6.0


def yup(a):
    return np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)


def enc(x):
    return np.clip(np.round(np.sqrt(np.clip(x / RV, 0, 1)) * 255), 0, 255).astype(np.uint8)


def V(n, r):
    f = B + f"V_{n}_{r}.npy"
    return np.load(f) if os.path.exists(f) else None


pr = None
for o in bpy.data.objects:
    if o.type != "MESH":
        continue
    me = o.data
    if o.name == "probes":
        n = len(me.vertices) // 24
        g = lambda r: (V("probes", r).reshape(n, 6, 4, 3).mean(2) if V("probes", r) is not None else np.full((n, 6, 3), 0.3))
        dd = np.round(g("S") + g("U"), 3)
        ll = np.round(g("L"), 3)
        pr = dict(D=dd.reshape(-1).tolist(), L=ll.reshape(-1).tolist())
        continue
    me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    li = np.empty(nt * 3, "i")
    me.loop_triangles.foreach_get("loops", li)
    vi = np.empty(len(me.loops), "i")
    me.loops.foreach_get("vertex_index", vi)
    co = np.empty(len(me.vertices) * 3, "f")
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    cn = np.empty(len(me.loops) * 3, "f")
    me.corner_normals.foreach_get("vector", cn)
    cn = cn.reshape(-1, 3)

    def uv(n):
        a = np.empty(len(me.loops) * 2, "f")
        me.uv_layers[n].data.foreach_get("uv", a)
        return a.reshape(-1, 2)

    v = vi[li]
    at = {}
    k, grp, mat = o.name.split("__", 2)
    mat = mat.split(".")[0]
    at["uv"] = np.round(uv("UVMap")[li], 4).astype(np.float32) + 0.0
    if k == "l":
        at["lm"] = np.round(np.clip(uv("LM")[li], 0, 1) * 65535).astype(np.uint16)
    else:
        s, u, l = (V(o.name, r) for r in "SUL")
        z = np.full((len(co), 3), 0.35)
        d = (s if s is not None else z) + (u if u is not None else 0)
        l = l if l is not None else z
        out = (co[:, 0] < 0.01) | (co[:, 1] > 10.99) | (co[:, 1] < 0.01) | (co[:, 0] > 22.89)
        x, y = co[:, 0], co[:, 1]
        out |= (y > 4.74) & (y < 4.905) & (x > 17.99)  # between the lab and the lobby
        out |= (x > 17.99) & (x < 18.09) & (y > 5.99) | (x > 21.29) & (y > 4.74) | (y > 9.39) & (x > 17.99)
        if grp != "city" and out.any() and (~out).sum() > 3:
            from scipy.spatial import cKDTree

            q = cKDTree(co[~out]).query(co[out])[1]
            d = d.copy()
            l = l.copy()
            d[out] = d[~out][q]
            l[out] = l[~out][q]
        at["ld"] = np.concatenate([enc(d), np.zeros((len(co), 1), np.uint8)], 1)[v]
        at["ll"] = np.concatenate([enc(l), np.zeros((len(co), 1), np.uint8)], 1)[v]
    if "Color" in me.color_attributes and mat in ("paint", "gloss", "leaf"):
        a = me.color_attributes["Color"]
        c = np.empty(len(a.data) * 4, "f")
        a.data.foreach_get("color", c)
        c = c.reshape(-1, 4)
        c = c[v] if a.domain == "POINT" else c[li]
        at["col"] = np.round(np.clip(np.sqrt(c), 0, 1) * 255).astype(np.uint8)
        at["col"][:, 3] = 0
    P.mesh(
        o.name,
        mat,
        yup(co[v]),
        yup(cn[li]),
        at,
        grp=grp,
        kind=k,
        atlas=("A" if grp in ("arch", "ceil") else "B") if k == "l" else "",
    )
lay = json.load(open(B + "layout.json"))
P.save(O + "room.json", layout=lay, probes=pr, mats=json.load(open(BUILD + "mats.json")), range=RV)
# textures of the imported sample models
W = O + "tex/"
os.makedirs(W, exist_ok=True)
sc = bpy.context.scene
from PIL import Image


def save(img, name, size, mode="RGB", q=88):
    i = bpy.data.images[img]
    w, h = i.size
    a = np.empty(w * h * 4, "f")
    i.pixels.foreach_get(a)
    a = (np.clip(a.reshape(h, w, 4)[::-1], 0, 1) * 255 + 0.5).astype("uint8")
    im = Image.fromarray(a)
    im = im if mode == "RGBA" else im.convert("RGB")
    im.resize((size, size), Image.LANCZOS).save(W + name + ".webp", quality=q)


save("Image_2.004", "pot_c", 512)
save("Image_3.004", "pot_n", 512)
save("Image_2", "sheen_c", 512)
save("Image_0.001", "sheen_n", 512)
save("Image_1", "sofa_n", 512)
save("Image_0.005", "pleaf_c", 512, "RGBA")
save("Image_1.005", "pleaf_n", 512)
save("Image_3", "swood_c", 512)
import glob

for f in glob.glob(TEX + "*.jpg"):
    n = os.path.basename(f)[:-4]
    im = Image.open(f)
    im.save(W + n + ".webp", quality=82 if n.endswith("_n") else 86)
print(sum(os.path.getsize(x) for x in glob.glob(W + "*")) / 1e6, "MB tex")
