"""Munkbroleden, Centralbron's viaduct beside the underground station, Kornhamnstorg's quay and Slussen as they are
in 2026 (docs/munkbroleden-slussen.md). Built from blender/cache/munkbro_slussen.json (tools/slice/munkbro_slussen.py),
one landmark per tile so the tiles stream as before: 'ms_<tile>' (everything but the trees) and 'mst_<tile>' (the
trees, built whole like Junotäppan's).

Everything is placed in absolute heights (metres over the low quays) and moved down by the shader's lift at the end
(junotappan.to_relative), so the ground must lie under it: tools/terrain/build_terrain.py apply_munkbro shapes the
viaduct's embankment and Slussen's levels, and the tiles leave the ground out where this lays its own (ground_cut).

What is evidenced and what is estimated stands in the data ('src' per item) and in the document. No file with a
picture is used: the lamps, the benches and the bridge are drawn from the kit's boxes and lathes.
"""
import json
import math
import os
import random

import numpy as np
from mathutils import Vector
from shapely.geometry import LineString, Point, Polygon, box as sbox
from shapely.ops import triangulate

import kit
from kit import K, Part, face, box, lathe, cylinder, sphere
import junotappan as JU
import arkad as AR

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
MS_JSON = os.path.join(ROOT, 'blender', 'cache', 'munkbro_slussen.json')
PLAN = os.path.join(ROOT, 'blender', 'cache', 'city_plan.json')
_D = [None]
_TILES = [None]

ASPHALT = (0.21, 0.21, 0.22)
GRANITE = (0.70, 0.68, 0.64)        # Slussen's light paving and steps (Mapillary 2026-04-22)
CONCRETE = (0.60, 0.59, 0.56)
BALLAST = (0.34, 0.31, 0.28)
STEEL = (0.50, 0.52, 0.53)          # galvanised railings
HOARD = (0.13, 0.30, 0.58)          # the works' blue hoarding at Mälartorget (Mapillary 2024-07-16)
WOOD = (0.50, 0.39, 0.27)           # Vattentorget's decking, weathered (Mapillary 2024-07-16)
LEAF = (0.36, 0.48, 0.20)
CYCLE_RED = (0.50, 0.22, 0.17)     # the cycle track's red asphalt, worn (Mapillary 2024-08-06, Kornhamnstorg)
BARK = (0.40, 0.37, 0.33)
UPV = Vector((0, 0, 1))


def D():
    if _D[0] is None:
        _D[0] = json.load(open(MS_JSON))
    return _D[0]


def exists():
    return os.path.exists(MS_JSON)


def tiles():
    """The island's tiles this touches: {id: (x0, z0, x1, z1)}."""
    if _TILES[0] is None:
        P = json.load(open(PLAN))
        T = {t['id']: (t['x0'], t['z0'], t['x1'], t['z1']) for t in P['tiles']}
        d = D()
        pts = []
        for s in d['surfaces']:
            pts += s['ring']
        for m in d['marks']:
            pts += m.get('pts') or [m['at']]
        for w in d['walls'] + d['rails']:
            pts += w['pts']
        pts += [p['at'] for p in d['points']]
        pts += d['viaduct']['ring'] + d['slussen']['region'] + d['slussen']['bridge']['ring']
        ids = {'t%d_%d' % (math.floor(p[0] / 64), math.floor(p[1] / 64)) for p in pts}
        _TILES[0] = {i: T[i] for i in sorted(ids) if i in T}
    return _TILES[0]


def home(p):
    """The tile a piece at game p is built in: the one it lies in, else the nearest of this landmark's tiles."""
    best, bd = None, 1e18
    for i, (x0, z0, x1, z1) in tiles().items():
        dx = max(x0 - p[0], 0, p[0] - x1 + 1e-6)
        dz = max(z0 - p[1], 0, p[1] - z1 + 1e-6)
        d = dx * dx + dz * dz
        if d < bd:
            best, bd = i, d
    return best


def V3(p, z):
    return Vector((p[0], -p[1], z))


def G(p):
    return JU.ground(p[0], p[1])


# ---------------------------------------------------------------- primitives
def surface(mb, poly, mat, tid, lift=0.03, h=None, cell=3.0, want=UPV):
    """A polygon (game frame) as faces on the ground (h None) or at an absolute height (h a number or a function
    of the point), cut into cells so it follows the ground; only the part in tile tid."""
    x0, z0, x1, z1 = tiles()[tid]
    part = poly.intersection(sbox(x0, z0, x1, z1))
    if part.is_empty:
        return
    hf = (lambda p: G(p) + lift) if h is None else (h if callable(h) else (lambda p: h))
    bx0, bz0, bx1, bz1 = part.bounds
    for i in range(int(math.floor(bx0 / cell)), int(math.floor(bx1 / cell)) + 1):
        for j in range(int(math.floor(bz0 / cell)), int(math.floor(bz1 / cell)) + 1):
            c = part.intersection(sbox(i * cell, j * cell, (i + 1) * cell, (j + 1) * cell))
            for g in (c.geoms if hasattr(c, 'geoms') else [c]):
                if g.geom_type != 'Polygon' or g.area < 0.005:
                    continue
                if len(g.interiors) == 0 and g.convex_hull.area - g.area < 1e-4:
                    ring = list(g.exterior.coords)[:-1]
                    face(mb, [V3(p, hf(p)) for p in ring], mat, want)
                    continue
                for t in triangulate(g):
                    if g.contains(t.representative_point()):
                        ring = list(t.exterior.coords)[:-1]
                        face(mb, [V3(p, hf(p)) for p in ring], mat, want)


