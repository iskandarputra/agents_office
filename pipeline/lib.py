"""Shapes and materials that the models are made from: boxes, tubes, cushions, plants, books and so on."""

import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import *
import bpy
import bmesh
import math
import random
import json  # noqa: F401  used by the files that import everything from here
from mathutils import Vector, Matrix, noise as mn  # noqa: F401

D = bpy.data
C = bpy.context
T = TEX
# name: color tex, tint, normal tex, nstr, rough tex, rough, metal, metres per tile
M = {
    "floor": dict(c="floor_c", n="floor_n", ns=0.55, r="floor_r", s=2.4),
    "carpet": dict(c="carpet_c", n="carpet_n", ns=1.0, rough=0.98, s=0.5),
    "carpet2": dict(c="carpet_c", tint=[0.86, 0.95, 0.98], n="carpet_n", ns=1.0, rough=0.98, s=0.5),
    "rug": dict(c="rug_c", n="rug_n", ns=1.0, rough=0.98, s=1.0),
    "wall": dict(tint=[0.80, 0.785, 0.755], n="plaster_n", ns=0.35, rough=0.88, s=0.5),
    "accent": dict(tint=[0.115, 0.17, 0.165], n="plaster_n", ns=0.35, rough=0.85, s=0.5),
    "ceil": dict(c="concrete_c", n="concrete_n", ns=0.5, r="concrete_r", s=3.0),
    "concrete": dict(c="concrete_c", tint=[0.92, 0.92, 0.92], n="concrete_n", ns=0.6, r="concrete_r", s=2.0),
    "oak": dict(c="oak_c", n="oak_n", ns=0.45, r="oak_r", s=1.2),
    "walnut": dict(c="walnut_c", n="oak_n", ns=0.45, r="oak_r", s=1.2),
    "marble": dict(c="marble_c", rough=0.22, s=1.2),
    "felt": dict(c="felt_c", tint=[0.24, 0.30, 0.31], n="felt_n", ns=0.8, rough=0.97, s=0.25),
    "feltL": dict(c="felt_c", tint=[0.62, 0.60, 0.56], n="felt_n", ns=0.8, rough=0.97, s=0.25),
    "fabric": dict(c="fabric_c", tint=[0.34, 0.36, 0.38], n="fabric_n", ns=0.8, rough=0.95, s=0.1),
    "fabricW": dict(c="fabric_c", tint=[0.86, 0.84, 0.79], n="fabric_n", ns=0.5, rough=0.95, s=0.1),
    "black": dict(tint=[0.022, 0.022, 0.024], rough=0.42),
    "blackmatte": dict(tint=[0.03, 0.03, 0.032], rough=0.75),
    "white": dict(tint=[0.78, 0.78, 0.77], rough=0.38),
    "cream": dict(tint=[0.66, 0.63, 0.57], rough=0.6),
    "steel": dict(tint=[0.62, 0.62, 0.63], rough=0.28, metal=1),
    "brass": dict(tint=[0.72, 0.52, 0.27], rough=0.3, metal=1),
    "duct": dict(tint=[0.58, 0.59, 0.60], rough=0.36, metal=1),
    "paint": dict(tint=[1, 1, 1], rough=0.55, vcol=1),
    "gloss": dict(tint=[1, 1, 1], rough=0.2, vcol=1),
    "leaf": dict(tint=[1, 1, 1], rough=0.42, vcol=1, leaf=1),
    "soil": dict(tint=[0.05, 0.035, 0.025], rough=1),
    "epoxy": dict(c="concrete_c", tint=[1.25, 1.29, 1.31], rough=0.3, s=2.6),
    "labtop": dict(tint=[0.70, 0.71, 0.70], rough=0.42),
    "esd": dict(tint=[0.055, 0.17, 0.27], rough=0.72),
    "hazard": dict(tint=[0.72, 0.42, 0.04], rough=0.6),
    "glow": dict(tint=[1, 0.93, 0.82], emit=1),
    "glowwarm": dict(tint=[1, 0.80, 0.56], emit=1),
    "shade": dict(tint=[0.86, 0.80, 0.70], rough=0.9, emit2=1),
}


