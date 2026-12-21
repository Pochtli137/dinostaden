"""Sheets of the kick scooter at twice her running speed (web/scripts/spark_fart_prov.mjs, PROV=bilder).

One contact sheet per series and view, in time order, for looking at the movement frame by frame,
and one sheet for Kim, 1920 px wide: where it stands by Mormor's house, and the ride at top speed.

Run:  python3 -I tools/figures/spark_fart_blad.py [fart_bilder ...]
Out:  blender/cache/spark/<run>/blad_<series>_<view>.png, blad_kim.png
"""
import pathlib
import re
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[2]
BASE = ROOT / "blender" / "cache" / "spark"
# cells per row and the part of the picture kept (left, top, right, bottom as fractions), per series and view
LAYOUT = {
    ("tar_fart", "sida"): (6, (0.18, 0.12, 0.82, 0.92)),
    ("toppfart", "sida"): (6, (0.18, 0.12, 0.82, 0.92)),
    ("spark_i_fart", "sida"): (7, (0.25, 0.2, 0.75, 0.95)),
    ("broms", "sida"): (6, (0.18, 0.12, 0.82, 0.92)),
    ("fot_i_fart", "plats"): (7, None),
    ("fot_fran_stilla", "plats"): (8, None),
}


def font(size):
    for f in ("/System/Library/Fonts/Helvetica.ttc", "/System/Library/Fonts/Supplemental/Arial.ttf"):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            pass
    return ImageFont.load_default()


def cell(f, w, crop=None):
    im = Image.open(f).convert("RGB")
    if crop:
        W, H = im.size
        im = im.crop((int(W * crop[0]), int(H * crop[1]), int(W * crop[2]), int(H * crop[3])))
    return im.resize((w, round(im.size[1] * w / im.size[0])), Image.LANCZOS)


def sheet(files, cols, out, crop=None, width=1920):
    if not files:
        return
    w = width // cols
    ims = [cell(f, w, crop) for f in files]
    h = ims[0].size[1]
    rows = (len(ims) + cols - 1) // cols
    page = Image.new("RGB", (cols * w, rows * h), (20, 20, 20))
    for i, im in enumerate(ims):
        page.paste(im, ((i % cols) * w, (i // cols) * h))
    page.save(out)
    print(out, len(ims))


def kim(d, out):
    """Where it stands, then the ride at top speed: the game's camera, from the side, the turn, the cow."""
    W = 1920
    rows = []          # (caption, [(file, crop)])
    pick = lambda name, view, idx: [d / f"{name}_{i:02d}_{view}.png" for i in idx]
    if (d / "hemma.png").exists():
        rows.append(("Sparkcykeln utanför mormors hus (?shortcut=sparken&hjalte=tjej), och när hon tagit den med E", [(d / "hemma.png", None), (d / "hemma_pa.png", None)]))
    rows.append(("Från stilla, spelets kamera: 0,5 s, 1,0 s, 2,0 s och 3,0 s", [(f, None) for f in pick("tar_fart", "spel", (4, 9, 19, 29))]))
    rows.append(("I högsta fart (15 m/s), spelets kamera, var 0,3 s", [(f, None) for f in pick("toppfart", "spel", (1, 4, 7, 10))]))
    rows.append(("I högsta fart från sidan: en spark, bildruta 2, 9, 11, 13 och 19 av 26 (var sextiondels sekund)", [(f, (0.2, 0.12, 0.8, 0.95)) for f in pick("spark_i_fart", "sida", (2, 9, 11, 13, 19))]))
    rows.append(("Sväng i högsta fart bakifrån (D hålls nere): 0,3 s, 0,8 s, 1,3 s och 1,8 s", [(f, None) for f in pick("svang", "bak", (2, 7, 12, 17))]))
    rows.append(("En ko i vägen i högsta fart: hon plingar, saktar in, kon kliver undan (var 0,6 s)", [(f, None) for f in pick("ko", "plats", (1, 4, 7, 10))]))
    rows.append(("Bromsen (S) från högsta fart: 0,1 s, 0,4 s, 0,7 s och 1,0 s", [(f, (0.1, 0.05, 0.9, 0.95)) for f in pick("broms", "sida", (0, 3, 6, 9))]))
    fnt, pad = font(30), 46
    parts = []
    for cap, cells in rows:
        cells = [(f, c) for f, c in cells if f.exists()]
        if not cells:
            continue
        w = W // len(cells)
        ims = [cell(f, w, c) for f, c in cells]
        h = min(im.size[1] for im in ims)
        strip = Image.new("RGB", (W, h + pad), (20, 20, 20))
        for i, im in enumerate(ims):
            strip.paste(im.crop((0, 0, w, h)), (i * w, pad))
        ImageDraw.Draw(strip).text((14, 7), cap, fill=(235, 235, 235), font=fnt)
        parts.append(strip)
    if not parts:
        return
    page = Image.new("RGB", (W, sum(p.size[1] for p in parts)), (20, 20, 20))
    y = 0
    for p in parts:
        page.paste(p, (0, y))
        y += p.size[1]
    page.save(out)
    print(out, page.size)


for run in sys.argv[1:] or ["fart_bilder"]:
    d = BASE / run
    series = {}
    for f in sorted(d.glob("*_[0-9][0-9]_*.png")):
        m = re.match(r"(.+)_(\d\d)_(\w+)\.png$", f.name)
        if m:
            series.setdefault((m.group(1), m.group(3)), []).append(f)
    for (name, view), files in series.items():
        cols, crop = LAYOUT.get((name, view), (4, None))
        sheet(files, cols, d / f"blad_{name}_{view}.png", crop)
    if (d / "kim_fart_00_spel.png").exists() or (d / "fart_00_spel.png").exists() or (d / "hemma.png").exists():
        kim(d, d / "blad_kim.png")
    # the hen met at top speed: four frames from the place beside her line (the hen steps, she is level with it, past)
    hona = [d / f"hona_{i:02d}_plats.png" for i in (4, 10, 15, 18)]
    if all(f.exists() for f in hona):
        sheet(hona, 2, d / "blad_hona_fyra.png")
