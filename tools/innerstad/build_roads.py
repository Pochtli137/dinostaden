"""The road network for people and traffic, per block, out of the OSM highways (docs/innerstad-data.md "Vägnätet").

    python3 -I tools/innerstad/build_roads.py

Out (src_assets/innerstad/vagnat/, outside git, ODbL):
  block_<bx>_<bz>.json   the graph of one block, in the game frame (x east, z south, metres): nodes, edges, the three
                         nets (car, bike, foot), the dedicated cycleways and footways, squares, rails and points
  index.json             per block and in all: nodes, edges and kilometres by class, and how connected the nets are

A node is an OSM node where highways meet or end; its id is the OSM node id, the same in every block. An edge is the
piece of one OSM way between two nodes; its id is `<way>:<n>` (n counts the pieces along the way), the same in every
block. An edge that crosses a block border is in both blocks, whole. Everything read is data, nothing is executed.
"""
import json
import os
import sys
import time
from collections import Counter

import numpy as np
import shapely
from shapely.geometry import LineString, Polygon, box

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import world as W      # noqa: E402
import osmdata as O    # noqa: E402

YES = {'yes', 'designated', 'permissive', 'destination', 'official'}
FULL = {'yes', 'designated', 'permissive', 'official'}
NO = {'no', 'private', 'agricultural', 'forestry', 'delivery', 'customers', 'emergency'}
RAIL = {'tram', 'rail', 'subway', 'light_rail', 'narrow_gauge', 'funicular', 'monorail'}
NODE_TAGS = ('highway', 'crossing', 'crossing:signals', 'traffic_signals', 'traffic_calming', 'barrier', 'bicycle', 'foot',
             'motor_vehicle', 'access', 'kerb', 'tactile_paving', 'name', 'ref', 'junction', 'railway', 'public_transport')
EDGE_RAW = ('surface', 'lit', 'sidewalk', 'sidewalk:left', 'sidewalk:right', 'sidewalk:both', 'cycleway', 'cycleway:left',
            'cycleway:right', 'cycleway:both', 'segregated', 'service', 'access', 'motor_vehicle', 'vehicle', 'bicycle', 'foot',
            'bus', 'psv', 'junction', 'lanes:forward', 'lanes:backward', 'turn:lanes', 'oneway:bicycle', 'maxspeed:type',
            'footway', 'crossing', 'incline', 'step_count', 'handrail', 'ramp', 'covered', 'level', 'indoor', 'construction',
            'smoothness', 'parking:both', 'parking:left', 'parking:right', 'busway', 'ref', 'destination')
T0 = time.time()


def log(*a):
    print(f'{time.time() - T0:6.1f} s', *a, flush=True)


def fnum(v):
    try:
        return float(str(v).replace(',', '.').replace('km/h', '').replace('m', '').strip())
    except (TypeError, ValueError):
        return None


def inum(v):
    f = fnum(v)
    return int(f) if f is not None else None


def access(t):
    """(class, car, bike, foot, bus_only) for a highway way's tags: who may use it. OSM's defaults for the highway
    value, overridden by access, vehicle, motor_vehicle, motorcar, bicycle and foot."""
    h = t.get('highway')
    cls = O.street_class(t)
    acc = t.get('access')
    car = cls == 'car' and h != 'busway'
    bike = cls in ('car', 'cycle') and h not in ('motorway', 'motorway_link', 'busway')
    foot = cls in ('foot', 'steps', 'cycle') or (cls == 'car' and h not in ('motorway', 'motorway_link', 'trunk', 'trunk_link', 'busway'))
    if h == 'pedestrian':
        car = False
    if h == 'path':
        bike = t.get('bicycle') not in NO
    if h in ('corridor', 'elevator'):
        foot = True
    if acc in NO:
        car = bike = foot = False
    for k in ('vehicle', 'motor_vehicle', 'motorcar'):
        v = t.get(k)
        if v in NO:
            car = False
            if k == 'vehicle':
                bike = False
        elif v in FULL and h == 'pedestrian':      # a pedestrian street that is open to cars
            car = True
    v = t.get('bicycle')
    if v in NO or v == 'dismount':
        bike = False
    elif v in YES and cls != 'other':
        bike = True
    v = t.get('foot')
    if v in NO:
        foot = False
    elif v in YES and cls != 'other':
        foot = True
    if cls == 'steps':
        car = bike = False
    if cls == 'other' and h not in ('corridor', 'elevator'):
        car = bike = foot = False
    return cls, car, bike, foot, h == 'busway' or (t.get('bus') in YES and not car and cls == 'car')


