"""A test island where Skeppsholmen lies: only ground and water, in the format of assets/city/.

    python3 -I tools/regions/build_testo.py          # fetches the shore from OSM once, then builds in a few seconds

Out (web/public/assets/regions/testo/, not committed; it stood in for the area `skeppsholmen` in web/src/region.js until
the real island was built into assets/regions/skeppsholmen/; to measure with it, point that area's base here):
  city.json       the level file as city.js reads it: no walls, the shore as the quay edge (boundary,
                  boundary_names 'kajkanten'), the walkable ring, the nav grid's header, the hero's start by the
                  ferry's stop, empty spawn zones, people, star spots and interiors (a calm area: region.js), the
                  tiles, and two keys of its own: "ferry" (the stop and the shore there, ferry.js) and "outline"
                  (the island's ring, which backdrop.js leaves out while the area is loaded)
  nav.png         every walker bit (hero, raptor, trex, trike) on the island, 0.25 m cells, red channel
  manifest.json   the tiles, the island's sun and fog (copied from assets/city/manifest.json), no lightmaps
  tiles/<id>.glb  128 m squares: the ground (grass, a gravel band along the shore) and the quay's stone face down
                  into the water, vertex colours, plain glTF (no meshopt)

The shore is OSM way 4230931 (natural=coastline, place=islet, name Skeppsholmen, wikidata Q849086): the island is
tagged islet, not island, which is why src_assets/skargarden/osm_skargarden.json (place=island) missed it. It is
fetched to src_assets/regions/osm_skeppsholmen.json. Same tangent plane as the island (tools/terrain/build_terrain.py
to_game). Flat: no terrain.json, so the game puts everything at y = 0 there (terrain.js resetTerrain).

Another agent builds the real Skeppsholmen into the same folder later (docs/skargarden.md, ny ordning 4); this one
only has to make the switch, the crossing and the memory measurable.
"""
import json
import math
import os
import struct
import sys
import time
import urllib.parse
import urllib.request

import numpy as np
import shapely
from PIL import Image
from shapely.geometry import LineString, Point, Polygon, box
from shapely.geometry.polygon import orient

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'terrain'))
from build_terrain import to_game  # noqa: E402

SRC = os.path.join(ROOT, 'src_assets', 'regions')
OSM = os.path.join(SRC, 'osm_skeppsholmen.json')
OUT = os.path.join(ROOT, 'web', 'public', 'assets', 'regions', 'testo')   # not committed: the real island is regions/skeppsholmen (docs/skeppsholmen.md)
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
WAY = 4230931
STOP = (1048.0, 3.0)          # OSM node 271325222, Djurgårdsfärjan's stop Skeppsholmen, in the game frame
CELL = 0.25
TILE = 128.0
GRID = 4.0                    # m, the ground's squares (vertex colour per corner)
QUAY_BOTTOM = -1.6            # the stone face goes below the water (-1.35)
BITS = 1 | 2 | 4 | 8
URLS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']


def fetch_shore():
    if os.path.exists(OSM):
        return json.load(open(OSM))
    os.makedirs(SRC, exist_ok=True)
    q = f'[out:json][timeout:60];way({WAY});out geom;'
    data = urllib.parse.urlencode({'data': q}).encode()
    last = None
    for attempt in range(4):
        for url in URLS:
            try:
                req = urllib.request.Request(url, data=data, headers={'User-Agent': 'osm-region-fetch/1.0'})
                j = json.load(urllib.request.urlopen(req, timeout=90))
                if j.get('elements'):
                    json.dump(j, open(OSM, 'w'))
                    return j
            except Exception as e:  # noqa: BLE001
                last = e
        time.sleep(5 * (attempt + 1))
    raise SystemExit(f'Overpass: {last}')


def island():
    el = next(e for e in fetch_shore()['elements'] if e['type'] == 'way' and e['id'] == WAY)
    g = el['geometry']
    x, z = to_game(np.array([p['lon'] for p in g]), np.array([p['lat'] for p in g]))
    p = Polygon(list(zip(x.tolist(), z.tolist())))
    if not p.is_valid:
        p = p.buffer(0)
    return orient(p, 1.0), el


