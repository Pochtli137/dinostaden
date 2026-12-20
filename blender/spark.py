"""Dinostaden: the kick scooter that stands by Mormor's house on the farm on Skeppsholmen
(web/src/spark.js, docs/fordon.md). A mechanical one: a low deck to stand on, two small wheels, a
steering column with a T bar and grips. No saddle, no pedals, no chain, no motor.

Built from nothing with the bicycle's Part class and helpers (blender/cykel.py) and the
motorcycle's make() (blender/fordon.py), in the same three materials with vertex colours
(CykelLack: the paint, white in the file and tinted by the game; CykelMjuk; CykelMetall).

Run:  blender -b -P blender/spark.py               (from the repo's root; web/scripts/slot.sh round it)
Out:  web/public/assets/spark.glb, blender/cache/spark/spark_preview*.png

The frame is the bicycle's: y up, z forward, +x to her LEFT in the file (the measures here are
written with +x to the right and mirrored on the way out), the ground at y = 0, the origin on the
ground midway between the axles.

  Spark > Frame                       the deck, the neck up to the head tube, the rear stays, the brake guard
        > Stand                       the kickstand, shown while it is parked
        > WheelR                      turns round x
        > Steer > WheelF              the fork and the outer column: turns round the line Steer -> SteerTop
                > Stem                the inner column with the T bar, the grips and the bell: slides
                                      along the column to her height (StemAxis)
                  > P_grip_l, P_grip_r, P_gripx_l, P_gripx_r
        > SteerTop, StemAxis
        > P_foot_f, P_foot_b          where her two feet stand on the deck (the front one, the one behind)
"""
import bpy, math, os, sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import cykel as K   # noqa: E402
import fordon as F  # noqa: E402  (its make() and helpers; its own models are made only as a script)

Part, bez, arc, empty = K.Part, K.bez, K.arc, K.empty
disc, guard = F.disc, F.guard
F.CACHE = os.path.join(HERE, 'cache', 'spark')
os.makedirs(F.CACHE, exist_ok=True)
V = lambda x, y, z: Vector((x, y, z))
rad = math.radians

# ------------------------------------------------------------------ measures (metres; x to her right, y up, z forward)
WR, TR = 0.10, 0.021                 # the wheel's radius to the tread, the tyre's
AX_R, AX_F = V(0, WR, -0.40), V(0, WR, 0.43)
DECK_Y = 0.095                       # the deck's top
DECK_Z0, DECK_Z1 = -0.26, 0.24
DECK_W = 0.125
HEAD_A = rad(81)
HD = V(0, math.sin(HEAD_A), -math.cos(HEAD_A))      # up the column
HEAD_B, HEAD_T = AX_F + HD * 0.265, AX_F + HD * 0.41
COL_T = AX_F + HD * 0.60             # the outer column's top (the clamp)
BAR = AX_F + HD * 0.86               # the T bar's middle at the middle setting
GRIP_X = 0.205
SWEEP = rad(6)
FOOT_F, FOOT_B = V(-0.015, DECK_Y, 0.075), V(0.025, DECK_Y, -0.175)   # her ankles: the left foot ahead, the right one behind it

WHITE = (1.0, 1.0, 1.0)
TYRE = (0.035, 0.035, 0.038)
TYRE2 = (0.075, 0.075, 0.08)
RUBBER = (0.06, 0.06, 0.065)
TAPE = (0.085, 0.085, 0.09)          # the grip tape on the deck
TAPE2 = (0.16, 0.16, 0.165)
STEEL = (0.80, 0.81, 0.82)
DARK_STEEL = (0.24, 0.25, 0.27)
CREAM = (0.86, 0.82, 0.70)
RED = (0.75, 0.05, 0.04)


def grip_axis(s):
    return V(s * math.cos(SWEEP), 0, -math.sin(SWEEP))


def wheel(name, c):
    w = Part(name, c)
    ring = lambda r: arc(c, r, 0, 2 * math.pi, 28)[:-1]

    def tyre_col(i, a):
        return TYRE if abs(math.cos(a)) > 0.45 else TYRE2
    w.tube(ring(WR - TR), TR, 'CykelMjuk', TYRE, n=8, closed=True, cols=tyre_col, up=V(1, 0, 0), squash=(0.95, 1.0))
    # the core: a cream disc with five bars, so the turning shows
    disc(w, c, WR - 2 * TR + 0.006, 0.022, 'CykelMjuk', CREAM, n=20)
    disc(w, c, 0.021, 0.052, 'CykelMetall', STEEL, n=10)
    for i in range(5):
        a = 2 * math.pi * i / 5
        d = V(0, math.cos(a), math.sin(a))
        for s in (-1, 1):
            w.tube([c + d * 0.018 + V(s * 0.0125, 0, 0), c + d * (WR - 2 * TR)  + V(s * 0.0125, 0, 0)], 0.0065, 'CykelLack', WHITE, n=4, caps=False, squash=(0.4, 1.0))
    return w