def oneway(t):
    v = t.get('oneway')
    if v in ('yes', 'true', '1'):
        return 1
    if v in ('-1', 'reverse'):
        return -1
    if v == 'no':
        return 0
    if t.get('junction') in ('roundabout', 'circular') or t.get('highway') in ('motorway', 'motorway_link'):
        return 1
    return 0


def blocks_of_line(pts):
    a = np.asarray(pts)
    bx0, bz0 = W.block_of(a[:, 0].min(), a[:, 1].min())
    bx1, bz1 = W.block_of(a[:, 0].max(), a[:, 1].max())
    if bx0 == bx1 and bz0 == bz1:
        return [(bx0, bz0)]
    ln = LineString(pts)
    return [(bx, bz) for bz in range(bz0, bz1 + 1) for bx in range(bx0, bx1 + 1) if ln.intersects(box(*W.block_bounds(bx, bz)))]


def rnd(pts):
    return [[round(x, 2), round(z, 2)] for x, z in pts]


def point_kind(t):
    a, h = t.get('amenity'), t.get('highway')
    if h == 'bus_stop' or (t.get('public_transport') == 'platform' and t.get('bus') == 'yes'):
        return 'bus_stop'
    if a in ('bicycle_parking', 'bicycle_rental', 'motorcycle_parking', 'parking', 'parking_space', 'parking_entrance', 'taxi',
             'fuel', 'charging_station', 'bench', 'ferry_terminal'):
        return a
    if t.get('railway') in ('station', 'subway_entrance', 'tram_stop', 'halt'):
        return t['railway']
    if t.get('place') and t.get('name'):
        return 'place'
    return None


