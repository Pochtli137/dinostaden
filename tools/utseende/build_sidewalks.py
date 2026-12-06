"""Gamla stan's raised pavements with granite kerbs (Kim 2026-11-21: "det som saknas är trottoarer.
vet du vilka gator som har det och hur breda dom?").

Which streets and how wide: OpenStreetMap has sidewalk tags on a few (Lilla and Stora Nygatan,
Södra Bankogränd 1.5 m, Brunnsgränd and Bredgränd 0.8 m) and widths on three. The rest was read off
the Mapillary photos already fetched for the photo texture (src_assets/phototex_city/img, poses.json):
per street the panoramas nearest its centre line, cropped along it (contact sheets made by hand
2026-11-21). A street is listed here when the photos show a raised kerb; the widths are estimates
from the photos against the street's width, about +-0.3 m, except where OSM gives one. Streets with
flush stone strips and no kerb (Västerlånggatan, Prästgatan, Trädgårdsgatan, most alleys) have none.
Köpmangatan had no photo and is left out.

What it makes:
  web/public/assets/city/sidewalks.json  per tile: the pavement's top (small square setts), the kerb
      stones' top and face (granite); positions in cm, light per vertex read from the ground's Cycles
      lightmap in the raw tile GLBs (blender/cache/city/<tile>/<tile>.glb), as build_dressing.py does
      for the walls. Drawn by web/src/dressing.js.
  web/public/assets/city/curb.png         the pavement as a signed distance, 0.5 m a texel over the
      terrain's extent (128 + 100 * metres, inside positive). terrain.js lifts what walks (her, the
      people, the dinosaurs, the beacons) by KERB_H on it, so they step up onto the kerb.
  web/public/assets/city/tex/sidewalk_setts.webp, kerb_granite.webp  from Poly Haven (CC0):
      cobblestone_square and granite_tile_03, relief from the normal map baked in, scaled to the
      street setts' brightness so the lightmap reads the same.

    python3 -I tools/utseende/build_sidewalks.py
"""
import json
import math
import os
import sys
from collections import defaultdict
from functools import reduce

import numpy as np
import shapely
from PIL import Image, ImageDraw
from scipy import ndimage
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import unary_union
from shapely.prepared import prep

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'dressing'))
from glb import acc, read_glb  # noqa: E402

CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
RAW = os.path.join(ROOT, 'blender', 'cache', 'city')
PH = os.path.join(ROOT, 'src_assets', 'polyhaven')

KERB_H = 0.12      # m; Stockholm's kerbs are about 10 to 12 cm (general knowledge, not measured here)
KERB_W = 0.22      # m of granite on top at the edge
MIN_ROAD = 1.8     # m of carriageway left between two pavements at the least
SDF_CELL = 0.5

# street: pavement width in m (photos unless noted)
SW = {
    'Österlånggatan': 1.1, 'Stora Nygatan': 1.3, 'Lilla Nygatan': 1.2, 'Kåkbrinken': 1.1,
    'Köpmanbrinken': 0.9, 'Södra Bankogränd': 1.5,            # OSM sidewalk:both:width
    'Norra Bankogränd': 0.8, 'Brunnsgränd': 0.8, 'Bredgränd': 0.8,   # the last two OSM
    'Södra Benickebrinken': 1.0, 'Stora Gråmunkegränd': 0.9, 'Tyska Stallplan': 1.2,
    'Tyska Brunnsplan': 0.9, 'Tullgränd': 0.8, 'Baggensgatan': 0.9, 'Lejonstedts Gränd': 1.0,
    'Storkyrkobrinken': 1.4, 'Skomakargatan': 0.9, 'Svartmangatan': 0.9, 'Järntorgsgatan': 0.9,
    # streets with traffic
    'Skeppsbron': 3.5, 'Munkbrogatan': 2.5, 'Munkbron': 3.0, 'Mälartorget': 2.0, 'Riddarhusgränd': 2.5,
    'Rådhusgränd': 2.0, 'Telegrafgränd': 2.5, 'Kornhamnstorg': 2.5, 'Myntgatan': 2.5,
    # along the station's wall and the houses (Holger Ellgaard 2011, Commons 'Centralbron södra del 2011.jpg': a paved
    # walk with a kerb and cycle stands between the hall and the carriageway; the width is an estimate from it)
    'Munkbroleden': 3.0,
}

city = json.load(open(os.path.join(CITY, 'city.json')))
manifest = json.load(open(os.path.join(CITY, 'manifest.json')))
TILE = city['tiles']['size']
terr = json.load(open(os.path.join(CITY, 'terrain.json')))


