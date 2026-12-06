"""Junotäppan och Storkyrkoskolan as landmarks (tools/slice/junotappan.py has the sources and the yard's data).

Registered in blender/landmarks/landmarks.py REG:
  'junotappan'       the walls, railings, gate pillars, the retaining wall and the steps, the bed behind the parapet,
                     the playground's climbing tower, swings and sand pit, two picnic tables
  'junotappan-trad'  the trees (built whole, no tiers: their crowns are above 5 m, and they keep the full lightmap)
  'storkyrkoskolan'  the school in place of OSM way 442728133

The yard's pieces are built in absolute heights (metres above the quays, as terrain.json) and then moved down by the
lift the game's shader will add (terrain.js: a city mesh vertex rises by mix(ground, house, smoothstep(0.15, 3.5, y))),
so a wall stands on the street on one side and holds the terrace on the other, whatever the 1 m terrain grid does
between them. The school is built like every house: heights over its floor.
"""
import json
import math
import os
import random
import sys

import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
BL = os.path.dirname(HERE)
ROOT = os.path.dirname(BL)
import kit                                   # noqa: E402
from kit import K, Part, Wall, face, prism, box, lathe, roof, window, wall_holes  # noqa: E402

P = kit.P
YARD_JSON = os.path.join(BL, 'cache', 'junotappan.json')
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
_J = [None]
_T = [None]
UP = Vector((0, 0, 1))


def J():
    if _J[0] is None:
        _J[0] = json.load(open(YARD_JSON))
    return _J[0]


# ---------------------------------------------------------------- the game's lift, to build in absolute heights
def terrain():
    if _T[0] is None:
        meta = json.load(open(os.path.join(CITY, 'terrain.json')))
        q = np.fromfile(os.path.join(CITY, meta['bin']), '<u2').reshape(meta['h'], meta['w'], 2).astype(np.float32)
        q = q * meta['scale'] + meta['offset']
        _T[0] = (meta, q[..., 0], q[..., 1])
    return _T[0]


def _bil(a, x, z):
    meta = _T[0][0]
    fx = (x - meta['x0']) / meta['cell'] - 0.5
    fz = (z - meta['z0']) / meta['cell'] - 0.5
    i0 = int(min(max(math.floor(fx), 0), meta['w'] - 1))
    j0 = int(min(max(math.floor(fz), 0), meta['h'] - 1))
    i1, j1 = min(meta['w'] - 1, i0 + 1), min(meta['h'] - 1, j0 + 1)
    tx, tz = min(max(fx - i0, 0.0), 1.0), min(max(fz - j0, 0.0), 1.0)
    a0 = a[j0, i0] * (1 - tx) + a[j0, i1] * tx
    a1 = a[j1, i0] * (1 - tx) + a[j1, i1] * tx
    return float(a0 * (1 - tz) + a1 * tz)


def ground(x, z):
    """The ground under game (x, z), as the hero walks on it."""
    terrain()
    return _bil(_T[0][1], x, z)


def lift(x, z, y):
    terrain()
    r, g = _bil(_T[0][1], x, z), _bil(_T[0][2], x, z)
    t = min(max((y - 0.15) / (3.5 - 0.15), 0.0), 1.0)
    return r + (g - r) * t * t * (3 - 2 * t)


def to_relative(mb):
    """mb's vertices were placed at absolute heights (plan frame x, y north, z up): move each down by the lift the shader
    adds there, and set the height-above-ground attribute."""
    for i, v in enumerate(mb.v):
        v = Vector(v)
        x, z_game, za = v.x, -v.y, v.z
        y = za - ground(x, z_game)
        for _ in range(5):
            y = za - lift(x, z_game, y)
        mb.v[i] = Vector((v.x, v.y, y))
        mb.hag[i] = za - ground(x, z_game)


def pl(p):
    """Game (x, z) to plan (x, y)."""
    return (p[0], -p[1])


def seg_pieces(pts, step=1.0):
    """A polyline cut into pieces no longer than step: [(a, b)] in the game frame."""
    out = []
    for a, b in zip(pts, pts[1:]):
        a, b = np.array(a, float), np.array(b, float)
        L = float(np.linalg.norm(b - a))
        n = max(1, int(math.ceil(L / step)))
        for k in range(n):
            out.append((a + (b - a) * k / n, a + (b - a) * (k + 1) / n))
    return out


def quad(mb, pts, mat, want):
    face(mb, [Vector(p) for p in pts], mat, Vector(want))


