"""The inner city's shared frame, grids and districts (docs/innerstaden.md "Gemensamt för spåren", docs/innerstad-data.md).

    python3 -I tools/innerstad/world.py        # prints the frame, the grids and the districts as a self-test

One module for all three tracks (data, motor, bygge). It holds no data itself: the frame comes from
tools/pilot/views.py (imported, not retyped), the district polygons from src_assets/innerstad/osm/districts.json
(written by tools/innerstad/fetch_osm.py).

Frames
  pilot frame   x east, y north          (tools/pilot/views.py, the builders' Python side)
  game frame    x east, y up, z south    (Three.js; z = -y of the pilot frame). Everything here is in the game frame
                                         unless a name says `xy`.
  origin        59.32501 N 18.07079 E (Stortorget), a tangent plane: x depends only on the longitude and z only on
                the latitude, so a box in the frame is exactly a box in latitude and longitude.

Grids (origin in the frame's origin)
  bit    64 m.   bit (i, j) covers x in [64 i, 64 (i+1)) and z in [64 j, 64 (j+1)). Same as the tiles of Gamla stan
                 and Skeppsholmen (`t<i>_<j>` in their city.json).
  block  1 024 m = 16 x 16 bits. block (bx, bz) is the bits 16 bx .. 16 bx + 15 and 16 bz .. 16 bz + 15.
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'pilot'))
import views as PV  # noqa: E402  the frame: LAT0, LON0, ll2xy, xy2ll

# ---------------------------------------------------------------- the frame
LAT0, LON0 = PV.LAT0, PV.LON0
M_PER_RAD_LON = PV._N * math.cos(PV._P0)    # metres of x per radian of longitude
M_PER_RAD_LAT = PV._M                       # metres of north per radian of latitude
M_PER_DEG_LON = math.radians(1.0) * M_PER_RAD_LON
M_PER_DEG_LAT = math.radians(1.0) * M_PER_RAD_LAT


def ll2xz(lat, lon):
    """WGS84 to the game frame. Floats or numpy arrays."""
    return (lon - LON0) * M_PER_DEG_LON, -(lat - LAT0) * M_PER_DEG_LAT


def xz2ll(x, z):
    """The game frame to WGS84 (lat, lon). Floats or numpy arrays."""
    return LAT0 - z / M_PER_DEG_LAT, LON0 + x / M_PER_DEG_LON


def ll2xy(lat, lon):
    """WGS84 to the pilot frame (x east, y north), as tools/pilot/views.py."""
    return (lon - LON0) * M_PER_DEG_LON, (lat - LAT0) * M_PER_DEG_LAT


def bbox_ll(x0, z0, x1, z1):
    """A box in the frame as (south, west, north, east), the order Overpass wants."""
    la0, lo0 = xz2ll(x0, z1)
    la1, lo1 = xz2ll(x1, z0)
    return la0, lo0, la1, lo1


def _assert_frame():
    """The formulas above against tools/pilot/views.py, so that a change there is noticed here."""
    for lat, lon in ((59.32501, 18.07079), (59.36, 18.15), (59.29, 17.99), (59.3303, 18.0586)):
        px, py = PV.ll2xy(lat, lon)
        x, z = ll2xz(lat, lon)
        assert abs(px - x) < 1e-6 and abs(py + z) < 1e-6, (lat, lon, px, py, x, z)
        la, lo = xz2ll(x, z)
        assert abs(la - lat) < 1e-10 and abs(lo - lon) < 1e-10


_assert_frame()

# ---------------------------------------------------------------- the grids
BIT = 64.0
BLOCK_BITS = 16
BLOCK = BIT * BLOCK_BITS     # 1 024 m


def bit_of(x, z):
    return int(math.floor(x / BIT)), int(math.floor(z / BIT))


def bit_bounds(i, j):
    """(x0, z0, x1, z1) of bit (i, j)."""
    return i * BIT, j * BIT, (i + 1) * BIT, (j + 1) * BIT


def bit_id(i, j):
    """The name the hand-built regions use for the same square (city.json tiles: `t-6_-3`)."""
    return f't{i}_{j}'


def block_of_bit(i, j):
    return i // BLOCK_BITS, j // BLOCK_BITS


def block_of(x, z):
    return int(math.floor(x / BLOCK)), int(math.floor(z / BLOCK))


def block_bounds(bx, bz):
    """(x0, z0, x1, z1) of block (bx, bz)."""
    return bx * BLOCK, bz * BLOCK, (bx + 1) * BLOCK, (bz + 1) * BLOCK


def block_bits(bx, bz):
    """The bits of a block: (i0, j0, i1, j1), i1 and j1 exclusive."""
    return bx * BLOCK_BITS, bz * BLOCK_BITS, (bx + 1) * BLOCK_BITS, (bz + 1) * BLOCK_BITS


def block_id(bx, bz):
    """The directory name of a block under src_assets/innerstad/world/ (docs/innerstaden.md)."""
    return f'block_{bx}_{bz}'


def blocks_in(x0, z0, x1, z1):
    """Every block that a box in the frame touches."""
    bx0, bz0 = block_of(x0, z0)
    bx1, bz1 = block_of(x1 - 1e-9, z1 - 1e-9)
    return [(bx, bz) for bz in range(bz0, bz1 + 1) for bx in range(bx0, bx1 + 1)]


# ---------------------------------------------------------------- the districts
# OSM relations, admin_level 10. `tull`: inside the tolls. `ring`: the build order of docs/innerstaden.md for the
# district as a whole (build_world.py refines rings 1 and 2 per block: Södermalm at Slussen, Norrmalm south of Centralen).
#   3 the rest inside the tolls, 4 Djurgården, 5 Gärdet, 6 Hjorthagen (and Norra Djurgården around it), 7 Essingeöarna
DISTRICTS = [
    dict(name='Gamla stan', rel=5695398, tull=True, ring=3),
    dict(name='Riddarholmen', rel=5695401, tull=True, ring=3),
    dict(name='Skeppsholmen', rel=5695410, tull=True, ring=3),
    dict(name='Norrmalm', rel=5695409, tull=True, ring=3),
    dict(name='Vasastaden', rel=5695411, tull=True, ring=3),
    dict(name='Östermalm', rel=5695423, tull=True, ring=3),
    dict(name='Kungsholmen', rel=5689372, tull=True, ring=3),
    dict(name='Marieberg', rel=5689373, tull=True, ring=3),
    dict(name='Fredhäll', rel=5689371, tull=True, ring=3),
    dict(name='Kristineberg', rel=5689486, tull=True, ring=3),
    dict(name='Stadshagen', rel=5689374, tull=True, ring=3),
    dict(name='Södermalm', rel=5695402, tull=True, ring=3),
    dict(name='Långholmen', rel=5695399, tull=True, ring=3),
    dict(name='Reimersholme', rel=5695400, tull=True, ring=3),
    dict(name='Djurgården', rel=5695419, tull=False, ring=4),
    dict(name='Ladugårdsgärdet', rel=9193109, tull=False, ring=5),
    dict(name='Hjorthagen', rel=9193110, tull=False, ring=6),
    dict(name='Norra Djurgården', rel=9193111, tull=False, ring=6),
    dict(name='Lilla Essingen', rel=5689379, tull=False, ring=7),
    dict(name='Stora Essingen', rel=5689380, tull=False, ring=7),
]
assert len(DISTRICTS) == 20 and sum(d['tull'] for d in DISTRICTS) == 14
DISTRICT_INDEX = {d['name']: k for k, d in enumerate(DISTRICTS)}
MARGIN = 300.0   # m around the districts' union: shores, bridges and the far side of border streets are whole

# ---------------------------------------------------------------- where the data lives (outside git)
DATA = os.path.join(ROOT, 'src_assets', 'innerstad')
OSM = os.path.join(DATA, 'osm')
OSM_CELLS = os.path.join(OSM, 'cells')
HOJD = os.path.join(DATA, 'hojd')
ROADS = os.path.join(DATA, 'vagnat')
DISTRICTS_JSON = os.path.join(OSM, 'districts.json')
WORLD_JSON = os.path.join(DATA, 'world.json')
WORLD_COMPACT = os.path.join(DATA, 'world_compact.json')

_cache = {}


def _rings_of_relation(el):
    """Overpass `out geom` relation -> (outer polygons, inner polygons) in the game frame, as shapely geometry."""
    from shapely.geometry import LineString
    from shapely.ops import linemerge, polygonize, unary_union
    sides = {'outer': [], 'inner': []}
    for m in el.get('members', []):
        if m.get('type') != 'way' or not m.get('geometry'):
            continue
        pts = [ll2xz(p['lat'], p['lon']) for p in m['geometry']]
        if len(pts) >= 2:
            sides['inner' if m.get('role') == 'inner' else 'outer'].append(LineString(pts))
    out = {}
    for role, lines in sides.items():
        out[role] = list(polygonize(unary_union(linemerge(lines)))) if lines else []
    return out['outer'], out['inner']


def districts():
    """{name: shapely polygon in the game frame (x, z)} for the 20 districts, in the order of DISTRICTS."""
    if 'districts' in _cache:
        return _cache['districts']
    from shapely.ops import unary_union
    if not os.path.exists(DISTRICTS_JSON):
        raise SystemExit(f'saknas: {DISTRICTS_JSON} (kör python3 -I tools/innerstad/fetch_osm.py --districts)')
    raw = json.load(open(DISTRICTS_JSON))
    by_id = {el['id']: el for el in raw['elements'] if el['type'] == 'relation'}
    out = {}
    for d in DISTRICTS:
        el = by_id.get(d['rel'])
        if el is None:
            raise SystemExit(f"districts.json saknar relation {d['rel']} ({d['name']})")
        outer, inner = _rings_of_relation(el)
        g = unary_union(outer)
        if inner:
            g = g.difference(unary_union(inner))
        if g.is_empty:
            raise SystemExit(f"relation {d['rel']} ({d['name']}) gav ingen yta")
        out[d['name']] = g
    _cache['districts'] = out
    return out


def union(tull_only=False):
    """The districts as one area (all 20, or the fourteen inside the tolls)."""
    from shapely.ops import unary_union
    ds = districts()
    return unary_union([ds[d['name']] for d in DISTRICTS if d['tull'] or not tull_only])


def area():
    """What is fetched: the union of the 20 districts plus MARGIN."""
    if 'area' not in _cache:
        _cache['area'] = union().buffer(MARGIN, 16)
    return _cache['area']


def cells():
    """The blocks that the fetched area touches, sorted outwards from the origin. A fetch cell is a block."""
    if 'cells' in _cache:
        return _cache['cells']
    from shapely.geometry import box
    a = area()
    x0, z0, x1, z1 = a.bounds
    out = [(bx, bz) for bx, bz in blocks_in(x0, z0, x1, z1) if a.intersects(box(*block_bounds(bx, bz)))]
    out.sort(key=lambda c: (max(abs(c[0] + 0.5), abs(c[1] + 0.5)), c[1], c[0]))
    _cache['cells'] = out
    return out


def extent():
    """(bx0, bz0, bx1, bz1), exclusive at the end: the rectangle of blocks around cells()."""
    cs = cells()
    return (min(c[0] for c in cs), min(c[1] for c in cs), max(c[0] for c in cs) + 1, max(c[1] for c in cs) + 1)


if __name__ == '__main__':
    print(f'ram: origo {LAT0} N {LON0} E, {M_PER_DEG_LON:.3f} m per grad longitud, {M_PER_DEG_LAT:.3f} m per grad latitud')
    print(f'bit {BIT:.0f} m, block {BLOCK:.0f} m ({BLOCK_BITS} x {BLOCK_BITS} bitar)')
    print('Stortorget', ll2xz(59.32501, 18.07079), 'bit', bit_of(0, 0), 'block', block_of(0, 0))
    if os.path.exists(DISTRICTS_JSON):
        ds = districts()
        for d in DISTRICTS:
            g = ds[d['name']]
            print(f"  {d['name']:18s} rel {d['rel']:8d} {g.area / 1e6:6.2f} km²  x {g.bounds[0]:8.0f}..{g.bounds[2]:8.0f}  z {g.bounds[1]:8.0f}..{g.bounds[3]:8.0f}")
        print(f'alla 20: {union().area / 1e6:.2f} km², innanför tullarna {union(True).area / 1e6:.2f} km², med marginal {area().area / 1e6:.2f} km²')
        e = extent()
        print(f'{len(cells())} celler (block), rutan block x {e[0]}..{e[2] - 1}, z {e[1]}..{e[3] - 1}')
    else:
        print('inga stadsdelar än:', DISTRICTS_JSON)
