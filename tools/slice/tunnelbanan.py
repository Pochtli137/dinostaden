"""Gamla stans tunnelbanestation, stängd: the data the station is built from (docs/tunnelbanan.md).

    python3 -I tools/slice/tunnelbanan.py            # blender/cache/tunnelbanan.json, and a plan picture beside it

Kim 2026-12-01: "fixa dit tunnelbanen där den ska vara (den ska dock vara stängd). också, det ligger ett stort hus där
munkbroleden nu ligger, ta bort det huset och lägg bilvägen där."

The big house was OSM way 23745132, building=roof, height=6, layer=1: the roof over the station's platforms. The
chain read every `building` as a house and raised it from the street to an eave with windows and doors. A roof is not
a house: tools/slice/build_city.py now leaves building=roof (and the building:parts inside one) out of the houses,
and the station stands there as a landmark (blender/landmarks/tunnelbanan.py) built from this file.

Sources, all OpenStreetMap (ODbL, src_assets/gamla-stan/osm_gamla_stan_raw.osm) unless said:
  way 23745132        building=roof: the station's outline (the hall over the platforms and the track deck north of it)
  way 1557272469      building:part, height 4.5: the pavilion of the entrance on Munkbroleden
  ways 964356235..8   railway=platform: the two island platforms (..37, ..38 under the roof, ..35, ..36 their open
                      south ends)
  railway=subway      the four tracks (Gröna and Röda linjen) through the station and out on Söderströmsbron
  node 4225502323     railway=station, station=subway, name=Gamla stan
  node 486085165      railway=subway_entrance name=Mälartorget (sliding door, 2 m): in the south gable of the yellow
                      house way 23745131 (kv. Icarus, Munkbrohallen)
  node 3596988872     railway=subway_entrance name=Munkbroleden (swinging door, 1.3 m): the pavilion
  node 401798228      railway=subway_entrance name=Riddarholmen (4 m, no door): the tunnel mouth on Munkbrohamnen
  way 964356234       barrier=fence along the open tracks south of the hall
The deck's height is not in OSM: it is read from the ground model (Lantmäteriet Markhöjdmodell grid 1, CC0, the game's
terrain.bin), where the embankment under the tracks is a plateau 5.8 to 6.2 m over the quays. What the station looks
like is read off photos on Wikimedia Commons, named in docs/tunnelbanan.md and in blender/landmarks/tunnelbanan.py.

Frame: the plan's (x east, y north, metres; the game's z = -y).
"""
import json
import math
import os
import sys
import xml.etree.ElementTree as ET

from shapely.geometry import LineString, Point, Polygon
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'utseende'))
import common as UC  # noqa: E402

OSM = os.path.join(ROOT, 'src_assets', 'gamla-stan', 'osm_gamla_stan_raw.osm')
OUT = os.path.join(ROOT, 'blender', 'cache', 'tunnelbanan.json')

ROOF = '23745132'
PAVILION = '1557272469'
HOUSE_MALARTORGET = '23745131'
PLATFORMS = ['964356237', '964356238', '964356235', '964356236']
FENCES = ['964356234']
STATION_NODE = '4225502323'
ENTRANCES = {'malartorget': '486085165', 'munkbroleden': '3596988872', 'riddarholmen': '401798228'}
TUNNEL_RIDDARHOLMEN = '1115659660'      # highway=footway tunnel from the mouth in towards the hall: the portal's direction
PORTAL_HALF = 4.5                       # the tunnel mouth's concrete front, half its width (the mouth itself: OSM width 4 m)
PORTAL_DEPTH = 19.0                     # how far the portal's block reaches into the embankment (to where the ground
                                        # model is over the block's top)
_C = [None]


def _load():
    if _C[0] is None:
        root = ET.parse(OSM).getroot()
        nodes, ntags = {}, {}
        for n in root.iter('node'):
            nodes[n.get('id')] = UC.ll2xy(float(n.get('lat')), float(n.get('lon')))
            tg = {t.get('k'): t.get('v') for t in n.iter('tag')}
            if tg:
                ntags[n.get('id')] = tg
        ways = {}
        for w in root.iter('way'):
            ways[w.get('id')] = ([nd.get('ref') for nd in w.iter('nd')], {t.get('k'): t.get('v') for t in w.iter('tag')})
        _C[0] = (nodes, ntags, ways)
    return _C[0]


