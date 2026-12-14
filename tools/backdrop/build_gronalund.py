"""Gröna Lund in the backdrop (Kim 2026-12-14: "gör om gröna lund så att det ser ut som gröna lund"): the rides that
carry the park's silhouette from the water, as one light model of its own beside the near shores (build_near.py keeps
the park's houses, low and in the park's colours, and leaves the rides' OSM "buildings" out).

    python3 -I tools/backdrop/build_gronalund.py osm <overpass.json>   # OSM -> tools/backdrop/gronalund_data.json
    python3 -I tools/backdrop/build_gronalund.py                       # the model

The park as it stood in the season of 2026 (docs/kulissen.md, Gröna Lund, has the sources): Eclipse, Fritt Fall,
Ikaros, Katapulten, Insane, Monster, Twister, Kvasten and Kättingflygaren. Not Jetline (closed 2023, taken down the
winter of 2025 to 2026) and not Vilda Musen (closed 2026, rebuilt for 2027).

The OSM query behind gronalund_data.json (overpass-api.de, fetched 2026-12-14, ODbL):
    [out:json][timeout:120];
    ( nwr["attraction"](59.3205,18.0915,59.3262,18.1010); nwr["tourism"="theme_park"](59.3205,18.0915,59.3262,18.1010);
      nwr["roller_coaster"](59.3205,18.0915,59.3262,18.1010); way["man_made"~"pier|quay"](59.3205,18.0915,59.3262,18.1010);
      way["building"](59.3205,18.0915,59.3262,18.1010); way["building:part"](59.3205,18.0915,59.3262,18.1010); );
    out geom;

One mesh, one draw: every vertex carries its light in COLOR_0 (the island's sun and sky, as build_backdrop.py's Light,
no shadows: the rides stand over everything round them; alpha = the sky's share of it, for the evening), and in
TEXCOORD_0 the number of the part it moves with (0 stands still) and of its light at night (0 none): web/src/
gronalund.js turns and lifts the parts in the vertex shader and adds the night's light. The bulbs (light strings, the
rides' outlines) are points in gronalund.json. Metres, x east, y up, z south, relative to ORIGIN.

Out: web/public/assets/backdrop/gronalund.glb (meshopt) and gronalund.json (parts, paths, bulbs, palettes).
"""
import json
import math
import os
import struct
import subprocess
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, 'tools', 'terrain'))
DATA = os.path.join(HERE, 'gronalund_data.json')
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
OUTD = os.path.join(ROOT, 'web', 'public', 'assets', 'backdrop')
WORK = os.path.join(ROOT, 'blender', 'cache', 'gronalund')
ORIGIN = (1440.0, 0.0, 200.0)
COLOR_SCALE = 2.0     # vertex colour = radiance / COLOR_SCALE, as the far layer (backdrop.json color_scale)
SIGN = True             # the park's name on the quay, facing the water (ours: Park.quay)
BOX = (1300, 40, 1580, 330)   # the park and a little round it, game metres

# The rides that are built here: their OSM "buildings" are left out of the near layer (build_near.py), and so are the
# two that are gone (Jetline and its station).
RIDE_IDS = {
    877287650: 'Eclipse (tornet)', 238784202: 'Eclipse (plattformen)', 1122922291: 'Fritt Fall', 1122927971: 'Katapulten',
    1122930534: 'Ikaros', 116067382: 'Kättingflygaren', 240080461: 'Jetline (riven)', 240080462: 'Jetlines station (riven)',
    1122935083: 'Lyktan (ett litet torn för barn, inte byggt)',
    1315193973: 'Monsters pelare', 1315193974: 'Monsters pelare', 1315193975: 'Monsters pelare',
}
# Houses in the park whose look shows in the photos (docs/kulissen.md): tags laid over OSM's
HOUSE_TAGS = {
    # the pale blue house with white trim and red tiles behind the chair swing (the photo from Kastellholmen; OSM's node Lustiga Huset lies in it)
    221564005: {'building:levels': '2', 'building:colour': '#9dbfe6', 'roof:material': 'roof_tiles', 'roof:shape': 'hipped'},
    656252745: {'building:levels': '2', 'building:colour': '#9dbfe6', 'roof:material': 'roof_tiles', 'roof:shape': 'hipped'},
    221564001: {'building:levels': '1', 'building:colour': '#e9e6dc', 'roof:material': 'roof_tiles', 'roof:shape': 'hipped'},   # OSM's node Kärlekstunneln lies in it
    656252736: {'building:levels': '1', 'building:colour': '#e9e6dc', 'roof:colour': '#3c3f42'},
    116337358: {'height': '12', 'building:colour': '#3b3d42', 'roof:shape': 'flat', 'roof:colour': '#2a2b2e'},                  # Stora Scen (OSM's name): a dark stage house
    189539225: {'building:colour': '#6b5644', 'roof:colour': '#3a3a3c'},                                                         # the brown hall by Monster
    241793135: {'building:levels': '1', 'building:colour': '#e9e6dc', 'roof:colour': '#3c3f42'},                                 # the low white house at the ferry pier
    241949321: {'building:levels': '2', 'building:colour': '#e8c877', 'roof:material': 'roof_tiles'},                            # the yellow house with red tiles
}
# the rest of the park's houses (kiosks, pavilions, halls) have no tags in OSM: one storey (two for the big ones), in the
# colours the photos show along the water: white and cream wood, some yellow, falu red and green; roofs dark, tiled or green
PARK_FACADES = ['#ece9df', '#ece9df', '#ece9df', '#e6dfc9', '#ecdca6', '#e2c873', '#a5372c', '#7c2f25', '#4e7a5a', '#d4dfd9']
PARK_ROOFS = [{'roof:colour': '#3c3f42'}, {'roof:colour': '#3c3f42'}, {'roof:colour': '#2f3134'}, {'roof:material': 'roof_tiles'},
              {'roof:colour': '#6e3327'}, {'roof:colour': '#3f7a5c'}]


def park_polygon():
    from shapely.geometry import Polygon
    return Polygon(json.load(open(DATA))['park']['ring'])


def park_tags(el_id, t, area):
    """OSM's tags for a house in the park with what OSM lacks filled in (build_near.py): without them every pavilion
    became a five-storey house in Gamla stan's colours."""
    t = dict(t)
    t.update(HOUSE_TAGS.get(el_id, {}))
    if t.get('building') in ('roof', 'carport', 'kiosk'):
        return t
    if 'height' not in t and 'building:levels' not in t:
        t['building:levels'] = '2' if area >= 250 else '1'
    k = (el_id * 2654435761) >> 7
    if not (t.get('building:colour') or t.get('colour')):
        t['building:colour'] = PARK_FACADES[k % len(PARK_FACADES)]
    if not (t.get('roof:colour') or t.get('roof:material')):
        t.update(PARK_ROOFS[(k >> 5) % len(PARK_ROOFS)])
    return t


def log(*a):
    print('[grönan]', *a, flush=True)


def lin(c):
    c = np.asarray(c, np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def hexlin(s):
    s = s.lstrip('#')
    return lin([int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)])


# ------------------------------------------------------------------ OSM -> gronalund_data.json
def stage_osm(path):
    import build_backdrop as B
    d = json.load(open(path))
    out = dict(source='OpenStreetMap contributors, ODbL 1.0', osm_base=d.get('osm3s', {}).get('timestamp_osm_base'),
               note='game metres (x east, z south), tools/terrain to_game; made by build_gronalund.py osm', tracks=[], nodes={}, park=None, piers=[], houses=[])

    def xz(el):
        lon = np.array([p['lon'] for p in el['geometry']])
        lat = np.array([p['lat'] for p in el['geometry']])
        x, z = B.to_game(lon, lat)
        return [[round(float(a), 2), round(float(b), 2)] for a, b in zip(x, z)]
    for el in d['elements']:
        t = el.get('tags', {})
        if el['type'] == 'node':
            if t.get('name') and (t.get('attraction') or t.get('tourism') == 'attraction'):
                x, z = B.to_game(np.array([el['lon']]), np.array([el['lat']]))
                out['nodes'][t['name']] = [round(float(x[0]), 1), round(float(z[0]), 1)]
            continue
        if el['type'] != 'way' or 'geometry' not in el:
            continue
        p = xz(el)
        cx, cz = np.mean([q[0] for q in p]), np.mean([q[1] for q in p])
        if not (BOX[0] < cx < BOX[2] and BOX[1] < cz < BOX[3]):
            continue
        if t.get('tourism') == 'theme_park':
            out['park'] = dict(id=el['id'], ring=p)
        elif t.get('roller_coaster') == 'track':
            out['tracks'].append(dict(id=el['id'], name=t.get('name'), layer=int(t.get('layer', 0)), pts=p))
        elif t.get('man_made') == 'pier':
            out['piers'].append(dict(id=el['id'], ring=p))
        elif 'building' in t or 'building:part' in t:
            out['houses'].append(dict(id=el['id'], name=t.get('name'), at=[round(float(cx), 1), round(float(cz), 1)],
                                      ring=p if el['id'] in RIDE_IDS or t.get('attraction') else None,
                                      tags={k: v for k, v in t.items() if k in ('attraction', 'height', 'building', 'building:levels')}))
    json.dump(out, open(DATA, 'w'), ensure_ascii=False, separators=(',', ':'))
    log(f"{len(out['tracks'])} spårbitar, {len(out['houses'])} hus, {len(out['piers'])} bryggor, {os.path.getsize(DATA) // 1024} kB")


