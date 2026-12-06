"""The view from Gamla stan's edges: the islands and shores around Stadsholmen in simple 3D.

    python3 -I tools/backdrop/fetch_osm.py        # once: OSM into src_assets/backdrop/
    python3 -I tools/backdrop/terrain_far.py      # once: Lantmäteriet's height model (via Mapterhorn) to dem.npz
    python3 -I tools/backdrop/build_backdrop.py   # 1 to 2 minutes

Out:
  web/public/assets/backdrop/backdrop.glb    meshopt (gltfpack 1.3.0), one node per 400 m square
  web/public/assets/backdrop/backdrop.json   what the game needs besides the GLB: colour scale, haze, the barricades
  blender/cache/backdrop_plan.png            the plan: what is built, the bridges and the island's edge

What is built, everything outside Stadsholmen (the game's own island) within about 1.7 km:
  houses     OSM building and building:part as blocks with a roof. Heights from `height`, `min_height`,
             `building:levels`, `roof:levels`, `roof:height`, else five storeys. Roofs: an inset mansard (the
             footprint shrunk by up to 4 m, raised by the roof height) for gabled, hipped and the untagged; a point
             for pyramidal, dome and onion (towers, spires, Katarina kyrka's dome); flat when tagged flat.
             Bases on the ground (Lantmäteriet's Markhöjdmodell) at the footprint's lowest point.
  ground     the height model as a grid (6 m within 900 m of the island, 16 m beyond), clipped where it is water,
             with the drop to the water as a steep stone edge.
  bridges    OSM bridge ways as decks with a parapet.
  trees      OSM natural=tree and crowns scattered in woods and parks.

Light: baked into the vertex colours with the island's own sun and sky (city/manifest.json lighting.sol), with
cast shadows from a 2 m height field (ground + houses) and the sky's openness over 8 directions. The colours are
linear radiance divided by COLOR_SCALE (in backdrop.json); the game multiplies back and tone-maps like the island.
Facade colours come from OSM (building:colour, roof:colour) or are drawn from the measured palette of Gamla stan's
own 456 houses (src_assets/utseende/house_colours.json), seeded by the OSM id.
Walls carry metres in TEXCOORD_0 and alpha 1 in COLOR_0, for the windows the game's shader draws.
"""
import argparse
import json
import math
import os
import random
import struct
import subprocess
import sys
import time

import numpy as np
import shapely
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import polygonize, unary_union
from shapely.prepared import prep

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SRC = os.path.join(ROOT, 'src_assets', 'backdrop')
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
OUTD = os.path.join(ROOT, 'web', 'public', 'assets', 'backdrop')
CACHE = os.path.join(ROOT, 'blender', 'cache')
sys.path.insert(0, os.path.join(ROOT, 'tools', 'terrain'))
sys.path.insert(0, HERE)
from build_terrain import to_game  # noqa: E402  same tangent plane as the island
import shore  # noqa: E402  OSM water (today's Slussen) and the decks' heights, shared with build_near.py
NEAR_IDS = os.path.join(CACHE, 'backdrop_near', 'near_ids.json')   # what build_near.py builds: left out here

STADSHOLMEN = 2017429      # OSM relation, the game's island: nothing of the backdrop is built on it
R_MAX = 1700.0             # m from the island's centre
CHUNK = 400.0              # m, one node per square (frustum culling)
COLOR_SCALE = 2.0          # vertex colour = radiance / COLOR_SCALE
KCAL = 1.0                 # radiance = albedo * E / pi * KCAL (checked against the island's facades in the views)
WATER_Y = -1.6             # game y of the ground mesh under water (the water plane is at -1.35)
STOREY = 3.1


def fnum(v):
    try:
        return float(str(v).replace(',', '.').replace('m', ' ').split()[0])
    except Exception:
        return None


