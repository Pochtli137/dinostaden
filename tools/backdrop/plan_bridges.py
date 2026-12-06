"""Where the game's island ends and which bridges leave it (tools/backdrop/build_backdrop.py).

    python3 -I tools/backdrop/plan_bridges.py

Reads city.json (walkable, boundary), city/nav.png (the hero's bit) and src_assets/backdrop/osm_bridges.json.
For every bridge way (road, rail, path) that touches Stadsholmen: where it meets the island's edge, the nearest
walkable point and whether the hero can stand within 3 m of the bridge's foot. Out: blender/cache/backdrop_bridges.json
and blender/cache/backdrop_plan.png.
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import nearest_points

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import build_backdrop as BB  # noqa: E402

CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
OUT = os.path.join(ROOT, 'blender', 'cache')


def main():
    city = json.load(open(os.path.join(CITY, 'city.json')))
    nav = city['nav']
    navimg = np.asarray(Image.open(os.path.join(CITY, nav['png'])))
    if navimg.ndim == 3:
        navimg = navimg[..., 0]
    walk = Polygon(city['walkable'][0], city['walkable'][1:])
    land = json.load(open(os.path.join(BB.SRC, 'osm_land.json')))['elements']
    stad = BB.rel_poly(next(e for e in land if e['type'] == 'relation' and e['id'] == BB.STADSHOLMEN))
    br = json.load(open(os.path.join(BB.SRC, 'osm_bridges.json')))['elements']

    def hero_ok(x, z):
        i = int((z - nav['origin'][1]) / nav['cell'])
        j = int((x - nav['origin'][0]) / nav['cell'])
        if 0 <= i < navimg.shape[0] and 0 <= j < navimg.shape[1]:
            return bool(navimg[i, j] & nav['bits']['hero'])
        return False

    rows = []
    near = stad.buffer(25)
    for e in br:
        t = e.get('tags', {})
        if e['type'] != 'way' or not e.get('geometry'):
            continue
        kind = t.get('highway') or (('rail:' + t['railway']) if t.get('railway') else None)
        if not kind or kind in ('construction', 'proposed'):
            continue
        line = LineString(BB.ll(e['geometry']))
        if not line.intersects(near):
            continue
        out = line.difference(stad.buffer(1))
        if out.is_empty or out.length < 4:
            continue   # a bridge on the island itself (over a passage)
        # the foot: where the bridge line leaves the island's polygon (or its end nearest the island)
        inter = line.intersection(stad.boundary)
        if not inter.is_empty:
            pts = [inter] if inter.geom_type == 'Point' else list(getattr(inter, 'geoms', []))
            foot = pts[0]
        else:
            foot = min((Point(line.coords[0]), Point(line.coords[-1])), key=lambda p: p.distance(stad))
        # can the hero reach it: hero nav bit within 3 m of the foot (a 0.5 m grid)
        ok, best = False, 1e9
        for dx in np.arange(-3, 3.01, 0.5):
            for dz in np.arange(-3, 3.01, 0.5):
                if hero_ok(foot.x + dx, foot.y + dz):
                    ok = True
                    best = min(best, math.hypot(dx, dz))
        wp = nearest_points(walk, foot)[0]
        rows.append(dict(id=e['id'], name=t.get('name'), kind=kind, layer=t.get('layer'), foot=[round(foot.x, 1), round(foot.y, 1)],
                         walk_dist=round(wp.distance(foot), 1), hero_within_3m=ok, hero_dist=round(best, 1) if ok else None,
                         length_off_island=round(out.length, 1)))
    rows.sort(key=lambda r: (r['name'] or 'zz', r['kind']))
    json.dump(rows, open(os.path.join(OUT, 'backdrop_bridges.json'), 'w'), ensure_ascii=False, indent=1)
    for r in rows:
        print(f"{(r['name'] or '(namnlös)'):28s} {r['kind']:14s} fot ({r['foot'][0]:7.1f}, {r['foot'][1]:7.1f})  "
              f"till gångbart {r['walk_dist']:5.1f} m  hjälten {'når' if r['hero_within_3m'] else 'når inte'}")

    # ---- the plan
    S = 1.0   # px per m
    x0, z0, x1, z1 = -560, -560, 560, 640
    W, H = int((x1 - x0) * S), int((z1 - z0) * S)
    img = Image.new('RGB', (W, H), (34, 52, 74))
    d = ImageDraw.Draw(img)
    P = lambda x, z: ((x - x0) * S, (z - z0) * S)
    dem = BB.DEM(os.path.join(BB.SRC, 'dem.npz'), 1.312)
    gx, gz = np.meshgrid(np.arange(x0, x1, 2.0), np.arange(z0, z1, 2.0))
    landm = ~dem.is_water(gx, gz)
    lim = Image.fromarray((landm * 255).astype(np.uint8)).resize((W, H), Image.NEAREST)
    img.paste((92, 92, 86), mask=lim)
    for e in land:
        if e.get('tags', {}).get('place') in ('island', 'islet') and e.get('tags', {}).get('name'):
            g = BB.any_poly(e)
            if g is None:
                continue
            c = g.representative_point()
            if x0 < c.x < x1 and z0 < c.y < z1 and e['id'] != BB.STADSHOLMEN:
                d.text(P(c.x - 30, c.y), e['tags']['name'], fill=(230, 230, 220))
    for g in BB.parts_of(stad):
        d.polygon([P(x, z) for x, z in g.exterior.coords], fill=(120, 110, 95))
    for g in BB.parts_of(walk):
        d.polygon([P(x, z) for x, z in g.exterior.coords], fill=(205, 190, 160))
        for r in g.interiors:
            d.polygon([P(x, z) for x, z in r.coords], fill=(120, 110, 95))
    for a in city['boundary']:
        d.line([P(a[0], a[1]), P(a[2], a[3])] if len(a) == 4 else [P(a[0], a[2]), P(a[3], a[5])], fill=(60, 60, 200), width=2)
    for e in br:
        t = e.get('tags', {})
        if e['type'] != 'way' or not e.get('geometry') or not (t.get('highway') or t.get('railway')):
            continue
        pts = BB.ll(e['geometry'])
        col = (240, 200, 40) if t.get('highway') in ('footway', 'pedestrian', 'path', 'cycleway', 'steps') else (230, 90, 60) if not t.get('railway') else (180, 180, 200)
        d.line([P(x, z) for x, z in pts], fill=col, width=3)
    for r in rows:
        fx, fz = r['foot']
        col = (40, 220, 80) if r['hero_within_3m'] else (230, 40, 40)
        d.ellipse([P(fx - 5, fz - 5), P(fx + 5, fz + 5)], outline=col, width=3)
    labelled = {}
    for r in rows:
        if r['name'] and r['name'] not in labelled:
            labelled[r['name']] = r['foot']
            d.text(P(r['foot'][0] + 8, r['foot'][1] - 6), r['name'], fill=(255, 255, 255))
    d.text((10, 10), 'Ljust: gångbart (city.json walkable). Brunt: Stadsholmen utanför. Blått streck: kajkanten (osynlig vägg).', fill=(255, 255, 255))
    d.text((10, 24), 'Rött/orange: väg på bro, gult: gångbro, grått: järnväg. Ring grön: hjälten når brofästet (3 m), röd: når inte.', fill=(255, 255, 255))
    img.save(os.path.join(OUT, 'backdrop_plan.png'))
    print('planbild', os.path.join(OUT, 'backdrop_plan.png'))


if __name__ == '__main__':
    main()
