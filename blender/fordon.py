"""Dinostaden: the motorcycle at Mynttorget and the car at Slussen (web/src/vehicles.js,
docs/fordon.md). Built from nothing with the bicycle's Part class and helpers (blender/cykel.py),
in the same three materials (CykelLack: the paint, white in the file and tinted by the game;
CykelMjuk; CykelMetall) with vertex colours, so the game's loader treats all three alike.

Run:  blender -b -P blender/fordon.py              (from the repo's root; web/scripts/slot.sh round it)
Out:  web/public/assets/motorcykel.glb, web/public/assets/bil.glb, blender/cache/fordon/*_preview*.png

The frame is the bicycle's: y up, z forward, +x to her LEFT in the file (the measures here are
written with +x to the right and mirrored on the way out), the ground at y = 0, the origin on the
ground midway between the axles.

  Motorcykel > Frame                  engine, tank, seat, rear mudguard, exhausts, foot pegs
             > Stand                  the side stand, shown while it is parked
             > WheelR                 turns round x
             > Steer > WheelF         turns round the line Steer -> SteerTop (fork, lamp, bars)
                     > P_grip_l, P_grip_r, P_gripx_l, P_gripx_r
             > SteerTop, P_saddle, P_pedal_l, P_pedal_r     (the pegs)

  Bil > Body                          the open tub, wings, running boards, seats, lamps, bumpers
      > WheelFL, WheelFR, WheelRL, WheelRR      turn round x (the front ones also round y, in the game)
      > Steer > P_grip_*, P_gripx_*   the steering wheel: turns round the line Steer -> SteerTop
      > SteerTop, P_saddle (the driver's seat, on the left), P_pedal_l, P_pedal_r (her feet)
"""
import bpy, math, os, sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import cykel as K  # noqa: E402  (its main() runs only as a script)

Part, bez, arc, lerp, empty, to_blender = K.Part, K.bez, K.arc, K.lerp, K.empty, K.to_blender
ROOT = os.path.dirname(HERE)
ASSETS = os.path.join(ROOT, 'web', 'public', 'assets')
CACHE = os.path.join(HERE, 'cache', 'fordon')
os.makedirs(CACHE, exist_ok=True)
V = lambda x, y, z: Vector((x, y, z))
rad = math.radians

WHITE = (1.0, 1.0, 1.0)
TYRE = (0.035, 0.035, 0.038)
BLACK = (0.05, 0.05, 0.055)
SEAT = (0.09, 0.075, 0.07)
LEATHER = (0.40, 0.20, 0.09)
LEATHER2 = (0.28, 0.14, 0.06)
RUBBER = (0.06, 0.06, 0.065)
STEEL = (0.80, 0.81, 0.82)
DARK_STEEL = (0.22, 0.23, 0.25)
RED = (0.75, 0.05, 0.04)
AMBER = (0.90, 0.45, 0.05)
LAMP = (1.0, 0.95, 0.78)
FLOOR = (0.13, 0.12, 0.115)
WOOD = (0.36, 0.21, 0.10)


def loft(part, rings, sel, smooth=True, cap0=None, cap1=None):
    """Closed rings of the same count joined in a skin. sel(k) -> (material, colour) for the strip
    between ring points k and k + 1; cap0, cap1: (material, colour) for a face over an end."""
    n = len(rings[0])
    groups = {}
    for k in range(n):
        groups.setdefault(sel(k), []).append(k)
    flat = [Vector(p) for r in rings for p in r]
    for (mat, col), ks in groups.items():
        faces = []
        for i in range(len(rings) - 1):
            for k in ks:
                k2 = (k + 1) % n
                faces.append((i * n + k, i * n + k2, (i + 1) * n + k2, (i + 1) * n + k))
        part.add(flat, faces, mat, col, smooth)
    if cap0:
        part.add([Vector(p) for p in rings[0]], [tuple(range(n))], cap0[0], cap0[1], False)
    if cap1:
        part.add([Vector(p) for p in rings[-1]], [tuple(range(n))], cap1[0], cap1[1], False)


def disc(part, c, r, w, mat, col, n=18):
    """a short cylinder along x round c"""
    c = Vector(c)
    part.tube([c - V(w / 2, 0, 0), c + V(w / 2, 0, 0)], r, mat, col, n=n)


def guard(part, c, r, a0, a1, width, mat, col, n=20, thick=0.2):
    """a mudguard: a flattened tube along an arc round the axle c (angle 0 straight up, positive forward)"""
    part.tube(arc(c, r, a0, a1, n, x=c.x), width / 2, mat, col, n=8, squash=(1.0, thick), up=V(1, 0, 0))


