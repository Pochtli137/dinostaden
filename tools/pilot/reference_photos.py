"""The real photo for each pilot view: the Mapillary images standing nearest the game camera and looking at the hero.

    python3 -I tools/pilot/reference_photos.py [view ...]

Needs src_assets/gamla-stan/mapillary_points.json (tools/mapillary/tiles_coverage.py) and MAPILLARY_TOKEN in .env.
For each view, ranks the points by distance to the camera's ground point, how far the hero is off the image's centre
(360° images face every way) and age, downloads the best few at 2048 px to src_assets/gamla-stan/mapillary_ref/, and
renders each as a 50° vertical, 16:9 view aimed at the hero's chest (360° images are reprojected; flat ones are cropped
and scaled when their field of view allows). Output blender/cache/pilot_photo_<view>_<rank>.jpg plus a json line per
candidate with creator and id for the CC BY-SA credit.
"""
import json
import math
import os
import sys
import urllib.request

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TOKEN = next(l.split("=", 1)[1].strip() for l in open(os.path.join(ROOT, ".env")) if l.startswith("MAPILLARY_TOKEN="))
RAW = json.load(open(os.path.join(ROOT, "tools/pilot/views.json")))
O = (RAW["origin"]["lat"], RAW["origin"]["lon"])
REF = os.path.join(ROOT, "src_assets/gamla-stan/mapillary_ref")
CACHE = os.path.join(ROOT, "blender/cache")
W, H = 1600, 900
EYE = 2.3   # a 360° camera on a helmet or a pole; flat images are phones at about 1.6 m


def xy(lat, lon):
    return ((lon - O[1]) * 111320 * math.cos(math.radians(O[0])), (lat - O[0]) * 110540)


def load_views():
    """The pilot agent's views.json: a list of views with the hero's lat/lon and heading; `extra` views are skipped."""
    views = {}
    for v in RAW["views"]:
        if v.get("extra"):
            continue
        hx, hy = xy(v["lat"], v["lon"])
        h = math.radians(v["heading"])
        views[v["name"]] = dict(heading=v["heading"], hero_xy=[hx, hy],
                                cam_xy=[hx - math.sin(h) * v["back"], hy - math.cos(h) * v["back"]])
    return views


AIM = RAW["camera"]["look_z"]


def get(url):
    req = urllib.request.Request(url, headers={"Authorization": "OAuth " + TOKEN})
    return urllib.request.urlopen(req, timeout=90).read()


def angdiff(a, b):
    return abs((a - b + 180) % 360 - 180)


def candidates(view, pts, k):
    cx, cy = view["cam_xy"]
    hx, hy = view["hero_xy"]
    out = []
    for p in pts:
        px, py = xy(p["lat"], p["lon"])
        d_cam = math.hypot(px - cx, py - cy)
        d_hero = math.hypot(hx - px, hy - py)
        if d_cam > 14 or d_hero < 3:
            continue
        bearing = math.degrees(math.atan2(hx - px, hy - py)) % 360
        off = 0 if p.get("is_pano") else angdiff(p.get("compass_angle", 0), bearing)
        if off > 25:
            continue
        # does the image look the way the game does? the view's heading against the image's line to the hero
        look = angdiff(bearing, view["heading"])
        if look > 35:
            continue
        year = int(p["captured_at"]) / 1000 / 31557600 + 1970
        score = d_cam + off * 0.15 + look * 0.1 + max(0, 2024 - year) * 0.8
        out.append((score, p, bearing, d_hero))
    out.sort(key=lambda t: t[0])
    return out[:k]


def equirect_view(img, yaw_img, bearing, pitch, fov_v=50.0):
    """Perspective view out of an equirectangular image whose centre column faces `yaw_img` (compass)."""
    src = np.asarray(img.convert("RGB"), dtype=np.float32)
    sh, sw = src.shape[:2]
    f = (H / 2) / math.tan(math.radians(fov_v / 2))
    u, v = np.meshgrid(np.arange(W) - W / 2 + 0.5, np.arange(H) - H / 2 + 0.5)
    # camera frame: x right, y up, z forward; rotate by pitch then yaw
    x, y, z = u, -v, np.full_like(u, f)
    p = math.radians(pitch)
    y, z = y * math.cos(p) + z * math.sin(p), -y * math.sin(p) + z * math.cos(p)
    lon = np.degrees(np.arctan2(x, z)) + (bearing - yaw_img)
    lat = np.degrees(np.arctan2(y, np.hypot(x, z)))
    sx = ((lon / 360 + 0.5) % 1.0) * sw
    sy = (0.5 - lat / 180) * sh
    x0 = np.clip(sx.astype(int), 0, sw - 1)
    y0 = np.clip(sy.astype(int), 0, sh - 1)
    x1 = (x0 + 1) % sw
    y1 = np.clip(y0 + 1, 0, sh - 1)
    fx, fy = (sx - np.floor(sx))[..., None], (sy - np.floor(sy))[..., None]
    out = (src[y0, x0] * (1 - fx) * (1 - fy) + src[y0, x1] * fx * (1 - fy) +
           src[y1, x0] * (1 - fx) * fy + src[y1, x1] * fx * fy)
    return Image.fromarray(out.clip(0, 255).astype(np.uint8))


def flat_view(img):
    """A flat photo cropped to 16:9 around its centre (its own field of view, usually wider than 50°)."""
    w, h = img.size
    if w / h > W / H:
        nw = int(h * W / H)
        img = img.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = int(w * H / W)
        img = img.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    return img.resize((W, H), Image.LANCZOS)


def main():
    os.makedirs(REF, exist_ok=True)
    pts = json.load(open(os.path.join(ROOT, "src_assets/gamla-stan/mapillary_points.json")))
    views = load_views()
    for name in sys.argv[1:] or list(views):
        view = views[name]
        for rank, (score, p, bearing, d_hero) in enumerate(candidates(view, pts, 4)):
            meta = json.loads(get(f"https://graph.mapillary.com/{p['id']}?fields=id,thumb_2048_url,computed_compass_angle,"
                                  "compass_angle,computed_geometry,captured_at,is_pano,camera_type,width,height,creator"))
            path = os.path.join(REF, f"{p['id']}.jpg")
            if not os.path.exists(path):
                open(path, "wb").write(urllib.request.urlopen(meta["thumb_2048_url"], timeout=90).read())
            img = Image.open(path)
            yaw = meta.get("computed_compass_angle", meta.get("compass_angle", 0))
            if meta.get("is_pano"):
                pitch = -math.degrees(math.atan2(EYE - AIM, d_hero))
                out = equirect_view(img, yaw, bearing, pitch)
            else:
                out = flat_view(img)
            out.save(os.path.join(CACHE, f"pilot_photo_{name}_{rank}.jpg"), quality=90)
            year = int(meta["captured_at"]) / 1000 / 31557600 + 1970
            print(json.dumps(dict(view=name, rank=rank, id=meta["id"], creator=(meta.get("creator") or {}).get("username"),
                                  year=round(year, 1), pano=meta.get("is_pano"), camera=meta.get("camera_type"),
                                  size=[meta.get("width"), meta.get("height")], score=round(score, 1),
                                  to_hero_m=round(d_hero, 1), off_heading=round(angdiff(bearing, view["heading"]), 1)),
                             ensure_ascii=False))


if __name__ == "__main__":
    main()
