"""OSM and city-level data for the street signs: named streets on Stadsholmen, their crossings, the blocks (kvarter)
and the entrances with house numbers, all in the game frame (x east, z south, metres, origin 59.32501 N 18.07079 E).

Read by build_streets.py and by the photo survey. Sources: src_assets/gamla-stan/osm_gamla_stan_raw.osm (ODbL) and
web/public/assets/city/city.json (tools/slice/build_city.py).
"""
import json
import math
import os
import sys
import xml.etree.ElementTree as ET

from shapely.geometry import LineString, Point, Polygon

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'pilot'))
import views as PV  # noqa: E402

OSM = os.path.join(ROOT, 'src_assets', 'gamla-stan', 'osm_gamla_stan_raw.osm')
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city', 'city.json')

# highway values that carry a street name people walk along; bridges, tunnels and motorways are not signed on a facade
WALK_HW = {'pedestrian', 'footway', 'steps', 'residential', 'unclassified', 'tertiary', 'tertiary_link', 'service',
           'living_street', 'cycleway', 'secondary', 'secondary_link', 'path'}


def ll2g(lat, lon):
    x, y = PV.ll2xy(lat, lon)
    return (x, -y)


def g2ll(x, z):
    return PV.xy2ll(x, -z)


def kind_of(name):
    n = name.lower()
    for suf, k in (('trappgränd', 'trappgränd'), ('trappan', 'trappa'), ('trappa', 'trappa'), ('gränd', 'gränd'),
                   ('torget', 'torg'), ('torg', 'torg'), ('plan', 'plan'), ('kajen', 'kaj'), ('hamnen', 'kaj'),
                   ('brinken', 'brink'), ('backen', 'backe'), ('bron', 'bro'), ('gatan', 'gata'), ('gata', 'gata'),
                   ('terrassen', 'terrass'), ('gården', 'gård'), ('sund', 'gata')):
        if n.endswith(suf):
            return k
    return 'övrigt'


def load():
    root = ET.parse(OSM).getroot()
    nodes, ntags, ways = {}, {}, []
    for e in root:
        tags = {c.get('k'): c.get('v') for c in e if c.tag == 'tag'}
        if e.tag == 'node':
            nodes[e.get('id')] = ll2g(float(e.get('lat')), float(e.get('lon')))
            if tags:
                ntags[e.get('id')] = tags
        elif e.tag == 'way':
            ways.append((e.get('id'), [c.get('ref') for c in e if c.tag == 'nd'], tags))
    city = json.load(open(CITY))
    W = city['walkable']
    walk = Polygon(W[0], W[1:])
    island = Polygon(W[0]).buffer(1.0)
    blocks = [Polygon(h) for h in W[1:]]
    return dict(root=root, nodes=nodes, ntags=ntags, ways=ways, city=city, walk=walk, island=island, blocks=blocks)


def streets(D):
    """Named ways on the island, grouped by name. A way counts when at least 60 % of it lies on the island and it is
    not a bridge or a tunnel."""
    out = {}
    for wid, nd, tg in D['ways']:
        name = tg.get('name')
        if not name or len(nd) < 2:
            continue
        hw = tg.get('highway')
        if not (hw in WALK_HW or tg.get('place') == 'square'):
            continue
        if tg.get('bridge') not in (None, 'no') or tg.get('tunnel') in ('yes',) and tg.get('layer', '0').startswith('-'):
            continue
        pts = [D['nodes'][n] for n in nd if n in D['nodes']]
        if len(pts) < 2:
            continue
        ln = LineString(pts)
        inside = ln.intersection(D['island']).length
        if inside < 0.6 * ln.length:
            continue
        s = out.setdefault(name, dict(name=name, kind=kind_of(name), ways=[], highway=set(), alt={}, length=0.0))
        s['ways'].append(dict(id=int(wid), nodes=nd, pts=pts, tags=tg))
        s['highway'].add(hw or tg.get('place'))
        s['length'] += inside
        for k in ('old_name', 'alt_name', 'loc_name', 'official_name'):
            if k in tg:
                s['alt'][k] = tg[k]
    return out


def crossings(D, S):
    """Nodes shared by ways of two or more different names (on the island)."""
    by_node = {}
    for name, s in S.items():
        for w in s['ways']:
            for i, n in enumerate(w['nodes']):
                by_node.setdefault(n, {}).setdefault(name, []).append((w, i))
    out = []
    for n, d in by_node.items():
        if len(d) < 2 or n not in D['nodes']:
            continue
        p = D['nodes'][n]
        if not D['island'].contains(Point(p)):
            continue
        dirs = {}
        for name, occ in d.items():
            vs = []
            for w, i in occ:
                pts = w['pts']
                if i > 0:
                    vs.append(unit(pts[i - 1], p))
                if i < len(pts) - 1:
                    vs.append(unit(pts[i + 1], p))
            dirs[name] = vs
        out.append(dict(node=int(n), pos=p, names=sorted(d), dirs=dirs))
    return out


def unit(a, b):
    """unit vector from b towards a (the leg of a street leaving the node b)"""
    dx, dz = a[0] - b[0], a[1] - b[1]
    L = math.hypot(dx, dz) or 1.0
    return (dx / L, dz / L)


def blocks_named(D):
    """Kvarter names (OSM place=city_block label nodes) per walkable hole (a block of houses)."""
    labels = [(t['name'], D['nodes'][n]) for n, t in D['ntags'].items() if t.get('place') == 'city_block' and 'name' in t]
    out = []
    for b in D['blocks']:
        inside = [nm for nm, p in labels if b.contains(Point(p))]
        out.append(inside[0] if len(inside) == 1 else (inside if inside else None))
    return out, labels


def entrances(D):
    out = []
    for n, t in D['ntags'].items():
        if 'addr:housenumber' in t and n in D['nodes']:
            p = D['nodes'][n]
            if D['island'].buffer(5).contains(Point(p)):
                out.append(dict(node=int(n), pos=p, number=t['addr:housenumber'], street=t.get('addr:street'),
                                entrance=t.get('entrance'), tags=t))
    return out
