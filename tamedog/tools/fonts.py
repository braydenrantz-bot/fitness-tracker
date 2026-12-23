"""Cuts fixed widths of Anybody Black for canvas drawing (board graphics, share
images), where a variable width axis is not available in every browser.
Usage: python tools/fonts.py path/to/anybody-variable.woff2   (needs fonttools, brotli)"""
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset

TEXT = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,:;-+×°!?&'’/#%()·"
for name, width in [("wide", 150), ("mid", 112), ("snug", 84), ("tight", 60)]:
    f = TTFont(sys.argv[1])
    f = instantiateVariableFont(f, {"wdth": width, "wght": 900})
    o = subset.Options()
    o.flavor = "woff2"
    o.layout_features = ["kern"]
    s = subset.Subsetter(o)
    s.populate(text=TEXT)
    s.subset(f)
    for r in f["name"].names:
        if r.nameID in (1, 4, 16):
            r.string = f"Tamedog {name.title()}"
    f.flavor = "woff2"
    f.save(f"assets/fonts/black-{name}.woff2")