def ring(wid):
    nodes, _, ways = _load()
    return [nodes[k] for k in ways[wid][0] if k in nodes]


def roof_ids():
    """OSM ways tagged building=roof: not houses (build_city.py leaves them and the parts inside them out)."""
    _, _, ways = _load()
    return [w for w, (ns, tg) in ways.items() if tg.get('building') == 'roof']


def outline():
    return orient(Polygon(ring(ROOF)).buffer(0), 1.0)


def portal():
    """The Riddarholmen tunnel mouth as a block into the embankment: (front centre, unit direction inwards, ring)."""
    nodes, _, ways = _load()
    a = nodes[ENTRANCES['riddarholmen']]
    ns = ways[TUNNEL_RIDDARHOLMEN][0]
    b = nodes[ns[0]] if nodes[ns[0]] != a else nodes[ns[-1]]
    if math.dist(a, nodes[ns[0]]) > math.dist(a, nodes[ns[-1]]):
        b = nodes[ns[0]]
    else:
        b = nodes[ns[-1]]
    d = (b[0] - a[0], b[1] - a[1])
    L = math.hypot(*d)
    d = (d[0] / L, d[1] / L)
    n = (-d[1], d[0])
    r = [(a[0] + n[0] * PORTAL_HALF, a[1] + n[1] * PORTAL_HALF), (a[0] - n[0] * PORTAL_HALF, a[1] - n[1] * PORTAL_HALF),
         (a[0] - n[0] * PORTAL_HALF + d[0] * PORTAL_DEPTH, a[1] - n[1] * PORTAL_HALF + d[1] * PORTAL_DEPTH),
         (a[0] + n[0] * PORTAL_HALF + d[0] * PORTAL_DEPTH, a[1] + n[1] * PORTAL_HALF + d[1] * PORTAL_DEPTH)]
    return a, d, list(orient(Polygon(r), 1.0).exterior.coords)[:-1]


def enclosure():
    """What she cannot walk into: the station's outline with the pavilion, and the tunnel mouth's block."""
    return [orient(unary_union([outline(), Polygon(ring(PAVILION))]).buffer(0.0), 1.0), Polygon(portal()[2])]


def obstacles():
    """For tools/slice/build_city.py: the landmark's collision as plan rings, like the other landmarks' obstacles."""
    out = []
    for g in enclosure():
        for pg in (g.geoms if hasattr(g, 'geoms') else [g]):
            out.append(dict(what='Gamla stans tunnelbanestation', house=int(ROOF), ring=[[round(x, 3), round(y, 3)] for x, y in list(pg.exterior.coords)[:-1]]))
    return out


def apply(city_dir=None, plan_path=None):
    """Take the roof out of an island that is already built, as build_city.py now leaves it out: the plan Blender
    reads (blender/cache/city_plan.json: outlines, footprints, tints, parts, the tiles' building lists) and city.json's
    building list. Nothing else moves: the station's walls and its closed ground are the roof's outline as before
    (wall_house keeps the id: a tall wall), every wall index stays, so houses.json, the signs and the photo walls
    still point right. A fresh build_city.py gives the same walls with the station's last among the street walls."""
    city_dir = city_dir or os.path.join(ROOT, 'web', 'public', 'assets', 'city')
    plan_path = plan_path or os.path.join(ROOT, 'blender', 'cache', 'city_plan.json')
    rid = int(ROOF)
    plan = json.load(open(plan_path))
    roof = outline()
    n = dict(outlines=0, parts=0, tiles=0)
    keep = [o for o in plan['outlines'] if o['id'] != rid]
    n['outlines'] = len(plan['outlines']) - len(keep)
    plan['outlines'] = keep
    keep = [p for p in plan['parts'] if not roof.contains(Polygon(p['poly']).buffer(0).representative_point())]
    n['parts'] = len(plan['parts']) - len(keep)
    plan['parts'] = keep
    for k in ('footprints', 'tints', 'carved'):
        plan[k].pop(str(rid), None)
    for t in plan['tiles']:
        if rid in t['buildings']:
            t['buildings'] = [b for b in t['buildings'] if b != rid]
            n['tiles'] += 1
    json.dump(plan, open(plan_path, 'w'))
    cp = os.path.join(city_dir, 'city.json')
    city = json.load(open(cp))
    had = rid in city['buildings']
    city['buildings'] = [b for b in city['buildings'] if b != rid]
    if had:
        json.dump(city, open(cp, 'w'), separators=(',', ':'), ensure_ascii=False)
    print('the roof out of the plan:', n, '; out of city.json buildings:', had)