def slab(mb, a, b, t, z0a, z1a, z0b, z1b, mat, caps=(True, True), top=True):
    """A wall piece from game a to b, t thick, its bottom and top at a and at b (absolute heights), centred on the line."""
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    L = float(np.linalg.norm(d))
    if L < 1e-4:
        return
    d /= L
    n = np.array([d[1], -d[0]]) * t / 2      # game frame normal
    A = [a + n, b + n, b - n, a - n]
    P3 = lambda q, z: Vector((q[0], -q[1], z))
    for s, (p0, p1) in ((1, (A[0], A[1])), (-1, (A[3], A[2]))):
        nn = Vector((n[0] * s, -n[1] * s, 0))
        quad(mb, [P3(p0, z0a), P3(p1, z0b), P3(p1, z1b), P3(p0, z1a)], mat, nn)
    if top:
        quad(mb, [P3(A[0], z1a), P3(A[1], z1b), P3(A[2], z1b), P3(A[3], z1a)], mat, (0, 0, 1))
    dd = Vector((d[0], -d[1], 0))
    if caps[0]:
        quad(mb, [P3(A[0], z0a), P3(A[3], z0a), P3(A[3], z1a), P3(A[0], z1a)], mat, -dd)
    if caps[1]:
        quad(mb, [P3(A[1], z0b), P3(A[2], z0b), P3(A[2], z1b), P3(A[1], z1b)], mat, dd)


def bar(mb, p, z0, z1, r, mat, n=4):
    """A vertical bar at game p, absolute z0 to z1."""
    lathe(mb, pl(p), [(r, z0), (r, z1)], n, mat, rot=math.pi / 4)


def rail_line(mb, pts, ztop, h, mat, bar_gap=0.13, post_gap=1.6):
    """A black iron railing along game pts: posts, bars, a top and a bottom rail; ztop(p) is the wall top under it."""
    for a, b in seg_pieces(pts, 1.0):
        za, zb = ztop(a), ztop(b)
        slab(mb, a, b, 0.05, za + h - 0.05, za + h, zb + h - 0.05, zb + h, mat, caps=(False, False))
        slab(mb, a, b, 0.04, za + 0.08, za + 0.12, zb + 0.08, zb + 0.12, mat, caps=(False, False))
        L = float(np.linalg.norm(b - a))
        k = max(1, int(L / bar_gap))
        for i in range(k):
            q = a + (b - a) * (i + 0.5) / k
            z = za + (zb - za) * (i + 0.5) / k
            bar(mb, q, z, z + h - 0.03, 0.012, mat)
    line = pts
    for q in [np.array(line[0], float)] + [np.array(p, float) for p in line[1:]]:
        z = ztop(q)
        bar(mb, q, z, z + h + 0.06, 0.035, mat)


# ---------------------------------------------------------------- the yard
def side_heights(a, b, yard_poly):
    """The ground 1.3 m out on the street side and the yard side of the piece a -> b (game frame)."""
    from shapely.geometry import Point
    m = (np.array(a) + np.array(b)) / 2
    d = np.array(b) - np.array(a)
    d /= max(np.linalg.norm(d), 1e-9)
    n = np.array([d[1], -d[0]])
    p1, p2 = m + n * 1.3, m - n * 1.3
    if yard_poly.contains(Point(*p1)):
        return ground(*p2), ground(*p1)
    return ground(*p1), ground(*p2)


