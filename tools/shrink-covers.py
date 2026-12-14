"""Shrinks every image in assets/covers/ to max 400x600 progressive JPEG (~40 KB each).
Run after tools/fetch-covers.mjs:  python tools/shrink-covers.py   (needs Pillow: pip install pillow)"""
import os, glob
from PIL import Image
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "covers")
for p in glob.glob(os.path.join(d, "*")):
    base, ext = os.path.splitext(p)
    im = Image.open(p).convert("RGB")
    im.thumbnail((400, 600), Image.LANCZOS)
    tmp = base + ".tmp"
    im.save(tmp, "JPEG", quality=82, optimize=True, progressive=True)
    os.remove(p)
    os.replace(tmp, base + ".jpg")
    print("ok", os.path.basename(base))
