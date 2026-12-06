"""The shore around every area, as one distance field for the water (web/src/water.js).

    python3 -I tools/water/build_shore.py

Land is OpenStreetMap's (tools/backdrop/shore.py: today's Slussen, Saltsjön from the coastline, Mälaren and the
canals), except on the islands the game walks on: there the area's own quay edge (city.json `walkable`) is the shore,
since that is where its tiles end and the water shows. Out: web/public/assets/water/shore.png and shore.json.

    R  signed distance to the shore, metres: (R / 255) * 64 - 8   (-8 on land .. 56 out on the water; 0.25 m a step)
    G  distance to the shore, metres, coarse: G                  (0 .. 255; the open water's fetch and depth)
    B  distance in from the shore on land, metres: B             (0 .. 255; how far the camera is from the water)

2 m a texel over OSM's box (about 3.4 x 3.1 km); the water shader reads it with linear filtering, so the zero line
lies between texels. Outside the box the water is open (water.js).
"""
import json
import os
import sys

import numpy as np
import shapely
from PIL import Image
from scipy import ndimage
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'backdrop'))
import build_backdrop as B   # noqa: E402  OSM geometry in the game frame
import shore                 # noqa: E402  OSM water

SRC = os.path.join(ROOT, 'src_assets', 'backdrop')
OUT = os.path.join(ROOT, 'web', 'public', 'assets', 'water')
AREAS = [os.path.join(ROOT, 'web', 'public', 'assets', 'city', 'city.json'),
         os.path.join(ROOT, 'web', 'public', 'assets', 'regions', 'skeppsholmen', 'city.json')]
CELL = 2.0
LO, HI = -8.0, 56.0
NEAR_CLEAR = 12.0     # m off a walked area's edge where OSM's land is dropped


def main():
    x0, z0 = B.to_game(np.array([18.040]), np.array([59.339]))
    x1, z1 = B.to_game(np.array([18.102]), np.array([59.311]))
    frame = box(float(x0[0]) + 30, float(z0[0]) + 30, float(x1[0]) - 30, float(z1[0]) - 30)
    land_osm = json.load(open(os.path.join(SRC, 'osm_land.json')))['elements']
    water = shore.water_polygon(land_osm, B.to_game, frame, B.any_poly)
    # the sea's pieces meet along the coastline cuts: close the slivers between them
    water = water.buffer(1.5).buffer(-1.5)
    land = frame.difference(water)
    # the game's islands: their quay edge instead of OSM's line
    walk = []
    for f in AREAS:
        c = json.load(open(f))
        for ring in c['walkable']:
            walk.append(Polygon(ring).buffer(0))
    walk = unary_union(walk)
    near = walk.buffer(25.0)
    parts = [g for g in B.parts_of(land)]
    keep = []
    for g in parts:
        # OSM land that is mostly the same island as a walked area is replaced by it
        if g.intersection(near).area > 0.5 * g.area:
            continue
        # and OSM's quays and piers just off its edge are water where the game shows water
        # (the canals to Riddarholmen and Helgeandsholmen are wider than this)
        keep.append(g.difference(walk.buffer(NEAR_CLEAR)))
    land = unary_union(keep + [walk])
    bx0, bz0, bx1, bz1 = frame.bounds
    nx, nz = int(np.ceil((bx1 - bx0) / CELL)), int(np.ceil((bz1 - bz0) / CELL))
    xs = bx0 + (np.arange(nx) + 0.5) * CELL
    zs = bz0 + (np.arange(nz) + 0.5) * CELL
    X, Z = np.meshgrid(xs, zs)
    shapely.prepare(land)
    is_land = shapely.contains_xy(land, X.ravel(), Z.ravel()).reshape(nz, nx)
    d_out = ndimage.distance_transform_edt(~is_land) * CELL      # water cells: to the nearest land cell
    d_in = ndimage.distance_transform_edt(is_land) * CELL         # land cells: to the nearest water cell
    # the shore lies between the two cells' centres
    sd = np.where(is_land, -(d_in - CELL / 2), d_out - CELL / 2)
    r = np.clip((sd - LO) / (HI - LO) * 255.0 + 0.5, 0, 255).astype(np.uint8)
    gch = np.clip(np.where(is_land, 0, d_out), 0, 255).astype(np.uint8)
    img = np.zeros((nz, nx, 3), np.uint8)
    img[..., 0] = r
    img[..., 1] = gch
    img[..., 2] = np.clip(np.where(is_land, d_in, 0), 0, 255).astype(np.uint8)
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray(img).save(os.path.join(OUT, 'shore.png'), optimize=True)
    meta = {
        'file': 'shore.png', 'x0': bx0, 'z0': bz0, 'x1': bx0 + nx * CELL, 'z1': bz0 + nz * CELL, 'cell': CELL,
        'r': {'lo': LO, 'hi': HI}, 'size': [nx, nz],
        'note': 'R: signed distance to the shore (lo..hi m, negative on land), G: distance to the shore in m (0..255), '
                'B: distance in from the shore on land in m (0..255). '
                'Row 0 is z0 (north), column 0 is x0. Built by tools/water/build_shore.py from OSM (ODbL) and the areas\' city.json.',
        'source': 'OpenStreetMap-bidragsgivare (ODbL 1.0): natural=water, waterway=riverbank, natural=coastline',
    }
    json.dump(meta, open(os.path.join(OUT, 'shore.json'), 'w'), indent=1)
    print(f'{nx} x {nz} texels, land {is_land.mean() * 100:.0f} %, {os.path.getsize(os.path.join(OUT, "shore.png")) // 1024} kB')


if __name__ == '__main__':
    main()