def pieces(pts, step, tid):
    """A polyline's pieces no longer than step whose middle lies in tile tid."""
    out = []
    for a, b in JU.seg_pieces(pts, step):
        if home(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) == tid:
            out.append((a, b))
    return out


def strip(mb, a, b, w, mat, hf, lift=0.0):
    """A flat band from game a to b, w wide, at hf(point) + lift."""
    d = b - a
    L = float(np.linalg.norm(d))
    if L < 1e-4:
        return
    n = np.array([d[1], -d[0]]) / L * w / 2
    q = [a + n, b + n, b - n, a - n]
    face(mb, [V3(p, hf(p) + lift) for p in q], mat, UPV)


def dashes(mb, pts, w, dash, gap, mat, hf, tid, lift=0.045):
    ln = LineString(pts)
    s = 0.0
    while s < ln.length - 0.3:
        e = min(ln.length, s + dash)
        n = max(1, int(math.ceil((e - s) / 1.5)))
        for k in range(n):
            a = np.array(ln.interpolate(s + (e - s) * k / n).coords[0])
            b = np.array(ln.interpolate(s + (e - s) * (k + 1) / n).coords[0])
            if home((a + b) / 2) == tid:
                strip(mb, a, b, w, mat, hf, lift)
        s += dash + gap


def wall(mb, pts, t, h, mat, tid, down=0.25, top=None, step=2.0):
    """A wall along game pts: from down under the ground to h over it, or to the absolute top(point)."""
    for a, b in pieces(pts, step, tid):
        ga, gb = G(a), G(b)
        za, zb = (top(a), top(b)) if top else (ga + h, gb + h)
        JU.slab(mb, a, b, t, ga - down, za, gb - down, zb, mat)


def railing(mb, pts, base, h, mat, tid, hf=None, post=2.0):
    """A steel railing: posts, a top rail and two rails under it; base over the ground (or over hf)."""
    hf = hf or G
    for a, b in pieces(pts, post, tid):
        za, zb = hf(a) + base, hf(b) + base
        JU.slab(mb, a, b, 0.05, za + h - 0.06, za + h, zb + h - 0.06, zb + h, mat, caps=(False, False))
        for f in (0.33, 0.66):
            JU.slab(mb, a, b, 0.03, za + h * f, za + h * f + 0.03, zb + h * f, zb + h * f + 0.03, mat, caps=(False, False), top=True)
        box(mb, JU.pl(a), (1, 0), None, 0.03, 0.03, za - 0.02, za + h, mat)


def pole(mb, p, z0, z1, r, mat, n=6):
    lathe(mb, JU.pl(p), [(r * 1.5, z0), (r, z0 + 0.5), (r * 0.8, z1)], n, mat)


# ---------------------------------------------------------------- street furniture
def lantern(parts, p):
    """Stockholm's old style post lantern (Commons 2026-10-03, Mälartorget): a dark post and a glazed head."""
    g = G(p)
    mb = parts['mork'].mb
    lathe(mb, JU.pl(p), [(0.13, g - 0.1), (0.11, g + 0.5), (0.055, g + 0.9), (0.05, g + 3.5), (0.09, g + 3.6)], 8, K['metal'])
    lathe(parts['lampa'].mb, JU.pl(p), [(0.11, g + 3.6), (0.2, g + 4.05)], 6, K['lampglass'], cap_top=False)
    lathe(mb, JU.pl(p), [(0.24, g + 4.05), (0.05, g + 4.3), (0.02, g + 4.45)], 6, K['metal'])


def mast(parts, p, h=9.0, heads=2):
    """A tall mast with spotlights (Slussen, Mapillary 2026-04-22)."""
    g = G(p)
    pole(parts['stal'].mb, p, g - 0.1, g + h, 0.09, K['frame'])
    for k in range(heads):
        a = k * math.pi + 0.6
        c = (p[0] + math.cos(a) * 0.28, -(p[1] + math.sin(a) * 0.28))
        cylinder(parts['lampa'].mb, c, 0.11, g + h - 0.9 - 0.5 * k, g + h - 0.6 - 0.5 * k, K['lampglass'], n=8, top=True, bottom=True)


def hung_lamp(parts, it, tid):
    """A lamp hung on a wire across the street between two masts (Munkbroleden, Mapillary 2021-06-04)."""
    a = np.array(it['a'])
    b = np.array(it['b'] if it['b'] else it['far'])
    H = 8.2
    ga, gb = G(a), G(b)
    top = max(ga, gb) + H
    if home(a) == tid:
        pole(parts['stal'].mb, a, ga - 0.1, top + 0.2, 0.08, K['frame'])
    if it['b'] and home(b) == tid:
        pole(parts['stal'].mb, b, gb - 0.1, top + 0.2, 0.08, K['frame'])
    for p, q in pieces([tuple(a), tuple(b)], 4.0, tid):
        JU.slab(parts['mork'].mb, p, q, 0.025, top - 0.02, top + 0.005, top - 0.02, top + 0.005, K['metal'], caps=(False, False))
    m = (a + b) / 2
    if home(m) == tid:
        cylinder(parts['mork'].mb, JU.pl(m), 0.03, top - 0.5, top, K['metal'], n=6)
        lathe(parts['lampa'].mb, JU.pl(m), [(0.06, top - 0.5), (0.3, top - 0.62), (0.26, top - 0.8)], 10, K['lampglass'], cap_top=False, cap_bottom=True)


