"""Skeppsholmen and Kastellholmen as a playable region, built like Gamla stan (docs/skeppsholmen.md).

    python3 -I tools/slice/build_region.py [--fetch]          # --fetch: OSM from the OSM API and the Poly Haven ground

Same frame and file format as tools/slice/build_city.py (Gamla stan): Three.js frame, metres, x east, y up, z south,
origin 59.32501 N 18.07079 E (Stortorget). The game reads the files with the same code (web/src/city.js with a base URL).

In:
  src_assets/regions/skeppsholmen/osm_raw.osm      OSM API map call, bbox 18.0765,59.3200,18.0980,59.3292 (ODbL)
Out:
  web/public/assets/regions/skeppsholmen/city.json walls, quay edge and fences (boundary), walkable area, nav (six walker
                                                   bits: the four of Gamla stan plus small and large animals), spawn,
                                                   star spots, interiors, streets, tiles, and `farm` (the farm's parts)
  web/public/assets/regions/skeppsholmen/nav.png   0.25 m per pixel, the walker bitmask
  web/public/assets/regions/skeppsholmen/tex/      Gamla stan's shared textures plus the region's ground (Poly Haven)
  blender/cache/regions/skeppsholmen/city_plan.json what blender/city_build.py builds per tile (DINO_REGION=skeppsholmen),
                                                   with the region's extras: surfaces, trees, fences, farm, landmarks
  blender/cache/regions/skeppsholmen/city_plan.png the plan, for checking by eye
  blender/cache/regions/skeppsholmen/checks.json   the checks

The region is the real island from OSM (coastline ways 4230931 Skeppsholmen and 25025144 Kastellholmen, the deck of
Kastellholmsbron, the piers and the wooden quays) with one invention: Kim's farm on the open ground in the middle,
Svensksundsparken (OSM 129148516). The park's paths inside the farm are left out; everything else is OSM.
"""
import json
import math
import os
import random
import shutil
import sys
import time
import urllib.request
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
import build_level as BL   # noqa: E402  OSM helpers, widths, interiors, furniture
import build_city as BC    # noqa: E402  the city's nav helpers (clearance, masks, spread)
import regions             # noqa: E402

REGION = 'skeppsholmen'
RP = regions.paths(REGION)
PV = BL.PV
ROOT = BL.ROOT
OUT = RP['assets']
CELL = BL.CELL
to3 = BL.to3
BBOX = (18.0765, 59.3200, 18.0980, 59.3292)   # lon0, lat0, lon1, lat1

COAST = ['4230931', '25025144']                # Skeppsholmen, Kastellholmen (natural=coastline, place=islet)
BRIDGE_DECKS = ['1234982011']                  # Kastellholmsbron (man_made=bridge)
OFF_REGION = {'Skeppsholmsbron'}               # leads to Blasieholmen: not walkable (the region ends at the quay)
FERRY_NODE = '271325222'                       # amenity=ferry_terminal Skeppsholmen, Djurgårdsfärjan
PARK = '129148516'                             # Svensksundsparken: the farm

# walkers: Gamla stan's four (web/src/nav.js BITS) and the farm animals (bits the game does not read yet)
WALKERS = dict(BL.WALKERS, small=(16, 0.40), large=(32, 0.90))
ANIMALS = {'small': 'får, gris, hund, höns (radie 0,4 m)', 'large': 'ko, häst (radie 0,9 m)'}

HIGHWAY_WALK = BC.HIGHWAY_WALK
# ground per OSM surface; widths (m) per highway where OSM has none
SURF = {'asphalt': 'asphalt', 'concrete': 'asphalt', 'concrete:plates': 'setts', 'paving_stones': 'setts',
        'sett': 'setts', 'cobblestone': 'setts', 'fine_gravel': 'gravel', 'gravel': 'gravel', 'compacted': 'gravel',
        'unpaved': 'gravel', 'dirt': 'gravel', 'ground': 'gravel', 'wood': 'planks', 'rock': 'gravel'}
HW_WIDTH = {'unclassified': 6.0, 'residential': 5.5, 'service': 4.0, 'pedestrian': 4.0, 'cycleway': 2.5,
            'footway': 2.4, 'path': 1.8, 'steps': 2.2}
HW_DEFAULT_SURF = {'unclassified': 'asphalt', 'residential': 'asphalt', 'service': 'asphalt', 'cycleway': 'asphalt',
                   'footway': 'gravel', 'path': 'gravel', 'steps': 'setts', 'pedestrian': 'setts'}
GREEN = {'park', 'grass', 'garden', 'village_green', 'meadow', 'pitch', 'playground', 'recreation_ground'}
WOODS = {'wood', 'forest', 'scrub'}

# Poly Haven ground (CC0): id -> (game texture name, real-world size of one tile in m)
# (Poly Haven id: game texture, tile size in m, an sRGB multiplier: the gravel is pale grey, Skeppsholmen's stone dust
# paths are beige and darker on the Mapillary photos, and its linear albedo 0.39 read white next to the setts' 0.27)
GROUND_TEX = {'leafy_grass': ('grass_diff', 3.0, (0.74, 0.95, 0.58)), 'gravel_floor_02': ('gravel_diff', 2.5, (0.80, 0.75, 0.64)),
              'brown_mud_02': ('soil_diff', 3.0, (1.12, 0.94, 0.74)), 'weathered_planks': ('planks_diff', 2.0, (1.15, 1.12, 1.08)),
              'forrest_ground_01': ('forest_diff', 3.0, (0.9, 0.9, 0.9))}

# ---------------------------------------------------------------- the farm (Kim's invention), in the park's frame
# u along the park's long side (east), v across it (north), metres from the north-west corner of its minimum rotated
# rectangle. The park is 340 m long and 35 to 50 m wide; the ferry lands at its east end.
FARM_IDS = dict(farmhouse=-1900000001, barn=-1900000002, henhouse=-1900000003)
FARM_HOUSES = {
    'farmhouse': dict(c=(308.0, -11.5), size=(14.0, 8.5), tags={'building': 'farmhouse', 'height': '8.6', 'roof:height': '3.4',
                      'building:levels': '2', 'roof:shape': 'gabled', 'building:colour': '#8E2B1D', 'roof:colour': '#7A3424',
                      'name': 'Boningshuset'}),
    'barn': dict(c=(266.0, -27.0), size=(23.0, 12.0), tags={'building': 'barn', 'height': '9.5', 'roof:height': '5.0',
                 'building:levels': '1', 'roof:shape': 'gabled', 'building:colour': '#86281B', 'roof:colour': '#3A3A3C',
                 'name': 'Ladan'}),
    'henhouse': dict(c=(324.0, -43.0), size=(6.0, 4.5), tags={'building': 'shed', 'height': '3.4', 'roof:height': '1.3',
                     'building:levels': '1', 'roof:shape': 'gabled', 'building:colour': '#8E2B1D', 'roof:colour': '#3A3A3C',
                     'name': 'Hönshuset'}),
}
# the rooms: (house, kind, door side 'u+' 'u-' 'v+' 'v-', door position along that wall 0..1, door width)
FARM_ROOMS = [('farmhouse', 'kok', 'v-', 0.72, 1.4), ('barn', 'lada', 'u+', 0.5, 3.2)]
KIND_NAMES = {'kok': 'Köket', 'lada': 'Ladan'}
MAX_ROOM_M2 = 160.0            # an OSM café's room is the footprint behind its door: in a museum hall that is 3 000 m2
# fenced pens: name, rectangle (u0, u1, v0, v1), gates [(side, at 0..1, width)], animals (game type, count)
PENS = [
    dict(id='kohagen', name='Kohagen', rect=(168.0, 250.0, -45.0, -9.5), gates=[('v+', 0.9, 3.6), ('u+', 0.75, 3.6)],
         animals=[('ko', 2), ('häst', 2)], ground='grass'),
    dict(id='farhagen', name='Fårhagen', rect=(120.0, 162.0, -43.0, -14.5), gates=[('v+', 0.8, 3.0)],
         animals=[('får', 6)], ground='grass'),
    dict(id='grisstian', name='Grisstian', rect=(255.0, 280.0, -47.0, -37.0), gates=[('u+', 0.5, 2.4)],
         animals=[('gris', 3)], ground='mud'),
    dict(id='honsgarden', name='Hönsgården', rect=(312.0, 330.0, -48.0, -34.0), gates=[('v+', 0.25, 2.0)],
         animals=[('höna', 8)], ground='gravel'),
]
FIELD = (26.0, 112.0)          # the field (åker) along u, the park inset 3 m across
LANE = (114.0, 286.0, -2.0, -15.0)   # minus the pens: the gravel between the park's north edge and the pens   # the cattle lane (fägata) along the pens' north side, gravel
YARD = (282.0, 338.0)          # the yard (gårdsplan), gravel, across the whole park
DOG = ('hund', (292.0, -20.0))
CARE_TREE = (291.0, -9.0)      # vårdträdet: a big tree in the yard
FENCE_POST = 2.4               # m between fence posts
FARM_AXIS_DEG = 9.6            # the park's long axis, degrees north of east (see ParkFrame)