def junotappan(low=False):
    from shapely.geometry import Polygon, LineString, Point
    D = J()
    yard = Polygon(D['yard'])
    mur = Part('lm_juno_mur', tint=(0.80, 0.56, 0.30), trim=(0.62, 0.58, 0.52))           # ochre, 399812649790766
    par = Part('lm_juno_parapet', tint=(0.69, 0.61, 0.52), trim=(0.60, 0.57, 0.52))       # 1266618147657852
    sten = Part('lm_juno_sten', tint=(0.60, 0.58, 0.55), trim=(0.66, 0.64, 0.60))
    bed = Part('lm_juno_rabatt', tint=(0.26, 0.21, 0.15))                                  # soil under the limes
    lek = Part('lm_juno_lek', tint=(0.84, 0.74, 0.55), door=(0.56, 0.40, 0.24), roof=(0.55, 0.16, 0.10),
               frame=(0.72, 0.13, 0.08), trim=(0.58, 0.44, 0.28))
    parts = [mur, par, sten, bed, lek]
    if low:
        return []
    for r in D['runs']:
        pts = r['pts']
        kind = r['kind']
        tops = []
        for a, b in seg_pieces(pts, 1.0):
            hs_a = side_heights(a, b, yard)
            gs = ground(*a), ground(*b)
            base_a, base_b = min(hs_a) - 0.5, min(hs_a) - 0.5
            if kind == 'plaster_wall':
                ta, tb = hs_a[0] + r['h'], hs_a[0] + r['h']
            elif kind == 'parapet':
                ta = tb = max(hs_a[0] + r['h'], hs_a[1] + 0.35)
            elif kind == 'rail_wall':
                ta = tb = max(hs_a[0] + r['h'], hs_a[1] + 0.25)
            else:
                ta = tb = min(hs_a) + 0.25
            tops.append((a, b, base_a, ta))
        # smooth the tops along the run (no steps between the 1 m pieces), 3-piece running mean
        tv = np.array([t[3] for t in tops])
        if len(tv) > 2:
            tv = np.convolve(np.pad(tv, 1, mode='edge'), np.ones(3) / 3, mode='valid')
        ends = [tv[0]] + [(tv[i] + tv[i + 1]) / 2 for i in range(len(tv) - 1)] + [tv[-1]]
        for i, (a, b, base, _) in enumerate(tops):
            za, zb = ends[i], ends[i + 1]
            caps = (i == 0, i == len(tops) - 1)
            if kind == 'plaster_wall':
                slab(mur.mb, a, b, r['t'], base, za - 0.1, base, zb - 0.1, K['plaster'], caps)
                slab(mur.mb, a, b, r['t'] + 0.04, base, base + 0.95, base, base + 0.95, K['plinth'], caps, top=False)
                slab(mur.mb, a, b, r['t'] + 0.1, za - 0.1, za, zb - 0.1, zb, K['trim'], caps)
            elif kind == 'parapet':
                slab(par.mb, a, b, r['t'], base, za - 0.08, base, zb - 0.08, K['plaster'], caps)
                slab(par.mb, a, b, r['t'] + 0.03, base, base + 0.85, base, base + 0.85, K['plinth'], caps, top=False)
                slab(par.mb, a, b, r['t'] + 0.12, za - 0.08, za, zb - 0.08, zb, K['stone'], caps)
            elif kind == 'rail_wall':
                slab(sten.mb, a, b, r['t'], base, za, base, zb, K['stone'], caps)
                slab(sten.mb, a, b, r['t'] + 0.08, za - 0.06, za + 0.02, zb - 0.06, zb + 0.02, K['trim'], caps)
        if kind == 'rail_wall':
            pieces = tops
            zt = {}

            def ztop(q, pieces=pieces, ends=ends):
                best, bz = 1e9, ends[0]
                for i, (a, b, _, _) in enumerate(pieces):
                    d = np.array(b) - np.array(a)
                    L2 = float(d @ d) or 1e-9
                    t = min(max(float((np.array(q) - np.array(a)) @ d) / L2, 0), 1)
                    dist = float(np.linalg.norm(np.array(a) + d * t - np.array(q)))
                    if dist < best:
                        best, bz = dist, ends[i] + (ends[i + 1] - ends[i]) * t
                return bz + 0.02
            rail_line(sten.mb, pts, ztop, r.get('rail', 1.0), K['metal'])
        if kind == 'iron_fence':
            for a, b in seg_pieces(pts, 1.0):
                g0 = min(ground(*a), ground(*b))
                slab(sten.mb, a, b, 0.22, g0 - 0.3, g0 + 0.25, g0 - 0.3, g0 + 0.25, K['stone'])
            rail_line(sten.mb, pts, lambda q: min(ground(*q), ground(*q)) + 0.25, r['h'] - 0.25, K['metal'], bar_gap=0.12)
    # gate pillars at the ends of each gap
    for gid, g in D['gates'].items():
        for r in D['runs']:
            for gx, gz, gw, k in r['gates']:
                if k != gid:
                    continue
                line = LineString(r['pts'])
                if line.distance(Point(gx, gz)) > gw / 2 + 0.3:
                    continue
                c = np.array([gx, gz])
                end = min((np.array(r['pts'][0]), np.array(r['pts'][-1])), key=lambda p: np.linalg.norm(p - c))
                if np.linalg.norm(end - c) > gw / 2 + 0.3:
                    continue
                hz = max(ground(*end), ground(*c)) + (2.0 if r['kind'] in ('rail_wall', 'iron_fence') else 1.7)
                if r['kind'] == 'plaster_wall':
                    hz = ground(*end) + r['h'] + 0.2
                kit.box(sten.mb, pl(end), (1, 0), None, 0.28, 0.28, min(ground(*end), ground(*c)) - 0.4, hz, K['stone'])
                kit.box(sten.mb, pl(end), (1, 0), None, 0.34, 0.34, hz, hz + 0.12, K['trim'])
    # the retaining wall between the playground and the terrace (steps left open), a railing on the terrace side
    rects = [Polygon(st['rect']) for st in D['stairs']]
    for ln in D['retaining']:
        L = LineString(ln)
        c = list(L.coords)
        a0, b0 = np.array(c[0]), np.array(c[1])
        y0, z0_ = np.array(c[-1]), np.array(c[-2])
        c[0] = tuple(a0 + (a0 - b0) / np.linalg.norm(a0 - b0) * 0.9)
        c[-1] = tuple(y0 + (y0 - z0_) / np.linalg.norm(y0 - z0_) * 0.9)
        L = LineString(c)
        for rc in rects:
            L = L.difference(rc.buffer(0.05))
        for g in (L.geoms if hasattr(L, 'geoms') else [L]):
            pts = [np.array(p) for p in g.coords]
            if len(pts) < 2:
                continue
            tops = []
            for a, b in seg_pieces(pts, 1.0):
                lo_, hi_ = min(ground(*a), ground(*b)), max(ground(*a), ground(*b))
                ha, hb = side_heights(a, b, Polygon(D['high']))
                hi = max(ha, hb, hi_)
                tops.append((a, b, min(ha, hb, lo_) - 0.4, hi + 0.15))
            # the wall's top is level with the terrace: no climbing where it runs into a house (the ground there
            # is the model's interpolation up the wall)
            cap = float(np.median([t[3] for t in tops])) + 0.2
            tops = [(a, b, base, min(top, cap)) for a, b, base, top in tops]
            for i, (a, b, base, top) in enumerate(tops):
                slab(sten.mb, a, b, 0.44, base, top, base, top, K['stone'], (i == 0, i == len(tops) - 1))
            rail_line(sten.mb, [tuple(p) for p in pts], lambda q, tops=tops: min(t[3] for t in tops if np.linalg.norm((np.array(t[0]) + np.array(t[1])) / 2 - q) < 1.2) if any(np.linalg.norm((np.array(t[0]) + np.array(t[1])) / 2 - q) < 1.2 for t in tops) else tops[0][3], 1.0, K['metal'])
    # the steps
    for st in D['stairs']:
        c, t, n = np.array(st['c']), np.array(st['t']), np.array(st['n'])
        L, w, k = st['length'], st['w'], st['count']
        foot, head = np.array(st['foot']), np.array(st['head'])
        h0 = ground(*(foot - n * 0.6))
        h1 = ground(*(head + n * 0.6))
        rise = (h1 - h0) / k
        for i in range(k):
            v0, v1 = -L / 2 + L * i / k, L / 2
            ztop = h0 + rise * (i + 1)
            q0, q1 = c + n * v0, c + n * v1
            kit.box(sten.mb, pl((q0 + q1) / 2), pl(t) if False else (t[0], -t[1]), None, w / 2, (v1 - v0) / 2, h0 - 0.5, ztop, K['stone'])
        # the cheeks, a little above the flight
        for s in (-1, 1):
            a = c + t * s * (w / 2 + 0.12) - n * L / 2
            b = c + t * s * (w / 2 + 0.12) + n * (L / 2 + 0.2)
            for pa, pb in seg_pieces([tuple(a), tuple(b)], 0.9):
                va = float((pa - c) @ n) / L + 0.5
                vb = float((pb - c) @ n) / L + 0.5
                za = max(h0 + (h1 - h0) * min(max(va, 0), 1), ground(*pa)) + 0.35
                zb = max(h0 + (h1 - h0) * min(max(vb, 0), 1), ground(*pb)) + 0.35
                slab(sten.mb, pa, pb, 0.24, h0 - 0.5, za, h0 - 0.5, zb, K['stone'])
    # the bed behind the parapet: soil at the terrace's level, a granite edge on the yard side
    bp = Polygon(D['bed'])
    _soil(bed.mb, bp, yard)
    # the playground
    for it in D['play_items']:
        _play(lek.mb, it)
    # picnic tables on the terrace by the school (Storkyrkoskolan 2012.jpg shows them; places GUESSED)
    for (x, z), ang in (((86.5, 177.0), 40.0), ((91.0, 181.5), 40.0)):
        _table(lek.mb, np.array([x, z]), math.radians(ang))
    for p in parts:
        to_relative(p.mb)
    return parts


