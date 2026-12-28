"""Models the desk chair, which the page repeats at every desk."""

import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import *
from lib import *
import numpy as np
from pack import Pack

bpy.ops.wm.read_factory_settings(use_empty=True)
S.tag = "vc"


def seatf(c):
    x, y, z = c
    d = (abs(x) / 0.25) ** 2 * 0.012 + (max(0, y - 0.12) / 0.13) ** 2 * (-0.030)
    return Vector((x, y, z + d * (1 if z > 0 else 0.8)))


pad("seat", (0, 0.01, 0.445), (0.49, 0.47, 0.075), "fabric", r=0.034, n=8, fn=seatf)


def backf(c):
    x, y, z = c
    y += (x / 0.23) ** 2 * 0.055 + 0.035 * math.cos((z + 0.02) / 0.27 * 1.5) - 0.02
    w = 1 - 0.10 * max(0, z / 0.27) ** 2
    return Vector((x * w, y, z))


o = pad("back", (0, 0, 0), (0.45, 0.05, 0.56), "fabric", r=0.024, n=9, fn=backf)
o.matrix_world = Matrix.Translation((0, -0.262, 0.78)) @ Matrix.Rotation(math.radians(9), 4, "X")
o = pad("frame", (0, 0, 0), (0.475, 0.016, 0.585), "white", r=0.0078, n=9, seg=2, fn=backf)
o.matrix_world = Matrix.Translation((0, -0.284, 0.78)) @ Matrix.Rotation(math.radians(9), 4, "X")
tube(
    "spine",
    [(0, -0.05, 0.375), (0, -0.20, 0.375), (0, -0.29, 0.42), (0, -0.318, 0.55), (0, -0.305, 0.68)],
    0.019,
    "white",
    seg=14,
)
# ergonomic Y-brace lumbar support across lower backrest
for s in (-1, 1):
    tube(
        f"lumb{s}",
        [(0, -0.312, 0.63), (s * 0.11, -0.295, 0.64), (s * 0.21, -0.268, 0.66)],
        0.011,
        "white",
        seg=12,
    )
# sculpted T-armrests with matte soft-touch elbow pads (clear of desk underside at z=0.715)
for s in (-1, 1):
    tube(
        f"arm{s}",
        [(s * 0.10, -0.02, 0.385), (s * 0.255, -0.02, 0.40), (s * 0.278, -0.01, 0.48), (s * 0.278, 0.01, 0.635)],
        0.013,
        "white",
        seg=12,
    )
    pad(f"armp{s}", (s * 0.278, 0.02, 0.648), (0.068, 0.225, 0.022), "blackmatte", r=0.009, n=4)
box("mech", (0, -0.02, 0.385), (0.20, 0.26, 0.045), "blackmatte", bev=0.012, seg=3)
tube("lev", [(0.08, 0.03, 0.385), (0.24, 0.05, 0.385)], 0.006, "blackmatte", seg=8)
cyl("gas", (0, 0, 0.27), 0.014, 0.22, "steel", seg=20)
cyl("gas2", (0, 0, 0.155), 0.025, 0.15, "blackmatte", seg=22)
cyl("hub", (0, 0, 0.09), 0.038, 0.05, "white", seg=26, bev=0.006)
for i in range(5):
    a = i * 2 * math.pi / 5 + 0.3
    X = Matrix.Rotation(a, 4, "Z")
    bm = bmesh.new()
    v = [
        bm.verts.new(p)
        for p in (
            (0.02, -0.024, 0.075),
            (0.02, 0.024, 0.075),
            (0.02, 0.024, 0.112),
            (0.02, -0.024, 0.112),
            (0.31, -0.013, 0.066),
            (0.31, 0.013, 0.066),
            (0.31, 0.013, 0.083),
            (0.31, -0.013, 0.083),
        )
    ]
    for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        bm.faces.new([v[k] for k in f])
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.005, segments=2, profile=0.5, affect="EDGES")
    o = frombm("leg", bm, "white")
    autosmooth(o)
    o.matrix_world = X
    for s in (-1, 1):
        o = cyl("cas", (0, 0, 0), 0.027, 0.018, "blackmatte", seg=20, axis="X", bev=0.004)
        o.matrix_world = (
            X
            @ Matrix.Translation((0.30, 0, 0.028))
            @ Matrix.Rotation(0.9 + i, 4, "Z")
            @ Matrix.Translation((s * 0.015, 0, 0))
            @ Matrix.Rotation(math.pi / 2, 4, "Y")
        )
    o = cyl("cst", (0, 0, 0), 0.007, 0.03, "steel", seg=10)
    o.matrix_world = X @ Matrix.Translation((0.30, 0, 0.058))
bpy.ops.object.select_all(action="SELECT")
C.view_layer.objects.active = S.objs[0]
bpy.ops.object.convert(target="MESH")
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
G = {}
for o in S.objs:
    G.setdefault(o.data.materials[0].name, []).append(o)
J = []
for m, L in G.items():
    bpy.ops.object.select_all(action="DESELECT")
    for o in L:
        o.select_set(True)
    C.view_layer.objects.active = L[0]
    bpy.ops.object.join()
    L[0].name = m
    J.append(L[0])
sc = C.scene
sc.render.engine = "CYCLES"
sc.cycles.samples = 96
w = D.worlds.new("w")
sc.world = w
w.light_settings.distance = 1.2
me = D.meshes.new("g")
me.from_pydata([(-2, -2, 0), (2, -2, 0), (2, 2, 0), (-2, 2, 0)], [], [(0, 1, 2, 3)])
C.collection.objects.link(D.objects.new("g", me))
bpy.ops.object.select_all(action="DESELECT")
for o in J:
    a = o.data.color_attributes.new("ao", "FLOAT_COLOR", "POINT")
    o.data.color_attributes.active_color = a
    o.select_set(True)
C.view_layer.objects.active = J[0]
bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
P = Pack()
yup = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
for o in J:
    me = o.data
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
    uv = np.empty(len(me.loops) * 2, "f")
    me.uv_layers["UVMap"].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    c = np.empty(len(co) * 4, "f")
    me.color_attributes["ao"].data.foreach_get("color", c)
    c = c.reshape(-1, 4)[:, :1]
    c = np.repeat(np.clip(c, 0, 1), 4, 1)
    print(o.name, "ao", c.mean())
    P.mesh(
        o.name,
        o.name,
        yup(co[vi[li]]),
        yup(cn[li]),
        dict(uv=np.round(uv[li], 4).astype(np.float32) + 0.0, ao=(c[vi[li]] * 255).astype(np.uint8)),
        kind="d",
    )
P.save(SITE + "chair.json")