# ------------------------------------------------------------------ houses and streets
def houses_and_walk():
    polys = [Polygon(r).buffer(0) for r in city['walkable'] if len(r) >= 3]
    polys = [p for p in polys if not p.is_empty]
    walk = reduce(lambda a, b: a.symmetric_difference(b), polys).buffer(0)
    # the houses: inside the island's outline (the largest ring) and not walkable
    houses = max(polys, key=lambda p: p.area).difference(walk)
    return houses.buffer(0), walk.buffer(0)


def pavements(H, W):
    Hb = H.boundary
    bands, used = [], {}
    for s in city['streets']:
        w0 = SW.get(s['name'])
        if not w0 or len(s['polyline']) < 2:
            continue
        L = LineString(s['polyline'])
        n = max(2, int(L.length / 2))
        d = [Hb.distance(L.interpolate(i / n, normalized=True)) for i in range(n + 1)]
        hw = float(np.clip(np.median(d), 1.0, 14.0))
        w = min(w0, max(0.0, hw - MIN_ROAD / 2))
        if w < 0.5:
            continue
        corridor = L.buffer(hw + 0.4, cap_style='flat')
        band = corridor.intersection(W).intersection(H.buffer(w, quad_segs=4))
        if not band.is_empty:
            bands.append(band)
            used[s['name']] = (round(w, 2), round(hw * 2, 1))
    S = unary_union(bands).buffer(-0.03).buffer(0.03)
    parts = [p for p in (S.geoms if isinstance(S, MultiPolygon) else [S]) if p.area > 1.0]
    S = MultiPolygon(parts).simplify(0.03)
    return S, used


# ------------------------------------------------------------------ ground light
lm_by_key = {}
for t in manifest['tiles']:
    for k, e in (t.get('lm') or {}).items():
        lm_by_key[k] = e
_img = {}


def lm_image(file):
    if file not in _img:
        im = np.asarray(Image.open(os.path.join(CITY, file)).convert('RGB')).astype(np.float32) / 255.0
        _img[file] = np.where(im <= 0.04045, im / 12.92, ((im + 0.055) / 1.055) ** 2.4)
    return _img[file]


class Ground:
    """The ground's triangles of one tile with their lightmap UVs, in a 1 m grid."""

    def __init__(self, tid):
        self.cells = defaultdict(list)
        p = os.path.join(RAW, tid, tid + '.glb')
        if not os.path.exists(p):
            return
        j, b = read_glb(p)
        for nd in j['nodes']:
            if 'mesh' not in nd or not nd.get('name', '').endswith('_ground'):
                continue
            ent = nd.get('extras', {}).get('lm')
            ent = json.loads(ent) if isinstance(ent, str) else ent
            # a photo tile has the ground baked twice, under the plaster and the photo facades: the plaster's
            lme = next((lm_by_key.get(e['file']) or lm_by_key.get(e['file'] + '_puts') for e in ent or []
                        if e.get('lighting') == 'sol' and (e['file'] in lm_by_key or e['file'] + '_puts' in lm_by_key)), None)
            if not lme:
                continue
            for pr in j['meshes'][nd['mesh']]['primitives']:
                if 'TEXCOORD_1' not in pr['attributes']:
                    continue
                P = acc(j, b, pr['attributes']['POSITION']).astype(np.float64)
                UV = acc(j, b, pr['attributes']['TEXCOORD_1']).astype(np.float64)
                I = acc(j, b, pr['indices']).reshape(-1, 3) if 'indices' in pr else np.arange(len(P)).reshape(-1, 3)
                for k in I:
                    tri = P[k][:, [0, 2]]
                    lo, hi = tri.min(axis=0), tri.max(axis=0)
                    for gx in range(math.floor(lo[0]), math.floor(hi[0]) + 1):
                        for gz in range(math.floor(lo[1]), math.floor(hi[1]) + 1):
                            self.cells[(gx, gz)].append((tri, UV[k], lme))

    def _one(self, x, z):
        for tri, uv, lme in self.cells.get((math.floor(x), math.floor(z)), ()):
            a, b, c = tri
            v0, v1, v2 = b - a, c - a, np.array([x, z]) - a
            den = v0[0] * v1[1] - v1[0] * v0[1]
            if abs(den) < 1e-12:
                continue
            v = (v2[0] * v1[1] - v1[0] * v2[1]) / den
            w = (v0[0] * v2[1] - v2[0] * v0[1]) / den
            u = 1 - v - w
            if min(u, v, w) < -0.01:
                continue
            s, t = u * uv[0] + v * uv[1] + w * uv[2]
            im = lm_image(lme['file'])
            H_, W_ = im.shape[:2]
            q = im[min(H_ - 1, max(0, int(t * H_))), min(W_ - 1, max(0, int(s * W_)))] * lme['scale']
            if q.mean() > 0.004:
                return q
        return None

    def light(self, x, z):
        vals = [q for a, b in ((0, 0), (0.25, 0), (-0.25, 0), (0, 0.25), (0, -0.25)) if (q := self._one(x + a, z + b)) is not None]
        return np.median(np.array(vals), axis=0) if vals else None