def _soil(mb, bp, yard):
    """The bed as a triangulated surface 6 cm over the terrace's ground (sampled 1.4 m further in, past the wall's ramp)."""
    import shapely
    from shapely.geometry import Point
    tri = shapely.delaunay_triangles(shapely.segmentize(bp, 0.9), tolerance=0.0)
    inner = bp.exterior
    for g in tri.geoms:
        if not bp.buffer(0.01).contains(g.centroid):
            continue
        pts = list(g.exterior.coords)[:3]
        out = []
        for x, z in pts:
            h = max(ground(x, z), ground(*_inward(bp, yard, (x, z), 1.6))) + 0.06
            out.append(Vector((x, -z, h)))
        face(mb, out, K['plaster'], UP)
    # the edge: a low granite kerb along the bed's yard side
    yard_side = bp.exterior.intersection(yard.buffer(-0.5))
    for g in (yard_side.geoms if hasattr(yard_side, 'geoms') else [yard_side]):
        if g.geom_type != 'LineString' or g.length < 0.5:
            continue
        for a, b in seg_pieces(list(g.coords), 1.0):
            za, zb = ground(*_inward(bp, yard, a, 1.6)), ground(*_inward(bp, yard, b, 1.6))
            slab(mb, a, b, 0.12, za - 0.2, za + 0.12, zb - 0.2, zb + 0.12, K['trim'])


def _inward(bp, yard, p, d):
    """p moved d into the yard, away from the bed."""
    from shapely.geometry import Point
    c = np.array(yard.centroid.coords[0])
    q = np.array(p, float)
    v = c - q
    v /= max(np.linalg.norm(v), 1e-9)
    return tuple(q + v * d)


def _table(mb, c, ang):
    ax = np.array([math.cos(ang), math.sin(ang)])
    ay = np.array([-ax[1], ax[0]])
    g = ground(*c)
    A = (ax[0], -ax[1])
    kit.box(mb, pl(c), A, None, 0.9, 0.38, g + 0.70, g + 0.76, K['benchwood'])
    for s in (-1, 1):
        q = c + ay * s * 0.65
        kit.box(mb, pl(q), A, None, 0.9, 0.15, g + 0.42, g + 0.46, K['benchwood'])
        for e in (-1, 1):
            p = c + ax * e * 0.7 + ay * s * 0.35
            bar(mb, p, g, g + 0.72, 0.035, K['benchwood'])


