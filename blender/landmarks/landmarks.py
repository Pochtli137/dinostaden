"""The landmarks of Stadsholmen as their own models, in place of the OSM blocks (docs/stan-landmarken.md).

Imported by the tile build (blender/city_build.py, see the integration notes in the doc) and by
blender/landmarks/preview.py (Cycles renders next to a reference photo, the GLBs and the placement file).

    REPLACED            OSM ids (outlines and their carved pieces) the pilot must not build: the landmark replaces them
    TILE_OF[id]         the tile the landmark is built in (the tile of its main OSM building)
    for_tile(tid)       the landmarks of a tile
    build(id)           the landmark's objects in the current scene, made with the pilot's material slots and the
                        colour attributes convert_object() reads, in the plan frame (x east, y north, z up)
    build_low(id)       a cheap version for the island silhouette (blocks, roofs, the towers' outline)
    attach(...)         build(), convert, join and split into the slice's tiers, for city_build.py

Every measure comes from OSM (blender/cache/city_plan.json, building parts) unless a comment says otherwise; the
details (windows, cornices, the towers' stages) are read off the reference photos listed in REG and in
src_assets/landmarks/refs/refs.json and src_assets/utseende/commons/downloaded.json.
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BL = os.path.dirname(HERE)
ROOT = os.path.dirname(BL)
if BL not in sys.path:
    sys.path.insert(0, BL)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import bpy                                   # noqa: E402
from mathutils import Vector                 # noqa: E402
import kit                                   # noqa: E402
from kit import K, Part, Wall, face, prism, box, lathe, roof, band, cornice, balustrade, window, wall_holes, hexc, pilaster  # noqa: E402,F401
import junotappan as JUNO                     # noqa: E402  Junotäppan och Storkyrkoskolan (2026-11-21)
import munkbro_slussen as MSL                 # noqa: E402  Munkbroleden, viadukten och Slussen (2026-12-05)
import tunnelbanan as TBANA                   # noqa: E402  Gamla stans tunnelbanestation, stängd (2026-12-01)

P = kit.P
PLAN = json.load(open(os.path.join(BL, 'cache', 'regions', os.environ['DINO_REGION'], 'city_plan.json') if os.environ.get('DINO_REGION')
                       else os.path.join(BL, 'cache', 'city_plan.json')))   # another island: tools/slice/regions.py
PARTS = {p['id']: p for p in PLAN['parts']}
OUTL = {o['id']: o for o in PLAN['outlines']}
UP = Vector((0, 0, 1))
# Storkyrkan's church room, when laid (tools/slice/storkyrkan.py): the door through the tower's west wall
_KY = os.path.join(BL, 'cache', 'storkyrkan.json')
KYRKA = json.load(open(_KY)) if os.path.exists(_KY) and not os.environ.get('DINO_REGION') else None

# colours (sRGB). Where a photo was read, the file is named; 'gissning' where none was.
WHITE = (0.94, 0.93, 0.90)
GOLD = (0.86, 0.66, 0.30)
COPPER_GREEN = (0.36, 0.55, 0.47)       # patinated copper, Tyska kyrkan spire (Werner 2019, Lenz 2022)
COPPER_DARK = (0.27, 0.40, 0.35)        # older, darker patina on large roofs (skyline photo, BrightColours 2010)
SANDSTONE = (0.76, 0.70, 0.60)


class Local:
    """A local frame on the plan: u along the angle, v to its left."""

    def __init__(s, origin, ang_deg):
        a = math.radians(ang_deg)
        s.o = Vector(origin)
        s.ex = Vector((math.cos(a), math.sin(a)))
        s.ey = Vector((-math.sin(a), math.cos(a)))

    def __call__(s, u, v):
        p = s.o + s.ex * u + s.ey * v
        return (p.x, p.y)

    def ring(s, u0, v0, u1, v1):
        return [s(u0, v0), s(u1, v0), s(u1, v1), s(u0, v1)]

    def wall(s, u0, v0, u1, v1):
        return Wall(s(u0, v0), s(u1, v1))

    def p3(s, u, v, z):
        x, y = s(u, v)
        return Vector((x, y, z))


def ccw_walls(Lf, u0, v0, u1, v1):
    """The four outward walls of a local rectangle: south (v0), east (u1), north (v1), west (u0)."""
    return dict(s=Lf.wall(u0, v0, u1, v0), e=Lf.wall(u1, v0, u1, v1), n=Lf.wall(u1, v1, u0, v1), w=Lf.wall(u0, v1, u0, v0))


# ================================================================ Storkyrkan
def storkyrkan(low=False):
    """Storkyrkan, way 8049504. Parts: nave 1551038616 (26 m, gable 5.5 m), north aisle 1551038617 (18.5 m, skillion
    3 m), south aisle 1551038618 (17.5 m), tower 164754297 (49.5 m with a 5.5 m cap), lantern 1551038619 (44 to 63 m,
    10 m roof), annex 1552193340 (12.5 m). Colours and the east front after the 2025 photo (ArildV, CC BY-SA 4.0):
    pink walls, white pilasters and cornices, the lantern painted red brown. The Herzog 2016 and Holmstad 2013 photos
    show the older ochre tower with green copper: the renovation between them is seen, not documented."""
    Lf = Local((-51.2, 65.1), 15.1)
    PINK = (0.90, 0.66, 0.58)
    CAP = (0.44, 0.22, 0.18)
    wallp = Part('lm_storkyrkan_walls', tint=PINK, trim=WHITE, base=(0.60, 0.48, 0.45), roof=COPPER_DARK, frame=(0.20, 0.20, 0.20), door=(0.30, 0.20, 0.12))
    capp = Part('lm_storkyrkan_cap', tint=CAP, trim=CAP, roof=CAP, frame=WHITE)
    mb, cb = wallp.mb, capp.mb
    U0, U1 = 0.0, 66.4
    VS, VN = -8.1, 32.0          # aisles' outer walls
    EAS, EAN, ENAVE = 14.5, 15.5, 20.5
    ZR = 26.0
    if low:
        prism(mb, Lf.ring(U0, VS, U1, 0), 0, EAS, K['plaster'])
        prism(mb, Lf.ring(U0, 24, U1, VN), 0, EAN, K['plaster'])
        prism(mb, Lf.ring(U0, 0, U1, 24), 0, ENAVE, K['plaster'])
        roof(mb, Lf(33.2, 12), Lf.ex, 33.2, 12, ENAVE, ZR - ENAVE, K['roofmetal'], 'gable', over=0.2, gable_mat=K['plaster'])
        prism(mb, Lf.ring(-1.8, 4.0, 13.3, 20.9), 0, 41.0, K['plaster'])
        c = Lf(5.75, 12.45)
        lathe(cb, c, [(3.7, 40.5), (3.7, 44.9), (2.45, 44.9), (2.45, 53.3)] + kit.bell_profile(2.45, 0.45, 53.3, 56.7, 4, 'dome') + [(0.3, 57.0), (0.05, 65.6)], 8, K['roofmetal'], rot=math.radians(15.1))
        return [wallp, capp]
    # ---- aisles and nave walls
    W = ccw_walls(Lf, U0, VS, U1, VN)
    bay = (U1 - 14.0) / 6          # six bays east of the tower (the tower's mass covers the first 14 m)
    axes = [14.0 + bay * (i + 0.5) for i in range(6)]
    for key, eave in (('s', EAS), ('n', EAN)):
        w = W[key]
        uu = axes if key == 's' else [w.L - a for a in axes]
        holes = []
        for uc in uu:
            holes.append(tracery_window(mb, w, uc, 2.9, 3.6, 9.4))
        wall_holes(mb, w, 0.0, w.L, 0.0, eave, holes, K['plaster'])
        # buttress pilasters between the bays, white, with a stepped top
        edges = [14.0 + bay * i for i in range(7)]
        for ue in (edges if key == 's' else [w.L - e for e in edges]):
            buttress(mb, w, ue, eave)
        P.fbox(mb, w.F, 0.0, w.L, 0.0, 1.1, 0.0, 0.12, K['rustic'])
        band_wall(mb, w, eave - 0.7, K['trim'])
    # west walls of the aisles (towards Trångsund), plain with one window each
    for (v0, v1, eave) in ((VS, 4.0, EAS), (20.9, VN, EAN)):
        w = Lf.wall(U0, v1, U0, v0)                 # faces west
        holes = [window(mb, w, w.L / 2, 2.2, 5.0, 6.5, head='pointed', depth=0.3, surround=0.2)] if w.L > 5 else []
        wall_holes(mb, w, 0.0, w.L, 0.0, eave, holes, K['plaster'])
        band_wall(mb, w, eave - 0.7, K['trim'])
    # the nave's west wall beside the tower, and its flat roof between the tower and the nave roof
    for v0, v1 in ((4.0, 0.0), (24.0, 20.9)):
        w = Lf.wall(U0, v0, U0, v1)
        wall_holes(mb, w, 0.0, w.L, 0.0, ENAVE, [], K['plaster'])
        band_wall(mb, w, ENAVE - 0.6, K['trim'])
    for v0, v1 in ((0.0, 4.0), (20.9, 24.0)):
        face(mb, [Lf.p3(U0, v0, ENAVE), Lf.p3(13.3, v0, ENAVE), Lf.p3(13.3, v1, ENAVE), Lf.p3(U0, v1, ENAVE)], K['roofmetal'], UP)
    # clerestory strips above the aisle roofs, and the aisles' skillion roofs up to them
    for v, zlo in ((0.0, EAS + 3.0), (24.0, EAN + 3.0)):
        w = Wall(Lf(13.3, v), Lf(U1, v)) if v == 0.0 else Wall(Lf(U1, v), Lf(13.3, v))   # outward: -v, +v
        wall_holes(mb, w, 0.0, w.L, zlo - 0.5, ENAVE, [], K['plaster'])
        band_wall(mb, w, ENAVE - 0.6, K['trim'])
    for (vo, vi, eo, ei) in ((VS, 0.0, EAS, EAS + 3.0), (VN, 24.0, EAN, EAN + 3.0)):
        a, b = Lf.p3(U0, vo, eo + 0.2), Lf.p3(U1, vo, eo + 0.2)
        c, d = Lf.p3(U1, vi, ei), Lf.p3(U0, vi, ei)
        face(mb, [a, b, c, d], K['roofmetal'], UP)
        # wrought iron railing on the aisle's cornice
        rail(mb, Lf, [(U0 + 14.5, vo + (0.25 if vo > 0 else -0.25)), (U1 - 0.6, vo + (0.25 if vo > 0 else -0.25))], eo + 0.2, 1.1)
    # nave roof, ridge along the church, west end against the tower, east end behind the front's gable
    roof(mb, Lf(39.85, 12.0), Lf.ex, 26.55, 12.0, ENAVE, ZR - ENAVE, K['roofmetal'], 'gable', over=0.25, gable_mat=K['plaster'])
    # ---- the east front (towards Slottsbacken)
    east_front(mb, Lf, U1, VS, VN, EAS, EAN, ENAVE)
    # ---- annex at the south west (part 1552193340, 12.5 m, pyramid 3 m)
    ring = PARTS[1552193340]['poly'][:-1]
    prism(mb, ring, 0.0, 9.5, K['plaster'], top=False)
    c, ax, hl, hw = kit.rect_of(ring)
    roof(mb, c, ax, hl, hw, 9.5, 3.0, K['roofmetal'], 'hip', over=0.3)
    # ---- the tower
    tower_storkyrkan(mb, cb, Lf)
    return [wallp, capp]


def buttress(mb, w, uc, eave, wd=1.6, depth=1.3):
    """A buttress (strävpelare) as on Storkyrkan's long sides: pink, white edges, stepping back twice to the eave."""
    steps = [(0.0, eave * 0.45, depth), (eave * 0.45, eave * 0.8, depth * 0.7), (eave * 0.8, eave - 0.7, depth * 0.4)]
    for z0, z1, d in steps:
        P.fbox(mb, w.F, uc - wd / 2, uc + wd / 2, z0, z1, 0.0, d, K['plaster'])
        P.fbox(mb, w.F, uc - wd / 2 - 0.02, uc - wd / 2 + 0.25, z0, z1, 0.0, d + 0.02, K['trim'])
        P.fbox(mb, w.F, uc + wd / 2 - 0.25, uc + wd / 2 + 0.02, z0, z1, 0.0, d + 0.02, K['trim'])
        P.fbox(mb, w.F, uc - wd / 2 - 0.05, uc + wd / 2 + 0.05, z1 - 0.3, z1, 0.0, d + 0.06, K['trim'])
    P.fbox(mb, w.F, uc - wd / 2 - 0.05, uc + wd / 2 + 0.05, 0.0, 1.1, 0.0, depth + 0.08, K['rustic'])


def band_wall(mb, w, z, mat, h=0.7, proj=0.35):
    P.fbox(mb, w.F, -0.2, w.L + 0.2, z, z + h * 0.4, 0.0, proj * 0.5, mat)
    P.fbox(mb, w.F, -0.3, w.L + 0.3, z + h * 0.4, z + h, 0.0, proj, mat)


def rail(mb, Lf, pts, z, h, mat=None, step=0.14):
    """A wrought iron railing: posts, two rails, thin bars (metal), along local (u, v) points."""
    mat = K['metal'] if mat is None else mat
    for (u0, v0), (u1, v1) in zip(pts, pts[1:]):
        w = Wall(Lf(u0, v0), Lf(u1, v1))
        P.fbox(mb, w.F, 0, w.L, z + h - 0.05, z + h, -0.03, 0.03, mat, skip_back=False)
        P.fbox(mb, w.F, 0, w.L, z + 0.08, z + 0.12, -0.02, 0.02, mat, skip_back=False)
        n = max(1, int(w.L / step))
        for k in range(n + 1):
            u = w.L * k / n
            th = 0.035 if k % 12 else 0.07
            P.fbox(mb, w.F, u - th / 2, u + th / 2, z, z + h, -th / 2, th / 2, mat, skip_back=False)


