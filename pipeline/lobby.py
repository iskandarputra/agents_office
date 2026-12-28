"""The lobby behind the office's door: a small lift hall with a bench, coats and plants, north of the lab.
model.py builds it after the lab. The two lift doors, the glass door and the name on the wall belong to the page (entrance.js)."""

from lib import *
from lab import P, K, INK, DARK, LIGHT

X0, X1, Y0, Y1, CEIL = 18.1, 21.3, 4.9, 8.0, 2.95
DOOR = (4.92, 5.96, 2.16)  # the way into the office: from y, to y, height
LIFT = (18.45, 19.45, 2.12)  # opening in the north wall: from x, to x, height
CAB = (18.3, 19.6, 8.1, 9.4, 2.35)  # inside of the lift: x, x, y, y, height


def coat(x, y, z, col, wide=0.23, long=0.86, seed=1):
    """A coat on a hook, its back to the wall on the south side."""
    n, V, F = 26, [], []
    rows = [(0.0, 0.16, 0.20), (0.03, 0.42, 0.42), (0.09, 0.86, 0.62), (0.22, 0.92, 0.8), (0.5, 0.96, 0.95), (0.8, 1.06, 1.1), (1.0, 1.12, 1.15)]
    for t, w, d in rows:
        for i in range(n):
            a = 2 * math.pi * i / n
            fold = 1 + 0.16 * t * math.sin(a * 6 + seed) + 0.07 * t * math.sin(a * 11 + seed * 2)
            V.append((x + math.cos(a) * wide * w * fold, y + 0.075 + math.sin(a) * 0.068 * d * fold, z - long * t))
    for j in range(len(rows) - 1):
        for i in range(n):
            a, b = j * n + i, j * n + (i + 1) % n
            F.append((a, a + n, b + n, b))
    fromverts("coat", V, F, "paint", smooth=True, col=col, tag="vc")
    for s in (-1, 1):
        p = [(x + s * wide * 0.8, y + 0.08, z - 0.09), (x + s * wide * 1.02, y + 0.09, z - 0.3), (x + s * wide * 1.0, y + 0.11, z - 0.62)]
        tube("sleeve", p, 0.046, "paint", seg=12, col=tuple(c * 0.92 for c in col), tag="vc")
    for i in range(4):
        K((x + 0.012, y + 0.152, z - 0.24 - i * 0.13), 0.009, 0.006, INK, "Y", seg=10)


