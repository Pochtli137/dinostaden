"""The island's carriageways as asphalt (the photo judge 2026-10-29: Skeppsbron, Slottskajen, Riddarhustorget and
Munkbroleden showed setts to the horizon where the photos show asphalt, cycle lanes and kerbs).

Source: OpenStreetMap (ODbL), src_assets/gamla-stan/osm_gamla_stan_raw.osm. A way is asphalt when it is a road or a
cycleway (highway trunk, primary, secondary, tertiary, their links, unclassified, service, residential, cycleway)
with surface=asphalt, not on a bridge or another layer (Centralbron runs over Munkbroleden). Pedestrian streets tagged asphalt (a piece of Västerlånggatan, Munkbron) stay setts: in the
photos they are stone. Width: the width tag, else lanes x 3.25 m (+0.5), else by kind (a guess, OSM has no width on
these ways): trunk 7, secondary 7, tertiary 6.5, unclassified 5.5, residential 5, service 3.5, links 4.5, cycleway
2.2. Buffered with flat ends, unioned, cut to the island (blender/cache/city_plan.json) and simplified to 5 cm.

Out: src_assets/utseende/asphalt.json, {polygons: [[ring, holes...]]} in the plan frame (x east, y north, metres).
blender/city_build.py lays the ground's asphalt material there (level_slice.build_ground's third zone), and copies
the texture src_assets/utseende/asphalt_02_diff.webp (Poly Haven Asphalt 02, Rob Tuytel, CC0, 3 m tile) to tex/.

    python3 -I tools/slice/build_asphalt.py
"""
import json
import os
import sys
import xml.etree.ElementTree as ET

from shapely.geometry import LineString, Polygon, mapping
from shapely.ops import unary_union

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'utseende'))
import common as UC  # noqa: E402

OSM = os.path.join(ROOT, 'src_assets', 'gamla-stan', 'osm_gamla_stan_raw.osm')
PLAN = os.path.join(ROOT, 'blender', 'cache', 'city_plan.json')
OUT = os.path.join(ROOT, 'src_assets', 'utseende', 'asphalt.json')
TEX_SRC = os.path.join(ROOT, 'src_assets', 'polyhaven', 'asphalt_02', 'diff.jpg')
TEX_OUT = os.path.join(ROOT, 'src_assets', 'utseende', 'asphalt_02_diff.webp')
STATION = os.path.join(ROOT, 'blender', 'cache', 'tunnelbanan.json')   # tools/slice/tunnelbanan.py
STATION_ZONE = 38.0
CLOSE = 3.3
PAVE = 3.0
# the stretch laid from the fresh extract (see stretch): Munkbron, Munkbroleden, Kornhamnstorg
FRESH = os.path.join(ROOT, 'src_assets', 'munkbro-slussen', 'osm_2026-12-05.json')
STRETCH_WAYS = (1126693172, 1126693174)
STRETCH_R = 30.0
STRETCH_EAST = 62.0      # plan x; east of it Slussplan, laid by tools/slice/munkbro_slussen.py's first round
CYCLE_W = 2.5
CYCLE_CLOSE = 0.9
CYCLE_CLOSE_N = 1.5   # north of the station (plan x under CYCLE_N_X): the track is a painted lane of the street (Mapillary 2021-06-04)
CYCLE_N_X = -150.0
EAST_CLOSE = 1.6
HOLE_MAX = 400.0      # m2
STATION_PAVE = 1.2    # the cycle track runs along the station wall with a narrow pavement between (Mapillary 2021-09-16); OSM has it 2 to 3 m from the outline
WIDTH = dict(trunk=7.0, primary=7.0, secondary=7.0, tertiary=6.5, unclassified=5.5, residential=5.0, service=3.5,
             trunk_link=4.5, primary_link=4.5, secondary_link=4.5, tertiary_link=4.5, cycleway=2.2)


def num(v):
    try:
        return float(str(v).replace(',', '.').split()[0])
    except (TypeError, ValueError):
        return None