def east_front(mb, Lf, U1, VS, VN, EAS, EAN, ENAVE):
    """The baroque east front towards Slottsbacken, five sections read off the 2025 photo (ArildV): the aisles' (top
    17.5 m, railing), the nave's side bays (top 24 m, railing, a pointed and a small arched window), and the centre
    (portal with the bronze plaque, rose window, curved pediment to 30 m with a cross). Heights scaled from the photo
    with the gable top at 30 m [extrapolation]; the widths follow OSM (aisles 8 m, nave 24 m)."""
    w = Wall(Lf(U1, VS), Lf(U1, VN))          # u along the front from south to north, normal east
    L = w.L
    A1, B1, C0, C1, B2, A2 = 8.1, 15.4, 15.4, 24.7, 32.1, L       # section edges
    cu = (C0 + C1) / 2
    ZA, ZB_, ZC, ZTOP = 17.5, 24.0, 25.5, 31.0
    holes = []
    # rose window
    rc, rr = 14.7, 2.5
    rose = [(cu + rr * math.cos(2 * math.pi * i / 24), rc + rr * math.sin(2 * math.pi * i / 24)) for i in range(24)]
    holes.append(rose)
    P.reveal(mb, w.F, rose, -0.5, 0.0, K['trim'])
    P.poly2d(mb, w.F, rose, [], -0.5, K['glass'])
    for k in range(8):   # tracery spokes
        a = math.pi * k / 8
        p0 = w.p(cu - rr * math.cos(a), rc - rr * math.sin(a), -0.42)
        p1 = w.p(cu + rr * math.cos(a), rc + rr * math.sin(a), -0.42)
        d = (p1 - p0).normalized()
        side = d.cross(w.F.n).normalized() * 0.06
        face(mb, [p0 - side, p1 - side, p1 + side, p0 + side], K['trim'], w.F.n)
    lathe_ring_on_wall(mb, w, cu, rc, rr, rr + 0.45, 0.2, K['trim'])
    # portal: a dark door, the bronze plaque above it, a white frame with a pediment
    door = P.rect(cu - 1.3, 0.0, cu + 1.3, 3.9)
    holes.append(door)
    P.reveal(mb, w.F, door, -0.5, 0.0, K['trim'])
    P.poly2d(mb, w.F, door, [], -0.5, K['door'])
    P.fbox(mb, w.F, cu - 1.25, cu + 1.25, 4.3, 8.6, 0.0, 0.08, K['bronze'])
    for s_ in (-1, 1):
        P.fbox(mb, w.F, cu + s_ * 1.75 - 0.35, cu + s_ * 1.75 + 0.35, 0.0, 9.3, 0.0, 0.32, K['trim'])
    P.fbox(mb, w.F, cu - 2.4, cu + 2.4, 9.3, 9.7, 0.0, 0.42, K['trim'])
    a_, b_, t_ = w.p(cu - 2.4, 9.7, 0.4), w.p(cu + 2.4, 9.7, 0.4), w.p(cu, 10.7, 0.4)
    face(mb, [a_, b_, t_], K['trim'], w.F.n)
    face(mb, [w.p(cu - 2.4, 9.7, 0.0), a_, t_, w.p(cu, 10.7, 0.0)], K['trim'], UP - w.F.t)
    face(mb, [b_, w.p(cu + 2.4, 9.7, 0.0), w.p(cu, 10.7, 0.0), t_], K['trim'], UP + w.F.t)
    # tall pointed windows in the aisles and the side bays, small arched ones above in the side bays
    for uc in ((0 + A1) / 2 + 0.6, (A1 + B1) / 2, (C1 + B2) / 2, (B2 + A2) / 2 - 0.6):
        holes.append(tracery_window(mb, w, uc, 3.0, 4.0, 10.2))
    for uc in ((A1 + B1) / 2, (C1 + B2) / 2):
        holes.append(window(mb, w, uc, 1.5, 18.2, 3.3, head='arch', depth=0.3, surround=0.2))
    holes.append(window(mb, w, cu, 1.7, 22.6, 4.0, head='arch', depth=0.3, surround=0.22))
    # the wall: sections up to their tops, the centre's curved pediment
    top = [(cu + 4.65 * math.cos(math.pi * i / 14), ZC + (ZTOP - ZC) * math.sin(math.pi * i / 14)) for i in range(15)]
    outline = [(0.0, 0.0), (L, 0.0), (L, ZA), (B2, ZA), (B2, ZB_), (C1, ZB_)] + top + [(C0, ZB_), (A1, ZB_), (A1, ZA), (0.0, ZA)]
    P.poly2d(mb, w.F, outline, holes, 0.0, K['plaster'])
    # coping along the pediment's curve
    for (u0, z0), (u1, z1) in zip(top, top[1:]):
        seg = Vector((u1 - u0, z1 - z0))
        nrm = Vector((-seg.y, seg.x)).normalized() * 0.35
        q = [w.p(u0, z0, -0.1), w.p(u1, z1, -0.1), w.p(u1 + nrm.x, z1 + nrm.y, -0.1), w.p(u0 + nrm.x, z0 + nrm.y, -0.1)]
        qf = [x + w.F.n * 0.55 for x in q]
        face(mb, qf, K['trim'], w.F.n)
        face(mb, [q[3], q[2], qf[2], qf[3]], K['trim'], w.F.t * nrm.x + UP * nrm.y)
    # white banded pilasters at the section edges, the wide corner blocks, cornices
    def pil(u0, u1, z1, proj=0.45):
        P.fbox(mb, w.F, u0, u1, 1.0, z1, 0.0, proj, K['trim'])
        z = 1.0
        while z < z1 - 0.8:
            P.fbox(mb, w.F, u0 - 0.04, u1 + 0.04, z + 0.62, z + 0.7, 0.0, proj + 0.03, K['trim'])
            z += 0.7
    P.fbox(mb, w.F, 0.0, 3.2, 1.0, ZA, 0.0, 0.5, K['trim'])
    P.fbox(mb, w.F, L - 3.2, L, 1.0, ZA, 0.0, 0.5, K['trim'])
    for u0, u1, z1 in ((A1 - 0.9, A1 + 0.9, ZB_), (B2 - 0.9, B2 + 0.9, ZB_), (C0 - 1.6, C0 - 0.2, ZC), (C0 + 0.1, C0 + 1.3, ZC),
                       (C1 - 1.3, C1 - 0.1, ZC), (C1 + 0.2, C1 + 1.6, ZC)):
        pil(u0, u1, z1)
    P.fbox(mb, w.F, 0.0, L, 0.0, 1.0, 0.0, 0.55, K['rustic'])
    P.fbox(mb, w.F, -0.25, L + 0.25, ZA - 1.0, ZA, 0.0, 0.62, K['trim'])
    P.fbox(mb, w.F, A1 - 0.5, B2 + 0.5, ZB_ - 1.0, ZB_, 0.0, 0.62, K['trim'])
    P.fbox(mb, w.F, C0 - 1.2, C1 + 1.2, ZC - 0.6, ZC, 0.0, 0.66, K['trim'])
    # the tops of the sections seen from above (the front is a screen wall 0.6 m thick)
    for u0, u1, z in ((0.0, A1, ZA), (B2, L, ZA), (A1, C0, ZB_), (C1, B2, ZB_)):
        face(mb, [w.p(u0, z, 0.0), w.p(u1, z, 0.0), w.p(u1, z, -0.7), w.p(u0, z, -0.7)], K['trim'], UP)
    # the cross
    P.fbox(mb, w.F, cu - 0.09, cu + 0.09, ZTOP + 0.3, ZTOP + 2.6, -0.09, 0.09, K['gold'], skip_back=False)
    P.fbox(mb, w.F, cu - 0.5, cu + 0.5, ZTOP + 1.7, ZTOP + 1.86, -0.09, 0.09, K['gold'], skip_back=False)
    # railings on the aisles' and side bays' tops
    off = -VS
    for v0, v1, z in ((VS + 0.3, VS + A1 - 0.3, ZA), (VS + B2 + 0.3, VN - 0.3, ZA), (VS + A1 + 0.3, VS + C0 - 1.3, ZB_), (VS + C1 + 1.3, VS + B2 - 0.3, ZB_)):
        rail(mb, Lf, [(U1 - 0.35, v0), (U1 - 0.35, v1)], z, 1.1)


def tracery_window(mb, w, uc, wd, z0, h, depth=0.35, mat_frame=None):
    """A tall round-headed church window with gothic tracery: two mullions, a transom, the head's ring."""
    hole = P.arch_pts(uc, wd, z0, z0 + h - wd / 2, n=12)
    P.reveal(mb, w.F, hole, -depth, 0.0, K['trim'])
    P.poly2d(mb, w.F, hole, [], -depth - 0.02, K['glass'])
    fm = K['metal'] if mat_frame is None else mat_frame
    zs = z0 + h - wd / 2
    d0, d1 = -depth - 0.01, -depth + 0.05
    for k in (1, 2):
        u = uc - wd / 2 + wd * k / 3
        P.fbox(mb, w.F, u - 0.05, u + 0.05, z0, zs, d0, d1, K['trim'])
    for k in range(1, 6):
        zz = z0 + (zs - z0) * k / 6
        P.fbox(mb, w.F, uc - wd / 2, uc + wd / 2, zz - 0.025, zz + 0.025, d0, d1, fm)
    for s_ in (-1, 1):   # two small arches over the lights
        c = uc + s_ * wd / 4
        for i in range(8):
            a0, a1 = math.pi * i / 8, math.pi * (i + 1) / 8
            p0 = w.p(c + wd / 4 * math.cos(a0), zs + wd / 4 * math.sin(a0), d1)
            p1 = w.p(c + wd / 4 * math.cos(a1), zs + wd / 4 * math.sin(a1), d1)
            dv = (p1 - p0).normalized().cross(w.F.n) * 0.05
            face(mb, [p0 - dv, p1 - dv, p1 + dv, p0 + dv], K['trim'], w.F.n)
    # surround
    top_z = z0 + h
    P.fbox(mb, w.F, uc - wd / 2 - 0.26, uc - wd / 2, z0, zs, 0.0, 0.08, K['trim'])
    P.fbox(mb, w.F, uc + wd / 2, uc + wd / 2 + 0.26, z0, zs, 0.0, 0.08, K['trim'])
    _arch_band(mb, w, uc, zs, wd / 2, wd / 2 + 0.26, 0.08)
    P.fbox(mb, w.F, uc - wd / 2 - 0.12, uc + wd / 2 + 0.12, z0 - 0.12, z0, 0.0, 0.14, K['trim'])
    return hole


def _arch_band(mb, w, uc, zs, r0, r1, d, n=12):
    for i in range(n):
        a0, a1 = math.pi * i / n, math.pi * (i + 1) / n
        p = [w.p(uc + r0 * math.cos(a0), zs + r0 * math.sin(a0), d), w.p(uc + r1 * math.cos(a0), zs + r1 * math.sin(a0), d),
             w.p(uc + r1 * math.cos(a1), zs + r1 * math.sin(a1), d), w.p(uc + r0 * math.cos(a1), zs + r0 * math.sin(a1), d)]
        face(mb, p, K['trim'], w.F.n)
        face(mb, [w.p(uc + r1 * math.cos(a0), zs + r1 * math.sin(a0), 0.0), w.p(uc + r1 * math.cos(a1), zs + r1 * math.sin(a1), 0.0), p[2], p[1]],
             K['trim'], w.p(uc + math.cos((a0 + a1) / 2), zs + math.sin((a0 + a1) / 2), 0) - w.p(uc, zs, 0))


def lathe_ring_on_wall(mb, w, uc, zc, r0, r1, d, mat, n=20):
    """A flat ring (annulus) standing d out of a wall: a window surround or a scroll's eye."""
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        p = [w.p(uc + r0 * math.cos(a0), zc + r0 * math.sin(a0), d), w.p(uc + r1 * math.cos(a0), zc + r1 * math.sin(a0), d),
             w.p(uc + r1 * math.cos(a1), zc + r1 * math.sin(a1), d), w.p(uc + r0 * math.cos(a1), zc + r0 * math.sin(a1), d)]
        face(mb, p, mat, w.F.n)
        q = [w.p(uc + r1 * math.cos(a0), zc + r1 * math.sin(a0), 0.0), w.p(uc + r1 * math.cos(a1), zc + r1 * math.sin(a1), 0.0)]
        mid = w.p(uc + r1 * math.cos((a0 + a1) / 2), zc + r1 * math.sin((a0 + a1) / 2), 0.0) - w.p(uc, zc, 0.0)
        face(mb, [q[0], q[1], p[2], p[1]], mat, mid)


def tower_storkyrkan(mb, cb, Lf):
    """Tower body to 40.5 m (pink, white corner pilasters, clock faces, belfry openings), a balustrade, then the
    red brown lantern: an octagonal base, the open stage with arches, a dome, the gold orb, cross and crown.
    Heights: body + cap 49.5 (OSM part 164754297), lantern part 44 to 63 m (1551038619); 66 m to the top of the
    weather vane is the commonly given height (Wikipedia, sekundär), the stages between are read off the photos."""
    u0, u1, v0, v1 = -1.8, 13.3, 4.0, 20.9
    ZB = 40.5
    W = ccw_walls(Lf, u0, v0, u1, v1)
    for key, w in W.items():
        holes = []
        # belfry: two tall round arched openings, louvred (dark)
        for uc in (w.L * 0.32, w.L * 0.68):
            hole = P.arch_pts(uc, 2.0, 28.5, 32.0, n=8)
            holes.append(hole)
            P.reveal(mb, w.F, hole, -0.6, 0.0, K['trim'])
            P.poly2d(mb, w.F, hole, [], -0.6, K['door'])
            for k in range(6):
                zz = 28.8 + k * 0.55
                P.fbox(mb, w.F, uc - 0.95, uc + 0.95, zz, zz + 0.12, -0.55, -0.35, K['frame'])
        # the visitors' door at the tower's foot on Trångsund (OSM entrance node 1763582126), open into the church
        # room when tools/slice/storkyrkan.py has laid one (docs/storkyrkan.md): the hole, its reveal through the
        # 0.5 m wall and the portal
        if key == 'w' and KYRKA:
            dc = v1 - KYRKA['door']['v']
            dw, dh = KYRKA['door']['w'] / 2, KYRKA['door']['h']
            hole = P.rect(dc - dw, 0.0, dc + dw, dh)
            holes.append(hole)
            P.reveal(mb, w.F, hole, -0.5, 0.0, K['trim'])
            # the portal round it, tall enough to be seen along Trångsund: dark door leaves and a fanlight in a
            # round-arched recess 3 m wide, a stone surround, pilasters, an entablature and a pediment (photo:
            # Atlantic Chef 2010; the measures are read off it, a guess). The walkable opening stays the game's door.
            pw, ph = 1.5, 4.6
            rec = P.arch_pts(dc, 2 * pw, 0.0, ph, n=12)
            P.poly2d(mb, w.F, rec, [hole], 0.03, K['door'])
            P.fbox(mb, w.F, dc - pw, dc + pw, ph - 0.08, ph + 0.08, 0.03, 0.1, K['stone'])
            for k in range(1, 6):
                a = math.pi * k / 6
                P.fbox(mb, w.F, dc + pw * 0.5 * math.cos(a) - 0.03, dc + pw * 0.5 * math.cos(a) + 0.03, ph + 0.08,
                       ph + 0.08 + pw * 0.9 * math.sin(a), 0.03, 0.07, K['stone'])
            out = P.arch_pts(dc, 2 * pw + 0.9, 0.0, ph, n=12)
            P.poly2d(mb, w.F, out, [rec], 0.2, K['stone'])
            P.reveal(mb, w.F, out, 0.0, 0.2, K['stone'])
            P.reveal(mb, w.F, rec, 0.03, 0.2, K['stone'])
            top = ph + pw + 0.9
            for sg in (-1, 1):
                uu = dc + sg * (pw + 0.95)
                P.fbox(mb, w.F, uu - 0.4, uu + 0.4, 0.0, 0.5, 0.0, 0.42, K['stone'])
                P.fbox(mb, w.F, uu - 0.32, uu + 0.32, 0.5, top, 0.0, 0.32, K['stone'])
            P.fbox(mb, w.F, dc - pw - 1.5, dc + pw + 1.5, top, top + 0.55, 0.0, 0.45, K['stone'])
            ped = [(dc - pw - 1.5, top + 0.55), (dc + pw + 1.5, top + 0.55), (dc, top + 1.75)]
            P.poly2d(mb, w.F, ped, [], 0.35, K['stone'])
            P.reveal(mb, w.F, ped, 0.0, 0.35, K['stone'])
        # a narrow window lower down on the faces that rise free of the church
        if key in ('w', 's', 'n'):
            holes.append(window(mb, w, w.L / 2, 1.4, 21.0, 3.2, head='arch', depth=0.3, surround=0.2))
        z_from = 0.0 if key == 'w' else 15.0
        wall_holes(mb, w, 0.0, w.L, z_from, ZB - 1.4, holes, K['plaster'])
        # clock
        cu, cz = w.L / 2, 36.4
        lathe_ring_on_wall(mb, w, cu, cz, 0.0, 1.55, 0.06, K['metal'], n=20)
        lathe_ring_on_wall(mb, w, cu, cz, 1.55, 1.75, 0.1, K['gold'], n=20)
        for k in range(12):
            a = 2 * math.pi * k / 12
            P.fbox(mb, w.F, cu + 1.25 * math.cos(a) - 0.06, cu + 1.25 * math.cos(a) + 0.06, cz + 1.25 * math.sin(a) - 0.12,
                   cz + 1.25 * math.sin(a) + 0.12, 0.06, 0.09, K['gold'])
        P.fbox(mb, w.F, cu - 0.05, cu + 0.05, cz, cz + 1.0, 0.09, 0.12, K['gold'])
        P.fbox(mb, w.F, cu - 0.05, cu + 0.7, cz - 0.05, cz + 0.05, 0.09, 0.12, K['gold'])
        # white corner pilasters and the cornice
        for uc in (0.8, w.L - 0.8):
            P.fbox(mb, w.F, uc - 0.8, uc + 0.8, z_from, ZB - 1.4, 0.0, 0.3, K['trim'])
        P.fbox(mb, w.F, -0.35, w.L + 0.35, ZB - 1.4, ZB - 0.8, 0.0, 0.35, K['trim'])
        P.fbox(mb, w.F, -0.6, w.L + 0.6, ZB - 0.8, ZB, 0.0, 0.6, K['trim'])
        for zz in (26.5, 34.0):
            P.fbox(mb, w.F, 0.0, w.L, zz, zz + 0.35, 0.0, 0.2, K['trim'])
    ring = Lf.ring(u0 - 0.6, v0 - 0.6, u1 + 0.6, v1 + 0.6)
    kit.tri_fan_poly(mb, [ring], ZB, K['trim'])
    # the red brown balustrade on the platform, and urns with gold tips at the corners
    balustrade(cb, Lf.ring(u0 - 0.3, v0 - 0.3, u1 + 0.3, v1 + 0.3), ZB, 1.15, K['roofmetal'], step=0.3, post_every=3.6)
    c = Lf(5.75, 12.45)
    rot = math.radians(15.1)
    for (uu, vv) in ((u0 + 0.2, v0 + 0.2), (u1 - 0.2, v0 + 0.2), (u1 - 0.2, v1 - 0.2), (u0 + 0.2, v1 - 0.2)):
        q = Lf(uu, vv)
        lathe(cb, q, [(0.35, ZB), (0.35, ZB + 1.3), (0.5, ZB + 1.6), (0.25, ZB + 2.3), (0.08, ZB + 2.6)], 8, K['roofmetal'])
        kit.sphere(cb, (q[0], q[1], ZB + 2.8), 0.18, K['gold'], n=8, rings=4)
    # lantern, slimmer than the OSM part (its 8.6 m is the base): base octagon, balcony, open stage, dome, orb, cross.
    # Widths scaled off the 2025 photo with the clock as 3.5 m [extrapolation, the clock's size is a guess]
    lathe(cb, c, [(3.7, ZB), (3.7, ZB + 3.2), (3.95, ZB + 3.5), (3.95, ZB + 3.8), (2.7, ZB + 4.4)], 8, K['roofmetal'], rot=rot, cap_top=True)
    z0, z1 = ZB + 4.4, ZB + 13.0
    lathe(cb, c, [(1.7, z0), (1.7, z1)], 8, K['door'], rot=rot)      # dark interior seen through the arches
    k8 = 1.0 / math.cos(math.pi / 8)
    for i in range(8):     # eight piers with pilasters between the arched openings
        a = rot + 2 * math.pi * i / 8
        pc = Vector((c[0] + 2.45 * k8 * math.cos(a), c[1] + 2.45 * k8 * math.sin(a)))
        kit.box(cb, (pc.x, pc.y), (math.cos(a + math.pi / 2), math.sin(a + math.pi / 2)), None, 0.42, 0.32, z0, z1, K['roofmetal'])
    lathe(cb, c, [(2.45, z1 - 1.6), (2.45, z1)], 8, K['roofmetal'], rot=rot, cap_top=False)    # arch heads band
    lathe(cb, c, [(2.45, z0), (2.45, z0 + 1.0)], 8, K['roofmetal'], rot=rot, cap_top=False)    # balcony parapet
    lathe(cb, c, [(2.45, z1), (2.8, z1 + 0.3), (2.8, z1 + 0.7), (2.45, z1 + 0.8)], 8, K['roofmetal'], rot=rot, cap_top=False)
    zd = z1 + 0.8
    lathe(cb, c, kit.bell_profile(2.45, 0.45, zd, zd + 3.4, 8, 'dome'), 8, K['roofmetal'], rot=rot, cap_top=True)
    lathe(cb, c, [(0.42, zd + 3.4), (0.32, zd + 4.0), (0.45, zd + 4.2)], 8, K['roofmetal'], rot=rot)
    kit.sphere(cb, (c[0], c[1], zd + 4.7), 0.5, K['gold'], n=10, rings=6)
    lathe(cb, c, [(0.08, zd + 5.1), (0.05, zd + 10.6)], 6, K['gold'])
    w = Wall(Lf(5.75, 11.0), Lf(5.75, 13.9))
    P.fbox(cb, w.F, 1.45 - 0.8, 1.45 + 0.8, zd + 8.6, zd + 8.78, -0.05, 0.05, K['gold'], skip_back=False)
    lathe(cb, c, [(0.3, zd + 10.2), (0.4, zd + 10.6), (0.22, zd + 11.0), (0.0, zd + 11.1)], 6, K['gold'])
    # four small gold-tipped pinnacles round the open stage
    for i in range(4):
        a = rot + math.pi / 4 + math.pi / 2 * i
        q = (c[0] + 3.3 * math.cos(a), c[1] + 3.3 * math.sin(a))
        lathe(cb, q, [(0.2, ZB + 3.8), (0.2, ZB + 4.6), (0.05, ZB + 5.9)], 6, K['roofmetal'])
        kit.sphere(cb, (q[0], q[1], ZB + 6.0), 0.12, K['gold'], n=6, rings=3)



