"""Dinostaden: the bicycle she takes outside Gamla Stans Cykel on Lilla Nygatan and rides round
Gamla stan (web/src/bike.js, docs/cykel.md).

Run:  blender -b -P blender/cykel.py              (from the repo's root; web/scripts/slot.sh round it)
Out:  web/public/assets/cykel.glb, and blender/cache/cykel_preview*.png

Looked for first (2026-12-01): Poly Pizza has about ten bicycles, most of them Poly by Google's
(CC BY, not CC0) and all of them one mesh. The game needs the wheels, the crank, the pedals and the
handlebars as their own parts (they turn), the saddle as its own (it slides to her leg length) and
the points her hands, feet and seat go to, so the bicycle is built here from nothing, as the swan
lizard was (blender/svanodla.py): a classic Swedish town bicycle with a step-through frame, full
mudguards, a chain guard, a rack, a wicker basket, a bell and cream tyre walls.

Colours are vertex colours on three materials: CykelLack (the paint: white in the file, the game
tints it per bicycle), CykelMjuk (tyres, saddle, grips, basket, pedals) and CykelMetall.

The parts (in the file: y up, z forward, +x to her LEFT as for every model that faces +z; the ground
at y = 0, the origin on the ground midway between the wheels):
  Cykel > Frame                       frame, rear mudguard, chain guard, rack, chain
        > Stand                       the kickstand, shown while it is parked
        > Saddle > P_saddle           the saddle on its post; slides along the seat tube (SeatAxis)
        > SeatAxis                    a point further up the seat tube from Saddle's origin
        > WheelR                      turns round x
        > Crank > PedalL > P_pedal_l  turns round x; the pedals turn back to stay level
                > PedalR > P_pedal_r
        > Steer > WheelF              turns round the line Steer -> SteerTop
                > P_grip_l, P_grip_r  where her hands hold (P_gripx_*: 0.1 m further out along the grip)
        > SteerTop
"""
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'web', 'public', 'assets', 'cykel.glb')
CACHE = os.path.join(HERE, 'cache')
os.makedirs(CACHE, exist_ok=True)

# ------------------------------------------------------------------ measures (metres; x to her right, y up, z forward)
WHEEL_R = 0.335                      # to the tyre's tread
TYRE_R = 0.023
RIM_R = 0.287
AX_R = Vector((0, WHEEL_R, -0.54))   # rear axle
AX_F = Vector((0, WHEEL_R, 0.56))    # front axle
BB = Vector((0, 0.29, -0.11))        # bottom bracket
CRANK = 0.165
SEAT_A = math.radians(70)            # seat tube from the horizontal
SEAT_DIR = Vector((0, math.sin(SEAT_A), -math.cos(SEAT_A)))
SEAT_TOP = BB + SEAT_DIR * 0.47      # where the frame's seat tube ends
SADDLE = BB + SEAT_DIR * 0.66        # the saddle's top at its middle setting
HEAD_A = math.radians(69)
HEAD_DIR = Vector((0, math.sin(HEAD_A), -math.cos(HEAD_A)))
HEAD_FWD = Vector((0, math.cos(HEAD_A), math.sin(HEAD_A)))
RAKE = 0.05
AXIS0 = AX_F - HEAD_FWD * RAKE       # the steering axis' point level with the axle
CROWN = AXIS0 + HEAD_DIR * 0.375
HEAD_B = AXIS0 + HEAD_DIR * 0.40
HEAD_T = AXIS0 + HEAD_DIR * 0.56
STEM_T = AXIS0 + HEAD_DIR * 0.76
GRIP_X, GRIP_Y, GRIP_Z = 0.27, 1.045, 0.13
GRIP_SWEEP = math.radians(30)        # the grips' line from straight across, swept back
PEDAL_X_R, PEDAL_X_L = 0.150, -0.135
HUB_W = 0.062

WHITE = (1.0, 1.0, 1.0)
TYRE = (0.035, 0.035, 0.038)
WALL = (0.80, 0.74, 0.60)             # cream tyre walls
LEATHER = (0.33, 0.17, 0.08)
LEATHER2 = (0.24, 0.12, 0.055)
WICKER = (0.62, 0.45, 0.24)
WICKER2 = (0.47, 0.32, 0.16)
RUBBER = (0.06, 0.06, 0.065)
STEEL = (0.78, 0.79, 0.80)
DARK_STEEL = (0.30, 0.31, 0.33)
RED = (0.75, 0.05, 0.04)
LAMP = (1.0, 0.95, 0.78)