def build(LAY, H, fig, monstera, snake):
    TOP = CEIL + 0.12  # over the slats the ceiling is a little higher and hides a lamp
    def flat(name, a, b, c, d, m, **k):
        return fromverts(name, [a, b, c, d], [(0, 1, 2, 3)], m, **k)

    S.grp, S.tag = "arch", "lm"
    ym, xm = (Y0 + Y1) / 2, (X0 + X1) / 2
    # floor, with a mat let into it, and one more on the office's side of the door
    flat("ofl", (18.0, Y0, 0.002), (X1, Y0, 0.002), (X1, Y1, 0.002), (18.0, Y1, 0.002), "floor")
    box("omat", (18.95, 6.3, 0.006), (1.15, 2.3, 0.012), "carpet", bev=0.003, seg=1)
    box("omat", (17.42, 5.44, 0.006), (0.86, 1.0, 0.012), "carpet", bev=0.003, seg=1)
    # walls
    flat("owS", (X1, Y0, 0), (18.0, Y0, 0), (18.0, Y0, TOP), (X1, Y0, TOP), "wall")
    flat("owE", (X1, Y1, 0), (X1, Y0, 0), (X1, Y0, TOP), (X1, Y1, TOP), "felt")
    a, b, h = DOOR
    flat("owW", (X0, b, 0), (X0, Y1, 0), (X0, Y1, CEIL), (X0, b, CEIL), "wall")
    flat("owW", (X0, Y0, h), (X0, b, h), (X0, b, CEIL), (X0, Y0, CEIL), "wall")
    # the sides and top of the doorway
    flat("owD", (18.0, a, 0), (X0, a, 0), (X0, a, h), (18.0, a, h), "black")
    flat("owD", (X0, b, 0), (18.0, b, 0), (18.0, b, h), (X0, b, h), "black")
    flat("owD", (18.0, a, h), (X0, a, h), (X0, b, h), (18.0, b, h), "black")
    a, b, h = LIFT
    flat("owN", (X0, Y1, 0), (a, Y1, 0), (a, Y1, CEIL), (X0, Y1, CEIL), "accent")
    flat("owN", (b, Y1, 0), (X1, Y1, 0), (X1, Y1, TOP), (b, Y1, TOP), "accent")
    flat("owN", (a, Y1, h), (b, Y1, h), (b, Y1, CEIL), (a, Y1, CEIL), "accent")
    for c, s in (
        ((xm, Y0 + 0.008, 0.05), (X1 - X0, 0.016, 0.1)),
        (((b + X1) / 2 + 0.03, Y1 - 0.008, 0.05), (X1 - b - 0.06, 0.016, 0.1)),
        ((X0 + 0.008, (DOOR[1] + Y1) / 2 + 0.03, 0.05), (0.016, Y1 - DOOR[1] - 0.06, 0.1)),
    ):
        box("osk", c, s, "blackmatte", bev=0.003, seg=1)
    # the lift: steel frame, threshold, cabin with a rail, call button
    for x in (a - 0.03, b + 0.03):
        box("olf", (x, Y1 - 0.01, h / 2), (0.07, 0.05, h), "steel", bev=0.004, seg=1)
    box("olf", ((a + b) / 2, Y1 - 0.01, h + 0.035), (b - a + 0.13, 0.05, 0.07), "steel", bev=0.004, seg=1)
    box("olt", ((a + b) / 2, Y1 + 0.05, 0.003), (b - a, 0.14, 0.008), "steel", bev=0, seg=1)
    p, q, u, v, t = CAB
    flat("ocf", (p, u, 0.004), (q, u, 0.004), (q, v, 0.004), (p, v, 0.004), "carpet2")
    flat("ocN", (p, v, 0), (q, v, 0), (q, v, t), (p, v, t), "oak")
    flat("ocW", (p, u, 0), (p, v, 0), (p, v, t), (p, u, t), "white")
    flat("ocE", (q, v, 0), (q, u, 0), (q, u, t), (q, v, t), "white")
    flat("ocS", (a, u, 0), (p, u, 0), (p, u, t), (a, u, t), "steel")
    flat("ocS", (q, u, 0), (b, u, 0), (b, u, t), (q, u, t), "steel")
    flat("ocS", (b, u, h), (a, u, h), (a, u, t), (b, u, t), "steel")
    flat("occ", (p, v, t), (q, v, t), (q, u, t), (p, u, t), "white")
    tube("ocr", [(p + 0.1, v - 0.05, 0.95), (q - 0.1, v - 0.05, 0.95)], 0.016, "steel", seg=12)
    box("ocg", ((p + q) / 2, (u + v) / 2, t - 0.006), (0.7, 0.7, 0.008), "glow", bev=0)
    LAY["lights"].append(dict(p=[(p + q) / 2, (u + v) / 2, t - 0.02], s=[0.7, 0.7], w=1.0))
    box("ocb", (b + 0.22, Y1 - 0.007, 1.12), (0.085, 0.014, 0.2), "steel", bev=0.003, seg=1)
    # east wall: upright oak slats behind the name, lit from above
    n = 38
    for i in range(n):
        box("osl", (X1 - 0.022, Y0 + (i + 0.5) * (Y1 - Y0) / n, CEIL / 2), (0.03, 0.045, CEIL), "oak", bev=0.002, seg=1, rot=1)
    S.grp = "ceil"
    flat("ocl", (X0, Y1, CEIL), (X1 - 0.24, Y1, CEIL), (X1 - 0.24, Y0, CEIL), (X0, Y0, CEIL), "white")
    flat("ocl", (X1 - 0.24, Y1, TOP), (X1, Y1, TOP), (X1, Y0, TOP), (X1 - 0.24, Y0, TOP), "white")
    flat("ocl", (X1 - 0.24, Y1, CEIL), (X1 - 0.24, Y1, TOP), (X1 - 0.24, Y0, TOP), (X1 - 0.24, Y0, CEIL), "white")
    box("ocv", (X1 - 0.13, ym, CEIL + 0.1), (0.03, Y1 - Y0 - 0.1, 0.01), "glow", bev=0)
    LAY["lights"].append(dict(p=[X1 - 0.12, ym, CEIL + 0.08], s=[0.05, Y1 - Y0 - 0.1], w=0.75))
    for x, y in ((18.95, 5.6), (18.95, 7.2), (20.2, 6.4)):
        cyl("odl", (x, y, CEIL - 0.006), 0.115, 0.014, "white", seg=32, bev=0.002)
        cyl("odg", (x, y, CEIL - 0.0145), 0.095, 0.003, "glow", seg=28)
        LAY["lights"].append(dict(p=[x, y, CEIL - 0.03], s=[0.17, 0.17], w=5.0))
    # ---- furniture: a bench under the name
    S.grp, S.tag = "furn", "lm"
    bx, by, L = X1 - 0.29, 6.35, 1.75
    box("obn", (bx, by, 0.40), (0.42, L, 0.05), "walnut", bev=0.006)
    for y in (by - L / 2 + 0.16, by + L / 2 - 0.16):
        box("obl", (bx, y, 0.19), (0.36, 0.035, 0.376), "black", bev=0.004, seg=1)
    pad("obc", (bx, by - 0.22, 0.455), (0.40, 1.2, 0.07), "feltL", r=0.028)
    pad("obp", (bx + 0.1, by - 0.62, 0.63), (0.13, 0.36, 0.30), "paint", r=0.055, col=(0.62, 0.22, 0.09), tag="vc", rz=0.12)
    # a bag that somebody left on the end of it
    pad("bag", (bx - 0.02, by + 0.66, 0.565), (0.16, 0.34, 0.27), "paint", r=0.05, col=(0.05, 0.10, 0.13), tag="vc", rz=0.2)
    tube("bagh", [(bx - 0.03, by + 0.58, 0.69), (bx - 0.03, by + 0.6, 0.79), (bx - 0.02, by + 0.70, 0.79), (bx - 0.02, by + 0.74, 0.69)], 0.008, "paint", seg=8, col=(0.03, 0.05, 0.06), tag="vc")
    # south wall: a shelf with hooks, coats, hats, shoes below
    box("osh", (20.0, Y0 + 0.13, 1.82), (1.5, 0.25, 0.03), "walnut", bev=0.004)
    box("orl", (20.0, Y0 + 0.012, 1.68), (1.5, 0.022, 0.09), "walnut", bev=0.004)
    for i in range(6):
        x = 19.38 + i * 0.25
        K((x, Y0 + 0.045, 1.675), 0.008, 0.06, INK, "Y")
        K((x, Y0 + 0.078, 1.675), 0.014, 0.012, INK, "Y")
    coat(19.42, Y0 + 0.02, 1.66, (0.42, 0.30, 0.16), seed=1)
    coat(19.92, Y0 + 0.02, 1.66, (0.045, 0.07, 0.12), long=0.98, seed=4)
    coat(20.40, Y0 + 0.02, 1.66, (0.16, 0.22, 0.17), wide=0.21, long=0.74, seed=7)
    lathe("hat", (19.6, Y0 + 0.13, 1.836), [(0.0, 0.0), (0.15, 0.0), (0.152, 0.008), (0.095, 0.014), (0.088, 0.09), (0.06, 0.112), (0, 0.105)], "paint", col=(0.50, 0.38, 0.24), tag="vc")
    pad("scarf", (20.35, Y0 + 0.13, 1.875), (0.3, 0.19, 0.075), "paint", r=0.034, col=(0.55, 0.13, 0.07), tag="vc")
    K((20.93, Y0 + 0.19, 0.26), 0.11, 0.52, DARK, seg=28)
    for i, (dx, dy, c) in enumerate(((0.03, 0.02, (0.05, 0.12, 0.2)), (-0.04, -0.01, (0.5, 0.09, 0.05)), (0.0, -0.05, (0.03, 0.03, 0.035)))):
        tube("umb", [(20.93 + dx * 0.4, Y0 + 0.19 + dy * 0.4, 0.05), (20.93 + dx * 1.6, Y0 + 0.19 + dy * 1.6, 0.74)], 0.021, "paint", seg=10, col=c, tag="vc")
        tube("umh", [(20.93 + dx * 1.6, Y0 + 0.19 + dy * 1.6, 0.73), (20.93 + dx * 1.9, Y0 + 0.19 + dy * 1.9, 0.86)], 0.011, "paint", seg=8, col=(0.25, 0.13, 0.06), tag="vc")
    # west wall: a low shelf with parcels
    box("opl", (X0 + 0.17, 7.25, 0.46), (0.3, 0.95, 0.03), "walnut", bev=0.004)
    box("opl", (X0 + 0.17, 7.25, 0.12), (0.3, 0.95, 0.03), "walnut", bev=0.004)
    for y in (6.79, 7.71):
        box("opl", (X0 + 0.17, y, 0.235), (0.3, 0.03, 0.47), "walnut", bev=0.004)
    CARD = (0.42, 0.28, 0.15)
    for x, y, z, s in ((0.17, 7.0, 0.255, (0.23, 0.3, 0.24)), (0.16, 7.42, 0.215, (0.22, 0.36, 0.16)), (0.17, 7.45, 0.56, (0.2, 0.3, 0.17))):
        P((X0 + x, y, z), s, CARD, bev=0.004)
        P((X0 + x, y, z), (s[0] + 0.002, 0.045, s[2] + 0.002), (0.55, 0.42, 0.26), bev=0)
        P((X0 + x + s[0] / 2 + 0.001, y + 0.08, z + 0.02), (0.002, 0.08, 0.055), LIGHT, bev=0)
    # plants, also one next to the door in the office
    group(fig, (20.75, 7.5, 0), 0.8, h=2.2, n=110)
    group(monstera, (19.93, 7.66, 0), 0.4, h=0.62, n=16, pot=(0.62, 0.6, 0.56))
    lathe("opt", (17.74, 4.42, 0), [(0, 0), (0.13, 0), (0.155, 0.02), (0.17, 0.42), (0.16, 0.425), (0.15, 0.38), (0, 0.38)], "paint", col=(0.055, 0.06, 0.062), seg=32, tag="vc")
    cyl("ops", (17.74, 4.42, 0.382), 0.15, 0.004, "soil", seg=24, tag="vc")
    snake(17.74, 4.42, 0.38, 0.95, 15, 0.11)