grounds = {}


def ground_light(x, z):
    tid = f't{math.floor(x / TILE)}_{math.floor(z / TILE)}'
    if tid not in grounds:
        grounds[tid] = Ground(tid)
    L = grounds[tid].light(x, z)
    stats['light_found' if L is not None else 'light_missing'] += 1
    return L


stats = defaultdict(int)


# ------------------------------------------------------------------ meshes
class Mesh:
    def __init__(self):
        self.p, self.c, self.i = [], [], []

    def vert(self, x, y, z, L):
        self.p += [round(x * 100), round(y * 100), round(z * 100)]
        self.c += [int(np.clip(round(v * 128), 0, 255)) for v in L]   # light / 2, 8 bits
        return len(self.p) // 3 - 1

    def tri(self, a, b, c):
        self.i += [a, b, c]


def build_meshes(S, H):
    tiles = defaultdict(lambda: {'top': Mesh(), 'kerb': Mesh()})
    lit = {}
    last = [np.array([0.35, 0.33, 0.3])]

    def L(x, z, dim=1.0):
        key = (round(x, 2), round(z, 2))
        if key not in lit:
            q = ground_light(x, z)
            lit[key] = q if q is not None else last[0]
            last[0] = lit[key]
        return lit[key] * dim

    Hp = prep(H.buffer(0.12))
    # the kerb: the pavement's edge where no house is
    for poly in S.geoms:
        for ring in [poly.exterior] + list(poly.interiors):
            ccw = ring.is_ccw
            pts = np.array(shapely.segmentize(ring, 1.0).coords)
            for a, b in zip(pts[:-1], pts[1:]):
                mid = (a + b) / 2
                seg = b - a
                ln = float(np.hypot(*seg))
                if ln < 0.02 or Hp.contains(Point(mid)):
                    continue
                t = seg / ln
                # into the pavement: left of the ring's direction when the ring runs counter-clockwise
                # (the exterior; holes run the other way), in the plan's x, z
                n_in = np.array([-t[1], t[0]]) if ccw == (ring is poly.exterior) else np.array([t[1], -t[0]])
                if not poly.buffer(0.01).contains(Point(mid + n_in * 0.05)):
                    n_in = -n_in
                tid = f't{math.floor(mid[0] / TILE)}_{math.floor(mid[1] / TILE)}'
                M = tiles[tid]['kerb']
                o = -n_in      # out into the street
                # the face, lit as the street just in front of it, dimmer (vertical)
                la, lb = L(a[0] + o[0] * 0.2, a[1] + o[1] * 0.2, 0.8), L(b[0] + o[0] * 0.2, b[1] + o[1] * 0.2, 0.8)
                i0, i1 = M.vert(a[0], -0.02, a[1], la), M.vert(b[0], -0.02, b[1], lb)
                i2, i3 = M.vert(b[0], KERB_H, b[1], lb), M.vert(a[0], KERB_H, a[1], la)
                M.tri(i0, i1, i2); M.tri(i0, i2, i3)
                # the stones' top
                a2, b2 = a + n_in * KERB_W, b + n_in * KERB_W
                ta, tb = L(a[0], a[1]), L(b[0], b[1])
                j0, j1 = M.vert(a[0], KERB_H + 0.004, a[1], ta), M.vert(b[0], KERB_H + 0.004, b[1], tb)
                j2, j3 = M.vert(b2[0], KERB_H + 0.004, b2[1], tb), M.vert(a2[0], KERB_H + 0.004, a2[1], ta)
                M.tri(j0, j1, j2); M.tri(j0, j2, j3)
                stats['kerb_m'] += ln
    # the top, per tile
    for tl in city['tiles']['list']:
        part = S.intersection(box(tl['x0'], tl['z0'], tl['x1'], tl['z1']))
        if part.is_empty:
            continue
        part = shapely.segmentize(part, 1.0)
        tris = shapely.constrained_delaunay_triangles(part)
        M = tiles[tl['id']]['top']
        idx = {}
        for tr in tris.geoms:
            cs = list(tr.exterior.coords)[:3]
            # the plan's z runs south: wind the triangle to face up (+y) in three's frame
            (x0, z0), (x1, z1), (x2, z2) = cs
            if (x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0) > 0:
                cs = [cs[0], cs[2], cs[1]]
            ids = []
            for x, z in cs:
                k = (round(x, 3), round(z, 3))
                if k not in idx:
                    idx[k] = M.vert(x, KERB_H, z, L(x, z))
                ids.append(idx[k])
            M.tri(*ids)
            stats['top_m2'] += tr.area
    out = {}
    for tid, d in tiles.items():
        e = {k: {'p': m.p, 'c': m.c, 'i': m.i} for k, m in d.items() if m.i}
        if e:
            out[tid] = e
    return out


