"""Each house's level on the hills, with its footprint, for the game (web/src/houselevels.js, terrain.js).

    python3 -I tools/terrain/house_levels.py            # Gamla stan
    DINO_REGION=skeppsholmen python3 -I tools/terrain/house_levels.py

Why: terrain.bin's house channel holds one level per house and the game reads it bilinearly from 1 m cells, so within
a metre or so of a party wall a vertex gets a blend of two houses' levels. Where the neighbours stand at different
levels (the island's streets climb) the facade's last metres, its windows, string courses, street signs and flower
boxes were sheared (Kim 2026-12-14, the corner Skomakargatan / Stortorget: a 1.6 m step). The game now gives every
city vertex near such a step the level of the house it belongs to, found by footprint.

Run after tools/terrain/build_terrain.py (and after anything that rewrites terrain.bin). It derives the levels from
terrain.bin itself, with the same rasterisation as build_terrain.py, so the two cannot disagree.

In:  web/public/assets/city/terrain.json, terrain.bin; blender/cache/city_plan.json (footprints as built)
Out: web/public/assets/city/terrain_houses.json
       { cell_note, houses: [{ id, y, p: [x0, z0, x1, z1, ...] }] }   game frame (x east, z south), metres, cm precision
     A house whose cells do not hold one level (the station's roof, a carved yard) is left out: the game keeps the
     texture there.
     The game asks for the file only in an area marked houseLevels: true in web/src/region.js; the smoke test fails
     where the mark and the file disagree.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CITY = os.path.join(ROOT, 'web/public/assets/city')
PLAN = os.path.join(ROOT, 'blender/cache/city_plan.json')
if os.environ.get('DINO_REGION'):
    CITY = os.path.join(ROOT, 'web/public/assets/regions', os.environ['DINO_REGION'])
    PLAN = os.path.join(ROOT, 'blender/cache/regions', os.environ['DINO_REGION'], 'city_plan.json')
TOL = 0.02   # m: a house's cells hold one level within this


def main():
    tm = json.load(open(os.path.join(CITY, 'terrain.json')))
    w, h, x0, z0, cell = tm['w'], tm['h'], tm['x0'], tm['z0'], tm['cell']
    raw = np.frombuffer(open(os.path.join(CITY, 'terrain.bin'), 'rb').read(), dtype='<u2').reshape(h, w, 2)
    top = raw[..., 1] * tm['scale'] + tm['offset']
    plan = json.load(open(PLAN))
    ids = list(plan['footprints'].keys())
    polys = [[(px, -py) for px, py in plan['footprints'][i]] for i in ids]
    # build_terrain.py's raster(): later footprints paint over earlier ones
    im = Image.new('I', (w, h), 0)
    d = ImageDraw.Draw(im)
    for k, poly in enumerate(polys):
        if len(poly) >= 3:
            d.polygon([((px - x0) / cell, (pz - z0) / cell) for px, pz in poly], fill=k + 1)
    lab = np.asarray(im)
    out, skipped = [], []
    for k, poly in enumerate(polys):
        v = top[lab == k + 1]
        if len(v) == 0:
            skipped.append((ids[k], 'no cells'))
            continue
        if float(v.max() - v.min()) > TOL:
            skipped.append((ids[k], 'cells from %.2f to %.2f m' % (v.min(), v.max())))
            continue
        ring = poly[:-1] if poly[0] == poly[-1] else poly
        out.append({'id': ids[k], 'y': round(float(np.median(v)), 3), 'p': [round(c, 2) for pt in ring for c in pt]})
    meta = {
        'note': 'tools/terrain/house_levels.py: per house its level in terrain.bin (the house channel) and its footprint, '
                'game frame; read by web/src/houselevels.js',
        'houses': out,
    }
    path = os.path.join(CITY, 'terrain_houses.json')
    with open(path, 'w') as f:
        json.dump(meta, f, separators=(',', ':'))
    print('%s: %d houses, %d left out, %d bytes' % (os.path.relpath(path, ROOT), len(out), len(skipped), os.path.getsize(path)))
    for s in skipped:
        print('  left out', s[0], s[1])
    print('the game reads it only where the area is marked houseLevels: true in web/src/region.js')


if __name__ == '__main__':
    sys.exit(main())
