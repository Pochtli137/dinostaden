"""Read the inner city's OSM cells (written by fetch_osm.py) and hand them to a builder (docs/innerstad-data.md).

    python3 -I tools/innerstad/osmdata.py --block 0 0 --margin 128 --out /path/osm_raw.osm
    python3 -I tools/innerstad/osmdata.py --box -200 300 400 900 --out /path/osm_raw.osm

The file written is OSM XML as the OSM API's map call gives it (nodes with lat and lon, ways with nd refs, relations
with members, all tags), which is what tools/slice/build_region.py `load_osm` and tools/slice/build_level.py read.
It differs from the API's answer in three ways: no version, timestamp, changeset or user on the elements (none of the
builders read them, and user names are personal data), every way that touches the box is whole (all its nodes), and
the member ways of multipolygons that touch the box are included even where they lie outside it.

From Python:
    import osmdata
    D = osmdata.load()                          # everything, merged over the cells
    D = osmdata.load_box(x0, z0, x1, z1)        # what touches a box in the game frame
    D.nodes[id] -> (lat, lon)    D.ntags[id] -> tags    D.ways[id] -> dict(tags, nodes)    D.rels[id] -> dict(tags, members)
    D.xz(id) -> (x, z)           D.line(way id) -> [(x, z), ...]
Ids are ints. Everything read is data and is never executed.
"""
import argparse
import json
import os
import sys
from xml.sax.saxutils import quoteattr

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import world as W  # noqa: E402

# ---------------------------------------------------------------- street classes (shared by build_world.py and build_roads.py)
CAR = {'motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link',
       'tertiary', 'tertiary_link', 'unclassified', 'residential', 'living_street', 'service', 'busway'}
FOOT = {'footway', 'pedestrian', 'path', 'platform'}
CYCLE = {'cycleway'}
STEPS = {'steps'}
STREET_CLASSES = ('car', 'foot', 'cycle', 'steps', 'other')


def street_class(tags):
    """'car' (a street cars drive on), 'foot' (footway, pedestrian street, path), 'cycle' (cycleway), 'steps'
    or 'other' (under construction, proposed, corridors, elevators, tracks and the like)."""
    h = tags.get('highway')
    if h in CAR:
        return 'car'
    if h in STEPS:
        return 'steps'
    if h in CYCLE:
        return 'cycle'
    if h == 'path' and tags.get('bicycle') == 'designated' and tags.get('foot') not in ('designated', 'yes'):
        return 'cycle'
    if h in FOOT:
        return 'foot'
    return 'other'


def is_area(tags, closed):
    """A highway way that is an area (a square, a pedestrian area), not a line."""
    return closed and tags.get('area') == 'yes'


class Data:
    def __init__(self):
        self.nodes, self.ntags, self.ways, self.rels = {}, {}, {}, {}
        self.cells, self.osm_base = [], set()

    def add(self, raw):
        for el in raw['elements']:
            t = el['type']
            if t == 'node':
                self.nodes[el['id']] = (el['lat'], el['lon'])
                if el.get('tags'):
                    self.ntags[el['id']] = el['tags']
            elif t == 'way':
                self.ways[el['id']] = dict(tags=el.get('tags', {}), nodes=el.get('nodes', []))
            elif t == 'relation':
                self.rels[el['id']] = dict(tags=el.get('tags', {}),
                                           members=[(m['type'], m['ref'], m.get('role', '')) for m in el.get('members', [])])
        ts = raw.get('osm3s', {}).get('timestamp_osm_base')
        if ts:
            self.osm_base.add(ts)

    def xz(self, nid):
        la, lo = self.nodes[nid]
        return W.ll2xz(la, lo)

    def line(self, wid):
        """The way's points in the game frame; nodes that are missing (never the case for a fetched way) are skipped."""
        nd = self.nodes
        return [W.ll2xz(*nd[k]) for k in self.ways[wid]['nodes'] if k in nd]

    def closed(self, wid):
        ns = self.ways[wid]['nodes']
        return len(ns) >= 4 and ns[0] == ns[-1]


def cell_path(bx, bz):
    return os.path.join(W.OSM_CELLS, f'cell_{bx}_{bz}.json')