# ------------------------------------------------------------------ the kerb as a distance field
def sdf(S):
    f = 0.25
    x0, z0 = terr['x0'], terr['z0']
    Wd, Hd = int(terr['w'] / f), int(terr['h'] / f)
    im = Image.new('L', (Wd, Hd), 0)
    dr = ImageDraw.Draw(im)
    tx = lambda c: [((x - x0) / f, (z - z0) / f) for x, z in c]
    for p in S.geoms:
        dr.polygon(tx(p.exterior.coords), fill=1)
        for h in p.interiors:
            dr.polygon(tx(h.coords), fill=0)
    m = np.asarray(im).astype(bool)
    din = ndimage.distance_transform_edt(m) * f
    dout = ndimage.distance_transform_edt(~m) * f
    sd = np.where(m, din - f / 2, -(dout - f / 2))
    k = int(SDF_CELL / f)
    sd = sd[:Hd // k * k, :Wd // k * k].reshape(Hd // k, k, Wd // k, k).mean(axis=(1, 3))
    v = np.clip(np.round(128 + sd * 100), 0, 255).astype(np.uint8)
    Image.fromarray(v, 'L').save(os.path.join(CITY, 'curb.png'), optimize=True)
    return v.shape


# ------------------------------------------------------------------ textures
def texture(scan, diff, nor, out, relief, ref_mean):
    d = np.asarray(Image.open(os.path.join(PH, scan, diff)).convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype(np.float64)
    n = np.asarray(Image.open(os.path.join(PH, scan, nor)).convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype(np.float64) / 127.5 - 1
    n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-6)
    Ld = np.array([0.0, 0.55, 0.835])
    shade = (n @ Ld) / Ld[2]
    shade /= shade.mean()
    v = d * (1 + relief * (shade[:, :, None] - 1))
    lum = lambda a: (a @ np.array([0.2126, 0.7152, 0.0722])).mean()
    v *= ref_mean / lum(v)
    Image.fromarray(np.clip(v, 0, 255).astype(np.uint8)).save(os.path.join(CITY, 'tex', out), 'WEBP', quality=80, method=6)


def main():
    ref = np.asarray(Image.open(os.path.join(CITY, 'tex', 'cobblestone_floor_08_diff.webp')).convert('RGB')).astype(np.float64)
    ref_l = (ref @ np.array([0.2126, 0.7152, 0.0722])).mean()
    texture('cobblestone_square', 'diff.jpg', 'nor.jpg', 'sidewalk_setts.webp', 0.6, ref_l * 1.04)
    texture('granite_tile_03', 'Diffuse_2k.jpg', 'nor_gl_2k.jpg', 'kerb_granite.webp', 0.3, ref_l * 1.12)
    H, W = houses_and_walk()
    S, used = pavements(H, W)
    shape = sdf(S)
    tiles = build_meshes(S, H)
    out = {
        'kerb_h': KERB_H, 'kerb_w': KERB_W,
        'sdf': {'file': 'curb.png', 'x0': terr['x0'], 'z0': terr['z0'], 'cell': SDF_CELL, 'w': shape[1], 'h': shape[0], 'zero': 128, 'per_m': 100},
        'tex': {'top': 'tex/sidewalk_setts.webp', 'top_m': 1.0, 'kerb': 'tex/kerb_granite.webp', 'kerb_m': 0.8},
        'light': 'vertex colour = ground lightmap irradiance x scale / 2 (8 bits); multiply by 2',
        'streets': used,
        'stats': {k: round(v, 1) for k, v in stats.items()},
        'tiles': tiles,
    }
    json.dump(out, open(os.path.join(CITY, 'sidewalks.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print(f"{len(used)} streets, {stats['top_m2']:.0f} m2 of pavement, {stats['kerb_m']:.0f} m of kerb, "
          f"light found {stats['light_found']}, missing {stats['light_missing']}, tiles {len(tiles)}, "
          f"{os.path.getsize(os.path.join(CITY, 'sidewalks.json')) / 1e6:.2f} MB, curb.png {os.path.getsize(os.path.join(CITY, 'curb.png')) / 1e3:.0f} kB")
    missing = sorted(set(SW) - set(used))
    if missing:
        print('not placed:', missing)


if __name__ == '__main__':
    main()
