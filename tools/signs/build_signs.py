"""Street signs, house numbers and shop signs for all of Stadsholmen, as one mesh per tile (docs/stan-skyltar-bygge.md).

    python3 -I tools/signs/atlas.py             # glyphs.png and glyphs.json first
    python3 -I tools/signs/build_signs.py [out dir]   (default web/public/assets/city_next/signs)

In:  src_assets/skyltar/streets.json (sign places, numbers; tools/skyltar/build_streets.py), web/public/assets/city/city.json
     (walls, walkable, interiors, tiles), src_assets/utseende/houses.json (shops, heights, lamps), blender/cache/city_plan.json
     (footprints for the light), and glyphs.json from atlas.py.
Out: signs.bin    every tile's vertex and index arrays, back to back (little endian)
     signs.json   per tile: byte ranges, counts; per sign: what it says and where (for tests, gameplay and the doc)
     manifest_key.json   the "signs" key for the city manifest

Frame: city.json's (x east, y up, z south, metres). A plate's local frame: u to the reader's right (up x normal), v up,
normal out of the wall towards the street.

Vertex format (non-interleaved, offsets in signs.json):
  position  float32 x3   world
  uv        uint16 x2    normalised atlas uv (v from the top of the image, texture.flipY = false)
  color     uint8 x4     sRGB albedo, alpha 255
  light     uint8 x4     sun (cos * visibility), sky (share of the sky seen, 1 = open horizontal), ground bounce, 0
  index     uint16       triangles
"""
import hashlib
import json
import math
import os
import struct
import sys
import time
from collections import defaultdict

import numpy as np
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon
from shapely.prepared import prep

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'web', 'public', 'assets', 'city_next', 'signs')
STREETS = os.path.join(ROOT, 'src_assets', 'skyltar', 'streets.json')
# plates on the houses the landmarks replace: moved out onto the model or dropped (measured in the assembled island)
LM_ADJ_JSON = os.path.join(ROOT, 'src_assets', 'skyltar', 'landmark_adjust.json')
LM_ADJ = json.load(open(LM_ADJ_JSON))['adjust'] if os.path.exists(LM_ADJ_JSON) else {}
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city', 'city.json')
HOUSES = os.path.join(ROOT, 'src_assets', 'utseende', 'houses.json')
PLAN = os.path.join(ROOT, 'blender', 'cache', 'city_plan.json')

# ------------------------------------------------------------------ the spec (docs/stan-skyltar.md section 6)
SIGN_SCALE = 1.8                 # the research said 1.6; at 1.6 the measured cap height at 10 m was 5.7 to 6.2 px (judge 3 wants 6)
H = 0.22 * SIGN_SCALE          # 0.352 m
Y_PLATE = 3.3                   # plate centre over the street
OFF = 0.02                      # plate face out from the wall
DZ = 0.004                      # rule and text in front of the plate (depth precision at 60 m is about 2 mm)
EDGE_FROM_CORNER = 0.3          # the plate's edge from the house corner (measured 0.1 to 0.6)
SQUEEZE = 0.80                  # Jost to Futura Condensed width
TRACK = 0.03                    # em added per character
WHITE = (247, 247, 245)         # linear (0.93, 0.93, 0.91)
BLACK = (40, 40, 40)            # linear 0.02
ENAMEL = (30, 55, 140)
ENAMEL_WHITE = (238, 238, 232)
GREEN = (30, 66, 48)            # the dark green plate at Gåsgränd (Mapillary 958349090455672, seen)
NUM_GLASS = (28, 32, 34)
NUM_WHITE = (238, 236, 228)
POLE = (150, 152, 150)          # galvanised
IRON = (22, 22, 22)
STATION = os.path.join(ROOT, 'blender', 'cache', 'tunnelbanan.json')   # tools/slice/tunnelbanan.py
STATION_WHITE = (230, 230, 226)
STATION_BLUE = (16, 52, 150)    # as the boards in the tile (blender/landmarks/tunnelbanan.py SL_BLUE, a little lighter: no texture here)
STATION_RED = (140, 16, 14)

SUN = None                      # set from the manifest in main()
# The built tiles' meshes (tools/signs/mesh_probe.py): every sign is checked against the geometry the game draws, not
# only against the plan's footprints (the sign judge 2026-10-29). SIGN_MESH=<cache> picks the build cache, SIGN_MESH=0
# turns the check off (the plan-only placement as before).
MESH_DIR = os.environ.get('SIGN_MESH', os.path.join(ROOT, 'blender', 'cache', 'city_next'))
PLATE_HEIGHTS = (0.0, -0.35, 0.3, -0.6)   # tried in turn when no place on the wall at Y_PLATE: under a kiosk's eaves
TWIN_R, TWIN_ANGLE = 4.0, 30.0             # one plate per street per facade: same street, normals within 30 deg, 4 m
FACING_R = 15.0                            # the named street's centre line must lie in front of the plate within this

# shop boards (section 4 of the research; the photos at Gåsgränd: black boards, gold capitals, wrought arms)
SHOP_STYLE = {
    'hang': ['amenity=restaurant', 'amenity=pub', 'amenity=bar', 'amenity=fast_food', 'amenity=nightclub',
             'amenity=food_court', 'shop=seafood', 'shop=cheese'],
    'cafe': ['amenity=cafe', 'amenity=ice_cream', 'shop=ice_cream', 'shop=bakery', 'shop=pastry', 'shop=confectionery',
             'shop=coffee', 'shop=tea'],
    'narrow': ['shop=antiques', 'shop=books', 'shop=art', 'tourism=gallery', 'tourism=museum', 'shop=music',
               'shop=interior_decoration', 'shop=craft', 'shop=candles', 'craft=shoemaker', 'tourism=hotel',
               'tourism=hostel', 'shop=games', 'shop=archery', 'shop=tattoo'],
}
SHOP_SKIP = ('office=', 'amenity=courthouse', 'amenity=school', 'amenity=library', 'amenity=device_charging_station',
             'amenity=ticket_validator', 'amenity=fixme', 'amenity=conference_centre', 'tourism=attraction',
             'amenity=place_of_worship')
PALETTES = {   # (board, text, face); picked by a hash of the name
    'hang': [((24, 24, 24), (205, 165, 80), 'serif'), ((92, 30, 28), (236, 224, 196), 'serif'),
             ((30, 58, 44), (210, 172, 92), 'serif')],
    'cafe': [((236, 226, 200), (34, 62, 46), 'serif'), ((34, 62, 46), (238, 228, 204), 'serif'),
             ((24, 24, 24), (238, 228, 204), 'serif')],
    'wide': [((242, 240, 234), (26, 26, 26), 'sans'), ((22, 22, 22), (242, 240, 234), 'sans'),
             ((24, 24, 24), (205, 165, 80), 'sans')],
    'narrow': [((22, 22, 22), (205, 165, 80), 'serif')],
}


def style_of(kind):
    for st, kinds in SHOP_STYLE.items():
        if kind in kinds:
            return st
    return 'wide'


def h01(s):
    return int(hashlib.md5(s.encode('utf-8')).hexdigest()[:8], 16) / 0xFFFFFFFF


# ------------------------------------------------------------------ text
class Fonts:
    def __init__(self, meta):
        self.m = meta
        self.size = meta['size']
        self.solid = meta['solid']['uv']

    def width(self, face, text, cap, squeeze=1.0, track=0.0):
        f = self.m['faces'][face]
        em = cap / f['cap']
        w = 0.0
        for i, ch in enumerate(text):
            g = f['glyphs'].get(ch)
            adv = g['adv'] if g else f['space'] if ch == ' ' else 0.5
            w += (adv + (track if i < len(text) - 1 else 0)) * em * squeeze
        return w

    def quads(self, face, text, cap, x, base, squeeze=1.0, track=0.0):
        """Glyph quads [(x0, y0, x1, y1, u0, v0, u1, v1)] in plate units, pen starting at x on baseline base."""
        f = self.m['faces'][face]
        em = cap / f['cap']
        out = []
        missing = []
        for i, ch in enumerate(text):
            g = f['glyphs'].get(ch)
            if g is None and ch != ' ':
                missing.append(ch)
            if g and 'plane' in g:
                l, b, r, t = g['plane']
                u0, v0, u1, v1 = g['uv']
                out.append((x + l * em * squeeze, base + b * em, x + r * em * squeeze, base + t * em, u0, v0, u1, v1))
            adv = g['adv'] if g else f['space'] if ch == ' ' else 0.5
            x += (adv + track) * em * squeeze
        return out, missing


# ------------------------------------------------------------------ mesh builder per tile
class Mesh:
    def __init__(self):
        self.pos, self.uv, self.col, self.light, self.idx = [], [], [], [], []
        self.cat = 'gata'
        self.by_cat = defaultdict(int)

    @property
    def n(self):
        return len(self.pos)

    def tri_count(self):
        return len(self.idx) // 3

    def poly(self, pts, uvs, col, light):
        """a convex polygon as a fan; pts world 3D"""
        i0 = self.n
        for p, t in zip(pts, uvs):
            self.pos.append(p)
            self.uv.append(t)
            self.col.append(col)
            self.light.append(light)
        for k in range(1, len(pts) - 1):
            self.idx += [i0, i0 + k, i0 + k + 1]
        self.by_cat[self.cat] += len(pts) - 2