# ------------------------------------------------------------------ the mesh
class Mesh:
    """Triangles with a flat normal each: P (n, 3, 3), albedo (linear), the night's light and the part they move with."""

    def __init__(self):
        self.P, self.A, self.G, self.K, self.T = [], [], [], [], []
        self.part = 0
        self.org = np.zeros(3)      # what is added to every point (a part's geometry is local to its pivot)

    def tris(self, P, alb, glow=0, two=False, away=None):
        P = np.asarray(P, np.float64).reshape(-1, 3, 3)
        if away is not None and len(P):
            # closed shapes: every face turned away from a point inside
            n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
            flip = (n * (P.mean(1) - np.asarray(away, np.float64))).sum(1) < 0
            P[flip] = P[flip][:, [0, 2, 1]]
        n = len(P)
        self.P.append(P + self.org)
        self.A.append(np.broadcast_to(np.asarray(alb, np.float64), (n, 3)).copy())
        self.G.append(np.full(n, glow, np.int32))
        self.K.append(np.full(n, self.part, np.int32))
        self.T.append(np.full(n, 1 if two else 0, np.int32))

    def quad(self, a, b, c, d, alb, glow=0, two=True, away=None):
        self.tris([a, b, c, a, c, d], alb, glow, two, away)

    def beam(self, a, b, w, alb, h=None, glow=0, caps=False, up=(0, 1, 0)):
        """A bar from a to b, w wide and h high (square when h is None)."""
        a, b = np.asarray(a, np.float64), np.asarray(b, np.float64)
        d = b - a
        L = np.linalg.norm(d)
        if L < 1e-6:
            return
        d /= L
        u = np.cross(d, np.asarray(up, np.float64))
        if np.linalg.norm(u) < 1e-3:
            u = np.cross(d, np.array([1.0, 0, 0]))
        u /= np.linalg.norm(u)
        v = np.cross(u, d)
        h = w if h is None else h
        c = [(-u * w - v * h) / 2, (u * w - v * h) / 2, (u * w + v * h) / 2, (-u * w + v * h) / 2]
        T = []
        for i in range(4):
            j = (i + 1) % 4
            T += [a + c[i], a + c[j], b + c[j], a + c[i], b + c[j], b + c[i]]
        if caps:
            T += [a + c[0], a + c[1], a + c[2], a + c[0], a + c[2], a + c[3], b + c[0], b + c[1], b + c[2], b + c[0], b + c[2], b + c[3]]
        self.tris(T, alb, glow, away=(a + b) / 2)

    def ribbon(self, a, b, w, alb, normal, glow=0):
        """A flat strip from a to b, w wide, lying in the plane whose normal is given (seen from both sides)."""
        a, b = np.asarray(a, np.float64), np.asarray(b, np.float64)
        d = b - a
        L = np.linalg.norm(d)
        if L < 1e-6:
            return
        u = np.cross(d / L, np.asarray(normal, np.float64))
        u = u / max(np.linalg.norm(u), 1e-9) * w / 2
        self.quad(a - u, a + u, b + u, b - u, alb, glow, two=True)

    def frustum(self, c, y0, y1, r0, r1, n, alb, glow=0, rot=0.0, caps=(False, True)):
        """An n-sided cone or cylinder round the vertical through c (x, z)."""
        cx, cz = c
        T = []
        ang = [rot + 2 * math.pi * i / n for i in range(n + 1)]
        for i in range(n):
            a0, a1 = ang[i], ang[i + 1]
            p00 = (cx + r0 * math.cos(a0), y0, cz + r0 * math.sin(a0))
            p01 = (cx + r0 * math.cos(a1), y0, cz + r0 * math.sin(a1))
            p10 = (cx + r1 * math.cos(a0), y1, cz + r1 * math.sin(a0))
            p11 = (cx + r1 * math.cos(a1), y1, cz + r1 * math.sin(a1))
            if r1 > 1e-6:
                T += [p00, p01, p11, p00, p11, p10]
            else:
                T += [p00, p01, (cx, y1, cz)]
            if caps[0] and r0 > 1e-6:
                T += [(cx, y0, cz), p01, p00]
            if caps[1] and r1 > 1e-6:
                T += [(cx, y1, cz), p10, p11]
        self.tris(T, alb, glow, away=(cx, (y0 + y1) / 2, cz))

    def box(self, c, size, alb, glow=0, yaw=0.0):
        """A box round c (x, y, z), size (sx, sy, sz), turned yaw round the vertical."""
        sx, sy, sz = [s / 2 for s in size]
        cs, sn = math.cos(yaw), math.sin(yaw)
        V = []
        for dx in (-sx, sx):
            for dy in (-sy, sy):
                for dz in (-sz, sz):
                    V.append((c[0] + dx * cs + dz * sn, c[1] + dy, c[2] - dx * sn + dz * cs))
        F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        T = []
        for a, b, c_, d in F:
            T += [V[a], V[b], V[c_], V[a], V[c_], V[d]]
        self.tris(T, alb, glow, away=c)

    def sphere(self, c, r, alb, glow=0, nlat=5, nlon=8, sy=1.0):
        T = []
        for i in range(nlat):
            t0, t1 = math.pi * i / nlat, math.pi * (i + 1) / nlat
            for j in range(nlon):
                p0, p1 = 2 * math.pi * j / nlon, 2 * math.pi * (j + 1) / nlon
                q = lambda t, p: (c[0] + r * math.sin(t) * math.cos(p), c[1] + r * sy * math.cos(t), c[2] + r * math.sin(t) * math.sin(p))
                a, b, c_, d = q(t0, p0), q(t0, p1), q(t1, p1), q(t1, p0)
                if i > 0:
                    T += [a, b, c_]
                if i < nlat - 1:
                    T += [a, c_, d]
        self.tris(T, alb, glow, away=c)

    def tube(self, pts, r, alb, n=5, glow=0, closed=False):
        """A tube along a polyline (n sides)."""
        P = np.asarray(pts, np.float64)
        keep = np.r_[True, np.linalg.norm(np.diff(P, axis=0), axis=1) > 1e-4]      # no point twice running
        P = P[keep]
        if closed and len(P) > 2 and np.linalg.norm(P[0] - P[-1]) < 1e-4:
            P = P[:-1]
        m = len(P)
        if m < 2:
            return
        rings = []
        for i in range(m):
            a = P[i - 1] if (i > 0 or closed) else P[i]
            b = P[(i + 1) % m] if (i < m - 1 or closed) else P[i]
            d = b - a
            d /= max(np.linalg.norm(d), 1e-9)
            u = np.cross(d, np.array([0, 1.0, 0]))
            if np.linalg.norm(u) < 0.05:
                u = np.cross(d, np.array([1.0, 0, 0]))
            u /= np.linalg.norm(u)
            v = np.cross(u, d)
            rings.append([P[i] + r * (math.cos(2 * math.pi * k / n) * u + math.sin(2 * math.pi * k / n) * v) for k in range(n)])
        T, C = [], []
        for i in range(m if closed else m - 1):
            A, Bq = rings[i], rings[(i + 1) % m]
            mid = (P[i] + P[(i + 1) % m]) / 2
            for k in range(n):
                k2 = (k + 1) % n
                tri = [A[k], A[k2], Bq[k2], A[k], Bq[k2], Bq[k]]
                T += tri
                C += [mid, mid]
        T = np.asarray(T).reshape(-1, 3, 3)
        C = np.asarray(C)
        nn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
        flip = (nn * (T.mean(1) - C)).sum(1) < 0
        T[flip] = T[flip][:, [0, 2, 1]]
        self.tris(T, alb, glow)

    def lattice(self, c, y0, y1, w, alb, bay=3.0, chord=0.38, brace=0.26, glow=0, inner=None):
        """A square lattice tower round c (x, z): four chords, and a tie and a diagonal per bay and face."""
        cx, cz = c
        h = w / 2
        cor = [(cx - h, cz - h), (cx + h, cz - h), (cx + h, cz + h), (cx - h, cz + h)]
        for x, z in cor:
            self.beam((x, y0, z), (x, y1, z), chord, alb, glow=glow, up=(1, 0, 0))
        nb = max(1, int(round((y1 - y0) / bay)))
        for f in range(4):
            (xa, za), (xb, zb) = cor[f], cor[(f + 1) % 4]
            nrm = ((za - zb), 0.0, (xb - xa))
            for i in range(nb):
                ya, yb = y0 + (y1 - y0) * i / nb, y0 + (y1 - y0) * (i + 1) / nb
                self.ribbon((xa, yb, za), (xb, yb, zb), brace, alb, nrm, glow)
                if (i + f) % 2:
                    self.ribbon((xa, ya, za), (xb, yb, zb), brace, alb, nrm, glow)
                else:
                    self.ribbon((xb, ya, zb), (xa, yb, za), brace, alb, nrm, glow)
        if inner:
            self.box((cx, (y0 + y1) / 2, cz), (inner[0], y1 - y0, inner[0]), inner[1], glow)

    def arrays(self):
        P = np.concatenate(self.P)
        return P, np.concatenate(self.A), np.concatenate(self.G), np.concatenate(self.K), np.concatenate(self.T)


class Light:
    """The island's sun and sky on a free-standing surface (build_backdrop.py's Light without the height field)."""

    def __init__(self, man):
        s = man['lighting']['sol']
        self.L = np.array(s['sun']['direction_to_sun'], np.float64)
        self.L /= np.linalg.norm(self.L)
        self.Es = s['sun']['intensity'] * np.array(s['sun']['color'])
        hz = np.array(s['sky']['horizon'])
        self.sky_col = hz / hz.mean()
        self.Ek = s['sky']['ground_irradiance_from_sky']

    def shade(self, N, A, two, turning):
        """Radiance and the sky's share per triangle. two: lit from both sides; turning: the mean over a full turn
        round the vertical (what moves round carries no fixed sun side)."""
        N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        cos = N @ self.L
        cos = np.where(two > 0, np.abs(cos), np.clip(cos, 0, None))
        if turning.any():
            nh = np.hypot(N[:, 0], N[:, 2])
            lh = math.hypot(self.L[0], self.L[2])
            acc = np.zeros(len(N))
            for k in range(16):
                c = N[:, 1] * self.L[1] + nh * lh * math.cos(2 * math.pi * (k + 0.5) / 16)
                acc += np.where(two > 0, np.abs(c), np.clip(c, 0, None))
            cos = np.where(turning, acc / 16, cos)
        up = np.where(two > 0, np.abs(N[:, 1]), N[:, 1])
        skyf = 0.5 + 0.5 * up
        Esun = self.Es[None, :] * cos[:, None]
        E = Esun + self.Ek * self.sky_col[None, :] * skyf[:, None] + (0.5 - 0.5 * up)[:, None] * 0.18 * (self.Es * 0.45 + self.Ek)[None, :] * 0.6
        sky = 1 - Esun.sum(1) / np.maximum(E.sum(1), 1e-6)
        return A * E / math.pi, sky


