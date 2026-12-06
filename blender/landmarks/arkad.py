"""The face of Centralbron's viaduct and of the underground station towards the street, as it stands along
Munkbroleden and Munkbrohamnen (docs/munkbroleden-slussen.md, second round 2026-12-05): a concrete deck slab that
juts out over the pavement with a railing on it, and under it a dark space closed by a grille of pale upright bars
on a low concrete plinth, with round concrete columns and here and there a panel of black tiles in front of the bars.

Read off Mapillary 2021-09-16 (cyklistbloggen, panoramas at the station's wall: the bars, the plinth, the black tile
panels, a round column, the slab's edge), 2021-06-04 (haxpett: the slab's dark underside at Munkbron) and Commons
2025-06-03 (HartOve, 'Gamla stan exit.jpg': the concrete ceiling and the black bar gates of the passage).
ESTIMATED from them: the bars' spacing (12 cm), the plinth's
height, the slab's thickness and overhang. GUESSED: which bay has a column and which a tile panel (the photos show
both, not their order along the whole wall).

Used by blender/landmarks/munkbro_slussen.py (the viaduct's open edges) and blender/landmarks/tunnelbanan.py (the
station's wall). Game frame in (x east, z south), absolute heights; the callers move the parts down afterwards.
"""
import numpy as np
from mathutils import Vector

from kit import K, face, box, cylinder
import junotappan as JU

BAR_GAP = 0.12       # m between the bars' centres (third round: as the photos; each bar is one face)
PLINTH = 0.3
BAR_W = 0.056
FACE = 0.06          # the dark face stands this far outside the outline: set in, the bake left it and the bars black
                     # on the Munkbrohamnen side (something of the bank stands in the outline's plane there)
SLAB = 0.55          # the deck slab's depth under the deck's level
KERB = 0.3           # and its upstand over it
OUT = 0.9            # how far the slab juts out beyond the bars
RAIL = 0.85
BARS = (0.62, 0.61, 0.56)        # the grille: pale grey-beige paint, weathered
DARK = (0.20, 0.20, 0.19)        # the face behind the bars: dark concrete, not black
TILE = (0.025, 0.025, 0.028)     # the black tile panels (the sky's light made a bluer black read as blue)


def _v(p, z):
    return Vector((p[0], -p[1], z))


def arcade(bet, dark, bars, a, b, nrm, ga, gb, za, zb, k, rail=True):
    """One bay from game a to b along the outline, nrm its outward unit normal, the ground ga, gb and the deck's level
    za, zb at the ends, k the bay's running number. bet, dark, bars: the mesh builders of a concrete part, a part
    whose tint is DARK and trim TILE, and a part whose tint is BARS."""
    a, b, n = np.array(a, float), np.array(b, float), np.array(nrm, float)
    L = float(np.linalg.norm(b - a))
    if L < 0.05:
        return
    d = (b - a) / L
    lo_a, lo_b = ga + PLINTH, gb + PLINTH
    hi_a, hi_b = za - SLAB, zb - SLAB
    # the deck slab: its face, its top with the kerb, its underside
    oa, ob = a + n * OUT, b + n * OUT
    ia, ib = a - n * 0.6, b - n * 0.6
    nn = Vector((n[0], -n[1], 0))
    face(bet, [_v(oa, hi_a), _v(ob, hi_b), _v(ob, zb + KERB), _v(oa, za + KERB)], K['plaster'], nn)
    face(bet, [_v(oa, za + KERB), _v(ob, zb + KERB), _v(ib, zb + KERB), _v(ia, za + KERB)], K['plaster'], Vector((0, 0, 1)))
    face(bet, [_v(oa, hi_a), _v(ob, hi_b), _v(ib, hi_b), _v(ia, hi_a)], K['plinth'], Vector((0, 0, -1)))
    if rail:
        ra, rb = a + n * (OUT - 0.12), b + n * (OUT - 0.12)
        JU.slab(bars, ra, rb, 0.05, za + KERB + RAIL - 0.05, za + KERB + RAIL, zb + KERB + RAIL - 0.05, zb + KERB + RAIL, K['plaster'], caps=(False, False))
        JU.slab(bars, ra, rb, 0.03, za + KERB + RAIL * 0.5, za + KERB + RAIL * 0.5 + 0.03, zb + KERB + RAIL * 0.5, zb + KERB + RAIL * 0.5 + 0.03, K['plaster'],
                caps=(False, False))
        box(bars, JU.pl(ra), JU.pl(d), None, 0.03, 0.03, za + KERB, za + KERB + RAIL, K['plaster'], False, False)
    if min(hi_a - lo_a, hi_b - lo_b) < 0.9:      # too low for a grille: the plain concrete wall
        JU.slab(bet, a - n * 0.2, b - n * 0.2, 0.4, ga - 0.4, hi_a, gb - 0.4, hi_b, K['plaster'], top=False)
        return
    # the dark space behind, the plinth
    JU.slab(dark, a + n * FACE, b + n * FACE, 0.1, ga - 0.4, hi_a, gb - 0.4, hi_b, K['plaster'], caps=(False, False), top=False)
    JU.slab(bet, a + n * (FACE + 0.1), b + n * (FACE + 0.1), 0.3, ga - 0.4, lo_a, gb - 0.4, lo_b, K['plinth'])
    # the grille: upright bars, a rail near the foot and one near the top
    f = a + n * (FACE + 0.1)
    m = max(1, int(round(L / BAR_GAP)))
    for i in range(m):
        t = (i + 0.5) / m
        q = f + d * L * t
        z0, z1 = lo_a + (lo_b - lo_a) * t, hi_a + (hi_b - hi_a) * t
        # one face a bar, turned outwards: the bars' sides baked black between their neighbours and read as black bars
        p0, p1 = q - d * BAR_W / 2, q + d * BAR_W / 2
        face(bars, [_v(p0, z0 - 0.02), _v(p1, z0 - 0.02), _v(p1, z1), _v(p0, z1)], K['plaster'], nn)
    for up_a, up_b in ((lo_a + 0.3, lo_b + 0.3), (hi_a - 0.35, hi_b - 0.35)):
        JU.slab(bars, f, f + d * L, 0.03, up_a, up_a + 0.06, up_b, up_b + 0.06, K['plaster'], caps=(False, False))
    # a black tile panel in front of the bars in every fourth bay, a round column at every second joint
    if k % 4 == 1 and min(hi_a - lo_a, hi_b - lo_b) > 2.6 and L > 2.5:
        w = min(2.2, L - 1.0) / 2
        mid = (a + b) / 2 + n * (FACE + 0.13)
        JU.slab(dark, mid - d * w, mid + d * w, 0.08, (lo_a + lo_b) / 2, (lo_a + lo_b) / 2 + 2.2, (lo_a + lo_b) / 2, (lo_a + lo_b) / 2 + 2.2, K['trim'])
    if k % 2 == 0:
        cylinder(bet, JU.pl(a + n * (FACE + 0.42)), 0.27, ga - 0.3, hi_a, K['trim'], n=10, top=False)