# ================================================================ helpers for OSM-shaped blocks
from shapely.geometry import Polygon as _Poly, Point as _Pt, LineString as _LS   # noqa: E402
from shapely.ops import unary_union as _union                  # noqa: E402

_ALL = [(o['id'], _Poly(o['poly'])) for o in PLAN['outlines']]


def party(a, b, own, others=None):
    """True when the outside of edge a -> b is another building (2 of 3 probes 0.4 m out)."""
    a, b = Vector(a), Vector(b)
    t = b - a
    if t.length < 1e-6:
        return True
    n = Vector((t.y, -t.x)).normalized()
    hits = 0
    for f in (0.2, 0.5, 0.8):
        q = a + t * f + n * 0.4
        pt = _Pt(q.x, q.y)
        if any(pid not in own and pg.contains(pt) for pid, pg in (others or _ALL)):
            hits += 1
    return hits >= 2


def ring_of(geom):
    g = geom
    if g.geom_type == 'MultiPolygon':
        g = max(g.geoms, key=lambda x: x.area)
    return [(x, y) for x, y in list(g.exterior.coords)[:-1]]


def walled_prism(mb, ring, z0, z1, wall_mat, own, windows=None, top=False, band=None):
    """Walls along a footprint ring, a window pattern (callback(mb, wall, z0, z1) -> holes) on the edges that face
    the street, plain walls against neighbours."""
    ring = kit.ring_ccw(ring)
    for i in range(len(ring)):
        a, b = ring[i], ring[(i + 1) % len(ring)]
        w = Wall(a, b)
        if w.L < 0.05:
            continue
        holes = []
        if windows is not None and w.L > 2.5 and not party(a, b, own):
            holes = windows(mb, w, z0, z1) or []
        wall_holes(mb, w, 0.0, w.L, z0, z1, holes, wall_mat)
        if band:
            band(mb, w)
    if top:
        kit.tri_fan_poly(mb, [ring], z1, wall_mat)


