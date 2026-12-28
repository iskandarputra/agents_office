"""Joins the modelled room, unwraps it for light maps, and works out the light of small parts and of the probe grid."""

import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import *
import bpy
import json
import math
import time
import numpy as np
from mathutils import Vector
import light

SPP = int(sys.argv[1]) if len(sys.argv) > 1 else 96
OUT = BAKE
D = bpy.data
C = bpy.context
bpy.ops.wm.open_mainfile(filepath=BUILD + "office.blend")
D = bpy.data
C = bpy.context
lay = json.load(open(BUILD + "layout.json"))
t0 = time.time()


def log(*a):
    print("##", round(time.time() - t0), *a, flush=True)


def sel(L, act=None):
    bpy.ops.object.select_all(action="DESELECT")
    for o in L:
        o.select_set(True)
    C.view_layer.objects.active = act or L[0]


obs = [o for o in D.objects if o.type == "MESH" and "grp" in o]
for o in obs:
    if o.data.users > 1:
        o.data = o.data.copy()
sel(obs)
bpy.ops.object.convert(target="MESH")
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
G = {}
for o in obs:
    me = o.data
    for a in list(me.uv_layers)[1:]:
        me.uv_layers.remove(a)
    if me.uv_layers:
        me.uv_layers[0].name = "UVMap"
    else:
        me.uv_layers.new(name="UVMap")
    m = me.materials[0].name if me.materials else "white"
    if "imp" in o:
        m = o["imp"] + "__" + m.split(".0")[0].replace(" ", "_")
    if o["tag"] == "vc" or m in ("glow", "glowwarm", "shade"):
        k = ("v", o["grp"] if o["grp"] == "ceil" else "furn", m)
    else:
        k = ("l", o["grp"], m)
    if (
        "imp" not in o
        and D.materials.get(m, None) is not None
        and m in ("paint", "gloss", "leaf")
        and "Color" not in me.color_attributes
    ):
        print("NOCOL", o.name)
    if "Color" in me.color_attributes and m not in ("paint", "gloss", "leaf"):
        me.color_attributes.remove(me.color_attributes["Color"])
    G.setdefault(k, []).append(o)
J = []
for k, L in G.items():
    sel(L)
    if len(L) > 1:
        bpy.ops.object.join()
    o = C.view_layer.objects.active
    o.name = "__".join(k)
    o["k"] = k[0]
    o["g"] = k[1]
    J.append(o)
log(
    "joined",
    len(J),
    "tris",
    sum(len(p.vertices) - 2 for o in J for p in o.data.polygons),
    "verts",
    sum(len(o.data.vertices) for o in J),
)
A = [o for o in J if o["k"] == "l" and o["g"] in ("arch", "ceil")]
B = [o for o in J if o["k"] == "l" and o["g"] == "furn"]
VC = [o for o in J if o["k"] == "v"]


def unwrap(L, margin):
    for o in L:
        u = o.data.uv_layers.new(name="LM")
        o.data.uv_layers.active = u
    sel(L)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.reveal()
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(66), island_margin=0, area_weight=0, correct_aspect=False, scale_to_bounds=False
    )
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(
        udim_source="CLOSEST_UDIM",
        rotate=True,
        rotate_method="AXIS_ALIGNED",
        scale=True,
        merge_overlap=False,
        margin_method="ADD",
        margin=margin,
        shape_method="AABB",
    )
    bpy.ops.object.mode_set(mode="OBJECT")
    ar = 0
    for o in L:
        uv = np.empty(len(o.data.uv_layers["LM"].data) * 2, "f")
        o.data.uv_layers["LM"].data.foreach_get("uv", uv)
        if uv.min() < -0.01 or uv.max() > 1.01:
            print("UV RANGE", o.name, uv.min(), uv.max())


unwrap(A, 1.6 / 2048)
log("unwrap A")
unwrap(B, 1.2 / 2048)
log("unwrap B")
# probes: small cubes whose faces sample light from six directions
nx, ny, zs = 15, 9, (0.55, 1.35, 2.2)
PV = []
PF = []
r = 0.02
for z in zs:
    for j in range(ny):
        for i in range(nx):
            c = Vector((0.6 + i * (16.8 / (nx - 1)), 0.55 + j * (9.9 / (ny - 1)), z))
            b = len(PV)
            for ax in range(3):
                for s in (1, -1):
                    n = Vector((0, 0, 0))
                    n[ax] = s
                    u = Vector((0, 0, 0))
                    u[(ax + 1) % 3] = 1
                    w = n.cross(u)
                    q = len(PV)
                    PV += [c + (n + a * u + d * w) * r for a, d in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                    PF.append((q, q + 1, q + 2, q + 3))
me = D.meshes.new("probes")
me.from_pydata(PV, [], PF)
me.materials.append(D.materials["white"])
po = D.objects.new("probes", me)
C.collection.objects.link(po)
po.visible_diffuse = False
po.visible_shadow = False
po.visible_glossy = False
po.visible_transmission = False
lay["probes"] = dict(nx=nx, ny=ny, nz=len(zs), x0=0.6, dx=16.8 / (nx - 1), y0=0.55, dy=9.9 / (ny - 1), z=zs)
po["k"] = "p"
json.dump(lay, open(OUT + "layout.json", "w"))
bpy.ops.wm.save_as_mainfile(filepath=OUT + "geo.blend", copy=True)
# lighting rigs
light.setup(lay, 1, 1, 1)
sc = light.cycles(SPP)
lamps = [
    o
    for o in D.objects
    if o.type == "LIGHT"
    and o.data.type in ("POINT", "SPOT")
    or (o.type == "LIGHT" and o.data.type == "AREA" and o.name.startswith("a"))
]
sun = [o for o in D.objects if o.name.startswith("sun")]
port = [o for o in D.objects if o.name.startswith("portal")]
bgs = C.scene.world.node_tree.nodes["Background"].inputs[1]
sky0 = bgs.default_value
log("lamps", len(lamps), "portals", len(port))


def rig(s, u, l):
    bgs.default_value = sky0 if s else 0
    for o in port:
        o.hide_render = not s
    for o in sun:
        o.hide_render = not u
    for o in lamps:
        o.hide_render = not l


def bakevc(L, name, filt):
    for o in L:
        a = o.data.color_attributes.get(name) or o.data.color_attributes.new(name, "FLOAT_COLOR", "POINT")
        o.data.color_attributes.active_color = a
    sel(L)
    bpy.ops.object.bake(type="DIFFUSE", pass_filter=filt, target="VERTEX_COLORS")


for r, (s, u, l), f in (
    ("S", (1, 0, 0), {"DIRECT", "INDIRECT"}),
    ("U", (0, 1, 0), {"INDIRECT"}),
    ("L", (0, 0, 1), {"DIRECT", "INDIRECT"}),
):
    rig(s, u, l)
    bakevc(VC + [po], "lm_" + r, f)
    log("VC", r)
    for o in VC + [po]:
        a = o.data.color_attributes["lm_" + r]
        c = np.empty(len(a.data) * 4, "f")
        a.data.foreach_get("color", c)
        np.save(OUT + f"V_{o.name}_{r}.npy", c.reshape(-1, 4)[:, :3])
log("done")