def bench(parts, it, length=1.8, long=False):
    p = np.array(it['at'])
    f = np.array(it.get('face') or (0, 1), float)
    f /= max(np.linalg.norm(f), 1e-9)
    t = np.array([f[1], -f[0]])
    g = G(p)
    mb = parts['tra'].mb
    hl = (it.get('len', 12.0) if long else length) / 2
    depth = 0.9 if long else 0.24
    box(mb, JU.pl(p), JU.pl(t), None, hl, depth, g + 0.38, g + 0.46, K['benchwood'], True, True)
    if not long:
        back = p - f * 0.26
        box(mb, JU.pl(back), JU.pl(t), None, hl, 0.03, g + 0.55, g + 0.86, K['benchwood'], True, True)
    n = max(2, int(hl * 2 / 2.5) + 1)
    for k in range(n):
        q = p + t * (-hl + 0.15 + (2 * hl - 0.3) * k / (n - 1))
        box(parts['mork'].mb, JU.pl(q), JU.pl(t), None, 0.04, depth * 0.9, g - 0.05, g + 0.38, K['metal'])


def shelter(parts, it):
    """SL's bus shelter: a glazed back and sides, a flat roof on four posts."""
    p = np.array(it['at'])
    f = np.array(it['face'], float)
    f /= max(np.linalg.norm(f), 1e-9)
    t = np.array([f[1], -f[0]])
    g = G(p)
    for su in (-1, 1):
        for sv in (-1, 1):
            q = p + t * 1.95 * su + f * 0.6 * sv
            box(parts['mork'].mb, JU.pl(q), JU.pl(t), None, 0.04, 0.04, g - 0.05, g + 2.35, K['metal'])
    box(parts['mork'].mb, JU.pl(p), JU.pl(t), None, 2.1, 0.8, g + 2.35, g + 2.45, K['metal'], True, True)
    box(parts['glas'].mb, JU.pl(p - f * 0.6), JU.pl(t), None, 1.9, 0.015, g + 0.25, g + 2.3, K['shopglass'], True, True)
    for su in (-1, 1):
        box(parts['glas'].mb, JU.pl(p + t * 1.95 * su), JU.pl(f), None, 0.55, 0.015, g + 0.25, g + 2.3, K['shopglass'], True, True)
    box(parts['tra'].mb, JU.pl(p - f * 0.35), JU.pl(t), None, 1.2, 0.18, g + 0.42, g + 0.47, K['benchwood'], True, True)


def bin_(parts, p):
    g = G(p)
    cylinder(parts['mork'].mb, JU.pl(p), 0.24, g - 0.02, g + 0.85, K['metal'], n=10)


def cycle_stand(parts, it):
    p = np.array(it['at'])
    f = np.array(it['face'], float)
    f /= max(np.linalg.norm(f), 1e-9)
    t = np.array([f[1], -f[0]])
    for k in range(int(it.get('n', 4))):
        q = p + t * (k - (it.get('n', 4) - 1) / 2) * 0.9
        g = G(q)
        for s in (-1, 1):
            box(parts['stal'].mb, JU.pl(q + f * 0.35 * s), JU.pl(t), None, 0.025, 0.025, g - 0.02, g + 0.8, K['frame'])
        box(parts['stal'].mb, JU.pl(q), JU.pl(f), None, 0.37, 0.025, g + 0.76, g + 0.81, K['frame'], True, True)


def signal(parts, p):
    g = G(p)
    pole(parts['stal'].mb, p, g - 0.05, g + 3.3, 0.055, K['frame'])
    box(parts['mork'].mb, JU.pl(p), (1, 0), None, 0.13, 0.13, g + 2.4, g + 3.25, K['metal'], True, True)


def _hash(i, j, k, seed):
    v = math.sin(i * 12.9898 + j * 78.233 + k * 37.719 + seed * 4.1414) * 43758.5453
    return v - math.floor(v) - 0.5


def box_lime(mb, c, h, half, seed, dv):
    """A lime clipped to a box on a bare trunk, as the rows on Mälartorget and Kornhamnstorg (Commons 2025-08-10 from
    above, 2026-10-03 from the street): the crown is one closed surface, its faces a little uneven, long along the row."""
    g = G(c)
    x, y = c[0], -c[1]
    z0, z1 = g + 3.7, g + h      # the crown starts well over her head (third round)
    lathe(mb, (x, y), [(0.2, g - 0.2), (0.15, g + 0.5), (0.12, z0 + 0.4)], 6, K['door'], cap_top=False)
    d = np.array(dv, float)
    d /= max(np.linalg.norm(d), 1e-9)
    ax, ay = Vector((d[0], -d[1], 0)), Vector((d[1], d[0], 0))
    hx, hy = half * 1.05, half * 0.9     # 3.2 m long in a row 6 m apart: air between the crowns
    nx, ny, nz = 3, 2, 3
    cen = Vector((x, y, (z0 + z1) / 2))

    def P_(i, j, k):
        u, v, w = i / nx * 2 - 1, j / ny * 2 - 1, k / nz
        r = 1.0 - 0.07 * (abs(u) > 0.99) * (abs(v) > 0.99) - 0.05 * ((w < 0.01) or (w > 0.99)) * ((abs(u) > 0.99) or (abs(v) > 0.99))
        q = Vector((x, y, 0)) + ax * (u * hx * r + _hash(i, j, k, seed) * 0.3) + ay * (v * hy * r + _hash(j, k, i, seed + 1) * 0.3)
        q.z = z0 + (z1 - z0) * w + _hash(k, i, j, seed + 2) * 0.3
        return q
    quads = []
    for i in range(nx):
        for k in range(nz):
            quads += [[(i, 0, k), (i + 1, 0, k), (i + 1, 0, k + 1), (i, 0, k + 1)], [(i, ny, k), (i + 1, ny, k), (i + 1, ny, k + 1), (i, ny, k + 1)]]
    for j in range(ny):
        for k in range(nz):
            quads += [[(0, j, k), (0, j + 1, k), (0, j + 1, k + 1), (0, j, k + 1)], [(nx, j, k), (nx, j + 1, k), (nx, j + 1, k + 1), (nx, j, k + 1)]]
    for i in range(nx):
        for j in range(ny):
            quads += [[(i, j, 0), (i + 1, j, 0), (i + 1, j + 1, 0), (i, j + 1, 0)], [(i, j, nz), (i + 1, j, nz), (i + 1, j + 1, nz), (i, j + 1, nz)]]
    for qd in quads:
        pts = [P_(*t) for t in qd]
        mid = sum(pts, Vector()) / 4
        face(mb, pts, K['plaster'], mid - cen)