# star spots: real places on the islands (OSM), the star on the walkable ground nearest
STARS = [
    dict(id='svensksundsmonumentet', node='2326594361', name='Svensksundsmonumentet', hint='Vid foten av Svensksundsmonumentet nära färjeläget'),
    dict(id='vega', node='4441070729', name='Vegastenen', hint='Vid stenen till minne av Vega, vid Gamla Sjökrigsskolan'),
    dict(id='kanonerna', node='4696820550', name='Kanonerna vid Högvakten', hint='Bakom kanonerna vid Högvakten'),
    dict(id='styckekranen', node=None, way='93976579', name='Styckekranen', hint='Vid Styckekranen vid Östra brobänken'),
    dict(id='kastellet', node=None, way='49744847', name='Kastellet', hint='Vid porten till Kastellet uppe på Kastellholmen'),
    dict(id='paradiset', node='1092472300', name='Paradiset vid Moderna museet', hint='Bland skulpturerna i Paradiset utanför Moderna museet'),
    dict(id='af-chapman', node=None, way='27742036', name='Landgången till af Chapman', hint='Vid landgången upp till af Chapman'),
    dict(id='leninmonument', node='6742556485', name='Leninmonumentet', hint='Vid Leninmonumentet bakom Galleri Mejan'),
]


def log(*a):
    print('[ö]', *a, flush=True)


T0 = time.time()


def lap(what):
    log(f'{what} ({time.time() - T0:.1f} s)')


# ================================================================ sources
def fetch_osm():
    os.makedirs(RP['src'], exist_ok=True)
    url = 'https://api.openstreetmap.org/api/0.6/map?bbox=' + ','.join(str(v) for v in BBOX)
    req = urllib.request.Request(url, headers={'User-Agent': 'dinostaden-build/1.0'})
    with urllib.request.urlopen(req, timeout=120) as r, open(RP['osm_raw'], 'wb') as f:
        f.write(r.read())
    lap('OSM fetched')


def fetch_ground():
    """Poly Haven diffuse maps (CC0, 2k JPG) to src_assets/polyhaven/<id>/diff.jpg, then 1024 px WebP in tex/."""
    tex = os.path.join(OUT, 'tex')
    os.makedirs(tex, exist_ok=True)
    for pid, (name, _, mul) in GROUND_TEX.items():
        d = os.path.join(ROOT, 'src_assets', 'polyhaven', pid)
        src = os.path.join(d, 'diff.jpg')
        if not os.path.exists(src):
            os.makedirs(d, exist_ok=True)
            req = urllib.request.Request(f'https://api.polyhaven.com/files/{pid}', headers={'User-Agent': 'dinostaden-build/1.0'})
            files = json.load(urllib.request.urlopen(req, timeout=60))
            json.dump(files, open(os.path.join(d, 'files.json'), 'w'))
            u = files['Diffuse']['2k']['jpg']['url']
            with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'dinostaden-build/1.0'}), timeout=120) as r:
                open(src, 'wb').write(r.read())
            log('polyhaven', pid)
        out = os.path.join(tex, name + '.webp')
        im = Image.open(src).convert('RGB').resize((1024, 1024), Image.LANCZOS)
        a = np.clip(np.asarray(im, np.float32) * np.array(mul, np.float32), 0, 255)
        Image.fromarray((a + 0.5).astype(np.uint8)).save(out, 'WEBP', quality=88, method=6)


def boards_detail():
    """Board siding as a detail map like the pilot's (factor / 1.3, sRGB-encoded): vertical boards 0.2 m wide over a
    2 m tile, a dark joint between them, a little grain and a slightly different shade per board (invented)."""
    out = os.path.join(OUT, 'tex', 'boards_detail.webp')
    if os.path.exists(out):
        return
    N = 1024
    rng = np.random.default_rng(7)
    x = (np.arange(N) + 0.5) / N * 2.0          # metres across the tile
    board = np.floor(x / 0.2).astype(int)
    pos = (x / 0.2) % 1.0
    shade = 0.9 + 0.2 * rng.random(board.max() + 1)
    col = shade[board][None, :].repeat(N, 0)
    joint = np.exp(-((np.minimum(pos, 1 - pos)) / 0.025) ** 2)[None, :]
    grain = ndimage.gaussian_filter(rng.normal(0, 1, (N, N)), (18, 0.8))
    grain = grain / (np.abs(grain).max() + 1e-6)
    f = col * (1 - 0.55 * joint) * (1 + 0.08 * grain)
    f = np.clip(f, 0.4, 1.3) / 1.3
    s = np.where(f <= 0.0031308, f * 12.92, 1.055 * f ** (1 / 2.4) - 0.055)
    Image.fromarray((np.stack([s] * 3, -1) * 255 + 0.5).astype(np.uint8)).save(out, 'WEBP', quality=90, method=6)


def shared_tex():
    """Gamla stan's shared textures (the houses' detail maps) into the region's tex/: the tiles point at ../tex/."""
    src = os.path.join(ROOT, 'web', 'public', 'assets', 'city', 'tex')
    dst = os.path.join(OUT, 'tex')
    os.makedirs(dst, exist_ok=True)
    for f in os.listdir(src):
        if f in ('sidewalk_setts.webp', 'kerb_granite.webp'):
            continue    # Gamla stan's pavements (dressing.js), not used here
        if not os.path.exists(os.path.join(dst, f)):
            shutil.copyfile(os.path.join(src, f), os.path.join(dst, f))


# ================================================================ OSM
def load_osm():
    root = ET.parse(RP['osm_raw']).getroot()
    nodes, ntags = {}, {}
    for n in root.iter('node'):
        nodes[n.get('id')] = PV.ll2xy(float(n.get('lat')), float(n.get('lon')))
        tg = {t.get('k'): t.get('v') for t in n.iter('tag')}
        if tg:
            ntags[n.get('id')] = tg
    allw = {}
    for w in root.iter('way'):
        allw[w.get('id')] = dict(tags={t.get('k'): t.get('v') for t in w.iter('tag')}, nodes=[nd.get('ref') for nd in w.iter('nd')])
    rels = []
    for r in root.iter('relation'):
        rels.append(dict(id=r.get('id'), tags={t.get('k'): t.get('v') for t in r.iter('tag')},
                         members=[(m.get('type'), m.get('ref'), m.get('role')) for m in r.iter('member')]))
    return nodes, ntags, allw, rels


def write_geojson(nodes_ll, allw):
    """The buildings as the pilot's geojson (blender/pilot_gamla_stan.py load_osm reads it; city_build.py builds from
    the plan, so only its existence and format matter)."""
    feats = []
    for wid, w in allw.items():
        tg = w['tags']
        if ('building' in tg or 'building:part' in tg) and len(w['nodes']) > 3 and w['nodes'][0] == w['nodes'][-1]:
            if all(k in nodes_ll for k in w['nodes']):
                feats.append(dict(type='Feature', properties=dict(tg, id=wid),
                                  geometry=dict(type='Polygon', coordinates=[[list(nodes_ll[k]) for k in w['nodes']]])))
    json.dump(dict(type='FeatureCollection', features=feats), open(RP['osm_buildings'], 'w'), ensure_ascii=False)


def poly_of(nodes, ns):
    pts = [nodes[k] for k in ns if k in nodes]
    if len(pts) < 4:
        return None
    g = Polygon(pts)
    return g if g.is_valid else g.buffer(0)


def load_island(nodes, allw):
    """The two islands, the bridge deck between them, and the piers, jetties, wooden quays and gangways that touch them."""
    land = unary_union([poly_of(nodes, allw[k]['nodes']) for k in COAST])
    pieces = [land]
    for k in BRIDGE_DECKS:
        pieces.append(poly_of(nodes, allw[k]['nodes']).buffer(0.3, join_style='mitre'))
    extra = []
    for wid, w in allw.items():
        tg = w['tags']
        ns = w['nodes']
        if any(k not in nodes for k in ns) or len(ns) < 2:
            continue
        if tg.get('name') in OFF_REGION:
            continue
        pts = [nodes[k] for k in ns]
        ln = LineString(pts)
        if tg.get('man_made') == 'pier':
            if ns[0] == ns[-1] and len(ns) > 3:
                g = Polygon(pts).buffer(0)
            else:
                wd = BL_float(tg.get('width')) or 2.4
                g = ln.buffer(wd / 2, cap_style='flat', join_style='mitre')
        elif tg.get('highway') in HIGHWAY_WALK and (tg.get('surface') == 'wood' or tg.get('bridge')):
            if tg.get('bridge') and not (land.distance(Point(pts[0])) < 3.0 and land.distance(Point(pts[-1])) < 3.0) \
                    and 'gangway' not in tg.get('note', '') and wid != '27742036':
                continue     # a bridge away from the islands
            wd = BL_float(tg.get('width')) or (2.6 if tg.get('surface') == 'wood' else 2.0)
            g = ln.buffer(wd / 2, cap_style='flat', join_style='mitre')
        else:
            continue
        if g.is_empty or g.distance(land) > 0.6:
            continue
        extra.append((wid, g))
    isl = unary_union(pieces + [g.buffer(0.05) for _, g in extra])
    if isl.geom_type == 'MultiPolygon':
        isl = max(isl.geoms, key=lambda g: g.area)
    isl = Polygon(isl.exterior)   # no holes: an enclosed pond would be quay edge, and there is none
    return orient(isl.simplify(0.05, preserve_topology=True), 1.0), land, extra


def BL_float(v):
    try:
        return float(str(v).replace(',', '.').split()[0])
    except Exception:
        return None


