"""Count Mapillary street-level images over Gamla stan (Stadsholmen) and where they are.

    python3 -I tools/mapillary/coverage.py

Reads MAPILLARY_TOKEN from .env. Writes src_assets/gamla-stan/mapillary_images.json (id, position,
camera type, capture date, compass angle) and prints a summary per named place.
"""
import json
import math
import os
import urllib.parse
import urllib.request
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TOKEN = next(l.split("=", 1)[1].strip() for l in open(os.path.join(ROOT, ".env")) if l.startswith("MAPILLARY_TOKEN="))
BBOX = (18.0640, 59.3200, 18.0780, 59.3290)   # lon/lat, Stadsholmen
PLACES = {
    "Storkyrkoskolan": (59.323526, 18.072604), "Stortorget": (59.324972, 18.070892),
    "Mårten Trotzigs gränd": (59.322937, 18.0727), "Västerlånggatan (mitt)": (59.32395, 18.0693),
    "Tyska brunnsplan": (59.323841, 18.072808), "Köpmantorget": (59.32512, 18.073719),
    "Järntorget": (59.322665, 18.073375), "Bollhustäppan": (59.325478, 18.072235),
    "Runstenen Prästgatan": (59.325099, 18.070211), "Lejonbacken": (59.327848, 18.07275),
    "Brända tomten": (59.324839, 18.072972), "Skeppsbron": (59.3245, 18.0755),
}
FIELDS = "id,geometry,captured_at,camera_type,compass_angle,is_pano,width,height,sequence,creator"


def get(url):
    req = urllib.request.Request(url, headers={"Authorization": "OAuth " + TOKEN})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def tiles(n=4):
    x0, y0, x1, y1 = BBOX
    for i in range(n):
        for j in range(n):
            yield (x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * j / n, x0 + (x1 - x0) * (i + 1) / n, y0 + (y1 - y0) * (j + 1) / n)


def fetch(b, imgs, depth=0):
    """Query one bbox; split it in four while the API returns a full page (the limit caps results)."""
    url = "https://graph.mapillary.com/images?" + urllib.parse.urlencode(
        {"fields": FIELDS, "bbox": ",".join(f"{v:.6f}" for v in b), "limit": 2000})
    data = get(url).get("data", [])
    if len(data) >= 2000 and depth < 6:
        x0, y0, x1, y1 = b
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        for q in ((x0, y0, mx, my), (mx, y0, x1, my), (x0, my, mx, y1), (mx, my, x1, y1)):
            fetch(q, imgs, depth + 1)
        return
    for im in data:
        imgs[im["id"]] = im


def main():
    imgs = {}
    for b in tiles():
        fetch(b, imgs)
    out = os.path.join(ROOT, "src_assets", "gamla-stan", "mapillary_images.json")
    json.dump(list(imgs.values()), open(out, "w"))
    years = Counter(int(im["captured_at"]) // 1000 // 31557600 + 1970 for im in imgs.values() if im.get("captured_at"))
    cams = Counter((im.get("camera_type") or "?") for im in imgs.values())
    print(f"images in Stadsholmen bbox: {len(imgs)}  sequences: {len({im.get('sequence') for im in imgs.values()})}")
    print("camera types:", dict(cams))
    print("years:", dict(sorted(years.items())))
    for name, (lat, lon) in PLACES.items():
        near = []
        for im in imgs.values():
            lo, la = im["geometry"]["coordinates"]
            dx = (lo - lon) * 111320 * math.cos(math.radians(lat))
            dy = (la - lat) * 110540
            dist = math.hypot(dx, dy)
            if dist < 25:
                near.append(im)
        pano = sum(1 for im in near if im.get("is_pano"))
        newest = max((int(im["captured_at"]) for im in near if im.get("captured_at")), default=0) // 1000 // 31557600 + 1970 if near else "-"
        print(f"  {name:26s} {len(near):4d} bilder inom 25 m ({pano} 360°), nyaste år {newest}")


if __name__ == "__main__":
    main()
