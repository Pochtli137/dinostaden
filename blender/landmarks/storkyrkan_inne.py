"""Storkyrkan from inside: the church room behind the door on Trångsund (docs/storkyrkan.md).

Used by blender/city_build.py for the tile that holds the church, not run on its own. Reads the plan
tools/slice/storkyrkan.py writes (blender/cache/storkyrkan.json: the hall, the porch under the tower, the pillars, the
furniture, all in the landmark's frame) and builds one mesh, '<tile>_kyrka_int_props': floor, walls, pillars, vaults
and furniture, with the light baked into the vertex colours like the rooms' furniture (level_slice.bake_vertex). The
game draws it unlit and on a level floor (web/src/city.js, web/src/terrain.js setFlatZone).

What is drawn after a source and what is a guess is said in docs/storkyrkan.md; in short: the plan (pillar grid, pews,
pulpit, royal pews, the choir) after the plan drawings on Commons, the look (red brick piers, white vaults with brick
ribs, checkered stone floor, grey pews, black and silver altar under a rose window, gilded pulpit) after photos on
Commons, every height a guess read off those photos.
"""
import json
import math
import os

import bpy
from mathutils import Vector, Matrix

import interiors as INT

HERE = os.path.dirname(os.path.abspath(__file__))
PLAN = os.path.join(os.path.dirname(HERE), 'cache', 'storkyrkan.json')
UP = Vector((0, 0, 1))
FLOOR_Z = 0.03
lin = INT.lin

# colours (sRGB)
C = dict(
    brick=lin((0.62, 0.27, 0.17)), rib=lin((0.60, 0.26, 0.17)), vault=lin((0.93, 0.90, 0.84)), wall=lin((0.86, 0.76, 0.64)),
    floor_a=lin((0.34, 0.31, 0.30)), floor_b=lin((0.60, 0.45, 0.40)), floor_wood=lin((0.55, 0.40, 0.27)),
    pew=lin((0.56, 0.54, 0.45)), pew_end=lin((0.80, 0.79, 0.72)), gold=lin((0.90, 0.68, 0.28)), ebony=lin((0.07, 0.06, 0.06)),
    silver=lin((0.80, 0.81, 0.83)), blue=lin((0.16, 0.22, 0.46)), white=lin((0.92, 0.91, 0.88)), brass=lin((0.78, 0.58, 0.24)),
    green=lin((0.10, 0.20, 0.14)), horse=lin((0.34, 0.30, 0.27)), dragon=lin((0.16, 0.20, 0.13)), pulpit=lin((0.30, 0.18, 0.09)), stone=lin((0.62, 0.60, 0.56)),
    frame=lin((0.30, 0.30, 0.30)), purple=lin((0.36, 0.14, 0.40)), organ=lin((0.86, 0.85, 0.80)), pipe=lin((0.66, 0.68, 0.70)),
    sky=lin((0.30, 0.42, 0.56)), town=lin((0.36, 0.34, 0.26)), halo=lin((0.90, 0.88, 0.74)), wood=lin((0.36, 0.22, 0.12)),
)
WINDOW_EMIT = 3.0            # radiance of the daylight in the windows for the bake
CHANDELIER_W = 300.0         # Cycles point light power per chandelier
AISLE_W = 150.0