def load_buildings(nodes, allw, rels, island):
    """Every building and building:part on the islands (ways and multipolygon relations), as build_city.py's
    load_buildings_raw. Ships are not houses (af Chapman is a landmark)."""
    area = island.buffer(2.0)
    outlines, parts = [], []

    def add(oid, tags, poly):
        if not poly.is_valid:
            poly = poly.buffer(0)
        if poly.geom_type == 'MultiPolygon':
            poly = max(poly.geoms, key=lambda g: g.area)
        if poly.is_empty or poly.area < 2 or not area.contains(poly.representative_point()):
            return
        rec = dict(id=int(oid), tags=dict(tags, id=str(oid)), poly=orient(Polygon(poly.exterior.coords), 1.0))
        (parts if 'building:part' in tags else outlines).append(rec)
    for wid, w in allw.items():
        tg = w['tags']
        ns = w['nodes']
        if ('building' not in tg and 'building:part' not in tg) or tg.get('building') == 'ship' or len(ns) < 4 or ns[0] != ns[-1]:
            continue
        if any(k not in nodes for k in ns):
            continue
        add(wid, tg, Polygon([nodes[k] for k in ns]))
    for rel in rels:
        tg = rel['tags']
        if 'building' not in tg and 'building:part' not in tg:
            continue
        lines = []
        for typ, ref, role in rel['members']:
            if typ == 'way' and role in ('outer', '') and ref in allw:
                ns = allw[ref]['nodes']
                if all(k in nodes for k in ns) and len(ns) > 1:
                    lines.append(LineString([nodes[k] for k in ns]))
        if not lines:
            continue
        u = unary_union(lines)
        for k, pg in enumerate(sorted(polygonize(linemerge(u) if u.geom_type == 'MultiLineString' else u), key=lambda g: -g.area)[:7]):
            add(-(16 * int(rel['id']) + k), tg, pg)
    return outlines, parts


# ================================================================ the farm
class ParkFrame:
    """The park's frame: u along its long side, v across (north positive), from the NW corner of its rectangle."""

    def __init__(self, park):
        # the long sides of the park's wide east half run at 10.7 (north, Svensksundsvägen) and 8.5 degrees (south,
        # Långa raden) north of east (OSM 129148516): u halfway between them; v = 0 at its north-east corner
        a = math.radians(FARM_AXIS_DEG)
        u = np.array([math.cos(a), math.sin(a)])
        v = np.array([-u[1], u[0]])
        pts = np.array(park.exterior.coords)
        us, vs = pts @ u, pts @ v
        u0 = us.min()
        v0 = vs[us - u0 > 300].max()
        self.u, self.v = u, v
        self.o = u * u0 + v * v0          # west end, the north edge of the wide part
        self.L = us.max() - u0

    def p(self, uu, vv):
        return self.o + self.u * uu + self.v * vv

    def rect(self, u0, u1, v0, v1):
        return Polygon([tuple(self.p(u0, v0)), tuple(self.p(u1, v0)), tuple(self.p(u1, v1)), tuple(self.p(u0, v1))])

    def box_c(self, c, size):
        return self.rect(c[0] - size[0] / 2, c[0] + size[0] / 2, c[1] - size[1] / 2, c[1] + size[1] / 2)


def plan_farm(park):
    """The farm's houses (as OSM-like outlines), pens with fences and gates, the field, the lane, the yard and where
    the animals stand at the start. Everything in the plan frame."""
    F = ParkFrame(park)
    houses = []
    for key, h in FARM_HOUSES.items():
        g = orient(F.box_c(h['c'], h['size']), 1.0)
        houses.append(dict(id=FARM_IDS[key], key=key, tags=dict(h['tags'], id=str(FARM_IDS[key]), farm='yes'), poly=g))
    fences, gates, pens = [], [], []
    for pen in PENS:
        u0, u1, v0, v1 = pen['rect']
        corners = [F.p(u0, v1), F.p(u1, v1), F.p(u1, v0), F.p(u0, v0)]   # NW, NE, SE, SW
        sides = {'v+': (corners[0], corners[1]), 'u+': (corners[1], corners[2]), 'v-': (corners[2], corners[3]), 'u-': (corners[3], corners[0])}
        pen_gates = []
        for side, (a, b) in sides.items():
            L = float(np.linalg.norm(b - a))
            t = (b - a) / L
            cuts = []
            for gs, at, w in pen['gates']:
                if gs == side:
                    c = at * L
                    cuts.append((c - w / 2, c + w / 2))
                    ga, gb = a + t * (c - w / 2), a + t * (c + w / 2)
                    pen_gates.append(dict(a=ga, b=gb, w=w))
            s = 0.0
            for c0, c1 in sorted(cuts) + [(L, L)]:
                if c0 - s > 0.05:
                    fences.append((a + t * s, a + t * c0))
                s = c1
        gates += [dict(g, pen=pen['id']) for g in pen_gates]
        pens.append(dict(pen, poly=F.rect(u0, u1, v0, v1), gates_xy=pen_gates))
    inner = park.buffer(-3.0, join_style='mitre')
    field = inner.intersection(F.rect(FIELD[0], FIELD[1], 10, -80))
    lane = park.buffer(-0.5).intersection(F.rect(LANE[0], LANE[1], LANE[3], LANE[2])).difference(
        unary_union([F.rect(*p['rect']) for p in PENS]))
    yard = park.intersection(F.rect(YARD[0], YARD[1], 10, -80))
    for pen in PENS:   # every pen inside the park with 1 m to spare
        u0, u1, v0, v1 = pen['rect']
        assert park.buffer(-1.0).contains(F.rect(u0, u1, v0, v1)), pen['id']
    for key, h in FARM_HOUSES.items():
        assert park.buffer(-1.0).contains(F.box_c(h['c'], h['size'])), key
    rooms = []
    for hk, kind, side, at, w in FARM_ROOMS:
        h = FARM_HOUSES[hk]
        (cu, cv), (su, sv) = h['c'], h['size']
        if side in ('v-', 'v+'):
            vv = cv - sv / 2 if side == 'v-' else cv + sv / 2
            p_door = F.p(cu - su / 2 + at * su, vv)
            inward = F.v if side == 'v-' else -F.v
        else:
            uu = cu + su / 2 if side == 'u+' else cu - su / 2
            p_door = F.p(uu, cv - sv / 2 + at * sv)
            inward = -F.u if side == 'u+' else F.u
        rooms.append(dict(house=FARM_IDS[hk], kind=kind, name=KIND_NAMES[kind], door=p_door, inward=inward, width=w,
                          poi=p_door + inward * 1.2))
    # the animals' start points inside their pens, spread (invented)
    rng = random.Random(11)
    animals = []
    for pen in pens:
        inner_p = pen['poly'].buffer(-2.0)
        for typ, n in pen['animals']:
            for _ in range(n):
                for _try in range(200):
                    x0, y0, x1, y1 = inner_p.bounds
                    q = (rng.uniform(x0, x1), rng.uniform(y0, y1))
                    if inner_p.contains(Point(q)) and all(math.dist(q, a['p']) > 2.2 for a in animals):
                        animals.append(dict(type=typ, pen=pen['id'], p=np.array(q), face=round(rng.uniform(0, 360), 1)))
                        break
    animals.append(dict(type=DOG[0], pen=None, p=F.p(*DOG[1]), face=90.0))
    return dict(frame=F, houses=houses, fences=fences, gates=gates, pens=pens, field=field, lane=lane, yard=yard,
                rooms=rooms, animals=animals, care_tree=F.p(*CARE_TREE))


