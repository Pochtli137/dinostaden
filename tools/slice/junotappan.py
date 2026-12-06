"""Junotäppan och Storkyrkoskolans gård (Kim 2026-11-21: "du måste fixa junotäppan och hela storkyrkoskoleområdet,
det ser helt fel ut").

    python3 -I tools/slice/junotappan.py            # blender/cache/junotappan.json and blender/cache/junotappan.png

Before this the yard was walkable cobbles joined to Prästgatan without a seam: one open square of about 2 900 m2, flat
grey stone from Prästgatan to the school's door. In reality (the sources below) it is a closed yard: Junotäppan (OSM
way 326282776, leisure=park) with its playground (way 630328939) at Prästgatan's level, the school yard on a terrace
about 1.3 m above Prästgatan, walls and railings along Prästgatan and Tyska Stallplan with four gates, asphalt, big
trees along the wall and by the school. This module is the one description of it: the tile build (blender/city_build.py
through blender/landmarks/landmarks.py), the terrain (tools/terrain/build_terrain.py) and the nav (tools/slice/
junotappan_nav.py) read the JSON it writes.

Frame: the game's (x east, z south, metres). Heights: metres above the low quays, as terrain.json (Lantmäteriet's
Markhöjdmodell grid 1 through Mapterhorn minus terrain.json's ref_m).

Sources, and what each one decides:
  OSM (src_assets/gamla-stan/osm_gamla_stan_raw.osm, ODbL): the lines of the wall 166757994 and the fences 166757999,
    53182753, 166757997, the gate nodes, the park and the playground outlines.
  Lantmäteriet (CC0, through tools/terrain/build_terrain.py ground_mh, 0.5 m samples): the levels. Prästgatan along
    the yard 10.4 to 12.0 m, the terrace 12.4 to 12.8 m, the playground and the yard's north-west corner 10.7 to 11.0 m.
  Mapillary (CC BY-SA 4.0, src_assets/phototex_city/img): what the barriers are.
    399812649790766 (quickness805, 2024-08, Prästgatan at 49, 152 looking south-east): the wall north of the gate is
      ochre plaster about 3 m high with a black plinth, the tree crowns behind it.
    1266618147657852 (quickness805, 2024-08, Prästgatan at 76, 184): south of the gate a plastered parapet about
      1.4 m high, a row of big lime trees right behind it.
    4724553494240116 (ainali, 2016-09, Prästgatan 68): the playground behind a low stone wall with a black railing,
      a narrow iron gate, swings, a wooden climbing tower, asphalt.
    476410070243810 (ainali, 2016-09): the trees and the climbing tower with its roof.
    285134726643029 (jopparn, 2017-09, Tyska Stallplan): a low stone wall with a railing on top, a tree behind it.
  Wikimedia Commons (CC BY-SA): "Storkyrkoskolan.JPG" (I99pema 2014): the 1931 school by Ärland Noreen, a cream block
    of four storeys with a loggia of white columns under a flat roof, green windows; "Storkyrkoskolan 2012.jpg"
    (Holger Ellgaard): the yellow part with the clock tower and the arcade at the entrance, the yard with picnic
    tables; "Gamla stans tak sept 2012.jpg" (Ellgaard): the loggia and the tower from above. Wikipedia (sv, "Sankt
    Nicolai skola", secondary): the yellow part in 1920s classicism with tower and clock, Ärland Noreen, 1930s.

GUESSED (no source): the gate widths, where the steps between the playground and the terrace are, the trees' exact
places (counted off the photos, not measured), the playground's equipment beyond what the 2016 photos show.
"""
import json
import math
import os
import sys
import xml.etree.ElementTree as ET

import numpy as np
from scipy import ndimage
import shapely
from shapely.geometry import LineString, Point, Polygon, MultiPolygon
from shapely.ops import unary_union, split

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'pilot'))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'terrain'))
import views as PV            # noqa: E402
OSM = os.path.join(ROOT, 'src_assets', 'gamla-stan', 'osm_gamla_stan_raw.osm')
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city', 'city.json')
OUT_JSON = os.path.join(ROOT, 'blender', 'cache', 'junotappan.json')
OUT_PNG = os.path.join(ROOT, 'blender', 'cache', 'junotappan.png')
REF_M = 1.312                 # terrain.json ref_m: the 3rd percentile of the street, the game's zero

