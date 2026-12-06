"""Munkbroleden, the ground round the underground station, Kornhamnstorg's quay and Slussen as they are in 2026:
the data blender/landmarks/munkbro_slussen.py builds from (docs/munkbroleden-slussen.md).

    python3 -I tools/slice/munkbro_slussen.py        # blender/cache/munkbro_slussen.json

Source: OpenStreetMap (ODbL), src_assets/munkbro-slussen/osm_2026-12-05.json (Overpass, the data as of 2026-12-05).
Everything is in the game frame (x east, z south, metres). Each item says where it comes from in 'src': 'osm' (the
object's place is OSM's), 'foto' (read off the dated photos named in the document, about +-1 m), 'gissat' (general
knowledge of how such a street is furnished; the place is not evidenced).

  surfaces   polygons laid on the ground or at a height: asphalt, granite paving, wood, the basin's water
  marks      road markings: dashed and solid lines, zebra crossings
  walls      low walls, barriers and hoardings along a line
  rails      steel railings along a line
  points     lamps, trees, benches, shelters, bollards
  viaduct    Centralbron and the railway on the embankment beside the station
  slussen    the levels, the sitting steps, the basin, Slussbron
  cuts       ground the tiles leave out (the landmark lays its own)
  nav        closed ground: polygons, lines with a half width, discs
"""
import json
import math
import os
import sys

import numpy as np
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import unary_union

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'utseende'))
import common as UC  # noqa: E402

OSM = os.path.join(ROOT, 'src_assets', 'munkbro-slussen', 'osm_2026-12-05.json')
PLAN = os.path.join(ROOT, 'blender', 'cache', 'city_plan.json')
STATION = os.path.join(ROOT, 'blender', 'cache', 'tunnelbanan.json')
OUT = os.path.join(ROOT, 'blender', 'cache', 'munkbro_slussen.json')

# ---- Slussen's levels, metres over the low quays (the game's zero; the water lies 1.6 m under it)
LOW = 0.6            # Vattentorget and the quay under Slussbron: about half a metre over the water (foto)
UP = 3.4             # Slussplan, as the height model has the street
C0 = (87.0, 349.0)   # the quay level's cycle track (OSM way 1291160160) runs straight from here ...
C1 = (210.0, 406.0)  # ... to here; distances 'north of the track' are measured from this line
FLAT = 6.0           # m of level paving north of the track before the steps
STEP_N, STEP_RUN, = 7, 1.2          # seven sitting steps of 0.4 m (foto: seven to eight rows)
STEPS_X = (93.0, 168.0)             # the steps' extent along the track; east of it the bridge's abutment
ABUT_RUN = 1.0
BASIN = 1291160190
# ---- Slussbron (Guldbron): from its joint on Slussplan southwards
BR_A, BR_B = (192.5, 383.0), (133.5, 511.5)     # the axis: midway between OSM's two pavements
BR_HW = 21.5         # half width: 45 m with the cantilevers (Wikipedia; OSM's pavement centre lines are 36 m apart)
BR_SLOPE = 0.045     # up towards Södermalm (gissat from Södermalmstorg's level, 140 m on)
BR_END_Z = 464.0     # where the game's height field ends
# ---- the viaduct
DECK_N, DECK_S = 6.28, 5.86     # Centralbron's level where the backdrop's bridges meet the island (backdrop.json)
VIA_Z = (60.0, 300.0)
SPAN_Z = 252.0       # south of this the viaduct is a bridge on piers (see main)

