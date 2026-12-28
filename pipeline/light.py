"""The lamps, sky and sun, and the render settings. Changing anything here means computing the light again."""

import bpy
import math
import os
from mathutils import Matrix, Vector

D = bpy.data
C = bpy.context
SUN = (-0.42, 0.78, -0.52)  # travel direction, blender axes


def setup(lay, sky=1, sun=1, lamps=1):
    sc = C.scene
    w = D.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes["Background"]
    if sky:
        t = nt.nodes.new("ShaderNodeTexSky")
        t.sky_type = "MULTIPLE_SCATTERING"
        t.sun_disc = False
        d = -Vector(SUN).normalized()
        t.sun_elevation = math.asin(d.z)
        t.sun_rotation = math.atan2(d.x, d.y)
        t.air_density = 1
        t.aerosol_density = 1.5
        nt.links.new(t.outputs[0], bg.inputs[0])
        bg.inputs[1].default_value = 0.32
        # outside ground, so light also bounces up onto the ceiling
        me = D.meshes.new("gnd")
        me.from_pydata([(-300, -300, -14), (300, -300, -14), (300, -0.4, -14), (-300, -0.4, -14)], [], [(0, 1, 2, 3)])
        o = D.objects.new("gnd", me)
        C.collection.objects.link(o)
        m = D.materials.new("gnd")
        m.use_nodes = True
        m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.30, 0.29, 0.27, 1)
        me.materials.append(m)
        for i, (x, y, wd, h) in enumerate(((-28, -55, 26, 20), (6, -70, 22, 8), (34, -60, 24, 26), (66, -80, 30, 14))):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, -14 + h / 2))
            b = C.object
            b.scale = (wd, 16, h)
            b.data.materials.append(m)
        for i in range(4):
            a = D.lights.new("portal", "AREA")
            a.shape = "RECTANGLE"
            a.size = 6
            a.size_y = 3.6
            a.cycles.is_portal = True
            p = D.objects.new("portal", a)
            C.collection.objects.link(p)
            p.matrix_world = Matrix.Translation((3 + 6 * i, -0.12, 1.8)) @ Matrix.Rotation(-math.pi / 2, 4, "X")
    else:
        bg.inputs[1].default_value = 0
    if sun:
        l = D.lights.new("sun", "SUN")
        l.energy = 11
        l.color = (1, 0.89, 0.74)
        l.angle = 0.02
        o = D.objects.new("sun", l)
        C.collection.objects.link(o)
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = Vector(SUN).to_track_quat("-Z", "Y")
    if lamps:
        for q in lay["lights"]:
            if "spot" in q:
                l = D.lights.new("s", "SPOT")
                l.energy = 34
                l.spot_size = 1.25
                l.spot_blend = 0.8
                l.shadow_soft_size = 0.03
                l.color = (1, 0.86, 0.70)
            elif "globe" in q:
                l = D.lights.new("g", "POINT")
                l.energy = 26 * q["w"]
                l.shadow_soft_size = q["globe"]
                l.color = (1, 0.78, 0.55)
            else:
                l = D.lights.new("a", "AREA")
                l.shape = "RECTANGLE"
                l.size, l.size_y = q["s"]
                l.energy = 19 * max(q["s"]) * q["w"]
                l.color = (1, 0.97, 0.93) if "cool" in q else (1, 0.93, 0.84)
            o = D.objects.new(l.name, l)
            C.collection.objects.link(o)
            o.location = q["p"]
            if "spot" in q:
                o.rotation_euler = (q["spot"], 0, 0)
        # subtle monitor screen bounce & warm desk-lamp pools baked into lamp lightmaps (0 runtime GPU cost)
        seats = lay.get("seats", [])
        for s in lay.get("screens", []):
            if "desk" not in s or s["desk"] >= len(seats):
                continue
            seat = seats[s["desk"]]
            if "origin" not in seat:
                continue
            ox, oy = seat["origin"]
            rz = seat.get("rz", 0.0)
            c, sn = math.cos(rz), math.sin(rz)
            lx, ly, lz = s["loc"]
            wx = ox + lx * c - ly * sn
            wy = oy + lx * sn + ly * c
            a = D.lights.new("a_mon", "AREA")
            a.shape = "RECTANGLE"
            a.size, a.size_y = s["s"][0] * 0.85, s["s"][1] * 0.85
            a.energy = 1.8
            a.color = (0.76, 0.88, 1.0)
            o = D.objects.new(a.name, a)
            C.collection.objects.link(o)
            o.location = (wx, wy, lz)
            o.rotation_euler = (math.pi / 2, 0, rz + s.get("rz", 0.0))
        for seat in seats:
            if seat.get("kind") != "desk" or seat["id"] not in (1, 3, 7) or "origin" not in seat:
                continue
            ox, oy = seat["origin"]
            rz = seat.get("rz", 0.0)
            c, sn = math.cos(rz), math.sin(rz)
            lx, ly = 0.50, 0.44
            l = D.lights.new("a_dlamp", "SPOT")
            l.energy = 8.5
            l.spot_size = 1.45
            l.spot_blend = 0.75
            l.shadow_soft_size = 0.06
            l.color = (1.0, 0.82, 0.58)
            o = D.objects.new(l.name, l)
            C.collection.objects.link(o)
            o.location = (ox + lx * c - ly * sn, oy + lx * sn + ly * c, 1.16)
    for o in D.objects:
        if (
            o.type == "MESH"
            and o.data.materials
            and o.data.materials[0]
            and o.data.materials[0].name in ("glow", "glowwarm", "shade")
        ):
            o.visible_shadow = False


def cycles(spp, threads=None):
    sc = C.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = spp
    sc.render.threads_mode = "FIXED"
    sc.render.threads = threads or min(16, os.cpu_count() or 4)
    sc.cycles.max_bounces = 7
    sc.cycles.diffuse_bounces = 6
    sc.cycles.glossy_bounces = 2
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.cycles.sample_clamp_indirect = 6
    return sc
