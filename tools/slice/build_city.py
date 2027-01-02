"""Hela Stadsholmen som spelbar nivå, ur OpenStreetMap (docs/stan-karta.md).

    python3 -I tools/slice/build_city.py

Same frame and the same file format as tools/slice/build_level.py (the slice), so the game reads it with the same
code: Three.js frame, metres, x east, y up, z south, origin 59.32501 N 18.07079 E.

Out:
  web/public/assets/city/city.json        walls, invisible walls (the quay edge), walkable area, nav, spawns and spawn
                                          zones, star spots, interiors, street widths, tiles
  web/public/assets/city/nav.png          nav grid over the whole island, 0.25 m per pixel, grey = walker bitmask
  blender/cache/city_plan.json            what Blender builds per tile: footprints (with the building passages cut out),
                                          tints, interiors, photo walls (blender/city_build.py reads it)
  blender/cache/city_plan.png             the plan, for checking by eye
  tools/slice/checks_city.json            the checks, among them that every street segment in OSM on the island is
                                          reached by the hero from the start

The walkable area is the island (OSM relation 2017429, Stadsholmen) minus the building footprints, with the building
passages (tunnel=building_passage) cut through the houses. Its only edge that is not a house wall is the quay edge,
which is the invisible wall (`boundary`). Footprints closer than 0.5 m are joined (as in the slice). Courtyards that no
street or passage reaches are left out of the walkable area.
"""
import json
import math
import os
import random
import sys
import time
import xml.etree.ElementTree as ET

import numpy as np
from PIL import Image
from scipy import ndimage
import shapely
from shapely import STRtree
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import linemerge, polygonize, unary_union, nearest_points

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_level as BL  # noqa: E402  the slice builder: OSM loading, widths, interiors, furniture
PV = BL.PV
ROOT = BL.ROOT
SRC = BL.SRC
OUT = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
PLAN_JSON = os.path.join(ROOT, 'blender', 'cache', 'city_plan.json')
PLAN_PNG = os.path.join(ROOT, 'blender', 'cache', 'city_plan.png')
CHECKS = os.path.join(HERE, 'checks_city.json')
if os.environ.get('CITY_OUT'):        # build elsewhere (the assembly: web/public/assets/city_next), the plan and checks beside it
    OUT = os.path.abspath(os.environ['CITY_OUT'])
    PLAN_JSON = os.path.join(OUT, '_build', 'city_plan.json')
    PLAN_PNG = os.path.join(OUT, '_build', 'city_plan.png')
    CHECKS = os.path.join(OUT, '_build', 'checks_city.json')
LM_OPTIONAL = ()   # ('marten-trotzigs-grand-smal',) narrows the alley to 0.9 m: hero passes, raptors (0.5 m radius) not
SLICE_JSON = os.path.join(ROOT, 'web', 'public', 'assets', 'level', 'vasterlanggatan.json')

ISLAND_REL = '2017429'
CELL = BL.CELL                       # 0.25 m: the narrowest alleys are under 1.5 m and the hero's radius is 0.35 m
WALKERS = BL.WALKERS
TREX_MIN_WIDTH = BL.TREX_MIN_WIDTH   # 3.5 m, and never in a gränd
CLOSE_GAP = BL.CLOSE_GAP
PASSAGE_W = 2.4                      # a building passage is cut this wide through the house
TILE = 64.0                          # Blender tiles (m): a block or two each, one GLB and one set of lightmaps
MAX_INTERIORS = 100
N_DINOS = dict(raptor=18, trike=7, trex=5)
N_PEOPLE = 120
MIN_DINO_FROM_HERO = 30.0
HERO = BL.HERO
HERO_HEADING = BL.HERO_HEADING
HIGHWAY_WALK = {'pedestrian', 'footway', 'steps', 'residential', 'service', 'tertiary', 'secondary', 'unclassified',
                'living_street', 'path', 'cycleway', 'tertiary_link', 'secondary_link', 'trunk', 'trunk_link', 'platform'}
# Places: the hiding-place table in TODO.md ("Gömställena är verkliga platser"). ll = the table's coordinate, or
# node = an OSM node. Where the place is indoors in a church (closed block) the star lies at its door.
TABLE_STARS = [
    dict(id='stortorgsbrunnen', ll=(59.324972, 18.070892), name='Stortorgsbrunnen', where='i brunnskaret',
         hint='I brunnskaret vid Stortorgsbrunnen mitt på Stortorget', well=True),
    dict(id='jarnpojken', ll=(59.325478, 18.072235), name='Järnpojken, Bollhustäppan', where='bredvid statyn',
         hint='Bredvid Järnpojken, pojken som tittar på månen, på Bollhustäppan'),
    dict(id='marten-trotzigs-grand', ll=(59.322937, 18.0727), name='Mårten Trotzigs gränd', where='på trappstegen',
         hint='På trappstegen i Mårten Trotzigs gränd, Stockholms smalaste gata'),
    dict(id='tyska-brunnen', ll=(59.323841, 18.072808), name='Tyska brunnen, Tyska brunnsplan', where='vid brunnen',
         hint='Vid brunnen på Tyska brunnsplan'),
    dict(id='sankt-goran', ll=(59.32512, 18.073719), name='Sankt Göran och draken, Köpmantorget', where='under draken',
         hint='Under draken vid Sankt Göran på Köpmantorget'),
    dict(id='evert-taube', ll=(59.322665, 18.073375), name='Evert Taube, Järntorget', where='vid statyn',
         hint='Vid Evert Taube på Järntorget'),
    dict(id='branda-tomten', ll=(59.324839, 18.072972), name='Brända tomten', where='under trädet och bänken',
         hint='Under trädet vid bänken på Brända tomten'),
    dict(id='lejonbacken', ll=(59.327848, 18.07275), name='Lejonbacken', where='bakom ett lejon',
         hint='Bakom ett av lejonen på Lejonbacken vid Slottet'),
    dict(id='obelisken', ll=(59.325867, 18.071506), name='Obelisken, Slottsbacken', where='vid foten',
         hint='Vid foten av obelisken på Slottsbacken'),
    dict(id='storkyrkan', ll=(59.325733, 18.070335), name='Storkyrkan', where='vid kyrkporten',
         hint='Vid porten till Storkyrkan (kyrkan är stängd i spelet, Sankt Göran-skulpturen står inne)', church=True),
]
# indoor: (interior id, where, hint); the cell farthest from its door, as in the slice
INDOOR_STARS = BL.INDOOR_STARS + [
    ('storkyrkoskolan', 'i klassrummet', 'I klassrummet längst in i Storkyrkoskolan vid Tyska brunnsplan'),
    ('den-gyldene-freden', 'längst in i källaren', 'Längst in i Den Gyldene Freden, i källaren under Österlånggatan'),
]
SCHOOL_NODE = '1782015598'
WELL_XY = PV.ll2xy(59.3249721, 18.0708916)   # Stortorgsbrunnen, OSM node 1811685742 (as the pilot)
GYLDENE_NODE = '418309200'


def log(*a):
    print('[stad]', *a, flush=True)


T0 = time.time()


def lap(what):
    log(f'{what} ({time.time() - T0:.1f} s)')


to3 = BL.to3


# ================================================================ OSM
def load_island():
    root = ET.parse(os.path.join(SRC, 'osm_gamla_stan_raw.osm')).getroot()
    nodes = {n.get('id'): PV.ll2xy(float(n.get('lat')), float(n.get('lon'))) for n in root.iter('node')}
    ways = {w.get('id'): [nd.get('ref') for nd in w.iter('nd')] for w in root.iter('way')}
    rel = next(r for r in root.iter('relation') if r.get('id') == ISLAND_REL)
    lines = [LineString([nodes[n] for n in ways[m.get('ref')]]) for m in rel.iter('member') if m.get('type') == 'way']
    polys = list(polygonize(linemerge(unary_union(lines))))
    isl = max(polys, key=lambda p: p.area)
    return orient(isl, 1.0)


# Relation buildings get negative ids, -(16 * relation id + outer ring), and the pieces a passage cuts a house into
# -(2e9 + n): Blender keeps ids in 32-bit ints, and OSM way ids are positive.
CARVE_ID = 2_000_000_000


