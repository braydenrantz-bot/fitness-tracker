"""Paints the forested ridge with ski runs cut through it, tree by tree.
Same channels as the massif: coverage | day light | evening light | trees."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H, S = 3072, 520, 2
rng = np.random.default_rng(int(sys.argv[2]) if len(sys.argv) > 2 else 5)


def curve(x, pts):
    xs, ys = zip(*pts)
    # smooth interpolation through control points
    t = np.interp(x, xs, np.arange(len(xs)))
    i = np.clip(t.astype(int), 0, len(xs) - 2)
    f = t - i
    f = f * f * (3 - 2 * f)
    ys = np.array(ys, float)
    return ys[i] * (1 - f) + ys[i + 1] * f


xx = np.arange(W)
wob = sum(np.sin(xx / p + rng.uniform(0, 6)) * a for p, a in [(140, 9), (61, 5), (27, 2.4), (11, 1.2)])
top = curve(xx, [(0, 150), (420, 95), (820, 190), (1180, 262), (1560, 214), (1980, 120), (2360, 185), (2700, 120), (3071, 175)]) + wob

# Runs: centre line x(s), y goes from the ridge (s=0) to the bottom (s=1).
runs = [
    dict(x0=1290, amp=80, bend=1.25, drift=190, w0=10, w1=150, ph=0.3),
    dict(x0=1700, amp=95, bend=1.1, drift=-150, w0=9, w1=120, ph=2.2),
    dict(x0=1985, amp=70, bend=1.3, drift=170, w0=9, w1=130, ph=0.9),
    dict(x0=820, amp=85, bend=1.2, drift=-120, w0=9, w1=130, ph=1.4),
    dict(x0=430, amp=70, bend=1.0, drift=90, w0=9, w1=120, ph=2.6),
    dict(x0=2480, amp=85, bend=1.2, drift=60, w0=9, w1=130, ph=0.1),
    dict(x0=2790, amp=60, bend=1.4, drift=120, w0=9, w1=110, ph=1.9),
]


def in_run(x, y, pad=0.0):
    t0 = np.interp(x, xx, top)
    s = np.clip((y - t0) / (H - t0), 0, 1)
    for r in runs:
        c = r['x0'] + r['amp'] * np.sin(r['bend'] * np.pi * s * 1.6 + r['ph']) * (0.25 + s) + r['drift'] * s ** 1.4
        c0 = r['x0'] + r['amp'] * np.sin(r['ph']) * 0.25
        w = r['w0'] + (r['w1'] - r['w0']) * s ** 1.35
        w *= 1 + 0.22 * np.sin(y / 17 + r['ph'] * 5) + 0.12 * np.sin(y / 6.3 + r['x0'])
        if abs(x - c + (c0 - r['x0']) * 0) < w * 0.5 + pad:
            return True
    return False


cov = Image.new('L', (W * S, H * S), 0)
day = Image.new('L', (W * S, H * S), 0)
low = Image.new('L', (W * S, H * S), 0)
mask = Image.new('L', (W * S, H * S), 0)
dc, dd, dl, dm = [ImageDraw.Draw(i) for i in (cov, day, low, mask)]

hill = [(0, H * S)] + [(x * S, float(top[x]) * S) for x in range(0, W, 2)] + [(W * S, H * S)]
dc.polygon(hill, fill=255)
# Snow under the trees: broad soft rolls of light.
yy = np.arange(H)[:, None]
bend = yy + 16 * np.sin(xx[None] / 88 + 1) + 9 * np.sin(xx[None] / 37 + yy / 90)
band = np.sin(bend / 15.0) + 0.55 * np.sin(bend / 6.7 + xx[None] / 120) + 0.8 * np.sin(xx[None] / 71 + yy / 55)
day.paste(Image.fromarray(np.where(band > -1.55, 255, 128).astype(np.uint8)).resize((W * S, H * S)))
low.paste(Image.fromarray(np.where(band < 1.5, 255, 128).astype(np.uint8)).resize((W * S, H * S)))
dd, dl = ImageDraw.Draw(day), ImageDraw.Draw(low)

trees = []
n = 0
while n < 15500:
    x = rng.uniform(-20, W + 20)
    s = rng.uniform(0, 1) ** 1.25
    t0 = np.interp(x, xx, top)
    y = t0 + s * (H + 30 - t0)
    n += 1
    if in_run(x, y, 1 + 5 * s):
        if rng.uniform() > 0.004 * s:
            continue
    # small clearings
    if np.sin(x / 71 + 1.3) * np.sin(y / 37 + x / 160) > 0.86:
        continue
    h = (9 + 60 * s ** 1.1) * rng.uniform(0.7, 1.22)
    trees.append((y, x, h, s))
trees.sort()


def conifer(x, y, h, tiers, lean, wid):
    """Outline as left and right edge lists from the tip down."""
    L, R = [], []
    for i in range(tiers):
        a = (i + 0.35) / tiers
        b = (i + 1.0) / tiers
        ow = wid * h * (0.12 + 0.88 * b) * rng.uniform(0.86, 1.12)
        iw = wid * h * (0.10 + 0.62 * b) * 0.62
        L += [(x + lean * (1 - a) - iw * 0.55 * (a > 0.4), y - h * (1 - a)), (x + lean * (1 - b) - ow, y - h * (1 - b) + h * 0.045)]
        R += [(x + lean * (1 - a) + iw * 0.55 * (a > 0.4), y - h * (1 - a)), (x + lean * (1 - b) + ow * rng.uniform(0.9, 1.08), y - h * (1 - b) + h * 0.045)]
        if i < tiers - 1:
            L.append((x + lean * (1 - b) - iw * 0.75, y - h * (1 - b) - h * 0.005))
            R.append((x + lean * (1 - b) + iw * 0.75, y - h * (1 - b) - h * 0.005))
    return L, R


for y, x, h, s in trees:
    # shadows on the snow, away from each sun
    if h > 14:
        for d, side, ln in ((dd, 1, 0.95), (dl, -1, 1.5)):
            d.polygon([((x - 0.07 * h) * S, y * S), ((x + 0.07 * h) * S, y * S), ((x + side * ln * h) * S, (y + 0.20 * h) * S)], fill=128)
    tip = (x + rng.normal(0, 0.015 * h), y - h)
    tiers = 3 if h < 16 else 4 if h < 30 else 5
    L, R = conifer(x, y, h, tiers, tip[0] - x, rng.uniform(0.17, 0.235))
    P = [tip] + L + [(x - 0.02 * h, y)] + [(x + 0.02 * h, y)] + R[::-1]
    P = [(a * S, b * S) for a, b in P]
    for d in (dc, dm):
        d.polygon(P, fill=255)
    dd.polygon(P, fill=0)
    dl.polygon(P, fill=0)
    mid = [(x + (tip[0] - x) * (1 - k) + 0.02 * h * np.sin(k * 9), y - h * (1 - k)) for k in np.linspace(0, 1, 7)]
    left = [(a * S, b * S) for a, b in [tip] + L] + [(a * S, b * S) for a, b in mid[::-1]]
    right = [(a * S, b * S) for a, b in [tip] + R] + [(a * S, b * S) for a, b in mid[::-1]]
    if rng.uniform() < 0.92:
        dd.polygon(left, fill=255)
        dl.polygon(right, fill=255)
    # snow lying on the branches
    if h > 18:
        for e in L[1::3] + R[1::3]:
            if rng.uniform() < 0.55:
                a = e[0] + (x - e[0]) * 0.55
                q = [(e[0] * S, e[1] * S), (a * S, (e[1] - 0.075 * h) * S), ((e[0] + (x - e[0]) * 0.75) * S, (e[1] - 0.025 * h) * S)]
                dm.polygon(q, fill=0)
                dd.polygon(q, fill=255 if e[0] < x else 128)
                dl.polygon(q, fill=255 if e[0] > x else 128)

outs = [im.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.45)) for im in (cov, day, low, mask)]
atlas = Image.new('L', (W, H * 4))
for i, im in enumerate(outs):
    atlas.paste(im, (0, H * i))
atlas.save(sys.argv[1], quality=42, method=6)
