"""Geometry kit for the landmarks (blender/landmarks/landmarks.py): prisms, roofs, surfaces of revolution with round or
square section, cornices, balustrades, pilasters and windows with reveals, built into the pilot's MB (flat shaded faces,
UVs in metres, a height-above-ground attribute). The frame is the plan's: x east, y north, z up, metres.

Materials are the pilot's slots by name (K['plaster'] ...), so blender/level_slice.py convert_object() turns them into
the export materials the game knows. The colour of a slot comes from the object's attributes (tint, trim, base,
frame, door, roof, fabric), so one landmark is several objects, one per colour scheme (Part).
"""
import math
import sys

import bpy
from mathutils import Vector, geometry as mgeo

P = sys.modules.get('pilot_gamla_stan')
if P is None:
    import pilot_gamla_stan as P   # noqa: E402

MATKEYS = list(P.SLOTS) + ['gold', 'bronze', 'white', 'lampglass', 'fabric', 'benchwood', 'brick']
K = {k: i for i, k in enumerate(MATKEYS)}

# 'brick': the landmarks' one new material (Riddarhuset, Tyska kyrkan, Schantzska huset). The pilot's plaster shader
# on Poly Haven's Brick Wall 09 for Blender, and an export material with the detail map from blender/landmarks/tex.py
# (src_assets/landmarks/tex/brick_detail.webp, which must lie in the tile build's tex/ directory).
BRICK_MEAN = 0.2563          # half of l1 printed by tex.py: mean linear luminance of the diffuse map
BRICK_HI = 1.45
_LS = sys.modules.get('level_slice')
if _LS is not None:
    _LS.SPEC.setdefault('brick', dict(tex='brick_detail', tile=2.01, attr='tint', seed=True, rough=0.88))
    _LS.ALBEDO_SCALE['brick'] = BRICK_HI


def ensure_mats():
    if 'brick' not in P.MATS:
        P.MATS['brick'] = P.mat_plaster('brick', 'tint', tex='brick_wall_09', mean=BRICK_MEAN)
UP = Vector((0, 0, 1))


def lin(c):
    return P.lin(c)