# ================================================================ Tyska kyrkan
def tyska_kyrkan(low=False):
    """Tyska kyrkan (S:ta Gertrud), way 8049509. Parts: tower 362583468 (41.5 m, brick), nave 362583469 (24.5 m with an
    8 m hip roof, copper), spire 1551138486 (41.5 to 96 m), annex 1552268994 (8.5 m). The stages above the brick are
    read off Werner 2019 (CC BY-SA 4.0) and the Wikivoyage photo (public domain): a dark copper-clad bell stage, a
    green bell roof with clock dormers and four pinnacles, an open octagonal lantern with a balustrade, a slender
    octagonal spire with a gilt orb and cock. Heights of the stages are scaled off the photos [extrapolation]."""
    Lf = Local((38.9, -103.6), -46.5)
    BRICK = (0.47, 0.25, 0.18)
    brick = Part('lm_tyska_brick', tint=BRICK, trim=(0.66, 0.58, 0.47), base=(0.55, 0.50, 0.45), roof=COPPER_GREEN, frame=(0.25, 0.25, 0.24), door=(0.22, 0.12, 0.08))
    cop = Part('lm_tyska_copper', tint=(0.20, 0.27, 0.24), trim=GOLD, roof=COPPER_GREEN, door=(0.06, 0.07, 0.07), frame=(0.82, 0.80, 0.72))
    dark = Part('lm_tyska_dark', tint=(0.13, 0.17, 0.15), roof=(0.15, 0.20, 0.18), trim=(0.30, 0.36, 0.32), door=(0.05, 0.05, 0.05))
    mb, cb, db = brick.mb, cop.mb, dark.mb
    own = {8049509}
    tower = _Poly(PARTS[362583468]['poly'])
    nave = _Poly(PARTS[362583469]['poly']).difference(tower.buffer(0.05, join_style=2))
    annex = _Poly(PARTS[1552268994]['poly'])
    c = Lf(0.0, 0.05)
    rot = math.radians(-46.5)
    TB, TS, TC = 33.0, 41.5, 47.0        # brick top, bell stage top, bell roof top
    if low:
        prism(mb, ring_of(nave), 0, 16.5, K['brick'])
        cc, ax, hl, hw = kit.rect_of(ring_of(nave))
        roof(mb, cc, ax, hl, hw, 16.5, 8.0, K['roofmetal'], 'hip', over=0.3)
        prism(mb, Lf.ring(-6.9, -5.7, 6.9, 5.8), 0, TB, K['brick'])
        lathe(cb, c, [(5.6, TB), (5.6, TS), (3.6, TC), (3.6, 53.7), (2.6, 56.3), (0.05, 95.0)], 8, K['roofmetal'], rot=rot)
        return [brick, cop]

    def nave_windows(mb_, w, z0, z1):
        n = max(1, int((w.L - 1.0) / 5.2))
        return [window(mb_, w, uc, 2.2, 3.2, 10.0, head='pointed', depth=0.4, surround=0.25)
                for uc in kit.axes_even(w.L, n, min(2.8, w.L / 2))]

    walled_prism(mb, ring_of(nave), 0.0, 16.5, K['brick'], own, nave_windows,
                 band=lambda mb_, w: (P.fbox(mb_, w.F, 0, w.L, 0.0, 1.0, 0.0, 0.1, K['rustic']), band_wall(mb_, w, 15.9, K['trim'], h=0.6, proj=0.3)))
    cc, ax, hl, hw = kit.rect_of(ring_of(nave))
    roof(mb, cc, ax, hl, hw, 16.5, 8.0, K['roofmetal'], 'hip', over=0.35)
    walled_prism(mb, ring_of(annex), 0.0, 7.5, K['brick'], own | {8049509}, None)
    ca, axa, hla, hwa = kit.rect_of(ring_of(annex))
    roof(mb, ca, axa, hla, hwa, 7.5, 1.0, K['roofmetal'], 'gable', over=0.2, gable_mat=K['brick'])
    # ---- the brick tower: sandstone quoins and bands, a tall pointed belfry window per face, small windows below
    W = ccw_walls(Lf, -6.9, -5.7, 6.9, 5.8)
    for key, w in W.items():
        holes = [window(mb, w, w.L / 2, 2.4, 22.0, 9.0, head='pointed', depth=0.5, surround=0.3)]
        for zz in (8.0, 14.0):
            holes.append(window(mb, w, w.L / 2, 1.0, zz, 2.2, head='arch', depth=0.4, surround=0.18))
        wall_holes(mb, w, 0.0, w.L, 0.0, TB, holes, K['brick'])
        for zz in (0.0, 6.6, 12.6, 19.6, 31.6):
            P.fbox(mb, w.F, -0.1, w.L + 0.1, zz, zz + (1.2 if zz == 0 else 0.45), 0.0, 0.14 if zz else 0.2, K['trim'])
        z = 0.0
        k = 0
        while z < TB - 0.6:     # quoins: alternating long and short sandstone blocks at both corners
            ln = 0.9 if k % 2 == 0 else 0.5
            for u0, u1 in ((0.0, ln), (w.L - ln, w.L)):
                P.fbox(mb, w.F, u0, u1, z, z + 0.55, 0.0, 0.06, K['trim'])
            z += 0.6
            k += 1
        # two gargoyles high on each face (Werner 2019 shows dragon spouts), as dark copper stubs
        for uc in (1.2, w.L - 1.2):
            P.fbox(db, w.F, uc - 0.2, uc + 0.2, TB - 0.9, TB - 0.5, 0.0, 1.2, K['roofmetal'])
    P.fbox(mb, W['s'].F, -0.3, W['s'].L + 0.3, TB - 0.3, TB, 0.0, 0.35, K['trim'])
    for w in W.values():
        P.fbox(mb, w.F, -0.3, w.L + 0.3, TB - 0.3, TB, 0.0, 0.35, K['trim'])
    kit.tri_fan_poly(mb, [Lf.ring(-7.2, -6.0, 7.2, 6.1)], TB, K['trim'])
    # ---- dark copper bell stage, slightly inset, arched louvres
    Wd = ccw_walls(Lf, -6.2, -5.0, 6.2, 5.1)
    for w in Wd.values():
        holes = []
        nwin = 5
        for k in range(nwin):
            uc = w.L * (k + 0.5) / nwin
            for zb, hh in ((TB + 0.8, 3.0), (TB + 4.6, 2.6)):
                hole = P.arch_pts(uc, 1.15, zb, zb + hh - 0.575, n=6)
                holes.append(hole)
                P.reveal(db, w.F, hole, -0.35, 0.0, K['roofmetal'])
                P.poly2d(db, w.F, hole, [], -0.35, K['door'])
        wall_holes(db, w, 0.0, w.L, TB, TS, holes, K['plaster'])
        for uc in (0.25, w.L - 0.25):
            P.fbox(db, w.F, uc - 0.25, uc + 0.25, TB, TS, 0.0, 0.2, K['roofmetal'])
        P.fbox(db, w.F, -0.2, w.L + 0.2, TS - 0.5, TS, 0.0, 0.3, K['roofmetal'])
    # ---- green bell roof from the stage's square to the lantern's octagon, clock dormers, corner pinnacles
    hu, hv = 6.4, 5.3
    prof = [(1.06, TS - 0.3), (1.08, TS)] + kit.bell_profile(1.08, 0.62, TS, TC, 8, 'bell')[1:]
    rings = []
    for f, z in prof:
        rings.append([Lf.p3(0.0 + su * hu * f, 0.05 + sv * hv * f, z) for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    for j in range(len(rings) - 1):
        A, B = rings[j], rings[j + 1]
        for i in range(4):
            i2 = (i + 1) % 4
            mid = (A[i] + A[i2]) / 2
            out = Vector((mid.x - c[0], mid.y - c[1], 0))
            face(cb, [A[i], A[i2], B[i2], B[i]], K['roofmetal'], out + UP * 0.5)
    kit.tri_fan_poly(cb, [[(p.x, p.y) for p in rings[-1]]], TC, K['roofmetal'])
    for key, w in Wd.items():    # clock dormers: a box with a small gable and a gilt clock face
        cu = w.L / 2
        dz0, dz1 = TS + 0.6, TS + 3.6
        P.fbox(cb, w.F, cu - 1.4, cu + 1.4, dz0, dz1, -2.0, 0.25, K['roofmetal'], skip_back=False)
        a_, b_, t_ = w.p(cu - 1.55, dz1, 0.3), w.p(cu + 1.55, dz1, 0.3), w.p(cu, dz1 + 1.3, 0.3)
        face(cb, [a_, b_, t_], K['roofmetal'], w.F.n)
        face(cb, [w.p(cu - 1.55, dz1, -2.0), a_, t_, w.p(cu, dz1 + 1.3, -2.0)], K['roofmetal'], UP - w.F.t)
        face(cb, [b_, w.p(cu + 1.55, dz1, -2.0), w.p(cu, dz1 + 1.3, -2.0), t_], K['roofmetal'], UP + w.F.t)
        lathe_ring_on_wall(cb, w, cu, (dz0 + dz1) / 2, 0.0, 1.05, 0.3, K['plaster'], n=16)
        lathe_ring_on_wall(cb, w, cu, (dz0 + dz1) / 2, 1.05, 1.2, 0.33, K['gold'], n=16)
        P.fbox(cb, w.F, cu - 0.04, cu + 0.04, (dz0 + dz1) / 2, (dz0 + dz1) / 2 + 0.75, 0.33, 0.36, K['gold'])
        P.fbox(cb, w.F, cu - 0.04, cu + 0.55, (dz0 + dz1) / 2 - 0.04, (dz0 + dz1) / 2 + 0.04, 0.33, 0.36, K['gold'])
    for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        q = Lf(su * (hu - 0.5), 0.05 + sv * (hv - 0.5))
        lathe(cb, q, [(0.55, TS), (0.55, TS + 2.2), (0.75, TS + 2.6), (0.45, TS + 3.2), (0.4, TS + 4.0), (0.05, TS + 9.5)], 8, K['roofmetal'])
        kit.sphere(cb, (q[0], q[1], TS + 9.7), 0.18, K['gold'], n=6, rings=4)
    # ---- open octagonal lantern with a balustrade, a small bell cap, the spire, orb and cock
    z0, z1 = TC, TC + 6.0
    lathe(db, c, [(2.6, z0), (2.6, z1)], 8, K['door'], rot=rot)
    k8 = 1.0 / math.cos(math.pi / 8)
    for i in range(8):
        a = rot + 2 * math.pi * i / 8
        pc = Vector((c[0] + 3.5 * k8 * math.cos(a), c[1] + 3.5 * k8 * math.sin(a)))
        kit.box(cb, (pc.x, pc.y), (math.cos(a + math.pi / 2), math.sin(a + math.pi / 2)), None, 0.32, 0.3, z0 + 1.0, z1, K['roofmetal'])
    balustrade(cb, [Lf(0.0 + 3.9 * math.cos(math.pi / 8 + 2 * math.pi * i / 8 + 0) * k8, 0.05 + 3.9 * math.sin(math.pi / 8 + 2 * math.pi * i / 8) * k8) for i in range(8)],
               z0, 1.0, K['roofmetal'], step=0.28, post_every=2.4)
    lathe(cb, c, [(3.5, z1 - 1.2), (3.5, z1), (3.9, z1 + 0.3), (3.9, z1 + 0.6), (3.4, z1 + 0.7)], 8, K['roofmetal'], rot=rot, cap_top=False)
    zc = z1 + 0.7
    lathe(cb, c, kit.bell_profile(3.4, 2.6, zc, zc + 2.6, 6, 'ogee'), 8, K['roofmetal'], rot=rot, cap_top=False)
    zs = zc + 2.6
    lathe(cb, c, [(2.6, zs), (2.0, zs + 8.0), (1.15, zs + 20.0), (0.4, zs + 33.0), (0.04, 95.0 - 0.1)], 8, K['roofmetal'], rot=rot)
    for i in range(4):   # small lucarnes on the spire
        a = rot + math.pi / 8 + math.pi / 2 * i
        q = (c[0] + 2.15 * math.cos(a), c[1] + 2.15 * math.sin(a))
        kit.box(cb, q, (math.cos(a + math.pi / 2), math.sin(a + math.pi / 2)), None, 0.35, 0.35, zs + 4.0, zs + 5.2, K['roofmetal'])
        roof(cb, q, (math.cos(a), math.sin(a)), 0.35, 0.35, zs + 5.2, 0.6, K['roofmetal'], 'gable', over=0.05)
    kit.sphere(cb, (c[0], c[1], 95.2), 0.38, K['gold'], n=10, rings=6)
    lathe(cb, c, [(0.05, 95.5), (0.04, 97.2)], 6, K['gold'])
    w = Wall(Lf(-0.6, 0.05), Lf(0.6, 0.05))
    P.poly2d(cb, w.F, [(0.25, 96.2), (1.0, 96.4), (1.15, 96.9), (0.85, 97.1), (0.5, 96.8), (0.3, 96.9)], [], 0.0, K['gold'])
    return [brick, cop, dark]



# ================================================================ Kungliga slottet
PALACE_PARTS = [-340085296, -340085305, 1551037212, 1551037213, 1551037214, 1551037215, 1561544204, 1561544205,
                1561544207, 1561544208, 1561544209, 1561544210, 1561544211, 1561544212, 1561544213]


def _f(v, d=None):
    try:
        return float(str(v).split()[0])
    except Exception:
        return d


def palace_rows(H):
    """Window rows (z, h, w, head, surround, pediment, bars) for a palace wall whose cornice is at H, read off
    Slottsbacken 2006 (Ellgaard) and Herzog 2016: a rusticated base with two rows, the piano nobile with alternating
    triangular and segmental pediments, mezzanines between the main floors [counted on the photos, heights scaled]."""
    if H >= 30:
        return [dict(z=1.5, h=2.7, w=1.6, surround=0.22, bars=True),
                dict(z=5.4, h=1.6, w=1.6, surround=0.18, bars=False),
                dict(z=10.0, h=4.1, w=2.0, surround=0.32, pediment=lambda i: 'tri' if i % 2 else 'seg', bars=True),
                dict(z=15.8, h=1.4, w=1.6, surround=0.18, bars=False),
                dict(z=18.4, h=3.6, w=1.9, surround=0.28, pediment='cornice', bars=True),
                dict(z=23.2, h=1.3, w=1.5, surround=0.16, bars=False),
                dict(z=25.4, h=3.1, w=1.8, surround=0.26, bars=True)]
    if H >= 15:
        return [dict(z=1.5, h=2.6, w=1.6, surround=0.2, bars=True),
                dict(z=8.6, h=3.8, w=1.9, surround=0.3, pediment=lambda i: 'tri' if i % 2 else 'seg', bars=True),
                dict(z=14.0, h=3.0, w=1.8, surround=0.25, bars=True)]
    if H >= 9:
        return [dict(z=1.8, h=2.6, w=1.6, surround=0.2, bars=True), dict(z=6.0, h=2.4, w=1.6, surround=0.2, bars=True)]
    return [dict(z=1.8, h=2.4, w=1.5, surround=0.2, bars=True)]


def palace_wall(mb, w, H, top, portals=(), plain=False, z_from=0.0, axis=4.9):
    """One palace wall from z_from to `top` (cornice at H): rusticated sandstone base, rows of windows with
    surrounds and pediments, rusticated corner strips, a sandstone band over the base, the cornice."""
    base_top = 8.2 if H >= 30 else (6.4 if H >= 15 else 0.0)
    holes = []
    if not plain and w.L > 4.0:
        n = max(1, int((w.L - 3.6) / axis) + 1)
        axes = kit.axes_even(w.L, n, min(2.6, w.L / 2))
        rows = palace_rows(H)
        for ri, r in enumerate(rows):
            if r['z'] < z_from or r['z'] + r['h'] > top - 0.5:
                continue
            for i, uc in enumerate(axes):
                if any(pu0 - 0.6 < uc < pu1 + 0.6 for pu0, pu1 in portals) and r['z'] < 8.5:
                    continue
                ped = r.get('pediment')
                if callable(ped):
                    ped = ped(i)
                if ped == 'cornice':
                    holes.append(window(mb, w, uc, r['w'], r['z'], r['h'], depth=0.25, surround=r['surround'], sill=True, wall_mat=K['plaster'],
                                        bars=r['bars'] and r['z'] < 12.0))
                    P.fbox(mb, w.F, uc - r['w'] / 2 - 0.45, uc + r['w'] / 2 + 0.45, r['z'] + r['h'] + r['surround'], r['z'] + r['h'] + r['surround'] + 0.22, 0.0, 0.3, K['trim'])
                else:
                    hole = window(mb, w, uc, r['w'], r['z'], r['h'], depth=0.25, surround=r['surround'], pediment=ped, sill=True,
                                  bars=r['bars'] and r['z'] < 12.0,
                                  wall_mat=K['plaster'])
                    holes.append(hole)
    for pu0, pu1 in portals:
        uc, pw = (pu0 + pu1) / 2, pu1 - pu0
        hole = P.arch_pts(uc, pw, 0.0, 6.2 - pw / 2, n=10)
        holes.append(hole)
        P.reveal(mb, w.F, hole, -0.8, 0.0, K['rustic'])
        P.fbox(mb, w.F, uc - pw / 2 - 1.4, uc - pw / 2, 0.0, 7.6, 0.0, 0.45, K['trim'])
        P.fbox(mb, w.F, uc + pw / 2, uc + pw / 2 + 1.4, 0.0, 7.6, 0.0, 0.45, K['trim'])
        P.fbox(mb, w.F, uc - 0.45, uc + 0.45, 6.0, 7.2, 0.0, 0.55, K['trim'])     # keystone
    lo = [hh for hh in holes if min(z for _, z in hh) < base_top]
    hi = [hh for hh in holes if min(z for _, z in hh) >= base_top]
    if base_top > z_from:
        wall_holes(mb, w, 0.0, w.L, z_from, base_top, lo, K['rustic'])
        kit.rustication(mb, w, 0.0, w.L, max(z_from, 0.0), base_top, 0.62, K['rustic'], holes=lo, proj=0.05, gap=0.05)
        P.fbox(mb, w.F, -0.1, w.L + 0.1, base_top - 0.1, base_top + 0.55, 0.0, 0.32, K['trim'])
    wall_holes(mb, w, 0.0, w.L, max(base_top, z_from), top, hi if base_top > z_from else holes, K['plaster'])
    if not plain:
        for u0, u1 in ((0.0, 1.6), (w.L - 1.6, w.L)):
            if w.L > 6:
                kit.rustication(mb, w, u0, u1, max(base_top, z_from), H - 1.5, 0.9, K['trim'], proj=0.12, gap=0.08)
    if top >= H - 0.01 and H - 1.6 > z_from:
        P.fbox(mb, w.F, -0.2, w.L + 0.2, H - 1.6, H - 1.0, 0.0, 0.35, K['trim'])     # frieze band
        P.fbox(mb, w.F, -0.5, w.L + 0.5, H - 1.0, H - 0.55, 0.0, 0.75, K['trim'])
        P.fbox(mb, w.F, -0.8, w.L + 0.8, H - 0.55, H, 0.0, 1.15, K['trim'])         # cornice


def slottet(low=False, half=None):
    """Kungliga slottet, relation 550313 (rings -550313 and -550304 in the plan): the parts' footprints and heights
    from OSM (main block 39 m with the inner courtyard, the wings 22 m, the low parts 8 to 11.5 m). The main block's
    39 m is taken as the top of a low copper roof behind the balustrade: cornice 33 m, balustrade to 34.4 m [guess].
    Facades after Ellgaard 2006, Herzog 2016 and Halldin 2007: brown red plaster, sandstone base, surrounds, cornice
    and balustrade. The three passages (plan 'passages') stay open as arched gateways."""
    WALL = (0.60, 0.39, 0.29)          # Herzog 2016, Ellgaard 2006 in low sun; OSM #A99177 is paler [evidence: photos]
    STONE = (0.70, 0.58, 0.45)
    pal = Part('lm_slottet', tint=WALL, trim=STONE, base=(0.58, 0.42, 0.32), roof=COPPER_DARK, frame=(0.86, 0.84, 0.78), door=(0.20, 0.15, 0.10))
    mb = pal.mb
    parts = []
    for pid in PALACE_PARTS:
        pp = PARTS[pid]
        h = _f(pp['tags'].get('height'), 20.0)
        rh = _f(pp['tags'].get('roof:height'), 0.0)
        # OSM puts the passage's node on the facade line, which split each portal's wall in two: every half got a
        # half portal clamped 0.3 m short of the corner, and a pier stood in the middle of the gateway (0.6 m wide
        # openings, the inner courtyard closed; 2026-10-30). Points less than 0.1 m off a straight line go.
        g = _Poly(pp['poly']).buffer(0).simplify(0.1, preserve_topology=True)
        parts.append(dict(id=pid, poly=g, h=h, rh=rh, shape=pp['tags'].get('roof:shape', 'flat')))
    passages = [_Poly(p['poly']) for p in PLAN['passages'] if _Poly(p['poly']).intersects(_union([q['poly'] for q in parts]))]
    own = {-550313, -550304}

    def cornice_of(q):
        if q['h'] >= 30:
            return 33.0
        if q['h'] >= 15:
            return q['h'] - max(q['rh'], 1.5)
        return q['h'] - q['rh'] if q['shape'] == 'skillion' else q['h'] - 1.0

    for q in parts:
        H = cornice_of(q)
        rings = [list(q['poly'].exterior.coords)[:-1]] + [list(r.coords)[:-1] for r in q['poly'].interiors]
        for ri, ring in enumerate(rings):
            ring = kit.ring_ccw(ring) if ri == 0 else kit.ring_ccw(ring)[::-1]   # holes: walls face into the hole
            for i in range(len(ring)):
                a, b = ring[i], ring[(i + 1) % len(ring)]
                w = Wall(a, b)
                if w.L < 0.3:
                    continue
                # what lies outside this edge: another palace part (as high: no wall; lower: wall above it), a
                # neighbour building (plain), or the street
                n = Vector((w.F.n.x, w.F.n.y))
                mid = Vector(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) + n * 0.4
                pt = _Pt(mid.x, mid.y)
                nb = [o for o in parts if o is not q and o['poly'].contains(pt)]
                z_from = 0.0
                if nb:
                    hn = max(cornice_of(o) + (1.4 if o['h'] >= 30 else 0.0) for o in nb)
                    if hn >= H - 0.3:
                        continue
                    z_from = hn
                plain = party(a, b, own)
                if low:
                    face(mb, [(a[0], a[1], z_from), (b[0], b[1], z_from), (b[0], b[1], H), (a[0], a[1], H)], K['plaster'], (n.x, n.y, 0))
                    continue
                portals = []
                if not nb:
                    seg = _LS([a, b])
                    for pg in passages:
                        x = seg.intersection(pg.buffer(0.3))
                        if not x.is_empty and x.length > 1.5:
                            us = [Vector(c).__sub__(Vector(a)).dot(Vector((w.F.t.x, w.F.t.y))) for c in x.coords]
                            portals.append((max(0.3, min(us) + 0.2), min(w.L - 0.3, max(us) - 0.2)))
                palace_wall(mb, w, H, H, portals=portals, plain=plain, z_from=z_from)
        # roof and balustrade
        ext = kit.ring_ccw(list(q['poly'].exterior.coords)[:-1])
        if q['h'] >= 30:
            pass
        elif q['shape'] == 'skillion' or q['h'] < 15:
            kit.tri_fan_poly(mb, [list(q['poly'].exterior.coords)[:-1]] + [list(r.coords)[:-1] for r in q['poly'].interiors], H, K['roofmetal'])
        else:
            c, ax, hl, hw = kit.rect_of(ext)
            roof(mb, c, ax, hl, hw, H, max(q['rh'], 1.5), K['roofmetal'], 'hip', over=0.0)
    # the main block: one balustrade round the outside and one round the courtyard, a low copper roof between
    main = _union([q['poly'] for q in parts if q['h'] >= 30])
    main = max(main.geoms, key=lambda g: g.area) if main.geom_type == 'MultiPolygon' else main
    ext = list(main.exterior.coords)[:-1]
    court = [list(r.coords)[:-1] for r in main.interiors]
    if not low:
        balustrade(mb, kit.offset_ring(ext, -0.3), 33.0, 1.4, K['trim'], step=0.34, post_every=4.9)
        for cr in court:
            balustrade(mb, kit.offset_ring(cr, 0.3), 33.0, 1.4, K['trim'], step=0.34, post_every=4.9)
    # low copper roof: from 1.6 m inside the balustrades it rises 5.6 m over 7.4 m to a flat top
    def band_roof(r0, r1, z0, z1, want_sign):
        for i in range(len(r0)):
            j = (i + 1) % len(r0)
            pa, pb = Vector((*r0[i], z0)), Vector((*r0[j], z0))
            qa, qb = Vector((*r1[i], z1)), Vector((*r1[j], z1))
            t = pb - pa
            n = Vector((t.y, -t.x, 0)).normalized() * want_sign
            face(mb, [pa, pb, qb, qa], K['roofmetal'], n + UP)
    o0 = kit.offset_ring(ext, -1.6)
    o1 = kit.offset_ring(ext, -9.0)
    band_roof(o0, o1, 33.0, 38.6, 1)
    tops = []
    for cr in court:
        c0 = kit.offset_ring(cr, 1.6)
        c1 = kit.offset_ring(cr, 9.0)
        band_roof(c0, c1, 33.0, 38.6, -1)
        tops.append(c1)
    kit.tri_fan_poly(mb, [kit.ring_ccw(o1)] + [kit.ring_ccw(c)[::-1] for c in tops], 38.6, K['roofmetal'])
    kit.tri_fan_poly(mb, [kit.ring_ccw(ext), kit.ring_ccw(o0)[::-1]], 33.0, K['roofmetal'])
    for cr in court:
        kit.tri_fan_poly(mb, [kit.ring_ccw(kit.offset_ring(cr, 1.6)), kit.ring_ccw(cr)[::-1]], 33.0, K['roofmetal'])
    # passages through the building: side walls and a ceiling at 6.2 m
    if not low:
        for pg in passages:
            for q in parts:
                x = pg.intersection(q['poly'])
                if x.is_empty or x.area < 1.0:
                    continue
                xg = max(x.geoms, key=lambda g: g.area) if x.geom_type != 'Polygon' else x
                kit.tri_fan_poly(mb, [list(xg.exterior.coords)[:-1]], 6.2, K['rustic'], up=False)
                rr = kit.ring_ccw(list(xg.exterior.coords)[:-1])
                for i in range(len(rr)):
                    a, b = rr[i], rr[(i + 1) % len(rr)]
                    mid = _Pt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                    if q['poly'].exterior.distance(mid) < 0.4:
                        continue          # the edge on the facade: the portal is there
                    w = Wall(b, a)        # facing into the passage
                    wall_holes(mb, w, 0.0, w.L, 0.0, 6.2, [], K['rustic'])
    if half is not None:
        pal.mb = split_mb(pal.mb, half)
        pal.name = 'lm_slottet_' + half
    return [pal]


def split_mb(mb, half):
    """The faces of one palace half: those whose centre lies nearer the half's OSM ring (-550313 east, -550304
    west), so each half streams with its own tile."""
    own = _Poly(OUTL[-550313 if half == 'ost' else -550304]['poly']).buffer(0)
    other = _Poly(OUTL[-550304 if half == 'ost' else -550313]['poly']).buffer(0)
    out = P.MB()
    for fi, f in enumerate(mb.f):
        pts = [mb.v[i] for i in f]
        q = _Pt(sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))
        if own.distance(q) <= other.distance(q):
            i0 = len(out.v)
            out.v.extend(pts)
            out.f.append(tuple(range(i0, i0 + len(pts))))
            out.m.append(mb.m[fi])
            out.uv.extend(mb.uv[k] for k in f)
            out.hag.extend(mb.hag[k] for k in f)
    return out


# ================================================================ Obelisken on Slottsbacken
def obelisken(low=False):
    """Obelisken, OSM node 300162703 (59.3258668, 18.0715057), height 22 m (OSM). Granite needle on a stepped
    pedestal; the inscription plaques are left out. Proportions after Herzog 2016 (CC BY 4.0) [extrapolation]."""
    x, y = 40.75, 95.45
    gr = Part('lm_obelisken', tint=(0.55, 0.50, 0.48), trim=(0.62, 0.58, 0.55))
    mb = gr.mb
    lathe(mb, (x, y), [(2.2, 0.0), (2.2, 0.35), (1.8, 0.35), (1.8, 0.7), (1.45, 0.7), (1.45, 3.4), (1.6, 3.6), (1.6, 3.9), (1.15, 4.1)], 4, K['stone'], rot=math.radians(15))
    lathe(mb, (x, y), [(0.95, 4.1), (0.62, 21.0), (0.0, 22.0)], 4, K['stone'], rot=math.radians(15))
    return [gr]



def court_roof(mb, ext, courts, z0, z1, in0, in1, mat=None):
    """A roof over a footprint with courtyards: from in0 inside each edge at z0 it rises to in1 inside at z1, flat
    between (the palace's and Börshuset's low copper roofs behind their balustrades)."""
    mat = K['roofmetal'] if mat is None else mat

    def band(r0, r1, sign):
        for i in range(len(r0)):
            j = (i + 1) % len(r0)
            pa, pb = Vector((*r0[i], z0)), Vector((*r0[j], z0))
            qa, qb = Vector((*r1[i], z1)), Vector((*r1[j], z1))
            t = pb - pa
            face(mb, [pa, pb, qb, qa], mat, Vector((t.y, -t.x, 0)).normalized() * sign + UP)
    ext = kit.ring_ccw(ext)
    o0, o1 = kit.offset_ring(ext, -in0), kit.offset_ring(ext, -in1)
    band(o0, o1, 1)
    tops = []
    kit.tri_fan_poly(mb, [ext, kit.ring_ccw(o0)[::-1]], z0, mat)
    for cr in courts:
        cr = kit.ring_ccw(cr)
        c0, c1 = kit.offset_ring(cr, in0), kit.offset_ring(cr, in1)
        band(c0, c1, -1)
        tops.append(c1)
        kit.tri_fan_poly(mb, [kit.ring_ccw(c0), cr[::-1]], z0, mat)
    kit.tri_fan_poly(mb, [kit.ring_ccw(o1)] + [kit.ring_ccw(c)[::-1] for c in tops], z1, mat)


# ================================================================ Börshuset
def borshuset(low=False):
    """Börshuset on Stortorget (Svenska Akademien, Nobelprismuseet), relation 4080944 (rings -4080944, -4080953).
    Parts: three blocks of 19 m with a 4 m hip roof, a lantern base 19 to 24.5 m (1552920082) and the lantern's top
    to 29 m (1552920083). After Bahnfrend 2019 and Vågen 2015 (CC BY-SA 4.0): a rusticated sandstone ground floor with
    round arched windows, a salmon upper floor between sandstone pilasters, cornice and balustrade, a portico of four
    columns under a pediment in the middle of the south front, the lantern with a green copper cap and a clock."""
    SALMON = (0.93, 0.65, 0.52)
    STONE = (0.86, 0.78, 0.60)
    bp = Part('lm_borshuset', tint=SALMON, trim=STONE, base=(0.86, 0.78, 0.60), roof=COPPER_DARK, frame=(0.88, 0.86, 0.80), door=(0.20, 0.13, 0.08))
    cp = Part('lm_borshuset_cap', tint=SALMON, trim=STONE, roof=COPPER_GREEN, door=(0.06, 0.07, 0.07), frame=WHITE)
    mb, cb = bp.mb, cp.mb
    U = _union([_Poly(PARTS[i]['poly']) for i in (-340625744, -340625754, -340625753)]).buffer(0.05, join_style=2).buffer(-0.05, join_style=2)
    U = max(U.geoms, key=lambda g: g.area) if U.geom_type == 'MultiPolygon' else U
    U = U.simplify(0.15)
    ext = kit.ring_ccw(list(U.exterior.coords)[:-1])
    courts = [list(r.coords)[:-1] for r in U.interiors]
    own = {-4080944, -4080953}
    G, UP1, ENT, COR, BAL = 7.2, 14.6, 15.6, 16.2, 17.4
    # the portico: on the south front, in front of the lantern's centre
    tc = Vector((-3.7, 26.1))
    south_t = (Vector((7.2, 19.9)) - Vector((-8.1, 15.9))).normalized()
    pc = Vector((-8.1, 15.9)) + south_t * (tc - Vector((-8.1, 15.9))).dot(south_t)
    if low:
        prism(mb, ext, 0.0, COR, K['plaster'])
        court_roof(mb, ext, courts, COR, 19.0, 0.8, 6.0)
        c = (tc.x, tc.y)
        lathe(cb, c, [(3.4, 17.0), (3.4, 22.0), (2.0, 24.5), (1.7, 24.5), (1.7, 26.9), (0.4, 28.6), (0.05, 30.6)], 8, K['roofmetal'], rot=math.radians(15.7))
        return [bp, cp]
    for ring, is_court in [(ext, False)] + [(kit.ring_ccw(cr)[::-1], True) for cr in courts]:
        for i in range(len(ring)):
            a, b = ring[i], ring[(i + 1) % len(ring)]
            w = Wall(a, b)
            if w.L < 0.4:
                continue
            if is_court or party(a, b, own) or w.L < 2.0:
                wall_holes(mb, w, 0.0, w.L, 0.0, COR, [], K['plaster'])
                continue
            n = max(1, int((w.L - 2.4) / 4.4) + 1)
            axes = kit.axes_even(w.L, n, min(2.2, w.L / 2))
            # the portico's span on this edge, if it lies here
            a3, b3 = Vector(a), Vector(b)
            on_front = abs((pc - a3).dot(Vector((w.F.n.x, w.F.n.y)))) < 0.8 and -0.5 < (pc - a3).dot(Vector((w.F.t.x, w.F.t.y))) < w.L + 0.5
            pu = (pc - a3).dot(Vector((w.F.t.x, w.F.t.y))) if on_front else None
            lo, hi = [], []
            for uc in axes:
                if pu is not None and abs(uc - pu) < 6.0:
                    continue
                lo.append(window(mb, w, uc, 2.2, 1.2, 4.6, head='arch', depth=0.35, surround=0.22, sill=True, wall_mat=K['rustic']))
                hi.append(window(mb, w, uc, 1.75, 9.0, 3.3, depth=0.25, surround=0.2, sill=True))
                P.fbox(mb, w.F, uc - 1.3, uc + 1.3, 12.5, 12.75, 0.0, 0.28, K['trim'])     # hood over the window
            for k in range(len(axes) - 1):
                um = (axes[k] + axes[k + 1]) / 2
                if pu is not None and abs(um - pu) < 6.0:
                    continue
                pilaster(mb, w, um, 0.75, G + 0.6, UP1, K['trim'], proj=0.16)
            if pu is not None:
                door = P.arch_pts(pu, 2.6, 0.0, 4.4, n=10)
                lo.append(door)
                P.reveal(mb, w.F, door, -0.6, 0.0, K['rustic'])
                P.poly2d(mb, w.F, door, [], -0.6, K['door'])
                for s_ in (-1, 1):
                    lo.append(window(mb, w, pu + s_ * 3.6, 1.8, 1.2, 4.2, head='arch', depth=0.3, surround=0.2, wall_mat=K['rustic']))
                    hi.append(window(mb, w, pu + s_ * 3.6, 1.6, 9.0, 3.3, depth=0.25, surround=0.2))
                hi.append(window(mb, w, pu, 1.8, 9.0, 3.6, depth=0.25, surround=0.22))
            wall_holes(mb, w, 0.0, w.L, 0.0, G, lo, K['rustic'])
            kit.rustication(mb, w, 0.0, w.L, 0.6, G, 0.55, K['rustic'], holes=lo, proj=0.05, gap=0.05)
            wall_holes(mb, w, 0.0, w.L, G, ENT, hi, K['plaster'])
            P.fbox(mb, w.F, -0.1, w.L + 0.1, 0.0, 0.6, 0.0, 0.18, K['trim'])
            P.fbox(mb, w.F, -0.1, w.L + 0.1, G, G + 0.6, 0.0, 0.3, K['trim'])
            P.fbox(mb, w.F, -0.1, w.L + 0.1, UP1, ENT, 0.0, 0.25, K['trim'])
            P.fbox(mb, w.F, -0.5, w.L + 0.5, ENT, COR, 0.0, 0.8, K['trim'])
            for u0, u1 in ((0.0, 1.2), (w.L - 1.2, w.L)):
                if w.L > 6:
                    kit.rustication(mb, w, u0, u1, G + 0.6, UP1, 0.7, K['trim'], proj=0.12, gap=0.07)
            if pu is not None:
                # four free columns before the ground floor, four engaged ones above, entablature and pediment
                for k in (-1.5, -0.5, 0.5, 1.5):
                    q = w.p(pu + k * 2.5, 0.0, 1.5)
                    kit.column(mb, (q.x, q.y), 0.42, 0.0, G - 0.3, K['trim'])
                    q2 = w.p(pu + k * 2.5, 0.0, 0.45)
                    kit.column(mb, (q2.x, q2.y), 0.4, G + 0.6, UP1, K['trim'])
                P.fbox(mb, w.F, pu - 5.0, pu + 5.0, G - 0.3, G + 0.6, 0.0, 2.1, K['trim'])
                P.fbox(mb, w.F, pu - 5.4, pu + 5.4, UP1, COR + 0.2, 0.0, 1.2, K['trim'])
                a_, b_, t_ = w.p(pu - 5.4, COR + 0.2, 1.2), w.p(pu + 5.4, COR + 0.2, 1.2), w.p(pu, COR + 2.9, 1.2)
                face(mb, [a_, b_, t_], K['trim'], w.F.n)
                face(mb, [w.p(pu - 5.4, COR + 0.2, -0.5), a_, t_, w.p(pu, COR + 2.9, -0.5)], K['roofmetal'], UP - w.F.t)
                face(mb, [b_, w.p(pu + 5.4, COR + 0.2, -0.5), w.p(pu, COR + 2.9, -0.5), t_], K['roofmetal'], UP + w.F.t)
                lathe_ring_on_wall(mb, w, pu, COR + 1.3, 0.0, 0.7, 1.25, K['metal'], n=16)     # the clock in the pediment
                lathe_ring_on_wall(mb, w, pu, COR + 1.3, 0.7, 0.85, 1.28, K['gold'], n=16)
    balustrade(mb, kit.offset_ring(ext, -0.3), COR, 1.2, K['trim'], step=0.3, post_every=4.4)
    court_roof(mb, ext, courts, COR, 19.0, 0.8, 6.0)
    # the lantern: square drum, green bell cap, octagonal open lantern with a clock, dome, finial
    c = (tc.x, tc.y)
    rot = math.radians(15.7)
    lathe(mb, c, [(3.5, COR), (3.5, 22.1), (3.8, 22.3), (3.8, 22.7)], 4, K['plaster'], rot=rot, cap_top=True, mats=[K['plaster'], K['trim'], K['trim']])
    Lt = Local(c, 15.7)
    for k, (u0, v0, u1, v1) in enumerate(((-3.5, -3.5, 3.5, -3.5), (3.5, -3.5, 3.5, 3.5), (3.5, 3.5, -3.5, 3.5), (-3.5, 3.5, -3.5, -3.5))):
        w = Lt.wall(u0, v0, u1, v1)
        hole = P.arch_pts(w.L / 2, 1.6, COR + 2.0, COR + 4.4, n=8)
        P.reveal(mb, w.F, hole, -0.3, 0.02, K['trim'])
        P.poly2d(mb, w.F, hole, [], -0.3, K['door'])
    lathe(cb, c, kit.bell_profile(3.7, 2.1, 22.7, 25.2, 8, 'bell'), 4, K['roofmetal'], rot=rot, cap_top=True)
    lathe(cb, c, [(1.8, 25.2), (1.8, 27.6), (2.05, 27.9)], 8, K['roofmetal'], rot=rot, cap_top=False)
    for i in range(8):
        a = rot + math.pi / 8 + 2 * math.pi * i / 8
        w = Wall((c[0] + 1.62 * math.cos(a - 0.38), c[1] + 1.62 * math.sin(a - 0.38)), (c[0] + 1.62 * math.cos(a + 0.38), c[1] + 1.62 * math.sin(a + 0.38)))
        hole = P.arch_pts(w.L / 2, 0.7, 25.6, 27.0, n=6)
        P.poly2d(cb, w.F, hole, [], 0.02, K['door'])
    lathe(cb, c, kit.bell_profile(2.05, 0.35, 27.9, 29.7, 6, 'dome'), 8, K['roofmetal'], rot=rot, cap_top=True)
    lathe(cb, c, [(0.3, 29.7), (0.22, 30.2)], 6, K['roofmetal'])
    kit.sphere(cb, (c[0], c[1], 30.45), 0.28, K['gold'], n=8, rings=5)
    lathe(cb, c, [(0.05, 30.7), (0.03, 31.6)], 6, K['gold'])
    return [bp, cp]


# ================================================================ Stortorget: Schantzska and Seyfridtzska huset
def stortorget_row(low=False):
    """Stortorget 20 (Schantzska huset, way 406181935, 5 storeys) and 18 (Seyfridtzska huset, way 406181936, 4
    storeys), each with one storey in the roof (OSM roof:levels 1). After Minga 2015 (CC0) and Jules Verne Times Two
    2022 (CC BY-SA 4.0): no. 20 red with grey stone surrounds, dark wall anchors and a stepped gable with scrolls on
    every step; no. 18 orange with white trim and a curved gable with an oxeye. Storey heights 4.2 m and 3.0 m above
    [guess, the usual in docs/stan-utseende.md]."""
    out = []
    specs = [(406181935, 'schantzska', (0.75, 0.30, 0.20), (0.62, 0.62, 0.58), (0.36, 0.40, 0.36), 5, 'stepped', 3),
             (406181936, 'seyfridtzska', (0.90, 0.55, 0.24), (0.95, 0.93, 0.88), (0.30, 0.24, 0.18), 4, 'volute', 2)]
    for oid, nm, tint, trim, frame, levels, gable, nax in specs:
        pt = Part('lm_' + nm, tint=tint, trim=trim, base=tuple(c * 0.8 for c in tint), roof=(0.07, 0.07, 0.075), frame=frame, door=(0.22, 0.14, 0.08))
        mb = pt.mb
        ring = kit.ring_ccw(OUTL[oid]['poly'][:-1] if OUTL[oid]['poly'][0] == OUTL[oid]['poly'][-1] else OUTL[oid]['poly'])
        ring = ring_of(_Poly(ring).simplify(0.4))
        ring = kit.ring_ccw(ring)
        eave = 4.2 + 3.0 * (levels - 1)
        # the front: the edge whose outside faces the square's centre (as the pilot's ROW)
        best, bs = None, -1
        for i in range(len(ring)):
            a, b = Vector(ring[i]), Vector(ring[(i + 1) % len(ring)])
            t = b - a
            n = Vector((t.y, -t.x)).normalized()
            sc = t.length * max(0.0, n.dot((Vector((5.0, -4.0)) - (a + b) / 2).normalized())) ** 2
            if sc > bs and not party(tuple(a), tuple(b), {oid}):
                best, bs = i, sc
        fa, fb = Vector(ring[best]), Vector(ring[(best + 1) % len(ring)])
        ft = (fb - fa).normalized()
        depth = max(abs((Vector(p) - fa).dot(Vector((ft.y, -ft.x)))) for p in ring)
        L = (fb - fa).length
        rise = min(9.5, L * 1.2)
        if low:
            prism(mb, ring, 0.0, eave, K['plaster'])
            c = (fa + fb) / 2 - Vector((ft.y, -ft.x)) * depth / 2
            roof(mb, c, Vector((ft.y, -ft.x)), depth / 2, L / 2, eave, rise, K['roofmetal'], 'gable', over=0.0, gable_mat=K['plaster'])
            out.append(pt)
            continue
        for i in range(len(ring)):
            a, b = ring[i], ring[(i + 1) % len(ring)]
            w = Wall(a, b)
            if w.L < 0.3:
                continue
            front = i == best
            if front:
                continue
            holes = []
            if not party(a, b, {oid}) and w.L > 3:
                n = max(1, int((w.L - 1.0) / 2.6))
                for uc in kit.axes_even(w.L, n, min(1.3, w.L / 2)):
                    for f in range(levels):
                        holes.append(window(mb, w, uc, 1.1, (1.2 if f == 0 else 4.2 + 3.0 * (f - 1) + 0.9), 1.8, depth=0.2, surround=0.12))
            wall_holes(mb, w, 0.0, w.L, 0.0, eave, holes, K['plaster'])
        # the front with its gable
        w = Wall(tuple(fa), tuple(fb))
        holes = []
        axes = kit.axes_even(L, nax, 1.7 if nax == 3 else 1.9)
        for f in range(levels):
            z0 = 1.3 if f == 0 else 4.2 + 3.0 * (f - 1) + 0.85
            for k, uc in enumerate(axes):
                if f == 0 and abs(uc - L / 2) < 1.2:
                    continue
                holes.append(window(mb, w, uc, 1.2, z0, 1.85 if f else 2.0, depth=0.22, surround=0.16))
        # gable windows: two and one
        gz = eave + 0.8
        for uc in (L * 0.36, L * 0.64):
            holes.append(window(mb, w, uc, 1.0, gz, 1.6, depth=0.2, surround=0.14))
        if gable == 'stepped':
            holes.append(window(mb, w, L / 2, 0.9, gz + 3.2, 1.4, depth=0.2, surround=0.14))
        else:
            ring_r = 0.55
            oc = [(L / 2 + ring_r * math.cos(2 * math.pi * k / 16), gz + 4.6 + ring_r * math.sin(2 * math.pi * k / 16)) for k in range(16)]
            holes.append(oc)
            P.reveal(mb, w.F, oc, -0.2, 0.0, K['trim'])
            P.poly2d(mb, w.F, oc, [], -0.2, K['glass'])
            lathe_ring_on_wall(mb, w, L / 2, gz + 4.6, ring_r, ring_r + 0.25, 0.08, K['trim'], n=16)
        door = P.arch_pts(L / 2, 1.5, 0.0, 2.3, n=8)
        holes.append(door)
        P.reveal(mb, w.F, door, -0.4, 0.0, K['trim'])
        P.poly2d(mb, w.F, door, [], -0.4, K['door'])
        for s_ in (-1, 1):
            P.fbox(mb, w.F, L / 2 + s_ * 1.05 - 0.25, L / 2 + s_ * 1.05 + 0.25, 0.0, 3.3, 0.0, 0.2, K['trim'])
        P.fbox(mb, w.F, L / 2 - 1.5, L / 2 + 1.5, 3.3, 3.7, 0.0, 0.3, K['trim'])
        outline = [(0.0, 0.0), (L, 0.0)] + [(u, z) for u, z in reversed(P.gable_outline(gable, L, eave, rise))]
        P.poly2d(mb, w.F, outline, holes, 0.0, K['plaster'])
        gtop = max(z for _, z in outline)
        # copings along the gable's top edge, scrolls on the steps (stone), quoins at the corners
        go = P.gable_outline(gable, L, eave, rise)
        for (u0, z0), (u1, z1) in zip(go, go[1:]):
            if abs(u1 - u0) < 1e-3 and abs(z1 - z0) < 1e-3:
                continue
            P.fbox(mb, w.F, min(u0, u1) - 0.05, max(u0, u1) + 0.05, min(z0, z1) - 0.12 if abs(z1 - z0) < 0.05 else min(z0, z1),
                   max(z0, z1) + (0.0 if abs(z1 - z0) > 0.05 else 0.04), -0.3, 0.12, K['trim'])
        if gable == 'stepped':
            for (u0, z0), (u1, z1) in zip(go, go[1:]):
                if abs(z1 - z0) < 0.05 and u1 - u0 > 0.2 and z0 > eave + 0.2:
                    for uu in (u0, u1):
                        lathe(mb, w.p(uu, z0, -0.1).xy, [(0.18, z0), (0.12, z0 + 0.35), (0.16, z0 + 0.45), (0.0, z0 + 0.7)], 6, K['trim'])
            lathe(mb, w.p(L / 2, gtop, -0.1).xy, [(0.12, gtop), (0.08, gtop + 1.4), (0.0, gtop + 1.6)], 6, K['metal'])
            # dark iron wall anchors, two per window row between the axes
            for f in range(1, levels):
                zz = 4.2 + 3.0 * (f - 1) + 2.95
                for uc in ((axes[0] + axes[1]) / 2, (axes[1] + axes[2]) / 2):
                    P.fbox(mb, w.F, uc - 0.04, uc + 0.04, zz - 0.35, zz + 0.35, 0.0, 0.04, K['metal'])
                    P.fbox(mb, w.F, uc - 0.22, uc + 0.22, zz - 0.04, zz + 0.04, 0.0, 0.04, K['metal'])
        P.fbox(mb, w.F, -0.05, L + 0.05, eave - 0.25, eave, 0.0, 0.18, K['trim'])
        P.fbox(mb, w.F, 0.0, L, 0.0, 0.5, 0.0, 0.08, K['rustic'])
        # the roof: a steep saddle behind the gable, ridge from the front to the back
        inward = -Vector((w.F.n.x, w.F.n.y))
        c = (fa + fb) / 2 + inward * depth / 2
        roof(mb, (c.x, c.y), inward, depth / 2 - 0.05, L / 2, eave, rise, K['roofmetal'], 'gable', over=0.0, gable_mat=K['plaster'])
        out.append(pt)
    return out


# ================================================================ Stortorgsbrunnen
def stortorgsbrunnen(low=False):
    """Stortorgsbrunnen (Erik Palmstedt, 1778), OSM node 1811685742 (plan 5.78, -4.22). Sandstone, an eight-sided
    well house with rusticated courses, lion head spouts with iron pipes over stone troughs on four sides, a cornice,
    an attic and a capped top. Kept inside the 3.5 m square the city's collision already has (tools/slice/build_city.py).
    After Ellgaard 2019 (CC BY-SA 4.0) [form from the photo, heights a guess]."""
    x, y = PLAN['well']
    st = Part('lm_stortorgsbrunnen', tint=(0.66, 0.58, 0.50), trim=(0.70, 0.64, 0.56), base=(0.52, 0.42, 0.38))
    mb = st.mb
    c = (x, y)
    lathe(mb, c, [(1.62, 0.0), (1.62, 0.25), (1.42, 0.3)], 8, K['stone'], cap_top=True)
    prof = []
    z = 0.3
    for k in range(5):     # rusticated courses
        prof += [(1.3, z), (1.3, z + 0.42), (1.26, z + 0.44), (1.26, z + 0.46)]
        z += 0.46
    lathe(mb, c, prof + [(1.3, z)], 8, K['stone'], cap_top=False)
    lathe(mb, c, [(1.3, z), (1.45, z + 0.12), (1.5, z + 0.3), (1.22, z + 0.36)], 8, K['stone'], cap_top=True)
    z += 0.36
    lathe(mb, c, [(1.0, z), (1.0, z + 0.55), (1.1, z + 0.65), (0.8, z + 0.72)], 8, K['stone'], cap_top=True)
    z += 0.72
    lathe(mb, c, [(0.7, z), (0.55, z + 0.6), (0.62, z + 0.7), (0.3, z + 0.9), (0.0, z + 1.1)], 8, K['stone'])
    if low:
        return [st]
    for i in range(4):
        a = math.pi / 8 * 0 + math.pi / 2 * i
        d = Vector((math.cos(a), math.sin(a)))
        hc = Vector(c) + d * 1.33
        kit.sphere(mb, (hc.x, hc.y, 1.25), 0.24, K['stone'], n=8, rings=5)           # lion head
        lathe(mb, (hc.x + d.x * 0.12, hc.y + d.y * 0.12), [(0.06, 1.0), (0.06, 1.12)], 6, K['metal'])
        w = Wall(tuple(Vector(c) + d * 1.3 + Vector((-d.y, d.x)) * 0.05), tuple(Vector(c) + d * 1.3 - Vector((-d.y, d.x)) * 0.05))
        P.fbox(mb, w.F, -0.03, 0.13, 1.05, 1.1, 0.0, 0.45, K['metal'])               # spout pipe
        tc = Vector(c) + d * 1.5          # stone trough
        kit.box(mb, (tc.x, tc.y), (d.y, -d.x), None, 0.42, 0.22, 0.0, 0.45, K['stone'])
    return [st]



# ================================================================ Finska kyrkan
def finska_kyrkan(low=False):
    """Finska kyrkan (Slottsbacken 2C, the former Lilla Bollhuset), way 108375145. Parts: the hall 1557424923 (16 m,
    7.5 m saddle roof), the east wing 1557424925 (12 m, 3.5 m saddle), a low annex 1557424924 (6.5 m, skillion).
    After Chris06 2023 (CC0) and Halldin 2007 (CC BY-SA 3.0): ochre orange plaster, white window frames, a curved
    gable with scrolls on the west end, a red tile roof, a small cross on the ridge."""
    OCHRE = (0.88, 0.58, 0.27)
    fk = Part('lm_finska', tint=OCHRE, trim=(0.95, 0.92, 0.85), base=(0.74, 0.50, 0.26), roof=(1.0, 0.92, 0.88), frame=WHITE, door=(0.24, 0.16, 0.10))
    mb = fk.mb
    own = {108375145}

    def wins(mb_, w, z0, z1, rows=(1.4, 4.9), h=2.1):
        n = max(1, int((w.L - 1.0) / 2.7))
        hs = []
        for uc in kit.axes_even(w.L, n, min(1.5, w.L / 2)):
            for zz in rows:
                if zz + h < z1 - 0.3:
                    hs.append(window(mb_, w, uc, 1.25, zz, h, depth=0.22, surround=0.1))
        return hs

    def wins3(mb_, w, z0, z1):      # the east wing: three storeys under the gable (Chris06 2023)
        return wins(mb_, w, z0, z1, rows=(1.2, 3.9, 6.5), h=1.6)
    hall = PARTS[1557424923]['poly'][:-1]
    walled_prism(mb, hall, 0.0, 8.5, K['plaster'], own, None if low else wins, band=None if low else (lambda mb_, w: P.fbox(mb_, w.F, -0.1, w.L + 0.1, 8.2, 8.5, 0.0, 0.3, K['trim'])))
    c, ax, hl, hw = kit.rect_of(hall)
    roof(mb, c, ax, hl, hw, 8.5, 7.5, K['rooftile'], 'gable', over=0.3, gable_mat=K['plaster'])
    east = PARTS[1557424925]['poly'][:-1]
    walled_prism(mb, east, 0.0, 8.5, K['plaster'], own, None if low else wins3)
    c2, ax2, hl2, hw2 = kit.rect_of(east)
    roof(mb, c2, ax2, hl2 - 0.05, hw2, 8.5, 3.5, K['rooftile'], 'gable', over=0.0, gable_mat=K['plaster'])
    annex = PARTS[1557424924]['poly'][:-1]
    walled_prism(mb, annex, 0.0, 5.0, K['plaster'], own, None)
    kit.tri_fan_poly(mb, [annex], 5.0, K['rooftile'])
    if low:
        return [fk]
    # the curved gable: the east wing's north end towards Slottsbacken (Chris06 2023 shows it from the north east)
    w = Wall((103.5, 82.5), (96.7, 82.7))      # faces north
    L = w.L
    go = P.gable_outline('volute', L, 8.5, 3.6)
    gpoly = [(0.0, 8.5), (L, 8.5)] + [(u, z) for u, z in reversed(go)][1:-1]
    P.poly2d(mb, w.F, gpoly, [], 0.02, K['plaster'])
    for (u0, z0), (u1, z1) in zip(go, go[1:]):
        seg = Vector((u1 - u0, z1 - z0))
        if seg.length < 0.02:
            continue
        nn = Vector((-seg.y, seg.x)).normalized() * 0.18
        q = [w.p(u0, z0, 0.0), w.p(u1, z1, 0.0), w.p(u1 + nn.x, z1 + nn.y, 0.0), w.p(u0 + nn.x, z0 + nn.y, 0.0)]
        qf = [x + w.F.n * 0.2 for x in q]
        face(mb, qf, K['trim'], w.F.n)
        face(mb, [q[3], q[2], qf[2], qf[3]], K['trim'], w.F.t * nn.x + UP * nn.y)
        face(mb, [w.p(u0, z0, -3.0), w.p(u1, z1, -3.0), q[1], q[0]], K['plaster'], w.F.t * nn.x + UP * nn.y)
    hole = P.rect(L / 2 - 0.5, 9.4, L / 2 + 0.5, 10.8)
    P.poly2d(mb, w.F, hole, [], 0.04, K['glass'])
    P.fbox(mb, w.F, L / 2 - 0.58, L / 2 + 0.58, 9.32, 10.88, 0.02, 0.08, K['frame'])
    # the ridge cross
    rc = Vector(c) + Vector(ax) * 2.0
    P.fbox(mb, Wall((rc.x - 0.3, rc.y), (rc.x + 0.3, rc.y)).F, 0.25, 0.35, 16.0, 17.6, -0.05, 0.05, K['metal'], skip_back=False)
    P.fbox(mb, Wall((rc.x - 0.3, rc.y), (rc.x + 0.3, rc.y)).F, -0.1, 0.7, 17.0, 17.1, -0.05, 0.05, K['metal'], skip_back=False)
    return [fk]


# ================================================================ Riddarhuset
def riddarhuset(low=False):
    """Riddarhuset, way 8049544, on Stadsholmen west of Riddarhustorget. Parts: the body 1552913405 (25 m with a 7.5 m
    roof) and the upper roof 1552913406 (25 to 26 m): a säteritak (two slopes with a low vertical step between) in
    patinated copper. After Vågen 2015 (CC BY-SA 4.0) and Tirén 2011 (CC BY-SA 3.0): red brick between sandstone
    Corinthian pilasters on every axis, two main storeys of tall windows over a low ground floor, statues at the
    roof's corners [the colours are from the photos, the brick is OSM's 'brown']."""
    BRICK = (0.55, 0.35, 0.25)
    rh = Part('lm_riddarhuset', tint=BRICK, trim=(0.80, 0.72, 0.58), base=(0.70, 0.64, 0.54), roof=(0.50, 0.60, 0.50), frame=(0.86, 0.84, 0.78), door=(0.22, 0.14, 0.08))
    mb = rh.mb
    ring = kit.ring_ccw(ring_of(_Poly(PARTS[1552913405]['poly']).simplify(0.6)))
    EAVE = 16.8
    c, ax, hl, hw = kit.rect_of(ring)
    if low:
        prism(mb, ring, 0.0, EAVE, K['brick'])
        roof(mb, c, ax, hl, hw, EAVE, 26.0 - EAVE, K['roofmetal'], 'mansard', over=0.4)
        return [rh]
    own = {8049544}
    for i in range(len(ring)):
        a, b = ring[i], ring[(i + 1) % len(ring)]
        w = Wall(a, b)
        if w.L < 1.0:
            continue
        holes = []
        if not party(a, b, own):
            n = max(1, int((w.L - 2.0) / 4.6) + 1)
            axes = kit.axes_even(w.L, n, min(2.6, w.L / 2))
            for k, uc in enumerate(axes):
                holes.append(window(mb, w, uc, 1.4, 1.0, 1.8, depth=0.3, surround=0.16, wall_mat=K['brick']))
                holes.append(window(mb, w, uc, 1.9, 4.2, 4.0, depth=0.32, surround=0.24, pediment='tri' if k % 2 else 'seg', wall_mat=K['brick']))
                holes.append(window(mb, w, uc, 1.9, 10.0, 3.6, depth=0.32, surround=0.24, wall_mat=K['brick']))
            for k in range(len(axes) - 1):
                um = (axes[k] + axes[k + 1]) / 2
                pilaster(mb, w, um, 0.9, 3.4, 14.8, K['trim'], proj=0.22)
            for uu in (0.55, w.L - 0.55):
                pilaster(mb, w, uu, 1.1, 3.4, 14.8, K['trim'], proj=0.25)
            # garland panels in the frieze between the floors (Riddarhuset's sandstone reliefs)
            for uc in axes:
                P.fbox(mb, w.F, uc - 1.0, uc + 1.0, 8.6, 9.3, 0.0, 0.08, K['trim'])
        wall_holes(mb, w, 0.0, w.L, 0.0, 3.4, [h for h in holes if min(z for _, z in h) < 3.4], K['rustic'])
        wall_holes(mb, w, 0.0, w.L, 3.4, EAVE, [h for h in holes if min(z for _, z in h) >= 3.4], K['brick'])
        P.fbox(mb, w.F, -0.1, w.L + 0.1, 3.2, 3.6, 0.0, 0.3, K['trim'])
        P.fbox(mb, w.F, -0.2, w.L + 0.2, 14.8, 15.8, 0.0, 0.3, K['trim'])
        P.fbox(mb, w.F, -0.5, w.L + 0.5, 15.8, EAVE, 0.0, 0.7, K['trim'])
    roof(mb, c, ax, hl, hw, EAVE, 26.0 - EAVE, K['roofmetal'], 'mansard', over=0.5)
    # statues on the roof's four corners (Tirén 2011)
    ay = Vector((-ax[1], ax[0]))
    for su in (-1, 1):
        for sv in (-1, 1):
            q = Vector(c) + Vector(ax) * su * (hl - 0.2) + ay * sv * (hw - 0.2)
            box(mb, (q.x, q.y), ax, None, 0.45, 0.45, EAVE, EAVE + 0.9, K['trim'])
            kit.statue_figure(mb, (q.x, q.y, EAVE + 0.9), 2.1, K['trim'])
    return [rh]


# ================================================================ S:t Göran och draken, Köpmantorget
def _blob(mb, c, r, mat, yaw=0.0, pitch=0.0, n=10, rings=6):
    """An ellipsoid with radii r = (rx, ry, rz), turned by pitch (about its y axis) then yaw (about z)."""
    from mathutils import Matrix
    R = Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(pitch, 3, 'Y')
    c = Vector(c)
    rings_pts = []
    for j in range(rings + 1):
        th = math.pi * j / rings
        ring = []
        for i in range(n):
            ph = 2 * math.pi * i / n
            v = Vector((r[0] * math.sin(th) * math.cos(ph), r[1] * math.sin(th) * math.sin(ph), -r[2] * math.cos(th)))
            ring.append(c + R @ v)
        rings_pts.append(ring)
    for j in range(rings):
        A, B = rings_pts[j], rings_pts[j + 1]
        for i in range(n):
            i2 = (i + 1) % n
            q = [A[i], A[i2], B[i2], B[i]]
            mid = sum(q, Vector()) / 4
            if j == 0:
                face(mb, [A[i], B[i2], B[i]], mat, mid - c)
            elif j == rings - 1:
                face(mb, [A[i], A[i2], B[i]], mat, mid - c)
            else:
                face(mb, q, mat, mid - c)


def _limb(mb, a, b, r, mat, n=6):
    a, b = Vector(a), Vector(b)
    d = b - a
    L = d.length
    from mathutils import Matrix
    R = d.to_track_quat('Z', 'Y').to_matrix()
    ra = [a + R @ Vector((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), 0)) for i in range(n)]
    rb = [p + d for p in ra]
    for i in range(n):
        i2 = (i + 1) % n
        face(mb, [ra[i], ra[i2], rb[i2], rb[i]], mat, (ra[i] + ra[i2]) / 2 - a)