class Frame:
    """origin o (world), right u, up v, normal n; p(a, b, d) = o + a u + b v + d n"""

    def __init__(self, o, u, v, n):
        self.o, self.u, self.v, self.n = (np.asarray(x, float) for x in (o, u, v, n))

    def p(self, a, b, d=0.0):
        return tuple(float(x) for x in self.o + a * self.u + b * self.v + d * self.n)


def solid_uv(F):
    return (F.solid[0], F.solid[1])


def rect(mesh, fr, x0, y0, x1, y1, d, col, light, Fn, chamfer=0.0):
    s = solid_uv(Fn)
    if chamfer > 0:
        c = chamfer
        pts2 = [(x0 + c, y0), (x1 - c, y0), (x1, y0 + c), (x1, y1 - c), (x1 - c, y1), (x0 + c, y1), (x0, y1 - c), (x0, y0 + c)]
    else:
        pts2 = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    mesh.poly([fr.p(a, b, d) for a, b in pts2], [s] * len(pts2), col, light)


def box(mesh, c, ax, ay, az, hx, hy, hz, col, light_fn, Fn, skip=()):
    """oriented box centre c, half sizes along unit axes ax ay az; light_fn(normal) per face"""
    c, ax, ay, az = (np.asarray(x, float) for x in (c, ax, ay, az))
    s = solid_uv(Fn)
    for nrm, a, b, hn, ha, hb in ((ax, ay, az, hx, hy, hz), (-ax, az, ay, hx, hz, hy), (ay, az, ax, hy, hz, hx),
                                  (-ay, ax, az, hy, hx, hz), (az, ax, ay, hz, hx, hy), (-az, ay, ax, hz, hy, hx)):
        key = tuple(np.round(nrm, 3))
        if any(np.allclose(nrm, np.asarray(k)) for k in skip):
            continue
        cc = c + nrm * hn
        pts = [cc - a * ha - b * hb, cc + a * ha - b * hb, cc + a * ha + b * hb, cc - a * ha + b * hb]
        # wind so the face looks along nrm
        if np.dot(np.cross(pts[1] - pts[0], pts[2] - pts[0]), nrm) < 0:
            pts = pts[::-1]
        mesh.poly([tuple(float(x) for x in p) for p in pts], [s] * 4, col, light_fn(nrm))


def text(mesh, fr, Fn, face, s, cap, x, base, d, col, light, squeeze=1.0, track=0.0, miss=None):
    qs, missing = Fn.quads(face, s, cap, x, base, squeeze, track)
    if miss is not None:
        miss.update(missing)
    for x0, y0, x1, y1, u0, v0, u1, v1 in qs:
        mesh.poly([fr.p(x0, y0, d), fr.p(x1, y0, d), fr.p(x1, y1, d), fr.p(x0, y1, d)],
                  [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], col, light)


# ------------------------------------------------------------------ light
def house_polys(plan):
    """(house id, Polygon in the city frame) as Blender builds them: the outline, or its pieces where a building
    passage is carved through it (city_plan 'carved'; 'footprints' is empty for those)"""
    out = []
    carved = plan.get('carved') or {}
    for o in plan['outlines']:
        k = str(o['id'])
        if k in carved:
            for pc in carved[k]:
                out.append((o['id'], Polygon([(x, -y) for x, y in pc['poly']]).buffer(0)))
        else:
            out.append((o['id'], Polygon([(x, -y) for x, y in o['poly']]).buffer(0)))
    return [(k, p) for k, p in out if not p.is_empty]


class Light:
    """Sun visibility and the share of the sky seen, against the houses as prisms (footprint, height)."""

    def __init__(self, plan, houses, sun_dir):
        hh = {h['id']: h for h in houses}
        polys, heights = [], []
        for k, poly in house_polys(plan):
            h = hh.get(int(k))
            ht = None
            if h:
                ht = (h.get('height') or {}).get('height_m') or (h.get('eave') or {}).get('m')
            ht = float(ht or 14.0)
            ht = min(ht, 32.0)   # towers are thin: the body of the church, not the spire, shades the street
            polys.append(poly)
            heights.append(ht)
        self.polys, self.heights = polys, np.array(heights)
        self.tree = STRtree(polys)
        self.sun = np.asarray(sun_dir, float)
        rng = np.random.default_rng(7)
        self.dirs = []
        for _ in range(40):   # cosine-weighted around +z, rotated per normal
            r1, r2 = rng.random(), rng.random()
            phi = 2 * math.pi * r1
            sr = math.sqrt(r2)
            self.dirs.append((sr * math.cos(phi), sr * math.sin(phi), math.sqrt(1 - r2)))

    def blocked(self, p, d, L=90.0):
        """ray from p (x, y, z) along unit d (3D): does a house prism stop it?"""
        dh = math.hypot(d[0], d[2])
        if d[1] <= 0:
            return True
        if dh < 1e-6:
            return False
        ux, uz = d[0] / dh, d[2] / dh
        slope = d[1] / dh
        top = float(self.heights.max())
        Lh = min(L, (top - p[1]) / slope + 1) if slope > 0 else L
        if Lh <= 0.05:
            return False
        seg = LineString([(p[0] + ux * 0.05, p[2] + uz * 0.05), (p[0] + ux * Lh, p[2] + uz * Lh)])
        for i in self.tree.query(seg, predicate='intersects'):
            inter = self.polys[i].intersection(seg)
            if inter.is_empty:
                continue
            t = min(math.hypot(x - p[0], z - p[2]) for g in getattr(inter, 'geoms', [inter]) for x, z in g.coords)
            if self.heights[i] > p[1] + slope * t:
                return True
        return False

    def at(self, p, n):
        """(sun, sky, ground) 0..1 for a surface at p with normal n (cached on a 0.5 m grid)"""
        n = np.asarray(n, float)
        n = n / np.linalg.norm(n)
        key = (round(p[0] * 2), round(p[1] * 2), round(p[2] * 2), tuple(np.round(n * 8).astype(int)))
        if not hasattr(self, 'cache'):
            self.cache = {}
        if key not in self.cache:
            self.cache[key] = self._at(p, n)
        return self.cache[key]

    def _at(self, p, n):
        q = (p[0] + n[0] * 0.06, p[1] + n[1] * 0.06, p[2] + n[2] * 0.06)
        cs = float(np.dot(n, self.sun))
        sun = 0.0 if cs <= 0 or self.blocked(q, self.sun) else cs
        # basis around n
        t = np.cross(n, (0, 1, 0)) if abs(n[1]) < 0.9 else np.cross(n, (1, 0, 0))
        t /= np.linalg.norm(t)
        b = np.cross(n, t)
        up = down = 0
        for a, c, z in self.dirs:
            d = a * t + c * b + z * n
            if d[1] > 0.02:
                if not self.blocked(q, d):
                    up += 1
            else:
                down += 1
        k = len(self.dirs)
        return (sun, up / k, down / k)


def u8(x):
    return int(max(0, min(255, round(x * 255))))


# ------------------------------------------------------------------ geometry helpers
def walls_by_line(walls, n_street):
    """street walls as (a, b) 2D in the city frame"""
    return [((w[0], w[1]), (w[2], w[3])) for w in walls[:n_street]]


class Facades:
    """Where a plate can sit: on a house face, not over a passage, with the street in front."""

    def __init__(self, plan, city):
        # the outlines, not 'footprints' (empty for some houses)
        self.foot = [p for _, p in house_polys(plan)]
        self.tree = STRtree(self.foot)
        pas = [Polygon([(x, -y) for x, y in p['poly']]).buffer(0.05) for p in plan.get('passages', [])]
        self.passages = [p for p in pas if not p.is_empty]
        self.ptree = STRtree(self.passages) if self.passages else None
        W = city['walkable']
        self.walk = prep(Polygon(W[0], W[1:]))
        self.walk_poly = Polygon(W[0], W[1:])

    def inside_house(self, x, z):
        pt = Point(x, z)
        return any(self.foot[i].contains(pt) for i in self.tree.query(pt))

    def in_passage(self, x, z):
        if not self.ptree:
            return False
        pt = Point(x, z)
        return any(self.passages[i].contains(pt) for i in self.ptree.query(pt))

    def solid(self, cx, cz, n, t, half):
        """the stretch [-half, half] along t at (cx, cz) is house wall with street in front"""
        for a in np.linspace(-half, half, max(3, int(half / 0.15) + 1)):
            x, z = cx + t[0] * a, cz + t[1] * a
            if not self.inside_house(x - n[0] * 0.12, z - n[1] * 0.12):
                return False
            if self.inside_house(x + n[0] * 0.25, z + n[1] * 0.25):
                return False
            if self.in_passage(x - n[0] * 0.12, z - n[1] * 0.12):
                return False
        return True


# ------------------------------------------------------------------ the sign kinds
def plate_layout(Fn, name, numbers, kv):
    """the 1940s plate: (W, parts) in plate units, centre (0, 0)"""
    m = 0.16 * H
    cap = 0.28 * H
    wn = Fn.width('sans', name, cap, SQUEEZE, TRACK)
    wnum = Fn.width('sans', numbers, cap, SQUEEZE, TRACK) if numbers else 0.0
    kvs = ('kv. ' + kv) if kv else ''
    wkv = Fn.width('sans', kvs, 0.15 * H, SQUEEZE, TRACK) if kvs else 0.0
    bottom = wnum + wkv + (0.3 * H if wnum and wkv else 0.0)
    W = max(wn, bottom) + 2 * m
    return W, dict(m=m, cap=cap, wn=wn, wnum=wnum, kvs=kvs)