def build(LS, name):
    """The church room as one object, and the lights for its bake."""
    J = json.load(open(PLAN))
    LS.SPEC.setdefault('int_window', dict(color=lin((0.9, 0.95, 1.0)), rough=0.5, emit=(WINDOW_EMIT * 0.92, WINDOW_EMIT * 0.97, WINDOW_EMIT)))
    LS.SPEC.setdefault('int_rose', dict(color=lin((0.4, 0.3, 0.8)), rough=0.5, emit=(0.9, 0.7, 2.2)))
    ang = math.radians(J['frame']['ang_deg'])
    ox, oy = J['frame']['o']
    ex = Vector((math.cos(ang), math.sin(ang), 0))
    ey = Vector((-math.sin(ang), math.cos(ang), 0))
    o3 = Vector((ox, oy, 0))
    mb = INT.IMB()
    lights = []

    def W(u, v, z):
        return o3 + ex * u + ey * v + UP * z

    def Wd(du, dv, dz=0.0):
        return ex * du + ey * dv + UP * dz

    def Q(pts, key, col, want):
        """A face from local (u, v, z) points, turned so its normal is along want (local)."""
        mb.quad([W(*p) for p in pts], key, col, want=Wd(*want))

    def box(u0, u1, v0, v1, z0, z1, key, col, skip=('-z',)):
        c = W((u0 + u1) / 2, (v0 + v1) / 2, (z0 + z1) / 2)
        mb.box(c, ex, ey, UP, abs(u1 - u0) / 2, abs(v1 - v0) / 2, abs(z1 - z0) / 2, key, col, skip=skip)

    def lathe(u, v, prof, n, key, col, rot=0.0, cols=None):
        """Surface of revolution: prof [(r, z)] bottom to top; closed where r is 0."""
        k = 1.0 / math.cos(math.pi / n)
        rings = [[(u + r * k * math.cos(rot + math.pi / n + 2 * math.pi * i / n), v + r * k * math.sin(rot + math.pi / n + 2 * math.pi * i / n), z)
                  for i in range(n)] for r, z in prof]
        for j in range(len(prof) - 1):
            (r0, z0), (r1, z1) = prof[j], prof[j + 1]
            cc = cols[j] if cols else col
            for i in range(n):
                i2 = (i + 1) % n
                a, b, c2, d = rings[j][i], rings[j][i2], rings[j + 1][i2], rings[j + 1][i]
                mu, mv = (a[0] + b[0]) / 2 - u, (a[1] + b[1]) / 2 - v
                want = (mu * abs(z1 - z0) + 1e-6 * mu, mv * abs(z1 - z0) + 1e-6 * mv, (r0 - r1))
                if r0 < 1e-6 and r1 < 1e-6:
                    continue
                if r0 < 1e-6:
                    Q([a, c2, d], key, cc, want)
                elif r1 < 1e-6:
                    Q([a, b, d], key, cc, want)
                else:
                    Q([a, b, c2, d], key, cc, want)
        if prof[-1][0] > 1e-6:
            Q(rings[-1], key, cols[-1] if cols else col, (0, 0, 1))

    def blob(c, r, key, col, yaw=0.0, pitch=0.0, n=8, rings=5):
        """An ellipsoid, centre c (local), radii r, turned by pitch about its v axis and then yaw about z."""
        R = Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(pitch, 3, 'Y')
        c = Vector(c)
        rp = []
        for j in range(rings + 1):
            th = math.pi * j / rings
            rp.append([c + R @ Vector((r[0] * math.sin(th) * math.cos(2 * math.pi * i / n), r[1] * math.sin(th) * math.sin(2 * math.pi * i / n),
                                       -r[2] * math.cos(th))) for i in range(n)])
        for j in range(rings):
            A, B = rp[j], rp[j + 1]
            for i in range(n):
                i2 = (i + 1) % n
                mid = (A[i] + A[i2] + B[i2] + B[i]) / 4 - c
                if j == 0:
                    Q([A[i], B[i2], B[i]], key, col, mid)
                elif j == rings - 1:
                    Q([A[i], A[i2], B[i]], key, col, mid)
                else:
                    Q([A[i], A[i2], B[i2], B[i]], key, col, mid)

    def limb(a, b, r, key, col, n=5):
        a, b = Vector(a), Vector(b)
        d = b - a
        R = d.to_track_quat('Z', 'Y').to_matrix()
        ra = [a + R @ Vector((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), 0)) for i in range(n)]
        for i in range(n):
            i2 = (i + 1) % n
            Q([ra[i], ra[i2], ra[i2] + d, ra[i] + d], key, col, (ra[i] + ra[i2]) / 2 - a)

    def light(u, v, z, watt, col=(1.0, 0.78, 0.52), size=0.25):
        ld = bpy.data.lights.new('kyrka_lamp', 'POINT')
        ld.energy, ld.color, ld.shadow_soft_size = watt, col, size
        ob = bpy.data.objects.new('kyrka_lamp', ld)
        ob.location = W(u, v, z)
        bpy.context.scene.collection.objects.link(ob)
        lights.append(ob)

    HU0, HV0, HU1, HV1 = J['hall']
    PU0, PV0, PU1, PV1 = J['porch']
    us = [HU0] + J['bays'] + [HU1]
    vs = [HV0] + J['rows'] + [HV1]
    SP = J['spring']
    kinds = ['outer', 'inner', 'nave', 'inner', 'outer']
    rise = [J['crown'][k] - SP for k in kinds]
    nave_c = (vs[2] + vs[3]) / 2
    PORCH_H = 4.6
    D = J['door']

    def arch(s):
        """A slightly pointed arch over 0..1: 0 at the ends, 1 in the middle."""
        a = abs(2 * s - 1)
        return 0.72 * math.sqrt(max(0.0, 1 - a * a)) + 0.28 * (1 - a)

    # ------------------------------------------------------------ floor
    from shapely.geometry import box as sbox, Point
    from shapely.ops import unary_union
    pews = unary_union([sbox(f['u'] - f['su'] / 2 - 0.35, f['v'] - f['sv'] / 2 - 0.1, f['u'] + f['su'] / 2 + 0.35, f['v'] + f['sv'] / 2 + 0.1)
                        for f in J['furniture'] if f['type'] == 'kyrkbänken'])

    def floor(u0, v0, u1, v1, step=1.2):
        nu, nv = max(1, round((u1 - u0) / step)), max(1, round((v1 - v0) / step))
        for i in range(nu):
            for j in range(nv):
                a, b = u0 + (u1 - u0) * i / nu, u0 + (u1 - u0) * (i + 1) / nu
                c, d = v0 + (v1 - v0) * j / nv, v0 + (v1 - v0) * (j + 1) / nv
                if pews.contains(Point((a + b) / 2, (c + d) / 2)):
                    Q([(a, c, FLOOR_Z), (b, c, FLOOR_Z), (b, d, FLOOR_Z), (a, d, FLOOR_Z)], 'door', C['floor_wood'], (0, 0, 1))
                else:
                    Q([(a, c, FLOOR_Z), (b, c, FLOOR_Z), (b, d, FLOOR_Z), (a, d, FLOOR_Z)], 'stone', C['floor_a'] if (i + j) % 2 else C['floor_b'], (0, 0, 1))
    floor(HU0, HV0, HU1, HV1)
    floor(D['u'], PV0, HU0, PV1)

    # ------------------------------------------------------------ walls
    def wall(a, b, inward, top, zs, key='plaster', col=None, skip=None, n=8, ss=None):
        """A wall from a to b (local u, v), in panels: ss the divisions along it (0..1), zs the rows, top(s) its upper
        edge where it is an arch (None: the last row). skip(s, z) leaves a panel out."""
        col = col or C['wall']
        ss = ss or [k / n for k in range(n + 1)]

        def p(s, z):
            return (a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, z)
        for k in range(len(ss) - 1):
            s0, s1 = ss[k], ss[k + 1]
            for r in range(len(zs) - 1):
                if skip and skip((s0 + s1) / 2, (zs[r] + zs[r + 1]) / 2):
                    continue
                Q([p(s0, zs[r]), p(s1, zs[r]), p(s1, zs[r + 1]), p(s0, zs[r + 1])], key, col, inward)
            if top:
                t0, t1 = top(s0), top(s1)
                m0, m1 = (zs[-1] + t0) / 2, (zs[-1] + t1) / 2
                Q([p(s0, zs[-1]), p(s1, zs[-1]), p(s1, m1), p(s0, m0)], key, col, inward)
                Q([p(s0, m0), p(s1, m1), p(s1, t1), p(s0, t0)], key, col, inward)

    ZS = [0.0, 1.5, 3.0, 4.5, 6.0, 7.5, SP]

    def window(a, b, inward, uc, w, sill, spring, key='int_window'):
        """A round-arched window on the wall a-b at uc metres from a: the light, a dark frame round it and its bars."""
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        t = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        nrm = Vector((inward[0], inward[1], 0)).normalized()

        def p(x, z, d):
            return (a[0] + t[0] * x + nrm.x * d, a[1] + t[1] * x + nrm.y * d, z)
        r = w / 2
        pts = [(uc - r, sill), (uc + r, sill)] + [(uc + r * math.cos(math.pi * k / 10), spring + r * math.sin(math.pi * k / 10)) for k in range(11)]
        fr = [(uc - r - 0.22, sill - 0.22), (uc + r + 0.22, sill - 0.22)] + [(uc + (r + 0.22) * math.cos(math.pi * k / 10),
                                                                             spring + (r + 0.22) * math.sin(math.pi * k / 10)) for k in range(11)]
        Q([p(x, z, 0.03) for x, z in fr], 'white', C['stone'], inward)
        Q([p(x, z, 0.06) for x, z in pts], key, C['white'], inward)
        for x in (uc - r / 3, uc + r / 3):
            Q([p(x - 0.04, sill, 0.08), p(x + 0.04, sill, 0.08), p(x + 0.04, spring + r * 0.9, 0.08), p(x - 0.04, spring + r * 0.9, 0.08)], 'metal', C['frame'], inward)
        nb = max(2, int((spring - sill) / 1.1))
        for k in range(1, nb + 1):
            z = sill + (spring - sill) * k / nb
            Q([p(uc - r, z - 0.035, 0.08), p(uc + r, z - 0.035, 0.08), p(uc + r, z + 0.035, 0.08), p(uc - r, z + 0.035, 0.08)], 'metal', C['frame'], inward)

    # south and north walls, a window in every bay
    for i in range(len(us) - 1):
        for (v, inw, j) in ((HV0, (0, 1, 0), 0), (HV1, (0, -1, 0), 4)):
            a, b = (us[i], v), (us[i + 1], v)
            wall(a, b, inw, lambda s, j=j: SP + rise[j] * arch(s), ZS)
            covered = j == 4 and J['north_room'][0] - 1 < (us[i] + us[i + 1]) / 2 < J['north_room'][2] + 1
            if not covered:
                window(a, b, inw, (us[i + 1] - us[i]) / 2, 2.7, 3.2, 8.0)
                light((us[i] + us[i + 1]) / 2, v + inw[1] * 1.2, 6.0, 90.0, col=(0.85, 0.92, 1.0), size=1.0)
    # east wall: windows in the aisles, the rose window over the altar in the nave
    for j in range(len(vs) - 1):
        a, b = (HU1, vs[j]), (HU1, vs[j + 1])
        wall(a, b, (-1, 0, 0), lambda s, j=j: SP + rise[j] * arch(s), ZS)
        if j != 2:
            window(a, b, (-1, 0, 0), (vs[j + 1] - vs[j]) / 2, 2.4, 3.2, 7.6)
    rz, rr = 10.2, 1.75
    for k in range(12):          # the rose: twelve petals of coloured light, a dark rim and spokes
        a0, a1 = 2 * math.pi * k / 12, 2 * math.pi * (k + 1) / 12
        Q([(HU1 - 0.06, nave_c, rz), (HU1 - 0.06, nave_c + rr * math.cos(a0), rz + rr * math.sin(a0)), (HU1 - 0.06, nave_c + rr * math.cos(a1), rz + rr * math.sin(a1))],
          'int_rose', C['white'], (-1, 0, 0))
        Q([(HU1 - 0.03, nave_c + rr * math.cos(a0), rz + rr * math.sin(a0)), (HU1 - 0.03, nave_c + (rr + 0.3) * math.cos(a0), rz + (rr + 0.3) * math.sin(a0)),
           (HU1 - 0.03, nave_c + (rr + 0.3) * math.cos(a1), rz + (rr + 0.3) * math.sin(a1)), (HU1 - 0.03, nave_c + rr * math.cos(a1), rz + rr * math.sin(a1))],
          'white', C['stone'], (-1, 0, 0))
        limb((HU1 - 0.09, nave_c, rz), (HU1 - 0.09, nave_c + rr * math.cos(a0), rz + rr * math.sin(a0)), 0.035, 'metal', C['frame'], n=3)
    # west wall: plain beside the tower, the opening from the porch in the nave
    for j in range(len(vs) - 1):
        a, b = (HU0, vs[j]), (HU0, vs[j + 1])
        if j == 2:
            Lw = vs[3] - vs[2]
            s0, s1 = (PV0 - vs[2]) / Lw, (PV1 - vs[2]) / Lw
            ss = [0, s0 / 2, s0, s0 + (s1 - s0) / 3, s0 + 2 * (s1 - s0) / 3, s1, (1 + s1) / 2, 1]
            wall(a, b, (1, 0, 0), lambda s: SP + rise[2] * arch(s), [0.0, 1.5, 3.0, PORCH_H, 6.0, 7.5, SP], ss=ss,
                 skip=lambda s, z: s0 < s < s1 and z < PORCH_H)
        else:
            wall(a, b, (1, 0, 0), lambda s, j=j: SP + rise[j] * arch(s), ZS)
    # the porch under the tower: side walls, the wall with the street door, a flat ceiling
    for v, inw in ((PV0, (0, 1, 0)), (PV1, (0, -1, 0))):
        wall((PU0, v), (HU0, v), inw, None, [0.0, 1.5, 3.0, PORCH_H], n=10)
    Lp = PV1 - PV0
    d0, d1 = (D['v'] - D['w'] / 2 - PV0) / Lp, (D['v'] + D['w'] / 2 - PV0) / Lp
    wall((PU0, PV0), (PU0, PV1), (1, 0, 0), None, [0.0, 1.2, D['h'], PORCH_H], ss=[0, d0 / 2, d0, d1, (1 + d1) / 2, 1],
         skip=lambda s, z: d0 < s < d1 and z < D['h'])
    for k in range(10):
        a, b = PU0 + (HU0 - PU0) * k / 10, PU0 + (HU0 - PU0) * (k + 1) / 10
        for m in range(4):
            c, d = PV0 + Lp * m / 4, PV0 + Lp * (m + 1) / 4
            Q([(a, c, PORCH_H), (b, c, PORCH_H), (b, d, PORCH_H), (a, d, PORCH_H)], 'plaster', C['vault'], (0, 0, -1))
    # the short floor through the wall at the door
    Q([(D['u'], D['v'] - D['w'] / 2, FLOOR_Z), (PU0, D['v'] - D['w'] / 2, FLOOR_Z), (PU0, D['v'] + D['w'] / 2, FLOOR_Z), (D['u'], D['v'] + D['w'] / 2, FLOOR_Z)],
      'stone', C['floor_a'], (0, 0, 1))
    light((PU0 + HU0) / 2, (PV0 + PV1) / 2, 3.6, 160.0)
    light(PU0 + 2.5, (PV0 + PV1) / 2, 3.6, 120.0)
    # the room built into the north aisle
    n0, n1, n2, n3 = J['north_room']
    NR_H = 6.2
    wall((n0, n1), (n2, n1), (0, -1, 0), None, [0.0, 1.5, 3.0, 4.5, NR_H], n=10)
    wall((n0, n1), (n0, n3), (-1, 0, 0), None, [0.0, 1.5, 3.0, 4.5, NR_H], n=5)
    wall((n2, n1), (n2, n3), (1, 0, 0), None, [0.0, 1.5, 3.0, 4.5, NR_H], n=5)
    for k in range(10):
        a, b = n0 + (n2 - n0) * k / 10, n0 + (n2 - n0) * (k + 1) / 10
        Q([(a, n1, NR_H), (b, n1, NR_H), (b, n3, NR_H), (a, n3, NR_H)], 'plaster', C['wall'], (0, 0, 1))
    box(n0 - 0.08, n2 + 0.08, n1 - 0.08, n1, NR_H, NR_H + 0.9, 'white', C['pew_end'])         # its parapet: a gallery
    box((n0 + n2) / 2 - 0.6, (n0 + n2) / 2 + 0.6, n1 - 0.04, n1, 0.0, 2.2, 'door', C['wood'])

    # ------------------------------------------------------------ pillars
    for p in J['pillars']:
        u, v, r = p['u'], p['v'], p['r']
        lathe(u, v, [(r + 0.16, 0.0), (r + 0.16, 0.5), (r, 0.62)], 8, 'stone', C['stone'])
        prof = [(r, 0.62)] + [(r, z) for z in (2.0, 3.5, 5.0, 6.5, 8.0)] + [(r, SP - 0.25), (r + 0.14, SP - 0.2), (r + 0.14, SP)]
        lathe(u, v, prof, 8, 'brick', C['brick'])
        for q in range(4):       # the bundled shafts of the photos
            a = math.pi / 4 + q * math.pi / 2
            lathe(u + (r + 0.02) * math.cos(a), v + (r + 0.02) * math.sin(a), [(0.2, 0.62), (0.2, 3.5), (0.2, 6.5), (0.2, SP - 0.25)], 6, 'brick', C['brick'])
    for bi, u in enumerate(J['bays']):           # the two pillars the north room has swallowed still carry the vault above it
        for ri, v in enumerate(J['rows']):
            if not any(p['row'] == ri and p['bay'] == bi for p in J['pillars']):
                lathe(u, v, [(0.8, NR_H), (0.8, 7.6), (0.8, SP - 0.25), (0.94, SP - 0.2), (0.94, SP)], 8, 'brick', C['brick'])

    # ------------------------------------------------------------ vaults
    N = 8

    def rib(pts, hw, depth, col=None):
        """A brick rib under a line on the vault: pts local points on the surface, hw its half width, depth how far it hangs."""
        col = col or C['rib']
        for k in range(len(pts) - 1):
            a, b = Vector(pts[k]), Vector(pts[k + 1])
            t = (b - a)
            side = Vector((-t.y, t.x, 0))
            if side.length < 1e-9:
                continue
            side = side.normalized() * hw
            dn = Vector((0, 0, -depth))
            Q([a - side, b - side, b + dn, a + dn], 'brick', col, -side + dn)
            Q([a + side, b + side, b + dn, a + dn], 'brick', col, side + dn)

    for i in range(len(us) - 1):
        for j in range(len(vs) - 1):
            u0, u1, v0, v1 = us[i], us[i + 1], vs[j], vs[j + 1]
            R = rise[j]

            def zf(s, t, R=R):
                return SP + R * max(arch(s), arch(t))

            def pt(s, t, dz=0.0):
                return (u0 + (u1 - u0) * s, v0 + (v1 - v0) * t, zf(s, t) + dz)
            for a in range(N):
                for b in range(N):
                    s0, s1, t0, t1 = a / N, (a + 1) / N, b / N, (b + 1) / N
                    q = [pt(s0, t0), pt(s1, t0), pt(s1, t1), pt(s0, t1)]
                    # split along the diagonal that follows the groin
                    if (a < N // 2) == (b < N // 2):
                        Q([q[0], q[1], q[2]], 'plaster', C['vault'], (0, 0, -1))
                        Q([q[0], q[2], q[3]], 'plaster', C['vault'], (0, 0, -1))
                    else:
                        Q([q[0], q[1], q[3]], 'plaster', C['vault'], (0, 0, -1))
                        Q([q[1], q[2], q[3]], 'plaster', C['vault'], (0, 0, -1))
            # ribs: the two diagonals, and the ridges (a star in the nave: ribs from the corners to the ridge's quarter points)
            rib([pt(k / N, k / N, -0.02) for k in range(N + 1)], 0.07, 0.12)
            rib([pt(k / N, 1 - k / N, -0.02) for k in range(N + 1)], 0.07, 0.12)
            if j == 2:
                rib([pt(k / N, 0.5, -0.02) for k in range(N + 1)], 0.05, 0.09)
                for cs, ct in ((0, 0), (1, 0), (0, 1), (1, 1)):
                    tq = 0.25 if ct == 0 else 0.75
                    rib([pt(cs + (0.5 - cs) * k / 6, ct + (tq - ct) * k / 6, -0.02) for k in range(7)], 0.05, 0.09)
                    sq = 0.25 if cs == 0 else 0.75
                    rib([pt(cs + (sq - cs) * k / 6, ct + (0.5 - ct) * k / 6, -0.02) for k in range(7)], 0.05, 0.09)
            # the arches between the bays: across the aisle at u0 (not on the west wall), and along the pillar row at v0
            if i > 0:
                rib([(u0, v0 + (v1 - v0) * k / N, SP + R * arch(k / N)) for k in range(N + 1)], 0.22, 0.30, C['brick'])
            if j > 0:
                Rl = min(R, rise[j - 1])
                rib([(u0 + (u1 - u0) * k / N, v0, SP + Rl * arch(k / N)) for k in range(N + 1)], 0.28, 0.36, C['brick'])
                if abs(R - rise[j - 1]) > 0.01:      # the wall over the arch where the higher vault rises past the lower
                    Rh = max(R, rise[j - 1])
                    inw = (0, 1, 0) if R > rise[j - 1] else (0, -1, 0)
                    for k in range(N):
                        s0, s1 = k / N, (k + 1) / N
                        Q([(u0 + (u1 - u0) * s0, v0, SP + Rl * arch(s0)), (u0 + (u1 - u0) * s1, v0, SP + Rl * arch(s1)),
                           (u0 + (u1 - u0) * s1, v0, SP + Rh * arch(s1)), (u0 + (u1 - u0) * s0, v0, SP + Rh * arch(s0))], 'plaster', C['vault'], inw)

    # ------------------------------------------------------------ chandeliers
    def chandelier(u, v, z, top, watt):
        limb((u, v, z + 0.5), (u, v, top), 0.02, 'metal', C['frame'], n=3)
        lathe(u, v, [(0.0, z - 0.45), (0.16, z - 0.3), (0.08, z - 0.1), (0.2, z + 0.1), (0.06, z + 0.5)], 6, 'gold', C['brass'])
        for tier, (rr_, zz, n) in enumerate(((0.62, z, 8), (0.4, z + 0.42, 6))):
            for k in range(n):
                a = 2 * math.pi * (k + 0.5 * tier) / n
                limb((u, v, zz - 0.05), (u + rr_ * math.cos(a), v + rr_ * math.sin(a), zz), 0.015, 'gold', C['brass'], n=3)
                box(u + rr_ * math.cos(a) - 0.05, u + rr_ * math.cos(a) + 0.05, v + rr_ * math.sin(a) - 0.05, v + rr_ * math.sin(a) + 0.05,
                    zz, zz + 0.14, 'int_lamp', C['white'], skip=())
        light(u, v, z - 0.7, watt)
    for i in range(len(us) - 1):
        uc = (us[i] + us[i + 1]) / 2
        if i >= 1:
            for v in (vs[2] + 1.9, vs[3] - 1.9):
                chandelier(us[i], v, 5.6, SP + 0.3, CHANDELIER_W)
        for j in (0, 1, 3, 4):
            vc = (vs[j] + vs[j + 1]) / 2
            if j == 4 and n0 - 1 < uc < n2 + 1:
                light(uc, vc, 8.0, AISLE_W * 0.6)
                continue
            if i % 2 == 0:
                chandelier(uc, vc, 5.8, SP + rise[j] * 0.95, AISLE_W)
            else:
                light(uc, vc, 5.0, AISLE_W * 0.5)

    # ------------------------------------------------------------ the organ over the west door
    gz = PORCH_H + 0.15
    box(HU0, HU0 + 3.0, vs[2] + 0.5, vs[3] - 0.5, gz, gz + 0.3, 'white', C['organ'], skip=())
    box(HU0 + 2.9, HU0 + 3.0, vs[2] + 0.5, vs[3] - 0.5, gz + 0.3, gz + 1.3, 'white', C['organ'])
    for k in range(6):
        vv = vs[2] + 0.9 + (vs[3] - vs[2] - 1.8) * k / 5
        box(HU0 + 2.86, HU0 + 3.02, vv - 0.12, vv + 0.12, gz + 0.3, gz + 1.38, 'gold', C['gold'])
    for vv in (vs[2] + 0.9, vs[3] - 0.9):
        lathe(HU0 + 2.6, vv, [(0.2, 0.0), (0.2, 0.3), (0.14, 0.4), (0.14, gz - 0.2), (0.2, gz)], 8, 'white', C['organ'])
    oz = gz + 1.0
    box(HU0 + 0.1, HU0 + 1.3, nave_c - 3.0, nave_c + 3.0, oz, oz + 2.0, 'white', C['organ'])
    for k, (dv, w, h) in enumerate(((-2.3, 1.2, 5.6), (-0.95, 1.0, 4.4), (0.0, 1.1, 6.6), (0.95, 1.0, 4.4), (2.3, 1.2, 5.6))):
        box(HU0 + 0.2, HU0 + 1.4, nave_c + dv - w / 2, nave_c + dv + w / 2, oz + 2.0, oz + 2.0 + h, 'white', C['organ'])
        for q in range(4):
            pv = nave_c + dv - w / 2 + w * (q + 0.5) / 4
            lathe(HU0 + 1.45, pv, [(0.09, oz + 2.1), (0.09, oz + 1.6 + h * (0.82 + 0.04 * ((q * 7 + k) % 3)))], 6, 'white', C['pipe'])
        box(HU0 + 0.15, HU0 + 1.5, nave_c + dv - w / 2 - 0.05, nave_c + dv + w / 2 + 0.05, oz + 2.0 + h, oz + 2.25 + h, 'gold', C['gold'])

    # ------------------------------------------------------------ furniture
    def pew(f):
        u, v, hu, hv = f['u'], f['v'], f['su'] / 2, f['sv'] / 2
        n = max(1, round(2 * hv / 1.7))
        for k in range(n):       # in lengths, so the baked light has corners along the bench
            a, b = v - hv + 0.06 + (2 * hv - 0.12) * k / n, v - hv + 0.06 + (2 * hv - 0.12) * (k + 1) / n
            box(u - hu + 0.02, u - hu + 0.08, a, b, 0.14, 0.98, 'white', C['pew'])              # the back, to the west
            box(u - hu + 0.1, u + hu - 0.08, a, b, 0.40, 0.46, 'white', C['pew'], skip=())       # the seat
        for s_ in (-1, 1):
            vv = v + s_ * hv
            box(u - hu, u + hu, vv - 0.04, vv + 0.04, 0.02, 0.86, 'white', C['pew_end'], skip=())
            box(u - hu, u - hu + 0.24, vv - 0.04, vv + 0.04, 0.86, 1.08, 'white', C['pew_end'], skip=())

    def royal(f):
        """A royal pew: a low panelled enclosure at the pillar's foot, and high on the pillar a gilded crown from which
        blue drapery falls (photos: Zairon 2013)."""
        u, v, hu, hv, s_ = f['u'], f['v'], f['su'] / 2, f['sv'] / 2, f['side']
        vo, vp = v + s_ * hv, v - s_ * hv                         # the open side to the nave, the pillar's side
        box(u - hu, u + hu, min(vo, vp), max(vo, vp), 0.0, 0.3, 'door', C['wood'])
        for k in range(3):       # the front in three panels, and the two sides
            a, b = u - hu + 2 * hu * k / 3 + 0.03, u - hu + 2 * hu * (k + 1) / 3 - 0.03
            box(a, b, min(vo, vo - s_ * 0.08), max(vo, vo - s_ * 0.08), 0.32, 1.35, 'fabric', C['blue'], skip=())
            box(a + 0.15, b - 0.15, min(vo, vo + s_ * 0.02), max(vo, vo + s_ * 0.02), 0.55, 1.15, 'gold', C['gold'], skip=())
        for a in (u - hu, u + hu - 0.08):
            box(a, a + 0.08, min(vo, vp) + 0.1, max(vo, vp) - 0.1, 0.32, 1.35, 'fabric', C['blue'], skip=())
        box(u - hu - 0.04, u + hu + 0.04, min(vo, vo - s_ * 0.12), max(vo, vo - s_ * 0.12), 1.35, 1.43, 'gold', C['gold'], skip=())
        box(u - 0.45, u + 0.45, min(vp + s_ * 0.3, vp + s_ * 0.9), max(vp + s_ * 0.3, vp + s_ * 0.9), 0.32, 0.8, 'fabric', C['blue'], skip=())   # the seat
        # the canopy high on the pillar: a small gilded crown, and from it two narrow pleated curtains that fall
        # along the pillar (photos: Zairon 2013, BugWarp 2019, where they hardly show from the centre aisle)
        cv = vp + s_ * 0.45
        lathe(u, cv, [(0.5, 5.6), (0.56, 5.72), (0.5, 5.78), (0.56, 6.05), (0.36, 6.3), (0.1, 6.4), (0.0, 6.65)], 8, 'gold', C['gold'])
        Q([(u - 0.5, cv - 0.5, 5.6), (u + 0.5, cv - 0.5, 5.6), (u + 0.5, cv + 0.5, 5.6), (u - 0.5, cv + 0.5, 5.6)], 'fabric', C['blue'], (0, 0, -1))
        vq = vp + s_ * 0.05
        for sg in (-1, 1):
            for k in range(4):                        # four pleats a side, in and out
                a = u + sg * (0.3 + 0.09 * k)
                b = u + sg * (0.3 + 0.09 * (k + 1))
                d0, d1 = (0.0, 0.07) if k % 2 == 0 else (0.07, 0.0)
                zb = 2.3 + 0.25 * k                   # the hem rises outward
                Q([(a, vq + s_ * d0, zb), (b, vq + s_ * d1, zb + 0.25), (b, vq + s_ * d1, 5.6), (a, vq + s_ * d0, 5.6)], 'fabric', C['blue'], (sg * (0.4 if k % 2 == 0 else -0.4), s_, 0))

    def pulpit(f):
        u, v, s = f['u'], f['v'], f['side']
        lathe(u, v, [(0.3, 0.0), (0.3, 0.2), (0.16, 0.4), (0.16, 1.6), (0.5, 2.05)], 8, 'gold', C['gold'])
        lathe(u, v, [(0.5, 2.05), (0.86, 2.2), (0.86, 3.3), (0.92, 3.36)], 8, 'gold', C['gold'], cols=[C['gold'], C['pulpit'], C['gold']])
        for k in range(8):       # gilded figures on the black panels
            a = math.pi / 8 + 2 * math.pi * k / 8 + math.pi / 8
            blob((u + 0.9 * math.cos(a), v + 0.9 * math.sin(a), 2.75), (0.1, 0.1, 0.36), 'gold', C['gold'], n=5, rings=4)
        # the sounding board with its crown of figures
        lathe(u, v, [(1.05, 5.2), (1.15, 5.35), (1.1, 5.5), (0.7, 5.75), (0.3, 6.1), (0.0, 6.5)], 8, 'gold', C['gold'])
        Q([(u - 1.05, v - 1.05, 5.2), (u + 1.05, v - 1.05, 5.2), (u + 1.05, v + 1.05, 5.2), (u - 1.05, v + 1.05, 5.2)], 'gold', C['gold'], (0, 0, -1))
        box(u - 0.5, u + 0.5, v - s * 0.9, v - s * 0.8, 3.3, 5.2, 'door', C['pulpit'])                    # the back board on the pillar
        # the stair, down to the west along the pillar's side
        for k in range(9):
            uu = u - 0.9 - 0.3 * k
            box(uu - 0.3, uu, v - 0.5, v + 0.35, 0.0, 2.1 - 0.22 * k, 'door', C['pulpit'])

    def altar(f):
        u, v = f['u'], f['v']
        box(u - 1.6, u - 0.6, v - 1.5, v + 1.5, 0.0, 1.05, 'fabric', C['green'])                         # the table, an antependium
        box(u - 1.62, u - 0.58, v - 1.55, v + 1.55, 1.05, 1.1, 'white', C['white'], skip=())
        for (h0, h1, hw) in ((0.0, 2.6, 2.75), (2.6, 5.0, 2.2), (5.0, 6.5, 1.35)):                           # the retable: ebony, three storeys
            box(u - 0.5, u + 0.6, v - hw, v + hw, h0, h1, 'metal', C['ebony'], skip=())
            box(u - 0.56, u + 0.6, v - hw - 0.08, v + hw + 0.08, h1 - 0.1, h1, 'white', C['silver'], skip=())
            if h0 > 0:
                box(u - 0.55, u - 0.5, v - hw * 0.28, v + hw * 0.28, h0 + 0.2, h1 - 0.25, 'white', C['silver'])   # the silver reliefs
                for s2 in (-1, 1):
                    box(u - 0.55, u - 0.5, v + s2 * hw * 0.55 - 0.18, v + s2 * hw * 0.55 + 0.18, h0 + 0.5, h1 - 0.5, 'white', C['silver'])
                for s in (-1, 1):
                    blob((u - 0.56, v + s * hw * 0.8, (h0 + h1) / 2), (0.1, 0.12, (h1 - h0) * 0.36), 'white', C['silver'], n=5, rings=4)
        blob((u - 0.1, v, 7.0), (0.14, 0.16, 0.5), 'white', C['silver'], n=6, rings=4)                   # the risen Christ on top
        for s in (-1, 1):
            blob((u - 0.1, v + s * 0.95, 6.8), (0.1, 0.12, 0.3), 'white', C['silver'], n=5, rings=4)
            lathe(u - 1.1, v + s * 1.2, [(0.07, 1.1), (0.03, 1.2), (0.03, 1.55)], 5, 'white', C['silver'])
            box(u - 1.13, u - 1.07, v + s * 1.2 - 0.03, v + s * 1.2 + 0.03, 1.55, 1.68, 'int_lamp', C['white'], skip=())

    def rail(f):
        u, v, hu, hv = f['u'], f['v'], f['su'] / 2, f['sv'] / 2
        box(u - hu, u + hu, v - hv, v + hv, 0.72, 0.85, 'stone', C['stone'], skip=())
        along_u = hu > hv
        n = max(2, int(2 * max(hu, hv) / 0.22))
        for k in range(n + 1):
            q = -1 + 2 * k / n
            cu, cv = (u + q * (hu - 0.04), v) if along_u else (u, v + q * (hv - 0.04))
            box(cu - 0.04, cu + 0.04, cv - 0.04, cv + 0.04, 0.0, 0.72, 'stone', C['stone'])

    def candlestick(f):
        u, v = f['u'], f['v']
        lathe(u, v, [(0.42, 0.0), (0.42, 0.12), (0.2, 0.3), (0.07, 0.5), (0.07, 2.2)], 8, 'bronze', C['brass'])
        for k in range(-3, 4):
            top = (u, v + k * 0.3, 3.45)
            if k:
                limb((u, v, 2.2 - abs(k) * 0.28), (u, v + k * 0.3, 2.6 - abs(k) * 0.1), 0.035, 'bronze', C['brass'], n=4)
                limb((u, v + k * 0.3, 2.6 - abs(k) * 0.1), top, 0.035, 'bronze', C['brass'], n=4)
            else:
                limb((u, v, 2.2), top, 0.04, 'bronze', C['brass'], n=4)
            box(u - 0.035, u + 0.035, v + k * 0.3 - 0.035, v + k * 0.3 + 0.035, 3.45, 3.7, 'int_lamp', C['white'], skip=())

    def font(f):
        lathe(f['u'], f['v'], [(0.4, 0.0), (0.4, 0.12), (0.2, 0.25), (0.2, 0.7), (0.52, 0.95), (0.52, 1.1)], 8, 'stone', C['stone'])

    def goran(f):
        """Sankt Göran och draken: the knight on his horse over the dragon, on a tall base with gilded reliefs."""
        u, v, hu, hv = f['u'], f['v'], f['su'] / 2, f['sv'] / 2
        Z = 2.3
        box(u - hu, u + hu, v - hv, v + hv, 0.0, 0.25, 'stone', C['stone'])
        box(u - hu + 0.15, u + hu - 0.15, v - hv + 0.15, v + hv - 0.15, 0.25, Z, 'fabric', C['green'])
        for k in range(5):       # the reliefs on the long sides
            uu = u - hu + 0.45 + (2 * hu - 0.9) * k / 4
            for s in (-1, 1):
                vv = v + s * (hv - 0.15)
                box(uu - 0.3, uu + 0.3, min(vv, vv + s * 0.03), max(vv, vv + s * 0.03), 0.6, 1.9, 'gold', C['gold'])
        for k in range(3):
            vv = v - hv + 0.55 + (2 * hv - 1.1) * k / 2
            for s in (-1, 1):
                uu = u + s * (hu - 0.15)
                box(min(uu, uu + s * 0.03), max(uu, uu + s * 0.03), vv - 0.28, vv + 0.28, 0.6, 1.9, 'gold', C['gold'])
        box(u - hu + 0.05, u + hu - 0.05, v - hv + 0.05, v + hv - 0.05, Z, Z + 0.12, 'gold', C['gold'], skip=())
        b = Vector((u, v, Z + 0.12))
        fw, sd = Vector((-1, 0, 0)), Vector((0, -1, 0))          # the rider faces west, down the church
        yaw = math.pi
        K = 0.9                                                  # the group about 4.4 m over the base, 6.8 m in all (the source says about 6)
        dk, hk, gk = ('metal', C['dragon']), ('benchwood', C['horse']), ('gold', C['gold'])

        def p(f_, s_, z_):
            return b + fw * f_ * K + sd * s_ * K + UP * z_ * K

        # the dragon on its back under the horse: body, the neck and head raised to the west, wings, spikes, the tail
        blob(p(0.0, 0, 0.45), (1.5 * K, 0.75 * K, 0.42 * K), *dk, yaw=yaw)
        limb(p(1.1, 0.2, 0.5), p(1.7, 0.55, 1.15), 0.22 * K, *dk)
        blob(p(1.9, 0.6, 1.25), (0.45 * K, 0.2 * K, 0.18 * K), *dk, yaw=yaw + 0.5)
        limb(p(2.0, 0.6, 1.1), p(2.3, 0.75, 0.95), 0.07 * K, *gk, n=4)                       # the jaw
        limb(p(-1.2, 0, 0.4), p(-1.8, -0.5, 0.7), 0.16 * K, *dk)
        limb(p(-1.8, -0.5, 0.7), p(-1.55, -0.95, 1.3), 0.1 * K, *dk)
        for s_ in (-1, 1):
            Q([p(0.5, s_ * 0.5, 0.7), p(-0.5, s_ * 0.55, 0.7), p(-0.7, s_ * 1.25, 1.55), p(0.75, s_ * 1.15, 1.2)], 'metal', C['dragon'], (0, s_, 0.6))
            limb(p(0.6, s_ * 0.5, 0.45), p(1.0, s_ * 1.0, 0.95), 0.09 * K, *dk, n=4)
            limb(p(1.0, s_ * 1.0, 0.95), p(1.3, s_ * 1.1, 0.6), 0.05 * K, *gk, n=3)          # gilded claws
        for k in range(6):
            a = p(-0.9 + 0.36 * k, 0.3 if k % 2 else -0.3, 0.75)
            limb(a, a + UP * (0.4 + 0.1 * (k % 3)) * K + sd * (0.2 if k % 2 else -0.2) * K, 0.04 * K, *dk, n=3)
        limb(p(1.6, -0.5, 0.9), p(0.3, -0.25, 0.2), 0.03 * K, 'white', C['silver'], n=3)     # the broken lance
        # the horse, rearing
        hip, sh = p(-0.55, 0, 1.55), p(0.55, 0, 2.25)
        bc = (hip + sh) / 2
        pitch = -math.atan2((sh - hip).z, Vector(((sh - hip).x, (sh - hip).y)).length)
        blob(bc, (1.0 * K, 0.42 * K, 0.48 * K), *hk, yaw=yaw, pitch=pitch)
        limb(sh + UP * 0.1 * K, p(1.0, 0, 3.0), 0.2 * K, *hk)
        blob(p(1.25, 0, 3.0), (0.4 * K, 0.14 * K, 0.17 * K), *hk, yaw=yaw, pitch=0.7)
        limb(p(0.7, 0, 2.5), p(0.95, 0, 3.15), 0.07 * K, *gk, n=4)                           # the mane, gilded
        for s_ in (-1, 1):
            limb(sh + sd * s_ * 0.25 * K, p(1.2, s_ * 0.25, 2.0), 0.1 * K, *hk)              # forelegs, bent in the air
            limb(p(1.2, s_ * 0.25, 2.0), p(1.4, s_ * 0.25, 1.5), 0.075 * K, *hk)
            limb(hip + sd * s_ * 0.3 * K, p(-0.8, s_ * 0.3, 0.95), 0.12 * K, *hk)            # hind legs on the dragon
            limb(p(-0.8, s_ * 0.3, 0.95), p(-0.6, s_ * 0.32, 0.4), 0.085 * K, *hk)
        limb(hip - fw * 0.35 * K, p(-1.4, 0, 1.0), 0.09 * K, *hk)
        blob(bc + UP * 0.12 * K, (0.5 * K, 0.46 * K, 0.4 * K), *gk, yaw=yaw, pitch=pitch)    # the gilded trappings
        blob(sh + fw * 0.15 * K - UP * 0.05 * K, (0.2 * K, 0.36 * K, 0.34 * K), *gk, yaw=yaw)
        # the knight in gilded armour, upright, the sword raised over his head
        seat = bc + UP * 0.45 * K
        blob(seat + UP * 0.5 * K, (0.24 * K, 0.27 * K, 0.45 * K), *gk, yaw=yaw)
        blob(seat + UP * 1.1 * K, (0.17 * K, 0.17 * K, 0.19 * K), *gk)
        limb(seat + UP * 1.25 * K, seat + UP * 1.75 * K - fw * 0.3 * K, 0.06 * K, 'white', C['white'], n=4)   # the plume
        for s_ in (-1, 1):
            limb(seat + sd * s_ * 0.25 * K, seat + sd * s_ * 0.45 * K - UP * 0.75 * K + fw * 0.15 * K, 0.09 * K, *gk)
        hand = seat + UP * 1.65 * K + sd * 0.45 * K - fw * 0.15 * K
        limb(seat + UP * 0.85 * K + sd * 0.25 * K, hand, 0.075 * K, *gk)
        limb(hand, hand + UP * 1.1 * K - fw * 0.5 * K, 0.04 * K, 'white', C['silver'], n=4)
        limb(seat + UP * 0.8 * K - sd * 0.25 * K, seat + UP * 0.55 * K - sd * 0.3 * K + fw * 0.55 * K, 0.07 * K, *gk)
        light(u - 2.9, v - 1.6, 4.8, 150.0, size=0.5)
        light(u, v - 2.6, 5.2, 120.0, size=0.5)

    def painting(f):
        """Vädersolstavlan: the sky with the halo rings over the town, in a gilded frame on the wall."""
        u, v, hu = f['u'], f['v'], f['su'] / 2
        z0, z1 = f['z0'], f['z0'] + f['h']
        d = 1 if v < nave_c else -1                               # the room is to this side of the wall it hangs on
        vw = v - d * f['sv'] / 2 + d * 0.02
        box(u - hu - 0.12, u + hu + 0.12, min(vw, vw + d * 0.08), max(vw, vw + d * 0.08), z0 - 0.12, z1 + 0.12, 'metal', C['ebony'], skip=())
        vp = vw + d * 0.09
        zt = z0 + (z1 - z0) * 0.3
        Q([(u - hu, vp, zt), (u + hu, vp, zt), (u + hu, vp, z1), (u - hu, vp, z1)], 'white', C['sky'], (0, d, 0))
        Q([(u - hu, vp, z0), (u + hu, vp, z0), (u + hu, vp, zt), (u - hu, vp, zt)], 'white', C['town'], (0, d, 0))
        for (cu, cz, r, w) in ((0.0, 0.68, 0.48, 0.035), (0.1, 0.72, 0.3, 0.03), (-0.25, 0.6, 0.2, 0.025)):
            cx, cz2 = u + cu * hu, z0 + (z1 - z0) * cz
            for k in range(14):
                a0, a1 = 2 * math.pi * k / 14, 2 * math.pi * (k + 1) / 14
                Q([(cx + r * math.cos(a0), vp + d * 0.01, cz2 + r * math.sin(a0)), (cx + r * math.cos(a1), vp + d * 0.01, cz2 + r * math.sin(a1)),
                   (cx + (r - w) * math.cos(a1), vp + d * 0.01, cz2 + (r - w) * math.sin(a1)), (cx + (r - w) * math.cos(a0), vp + d * 0.01, cz2 + (r - w) * math.sin(a0))],
                  'white', C['halo'], (0, d, 0))
        light(u, v + d * 2.2, z1 + 0.6, 90.0, size=0.4)

    DRAW = {'kyrkbänken': pew, 'kungastolen': royal, 'predikstolen': pulpit, 'altaret': altar, 'altarringen': rail, 'ljusstaken': candlestick,
            'dopfunten': font, 'sankt-göran': goran, 'vädersolstavlan': painting,
            'predikstolstrappan': lambda f: None}
    for f in J['furniture']:
        DRAW[f['type']](f)
    # light on the choir
    light(J['choir_u'] + 5.0, nave_c, 7.5, 420.0)

    ob = mb.build(name, LS.export_mat, LS.SPEC)
    return ob, lights, dict(faces=len(mb.f), lamps=len(lights))