# ---------------------------------------------------------------- the barriers, from OSM
# Each run: OSM way, the node range it covers (by node id, inclusive) and what stands there. h = height over the
# street side's ground; for the parapet along the terrace the yard side is about 1.0 to 1.3 m higher.
RUNS = [
    dict(id='mur-norr', way='166757994', a='500866339', b='1782015673', kind='plaster_wall', h=3.0, t=0.45,
         colour=(0.80, 0.56, 0.30)),                       # ochre, black plinth (399812649790766)
    dict(id='lekplats-staket', way='166757999', a='1782015673', b='4951261358', kind='rail_wall', h=0.6, t=0.40,
         rail=1.05),                                       # stone wall and railing (4724553494240116)
    dict(id='parapet', way='166757999', a='4951261358', b='1782015651', kind='parapet', h=1.4, t=0.40,
         colour=(0.66, 0.58, 0.50)),                       # plastered parapet, the lime trees behind (1266618147657852)
    dict(id='stallplan-staket', way='166757999', a='1782015651', b='500866335', kind='rail_wall', h=0.8, t=0.45,
         rail=1.0),                                        # low stone wall with railing (285134726643029)
    # Junotäppan's north-west side against Tyska kyrkans kyrkogård (park 733454453), which lies about 1.5 m higher
    # (Lantmäteriet): no barrier is mapped, the park outlines meet. GUESSED: a stone retaining wall with a railing.
    dict(id='kyrkogardsmur', way='326282776', a='3329060645', b='3329060646', kind='rail_wall', h=0.6, t=0.45,
         rail=1.0, high_side='out'),
    dict(id='svartmangatan-grind', way='53182753', a='500866317', b='500866330', kind='iron_fence', h=2.2, t=0.10),
    dict(id='stallplan-grind', way='166757997', a='500866353', b='500866349', kind='iron_fence', h=2.2, t=0.10),
]
# The gates: OSM node, width (GUESSED from the photos: the narrow iron gate on Prästgatan, the yard's wider ones).
GATES = {'1782015673': 1.6, '4951261358': 1.3, '1782015664': 2.6, '672949445': 1.8, '1782015665': 2.4}
YARD_SEED = (88.0, 182.0)     # a point on the terrace, between the school and the parapet
PARK_WAY, PLAY_WAY = '326282776', '630328939'
SCHOOL_WAY = 442728133
LOW_MAX = 11.75               # m: the playground level ends here (Lantmäteriet: 10.7 to 11.0 below, 12.4 above)
BED = 1.8                     # m: the planting bed behind the parapet, where the limes stand (soil, not paved)
STEP_W = 2.4                  # m: the steps between the playground and the terrace (GUESSED, no source shows them)


def ll():
    root = ET.parse(OSM).getroot()
    nodes = {}
    for n in root.iter('node'):
        x, y = PV.ll2xy(float(n.get('lat')), float(n.get('lon')))
        nodes[n.get('id')] = (x, -y)
    ways = {w.get('id'): [nd.get('ref') for nd in w.iter('nd')] for w in root.iter('way')}
    return nodes, ways


def runs(nodes, ways):
    """The barrier runs as polylines, with the gates cut out: [{id, kind, h, t, pts, gates: [(x, z, w)]}]."""
    out = []
    for r in RUNS:
        ns = ways[r['way']]
        i0, i1 = ns.index(r['a']), ns.index(r['b'])
        seq = ns[i0:i1 + 1] if i0 <= i1 else ns[i1:i0 + 1][::-1]
        pts = [nodes[k] for k in seq]
        line = LineString(pts)
        pieces = [line]
        gates = []
        for k in seq:
            if k in GATES:
                g = Point(nodes[k])
                w = GATES[k]
                s = line.project(g)
                gates.append((nodes[k][0], nodes[k][1], w, k))
                cut = []
                for pc in pieces:
                    s0 = pc.project(g)
                    if pc.distance(g) > 1e-6:
                        cut.append(pc)
                        continue
                    a = shapely.ops.substring(pc, 0, max(0.0, s0 - w / 2))
                    b = shapely.ops.substring(pc, min(pc.length, s0 + w / 2), pc.length)
                    cut += [q for q in (a, b) if q.length > 0.05]
                pieces = cut
        for j, pc in enumerate(pieces):
            out.append(dict(r, id=f"{r['id']}-{j}", run=r['id'], pts=[list(map(lambda v: round(v, 3), c)) for c in pc.coords],
                            gates=[g for g in gates]))
    return out


