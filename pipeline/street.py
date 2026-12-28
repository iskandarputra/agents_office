"""Models a made-up street and renders the view from the windows. Argument: day, dusk or sky (only where the sky is), then the
width in pixels."""

import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import *
import bpy
import math
import random
import light
from mathutils import Vector

mode = sys.argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
D = bpy.data
C = bpy.context
random.seed(12)
U = random.uniform


def facade(name, wall, glass, fx, fz, lit):
    m = D.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    N = nt.nodes
    L = nt.links
    b = N["Principled BSDF"]
    g = N.new("ShaderNodeNewGeometry")
    s = N.new("ShaderNodeSeparateXYZ")
    L.new(g.outputs["Position"], s.inputs[0])
    ns = N.new("ShaderNodeSeparateXYZ")
    L.new(g.outputs["Normal"], ns.inputs[0])

    def M(op, a, b_=None, c=None):
        n = N.new("ShaderNodeMath")
        n.operation = op
        for i, x in enumerate((a, b_, c)):
            if x is None:
                continue
            if isinstance(x, (int, float)):
                n.inputs[i].default_value = x
            else:
                L.new(x, n.inputs[i])
        return n.outputs[0]

    h = M("ADD", s.outputs[0], s.outputs[1])
    u = M("FRACT", M("DIVIDE", h, fx))
    v = M("FRACT", M("DIVIDE", s.outputs[2], fz))
    win = M(
        "MULTIPLY",
        M("MULTIPLY", M("GREATER_THAN", u, 0.14), M("GREATER_THAN", v, 0.26)),
        M("LESS_THAN", M("ABSOLUTE", ns.outputs[2]), 0.5),
    )
    c = N.new("ShaderNodeCombineXYZ")
    L.new(M("FLOOR", M("DIVIDE", h, fx)), c.inputs[0])
    L.new(M("FLOOR", M("DIVIDE", s.outputs[2], fz)), c.inputs[1])
    w = N.new("ShaderNodeTexWhiteNoise")
    w.noise_dimensions = "2D"
    L.new(c.outputs[0], w.inputs["Vector"])
    mx = N.new("ShaderNodeMix")
    mx.data_type = "RGBA"
    L.new(win, mx.inputs[0])
    mx.inputs[6].default_value = (*wall, 1)
    mx.inputs[7].default_value = (*glass, 1)
    L.new(mx.outputs[2], b.inputs["Base Color"])
    r = M("SUBTRACT", 0.85, M("MULTIPLY", win, 0.72))
    L.new(r, b.inputs["Roughness"])
    if mode == "dusk":
        lit *= 0.55
        on = M("MULTIPLY", win, M("GREATER_THAN", w.outputs[0], 1 - lit))
        f2 = M("LESS_THAN", M("ABSOLUTE", M("SUBTRACT", M("FRACT", M("DIVIDE", h, fx / 2)), 0.5)), 0.43)
        k = M("POWER", M("MULTIPLY", M("SUBTRACT", w.outputs[0], 1 - lit), 1 / lit), 2.2)
        b.inputs["Emission Color"].default_value = (1, 0.66, 0.36, 1)
        L.new(M("MULTIPLY", M("MULTIPLY", on, f2), M("ADD", M("MULTIPLY", k, 0.7), 0.07)), b.inputs["Emission Strength"])
    return m


F = [
    facade("a", (0.36, 0.24, 0.18), (0.05, 0.07, 0.08), 1.9, 3.4, 0.38),
    facade("b", (0.56, 0.53, 0.47), (0.06, 0.09, 0.10), 1.5, 3.5, 0.42),
    facade("c", (0.13, 0.16, 0.18), (0.09, 0.14, 0.17), 1.25, 3.7, 0.5),
    facade("d", (0.48, 0.40, 0.31), (0.05, 0.07, 0.08), 2.3, 3.3, 0.3),
    facade("e", (0.66, 0.64, 0.60), (0.07, 0.10, 0.12), 2.7, 3.5, 0.4),
    facade("g", (0.30, 0.31, 0.32), (0.06, 0.09, 0.11), 1.7, 3.6, 0.45),
]


def solid(n, c, r=0.9):
    m = D.materials.new(n)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*c, 1)
    b.inputs["Roughness"].default_value = r
    return m


road = solid("road", (0.09, 0.09, 0.095))
grass = solid("gr", (0.07, 0.12, 0.04))
tree = solid("tr", (0.05, 0.10, 0.03))
roof = solid("rf", (0.32, 0.31, 0.3))
G = -14


def cube(x, y, w, d, h, m):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, G + h / 2))
    o = C.object
    o.scale = (w, d, h)
    o.data.materials.append(m)
    return o


