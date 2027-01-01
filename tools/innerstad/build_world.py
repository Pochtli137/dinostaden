"""world.json: what every block and every bit of the inner city holds, out of the OSM cells (docs/innerstad-data.md).

    python3 -I tools/innerstad/build_world.py

In:  src_assets/innerstad/osm/ (fetch_osm.py), hojd/index.json if it is there, and the hand-built regions' city.json and nav.png
Out (src_assets/innerstad/, outside git):
  world.json                  per block and per bit: land and water, district, buildings, metres of street by class,
                              trees, green and squares, the hand-built regions; per block the ring of the build order
  world_compact.json          the same grid as flat arrays (district, land, hand, ring), small enough for the game
  osm/derived/water.json      the water as polygons in the game frame
  osm/derived/buildings.json  every building (ways and relations tagged building) with its tags and rings in the game frame
  osm/derived/counts.json     the counts clipped to the district polygons, for verify.py

The water: OSM has no single water polygon. The sea (Saltsjön) is `natural=coastline` lines with the land on their
left, and Mälaren is a multipolygon of 1 763 ways of which only those that touch the cells are here. Both are solved
the same way: the fetched area is cut by the lines into faces, the faces next to a coastline are sea where they lie on
its right, and the faces of a half-fetched multipolygon are coloured in turn from a closed ring (an island is not
water, the face on its other side is). Whole water polygons are taken as they are.
"""
import json
import math
import os
import sys
import time

import numpy as np
from PIL import Image, ImageDraw
import shapely
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import linemerge, polygonize, unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import world as W      # noqa: E402
import osmdata as O    # noqa: E402

RES = 2.0                                   # m per pixel of the rasters the shares are counted in
PX_BIT = int(W.BIT / RES)                   # 32
DERIVED = os.path.join(W.OSM, 'derived')
Z_CENTRALEN = W.ll2xz(59.3303, 18.0586)[1]  # the latitude of Stockholm C's hall: "Norrmalm söder om Centralen" is z above it
RING_SHARE = 0.02                           # rings 1 and 2: the block holds at least this share of such land
HAND = [dict(name='gamla_stan', dir=os.path.join(W.ROOT, 'web', 'public', 'assets', 'city')),
        dict(name='skeppsholmen', dir=os.path.join(W.ROOT, 'web', 'public', 'assets', 'regions', 'skeppsholmen'))]
GREEN = dict(leisure={'park', 'garden', 'playground', 'pitch', 'dog_park', 'golf_course'},
             landuse={'grass', 'forest', 'meadow', 'village_green', 'recreation_ground', 'cemetery', 'allotments', 'flowerbed'},
             natural={'wood', 'scrub', 'grassland', 'heath'})
T0 = time.time()


def log(*a):
    print(f'{time.time() - T0:6.1f} s', *a, flush=True)


def is_water(t):
    return t.get('natural') == 'water' or t.get('waterway') in ('riverbank', 'dock') or t.get('landuse') in ('basin', 'reservoir')


def is_green(t):
    return any(t.get(k) in v for k, v in GREEN.items())


def is_square(t, closed):
    return (t.get('highway') == 'pedestrian' and (t.get('area') == 'yes' or t.get('type') == 'multipolygon')) or \
           (t.get('place') == 'square' and closed)


def fnum(v):
    try:
        return float(str(v).replace(',', '.').replace('m', '').strip())
    except (TypeError, ValueError):
        return None


# ---------------------------------------------------------------- geometry helpers
def lines_of(g):
    if g is None or g.is_empty:
        return []
    t = g.geom_type
    if t == 'LineString':
        return [g] if g.length > 0 else []
    if t == 'LinearRing':
        return [LineString(g.coords)]
    if t in ('MultiLineString', 'GeometryCollection'):
        out = []
        for p in g.geoms:
            out += lines_of(p)
        return out
    return []


def polys_of(g):
    if g is None or g.is_empty:
        return []
    if g.geom_type == 'Polygon':
        return [g]
    if g.geom_type in ('MultiPolygon', 'GeometryCollection'):
        out = []
        for p in g.geoms:
            out += polys_of(p)
        return out
    return []


def arrangement(lines, R):
    """The faces that the lines cut the area R into."""
    parts = []
    for ln in lines:
        parts += lines_of(ln.intersection(R))
    net = unary_union(parts + lines_of(R.boundary))
    shapely.prepare(R)
    return [f for f in polygonize(net) if R.contains(f.representative_point())]