def _wall_frame(poly, p, south=False):
    """The edge of poly nearest p: (foot point, unit tangent, unit outward normal). south: of the edges within 2 m,
    the one that faces south most (the Mälartorget entrance is in the gable towards the square, the node on the
    corner; Holger Ellgaard 2016, Commons 'Kvarteret Icarus, Munkbrohallen, 2016a.jpg')."""
    cs = list(orient(poly, 1.0).exterior.coords)
    best = None
    for a, b in zip(cs, cs[1:]):
        e = LineString([a, b])
        d = e.distance(Point(p))
        if south:
            if d > 2.0 or e.length < 3.0:
                continue
            d = (a[0] - b[0]) / e.length          # the outward normal's y: (t.y, -t.x).y = -(b.x - a.x) / L
        if best is None or d < best[0]:
            best = (d, a, b)
    _, a, b = best
    t = (b[0] - a[0], b[1] - a[1])
    L = math.hypot(*t)
    t = (t[0] / L, t[1] / L)
    n = (t[1], -t[0])                    # counter-clockwise ring: outwards is to the right of the edge
    s = (p[0] - a[0]) * t[0] + (p[1] - a[1]) * t[1]
    s = min(max(s, 0.0), L)
    return (a[0] + t[0] * s, a[1] + t[1] * s), t, n, s, L


# ---------------------------------------------------------------- heights: the game's terrain (absolute, over the quays)
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
_T = [None]


def _terrain():
    if _T[0] is None:
        import numpy as np
        meta = json.load(open(os.path.join(CITY, 'terrain.json')))
        q = np.fromfile(os.path.join(CITY, meta['bin']), '<u2').reshape(meta['h'], meta['w'], 2).astype('float32') * meta['scale'] + meta['offset']
        _T[0] = (meta, q)
    return _T[0]


def _bil(ch, x, z):
    meta, q = _terrain()
    fx = (x - meta['x0']) / meta['cell'] - 0.5
    fz = (z - meta['z0']) / meta['cell'] - 0.5
    i0 = int(min(max(math.floor(fx), 0), meta['w'] - 1))
    j0 = int(min(max(math.floor(fz), 0), meta['h'] - 1))
    i1, j1 = min(meta['w'] - 1, i0 + 1), min(meta['h'] - 1, j0 + 1)
    tx, tz = min(max(fx - i0, 0.0), 1.0), min(max(fz - j0, 0.0), 1.0)
    a0 = q[j0, i0, ch] * (1 - tx) + q[j0, i1, ch] * tx
    a1 = q[j1, i0, ch] * (1 - tx) + q[j1, i1, ch] * tx
    return float(a0 * (1 - tz) + a1 * tz)


def lift(x, z, y):
    """What the game's shader adds to a city mesh vertex at game (x, z), y over the flat island (web/src/terrain.js)."""
    r, g = _bil(0, x, z), _bil(1, x, z)
    t = min(max((y - 0.15) / (3.5 - 0.15), 0.0), 1.0)
    return r + (g - r) * t * t * (3 - 2 * t)


def rel(x, z, absolute):
    """The flat island's y that the shader lifts to this absolute height."""
    y = absolute - _bil(0, x, z)
    for _ in range(6):
        y = absolute - lift(x, z, y)
    return y


