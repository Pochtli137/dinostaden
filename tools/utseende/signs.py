"""Street name signs: where they go and what they say, plus the kvarter (city block) of every house.

    python3 -I tools/utseende/signs.py

Kvarter: OSM has 94 `place=city_block` nodes with the block's name. A block is a connected group of footprints
(touching within 0.3 m); it takes the city_block node inside it, else the nearest within 15 m.
Signs: at every end of a named street or gränd (city.json streets, OSM names) and at every crossing with another named
street, on the corner walls that run along the street (direction within 25 degrees) within 9 m of the junction and face
it. One sign per street per corner wall, centred 0.9 m from the wall's corner end, 3.0 m up (the height is a guess, see
docs/stan-utseende.md). Text: the street name; second line the house numbers on that street inside the block, and
"kv. <block>", as on Stockholm's white enamel signs (Commons photos in src_assets/utseende/commons/gatuskylt/).
Out: src_assets/utseende/street_signs.json; houses.json gets `kvarter`.
"""
import json
import math
import os
import re
import sys
import xml.etree.ElementTree as ET
from collections import defaultdict

import numpy as np
from shapely.geometry import LineString, MultiPoint, Point, Polygon
from shapely.ops import unary_union, linemerge

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402


def num_key(s):
    m = re.match(r'(\d+)', s or '')
    return int(m.group(1)) if m else None


