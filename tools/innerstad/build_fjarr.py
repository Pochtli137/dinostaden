"""The far layer: the whole inner city as simple, true shapes (docs/innerstaden.md "Långt håll", step 6;
docs/innerstad-fjarr.md).

    python3 -I tools/innerstad/build_fjarr.py                 # everything, about ten minutes on 14 cores
    python3 -I tools/innerstad/build_fjarr.py --only 0,0      # one far piece (1 280 m) and its sixteen near pieces
    python3 -I tools/innerstad/build_fjarr.py --jobs 6 --fresh

In:  src_assets/innerstad/ (read only): osm/cells, osm/derived/buildings.json and water.json, hojd/
     web/public/assets/city/manifest.json (the island's sun and sky) and terrain.json (the game's zero, ref_m)
Out: src_assets/innerstad/world/fjarr/ (the game reads it as /assets/world/fjarr/)
       index.json              what fjarr.js needs: the grids, the pieces with their numbers, the light's scale
       n<pi>_<pj>.glb, .webp   near level, a piece of 320 m (five bits a side): houses with roofs and window
                               coordinates, trees, bridge decks; the ground on an 8 m lattice and its picture at 1 m
       f<qi>_<qj>.glb, .webp   far level, 4 x 4 pieces (1 280 m): every house as its simplified footprint with a lid,
                               towers and spires kept; the ground on a 32 m lattice and its picture at 4 m
       hus.json                per building: bit, ground, eave, top, where each came from (for the judges)
       report.json             the counts

Two meshes per file. `hus`: POSITION, COLOR_0 (rgb: the square root of radiance / COLOR_SCALE; alpha: 0.5 where the
wall has windows, plus 0.49 x the sky's share of the light, as the backdrop's far layer), TEXCOORD_0 (along the wall
in bays, up the wall in storeys), TEXCOORD_1 (the building's bit in the piece, 0..1 over the piece, with the house's
own fraction inside the bit). `mark`: POSITION, COLOR_0 (a multiplier on the picture; alpha the sky's share),
TEXCOORD_0 (the bit). The bit is what fjarr.js hides by.

Light: the island's sun and sky baked in, with cast shadows over a 2 m height field of ground and houses, the method
of tools/backdrop/build_backdrop.py (its Light), so the layer has the light of the backdrop and the tiles.
Plain Python, no Blender: boxes, lattices and a baked sun need nothing Blender adds.
The fetched data is untrusted: it is parsed (json, shapely), nothing of it is executed.
"""
import argparse
import glob
import json
import math
import multiprocessing as mp
import os
import pickle
import struct
import subprocess
import sys
import time

import numpy as np
import shapely
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree
from shapely.geometry import LineString, MultiPolygon, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from shapely.strtree import STRtree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import fjarr_rules as R  # noqa: E402
import hojd  # noqa: E402
import osmdata  # noqa: E402
import world as W  # noqa: E402

OUT = os.path.join(W.DATA, 'world', 'fjarr')
CACHE = os.path.join(OUT, '_cache')
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city')

BIT = 64
PIECE = 320                 # near piece, five bits
SUPER = 4                   # far piece: 4 x 4 near pieces, 1 280 m
G_NEAR, G_FAR = 8, 32       # ground lattice, m
TEX = 320                   # pixels a side of both pictures: 1 m near, 4 m far
COLOR_SCALE = 2.0           # colour = sqrt(radiance / COLOR_SCALE)
FAC_GAIN = 0.85             # on a facade's albedo: a wall is not a flat colour card (windows' reveals, mouldings, dirt)
WATER_Y = -1.35             # web/src/water.js WATER.Y
LAND_MIN = WATER_Y + 0.3    # land never lies under the water plane
SKIRT_Y = WATER_Y - 1.3
LIGHT_MARGIN = 192          # m of houses round a piece that can shade it
UV_U, UV_V0, UV_V = 64.0, -8.0, 72.0   # the wall's uv in the file: (bays / UV_U, (storeys - UV_V0) / UV_V), both in 0..1
REF_M = json.load(open(os.path.join(CITY, 'terrain.json')))['ref_m'] if os.path.exists(os.path.join(CITY, 'terrain.json')) else 1.312
SOL = json.load(open(os.path.join(CITY, 'manifest.json')))['lighting']['sol']
T0 = time.time()


def log(*a):
    print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)


def lin(c):
    return np.array(R.srgb2lin(c), np.float32)


def hexlin(h):
    return lin(R.hex2rgb(h))


# ================================================================== the OSM layers (cached)
# sRGB; the albedos are what the backdrop's ground has (linear about 0.10 for paving, 0.11/0.15/0.05 for grass):
# lighter ones burn out under the island's sun at the game's exposure
GREEN = {'forest': '#3A5231', 'park': '#5C6E40', 'cemetery': '#566843', 'allot': '#667246', 'pitch': '#5E7A45',
         'sand': '#9C8F72', 'rock': '#7A7874', 'railyard': '#5A554E', 'parking': '#555556', 'dirt': '#7A6A55',
         'yard': '#78746B', 'square': '#86817A'}
C_LAND, C_PAVE, C_ASPHALT, C_PATH, C_RAIL, C_CROWN, C_FOOT = '#6A675F', '#7F7B73', '#505052', '#9A927F', '#4C4843', '#3F5A33', '#4A4640'


TOWERS = {'tower', 'chimney', 'communications_tower', 'water_tower', 'mast'}


def land_kind(t):
    n, lu, le, am = t.get('natural'), t.get('landuse'), t.get('leisure'), t.get('amenity')
    if n == 'wood' or lu == 'forest':
        return 'forest'
    if le in ('park', 'garden', 'playground', 'dog_park', 'golf_course') or lu in ('grass', 'meadow', 'village_green', 'recreation_ground', 'flowerbed') or n in ('grassland', 'heath', 'scrub'):
        return 'park'
    if lu == 'cemetery' or am == 'grave_yard':
        return 'cemetery'
    if lu == 'allotments':
        return 'allot'
    if le == 'pitch':
        return 'pitch'
    if n in ('sand', 'beach'):
        return 'sand'
    if n == 'bare_rock':
        return 'rock'
    if lu == 'railway':
        return 'railyard'
    if am == 'parking' and t.get('parking', 'surface') == 'surface':
        return 'parking'
    if lu in ('construction', 'brownfield'):
        return 'dirt'
    if am in ('school', 'kindergarten', 'university', 'college'):
        return 'yard'
    if t.get('place') == 'square':
        return 'square'
    return None


def underground(t):
    if t.get('tunnel') not in (None, 'no'):
        return True
    if t.get('indoor') in ('yes', 'room', 'corridor', 'area') or t.get('highway') in ('corridor', 'elevator', 'proposed', 'construction'):
        return True
    ly = R.fnum(t.get('layer'))
    lv = str(t.get('level', ''))
    if t.get('bridge') in (None, 'no') and ((ly is not None and ly < 0) or lv.startswith('-')):
        return True
    return t.get('covered') == 'yes' and t.get('highway') in ('footway', 'steps', 'path')


def osm_layers(fresh=False):
    """Everything the layer reads out of the OSM cells besides the buildings, in the game frame."""
    p = os.path.join(CACHE, 'osm_layers.pkl')
    src = os.path.join(W.OSM_CELLS, 'index.json')
    if not fresh and os.path.exists(p) and os.path.getmtime(p) > os.path.getmtime(src):
        return pickle.load(open(p, 'rb'))
    log('läser OSM-cellerna ...')
    D = osmdata.load()
    xz = {}

    def pt(k):
        v = xz.get(k)
        if v is None:
            v = xz[k] = D.xz(k)
        return v

    def coords(w):
        return [pt(k) for k in w['nodes'] if k in D.nodes]

    Lr = dict(parts=[], land=[], roads=[], rails=[], bridges=[], trees=[], osm_base=sorted(D.osm_base))
    ground_nodes = set()       # nodes of ways that lie on the ground: where a bridge lands
    for wid, w in D.ways.items():
        t = w['tags']
        if not t:
            continue
        hw, rw = t.get('highway'), t.get('railway')
        is_bridge = t.get('bridge') not in (None, 'no') and t.get('tunnel') in (None, 'no')
        if (hw or rw in R.RAIL_W) and not is_bridge:
            ground_nodes.update(w['nodes'])
    for wid, w in D.ways.items():
        t = w['tags']
        if not t:
            continue
        ns = w['nodes']
        closed = len(ns) >= 4 and ns[0] == ns[-1]
        hw, rw = t.get('highway'), t.get('railway')
        if closed and t.get('building:part') not in (None, 'no'):
            g = osmdata.way_polygon(D, wid)
            if g is not None:
                Lr['parts'].append((f'w{wid}', t, shapely.to_wkb(g)))
        elif closed and t.get('man_made') in TOWERS and t.get('building') in (None, 'no') and R.fnum(t.get('height')):
            g = osmdata.way_polygon(D, wid)          # a chimney, a water tower: no building in OSM, but it stands there
            if g is not None:
                Lr['parts'].append((f'w{wid}', t, shapely.to_wkb(g)))
        k = land_kind(t)
        if closed and (k or (hw in ('pedestrian', 'footway') and t.get('area') == 'yes')) and not underground(t):
            g = osmdata.way_polygon(D, wid)
            if g is not None:
                Lr['land'].append((k or 'square', shapely.to_wkb(g)))
        if t.get('natural') == 'tree_row':
            c = coords(w)
            if len(c) >= 2:
                ln = LineString(c)
                for s in np.arange(2.0, ln.length, 9.0):
                    q = ln.interpolate(float(s))
                    Lr['trees'].append((q.x, q.y))
        is_bridge = t.get('bridge') not in (None, 'no') and t.get('tunnel') in (None, 'no')
        if hw and not (closed and t.get('area') == 'yes'):
            if is_bridge:
                car, tot = R.street_width(t)
                c = coords(w)
                if len(c) >= 2 and tot > 0:
                    Lr['bridges'].append(dict(id=wid, kind='road', w=max(2.4, tot if car == 0 else car + 3.0), nodes=[k2 for k2 in ns if k2 in D.nodes], pts=c, name=t.get('name')))
            elif not underground(t):
                car, tot = R.street_width(t)
                c = coords(w)
                if len(c) >= 2 and tot > 0:
                    Lr['roads'].append((hw, car, tot, np.array(c, np.float32)))
        if rw in R.RAIL_W:
            c = coords(w)
            if len(c) >= 2:
                if is_bridge:
                    Lr['bridges'].append(dict(id=wid, kind='rail', w=R.RAIL_W[rw] + 1.5, nodes=[k2 for k2 in ns if k2 in D.nodes], pts=c, name=t.get('name')))
                elif not underground(t):
                    Lr['rails'].append((rw, R.RAIL_W[rw], np.array(c, np.float32)))
    for rid, r in D.rels.items():
        t = r['tags']
        if t.get('type') != 'multipolygon' or len(r['members']) > 400:
            continue
        isp = t.get('building:part') not in (None, 'no')
        k = land_kind(t) or ('square' if t.get('highway') == 'pedestrian' else None)
        if not isp and not k:
            continue
        g, _ = osmdata.assemble(D, rid)
        if g is None or g.is_empty:
            continue
        if not g.is_valid:
            g = g.buffer(0)
        if isp:
            Lr['parts'].append((f'r{rid}', t, shapely.to_wkb(g)))
        elif not underground(t):
            Lr['land'].append((k, shapely.to_wkb(g)))
    for k, t in D.ntags.items():
        if t.get('natural') == 'tree':
            Lr['trees'].append(pt(k))
    Lr['ground_nodes'] = {k for b in Lr['bridges'] for k in b['nodes'] if k in ground_nodes}
    os.makedirs(CACHE, exist_ok=True)
    pickle.dump(Lr, open(p, 'wb'), protocol=4)
    log(f"OSM-lagren: {len(Lr['parts'])} husdelar, {len(Lr['land'])} ytor, {len(Lr['roads'])} gator, {len(Lr['rails'])} spår, "
        f"{len(Lr['bridges'])} brolinjer, {len(Lr['trees'])} träd")
    return Lr