def load_buildings_raw(island):
    """Every building and building:part in the raw OSM extract, ways and multipolygon relations (outer rings; the
    courtyards inside are not walkable anyway). The pilot's geojson stops at 18.0665 E and has no relations, which left
    out the palace, Riddarhuset and the big blocks along Skeppsbron."""
    root = ET.parse(os.path.join(SRC, 'osm_gamla_stan_raw.osm')).getroot()
    nodes = {n.get('id'): PV.ll2xy(float(n.get('lat')), float(n.get('lon'))) for n in root.iter('node')}
    wnodes, wtags = {}, {}
    for w in root.iter('way'):
        wnodes[w.get('id')] = [nd.get('ref') for nd in w.iter('nd')]
        wtags[w.get('id')] = {t.get('k'): t.get('v') for t in w.iter('tag')}
    area = island.buffer(2.0)
    outlines, parts = [], []

    def add(oid, tags, poly, k0=0):
        """One record per simple polygon. A courtyard (a hole over 20 m2) stays open: the building is cut in two
        through it, north to south, so the pieces are simple polygons the pilot can build and the courtyard is reached
        through its passages (Brantingtorget, the palace's courtyards)."""
        if not poly.is_valid:
            poly = poly.buffer(0)
        if poly.geom_type == 'MultiPolygon':
            poly = max(poly.geoms, key=lambda g: g.area)
        if poly.is_empty or poly.area < 2 or not area.contains(poly.representative_point()):
            return
        big = [h for h in poly.interiors if Polygon(h).area > 20.0]
        if big:
            from shapely.ops import split
            h = Polygon(big[0])
            cx = h.centroid.x
            x0_, y0_, x1_, y1_ = poly.bounds
            pieces = [g for g in split(Polygon(poly.exterior, big), LineString([(cx, y0_ - 1), (cx, y1_ + 1)])).geoms if g.area > 2]
            for k, pg in enumerate(sorted(pieces, key=lambda g: -g.area)):
                add(oid if k == 0 else -(abs(int(oid)) + 8 + k0 + k), tags, pg, k0 + 1)
            return
        rec = dict(id=int(oid), tags=dict(tags, id=str(oid)), poly=orient(Polygon(poly.exterior.coords), 1.0))
        (parts if 'building:part' in tags else outlines).append(rec)
    # A roof is not a house (2026-12-01): way 23745132, building=roof over the platforms of the Gamla stan underground
    # station, was raised as a 150 m house with windows and doors along Munkbroleden. Roofs and the building:parts
    # inside them are left out here; the station is a landmark (tools/slice/tunnelbanan.py).
    roofs = [Polygon([nodes[k] for k in ns]).buffer(0) for wid, ns in wnodes.items()
             if wtags[wid].get('building') == 'roof' and len(ns) >= 4 and ns[0] == ns[-1] and all(k in nodes for k in ns)]
    for wid, ns in wnodes.items():
        tg = wtags[wid]
        if ('building' not in tg and 'building:part' not in tg) or len(ns) < 4 or ns[0] != ns[-1]:
            continue
        if any(k not in nodes for k in ns):
            continue
        if tg.get('building') == 'roof':
            continue
        pg = Polygon([nodes[k] for k in ns])
        if 'building:part' in tg and 'building' not in tg and any(r.contains(pg.buffer(0).representative_point()) for r in roofs):
            continue
        add(wid, tg, pg)
    for rel in root.iter('relation'):
        tg = {t.get('k'): t.get('v') for t in rel.iter('tag')}
        if 'building' not in tg and 'building:part' not in tg:
            continue
        lines = []
        for m in rel.iter('member'):
            if m.get('type') == 'way' and m.get('role') in ('outer', '') and m.get('ref') in wnodes:
                ns = wnodes[m.get('ref')]
                if all(k in nodes for k in ns) and len(ns) > 1:
                    lines.append(LineString([nodes[k] for k in ns]))
        if not lines:
            continue
        u = unary_union(lines)
        polys = list(polygonize(linemerge(u) if u.geom_type == 'MultiLineString' else u))
        inner = []
        for m in rel.iter('member'):
            if m.get('type') == 'way' and m.get('role') == 'inner' and m.get('ref') in wnodes:
                ns = wnodes[m.get('ref')]
                if all(k in nodes for k in ns) and len(ns) > 1:
                    inner.append(LineString([nodes[k] for k in ns]))
        holes = []
        if inner:
            ui = unary_union(inner)
            holes = list(polygonize(linemerge(ui) if ui.geom_type == 'MultiLineString' else ui))
        for k, pg in enumerate(sorted(polys, key=lambda g: -g.area)[:7]):
            hs = [h for h in holes if pg.contains(h.representative_point())]
            if hs:
                pg = pg.difference(unary_union(hs))
            add(-(16 * int(rel.get('id')) + k), tg, pg)
    return outlines, parts


def passages(osm, island):
    """Building passages: the corridor each one cuts through the houses (pilot frame)."""
    nodes, ways = osm[2], osm[4]
    out = []
    for wid, w in ways.items():
        tg = w['tags']
        if tg.get('highway') not in HIGHWAY_WALK:
            continue
        # building passages, and the named alleys that run under a house (tunnel=yes on a gränd: Yxsmedsgränd,
        # Stora Hoparegränd, Skeppar Olofs gränd)
        alley_tunnel = tg.get('tunnel') == 'yes' and 'gränd' in (tg.get('name') or '').lower() and \
            tg.get('highway') in ('footway', 'pedestrian', 'steps')
        if tg.get('tunnel') != 'building_passage' and not alley_tunnel:
            continue
        pts = [nodes[k] for k in w['nodes'] if k in nodes]
        if len(pts) < 2:
            continue
        ln = LineString(pts)
        if not island.contains(ln.centroid):
            continue
        # carried 0.6 m past both ends so the cut opens onto the street
        a, b = np.array(pts[0]), np.array(pts[-1])
        da = BL.unit(a - np.array(pts[1])) if len(pts) > 1 else np.zeros(2)
        db = BL.unit(b - np.array(pts[-2]))
        ext = LineString([tuple(a + da * 0.6)] + pts + [tuple(b + db * 0.6)])
        w_ = PASSAGE_W if tg.get('highway') in ('service', 'pedestrian') else 2.0
        out.append(dict(way=wid, name=tg.get('name'), highway=tg.get('highway'),
                        poly=ext.buffer(w_ / 2, cap_style='flat', join_style='mitre', mitre_limit=2.0)))
    return out


def open_gaps(osm, houses, parts, foot):
    """Stretches of a footway that run in the open inside a house outline (2026-10-30): Klockgjutargränd and
    Kolmätargränd go under Förvaltningshuset in two passages each, with a few metres of open sky between them. OSM's
    relation outline covers the open bit, but its building:parts do not, and Blender builds the parts (the pilot uses
    the low parts instead of the outline when they cover over 70 % of it), so the bit is open in the model and was shut
    in the nav. Where a walkway (not a tunnel, layer 0) runs over 1 m inside such an outline and outside every low
    part, the outline minus the parts within 1.2 m of the way is opened (in the nav and the ground, not the walls)."""
    nodes, ways = osm[2], osm[4]
    def fnum(v):   # as the pilot's fnum
        try:
            return float(str(v).replace(',', '.').split()[0])
        except Exception:
            return None
    low = [p for p in parts if not fnum(p['tags'].get('min_height'))]
    tree = STRtree([p['poly'] for p in low])
    out = []
    for wid, w in ways.items():
        tg = w['tags']
        if tg.get('highway') not in HIGHWAY_WALK or tg.get('tunnel') or tg.get('indoor') == 'yes' or tg.get('layer') not in (None, '0'):
            continue
        pts = [nodes[k] for k in w['nodes'] if k in nodes]
        if len(pts) < 2:
            continue
        ln = LineString(pts)
        for o in houses:
            g = foot[o['id']]
            seg = g.intersection(ln)
            if seg.length < 1.0:
                continue
            inside = [low[k] for k in tree.query(o['poly'].buffer(0.5)) if o['poly'].buffer(0.5).contains(low[k]['poly'].representative_point())]
            if not inside or sum(p['poly'].area for p in inside) <= 0.7 * o['poly'].area:
                continue        # the outline itself is built: the way runs indoors
            pu = unary_union([p['poly'] for p in inside])
            if seg.difference(pu).length < 0.9 * seg.length:
                continue        # the way runs under a part: not open
            gp = g.intersection(seg.buffer(1.2, cap_style='flat')).difference(pu)
            for q in (gp.geoms if hasattr(gp, 'geoms') else [gp]):
                if q.geom_type == 'Polygon' and q.area > 2.0:
                    out.append(dict(way=wid, name=tg.get('name'), house=o['id'], poly=orient(q, 1.0)))
    return out