def tree(mb, it, seed):
    """One tree by its sort: 'lind' a clipped lime, 'ung' a young slender tree in the quay's planting beds, 'stor' a
    big unclipped tree (a trunk and a crown of three lumps: lighter than Junotäppan's trees, there are many)."""
    c, h, crown = it['at'], it['h'], it['crown']
    sort = it.get('sort', 'stor')
    if sort == 'lind':
        return box_lime(mb, c, h, crown, seed, it.get('dir') or (1, 0))
    rng = random.Random(seed)
    g = G(c)
    x, y = c[0], -c[1]
    if sort == 'ung':
        lathe(mb, (x, y), [(0.08, g - 0.2), (0.06, g + 0.5), (0.04, g + h * 0.55)], 5, K['door'], cap_top=False)
        JU._crown_mass(mb, (x, y, g + h * 0.68), (crown, crown, h * 0.32), K['plaster'], seed, subdiv=1)
        return
    return JU._tree(mb, c, h, crown * 0.85, 'stor', seed)     # third round: the city's own tree (Junotäppan's), rounder
    fork = g + 2.6 + (h - 8.5) * 0.3
    lathe(mb, (x, y), [(0.3, g - 0.2), (0.23, g + 0.5), (0.18, fork + 0.6)], 7, K['door'], cap_top=False)
    rz = (h - (fork - g)) * 0.5
    JU._crown_mass(mb, (x, y, fork + rz * 0.95), (crown * 0.9, crown * 0.9, rz * 0.9), K['plaster'], seed, subdiv=2)
    for i in range(3):
        a = rng.uniform(0, 2 * math.pi)
        r = crown * rng.uniform(0.5, 0.62)
        JU._crown_mass(mb, (x + math.cos(a) * crown * 0.45, y + math.sin(a) * crown * 0.45, fork + rz * rng.uniform(0.7, 1.2)),
                       (r, r, r * 0.85), K['plaster'], seed + i + 1, subdiv=1)


def cycle_symbol(mb, m, tid):
    """The white bicycle painted on the track (Mapillary 2021-06-04 and 2021-09-16, Munkbroleden): two rings and a frame."""
    at, d = np.array(m['at']), np.array(m['dir'], float)
    if home(at) != tid:
        return
    d /= max(np.linalg.norm(d), 1e-9)
    n = np.array([d[1], -d[0]])
    k = m.get('size', 1.0)
    P_ = lambda u, v: at + d * u * k + n * v * k         # u along the track, v across: the bicycle seen from its side
    for cu in (-0.5, 0.5):
        ring = [P_(cu + 0.3 * math.cos(t), 0.3 * math.sin(t) - 0.1) for t in np.linspace(0, 2 * math.pi, 9)]
        for a, b in zip(ring, ring[1:]):
            strip(mb, a, b, 0.07 * k, K['white'], G, 0.05)
    for (u0, v0), (u1, v1) in (((-0.5, -0.1), (-0.1, 0.35)), ((-0.1, 0.35), (0.35, 0.35)), ((0.35, 0.35), (0.5, -0.1)), ((0.35, 0.35), (0.0, -0.1)),
                               ((0.0, -0.1), (-0.5, -0.1)), ((-0.1, 0.35), (0.0, -0.1)), ((-0.2, 0.45), (0.0, 0.45)), ((0.3, 0.5), (0.45, 0.5))):
        strip(mb, P_(u0, v0), P_(u1, v1), 0.07 * k, K['white'], G, 0.05)


