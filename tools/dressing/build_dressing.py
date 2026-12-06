"""Gamla stan's street furniture for the game (Kim 2026-11-20: "mer saker som
får det att se mer som gamla stan, blommor och skyltar och lampor").

Places, per city tile, what web/src/dressing.js draws:
  box    a window box with pelargoniums under an upper-floor window
  pot    pots by a shop door (box balls, or a big pot of flowers)
  holly  a clump of hollyhocks (stockrosor) at the foot of a wall in an alley
  pipe   a downpipe where two houses meet, from the eaves to the street
  sign   a hanging shop sign on an iron bracket, with the shop's real name
  lamp   a wall lantern where a street has none for 16 m

Sources: the windows are the glass panes of the raw tile GLBs that Blender
built (blender/cache/city/<tile>/<tile>.glb, not compressed), so a box sits
under a real window. The light on each thing is read from the Cycles
lightmap of the wall (or the ground) behind it, so a box in an alley's shade
is as dark as the wall. Walls, doors and streets from city.json; eaves, shops
and lanterns from src_assets/utseende/houses.json (OSM and Mapillary).

Out: web/public/assets/city/dressing.json. Run:
  python3 -I tools/dressing/build_dressing.py
"""
import json
import math
import os
import random
import struct
import sys
import time
import zlib
from collections import defaultdict

import numpy as np
from PIL import Image
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union
from shapely.prepared import prep

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
RAW = os.path.join(ROOT, 'blender', 'cache', 'city')
HOUSES = os.path.join(ROOT, 'src_assets', 'utseende', 'houses.json')
OUT = os.path.join(CITY, 'dressing.json')

ALBEDO_SCALE = 1.38          # manifest lightmaps.albedo_scale for plaster
LAMP_Y = 4.45                # docs/stan-fasader.md: lanterns 4.45 m up
LAMP_GAP = 16.0
SIGN_Y = 3.15

t_start = time.time()
city = json.load(open(os.path.join(CITY, 'city.json')))
manifest = json.load(open(os.path.join(CITY, 'manifest.json')))
houses = {h['id']: h for h in json.load(open(HOUSES))['houses']}
walls = city['walls']
NSTREET = city['wall_groups']['street']
wall_house = city['wall_house']
# walkable: rings by the even-odd rule (the island's outline and the houses as holes)
_rings = [(prep(Polygon(r).buffer(0)), Polygon(r).bounds) for r in city['walkable'] if len(r) >= 3]


class _Walk:
    def contains(self, pt):
        x, z = pt.x, pt.y
        n = 0
        for pr, (x0, z0, x1, z1) in _rings:
            if x0 <= x <= x1 and z0 <= z <= z1 and pr.contains(pt):
                n += 1
        return n % 2 == 1


walk = _Walk()
TILE = city['tiles']['size']


def tile_of(x, z):
    return f't{math.floor(x / TILE)}_{math.floor(z / TILE)}'


def rnd(seed):
    return random.Random(seed)


# ------------------------------------------------------------------ walls
# Street walls with their outward (street side) normal, in a 2 m grid.
W = []
grid = defaultdict(list)
for i in range(NSTREET):
    x0, z0, x1, z1 = walls[i]
    dx, dz = x1 - x0, z1 - z0
    L = math.hypot(dx, dz)
    if L < 0.05:
        W.append(None)
        continue
    tx, tz = dx / L, dz / L
    nx, nz = tz, -tx
    mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
    out = None
    for d in (0.7, 1.5, 3.0):
        a = walk.contains(Point(mx + nx * d, mz + nz * d))
        b = walk.contains(Point(mx - nx * d, mz - nz * d))
        if a != b:
            out = 1 if a else -1
            break
    if out is None:
        W.append(None)
        continue
    nx, nz = nx * out, nz * out
    rec = dict(i=i, a=(x0, z0), b=(x1, z1), t=(tx, tz), n=(nx, nz), L=L, house=wall_house[i])
    W.append(rec)
    n = max(1, int(L / 1.0))
    for k in range(n + 1):
        px, pz = x0 + dx * k / n, z0 + dz * k / n
        grid[(math.floor(px / 2), math.floor(pz / 2))].append(i)