# ------------------------------------------------------------------ GLB
def glb(path, meshes):
    """meshes: [(name, P (n,3) f32, N (n,3) f32, C (n,3) f32, I (m,) u32, material name)]"""
    bin_ = bytearray()
    views, accs, gm, nodes, mats = [], [], [], [], {}

    def view(arr, target):
        nonlocal bin_
        while len(bin_) % 4:
            bin_ += b'\0'
        off = len(bin_)
        bin_ += arr.tobytes()
        views.append({'buffer': 0, 'byteOffset': off, 'byteLength': arr.nbytes, 'target': target})
        return len(views) - 1

    def acc(arr, typ, comp, target, minmax=False):
        a = {'bufferView': view(arr, target), 'componentType': comp, 'count': len(arr), 'type': typ}
        if minmax:
            a['min'] = arr.min(0).tolist()
            a['max'] = arr.max(0).tolist()
        accs.append(a)
        return len(accs) - 1

    for name, P, N, C, I, mat in meshes:
        if mat not in mats:
            mats[mat] = len(mats)
        prim = {
            'attributes': {
                'POSITION': acc(P.astype(np.float32), 'VEC3', 5126, 34962, True),
                'NORMAL': acc(N.astype(np.float32), 'VEC3', 5126, 34962),
                'COLOR_0': acc(C.astype(np.float32), 'VEC3', 5126, 34962),
            },
            'indices': acc(I.astype(np.uint32), 'SCALAR', 5125, 34963),
            'material': mats[mat],
        }
        gm.append({'name': name, 'primitives': [prim]})
        nodes.append({'name': name, 'mesh': len(gm) - 1})
    j = {
        'asset': {'version': '2.0', 'generator': 'tools/regions/build_testo.py'},
        'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': gm,
        'materials': [{'name': n, 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0.0, 'roughnessFactor': 0.95}} for n in mats],
        'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_)}],
    }
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    while len(bin_) % 4:
        bin_ += b'\0'
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_))
    out += struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bin_), 0x004E4942) + bytes(bin_)
    open(path, 'wb').write(out)
    return len(out)


def noise(x, z):
    """Smooth value noise in [0, 1], two octaves (patches of grass and worn ground)."""
    def one(x, z, s, seed):
        gx, gz = x / s, z / s
        i, j = np.floor(gx), np.floor(gz)
        fx, fz = gx - i, gz - j

        def h(a, b):
            v = np.sin(a * 127.1 + b * 311.7 + seed) * 43758.5453
            return v - np.floor(v)
        u, w = fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)
        return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - w) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * w
    return 0.65 * one(x, z, 23.0, 1.3) + 0.35 * one(x, z, 7.0, 7.7)


GRASS = np.array([0.20, 0.30, 0.12])
WORN = np.array([0.33, 0.31, 0.22])
GRAVEL = np.array([0.42, 0.40, 0.36])
STONE = np.array([0.30, 0.29, 0.28])


def ground_colour(x, z, shore_d):
    n = noise(x, z)
    c = GRASS[None, :] * (1 - n[:, None] * 0.6) + WORN[None, :] * (n[:, None] * 0.6)
    k = np.clip((4.0 - shore_d) / 2.0, 0, 1)[:, None]          # a 2 to 4 m gravel band along the quay
    return c * (1 - k) + GRAVEL[None, :] * k


