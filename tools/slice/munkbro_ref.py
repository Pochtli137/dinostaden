"""Reference street pictures along Munkbron, Munkbroleden, the station, Mälartorget, Kornhamnstorg and Slussen
(docs/munkbroleden-slussen.md): the newest Mapillary images near a list of points, with their dates.

    python3 -I tools/slice/munkbro_ref.py            # src_assets/munkbro-slussen/mly/<point>_<n>_<date>_<id>.jpg, index.json

Every image point comes from the vector tiles (the graph API's bbox search hands out a different sample each run),
the pose and the picture from the graph API. Reads MAPILLARY_TOKEN from .env (this checkout's or the main one's) and
never prints it. Images are CC BY-SA 4.0 (Mapillary contributors): references only, not shipped.
"""
import json
import math
import os
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'utseende'))
import common as UC  # noqa: E402

OUT = os.path.join(ROOT, 'src_assets', 'munkbro-slussen', 'mly')
BBOX = (18.0610, 59.3185, 18.0780, 59.3280)
Z = 14
# name: (x, z) in the game's frame, radius m
POINTS = {
    'riddarhustorget': (-262, -20, 25), 'munkbron_n': (-232, 30, 22), 'munkbron_s': (-215, 80, 22),
    'leden_n': (-222, 110, 18), 'leden_mitt': (-200, 160, 18), 'station_n': (-188, 195, 14),
    'station_entre': (-176, 228, 14), 'malartorget': (-145, 195, 16), 'malartorget_kaj': (-150, 240, 16),
    'munkbrohamnen': (-245, 215, 22), 'riddarholmen_entre': (-236, 240, 18), 'under_bron': (-225, 265, 20),
    'kornhamn_v': (-80, 280, 20), 'kornhamn_mitt': (-10, 285, 20), 'kornhamn_o': (45, 300, 20),
    'slussplan_v': (95, 330, 20), 'slussplan': (150, 345, 20), 'slussbron_n': (185, 380, 22),
    'slussbron_mitt': (165, 430, 25), 'slussbron_s': (135, 490, 25), 'vattentorget': (100, 400, 35),
    'skeppsbron_s': (215, 330, 20), 'centralbron': (-225, 180, 14), 'centralbron_s': (-195, 300, 25),
    'sodermalmstorg': (40, 540, 30),
}


def token():
    for p in (os.path.join(ROOT, '.env'), os.path.expanduser('~/Projects/dinostaden/.env')):
        if os.path.exists(p):
            return next(l.split('=', 1)[1].strip() for l in open(p) if l.startswith('MAPILLARY_TOKEN='))
    raise SystemExit('no .env with MAPILLARY_TOKEN')


def tiles_module(tok):
    """tools/mapillary/tiles_coverage.py's decoder; it reads the token at import from ROOT/.env, so give it ours."""
    src = open(os.path.join(ROOT, 'tools', 'mapillary', 'tiles_coverage.py')).read()
    src = src.replace('TOKEN = next(', 'TOKEN = None if True else next(')
    mod = type(sys)('tiles_coverage')
    mod.__file__ = os.path.join(ROOT, 'tools', 'mapillary', 'tiles_coverage.py')
    exec(compile(src, 'tiles_coverage.py', 'exec'), mod.__dict__)
    return mod


def get(url, tries=4):
    for k in range(tries):
        try:
            return urllib.request.urlopen(url, timeout=60).read()
        except Exception:
            if k == tries - 1:
                raise
            time.sleep(2 + 3 * k)


def main(per=4):
    tok = token()
    T = tiles_module(tok)
    os.makedirs(OUT, exist_ok=True)
    pts_file = os.path.join(os.path.dirname(OUT), 'mapillary_points.json')
    if os.path.exists(pts_file):
        pts = json.load(open(pts_file))
    else:
        x0, y1 = T.tile_xy(BBOX[0], BBOX[1])
        x1, y0 = T.tile_xy(BBOX[2], BBOX[3])
        seen = {}
        for tx in range(x0, x1 + 1):
            for ty in range(y0, y1 + 1):
                tile = get(f'https://tiles.mapillary.com/maps/vtp/mly1_public/2/{Z}/{tx}/{ty}?access_token={tok}')
                for p in T.layer_points(tile, 'image', tx, ty):
                    if BBOX[0] <= p['lon'] <= BBOX[2] and BBOX[1] <= p['lat'] <= BBOX[3]:
                        seen[p['id']] = p
        pts = list(seen.values())
        json.dump(pts, open(pts_file, 'w'))
    for p in pts:
        x, y = UC.ll2xy(p['lat'], p['lon'])
        p['x'], p['z'] = x, -y
    print(f'{len(pts)} image points in the box')
    index = []
    for name, (px, pz, r) in POINTS.items():
        near = [p for p in pts if math.hypot(p['x'] - px, p['z'] - pz) < r and p.get('captured_at')]
        near.sort(key=lambda p: -int(p['captured_at']))
        years = {}
        for p in near:
            yr = time.gmtime(int(p['captured_at']) / 1000).tm_year
            years[yr] = years.get(yr, 0) + 1
        picked, seqs = [], set()
        for p in near:           # the newest, one per sequence, panoramas welcome
            if p.get('sequence_id') in seqs:
                continue
            seqs.add(p.get('sequence_id'))
            picked.append(p)
            if len(picked) >= per:
                break
        print(f'{name:20s} {len(near):5d} near, years {dict(sorted(years.items()))}')
        for k, p in enumerate(picked):
            meta = json.loads(get(f"https://graph.mapillary.com/{p['id']}?fields=id,captured_at,computed_compass_angle,"
                                  f"compass_angle,computed_geometry,geometry,is_pano,thumb_2048_url,creator&access_token={tok}"))
            date = time.strftime('%Y-%m-%d', time.gmtime(int(meta['captured_at']) / 1000))
            fn = f'{name}_{k}_{date}_{p["id"]}.jpg'
            url = meta.get('thumb_2048_url')
            if url and not os.path.exists(os.path.join(OUT, fn)):
                open(os.path.join(OUT, fn), 'wb').write(get(url))
            g = (meta.get('computed_geometry') or meta.get('geometry'))['coordinates']
            x, y = UC.ll2xy(g[1], g[0])
            index.append(dict(point=name, file=fn, id=p['id'], date=date, x=round(x, 1), z=round(-y, 1), pano=bool(meta.get('is_pano')),
                              compass=meta.get('computed_compass_angle', meta.get('compass_angle')),
                              creator=(meta.get('creator') or {}).get('username')))
    json.dump(index, open(os.path.join(OUT, 'index.json'), 'w'), indent=1, ensure_ascii=False)
    print(f'{len(index)} pictures in {OUT}')


if __name__ == '__main__':
    main()
