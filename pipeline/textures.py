"""Makes realistic architectural surface textures procedurally (zero external assets).
Writes build/tex/*.jpg (for Blender) and, when run with --webp, updates site/tex/*.webp directly."""

import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import *
import numpy as np
from PIL import Image
from numpy.fft import fft2, ifft2, fftfreq

rng = np.random.default_rng(4)
EXPORT_WEBP = "--webp" in sys.argv
SITE_TEX = os.path.join(SITE, "tex") + os.sep


def noise(n, beta, ax=1, ay=1, seed=0, lo=0):
    r = np.random.default_rng(seed)
    w = fft2(r.standard_normal((n, n)))
    fx, fy = np.meshgrid(fftfreq(n) * n * ax, fftfreq(n) * n * ay)
    f = np.hypot(fx, fy)
    f[0, 0] = 1
    a = f ** (-beta / 2)
    a[0, 0] = 0
    if lo:
        a *= 1 - np.exp(-((f / lo) ** 2))
    x = np.real(ifft2(w * a))
    return x / x.std()


def nrm(h, s):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * s
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * s
    z = np.ones_like(h)
    l = np.sqrt(dx * dx + dy * dy + 1)
    return np.stack([-dx / l, dy / l, z / l], -1) * 0.5 + 0.5


def sv(name, rgb, q=90):
    im = Image.fromarray((np.clip(rgb, 0, 1) * 255 + 0.5).astype(np.uint8))
    os.makedirs(TEX, exist_ok=True)
    im.save(TEX + name + ".jpg", quality=q, subsampling=0)
    if EXPORT_WEBP:
        os.makedirs(SITE_TEX, exist_ok=True)
        im.save(SITE_TEX + name + ".webp", quality=82 if name.endswith("_n") else 86)


g3 = lambda x: np.repeat(np.clip(x, 0, 1)[..., None], 3, -1)


def lin(c):
    return np.array(c) / 255.0


# ---- oak planks: 2.4m x 2.4m tile, grain along x (with cathedral rings, knots, rays, micro-bevels & traffic wear)
n = 2048


def grain(n, seed):
    warp = noise(n, 3.2, ax=6, ay=1, seed=seed)
    warp2 = noise(n, 2.2, ax=2.5, ay=1.5, seed=seed + 5)
    yy = np.mgrid[0:n, 0:n][0] / n
    k = 15
    phase = 2 * np.pi * (yy * k) + warp * 2.8 + warp2 * 0.85
    # asymmetric wood growth rings (sharp latewood transition)
    ring = np.sin(phase) + 0.35 * np.sin(2 * phase - 0.4)
    fine = noise(n, 1.15, ax=42, ay=0.55, seed=seed + 1)
    pores = noise(n, 0.48, ax=28, ay=0.32, seed=seed + 2)
    # subtle oak medullary rays (short bright cross-flecks)
    rays = np.clip(noise(n, 0.9, ax=2.2, ay=28, seed=seed + 3) - 1.55, 0, 1.2)
    return ring, fine, pores, warp, rays


