"""Are the game's places in the rebuilt stretch still reachable? (docs/munkbroleden-slussen.md)

    python3 -I tools/slice/munkbro_platser.py <platser.json> [city dir] [--all]

Reads the places web/scripts/munkbro_platser.mjs wrote (the side quests' people and points, doors, hiding places,
the star's spots, spawns, the bicycle) and the city's nav grid. A place is reached when a cell of the area the hero
starts in (her bit, 4-neighbours) lies within 1 m of it; a hiding place and a quest's point inside a room is reached
through its door, so those are checked against the room's cells too (the rooms are part of the same area when the
door is open ground in the grid). Prints the places inside the stretch, the nearest reachable cell's distance, and
the ones that are not reached.
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage
from shapely.geometry import Point, box
from shapely.ops import unary_union

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ZONE = unary_union([box(-300, -70, -150, 300), box(-180, 180, -60, 300), box(-110, 240, 120, 330), box(40, 290, 240, 470)])


def main():
    src = sys.argv[1]
    city = sys.argv[2] if len(sys.argv) > 2 and not sys.argv[2].startswith('--') else os.path.join(ROOT, 'web', 'public', 'assets', 'city')
    lv = json.load(open(os.path.join(city, 'city.json')))
    nv = lv['nav']
    m = np.array(Image.open(os.path.join(city, nv.get('png', 'nav.png'))))
    grid = (m[:, :, 0] if m.ndim == 3 else m).astype(np.uint8)
    W, H, C = nv['w'], nv['h'], nv['cell']
    X0, Z0 = nv['origin']
    lab, _ = ndimage.label((grid & 1) > 0)
    hx, hz = lv['spawn']['hero']['pos']
    home = lab[int((hz - Z0) / C), int((hx - X0) / C)]
    ok = lab == home
    r = int(round(1.0 / C))
    rows, miss, n = [], [], 0
    for p in json.load(open(src))['places']:
        if not ZONE.contains(Point(p['x'], p['z'])):
            continue
        n += 1
        j, i = int((p['x'] - X0) / C), int((p['z'] - Z0) / C)
        best = None
        for di in range(-r, r + 1):
            for dj in range(-r, r + 1):
                if 0 <= i + di < H and 0 <= j + dj < W and ok[i + di, j + dj]:
                    d = math.hypot(di, dj) * C
                    best = d if best is None or d < best else best
        rows.append((p['kind'], p['name'], p['x'], p['z'], best))
        if best is None:
            miss.append(p)
    kinds = {}
    for k, *_ in rows:
        kinds[k] = kinds.get(k, 0) + 1
    print(f'{n} places inside the stretch: {kinds}')
    if '--all' in sys.argv:
        for k, name, x, z, b in rows:
            if k in ('sidouppdrag person', 'sidouppdrag plats', 'cykeln', 'stjärnplats'):
                print(f'  {k:20s} {name[:34]:34s} {x:8.1f} {z:8.1f}  {"nås, %.2f m" % b if b is not None else "NÅS INTE"}')
    print(f'{len(miss)} not reached:')
    for p in miss:
        print('  ', p['kind'], p['name'], p['x'], p['z'])


if __name__ == '__main__':
    main()