def ways_pts(r, nodes, ways):
    ns = ways[r['way']]
    i0, i1 = ns.index(r['a']), ns.index(r['b'])
    seq = ns[i0:i1 + 1] if i0 <= i1 else ns[i1:i0 + 1][::-1]
    return [nodes[k] for k in seq]


def walkable(city):
    W = city['walkable']
    return Polygon(W[0], W[1:]).buffer(0)


def yard_polygon(city, nodes, ways):
    """The walkable area closed by the barrier lines (gates shut for this): the part holding YARD_SEED."""
    Wp = walkable(city)
    lines = []
    for r in RUNS:
        ns = ways[r['way']]
        i0, i1 = ns.index(r['a']), ns.index(r['b'])
        seq = ns[min(i0, i1):max(i0, i1) + 1]
        pts = np.array([nodes[k] for k in seq])
        # carried 1.5 m past both ends into the houses, so the cut closes against their walls
        d0 = pts[0] - pts[1]; d0 /= np.linalg.norm(d0)
        d1 = pts[-1] - pts[-2]; d1 /= np.linalg.norm(d1)
        ext = [tuple(pts[0] + d0 * 1.5)] + [tuple(p) for p in pts] + [tuple(pts[-1] + d1 * 1.5)]
        lines.append(LineString(ext))
    cutter = unary_union([l.buffer(0.02) for l in lines])
    parts = Wp.difference(cutter)
    parts = list(parts.geoms) if hasattr(parts, 'geoms') else [parts]
    seed = Point(YARD_SEED)
    yard = next(p for p in parts if p.contains(seed))
    return yard


def lm_grid(x0, z0, x1, z1, cell=0.5):
    import build_terrain as BT
    xs = np.arange(x0, x1, cell) + cell / 2
    zs = np.arange(z0, z1, cell) + cell / 2
    X, Z = np.meshgrid(xs, zs)
    T, src = BT.ground_mh(X, Z)
    return xs, zs, T - REF_M, src


def mask_of(poly, xs, zs):
    X, Z = np.meshgrid(xs, zs)
    return shapely.contains_xy(poly, X.ravel(), Z.ravel()).reshape(X.shape)


def polys_of(mask, xs, zs, cell, min_area=8.0):
    """The cells of a mask as polygons (union of squares, simplified)."""
    sq = []
    ii, jj = np.nonzero(mask)
    for i, j in zip(ii, jj):
        x, z = xs[j], zs[i]
        sq.append(shapely.box(x - cell / 2, z - cell / 2, x + cell / 2, z + cell / 2))
    u = unary_union(sq).simplify(0.3)
    gs = list(u.geoms) if hasattr(u, 'geoms') else [u]
    return [g for g in gs if g.area >= min_area]