def _play(mb, it):
    c = np.array(it['xz'])
    ax = np.array(it['axis'])
    ay = np.array([-ax[1], ax[0]])
    g = ground(*c)
    A = (ax[0], -ax[1])
    if it['kind'] == 'klattertorn':
        # a wooden tower 2 x 2 m with a platform at 1.2 m and a red pyramid roof (4724553494240116, 476410070243810)
        for su in (-1, 1):
            for sv in (-1, 1):
                bar(mb, c + ax * su * 0.95 + ay * sv * 0.95, g - 0.2, g + 3.0, 0.07, K['door'])
        kit.box(mb, pl(c), A, None, 1.0, 1.0, g + 1.12, g + 1.22, K['door'])
        for su in (-1, 1):                                   # side boards
            kit.box(mb, pl(c + ay * su * 0.97), A, None, 0.95, 0.03, g + 1.22, g + 1.95, K['door'])
        kit.box(mb, pl(c - ax * 0.97), A, None, 0.03, 0.95, g + 1.22, g + 1.95, K['door'])
        roof(mb, pl(c), A, 1.0, 1.0, g + 3.0, 1.0, K['roofmetal'], 'pyramid', over=0.2)
        # the slide off the open side, and a ladder
        s0 = c + ax * 1.0
        s1 = c + ax * 3.6
        for sv in (-1, 1):
            slab(mb, s0 + ay * sv * 0.27, s1 + ay * sv * 0.27, 0.04, g + 1.1, g + 1.35, g + 0.25, g + 0.5, K['metal'])
        slab(mb, s0, s1, 0.5, g + 1.1, g + 1.16, g + 0.25, g + 0.31, K['frame'])
        l0 = c - ay * 1.0
        for sv in (-1, 1):
            bar(mb, l0 - ay * 0.6 + ax * sv * 0.25, g, g + 1.25, 0.03, K['door'])
        for k in range(4):
            q = l0 - ay * 0.6
            slab(mb, q - ax * 0.25, q + ax * 0.25, 0.04, g + 0.3 * (k + 1) - 0.03, g + 0.3 * (k + 1), g + 0.3 * (k + 1) - 0.03, g + 0.3 * (k + 1), K['door'])
    elif it['kind'] == 'gunga':
        # a red swing frame, two seats (4724553494240116)
        for s in (-1, 1):
            e = c + ax * s * 1.7
            for t in (-1, 1):
                slab(mb, e + ay * t * 0.9, e, 0.07, g - 0.1, g + 0.0, g + 2.25, g + 2.35, K['frame'], top=True)
        slab(mb, c - ax * 1.75, c + ax * 1.75, 0.09, g + 2.25, g + 2.36, g + 2.25, g + 2.36, K['frame'])
        for s in (-0.8, 0.8):
            q = c + ax * s
            for t in (-0.2, 0.2):
                bar(mb, q + ax * t, g + 0.45, g + 2.25, 0.01, K['metal'])
            kit.box(mb, pl(q), A, None, 0.22, 0.1, g + 0.42, g + 0.47, K['metal'])
    elif it['kind'] == 'sandlada':
        for s in (-1, 1):
            slab(mb, c + ax * s * 1.5 - ay * 1.5, c + ax * s * 1.5 + ay * 1.5, 0.12, g - 0.1, g + 0.3, g - 0.1, g + 0.3, K['benchwood'])
            slab(mb, c + ay * s * 1.5 - ax * 1.5, c + ay * s * 1.5 + ax * 1.5, 0.12, g - 0.1, g + 0.3, g - 0.1, g + 0.3, K['benchwood'])
        kit.box(mb, pl(c), A, None, 1.44, 1.44, g - 0.1, g + 0.18, K['plaster'])


# ---------------------------------------------------------------- the trees
def junotappan_trad(low=False):
    """Limes and horse chestnuts: a trunk with four limbs and a crown of overlapping lumps (flat shaded leaves would
    take a material the game does not have; the lumps take the light like a crown does in the bake)."""
    if low:
        return []
    D = J()
    lind = Part('lm_juno_lind', tint=(0.38, 0.50, 0.21), door=(0.43, 0.40, 0.35))      # lime: grey bark
    kast = Part('lm_juno_kastanj', tint=(0.33, 0.46, 0.19), door=(0.40, 0.35, 0.30))
    for k, tr in enumerate(D['trees']):
        part = kast if tr['kind'] == 'kastanj' else lind
        _tree(part.mb, np.array(tr['xz']), tr['h'], tr['crown'], tr['kind'], seed=k * 7 + 3)
    for p in (lind, kast):
        to_relative(p.mb)
    return [lind, kast]


