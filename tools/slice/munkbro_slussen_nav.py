"""The closed ground of Munkbroleden, the viaduct and Slussen into the island's nav and walls
(tools/slice/munkbro_slussen.py, docs/munkbroleden-slussen.md).

    python3 -I tools/slice/munkbro_slussen.py
    python3 -I tools/slice/munkbro_slussen_nav.py                 # blender/cache/munkbro_slussen_nav.json (a probe)
    python3 -I tools/slice/apply_mesh_nav.py blender/cache/munkbro_slussen_nav.json web/public/assets/city --add

Closed: the viaduct's embankment, the basin, the wall between Slussen's two levels, the sitting steps (she walks in
the stair lanes), Slussporten, the piers, and the furniture's footprints: barriers, the hoarding, lamp posts, masts,
tree trunks, benches, shelters, cycle stands, bins. They go into the nav grid and into city.json's walls the same way
as the island's other obstacles (the probe's shape is tools/slice/mesh_nav.mjs's, as tunnelbanan_nav.py's): a cell
loses a walker's bit when its centre is closer to an obstacle than the walker's radius.

    python3 -I tools/slice/munkbro_slussen_nav.py --undo          # take the pass out of city.json and nav.png again

A pass only closes cells, so furniture that is moved needs the pass taken out and laid anew (second round 2026-12-05:
the trees, the lamps' masts). --undo does that when this pass is the last one in city.json and the probe it was laid
from still lies in blender/cache/munkbro_slussen_nav.json: every cell the probe changed gets its bits from before
back, the pass's walls (the last ones in the list) are dropped, and the people and dinosaur zones the pass moved go
back to where they stood.
"""
import json
import os
import sys

import numpy as np
from PIL import Image
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
SRC = os.path.join(ROOT, 'blender', 'cache', 'munkbro_slussen.json')
OUT = os.path.join(ROOT, 'blender', 'cache', 'munkbro_slussen_nav.json')
TOOL = 'tools/slice/munkbro_slussen_nav.py'
WALKERS = {'hero': (1, 0.35), 'raptor': (2, 0.50), 'trex': (4, 1.60), 'trike': (8, 1.10)}


def undo():
    lv_p = os.path.join(CITY, 'city.json')
    lv = json.load(open(lv_p))
    mn = lv.get('mesh_nav') or {}
    if (mn.get('pass_tools') or [None])[-1] != TOOL:
        raise SystemExit('this pass is not the last one in city.json: nothing undone')
    probe = json.load(open(OUT))
    nw = len(probe['walls'])
    if mn.get('walls') != nw or lv['walls'][-nw:] != probe['walls']:
        raise SystemExit('the probe in %s is not the one the pass was laid from: nothing undone' % OUT)
    nv = lv['nav']
    nav_p = os.path.join(CITY, nv.get('png', 'nav.png'))
    m = np.array(Image.open(nav_p))
    grid = (m[:, :, 0] if m.ndim == 3 else m).astype(np.uint8)
    flat = grid.reshape(-1)
    back = 0
    for k, b, a in probe['changes']:
        if flat[k] == a:
            flat[k] = b
            back += 1
    if back != mn.get('cells_changed'):
        raise SystemExit('%d cells would go back, the pass changed %s: nothing undone' % (back, mn.get('cells_changed')))
    lv['walls'] = lv['walls'][:-nw]
    lv['wall_groups']['mesh'] -= nw
    moved = 0
    for mv in (mn.get('checks') or {}).get('spawns_moved', []):
        for it in lv['spawn'][mv['kind']]:
            if list(it['pos'][:2]) == list(mv['after']):
                it['pos'][:2] = mv['before']
                moved += 1
                break
    lv['mesh_nav'] = dict(mn, passes=mn['passes'] - 1, pass_tools=mn['pass_tools'][:-1], walls=None, cells_changed=None,
                          undone=TOOL)
    Image.fromarray(grid, 'L').save(nav_p, optimize=True)
    json.dump(lv, open(lv_p, 'w'), ensure_ascii=False, separators=(',', ':'))
    print('undone: %d cells back, %d walls dropped, %d spawns back' % (back, nw, moved))


def main():
    if '--undo' in sys.argv:
        return undo()
    lv = json.load(open(os.path.join(CITY, 'city.json')))
    if TOOL in (lv.get('mesh_nav') or {}).get('pass_tools', []):
        raise SystemExit('city.json already has this pass: restore city.json and nav.png first')
    nv = lv['nav']
    W, H, C = nv['w'], nv['h'], nv['cell']
    X0, Z0 = nv['origin']
    m = np.array(Image.open(os.path.join(CITY, nv.get('png', 'nav.png'))))
    grid = (m[:, :, 0] if m.ndim == 3 else m).astype(np.uint8)
    N = json.load(open(SRC))['nav']
    obs = []
    for p in N['polys']:
        obs.append((p['what'], Polygon(p['ring']).buffer(0)))
    for ln in N['lines']:
        obs.append((ln['what'], LineString(ln['pts']).buffer(ln['half'], cap_style=2, join_style=2)))
    for d in N['discs']:
        obs.append((d['what'], Point(d['at']).buffer(d['r'], resolution=2)))
    after = grid.copy()
    for what, g in obs:
        x0, z0, x1, z1 = g.bounds
        pad = 2.0
        j0, j1 = max(0, int((x0 - pad - X0) / C)), min(W, int((x1 + pad - X0) / C) + 1)
        i0, i1 = max(0, int((z0 - pad - Z0) / C)), min(H, int((z1 + pad - Z0) / C) + 1)
        if j1 <= j0 or i1 <= i0:
            continue
        cx = X0 + (np.arange(j0, j1) + 0.5) * C
        cz = Z0 + (np.arange(i0, i1) + 0.5) * C
        XX, ZZ = np.meshgrid(cx, cz)
        dist = shapely.distance(g, shapely.points(XX.ravel(), ZZ.ravel())).reshape(XX.shape)
        new = after[i0:i1, j0:j1]
        for name, (bit, rad) in WALKERS.items():
            new[dist < rad] &= ~np.uint8(bit)
    ch = np.nonzero(after != grid)
    changes = [[int(i * W + j), int(grid[i, j]), int(after[i, j])] for i, j in zip(*ch)]
    walls = []
    for what, g in obs:
        for pg in (g.geoms if hasattr(g, 'geoms') else [g]):
            c = list(pg.simplify(0.05).exterior.coords)
            for (ax, az), (bx, bz) in zip(c, c[1:]):
                if (ax - bx) ** 2 + (az - bz) ** 2 > 0.0004:
                    walls.append([round(ax, 3), round(az, 3), round(bx, 3), round(bz, 3)])
    kinds = {}
    for w, _ in obs:
        kinds[w] = kinds.get(w, 0) + 1
    probe = dict(tool=TOOL, source='tools/slice/munkbro_slussen.py', walls=walls, changes=changes, inside=0,
                 obstacles=[f'{k} x{v}' for k, v in sorted(kinds.items())])
    json.dump(probe, open(OUT, 'w'))
    hero = sum(1 for k, b, a in changes if (b & 1) and not (a & 1))
    print(f'{len(obs)} obstacles {kinds}, {len(walls)} walls, {len(changes)} cells changed ({hero * C * C:.0f} m2 less for her) -> {OUT}')


if __name__ == '__main__':
    main()