def faces_of_points(faces, pts):
    """How many of the points lie in each face."""
    if not len(pts):
        return np.zeros(len(faces), int)
    tree = STRtree(faces)
    _, b = tree.query(shapely.points(np.asarray(pts)), predicate='within')
    return np.bincount(b, minlength=len(faces))


def side_points(pts, eps=0.25, min_len=0.5):
    """Points just right and just left of each segment of a line given in (east, north)."""
    p = np.asarray(pts, dtype=float)
    d = p[1:] - p[:-1]
    L = np.hypot(d[:, 0], d[:, 1])
    ok = L > min_len
    mid = (p[1:] + p[:-1])[ok] / 2
    n = np.stack([d[ok, 1], -d[ok, 0]], 1) / L[ok, None]
    return mid + eps * n, mid - eps * n


def colour_faces(faces, seeds):
    """Two-colour the faces from the seeds: two faces that share an edge are one water and one not."""
    tree = STRtree(faces)
    a, b = tree.query(faces, predicate='intersects')
    adj = {k: set() for k in range(len(faces))}
    for i, j in zip(a.tolist(), b.tolist()):
        if i < j and faces[i].intersection(faces[j]).length > 0.05:
            adj[i].add(j)
            adj[j].add(i)
    col, queue, conflicts = dict(seeds), list(seeds), 0
    while queue:
        i = queue.pop()
        for j in adj[i]:
            if j not in col:
                col[j] = not col[i]
                queue.append(j)
            elif col[j] == col[i]:
                conflicts += 1
    return col, conflicts // 2