def build_plate(mesh, fr, Fn, name, numbers, kv, light, miss):
    W, L = plate_layout(Fn, name, numbers, kv)
    x0, x1 = -W / 2, W / 2
    rect(mesh, fr, x0, -H / 2, x1, H / 2, 0.0, WHITE, light, Fn, chamfer=0.08 * H)
    rect(mesh, fr, x0, H / 2 - 0.535 * H, x1, H / 2 - 0.50 * H, DZ, BLACK, light, Fn)
    m, cap = L['m'], L['cap']
    text(mesh, fr, Fn, 'sans', name, cap, x0 + m, H / 2 - 0.42 * H, DZ, BLACK, light, SQUEEZE, TRACK, miss)
    base2 = -0.41 * H
    if numbers:
        text(mesh, fr, Fn, 'sans', numbers, cap, x1 - m - L['wnum'], base2, DZ, BLACK, light, SQUEEZE, TRACK, miss)
    if L['kvs']:
        text(mesh, fr, Fn, 'sans', L['kvs'], 0.15 * H, x0 + m, base2, DZ, BLACK, light, SQUEEZE, TRACK, miss)
    return W


def passage_layout(Fn, name):
    m, cap = 0.16 * H, 0.28 * H
    wn = Fn.width('sans', name, cap, SQUEEZE, TRACK)
    return wn + 2 * m + 0.45 * H


def build_passage(mesh, fr, Fn, name, arrow, light, miss):
    """name and an arrow towards the opening (arrow 'left' draws → per the research's rule), lower half empty"""
    m, cap = 0.16 * H, 0.28 * H
    W = passage_layout(Fn, name)
    x0, x1 = -W / 2, W / 2
    rect(mesh, fr, x0, -H / 2, x1, H / 2, 0.0, WHITE, light, Fn, chamfer=0.08 * H)
    rect(mesh, fr, x0, H / 2 - 0.535 * H, x1, H / 2 - 0.50 * H, DZ, BLACK, light, Fn)
    text(mesh, fr, Fn, 'sans', name, cap, x0 + m, H / 2 - 0.42 * H, DZ, BLACK, light, SQUEEZE, TRACK, miss)
    # arrow: shaft and head in the lower half, pointing right for 'left' (→), left for 'right' (←)
    s = 1 if arrow == 'left' else -1
    yc = -0.27 * H
    L, th, hw, hl = 0.55 * W, 0.045 * H, 0.11 * H, 0.14 * H
    xm = 0.0
    a0, a1 = xm - s * L / 2, xm + s * L / 2
    sol = solid_uv(Fn)
    xs0, xs1 = sorted((a0, a1 - s * hl))
    mesh.poly([fr.p(xs0, yc - th, DZ), fr.p(xs1, yc - th, DZ), fr.p(xs1, yc + th, DZ), fr.p(xs0, yc + th, DZ)],
              [sol] * 4, BLACK, light)
    tri = [fr.p(a1, yc, DZ), fr.p(a1 - s * hl, yc + hw, DZ), fr.p(a1 - s * hl, yc - hw, DZ)]
    if s < 0:
        tri = tri[::-1]
    mesh.poly(tri, [sol] * 3, BLACK, light)
    return W


def build_enamel(mesh, fr, Fn, lines, light, miss, scale=SIGN_SCALE):
    """the older blue enamel plate: block small on top, street name large below, white frame"""
    He = 0.30 * scale
    m = 0.10 * He
    c0, c1 = 0.13 * He, 0.30 * He
    w0 = Fn.width('sans', lines[0], c0, SQUEEZE, TRACK)
    w1 = Fn.width('sans', lines[1], c1, SQUEEZE, TRACK)
    W = max(w0, w1) + 2 * m
    x0, x1 = -W / 2, W / 2
    rect(mesh, fr, x0, -He / 2, x1, He / 2, 0.0, ENAMEL_WHITE, light, Fn, chamfer=0.06 * He)
    f = 0.03 * H
    rect(mesh, fr, x0 + f, -He / 2 + f, x1 - f, He / 2 - f, DZ * 0.5, ENAMEL, light, Fn)
    text(mesh, fr, Fn, 'sans', lines[0], c0, -w0 / 2, He / 2 - 0.30 * He, DZ, ENAMEL_WHITE, light, SQUEEZE, TRACK, miss)
    text(mesh, fr, Fn, 'sans', lines[1], c1, -w1 / 2, -He / 2 + 0.17 * He, DZ, ENAMEL_WHITE, light, SQUEEZE, TRACK, miss)
    return W, He


def build_green(mesh, fr, Fn, name, light, miss):
    """the dark green plate with white antiqua capitals (Gåsgränd, seen in Mapillary 958349090455672)"""
    Hg = 0.13 * SIGN_SCALE
    cap = 0.46 * Hg
    s = name.upper()
    w = Fn.width('serif', s, cap, 1.0, 0.06)
    m = 0.22 * Hg
    W = w + 2 * m
    rect(mesh, fr, -W / 2, -Hg / 2, W / 2, Hg / 2, 0.0, ENAMEL_WHITE, light, Fn)
    f = 0.07 * Hg
    rect(mesh, fr, -W / 2 + f, -Hg / 2 + f, W / 2 - f, Hg / 2 - f, DZ * 0.5, GREEN, light, Fn)
    text(mesh, fr, Fn, 'serif', s, cap, -w / 2, -cap / 2, DZ, ENAMEL_WHITE, light, 1.0, 0.06, miss)
    return W, Hg


def build_number(mesh, fr, Fn, number, light, miss):
    cap = 0.12
    w = Fn.width('num', number, cap, 1.0, 0.04)
    W = max(0.55, w + 0.16)
    Hn = 0.22
    rect(mesh, fr, -W / 2, -Hn / 2, W / 2, Hn / 2, 0.0, NUM_GLASS, light, Fn)
    text(mesh, fr, Fn, 'num', number, cap, -w / 2, -cap / 2, DZ, NUM_WHITE, light, 1.0, 0.04, miss)
    return W, Hn


def fit_lines(Fn, face, s, cap_max, cap_min, width, track, height):
    """one line at the largest cap that fits the width, else two lines split at the middle space when that gives
    bigger letters; two lines must also fit the height (2.55 caps)"""
    w = Fn.width(face, s, cap_max, 1.0, track)
    if w <= width:
        return [s], cap_max
    cap1 = cap_max * width / w
    if cap1 >= cap_min or ' ' not in s:
        return [s], cap1
    sp = [i for i, c in enumerate(s) if c == ' ']
    i = min(sp, key=lambda i: abs(i - len(s) / 2))
    a, b = s[:i], s[i + 1:]
    ww = max(Fn.width(face, a, 1.0, 1.0, track), Fn.width(face, b, 1.0, 1.0, track))
    cap2 = min(cap_max, width / ww, height / 2.55)
    return ([a, b], cap2) if cap2 > cap1 else ([s], cap1)


def text_block(mesh, fr, Fn, face, lines, cap, d, col, light, track, miss, yc=0.0):
    gap = cap * 0.55
    hh = cap * len(lines) + gap * (len(lines) - 1)
    y = yc + hh / 2 - cap
    for ln in lines:
        w = Fn.width(face, ln, cap, 1.0, track)
        text(mesh, fr, Fn, face, ln, cap, -w / 2, y, d, col, light, 1.0, track, miss)
        y -= cap + gap


