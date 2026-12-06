"""Contact sheets of the bicycle's pictures (web/scripts/cykel_spel.mjs), for looking at the movement
frame by frame: two sheets per series (pa, trampar, svang, av: from the side and from behind, in time
order) and one of the game's own camera along the loop.

Run:  python3 -I tools/figures/cykel_blad.py [tangent|pek|tangent_kille ...]
Out:  blender/cache/cykel/<run>/blad_<series>_<sida|bak>.png, blad_kameran_<n>.png
"""
import pathlib
import sys

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
BASE = ROOT / "blender" / "cache" / "cykel"


def sheet(files, cols, w, out, crop=None):
    if not files:
        return
    ims = []
    for f in files:
        im = Image.open(f).convert("RGB")
        if crop:
            W, H = im.size
            im = im.crop((int(W * crop[0]), int(H * crop[1]), int(W * crop[2]), int(H * crop[3])))
        h = round(im.size[1] * w / im.size[0])
        ims.append(im.resize((w, h), Image.LANCZOS))
    rows = (len(ims) + cols - 1) // cols
    h = ims[0].size[1]
    page = Image.new("RGB", (cols * w, rows * h), (20, 20, 20))
    for i, im in enumerate(ims):
        page.paste(im, ((i % cols) * w, (i // cols) * h))
    page.save(out)
    print(out, len(ims), "bilder")


def main():
    runs = sys.argv[1:] or [p.name for p in BASE.iterdir() if p.is_dir()]
    for run in runs:
        d = BASE / run
        for series in ("pa", "trampar", "svang", "av"):
            side = sorted(d.glob(f"*_{series}_sida.png"))
            back = sorted(d.glob(f"*_{series}_bak.png"))
            # the figure fills the middle of the pinned views: crop to it
            sheet(side, 4, 480, d / f"blad_{series}_sida.png", crop=(0.3, 0.1, 0.7, 0.92))
            sheet(back, 4, 480, d / f"blad_{series}_bak.png", crop=(0.3, 0.1, 0.7, 0.92))
        cam = [f for f in sorted(d.glob("[0-9]*.png")) if not f.name.endswith(("_sida.png", "_bak.png"))]
        for i in range(0, len(cam), 30):
            sheet(cam[i:i + 30], 6, 400, d / f"blad_kameran_{i // 30 + 1}.png")


if __name__ == "__main__":
    main()
