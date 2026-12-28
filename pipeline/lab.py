"""The electronics lab: a glass-fronted room east of the office with its own windows.
model.py builds it last, so that nothing before it moves. Displays are drawn by the page, at the places in LAY["lab"]."""

from lib import *

X0, X1, Y1, CEIL = 18.0, 22.9, 4.75, 3.1  # the office's east wall, the lab's east wall, its north wall, its ceiling
DOOR = (1.9, 2.94)  # opening in the glass, along y
BENCH = dict(x=19.95, y=4.375, w=2.6, d=0.75, h=0.92)  # against the north wall. site/js/robot/gear.js has the same numbers
TABLE = dict(x=20.3, y=1.75, w=1.7, d=0.8, h=0.92)  # for measuring, in the middle
SIDE = dict(x=22.54, y=2.1, w=2.8, d=0.7, h=0.90)  # along the east wall
HOOD = dict(x=22.2, y=4.33, w=1.25, d=0.82)

GREY, LIGHT, DARK, INK = (0.42, 0.43, 0.43), (0.66, 0.67, 0.66), (0.035, 0.037, 0.04), (0.012, 0.013, 0.014)
NAVY, GREEN, BLUEPCB, GOLD = (0.05, 0.13, 0.22), (0.012, 0.13, 0.055), (0.012, 0.055, 0.16), (0.55, 0.36, 0.09)
RED, YELLOW, ORANGE, SILVER = (0.45, 0.035, 0.025), (0.70, 0.36, 0.03), (0.72, 0.17, 0.03), (0.5, 0.51, 0.52)


def P(c, s, col, bev=0.003, m="paint", **k):
    """A small painted box: centre, size, colour."""
    return box("lp", c, s, m, bev=bev, seg=1, col=col, tag="vc", **k)


def K(c, r, h, col, axis="Z", m="paint", seg=16, **k):
    return cyl("lk", c, r, h, m, seg=seg, axis=axis, col=col, tag="vc", **k)


def wire(pts, r, col, n=6, seg=6):
    """A cable through some points, rounded."""
    q = [Vector(p) for p in pts]
    out = []
    for i in range(len(q) - 1):
        a, b, c, d = q[max(i - 1, 0)], q[i], q[i + 1], q[min(i + 2, len(q) - 1)]
        for j in range(n):
            t = j / n
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    out.append(q[-1])
    return tube("lw", out, r, "paint", seg=seg, col=col, tag="vc")


def pcb(x, y, z, w, d, rz=0, col=GREEN):
    c, s = math.cos(rz), math.sin(rz)

    def put(a, b, h, size, k, m="paint"):
        P((x + a * c - b * s, y + a * s + b * c, z + h), size, k, bev=0, rz=rz, m=m)

    put(0, 0, 0, (w, d, 0.0016), col, "gloss")
    put(-0.05 * w, 0, 0.0025, (w * 0.2, w * 0.2, 0.003), INK)
    put(0.22 * w, 0.2 * d, 0.0025, (w * 0.1, w * 0.08, 0.003), INK)
    put(0.26 * w, -0.16 * d, 0.0025, (w * 0.08, w * 0.12, 0.003), INK)
    for e in (-1, 1):
        put(0, e * 0.44 * d, 0.005, (w * 0.7, 0.005, 0.008), INK)
        put(0, e * 0.44 * d, 0.0098, (w * 0.68, 0.002, 0.0014), GOLD)
    put(-0.45 * w, 0, 0.004, (0.013, 0.011, 0.007), SILVER)
    for i in range(7):
        put(-0.3 * w + i * w * 0.095, 0.3 * d - (i % 3) * 0.006, 0.0018, (0.003, 0.002, 0.002), SILVER if i % 2 else GOLD)