# ------------------------------------------------------------------ signs the research's data lacks
def supplement(S, city, O, Dd, OSMS, FA, Fn, houses):
    """Corner plates for street ends and crossings with no plate of that street within 20 m: Skeppsbron is not in
    streets.json at all (its OSM ways mix footway, cycleway and tertiary), and some quay and square corners are missed.
    Same rule as the research: on the corner house's facade along the street, 0.3 m from the corner, centre 3.2 m.
    Bridges get none. Returns sign records in streets.json's format, marked source='komplement'."""
    from shapely.ops import unary_union
    n_street = city['wall_groups']['street']
    walls = city['walls'][:n_street]
    wall_house = city['wall_house']
    kv = {h['id']: (h.get('kvarter') or {}).get('name') for h in houses}
    segs = [LineString([(w[0], w[1]), (w[2], w[3])]) for w in walls]
    wtree = STRtree(segs)
    X = O.crossings(Dd, OSMS)
    have = defaultdict(list)
    for sg in S['signs']:
        have[sg['street']].append((sg['pos'][0], sg['pos'][2]))
    lines = {}
    for name, st in OSMS.items():
        lines[name] = unary_union([LineString(w['pts']) for w in st['ways']])
    out = []
    k = 0
    for name, st in sorted(OSMS.items()):
        if (name.endswith(('bro', 'bron')) and st['length'] < 100) or all(w['tags'].get('bridge') not in (None, 'no') for w in st['ways']):   # Skeppsbron is a quay, not a bridge
            continue
        L = lines[name]
        deg = defaultdict(int)
        for w in st['ways']:
            nd = w['nodes']
            deg[nd[0]] += 1
            deg[nd[-1]] += 1
            for q in nd[1:-1]:
                deg[q] += 2
        pts = [(Dd['nodes'][q], None) for q, v in deg.items() if v == 1 and q in Dd['nodes']]
        pts += [(c['pos'], [n for n in c['names'] if n != name]) for c in X if name in c['names']]
        for P, others in pts:
            if not Dd['island'].contains(Point(P)):
                continue
            if any(math.hypot(P[0] - x, P[1] - z) <= 20 for x, z in have[name]):
                continue
            oth = unary_union([lines[o] for o in others if o in lines]) if others else None
            cands = []
            for i in wtree.query(Point(P).buffer(25)):
                (ax, az), (bx, bz) = segs[i].coords
                Lw = math.hypot(bx - ax, bz - az)
                if Lw < 1.5:
                    continue
                tx, tz = (bx - ax) / Lw, (bz - az) / Lw
                mx, mz = (ax + bx) / 2, (az + bz) / 2
                # the street's direction where it passes the wall
                d0 = L.project(Point(mx, mz))
                p1, p2 = L.interpolate(max(0, d0 - 2)), L.interpolate(d0 + 2)
                sx, sz = p2.x - p1.x, p2.y - p1.y
                sl = math.hypot(sx, sz) or 1
                if abs((tx * sx + tz * sz) / sl) < 0.85:
                    continue
                n2 = (-tz, tx)
                if L.distance(Point(mx + n2[0], mz + n2[1])) > L.distance(Point(mx - n2[0], mz - n2[1])):
                    n2 = (tz, -tx)
                if L.distance(Point(mx, mz)) > 35:   # Skeppsbron's ways run along the quay, 20 to 30 m out
                    continue
                if not FA.walk.contains(Point(mx + n2[0] * 0.5, mz + n2[1] * 0.5)):
                    continue
                # the corner: the wall's end nearest the crossing (and near the other street) or the end
                e, f = ((ax, az), (bx, bz)) if math.hypot(ax - P[0], az - P[1]) < math.hypot(bx - P[0], bz - P[1]) else ((bx, bz), (ax, az))
                de = math.hypot(e[0] - P[0], e[1] - P[1])
                if de > 35:
                    continue
                if oth is not None and oth.distance(Point(e)) > 9:
                    continue
                cands.append((de, i, e, f, n2))
            cands.sort()
            if not cands and others:
                # an open crossing (quays, the palace's slopes): a plate on a post at the walkway's edge nearest
                # the crossing, 1 m in, as the research's posts (Teknisk handbok DEF.12)
                from shapely.ops import nearest_points
                bnd = FA.walk_poly.boundary
                q = nearest_points(bnd, Point(P))[0]
                vx, vz = P[0] - q.x, P[1] - q.y
                vl = math.hypot(vx, vz)
                if vl < 1e-3:
                    vx, vz, vl = 0.0, 1.0, 1.0
                c = (q.x + vx / vl * 1.0, q.y + vz / vl * 1.0)
                if not FA.walk.contains(Point(c)) or any(math.hypot(c[0] - x, c[1] - z) <= 20 for x, z in have[name]):
                    continue
                out.append(dict(type='stolpe', street=name, kind=O.kind_of(name), pos=[round(c[0], 3), 2.31, round(c[1], 3)],
                                normal=None, tangent=None, size=[0.6, 0.22], wall=None, house=None, tile=None, numbers=None,
                                kvarter=None, arrow=None, crossing=dict(node=None, names=sorted([name] + others), dist=round(math.hypot(c[0] - P[0], c[1] - P[1]), 2)),
                                face_len=None, id='k%03d' % k, source='komplement'))
                have[name].append(c)
                k += 1
                continue
            used_house = set()
            for de, i, e, f, n2 in cands:
                h = wall_house[i]
                if h in used_house:
                    continue
                used_house.add(h)
                tx, tz = f[0] - e[0], f[1] - e[1]
                Lw = math.hypot(tx, tz)
                tx, tz = tx / Lw, tz / Lw
                W, _ = plate_layout(Fn, name, '', kv.get(h) or '')
                wr = W / SIGN_SCALE
                c = (e[0] + tx * (0.3 + wr / 2), e[1] + tz * (0.3 + wr / 2))
                out.append(dict(type='gatunamn', street=name, kind=O.kind_of(name), pos=[round(c[0], 3), 3.2, round(c[1], 3)],
                                normal=[round(n2[0], 4), 0.0, round(n2[1], 4)], tangent=[round(tx, 4), 0.0, round(tz, 4)],
                                size=[round(wr, 3), 0.22], wall=int(i), house=int(h), tile=None, numbers=None, kvarter=kv.get(h),
                                arrow=None, crossing=dict(node=None, names=sorted([name] + (others or [])), dist=round(de, 2)),
                                face_len=round(Lw, 1), id='k%03d' % k, source='komplement'))
                have[name].append(c)
                k += 1
                if len(used_house) >= 2:
                    break
    return out