def tile_meshes(isl, shore, tb):
    """The ground inside one tile and the quay face along its part of the shore."""
    part = isl.intersection(tb)
    if part.is_empty:
        return []
    P, I = [], []
    x0, z0, x1, z1 = tb.bounds
    for gx in np.arange(x0, x1, GRID):
        for gz in np.arange(z0, z1, GRID):
            cell = box(gx, gz, gx + GRID, gz + GRID)
            if not part.intersects(cell):
                continue
            piece = cell if part.contains(cell) else part.intersection(cell)
            if piece.is_empty or piece.area < 1e-4:
                continue
            tris = shapely.constrained_delaunay_triangles(piece)
            for t in getattr(tris, 'geoms', [tris]):
                if t.is_empty or t.geom_type != 'Polygon' or t.area < 1e-6:
                    continue
                c = list(orient(t, -1.0).exterior.coords)[:3]   # clockwise seen from above in x/z = counter-clockwise from +y
                k = len(P)
                for (x, z) in c:
                    P.append((x, 0.0, z))
                I += [k, k + 1, k + 2]
    out = []
    if P:
        P = np.array(P, np.float64)
        # weld equal corners (smaller file, smooth vertex colours)
        key = np.round(P[:, [0, 2]] * 100).astype(np.int64)
        uniq, inv = np.unique(key[:, 0] * 10_000_000 + key[:, 1], return_inverse=True)
        Pw = np.zeros((len(uniq), 3))
        Pw[inv] = P
        I = inv[np.array(I)].astype(np.uint32)
        d = shapely.distance(shore, shapely.points(Pw[:, 0], Pw[:, 2]))
        C = ground_colour(Pw[:, 0], Pw[:, 2], d)
        N = np.tile([0.0, 1.0, 0.0], (len(Pw), 1))
        # three's front face is counter-clockwise seen from +y: flip any triangle facing down
        a, b, c = Pw[I[0::3]], Pw[I[1::3]], Pw[I[2::3]]
        ny = (b[:, 2] - a[:, 2]) * (c[:, 0] - a[:, 0]) - (b[:, 0] - a[:, 0]) * (c[:, 2] - a[:, 2])
        tri = I.reshape(-1, 3)
        down = ny < 0
        tri[down] = tri[down][:, [0, 2, 1]]
        out.append(('ground', Pw, N, C, tri.reshape(-1), 'testo_mark'))
    # the quay face: the shore's segments in this tile, from 0 down to QUAY_BOTTOM, facing the water
    edge = shore.intersection(tb)
    segs = []
    for ln in getattr(edge, 'geoms', [edge]):
        if ln.is_empty or ln.geom_type != 'LineString':
            continue
        cs = list(ln.coords)
        segs += list(zip(cs[:-1], cs[1:]))
    if segs:
        QP, QN, QI = [], [], []
        for (ax, az), (bx, bz) in segs:
            ex, ez = bx - ax, bz - az
            L = math.hypot(ex, ez)
            if L < 1e-3:
                continue
            nx, nz = ez / L, -ex / L
            if isl.contains(Point((ax + bx) / 2 + nx * 0.5, (az + bz) / 2 + nz * 0.5)):
                nx, nz = -nx, -nz
            k = len(QP)
            QP += [(ax, 0.0, az), (bx, 0.0, bz), (bx, QUAY_BOTTOM, bz), (ax, QUAY_BOTTOM, az)]
            QN += [(nx, 0.0, nz)] * 4
            # counter-clockwise seen from the water: (b - a) x (down) along the normal
            tri = [k, k + 1, k + 2, k, k + 2, k + 3]
            n3 = np.cross([bx - ax, 0, bz - az], [0, QUAY_BOTTOM, 0])
            if n3[0] * nx + n3[2] * nz < 0:
                tri = [k, k + 2, k + 1, k, k + 3, k + 2]
            QI += tri
        if QP:
            QP = np.array(QP)
            yk = np.clip((QP[:, 1] - QUAY_BOTTOM) / -QUAY_BOTTOM, 0, 1)[:, None]
            C = STONE[None, :] * (0.55 + 0.45 * yk)
            out.append(('quay', QP, np.array(QN), C, np.array(QI, np.uint32), 'testo_kaj'))
    return out