# ---------------------------------------------------------------- the viaduct
def viaduct(parts, tid):
    V = D()['viaduct']
    ring = Polygon(V['ring'])
    sol = Polygon(V.get('solid') or V['ring'])
    lvl = lambda p: V['deck_n'] + (V['deck_s'] - V['deck_n']) * min(max((p[1] - V['z_n']) / (V['z_s'] - V['z_n']), 0.0), 1.0)
    road = [Polygon(r).buffer(0) for r in V['road']]
    rail = [Polygon(r).buffer(0) for r in V['rail']]
    rest = ring
    for g in road + rail:
        rest = rest.difference(g.buffer(0.01))
    for g in road:
        surface(parts['asfalt'].mb, g, K['plaster'], tid, h=lvl, cell=6.0)
    for g in rail:
        surface(parts['ballast'].mb, g, K['plaster'], tid, h=lvl, cell=6.0)
    surface(parts['betong'].mb, rest, K['plaster'], tid, h=lvl, cell=6.0)
    for ln in V['lanes']:
        if ln['kind'] == 'dash':
            dashes(parts['vit'].mb, ln['pts'], 0.12, 3.0, 9.0, K['white'], lvl, tid, lift=0.03)
        else:
            for a, b in pieces(ln['pts'], 3.0, tid):
                strip(parts['vit'].mb, a, b, 0.12, K['white'], lvl, 0.03)
    for tr in V['tracks']:
        for a, b in pieces(tr, 4.0, tid):
            d = (b - a) / max(np.linalg.norm(b - a), 1e-9)
            n = np.array([d[1], -d[0]])
            for s in (-0.72, 0.72):
                JU.slab(parts['mork'].mb, a + n * s, b + n * s, 0.07, lvl(a) + 0.02, lvl(a) + 0.17, lvl(b) + 0.02, lvl(b) + 0.17, K['metal'],
                        caps=(False, False))
    bay = 0
    for e in V['edges']:
        a, b = np.array(e['a']), np.array(e['b'])
        m = (a + b) / 2
        if e['kind'] == 'station' or home(m) != tid:
            continue
        d = (b - a) / max(np.linalg.norm(b - a), 1e-9)
        n = np.array([d[1], -d[0]])
        if sol.contains(Point(*(m + n * 0.5))):
            n = -n
        ga, gb = G(a + n * 1.2), G(b + n * 1.2)
        ia, ib = a - n * 0.2, b - n * 0.2
        if e['kind'] == 'open':
            # second round: the slab on its dark grille (arkad.py), where the first round had a plain wall
            AR.arcade(parts['betong'].mb, parts['under'].mb, parts['galler'].mb, a, b, n, ga, gb, lvl(a), lvl(b), bay)
            bay += 1
        else:                                    # where the backdrop's bridge goes on: the abutment's face, no parapet
            JU.slab(parts['betong'].mb, ia, ib, 0.4, min(ga, gb) - 0.4, lvl(a) - 0.02, min(ga, gb) - 0.4, lvl(b) - 0.02, K['plaster'], top=False)
    # the south end on piers: the deck's underside, its edge girders and the piers (she walks under it)
    for r in V.get('span', []):
        surface(parts['betong'].mb, Polygon(r), K['plaster'], tid, h=lambda p: lvl(p) - 0.9, cell=6.0, want=Vector((0, 0, -1)))
    for e in V.get('span_edges', []):
        a, b = np.array(e['a']), np.array(e['b'])
        if home((a + b) / 2) != tid:
            continue
        JU.slab(parts['betong'].mb, a, b, 0.4, lvl(a) - 0.9, lvl(a) + 0.9, lvl(b) - 0.9, lvl(b) + 0.9, K['plaster'])
        railing(parts['stal'].mb, [tuple(a), tuple(b)], 0.9, 0.5, K['frame'], tid, hf=lvl, post=4.0)
    for p in V.get('piers', []):
        if home(p) == tid:
            cylinder(parts['betong'].mb, JU.pl(p), 0.7, G(p) - 0.3, lvl(p) - 0.85, K['plaster'], n=12, top=False)
    for po in V['portals']:
        p = np.array(po['at'])
        if home(p) != tid:
            continue
        d = np.array(po['dir'], float)
        d /= max(np.linalg.norm(d), 1e-9)
        n = np.array([d[1], -d[0]])
        z = lvl(p)
        for s in (-5.2, 5.2):
            box(parts['stal'].mb, JU.pl(p + n * s), JU.pl(d), None, 0.11, 0.11, z, z + 7.2, K['frame'])
        box(parts['stal'].mb, JU.pl(p), JU.pl(n), None, 5.3, 0.09, z + 6.6, z + 6.95, K['frame'], True, True)


# ---------------------------------------------------------------- Slussen
def north_of_track(p):
    L = D()['levels']
    d = np.array(L['c1']) - np.array(L['c0'])
    d = d / np.linalg.norm(d)
    n = np.array([d[1], -d[0]])
    if n[1] > 0:
        n = -n
    return float((p[0] - L['c0'][0]) * n[0] + (p[1] - L['c0'][1]) * n[1]), d, n


def up_level(x):
    L = D()['levels']
    return L['low'] + (L['up'] - L['low']) * min(max((x - 78.0) / 32.0, 0.0), 1.0)


def steps_poly():
    L = D()['levels']
    _, d, n = north_of_track((0, 0))
    c0 = np.array(L['c0'])
    s0, s1 = D()['slussen']['steps_s']
    run = L['step_n'] * L['step_run']
    q = [c0 + d * s0 + n * L['flat'], c0 + d * s1 + n * L['flat'], c0 + d * s1 + n * (L['flat'] + run), c0 + d * s0 + n * (L['flat'] + run)]
    return Polygon([tuple(p) for p in q]), (s0, s1)