def sankt_goran(low=False):
    """S:t Göran och draken on Köpmantorget, OSM node 1030332716 (plan 166.8, 12.2): the bronze cast (1912) of the
    Notke group in Storkyrkan, on a stone pedestal. After Werner 2019 (CC BY-SA 4.0), green patina. The rider on a
    rearing horse with the sword raised, the dragon under the hooves; built from rough volumes, it reads as a
    mounted statue at the distances the game camera sees it [the pedestal's 3.6 m is a guess]."""
    x, y = 166.8, 12.2
    br = Part('lm_sankt_goran', tint=(0.60, 0.58, 0.55), trim=(0.66, 0.63, 0.58), roof=(0.30, 0.52, 0.44), base=(0.50, 0.48, 0.46))
    mb = br.mb
    Z = 3.6
    lathe(mb, (x, y), [(1.5, 0.0), (1.5, 0.3), (1.25, 0.35), (1.25, 0.6), (0.95, 0.75), (0.95, Z - 0.5), (1.15, Z - 0.3), (1.15, Z)], 4, K['stone'], rot=math.radians(20))
    if low:
        lathe(mb, (x, y), [(0.8, Z), (0.6, Z + 2.6), (0.0, Z + 3.3)], 6, K['roofmetal'])
        return [br]
    m = K['roofmetal']
    yaw = math.radians(110)
    f = Vector((math.cos(yaw), math.sin(yaw), 0))
    sd = Vector((-f.y, f.x, 0))
    base = Vector((x, y, Z))
    # dragon: a coiled body, a raised neck and head, spread wings with spikes
    _blob(mb, base + f * 0.3 + UP * 0.35, (1.0, 0.55, 0.35), m, yaw=yaw)
    _limb(mb, base + f * 0.8 + UP * 0.4, base + f * 1.2 + sd * 0.3 + UP * 1.1, 0.18, m)
    _blob(mb, base + f * 1.25 + sd * 0.35 + UP * 1.2, (0.32, 0.16, 0.14), m, yaw=yaw + 0.6)
    for s_ in (-1, 1):
        w0 = base + sd * s_ * 0.3 + UP * 0.6
        face(mb, [w0, w0 + sd * s_ * 0.9 + UP * 0.9 - f * 0.2, w0 - f * 0.7 + UP * 0.4], m, sd * s_)
        face(mb, [w0, w0 - f * 0.7 + UP * 0.4, w0 + sd * s_ * 0.9 + UP * 0.9 - f * 0.2], m, -sd * s_)
    _limb(mb, base - f * 0.6 + UP * 0.3, base - f * 1.3 + sd * 0.4 + UP * 0.15, 0.12, m)       # tail
    # the horse, rearing: hind legs on the dragon, body pitched up
    hip = base - f * 0.45 + UP * 1.35
    sh = base + f * 0.55 + UP * 1.95
    body_c = (hip + sh) / 2
    pitch = -math.atan2((sh - hip).z, (sh - hip).xy.length)
    _blob(mb, body_c, (0.75, 0.33, 0.38), m, yaw=yaw, pitch=pitch)
    _limb(mb, sh + UP * 0.1, sh + f * 0.35 + UP * 0.8, 0.16, m)                                  # neck
    _blob(mb, sh + f * 0.55 + UP * 0.95, (0.32, 0.12, 0.14), m, yaw=yaw, pitch=0.6)            # head
    for s_ in (-1, 1):
        _limb(mb, hip + sd * s_ * 0.2, base - f * 0.5 + sd * s_ * 0.25 + UP * 0.45, 0.09, m)      # hind legs
        _limb(mb, sh + sd * s_ * 0.2 - UP * 0.1, sh + f * 0.55 + sd * s_ * 0.25 - UP * 0.35, 0.08, m)   # front legs, raised
    _limb(mb, hip - f * 0.2, hip - f * 0.8 - UP * 0.5, 0.07, m)                                    # horse tail
    # the rider: legs astride, torso, head with helmet plume, the sword arm up
    seat = body_c + UP * 0.35
    _blob(mb, seat + UP * 0.45, (0.2, 0.22, 0.38), m, yaw=yaw, pitch=-0.15)
    kit.sphere(mb, (seat + UP * 0.98).to_tuple(), 0.14, m, n=8, rings=5)
    _limb(mb, seat + UP * 1.05, seat + UP * 1.4 - f * 0.2, 0.05, m)
    for s_ in (-1, 1):
        _limb(mb, seat + sd * s_ * 0.18, seat + sd * s_ * 0.35 - UP * 0.55 + f * 0.1, 0.07, m)
    hand = seat + UP * 1.55 + sd * 0.35 - f * 0.1
    _limb(mb, seat + UP * 0.75 + sd * 0.2, hand, 0.06, m)
    _limb(mb, hand, hand + UP * 0.9 - f * 0.3, 0.03, K['metal'])
    _limb(mb, seat + UP * 0.7 - sd * 0.2, seat + UP * 0.5 - sd * 0.3 + f * 0.45, 0.055, m)
    return [br]


