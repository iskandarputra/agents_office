"""Models the furnished room. Lengths are metres: x runs along the windows, y goes deeper into the room, z is up."""

import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import *
from lib import *

random.seed(7)
R = random.random
U = random.uniform
bpy.ops.wm.read_factory_settings(use_empty=True)
W, DD, H = 18.0, 11.0, 3.6
LAY = dict(room=[W, DD, H], screens=[], seats=[], lights=[])
S.grp = "arch"


def quad(name, a, b, c, d, m, **k):
    return fromverts(name, [a, b, c, d], [(0, 1, 2, 3)], m, **k)


def grid(name, o, u, v, nu, nv, m, **k):
    o, u, v = map(Vector, (o, u, v))
    vs = [o + u * (i / nu) + v * (j / nv) for j in range(nv + 1) for i in range(nu + 1)]
    fs = [
        (j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i)
        for j in range(nv)
        for i in range(nu)
    ]
    return fromverts(name, vs, fs, m, **k)


# --- shell (single sided, facing in)
grid("floor", (0, 0, 0), (W, 0, 0), (0, DD, 0), 6, 4, "floor")
grid("ceil", (0, DD, H), (W, 0, 0), (0, -DD, 0), 6, 4, "ceil", grp="ceil")
grid("wN", (0, DD, 0), (W, 0, 0), (0, 0, H), 6, 1, "wall")
grid("wW", (0, 0, 0), (0, DD, 0), (0, 0, H), 4, 1, "wall")
LAB = 4.87  # south of this, the east side is the glass of the lab, see lab.py
IN = (4.92, 5.96, 2.16)  # the door to the lobby, see lobby.py: from y, to y, height
grid("wE", (W, DD, 0), (0, IN[1] - DD, 0), (0, 0, H), 4, 1, "accent")
quad("wE", (W, IN[1], IN[2]), (W, IN[0], IN[2]), (W, IN[0], H), (W, IN[1], H), "accent")
quad("wE", (W, IN[0], 0), (W, LAB, 0), (W, LAB, H), (W, IN[0], H), "accent")
# carpets
box("carpetA", (10.9, 3.3, 0.004), (9.9, 4.7, 0.012), "carpet", bev=0.003, seg=1)
box("carpetM", (2.68, 8.52, 0.004), (5.3, 4.92, 0.012), "carpet2", bev=0.003, seg=1)
# skirting
box("skN", (W / 2, DD - 0.008, 0.05), (W, 0.016, 0.1), "blackmatte", bev=0.003, seg=1)
box("skW", (0.008, DD / 2, 0.05), (0.016, DD, 0.1), "blackmatte", bev=0.003, seg=1)
box("skE", (W - 0.008, (DD + IN[1]) / 2 + 0.02, 0.05), (0.016, DD - IN[1] - 0.04, 0.1), "blackmatte", bev=0.003, seg=1)
# facade
nb = 12
for i in range(nb + 1):
    x = min(max(i * W / nb, 0.03), W - 0.03)
    box(f"mul{i}", (x, 0.0, H / 2), (0.06, 0.15, H), "black", bev=0.005, seg=1)
for z, h in ((0.05, 0.1), (2.78, 0.06), (H - 0.05, 0.1)):
    box(f"tr{z}", (W / 2, 0, z), (W, 0.13, h), "black", bev=0.005, seg=1)
box("sill", (W / 2, 0.2, 0.06), (W - 0.1, 0.26, 0.12), "white", bev=0.006)
for i in range(nb * 3):
    box(f"grille{i}", ((i + 0.5) * W / (nb * 3), 0.2, 0.122), (W / (nb * 3) - 0.03, 0.18, 0.004), "blackmatte", bev=0)
bl = [0.35, 0.35, 0.6, 0.6, 0.35, 0.35, 0.95, 0.95, 0.35, 0.35, 0.5, 0.5]
for i in range(nb):
    x = (i + 0.5) * W / nb
    h = bl[i]
    box(f"bl{i}", (x, 0.105, H - 0.1 - h / 2), (W / nb - 0.08, 0.004, h), "fabricW", bev=0, grp="ceil")
    cyl(f"blr{i}", (x, 0.12, H - 0.13), 0.032, W / nb - 0.07, "white", seg=14, axis="X", grp="ceil")
    cyl(f"blb{i}", (x, 0.105, H - 0.1 - h), 0.010, W / nb - 0.08, "white", seg=8, axis="X", grp="ceil")
# columns and beams
for x, y in ((5.42, 6.02), (11.0, 6.35)):
    cyl(f"col{x}", (x, y, H / 2), 0.19, H, "concrete", seg=40)
S.grp = "ceil"
for x in (5.42, 11.0, 16.6):
    box(f"beam{x}", (x, DD / 2, H - 0.15), (0.32, DD, 0.3), "concrete", bev=0.012)
# duct with ribs, hangers
cyl("duct", (9.1, 6.9, 3.02), 0.17, 17.6, "duct", seg=36, axis="X")
for i in range(30):
    cyl(f"rib{i}", (0.6 + i * 0.6, 6.9, 3.02), 0.177, 0.018, "duct", seg=36, axis="X")
for i in range(6):
    for s in (-1, 1):
        tube(f"hg{i}{s}", [(1.5 + i * 3, 6.9 + s * 0.18, 3.02), (1.5 + i * 3, 6.9 + s * 0.18, H)], 0.004, "steel", seg=5)
for x in (7.2, 10, 13.4, 16.9):
    cyl(f"dif{x}", (x, 6.9, 2.80), 0.12, 0.14, "duct", seg=24)
    cyl(f"difg{x}", (x, 6.9, 2.725), 0.15, 0.012, "black", seg=24)
for y, r, m in ((5.2, 0.02, "black"), (1.2, 0.014, "steel"), (8.0, 0.02, "black")):
    cyl(f"pipe{y}", (W / 2, y, H - 0.09), r, W, m, seg=10, axis="X")
# cable trays above desks
for y in (3.3,):
    for s in (-1, 1):
        box(f"tray{s}", (11, y + s * 0.14, 3.16), (10.2, 0.006, 0.06), "blackmatte", bev=0)
    for i in range(35):
        box(f"rung{i}", (6 + i * 0.3, y, 3.135), (0.012, 0.28, 0.006), "blackmatte", bev=0)


# linear pendants
def linear(x, y, L, z=2.5, ax="x"):
    s = (L, 0.055, 0.07) if ax == "x" else (0.055, L, 0.07)
    box("lin", (x, y, z), s, "black", bev=0.004, seg=1)
    g = (L - 0.02, 0.045, 0.004) if ax == "x" else (0.045, L - 0.02, 0.004)
    box("ling", (x, y, z - 0.036), g, "glow", bev=0)
    for k in (-1, 1):
        p = (x + k * L * 0.4, y, z) if ax == "x" else (x, y + k * L * 0.4, z)
        tube("lw", [p, (p[0], p[1], H)], 0.0022, "steel", seg=4)
    LAY["lights"].append(dict(p=[x, y, z - 0.04], s=[L, 0.05] if ax == "x" else [0.05, L], w=1))