def near_wall(x, z, r=1.5):
    best, bd = None, r
    for gx in range(math.floor((x - r) / 2), math.floor((x + r) / 2) + 1):
        for gz in range(math.floor((z - r) / 2), math.floor((z + r) / 2) + 1):
            for i in grid.get((gx, gz), ()):
                w = W[i]
                if not w:
                    continue
                ax, az = w['a']
                u = (x - ax) * w['t'][0] + (z - az) * w['t'][1]
                u = max(0.0, min(w['L'], u))
                px, pz = ax + w['t'][0] * u, az + w['t'][1] * u
                d = math.hypot(x - px, z - pz)
                if d < bd:
                    best, bd = (w, u, px, pz), d
    return best


def eave_of(house):
    h = houses.get(house)
    if not h:
        return 9.0
    e = (h.get('eave') or {}).get('m')
    return float(e) if e else 9.0


# Doors: the shops' doorways and the houses' entrances (keep things out of them)
doors = []
for it in city['interiors']:
    (ax, az), (bx, bz) = it['door']
    doors.append(((ax + bx) / 2, (az + bz) / 2, math.hypot(bx - ax, bz - az) / 2))
for h in houses.values():
    for e in h.get('entrances') or []:
        doors.append((e['xy'][0], -e['xy'][1], 0.7))


def clear_of_doors(x, z, r):
    return all(math.hypot(x - dx, z - dz) > r + hw for dx, dz, hw in doors)


# ------------------------------------------------------------------ GLB
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glb import acc, read_glb  # noqa: E402


# lightmaps by file key (the node's extras.lm names the file; the puts facade)
lm_by_key = {}
for t in manifest['tiles']:
    for k, e in (t.get('lm') or {}).items():
        lm_by_key[k] = e


def node_lm(nd):
    ent = nd.get('extras', {}).get('lm')
    if isinstance(ent, str):
        ent = json.loads(ent)
    for e in ent or []:
        if e.get('lighting') == 'sol' and e.get('variant') in (None, 'puts') and e['file'] in lm_by_key:
            return lm_by_key[e['file']]
    return None
_img = {}


def lm_image(file):
    if file not in _img:
        im = np.asarray(Image.open(os.path.join(CITY, file)).convert('RGB')).astype(np.float32) / 255.0
        lin = np.where(im <= 0.04045, im / 12.92, ((im + 0.055) / 1.055) ** 2.4)
        _img[file] = lin
    return _img[file]


WALLMATS = {'plaster', 'rustic', 'plinth', 'stone', 'trim'}