# ================================================================ Mårten Trotzigs gränd
TROTZIG = [(106.29, -241.52), (107.32, -238.73), (109.14, -233.27), (109.42, -232.6), (111.13, -226.81), (116.77, -208.65)]


def marten_trotzig(low=False):
    """Mårten Trotzigs gränd, the pilot's alley line (ALLEY_LL in blender/pilot_gamla_stan.py, OSM). After AleWi 2023
    (CC BY-SA 4.0) and Ellgaard 2013 (CC BY-SA 3.0): a black painted socle about a metre high on both walls, light
    plaster above, 36 granite steps, a wall lantern. The game's ground is flat, so the steps are stone treads with
    shadow joints only 3 cm high; the real rise (about 5 m) needs a height field (docs/stan-landmarken.md, open).
    The houses' walls stand 3 m apart in OSM; the real 0.9 m is the separate entry 'marten-trotzigs-grand-smal'."""
    pt = Part('lm_trotzig', tint=(0.86, 0.78, 0.60), base=(0.05, 0.05, 0.05), trim=(0.62, 0.60, 0.56))
    mb = pt.mb
    if low:
        return []
    from shapely.geometry import LineString
    line = LineString(TROTZIG)
    # the black socle on every house wall that runs along the alley within 2 m
    for o in PLAN['outlines']:
        pg = _Poly(o['poly'])
        if pg.distance(line) > 2.2:
            continue
        rr = kit.ring_ccw(list(pg.exterior.coords)[:-1])
        for i in range(len(rr)):
            a, b = rr[i], rr[(i + 1) % len(rr)]
            seg = LineString([a, b])
            if seg.length < 0.5 or seg.distance(line) > 2.2:
                continue
            ta = (Vector(b) - Vector(a)).normalized()
            tl = (Vector(TROTZIG[-1]) - Vector(TROTZIG[0])).normalized()
            if abs(ta.dot(tl)) < 0.8:
                continue
            w = Wall(a, b)
            # only the part of the edge that lies along the alley
            us = []
            for k in range(41):
                u = w.L * k / 40
                q = w.p(u, 0, 0.3)
                if line.distance(_Pt(q.x, q.y)) < 2.2:
                    us.append(u)
            if not us:
                continue
            P.fbox(mb, w.F, min(us), max(us), 0.0, 1.05, 0.0, 0.025, K['rustic'])
    # the steps: 36 granite treads 0.32 m deep across the alley's upper part, a dark joint before each
    L = line.length
    s0, s1 = 0.22 * L, 0.95 * L
    for k in range(36):
        sm = s0 + (s1 - s0) * (k + 0.5) / 36
        q = line.interpolate(sm)
        q2 = line.interpolate(min(L, sm + 0.5))
        q1 = line.interpolate(max(0.0, sm - 0.5))
        t = (Vector((q2.x, q2.y)) - Vector((q1.x, q1.y))).normalized()
        box(mb, (q.x, q.y), t, None, 0.15, 1.6, 0.0, 0.03, K['stone'])
        qq = Vector((q.x, q.y)) - t * 0.17
        box(mb, (qq.x, qq.y), t, None, 0.012, 1.6, 0.0, 0.012, K['metal'])
    return [pt]