# ------------------------------------------------------------------ colours (sRGB as seen in the photos)
C = {k: lin(v) for k, v in dict(
    white=(0.93, 0.93, 0.91), offwhite=(0.82, 0.83, 0.84), cream=(0.90, 0.86, 0.74), silverw=(0.84, 0.85, 0.86), steel=(0.60, 0.61, 0.63),
    grey=(0.52, 0.53, 0.54), concrete=(0.58, 0.57, 0.55), dark=(0.16, 0.16, 0.18), black=(0.07, 0.07, 0.08), anthracite=(0.17, 0.19, 0.24),
    gold=(0.84, 0.64, 0.18), bronze=(0.50, 0.44, 0.30), yellow=(0.93, 0.76, 0.12), purple=(0.33, 0.27, 0.66), red=(0.60, 0.10, 0.09),
    wood=(0.45, 0.33, 0.22), pile=(0.20, 0.17, 0.14), deck=(0.42, 0.36, 0.29), green=(0.20, 0.52, 0.42), blue=(0.20, 0.36, 0.70),
    orange=(0.90, 0.45, 0.10), canopy_y=(0.93, 0.82, 0.38), canopy_g=(0.55, 0.70, 0.45), flag_b=(0.10, 0.32, 0.62), flag_y=(0.96, 0.80, 0.10),
    flag_g=(0.10, 0.42, 0.22), board=(0.07, 0.26, 0.17), seat_r=(0.75, 0.12, 0.10), seat_b=(0.12, 0.28, 0.66), tile=(0.66, 0.30, 0.20)).items()}

# the night's light on a surface (linear radiance, before the exposure; backdrop.js WINDOW_E is 0.55 * (1, 0.7, 0.4))
GLOW = [
    ('none', (0, 0, 0)),
    ('warm', (0.42, 0.33, 0.20)),        # a tower in its own floodlights
    ('blue', (0.05, 0.14, 0.52)),        # Katapulten (the photo from Södermalm, 2018)
    ('gold', (0.80, 0.56, 0.16)),        # the sun and the globe
    ('white', (0.40, 0.42, 0.46)),       # Insane's track
    ('sign', (1.20, 0.95, 0.50)),        # the letters
    ('purple', (0.22, 0.14, 0.40)),
    ('red', (0.42, 0.05, 0.04)),
    ('tent', (0.60, 0.44, 0.18)),        # the carousel's canopy from below
]
GI = {k: i for i, (k, _) in enumerate(GLOW)}
# the bulbs (linear radiance of a point; backdrop.js LAMP_E * LAMP_I is 1.4 * (1, 0.66, 0.34))
BULB = [('warm', (1.5, 1.0, 0.5)), ('white', (1.3, 1.3, 1.25)), ('red', (1.6, 0.12, 0.08)), ('blue', (0.2, 0.5, 1.6)),
        ('green', (0.2, 1.3, 0.5)), ('gold', (1.6, 1.15, 0.35))]
BI = {k: i for i, (k, _) in enumerate(BULB)}