def _crown_mass(mb, centre, radii, mat, seed, subdiv=3):
    """One mass of the crown: an icosphere scaled to radii and pushed in and out by smooth noise (one surface, no
    faces inside another lump, so the bake shades it like a crown: lit on top, darker under)."""
    import bmesh
    from mathutils import noise
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    off = Vector((seed * 3.7, seed * 1.3, seed * 2.1))
    pos = {}
    for v in bm.verts:
        d = v.co.normalized()
        k = 1.0 + 0.22 * noise.noise(d * 1.6 + off) + 0.08 * noise.noise(d * 4.5 + off)
        pos[v.index] = Vector((centre[0] + d.x * radii[0] * k, centre[1] + d.y * radii[1] * k, centre[2] + d.z * radii[2] * k))
    for f in bm.faces:
        pts = [pos[v.index] for v in f.verts]
        c = sum(pts, Vector()) / len(pts)
        face(mb, pts, mat, c - Vector(centre))
    bm.free()


def _tree(mb, c, h, crown, kind, seed):
    import landmarks as LMm
    rng = random.Random(seed)
    g = ground(*c)
    trunk_r = 0.30 if kind == 'lind' else 0.36
    fork = g + (3.4 if kind == 'lind' else 2.8)
    x, y = c[0], -c[1]
    lathe(mb, (x, y), [(trunk_r * 1.3, g - 0.3), (trunk_r * 1.1, g + 0.4), (trunk_r, g + 1.5), (trunk_r * 0.85, fork)], 8, K['door'], cap_top=False)
    top = Vector((x, y, fork))
    rx = crown * (1.0 if kind == 'lind' else 1.15)
    rz = (h - (fork - g)) * 0.5
    cz = fork + rz * 0.95
    # limbs into the crown
    for i in range(4):
        a = 2 * math.pi * (i + rng.random() * 0.5) / 4
        tip = Vector((x + math.cos(a) * rx * 0.6, y + math.sin(a) * rx * 0.6, cz - rz * 0.25 + rng.uniform(0, 1.2)))
        LMm._limb(mb, top, tip, trunk_r * 0.42, K['door'], n=5)
    # the crown: a main mass and three to four smaller ones round it, overlapping
    _crown_mass(mb, (x, y, cz), (rx * 0.85, rx * 0.85, rz * 0.85), K['plaster'], seed)
    n = 4 if kind == 'lind' else 3
    for i in range(n):
        a = 2 * math.pi * (i + rng.random() * 0.6) / n
        d = rx * rng.uniform(0.35, 0.5)
        zc = cz + rng.uniform(-0.35, 0.45) * rz
        r = rx * rng.uniform(0.55, 0.7)
        _crown_mass(mb, (x + math.cos(a) * d, y + math.sin(a) * d, zc), (r, r, r * rng.uniform(0.75, 0.95)), K['plaster'], seed + i + 1, subdiv=2)


# ---------------------------------------------------------------- the school
SCHOOL = 442728133
CREAM = (0.93, 0.89, 0.80)        # Storkyrkoskolan.JPG (I99pema 2014): the white block, warm in the sun
YELLOW = (0.89, 0.75, 0.44)       # Storkyrkoskolan 2012.jpg (Ellgaard): the yellow part and its tower
GREEN = (0.33, 0.42, 0.33)        # the white block's window frames
REDBROWN = (0.45, 0.20, 0.14)     # the yellow part's window frames


