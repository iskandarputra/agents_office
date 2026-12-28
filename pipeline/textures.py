"""Makes every surface texture from noise. Nothing here comes from outside."""

import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import *
import numpy as np
from PIL import Image
from numpy.fft import fft2, ifft2, fftfreq

rng = np.random.default_rng(4)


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
    Image.fromarray((np.clip(rgb, 0, 1) * 255 + 0.5).astype(np.uint8)).save(TEX + name + ".jpg", quality=q, subsampling=0)


g3 = lambda x: np.repeat(np.clip(x, 0, 1)[..., None], 3, -1)


def lin(c):
    return np.array(c) / 255.0


# ---- oak planks: 2.4m x 2.4m tile, grain along x
n = 2048


def grain(n, seed):
    warp = noise(n, 3.2, ax=6, ay=1, seed=seed)  # low-frequency, long in x
    yy = np.mgrid[0:n, 0:n][0] / n
    k = 14
    ring = np.sin(2 * np.pi * (yy * k) + warp * 2.6)
    fine = noise(n, 1.2, ax=40, ay=0.6, seed=seed + 1)
    pores = noise(n, 0.5, ax=26, ay=0.35, seed=seed + 2)
    return ring, fine, pores, warp


ring, fine, pores, warp = grain(n, 11)
rows = 12
ph = n // rows * 1.0
yi = np.minimum((np.arange(n) / n * rows).astype(int), rows - 1)
col = np.zeros((n, n))
H = np.zeros((n, n))
gap = np.zeros((n, n))
R = np.zeros((n, n))
G = np.zeros((n, n))
for r in range(rows):
    ys = np.where(yi == r)[0]
    off = rng.integers(0, n)
    cuts = (off + np.array([0, rng.integers(int(n * 0.42), int(n * 0.58))])) % n
    for a in range(2):
        s = cuts[a]
        e = cuts[(a + 1) % 2]
        xs = np.arange(s, e if e > s else e + n) % n
        dy = rng.integers(0, n)
        dx = rng.integers(0, n)
        sub = lambda A: A[np.ix_((ys + dy) % n, (xs + dx) % n)]
        g = 0.5 * sub(ring) + 0.35 * sub(fine)
        G[np.ix_(ys, xs)] = g
        col[np.ix_(ys, xs)] = rng.normal(0, 0.55)
        gap[np.ix_(ys, [s, (s + 1) % n])] = 1
        P = np.clip(-sub(pores) - 1.1, 0, 1)
        H[np.ix_(ys, xs)] = -0.35 * P + 0.04 * sub(fine)
        R[np.ix_(ys, xs)] = P
    gap[[ys[0], ys[0] + 1], :] = 1