def marten_trotzig_smal(low=False):
    """The alley at its real width (0.9 m at the narrowest, the pilot's width() in alley_setup): the west side's
    walls carried out into the street as a thickening up to the neighbours' eaves, plaster like the alley's. Only
    with the matching collision (placement.json 'obstacles', kind 'poly'); without it the characters walk into it."""
    pt = Part('lm_trotzig_smal', tint=(0.86, 0.78, 0.60), base=(0.05, 0.05, 0.05), trim=(0.62, 0.60, 0.56), roof=(0.07, 0.07, 0.075))
    mb = pt.mb
    for ring, h in TROTZIG_INFILL():
        walled_prism(mb, ring, 0.0, h, K['plaster'], set(), None, band=lambda mb_, w: P.fbox(mb_, w.F, 0.0, w.L, 0.0, 1.05, 0.0, 0.025, K['rustic']))
        kit.tri_fan_poly(mb, [ring], h, K['roofmetal'])
    return [pt]


def TROTZIG_INFILL():
    """Strips along the alley's east side (one per house) that leave 0.9 to 1.3 m between the walls."""
    from shapely.geometry import LineString
    line = LineString(TROTZIG)
    U = _union([_Poly(o['poly']) for o in PLAN['outlines'] if _Poly(o['poly']).distance(line) < 3.0])
    out = []
    L = line.length
    corridor = []
    for k in range(25):
        s_ = L * k / 24
        q = line.interpolate(s_)
        wd = 0.9 if 0.25 * L < s_ < 0.85 * L else 1.3
        corridor.append((s_, q, wd))
    left = []
    for s_, q, wd in corridor:
        q1 = line.interpolate(max(0.0, s_ - 0.5))
        q2 = line.interpolate(min(L, s_ + 0.5))
        t = (Vector((q2.x, q2.y)) - Vector((q1.x, q1.y))).normalized()
        n = Vector((-t.y, t.x))
        left.append((Vector((q.x, q.y)) + n * wd / 2, Vector((q.x, q.y)) - n * wd / 2))
    lane = _Poly([tuple(a) for a, _ in left] + [tuple(b) for _, b in reversed(left)])
    street = line.buffer(2.0, cap_style=2)
    fill = street.difference(lane.buffer(0.0)).difference(U)
    for g in (fill.geoms if hasattr(fill, 'geoms') else [fill]):
        if g.geom_type != 'Polygon' or g.area < 0.5:
            continue
        near = [o for o in PLAN['outlines'] if _Poly(o['poly']).distance(g) < 0.2]
        hs = [(_f(o['tags'].get('height')) or (4.0 + 3.1 * ((_f(o['tags'].get('building:levels')) or 4) - 1))) for o in near]
        h = min(hs) if hs else 12.0
        out.append((kit.ring_ccw(list(g.exterior.coords)[:-1]), min(h, 16.0)))
    return out


# ================================================================ Järntorget: Södra Bankohuset and the outdoor tables
JT_CAFES = [  # (OSM shop node in plan x, y; its street wall in city.json as plan x1, y1, x2, y2, read 2026-10-29)
    ((140.12, -272.65), (140.880, -270.548, 140.299, -270.381)),    # Nova
    ((126.93, -243.67), (119.001, -244.669, 128.913, -245.115)),    # Sundbergs
    ((112.49, -239.75), (111.548, -241.417, 111.928, -241.658)),    # Café Järntorget
    ((137.57, -241.52), (131.851, -244.101, 141.478, -240.949)),    # Tre Valv
    ((145.50, -238.30), (141.478, -240.949, 145.245, -239.092)),    # Jerntorgith
    ((106.53, -248.57), (111.639, -248.212, 99.257, -239.356))]     # Café Piazza


JT_SHIFT = {}
# Café Piazza: no terrace. Its facade in the list runs past the mouth of Mårten Trotzigs gränd; with the walkway the
# terrace stood on the alley's mouth, and without it on Café Järntorget's door (the assembly, 2026-10-29).
JT_SKIP = {(106.53, -248.57)}
JT_WALK = 1.8   # a walkway between the facade and the terrace: the cafés' doors stay open (the hero, the people, the raptors)


def jt_frame(x, y, x1, y1, x2, y2):
    """The terrace's front corner point o on its facade (the shop node projected onto the wall, JT_WALK out), the facade's
    direction t and the normal n towards the square."""
    a, b = Vector((x1, y1)), Vector((x2, y2))
    t = (b - a).normalized()
    n = Vector((t.y, -t.x))
    if n.dot(Vector((136.0, -252.0)) - Vector((x, y))) < 0:
        n = -n
    p = a + t * ((Vector((x, y)) - a).dot(t) + JT_SHIFT.get((x, y), 0.0))
    o = p + n * JT_WALK
    if (x, y) in JT_SKIP:
        return o, t, n, False
    box_ = _Poly([tuple(o - t * 3.0), tuple(o + t * 3.0), tuple(o + t * 3.0 + n * 3.0), tuple(o - t * 3.0 + n * 3.0)])
    clear = not any(pg.intersects(box_) for _, pg in _ALL)   # a café whose facade in the list is a stub: no terrace
    return o, t, n, clear