# ------------------------------------------------------------------ main
def main():
    t0 = time.time()
    os.makedirs(OUT, exist_ok=True)
    S = json.load(open(STREETS))
    city = json.load(open(CITY))
    houses = json.load(open(HOUSES))['houses']
    plan = json.load(open(PLAN))
    meta = json.load(open(os.path.join(OUT, 'glyphs.json')))
    man = json.load(open(os.path.join(os.path.dirname(CITY), 'manifest.json')))
    sun = man['lighting']['sol']['sun']['direction_to_sun']
    Fn = Fonts(meta)
    FA = Facades(plan, city)
    global OSMS
    sys.path.insert(0, os.path.join(ROOT, 'tools', 'skyltar'))
    import osmdata as O
    Dd = O.load()
    OSMS = O.streets(Dd)
    extra = supplement(S, city, O, Dd, OSMS, FA, Fn, houses)
    S['signs'] = S['signs'] + extra
    print('supplement', len(extra), 'corner plates', dict(__import__('collections').Counter(e['street'] for e in extra).most_common(12)))
    LT = Light(plan, houses, sun)
    tiles = city['tiles']['list']
    walls = city['walls']
    n_street = city['wall_groups']['street']
    miss = set()
    MESH = None
    if MESH_DIR not in ('', '0'):
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import mesh_probe as MP
        MESH = MP.MeshProbe(MESH_DIR, tiles)
        if not MESH.available():
            print('no tile meshes in', MESH_DIR, ': plan-only placement')
            MESH = None
    if MESH is not None:
        print('signs checked against the meshes in', MESH_DIR)

    def street_lines(name):
        return [LineString(w_['pts']) for w_ in OSMS.get(name, {}).get('ways', []) if len(w_['pts']) >= 2]

    def faces_street(name, x, z, n2):
        """The plate names a street that lies in front of it: its centre line within 3 m of the plate's normal ray
        (0.5 to FACING_R m out), or the plate stands on that street's own wall line (corners). Unknown streets pass."""
        ls = street_lines(name)
        if not ls:
            return True
        ray = LineString([(x + n2[0] * 0.5, z + n2[1] * 0.5), (x + n2[0] * FACING_R, z + n2[1] * FACING_R)])
        if any(l.distance(ray) < 3.0 for l in ls):
            return True
        back = LineString([(x - n2[0] * 0.5, z - n2[1] * 0.5), (x - n2[0] * FACING_R, z - n2[1] * FACING_R)])
        return not any(l.distance(back) < 2.0 for l in ls)

    def tile_of(x, z):
        for t in tiles:
            if t['x0'] <= x < t['x1'] and t['z0'] <= z < t['z1']:
                return t['id']
        return None

    meshes = defaultdict(Mesh)
    records = []
    placed = defaultdict(list)    # wall-plane key -> [(along0, along1, y0, y1, id)] for overlap
    log = defaultdict(int)

    def plane_key(n, x, z):
        # walls in one plane share the normal and the offset along it (free() also looks at nearby keys)
        a = math.atan2(n[1], n[0])
        return (round(a, 2), round(n[0] * x + n[1] * z, 1))

    def along(n, x, z):
        return -n[1] * x + n[0] * z   # coordinate along the plane (direction (-nz, nx))

    def same_plane(k1, k2):
        da = abs((k1[0] - k2[0] + math.pi) % (2 * math.pi) - math.pi)
        return da < 0.06 and abs(k1[1] - k2[1]) < 0.12

    def near_keys(key):
        return [k for k in placed if same_plane(k, key)]

    # Every placed plate where it stands: (x, z, nx, nz, half width, y0, y1). The keys above measure a wall's
    # offset from the world's origin, so two walls of one facade that meet at a shallow corner get offsets
    # metres apart 200 m out and were not seen as one plane: two plates were laid into each other there
    # (Mynttorget | Högvaktstrappan, Jordnära | Nail Houze; web/scripts/skyltar_sok.mjs `skylt`). `at` is the
    # asked plate's (x, z, normal): it is also tested against every plate on another wall that faces within 26
    # degrees of it and lies within 0.35 m of its plane. Heights are compared as the game draws them: it lifts
    # each plate as one piece by the ground and the house level at its own middle (web/src/signs.js), which at
    # Högvaktstrappan differ by 0.34 m between two walls half a metre apart, so a plate stacked 0.6 m under
    # another still went into it.
    geo = []
    tpath = os.path.join(ROOT, 'web', 'public', 'assets', 'city', 'terrain.json')
    TERR = None
    if os.path.exists(tpath):
        tm = json.load(open(tpath))
        raw = np.frombuffer(open(os.path.join(os.path.dirname(tpath), tm['bin']), 'rb').read(), dtype='<u2').reshape(tm['h'], tm['w'], 2)
        TERR = (tm, raw.astype(np.float64) * tm['scale'] + tm.get('offset', 0.0))

    def hills(x, z, y):
        # what the game adds to a plate's height: the ground under its middle towards the house level by height
        if TERR is None:
            return 0.0
        tm, g = TERR
        fx, fz = (x - tm['x0']) / tm['cell'] - 0.5, (z - tm['z0']) / tm['cell'] - 0.5
        i0, j0 = int(min(max(math.floor(fx), 0), tm['w'] - 2)), int(min(max(math.floor(fz), 0), tm['h'] - 2))
        tx, tz = min(max(fx - i0, 0.0), 1.0), min(max(fz - j0, 0.0), 1.0)
        v = (g[j0, i0] * (1 - tx) + g[j0, i0 + 1] * tx) * (1 - tz) + (g[j0 + 1, i0] * (1 - tx) + g[j0 + 1, i0 + 1] * tx) * tz
        k = min(max((y - 0.15) / 3.35, 0.0), 1.0)
        k = k * k * (3 - 2 * k)
        return float(v[0] + (v[1] - v[0]) * k)

    def put(key, a0, a1, y0, y1, tag, x, z, n):
        placed[key].append((a0, a1, y0, y1, tag))
        up = hills(x, z, (y0 + y1) / 2)
        geo.append((x, z, n[0], n[1], (a1 - a0) / 2, y0 + up, y1 + up, key))

    def free(key, a0, a1, y0, y1, gap=0.08, at=None):
        if any(a0 < b1 + gap and b0 < a1 + gap and y0 < c1 + gap and c0 < y1 + gap
               for k in near_keys(key) for b0, b1, c0, c1, _ in placed[k]):
            return False
        if at is not None:
            x, z, n = at
            hw = (a1 - a0) / 2
            up = hills(x, z, (y0 + y1) / 2)
            for bx, bz, bnx, bnz, bhw, c0, c1, bkey in geo:
                if n[0] * bnx + n[1] * bnz < 0.9 or same_plane(bkey, key) or not (y0 + up < c1 + gap and c0 < y1 + up + gap):
                    continue
                dx, dz = bx - x, bz - z
                if abs(dx * n[0] + dz * n[1]) < 0.35 and abs(-dx * n[1] + dz * n[0]) < hw + bhw + gap:
                    return False
        return True

    def wall_off(x, z, n2, off):
        # the face out from the house's real outline, not from the sign's pos: off minus how far pos already
        # stands out of the wall (or plus how far it is inside)
        pt = Point(x, z)
        idx = FA.tree.query(pt.buffer(0.6))
        if not len(idx):
            return off
        d = min(FA.foot[i].exterior.distance(pt) for i in idx)
        ins = any(FA.foot[i].contains(pt) for i in idx)
        return off + d if ins else max(0.0, off - d)

    def light_for(p, n):
        return tuple(u8(v) for v in LT.at(p, n)) + (0,)

    # ---------- street-name plates, passages, enamel, the green plate, posts
    def place_pole(s, rec, x=None, z=None):
        """A double-sided plate on a 60 mm pole, lower edge 2.2 m, facing along the street it names. x, z: where
        (default the record's pos); also the fallback for a corner plate with no clean place on the built facade."""
        if x is None:
            x, z = s['pos'][0], s['pos'][2]
        best = None
        for w_ in OSMS.get(s['street'], {}).get('ways', []):
            pl = w_['pts']
            for a, b in zip(pl, pl[1:]):
                d = LineString([a, b]).distance(Point(x, z))
                if best is None or d < best[0]:
                    best = (d, (b[0] - a[0], b[1] - a[1]))
        if best is None:
            # the post's own street is not in city.json's centre lines: face the nearest walkable centre
            best = (0, (1.0, 0.0))
        dx, dz = best[1]
        L = math.hypot(dx, dz) or 1
        n2 = (dx / L, dz / L)
        W, _ = plate_layout(Fn, s['street'], s.get('numbers') or '', s.get('kvarter') or '')
        yc = 2.2 + H / 2
        tid = tile_of(x, z)
        mesh = meshes[tid]
        mesh.cat = 'gata'
        for sg in (1, -1):
            n3 = np.array([sg * n2[0], 0, sg * n2[1]])
            u3 = np.cross((0, 1, 0), n3)
            fr = Frame((x, yc, z), u3, (0, 1, 0), n3)
            lt = light_for((x, yc, z), n3)
            fr.o = fr.o + n3 * 0.035
            build_plate(mesh, fr, Fn, s['street'], s.get('numbers') or '', s.get('kvarter') or '', lt, miss)
        # the pole: a hexagonal prism to 0.1 m over the plate
        top = yc + H / 2 + 0.1
        sol = solid_uv(Fn)
        r = 0.03
        ring = [(x + r * math.cos(k * math.pi / 3), z + r * math.sin(k * math.pi / 3)) for k in range(6)]
        for k in range(6):
            (ax, az), (bx, bz) = ring[k], ring[(k + 1) % 6]
            nn = np.array([math.cos((k + 0.5) * math.pi / 3), 0, math.sin((k + 0.5) * math.pi / 3)])
            lt = light_for((x, 1.5, z), nn)
            mesh.poly([(bx, 0.0, bz), (ax, 0.0, az), (ax, top, az), (bx, top, bz)], [sol] * 4, POLE, lt)
        rec.update(tile=tid, pos=[round(x, 3), round(yc, 3), round(z, 3)], normal=[round(n2[0], 4), 0, round(n2[1], 4)],
                   size=[round(W, 3), round(H, 3)], double_sided=True)
        records.append(rec)
        log['stolpe'] += 1

    green_done = False
    plate_texts = {}
    placed_streets = {}
    for s in sorted(S['signs'], key=lambda s: ({'gatunamn': 0, 'passage': 1, 'emalj': 2, 'stolpe': 3}[s['type']], s['id'])):
        typ = s['type']
        rec = dict(id=s['id'], type=typ, street=s['street'], numbers=s.get('numbers'), kvarter=s.get('kvarter'))
        if typ == 'stolpe':
            place_pole(s, rec)
            continue
        n2 = (s['normal'][0], s['normal'][2])
        t2 = (s['tangent'][0], s['tangent'][2])
        green = typ == 'passage' and s['street'] == 'Gåsgränd' and s['crossing'] and 'Västerlånggatan' in s['crossing']['names'] and not green_done
        if typ == 'gatunamn':
            W, _ = plate_layout(Fn, s['street'], s.get('numbers') or '', s.get('kvarter') or '')
            Hh = H
        elif typ == 'passage' and not green:
            W, Hh = passage_layout(Fn, s['street']), H
        elif green:
            W, Hh = Fn.width('serif', s['street'].upper(), 0.46 * 0.13 * SIGN_SCALE, 1.0, 0.06) + 2 * 0.22 * 0.13 * SIGN_SCALE, 0.13 * SIGN_SCALE
        else:   # emalj
            He = 0.30 * SIGN_SCALE
            W = max(Fn.width('sans', s['enamel_text'][0], 0.13 * He, SQUEEZE, TRACK),
                    Fn.width('sans', s['enamel_text'][1], 0.30 * He, SQUEEZE, TRACK)) + 0.2 * He
            Hh = He
        # keep the plate's edge where the measured rule puts it: 0.3 m from the corner (the real plate's centre is
        # pos; the corner is half the real width back along the tangent)
        rw = s['size'][0]
        cx = s['pos'][0] - t2[0] * (rw / 2) + t2[0] * (W / 2)
        cz = s['pos'][2] - t2[1] * (rw / 2) + t2[1] * (W / 2)
        if typ == 'emalj':
            # beside the white plate at its height: above it (as on the 1950 photo) the ground floor's belt course
            # hides its top half in the tiles (seen in a frame at Svartmangatan)
            yc = Y_PLATE
        elif green:
            yc = Y_PLATE + 0.1
        else:
            yc = Y_PLATE
        # slide along the tangent until the plate sits on house wall with the street in front, then until it is free
        ok = None
        key = plane_key(n2, cx, cz)
        # the same plate (street, numbers, block) already on this wall within 8 m: one is enough
        twin = [r for r in plate_texts.get((s['street'], s.get('numbers'), s.get('kvarter'), typ), [])
                if same_plane(r[0], key) and math.hypot(r[1] - cx, r[2] - cz) < 8.0]
        if twin and typ in ('gatunamn', 'passage'):
            log['twin_' + typ] += 1
            rec.update(dropped='the same plate on this wall within 8 m: ' + twin[0][3])
            records.append(rec)
            continue
        if typ == 'gatunamn':
            # the same street on the same facade, whatever the wall index (the judge found 40 pairs within 2.5 m)
            near_twin = [r for r in placed_streets.get(s['street'], [])
                         if math.degrees(math.acos(max(-1.0, min(1.0, r[0][0] * n2[0] + r[0][1] * n2[1])))) < TWIN_ANGLE
                         and math.hypot(r[1] - cx, r[2] - cz) < TWIN_R]
            if near_twin:
                log['twin_street'] += 1
                rec.update(dropped='a plate for the same street on this facade within 4 m: ' + near_twin[0][3])
                records.append(rec)
                continue
            if MESH is not None and not faces_street(s['street'], s['pos'][0], s['pos'][2], n2):
                log['dropped_facing'] += 1
                rec.update(dropped='faces away from the street it names')
                records.append(rec)
                continue
        mres = None
        y_base = yc
        for dy in (PLATE_HEIGHTS if MESH is not None else (0.0,)):
            yc = y_base + dy
            for k in range(0, 81 if typ == 'emalj' else 41):
                for sg in ((1,) if k == 0 else (1, -1)):
                    d = sg * k * 0.05
                    x, z = cx + t2[0] * d, cz + t2[1] * d
                    if not FA.solid(x, z, n2, t2, W / 2):
                        continue
                    a = along(n2, x, z)
                    if not free(key, a - W / 2, a + W / 2, yc - Hh / 2, yc + Hh / 2, gap=0.12 if typ == 'emalj' else 0.08, at=(x, z, n2)):
                        continue
                    if MESH is not None:
                        mres = MESH.plate(x, yc, z, n2, W, Hh, 'plate', OFF)
                        if mres is None:
                            continue
                    ok = (x, z, d)
                    break
                if ok:
                    break
            if ok:
                if dy:
                    log['plate_height_moved'] += 1
                break
        if not ok:
            yc = y_base
        escale = SIGN_SCALE
        if not ok and typ == 'emalj':
            # no room beside the white plate: above it, a little under real size (0.27 m) so it stays under the
            # ground floor's belt course (seen at Svartmangatan: at 0.30 m its top line went under the cornice)
            escale = 0.9
            Hh = 0.30 * escale
            W = W * escale / SIGN_SCALE
            yc = Y_PLATE + H / 2 + 0.06 + Hh / 2
            for k in range(0, 41):
                for sg in ((1,) if k == 0 else (1, -1)):
                    d = sg * k * 0.05
                    x, z = cx + t2[0] * d, cz + t2[1] * d
                    a = along(n2, x, z)
                    if FA.solid(x, z, n2, t2, W / 2) and free(key, a - W / 2, a + W / 2, yc - Hh / 2, yc + Hh / 2, gap=0.04, at=(x, z, n2)):
                        if MESH is not None:
                            mres = MESH.plate(x, yc, z, n2, W, Hh, 'plate', OFF)
                            if mres is None:
                                continue
                        ok = (x, z, d)
                        break
                if ok:
                    break
        if not ok and MESH is not None and typ == 'gatunamn' and not any(
                math.hypot(r[1] - cx, r[2] - cz) < 12.0 for r in placed_streets.get(s['street'], [])):
            # no clean place on the built facade (a landmark, rustication, a kiosk): a pole 0.8 m out in the street
            px_, pz_ = cx + n2[0] * 0.8, cz + n2[1] * 0.8
            if FA.walk.contains(Point(px_, pz_)) and not FA.inside_house(px_, pz_) and MESH.free_point(px_, pz_):
                rec.update(type='stolpe', moved_from='wall', note='no clean place on the built facade within 2 m')
                place_pole(s, rec, px_, pz_)
                placed_streets.setdefault(s['street'], []).append((n2, px_, pz_, s['id']))
                log['pole_instead_of_plate'] += 1
                continue
        if not ok:
            log['dropped_' + typ] += 1
            rec.update(dropped='no free house wall within 2 m' + (' (checked against the built meshes)' if MESH is not None else ''))
            records.append(rec)
            continue
        if MESH is None and s['id'] in LM_ADJ and LM_ADJ[s['id']] is None:
            log['dropped_landmark'] += 1
            rec.update(dropped='on a landmark: inside the model or no wall behind (src_assets/skyltar/landmark_adjust.json)')
            records.append(rec)
            continue
        x, z, slid = ok
        plate_texts.setdefault((s['street'], s.get('numbers'), s.get('kvarter'), typ), []).append((key, x, z, s['id']))
        if typ == 'gatunamn':
            placed_streets.setdefault(s['street'], []).append((n2, x, z, s['id']))
        if abs(slid) > 0.001:
            log['slid'] += 1
        a = along(n2, x, z)
        put(key, a - W / 2, a + W / 2, yc - Hh / 2, yc + Hh / 2, s['id'], x, z, n2)
        n3 = np.array([n2[0], 0, n2[1]])
        u3 = np.cross((0, 1, 0), n3)
        off = mres['off'] if mres is not None else wall_off(x, z, n2, OFF) + (LM_ADJ.get(s['id']) or 0.0)
        fr = Frame((x + n2[0] * off, yc, z + n2[1] * off), u3, (0, 1, 0), n3)
        tid = tile_of(x, z)
        mesh = meshes[tid]
        mesh.cat = 'gata'
        lt = light_for((x, yc, z), n3)
        if typ == 'gatunamn':
            build_plate(mesh, fr, Fn, s['street'], s.get('numbers') or '', s.get('kvarter') or '', lt, miss)
        elif green:
            build_green(mesh, fr, Fn, s['street'], lt, miss)
            rec['type'] = typ = 'grön'
            green_done = True
        elif typ == 'passage':
            # 'arrow' is the side of the opening seen from the street; the arrow points towards it
            build_passage(mesh, fr, Fn, s['street'], s.get('arrow'), lt, miss)
        else:
            build_enamel(mesh, fr, Fn, s['enamel_text'], lt, miss, escale)
        rec.update(tile=tid, pos=[round(x + n2[0] * off, 3), round(yc, 3), round(z + n2[1] * off, 3)],
                   normal=[round(n2[0], 4), 0, round(n2[1], 4)], tangent=[round(float(u3[0]), 4), 0, round(float(u3[2]), 4)],
                   size=[round(W, 3), round(Hh, 3)], wall=s.get('wall'), house=s.get('house'), slid=round(slid, 2),
                   light=[round(v / 255, 2) for v in lt[:3]], crossing=s.get('crossing'), arrow=s.get('arrow'),
                   enamel_text=s.get('enamel_text'))
        records.append(rec)
        log[typ] += 1

    # ---------- house numbers on the fanlight
    doors = []
    for it in city['interiors']:
        (ax, az), (bx, bz) = it['door']
        doors.append(((ax + bx) / 2, (az + bz) / 2, it))
    num_records = []
    for hn in S['house_numbers']:
        n2 = (hn['normal'][0], hn['normal'][2])
        x, z = hn['pos'][0], hn['pos'][2]
        d = min(doors, key=lambda dd: math.hypot(dd[0] - x, dd[1] - z))
        on_door = False
        if math.hypot(d[0] - x, d[1] - z) < 1.0:
            x, z, on_door = d[0], d[1], True
        yc = 2.65
        Wn = max(0.55, Fn.width('num', hn['number'], 0.12, 1.0, 0.04) + 0.16)
        key = plane_key(n2, x, z)
        a = along(n2, x, z)
        # no number where a street plate is within 0.8 m along the wall
        if any(abs((b0 + b1) / 2 - a) < 0.8 + Wn / 2 for k in near_keys(key) for b0, b1, c0, c1, _ in placed[k]
               if not str(_).startswith(('n:', 'shop:'))):
            log['number_skipped_plate'] += 1
            num_records.append(dict(number=hn['number'], street=hn['street'], skipped='street plate within 0.8 m'))
            continue
        if not FA.solid(x, z, n2, (-n2[1], n2[0]), Wn / 2):
            log['number_skipped_wall'] += 1
            num_records.append(dict(number=hn['number'], street=hn['street'], skipped='not on house wall'))
            continue
        if not free(key, a - Wn / 2, a + Wn / 2, yc - 0.11, yc + 0.11, at=(x, z, n2)):
            log['number_skipped_dup'] += 1
            num_records.append(dict(number=hn['number'], street=hn['street'], skipped='another number there'))
            continue
        mres = None
        if MESH is not None:
            # wholly on the fanlight or wholly on the plaster beside it, never over the arch: slide up to 1 m
            t2n = (-n2[1], n2[0])
            x0, z0 = x, z
            for k in range(0, 21):
                for sg in ((1,) if k == 0 else (1, -1)):
                    xx, zz = x0 + t2n[0] * sg * k * 0.05, z0 + t2n[1] * sg * k * 0.05
                    aa = along(n2, xx, zz)
                    if not (FA.solid(xx, zz, n2, t2n, Wn / 2) and free(key, aa - Wn / 2, aa + Wn / 2, yc - 0.11, yc + 0.11, at=(xx, zz, n2))):
                        continue
                    mres = MESH.plate(xx, yc, zz, n2, Wn, 0.22, 'number', 0.03)
                    if mres is not None:
                        x, z, a = xx, zz, aa
                        break
                if mres is not None:
                    break
            if mres is None:
                log['number_skipped_mesh'] += 1
                num_records.append(dict(number=hn['number'], street=hn['street'], skipped='no clean place on the built facade within 1 m'))
                continue
            if abs(x - x0) + abs(z - z0) > 1e-6:
                log['number_slid'] += 1
        put(key, a - Wn / 2, a + Wn / 2, yc - 0.11, yc + 0.11, 'n:' + hn['number'], x, z, n2)
        n3 = np.array([n2[0], 0, n2[1]])
        u3 = np.cross((0, 1, 0), n3)
        off = mres['off'] if mres is not None else wall_off(x, z, n2, 0.03)
        fr = Frame((x + n2[0] * off, yc, z + n2[1] * off), u3, (0, 1, 0), n3)
        tid = tile_of(x, z)
        lt = light_for((x, yc, z), n3)
        meshes[tid].cat = 'nummer'
        build_number(meshes[tid], fr, Fn, hn['number'], lt, miss)
        num_records.append(dict(number=hn['number'], street=hn['street'], tile=tid, on_door=on_door,
                                pos=[round(x + n2[0] * off, 3), yc, round(z + n2[1] * off, 3)],
                                normal=[round(n2[0], 4), 0, round(n2[1], 4)], size=[round(Wn, 3), 0.22]))
        log['number'] += 1

    # ---------- shop signs: one per named OSM shop, on its wall, the board and the text
    shop_records = []
    by_node = {it.get('osm_node'): it for it in city['interiors'] if it.get('osm_node')}
    seen = set()
    for h in houses:
        for sh in h.get('shops') or []:
            name, kind = sh.get('name'), sh.get('kind') or ''
            if not name or kind.startswith(SHOP_SKIP) or any(kind.startswith(k) for k in SHOP_SKIP):
                continue
            if (name, sh.get('osm_node')) in seen:
                continue
            seen.add((name, sh.get('osm_node')))
            st = style_of(kind)
            rec = dict(name=name, kind=kind, style=st, osm_node=sh.get('osm_node'), house=h['id'])
            # where: over the shop's open door when it has a room, else the OSM node projected on its wall
            it = by_node.get(sh.get('osm_node'))
            if it:
                (ax, az), (bx, bz) = it['door']
                px, pz = (ax + bx) / 2, (az + bz) / 2
                tx, tz = bx - ax, bz - az
                L = math.hypot(tx, tz)
                tx, tz = tx / L, tz / L
                n2 = (-it['inward'][0], -it['inward'][1])
                rec['over_door'] = it['id']
            else:
                wi = sh.get('wall')
                if wi is None or wi >= n_street:
                    log['shop_no_wall'] += 1
                    rec['skipped'] = 'no street wall'
                    shop_records.append(rec)
                    continue
                w = walls[wi]
                ax, az, bx, bz = w
                tx, tz = bx - ax, bz - az
                L = math.hypot(tx, tz)
                if L < 0.5:
                    rec['skipped'] = 'wall too short'
                    shop_records.append(rec)
                    continue
                tx, tz = tx / L, tz / L
                sx, sz = sh['xy'][0], -sh['xy'][1]
                u = max(0.0, min(L, (sx - ax) * tx + (sz - az) * tz))
                px, pz = ax + tx * u, az + tz * u
                n2 = (-tz, tx)
                if FA.inside_house(px + n2[0] * 0.4, pz + n2[1] * 0.4) or not FA.walk.contains(Point(px + n2[0] * 0.6, pz + n2[1] * 0.6)):
                    n2 = (tz, -tx)
            t2 = (-n2[1], n2[0])
            pal = PALETTES[st][int(h01(name) * len(PALETTES[st])) % len(PALETTES[st])]
            board, ink, face = pal
            label = name.upper() if st in ('hang', 'narrow', 'wide') else name
            key = plane_key(n2, px, pz)
            n3 = np.array([n2[0], 0, n2[1]])
            u3 = np.cross((0, 1, 0), n3)
            tid = None
            if st == 'hang':
                # wrought arm at 3.45 m, board 0.70 x 0.52 m hanging 0.16 to 0.86 m out, text on both faces
                bw, bh, yb = 0.70, 0.52, 3.08
                need = (0.10, 0.10)
                ok = None
                for k in range(0, 31):
                    for sg in ((1,) if k == 0 else (1, -1)):
                        d = sg * k * 0.1
                        x, z = px + t2[0] * d, pz + t2[1] * d
                        a = along(n2, x, z)
                        if FA.solid(x, z, n2, t2, 0.1) and free(key, a - 0.12, a + 0.12, 2.75, 3.55, gap=0.25, at=(x, z, n2)):
                            ok = (x, z, d)
                            break
                    if ok:
                        break
                if not ok:
                    rec['skipped'] = 'no free wall for the arm'
                    log['shop_skipped'] += 1
                    shop_records.append(rec)
                    continue
                x, z, d = ok
                a = along(n2, x, z)
                put(key, a - 0.12, a + 0.12, 2.75, 3.55, 'shop:' + name, x, z, n2)
                tid = tile_of(x, z)
                mesh = meshes[tid]
                mesh.cat = 'butik'
                tt = np.array([t2[0], 0, t2[1]])
                lf = lambda nn: light_for((x + n2[0] * 0.5, yb, z + n2[1] * 0.5), nn)
                # arm, brace and two hangers
                cA = np.array([x, 3.45, z]) + n3 * 0.48
                box(mesh, cA, n3, (0, 1, 0), tt, 0.48, 0.016, 0.016, IRON, lf, Fn, skip=[tuple(-n3)])
                p0 = np.array([x, 3.05, z]) + n3 * 0.01
                p1 = np.array([x, 3.45, z]) + n3 * 0.55
                ax3 = (p1 - p0) / np.linalg.norm(p1 - p0)
                box(mesh, (p0 + p1) / 2, ax3, np.cross(tt, ax3), tt, np.linalg.norm(p1 - p0) / 2, 0.012, 0.012, IRON, lf, Fn)
                box(mesh, np.array([x, 3.45, z]) + n3 * 0.02, n3, (0, 1, 0), tt, 0.02, 0.15, 0.06, IRON, lf, Fn, skip=[tuple(-n3)])
                for dch in (0.22, 0.80):
                    box(mesh, np.array([x, (3.45 + yb + bh / 2) / 2, z]) + n3 * dch, n3, (0, 1, 0), tt, 0.006,
                        (3.45 - yb - bh / 2) / 2, 0.006, IRON, lf, Fn)
                bc = np.array([x, yb, z]) + n3 * 0.51
                box(mesh, bc, n3, (0, 1, 0), tt, bw / 2, bh / 2, 0.018, board, lf, Fn)
                lines, cap = fit_lines(Fn, face, label, 0.115, 0.07, bw - 0.12, 0.05, bh - 0.12)
                for sg in (1, -1):
                    nf = tt * sg
                    uf = np.cross((0, 1, 0), nf)
                    fr = Frame(bc + nf * 0.018, uf, (0, 1, 0), nf)
                    text_block(mesh, fr, Fn, face, lines, cap, DZ, ink, lf(nf), 0.05, miss)
                rec.update(tile=tid, pos=[round(float(bc[0]), 3), yb, round(float(bc[2]), 3)], normal=[round(t2[0], 4), 0, round(t2[1], 4)],
                           wall_normal=[round(n2[0], 4), 0, round(n2[1], 4)], size=[bw, bh], lines=lines, cap=round(cap, 3),
                           board=board, ink=ink, face=face, slid=round(d, 2), double_sided=True)
            else:
                # a flat board over the shop window: 0.40 to 0.46 m high, bottom at 2.80 m (over the number on the
                # fanlight, under the first floor), width from the text up to 3.2 m
                bh = 0.42 if st != 'narrow' else 0.34
                cap0 = 0.20 if st != 'narrow' else 0.15
                trk = 0.08 if st == 'wide' else 0.05
                wtxt = Fn.width(face, label, cap0, 1.0, trk)
                bw = min(3.2, max(1.0, wtxt + 0.36))
                if st == 'narrow':
                    bw = min(2.6, max(0.9, wtxt + 0.30))
                yb0 = 2.84 + bh / 2
                ok = None
                mres = None
                # over an awning when one is in the way: the board's bottom up to 0.6 m higher, under the first floor
                for dy in ((0.0, 0.2, 0.4, 0.6) if MESH is not None else (0.0,)):
                    yb = yb0 + dy
                    for bw_try, kmax in ((bw, 41), (max(0.9, bw * 0.6), 31)):
                        for k in range(0, kmax):
                            for sg in ((1,) if k == 0 else (1, -1)):
                                d = sg * k * 0.1
                                x, z = px + t2[0] * d, pz + t2[1] * d
                                a = along(n2, x, z)
                                if FA.solid(x, z, n2, t2, bw_try / 2) and free(key, a - bw_try / 2, a + bw_try / 2, yb - bh / 2, yb + bh / 2, at=(x, z, n2)):
                                    if MESH is not None:
                                        mres = MESH.plate(x, yb, z, n2, bw_try, bh, 'board', 0.0)
                                        if mres is None:
                                            continue
                                    ok = (x, z, d)
                                    break
                            if ok:
                                break
                        if ok:
                            bw = bw_try
                            break
                    if ok:
                        if dy:
                            log['board_raised'] += 1
                        break
                if not ok:
                    rec['skipped'] = 'no free wall for the board'
                    log['shop_skipped'] += 1
                    shop_records.append(rec)
                    continue
                x, z, d = ok
                a = along(n2, x, z)
                put(key, a - bw / 2, a + bw / 2, yb - bh / 2, yb + bh / 2, 'shop:' + name, x, z, n2)
                tid = tile_of(x, z)
                mesh = meshes[tid]
                mesh.cat = 'butik'
                lf = lambda nn: light_for((x + n2[0] * 0.1, yb, z + n2[1] * 0.1), nn)
                woff = mres['off'] if mres is not None else wall_off(x, z, n2, 0.0)
                c = np.array([x, yb, z]) + n3 * (0.025 + woff)
                tt = np.array([u3[0], 0, u3[2]])
                box(mesh, c, n3, (0, 1, 0), tt, 0.025, bh / 2, bw / 2, board, lf, Fn, skip=[tuple(-n3)])
                lines, cap = fit_lines(Fn, face, label, cap0, 0.11, bw - 0.24, trk, bh - 0.10)
                fr = Frame(c + n3 * 0.025, u3, (0, 1, 0), n3)
                text_block(mesh, fr, Fn, face, lines, cap, DZ, ink, lf(n3), trk, miss)
                rec.update(tile=tid, pos=[round(float(c[0] + n3[0] * 0.025), 3), round(yb, 3), round(float(c[2] + n3[2] * 0.025), 3)],
                           normal=[round(n2[0], 4), 0, round(n2[1], 4)], size=[round(bw, 3), bh], lines=lines, cap=round(cap, 3),
                           board=board, ink=ink, face=face, slid=round(d, 2))
            shop_records.append(rec)
            log['shop_' + st] += 1

    # ---------- the underground station's boards (tools/slice/tunnelbanan.py; the boards themselves, the shutters and
    # the T signs on their poles are in the tile, blender/landmarks/tunnelbanan.py): the name in white on the blue
    # board with SL's T drawn beside it (a white disc, a blue T), and "Stängt" on a white plate on the shutter
    station_records = []
    if os.path.exists(STATION):
        sys.path.insert(0, os.path.join(ROOT, 'tools', 'slice'))
        import tunnelbanan as TB
        for sg in json.load(open(STATION))['signs']:
            x, yc, z = sg['pos']
            v_first = None
            n3 = np.array(sg['normal'], float)
            u3 = np.cross((0, 1, 0), n3)
            fr = Frame((x, yc, z), u3, (0, 1, 0), n3)
            tid = tile_of(x, z)
            mesh = meshes[tid]
            mesh.cat = 'gata'
            v_first = mesh.n
            lt = light_for((x, yc, z), n3)
            W, Hh = sg['size']
            if sg['kind'] == 'namn':
                cap = 0.46 * Hh
                w = Fn.width('sans', sg['text'], cap, 1.0, 0.08)
                r = 0.36 * Hh
                x0 = -(w + 2 * r + 0.6 * cap) / 2
                c = (x0 + r, 0.0)
                su = solid_uv(Fn)
                ring = [(c[0] + r * math.cos(2 * math.pi * k / 20), c[1] + r * math.sin(2 * math.pi * k / 20)) for k in range(20)]
                mesh.poly([fr.p(a_, b_, 0.0) for a_, b_ in ring], [su] * 20, STATION_WHITE, lt)
                rect(mesh, fr, c[0] - 0.56 * r, c[1] + 0.22 * r, c[0] + 0.56 * r, c[1] + 0.50 * r, DZ, STATION_BLUE, lt, Fn)
                rect(mesh, fr, c[0] - 0.15 * r, c[1] - 0.58 * r, c[0] + 0.15 * r, c[1] + 0.22 * r, DZ, STATION_BLUE, lt, Fn)
                text(mesh, fr, Fn, 'sans', sg['text'], cap, x0 + 2 * r + 0.6 * cap, -cap / 2, DZ, STATION_WHITE, lt, 1.0, 0.08, miss)
            else:
                cap = 0.5 * Hh
                w = Fn.width('sans', sg['text'], cap, SQUEEZE, 0.06)
                W = max(W, w + 0.5 * cap)
                rect(mesh, fr, -W / 2, -Hh / 2, W / 2, Hh / 2, 0.0, STATION_RED, lt, Fn)
                e = 0.06 * Hh
                rect(mesh, fr, -W / 2 + e, -Hh / 2 + e, W / 2 - e, Hh / 2 - e, DZ * 0.5, STATION_WHITE, lt, Fn)
                text(mesh, fr, Fn, 'sans', sg['text'], cap, -w / 2, -cap / 2, DZ, STATION_RED, lt, SQUEEZE, 0.06, miss)
            # the boards stand on built ground that the terrain's grid slopes under (the station is built in absolute
            # heights): each vertex gets the flat island's y that the shader lifts to its own absolute height, so the
            # text lies level on the board
            for i in range(v_first, mesh.n):
                px, py, pz = mesh.pos[i]
                mesh.pos[i] = (px, TB.rel(px, pz, sg['abs_y'] + (py - yc)), pz)
            station_records.append(dict(id=sg['id'], type='tunnelbana-' + sg['kind'], text=sg['text'], entrance=sg['entrance'], tile=tid,
                                        pos=[x, yc, z], normal=sg['normal'], size=[round(W, 3), round(Hh, 3)], light=[round(v / 255, 2) for v in lt[:3]]))
            log['tunnelbana_' + sg['kind']] += 1

    # ---------- write
    blobs = []
    off = 0
    tiles_out = {}
    for tid in sorted(k for k in meshes if k):
        m = meshes[tid]
        if not m.idx:
            continue
        nv = m.n
        if nv >= 65536:
            raise SystemExit('tile ' + tid + ' has ' + str(nv) + ' vertices (uint16 index)')
        pos = np.asarray(m.pos, np.float32).reshape(-1)
        uv = np.clip(np.round(np.asarray(m.uv, np.float64) * 65535), 0, 65535).astype(np.uint16).reshape(-1)
        col = np.asarray([c + (255,) for c in m.col], np.uint8).reshape(-1)
        lig = np.asarray(m.light, np.uint8).reshape(-1)
        idx = np.asarray(m.idx, np.uint16)
        ent = dict(vertices=nv, triangles=len(m.idx) // 3, by_kind=dict(m.by_cat))
        bb = np.asarray(m.pos).reshape(-1, 3)
        ent['bounds'] = [round(float(bb[:, 0].min()), 2), round(float(bb[:, 1].min()), 2), round(float(bb[:, 2].min()), 2),
                         round(float(bb[:, 0].max()), 2), round(float(bb[:, 1].max()), 2), round(float(bb[:, 2].max()), 2)]
        for name, arr in (('position', pos), ('uv', uv), ('color', col), ('light', lig), ('index', idx)):
            b = arr.tobytes()
            pad = (-len(b)) % 4
            ent[name] = [off, arr.size]
            blobs.append(b + b'\0' * pad)
            off += len(b) + pad
        tiles_out[tid] = ent
    with open(os.path.join(OUT, 'signs.bin'), 'wb') as f:
        for b in blobs:
            f.write(b)
    tri = {k: v['triangles'] for k, v in tiles_out.items()}
    sun_cfg = man['lighting']['sol']
    out = dict(
        built=time.strftime('%Y-%m-%d %H:%M'),
        frame=city['frame'],
        bin='signs.bin',
        format=dict(position='float32 x3, world', uv='uint16 x2 normalised, v from the top (flipY false)',
                    color='uint8 x4 sRGB albedo', light='uint8 x4: sun (cos x visibility), sky share, ground share, 0',
                    index='uint16 triangles', ranges='[byte offset, element count] in signs.bin'),
        scale=SIGN_SCALE,
        shading=dict(sun=sun_cfg['sun']['intensity'], sun_color=sun_cfg['sun']['color'], sky=sun_cfg['sky']['ground_irradiance_from_sky'],
                     ground=1.2, gain=1.38, note='radiance = albedo * (sun * sun_color * light.x + sky * light.y + ground * light.z) * gain, like the tiles\' lightmapped plaster (albedo_scale 1.38)'),
        tiles=tiles_out,
        totals=dict(triangles=sum(tri.values()), tiles=len(tiles_out), max_tile_triangles=max(tri.values()),
                    by_kind={c: sum(t['by_kind'].get(c, 0) for t in tiles_out.values()) for c in ('gata', 'nummer', 'butik')},
                    max_tile_street_and_numbers=max(t['by_kind'].get('gata', 0) + t['by_kind'].get('nummer', 0) for t in tiles_out.values()),
                    bytes=off, counts=dict(log)),
        signs=records, numbers=num_records, shops=shop_records, station=station_records,
        credits=[dict(title='Jost', author='Owen Earl (indestructible type*)', license='SIL Open Font License 1.1',
                      url='https://github.com/indestructible-type/Jost'),
                 dict(title='Libre Baskerville', author='The Libre Baskerville Project Authors (Impallari Type)', license='SIL Open Font License 1.1',
                      url='https://github.com/impallari/Libre-Baskerville'),
                 dict(title='Gatunamn, husnummer, butiker och kvarter', author='OpenStreetMap-bidragsgivare', license='ODbL 1.0',
                      url='https://www.openstreetmap.org/copyright')],
        missing_glyphs=''.join(sorted(miss)),
    )
    with open(os.path.join(OUT, 'signs.json'), 'w') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(OUT, 'manifest_key.json'), 'w') as f:
        json.dump({'signs': {'json': 'signs/signs.json', 'atlas': 'signs/glyphs.png', 'metrics': 'signs/glyphs.json', 'scale': SIGN_SCALE,
                             'credits': out['credits'][:2]}}, f, ensure_ascii=False)
    print(json.dumps(dict(log), ensure_ascii=False))
    print('tiles', len(tiles_out), 'triangles', sum(tri.values()), 'max per tile', max(tri.values()),
          max(tri, key=tri.get), 'bin', off, 'bytes', 'missing glyphs', repr(''.join(sorted(miss))), round(time.time() - t0, 1), 's')


if __name__ == '__main__':
    main()