# ---------------------------------------------------------------- the water (in east, north: OSM's left and right)
def build_water(D, XY, R, bpts, notes):
    whole = []
    partial = []
    for wid, w in D.ways.items():
        if is_water(w['tags']) and D.closed(wid):
            g = Polygon([XY[k] for k in w['nodes']])
            g = g if g.is_valid else g.buffer(0)
            if not g.is_empty:
                whole.append(g)
    for rid, r in D.rels.items():
        if not is_water(r['tags']):
            continue
        g, complete = O.assemble(D, rid, flip=True)
        if complete and g is not None:
            whole.append(g)
        elif not complete:
            partial.append(rid)
    notes['water_whole_polygons'] = len(whole)

    # the sea: faces on the right of a coastline
    coast = [[XY[k] for k in w['nodes']] for w in D.ways.values() if w['tags'].get('natural') == 'coastline' and len(w['nodes']) >= 2]
    sea = []
    if coast:
        faces = arrangement([LineString(c) for c in coast], R)
        right = np.concatenate([side_points(c)[0] for c in coast])
        left = np.concatenate([side_points(c)[1] for c in coast])
        vr, vl = faces_of_points(faces, right), faces_of_points(faces, left)
        conf = []
        for k, f in enumerate(faces):
            if vr[k] > vl[k]:
                sea.append(f)
            if vr[k] and vl[k] and min(vr[k], vl[k]) > 0.02 * max(vr[k], vl[k]):
                conf.append(dict(area_km2=round(f.area / 1e6, 3), sea_votes=int(vr[k]), land_votes=int(vl[k])))
        notes['coastline'] = dict(ways=len(coast), faces=len(faces), sea_faces=len(sea),
                                  sea_km2=round(sum(f.area for f in sea) / 1e6, 2), mixed_faces=conf)

    # half-fetched multipolygons (Mälaren)
    half = []
    notes['water_partial_relations'] = []
    for rid in partial:
        r = D.rels[rid]
        mem = [(LineString([XY[k] for k in D.ways[ref]['nodes']]), role) for t, ref, role in r['members']
               if t == 'way' and ref in D.ways and len(D.ways[ref]['nodes']) >= 2]
        if not mem:
            continue
        faces = arrangement([m[0] for m in mem], R)
        tree = STRtree(faces)
        seeds, rings = {}, 0
        merged = linemerge([m[0] for m in mem])
        for ring in lines_of(merged):
            if not ring.is_ring:
                continue
            P = Polygon(ring)
            if not P.is_valid or P.area < 1:
                continue
            roles = [role for ln, role in mem if ring.distance(Point(ln.coords[len(ln.coords) // 2])) < 1e-6]
            inner = roles.count('inner') > len(roles) / 2
            c = np.asarray(ring.coords)
            d = c[1:] - c[:-1]
            L = np.hypot(d[:, 0], d[:, 1])
            k = int(np.argmax(L))
            m = (c[k] + c[k + 1]) / 2
            n = np.array([d[k, 1], -d[k, 0]]) / L[k]
            for s in (1, -1):
                q = Point(m + s * 0.25 * n)
                if P.contains(q) and R.contains(q):
                    hit = tree.query(q, predicate='within')
                    if len(hit):
                        seeds[int(hit[0])] = not inner
                        rings += 1
        how = 'rings'
        if not seeds:      # no closed ring in the area: the face with the most houses is land
            cnt = faces_of_points(faces, bpts)
            seeds = {int(np.argmax(cnt)): False}
            how = 'houses'
        col, conflicts = colour_faces(faces, seeds)
        wf = [faces[k] for k, v in col.items() if v]
        half += wf
        notes['water_partial_relations'].append(dict(
            rel=rid, name=r['tags'].get('name'), members=len(r['members']), members_here=len(mem), faces=len(faces),
            seeded_by=how, seeds=rings, conflicts=conflicts, uncoloured=len(faces) - len(col),
            water_km2=round(sum(f.area for f in wf) / 1e6, 2)))
    water = unary_union(whole + sea + half).intersection(R)
    return water


# ---------------------------------------------------------------- rasters
class Grid:
    def __init__(self):
        self.bx0, self.bz0, self.bx1, self.bz1 = W.extent()
        self.x0, self.z0 = self.bx0 * W.BLOCK, self.bz0 * W.BLOCK
        self.ni, self.nj = (self.bx1 - self.bx0) * W.BLOCK_BITS, (self.bz1 - self.bz0) * W.BLOCK_BITS
        self.i0, self.j0 = self.bx0 * W.BLOCK_BITS, self.bz0 * W.BLOCK_BITS
        self.nx, self.nz = self.ni * PX_BIT, self.nj * PX_BIT

    def px(self, coords):
        return [((x - self.x0) / RES - 0.5, (z - self.z0) / RES - 0.5) for x, z in coords]

    def raster(self, items):
        """items: (polygon in the game frame, value). Larger ones are drawn first, so that a hole can hold a smaller one."""
        im = Image.new('L', (self.nx, self.nz), 0)
        dr = ImageDraw.Draw(im)
        for g, v in sorted(items, key=lambda it: -it[0].area):
            if len(g.exterior.coords) < 3:
                continue
            dr.polygon(self.px(g.exterior.coords), fill=v)
            for h in g.interiors:
                dr.polygon(self.px(h.coords), fill=0)
        return np.asarray(im)

    def per_bit(self, mask):
        """Share of each bit where the mask is true."""
        return mask.reshape(self.nj, PX_BIT, self.ni, PX_BIT).mean(axis=(1, 3), dtype=np.float64)

    def bin_points(self, x, z, weights=None):
        """Points of the frame summed per bit."""
        i = np.floor(np.asarray(x) / W.BIT).astype(int) - self.i0
        j = np.floor(np.asarray(z) / W.BIT).astype(int) - self.j0
        ok = (i >= 0) & (i < self.ni) & (j >= 0) & (j < self.nj)
        flat = j[ok] * self.ni + i[ok]
        w = None if weights is None else np.asarray(weights)[ok]
        return np.bincount(flat, weights=w, minlength=self.ni * self.nj).reshape(self.nj, self.ni)

    def per_block(self, a, how='sum'):
        b = a.reshape(self.nj // W.BLOCK_BITS, W.BLOCK_BITS, self.ni // W.BLOCK_BITS, W.BLOCK_BITS)
        return b.sum(axis=(1, 3)) if how == 'sum' else b.mean(axis=(1, 3))


def flip(g):
    return shapely.transform(g, lambda c: c * np.array([1.0, -1.0]))


def rings_json(g):
    return [[[round(x, 2), round(z, 2)] for x, z in r.coords] for r in [g.exterior, *g.interiors]]


def line_metres(G, lines, step=1.0):
    """Metres of the lines per bit: each segment is cut into pieces of at most `step` and each piece goes to the bit
    of its middle."""
    if not lines:
        return np.zeros((G.nj, G.ni))
    A = np.concatenate([np.asarray(ln[:-1], dtype=float) for ln in lines])
    B = np.concatenate([np.asarray(ln[1:], dtype=float) for ln in lines])
    L = np.hypot(*(B - A).T)
    n = np.maximum(1, np.ceil(L / step)).astype(int)
    idx = np.repeat(np.arange(len(L)), n)
    first = np.cumsum(n) - n
    t = (np.arange(len(idx)) - first[idx] + 0.5) / n[idx]
    P = A[idx] + (B - A)[idx] * t[:, None]
    return G.bin_points(P[:, 0], P[:, 1], (L / n)[idx])


def main():
    os.makedirs(DERIVED, exist_ok=True)
    D = O.load()
    log(f'{len(D.cells)} celler: {len(D.nodes)} noder, {len(D.ways)} linjer, {len(D.rels)} relationer')
    ids = list(D.nodes.keys())
    ll = np.array([D.nodes[k] for k in ids], dtype=np.float64)
    nx, nz = W.ll2xz(ll[:, 0], ll[:, 1])
    XZ = dict(zip(ids, zip(nx.tolist(), nz.tolist())))
    XY = dict(zip(ids, zip(nx.tolist(), (-nz).tolist())))
    G = Grid()
    notes = {}

    ds = W.districts()
    U = W.union()
    shapely.prepare(U)
    fetched = unary_union([box(*W.block_bounds(*c)) for c in D.cells])
    R = flip(fetched)

    # ---- buildings
    buildings = []
    for wid, w in D.ways.items():
        t = w['tags']
        if 'building' not in t:
            continue
        pts = [XZ[k] for k in w['nodes']]
        line = LineString(pts) if len(pts) >= 2 else None
        g = None
        if D.closed(wid):
            g = Polygon(pts)
            g = g if g.is_valid else g.buffer(0)
            g = max(polys_of(g), key=lambda p: p.area) if polys_of(g) else None
        buildings.append(dict(id=f'w{wid}', tags=t, poly=g, touch=line, nodes=w['nodes']))
    for rid, r in D.rels.items():
        t = r['tags']
        if 'building' not in t:
            continue
        g, complete = O.assemble(D, rid)
        mem = [LineString([XZ[k] for k in D.ways[ref]['nodes']]) for tp, ref, _ in r['members']
               if tp == 'way' and ref in D.ways and len(D.ways[ref]['nodes']) >= 2]
        rn = [k for tp, ref, _ in r['members'] if tp == 'way' and ref in D.ways for k in D.ways[ref]['nodes']] + \
             [ref for tp, ref, _ in r['members'] if tp == 'node' and ref in XZ]
        buildings.append(dict(id=f'r{rid}', tags=t, poly=g, touch=unary_union(mem) if mem else None, complete=complete, nodes=rn))
    for b in buildings:
        g = b['poly']
        c = g.representative_point() if g is not None else (b['touch'].interpolate(0.5, normalized=True) if b['touch'] is not None else None)
        b['c'] = (c.x, c.y) if c is not None else None
    bl = [b for b in buildings if b['c'] is not None]
    bc = np.array([b['c'] for b in bl])
    log(f"{len(buildings)} hus i cellerna ({sum(b['id'][0] == 'r' for b in buildings)} relationer), {sum(b['poly'] is None for b in buildings)} utan yta")

    # ---- water
    water_xy = build_water(D, XY, R, np.column_stack([bc[:, 0], -bc[:, 1]]), notes)
    water = flip(water_xy)
    wpolys = polys_of(water)
    log(f'vatten: {len(wpolys)} ytor, {water.area / 1e6:.2f} km² av {fetched.area / 1e6:.2f} km² hämtat')
    shapely.prepare(water)
    in_water = shapely.contains_xy(water, bc[:, 0], bc[:, 1])
    notes['buildings_in_water'] = dict(n=int(in_water.sum()), ids=[bl[k]['id'] for k in np.nonzero(in_water)[0][:40]])
    json.dump(dict(frame='game frame: x east, z south, metres', source='OpenStreetMap (ODbL), © OpenStreetMap contributors',
                   polygons=[rings_json(p) for p in wpolys]), open(os.path.join(DERIVED, 'water.json'), 'w'))

    # ---- rasters: fetched, water, districts, built, green, squares
    m_fetched = G.raster([(p, 1) for p in polys_of(fetched)]) > 0
    m_water = G.raster([(p, 1) for p in wpolys]) > 0
    r_dist = G.raster([(p, k + 1) for k, d in enumerate(W.DISTRICTS) for p in polys_of(ds[d['name']])])
    m_built = G.raster([(p, 1) for b in buildings if b['poly'] is not None for p in polys_of(b['poly'])]) > 0
    green, squares = [], []
    for wid, w in D.ways.items():
        t = w['tags']
        if D.closed(wid) and (is_green(t) or is_square(t, True)):
            g = O.way_polygon(D, wid)
            if g is not None:
                (green if is_green(t) else squares).extend(polys_of(g))
    skipped = 0
    for rid, r in D.rels.items():
        t = r['tags']
        if is_green(t) or is_square(t, True):
            g, complete = O.assemble(D, rid)
            if g is None or not complete:
                skipped += 1
                continue
            (green if is_green(t) else squares).extend(polys_of(g))
    notes['green_or_square_relations_skipped'] = skipped
    m_green = (G.raster([(p, 1) for p in green]) > 0) & ~m_water
    m_square = G.raster([(p, 1) for p in squares]) > 0
    log(f'raster {G.nx} x {G.nz} à {RES} m: {len(green)} gröna ytor, {len(squares)} torg')

    fetched_bit = G.per_bit(m_fetched) > 0.5
    water_bit = G.per_bit(m_water)
    built_bit = G.per_bit(m_built)
    green_bit = G.per_bit(m_green)
    square_bit = G.per_bit(m_square)
    nd = len(W.DISTRICTS)
    share = np.stack([G.per_bit(r_dist == k + 1) for k in range(nd)])                 # with the district's water
    land_share = np.stack([G.per_bit((r_dist == k + 1) & ~m_water) for k in range(nd)])
    south = np.zeros_like(m_water)
    south[int((Z_CENTRALEN - G.z0) / RES):, :] = True
    k_norr, k_soder = W.DISTRICT_INDEX['Norrmalm'], W.DISTRICT_INDEX['Södermalm']
    norr_south_bit = G.per_bit((r_dist == k_norr + 1) & ~m_water & south)
    dist_bit = np.where(share.max(axis=0) > 0, share.argmax(axis=0) + 1, 0)

    # ---- streets, trees
    street = {c: [] for c in O.STREET_CLASSES}
    hw_lines, hw_ids, areas = [], [], 0
    by_highway = {}
    for wid, w in D.ways.items():
        t = w['tags']
        if 'highway' not in t or len(w['nodes']) < 2:
            continue
        pts = [XZ[k] for k in w['nodes']]
        hw_lines.append(LineString(pts))
        hw_ids.append(wid)
        if O.is_area(t, D.closed(wid)):
            areas += 1
            continue
        street[O.street_class(t)].append(pts)
        by_highway.setdefault(t['highway'], []).append(pts)
    street_bit = {c: line_metres(G, v) for c, v in street.items()}
    rows_tr = [[XZ[k] for k in w['nodes']] for w in D.ways.values() if w['tags'].get('natural') == 'tree_row' and len(w['nodes']) >= 2]
    treerow_bit = line_metres(G, rows_tr)
    tree_ids = [k for k, t in D.ntags.items() if t.get('natural') == 'tree']
    txz = np.array([XZ[k] for k in tree_ids])
    tree_bit = G.bin_points(txz[:, 0], txz[:, 1])
    bld_bit = G.bin_points(bc[:, 0], bc[:, 1])
    log(f"{len(hw_lines)} highway-linjer ({areas} ytor), " + ', '.join(f'{c} {street_bit[c].sum() / 1000:.0f} km' for c in O.STREET_CLASSES)
        + f', {len(tree_ids)} träd, {len(rows_tr)} trädrader')

    # ---- the counts as Overpass counts an area: a way or a relation is in it where one of its nodes is, a node where it lies
    def owners(node_lists):
        owner = np.concatenate([np.full(len(ns), n) for n, ns in enumerate(node_lists)])
        pts = np.array([XZ[k] for ns in node_lists for k in ns])
        return owner, pts
    ob, pb = owners([b['nodes'] for b in buildings])
    oh, ph = owners([D.ways[wid]['nodes'] for wid in hw_ids])
    is_rel = np.array([b['id'][0] == 'r' for b in buildings])

    def masks(g):
        shapely.prepare(g)
        ib = np.zeros(len(buildings), bool)
        ib[np.unique(ob[shapely.contains_xy(g, pb[:, 0], pb[:, 1])])] = True
        ih = np.zeros(len(hw_ids), bool)
        ih[np.unique(oh[shapely.contains_xy(g, ph[:, 0], ph[:, 1])])] = True
        return ib, ih, shapely.contains_xy(g, txz[:, 0], txz[:, 1])

    def tally(m):
        ib, ih, it = m
        return dict(buildings=int(ib.sum()), building_ways=int((ib & ~is_rel).sum()), building_relations=int((ib & is_rel).sum()),
                    highway_ways=int(ih.sum()), trees=int(it.sum()))

    def either(ms):
        return tuple(np.any([m[k] for m in ms], axis=0) for k in range(3))
    dm = {d['name']: masks(ds[d['name']]) for d in W.DISTRICTS}
    mu = either(list(dm.values()))
    in_u_b = mu[0]
    counts = dict(note='a way or relation counts in a district where it has a node inside it (as Overpass counts an area; a node on '
                       'the border is in neither). `union` and `tull` count each element once over the districts, `sum_each` adds '
                       'the districts (a street across a border counts twice), `union_polygon` counts what has a node inside '
                       'the districts taken as one area (with the streets that lie on a border between two districts)',
                  union=tally(mu), tull=tally(either([dm[d['name']] for d in W.DISTRICTS if d['tull']])),
                  union_polygon=tally(masks(U)), each={n: tally(m) for n, m in dm.items()},
                  cells=dict(buildings=len(buildings), highway_ways=len(hw_lines), trees=len(tree_ids)), osm_base=sorted(D.osm_base))
    counts['sum_each'] = {k: sum(v[k] for v in counts['each'].values()) for k in counts['union']}
    ub = [b for b, k in zip(buildings, in_u_b) if k]
    counts['tags_in_union'] = dict(levels=sum('building:levels' in b['tags'] for b in ub), height=sum('height' in b['tags'] for b in ub),
                                   roof_shape=sum('roof:shape' in b['tags'] for b in ub))
    json.dump(counts, open(os.path.join(DERIVED, 'counts.json'), 'w'), indent=1, ensure_ascii=False)
    log('i stadsdelarnas union:', counts['union'], '; summan av stadsdelarna:', counts['sum_each'])

    # ---- buildings.json
    di = r_dist
    out_b = []
    for b in buildings:
        if b['c'] is None:
            continue
        x, z = b['c']
        px, pz = int((x - G.x0) / RES), int((z - G.z0) / RES)
        k = int(di[pz, px]) if 0 <= px < G.nx and 0 <= pz < G.nz else 0
        t = b['tags']
        rec = dict(id=b['id'], c=[round(x, 2), round(z, 2)], bit=list(W.bit_of(x, z)), district=k,
                   levels=fnum(t.get('building:levels')), height=fnum(t.get('height')), tags=t,
                   rings=[rings_json(p) for p in polys_of(b['poly'])] if b['poly'] is not None else [])
        if b.get('complete') is False:
            rec['incomplete'] = True
        out_b.append(rec)
    json.dump(dict(frame='game frame: x east, z south, metres', source='OpenStreetMap (ODbL), © OpenStreetMap contributors',
                   districts=[None] + [d['name'] for d in W.DISTRICTS], buildings=out_b),
              open(os.path.join(DERIVED, 'buildings.json'), 'w'), ensure_ascii=False)

    # ---- the hand-built regions
    hand_bit = np.zeros((G.nj, G.ni), int)
    hand_walk = np.zeros((G.nj, G.ni))
    regions = []
    for k, h in enumerate(HAND, 1):
        cj = os.path.join(h['dir'], 'city.json')
        if not os.path.exists(cj):
            notes.setdefault('hand_missing', []).append(h['name'])
            continue
        L = json.load(open(cj))
        nav = L['nav']
        img = np.asarray(Image.open(os.path.join(h['dir'], nav['png'])))
        rr, cc = np.nonzero((img & nav['bits']['hero']) > 0)
        x = nav['origin'][0] + (cc + 0.5) * nav['cell']
        z = nav['origin'][1] + (rr + 0.5) * nav['cell']
        hand_walk += G.bin_points(x, z) / (W.BIT / nav['cell']) ** 2
        tiles = [(t['i'], t['j']) for t in L['tiles']['list']]
        for i, j in tiles:
            if 0 <= i - G.i0 < G.ni and 0 <= j - G.j0 < G.nj and not hand_bit[j - G.j0, i - G.i0]:
                hand_bit[j - G.j0, i - G.i0] = k
        regions.append(dict(k=k, name=h['name'], bounds=L['bounds'], tiles=len(tiles), walkable_m2=round(len(rr) * nav['cell'] ** 2),
                            nav=dict(origin=nav['origin'], cell=nav['cell'], w=nav['w'], h=nav['h'])))
    log('handbyggt:', [(r['name'], r['tiles'], 'delar', r['walkable_m2'], 'm² gångbart') for r in regions])

    # ---- blocks and rings
    heights = {}
    hp = os.path.join(W.HOJD, 'index.json')
    if os.path.exists(hp):
        heights = json.load(open(hp))['blocks']
    cellset = set(D.cells)
    blk_land = [G.per_block(land_share[k], 'mean') for k in range(nd)]
    blk_share = [G.per_block(share[k], 'mean') for k in range(nd)]
    blk_norr_south = G.per_block(norr_south_bit, 'mean')
    blk_hand = {r['k']: G.per_block((hand_bit == r['k']).astype(float)) for r in regions}
    origin_blocks = {(int(bx) + G.bx0, int(bz) + G.bz0) for bz, bx in zip(*np.nonzero(blk_hand.get(1, np.zeros((1, 1))) > 0))}
    blocks = []
    for bz in range(G.bz0, G.bz1):
        for bx in range(G.bx0, G.bx1):
            a, b = bz - G.bz0, bx - G.bx0
            sl = (slice(a * 16, a * 16 + 16), slice(b * 16, b * 16 + 16))
            has = (bx, bz) in cellset
            lands = {W.DISTRICTS[k]['name']: float(blk_land[k][a, b]) for k in range(nd) if blk_land[k][a, b] > 1e-4}
            shares = {W.DISTRICTS[k]['name']: round(float(blk_share[k][a, b]), 4) for k in range(nd) if blk_share[k][a, b] > 1e-4}
            ring, why = None, None
            if has and lands:
                if (bx, bz) in origin_blocks and lands.get('Södermalm', 0) >= RING_SHARE:
                    ring, why = 1, 'Södermalms norra kant vid Slussen'
                elif blk_norr_south[a, b] >= RING_SHARE:
                    ring, why = 2, 'Norrmalm söder om Centralen'
                else:
                    ring = min(W.DISTRICTS[W.DISTRICT_INDEX[n]]['ring'] for n in lands)
                    why = {3: 'innanför tullarna', 4: 'Djurgården', 5: 'Gärdet', 6: 'Hjorthagen och Norra Djurgården', 7: 'Essingeöarna'}[ring]
            x0, z0, x1, z1 = W.block_bounds(bx, bz)
            rec = dict(bx=bx, bz=bz, id=W.block_id(bx, bz), bounds=[x0, z0, x1, z1], fetched=has, ring=ring, ring_why=why,
                       dist=round(math.hypot((x0 + x1) / 2, (z0 + z1) / 2)))
            if has:
                top = max(shares, key=shares.get) if shares else None
                rec.update(land=round(float(1 - water_bit[sl].mean()), 4), water=round(float(water_bit[sl].mean()), 4),
                           district=top, districts=shares, district_land={n: round(v, 4) for n, v in lands.items()},
                           buildings=int(bld_bit[sl].sum()), built=round(float(built_bit[sl].mean()), 4),
                           street_m={c: round(float(street_bit[c][sl].sum())) for c in O.STREET_CLASSES},
                           trees=int(tree_bit[sl].sum()), tree_row_m=round(float(treerow_bit[sl].sum())),
                           green=round(float(green_bit[sl].mean()), 4), square=round(float(square_bit[sl].mean()), 4),
                           hand={r['name']: int(blk_hand[r['k']][a, b]) for r in regions if blk_hand[r['k']][a, b] > 0},
                           hand_walk_m2=round(float(hand_walk[sl].sum()) * W.BIT ** 2))
                hh = heights.get(f'{bx}_{bz}')
                if hh:
                    rec['height'] = dict(min=hh['min'], max=hh['max'], mean=hh['mean'])
            blocks.append(rec)
    order = sorted([b for b in blocks if b['ring'] is not None], key=lambda b: (b['ring'], b['dist'], b['bz'], b['bx']))
    for n, b in enumerate(order):
        b['order'] = n
    log('ringar:', {r: sum(b['ring'] == r for b in blocks) for r in (1, 2, 3, 4, 5, 6, 7, None)})

    # ---- bits
    fields = ['i', 'j', 'land', 'district', 'buildings', 'built', 'car_m', 'foot_m', 'cycle_m', 'steps_m', 'other_m', 'trees',
              'tree_row_m', 'green', 'square', 'hand', 'hand_walk']
    rows = []
    for a in range(G.nj):
        for b in range(G.ni):
            if not fetched_bit[a, b]:
                continue
            rows.append([b + G.i0, a + G.j0, round(float(1 - water_bit[a, b]), 3), int(dist_bit[a, b]), int(bld_bit[a, b]),
                         round(float(built_bit[a, b]), 3), *[round(float(street_bit[c][a, b]), 1) for c in O.STREET_CLASSES],
                         int(tree_bit[a, b]), round(float(treerow_bit[a, b]), 1), round(float(green_bit[a, b]), 3),
                         round(float(square_bit[a, b]), 3), int(hand_bit[a, b]), round(float(hand_walk[a, b]), 3)])
    frame = dict(origin=[W.LAT0, W.LON0], axes='x east, y up, z south', units='m')
    extent = dict(bx0=G.bx0, bz0=G.bz0, bx1=G.bx1, bz1=G.bz1, i0=G.i0, j0=G.j0, ni=G.ni, nj=G.nj,
                  note='bx1, bz1 exclusive; bit (i, j) covers x 64 i .. 64 (i+1), z 64 j .. 64 (j+1); block = 16 x 16 bits')
    dlist = [dict(k=k + 1, name=d['name'], rel=d['rel'], tull=d['tull'], ring=d['ring'], area_km2=round(ds[d['name']].area / 1e6, 3),
                  land_km2=round(float(land_share[k].sum()) * W.BIT ** 2 / 1e6, 3), **counts['each'][d['name']])
             for k, d in enumerate(W.DISTRICTS)]
    world = dict(
        about='Stockholms innerstad per block (1 024 m) och bit (64 m): tools/innerstad/build_world.py, docs/innerstad-data.md',
        source='OpenStreetMap (ODbL), © OpenStreetMap contributors; heights Lantmäteriet (CC0) via Mapterhorn',
        built=time.strftime('%Y-%m-%dT%H:%M:%S%z'), osm_base=sorted(D.osm_base), frame=frame, bit=W.BIT, block=W.BLOCK,
        block_bits=W.BLOCK_BITS, extent=extent, margin_m=W.MARGIN,
        street_classes=dict(car=sorted(O.CAR), foot=sorted(O.FOOT), cycle=sorted(O.CYCLE) + ['path with bicycle=designated'],
                            steps=sorted(O.STEPS), other='every other highway value'),
        rings={'1': 'Södermalms norra kant vid Slussen', '2': 'Norrmalm söder om Centralen', '3': 'resten innanför tullarna',
               '4': 'Djurgården', '5': 'Gärdet', '6': 'Hjorthagen och Norra Djurgården', '7': 'Essingeöarna',
               'null': 'ingen mark i någon av de 20 stadsdelarna (marginalen)'},
        ring_rule=dict(share=RING_SHARE, z_centralen=round(Z_CENTRALEN, 1), origin_blocks=sorted(origin_blocks)),
        districts=dlist, regions=regions, totals=counts['union'], totals_sum_of_districts=counts['sum_each'], notes=notes, blocks=blocks,
        bits=dict(fields=fields, note='land, built, green, square and hand_walk are shares of the bit (0..1); district is k in '
                  'districts (0 none); hand is k in regions (0 none): the region has a built tile there', rows=rows))
    json.dump(world, open(W.WORLD_JSON, 'w'), ensure_ascii=False)
    ring_grid = np.full((G.bz1 - G.bz0, G.bx1 - G.bx0), -1, int)
    for b in blocks:
        if b['ring'] is not None:
            ring_grid[b['bz'] - G.bz0, b['bx'] - G.bx0] = b['ring']
    compact = dict(about='world.json i korthet: platta listor rad för rad (j, sedan i) över hela rutan; land i procent, -1 där '
                         'cellen inte är hämtad; district och hand är index i districts och regions (0 ingen); block_ring -1 ingen ring',
                   frame=frame, bit=W.BIT, block=W.BLOCK, extent=extent,
                   districts=[None] + [d['name'] for d in W.DISTRICTS], regions=[None] + [r['name'] for r in regions],
                   fetched=fetched_bit.astype(int).ravel().tolist(),
                   district=dist_bit.ravel().tolist(),
                   land=np.where(fetched_bit, np.round((1 - water_bit) * 100), -1).astype(int).ravel().tolist(),
                   hand=hand_bit.ravel().tolist(), block_ring=ring_grid.ravel().tolist())
    json.dump(compact, open(W.WORLD_COMPACT, 'w'), ensure_ascii=False, separators=(',', ':'))
    log(f"skrev world.json {os.path.getsize(W.WORLD_JSON) // 1024} kB ({len(blocks)} block, {len(rows)} bitar), "
        f"world_compact.json {os.path.getsize(W.WORLD_COMPACT) // 1024} kB, "
        f"buildings.json {os.path.getsize(os.path.join(DERIVED, 'buildings.json')) // 1024} kB, "
        f"water.json {os.path.getsize(os.path.join(DERIVED, 'water.json')) // 1024} kB")
    print(json.dumps(notes, indent=1, ensure_ascii=False))


if __name__ == '__main__':
    main()