def jarntorget(low=False):
    """Järntorget. Södra Bankohuset (relation 2213839, rings -35421424 and -35421433: 27.5 m, 5 storeys, #F5EED5,
    copper roof) as its own model: rusticated ground floor, window pediments on the main floor, a central portal,
    cornice and a hip roof [after Ellgaard 2019 and Lenz 2022 (CC0)]. The outdoor tables of the six cafés and
    restaurants OSM has on the square (src_assets/utseende/houses.json shops): tables, chairs, red umbrellas and a
    low black fence, 6 by 3 m in front of each, as in the photos (summer)."""
    CREAM = (0.90, 0.82, 0.62)       # OSM #F5EED5 is paler; Ellgaard 2019 and Lenz 2022 show a warm yellow cream
    bk = Part('lm_sodra_bankohuset', tint=CREAM, trim=(0.86, 0.80, 0.66), base=(0.84, 0.78, 0.64), roof=COPPER_DARK, frame=WHITE, door=(0.25, 0.16, 0.10))
    ut = Part('lm_jarntorget_servering', tint=(0.85, 0.85, 0.82), fabric=(0.62, 0.07, 0.07), roof=(0.62, 0.07, 0.07), base=(0.1, 0.1, 0.1))
    mb = bk.mb
    U = _union([_Poly(OUTL[i]['poly']) for i in (-35421424, -35421433)]).buffer(0.05, join_style=2).buffer(-0.05, join_style=2).simplify(0.3)
    ring = kit.ring_ccw(ring_of(U))
    own = {-35421424, -35421433}
    EAVE = 23.0
    if low:
        prism(mb, ring, 0.0, EAVE, K['plaster'])
        court_roof(mb, ring, [], EAVE, 27.5, 0.0, 6.0)
        return [bk]
    for i in range(len(ring)):
        a, b = ring[i], ring[(i + 1) % len(ring)]
        w = Wall(a, b)
        if w.L < 0.5:
            continue
        holes = []
        if not party(a, b, own) and w.L > 3.0:
            n = max(1, int((w.L - 1.6) / 3.6) + 1)
            axes = kit.axes_even(w.L, n, min(1.8, w.L / 2))
            mid = len(axes) // 2
            for k, uc in enumerate(axes):
                if k == mid and w.L > 12:
                    door = P.arch_pts(uc, 2.4, 0.0, 3.6, n=8)
                    holes.append(door)
                    P.reveal(mb, w.F, door, -0.5, 0.0, K['rustic'])
                    P.poly2d(mb, w.F, door, [], -0.5, K['door'])
                else:
                    holes.append(window(mb, w, uc, 1.5, 1.2, 2.6, head='arch', depth=0.3, surround=0.15, wall_mat=K['rustic']))
                holes.append(window(mb, w, uc, 1.5, 6.4, 3.0, depth=0.25, surround=0.2, pediment='tri' if k % 2 else 'seg'))
                holes.append(window(mb, w, uc, 1.5, 11.0, 2.8, depth=0.25, surround=0.2))
                holes.append(window(mb, w, uc, 1.5, 15.2, 2.6, depth=0.25, surround=0.18))
                holes.append(window(mb, w, uc, 1.3, 19.4, 1.9, depth=0.22, surround=0.15))
        lo = [h for h in holes if min(z for _, z in h) < 5.0]
        hi = [h for h in holes if min(z for _, z in h) >= 5.0]
        wall_holes(mb, w, 0.0, w.L, 0.0, 5.0, lo, K['rustic'])
        kit.rustication(mb, w, 0.0, w.L, 0.0, 5.0, 0.5, K['rustic'], holes=lo, proj=0.05, gap=0.05)
        wall_holes(mb, w, 0.0, w.L, 5.0, EAVE, hi, K['plaster'])
        P.fbox(mb, w.F, -0.1, w.L + 0.1, 5.0, 5.5, 0.0, 0.28, K['trim'])
        P.fbox(mb, w.F, -0.5, w.L + 0.5, EAVE - 0.8, EAVE, 0.0, 0.75, K['trim'])
        for u0, u1 in ((0.0, 1.2), (w.L - 1.2, w.L)):
            if w.L > 6:
                kit.rustication(mb, w, u0, u1, 5.5, EAVE - 0.8, 0.6, K['trim'], proj=0.1, gap=0.06)
    court_roof(mb, ring, [], EAVE, 27.5, 0.2, 6.0)
    # outdoor tables
    um = ut.mb
    for (x, y), (x1, y1, x2, y2) in JT_CAFES:
        o, t, n, clear = jt_frame(x, y, x1, y1, x2, y2)
        if not clear:
            continue
        for k in range(3):
            tc = o + n * 1.4 + t * (k - 1) * 1.9
            lathe(um, tc.to_tuple(), [(0.05, 0.0), (0.04, 0.72), (0.36, 0.72), (0.36, 0.76)], 8, K['metal'])
            for s_ in (-1, 1):
                cc = tc + n * s_ * 0.6
                box(um, cc.to_tuple(), t, None, 0.2, 0.2, 0.42, 0.46, K['benchwood'])
                box(um, (cc + n * s_ * 0.2).to_tuple(), t, None, 0.2, 0.02, 0.46, 0.9, K['benchwood'])
                for dd in ((0.17, 0.17), (-0.17, 0.17), (0.17, -0.17), (-0.17, -0.17)):
                    q = cc + t * dd[0] + n * dd[1]
                    box(um, q.to_tuple(), t, None, 0.015, 0.015, 0.0, 0.42, K['metal'])
        for k in (-1, 1):
            uc = o + n * 1.4 + t * k * 1.6
            lathe(um, uc.to_tuple(), [(0.03, 0.0), (0.03, 2.3)], 6, K['metal'])
            lathe(um, uc.to_tuple(), [(1.25, 2.05), (0.0, 2.55)], 8, K['fabric'])
            lathe(um, uc.to_tuple(), [(1.25, 2.05), (1.25, 1.85)], 8, K['fabric'], cap_top=False)
        # the fence: 6 m along the front, 3 m out
        corners = [o - t * 3.0, o - t * 3.0 + n * 3.0, o + t * 3.0 + n * 3.0, o + t * 3.0]
        for p0, p1 in zip(corners, corners[1:]):
            ww = Wall(tuple(p0), tuple(p1))
            P.fbox(um, ww.F, 0.0, ww.L, 0.85, 0.9, -0.02, 0.02, K['metal'], skip_back=False)
            P.fbox(um, ww.F, 0.0, ww.L, 0.15, 0.85, -0.01, 0.01, K['fabric'], skip_back=False)
            for k in range(int(ww.L / 1.5) + 1):
                u = min(ww.L, k * 1.5)
                P.fbox(um, ww.F, u - 0.02, u + 0.02, 0.0, 0.9, -0.02, 0.02, K['metal'], skip_back=False)
    return [bk, ut]


def jt_obstacles():
    """The outdoor tables' fences as boxes (centre, axis, half sizes) for the collision."""
    out = []
    for (x, y), (x1, y1, x2, y2) in JT_CAFES:
        o, t, n, clear = jt_frame(x, y, x1, y1, x2, y2)
        if not clear:
            continue
        c = o + n * 1.5
        out.append(dict(kind='box', c=(round(c.x, 2), round(c.y, 2)), axis=(round(t.x, 4), round(t.y, 4)), half=(3.0, 1.5)))
    return out


# ================================================================ registry
REG = {
    'storkyrkan': dict(name='Storkyrkan', osm=[8049504], prio=1, fn=storkyrkan),
    'tyska-kyrkan': dict(name='Tyska kyrkan', osm=[8049509], prio=2, fn=tyska_kyrkan),
    'slottet-ost': dict(name='Kungliga slottet, östra halvan', osm=[-550313], prio=2, fn=lambda low=False: slottet(low, 'ost')),
    'slottet-vast': dict(name='Kungliga slottet, västra halvan', osm=[-550304], prio=2, fn=lambda low=False: slottet(low, 'vast')),
    'borshuset': dict(name='Börshuset', osm=[-4080944, -4080953], prio=1, fn=borshuset),
    'stortorget-gavlar': dict(name='Schantzska och Seyfridtzska huset', osm=[406181935, 406181936], prio=1, fn=stortorget_row),
    'stortorgsbrunnen': dict(name='Stortorgsbrunnen', osm=[], anchor=tuple(PLAN['well']), prio=1, fn=stortorgsbrunnen),
    'finska-kyrkan': dict(name='Finska kyrkan', osm=[108375145], prio=3, fn=finska_kyrkan),
    'riddarhuset': dict(name='Riddarhuset', osm=[8049544], prio=3, fn=riddarhuset),
    'sankt-goran': dict(name='S:t Göran och draken', osm=[], anchor=(166.8, 12.2), prio=2, fn=sankt_goran,
                        obstacle=dict(kind='box', c=(166.8, 12.2), axis=(math.cos(math.radians(20)), math.sin(math.radians(20))), half=(1.5, 1.5))),
    'marten-trotzigs-grand': dict(name='Mårten Trotzigs gränd', osm=[], anchor=(111.13, -226.81), prio=1, fn=marten_trotzig),
    'jarntorget': dict(name='Järntorget och Södra Bankohuset', osm=[-35421424, -35421433], prio=2, fn=jarntorget,
                       obstacles=jt_obstacles),
    'marten-trotzigs-grand-smal': dict(name='Mårten Trotzigs gränd i sin verkliga bredd', osm=[], anchor=(111.13, -226.81), prio=1,
                                       fn=marten_trotzig_smal, optional=True, obstacles=lambda: [dict(kind='poly', ring=[[round(x, 3), round(y, 3)] for x, y in r]) for r, _ in TROTZIG_INFILL()]),
    'obelisken': dict(name='Obelisken', osm=[], anchor=(40.75, 95.45), prio=2, fn=obelisken, obstacle=dict(kind='box', c=(40.75, 95.45), half=2.2, rot=15)),
    # Junotäppan and Storkyrkoskolan (blender/landmarks/junotappan.py, tools/slice/junotappan.py). Their collision is
    # in the nav pass tools/slice/junotappan_nav.py, not here: build_city.py is not rerun for it.
    'junotappan': dict(name='Junotäppan och skolgården', osm=[], anchor=(90.0, -178.0), prio=1, fn=lambda low=False: JUNO.junotappan(low)),
    'junotappan-trad': dict(name='Träden i Junotäppan och på Tyska brunnsplan', osm=[], anchor=(90.0, -178.0), prio=1,
                            fn=lambda low=False: JUNO.junotappan_trad(low), whole='trad'),
    'storkyrkoskolan': dict(name='Storkyrkoskolan', osm=[442728133], prio=1, fn=lambda low=False: JUNO.storkyrkoskolan(low)),
    # Gamla stans tunnelbanestation where OSM's building=roof (way 23745132) was raised as a house
    # (blender/landmarks/tunnelbanan.py, tools/slice/tunnelbanan.py). Its collision: build_city.py takes the outline
    # from tunnelbanan.obstacles(), the rest is the nav pass tools/slice/tunnelbanan_nav.py.
    'tunnelbanan': dict(name='Gamla stans tunnelbanestation', osm=[], anchor=(-205.0, -180.0), prio=1,
                        fn=lambda low=False: TBANA.tunnelbanan(low)),
}


def _tile_of(oid):
    for t in PLAN['tiles']:
        if oid in t['buildings']:
            return t['id']
    # a landmark without an OSM building (a statue, a fountain): the tile its anchor lies in
    return None


def _tile_at(x, y):
    for t in PLAN['tiles']:
        if t['x0'] <= x < t['x1'] and t['z0'] <= -y < t['z1']:
            return t['id']
    return None


def replaced_ids():
    out = set()
    for e in REG.values():
        for oid in e['osm']:
            out.add(oid)
            for pc in PLAN['carved'].get(str(oid), []):
                out.add(pc['id'])
    return out


# Munkbroleden, Centralbron's viaduct and Slussen (blender/landmarks/munkbro_slussen.py, docs/munkbroleden-slussen.md):
# one landmark per tile it touches, and the trees of each tile as their own (built whole, like Junotäppan's).
if not os.environ.get('DINO_REGION') and MSL.exists():
    for _tid, (_x0, _z0, _x1, _z1) in MSL.tiles().items():
        REG['ms_' + _tid] = dict(name='Munkbroleden och Slussen', osm=[], anchor=((_x0 + _x1) / 2, -(_z0 + _z1) / 2), prio=1,
                                 fn=lambda low=False, _t=_tid: MSL.build(_t, low))
        if MSL.has_trees(_tid):
            REG['mst_' + _tid] = dict(name='Munkbroledens träd', osm=[], anchor=((_x0 + _x1) / 2, -(_z0 + _z1) / 2), prio=1,
                                      fn=lambda low=False, _t=_tid: MSL.build_trees(_t, low), whole='trad')

REPLACED = replaced_ids()
TILE_OF = {k: (_tile_of(e['osm'][0]) if e['osm'] else _tile_at(*e['anchor'])) for k, e in REG.items()}


def _station():
    return not os.environ.get('DINO_REGION') and os.path.exists(TBANA.ST_JSON)


def ground_cuts():
    """Plan rings a tile's street ground leaves out: where a landmark that is no OSM house has its own ground."""
    return (TBANA.ground_cut() if _station() else []) + (MSL.ground_cut() if _station() and MSL.exists() else [])


def occluder_blocks(tile_id):
    """[(plan ring, height)] of landmarks that are no OSM house and stand in another tile: they throw a shadow into
    this one's bake (city_build.py occluders takes the houses from the plan's outlines)."""
    return (TBANA.occluder() if _station() and TILE_OF.get('tunnelbanan') != tile_id else []) + \
        (MSL.occluder() if _station() and MSL.exists() else [])


def for_tile(tid, optional=()):
    """The landmarks built in a tile; an optional one (REG[...]['optional']) only when named in `optional`."""
    return [k for k, t in TILE_OF.items() if t == tid and (not REG[k].get('optional') or k in optional)]


def build(lm_id, low=False):
    parts = REG[lm_id]['fn'](low=low)
    objs = []
    for i, p in enumerate(parts):
        ob = p.build(seed=1.7 * i + 0.3)
        if ob is not None:
            ob['landmark'] = lm_id
            objs.append(ob)
    return objs


def build_low(lm_id):
    return build(lm_id, low=True)


def obstacles(lm_id):
    """Collision the landmark adds to the city, as plan polygons: [{'what', 'ring': [[x, y], ...]}] (counter-
    clockwise). Boxes are given by centre, axis (or rot in degrees) and half sizes and turned into rings here."""
    e = REG[lm_id]
    raw = []
    if e.get('obstacle'):
        raw.append(dict(e['obstacle']))
    if e.get('obstacles'):
        raw += e['obstacles']()
    out = []
    for ob in raw:
        if ob['kind'] == 'poly':
            ring = [tuple(p) for p in ob['ring']]
        else:
            if 'axis' in ob:
                ax = Vector(ob['axis']).normalized()
            else:
                a = math.radians(ob.get('rot', 0.0))
                ax = Vector((math.cos(a), math.sin(a)))
            ay = Vector((-ax.y, ax.x))
            hx, hy = (ob['half'], ob['half']) if not isinstance(ob['half'], (list, tuple)) else ob['half']
            c = Vector(ob['c'])
            ring = [tuple(c - ax * hx - ay * hy), tuple(c + ax * hx - ay * hy), tuple(c + ax * hx + ay * hy), tuple(c - ax * hx + ay * hy)]
        ring = kit.ring_ccw(ring)
        out.append(dict(what=REG[lm_id]['name'], ring=[[round(x, 3), round(y, 3)] for x, y in ring]))
    return out


TOWER_CUT = {   # the tower tops above the fog layer: centre (plan), radius, the height above which a face is the tower's
    'storkyrkan': ((-49.0, 78.6), 13.0, 26.5),
    'tyska-kyrkan': ((38.9, -103.6), 10.0, 24.6),
    'borshuset': ((-3.7, 26.1), 5.0, 17.4),
}


def cut_tower(objs, lm_id, keep):
    """Keep the faces 'above' (the tower top) or 'below' (everything else) of TOWER_CUT[lm_id], in place."""
    import bmesh
    if lm_id not in TOWER_CUT:
        return objs
    (cx, cy), r, zc = TOWER_CUT[lm_id]
    out = []
    for o in objs:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        kill = []
        for f in bm.faces:
            c = f.calc_center_median()
            top = c.z > zc and math.hypot(c.x - cx, c.y - cy) < r
            if top != (keep == 'above'):
                kill.append(f)
        bmesh.ops.delete(bm, geom=kill, context='FACES')
        bm.to_mesh(o.data)
        bm.free()
        if len(o.data.polygons):
            out.append(o)
        else:
            bpy.data.objects.remove(o, do_unlink=True)
    return out


def attach(tile, S_buf, near, masses, optional=(), towers_separate=False):
    """For blender/city_build.py: the tile's landmarks built, converted to the export materials, joined one object per
    landmark and split into the slice's tiers. Returns [(tier, object)]: 'lo' objects are named <tile>_lm_<id> and go
    straight into the tile's list, 'mid' and 'hi' join the tile's merged tier objects. Call after the houses are built
    (the pilot's materials exist) and after LS.SHRUNK and LS.FAR are set, as city_build.main() does for the houses."""
    import shapely as _sh
    LS = sys.modules['level_slice']
    tree = _sh.STRtree([m.poly for m in masses])
    out = []
    for k in for_tile(tile['id'], optional):
        objs = build(k)
        for o in objs:
            LS.convert_object(o)
        if towers_separate:      # the tower tops live in the silhouette's always shown 'towers' node instead
            objs = cut_tower(objs, k, 'below')
        if not objs:
            continue
        if REG[k].get('whole'):     # built whole, no tiers (the trees: their crowns are above 5 m), named for the tier
            j = LS.join(objs, f"{tile['id']}_{REG[k]['whole']}_lm_{k}")
            out.append(('lo', j))
            continue
        j = LS.join(objs, f"{tile['id']}_lm_{k}")
        for tier, part in LS.split_tiers(j, S_buf, near, tree, masses).items():
            if tier == 'lo':
                part.name = part.data.name = f"{tile['id']}_lm_{k}"
            out.append((tier, part))
    return out