FONT = {   # 5 wide, 8 high (the top row is for the dots of Ö); own letters, block capitals
    'G': ['.....', '.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
    'R': ['.....', '####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
    'Ö': ['.#.#.', '.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    'N': ['.....', '#...#', '##..#', '#.#.#', '#.#.#', '#..##', '#...#', '#...#'],
    'A': ['.....', '.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    'L': ['.....', '#....', '#....', '#....', '#....', '#....', '#....', '#####'],
    'U': ['.....', '#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    'D': ['.....', '####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
    ' ': ['.....'] * 8,
}


class Park:
    def __init__(self):
        import shore
        man = json.load(open(os.path.join(CITY, 'manifest.json')))
        ref = json.load(open(os.path.join(CITY, 'terrain.json')))['ref_m']
        self.data = json.load(open(DATA))
        self.dem = shore.NearDEM(None, ref)
        self.light = Light(man)
        self.m = Mesh()
        self.parts = [dict(name='still', kind='still')]
        self.turning = {0: False}
        self.bulbs = []          # [x, y, z, palette, part] in the mesh's frame (a part's: local to its pivot)
        self.paths = {}
        self.report = {}
        self.proxy = []          # boxes round the rides for the visibility bake, in the mesh's frame

    def ground(self, x, z):
        return float(self.dem.at(np.array([x]), np.array([z]))[0])

    def new_part(self, spec, turning=True):
        self.parts.append(spec)
        i = len(self.parts) - 1
        self.turning[i] = turning
        self.m.part = i
        self.m.org = np.zeros(3)
        return i

    def still(self):
        self.m.part = 0
        self.m.org = -np.asarray(ORIGIN)

    def bulb(self, p, kind='warm', part=0):
        o = np.zeros(3) if part else np.asarray(ORIGIN)
        self.bulbs.append([round(float(p[0] - o[0]), 2), round(float(p[1] - o[1]), 2), round(float(p[2] - o[2]), 2), BI[kind], part])

    def prox(self, x0, y0, z0, x1, y1, z1):
        o = ORIGIN
        self.proxy.append([round(v, 1) for v in (x0 - o[0], y0 - o[1], z0 - o[2], x1 - o[0], y1 - o[1], z1 - o[2])])

    def prox_line(self, P, base, pad=3.0):
        self.prox(float(P[:, 0].min()) - pad, base, float(P[:, 2].min()) - pad, float(P[:, 0].max()) + pad, float(P[:, 1].max()) + pad, float(P[:, 2].max()) + pad)

    def rel(self, x, y, z):
        return [round(x - ORIGIN[0], 2), round(y - ORIGIN[1], 2), round(z - ORIGIN[2], 2)]

    # -------------------------------------------------------------- the towers
    def eclipse(self):
        """Eclipse, a Funtime StarFlyer (2013): 121 m to the tip (gronalund.com; OSM way 877287650 height 121). A pale
        lattice tower 4.6 m wide with a gilded globe of hoops, a turned spire, a mast and a pennant (the photos of 2024
        and April 2026, measured against the 121 m: the lattice ends at 92 m, the globe is 8 m across at 94 to 103 m,
        the spire reaches 110 m). The park gives the swings' height as 95 m; the star here stops at 86 m, under the
        collar the photos show. Place: OSM."""
        m, (x, z) = self.m, (1449.8, 226.2)
        g = self.ground(x, z)
        W = 4.6
        self.still()
        m.frustum((x, z), g, g + 1.1, 11.5, 11.5, 20, C['cream'], caps=(False, True))            # the platform (OSM: 23 m across)
        m.lattice((x, z), g + 1.1, g + 92, W, C['silverw'], bay=4.6, chord=0.5, brace=0.32, glow=GI['warm'], inner=(1.3, C['bronze']))
        for k in range(4):                                                                         # the floodlights' booms
            a = math.pi / 4 + k * math.pi / 2
            tip = (x + 7.5 * math.cos(a), g + 90.5, z + 7.5 * math.sin(a))
            m.beam((x, g + 90.5, z), tip, 0.24, C['steel'])
            self.bulb(tip, 'white')
        m.frustum((x, z), g + 92, g + 93.0, 3.0, 3.5, 10, C['gold'], glow=GI['gold'], caps=(True, False))
        m.frustum((x, z), g + 93.0, g + 94.3, 3.5, 2.4, 10, C['gold'], glow=GI['gold'])
        yc, R, SY = g + 98.8, 4.1, 1.12
        for k in range(6):                                                                         # the globe: hoops
            a = k * math.pi / 6
            ring = [(x + R * math.sin(t) * math.cos(a), yc + R * SY * math.cos(t), z + R * math.sin(t) * math.sin(a)) for t in np.linspace(0, 2 * math.pi, 15)[:-1]]
            m.tube(ring, 0.24, C['gold'], n=4, glow=GI['gold'], closed=True)
        for lat in (-0.55, 0.0, 0.55):
            rr, yy = R * math.cos(lat), yc + R * SY * math.sin(lat)
            ring = [(x + rr * math.cos(t), yy, z + rr * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 15)[:-1]]
            m.tube(ring, 0.28, C['gold'], n=4, glow=GI['gold'], closed=True)
        m.sphere((x, yc, z), 1.3, C['gold'], glow=GI['gold'], nlat=4, nlon=6)
        yt = yc + R * SY
        m.frustum((x, z), yt - 0.3, yt + 1.0, 1.9, 1.1, 8, C['gold'], glow=GI['gold'])
        m.frustum((x, z), yt + 1.0, yt + 2.6, 1.1, 0.45, 8, C['gold'], glow=GI['gold'])
        m.sphere((x, yt + 3.1, z), 0.85, C['gold'], glow=GI['gold'], nlat=3, nlon=6)
        m.frustum((x, z), yt + 3.6, yt + 6.6, 0.5, 0.12, 6, C['gold'], glow=GI['gold'])
        top = g + 121.0
        m.beam((x, yt + 6.2, z), (x, top, z), 0.22, C['gold'], up=(1, 0, 0))
        m.tris([(x, top, z), (x, top - 1.7, z), (x + 4.2, top - 0.85, z + 0.7)], C['flag_b'], two=True)    # the pennant
        m.tris([(x, top - 0.55, z), (x, top - 1.15, z), (x + 3.4, top - 0.85, z + 0.55)], C['flag_y'], two=True)
        for k in range(4):                                                                         # bulbs up the chords
            cx, cz = x + W / 2 * (1 if k in (1, 2) else -1), z + W / 2 * (1 if k >= 2 else -1)
            for y in np.arange(g + 8, g + 92, 6.0):
                self.bulb((cx, y, cz), 'warm')
        for k in range(8):
            a = k * math.pi / 4
            self.bulb((x + R * math.cos(a), yc, z + R * math.sin(a)), 'gold')
        self.bulb((x, top, z), 'red')
        # the star: twelve arms round the tower, two swings on eight-metre chains under each (24 riders, 8 m chains:
        # gronalund.com), going up and down the tower while it turns
        i = self.new_part(dict(name='eclipse', kind='spin', at=self.rel(x, g, z), omega=0.8, period=100,
                               y=[[0, 12], [6, 12], [30, 84], [54, 86], [68, 60], [80, 84], [94, 14], [100, 12]]))
        m.box((0, 0, 0), (6.6, 1.9, 6.6), C['gold'] * 0.85, glow=GI['gold'])
        Ra, splay, Lc = 10.0, math.radians(40), 8.0
        tips = []
        for k in range(12):
            a = k * math.pi / 6
            tip = (Ra * math.cos(a), 1.3, Ra * math.sin(a))
            tips.append(tip)
            m.beam((3.2 * math.cos(a), 0.2, 3.2 * math.sin(a)), tip, 0.34, C['white'], glow=GI['warm'])
            self.bulb(tip, 'gold', i)
            self.bulb((6.4 * math.cos(a), 0.9, 6.4 * math.sin(a)), 'gold', i)
            for s in (-1, 1):
                ta = a + s * 0.065
                top_ = (Ra * math.cos(ta), 1.2, Ra * math.sin(ta))
                rr = Ra + Lc * math.sin(splay)
                seat = (rr * math.cos(ta), 1.2 - Lc * math.cos(splay), rr * math.sin(ta))
                m.beam(top_, seat, 0.13, C['steel'])
                m.box(seat, (1.0, 1.2, 1.0), C['seat_r'] if (k + (s > 0)) % 2 else C['seat_b'], yaw=-ta)
        m.tube(tips, 0.18, C['white'], n=4, closed=True)
        self.prox(x - 6, g, z - 6, x + 6, g + 122, z + 6)
        self.prox(x - 17, g + 6, z - 17, x + 17, g + 90, z + 17)
        self.report['Eclipse'] = dict(at=[x, z], ground=round(g, 1), lattice=92, globe=[94.3, round(yt - g, 1)], tip=121.0, width=W)

    def fritt_fall(self):
        """Fritt Fall, Intamin (1998; Tilt 2004): the drop is 80 m (gronalund.com; OSM way
        1122922291 height 80). A white shaft with a rail on two sides, a six-sided white head, a white drum and a mast
        (the photos; measured in them the head sits at 77 to 82 m, the drum to 87 m and the mast's tip at about 105 m;
        sv.wikipedia gives the tower 100 m). Place: OSM."""
        m, (x, z) = self.m, (1491.2, 194.3)
        g = self.ground(x, z)
        self.still()
        m.frustum((x, z), g, g + 77.5, 1.7, 1.6, 8, C['white'], glow=GI['warm'], rot=math.pi / 8)
        for s in (-1, 1):                                                           # the rails, north and south
            m.beam((x, g + 2, z + s * 1.95), (x, g + 76, z + s * 1.95), 0.6, C['grey'], h=0.5, up=(1, 0, 0))
        m.frustum((x, z), g + 77.5, g + 79.2, 1.8, 3.0, 6, C['offwhite'], caps=(True, False))
        m.frustum((x, z), g + 79.2, g + 82.0, 3.0, 2.8, 6, C['white'], glow=GI['warm'], caps=(False, True))
        m.frustum((x, z), g + 82.0, g + 87.3, 2.4, 2.4, 10, C['white'], glow=GI['warm'], caps=(False, True))
        m.frustum((x, z), g + 84.3, g + 85.0, 2.48, 2.48, 10, C['steel'])
        m.beam((x, g + 87.3, z), (x, g + 105, z), 0.36, C['white'], up=(1, 0, 0))
        for y in (92.0, 96.0):
            m.beam((x - 1.1, g + y, z), (x + 1.1, g + y, z), 0.15, C['white'])
        self.bulb((x, g + 105, z), 'red')
        for k in range(6):
            a = k * math.pi / 3
            self.bulb((x + 3.0 * math.cos(a), g + 79.2, z + 3.0 * math.sin(a)), 'white')
        for y in np.arange(g + 10, g + 77, 7.0):
            self.bulb((x - 1.75, y, z), 'warm')
        # two gondolas (Fritt Fall and Fritt Fall Tilt), four seats each: up at 3 m/s, held, dropped
        for s, ph in ((-1, 0.0), (1, 31.0)):
            i = self.new_part(dict(name='frittfall_' + ('n' if s < 0 else 's'), kind='lift', at=self.rel(x, g, z + s * 2.9), period=62, phase=ph,
                                   y=[[0, 3], [24, 74], [29, 74], [30.2, 62], [31.3, 40], [32.2, 18], [33.4, 6], [35.5, 3], [62, 3]]), turning=False)
            m.box((0, 0, 0), (3.8, 1.6, 1.3), C['dark'])
            for q in range(4):
                m.box((-1.35 + q * 0.9, 0.1, s * 0.85), (0.7, 1.3, 0.6), C['seat_r'])
            self.bulb((-1.8, 0.9, s * 0.9), 'white', i)
            self.bulb((1.8, 0.9, s * 0.9), 'white', i)
        self.prox(x - 6, g, z - 6, x + 6, g + 106, z + 6)
        self.report['Fritt Fall'] = dict(at=[x, z], ground=round(g, 1), drop=80, head=[77.5, 82], drum=87.3, mast=105)

    def ikaros(self):
        """Ikaros, Intamin (2017): 95 m with the sun on top (gronalund.com; OSM way 1122930534 height 95), the riders tip
        face down at 76 m (sv.wikipedia). A grey lattice tower with a machine house and a gilded sun with
        sixteen flames (the photos). Place: OSM."""
        m, (x, z) = self.m, (1397.5, 198.4)
        g = self.ground(x, z)
        W = 3.8
        self.still()
        m.lattice((x, z), g, g + 81.5, W, C['steel'], bay=3.8, chord=0.46, brace=0.3, glow=GI['warm'], inner=(1.5, C['dark']))
        m.box((x, g + 83.4, z), (4.2, 3.8, 4.2), C['grey'])
        m.box((x, g + 85.6, z), (4.5, 0.7, 4.5), C['gold'], glow=GI['gold'])
        for k in range(4):
            a = k * math.pi / 2
            tip = (x + 6.2 * math.cos(a), g + 85.2, z + 6.2 * math.sin(a))
            m.beam((x, g + 85.2, z), tip, 0.22, C['steel'])
            self.bulb(tip, 'white')
        # the sun: a disc with sixteen flames, two of them crossed so that it is a sun from every side
        R, RL, RS = 2.45, 5.4, 4.3
        yc = g + 95.0 - RL
        m.beam((x, g + 85.9, z), (x, yc - R + 0.2, z), 0.7, C['gold'], up=(1, 0, 0), glow=GI['gold'])
        for ax in ((1.0, 0.0), (0.0, 1.0)):
            def P(u, v, d=0.0):
                return (x + ax[0] * u + ax[1] * d, yc + v, z + ax[1] * u - ax[0] * d)
            for side in (-0.25, 0.25):
                T = []
                for k in range(16):
                    a0, a1 = 2 * math.pi * k / 16, 2 * math.pi * (k + 1) / 16
                    T += [P(0, 0, side), P(R * math.cos(a0), R * math.sin(a0), side), P(R * math.cos(a1), R * math.sin(a1), side)]
                m.tris(T, C['gold'], glow=GI['gold'], two=True)
            T = []
            for k in range(16):
                a = 2 * math.pi * (k + 0.5) / 16
                r1 = RL if k % 2 == 0 else RS
                bend = 0.2 if k % 2 == 0 else -0.14           # the flames lean, as the real ones curl
                T += [P(R * 0.96 * math.cos(a - 0.18), R * 0.96 * math.sin(a - 0.18)), P(R * 0.96 * math.cos(a + 0.18), R * 0.96 * math.sin(a + 0.18)),
                      P(r1 * math.cos(a + bend), r1 * math.sin(a + bend))]
            m.tris(T, C['gold'], glow=GI['gold'], two=True)
        for k in range(8):
            a = 2 * math.pi * k / 8
            self.bulb((x + 3.0 * math.cos(a), yc + 3.0 * math.sin(a), z), 'gold')
        for y in np.arange(g + 9, g + 80, 7.0):
            self.bulb((x - W / 2, y, z - W / 2), 'warm')
            self.bulb((x + W / 2, y, z + W / 2), 'warm')
        # the gondola, a row of seats on the side towards the water: up to 76 m, held, dropped
        i = self.new_part(dict(name='ikaros', kind='lift', at=self.rel(x - 2.8, g, z), period=70, phase=12.0,
                               y=[[0, 3], [30, 76], [36, 76], [37.2, 64], [38.3, 42], [39.2, 20], [40.5, 6], [43, 3], [70, 3]]), turning=False)
        m.box((0, 0, 0), (1.3, 1.7, 8.6), C['dark'])
        for q in range(8):
            m.box((-0.75, 0.0, -3.6 + q * 1.03), (0.55, 1.3, 0.75), C['orange'])
        self.bulb((-0.75, 1.0, -4.3), 'white', i)
        self.bulb((-0.75, 1.0, 4.3), 'white', i)
        self.prox(x - 6, g, z - 6, x + 6, g + 96, z + 6)
        self.report['Ikaros'] = dict(at=[x, z], ground=round(g, 1), top=95.0, tilt=76, width=W)

    def katapulten(self):
        """Katapulten, S&S Power (2001), shot up by compressed air: 55 m (gronalund.com; OSM way 1122927971 height 55). A white square shaft
        with a yellow lattice round it from about 14 to 42 m and a white head with two small pennants (the photos of
        2024 and April 2026). Place: OSM."""
        m, (x, z) = self.m, (1378.0, 211.0)
        g = self.ground(x, z)
        self.still()
        m.box((x, g + 26.0, z), (2.6, 52.0, 2.6), C['white'], glow=GI['blue'])
        m.lattice((x, z), g + 14, g + 42, 3.5, C['yellow'], bay=3.5, chord=0.42, brace=0.3, glow=GI['blue'])
        m.frustum((x, z), g + 51.0, g + 52.2, 1.85, 3.1, 4, C['white'], rot=math.pi / 4, glow=GI['blue'], caps=(False, False))
        m.box((x, g + 53.6, z), (4.4, 2.8, 4.4), C['white'], glow=GI['blue'])
        for s in (-1, 1):
            m.beam((x + s * 0.9, g + 55.0, z), (x + s * 0.9, g + 58.5, z), 0.18, C['steel'], up=(1, 0, 0))
            m.tris([(x + s * 0.9, g + 58.5, z), (x + s * 0.9, g + 57.6, z), (x + s * 0.9 + 1.2, g + 58.05, z + 0.25)], C['flag_b'], two=True)
        for y in np.arange(g + 6, g + 52, 5.5):
            self.bulb((x - 1.4, y, z - 1.4), 'blue')
        self.bulb((x, g + 58.5, z), 'red')
        # the ring of seats round the tower: shot up, bounced, let down
        i = self.new_part(dict(name='katapulten', kind='lift', at=self.rel(x, g, z), period=48, phase=5.0,
                               y=[[0, 3], [20, 3], [21.2, 24], [22.6, 46], [24.8, 24], [27.2, 38], [29.8, 18], [32.5, 27], [38, 3], [48, 3]]), turning=False)
        for s in (-1, 1):
            m.box((s * 2.4, 0, 0), (1.0, 1.5, 5.8), C['dark'])
            m.box((0, 0, s * 2.4), (5.8, 1.5, 1.0), C['dark'])
            for q in range(3):
                m.box((s * 3.0, 0.0, -1.5 + q * 1.5), (0.55, 1.2, 0.9), C['seat_r'])
                m.box((-1.5 + q * 1.5, 0.0, s * 3.0), (0.9, 1.2, 0.55), C['seat_r'])
        self.bulb((-3.0, 0.8, -3.0), 'white', i)
        self.bulb((3.0, 0.8, 3.0), 'white', i)
        self.prox(x - 6, g, z - 6, x + 6, g + 59, z + 6)
        self.report['Katapulten'] = dict(at=[x, z], ground=round(g, 1), top=55, lattice=[14, 42])

    # -------------------------------------------------------------- the coasters
    def chain(self, name, heights, sigma, step=1.0, profile=None):
        """OSM's track ways of one coaster joined end to end into one line, resampled every step m, with a height from
        each way's layer (heights: layer -> m over the ground), or from profile ({way id: [(share of the way, m), ...]}),
        smoothed along the line. OSM has the plan, not the profile: the heights are a reading of the layers and the
        photos, kept under the ride's known top."""
        ways = [dict(w, pts=np.asarray(w['pts'], np.float64)) for w in self.data['tracks'] if w['name'] == name]
        left = list(range(len(ways)))
        order = [(left.pop(0), False)]
        end = ways[order[0][0]]['pts'][-1]
        while left:
            best = min(((np.linalg.norm(ways[i]['pts'][0] - end), i, False) for i in left), key=lambda t: t[0])
            best2 = min(((np.linalg.norm(ways[i]['pts'][-1] - end), i, True) for i in left), key=lambda t: t[0])
            d, i, rev = min(best, best2, key=lambda t: t[0])
            order.append((i, rev))
            left.remove(i)
            end = ways[i]['pts'][0] if rev else ways[i]['pts'][-1]
            if d > 4.0:
                log(f'  {name}: hopp på {d:.1f} m till väg {ways[i]["id"]}')
        P, H, Wid = [], [], []
        for i, rev in order:
            pts = ways[i]['pts'][::-1] if rev else ways[i]['pts']
            seg = np.linalg.norm(np.diff(pts, axis=0), axis=1)
            tot, run = float(seg.sum()), 0.0
            prof = profile.get(ways[i]['id']) if profile else None
            if callable(prof):
                prof = prof(pts)
            for a, b, L in zip(pts[:-1], pts[1:], seg):
                n = max(1, int(math.ceil(L / step)))
                for k in range(n):
                    P.append(a + (b - a) * k / n)
                    f = (run + L * k / n) / max(tot, 1e-6)
                    H.append(float(np.interp(f, [q[0] for q in prof], [q[1] for q in prof])) if prof else heights[ways[i]['layer']])
                    Wid.append(ways[i]['id'])
                run += L
        P, H = np.asarray(P), np.asarray(H, np.float64)
        closed = np.linalg.norm(P[0] - P[-1]) < 6.0
        k = np.arange(-int(3 * sigma), int(3 * sigma) + 1)
        w = np.exp(-0.5 * (k / sigma) ** 2)
        w /= w.sum()
        Hs = np.convolve(np.concatenate([H[-len(k):], H, H[:len(k)]]) if closed else np.pad(H, len(k), mode='edge'), w, mode='same')[len(k):-len(k)]
        gr = self.dem.at(P[:, 0], P[:, 1])
        base = float(np.median(gr))
        return np.stack([P[:, 0], base + Hs, P[:, 1]], 1), closed, base, np.asarray(Wid)

    def timetable(self, name, P3, closed, v0, k, hmax, base, step=2.0, forced=None):
        """A train's way round: the line every step m with the time it is there (slow on the heights, fast in the dips;
        forced: a speed per point where the chain pulls it, NaN elsewhere)."""
        st = int(step)
        P = P3[::st]
        F = forced[::st] if forced is not None else np.full(len(P), np.nan)
        if closed:
            P = np.concatenate([P, P[:1]])
            F = np.concatenate([F, F[:1]])
        seg = np.linalg.norm(np.diff(P, axis=0), axis=1)
        h = (P[:-1, 1] + P[1:, 1]) / 2 - base
        v = np.clip(v0 + k * (hmax - h), 2.5, None)
        v = np.where(np.isnan(F[:-1]), v, F[:-1])
        t = np.concatenate([[0], np.cumsum(seg / v)])
        rel = P - np.asarray(ORIGIN)
        self.paths[name] = dict(p=[round(float(q), 1) for q in rel.ravel()], t=[round(float(q), 2) for q in t], T=round(float(t[-1]), 2), closed=bool(closed))
        return float(t[-1]), float(v.max())

    def monster(self):
        """Monster, a B&M inverted coaster (2021): 34 m high, 700 m long, 90 km/h, the riders hang under the rail
        (gronalund.com). A dark rail on thick grey columns; the lift climbs westwards to its top at the water by the
        ferry pier and the first drop turns down and round from there (the photos from Kastellholmen and from the
        ferry pier, 2024). The plan is OSM's ways (578 m of them); the profile is ours, read from the photos and
        OSM's layers: the lift to 34 m, then humps of 16 to 24 m where the photos show the rail high, and the
        station under ground. The inversions are not built: the rail keeps upright."""
        m = self.m
        self.still()

        def lift(pts):      # way 1312875273: the lift to the west end, the turning drop, and the run back east
            seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
            fw = float(seg[int(np.argmin(pts[:, 0]))] / seg[-1])
            self._lift_f = fw
            return [(0, 0.5), (fw - 0.07, 33.3), (fw + 0.02, 33.3), (fw + 0.26, 3.0), (fw + 0.42, 17.5), (1.0, 4.0)]
        prof = {
            1312875271: [(0, 7.0), (0.6, 6.0), (1, 1.5)],                       # the brake run, down into the station
            1312895048: [(0, -3.0), (1, -3.0)],
            1312875275: [(0, -3.0), (0.8, -3.0), (1, 0.0)],
            1312875273: lift,
            1312875274: [(0, 4.0), (0.25, 19.0), (0.5, 6.0), (0.75, 16.0), (1, 10.0)],
            1312875272: [(0, 10.0), (0.5, 24.0), (1, 20.0)],
            1312875276: [(0, 20.0), (0.2, 9.0), (0.45, 15.0), (0.7, 5.0), (1, 8.0)],
            1312887389: [(0, 8.0), (1, 7.5)],
            1312887388: [(0, 7.5), (1, 7.0)],
        }
        P, closed, base, wid = self.chain('Monster', None, 3.0, profile=prof)
        P[:, 1] = np.minimum(P[:, 1], base + 34.0 - 0.8)
        up = P[:, 1] > base + 0.8
        run = []
        for i in range(len(P)):
            if up[i]:
                run.append(P[i])
            if (not up[i] or i == len(P) - 1) and len(run) > 2:
                m.tube(run[::3] + [run[-1]], 0.75, C['anthracite'], n=5, glow=GI['purple'])
                run = []
            elif not up[i]:
                run = []
        # the columns: thick grey pipes where OSM has three of them and under the heights, thinner ones between
        H = P[:, 1] - base
        cols = []
        for cx, cz in ((1425.6, 187.6), (1375.3, 116.2), (1421.3, 98.0)):
            d = np.hypot(P[:, 0] - cx, P[:, 2] - cz)
            near = d < 9.0
            if near.any():
                cols.append((cx, cz, float(P[near, 1].max()) - 0.5, 1.25))
        last = -99
        for i in range(0, len(P), 2):
            if H[i] > 11 and i - last >= 24:
                cols.append((P[i, 0] + 1.6, P[i, 2] + 1.6, P[i, 1] - 0.3, 0.95))
                last = i
        for cx, cz, top, r in cols:
            m.frustum((cx, cz), base - 0.5, top, r, r, 8, C['concrete'], caps=(False, True))
        for i in range(6, len(P), 12):
            if H[i] > 5:
                j = int(np.argmin([math.hypot(P[i, 0] - c[0], P[i, 2] - c[1]) for c in cols])) if cols else -1
                foot = (cols[j][0], base + max(1.0, 0.45 * H[i]), cols[j][1]) if j >= 0 and math.hypot(P[i, 0] - cols[j][0], P[i, 2] - cols[j][1]) < 22 else (P[i, 0], base - 0.5, P[i, 2])
                m.beam(foot, (P[i, 0], P[i, 1] + 0.2, P[i, 2]), 0.6, C['concrete'], up=(1, 0, 0))
        # the lift's stairs and the platform at its top
        lw = np.where(wid == 1312875273)[0]
        fw = self._lift_f
        li = lw[: int(len(lw) * (fw - 0.02))]
        if len(li) > 4:
            a, b = P[li[0]], P[li[-1]]
            d = b - a
            sx = np.array([-d[2], 0, d[0]]) / max(math.hypot(d[0], d[2]), 1e-6)
            for s in (-1, 1):
                m.beam(a + sx * s * 1.5 - (0, 1.2, 0), b + sx * s * 1.5 - (0, 1.2, 0), 0.5, C['concrete'])
            for f in np.linspace(0.12, 1.0, 8):
                q = a + d * f
                m.beam(q - sx * 1.5 - (0, 1.2, 0), q + sx * 1.5 - (0, 1.2, 0), 0.35, C['concrete'])
            m.box((b[0], b[1] + 0.2, b[2]), (7.0, 0.5, 5.0), C['concrete'], yaw=math.atan2(-d[2], d[0]))
            for s in (-1, 1):
                m.beam(b + sx * s * 2.4 + (0, 0.4, 0), b + sx * s * 2.4 + (0, 3.4, 0), 0.3, C['concrete'], up=(1, 0, 0))
        for i in range(0, len(P), 8):
            if H[i] > 4:
                self.bulb((P[i, 0], P[i, 1] + 0.9, P[i, 2]), 'red')
        forced = np.full(len(P), np.nan)
        forced[li] = 3.4
        forced[H < 0.8] = 4.0                         # through the station
        T, vmax = self.timetable('monster', P, closed, 6.0, 0.6, 34.0, base, forced=forced)
        for c in range(4):       # a train of cars hanging under the rail
            self.new_part(dict(name=f'monster{c}', kind='train', path='monster', offset=round(c * 3.6, 1)))
            m.box((0, -0.6, 0), (3.3, 0.7, 1.3), C['black'])
            for s in (-1, 1):
                m.box((s * 0.8, -1.7, 0), (1.3, 1.6, 2.8), C['seat_r'])
        self.prox_line(P[up], base)
        self.report['Monster'] = dict(top=round(float(P[:, 1].max() - base + 0.8), 1), length=len(P), lap_s=round(T, 1), vmax_kmh=round(vmax * 3.6), columns=len(cols))

    def kvasten(self):
        """Kvasten, a Vekoma suspended family coaster (2007): 20 m high, 400 m long, 55 km/h (gronalund.com). A dark red
        rail on pale columns (the photos). Plan from OSM (365 m), the profile read from the layers (0, 1, 2)."""
        m = self.m
        self.still()
        P, closed, base, _ = self.chain('Kvasten', {0: 5.5, 1: 11.5, 2: 18.8}, 7.0)
        P[:, 1] = np.minimum(P[:, 1], base + 20.0 - 0.5)
        m.tube(list(P[::3]) + ([P[0]] if closed else [P[-1]]), 0.55, C['red'], n=5, glow=GI['red'])
        for i in range(0, len(P), 11):
            m.beam((P[i, 0], base - 0.5, P[i, 2]), (P[i, 0], P[i, 1] + 0.2, P[i, 2]), 0.55, C['cream'], up=(1, 0, 0))
        for i in range(0, len(P), 10):
            self.bulb((P[i, 0], P[i, 1] + 0.7, P[i, 2]), 'warm')
        T, vmax = self.timetable('kvasten', P, closed, 4.0, 0.6, 20.0, base)
        for c in range(3):
            self.new_part(dict(name=f'kvasten{c}', kind='train', path='kvasten', offset=round(c * 3.4, 1)))
            m.box((0, -0.45, 0), (3.0, 0.55, 1.0), C['black'])
            m.box((0, -1.4, 0), (2.6, 1.4, 1.7), C['yellow'])
        self.prox_line(P, base)
        self.report['Kvasten'] = dict(top=round(float(P[:, 1].max() - base + 0.5), 1), length=len(P), lap_s=round(T, 1), vmax_kmh=round(vmax * 3.6))

    def twister(self):
        """Twister, a wooden coaster by The Gravity Group (2011): 15 m over the water at its highest, 480 m long,
        61 km/h (gronalund.com; 15.25 m in sv.wikipedia). A white trestle with the track on top, on the quay, its
        rails outlined in bulbs (the photos). Plan from OSM (461 m), the profile read from the layers (0, 1, 2)."""
        m = self.m
        self.still()
        P, closed, base, _ = self.chain('Twister', {0: 5.0, 1: 9.6, 2: 14.2}, 5.0)
        P[:, 1] = np.minimum(P[:, 1], base + 15.25 - 0.6)
        n = len(P)
        tang = np.gradient(P, axis=0)
        tang[:, 1] = 0
        tang /= np.maximum(np.linalg.norm(tang, axis=1, keepdims=True), 1e-9)
        side = np.stack([-tang[:, 2], np.zeros(n), tang[:, 0]], 1)
        W = 1.2
        # the track: a brown bed and a white handrail each side
        for i in range(0, n - 2, 2):
            a, b = P[i], P[min(i + 2, n - 1)]
            sa, sb = side[i] * W, side[min(i + 2, n - 1)] * W
            m.quad(a - sa, a + sa, b + sb, b - sb, C['wood'], two=True)
            for s in (-1, 1):
                m.ribbon(a + s * sa + (0, 0.9, 0), b + s * sb + (0, 0.9, 0), 0.4, C['white'], side[i], glow=GI['warm'])
                m.ribbon(a + s * sa - (0, 0.3, 0), b + s * sb - (0, 0.3, 0), 0.5, C['wood'], side[i])
        # the trestle: a bent every 3 m (two posts and a tie), ledgers every 3.2 m down and a brace per bay
        BAY = 6
        prev = None
        for i in range(0, n, BAY):
            p, s = P[i], side[i] * W
            feet = []
            for sg in (-1, 1):
                top, foot = p + sg * s, np.array([p[0] + sg * s[0], base - 0.4, p[2] + sg * s[2]])
                m.ribbon(foot, top, 0.36, C['white'], tang[i], glow=GI['warm'])
                feet.append((foot, top))
            m.ribbon(feet[0][1] - (0, 0.6, 0), feet[1][1] - (0, 0.6, 0), 0.34, C['white'], tang[i])
            if prev is not None:
                for sg in (0, 1):
                    (f0, t0), (f1, t1) = prev[sg], feet[sg]
                    nrm = side[i]
                    y = min(t0[1], t1[1]) - 3.2
                    while y > base + 0.8:
                        m.ribbon((f0[0], y, f0[2]), (f1[0], y, f1[2]), 0.3, C['white'], nrm)
                        y -= 3.2
                    if (i // BAY) % 2 == sg:
                        m.ribbon(f0 + (0, 0.5, 0), t1 - (0, 0.6, 0), 0.28, C['white'], nrm, glow=GI['warm'])
            prev = feet
        for i in range(0, n, 3):                    # the track's outline in bulbs (the photos, by day and by night)
            self.bulb((P[i, 0], P[i, 1] + 1.1, P[i, 2]), 'warm')
        T, vmax = self.timetable('twister', P, closed, 4.5, 0.85, 15.25, base)
        for c in range(3):
            self.new_part(dict(name=f'twister{c}', kind='train', path='twister', offset=round(c * 3.6, 1)))
            m.box((0, 0.75, 0), (3.2, 1.1, 1.6), C['blue'])
            m.box((0, 1.5, 0), (2.4, 0.5, 1.2), C['dark'])
        self.prox_line(P, base)
        self.report['Twister'] = dict(top=round(float(P[:, 1].max() - base + 0.6), 1), length=n, lap_s=round(T, 1), vmax_kmh=round(vmax * 3.6))

    def insane(self):
        """Insane, an Intamin ZacSpin (2009): 35.5 m high, 250 m of track, all of it in one upright plane (gronalund.com;
        OSM draws it as one straight line, way 1312875532, 32 m long). Violet legs and beams, seen from the end as a
        tall gate with a white lift mast in it, and a white rail folded back and forth down the frame (the photos of
        2024 and April 2026); two kiosks with green pointed roofs at its foot towards the water. The folds are drawn
        as level runs with half circles at the ends: the real ones dip and roll."""
        m = self.m
        self.still()
        w = next(t for t in self.data['tracks'] if t['name'] == 'Insane')
        a, b = np.asarray(w['pts'][0], np.float64), np.asarray(w['pts'][-1], np.float64)
        if a[0] > b[0]:
            a, b = b, a
        L = float(np.linalg.norm(b - a))
        e = (b - a) / L
        nrm = np.array([-e[1], e[0]])
        g = self.ground((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        TOP, HW = 35.5, 3.6

        def Q(u, v, d=0.0):
            return np.array([a[0] + e[0] * u + nrm[0] * d, g + v, a[1] + e[1] * u + nrm[1] * d])
        # the frame: a gate at each end (two upright legs, four beams across), tied along the top, braced to the sides
        for u in (0.8, L - 0.8):
            for s in (-1, 1):
                m.beam(Q(u, 0, s * HW), Q(u, TOP, s * HW), 1.0, C['purple'], glow=GI['purple'], up=(1, 0, 0))
            for v in (TOP - 0.5, TOP - 3.2, TOP * 0.66, TOP * 0.42, TOP * 0.2):
                m.beam(Q(u, v, -HW), Q(u, v, HW), 0.75, C['purple'], glow=GI['purple'])
        for s in (-1, 1):
            m.beam(Q(0.8, TOP - 0.5, s * HW), Q(L - 0.8, TOP - 0.5, s * HW), 0.75, C['purple'], glow=GI['purple'])
            for u in (L * 0.33, L * 0.67):                                 # the stays to the sides
                m.beam(Q(u, 0, s * 7.5), Q(u, TOP - 0.5, s * HW), 0.8, C['purple'], glow=GI['purple'], up=(1, 0, 0))
        # the rail: up the lift at the west end, then five runs back and forth, each 6.2 m under the last
        R = 3.1
        path = [(2.2, 3.0), (2.2, TOP - 2.0 - R)]
        lev = TOP - 2.0
        for t in np.linspace(math.pi, math.pi / 2, 5)[1:]:
            path.append((2.2 + R + R * math.cos(t), lev - R + R * math.sin(t)))
        east = True
        for k in range(5):
            x1 = L - 2.2 - R if east else 2.2 + R
            path.append((x1, lev))
            if k < 4:
                for t in np.linspace(math.pi / 2, -math.pi / 2, 7)[1:]:
                    path.append((x1 + (1 if east else -1) * R * math.cos(t), lev - R + R * math.sin(t)))
                lev -= 2 * R
                east = not east
        path.append((L - 2.2 - R, 3.0) if not east else (2.2 + R, 3.0))
        pts = [Q(u, v) for u, v in path]
        m.tube(pts, 0.62, C['white'], n=5, glow=GI['white'])
        # the white lift mast, seen from the end as a ladder in the gate, a little over the top
        c0 = Q(1.2, 0)
        m.lattice((float(c0[0]), float(c0[2])), g, g + TOP + 2.6, 1.7, C['white'], bay=2.6, chord=0.34, brace=0.26, glow=GI['white'])
        # the kiosks with green pointed roofs at its foot (the photo from Kastellholmen)
        for d in (-5.6, 5.6):
            c = Q(-4.5, 0, d)
            m.box((float(c[0]), g + 2.3, float(c[2])), (4.2, 4.6, 4.2), C['white'], yaw=math.atan2(-e[1], e[0]))
            m.frustum((float(c[0]), float(c[2])), g + 4.6, g + 11.6, 3.3, 0.0, 4, C['green'], rot=math.pi / 4 - math.atan2(-e[1], e[0]))
        for i, (u, v) in enumerate(path[::2]):
            self.bulb(Q(u, v), 'white')
        for s in (-1, 1):
            for v in np.arange(4, TOP, 5.0):
                self.bulb(Q(0.8, v, s * HW), 'blue')
        # a car's way: the rail, at 7 m/s (3 on the lift)
        P = np.asarray(pts)
        seg = np.linalg.norm(np.diff(P, axis=0), axis=1)
        v = np.where(np.arange(len(seg)) == 0, 3.0, 7.0)
        t = np.concatenate([[0], np.cumsum(seg / v)])
        rel = P - np.asarray(ORIGIN)
        self.paths['insane'] = dict(p=[round(float(q), 1) for q in rel.ravel()], t=[round(float(q), 2) for q in t], T=round(float(t[-1]) + 6.0, 2), closed=False)
        for c in range(2):
            self.new_part(dict(name=f'insane{c}', kind='train', path='insane', delay=round(c * (float(t[-1]) + 6.0) / 2, 2), yaw=round(math.atan2(-e[1], e[0]), 4)))
            m.box((0, 0, 0), (1.7, 1.5, 4.6), C['dark'])
            for s in (-1, 1):
                m.box((0, 0, s * 1.7), (1.5, 1.6, 1.1), C['seat_r'])
        self.prox_line(np.asarray(pts), g, pad=7.0)
        self.report['Insane'] = dict(top=TOP, length_plane=round(L, 1), rail=round(float(seg.sum())), lap_s=round(float(t[-1]) + 6, 1))

    # -------------------------------------------------------------- the quay
    def kattingflygaren(self):
        """Kättingflygaren, a Zierer wave swinger (1997): 12 m high, on its own pier in the water (gronalund.com: "du
        svävar över vattnet"; OSM way 116067382, 11 m across). A canopy striped in pale yellow and green, 11 m across,
        over a painted column, the chairs on chains flying out (the photo from Kastellholmen, where it stands still)."""
        m, (x, z) = self.m, (1346.3, 199.2)
        y0 = 1.25                                           # the pier's deck (the water is at -1.35)
        self.still()
        m.frustum((x, z), y0 - 0.6, y0, 9.6, 9.6, 12, C['deck'], caps=(False, True))
        for k in range(10):
            a = 2 * math.pi * (k + 0.5) / 10
            m.beam((x + 8.6 * math.cos(a), -2.4, z + 8.6 * math.sin(a)), (x + 8.6 * math.cos(a), y0 - 0.6, z + 8.6 * math.sin(a)), 0.6, C['pile'], up=(1, 0, 0))
        m.box((x + 13.5, y0 - 0.3, z), (9.0, 0.6, 5.0), C['deck'])                 # the gangway to the quay
        for k in range(12):
            a = 2 * math.pi * k / 12
            a2 = 2 * math.pi * (k + 1) / 12
            m.ribbon((x + 9.4 * math.cos(a), y0 + 0.8, z + 9.4 * math.sin(a)), (x + 9.4 * math.cos(a2), y0 + 0.8, z + 9.4 * math.sin(a2)), 0.9, C['pile'], (math.cos((a + a2) / 2), 0, math.sin((a + a2) / 2)))
            self.bulb((x + 9.4 * math.cos(a), y0 + 3.2, z + 9.4 * math.sin(a)), 'warm')
        m.frustum((x, z), y0, y0 + 1.2, 2.9, 2.6, 10, C['cream'])
        m.frustum((x, z), y0 + 1.2, y0 + 7.6, 1.2, 1.05, 8, C['cream'], glow=GI['tent'])
        m.frustum((x, z), y0 + 2.8, y0 + 4.0, 1.3, 1.3, 8, C['blue'])
        m.frustum((x, z), y0 + 5.6, y0 + 6.3, 1.2, 1.2, 8, C['gold'])
        # the canopy with its chairs: turns, leaning a little so that it rolls like a wave
        i = self.new_part(dict(name='kattingflygaren', kind='spin', at=self.rel(x, y0 + 7.6, z), omega=0.95, period=60, y=[[0, 0], [60, 0]]))
        tilt = math.radians(7)

        def Tl(p):
            c, s = math.cos(tilt), math.sin(tilt)
            return (p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2])
        Rc, n = 5.6, 16
        for k in range(n):
            a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            col = C['canopy_y'] if k % 2 else C['canopy_g']
            rim0, rim1 = (Rc * math.cos(a0), 1.0, Rc * math.sin(a0)), (Rc * math.cos(a1), 1.0, Rc * math.sin(a1))
            m.tris([Tl(rim0), Tl(rim1), Tl((0, 3.2, 0))], col, glow=GI['tent'], two=True)
            low0, low1 = (Rc * math.cos(a0), -0.2, Rc * math.sin(a0)), (Rc * math.cos(a1), -0.2, Rc * math.sin(a1))
            m.quad(Tl(low0), Tl(low1), Tl(rim1), Tl(rim0), C['cream'] if k % 2 else C['blue'], glow=GI['tent'], two=True)
            self.bulb(Tl(low0), 'warm', i)
            am, splay, Lc = (a0 + a1) / 2, math.radians(42), 5.0
            top_ = (5.0 * math.cos(am), -0.2, 5.0 * math.sin(am))
            rr = 5.0 + Lc * math.sin(splay)
            seat = (rr * math.cos(am), -0.2 - Lc * math.cos(splay), rr * math.sin(am))
            m.beam(Tl(top_), Tl(seat), 0.12, C['steel'])
            m.box(Tl(seat), (0.85, 1.0, 0.85), C['seat_r'] if k % 2 else C['white'], yaw=-am)
        m.sphere(Tl((0, 3.7, 0)), 0.6, C['gold'], glow=GI['gold'], nlat=3, nlon=6)
        self.prox(x - 12, 0, z - 12, x + 12, y0 + 14, z + 12)
        self.report['Kättingflygaren'] = dict(at=[x, z], deck=y0, top=round(7.6 + 3.7 + 0.6, 1), canopy=2 * Rc)

    def quay(self):
        """Along the water: the two white turrets with green tops (on the pale blue house behind the chair swing; their
        places and their 21 m are measured in the photo from Kastellholmen), the globe lamps on white posts with light
        strings between them, green flags, and the park's name in plain block letters of our own on the quay south of
        the chair swing. The photos show no sign with the park's name towards the water: the sign here is ours, so
        that the place is named where the player sees it (SIGN = False leaves it out)."""
        m = self.m
        self.still()
        for x, z in ((1393.0, 172.2), (1394.6, 179.6)):
            g = self.ground(x, z)
            m.frustum((x, z), g, g + 16.6, 1.0, 0.9, 8, C['white'], glow=GI['warm'])
            for yb in (9.0, 13.2):
                m.frustum((x, z), g + yb, g + yb + 0.5, 1.2, 1.2, 8, C['dark'])
            m.frustum((x, z), g + 16.6, g + 17.2, 1.35, 1.35, 8, C['white'])
            m.frustum((x, z), g + 17.2, g + 21.5, 1.15, 0.0, 8, C['green'])
            self.bulb((x, g + 17.4, z), 'warm')
            self.prox(x - 4, g, z - 4, x + 4, g + 22, z + 4)
        if SIGN:
            self.sign()
        self.lamps()

    def sign(self):
        """The park's name over the quay's pavilions (OSM's pier, way 656252708), facing the water: cream block
        letters of our own on a dark green board. Ours (see quay): no such sign stands there."""
        m = self.m
        x, z0, px = 1357.6, 212.5, 0.52
        text = 'GRÖNA LUND'
        g = max(self.ground(x + 4, 235), 1.2)
        ytop = g + 11.2
        zend = z0 + (6 * len(text) - 1) * px
        m.quad((x + 0.12, ytop - 8 * px - 0.7, z0 - 1.0), (x + 0.12, ytop - 8 * px - 0.7, zend + 1.0), (x + 0.12, ytop + 0.7, zend + 1.0), (x + 0.12, ytop + 0.7, z0 - 1.0),
               C['board'], two=True)
        zl = z0
        for ch in text:
            rows = FONT[ch]
            for r, row in enumerate(rows):
                c = 0
                while c < len(row):          # runs of dots as one quad
                    if row[c] != '#':
                        c += 1
                        continue
                    c1 = c
                    while c1 < len(row) and row[c1] == '#':
                        c1 += 1
                    za, zb, y1 = zl + c * px, zl + c1 * px, ytop - r * px
                    m.quad((x, y1 - px, za), (x, y1 - px, zb), (x, y1, zb), (x, y1, za), C['cream'], glow=GI['sign'], two=True)
                    c = c1
            zl += 6 * px
        z1 = zl - px
        yb = ytop - 8 * px
        m.beam((x + 0.25, yb - 0.2, z0 - 0.5), (x + 0.25, yb - 0.2, z1 + 0.5), 0.22, C['dark'])
        for zz in (z0 + 1.0, (z0 + z1) / 2, z1 - 1.0):
            m.beam((x + 0.3, g, zz), (x + 0.3, ytop - 1.0, zz), 0.3, C['dark'], up=(1, 0, 0))
        for zz in np.arange(z0, z1 + 0.1, 1.6):
            self.bulb((x - 0.1, yb - 0.5, zz), 'warm')
        self.prox(x - 2, g, z0 - 2, x + 2, ytop + 2, z1 + 2)
        self.report['Skylten'] = dict(text=text, x=x, z=[round(z0, 1), round(z1, 1)], letter_m=round(7 * px, 1), top=round(ytop - g, 1))

    def lamps(self):
        """The lamps, the light strings and the flags along the water's edge (the photo from Kastellholmen: clusters of
        white globes on white posts, dark green flags; the strings between the posts are ours)."""
        m = self.m
        ring = np.asarray(self.data['park']['ring'], np.float64)
        west = ring[(ring[:, 0] < 1372) & (ring[:, 1] > 95) & (ring[:, 1] < 300)]
        prev = None
        for k, zc in enumerate(np.arange(104.0, 296.0, 16.0)):
            near = west[np.argmin(np.abs(west[:, 1] - zc))]
            xq = float(near[0]) + 2.5
            if 186 < zc < 214:
                prev = None            # the chair swing's pier
                continue
            gq = max(self.ground(xq + 2, zc), 1.2)
            m.beam((xq, gq, zc), (xq, gq + 5.0, zc), 0.24, C['white'], up=(1, 0, 0), glow=GI['warm'])
            for dx, dz, dy in ((0, 0, 5.5), (0, 0.8, 4.7), (0, -0.8, 4.7)):
                m.sphere((xq + dx, gq + dy, zc + dz), 0.42, C['white'], glow=GI['sign'], nlat=3, nlon=5)
            self.bulb((xq, gq + 5.5, zc), 'white')
            if k % 2 == 0:                 # a flag pole beside every other lamp (the green flags in the photos)
                zf = zc + 5.0
                m.beam((xq + 0.6, gq, zf), (xq + 0.6, gq + 9.5, zf), 0.18, C['white'], up=(1, 0, 0))
                m.quad((xq + 0.6, gq + 9.4, zf), (xq + 0.6, gq + 7.9, zf), (xq + 1.1, gq + 7.9, zf + 2.3), (xq + 1.1, gq + 9.4, zf + 2.3), C['flag_g'], two=True)
            if prev is not None:
                for j in range(1, 8):
                    f = j / 8
                    self.bulb((prev[0] + (xq - prev[0]) * f, prev[1] + (gq + 5.0 - prev[1]) * f - 4 * f * (1 - f) * 1.0, prev[2] + (zc - prev[2]) * f),
                              ('warm', 'warm', 'red', 'warm', 'green', 'warm', 'gold')[j - 1])
            prev = (xq, gq + 5.0, zc)

    # -------------------------------------------------------------- out
    RIDES = ('eclipse', 'fritt_fall', 'ikaros', 'katapulten', 'monster', 'kvasten', 'twister', 'insane', 'kattingflygaren', 'quay')

    def make(self):
        for name in self.RIDES:
            n0 = sum(len(p) for p in self.m.P)
            getattr(self, name)()
            log(f'{name}: {sum(len(p) for p in self.m.P) - n0} trianglar')

    def build(self):
        t0 = time.time()
        self.make()
        P, A, G, K, T = self.m.arrays()
        N = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
        turning = np.array([self.turning[k] for k in K])
        rad, sky = self.light.shade(N, A, T, turning)
        col = np.clip(rad / COLOR_SCALE, 0, 1)
        log(f'ljus: radians median {np.median(rad):.2f}, max {rad.max():.2f}, över skalan {float((rad > COLOR_SCALE).mean()) * 100:.1f} %')
        NP, NG = len(self.parts), len(GLOW)
        n = len(P)
        Pv = P.reshape(-1, 3).astype(np.float32)
        Cv = np.repeat(np.c_[col, sky], 3, axis=0).astype(np.float32)
        # the part and the night's light as numbers in TEXCOORD_0, 0..1 over the whole mesh (gltfpack keeps 16 bits
        # of them and has no material texture to carry a transform back: build_near.py's note on near.uv)
        UV = np.repeat(np.c_[K / (NP - 1), G / (NG - 1)], 3, axis=0).astype(np.float32)
        assert K.max() == NP - 1 and G.max() == NG - 1 and K.min() == 0 and G.min() == 0
        os.makedirs(WORK, exist_ok=True)
        raw = os.path.join(WORK, 'gronalund_raw.glb')
        write_glb(raw, Pv, Cv, UV)
        out = os.path.join(OUTD, 'gronalund.glb')
        r = subprocess.run(['npx', '-y', 'gltfpack@1.3.0', '-i', raw, '-o', out, '-cc', '-kn', '-km', '-ke', '-vp', '14', '-vt', '16', '-kv', '-vc', '8'],
                           capture_output=True, text=True, cwd=os.path.join(ROOT, 'web'))
        if r.returncode:
            raise SystemExit(r.stderr)
        lo, hi = Pv.min(0), Pv.max(0)
        meta = dict(built=time.strftime('%Y-%m-%d %H:%M'), season=2026, glb='gronalund.glb', glb_bytes=os.path.getsize(out),
                    origin=list(ORIGIN), color_scale=COLOR_SCALE, triangles=int(n),
                    box=[[round(float(v), 1) for v in lo], [round(float(v), 1) for v in hi]],
                    parts=self.parts, paths=self.paths, proxy=self.proxy,
                    glow=[[k, [round(float(v), 3) for v in c]] for k, c in GLOW],
                    bulb_colours=[[k, [round(float(v), 3) for v in c]] for k, c in BULB],
                    bulbs=[v for b in self.bulbs for v in b], rides=self.report,
                    note='en mesh: COLOR_0 = radians / color_scale, alfa = himlens andel av ljuset; TEXCOORD_0.x = delens nummer / (antal delar - 1), '
                         '.y = nattljusets nummer / (antal - 1); parts: spin (vrids runt at med omega rad/s, höjden ur y [[s, m]] över period), '
                         'lift (höjden ur y), train (följer paths[path] p [x, y, z ...] med tiderna t, varvet T s, offset m eller delay s efter den första vagnen, '
                         'yaw om vagnen hålls upprätt); bulbs [x, y, z, färg, del] per lampa, i meshens ram (delens egna koordinater när del > 0); '
                         'proxy: lådor [x0, y0, z0, x1, y1, z1] runt attraktionerna för synlighetsbakningen',
                    sources='OpenStreetMap-bidragsgivare (ODbL): platser och banornas planer; höjder ur gronalund.com och sv.wikipedia (docs/kulissen.md)')
        json.dump(meta, open(os.path.join(OUTD, 'gronalund.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
        log(f'{time.time() - t0:.1f} s: {n} trianglar, {NP - 1} rörliga delar, {len(self.bulbs)} lampor, glb {os.path.getsize(out) // 1024} kB, '
            f'json {os.path.getsize(os.path.join(OUTD, "gronalund.json")) // 1024} kB')
        for k, v in self.report.items():
            log(' ', k, v)


def write_glb(path, P, Cc, UV):
    bufs, views, accs = [], [], []
    off = 0
    for arr, typ in ((P, 'VEC3'), (Cc, 'VEC4'), (UV, 'VEC2')):
        b = np.ascontiguousarray(arr, np.float32).tobytes()
        bufs.append(b)
        views.append(dict(buffer=0, byteOffset=off, byteLength=len(b)))
        acc = dict(bufferView=len(views) - 1, componentType=5126, count=len(arr), type=typ)
        if arr is P:
            acc['min'], acc['max'] = P.min(0).tolist(), P.max(0).tolist()
        accs.append(acc)
        off += len(b)
    j = dict(asset=dict(version='2.0', generator='dinostaden build_gronalund.py'), scene=0, scenes=[dict(nodes=[0])],
             nodes=[dict(name='gronalund', mesh=0)],
             meshes=[dict(name='gronalund', primitives=[dict(attributes=dict(POSITION=0, COLOR_0=1, TEXCOORD_0=2), material=0)])],
             materials=[dict(name='gronalund', pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=0, roughnessFactor=1), doubleSided=True)],
             accessors=accs, bufferViews=views, buffers=[dict(byteLength=off)])
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * ((-len(js)) % 4)
    binb = b''.join(bufs)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binb)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(binb), 0x004E4942) + binb)


if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == 'osm':
        stage_osm(sys.argv[2])
    else:
        Park().build()