# ================================================================== the ground
class Ground:
    """The height model round a box, in game y (RH2000 minus the island's zero)."""

    def __init__(self, x0, z0, x1, z1):
        H, self.xa, self.za = hojd.read(x0, z0, x1, z1)
        self.nodata = np.isnan(H)
        Y = np.where(self.nodata, WATER_Y - 0.5, H - REF_M).astype(np.float32)
        self.Y = Y
        self.Y5 = ndimage.uniform_filter(Y, 5, mode='nearest')
        self.Y17 = ndimage.uniform_filter(Y, 17, mode='nearest')
        self.Ymax = ndimage.maximum_filter(Y, 7, mode='nearest')

    def at(self, arr, x, z):
        return ndimage.map_coordinates(arr, [np.asarray(z, np.float64) - self.za, np.asarray(x, np.float64) - self.xa], order=1, mode='nearest')

    def _lat(self, i, j):
        jj = np.clip(j * G_FAR - self.za, 0, self.Y.shape[0] - 1)
        ii = np.clip(i * G_FAR - self.xa, 0, self.Y.shape[1] - 1)
        return self.Y17[jj, ii]

    def far(self, x, z):
        """The far lattice (32 m, on the world's grid), bilinear between its points."""
        x, z = np.asarray(x, np.float64), np.asarray(z, np.float64)
        gx, gz = x / G_FAR, z / G_FAR
        i, j = np.floor(gx).astype(int), np.floor(gz).astype(int)
        u, v = gx - i, gz - j
        h = (self._lat(i, j) * (1 - u) * (1 - v) + self._lat(i + 1, j) * u * (1 - v)
             + self._lat(i, j + 1) * (1 - u) * v + self._lat(i + 1, j + 1) * u * v)
        return np.maximum(h, LAND_MIN)

    def near(self, x, z):
        """The near lattice's height: the model smoothed over 5 m, and on a piece's border the far lattice's line, so
        that a near piece meets a far piece and another near piece without a crack."""
        x, z = np.asarray(x, np.float64), np.asarray(z, np.float64)
        h = np.maximum(self.at(self.Y5, x, z), LAND_MIN)
        on = (np.abs(x / PIECE - np.round(x / PIECE)) < 1e-6) | (np.abs(z / PIECE - np.round(z / PIECE)) < 1e-6)
        if on.any():
            h = np.where(on, self.far(x, z), h)
        return h


# ================================================================== the light
class Light:
    """The island's sun and sky on a point with a normal: tools/backdrop/build_backdrop.py Light, the same numbers."""

    def __init__(self):
        self.L = np.array(SOL['sun']['direction_to_sun'], np.float64)      # three.js frame, as web/src/level.js reads it
        self.L /= np.linalg.norm(self.L)
        self.Es = SOL['sun']['intensity'] * np.array(SOL['sun']['color'])
        hz = np.array(SOL['sky']['horizon'])
        self.sky_col = hz / hz.mean()
        self.Ek = SOL['sky']['ground_irradiance_from_sky']

    def field(self, H, x0, z0, cell):
        self.H, self.hx0, self.hz0, self.hc = H, x0, z0, cell

    def _h(self, x, z):
        j = np.clip(((x - self.hx0) / self.hc).astype(int), 0, self.H.shape[1] - 1)
        i = np.clip(((z - self.hz0) / self.hc).astype(int), 0, self.H.shape[0] - 1)
        return self.H[i, j]

    def shade(self, P, N, A, sheen=True):
        """(radiance per point, the sky's share of its light), with the sun's shadows and the sky's openness."""
        n = len(P)
        out = np.zeros((n, 3), np.float32)
        frac = np.ones(n, np.float32)
        steps = np.concatenate([np.arange(1.0, 10, 1.0), np.arange(10, 40, 2.5), np.arange(40, 260, 6.0)])
        dirs = [(math.cos(a), math.sin(a)) for a in np.linspace(0, 2 * math.pi, 8, endpoint=False)]
        hsteps = np.array([2, 4, 8, 14, 24, 40, 70, 120], float)
        B = 200000
        for s in range(0, n, B):
            p = P[s:s + B].astype(np.float64)
            nn = N[s:s + B].astype(np.float64)
            a = A[s:s + B].astype(np.float64)
            o = p + nn * 0.6 + np.array([0, 0.15, 0])
            cos = np.clip(nn @ self.L, 0, None)
            vis = np.ones(len(p))
            lit = cos > 0
            if lit.any():
                q = o[lit]
                occ = np.zeros(len(q), bool)
                for t in steps:
                    occ |= self._h(q[:, 0] + self.L[0] * t, q[:, 2] + self.L[2] * t) > q[:, 1] + self.L[1] * t
                vis[lit] = np.where(occ, 0.0, 1.0)
            open_, wsum = np.zeros(len(p)), np.zeros(len(p))
            for dx, dz in dirs:
                maxs = np.full(len(p), -1.0)
                for t in hsteps:
                    maxs = np.maximum(maxs, (self._h(o[:, 0] + dx * t, o[:, 2] + dz * t) - o[:, 1]) / t)
                el = np.arctan(np.clip(maxs, 0, None))
                w = np.clip(nn[:, 0] * dx + nn[:, 2] * dz + nn[:, 1] * 0.9 + 0.1, 0, None)
                open_ += w * (1 - np.sin(el))
                wsum += w
            skyv = np.where(wsum > 0, open_ / np.maximum(wsum, 1e-6), 1)
            up = np.clip(nn[:, 1], -1, 1)
            skyf = (0.5 + 0.5 * up) * skyv
            Esun = self.Es[None, :] * (cos * vis)[:, None]
            E = (Esun + self.Ek * self.sky_col[None, :] * skyf[:, None]
                 + (0.5 - 0.5 * up)[:, None] * 0.18 * (self.Es * 0.45 + self.Ek)[None, :] * 0.6)
            frac[s:s + B] = 1 - Esun.sum(1) / np.maximum(E.sum(1), 1e-6)
            rad = a * E / math.pi
            if sheen:
                rad += (0.012 * self.Ek * skyf * np.clip(up, 0, 1))[:, None] * self.sky_col[None, :] / math.pi
            out[s:s + B] = rad.astype(np.float32)
        return out, frac


# ================================================================== triangles
class Soup:
    """Loose triangles: position, where the light is asked (PL), normal, albedo, window flag, wall uv, anchor."""

    def __init__(self):
        self.P, self.PL, self.N, self.A, self.W, self.UV, self.AN = [], [], [], [], [], [], []

    def add(self, P, N, alb, win=0.0, UV=None, an=(0.5, 0.5), PL=None):
        P = np.asarray(P, np.float32).reshape(-1, 3)
        k = len(P)
        if k == 0:
            return
        N = np.asarray(N, np.float32)
        self.P.append(P)
        self.PL.append(P if PL is None else np.asarray(PL, np.float32).reshape(-1, 3))
        self.N.append(np.broadcast_to(N, (k, 3)) if N.ndim == 1 else N.reshape(-1, 3))
        alb = np.asarray(alb, np.float32)
        self.A.append(np.broadcast_to(alb, (k, 3)) if alb.ndim == 1 else alb.reshape(-1, 3))
        self.W.append(np.full(k, win, np.float32))
        self.UV.append(np.zeros((k, 2), np.float32) if UV is None else np.asarray(UV, np.float32).reshape(-1, 2))
        self.AN.append(np.broadcast_to(np.asarray(an, np.float32), (k, 2)))

    def arrays(self):
        if not self.P:
            z = np.zeros((0, 3), np.float32)
            return z, z, z, z, np.zeros(0, np.float32), np.zeros((0, 2), np.float32), np.zeros((0, 2), np.float32)
        return tuple(np.concatenate(v) for v in (self.P, self.PL, self.N, self.A, self.W, self.UV, self.AN))


def cdt(g):
    """Triangles of a polygon as (k, 3, 2)."""
    try:
        tr = shapely.constrained_delaunay_triangles(g)
    except Exception:
        return np.zeros((0, 3, 2))
    parts = shapely.get_parts(tr)
    if len(parts) == 0:
        return np.zeros((0, 3, 2))
    c = shapely.get_coordinates(shapely.get_exterior_ring(parts)).reshape(-1, 4, 2)
    return c[:, :3, :]


def up_tris(T, ys):
    """Triangles (k, 3, 2) with heights (k, 3) as (3k, 3) positions facing up, and their normals (3k, 3)."""
    T = np.asarray(T, np.float64)
    ys = np.asarray(ys, np.float64)
    P = np.stack([T[:, :, 0], ys, T[:, :, 1]], axis=2)
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    fl = n[:, 1] < 0
    P[fl] = P[fl][:, [0, 2, 1]]
    n[fl] = -n[fl]
    ln = np.linalg.norm(n, axis=1)
    ok = ln > 1e-7
    n[ok] /= ln[ok][:, None]
    return P[ok].reshape(-1, 3), np.repeat(n[ok], 3, axis=0)


def quad(a, b, c, d):
    """Two triangles of a quad given counter-clockwise seen from its front."""
    return np.array([a, b, c, a, c, d], np.float32)


def ring_walls(sp, ring, yb, yt, alb, win, bay, st, yref, an, u0=0.0):
    """Walls of one ring (closed coords, n x 2) from yb to yt. Outside is to the right of a counter-clockwise exterior
    in (x, z): the normal is (dz, 0, -dx). Returns the length used."""
    a = np.asarray(ring[:-1], np.float64)
    b = np.asarray(ring[1:], np.float64)
    d = b - a
    L = np.hypot(d[:, 0], d[:, 1])
    k = L > 0.05
    if not k.any() or yt - yb < 0.05:
        return u0
    a, b, d, L = a[k], b[k], d[k], L[k]
    n = np.stack([d[:, 1] / L, np.zeros(len(L)), -d[:, 0] / L], axis=1)
    m = len(L)
    nb = np.minimum(L / bay, UV_U - 2.0)            # bays along each wall (a wall of more than 62 bays gets wider ones)
    ua = np.zeros(m)
    for i in range(m):                              # the phase runs on round the corner, the whole bays are dropped
        ua[i] = u0 % 1.0
        u0 = ua[i] + nb[i]
    ub = ua + nb
    yb_, yt_ = np.full(m, yb), np.full(m, yt)
    A = np.stack([a[:, 0], yb_, a[:, 1]], 1)
    B = np.stack([b[:, 0], yb_, b[:, 1]], 1)
    C = np.stack([b[:, 0], yt_, b[:, 1]], 1)
    Dd = np.stack([a[:, 0], yt_, a[:, 1]], 1)
    P = np.stack([A, C, B, A, Dd, C], axis=1).reshape(-1, 3)
    vb, vt = (yb - yref) / st, (yt - yref) / st
    vb, vt = (min(max(vb, UV_V0), UV_V0 + UV_V) - UV_V0) / UV_V, (min(max(vt, UV_V0), UV_V0 + UV_V) - UV_V0) / UV_V
    uvA = np.stack([ua / UV_U, np.full(m, vb)], 1)
    uvB = np.stack([ub / UV_U, np.full(m, vb)], 1)
    uvC = np.stack([ub / UV_U, np.full(m, vt)], 1)
    uvD = np.stack([ua / UV_U, np.full(m, vt)], 1)
    UV = np.stack([uvA, uvC, uvB, uvA, uvD, uvC], axis=1).reshape(-1, 2)
    # the light is asked a little above the ground and a little under the eave (NaN: filled with the ground later)
    PL = P.copy()
    low = np.isclose(PL[:, 1], yb)
    PL[low, 1] = np.nan
    PL[~low, 1] = yt - 0.4
    sp.add(P, np.repeat(n, 6, axis=0), alb, win, UV, an, PL)
    return float(u0)