def main():
    import hojd
    os.makedirs(W.ROADS, exist_ok=True)
    D = O.load()
    cellset = set(D.cells)
    ids = list(D.nodes.keys())
    ll = np.array([D.nodes[k] for k in ids], dtype=np.float64)
    nx, nz = W.ll2xz(ll[:, 0], ll[:, 1])
    XZ = dict(zip(ids, zip(nx.tolist(), nz.tolist())))
    hw = {wid: w for wid, w in D.ways.items() if 'highway' in w['tags'] and len(w['nodes']) >= 2}
    use = Counter()
    for w in hw.values():
        ns = w['nodes']
        use.update(ns)
        use[ns[0]] += 1
        use[ns[-1]] += 1
    gnodes = {k for k, c in use.items() if c >= 2}
    log(f'{len(D.cells)} celler, {len(hw)} highway-linjer, {len(gnodes)} noder i grafen')

    per = {c: dict(nodes=set(), edges=[], areas=[], rails=[], points=[]) for c in D.cells}
    edges = {}
    for wid, w in hw.items():
        t, ns = w['tags'], w['nodes']
        cls, car, bike, foot, bus = access(t)
        area = O.is_area(t, D.closed(wid))
        if area:
            cls, car, bike = 'foot', False, bike and t.get('bicycle') in YES
            foot = t.get('foot') not in NO and t.get('access') not in NO
        base = dict(way=wid, **{'class': cls}, highway=t['highway'], name=t.get('name'), oneway=0 if area else oneway(t),
                    lanes=inum(t.get('lanes')), maxspeed=inum(t.get('maxspeed')), width=fnum(t.get('width')),
                    bridge=t.get('bridge') if t.get('bridge') not in (None, 'no') else None,
                    tunnel=t.get('tunnel') if t.get('tunnel') not in (None, 'no') else None,
                    layer=inum(t.get('layer')) or 0, car=car, bike=bike, foot=foot)
        if bus:
            base['bus_only'] = True
        if area:
            base['area'] = True
        raw = {k: t[k] for k in EDGE_RAW if k in t}
        if t.get('maxspeed') and base['maxspeed'] is None:
            raw['maxspeed'] = t['maxspeed']
        if raw:
            base['tags'] = raw
        start, n = 0, 0
        for k in range(1, len(ns)):
            if ns[k] in gnodes or k == len(ns) - 1:
                part = ns[start:k + 1]
                pts = [XZ[p] for p in part]
                a = np.asarray(pts)
                e = dict(id=f'{wid}:{n}', a=part[0], b=part[-1], **base,
                         len=round(float(np.hypot(*(a[1:] - a[:-1]).T).sum()), 2), pts=rnd(pts))
                via = [[q, {g: D.ntags[p][g] for g in NODE_TAGS if g in D.ntags[p]}] for q, p in enumerate(part[1:-1], 1)
                       if p in D.ntags and any(g in D.ntags[p] for g in ('highway', 'barrier', 'traffic_calming', 'crossing'))]
                if via:
                    e['via'] = via
                edges[e['id']] = e
                for c in blocks_of_line(pts):
                    if c in per:
                        per[c]['edges'].append(e)
                        per[c]['nodes'].update((part[0], part[-1]))
                start, n = k, n + 1
        if area:
            g = Polygon([XZ[p] for p in ns])
            for c in blocks_of_line([XZ[p] for p in ns]):
                if c in per:
                    per[c]['areas'].append(dict(way=wid, highway=t['highway'], name=t.get('name'), surface=t.get('surface'),
                                                m2=round(g.area) if g.is_valid else None, pts=rnd([XZ[p] for p in ns])))
    log(f'{len(edges)} kanter')

    for wid, w in D.ways.items():
        t = w['tags']
        if t.get('railway') in RAIL and len(w['nodes']) >= 2:
            pts = [XZ[p] for p in w['nodes']]
            r = dict(way=wid, railway=t['railway'], name=t.get('name'), service=t.get('service'),
                     bridge=t.get('bridge') if t.get('bridge') not in (None, 'no') else None,
                     tunnel=t.get('tunnel') if t.get('tunnel') not in (None, 'no') else None,
                     layer=inum(t.get('layer')) or 0, pts=rnd(pts))
            for c in blocks_of_line(pts):
                if c in per:
                    per[c]['rails'].append(r)

    def add_point(kind, x, z, t, src, m2=None):
        c = W.block_of(x, z)
        if c not in per:
            return
        p = dict(kind=kind, p=[round(x, 2), round(z, 2)], osm=src)
        for k in ('name', 'capacity', 'parking', 'access', 'bicycle_parking', 'covered', 'direction', 'fee', 'operator', 'place',
                  'ref', 'shelter', 'bench', 'backrest', 'network'):
            if k in t:
                p[k] = t[k]
        if m2:
            p['m2'] = m2
        per[c]['points'].append(p)

    for nid, t in D.ntags.items():
        kind = point_kind(t)
        if kind:
            add_point(kind, *XZ[nid], t, f'n{nid}')
    for wid, w in D.ways.items():
        kind = point_kind(w['tags'])
        if kind and len(w['nodes']) >= 2:
            pts = [XZ[p] for p in w['nodes']]
            g = Polygon(pts) if D.closed(wid) else LineString(pts)
            c = g.representative_point() if g.is_valid else LineString(pts).interpolate(0.5, normalized=True)
            add_point(kind, c.x, c.y, w['tags'], f'w{wid}', round(g.area) if D.closed(wid) and g.is_valid else None)

    # how connected the nets are (undirected, over all edges once)
    def components(flag, keep=None):
        parent = {}

        def find(a):
            while parent.setdefault(a, a) != a:
                parent[a] = parent[parent[a]]
                a = parent[a]
            return a
        sel = [e for e in edges.values() if e[flag] and (keep is None or (e['a'] in keep and e['b'] in keep))]
        for e in sel:
            parent[find(e['a'])] = find(e['b'])
        size = Counter()
        for e in sel:
            size[find(e['a'])] += e['len']
        tot = sum(size.values())
        top = size.most_common(1)[0][1] if size else 0
        return dict(edges=len(sel), km=round(tot / 1000, 1), components=len(size), largest_share=round(top / tot, 4) if tot else None)
    conn = {f: components(f) for f in ('car', 'bike', 'foot')}
    log('näten:', conn)
    # the same inside the 20 districts only: the margin holds pieces (Lidingö, Nacka, Solna) whose links lie in cells not fetched
    U = W.union()
    shapely.prepare(U)
    ends = sorted({k for e in edges.values() for k in (e['a'], e['b'])})
    inside = shapely.contains_xy(U, np.array([XZ[k][0] for k in ends]), np.array([XZ[k][1] for k in ends]))
    in_union = {k for k, ok in zip(ends, inside.tolist()) if ok}
    conn_union = {f: components(f, in_union) for f in ('car', 'bike', 'foot')}
    log('näten i de 20 stadsdelarna:', conn_union)

    gl = sorted(gnodes)
    gx = np.array([XZ[k][0] for k in gl])
    gz = np.array([XZ[k][1] for k in gl])
    gy = dict(zip(gl, hojd.sample(gx, gz).tolist())) if os.path.exists(os.path.join(W.HOJD, 'index.json')) else {}
    index = dict(built=time.strftime('%Y-%m-%dT%H:%M:%S%z'), osm_base=sorted(D.osm_base), connectivity=conn, connectivity_in_districts=conn_union,
                 total=dict(nodes=len(gnodes), edges=len(edges),
                            km={c: round(sum(e['len'] for e in edges.values() if e['class'] == c) / 1000, 1) for c in O.STREET_CLASSES}),
                 blocks={})
    size = 0
    for (bx, bz), b in sorted(per.items()):
        nodes = []
        for k in sorted(b['nodes']):
            x, z = XZ[k]
            rec = [k, round(x, 2), round(z, 2), round(gy[k], 2) if k in gy and gy[k] == gy[k] else None]
            tg = D.ntags.get(k)
            if tg:
                keep = {g: tg[g] for g in NODE_TAGS if g in tg}
                if keep:
                    rec.append(keep)
            nodes.append(rec)
        es = sorted(b['edges'], key=lambda e: (e['way'], int(e['id'].split(':')[1])))
        out = dict(block=[bx, bz], bounds=list(W.block_bounds(bx, bz)), frame='game frame: x east, z south, metres; origin 59.32501 N 18.07079 E',
                   source='OpenStreetMap (ODbL), © OpenStreetMap contributors', osm_base=sorted(D.osm_base),
                   nodes=nodes, edges=es,
                   nets=dict(car=[k for k, e in enumerate(es) if e['car']], bike=[k for k, e in enumerate(es) if e['bike']],
                             foot=[k for k, e in enumerate(es) if e['foot']]),
                   cycleways=[k for k, e in enumerate(es) if e['class'] == 'cycle'],
                   footways=[k for k, e in enumerate(es) if e['class'] in ('foot', 'steps')],
                   areas=b['areas'], rails=b['rails'], points=b['points'])
        p = os.path.join(W.ROADS, f'block_{bx}_{bz}.json')
        json.dump(out, open(p, 'w'), ensure_ascii=False, separators=(',', ':'))
        size += os.path.getsize(p)
        km = Counter()
        for e in es:
            km[e['class']] += e['len']
        index['blocks'][f'{bx}_{bz}'] = dict(nodes=len(nodes), edges=len(es), km={c: round(km[c] / 1000, 2) for c in O.STREET_CLASSES},
                                             areas=len(b['areas']), rails=len(b['rails']),
                                             points=dict(Counter(q['kind'] for q in b['points'])))
    json.dump(index, open(os.path.join(W.ROADS, 'index.json'), 'w'), indent=1, ensure_ascii=False)
    log(f"skrev {len(per)} block, {size / 1e6:.1f} MB; i allt {index['total']}")


if __name__ == '__main__':
    main()
