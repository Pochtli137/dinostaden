"""Mapillary 360° images along a pilot view, with their SfM poses, for the photo-textured facade test.

    python3 -I tools/phototex/fetch.py [view] [--meta-only]

Picks the panoramas from src_assets/gamla-stan/mapillary_points.json (tools/mapillary/tiles_coverage.py) in a corridor
15 m behind to 70 m ahead of the game camera and within 8 m of its axis, asks the graph API for the computed pose
(computed_geometry, computed_rotation, computed_altitude) and the full-resolution url, and downloads the originals to
src_assets/gamla-stan/phototex/<view>/<id>.jpg. Writes meta.json next to them, and the SfM reconstructions the images
belong to (OpenSfM json, zlib) to phototex/sfm/<cluster>.bin for align.py. Images are CC BY-SA 4.0: creator and id are
kept for the credit.
"""
import json
import math
import os
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'pilot'))
import views as PV  # noqa: E402

TOKEN = next(l.split('=', 1)[1].strip() for l in open(os.path.join(ROOT, '.env')) if l.startswith('MAPILLARY_TOKEN='))
FIELDS = ('id,captured_at,creator,sequence,camera_type,camera_parameters,width,height,is_pano,'
          'computed_geometry,computed_rotation,computed_compass_angle,computed_altitude,altitude,atomic_scale,'
          'geometry,compass_angle,quality_score,sfm_cluster,mesh,thumb_original_url')


def get(url):
    req = urllib.request.Request(url, headers={'Authorization': 'OAuth ' + TOKEN})
    return urllib.request.urlopen(req, timeout=120).read()


def corridor(view, behind=15, ahead=70, half=8):
    v = PV.VIEWS[view]
    hx, hy = v['hero']
    h = math.radians(v['heading'])
    fx, fy = math.sin(h), math.cos(h)
    cx, cy = hx - PV.CAM['back'] * fx, hy - PV.CAM['back'] * fy
    pts = json.load(open(os.path.join(ROOT, 'src_assets/gamla-stan/mapillary_points.json')))
    out = []
    for q in pts:
        if not q.get('is_pano'):
            continue
        x, y = PV.ll2xy(q['lat'], q['lon'])
        a = (x - cx) * fx + (y - cy) * fy
        s = -(x - cx) * fy + (y - cy) * fx
        if -behind < a < ahead and abs(s) < half:
            out.append(q['id'])
    return out


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    view = args[0] if args else 'vasterlanggatan'
    d = os.path.join(ROOT, 'src_assets', 'gamla-stan', 'phototex', view)
    os.makedirs(d, exist_ok=True)
    ids = corridor(view)
    meta = []
    for i in range(0, len(ids), 50):
        chunk = ids[i:i + 50]
        r = json.loads(get(f'https://graph.mapillary.com/?ids={",".join(map(str, chunk))}&fields={FIELDS}'))
        meta += [r[str(k)] for k in chunk if str(k) in r]
    json.dump(meta, open(os.path.join(d, 'meta.json'), 'w'), indent=1)
    print(len(meta), 'images, meta in', d)
    sfm = os.path.join(ROOT, 'src_assets', 'gamla-stan', 'phototex', 'sfm')
    os.makedirs(sfm, exist_ok=True)
    for cid, url in {m['sfm_cluster']['id']: m['sfm_cluster']['url'] for m in meta if m.get('sfm_cluster')}.items():
        path = os.path.join(sfm, f'{cid}.bin')
        if not os.path.exists(path):
            open(path, 'wb').write(urllib.request.urlopen(url, timeout=180).read())
    if '--meta-only' in sys.argv:
        return
    for m in meta:
        path = os.path.join(d, f"{m['id']}.jpg")
        if os.path.exists(path) or not m.get('thumb_original_url'):
            continue
        open(path, 'wb').write(urllib.request.urlopen(m['thumb_original_url'], timeout=180).read())
        print('got', m['id'], m.get('width'), m.get('height'))


if __name__ == '__main__':
    main()
