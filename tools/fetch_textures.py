"""Download the CC0 PBR textures the city uses from Poly Haven (polyhaven.com) and write web-ready copies.

    python3 tools/fetch_textures.py

Sources land in src_assets/polyhaven/<name>/ (git-ignored); the game gets
web/public/assets/tex/<name>_{diff,nor,rough}.webp, resized to the size listed below.
Blender reads the sources (full 1k/2k JPGs) for the bake.
"""
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "src_assets", "polyhaven")
OUT = os.path.join(ROOT, "web", "public", "assets", "tex")

# name: (download resolution, web size)
TEXTURES = {
    "asphalt_02": ("2k", 1024),
    "concrete_pavement": ("2k", 1024),
    "brushed_concrete": ("1k", 512),
    "brick_wall_09": ("1k", 1024),
    "painted_plaster_wall": ("1k", 512),
    "white_stucco": ("1k", 512),
    "plastered_wall": ("1k", 512),
    "laminate_floor": ("1k", 1024),
    "herringbone_parquet": ("1k", 1024),
    "floor_tiles_06": ("1k", 512),
    "grey_tiles": ("1k", 512),
    "clay_roof_tiles": ("1k", 1024),
    "roof_slates_02": ("1k", 1024),
    "leafy_grass": ("1k", 1024),
    "concrete_tile_facade": ("1k", 1024),
    "kitchen_wood": ("1k", 512),
    "wood_floor": ("1k", 512),
    "denim_fabric": ("1k", 512),
    "rusty_painted_metal": ("1k", 512),
}
MAPS = {"diff": "Diffuse", "nor": "nor_gl", "rough": "Rough"}


def curl(url, path):
    subprocess.run(["curl", "-sfL", "-A", "Mozilla/5.0", url, "-o", path], check=True)


def fetch(name):
    res, web = TEXTURES[name]
    d = os.path.join(SRC, name)
    os.makedirs(d, exist_ok=True)
    meta = os.path.join(d, "files.json")
    if not os.path.exists(meta):
        curl(f"https://api.polyhaven.com/files/{name}", meta)
    files = json.load(open(meta))
    for short, key in MAPS.items():
        src = os.path.join(d, f"{short}.jpg")
        if not os.path.exists(src):
            entry = (files.get(key) or files["col_1"])[res]
            url = (entry.get("jpg") or entry.get("png"))["url"]
            curl(url, src)
        dst = os.path.join(OUT, f"{name}_{short}.webp")
        if not os.path.exists(dst):
            im = Image.open(src)
            im = im.convert("L") if short == "rough" else im.convert("RGB")
            im.resize((web, web), Image.LANCZOS).save(dst, "WEBP", quality=88 if short != "nor" else 92, method=6)
    return name


def main():
    os.makedirs(OUT, exist_ok=True)
    with ThreadPoolExecutor(8) as ex:
        for n in ex.map(fetch, TEXTURES):
            print("ok", n, flush=True)
    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print(f"web textures: {total / 1e6:.1f} MB")


if __name__ == "__main__":
    sys.exit(main())