A, B = lin([206, 180, 148]), lin([152, 121, 90])
t = np.clip(0.42 + 0.17 * G + 0.17 * col + 0.3 * R, 0, 1)[..., None]
c = A * (1 - t) + B * t
c *= (1 - 0.62 * gap)[..., None]
c += 0.02 * noise(n, 2, seed=77)[..., None]
sv("floor_c", c)
sv("floor_n", nrm(H - 1.2 * gap, 1.6))
sv("floor_r", g3(0.40 + 0.05 * noise(n, 2.2, seed=5) + 0.1 * R + 0.3 * gap + 0.03 * G))
# ---- oak veneer (no planks), 1.2m tile
ring, fine, pores, warp = grain(1024, 31)
P = np.clip(-pores - 1.1, 0, 1)
t = np.clip(0.35 + 0.16 * ring + 0.09 * fine + 0.3 * P + 0.05 * warp, 0, 1)[..., None]
A, B = lin([208, 172, 130]), lin([158, 118, 80])
sv("oak_c", A * (1 - t) + B * t)
sv("oak_n", nrm(-0.3 * P + 0.05 * fine, 1.0))
sv("oak_r", g3(0.46 + 0.12 * P + 0.03 * fine))
A, B = lin([112, 78, 54]), lin([58, 38, 27])
sv("walnut_c", A * (1 - t) + B * t)
# ---- concrete 3m
n = 1024
a = noise(n, 2.6, seed=41)
b = noise(n, 1.6, seed=42)
d = noise(n, 0.8, seed=43)
pit = np.clip(noise(n, 1.4, seed=44, lo=40) - 2.4, 0, 1)
v = 0.60 + 0.022 * a + 0.016 * b + 0.012 * d - 0.12 * pit
sv("concrete_c", np.stack([v * 1.0, v * 0.985, v * 0.955], -1))
sv("concrete_n", nrm(0.25 * b + 0.12 * d - 2 * pit, 0.7))
sv("concrete_r", g3(0.72 + 0.05 * a + 0.05 * b))
# ---- plaster normal (roller stipple)
sv("plaster_n", nrm(noise(512, 1.0, seed=51, lo=30), 0.16))
# ---- carpet loop pile, .5m tile = one carpet tile
n = 1024
yy, xx = np.mgrid[0:n, 0:n]
m = 128
jit = noise(n, 1.6, seed=61) * 0.35
loops = np.abs(np.sin(np.pi * xx * m / n + jit)) * np.abs(
    np.sin(np.pi * yy * m / n + jit * 1.2 + np.pi / 2 * ((xx * m // n) % 2))
)
fl = noise(n, 0.6, seed=62)
mot = noise(n, 1.8, seed=63)
v = 0.30 + 0.17 * loops + 0.045 * fl + 0.03 * mot
edge = np.minimum(np.minimum(xx, n - 1 - xx), np.minimum(yy, n - 1 - yy))
v *= 1 - 0.22 * np.exp(-((edge / 2.5) ** 2))
sv("carpet_c", np.stack([v * 0.93, v * 0.98, v * 1.04], -1))
sv("carpet_n", nrm(loops * 1.2 + 0.25 * fl, 1.4))
# ---- fabric weave .1m
n = 512
yy, xx = np.mgrid[0:n, 0:n]
k = 32
s = np.sin(2 * np.pi * xx * k / n)
u = np.sin(2 * np.pi * yy * k / n)
wv = np.where(((xx * k * 2 // n) + (yy * k * 2 // n)) % 2 == 0, np.abs(s), np.abs(u))
fl = noise(n, 0.7, seed=71)
v = 0.74 + 0.2 * wv + 0.05 * fl
sv("fabric_c", g3(v))
sv("fabric_n", nrm(wv + 0.2 * fl, 1.6))
# ---- felt
fl = noise(n, 0.9, ax=1, seed=81)
f2 = noise(n, 0.5, seed=82)
v = 0.78 + 0.05 * fl + 0.05 * f2
sv("felt_c", g3(v))
sv("felt_n", nrm(0.5 * fl + 0.5 * f2, 0.5))
# ---- rug: woven stripes 1 tile = 1m
n = 1024
yy, xx = np.mgrid[0:n, 0:n]
k = 90
rib = np.abs(np.sin(np.pi * yy * k / n + 0.25 * noise(n, 1.6, seed=91)))
fl = noise(n, 0.8, ax=0.4, ay=1, seed=92)
m2 = noise(n, 2.0, ax=0.4, ay=3, seed=93)
v = 0.62 + 0.2 * rib + 0.06 * fl + 0.05 * m2
sv("rug_c", np.stack([v * 1.02, v * 0.96, v * 0.86], -1))
sv("rug_n", nrm(rib + 0.25 * fl, 1.6))
# ---- marble/terrazzo counter 1.2m
n = 1024
a = noise(n, 2.4, seed=101)
v1 = np.exp(-((np.abs(a + 0.5 * noise(n, 2.2, seed=102)) / 0.10) ** 1.0))
v2 = np.exp(-(np.abs(noise(n, 2.5, seed=103)) / 0.04))
v = 0.90 + 0.015 * a - 0.17 * v1 * np.clip(0.5 + 0.5 * noise(n, 2.6, seed=104), 0, 1) - 0.08 * v2
sv("marble_c", np.stack([v, v * 0.99, v * 0.975], -1))
