"""One block of Stockholm's inner city, built completely from data (docs/innerstad-bygge.md, docs/innerstaden.md).

    python3 -I tools/innerstad/build_block.py <bx> <bz> [plan terrain tiles check | all]
        [--box x0,z0,x1,z1 --name prov]     a free box for tests (snapped outwards to the 64 m grid)
        [--jobs 6] [--only t3_9,t3_10] [--force] [--light ground|full|none] [--density 2] [--samples 128]
        [--fetch] [--out <folder>] [--battery-ok]

A block is the 1 024 m square (bx, bz) of the world's grid (origin Stortorget, x east, z south): x in
[1024 bx, 1024 (bx+1)), z likewise. It is written as an ordinary region folder, the format tools/slice/build_region.py
writes for Skeppsholmen (city.json, nav.png, terrain.json and .bin, tiles/, lm/, tex/, manifest.json), into
src_assets/innerstad/world/block_<bx>_<bz>/. Steps:

  plan      OSM for the box plus a margin (one Overpass call, cached) -> land, houses, streets, surfaces, trees,
            barriers, the walkable area and the nav; city.json, nav.png, the Blender plan, houses.json (the look per
            house from rules), checks.json
  terrain   Lantmäteriet's 1 m height model through Mapterhorn (CC0, no login), in Gamla stan's datum
  tiles     blender/city_build.py once per 64 m tile with tools/innerstad/region_block.py, in parallel, each tile
            retried on a crash and skipped when already built; gltfpack and the lightmaps per tile; manifest.json
  check     the numbers per tile against Gamla stan's and the targets, reachability, the seam to the owners

Nothing is hand-made: no landmarks, no interiors, no photo textures, no nav passes.
"""
import argparse
import json
import math
import os
import random
import shutil
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import warnings
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
import shapely
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import linemerge, polygonize, unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
# DINO_BLOCK_ROOT: the repository, when this file and region_block.py run as a frozen copy outside it (build_all.py
# freezes the code for a long run, so that an edit in the middle of it does not split the run in two)
ROOT = os.environ.get('DINO_BLOCK_ROOT') or os.path.dirname(os.path.dirname(HERE))
for _p in ('tools/slice', 'tools/pilot', 'tools/terrain', 'blender', 'tools/innerstad'):
    sys.path.insert(0, os.path.join(ROOT, _p))
sys.path.insert(0, HERE)
import world as WD          # noqa: E402  the data track: the frame and the grids (docs/innerstad-data.md)
import osmdata as OD        # noqa: E402  OSM out of the cells on disk
import hojd as HD           # noqa: E402  the height model on the 1 m lattice
import build_level as BL    # noqa: E402  widths, walkers, frame helpers
import build_city as BC     # noqa: E402  passages, nav helpers
import build_region as BR   # noqa: E402  OSM colour names
import city_facades as CF   # noqa: E402  the facade rules (colour science and the per-house switches; no Blender needed)

Image.MAX_IMAGE_PIXELS = None
PV = BL.PV
CELL = BL.CELL
to3 = BL.to3
BLOCK, TILE = WD.BLOCK, WD.BIT      # 1 024 m and 64 m: a block is 16 x 16 bits, a bit is a tile t<i>_<j>
MARGIN = 96.0        # data, nav and houses are worked out this far outside the block, then cut at its edge
OVERLAP = 3.0        # the block's nav reaches this far into a hand-built region's ground at the seam
WORLD = os.path.join(ROOT, 'src_assets', 'innerstad', 'world')
OWNERS = [('gamla_stan', 'web/public/assets/city'), ('skeppsholmen', 'web/public/assets/regions/skeppsholmen')]
OVERPASS = 'https://overpass-api.de/api/interpreter'
UA = 'dinostaden-build/1.0'
BLENDER = os.environ.get('DINO_BLENDER') or '/opt/homebrew/bin/blender'
WALKERS = BL.WALKERS
GS = dict(tiles=112, tris=7_550_000, tri_med=16180, tri_max=357625, calls=5716, call_med=21, call_max=245,
          glb=115.7e6, lm=21.4e6, lm_files=611, blender_med=8.3)       # Gamla stan today (docs/innerstaden.md)
TARGET = dict(tris=60000, calls=12, bytes=500_000)

HIGHWAY_WALK = BC.HIGHWAY_WALK | {'living_street', 'cycleway', 'path', 'track', 'primary', 'trunk', 'tertiary_link',
                                  'secondary_link', 'primary_link', 'trunk_link'}
NO_WAY = {'proposed', 'construction', 'platform', 'corridor', 'elevator', 'bus_guideway', 'raceway'}
CAR = {'motorway': 14.0, 'trunk': 13.0, 'primary': 12.0, 'secondary': 10.0, 'tertiary': 8.0, 'unclassified': 6.5,
       'residential': 6.5, 'living_street': 5.5, 'service': 3.5, 'motorway_link': 5.0, 'trunk_link': 5.0,
       'primary_link': 5.0, 'secondary_link': 5.0, 'tertiary_link': 5.0}
WALKW = {'pedestrian': 6.0, 'footway': 2.4, 'cycleway': 2.5, 'path': 1.8, 'steps': 2.4, 'track': 3.0}
SURF = {'sett': 'setts', 'cobblestone': 'setts', 'unhewn_cobblestone': 'setts', 'paving_stones': 'paving',
        'concrete:plates': 'paving', 'concrete': 'paving', 'asphalt': 'asphalt', 'fine_gravel': 'gravel',
        'gravel': 'gravel', 'compacted': 'gravel', 'unpaved': 'gravel', 'dirt': 'gravel', 'ground': 'gravel',
        'wood': 'planks', 'grass': 'grass'}
GREEN = {'park', 'grass', 'garden', 'village_green', 'meadow', 'recreation_ground', 'cemetery', 'flowerbed'}
GRAVEL_AREA = {'playground', 'dog_park', 'pitch'}
WOODS = {'wood', 'forest', 'scrub'}
SOLID = {'wall', 'retaining_wall', 'fence', 'hedge', 'cliff', 'city_wall'}
OPENING = {'gate', 'entrance', 'lift_gate', 'swing_gate', 'kissing_gate', 'turnstile', 'stile', 'bollard', 'cycle_barrier'}
SKIP_BUILDING = {'roof', 'ship', 'no', 'bridge', 'houseboat'}
SMALL_BUILDING = {'shed', 'garage', 'garages', 'kiosk', 'hut', 'service', 'carport', 'toilets', 'greenhouse', 'bunker'}
CHURCH = {'church', 'cathedral', 'chapel'}
T0 = time.time()
GROUND_INFO = {}        # what surfaces() hands to the rest of the plan step: the carriageways, the slope raster, counts


def log(*a):
    print('[block]', *a, flush=True)


def lap(what):
    log(f'{what} ({time.time() - T0:.1f} s)')


def fnum(v):
    try:
        return float(str(v).replace(',', '.').split()[0])
    except Exception:
        return None