def stretch(u, plan, isl):
    """Munkbron, Munkbroleden and Kornhamnstorg from the fresh extract (Kim 2026-12-05, second round: the carriageways
    were strips of asphalt on setts). Inside the stretch (STRETCH_R m from Munkbroleden's two carriageways, west of
    Slussplan, which the first round laid) the old extract's asphalt is taken out and this is laid instead:
      the carriageways (the same rule and widths as above) closed to one surface from kerb to kerb where they run
      under 2 x CLOSE m apart: the photos show one asphalt street with painted lanes (Mapillary 2021-06-04, 2023-05-13,
      2024-07-16; Commons 2025-08-10 from above), not lanes with setts between;
      the cycle tracks at their tagged width (else CYCLE_W), joined to the carriageway where the gap is under
      2 x CYCLE_CLOSE m (2 x CYCLE_CLOSE_N m north of the station, where the track is a painted lane). A wider gap stays stone: the kerbed strip between the track and the street at Kornhamnstorg
      (Mapillary 2024-08-06).
    The pavement along the houses (PAVE m) and the station (STATION_PAVE m) is kept clear. Returns the island's asphalt."""
    d = json.load(open(FRESH))
    N, W = {}, {}
    for e in d['elements']:
        if e['type'] == 'node':
            N[e['id']] = UC.ll2xy(e['lat'], e['lon'])
        elif e['type'] == 'way' and (e['id'] not in W or 'tags' in e):
            W[e['id']] = e
    line = lambda i: LineString([N[k] for k in W[i]['nodes'] if k in N])
    zone = unary_union([line(i).buffer(STRETCH_R) for i in STRETCH_WAYS])
    zone = zone.intersection(Polygon([(-400, 200), (STRETCH_EAST, 200), (STRETCH_EAST, -400), (-400, -400)]))
    cars, cycles = [], []
    for w in W.values():
        tg = w.get('tags') or {}
        hw = tg.get('highway')
        if hw not in WIDTH or tg.get('tunnel') in ('yes', 'building_passage') or tg.get('bridge') not in (None, 'no') \
                or num(tg.get('layer') or 0) not in (None, 0):
            continue
        if tg.get('surface') not in ('asphalt', None) or (tg.get('surface') is None and hw != 'cycleway'):
            continue
        pts = [N[k] for k in w['nodes'] if k in N]
        if len(pts) < 2 or not LineString(pts).intersects(zone):
            continue
        if hw == 'cycleway':
            cycles.append(LineString(pts).buffer((num(tg.get('width')) or CYCLE_W) / 2, cap_style=2, join_style=2, mitre_limit=2.0))
        else:
            wd = num(tg.get('width')) or (num(tg.get('lanes')) * 3.25 + 0.5 if num(tg.get('lanes')) else WIDTH[hw])
            cars.append(LineString(pts).buffer(wd / 2, cap_style=2, join_style=2, mitre_limit=2.0))
    st = Polygon(json.load(open(STATION))['roof']['ring'])
    houses = unary_union([Polygon(o['poly']) for o in plan['outlines'] if Polygon(o['poly']).intersects(zone)])
    car = unary_union(cars).buffer(CLOSE, join_style=2).buffer(-CLOSE, join_style=2)
    raw = unary_union([car] + cycles)
    both = raw.buffer(CYCLE_CLOSE, join_style=2).buffer(-CYCLE_CLOSE, join_style=2)
    north = Polygon([(-400, 400), (CYCLE_N_X, 400), (CYCLE_N_X, -400), (-400, -400)])
    both = unary_union([both, raw.buffer(CYCLE_CLOSE_N, join_style=2).buffer(-CYCLE_CLOSE_N, join_style=2).intersection(north)])
    new = both.intersection(zone).difference(st.buffer(STATION_PAVE)).difference(houses.buffer(PAVE)).intersection(isl)
    new = unary_union([g for g in (new.geoms if hasattr(new, 'geoms') else [new]) if g.geom_type == 'Polygon' and g.area > 2.0])
    new = new.buffer(0.05, join_style=2).simplify(0.05)
    old_in = u.intersection(zone).area
    out = unary_union([u.difference(zone.buffer(-0.5)), new])
    # third round: no setts between the lanes. The islands OSM's lanes leave between them (Munkbron north, 290 m2,
    # and slivers) are asphalt, and so are the gaps under 2 x EAST_CLOSE m between the old extract's lanes from
    # Kornhamnstorg east to Slussplan (Mapillary 2024-08-04: one wide carriageway).
    east = Polygon([(40, -270), (150, -270), (150, -360), (40, -360)])
    out = unary_union([out, out.intersection(east).buffer(EAST_CLOSE, join_style=2).buffer(-EAST_CLOSE, join_style=2).intersection(east)
                       .difference(houses.buffer(PAVE)).intersection(isl)])
    # (not between the station and Kornhamnstorg: the kerbed strip between the cycle track and the street is stone)
    reach = zone.intersection(Polygon([(-400, 200), (-170, 200), (-170, -400), (-400, -400)])).union(east)
    fill = []
    for g in (out.geoms if hasattr(out, 'geoms') else [out]):
        for h in g.interiors:
            hp = Polygon(h)
            if hp.area < HOLE_MAX and reach.contains(hp.representative_point()):
                fill.append(hp)
    out = unary_union([out] + fill).buffer(0)
    print('islands between the lanes laid as asphalt: %d, %d m2' % (len(fill), round(sum(f.area for f in fill))))
    print('the stretch from the fresh extract: %d car ways, %d cycle tracks; asphalt in the stretch %d -> %d m2' % (
        len(cars), len(cycles), round(old_in), round(out.intersection(zone).area)))
    return out


