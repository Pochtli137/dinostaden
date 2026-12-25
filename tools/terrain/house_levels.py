"""Each house's level on the hills, with its footprint, for the game (web/src/houselevels.js, terrain.js).

    python3 -I tools/terrain/house_levels.py            # Gamla stan: read the levels out of terrain.bin as it is
    python3 -I tools/terrain/house_levels.py --tilt     # first tilt the houses that stand between streets at
                                                        # different heights (rewrites terrain.bin's house channel)
    python3 -I tools/terrain/house_levels.py --untilt   # first put the house channel back as build_terrain.py wrote it
    DINO_REGION=skeppsholmen python3 -I tools/terrain/house_levels.py

Why: terrain.bin's house channel holds one level per house and the game reads it bilinearly from 1 m cells, so within
a metre or so of a party wall the read is a blend of the two houses' levels. Where the neighbours stand at different
levels (the island's streets climb) the facade's last metres, its windows, string courses, signs and flower
boxes were sheared (Kim 2026-12-14, the corner Skomakargatan / Stortorget: a 1.6 m step). The game now gives every
city vertex near such a step the level of the house it belongs to, found by footprint.

Run after tools/terrain/build_terrain.py (and after anything that rewrites terrain.bin), with --tilt where the area
is tilted (terrain.json "tilted"): the builder gives every house one level again. The levels are derived from
terrain.bin itself, with the same rasterisation as build_terrain.py, so the two cannot disagree.

--tilt (2026-12-22). build_terrain.py gives a house one level, the median of the street round it. A house between
a high street and a low one (the blocks from Österlånggatan up to Baggensgatan: 9 m in 23 m) then has the high
street far over its level or the low one far under it: on the one side the ground floor is squeezed to nothing and
folded down under the street (the upper floors start at the paving, doors and signs lie under it), on the other it
is drawn out to several times its height with the signs a storey or two up. Such a house gets a tilted level
instead, yc + gx (x - cx) + gz (z - cz), fitted to the ground at the foot of its street facades, so every facade
stands on its own street. The price: the house is sheared as a whole, its roof leans with the plane, and a facade
along the slope has its window rows parallel to the plane instead of level. So the plane leans only ACROSS the
house, from the one street to the other, and is level along the streets (the houses' main direction, the
facades' own): a facade one can stand in front of keeps level windows, and a plinth that grows down the hill, as
real houses have. Three rules follow from that (seen in pictures 2026-12-22: a facade leaning 20 % along
Storkyrkobrinken looks wrong at once, where the same house on one level did not):
  - a facade counts as facing a street only where the player can stand in front of it (the nav's largest
    connected ground, city.json nav): an enclosed yard says nothing, neither about how far off the house is nor
    about its plane (the ground model inside a block is interpolated);
  - a house with a street on one side only, or along a sloping street, keeps its one level;
  - a house where some street facade of LEAN_LEN m or more would still lean more than LEAN_MAX (a corner house
    by a lane up the hill) keeps its one level.
A house whose one level is within TILT_OVER of the street all round keeps it; TILT_MAX leaves out the houses whose
plane would be steeper. TILT_FREE=1 gives the first rule tried: every open front counts and the plane is free.
The file's scale and its ground channel are not touched, and the cells the tilt changes are kept as they were in
terrain_level.bin, so the game can show the island before the tilt on the same files (?lutning=0) and --tilt can
be run again from the builder's levels.

In:  web/public/assets/city/terrain.json, terrain.bin; blender/cache/city_plan.json (footprints as built)
Out: web/public/assets/city/terrain_houses.json
       { houses: [{ id, y, p: [x0, z0, x1, z1, ...] }] }            game frame (x east, z south), metres, cm precision
       y is the house's one level (the builder's). A tilted house also has t: [yc, gx, gz] and c: [cx, cz]: its
       level at (x, z) is yc + gx (x - cx) + gz (z - cz).
     A house whose cells hold neither one level nor one plane (the station's roof, a carved yard) is left out: the
     game keeps the texture there.
     With --tilt also terrain.bin (the house channel inside the tilted houses and in the 4 m round them where the
     builder fades their level to the ground), terrain_level.bin (those cells' indices, Uint32, and then their
     values before the tilt, Uint16; houselevels.js untilt) and terrain.json's "tilted" (how many, the rule's
     numbers, the undo file's name).
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CITY = os.path.join(ROOT, 'web/public/assets/city')
PLAN = os.path.join(ROOT, 'blender/cache/city_plan.json')
if os.environ.get('DINO_REGION'):
    CITY = os.path.join(ROOT, 'web/public/assets/regions', os.environ['DINO_REGION'])
    PLAN = os.path.join(ROOT, 'blender/cache/regions', os.environ['DINO_REGION'], 'city_plan.json')
UNDO = 'terrain_level.bin'
TOL = 0.02          # m: a house's cells hold one level (or one plane) within this
TILT_OVER = float(os.environ.get('TILT_OVER', 1.2))   # m: a house keeps its one level while the street at the foot of every facade is within this of it
TILT_MAX = float(os.environ.get('TILT_MAX', 1e9))     # m per m: a house whose plane would be steeper keeps its one level
STREET_OUT = 1.2    # m: a facade faces a street where the point this far out from it is open ground ...
STREET_FREE = 0.9   # m: ... with no house this near (a gap narrower than that is not a street)
ONE_SIDED = 2.0     # m: street facades that lie within this of one line say nothing about the tilt across it
MIN_CELLS = 12      # a house smaller than this many cells keeps its one level (its plane could not be read back)
LEAN_MAX = float(os.environ.get('LEAN_MAX', 0.05))    # m per m: the most a street facade may lean along its length
LEAN_LEN = float(os.environ.get('LEAN_LEN', 4))       # m of street facade leaning more than that keep the house level
WALK_NEAR = 0.5     # m: the street point counts as ground one can stand on when the nav is walkable this near it
MIN_FALL = 0.3      # m: a plane that falls less than this over the house is no tilt: the house keeps its one level
TILT_FREE = os.environ.get('TILT_FREE') == '1'        # the first rule: every open front, a free plane


class Terrain:
    def __init__(self):
        self.meta = tm = json.load(open(os.path.join(CITY, 'terrain.json')))
        self.w, self.h, self.x0, self.z0, self.cell = tm['w'], tm['h'], tm['x0'], tm['z0'], tm['cell']
        raw = np.frombuffer(open(os.path.join(CITY, 'terrain.bin'), 'rb').read(), dtype='<u2').reshape(self.h, self.w, 2)
        self.raw = raw.copy()
        # the house channel as the builder wrote it: the file's, with the cells a tilt changed put back
        self.raw0 = raw.copy()
        undo = tm.get('tilted', {}).get('undo')
        if undo and os.path.exists(os.path.join(CITY, undo)):
            b = open(os.path.join(CITY, undo), 'rb').read()
            n = len(b) // 6
            idx = np.frombuffer(b[:4 * n], dtype='<u4')
            self.raw0[..., 1].reshape(-1)[idx] = np.frombuffer(b[4 * n:6 * n], dtype='<u2')
        self.base = raw[..., 0] * tm['scale'] + tm['offset']
        self.top = self.raw[..., 1] * tm['scale'] + tm['offset']
        self.top0 = self.raw0[..., 1] * tm['scale'] + tm['offset']
        self.hi = 65535 * tm['scale'] + tm['offset']     # the highest value the file can hold
        plan = json.load(open(PLAN))
        self.ids = list(plan['footprints'].keys())
        self.polys = []
        for i in self.ids:
            p = [(px, -py) for px, py in plan['footprints'][i]]
            if len(p) > 1 and p[0] == p[-1]:
                p = p[:-1]
            self.polys.append(np.array(p, float).reshape(-1, 2))
        # build_terrain.py's raster(): later footprints paint over earlier ones
        im = Image.new('I', (self.w, self.h), 0)
        d = ImageDraw.Draw(im)
        for k, poly in enumerate(self.polys):
            if len(poly) >= 3:
                d.polygon([((px - self.x0) / self.cell, (pz - self.z0) / self.cell) for px, pz in poly], fill=k + 1)
        self.lab = np.asarray(im)
        # the cells' centres
        self.X = self.x0 + (np.arange(self.w) + 0.5) * self.cell
        self.Z = self.z0 + (np.arange(self.h) + 0.5) * self.cell

    def bil(self, F, x, z):
        """F read as the game reads it (bilinear between the cells' centres, clamped at the edge)."""
        fx = (np.asarray(x, float) - self.x0) / self.cell - 0.5
        fz = (np.asarray(z, float) - self.z0) / self.cell - 0.5
        i = np.floor(fx).astype(int)
        j = np.floor(fz).astype(int)
        a, b = fx - i, fz - j
        i0, i1 = np.clip(i, 0, self.w - 1), np.clip(i + 1, 0, self.w - 1)
        j0, j1 = np.clip(j, 0, self.h - 1), np.clip(j + 1, 0, self.h - 1)
        return (F[j0, i0] * (1 - a) + F[j0, i1] * a) * (1 - b) + (F[j1, i0] * (1 - a) + F[j1, i1] * a) * b

    def centre(self, k):
        """The point a tilted house's level is given at: the middle of its outline's box, on the centimetre."""
        p = self.polys[k]
        return round(float(p[:, 0].min() + p[:, 0].max()) / 2, 2), round(float(p[:, 1].min() + p[:, 1].max()) / 2, 2)

    def one(self, k):
        """House k's one level, as the builder's house channel holds it: (y, None), or (None, why)."""
        v = self.top0[self.lab == k + 1]
        if len(v) == 0:
            return None, 'no cells'
        if float(v.max() - v.min()) <= TOL:
            return round(float(np.median(v)), 3), None
        return None, 'cells from %.2f to %.2f m' % (v.min(), v.max())

    def plane(self, k):
        """House k's plane as its cells hold it now: (yc, gx, gz) at centre(k), or None (one level, or neither)."""
        m = self.lab == k + 1
        v = self.top[m]
        if len(v) < 3 or float(v.max() - v.min()) <= TOL:
            return None
        jj, ii = np.nonzero(m)
        cx, cz = self.centre(k)
        A = np.c_[np.ones(len(v)), self.X[ii] - cx, self.Z[jj] - cz]
        if np.linalg.matrix_rank(A) < 3:
            return None
        co = np.linalg.lstsq(A, v, rcond=None)[0]
        if float(np.abs(A @ co - v).max()) > TOL:
            return None
        return round(float(co[0]), 3), round(float(co[1]), 5), round(float(co[2]), 5)


def seg_dist(P, A, B):
    """Distances from the points P (n, 2) to the segments A[i] B[i] (m, 2): (n, m)."""
    d = B - A
    L = np.maximum((d * d).sum(1), 1e-12)
    t = np.clip(((P[:, None, :] - A[None]) * d[None]).sum(2) / L[None], 0, 1)
    e = P[:, None, :] - A[None] - d[None] * t[..., None]
    return np.sqrt((e * e).sum(2))


def in_poly(P, poly):
    """Which of the points P (n, 2) lie in the polygon (even-odd, as houselevels.js _in)."""
    x, z = P[:, 0][:, None], P[:, 1][:, None]
    a, b = poly, np.roll(poly, 1, axis=0)
    cross = (a[None, :, 1] > z) != (b[None, :, 1] > z)
    with np.errstate(divide='ignore', invalid='ignore'):
        xi = (b[None, :, 0] - a[None, :, 0]) * (z - a[None, :, 1]) / (b[None, :, 1] - a[None, :, 1]) + a[None, :, 0]
    return (np.sum(cross & (x < xi), axis=1) % 2) == 1


def walk_ground():
    """Where the player can stand: (mask, x0, z0, cell) from the area's nav (city.json nav, the hero's bit), its
    largest connected ground grown WALK_NEAR, or None where the area has no nav."""
    cj = os.path.join(CITY, 'city.json')
    if not os.path.exists(cj):
        return None
    nav = json.load(open(cj)).get('nav')
    if not nav or not os.path.exists(os.path.join(CITY, nav['png'])):
        return None
    a = (np.asarray(Image.open(os.path.join(CITY, nav['png']))) & nav['bits']['hero']) > 0
    lab, _ = ndimage.label(a, structure=np.ones((3, 3)))
    size = np.bincount(lab.ravel())
    size[0] = 0
    m = ndimage.binary_dilation(lab == size.argmax(), iterations=int(round(WALK_NEAR / nav['cell'])))
    return m, nav['origin'][0], nav['origin'][1], nav['cell']


def street_feet(T, k, boxes, walk=None):
    """Where house k's facades face a street: (the points on its outline, 1 m apart, the points STREET_OUT out,
    the facade's direction at each). With `walk` only where the player can stand at the point out."""
    p = T.polys[k]
    a, b = np.roll(p, 1, axis=0), p
    feet, outs, tang = [], [], []
    for A, B in zip(a, b):
        d = B - A
        L = float(np.hypot(*d))
        if L < 0.5:
            continue
        t = np.arange(0.5, L, 1.0)
        on = A[None] + d[None] * (t[:, None] / L)
        n = np.array([d[1], -d[0]]) / L
        for sgn in (1, -1):
            feet.append(on)
            outs.append(on + sgn * STREET_OUT * n[None])
            tang.append(np.repeat((d / L)[None], len(on), axis=0))
    if not feet:
        return np.zeros((0, 2)), np.zeros((0, 2)), np.zeros((0, 2))
    feet, outs, tang = np.concatenate(feet), np.concatenate(outs), np.concatenate(tang)
    keep = np.ones(len(outs), bool)
    x0, z0, x1, z1 = outs[:, 0].min() - 1, outs[:, 1].min() - 1, outs[:, 0].max() + 1, outs[:, 1].max() + 1
    for q, (bx0, bz0, bx1, bz1) in enumerate(boxes):
        if bx1 < x0 or bx0 > x1 or bz1 < z0 or bz0 > z1 or len(T.polys[q]) < 3:
            continue
        P = T.polys[q]
        keep &= ~in_poly(outs, P)
        keep &= seg_dist(outs, np.roll(P, 1, axis=0), P).min(1) >= STREET_FREE
    if walk is not None:
        m, wx0, wz0, wc = walk
        j = np.clip(((outs[:, 0] - wx0) / wc).astype(int), 0, m.shape[1] - 1)
        i = np.clip(((outs[:, 1] - wz0) / wc).astype(int), 0, m.shape[0] - 1)
        keep &= m[i, j]
    return feet[keep], outs[keep], tang[keep]


def fit_across(feet, g, tang):
    """The plane through the ground g at the facade feet that is level along the streets: it leans only across
    the facades' main direction. (y at the feet's middle, gx, gz, middle, worst miss, metres of street facade
    that lean more than LEAN_MAX along their length). A house with its streets on one line gets no lean."""
    c = feet.mean(0)
    d = feet - c
    # the facades' main direction (a direction has no sign: the larger axis of the tangents' spread)
    w, v = np.linalg.eigh(tang.T @ tang)
    along = v[:, 1]
    across = np.array([along[1], -along[0]])
    u = d @ across
    s = 0.0
    if float(u.max() - u.min()) >= ONE_SIDED:
        den = float(((u - u.mean()) ** 2).sum())
        s = float(((u - u.mean()) * (g - g.mean())).sum() / den) if den > 1e-9 else 0.0
    gx, gz = s * across[0], s * across[1]
    y = float(g.mean() - s * u.mean())
    r = g - (y + d[:, 0] * gx + d[:, 1] * gz)
    y += float(r.max() + r.min()) / 2
    lean = np.abs(tang @ np.array([gx, gz]))
    return y, gx, gz, c, float(r.max() - r.min()) / 2, float((lean > LEAN_MAX).sum())


def fit(feet, g):
    """The plane through the ground g at the facade feet: (y at the feet's middle, gx, gz, middle, worst miss).
    Least squares, then moved so that the worst miss over and under are equal. Feet along one line only (a house
    with a street on one side) tilt it along that line and not across."""
    c = feet.mean(0)
    d = feet - c
    # the feet's spread: its two axes
    _, s, vt = np.linalg.svd(d, full_matrices=False)
    across = float(np.abs(d @ vt[1]).max()) if len(s) > 1 else 0.0
    if across < ONE_SIDED:
        u = d @ vt[0]
        den = float((u * u).sum())
        gu = float((u * (g - g.mean())).sum() / den) if den > 1e-9 else 0.0
        gx, gz = gu * vt[0][0], gu * vt[0][1]
        y = float(g.mean())
    else:
        A = np.c_[np.ones(len(d)), d]
        y, gx, gz = (float(v) for v in np.linalg.lstsq(A, g, rcond=None)[0])
    r = g - (y + d[:, 0] * gx + d[:, 1] * gz)
    y += float(r.max() + r.min()) / 2
    return y, gx, gz, c, float(r.max() - r.min()) / 2


def tilt(T):
    """Give the houses between streets at different heights a tilted level, from the builder's levels (T.top0):
    T.top and T.raw are rewritten. Returns what was done, what was kept on one level and why, and the undo."""
    n = len(T.ids)
    boxes = [(p[:, 0].min(), p[:, 1].min(), p[:, 0].max(), p[:, 1].max()) if len(p) else (0, 0, -1, -1) for p in T.polys]
    inside = T.lab > 0
    dist, (iy, ix) = ndimage.distance_transform_edt(~inside, return_indices=True)
    dist = dist * T.cell
    near = T.lab[iy, ix]                       # per cell the nearest house (its own inside it), as the builder
    t = np.clip((dist - 2.0) / 2.0, 0, 1)
    wgt = 1 - t * t * (3 - 2 * t)              # the builder's fade of a house's level into the ground: 1 to 2 m, 0 from 4 m
    XX, ZZ = np.meshgrid(T.X, T.Z)
    done, kept = [], []
    new = T.top0.copy()
    # a house with a room on a level floor of its own (city.json interiors[].flat: Storkyrkan, terrain.js
    # setFlatZone) keeps its one level: the room and its doorway are built against it
    walk = None if TILT_FREE else walk_ground()
    level_rooms = set()
    cj = os.path.join(CITY, 'city.json')
    if os.path.exists(cj):
        level_rooms = {str(it.get('house')) for it in json.load(open(cj)).get('interiors', []) if it.get('flat')}
    for k in range(n):
        y, why = T.one(k)
        if y is None:
            continue                            # no one level to start from (left out)
        feet, outs, tang = street_feet(T, k, boxes, walk)
        if len(feet) < 3:
            continue
        ground = T.bil(T.base, feet[:, 0], feet[:, 1])
        worst = float(np.abs(ground - y).max())
        if worst <= TILT_OVER:
            continue
        if str(T.ids[k]) in level_rooms:
            kept.append((T.ids[k], round(worst, 2), 'it has a room on a level floor of its own'))
            continue
        cells = T.lab == k + 1
        if int(cells.sum()) < MIN_CELLS:
            kept.append((T.ids[k], round(worst, 2), 'too small (%d cells)' % int(cells.sum())))
            continue
        if TILT_FREE:
            y1, gx, gz, c, miss = fit(feet, ground)
        else:
            y1, gx, gz, c, miss, lean = fit_across(feet, ground, tang)
            if not (gx or gz):
                kept.append((T.ids[k], round(worst, 2), 'its streets lie along one line: nothing to lean across'))
                continue
            if lean >= LEAN_LEN:
                kept.append((T.ids[k], round(worst, 2), '%d m of its street facades would lean over %.0f %% (the plane %.0f %%)' % (lean, 100 * LEAN_MAX, 100 * np.hypot(gx, gz))))
                continue
        if miss >= worst:
            kept.append((T.ids[k], round(worst, 2), 'no plane is nearer the street (%.2f m)' % miss))
            continue
        # as the game will read it: on the house's own centre, rounded as the file is
        cx, cz = T.centre(k)
        gx, gz = round(gx, 5), round(gz, 5)
        if float(np.hypot(gx, gz)) > TILT_MAX:
            kept.append((T.ids[k], round(worst, 2), 'its plane would lean %.0f %%' % (100 * np.hypot(gx, gz))))
            continue
        y1 = round(y1 + gx * (cx - c[0]) + gz * (cz - c[1]), 3)
        plane = y1 + gx * (XX - cx) + gz * (ZZ - cz)
        # inside the house the plane; round it the builder's fade of this house's level, now of its plane
        ring = (~inside) & (near == k + 1) & (wgt > 0)
        was = np.maximum(wgt * y + (1 - wgt) * T.base, 0)
        ring &= np.abs(was - T.top0) < 0.005                       # only where the cell holds what the builder's rule gives
        if float(plane[cells].min()) < 0:
            kept.append((T.ids[k], round(worst, 2), 'its plane goes under the quays (%.2f m)' % plane[cells].min()))
            continue
        if float(plane[cells].max() - plane[cells].min()) < MIN_FALL:
            kept.append((T.ids[k], round(worst, 2), 'its plane falls only %.2f m over the house' % (plane[cells].max() - plane[cells].min())))
            continue
        # (the file's scale stays: the ground channel and every other house read exactly as before)
        if float(plane[cells].max()) > T.hi:
            kept.append((T.ids[k], round(worst, 2), 'its plane goes over the highest value the file holds (%.2f m over)' % (plane[cells].max() - T.hi)))
            continue
        new[cells] = plane[cells]
        new[ring] = np.clip(T.top0[ring] + wgt[ring] * (plane[ring] - y), 0, T.hi)
        done.append({'id': T.ids[k], 'was': y, 'worst': round(worst, 2), 'miss': round(miss, 2), 'slope': round(float(np.hypot(gx, gz)), 3),
                     'gx': gx, 'gz': gz, 'cells': int(cells.sum()), 'ring': int(ring.sum()), 'feet': len(feet)})
    off, sc = T.meta['offset'], T.meta['scale']
    q = np.round((new - off) / sc).astype('<u2')
    q0 = T.raw0[..., 1]
    changed = np.flatnonzero(q.reshape(-1) != q0.reshape(-1)).astype('<u4')
    undo = changed.tobytes() + q0.reshape(-1)[changed].astype('<u2').tobytes()
    T.raw = T.raw0.copy()
    T.raw[..., 1] = q
    T.top = T.raw[..., 1] * sc + off            # as the file holds it
    # every tilted house must read back as the plane it was given
    back = [d for d in done if T.plane(T.ids.index(d['id'])) is None]
    if back:
        raise SystemExit('tilted but not read back as a plane: %s' % [d['id'] for d in back])
    return done, kept, undo


def main():
    T = Terrain()
    tm = T.meta
    if '--tilt' in sys.argv:
        done, kept, undo = tilt(T)
        T.raw.tofile(os.path.join(CITY, 'terrain.bin'))
        open(os.path.join(CITY, UNDO), 'wb').write(undo)
        tm['tilted'] = {'houses': len(done), 'over_m': TILT_OVER, 'undo': UNDO, 'source': 'tools/terrain/house_levels.py --tilt'}
        if TILT_FREE:
            tm['tilted']['rule'] = 'free'
        else:
            tm['tilted'].update({'rule': 'across', 'lean_max': LEAN_MAX, 'lean_len_m': LEAN_LEN})
        if TILT_MAX < 1e8:
            tm['tilted']['max_slope'] = TILT_MAX
        json.dump(tm, open(os.path.join(CITY, 'terrain.json'), 'w'), indent=1)
        print('tilted %d houses (the street was more than %.1f m from their one level); steepest %.0f %%, worst miss left %.2f m; %d cells changed (%s, %d bytes)'
              % (len(done), TILT_OVER, 100 * max([d['slope'] for d in done] + [0]), max([d['miss'] for d in done] + [0]), len(undo) // 6, UNDO, len(undo)))
        for i, worst, why in kept:
            print('  kept its one level: %s, %.2f m from the street: %s' % (i, worst, why))
        if os.environ.get('TILT_LOG'):
            json.dump({'done': done, 'kept': kept}, open(os.environ['TILT_LOG'], 'w'), indent=1)
    elif '--untilt' in sys.argv:
        T.raw0.tofile(os.path.join(CITY, 'terrain.bin'))
        T.raw, T.top = T.raw0.copy(), T.top0.copy()
        if tm.pop('tilted', None) is not None:
            json.dump(tm, open(os.path.join(CITY, 'terrain.json'), 'w'), indent=1)
        if os.path.exists(os.path.join(CITY, UNDO)):
            os.remove(os.path.join(CITY, UNDO))
        print('the house channel is as build_terrain.py wrote it: every house on one level')
    out, skipped, tilted = [], [], 0
    for k, poly in enumerate(T.polys):
        y, why = T.one(k)
        if y is None:
            skipped.append((T.ids[k], why))
            continue
        e = {'id': T.ids[k], 'y': y}
        pl = T.plane(k)
        if pl is not None:
            e['t'] = list(pl)
            e['c'] = list(T.centre(k))
            tilted += 1
        e['p'] = [round(float(c), 2) for pt in poly for c in pt]
        out.append(e)
    meta = {
        'note': 'tools/terrain/house_levels.py: per house its one level y (as build_terrain.py gave it) and its footprint, game frame; '
                'a tilted house\'s level in terrain.bin (the house channel) at (x, z) is t[0] + t[1] (x - c[0]) + t[2] (z - c[1]); '
                'read by web/src/houselevels.js',
        'houses': out,
    }
    path = os.path.join(CITY, 'terrain_houses.json')
    with open(path, 'w') as f:
        json.dump(meta, f, separators=(',', ':'))
    print('%s: %d houses (%d tilted), %d left out, %d bytes' % (os.path.relpath(path, ROOT), len(out), tilted, len(skipped), os.path.getsize(path)))
    for s in skipped:
        print('  left out', s[0], s[1])
    print('the game reads it only where the area is marked houseLevels: true in web/src/region.js')


if __name__ == '__main__':
    sys.exit(main())
