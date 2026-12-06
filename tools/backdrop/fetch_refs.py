"""Reference photos for the backdrop's views (tools/backdrop/build_backdrop.py): for each border view, Mapillary images (CC BY-SA 4.0)
taken within 45 m of the spot and looking within 35 degrees of the view's heading, newest first.

    python3 -I tools/backdrop/fetch_refs.py      # needs MAPILLARY_TOKEN in .env (read-only app)

Out: src_assets/backdrop/mapillary/<view>_<id>.jpg and refs.json (id, creator, date, distance, compass).
"""
import json
import math
import os
import sys
import urllib.parse
import urllib.request

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'terrain'))
from build_terrain import from_game  # noqa: E402

OUT = os.path.join(ROOT, 'src_assets', 'backdrop', 'mapillary')
# the views in web/src/tests/vyer.mjs SET=kuliss: name, x, z, heading (0 north, 90 east)
VIEWS = [('k_slussen', 190, 405, 205), ('k_riddarholmsbron', -272, -38, 232), ('k_slottskajen', 140, -325, 18),
         ('k_skeppsholmen', 295, -60, 80), ('k_mynttorget', -80, -215, 345),
         # the near shores (build_near.py), with vyer.mjs VIEWS
         ('n_riddarholmen', -280, -60, 250), ('n_helgeandsholmen', 8, -286, 300), ('n_slussen_v', 133, 419, 205),
         ('n_blasieholmen', 146, -342, 40), ('n_sodermalm', 190, 446, 149)]
# Slussen was rebuilt until 2025: only photos from SINCE on (an ISO date, default 2023-06-01); a panorama is cropped
# to 90 degrees around the view's heading when no flat photo is near enough
SINCE = os.environ.get('SINCE', '2023-06-01')
ONLY = os.environ.get('ONLY', '').split(',') if os.environ.get('ONLY') else None


def token():
    for line in open(os.path.join(ROOT, '.env')):
        if line.startswith('MAPILLARY_TOKEN='):
            return line.split('=', 1)[1].strip().strip('"')
    raise SystemExit('MAPILLARY_TOKEN saknas i .env')


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'backdrop-refs/1.0'}), timeout=60) as r:
        return r.read()


def main():
    tok = token()
    os.makedirs(OUT, exist_ok=True)
    refs = {}
    old = json.load(open(os.path.join(OUT, 'refs.json'))) if os.path.exists(os.path.join(OUT, 'refs.json')) else {}
    refs.update(old)
    for name, x, z, hd in VIEWS:
        if ONLY and name not in ONLY:
            continue
        lon, lat = from_game(np.array([x]), np.array([z]))
        lon, lat = float(lon[0]), float(lat[0])
        R = float(os.environ.get('RADIUS', 45))
        dlat, dlon = R / 111320, R / (111320 * math.cos(math.radians(lat)))
        q = urllib.parse.urlencode({'access_token': tok, 'fields': 'id,computed_compass_angle,captured_at,creator,is_pano,thumb_1024_url,computed_geometry',
                                    'bbox': f'{lon - dlon},{lat - dlat},{lon + dlon},{lat + dlat}', 'limit': 500,
                                    'start_captured_at': SINCE + 'T00:00:00Z'})
        data = json.loads(get('https://graph.mapillary.com/images?' + q)).get('data', [])
        good = []
        for d in data:
            if d.get('computed_compass_angle') is None or not d.get('thumb_1024_url'):
                continue
            dh = 0 if d.get('is_pano') else abs((d['computed_compass_angle'] - hd + 180) % 360 - 180)
            if dh > 35:
                continue
            c = (d.get('computed_geometry') or {}).get('coordinates')
            dist = math.hypot((c[0] - lon) / dlon * R, (c[1] - lat) / dlat * R) if c else None
            good.append((d['captured_at'], dh, dist, d))
        good.sort(key=lambda g: (bool(g[3].get('is_pano')), -g[0]))
        refs[name] = []
        for cap, dh, dist, d in good[:3]:
            f = os.path.join(OUT, f"{name}_{d['id']}.jpg")
            if not os.path.exists(f):
                if d.get('is_pano'):   # equirect, column 0.5 = the camera's compass: 90 degrees around the heading
                    from PIL import Image
                    import io
                    im = Image.open(io.BytesIO(get(json.loads(get(f"https://graph.mapillary.com/{d['id']}?access_token={tok}&fields=thumb_2048_url"))['thumb_2048_url'])))
                    W, H = im.size
                    c = (0.5 + ((hd - d['computed_compass_angle'] + 180) % 360 - 180) / 360) * W
                    im = im.crop((0, 0, W * 2, H)) if False else im
                    strip = Image.new('RGB', (W * 2, H))
                    strip.paste(im, (0, 0))
                    strip.paste(im, (W, 0))
                    c = c % W + W / 2
                    strip.crop((int(c - W / 8), int(H * 0.28), int(c + W / 8), int(H * 0.66))).save(f, quality=90)
                else:
                    open(f, 'wb').write(get(d['thumb_1024_url']))
            refs[name].append(dict(id=d['id'], pano=bool(d.get('is_pano')), creator=(d.get('creator') or {}).get('username'), captured_at=cap, heading_off=round(dh),
                                   dist_m=round(dist) if dist else None, file=os.path.basename(f)))
        print(name, len(data), 'bilder i rutan,', len(good), 'åt rätt håll')
    json.dump(refs, open(os.path.join(OUT, 'refs.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()