# ================================================================ ground surfaces and trees
def surfaces(nodes, allw, island, play, farm, foot_union, dropped_ways):
    """Non-overlapping ground classes over the island: grass, forest floor, gravel, asphalt, setts, planks, soil, mud.
    Later classes win. Outside every class the ground is gravel (the yards between the naval buildings)."""
    layers = {k: [] for k in ('grass', 'forest', 'asphalt', 'gravel', 'setts', 'planks')}
    gutters = []
    for wid, w in allw.items():
        tg = w['tags']
        ns = w['nodes']
        if any(k not in nodes for k in ns) or len(ns) < 2:
            continue
        pts = [nodes[k] for k in ns]
        closed = ns[0] == ns[-1] and len(ns) > 3
        k = tg.get('landuse') or tg.get('leisure') or tg.get('natural')
        if closed and k in GREEN:
            layers['grass'].append(Polygon(pts).buffer(0))
        elif closed and k in WOODS:
            layers['forest'].append(Polygon(pts).buffer(0))
        elif closed and tg.get('amenity') == 'parking':
            layers['asphalt'].append(Polygon(pts).buffer(0))
        elif closed and tg.get('highway') == 'pedestrian' or (closed and tg.get('place') == 'square'):
            layers['setts'].append(Polygon(pts).buffer(0))
        elif tg.get('man_made') == 'pier':
            layers['planks'].append(Polygon(pts).buffer(0) if closed else LineString(pts).buffer((BL_float(tg.get('width')) or 2.4) / 2, cap_style='flat'))
        elif tg.get('highway') in HIGHWAY_WALK and wid not in dropped_ways and not tg.get('tunnel'):
            hw = tg['highway']
            kind = SURF.get(tg.get('surface'), HW_DEFAULT_SURF.get(hw, 'gravel'))
            wd = BL_float(tg.get('width')) or HW_WIDTH.get(hw, 2.4)
            road = LineString(pts).buffer(wd / 2, cap_style='round', join_style='round')
            layers[kind].append(road)
            if kind == 'asphalt' and hw in ('unclassified', 'residential', 'service') and wd >= 4.0:
                # two rows of granite setts along the edges, as on the Mapillary photos of Långa raden and Tyghuset
                gutters.append(road.difference(LineString(pts).buffer(wd / 2 - 0.55, cap_style='round', join_style='round')))
    order = ['grass', 'forest', 'gravel', 'asphalt', 'setts', 'planks']
    out = {}
    taken = Polygon()
    farm_all = unary_union([farm['field'], farm['lane'], farm['yard']] + [p['poly'] for p in farm['pens']])
    # the farm first (it replaces the park), then from the most specific class down
    fk = [('soil', farm['field']), ('gravel', unary_union([farm['lane'], farm['yard']]))]
    for pen in farm['pens']:
        fk.append(({'grass': 'grass', 'mud': 'soil', 'gravel': 'gravel'}[pen['ground']], pen['poly']))
    park_rest = farm['park'].difference(farm_all)
    fk.append(('grass', park_rest))
    for kind, g in fk:
        g = g.intersection(island).difference(taken)
        out.setdefault(kind, []).append(g)
        taken = taken.union(g)
    gut = unary_union(gutters).intersection(island).difference(taken) if gutters else Polygon()
    out.setdefault('setts', []).append(gut)
    taken = taken.union(gut)
    for kind in reversed(order):
        g = unary_union(layers[kind]).intersection(island).difference(taken) if layers[kind] else Polygon()
        out.setdefault(kind, []).append(g)
        taken = taken.union(g)
    # the rest: lawn, except gravel along the houses, the roads and the quays (the photos: gravel by the water and
    # the walls, grass between)
    rest = island.difference(taken)
    hard = unary_union([foot_union.buffer(3.0), unary_union(layers['asphalt'] + layers['setts']).buffer(1.5),
                        island.exterior.buffer(5.0)])
    out.setdefault('gravel', []).append(rest.intersection(hard))
    out.setdefault('grass', []).append(rest.difference(hard))
    res = {}
    for k, gs in out.items():
        g = unary_union([x for x in gs if not x.is_empty]).difference(foot_union)
        g = g.buffer(0)
        res[k] = [p for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Polygon' and p.area > 0.5]
    return res


def plant_trees(nodes, ntags, allw, island, foot_union, roads, farm, rng):
    """Trees: OSM's (natural=tree nodes and tree rows), then the woods filled at about 6 m and the parks and lawns at
    about 13 m, never on a path, a road, the farm's pens and field or within 3 m of a house (invented positions)."""
    trees = []
    for k, tg in ntags.items():
        if tg.get('natural') == 'tree' and island.contains(Point(nodes[k])):
            trees.append(dict(p=np.array(nodes[k]), src='osm', h=BL_float(tg.get('height'))))
    for wid, w in allw.items():
        tg = w['tags']
        if tg.get('natural') == 'tree_row' and all(k in nodes for k in w['nodes']):
            ln = LineString([nodes[k] for k in w['nodes']])
            for s in np.arange(0, ln.length + 0.01, 7.0):
                q = ln.interpolate(s).coords[0]
                if island.contains(Point(q)):
                    trees.append(dict(p=np.array(q), src='osm_row', h=None))
    keep_out = unary_union([foot_union.buffer(3.0), roads.buffer(1.2), farm['field'].buffer(2), farm['lane'].buffer(1),
                            farm['yard']] + [p['poly'].buffer(1.0) for p in farm['pens']] + [island.exterior.buffer(2.5)])
    shapely.prepare(keep_out)
    for wid, w in allw.items():
        tg = w['tags']
        ns = w['nodes']
        if not (ns and ns[0] == ns[-1] and len(ns) > 3 and all(k in nodes for k in ns)):
            continue
        k = tg.get('landuse') or tg.get('leisure') or tg.get('natural')
        if k in WOODS:
            step = 6.0 if k != 'scrub' else 9.0
        elif k in ('park', 'garden'):
            step = 13.0
        else:
            continue
        g = Polygon([nodes[q] for q in ns]).buffer(0).intersection(island)
        if g.is_empty:
            continue
        x0, y0, x1, y1 = g.bounds
        for x in np.arange(x0 + step / 2, x1, step):
            for y in np.arange(y0 + step / 2, y1, step):
                q = (x + rng.uniform(-0.35, 0.35) * step, y + rng.uniform(-0.35, 0.35) * step)
                if g.contains(Point(q)) and not keep_out.contains(Point(q)):
                    trees.append(dict(p=np.array(q), src='wood' if k in WOODS else 'park', h=None))
    # rows along the paths and roads (invented positions): the Mapillary photos of Långa raden, Kastellholmen, the
    # quays and Holmamiralens torg are walls of big lindens and elms along every way, and OSM has 41 trees
    farm_all = unary_union([farm['field'], farm['lane'], farm['yard'], farm['park'].buffer(-1.0)] + [p['poly'] for p in farm['pens']])
    for wid, w in allw.items():
        tg = w['tags']
        if tg.get('highway') not in ('footway', 'path', 'cycleway', 'service', 'unclassified', 'residential', 'pedestrian') \
                or tg.get('bridge') or tg.get('tunnel') or tg.get('area') == 'yes' or not all(k in nodes for k in w['nodes']):
            continue
        ln = LineString([nodes[k] for k in w['nodes']])
        if ln.length < 12 or not island.contains(ln.centroid):
            continue
        off = (BL_float(tg.get('width')) or HW_WIDTH.get(tg['highway'], 2.4)) / 2 + 3.2
        for side in (1, -1):
            sl = ln.offset_curve(side * off)
            if sl.is_empty or sl.geom_type != 'LineString':
                continue
            s = rng.uniform(2, 8)
            while s < sl.length:
                q = sl.interpolate(s).coords[0]
                if rng.random() < 0.7 and island.contains(Point(q)) and not keep_out.contains(Point(q)) and not farm_all.contains(Point(q)):
                    trees.append(dict(p=np.array(q), src='rad', h=None))
                s += rng.uniform(8.5, 12.0)
    trees.append(dict(p=np.array(farm['care_tree']), src='vardtrad', h=14.0))
    # thin: no two closer than 4 m (OSM's own trees win)
    trees.sort(key=lambda t: 0 if t['src'] in ('osm', 'vardtrad') else 1)
    out = []
    grid = {}
    near_house = foot_union.buffer(1.5)
    shapely.prepare(near_house)
    for t in trees:
        gx, gy = int(t['p'][0] // 5), int(t['p'][1] // 5)
        close = [o for i in (-1, 0, 1) for j in (-1, 0, 1) for o in grid.get((gx + i, gy + j), [])]
        if all(math.dist(t['p'], o['p']) >= 5.0 for o in close) and not near_house.contains(Point(t['p'])):
            out.append(t)
            grid.setdefault((gx, gy), []).append(t)
    for i, t in enumerate(out):
        r = random.Random(i * 7919 + 13)
        t['h'] = t['h'] or round(r.uniform(9.0, 16.0), 1)
        t['crown'] = round(t['h'] * r.uniform(0.28, 0.36), 2)
        t['kind'] = 'lind' if r.random() < 0.55 else ('lönn' if r.random() < 0.6 else 'ek')
        t['seed'] = r.randrange(1 << 30)
    return out


# ================================================================ main
def main():
    if '--fetch' in sys.argv or not os.path.exists(RP['osm_raw']):
        fetch_osm()
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(RP['cache'], exist_ok=True)
    fetch_ground()
    boards_detail()
    shared_tex()
    nodes, ntags, allw, rels = load_osm()
    root = ET.parse(RP['osm_raw']).getroot()
    nodes_ll = {n.get('id'): (float(n.get('lon')), float(n.get('lat'))) for n in root.iter('node')}
    write_geojson(nodes_ll, allw)
    ways = {k: w for k, w in allw.items() if 'highway' in w['tags']}
    island, land, extra = load_island(nodes, allw)
    lap(f'island {island.area:.0f} m2 (land {land.area:.0f} m2, {len(extra)} piers, quays and gangways), bounds {[round(v) for v in island.bounds]}')

    park = poly_of(nodes, allw[PARK]['nodes'])
    farm = plan_farm(park)
    farm['park'] = park
    farm_zone = unary_union([farm['field'], farm['lane'], farm['yard']] + [p['poly'] for p in farm['pens']] +
                            [h['poly'] for h in farm['houses']]).buffer(2.0)
    # the park's paths inside the farm are left out (Kim's farm replaces the park); the roads round it stay
    dropped_ways = set()
    for wid, w in ways.items():
        tg = w['tags']
        if tg['highway'] in ('footway', 'path', 'cycleway', 'steps') and all(k in nodes for k in w['nodes']):
            ln = LineString([nodes[k] for k in w['nodes']])
            if ln.intersection(park.buffer(-1.0)).length > 3.0:
                dropped_ways.add(wid)
    lap(f'farm in Svensksundsparken ({park.area:.0f} m2): {len(farm["houses"])} houses, {len(farm["pens"])} pens, '
        f'{len(farm["fences"])} fence runs ({sum(math.dist(a, b) for a, b in farm["fences"]):.0f} m), {len(farm["gates"])} gates, '
        f'field {farm["field"].area:.0f} m2, {len(farm["animals"])} animals; park paths left out: {sorted(dropped_ways)}')

    outlines, parts = load_buildings(nodes, allw, rels, island)
    # buildings in the park (none in OSM) would clash with the farm
    hard = unary_union([p['poly'] for p in farm['pens']] + [h['poly'] for h in farm['houses']] + [farm['field']]).buffer(1.0)
    clash = [o['id'] for o in outlines if o['poly'].intersects(hard)]
    outlines = [o for o in outlines if o['id'] not in clash] + [dict(id=h['id'], tags=h['tags'], poly=h['poly']) for h in farm['houses']]
    osm = (outlines, parts, nodes, ntags, ways)
    houses = [o for o in outlines if island.buffer(2.0).contains(o['poly'].representative_point())]
    pas = BC.passages(osm, island)
    cut = unary_union([p['poly'] for p in pas]) if pas else Polygon()
    carved, foot = {}, {}
    for o in houses:
        p = o['poly']
        if p.intersects(cut) and p.intersection(cut).area > 0.5:
            carved[o['id']] = foot[o['id']] = p.difference(cut)
        else:
            foot[o['id']] = p
    gaps = BC.open_gaps(osm, houses, parts, foot)
    lap(f'{len(houses)} houses ({len(clash)} OSM buildings in the farm left out: {clash}), {len(parts)} parts, '
        f'{len(pas)} passages, {len(gaps)} open stretches')

    # ---- walkable: the island minus the footprints; the main piece reached from the ferry
    U = unary_union(list(foot.values()))
    closed = U.buffer(BL.CLOSE_GAP, join_style='mitre', mitre_limit=3).buffer(-BL.CLOSE_GAP, join_style='mitre', mitre_limit=3)
    blocks = unary_union([U, closed]).difference(cut)
    free = island.difference(blocks)
    pieces = list(free.geoms) if hasattr(free, 'geoms') else [free]
    ferry = np.array(nodes[FERRY_NODE])
    play = min(pieces, key=lambda g: g.distance(Point(ferry)))
    dropped = [g for g in pieces if g is not play]
    play = play.simplify(0.01, preserve_topology=True)
    # the hero's start: 3.5 m in from the quay where the ferry lands, facing into the island
    q = np.array(nearest_points(island.exterior, Point(ferry))[0].coords[0])
    inward = np.array(nearest_points(island.buffer(-4.0).boundary, Point(q))[0].coords[0]) - q
    inward = BL.unit(inward)
    hero = q + inward * 3.5
    hero_heading = round(math.degrees(math.atan2(inward[0], inward[1])) % 360, 1)   # 0 = north (-z), 90 = east
    lap(f'walkable {play.area:.0f} m2; {len(dropped)} pieces no street reaches ({sum(g.area for g in dropped):.0f} m2); '
        f'hero at {to3(hero)} heading {hero_heading}')

    sea = box(*island.buffer(60).bounds).difference(island)
    B = BL.Blocks([*foot.values(), sea])

    # ---- walls along the walkable area, the quay edge, the fences
    zone = play.buffer(0.15)
    shapely.prepare(zone)
    walls, wall_src = [], []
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
                if e.length >= 0.02 and e.intersection(zone).length > 0.25:
                    walls.append((a, b))
                    wall_src.append(o['id'])
    near_house = U.buffer(0.3)
    shapely.prepare(near_house)
    boundary = []
    for a, b in zip(list(play.exterior.coords), list(play.exterior.coords)[1:]):
        e = LineString([a, b])
        if e.length < 0.01 or near_house.contains(e.interpolate(0.5, normalized=True)):
            continue
        boundary.append((a, b))
    merged = []
    for a, b in boundary:
        if merged and math.dist(merged[-1][1], a) < 1e-6:
            pa, pb = np.array(merged[-1][0]), np.array(merged[-1][1])
            t1, t2 = BL.unit(pb - pa), BL.unit(np.array(b) - pb)
            if abs(t1[0] * t2[1] - t1[1] * t2[0]) < 0.02 and np.dot(t1, t2) > 0 and math.dist(pa, b) < 12:
                merged[-1] = (merged[-1][0], b)
                continue
        merged.append((a, b))
    quay = merged
    fences = [(tuple(a), tuple(b)) for a, b in farm['fences']]
    boundary = quay + fences
    boundary_names = ['kajkanten'] * len(quay) + ['staket'] * len(fences)
    lap(f'{len(walls)} house walls, {len(quay)} quay-edge segments ({sum(math.dist(a, b) for a, b in quay):.0f} m), {len(fences)} fence runs')

    # ---- streets
    named = {}
    for wid, w in ways.items():
        tg = w['tags']
        if tg.get('highway') not in HIGHWAY_WALK or not tg.get('name') or wid in dropped_ways:
            continue
        if tg.get('tunnel') == 'yes' or tg.get('indoor') == 'yes' or tg.get('bridge') or tg.get('name') in OFF_REGION:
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
        for g in (list(m.geoms) if hasattr(m, 'geoms') else [m]):
            if g.length < 3.0:
                continue
            try:
                cl, sec, stt = BL.widths(B, g)
            except Exception:
                cl, sec, stt = g, [], None
            measured.append(dict(name=name, kind='gränd' if 'gränd' in name.lower() else 'gata', line=cl, sec=sec, stats=stt))
    lap(f'{len(named)} named streets, {len(measured)} pieces')

    # ---- interiors: the farm's kitchen and barn, and the islands' cafés and restaurants (OSM)
    BL.KIND_NAME.update(KIND_NAMES)
    BL.FURN.setdefault('oven', (1.3, 0.9, 1.6))
    BL.FURN.setdefault('hay', (1.4, 1.0, 1.1))
    BL.FURN.setdefault('stall', (3.0, 0.12, 1.3))
    _furnish = BL.furnish
    _kind = BL.interior_kind

    def furnish(it, L):
        front = it['front_room']
        c, t, n = it['c'], it['t'], it['n']
        dc = c + n * (BL.WALL_T + 1.0)
        if it['kind'] == 'kok':      # a farm kitchen for baking (invented): oven, counters, the long table
            # a free-standing house: every outer wall faces the street, so street=True (the windows get low furniture
            # in Gamla stan; here the oven stands where it must)
            L.along_walls('oven', front, 'front', street=True, door_c=dc, order='far', limit=1)
            L.along_walls('kitchen', front, 'front', street=True, door_c=dc, order='far', limit=3)
            L.along_walls('stove', front, 'front', street=True, door_c=dc, order='far', limit=1)
            L.grid('table_long', front, 'front', t, n, 2.6, 2.6, limit=1)
            L.along_walls('bench', front, 'front', street=True, door_c=dc, order='far', limit=1)
            L.along_walls('shelf', front, 'front', street=True, door_c=dc, limit=1)
            L.along_walls('art', front, 'front', street=True, gap=1.4, door_c=dc, z0=1.4, limit=3)
        elif it['kind'] == 'lada':   # the barn: hay and stalls along the walls, the floor free for the animals
            L.along_walls('hay', front, 'front', street=True, door_c=dc, order='far', limit=5)
            L.along_walls('stall', front, 'front', street=True, door_c=dc, order='far', limit=4, gap=0.4)
            L.along_walls('rack', front, 'front', street=True, door_c=dc, limit=1)
        else:
            _furnish(it, L)

    def interior_kind(tg):
        return tg.get('dino_kind') or _kind(tg)
    BL.furnish = furnish
    BL.interior_kind = interior_kind
    nt = {k: v for k, v in ntags.items() if BL.interior_kind(v) and v.get('amenity') in ('cafe', 'restaurant', 'bar')}
    nodes_i = dict(nodes)
    for k, r in enumerate(farm['rooms']):
        nid = str(-(k + 1))
        nodes_i[nid] = tuple(r['poi'])
        nt[nid] = dict(dino_kind=r['kind'], name=r['name'])
        e = str(-(k + 101))
        nodes_i[e] = tuple(r['door'])
        nt[e] = dict(entrance='yes')
    near = [dict(o, poly=foot[o['id']]) for o in houses if o['id'] not in carved]
    ok = [(w, s) for w, s in zip(walls, wall_src) if s not in carved]
    farm_ids = set(FARM_IDS.values())
    cands = []
    for wide in (False, True):    # the barn's door is 3.2 m: the planner's door width is a module constant
        BL.DOOR_W = 3.2 if wide else 1.4
        sel = [o for o in near if (o['id'] == FARM_IDS['barn']) == wide]
        ids = {o['id'] for o in sel}
        part = BL.plan_interiors(sel, play, [w for w, s in ok if s in ids], [s for w, s in ok if s in ids], nodes_i, nt, check_unique=False)
        cands += part
    BL.DOOR_W = 1.4
    big = [(r['name'], round(r['room'].area)) for r in cands if r['house'] not in farm_ids and r['room'].area > MAX_ROOM_M2]
    cands = [r for r in cands if r['house'] in farm_ids or r['room'].area <= MAX_ROOM_M2]
    lap(f'rooms left out, too big for a café (the museum halls): {big}')
    used = set()
    interiors = []
    for r in sorted(cands, key=lambda r: (r['house'] not in farm_ids, r['id'])):
        base = BL.slug(r['name']) if r['name'] else f"{BL.slug(BL.KIND_NAME[r['kind']])}-{r['house']}"
        if r['kind'] in KIND_NAMES:
            base = {'kok': 'koket', 'lada': 'ladan'}[r['kind']]
        r['id'] = base if base not in used else f"{base}-{r['house']}"
        used.add(r['id'])
        if r['osm_node'] < 0:
            r['osm_node'] = 0
        interiors.append(r)
    lap(f'{len(interiors)} rooms: ' + ', '.join(f"{r['id']} ({r['kind']}, {r['room'].area:.0f} m2, {len(r['items'])} pieces)" for r in interiors))
    walls_out, wall_src_out = BL.split_facades(walls, wall_src, interiors)
    int_walls = [seg for r in interiors for seg in BL.interior_walls(r)]
    for r in interiors:
        r['passage'] = Polygon([tuple(r['da'] - r['n'] * 0.25), tuple(r['db'] - r['n'] * 0.25),
                                tuple(r['db'] + r['n'] * (BL.WALL_T + 0.3)), tuple(r['da'] + r['n'] * (BL.WALL_T + 0.3))])
    walk_all = unary_union([play] + [r['passage'] for r in interiors] + [r['walk_free'] for r in interiors] +
                           [g['poly'].buffer(0.1, join_style='mitre') for g in gaps])

    # ---- trees (their trunks leave the nav, not the walls: a wall would stop the camera's boom)
    roads = unary_union([LineString([nodes[k] for k in w['nodes'] if k in nodes]).buffer(HW_WIDTH.get(w['tags']['highway'], 2.4) / 2)
                         for wid, w in ways.items() if wid not in dropped_ways and sum(k in nodes for k in w['nodes']) > 1])
    trees = plant_trees(nodes, ntags, allw, island, U, roads, farm, random.Random(5))
    trunks = unary_union([Point(t['p']).buffer(0.35 if t['h'] < 12 else 0.45, 8) for t in trees])
    lap(f"{len(trees)} trees: " + str({k: sum(t['src'] == k for t in trees) for k in ('osm', 'osm_row', 'wood', 'park', 'rad', 'vardtrad')}))

    # ---- nav: the walkable area minus the fences and the trunks
    fence_geom = unary_union([LineString([a, b]).buffer(0.06, cap_style='flat') for a, b in fences])
    nav_geom = walk_all.difference(unary_union([fence_geom, trunks]))
    nav_street = play.difference(unary_union([fence_geom, trunks]))
    x0, z0, W, H = BC.grid_frame(island.buffer(1.0))
    G = dict(x0=x0, z0=z0, W=W, H=H)
    lap(f'nav grid {W} x {H} = {W * H / 1e6:.1f} M cells')
    clear, _ = BC.clearance(nav_street, G)
    clear_all, _ = BC.clearance(nav_geom, G)
    in_int = np.zeros((H, W), bool)
    for r in interiors:
        in_int |= BC.mask_of(unary_union([r['floor'], r['passage']]), G)
    masks = {}
    for k, (bit, rad) in WALKERS.items():
        masks[k] = (clear_all >= rad) if k in ('hero', 'raptor', 'small', 'large') else ((clear >= rad) & ~in_int)
    rr = BL.TREX_MIN_WIDTH / 2
    core = clear >= rr
    kk = int(math.ceil(rr / CELL))
    yy, xx = np.mgrid[-kk:kk + 1, -kk:kk + 1]
    masks['trex'] &= ndimage.binary_dilation(core, structure=(xx ** 2 + yy ** 2) * CELL ** 2 <= rr ** 2)
    for k in ('trex', 'trike', 'large', 'small'):
        lab = BC.label4(masks[k])
        if lab.max():
            cnt = np.bincount(lab.ravel())
            cnt[0] = 0
            masks[k] = (cnt >= 0.02 * cnt.sum())[lab]
    nav = np.zeros((H, W), np.uint8)
    for k, (bit, rad) in WALKERS.items():
        nav |= np.where(masks[k], bit, 0).astype(np.uint8)
    labs = {k: BC.label4(m) for k, m in masks.items()}
    hi_, hj_ = BC.cell_of(G, hero)
    if not masks['hero'][hi_, hj_]:
        raise SystemExit(f'the hero start {to3(hero)} is not walkable')
    hero_main = labs['hero'] == labs['hero'][hi_, hj_]
    lap('nav bits ' + str({k: int(m.sum()) for k, m in masks.items()}))

    # ---- star spots
    hero_free = play.difference(unary_union([fence_geom, trunks])).buffer(-(WALKERS['hero'][1] + 0.2))
    shapely.prepare(hero_free)
    stars = []
    for st in STARS:
        if st.get('node'):
            target = np.array(nodes[st['node']])
        else:
            w = allw[st['way']]
            g = LineString([nodes[k] for k in w['nodes']])
            target = np.array(g.centroid.coords[0]) if st['id'] != 'af-chapman' else np.array(g.coords[-1])
            if st['id'] in ('kastellet', 'styckekranen'):
                target = np.array(nearest_points(Polygon(g.coords).exterior, Point(hero))[0].coords[0])
        p = target if hero_free.contains(Point(target)) else np.array(nearest_points(hero_free, Point(target))[0].coords[0])
        i, j = BC.cell_of(G, p)
        stars.append(dict(id=st['id'], name=st['name'], hint=st['hint'], node=st.get('node'), p=p, off=float(math.dist(p, target)),
                          reach=bool(hero_main[i, j])))
    lap(f'{len(stars)} star spots, reached {sum(s["reach"] for s in stars)}')

    # ---- spawns: no dinosaurs on the island yet (Kim); people spread over the paths; the animals in their pens
    rng = random.Random(53)
    st_ok = masks['hero'] & ~in_int & (clear >= 0.9) & hero_main & ~BC.mask_of(farm_zone, G)
    ii, jj = np.nonzero(st_ok)
    P = np.stack([x0 + (jj + 0.5) * CELL, -(z0 + (ii + 0.5) * CELL)], 1)
    people = [dict(p=p, face=round(rng.random() * 360, 1)) for p in BC.spread(P, 40, 10.0, [hero], rng)]
    for a in farm['animals']:
        i, j = BC.cell_of(G, a['p'])
        a['on_bit'] = bool(masks['large' if a['type'] in ('ko', 'häst') else 'small'][i, j])

    # ================================================================ checks
    checks = dict(island_m2=round(island.area), land_m2=round(land.area), walkable_m2=round(play.area),
                  unreached=dict(pieces=len(dropped), m2=round(sum(g.area for g in dropped))),
                  hero_area_m2=round(float(hero_main.sum() * CELL * CELL), 1),
                  nav=dict(w=W, h=H, bits={k: int(m.sum()) for k, m in masks.items()}),
                  houses=len(houses), trees=len(trees))
    hero_dt = ndimage.distance_transform_edt(~hero_main)
    n_pts = n_ok = 0
    miss = []
    for wid, w in ways.items():
        tg = w['tags']
        if tg.get('highway') not in HIGHWAY_WALK or wid in dropped_ways or tg.get('bridge') or tg.get('tunnel') or tg.get('indoor') == 'yes':
            continue
        pts = [nodes[k] for k in w['nodes'] if k in nodes]
        if len(pts) < 2:
            continue
        part = LineString(pts).intersection(island.buffer(-0.5))
        if part.is_empty or part.length < 0.5:
            continue
        bad = []
        samples = 0
        for g in (part.geoms if hasattr(part, 'geoms') else [part]):
            if g.geom_type != 'LineString':
                continue
            for s in np.arange(0, g.length + 1e-6, 1.0):
                q_ = g.interpolate(s).coords[0]
                samples += 1
                i, j = BC.cell_of(G, q_)
                if not (0 <= i < H and 0 <= j < W) or hero_dt[i, j] * CELL > 1.0:
                    bad.append(q_)
        n_pts += samples
        n_ok += samples - len(bad)
        if bad:
            miss.append(dict(way=wid, name=tg.get('name'), highway=tg['highway'], samples=samples, missed=len(bad), at=to3(bad[0])))
    checks['streets_reached'] = dict(samples=n_pts, reached=n_ok, share=round(n_ok / max(1, n_pts), 4), missed=miss)
    ires = []
    for r in interiors:
        fm = BC.mask_of(r['floor'], G)
        ires.append(dict(id=r['id'], kind=r['kind'], hero=bool((fm & hero_main).any()), large=bool((fm & masks['large']).any()),
                         small=bool((fm & masks['small']).any()), m2=round(r['room'].area, 1)))
    checks['interiors'] = ires
    checks['stars'] = [dict(id=s['id'], reached=s['reach'], off_m=round(s['off'], 2)) for s in stars]
    checks['animals_on_bit'] = f"{sum(a['on_bit'] for a in farm['animals'])}/{len(farm['animals'])}"
    # the farm: every pen reached through its gate by its animals' walker from the yard
    yard_c = farm['frame'].p((YARD[0] + YARD[1]) / 2, -25.0)
    pen_res = []
    for pen in farm['pens']:
        big = any(t in ('ko', 'häst') for t, _ in pen['animals'])
        k = 'large' if big else 'small'
        lab = labs[k]
        i, j = BC.cell_of(G, yard_c)
        y_lab = lab[i, j]
        g0 = pen['gates_xy'][0]
        gm = (g0['a'] + g0['b']) / 2
        c = gm + BL.unit(np.array(pen['poly'].centroid.coords[0]) - gm) * 2.0
        a, b = BC.cell_of(G, c)
        pen_res.append(dict(pen=pen['id'], walker=k, from_yard=bool(y_lab and lab[a, b] == y_lab)))
    barn = next((r for r in interiors if r['kind'] == 'lada'), None)
    if barn is not None:
        fm = BC.mask_of(barn['floor'], G)
        i, j = BC.cell_of(G, yard_c)
        pen_res.append(dict(pen='ladan', walker='large', from_yard=bool((fm & (labs['large'] == labs['large'][i, j])).any())))
    checks['farm_reach'] = pen_res
    lap('checks: ' + json.dumps({k: checks[k] for k in ('farm_reach', 'animals_on_bit')}, ensure_ascii=False))
    lap(f"streets reached {n_ok} of {n_pts} sample points, {len(miss)} ways with misses")

    # ================================================================ tiles
    TILE = BC.TILE
    tiles = {}

    def tkey(p):
        return int(math.floor(p[0] / TILE)), int(math.floor(-p[1] / TILE))
    for o in houses:
        tiles.setdefault(tkey(o['poly'].representative_point().coords[0]), dict(buildings=[], interiors=[]))['buildings'].append(o['id'])
    for r in interiors:
        hk = next((kk for kk, t in tiles.items() if r['house'] in t['buildings']), tkey(r['c']))
        tiles.setdefault(hk, dict(buildings=[], interiors=[]))['interiors'].append(r['id'])
    gx0, gy0, gx1, gy1 = island.bounds
    for i in range(int(math.floor(gx0 / TILE)), int(math.floor(gx1 / TILE)) + 1):
        for j in range(int(math.floor(-gy1 / TILE)), int(math.floor(-gy0 / TILE)) + 1):
            sq = box(i * TILE, -(j + 1) * TILE, (i + 1) * TILE, -j * TILE)
            if sq.intersection(island).area > 4.0:
                tiles.setdefault((i, j), dict(buildings=[], interiors=[]))
    tile_list = [dict(id=f't{i}_{j}', i=i, j=j, x0=i * TILE, z0=j * TILE, x1=(i + 1) * TILE, z1=(j + 1) * TILE,
                      buildings=sorted(t['buildings']), interiors=t['interiors'], photo=False) for (i, j), t in sorted(tiles.items())]
    lap(f'{len(tile_list)} tiles of {TILE:.0f} m')

    # ================================================================ surfaces
    surf = surfaces(nodes, allw, island, play, farm, U, dropped_ways)
    lap('ground: ' + ', '.join(f'{k} {sum(p.area for p in v):.0f} m2' for k, v in surf.items()))

    # ================================================================ write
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
                               width_median=round(st['median'], 2) if st else None, width_min=round(st['min'], 2) if st else None))
    ring3 = lambda g: [to3(c) for c in list(orient(g, 1.0).exterior.coords)[:-1]]
    farm_out = dict(
        note=('Gården är Kims påhitt på Svensksundsparken. Hagarna har staket (boundary med namnet staket, kollision men '
              'ingen sikt- eller kameravägg) och grindar (öppningar, går att stänga i spelet senare). Djuren går på navbitarna '
              'small och large. Djurens platser är startplatser; djuren och minispelen byggs senare.'),
        houses=[dict(id=h['key'], osm_id=h['id'], name=h['tags']['name'], poly=ring3(h['poly'])) for h in farm['houses']],
        rooms={r['kind']: next((i['id'] for i in interiors if i['kind'] == r['kind']), None) for r in farm['rooms']},
        pens=[dict(id=p['id'], name=p['name'], poly=ring3(p['poly']), ground=p['ground'],
                   animals=[dict(type=t, n=n) for t, n in p['animals']],
                   gates=[dict(a=to3(g['a']), b=to3(g['b']), w=g['w']) for g in p['gates_xy']]) for p in farm['pens']],
        field=dict(poly=ring3(farm['field']) if farm['field'].geom_type == 'Polygon' else ring3(max(farm['field'].geoms, key=lambda g: g.area)),
                   furrows=[round(float(v), 4) for v in farm['frame'].u], m2=round(farm['field'].area)),
        lane=ring3(farm['lane']), yard=ring3(farm['yard'] if farm['yard'].geom_type == 'Polygon' else max(farm['yard'].geoms, key=lambda g: g.area)),
        animals=[dict(type=a['type'], pen=a['pen'], pos=to3(a['p']), face=a['face']) for a in farm['animals']],
        care_tree=to3(farm['care_tree']),
        walkers=ANIMALS,
    )
    level = {
        'frame': {'origin': [PV.LAT0, PV.LON0], 'axes': 'x east, y up, z south', 'units': 'm'},
        'city': True,
        'region': REGION,
        'bounds': {'min': [round(min(xs), 3), round(min(zs), 3)], 'max': [round(max(xs), 3), round(max(zs), 3)]},
        'walls': [to3(a) + to3(b) for a, b in list(walls_out) + int_walls],
        'wall_house': [int(s) for s in wall_src_out],
        'boundary': [to3(a) + to3(b) for a, b in boundary],
        'boundary_names': boundary_names,
        'walkable': rings,
        'nav': {'cell': CELL, 'origin': [round(x0, 3), round(z0, 3)], 'w': W, 'h': H, 'png': 'nav.png',
                'bits': {k: v[0] for k, v in WALKERS.items()}, 'radius': {k: v[1] for k, v in WALKERS.items()}},
        'spawn': {'hero': {'pos': to3(hero), 'heading': hero_heading, 'where': 'Djurgårdsfärjans brygga, Skeppsholmen (OSM 271325222)'},
                  'dinos': [], 'dino_zones': [],
                  'people': [{'pos': to3(p['p']), 'face': p['face']} for p in people],
                  'note': 'Inga dinosaurier på Skeppsholmen än (Kim 2026-11-21): skymningen kommer senare. Inga vapen.'},
        'weapons': False,
        'star_spots': [dict({'id': s['id'], 'name': s['name'], 'pos': [to3(s['p'])[0], 0.0, to3(s['p'])[1]], 'hint': s['hint']},
                            **({'osm_node': int(s['node'])} if s.get('node') else {})) for s in stars],
        'interiors': [BL.interior_json(r) for r in interiors],
        'wall_groups': {'street': len(walls_out), 'interior': len(int_walls),
                        'note': 'walls[0:street] are the house facades along the streets (split at the doors), the rest the rooms'},
        'streets': street_out,
        'buildings': sorted(o['id'] for o in houses),
        'photo_walls': [],
        'tiles': {'size': TILE, 'list': [{k: t[k] for k in ('id', 'i', 'j', 'x0', 'z0', 'x1', 'z1', 'photo')} for t in tile_list]},
        'farm': farm_out,
        'trees': [[round(float(t['p'][0]), 2), round(float(-t['p'][1]), 2), t['h']] for t in trees],
        'source': 'OpenStreetMap (ODbL), © OpenStreetMap contributors; tools/slice/build_region.py',
    }
    with open(os.path.join(OUT, 'city.json'), 'w') as f:
        json.dump(level, f, ensure_ascii=False, separators=(',', ':'))
    Image.fromarray(nav, 'L').save(os.path.join(OUT, 'nav.png'), optimize=True)
    back = np.array(Image.open(os.path.join(OUT, 'nav.png')))
    assert back.shape == nav.shape and (back == nav).all()
    lap(f"wrote city.json {os.path.getsize(os.path.join(OUT, 'city.json')) // 1024} kB, nav.png {os.path.getsize(os.path.join(OUT, 'nav.png')) // 1024} kB")

    # tints: OSM building:colour (names or hex) else Gamla stan's palette, neighbours differ
    tints = {}
    for o in sorted(houses, key=lambda o: o['id']):
        c = colour_of(o['tags'].get('building:colour'))
        if c:
            tints[o['id']] = c
    tree_all = STRtree([foot[o['id']] for o in houses])
    ids_all = [o['id'] for o in houses]
    for o in sorted(houses, key=lambda o: o['id']):
        if o['id'] in tints:
            continue
        nb = [tints[ids_all[k]] for k in tree_all.query(foot[o['id']].buffer(0.3)) if ids_all[k] in tints]
        ch = [c for c in BC.PALETTE if all(sum(abs(a - b) for a, b in zip(c, t)) > 0.25 for t in nb)] or BC.PALETTE
        tints[o['id']] = list(random.Random(o['id']).choice(ch))
    ring2 = lambda g: [list(c) for c in g.exterior.coords]
    plan = dict(
        region=REGION,
        tiles=tile_list,
        footprints={str(k): [list(c) for c in (orient(g, 1.0).exterior.coords if g.geom_type == 'Polygon' else [])] for k, g in foot.items()},
        carved=BC.carved_plan(carved),
        passages=[dict(way=p['way'], name=p['name'], poly=ring2(p['poly'])) for p in pas],
        open_gaps=[dict(way=g['way'], name=g['name'], house=g['house'], poly=ring2(g['poly'])) for g in gaps],
        tints={str(k): v for k, v in tints.items()},
        roof_colours={str(o['id']): colour_of(o['tags'].get('roof:colour')) for o in houses + parts if colour_of(o['tags'].get('roof:colour'))},
        outlines=[dict(id=o['id'], tags=o['tags'], poly=ring2(o['poly'])) for o in houses],
        parts=[dict(id=o['id'], tags=o['tags'], poly=ring2(o['poly'])) for o in parts],
        photo_houses=[],
        island=ring2(island),
        walkable_pilot=[ring2(play)] + [[list(c) for c in r.coords] for r in play.interiors],
        hero=list(hero),
        well=[1e6, 1e6],     # Gamla stan's Stortorgsbrunnen: none here
        boundary=[[list(a), list(b)] for a, b in quay],
        fences=[[list(a), list(b)] for a, b in fences],
        gates=[dict(a=list(g['a']), b=list(g['b']), pen=g['pen']) for g in farm['gates']],
        streets=[dict(name=m['name'], kind=m['kind'], line=[list(c) for c in m['line'].coords],
                      width=round(m['stats']['median'], 2) if m['stats'] else None) for m in measured],
        surfaces={k: [[ring2(p)] + [[list(c) for c in h.coords] for h in p.interiors] for p in v] for k, v in surf.items()},
        trees=[dict(p=list(map(float, t['p'])), h=t['h'], crown=t['crown'], kind=t['kind'], seed=t['seed'], src=t['src']) for t in trees],
        farm=dict(houses={h['key']: h['id'] for h in farm['houses']}, field=ring2(farm['field']) if farm['field'].geom_type == 'Polygon' else None,
                  furrow_dir=list(map(float, farm['frame'].u)), u=list(map(float, farm['frame'].u)), v=list(map(float, farm['frame'].v))),
        ships=ships(nodes, allw),
    )
    json.dump(plan, open(RP['plan'], 'w'))
    checks['files'] = verify_files()
    json.dump(checks, open(RP['checks'], 'w'), ensure_ascii=False, indent=1, default=str)
    plot(island, houses, foot, play, walls, quay, fences, masks, G, stars, people, interiors, tile_list, miss, farm, trees, hero, surf)
    lap('done: ' + json.dumps(checks['files']))