def solid_mesh(sp, s, far):
    """One solid (a building, or a building:part) as walls and a roof."""
    poly = s['poly']
    tol = 1.2 if far else 0.25
    g = poly.simplify(tol, preserve_topology=True)
    if g.is_empty or not g.is_valid or g.geom_type != 'Polygon' or g.area < 0.5 * poly.area:
        g = poly
    if far and poly.area < 60:
        g = poly.minimum_rotated_rectangle
        if g.geom_type != 'Polygon':
            return
    g = orient(g, 1.0)
    ye, yt, yb, shape = s['eave'], s['top'], s['bot'], s['shape']
    rise = yt - ye
    if far and shape == 'pitched':                     # a lid half way up the roof
        ye, rise, shape = ye + 0.5 * rise, 0.0, 'flat'
    if shape in ('point', 'dome', 'onion') and len(g.interiors):
        shape = 'flat'
    an, fac, roof = s['an'], s['fac'], s['roof']
    u = 0.0
    for ring in [g.exterior] + list(g.interiors):
        u = ring_walls(sp, np.asarray(ring.coords), yb, ye, fac, 1.0 if s['win'] else 0.0, s['bay'], s['st'], s['yref'], an, u)
    if s['lifted']:                                    # a part on stilts or over an arch: closed underneath
        T = cdt(g)
        if len(T):
            P, N = up_tris(T, np.full((len(T), 3), yb))
            P = P.reshape(-1, 3, 3)[:, [0, 2, 1]].reshape(-1, 3)
            sp.add(P, np.array([0, -1.0, 0]), fac * 0.7, 0.0, None, an)
    if shape == 'flat' or rise < 0.25:
        T = cdt(g)
        if len(T):
            P, N = up_tris(T, np.full((len(T), 3), ye))
            sp.add(P, N, roof, 0.0, None, an)
        return
    if shape in ('point', 'dome', 'onion'):
        ring = np.asarray(g.exterior.coords)[:-1]
        c = g.centroid
        k = 5 if shape in ('dome', 'onion') else 1
        prev = np.stack([ring[:, 0], np.full(len(ring), ye), ring[:, 1]], 1)
        for step in range(1, k + 1):
            f = step / k
            if shape == 'dome':
                rad, hh = math.cos(f * math.pi / 2), math.sin(f * math.pi / 2)
            elif shape == 'onion':
                rad, hh = (1.0 + 0.25 * math.sin(f * math.pi)) * (1 - f) ** 0.8, f
            else:
                rad, hh = 1 - f, f
            cur = np.stack([c.x + (ring[:, 0] - c.x) * rad, np.full(len(ring), ye + rise * hh), c.y + (ring[:, 1] - c.y) * rad], 1)
            a, b = prev, np.roll(prev, -1, 0)
            cc, d = np.roll(cur, -1, 0), cur
            P = np.stack([a, cc, b, a, d, cc], axis=1).reshape(-1, 3, 3)       # as the walls: outward
            n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
            ln = np.linalg.norm(n, axis=1)
            ok = ln > 1e-7
            n[ok] /= ln[ok][:, None]
            sp.add(P[ok].reshape(-1, 3), np.repeat(n[ok], 3, axis=0), roof, 0.0, None, an)
            prev = cur
        return
    # pitched: an inset mansard, the slope from the footprint to the footprint shrunk by d
    d = min(4.0, max(1.0, rise * 0.9))
    inner = None
    for dd in (d, d * 0.6, d * 0.35):
        q = g.buffer(-dd, join_style=2)
        if not q.is_empty and q.area > 1.0:
            inner, d = q, dd
            break
    if inner is None:
        T = cdt(g)
        if len(T):
            P, N = up_tris(T, np.full((len(T), 3), ye + 0.4 * rise))
            sp.add(P, N, roof, 0.0, None, an)
        return
    slope = g.difference(inner.buffer(0.01, join_style=2))
    bnd = g.boundary
    for part in shapely.get_parts(slope):
        if part.geom_type != 'Polygon' or part.area < 0.01:
            continue
        T = cdt(part)
        if not len(T):
            continue
        dist = shapely.distance(shapely.points(T.reshape(-1, 2)), bnd).reshape(-1, 3)
        P, N = up_tris(T, ye + rise * np.minimum(1.0, dist / d))
        sp.add(P, N, roof, 0.0, None, an)
    for part in shapely.get_parts(inner):
        if part.geom_type != 'Polygon':
            continue
        T = cdt(part)
        if len(T):
            P, N = up_tris(T, np.full((len(T), 3), ye + rise))
            sp.add(P, N, roof, 0.0, None, an)


# ------------------------------------------------------------------ bridges and trees
DECK_TOP, DECK_SIDE, DECK_STEEL, PIER = np.array([0.085, 0.085, 0.09]), np.array([0.27, 0.26, 0.245]), np.array([0.15, 0.19, 0.18]), np.array([0.24, 0.235, 0.22])


def face(sp, a, b, c, d, n, alb, an):
    """A quad a, b, c, d (in order round it) that faces along n."""
    P = np.array([a, b, c, a, c, d], np.float64)
    n = np.asarray(n, np.float64)
    if np.cross(P[1] - P[0], P[2] - P[0]) @ n < 0:
        P = P[[0, 2, 1, 3, 5, 4]]
    sp.add(P, n / (np.linalg.norm(n) or 1.0), alb, 0.0, None, an)


def deck_mesh(sp, seg, an, ground_y):
    """One stretch of a bridge deck: (x0, z0, y0, x1, z1, y1, width, kind, nx0, nz0, nx1, nz1, pier): the top, the
    underside, the sides with a parapet, and a pier where the deck is high and the stretch carries one."""
    x0, z0, y0, x1, z1, y1, w, kind = seg[:8]
    nx0, nz0, nx1, nz1 = seg[8:12]
    T, Pp = (1.0, 0.0) if kind == 0 else (1.4, 0.3)       # no parapet on a road: its lanes and paths are decks side by side
    side = DECK_SIDE if kind == 0 else DECK_STEEL
    L0, R0 = (x0 + nx0 * w / 2, z0 + nz0 * w / 2), (x0 - nx0 * w / 2, z0 - nz0 * w / 2)
    L1, R1 = (x1 + nx1 * w / 2, z1 + nz1 * w / 2), (x1 - nx1 * w / 2, z1 - nz1 * w / 2)
    v = lambda p, y: (p[0], y, p[1])  # noqa: E731
    up, dn = (0, 1.0, 0), (0, -1.0, 0)
    nL = np.array([nx0, 0, nz0])
    face(sp, v(L0, y0), v(L1, y1), v(R1, y1), v(R0, y0), up, DECK_TOP, an)
    face(sp, v(L0, y0 - T), v(L1, y1 - T), v(R1, y1 - T), v(R0, y0 - T), dn, side * 0.7, an)
    face(sp, v(L0, y0 - T), v(L1, y1 - T), v(L1, y1 + Pp), v(L0, y0 + Pp), nL, side, an)
    face(sp, v(R0, y0 - T), v(R1, y1 - T), v(R1, y1 + Pp), v(R0, y0 + Pp), -nL, side, an)
    if Pp > 0:
        face(sp, v(L0, y0), v(L1, y1), v(L1, y1 + Pp), v(L0, y0 + Pp), -nL, side, an)
        face(sp, v(R0, y0), v(R1, y1), v(R1, y1 + Pp), v(R0, y0 + Pp), nL, side, an)
    if seg[12] > 0.5 and y0 - T - ground_y > 3.0:
        dx, dz = x1 - x0, z1 - z0
        ln = math.hypot(dx, dz) or 1.0
        tx, tz = dx / ln * 1.2, dz / ln * 1.2
        hw = max(0.8, w / 2 - 0.8)
        c = [(x0 + nx0 * hw - tx, z0 + nz0 * hw - tz), (x0 + nx0 * hw + tx, z0 + nz0 * hw + tz),
             (x0 - nx0 * hw + tx, z0 - nz0 * hw + tz), (x0 - nx0 * hw - tx, z0 - nz0 * hw - tz)]
        yb, yt = ground_y - 0.5, y0 - T
        for i in range(4):
            a, b = c[i], c[(i + 1) % 4]
            out = ((a[0] + b[0]) / 2 - x0, 0, (a[1] + b[1]) / 2 - z0)
            face(sp, v(a, yb), v(b, yb), v(b, yt), v(a, yt), out, PIER, an)


TRUNK, LEAF = np.array([0.10, 0.075, 0.055]), np.array([0.050, 0.085, 0.030])


def crown(sp, x, z, y0, y1, r, an, col, sides, rot, top=None):
    """A tree's crown: a point at y0, a ring of radius r, and a point at y1; top = (height share, radius share) puts a
    second ring between, for a round crown. Flat faces, so the sun's side and the shaded side differ."""
    a = rot + np.arange(sides) * (2 * math.pi / sides)
    cs, sn = np.cos(a), np.sin(a)
    h = y1 - y0
    A = np.stack([x + cs * r, np.full(sides, y0 + 0.42 * h), z + sn * r], 1)
    An = np.roll(A, -1, 0)
    bot, apex = np.broadcast_to(np.array([x, y0, z]), A.shape), np.broadcast_to(np.array([x, y1, z]), A.shape)
    F = [np.stack([A, An, bot], 1)]
    if top:
        B = np.stack([x + cs * r * top[1], np.full(sides, y0 + top[0] * h), z + sn * r * top[1]], 1)
        Bn = np.roll(B, -1, 0)
        F += [np.stack([A, An, Bn], 1), np.stack([A, Bn, B], 1), np.stack([B, Bn, apex], 1)]
    else:
        F.append(np.stack([A, An, apex], 1))
    P = np.concatenate(F)
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    fl = (n * (P.mean(1) - np.array([x, y0 + 0.5 * h, z]))).sum(1) < 0
    P[fl] = P[fl][:, [0, 2, 1]]
    n[fl] = -n[fl]
    n /= np.maximum(np.linalg.norm(n, axis=1), 1e-7)[:, None]
    sp.add(P.reshape(-1, 3), np.repeat(n, 3, axis=0), col, 0, None, an)


