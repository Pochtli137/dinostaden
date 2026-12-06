"""Mapillary's detected objects (map features: points and traffic signs) over Stadsholmen from the z14 vector tiles.

    python3 -I tools/utseende/features.py

Out: src_assets/utseende/features/points.json, signs.json (value, lon, lat, first/last seen). Reuses the MVT decoder
in tools/mapillary/tiles_coverage.py.
"""
import json
import os
import sys
import urllib.request
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'mapillary'))
import common as C  # noqa: E402
import tiles_coverage as TC  # noqa: E402

BBOX = (18.0640, 59.3200, 18.0780, 59.3290)


def main():
    tok = C.token()
    x0, y1 = TC.tile_xy(BBOX[0], BBOX[1])
    x1, y0 = TC.tile_xy(BBOX[2], BBOX[3])
    for name, layer, out in (('mly_map_feature_point', 'point', 'points.json'),
                             ('mly_map_feature_traffic_sign', 'traffic_sign', 'signs.json')):
        pts = {}
        for tx in range(x0, x1 + 1):
            for ty in range(y0, y1 + 1):
                url = f'https://tiles.mapillary.com/maps/vtp/{name}/2/{TC.Z}/{tx}/{ty}?access_token={tok}'
                tile = urllib.request.urlopen(url, timeout=60).read()
                for p in TC.layer_points(tile, layer, tx, ty):
                    if BBOX[0] <= p['lon'] <= BBOX[2] and BBOX[1] <= p['lat'] <= BBOX[3]:
                        pts[p.get('id', (p['lon'], p['lat']))] = p
        L = list(pts.values())
        json.dump(L, open(os.path.join(C.SRC, 'features', out), 'w'))
        print(name, len(L))
        print(Counter(p.get('value') for p in L).most_common(40))


if __name__ == '__main__':
    main()