NAMED = {'yellow': '#E3C27A', 'white': '#EDEAE2', 'red': '#9A3B2C', 'brown': '#7A5338', 'black': '#2A2A2C',
         'gray': '#8E8C88', 'grey': '#8E8C88', 'darkgray': '#5E5D5B', 'darkgrey': '#5E5D5B', 'green': '#4F7A5A',
         'lightsalmon': '#E8A87E', 'orange': '#D98A3E', 'darkolivegreen': '#55603A', 'saddlebrown': '#7A4A26',
         'beige': '#DDCFB0'}


def colour_of(v):
    """OSM colour (hex or a CSS name) as linear-free sRGB [0..1], or None."""
    if not v:
        return None
    v = v.strip().lower()
    v = NAMED.get(v, v)
    if v.startswith('#') and len(v) == 7:
        try:
            return [int(v[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        except ValueError:
            return None
    return None


def ships(nodes, allw):
    """af Chapman's outline from OSM (building=ship, way 27742012), for its landmark."""
    out = {}
    for wid in ('27742012',):
        w = allw.get(wid)
        if w and all(k in nodes for k in w['nodes']):
            out['af-chapman'] = dict(osm=int(wid), poly=[list(nodes[k]) for k in w['nodes']])
    return out


def verify_files():
    L = json.load(open(os.path.join(OUT, 'city.json')))
    R = np.array(Image.open(os.path.join(OUT, 'nav.png')))
    nv = L['nav']
    assert R.shape == (nv['h'], nv['w'])

    def cell(x, z):
        return int((z - nv['origin'][1]) // nv['cell']), int((x - nv['origin'][0]) // nv['cell'])
    lab = BC.label4((R & nv['bits']['hero']) > 0)
    hc = cell(*L['spawn']['hero']['pos'])
    out = dict(hero_walkable=bool(R[hc] & 1))
    out['stars_reachable'] = f"{sum(bool(lab[cell(s['pos'][0], s['pos'][2])] == lab[hc] != 0) for s in L['star_spots'])}/{len(L['star_spots'])}"
    out['people_on_hero_area'] = f"{sum(bool(lab[cell(*p['pos'])] == lab[hc]) for p in L['spawn']['people'])}/{len(L['spawn']['people'])}"
    out['rooms_reached'] = 0
    for it in L['interiors']:
        d = np.array(it['door'])
        c = (d[0] + d[1]) / 2 + np.array(it['inward']) * 1.5
        out['rooms_reached'] += bool(lab[cell(*c)] == lab[hc])
    out['rooms_reached'] = f"{out['rooms_reached']}/{len(L['interiors'])}"
    walk = Polygon(L['walkable'][0], L['walkable'][1:])
    out['walkable_valid'] = bool(walk.is_valid)
    return out


def plot(island, houses, foot, play, walls, quay, fences, masks, G, stars, people, interiors, tiles, miss, farm, trees, hero, surf):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    from matplotlib.patches import Polygon as MPoly
    x0, y0, x1, y1 = island.bounds
    fig, ax = plt.subplots(figsize=(24, 24 * (y1 - y0) / (x1 - x0)))
    ax.add_patch(MPoly(np.array(island.exterior.coords), closed=True, fc='#cfe3f0', ec='#5d8fb3', lw=1.0, zorder=0))
    sc = {'grass': '#b9d99a', 'forest': '#8fb878', 'gravel': '#e2d6bd', 'asphalt': '#9a9a9a', 'setts': '#b8a58f',
          'planks': '#b98d5a', 'soil': '#8a6a45'}
    from matplotlib.path import Path as MPath
    from matplotlib.patches import PathPatch

    def holed(p):
        verts, codes = [], []
        for r in [p.exterior] + list(p.interiors):
            c = list(r.coords)
            verts += c
            codes += [MPath.MOVETO] + [MPath.LINETO] * (len(c) - 2) + [MPath.CLOSEPOLY]
        return MPath(verts, codes)
    for k, ps in surf.items():
        for p in ps:
            ax.add_patch(PathPatch(holed(p), fc=sc.get(k, '#f0f'), ec='none', alpha=0.9, zorder=0.5))
    col = np.zeros(masks['hero'].shape + (4,))
    col[masks['hero'] & ~masks['large']] = (1.0, 0.5, 0.5, 0.35)
    ext = [G['x0'], G['x0'] + G['W'] * CELL, -(G['z0'] + G['H'] * CELL), -G['z0']]
    ax.imshow(col, extent=ext, origin='upper', interpolation='nearest', zorder=1)
    for o in houses:
        g = foot[o['id']]
        for pg in (g.geoms if hasattr(g, 'geoms') else [g]):
            if pg.geom_type == 'Polygon':
                fc = '#c0504d' if o['id'] < -1_800_000_000 else '#d8d2c8'
                ax.add_patch(MPoly(np.array(pg.exterior.coords), closed=True, fc=fc, ec='#7b756c', lw=0.4, zorder=2))
                if o['tags'].get('name'):
                    c = pg.representative_point()
                    ax.text(c.x, c.y, o['tags']['name'], fontsize=6, zorder=6)
    for a, b in quay:
        ax.plot([a[0], b[0]], [a[1], b[1]], color='#d0302f', lw=0.8, zorder=4)
    for a, b in fences:
        ax.plot([a[0], b[0]], [a[1], b[1]], color='#5a3a1a', lw=1.6, zorder=4)
    for r in interiors:
        ax.add_patch(MPoly(np.array(r['room'].exterior.coords), closed=True, fc='#8a6a3a', ec='none', alpha=0.6, zorder=4))
    for t in tiles:
        ax.add_patch(MPoly(np.array([(t['x0'], -t['z0']), (t['x1'], -t['z0']), (t['x1'], -t['z1']), (t['x0'], -t['z1'])]),
                           closed=True, fc='none', ec='#999999', lw=0.3, ls=':', zorder=5))
    tp = np.array([t['p'] for t in trees])
    ax.scatter(tp[:, 0], tp[:, 1], s=[(t['crown'] * 2.2) ** 2 for t in trees], c='#3d7a2e', alpha=0.45, zorder=5, edgecolors='none')
    for s in stars:
        ax.plot(*s['p'], marker='*', ms=14, color='#f1c232', mec='#7f6000', zorder=8)
    for a in farm['animals']:
        ax.plot(*a['p'], marker='o', ms=5, color='#222' if a['type'] in ('ko', 'häst') else '#fff', mec='k', zorder=8)
    pp = np.array([p['p'] for p in people])
    ax.plot(pp[:, 0], pp[:, 1], '.', ms=4, color='#0b5394', zorder=6)
    for m in miss:
        ax.plot(m['at'][0], -m['at'][1], 'x', color='red', ms=8, zorder=9)
    ax.plot(*hero, marker='o', ms=12, color='#0b5394', mec='white', zorder=9)
    ax.set_xlim(x0 - 5, x1 + 5)
    ax.set_ylim(y0 - 5, y1 + 5)
    ax.set_aspect('equal')
    ax.set_title('Skeppsholmen och Kastellholmen: mark (gräs, grus, asfalt, plank, åker), hus, gården (rött), staket (brunt), '
                 'kajkant (rött streck), träd, stjärnor, djur (svart stor, vit liten), folk (blått), start (stor blå)')
    fig.savefig(RP['plan_png'], dpi=70, bbox_inches='tight')
    plt.close(fig)
    log('plan', RP['plan_png'])


if __name__ == '__main__':
    main()