def storkyrkoskolan(low=False):
    """Storkyrkoskolan's main building (Ärland Noreen, 1931): the white block on the Junotäppan side, four storeys and a
    loggia of white columns under a flat hipped roof, and the yellow part towards Tyska Stallplan with the entrance and
    the clock tower. The split between them (13 m from the north-west end), the floor heights and the tower's size are
    read off the three photos named in tools/slice/junotappan.py, not measured. The door is the interior's (city.json)."""
    import landmarks as LMm
    from shapely.geometry import Polygon, LineString
    from shapely.ops import split as _split
    ring = [tuple(p) for p in LMm.OUTL[SCHOOL]['poly'][:-1]]
    fp = Polygon(ring)
    if not fp.is_valid:
        fp = fp.buffer(0)
    # the long axis: the north-east side (towards the court), from the edge nearest the church to the tower's corner
    pts = [Vector(p) for p in ring]
    D_ = max(pts, key=lambda p: p.x - p.y)           # the east corner (plan: x east, y north): the tower's corner
    A_ = min(pts, key=lambda p: p.x - p.y * 0.2)      # the west corner
    ax = (D_ - A_).normalized()
    # split perpendicular to the axis, 13 m from the west end's furthest point back along the axis
    proj = [(p - A_).dot(ax) for p in pts]
    v0 = min(proj)
    cut_v = v0 + 13.0
    n = Vector((-ax.y, ax.x))
    cp = A_ + ax * (cut_v - (0))
    cut = LineString([tuple(cp - n * 60), tuple(cp + n * 60)])
    pcs = list(_split(fp, cut).geoms)
    white = max([g for g in pcs if (Vector(g.centroid.coords[0]) - A_).dot(ax) < cut_v], key=lambda g: g.area)
    yellow = max([g for g in pcs if (Vector(g.centroid.coords[0]) - A_).dot(ax) >= cut_v], key=lambda g: g.area)
    wp = Part('lm_skolan_vit', tint=CREAM, trim=(0.96, 0.94, 0.88), base=(0.82, 0.79, 0.72), roof=(0.10, 0.10, 0.10),
              frame=GREEN, door=(0.30, 0.22, 0.14))
    yp = Part('lm_skolan_gul', tint=YELLOW, trim=(0.93, 0.88, 0.74), base=(0.78, 0.66, 0.42), roof=(0.10, 0.10, 0.10),
              frame=REDBROWN, door=(0.30, 0.22, 0.14))
    own = {SCHOOL}
    EAVE_W, LOG = 15.0, 18.3
    EAVE_Y = 13.4
    TOP_T = 21.2
    wr = kit.ring_ccw(LMm.ring_of(white))
    yr = kit.ring_ccw(LMm.ring_of(yellow))
    if low:
        prism(wp.mb, wr, 0.0, LOG, K['plaster'])
        c, a2, hl, hw = kit.rect_of(wr)
        roof(wp.mb, c, a2, hl, hw, LOG, 1.0, K['roofmetal'], 'hip', over=0.5)
        prism(yp.mb, yr, 0.0, EAVE_Y, K['plaster'])
        return [wp, yp]
    # the interior's door on the yellow part's south-east side
    import level_slice as _LS   # noqa: F401
    CJ = json.load(open(os.path.join(CITY, 'city.json')))
    doors = [it for it in CJ['interiors'] if it.get('house') == SCHOOL]
    door_pts = [[pl(it['door'][0]), pl(it['door'][1]), it.get('door_h', 2.4)] for it in doors]
    cutline = cut.intersection(fp.buffer(0.01))

    def on_cut(a, b):
        m = Vector(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2))
        return cutline.distance(_Pt(m.x, m.y)) < 0.05

    from shapely.geometry import Point as _Pt

    def facade(part, rng_, z0, z1, rows, w_win, period, plinth=0.6):
        mb = part.mb
        for i in range(len(rng_)):
            a, b = rng_[i], rng_[(i + 1) % len(rng_)]
            w = Wall(a, b)
            if w.L < 0.3:
                continue
            holes = []
            shared = on_cut(a, b)
            party = LMm.party(a, b, own)
            if not party and not shared and w.L > 2.0:
                nax = max(1, int(round((w.L - 1.2) / period)))
                axes = kit.axes_even(w.L, nax, min(1.6, w.L / 2))
                # the door: its span on this wall
                dspans = []
                for da, db, dh in door_pts:
                    ua, dda = P.project(w.F, da)
                    ub, ddb = P.project(w.F, db)
                    if abs(dda) < 0.6 and abs(ddb) < 0.6 and -0.1 < min(ua, ub) and max(ua, ub) < w.L + 0.1:
                        dspans.append((min(ua, ub), max(ua, ub), dh))
                for zz, hh in rows:
                    if zz + hh > z1 - 0.2 or zz < z0:
                        continue
                    for uc in axes:
                        if zz < 3.0 and any(u0 - 0.9 < uc < u1 + 0.9 for u0, u1, _ in dspans):
                            continue
                        holes.append(window(mb, w, uc, w_win, zz, hh, depth=0.25, surround=None, sill=True, wall_mat=K['plaster']))
                for u0, u1, dh in dspans:
                    if z0 < 0.5:
                        holes.append(P.rect(u0, 0.0, u1, dh))
                        P.fbox(mb, w.F, u0 - 0.35, u1 + 0.35, dh, dh + 0.5, 0.0, 0.12, K['trim'])     # the lintel
                        P.fbox(mb, w.F, u0 - 0.35, u0 - 0.05, 0.0, dh, 0.0, 0.1, K['trim'])
                        P.fbox(mb, w.F, u1 + 0.05, u1 + 0.35, 0.0, dh, 0.0, 0.1, K['trim'])
            # The split between the white and the yellow part is inside the house: its wall shows only where the
            # white block rises over the yellow roof. Built from the ground (2026-11-21 to 22) it stood across
            # Storkyrkoskolan's classroom, 8 m in from the radio: the room seemed to end there, the opening to the
            # cloakroom was behind it, she walked through it (not in the nav) and the camera could not follow her
            # (Kim: "det är svårt att komma ut ur radiorummet").
            zw = max(z0, EAVE_Y + 0.4) if shared else z0
            if zw >= z1:
                continue
            wall_holes(mb, w, 0.0, w.L, zw, z1, [h for h in holes if min(z for _, z in h) < z1 and max(z for _, z in h) > zw], K['plaster'])
            if not party and not shared and z0 < 0.5:
                P.fbox(mb, w.F, 0.0, w.L, 0.0, plinth, 0.0, 0.06, K['rustic'])
    # the white block: ground floor 4.2 m, three floors of 3.6 m, the loggia storey
    rows_w = [(1.0, 2.3), (5.0, 2.2), (8.6, 2.2), (12.2, 2.2)]
    facade(wp, wr, 0.0, EAVE_W, rows_w, 1.35, 2.55)
    kit.band(wp.mb, wr, EAVE_W - 0.05, EAVE_W + 0.25, 0.25, K['trim'])
    # rosettes between the window rows on the long yard side (Storkyrkoskolan.JPG)
    inner = kit.offset_ring(wr, -1.5)
    facade(wp, inner, EAVE_W + 0.25, LOG - 0.3, [(EAVE_W + 0.9, 1.7)], 1.1, 2.55, plinth=0.0)
    kit.tri_fan_poly(wp.mb, [wr, inner[::-1]], EAVE_W + 0.25, K['trim'])
    # the columns along every side that is not against a neighbour
    for i in range(len(wr)):
        a, b = wr[i], wr[(i + 1) % len(wr)]
        w = Wall(a, b)
        if w.L < 2.0 or LMm.party(a, b, own):
            continue
        k = max(1, int(round(w.L / 2.55)))
        for j in range(k + 1):
            u = 0.35 + (w.L - 0.7) * j / k
            q = w.p(u, 0.0, -0.3)
            kit.column(wp.mb, (q.x, q.y), 0.17, EAVE_W + 0.25, LOG - 0.25, K['trim'], n=10)
    big = kit.offset_ring(wr, 0.45)
    prism(wp.mb, big, LOG - 0.3, LOG, K['trim'])
    c, a2, hl, hw = kit.rect_of(big)
    roof(wp.mb, c, a2, hl, hw, LOG, 1.1, K['roofmetal'], 'hip', over=0.1)
    # the yellow part: ground floor with the door, three storeys, a flat roof with a railing
    rows_y = [(1.1, 2.2), (5.0, 2.0), (8.6, 2.0), (11.6, 1.4)]
    facade(yp, yr, 0.0, EAVE_Y, rows_y, 1.25, 2.4)
    kit.band(yp.mb, yr, 4.0, 4.25, 0.12, K['trim'])
    kit.cornice(yp.mb, yr, EAVE_Y, K['trim'], scale=0.6)
    kit.tri_fan_poly(yp.mb, [yr], EAVE_Y + 0.4, K['roofmetal'])
    for i in range(len(yr)):
        a, b = yr[i], yr[(i + 1) % len(yr)]
        w = Wall(a, b)
        if w.L < 1.0 or LMm.party(a, b, own) or on_cut(a, b):
            continue
        P.fbox(yp.mb, w.F, 0.3, w.L - 0.3, EAVE_Y + 1.35, EAVE_Y + 1.4, -0.4, -0.35, K['metal'])
        for u in np.arange(0.3, w.L - 0.2, 1.4):
            P.fbox(yp.mb, w.F, u - 0.02, u + 0.02, EAVE_Y + 0.4, EAVE_Y + 1.4, -0.4, -0.36, K['metal'])
    # the clock tower at the east corner: 4.6 m square, the yellow walls carried up to 19.6 m, a dial on its two outer
    # faces, a cornice and a flat top (Storkyrkoskolan 2012.jpg, Gamla stans tak sept 2012.jpg)
    Dv = D_
    e1 = -ax
    e2 = Vector((ax.y, -ax.x))
    # e2 points into the footprint
    if not fp.contains(_Pt(*(Dv + e1 * 2.3 + e2 * 2.3))):
        e2 = -e2
    tw = [Dv + e1 * 0.0 + e2 * 0.0, Dv + e1 * 4.6, Dv + e1 * 4.6 + e2 * 4.6, Dv + e2 * 4.6]
    tr = kit.ring_ccw([(p.x, p.y) for p in tw])
    for i in range(4):
        a, b = tr[i], tr[(i + 1) % 4]
        w = Wall(a, b)
        holes = []
        outer = not fp.buffer(-0.3).contains(_Pt(*(w.p(w.L / 2, 0, 0.6).xy)))
        if outer:
            holes.append(window(yp.mb, w, w.L / 2, 0.9, EAVE_Y + 1.0, 1.4, depth=0.2, wall_mat=K['plaster']))
        wall_holes(yp.mb, w, 0.0, w.L, EAVE_Y + 0.4, 19.6, holes, K['plaster'])
        if outer:
            q = w.p(w.L / 2, 17.8, 0.06)
            ctr = (q.x, q.y)
            nrm = w.F.n
            # the dial as a 16-gon facing out, and two hands
            pts_d = [q + w.F.t * 1.05 * math.cos(2 * math.pi * k / 16) + UP * 1.05 * math.sin(2 * math.pi * k / 16) for k in range(16)]
            face(yp.mb, pts_d, K['trim'], nrm)
            for ang, ln in ((math.radians(60), 0.75), (math.radians(150), 0.55)):
                d = w.F.t * math.cos(ang) + UP * math.sin(ang)
                s = w.F.t * -math.sin(ang) * 0.035 + UP * math.cos(ang) * 0.035
                q2 = q + nrm * 0.02
                face(yp.mb, [q2 - s, q2 + s, q2 + s + d * ln, q2 - s + d * ln], K['metal'], nrm)
    kit.cornice(yp.mb, tr, 19.6, K['trim'], scale=0.7)
    prism(yp.mb, kit.offset_ring(tr, -0.2), 20.3, TOP_T - 0.2, K['plaster'])
    kit.tri_fan_poly(yp.mb, [kit.offset_ring(tr, 0.15)], TOP_T - 0.2, K['trim'])
    return [wp, yp]
