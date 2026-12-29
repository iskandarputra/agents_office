"""Models a quiet park below the office and renders the view from the windows. The office is on the second storey, so the
ground is about four metres below its floor. In front: a flower bed along the building, a promenade, lawns with single trees
and round flower beds, a lake with willows, lily pads, a jetty and a small pavilion, woods behind it and hills far away.
Lamps along the paths are lit at dusk.
Argument: day, dusk or sky (only where the sky is), then the width in pixels."""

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
G = -4.2  # the ground, below the office floor
LX, LY = 16, -62  # middle of the lake
WATER = G - 2.62  # the lawn slopes down to the lake
DUSK = mode == "dusk"


def ss(a, b, x):
    t = min(max((x - a) / (b - a), 0), 1)
    return t * t * (3 - 2 * t)


def lake_r(t):
    return 36 + 7 * math.sin(2 * t + 1.0) + 4 * math.sin(3 * t + 2.3) + 2 * math.sin(5 * t + 0.4)


def rho(x, y):
    """1 on the shore of the lake, less inside it."""
    dx, dy = x - LX, (y - LY) / 0.55
    return math.hypot(dx, dy) / lake_r(math.atan2(dy, dx))


def on_lake(t, r):
    """the point at angle t and rho r"""
    k = lake_r(t) * r
    return LX + k * math.cos(t), LY + 0.55 * k * math.sin(t)


def hgt(x, y):
    r = rho(x, y)
    near = ss(12, 30, -y) * ss(1.05, 1.5, r) * (0.25 + 0.75 * ss(35, 70, abs(x - LX)))
    roll = (0.6 + 0.6 * math.sin(x / 21 + 0.7) * math.sin(y / 17 + 1.3) + 0.35 * math.sin(x / 9.3 + y / 13.1)) * near
    far = max(0.0, -y - 150)
    hill = (far / 350) ** 1.5 * 38 * (0.65 + 0.35 * math.sin(x / 110 + 0.4) + 0.15 * math.sin(x / 37 + 2))
    return G - 2.4 * ss(10, 44, -y) + roll + hill - 1.4 * ss(1.02, 0.85, r)


# ---------------------------------------------------------------- materials
def mat(n, c, r=0.9):
    m = D.materials.new(n)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*c, 1)
    b.inputs["Roughness"].default_value = r
    return m


def ramp(m, stops, by="random", scale=1.0, constant=False):
    """colour from a ramp, chosen per object (random) or by noise over the surface"""
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    rp = N.new("ShaderNodeValToRGB")
    if constant:
        rp.color_ramp.interpolation = "CONSTANT"
    el = rp.color_ramp.elements
    while len(el) < len(stops):
        el.new(0.5)
    for e, (p, c) in zip(el, stops):
        e.position = p
        e.color = (*c, 1)
    if by == "random":
        oi = N.new("ShaderNodeObjectInfo")
        L.new(oi.outputs["Random"], rp.inputs[0])
    else:
        ns = N.new("ShaderNodeTexNoise")
        ns.inputs["Scale"].default_value = scale
        ns.inputs["Detail"].default_value = 6
        tc = N.new("ShaderNodeTexCoord")
        L.new(tc.outputs["Object"], ns.inputs["Vector"])
        L.new(ns.outputs[0], rp.inputs[0])
    L.new(rp.outputs[0], N["Principled BSDF"].inputs["Base Color"])
    return m