# ====================================================================== the motorcycle
M_WR, M_TR = 0.31, 0.058
M_AXR, M_AXF = V(0, M_WR, -0.70), V(0, M_WR, 0.74)
M_HEAD_A = rad(63)
M_HD = V(0, math.sin(M_HEAD_A), -math.cos(M_HEAD_A))
M_HEAD_B, M_HEAD_T = M_AXF + M_HD * 0.50, M_AXF + M_HD * 0.68
M_GRIP = (0.30, 1.03, 0.25)
M_SWEEP = rad(18)
M_SADDLE = V(0, 0.80, -0.27)
M_PEG = (0.215, 0.315, -0.10)


def m_grip_axis(s):
    return V(s * math.cos(M_SWEEP), 0, -math.sin(M_SWEEP))


def moto_wheel(name, c):
    w = Part(name, c)
    ring = lambda r: arc(c, r, 0, 2 * math.pi, 36)[:-1]

    def tyre_col(i, a):
        return TYRE if abs(math.cos(a)) > 0.3 else (0.07, 0.07, 0.075)
    w.tube(ring(M_WR - M_TR), M_TR, 'CykelMjuk', TYRE, n=10, closed=True, cols=tyre_col, up=V(1, 0, 0), squash=(1.05, 1.0))
    w.tube(ring(M_WR - 2 * M_TR + 0.006), 0.017, 'CykelMetall', STEEL, n=6, closed=True, up=V(1, 0, 0), squash=(2.2, 0.8))
    disc(w, c, 0.045, 0.15, 'CykelMetall', DARK_STEEL, n=10)
    disc(w, c + V(0.062, 0, 0), 0.115, 0.008, 'CykelMetall', STEEL, n=20)     # the brake's disc
    N = 12
    for i in range(N):
        a = 2 * math.pi * i / N
        s = 1 if i % 2 else -1
        a0 = a + (0.5 if (i // 2) % 2 else -0.5)
        p0 = c + V(s * 0.06, 0.04 * math.cos(a0), 0.04 * math.sin(a0))
        p1 = c + V(0, (M_WR - 2 * M_TR) * math.cos(a), (M_WR - 2 * M_TR) * math.sin(a))
        w.tube([p0, p1], 0.005, 'CykelMetall', STEEL, n=4, caps=False)
    w.tube([c + V(0, M_WR - 2 * M_TR - 0.03, 0), c + V(0, M_WR - 2 * M_TR, 0)], 0.007, 'CykelMetall', DARK_STEEL, n=5)   # the valve
    return w


def moto_parts():
    P = {}
    fr = Part('Frame')
    T = 0.02
    # ---- the frame's tubes
    low_f = V(0, 0.25, 0.27)
    seat_j = V(0, 0.70, -0.20)
    tail = V(0, 0.74, -0.78)
    fr.tube([M_HEAD_B - M_HD * 0.02, M_HEAD_T + M_HD * 0.02], 0.03, 'CykelMetall', DARK_STEEL, n=10)
    for s in (-1, 1):
        fr.tube([M_HEAD_B + V(s * 0.03, 0, 0), low_f + V(s * 0.09, 0, 0), V(s * 0.09, 0.22, -0.22), V(s * 0.09, 0.36, -0.30), seat_j + V(s * 0.09, 0, 0)], T, 'CykelMetall', DARK_STEEL, n=8)
        fr.tube([seat_j + V(s * 0.09, 0, 0), tail + V(s * 0.08, 0, 0)], T - 0.004, 'CykelMetall', DARK_STEEL, n=8)
        # the swing arm and the rear shock
        fr.tube([V(s * 0.09, 0.34, -0.26), V(s * 0.105, M_AXR.y, M_AXR.z)], 0.022, 'CykelMetall', DARK_STEEL, n=8, squash=(0.7, 1.2))
        fr.tube([V(s * 0.125, 0.70, -0.50), V(s * 0.125, M_AXR.y + 0.03, M_AXR.z + 0.04)], [0.03, 0.03], 'CykelMetall', STEEL, n=10)
        fr.tube([V(s * 0.125, 0.52, -0.585), V(s * 0.125, M_AXR.y + 0.03, M_AXR.z + 0.04)], 0.019, 'CykelMetall', DARK_STEEL, n=8)
        disc(fr, V(s * 0.115, M_AXR.y, M_AXR.z), 0.028, 0.03, 'CykelMetall', STEEL, n=8)
    fr.tube([M_HEAD_T, V(0, 0.76, 0.10), seat_j + V(0, 0.02, 0)], T, 'CykelMetall', DARK_STEEL, n=8)
    # ---- the engine: crankcase, two cylinders with fins, round covers
    fr.box(V(0, 0.34, -0.02), 0.25, 0.20, 0.40, 'CykelMetall', DARK_STEEL)
    for s in (-1, 1):
        disc(fr, V(s * 0.135, 0.35, 0.05), 0.105, 0.035, 'CykelMetall', STEEL, n=18)
        disc(fr, V(s * 0.13, 0.34, -0.14), 0.075, 0.03, 'CykelMetall', STEEL, n=14)
    cyl_d = V(0, math.cos(rad(18)), math.sin(rad(18)))
    c0 = V(0, 0.43, 0.06)
    fr.tube([c0, c0 + cyl_d * 0.24], 0.085, 'CykelMetall', DARK_STEEL, n=14, squash=(1.35, 1.0))
    for i in range(6):
        p = c0 + cyl_d * (0.035 + i * 0.036)
        fr.tube([p, p + cyl_d * 0.012], 0.108, 'CykelMetall', STEEL, n=14, squash=(1.3, 1.0))
    fr.tube([c0 + cyl_d * 0.24, c0 + cyl_d * 0.27], 0.07, 'CykelMetall', STEEL, n=12, squash=(1.4, 1.0))
    # ---- the exhausts, one a side: down from the cylinders, back along the engine, a silencer
    for s in (-1, 1):
        head = c0 + cyl_d * 0.18 + V(s * 0.07, 0, 0.08)
        path = bez(head, V(s * 0.16, 0.40, 0.36), V(s * 0.17, 0.22, 0.16), 8) + [V(s * 0.18, 0.21, -0.20), V(s * 0.19, 0.24, -0.38)]
        fr.tube(path, 0.026, 'CykelMetall', STEEL, n=8)
        fr.tube([V(s * 0.19, 0.24, -0.38), V(s * 0.195, 0.255, -0.46), V(s * 0.20, 0.30, -0.98), V(s * 0.20, 0.303, -1.0)], [0.028, 0.05, 0.05, 0.03], 'CykelMetall', STEEL, n=10)
        # the foot pegs
        fr.tube([V(s * 0.11, M_PEG[1], M_PEG[2]), V(s * 0.16, M_PEG[1], M_PEG[2])], 0.011, 'CykelMetall', DARK_STEEL, n=6)
        fr.tube([V(s * 0.16, M_PEG[1], M_PEG[2]), V(s * 0.265, M_PEG[1], M_PEG[2])], 0.019, 'CykelMjuk', RUBBER, n=8)
        # the side panel under the seat
        fr.ellipsoid(V(s * 0.115, 0.56, -0.28), 0.03, 0.10, 0.14, 'CykelLack', WHITE, nu=12, nv=6)

    # ---- the tank: round in front, narrow between her knees
    def tank_shape(p, q):
        t = (p.z + 1) / 2
        wdt = lerp(0.72, 1.0, min(1.0, t * 1.6))
        y = q.y * (0.55 if q.y < 0 else 1.0)
        return V(q.x * wdt, y - 0.03 * (1 - t), q.z)
    fr.ellipsoid(V(0, 0.80, 0.14), 0.165, 0.115, 0.29, 'CykelLack', WHITE, nu=18, nv=10, shape=tank_shape)
    disc(fr, V(0.0, 0.905, 0.20), 0.03, 0.0, 'CykelMetall', STEEL, n=3)   # (placeholder width 0: nothing; the cap is below)
    fr.tube([V(0, 0.90, 0.20), V(0, 0.925, 0.20)], 0.032, 'CykelMetall', STEEL, n=10)

    # ---- the seat: long and flat, a step up at the back
    def seat_shape(p, q):
        t = (p.z + 1) / 2                       # 0 the back
        y = q.y * (0.6 if q.y < 0 else 1.0) + 0.035 * max(0.0, 0.35 - t) / 0.35
        return V(q.x * lerp(1.0, 0.8, t), y, q.z)
    fr.ellipsoid(V(0, 0.765, -0.42), 0.145, 0.06, 0.36, 'CykelMjuk', SEAT, nu=16, nv=8, shape=seat_shape)
    # ---- rear mudguard, the lamp and the plate's bracket
    guard(fr, M_AXR, M_WR + 0.035, rad(-115), rad(40), 0.16, 'CykelLack', WHITE)
    la = rad(-100)
    lamp = V(0, M_AXR.y + (M_WR + 0.07) * math.cos(la), M_AXR.z + (M_WR + 0.07) * math.sin(la))
    fr.ellipsoid(lamp, 0.04, 0.03, 0.03, 'CykelMjuk', RED, nu=10, nv=6)
    P['Frame'] = fr

    st = Part('Stand')
    st.tube([V(-0.10, 0.25, -0.02), V(-0.31, 0.012, 0.02)], 0.011, 'CykelMetall', DARK_STEEL, n=6)
    st.tube([V(-0.31, 0.012, 0.02), V(-0.35, 0.008, 0.03)], 0.014, 'CykelMetall', DARK_STEEL, n=6)
    P['Stand'] = st

    P['WheelR'] = moto_wheel('WheelR', M_AXR)
    P['WheelF'] = moto_wheel('WheelF', M_AXF)

    # ---- what turns with the bars: the fork, the front mudguard, the lamp, the handlebars
    sr = Part('Steer', M_HEAD_B)
    for s in (-1, 1):
        x = V(s * 0.095, 0, 0)
        sr.tube([M_AXF + x, M_AXF + M_HD * 0.30 + x], 0.03, 'CykelMetall', DARK_STEEL, n=10)
        sr.tube([M_AXF + M_HD * 0.30 + x, M_AXF + M_HD * 0.72 + x], 0.021, 'CykelMetall', STEEL, n=10)
        disc(sr, M_AXF + V(s * 0.10, 0, 0), 0.028, 0.03, 'CykelMetall', STEEL, n=8)
    for d in (0.50, 0.69):
        sr.box(M_AXF + M_HD * d, 0.25, 0.03, 0.07, 'CykelMetall', DARK_STEEL)
    guard(sr, M_AXF, M_WR + 0.035, rad(-55), rad(70), 0.15, 'CykelLack', WHITE)
    # the lamp
    lc = M_AXF + M_HD * 0.60 + V(0, 0.0, 0.16)
    sr.ellipsoid(lc, 0.095, 0.095, 0.09, 'CykelMetall', STEEL, nu=14, nv=8)
    sr.tube([lc + V(0, 0, 0.055), lc + V(0, 0, 0.092)], [0.086, 0.08], 'CykelMjuk', LAMP, n=14)
    # the clocks
    sr.tube([M_AXF + M_HD * 0.73 + V(0, 0.0, 0.07), M_AXF + M_HD * 0.80 + V(0, 0.01, 0.075)], 0.045, 'CykelMetall', DARK_STEEL, n=10)
    # the bars: up from the top clamp and back to the grips
    top = M_AXF + M_HD * 0.70
    for s in (-1, 1):
        g = V(s * M_GRIP[0], M_GRIP[1], M_GRIP[2])
        ax = m_grip_axis(s)
        inner = g - ax * 0.065
        path = [top + V(s * 0.05, 0.0, 0.0)] + bez(top + V(s * 0.06, 0.06, 0.0), V(s * 0.14, M_GRIP[1] + 0.02, top.z + 0.01), inner, 8)
        sr.tube(path + [g], 0.012, 'CykelMetall', STEEL, n=8)
        sr.tube([inner, g + ax * 0.065], 0.018, 'CykelMjuk', RUBBER, n=10)
        sr.tube([g + ax * 0.063, g + ax * 0.07], 0.021, 'CykelMetall', STEEL, n=10)
        # a lever and a mirror
        sr.tube([inner + V(0, 0.0, 0.03), g + ax * 0.03 + V(0, -0.005, 0.045)], 0.006, 'CykelMetall', STEEL, n=5)
        mb = inner - ax * 0.03
        sr.tube([mb, mb + V(s * 0.03, 0.14, 0.0)], 0.005, 'CykelMetall', DARK_STEEL, n=5)
        sr.ellipsoid(mb + V(s * 0.04, 0.17, 0.0), 0.055, 0.04, 0.012, 'CykelMetall', STEEL, nu=10, nv=6)
    P['Steer'] = sr
    tree = {'Frame': None, 'Stand': None, 'WheelR': None, 'Steer': None, 'WheelF': 'Steer'}

    def points(obs, root):
        empty('SteerTop', M_HEAD_T, root)
        empty('P_saddle', M_SADDLE, root)
        for s, nm in ((-1, 'l'), (1, 'r')):
            g = V(s * M_GRIP[0], M_GRIP[1], M_GRIP[2])
            empty('P_grip_' + nm, g, obs['Steer'])
            empty('P_gripx_' + nm, g + m_grip_axis(s) * 0.1, obs['Steer'])
            empty('P_pedal_' + nm, V(s * M_PEG[0], M_PEG[1] + 0.019, M_PEG[2] + 0.02), root)
    return P, tree, points


# ====================================================================== the car
C_WR, C_TW = 0.30, 0.17              # the wheel's radius and the tyre's width
C_AX_Z, C_AX_X = 1.08, 0.66          # the axles fore and aft, the wheels' middle to each side
C_DRV = -0.25                        # the driver sits to the left (x to the right here)
C_SEAT_Y, C_SEAT_Z = 0.45, -0.36
C_SW = V(C_DRV, 0.82, 0.07)          # the steering wheel's middle
C_SW_A = V(0, 0.6, -0.8)             # its axis, toward her
C_SW_R = 0.165
C_FLOOR = 0.25


def car_wheel(name, c, side):
    w = Part(name, c)
    ring = lambda r: arc(c, r, 0, 2 * math.pi, 32, x=c.x)[:-1]
    tr = 0.075
    w.tube(ring(C_WR - tr), tr, 'CykelMjuk', TYRE, n=10, closed=True, up=V(1, 0, 0), squash=(C_TW / 2 / tr, 1.0))
    w.tube(ring(C_WR - tr - 0.035), 0.05, 'CykelMjuk', (0.78, 0.74, 0.62), n=8, closed=True, up=V(1, 0, 0), squash=(1.45, 0.7))   # the white wall
    disc(w, c, 0.19, C_TW * 0.82, 'CykelMetall', STEEL, n=20)
    w.ellipsoid(c + V(side * C_TW * 0.38, 0, 0), 0.045, 0.10, 0.10, 'CykelMetall', STEEL, nu=12, nv=6)   # the hub cap
    for i in range(5):                                                                                # five holes: the turning shows
        a = 2 * math.pi * i / 5
        disc(w, c + V(side * C_TW * 0.40, 0.145 * math.cos(a), 0.145 * math.sin(a)), 0.026, 0.02, 'CykelMjuk', BLACK, n=8)
    return w


def car_ring(z, hw, yb, ys, yt=None, floor=None, lift=0.0):
    """One station of the tub, a closed ring of 14 points: up the right side from the keel and
    back down the left. yt: the top's middle (bonnet, tail). floor: an open cockpit instead (the
    side's rim, the inner wall and the floor)."""
    if floor is None:
        half = [(0, yb), (hw * 0.82, yb), (hw, yb + 0.09), (hw, ys - 0.07), (hw * 0.93, ys), (hw * 0.62, lerp(ys, yt, 0.8)), (hw * 0.3, yt), (0, yt)]
    else:
        half = [(0, yb), (hw * 0.82, yb), (hw, yb + 0.09), (hw, ys - 0.07), (hw * 0.955, ys), (hw - 0.075, ys - 0.01), (hw - 0.085, floor), (0, floor)]
    pts = [V(x, y + lift, z) for x, y in half]
    pts += [V(-x, y + lift, z) for x, y in reversed(half[1:-1])]
    return pts


def car_parts():
    P = {}
    b = Part('Body')
    # ---- the tub: tail, the open cockpit, bonnet
    #            z      hw    yb    ys    yt
    tail = [(-1.64, 0.26, 0.42, 0.52, 0.55), (-1.52, 0.42, 0.33, 0.60, 0.66), (-1.20, 0.52, 0.25, 0.70, 0.78), (-0.74, 0.56, 0.22, 0.76, 0.82)]
    pit = [(-0.74, 0.56, 0.22, 0.76), (-0.50, 0.57, 0.22, 0.745), (-0.15, 0.57, 0.22, 0.72), (0.12, 0.565, 0.22, 0.745), (0.30, 0.56, 0.22, 0.78)]
    hood = [(0.30, 0.56, 0.22, 0.78, 0.87), (0.62, 0.53, 0.23, 0.765, 0.855), (1.05, 0.47, 0.25, 0.72, 0.80), (1.42, 0.40, 0.29, 0.65, 0.72), (1.60, 0.33, 0.34, 0.58, 0.63)]
    rings = [car_ring(z, hw, yb, ys, yt) for z, hw, yb, ys, yt in tail]
    rings += [car_ring(z, hw, yb, ys, floor=C_FLOOR) for z, hw, yb, ys in pit]
    rings += [car_ring(z, hw, yb, ys, yt) for z, hw, yb, ys, yt in hood]
    n_tail, n_pit = len(tail), len(pit)

    def paint(k):
        return ('CykelLack', WHITE)
    # (in three goes, so the cockpit's inside takes its own colours)
    loft(b, rings[:n_tail + 1], paint, cap0=('CykelLack', WHITE))
    inner = {5, 6, 7}     # strips of the half profile that are the cockpit's wall and floor (and their mirror)

    def pit_sel(k):
        m = k if k <= 7 else 14 - k - 1
        if m == 6 or m == 7:
            return ('CykelMjuk', FLOOR)
        if m == 5:
            return ('CykelMjuk', LEATHER2)
        return ('CykelLack', WHITE)
    loft(b, rings[n_tail:n_tail + n_pit], pit_sel, smooth=True)
    loft(b, rings[n_tail + n_pit - 1:], paint, cap1=('CykelMjuk', BLACK))
    # the dashboard: a wooden board under the cowl, facing her
    b.box(V(0, 0.70, 0.292), 0.94, 0.14, 0.012, 'CykelMjuk', WOOD)
    for x in (C_DRV - 0.0, 0.05, 0.25):
        b.tube([V(x, 0.71, 0.285), V(x, 0.71, 0.278)], 0.035, 'CykelMetall', STEEL, n=12)
    # the grille: bars in the nose's dark face, a chrome surround
    z, hw, yb, ys, yt = hood[-1]
    b.tube([p + V(0, 0, 0.005) for p in car_ring(z, hw, yb, ys, yt)], 0.014, 'CykelMetall', STEEL, n=6, closed=True, up=V(0, 0, 1))
    for i in range(-2, 3):
        b.tube([V(i * 0.09, yb + 0.03, z + 0.012), V(i * 0.09, yt - 0.02, z + 0.012)], 0.008, 'CykelMetall', STEEL, n=5)
    # ---- the wings over the wheels, the running boards between them
    for s in (-1, 1):
        cf, cr = V(s * C_AX_X, C_WR, C_AX_Z), V(s * C_AX_X, C_WR, -C_AX_Z)
        guard(b, cf, C_WR + 0.07, rad(-78), rad(95), 0.25, 'CykelMjuk', BLACK, n=20, thick=0.16)
        guard(b, cr, C_WR + 0.07, rad(-95), rad(78), 0.25, 'CykelMjuk', BLACK, n=20, thick=0.16)
        b.box(V(s * (C_AX_X - 0.01), 0.265, 0.0), 0.23, 0.035, 2 * C_AX_Z - 2 * (C_WR + 0.06) * math.sin(rad(78)) + 0.04, 'CykelMjuk', BLACK)
        # the wings' inner skirts to the tub (so there is no gap to look through from above)
        b.box(V(s * 0.52, 0.56, C_AX_Z + 0.02), 0.10, 0.10, 0.5, 'CykelMjuk', BLACK)
        # head lamps on stalks between wing and bonnet
        lp = V(s * 0.49, 0.72, 1.36)
        b.ellipsoid(lp, 0.085, 0.085, 0.10, 'CykelMetall', STEEL, nu=14, nv=8)
        b.tube([lp + V(0, 0, 0.07), lp + V(0, 0, 0.102)], [0.078, 0.07], 'CykelMjuk', LAMP, n=14)
        b.tube([lp + V(0, -0.07, -0.02), V(s * 0.50, 0.60, 1.30)], 0.014, 'CykelMetall', STEEL, n=6)
        # tail lamps, an amber one inside each
        b.ellipsoid(V(s * 0.44, 0.60, -1.50), 0.045, 0.05, 0.04, 'CykelMjuk', RED, nu=10, nv=6)
        b.ellipsoid(V(s * 0.33, 0.615, -1.57), 0.03, 0.03, 0.03, 'CykelMjuk', AMBER, nu=8, nv=5)
        # door handles and the door's seam
        b.tube([V(s * 0.578, 0.66, -0.34), V(s * 0.578, 0.66, -0.24)], 0.011, 'CykelMetall', STEEL, n=6)
        # bumper irons
        for zz, zb in ((1.60, 1.72), (-1.62, -1.74)):
            b.tube([V(s * 0.28, 0.36, zz - 0.1 * (1 if zz > 0 else -1)), V(s * 0.28, 0.36, zb)], 0.012, 'CykelMetall', DARK_STEEL, n=5)
    for zb, bow in ((1.74, 0.07), (-1.76, -0.06)):
        b.tube(bez(V(-0.70, 0.36, zb - bow), V(0, 0.36, zb + bow), V(0.70, 0.36, zb - bow), 10), 0.03, 'CykelMetall', STEEL, n=8)
    # the plate at the back
    b.box(V(0, 0.44, -1.665), 0.30, 0.09, 0.012, 'CykelMjuk', (0.85, 0.85, 0.80))
    # ---- the windscreen's frame (no glass: nothing in the game's materials is see-through here)
    fr = [V(-0.515, 0.775, 0.30), V(-0.49, 1.13, 0.17), V(0.49, 1.13, 0.17), V(0.515, 0.775, 0.30)]
    b.tube([fr[0]] + bez(lerp(fr[0], fr[1], 0.85), fr[1], lerp(fr[1], fr[2], 0.06), 5) + bez(lerp(fr[1], fr[2], 0.94), fr[2], lerp(fr[2], fr[3], 0.15), 5) + [fr[3]], 0.016, 'CykelMetall', STEEL, n=8)
    b.tube([V(-0.51, 0.79, 0.295), V(0.51, 0.79, 0.295)], 0.014, 'CykelMetall', STEEL, n=6)
    # a mirror on the driver's side of the frame
    b.tube([V(-0.50, 0.98, 0.225), V(-0.60, 1.0, 0.21)], 0.006, 'CykelMetall', DARK_STEEL, n=5)
    b.ellipsoid(V(-0.635, 1.0, 0.205), 0.045, 0.035, 0.012, 'CykelMetall', STEEL, nu=10, nv=6)
    # ---- two seats
    for x in (C_DRV, -C_DRV):
        def cushion(p, q):
            return V(q.x, q.y * (0.5 if q.y < 0 else 1.0), q.z)
        b.ellipsoid(V(x, C_SEAT_Y - 0.065, C_SEAT_Z + 0.02), 0.215, 0.085, 0.25, 'CykelMjuk', LEATHER, nu=14, nv=8, shape=cushion)

        def back(p, q):
            return V(q.x, q.y, q.z + 0.05 * (q.y / 0.30))       # leans back a little toward the top
        b.ellipsoid(V(x, 0.62, -0.63), 0.215, 0.29, 0.075, 'CykelMjuk', LEATHER, nu=14, nv=8, shape=back)
    # the pedals she rests her feet by
    for dx in (-0.10, 0.02, 0.12):
        b.box(V(C_DRV + dx, 0.33, 0.50), 0.06, 0.09, 0.015, 'CykelMetall', DARK_STEEL, rot=None)
    P['Body'] = b

    P['WheelFL'] = car_wheel('WheelFL', V(-C_AX_X, C_WR, C_AX_Z), -1)
    P['WheelFR'] = car_wheel('WheelFR', V(C_AX_X, C_WR, C_AX_Z), 1)
    P['WheelRL'] = car_wheel('WheelRL', V(-C_AX_X, C_WR, -C_AX_Z), -1)
    P['WheelRR'] = car_wheel('WheelRR', V(C_AX_X, C_WR, -C_AX_Z), 1)

    # ---- the steering wheel: a rim, three spokes, the column to the dashboard
    a = C_SW_A.normalized()
    u = V(1, 0, 0)
    w = V(0, 0.8, 0.6)                 # up in the wheel's plane
    sw = Part('Steer', C_SW)
    rim = [C_SW + (u * math.cos(t) + w * math.sin(t)) * C_SW_R for t in (2 * math.pi * i / 28 for i in range(28))]
    sw.tube(rim, 0.016, 'CykelMjuk', BLACK, n=8, closed=True, up=a)
    for t in (rad(-20), rad(200), rad(90)):
        sw.tube([C_SW - a * 0.03, C_SW + (u * math.cos(t) + w * math.sin(t)) * C_SW_R], 0.009, 'CykelMetall', STEEL, n=5)
    sw.tube([C_SW - a * 0.05, C_SW + a * 0.012], 0.035, 'CykelMetall', STEEL, n=10)
    sw.tube([C_SW - a * 0.30, C_SW - a * 0.04], 0.016, 'CykelMetall', DARK_STEEL, n=8)
    P['Steer'] = sw
    tree = {'Body': None, 'WheelFL': None, 'WheelFR': None, 'WheelRL': None, 'WheelRR': None, 'Steer': None}

    def points(obs, root):
        empty('SteerTop', C_SW + a * 0.2, root)
        empty('P_saddle', V(C_DRV, C_SEAT_Y, C_SEAT_Z), root)
        t = rad(12)
        for s, nm in ((-1, 'l'), (1, 'r')):
            g = C_SW + (u * s * math.cos(t) + w * math.sin(t)) * C_SW_R
            empty('P_grip_' + nm, g, obs['Steer'])
            empty('P_gripx_' + nm, g + V(s * 0.1, 0, 0), obs['Steer'])
            empty('P_pedal_' + nm, V(C_DRV + s * 0.09, C_FLOOR + 0.035, 0.36), root)
    return P, tree, points


# ====================================================================== out
def make(root_name, out_name, builder, tint, views):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = []
    for name, rough, metal in (('CykelLack', 0.30, 0.0), ('CykelMjuk', 0.78, 0.0), ('CykelMetall', 0.30, 1.0)):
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
    parts, tree, points = builder()
    root = bpy.data.objects.new(root_name, None)
    bpy.context.scene.collection.objects.link(root)
    obs, tris = {}, 0
    for name, p in parts.items():
        ob = p.build(mats)
        used = sorted({poly.material_index for poly in ob.data.polygons})
        if len(used) < len(mats):      # (each slot is a draw call in the game)
            remap = {old: new for new, old in enumerate(used)}
            idx = [remap[poly.material_index] for poly in ob.data.polygons]
            ob.data.materials.clear()
            for i in used:
                ob.data.materials.append(mats[i])
            for poly, i in zip(ob.data.polygons, idx):
                poly.material_index = i
        obs[name] = ob
        tris += sum(len(poly.vertices) - 2 for poly in ob.data.polygons)
    bpy.context.view_layer.update()
    for name, par in tree.items():
        ob = obs[name]
        world = ob.location.copy()
        ob.parent = obs[par] if par else root
        ob.location = world - (obs[par].location if par else Vector((0, 0, 0)))
    bpy.context.view_layer.update()
    points(obs, root)
    bpy.context.view_layer.update()
    print('[fordon]', root_name, 'parts', len(obs), 'triangles', tris)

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
        sun.rotation_euler = (rad(50), 0, rad(35))
        sc.collection.objects.link(sun)
        gm = bpy.data.meshes.new('G')
        gm.from_pydata([(-8, -8, 0), (8, -8, 0), (8, 8, 0), (-8, 8, 0)], [], [(0, 1, 2, 3)])
        ground = bpy.data.objects.new('G', gm)
        sc.collection.objects.link(ground)
        gmat = bpy.data.materials.new('Gm')
        gmat.use_nodes = True
        gmat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.35, 0.34, 0.33, 1)
        gm.materials.append(gmat)
        nt = mats[0].node_tree
        bsdf = nt.nodes.get('Principled BSDF')
        mix = nt.nodes.new('ShaderNodeMixRGB')
        mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1.0
        mix.inputs[2].default_value = tint
        vcn = [n for n in nt.nodes if n.bl_idname == 'ShaderNodeVertexColor'][0]
        nt.links.new(vcn.outputs['Color'], mix.inputs[1])
        nt.links.new(mix.outputs['Color'], bsdf.inputs['Base Color'])
        cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
        cam.data.lens = 55
        sc.collection.objects.link(cam)
        sc.camera = cam
        for tag, loc, tgt in views:
            cam.location = loc
            cam.rotation_euler = (Vector(tgt) - cam.location).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = os.path.join(CACHE, '%s_preview%s.png' % (out_name, tag))
            bpy.ops.render.render(write_still=True)
        nt.links.new(vcn.outputs['Color'], bsdf.inputs['Base Color'])
        nt.nodes.remove(mix)
        for o in (sun, cam, ground):
            bpy.data.objects.remove(o)
    except Exception as e:  # the preview is only for looking at
        print('[fordon] no preview:', e)

    for o in bpy.context.scene.objects:
        o.select_set(True)
    out = os.path.join(ASSETS, out_name + '.glb')
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    kw = dict(filepath=out, export_format='GLB', use_selection=True, export_apply=False, export_animations=False, export_yup=True)
    if 'export_vertex_color' in props:
        kw['export_vertex_color'] = 'MATERIAL'
    if 'export_all_vertex_colors' in props:
        kw['export_all_vertex_colors'] = False
    if 'export_active_vertex_color_when_no_material' in props:
        kw['export_active_vertex_color_when_no_material'] = False
    bpy.ops.export_scene.gltf(**kw)
    print('[fordon] wrote', out, os.path.getsize(out), 'bytes')


if __name__ == '__main__':
    make('Motorcykel', 'motorcykel', moto_parts, (0.55, 0.03, 0.025, 1),
         (('', (4.0, 0.0, 0.8), (0, 0, 0.6)), ('_fram', (2.4, -2.9, 1.4), (0, -0.05, 0.6)), ('_bak', (-2.0, 3.0, 1.5), (0, 0, 0.6)), ('_ovan', (0.7, -0.2, 3.8), (0, 0, 0.5))))
    make('Bil', 'bil', car_parts, (0.78, 0.50, 0.03, 1),
         (('', (7.5, 0.0, 1.1), (0, 0, 0.6)), ('_fram', (4.4, -5.4, 2.4), (0, -0.1, 0.55)), ('_bak', (-3.8, 5.6, 2.6), (0, 0, 0.55)), ('_ovan', (1.2, -0.4, 7.5), (0, 0, 0.5))))