def main():
    nodes, ways = ll()
    city = json.load(open(CITY))
    yard = yard_polygon(city, nodes, ways)
    rs = runs(nodes, ways)
    x0, z0, x1, z1 = [math.floor(v) for v in yard.bounds[:2]] + [math.ceil(v) for v in yard.bounds[2:]]
    x0, z0, x1, z1 = x0 - 8, z0 - 8, x1 + 8, z1 + 8
    cell = 0.5
    xs, zs, H, src = lm_grid(x0, z0, x1, z1, cell)
    ym = mask_of(yard, xs, zs)
    # the playground level: low cells of the yard, the component at the playground, cleaned by 1 m
    low = ym & (H < LOW_MAX)
    low = ndimage.binary_opening(low, iterations=2)
    low = ndimage.binary_closing(low, iterations=2) & ym
    lab, n = ndimage.label(low)
    play = Polygon([nodes[k] for k in ways[PLAY_WAY]])
    pc = play.representative_point()
    best, best_d = 0, 1e9
    for k in range(1, n + 1):
        ii, jj = np.nonzero(lab == k)
        d = min(math.hypot(xs[j] - pc.x, zs[i] - pc.y) for i, j in zip(ii[::7], jj[::7]))
        if d < best_d and len(ii) * cell * cell > 30:
            best, best_d = k, d
    low = lab == best
    low_polys = polys_of(low, xs, zs, cell)
    low_poly = max(low_polys, key=lambda g: g.area).buffer(0.6).buffer(-0.6).intersection(yard)
    if low_poly.geom_type != 'Polygon':
        low_poly = max(low_poly.geoms, key=lambda g: g.area)
    high_poly = yard.difference(low_poly.buffer(0.01))
    if high_poly.geom_type != 'Polygon':
        high_poly = max(high_poly.geoms, key=lambda g: g.area)
    hl = float(np.median(H[low & ym]))
    hh = float(np.median(H[mask_of(high_poly, xs, zs)]))

    # the retaining wall between the levels: the low area's edge inside the yard (not along a barrier or a house)
    yard_edge = yard.boundary
    ret = low_poly.boundary.difference(yard_edge.buffer(0.8))
    if ret.geom_type == 'MultiLineString':
        ret = shapely.ops.linemerge(ret)
    ret_lines = [g.simplify(0.7) for g in (ret.geoms if hasattr(ret, 'geoms') else [ret]) if g.length > 1.5]
    # steps: 2.4 m wide in the middle of the longest stretch of the retaining wall (GUESSED: no source shows them),
    # and inside every gate whose two sides differ by more than 0.3 m (the narrow gate at Prästgatan 68 opens onto the
    # terrace's rim, 0.8 m above the street)
    stairs = []
    lm_at = lambda p: float(ndimage.map_coordinates(H, [[(p[1] - zs[0]) / cell], [(p[0] - xs[0]) / cell]], order=1)[0])

    def stair(c, t, n, w, h0, h1, kind, foot=None):
        k = max(2, int(round(abs(h1 - h0) / 0.16)))
        L = k * 0.34
        c = np.asarray(c, float)
        if foot is not None:                            # a gate: the flight starts at the gate line
            c = np.asarray(foot, float) + n * L / 2
        q0, q1 = c - n * L / 2, c + n * L / 2
        rect = [q0 - t * w / 2, q0 + t * w / 2, q1 + t * w / 2, q1 - t * w / 2]
        rnd = lambda v: [round(float(v[0]), 3), round(float(v[1]), 3)]
        return dict(kind=kind, c=rnd(c), t=[round(float(t[0]), 4), round(float(t[1]), 4)], n=[round(float(n[0]), 4), round(float(n[1]), 4)],
                    w=w, length=round(L, 3), count=k, foot=rnd(q0), head=rnd(q1), rect=[rnd(p) for p in rect],
                    h0=round(h0, 2), h1=round(h1, 2))
    if ret_lines:
        Lr = max(ret_lines, key=lambda g: g.length)
        s = Lr.length / 2
        a = Lr.interpolate(s - STEP_W / 2)
        b = Lr.interpolate(s + STEP_W / 2)
        c = np.array([(a.x + b.x) / 2, (a.y + b.y) / 2])
        a3, b3 = Lr.interpolate(max(0, s - 3.0)), Lr.interpolate(min(Lr.length, s + 3.0))
        t = np.array([b3.x - a3.x, b3.y - a3.y]); t /= np.linalg.norm(t)
        n = np.array([-t[1], t[0]])
        if not high_poly.contains(Point(*(c + n * 2.0))):
            n = -n                                      # n points from the playground up onto the terrace
        stairs.append(stair(c, t, n, STEP_W, hl, hh, 'retaining'))
    for r in rs:
        for gx, gz, gw, gid in r['gates']:
            if any(st.get('gate') == gid for st in stairs):
                continue
            pts = np.array(r['pts'])
            g = np.array([gx, gz])
            line = LineString(ways_pts(r, nodes, ways))
            sg = line.project(Point(gx, gz))
            p0, p1 = line.interpolate(max(0, sg - 0.5)), line.interpolate(min(line.length, sg + 0.5))
            t = np.array([p1.x - p0.x, p1.y - p0.y]); t /= np.linalg.norm(t)
            n = np.array([-t[1], t[0]])
            if not yard.contains(Point(*(g + n * 1.5))):
                n = -n                                  # n points into the yard
            if not yard.contains(Point(*(g + n * 1.5))):
                continue                                # a gate not on the yard (Tyska Stallplan's court)
            hs, hy = lm_at(g - n * 1.5), lm_at(g + n * 2.5)
            if abs(hy - hs) > 0.3:
                st = stair(g, t, n if hy > hs else -n, gw, min(hs, hy), max(hs, hy), 'gate',
                           foot=g if hy > hs else None)
                st['gate'] = gid
                st['street_side'] = 'foot' if hy > hs else 'head'
                stairs.append(st)
    # the planting bed behind the parapet (the ground climbs here, nobody walks there)
    par = unary_union([LineString(r['pts']) for r in rs if r['run'] == 'parapet'])
    bed = par.buffer(BED, cap_style='flat').intersection(high_poly)
    bed = bed if bed.geom_type == 'Polygon' else max(bed.geoms, key=lambda g: g.area)
    out = dict(
        note='tools/slice/junotappan.py: Junotäppan och Storkyrkoskolans gård; game frame (x east, z south), heights '
             'above the quays (terrain.json ref)',
        source_heights=src,
        yard=[[round(x, 3), round(z, 3)] for x, z in yard.exterior.coords],
        low=[[round(x, 3), round(z, 3)] for x, z in low_poly.exterior.coords],
        high=[[round(x, 3), round(z, 3)] for x, z in high_poly.exterior.coords],
        bed=[[round(x, 3), round(z, 3)] for x, z in bed.exterior.coords],
        level_low=round(hl, 2), level_high=round(hh, 2),
        retaining=[[[round(x, 3), round(z, 3)] for x, z in g.coords] for g in ret_lines],
        stairs=stairs,
        runs=rs,
        gates={k: dict(xz=[round(nodes[k][0], 3), round(nodes[k][1], 3)], w=w) for k, w in GATES.items()},
        park=[[round(x, 3), round(z, 3)] for x, z in (nodes[k] for k in ways[PARK_WAY])],
        playground=[[round(x, 3), round(z, 3)] for x, z in (nodes[k] for k in ways[PLAY_WAY])],
        school_way=SCHOOL_WAY,
    )
    out['trees'] = trees(out, yard, low_poly, bed, rs)
    out['play_items'] = play_items(low_poly)
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    json.dump(out, open(OUT_JSON, 'w'), indent=1, ensure_ascii=False)
    print(f'yard {yard.area:.0f} m2, playground level {low_poly.area:.0f} m2 at {hl:.2f} m, terrace {high_poly.area:.0f} m2 '
          f'at {hh:.2f} m, bed {bed.area:.0f} m2, retaining {sum(g.length for g in ret_lines):.1f} m, '
          f'{len(rs)} barrier pieces, {len(out["trees"])} trees')
    plot(out, xs, zs, H, yard)