def srgb2lin(c):
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


_img = {}


def img(n, lin=False):
    k = (n, lin)
    if k not in _img:
        i = D.images.load(T + n + ".jpg")
        i = i if not lin else i
        if lin:
            i.colorspace_settings.name = "Non-Color"
        _img[k] = i
    return _img[k]


def mat(n):
    if n in D.materials:
        return D.materials[n]
    d = M[n]
    m = D.materials.new(n)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    t = d.get("tint", [1, 1, 1])
    if d.get("vcol"):
        a = nt.nodes.new("ShaderNodeVertexColor")
        a.layer_name = "Color"
        nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
    elif d.get("c"):
        u = nt.nodes.new("ShaderNodeUVMap")
        u.uv_map = "UVMap"
        x = nt.nodes.new("ShaderNodeTexImage")
        x.image = img(d["c"])
        nt.links.new(u.outputs[0], x.inputs[0])
        mx = nt.nodes.new("ShaderNodeVectorMath")
        mx.operation = "MULTIPLY"
        mx.inputs[1].default_value = t
        nt.links.new(x.outputs[0], mx.inputs[0])
        nt.links.new(mx.outputs[0], b.inputs["Base Color"])
    else:
        b.inputs["Base Color"].default_value = (*t, 1)
    b.inputs["Roughness"].default_value = d.get("rough", 0.5)
    b.inputs["Metallic"].default_value = 0  # metals bake as diffuse so their bounce stays noise free
    if d.get("emit"):
        b.inputs["Emission Color"].default_value = (*t, 1)
        b.inputs["Emission Strength"].default_value = 0
    return m


class S:
    objs = []
    tag = "lm"
    grp = "furn"


def reg(o, m=None, grp=None, tag=None):
    if m:
        o.data.materials.clear()
        o.data.materials.append(mat(m))
    o["grp"] = grp or S.grp
    o["tag"] = tag or S.tag
    S.objs.append(o)
    return o


def fromverts(name, v, f, m, smooth=False, uv=True, col=None, **k):
    me = D.meshes.new(name)
    me.from_pydata(v, [], f)
    me.update()
    o = D.objects.new(name, me)
    C.collection.objects.link(o)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    reg(o, m, **k)
    if uv:
        boxuv(o)
    if col is not None:
        vcol(o, col)
    return o


def frombm(name, bm, m, smooth=False, col=None, rot=0, **k):
    me = D.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = D.objects.new(name, me)
    C.collection.objects.link(o)
    for p in me.polygons:
        p.use_smooth = smooth
    reg(o, m, **k)
    boxuv(o, rot)
    if col is not None:
        vcol(o, col)
    return o


def vcol(o, c):
    a = o.data.color_attributes.get("Color") or o.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    for i, x in enumerate(a.data):
        x.color = (*c, 1) if not callable(c) else (*c(o.data.vertices[i].co), 1)


def boxuv(o, rot=0, off=None):
    me = o.data
    m = me.materials[0].name if me.materials else "wall"
    s = M.get(m, {}).get("s", 1.0)
    uv = me.uv_layers.get("UVMap") or me.uv_layers.new(name="UVMap")
    ox, oy = (
        off if off else ((random.random() * 3, random.random() * 3) if m in ("oak", "walnut", "marble", "concrete") else (0, 0))
    )
    for p in me.polygons:
        n = p.normal
        a = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            u, v = ((c.y, c.z), (c.x, c.z), (c.x, c.y))[a]
            if rot:
                u, v = v, u
            uv.data[li].uv = ((u + ox) / s, (v + oy) / s)


