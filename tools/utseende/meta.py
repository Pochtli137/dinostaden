"""Graph API metadata (computed pose, camera, sfm cluster) for every Mapillary image within 32 m of a street facade.

    python3 -I tools/utseende/meta.py

Input: src_assets/gamla-stan/mapillary_points.json (every image point over Stadsholmen from the z14 vector tiles,
tools/mapillary/tiles_coverage.py). Out: src_assets/utseende/meta/<chunk>.json (cached per 50 ids) and
src_assets/utseende/images_meta.json. The token is read from .env and never printed.
"""
import json
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from shapely.geometry import LineString, Point
from shapely.strtree import STRtree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402

FIELDS = ('id,captured_at,creator,sequence,camera_type,camera_parameters,width,height,is_pano,computed_geometry,'
          'computed_rotation,computed_compass_angle,computed_altitude,altitude,geometry,compass_angle,quality_score,'
          'sfm_cluster,atomic_scale')
TOK = C.token()


def get(url):
    for k in range(4):
        try:
            req = urllib.request.Request(url, headers={'Authorization': 'OAuth ' + TOK})
            return json.loads(urllib.request.urlopen(req, timeout=120).read())
        except Exception as e:  # noqa: BLE001
            err = type(e).__name__
            time.sleep(2 + 3 * k)
    raise RuntimeError('graph request failed: ' + err)


def main():
    walls = C.street_walls()
    segs = [LineString([w['a'], w['b']]) for w in walls]
    tree = STRtree(segs)
    pts = json.load(open(os.path.join(C.ROOT, 'src_assets/gamla-stan/mapillary_points.json')))
    keep = []
    for p in pts:
        x, y = C.ll2xy(p['lat'], p['lon'])
        if len(tree.query(Point(x, y).buffer(32))):
            keep.append(p['id'])
    print(len(pts), 'points,', len(keep), 'within 32 m of a street facade')
    d = os.path.join(C.SRC, 'meta')
    os.makedirs(d, exist_ok=True)
    chunks = [keep[i:i + 50] for i in range(0, len(keep), 50)]

    def job(k):
        path = os.path.join(d, f'{k:05d}.json')
        if os.path.exists(path):
            return
        ids = chunks[k]
        r = get(f'https://graph.mapillary.com/?ids={",".join(map(str, ids))}&fields={FIELDS}')
        json.dump([r[str(i)] for i in ids if str(i) in r], open(path, 'w'))

    t = time.time()
    with ThreadPoolExecutor(6) as ex:
        for n, _ in enumerate(ex.map(job, range(len(chunks)))):
            if n % 100 == 0:
                print(n, '/', len(chunks), f'{time.time() - t:.0f} s', flush=True)
    allm = []
    for k in range(len(chunks)):
        allm += json.load(open(os.path.join(d, f'{k:05d}.json')))
    json.dump(allm, open(os.path.join(C.SRC, 'images_meta.json'), 'w'))
    print(len(allm), 'images with metadata')


if __name__ == '__main__':
    main()