def leaves(n, stops):
    """per tree a colour from the ramp, and lighter and darker clumps on each tree"""
    m = mat(n, (0, 0, 0), 0.8)
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    oi = N.new("ShaderNodeObjectInfo")
    rp = N.new("ShaderNodeValToRGB")
    el = rp.color_ramp.elements
    while len(el) < len(stops):
        el.new(0.5)
    for e, (p, c) in zip(el, stops):
        e.position = p
        e.color = (*c, 1)
    L.new(oi.outputs["Random"], rp.inputs[0])
    ns = N.new("ShaderNodeTexNoise")
    ns.inputs["Scale"].default_value = 2.4
    ns.inputs["Detail"].default_value = 8
    tc = N.new("ShaderNodeTexCoord")
    L.new(tc.outputs["Object"], ns.inputs["Vector"])
    mr = N.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = 0.3
    mr.inputs["From Max"].default_value = 0.72
    mr.inputs["To Min"].default_value = 0.45
    mr.inputs["To Max"].default_value = 1.35
    L.new(ns.outputs[0], mr.inputs[0])
    mu = N.new("ShaderNodeVectorMath")
    mu.operation = "SCALE"
    L.new(rp.outputs[0], mu.inputs[0])
    L.new(mr.outputs[0], mu.inputs["Scale"])
    L.new(mu.outputs[0], N["Principled BSDF"].inputs["Base Color"])
    N["Principled BSDF"].inputs["Subsurface Weight"].default_value = 0.08
    # clumps of leaves catch the light and shade each other
    nb = N.new("ShaderNodeTexNoise")
    nb.inputs["Scale"].default_value = 7
    nb.inputs["Detail"].default_value = 6
    L.new(tc.outputs["Object"], nb.inputs["Vector"])
    bp = N.new("ShaderNodeBump")
    bp.inputs["Strength"].default_value = 0.55
    L.new(nb.outputs[0], bp.inputs["Height"])
    L.new(bp.outputs[0], N["Principled BSDF"].inputs["Normal"])
    return m


def lawn():
    """mown grass near, rougher meadow and woods further away and up the hills"""
    m = mat("lawn", (0, 0, 0), 0.92)
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    tc = N.new("ShaderNodeTexCoord")
    sx = N.new("ShaderNodeSeparateXYZ")
    L.new(tc.outputs["Object"], sx.inputs[0])
    ns = N.new("ShaderNodeTexNoise")
    ns.inputs["Scale"].default_value = 0.16
    ns.inputs["Detail"].default_value = 10
    L.new(tc.outputs["Object"], ns.inputs["Vector"])
    near = N.new("ShaderNodeValToRGB")
    e = near.color_ramp.elements
    e[0].position, e[0].color = 0.3, (0.035, 0.085, 0.018, 1)
    e[1].position, e[1].color = 0.72, (0.11, 0.2, 0.042, 1)
    L.new(ns.outputs[0], near.inputs[0])
    far = N.new("ShaderNodeValToRGB")
    e = far.color_ramp.elements
    e[0].position, e[0].color = 0.42, (0.018, 0.04, 0.014, 1)
    e[1].position, e[1].color = 0.58, (0.06, 0.10, 0.03, 1)
    ns2 = N.new("ShaderNodeTexNoise")
    ns2.inputs["Scale"].default_value = 0.035
    ns2.inputs["Detail"].default_value = 8
    L.new(tc.outputs["Object"], ns2.inputs["Vector"])
    L.new(ns2.outputs[0], far.inputs[0])
    # mowing stripes on the lawn near the building
    st = N.new("ShaderNodeMath")
    st.operation = "SINE"
    sc = N.new("ShaderNodeMath")
    sc.operation = "MULTIPLY"
    sc.inputs[1].default_value = 0.45
    L.new(sx.outputs[0], sc.inputs[0])
    L.new(sc.outputs[0], st.inputs[0])
    st2 = N.new("ShaderNodeMapRange")
    st2.inputs["From Min"].default_value = -1
    st2.inputs["To Min"].default_value = 0.85
    st2.inputs["To Max"].default_value = 1.12
    L.new(st.outputs[0], st2.inputs[0])
    nm = N.new("ShaderNodeVectorMath")
    nm.operation = "SCALE"
    L.new(near.outputs[0], nm.inputs[0])
    L.new(st2.outputs[0], nm.inputs["Scale"])
    k = N.new("ShaderNodeMapRange")
    k.inputs["From Min"].default_value = -70
    k.inputs["From Max"].default_value = -240
    L.new(sx.outputs[1], k.inputs[0])
    mx = N.new("ShaderNodeMix")
    mx.data_type = "RGBA"
    L.new(k.outputs[0], mx.inputs[0])
    L.new(nm.outputs[0], mx.inputs[6])
    L.new(far.outputs[0], mx.inputs[7])
    L.new(mx.outputs[2], N["Principled BSDF"].inputs["Base Color"])
    return m


