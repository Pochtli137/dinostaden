"""Photo survey of the street signs: Mapillary images that look at ten crossings in Gamla stan, downloaded to
src_assets/skyltar/survey/<place>/ with a perspective crop towards the crossing for the panoramas. Images are
CC BY-SA 4.0 (creator kept in meta.json); used only as reference, never shipped.

    python3 -I tools/skyltar/survey.py            # pick, download, crop
"""
import json
import math
import os
import sys
import urllib.request

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import osmdata as O  # noqa: E402

ROOT = O.ROOT
OUT = os.path.join(ROOT, 'src_assets', 'skyltar', 'survey')
TOKEN = next(l.split('=', 1)[1].strip() for l in open(os.path.join(ROOT, '.env')) if l.startswith('MAPILLARY_TOKEN='))

PLACES = [  # (id, osm node of the crossing)
    ('vlg_kakbrinken', 574234), ('stnyg_kakbrinken', 574318), ('ostlg_storahopare', 572655),
    ('kopmang_stortorget', 300161226), ('trotzig_vlg', 1777137327), ('kopmantorget', 1809117951),
    ('ferkens_skeppsbron', 572674), ('svartman_tyskabrinken', 33243449), ('trangsund_storkyrkobrinken', 574267),
    ('gasgrand_vlg', 574235), ('prastg_tyskabrinken', 574241), ('stnyg_yxsmed', 33243298),
]
FIELDS = 'id,captured_at,creator,is_pano,computed_compass_angle,compass_angle,computed_geometry,thumb_2048_url,thumb_original_url,width,height'


def get(url, raw=False):
    req = urllib.request.Request(url, headers={'Authorization': 'OAuth ' + TOKEN})
    b = urllib.request.urlopen(req, timeout=180).read()
    return b if raw else json.loads(b)


def bearing(dx, dz):
    """compass bearing (deg, 0 north, 90 east) of a game-frame vector"""
    return math.degrees(math.atan2(dx, -dz)) % 360


def pick(pos, imgs, n_persp=3, n_pano=2):
    c = []
    for m in imgs:
        x, z = O.ll2g(m['lat'], m['lon'])
        d = math.hypot(x - pos[0], z - pos[1])
        if not 4 < d < 22 or (m.get('quality_score') or 0) < 0.3:
            continue
        b = bearing(pos[0] - x, pos[1] - z)
        if m.get('is_pano'):
            c.append((0, d, m, b))
        else:
            off = abs((m['compass_angle'] - b + 180) % 360 - 180)
            if off < 30:
                c.append((1, d + off * 0.2 - m['captured_at'] / 1e12, m, b))
    persp = sorted([t for t in c if t[0] == 1], key=lambda t: t[1])[:n_persp]
    pano = sorted([t for t in c if t[0] == 0], key=lambda t: -t[2]['captured_at'])[:n_pano]
    return persp + pano


def crop_pano(path, heading_center, look_bearing, out, fov=80, W=1600, H=1200, pitch=8):
    im = np.asarray(Image.open(path).convert('RGB'))
    h, w = im.shape[:2]
    f = (W / 2) / math.tan(math.radians(fov / 2))
    xs, ys = np.meshgrid(np.arange(W) - W / 2 + 0.5, np.arange(H) - H / 2 + 0.5)
    # camera looking at yaw=look (rel to pano centre), pitch up
    yaw = math.radians((look_bearing - heading_center + 540) % 360 - 180)
    p = math.radians(pitch)
    vx, vy, vz = xs, -ys, np.full_like(xs, f)
    vy, vz = vy * math.cos(p) + vz * math.sin(p), -vy * math.sin(p) + vz * math.cos(p)
    lon = np.arctan2(vx, vz) + yaw
    lat = np.arctan2(vy, np.hypot(vx, vz))
    u = ((lon / (2 * math.pi) + 0.5) % 1.0) * w
    v = (0.5 - lat / math.pi) * h
    img = im[np.clip(v.astype(int), 0, h - 1), np.clip(u.astype(int), 0, w - 1)]
    Image.fromarray(img).save(out, quality=90)


def main():
    D = O.load()
    imgs = json.load(open(os.path.join(ROOT, 'src_assets', 'gamla-stan', 'mapillary_points.json')))
    allmeta = {}
    for pid, node in PLACES:
        pos = D['nodes'][str(node)]
        d = os.path.join(OUT, pid)
        os.makedirs(d, exist_ok=True)
        chosen = pick(pos, imgs)
        meta = []
        for kind, score, m, b in chosen:
            info = get(f'https://graph.mapillary.com/{m["id"]}?fields={FIELDS}')
            url = info.get('thumb_original_url') if info.get('is_pano') else info.get('thumb_2048_url')
            path = os.path.join(d, f'{m["id"]}.jpg')
            if not os.path.exists(path):
                open(path, 'wb').write(get(url, raw=True))
            x, z = O.ll2g(m['lat'], m['lon'])
            rec = dict(id=m['id'], pano=bool(info.get('is_pano')), creator=info['creator']['username'],
                       captured_at=info['captured_at'], dist=round(math.hypot(x - pos[0], z - pos[1]), 1),
                       bearing_to_crossing=round(b, 1), compass=info.get('computed_compass_angle', info.get('compass_angle')))
            if rec['pano']:
                crop_pano(path, rec['compass'], b, os.path.join(d, f'{m["id"]}_crop.jpg'))
            meta.append(rec)
            print(pid, rec)
        json.dump(meta, open(os.path.join(d, 'meta.json'), 'w'), indent=1)
        allmeta[pid] = meta
    json.dump(allmeta, open(os.path.join(OUT, 'meta.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()