for x in (8.5, 13.3):
    for y in (2.75, 3.85):
        linear(x, y, 3.1)
for x in (1.9, 3.4):
    linear(x, 8.5, 2.6, 2.55, "y")
for x in (12.2, 15.1):
    linear(x, 8.9, 2.0, 2.6)


# track + spots
def track(x0, x1, y, n, aim):
    box("trk", ((x0 + x1) / 2, y, 3.2), (x1 - x0, 0.035, 0.03), "black", bev=0)
    for i in range(n):
        x = x0 + (i + 0.5) * (x1 - x0) / n
        cyl("spj", (x, y, 3.15), 0.012, 0.07, "black", seg=8)
        o = cyl("spot", (0, 0, 0), 0.036, 0.15, "black", seg=20)
        g = cyl("spg", (0, 0, -0.074), 0.031, 0.004, "glow", seg=16)
        X = Matrix.Translation((x, y, 3.07)) @ Matrix.Rotation(aim, 4, "X")
        o.matrix_world = X
        g.matrix_world = X @ Matrix.Translation((0, 0, -0.074))
        LAY["lights"].append(dict(p=[x, y, 3.0], spot=aim, w=1))
    for x in (x0 + 0.1, x1 - 0.1):
        tube("tw", [(x, y, 3.2), (x, y, H)], 0.003, "black", seg=4)


track(12.0, 15.6, 9.75, 5, 0.5)
track(6.3, 11.2, 9.9, 5, 0.35)
track(0.7, 5, 4.4, 4, 0)
# --- meeting room glazing
S.grp = "arch"


def frame(p0, p1, skip=None, n=4):
    p0 = Vector(p0)
    p1 = Vector(p1)
    d = p1 - p0
    L = d.length
    a = math.atan2(d.y, d.x)
    mid = (p0 + p1) / 2
    for z in (0.03, 2.72):
        box("gf", (mid.x, mid.y, z), (L, 0.05, 0.06), "black", bev=0.003, seg=1, rz=a)
    for i in range(n + 1):
        q = p0 + d * (i / n)
        box("gm", (q.x, q.y, 1.375), (0.04, 0.05, 2.75), "black", bev=0.003, seg=1, rz=a)
    box("bulk", (mid.x, mid.y, 3.175), (L, 0.1, 0.85), "wall", bev=0.002, seg=1, rz=a, grp="ceil")


frame((0.0, 6.0, 0), (4.2, 6.0, 0), n=3)
frame((5.4, 6.0, 0), (5.4, 11, 0), n=4)
box("dh", (4.75, 6.0, 2.72), (1.1, 0.05, 0.06), "black", bev=0.003, seg=1)
box("dbk", (4.75, 6.0, 3.175), (1.2, 0.1, 0.85), "wall", bev=0.002, seg=1, grp="ceil")
box("dj", (5.24, 6.0, 1.375), (0.04, 0.05, 2.75), "black", bev=0.003, seg=1)
# open door leaf, hinged at x=5.2, swung into the room
a = math.radians(82)
hx = 5.18
for w, z, s in ((0.46, 0.05, (0.92, 0.04, 0.08)), (0.46, 2.63, (0.92, 0.04, 0.06))):
    box("dl", (hx - math.cos(a) * w, 6.05 + math.sin(a) * w, z), s, "black", bev=0.003, seg=1, rz=-a)
for w in (0.02, 0.90):
    box("dl", (hx - math.cos(a) * w, 6.05 + math.sin(a) * w, 1.34), (0.04, 0.04, 2.64), "black", bev=0.003, seg=1, rz=-a)
LAY["glass"] = [
    dict(p=[2.1, 6.0, 1.375], s=[4.2, 2.65], rz=0, band=1),
    dict(p=[5.4, 8.5, 1.375], s=[5, 2.65], rz=math.pi / 2, band=1),
    dict(p=[hx - math.cos(a) * 0.46, 6.05 + math.sin(a) * 0.46, 1.34], s=[0.88, 2.55], rz=-a, band=1),
]
tube(
    "dhn",
    [
        (hx - math.cos(a) * 0.84 + 0.05, 6.05 + math.sin(a) * 0.84, 0.8),
        (hx - math.cos(a) * 0.84 + 0.05, 6.05 + math.sin(a) * 0.84, 1.3),
    ],
    0.011,
    "steel",
    seg=10,
)
# acoustic baffles in meeting room
S.grp = "ceil"
for i in range(9):
    box(f"baf{i}", (0.55 + i * 0.55, 8.5, 3.2), (0.045, 4.4, 0.26), "feltL" if i % 2 else "felt", bev=0.008)
S.grp = "arch"
# --- slat wall + board on the east wall
box("slb", (W - 0.012, 8.17, 1.5), (0.02, 4.36, 3.0), "felt", bev=0)
for i in range(70):
    if i < 15:  # the way in is here; the numbers are drawn all the same, so that everything after this stays where it was
        R(), R()
        continue
    box(f"sl{i}", (W - 0.034, 4.79 + i * 0.08, 1.5), (0.026, 0.042, 3.0), "oak", bev=0.002, seg=1, rot=1)
box("bdf", (W - 0.075, 7.55, 1.58), (0.055, 2.9, 1.66), "black", bev=0.006)
LAY["screens"].append(dict(id="board", p=[W - 0.104, 7.55, 1.58], s=[2.84, 1.60], n=[-1, 0, 0]))
# meeting display on the north wall
box("mdw", (2.6, DD - 0.03, 1.55), (2.3, 0.05, 1.34), "black", bev=0.006)
LAY["screens"].append(dict(id="meet", p=[2.6, DD - 0.058, 1.55], s=[2.24, 1.26], n=[0, -1, 0]))
box("sbar", (2.6, DD - 0.06, 0.80), (1.1, 0.07, 0.07), "black", bev=0.015)
# whiteboard on west wall
box("wb", (0.02, 8.4, 1.55), (0.03, 2.4, 1.25), "white", bev=0.004)
LAY["screens"].append(dict(id="white", p=[0.037, 8.4, 1.55], s=[2.34, 1.19], n=[1, 0, 0]))
for s in (-1, 1):
    box("wbf", (0.024, 8.4 + s * 1.2, 1.55), (0.04, 0.02, 1.27), "steel", bev=0.003, seg=1)
for s in (-1, 1):
    box("wbf", (0.024, 8.4, 1.55 + s * 0.625), (0.04, 2.42, 0.02), "steel", bev=0.003, seg=1)
box("wbt", (0.06, 8.4, 0.91), (0.08, 0.7, 0.015), "steel", bev=0.003, seg=1)
for i, c in enumerate(((0.02, 0.02, 0.02), (0.6, 0.05, 0.04), (0.03, 0.12, 0.5))):
    cyl("pen", (0.06, 8.25 + i * 0.14, 0.928), 0.008, 0.12, "paint", seg=8, axis="Y", col=c, tag="vc")