def polys_of(g, min_area=0.0):
    return [p for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Polygon' and p.area > min_area]


def rings_of(p):
    return [[list(c) for c in p.exterior.coords]] + [[list(c) for c in r.coords] for r in p.interiors]


# ================================================================ the block
def block_of(a):
    if a.box:
        x0, z0, x1, z1 = (float(v) for v in a.box.split(','))
        x0, z0 = math.floor(x0 / TILE) * TILE, math.floor(z0 / TILE) * TILE
        x1, z1 = math.ceil(x1 / TILE) * TILE, math.ceil(z1 / TILE) * TILE
        name = a.name or 'prov'
        world = a.out or os.path.join(ROOT, 'blender', 'cache', 'innerstad', 'world')
    else:
        x0, z0, x1, z1 = WD.block_bounds(a.bx, a.bz)
        name = WD.block_id(a.bx, a.bz)
        world = a.out or WORLD
    cache = os.path.join(ROOT, 'blender', 'cache', 'regions', name)
    return dict(name=name, bx=a.bx, bz=a.bz, x0=x0, z0=z0, x1=x1, z1=z1,
                sq=box(x0, -z1, x1, -z0), zone=box(x0 - MARGIN, -z1 - MARGIN, x1 + MARGIN, -z0 + MARGIN),
                assets=os.path.join(world, name), cache=cache, plan=os.path.join(cache, 'city_plan.json'),
                plan_png=os.path.join(cache, 'city_plan.png'), checks=os.path.join(cache, 'checks.json'),
                tiles_cache=os.path.join(cache, 'tiles'), src=os.path.join(cache, 'src'),
                osm=os.path.join(ROOT, 'blender', 'cache', 'innerstad', 'osm', name + '.osm'))


def region_env(B, light='ground'):
    """The environment that points tools/slice/ and blender/ at the block (tools/slice/regions.py)."""
    return dict(DINO_REGION=B['name'], DINO_REGION_ASSETS=B['assets'], DINO_REGION_SRC=B['src'],
                DINO_REGION_MODULE=os.path.join(HERE, 'region_block.py'), DINO_BLOCK_LIGHT='full' if light == 'full' else 'ground')


# ================================================================ OSM
def fetch_osm(B, force=False):
    """Everything in the box plus the margin, ways whole: one Overpass call, cached on disk."""
    if os.path.exists(B['osm']) and not force:
        return
    os.makedirs(os.path.dirname(B['osm']), exist_ok=True)
    x0, y0, x1, y1 = B['zone'].bounds
    s, w = PV.xy2ll(x0, y0)
    n, e = PV.xy2ll(x1, y1)
    bb = f'{s:.6f},{w:.6f},{n:.6f},{e:.6f}'
    q = f'[out:xml][timeout:180];(way({bb});node(w);node({bb});relation({bb}););out body;'
    req = urllib.request.Request(OVERPASS, data=urllib.parse.urlencode({'data': q}).encode(), headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=240) as r, open(B['osm'] + '.part', 'wb') as f:
        f.write(r.read())
    os.replace(B['osm'] + '.part', B['osm'])
    lap(f"OSM fetched, {os.path.getsize(B['osm']) // 1024} kB")


def get_osm(B, a):
    """The OSM of the zone as one XML file in the cache: out of the data track's cells (src_assets/innerstad/osm/cells)
    when they cover the zone, else one Overpass call. Returns (path, where it came from, osm_base or None)."""
    x0, y0, x1, y1 = B['zone'].bounds
    box_ = (x0, -y1, x1, -y0)
    have = all(os.path.exists(OD.cell_path(*c)) for c in WD.blocks_in(*box_))
    src = a.osm if a.osm != 'auto' else ('shared' if have else 'overpass')
    if src == 'shared':
        if not have:
            raise SystemExit('the data track has not fetched every cell of the zone: ' + str(WD.blocks_in(*box_)))
        path = B['osm'][:-4] + '.shared.osm'
        if not os.path.exists(path) or a.fetch:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            D = OD.load_box(*box_)
            OD.write_xml(D, path, WD.bbox_ll(*box_))
            json.dump(dict(cells=[list(c) for c in D.cells], osm_base=sorted(D.osm_base)), open(path + '.json', 'w'))
        meta = json.load(open(path + '.json'))
        return path, 'src_assets/innerstad/osm/cells ' + ' '.join(f'({c[0]},{c[1]})' for c in meta['cells']), ', '.join(meta['osm_base'])
    fetch_osm(B, a.fetch)
    return B['osm'], 'Overpass (egen hämtning)', None


def load_osm(path):
    root = ET.parse(path).getroot()
    nodes, nodes_ll, ntags = {}, {}, {}
    for n in root.iter('node'):
        lat, lon = float(n.get('lat')), float(n.get('lon'))
        nodes[n.get('id')] = PV.ll2xy(lat, lon)
        nodes_ll[n.get('id')] = (lon, lat)
        tg = {t.get('k'): t.get('v') for t in n.iter('tag')}
        if tg:
            ntags[n.get('id')] = tg
    allw = {}
    for w in root.iter('way'):
        allw[w.get('id')] = dict(tags={t.get('k'): t.get('v') for t in w.iter('tag')}, nodes=[nd.get('ref') for nd in w.iter('nd')])
    rels = [dict(id=r.get('id'), tags={t.get('k'): t.get('v') for t in r.iter('tag')},
                 members=[(m.get('type'), m.get('ref'), m.get('role')) for m in r.iter('member')]) for r in root.iter('relation')]
    base = root.find('meta')
    return nodes, nodes_ll, ntags, allw, rels, (base.get('osm_base') if base is not None else None)


def way_pts(nodes, w):
    ns = w['nodes']
    if len(ns) < 2 or any(k not in nodes for k in ns):
        return None
    return [nodes[k] for k in ns]


def is_closed(w):
    return len(w['nodes']) > 3 and w['nodes'][0] == w['nodes'][-1]


def inland_water(tg):
    """A fountain's basin, a pond, a pool: water that stands on the ground, not the sea. It is not cut out of the land
    (the sea's surface lies at 0 and a basin on Sergels torg became a pit down to it); it is built as paved ground
    inside its own rim, an empty basin, until something draws water in it."""
    return tg.get('water') in ('fountain', 'basin', 'reflecting_pool', 'pond', 'pool') or tg.get('amenity') == 'fountain' \
        or tg.get('leisure') == 'swimming_pool'


def underground(tg):
    return (tg.get('tunnel') not in (None, 'no', 'building_passage')) or tg.get('indoor') == 'yes' or \
        (fnum(tg.get('layer')) or 0) < 0 or (fnum(tg.get('level')) or 0) < 0 or tg.get('location') == 'underground' or \
        tg.get('covered') == 'yes'


def road_width(tg):
    w = fnum(tg.get('width'))
    if w and 1.2 <= w <= 40:
        return w
    hw = tg.get('highway')
    lanes = fnum(tg.get('lanes'))
    if lanes and hw in CAR:
        return max(3.2, lanes * 3.2 + 0.6)
    return CAR.get(hw) or WALKW.get(hw, 2.4)


def write_pilot_src(B, nodes_ll, ntags, allw, houses, parts):
    """What blender/pilot_gamla_stan.py load_osm reads: the buildings as geojson, and a slim OSM file with the named
    streets and the tagged nodes it looks at (shops, entrances, benches)."""
    os.makedirs(B['src'], exist_ok=True)
    feats = []
    for o in houses + parts:
        feats.append(dict(type='Feature', properties=dict(o['tags'], id=str(o['id'])),
                          geometry=dict(type='Polygon', coordinates=[[list(PV.xy2ll(x, y))[::-1] for x, y in o['poly'].exterior.coords]])))
    json.dump(dict(type='FeatureCollection', features=feats), open(os.path.join(B['src'], 'osm_buildings.geojson'), 'w'), ensure_ascii=False)
    root = ET.Element('osm', version='0.6')
    keep, ways = set(), []
    for wid, w in allw.items():
        tg = w['tags']
        if 'highway' in tg and tg.get('name') and all(k in nodes_ll for k in w['nodes']):
            ways.append((wid, w))
            keep |= set(w['nodes'])
    for k, tg in ntags.items():
        if 'entrance' in tg or tg.get('amenity') == 'bench' or (tg.get('name') and (tg.get('shop') or tg.get('amenity') or tg.get('craft') or tg.get('tourism') == 'hotel')):
            keep.add(k)
    for k in sorted(keep):
        lon, lat = nodes_ll[k]
        e = ET.SubElement(root, 'node', id=k, lat=f'{lat:.7f}', lon=f'{lon:.7f}')
        for a, b in ntags.get(k, {}).items():
            ET.SubElement(e, 'tag', k=a, v=b)
    for wid, w in ways:
        e = ET.SubElement(root, 'way', id=wid)
        for k in w['nodes']:
            ET.SubElement(e, 'nd', ref=k)
        for a, b in w['tags'].items():
            ET.SubElement(e, 'tag', k=a, v=b)
    ET.ElementTree(root).write(os.path.join(B['src'], 'osm_raw.osm'), encoding='utf-8', xml_declaration=True)


# ================================================================ land and water
def owners():
    """The hand-built regions' ground: the outer ring of their walkable area (pilot frame)."""
    out = []
    for name, rel in OWNERS:
        p = os.path.join(ROOT, rel, 'city.json')
        if os.path.exists(p):
            ring = [(x, -z) for x, z in json.load(open(p))['walkable'][0]]
            out.append(dict(name=name, dir=os.path.join(ROOT, rel), geom=Polygon(ring).buffer(0)))
    return out


def data_water(zone):
    """The data track's solved water (osm/derived/water.json, game frame) in the pilot frame, cut to the zone: the large
    polygons only (a lake, the sea, a canal; not a pond or a basin). None when the file is not there."""
    p = os.path.join(ROOT, 'src_assets', 'innerstad', 'osm', 'derived', 'water.json')
    if not os.path.exists(p):
        return None
    out = []
    for rings in json.load(open(p))['polygons']:
        g = Polygon([(x, -z) for x, z in rings[0]], [[(x, -z) for x, z in r] for r in rings[1:]])
        g = g if g.is_valid else g.buffer(0)
        if g.area >= 20000.0 and g.intersects(zone):
            out.append(g.intersection(zone))
    return unary_union(out) if out else Polygon()


def land_of(B, nodes, allw, rels, house_pts, road_pts):
    """The zone cut by every shore line into faces, each face land or water. The coastline's direction decides where
    it can (OSM: land on the left); elsewhere a face with houses or streets in it is land."""
    zone = B['zone']
    rel_ways = set()
    for r in rels:
        if r['tags'].get('natural') == 'water' or r['tags'].get('waterway') in ('riverbank', 'dock'):
            rel_ways |= {ref for typ, ref, role in r['members'] if typ == 'way'}
    coast, shore, water, decks, piers, islets = [], [], [], [], [], []
    for wid, w in allw.items():
        pts = way_pts(nodes, w)
        if not pts:
            continue
        tg = w['tags']
        if tg.get('place') in ('island', 'islet') and is_closed(w):
            islets.append(Polygon(pts).buffer(0))      # an island drawn as its own outline is land, whatever the faces say
        if tg.get('natural') == 'coastline':
            coast.append(LineString(pts))
        elif wid in rel_ways:
            shore.append(LineString(pts))
        elif (tg.get('natural') == 'water' or tg.get('waterway') in ('riverbank', 'dock')) and is_closed(w) and not inland_water(tg):
            water.append(Polygon(pts).buffer(0))
        if tg.get('man_made') == 'bridge' and is_closed(w):
            decks.append(Polygon(pts).buffer(0))
        elif tg.get('man_made') == 'pier':
            g = Polygon(pts).buffer(0) if is_closed(w) else LineString(pts).buffer((fnum(tg.get('width')) or 2.4) / 2, cap_style='flat')
            decks.append(g)
            piers.append(g)
        elif tg.get('highway') and tg.get('highway') not in NO_WAY and tg.get('bridge') not in (None, 'no') and not underground(tg):
            decks.append(LineString(pts).buffer(road_width(tg) / 2 + 0.3, cap_style='flat'))
    lines = [ln.intersection(zone) for ln in coast + shore]
    faces = list(polygonize(unary_union([ln for ln in lines if not ln.is_empty] + [zone.boundary])))
    tree = STRtree(faces)
    votes = np.zeros((len(faces), 2), int)

    def face_at(p):
        idx = tree.query(Point(p), predicate='within')
        return int(idx[0]) if len(idx) else None
    for ln in coast:
        for s in np.arange(2.0, ln.length - 0.6, 12.0):
            p, q = np.array(ln.interpolate(s).coords[0]), np.array(ln.interpolate(s + 0.5).coords[0])
            t = BL.unit(q - p)
            nl = np.array([-t[1], t[0]])
            for side, col in ((1.5, 0), (-1.5, 1)):
                f = face_at(p + nl * side)
                if f is not None:
                    votes[f, col] += 1
    nb, nr = np.zeros(len(faces), int), np.zeros(len(faces), int)
    for arr, cnt in ((house_pts, nb), (road_pts, nr)):
        if len(arr):
            _, ti = tree.query(shapely.points(np.asarray(arr)), predicate='within')
            np.add.at(cnt, ti, 1)
    # A lake's shore comes from a half-fetched multipolygon and can be open: in block (-1, 0) the south of Riddarholmen
    # and all of Riddarfjärden were one face (384 072 m2, four houses), built as a lawn one can walk on. Where no
    # coastline decides and the face counts as land, the data track's water is taken out of it. It never makes land.
    DW = data_water(zone)
    is_land, rep, parts = [], [], []
    for k, f in enumerate(faces):
        piece = f
        if votes[k].sum() >= 3:
            land = votes[k, 0] > votes[k, 1]
            why = 'kustlinjens riktning'
        else:
            land = nb[k] >= 1 or nr[k] >= 10
            why = 'hus eller gator i ytan'
            if land and DW is not None and not DW.is_empty:
                piece = f.difference(DW).buffer(-1.0, join_style=2).buffer(1.0, join_style=2)
                land = piece.area >= 50.0
                why = 'hus eller gator i ytan, minus dataspårets vatten'
        is_land.append(bool(land))
        parts.append(piece)
        rep.append(dict(m2=round(f.area), land=bool(land), land_m2=round(piece.area) if land else 0, why=why,
                        coast_votes=[int(votes[k, 0]), int(votes[k, 1])], houses=int(nb[k]), road_nodes=int(nr[k])))
    land = unary_union([g for g, ok in zip(parts, is_land) if ok]) if any(is_land) else Polygon()
    if islets:
        # the south half of Riddarholmen lay in one face with Riddarfjärden, and the data track's water covers it too
        # (its island ring is cut at the cell border); OSM has the islet as a closed way of its own
        isl = unary_union(islets).intersection(zone)
        rep.append(dict(m2=round(isl.area), land=True, land_m2=round(isl.difference(land).area), why='place=island eller islet, egen kontur',
                        coast_votes=[0, 0], houses=0, road_nodes=0))
        land = unary_union([land, isl])
    if water:
        land = land.difference(unary_union(water))
    tot = (unary_union([land] + decks) if decks else land).intersection(zone)      # a deck may run on past the zone
    tot = unary_union([p for p in polys_of(tot) if p.intersects(land)])
    return tot, land, unary_union(piers) if piers else Polygon(), sorted(rep, key=lambda r: -r['m2'])


# ================================================================ houses
def load_buildings(nodes, allw, rels, zone):
    """Every building and building:part in the zone (ways and multipolygon relations' outer rings), as
    tools/slice/build_region.py load_buildings. Roofs, ships and what lies underground are no houses."""
    outlines, parts = [], []

    def add(oid, tags, poly):
        if not poly.is_valid:
            poly = poly.buffer(0)
        if poly.geom_type == 'MultiPolygon':
            poly = max(poly.geoms, key=lambda g: g.area)
        if poly.is_empty or poly.geom_type != 'Polygon' or poly.area < 4 or not zone.contains(poly.representative_point()):
            return
        rec = dict(id=int(oid), tags=dict(tags, id=str(oid)), poly=orient(Polygon(poly.exterior.coords), 1.0))
        (parts if 'building:part' in tags else outlines).append(rec)

    def wanted(tg):
        if 'building' not in tg and 'building:part' not in tg:
            return False
        return tg.get('building') not in SKIP_BUILDING and tg.get('building:part') != 'no' and not underground(tg)
    for wid, w in allw.items():
        if wanted(w['tags']) and is_closed(w):
            pts = way_pts(nodes, w)
            if pts:
                add(wid, w['tags'], Polygon(pts))
    for rel in rels:
        if not wanted(rel['tags']):
            continue
        lines = []
        for typ, ref, role in rel['members']:
            if typ == 'way' and role in ('outer', '') and ref in allw:
                pts = way_pts(nodes, allw[ref])
                if pts:
                    lines.append(LineString(pts))
        if not lines:
            continue
        u = unary_union(lines)
        for k, pg in enumerate(sorted(polygonize(linemerge(u) if u.geom_type == 'MultiLineString' else u), key=lambda g: -g.area)[:7]):
            add(-(16 * int(rel['id']) + k), rel['tags'], pg)
    return outlines, parts


# ---------------------------------------------------------------- the kind of house, by rule
# Streets on Södermalm where low wooden houses stand (general knowledge of the city, not read from data and not
# checked house by house): a house of at most two floors and 350 m2 by one of them is built as a wooden house.
WOOD_STREETS = {'Fjällgatan', 'Stigbergsgatan', 'Mäster Mikaels gata', 'Lotsgatan', 'Sågargatan', 'Mäster Pers gränd',
                'Bergsprängargränd', 'Bastugatan', 'Yttersta Tvärgränd', 'Ludvigsbergsgatan', 'Kvastmakarbacken',
                'Gaveliusgatan', 'Nytorget', 'Fiskargatan', 'Roddargatan'}
MODERN_USE = {'office', 'commercial', 'retail', 'hospital', 'university', 'civic', 'public', 'transportation',
              'train_station', 'parking', 'industrial', 'warehouse', 'hotel'}
OUTBUILDING = SMALL_BUILDING | {'allotment_house', 'boat', 'tomb', 'elevator'}
# kind -> (ground floor m, upper floor m): the eave where OSM gives the floors and not the height
KIND_FLOORS = {'stone': (4.2, 3.35), 'classic20': (3.6, 3.0), 'funkis': (3.2, 2.85), 'modern': (3.6, 2.9), 'wood': (2.9, 2.6)}
# the plaster where OSM gives no colour (sRGB), in the family of Gamla stan's rule; stone, old and default keep that rule
KIND_TINTS = {
    'classic20': [(0.80, 0.62, 0.36), (0.72, 0.45, 0.33), (0.62, 0.63, 0.52), (0.86, 0.76, 0.52), (0.78, 0.69, 0.55), (0.62, 0.33, 0.27), (0.74, 0.55, 0.38)],
    'funkis': [(0.90, 0.88, 0.80), (0.90, 0.83, 0.62), (0.80, 0.80, 0.77), (0.78, 0.83, 0.72), (0.88, 0.78, 0.70), (0.86, 0.74, 0.52), (0.84, 0.84, 0.80)],
    'modern': [(0.66, 0.65, 0.62), (0.45, 0.33, 0.27), (0.70, 0.58, 0.36), (0.86, 0.86, 0.84), (0.55, 0.60, 0.64), (0.40, 0.41, 0.42), (0.60, 0.42, 0.30)],
    'wood': [(0.52, 0.17, 0.13)] * 4 + [(0.82, 0.65, 0.32)] * 2 + [(0.80, 0.78, 0.72)],
    'church': [(0.90, 0.86, 0.74), (0.86, 0.80, 0.66), (0.82, 0.80, 0.76)],
}


def house_kinds(houses, measured, hint=None):
    """{house id: kind} chosen by rule from what the data gives, the same answer every time for the same data. In
    order: what OSM says outright (church, outbuilding, wood, a start_date), then the street (wooden houses), then
    the house's own shape: its floors, how much of its outline is party wall, how deep it is (the depth of the
    rectangle with the same area and outline). Each answer carries the rule that gave it."""
    import re
    polys = [o['poly'] for o in houses]
    tree = STRtree(polys) if polys else None
    named = [m_ for m_ in (measured or []) if m_.get('name')]
    st_tree = STRtree([m_['line'] for m_ in named]) if named else None
    out = {}
    for k, o in enumerate(houses):
        tg, p = o['tags'], o['poly']
        A, Pm = p.area, p.length
        lv, h = fnum(tg.get('building:levels')), fnum(tg.get('height'))
        if not lv and h:
            lv = max(1, round((h - 1.0) / 3.1))
        lv = lv or (hint or {}).get(o['id'], 0)       # hint: the floors that the plan's eave stands for, where OSM has neither
        depth = (Pm / 2 - math.sqrt(max(0.0, (Pm / 2) ** 2 - 4 * A))) / 2
        length = A / max(depth, 0.1)
        touch = sum(p.exterior.intersection(polys[j].buffer(0.4)).length for j in tree.query(p.buffer(0.5)) if j != k)
        party = touch / max(p.exterior.length, 1e-6)
        b = tg.get('building')
        ym = re.search(r'(1[0-9]{3}|20[0-9]{2})', tg.get('start_date') or '')
        yr = int(ym.group(1)) if ym else None
        near = None
        if st_tree is not None:
            j = int(st_tree.nearest(p))
            if named[j]['line'].distance(p) < 25:
                near = named[j]['name']
        if b in CHURCH or (tg.get('amenity') == 'place_of_worship' and tg.get('religion', 'christian') == 'christian' and b not in ('mosque', 'synagogue')):
            kind, src = 'church', 'osm: building eller amenity'
        elif b in OUTBUILDING or A < 40:
            kind, src = 'small', 'osm: building' if b in OUTBUILDING else 'regel: under 40 m2'
        elif (tg.get('building:material') or '').lower() == 'wood':
            kind, src = 'wood', 'osm: building:material'
        elif yr:
            kind = 'old' if yr < 1870 else 'stone' if yr <= 1915 else 'classic20' if yr <= 1932 else 'funkis' if yr <= 1959 else 'modern'
            src = 'osm: start_date'
        elif near in WOOD_STREETS and 1 <= lv <= 2 and A <= 350:
            kind, src = 'wood', 'regel: lågt hus vid trähusgata'
        elif tg.get('roof:shape') == 'flat' or lv >= 8 or (b in MODERN_USE and (lv >= 7 or A >= 1500)):
            kind, src = 'modern', 'regel: platt tak, åtta våningar eller stort kontorshus'
        elif party < 0.05 and 3 <= lv <= 5 and depth <= 12.5 and length >= 2.5 * depth:
            kind, src = 'funkis', 'regel: fristående lamell'
        elif party < 0.05 and 6 <= lv <= 7 and A < 700:
            kind, src = 'funkis', 'regel: fristående punkthus'
        elif party >= 0.1 and lv >= 3:
            kind, src = ('classic20', 'regel: sammanbyggt, husdjup högst 11 m') if depth <= 11.0 and lv <= 5 else ('stone', 'regel: sammanbyggt i kvarter')
        elif 1 <= lv <= 2:
            kind, src = 'old', 'regel: lågt hus'
        else:
            kind, src = 'default', 'ingen regel'
        tints = KIND_TINTS.get(kind)
        tint = list(tints[int(CF.hval('tint', o['id']) * len(tints)) % len(tints)]) if tints and not BR.colour_of(tg.get('building:colour')) else None
        out[o['id']] = dict(name=kind, source=src, tint=tint, party=round(party, 2), depth_m=round(depth, 1), floors=int(lv) or None, year=yr, street=near)
    return out


def house_rules(B, houses, ntags, nodes, measured=None):
    """houses.json for blender/city_facades.py: per house the eave, the floors, the window spacing, the colour and
    the roof, from OSM where it says and from rules where it does not (each value carries its source)."""
    cent = np.array([o['poly'].centroid.coords[0] for o in houses]) if houses else np.zeros((0, 2))
    kinds = house_kinds(houses, measured)
    eave, src = {}, {}
    for o in houses:
        tg = o['tags']
        h, rh, lv = fnum(tg.get('height')), fnum(tg.get('roof:height')), fnum(tg.get('building:levels'))
        flat = tg.get('roof:shape') == 'flat'
        if h and h > 2.0:
            eave[o['id']] = h if flat and rh is None else h - rh if rh is not None else max(h - 4.5, 0.6 * h)
            src[o['id']] = 'osm:height'
        elif lv and lv >= 1:
            gf_, fh_ = KIND_FLOORS.get(kinds[o['id']]['name'], (3.9, 3.1))
            eave[o['id']] = gf_ + (lv - 1) * fh_
            src[o['id']] = 'osm:levels'
    known = np.array([o['id'] in eave for o in houses], bool)
    for k, o in enumerate(houses):
        if o['id'] in eave:
            continue
        tg = o['tags']
        if tg.get('building') in SMALL_BUILDING or o['poly'].area < 40:
            eave[o['id']], src[o['id']] = 3.0, 'regel:litet hus'
            continue
        d = np.hypot(cent[:, 0] - cent[k, 0], cent[:, 1] - cent[k, 1])
        near = [eave[houses[i]['id']] for i in np.nonzero(known & (d < 40.0))[0] if houses[i]['poly'].area >= 40]
        if near:
            eave[o['id']], src[o['id']] = float(np.median(near)), 'grannar'
        else:
            # no floors, no height and no neighbour with either: a small house alone is low (a villa on Djurgården stood
            # five floors high in a field), a large one keeps the city's five floors
            a_ = o['poly'].area
            eave[o['id']], src[o['id']] = (6.2 if a_ < 250 else 9.3 if a_ < 600 else 3.9 + 4 * 3.1), 'regel'
    # a second time, now with floors for the houses that OSM gives neither floors nor height (their eave is their neighbours')
    kinds = house_kinds(houses, measured, {o['id']: max(1, int(round((eave[o['id']] - 0.9) / 3.1))) for o in houses})
    shops = [nodes[k] for k, tg in ntags.items() if k in nodes and tg.get('name') and (tg.get('shop') or tg.get('amenity') in ('cafe', 'restaurant', 'bar', 'pub', 'fast_food', 'bank', 'pharmacy'))]
    stree = STRtree([Point(p) for p in shops]) if shops else None
    H = []
    for o in houses:
        tg = o['tags']
        lv = fnum(tg.get('building:levels'))
        col = BR.colour_of(tg.get('building:colour'))
        n_shops = len(stree.query(o['poly'].buffer(1.5), predicate='intersects')) if stree is not None else 0
        H.append(dict(
            id=o['id'], osm=('way/%d' % o['id']) if o['id'] > 0 else 'relation/%d' % ((-o['id']) // 16),
            osm_tags={k: v for k, v in tg.items() if k in ('building', 'start_date', 'name', 'building:material', 'building:colour', 'roof:shape', 'roof:colour')},
            monumental=tg.get('building') in CHURCH, kind=kinds[o['id']],
            eave=dict(m=round(eave[o['id']], 2), source=src[o['id']]),
            levels=dict(n=int(lv), source='osm') if lv and lv >= 1 and src[o['id']].startswith('osm') else dict(n=None, source='regel'),
            window_axes=dict(period_m=round(2.1 + 0.7 * CF.hval('axes', o['id']), 2), source='regel'),
            colour=dict(hex='#%02X%02X%02X' % tuple(int(round(c * 255)) for c in col), source='osm') if col else {},
            roof=dict(shape=tg.get('roof:shape'), colour=tg.get('roof:colour'), material=tg.get('roof:material'), levels=fnum(tg.get('roof:levels'))),
            dormers=dict(present=bool((fnum(tg.get('roof:levels')) or 0) >= 1), source='osm roof:levels' if tg.get('roof:levels') else 'regel'),
            shops=[dict(source='osm')] * n_shops, lamps=[], detections={}))
    return H


# ================================================================ the plan
MIN_LAND = 300.0       # m2: a piece of land smaller than this is not built
MIN_WALK = 100.0       # m2: a piece's walkable area smaller than this is not kept in the nav


def step_plan(B, a):
    osm_path, osm_src, base_ = get_osm(B, a)
    os.makedirs(B['assets'], exist_ok=True)
    os.makedirs(B['cache'], exist_ok=True)
    nodes, nodes_ll, ntags, allw, rels, osm_base = load_osm(osm_path)
    osm_base = osm_base or base_
    log('OSM from', osm_src)
    zone, sq = B['zone'], B['sq']
    ways = {k: w for k, w in allw.items() if 'highway' in w['tags'] and w['tags']['highway'] not in NO_WAY}
    lap(f'OSM {len(nodes)} nodes, {len(allw)} ways, {len(rels)} relations (osm_base {osm_base})')

    own = owners()
    own_u = unary_union([o['geom'] for o in own]) if own else Polygon()
    outlines, parts = load_buildings(nodes, allw, rels, zone)
    road_pts = [nodes[k] for w in ways.values() if w['tags'].get('bridge') in (None, 'no') and not underground(w['tags'])
                for k in w['nodes'] if k in nodes]
    tot, land_raw, piers, faces = land_of(B, nodes, allw, rels, [o['poly'].representative_point().coords[0] for o in outlines], road_pts)
    deck_all = tot.difference(land_raw)          # bridge decks and piers over water: the height model has no ground there
    mine = tot.difference(own_u).buffer(-0.6, join_style='mitre').buffer(0.6, join_style='mitre')
    pieces = sorted(polys_of(mine, MIN_LAND), key=lambda g: -g.area)
    pieces = [g for g in pieces if g.intersects(sq)]
    if not pieces:
        raise SystemExit('no land in the block outside the hand-built regions')
    # Every piece of land in the block is built (Stockholm is islands): an island, an islet, a headland, the half of an
    # island that a block edge cuts. Pieces under MIN_LAND are left out. Two pieces that a bridge joins are one piece
    # already: land_of adds the decks (man_made=bridge areas and the highway bridges as strips) to the land.
    land = unary_union(pieces)
    seams = []
    for o in own:
        strip = land.buffer(OVERLAP).intersection(o['geom'])
        if strip.area > 1.0:
            seams.append(dict(owner=o['name'], geom=strip))
    nav_land = unary_union([land] + [s['geom'] for s in seams])
    lap(f'land {land.area:.0f} m2 in the zone ({land.intersection(sq).area:.0f} m2 in the block) in {len(pieces)} pieces, in the block: '
        f'{[round(g.intersection(sq).area) for g in pieces][:12]} m2; owners {[o["name"] for o in own]}, seams ' +
        str([(s['owner'], round(s['geom'].area)) for s in seams]))
    for f in faces[:8]:
        log('  face', json.dumps(f, ensure_ascii=False))

    # ---- houses: the ones on the block's land; a house belongs to the block its representative point lies in
    near_land = nav_land.buffer(2.0)
    shapely.prepare(near_land)
    shapely.prepare(own_u)
    houses = []
    for o in outlines:
        rp = o['poly'].representative_point()
        if own_u.contains(rp) or not near_land.contains(rp):
            continue
        o['mine'] = bool(B['x0'] <= rp.x < B['x1'] and B['z0'] <= -rp.y < B['z1'])
        houses.append(o)
    parts = [p for p in parts if near_land.contains(p['poly'].representative_point()) and not own_u.contains(p['poly'].representative_point())]
    osm = (houses, parts, nodes, ntags, ways)
    pas = BC.passages(osm, zone)
    cut = unary_union([p['poly'] for p in pas]) if pas else Polygon()
    carved, foot = {}, {}
    for o in houses:
        p = o['poly']
        if not cut.is_empty and p.intersects(cut) and p.intersection(cut).area > 0.5:
            carved[o['id']] = foot[o['id']] = p.difference(cut)
        else:
            foot[o['id']] = p
    gaps = BC.open_gaps(osm, houses, parts, foot)
    n_mine = sum(o['mine'] for o in houses)
    tagd = lambda k: sum(1 for o in houses if o['mine'] and k in o['tags'])
    lap(f'{len(houses)} houses in the zone, {n_mine} the block\'s own (levels {tagd("building:levels")}, height {tagd("height")}, '
        f'colour {tagd("building:colour")}, roof shape {tagd("roof:shape")}), {len(parts)} parts, {len(pas)} passages, {len(gaps)} open stretches')

    # ---- walkable: the land minus the footprints; the largest piece
    U = unary_union(list(foot.values()))
    closed = U.buffer(BL.CLOSE_GAP, join_style='mitre', mitre_limit=3).buffer(-BL.CLOSE_GAP, join_style='mitre', mitre_limit=3)
    blocks = unary_union([U, closed]).difference(cut)
    free = nav_land.difference(blocks)
    fp = sorted(polys_of(free), key=lambda g: -g.area)
    # one walkable piece per piece of land: its largest (what is left are courtyards no street reaches)
    land_ps = polys_of(nav_land)
    keep, seen = [], set()
    for g in fp:
        rp_ = g.representative_point()
        k = next((i for i, lp_ in enumerate(land_ps) if lp_.contains(rp_)), None)
        if k is not None and k not in seen and (not keep or g.area >= MIN_WALK):
            seen.add(k)
            keep.append(g)
    dropped = [g for g in fp if not any(g is h for h in keep)]
    play = unary_union([g.simplify(0.01, preserve_topology=True) for g in keep])
    lap(f'walkable {play.area:.0f} m2 in {len(keep)} pieces {[round(g.area) for g in keep][:12]}; {len(dropped)} pieces no street reaches '
        f'({sum(g.area for g in dropped):.0f} m2, courtyards)')

    # ---- barriers (OSM walls, fences, hedges, cliffs), opened at gates and where a way crosses them
    blines = []
    for wid, w in allw.items():
        tg = w['tags']
        kind = tg.get('barrier') or ('cliff' if tg.get('natural') == 'cliff' else None)
        pts = way_pts(nodes, w)
        if kind in SOLID | {'guard_rail'} and pts and not underground(tg):
            blines.append(dict(kind=kind, line=LineString(pts), h=fnum(tg.get('height'))))
    openings = [Point(nodes[k]).buffer(1.3) for k, tg in ntags.items() if k in nodes and tg.get('barrier') in OPENING]
    if blines:
        btree = STRtree([b['line'] for b in blines])
        for wid, w in ways.items():
            pts = way_pts(nodes, w)
            if not pts or underground(w['tags']):
                continue
            ln = LineString(pts)
            for i in btree.query(ln, predicate='intersects'):
                x = ln.intersection(blines[int(i)]['line'])
                for g in (x.geoms if hasattr(x, 'geoms') else [x]):
                    openings.append(g.buffer(max(1.3, road_width(w['tags']) / 2 + 0.4)))
    open_u = unary_union(openings) if openings else Polygon()
    barriers = []
    for b in blines:
        ln = b['line'].difference(open_u).intersection(play.buffer(0.5))
        for g in (ln.geoms if hasattr(ln, 'geoms') else [ln]):
            if g.geom_type == 'LineString' and g.length > 0.4:
                barriers.append(dict(kind=b['kind'], line=g, h=b['h']))
    solid = [b for b in barriers if b['kind'] in SOLID]
    barrier_geom = unary_union([b['line'].buffer(0.15, cap_style='flat') for b in solid]) if solid else Polygon()
    lap(f'{len(barriers)} barrier runs ({sum(b["line"].length for b in barriers):.0f} m), {len(openings)} openings')

    # ---- roads and surfaces
    surf, road_u = surfaces(B, nodes, allw, land, U, piers, barriers, deck_all)
    car_m2 = write_kerb(B, GROUND_INFO['car_u'])
    lap('ground: ' + ', '.join(f'{k} {sum(p.area for p in v):.0f} m2' for k, v in surf.items()))

    # ---- trees: OSM's own, its tree rows, and parks and woods filled (invented positions there)
    trees = plant_trees(nodes, ntags, allw, land, U, road_u, random.Random(5))
    trunks = unary_union([Point(t['p']).buffer(0.35 if t['h'] < 12 else 0.45, 8) for t in trees]) if trees else Polygon()
    lap(f'{len(trees)} trees: ' + str({k: sum(t['src'] == k for t in trees) for k in ('osm', 'osm_row', 'wood', 'park')}))

    # ---- nav over the zone, cut at the block's edge afterwards
    zx0, zy0, zx1, zy1 = zone.bounds
    G = dict(x0=zx0, z0=-zy1, W=int(round((zx1 - zx0) / CELL)), H=int(round((zy1 - zy0) / CELL)))
    x0, z0, W, H = G['x0'], G['z0'], G['W'], G['H']
    nav_geom = play.difference(unary_union([barrier_geom, trunks]))
    clear, _ = BC.clearance(nav_geom, G)
    masks = {k: clear >= rad for k, (bit, rad) in WALKERS.items()}
    rr = BL.TREX_MIN_WIDTH / 2
    kk = int(math.ceil(rr / CELL))
    yy, xx = np.mgrid[-kk:kk + 1, -kk:kk + 1]
    masks['trex'] &= ndimage.binary_dilation(clear >= rr, structure=(xx ** 2 + yy ** 2) * CELL ** 2 <= rr ** 2)
    lab = BC.label4(masks['hero'])
    cnt = np.bincount(lab.ravel())
    cnt[0] = 0
    keep_l = {int(np.argmax(cnt))}
    for pg in polys_of(play):             # an island's nav is its own piece: kept, not closed as cut off
        c_ = np.bincount(lab[BC.mask_of(pg, G)], minlength=len(cnt))
        c_[0] = 0
        if c_.max() * CELL * CELL >= MIN_WALK:
            keep_l.add(int(np.argmax(c_)))
    hero_main = np.isin(lab, sorted(keep_l))
    lost = float((masks['hero'] & ~hero_main).sum() * CELL * CELL)
    for k in masks:
        masks[k] &= hero_main
    for k in ('trex', 'trike'):
        l2 = BC.label4(masks[k])
        if l2.max():
            c2 = np.bincount(l2.ravel())
            c2[0] = 0
            masks[k] = (c2 >= 0.02 * c2.sum())[l2]
    i0, j0 = int(round((B['z0'] - z0) / CELL)), int(round((B['x0'] - x0) / CELL))
    bh, bw = int(round((B['z1'] - B['z0']) / CELL)), int(round((B['x1'] - B['x0']) / CELL))
    in_box = np.zeros((H, W), bool)
    in_box[i0:i0 + bh, j0:j0 + bw] = True
    nav = np.zeros((H, W), np.uint8)
    for k, (bit, rad) in WALKERS.items():
        nav |= np.where(masks[k], bit, 0).astype(np.uint8)
    nav_out = nav[i0:i0 + bh, j0:j0 + bw]
    lap(f'nav {bw} x {bh} cells in the block; hero area in the block {float((masks["hero"] & in_box).sum()) * CELL * CELL:.0f} m2, '
        f'{lost:.0f} m2 of walkable cells in the zone cut off from the main piece and closed')

    # ---- the start and the life: where the block takes over from an owner, else the middle of the block
    rng = random.Random(53)
    cb_ = np.bincount(lab[masks['hero'] & in_box], minlength=len(cnt))
    cb_[0] = 0
    start_piece = lab == int(np.argmax(cb_))          # the largest piece inside the block: the start, the dinosaurs, the people
    ok = masks['hero'] & start_piece & in_box & (clear >= 1.2)
    if seams:
        sg = max(seams, key=lambda s: s['geom'].area)['geom']
        target = np.array(sg.centroid.coords[0])
        ok &= ~BC.mask_of(sg.buffer(8.0), G)
    else:
        target = np.array(sq.centroid.coords[0])
    ii, jj = np.nonzero(ok)
    if not len(ii):
        raise SystemExit('no walkable ground in the block')
    Pc = np.stack([x0 + (jj + 0.5) * CELL, -(z0 + (ii + 0.5) * CELL)], 1)
    hero = Pc[int(np.argmin(np.hypot(Pc[:, 0] - target[0], Pc[:, 1] - target[1])))]
    away = BL.unit(np.array(land.intersection(sq).centroid.coords[0]) - hero)
    hero_heading = round(math.degrees(math.atan2(away[0], away[1])) % 360, 1)
    hero_m2 = float((masks['hero'] & start_piece & in_box).sum()) * CELL * CELL
    gs_nav = np.array(Image.open(os.path.join(ROOT, OWNERS[0][1], 'nav.png')))
    k_area = hero_m2 / (float((gs_nav & 1).astype(bool).sum()) * CELL * CELL)
    spawns = dict(dinos=[], people=[])
    for typ, n in BC.N_DINOS.items():
        bit, rad = WALKERS[typ]
        m = masks[typ] & start_piece & in_box & (clear >= rad + 0.4)
        ii, jj = np.nonzero(m)
        Pm = np.stack([x0 + (jj + 0.5) * CELL, -(z0 + (ii + 0.5) * CELL)], 1)
        for p in BC.spread(Pm, max(1, round(n * k_area)), 25.0 if typ == 'raptor' else 40.0, [hero] + [d['p'] for d in spawns['dinos']], rng):
            if math.dist(p, hero) >= BC.MIN_DINO_FROM_HERO:
                spawns['dinos'].append(dict(type=typ, p=p))
    m = masks['hero'] & start_piece & in_box & (clear >= 0.9)
    ii, jj = np.nonzero(m)
    Pm = np.stack([x0 + (jj + 0.5) * CELL, -(z0 + (ii + 0.5) * CELL)], 1)
    for p in BC.spread(Pm, max(4, round(BC.N_PEOPLE * k_area)), 8.0, [], rng):
        spawns['people'].append(dict(p=p, face=round(rng.random() * 360, 1)))
    first = sorted(spawns['dinos'], key=lambda d: math.dist(d['p'], hero))[:5]
    lap(f"hero at {to3(hero)} heading {hero_heading}; {len(spawns['dinos'])} dinosaur zones, {len(spawns['people'])} people "
        f"(Gamla stan's numbers times {k_area:.2f}, the ratio of the walkable areas)")

    # ---- walls (the houses along the walkable area), the quay edge, the barriers
    near_sq = sq.buffer(32.0)
    zone_p = play.buffer(0.15)
    shapely.prepare(zone_p)
    walls, wall_src = [], []
    for o in houses:
        g = foot[o['id']]
        if not g.intersects(near_sq) or g.distance(play) > 0.3:
            continue
        for pg in polys_of(g):
            cs = list(orient(pg, 1.0).exterior.coords)
            for p, q in zip(cs, cs[1:]):
                e = LineString([p, q])
                if e.length >= 0.02 and e.intersection(zone_p).length > 0.25:
                    walls.append((p, q))
                    wall_src.append(o['id'])
    near_house = U.buffer(0.3)
    shapely.prepare(near_house)
    seam_u = unary_union([o['geom'] for o in own]).buffer(0.4) if own else Polygon()
    shapely.prepare(seam_u)
    zb = zone.boundary.buffer(0.6)
    shapely.prepare(zb)
    quay = []
    for ring in [r_ for pg in polys_of(play) for r_ in [pg.exterior] + list(pg.interiors)]:
        cs = list(ring.coords)
        for p, q in zip(cs, cs[1:]):
            e = LineString([p, q])
            mid = e.interpolate(0.5, normalized=True)
            if e.length < 0.01 or near_house.contains(mid) or seam_u.contains(mid) or zb.contains(mid) or not near_sq.contains(mid):
                continue
            if quay and math.dist(quay[-1][1], p) < 1e-6:
                pa, pb = np.array(quay[-1][0]), np.array(quay[-1][1])
                t1, t2 = BL.unit(pb - pa), BL.unit(np.array(q) - pb)
                if abs(t1[0] * t2[1] - t1[1] * t2[0]) < 0.02 and np.dot(t1, t2) > 0 and math.dist(pa, q) < 12:
                    quay[-1] = (quay[-1][0], q)
                    continue
            quay.append((p, q))
    fences = []
    for b in solid:
        g = b['line'].intersection(near_sq)
        for ln in (g.geoms if hasattr(g, 'geoms') else [g]):
            if ln.geom_type == 'LineString':
                cs = list(ln.simplify(0.1).coords)
                fences += list(zip(cs, cs[1:]))
    boundary = quay + fences
    boundary_names = ['kajkanten'] * len(quay) + ['staket'] * len(fences)
    lap(f'{len(walls)} house walls, {len(quay)} water-edge segments ({sum(math.dist(p, q) for p, q in quay):.0f} m), {len(fences)} barrier segments')

    # ---- named streets with their widths, inside the block
    sea = box(*zone.buffer(60).bounds).difference(nav_land)
    Bk = BL.Blocks([*foot.values(), sea])
    named = {}
    clip = play.buffer(0.5).intersection(sq.buffer(8.0))
    for wid, w in ways.items():
        tg = w['tags']
        if tg.get('highway') not in HIGHWAY_WALK or not tg.get('name') or underground(tg):
            continue
        pts = way_pts(nodes, w)
        if not pts:
            continue
        ln = LineString(pts).intersection(clip)
        for g in (ln.geoms if hasattr(ln, 'geoms') else [ln]):
            if g.geom_type == 'LineString' and g.length > 2.0:
                named.setdefault(tg['name'], []).append(g)
    measured = []
    for name, lines in sorted(named.items()):
        u = unary_union(lines)
        mm = linemerge(u) if u.geom_type == 'MultiLineString' else u
        for g in (list(mm.geoms) if hasattr(mm, 'geoms') else [mm]):
            if g.length < 3.0:
                continue
            try:
                with np.errstate(all='ignore'), warnings.catch_warnings():
                    warnings.simplefilter('ignore')
                    cl, sec, stt = BL.widths(Bk, g)
            except Exception:
                cl, sec, stt = g, [], None
            measured.append(dict(name=name, kind='gränd' if 'gränd' in name.lower() else 'gata', line=cl, sec=sec, stats=stt))
    lap(f'{len(named)} named streets, {len(measured)} pieces')

    # ---- tiles: the block's 64 m squares that have land; houses by their representative point
    tiles = {}
    for o in houses:
        if o['mine']:
            rp = o['poly'].representative_point()
            tiles.setdefault((int(math.floor(rp.x / TILE)), int(math.floor(-rp.y / TILE))), []).append(o['id'])
    tile_list = []
    for i in range(int(B['x0'] // TILE), int(B['x1'] // TILE)):
        for j in range(int(B['z0'] // TILE), int(B['z1'] // TILE)):
            t_sq = box(i * TILE, -(j + 1) * TILE, (i + 1) * TILE, -j * TILE)
            if (i, j) in tiles or t_sq.intersection(land).area > 4.0:
                tile_list.append(dict(id=WD.bit_id(i, j), i=i, j=j, x0=i * TILE, z0=j * TILE, x1=(i + 1) * TILE, z1=(j + 1) * TILE,
                                      buildings=sorted(tiles.get((i, j), [])), interiors=[], photo=False))
    lap(f'{len(tile_list)} tiles of {TILE:.0f} m with land, {sum(1 for t in tile_list if t["buildings"])} with houses')

    # ================================================================ checks (the plan's own; the judges are in step_check)
    hero_dt = ndimage.distance_transform_edt(~masks['hero']) * CELL
    n_pts = n_ok = 0
    miss = []
    inner = sq.intersection(land.buffer(-0.5))
    for wid, w in ways.items():
        tg = w['tags']
        if tg.get('highway') not in HIGHWAY_WALK or underground(tg) or tg.get('bridge') not in (None, 'no'):
            continue
        pts = way_pts(nodes, w)
        if not pts:
            continue
        part = LineString(pts).intersection(inner)
        bad, samples = [], 0
        for g in (part.geoms if hasattr(part, 'geoms') else [part]):
            if g.geom_type != 'LineString' or g.length < 0.5:
                continue
            for s in np.arange(0, g.length + 1e-6, 1.0):
                q = g.interpolate(s).coords[0]
                samples += 1
                i, j = BC.cell_of(G, q)
                if not (0 <= i < H and 0 <= j < W) or hero_dt[i, j] > 1.0:
                    bad.append(q)
        n_pts += samples
        n_ok += samples - len(bad)
        if bad:
            miss.append(dict(way=wid, name=tg.get('name'), highway=tg['highway'], samples=samples, missed=len(bad), at=to3(bad[0])))
    foot_mask = BC.mask_of(unary_union([g for g in foot.values()]).difference(unary_union([cut] + [g['poly'] for g in gaps]).buffer(0.3)), G)
    checks = dict(block=B['name'], osm_base=osm_base, osm_source=osm_src, land_m2=round(land.intersection(sq).area), walkable_m2=round(play.intersection(sq).area),
                  hero_area_m2=round(hero_m2), houses=n_mine, houses_zone=len(houses), tiles=len(tile_list), trees=len(trees),
                  unreached=dict(pieces=len(dropped), m2=round(sum(g.area for g in dropped))), cut_off_cells_m2=round(lost),
                  streets_reached=dict(samples=n_pts, reached=n_ok, share=round(n_ok / max(1, n_pts), 4), ways_with_misses=len(miss),
                                       missed=sorted(miss, key=lambda r: -r['missed'])),
                  nav_cells_in_houses=int((masks['hero'] & foot_mask).sum()), land_faces=faces[:12])
    lap(f'streets reached {n_ok} of {n_pts} sample points, {len(miss)} ways with misses; walkable cells inside houses {checks["nav_cells_in_houses"]}')

    # ================================================================ write
    play_c = play.intersection(sq.buffer(TILE))
    play_c = max(polys_of(play_c), key=lambda g: g.area)
    # on the millimetre grid the file is written in, and valid there: blender/city_build.py intersects it as it is read
    play_c = max(polys_of(shapely.set_precision(play_c, 0.001)), key=lambda g: g.area)
    rings = [[to3(c) for c in play_c.exterior.coords]] + [[to3(c) for c in r.coords] for r in play_c.interiors]
    more_rings = []                       # the other pieces (islands), each [outer ring, holes...]; `walkable` stays one polygon
    for g in polys_of(play.intersection(sq.buffer(TILE)), 1.0):
        for h in polys_of(shapely.set_precision(g, 0.001), 1.0):
            if not h.intersects(play_c.buffer(-0.05)):
                more_rings.append([[to3(c) for c in h.exterior.coords]] + [[to3(c) for c in r.coords] for r in h.interiors])
    street_out = []
    for mrec in measured:
        cl = mrec['line']
        n = max(2, int(cl.length // 1.0) + 1)
        pts, wv = [], []
        for s in np.linspace(0, cl.length, n):
            P_ = cl.interpolate(s)
            pts.append(to3((P_.x, P_.y)))
            ns = min(mrec['sec'], key=lambda c: abs(c['s'] - s)) if mrec['sec'] else None
            wv.append(None if ns is None or ns['w'] is None else round(ns['w'], 2))
        st = mrec['stats']
        street_out.append(dict(name=mrec['name'], kind=mrec['kind'], polyline=pts, widths=wv,
                               width_median=round(st['median'], 2) if st else None, width_min=round(st['min'], 2) if st else None))
    level = {
        'frame': {'origin': [PV.LAT0, PV.LON0], 'axes': 'x east, y up, z south', 'units': 'm'},
        'city': True, 'region': B['name'],
        'block': {'bx': B['bx'], 'bz': B['bz'], 'box': [B['x0'], B['z0'], B['x1'], B['z1']], 'margin': MARGIN, 'overlap': OVERLAP,
                  'owners': [o['name'] for o in own],
                  'seams': [dict(owner=s['owner'], m2=round(s['geom'].area, 1), bounds=[round(v, 1) for v in (s['geom'].bounds[0], -s['geom'].bounds[3], s['geom'].bounds[2], -s['geom'].bounds[1])],
                                 centre=to3(s['geom'].centroid.coords[0])) for s in seams],
                  'note': 'Ett block ur tools/innerstad/build_block.py. Navet och marken slutar i blockets kant; hus som blocket äger '
                          'byggs hela. I sömmen mot ett handbyggt område når navet OVERLAP m in på områdets mark.'},
        'bounds': {'min': [B['x0'], B['z0']], 'max': [B['x1'], B['z1']]},
        'walls': [to3(p) + to3(q) for p, q in walls], 'wall_house': [int(s) for s in wall_src],
        'boundary': [to3(p) + to3(q) for p, q in boundary], 'boundary_names': boundary_names,
        'walkable': rings,
        'walkable_pieces': more_rings,
        # what the backdrop (web/src/backdrop.js) leaves out while the block is loaded: its land, 4 m out, to 1.5 m
        'outline': [[to3(c) for c in g.exterior.coords] for g in polys_of(land.intersection(sq).buffer(4.0).simplify(1.5), 50.0)],
        'nav': {'cell': CELL, 'origin': [B['x0'], B['z0']], 'w': bw, 'h': bh, 'png': 'nav.png',
                'bits': {k: v[0] for k, v in WALKERS.items()}, 'radius': {k: v[1] for k, v in WALKERS.items()}},
        'spawn': {'hero': {'pos': to3(hero), 'heading': hero_heading, 'where': 'där blocket tar vid efter ett handbyggt område, annars blockets mitt'},
                  'dinos': [{'type': d['type'], 'pos': to3(d['p'])} for d in first],
                  'dino_zones': [{'type': d['type'], 'pos': to3(d['p'])} for d in spawns['dinos']],
                  'people': [{'pos': to3(p['p']), 'face': p['face']} for p in spawns['people']],
                  'note': 'Zoner och folk utspridda av en regel, antalet efter gångbar yta mot Gamla stans.'},
        'star_spots': [], 'interiors': [],
        'wall_groups': {'street': len(walls), 'interior': 0, 'note': 'walls are the house facades along the streets; no rooms in a block'},
        'streets': street_out,
        'buildings': sorted(o['id'] for o in houses if o['mine']),
        'photo_walls': [],
        'tiles': {'size': TILE, 'list': [{k: t[k] for k in ('id', 'i', 'j', 'x0', 'z0', 'x1', 'z1', 'photo')} for t in tile_list]},
        'trees': [[round(float(t['p'][0]), 2), round(float(-t['p'][1]), 2), t['h']] for t in trees if sq.contains(Point(t['p']))],
        'source': 'OpenStreetMap (ODbL), © OpenStreetMap contributors; tools/innerstad/build_block.py',
    }
    with open(os.path.join(B['assets'], 'city.json'), 'w') as f:
        json.dump(level, f, ensure_ascii=False, separators=(',', ':'))
    Image.fromarray(nav_out, 'L').save(os.path.join(B['assets'], 'nav.png'), optimize=True)
    shared_tex(B)

    H_rules = house_rules(B, houses, ntags, nodes, measured)
    json.dump(dict(source='tools/innerstad/build_block.py: OSM-taggar och regler, inget mätt', houses=H_rules),
              open(os.path.join(B['cache'], 'houses.json'), 'w'), ensure_ascii=False)
    CF.MEASURED = os.path.join(B['cache'], 'no_measured_colours.json')
    ring2 = lambda g: [list(c) for c in g.exterior.coords]
    cols = CF.house_colours(H_rules, dict(outlines=[dict(id=o['id'], poly=ring2(o['poly'])) for o in houses]))
    kind_n, kind_src = {}, {}
    for h in H_rules:
        kd = h['kind']
        if kd.get('tint') and cols.get(h['id'], (None, ''))[1] not in ('osm', 'sten', 'mätt'):
            cols[h['id']] = (tuple(kd['tint']), 'regel: ' + kd['name'])
    for o, h in zip(houses, H_rules):
        if o['mine']:
            kd = h['kind']
            kind_n[kd['name']] = kind_n.get(kd['name'], 0) + 1
            kind_src.setdefault(kd['name'], {})
            kind_src[kd['name']][kd['source']] = kind_src[kd['name']].get(kd['source'], 0) + 1
    checks['house_kinds'] = dict(n=dict(sorted(kind_n.items(), key=lambda kv: -kv[1])), by_rule=kind_src)
    srcs = {}
    for o in houses:
        if o['mine']:
            srcs[cols[o['id']][1]] = srcs.get(cols[o['id']][1], 0) + 1
    hs = {}
    for h in H_rules:
        if h['id'] in {o['id'] for o in houses if o['mine']}:
            hs[h['eave']['source']] = hs.get(h['eave']['source'], 0) + 1
    checks['colour_source'] = srcs
    checks['height_source'] = hs
    plan = dict(
        region=B['name'], block=level['block'], tiles=tile_list,
        footprints={str(k): [list(c) for c in (orient(g, 1.0).exterior.coords if g.geom_type == 'Polygon' else [])] for k, g in foot.items()},
        carved=BC.carved_plan(carved),
        passages=[dict(way=p['way'], name=p['name'], poly=ring2(p['poly'])) for p in pas],
        open_gaps=[dict(way=g['way'], name=g['name'], house=g['house'], poly=ring2(g['poly'])) for g in gaps],
        tints={str(k): list(v[0]) for k, v in cols.items()},
        roof_colours={str(o['id']): BR.colour_of(o['tags'].get('roof:colour')) for o in houses + parts if BR.colour_of(o['tags'].get('roof:colour'))},
        outlines=[dict(id=o['id'], tags=o['tags'], poly=ring2(o['poly'])) for o in houses],
        parts=[dict(id=o['id'], tags=o['tags'], poly=ring2(o['poly'])) for o in parts],
        photo_houses=[],
        island=ring2(land.convex_hull),        # blender/city_build.py cuts the tile's ground from it; region_block clips to `land`
        land=[rings_of(g) for g in polys_of(land)],
        decks=[rings_of(g) for g in polys_of(land.intersection(deck_all).intersection(sq.buffer(TILE)), 1.0)],
        walkable_pilot=[ring2(play_c)] + [[list(c) for c in r.coords] for r in play_c.interiors],
        hero=list(map(float, hero)), well=[1e6, 1e6],
        boundary=[[list(p), list(q)] for p, q in quay],
        barriers=[dict(kind=b['kind'], line=[list(c) for c in b['line'].coords], h=b['h']) for b in barriers if b['line'].intersects(near_sq)],
        streets=[dict(name=m_['name'], kind=m_['kind'], line=[list(c) for c in m_['line'].coords],
                      width=round(m_['stats']['median'], 2) if m_['stats'] else None) for m_ in measured],
        surfaces={k: [rings_of(p) for p in v] for k, v in surf.items()},
        carriage=[rings_of(p) for p in polys_of(GROUND_INFO['car_u'].intersection(sq.buffer(TILE)), 0.5)], kerb_h=KERB_H,
        trees=[dict(p=list(map(float, t['p'])), h=t['h'], crown=t['crown'], kind=t['kind'], seed=t['seed'], src=t['src']) for t in trees],
    )
    json.dump(plan, open(B['plan'], 'w'))
    write_pilot_src(B, nodes_ll, ntags, allw, houses, parts)
    checks['ground'] = dict(m2={k: round(sum(p.area for p in v)) for k, v in surf.items()}, carriageway_m2=round(car_m2),
                            car_ways=GROUND_INFO['car_ways'], junction_discs=GROUND_INFO['junction_discs'], marks=GROUND_INFO['marks'])
    json.dump(checks, open(B['checks'], 'w'), ensure_ascii=False, indent=1, default=str)
    plot(B, land, own, seams, houses, foot, play_c, quay, barriers, trees, surf, hero, miss, tile_list)
    lap(f"wrote {B['assets']}: city.json {os.path.getsize(os.path.join(B['assets'], 'city.json')) // 1024} kB, nav.png "
        f"{os.path.getsize(os.path.join(B['assets'], 'nav.png')) // 1024} kB; colours {srcs}; heights {hs}")


KERB_H = 0.12             # m, Gamla stan's (tools/utseende/build_sidewalks.py): everything but the carriageways is this high
PAVE_KEEP = 3.0           # m along a carriageway that stays pavement whatever the slope
ROCK_SLOPE, GRASS_SLOPE = 0.6, 0.33       # rise per metre: bare rock over 31 degrees, grass over 18 (a rule)


def steep_ground(B):
    """Where the height model is steep, as polygons in the pilot's frame: (rock, rock and grass together). The lattice
    is the data track's 1 m one, smoothed over a metre; patches under 40 m2 are dropped, and so is everything within
    8 m of a cell below the water line (the pits under bridges and quays that the terrain step fills: their edges are
    steep in the raw model and level in the built one)."""
    m = TILE
    x0, z0 = math.floor(B['x0'] - m), math.floor(B['z0'] - m)
    w, h = int(B['x1'] + m - x0), int(B['z1'] + m - z0)
    X, Z = np.meshgrid(x0 + np.arange(w) + 0.5, z0 + np.arange(h) + 0.5)
    T = HD.sample(X, Z)
    if not np.isfinite(T).any():
        return Polygon(), Polygon()
    T = np.where(np.isfinite(T), T, np.nanmedian(T))
    try:
        ref = float(json.load(open(os.path.join(ROOT, 'web', 'public', 'assets', 'city', 'terrain.json')))['ref_m'])
    except (OSError, KeyError, ValueError):
        ref = 1.312
    dry = ~ndimage.binary_dilation(T < ref + 0.15, iterations=8)
    gz, gx = np.gradient(ndimage.gaussian_filter(T, 1.0))
    slope = np.where(dry, np.hypot(gx, gz), 0.0)

    def poly_of(mask):
        mask = ndimage.binary_closing(ndimage.binary_opening(mask, np.ones((3, 3), bool)), np.ones((3, 3), bool))
        lab, n = ndimage.label(mask)
        if not n:
            return Polygon()
        cnt = np.bincount(lab.ravel())
        cnt[0] = 0
        mask = (cnt >= 40)[lab]
        boxes = []
        for j in np.nonzero(mask.any(axis=1))[0]:
            d = np.diff(np.concatenate([[0], mask[j].astype(np.int8), [0]]))
            for a, b in zip(np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]):
                boxes.append(box(x0 + a, -(z0 + j + 1), x0 + b, -(z0 + j)))
        g = unary_union(boxes) if boxes else Polygon()
        return g.buffer(1.0).buffer(-1.0).simplify(0.4) if not g.is_empty else g
    return poly_of(slope >= ROCK_SLOPE), poly_of(slope >= GRASS_SLOPE)


def lane_marks(car_lines):
    """Lane lines only where OSM gives the lanes: a dashed line between every two lanes of an asphalt way with
    lanes >= 2 (3 m of paint, 9 m gap: the usual rule in a town, not measured), none within 8 m of the way's ends."""
    from shapely.ops import substring
    out, n_ways, m_tot = [], 0, 0.0
    for ln, wd, kind, tg in car_lines:
        lanes = fnum(tg.get('lanes'))
        if kind != 'asphalt' or not lanes or lanes < 2 or tg.get('junction') == 'roundabout' or ln.length < 30:
            continue
        n_ways += 1
        for k in range(1, int(lanes)):
            off = -wd / 2 + k * wd / int(lanes)
            try:
                c = ln if abs(off) < 0.05 else ln.offset_curve(off, join_style='mitre', mitre_limit=2.0)
            except Exception:
                continue
            if c.is_empty or c.geom_type != 'LineString':
                continue
            s_ = 8.0
            while s_ + 3.0 <= c.length - 8.0:
                out.append(substring(c, s_, s_ + 3.0).buffer(0.06, cap_style='flat'))
                m_tot += 3.0
                s_ += 12.0
    return out, n_ways, m_tot


def write_kerb(B, car_u):
    """What lifts the figures onto the pavement, in the files the game already reads for Gamla stan (dressing.js,
    terrain.js loadCurb): curb.png is the signed distance to the carriageway's edge (0.5 m a texel, 128 + 100 x metres,
    positive on everything that is not carriageway), sidewalks.json names it and the kerb's height, and dressing.json
    is the empty street furniture the loader asks for first. The pavement itself is in the tiles' ground."""
    cell, m = 0.5, 8.0
    x0, z0 = B['x0'] - m, B['z0'] - m
    w, h = int(round((B['x1'] - B['x0'] + 2 * m) / cell)), int(round((B['z1'] - B['z0'] + 2 * m) / cell))
    im = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(im)
    px = lambda c: [((x - x0) / cell, (-y - z0) / cell) for x, y in c]
    for p in polys_of(car_u):
        d.polygon(px(p.exterior.coords), fill=1)
        for r in p.interiors:
            d.polygon(px(r.coords), fill=0)
    road = np.array(im) > 0
    sd = (ndimage.distance_transform_edt(~road) - ndimage.distance_transform_edt(road)) * cell
    Image.fromarray(np.clip(128 + 100 * sd, 0, 255).astype(np.uint8), 'L').save(os.path.join(B['assets'], 'curb.png'), optimize=True)
    src = 'tools/innerstad/build_block.py write_kerb'
    json.dump(dict(kerb_h=KERB_H, kerb_w=0.3, sdf=dict(file='curb.png', x0=x0, z0=z0, cell=cell, w=w, h=h, zero=128, per_m=100),
                   tiles={}, source=src, note='the pavements are in the tiles; this file carries the kerb lift only'),
              open(os.path.join(B['assets'], 'sidewalks.json'), 'w'))
    json.dump(dict(tiles={}, stats={}, source=src, note='no street furniture in a block yet'), open(os.path.join(B['assets'], 'dressing.json'), 'w'))
    return float(road.sum()) * cell * cell


def surfaces(B, nodes, allw, land, foot_u, piers, barriers=(), decks=None):
    """Ground classes that do not overlap: planks (piers), mark (lane paint), kerb (the granite stones along a
    carriageway), asphalt (carriageways, cycleways, parking), setts, paving (pedestrian streets, squares and steps:
    slabs), rock (steep ground, cliffs, natural=bare_rock), gravel (park paths, playgrounds), forest, grass. What is
    left is split in Blender: pavement within 7 m of a carriageway, yard gravel by a house, grass beyond."""
    area = B['sq'].buffer(TILE)
    lay = {k: [] for k in ('asphalt', 'setts', 'paving', 'rock', 'gravel', 'forest', 'grass')}
    car_lines = []
    green_polys = []
    for wid, w in allw.items():
        tg = w['tags']
        pts = way_pts(nodes, w)
        if not pts or not is_closed(w):
            continue
        k = tg.get('landuse') or tg.get('leisure') or tg.get('natural')
        if k in GREEN or k in WOODS:
            green_polys.append(Polygon(pts).buffer(0))
    green_u = unary_union(green_polys) if green_polys else Polygon()
    shapely.prepare(green_u)
    for wid, w in allw.items():
        tg = w['tags']
        pts = way_pts(nodes, w)
        if not pts or underground(tg):
            continue
        closed = is_closed(w)
        if not LineString(pts).intersects(area):
            continue
        k = tg.get('landuse') or tg.get('leisure') or tg.get('natural')
        hw = tg.get('highway')
        if closed and inland_water(tg) and (tg.get('natural') == 'water' or tg.get('amenity') == 'fountain'):
            lay['paving'].append(Polygon(pts).buffer(0))
            GROUND_INFO['basins'] = GROUND_INFO.get('basins', 0) + 1
        elif closed and k in GREEN:
            lay['grass'].append(Polygon(pts).buffer(0))
        elif closed and k in WOODS:
            lay['forest'].append(Polygon(pts).buffer(0))
        elif closed and k in GRAVEL_AREA:
            lay['gravel'].append(Polygon(pts).buffer(0))
        elif closed and k == 'bare_rock':
            lay['rock'].append(Polygon(pts).buffer(0))
        elif closed and tg.get('amenity') == 'parking':
            lay['asphalt'].append(Polygon(pts).buffer(0))
        elif closed and (tg.get('place') == 'square' or (hw in ('pedestrian', 'footway') and tg.get('area') == 'yes')):
            lay[SURF.get(tg.get('surface'), 'paving') if SURF.get(tg.get('surface')) in ('setts', 'paving', 'gravel', 'asphalt') else 'paving'].append(Polygon(pts).buffer(0))
        elif hw and hw not in NO_WAY and tg.get('area') != 'yes':
            ln = LineString(pts)
            wd = road_width(tg)
            if hw in CAR:
                car_lines.append((ln, wd, 'setts' if SURF.get(tg.get('surface')) == 'setts' else 'asphalt', tg))
                continue
            elif hw == 'cycleway':
                kind, g = 'asphalt', ln.buffer(wd / 2, cap_style='flat')
            elif hw == 'path':
                kind, g = SURF.get(tg.get('surface'), 'gravel'), ln.buffer(wd / 2, cap_style='flat')
            else:
                kind = SURF.get(tg.get('surface'), 'gravel' if green_u.contains(ln.interpolate(0.5, normalized=True)) else 'paving')
                g = ln.buffer(wd / 2, cap_style='round' if hw == 'pedestrian' else 'flat')
            lay.get(kind if kind in lay else 'paving').append(g)
    # ---- carriageways with clean edges: every way with flat ends and mitred bends, and where ways meet a disc of the
    # narrowest of them (OSM cuts a street at every junction and change of tag: round ends on each piece gave lobes)
    ends = {}
    for ln, wd, kind, tg in car_lines:
        for q in (ln.coords[0], ln.coords[-1]):
            ends.setdefault((round(q[0], 2), round(q[1], 2)), []).append((wd, kind))
    cars = {'asphalt': [], 'setts': []}
    for ln, wd, kind, tg in car_lines:
        cars[kind].append(ln.buffer(wd / 2, cap_style='flat', join_style='mitre', mitre_limit=2.0))
    for q, ws in ends.items():
        if len(ws) >= 2:
            cars['asphalt' if any(k_ == 'asphalt' for _, k_ in ws) else 'setts'].append(Point(q).buffer(min(w_ for w_, _ in ws) / 2, 12))

    def tidy(gs):       # the notch a bend between two ways leaves is closed (under 1.2 m), nothing is widened
        g = unary_union(gs) if gs else Polygon()
        return g if g.is_empty else g.buffer(0.6, join_style='mitre', mitre_limit=2.0).buffer(-0.6, join_style='mitre', mitre_limit=2.0)
    car_a, car_s = tidy(cars['asphalt']), tidy(cars['setts'])
    car_u = unary_union([car_a, car_s])
    lay['asphalt'].append(car_a)
    lay['setts'].append(car_s.difference(car_a))
    road_u = unary_union(lay['asphalt'])
    kerb = car_u.buffer(0.3, join_style='mitre', mitre_limit=2.0).difference(road_u) if not car_u.is_empty else Polygon()
    marks, n_mark_ways, mark_m = lane_marks(car_lines)
    # ---- steep ground is rock or grass, not paving: the height model's slope, OSM's cliffs and bare rock; a strip along
    # every carriageway stays pavement, and so does the 4 m along the shore (the quay's drop is not a cliff)
    rock_s, steep_s = steep_ground(B)
    keep = unary_union([g for g in (car_u.buffer(PAVE_KEEP) if not car_u.is_empty else None, decks.buffer(8.0) if decks is not None and not decks.is_empty else None) if g is not None] or [Polygon()])
    inland = land.buffer(-4.0)
    cliffs = [b['line'].buffer(2.5) for b in barriers if b['kind'] == 'cliff']
    rock = unary_union([rock_s.intersection(inland)] + cliffs + lay['rock']).difference(keep)
    lay['rock'] = [rock]
    lay['grass'].append(steep_s.intersection(inland).difference(keep))
    base = land.intersection(area)
    taken = Polygon()
    out = {}
    GROUND_INFO.clear()
    GROUND_INFO.update(car_u=car_u, marks=dict(ways_with_lanes=n_mark_ways, dashes=len(marks), paint_m=round(mark_m)),
                       car_ways=len(car_lines), junction_discs=sum(1 for ws in ends.values() if len(ws) >= 2))
    for kind, g in [('planks', piers), ('mark', unary_union(marks).intersection(car_a) if marks else Polygon()), ('kerb', kerb)] + \
            [(k, unary_union(lay[k]) if lay[k] else Polygon()) for k in ('asphalt', 'setts', 'paving', 'rock', 'gravel', 'forest', 'grass')]:
        if g.is_empty:
            continue
        g = g.intersection(base).difference(taken)
        taken = taken.union(g)
        g = g.difference(foot_u).buffer(0)
        ps = polys_of(g, 0.5)
        if ps:
            out[kind] = ps
    return out, road_u


def plant_trees(nodes, ntags, allw, land, foot_u, road_u, rng):
    trees = []
    for k, tg in ntags.items():
        if tg.get('natural') == 'tree' and k in nodes and land.contains(Point(nodes[k])):
            trees.append(dict(p=np.array(nodes[k]), src='osm', h=fnum(tg.get('height'))))
    keep_out = unary_union([foot_u.buffer(3.0), road_u.buffer(0.8), land.boundary.buffer(2.0)])
    shapely.prepare(keep_out)
    for wid, w in allw.items():
        tg = w['tags']
        pts = way_pts(nodes, w)
        if not pts:
            continue
        if tg.get('natural') == 'tree_row':
            ln = LineString(pts)
            for s in np.arange(0, ln.length + 0.01, 8.0):
                q = ln.interpolate(s).coords[0]
                if land.contains(Point(q)):
                    trees.append(dict(p=np.array(q), src='osm_row', h=None))
            continue
        if not is_closed(w):
            continue
        k = tg.get('landuse') or tg.get('leisure') or tg.get('natural')
        step = 8.0 if k in WOODS else 13.0 if k in ('park', 'garden', 'cemetery') else None
        if not step:
            continue
        g = Polygon(pts).buffer(0).intersection(land)
        if g.is_empty:
            continue
        gx0, gy0, gx1, gy1 = g.bounds
        for x in np.arange(gx0 + step / 2, gx1, step):
            for y in np.arange(gy0 + step / 2, gy1, step):
                q = (x + rng.uniform(-0.35, 0.35) * step, y + rng.uniform(-0.35, 0.35) * step)
                if g.contains(Point(q)) and not keep_out.contains(Point(q)):
                    trees.append(dict(p=np.array(q), src='wood' if k in WOODS else 'park', h=None))
    trees.sort(key=lambda t: 0 if t['src'] == 'osm' else 1)
    out, grid = [], {}
    near_house = foot_u.buffer(1.5)
    shapely.prepare(near_house)
    for t in trees:
        gx, gy = int(t['p'][0] // 5), int(t['p'][1] // 5)
        close = [o for i in (-1, 0, 1) for j in (-1, 0, 1) for o in grid.get((gx + i, gy + j), [])]
        if all(math.dist(t['p'], o['p']) >= 5.0 for o in close) and not near_house.contains(Point(t['p'])):
            out.append(t)
            grid.setdefault((gx, gy), []).append(t)
    for t in out:
        r = random.Random(int(round(t['p'][0] * 10)) * 100003 + int(round(t['p'][1] * 10)))   # the same tree in every block
        t['h'] = t['h'] or round(r.uniform(9.0, 16.0), 1)
        t['crown'] = round(t['h'] * r.uniform(0.28, 0.36), 2)
        t['kind'] = 'lind' if r.random() < 0.55 else ('lönn' if r.random() < 0.6 else 'ek')
        t['seed'] = r.randrange(1 << 30)
    return out


def plot(B, land, own, seams, houses, foot, play, quay, barriers, trees, surf, hero, miss, tiles):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    from matplotlib.path import Path as MPath
    from matplotlib.patches import PathPatch
    x0, y0, x1, y1 = B['zone'].bounds
    fig, ax = plt.subplots(figsize=(22, 22))
    ax.set_facecolor('#cfe3f0')

    def holed(p):
        verts, codes = [], []
        for r in [p.exterior] + list(p.interiors):
            c = list(r.coords)
            verts += c
            codes += [MPath.MOVETO] + [MPath.LINETO] * (len(c) - 2) + [MPath.CLOSEPOLY]
        return MPath(verts, codes)
    for lp_ in polys_of(land):
        ax.add_patch(PathPatch(holed(lp_), fc='#d9cdb8', ec='none', zorder=0.2))
    sc = {'grass': '#b9d99a', 'forest': '#8fb878', 'gravel': '#e2d6bd', 'asphalt': '#8c8c8c', 'setts': '#b8a58f', 'planks': '#b98d5a',
          'paving': '#c9c2b6', 'kerb': '#5d5d5d'}
    for k, ps in surf.items():
        for p in ps:
            ax.add_patch(PathPatch(holed(p), fc=sc.get(k, '#f0f'), ec='none', zorder=0.5))
    for o in own:
        g = o['geom']
        ax.plot(*g.exterior.xy, color='#2e7d32', lw=1.5, zorder=4)
    for s in seams:
        for p in polys_of(s['geom']):
            ax.add_patch(PathPatch(holed(p), fc='#ff00ff', ec='none', alpha=0.7, zorder=5))
    for o in houses:
        for pg in polys_of(foot[o['id']]):
            ax.fill(*pg.exterior.xy, fc='#e8e2d8' if o['mine'] else '#b9b2a6', ec='#6b655c', lw=0.3, zorder=2)
    for p, q in quay:
        ax.plot([p[0], q[0]], [p[1], q[1]], color='#d0302f', lw=0.9, zorder=4)
    for b in barriers:
        ax.plot(*b['line'].xy, color='#7b3fa0', lw=0.6, zorder=4)
    if trees:
        tp = np.array([t['p'] for t in trees])
        ax.scatter(tp[:, 0], tp[:, 1], s=8, c='#2f6b22', alpha=0.7, zorder=5, edgecolors='none')
    for t in tiles:
        ax.plot([t['x0'], t['x1'], t['x1'], t['x0'], t['x0']], [-t['z0'], -t['z0'], -t['z1'], -t['z1'], -t['z0']], color='#888', lw=0.25, ls=':', zorder=3)
    for m in miss:
        ax.plot(m['at'][0], -m['at'][1], 'x', color='red', ms=7, zorder=9)
    ax.plot(*hero, marker='o', ms=10, color='#0b5394', mec='white', zorder=9)
    ax.plot(*B['sq'].exterior.xy, color='#c9a800', lw=1.5, ls='--', zorder=6)
    ax.set_xlim(x0, x1)
    ax.set_ylim(y0, y1)
    ax.set_aspect('equal')
    ax.set_title(f"{B['name']}: mark per yta, hus (ljusa blockets egna, mörka grannens), kajkant (röd), barriärer (lila), sömmar (magenta), "
                 'ägarnas mark (grön linje), gator som inte nås (röda kryss), start (blå)')
    fig.savefig(B['plan_png'], dpi=60, bbox_inches='tight')
    plt.close(fig)


# ================================================================ terrain
def step_terrain(B, a):
    """terrain.json and terrain.bin as tools/terrain/build_terrain.py writes them (ground and house channels, 1 m),
    from Mapterhorn's tiles, with Gamla stan's zero level so that every block and Gamla stan share one datum."""
    import build_terrain as BT
    city = json.load(open(os.path.join(B['assets'], 'city.json')))
    plan = json.load(open(B['plan']))
    cell = 1.0
    x0, z0 = math.floor(B['x0'] - 12), math.floor(B['z0'] - 12)
    w, h = int(math.ceil((B['x1'] + 12 - x0) / cell)), int(math.ceil((B['z1'] + 12 - z0) / cell))
    X, Z = np.meshgrid(x0 + (np.arange(w) + 0.5) * cell, z0 + (np.arange(h) + 0.5) * cell)
    # the tiles: the data track's shared folder when it has them, else fetched here (polite: only the missing ones)
    lon, lat = BT.from_game(X, Z)
    n = 2 ** BT.MH_Z
    px = (lon + 180) / 360 * n * 512
    py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n * 512
    need = [f'{BT.MH_Z}_{tx}_{ty}.webp' for ty in range(int(py.min() // 512), int(py.max() // 512) + 1)
            for tx in range(int(px.min() // 512), int(px.max() // 512) + 1)]
    shared = os.path.join(ROOT, 'src_assets', 'innerstad', 'hojd')
    local = os.path.join(ROOT, 'blender', 'cache', 'innerstad', 'hojd')
    have = [f for f in need if os.path.exists(os.path.join(shared, 'mapterhorn', f))]
    if len(have) == len(need):
        BT.SRC = shared
    else:
        os.makedirs(os.path.join(local, 'mapterhorn'), exist_ok=True)
        for f in have:
            if not os.path.exists(os.path.join(local, 'mapterhorn', f)):
                shutil.copyfile(os.path.join(shared, 'mapterhorn', f), os.path.join(local, 'mapterhorn', f))
        BT.SRC = local
    T, src = BT.ground_mh(X, Z)
    if np.isnan(T).any():
        T = np.where(np.isnan(T), np.nanmedian(T), T)
    Th = HD.sample(X, Z)                       # the data track's lattice (tools/innerstad/hojd.py)
    hd_note = None
    if np.isfinite(Th).all():
        hd_note = dict(max_abs_diff_m=round(float(np.abs(Th - T).max()), 3), mean_abs_diff_m=round(float(np.abs(Th - T).mean()), 4))
        T, src = Th, 'src_assets/innerstad/hojd (hojd.py), Lantmäteriet 1 m genom Mapterhorn, CC0'

    def raster(polys, value_of=None):
        im = Image.new('I', (w, h), 0)
        d = ImageDraw.Draw(im)
        for k, poly in enumerate(polys):
            pts = [((qx - x0) / cell, (qz - z0) / cell) for qx, qz in poly]
            if len(pts) >= 3:
                d.polygon(pts, fill=(value_of(k) if value_of else 1))
        return np.asarray(im)
    walk = raster([[(q[0], q[1]) for q in city['walkable'][0]]]) > 0
    for hole in city['walkable'][1:]:
        walk &= ~(raster([[(q[0], q[1]) for q in hole]]) > 0)
    ids = [k for k, v in plan['footprints'].items() if v]
    lab = raster([[(qx, -qy) for qx, qy in plan['footprints'][i]] for i in ids], lambda k: k + 1)
    inside = lab > 0
    street = walk & ~inside
    Ts = ndimage.gaussian_filter(T, BT.SMOOTH / cell)
    gs = json.load(open(os.path.join(ROOT, OWNERS[0][1], 'terrain.json')))
    ref = float(gs['ref_m'])
    Ts, solved = solve_decks(B, plan, Ts, ref, x0, z0, w, h)
    ring_d = int(round(1.5 / cell)) + 1
    hb = np.zeros(len(ids) + 1, np.float32)
    has_level = set()
    for k, sl in enumerate(ndimage.find_objects(lab), start=1):
        if sl is None:
            continue
        pad = ring_d + 1
        sy = slice(max(0, sl[0].start - pad), min(h, sl[0].stop + pad))
        sx = slice(max(0, sl[1].start - pad), min(w, sl[1].stop + pad))
        me = lab[sy, sx] == k
        near = ndimage.binary_dilation(me, iterations=ring_d) & ~me
        ring = near & street[sy, sx]
        vals = Ts[sy, sx][ring] if ring.sum() >= 3 else Ts[sy, sx][near | me]
        hb[k] = float(np.median(vals))
        has_level.add(k)
    dist, (iy, ix) = ndimage.distance_transform_edt(~inside, return_indices=True)
    t = np.clip((dist * cell - 2.0) / 2.0, 0, 1)
    wgt = 1 - t * t * (3 - 2 * t)
    top = np.where(inside, hb[lab], wgt * hb[lab[iy, ix]] + (1 - wgt) * Ts)
    base = np.maximum(Ts - ref, 0)
    top = np.maximum(top - ref, 0)
    # Each house's outline and its one level, as tools/terrain/house_levels.py writes them for Gamla stan (without the
    # tilt): the texture's house channel is read bilinearly from 1 m cells, so within a metre of a party wall a vertex
    # gets a blend of two houses' levels, and on a hill the roof's edge and the facade's end are sheared. With this file
    # the game gives every vertex its own house's level (web/src/houselevels.js; the area's mark houseLevels).
    hl = []
    for k, i in enumerate(ids, start=1):
        ring = plan['footprints'][i]
        if k not in has_level or len(ring) < 3:
            continue
        if ring[0] == ring[-1]:
            ring = ring[:-1]
        hl.append(dict(id=int(i) if str(i).lstrip('-').isdigit() else i, y=round(max(float(hb[k]) - ref, 0.0), 3),
                       p=[round(float(c), 3) for q in ring for c in (q[0], -q[1])]))
    json.dump(dict(houses=hl, by='tools/innerstad/build_block.py step_terrain', levels='one level per house, no tilt'),
              open(os.path.join(B['assets'], 'terrain_houses.json'), 'w'), separators=(',', ':'))
    hi = float(max(base.max(), top.max()))
    scale = max(hi, 1e-3) / 65535.0
    np.stack([np.round(base / scale), np.round(top / scale)], axis=-1).astype('<u2').tofile(os.path.join(B['assets'], 'terrain.bin'))
    s_on = (Ts[street] - ref) if street.any() else np.zeros(1)
    gy, gx = np.gradient(Ts, cell)
    slope = np.hypot(gx, gy)[street] if street.any() else np.zeros(1)
    meta = {'x0': x0, 'z0': z0, 'cell': cell, 'w': w, 'h': h, 'bin': 'terrain.bin', 'scale': scale, 'offset': 0.0,
            'channels': ['ground', 'house'], 'source': src, 'ref_m': round(ref, 3), 'ref_from': 'Gamla stans terrain.json (ett nollplan för hela världen)',
            'street_m': {'p5': round(float(np.percentile(s_on, 5)), 2), 'p50': round(float(np.percentile(s_on, 50)), 2),
                         'p95': round(float(np.percentile(s_on, 95)), 2), 'max': round(float(s_on.max()), 2)},
            'slope_pct': {'p50': round(100 * float(np.percentile(slope, 50)), 1), 'p90': round(100 * float(np.percentile(slope, 90)), 1),
                          'p99': round(100 * float(np.percentile(slope, 99)), 1), 'max': round(100 * float(slope.max()), 1)},
            'decks': solved, 'lattice_vs_tiles': hd_note,
            'houses': len(ids), 'tiles_from': 'src_assets/innerstad/hojd' if BT.SRC == shared else 'hämtade hit'}
    json.dump(meta, open(os.path.join(B['assets'], 'terrain.json'), 'w'), indent=1)
    lap(f"terrain {w} x {h} cells, ref {ref:.2f} m, streets {meta['street_m']}, slope % {meta['slope_pct']}, heights from {src}; "
        f"lattice against the tiles {hd_note}; decks {solved}")


def mask_rings(polys, x0, z0, w, h):
    """Polygons with holes (pilot frame, [outer, hole, ...]) as a mask on the terrain's lattice."""
    im = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(im)
    for rings in polys:
        for k, ring in enumerate(rings):
            if len(ring) >= 3:
                d.polygon([(qx - x0, -qy - z0) for qx, qy in ring], fill=0 if k else 1)
    return np.asarray(im) > 0


def solve_decks(B, plan, Ts, ref, x0, z0, w, h):
    """The height model is a ground model: a bridge deck has the water's height in it, and a square built over water
    is a pit. Those cells get their height from their edges instead: the land they meet (the model) and the hand-built
    region they meet (its terrain.bin), relaxed over the deck (Laplace, no flow through the water). In the seam the
    region's own height is taken as it is, so the two terrains agree where the two navs overlap."""
    land = mask_rings(plan['land'], x0, z0, w, h)
    deck = mask_rings(plan.get('decks', []), x0, z0, w, h)
    G = (Ts - ref).astype(np.float64)
    own = np.zeros((h, w), bool)
    own_h = np.zeros((h, w), np.float64)
    rep = dict(owners={})
    for o in owners():
        tj = os.path.join(o['dir'], 'terrain.json')
        if not os.path.exists(tj):
            continue
        t = json.load(open(tj))
        raw = np.fromfile(os.path.join(o['dir'], t['bin']), '<u2').reshape(t['h'], t['w'], -1)[..., 0] * t['scale'] + t.get('offset', 0.0)
        m = mask_rings([rings_of(g) for g in polys_of(o['geom'])], x0, z0, w, h)
        i0, j0 = int(round(t['z0'] - z0)), int(round(t['x0'] - x0))       # both lattices are 1 m with centres at .5
        ii, jj = np.nonzero(m)
        ok = (ii - i0 >= 0) & (ii - i0 < t['h']) & (jj - j0 >= 0) & (jj - j0 < t['w'])
        ii, jj = ii[ok], jj[ok]
        if not len(ii):
            continue
        vals = raw[ii - i0, jj - j0] + (t['ref_m'] - ref)
        near = ndimage.binary_dilation(land | deck, iterations=4)[ii, jj]      # the seam: the region's cells next to the block's land
        d = G[ii, jj][near] - vals[near]
        rep['owners'][o['name']] = dict(cells=int(len(ii)), seam_cells=int(near.sum()),
                                        model_minus_region_m=dict(min=round(float(d.min()), 2), median=round(float(np.median(d)), 2),
                                                                  max=round(float(d.max()), 2)) if near.any() else None)
        own[ii, jj] = True
        own_h[ii, jj] = vals
    G[own] = own_h[own]
    pit = land & ~own & (G < -0.5)                   # land the model has under the water level: built over water
    lab, n = ndimage.label(pit)
    if n:   # a real pit (a square over water, a building site) has slopes round it in the smoothed model: take them in
        size = ndimage.sum(pit, lab, range(1, n + 1))
        big = np.isin(lab, 1 + np.nonzero(size >= 400)[0])
        rep['pits'] = dict(pieces=int(n), large=int((size >= 400).sum()), large_m2=[int(v) for v in sorted(size[size >= 400], reverse=True)],
                           deepest_m=round(float(G[pit].min() + ref), 2))
        pit = pit | (ndimage.binary_dilation(big, iterations=8) & land & ~own)
    unknown = (deck | pit) & ~own
    known = (land | own) & ~unknown
    rep.update(deck_cells=int((deck & ~own).sum()), pit_cells=int(pit.sum()))
    if unknown.any() and known.any():
        ii, jj = np.nonzero(unknown)
        r0, r1, c0, c1 = max(int(ii.min()) - 3, 0), min(int(ii.max()) + 4, h), max(int(jj.min()) - 3, 0), min(int(jj.max()) + 4, w)
        g, u, k = G[r0:r1, c0:c1].copy(), unknown[r0:r1, c0:c1], known[r0:r1, c0:c1]
        _, (ni, nj) = ndimage.distance_transform_edt(~k, return_indices=True)
        before = g[u].copy()
        g[u] = g[ni[u], nj[u]]                       # start from the nearest known height
        v = (u | k).astype(np.float64)
        g = g * v
        it = 0
        for it in range(8000):
            pg, pv = np.pad(g, 1), np.pad(v, 1)
            num = pg[:-2, 1:-1] + pg[2:, 1:-1] + pg[1:-1, :-2] + pg[1:-1, 2:]
            den = pv[:-2, 1:-1] + pv[2:, 1:-1] + pv[1:-1, :-2] + pv[1:-1, 2:]
            new = np.where(u & (den > 0), num / np.maximum(den, 1.0), g)
            done = it % 100 == 99 and float(np.abs(new - g).max()) < 0.0005
            g = new
            if done:
                break
        G[r0:r1, c0:c1][u] = g[u]
        rep.update(iterations=it + 1, lifted_m=dict(median=round(float(np.median(g[u] - before)), 2), max=round(float((g[u] - before).max()), 2)),
                   height_m=dict(min=round(float(g[u].min()), 2), median=round(float(np.median(g[u])), 2), max=round(float(g[u].max()), 2)))
    return (G + ref).astype(np.float32), rep


# ================================================================ tiles
def on_mains():
    try:
        return 'AC Power' in subprocess.run(['pmset', '-g', 'batt'], capture_output=True, text=True).stdout
    except Exception:
        return True


TEX_GEN = 4        # raise when make_textures changes: the generated textures are written again


def shared_tex(B):
    """One tex/ for every block, beside the block folders (src_assets/innerstad/world/tex/), and the block's own tex a
    link to it: the region folder still has a tex/, and the tiles' GLBs point at ../../tex/ (share_uris), so a browser
    fetches a texture once for all blocks."""
    shared = os.path.join(os.path.dirname(B['assets']), 'tex')
    own = os.path.join(B['assets'], 'tex')
    os.makedirs(shared, exist_ok=True)
    if os.path.isdir(own) and not os.path.islink(own):      # a block built before the textures were shared
        for fn in os.listdir(own):
            if not os.path.exists(os.path.join(shared, fn)):
                shutil.move(os.path.join(own, fn), os.path.join(shared, fn))
        shutil.rmtree(own)
    if not os.path.islink(own):
        os.symlink(os.path.join('..', 'tex'), own)
    for rel in ('web/public/assets/city/tex', 'web/public/assets/regions/skeppsholmen/tex'):
        for fn in os.listdir(os.path.join(ROOT, rel)):
            if not os.path.exists(os.path.join(shared, fn)):
                shutil.copyfile(os.path.join(ROOT, rel, fn), os.path.join(shared, fn))
    mark = os.path.join(shared, 'generated.json')
    if not os.path.exists(mark) or json.load(open(mark)).get('gen') != TEX_GEN:
        json.dump(dict(gen=TEX_GEN, files=make_textures(shared), by='tools/innerstad/build_block.py make_textures'), open(mark, 'w'))
    return shared


def make_textures(out):
    """Textures drawn here (nothing fetched, nothing photographed): the window atlas for windows that are one face."""
    rnd = random.Random(7)
    W, N = 128, (4, 2)
    im = Image.new('RGB', (W * N[0], W * N[1]), (255, 255, 255))
    d = ImageDraw.Draw(im)

    def glass(x0, y0, x1, y1, curtain=0, blind=0.0):
        for y in range(y0, y1):               # the sky in the pane: lighter at the top
            t = (y - y0) / max(1, y1 - y0 - 1)
            d.line([(x0, y), (x1 - 1, y)], fill=(int(128 - 62 * t), int(142 - 64 * t), int(156 - 66 * t)))
        if curtain:                            # a pale curtain drawn to one side
            cw = int((x1 - x0) * 0.34)
            xs = range(x0, x0 + cw) if curtain > 0 else range(x1 - cw, x1)
            for x in xs:
                t = abs(x - (x0 if curtain > 0 else x1 - 1)) / cw
                d.line([(x, y0), (x, y1 - 1)], fill=(int(208 - 60 * t), int(203 - 60 * t), int(190 - 58 * t)))
        if blind:
            yb = y0 + int((y1 - y0) * blind)
            d.rectangle([x0, y0, x1 - 1, yb], fill=(212, 206, 194))
            for y in range(y0 + 3, yb, 4):
                d.line([(x0, y), (x1 - 1, y)], fill=(186, 180, 168))

    def window(k, kind, curtain=0, blind=0.0):
        X, Y = (k % N[0]) * W, (k // N[0]) * W
        sill, fw = 5, 8
        gx0, gy0, gx1, gy1 = X + fw, Y + fw, X + W - fw, Y + W - sill - fw
        if kind == 'stone':                    # two casements with three panes each
            mid = X + W // 2
            for a_, b_ in ((gx0, mid - 3), (mid + 3, gx1)):
                glass(a_, gy0, b_, gy1, curtain if a_ == gx0 else 0, blind)
                for kk in (1, 2):
                    yb = gy0 + (gy1 - gy0) * kk // 3
                    d.rectangle([a_, yb - 1, b_ - 1, yb + 1], fill=(255, 255, 255))
        elif kind == 'funkis':                 # one wide pane and one narrow, no bars
            sp = X + int(W * 0.64)
            glass(gx0, gy0, sp - 3, gy1, curtain, blind)
            glass(sp + 3, gy0, gx1, gy1, 0, blind)
        elif kind == 'band':                   # one pane in a thin frame
            glass(X + 4, Y + 4, X + W - 4, Y + W - sill - 4, curtain, blind)
        elif kind == 'wood':                   # small panes, two by three, thick bars
            mid = X + W // 2
            for a_, b_ in ((gx0, mid - 4), (mid + 4, gx1)):
                glass(a_, gy0, b_, gy1, curtain if a_ == gx0 else 0, 0.0)
                for kk in (1, 2):
                    yb = gy0 + (gy1 - gy0) * kk // 3
                    d.rectangle([a_, yb - 2, b_ - 1, yb + 2], fill=(255, 255, 255))
        d.rectangle([X, Y, X + W - 1, Y + 1], fill=(168, 168, 168))                    # the reveal's shade along the top
        d.rectangle([X, Y + W - sill, X + W - 1, Y + W - 1], fill=(120, 122, 124))     # the sill
        d.line([(X, Y + W - sill), (X + W - 1, Y + W - sill)], fill=(176, 178, 180))

    window(1, 'stone')
    window(2, 'stone', curtain=1)
    window(3, 'stone', blind=0.45)
    window(4, 'funkis')
    window(5, 'funkis', curtain=1)
    window(6, 'band', blind=0.3)
    window(7, 'wood', curtain=-1)
    px = im.load()
    for y in range(im.size[1]):                 # a little grain, so that the panes are not flat
        for x in range(W, im.size[0]) if y < W else range(im.size[0]):
            r_, g_, b_ = px[x, y]
            if r_ < 240:
                n = rnd.randint(-4, 4)
                px[x, y] = (max(0, min(255, r_ + n)), max(0, min(255, g_ + n)), max(0, min(255, b_ + n)))
    im.save(os.path.join(out, 'window_face.webp'), 'WEBP', quality=92, method=6)
    made = ['window_face.webp']
    # from Poly Haven's CC0 maps already fetched for the project (src_assets/polyhaven): the pavement's concrete slabs
    # as they are, and bare granite from Lichen Rock taken to grey (Stockholm's rock is grey, the map is brown)
    ph = os.path.join(ROOT, 'src_assets', 'polyhaven')
    p_ = os.path.join(ph, 'concrete_pavement', 'diff.jpg')
    if os.path.exists(p_):
        # lightened and taken towards grey: the kerb and the lane paint share this texture at full vertex colour,
        # the pavement is taken down by its own (region_block.py GROUND_COL)
        s_ = np.asarray(Image.open(p_).convert('RGB').resize((1024, 1024), Image.LANCZOS), np.float32) / 255
        s_ = np.clip(s_ * np.array([1.27, 1.36, 1.48], np.float32), 0, 1)
        Image.fromarray((s_ * 255).astype(np.uint8)).save(os.path.join(out, 'slabs_diff.webp'), 'WEBP', quality=88, method=6)
        made.append('slabs_diff.webp')
    p_ = os.path.join(ph, 'lichen_rock', 'diff.jpg')
    if os.path.exists(p_):
        a_ = np.asarray(Image.open(p_).convert('RGB').resize((1024, 1024), Image.LANCZOS), np.float32) / 255
        lum = a_ @ np.array([0.3, 0.55, 0.15], np.float32)
        lum = 0.48 + (lum - lum.mean()) * 1.1                     # mean 0.48 sRGB: weathered grey granite
        g_ = np.clip(lum[..., None] * np.array([1.0, 0.985, 0.95], np.float32) * 0.8 + a_ * 0.2, 0, 1)
        Image.fromarray((g_ * 255).astype(np.uint8)).save(os.path.join(out, 'rock_diff.webp'), 'WEBP', quality=88, method=6)
        made.append('rock_diff.webp')
    return made


def share_uris(TB, path):
    """The tile's images point at the shared tex/ one level above the block (post_tile wrote ../tex/)."""
    j, rest = TB.read_glb(path)
    n = 0
    for im in j.get('images', []):
        if im.get('uri', '').startswith('../tex/'):
            im['uri'] = '../' + im['uri']
            n += 1
    if n:
        TB.write_glb(path, j, rest)
    return n


def step_tiles(B, a):
    if not a.battery_ok and not on_mains():
        raise SystemExit('on battery: Blender builds run on mains power only (--battery-ok to override)')
    os.environ.update(region_env(B, a.light))
    import build_city_tiles as TB       # reads DINO_REGION and DINO_REGION_ASSETS when imported
    plan = json.load(open(B['plan']))
    by = {t['id']: t for t in plan['tiles']}
    ids = a.only.split(',') if a.only else list(by)
    hx, hz = plan['hero'][0], -plan['hero'][1]
    ids.sort(key=lambda i: (by[i]['x0'] + 32 - hx) ** 2 + (by[i]['z0'] + 32 - hz) ** 2)
    os.makedirs(B['tiles_cache'], exist_ok=True)
    if not a.only:
        # what an earlier plan built and this one does not have (land that became water): off the disk, so that the
        # block's folder holds the plan's tiles and nothing else
        gone = 0
        td, ld = os.path.join(B['assets'], 'tiles'), os.path.join(B['assets'], 'lm')
        for f in (os.listdir(td) if os.path.isdir(td) else []):
            if f.endswith('.glb') and f[:-4] not in by:
                os.remove(os.path.join(td, f))
                gone += 1
        for d in (os.listdir(ld) if os.path.isdir(ld) else []):
            if d.startswith('t') and d not in by and os.path.isdir(os.path.join(ld, d)):
                shutil.rmtree(os.path.join(ld, d))
        for d in os.listdir(B['tiles_cache']):
            if d.startswith('t') and d not in by and os.path.isdir(os.path.join(B['tiles_cache'], d)):
                shutil.rmtree(os.path.join(B['tiles_cache'], d))
        if gone:
            log(f'{gone} tiles of an earlier plan removed from {td}')
    logf = open(os.path.join(B['tiles_cache'], 'build_log.jsonl'), 'a')
    lock = threading.Lock()
    shared_tex(B)
    env = dict(os.environ)
    # Blender runs a frozen copy of the region module: the file can be edited while a block builds
    run_mod = os.path.join(B['cache'], 'region_block_run.py')
    shutil.copyfile(os.path.join(HERE, 'region_block.py'), run_mod)
    env.update(DINO_REGION_MODULE=run_mod, DINO_BLOCK_ROOT=ROOT)
    # what a tile is built from: the region module, the plan and the build's settings. A tile built from the same is
    # kept (a run that was interrupted goes on where it stopped); anything else is built again, no --force needed.
    import hashlib
    sig = hashlib.sha1(open(run_mod, 'rb').read() + open(B['plan'], 'rb').read()
                       + f'{a.light}|{a.windows}|{a.density}|{a.samples}'.encode()).hexdigest()[:16]
    if a.windows:
        env['DINO_BLOCK_WINDOWS'] = a.windows
    cmd0 = [BLENDER, '-b', '-P', os.path.join(ROOT, 'blender', 'city_build.py'), '--', '--density', str(a.density), '--samples', str(a.samples)]
    if a.light == 'none':
        cmd0.append('--no-bake')
    done_n = [0]

    def one(tid):
        d = os.path.join(B['tiles_cache'], tid)
        tj, glb, pj = os.path.join(d, 'tile.json'), os.path.join(d, f'{tid}.glb'), os.path.join(d, 'post.json')
        sf = os.path.join(d, 'built_from.txt')
        built = os.path.exists(tj) and os.path.exists(glb) and os.path.exists(sf) and open(sf).read().strip() == sig
        rec = dict(tile=tid, light=a.light, attempts=0, ok=True, at=time.strftime('%H:%M:%S'))
        t0 = time.time()
        if a.force or not built:
            os.makedirs(d, exist_ok=True)
            for f in (tj, pj):
                if os.path.exists(f):
                    os.remove(f)
            ok = False
            for attempt in range(1, 4):
                rec['attempts'] = attempt
                with open(os.path.join(d, 'blender.log'), 'w') as f:
                    try:
                        r = subprocess.run(cmd0 + ['--tile', tid], stdout=f, stderr=subprocess.STDOUT, env=env, timeout=a.timeout)
                        ok = r.returncode == 0 and os.path.exists(tj)
                    except subprocess.TimeoutExpired:
                        rec['timeout'] = True
                if ok:
                    break
                # keep the failed attempt's log: the next attempt writes over blender.log (two tiles of block (0, 1) failed once, cause unknown)
                os.replace(os.path.join(d, 'blender.log'), os.path.join(d, f'blender.log.failed{attempt}'))
                rec.setdefault('failed_logs', []).append(f'blender.log.failed{attempt}')
            rec['ok'] = ok
            if ok:
                open(sf, 'w').write(sig)
            elif os.path.exists(sf):
                os.remove(sf)
            rec['blender_wall_s'] = round(time.time() - t0, 1)
        if rec['ok'] and (a.force or not os.path.exists(pj) or rec['attempts']):
            try:
                p = TB.post_tile(tid)
                share_uris(TB, os.path.join(B['assets'], 'tiles', f'{tid}.glb'))
                rec.update(blender_s=p['build_seconds'], post_s=p['post_seconds'], glb_kb=p['glb_bytes'] // 1024, lm_kb=p['lm_bytes'] // 1024,
                           tris=p['triangles'], calls=p['drawcalls'])
            except SystemExit as e:
                rec.update(ok=False, post_error=str(e)[:300])
        with lock:
            done_n[0] += 1
            rec['n'] = f'{done_n[0]}/{len(ids)}'
            logf.write(json.dumps(rec) + '\n')
            logf.flush()
            if rec['attempts'] or not rec['ok']:
                log(json.dumps(rec))
        return rec
    t_all = time.time()
    with ThreadPoolExecutor(max_workers=a.jobs) as ex:
        recs = list(ex.map(one, ids))
    man = TB.write_manifest()
    man['block'] = dict(json.load(open(os.path.join(B['assets'], 'city.json')))['block'], light=a.light, density=a.density, samples=a.samples)
    json.dump(man, open(os.path.join(B['assets'], 'manifest.json'), 'w'), indent=1, ensure_ascii=False)
    bad = [r['tile'] for r in recs if not r['ok']]
    lap(f"tiles: {len(recs)} asked, {sum(1 for r in recs if r['attempts'])} built now, {sum(1 for r in recs if r['attempts'] > 1)} needed a retry, "
        f"failed {bad}; wall time {time.time() - t_all:.0f} s with {a.jobs} at a time")


# ================================================================ the judges
def stat(v):
    v = sorted(v)
    return dict(min=v[0], median=v[len(v) // 2], max=v[-1], sum=round(sum(v), 1)) if v else {}


def steps_from(mask, start, goal):
    """Steps over 4-neighbours from start to every cell reached before the goal is (-1: not reached). The front is a
    list of cells, so a walk of a kilometre over millions of cells takes seconds."""
    H, W = mask.shape
    dist = np.full(mask.shape, -1, np.int32)
    dist[start] = 0
    fi, fj = np.array([start[0]]), np.array([start[1]])
    step = 0
    while len(fi) and dist[goal] < 0:
        step += 1
        ni = np.concatenate([fi + 1, fi - 1, fi, fi])
        nj = np.concatenate([fj, fj, fj + 1, fj - 1])
        ok = (ni >= 0) & (ni < H) & (nj >= 0) & (nj < W)
        ni, nj = ni[ok], nj[ok]
        ok = mask[ni, nj] & (dist[ni, nj] < 0)
        flat = np.unique(ni[ok] * W + nj[ok])
        fi, fj = flat // W, flat % W
        dist[fi, fj] = step
    return dist


def step_check(B, a):
    out = {}
    man_p = os.path.join(B['assets'], 'manifest.json')
    city = json.load(open(os.path.join(B['assets'], 'city.json')))
    if os.path.exists(man_p):
        man = json.load(open(man_p))
        T = man['tiles']
        n_plan = len(city['tiles']['list'])
        size = [t['glb_bytes'] + t['lm_bytes'] for t in T]
        lm_files = sum(len(t['lm']) for t in T)
        runs = [json.loads(l) for l in open(os.path.join(B['tiles_cache'], 'build_log.jsonl'))] if os.path.exists(os.path.join(B['tiles_cache'], 'build_log.jsonl')) else []
        last = {}
        for r in runs:                       # the log keeps every run: the numbers are of the latest build of each tile
            if r.get('attempts'):
                last[r['tile']] = r
        built = list(last.values())
        out['numbers'] = dict(
            tiles=f'{len(T)} of {n_plan}', triangles=stat([t['triangles'] for t in T]), drawcalls=stat([t['drawcalls'] for t in T]),
            glb_bytes=stat([t['glb_bytes'] for t in T]), lm_bytes=stat([t['lm_bytes'] for t in T]), lm_files=lm_files,
            packed_bytes_per_tile=stat(size), blender_seconds=stat([t['build_seconds'] for t in T]),
            builds=len(built), retried=sum(1 for r in built if r['attempts'] > 1), extra_attempts=sum(r['attempts'] - 1 for r in built),
            failed=sorted({r['tile'] for r in runs if not r['ok']} - {t['id'] for t in T}),
            over_target=dict(triangles=sum(1 for t in T if t['triangles'] > TARGET['tris']), drawcalls=sum(1 for t in T if t['drawcalls'] > TARGET['calls']),
                             bytes=sum(1 for s in size if s > TARGET['bytes'])),
            light=man.get('block', {}).get('light'))
        N = out['numbers']
        print('== TAL PER DEL (manifestet) ==')
        print(f"delar {N['tiles']}; ljus: {N['light']}")
        print(f"trianglar   min {N['triangles']['min']}  median {N['triangles']['median']}  max {N['triangles']['max']}  summa {N['triangles']['sum']:.0f}"
              f"   | Gamla stan median {GS['tri_med']} max {GS['tri_max']} summa {GS['tris']} | mål {TARGET['tris']}: {N['over_target']['triangles']} delar över")
        print(f"ritanrop    min {N['drawcalls']['min']}  median {N['drawcalls']['median']}  max {N['drawcalls']['max']}  summa {N['drawcalls']['sum']:.0f}"
              f"   | Gamla stan median {GS['call_med']} max {GS['call_max']} summa {GS['calls']} | mål {TARGET['calls']}: {N['over_target']['drawcalls']} delar över")
        print(f"byte glb    min {N['glb_bytes']['min']}  median {N['glb_bytes']['median']}  max {N['glb_bytes']['max']}  summa {N['glb_bytes']['sum'] / 1e6:.1f} MB"
              f"   | Gamla stan summa {GS['glb'] / 1e6:.1f} MB")
        print(f"byte ljus   min {N['lm_bytes']['min']}  median {N['lm_bytes']['median']}  max {N['lm_bytes']['max']}  summa {N['lm_bytes']['sum'] / 1e6:.2f} MB i {lm_files} filer"
              f"   | Gamla stan {GS['lm'] / 1e6:.1f} MB i {GS['lm_files']} filer")
        print(f"packad del  min {N['packed_bytes_per_tile']['min']}  median {N['packed_bytes_per_tile']['median']}  max {N['packed_bytes_per_tile']['max']}"
              f"   | mål {TARGET['bytes']}: {N['over_target']['bytes']} delar över")
        print(f"Blender s   min {N['blender_seconds']['min']}  median {N['blender_seconds']['median']}  max {N['blender_seconds']['max']}  summa {N['blender_seconds']['sum']:.0f}"
              f"   | Gamla stan median {GS['blender_med']}")
        print(f"körningar {N['builds']}, delar som behövde nytt försök {N['retried']} ({N['extra_attempts']} extra försök), misslyckade {N['failed']}")
        # ---- what the region module counted while it built: roofs per mass (a house or a building part), barriers
        roofs, bars, far = {}, {}, 0
        for t in T:
            tp = os.path.join(B['tiles_cache'], t['id'], 'tile.json')
            rg = (json.load(open(tp)).get('region') or {}) if os.path.exists(tp) else {}
            roofs.update(rg.get('roofs') or {})
            far += rg.get('windows_far') or 0
            for k, v in (rg.get('barriers') or {}).items():
                bars[k] = bars.get(k, 0.0) + v
        rc = {}
        for v in roofs.values():
            rc[v] = rc.get(v, 0) + 1
        out['roofs'] = dict(sorted(rc.items(), key=lambda kv: -kv[1]))
        out['barriers_m'] = {k: round(v) for k, v in sorted(bars.items())}
        out['windows_far'] = far
        print('== TAK, STAKET, FÖNSTER (räknat i bygget) ==')
        print(f"tak per huskropp ({len(roofs)}): " + ', '.join(f'{k} {v}' for k, v in out['roofs'].items()))
        print('murar och staket, meter: ' + ', '.join(f'{k} {v}' for k, v in out['barriers_m'].items()))
        print(f'fönster som en yta (över första våningen ovan bottenvåningen): {far}')
    ck = json.load(open(B['checks'])) if os.path.exists(B['checks']) else {}
    if ck.get('house_kinds'):
        out['house_kinds'] = ck['house_kinds']
        print('== HUSSLAG (planen, blockets egna hus) ==')
        tot_ = sum(ck['house_kinds']['n'].values())
        for k_, n_ in ck['house_kinds']['n'].items():
            print(f"{k_:10s} {n_:4d} ({100 * n_ / max(1, tot_):.0f} %)  " + '; '.join(f'{s_}: {c_}' for s_, c_ in sorted(ck['house_kinds']['by_rule'][k_].items(), key=lambda kv: -kv[1])))
    if ck.get('ground'):
        g_ = ck['ground']
        out['ground'] = g_
        print('== MARK (planen) ==')
        print('ytor m2: ' + ', '.join(f'{k} {v}' for k, v in g_['m2'].items()))
        print(f"körbana {g_['carriageway_m2']} m2 ur {g_['car_ways']} vägar, {g_['junction_discs']} korsningar slutna; "
              f"körfältslinjer på {g_['marks']['ways_with_lanes']} vägar med lanes>=2: {g_['marks']['dashes']} streck, {g_['marks']['paint_m']} m färg")
    tj_p = os.path.join(B['assets'], 'terrain.json')
    if os.path.exists(tj_p):
        tj = json.load(open(tj_p))
        gr = np.fromfile(os.path.join(B['assets'], tj['bin']), '<u2').reshape(tj['h'], tj['w'], len(tj['channels']))[..., 0] * tj['scale'] + tj['offset']
        gz_, gx_ = np.gradient(ndimage.gaussian_filter(gr, 1.0), tj['cell'])
        sl = np.hypot(gx_, gz_)
        nv_ = json.load(open(os.path.join(B['assets'], 'city.json')))['nav']
        R_ = np.array(Image.open(os.path.join(B['assets'], 'nav.png')))
        jj, ii = np.nonzero(R_ & nv_['bits']['hero'])
        sx = np.clip(((nv_['origin'][0] + (ii + 0.5) * nv_['cell'] - tj['x0']) / tj['cell']).astype(int), 0, tj['w'] - 1)
        sz = np.clip(((nv_['origin'][1] + (jj + 0.5) * nv_['cell'] - tj['z0']) / tj['cell']).astype(int), 0, tj['h'] - 1)
        v_ = sl[sz, sx]
        a_ = nv_['cell'] ** 2
        s_ = dict(walkable_m2=round(len(v_) * a_), over_18deg_m2=round(float((v_ >= GRASS_SLOPE).sum()) * a_),
                  over_31deg_m2=round(float((v_ >= ROCK_SLOPE).sum()) * a_), over_45deg_m2=round(float((v_ >= 1.0).sum()) * a_),
                  steepest=round(float(v_.max()), 2) if len(v_) else None)
        out['slope'] = s_
        print('== LUTNING (gångbara celler mot höjdmodellen, ingen regel i navet) ==')
        print(f"gångbart {s_['walkable_m2']} m2; brantare än 18 grader {s_['over_18deg_m2']} m2, än 31 grader {s_['over_31deg_m2']} m2, "
              f"än 45 grader {s_['over_45deg_m2']} m2; brantast {s_['steepest']} (stigning per meter)")
    # ---- reachability and houses, from the files on disk
    nv = city['nav']
    R = np.array(Image.open(os.path.join(B['assets'], 'nav.png')))
    hero = (R & nv['bits']['hero']) > 0
    lab = BC.label4(hero)
    cnt = np.bincount(lab.ravel())
    cnt[0] = 0

    def cell(x, z):
        return int((z - nv['origin'][1]) // nv['cell']), int((x - nv['origin'][0]) // nv['cell'])
    hc = cell(*city['spawn']['hero']['pos'])
    main = lab == lab[hc]
    plan = json.load(open(B['plan']))
    im = Image.new('L', (nv['w'], nv['h']), 0)
    d = ImageDraw.Draw(im)
    for ring in plan['footprints'].values():
        if len(ring) >= 3:
            d.polygon([((x - nv['origin'][0]) / nv['cell'], (-y - nv['origin'][1]) / nv['cell']) for x, y in ring], fill=1)
    for p in plan['passages'] + plan['open_gaps']:
        d.polygon([((x - nv['origin'][0]) / nv['cell'], (-y - nv['origin'][1]) / nv['cell']) for x, y in p['poly']], fill=0)
    house = ndimage.binary_erosion(np.asarray(im) > 0, iterations=2)      # two cells in from the outline: the raster's edge is not the wall
    ck = json.load(open(B['checks']))
    sr = ck['streets_reached']
    dt = ndimage.distance_transform_edt(~hero) * nv['cell']      # any piece: reach across pieces is the world's, judged by the driver
    st_pts = st_ok = 0
    st_bad = []
    for s in city['streets']:
        bad = 0
        for x, z in s['polyline']:
            i, j = cell(x, z)
            if 0 <= i < nv['h'] and 0 <= j < nv['w']:
                st_pts += 1
                if dt[i, j] <= 1.5:
                    st_ok += 1
                else:
                    bad += 1
        if bad:
            st_bad.append((s['name'], bad, len(s['polyline'])))
    sizes_ = sorted((int(c) for c in cnt if c > 0), reverse=True)
    out['reach'] = dict(hero_start_walkable=bool(hero[hc]), components=int((cnt > 0).sum()), main_m2=round(float(main.sum()) * nv['cell'] ** 2),
                        walkable_outside_main_cells=int((hero & ~main).sum()), named_street_points=st_pts, named_street_points_reached=st_ok,
                        named_streets_with_misses=st_bad, osm_way_samples=sr['samples'], osm_way_samples_reached=sr['reached'],
                        osm_ways_with_misses=sr['ways_with_misses'], worst=sr['missed'][:12],
                        walkable_cells_inside_houses=int((hero & house).sum()),
                        pieces_m2=[round(c * nv['cell'] ** 2) for c in sizes_[:10]],
                        start_on_largest=bool(hero[hc] and sizes_ and int(cnt[lab[hc]]) == sizes_[0]))
    Rr = out['reach']
    print('== NÅBARHET (nav.png och city.json på disk) ==')
    print(f"starten gångbar: {Rr['hero_start_walkable']}; sammanhängande stycken i hjältens nav: {Rr['components']}; gångbara celler utanför startens stycke: {Rr['walkable_outside_main_cells']}")
    print(f"styckena i m2, störst först: {Rr['pieces_m2']}; starten på det största: {Rr['start_on_largest']}")
    print(f"namngivna gator (city.json streets): {Rr['named_street_points_reached']} av {Rr['named_street_points']} punkter inom 1,5 m från gångbar mark i något stycke; gator med missar: {Rr['named_streets_with_misses']}")
    print(f"alla gångbara OSM-vägar i blocket (provpunkt varje meter, inom 1,0 m): {Rr['osm_way_samples_reached']} av {Rr['osm_way_samples']}; vägar med missar: {Rr['osm_ways_with_misses']}")
    for m in Rr['worst']:
        print(f"   miss: väg {m['way']} {m.get('name') or ''} ({m['highway']}) {m['missed']} av {m['samples']} punkter, först vid {m['at']}")
    print(f"gångbara celler inne i hus (två celler innanför konturen): {Rr['walkable_cells_inside_houses']}")
    # ---- the seam to each owner
    out['seams'] = []
    for s in city['block']['seams']:
        own = next(o for o in owners() if o['name'] == s['owner'])
        oc = json.load(open(os.path.join(own['dir'], 'city.json')))
        onv = oc['nav']
        O = (np.array(Image.open(os.path.join(own['dir'], 'nav.png'))) & onv['bits']['hero']) > 0
        c = nv['cell']
        wx0, wz0 = min(nv['origin'][0], onv['origin'][0]), min(nv['origin'][1], onv['origin'][1])
        wx1 = max(nv['origin'][0] + nv['w'] * c, onv['origin'][0] + onv['w'] * c)
        wz1 = max(nv['origin'][1] + nv['h'] * c, onv['origin'][1] + onv['h'] * c)
        Wn, Hn = int(round((wx1 - wx0) / c)), int(round((wz1 - wz0) / c))
        A, Bm = np.zeros((Hn, Wn), bool), np.zeros((Hn, Wn), bool)
        oi, oj = int(round((onv['origin'][1] - wz0) / c)), int(round((onv['origin'][0] - wx0) / c))
        A[oi:oi + onv['h'], oj:oj + onv['w']] = O
        bi, bj = int(round((nv['origin'][1] - wz0) / c)), int(round((nv['origin'][0] - wx0) / c))
        Bm[bi:bi + nv['h'], bj:bj + nv['w']] = hero
        both = A & Bm
        lu = BC.label4(A | Bm)

        def nearest(mask, x, z):
            ii, jj = np.nonzero(mask)
            k = int(np.argmin((wx0 + (jj + 0.5) * c - x) ** 2 + (wz0 + (ii + 0.5) * c - z) ** 2))
            return int(ii[k]), int(jj[k]), [round(float(wx0 + (jj[k] + 0.5) * c), 2), round(float(wz0 + (ii[k] + 0.5) * c), 2)]
        fx, fz = (float(v) for v in a.seam_from.split(',')) if a.seam_from else oc['spawn']['hero']['pos']
        tx, tz = (float(v) for v in a.seam_to.split(',')) if a.seam_to else city['spawn']['hero']['pos']
        ai, aj, ap = nearest(A & ~Bm, fx, fz)
        ti, tj, tp = nearest(Bm & ~A, tx, tz)
        conn = bool(lu[ai, aj] == lu[ti, tj] != 0)
        ii, jj = np.nonzero(both & (lu == lu[ti, tj]))
        rec = dict(owner=s['owner'], frm=ap, to=tp, connected=conn, overlap_cells=int(both.sum()), overlap_cells_on_the_path_piece=int(len(ii)))
        if len(ii):
            xs, zs = wx0 + (jj + 0.5) * c, wz0 + (ii + 0.5) * c
            rec.update(overlap_bounds=[round(float(xs.min()), 1), round(float(zs.min()), 1), round(float(xs.max()), 1), round(float(zs.max()), 1)],
                       overlap_centre=[round(float(xs.mean()), 1), round(float(zs.mean()), 1)])
            # where the hand-over happens: the overlap cells on the shortest walk, by steps from the owner's side
            sub = lu == lu[ti, tj]
            r0, r1 = max(0, min(ai, ti, int(ii.min())) - 400), min(Hn, max(ai, ti, int(ii.max())) + 400)
            c0, c1 = max(0, min(aj, tj, int(jj.min())) - 400), min(Wn, max(aj, tj, int(jj.max())) + 400)
            m = sub[r0:r1, c0:c1]
            dist = np.full(m.shape, -1, np.int32)
            if m[ai - r0, aj - c0]:
                dist = steps_from(m, (ai - r0, aj - c0), (ti - r0, tj - c0))
                if dist[ti - r0, tj - c0] >= 0:
                    i, j = ti - r0, tj - c0
                    path = [(i, j)]
                    while dist[i, j] > 0:
                        for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                            p, q = i + di, j + dj
                            if 0 <= p < m.shape[0] and 0 <= q < m.shape[1] and dist[p, q] == dist[i, j] - 1:
                                i, j = p, q
                                break
                        path.append((i, j))
                    path = path[::-1]
                    on = [(p, q) for p, q in path if both[p + r0, q + c0]]
                    xy = lambda p, q: [round(float(wx0 + (q + c0 + 0.5) * c), 2), round(float(wz0 + (p + r0 + 0.5) * c), 2)]
                    rec.update(path_m=round(len(path) * c, 1), handover_first=xy(*on[0]) if on else None, handover_last=xy(*on[-1]) if on else None,
                               handover_cells_on_path=len(on))
        tb, to_ = json.load(open(os.path.join(B['assets'], 'terrain.json'))), json.load(open(os.path.join(own['dir'], 'terrain.json')))
        ii, jj = np.nonzero(both)
        if len(ii):
            xs, zs = wx0 + (jj + 0.5) * c, wz0 + (ii + 0.5) * c
            hs = []
            for t, d_ in ((tb, B['assets']), (to_, own['dir'])):
                raw = np.fromfile(os.path.join(d_, t['bin']), '<u2').reshape(t['h'], t['w'], -1)[..., 0] * t['scale'] + t.get('offset', 0.0)
                hs.append(raw[np.clip(((zs - t['z0']) / t['cell']).astype(int), 0, t['h'] - 1), np.clip(((xs - t['x0']) / t['cell']).astype(int), 0, t['w'] - 1)] + t['ref_m'])
            d = hs[0] - hs[1]
            rec['height_block_minus_owner_m'] = dict(min=round(float(d.min()), 2), median=round(float(np.median(d)), 2), max=round(float(d.max()), 2),
                                                     owner_median=round(float(np.median(hs[1])), 2))
        out['seams'].append(rec)
        print(f"== SÖMMEN mot {s['owner']} (de två navmaskerna hoplagda) ==")
        print(f"från {rec['frm']} (bara {s['owner']}s nav) till {rec['to']} (bara blockets nav): sammanhängande gångväg {rec['connected']}")
        print(f"celler gångbara i båda maskerna: {rec['overlap_cells']} ({rec['overlap_cells'] * c * c:.0f} m2), inom {rec.get('overlap_bounds')}, mitt {rec.get('overlap_centre')}")
        print(f"markhöjden i de gemensamma cellerna, blockets terräng minus {s['owner']}s (m): {rec.get('height_block_minus_owner_m')}")
        if not rec.get('path_m'):
            print('kortaste vägen: inte räknad (vägen lämnar fönstret på 100 m runt ändpunkterna och sömmen)')
        else:
            print(f"kortaste vägen {rec['path_m']} m (4-grannar); överlämningen sker mellan {rec['handover_first']} och {rec['handover_last']} ({rec['handover_cells_on_path']} celler av vägen i båda maskerna)")
    json.dump(out, open(os.path.join(B['cache'], 'judges.json'), 'w'), ensure_ascii=False, indent=1, default=str)
    shutil.copyfile(os.path.join(B['cache'], 'judges.json'), os.path.join(B['assets'], 'judges.json'))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('bx', type=int)
    ap.add_argument('bz', type=int)
    ap.add_argument('steps', nargs='*', default=['all'])
    ap.add_argument('--box')
    ap.add_argument('--name')
    ap.add_argument('--out')
    ap.add_argument('--fetch', action='store_true')
    ap.add_argument('--osm', choices=['auto', 'shared', 'overpass'], default='auto')
    ap.add_argument('--windows', choices=['far', 'light', 'full'], default=None)
    ap.add_argument('--jobs', type=int, default=6)
    ap.add_argument('--only')
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--light', choices=['ground', 'full', 'none'], default='ground')
    ap.add_argument('--density', type=float, default=2.0)
    ap.add_argument('--samples', type=int, default=128)
    ap.add_argument('--timeout', type=int, default=1500)
    ap.add_argument('--battery-ok', action='store_true')
    ap.add_argument('--seam-from')
    ap.add_argument('--seam-to')
    a = ap.parse_args()
    B = block_of(a)
    steps = ['plan', 'terrain', 'tiles', 'check'] if 'all' in a.steps else a.steps
    bad = [x for x in steps if x not in ('plan', 'terrain', 'tiles', 'check')]
    if bad:       # an option written after "--" (which a negative bx needs) is read as a step: say so instead of skipping it
        raise SystemExit(f'unknown step {bad}: options go before "--", as in  build_block.py --force -- -1 0 tiles')
    log(B['name'], 'box', [B['x0'], B['z0'], B['x1'], B['z1']], 'steps', steps, '->', B['assets'])
    for s in steps:
        dict(plan=step_plan, terrain=step_terrain, tiles=step_tiles, check=step_check)[s](B, a)


if __name__ == '__main__':
    main()
