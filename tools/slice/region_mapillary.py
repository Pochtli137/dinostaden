"""Reference photos for the region from Mapillary (CC BY-SA 4.0), for comparing the built island with the real one.

    python3 -I tools/slice/region_mapillary.py              # reads MAPILLARY_TOKEN from .env, never prints it

Per place (game frame x, z): the images within about 30 m, the newest non-panorama ones first, up to N per place.
Writes src_assets/regions/skeppsholmen/mapillary/<place>_<id>.jpg and refs.json (id, place, game x z, heading, date,
author, url). The headings are Mapillary's computed_compass_angle (degrees from north, clockwise), which is the game's
heading convention (0 = north = -z).
"""
import json
import math
import os
import sys
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import regions   # noqa: E402
sys.path.insert(0, os.path.join(regions.ROOT, 'tools', 'pilot'))
import views as PV   # noqa: E402

RP = regions.paths('skeppsholmen')
OUT = os.path.join(RP['src'], 'mapillary')
N = 3
PLACES = {   # game frame (x east, z south)
    'farjelaget': (1040.0, 2.0),
    'svensksundsparken': (900.0, -15.0),
    'langa-raden': (930.0, 18.0),
    'kyrkan': (640.0, -175.0),
    'af-chapman': (558.0, -30.0),
    'kastellet': (1080.0, 262.0),
    'kastellholmen': (1050.0, 300.0),
    'kastellholmsbron': (965.0, 140.0),
    'moderna-museet': (800.0, -165.0),
    'tyghuset': (700.0, -240.0),
    'holmamiralens-torg': (760.0, -50.0),
    'amiralitetshuset': (575.0, -80.0),
    'chapman-kaj': (566.0, -40.0),
    'kyrkan-ost': (700.0, -150.0),
    'kastellholmen-norr': (1040.0, 200.0),
}


def token():
    env = os.path.join(regions.ROOT, '.env')
    if not os.path.exists(env):   # a worktree: the main checkout's, beside the linked src_assets
        env = os.path.join(os.path.dirname(os.path.realpath(os.path.join(regions.ROOT, 'src_assets'))), '.env')
    for line in open(env):
        if line.startswith('MAPILLARY_TOKEN='):
            return line.split('=', 1)[1].strip().strip('"')
    raise SystemExit('no MAPILLARY_TOKEN in .env')


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'dinostaden-build/1.0'}), timeout=60) as r:
        return r.read()


def main():
    tk = token()
    os.makedirs(OUT, exist_ok=True)
    refs = []
    for place, (x, z) in PLACES.items():
        lat, lon = PV.xy2ll(x, -z)
        d = 0.00035
        fields = 'id,thumb_1024_url,computed_geometry,computed_compass_angle,captured_at,is_pano,creator'
        q = urllib.parse.urlencode(dict(access_token=tk, fields=fields, bbox=f'{lon - d * 2},{lat - d},{lon + d * 2},{lat + d}', limit=200))
        try:
            data = json.loads(get('https://graph.mapillary.com/images?' + q))['data']
        except Exception as e:
            print(place, 'failed', type(e).__name__)
            continue
        data = [im for im in data if im.get('thumb_1024_url') and im.get('computed_geometry') and im.get('computed_compass_angle') is not None]
        data.sort(key=lambda im: (bool(im.get('is_pano')), -int(im.get('captured_at') or 0)))
        got = 0
        for im in data:
            if got >= N:
                break
            lon_i, lat_i = im['computed_geometry']['coordinates']
            gx, gy = PV.ll2xy(lat_i, lon_i)
            f = os.path.join(OUT, f"{place}_{im['id']}.jpg")
            if not os.path.exists(f):
                open(f, 'wb').write(get(im['thumb_1024_url']))
            refs.append(dict(id=im['id'], place=place, x=round(gx, 2), z=round(-gy, 2), heading=round(im['computed_compass_angle'], 1),
                             date=int(im.get('captured_at') or 0), pano=bool(im.get('is_pano')),
                             author=(im.get('creator') or {}).get('username'), file=os.path.basename(f),
                             url=f"https://www.mapillary.com/app/?pKey={im['id']}"))
            got += 1
        print(place, len(data), 'images near,', got, 'kept')
    json.dump(refs, open(os.path.join(OUT, 'refs.json'), 'w'), indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main()
