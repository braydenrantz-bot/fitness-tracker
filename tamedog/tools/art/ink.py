"""Turns the raw massif render into the game's mountain texture.

Channels are kept as soft signals, not final colours: the game's shader cuts
them into flat inks at any resolution, so one mountain serves every sky.
Atlas, top to bottom, greyscale: coverage | day light | evening light | rock.
"""
import sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

raw, out = sys.argv[1], sys.argv[2]
f = open(raw, 'rb')
W, H = np.fromfile(f, np.int32, 2)
P = np.fromfile(f, np.float32).reshape(H, W, 5)


def clean(a, median, blur):
    im = Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255))
    im = im.filter(ImageFilter.MedianFilter(median)).filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(im, np.float32) / 255


cov = clean(P[..., 0], 3, 0.8)
m = P[..., 0] > 0


def bleed(a):
    """Carry the colours past the skyline so its edge does not pick up a halo."""
    a = a.copy()
    for x in range(W):
        rows = np.nonzero(m[:, x])[0]
        if len(rows):
            a[: rows[0], x] = a[min(rows[0] + 2, H - 1), x]
    return a


def cut(a, level, speck):
    """One ink: threshold, then drop islands and holes too small to print."""
    b = a > level
    for want in (True, False):
        lab, n = ndimage.label(b == want)
        size = np.bincount(lab.ravel())
        small = size < speck
        small[0] = False
        b[small[lab]] = not want
    return b.astype(np.float32)


def inks(a, lo, hi, speck):
    """Two nested inks in one channel, edges at 0.25 and 0.75."""
    a = clean(bleed(a), 3, 0.7)
    return ndimage.gaussian_filter(cut(a, lo, speck), 0.9) * 0.5 + ndimage.gaussian_filter(cut(a, hi, speck), 0.9) * 0.5


day = inks(P[..., 1], 0.16, 0.40, 60)
low = inks(P[..., 2], 0.09, 0.33, 60)
rock = ndimage.gaussian_filter(cut(clean(bleed(P[..., 3] * 0.5 + 0.5), 3, 0.7), 0.62, 45), 0.9)
atlas = np.concatenate([cov, day, low, rock])
Image.fromarray(np.uint8(np.round(np.clip(atlas, 0, 1) * 255)), 'L').save(out, quality=80, method=6)
print(W, H, atlas.shape)
