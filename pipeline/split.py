"""Parts narrower than 5 texels would smear in a light map, so they get their light per vertex instead."""

import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import *
import bpy
import bmesh
import json
import time
import numpy as np
from bpy_extras import mesh_utils
import light

B = BAKE
N = 2048
PX = 5.0
t0 = time.time()
bpy.ops.wm.open_mainfile(filepath=B + "geo.blend")
D = bpy.data
C = bpy.context
new = []
stat = []
for o in [o for o in D.objects if o.type == "MESH" and o.name.startswith("l__")]:
    me = o.data
    me.uv_layers.active = me.uv_layers["LM"]
    uv = np.empty(len(me.loops) * 2, "f")
    me.uv_layers["LM"].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2) * N
    thin = set()
    for isl in mesh_utils.mesh_linked_uv_islands(me):
        li = [l for f in isl for l in me.polygons[f].loop_indices]
        q = uv[li]
        w = (q.max(0) - q.min(0)).min()
        if w < PX:
            thin.update(isl)
    stat.append((o.name, len(thin), len(me.polygons)))
    if not thin:
        continue

    def part(keep):
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.index in thin) != keep], context="FACES")
        if keep:
            for _ in range(6):
                L = [e for e in bm.edges if e.calc_length() > 0.45]
                if not L:
                    break
                bmesh.ops.subdivide_edges(bm, edges=L, cuts=1, use_grid_fill=True)
            bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        m = D.meshes.new(me.name)
        bm.to_mesh(m)
        bm.free()
        for x in me.materials:
            m.materials.append(x)
        return m

    a = part(True)
    t = D.objects.new("v" + o.name[1:] + ".thin", a)
    C.collection.objects.link(t)
    new.append(t)
    b = part(False)
    if len(b.polygons):
        o.data = b
    else:
        D.objects.remove(o)
print("## split", time.time() - t0, "thin verts", sum(len(o.data.vertices) for o in new), [s for s in stat if s[1]][:40])
bpy.ops.wm.save_as_mainfile(filepath=B + "geo2.blend", copy=True)
lay = json.load(open(B + "layout.json"))
light.setup(lay, 1, 1, 1)
sc = light.cycles(int(sys.argv[1]) if len(sys.argv) > 1 else 128)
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
    bpy.ops.object.select_all(action="DESELECT")
    for o in new:
        a = o.data.color_attributes.get("lm") or o.data.color_attributes.new("lm", "FLOAT_COLOR", "POINT")
        o.data.color_attributes.active_color = a
        o.select_set(True)
    C.view_layer.objects.active = new[0]
    bpy.ops.object.bake(type="DIFFUSE", pass_filter=f, target="VERTEX_COLORS")
    for o in new:
        a = o.data.color_attributes["lm"]
        c = np.empty(len(a.data) * 4, "f")
        a.data.foreach_get("color", c)
        np.save(B + f"V_{o.name}_{r}.npy", c.reshape(-1, 4)[:, :3])
    print("##", r, time.time() - t0, flush=True)