def main():
    isl, el = island()
    shore = isl.exterior
    print(f'Skeppsholmen: {isl.area:.0f} m2, {len(shore.coords)} points, bounds {[round(v, 1) for v in isl.bounds]}')
    os.makedirs(os.path.join(OUT, 'tiles'), exist_ok=True)

    # the stop: the shore point nearest the ferry's stop, the normal out over the water
    sp = Point(STOP)
    q = shore.interpolate(shore.project(sp))
    a = shore.interpolate(max(0, shore.project(sp) - 2))
    b = shore.interpolate(min(shore.length, shore.project(sp) + 2))
    tx, tz = b.x - a.x, b.y - a.y
    L = math.hypot(tx, tz)
    nx, nz = tz / L, -tx / L
    if isl.contains(Point(q.x + nx * 2, q.y + nz * 2)):
        nx, nz = -nx, -nz
    pier = {'x': round(q.x, 2), 'z': round(q.y, 2), 'nx': round(nx, 3), 'nz': round(nz, 3)}
    print('pier', pier, 'stop', STOP, 'distance', round(sp.distance(q), 1))

    # walkable: the island 0.6 m in from the shore (her radius is 0.35)
    walk = isl.buffer(-0.6)
    if walk.geom_type != 'Polygon':
        walk = max(walk.geoms, key=lambda g: g.area)
    x0, z0, x1, z1 = isl.bounds
    ox, oz = math.floor(x0) - 4, math.floor(z0) - 4
    W = int(math.ceil((x1 + 4 - ox) / CELL))
    H = int(math.ceil((z1 + 4 - oz) / CELL))
    cx = ox + (np.arange(W) + 0.5) * CELL
    cz = oz + (np.arange(H) + 0.5) * CELL
    X, Z = np.meshgrid(cx, cz)
    shapely.prepare(walk)
    inside = shapely.contains_xy(walk, X, Z)
    mask = np.where(inside, BITS, 0).astype(np.uint8)
    Image.fromarray(mask, 'L').save(os.path.join(OUT, 'nav.png'), optimize=True)
    print(f'nav {W} x {H}, {inside.sum() * CELL * CELL:.0f} m2 walkable')

    # tiles
    tiles, man_tiles = [], []
    i0, i1 = math.floor(x0 / TILE), math.floor(x1 / TILE)
    j0, j1 = math.floor(z0 / TILE), math.floor(z1 / TILE)
    for i in range(i0, i1 + 1):
        for j in range(j0, j1 + 1):
            tb = box(i * TILE, j * TILE, (i + 1) * TILE, (j + 1) * TILE)
            ms = tile_meshes(isl, shore, tb)
            if not ms:
                continue
            tid = f't{i}_{j}'
            n = glb(os.path.join(OUT, 'tiles', tid + '.glb'), [(f'{tid}_{nm}', P, N, C, I, mat) for nm, P, N, C, I, mat in ms])
            tris = sum(len(I) // 3 for *_, I, _ in ms)
            bounds = dict(x0=i * TILE, z0=j * TILE, x1=(i + 1) * TILE, z1=(j + 1) * TILE)
            tiles.append({'id': tid, 'i': i, 'j': j, **bounds, 'photo': False})
            man_tiles.append({'id': tid, 'glb': f'tiles/{tid}.glb', 'glb_bytes': n, 'lm': {}, 'lm_bytes': 0, 'triangles': tris, 'interiors': [], 'photo': False, **bounds})
    print(f'{len(tiles)} tiles, {sum(t["glb_bytes"] for t in man_tiles) / 1024:.0f} kB')

    ring = [[round(x, 2), round(z, 2)] for x, z in walk.exterior.coords]
    segs = list(zip(shore.coords[:-1], shore.coords[1:]))
    boundary = [[round(a[0], 3), round(a[1], 3), round(b[0], 3), round(b[1], 3)] for a, b in segs]
    start = (pier['x'] - pier['nx'] * 4, pier['z'] - pier['nz'] * 4)
    heading = (math.degrees(math.atan2(-pier['nx'], pier['nz'])) + 360) % 360   # inland: away from the water
    outline = isl.buffer(4).simplify(1.5)
    city = {
        'frame': {'origin': [59.32501, 18.07079], 'axes': 'x east, y up, z south', 'units': 'm'},
        'city': True,
        'region': 'skeppsholmen',
        'bounds': {'min': [round(x0, 2), round(z0, 2)], 'max': [round(x1, 2), round(z1, 2)]},
        'walls': [], 'wall_house': [], 'wall_groups': {'street': 0},
        'boundary': boundary, 'boundary_names': ['kajkanten'] * len(boundary),
        'walkable': [ring],
        'nav': {'cell': CELL, 'origin': [ox, oz], 'w': W, 'h': H, 'png': 'nav.png',
                'bits': {'hero': 1, 'raptor': 2, 'trex': 4, 'trike': 8},
                'radius': {'hero': 0.35, 'raptor': 0.5, 'trex': 1.6, 'trike': 1.1}},
        'spawn': {'hero': {'pos': [round(start[0], 2), round(start[1], 2)], 'heading': round(heading, 1)},
                  'dinos': [], 'dino_zones': [], 'people': [],
                  'note': 'Testön: inga dinosaurier, inga människor. Lugnt av sig självt (region.js).'},
        'star_spots': [], 'interiors': [], 'streets': [], 'buildings': [], 'photo_walls': [],
        'tiles': {'size': TILE, 'list': tiles},
        'ferry': {'stop': list(STOP), 'pier': pier, 'osm_node': 271325222},
        'outline': [[round(x, 1), round(z, 1)] for x, z in outline.exterior.coords],
        'source': f'OSM way {WAY} (ODbL), tools/regions/build_testo.py',
    }
    json.dump(city, open(os.path.join(OUT, 'city.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    cm = json.load(open(os.path.join(CITY, 'manifest.json')))
    man = {
        'built': time.strftime('%Y-%m-%d %H:%M'),
        'frame': cm.get('frame'),
        'tile_size': TILE,
        'tiles': man_tiles,
        'lighting': cm['lighting'],
        'materials': {'envmap': [], 'note': 'testön: vertexfärger, realtidsljus, inga ljuskartor'},
        'lightmaps': {'albedo_scale': {}},
        'credits': [{'title': 'Skeppsholmens strandlinje', 'author': 'OpenStreetMap-bidragsgivare', 'url': 'https://www.openstreetmap.org/copyright', 'license': 'ODbL 1.0'}],
    }
    json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), ensure_ascii=False, indent=1)
    print('start', [round(v, 1) for v in start], 'heading', round(heading, 1), 'outline', len(city['outline']), 'points')


if __name__ == '__main__':
    main()