S.grp = "furn"


# --- workstation
def keyboard(x, y, z, rz=0, dark=True):
    n = len(S.objs)
    S.tag = "vc"
    base = (0.045, 0.045, 0.05) if dark else (0.62, 0.62, 0.62)
    key = (0.028, 0.028, 0.031) if dark else (0.80, 0.80, 0.79)
    box("kb", (0, 0, 0.007), (0.43, 0.13, 0.012), "paint", bev=0.003, seg=1, col=base)
    v = []
    f = []
    rows = [(15, 1), (14, 1), (13, 1), (12, 1), (0, 0)]

    def key_(cx, cy, w, h=0.0145):
        b = len(v)
        t = 0.0025
        v.extend(
            [
                (cx - w / 2, cy - h / 2, 0.013),
                (cx + w / 2, cy - h / 2, 0.013),
                (cx + w / 2, cy + h / 2, 0.013),
                (cx - w / 2, cy + h / 2, 0.013),
                (cx - w / 2 + t, cy - h / 2 + t, 0.018),
                (cx + w / 2 - t, cy - h / 2 + t, 0.018),
                (cx + w / 2 - t, cy + h / 2 - t, 0.018),
                (cx - w / 2 + t, cy + h / 2 - t, 0.018),
            ]
        )
        for q in ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            f.append(tuple(b + i for i in q))

    for r in range(4):
        n_ = 15 - (r > 0)
        w = 0.40 / n_
        for i in range(n_):
            key_(-0.2 + w * (i + 0.5), 0.046 - r * 0.0235, w - 0.003, 0.0205)
    for a_, b_ in ((-0.2, -0.14), (-0.137, -0.09), (-0.087, 0.09), (0.093, 0.14), (0.143, 0.2)):
        key_((a_ + b_) / 2, -0.049, b_ - a_ - 0.002, 0.0205)
    fromverts("keys", v, f, "paint", col=key)
    # mouse
    pad("mouse", (0.30, -0.005, 0.018), (0.062, 0.108, 0.034), "paint", r=0.016, n=2, col=base)
    S.tag = "lm"
    X = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, "Z")
    for o in S.objs[n:]:
        o.matrix_world = X @ o.matrix_world


def mug(x, y, z, c, rz=0):
    t = S.tag
    S.tag = "vc"
    lathe(
        "mug",
        (x, y, z),
        [(0, 0.003), (0.036, 0.003), (0.040, 0.008), (0.041, 0.092), (0.0395, 0.095), (0.037, 0.092), (0.036, 0.02), (0, 0.018)],
        "gloss",
        seg=20,
        col=c,
    )
    h = [(0.040 + 0.028 * math.sin(math.pi * i / 8), 0, 0.075 - 0.05 * i / 8) for i in range(9)]
    o = tube("mh", h, 0.0052, "gloss", seg=6, col=c)
    o.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, "Z")
    cyl("cof", (x, y, z + 0.078), 0.0362, 0.002, "paint", seg=20, col=(0.055, 0.026, 0.012))
    S.tag = t


def book(x, y, z, s, c, rz=0):
    t = S.tag
    S.tag = "vc"
    box("bk", (x, y, z + s[2] / 2), s, "paint", bev=0.0015, seg=1, col=c, rz=rz)
    box(
        "bp",
        (x, y, z + s[2] / 2),
        (s[0] + 0.0004 - 0.004, s[1] - 0.004, s[2] * 0.72),
        "paint",
        bev=0,
        col=(0.75, 0.72, 0.64),
        rz=rz,
    )
    S.tag = t


def monitor(w=0.615, h=0.36, big=False):
    pass


def workstation(k, var):
    # sitter on -y side facing +y; desk spans x -.8...8, y 0...8 ; top at .74
    box("top", (0, 0.4, 0.7275), (1.56, 0.78, 0.025), "oak", bev=0.005)
    for s in (-1, 1):
        box("leg", (s * 0.70, 0.42, 0.36), (0.055, 0.08, 0.71), "white", bev=0.006)
        box("foot", (s * 0.70, 0.40, 0.02), (0.07, 0.68, 0.035), "white", bev=0.008)
        box("lt", (s * 0.70, 0.40, 0.705), (0.05, 0.6, 0.02), "white", bev=0)
    box("xb", (0, 0.44, 0.66), (1.36, 0.04, 0.06), "white", bev=0.004, seg=1)
    box("ct", (0, 0.60, 0.62), (1.1, 0.12, 0.05), "blackmatte", bev=0.004, seg=1)
    # pedestal
    if var % 2 == 0:
        box("ped", (0.50, 0.45, 0.30), (0.38, 0.52, 0.52), "white", bev=0.006)
        [box("pg", (0.50, 0.188, 0.14 + i * 0.17), (0.37, 0.004, 0.004), "blackmatte", bev=0) for i in (1, 2)]
    n = 2 if var in (0, 3, 5, 6) else 1
    S.tag = "lm"
    xs = (-0.33, 0.33) if n == 2 else (0,)
    for i, x in enumerate(xs):
        a = (0.19 if i == 0 else -0.19) if n == 2 else 0
        w, h = (0.61, 0.355) if n == 2 else (0.80, 0.36)
        y = 0.585
        zc = 1.10
        m = len(S.objs)
        box("mon", (0, 0.012, zc), (w, 0.022, h), "black", bev=0.006, seg=2)
        box("monb", (0, 0.034, zc), (w * 0.55, 0.03, h * 0.55), "blackmatte", bev=0.012)
        box("vesa", (0, 0.06, zc), (0.1, 0.03, 0.1), "steel", bev=0.004)
        X = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(-a if False else a * -1, 4, "Z")
        for o in S.objs[m:]:
            o.matrix_world = X @ o.matrix_world
        LAY["screens"].append(dict(id=f"d{k}_{i}", desk=k, loc=[x, y - 0.0006, zc], s=[w - 0.012, h - 0.012], rz=-a))
        tube(
            "arm",
            [
                (x, y + 0.07, zc),
                (x * 0.6, y + 0.10, zc - 0.03),
                (x * 0.25, 0.70, 1.0),
                (x * 0.12 if n == 2 else 0, 0.70, 0.80),
                (x * 0.12 if n == 2 else 0, 0.70, 0.74),
            ],
            0.014,
            "steel",
            seg=10,
        )
    cyl("clamp", (0, 0.70, 0.757), 0.035, 0.03, "black", seg=20)
    keyboard(-0.02, 0.17, 0.7405, U(-0.03, 0.03), dark=var % 3 != 1)
    S.tag = "vc"
    box("mp", (0.30, 0.17, 0.7415), (0.24, 0.2, 0.003), "paint", bev=0.001, seg=1, col=(0.05, 0.055, 0.06))
    S.tag = "lm"
    if var in (0, 4, 7, 2):
        mug(
            -0.55,
            0.30,
            0.7405,
            random.choice([(0.75, 0.74, 0.71), (0.08, 0.2, 0.22), (0.62, 0.24, 0.12), (0.72, 0.55, 0.2)]),
            U(0, 6),
        )
    if var in (1, 3, 6, 0):
        book(0.60, 0.30, 0.7405, (0.15, 0.21, 0.014), (0.10, 0.22, 0.24), 0.12)
        book(0.60, 0.30, 0.7555, (0.13, 0.19, 0.012), (0.68, 0.32, 0.16), -0.05)
    if var in (2, 5, 7):  # laptop on stand
        S.tag = "vc"
        box("lp", (-0.58, 0.42, 0.765), (0.31, 0.22, 0.014), "paint", bev=0.005, col=(0.42, 0.42, 0.44), rz=0.35)
        o = box("lps", (0, 0, 0), (0.31, 0.21, 0.007), "paint", bev=0.003, col=(0.42, 0.42, 0.44))
        o.matrix_world = (
            Matrix.Translation((-0.61, 0.53, 0.87)) @ Matrix.Rotation(0.35, 4, "Z") @ Matrix.Rotation(math.radians(74), 4, "X")
        )
        S.tag = "lm"
    if var in (3, 7, 1):  # desk lamp
        tube("dla", [(0.66, 0.62, 0.75), (0.66, 0.60, 1.05), (0.52, 0.46, 1.22)], 0.007, "black", seg=8)
        cyl("dlb", (0.66, 0.62, 0.748), 0.07, 0.014, "black", seg=24, bev=0.003)
        lathe("dls", (0.50, 0.44, 1.19), [(0.022, 0.05), (0.028, 0.045), (0.07, 0), (0.067, 0), (0.02, 0.045)], "black", seg=20)
    if var in (4, 6):  # small plant
        S.tag = "vc"
        lathe(
            "pp",
            (-0.60, 0.60, 0.7405),
            [(0, 0), (0.045, 0), (0.056, 0.09), (0.050, 0.09), (0.046, 0.075), (0, 0.075)],
            "paint",
            seg=20,
            col=(0.62, 0.6, 0.56),
        )
        tuft(-0.60, 0.60, 0.815, 0.16, 26)
        S.tag = "lm"
    if var in (5, 1, 2):
        S.tag = "vc"
        lathe(
            "pc",
            (0.45, 0.60, 0.7405),
            [(0, 0), (0.036, 0), (0.037, 0.1), (0.034, 0.1), (0.033, 0.01), (0, 0.01)],
            "paint",
            seg=18,
            col=(0.05, 0.05, 0.055),
        )
        for i in range(5):
            a_ = i * 1.3
            tube(
                "pn",
                [
                    (0.45 + 0.01 * math.cos(a_), 0.60 + 0.01 * math.sin(a_), 0.75),
                    (0.45 + 0.03 * math.cos(a_), 0.60 + 0.03 * math.sin(a_), 0.89 + 0.01 * i),
                ],
                0.0036,
                "paint",
                seg=6,
                col=random.choice([(0.7, 0.5, 0.1), (0.1, 0.1, 0.1), (0.1, 0.25, 0.5), (0.6, 0.1, 0.08)]),
            )
        S.tag = "lm"
    S.tag = "vc"
    if var in (0, 2, 6):  # sticky notes and paper
        o = box("paper", (-0.48, 0.17, 0.7412), (0.21, 0.297, 0.0012), "paint", bev=0, col=(0.80, 0.80, 0.78), rz=0.2)
    S.tag = "lm"