def box(name, c, s, m, bev=0.004, seg=2, rz=0, col=None, rot=0, smooth=True, **k):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    if bev:
        b = min(bev, min(s) * 0.49)
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=0.5, affect="EDGES")
    o = frombm(name, bm, m, col=col, rot=rot, smooth=False, **k)
    if bev and smooth:
        autosmooth(o)
    o.matrix_world = Matrix.Translation(c) @ Matrix.Rotation(rz, 4, "Z")
    return o


def autosmooth(o, a=40):
    me = o.data
    for p in me.polygons:
        p.use_smooth = True
    # keep big flats flat: weighted normals via sharp marking by angle
    bm = bmesh.new()
    bm.from_mesh(me)
    for e in bm.edges:
        e.smooth = e.calc_face_angle(0) < math.radians(a)
    bm.to_mesh(me)
    bm.free()
    w = o.modifiers.new("wn", "WEIGHTED_NORMAL")
    w.keep_sharp = True


def cyl(name, c, r, h, m, seg=24, r2=None, axis="Z", bev=0, col=None, caps=True, **k):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if bev:
        bmesh.ops.bevel(
            bm, geom=[e for e in bm.edges if e.calc_face_angle(0) > 1.2], offset=bev, segments=2, profile=0.5, affect="EDGES"
        )
    o = frombm(name, bm, m, col=col, **k)
    autosmooth(o)
    R = {"Z": Matrix(), "X": Matrix.Rotation(math.pi / 2, 4, "Y"), "Y": Matrix.Rotation(math.pi / 2, 4, "X")}[axis]
    o.matrix_world = Matrix.Translation(c) @ R
    return o


def lathe(name, c, prof, m, seg=28, col=None, **k):
    v = []
    f = []
    for r, z in prof:
        for i in range(seg):
            a = 2 * math.pi * i / seg
            v.append((r * math.cos(a), r * math.sin(a), z))
    for j in range(len(prof) - 1):
        for i in range(seg):
            a, b = j * seg + i, j * seg + (i + 1) % seg
            f.append((a, b, b + seg, a + seg))
    o = fromverts(name, v, f, m, smooth=True, col=col, **k)
    autosmooth(o, 50)
    o.matrix_world = Matrix.Translation(c)
    return o


def tube(name, pts, r, m, seg=8, **k):
    v = []
    f = []
    P = [Vector(p) for p in pts]
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        u = t.orthogonal().normalized()
        if i and u.dot(pu) < 0:
            u = -u
        if i:
            u = (pu - t * pu.dot(t)).normalized()
        pu = u
        w = t.cross(u)
        for j in range(seg):
            a = 2 * math.pi * j / seg
            v.append(p + (u * math.cos(a) + w * math.sin(a)) * r)
    for i in range(len(P) - 1):
        for j in range(seg):
            a = i * seg + j
            b = i * seg + (j + 1) % seg
            f.append((a, b, b + seg, a + seg))
    f.append(tuple(range(seg))[::-1])
    f.append(tuple(range(len(v) - seg, len(v))))
    return fromverts(name, v, f, m, smooth=True, **k)


def pad(name, c, s, m, r=0.035, n=8, fn=None, rz=0, seg=4, **k):
    """upholstered cushion"""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(r, min(s) * 0.49), segments=seg, profile=0.5, affect="EDGES")
    for ax in (0, 1, 2):
        L = s[ax] - 2 * r
        if L > 0.12:
            for i in range(1, n):
                no = [0, 0, 0]
                no[ax] = 1
                co = [0, 0, 0]
                co[ax] = -L / 2 + L * i / n
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no)
    if fn:
        for v in bm.verts:
            v.co = fn(v.co)
    bm.normal_update()
    o = frombm(name, bm, m, smooth=True, **k)
    o.matrix_world = Matrix.Translation(c) @ Matrix.Rotation(rz, 4, "Z")
    return o


def group(fn, loc, rz=0, **kw):
    """build something at the origin, then place it"""
    n = len(S.objs)
    fn(**kw)
    X = Matrix.Translation(loc) @ Matrix.Rotation(rz, 4, "Z")
    for o in S.objs[n:]:
        o.matrix_world = X @ o.matrix_world
