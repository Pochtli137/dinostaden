"""The island's hills for the game (web/src/terrain.js).

In:
  ground heights, from one of
    --source mh         the same model as Mapterhorn's Terrarium tiles (z16, 0.61 m/px, no login), fetched to
                        src_assets/terrain/mapterhorn/ (https://mapterhorn.com/data-access, source "se", CC0)
    --source lm         Lantmaeteriet's Markhoejdmodell grid 1 (GeoTIFF, SWEREF99 TM + RH2000) in src_assets/terrain/m*.tif
    --source guess      a guessed ridge (ground_guess), only until the model above is downloaded
  blender/cache/city_plan.json: the house footprints as built (plan frame: x east, y north)
  web/public/assets/city/city.json: the island's bounds and walkable area

Out (game frame: x east, z south, metres):
  web/public/assets/city/terrain.json  {x0, z0, cell, w, h, bin, scale, offset, source, ...}
  web/public/assets/city/terrain.bin   uint16 pairs per cell, row by row from z0: (ground, house), height = v*scale+offset
  blender/cache/terrain_plan.png       the ground in colour with the footprints, for a look

The two fields (terrain.js has the shader's rule):
  ground  the street surface, also under the houses (their floors follow the street's gentle slope)
  house   within 2 m of a house its floor height, fading to the ground by 4 m
A house's floor height is the median ground along the street in front of it (1.5 m out), so its foot sinks as much
on the uphill side as it stands out on the downhill side. Heights are relative to the low quays (the 3rd percentile
of the walkable ground is 0), where the game's flat streets were.
"""
import argparse
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CITY = os.path.join(ROOT, 'web/public/assets/city')
PLAN = os.path.join(ROOT, 'blender/cache/city_plan.json')
if os.environ.get('DINO_REGION'):   # another island (tools/slice/regions.py)
    CITY = os.path.join(ROOT, 'web/public/assets/regions', os.environ['DINO_REGION'])
    PLAN = os.path.join(ROOT, 'blender/cache/regions', os.environ['DINO_REGION'], 'city_plan.json')
SRC = os.path.join(ROOT, 'src_assets/terrain')

LAT0, LON0 = 59.32501, 18.07079
_A, _E2 = 6378137.0, 6.69437999014e-3
_P0 = math.radians(LAT0)
_N = _A / math.sqrt(1 - _E2 * math.sin(_P0) ** 2)
_M = _A * (1 - _E2) / (1 - _E2 * math.sin(_P0) ** 2) ** 1.5


def to_game(lon, lat):
    """WGS84 to the game frame (tools/pilot/views.py's tangent plane, z = -north)."""
    x = np.radians(np.asarray(lon) - LON0) * _N * math.cos(_P0)
    y = np.radians(np.asarray(lat) - LAT0) * _M
    return x, -y


def from_game(x, z):
    lon = LON0 + np.degrees(np.asarray(x) / (_N * math.cos(_P0)))
    lat = LAT0 + np.degrees(-np.asarray(z) / _M)
    return lon, lat


# ---------------------------------------------------------------- SWEREF99 TM (Gauss-Krueger, GRS80)
def sweref99tm(lon, lat):
    """Lantmaeteriet's formulas for Gauss conformal projection (lon0 15, k0 0.9996, FN 0, FE 500 000)."""
    a, f = 6378137.0, 1 / 298.257222101
    lon0, k0, fn, fe = math.radians(15.0), 0.9996, 0.0, 500000.0
    e2 = f * (2 - f)
    n = f / (2 - f)
    ah = a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64)
    A = e2
    B = (5 * e2 ** 2 - e2 ** 3) / 6
    C = (104 * e2 ** 3 - 45 * e2 ** 4) / 120
    D = (1237 * e2 ** 4) / 1260
    b1 = n / 2 - 2 * n ** 2 / 3 + 5 * n ** 3 / 16 + 41 * n ** 4 / 180
    b2 = 13 * n ** 2 / 48 - 3 * n ** 3 / 5 + 557 * n ** 4 / 1440
    b3 = 61 * n ** 3 / 240 - 103 * n ** 4 / 140
    b4 = 49561 * n ** 4 / 161280
    phi = np.radians(np.asarray(lat, dtype=float))
    lam = np.radians(np.asarray(lon, dtype=float))
    s = np.sin(phi)
    phis = phi - s * np.cos(phi) * (A + B * s ** 2 + C * s ** 4 + D * s ** 6)
    dl = lam - lon0
    xi = np.arctan2(np.tan(phis), np.cos(dl))
    eta = np.arctanh(np.cos(phis) * np.sin(dl))
    N = k0 * ah * (xi + b1 * np.sin(2 * xi) * np.cosh(2 * eta) + b2 * np.sin(4 * xi) * np.cosh(4 * eta)
                   + b3 * np.sin(6 * xi) * np.cosh(6 * eta) + b4 * np.sin(8 * xi) * np.cosh(8 * eta)) + fn
    E = k0 * ah * (eta + b1 * np.cos(2 * xi) * np.sinh(2 * eta) + b2 * np.cos(4 * xi) * np.sinh(4 * eta)
                   + b3 * np.cos(6 * xi) * np.sinh(6 * eta) + b4 * np.cos(8 * xi) * np.sinh(8 * eta)) + fe
    return E, N