ring, fine, pores, warp, rays = grain(n, 11)
rows = 12
yi = np.minimum((np.arange(n) / n * rows).astype(int), rows - 1)
col = np.zeros((n, n))
warm = np.zeros((n, n))
H = np.zeros((n, n))
gap = np.zeros((n, n))
bevel = np.zeros((n, n))
R = np.zeros((n, n))
G = np.zeros((n, n))
KNOT = np.zeros((n, n))
for r in range(rows):
    ys = np.where(yi == r)[0]
    off = rng.integers(0, n)
    cuts = (off + np.array([0, rng.integers(int(n * 0.42), int(n * 0.58))])) % n
    # soft V-groove chamfer along plank borders
    gap[[ys[0], ys[0] + 1], :] = 1
    bevel[ys[:4], :] = np.linspace(0.65, 0.0, 4)[:, None]
    bevel[ys[-4:], :] = np.linspace(0.0, 0.65, 4)[:, None]
    for a in range(2):
        s = cuts[a]
        e = cuts[(a + 1) % 2]
        xs = np.arange(s, e if e > s else e + n) % n
        dy = rng.integers(0, n)
        dx = rng.integers(0, n)
        sub = lambda A: A[np.ix_((ys + dy) % n, (xs + dx) % n)]
        g = 0.48 * sub(ring) + 0.34 * sub(fine) - 0.16 * sub(rays)
        G[np.ix_(ys, xs)] = g
        col[np.ix_(ys, xs)] = rng.normal(0, 0.62)
        warm[np.ix_(ys, xs)] = rng.normal(0, 0.35)
        gap[np.ix_(ys, [s, (s + 1) % n])] = 1
        P = np.clip(-sub(pores) - 1.05, 0, 1)
        H[np.ix_(ys, xs)] = -0.38 * P + 0.045 * sub(fine) + 0.03 * sub(ring)
        R[np.ix_(ys, xs)] = P
        # occasional subtle natural wood knot (about 1 in 3 planks)
        if rng.random() < 0.38 and len(xs) > 120:
            ky = ys[rng.integers(24, len(ys) - 24)]
            kx = xs[rng.integers(45, len(xs) - 45)]
            yy_k, xx_k = np.ogrid[0:n, 0:n]
            dyk = ((yy_k - ky + n // 2) % n) - n // 2
            dxk = ((xx_k - kx + n // 2) % n) - n // 2
            rad = np.hypot(dxk / rng.uniform(14, 24), dyk / rng.uniform(7, 12))
            KNOT = np.maximum(KNOT, np.exp(-(rad ** 2.4)))
A, B = lin([208, 181, 147]), lin([148, 115, 83])
t = np.clip(0.42 + 0.17 * G + 0.18 * col + 0.32 * R + 0.55 * KNOT, 0, 1)[..., None]
c = A * (1 - t) + B * t
# subtle plank hue variation & micro-wear patina
c[..., 0] *= 1 + 0.025 * warm
c[..., 2] *= 1 - 0.022 * warm
c *= (1 - 0.68 * gap - 0.16 * bevel)[..., None]
wear = noise(n, 2.0, seed=77)
c += 0.022 * wear[..., None]
sv("floor_c", c)
sv("floor_n", nrm(H - 1.35 * gap - 0.38 * bevel - 0.25 * KNOT, 1.75))
sv("floor_r", g3(0.38 + 0.065 * noise(n, 2.2, seed=5) + 0.13 * R + 0.32 * gap + 0.08 * bevel + 0.035 * G + 0.10 * KNOT))

# ---- oak & walnut veneer (desk tops & cabinets), 1.2m tile
ring, fine, pores, warp, rays = grain(1024, 31)
P = np.clip(-pores - 1.02, 0, 1)
t = np.clip(0.36 + 0.16 * ring + 0.095 * fine + 0.32 * P + 0.05 * warp - 0.12 * rays, 0, 1)[..., None]
A, B = lin([210, 173, 130]), lin([154, 113, 76])
sv("oak_c", A * (1 - t) + B * t)
sv("oak_n", nrm(-0.34 * P + 0.055 * fine + 0.025 * ring, 1.15))
sv("oak_r", g3(0.43 + 0.14 * P + 0.04 * fine + 0.035 * noise(1024, 2.4, seed=36)))
A, B = lin([114, 79, 54]), lin([54, 35, 24])
sv("walnut_c", A * (1 - t) + B * t)

# ---- architectural board-formed / poured concrete (3m tile: panel seams, tie-rod cone holes, aggregate pits)
n = 1024
yy, xx = np.mgrid[0:n, 0:n]
a = noise(n, 2.6, seed=41)
b = noise(n, 1.6, seed=42)
d = noise(n, 0.8, seed=43)
streak = noise(n, 2.1, ax=0.35, ay=3.5, seed=45)
pit = np.clip(noise(n, 1.4, seed=44, lo=40) - 2.25, 0, 1)
# 2x2 architectural formwork panel joints (1.5m x 1.5m panels)
seam_x = np.exp(-((np.minimum(xx % (n // 2), (n // 2) - (xx % (n // 2))) / 1.9) ** 2))
seam_y = np.exp(-((np.minimum(yy % (n // 2), (n // 2) - (yy % (n // 2))) / 1.9) ** 2))
seam = np.maximum(seam_x, seam_y)
# subtle panel-to-panel pour tone shift
panel_id = (xx // (n // 2)) + 2 * (yy // (n // 2))
panel_tone = np.take([-0.016, 0.012, 0.008, -0.010], panel_id)
# recessed circular formwork tie-rod holes (4 per panel)
tie = np.zeros((n, n))
tie_halo = np.zeros((n, n))
for py in (0, n // 2):
    for px in (0, n // 2):
        for dy_t in (128, 384):
            for dx_t in (128, 384):
                rad = np.hypot(xx - (px + dx_t), yy - (py + dy_t))
                tie = np.maximum(tie, np.exp(-((rad / 6.2) ** 4)))
                tie_halo = np.maximum(tie_halo, np.exp(-(((rad - 9.0) / 5.5) ** 2)))
v = 0.60 + panel_tone + 0.025 * a + 0.017 * b + 0.013 * d + 0.011 * streak - 0.13 * pit - 0.095 * seam - 0.16 * tie - 0.025 * tie_halo
sv("concrete_c", np.stack([v * 1.0, v * 0.985, v * 0.955], -1))
sv("concrete_n", nrm(0.26 * b + 0.13 * d - 2.1 * pit - 0.95 * seam - 1.5 * tie + 0.12 * tie_halo, 0.82))
sv("concrete_r", g3(0.71 + 0.06 * a + 0.055 * b + 0.03 * streak + 0.14 * seam + 0.18 * tie))

# ---- plaster normal (subtle eggshell roller stipple + faint trowel undulation)
sv("plaster_n", nrm(noise(512, 1.0, seed=51, lo=30) + 0.35 * noise(512, 2.2, seed=52), 0.19))

# ---- commercial modular carpet tiles (1m = 2x2 quarter-turn tiles with crisp weave & flecked yarn)
n = 1024
yy, xx = np.mgrid[0:n, 0:n]
m = 136
jit = noise(n, 1.6, seed=61) * 0.32
lx = np.abs(np.sin(np.pi * xx * m / n + jit))
ly = np.abs(np.sin(np.pi * yy * m / n + jit * 1.15))
# quarter-turn directional weave per tile quadrant (real commercial office carpet tile look)
quad = ((xx >= n // 2).astype(int) + (yy >= n // 2).astype(int)) % 2
loops = np.where(quad == 0, 0.72 * lx * ly + 0.28 * lx, 0.72 * lx * ly + 0.28 * ly)
fl = noise(n, 0.55, seed=62)
mot = noise(n, 1.85, seed=63)
heather = noise(n, 0.35, seed=64)
ex = np.minimum(xx % (n // 2), (n // 2) - 1 - (xx % (n // 2)))
ey = np.minimum(yy % (n // 2), (n // 2) - 1 - (yy % (n // 2)))
edge = np.minimum(ex, ey)
seam_c = np.exp(-((edge / 2.2) ** 2))
v = 0.29 + 0.175 * loops + 0.048 * fl + 0.032 * mot + 0.015 * (quad - 0.5)
v *= 1 - 0.24 * seam_c
sv("carpet_c", np.stack([v * 0.92 + 0.008 * heather, v * 0.98, v * 1.05 - 0.006 * heather], -1))
sv("carpet_n", nrm(loops * 1.25 + 0.28 * fl - 0.55 * seam_c, 1.5))

# ---- fabric weave .1m (chair upholstery twill)
n = 512
yy, xx = np.mgrid[0:n, 0:n]
k = 36
s = np.sin(2 * np.pi * xx * k / n)
u = np.sin(2 * np.pi * yy * k / n)
twill = ((xx * k * 2 // n) + (yy * k * 2 // n)) % 3 != 0
wv = np.where(twill, np.abs(s), np.abs(u))
fl = noise(n, 0.7, seed=71)
v = 0.73 + 0.21 * wv + 0.055 * fl
sv("fabric_c", g3(v))
sv("fabric_n", nrm(wv + 0.22 * fl, 1.75))

# ---- acoustic felt (desk dividers)
fl = noise(n, 0.9, ax=1, seed=81)
f2 = noise(n, 0.45, seed=82)
fib = noise(n, 1.2, ax=4, ay=0.6, seed=83)
v = 0.77 + 0.052 * fl + 0.052 * f2 + 0.025 * fib
sv("felt_c", g3(v))
sv("felt_n", nrm(0.45 * fl + 0.45 * f2 + 0.25 * fib, 0.6))

# ---- lounge woven rug (1m tile)
n = 1024
yy, xx = np.mgrid[0:n, 0:n]
k = 92
rib = np.abs(np.sin(np.pi * yy * k / n + 0.25 * noise(n, 1.6, seed=91)))
fl = noise(n, 0.8, ax=0.4, ay=1, seed=92)
m2 = noise(n, 2.0, ax=0.4, ay=3, seed=93)
v = 0.62 + 0.2 * rib + 0.06 * fl + 0.05 * m2
sv("rug_c", np.stack([v * 1.02, v * 0.96, v * 0.86], -1))
sv("rug_n", nrm(rib + 0.25 * fl, 1.65))

# ---- honed Calacatta quartz/marble counter (1.2m tile)
n = 1024
a = noise(n, 2.4, seed=101)
w1 = noise(n, 2.2, seed=102)
v1 = np.exp(-((np.abs(a + 0.55 * w1) / 0.085) ** 1.15))
v2 = np.exp(-(np.abs(noise(n, 2.5, seed=103) + 0.35 * a) / 0.035))
mask = np.clip(0.45 + 0.55 * noise(n, 2.6, seed=104), 0, 1)
base = 0.905 + 0.016 * a - 0.18 * v1 * mask - 0.085 * v2
sv("marble_c", np.stack([base, base * 0.99 - 0.008 * v2, base * 0.975 - 0.014 * v2], -1))