# What stands at each entrance (metres; the door's frame: tangent along the wall, normal out of it, z0 the ground
# or the house's floor there). The Blender landmark builds the boards, the shutters and the T signs from these,
# tools/signs/build_signs.py writes the text on them. Sizes read off the photos named in docs/tunnelbanan.md, to
# about a quarter of a metre; the shutters and the "Stängt" plates are the game's own (the station is open in reality).
ENTR = {
    'malartorget': dict(shift=-3.1, shutter=(3.0, 2.5), band=(1.7, 2.65, 3.15, 0.20), t=dict(du=3.25, dn=0.75, z=4.3, r=0.42, facing='corner'), z0='floor'),
    'munkbroleden': dict(shift=0.0, shutter=(1.5, 2.25), band=(1.5, 2.80, 3.20, 0.31), t=dict(du=1.7, dn=0.2, z=5.3, r=0.45, facing='normal', pole=True), z0='ground'),
    'riddarholmen': dict(shift=0.0, shutter=(4.0, 2.7), band=(2.6, 2.85, 3.35, 0.20), t=dict(du=3.7, dn=1.4, z=4.7, r=0.45, facing='normal', pole=True), z0='ground'),
}
SHUTTER_OUT = 0.13          # the slats' face out from the wall
PORTAL_TOP = 3.9            # the tunnel mouth's concrete front over the quay (the white wall in Arild Vågen's photo 2015)


def entrance_build(key, e):
    """The door's centre (plan), its absolute z0, and the text plates' places for the sign chain (game frame)."""
    sp = ENTR[key]
    t, n = e['tangent'], e['normal']
    c = (e['foot'][0] + t[0] * sp['shift'], e['foot'][1] + t[1] * sp['shift'])
    gx, gz = c[0] + n[0] * 0.6, -(c[1] + n[1] * 0.6)
    z0 = _bil(1 if sp['z0'] == 'floor' else 0, gx, gz)
    hw, b0, b1, bout = sp['band']
    signs = []

    def plate(kind, out, zc, **kw):
        px, pz = c[0] + n[0] * out, -(c[1] + n[1] * out)
        signs.append(dict(id=f'tbana-{key}-{kind}', kind=kind, entrance=key, pos=[round(px, 3), round(rel(px, pz, z0 + zc), 3), round(pz, 3)],
                          normal=[round(n[0], 5), 0, round(-n[1], 5)], abs_y=round(z0 + zc, 2), **kw))
    plate('namn', bout + 0.012, (b0 + b1) / 2, text='GAMLA STAN', size=[round(2 * hw, 2), round(b1 - b0, 2)])
    plate('stangt', SHUTTER_OUT + 0.012, 1.55, text='STÄNGT', size=[min(1.3, sp['shutter'][0] - 0.2), 0.42])
    return dict(centre=[round(c[0], 3), round(c[1], 3)], z0=round(z0, 3), shutter=list(sp['shutter']), band=list(sp['band']), t=sp['t'], signs=signs)