def leafmesh(L, w, curl, seg=5):
    v = []
    f = []
    for i in range(seg + 1):
        t = i / seg
        ww = w * math.sin(math.pi * min(0.97, 0.08 + t * 0.9)) ** 0.8
        z = -curl * L * t * t
        y = L * t * (1 - 0.25 * curl * t)
        for s in (-1, 0, 1):
            v.append(Vector((s * ww / 2, y, z + abs(s) * ww * 0.18)))
    for i in range(seg):
        for j in (0, 1):
            a = i * 3 + j
            f.append((a, a + 1, a + 4, a + 3))
    return v, f


def leaves(items, col=(0.055, 0.15, 0.035)):
    """items: (matrix,L,w,curl)"""
    V = []
    F = []
    Cc = []
    for X, L, w, c in items:
        v, f = leafmesh(L, w, c)
        b = len(V)
        k = U(0.7, 1.35)
        h = U(-0.012, 0.02)
        for i, p in enumerate(v):
            V.append(X @ p)
            m = 1.0 if i % 3 != 1 else 1.5
            Cc.append(((col[0] + h) * k * m, col[1] * k * m, col[2] * k * m))
        F += [tuple(b + i for i in q) for q in f]
    o = fromverts("leaves", V, F, "leaf", smooth=True, tag="vc")
    a = o.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    for i, c in enumerate(Cc):
        a.data[i].color = (*c, 1)
    return o


def tuft(x, y, z, h, n, col=(0.07, 0.19, 0.05)):
    it = []
    for i in range(n):
        a = U(0, 6.28)
        t = U(0.15, 1.0)
        X = (
            Matrix.Translation((x + 0.012 * math.cos(a), y + 0.012 * math.sin(a), z))
            @ Matrix.Rotation(a, 4, "Z")
            @ Matrix.Rotation(1.45 - t * 1.0, 4, "X")
        )
        it.append((X, h * U(0.6, 1.1), h * 0.2, U(0.2, 0.9)))
    leaves(it, col)


def snake(x, y, z, h, n, rad=0.1):
    V = []
    F = []
    Cc = []
    for i in range(n):
        a = U(0, 6.28)
        r = rad * math.sqrt(R())
        hh = h * U(0.55, 1.1)
        w = U(0.045, 0.07)
        lean = U(0, 0.22)
        tw = U(-0.5, 0.5)
        b = len(V)
        seg = 9
        for j in range(seg + 1):
            t = j / seg
            ww = w * (1 - max(0, (t - 0.72) / 0.28) ** 1.6 * 0.97) * (0.75 + 0.25 * min(1, t * 5))
            an = a + math.pi / 2 + tw * t
            c = Vector((x + math.cos(a) * (r + lean * hh * t * t), y + math.sin(a) * (r + lean * hh * t * t), z + hh * t))
            d = Vector((math.cos(an), math.sin(an), 0))
            nn = Vector((math.cos(a), math.sin(a), 0))
            for s in (-1, 0, 1):
                V.append(c + d * (s * ww / 2) + nn * (abs(s) * ww * 0.22))
                st = 0.75 + 0.45 * (mn.noise(Vector((i * 3.1, j * 1.3, 0))) > 0)
                Cc.append((0.30, 0.30, 0.09) if s else (0.035 * st, 0.115 * st, 0.04 * st))
        for j in range(seg):
            for s in (0, 1):
                q = b + j * 3 + s
                F.append((q, q + 1, q + 4, q + 3))
    o = fromverts("snake", V, F, "leaf", smooth=True, tag="vc")
    at = o.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    for i, c in enumerate(Cc):
        at.data[i].color = (*c, 1)


