"""Contact sheets of the kick scooter's pictures (web/scripts/spark_spel.mjs), for looking at the
movement frame by frame: one sheet per series and view (pa, tar_fart, i_fart, rullar, av: from the
side and from behind, in time order) and one of the game's own camera along the way.

Run:  python3 -I tools/figures/spark_blad.py [tangent|pek|tangent_kille ...]
Out:  blender/cache/spark/<run>/blad_<series>_<sida|bak>.png, blad_kameran.png
"""
import pathlib
import re
import sys

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
BASE = ROOT / "blender" / "cache" / "spark"


def sheet(files, cols, w, out, crop=None):
    if not files:
        return
    ims = []
    for f in files:
        im = Image.open(f).convert("RGB")
        if crop:
            W, H = im.size
            im = im.crop((int(W * crop[0]), int(H * crop[1]), int(W * crop[2]), int(H * crop[3])))
        ims.append(im.resize((w, round(im.size[1] * w / im.size[0])), Image.LANCZOS))
    rows = (len(ims) + cols - 1) // cols
    h = ims[0].size[1]
    page = Image.new("RGB", (cols * w, rows * h), (20, 20, 20))
    for i, im in enumerate(ims):
        page.paste(im, ((i % cols) * w, (i // cols) * h))
    page.save(out)
    print(out, len(ims))


for run in sys.argv[1:] or ["tangent"]:
    d = BASE / run
    files = sorted(d.glob("[0-9]*.png"))
    series = {}
    for f in files:
        m = re.match(r"\d+_(.+)_(sida|bak)$", f.stem)
        if m:
            series.setdefault((m.group(1), m.group(2)), []).append(f)
    for (name, view), fs in series.items():
        # (the middle of the picture: she and the scooter)
        sheet(fs, 6, 420, d / f"blad_{name}_{view}.png", crop=(0.25, 0.1, 0.75, 0.95))
    cam = [f for f in files if not re.search(r"_(sida|bak)$", f.stem)]
    sheet(cam[:: max(1, len(cam) // 30)], 5, 512, d / "blad_kameran.png")