def main():
    root = ET.parse(OSM).getroot()
    nodes = {n.get('id'): UC.ll2xy(float(n.get('lat')), float(n.get('lon'))) for n in root.iter('node')}
    parts, kinds = [], {}
    for w in root.iter('way'):
        tg = {x.get('k'): x.get('v') for x in w.iter('tag')}
        hw = tg.get('highway')
        if hw not in WIDTH or tg.get('surface') != 'asphalt' or tg.get('tunnel') in ('yes', 'building_passage') \
                or tg.get('bridge') not in (None, 'no') or num(tg.get('layer') or 0) not in (None, 0):
            continue
        pts = [nodes[nd.get('ref')] for nd in w.iter('nd') if nd.get('ref') in nodes]
        if len(pts) < 2:
            continue
        wd = num(tg.get('width'))
        if wd is None and num(tg.get('lanes')) and hw != 'cycleway':
            wd = num(tg.get('lanes')) * 3.25 + 0.5
        wd = wd or WIDTH[hw]
        parts.append(LineString(pts).buffer(wd / 2, cap_style=2, join_style=2, mitre_limit=2.0))
        kinds[hw] = kinds.get(hw, 0) + 1
    plan = json.load(open(PLAN))
    isl = Polygon(plan['island'])
    u = unary_union(parts).intersection(isl).simplify(0.05)
    # Munkbroleden beside the underground station (Kim 2026-12-01: "lägg bilvägen där"): OSM draws the two directions
    # and the cycle lane as three ways, and buffered each for itself they were three strips of asphalt with setts
    # between. The photos show one carriageway from kerb to kerb (Holger Ellgaard 2009 and 2011, Commons
    # 'Munkbroleden 2009.jpg', 'Centralbron södra del 2011.jpg'). Within STATION_ZONE of the station's outline the
    # gaps under 2 x CLOSE m between the strips are closed; the pavement along the station's wall (PAVE m) and the
    # houses stay as they are. The lanes' count and width are OSM's as before, and the island's other asphalt is
    # the same polygon as without the station (the piece is added after the simplification).
    if os.path.exists(STATION):
        st = Polygon(json.load(open(STATION))['roof']['ring'])
        zone = st.buffer(STATION_ZONE)
        houses = unary_union([Polygon(o['poly']) for o in plan['outlines'] if Polygon(o['poly']).intersects(zone)])
        near = unary_union(parts).intersection(zone)
        closed = near.buffer(CLOSE, join_style=2).buffer(-CLOSE, join_style=2).intersection(zone)
        closed = closed.difference(st.buffer(PAVE)).difference(houses.buffer(PAVE)).intersection(isl).difference(u.buffer(0.02))
        add = unary_union([g for g in (closed.geoms if hasattr(closed, 'geoms') else [closed]) if g.geom_type == 'Polygon' and g.area > 2.0])
        add = add.buffer(0.05, join_style=2).simplify(0.05)
        before = u.area
        u = unary_union([u, add])
        print('Munkbroleden beside the station closed to one carriageway: +%d m2' % round(u.area - before))
    if os.path.exists(FRESH) and os.path.exists(STATION):
        u = stretch(u, plan, isl)
    polys = [g for g in (u.geoms if hasattr(u, 'geoms') else [u]) if g.geom_type == 'Polygon' and g.area > 1.0]
    json.dump(dict(source=__doc__.split('\n\n')[1], polygons=[mapping(g)['coordinates'] for g in polys]),
              open(OUT, 'w'))
    print(len(parts), 'ways', kinds, '->', len(polys), 'polygons,', round(sum(g.area for g in polys)), 'm2 on the island ->', OUT)
    if not os.path.exists(TEX_OUT):
        from PIL import Image
        Image.open(TEX_SRC).convert('RGB').resize((1024, 1024), Image.LANCZOS).save(TEX_OUT, 'WEBP', quality=86, method=6)
        print('texture ->', TEX_OUT)


if __name__ == '__main__':
    main()