def srgb2lin(c):
    c = np.asarray(c, np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def hex2rgb(s):
    s = s.strip()
    if s.startswith('#') and len(s) in (4, 7):
        if len(s) == 4:
            s = '#' + ''.join(ch * 2 for ch in s[1:])
        return tuple(int(s[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return None


NAMED = {   # OSM colour words seen around Stockholm, sRGB
    'white': (0.93, 0.92, 0.89), 'grey': (0.62, 0.62, 0.60), 'gray': (0.62, 0.62, 0.60), 'yellow': (0.90, 0.78, 0.45),
    'beige': (0.86, 0.79, 0.66), 'brown': (0.48, 0.33, 0.22), 'red': (0.62, 0.27, 0.20), 'orange': (0.85, 0.55, 0.30),
    'pink': (0.88, 0.70, 0.66), 'black': (0.12, 0.12, 0.12), 'green': (0.33, 0.50, 0.40), 'blue': (0.40, 0.50, 0.62),
    'darkgrey': (0.30, 0.30, 0.30), 'lightgrey': (0.78, 0.78, 0.76), 'silver': (0.70, 0.70, 0.70), 'maroon': (0.42, 0.16, 0.14),
}


def colour(s):
    if not s:
        return None
    s = s.strip().lower()
    return hex2rgb(s) or NAMED.get(s.replace(' ', '').replace('_', ''))


# ------------------------------------------------------------------ OSM geometry
def ll(geom):
    lon = np.array([p['lon'] for p in geom])
    lat = np.array([p['lat'] for p in geom])
    x, z = to_game(lon, lat)
    return list(zip(x.tolist(), z.tolist()))


def way_poly(el):
    g = el.get('geometry')
    if not g or len(g) < 4:
        return None
    p = Polygon(ll(g))
    if not p.is_valid:
        p = p.buffer(0)
    return p if not p.is_empty else None


def rel_poly(el):
    outer, inner = [], []
    for m in el.get('members', []):
        if m.get('type') != 'way' or not m.get('geometry'):
            continue
        (inner if m.get('role') == 'inner' else outer).append(LineString(ll(m['geometry'])))
    if not outer:
        return None
    po = unary_union(list(polygonize(unary_union(outer))))
    if inner:
        pi = unary_union(list(polygonize(unary_union(inner))))
        po = po.difference(pi)
    if not po.is_valid:
        po = po.buffer(0)
    return po if not po.is_empty else None


def any_poly(el):
    return rel_poly(el) if el['type'] == 'relation' else way_poly(el)


def parts_of(g):
    if g is None or g.is_empty:
        return []
    if g.geom_type == 'Polygon':
        return [g]
    return [p for p in getattr(g, 'geoms', []) if p.geom_type == 'Polygon']


# ------------------------------------------------------------------ the height model
class DEM:
    def __init__(self, path, ref):
        d = np.load(path)
        self.h = d['h'].astype(np.float32) - ref       # game y
        self.x0, self.z0, self.cell = float(d['x0']), float(d['z0']), float(d['cell'])
        raw = d['h']
        self.water = (np.abs(raw - 0.09375) < 0.02) | (np.abs(raw - 0.875) < 0.04)   # Saltsjön and Mälaren, flat in the model

    def at(self, x, z):
        x = np.asarray(x, np.float64)
        z = np.asarray(z, np.float64)
        fx = np.clip((x - self.x0) / self.cell, 0, self.h.shape[1] - 1.001)
        fz = np.clip((z - self.z0) / self.cell, 0, self.h.shape[0] - 1.001)
        i, j = np.floor(fz).astype(int), np.floor(fx).astype(int)
        u, v = fx - j, fz - i
        h = self.h
        return (h[i, j] * (1 - u) * (1 - v) + h[i, j + 1] * u * (1 - v) + h[i + 1, j] * (1 - u) * v + h[i + 1, j + 1] * u * v)

    def is_water(self, x, z):
        j = np.clip(np.round((np.asarray(x) - self.x0) / self.cell).astype(int), 0, self.h.shape[1] - 1)
        i = np.clip(np.round((np.asarray(z) - self.z0) / self.cell).astype(int), 0, self.h.shape[0] - 1)
        return self.water[i, j]


# ------------------------------------------------------------------ mesh with per-vertex data
class Mesh:
    """Triangles with position, normal (for the light), albedo (linear), window flag and wall uv."""

    def __init__(self):
        self.P, self.N, self.A, self.W, self.UV = [], [], [], [], []

    def tri(self, a, b, c, alb, win=0.0, uv=None, n=None):
        a, b, c = np.asarray(a, float), np.asarray(b, float), np.asarray(c, float)
        if n is None:
            n = np.cross(b - a, c - a)
            ln = np.linalg.norm(n)
            if ln < 1e-9:
                return
            n = n / ln
        self.P += [a, b, c]
        self.N += (list(n) if isinstance(n, (list, tuple)) else [n, n, n])
        self.A += [alb, alb, alb]
        self.W += [win, win, win]
        self.UV += (uv if uv is not None else [(0, 0)] * 3)

    def arrays(self):
        return (np.array(self.P, np.float32).reshape(-1, 3), np.array(self.N, np.float32).reshape(-1, 3),
                np.array(self.A, np.float32).reshape(-1, 3), np.array(self.W, np.float32).reshape(-1),
                np.array(self.UV, np.float32).reshape(-1, 2))


def poly_tris(g):
    """Constrained Delaunay triangles of a polygon: list of 3 (x, z) tuples."""
    out = []
    try:
        tris = shapely.constrained_delaunay_triangles(g)
    except Exception:
        return out
    for t in getattr(tris, 'geoms', []):
        out.append(list(t.exterior.coords)[:3])
    return out


def up_tri(m, pts, ys, alb):
    """Triangle (x, z) with heights, facing up (three.js: counter-clockwise seen from +y)."""
    a, b, c = [np.array([p[0], y, p[1]]) for p, y in zip(pts, ys)]
    n = np.cross(b - a, c - a)
    if n[1] < 0:
        b, c = c, b
    m.tri(a, b, c, alb)


def wall(m, x0, z0, x1, z1, yb, yt, alb, cell_h, cell_v, win, u0=0.0, us=1.0):
    """A vertical wall from (x0, z0) to (x1, z1), outward on the right going CCW in the game's (x, -z) plane:
    subdivided so that the shadows can land on it."""
    L = math.hypot(x1 - x0, z1 - z0)
    if L < 0.05 or yt - yb < 0.05:
        return
    nu = max(1, int(round(L / cell_h)))
    nv = max(1, int(round((yt - yb) / cell_v)))
    nx, nz = (z1 - z0) / L, -(x1 - x0) / L
    n = np.array([nx, 0.0, nz])
    for i in range(nu):
        ta, tb = i / nu, (i + 1) / nu
        xa, za = x0 + (x1 - x0) * ta, z0 + (z1 - z0) * ta
        xb, zb = x0 + (x1 - x0) * tb, z0 + (z1 - z0) * tb
        for k in range(nv):
            ya, yb2 = yb + (yt - yb) * k / nv, yb + (yt - yb) * (k + 1) / nv
            A, B, C, D = (xa, ya, za), (xb, ya, zb), (xb, yb2, zb), (xa, yb2, za)
            ua, ub = (u0 + L * ta) * us, (u0 + L * tb) * us
            uvA, uvB, uvC, uvD = (ua, ya - yb), (ub, ya - yb), (ub, yb2 - yb), (ua, yb2 - yb)
            m.tri(A, B, C, alb, win, [uvA, uvB, uvC], n)
            m.tri(A, C, D, alb, win, [uvA, uvC, uvD], n)


# ------------------------------------------------------------------ houses
DEFAULT_LEVELS = {'house': 2, 'detached': 2, 'shed': 1, 'garage': 1, 'garages': 1, 'kiosk': 1, 'hut': 1, 'roof': 1,
                  'boathouse': 1, 'service': 1, 'toilets': 1, 'greenhouse': 1, 'carport': 1, 'construction': 3,
                  'church': 4, 'chapel': 2, 'cabin': 1, 'pavilion': 1, 'bunker': 1, 'transformer_tower': 1}
SKIP_TYPES = {'ship', 'bridge', 'no', 'ruins', 'collapsed'}


def heights(el_id, t, ground):
    """(base y, eave y, roof rise, shape) in game y."""
    h, mh = fnum(t.get('height')), fnum(t.get('min_height'))
    lv, rlv = fnum(t.get('building:levels')), fnum(t.get('roof:levels'))
    mlv = fnum(t.get('building:min_level'))
    rh = fnum(t.get('roof:height'))
    shape = (t.get('roof:shape') or '').lower()
    btype = t.get('building') or t.get('building:part') or 'yes'
    if rh is None:
        rh = (rlv * 2.8 if rlv else None)
    if h is None:
        if lv is None:
            lv = DEFAULT_LEVELS.get(btype, 5 if btype in ('yes', 'apartments', 'residential', 'commercial', 'office', 'hotel', 'retail', 'public', 'government', 'civic', 'school', 'university') else 3)
        eave = 0.8 + lv * STOREY
        if rh is None:
            rh = 0.0 if shape == 'flat' else (2.5 if lv <= 2 else 3.5)
        top = eave + rh
    else:
        top = h
        if rh is None:
            rh = 0.0 if shape == 'flat' else (min(4.0, 0.25 * h) if shape not in ('pyramidal', 'dome', 'onion', 'cone') else 0.6 * h)
        eave = top - rh
    base = mh if mh is not None else (mlv * STOREY if mlv else 0.0)
    eave = max(eave, base + 0.5)
    return ground + base, ground + eave, max(top - eave, 0.0), shape, base > 0.5


def house(m, poly, yb, ye, rise, shape, fac, roof, cell_h, cell_v, lifted, us=1.0):
    poly = orient(poly, 1.0)
    rings = [list(poly.exterior.coords)[:-1]] + [list(r.coords)[:-1] for r in poly.interiors]
    for ri, ring in enumerate(rings):
        # exterior CCW in (x, z) as stored; z is south, so in the (x, -z) plane it runs clockwise: the outside of an
        # edge from a to b is on the left of (x, z) travel. Interior rings run the other way, which is right too.
        u = 0.0
        for (x0, z0), (x1, z1) in zip(ring, ring[1:] + ring[:1]):
            L = math.hypot(x1 - x0, z1 - z0)
            # wall() puts the outward normal at (dz, -dx)/L; the outward side of a CCW (x, z) ring edge is (dz, -dx)
            wall(m, x0, z0, x1, z1, yb, ye, fac, cell_h, cell_v, 1.0 if ye - yb > 2.5 else 0.0, u, us)
            u += L
    if lifted:   # a part on stilts or over an arch: close it underneath
        for t in poly_tris(poly):
            a, b, c = [np.array([p[0], yb, p[1]]) for p in t]
            n = np.cross(b - a, c - a)
            if n[1] > 0:
                b, c = c, b
            m.tri(a, b, c, fac)
    # the roof
    if rise < 0.2 or shape == 'flat':
        for t in poly_tris(poly):
            up_tri(m, t, [ye] * 3, roof)
        return
    if shape in ('pyramidal', 'dome', 'onion', 'cone', 'round'):
        c = poly.centroid
        apex = (c.x, ye + rise, c.y)
        ring = rings[0]
        k = 6 if shape in ('dome', 'onion', 'round') else 1
        prev = [(x, ye, z) for x, z in ring]
        for s in range(1, k + 1):
            f = s / k
            if shape in ('dome', 'round'):
                rad, hh = math.cos(f * math.pi / 2), math.sin(f * math.pi / 2)
            elif shape == 'onion':
                rad, hh = (1.0 + 0.25 * math.sin(f * math.pi)) * (1 - f) ** 0.8, f
            else:
                rad, hh = 1 - f, f
            cur = [(c.x + (x - c.x) * rad, ye + rise * hh, c.y + (z - c.y) * rad) for x, z in ring] if s < k else [apex] * len(ring)
            for i in range(len(ring)):
                j = (i + 1) % len(ring)
                a, b, cc, d = prev[i], prev[j], cur[j], cur[i]
                _roof_quad(m, a, b, cc, d, roof)
            prev = cur
        return
    # inset mansard: the slope from the footprint to the footprint shrunk by d
    d = min(4.0, max(1.0, rise * 0.9))
    inner = None
    for dd in (d, d * 0.6, d * 0.35):
        g = poly.buffer(-dd, join_style=2)
        if not g.is_empty and g.area > 1.0:
            inner, d = g, dd
            break
    if inner is None:
        for t in poly_tris(poly):
            up_tri(m, t, [ye + rise * 0.4] * 3, roof)
        return
    slope = poly.difference(inner.buffer(0.01, join_style=2))
    bnd = poly.exterior
    for t in poly_tris(slope):
        ys = []
        for x, z in t:
            dist = Point(x, z).distance(poly.boundary)
            ys.append(ye + rise * min(1.0, dist / d))
        up_tri(m, t, ys, roof)
    for g in parts_of(inner):
        for t in poly_tris(g):
            up_tri(m, t, [ye + rise] * 3, roof)


def _roof_quad(m, a, b, c, d, col):
    for tri in ((a, b, c), (a, c, d)):
        p = [np.asarray(v, float) for v in tri]
        n = np.cross(p[1] - p[0], p[2] - p[0])
        ln = np.linalg.norm(n)
        if ln < 1e-9:
            continue
        if n[1] < 0:
            p = [p[0], p[2], p[1]]
        m.tri(*p, col)


# ------------------------------------------------------------------ light
class Light:
    def __init__(self, man):
        s = man['lighting']['sol']
        self.L = np.array(s['sun']['direction_to_sun'], np.float64)
        self.L /= np.linalg.norm(self.L)
        self.Es = s['sun']['intensity'] * np.array(s['sun']['color'])
        hz = np.array(s['sky']['horizon'])
        self.sky_col = hz / hz.mean()
        self.Ek = s['sky']['ground_irradiance_from_sky']

    def field(self, dem, hmap, x0, z0, cell):
        self.H, self.hx0, self.hz0, self.hc = hmap, x0, z0, cell

    def _h(self, x, z):
        j = np.clip(((x - self.hx0) / self.hc).astype(int), 0, self.H.shape[1] - 1)
        i = np.clip(((z - self.hz0) / self.hc).astype(int), 0, self.H.shape[0] - 1)
        return self.H[i, j]

    def shade(self, P, N, A, W=None, UV=None):
        """Radiance per vertex (linear), with sun shadows and sky openness from the height field."""
        n = len(P)
        out = np.zeros((n, 3), np.float32)
        self.sky_frac = np.ones(n, np.float32)     # the share of the light that is the sky's, for the evening
        B = 200000
        steps = np.concatenate([np.arange(1.0, 10, 1.0), np.arange(10, 40, 2.5), np.arange(40, 260, 6.0)])
        dirs = [(math.cos(a), math.sin(a)) for a in np.linspace(0, 2 * math.pi, 8, endpoint=False)]
        hsteps = np.array([2, 4, 8, 14, 24, 40, 70, 120], float)
        for s in range(0, n, B):
            p = P[s:s + B].astype(np.float64)
            nn = N[s:s + B].astype(np.float64)
            a = A[s:s + B].astype(np.float64)
            o = p + nn * 0.6 + np.array([0, 0.15, 0])
            # sun
            cos = np.clip(nn @ self.L, 0, None)
            vis = np.ones(len(p))
            lit = cos > 0
            if lit.any():
                q = o[lit]
                occ = np.zeros(len(q), bool)
                for t in steps:
                    x = q[:, 0] + self.L[0] * t
                    z = q[:, 2] + self.L[2] * t
                    y = q[:, 1] + self.L[1] * t
                    occ |= self._h(x, z) > y
                vis[lit] = np.where(occ, 0.0, 1.0)
            # sky openness: 8 horizons, the part of each in front of the surface
            open_ = np.zeros(len(p))
            wsum = np.zeros(len(p))
            for dx, dz in dirs:
                maxs = np.full(len(p), -1.0)
                for t in hsteps:
                    hh = self._h(o[:, 0] + dx * t, o[:, 2] + dz * t)
                    maxs = np.maximum(maxs, (hh - o[:, 1]) / t)
                el = np.arctan(np.clip(maxs, 0, None))
                face = np.clip(nn[:, 0] * dx + nn[:, 2] * dz + nn[:, 1] * 0.9 + 0.1, 0, None)
                w = face
                open_ += w * (1 - np.sin(el))
                wsum += w
            skyv = np.where(wsum > 0, open_ / np.maximum(wsum, 1e-6), 1)
            up = np.clip(nn[:, 1], -1, 1)
            skyf = (0.5 + 0.5 * up) * skyv              # cosine-weighted view of the sky: 1 up, 0.5 on a wall
            E = (self.Es[None, :] * (cos * vis)[:, None] + self.Ek * self.sky_col[None, :] * skyf[:, None]
                 + (0.5 - 0.5 * up)[:, None] * 0.18 * (self.Es * 0.45 + self.Ek)[None, :] * 0.6)   # bounce from the ground
            Esun = self.Es[None, :] * (cos * vis)[:, None]
            self.sky_frac[s:s + B] = 1 - Esun.sum(1) / np.maximum(E.sum(1), 1e-6)
            rad = a * E / math.pi * KCAL
            # a sheen of the sky on roofs and the ground (sheet metal and wet stone are not lambertian)
            rad += (0.012 * self.Ek * skyf * np.clip(up, 0, 1))[:, None] * self.sky_col[None, :] / math.pi
            if W is not None:
                w = W[s:s + B] > 0.5
                # plaster is never one colour: a slow variation over a few metres, and the foot darker (splash, soot)
                ph = p[:, 0] * 0.21 + p[:, 2] * 0.17 + p[:, 1] * 0.11
                nz = 0.5 * np.sin(ph) + 0.3 * np.sin(p[:, 0] * 0.53 - p[:, 1] * 0.37 + 1.7) + 0.2 * np.sin(p[:, 2] * 0.71 + p[:, 1] * 0.29)
                vh = UV[s:s + B, 1]
                f = 1 + 0.07 * nz - 0.16 * np.clip(1 - vh / 4.0, 0, 1)
                rad[w] *= f[w, None]
            out[s:s + B] = rad.astype(np.float32)
        return out


# ------------------------------------------------------------------ the closed exits
BIG = {'Strömbron', 'Slussbron', 'Centralbron', 'Vasabron'}   # a military truck as well as the police


def barricade_spots(stad, dem, decks=None):
    """One barricade per bridge foot that leaves Stadsholmen for the roads and paths (not the railway and the
    underground): the feet of a bridge's ways within 30 m are one foot. Out: name, the foot's middle on the island's
    edge, the outward direction along the bridge, the deck's width across it and the ground's game y there."""
    br = json.load(open(os.path.join(SRC, 'osm_bridges.json')))['elements']
    feet = []
    near = stad.buffer(25)
    for e in br:
        t = e.get('tags', {})
        if e['type'] != 'way' or not e.get('geometry') or not t.get('highway') or t.get('railway'):
            continue
        line = LineString(ll(e['geometry']))
        if not line.intersects(near):
            continue
        out = line.difference(stad.buffer(1))
        if out.is_empty or out.length < 6:
            continue
        inter = line.intersection(stad.boundary)
        pts = [inter] if inter.geom_type == 'Point' else [g_ for g_ in getattr(inter, 'geoms', []) if g_.geom_type == 'Point']
        if not pts:   # a bridge that ends on the island's edge without crossing it (Riddarholmsbron)
            ends = [Point(line.coords[0]), Point(line.coords[-1])]
            pts = [min(ends, key=lambda q: q.distance(stad.boundary))]
            if pts[0].distance(stad.boundary) > 8:
                continue
        foot = stad.boundary.interpolate(stad.boundary.project(pts[0]))
        s0 = line.project(foot)
        a = line.interpolate(max(s0 - 8, 0)), line.interpolate(min(s0 + 8, line.length))
        da = Point(a[0]).distance(stad.buffer(-1)) if not stad.buffer(-1).contains(a[0]) else 0
        db = Point(a[1]).distance(stad.buffer(-1)) if not stad.buffer(-1).contains(a[1]) else 0
        far_, in_ = (a[1], a[0]) if db >= da else (a[0], a[1])
        d = np.array([far_.x - in_.x, far_.y - in_.y])
        if np.linalg.norm(d) < 1e-6:
            continue
        d /= np.linalg.norm(d)
        w = fnum(t.get('width')) or (12 if t['highway'] in ('primary', 'trunk', 'secondary', 'tertiary', 'unclassified') else 3.5)
        feet.append(dict(name=t.get('name'), hw=t['highway'], p=np.array([foot.x, foot.y]), d=d, w=w, id=e['id']))
    groups = []
    for f in feet:
        for g in groups:
            if np.linalg.norm(g[0]['p'] - f['p']) < 30:
                g.append(f)
                break
        else:
            groups.append([f])
    out = []
    for g in groups:
        names = [f['name'] for f in g if f['name']]
        if not names:
            continue
        name = max(set(names), key=names.count)
        d = np.mean([f['d'] for f in g], 0)
        d /= np.linalg.norm(d)
        side = np.array([-d[1], d[0]])
        s = [float(np.dot(f['p'], side)) for f in g]
        lo = min(si - f['w'] / 2 for si, f in zip(s, g))
        hi = max(si + f['w'] / 2 for si, f in zip(s, g))
        mid = np.mean([f['p'] for f in g], 0)
        mid = mid - side * (np.dot(mid, side) - (lo + hi) / 2)
        y = float(dem.at(np.array([mid[0] + d[0] * 5]), np.array([mid[1] + d[1] * 5]))[0])
        y = max(y, float(dem.at(np.array([mid[0]]), np.array([mid[1]]))[0]))
        if decks is not None:   # the deck as built, 5 m out (shore.Decks), not the ground under it
            f0 = min(g, key=lambda f: abs(float(np.dot(f['p'] - mid, side))))
            y = float(decks.y(f0['id'], [mid[0] + d[0] * 5], [mid[1] + d[1] * 5])[0])
        road = any(f['hw'] not in ('footway', 'cycleway', 'pedestrian', 'path', 'steps') for f in g)
        out.append(dict(name=name, foot=[round(float(mid[0]), 2), round(float(mid[1]), 2)], dir=[round(float(d[0]), 4), round(float(d[1]), 4)],
                        width=round(hi - lo, 1), y=round(y, 2), road=road, military=name in BIG))
    return out


# ------------------------------------------------------------------ glb
def write_glb(path, nodes):
    bufs, views, accs, meshes, gnodes = [], [], [], [], []
    off = 0
    for name, (P, C, UV) in nodes:
        if not len(P):
            continue
        ids = []
        for arr, typ in ((P, 'VEC3'), (C, 'VEC4'), (UV, 'VEC2')):
            b = np.ascontiguousarray(arr, np.float32).tobytes()
            bufs.append(b)
            views.append(dict(buffer=0, byteOffset=off, byteLength=len(b)))
            acc = dict(bufferView=len(views) - 1, componentType=5126, count=len(arr), type=typ)
            if arr is P:
                acc['min'] = P.min(0).tolist()
                acc['max'] = P.max(0).tolist()
            accs.append(acc)
            ids.append(len(accs) - 1)
            off += len(b)
        meshes.append(dict(name=name, primitives=[dict(attributes=dict(POSITION=ids[0], COLOR_0=ids[1], TEXCOORD_0=ids[2]), material=0)]))
        gnodes.append(dict(name=name, mesh=len(meshes) - 1))
    j = dict(asset=dict(version='2.0', generator='dinostaden build_backdrop.py'), scene=0,
             scenes=[dict(nodes=list(range(len(gnodes))))], nodes=gnodes, meshes=meshes,
             materials=[dict(name='backdrop', pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=0, roughnessFactor=1))],
             accessors=accs, bufferViews=views, buffers=[dict(byteLength=off)])
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * ((-len(js)) % 4)
    binb = b''.join(bufs)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binb)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(binb), 0x004E4942) + binb)