def water():
    m = mat("water", (0.012, 0.03, 0.028), 0.035)
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    b = N["Principled BSDF"]
    b.inputs["IOR"].default_value = 1.33
    ns = N.new("ShaderNodeTexNoise")
    ns.inputs["Scale"].default_value = 1.6
    ns.inputs["Detail"].default_value = 4
    tc = N.new("ShaderNodeTexCoord")
    mp = N.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1, 2.6, 1)  # ripples run across the view
    L.new(tc.outputs["Object"], mp.inputs[0])
    L.new(mp.outputs[0], ns.inputs["Vector"])
    bp = N.new("ShaderNodeBump")
    bp.inputs["Strength"].default_value = 0.05
    L.new(ns.outputs[0], bp.inputs["Height"])
    L.new(bp.outputs[0], b.inputs["Normal"])
    return m


def glow(n, c, e):
    m = mat(n, c, 0.4)
    b = m.node_tree.nodes["Principled BSDF"]
    if DUSK:
        b.inputs["Emission Color"].default_value = (1, 0.68, 0.38, 1)
        b.inputs["Emission Strength"].default_value = e
    return m


GROUND = lawn()
PATH = ramp(mat("path", (0.2, 0.18, 0.15), 0.92), [(0.3, (0.15, 0.135, 0.11)), (0.7, (0.24, 0.21, 0.17))], by="noise", scale=1.4)
STONE = mat("stone", (0.32, 0.31, 0.29), 0.8)
WOOD = mat("wood", (0.16, 0.09, 0.05), 0.7)
DARK = mat("iron", (0.03, 0.03, 0.03), 0.5)
WHITE = mat("white", (0.62, 0.61, 0.58), 0.6)
BARK = mat("bark", (0.06, 0.045, 0.035), 0.95)
SOIL = ramp(mat("bed", (0.03, 0.05, 0.02), 0.95), [(0.3, (0.02, 0.04, 0.012)), (0.7, (0.05, 0.09, 0.025))], by="noise", scale=3)
LAMP = glow("lantern", (0.85, 0.82, 0.75), 28)
GREEN = leaves("tree", [(0, (0.035, 0.075, 0.016)), (0.5, (0.07, 0.13, 0.03)), (1, (0.11, 0.17, 0.035))])
WILLOW = leaves("willow", [(0, (0.10, 0.16, 0.035)), (1, (0.16, 0.22, 0.05))])
PINE = leaves("pine", [(0, (0.012, 0.035, 0.018)), (1, (0.03, 0.06, 0.03))])
BLOSSOM = leaves("blossom", [(0, (0.55, 0.30, 0.36)), (0.6, (0.66, 0.42, 0.47)), (1, (0.5, 0.28, 0.4))])
SHRUB = leaves("shrub", [(0, (0.03, 0.07, 0.02)), (1, (0.08, 0.14, 0.035))])
PETAL = ramp(
    mat("flower", (0, 0, 0), 0.6),
    [
        (0.0, (0.035, 0.08, 0.018)),
        (0.4, (0.05, 0.1, 0.022)),
        (0.55, (0.55, 0.06, 0.07)),
        (0.64, (0.7, 0.3, 0.42)),
        (0.73, (0.75, 0.55, 0.07)),
        (0.81, (0.32, 0.14, 0.5)),
        (0.9, (0.72, 0.71, 0.68)),
        (0.96, (0.7, 0.3, 0.06)),
    ],
    constant=True,
)
PAD = mat("pad", (0.04, 0.1, 0.025), 0.5)


# ---------------------------------------------------------------- helpers
def mesh(name, verts, faces, m):
    me = D.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.materials.append(m)
    o = D.objects.new(name, me)
    C.collection.objects.link(o)
    for p in me.polygons:
        p.use_smooth = True
    return o


