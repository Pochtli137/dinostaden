"""The station's closed ground beyond the roof's outline into the island's nav and walls (tools/slice/tunnelbanan.py):
the pavilion on Munkbroleden where it stands out from the outline, and the tunnel mouth's block on Munkbrohamnen.

    python3 -I tools/slice/tunnelbanan.py --apply
    python3 -I tools/slice/tunnelbanan_nav.py                     # blender/cache/tunnelbanan_nav.json (a probe)
    python3 -I tools/slice/apply_mesh_nav.py blender/cache/tunnelbanan_nav.json web/public/assets/city --add

The roof's own outline is closed ground already (it was a house in the nav the island was built with, and
build_city.py now takes it from tunnelbanan.obstacles()). The output has the shape of tools/slice/mesh_nav.mjs's
probe, as tools/slice/junotappan_nav.py's, so apply_mesh_nav.py applies it with its checks. A cell loses a walker's
bit when its centre is closer to an obstacle than the walker's radius (build_city.py's rule).
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image
import shapely
from shapely.geometry import Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import tunnelbanan as TB  # noqa: E402

CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
OUT = os.path.join(ROOT, 'blender', 'cache', 'tunnelbanan_nav.json')
TOOL = 'tools/slice/tunnelbanan_nav.py'
WALKERS = {'hero': (1, 0.35), 'raptor': (2, 0.50), 'trex': (4, 1.60), 'trike': (8, 1.10)}


def game(poly):
    return Polygon([(x, -y) for x, y in poly.exterior.coords])


def main():
    lv = json.load(open(os.path.join(CITY, 'city.json')))
    if TOOL in (lv.get('mesh_nav') or {}).get('pass_tools', []):
        raise SystemExit('city.json already has the station: rerun build_city.py and the mesh passes first')
    nv = lv['nav']
    W, H, C = nv['w'], nv['h'], nv['cell']
    X0, Z0 = nv['origin']
    m = np.array(Image.open(os.path.join(CITY, nv.get('png', 'nav.png'))))
    if m.ndim == 3:
        m = m[:, :, 0]
    grid = m.astype(np.uint8)
    roof = TB.outline()
    obs = []
    for g in TB.enclosure():
        for pg in (g.geoms if hasattr(g, 'geoms') else [g]):
            obs.append(('stationen' if pg.intersects(roof) else 'tunnelmynningen', game(pg)))
    U = unary_union([g for _, g in obs])
    x0, z0, x1, z1 = U.bounds
    pad = 2.0
    j0, j1 = max(0, int((x0 - pad - X0) / C)), min(W, int((x1 + pad - X0) / C) + 1)
    i0, i1 = max(0, int((z0 - pad - Z0) / C)), min(H, int((z1 + pad - Z0) / C) + 1)
    cx = X0 + (np.arange(j0, j1) + 0.5) * C
    cz = Z0 + (np.arange(i0, i1) + 0.5) * C
    XX, ZZ = np.meshgrid(cx, cz)
    shapely.prepare(U)
    dist = shapely.distance(U, shapely.points(XX.ravel(), ZZ.ravel())).reshape(XX.shape)
    new = grid[i0:i1, j0:j1].copy()
    for name, (bit, rad) in WALKERS.items():
        new[dist < rad] &= ~np.uint8(bit)
    after = grid.copy()
    after[i0:i1, j0:j1] = new
    ch = np.nonzero(after != grid)
    changes = [[int(i * W + j), int(grid[i, j]), int(after[i, j])] for i, j in zip(*ch)]
    # walls: the outlines' edges that are not the roof's own (those are street walls in city.json already)
    old = shapely.unary_union([shapely.LineString([(w[0], w[1]), (w[2], w[3])]) for w in lv['walls'][:lv['wall_groups']['street']]
                               if abs(w[0] + 200) < 80 and abs(w[1] - 180) < 110]).buffer(0.05)
    walls = []
    for what, g in obs:
        c = list(g.exterior.coords)
        for (ax_, az), (bx, bz) in zip(c, c[1:]):
            e = shapely.LineString([(ax_, az), (bx, bz)])
            if e.length > 0.02 and e.difference(old).length > 0.2:
                walls.append([round(ax_, 3), round(az, 3), round(bx, 3), round(bz, 3)])
    probe = dict(tool=TOOL, source='tools/slice/tunnelbanan.py', walls=walls, changes=changes, inside=0, obstacles=[w for w, _ in obs])
    json.dump(probe, open(OUT, 'w'))
    hero = sum(1 for k, b, a in changes if (b & 1) and not (a & 1))
    print(f'{len(obs)} obstacles, {len(walls)} walls, {len(changes)} cells changed ({hero * C * C:.0f} m2 less for her) -> {OUT}')


if __name__ == '__main__':
    main()