CAR = ('trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'trunk_link', 'tertiary_link')


def r2(p):
    return [round(float(p[0]), 2), round(float(p[1]), 2)]


def ring_of(g):
    return [r2(p) for p in list(g.exterior.coords)[:-1]]


def polys(g):
    if g.is_empty:
        return []
    return [p for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Polygon' and p.area > 0.5]


def lines(g):
    if g.is_empty:
        return []
    return [p for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'LineString' and p.length > 0.3]


def resample(line, step):
    n = max(1, int(math.ceil(line.length / step)))
    return [line.interpolate(k / n, normalized=True).coords[0] for k in range(n + 1)]


def north_of_track(x, z):
    """Signed distance north of the quay level's cycle track at Slussen."""
    d = np.array(C1) - np.array(C0)
    d = d / np.linalg.norm(d)
    n = np.array([d[1], -d[0]])
    if n[1] > 0:
        n = -n
    return (np.asarray(x) - C0[0]) * n[0] + (np.asarray(z) - C0[1]) * n[1]


def up_level(x):
    """Slussplan's level; west of x 110 the street falls to Kornhamnstorg's quay."""
    return LOW + (UP - LOW) * np.clip((np.asarray(x, float) - 78.0) / 32.0, 0, 1)


def slussen_level(x, z):
    """The designed ground at Slussen south of the street (tools/terrain/build_terrain.py lays it in the height field)."""
    x, z = np.asarray(x, float), np.asarray(z, float)
    dn = north_of_track(x, z)
    k = np.clip((x - STEPS_X[1]) / 1.0, 0, 1)
    run = STEP_N * STEP_RUN * (1 - k) + ABUT_RUN * k
    t = np.clip((dn - FLAT) / run, 0, 1)
    return LOW + (up_level(x) - LOW) * t


def main():
    d = json.load(open(OSM))
    N, W, tagged = {}, {}, []
    for e in d['elements']:
        if e['type'] == 'node':
            N[e['id']] = UC.ll2xy(e['lat'], e['lon'])
            N[e['id']] = (N[e['id']][0], -N[e['id']][1])
            if e.get('tags'):
                tagged.append((e['id'], e['tags']))
        elif e['type'] == 'way' and (e['id'] not in W or 'tags' in e):
            W[e['id']] = e
    way = lambda i: LineString([N[k] for k in W[i]['nodes'] if k in N])
    plan = json.load(open(PLAN))
    isl = Polygon([(x, -y) for x, y in plan['island']]).buffer(0)
    houses = unary_union([Polygon([(x, -y) for x, y in o['poly']]).buffer(0) for o in plan['outlines']])
    st = json.load(open(STATION))
    roof = Polygon([(x, -y) for x, y in st['roof']['ring']]).buffer(0)
    zone = None      # set below, when the street's lines are read
    out = dict(source='OpenStreetMap (ODbL) via Overpass, osm_base ' + str(d.get('osm3s', {}).get('timestamp_osm_base')),
               levels=dict(low=LOW, up=UP, c0=C0, c1=C1, flat=FLAT, step_n=STEP_N, step_run=STEP_RUN, steps_x=STEPS_X,
                           abut_run=ABUT_RUN),
               surfaces=[], marks=[], walls=[], rails=[], points=[], cuts=[], nav=dict(polys=[], lines=[], discs=[]))
    S, M, WL, RL, PT, NAV = out['surfaces'], out['marks'], out['walls'], out['rails'], out['points'], out['nav']

    zone = unary_union([way(1126693172).buffer(28), way(1126693174).buffer(28), box(-300, 60, -170, 300), box(60, 300, 240, 470)]).intersection(box(-320, -62, 260, 480))

    # ================================================================ the viaduct
    cb = [w for w in W.values() if (w.get('tags') or {}).get('name') == 'Centralbron' and (w.get('tags') or {}).get('highway') == 'trunk']
    rl = [w for w in W.values() if (w.get('tags') or {}).get('railway') == 'rail']
    zbox = box(-330, VIA_Z[0], -120, VIA_Z[1])
    road = unary_union([way(w['id']).buffer(5.9, cap_style=2) for w in cb]).intersection(zbox)
    rail = unary_union([way(w['id']).buffer(2.9, cap_style=2) for w in rl]).intersection(zbox)
    deck = unary_union([road, rail]).buffer(3.0, join_style=2).buffer(-3.0, join_style=2)
    deck = deck.intersection(isl).difference(roof.buffer(0.05)).buffer(-0.4).buffer(0.4).simplify(0.15)
    deck = max(polys(deck), key=lambda g: g.area)
    lvl = lambda z: DECK_N + (DECK_S - DECK_N) * float(np.clip((z - 90.0) / 180.0, 0, 1))
    via = dict(ring=ring_of(deck), deck_n=DECK_N, deck_s=DECK_S, z_n=90.0, z_s=270.0, src='osm',
               road=[ring_of(g) for g in polys(road.intersection(deck))],
               rail=[ring_of(g) for g in polys(rail.intersection(deck).difference(road))],
               lanes=[], tracks=[], edges=[], portals=[])
    for w in cb:
        ln = way(w['id'])
        for off, kind in ((-1.75, 'dash'), (1.75, 'dash'), (-5.3, 'solid'), (5.3, 'solid')):
            for g in lines(ln.parallel_offset(abs(off), 'left' if off > 0 else 'right').intersection(deck.buffer(-0.3))):
                via['lanes'].append(dict(kind=kind, pts=[r2(p) for p in resample(g, 3.0)]))
    for w in rl:
        ln = way(w['id'])
        for g in lines(ln.intersection(deck.buffer(-0.5))):
            via['tracks'].append([r2(p) for p in resample(g, 4.0)])
            n = int(g.length // 45)
            for k in range(n):          # the overhead line's portals: there are such, their places are not evidenced
                p = g.interpolate((k + 0.5) * 45.0)
                q = g.interpolate((k + 0.5) * 45.0 + 1.0)
                via['portals'].append(dict(at=r2(p.coords[0]), dir=r2((q.x - p.x, q.y - p.y)), src='gissat'))
    # The south end is a bridge on piers, not an embankment: Munkbrohamnen's quay goes under it to Mälartorget (OSM's
    # footways round the island's tip; the height model has the ground low there). North of SPAN_Z the deck stands on
    # the walled embankment ('solid'); south of it the ground is left as it is and she walks under the deck.
    solid = max(polys(deck.intersection(box(-400, -100, 0, SPAN_Z))), key=lambda g: g.area)
    span = unary_union(polys(deck.difference(solid.buffer(0.01))))
    via['solid'] = ring_of(solid)
    via['span'] = [ring_of(g) for g in polys(span)]
    via['span_z'] = SPAN_Z
    via['span_edges'] = []
    for g in polys(span):
        c = list(g.exterior.segmentize(4.0).coords)
        for p, q in zip(c, c[1:]):
            m = Point((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
            if solid.distance(m) > 0.5 and isl.exterior.distance(m) > 1.2 and roof.distance(m) > 0.8:
                via['span_edges'].append(dict(a=r2(p), b=r2(q)))
    via['piers'] = []
    for w in cb + rl:
        ln = way(w['id']).intersection(span.buffer(-1.5))
        for g in lines(ln):
            if g.length > 6:
                via['piers'].append(r2(g.interpolate(0.5, normalized=True).coords[0]))
    deck_all, deck = deck, solid
    # the deck's edge: towards the open (a wall down to the ground and a parapet), where the bridge goes on (no wall
    # over the deck: the backdrop's bridge continues there) and against the station (nothing)
    ext = list(deck.exterior.coords)
    edge_isl = isl.exterior
    for a, b in zip(ext, ext[1:]):
        seg = LineString([a, b])
        if seg.length < 0.05:
            continue
        for g in [seg.segmentize(4.0)]:
            c = list(g.coords)
            for p, q in zip(c, c[1:]):
                m = Point((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
                kind = 'station' if roof.distance(m) < 0.8 else 'end' if edge_isl.distance(m) < 1.2 or span.distance(m) < 0.5 else 'open'
                via['edges'].append(dict(a=r2(p), b=r2(q), kind=kind))
    out['viaduct'] = via
    out['cuts'].append(ring_of(deck))
    NAV['polys'].append(dict(what='viadukten', ring=ring_of(deck.buffer(0.3))))
    for p in via['piers']:
        NAV['discs'].append(dict(what='viaduktens pelare', at=p, r=0.7))
    deck = deck_all

    # ================================================================ Munkbroleden: markings
    A, B = way(1126693172), way(1126693174)
    mid, cur = [], []
    for p in resample(A, 1.0):
        q = B.interpolate(B.project(Point(p)))
        dd = math.hypot(p[0] - q.x, p[1] - q.y)
        m = ((p[0] + q.x) / 2, (p[1] + q.y) / 2)
        if 2.0 < dd < 6.5 and isl.contains(Point(m)) and not houses.buffer(1).contains(Point(m)):
            cur.append(m)
        else:
            if len(cur) > 6:
                mid.append(cur)
            cur = []
    if len(cur) > 6:
        mid.append(cur)
    for c in mid:
        M.append(dict(kind='dash', w=0.12, dash=3.0, gap=6.0, pts=[r2(p) for p in c], src='osm+foto'))
    # ---- the cycle tracks (second round, 2026-12-05): OSM's cycleways on the island, at the tagged width (else 2.5 m).
    # Edge lines and bicycle symbols everywhere, a dashed centre line on the two way ones (Mapillary 2021-06-04 and
    # 2021-09-16 north of the station, 2024-07-16 at Mälartorget). From the station's south end to Slussen the track
    # is red asphalt (Mapillary 2024-08-06 Kornhamnstorg, 2024-07-16 Mälartorget; between the two photos it is
    # extrapolated); north of the station it is a painted lane of the grey street.
    asph0 = unary_union([Polygon(c[0], c[1:]).buffer(0) for c in json.load(open(os.path.join(ROOT, 'src_assets', 'utseende', 'asphalt.json')))['polygons']])
    asph0 = unary_union([Polygon([(x, -y) for x, y in g.exterior.coords], [[(x, -y) for x, y in h.coords] for h in g.interiors])
                         for g in (asph0.geoms if hasattr(asph0, 'geoms') else [asph0])])
    RED_BOX = box(-150, 215, -30, 330)
    sl_box = box(74, 318, 214, 470)          # Slussen's designed ground: its track was laid in the first round
    ncyc = 0
    for w in W.values():
        t = w.get('tags') or {}
        if t.get('highway') != 'cycleway' or t.get('bridge') or t.get('tunnel') or t.get('surface') not in ('asphalt', None) or len(w['nodes']) < 2:
            continue
        ln = way(w['id'])
        if not ln.intersects(zone):
            continue
        try:
            wd = float(str(t.get('width')).replace(',', '.'))
        except ValueError:
            wd = 2.5
        two = t.get('oneway') != 'yes'
        for g in lines(ln.intersection(isl.buffer(-0.5)).intersection(zone).difference(deck.buffer(1)).difference(sl_box)):
            if g.length < 4:
                continue
            ncyc += 1
            band = g.buffer(wd / 2, cap_style=2).intersection(asph0.buffer(0.05))
            # third round: red only where a photo shows red (Mapillary 2024-07-16 Mälartorget's quay, 2024-08-06
            # Kornhamnstorg west); grey with white lines north of the station, at Kornhamnstorg east and on Skeppsbron
            # (Mapillary 2021-06-04, 2024-08-04, 2025-10-29). Where the red ends between the photos is a guess.
            if True:
                for pg in polys(band.intersection(RED_BOX)):
                    S.append(dict(kind='cykel', ring=ring_of(pg), holes=[[r2(p) for p in list(h.coords)[:-1]] for h in pg.interiors], way=w['id'], src='osm+foto'))
            if two:
                M.append(dict(kind='dash', w=0.08, dash=1.0, gap=2.0, pts=[r2(p) for p in resample(g, 1.0)], src='osm+foto'))
            for side in ('left', 'right'):
                for e in lines(g.parallel_offset(wd / 2 - 0.1, side).intersection(asph0.buffer(-0.15))):
                    if e.length > 3:
                        M.append(dict(kind='dash', w=0.1, dash=3.0, gap=0.0, pts=[r2(p) for p in resample(e, 1.5)], src='osm+foto'))
            k = 0
            while 6 + k * 28 < g.length - 4:        # the symbols' spacing is a guess
                a, b = g.interpolate(6 + k * 28), g.interpolate(7 + k * 28)
                v = np.array([b.x - a.x, b.y - a.y]); v /= max(np.linalg.norm(v), 1e-9)
                n_ = np.array([v[1], -v[0]])
                for sg in ((1, -1) if two else (1,)):
                    c = np.array([a.x, a.y]) + n_ * sg * (wd / 4 if two else 0)
                    if asph0.buffer(-0.5).contains(Point(*c)):
                        M.append(dict(kind='cykelsymbol', at=r2(c), dir=r2(v * sg), size=min(1.0, wd / 2 - 0.3), src='foto+gissat'))
                k += 1
    carways = {w['id']: way(w['id']) for w in W.values() if (w.get('tags') or {}).get('highway') in CAR
               and not (w.get('tags') or {}).get('bridge') and len(w['nodes']) > 1}
    nzeb = 0
    for nid, t in tagged:
        if t.get('highway') != 'crossing' or not zone.contains(Point(N[nid])) or t.get('crossing:markings') == 'no':
            continue
        for wid, ln in carways.items():
            if nid in W[wid]['nodes']:
                s = ln.project(Point(N[nid]))
                p, q = ln.interpolate(max(0, s - 0.5)), ln.interpolate(min(ln.length, s + 0.5))
                dv = np.array([q.x - p.x, q.y - p.y])
                if np.linalg.norm(dv) < 1e-6:
                    continue
                M.append(dict(kind='zebra', at=r2(N[nid]), dir=r2(dv / np.linalg.norm(dv)), half=2.1, length=3.2, src='osm'))
                nzeb += 1
                break

    # ================================================================ Munkbron: the barrier towards Riddarholmskanalen
    wall = way(160753624)
    edge = isl.buffer(-0.45).exterior.intersection(wall.buffer(7.0))
    for g in lines(edge):
        pts = [r2(p) for p in resample(g, 2.0)]
        WL.append(dict(kind='barriar', pts=pts, h=0.5, t=0.3, src='osm+foto'))
        RL.append(dict(kind='stal', pts=pts, base=0.5, h=0.6, src='foto'))
        NAV['lines'].append(dict(what='barriären Munkbron', pts=pts, half=0.2))

    # ================================================================ lamps, trees, benches, shelters
    # the game's own things that stand here: Bashqim's stand and van (web/src/sido/quests/bashqim.js), the fishing
    # spot on Kornhamnstorg's quay (city.json boundary 139), the bicycle shop's stand: nothing is placed on them
    CLEAR = [(-161.0, 198.0, 5.0), (-176.5, 207.0, 6.5), (-93.0, 285.0, 7.0), (-127.1, 135.8, 4.0)]
    free = lambda p, r=1.2: all(math.hypot(p[0] - cx, p[1] - cz) > cr for cx, cz, cr in CLEAR) and isl.buffer(-0.6).contains(Point(p)) and houses.distance(Point(p)) > r and not deck.buffer(0.8).contains(Point(p)) \
        and not roof.buffer(1.0).contains(Point(p))
    asph = unary_union([Polygon(c[0], c[1:]).buffer(0) for c in json.load(open(os.path.join(ROOT, 'src_assets', 'utseende', 'asphalt.json')))['polygons']])
    asph = Polygon([(x, -y) for x, y in asph.exterior.coords]) if asph.geom_type == 'Polygon' else unary_union(
        [Polygon([(x, -y) for x, y in g.exterior.coords], [[(x, -y) for x, y in h.coords] for h in g.interiors]) for g in asph.geoms])
    for nid, t in tagged:
        p = N[nid]
        if not zone.contains(Point(p)):
            continue
        if t.get('highway') == 'street_lamp' and free(p, 0.6):
            sl = p[0] > 60 and p[1] > 300
            PT.append(dict(kind='mast' if sl else 'lykta', at=r2(p), src='osm'))
        elif t.get('natural') == 'tree' and free(p):
            PT.append(dict(kind='trad', at=r2(p), h=8.5, crown=2.6, src='osm'))
        elif t.get('amenity') == 'bench' and free(p, 0.8) and not asph.buffer(0.5).contains(Point(p)):
            PT.append(dict(kind='bank', at=r2(p), src='osm'))
        elif t.get('highway') == 'bus_stop' and t.get('shelter') == 'yes' and free(p, 1.5):
            PT.append(dict(kind='busskur', at=r2(p), name=t.get('name'), src='osm'))
        elif t.get('amenity') == 'waste_basket' and free(p, 0.6):
            PT.append(dict(kind='papperskorg', at=r2(p), src='osm'))
        elif t.get('amenity') == 'bicycle_parking' and free(p, 1.0) and not asph.buffer(0.3).contains(Point(p)):
            PT.append(dict(kind='cykelstall', at=r2(p), n=min(6, int(t.get('capacity', 6) or 6)), src='osm'))
        elif t.get('highway') == 'traffic_signals' and free(p, 0.5):
            PT.append(dict(kind='trafikljus', at=r2(p), src='osm'))
    # give the benches, shelters and stands the direction of the nearest carriageway
    allcar = unary_union(list(carways.values()))
    for it in PT:
        q = allcar.interpolate(allcar.project(Point(it['at'])))
        v = np.array([q.x - it['at'][0], q.y - it['at'][1]])
        it['face'] = r2(v / max(np.linalg.norm(v), 1e-6))
    # the limes of Mälartorget and Kornhamnstorg: rows along the street on the houses' side (foto: Commons 2026-10-03,
    # Mapillary 2024-08-04 and 2024-07-16). OSM has only seven of the trees; the rows' places are read off the photos.
    # Second round (2026-12-05), read off Commons 2025-08-10 (OleNeitzel, two pictures from Katarinahissen's height:
    # 'Munkbroleden with Kornhamstorg ...' and 'Gamla Stan tunnelbanestation, Centralbron ...'): the limes are clipped
    # to boxes on bare trunks and stand close, in a double row on Mälartorget, one row along the house fronts to
    # Kornhamnstorg and three short rows on Kornhamnstorg itself; young slender trees stand in the quay's planting
    # beds on the water side; big unclipped trees stand at the station's south end, on Munkbron's square and along
    # Munkbrohamnen (Commons 2025-06-22). The counts are read off the pictures, the places are the rows' (+-2 m).
    def row(x0, x1, off, step, tag, kind='lind', h=8.5, crown=1.5, water=False, clear=2.2):
        seg = A.intersection(box(x0, 150, x1, 330))
        for g in lines(seg):
            east = g.coords[0][0] < g.coords[-1][0]
            side = ('right' if east else 'left') if not water else ('left' if east else 'right')
            for h_ in lines(g.parallel_offset(off, side)):
                pts_ = resample(h_, step)
                for i_, p in enumerate(pts_):
                    q = pts_[i_ + 1] if i_ + 1 < len(pts_) else pts_[i_ - 1]
                    dv = np.array([q[0] - p[0], q[1] - p[1]]); dv /= max(np.linalg.norm(dv), 1e-9)
                    if free(p, clear) and not asph.buffer(0.7).contains(Point(p)) and all(math.hypot(p[0] - o['at'][0], p[1] - o['at'][1]) > 2.5 for o in PT):
                        PT.append(dict(kind='trad', sort=kind, at=r2(p), h=h, crown=crown, dir=r2(dv), src='foto', row=tag))
    for it in PT:
        if it['kind'] == 'trad':
            it.update(sort='lind', h=8.5, crown=1.5, dir=[0.78, 0.62])      # OSM's four on Kornhamnstorg: clipped like the rest
    # third round: 6 m apart and 3.4 m from a front, so each crown stands free of the next and of the houses
    row(-150, -100, 7.5, 6.0, 'Mälartorget', clear=3.4)
    row(-150, -100, 12.5, 6.0, 'Mälartorget', clear=3.4)
    row(-100, 40, 8.0, 6.0, 'Kornhamnstorg, husraden', clear=3.4)
    row(-8, 44, 14.0, 6.0, 'Kornhamnstorg', clear=3.4)
    row(-4, 40, 20.0, 6.0, 'Kornhamnstorg', clear=3.4)
    row(-70, 60, 24.0, 10.0, 'kajen', kind='ung', h=6.0, crown=1.2, water=True, clear=1.5)
    for p in ((-176.0, 238.0), (-168.5, 246.0), (-160.5, 253.0), (-213.0, 108.0), (-206.5, 117.0), (-219.0, 99.0)):
        if free(p, 2.0) and not asph.buffer(1.2).contains(Point(p)):
            PT.append(dict(kind='trad', sort='stor', at=r2(p), h=11.0, crown=3.6, src='foto', row='stationen' if p[1] > 200 else 'Munkbron'))
    west = isl.buffer(-2.0).difference(deck.buffer(3.0))
    for z_ in range(150, 250, 11):          # along Munkbrohamnen's quay, beside the viaduct
        cut = deck.intersection(LineString([(-400, z_), (0, z_)]))
        if cut.is_empty:
            continue
        p = (cut.bounds[0] - 4.5, float(z_))
        if west.contains(Point(p)) and free(p, 1.5):
            PT.append(dict(kind='trad', sort='stor', at=r2(p), h=8.5, crown=2.6, src='foto', row='Munkbrohamnen'))
    # lamps hung on wires across Munkbroleden north of the station (foto: Mapillary 2021-06-04, 2023-05-13): every
    # 28 m is a guess, the wire's masts stand on the pavement and at the barrier
    for k in range(int(A.length // 28)):
        p = A.interpolate(14 + k * 28)
        if p.y > 205 or p.y < -45:
            continue
        q = A.interpolate(15 + k * 28)
        v = np.array([q.x - p.x, q.y - p.y]); v /= np.linalg.norm(v)
        nrm = np.array([v[1], -v[0]])
        ends = []
        for s_ in (1, -1):
            e = None
            for r in np.arange(3.0, 20.0, 0.5):
                cand = (p.x + nrm[0] * r * s_, p.y + nrm[1] * r * s_)
                if not asph.buffer(0.3).contains(Point(cand)) and free(cand, 0.3):
                    e = cand
                    break
            ends.append(e)
        if all(ends):
            m_ = ((ends[0][0] + ends[1][0]) / 2, (ends[0][1] + ends[1][1]) / 2)
            PT.append(dict(kind='hanglampa', at=r2(m_), a=r2(ends[0]), b=r2(ends[1]), src='foto+gissat'))
        elif any(ends):       # no room for the second mast (the station's wall, the canal): the wire ends over the far kerb
            e = ends[0] or ends[1]
            s_ = -1 if ends[0] else 1
            far = (2 * p.x - e[0], 2 * p.y - e[1])
            # second round: the wire goes on to what is there on the far side: a house front, the station's or the
            # viaduct's edge (the wire is fastened in it), or the last metre of the island at the canal
            for r in np.arange(3.0, 26.0, 0.5):
                cand = (p.x + nrm[0] * r * s_, p.y + nrm[1] * r * s_)
                if houses.contains(Point(cand)) or roof.contains(Point(cand)) or deck.contains(Point(cand)):
                    far = cand
                    break
                if not isl.buffer(-0.5).contains(Point(cand)):
                    break
                far = cand
            PT.append(dict(kind='hanglampa', at=r2((p.x, p.y)), a=r2(e), b=None, far=r2(far), src='foto+gissat'))

    # ================================================================ Mälartorget: the works for Lilla Söderströmsbron
    # (vaxer.stockholm 2026-12-04: the bridge opens early 2027; Commons 2026-10-03 and Mapillary 2024-07-16: concrete
    # barriers, fence and blue hoarding between the street and the water). The hoarding follows the street's water side.
    for g in lines(B.intersection(box(-162, 200, -114, 300))):
        cands = [h for side in ('left', 'right') for h in lines(g.parallel_offset(7.0, side))]
        hh = max(cands, key=lambda h: houses.distance(h.interpolate(0.5, normalized=True)) - isl.exterior.distance(h.interpolate(0.5, normalized=True)))
        for part in lines(hh.intersection(isl.buffer(-1.0))):
            pts = [r2(p) for p in resample(part, 2.4)]
            WL.append(dict(kind='plank', pts=pts, h=2.2, t=0.08, src='foto'))
            NAV['lines'].append(dict(what='byggplanket Mälartorget', pts=pts, half=0.15))

    # ================================================================ Slussen
    basin = Polygon([N[k] for k in W[BASIN]['nodes'] if k in N]).buffer(0)
    xs = dict(basin=ring_of(basin), src='osm')
    ax = np.array(BR_B) - np.array(BR_A)
    L = float(np.linalg.norm(ax))
    ax /= L
    px = np.array([ax[1], -ax[0]])
    s_end = (BR_END_Z - BR_A[1]) / ax[1]
    xs['bridge'] = dict(a=list(BR_A), dir=r2(ax), hw=BR_HW, s_end=round(s_end, 1), top0=UP + 0.05, slope=BR_SLOPE, src='osm+gissat',
                        piers=[r2(np.array(BR_A) + ax * 47 + px * u) for u in (-13, 0, 13)],
                        cafe=dict(at=r2(N[next(i for i, t in tagged if t.get('name') == 'Slussporten')]) if any(t.get('name') == 'Slussporten' for _, t in tagged) else [177, 412],
                                  half=[9.0, 5.0], src='osm+foto'))
    br_poly = Polygon([tuple(np.array(BR_A) + px * BR_HW), tuple(np.array(BR_A) - px * BR_HW),
                       tuple(np.array(BR_A) + ax * s_end - px * BR_HW), tuple(np.array(BR_A) + ax * s_end + px * BR_HW)])
    xs['bridge']['ring'] = ring_of(br_poly)
    # the designed ground: south of the street's kerb, between Kornhamnstorg and Skeppsbron
    U0 = way(770895958)
    north = Polygon(list(U0.coords) + [(215, 364), (215, 250), (60, 250), (60, 322)]).buffer(4.5)
    reg = box(74, 318, 214, 470).difference(north).intersection(isl)
    reg = max(polys(reg), key=lambda g: g.area)
    xs['region'] = ring_of(reg.simplify(0.2))
    paved = reg.buffer(-0.02).difference(basin.buffer(0.6))
    out['cuts'].append(ring_of(reg.simplify(0.2)))
    cyc = unary_union([way(i).buffer(1.6, cap_style=2) for i in (1291160160, 1291160191)]).intersection(reg)
    wood = basin.buffer(5.5, join_style=2).difference(basin.buffer(0.6)).intersection(reg).difference(cyc)
    cyc = unary_union([cyc, asph.intersection(reg)]).buffer(0.01)
    for g in polys(cyc):
        S.append(dict(kind='asfalt', ring=ring_of(g), holes=[[r2(p) for p in list(h.coords)[:-1]] for h in g.interiors], src='osm'))
    # the quay's railing towards the lock and Söderström (foto: Mapillary 2026-04-22), and the masts along the track
    for g in lines(isl.buffer(-0.4).exterior.intersection(reg.buffer(1.0))):
        if g.length > 4:
            RL.append(dict(kind='stal', pts=[r2(p) for p in resample(g, 2.0)], base=0.0, h=1.1, src='foto'))
    dC = np.array(C1) - np.array(C0); dC = dC / np.linalg.norm(dC); nC = np.array([dC[1], -dC[0]]); nC = -nC if nC[1] > 0 else nC
    for s_ in (8, 38, 68, 98, 124):
        PT.append(dict(kind='mast', at=r2(np.array(C0) + dC * s_ + nC * 4.0), src='foto'))
    for g in polys(wood):
        S.append(dict(kind='tra', ring=ring_of(g), holes=[[r2(p) for p in list(h.coords)[:-1]] for h in g.interiors], src='foto'))
    for g in polys(paved.difference(cyc).difference(wood)):
        S.append(dict(kind='granit', ring=ring_of(g), holes=[[r2(p) for p in list(h.coords)[:-1]] for h in g.interiors], src='foto'))
    S.append(dict(kind='vatten', ring=ring_of(basin), h=0.06, src='osm'))
    bq = basin.buffer(0.3, join_style=2)
    bring = ring_of(bq) + [ring_of(bq)[0]]
    WL.append(dict(kind='kaj', pts=bring, h=0.0, t=0.6, down=LOW - 0.02, src='osm'))
    RL.append(dict(kind='stal', pts=bring, base=0.0, h=1.1, src='foto'))
    NAV['polys'].append(dict(what='bassängen', ring=ring_of(bq)))
    # the long wooden benches by the basin (foto: Mapillary 2024-07-16)
    c = list(basin.exterior.coords)
    for a, b in ((c[0], c[1]), (c[1], c[2])):
        a, b = np.array(a), np.array(b)
        v = (b - a) / np.linalg.norm(b - a)
        n = np.array([v[1], -v[0]])
        if basin.contains(Point(*((a + b) / 2 + n * 2))):
            n = -n
        m = (a + b) / 2 + n * 3.4
        PT.append(dict(kind='langbank', at=r2(m), face=r2(-n), len=12.0, src='foto'))
    # Slussporten under the bridge and the bridge's piers
    cafe = xs['bridge']['cafe']
    cp = Polygon([tuple(np.array(cafe['at']) + ax * a_ * cafe['half'][0] + px * b_ * cafe['half'][1]) for a_, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    cafe['ring'] = ring_of(cp)
    NAV['polys'].append(dict(what='Slussporten', ring=ring_of(cp.buffer(0.1))))
    for p in xs['bridge']['piers']:
        NAV['discs'].append(dict(what='bropelare', at=p, r=0.9))
    # the abutment under and beside the bridge's joint and the plinth that ends the steps: blocks at the street's
    # level standing on the quay's (the height field's ramp between the levels lies inside them, so they are closed)
    def along(x):
        return (x - C0[0]) / dC[0]
    def quad(s0, s1, n0, n1):
        return Polygon([tuple(np.array(C0) + dC * a_ + nC * b_) for a_, b_ in ((s0, n0), (s1, n0), (s1, n1), (s0, n1))])
    abut = quad(along(STEPS_X[1] - 0.5), along(213.5), FLAT - 1.0, FLAT + 2.4)
    cheek = quad(along(STEPS_X[1] - 0.5), along(STEPS_X[1] + 3.0), FLAT - 1.0, FLAT + STEP_N * STEP_RUN + 1.5)
    blocks = unary_union([abut, cheek]).intersection(reg)
    xs['blocks'] = []
    for g in polys(blocks.difference(br_poly)):
        xs['blocks'].append(dict(ring=ring_of(g), under=False))
    for g in polys(blocks.intersection(br_poly)):
        xs['blocks'].append(dict(ring=ring_of(g), under=True))
    NAV['polys'].append(dict(what='Slussens mur mellan nivåerna', ring=ring_of(max(polys(blocks.buffer(0.05)), key=lambda g: g.area))))
    # the steps are sitting steps (0.4 m) with three lanes of ordinary stairs (Commons 2025-06-05); the lanes' places
    # are estimated. She walks in the lanes; the sitting steps are closed ground (the height field is a ramp, and on
    # steps of 0.4 m she would sink to the knees).
    sa_, sb_ = along(STEPS_X[0]), along(STEPS_X[1] - 0.5)
    mid_ = (sa_ + sb_) / 2
    xs['stairs'] = [[round(sa_, 2), round(sa_ + 3.6, 2)], [round(mid_ - 1.8, 2), round(mid_ + 1.8, 2)], [round(sb_ - 3.6, 2), round(sb_, 2)]]
    xs['steps_s'] = [round(sa_, 2), round(sb_, 2)]
    cuts_ = [sa_] + [v for st_ in xs['stairs'] for v in st_] + [sb_]
    for a_, b_ in zip(cuts_[2::2], cuts_[3::2]):      # between the lanes: [sa, l0a, l0b, l1a, l1b, l2a, l2b, sb]
        if b_ - a_ > 0.5:
            NAV['polys'].append(dict(what='sittrappan', ring=ring_of(quad(a_ + 0.1, b_ - 0.1, FLAT + 0.2, FLAT + STEP_N * STEP_RUN - 0.5))))
    xs['block_edge'] = [r2(np.array(C0) + dC * along(STEPS_X[1] + 3.0) + nC * (FLAT - 0.8)), r2(np.array(C0) + dC * along(213.5) + nC * (FLAT - 0.8))]
    xs['ledge'] = dict(outer=ring_of(basin.buffer(0.3, join_style=2)), inner=ring_of(basin.buffer(-1.5, join_style=2)))
    out['slussen'] = xs

    # ================================================================ collision for the furniture
    R = dict(lykta=0.16, mast=0.16, trad=0.3, papperskorg=0.3, trafikljus=0.12)
    for it in PT:
        if it['kind'] in R:
            NAV['discs'].append(dict(what=it['kind'], at=it['at'], r=R[it['kind']]))
        elif it['kind'] == 'hanglampa':
            NAV['discs'].append(dict(what='lampmast', at=it['a'], r=0.14))
            if it['b']:
                NAV['discs'].append(dict(what='lampmast', at=it['b'], r=0.14))
        elif it['kind'] in ('bank', 'langbank', 'busskur', 'cykelstall'):
            f = np.array(it['face']); t_ = np.array([f[1], -f[0]])
            hl = dict(bank=0.9, langbank=it.get('len', 12) / 2, busskur=2.0, cykelstall=0.5 * it.get('n', 4))[it['kind']]
            a, b = np.array(it['at']) - t_ * hl, np.array(it['at']) + t_ * hl
            NAV['lines'].append(dict(what=it['kind'], pts=[r2(a), r2(b)], half=dict(bank=0.3, langbank=0.45, busskur=0.7, cykelstall=0.35)[it['kind']]))
    json.dump(out, open(OUT + '.tmp', 'w'))
    os.replace(OUT + '.tmp', OUT)
    kinds = {}
    for it in PT:
        kinds[it['kind']] = kinds.get(it['kind'], 0) + 1
    print('cycle track pieces %d;' % ncyc)
    print('viaduct %.0f m2, %d edges; marks %d (%d zebra); walls %d; rails %d; points %s; surfaces %d; region %.0f m2 -> %s' % (
        deck.area, len(via['edges']), len(M), nzeb, len(WL), len(RL), kinds, len(S), reg.area, OUT))


if __name__ == '__main__':
    main()