cube(9, -400, 1600, 1000, 0.1, road)
# park in front, then streets of buildings getting taller and further
cube(9, -150, 900, 274, 0.3, grass)
me = None
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=6, radius=1)
t0 = C.object
t0.data.materials.append(tree)
for sc_, st_ in ((0.55, 0.75), (0.2, 0.34), (0.075, 0.17), (0.035, 0.09)):
    tx = D.textures.new("n", "CLOUDS")
    tx.noise_scale = sc_
    tx.noise_depth = 2
    md = t0.modifiers.new("d", "DISPLACE")
    md.texture = tx
    md.strength = st_
    bpy.ops.object.modifier_apply(modifier=md.name)
nt_ = tree.node_tree
ng = nt_.nodes.new("ShaderNodeTexNoise")
ng.inputs["Scale"].default_value = 2.2
ng.inputs["Detail"].default_value = 8
oi = nt_.nodes.new("ShaderNodeObjectInfo")
rp = nt_.nodes.new("ShaderNodeValToRGB")
rp.color_ramp.elements[0].position = 0.36
rp.color_ramp.elements[1].position = 0.68
rp.color_ramp.elements[0].color = (0.016, 0.034, 0.010, 1)
rp.color_ramp.elements[1].color = (0.115, 0.17, 0.045, 1)
tc = nt_.nodes.new("ShaderNodeTexCoord")
nt_.links.new(tc.outputs["Object"], ng.inputs["Vector"])
nt_.links.new(ng.outputs[0], rp.inputs[0])
nt_.links.new(rp.outputs[0], nt_.nodes["Principled BSDF"].inputs["Base Color"])
t0.location = (0, 60, 0)
for i in range(105):
    o = t0.copy()
    C.collection.objects.link(o)
    r = U(2.1, 3.9)
    o.scale = (r, r, r * U(1.0, 1.35))
    o.location = (U(-62, 80), U(-60, -19), G + r * 1.7)
    o.rotation_euler = (0, 0, U(0, 6))
x = -150
for row, (y, hmin, hmax) in enumerate(((-84, 13, 27), (-128, 17, 42), (-190, 24, 74), (-290, 34, 120), (-430, 40, 165))):
    x = -160 - row * 110
    while x < 180 + row * 110:
        w = U(16, 34) * (1 + row * 0.25)
        h = U(hmin, hmax)
        d = U(14, 24) * (1 + row * 0.2)
        cube(x + w / 2, y - U(0, 8), w, d, h, random.choice(F))
        cube(x + w / 2, y, w * 0.4, d * 0.4, h + U(1.5, 4), roof)
        x += w + U(2, 9 if row < 2 else 16)
sc = C.scene
light.cycles({"day": 64, "dusk": 96, "sky": 16}[mode], 4)
sc.render.film_transparent = mode == "sky"
w = D.worlds.new("w")
sc.world = w
w.use_nodes = True
nt = w.node_tree
bg = nt.nodes["Background"]
t = nt.nodes.new("ShaderNodeTexSky")
t.sky_type = "MULTIPLE_SCATTERING"
t.sun_disc = False
d = -Vector(light.SUN).normalized()
el = math.asin(d.z) if mode != "dusk" else math.radians(-3.2)
t.sun_elevation = el
t.sun_rotation = math.atan2(d.x, d.y) if mode != "dusk" else math.radians(215)
t.aerosol_density = 1.6
nt.links.new(t.outputs[0], bg.inputs[0])
bg.inputs[1].default_value = 0.32 if mode == "day" else 2.2
if mode == "day":
    l = D.lights.new("sun", "SUN")
    l.energy = 9
    l.color = (1, 0.9, 0.78)
    l.angle = 0.01
    o = D.objects.new("sun", l)
    C.collection.objects.link(o)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((-0.75, -0.55, -0.62)).to_track_quat("-Z", "Y")  # side light reads better on the facades
# aerial haze
v = D.materials.new("haze")
cam = D.objects.new("c", D.cameras.new("c"))
C.collection.objects.link(cam)
cam.location = (9, -1, 1.7)
cam.data.type = "PANO"
cam.data.panorama_type = "EQUIRECTANGULAR"
cam.data.latitude_min = math.radians(-45)
cam.data.latitude_max = math.radians(45)
cam.data.longitude_min = math.radians(-90)
cam.data.longitude_max = math.radians(90)
cam.rotation_euler = (math.pi / 2, 0, math.pi)
sc.camera = cam
sc.render.resolution_x = int(sys.argv[2])
sc.render.resolution_y = int(sys.argv[2]) // 2
sc.cycles.use_denoising = mode != "sky"
sc.view_layers[0].use_pass_z = True
sc.view_layers[0].use_pass_mist = True
w.mist_settings.start = 40
w.mist_settings.depth = 620
w.mist_settings.falloff = "LINEAR"
sc.view_settings.view_transform = "Standard"
sc.render.image_settings.file_format = "OPEN_EXR_MULTILAYER" if False else "OPEN_EXR"
sc.render.image_settings.color_mode = "RGBA"
sc.render.filepath = BUILD + f"city_{mode}.exr"
bpy.ops.render.render(write_still=True)