class Tile:
    def __init__(self, tid):
        self.id = tid
        self.windows = []
        self.surf = defaultdict(list)     # 1 m cell -> [(tri xyz 3x3, uv 3x2, lm entry)]
        p = os.path.join(RAW, tid, tid + '.glb')
        if not os.path.exists(p):
            return
        j, b = read_glb(p)
        glass = []
        for nd in j['nodes']:
            if 'mesh' not in nd:
                continue
            name = nd.get('name', '')
            kind = name[len(tid) + 1:]
            if kind.endswith('_foto') or kind.startswith(('int', 'interiors', 'lanterns', 'well', 'caps')):
                continue
            me = j['meshes'][nd['mesh']]
            lme = node_lm(nd)
            for pr in me['primitives']:
                mat = j['materials'][pr['material']]['name'].split('.')[0]
                if mat not in ('glass',) and not (lme and (mat in WALLMATS or mat.startswith('ground'))):
                    continue
                P = acc(j, b, pr['attributes']['POSITION']).astype(np.float64)
                I = acc(j, b, pr['indices']).reshape(-1, 3) if 'indices' in pr else np.arange(len(P)).reshape(-1, 3)
                if mat == 'glass':
                    glass.append(P[I])
                elif 'TEXCOORD_1' in pr['attributes']:
                    UV = acc(j, b, pr['attributes']['TEXCOORD_1']).astype(np.float64)
                    T, U = P[I], UV[I]
                    c = T.mean(axis=1)
                    for k in range(len(T)):
                        tri = T[k]
                        lo, hi = tri.min(axis=0), tri.max(axis=0)
                        for gx in range(math.floor(lo[0]), math.floor(hi[0]) + 1):
                            for gz in range(math.floor(lo[2]), math.floor(hi[2]) + 1):
                                self.surf[(gx, gz)].append((tri, U[k], lme, mat.startswith('ground')))
        if glass:
            self._windows(np.concatenate(glass))

    def _windows(self, T):
        e1, e2 = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]
        n = np.cross(e1, e2)
        ln = np.linalg.norm(n, axis=1)
        ok = ln > 1e-6
        T, n, ln = T[ok], n[ok], ln[ok]
        n = n / ln[:, None]
        vert = np.abs(n[:, 1]) < 0.2
        T, n = T[vert], n[vert]
        nh = n[:, [0, 2]]
        nh = nh / np.linalg.norm(nh, axis=1)[:, None]
        # one direction per plane (sign free)
        flip = (nh[:, 0] < -1e-6) | ((np.abs(nh[:, 0]) <= 1e-6) & (nh[:, 1] < 0))
        nh[flip] *= -1
        ang = np.degrees(np.arctan2(nh[:, 1], nh[:, 0]))
        c = T.mean(axis=1)
        d = c[:, 0] * nh[:, 0] + c[:, 2] * nh[:, 1]
        buckets = defaultdict(list)
        for k in range(len(T)):
            buckets[(round(ang[k]), round(d[k] / 0.08))].append(k)
        for key, ks in buckets.items():
            a = math.radians(key[0])
            nx, nz = math.cos(a), math.sin(a)
            tx, tz = -nz, nx
            rects = []
            for k in ks:
                u = T[k][:, 0] * tx + T[k][:, 2] * tz
                y = T[k][:, 1]
                rects.append([u.min(), u.max(), y.min(), y.max(), d[k]])
            # union of overlapping rectangles (grown 0.12 m for the glazing bars)
            par = list(range(len(rects)))

            def f(i):
                while par[i] != i:
                    par[i] = par[par[i]]
                    i = par[i]
                return i
            order = sorted(range(len(rects)), key=lambda i: rects[i][0])
            for ii, i in enumerate(order):
                ri = rects[i]
                for jj in range(ii + 1, len(order)):
                    j = order[jj]
                    rj = rects[j]
                    if rj[0] > ri[1] + 0.12:
                        break
                    if rj[2] <= ri[3] + 0.12 and ri[2] <= rj[3] + 0.12:
                        par[f(i)] = f(j)
            groups = defaultdict(list)
            for i in range(len(rects)):
                groups[f(i)].append(rects[i])
            for g in groups.values():
                u0 = min(r[0] for r in g); u1 = max(r[1] for r in g)
                y0 = min(r[2] for r in g); y1 = max(r[3] for r in g)
                dd = sum(r[4] for r in g) / len(g)
                w, h = u1 - u0, y1 - y0
                if not (0.45 < w < 2.6 and 0.7 < h < 3.2):
                    continue
                uc = (u0 + u1) / 2
                x = tx * uc + nx * dd
                z = tz * uc + nz * dd
                self.windows.append(dict(x=x, z=z, y0=y0, y1=y1, w=w, h=h, n=(nx, nz)))

    def light(self, x, y, z, ground=False, r=0.3, n=None):
        """Median irradiance over points round (x, y, z) on its surface; black
        texels (faces the bake never saw) are skipped."""
        vals = []
        offs = [(0, 0), (0.35, 0), (-0.35, 0), (0, 0.35), (0, -0.35), (0.7, 0.2), (-0.7, -0.2)]
        for a, b in offs:
            if ground:
                q = self._light1(x + a, y, z + b, ground, r)
            else:
                tx, tz = (-n[1], n[0]) if n else (1.0, 0.0)
                q = self._light1(x + tx * a, y + b, z + tz * a, ground, r)
            if q is not None and q.mean() > 0.004:
                vals.append(q)
        if not vals:
            return None
        return np.median(np.array(vals), axis=0)

    def _light1(self, x, y, z, ground=False, r=0.3):
        """Irradiance (rgb, relative) from the lightmap of the surface nearest (x, y, z)."""
        best = None
        bd = r
        p = np.array([x, y, z])
        for gx in range(math.floor(x - r), math.floor(x + r) + 1):
            for gz in range(math.floor(z - r), math.floor(z + r) + 1):
                for tri, uv, lme, isg in self.surf.get((gx, gz), ()):
                    if isg != ground:
                        continue
                    a, b, c = tri
                    nrm = np.cross(b - a, c - a)
                    nl = np.linalg.norm(nrm)
                    if nl < 1e-9:
                        continue
                    nrm /= nl
                    dist = abs(np.dot(p - a, nrm))
                    if dist > bd:
                        continue
                    q = p - nrm * np.dot(p - a, nrm)
                    v0, v1, v2 = b - a, c - a, q - a
                    d00, d01, d11 = v0 @ v0, v0 @ v1, v1 @ v1
                    d20, d21 = v2 @ v0, v2 @ v1
                    den = d00 * d11 - d01 * d01
                    if abs(den) < 1e-12:
                        continue
                    v = (d11 * d20 - d01 * d21) / den
                    w = (d00 * d21 - d01 * d20) / den
                    u = 1 - v - w
                    if min(u, v, w) < -0.02:
                        continue
                    best, bd = (u * uv[0] + v * uv[1] + w * uv[2], lme), dist
        if not best:
            return None
        (s, t), lme = best
        im = lm_image(lme['file'])
        H, Wd = im.shape[:2]
        px = min(Wd - 1, max(0, int(s * Wd)))
        py = min(H - 1, max(0, int(t * H)))
        return im[py, px] * lme['scale'] * ALBEDO_SCALE


