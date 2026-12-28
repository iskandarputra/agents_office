"""Path traces the light maps: S sky, U sun after its first bounce, L lamps, for atlas A (shell) and B (furniture).
The margin stays 0. Blender writes the margin of one object over its neighbours when objects share an image."""

import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import *
import bpy
import json
import time
import numpy as np
import light

B = BAKE
RES = int(sys.argv[1]) if len(sys.argv) > 1 else 3072
SPP = int(sys.argv[2]) if len(sys.argv) > 2 else 16
t0 = time.time()
bpy.ops.wm.open_mainfile(filepath=B + "geo2.blend")
D = bpy.data
C = bpy.context
lay = json.load(open(B + "layout.json"))
light.setup(lay, 1, 1, 1)
sc = light.cycles(SPP)
LM = [o for o in D.objects if o.type == "MESH" and o.name.startswith("l__")]
G = {"A": [o for o in LM if o.name.split("__")[1] in ("arch", "ceil")], "B": [o for o in LM if o.name.split("__")[1] == "furn"]}
for o in D.objects:
    if o.name == "probes":
        o.hide_render = True
lamps = [
    o
    for o in D.objects
    if o.type == "LIGHT"
    and o.data.type in ("POINT", "SPOT")
    or (o.type == "LIGHT" and o.data.type == "AREA" and o.name.startswith("a"))
]
sun = [o for o in D.objects if o.name.startswith("sun")]
port = [o for o in D.objects if o.name.startswith("portal")]
bg = C.scene.world.node_tree.nodes["Background"].inputs[1]
sky = bg.default_value


def bake(L, f):
    im = D.images.new("t", RES, RES, float_buffer=True, alpha=True)
    im.colorspace_settings.name = "Non-Color"
    for o in L:
        for m in o.data.materials:
            nt = m.node_tree
            n = nt.nodes.get("BK") or nt.nodes.new("ShaderNodeTexImage")
            n.name = "BK"
            n.image = im
            nt.nodes.active = n
            n.select = True
            u = nt.nodes.get("BKU") or nt.nodes.new("ShaderNodeUVMap")
            u.name = "BKU"
            u.uv_map = "LM"
            nt.links.new(u.outputs[0], n.inputs[0])
        o.data.uv_layers.active = o.data.uv_layers["LM"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in L:
        o.select_set(True)
    C.view_layer.objects.active = L[0]
    bpy.ops.object.bake(type="DIFFUSE", pass_filter=f, margin=0, use_clear=True, target="IMAGE_TEXTURES")
    a = np.empty(RES * RES * 4, "f")
    im.pixels.foreach_get(a)
    D.images.remove(im)
    return a.reshape(RES, RES, 4)[..., :3].copy()


for r, (s, u, l), f in (
    ("S", (1, 0, 0), {"DIRECT", "INDIRECT"}),
    ("U", (0, 1, 0), {"INDIRECT"}),
    ("L", (0, 0, 1), {"DIRECT", "INDIRECT"}),
):
    bg.default_value = sky if s else 0
    for o in port:
        o.hide_render = not s
    for o in sun:
        o.hide_render = not u
    for o in lamps:
        o.hide_render = not l
    for a in "AB":
        np.save(B + f"{a}_{r}.npy", bake(G[a], f))
        print("##", a, r, round(time.time() - t0), flush=True)