def fig(h=2.1, n=95, pot=(0.70, 0.69, 0.66)):
    lathe(
        "pot",
        (0, 0, 0),
        [(0, 0), (0.17, 0), (0.18, 0.01), (0.215, 0.40), (0.21, 0.415), (0.195, 0.41), (0.19, 0.36), (0, 0.36)],
        "paint",
        seg=36,
        col=pot,
        tag="vc",
    )
    cyl("soil", (0, 0, 0.362), 0.19, 0.004, "soil", seg=28, tag="vc")
    it = []
    for b in range(4):
        a = b * 1.57 + U(-0.4, 0.4)
        ln = U(0.12, 0.34)
        p = [Vector((0.03 * math.cos(a), 0.03 * math.sin(a), 0.36))]
        hh = h * U(0.78, 1.0)
        for j in range(1, 8):
            t = j / 7
            p.append(
                Vector(
                    (
                        math.cos(a) * ln * t**1.6 + U(-0.012, 0.012),
                        math.sin(a) * ln * t**1.6 + U(-0.012, 0.012),
                        0.36 + (hh - 0.36) * t,
                    )
                )
            )
        tube("trunk", p, 0.011, "paint", seg=7, col=(0.17, 0.12, 0.08), tag="vc")
        for i in range(n // 4):
            t = 0.32 + 0.68 * (i / (n // 4)) ** 0.85
            q = t * 7
            k = min(6, int(q))
            c = p[k].lerp(p[k + 1], q - k)
            an = i * 2.4 + b
            X = (
                Matrix.Translation(c)
                @ Matrix.Rotation(an, 4, "Z")
                @ Matrix.Rotation(U(-0.1, 0.75) + (t > 0.93) * 0.4, 4, "X")
                @ Matrix.Rotation(U(-0.3, 0.3), 4, "Y")
            )
            it.append((X, U(0.17, 0.29), U(0.11, 0.17), U(0.15, 0.6)))
    leaves(it)


def monstera(h=1.0, n=26, pot=(0.055, 0.06, 0.062)):
    lathe(
        "pot",
        (0, 0, 0),
        [(0, 0), (0.15, 0), (0.19, 0.30), (0.185, 0.31), (0.172, 0.30), (0.165, 0.26), (0, 0.26)],
        "paint",
        seg=32,
        col=pot,
        tag="vc",
    )
    cyl("soil", (0, 0, 0.262), 0.165, 0.004, "soil", seg=24, tag="vc")
    it = []
    for i in range(n):
        a = i * 2.4
        t = U(0.3, 1)
        r = 0.08 + 0.42 * t
        z = 0.26 + h * (1 - 0.55 * t * t) * U(0.8, 1.05)
        e = Vector((r * math.cos(a), r * math.sin(a), z))
        tube(
            "st",
            [(0, 0, 0.26), (e.x * 0.35, e.y * 0.35, 0.26 + (z - 0.26) * 0.75), e],
            0.005,
            "paint",
            seg=5,
            col=(0.08, 0.2, 0.05),
            tag="vc",
        )
        it.append(
            (
                Matrix.Translation(e) @ Matrix.Rotation(a - math.pi / 2, 4, "Z") @ Matrix.Rotation(-0.5 - 0.4 * t, 4, "X"),
                U(0.24, 0.34),
                U(0.2, 0.28),
                U(0.2, 0.5),
            )
        )
    leaves(it, (0.045, 0.16, 0.045))


seat = 0
for px in (8.5, 13.3):
    for ix in (-1, 1):
        for side in (0, 1):
            x = px + ix * 0.80
            group(
                workstation,
                (x, 3.3 - 0.80, 0) if side == 0 else (x, 3.3 + 0.80, 0),
                0 if side == 0 else math.pi,
                k=seat,
                var=seat,
            )
            LAY["seats"].append(
                dict(
                    id=seat,
                    kind="desk",
                    p=[x, 3.3 - 0.80 - 0.30 if side == 0 else 3.3 + 0.80 + 0.30],
                    f=[0, 1] if side == 0 else [0, -1],
                    origin=[x, 2.5 if side == 0 else 4.1],
                    rz=0 if side == 0 else math.pi,
                )
            )
            seat += 1
    box("div", (px, 3.3, 0.98), (3.16, 0.03, 0.42), "felt", bev=0.012)
    for i in range(3):
        box("dvc", (px - 1.4 + i * 1.4, 3.3, 0.76), (0.05, 0.05, 0.05), "steel", bev=0.004, seg=1)
# planters between desks and corridor
for px in (8.5, 13.3):
    box("plb", (px, 5.95, 0.30), (3.0, 0.34, 0.56), "oak", bev=0.006)
    box("plp", (px, 5.95, 0.012), (2.9, 0.28, 0.03), "blackmatte", bev=0)
    box("pls", (px, 5.95, 0.575), (2.92, 0.27, 0.02), "soil", bev=0, tag="vc")
    for i in range(9):
        x = px - 1.3 + i * 0.325
        if i % 3 == 1:
            tuft(x, 5.95, 0.58, 0.42, 34, (0.06, 0.19, 0.05))
        else:
            snake(x, 5.95, 0.57, U(0.45, 0.72), 9, 0.09)
# big plants
group(fig, (5.55, 0.85, 0), 1.0)
group(fig, (16.6, 1.0, 0), 2.2, h=2.35, n=120)
group(monstera, (0.7, 5.2, 0), 0.5)
group(monstera, (17.35, 10.35, 0), 2.0, h=1.25, n=30)
group(fig, (0.55, 10.4, 0), 0.2, h=1.9, n=80)
group(monstera, (11.75, 6.6, 0), 1.2, h=0.85, pot=(0.62, 0.6, 0.56))


# --- meeting table
def mtable():
    bm = bmesh.new()
    n = 48
    vs = []
    for i in range(n):
        a = 2 * math.pi * i / n
        c, s = math.cos(a), math.sin(a)
        e = 0.42
        vs.append(bm.verts.new((0.60 * abs(c) ** e * (1 if c > 0 else -1), 1.45 * abs(s) ** (e * 0.8) * (1 if s > 0 else -1), 0)))
    fc = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[fc])
    bmesh.ops.translate(bm, vec=(0, 0, 0.03), verts=[g for g in r["geom"] if isinstance(g, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.bevel(
        bm, geom=[e for e in bm.edges if e.calc_face_angle(0) > 1], offset=0.006, segments=2, profile=0.5, affect="EDGES"
    )
    o = frombm("mt", bm, "walnut", rot=1)
    autosmooth(o)
    o.matrix_world = Matrix.Translation((0, 0, 0.712))
    for y in (-0.85, 0.85):
        for s in (-1, 1):
            o = box("ml", (s * 0.20, y, 0.355), (0.05, 0.09, 0.75), "black", bev=0.006)
            o.matrix_world = Matrix.Translation((s * 0.24, y, 0.355)) @ Matrix.Rotation(-s * 0.42, 4, "Y")
    box("mb", (0, 0, 0.60), (0.05, 1.7, 0.05), "black", bev=0.004)
    box("cbx", (0, 0, 0.7435), (0.12, 0.34, 0.004), "black", bev=0.001, seg=1)


group(mtable, (2.6, 8.5, 0))
k = 8
for side, x, f in ((0, 2.6 - 0.98, (1, 0)), (1, 2.6 + 0.98, (-1, 0))):
    for y in (7.6, 8.5, 9.4):
        LAY["seats"].append(dict(id=k, kind="meet", p=[x, y], f=list(f)))
        k += 1
book(2.35, 7.7, 0.7435, (0.21, 0.15, 0.012), (0.08, 0.09, 0.1), 0.1)
mug(2.45, 9.1, 0.7435, (0.75, 0.74, 0.71), 1)
mug(2.85, 8.15, 0.7435, (0.08, 0.2, 0.22), 3)
S.tag = "vc"
box("mlp", (2.93, 9.38, 0.752), (0.22, 0.31, 0.014), "paint", bev=0.005, col=(0.42, 0.42, 0.44))
o = box("mls", (0, 0, 0), (0.007, 0.31, 0.21), "paint", bev=0.003, col=(0.42, 0.42, 0.44))
o.matrix_world = Matrix.Translation((2.79, 9.38, 0.85)) @ Matrix.Rotation(-0.28, 4, "Y")
box("ppr", (2.32, 8.55, 0.7445), (0.297, 0.21, 0.0012), "paint", bev=0, col=(0.8, 0.8, 0.78), rz=0.15)
S.tag = "lm"
# --- kitchen on north wall
y0 = DD - 0.31
box("kbase", (8.55, y0, 0.46), (4.7, 0.60, 0.78), "accent", bev=0.003, seg=1)
box("kplinth", (8.55, y0 + 0.03, 0.05), (4.7, 0.52, 0.1), "blackmatte", bev=0)
for i in range(8):
    x = 6.2 + 0.59 * (i + 0.5) - 0.005 + 0.01
    box(f"kd{i}", (x, DD - 0.622, 0.47), (0.575, 0.02, 0.74), "accent", bev=0.003, seg=1)
    box(f"kh{i}", (x, DD - 0.64, 0.80), (0.18, 0.014, 0.012), "brass", bev=0.003, seg=1)
box("ktop", (8.55, y0 - 0.005, 0.875), (4.74, 0.64, 0.03), "marble", bev=0.004)
box("kbs", (8.55, DD - 0.012, 1.17), (4.7, 0.02, 0.56), "marble", bev=0)
box("clad", (8.55, DD - 0.012, 2.25), (4.7, 0.02, 1.6), "oak", bev=0, rot=1)
for z in (1.62, 2.02):
    box("sh", (7.95, DD - 0.14, z), (3.2, 0.25, 0.03), "oak", bev=0.004)
    [box("shb", (6.55 + i * 1.4, DD - 0.13, z - 0.03), (0.02, 0.22, 0.03), "black", bev=0) for i in range(3)]
S.tag = "vc"
cs = [(0.75, 0.74, 0.71), (0.08, 0.2, 0.22), (0.62, 0.24, 0.12), (0.72, 0.55, 0.2), (0.2, 0.22, 0.24)]
for i in range(11):
    mug(6.5 + i * 0.115 + (0.6 if i > 5 else 0), DD - 0.14 + U(-0.02, 0.02), 1.635, cs[i % 5 if i < 6 else 0], U(-1, 1))
for i in range(7):
    lathe(
        "jar",
        (6.5 + i * 0.17, DD - 0.14, 2.035),
        [(0, 0), (0.05, 0), (0.055, 0.01), (0.055, 0.14), (0.045, 0.155), (0.045, 0.175), (0, 0.178)],
        "gloss",
        seg=18,
        col=[(0.45, 0.28, 0.12), (0.7, 0.62, 0.45), (0.25, 0.13, 0.07), (0.62, 0.55, 0.35)][i % 4],
    )
for i in range(9):
    lathe(
        "plate",
        (8.5, DD - 0.14, 2.036 + i * 0.008),
        [(0, 0), (0.07, 0), (0.115, 0.014), (0.113, 0.017), (0, 0.006)],
        "gloss",
        seg=26,
        col=(0.76, 0.75, 0.72),
    )
for i in range(5):
    lathe(
        "gls",
        (8.85 + i * 0.1, DD - 0.14, 2.036),
        [(0, 0), (0.03, 0), (0.036, 0.11), (0.034, 0.11), (0.028, 0.006), (0, 0.006)],
        "gloss",
        seg=16,
        col=(0.62, 0.68, 0.68),
    )
tuft(9.3, DD - 0.14, 2.12, 0.3, 34)
lathe(
    "ppk",
    (9.3, DD - 0.14, 2.035),
    [(0, 0), (0.05, 0), (0.065, 0.1), (0.058, 0.1), (0, 0.09)],
    "paint",
    seg=20,
    col=(0.7, 0.68, 0.64),
)
S.tag = "lm"
# espresso machine
box("em", (7.2, y0, 1.07), (0.42, 0.42, 0.36), "steel", bev=0.018)
box("emf", (7.2, y0 - 0.18, 1.18), (0.40, 0.12, 0.14), "black", bev=0.012)
box("emt", (7.2, y0 - 0.16, 0.905), (0.38, 0.22, 0.03), "black", bev=0.004)
for s in (-1, 1):
    cyl("grp", (7.2 + s * 0.09, y0 - 0.20, 1.10), 0.03, 0.05, "steel", seg=18)
    tube("pf", [(7.2 + s * 0.09, y0 - 0.2, 1.075), (7.2 + s * 0.09, y0 - 0.33, 1.07)], 0.011, "black", seg=8)
lathe(
    "hop",
    (7.62, y0, 0.89),
    [(0, 0), (0.075, 0), (0.075, 0.24), (0.06, 0.25), (0.09, 0.36), (0.09, 0.38), (0, 0.385)],
    "black",
    seg=24,
)
cyl("sinkr", (9.4, y0, 0.8915), 0.20, 0.004, "steel", seg=36)
cyl("sinkb", (9.4, y0, 0.893), 0.175, 0.003, "blackmatte", seg=36)
tube(
    "tap",
    [(9.4, DD - 0.12, 0.89), (9.4, DD - 0.12, 1.16)]
    + [(9.4, DD - 0.12 - 0.09 + 0.09 * math.cos(a), 1.16 + 0.09 * math.sin(a)) for a in [i * math.pi / 8 for i in range(1, 9)]]
    + [(9.4, DD - 0.30, 1.08)],
    0.013,
    "steel",
    seg=12,
)
box("brd", (8.35, DD - 0.06, 1.07), (0.28, 0.02, 0.36), "walnut", bev=0.006, rot=1)
S.tag = "vc"
lathe(
    "bowl",
    (8.6, y0 - 0.02, 0.89),
    [(0, 0.004), (0.06, 0), (0.13, 0.07), (0.127, 0.072), (0.055, 0.012), (0, 0.012)],
    "paint",
    seg=28,
    col=(0.6, 0.55, 0.47),
)
for i, (dx, dy, dz) in enumerate(((-0.04, 0, 0.05), (0.045, 0.02, 0.05), (0, -0.05, 0.055), (0.01, 0.01, 0.10))):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=0.04)
    frombm(
        "fruit", bm, "gloss", smooth=True, col=[(0.66, 0.25, 0.03), (0.45, 0.5, 0.06), (0.55, 0.06, 0.04), (0.66, 0.25, 0.03)][i]
    ).matrix_world = Matrix.Translation((8.6 + dx, y0 - 0.02 + dy, 0.89 + dz))
S.tag = "lm"
# fridge
box("fr", (11.28, DD - 0.36, 1.02), (0.70, 0.68, 1.98), "steel", bev=0.012)
box("frg", (11.28, DD - 0.702, 0.78), (0.69, 0.004, 0.006), "black", bev=0)
for z, h in ((1.25, 0.6), (0.55, 0.3)):
    tube("frh", [(10.99, DD - 0.74, z - h / 2), (10.99, DD - 0.74, z + h / 2)], 0.010, "steel", seg=10)
# island + stools
box("isb", (8.8, 8.75, 0.44), (2.4, 0.62, 0.86), "oak", bev=0.006, rot=1)
box("isp", (8.8, 8.75, 0.03), (2.3, 0.54, 0.05), "blackmatte", bev=0)
box("ist", (8.8, 8.66, 0.895), (2.7, 0.95, 0.035), "marble", bev=0.005)


def stool():
    pad("sts", (0, 0, 0.665), (0.37, 0.35, 0.05), "walnut", r=0.022, n=3)
    for a in range(4):
        q = a * math.pi / 2 + math.pi / 4
        tube(
            "stl",
            [(0.12 * math.cos(q), 0.12 * math.sin(q), 0.65), (0.24 * math.cos(q), 0.24 * math.sin(q), 0.0)],
            0.011,
            "black",
            seg=8,
        )
    tube(
        "str",
        [(0.198 * math.cos(i * math.pi / 16), 0.198 * math.sin(i * math.pi / 16), 0.22) for i in range(33)],
        0.008,
        "black",
        seg=8,
    )


for i, x in enumerate((7.95, 8.8, 9.65)):
    group(stool, (x, 8.02, 0), U(-0.3, 0.3))
mug(9.5, 8.6, 0.9125, (0.62, 0.24, 0.12), 2)
mug(8.1, 8.75, 0.9125, (0.75, 0.74, 0.71), 4)
# globe pendants over island
S.grp = "ceil"
for x in (8.0, 8.8, 9.6):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=16, radius=0.12)
    frombm("globe", bm, "glowwarm", smooth=True).matrix_world = Matrix.Translation((x, 8.66, 1.98))
    cyl("gc", (x, 8.66, 2.11), 0.035, 0.05, "brass", seg=20, bev=0.004)
    tube("gw", [(x, 8.66, 2.13), (x, 8.66, H)], 0.0035, "black", seg=5)
    LAY["lights"].append(dict(p=[x, 8.66, 1.98], globe=0.12, w=1))
S.grp = "furn"
# --- bookshelf north wall
bx, bw = 13.8, 3.3
for i in range(6):
    box("bsh", (bx, DD - 0.17, 0.12 + i * 0.42), (bw, 0.32, 0.028), "oak", bev=0.003, seg=1)
for i in range(5):
    box("bsv", (bx - bw / 2 + i * bw / 4, DD - 0.17, 1.17), (0.028, 0.32, 2.13), "oak", bev=0.003, seg=1, rot=1)
box("bsb", (bx, DD - 0.012, 1.17), (bw, 0.01, 2.13), "walnut", bev=0, rot=1)
pal = [
    (0.10, 0.20, 0.23),
    (0.62, 0.30, 0.16),
    (0.70, 0.66, 0.56),
    (0.18, 0.19, 0.2),
    (0.35, 0.12, 0.10),
    (0.66, 0.50, 0.20),
    (0.26, 0.33, 0.27),
    (0.55, 0.56, 0.57),
    (0.07, 0.10, 0.19),
]
for r in range(5):
    for c in range(4):
        x0 = bx - bw / 2 + c * bw / 4 + 0.02
        x1 = x0 + bw / 4 - 0.04
        z = 0.134 + r * 0.42
        k = (r * 4 + c) % 7
        if k == 3:
            S.tag = "vc"
            lathe(
                "vs",
                ((x0 + x1) / 2 - 0.15, DD - 0.17, z),
                [(0, 0), (0.05, 0), (0.085, 0.08), (0.06, 0.18), (0.03, 0.22), (0.036, 0.24), (0.03, 0.24), (0, 0.1)],
                "paint",
                seg=26,
                col=(0.62, 0.55, 0.46),
            )
            tuft((x0 + x1) / 2 + 0.18, DD - 0.17, z + 0.1, 0.24, 30)
            lathe(
                "pq",
                ((x0 + x1) / 2 + 0.18, DD - 0.17, z),
                [(0, 0), (0.05, 0), (0.062, 0.1), (0.055, 0.1), (0, 0.09)],
                "paint",
                seg=20,
                col=(0.07, 0.075, 0.08),
            )
            S.tag = "lm"
            continue
        x = x0 + U(0, 0.05)
        end = x1 - (U(0.05, 0.4) if k != 1 else 0)
        while x < end:
            t = U(0.014, 0.042)
            h = U(0.20, 0.33)
            d = U(0.15, 0.21)
            book(x + t / 2, DD - 0.17 - 0.02, z, (t, d, h), random.choice(pal))
            x += t + 0.001
            S.objs[-1].matrix_world = S.objs[-1].matrix_world @ Matrix.Translation((0, 0.006, 0.002))
        if x1 - x > 0.2:
            book((x + x1) / 2, DD - 0.18, z, (0.2, 0.15, 0.03), random.choice(pal), U(-0.2, 0.2))
            book((x + x1) / 2, DD - 0.18, z + 0.03, (0.18, 0.13, 0.025), random.choice(pal), U(-0.2, 0.2))
# standing table near the board
box("stt", (15.7, 7.55, 1.05), (0.75, 1.8, 0.035), "oak", bev=0.006, rot=1)
for y in (6.85, 8.25):
    cyl("stc", (15.7, y, 0.53), 0.035, 1.02, "black", seg=20)
    cyl("stf", (15.7, y, 0.012), 0.24, 0.022, "black", seg=36, bev=0.004)
mug(15.6, 7.0, 1.0675, (0.08, 0.2, 0.22), 1)
book(15.75, 7.9, 1.0675, (0.15, 0.21, 0.014), (0.62, 0.30, 0.16), 0.4)


# round side table between reading chairs
def rtable(r=0.24, h=0.5, m="walnut"):
    cyl("rt", (0, 0, h), r, 0.022, m, seg=44, bev=0.004)
    cyl("rc", (0, 0, h / 2), 0.018, h, "black", seg=16)
    cyl("rf", (0, 0, 0.008), r * 0.72, 0.014, "black", seg=36, bev=0.003)


group(rtable, (13.85, 9.2, 0))
book(13.82, 9.2, 0.511, (0.16, 0.22, 0.02), (0.10, 0.20, 0.23), 0.5)
# --- lounge
box("rug", (2.75, 2.75, 0.008), (3.3, 2.9, 0.016), "rug", bev=0.006)
group(rtable, (2.75, 2.75, 0), r=0.50, h=0.36)
group(rtable, (3.35, 2.25, 0), r=0.29, h=0.46, m="marble")
book(2.65, 2.85, 0.371, (0.23, 0.30, 0.025), (0.62, 0.30, 0.16), 0.3)
book(2.65, 2.85, 0.396, (0.20, 0.26, 0.02), (0.70, 0.66, 0.56), 0.15)
mug(3.35, 2.3, 0.471, (0.75, 0.74, 0.71), 1)
S.tag = "vc"
lathe(
    "vase",
    (2.95, 2.6, 0.371),
    [(0, 0), (0.05, 0), (0.075, 0.07), (0.05, 0.17), (0.028, 0.21), (0.032, 0.225), (0.026, 0.225), (0, 0.1)],
    "paint",
    seg=28,
    col=(0.08, 0.2, 0.22),
)
tuft(2.95, 2.6, 0.58, 0.32, 24, (0.10, 0.16, 0.06))
S.tag = "lm"
# floor lamp
cyl("flb", (0.75, 1.15, 0.012), 0.15, 0.022, "black", seg=36, bev=0.004)
tube("fls", [(0.75, 1.15, 0.02), (0.75, 1.15, 1.45)], 0.011, "black", seg=12)
lathe("flsh", (0.75, 1.15, 1.42), [(0.21, 0), (0.17, 0.30)], "shade", seg=40)
LAY["lights"].append(dict(p=[0.75, 1.15, 1.56], globe=0.05, w=0.7))
# drum pendant above lounge
S.grp = "ceil"
lathe("drum", (2.75, 2.75, 2.35), [(0.42, 0), (0.42, 0.26)], "shade", seg=56)
cyl("drumd", (2.75, 2.75, 2.36), 0.41, 0.004, "shade", seg=48)
tube("drw", [(2.75, 2.75, 2.55), (2.75, 2.75, H)], 0.0035, "black", seg=5)
LAY["lights"].append(dict(p=[2.75, 2.75, 2.45], globe=0.09, w=1.6))
S.grp = "furn"
# framed art on west wall
arts = [(2.05, 1.62, 0.70, 0.95), (2.95, 1.62, 0.70, 0.95), (3.85, 1.62, 0.70, 0.95)]
LAY["art"] = []
for i, (y, z, w, h) in enumerate(arts):
    box("artf", (0.018, y, z), (0.03, w, h), "oak", bev=0.004, rot=1)
    LAY["art"].append(dict(p=[0.0345, y, z], s=[w - 0.05, h - 0.05]))
# bins, coat stand, clock
for x, y in ((6.45, 5.2), (15.4, 5.2)):
    lathe("bin", (x, y, 0), [(0, 0.004), (0.12, 0), (0.15, 0.34), (0.146, 0.34), (0.118, 0.01), (0, 0.012)], "black", seg=26)
cyl("clk", (9.9, DD - 0.03, 2.72), 0.17, 0.035, "black", seg=48, axis="Y", bev=0.005, grp="furn")
cyl("clf", (9.9, DD - 0.0485, 2.72), 0.158, 0.002, "white", seg=48, axis="Y")
# coat rail
box("crr", (5.9, 10.99, 1.75), (0.6, 0.02, 0.09), "oak", bev=0.004) if False else None


# imported pieces (Khronos sample models)
def imp(path, loc, rz, scale, prefix):
    before = set(D.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in D.objects if o not in before]
    roots = [o for o in new if o.parent is None]
    X = Matrix.Translation(loc) @ Matrix.Rotation(rz, 4, "Z") @ Matrix.Scale(scale, 4)
    ms = []
    for r in roots:
        r.matrix_world = X @ r.matrix_world
    C.view_layer.update()
    for o in new:
        if o.type != "MESH":
            continue
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
        o["grp"] = "furn"
        o["tag"] = "lm"
        o["imp"] = prefix
        if o.data.uv_layers:
            o.data.uv_layers[0].name = "UVMap"
        ms.append(o)
        if prefix != "sofa":
            o["tag"] = "vc"
            if len(o.data.polygons) > 3000:
                q = o.modifiers.new("d", "DECIMATE")
                q.ratio = 0.4 if prefix == "sheen" else 0.55
    for o in new:
        if o.type != "MESH":
            D.objects.remove(o)
    return ms


K = KHRONOS + "%s/%s.glb"


def dims(ms):
    P = [o.matrix_world @ Vector(c) for o in ms for c in o.bound_box]
    return [round(min(p[i] for p in P), 2) for i in range(3)], [round(max(p[i] for p in P), 2) for i in range(3)]


s = imp(K % (("GlamVelvetSofa",) * 2), (0.95, 2.75, 0), math.pi / 2, 1, "sofa")
print("sofa", dims(s), [(o.name, len(o.data.polygons), [m.name for m in o.data.materials]) for o in s])
IM = s[:]
for i, (x, y, rz) in enumerate(
    ((4.55, 3.45, -math.pi / 2 + 0.35), (4.55, 2.0, -math.pi / 2 - 0.3), (12.95, 9.35, 0.35), (14.75, 9.35, -0.35))
):
    s = imp(K % (("SheenChair",) * 2), (x, y, 0), rz, 1, "sheen")
    IM += s
    if i == 0:
        print("sheen", dims(s), [(o.name, len(o.data.polygons), [m.name for m in o.data.materials]) for o in s])
s = imp(K % (("DiffuseTransmissionPlant",) * 2), (8.8, 8.75, 0.915), 0.4, 1, "pplant")
for o in s[:]:
    if o.name.startswith(("firefly", "dirt")):
        s.remove(o)
        D.objects.remove(o)
cyl("soil", (8.72, 8.82, 1.175), 0.15, 0.004, "soil", seg=24, tag="vc")
print("plant", dims(s), [(o.name, len(o.data.polygons), [m.name for m in o.data.materials]) for o in s])
IM += s
S.objs += IM
import lab  # noqa: E402
import lobby  # noqa: E402

lab.build(LAY, H, frame)
lobby.build(LAY, H, fig, monstera, snake)
json.dump(LAY, open(BUILD + "layout.json", "w"))
json.dump(M, open(BUILD + "mats.json", "w"))
bpy.ops.wm.save_as_mainfile(filepath=BUILD + "office.blend")
dg = C.evaluated_depsgraph_get()
print(
    "objs",
    len(S.objs),
    "tris",
    sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in S.objs),
    "lm",
    sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in S.objs if o["tag"] == "lm"),
)