def hexc(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


class Part:
    """One object of a landmark: faces plus the colours its slots take (sRGB, converted to linear on build)."""

    def __init__(s, name, tint=(0.8, 0.7, 0.55), trim=(0.9, 0.88, 0.82), base=None, frame=(0.86, 0.85, 0.80),
                 door=(0.24, 0.14, 0.07), roof=(0.28, 0.46, 0.39), fabric=(0.42, 0.06, 0.05), shopframe=(0.06, 0.11, 0.08)):
        s.name = name
        s.mb = P.MB()
        s.cols = dict(tint=tint, trim=trim, base=base or tuple(c * 0.93 for c in tint), frame=frame, door=door,
                      roof=roof, fabric=fabric, shopframe=shopframe, sign=(0.1, 0.1, 0.1))

    def build(s, seed=0.0):
        if not s.mb.f:
            return None
        ensure_mats()
        ob = s.mb.build(s.name, [P.MATS[k] for k in MATKEYS])
        for k, v in s.cols.items():
            ob[k] = lin(v)
        ob['seed'] = seed
        at = ob.data.attributes.new('pane', 'FLOAT', 'FACE')
        at.data.foreach_set('value', [0.15 + 0.5 * ((i * 0.6180339) % 1.0) for i in range(len(ob.data.polygons))])
        return ob


# ---------------------------------------------------------------- faces
def face(mb, pts, mat, want=None):
    """A planar polygon with UVs in metres projected on its own plane (u horizontal, v up for walls)."""
    pts = [Vector(p) for p in pts]
    if len(pts) < 3:
        return
    n = Vector((0, 0, 0))
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        n += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
    if n.length < 1e-12:
        return
    if want is not None and n.dot(Vector(want)) < 0:
        pts = pts[::-1]
        n = -n
    n.normalize()
    if abs(n.z) > 0.7:
        uvs = [(p.x, p.y) for p in pts]
    else:
        t = Vector((-n.y, n.x, 0)).normalized()
        uvs = [(p.dot(t), p.z) for p in pts]
    mb.face(pts, mat, uvs, [p.z for p in pts])


def tri_fan_poly(mb, loops, z, mat, up=True):
    """A horizontal polygon with holes (lists of (x, y)), triangulated."""
    L = [[Vector((x, y, 0)) for x, y in lp] for lp in loops]
    flat = [q for lp in L for q in lp]
    try:
        tris = mgeo.tessellate_polygon(L)
    except Exception:
        return
    for t in tris:
        pts = [Vector((flat[i].x, flat[i].y, z)) for i in t]
        face(mb, pts, mat, UP if up else -UP)


def ring_ccw(ring):
    a = 0.0
    for i in range(len(ring)):
        x0, y0 = ring[i]
        x1, y1 = ring[(i + 1) % len(ring)]
        a += x0 * y1 - x1 * y0
    return list(ring) if a > 0 else list(ring)[::-1]


def prism(mb, ring, z0, z1, mat, top=True, bottom=False, top_mat=None):
    ring = ring_ccw(ring)
    for i in range(len(ring)):
        (x0, y0), (x1, y1) = ring[i], ring[(i + 1) % len(ring)]
        if math.hypot(x1 - x0, y1 - y0) < 1e-6:
            continue
        nrm = Vector((y1 - y0, -(x1 - x0), 0))
        face(mb, [(x0, y0, z0), (x1, y1, z0), (x1, y1, z1), (x0, y0, z1)], mat, nrm)
    if top:
        tri_fan_poly(mb, [ring], z1, mat if top_mat is None else top_mat, True)
    if bottom:
        tri_fan_poly(mb, [ring], z0, mat, False)


def box(mb, c, ax, ay, hx, hy, z0, z1, mat, top=True, bottom=False):
    """Box with a plan axis ax (unit, horizontal), centre c (x, y), half sizes hx, hy, from z0 to z1."""
    ax = Vector((ax[0], ax[1], 0)).normalized()
    ay = Vector((-ax.y, ax.x, 0))
    c = Vector((c[0], c[1], 0))
    ring = [c - ax * hx - ay * hy, c + ax * hx - ay * hy, c + ax * hx + ay * hy, c - ax * hx + ay * hy]
    prism(mb, [(p.x, p.y) for p in ring], z0, z1, mat, top, bottom)


def wbox(mb, c, hx, hy, hz, mat, ax=(1, 0, 0)):
    """Box around a 3D centre, plan-rotated by ax."""
    box(mb, (c[0], c[1]), ax, None, hx, hy, c[2] - hz, c[2] + hz, mat, True, True)


def offset_ring(ring, d):
    """Mitred offset of a CCW ring (d > 0 outwards)."""
    ring = ring_ccw(ring)
    n = len(ring)
    out = []
    for i in range(n):
        p0, p1, p2 = Vector(ring[i - 1]), Vector(ring[i]), Vector(ring[(i + 1) % n])
        t0 = (p1 - p0).normalized()
        t1 = (p2 - p1).normalized()
        n0 = Vector((t0.y, -t0.x))
        n1 = Vector((t1.y, -t1.x))
        bis = (n0 + n1)
        if bis.length < 1e-6:
            bis = n0
        bis.normalize()
        k = d / max(0.3, bis.dot(n0))
        q = p1 + bis * k
        out.append((q.x, q.y))
    return out


def band(mb, ring, z0, z1, proj, mat, top=True, bottom=True):
    """A horizontal band projecting `proj` from a ring (cornice step, string course, plinth)."""
    r = offset_ring(ring, proj)
    prism(mb, r, z0, z1, mat, top=False)
    if top:
        tri_fan_poly(mb, [ring_ccw(r), ring_ccw(ring)[::-1]], z1, mat, True)
    if bottom:
        tri_fan_poly(mb, [ring_ccw(r), ring_ccw(ring)[::-1]], z0, mat, False)


def cornice(mb, ring, z, mat, scale=1.0, steps=None):
    """A classical cornice built from stepped bands: (dz, projection) from the wall upwards."""
    steps = steps or [(0.18, 0.06), (0.12, 0.16), (0.10, 0.30), (0.22, 0.55), (0.10, 0.62)]
    zc = z
    for dz, pr in steps:
        band(mb, ring, zc, zc + dz * scale, pr * scale, mat)
        zc += dz * scale
    return zc


def frustum_ring(ring, k, c=None):
    if c is None:
        cx = sum(x for x, _ in ring) / len(ring)
        cy = sum(y for _, y in ring) / len(ring)
    else:
        cx, cy = c
    return [(cx + (x - cx) * k, cy + (y - cy) * k) for x, y in ring]


# ---------------------------------------------------------------- surfaces of revolution
def lathe(mb, c, profile, n, mat, rot=0.0, cap_top=True, cap_bottom=False, mats=None):
    """Surface of revolution around the vertical through c: profile [(r, z)] bottom to top, an n-gon section whose
    apothem is r (n=4 gives a square of half width r, rot turns it). mats: a material per profile segment."""
    k = 1.0 / math.cos(math.pi / n)
    ang = [rot + math.pi / n + 2 * math.pi * i / n for i in range(n)]
    cx, cy = c[0], c[1]

    def ringpts(r, z):
        return [Vector((cx + r * k * math.cos(a), cy + r * k * math.sin(a), z)) for a in ang]
    rings = [ringpts(r, z) for r, z in profile]
    for j in range(len(profile) - 1):
        m = mats[j] if mats else mat
        (r0, z0), (r1, z1) = profile[j], profile[j + 1]
        A, B = rings[j], rings[j + 1]
        for i in range(n):
            i2 = (i + 1) % n
            mid = (A[i] + A[i2] + B[i] + B[i2]) / 4
            out = Vector((mid.x - cx, mid.y - cy, 0))
            # outward and, where the profile narrows or widens, up or down
            want = out.normalized() * abs(z1 - z0) + UP * (r0 - r1) if out.length > 1e-9 else UP * (1 if r0 > r1 else -1)
            if r0 < 1e-6 and r1 < 1e-6:
                continue
            if r0 < 1e-6:
                face(mb, [A[i], B[i], B[i2]], m, want)
            elif r1 < 1e-6:
                face(mb, [A[i], A[i2], B[i]], m, want)
            else:
                face(mb, [A[i], A[i2], B[i2], B[i]], m, want)
    if cap_top and profile[-1][0] > 1e-6:
        face(mb, rings[-1], mats[-1] if mats else mat, UP)
    if cap_bottom and profile[0][0] > 1e-6:
        face(mb, rings[0], mats[0] if mats else mat, -UP)


def sphere(mb, c, r, mat, n=12, rings=6):
    prof = [(r * math.sin(math.pi * i / rings), c[2] - r * math.cos(math.pi * i / rings)) for i in range(rings + 1)]
    lathe(mb, c, prof, n, mat, cap_top=False)


def cylinder(mb, c, r, z0, z1, mat, n=12, top=True, bottom=False):
    lathe(mb, c, [(r, z0), (r, z1)], n, mat, cap_top=top, cap_bottom=bottom)


def bell_profile(r0, r1, z0, z1, n=8, kind='ogee'):
    """Profile points of a baroque cap from radius r0 at z0 to r1 at z1: 'ogee' (convex then concave), 'bell'
    (concave then convex), 'dome' (quarter ellipse)."""
    out = []
    for i in range(n + 1):
        t = i / n
        if kind == 'dome':
            r = r1 + (r0 - r1) * math.cos(t * math.pi / 2)
            z = z0 + (z1 - z0) * math.sin(t * math.pi / 2)
        elif kind == 'bell':
            s = 0.5 - 0.5 * math.cos(math.pi * t)
            r = r0 + (r1 - r0) * (0.6 * s + 0.4 * t * t)
            z = z0 + (z1 - z0) * t
        else:   # ogee: bulges out first, then pulls in
            r = r0 + (r1 - r0) * t + (r0 - r1) * 0.22 * math.sin(math.pi * t) * (1 - t) * 2.0
            z = z0 + (z1 - z0) * (0.5 - 0.5 * math.cos(math.pi * t))
        out.append((max(r, 0.0), z))
    return out


# ---------------------------------------------------------------- roofs
def rect_of(ring):
    """Oriented rectangle around a ring: centre, long axis (unit), half length, half width."""
    from shapely.geometry import Polygon
    r = Polygon(ring).minimum_rotated_rectangle
    cs = list(r.exterior.coords)[:4]
    e0 = Vector(cs[1]) - Vector(cs[0])
    e1 = Vector(cs[2]) - Vector(cs[1])
    c = sum((Vector(p) for p in cs), Vector((0, 0))) / 4
    if e0.length >= e1.length:
        return c, e0.normalized(), e0.length / 2, e1.length / 2
    return c, e1.normalized(), e1.length / 2, e0.length / 2


def roof(mb, c, ax, hl, hw, z, rise, mat, kind='hip', over=0.3, gable_mat=None, hip_k=None):
    """Roof over an oriented rectangle: 'gable' (ridge along ax, vertical gable ends in gable_mat), 'hip' (hip ends),
    'pyramid', 'mansard' (säteritak: steep lower slope, a low vertical step, then a flat hip)."""
    ax = Vector((ax[0], ax[1], 0)).normalized()
    ay = Vector((-ax.y, ax.x, 0))
    c = Vector((c[0], c[1], z))
    L, W = hl + over, hw + over
    corners = [c - ax * L - ay * W, c + ax * L - ay * W, c + ax * L + ay * W, c - ax * L + ay * W]
    top = c + UP * rise
    if kind == 'pyramid':
        for i in range(4):
            face(mb, [corners[i], corners[(i + 1) % 4], top], mat, (corners[i] + corners[(i + 1) % 4]) / 2 - c + UP)
        return
    if kind == 'gable':
        r0, r1 = top - ax * L, top + ax * L
        face(mb, [corners[0], corners[1], r1, r0], mat, -ay + UP)
        face(mb, [corners[2], corners[3], r0, r1], mat, ay + UP)
        gm = gable_mat if gable_mat is not None else mat
        g0 = [c - ax * hl - ay * hw, c - ax * hl + ay * hw, top - ax * hl]
        g1 = [c + ax * hl - ay * hw, c + ax * hl + ay * hw, top + ax * hl]
        face(mb, g0, gm, -ax)
        face(mb, g1, gm, ax)
        # the overhang's underside at the gable ends is left open: never seen from the street at this scale
        return
    if kind == 'mansard':
        k1 = 0.55
        zb = rise * 0.62
        inner = [c - ax * (L - W * k1) - ay * W * (1 - k1), c + ax * (L - W * k1) - ay * W * (1 - k1),
                 c + ax * (L - W * k1) + ay * W * (1 - k1), c - ax * (L - W * k1) + ay * W * (1 - k1)]
        inner = [p + UP * zb for p in inner]
        for i in range(4):
            j = (i + 1) % 4
            face(mb, [corners[i], corners[j], inner[j], inner[i]], mat, (corners[i] + corners[j]) / 2 - c + UP * 0.6)
        lip = [p + UP * 0.35 for p in inner]
        for i in range(4):
            j = (i + 1) % 4
            face(mb, [inner[i], inner[j], lip[j], lip[i]], mat, (inner[i] + inner[j]) / 2 - c)
        cc = c + UP * (zb + 0.35)
        roof(mb, (cc.x, cc.y), ax, hl - W * k1 + over * 0, hw * (1 - k1) + over * (1 - k1) - over, cc.z, rise - zb - 0.35, mat, 'hip', over=0.0)
        return
    hk = hip_k if hip_k is not None else min(W, L * 0.999)
    r0, r1 = top - ax * (L - hk), top + ax * (L - hk)
    face(mb, [corners[0], corners[1], r1, r0], mat, -ay + UP)
    face(mb, [corners[2], corners[3], r0, r1], mat, ay + UP)
    face(mb, [corners[1], corners[2], r1], mat, ax + UP)
    face(mb, [corners[3], corners[0], r0], mat, -ax + UP)


# ---------------------------------------------------------------- facades
class Wall:
    """A wall segment a -> b (plan), outward normal on the right (CCW footprints)."""

    def __init__(s, a, b):
        s.F = P.Frame(a, b)
        s.L = s.F.L

    def p(s, u, z, d=0.0):
        return s.F.p(u, z, d)


def wall_holes(mb, W, u0, u1, z0, z1, holes, mat, d=0.0):
    """Flat wall area (u0..u1, z0..z1) at depth d with holes [(u, z) loops]."""
    P.poly2d(mb, W.F, P.rect(u0, z0, u1, z1), holes, d, mat)


def opening(mb, W, hole, depth, reveal_mat, back_mat, d=0.0):
    """Reveal around a hole and a back face (glass or a door) at depth."""
    P.reveal(mb, W.F, hole, d - depth, d, reveal_mat)
    P.poly2d(mb, W.F, hole, [], d - depth, back_mat)


def window(mb, W, uc, w, z0, h, head='flat', depth=0.18, d=0.0, bars=True, surround=None, pediment=None, sill=True,
           wall_mat=None, glass_only=False):
    """A window centred at uc: the hole itself is returned (to be cut from the wall by the caller), the reveal,
    glazing and frame, plus an optional stone surround (width) and pediment ('tri', 'seg', 'cornice')."""
    u0, u1 = uc - w / 2, uc + w / 2
    if head == 'arch':
        hole = P.arch_pts(uc, w, z0, z0 + h - w / 2, n=10)
    elif head == 'seg':
        r = w * 0.9
        rise = r - math.sqrt(r * r - (w / 2) ** 2)
        hole = [(u0, z0), (u1, z0), (u1, z0 + h - rise)]
        for i in range(1, 8):
            a = math.asin((w / 2) / r) * (1 - 2 * i / 8)
            hole.append((uc + r * math.sin(a), z0 + h - rise - (r - rise) + r * math.cos(a)))
        hole.append((u0, z0 + h - rise))
    elif head == 'pointed':
        hole = pointed_pts(uc, w, z0, z0 + h - w * 0.866)
    elif head == 'round':
        hole = [(uc + w / 2 * math.cos(2 * math.pi * i / 16), z0 + w / 2 + w / 2 * math.sin(2 * math.pi * i / 16)) for i in range(16)]
    else:
        hole = P.rect(u0, z0, u1, z0 + h)
    fm = K['frame']
    P.reveal(mb, W.F, hole, d - depth, d, K['trim'] if surround else (wall_mat if wall_mat is not None else K['plaster']))
    P.poly2d(mb, W.F, hole, [], d - depth - 0.03, K['glass'])
    if bars and not glass_only:
        fw = 0.06
        zt = z0 + h if head == 'flat' else z0 + h - (w / 2 if head == 'arch' else 0)
        dd0, dd1 = d - depth - 0.02, d - depth + 0.03
        P.fbox(mb, W.F, uc - 0.03, uc + 0.03, z0, min(zt, z0 + h) - 0.02, dd0, dd1, fm)
        nb = 2 if h > 1.4 else 1
        for k in range(1, nb + 1):
            zb = z0 + (min(zt, z0 + h) - z0) * k / (nb + 1)
            P.fbox(mb, W.F, u0 + 0.02, u1 - 0.02, zb - 0.025, zb + 0.025, dd0, dd1, fm)
        P.fbox(mb, W.F, u0, u1, z0, z0 + fw, dd0, dd1, fm)
        if head == 'flat':
            P.fbox(mb, W.F, u0, u1, z0 + h - fw, z0 + h, dd0, dd1, fm)
            P.fbox(mb, W.F, u0, u0 + fw, z0, z0 + h, dd0, dd1, fm)
            P.fbox(mb, W.F, u1 - fw, u1, z0, z0 + h, dd0, dd1, fm)
    if surround:
        sw = surround
        sm = K['trim']
        top_z = max(z for _, z in hole)
        P.fbox(mb, W.F, u0 - sw, u0, z0, top_z, d, d + 0.06, sm)
        P.fbox(mb, W.F, u1, u1 + sw, z0, top_z, d, d + 0.06, sm)
        if head == 'flat':
            P.fbox(mb, W.F, u0 - sw, u1 + sw, top_z, top_z + sw, d, d + 0.06, sm)
    if sill:
        P.fbox(mb, W.F, u0 - 0.08, u1 + 0.08, z0 - 0.09, z0, d, d + 0.10, K['trim'] if surround else K['metal'])
    if pediment:
        top_z = max(z for _, z in hole) + (surround or 0.0)
        pw = w + 2 * (surround or 0.1) + 0.3
        P.fbox(mb, W.F, uc - pw / 2, uc + pw / 2, top_z, top_z + 0.14, d, d + 0.16, K['trim'])
        if pediment == 'tri':
            a, b, t = W.p(uc - pw / 2, top_z + 0.14, 0.16 + d), W.p(uc + pw / 2, top_z + 0.14, 0.16 + d), W.p(uc, top_z + 0.14 + pw * 0.22, 0.16 + d)
            face(mb, [a, b, t], K['trim'], W.F.n)
            a2, b2, t2 = W.p(uc - pw / 2, top_z + 0.14, d), W.p(uc + pw / 2, top_z + 0.14, d), W.p(uc, top_z + 0.14 + pw * 0.22, d)
            face(mb, [a2, a, t, t2], K['trim'], (W.F.n * 0.3 - W.F.t + UP).normalized())
            face(mb, [b, b2, t2, t], K['trim'], (W.F.n * 0.3 + W.F.t + UP).normalized())
        elif pediment == 'seg':
            pts_f, pts_b = [], []
            for i in range(9):
                a = math.pi * i / 8
                u = uc - pw / 2 * math.cos(a)
                z = top_z + 0.14 + pw * 0.16 * math.sin(a)
                pts_f.append(W.p(u, z, d + 0.16))
                pts_b.append(W.p(u, z, d))
            face(mb, [W.p(uc - pw / 2, top_z + 0.14, d + 0.16)] + pts_f[1:-1] + [W.p(uc + pw / 2, top_z + 0.14, d + 0.16)], K['trim'], W.F.n)
            for i in range(8):
                face(mb, [pts_f[i], pts_f[i + 1], pts_b[i + 1], pts_b[i]], K['trim'], UP)
    return hole


def pointed_pts(uc, w, z_bot, spring, n=8):
    """A gothic (equilateral) pointed arch: two arcs of radius w from the springing line."""
    r = w
    pts = [(uc - w / 2, z_bot), (uc + w / 2, z_bot), (uc + w / 2, spring)]
    a_top = math.acos(0.5)
    for i in range(1, n + 1):          # right arc, centre at the left springer
        a = a_top * i / n
        pts.append((uc - w / 2 + r * math.cos(a), spring + r * math.sin(a)))
    for i in range(n - 1, 0, -1):      # left arc, centre at the right springer
        a = a_top * i / n
        pts.append((uc + w / 2 - r * math.cos(a), spring + r * math.sin(a)))
    pts.append((uc - w / 2, spring))
    return pts


def facade_grid(mb, W, z0, z1, axes, rows, wall_mat, skip=lambda i, r: False, extra_holes=None, d=0.0):
    """A wall from z0 to z1 with a grid of windows: axes = list of u centres, rows = list of dicts
    (z, h, w, head, surround, pediment). Returns the holes so other parts can be cut too."""
    holes = list(extra_holes or [])
    for ri, r in enumerate(rows):
        for i, uc in enumerate(axes):
            if skip(i, ri):
                continue
            ped = r.get('pediment')
            if callable(ped):
                ped = ped(i)
            holes.append(window(mb, W, uc, r['w'], r['z'], r['h'], head=r.get('head', 'flat'), depth=r.get('depth', 0.2),
                                d=d, surround=r.get('surround'), pediment=ped, wall_mat=wall_mat, sill=r.get('sill', True)))
    wall_holes(mb, W, 0.0, W.L, z0, z1, holes, wall_mat, d)
    return holes


def axes_even(L, n, margin):
    if n <= 0:
        return []
    if n == 1:
        return [L / 2]
    step = (L - 2 * margin) / (n - 1)
    return [margin + i * step for i in range(n)]


def balustrade(mb, ring, z, h, mat, step=0.32, post_every=3.2, closed=True, pts_mat=None):
    """Balusters, a base and a top rail along a ring (or an open polyline), pedestals every post_every metres."""
    pts = ring_ccw(ring) if closed else list(ring)
    segs = list(zip(pts, pts[1:] + (pts[:1] if closed else [])))
    for a, b in segs:
        W = Wall(a, b)
        if W.L < 0.4:
            continue
        P.fbox(mb, W.F, 0, W.L, z, z + 0.16, -0.25, 0.05, mat)
        P.fbox(mb, W.F, 0, W.L, z + h - 0.14, z + h, -0.3, 0.08, mat)
        n = max(1, int(W.L / step))
        npost = max(1, round(W.L / post_every))
        posts = [W.L * k / npost for k in range(npost + 1)]
        for k in range(n):
            u = (k + 0.5) * W.L / n
            if min(abs(u - q) for q in posts) < 0.3:
                continue
            P.fbox(mb, W.F, u - 0.06, u + 0.06, z + 0.16, z + h - 0.14, -0.16, -0.04, mat)
        for q in posts:
            P.fbox(mb, W.F, max(0, q - 0.22), min(W.L, q + 0.22), z + 0.16, z + h - 0.14, -0.27, 0.07, pts_mat if pts_mat is not None else mat)


def pilaster(mb, W, uc, w, z0, z1, mat, proj=0.12, capital=True):
    P.fbox(mb, W.F, uc - w / 2, uc + w / 2, z0, z1, 0.0, proj, mat)
    if capital:
        P.fbox(mb, W.F, uc - w / 2 - 0.08, uc + w / 2 + 0.08, z1 - 0.35, z1, 0.0, proj + 0.08, mat)
        P.fbox(mb, W.F, uc - w / 2 - 0.06, uc + w / 2 + 0.06, z0, z0 + 0.3, 0.0, proj + 0.06, mat)


def column(mb, xy, r, z0, z1, mat, n=12):
    """A round column with a square plinth, a torus-like base step and a capital block."""
    box(mb, xy, (1, 0), None, r * 1.35, r * 1.35, z0, z0 + 0.3, mat)
    lathe(mb, xy, [(r * 1.18, z0 + 0.3), (r * 1.1, z0 + 0.45), (r, z0 + 0.55), (r * 0.86, z1 - 0.45), (r * 1.05, z1 - 0.3), (r * 1.25, z1 - 0.25)],
          n, mat, cap_top=True)
    box(mb, xy, (1, 0), None, r * 1.35, r * 1.35, z1 - 0.25, z1, mat)


def rustication(mb, W, u0, u1, z0, z1, course, mat, holes=(), proj=0.06, gap=0.035):
    """Horizontal rusticated courses (blocks with grooves) over a wall area, skipping holes' u-ranges."""
    z = z0
    spans = []
    for h in holes:
        us = [u for u, _ in h]
        zs = [zz for _, zz in h]
        spans.append((min(us), max(us), min(zs), max(zs)))
    while z < z1 - 1e-3:
        zt = min(z1, z + course)
        cuts = [(a - 0.02, b + 0.02) for a, b, c0, c1 in spans if c0 < zt and c1 > z]
        segs = P.subtract_intervals((u0, u1), cuts)
        for a, b in segs:
            if b - a > 0.05:
                P.fbox(mb, W.F, a, b, z, zt - gap, 0.0, proj, mat)
        z = zt


def gable_wall(mb, W, ze, outline, mat, d=0.0):
    """A gable wall above the eave: outline [(u, z)] from (0, ze) over the top to (L, ze)."""
    P.poly2d(mb, W.F, outline, [], d, mat)


def statue_figure(mb, c, h, mat, facing=(0, -1)):
    """A rough standing figure of height h on c (x, y, z): enough to read as a statue on a roof or plinth."""
    x, y, z = c
    f = Vector((facing[0], facing[1], 0)).normalized()
    lathe(mb, (x, y), [(0.22 * h / 2, z), (0.17 * h / 2, z + 0.45 * h), (0.2 * h / 2, z + 0.62 * h), (0.24 * h / 2, z + 0.78 * h),
                       (0.1 * h / 2, z + 0.82 * h), (0.0, z + 0.83 * h)], 6, mat)
    sphere(mb, (x, y, z + 0.9 * h), 0.075 * h, mat, n=6, rings=4)