def steps(parts, tid):
    """The sitting steps from Slussplan down to Vattentorget with their lanes of ordinary stairs (Commons 2025-06-05,
    Mapillary 2026-04-22). Every tread lies at the height the ground's ramp has at its upper edge, so none is under
    the ground she walks on."""
    L = D()['levels']
    _, d, n = north_of_track((0, 0))
    c0 = np.array(L['c0'])
    s0, s1 = D()['slussen']['steps_s']
    lanes = D()['slussen']['stairs']
    run = L['step_n'] * L['step_run']
    mb = parts['granit'].mb
    back = Vector((-n[0], n[1], 0))
    cuts = sorted({s0, s1} | {v for ln in lanes for v in ln})
    for sa0, sb0 in zip(cuts, cuts[1:]):
        fine = any(ln[0] - 1e-6 <= sa0 and sb0 <= ln[1] + 1e-6 for ln in lanes)
        N_ = L['step_n'] * (2 if fine else 1)
        dr = run / N_
        k_n = max(1, int(math.ceil((sb0 - sa0) / 3.0)))
        for i in range(k_n):
            sa, sb = sa0 + (sb0 - sa0) * i / k_n, sa0 + (sb0 - sa0) * (i + 1) / k_n
            if home(c0 + d * (sa + sb) / 2 + n * (L['flat'] + run / 2)) != tid:
                continue
            for k in range(N_):
                a0, b0 = c0 + d * sa + n * (L['flat'] + k * dr), c0 + d * sb + n * (L['flat'] + k * dr)
                a1, b1 = a0 + n * dr, b0 + n * dr
                h = lambda p, kk: L['low'] + (up_level(p[0]) - L['low']) * kk / N_ + 0.03
                za, zb, pa, pb = h(a0, k + 1), h(b0, k + 1), h(a0, k), h(b0, k)
                face(mb, [V3(a0, za), V3(b0, zb), V3(b1, zb), V3(a1, za)], K['plaster'], UPV)
                if za - pa > 0.01 or zb - pb > 0.01:
                    face(mb, [V3(a0, pa), V3(b0, pb), V3(b0, zb), V3(a0, za)], K['plaster'], back)
        # the side between a lane of stairs and the sitting steps: closed by the sitting steps' ends
        if not fine:
            for s_edge, sign in ((sa0, -1.0), (sb0, 1.0)):      # one face, turned away from the sitting steps
                if home(c0 + d * s_edge + n * (L['flat'] + run / 2)) != tid:
                    continue
                for k in range(N_):
                    a0 = c0 + d * s_edge + n * (L['flat'] + k * dr)
                    a1 = a0 + n * dr
                    z1 = L['low'] + (up_level(a0[0]) - L['low']) * (k + 1) / N_ + 0.03
                    z0 = L['low'] + (up_level(a0[0]) - L['low']) * k / N_
                    face(mb, [V3(a0, z0), V3(a1, z0), V3(a1, z1), V3(a0, z1)], K['plaster'], Vector((d[0] * sign, -d[1] * sign, 0)))


def bridge_top(s):
    B = D()['slussen']['bridge']
    return B['top0'] + B['slope'] * s