# ---------------------------------------------------------------- sources
def ground_lm(X, Z):
    """Markhoejdmodell grid 1: bilinear in the GeoTIFF tiles (each 10 x 10 km, 1 m cells, origin top left)."""
    import glob
    tiles = []
    for p in sorted(glob.glob(os.path.join(SRC, 'm*.tif'))):
        info = json.load(open(p[:-4] + '_info.json'))
        im = Image.open(p)
        arr = np.asarray(im, dtype=np.float32)
        tr = info['transform']   # [1, 0, E0, 0, -1, N0]
        tiles.append((arr, tr[2], tr[5], tr[0]))
    if not tiles:
        raise SystemExit('no src_assets/terrain/m*.tif (Lantmaeteriet, see the module text)')
    lon, lat = from_game(X, Z)
    E, N = sweref99tm(lon, lat)
    out = np.full(X.shape, np.nan, np.float32)
    for arr, e0, n0, c in tiles:
        fx = (E - e0) / c - 0.5
        fy = (n0 - N) / c - 0.5
        ok = (fx >= 0) & (fy >= 0) & (fx < arr.shape[1] - 1) & (fy < arr.shape[0] - 1)
        v = ndimage.map_coordinates(arr, [fy[ok], fx[ok]], order=1)
        v[v < -9000] = np.nan
        out[ok] = v
    return out, 'Lantmäteriet Markhöjdmodell grid 1 (CC0)'


SMOOTH = 3.0   # m, gaussian sigma on the ground: the city's 2 m triangles follow it linearly (1.5 m let the real model's kinks show the ground plane through the cobbles)
MH_Z = 16
MH_URL = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'