def tree_mesh(sp, x, z, y, kind, an, u, far):
    """kind 0: a tree of OSM's (a street, a park): a round crown on a trunk, 30 triangles. kind 1: a crown in a wood,
    no trunk, 10 triangles near and 16 far (far: fewer and bigger, build_fjarr main)."""
    leaf = LEAF * (0.75 + 0.5 * u)
    rot = u * 6.283
    if kind < 0.5:
        r, h = 2.9 + 1.5 * u, 8.0 + 4.0 * u
        crown(sp, x, z, y + 0.24 * h, y + h, r, an, leaf, 6, rot, top=(0.80, 0.66))
        t = 0.22
        tri = [(x + t, z), (x - t * 0.5, z + t * 0.87), (x - t * 0.5, z - t * 0.87)]
        for i in range(3):
            a, b = tri[i], tri[(i + 1) % 3]
            out = ((a[0] + b[0]) / 2 - x, 0, (a[1] + b[1]) / 2 - z)
            face(sp, (a[0], y - 0.3, a[1]), (b[0], y - 0.3, b[1]), (b[0], y + 0.3 * h, b[1]), (a[0], y + 0.3 * h, a[1]), out, TRUNK, an)
    elif far:
        crown(sp, x, z, y + 1.0, y + 14.0 + 5.0 * u, 13.0 + 4.0 * u, an, leaf * 0.9, 4, rot, top=(0.78, 0.6))
    else:
        crown(sp, x, z, y + 1.5, y + 12.0 + 6.0 * u, 6.0 + 2.5 * u, an, leaf * 0.9, 5, rot)


# ================================================================== the buildings as solids
STONE_CITY = {'Gamla stan', 'Riddarholmen', 'Norrmalm', 'Vasastaden', 'Östermalm', 'Kungsholmen', 'Södermalm'}


def load_solids(Lr):
    """Every building of the data as one or more solids, with its height, roof and colours and where each came from."""
    raw = json.load(open(os.path.join(W.OSM, 'derived', 'buildings.json')))
    fetched = set(osmdata.cells_on_disk())
    water = unary_union([Polygon(p[0], p[1:]) for p in json.load(open(os.path.join(W.OSM, 'derived', 'water.json')))['polygons']]).buffer(0)
    shapely.prepare(water)
    names = [None] + [d['name'] for d in W.DISTRICTS]
    rep = dict(in_data=len(raw['buildings']), outside_fetched=0, boats=0, underground=0, bridges_as_buildings=0, empty=0)
    B = []
    for b in raw['buildings']:
        c = b['c']
        if W.block_of(c[0], c[1]) not in fetched:
            rep['outside_fetched'] += 1
            continue
        t = b['tags']
        bt = t.get('building', 'yes')
        polys = []
        for rings in b['rings']:
            if len(rings[0]) < 4:
                continue
            g = Polygon(rings[0], [r for r in rings[1:] if len(r) >= 4])
            if not g.is_valid:
                g = g.buffer(0)
            polys += [q for q in (g.geoms if g.geom_type == 'MultiPolygon' else [g]) if q.geom_type == 'Polygon' and q.area > 0.5]
        rec = dict(id=b['id'], tags=t, bt=bt, c=c, bit=tuple(b['bit']), district=names[b['district']], polys=polys,
                   area=sum(q.area for q in polys), skip=None)
        rec['in_water'] = bool(shapely.contains_xy(water, c[0], c[1]))
        ly = R.fnum(t.get('layer'))
        if bt in R.BOATS:
            rec['skip'] = 'boat'
            rep['boats'] += 1
        elif t.get('location') == 'underground' or (ly is not None and ly < 0 and bt not in ('yes', 'apartments')):
            rec['skip'] = 'underground'
            rep['underground'] += 1
        elif bt == 'bridge':
            rec['skip'] = 'bridge'
            rep['bridges_as_buildings'] += 1
        elif not polys:
            rec['skip'] = 'empty'
            rep['empty'] += 1
        B.append(rec)
    rep['in_fetched'] = len(B)
    rep['in_districts'] = sum(1 for b in B if b['district'])
    rep['point_in_water'] = sum(1 for b in B if b['in_water'])
    rep['point_in_water_boats'] = sum(1 for b in B if b['in_water'] and b['skip'] == 'boat')
    live = [b for b in B if not b['skip']]

    # ---- the ground under each house
    for b in live:
        xs = np.concatenate([np.asarray(q.exterior.coords)[:, 0] for q in b['polys']] + [[b['c'][0]]])
        zs = np.concatenate([np.asarray(q.exterior.coords)[:, 1] for q in b['polys']] + [[b['c'][1]]])
        h = hojd.sample(xs, zs) - REF_M
        h = h[np.isfinite(h)]
        if len(h) == 0:
            h = np.array([LAND_MIN])
        h = np.maximum(h, LAND_MIN)
        b['gmin'], b['gref'] = float(h.min()), float(np.median(h))
        if b['in_water']:
            b['gmin'] = b['gref'] = LAND_MIN + 0.2

    # ---- building:part: which house a part belongs to
    tree = STRtree([unary_union(b['polys']) if len(b['polys']) > 1 else b['polys'][0] for b in live])
    for b in live:
        b['parts'] = []
    orphans = []
    for pid, t, wkb in Lr['parts']:
        g = shapely.from_wkb(wkb)
        for q in (g.geoms if g.geom_type == 'MultiPolygon' else [g]):
            if q.geom_type != 'Polygon' or q.area < 0.5:
                continue
            rp = q.representative_point()
            own = None
            for k in tree.query(rp, predicate='within'):
                own = live[int(k)]
                break
            if own is None:
                for k in tree.query(q, predicate='intersects'):
                    cand = live[int(k)]
                    if sum(p.intersection(q).area for p in cand['polys']) > 0.5 * q.area:
                        own = cand
                        break
            if own is None:
                orphans.append((pid, t, q))
                continue
            own['parts'].append(dict(id=pid, tags=t, poly=q))
    rep['parts_in_data'] = len(Lr['parts'])
    rep['parts_without_house'] = len(orphans)

    # ---- heights: tag, storeys, kind, neighbours
    rows = []
    for b in live:
        t = b['tags']
        b['kl'] = R.klass(b['bt'])
        b['h_tag'], b['lv_tag'] = R.fnum(t.get('height')), R.fnum(t.get('building:levels'))
        if b['h_tag'] is not None and not (1.5 <= b['h_tag'] <= 250):
            b['h_tag'] = None
        if b['lv_tag'] is not None and not (0 <= b['lv_tag'] <= 60):
            b['lv_tag'] = None
        rows.append((b['lv_tag'], b['h_tag'], b['kl']))
    table, table_n = R.calibrate(rows)
    rep['levels_to_height'] = {str(k): dict(top_m=round(v, 1), houses=table_n[k]) for k, v in sorted(table.items())}
    for b in live:
        # a height that is the tower's: some part reaches it while the parts cover little of the footprint
        part_area = sum(p['poly'].area for p in b['parts'])
        b['part_cover'] = part_area / max(b['area'], 1e-6)
        tower = False
        if b['h_tag'] is not None and b['parts'] and b['part_cover'] < 0.6:
            hp = [R.fnum(p['tags'].get('height')) for p in b['parts']]
            tower = any(h is not None and h >= 0.9 * b['h_tag'] for h in hp)
        if b['h_tag'] is not None and not tower:
            b['top'], b['src'] = b['h_tag'], 'height'
        elif b['lv_tag'] is not None:
            b['top'], b['src'] = R.top_from_levels(b['lv_tag'], b['kl'], table), 'levels'
        else:
            dl = R.default_levels(b['bt'], b['area'])
            if dl is not None:
                b['top'], b['src'] = R.top_from_levels(dl, b['kl'], table), 'kind'
            else:
                b['top'], b['src'] = None, None
    known = [b for b in live if b['src'] in ('height', 'levels') and b['kl'] == 'urban' and b['area'] >= 80]
    kd = cKDTree(np.array([b['c'] for b in known]))
    ktop = np.array([b['top'] for b in known])
    dmed = {}
    for b in known:
        dmed.setdefault(b['district'], []).append(b['top'])
    dmed = {k: float(np.median(v)) for k, v in dmed.items()}
    for b in live:
        if b['top'] is None:
            dd, ii = kd.query(b['c'], k=12, distance_upper_bound=150.0)
            ok = np.isfinite(dd)
            if ok.sum() >= 3:
                b['top'], b['src'] = float(np.median(ktop[ii[ok]])), 'neighbours'
            elif b['area'] < 200 and b['district'] not in STONE_CITY:
                b['top'], b['src'] = R.top_from_levels(2 if b['area'] > 70 else 1, 'small', table), 'kind'      # a villa or a shed out in the margin
            else:
                b['top'], b['src'] = dmed.get(b['district'], 12.0), 'district'
        if b['src'] in ('neighbours', 'district'):
            b['top'] = min(b['top'], 3.0 + 0.12 * b['area'])        # a shed among six-storey houses is still a shed
        if b['in_water'] and b['src'] in ('neighbours', 'district'):
            b['top'], b['src'] = min(b['top'], 4.0), 'kind'

    # ---- era, roof, colours; the solids
    S = []
    src_n = {}
    roof_n, fac_n, rc_n, era_n, mode_n = {}, {}, {}, {}, {}
    hus = {}

    def count(d, k):
        d[k] = d.get(k, 0) + 1

    def make(b, poly, t, top, ground_ref, gmin, base, oid, own_fac=None, own_roof=None, era=None, kl=None, lv=None):
        era = era or b['era']
        kl = kl or b['kl']
        shape, rise, rsrc = R.roof_of(oid, t, era, kl, max(top - base, 1.0), lv, width=math.sqrt(max(poly.area, 1.0)))
        rise = min(rise, max(top - base - 1.0, 0.0))
        fac, fsrc = R.facade_of(oid, t, era) if (own_fac is None or R.colour(t.get('building:colour')) or t.get('building:material')) else (own_fac, 'house')
        roof, csrc = R.roofcol_of(oid, t, era, shape) if (own_roof is None or R.colour(t.get('roof:colour')) or t.get('roof:material')) else (own_roof, 'house')
        datum = gmin if t is b['tags'] and b.get('src') == 'height' else ground_ref
        ytop = datum + top
        yeave = ytop - rise
        wall_h = max(yeave - datum - base, 1.0)
        lv_eff = max(1.0, lv if (lv and lv >= 1) else round(wall_h / 3.4), math.ceil(wall_h / 6.0))
        s = dict(oid=b['id'], poly=poly, bot=(datum + base) if base > 0.5 else gmin - 0.6, yref=datum + base, eave=max(yeave, datum + base + 0.5),
                 top=ytop, lifted=base > 0.5, shape=shape, fac=lin(fac) * FAC_GAIN, roof=lin(roof), win=R.has_windows(t, top - base),
                 st=wall_h / lv_eff, bay=2.7 + 0.8 * R.rnd(oid, 'bay'), bit=b['bit'], jit=(R.rnd(b['id'], 'ax'), R.rnd(b['id'], 'az')),
                 orphan=bool(b.get('orphan')))
        s['top'] = max(s['top'], s['eave'])
        S.append(s)
        return shape, rsrc, fac, fsrc, roof, csrc, s

    for b in live:
        t = b['tags']
        b['era'], esrc = R.era_of(b['id'], t, b['district'], b['lv_tag'])
        count(era_n, f"{b['era']} ({esrc})")
        count(src_n, b['src'])
        use_outline = not (b['parts'] and b['part_cover'] >= 0.6)
        count(mode_n, 'outline' if not b['parts'] else ('parts' if not use_outline else 'outline+parts'))
        base = R.fnum(t.get('min_height')) or 0.0
        top_y = -1e9
        info = None
        if use_outline:
            for poly in b['polys']:
                gref_p, gmin_p = b['gref'], b['gmin']
                if len(b['polys']) > 1 and not b['in_water']:
                    # a house of several separate bodies (a relation): each stands on its own ground
                    e = np.asarray(poly.exterior.coords)
                    g = hojd.sample(e[:, 0], e[:, 1]) - REF_M
                    g = np.maximum(g[np.isfinite(g)], LAND_MIN)
                    if len(g):
                        gref_p, gmin_p = float(np.median(g)), float(g.min())
                info = make(b, poly, t, b['top'], gref_p, gmin_p, base, b['id'], lv=b['lv_tag'])
                top_y = max(top_y, info[6]['top'])
        own_fac, own_roof = R.facade_of(b['id'], t, b['era'])[0], None
        for p in b['parts']:
            pt = p['tags']
            ph, plv = R.fnum(pt.get('height')), R.fnum(pt.get('building:levels'))
            pbase = R.fnum(pt.get('min_height'))
            if pbase is None:
                pbase = (R.fnum(pt.get('building:min_level')) or 0.0) * 3.2
            if ph is not None and 1.0 <= ph <= 250:
                ptop = ph
            elif plv is not None:
                ptop = pbase + R.top_from_levels(plv, b['kl'], table)
            else:
                ptop = b['top']
            ptop = max(ptop, pbase + 1.0)
            tt = dict(t)
            for k in ('roof:shape', 'roof:height', 'roof:levels', 'roof:colour', 'roof:material', 'building:colour', 'building:material', 'height', 'min_height'):
                tt.pop(k, None)
            tt.update(pt)
            tt['building'] = b['bt']
            pi = make(b, p['poly'], tt, ptop, b['gmin'], b['gmin'], pbase, p['id'], own_fac=own_fac, lv=plv)
            top_y = max(top_y, pi[6]['top'])
            if info is None:
                info = pi
        if info is None:
            continue
        count(roof_n, f'{info[0]} ({info[1]})')
        count(fac_n, info[3])
        count(rc_n, info[5])
        hus[b['id']] = dict(bit=list(b['bit']), c=[round(b['c'][0], 1), round(b['c'][1], 1)], ground=round(b['gmin'], 2), eave=round(info[6]['eave'], 2),
                            top=round(top_y, 2), h_src=b['src'], roof=info[0], roof_src=info[1], fac_src=info[3], roofcol_src=info[5],
                            parts=len(b['parts']), district=b['district'], h_tag=b['h_tag'], lv_tag=b['lv_tag'])
    # Parts with no building round them (Kaknästornet is sixteen parts and no building), and the towers and chimneys
    # that are no buildings in OSM: drawn as they are tagged, where they have a height. They are not among the
    # data's buildings and are counted apart.
    drawn = 0
    for pid, pt, q in orphans:
        ph, plv = R.fnum(pt.get('height')), R.fnum(pt.get('building:levels'))
        pbase = R.fnum(pt.get('min_height'))
        if pbase is None:
            pbase = (R.fnum(pt.get('building:min_level')) or 0.0) * 3.2
        if ph is None and plv is None:
            continue
        ptop = ph if ph is not None else pbase + R.top_from_levels(plv, 'urban', table)
        rp = q.representative_point()
        if not (1.0 <= ptop <= 250) or ptop <= pbase + 0.3 or W.block_of(rp.x, rp.y) not in fetched:
            continue
        c = np.asarray(q.exterior.coords)
        g = hojd.sample(np.append(c[:, 0], rp.x), np.append(c[:, 1], rp.y)) - REF_M
        g = g[np.isfinite(g)]
        gmin = float(max(g.min(), LAND_MIN)) if len(g) else LAND_MIN
        tower = pt.get('man_made') in TOWERS or (ptop > 60 and q.area < 500)
        tt = dict(pt)
        tt['building'] = 'tower' if tower else 'yes'
        if pt.get('man_made') == 'chimney' and not (R.colour(pt.get('building:colour')) or pt.get('building:material')):
            tt['building:material'] = 'concrete'
        fake = dict(id=pid, tags=tt, bit=(int(math.floor(rp.x / BIT)), int(math.floor(rp.y / BIT))), src=None, orphan=True)
        make(fake, q, tt, ptop, gmin, gmin, pbase, pid, era='modern', kl='urban', lv=plv)
        drawn += 1
    rep['parts_without_house_drawn'] = drawn
    rep.update(built=len(hus), built_in_districts=sum(1 for v in hus.values() if v['district']), solids=len(S),
               height_source=src_n, roof=roof_n, facade_colour_source=fac_n, roof_colour_source=rc_n, era=era_n, shape_from=mode_n,
               in_water_built=sum(1 for b in live if b['in_water']))
    return S, hus, rep, water


