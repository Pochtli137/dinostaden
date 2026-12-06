"""Every Mapillary image point over Stadsholmen, read from the vector tiles (the bbox search in the graph API hands out a
different sample on every run, see TODO.md), and the count per named place.

    python3 -I tools/mapillary/tiles_coverage.py

Reads MAPILLARY_TOKEN from .env. Writes src_assets/gamla-stan/mapillary_points.json: id, lon, lat, captured_at (ms),
compass_angle, is_pano, sequence_id. The z14 layer `image` holds every image as a point; the decoder below is the
minimum of the Mapbox Vector Tile spec (points only).
"""
import json
import math
import os
import urllib.request
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TOKEN = next(l.split("=", 1)[1].strip() for l in open(os.path.join(ROOT, ".env")) if l.startswith("MAPILLARY_TOKEN="))
BBOX = (18.0640, 59.3200, 18.0780, 59.3290)   # lon/lat, Stadsholmen
Z = 14
PLACES = {
    "Storkyrkoskolan": (59.323526, 18.072604), "Stortorget": (59.324972, 18.070892),
    "Mårten Trotzigs gränd": (59.322937, 18.0727), "Västerlånggatan (mitt)": (59.32450, 18.06995),
    "Tyska brunnsplan": (59.323841, 18.072808), "Köpmantorget": (59.32512, 18.073719),
    "Järntorget": (59.322665, 18.073375), "Bollhustäppan": (59.325478, 18.072235),
    "Runstenen Prästgatan": (59.325099, 18.070211), "Lejonbacken": (59.327848, 18.07275),
    "Brända tomten": (59.324839, 18.072972), "Obelisken": (59.325867, 18.071506),
    "Den Gyldene Freden": (59.323103, 18.073793), "Storkyrkan": (59.325733, 18.070335),
    "Skeppsbron": (59.3245, 18.0755),
}


def varint(b, i):
    v = s = 0
    while True:
        c = b[i]
        i += 1
        v |= (c & 0x7F) << s
        s += 7
        if c < 0x80:
            return v, i


def fields(b):
    """(field number, wire type, value) for one protobuf message; length-delimited values come back as bytes."""
    i = 0
    while i < len(b):
        key, i = varint(b, i)
        f, w = key >> 3, key & 7
        if w == 0:
            v, i = varint(b, i)
        elif w == 2:
            n, i = varint(b, i)
            v, i = b[i:i + n], i + n
        elif w == 1:
            v, i = b[i:i + 8], i + 8
        elif w == 5:
            v, i = b[i:i + 4], i + 4
        else:
            raise ValueError(f"wire type {w}")
        yield f, w, v


def packed(b):
    out, i = [], 0
    while i < len(b):
        v, i = varint(b, i)
        out.append(v)
    return out


def zz(n):
    return (n >> 1) ^ -(n & 1)


def value(b):
    import struct
    for f, w, v in fields(b):
        if f == 1:
            return v.decode()
        if f == 2:
            return struct.unpack("<f", v)[0]
        if f == 3:
            return struct.unpack("<d", v)[0]
        if f in (4, 5):
            return v
        if f == 6:
            return zz(v)
        if f == 7:
            return bool(v)


def layer_points(tile, name, tx, ty):
    for f, _, lb in fields(tile):
        if f != 3:
            continue
        lname, keys, vals, feats, extent = None, [], [], [], 4096
        for g, _, v in fields(lb):
            if g == 1:
                lname = v.decode()
            elif g == 2:
                feats.append(v)
            elif g == 3:
                keys.append(v.decode())
            elif g == 4:
                vals.append(value(v))
            elif g == 5:
                extent = v
        if lname != name:
            continue
        for fb in feats:
            tags, geom = [], []
            for g, _, v in fields(fb):
                if g == 2:
                    tags = packed(v)
                elif g == 4:
                    geom = packed(v)
            props = {keys[tags[k]]: vals[tags[k + 1]] for k in range(0, len(tags), 2)}
            x = y = 0
            k = 0
            while k < len(geom):   # MoveTo commands; points layer
                cmd, cnt = geom[k] & 7, geom[k] >> 3
                k += 1
                for _ in range(cnt):
                    x += zz(geom[k])
                    y += zz(geom[k + 1])
                    k += 2
                    if cmd == 1:
                        n = 2 ** Z
                        lon = (tx + x / extent) / n * 360 - 180
                        lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (ty + y / extent) / n))))
                        yield dict(props, lon=lon, lat=lat)


def tile_xy(lon, lat):
    n = 2 ** Z
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)


def main():
    x0, y1 = tile_xy(BBOX[0], BBOX[1])
    x1, y0 = tile_xy(BBOX[2], BBOX[3])
    pts = {}
    for tx in range(x0, x1 + 1):
        for ty in range(y0, y1 + 1):
            url = f"https://tiles.mapillary.com/maps/vtp/mly1_public/2/{Z}/{tx}/{ty}?access_token={TOKEN}"
            tile = urllib.request.urlopen(url, timeout=60).read()
            for p in layer_points(tile, "image", tx, ty):
                if BBOX[0] <= p["lon"] <= BBOX[2] and BBOX[1] <= p["lat"] <= BBOX[3]:
                    pts[p["id"]] = p
    out = os.path.join(ROOT, "src_assets", "gamla-stan", "mapillary_points.json")
    json.dump(list(pts.values()), open(out, "w"))
    years = Counter(int(p["captured_at"]) // 1000 // 31557600 + 1970 for p in pts.values() if p.get("captured_at"))
    print(f"images in the Stadsholmen box: {len(pts)}  sequences: {len({p.get('sequence_id') for p in pts.values()})}"
          f"  360°: {sum(1 for p in pts.values() if p.get('is_pano'))}")
    print("years:", dict(sorted(years.items())))
    for name, (lat, lon) in PLACES.items():
        near = [p for p in pts.values()
                if math.hypot((p["lon"] - lon) * 111320 * math.cos(math.radians(lat)), (p["lat"] - lat) * 110540) < 25]
        pano = sum(1 for p in near if p.get("is_pano"))
        newest = max((int(p["captured_at"]) // 1000 // 31557600 + 1970 for p in near if p.get("captured_at")), default="-")
        print(f"  {name:26s} {len(near):4d} bilder inom 25 m ({pano} 360°), nyaste år {newest}")


if __name__ == "__main__":
    main()
