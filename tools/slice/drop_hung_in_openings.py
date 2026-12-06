"""Take the pictures and mirrors out of the doorways of the built island (2026-11-22).

    python3 -I tools/slice/drop_hung_in_openings.py [city dir] [--dry]     (default web/public/assets/city; the tiles per room from its manifest)

Layout.fits (tools/slice/build_level.py) let hung items past the keep-out zones until 2026-11-22: a room's edge runs
straight across its partition's opening, and the wall slots are sorted nearest the opening first, so 44 of the 100
rooms had a picture (1.15 to 2.3 m up) or a mirror hanging in the opening between the front room and the back room.
In Storkyrkoskolan it covered 1.2 of the opening's 1.4 m right under the camera's height, so the camera could not
follow her out of the classroom with the radio: it stayed behind the partition and showed the wall for a second or
more (Kim: "det är svårt att komma ut ur radiorummet").

Rebuilding the island would take every tile through Blender again. This applies the corrected rule to what is built
instead: the hung items whose footprint meets a keep-out zone (the same rectangles build_level.py makes: 2.2 by 2.4 m
inside the street door, 2.0 by 3.2 m round the opening) come out of city.json's furniture, and their triangles come
out of the tiles' furniture meshes (`<tile>_int_props`, tools/slice/glb_drop_boxes.mjs: only the index stream is
rewritten, every vertex and every other byte stays). The furniture has no lightmap (its light is in the vertex
colours) and every other piece's look comes from its own seed, so this is what a rebuild with the new rule would
draw, but for the faint shadow the picture left in the baked walls. Running it again finds nothing.
"""
import json
import math
import os
import subprocess
import sys

import numpy as np
from shapely.geometry import Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
from build_level import DOOR_W, HUNG, INNER_DOOR, WALL_T, rect_poly  # noqa: E402

def keep_of(it):
    """The keep-out zones as tools/slice/build_level.py's interiors() makes them."""
    da, db = (np.array(p, float) for p in it['door'])
    c = (da + db) / 2
    t = (db - da) / np.linalg.norm(db - da)
    n_in = np.array(it['inward'], float)
    keep = [rect_poly(c + n_in * (WALL_T + 1.1), t, n_in, DOOR_W + 0.8, 2.4)]
    part = it.get('partition')
    if part and part.get('opening'):
        p0, p1 = (np.array(p, float) for p in part['line'])
        tp = (p1 - p0) / np.linalg.norm(p1 - p0)
        oc = (np.array(part['opening'][0], float) + np.array(part['opening'][1], float)) / 2
        keep.append(rect_poly(oc, tp, np.array([-tp[1], tp[0]]), INNER_DOOR + 0.6, 3.2))
    return unary_union(keep)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    dry = '--dry' in sys.argv
    city = os.path.abspath(args[0] if args else os.path.join(ROOT, 'web', 'public', 'assets', 'city'))
    cj_p = os.path.join(city, 'city.json')
    cj = json.load(open(cj_p, encoding='utf-8'))
    man_p = os.path.join(city, 'manifest.json')
    tile_of = {}
    for t in json.load(open(man_p, encoding='utf-8'))['tiles']:
        for iid in t.get('interiors', []):
            tile_of.setdefault(iid, []).append(t['id'])
    boxes = {}     # tile -> boxes of the triangles to take out
    gone = 0
    for it in cj['interiors']:
        keep = keep_of(it)
        stay = []
        for f in it['furniture']:
            if f['type'] in HUNG and rect_poly(f['pos'], f['ax'], f['ay'], f['w'], f['d']).intersects(keep):
                gone += 1
                print(f"{it['id']:42s} {f['type']:6s} at {f['pos']} {f['z0']:.2f} to {f['z0'] + f['h']:.2f} m up, tiles {tile_of.get(it['id'])}")
                for tid in tile_of.get(it['id'], []):
                    boxes.setdefault(tid, []).append(dict(interior=it['id'], c=f['pos'], ax=f['ax'], ay=f['ay'], w=f['w'], d=f['d'],
                                                          y0=f['z0'], y1=f['z0'] + f['h'], floor=it.get('floor_y', 0.0)))
            else:
                stay.append(f)
        it['furniture'] = stay
    print(f'{gone} hung items in keep-out zones, in {len(boxes)} tiles')
    if dry or not gone:
        return
    # the tiles first: if one fails, city.json still lists everything and the run can be repeated
    tool = os.path.join(HERE, 'glb_drop_boxes.mjs')
    res = {}
    for tid, bx in sorted(boxes.items()):
        glb = os.path.join(city, 'tiles', tid + '.glb')
        spec = os.path.abspath(os.path.join(ROOT, 'blender', 'cache', f'drop_hung_{tid}.json'))
        json.dump(dict(boxes=bx, expect=len(bx)), open(spec, 'w'))
        out = subprocess.run(['node', tool, glb, spec], check=True, cwd=os.path.join(ROOT, 'web'), capture_output=True, text=True).stdout
        print(out.strip())
        res[tid] = json.loads(out.strip().splitlines()[-1].split('RESULT ', 1)[1])
    json.dump(cj, open(cj_p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    # the manifest's numbers for the tiles (drawn triangles, bytes) and the totals by the same differences
    man = json.load(open(man_p, encoding='utf-8'))
    for t in man['tiles']:
        if t['id'] in res:
            man['totals']['glb_bytes'] += res[t['id']]['bytes'] - t['glb_bytes']
            man['totals']['triangles'] -= res[t['id']]['triangles']
            t['glb_bytes'] = res[t['id']]['bytes']
            t['triangles'] -= res[t['id']]['triangles']
    json.dump(man, open(man_p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('wrote', cj_p, 'and', man_p)


if __name__ == '__main__':
    main()