# ================================================================ interiors (wrapping the slice's planner)
def furnish_city(it, L):
    """The slice's furniture, plus a school: a cloakroom in front (coat rails, benches), a classroom behind (desks in
    rows facing the teacher's desk, drawings on the walls). Invented, like everything indoors."""
    if it['kind'] != 'school':
        return _FURNISH(it, L)
    front, back = it['front_room'], it['back_room']
    c, t, n = it['c'], it['t'], it['n']
    dc = c + n * (BL.WALL_T + 1.0)
    cls = back if back is not None else front
    if back is not None:
        L.along_walls('rail', front, 'front', gap=0.3, door_c=dc, limit=4)
        L.along_walls('bench', front, 'front', door_c=dc, limit=3)
        oc = it['opening_c']
        L.along_walls('desk', cls, 'back', door_c=oc, order='far', limit=1)
        L.grid('desk', cls, 'back', t, n, 2.0, 1.9, limit=12)
        L.along_walls('art', cls, 'back', gap=0.9, door_c=oc, z0=1.3, limit=6)
    else:
        L.along_walls('rail', front, 'front', gap=0.3, door_c=dc, limit=2)
        L.along_walls('desk', cls, 'front', door_c=dc, order='far', limit=1)
        L.grid('desk', cls, 'front', t, n, 2.0, 1.9, limit=10)
        L.along_walls('art', cls, 'front', gap=0.9, door_c=dc, z0=1.3, limit=6)


_FURNISH = BL.furnish


# ================================================================ nav: clearance on a 9-million-cell grid
def grid_frame(geom):
    xs0, ys0, xs1, ys1 = geom.bounds
    x0 = math.floor(xs0 / CELL) * CELL - CELL
    z0 = math.floor(-ys1 / CELL) * CELL - CELL
    W = int(math.ceil((xs1 - x0) / CELL)) + 2
    H = int(math.ceil((-ys0 - z0) / CELL)) + 2
    return x0, z0, W, H