# ------------------------------------------------------------------ main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--rmax', type=float, default=R_MAX)
    ap.add_argument('--no-pack', action='store_true')
    ap.add_argument('--no-near', action='store_true', help='build everything here (the layer before build_near.py)')
    args = ap.parse_args()
    t0 = time.time()
    lap = lambda s: print(f'[{time.time() - t0:5.1f} s] {s}', flush=True)
    man = json.load(open(os.path.join(CITY, 'manifest.json')))
    ref = json.load(open(os.path.join(CITY, 'terrain.json')))['ref_m']
    city = json.load(open(os.path.join(CITY, 'city.json')))
    dem = DEM(os.path.join(SRC, 'dem.npz'), ref)
    light = Light(man)
    b = city['bounds']
    cx, cz = (b['min'][0] + b['max'][0]) / 2, (b['min'][1] + b['max'][1]) / 2
    rmax = args.rmax
    walk = Polygon(city['walkable'][0])

    land = json.load(open(os.path.join(SRC, 'osm_land.json')))['elements']
    stad = next(e for e in land if e['type'] == 'relation' and e['id'] == STADSHOLMEN)
    stad_poly = rel_poly(stad).union(walk).buffer(0.5)
    stad_p = prep(stad_poly)
    lap(f'Stadsholmen {stad_poly.area:.0f} m2, the walkable area {walk.area:.0f} m2')

    # ---- houses
    blds = json.load(open(os.path.join(SRC, 'osm_buildings.json')))['elements']
    hc = json.load(open(os.path.join(ROOT, 'src_assets', 'utseende', 'house_colours.json')))['houses']
    pal_f = [hex2rgb(v['facade']) for v in hc.values()]
    pal_r = [hex2rgb(v['roof']) for v in hc.values()]
    near = json.load(open(NEAR_IDS)) if os.path.exists(NEAR_IDS) and not args.no_near else None
    near_ids = set(near['houses']) if near else set()
    near_land = shapely.from_geojson(near['land']) if near else Polygon()
    shapely.prepare(near_land)
    near_br = set(near['bridges']) if near else set()
    if near:
        lap(f'nära lagret bygger {len(near_ids)} hus, {len(near_br)} brovägar och {near_land.area / 1e6:.2f} km2 mark')
    items = []
    for el in blds:
        t = el.get('tags', {})
        if (t.get('building') in SKIP_TYPES and 'building:part' not in t) or t.get('building:part') in ('no',):
            continue
        if t.get('location') == 'underground' or (fnum(t.get('layer')) or 0) < 0:
            continue
        if el['id'] in near_ids:
            continue
        g = any_poly(el)
        if g is None or g.area < 4:
            continue
        rp = g.representative_point()
        if stad_p.contains(rp):
            continue
        if math.hypot(rp.x - cx, rp.y - cz) > rmax:
            continue
        items.append((el, g, 'building:part' in t))
    # a building with parts is drawn by its parts (OSM Simple 3D Buildings)
    parts = [g for el, g, isp in items if isp]
    ptree = shapely.STRtree([p.representative_point() for p in parts]) if parts else None
    houses = []
    for el, g, isp in items:
        if not isp and ptree is not None:
            hit = ptree.query(g, predicate='contains')
            if len(hit):
                if el['tags'].get('building') not in ('roof',):
                    pass
                continue
        houses.append((el, g))
    lap(f'{len(houses)} houses and parts ({len(parts)} parts)')

    # ---- the height field for the light: ground + houses, 2 m
    HC = 2.0
    hx0, hz0 = cx - rmax - 300, cz - rmax - 300
    nx = int((2 * rmax + 600) / HC)
    gx, gz = np.meshgrid(hx0 + (np.arange(nx) + 0.5) * HC, hz0 + (np.arange(nx) + 0.5) * HC)
    H = dem.at(gx, gz).astype(np.float32)
    H[dem.is_water(gx, gz)] = WATER_Y
    from PIL import Image, ImageDraw
    hdata = []
    for el, g in houses:
        t = el['tags']
        xs = np.array(g.exterior.coords if g.geom_type == 'Polygon' else [c for p in g.geoms for c in p.exterior.coords])
        gr = float(dem.at(xs[:, 0], xs[:, 1]).min())
        yb, ye, rise, shape, lifted = heights(el['id'], t, gr)
        hdata.append((yb, ye, rise, shape, lifted, gr))
    order = np.argsort([d[1] + d[2] for d in hdata])
    img = Image.fromarray(np.zeros((nx, nx), np.float32), mode='F')
    dr = ImageDraw.Draw(img)
    for k in order:
        el, g = houses[k]
        yb, ye, rise, shape, lifted, gr = hdata[k]
        top = ye + rise * (0.5 if shape not in ('pyramidal', 'dome', 'onion', 'cone') else 0.3)
        for p in parts_of(g):
            pts = [((x - hx0) / HC, (z - hz0) / HC) for x, z in p.exterior.coords]
            dr.polygon(pts, fill=float(top))
    Hb = np.asarray(img, np.float32)
    H = np.maximum(H, Hb)
    light.field(dem, H, hx0, hz0, HC)
    lap(f'height field {nx}x{nx} at {HC} m')

    # ---- meshes per chunk
    chunks = {}

    def ck(x, z):
        k = (int(math.floor((x - cx) / CHUNK)), int(math.floor((z - cz) / CHUNK)))
        if k not in chunks:
            chunks[k] = Mesh()
        return chunks[k]

    ntri = 0
    for (el, g), (yb, ye, rise, shape, lifted, gr) in zip(houses, hdata):
        t = el['tags']
        rng = random.Random(el['id'])
        fac = colour(t.get('building:colour') or t.get('colour')) or pal_f[rng.randrange(len(pal_f))]
        roof = colour(t.get('roof:colour')) or pal_r[rng.randrange(len(pal_r))]
        fac, roof = srgb2lin(fac), srgb2lin(roof)
        c = g.centroid
        d = max(0.0, walk.exterior.distance(Point(c.x, c.y)))
        cell_h = float(np.clip(3.5 + d / 60, 3.5, 14))
        cell_v = float(np.clip(3.2 + d / 90, 3.2, 12))
        m = ck(c.x, c.y)
        for p in parts_of(g):
            house(m, p, yb, ye, rise, shape, fac, roof, cell_h, cell_v, lifted, rng.uniform(0.8, 1.2))
    lap('houses built')

    # ---- ground: the height model as a grid, water cells dropped, the drop to the water kept as a quay
    gclass = None
    parks = []
    trees = []
    for e in land:
        t = e.get('tags', {})
        if e['type'] == 'node' and t.get('natural') == 'tree':
            x, z = to_game(np.array([e['lon']]), np.array([e['lat']]))
            trees.append((float(x[0]), float(z[0]), 1.0))
        elif t.get('leisure') == 'park' or t.get('landuse') in ('grass', 'forest') or t.get('natural') in ('wood', 'scrub', 'grassland'):
            g = any_poly(e)
            if g is not None:
                parks.append((g, t))
    park_u = unary_union([g for g, t in parks if t.get('landuse') != 'forest' and t.get('natural') not in ('wood',)]) if parks else Polygon()
    wood_u = unary_union([g for g, t in parks if t.get('landuse') == 'forest' or t.get('natural') == 'wood']) if parks else Polygon()
    park_p, wood_p = prep(park_u), prep(wood_u)
    # water: the height model's flat lakes and sea, and OSM's water where the model has the bridges' ground in it
    # (Riddarholmskanalen under Centralbron)
    # and the sea from OSM's coastline (shore.py): today's Slussen, where the height model has the building site
    x0_, z0_ = to_game(np.array([18.040]), np.array([59.339]))
    x1_, z1_ = to_game(np.array([18.102]), np.array([59.311]))
    frame = box(float(x0_[0]) + 30, float(z0_[0]) + 30, float(x1_[0]) - 30, float(z1_[0]) - 30)
    water_osm = shore.water_polygon(land, to_game, frame, any_poly)
    water_u = water_osm.buffer(-1.0)
    shapely.prepare(water_u)
    shapely.prepare(water_osm)
    frame_p = prep(frame.buffer(-5))
    stad_near = prep(stad_poly.buffer(30))
    GROUND = srgb2lin((0.35, 0.34, 0.32))
    GRASS = srgb2lin((0.36, 0.42, 0.25))
    QUAY = srgb2lin((0.42, 0.40, 0.38))

    def ground_grid(step, rin, rout):
        xs = np.arange(cx - rout, cx + rout + step, step)
        zs = np.arange(cz - rout, cz + rout + step, step)
        X, Z = np.meshgrid(xs, zs)
        Y = dem.at(X, Z)
        # inside OSM's box OSM decides (land where it says land), outside it the height model's flat water
        inbox = shapely.contains_xy(frame.buffer(-5), X, Z)
        Wt = np.where(inbox, shapely.contains_xy(water_u, X, Z), dem.is_water(X, Z))
        Y = np.where(Wt, WATER_Y, Y)
        Wt = Wt.astype(np.int8)
        n = 0
        for i in range(len(zs) - 1):
            for j in range(len(xs) - 1):
                w4 = Wt[i, j] + Wt[i, j + 1] + Wt[i + 1, j] + Wt[i + 1, j + 1]
                if w4 == 4:
                    continue
                mx, mz = (xs[j] + xs[j + 1]) / 2, (zs[i] + zs[i + 1]) / 2
                r = math.hypot(mx - cx, mz - cz)
                if r < rin - step or r > rout:
                    continue
                if stad_p.contains(Point(mx, mz)):
                    continue
                if near and near_land.contains(Point(mx, mz)):
                    continue
                A = (xs[j], Y[i, j], zs[i]); B = (xs[j + 1], Y[i, j + 1], zs[i])
                C = (xs[j + 1], Y[i + 1, j + 1], zs[i + 1]); D = (xs[j], Y[i + 1, j], zs[i + 1])
                if w4 and stad_near.contains(Point(mx, mz)):
                    continue   # the island's own quay is there: half-wet cells stood up out of the canal as spikes
                if w4:
                    col = QUAY
                elif park_p.contains(Point(mx, mz)) or wood_p.contains(Point(mx, mz)):
                    col = GRASS
                else:
                    col = GROUND
                m = ck(mx, mz)
                # counter-clockwise from above (+y) in three.js: A(x0,z0) -> D(x0,z1) -> C(x1,z1)
                m.tri(A, D, C, col)
                m.tri(A, C, B, col)
                n += 2
        return n

    n1 = ground_grid(6.0, 0, 900)
    n2 = ground_grid(16.0, 900, rmax)
    lap(f'ground {n1 + n2} triangles')

    # ---- bridges
    BRIDGE = srgb2lin((0.52, 0.50, 0.47))
    bpath = os.path.join(SRC, 'osm_bridges.json')
    nb = 0
    bridges_info = []
    decks = None
    if os.path.exists(bpath):
        bw = shore.bridge_ways(json.load(open(bpath))['elements'], to_game, fnum)
        ground = dem.at
        if os.path.exists(os.path.join(SRC, 'dem_near.npz')):   # the 1 m model near the island (build_near.py), Slussen's deck
            dn = shore.NearDEM(None, ref)
            nb_ = (dn.x0 + 2, dn.z0 + 2, dn.x0 + dn.h.shape[1] - 3, dn.z0 + dn.h.shape[0] - 3)

            def ground(x, z):
                x, z = np.asarray(x, float), np.asarray(z, float)
                inside = (x > nb_[0]) & (z > nb_[1]) & (x < nb_[2]) & (z < nb_[3])
                return np.where(inside, dn.top(x, z), dem.at(x, z))
        decks = shore.Decks(bw, ground, water_osm)
        for e in json.load(open(bpath))['elements']:
            t = e.get('tags', {})
            if e['type'] != 'way' or not e.get('geometry'):
                continue
            hw, rw = t.get('highway'), t.get('railway')
            if not hw and not rw:
                continue
            if t.get('layer') and (fnum(t.get('layer')) or 0) < 0:
                continue
            if e['id'] in near_br:
                bridges_info.append(dict(id=e['id'], name=t.get('name'), highway=hw, railway=rw, near=True,
                                         touches=bool(LineString(ll(e['geometry'])).intersects(stad_poly))))
                continue
            pts = ll(e['geometry'])
            line = LineString(pts)
            if line.length < 3:
                continue
            w = fnum(t.get('width')) or (16 if hw in ('primary', 'trunk', 'secondary') else 10 if hw in ('tertiary', 'residential', 'unclassified') else 8 if rw else 4.5)
            deck = line.buffer(w / 2, cap_style=2, join_style=2)
            outside = deck.difference(stad_poly)
            if outside.is_empty or outside.area < 4:
                continue
            ends = [line.coords[0], line.coords[-1]]
            ye = [float(dem.at(np.array([x]), np.array([z]))[0]) for x, z in ends]
            # a bridge over water: its ends' heights, at least 1.5 m over the water, linear along it
            L = line.length
            bridges_info.append(dict(id=e['id'], name=t.get('name'), highway=hw, railway=rw, width=w, length=round(L, 1),
                                     ends=[[round(v, 1) for v in p] for p in ends], touches=bool(line.intersects(stad_poly))))

            def yat(x, z, _id=e['id']):
                return float(decks.y(_id, [x], [z])[0])
            for g in parts_of(outside):
                for tr in poly_tris(g):
                    ys = [yat(x, z) + 0.05 for x, z in tr]
                    m = ck(*tr[0])
                    up_tri(m, tr, ys, BRIDGE)
                    a, b2, c = [np.array([p[0], y - 1.2, p[1]]) for p, y in zip(tr, ys)]
                    n = np.cross(b2 - a, c - a)
                    if n[1] > 0:
                        b2, c = c, b2
                    m.tri(a, b2, c, BRIDGE * 0.6)
                ring = list(g.exterior.coords)
                for (x0, z0), (x1, z1) in zip(ring, ring[1:]):
                    y0, y1 = yat(x0, z0), yat(x1, z1)
                    m = ck(x0, z0)
                    # the deck's edge and a 1.1 m parapet, both faces
                    for yb_, yt_ in ((-1.2, 1.1),):
                        A_, B_, C_, D_ = (x0, y0 + yb_, z0), (x1, y1 + yb_, z1), (x1, y1 + yt_, z1), (x0, y0 + yt_, z0)
                        m.tri(A_, B_, C_, BRIDGE)
                        m.tri(A_, C_, D_, BRIDGE)
                        m.tri(A_, C_, B_, BRIDGE)
                        m.tri(A_, D_, C_, BRIDGE)
                nb += 1
    lap(f'{nb} bridge pieces')
    barricades = barricade_spots(stad_poly, dem, decks) if os.path.exists(bpath) else []
    lap(f'{len(barricades)} barricades: ' + ', '.join(b_['name'] for b_ in barricades))

    # ---- trees: OSM's single trees and crowns in the woods
    rng = random.Random(7)
    rng_np = np.random.default_rng(7)
    # crowns in the woods (one per 35 m2) and the parks (one per 140 m2, the lawns stay open): Skeppsholmen,
    # Kastellholmen and Södermalm's cliffs are mostly trees seen from the water
    for gu, gp, per, sc in ((wood_u, wood_p, 60, 1.35), (park_u, park_p, 170, 1.1)):
        if gu.is_empty:
            continue
        minx, minz, maxx, maxz = gu.bounds
        n = int((maxx - minx) * (maxz - minz) / per)
        xs_, zs_ = rng_np.uniform(minx, maxx, n), rng_np.uniform(minz, maxz, n)
        inside = shapely.contains_xy(gu, xs_, zs_) & (np.hypot(xs_ - cx, zs_ - cz) < rmax)
        for x, z in zip(xs_[inside], zs_[inside]):
            if not stad_p.contains(Point(x, z)) and Hb[int((z - hz0) / HC), int((x - hx0) / HC)] <= 0:
                trees.append((float(x), float(z), sc))
    TREE = [srgb2lin((0.20, 0.27, 0.14)), srgb2lin((0.24, 0.30, 0.15)), srgb2lin((0.17, 0.23, 0.13))]
    nt = 0
    # the near layer (build_near.py) has its own trees in its land
    near_tp = prep(near_land) if not near_land.is_empty else None
    for x, z, s in trees:
        if stad_p.contains(Point(x, z)) or math.hypot(x - cx, z - cz) > rmax or dem.is_water(x, z):
            continue
        if near_tp is not None and near_tp.contains(Point(x, z)):
            continue
        y = float(dem.at(np.array([x]), np.array([z]))[0])
        r = rng.uniform(2.6, 4.0) * s
        hgt = rng.uniform(9, 14) * s
        col = TREE[rng.randrange(3)]
        m = ck(x, z)
        # rounder near the island (the ones across a canal are seen from 30 m), cheap far out
        near_ = walk.exterior.distance(Point(x, z)) < 300
        k = 9 if near_ else 5
        ring1 = [(x + r * math.cos(a), y + hgt * 0.45, z + r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, k, endpoint=False)]
        jit = [rng.uniform(0.85, 1.12) for _ in range(k)]
        ring1 = [(x + (p_[0] - x) * jit[i], p_[1] + rng.uniform(-0.6, 0.6), z + (p_[2] - z) * jit[i]) for i, p_ in enumerate(ring1)]
        ring2 = [(x + r * 0.8 * math.cos(a + 0.4), y + hgt * 0.78, z + r * 0.8 * math.sin(a + 0.4)) for a in np.linspace(0, 2 * math.pi, k, endpoint=False)]
        top, bot = (x, y + hgt, z), (x, y + hgt * 0.22, z)
        for i in range(k):
            j = (i + 1) % k
            for tri in ((bot, ring1[j], ring1[i]), (ring1[i], ring1[j], ring2[j]), (ring1[i], ring2[j], ring2[i]), (ring2[i], ring2[j], top)):
                p = [np.asarray(v, float) for v in tri]
                n = np.cross(p[1] - p[0], p[2] - p[0])
                ln = np.linalg.norm(n)
                if ln < 1e-9:
                    continue
                n = n / ln
                c = np.array([x, y + hgt * 0.55, z])
                if np.dot(n, p[0] - c) < 0:
                    p = [p[0], p[2], p[1]]
                    n = -n
                # a crown is lit as a soft ball: each corner's normal points out from its middle
                ns = []
                for q in p:
                    v = q - c
                    v[1] *= 0.7
                    v = v / max(np.linalg.norm(v), 1e-6)
                    ns.append(v * 0.75 + n * 0.25)
                ns = [v / np.linalg.norm(v) for v in ns]
                m.tri(*p, col * rng.uniform(0.85, 1.15), 0.0, None, ns)
        nt += 1
    lap(f'{nt} trees')

    # ---- light and out
    nodes = []
    stats = dict(triangles=0)
    for (i, j), m in sorted(chunks.items()):
        if not m.P:
            continue
        P, N, A, W, UV = m.arrays()
        Rad = light.shade(P, N, A, W, UV)
        # alpha: 0.5 on a wall with windows, plus 0.49 * the sky's share of the light (backdrop.js: the evening
        # takes the sun's share away with the sun and dims the sky's with the sky)
        C = np.concatenate([np.clip(Rad / COLOR_SCALE, 0, 1), (0.5 * (W > 0.5) + 0.49 * np.clip(light.sky_frac, 0, 1))[:, None]], 1).astype(np.float32)
        nodes.append((f'bd_{i}_{j}', (P, C, UV)))
        stats['triangles'] += len(P) // 3
    lap(f'light baked, {stats["triangles"]} triangles in {len(nodes)} nodes')
    os.makedirs(OUTD, exist_ok=True)
    os.makedirs(os.path.join(CACHE, 'backdrop'), exist_ok=True)
    raw = os.path.join(CACHE, 'backdrop', 'backdrop_raw.glb')
    write_glb(raw, nodes)
    out = os.path.join(OUTD, 'backdrop.glb')
    if not args.no_pack:
        r = subprocess.run(['npx', '-y', 'gltfpack@1.3.0', '-i', raw, '-o', out, '-cc', '-ce', 'ext', '-kn', '-km',
                            '-vp', '14', '-vc', '10', '-vtf', '-kv'], capture_output=True, text=True)
        if r.returncode:
            raise SystemExit(r.stderr)
    stats.update(raw_kb=os.path.getsize(raw) // 1024, glb_kb=os.path.getsize(out) // 1024 if os.path.exists(out) else None,
                 houses=len(houses), trees=nt, bridges=nb)
    meta = dict(
        built=time.strftime('%Y-%m-%d %H:%M'), glb='backdrop.glb', color_scale=COLOR_SCALE, kcal=KCAL,
        centre=[round(cx, 1), round(cz, 1)], r_max=rmax,
        haze=dict(start=1000, length=6000, max=0.5, baked_max=0.88, note='luftperspektiv på kilometers håll, ingen dimma (Kim 2026-11-22): andel luftfärg = max * (1 - exp(-(d - start) / length)); baked_max är det max horizon.webp bakades med'),
        windows=dict(floor=STOREY, note='fönstren ritas i shadern på väggar (COLOR_0.a = 1), TEXCOORD_0 i meter'),
        bridges=[b_ for b_ in bridges_info if b_['touches']],
        decks=decks.report() if decks else [],
        barricades=barricades,
        sources=['OpenStreetMap-bidragsgivare (ODbL 1.0): hus, broar, parker, träd',
                 'Lantmäteriet Markhöjdmodell grid 1 (CC0) via Mapterhorn: marken och vattnet'],
        stats=stats,
    )
    old = os.path.join(OUTD, 'backdrop.json')
    if os.path.exists(old):   # build_horizon.py's entry survives a rebuild of the near layer
        prev = json.load(open(old))
        if 'horizon' in prev:
            meta['horizon'] = prev['horizon']
        if 'near' in prev and near:
            meta['near'] = prev['near']
            meta['sources'] = sorted(set(meta['sources'] + prev.get('sources', [])))
    json.dump(meta, open(os.path.join(OUTD, 'backdrop.json'), 'w'), ensure_ascii=False, indent=1)
    lap(f'{out}: {stats}')


if __name__ == '__main__':
    main()