def grid(name, xs, ys, z, m):
    v = [(x, y, z(x, y)) for y in ys for x in xs]
    n = len(xs)
    f = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(len(ys) - 1) for i in range(n - 1)]
    return mesh(name, v, f, m)


def span(a, b, s):
    k = max(1, round(abs(b - a) / s))
    return [a + (b - a) * i / k for i in range(k + 1)]


def ribbon(name, pts, w, m, lift=0.04):
    v, f = [], []
    for i, (x, y) in enumerate(pts):
        a, b = pts[max(i - 1, 0)], pts[min(i + 1, len(pts) - 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy) or 1
        nx, ny = -dy / l * w / 2, dx / l * w / 2
        for s in (1, -1):
            px, py = x + nx * s, y + ny * s
            v.append((px, py, hgt(px, py) + lift))
        if i:
            f.append((2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i))
    return mesh(name, v, f, m)


def sphere(r, sub, m, loc=(0, 0, 0)):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=loc)
    o = C.object
    o.data.materials.append(m)
    return o


def lumpy(o, steps=((0.55, 0.75), (0.2, 0.34), (0.075, 0.17), (0.035, 0.09)), k=1.0):
    for sc_, st_ in steps:
        tx = D.textures.new("n", "CLOUDS")
        tx.noise_scale = sc_
        tx.noise_depth = 2
        md = o.modifiers.new("d", "DISPLACE")
        md.texture = tx
        md.strength = st_ * k
        C.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=md.name)
    return o