def to_blender(v):
    """the script's frame (x to her right, y up, z forward) -> Blender (x to her left, y back, z up).
    Mirrored in x on the way: a model that faces +z with y up has its left at +x (in the game too),
    and the measures here are written with +x to the right, where the chain is."""
    return Vector((-v[0], -v[2], v[1]))


class Part:
    """One node's mesh in the making: vertices in the game frame, faces with a material and a colour."""
    MATS = ('CykelLack', 'CykelMjuk', 'CykelMetall')

    def __init__(self, name, origin=(0, 0, 0)):
        self.name, self.origin = name, Vector(origin)
        self.v, self.f = [], []      # f: (indices, mat, colour or per-vertex colours, smooth)

    def add(self, verts, faces, mat, col, smooth=True, cols=None):
        b = len(self.v)
        self.v += [Vector(p) for p in verts]
        for fi, f in enumerate(faces):
            c = [cols[i] for i in f] if cols else [col] * len(f)
            self.f.append(([b + i for i in f], mat, c, smooth))

    # a swept tube along points; r a number or one per point; closed: a ring (tyre, rim)
    def tube(self, pts, r, mat, col, n=10, closed=False, caps=True, squash=None, cols=None, up=None):
        pts = [Vector(p) for p in pts]
        m = len(pts)
        rs = r if isinstance(r, (list, tuple)) else [r] * m
        tang = []
        for i in range(m):
            a = pts[(i - 1) % m] if (closed or i > 0) else pts[i]
            c = pts[(i + 1) % m] if (closed or i < m - 1) else pts[i]
            tang.append((c - a).normalized())
        # a frame carried along the path without twist
        u = (up or Vector((1, 0, 0))).copy()
        if abs(u.dot(tang[0])) > 0.9:
            u = Vector((0, 1, 0))
        u = (u - tang[0] * u.dot(tang[0])).normalized()
        verts, vcols = [], []
        for i in range(m):
            u = (u - tang[i] * u.dot(tang[i])).normalized()
            w = tang[i].cross(u)
            for k in range(n):
                a = 2 * math.pi * k / n
                su, sw = (squash or (1, 1))
                verts.append(pts[i] + (u * math.cos(a) * su + w * math.sin(a) * sw) * rs[i])
                vcols.append(cols(i, a) if cols else col)
        faces = []
        segs = m if closed else m - 1
        for i in range(segs):
            j = (i + 1) % m
            for k in range(n):
                k2 = (k + 1) % n
                faces.append((i * n + k, i * n + k2, j * n + k2, j * n + k))
        if caps and not closed:
            faces.append(tuple(reversed(range(n))))
            faces.append(tuple((m - 1) * n + k for k in range(n)))
        self.add(verts, faces, mat, col, True, vcols)

    def box(self, c, sx, sy, sz, mat, col, rot=None):
        c = Vector(c)
        vs = []
        for dx in (-1, 1):
            for dy in (-1, 1):
                for dz in (-1, 1):
                    p = Vector((dx * sx / 2, dy * sy / 2, dz * sz / 2))
                    if rot:
                        p = rot @ p
                    vs.append(c + p)
        fs = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        self.add(vs, fs, mat, col, False)

    def ellipsoid(self, c, rx, ry, rz, mat, col, nu=14, nv=8, shape=None, cols=None):
        c = Vector(c)
        vs, cs = [], []
        for j in range(nv + 1):
            th = math.pi * j / nv
            for i in range(nu):
                ph = 2 * math.pi * i / nu
                p = Vector((math.sin(th) * math.cos(ph), math.cos(th), math.sin(th) * math.sin(ph)))
                q = Vector((p.x * rx, p.y * ry, p.z * rz))
                if shape:
                    q = shape(p, q)
                vs.append(c + q)
                cs.append(cols(p) if cols else col)
        fs = []
        for j in range(nv):
            for i in range(nu):
                i2 = (i + 1) % nu
                fs.append((j * nu + i, j * nu + i2, (j + 1) * nu + i2, (j + 1) * nu + i))
        self.add(vs, fs, mat, col, True, cs)

    def build(self, mats):
        me = bpy.data.meshes.new(self.name)
        bm = bmesh.new()
        layer = bm.loops.layers.color.new('Col')
        bvs = [bm.verts.new(to_blender(p - self.origin)) for p in self.v]
        for idx, mat, cols, smooth in self.f:
            try:
                face = bm.faces.new([bvs[i] for i in idx])
            except ValueError:
                continue
            face.material_index = self.MATS.index(mat)
            face.smooth = smooth
            for lp, c in zip(face.loops, cols):
                lp[layer] = (c[0], c[1], c[2], 1.0)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)   # outward, whatever way the faces were wound (and after the mirror)
        bm.normal_update()
        bm.to_mesh(me)
        bm.free()
        for m in mats:
            me.materials.append(m)
        me.color_attributes.active_color = me.color_attributes['Col']
        me.color_attributes.render_color_index = list(me.color_attributes.keys()).index('Col')
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.location = to_blender(self.origin)
        return ob