def bridge(parts, tid):
    """Slussbron (Guldbron), from its joint on Slussplan to where the game's height field ends: a gold steel hull with
    a curved underside (Mapillary 2026-04-22, Commons 2026-02-22)."""
    B = D()['slussen']['bridge']
    a0 = np.array(B['a'])
    d = np.array(B['dir'], float)
    px = np.array([d[1], -d[0]])
    hw = B['hw']
    L = D()['levels']
    gold, top = parts['guld'].mb, parts['granit'].mb

    def thick(s, u):
        tc = 1.0 + 1.6 * min(max((s - 40.0) / 25.0, 0.0), 1.0)
        return 0.45 + (tc - 0.45) * (1 - (u / hw) ** 2)
    us_under = [-hw, -hw * 0.85, -hw * 0.6, -hw * 0.3, 0, hw * 0.3, hw * 0.6, hw * 0.85, hw]
    bands = [(-hw, -hw + 0.35, 'guld'), (-hw + 0.35, -hw + 4.65, 'granit'), (-hw + 4.65, -hw + 7.65, 'asfalt'),
             (-hw + 7.65, -hw + 8.15, 'granit'), (-hw + 8.15, hw - 8.15, 'asfalt'), (hw - 8.15, hw - 7.65, 'granit'),
             (hw - 7.65, hw - 4.65, 'asfalt'), (hw - 4.65, hw - 0.35, 'granit'), (hw - 0.35, hw, 'guld')]
    P_ = lambda s, u: a0 + d * s + px * u
    n_s = int(math.ceil(B['s_end'] / 5.0))
    for i in range(n_s):
        sa, sb = B['s_end'] * i / n_s, B['s_end'] * (i + 1) / n_s
        if home(P_((sa + sb) / 2, 0)) != tid:
            continue
        za, zb = bridge_top(sa), bridge_top(sb)
        for u0, u1, kind in bands:
            mat = K['gold'] if kind == 'guld' else K['plaster'] if kind == 'granit' else K['plaster']
            mb = gold if kind == 'guld' else top if kind == 'granit' else parts['asfalt'].mb
            lift = 1.1 if kind == 'guld' else 0.12 if kind == 'granit' else 0.0
            face(mb, [V3(P_(sa, u0), za + lift), V3(P_(sb, u0), zb + lift), V3(P_(sb, u1), zb + lift), V3(P_(sa, u1), za + lift)], mat, UPV)
        for s_ in (-1, 1):                       # the parapet's faces and the hull's edge
            uo, ui = s_ * hw, s_ * (hw - 0.35)
            out_n = Vector((px[0] * s_, -px[1] * s_, 0))
            face(gold, [V3(P_(sa, uo), za - thick(sa, hw)), V3(P_(sb, uo), zb - thick(sb, hw)), V3(P_(sb, uo), zb + 1.1), V3(P_(sa, uo), za + 1.1)],
                 K['gold'], out_n)
            face(gold, [V3(P_(sa, ui), za + 0.12), V3(P_(sb, ui), zb + 0.12), V3(P_(sb, ui), zb + 1.1), V3(P_(sa, ui), za + 1.1)], K['gold'], -out_n)
        for u0, u1 in zip(us_under, us_under[1:]):
            face(gold, [V3(P_(sa, u0), za - thick(sa, u0)), V3(P_(sb, u0), zb - thick(sb, u0)), V3(P_(sb, u1), zb - thick(sb, u1)),
                        V3(P_(sa, u1), za - thick(sa, u1))], K['gold'], Vector((0, 0, -1)))
        # markings: the centre line, a lane line each side, the cycle tracks' edge (the lanes' count is not evidenced)
        strip(parts['vit'].mb, P_(sa, 0), P_(sb, 0), 0.15, K['white'], lambda p: 0.0, za / 2 + zb / 2 + 0.03)
        if i % 2 == 0:
            for u in (-3.5, 3.5):
                strip(parts['vit'].mb, P_(sa, u), P_(sa + 3.0, u), 0.12, K['white'], lambda p: 0.0, bridge_top(sa + 1.5) + 0.03)
        if i % 5 == 2:
            for u in (-hw + 7.9, hw - 7.9):
                p = P_(sa, u)
                pole(parts['stal'].mb, p, za, za + 9.0, 0.09, K['frame'])
                cylinder(parts['lampa'].mb, JU.pl(p), 0.14, za + 8.3, za + 8.7, K['lampglass'], n=8, top=True, bottom=True)
    if home(P_(B['s_end'], 0)) == tid:           # the cut end towards Södermalm, closed
        s = B['s_end']
        z = bridge_top(s)
        for u0, u1 in zip(us_under, us_under[1:]):
            face(gold, [V3(P_(s, u0), z - thick(s, u0)), V3(P_(s, u1), z - thick(s, u1)), V3(P_(s, u1), z + 0.1), V3(P_(s, u0), z + 0.1)],
                 K['gold'], Vector((d[0], -d[1], 0)))
    for p in B['piers']:
        if home(p) == tid:
            s = float((np.array(p) - a0) @ d)
            u = float((np.array(p) - a0) @ px)
            cylinder(parts['betong'].mb, JU.pl(p), 0.8, G(p) - 0.3, bridge_top(s) - thick(s, u) + 0.05, K['plaster'], n=14, top=False)
    # Slussporten: the glazed restaurant under the bridge (OSM node, Mapillary 2026-04-22)
    C = B['cafe']
    c = np.array(C['at'])
    if home(c) == tid:
        g = L['low']
        s = float((c - a0) @ d)
        ceil = bridge_top(s - C['half'][0]) - thick(s, 0) - 0.05
        box(parts['glas'].mb, JU.pl(c), JU.pl(d), None, C['half'][0], C['half'][1], g + 0.25, ceil - 0.3, K['shopglass'], False, False)
        box(parts['mork'].mb, JU.pl(c), JU.pl(d), None, C['half'][0] + 0.05, C['half'][1] + 0.05, g, g + 0.25, K['metal'], True, False)
        box(parts['mork'].mb, JU.pl(c), JU.pl(d), None, C['half'][0] + 0.05, C['half'][1] + 0.05, ceil - 0.3, ceil, K['metal'], True, False)
        for su in (-1, 1):
            n_ = int(C['half'][0])
            for k in range(-n_, n_ + 1, 2):
                q = c + d * k + px * C['half'][1] * su
                box(parts['mork'].mb, JU.pl(q), JU.pl(d), None, 0.04, 0.06, g + 0.25, ceil - 0.3, K['metal'])
        for sv in (-1, 1):
            for k in (-3, 0, 3):
                q = c + d * C['half'][0] * sv + px * k
                box(parts['mork'].mb, JU.pl(q), JU.pl(d), None, 0.06, 0.04, g + 0.25, ceil - 0.3, K['metal'])


def slussen(parts, tid):
    S = D()['slussen']
    L = D()['levels']
    sp, _ = steps_poly()
    hole = sp
    for b_ in S['blocks']:
        hole = hole.union(Polygon(b_['ring']).buffer(0.02))
    ledge = Polygon(S['ledge']['outer']).difference(Polygon(S['ledge']['inner']))
    for s in D()['surfaces']:
        g = Polygon(s['ring'], s.get('holes') or []).buffer(0)
        if s['kind'] == 'vatten':
            continue      # the game's own water lies under the island: the cut in the ground lets it show in the basin
        elif s['kind'] == 'cykel':
            surface(parts['cykel'].mb, g, K['plaster'], tid, lift=0.03, cell=3.0)
        elif s['kind'] == 'asfalt':
            surface(parts['asfalt'].mb, g.difference(hole), K['plaster'], tid, lift=0.035, cell=2.0)
        elif s['kind'] == 'tra':
            surface(parts['tradack'].mb, g.difference(ledge), K['plaster'], tid, lift=0.05, cell=3.0)
        else:
            surface(parts['granit'].mb, g.difference(hole).difference(ledge), K['plaster'], tid, lift=0.03, cell=2.0)
    steps(parts, tid)
    # the basin's edge: a stone ledge inside the railing and its face down to the water
    surface(parts['granit'].mb, ledge, K['plaster'], tid, h=L['low'] + 0.04, cell=4.0)
    inner = S['ledge']['inner']
    for a, b in pieces(inner + inner[:1], 3.0, tid):
        JU.slab(parts['granit'].mb, a, b, 0.12, 0.0, L['low'] + 0.04, 0.0, L['low'] + 0.04, K['plaster'], top=False)
    # the blocks between the two levels: the abutment under and beside the bridge, the plinth that ends the steps
    for b_ in S['blocks']:
        g = Polygon(b_['ring'])
        c = g.centroid
        if home((c.x, c.y)) != tid:
            continue
        top = (L['up'] - 0.35) if b_['under'] else (L['up'] + 0.03)
        kit.prism(parts['granit'].mb, kit.ring_ccw([(x, -z) for x, z in b_['ring']]), L['low'] - 0.1, top, K['plaster'])
    e = S['block_edge']
    br = Polygon(S['bridge']['ring'])
    for a, b in pieces(e, 2.0, tid):
        if not br.contains(Point(*((a + b) / 2))):
            railing(parts['stal'].mb, [tuple(a), tuple(b)], 0.03, 1.1, K['frame'], tid, hf=lambda p: L['up'])
    bridge(parts, tid)