# ------------------------------------------------------------------ place
out = defaultdict(lambda: defaultdict(list))
stats = defaultdict(int)
fallback = np.array([1.2, 1.15, 1.05])
r3 = lambda v: [round(float(a), 3) for a in v]


# Walls without a lightmap in the game (nodes whose bake is not in the
# manifest) are lit by the sun and the sky in real time, with no shadows from
# the houses; a thing on such a wall gets the same, for its wall's normal
# (three's physical lights: (sun cos + hemisphere) / pi for albedo 1).
_sun = manifest['lighting']['sol']['sun']
_sd = np.array([_sun['direction_to_sun'][0], _sun['direction_to_sun'][1], -_sun['direction_to_sun'][2]])
_sd /= np.linalg.norm(_sd)
_lin = lambda hx: np.array([((int(hx[i:i + 2], 16) / 255) / 12.92) if int(hx[i:i + 2], 16) / 255 <= 0.04045 else (((int(hx[i:i + 2], 16) / 255) + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4)])
_hemi = 0.5 * (_lin('dfe8f2') + _lin('8a7560')) * 1.25


def realtime(n):
    c = max(0.0, n[0] * _sd[0] + n[1] * _sd[2]) if n else 0.5
    return (_sun['intensity'] * c * np.array(_sun['color']) + _hemi) / math.pi


def light_or(tile, x, y, z, ground=False, n=None):
    L = tile.light(x, y, z, ground, n=n) if tile else None
    if L is None:
        stats['light_realtime'] += 1
        return realtime(n)
    stats['light_found'] += 1
    return L


tiles = {}


def tile_obj(x, z):
    tid = tile_of(x, z)
    if tid not in tiles:
        tiles[tid] = Tile(tid)
    return tiles[tid]


# 1. window boxes
for t in manifest['tiles']:
    T = tile_obj((t['x0'] + t['x1']) / 2, (t['z0'] + t['z1']) / 2)
    for wdw in T.windows:
        if wdw['y0'] < 3.0 or wdw['y0'] > 13.0:
            continue
        nw = near_wall(wdw['x'], wdw['z'], 0.6)
        if not nw:
            continue
        w, u, px, pz = nw
        nx, nz = w['n']
        # the facade face: the wall line (the glass sits back in the reveal)
        face = (px - wdw['x']) * nx + (pz - wdw['z']) * nz
        house = w['house']
        R = rnd(house * 7 + 1)
        floor_pick = R.random()
        has = floor_pick < 0.2
        lvl = int((wdw['y0'] - 3.0) // 3.0)
        lucky = rnd(int(wdw['x'] * 100) * 31 + int(wdw['y0'] * 10)).random()
        if not ((has and lvl == (0 if floor_pick < 0.15 else 1)) or lucky < 0.025):
            continue
        bx = wdw['x'] + nx * (face + 0.13)
        bz = wdw['z'] + nz * (face + 0.13)
        by = wdw['y0'] - 0.04
        L = light_or(T, px + nx * 0.02, wdw['y0'] - 0.45, pz + nz * 0.02, n=(nx, nz))
        style = rnd(house * 13 + lvl).randrange(5)
        out[T.id]['box'].append([round(bx, 3), round(by, 3), round(bz, 3), round(nx, 4), round(nz, 4), round(wdw['w'] + 0.12, 2), style] + r3(L))
        stats['box'] += 1

# 2. pots by shop doors
for it in city['interiors']:
    (ax, az), (bx_, bz_) = it['door']
    mx, mz = (ax + bx_) / 2, (az + bz_) / 2
    hw = math.hypot(bx_ - ax, bz_ - az) / 2
    nw = near_wall(mx, mz, 1.2)
    if not nw:
        continue
    w = nw[0]
    R = rnd(zlib.crc32(it["id"].encode()))
    if R.random() > 0.65:
        continue
    tx, tz = w['t']
    nx, nz = w['n']
    kind = R.randrange(3)  # 0 box balls, 1 flowers, 2 bay tree
    sides = (-1, 1) if kind != 1 or R.random() < 0.5 else (R.choice((-1, 1)),)
    for s in sides:
        px = mx + tx * s * (hw + 0.42) + nx * 0.32
        pz = mz + tz * s * (hw + 0.42) + nz * 0.32
        if not walk.contains(Point(px, pz)):
            continue
        T = tile_obj(px, pz)
        L = light_or(T, px - nx * 0.3, 0.8, pz - nz * 0.3, n=(nx, nz))
        out[T.id]['pot'].append([round(px, 3), round(pz, 3), round(nx, 4), round(nz, 4), kind, R.randrange(4)] + r3(L))
        stats['pot'] += 1

# 3. hollyhocks along alley walls
alleys = [s for s in city['streets'] if s['kind'] == 'gränd']
alley_pts = defaultdict(list)
for s in alleys:
    for x, z in s['polyline']:
        alley_pts[(math.floor(x / 4), math.floor(z / 4))].append((x, z))


def in_alley(x, z):
    gx, gz = math.floor(x / 4), math.floor(z / 4)
    for dx in (-1, 0, 1):
        for dz in (-1, 0, 1):
            for px, pz in alley_pts.get((gx + dx, gz + dz), ()):
                if (px - x) ** 2 + (pz - z) ** 2 < 6.0 ** 2:
                    return True
    return False


for w in W:
    if not w or w['L'] < 1.6:
        continue
    mx, mz = (w['a'][0] + w['b'][0]) / 2, (w['a'][1] + w['b'][1]) / 2
    alley = in_alley(mx, mz)
    R = rnd(w['i'] * 101 + 5)
    if R.random() > (0.32 if alley else 0.035):
        continue
    u = R.uniform(0.6, w['L'] - 0.6)
    x = w['a'][0] + w['t'][0] * u + w['n'][0] * 0.22
    z = w['a'][1] + w['t'][1] * u + w['n'][1] * 0.22
    if not clear_of_doors(x, z, 1.1) or not walk.contains(Point(x, z)):
        continue
    T = tile_obj(x, z)
    L = light_or(T, x - w['n'][0] * 0.22, 1.2, z - w['n'][1] * 0.22, n=w['n'])
    out[T.id]['holly'].append([round(x, 3), round(z, 3), round(w['t'][0], 4), round(w['t'][1], 4), R.randrange(3, 7), R.randrange(1 << 16)] + r3(L))
    stats['holly'] += 1

# 4. downpipes where two houses meet along a street: wall ends shared by
# two houses' street walls (found by a 0.2 m hash, the walls are in no order)
ends = defaultdict(list)
for w in W:
    if not w:
        continue
    for e, pt in (('a', w['a']), ('b', w['b'])):
        ends[(round(pt[0] / 0.2), round(pt[1] / 0.2))].append((w, e))
seen = set()
for key, lst in ends.items():
    hs = {w['house'] for w, _ in lst}
    if len(hs) < 2:
        continue
    w, e = sorted(lst, key=lambda q: q[0]['i'])[rnd(key[0] * 7 + key[1]).randrange(len(lst))]
    x, z = w[e]
    s_ = 0.18 if e == 'a' else -0.18
    nx, nz = w['n']
    px = x + w['t'][0] * s_ + nx * 0.09
    pz = z + w['t'][1] * s_ + nz * 0.09
    k2 = (round(px * 2), round(pz * 2))
    if k2 in seen or not clear_of_doors(px, pz, 0.6):
        continue
    seen.add(k2)
    h = min(eave_of(hh) for hh in hs)
    T = tile_obj(px, pz)
    L = light_or(T, px - nx * 0.09, 2.0, pz - nz * 0.09, n=(nx, nz))
    out[T.id]['pipe'].append([round(px, 3), round(pz, 3), round(nx, 4), round(nz, 4), round(h, 2)] + r3(L))
    stats['pipe'] += 1

# 5. hanging shop signs (real names: OSM shops and the game's shops)
SIGN_KINDS = ('shop=', 'amenity=restaurant', 'amenity=cafe', 'amenity=pub', 'amenity=bar', 'amenity=ice_cream', 'amenity=fast_food', 'craft=', 'tourism=gallery')
signs = []
for h in houses.values():
    for s in h.get('shops') or []:
        nm = (s.get('name') or '').strip()
        if nm and any(str(s.get('kind', '')).startswith(k) for k in SIGN_KINDS):
            signs.append((s['xy'][0], -s['xy'][1], nm, s.get('kind', '')))
# a room's sign says what OSM says the shop is (shop=seafood for Gamla Stans Fisk), not which of the game's few kinds
# of room it was furnished as (that one was 'souvenir')
osm_kind = {s['osm_node']: s['kind'] for h in houses.values() for s in h.get('shops') or [] if s.get('osm_node') and s.get('kind')}
for it in city['interiors']:
    if it['kind'] == 'school':
        continue      # a school has no hanging shop sign (Storkyrkoskolan: a plate over the door, Storkyrkoskolan 2012.jpg)
    (ax, az), (bx_, bz_) = it['door']
    signs.append(((ax + bx_) / 2, (az + bz_) / 2, it['name'], osm_kind.get(it.get('osm_node')) or it['kind']))
placed = []
lamps_all = []
# the underground station's boards (tools/slice/tunnelbanan.py): no hanging sign in front of one
_st = os.path.join(ROOT, 'blender', 'cache', 'tunnelbanan.json')
station_boards = [(g['pos'][0], g['pos'][2], g['size'][0] / 2 + 0.6) for g in json.load(open(_st))['signs'] if g['kind'] == 'namn'] if os.path.exists(_st) else []
for h in houses.values():
    for lp in h.get('lamps') or []:
        lamps_all.append((lp['xy'][0], -lp['xy'][1]))
for x, z, nm, kind in signs:
    if any(n2 == nm and math.hypot(x - x2, z - z2) < 30 for x2, z2, n2 in placed):
        continue
    nw = near_wall(x, z, 2.5)
    if not nw:
        continue
    w, u, px, pz = nw
    tx, tz = w['t']
    R = rnd(zlib.crc32(nm.encode()))
    # beside the door, on the side with more wall
    side = 1 if u < w['L'] / 2 else -1
    if w['L'] > 2.2:
        u2 = max(0.3, min(w['L'] - 0.3, u + side * R.uniform(0.9, 1.3)))
    else:
        u2 = u
    px, pz = w['a'][0] + tx * u2, w['a'][1] + tz * u2
    if any(math.hypot(px - x2, pz - z2) < 2.2 for x2, z2, _ in placed):
        continue
    if any(math.hypot(px - lx, pz - lz) < 1.0 for lx, lz in lamps_all):
        continue
    if any(math.hypot(px - bx__, pz - bz__) < br for bx__, bz__, br in station_boards):
        continue
    placed.append((px, pz, nm))
    nx, nz = w['n']
    T = tile_obj(px, pz)
    L = light_or(T, px - nx * 0.02, SIGN_Y, pz - nz * 0.02, n=(nx, nz))
    k = kind.split('=')[-1]
    out[T.id]['sign'].append([round(px, 3), round(pz, 3), round(nx, 4), round(nz, 4), nm, k, R.randrange(6)] + r3(L))
    stats['sign'] += 1

# 6. lanterns where a street has none for LAMP_GAP metres
lamp_grid = defaultdict(list)
for lx, lz in lamps_all:
    lamp_grid[(math.floor(lx / 8), math.floor(lz / 8))].append((lx, lz))


def lamp_near(x, z, r):
    for gx in range(math.floor((x - r) / 8), math.floor((x + r) / 8) + 1):
        for gz in range(math.floor((z - r) / 8), math.floor((z + r) / 8) + 1):
            for lx, lz in lamp_grid.get((gx, gz), ()):
                if (lx - x) ** 2 + (lz - z) ** 2 < r * r:
                    return True
    return False


side = 1
for s in city['streets']:
    pl = s['polyline']
    for k in range(0, len(pl), 2):
        x, z = pl[k]
        if lamp_near(x, z, LAMP_GAP / 2):
            continue
        # the nearest wall within 6 m, alternating sides of the street
        best = None
        for r in (3.0, 6.0):
            nw = near_wall(x, z, r)
            if nw:
                best = nw
                break
        if not best:
            continue
        w, u, px, pz = best
        if not clear_of_doors(px, pz, 0.8):
            continue
        nx, nz = w['n']
        lx, lz = px + nx * 0.02, pz + nz * 0.02
        lamp_grid[(math.floor(lx / 8), math.floor(lz / 8))].append((lx, lz))
        T = tile_obj(lx, lz)
        L = light_or(T, px - nx * 0.02, LAMP_Y - 0.5, pz - nz * 0.02, n=(nx, nz))
        out[T.id]['lamp'].append([round(lx, 3), round(lz, 3), round(nx, 4), round(nz, 4)] + r3(L))
        stats['lamp'] += 1

res = {
    'note': 'tools/dressing/build_dressing.py: per tile, box [x,y,z,nx,nz,width,style,r,g,b], pot [x,z,nx,nz,kind,variant,r,g,b], holly [x,z,tx,tz,stems,seed,r,g,b], pipe [x,z,nx,nz,height,r,g,b], sign [x,z,nx,nz,name,kind,style,r,g,b], lamp [x,z,nx,nz,r,g,b]; r,g,b = lightmap irradiance x albedo scale (outgoing for albedo 1)',
    'sign_y': SIGN_Y, 'lamp_y': LAMP_Y,
    'tiles': {k: dict(v) for k, v in out.items()},
    'stats': dict(stats),
}
json.dump(res, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print(json.dumps(dict(stats)), f'{os.path.getsize(OUT) // 1024} kB', f'{time.time() - t_start:.0f} s')