def describe():
    nodes, ntags, ways = _load()
    roof = outline()
    zone = roof.buffer(70)
    tracks = []
    for wid, (ns, tg) in ways.items():
        if tg.get('railway') != 'subway':
            continue
        ln = LineString([nodes[k] for k in ns if k in nodes])
        if not ln.intersects(zone):
            continue
        tracks.append(dict(way=wid, name=tg.get('name'), bridge=bool(tg.get('bridge')), line=[[round(x, 3), round(y, 3)] for x, y in ln.coords]))
    ent = {}
    house = Polygon(ring(HOUSE_MALARTORGET))
    pav = Polygon(ring(PAVILION))
    for key, nid in ENTRANCES.items():
        p = nodes[nid]
        tg = ntags.get(nid, {})
        e = dict(node=nid, name=tg.get('name'), pos=[round(p[0], 3), round(p[1], 3)], door=tg.get('door'), width=float(tg.get('width', 2)))
        if key == 'malartorget':
            foot, t, n, s, L = _wall_frame(house, p, south=True)
            e.update(foot=[round(v, 3) for v in foot], tangent=[round(v, 5) for v in t], normal=[round(v, 5) for v in n],
                     along=round(s, 2), wall_len=round(L, 2), house=int(HOUSE_MALARTORGET))
        elif key == 'munkbroleden':
            foot, t, n, s, L = _wall_frame(pav, p)
            e.update(foot=[round(v, 3) for v in foot], tangent=[round(v, 5) for v in t], normal=[round(v, 5) for v in n],
                     along=round(s, 2), wall_len=round(L, 2))
        else:
            a, d, r = portal()
            e.update(foot=[round(a[0], 3), round(a[1], 3)], tangent=[round(-d[1], 5), round(d[0], 5)], normal=[round(-d[0], 5), round(-d[1], 5)],
                     ring=[[round(x, 3), round(y, 3)] for x, y in r], half=PORTAL_HALF, depth=PORTAL_DEPTH)
        e['build'] = entrance_build(key, e)
        ent[key] = e
    return dict(
        source=__doc__.split('\n\n')[3],
        order='tunnelbanan.py, tools/terrain/build_terrain.py (reads the roof), tunnelbanan.py again (reads the heights)',
        frame='plan: x east, y north, metres (game z = -y)',
        station=dict(node=STATION_NODE, name=ntags[STATION_NODE].get('name'), pos=[round(v, 3) for v in nodes[STATION_NODE]]),
        roof=dict(way=ROOF, tags=ways[ROOF][1], ring=[[round(x, 3), round(y, 3)] for x, y in list(roof.exterior.coords)[:-1]], area_m2=round(roof.area, 1)),
        pavilion=dict(way=PAVILION, tags=ways[PAVILION][1], ring=[[round(x, 3), round(y, 3)] for x, y in list(orient(pav, 1.0).exterior.coords)[:-1]]),
        platforms=[dict(way=w, covered=ways[w][1].get('tunnel') == 'yes', ring=[[round(x, 3), round(y, 3)] for x, y in ring(w)[:-1]]) for w in PLATFORMS],
        tracks=tracks,
        fences=[dict(way=w, line=[[round(x, 3), round(y, 3)] for x, y in ring(w)]) for w in FENCES],
        entrances=ent,
        obstacles=obstacles(),
        signs=[sg for e in ent.values() for sg in e['build']['signs']],
        portal_top=PORTAL_TOP, shutter_out=SHUTTER_OUT,
    )


def main():
    if '--apply' in sys.argv:
        apply()
    d = describe()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(d, open(OUT, 'w'), indent=1, ensure_ascii=False)
    print('roof', d['roof']['area_m2'], 'm2,', len(d['tracks']), 'track ways,', len(d['platforms']), 'platforms ->', OUT)
    for k, e in d['entrances'].items():
        print(' ', k, e['name'], 'game', (e['pos'][0], -e['pos'][1]), 'normal', e['normal'], 'width', e['width'])
    try:
        import matplotlib
        matplotlib.use('Agg')
        import matplotlib.pyplot as plt
        fig, ax = plt.subplots(figsize=(12, 14))
        ax.fill(*zip(*d['roof']['ring']), color='#d8d8d8')
        ax.fill(*zip(*d['pavilion']['ring']), color='#80a0ff')
        for p in d['platforms']:
            ax.fill(*zip(*p['ring']), color='#f0e0a0' if p['covered'] else '#f0c060')
        for t in d['tracks']:
            ax.plot(*zip(*t['line']), color='#404040', lw=1, ls='--' if t['bridge'] else '-')
        for f in d['fences']:
            ax.plot(*zip(*f['line']), color='purple')
        for o in d['obstacles']:
            ax.plot(*zip(*(o['ring'] + o['ring'][:1])), color='red', lw=1)
        for k, e in d['entrances'].items():
            ax.plot(*e['pos'], 'o', color='blue')
            ax.arrow(e['foot'][0], e['foot'][1], e['normal'][0] * 4, e['normal'][1] * 4, color='blue', width=0.2)
            ax.text(e['pos'][0] + 1, e['pos'][1] + 1, k)
        ax.set_aspect('equal')
        ax.set_xlim(-270, -130)
        ax.set_ylim(-270, -90)
        ax.grid(True, alpha=0.3)
        plt.savefig(OUT.replace('.json', '.png'), dpi=80, bbox_inches='tight')
    except Exception as ex:   # the picture is only for a look
        print('no picture:', ex)


if __name__ == '__main__':
    main()