def grip_axis(s):
    """along a grip from its inner end outward and back; s -1 the left, 1 the right"""
    return Vector((s * math.cos(GRIP_SWEEP), 0, -math.sin(GRIP_SWEEP)))


def arc(c, r, a0, a1, n, x=0.0):
    """points on a circle in the yz plane round c, angle 0 straight up, positive toward +z (forward)"""
    return [Vector((x, c.y + r * math.cos(a), c.z + r * math.sin(a))) for a in (a0 + (a1 - a0) * i / n for i in range(n + 1))]


def lerp(a, b, t):
    return a + (b - a) * t


def bez(p0, p1, p2, n=10):
    return [(1 - t) ** 2 * Vector(p0) + 2 * (1 - t) * t * Vector(p1) + t * t * Vector(p2) for t in (i / n for i in range(n + 1))]


def wheel(name, c):
    w = Part(name, c)
    ring = lambda r: arc(c, r, 0, 2 * math.pi, 40)[:-1]
    # the tyre: black tread, cream walls
    def tyre_col(i, a):
        return TYRE if abs(math.cos(a)) > 0.55 else WALL
    w.tube(ring(WHEEL_R - TYRE_R), TYRE_R, 'CykelMjuk', TYRE, n=10, closed=True, cols=tyre_col, up=Vector((1, 0, 0)), squash=(0.9, 1.0))
    w.tube(ring(RIM_R), 0.012, 'CykelMetall', STEEL, n=6, closed=True, up=Vector((1, 0, 0)), squash=(1.0, 0.7))
    w.tube([c + Vector((-HUB_W, 0, 0)), c + Vector((HUB_W, 0, 0))], 0.021, 'CykelMetall', STEEL, n=10)
    for s in (-1, 1):
        w.tube([c + Vector((s * (HUB_W - 0.012), 0, 0)), c + Vector((s * (HUB_W - 0.006), 0, 0))], 0.036, 'CykelMetall', STEEL, n=12)
    # spokes, laced a little off the radius, alternately to each flange
    N = 20
    for i in range(N):
        a = 2 * math.pi * i / N
        s = 1 if i % 2 else -1
        a0 = a + (0.55 if (i // 2) % 2 else -0.55)
        p0 = c + Vector((s * (HUB_W - 0.009), 0.034 * math.cos(a0), 0.034 * math.sin(a0)))
        p1 = c + Vector((0, (RIM_R - 0.006) * math.cos(a), (RIM_R - 0.006) * math.sin(a)))
        w.tube([p0, p1], 0.0024, 'CykelMetall', STEEL, n=4, caps=False)
    # the valve, so the turning shows
    w.tube([c + Vector((0, RIM_R - 0.03, 0)), c + Vector((0, RIM_R - 0.004, 0))], 0.004, 'CykelMetall', DARK_STEEL, n=5)
    return w


def mudguard(part, c, a0, a1, r=WHEEL_R + 0.022, width=0.062):
    n = 22
    pts = arc(c, r, a0, a1, n)
    # a shallow channel: a flattened tube, open look from the side
    part.tube(pts, width / 2, 'CykelLack', WHITE, n=8, squash=(1.0, 0.16), up=Vector((1, 0, 0)))


def build_parts():
    P = {}
    # ---------------------------------------------------------------- the frame
    fr = Part('Frame')
    T = 0.017
    fr.tube([BB, SEAT_TOP], T, 'CykelLack', WHITE, n=12)
    fr.tube([HEAD_B - HEAD_DIR * 0.012, HEAD_T + HEAD_DIR * 0.012], 0.021, 'CykelLack', WHITE, n=12)
    # the down tube, and the step-through's second tube in a soft curve under it to the seat tube
    fr.tube([HEAD_B + HEAD_DIR * 0.03, BB + Vector((0, 0.012, 0.01))], T + 0.002, 'CykelLack', WHITE, n=12)
    low = BB + SEAT_DIR * 0.24
    fr.tube(bez(HEAD_T - HEAD_DIR * 0.02, Vector((0, 0.50, 0.12)), low, 12), T - 0.002, 'CykelLack', WHITE, n=10)
    # the bottom bracket's shell
    fr.tube([BB + Vector((-0.045, 0, 0)), BB + Vector((0.045, 0, 0))], 0.026, 'CykelLack', WHITE, n=12)
    for s in (-1, 1):
        x = s * 0.062
        fr.tube([BB + Vector((s * 0.03, 0, -0.02)), Vector((x, AX_R.y, AX_R.z))], 0.010, 'CykelLack', WHITE, n=8)        # chain stay
        fr.tube([SEAT_TOP + Vector((s * 0.012, -0.03, 0)), Vector((x, AX_R.y, AX_R.z))], 0.008, 'CykelLack', WHITE, n=8)   # seat stay
        fr.tube([Vector((x - s * 0.004, AX_R.y, AX_R.z)), Vector((x + s * 0.012, AX_R.y, AX_R.z))], 0.016, 'CykelMetall', STEEL, n=8)   # axle nut
    # the seat tube's clamp
    fr.tube([SEAT_TOP - SEAT_DIR * 0.012, SEAT_TOP + SEAT_DIR * 0.004], T + 0.005, 'CykelMetall', STEEL, n=12)
    # rear mudguard from behind the bottom bracket over the wheel and down the back
    mudguard(fr, AX_R, math.radians(-112), math.radians(72))
    fr.tube([Vector((0, AX_R.y + 0.02, AX_R.z - WHEEL_R - 0.03)), Vector((0, AX_R.y - 0.03, AX_R.z - WHEEL_R - 0.034))], 0.018, 'CykelMjuk', RED, n=8, squash=(1, 0.5))   # the reflector
    for s in (-1, 1):   # mudguard stays
        fr.tube([Vector((s * 0.066, AX_R.y, AX_R.z)), Vector((s * 0.03, AX_R.y + 0.08, AX_R.z - WHEEL_R - 0.015))], 0.0035, 'CykelMetall', STEEL, n=5)
    # the chain guard on the right: a closed case round the chainring and back to the hub
    gx = 0.078
    out = []
    r0, r1 = 0.112, 0.052
    c0, c1 = BB, Vector((0, AX_R.y + 0.004, AX_R.z + 0.07))
    d = (c1 - c0)
    ang = math.atan2(d.y, d.z)
    for i in range(13):       # the front's round end, round the chainring on the side away from the hub
        a = ang + math.pi / 2 + math.pi * i / 12
        out.append(Vector((0, c0.y + r0 * math.sin(a), c0.z + r0 * math.cos(a))))
    for i in range(9):        # the back's, round the far side of the hub's end
        a = ang - math.pi / 2 + math.pi * i / 8
        out.append(Vector((0, c1.y + r1 * math.sin(a), c1.z + r1 * math.cos(a))))
    n = len(out)
    gv = [p + Vector((gx - 0.007, 0, 0)) for p in out] + [p + Vector((gx + 0.007, 0, 0)) for p in out]
    cen = (c0 + c1) / 2
    gv += [cen + Vector((gx - 0.007, 0, 0)), cen + Vector((gx + 0.010, 0, 0))]
    gf = []
    for i in range(n):
        j = (i + 1) % n
        gf.append((i, j, n + j, n + i))
        gf.append((2 * n, j, i))
        gf.append((2 * n + 1, n + i, n + j))
    fr.add(gv, gf, 'CykelLack', WHITE, False)
    # the chain's lower run, seen under the guard
    fr.tube([BB + Vector((0.064, -0.095, 0)), Vector((0.064, AX_R.y - 0.03, AX_R.z))], 0.006, 'CykelMetall', DARK_STEEL, n=5, squash=(0.6, 1))
    # the rack
    ry, rz0, rz1, rx = WHEEL_R * 2 + 0.065, AX_R.z - 0.20, AX_R.z + 0.19, 0.068
    loop = [Vector((-rx, ry, rz1)), Vector((-rx, ry, rz0)), Vector((rx, ry, rz0)), Vector((rx, ry, rz1))]
    fr.tube(loop, 0.0055, 'CykelMetall', DARK_STEEL, n=6, closed=True, up=Vector((0, 1, 0)))
    for z in (rz0 + 0.10, rz0 + 0.20, rz0 + 0.30):
        fr.tube([Vector((-rx, ry, z)), Vector((rx, ry, z))], 0.004, 'CykelMetall', DARK_STEEL, n=5)
    for s in (-1, 1):
        fr.tube([Vector((s * rx, ry, AX_R.z - 0.08)), Vector((s * 0.070, AX_R.y, AX_R.z))], 0.0045, 'CykelMetall', DARK_STEEL, n=5)
        fr.tube([Vector((s * rx, ry, rz1)), SEAT_TOP + Vector((s * 0.014, -0.06, -0.02))], 0.0045, 'CykelMetall', DARK_STEEL, n=5)
    P['Frame'] = fr

    # ---------------------------------------------------------------- the kickstand (down, parked)
    st = Part('Stand')
    foot = Vector((-0.19, 0.012, BB.z - 0.19))
    top = BB + Vector((-0.035, -0.03, -0.07))
    st.tube([top, foot], 0.0075, 'CykelMetall', DARK_STEEL, n=6)
    st.tube([foot, foot + Vector((-0.03, -0.006, 0.0))], 0.008, 'CykelMjuk', RUBBER, n=6)
    P['Stand'] = st

    # ---------------------------------------------------------------- the saddle on its post
    sd = Part('Saddle', SADDLE)
    sd.tube([SADDLE - SEAT_DIR * 0.34, SADDLE - SEAT_DIR * 0.03], 0.0125, 'CykelMetall', STEEL, n=10)

    def saddle_shape(p, q):
        # wide and round at the back, a narrow nose forward, flat on top, tilted level
        t = (p.z + 1) / 2                      # 0 the back, 1 the nose
        wdt = lerp(1.0, 0.22, t ** 1.4) * (1 - 0.35 * max(0, -p.z) ** 4)
        y = q.y * (0.7 if q.y > 0 else 1.0)
        return Vector((q.x * wdt, y + 0.010 * max(0.0, -p.z) ** 2, q.z))

    def saddle_col(p):
        return LEATHER if p.y > -0.2 else LEATHER2
    sd.ellipsoid(SADDLE + Vector((0, -0.026, 0.015)), 0.095, 0.036, 0.135, 'CykelMjuk', LEATHER, nu=18, nv=10, shape=saddle_shape, cols=saddle_col)
    for s in (-1, 1):   # the two springs under the back
        sd.tube([SADDLE + Vector((s * 0.05, -0.075, -0.075)), SADDLE + Vector((s * 0.05, -0.03, -0.075))], 0.013, 'CykelMetall', DARK_STEEL, n=8)
    sd.tube([SADDLE + Vector((-0.05, -0.075, -0.075)), SADDLE + Vector((0.05, -0.075, -0.075))], 0.005, 'CykelMetall', DARK_STEEL, n=5)
    P['Saddle'] = sd

    # ---------------------------------------------------------------- the wheels
    P['WheelR'] = wheel('WheelR', AX_R)
    P['WheelF'] = wheel('WheelF', AX_F)

    # ---------------------------------------------------------------- crank and pedals (right pedal up)
    cr = Part('Crank', BB)
    cr.tube([BB + Vector((0.058, 0, 0)), BB + Vector((0.066, 0, 0))], 0.092, 'CykelMetall', STEEL, n=24)          # chainring
    cr.tube([BB + Vector((-0.07, 0, 0)), BB + Vector((0.09, 0, 0))], 0.011, 'CykelMetall', DARK_STEEL, n=8)       # axle
    for s, x, up in ((1, 0.098, 1), (-1, -0.085, -1)):
        a, b = BB + Vector((x, 0, 0)), BB + Vector((x + s * 0.006, up * CRANK, 0))
        cr.tube([a - Vector((0, up * 0.015, 0)), b + Vector((0, up * 0.012, 0))], [0.016, 0.011], 'CykelMetall', STEEL, n=8, squash=(0.55, 1))
    P['Crank'] = cr
    for nm, x, up in (('PedalR', PEDAL_X_R, 1), ('PedalL', PEDAL_X_L, -1)):
        c = BB + Vector((x, up * CRANK, 0))
        pd = Part(nm, c)
        s = 1 if x > 0 else -1
        pd.tube([c - Vector((s * 0.05, 0, 0)), c + Vector((s * 0.045, 0, 0))], 0.006, 'CykelMetall', DARK_STEEL, n=6)
        pd.box(c, 0.088, 0.020, 0.074, 'CykelMjuk', RUBBER)
        for z in (-0.031, 0.031):
            pd.box(c + Vector((0, 0, z)), 0.092, 0.024, 0.012, 'CykelMjuk', (0.10, 0.10, 0.105))
        for z in (-0.039, 0.039):     # reflectors
            pd.box(c + Vector((0, 0, z)), 0.05, 0.012, 0.003, 'CykelMjuk', (0.85, 0.45, 0.05))
        P[nm] = pd

    # ---------------------------------------------------------------- what turns with the handlebars
    sr = Part('Steer', HEAD_B)
    sr.tube([CROWN, STEM_T], 0.0135, 'CykelMetall', STEEL, n=10)                                    # steerer and stem
    sr.tube([CROWN + Vector((-0.062, 0, 0)), CROWN + Vector((0.062, 0, 0))], 0.017, 'CykelLack', WHITE, n=10)   # fork crown
    for s in (-1, 1):
        x = s * 0.058
        top = CROWN + Vector((x, 0, 0))
        mid = AXIS0 + HEAD_DIR * 0.13 + Vector((x, 0, 0))
        sr.tube([top, mid] + bez(mid, AXIS0 + HEAD_DIR * 0.03 + Vector((x, 0, 0.005)), Vector((x, AX_F.y, AX_F.z)), 6)[1:], [0.013, 0.012, 0.011, 0.011, 0.010, 0.010, 0.009, 0.009], 'CykelLack', WHITE, n=8)
        sr.tube([Vector((x - s * 0.004, AX_F.y, AX_F.z)), Vector((x + s * 0.012, AX_F.y, AX_F.z))], 0.015, 'CykelMetall', STEEL, n=8)
        sr.tube([Vector((s * 0.064, AX_F.y, AX_F.z)), Vector((s * 0.03, AX_F.y + 0.10, AX_F.z + WHEEL_R + 0.005))], 0.0035, 'CykelMetall', STEEL, n=5)
    mudguard(sr, AX_F, math.radians(-55), math.radians(88))
    # the handlebars: out from the stem and swept back 30 degrees to the grips
    for s in (-1, 1):
        g = Vector((s * GRIP_X, GRIP_Y, GRIP_Z))
        ax = grip_axis(s)
        inner = g - ax * 0.062
        path = bez(STEM_T + Vector((0, 0.006, 0.045)), Vector((s * 0.13, STEM_T.y + 0.010, STEM_T.z + 0.075)), inner, 9)
        sr.tube(path + [g], 0.0115, 'CykelMetall', STEEL, n=8)
        sr.tube([inner, g + ax * 0.062], 0.0165, 'CykelMjuk', LEATHER, n=10)
        sr.tube([g + ax * 0.060, g + ax * 0.068], 0.019, 'CykelMjuk', LEATHER2, n=10)
    sr.tube([STEM_T - HEAD_DIR * 0.02, STEM_T + Vector((0, 0.006, 0.045))], 0.015, 'CykelMetall', STEEL, n=10)   # the stem's clamp
    # the bell on the left bar
    bell = Vector((-GRIP_X + 0.105, GRIP_Y + 0.016, GRIP_Z + 0.062))
    sr.ellipsoid(bell, 0.027, 0.02, 0.027, 'CykelMetall', (0.90, 0.90, 0.92), nu=12, nv=6)
    sr.tube([bell - Vector((0, 0.022, 0)), bell - Vector((0, 0.004, 0))], 0.012, 'CykelMetall', DARK_STEEL, n=6)
    # the lamp on the fork crown, under the basket
    lamp = CROWN + Vector((0, 0.02, 0.07))
    sr.tube([lamp - Vector((0, 0, 0.03)), lamp + Vector((0, 0, 0.022))], [0.02, 0.034], 'CykelMetall', STEEL, n=12)
    sr.tube([lamp + Vector((0, 0, 0.022)), lamp + Vector((0, 0, 0.026))], 0.031, 'CykelMjuk', LAMP, n=12)
    # the wicker basket in front of the handlebars
    by0, by1 = HEAD_T.y + 0.035, HEAD_T.y + 0.235
    bz = STEM_T.z + 0.255
    rings = 9
    bv, bc = [], []
    seg = [(-1, -1), (1, -1), (1, 1), (-1, 1)]

    def ring_pts(t, inset):
        hw = lerp(0.135, 0.175, t) - inset
        hd = lerp(0.095, 0.125, t) - inset
        out = []
        for i in range(4):
            a, b = seg[i], seg[(i + 1) % 4]
            for k in range(5):       # rounded corners by a soft superellipse feel
                u = k / 5
                x, z = lerp(a[0], b[0], u), lerp(a[1], b[1], u)
                m = max(abs(x), abs(z))
                rr = (abs(x) ** 4 + abs(z) ** 4) ** 0.25 or 1
                out.append(Vector((x / rr * hw * (1.0 if m else 1), lerp(by0, by1, t), bz + z / rr * hd)))
        return out
    nseg = 20
    for layer, inset in ((0, 0.0), (1, 0.012)):
        for j in range(rings + 1):
            t = j / rings
            for p in ring_pts(t, inset):
                bv.append(p + Vector((0, 0.010 if (layer == 1 and j == 0) else 0, 0)))
                bc.append(WICKER if j % 2 == 0 else WICKER2)
    bf = []
    R1 = (rings + 1) * nseg
    for j in range(rings):
        for i in range(nseg):
            i2 = (i + 1) % nseg
            bf.append((j * nseg + i, (j + 1) * nseg + i, (j + 1) * nseg + i2, j * nseg + i2))              # outside
            bf.append((R1 + j * nseg + i, R1 + j * nseg + i2, R1 + (j + 1) * nseg + i2, R1 + (j + 1) * nseg + i))   # inside
    for i in range(nseg):
        i2 = (i + 1) % nseg
        bf.append((rings * nseg + i, R1 + rings * nseg + i, R1 + rings * nseg + i2, rings * nseg + i2))    # the rim
    bf.append(tuple(range(nseg)))                                                 # the bottom, from below
    bf.append(tuple(R1 + i for i in reversed(range(nseg))))                       # and from inside
    sr.add(bv, bf, 'CykelMjuk', WICKER, True, bc)
    sr.tube(ring_pts(1.0, -0.004), 0.009, 'CykelMjuk', WICKER2, n=6, closed=True, up=Vector((0, 1, 0)))
    for s in (-1, 1):   # the basket's stays to the bars and down to the axle
        sr.tube([Vector((s * 0.09, by1 - 0.02, bz - 0.11)), STEM_T + Vector((s * 0.05, 0.004, 0.04))], 0.005, 'CykelMetall', DARK_STEEL, n=5)
        sr.tube([Vector((s * 0.12, by0 + 0.004, bz - 0.02)), Vector((s * 0.070, AX_F.y, AX_F.z))], 0.004, 'CykelMetall', DARK_STEEL, n=5)
    P['Steer'] = sr
    return P


def empty(name, at, parent):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.03
    bpy.context.scene.collection.objects.link(e)
    e.location = to_blender(Vector(at))
    if parent is not None:
        e.parent = parent
        e.location = to_blender(Vector(at)) - parent.matrix_world.translation
    return e


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = []
    for name, rough, metal in (('CykelLack', 0.32, 0.0), ('CykelMjuk', 0.78, 0.0), ('CykelMetall', 0.30, 1.0)):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        bsdf = nt.nodes.get('Principled BSDF')
        vc = nt.nodes.new('ShaderNodeVertexColor')
        vc.layer_name = 'Col'
        nt.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Metallic'].default_value = metal
        mats.append(m)
    parts = build_parts()
    root = bpy.data.objects.new('Cykel', None)
    bpy.context.scene.collection.objects.link(root)
    obs = {}
    tris = 0
    for name, p in parts.items():
        ob = p.build(mats)
        # drop the material slots a part does not use (each slot is a draw call in the game)
        used = sorted({poly.material_index for poly in ob.data.polygons})
        if len(used) < len(mats):
            remap = {old: new for new, old in enumerate(used)}
            idx = [remap[poly.material_index] for poly in ob.data.polygons]
            ob.data.materials.clear()          # (this also sets every face's index to 0)
            for i in used:
                ob.data.materials.append(mats[i])
            for poly, i in zip(ob.data.polygons, idx):
                poly.material_index = i
        obs[name] = ob
        tris += sum(len(poly.vertices) - 2 for poly in ob.data.polygons)
    bpy.context.view_layer.update()
    tree = {'Frame': None, 'Stand': None, 'Saddle': None, 'WheelR': None, 'Crank': None, 'PedalL': 'Crank', 'PedalR': 'Crank', 'Steer': None, 'WheelF': 'Steer'}
    for name, par in tree.items():
        ob = obs[name]
        world = ob.location.copy()
        ob.parent = obs[par] if par else root
        ob.location = world - (obs[par].location if par else Vector((0, 0, 0)))
    bpy.context.view_layer.update()
    # the points the game reads
    empty('SteerTop', HEAD_T, root)
    empty('SeatAxis', SADDLE + SEAT_DIR * 0.2, root)
    empty('P_saddle', SADDLE + Vector((0, 0.008, -0.03)), obs['Saddle'])
    for s, nm in ((-1, 'l'), (1, 'r')):
        empty('P_grip_' + nm, Vector((s * GRIP_X, GRIP_Y, GRIP_Z)), obs['Steer'])
        empty('P_gripx_' + nm, Vector((s * GRIP_X, GRIP_Y, GRIP_Z)) + grip_axis(s) * 0.1, obs['Steer'])
    empty('P_pedal_r', BB + Vector((PEDAL_X_R, CRANK + 0.012, 0)), obs['PedalR'])
    empty('P_pedal_l', BB + Vector((PEDAL_X_L, -CRANK + 0.012, 0)), obs['PedalL'])
    bpy.context.view_layer.update()
    print('[cykel] parts', len(obs), 'triangles', tris)

    # ---- previews: from the side, the front quarter and behind (a red paint for the look)
    try:
        sc = bpy.context.scene
        engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
        sc.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in engines else 'BLENDER_EEVEE'
        sc.render.resolution_x, sc.render.resolution_y = 1400, 1000
        world = bpy.data.worlds.new('W')
        world.use_nodes = True
        world.node_tree.nodes['Background'].inputs[0].default_value = (0.62, 0.70, 0.80, 1)
        world.node_tree.nodes['Background'].inputs[1].default_value = 1.1
        sc.world = world
        sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
        sun.data.energy = 3.0
        sun.rotation_euler = (math.radians(50), 0, math.radians(35))
        sc.collection.objects.link(sun)
        gm = bpy.data.meshes.new('G')
        gm.from_pydata([(-4, -4, 0), (4, -4, 0), (4, 4, 0), (-4, 4, 0)], [], [(0, 1, 2, 3)])
        ground = bpy.data.objects.new('G', gm)
        sc.collection.objects.link(ground)
        gmat = bpy.data.materials.new('Gm')
        gmat.use_nodes = True
        gmat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.35, 0.34, 0.33, 1)
        gm.materials.append(gmat)
        # tint the paint for the picture only
        nt = mats[0].node_tree
        bsdf = nt.nodes.get('Principled BSDF')
        mix = nt.nodes.new('ShaderNodeMixRGB')
        mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1.0
        mix.inputs[2].default_value = (0.05, 0.33, 0.36, 1)
        vcn = [n for n in nt.nodes if n.bl_idname == 'ShaderNodeVertexColor'][0]
        nt.links.new(vcn.outputs['Color'], mix.inputs[1])
        nt.links.new(mix.outputs['Color'], bsdf.inputs['Base Color'])
        cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
        cam.data.lens = 55
        sc.collection.objects.link(cam)
        sc.camera = cam
        for tag, loc, tgt in (('', (3.2, -0.0, 0.75), (0, 0, 0.55)), ('_fram', (1.9, -2.3, 1.25), (0, -0.05, 0.55)), ('_bak', (-1.6, 2.4, 1.3), (0, 0, 0.55)), ('_ovan', (0.6, -0.2, 3.0), (0, 0, 0.5))):
            cam.location = loc
            cam.rotation_euler = (Vector(tgt) - cam.location).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = os.path.join(CACHE, 'cykel_preview%s.png' % tag)
            bpy.ops.render.render(write_still=True)
            print('[cykel] preview', sc.render.filepath)
        nt.links.new(vcn.outputs['Color'], bsdf.inputs['Base Color'])
        nt.nodes.remove(mix)
        for o in (sun, cam, ground):
            bpy.data.objects.remove(o)
    except Exception as e:  # the preview is only for looking at
        print('[cykel] no preview:', e)

    for o in bpy.context.scene.objects:
        o.select_set(True)
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    kw = dict(filepath=OUT, export_format='GLB', use_selection=True, export_apply=False, export_animations=False, export_yup=True)
    if 'export_vertex_color' in props:
        kw['export_vertex_color'] = 'MATERIAL'
    if 'export_all_vertex_colors' in props:
        kw['export_all_vertex_colors'] = False
    if 'export_active_vertex_color_when_no_material' in props:
        kw['export_active_vertex_color_when_no_material'] = False
    bpy.ops.export_scene.gltf(**kw)
    print('[cykel] wrote', OUT, os.path.getsize(OUT), 'bytes')


if __name__ == '__main__':   # (blender/fordon.py imports the Part class and the helpers from here)
    main()