def join(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    C.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    return C.view_layer.objects.active


def hide(o):
    o.location = (0, 500, -500)  # templates sit far behind the camera


# ---------------------------------------------------------------- ground and water
near_x, far_x = span(-130, 150, 1.0), span(-900, 920, 8)
grid("lawn", near_x, span(0, -132, 1.0), hgt, GROUND)
grid("hills", far_x, span(0, -1100, 8), lambda x, y: hgt(x, y) - (0.3 if y > -134 else 0), GROUND)
t = [i / 96 * 2 * math.pi for i in range(96)]
rim = [on_lake(a, 1.12) for a in t]
mesh("lake", [(LX, LY, WATER)] + [(x, y, WATER) for x, y in rim], [(0, i + 1, (i + 1) % 96 + 1) for i in range(96)], water())

# ---------------------------------------------------------------- paths, lamps and benches
lines = []
prom = [(x, -10.8) for x in span(-130, 150, 1.5)]
loop = [on_lake(a, 1.3) for a in span(0, 2 * math.pi, 2 * math.pi / 160)]
k0 = on_lake(-math.pi / 2 - 0.12, 1.3)
link = [(9 + (k0[0] - 9) * s * s, -10.8 + (k0[1] + 10.8) * s) for s in span(0, 1, 0.04)]
wind = [(x, -30 + 5 * math.sin(x / 25 + 1)) for x in span(-130, 150, 1.5)]
wind = [p for p in wind if rho(*p) > 1.42]
for n, (p, w) in {"promenade": (prom, 2.6), "loop": (loop, 2.4), "link": (link, 2.4), "wind": (wind, 2.0)}.items():
    if n == "wind":  # it stops where the loop begins and goes on after
        cut = [i for i in range(1, len(p)) if abs(p[i][0] - p[i - 1][0]) > 2]
        parts = [p[: cut[0]], p[cut[0] :]] if cut else [p]
        for j, q in enumerate(parts):
            if len(q) > 1:
                ribbon(n + str(j), q, w, PATH)
    else:
        ribbon(n, p, w, PATH, 0.05 if n == "promenade" else 0.04)
    lines += p
# a low stone edge between the flower bed and the promenade
ribbon("edge", [(x, -9.05) for x in span(-130, 150, 2)], 0.3, STONE, 0.18)

bpy.ops.mesh.primitive_cylinder_add(radius=0.05, depth=3.4, vertices=10, location=(0, 0, 1.7))
pole = C.object
pole.data.materials.append(DARK)
lantern = sphere(0.2, 2, LAMP, (0, 0, 3.45))
lamp = join([pole, lantern])
hide(lamp)


def put_lamp(x, y):
    o = lamp.copy()
    C.collection.objects.link(o)
    o.location = (x, y, hgt(x, y))
    if DUSK:
        l = D.lights.new("l", "POINT")
        l.energy = 55
        l.color = (1, 0.7, 0.42)
        l.shadow_soft_size = 0.2
        p = D.objects.new("l", l)
        C.collection.objects.link(p)
        p.location = (x, y, hgt(x, y) + 3.3)


for x in span(-122, 142, 16):
    put_lamp(x, -12.7)
for i in range(0, 160, 9):
    put_lamp(*on_lake(i / 160 * 2 * math.pi, 1.38))
bpy.ops.mesh.primitive_cube_add(size=1)
seat = C.object
seat.scale = (1.8, 0.5, 0.08)
seat.location = (0, 0, 0.45)
bpy.ops.mesh.primitive_cube_add(size=1)
back = C.object
back.scale = (1.8, 0.06, 0.4)
back.location = (0, -0.24, 0.75)
for o in (seat, back):
    o.data.materials.append(WOOD)
bench = join([seat, back])
hide(bench)
for x in span(-114, 134, 16):
    o = bench.copy()
    C.collection.objects.link(o)
    o.location = (x + 8, -12.6, hgt(x + 8, -12.6))
    o.rotation_euler = (0, 0, math.pi)

# a jetty into the lake, and a white pavilion on the far shore
jx, jy = on_lake(math.pi / 2 - 0.5, 1.0)  # from the near shore
bpy.ops.mesh.primitive_cube_add(size=1, location=(jx, jy - 4, WATER + 0.35))
C.object.scale = (2.2, 11, 0.15)
C.object.data.materials.append(WOOD)
px, py = on_lake(-math.pi / 2 + 0.25, 1.22)  # on the far shore
pz = hgt(px, py)
bpy.ops.mesh.primitive_cylinder_add(radius=3.4, depth=0.4, vertices=8, location=(px, py, pz + 0.2))
C.object.data.materials.append(WHITE)
for i in range(8):
    a = i / 8 * 2 * math.pi
    bpy.ops.mesh.primitive_cylinder_add(radius=0.14, depth=3, vertices=10, location=(px + 3 * math.cos(a), py + 3 * math.sin(a), pz + 1.9))
    C.object.data.materials.append(WHITE)
bpy.ops.mesh.primitive_cone_add(radius1=4.2, depth=2.2, vertices=8, location=(px, py, pz + 4.5))
C.object.data.materials.append(mat("roof", (0.12, 0.2, 0.17), 0.5))
if DUSK:
    l = D.lights.new("p", "POINT")
    l.energy = 260
    l.color = (1, 0.72, 0.45)
    p = D.objects.new("p", l)
    C.collection.objects.link(p)
    p.location = (px, py, pz + 3)

# ---------------------------------------------------------------- flowers and lily pads


def dots(name, pts, shape):
    """one copy of shape at every point"""
    o = mesh(name, pts, [], PETAL)
    shape.parent = o
    o.instance_type = "VERTS"
    return o


flowers = []
for r in (0.04, 0.055, 0.075):
    f = sphere(r, 2, PETAL)
    f.scale = (1, 1, 0.65)
    flowers.append(f)
beds = []  # (x, y, rx, ry)
pts = [[], [], []]


def bed(x, y, rx, ry, much, oval=True):
    beds.append((x, y, rx, ry))
    a = 4 * rx * ry
    for _ in range(int(a * much)):
        u, v = U(-1, 1), U(-1, 1)
        if oval and u * u + v * v > 1:
            continue
        fx, fy = x + u * rx, y + v * ry
        # in clumps, as planted
        if math.sin(fx * 1.7) * math.sin(fy * 2.3) + U(-0.6, 0.6) < -0.2:
            continue
        pts[random.randrange(3)].append((fx, fy, hgt(fx, fy) + U(0.1, 0.3)))
    if oval:
        n = 24
        ring = [(x + rx * math.cos(i / n * 2 * math.pi), y + ry * math.sin(i / n * 2 * math.pi)) for i in range(n)]
        mesh("bed", [(x, y, hgt(x, y) + 0.08)] + [(p[0], p[1], hgt(*p) + 0.06) for p in ring], [(0, i + 1, (i + 1) % n + 1) for i in range(n)], SOIL)
    else:
        grid("bed", span(x - rx, x + rx, 2), span(y + ry, y - ry, 1), lambda a, b: hgt(a, b) + 0.07, SOIL)


bed(10, -7.6, 140, 1.25, 220, oval=False)
for x, y, r in ((-22, -18, 3.2), (40, -19, 3.8), (-60, -22, 2.6), (75, -24, 3.0), (9, -22, 2.4), (-95, -16, 3.4), (110, -17, 2.8)):
    if rho(x, y) > 1.45:
        bed(x, y, r, r * 0.8, 240)
for _ in range(1400):  # wild flowers in the meadow by the lake
    a, r = U(0, 2 * math.pi), U(1.42, 2.1)
    fx, fy = on_lake(a, r)
    if fy < -16 and math.sin(a * 3) > -0.2:
        pts[random.randrange(3)].append((fx, fy, hgt(fx, fy) + U(0.1, 0.25)))
for i, f in enumerate(flowers):
    dots("flowers" + str(i), pts[i], f)
bpy.ops.mesh.primitive_cylinder_add(radius=0.38, depth=0.02, vertices=12)
pad = C.object
pad.data.materials.append(PAD)
pp = []
for _ in range(700):
    a = U(0, 2 * math.pi)
    if math.sin(a * 2 + 1) < 0.2:
        continue
    x, y = on_lake(a, U(0.78, 0.97))
    pp.append((x + U(-1, 1), y + U(-1, 1), WATER + 0.012))
dots("pads", pp, pad)

# ---------------------------------------------------------------- trees and shrubs


def canopy(seed, n, m):
    random.seed(seed)
    parts = []
    for i in range(n):
        a = U(0, 2 * math.pi)
        d = 0 if i == 0 else U(0.35, 0.7)
        parts.append(lumpy(sphere(U(0.55, 0.85) if i else 1, 5, m, (d * math.cos(a), d * math.sin(a), U(-0.2, 0.45) if i else 0))))
    o = join(parts)
    hide(o)
    return o


bpy.ops.mesh.primitive_cylinder_add(radius=1, depth=1, vertices=10)
trunk = C.object
trunk.data.materials.append(BARK)
hide(trunk)
CAN = [canopy(s, 5, GREEN) for s in (3, 4, 5, 6)]
WIL = []
for s in (7, 8):
    o = canopy(s, 4, WILLOW)
    o.location = (0, 0, 0)
    o.scale = (1.25, 1.25, 1.2)  # long hanging branches
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    C.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    hide(o)
    WIL.append(o)
CHERRY = [canopy(s, 5, BLOSSOM) for s in (9, 10)]
BUSH = [canopy(s, 3, SHRUB) for s in (11, 12)]
cones = []
for i in range(3):
    bpy.ops.mesh.primitive_cone_add(radius1=1 - i * 0.22, depth=1.6, vertices=16, location=(0, 0, i * 0.85))
    c = C.object
    c.data.materials.append(PINE)
    cones.append(lumpy(c, ((0.3, 0.08), (0.08, 0.05))))
PINES = [join(cones)]
hide(PINES[0])
random.seed(21)
taken = []


def free(x, y, r):
    if rho(x, y) < 1.12:
        return False
    if r > 1.6 and -38 < x < 62 and y > -42 and rho(x, y) > 1.12 and not (rho(x, y) < 1.3 and y < -40):
        return False  # the lawn in front of the lake stays open, so the water shows
    for bx, by, rx, ry in beds:
        if ((x - bx) / (rx + r)) ** 2 + ((y - by) / (ry + r)) ** 2 < 1:
            return False
    if y > -60:
        for px_, py_ in lines[::2]:
            if abs(px_ - x) < r + 2 and abs(py_ - y) < r + 2:
                return False
    for tx, ty, tr in taken:
        if (tx - x) ** 2 + (ty - y) ** 2 < (tr + r) ** 2 * 0.55:
            return False
    return True


def tree(x, y, r, kind=None, check=True):
    if check and not free(x, y, r):
        return
    taken.append((x, y, r))
    z = hgt(x, y)
    kind = kind or random.choice(CAN)
    th = 0 if kind in BUSH else r * U(0.9, 1.3)
    if th:
        o = trunk.copy()
        C.collection.objects.link(o)
        o.scale = (r * 0.09, r * 0.09, th + r * 0.4)
        o.location = (x, y, z + (th + r * 0.4) / 2)
    o = kind.copy()
    C.collection.objects.link(o)
    if kind in PINES:
        o.scale = (r * 0.8, r * 0.8, r * 1.05)
        o.location = (x, y, z + th * 0.4)
    else:
        o.scale = (r, r, r * U(0.85, 1.15))
        o.location = (x, y, z + th + r * (0.75 if kind not in WIL else 0.2))
    o.rotation_euler = (0, 0, U(0, 6.3))


# willows and cherries by the water, a few big single trees on the lawn, woods behind the lake, more on the hills
for i in range(14):  # only on the far half, so the water shows
    x, y = on_lake(U(math.pi * 1.05, math.pi * 1.95), U(1.05, 1.15))
    tree(x, y, U(3.2, 4.6), random.choice(WIL), check=False)
for _ in range(300):
    x, y = on_lake(U(0, 2 * math.pi), U(1.5, 2.2))
    tree(x, y, U(2.6, 4.2), random.choice(CHERRY) if random.random() < 0.1 else None)
    if len(taken) > 60:
        break
for _ in range(400):
    x, y = U(-130, 150), U(-15, -50)
    tree(x, y, U(2.8, 5.0), random.choice(CHERRY) if random.random() < 0.06 else (PINES[0] if random.random() < 0.1 else None))
    if len(taken) > 110:
        break
for _ in range(5000):
    x, y = U(-320, 340), U(-100, -260)
    if y > -118 and abs(x - LX) < 70:
        continue
    tree(x, y, U(3.2, 6.2), PINES[0] if random.random() < 0.15 else None)
    if len(taken) > 700:
        break
for _ in range(5000):
    x, y = U(-650, 680), U(-260, -620)
    tree(x, y, U(6, 10), PINES[0] if random.random() < 0.25 else None)
    if len(taken) > 1050:
        break
# trees at both sides, which frame the view along the building
for _ in range(400):
    x = U(-130, -45) if random.random() < 0.5 else U(65, 150)
    tree(x, U(-14, -60), U(3, 5.5))
    if len(taken) > 1150:
        break
for _ in range(900):  # shrubs along paths and the shore
    x, y = on_lake(U(math.pi, 2 * math.pi), U(1.14, 1.24)) if random.random() < 0.6 else (U(-130, -30) if random.random() < 0.5 else U(55, 150), U(-13.5, -16))
    tree(x, y, U(0.6, 1.2), random.choice(BUSH))
    if len(taken) > 1400:
        break
print("## trees", len(taken), "flowers", sum(map(len, pts)), flush=True)

# ---------------------------------------------------------------- light, sky and camera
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
el = math.asin(d.z) if not DUSK else math.radians(-3.2)
t.sun_elevation = el
t.sun_rotation = math.atan2(d.x, d.y) if not DUSK else math.radians(215)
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
    o.rotation_quaternion = Vector((-0.75, -0.55, -0.62)).to_track_quat("-Z", "Y")  # side light reads better on the trees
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
w.mist_settings.start = 40
w.mist_settings.depth = 620
w.mist_settings.falloff = "LINEAR"
sc.view_settings.view_transform = "Standard"
sc.render.image_settings.file_format = "OPEN_EXR"
sc.render.image_settings.color_mode = "RGBA"
sc.render.filepath = BUILD + f"city_{mode}.exr"
bpy.ops.render.render(write_still=True)