def knobs(x, y, z, n, dx, r=0.009, cols=1, dz=0.045, col=LIGHT):
    for i in range(n):
        K((x + (i % cols) * dx, y, z - (i // cols) * dz), r, 0.016, col, "Y")


def build(LAY, H, frame):
    show = []

    def display(id, p, s, n=(0, -1, 0), tilt=0):
        show.append(dict(id=id, p=[round(v, 4) for v in p], s=list(s), n=list(n), tilt=tilt))

    def flat(name, a, b, c, d, m, **k):
        return fromverts(name, [a, b, c, d], [(0, 1, 2, 3)], m, **k)

    # ---- shell
    S.grp, S.tag = "arch", "lm"
    W = X1 - X0
    flat("lfl", (X0, 0, 0.002), (X1, 0, 0.002), (X1, Y1, 0.002), (X0, Y1, 0.002), "epoxy")
    flat("lwN", (X0, Y1, 0), (X1, Y1, 0), (X1, Y1, H), (X0, Y1, H), "wall")
    flat("lwE", (X1, Y1, 0), (X1, 0, 0), (X1, 0, H), (X1, Y1, H), "wall")
    box("lpost", (X0, Y1 + 0.06, H / 2), (0.05, 0.12, H), "accent", bev=0.002, seg=1)
    box("lskN", ((X0 + X1) / 2, Y1 - 0.008, 0.05), (W, 0.016, 0.1), "blackmatte", bev=0.003, seg=1)
    box("lskE", (X1 - 0.008, Y1 / 2, 0.05), (0.016, Y1, 0.1), "blackmatte", bev=0.003, seg=1)
    # windows, like the office's
    for i in range(1, 4):
        box("lmul", (min(X0 + i * W / 3, X1 - 0.03), 0, H / 2), (0.06, 0.15, H), "black", bev=0.005, seg=1)
    for z, h in ((0.05, 0.1), (2.78, 0.06), (H - 0.05, 0.1)):
        box("ltr", ((X0 + X1) / 2, 0, z), (W, 0.13, h), "black", bev=0.005, seg=1)
    box("lsill", ((X0 + X1) / 2, 0.2, 0.06), (W - 0.08, 0.26, 0.12), "white", bev=0.006)
    for i in range(9):
        box("lgr", (X0 + (i + 0.5) * W / 9, 0.2, 0.122), (W / 9 - 0.03, 0.18, 0.004), "blackmatte", bev=0)
    # glass to the office, with a sliding door that stands open
    frame((X0, 0.1, 0), (X0, DOOR[0], 0), n=2)
    frame((X0, DOOR[1], 0), (X0, Y1, 0), n=2)
    mid, wide = (DOOR[0] + DOOR[1]) / 2, DOOR[1] - DOOR[0]
    box("lhd", (X0, mid, 2.72), (0.05, wide, 0.06), "black", bev=0.003, seg=1)
    box("lbk", (X0, mid, 3.175), (0.1, wide + 0.1, 0.85), "wall", bev=0.002, seg=1, grp="ceil")
    box("lrail", (X0 + 0.06, DOOR[1] + 0.02, 2.745), (0.05, wide * 2, 0.05), "black", bev=0.004, seg=1)
    leaf = DOOR[1] + 0.02 + wide / 2
    for z, h in ((0.07, 0.1), (2.66, 0.08)):
        box("lsl", (X0 + 0.065, leaf, z), (0.034, wide, h), "black", bev=0.003, seg=1)
    for e in (-1, 1):
        box("lsl", (X0 + 0.065, leaf + e * (wide / 2 - 0.022), 1.36), (0.034, 0.044, 2.6), "black", bev=0.003, seg=1)
    tube("lhn", [(X0 + 0.105, leaf - wide / 2 + 0.07, 0.85), (X0 + 0.105, leaf - wide / 2 + 0.07, 1.35)], 0.011, "steel", seg=10)
    q = math.pi / 2
    LAY["glass"] += [
        dict(p=[X0, (0.1 + DOOR[0]) / 2, 1.375], s=[DOOR[0] - 0.1, 2.65], rz=q, band=1),
        dict(p=[X0, (DOOR[1] + Y1) / 2, 1.375], s=[Y1 - DOOR[1], 2.65], rz=q, band=1),
        dict(p=[X0 + 0.065, leaf, 1.36], s=[wide - 0.08, 2.5], rz=q, band=0),
    ]
    # a lighter ceiling with flat lamps, and the extraction pipe above the bench
    S.grp = "ceil"
    flat("lcl", (X0, Y1, CEIL), (X1, Y1, CEIL), (X1, 0.12, CEIL), (X0, 0.12, CEIL), "white")
    flat("lce", (X0, 0.12, CEIL), (X1, 0.12, CEIL), (X1, 0.12, H), (X0, 0.12, H), "white")
    for i in range(1, 8):
        box("lcj", (X0 + i * W / 8, Y1 / 2, CEIL - 0.001), (0.008, Y1, 0.003), "blackmatte", bev=0)
    for i in range(1, 8):
        box("lcj", ((X0 + X1) / 2, i * Y1 / 8, CEIL - 0.001), (W, 0.008, 0.003), "blackmatte", bev=0)
    for x in (X0 + W * 0.3125, X0 + W * 0.6875):
        for y in (Y1 * 0.1875, Y1 * 0.5625):
            box("lpf", (x, y, CEIL - 0.008), (1.22, 0.32, 0.016), "white", bev=0.002, seg=1)
            box("lpg", (x, y, CEIL - 0.0175), (1.17, 0.27, 0.003), "glow", bev=0)
            LAY["lights"].append(dict(p=[x, y, CEIL - 0.03], s=[1.17, 0.27], w=1.5, cool=1))

    # ---- north bench
    S.grp = "furn"
    bx, by, bw, bd, bh = (BENCH[k] for k in "xywdh")

    def at(x, z, y=0):
        """From the front of the bench: to the right, towards you, height above the worktop."""
        return (bx + x, by - z, bh + y)

    def counter(cx, cy, w, d, h, rz=0):
        X = Matrix.Translation((cx, cy, 0)) @ Matrix.Rotation(rz, 4, "Z")
        n = len(S.objs)
        box("lct", (0, 0, h - 0.018), (w, d, 0.036), "labtop", bev=0.004)
        for a in (-1, 1):
            for b in (-1, 1):
                box("lcg", (a * (w / 2 - 0.05), b * (d / 2 - 0.06), (h - 0.036) / 2), (0.045, 0.045, h - 0.036), "blackmatte", bev=0.004, seg=1)
            box("lcr", (a * (w / 2 - 0.05), 0, h - 0.07), (0.035, d - 0.12, 0.05), "blackmatte", bev=0.003, seg=1)
        box("lcb", (0, d / 2 - 0.06, 0.16), (w - 0.1, 0.03, 0.03), "blackmatte", bev=0.003, seg=1)
        for o in S.objs[n:]:
            o.matrix_world = X @ o.matrix_world

    counter(bx, by, bw, bd, bh)
    box("lmat", at(-0.05, 0.10, 0.0015), (1.5, 0.50, 0.003), "esd", bev=0)
    for e in (-1, 0, 1):  # posts, instrument shelf, top shelf
        box("lbp", (bx + e * (bw / 2 - 0.05), Y1 - 0.045, 1.52), (0.04, 0.04, 1.2), "blackmatte", bev=0.003, seg=1)
    box("lbb", (bx, Y1 - 0.012, 1.12), (bw - 0.1, 0.012, 0.34), "felt", bev=0)
    SH = 1.335
    box("lsh", (bx, Y1 - 0.17, SH - 0.012), (bw - 0.02, 0.32, 0.024), "labtop", bev=0.003, seg=1)
    box("lsh", (bx, Y1 - 0.14, 1.82), (bw - 0.02, 0.26, 0.024), "labtop", bev=0.003, seg=1)
    box("lled", (bx, Y1 - 0.28, SH - 0.029), (bw - 0.3, 0.022, 0.008), "glow", bev=0)
    LAY["lights"].append(dict(p=[bx, Y1 - 0.28, SH - 0.04], s=[bw - 0.3, 0.03], w=0.32, cool=1))
    # sockets along the back
    P((bx, Y1 - 0.03, 1.02), (1.9, 0.03, 0.07), GREY)
    for i in range(9):
        P((bx - 0.84 + i * 0.21, Y1 - 0.0465, 1.02), (0.05, 0.003, 0.05), INK, bev=0)
    f = Y1 - 0.29  # the fronts of the instruments

    def case(x, w, h, col=LIGHT, face=DARK, deep=0.24, y=None, z=SH):
        yy = (f if y is None else y) + deep / 2
        P((x, yy, z + 0.012 + h / 2), (w, deep, h), col, bev=0.006)
        P((x, yy - deep / 2 - 0.003, z + 0.012 + h / 2), (w - 0.014, 0.006, h - 0.014), face, bev=0.002)
        for a in (-1, 1):
            P((x + a * w * 0.4, yy, z + 0.006), (0.03, deep * 0.8, 0.012), INK, bev=0)

    # oscilloscope
    x = bx - 1.03
    case(x, 0.40, 0.23)
    display("scope", (x - 0.055, f - 0.0068, SH + 0.139), (0.245, 0.153))
    knobs(x + 0.108, f - 0.013, SH + 0.215, 8, 0.044, 0.0105, 2, 0.044)
    for i in range(4):
        K((x - 0.135 + i * 0.052, f - 0.014, SH + 0.036), 0.0085, 0.024, SILVER, "Y")
    # signal generator
    x = bx - 0.62
    case(x, 0.30, 0.13)
    display("gen", (x - 0.06, f - 0.0068, SH + 0.085), (0.135, 0.076))
    K((x + 0.10, f - 0.016, SH + 0.095), 0.022, 0.022, LIGHT, "Y", seg=24)
    for i in range(6):
        P((x + 0.035 + (i % 3) * 0.022, f - 0.009, SH + 0.06 - (i // 3) * 0.022), (0.015, 0.006, 0.013), GREY, bev=0)
    for i in range(2):
        K((x + 0.085 + i * 0.034, f - 0.014, SH + 0.036), 0.0085, 0.024, SILVER, "Y")
    # a bench multimeter on top of it
    case(x, 0.26, 0.09, col=GREY, z=SH + 0.142)
    display("dmm", (x - 0.03, f - 0.0068, SH + 0.202), (0.15, 0.05))
    K((x + 0.085, f - 0.012, SH + 0.198), 0.016, 0.014, LIGHT, "Y", seg=20)
    # power supply with two outputs
    x = bx - 0.25
    case(x, 0.25, 0.19, col=DARK, face=GREY)
    display("psu", (x, f - 0.0068, SH + 0.15), (0.20, 0.062))
    for i in range(4):
        K((x - 0.078 + i * 0.052, f - 0.014, SH + 0.088), 0.013, 0.018, INK, "Y", seg=18)
        K((x - 0.078 + i * 0.052, f - 0.014, SH + 0.042), 0.0075, 0.022, RED if i % 2 == 0 else INK, "Y")
    # spectrum analyser
    x = bx + 0.13
    case(x, 0.34, 0.2, col=GREY)
    display("spec", (x - 0.045, f - 0.0068, SH + 0.118), (0.215, 0.14))
    knobs(x + 0.105, f - 0.012, SH + 0.18, 6, 0.036, 0.009, 2, 0.04)
    # drawers with parts
    x = bx + 0.82
    P((x, Y1 - 0.13, SH + 0.15), (0.84, 0.2, 0.3), NAVY, bev=0.004)
    for i in range(9):
        for j in range(5):
            c = (0.50, 0.55, 0.56) if (i * 3 + j) % 4 else (0.62, 0.50, 0.28)
            P((x - 0.368 + i * 0.092, Y1 - 0.234, SH + 0.036 + j * 0.057), (0.084, 0.014, 0.050), c, bev=0.002)
            P((x - 0.368 + i * 0.092, Y1 - 0.244, SH + 0.026 + j * 0.057), (0.026, 0.01, 0.008), LIGHT, bev=0)
    # top shelf: part boxes, reels of tape
    cols = [NAVY, (0.36, 0.05, 0.04), GREY, (0.5, 0.30, 0.05), (0.08, 0.2, 0.2), LIGHT]
    for i in range(8):
        P((bx - 1.15 + i * 0.155, Y1 - 0.14, 1.832 + 0.055), (0.14, 0.21, 0.11), cols[(i * 5 + 1) % 6], bev=0.005)
        P((bx - 1.15 + i * 0.155, Y1 - 0.2465, 1.832 + 0.05), (0.07, 0.002, 0.035), (0.72, 0.72, 0.70), bev=0)
    for i in range(13):
        col = [(0.08, 0.16, 0.30), INK, LIGHT, (0.30, 0.08, 0.06)][(i * 7) % 4]
        K((bx + 0.22 + i * 0.07, Y1 - 0.13, 1.832 + 0.09), 0.089, 0.012, col, "X", seg=28)
        K((bx + 0.22 + i * 0.07 + 0.007, Y1 - 0.13, 1.832 + 0.09), 0.03, 0.004, GREY, "X", seg=18)
    # soldering station; the iron itself belongs to the page
    P(at(0.60, -0.16, 0.055), (0.15, 0.15, 0.105), NAVY, bev=0.008)
    display("iron", at(0.585, -0.084, 0.068), (0.075, 0.034))
    K(at(0.648, -0.078, 0.066), 0.013, 0.016, INK, "Y", seg=18)
    K(at(0.60, 0.08, 0.008), 0.048, 0.013, INK, seg=26)
    wire([at(0.60, 0.08, 0.02), at(0.60, 0.055, 0.06), at(0.60, 0.022, 0.095)], 0.016, SILVER, 5, 12)
    lathe("lsp", at(0.72, 0.07, 0.002), [(0, 0), (0.03, 0), (0.034, 0.014), (0.03, 0.02), (0, 0.02)], "paint", seg=22, col=YELLOW, tag="vc")
    wire([at(0.56, -0.09, 0.03), at(0.47, 0.0, 0.012), at(0.36, 0.06, 0.007), at(0.2, 0.16, 0.006)], 0.0036, INK)
    # hot air for rework
    P(at(0.92, -0.13, 0.075), (0.2, 0.2, 0.145), GREY, bev=0.01)
    display("air", at(0.895, -0.0285, 0.105), (0.09, 0.04))
    knobs(bx + 0.875, by - (-0.022), bh + 0.05, 3, 0.045, 0.013, 3, col=INK)
    P(at(1.10, 0.0, 0.05), (0.03, 0.09, 0.1), INK, bev=0.004)
    wire([at(1.10, 0.05, 0.10), at(1.10, 0.0, 0.14), at(1.10, -0.06, 0.18)], 0.017, INK, 5, 14)
    wire([at(1.10, 0.06, 0.09), at(1.10, 0.09, 0.05)], 0.008, SILVER, 4, 10)
    wire([at(1.10, -0.06, 0.18), at(1.13, -0.14, 0.12), at(1.05, -0.18, 0.05)], 0.010, INK)
    # microscope on a boom
    K(at(-0.98, -0.16, 0.012), 0.11, 0.024, DARK, seg=32)
    box("lms", at(-0.98, -0.16, 0.19), (0.022, 0.022, 0.36), "steel", bev=0.004, seg=1)
    box("lms", at(-0.86, -0.08, 0.33), (0.30, 0.02, 0.02), "steel", bev=0.004, seg=1, rz=-0.58)
    K(at(-0.74, 0.0, 0.27), 0.034, 0.13, LIGHT, seg=24)
    K(at(-0.74, 0.0, 0.19), 0.041, 0.035, DARK, seg=24)
    P(at(-0.74, 0.01, 0.35), (0.085, 0.09, 0.05), LIGHT, bev=0.012)
    for e in (-1, 1):
        o = K((0, 0, 0), 0.015, 0.075, INK, seg=16)
        o.matrix_world = Matrix.Translation(at(-0.74 + e * 0.028, 0.055, 0.385)) @ Matrix.Rotation(0.75, 4, "X")
    pcb(bx - 0.74, by - 0.03, bh + 0.006, 0.09, 0.065, 0.15, BLUEPCB)
    # the board that somebody works on, in its holder; page and pipeline agree on this place
    P(at(-0.05, 0.24, 0.02), (0.2, 0.03, 0.012), SILVER)
    for e in (-1, 1):
        P(at(-0.05 + e * 0.095, 0.24, 0.045), (0.012, 0.03, 0.06), SILVER)
    pcb(bx - 0.05, by - 0.24, bh + 0.066, 0.17, 0.11)
    pcb(bx - 0.36, by - 0.22, bh + 0.007, 0.12, 0.09, 0.4)
    pcb(bx - 0.30, by - 0.05, bh + 0.007, 0.10, 0.07, -0.25, BLUEPCB)
    # leads from the instruments
    wire([(bx - 0.276, f - 0.02, SH + 0.04), at(-0.2, 0.0, 0.28), at(-0.06, 0.12, 0.13), at(-0.07, 0.205, 0.078)], 0.0028, RED)
    wire([(bx - 0.224, f - 0.02, SH + 0.04), at(-0.15, 0.0, 0.26), at(0.0, 0.13, 0.12), at(-0.02, 0.205, 0.078)], 0.0028, INK)
    wire([(bx - 1.165, f - 0.02, SH + 0.036), at(-1.1, 0.02, 0.2), at(-0.5, 0.17, 0.06), at(-0.13, 0.24, 0.085)], 0.0032, GREY)
    # hand multimeter, tweezers, cutters, note pad
    P(at(0.32, 0.22, 0.018), (0.085, 0.17, 0.034), YELLOW, bev=0.01, rz=0.25)
    P(at(0.32, 0.22, 0.036), (0.066, 0.145, 0.004), INK, bev=0.001, rz=0.25)
    K(at(0.325, 0.245, 0.04), 0.018, 0.008, GREY, seg=20)
    for i in range(3):
        P(at(0.47 + i * 0.03, 0.24, 0.006), (0.009, 0.13, 0.006), [SILVER, ORANGE, RED][i], bev=0.002, rz=0.1 + i * 0.06)
    P(at(-1.02, 0.2, 0.004), (0.15, 0.21, 0.006), (0.74, 0.73, 0.69), bev=0.001, rz=-0.12)
    # fume arm: from the pipe, over two joints, to a small hood above the board
    cyl("lfp", ((bx - 1.2 + X1 - 0.75) / 2, Y1 - 0.13, 2.52), 0.075, X1 - 0.75 - bx + 1.2, "duct", seg=28, axis="X")
    for i in range(6):
        cyl("lfr", (bx - 1.1 + i * 0.6, Y1 - 0.13, 2.52), 0.081, 0.018, "duct", seg=28, axis="X")
        box("lfh", (bx - 1.1 + i * 0.6, Y1 - 0.02, 2.52), (0.02, 0.06, 0.2), "blackmatte", bev=0.002, seg=1)
    a = [(bx + 0.42, Y1 - 0.13, 2.45), (bx + 0.42, Y1 - 0.13, 2.2), (bx + 0.36, 4.16, 1.86), (bx + 0.16, 4.27, 1.52), (bx + 0.09, 4.25, 1.40)]
    for i in range(4):
        tube("lfa", [a[i], a[i + 1]], 0.032 if i else 0.04, "white", seg=18)
    for p in a[1:4]:
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=12, radius=0.045)
        frombm("lfj", bm, "blackmatte", smooth=True).matrix_world = Matrix.Translation(p)
    o = lathe("lfn", (0, 0, 0), [(0.034, 0.10), (0.036, 0.06), (0.085, 0.0), (0.081, 0.0), (0.03, 0.06)], "white", seg=30)
    o.matrix_world = Matrix.Translation((bx + 0.06, 4.245, 1.29)) @ Matrix.Rotation(0.22, 4, "Y")
    # below the bench: drawers, a filter unit for the arm, a waste bin
    for e, n in ((-0.92, 4), (0.92, 3)):
        box("ldr", (bx + e, by + 0.02, 0.44), (0.44, 0.6, 0.78), "white", bev=0.006)
        for i in range(n):
            h = 0.76 / n
            box("ldf", (bx + e, by - 0.286, 0.06 + h * (i + 0.5)), (0.425, 0.014, h - 0.012), "white", bev=0.003, seg=1)
            box("ldh", (bx + e, by - 0.300, 0.06 + h * (i + 0.78)), (0.16, 0.014, 0.012), "steel", bev=0.003, seg=1)
    P((bx + 0.28, by + 0.05, 0.25), (0.36, 0.42, 0.46), LIGHT, bev=0.02)
    for i in range(6):
        P((bx + 0.28, by - 0.162, 0.12 + i * 0.03), (0.26, 0.004, 0.012), INK, bev=0)
    P((bx + 0.28, by - 0.162, 0.41), (0.12, 0.004, 0.05), DARK, bev=0)
    wire([(bx + 0.28, by + 0.2, 0.48), (bx + 0.28, Y1 - 0.06, 0.62), (bx + 0.28, Y1 - 0.06, 0.85)], 0.045, DARK, 6, 14)

    # ---- fume hood in the corner
    hx, hy, hw, hd = (HOOD[k] for k in "xywd")
    y0, y1 = hy - hd / 2, Y1 - 0.01
    box("lhb", (hx, hy + 0.02, 0.46), (hw, hd - 0.05, 0.84), "white", bev=0.006)
    box("lhk", (hx, hy + 0.05, 0.03), (hw - 0.06, hd - 0.12, 0.06), "blackmatte", bev=0)
    for e in (-1, 1):
        box("lhd", (hx + e * hw / 4, y0 + 0.038, 0.47), (hw / 2 - 0.014, 0.018, 0.78), "white", bev=0.004, seg=1)
        box("lhh", (hx + e * 0.06, y0 + 0.018, 0.72), (0.014, 0.018, 0.16), "steel", bev=0.003, seg=1)
        P((hx + e * hw / 4, y0 + 0.027, 0.80), (0.09, 0.003, 0.06), YELLOW, bev=0)
    box("lht", (hx, hy, 0.90), (hw, hd, 0.04), "blackmatte", bev=0.008)
    for e in (-1, 1):
        box("lhs", (hx + e * (hw / 2 - 0.035), hy + 0.01, 1.55), (0.07, hd - 0.04, 1.27), "white", bev=0.006)
    box("lhr", (hx, y1 - 0.03, 1.55), (hw - 0.1, 0.03, 1.27), "white", bev=0)
    for i in range(3):  # slots in the back wall that draw the air
        box("lhv", (hx, y1 - 0.047, 1.06 + i * 0.42), (hw - 0.3, 0.004, 0.025), "blackmatte", bev=0)
    box("lhu", (hx, hy, 2.34), (hw, hd, 0.32), "white", bev=0.008)
    box("lhl", (hx, hy + 0.12, 2.176), (0.8, 0.12, 0.008), "glow", bev=0)
    LAY["lights"].append(dict(p=[hx, hy + 0.12, 2.16], s=[0.8, 0.12], w=0.9, cool=1))
    # sash, one third open
    LAY["glass"].append(dict(p=[hx, y0 + 0.045, 1.70], s=[hw - 0.15, 0.93], rz=0, band=0))
    for z in (1.235, 2.165):
        box("lha", (hx, y0 + 0.045, z), (hw - 0.14, 0.025, 0.035), "blackmatte", bev=0.004, seg=1)
    box("lhg", (hx, y0 + 0.024, 1.25), (0.5, 0.02, 0.016), "steel", bev=0.004, seg=1)
    # its gauge and switches
    P((hx + 0.36, y0 - 0.003, 2.34), (0.3, 0.008, 0.15), DARK, bev=0.002)
    display("hood", (hx + 0.32, y0 - 0.0078, 2.345), (0.17, 0.1))
    for i in range(2):
        K((hx + 0.455, y0 - 0.012, 2.375 - i * 0.06), 0.014, 0.014, (0.05, 0.4, 0.16) if i else RED, "Y", seg=18)
    # pipe to the roof
    cyl("lhp", (hx, hy + 0.08, 2.81), 0.125, 0.62, "duct", seg=32)
    for z in (2.53, 2.80, 3.06):
        cyl("lhq", (hx, hy + 0.08, z), 0.134, 0.022, "duct", seg=32)
    # in the hood: bottles, a tray with a board in cleaning fluid, a hotplate
    for i, (dx, dy, r, h, c) in enumerate(((-0.42, 0.18, 0.042, 0.19, (0.30, 0.10, 0.02)), (-0.32, 0.23, 0.036, 0.16, LIGHT), (-0.44, 0.03, 0.032, 0.15, (0.10, 0.25, 0.36)))):
        lathe("lhx", (hx + dx, hy + dy, 0.922), [(0, 0), (r, 0), (r, h * 0.68), (r * 0.35, h * 0.86), (r * 0.35, h), (0, h)], "gloss", seg=22, col=c, tag="vc")
        K((hx + dx, hy + dy, 0.922 + h + 0.008), r * 0.42, 0.022, INK)
        K((hx + dx, hy + dy, 0.922 + h * 0.34), r * 1.012, h * 0.32, (0.74, 0.73, 0.69), seg=22)
    P((hx - 0.02, hy - 0.06, 0.936), (0.30, 0.21, 0.028), LIGHT, bev=0.006)
    P((hx - 0.02, hy - 0.06, 0.951), (0.27, 0.18, 0.002), (0.16, 0.24, 0.27), bev=0, m="gloss")
    pcb(hx - 0.03, hy - 0.06, 0.956, 0.14, 0.1, 0.2)
    P((hx + 0.34, hy - 0.02, 0.965), (0.2, 0.24, 0.085), LIGHT, bev=0.01)
    P((hx + 0.34, hy + 0.01, 1.012), (0.16, 0.16, 0.012), (0.70, 0.70, 0.68), bev=0.003, m="gloss")
    lathe("lhz", (hx + 0.34, hy + 0.01, 1.019), [(0, 0), (0.035, 0), (0.037, 0.08), (0.034, 0.08), (0.033, 0.006), (0, 0.006)], "gloss", seg=22, col=(0.42, 0.47, 0.48), tag="vc")

    # ---- table for measuring, in the middle of the room
    tx, ty, tw, td, th = (TABLE[k] for k in "xywdh")
    counter(tx, ty, tw, td, th)
    box("ltm", (tx - 0.05, ty - 0.13, th + 0.0015), (1.1, 0.46, 0.003), "esd", bev=0)
    box("ltu", (tx, ty + 0.05, 0.36), (tw - 0.12, 0.55, 0.022), "labtop", bev=0.003, seg=1)
    # logic analyser: a small box with many coloured wires, its screen next to it
    tf = ty + 0.02
    P((tx - 0.46, tf + 0.10, th + 0.155), (0.50, 0.03, 0.31), DARK, bev=0.008)
    P((tx - 0.46, tf + 0.18, th + 0.09), (0.05, 0.12, 0.02), DARK)
    P((tx - 0.46, tf + 0.19, th + 0.006), (0.24, 0.16, 0.01), DARK, bev=0.003)
    display("logic", (tx - 0.46, tf + 0.0842, th + 0.157), (0.476, 0.286))
    P((tx - 0.42, ty - 0.10, th + 0.020), (0.16, 0.10, 0.034), (0.09, 0.10, 0.11), bev=0.006)
    P((tx - 0.42, ty - 0.10, th + 0.038), (0.10, 0.03, 0.001), ORANGE, bev=0)
    pcb(tx - 0.06, ty - 0.17, th + 0.010, 0.18, 0.12, 0.06, BLUEPCB)
    ribbon = [(0.02, 0.02, 0.02), (0.20, 0.08, 0.03), RED, ORANGE, YELLOW, (0.04, 0.3, 0.08), (0.03, 0.10, 0.4), (0.2, 0.05, 0.3)]
    for i, c in enumerate(ribbon):
        o = (i - 3.5) * 0.008
        wire([(tx - 0.34, ty - 0.10 + o, th + 0.02), (tx - 0.27, ty - 0.11 + o, th + 0.05), (tx - 0.19, ty - 0.14 + o * 0.6, th + 0.045), (tx - 0.13 + i * 0.012, ty - 0.12, th + 0.02)], 0.0016, c, 5, 5)
    # a second signal generator and a small scope for the table
    case(tx + 0.18, 0.28, 0.13, y=tf + 0.05, z=th)
    display("gen2", (tx + 0.125, tf + 0.0432, th + 0.085), (0.125, 0.074))
    K((tx + 0.27, tf + 0.036, th + 0.095), 0.02, 0.02, LIGHT, "Y", seg=22)
    for i in range(2):
        K((tx + 0.255 + i * 0.034, tf + 0.036, th + 0.036), 0.008, 0.022, SILVER, "Y")
    wire([(tx + 0.255, tf + 0.02, th + 0.036), (tx + 0.22, ty - 0.16, th + 0.02), (tx + 0.10, ty - 0.22, th + 0.008), (tx + 0.02, ty - 0.18, th + 0.02)], 0.003, INK)
    # a robot joint on a stand, with its motor driver
    jx, jy = tx + 0.58, ty - 0.02
    P((jx, jy, th + 0.012), (0.26, 0.22, 0.02), SILVER)
    box("lja", (jx - 0.08, jy, th + 0.11), (0.018, 0.12, 0.18), "steel", bev=0.004, seg=1)
    cyl("ljm", (jx - 0.02, jy, th + 0.15), 0.056, 0.10, "blackmatte", seg=36, axis="X", bev=0.004)
    cyl("ljn", (jx + 0.045, jy, th + 0.15), 0.046, 0.03, "steel", seg=36, axis="X", bev=0.003)
    P((jx + 0.075, jy - 0.02, th + 0.21), (0.022, 0.06, 0.22), LIGHT, bev=0.008)
    K((jx + 0.062, jy, th + 0.15), 0.012, 0.012, ORANGE, "X", seg=18)
    pcb(jx - 0.02, jy - 0.19, th + 0.008, 0.09, 0.07, 0.1)
    wire([(jx - 0.03, jy - 0.05, th + 0.12), (jx - 0.05, jy - 0.11, th + 0.05), (jx - 0.03, jy - 0.16, th + 0.015)], 0.004, ORANGE)
    # boxes on the shelf below
    for i, (dx, w, h, c) in enumerate(((-0.55, 0.4, 0.2, NAVY), (-0.1, 0.36, 0.16, LIGHT), (0.38, 0.44, 0.24, GREY))):
        P((tx + dx, ty + 0.05, 0.372 + h / 2), (w, 0.38, h), c, bev=0.012)
        P((tx + dx, ty - 0.142, 0.372 + h * 0.55), (0.12, 0.002, 0.05), (0.74, 0.73, 0.69), bev=0)

    # ---- side bench: printer, oven, computer
    sx, sy, sw, sd, sh = (SIDE[k] for k in "xywdh")
    counter(sx, sy, sw, sd, sh, math.pi / 2)
    west = (-1, 0, 0)
    # 3D printer with an open frame
    py = sy - 0.98
    P((sx + 0.02, py, sh + 0.05), (0.42, 0.44, 0.10), DARK, bev=0.01)
    display("print", (sx - 0.1968, py + 0.10, sh + 0.052), (0.10, 0.05), west)
    K((sx - 0.20, py - 0.10, sh + 0.052), 0.018, 0.018, ORANGE, "X", seg=22)
    P((sx + 0.0, py, sh + 0.125), (0.25, 0.25, 0.008), SILVER, bev=0.002)
    P((sx + 0.0, py, sh + 0.131), (0.235, 0.235, 0.003), INK, bev=0)
    for e in (-1, 1):
        box("lpz", (sx + 0.06, py + e * 0.20, sh + 0.30), (0.03, 0.03, 0.40), "blackmatte", bev=0.003, seg=1)
    box("lpz", (sx + 0.06, py, sh + 0.50), (0.03, 0.43, 0.03), "blackmatte", bev=0.003, seg=1)
    box("lpx", (sx + 0.03, py, sh + 0.27), (0.016, 0.40, 0.022), "steel", bev=0.002, seg=1)
    P((sx - 0.005, py + 0.02, sh + 0.262), (0.05, 0.06, 0.07), ORANGE, bev=0.008)
    K((sx - 0.005, py + 0.02, sh + 0.216), 0.006, 0.024, GOLD)
    lathe("lpp", (sx - 0.01, py, sh + 0.133), [(0, 0), (0.05, 0), (0.05, 0.03), (0.036, 0.045), (0.036, 0.072), (0.028, 0.072), (0.028, 0.01), (0, 0.01)], "paint", seg=26, col=ORANGE, tag="vc")
    K((sx + 0.06, py, sh + 0.60), 0.085, 0.055, ORANGE, "Y", seg=32)
    for e in (-1, 1):
        K((sx + 0.06, py + e * 0.032, sh + 0.60), 0.10, 0.006, INK, "Y", seg=32)
    # reflow oven
    oy = sy - 0.30
    P((sx + 0.03, oy, sh + 0.16), (0.42, 0.50, 0.29), LIGHT, bev=0.012)
    P((sx - 0.182, oy + 0.06, sh + 0.165), (0.008, 0.34, 0.21), INK, bev=0.003, m="gloss")
    box("loh", (sx - 0.205, oy + 0.06, sh + 0.285), (0.016, 0.28, 0.014), "steel", bev=0.004, seg=1)
    display("oven", (sx - 0.1812, oy - 0.175, sh + 0.225), (0.08, 0.05), west)
    for i in range(2):
        K((sx - 0.188, oy - 0.175, sh + 0.15 - i * 0.065), 0.018, 0.016, DARK, "X", seg=20)
    P((sx + 0.05, oy, sh + 0.314), (0.24, 0.30, 0.018), GREY)
    # a computer for circuit diagrams
    my = sy + 0.62
    box("lmo", (sx + 0.13, my, sh + 0.29), (0.024, 0.70, 0.40), "black", bev=0.006)
    box("lmq", (sx + 0.17, my, sh + 0.17), (0.02, 0.05, 0.32), "steel", bev=0.003, seg=1)
    box("lmr", (sx + 0.15, my, sh + 0.006), (0.16, 0.24, 0.012), "steel", bev=0.004, seg=1)
    display("cad", (sx + 0.1172, my, sh + 0.29), (0.676, 0.376), west)
    P((sx - 0.14, my, sh + 0.009), (0.13, 0.42, 0.016), DARK, bev=0.004)
    for r in range(4):
        for i in range(14):
            P((sx - 0.098 - r * 0.027, my - 0.182 + i * 0.028, sh + 0.0185), (0.021, 0.023, 0.004), GREY, bev=0)
    pad("lmz", (sx - 0.14, my - 0.30, sh + 0.018), (0.108, 0.062, 0.034), "paint", r=0.016, n=2, col=DARK, tag="vc")
    # tool wall above
    box("ltw", (X1 - 0.012, sy - 0.42, 1.78), (0.016, 1.7, 0.62), "felt", bev=0.002, seg=1)
    for i in range(9):
        L = 0.17 + 0.05 * ((i * 5) % 3)
        yy = sy - 1.15 + i * 0.125
        c = [RED, YELLOW, (0.03, 0.10, 0.4), ORANGE][i % 4]
        K((X1 - 0.034, yy, 1.98 - 0.045), 0.0125, 0.09, c)
        K((X1 - 0.034, yy, 1.98 - 0.09 - (L - 0.09) / 2), 0.0042, L - 0.09, SILVER, seg=8)
    for i in range(3):
        for e in (-1, 1):
            o = P((0, 0, 0), (0.012, 0.018, 0.15), [RED, (0.03, 0.10, 0.4), YELLOW][i], bev=0.004)
            o.matrix_world = Matrix.Translation((X1 - 0.03, sy + 0.05 + i * 0.12 + e * 0.017, 1.86)) @ Matrix.Rotation(e * 0.13, 4, "X")
        P((X1 - 0.03, sy + 0.05 + i * 0.12, 1.965), (0.012, 0.028, 0.07), SILVER, bev=0.004)
    for i in range(5):  # cables on hooks
        o = K((X1 - 0.04, sy - 1.1 + i * 0.2, 1.58), 0.004, 0.05, SILVER, "X")
        ring = [(X1 - 0.045, sy - 1.1 + i * 0.2 + 0.05 * math.sin(k * math.pi / 8), 1.535 + 0.06 * math.cos(k * math.pi / 8)) for k in range(17)]
        tube("ltc", ring, 0.007, "paint", seg=7, col=[RED, INK, YELLOW, INK, (0.03, 0.10, 0.4)][i], tag="vc")

    # ---- steel shelves with boxes between the bench and the glass
    rx, ry = 18.37, 4.44
    for ax in (-1, 1):
        for ay in (-1, 1):
            box("lrp", (rx + ax * 0.21, ry + ay * 0.25, 0.95), (0.03, 0.03, 1.9), "blackmatte", bev=0.002, seg=1)
    for i in range(5):
        z = 0.12 + i * 0.43
        box("lrs", (rx, ry, z), (0.44, 0.54, 0.022), "steel", bev=0.002, seg=1)
        if i < 4:
            for j in range(2):
                c = [NAVY, GREY, (0.36, 0.05, 0.04), LIGHT, (0.5, 0.30, 0.05), NAVY, LIGHT, GREY][i * 2 + j]
                h = 0.2 + 0.06 * ((i + j) % 3)
                P((rx - 0.105 + j * 0.21, ry, z + 0.011 + h / 2), (0.19, 0.46, h), c, bev=0.008)
                P((rx - 0.105 + j * 0.21, ry - 0.2315, z + 0.011 + h * 0.6), (0.09, 0.002, 0.045), (0.74, 0.73, 0.69), bev=0)

    # ---- small things: stools, fire extinguisher, floor line at the door, waste bin
    def stool():
        pad("lst", (0, 0, 0.68), (0.36, 0.36, 0.07), "blackmatte", r=0.03, n=3)
        cyl("lsc", (0, 0, 0.40), 0.026, 0.5, "steel", seg=20)
        tube("lsr", [(0.19 * math.cos(i * math.pi / 14), 0.19 * math.sin(i * math.pi / 14), 0.30) for i in range(29)], 0.009, "steel", seg=8)
        for i in range(5):
            t = i * math.tau / 5
            tube("lsf", [(0, 0, 0.13), (0.26 * math.cos(t), 0.26 * math.sin(t), 0.055)], 0.016, "blackmatte", seg=8)
            K((0.26 * math.cos(t), 0.26 * math.sin(t), 0.026), 0.024, 0.045, INK)

    group(stool, (18.95, 3.45, 0), 0.3)
    group(stool, (21.82, 2.75, 0), 1.0)
    lathe("lex", (22.74, 3.68, 0.06), [(0, 0), (0.07, 0), (0.075, 0.02), (0.075, 0.40), (0.05, 0.46), (0.022, 0.49), (0.022, 0.53), (0, 0.53)], "gloss", seg=26, col=RED, tag="vc")
    P((22.74, 3.68, 0.61), (0.05, 0.13, 0.03), INK, bev=0.004)
    wire([(22.74, 3.63, 0.60), (22.68, 3.60, 0.5), (22.66, 3.61, 0.3)], 0.011, INK)
    box("lfy", (X0 + 0.32, mid, 0.0035), (0.05, wide, 0.003), "hazard", bev=0)
    lathe("lbn", (18.35, 0.62, 0), [(0, 0.004), (0.12, 0), (0.15, 0.38), (0.146, 0.38), (0.118, 0.01), (0, 0.012)], "steel", seg=26)

    LAY["lab"] = dict(x0=X0, x1=X1, y1=Y1, door=list(DOOR), bench=BENCH, table=TABLE, side=SIDE, hood=HOOD, displays=show)