# The deck's height over the fairway, m over the sea (RH2000), of the bridges whose ends lie far below their crown:
# the sailing clearance (Västerbron 26 m, Tranebergsbron 25.2 m, Liljeholmsbron 15.5 m: docs/innerstad-fjarr.md on
# the sources) plus the deck's own depth. Every other bridge runs evenly between the ground at its ends.
CROWNS = {'Västerbron': 30.0, 'Tranebergsbron': 28.5, 'Liljeholmsbron': 17.5}


def crown_profiles(br, nodes, water):
    """(node id -> deck height, node id -> profile, the profiles as (line, height along it)), for the nodes of any
    bridge way within 24 m of a bridge in CROWNS."""
    from shapely.ops import linemerge
    out, which, profs = {}, {}, []
    ids = list(nodes)
    P = shapely.points(np.array([nodes[k] for k in ids]))
    for name, crown in CROWNS.items():
        ways = [LineString(b['pts']) for b in br if b['name'] == name and b['kind'] == 'road']
        if not ways:
            continue
        merged = linemerge(ways)
        line = max(shapely.get_parts(merged), key=lambda g: g.length)
        Lt = line.length
        ss = np.arange(0.0, Lt, 4.0)
        pts = np.array([line.interpolate(float(v)).coords[0] for v in ss])
        wet = shapely.contains_xy(water, pts[:, 0], pts[:, 1])
        best, i = (0, 0), 0
        while i < len(wet):             # the longest stretch over water: the fairway
            j = i
            while j < len(wet) and wet[j]:
                j += 1
            if j - i > best[1] - best[0]:
                best = (i, j)
            i = max(j, i + 1)
        if best[1] == best[0]:
            continue
        sc = float(ss[(best[0] + best[1] - 1) // 2])
        g = hojd.sample(pts[[0, -1], 0], pts[[0, -1], 1]) - REF_M
        y0, y1 = [(max(float(v), LAND_MIN) if np.isfinite(v) else LAND_MIN) + 0.25 for v in g]
        rise = max(0.0, crown - REF_M - (y0 + (y1 - y0) * sc / Lt))
        cp = line.interpolate(sc)
        log(f'  krön {name}: vid ({cp.x:.0f}, {cp.y:.0f}), {sc:.0f} m av {Lt:.0f} m, däcket {crown - REF_M:.1f} m i spelets höjd, ändarna {y0:.1f} och {y1:.1f}')
        def height(v, y0=y0, y1=y1, Lt=Lt, sc=sc, rise=rise):
            bump = math.sin(0.5 * math.pi * v / sc) ** 2 if v < sc else math.sin(0.5 * math.pi * (Lt - v) / max(Lt - sc, 1.0)) ** 2
            return y0 + (y1 - y0) * v / Lt + rise * bump

        near = shapely.distance(P, line) < 24.0
        for k, on, q in zip(ids, near, P):
            if on:
                out[k] = height(float(line.project(q)))
                which[k] = len(profs)
        profs.append((line, height))
    return out, which, profs


def bridge_segments(Lr, water):
    """The decks: each bridge way cut into stretches of at most 16 m with a height at both ends. The heights: where a
    bridge meets a way on the ground it has the ground's height, and between such points the height runs evenly
    along the deck (the height model has no bridges and OSM no heights for them)."""
    br = Lr['bridges']
    nodes, adj = {}, {}
    for b in br:
        for k, p in zip(b['nodes'], b['pts']):
            nodes[k] = p
        for a, c, pa, pc in zip(b['nodes'], b['nodes'][1:], b['pts'], b['pts'][1:]):
            L = math.hypot(pc[0] - pa[0], pc[1] - pa[1]) or 0.01
            adj.setdefault(a, []).append((c, L))
            adj.setdefault(c, []).append((a, L))
    ids = list(nodes)
    P = np.array([nodes[k] for k in ids])
    g = hojd.sample(P[:, 0], P[:, 1]) - REF_M
    g = np.where(np.isfinite(g), np.maximum(g, LAND_MIN), LAND_MIN)
    gy = dict(zip(ids, g.tolist()))
    anchor = {k for k in ids if k in Lr['ground_nodes'] or len(adj.get(k, [])) <= 1}
    y = {k: gy[k] + 0.25 for k in ids}
    prof, which, profs = crown_profiles(br, nodes, water)
    y.update(prof)
    anchor |= set(prof)
    free = [k for k in ids if k not in anchor]
    for _ in range(600):
        mx = 0.0
        for k in free:
            sw = sum(1 / L for _, L in adj[k])
            v = sum(y[c] / L for c, L in adj[k]) / sw
            mx = max(mx, abs(v - y[k]))
            y[k] = v
        if mx < 0.002:
            break
    segs = []
    for b in br:
        pts = np.array(b['pts'], np.float64)
        ys = np.array([max(y[k], gy[k] + 0.25) for k in b['nodes']])
        d = np.diff(pts, axis=0)
        L = np.hypot(d[:, 0], d[:, 1])
        ok = L > 0.01
        if not ok.any():
            continue
        t = np.zeros_like(pts)
        dn = d / np.maximum(L, 1e-6)[:, None]
        t[:-1] += dn
        t[1:] += dn
        t /= np.maximum(np.hypot(t[:, 0], t[:, 1]), 1e-6)[:, None]
        nrm = np.stack([-t[:, 1], t[:, 0]], 1)
        # a mitre: wider where the deck bends, at most twice
        cosh = np.ones(len(pts))
        cosh[1:-1] = np.clip((dn[:-1] * t[1:-1]).sum(1), 0.5, 1.0)
        nrm /= cosh[:, None]
        run = 0.0
        for i in range(len(L)):
            if L[i] <= 0.01:
                continue
            k = max(1, int(math.ceil(L[i] / 16.0)))
            for j in range(k):
                a, c = j / k, (j + 1) / k
                p0, p1 = pts[i] + d[i] * a, pts[i] + d[i] * c
                n0, n1 = nrm[i] + (nrm[i + 1] - nrm[i]) * a, nrm[i] + (nrm[i + 1] - nrm[i]) * c
                y0, y1 = ys[i] + (ys[i + 1] - ys[i]) * a, ys[i] + (ys[i + 1] - ys[i]) * c
                ka, kb = b['nodes'][i], b['nodes'][i + 1]
                if ka in which and which.get(kb) == which[ka]:     # along a crowned bridge: its curve, not a straight line between two far nodes
                    line, height = profs[which[ka]]
                    y0, y1 = height(float(line.project(shapely.Point(p0)))), height(float(line.project(shapely.Point(p1))))
                pier = 1.0 if int(run / 36.0) != int((run + L[i] / k) / 36.0) else 0.0
                run += L[i] / k
                segs.append((p0[0], p0[1], y0, p1[0], p1[1], y1, b['w'], 0 if b['kind'] == 'road' else 1, n0[0], n0[1], n1[0], n1[1], pier))
    return np.array(segs, np.float64) if segs else np.zeros((0, 13))


# ================================================================== one far piece and its near pieces
G = {}      # what the workers share (set before the pool forks)


def box_of(x0, z0, size):
    return box(x0, z0, x0 + size, z0 + size)


def height_field(gr, x0, z0, x1, z1, sol_idx):
    """Ground and houses on a 2 m lattice, for the shadows."""
    c = 2.0
    w, h = int((x1 - x0) / c), int((z1 - z0) / c)
    xs = x0 + (np.arange(w) + 0.5) * c
    zs = z0 + (np.arange(h) + 0.5) * c
    XX, ZZ = np.meshgrid(xs, zs)
    base = gr.at(gr.Y, XX, ZZ).astype(np.float32)
    im = Image.fromarray(base.copy(), 'F')
    dr = ImageDraw.Draw(im)
    holes = Image.new('L', (w, h), 0)
    dh = ImageDraw.Draw(holes)
    S = G['S']
    order = sorted(sol_idx, key=lambda k: S[k]['top'])
    for k in order:
        s = S[k]
        if s['lifted']:
            continue
        hh = float(s['eave'] + 0.5 * (s['top'] - s['eave']))
        px = (np.asarray(s['poly'].exterior.coords) - (x0, z0)) / c
        dr.polygon([tuple(p) for p in px], fill=hh)
        for r in s['poly'].interiors:
            if Polygon(r).area > 30:
                dh.polygon([tuple(p) for p in (np.asarray(r.coords) - (x0, z0)) / c], fill=1)
    Hf = np.asarray(im, np.float32).copy()
    hm = np.asarray(holes) > 0
    Hf[hm] = base[hm]
    return np.maximum(Hf, base)


def build_houses(x0, z0, size, far, gr, light):
    """The `hus` mesh of a piece: positions, colours, uv, anchors; and what went into it."""
    S, sp = G['S'], Soup()
    nb = size // BIT
    bi0, bj0 = int(x0 // BIT), int(z0 // BIT)
    sel = [k for k in G['S_by_piece'].get((int(x0 // PIECE), int(z0 // PIECE)), [])] if not far else \
          [k for pi in range(SUPER) for pj in range(SUPER) for k in G['S_by_piece'].get((int(x0 // PIECE) + pi, int(z0 // PIECE) + pj), [])]
    ids = set()
    for k in sel:
        s = S[k]
        s = dict(s)
        s['an'] = ((s['bit'][0] - bi0 + 0.25 + 0.5 * s['jit'][0]) / nb, (s['bit'][1] - bj0 + 0.25 + 0.5 * s['jit'][1]) / nb)
        solid_mesh(sp, s, far)
        if not s['orphan']:
            ids.add(s['oid'])
    n_house_tri = sum(len(p) for p in sp.P) // 3
    # bridge decks: by the bit of the stretch's middle
    D = G['DECKS']
    ndeck = 0
    if len(D):
        mx, mz = (D[:, 0] + D[:, 3]) / 2, (D[:, 1] + D[:, 4]) / 2
        m = (mx >= x0) & (mx < x0 + size) & (mz >= z0) & (mz < z0 + size)
        if m.any():
            gy = gr.at(gr.Y, D[m, 0], D[m, 1])
            for seg, g0, ax, az in zip(D[m], gy, mx[m], mz[m]):
                an = ((math.floor(ax / BIT) - bi0 + 0.5) / nb, (math.floor(az / BIT) - bj0 + 0.5) / nb)
                if far:
                    seg = seg.copy()
                    seg[12] = 0.0
                deck_mesh(sp, seg, an, max(float(g0), WATER_Y))
                ndeck += 1
    ntree = 0
    T = G['TREES_FAR'] if far else G['TREES']
    m = (T[:, 0] >= x0) & (T[:, 0] < x0 + size) & (T[:, 1] >= z0) & (T[:, 1] < z0 + size)
    if m.any():
        tx, tz, tk = T[m, 0], T[m, 1], T[m, 2]
        ty = np.maximum(gr.at(gr.Y, tx, tz), LAND_MIN)
        for x, z, y, k in zip(tx, tz, ty, tk):
            an = ((math.floor(x / BIT) - bi0 + 0.5) / nb, (math.floor(z / BIT) - bj0 + 0.5) / nb)
            tree_mesh(sp, x, z, y, k, an, R.rnd(f'{x:.1f},{z:.1f}', 't'), far)
            ntree += 1
    P, PL, N, A, Wn, UV, AN = sp.arrays()
    if len(P) == 0:
        return None, dict(houses=0, decks=0, trees=0)
    nan = np.isnan(PL[:, 1])
    if nan.any():
        PL = PL.copy()
        PL[nan, 1] = np.maximum(gr.at(gr.Y, PL[nan, 0], PL[nan, 2]), P[nan, 1]) + 1.5
    rad, frac = light.shade(PL, N, A)
    col = np.zeros((len(P), 4), np.float32)
    col[:, :3] = np.sqrt(np.clip(rad / COLOR_SCALE, 0, 1))
    col[:, 3] = np.clip(0.5 * (Wn > 0.5) + 0.49 * frac, 0.012, 1.0)
    out = dict(P=P, C=col, UV=AN) if far else dict(P=P, C=col, UV=UV, AN=AN)      # far: no windows, the anchor is TEXCOORD_0
    return out, dict(houses=len(ids), decks=ndeck, trees=ntree, house_tris=n_house_tri)


def build_ground(x0, z0, size, far, gr):
    """The `mark` mesh: the lattice, cut at the water and at the edge of the fetched data, with a skirt there."""
    g = G_FAR if far else G_NEAR
    nb = size // BIT
    bx = box_of(x0, z0, size)
    land = bx.intersection(G['FETCHED'])
    wl = [G['WATER_POLYS'][int(k)] for k in G['WATER_TREE'].query(bx)]
    if wl:
        wu = unary_union(wl)
        if far:
            wu = wu.simplify(2.0)
        land = land.difference(wu)
    if not land.is_valid:
        land = land.buffer(0)
    # only the faces: where the fetched area and the piece merely touch, the intersection is a line
    faces = [q for q in shapely.get_parts(land) if q.geom_type == 'Polygon' and q.area > 0.05]
    if not faces or sum(q.area for q in faces) < 1.0:
        return None, 0.0
    land = faces[0] if len(faces) == 1 else MultiPolygon(faces)
    hfun = gr.far if far else gr.near
    n = size // g
    ii, jj = np.meshgrid(np.arange(n), np.arange(n))
    cx0, cz0 = x0 + ii.ravel() * g, z0 + jj.ravel() * g
    cells = shapely.box(cx0, cz0, cx0 + g, cz0 + g)
    shapely.prepare(land)
    inside = shapely.contains(land, cells)
    touch = shapely.intersects(land, cells) & ~inside
    P, AN, MUL = [], [], []

    def anchors(xc, zc):
        return np.stack([(np.floor(xc / BIT) - x0 // BIT + 0.5) / nb, (np.floor(zc / BIT) - z0 // BIT + 0.5) / nb], 1)

    if inside.any():
        a, c = cx0[inside], cz0[inside]
        T = np.stack([np.stack([a, c], 1), np.stack([a + g, c], 1), np.stack([a + g, c + g], 1),
                      np.stack([a, c], 1), np.stack([a + g, c + g], 1), np.stack([a, c + g], 1)], axis=1).reshape(-1, 3, 2)
        ys = hfun(T[:, :, 0].ravel(), T[:, :, 1].ravel()).reshape(-1, 3)
        p, _ = up_tris(T, ys)
        P.append(p)
        AN.append(np.repeat(anchors(np.repeat(a, 2) + g / 2, np.repeat(c, 2) + g / 2), 3, axis=0))
        MUL.append(np.ones(len(p), np.float32))
    bnd = land.boundary
    edge = bnd.difference(bx.boundary.buffer(0.02))            # the shore and the data's edge, not the piece's own border
    have_edge = not edge.is_empty
    if have_edge:
        shapely.prepare(edge)
    sk = []
    if touch.any():
        parts = shapely.intersection(land, cells[touch])
        for geom, a, c in zip(parts, cx0[touch], cz0[touch]):
            for q in shapely.get_parts(geom):
                if q.geom_type != 'Polygon' or q.area < 0.02:
                    continue
                T = cdt(q)
                if not len(T):
                    continue
                flat = T.reshape(-1, 2)
                h = hfun(flat[:, 0], flat[:, 1])
                if have_edge:
                    on = shapely.distance(shapely.points(flat), edge) < 0.03
                    if on.any():       # a quay: the height just inside the edge, not the lattice's ramp to the water
                        hq = np.maximum(gr.at(gr.Ymax, flat[on, 0], flat[on, 1]), LAND_MIN)
                        h[on] = np.maximum(h[on], np.minimum(hq, h[on] + 2.5))
                    onr = on.reshape(-1, 3)
                    for e0, e1 in ((0, 1), (1, 2), (2, 0)):
                        m = onr[:, e0] & onr[:, e1]
                        if m.any():
                            mid = (T[m][:, e0] + T[m][:, e1]) / 2
                            mm = shapely.distance(shapely.points(mid), edge) < 0.03
                            hh = h.reshape(-1, 3)[m][mm]
                            Tm = T[m][mm]
                            for tri, hv in zip(Tm, hh):
                                sk.append((tri[e0], tri[e1], hv[e0], hv[e1], tri[3 - e0 - e1]))
                p, _ = up_tris(T, h.reshape(-1, 3))
                P.append(p)
                AN.append(np.broadcast_to(anchors(np.array([a + g / 2]), np.array([c + g / 2])), (len(p), 2)))
                MUL.append(np.ones(len(p), np.float32))
    # full cells whose side lies in the data's edge (the fetched blocks end on lattice lines)
    if have_edge and inside.any():
        near_edge = inside & (shapely.distance(cells, edge) < 0.03)
        for a, c in zip(cx0[near_edge], cz0[near_edge]):
            cor = [(a, c), (a + g, c), (a + g, c + g), (a, c + g)]
            for k in range(4):
                p0, p1 = np.array(cor[k]), np.array(cor[(k + 1) % 4])
                if shapely.distance(shapely.points([(p0 + p1) / 2]), edge)[0] < 0.03:
                    hv = hfun(np.array([p0[0], p1[0]]), np.array([p0[1], p1[1]]))
                    sk.append((p0, p1, hv[0], hv[1], np.array([a + g / 2, c + g / 2])))
    for p0, p1, h0, h1, inner in sk:
        q = np.array([[p0[0], h0, p0[1]], [p1[0], h1, p1[1]], [p1[0], SKIRT_Y, p1[1]], [p0[0], SKIRT_Y, p0[1]]])
        nrm = np.cross(q[1] - q[0], q[2] - q[0])
        out = np.array([(p0[0] + p1[0]) / 2 - inner[0], 0, (p0[1] + p1[1]) / 2 - inner[1]])
        tri = q[[0, 1, 2, 0, 2, 3]] if nrm @ out > 0 else q[[0, 2, 1, 0, 3, 2]]
        P.append(tri.astype(np.float32))
        mx, mz = (p0[0] + p1[0]) / 2 - out[0] * 1e-3, (p0[1] + p1[1]) / 2 - out[2] * 1e-3
        AN.append(np.broadcast_to(anchors(np.array([mx]), np.array([mz])), (6, 2)))
        MUL.append(np.full(6, 0.62, np.float32))
    if not P:
        return None, 0.0
    P = np.concatenate(P).astype(np.float32)
    mul = np.concatenate(MUL)
    col = np.ones((len(P), 4), np.float32)
    col[:, :3] = mul[:, None]
    col[:, 3] = 0.8
    return dict(P=P, C=col, UV=np.concatenate(AN).astype(np.float32)), float(land.area)


def px_poly(dr, g, x0, z0, k, fill):
    for q in (g.geoms if hasattr(g, 'geoms') else [g]):
        if q.geom_type != 'Polygon' or q.is_empty:
            continue
        dr.polygon([((x - x0) * k, (z - z0) * k) for x, z in q.exterior.coords], fill=fill)


def build_picture(x0, z0, size, far, gr, light, path):
    """The ground's picture: what the ground is (streets, squares, green, rock, rails, tree crowns, the houses'
    footprints) times the sun and the sky with the houses' shadows. Stored as sqrt(radiance / COLOR_SCALE)."""
    ss = 2
    n = TEX * ss
    k = n / size
    bx = box_of(x0, z0, size).buffer(20)
    im = Image.new('RGB', (n, n), C_LAND)
    dr = ImageDraw.Draw(im)
    Lt = G['LAND_TREE']
    idx = sorted(int(i) for i in Lt.query(bx))
    order = {'dirt': 0, 'railyard': 0, 'yard': 0, 'parking': 1, 'park': 2, 'cemetery': 2, 'allot': 2, 'sand': 3, 'rock': 3,
             'forest': 4, 'pitch': 5, 'square': 6}
    holes = []
    for i in sorted(idx, key=lambda i: order.get(G['LAND_KIND'][i], 2)):
        g = G['LAND_POLYS'][i]
        kind = G['LAND_KIND'][i]
        for q in (g.geoms if hasattr(g, 'geoms') else [g]):
            if q.geom_type != 'Polygon':
                continue
            if q.interiors:
                # holes: draw on a mask and paste
                mk = Image.new('L', (n, n), 0)
                dm = ImageDraw.Draw(mk)
                dm.polygon([((x - x0) * k, (z - z0) * k) for x, z in q.exterior.coords], fill=255)
                for r in q.interiors:
                    dm.polygon([((x - x0) * k, (z - z0) * k) for x, z in r.coords], fill=0)
                im.paste(GREEN[kind], (0, 0), mk)
                dr = ImageDraw.Draw(im)
            else:
                dr.polygon([((x - x0) * k, (z - z0) * k) for x, z in q.exterior.coords], fill=GREEN[kind])
    Rt = G['ROAD_TREE']
    ridx = [int(i) for i in Rt.query(bx)]
    roads = G['ROADS']

    def line(c, w, fill):
        if w * k < 0.6:
            return
        pts = [((x - x0) * k, (z - z0) * k) for x, z in c]
        dr.line(pts, fill=fill, width=max(1, int(round(w * k))), joint='curve')
        if w * k >= 3:
            r = w * k / 2
            for px, pz in (pts[0], pts[-1]):
                dr.ellipse((px - r, pz - r, px + r, pz + r), fill=fill)

    for i in ridx:                       # pavements and paths first
        hw, car, tot, c = roads[i]
        line(c, tot, C_PAVE if car > 0 or hw == 'pedestrian' else C_PATH)
    for i in ridx:                       # then the carriageways on top
        hw, car, tot, c = roads[i]
        if car > 0:
            line(c, car, C_ASPHALT)
    for i in (int(i) for i in G['RAIL_TREE'].query(bx)):
        rw, w, c = G['RAILS'][i]
        line(c, w, C_RAIL)
    T = G['TREES']
    m = (T[:, 0] >= x0 - 6) & (T[:, 0] < x0 + size + 6) & (T[:, 1] >= z0 - 6) & (T[:, 1] < z0 + size + 6) & (T[:, 2] < 0.5)
    for x, z in T[m, :2]:
        r = 3.0 * k
        dr.ellipse(((x - x0) * k - r, (z - z0) * k - r, (x - x0) * k + r, (z - z0) * k + r), fill=C_CROWN)
    S = G['S']
    under = Image.new('L', (n, n), 0)
    du = ImageDraw.Draw(under)
    for i in (int(i) for i in G['S_TREE'].query(bx)):
        if not S[i]['lifted']:
            px_poly(du, S[i]['poly'], x0, z0, k, 255)
    alb = (np.asarray(im.resize((TEX, TEX), Image.BOX), np.float32) / 255.0) ** 2.2
    # a grain, so that no surface is one flat colour, stronger in the woods
    rng = np.random.default_rng(abs(hash((int(x0), int(z0), far))) % (2 ** 32))
    green = (alb[:, :, 1] > alb[:, :, 0] * 1.12)
    alb *= (1 + (rng.random((TEX, TEX, 1)) - 0.5) * np.where(green, 0.30, 0.08)[:, :, None])
    c = size / TEX
    xs, zs = x0 + (np.arange(TEX) + 0.5) * c, z0 + (np.arange(TEX) + 0.5) * c
    XX, ZZ = np.meshgrid(xs, zs)
    YY = np.maximum(gr.at(gr.Y5, XX, ZZ), LAND_MIN)
    d = max(2.0, c)
    gxh = (gr.at(gr.Y5, XX + d, ZZ) - gr.at(gr.Y5, XX - d, ZZ)) / (2 * d)
    gzh = (gr.at(gr.Y5, XX, ZZ + d) - gr.at(gr.Y5, XX, ZZ - d)) / (2 * d)
    N = np.stack([-gxh, np.ones_like(gxh), -gzh], axis=2)
    N /= np.linalg.norm(N, axis=2)[:, :, None]
    P = np.stack([XX, YY, ZZ], axis=2).reshape(-1, 3)
    rad, _ = light.shade(P, N.reshape(-1, 3), alb.reshape(-1, 3), sheen=False)
    out = np.sqrt(np.clip(rad / COLOR_SCALE, 0, 1)).reshape(TEX, TEX, 3)
    # Under a house there is no light, and the picture's small copies (mip maps, seen along a street) would smear
    # that black out over the street. So what a house covers takes the colour of the open ground round it.
    m = ndimage.binary_dilation(np.asarray(under.resize((TEX, TEX), Image.BOX)) > 127)
    if m.any():
        w = (~m).astype(np.float32)
        den = ndimage.gaussian_filter(w, 5, mode='nearest')
        num = ndimage.gaussian_filter(out * w[:, :, None], sigma=(5, 5, 0), mode='nearest')
        mean = out[~m].mean(0) if (~m).any() else np.array([0.3, 0.3, 0.3], np.float32)
        fill = np.where(den[:, :, None] > 0.03, num / np.maximum(den, 1e-3)[:, :, None], mean[None, None, :])
        out[m] = fill[m]
    Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGB').save(path, 'WEBP', quality=84, method=6)
    return os.path.getsize(path)


def write_glb(path, meshes):
    """meshes: [(name, dict(P, C, UV[, AN]))]. Loose triangles; gltfpack welds and packs them."""
    bufs, views, accs, gm, nodes = [], [], [], [], []
    off = 0
    for name, m in meshes:
        attrs = {}
        for key, arr, typ in (('POSITION', m['P'], 'VEC3'), ('COLOR_0', m['C'], 'VEC4'), ('TEXCOORD_0', m['UV'], 'VEC2'), ('TEXCOORD_1', m.get('AN'), 'VEC2')):
            if arr is None:
                continue
            b = np.ascontiguousarray(arr, np.float32).tobytes()
            bufs.append(b)
            views.append(dict(buffer=0, byteOffset=off, byteLength=len(b)))
            acc = dict(bufferView=len(views) - 1, componentType=5126, count=len(arr), type=typ)
            if key == 'POSITION':
                acc['min'], acc['max'] = arr.min(0).tolist(), arr.max(0).tolist()
            accs.append(acc)
            attrs[key] = len(accs) - 1
            off += len(b)
        gm.append(dict(name=name, primitives=[dict(attributes=attrs, material=len(gm))]))
        nodes.append(dict(name=name, mesh=len(gm) - 1))
    j = dict(asset=dict(version='2.0', generator='dinostaden build_fjarr.py'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))],
             nodes=nodes, meshes=gm,
             materials=[dict(name=n, pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=0, roughnessFactor=1)) for n, _ in meshes],
             accessors=accs, bufferViews=views, buffers=[dict(byteLength=off)])
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * ((-len(js)) % 4)
    binb = b''.join(bufs)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binb)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(binb), 0x004E4942) + binb)


def gltfpack_cmd():
    c = sorted(glob.glob(os.path.expanduser('~/.npm/_npx/*/node_modules/gltfpack/cli.js')))
    for p in c:
        try:
            if json.load(open(os.path.join(os.path.dirname(p), 'package.json')))['version'].startswith('1.3'):
                return ['node', p]
        except Exception:
            pass
    return ['npx', '-y', 'gltfpack@1.3.0']


def pack(raw, out, vp):
    r = subprocess.run(G['GLTFPACK'] + ['-i', raw, '-o', out, '-cc', '-kn', '-km', '-kv', '-vp', str(vp), '-vc', '8', '-vt', '12'], capture_output=True, text=True)
    if r.returncode != 0 or not os.path.exists(out):
        raise SystemExit(f'gltfpack {out}: {r.stdout[-800:]} {r.stderr[-800:]}')
    if not os.environ.get('KEEP_RAW'):
        os.remove(raw)


def glb_tris(path):
    """Triangles per named node of a packed GLB, out of its JSON (gltfpack hangs the mesh on a child of the named node)."""
    with open(path, 'rb') as f:
        f.read(12)
        n, _ = struct.unpack('<II', f.read(8))
        j = json.loads(f.read(n))
    nodes = j.get('nodes', [])

    def tris(k):
        nd, t = nodes[k], 0
        if 'mesh' in nd:
            for p in j['meshes'][nd['mesh']]['primitives']:
                t += j['accessors'][p['indices']]['count'] // 3 if 'indices' in p else j['accessors'][p['attributes']['POSITION']]['count'] // 3
        return t + sum(tris(c) for c in nd.get('children', []))

    return {nd['name']: tris(k) for k, nd in enumerate(nodes) if nd.get('name')}


def one_piece(name, x0, z0, size, far, gr, light):
    hus, st = build_houses(x0, z0, size, far, gr, light)
    mark, land = build_ground(x0, z0, size, far, gr)
    if hus is None and mark is None:
        return None
    meshes = ([('hus', hus)] if hus is not None else []) + ([('mark', mark)] if mark is not None else [])
    ys = np.concatenate([m['P'][:, 1] for _, m in meshes])
    # gltfpack stores uv as integers over the span it finds and leaves the way back in a texture transform, which a
    # mesh without a texture has not got. So every mesh gets one hidden triangle (alpha 0, under the water) whose uv
    # are (0, 0), (1, 0), (0, 1): the span is then exactly 0..1 and the largest stored value is 1 (fjarr.js reads it).
    cx, cz = x0 + size / 2, z0 + size / 2
    cal_p = np.array([[cx, SKIRT_Y - 6, cz], [cx + 0.4, SKIRT_Y - 6, cz], [cx, SKIRT_Y - 6, cz + 0.4]], np.float32)
    cal_uv = np.array([[0, 0], [1, 0], [0, 1]], np.float32)
    for _, m in meshes:
        m['P'] = np.concatenate([m['P'], cal_p])
        m['C'] = np.concatenate([m['C'], np.zeros((3, 4), np.float32)])
        m['UV'] = np.concatenate([m['UV'], cal_uv])
        if m.get('AN') is not None:
            m['AN'] = np.concatenate([m['AN'], cal_uv])
    raw, out = os.path.join(OUT, name + '.raw.glb'), os.path.join(OUT, name + '.glb')
    write_glb(raw, meshes)
    pack(raw, out, 15 if far else 14)
    tex = 0
    if mark is not None:
        tex = build_picture(x0, z0, size, far, gr, light, os.path.join(OUT, name + '.webp'))
    tr = glb_tris(out)
    return dict(name=name, x0=x0, z0=z0, hus=tr.get('hus', 0), mark=tr.get('mark', 0), glb=os.path.getsize(out), tex=tex,
                houses=st.get('houses', 0), decks=st.get('decks', 0), trees=st.get('trees', 0), land=round(land), house_tris=st.get('house_tris', 0),
                y0=round(float(ys.min()), 1), y1=round(float(ys.max()), 1))


def work(q):
    qi, qj = q
    t0 = time.time()
    x0, z0 = qi * PIECE * SUPER, qj * PIECE * SUPER
    size = PIECE * SUPER
    m = LIGHT_MARGIN
    gr = Ground(x0 - m, z0 - m, x0 + size + m, z0 + size + m)
    sol_idx = [int(i) for i in G['S_TREE'].query(box(x0 - m, z0 - m, x0 + size + m, z0 + size + m))]
    light = Light()
    light.field(height_field(gr, x0 - m, z0 - m, x0 + size + m, z0 + size + m, sol_idx), x0 - m, z0 - m, 2.0)
    near = []
    for pj in range(SUPER):
        for pi in range(SUPER):
            p_i, p_j = qi * SUPER + pi, qj * SUPER + pj
            r = one_piece(f'n{p_i}_{p_j}', p_i * PIECE, p_j * PIECE, PIECE, False, gr, light)
            if r:
                r['p'] = [p_i, p_j]
                near.append(r)
    far = one_piece(f'f{qi}_{qj}', x0, z0, size, True, gr, light)
    if far:
        far['p'] = [qi, qj]
    return dict(q=[qi, qj], near=near, far=far, s=round(time.time() - t0, 1))


def summary(v):
    v = sorted(v)
    if not v:
        return dict(n=0)
    return dict(n=len(v), min=v[0], median=v[len(v) // 2], max=v[-1], sum=int(sum(v)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', help='qi,qj: one far piece and its near pieces')
    ap.add_argument('--jobs', type=int, default=max(1, (os.cpu_count() or 4) - 2))
    ap.add_argument('--fresh', action='store_true', help='read the OSM cells again')
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    Lr = osm_layers(a.fresh)
    S, hus, rep, water = load_solids(Lr)
    log(f"hus: {rep['in_data']} i datat, {rep['in_fetched']} i hämtade block, {rep['in_districts']} i stadsdelarna; byggda {rep['built']} "
        f"({rep['built_in_districts']} i stadsdelarna) som {rep['solids']} kroppar; höjdens källa {rep['height_source']}")
    decks = bridge_segments(Lr, water)
    fetched = unary_union([box(*W.block_bounds(*c)) for c in osmdata.cells_on_disk()])
    log(f'broar: {len(Lr["bridges"])} linjer, {len(decks)} sträckor')
    # trees: OSM's, and crowns scattered in the woods (one per 14 m near and per 30 m far, jittered)
    land_polys = [shapely.from_wkb(w) for _, w in Lr['land']]
    land_kind_ = [k for k, _ in Lr['land']]
    st = STRtree([s['poly'] for s in S])

    def scatter(step, seed):
        rng = np.random.default_rng(seed)
        out = []
        for g, k in zip(land_polys, land_kind_):
            if k != 'forest' or g.area < 150:
                continue
            bx0, bz0, bx1, bz1 = g.bounds
            xs, zs = np.meshgrid(np.arange(bx0, bx1, step), np.arange(bz0, bz1, step))
            xs = xs.ravel() + rng.random(xs.size) * step * 0.7
            zs = zs.ravel() + rng.random(zs.size) * step * 0.7
            m = shapely.contains_xy(g, xs, zs)
            out += [(x, z, 1.0) for x, z in zip(xs[m], zs[m])]
        return out

    def clean(trees):          # no trees in the water, inside a house or outside the fetched blocks
        T = np.array(trees, np.float64) if trees else np.zeros((0, 3))
        if len(T):
            T = T[~shapely.contains_xy(water, T[:, 0], T[:, 1]) & shapely.contains_xy(fetched, T[:, 0], T[:, 1])]
            keep = np.ones(len(T), bool)
            keep[st.query(shapely.points(T[:, :2]), predicate='within')[0]] = False
            T = T[keep]
        return T

    T = clean([(x, z, 0.0) for x, z in Lr['trees']] + scatter(14.0, 7))
    T_far = clean(scatter(30.0, 8))
    log(f'träd: {int((T[:, 2] < 0.5).sum())} ur OSM, {int((T[:, 2] > 0.5).sum())} kronor i skog nära, {len(T_far)} fjärran')
    wpolys = [Polygon(p[0], p[1:]).buffer(0) for p in json.load(open(os.path.join(W.OSM, 'derived', 'water.json')))['polygons']]
    by_piece = {}
    for k, s in enumerate(S):
        by_piece.setdefault((s['bit'][0] * BIT // PIECE, s['bit'][1] * BIT // PIECE), []).append(k)
    G.update(S=S, S_TREE=st, S_by_piece=by_piece, DECKS=decks, TREES=T, TREES_FAR=T_far, FETCHED=fetched,
             WATER_POLYS=wpolys, WATER_TREE=STRtree(wpolys), LAND_POLYS=land_polys, LAND_KIND=land_kind_, LAND_TREE=STRtree(land_polys),
             ROADS=Lr['roads'], ROAD_TREE=STRtree([LineString(c) for _, _, _, c in Lr['roads']]),
             RAILS=Lr['rails'], RAIL_TREE=STRtree([LineString(c) for _, _, c in Lr['rails']]), GLTFPACK=gltfpack_cmd())
    fx0, fz0, fx1, fz1 = fetched.bounds
    size = PIECE * SUPER
    qs = [(qi, qj) for qj in range(int(math.floor(fz0 / size)), int(math.ceil(fz1 / size))) for qi in range(int(math.floor(fx0 / size)), int(math.ceil(fx1 / size)))
          if fetched.intersects(box_of(qi * size, qj * size, size))]
    if a.only:
        qs = [tuple(int(v) for v in a.only.split(','))]
    log(f'{len(qs)} fjärrbitar, {a.jobs} processer, gltfpack: {" ".join(G["GLTFPACK"])}')
    res = []
    if a.jobs > 1 and len(qs) > 1:
        with mp.get_context('fork').Pool(a.jobs) as pool:
            for r in pool.imap_unordered(work, qs):
                res.append(r)
                log(f"  f{r['q'][0]}_{r['q'][1]}: {len(r['near'])} närbitar, {r['s']} s ({len(res)}/{len(qs)})")
    else:
        for q in qs:
            r = work(q)
            res.append(r)
            log(f"  f{r['q'][0]}_{r['q'][1]}: {len(r['near'])} närbitar, {r['s']} s")
            for x in r['near'] + ([r['far']] if r['far'] else []):
                log('   ', {k: x[k] for k in ('name', 'hus', 'mark', 'glb', 'tex', 'houses', 'house_tris', 'decks', 'trees')})
    if a.only:
        # a partial build: merge into the index that is there
        ip = os.path.join(OUT, 'index.json')
        old = json.load(open(ip)) if os.path.exists(ip) else None
        if old:
            keep_n = [p for p in old['near']['pieces'] if (p[0] // SUPER, p[1] // SUPER) != qs[0]]
            keep_f = [p for p in old['far']['pieces'] if (p[0], p[1]) != qs[0]]
        else:
            keep_n, keep_f = [], []
    else:
        keep_n, keep_f = [], []
    F = ['i', 'j', 'hus', 'mark', 'glb', 'tex', 'houses', 'y0', 'y1']
    near = keep_n + [[r['p'][0], r['p'][1], r['hus'], r['mark'], r['glb'], r['tex'], r['houses'], r['y0'], r['y1']] for q in res for r in q['near']]
    far = keep_f + [[q['far']['p'][0], q['far']['p'][1], q['far']['hus'], q['far']['mark'], q['far']['glb'], q['far']['tex'], q['far']['houses'], q['far']['y0'], q['far']['y1']] for q in res if q['far']]
    near.sort(key=lambda p: (p[1], p[0]))
    far.sort(key=lambda p: (p[1], p[0]))
    bi = [p[0] * 5 for p in near] + [p[0] * 20 for p in far]
    bj = [p[1] * 5 for p in near] + [p[1] * 20 for p in far]
    i0, j0 = min(bi), min(bj)
    i1 = max([p[0] * 5 + 5 for p in near] + [p[0] * 20 + 20 for p in far])
    j1 = max([p[1] * 5 + 5 for p in near] + [p[1] * 20 + 20 for p in far])
    index = dict(
        built=time.strftime('%Y-%m-%d %H:%M'), frame='x east, y up, z south; origin 59.32501 N 18.07079 E (tools/innerstad/world.py)',
        bit=BIT, grid=dict(i0=i0, j0=j0, w=i1 - i0, h=j1 - j0), water_y=WATER_Y, color_scale=COLOR_SCALE, colour='sqrt(radiance / color_scale)',
        sun=SOL['sun']['direction_to_sun'], fields=F, uv=dict(u=UV_U, v0=UV_V0, v=UV_V),
        near=dict(size=PIECE, bits=PIECE // BIT, prefix='n', pieces=near), far=dict(size=size, bits=size // BIT, prefix='f', pieces=far),
        osm_base=Lr['osm_base'][-1] if Lr['osm_base'] else None,
        credits='Hus, gator, vatten, grönt och träd: © OpenStreetMap-bidragsgivare (ODbL). Höjder: Lantmäteriet (CC0), genom Mapterhorn.')
    json.dump(index, open(os.path.join(OUT, 'index.json'), 'w'), separators=(',', ':'))
    if not a.only:
        # a whole build: files of pieces that are no longer in the index go
        keep = {f'n{p[0]}_{p[1]}' for p in near} | {f'f{p[0]}_{p[1]}' for p in far}
        for f in glob.glob(os.path.join(OUT, '[nf]*_*.*')):
            if os.path.basename(f).split('.')[0] not in keep:
                os.remove(f)
        json.dump(hus, open(os.path.join(OUT, 'hus.json'), 'w'), separators=(',', ':'))
        for lvl, rows in (('near', near), ('far', far)):
            rep[lvl] = dict(pieces=len(rows), houses=sum(p[6] for p in rows),
                            tris_hus=summary([p[2] for p in rows]), tris_mark=summary([p[3] for p in rows]), tris=summary([p[2] + p[3] for p in rows]),
                            bytes_glb=summary([p[4] for p in rows]), bytes_tex=summary([p[5] for p in rows]), bytes=summary([p[4] + p[5] for p in rows]))
        rep['bridges'] = dict(ways=len(Lr['bridges']), stretches=int(len(decks)))
        rep['trees'] = dict(osm=int((T[:, 2] < 0.5).sum()), woods_near=int((T[:, 2] > 0.5).sum()), woods_far=int(len(T_far)))
        rep['seconds'] = round(time.time() - T0)
        json.dump(rep, open(os.path.join(OUT, 'report.json'), 'w'), indent=1, ensure_ascii=False)
        log(json.dumps({k: rep[k] for k in ('near', 'far')}, ensure_ascii=False))
    log('klart')


if __name__ == '__main__':
    main()