# ---------------------------------------------------------------- one tile
def new_parts():
    return dict(
        asfalt=Part('lm_ms_asfalt', tint=ASPHALT),
        granit=Part('lm_ms_granit', tint=GRANITE),
        betong=Part('lm_ms_betong', tint=CONCRETE, trim=(0.74, 0.73, 0.70), base=(0.48, 0.47, 0.45)),
        under=Part('lm_ms_under', tint=AR.DARK, trim=AR.TILE),
        galler=Part('lm_ms_galler', tint=AR.BARS),
        cykel=Part('lm_ms_cykel', tint=CYCLE_RED),
        ballast=Part('lm_ms_ballast', tint=BALLAST),
        stal=Part('lm_ms_stal', frame=STEEL),
        mork=Part('lm_ms_mork', tint=(0.12, 0.12, 0.13)),
        vit=Part('lm_ms_vit'),
        tra=Part('lm_ms_tra'),
        tradack=Part('lm_ms_tradack', tint=WOOD),
        guld=Part('lm_ms_guld'),
        glas=Part('lm_ms_glas', frame=(0.10, 0.11, 0.12)),
        vatten=Part('lm_ms_vatten'),
        lampa=Part('lm_ms_lampa'),
        plank=Part('lm_ms_plank', tint=HOARD),
    )


def build(tid, low=False):
    """Everything in tile tid but the trees."""
    d = D()
    parts = new_parts()
    for m in d['marks']:
        if m['kind'] == 'zebra':
            at, dv = np.array(m['at']), np.array(m['dir'], float)
            if home(at) != tid:
                continue
            n = np.array([dv[1], -dv[0]])
            k = -m['half']
            while k < m['half'] - 0.2:
                a = at + n * (k + 0.25) - dv * m['length'] / 2
                for q0, q1 in JU.seg_pieces([tuple(a), tuple(a + dv * m['length'])], 1.6):
                    strip(parts['vit'].mb, q0, q1, 0.5, K['white'], G, 0.045)
                k += 1.0
        elif m['kind'] == 'cykelsymbol':
            cycle_symbol(parts['vit'].mb, m, tid)
        else:
            dashes(parts['vit'].mb, m['pts'], m['w'], m['dash'], m['gap'], K['white'], G, tid)
    for w in d['walls']:
        if w['kind'] == 'barriar':
            wall(parts['betong'].mb, w['pts'], w['t'], w['h'], K['plaster'], tid)
        elif w['kind'] == 'plank':
            wall(parts['plank'].mb, w['pts'], w['t'], w['h'], K['plaster'], tid, down=0.05)
            for a, b in pieces(w['pts'], 2.4, tid):       # the concrete feet the hoarding stands in
                JU.slab(parts['betong'].mb, a, b, 0.45, G(a) - 0.05, G(a) + 0.35, G(b) - 0.05, G(b) + 0.35, K['plaster'])
    for r in d['rails']:
        if r.get('base', 0) > 0:
            railing(parts['stal'].mb, r['pts'], r['base'], r['h'], K['frame'], tid)
        else:
            railing(parts['stal'].mb, r['pts'], 0.04, r['h'], K['frame'], tid, hf=lambda p: max(G(p), d['levels']['low'] if p[0] > 74 and p[1] > 318 else -9))
    for it in d['points']:
        p = it['at']
        if it['kind'] == 'hanglampa':
            hung_lamp(parts, it, tid)
            continue
        if home(p) != tid or it['kind'] == 'trad':
            continue
        if it['kind'] == 'lykta':
            lantern(parts, p)
        elif it['kind'] == 'mast':
            mast(parts, p)
        elif it['kind'] == 'bank':
            bench(parts, it)
        elif it['kind'] == 'langbank':
            bench(parts, it, long=True)
        elif it['kind'] == 'busskur':
            shelter(parts, it)
        elif it['kind'] == 'papperskorg':
            bin_(parts, p)
        elif it['kind'] == 'cykelstall':
            cycle_stand(parts, it)
        elif it['kind'] == 'trafikljus':
            signal(parts, p)
    viaduct(parts, tid)
    slussen(parts, tid)
    out = [p for p in parts.values() if p.mb.f]
    for p in out:
        JU.to_relative(p.mb)
    return out


def build_trees(tid, low=False):
    if low:
        return []
    lind = Part('lm_ms_lind', tint=LEAF, door=BARK)
    for k, it in enumerate(D()['points']):
        if it['kind'] == 'trad' and home(it['at']) == tid:
            tree(lind.mb, it, seed=k * 5 + 1)
    if not lind.mb.f:
        return []
    JU.to_relative(lind.mb)
    return [lind]


def has_trees(tid):
    return any(it['kind'] == 'trad' and home(it['at']) == tid for it in D()['points'])


def ground_cut():
    """Plan rings the tiles' street ground leaves out: the viaduct's deck and Slussen's designed ground."""
    return [[(x, -z) for x, z in r] for r in D()['cuts']]


def occluder():
    """For the bake of the tiles: the viaduct as a block (plan ring, metres over the flat island)."""
    return [([(x, -z) for x, z in D()['viaduct']['ring']], 7.0)]