def clearance(geom, G, exact_below=2.4, chunk=400_000):
    """Distance from each cell centre to the boundary of geom (0 outside). A Euclidean distance transform of the
    rasterised area gives it to within half a cell diagonal; where that is under exact_below the distance is computed
    exactly against the polygon's edges (every bit decision is under 2.2 m)."""
    x0, z0, W, H = G['x0'], G['z0'], G['W'], G['H']
    shapely.prepare(geom)
    cx = (x0 + (np.arange(W) + 0.5) * CELL)
    inside = np.zeros((H, W), bool)
    rows = max(1, chunk // W)
    for i0 in range(0, H, rows):
        i1 = min(H, i0 + rows)
        zz = z0 + (np.arange(i0, i1) + 0.5) * CELL
        X, Z = np.meshgrid(cx, zz)
        inside[i0:i1] = shapely.contains_xy(geom, X.ravel(), (-Z).ravel()).reshape(i1 - i0, W)
    edt = ndimage.distance_transform_edt(inside) * CELL
    ii, jj = np.nonzero(inside & (edt < exact_below))
    segs = []

    # (a difference can leave a line or a point beside the polygons, in a collection: only areas have edges to be clear of;
    # innerstaden's block_1_-4 had a LineString here, 2027-01-02)
    def polygons(g):
        if g.geom_type == 'Polygon':
            yield g
        elif hasattr(g, 'geoms'):
            for q in g.geoms:
                yield from polygons(q)

    for pg in polygons(geom):
        for r in [pg.exterior] + list(pg.interiors):
            c = np.asarray(r.coords)
            segs.append(shapely.linestrings(np.stack([c[:-1], c[1:]], axis=1)))
    segs = np.concatenate(segs)
    tree = STRtree(segs)
    clear = edt.copy()
    for k in range(0, len(ii), chunk):
        a, b = ii[k:k + chunk], jj[k:k + chunk]
        pts = shapely.points(x0 + (b + 0.5) * CELL, -(z0 + (a + 0.5) * CELL))
        _, d = tree.query_nearest(pts, return_distance=True, all_matches=False)
        clear[a, b] = d
    clear[~inside] = 0.0
    return clear, inside


def cell_of(G, p):
    return int((-p[1] - G['z0']) // CELL), int((p[0] - G['x0']) // CELL)


def centre_of(G, i, j):
    return np.array([G['x0'] + (j + 0.5) * CELL, -(G['z0'] + (i + 0.5) * CELL)])


def label4(mask):
    return ndimage.label(mask, structure=[[0, 1, 0], [1, 1, 1], [0, 1, 0]])[0]


def mask_of(geom, G, chunk=400_000):
    x0, z0, W, H = G['x0'], G['z0'], G['W'], G['H']
    gx0, gy0, gx1, gy1 = geom.bounds
    j0, j1 = max(0, int((gx0 - x0) / CELL) - 1), min(W, int((gx1 - x0) / CELL) + 2)
    i0, i1 = max(0, int((-gy1 - z0) / CELL) - 1), min(H, int((-gy0 - z0) / CELL) + 2)
    out = np.zeros((H, W), bool)
    if i1 <= i0 or j1 <= j0:
        return out
    cx = x0 + (np.arange(j0, j1) + 0.5) * CELL
    cz = z0 + (np.arange(i0, i1) + 0.5) * CELL
    X, Z = np.meshgrid(cx, cz)
    out[i0:i1, j0:j1] = shapely.contains_xy(geom, X.ravel(), (-Z).ravel()).reshape(i1 - i0, j1 - j0)
    return out


def bfs_steps(mask, seed):
    dist = np.full(mask.shape, -1, np.int32)
    H, W = mask.shape
    q = [seed]
    dist[seed] = 0
    for (i, j) in q:
        for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            a, b = i + di, j + dj
            if 0 <= a < H and 0 <= b < W and dist[a, b] < 0 and mask[a, b]:
                dist[a, b] = dist[i, j] + 1
                q.append((a, b))
    return dist


def spread(cands, n, min_d, avoid, rng, score=None):
    """Farthest-point picks among candidate points (pilot frame), at least min_d apart and from `avoid`."""
    if not len(cands):
        return []
    idx = rng.sample(range(len(cands)), min(len(cands), 6000))
    P = cands[idx]
    d = np.full(len(P), np.inf)
    for a in avoid:
        d = np.minimum(d, np.hypot(P[:, 0] - a[0], P[:, 1] - a[1]))
    out = []
    for _ in range(n):
        s = d.copy()
        if score is not None:
            s = s + score[idx]
        k = int(np.argmax(s))
        if d[k] < min_d:
            break
        out.append(P[k])
        d = np.minimum(d, np.hypot(P[:, 0] - P[k, 0], P[:, 1] - P[k, 1]))
    return out


# ================================================================ main
def main():
    osm = BL.load_osm()
    _, _, nodes, ntags, ways = osm
    island = load_island()
    outlines, parts = load_buildings_raw(island)
    osm = (outlines, parts, nodes, ntags, ways)
    lap(f'island {island.area:.0f} m2, bounds {[round(v) for v in island.bounds]}')
    houses = [o for o in outlines if island.buffer(2.0).contains(o['poly'].representative_point())]
    pas = passages(osm, island)
    cut = unary_union([p['poly'] for p in pas]) if pas else Polygon()
    carved = {}
    foot = {}
    for o in houses:
        p = o['poly']
        if p.intersects(cut) and p.intersection(cut).area > 0.5:
            q = p.difference(cut)
            carved[o['id']] = q
            foot[o['id']] = q
        else:
            foot[o['id']] = p
    lap(f'{len(houses)} houses on the island, {len(pas)} building passages cut through {len(carved)} of them')
    gaps = open_gaps(osm, houses, parts, foot)
    lap(f'{len(gaps)} open stretches of alley inside a house outline that its parts leave open: '
        + ', '.join(f"{g['name']} {g['poly'].area:.0f} m2" for g in gaps))

    # ---- walkable: island minus footprints (gaps under 0.5 m closed), the main area reached from the start
    # Stortorgsbrunnen stands on the square: a 3.5 m block (blender/pilot_gamla_stan.py well(), its base 1.75 m out)
    well = box(WELL_XY[0] - 1.75, WELL_XY[1] - 1.75, WELL_XY[0] + 1.75, WELL_XY[1] + 1.75)
    _lmp = json.load(open(os.path.join(ROOT, 'src_assets', 'landmarks', 'placement.json')))['landmarks']
    extra = [Polygon(ob['ring']) for k, e in _lmp.items() if not e['optional'] or k in LM_OPTIONAL for ob in e['obstacles']]
    import tunnelbanan as TB   # the station where the roof stood: its outline and the tunnel mouth are closed ground
    extra_src = [0] * len(extra)   # 0 = no house and low (the well, a pedestal: a T. rex sees over it, director.js)
    for ob in TB.obstacles():      # the station is tall: its walls keep the roof's OSM id, as before 2026-12-01
        extra.append(Polygon(ob['ring']))
        extra_src.append(ob.get('house', 0))
    U = unary_union(list(foot.values()) + [well])   # the extras stay out of U: a terrace by a facade would change its wall
    closed = U.buffer(CLOSE_GAP, join_style='mitre', mitre_limit=3).buffer(-CLOSE_GAP, join_style='mitre', mitre_limit=3)
    blocks = unary_union([U, closed]).difference(cut)   # a passage stays open even where the close-up joined it
    free = island.difference(blocks)
    pieces = list(free.geoms) if hasattr(free, 'geoms') else [free]
    play = next(g for g in pieces if g.buffer(0.01).contains(Point(HERO)))
    dropped = [g for g in pieces if g is not play]
    play = play.simplify(0.01, preserve_topology=True)
    lap(f'walkable {play.area:.0f} m2 in one piece; {len(dropped)} pieces no street reaches ({sum(g.area for g in dropped):.0f} m2, courtyards)')

    # Blocks for widths: the footprints as obstacles, plus the water outside the island
    sea = box(*island.buffer(60).bounds).difference(island)
    B = BL.Blocks([*foot.values(), sea])

    # ---- walls: footprint edges along the walkable area; boundary: the quay edge
    zone = play.buffer(0.15)
    shapely.prepare(zone)
    walls, wall_src = [], []
    tree_h = STRtree([foot[o['id']] for o in houses])
    for o in houses:
        g = foot[o['id']]
        if g.distance(play) > 0.3:
            continue
        for pg in (g.geoms if hasattr(g, 'geoms') else [g]):
            if pg.geom_type != 'Polygon':
                continue
            cs = list(orient(pg, 1.0).exterior.coords)
            for a, b in zip(cs, cs[1:]):
                e = LineString([a, b])
                if e.length < 0.02:
                    continue
                if e.intersection(zone).length > 0.25:
                    walls.append((a, b))
                    wall_src.append(o['id'])
    for a, b in zip(list(well.exterior.coords), list(well.exterior.coords)[1:]):
        walls.append((a, b))
        wall_src.append(0)       # 0 = no house: the well
    for g, src in zip(extra, extra_src):   # landmark obstacles (obelisk, S:t Göran's pedestal, Järntorget's terraces), after the houses
        cs = list(orient(g, 1.0).exterior.coords)
        for a, b in zip(cs, cs[1:]):
            walls.append((a, b))
            wall_src.append(src)
    # passage side walls belong to the house: they are footprint edges of the carved polygon already
    near_house = U.buffer(0.3)
    shapely.prepare(near_house)
    isl_s = island.simplify(0.15, preserve_topology=True)
    boundary = []
    cs = list(play.exterior.coords)
    for a, b in zip(cs, cs[1:]):
        e = LineString([a, b])
        if e.length < 0.01:
            continue
        mid = e.interpolate(0.5, normalized=True)
        if near_house.contains(mid):
            continue
        boundary.append((a, b))
    # merge collinear runs of the quay edge
    merged = []
    for a, b in boundary:
        if merged and math.dist(merged[-1][1], a) < 1e-6:
            pa, pb = np.array(merged[-1][0]), np.array(merged[-1][1])
            t1, t2 = BL.unit(pb - pa), BL.unit(np.array(b) - pb)
            if abs(t1[0] * t2[1] - t1[1] * t2[0]) < 0.02 and np.dot(t1, t2) > 0 and math.dist(pa, b) < 12:
                merged[-1] = (merged[-1][0], b)
                continue
        merged.append((a, b))
    boundary = merged
    lap(f'{len(walls)} house walls along the walkable area, {len(boundary)} quay-edge segments ({sum(math.dist(a, b) for a, b in boundary):.0f} m)')

    # ---- streets: every named way on the island, widths measured as in the slice
    named = {}
    for wid, w in ways.items():
        tg = w['tags']
        if tg.get('highway') not in HIGHWAY_WALK or not tg.get('name'):
            continue
        if tg.get('tunnel') in ('yes',) or tg.get('indoor') == 'yes' or (tg.get('layer') not in (None, '0') and tg.get('tunnel') != 'building_passage'):
            continue
        pts = [nodes[k] for k in w['nodes'] if k in nodes]
        if len(pts) < 2:
            continue
        ln = LineString(pts).intersection(play.buffer(0.5))
        for g in (ln.geoms if hasattr(ln, 'geoms') else [ln]):
            if g.geom_type == 'LineString' and g.length > 2.0:
                named.setdefault(tg['name'], []).append(g)
    measured = []
    for name, lines in sorted(named.items()):
        u = unary_union(lines)
        m = linemerge(u) if u.geom_type == 'MultiLineString' else u
        gs = list(m.geoms) if hasattr(m, 'geoms') else [m]
        for g in gs:
            if g.length < 3.0:
                continue
            try:
                cl, sec, stt = BL.widths(B, g)
            except Exception as e:   # nothing measurable (all stations open: a square)
                cl, sec, stt = g, [], None
            measured.append(dict(name=name, kind='gränd' if 'gränd' in name.lower() else 'gata', line=cl, sec=sec, stats=stt))
    lap(f'{len(named)} named streets, {len(measured)} pieces measured')

    # ---- interiors: the slice's planner over the whole island, capped
    slice_lv = json.load(open(SLICE_JSON))
    slice_ids = {it['osm_node']: it['id'] for it in slice_lv['interiors']}
    BL.SHOP_AMENITY['school'] = 'school'
    BL.KIND_NAME['school'] = 'Skola'
    BL.furnish = furnish_city
    nt = dict(ntags)
    ok_walls = [(w, s) for w, s in zip(walls, wall_src) if s not in carved and s != 0]
    near = [dict(o, poly=foot[o['id']]) for o in houses if o['id'] not in carved]
    cand = BL.plan_interiors(near, play, [w for w, _ in ok_walls], [s for _, s in ok_walls], nodes, nt, check_unique=False)
    lap(f'{len(cand)} candidate rooms')
    keep = [r for r in cand if r['osm_node'] in slice_ids or str(r['osm_node']) in (SCHOOL_NODE, GYLDENE_NODE)]
    rest = [r for r in cand if r not in keep]
    # the rest spread over the island: farthest-point order from what is kept, one room per house first
    rng = random.Random(7)
    chosen = list(keep)
    houses_used = {r['house'] for r in chosen}
    pool = sorted(rest, key=lambda r: (r['house'] in houses_used, -r['room'].area))
    while len(chosen) < MAX_INTERIORS and pool:
        cc = np.array([r['c'] for r in chosen])
        best = max(pool, key=lambda r: (r['house'] not in houses_used, float(np.min(np.hypot(cc[:, 0] - r['c'][0], cc[:, 1] - r['c'][1]))) if len(cc) else 0))
        pool.remove(best)
        chosen.append(best)
        houses_used.add(best['house'])
    # a house's second shop is kept only with its first: a house split for two shops must not lose half of itself
    used_ids = set()
    for r in chosen:
        base = slice_ids.get(r['osm_node']) or (BL.slug(r['name']) if r['name'] else None)
        if str(r['osm_node']) == SCHOOL_NODE:
            base = 'storkyrkoskolan'
        if base is None:
            base = f"{BL.slug(BL.KIND_NAME[r['kind']])}-{r['house']}"
        iid = base if base not in used_ids else f"{base}-{r['house']}"
        r['id'] = iid
        used_ids.add(iid)
    interiors = chosen
    school = next((r for r in interiors if r['kind'] == 'school'), None)
    lap(f'{len(interiors)} rooms chosen (cap {MAX_INTERIORS}), Storkyrkoskolan {"in" if school else "MISSING"}')

    if extra:   # the landmark obstacles leave the walkable area only now: the house walls, streets and rooms are as before
        play = play.difference(unary_union(extra))
        if play.geom_type != 'Polygon':
            play = max(play.geoms, key=lambda g: g.area)
        blocked = [r['id'] for r in interiors if any(g.distance(LineString([tuple(r['da']), tuple(r['db'])])) < 1.2 for g in extra)]
        lap(f'{len(extra)} landmark obstacles out of the walkable area; rooms with a door within 1.2 m of one: {blocked}')
    walls_out, wall_src_out = BL.split_facades(walls, wall_src, interiors)
    if gaps:   # a passage's end face where it opens onto an open stretch is no wall: it shrinks to a point at its first
        # end (the house corner), so every wall index stays as it was (houses.json, the photo walls and the signs)
        gz = unary_union([g['poly'] for g in gaps]).buffer(0.15)
        walls_out = list(walls_out)
        opened = []
        for k, (a, b) in enumerate(walls_out):
            e = LineString([a, b])
            if e.length > 0.3 and e.intersection(gz).length > 0.9 * e.length:
                walls_out[k] = (a, a)
                opened.append(k)
        lap(f'passage ends onto the open stretches, walls shrunk to a point: {opened}')
    int_walls = [seg for r in interiors for seg in BL.interior_walls(r)]
    for r in interiors:
        r['passage'] = Polygon([tuple(r['da'] - r['n'] * 0.25), tuple(r['db'] - r['n'] * 0.25),
                                tuple(r['db'] + r['n'] * (BL.WALL_T + 0.3)), tuple(r['da'] + r['n'] * (BL.WALL_T + 0.3))])
    # the open stretches between two passages go into the nav only (hero and raptor): the walls, the walkable area,
    # the streets, the star spots and the spawns are as before (the built parts' facades along them become walls in
    # tools/slice/apply_mesh_nav.py)
    walk_all = unary_union([play] + [r['passage'] for r in interiors] + [r['walk_free'] for r in interiors] + [g['poly'].buffer(0.1, join_style='mitre') for g in gaps])   # 0.1 m: no crack where it meets a passage

    # ---- nav grid over the whole island
    x0, z0, W, H = grid_frame(island.buffer(1.0))
    G = dict(x0=x0, z0=z0, W=W, H=H)
    lap(f'nav grid {W} x {H} = {W * H / 1e6:.1f} M cells')
    clear, inside = clearance(play, G)
    lap('clearance street')
    clear_all, inside_all = clearance(walk_all, G)
    lap('clearance with rooms')
    in_int = np.zeros((H, W), bool)
    for r in interiors:
        in_int |= mask_of(unary_union([r['floor'], r['passage']]), G)
    masks, street = {}, {}
    for k, (bit, rad) in WALKERS.items():
        street[k] = clear >= rad
        masks[k] = (clear_all >= rad) if k in ('hero', 'raptor') else (street[k] & ~in_int)
    # T. rex: where a 3.5 m disc fits, and never in a gränd (the slice's rule, island-wide)
    rr = TREX_MIN_WIDTH / 2
    core = clear >= rr
    kk = int(math.ceil(rr / CELL))
    yy, xx = np.mgrid[-kk:kk + 1, -kk:kk + 1]
    disc = (xx ** 2 + yy ** 2) * CELL ** 2 <= rr ** 2
    wide = ndimage.binary_dilation(core, structure=disc)
    alley_lines = [m['line'] for m in measured if m['kind'] == 'gränd']
    main_lines = [m['line'] for m in measured if m['kind'] == 'gata']
    alley_zone = unary_union([l.buffer(4.0, cap_style='flat') for l in alley_lines]).difference(
        unary_union([l.buffer(3.0) for l in main_lines])) if alley_lines else Polygon()
    in_alley = mask_of(alley_zone, G) if not alley_zone.is_empty else np.zeros((H, W), bool)
    masks['trex'] &= wide & ~in_alley
    street['trex'] &= wide & ~in_alley
    # each big walker keeps only its largest connected area (no dinosaur stranded on a 3 m square of quay)
    for k in ('trex', 'trike'):
        lab = label4(masks[k])
        if lab.max():
            cnt = np.bincount(lab.ravel())
            cnt[0] = 0
            big = cnt >= 0.02 * cnt.sum()
            masks[k] = big[lab]
    nav = np.zeros((H, W), np.uint8)
    for k, (bit, rad) in WALKERS.items():
        nav |= np.where(masks[k], bit, 0).astype(np.uint8)
    lap('nav bits ' + str({k: int(m.sum()) for k, m in masks.items()}))

    labs = {k: label4(m) for k, m in masks.items()}
    hi_, hj_ = cell_of(G, HERO)
    hcomp = labs['hero'][hi_, hj_]
    hero_main = labs['hero'] == hcomp

    # ---- star spots
    rng = random.Random(53)
    hero_free = play.buffer(-(WALKERS['hero'][1] + 0.2))
    shapely.prepare(hero_free)
    stars = []
    by_id = {o['id']: foot[o['id']] for o in houses}
    # the slice's outdoor spots, by the slice's rules
    for st in BL.STARS:
        q = np.array(nodes[st['node']])
        target = q
        if st.get('wall'):
            target = np.array(nearest_points(by_id[st['wall']].exterior, Point(q))[0].coords[0])
        elif st.get('corner'):
            target = np.array(min(by_id[st['corner']].exterior.coords, key=lambda c: math.dist(c, q)))
        p = target if hero_free.contains(Point(target)) else np.array(nearest_points(hero_free, Point(target))[0].coords[0])
        stars.append(dict(id=st['id'], name=st['name'], hint=st['hint'], node=st['node'], p=p, target=target,
                          off=float(math.dist(p, target)), src='slice'))
    well_xy = np.array(WELL_XY)
    for st in TABLE_STARS:
        q = np.array(PV.ll2xy(*st['ll']))
        target = q
        if st.get('well'):     # in the basin's lee: 2.0 m from the well's centre, on the side towards the hero start
            target = well_xy + BL.unit(np.array(HERO) - well_xy) * 2.0
        if st.get('church'):   # the church is closed: its door, the nearest point on its walls
            hid = min(houses, key=lambda o: foot[o['id']].distance(Point(q)))['id']
            target = np.array(nearest_points(foot[hid].exterior, Point(q))[0].coords[0])
        p = target if hero_free.contains(Point(target)) else np.array(nearest_points(hero_free, Point(target))[0].coords[0])
        stars.append(dict(id=st['id'], name=st['name'] + ', ' + st['where'], hint=st['hint'], node=None, p=p,
                          target=target, off=float(math.dist(p, target)), src='TODO.md'))
    by_int = {r['id']: r for r in interiors}
    for iid, where, hint in INDOOR_STARS:
        r = by_int.get(iid)
        if r is None:
            log('indoor star: no interior', iid)
            continue
        floor = r['floor']
        fx0, fy0, fx1, fy1 = floor.buffer(4).bounds
        ia, ja = cell_of(G, (fx0, fy1))
        ib, jb = cell_of(G, (fx1, fy0))
        ia, ja, ib, jb = max(0, ia), max(0, ja), min(H, ib + 1), min(W, jb + 1)
        sub = masks['hero'][ia:ib, ja:jb]
        si, sj = cell_of(G, r['c'] + r['n'] * (BL.WALL_T + 0.5))
        dist = bfs_steps(sub, (si - ia, sj - ja))
        fm = mask_of(floor, G)[ia:ib, ja:jb]
        cand_ = np.argwhere(fm & (dist > 0) & (clear_all[ia:ib, ja:jb] >= 0.55))
        own = [LineString([tuple(a), tuple(b)]) for a, b in BL.interior_walls(r)]
        eye = r['c'] + r['n'] * (BL.WALL_T + 0.2)
        best = None
        for i, j in cand_:
            pc = centre_of(G, i + ia, j + ja)
            ok = True
            for f in np.linspace(0.0, 1.0, 16):    # the tests walk the hero onto it from 1.5 m south
                a2, b2 = cell_of(G, pc + np.array([0.0, -1.5 * f]))
                if not masks['hero'][a2, b2]:
                    ok = False
                    break
            if not ok:
                continue
            seen = not any(LineString([tuple(eye), tuple(pc)]).crosses(w) for w in own)
            sc = dist[i, j] + (0 if seen else 60)
            if best is None or sc > best[0]:
                best = (sc, pc, seen, int(dist[i, j]))
        if best is None:
            log('indoor star: no cell in', iid)
            continue
        stars.append(dict(id=f'{iid}-inne', name=f"{r['name']}, {where}", hint=hint, node=str(r['osm_node']), p=best[1],
                          target=best[1], off=0.0, indoor=iid, seen_from_door=best[2], steps_from_door=best[3], src='indoor'))
    lap(f'{len(stars)} star spots')

    # ---- spawns: hero as in the slice; 30 dinosaur zones and 120 people spread over the island
    cand_cells = {}
    spawns = dict(dinos=[], people=[])
    hero_lab = labs['hero']
    avoid = [np.array(HERO)]
    for typ, n in N_DINOS.items():
        bit, rad = WALKERS[typ]
        ok = masks[typ] & (clear >= rad + 0.4) & hero_main
        ii, jj = np.nonzero(ok)
        P = np.stack([x0 + (jj + 0.5) * CELL, -(z0 + (ii + 0.5) * CELL)], 1)
        picks = spread(P, n, 25.0 if typ == 'raptor' else 40.0, avoid + [d['p'] for d in spawns['dinos']], rng)
        # the start stays clear: nothing nearer than MIN_DINO_FROM_HERO
        picks = [p for p in picks if math.dist(p, HERO) >= MIN_DINO_FROM_HERO]
        for p in picks:
            spawns['dinos'].append(dict(type=typ, p=p))
    st_ok = masks['hero'] & ~in_int & (clear >= 0.9) & hero_main
    ii, jj = np.nonzero(st_ok)
    P = np.stack([x0 + (jj + 0.5) * CELL, -(z0 + (ii + 0.5) * CELL)], 1)
    for p in spread(P, N_PEOPLE, 8.0, [], rng):
        spawns['people'].append(dict(p=p, face=round(rng.random() * 360, 1)))
    lap(f"{len(spawns['dinos'])} dinosaur zones, {len(spawns['people'])} people")
    # the first five, nearest the start but past 30 m, are the slice's mix (3 raptors, 1 T. rex, 1 triceratops)
    order = sorted(spawns['dinos'], key=lambda d: math.dist(d['p'], HERO))
    first = []
    for typ, n in (('raptor', 3), ('trex', 1), ('trike', 1)):
        first += [d for d in order if d['type'] == typ][:n]
    rest_d = [d for d in order if not any(d is f for f in first)]
    spawns['dinos'] = first + rest_d

    # ================================================================ checks
    checks = {}
    checks['island_m2'] = round(island.area)
    checks['walkable_m2'] = round(play.area)
    checks['unreached_courtyards'] = dict(pieces=len(dropped), m2=round(sum(g.area for g in dropped)))
    checks['hero_start_walkable'] = bool(masks['hero'][hi_, hj_])
    checks['hero_area_m2'] = round(float(hero_main.sum() * CELL * CELL), 1)
    checks['nav'] = dict(w=W, h=H, cells=int(W * H), bits={k: int(m.sum()) for k, m in masks.items()})
    # every OSM street segment on the island: sampled every metre, a hero cell of the main area within 1.0 m
    hero_dt, (ri, rj) = ndimage.distance_transform_edt(~hero_main, return_indices=True)
    seg_res, miss = [], []
    n_pts = n_ok = 0
    for wid, w in ways.items():
        tg = w['tags']
        if tg.get('highway') not in HIGHWAY_WALK:
            continue
        reason = None
        alley_tunnel = tg.get('tunnel') == 'yes' and 'gränd' in (tg.get('name') or '').lower()
        if (tg.get('tunnel') == 'yes' and not alley_tunnel) or tg.get('indoor') == 'yes':
            reason = 'tunnel or indoors'
        elif tg.get('layer') not in (None, '0') and tg.get('tunnel') != 'building_passage' and not alley_tunnel:
            reason = f"layer {tg.get('layer')} (bridge or under ground)"
        elif tg.get('bridge'):
            reason = 'bridge'
        pts = [nodes[k] for k in w['nodes'] if k in nodes]
        if len(pts) < 2:
            continue
        ln = LineString(pts)
        part = ln.intersection(island.buffer(-0.5))
        if part.is_empty or part.length < 0.5:
            continue
        if reason:
            seg_res.append(dict(way=wid, name=tg.get('name'), skipped=reason, m=round(part.length, 1)))
            continue
        samples = []
        for g in (part.geoms if hasattr(part, 'geoms') else [part]):
            if g.geom_type != 'LineString':
                continue
            for s in np.arange(0, g.length + 1e-6, 1.0):
                samples.append(g.interpolate(s).coords[0])
        bad = []
        inside_house = 0
        for q in samples:
            i, j = cell_of(G, q)
            if not (0 <= i < H and 0 <= j < W):
                bad.append(q)
                continue
            if blocks.contains(Point(q)) and hero_dt[i, j] * CELL > 1.0:
                inside_house += 1       # drawn through a house (indoors or a passage OSM has not tagged): reported
                bad.append(q)
                continue
            if hero_dt[i, j] * CELL > 1.0:
                bad.append(q)
        n_pts += len(samples)
        n_ok += len(samples) - len(bad)
        rec = dict(way=wid, name=tg.get('name'), highway=tg.get('highway'), m=round(part.length, 1),
                   samples=len(samples), reached=len(samples) - len(bad))
        if bad:
            rec['missed_at'] = [to3(q) for q in bad[:3]]
            rec['missed_inside_house'] = inside_house
            miss.append(rec)
        seg_res.append(rec)
    checks['streets_reached'] = dict(samples=n_pts, reached=n_ok, share=round(n_ok / max(1, n_pts), 4),
                                     ways=sum(1 for s in seg_res if 'samples' in s),
                                     ways_fully_reached=sum(1 for s in seg_res if 'samples' in s and s['reached'] == s['samples']),
                                     skipped=[s for s in seg_res if 'skipped' in s], missed=miss)
    lap(f"streets reached: {n_ok} of {n_pts} sample points; {len(miss)} ways with misses")
    # star spots and dinosaurs
    st_res = []
    for s in stars:
        i, j = cell_of(G, s['p'])
        st_res.append(dict(id=s['id'], reachable=bool(hero_main[i, j]), from_target_m=round(s['off'], 2),
                           dist_hero_m=round(math.dist(s['p'], HERO), 1),
                           **({'indoor': s['indoor'], 'seen_from_door': s['seen_from_door'], 'steps_from_door': s['steps_from_door']}
                              if s.get('indoor') else {})))
    checks['stars'] = st_res
    ires = []
    rlab = labs['raptor']
    rmain_vals, rmain_cnt = np.unique(rlab[rlab > 0], return_counts=True)
    rcomp = rmain_vals[np.argmax(rmain_cnt)]
    for r in interiors:
        fm = mask_of(r['floor'], G)
        ires.append(dict(id=r['id'], kind=r['kind'], house=r['house'], room_m2=round(r['room'].area, 1),
                         hero=bool((fm & hero_main).any()), raptor=bool((fm & (rlab == rcomp)).any()),
                         big_dinos=int((fm & (masks['trike'] | masks['trex'])).sum()), furniture=len(r['items'])))
    checks['interiors'] = dict(count=len(interiors), hero_in=sum(x['hero'] for x in ires), raptor_in=sum(x['raptor'] for x in ires),
                               with_big_dinos=sum(x['big_dinos'] > 0 for x in ires), rooms=ires)
    inner = play.buffer(-0.02)
    shapely.prepare(inner)
    checks['walls_into_walkable_m'] = round(sum(LineString([a, b]).intersection(inner).length for a, b in walls), 3)
    checks['boundary_into_walkable_m'] = round(sum(LineString([a, b]).intersection(inner).length for a, b in boundary), 3)
    # photo walls of the slice on the city's street walls
    man = json.load(open(BL.PHOTO_MAN))
    wl = [LineString([a, b]) for a, b in walls]
    wt = STRtree(wl)
    devs = {}
    for w in man['walls']:
        if w['n'] not in slice_lv['photo_walls']:
            continue
        a, b = Point(w['a']), Point(w['b'])
        k = wt.query_nearest(a)[0]
        cands = wt.query(a.buffer(3.0))
        devs[w['n']] = min(max(wl[c].distance(a), wl[c].distance(b)) for c in cands) if len(cands) else 99.0
    checks['photo_walls_on_city_walls'] = dict(n=len(devs), max_dev_m=round(max(devs.values()), 4) if devs else None,
                                               off={str(k): round(v, 3) for k, v in devs.items() if v > 0.01})
    lap('checks')

    # ================================================================ tiles
    tiles = {}
    def tkey(p):
        return int(math.floor(p[0] / TILE)), int(math.floor(-p[1] / TILE))   # (i, j) in Three.js x and z
    for o in houses:
        k = tkey(o['poly'].representative_point().coords[0])
        tiles.setdefault(k, dict(buildings=[], interiors=[]))['buildings'].append(o['id'])
    for r in interiors:
        k = tkey(r['footprint'].representative_point().coords[0] if r['house'] not in carved else r['c'])
        # an interior goes with its house's tile
        hk = next((kk for kk, t in tiles.items() if r['house'] in t['buildings']), k)
        tiles[hk]['interiors'].append(r['id'])
    # tiles with only ground (squares, quays) still need their ground
    gx0, gy0, gx1, gy1 = island.bounds
    for i in range(int(math.floor(gx0 / TILE)), int(math.floor(gx1 / TILE)) + 1):
        for j in range(int(math.floor(-gy1 / TILE)), int(math.floor(-gy0 / TILE)) + 1):
            sq = box(i * TILE, -(j + 1) * TILE, (i + 1) * TILE, -j * TILE)
            if sq.intersection(play).area > 4.0:
                tiles.setdefault((i, j), dict(buildings=[], interiors=[]))
    photo_houses = sorted({s for (a, b), s in zip(walls, wall_src)
                           if any(LineString([a, b]).distance(Point(w['a'])) < 0.05 and LineString([a, b]).distance(Point(w['b'])) < 0.05
                                  for w in man['walls'] if w['n'] in slice_lv['photo_walls'])})
    tile_list = []
    for (i, j), t in sorted(tiles.items()):
        tid = f't{i}_{j}'
        rec = dict(id=tid, i=i, j=j, x0=i * TILE, z0=j * TILE, x1=(i + 1) * TILE, z1=(j + 1) * TILE,
                   buildings=sorted(t['buildings']), interiors=t['interiors'],
                   photo=any(b in photo_houses for b in t['buildings']))
        tile_list.append(rec)
    lap(f'{len(tile_list)} tiles of {TILE:.0f} m, photo walls in {[t["id"] for t in tile_list if t["photo"]]}')

    # ================================================================ write
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(os.path.dirname(PLAN_JSON), exist_ok=True)
    rings = [[to3(c) for c in play.exterior.coords]] + [[to3(c) for c in r.coords] for r in play.interiors]
    xs = [c[0] for c in rings[0]]
    zs = [c[1] for c in rings[0]]
    street_out = []
    for m in measured:
        cl = m['line']
        n = max(2, int(cl.length // 1.0) + 1)
        pts, wv = [], []
        for s in np.linspace(0, cl.length, n):
            P_ = cl.interpolate(s)
            pts.append(to3((P_.x, P_.y)))
            if m['sec']:
                ns = min(m['sec'], key=lambda c: abs(c['s'] - s))
                wv.append(None if ns['w'] is None else round(ns['w'], 2))
            else:
                wv.append(None)
        st = m['stats']
        street_out.append(dict(name=m['name'], kind=m['kind'], polyline=pts, widths=wv,
                               width_median=round(st['median'], 2) if st else None,
                               width_min=round(st['min'], 2) if st else None))
    level = {
        'frame': {'origin': [PV.LAT0, PV.LON0], 'axes': 'x east, y up, z south', 'units': 'm'},
        'city': True,
        'bounds': {'min': [round(min(xs), 3), round(min(zs), 3)], 'max': [round(max(xs), 3), round(max(zs), 3)]},
        'walls': [to3(a) + to3(b) for a, b in list(walls_out) + int_walls],
        'wall_house': [int(s) for s in wall_src_out],
        'boundary': [to3(a) + to3(b) for a, b in boundary],
        'boundary_names': ['kajkanten'] * len(boundary),
        'walkable': rings,
        'nav': {'cell': CELL, 'origin': [round(x0, 3), round(z0, 3)], 'w': W, 'h': H, 'png': 'nav.png',
                'bits': {k: v[0] for k, v in WALKERS.items()}, 'radius': {k: v[1] for k, v in WALKERS.items()}},
        'spawn': {'hero': {'pos': to3(HERO), 'heading': HERO_HEADING},
                  'dinos': [{'type': d['type'], 'pos': to3(d['p'])} for d in spawns['dinos'][:5]],
                  'dino_zones': [{'type': d['type'], 'pos': to3(d['p'])} for d in spawns['dinos']],
                  'people': [{'pos': to3(p['p']), 'face': p['face']} for p in spawns['people']],
                  'note': ('dinos = de fem närmast starten (provsträckans blandning), dino_zones = alla 30 över ön, '
                           'people = 120 platser på gatorna. Bara de inom cirka 120 m från hjälten ska vara aktiva '
                           '(level.spawnsNear i city.js).')},
        'star_spots': [dict({'id': s['id'], 'name': s['name'], 'pos': [to3(s['p'])[0], 0.0, to3(s['p'])[1]], 'hint': s['hint']},
                            **({'osm_node': int(s['node'])} if s.get('node') else {}),
                            **({'indoor': s['indoor']} if s.get('indoor') else {})) for s in stars],
        'interiors': [BL.interior_json(r) for r in interiors],
        'wall_groups': {'street': len(walls_out), 'interior': len(int_walls),
                        'note': 'walls[0:street] are the house facades along the streets (split at the doors), the rest the rooms; '
                                'wall_house[i] is the OSM house of street wall i'},
        'streets': street_out,
        'buildings': sorted(o['id'] for o in houses),
        'photo_walls': sorted(devs),
        'tiles': {'size': TILE, 'list': [{k: t[k] for k in ('id', 'i', 'j', 'x0', 'z0', 'x1', 'z1', 'photo')} for t in tile_list]},
        'source': 'OpenStreetMap (ODbL), © OpenStreetMap contributors; tools/slice/build_city.py',
    }
    with open(os.path.join(OUT, 'city.json'), 'w') as f:
        json.dump(level, f, ensure_ascii=False, separators=(',', ':'))
    Image.fromarray(nav, 'L').save(os.path.join(OUT, 'nav.png'), optimize=True)
    back = np.array(Image.open(os.path.join(OUT, 'nav.png')))
    assert back.shape == nav.shape and (back == nav).all()
    lap(f"wrote city.json {os.path.getsize(os.path.join(OUT, 'city.json')) // 1024} kB, nav.png {os.path.getsize(os.path.join(OUT, 'nav.png')) // 1024} kB")

    # deterministic tints for every house, the same in the tiles and the silhouette (neighbours differ)
    pal_rng = random.Random(1234)
    tints = {}
    tree_all = STRtree([foot[o['id']] for o in houses])
    ids_all = [o['id'] for o in houses]
    for o in sorted(houses, key=lambda o: o['id']):
        bc = o['tags'].get('building:colour')
        if bc and bc.startswith('#') and len(bc) == 7:
            tints[o['id']] = [int(bc[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    for o in sorted(houses, key=lambda o: o['id']):
        if o['id'] in tints:
            continue
        nb = [tints[ids_all[k]] for k in tree_all.query(foot[o['id']].buffer(0.3)) if ids_all[k] in tints]
        rr_ = random.Random(o['id'])
        ch = [c for c in PALETTE if all(sum(abs(a - b) for a, b in zip(c, t)) > 0.25 for t in nb)] or PALETTE
        tints[o['id']] = list(rr_.choice(ch))
    plan = dict(
        tiles=tile_list,
        footprints={str(k): [list(c) for c in (orient(g, 1.0).exterior.coords if g.geom_type == 'Polygon' else [])]
                    for k, g in foot.items()},
        carved=carved_plan(carved),
        passages=[dict(way=p['way'], name=p['name'], poly=[list(c) for c in p['poly'].exterior.coords]) for p in pas],
        open_gaps=[dict(way=g['way'], name=g['name'], house=g['house'], poly=[list(c) for c in g['poly'].exterior.coords]) for g in gaps],
        tints={str(k): v for k, v in tints.items()},
        outlines=[dict(id=o['id'], tags=o['tags'], poly=[list(c) for c in o['poly'].exterior.coords]) for o in houses],
        parts=[dict(id=o['id'], tags=o['tags'], poly=[list(c) for c in o['poly'].exterior.coords]) for o in parts],
        photo_houses=photo_houses,
        island=[list(c) for c in island.exterior.coords],
        walkable_pilot=[[list(c) for c in play.exterior.coords]] + [[list(c) for c in r.coords] for r in play.interiors],
        hero=list(HERO),
        well=list(WELL_XY),
        boundary=[[list(a), list(b)] for a, b in boundary],
        streets=[dict(name=m['name'], kind=m['kind'], line=[list(c) for c in m['line'].coords],
                      width=round(m['stats']['median'], 2) if m['stats'] else None) for m in measured],
    )
    json.dump(plan, open(PLAN_JSON, 'w'))
    checks['files'] = verify_files()
    lap('read back: ' + json.dumps(checks['files'], ensure_ascii=False))
    json.dump(checks, open(CHECKS, 'w'), ensure_ascii=False, indent=1)
    plot(island, houses, foot, play, walls, boundary, masks, G, stars, spawns, interiors, tile_list, miss, pas)
    lap('done')
    return checks


PALETTE = [(0.82, 0.64, 0.34), (0.90, 0.76, 0.46), (0.60, 0.22, 0.14), (0.86, 0.58, 0.46), (0.83, 0.75, 0.61),
           (0.68, 0.73, 0.59), (0.85, 0.55, 0.28), (0.89, 0.84, 0.72), (0.74, 0.40, 0.27), (0.80, 0.68, 0.62),
           (0.92, 0.82, 0.58), (0.72, 0.62, 0.48)]   # blender/pilot_gamla_stan.py PALETTE


def carved_plan(carved):
    """House id -> its pieces [{id, poly}]: the biggest keeps the house's id, the others get -(CARVE_ID + n)."""
    out, n = {}, 0
    for k in sorted(carved):
        g = carved[k]
        pcs = sorted([pg for pg in (g.geoms if hasattr(g, 'geoms') else [g]) if pg.geom_type == 'Polygon' and pg.area > 2],
                     key=lambda pg: -pg.area)
        rec = []
        for i, pg in enumerate(pcs):
            rec.append(dict(id=int(k) if i == 0 else -(CARVE_ID + n), poly=[list(c) for c in orient(pg, 1.0).exterior.coords]))
            if i:
                n += 1
        out[str(k)] = rec
    return out


def verify_files():
    """From the written files alone, in the Three.js frame: start, stars, dinosaurs and rooms on the right bits."""
    L = json.load(open(os.path.join(OUT, 'city.json')))
    R = np.array(Image.open(os.path.join(OUT, 'nav.png')))
    nv = L['nav']
    assert R.shape == (nv['h'], nv['w'])

    def cell(x, z):
        return int((z - nv['origin'][1]) // nv['cell']), int((x - nv['origin'][0]) // nv['cell'])
    lab = label4((R & nv['bits']['hero']) > 0)
    hc = cell(*L['spawn']['hero']['pos'])
    out = dict(hero_walkable=bool(R[hc] & 1))
    out['stars_reachable'] = int(sum(bool(lab[cell(s['pos'][0], s['pos'][2])] == lab[hc] != 0) for s in L['star_spots']))
    out['stars'] = len(L['star_spots'])
    out['dino_zones_on_bit'] = int(sum(bool(R[cell(*d['pos'])] & nv['bits'][d['type']]) for d in L['spawn']['dino_zones']))
    out['dino_zones'] = len(L['spawn']['dino_zones'])
    out['people_on_hero_bit'] = int(sum(bool(R[cell(*p['pos'])] & 1) and lab[cell(*p['pos'])] == lab[hc] for p in L['spawn']['people']))
    out['people'] = len(L['spawn']['people'])
    walk = Polygon(L['walkable'][0], L['walkable'][1:])
    out['walkable_valid'] = bool(walk.is_valid)
    return out


def plot(island, houses, foot, play, walls, boundary, masks, G, stars, spawns, interiors, tiles, miss, pas):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    from matplotlib.patches import Polygon as MPoly
    x0, y0, x1, y1 = island.bounds
    fig, ax = plt.subplots(figsize=(22, 22 * (y1 - y0) / (x1 - x0)))
    ax.add_patch(MPoly(np.array(island.exterior.coords), closed=True, fc='#cfe3f0', ec='#5d8fb3', lw=1.0, zorder=0))
    col = np.zeros(masks['hero'].shape + (4,))
    for k, c in (('hero', (0.99, 0.91, 0.62, 0.95)), ('raptor', (0.97, 0.70, 0.42, 0.95)),
                 ('trike', (0.58, 0.77, 0.49, 0.95)), ('trex', (0.56, 0.49, 0.76, 0.95))):
        col[masks[k]] = c
    ext = [G['x0'], G['x0'] + G['W'] * CELL, -(G['z0'] + G['H'] * CELL), -G['z0']]
    ax.imshow(col, extent=ext, origin='upper', interpolation='nearest', zorder=1)
    for o in houses:
        g = foot[o['id']]
        for pg in (g.geoms if hasattr(g, 'geoms') else [g]):
            if pg.geom_type == 'Polygon':
                ax.add_patch(MPoly(np.array(pg.exterior.coords), closed=True, fc='#d8d2c8', ec='#7b756c', lw=0.4, zorder=2))
    for p in pas:
        ax.add_patch(MPoly(np.array(p['poly'].exterior.coords), closed=True, fc='none', ec='#1e9e3a', lw=0.8, zorder=3))
    for a, b in boundary:
        ax.plot([a[0], b[0]], [a[1], b[1]], color='#d0302f', lw=1.0, zorder=4)
    for r in interiors:
        ax.add_patch(MPoly(np.array(r['room'].exterior.coords), closed=True, fc='#8a6a3a', ec='none', alpha=0.6, zorder=4))
    for t in tiles:
        ax.add_patch(MPoly(np.array([(t['x0'], -t['z0']), (t['x1'], -t['z0']), (t['x1'], -t['z1']), (t['x0'], -t['z1'])]),
                           closed=True, fc='none', ec='#999999', lw=0.3, ls=':', zorder=5))
    for s in stars:
        ax.plot(*s['p'], marker='*', ms=14, color='#f1c232', mec='#7f6000', zorder=8)
        ax.text(s['p'][0] + 1.5, s['p'][1] + 1, s['id'], fontsize=6, color='#7f6000', zorder=8)
    sty = {'raptor': ('o', '#b45f06'), 'trex': ('s', '#674ea7'), 'trike': ('D', '#38761d')}
    for d in spawns['dinos']:
        mk, c = sty[d['type']]
        ax.plot(*d['p'], marker=mk, ms=7, color=c, mec='white', zorder=7)
    pp = np.array([p['p'] for p in spawns['people']])
    if len(pp):
        ax.plot(pp[:, 0], pp[:, 1], '.', ms=4, color='#0b5394', zorder=6)
    for m in miss:
        for q in m.get('missed_at', []):
            ax.plot(q[0], -q[1], 'x', color='red', ms=8, zorder=9)
    ax.plot(*HERO, marker='o', ms=10, color='#0b5394', mec='white', zorder=9)
    ax.set_xlim(x0 - 5, x1 + 5)
    ax.set_ylim(y0 - 5, y1 + 5)
    ax.set_aspect('equal')
    ax.set_title('Stadsholmen: gångbart (gult = hjälte, orange = raptor, grönt = triceratops, lila = T. rex), '
                 'rött = kajkanten, grönt = husgenomgång, brunt = rum, stjärnor = gömställen, x = gata som inte nås')
    fig.savefig(PLAN_PNG, dpi=80, bbox_inches='tight')
    plt.close(fig)
    log('plan', PLAN_PNG)


if __name__ == '__main__':
    main()