def trees(out, yard, low_poly, bed, rs):
    """The trees, GUESSED places counted off the photos: the row of limes in the bed behind the parapet (1266618147657852
    shows five to six crowns over 25 m), two in the playground (4724553494240116, 476410070243810), a horse chestnut by
    the school's west corner (Storkyrkoskolan.JPG), and Tyska brunnsplan's two horse chestnuts from OSM (673934013,
    1811685749, 18 m, crown 4 m as tagged)."""
    out_t = []
    par = [r for r in rs if r['run'] == 'parapet']
    lines = [LineString(r['pts']) for r in par]
    yard_in = yard.buffer(-0.4)
    for L in lines:
        n = max(1, int(L.length // 6.5))
        for k in range(n):
            s = (k + 0.5) * L.length / n
            p = L.interpolate(s)
            # into the yard, the middle of the bed
            q = L.interpolate(min(L.length, s + 0.5))
            tx, tz = q.x - p.x, q.y - p.y
            l = math.hypot(tx, tz) or 1.0
            nx, nz = tz / l, -tx / l
            c = Point(p.x + nx * BED * 0.55, p.y + nz * BED * 0.55)
            if not yard_in.contains(c):
                c = Point(p.x - nx * BED * 0.55, p.y - nz * BED * 0.55)
            if yard_in.contains(c):
                out_t.append(dict(xz=[round(c.x, 2), round(c.y, 2)], kind='lind', h=15.0 + (k % 3) * 1.2, crown=4.2, where='parapet'))
    # the playground's two (GUESSED from the 2016 panoramas: one by the gate, one at the far end)
    for frac, h in ((0.25, 13.0), (0.75, 14.5)):
        b = low_poly.exterior
        p = low_poly.centroid
        out_t.append(dict(xz=None, kind='lind', h=h, crown=4.0, where='lekplats', frac=frac))
    inner = low_poly.buffer(-2.5)
    if inner.geom_type == 'MultiPolygon':
        inner = max(inner.geoms, key=lambda g: g.area)
    pts = list(inner.exterior.coords) if inner.area > 4 else list(low_poly.exterior.coords)
    ring = LineString(pts)
    for t in out_t:
        if t['xz'] is None:
            p = ring.interpolate(t.pop('frac') * ring.length)
            t['xz'] = [round(p.x, 2), round(p.y, 2)]
    # by the school's west corner (Storkyrkoskolan.JPG: a horse chestnut in front of the white block)
    out_t.append(dict(xz=[79.0, 163.5], kind='kastanj', h=14.0, crown=4.5, where='skolan'))
    # Tyska brunnsplan, OSM natural=tree with height 18 and crown diameter 4 (as tagged; the photos show wider crowns)
    nodes, _ = ll()
    for nid in ('673934013', '1811685749'):
        x, z = nodes[nid]
        out_t.append(dict(xz=[round(x, 2), round(z, 2)], kind='kastanj', h=16.0, crown=4.5, where='tyska-brunnsplan', osm=nid))
    return out_t


def play_items(low_poly):
    """The playground (GUESSED layout; the items are the ones in the 2016 panoramas): a wooden climbing tower with a
    roof and a slide, a swing frame (red), a sand pit."""
    c = low_poly.centroid
    # the long axis of the low area
    mrr = low_poly.minimum_rotated_rectangle
    cs = list(mrr.exterior.coords)
    e0 = np.subtract(cs[1], cs[0]); e1 = np.subtract(cs[2], cs[1])
    ax = e0 if np.linalg.norm(e0) > np.linalg.norm(e1) else e1
    ax = ax / np.linalg.norm(ax)
    ay = np.array([-ax[1], ax[0]])
    items = []
    for kind, du, dv in (('klattertorn', -4.0, 0.5), ('gunga', 4.5, 0.0), ('sandlada', 0.5, -1.5)):
        p = np.array([c.x, c.y]) + ax * du + ay * dv
        if not low_poly.buffer(-1.6).contains(Point(p)):
            q = shapely.ops.nearest_points(low_poly.buffer(-1.6), Point(p))[0]
            p = np.array([q.x, q.y])
        items.append(dict(kind=kind, xz=[round(float(p[0]), 2), round(float(p[1]), 2)], axis=[round(float(ax[0]), 4), round(float(ax[1]), 4)]))
    return items


def plot(out, xs, zs, H, yard):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(figsize=(13, 13))
    im = ax.imshow(H, extent=(xs[0], xs[-1], zs[-1], zs[0]), cmap='terrain', vmin=9, vmax=14.5)
    plt.colorbar(im, shrink=0.6)
    cs = ax.contour(xs, zs, H, levels=np.arange(8, 15, 0.5), colors='k', linewidths=0.4)
    ax.clabel(cs, fmt='%.1f', fontsize=6)
    for key, col in (('yard', 'w'), ('low', 'c'), ('bed', 'y')):
        p = np.array(out[key])
        ax.plot(p[:, 0], p[:, 1], color=col, lw=2)
    for r in out['runs']:
        p = np.array(r['pts'])
        ax.plot(p[:, 0], p[:, 1], color={'plaster_wall': 'orange', 'rail_wall': 'k', 'parapet': 'brown', 'iron_fence': 'm'}[r['kind']], lw=3)
    for g in out['retaining']:
        p = np.array(g)
        ax.plot(p[:, 0], p[:, 1], 'r-', lw=3)
    for st in out['stairs']:
        p = np.array(st['rect'] + st['rect'][:1])
        ax.plot(p[:, 0], p[:, 1], 'g-', lw=2)
        ax.annotate('', xy=st['head'], xytext=st['foot'], arrowprops=dict(arrowstyle='->', color='g'))
    for t in out['trees']:
        ax.add_patch(plt.Circle(t['xz'], t['crown'], color='g', alpha=0.35))
    for it in out['play_items']:
        ax.plot(*it['xz'], 'r^', ms=10)
        ax.text(*it['xz'], it['kind'], fontsize=8)
    for k, g in out['gates'].items():
        ax.plot(*g['xz'], 'bs', ms=8)
    ax.set_title(f"Junotäppan: lekplatsen {out['level_low']} m, terrassen {out['level_high']} m (Lantmäteriet)")
    ax.set_xlim(xs[0], xs[-1]); ax.set_ylim(zs[-1], zs[0]); ax.set_aspect('equal')
    plt.savefig(OUT_PNG, dpi=90, bbox_inches='tight')


if __name__ == '__main__':
    main()