def main():
    plan = C.plan()
    city = json.load(open(C.CITY))
    hp = os.path.join(C.SRC, 'houses.json')
    H = json.load(open(hp))
    houses = {h['id']: h for h in H['houses']}
    polys = {o['id']: Polygon(o['poly']).buffer(0) for o in plan['outlines']}
    # blocks
    t = ET.parse(os.path.join(C.ROOT, 'src_assets/gamla-stan/osm_gamla_stan_raw.osm')).getroot()
    blocks_named = []
    addr = []
    for n in t.iter('node'):
        tg = {x.get('k'): x.get('v') for x in n.findall('tag')}
        if tg.get('place') == 'city_block' and tg.get('name'):
            blocks_named.append((tg['name'], Point(*C.ll2xy(float(n.get('lat')), float(n.get('lon'))))))
        if tg.get('addr:street') and tg.get('addr:housenumber'):
            addr.append((tg['addr:street'], tg['addr:housenumber'], Point(*C.ll2xy(float(n.get('lat')), float(n.get('lon'))))))
    merged = unary_union([p.buffer(0.3) for p in polys.values()])
    comps = list(merged.geoms) if hasattr(merged, 'geoms') else [merged]
    kv_of_comp = []
    for g in comps:
        inside = [nm for nm, p in blocks_named if g.contains(p)]
        if not inside:
            near = sorted(((g.distance(p), nm) for nm, p in blocks_named))
            inside = [near[0][1]] if near and near[0][0] < 15 else []
        kv_of_comp.append(inside)
    kv = {}
    for hid, p in polys.items():
        for ci, g in enumerate(comps):
            if g.contains(p.representative_point()):
                names = kv_of_comp[ci]
                if len(names) > 1:   # a big block with several names: the nearest node
                    names = [min(((p.distance(q), nm) for nm, q in blocks_named if nm in names))[1]]
                kv[hid] = names[0] if names else None
                break
    for h in H['houses']:
        h['kvarter'] = dict(name=kv.get(h['id']), source='osm' if kv.get(h['id']) else None,
                            method='place=city_block node in the connected block of footprints')
    # house numbers per (street, kvarter)
    nums = defaultdict(list)
    for st, no, p in addr:
        for hid, poly in polys.items():
            if poly.distance(p) < 0.8:
                nums[(st, kv.get(hid))].append(no)
                break
    # streets
    lines = defaultdict(list)
    kinds = {}
    for s in city['streets']:
        pl = [(x, -z) for x, z in s['polyline']]
        if len(pl) >= 2:
            lines[s['name']].append(LineString(pl))
            kinds[s['name']] = s['kind']
    street = {}
    for nm, ls in lines.items():
        u = unary_union(ls)
        street[nm] = linemerge(u) if u.geom_type == 'MultiLineString' else u
    junctions = defaultdict(list)   # name -> points
    names = list(street)
    for i, a in enumerate(names):
        g = street[a]
        parts = list(g.geoms) if hasattr(g, 'geoms') else [g]
        for p in parts:
            junctions[a] += [Point(p.coords[0]), Point(p.coords[-1])]
        for b in names[i + 1:]:
            x = g.intersection(street[b])
            if x.is_empty:
                # streets that meet without crossing (a gränd ending at a gata): within 3 m
                if g.distance(street[b]) < 3.0:
                    pa, pb = [q for q in (g, street[b])]
                    from shapely.ops import nearest_points
                    q1, q2 = nearest_points(pa, pb)
                    mid = Point((q1.x + q2.x) / 2, (q1.y + q2.y) / 2)
                    junctions[a].append(mid)
                    junctions[b].append(mid)
                continue
            pts = [x] if x.geom_type == 'Point' else [q for q in getattr(x, 'geoms', []) if q.geom_type == 'Point']
            for q in pts:
                junctions[a].append(q)
                junctions[b].append(q)
    walls = [w for w in json.load(open(os.path.join(C.SRC, 'coverage.json')))['walls']
             if w.get('bands') and w.get('hidden_share', 0) < 0.5 and w['length'] >= 1.5]
    signs = []
    for nm, pts in junctions.items():
        g = street[nm]
        # de-duplicate junctions within 6 m
        uniq = []
        for p in pts:
            if all(p.distance(q) > 6 for q in uniq):
                uniq.append(p)
        for P in uniq:
            # street direction at P
            d0 = g.project(P)
            a, b = g.interpolate(max(0, d0 - 3)), g.interpolate(d0 + 3)
            sd = np.array([b.x - a.x, b.y - a.y])
            if np.linalg.norm(sd) < 1e-6:
                continue
            sd /= np.linalg.norm(sd)
            cands = []
            for w in walls:
                A, B = np.array(w['a']), np.array(w['b'])
                L = np.linalg.norm(B - A)
                wd = (B - A) / L
                if abs(wd @ sd) < math.cos(math.radians(25)):
                    continue
                seg = LineString([A, B])
                dist = seg.distance(P)
                if dist > 9:
                    continue
                # faces the street: the wall's middle is within 7 m of the street line
                mid = (A + B) / 2
                if g.distance(Point(*mid)) > 7:
                    continue
                # side of the street, and the corner end nearest the junction
                side = np.sign(np.cross(sd, mid - np.array([P.x, P.y])))
                ea = np.linalg.norm(A - np.array([P.x, P.y]))
                eb = np.linalg.norm(B - np.array([P.x, P.y]))
                end, other = (A, B) if ea < eb else (B, A)
                u = min(0.9, L / 2)
                pos = end + (other - end) / L * u
                n = np.array([wd[1], -wd[0]])
                if Point(*(mid + n * 0.4)).distance(g) > Point(*(mid - n * 0.4)).distance(g):
                    n = -n
                cands.append((dist, side, w, pos, n))
            for side in (-1, 1):
                cs = sorted([c for c in cands if c[1] == side], key=lambda c: c[0])
                if not cs:
                    continue
                dist, _, w, pos, n = cs[0]
                hid = w['house']
                k = kv.get(hid)
                ns = sorted({x for x in nums.get((nm, k), [])}, key=lambda s: (num_key(s) or 0, s))
                same = [x for x in ns if num_key(x) is not None]
                rng = f'{same[0]}-{same[-1]}' if len(same) > 1 and same[0] != same[-1] else (same[0] if same else None)
                signs.append(dict(street=nm, kind=kinds.get(nm), wall=w['i'], house=hid, xy=[round(float(pos[0]), 2), round(float(pos[1]), 2)],
                                  normal=[round(float(n[0]), 3), round(float(n[1]), 3)], height_m=3.0,
                                  text=[nm, ' '.join(v for v in (rng, f'kv. {k}' if k else None) if v)],
                                  junction=[round(P.x, 1), round(P.y, 1)]))
    # one sign per (street, wall)
    seen, out = set(), []
    for s in signs:
        key = (s['street'], s['wall'])
        if key in seen:
            continue
        seen.add(key)
        out.append(s)
    json.dump(dict(frame='plan: x east, y north (city.json z = -y)', rules=__doc__.split('Out:')[0].strip(),
                   source='OSM (ODbL): street names, addr nodes, place=city_block', signs=out),
              open(os.path.join(C.SRC, 'street_signs.json'), 'w'), ensure_ascii=False, indent=0)
    json.dump(H, open(hp, 'w'), ensure_ascii=False, indent=0)
    print(len(out), 'signs on', len({s['street'] for s in out}), 'of', len(street), 'streets;',
          sum(1 for h in H['houses'] if h['kvarter']['name']), 'of', len(H['houses']), 'houses with a kvarter')
    print(out[0]); print(out[len(out) // 2])


if __name__ == '__main__':
    main()