def cells_on_disk():
    return [c for c in W.cells() if os.path.exists(cell_path(*c))]


def load(cells=None):
    """Merge cells (all fetched ones by default) into one Data. An element in several cells is the same element."""
    D = Data()
    cells = list(cells if cells is not None else cells_on_disk())
    ip = os.path.join(W.OSM_CELLS, 'index.json')
    index = json.load(open(ip)) if os.path.exists(ip) else {}
    # where two cells hold the same element in two versions the later one wins: read the older source (the extract) first
    cells.sort(key=lambda c: index.get(f'{c[0]}_{c[1]}', {}).get('source', 'overpass') != 'extract')
    D.sources = {}
    for bx, bz in cells:
        src = index.get(f'{bx}_{bz}', {}).get('source', 'overpass')
        D.sources[src] = D.sources.get(src, 0) + 1
        p = cell_path(bx, bz)
        if not os.path.exists(p):
            continue
        with open(p) as f:
            D.add(json.load(f))
        D.cells.append((bx, bz))
    return D


MP_TYPES = ('multipolygon', 'building')
MP_MAX_MEMBERS = 400    # larger ones (Mälaren, the coastline, national parks) are not completed


def load_box(x0, z0, x1, z1, complete=True):
    """What touches a box in the game frame: the nodes in it, the ways that touch it (whole), the relations with such a
    member (member lists whole), and with `complete` the member ways of the multipolygons among them, wherever they lie."""
    from shapely.geometry import LineString, box
    full = load(W.blocks_in(x0, z0, x1, z1))
    B = box(x0, z0, x1, z1)
    D = Data()
    D.cells, D.osm_base = full.cells, full.osm_base
    keep_n = set()
    for nid, (la, lo) in full.nodes.items():
        x, z = W.ll2xz(la, lo)
        if x0 <= x <= x1 and z0 <= z <= z1:
            keep_n.add(nid)
    for wid, w in full.ways.items():
        ns = w['nodes']
        if any(k in keep_n for k in ns):
            D.ways[wid] = w
        elif len(ns) >= 2:
            pts = full.line(wid)
            if len(pts) >= 2 and LineString(pts).intersects(B):
                D.ways[wid] = w
    for rid, r in full.rels.items():
        if any((t == 'node' and ref in keep_n) or (t == 'way' and ref in D.ways) for t, ref, _ in r['members']):
            D.rels[rid] = r
    if complete:
        want = set()
        for rid, r in D.rels.items():
            if r['tags'].get('type') in MP_TYPES and len(r['members']) <= MP_MAX_MEMBERS:
                want.update(ref for t, ref, _ in r['members'] if t == 'way' and ref not in D.ways)
        miss = {k for k in want if k not in full.ways}
        for k in want - miss:
            D.ways[k] = full.ways[k]
        if miss:   # look in the ring of cells around
            around = [c for c in W.blocks_in(x0 - W.BLOCK, z0 - W.BLOCK, x1 + W.BLOCK, z1 + W.BLOCK) if c not in full.cells]
            more = load(around)
            for k in miss:
                if k in more.ways:
                    D.ways[k] = more.ways[k]
                    for n in more.ways[k]['nodes']:
                        if n in more.nodes:
                            full.nodes[n] = more.nodes[n]
                            if n in more.ntags:
                                full.ntags[n] = more.ntags[n]
    for w in D.ways.values():
        keep_n.update(w['nodes'])
    for nid in keep_n:
        if nid in full.nodes:
            D.nodes[nid] = full.nodes[nid]
            if nid in full.ntags:
                D.ntags[nid] = full.ntags[nid]
    return D