def parts():
    P = {}
    # ---------------------------------------------------------------- the frame: deck, neck, rear stays
    fr = Part('Frame')
    hw = DECK_W / 2
    # the deck: a painted plate with rounded ends, the grip tape on top
    def deck_ring(y, inset):
        pts = []
        n = 6
        for i in range(n + 1):       # the tail's round end, from the right side round to the left
            a = math.pi * i / n
            pts.append(V(math.cos(a) * (hw - inset), y, DECK_Z0 + hw - math.sin(a) * (hw - inset)))
        for i in range(n + 1):       # the nose's
            a = math.pi * i / n
            pts.append(V(-math.cos(a) * (hw - inset), y, DECK_Z1 - hw + math.sin(a) * (hw - inset)))
        return pts
    top, bot = deck_ring(DECK_Y - 0.002, 0), deck_ring(DECK_Y - 0.024, 0.006)
    n = len(top)
    fr.add(top + bot, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], 'CykelLack', WHITE, True)
    fr.add(bot, [tuple(range(n))], 'CykelLack', WHITE, False)
    tape = deck_ring(DECK_Y, 0.009)
    fr.add(top + tape, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], 'CykelLack', WHITE, False)
    fr.add(tape, [tuple(range(n))], 'CykelMjuk', TAPE, False)
    for z in (-0.18, -0.09, 0.0, 0.09, 0.17):      # ribs across the tape
        fr.box(V(0, DECK_Y + 0.0015, z), DECK_W - 0.03, 0.003, 0.012, 'CykelMjuk', TAPE2)
    # two rails under the deck, from the tail to the neck
    for s in (-1, 1):
        fr.tube([V(s * 0.03, DECK_Y - 0.032, DECK_Z0 + 0.02), V(s * 0.03, DECK_Y - 0.032, DECK_Z1 - 0.03)], 0.0095, 'CykelLack', WHITE, n=6)
    # the neck: from under the deck's nose in a curve up to the head tube
    neck = bez(V(0, DECK_Y - 0.028, DECK_Z1 - 0.07), V(0, DECK_Y - 0.02, HEAD_B.z - 0.05), HEAD_B + HD * 0.07 - V(0, 0, 0.012), 9)
    fr.tube(neck, [0.021] * 4 + [0.019] * 6, 'CykelLack', WHITE, n=10)
    fr.tube(bez(V(0, DECK_Y - 0.004, DECK_Z1 - 0.03), V(0, 0.19, HEAD_B.z - 0.11), HEAD_B + HD * 0.03 - V(0, 0, 0.012), 6), 0.011, 'CykelLack', WHITE, n=6)   # the gusset under it
    fr.tube([HEAD_B - HD * 0.008, HEAD_T + HD * 0.008], 0.023, 'CykelLack', WHITE, n=12)        # the head tube
    for p in (HEAD_B - HD * 0.012, HEAD_T + HD * 0.012):                                          # its bearings' cups
        fr.tube([p - HD * 0.005, p + HD * 0.005], 0.026, 'CykelMetall', STEEL, n=12)
    # the rear stays to the axle, and the axle's nuts
    for s in (-1, 1):
        fr.tube([V(s * 0.03, DECK_Y - 0.03, DECK_Z0 + 0.05), V(s * 0.034, AX_R.y + 0.005, AX_R.z + 0.05), V(s * 0.034, AX_R.y, AX_R.z)], 0.0095, 'CykelLack', WHITE, n=6)
        fr.tube([V(s * 0.03, AX_R.y, AX_R.z), V(s * 0.047, AX_R.y, AX_R.z)], 0.012, 'CykelMetall', STEEL, n=8)
    # the guard over the rear wheel: she steps on it to brake
    guard(fr, AX_R, WR + 0.014, rad(-58), rad(62), 0.052, 'CykelLack', WHITE, n=10, thick=0.2)
    fr.tube([V(0, DECK_Y - 0.008, DECK_Z0 + 0.012), AX_R + V(0, (WR + 0.014) * math.cos(rad(62)), (WR + 0.014) * math.sin(rad(62)))], 0.008, 'CykelMetall', DARK_STEEL, n=5)
    fr.tube([AX_R + V(0, 0.012, -WR - 0.018), AX_R + V(0, -0.022, -WR - 0.02)], 0.014, 'CykelMjuk', RED, n=8, squash=(1, 0.45))       # the reflector
    P['Frame'] = fr

    # ---------------------------------------------------------------- the kickstand (down, parked), on her left
    st = Part('Stand')
    a, b = V(-0.045, DECK_Y - 0.03, -0.05), V(-0.155, 0.01, -0.10)
    st.tube([a, b], 0.006, 'CykelMetall', DARK_STEEL, n=6)
    st.tube([b, b + V(-0.022, -0.004, 0)], 0.0075, 'CykelMjuk', RUBBER, n=6)
    P['Stand'] = st

    # ---------------------------------------------------------------- the wheels
    P['WheelR'] = wheel('WheelR', AX_R)
    P['WheelF'] = wheel('WheelF', AX_F)

    # ---------------------------------------------------------------- what turns: the fork and the outer column
    sr = Part('Steer', HEAD_B)
    crown = AX_F + HD * 0.235
    sr.tube([crown, COL_T], 0.0165, 'CykelLack', WHITE, n=10)
    sr.tube([crown + V(-0.045, 0, 0), crown + V(0.045, 0, 0)], 0.015, 'CykelLack', WHITE, n=8)
    for s in (-1, 1):
        x = s * 0.04
        sr.tube([crown + V(x, 0, 0), AX_F + HD * 0.10 + V(x, 0, 0.004), V(x, AX_F.y, AX_F.z)], [0.011, 0.010, 0.009], 'CykelLack', WHITE, n=7)
        sr.tube([V(x - s * 0.006, AX_F.y, AX_F.z), V(x + s * 0.011, AX_F.y, AX_F.z)], 0.012, 'CykelMetall', STEEL, n=8)
    guard(sr, AX_F, WR + 0.014, rad(-60), rad(48), 0.05, 'CykelLack', WHITE, n=9, thick=0.2)
    # the clamp at the column's top, with its lever
    sr.tube([COL_T - HD * 0.022, COL_T + HD * 0.004], 0.0215, 'CykelMetall', STEEL, n=12)
    sr.tube([COL_T - HD * 0.01 + V(0.02, 0, 0), COL_T - HD * 0.05 + V(0.034, 0, -0.006)], 0.0055, 'CykelMetall', DARK_STEEL, n=5)
    P['Steer'] = sr

    # ---------------------------------------------------------------- the inner column and the T bar (slides to her height)
    sm = Part('Stem', BAR)
    sm.tube([COL_T - HD * 0.16, BAR], 0.0125, 'CykelMetall', STEEL, n=10)
    sm.tube([BAR - HD * 0.02, BAR + HD * 0.014], 0.0175, 'CykelMetall', STEEL, n=10)
    for s in (-1, 1):
        g = BAR + grip_axis(s) * GRIP_X
        ax = grip_axis(s)
        sm.tube([BAR, g - ax * 0.062], 0.0115, 'CykelMetall', STEEL, n=8)
        sm.tube([g - ax * 0.062, g + ax * 0.062], 0.0165, 'CykelMjuk', RUBBER, n=10)
        sm.tube([g + ax * 0.060, g + ax * 0.069], 0.020, 'CykelMjuk', TAPE2, n=10)
        sm.tube([g - ax * 0.069, g - ax * 0.060], 0.019, 'CykelMjuk', TAPE2, n=10)
    # the bell on the left bar
    bell = BAR + grip_axis(-1) * (GRIP_X - 0.105) + V(0, 0.016, 0.02)
    sm.ellipsoid(bell, 0.025, 0.019, 0.025, 'CykelMetall', (0.90, 0.90, 0.92), nu=12, nv=6)
    sm.tube([bell - V(0, 0.021, 0), bell - V(0, 0.004, 0)], 0.011, 'CykelMetall', DARK_STEEL, n=6)
    P['Stem'] = sm

    tree = {'Frame': None, 'Stand': None, 'WheelR': None, 'Steer': None, 'WheelF': 'Steer', 'Stem': 'Steer'}

    def points(obs, root):
        empty('SteerTop', HEAD_T, root)
        empty('StemAxis', BAR + HD * 0.2, root)
        empty('P_foot_f', FOOT_F, root)
        empty('P_foot_b', FOOT_B, root)
        for s, nm in ((-1, 'l'), (1, 'r')):
            g = BAR + grip_axis(s) * GRIP_X
            empty('P_grip_' + nm, g, obs['Stem'])
            empty('P_gripx_' + nm, g + grip_axis(s) * 0.1, obs['Stem'])
    return P, tree, points


if __name__ == '__main__':
    F.make('Spark', 'spark', parts, (0.82, 0.20, 0.03, 1),
           (('', (2.9, 0.0, 0.6), (0, 0, 0.5)), ('_fram', (1.7, -2.1, 1.1), (0, -0.03, 0.5)), ('_bak', (-1.5, 2.1, 1.2), (0, 0, 0.5)), ('_ovan', (0.4, -0.15, 2.6), (0, 0, 0.4))))
