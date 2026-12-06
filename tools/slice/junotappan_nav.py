"""Junotäppan's walls, railings, steps, tree trunks and climbing tower into the island's nav and walls
(tools/slice/junotappan.py describes the yard; docs/stan-bygget.md has the order of the chain).

    python3 -I tools/slice/junotappan.py
    python3 -I tools/slice/junotappan_nav.py                      # blender/cache/junotappan_nav.json (a probe)
    python3 -I tools/slice/apply_mesh_nav.py blender/cache/junotappan_nav.json web/public/assets/city --add

The output has the shape of tools/slice/mesh_nav.mjs's probe, so apply_mesh_nav.py applies it with its checks (the
start, every star, every room's door, the spawns and the people on the hero's area) and keeps the files from before.
Obstacles: every barrier piece (gates left open), the retaining wall between the playground and the terrace (the
steps left open), both sides of each flight of steps, the trunks and the climbing tower. A cell loses a walker's bit
when its centre is closer to an obstacle than the walker's radius (build_city.py's rule). The big walkers (T. rex,
triceratops) also lose the parts of their area the walls cut off from the rest (no gate is wide enough for them).
The walls added are the obstacles' outlines, for collide, the sight lines and the camera.
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
YARD = os.path.join(ROOT, 'blender', 'cache', 'junotappan.json')
OUT = os.path.join(ROOT, 'blender', 'cache', 'junotappan_nav.json')
WALKERS = {'hero': (1, 0.35), 'raptor': (2, 0.50), 'trex': (4, 1.60), 'trike': (8, 1.10)}
TRUNK_R = {'lind': 0.35, 'kastanj': 0.4}
EXTEND = 0.9      # m: the retaining wall carried past its ends into the barrier and the house beside it


def extend(line, d):
    c = list(line.coords)
    a, b = np.array(c[0]), np.array(c[1])
    y, z = np.array(c[-1]), np.array(c[-2])
    a2 = a + (a - b) / np.linalg.norm(a - b) * d
    y2 = y + (y - z) / np.linalg.norm(y - z) * d
    return LineString([tuple(a2)] + c[1:-1] + [tuple(y2)])


def obstacles(J):
    """[(what, polygon)] in the game frame."""
    out = []
    for r in J['runs']:
        out.append((r['id'], LineString(r['pts']).buffer(r['t'] / 2, cap_style='flat', join_style='mitre')))
    st_rects = [Polygon(st['rect']) for st in J.get('stairs', [])]
    for k, ln in enumerate(J['retaining']):
        L = extend(LineString(ln), EXTEND)
        g = L.buffer(0.22, cap_style='flat', join_style='mitre')
        for rc in st_rects:
            g = g.difference(rc.buffer(0.02))
        for q in (g.geoms if hasattr(g, 'geoms') else [g]):
            if q.area > 0.05:
                out.append((f'stödmur-{k}', q))
    for k, st in enumerate(J.get('stairs', [])):
        c, t, n = np.array(st['c']), np.array(st['t']), np.array(st['n'])
        Lh, wh = st['length'] / 2, st['w'] / 2
        for s in (-1, 1):
            # the cheek: along the flight on each side, its foot left open (the gate's own wall closes a gate flight)
            a = c + t * s * (wh + 0.12) - n * Lh
            b = c + t * s * (wh + 0.12) + n * (Lh + 0.2)
            out.append((f'trappa-{k}-vange', LineString([tuple(a), tuple(b)]).buffer(0.12, cap_style='flat')))
    for k, tr in enumerate(J['trees']):
        out.append((f"stam-{tr['where']}-{k}", Point(tr['xz']).buffer(TRUNK_R.get(tr['kind'], 0.35), 8)))
    for it in J['play_items']:
        if it['kind'] == 'klattertorn':
            ax = np.array(it['axis']); ay = np.array([-ax[1], ax[0]]); c = np.array(it['xz'])
            ring = [c - ax * 1.1 - ay * 1.1, c + ax * 1.1 - ay * 1.1, c + ax * 1.1 + ay * 1.1, c - ax * 1.1 + ay * 1.1]
            out.append(('klättertorn', Polygon([tuple(p) for p in ring])))
        elif it['kind'] == 'gunga':
            ax = np.array(it['axis']); c = np.array(it['xz'])
            for s in (-1, 1):
                out.append(('gungställning', Point(tuple(c + ax * s * 1.7)).buffer(0.35, 6)))
    return out


def main():
    J = json.load(open(YARD))
    lv = json.load(open(os.path.join(CITY, 'city.json')))
    if 'tools/slice/junotappan_nav.py' in (lv.get('mesh_nav') or {}).get('pass_tools', []):
        raise SystemExit('city.json already has Junotäppan: rerun build_city.py and the mesh passes first')
    nv = lv['nav']
    W, H, C = nv['w'], nv['h'], nv['cell']
    X0, Z0 = nv['origin']
    m = np.array(Image.open(os.path.join(CITY, nv.get('png', 'nav.png'))))
    if m.ndim == 3:
        m = m[:, :, 0]
    grid = m.astype(np.uint8)
    obs = obstacles(J)
    U = unary_union([g for _, g in obs])
    x0, z0, x1, z1 = U.bounds
    pad = 2.0
    j0, j1 = max(0, int((x0 - pad - X0) / C)), min(W, int((x1 + pad - X0) / C) + 1)
    i0, i1 = max(0, int((z0 - pad - Z0) / C)), min(H, int((z1 + pad - Z0) / C) + 1)
    cx = X0 + (np.arange(j0, j1) + 0.5) * C
    cz = Z0 + (np.arange(i0, i1) + 0.5) * C
    XX, ZZ = np.meshgrid(cx, cz)
    pts = shapely.points(XX.ravel(), ZZ.ravel())
    shapely.prepare(U)
    dist = shapely.distance(U, pts).reshape(XX.shape)
    sub = grid[i0:i1, j0:j1].copy()
    new = sub.copy()
    for name, (bit, rad) in WALKERS.items():
        new[dist < rad] &= ~np.uint8(bit)
    after = grid.copy()
    after[i0:i1, j0:j1] = new
    # the big walkers keep only the area they had joined to the island before (no gate lets them in)
    lost_big = 0
    for name in ('trex', 'trike'):
        bit = WALKERS[name][0]
        lab_b, _ = ndimage.label((grid & bit) > 0)
        lab_a, _ = ndimage.label((after & bit) > 0)
        cnt = np.bincount(lab_a.ravel())
        cnt[0] = 0
        main_lab = int(np.argmax(cnt))
        cut = ((after & bit) > 0) & (lab_a != main_lab)
        # only within the yard's neighbourhood
        box_ = np.zeros_like(cut)
        box_[max(0, i0 - 40):i1 + 40, max(0, j0 - 40):j1 + 40] = True
        cut &= box_
        after[cut] &= ~np.uint8(bit)
        lost_big += int(cut.sum())
    ch = np.nonzero(after != grid)
    changes = [[int(i * W + j), int(grid[i, j]), int(after[i, j])] for i, j in zip(*ch)]
    walls = []
    for what, g in obs:
        for q in (g.geoms if hasattr(g, 'geoms') else [g]):
            c = list(q.exterior.coords)
            for (ax_, az), (bx, bz) in zip(c, c[1:]):
                if math.hypot(bx - ax_, bz - az) > 0.02:
                    walls.append([round(ax_, 3), round(az, 3), round(bx, 3), round(bz, 3)])
    probe = dict(tool='tools/slice/junotappan_nav.py', source='blender/cache/junotappan.json', walls=walls, changes=changes,
                 inside=0, obstacles=[w for w, _ in obs], lost_big_cells=lost_big)
    json.dump(probe, open(OUT, 'w'))
    hero = sum(1 for k, b, a in changes if (b & 1) and not (a & 1))
    print(f'{len(obs)} obstacles, {len(walls)} walls, {len(changes)} cells changed ({hero * C * C:.0f} m2 less for her), '
          f'{lost_big} cells cut off for T. rex and triceratops -> {OUT}')


if __name__ == '__main__':
    main()