def write_xml(D, path, bounds=None):
    """OSM XML as the API's map call (see the module text)."""
    with open(path, 'w', encoding='utf-8') as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<osm version="0.6" generator="tools/innerstad/osmdata.py" '
                'copyright="OpenStreetMap and contributors" attribution="http://www.openstreetmap.org/copyright" '
                'license="http://opendatacommons.org/licenses/odbl/1-0/">\n')
        if bounds:
            s, w, n, e = bounds
            f.write(f' <bounds minlat="{s:.7f}" minlon="{w:.7f}" maxlat="{n:.7f}" maxlon="{e:.7f}"/>\n')

        def tags(tg):
            return ''.join(f'  <tag k={quoteattr(str(k))} v={quoteattr(str(v))}/>\n' for k, v in tg.items())
        for nid in sorted(D.nodes):
            la, lo = D.nodes[nid]
            tg = D.ntags.get(nid)
            if tg:
                f.write(f' <node id="{nid}" lat="{la:.7f}" lon="{lo:.7f}">\n{tags(tg)} </node>\n')
            else:
                f.write(f' <node id="{nid}" lat="{la:.7f}" lon="{lo:.7f}"/>\n')
        for wid in sorted(D.ways):
            w = D.ways[wid]
            f.write(f' <way id="{wid}">\n' + ''.join(f'  <nd ref="{k}"/>\n' for k in w['nodes']) + tags(w['tags']) + ' </way>\n')
        for rid in sorted(D.rels):
            r = D.rels[rid]
            f.write(f' <relation id="{rid}">\n'
                    + ''.join(f'  <member type="{t}" ref="{ref}" role={quoteattr(str(role))}/>\n' for t, ref, role in r['members'])
                    + tags(r['tags']) + ' </relation>\n')
        f.write('</osm>\n')


# ---------------------------------------------------------------- multipolygons
def assemble(D, rid, flip=False):
    """(geometry or None, complete) for a multipolygon relation: its outer rings minus its inner rings, as shapely
    geometry in the game frame (x, z), or with flip in the pilot frame (x, y north). `complete` is False where a member
    way is not in D; the geometry is then what the present ways close."""
    from shapely.geometry import LineString
    from shapely.ops import linemerge, polygonize, unary_union
    r = D.rels[rid]
    sides = {'outer': [], 'inner': []}
    complete = True
    for t, ref, role in r['members']:
        if t != 'way':
            continue
        if ref not in D.ways:
            complete = False
            continue
        pts = D.line(ref)
        if flip:
            pts = [(x, -z) for x, z in pts]
        if len(pts) >= 2:
            sides['inner' if role == 'inner' else 'outer'].append(LineString(pts))
    if not sides['outer']:
        return None, complete
    outer = list(polygonize(unary_union(linemerge(sides['outer']) if len(sides['outer']) > 1 else sides['outer'][0])))
    if not outer:
        return None, complete
    g = unary_union(outer)
    if sides['inner']:
        inner = list(polygonize(unary_union(linemerge(sides['inner']) if len(sides['inner']) > 1 else sides['inner'][0])))
        if inner:
            g = g.difference(unary_union(inner))
    if g.is_empty:
        return None, complete
    return g, complete


def way_polygon(D, wid, flip=False):
    from shapely.geometry import Polygon
    if not D.closed(wid):
        return None
    pts = D.line(wid)
    if flip:
        pts = [(x, -z) for x, z in pts]
    if len(pts) < 4:
        return None
    g = Polygon(pts)
    if not g.is_valid:
        g = g.buffer(0)
    return None if g.is_empty else g


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--block', nargs=2, type=int, metavar=('BX', 'BZ'))
    ap.add_argument('--margin', type=float, default=0.0)
    ap.add_argument('--box', nargs=4, type=float, metavar=('X0', 'Z0', 'X1', 'Z1'))
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    if a.block:
        x0, z0, x1, z1 = W.block_bounds(*a.block)
    elif a.box:
        x0, z0, x1, z1 = a.box
    else:
        raise SystemExit('ange --block BX BZ eller --box X0 Z0 X1 Z1')
    x0, z0, x1, z1 = x0 - a.margin, z0 - a.margin, x1 + a.margin, z1 + a.margin
    D = load_box(x0, z0, x1, z1)
    write_xml(D, a.out, W.bbox_ll(x0, z0, x1, z1))
    print(f'{a.out}: {len(D.nodes)} noder, {len(D.ways)} linjer, {len(D.rels)} relationer, {os.path.getsize(a.out) // 1024} kB, '
          f'ur cellerna {D.cells}, data från {sorted(D.osm_base)}')


if __name__ == '__main__':
    main()