def ground_mh(X, Z):
    """Mapterhorn's Terrarium tiles (512 px webp, h = R*256 + G + B/256 - 32768), bilinear in Web Mercator pixels."""
    import urllib.request
    lon, lat = from_game(X, Z)
    n = 2 ** MH_Z
    px = (lon + 180) / 360 * n * 512
    py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n * 512
    tx0, tx1 = int(px.min() // 512), int(px.max() // 512)
    ty0, ty1 = int(py.min() // 512), int(py.max() // 512)
    d = os.path.join(SRC, 'mapterhorn')
    os.makedirs(d, exist_ok=True)
    mos = np.zeros(((ty1 - ty0 + 1) * 512, (tx1 - tx0 + 1) * 512), np.float32)
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            f = os.path.join(d, f'{MH_Z}_{tx}_{ty}.webp')
            if not os.path.exists(f):
                req = urllib.request.Request(MH_URL.format(z=MH_Z, x=tx, y=ty), headers={'User-Agent': 'dinostaden-terrain'})
                with urllib.request.urlopen(req, timeout=60) as r, open(f, 'wb') as o:
                    o.write(r.read())
            rgb = np.asarray(Image.open(f).convert('RGB'), np.float32)
            mos[(ty - ty0) * 512:(ty - ty0 + 1) * 512, (tx - tx0) * 512:(tx - tx0 + 1) * 512] = \
                rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768
    v = ndimage.map_coordinates(mos, [py - ty0 * 512 - 0.5, px - tx0 * 512 - 0.5], order=1, mode='nearest')
    return v.astype(np.float32), 'Lantmäteriet Markhöjdmodell Nedladdning grid 1 (CC0) via Mapterhorn (z16)'


# A stand-in until Lantmaeteriet's model is downloaded (needs a Geotorget account). GUESSED, from general knowledge
# and no source: a ridge through Slottet, Storkyrkan, Stortorget and Prastgatan to Tyska kyrkan, 9 to 12 m over the
# quays, falling to the shoreline (the island's outline) on both sides. Mapillary's SfM altitudes were tried first and
# failed the one check there is (they put Skeppsbron 11 m above Stortorget).
RIDGE = [(30, -165, 9.0), (-26, -80, 12.0), (0, 0, 12.0), (52, 103, 11.0), (105, 190, 7.0)]


def ground_guess(X, Z):
    from matplotlib.path import Path as _P
    isl = [(px, -py) for px, py in json.load(open(PLAN))['island']]
    pts = np.c_[X.ravel(), Z.ravel()]
    shore_in = _P(isl).contains_points(pts).reshape(X.shape)
    cell = X[0, 1] - X[0, 0]
    dS = ndimage.distance_transform_edt(shore_in) * cell
    best = np.full(X.shape, np.inf)
    H = np.zeros(X.shape)
    for (ax, az, ha), (bx, bz, hb_) in zip(RIDGE, RIDGE[1:]):
        ex, ez = bx - ax, bz - az
        t = np.clip(((X - ax) * ex + (Z - az) * ez) / (ex * ex + ez * ez), 0, 1)
        d = np.hypot(X - ax - t * ex, Z - az - t * ez)
        m = d < best
        best[m] = d[m]
        H[m] = (ha + t * (hb_ - ha))[m]
    h = H * dS / (dS + best + 1e-6)
    return ndimage.gaussian_filter(h, 6.0 / cell).astype(np.float32), 'GISSNING (ås genom Slottet, Storkyrkan, Stortorget, Tyska kyrkan), ersätts av Lantmäteriet'


# ---------------------------------------------------------------- Junotäppan's yard (tools/slice/junotappan.py)
YARD = os.path.join(ROOT, 'blender/cache/junotappan.json')
YARD_SMOOTH = 1.5     # m: within the playground and the terrace (their levels and the north court's rise stay)
YARD_FADE = (1.0, 4.0)    # m from the yard: the street and the houses beside it fade back to the island's ground (the
                          # facades across Prästgatan, 4 to 5 m away, keep theirs: their windows and the street
                          # furniture on them are placed on that ground)


def apply_yard(T, Ts, X, Z, cell, street=None):
    """The walled yard of Junotäppan and Storkyrkoskolan: its two levels are smoothed each on its own and the street
    around it without them, so the step at the walls is one cell wide instead of a 3 m gaussian ramp (which tilted
    Prästgatan sideways by up to 0.5 m and made the terrace a hill). The steps between the levels are a straight ramp.
    The island beyond YARD_FADE is untouched (the same bytes as without the yard)."""
    if not os.path.exists(YARD):
        return Ts, None
    import shapely
    from shapely.geometry import Polygon
    J = json.load(open(YARD))
    low_p, high_p = Polygon(J['low']), Polygon(J['high'])
    yard_p = Polygon(J['yard'])
    xs, zs = X.ravel(), Z.ravel()
    low = shapely.contains_xy(low_p, xs, zs).reshape(X.shape)
    high = shapely.contains_xy(high_p, xs, zs).reshape(X.shape) & ~low
    yard = low | high
    d = ndimage.distance_transform_edt(~yard) * cell

    out = Ts.copy()
    zone = d <= YARD_FADE[1] + 4 * SMOOTH
    sl = np.nonzero(zone)
    i0, i1, j0, j1 = sl[0].min(), sl[0].max() + 1, sl[1].min(), sl[1].max() + 1
    sub = (slice(max(0, i0 - 20), i1 + 20), slice(max(0, j0 - 20), j1 + 20))
    Tsub, Tssub = T[sub], Ts[sub]

    def nconv_sub(mask, sigma):
        m = mask.astype(np.float32)
        num = ndimage.gaussian_filter(Tsub * m, sigma / cell)
        den = ndimage.gaussian_filter(m, sigma / cell)
        return np.where(den > 1e-4, num / np.maximum(den, 1e-4), Tssub)
    # the street from street cells only: the yard and the houses (whose ground is the model's interpolation from the
    # lower streets behind them) no longer tilt Prästgatan across
    st_m = (~yard[sub]) if street is None else (street[sub] & ~yard[sub])
    FS = nconv_sub(st_m, SMOOTH)
    # the levels from their cores, 2 m in from every edge: the model's own 1 m smoothing of the walls lowers the
    # terrace's rim and raises the playground's, and the built yard is flat up to its walls
    core = int(round(2.0 / cell))
    lowc = ndimage.binary_erosion(low, iterations=core)
    highc = ndimage.binary_erosion(high, iterations=core)
    FL = nconv_sub(lowc[sub] if lowc.any() else low[sub], YARD_SMOOTH)
    FH = nconv_sub(highc[sub] if highc.any() else high[sub], YARD_SMOOTH)
    w = np.clip((YARD_FADE[1] - d[sub]) / (YARD_FADE[1] - YARD_FADE[0]), 0, 1)
    w = w * w * (3 - 2 * w)
    comp = np.where(low[sub], FL, np.where(high[sub], FH, FS))
    # under the houses: the level of the nearest street or yard cell, so a facade's foot meets the ground in front
    # of it (the facades blend from this ground to their floor height, terrain.js)
    if street is not None:
        walk_sub = street[sub] | yard[sub]
        _, (ii, jj) = ndimage.distance_transform_edt(~walk_sub, return_indices=True)
        comp = np.where(walk_sub, comp, ndimage.gaussian_filter(comp[ii, jj], 1.0 / cell))
    o = Tssub * (1 - w) + comp * w
    o = np.where(low[sub], FL, o)
    o = np.where(high[sub], FH, o)
    # the steps: a ramp from the lower level at their foot (the playground, or the street outside a gate) to the
    # terrace at their head
    Xs, Zs = X[sub], Z[sub]

    def at(p, F):
        jj = int((p[0] - X[0, 0]) / cell + 0.5) - sub[1].start
        ii = int((p[1] - Z[0, 0]) / cell + 0.5) - sub[0].start
        return float(F[ii, jj])
    for st in J.get('stairs', []):
        c, t, n = np.array(st['c']), np.array(st['t']), np.array(st['n'])
        u = (Xs - c[0]) * t[0] + (Zs - c[1]) * t[1]
        v = (Xs - c[0]) * n[0] + (Zs - c[1]) * n[1]
        L = st['length']
        inside = (np.abs(u) <= st['w'] / 2 + 0.5 * cell) & (np.abs(v) <= L / 2 + 0.5 * cell)
        F0 = FS if st['kind'] == 'gate' else FL
        h0 = at(np.array(st['foot']) - n * 1.0, F0)
        h1 = at(np.array(st['head']) + n * 1.0, FH)
        k = np.clip(v / L + 0.5, 0, 1)
        o = np.where(inside, h0 + (h1 - h0) * k, o)
    out[sub] = o
    info = dict(cells_low=int(low.sum()), cells_high=int(high.sum()), level_low=round(float(np.median(FL[low[sub]])), 2),
                level_high=round(float(np.median(FH[high[sub]])), 2), changed=int(np.sum(np.abs(out - Ts) > 1e-4)))
    return out, info


# ---------------------------------------------------------------- the fields
# ---------------------------------------------------------------- the station's wall (tools/slice/tunnelbanan.py)
STATION = os.path.join(ROOT, 'blender/cache/tunnelbanan.json')
STATION_R = 9.0           # m east of the station's outline taken down to the street's level
STATION_FADE = 4.0        # and back to the model's ground over this much more
STATION_RISE = 0.45       # m per m: the ground inside the outline, from the street at the wall up to the deck


def apply_station(Ts, X, Z, cell, street):
    """Gamla stans tunnelbanestation stands on the embankment under the tracks, 6 m over the quays, and its wall
    towards Munkbroleden is vertical. The height model (1 m, smoothed) makes the wall a bank that reaches up to
    6 m out into the street. East of the station's outline the ground is taken down to the lowest street level
    within STATION_R, so the wall stands on the street. Inside the outline the ground rises from that level at the
    wall to just under the deck (STATION_RISE per metre): the station is built in absolute heights on top of it
    (blender/landmarks/tunnelbanan.py), and the tile build drops what lies under the ground, so the ground must
    lie under everything built. The embankment west of the outline is left as it is."""
    if os.environ.get('DINO_REGION') or not os.path.exists(STATION):
        return Ts, None
    from shapely.geometry import Polygon
    import shapely
    J = json.load(open(STATION))
    ring = [(x, -y) for x, y in J['roof']['ring']]
    poly = Polygon(ring)
    x0, z0, x1, z1 = poly.bounds
    pad = STATION_R + STATION_FADE + 2
    sub = (slice(max(0, int((z0 - pad - Z[0, 0]) / cell)), int((z1 + pad - Z[0, 0]) / cell) + 2),
           slice(max(0, int((x0 - pad - X[0, 0]) / cell)), int((x1 + pad - X[0, 0]) / cell) + 2))
    Xs, Zs = X[sub], Z[sub]
    pts = shapely.points(Xs.ravel(), Zs.ravel())
    inside = shapely.contains(poly, pts).reshape(Xs.shape)
    d = shapely.distance(poly, pts).reshape(Xs.shape)
    # the Munkbroleden side: to the left of the station's long axis, taken from its north tip to its south end
    zs_ = [p[1] for p in ring]
    a = np.array(ring[int(np.argmin(zs_))]); b_ = np.array(ring[int(np.argmax(zs_))])
    ax = (b_ - a) / np.linalg.norm(b_ - a)
    side = (Xs - a[0]) * ax[1] - (Zs - a[1]) * ax[0]
    east = side > 0 if (poly.centroid.x + 30 - a[0]) * ax[1] - (poly.centroid.y - a[1]) * ax[0] > 0 else side < 0
    T0 = Ts[sub]
    deck = float(np.median(T0[inside & (T0 > T0[inside].max() - 0.6)]))      # the plateau under the tracks (raw height, as Ts)
    r = int(round(STATION_R / cell))
    yy, xx = np.ogrid[-r:r + 1, -r:r + 1]
    low = ndimage.minimum_filter(np.where(inside, 1e9, T0), footprint=(xx * xx + yy * yy) <= r * r)
    low = ndimage.gaussian_filter(np.minimum(low, T0), 2.0 / cell)
    k = np.clip((STATION_R + STATION_FADE - d) / STATION_FADE, 0, 1)
    k = np.where(east & ~inside, k * k * (3 - 2 * k), 0.0)
    new = T0 * (1 - k) + np.minimum(low, T0) * k
    d_e = ndimage.distance_transform_edt(~(east & ~inside)) * cell
    new = np.where(inside, np.minimum(np.minimum(T0, low + STATION_RISE * d_e), deck - 0.05), new)
    out = Ts.copy()
    out[sub] = new
    ch = np.abs(new - T0) > 0.02
    return out, dict(cells=int(ch.sum()), lowered_max_m=round(float((T0 - new).max()), 2), east_m=STATION_R, fade_m=STATION_FADE,
                     rise=STATION_RISE, deck_raw=deck)


MUNKBRO = os.path.join(ROOT, 'blender/cache/munkbro_slussen.json')
VIA_R = 7.0               # m outside the viaduct's edge taken down to the quay's level
VIA_FADE = 3.0
VIA_FLAT = 2.0             # m inside the edge kept at the quay's level (the arcade's dark face stands 0.55 m in)
VIA_RISE = 1.5            # m per m inside the edge, up to just under the deck
SLUSS_FADE = 5.0          # m over which Slussen's designed levels meet the height model at the region's edge


def apply_munkbro(Ts, X, Z, cell, ref):
    """Centralbron's viaduct and Slussen (tools/slice/munkbro_slussen.py, docs/munkbroleden-slussen.md).

    The viaduct: the embankment under Centralbron and the railway is a bank in the height model; its side towards
    Munkbrohamnen is a wall in reality. Outside the deck's outline the ground is taken down to the lowest level
    within VIA_R (not towards the station, whose own shaping stands), inside it rises steeply from the wall and is
    capped just under the deck, which the landmark builds in absolute heights.

    Slussen: the height model was flown in 2022 and 2023 and shows the building pit. South of Slussplan's kerb the
    ground is the designed one: the quay level, the sitting steps' ramp, the street level (munkbro_slussen
    slussen_level), fading to the model over SLUSS_FADE at the region's edge; the basin lies at the quays' zero."""
    if os.environ.get('DINO_REGION') or not os.path.exists(MUNKBRO):
        return Ts, None
    import shapely
    from shapely.geometry import Polygon
    sys.path.insert(0, os.path.join(ROOT, 'tools', 'slice'))
    import munkbro_slussen as MS
    J = json.load(open(MUNKBRO))
    out = Ts.copy()
    info = {}

    def window(poly, pad):
        x0, z0, x1, z1 = poly.bounds
        return (slice(max(0, int((z0 - pad - Z[0, 0]) / cell)), min(Z.shape[0], int((z1 + pad - Z[0, 0]) / cell) + 2)),
                slice(max(0, int((x0 - pad - X[0, 0]) / cell)), min(X.shape[1], int((x1 + pad - X[0, 0]) / cell) + 2)))
    # ---- the viaduct
    V = J['viaduct']
    poly = Polygon(V.get('solid') or V['ring'])
    sub = window(poly, VIA_R + VIA_FADE + 2)
    Xs, Zs, T0 = X[sub], Z[sub], out[sub].copy()
    pts = shapely.points(Xs.ravel(), Zs.ravel())
    inside = shapely.contains(poly, pts).reshape(Xs.shape)
    d = shapely.distance(poly, pts).reshape(Xs.shape)
    station = None
    if os.path.exists(STATION):
        station = Polygon([(x, -y) for x, y in json.load(open(STATION))['roof']['ring']])
        near_st = shapely.distance(station.buffer(STATION_R + STATION_FADE), pts).reshape(Xs.shape) <= 0
    else:
        near_st = np.zeros_like(inside)
    r = int(round(VIA_R / cell))
    yy, xx = np.ogrid[-r:r + 1, -r:r + 1]
    low = ndimage.minimum_filter(np.where(inside, 1e9, T0), footprint=(xx * xx + yy * yy) <= r * r)
    low = ndimage.gaussian_filter(np.minimum(low, T0), 1.5 / cell)
    k = np.clip((VIA_R + VIA_FADE - d) / VIA_FADE, 0, 1)
    # only the Munkbrohamnen side: west of the viaduct's long axis (Munkbron's carriageway east of it stays)
    rz = [p[1] for p in V['ring']]
    a_ = np.array(V['ring'][int(np.argmin(rz))]); b_ = np.array(V['ring'][int(np.argmax(rz))])
    ax_ = (b_ - a_) / np.linalg.norm(b_ - a_)
    west = ((Xs - a_[0]) * ax_[1] - (Zs - a_[1]) * ax_[0]) * ((poly.centroid.x + 60 - a_[0]) * ax_[1] - (poly.centroid.y - a_[1]) * ax_[0]) < 0
    k = np.where(~inside & ~near_st & west, k * k * (3 - 2 * k), 0.0)
    new = T0 * (1 - k) + np.minimum(low, T0) * k
    deck = ref + V['deck_n'] + (V['deck_s'] - V['deck_n']) * np.clip((Zs - V['z_n']) / (V['z_s'] - V['z_n']), 0, 1)
    d_in = ndimage.distance_transform_edt(inside) * cell
    # on the lowered side (Munkbrohamnen) the rise starts VIA_FLAT m inside the edge: the bank's teeth stood in front of the wall's set-back face
    new = np.where(inside, np.minimum(low + VIA_RISE * np.maximum(d_in - np.where(west, VIA_FLAT, 0.0), 0.0), deck - 0.35), new)
    out[sub] = new
    info['viaduct'] = dict(cells=int((np.abs(new - T0) > 0.02).sum()), lowered_max_m=round(float((T0 - new).max()), 2))
    # ---- Slussen
    S_ = J['slussen']
    reg = Polygon(S_['region'])
    basin = Polygon(S_['basin'])
    sub = window(reg, 2)
    Xs, Zs, T0 = X[sub], Z[sub], out[sub].copy()
    pts = shapely.points(Xs.ravel(), Zs.ravel())
    inside = shapely.contains(reg.buffer(1.5), pts).reshape(Xs.shape)
    # the fade only where the region meets the land (north, east and west), not along the water
    land = Polygon(S_['region']).buffer(SLUSS_FADE + 2).difference(reg.buffer(0.01))
    from shapely.geometry import box as _box
    xa, za, xb, zb = reg.bounds
    edge_land = reg.exterior.intersection(_box(xa - 1, za - 1, xb + 1, MS.C0[1] + 20).buffer(0)).difference(_box(xa + 6, MS.C0[1] + 6, xb - 8, zb + 1))
    dl = shapely.distance(edge_land, pts).reshape(Xs.shape)
    want = ref + MS.slussen_level(Xs, Zs)
    want = np.where(shapely.contains(basin.buffer(-0.2), pts).reshape(Xs.shape), ref, want)
    k = np.clip(dl / SLUSS_FADE, 0, 1)
    k = k * k * (3 - 2 * k)
    new = np.where(inside, T0 * (1 - k) + want * k, T0)
    out[sub] = new
    info['slussen'] = dict(cells=int((np.abs(new - T0) > 0.02).sum()), low_m=MS.LOW, up_m=MS.UP)
    return out, info


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--source', choices=['mh', 'lm', 'guess'], default='mh')
    ap.add_argument('--cell', type=float, default=1.0)
    a = ap.parse_args()
    city = json.load(open(os.path.join(CITY, 'city.json')))
    plan = json.load(open(PLAN))
    b = city['bounds']
    cell = a.cell
    x0 = math.floor(b['min'][0] - 12)
    z0 = math.floor(b['min'][1] - 12)
    w = int(math.ceil((b['max'][0] + 12 - x0) / cell))
    h = int(math.ceil((b['max'][1] + 12 - z0) / cell))
    xs = x0 + (np.arange(w) + 0.5) * cell
    zs = z0 + (np.arange(h) + 0.5) * cell
    X, Z = np.meshgrid(xs, zs)

    def raster(polys, value_of=None, scale=1):
        im = Image.new('I', (w * scale, h * scale), 0)
        d = ImageDraw.Draw(im)
        for k, poly in enumerate(polys):
            pts = [((px - x0) / cell * scale, (pz - z0) / cell * scale) for px, pz in poly]
            if len(pts) >= 3:
                d.polygon(pts, fill=(value_of(k) if value_of else 1))
        return np.asarray(im)

    walk = raster([[(p[0], p[1]) for p in ring] for ring in city['walkable']]) > 0 if city.get('walkable') else None
    if a.source == 'mh':
        T, src = ground_mh(X, Z)
    elif a.source == 'lm':
        T, src = ground_lm(X, Z)
    else:
        T, src = ground_guess(X, Z)
    if np.isnan(T).any():
        T = np.where(np.isnan(T), np.nanmedian(T), T)

    # the houses: footprints as built, in the game frame
    ids = list(plan['footprints'].keys())
    polys = [[(px, -py) for px, py in plan['footprints'][i]] for i in ids]
    lab = raster(polys, lambda k: k + 1)          # cell centre inside house k+1
    inside = lab > 0
    # streets: walkable and not a house
    street = (walk if walk is not None else ~inside) & ~inside
    if not os.environ.get('DINO_REGION') and os.path.exists(STATION):   # the station is no street (it was a house's footprint before)
        street &= ~(raster([[(px, -py) for px, py in json.load(open(STATION))['roof']['ring']]]) > 0)
    # smooth the ground a little (kerbs and the model's noise; the shader reads it bilinearly)
    Ts = ndimage.gaussian_filter(T, SMOOTH / cell)
    ref0 = float(np.percentile(Ts[street], 3)) if street.any() else float(np.min(Ts))
    Ts, yard_info = apply_yard(T, Ts, X, Z, cell, street)
    Ts, station_info = apply_station(Ts, X, Z, cell, street)
    Ts, munkbro_info = apply_munkbro(Ts, X, Z, cell, ref0)

    # each house's floor: the median ground along the street 1.5 m out from it
    ring_d = int(round(1.5 / cell)) + 1
    hb = np.zeros(len(ids) + 1, np.float32)
    objs = ndimage.find_objects(lab)
    for k, sl in enumerate(objs, start=1):
        if sl is None:
            continue
        pad = ring_d + 1
        sy = slice(max(0, sl[0].start - pad), min(h, sl[0].stop + pad))
        sx = slice(max(0, sl[1].start - pad), min(w, sl[1].stop + pad))
        mine = lab[sy, sx] == k
        near = ndimage.binary_dilation(mine, iterations=ring_d) & ~mine
        ring = near & street[sy, sx]
        vals = Ts[sy, sx][ring] if ring.sum() >= 3 else Ts[sy, sx][near | mine]
        hb[k] = float(np.median(vals))

    # ground: the street surface everywhere, under the houses too. (A step to the house's floor 0.5 m in from its
    # outline was tried first: on a 1 m grid the step zigzags along the facade, and the plinth waved with it.)
    base = Ts
    # house: the nearest house's floor, fading to the ground from 2 to 4 m away
    dist, (iy, ix) = ndimage.distance_transform_edt(~inside, return_indices=True)
    dist = dist * cell
    nearest = hb[lab[iy, ix]]
    t = np.clip((dist - 2.0) / 2.0, 0, 1)
    wgt = 1 - t * t * (3 - 2 * t)
    top = wgt * nearest + (1 - wgt) * Ts
    top = np.where(inside, hb[lab], top)

    # relative to the low quays, never below them (the water stays where it was)
    ref = ref0   # taken before the yard, which lies far above the quays
    base = np.maximum(base - ref, 0)
    top = np.maximum(top - ref, 0)
    hb_rel = np.maximum(hb - ref, 0)

    hi = float(max(base.max(), top.max()))
    scale = max(hi, 1e-3) / 65535.0
    q = np.stack([np.round(base / scale), np.round(top / scale)], axis=-1).astype('<u2')
    os.makedirs(CITY, exist_ok=True)
    q.tofile(os.path.join(CITY, 'terrain.bin'))
    s_on = Ts[street] - ref
    meta = {
        'x0': x0, 'z0': z0, 'cell': cell, 'w': w, 'h': h, 'bin': 'terrain.bin', 'scale': scale, 'offset': 0.0,
        'channels': ['ground', 'house'], 'source': src, 'ref_m': round(ref, 3),
        'street_m': {'p5': round(float(np.percentile(s_on, 5)), 2), 'p50': round(float(np.percentile(s_on, 50)), 2),
                     'p95': round(float(np.percentile(s_on, 95)), 2), 'max': round(float(s_on.max()), 2)},
        'houses': len(ids),
    }
    if yard_info:
        meta['yard'] = dict(yard_info, source='tools/slice/junotappan.py (blender/cache/junotappan.json)')
    if station_info:
        station_info['deck_m'] = round(station_info.pop('deck_raw') - ref, 2)     # over the quays, as the heights in the file
        meta['station'] = dict(station_info, source='tools/slice/tunnelbanan.py (blender/cache/tunnelbanan.json)')
    if munkbro_info:
        meta['munkbro_slussen'] = dict(munkbro_info, source='tools/slice/munkbro_slussen.py (blender/cache/munkbro_slussen.json)')
    json.dump(meta, open(os.path.join(CITY, 'terrain.json'), 'w'), indent=1)
    # slope along the streets, for the report
    gy, gx = np.gradient(Ts, cell)
    slope = np.hypot(gx, gy)[street]
    print(json.dumps(meta['street_m']), 'slope p50 %.1f %% p90 %.1f %% max %.1f %%' % (
        100 * np.percentile(slope, 50), 100 * np.percentile(slope, 90), 100 * slope.max()))

    # the look: ground in colour bands of 1 m, houses outlined
    v = base / max(hi, 1e-3)
    rgb = np.stack([0.25 + 0.75 * v, 0.35 + 0.4 * (1 - abs(v - 0.5) * 2), 1 - 0.8 * v], -1)
    band = (np.floor(base) % 2 == 0)
    rgb = rgb * np.where(band, 1.0, 0.88)[..., None]
    edge = inside ^ ndimage.binary_erosion(inside)
    rgb[edge] = 0.1
    Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).save(os.path.join(os.path.dirname(PLAN), 'terrain_plan.png'))
    print('wrote', os.path.join(CITY, 'terrain.json'), w, 'x', h, 'cells', 'ref', round(ref, 2), 'max', round(hi, 2))


if __name__ == '__main__':
    main()
