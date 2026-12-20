"""The near shores around Stadsholmen, built like Gamla stan itself: scanned materials (Poly Haven, CC0) and light
baked in Cycles with the island's sun and sky.

    python3 -I tools/backdrop/build_near.py geom     # geometry and the bake's input (about a minute)
    python3 -I tools/backdrop/build_backdrop.py      # the far layer, without what the near layer builds
    /opt/homebrew/bin/blender -b -P blender/backdrop_bake.py     # the lightmaps (Cycles, several minutes)
    python3 -I tools/backdrop/build_near.py pack     # WebP lightmaps, near.glb (meshopt) and backdrop.json's 'near'

One shore rebuilt, the others left as they were (the bake is not repeatable to the bit: a new bake of the same geometry
gives every chunk a little other noise in its lightmap and in the leaves' and cliffs' vertex light):

    cp -R web/public/assets/backdrop <prev>                                    # the build before, before 'geom'
    (cd web && node scripts/near_dump.mjs <prev>/near.glb <prev>/dump)         # its near.glb as plain arrays
    KEEP=<prev> REBUILT=n4_0 python3 -I tools/backdrop/build_near.py pack     # every chunk but n4_0 keeps its light

With KEEP the chunks not named in REBUILT must have the geometry they had (the pack stops otherwise); they get the
lightmap files, the vertex light and the uv ranges of the build before, so their part of near.glb decodes to the same
numbers as before; tools/backdrop/near_same.py compares two builds triangle by triangle.

What is near: every OSM house within NEAR m of Stadsholmen (Riddarholmen, Helgeandsholmen, Slussen and Södermalm's
cliff there, Blasieholmen's tip, Skeppsholmen's west shore, Norrmalm's quay), the ground and quays of that strip and
the bridges that touch it. The far layer (build_backdrop.py) keeps its vertex colours for the rest.

Houses: walls with a stone plinth, plaster (or brick, stone) above it, windows set into the wall (a reveal and a pane
with its frame, drawn in the game's shader), a string course on some, a cornice under the eaves. Window size, spacing,
storey height, frame colour and plinth vary per house (seeded by the OSM id). Churches without parts get a nave and a
tower with a spire instead of one block of the church's full height. Roofs: sheet metal with standing seams (a detail
map made here from Poly Haven's rusty_painted_metal), copper where OSM says so (and on domes and spires), clay tiles on
some low houses; colours from OSM or a Stockholm mix (mostly black and dark grey, some red).

The lightmaps: every surface that gets its own light is a chart in its chunk's atlas, laid out here (no unwrapping in
Blender): a wall is one rectangle per footprint edge (along the edge x height), a roof is its footprint seen from above,
the ground is the chunk seen from above, a quay and a deck's side are rectangles like walls. The windows' reveals and
panes, the cornice and the string course read the lightmap of the wall plane they sit in. Blender bakes only the charts
(the 'proxies': whole wall rectangles, roofs, ground, quays, decks) with the island's sun and sky; the far layer,
Stadsholmen's houses and the cornices are in the scene for shadows and bounce.

Out:
  blender/cache/backdrop_near/bake.npz         proxies and occluders for blender/backdrop_bake.py
  blender/cache/backdrop_near/geom.npz         the render geometry with chart coordinates
  blender/cache/backdrop_near/near_ids.json    the OSM ids, bridges and land the far layer leaves out
  web/public/assets/backdrop/near.glb, near/lm_<chunk>.webp, tex/roofmetal_detail.webp, backdrop.json['near']
"""
import json
import math
import os
import random
import subprocess
import sys
import time

import numpy as np
import shapely
from PIL import Image
from scipy import ndimage
from shapely.geometry import LineString, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from shapely.prepared import prep

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import build_backdrop as B   # noqa: E402  OSM geometry, heights() and the height model of the far layer
import shore                 # noqa: E402  OSM water and the bridges' decks
sys.path.insert(0, os.path.join(ROOT, 'tools', 'terrain'))
import build_terrain as BT   # noqa: E402
import build_gronalund as GL   # noqa: E402  Gröna Lund: the rides' OSM ids (built there) and the park's houses

SRC = os.path.join(ROOT, 'src_assets', 'backdrop')
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
OUTD = os.path.join(ROOT, 'web', 'public', 'assets', 'backdrop')
WORK = os.path.join(ROOT, 'blender', 'cache', 'backdrop_near')
POLY = os.path.join(ROOT, 'src_assets', 'polyhaven')

NEAR = 320.0          # m from Stadsholmen's shore
# The waterway (Kim 2026-11-22, from the ferry at dusk: "varför ser det grått ut där på söder mälarstrand"): what is
# seen from Djurgårdsfärjan's route (web/src/region.js FERRY_ROUTE) and from Skeppsholmen's and Kastellholmen's
# shores is near too: Södermalm's north shore (Stadsgården, Katarinavägen and the cliff, Fjällgatan on top),
# Blasieholmen and Strömkajen, Kastellholmen and Djurgården's west end at Allmänna gränd and Gröna Lund. And the
# front row of Söder Mälarstrand west of Slussen, seen across Riddarfjärden from Gamla stan's west quays.
ISLES = (4230931, 25025144)   # Skeppsholmen, Kastellholmen (OSM ways): their shores are the ferry's piers
ISLE_R = 60.0         # m round them
# the shores, as land within so many m of Saltsjön and Riddarfjärden inside a box (x0, z0, x1, z1)
SHORES = [
    ((250, 330, 1750, 1300), 280.0),     # Stadsgården: the quay, the cliff, Katarinavägen and Fjällgatan on top
    ((-800, 330, 250, 900), 150.0),      # Söder Mälarstrand west of Slussen, Mariaberget
    ((150, -720, 720, -240), 160.0),     # Blasieholmen and Strömkajen
    ((1120, -200, 1750, 460), 220.0),    # Djurgården's west end: Allmänna gränd, Gröna Lund, Beckholmen
]
CHUNK = 320.0         # m, one node and one lightmap atlas per square
PAD = 2               # px around every chart (the bake's margin fills it)
ATLAS_MAX = 2048
DENS = dict(wall=2.5, roof=2.0, ground=1.0, quay=2.0, deck=1.5, side=2.0)   # px per m

# materials: texture (relative to /assets/), its tile in m, albedo scale (as the island's lightmaps), rgb or grey detail
MATS = {
    'plaster': dict(tex='city/tex/plaster_detail.webp', tile=2.0, scale=1.38),
    'trim': dict(tex='city/tex/trim_detail.webp', tile=2.0, scale=1.38),
    'stone': dict(tex='city/tex/stone_detail.webp', tile=1.8, scale=1.4),
    'brick': dict(tex='city/tex/brick_detail.webp', tile=2.01, scale=1.45),
    'roofmetal': dict(tex='backdrop/tex/roofmetal_detail.webp', tile=2.4, scale=1.4, sheen=0.4),
    'copper': dict(tex='backdrop/tex/roofmetal_detail.webp', tile=2.4, scale=1.4, sheen=0.25),
    'rooftile': dict(tex='city/tex/clay_roof_tiles_diff.webp', tile=4.0, scale=1.0, rgb=True),
    'asphalt': dict(tex='city/tex/asphalt_02_diff.webp', tile=3.0, scale=1.0, rgb=True),
    'paving': dict(tex='city/tex/rock_tile_floor_diff.webp', tile=1.96, scale=1.0, rgb=True),
    'grass': dict(tex='tex/leafy_grass_diff.webp', tile=2.5, scale=1.0, rgb=True),
    'wood': dict(tex='city/tex/wood_detail.webp', tile=2.0, scale=1.3),
    'gold': dict(tex=None, tile=1.0, scale=1.0, sheen=0.3),
    'metal': dict(tex=None, tile=1.0, scale=1.0, sheen=0.3),
    'glass': dict(tex=None, tile=1.0, scale=1.0, glass=True),
    # Södermalm's and Kastellholmen's cliffs: Poly Haven's lichen_rock (CC0) as a grey grain on the granite's colour
    'rock': dict(tex='backdrop/tex/rock_detail.webp', tile=4.0, scale=1.4, vlit=True),   # lit per vertex, as the leaves
    # the trees' crowns: lit per vertex here (COLOR_0 is their light, not an albedo), a clumpy grain made here
    'leaves': dict(tex='backdrop/tex/leaf_detail.webp', tile=3.0, scale=1.0, leaves=True),
}
# One material per chunk in the game (backdrop.js): each vertex carries its material's number in COLOR_0's alpha,
# (id + 0.05 + 0.9 * f) / 16 with f the glass's own random or the leaves' share of sky light; the textures are one atlas.
MAT_IDS = {k: i for i, k in enumerate(MATS)}
ATLAS_COLS, ATLAS_CELL, ATLAS_PADF = 4, 384, 1 / 12     # cells of 384 px, a twelfth of each a wrapped border
TEX_MEAN = {}   # mean linear albedo of each texture (times its scale): the bake's albedo


def lin(c):
    return tuple(B.srgb2lin(np.array(c, float)).tolist())


def log(*a):
    print('[nära]', *a, flush=True)


# ------------------------------------------------------------------ textures
def roofmetal_detail():
    """Standing-seam sheet metal: Poly Haven's rusty_painted_metal (CC0) as a soft grey grain, seams every 0.6 m
    (the u of a roof runs along the eaves), stored like the island's detail maps (decoded mean 0.71, scale 1.4)."""
    out = os.path.join(OUTD, 'tex', 'roofmetal_detail.webp')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    S = 512
    d = np.asarray(Image.open(os.path.join(POLY, 'rusty_painted_metal', 'diff.jpg')).convert('L').resize((S, S), Image.LANCZOS), np.float64) / 255
    hp = d / np.maximum(ndimage.gaussian_filter(d, S * 0.3, mode='wrap'), 1e-3)
    hp = 1 + 0.35 * (hp - hp.mean()) / max(hp.std(), 1e-6) * 0.25
    u = (np.arange(S) + 0.5) / S * 2.4 / 0.6          # 4 seams over the 2.4 m tile
    f = u - np.floor(u)
    seam = 1 - 0.38 * np.exp(-((f - 0.5) / 0.035) ** 2) + 0.12 * np.exp(-((f - 0.45) / 0.03) ** 2)   # the seam's shadow and its lit edge
    v = hp * seam[None, :]
    v = v / v.mean() * 0.71
    s = np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(np.clip(v, 0, 1), 1 / 2.4) - 0.055)
    Image.fromarray(np.repeat((np.clip(s, 0, 1) * 255 + 0.5).astype(np.uint8)[..., None], 3, 2)).save(out, 'WEBP', quality=88, method=6)
    return out


def save_detail(v, out):
    """A grey detail map: linear values scaled to mean 0.71 (as the island's), stored sRGB."""
    v = v / v.mean() * 0.71
    s = np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(np.clip(v, 0, 1), 1 / 2.4) - 0.055)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    Image.fromarray(np.repeat((np.clip(s, 0, 1) * 255 + 0.5).astype(np.uint8)[..., None], 3, 2)).save(out, 'WEBP', quality=88, method=6)
    return out


def rock_detail():
    """The cliffs: Poly Haven's lichen_rock (CC0) as grey, its large shapes kept (the cracks and the lichen's patches),
    the brown taken out by the granite's colour in COLOR_0."""
    S = 512
    d = np.asarray(Image.open(os.path.join(POLY, 'lichen_rock', 'diff.jpg')).convert('L').resize((S, S), Image.LANCZOS), np.float64) / 255
    d = np.where(d <= 0.04045, d / 12.92, ((d + 0.055) / 1.055) ** 2.4)
    hp = d / np.maximum(ndimage.gaussian_filter(d, S * 0.35, mode='wrap'), 1e-3)
    hp = 1 + (hp - hp.mean()) / max(hp.std(), 1e-6) * 0.38
    return save_detail(np.clip(hp, 0.2, 2.0), os.path.join(OUTD, 'tex', 'rock_detail.webp'))


def leaf_detail():
    """The crowns' grain: clumps of leaves as a tiling noise (no source: two octaves of blurred random dots, lit from
    above so each clump has a light top and a dark underside), grey around 1."""
    S = 256
    rng = np.random.default_rng(11)
    v = np.zeros((S, S))
    for sig, amp in ((5.0, 1.0), (2.0, 0.55)):
        n = ndimage.gaussian_filter(rng.random((S, S)), sig, mode='wrap')
        n = (n - n.mean()) / n.std()
        v += amp * (n + 0.6 * (np.roll(n, 2, 0) - n))      # the clumps' tops lit, the rows under them in shade
    v = np.exp(0.32 * v)
    return save_detail(v, os.path.join(OUTD, 'tex', 'leaf_detail.webp'))


def tex_means():
    for k, m in MATS.items():
        if not m['tex']:
            TEX_MEAN[k] = np.ones(3)
            continue
        a = np.asarray(Image.open(os.path.join(ROOT, 'web', 'public', 'assets', m['tex'])).convert('RGB'), np.float64) / 255
        a = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
        TEX_MEAN[k] = a.reshape(-1, 3).mean(0) * m['scale']


# ------------------------------------------------------------------ the ground: Lantmäteriet's 1 m model near the island
NearDEM = shore.NearDEM


# ------------------------------------------------------------------ charts and the per-chunk accumulators
class Chunk:
    def __init__(self, key):
        self.key = key
        self.f = 1.0              # the charts' density against DENS (half on the far shores, build_near.py ck_at)
        self.charts = []          # [w_px, h_px]
        self.R = {}               # material -> lists P, UV0, CH, LL, C
        self.prox = dict(P=[], CH=[], LL=[], A=[])

    def chart(self, w_m, h_m, dens):
        dens *= self.f
        w = int(math.ceil(w_m * dens)) + 2 * PAD + 1
        h = int(math.ceil(h_m * dens)) + 2 * PAD + 1
        self.charts.append([w, h, dens])
        return len(self.charts) - 1

    def add(self, mat, P, UV0, ch, LL, C):
        """Triangles (n*3 vertices): P (n3, 3), UV0 (n3, 2) metres, chart id, LL (n3, 2) chart px, C (n3, 4)."""
        r = self.R.setdefault(mat, dict(P=[], UV0=[], CH=[], LL=[], C=[]))
        n = len(P)
        r['P'].append(np.asarray(P, np.float32))
        r['UV0'].append(np.asarray(UV0, np.float32))
        r['CH'].append(np.full(n, ch, np.int32))
        r['LL'].append(np.asarray(LL, np.float32))
        r['C'].append(np.broadcast_to(np.asarray(C, np.float32), (n, 4)).copy())

    def proxy(self, P, ch, LL, alb):
        n = len(P)
        self.prox['P'].append(np.asarray(P, np.float32))
        self.prox['CH'].append(np.full(n, ch, np.int32))
        self.prox['LL'].append(np.asarray(LL, np.float32))
        self.prox['A'].append(np.broadcast_to(np.asarray(alb, np.float32), (n, 3)).copy())


def quad_tris(a, b, c, d):
    """Two triangles a-b-c, a-c-d of a quad as a vertex list."""
    return [a, b, c, a, c, d]


def orient_tris(V, want):
    """V (n3, 3): flip each triangle whose normal points away from want (n3/3, 3) or (3,)."""
    V = np.asarray(V, np.float64).reshape(-1, 3, 3)
    n = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0])
    w = np.broadcast_to(np.asarray(want, np.float64), n.shape)
    flip = (n * w).sum(1) < 0
    V[flip] = V[flip][:, [0, 2, 1]]
    return V.reshape(-1, 3), flip


def perm(arr, flip):
    """Apply the same per-triangle flip to a per-vertex array."""
    a = np.asarray(arr).reshape((len(flip), 3) + np.asarray(arr).shape[1:]).copy()
    a[flip] = a[flip][:, [0, 2, 1]]
    return a.reshape((-1,) + a.shape[2:])


# ------------------------------------------------------------------ the houses
STONE_NAMES = {'Riksdagshuset': (0.74, 0.71, 0.66), 'Nationalmuseum': (0.80, 0.77, 0.71), 'Gamla riksdagshuset': None,
               'Grand Hôtel': (0.86, 0.80, 0.70)}   # general knowledge: granite and sandstone fronts (no source)
METAL_NAMES = {'Katarinahissen'}
FRAMES = [lin((0.92, 0.91, 0.87))] * 6 + [lin((0.86, 0.83, 0.74))] * 2 + [lin((0.20, 0.27, 0.21)), lin((0.30, 0.20, 0.13)), lin((0.25, 0.25, 0.26))]
ROOF_MIX = [((0.15, 0.15, 0.16), 'roofmetal', 30), ((0.22, 0.22, 0.23), 'roofmetal', 25), ((0.29, 0.29, 0.30), 'roofmetal', 10),
            ((0.42, 0.17, 0.12), 'roofmetal', 14), ((0.30, 0.17, 0.12), 'roofmetal', 6), ((0.36, 0.56, 0.47), 'copper', 5),
            ((1.0, 0.92, 0.88), 'rooftile', 10)]
VERDIGRIS = (0.36, 0.56, 0.47)


def roof_style(t, shape, rng, low):
    col = B.colour(t.get('roof:colour'))
    mat = (t.get('roof:material') or '').lower()
    if mat in ('copper',) or (col is not None and col[1] > col[0] * 1.25 and col[1] > 0.4):
        return 'copper', col or VERDIGRIS
    if mat in ('roof_tiles', 'tile', 'tiles', 'clay'):
        return 'rooftile', (1.0, 0.92, 0.88)
    if col is not None:
        # OSM's 'black' is painted sheet metal, which reads as a dark grey in daylight (the island measured 0.07 for the
        # paint; the seams and the sky's reflection in the shader do the rest)
        if max(col) < 0.12:
            col = (0.12, 0.12, 0.13)
        return 'roofmetal', col
    if shape in ('dome', 'onion', 'pyramidal', 'cone') and rng.random() < 0.7:
        return 'copper', VERDIGRIS
    tot = sum(w for _, _, w in ROOF_MIX)
    r = rng.random() * tot
    for c, m, w in ROOF_MIX:
        r -= w
        if r <= 0:
            if m == 'rooftile' and not low:
                return 'roofmetal', (0.18, 0.18, 0.19)
            return m, c
    return 'roofmetal', (0.18, 0.18, 0.19)


class Style:
    """The per-house switches, deterministic by the OSM id."""

    def __init__(self, el, t, rng, pal_f, yb, ye):
        name = t.get('name') or ''
        self.material = (t.get('building:material') or '').lower()
        fac = B.colour(t.get('building:colour') or t.get('colour'))
        btype = t.get('building') or t.get('building:part') or 'yes'
        self.wall = 'plaster'
        if self.material == 'brick':
            self.wall = 'brick'
        elif self.material in ('stone', 'granite', 'sandstone', 'concrete'):
            self.wall = 'stone'
        if name in STONE_NAMES and STONE_NAMES[name]:
            self.wall, fac = 'stone', STONE_NAMES[name]
        self.metal = name in METAL_NAMES
        if self.metal:
            fac = (0.20, 0.19, 0.18)
        if fac is None:
            fac = pal_f[rng.randrange(len(pal_f))]
        if self.wall == 'brick':
            fac = tuple(min(1.0, c * 1.25) for c in fac)   # the brick map carries the mortar's light
        self.fac = lin(fac)
        self.church = btype in ('church', 'chapel', 'cathedral')
        h = ye - yb
        lv = B.fnum(t.get('building:levels'))
        if lv is None or lv < 1:
            lv = max(1, round((h - 0.8) / 3.3))
        self.levels = int(lv)
        self.plinth = rng.uniform(0.5, 1.2) if h > 4 else 0.3
        self.storey = max(2.6, (h - self.plinth) / self.levels)
        big = btype in ('palace', 'government', 'museum', 'hotel', 'public', 'civic') or h > 24
        self.win_w = rng.uniform(1.15, 1.45) if big else rng.uniform(0.95, 1.3)
        self.win_h = min(self.storey * 0.62, self.win_w * rng.uniform(1.45, 1.8))
        self.pitch = rng.uniform(3.2, 4.0) if big else rng.uniform(2.6, 3.5)
        self.sill = min(1.0, self.storey * 0.3)
        self.shop = (not big) and rng.random() < 0.18 and self.levels >= 3
        self.course = rng.random() < (0.6 if big else 0.3) and self.levels >= 3
        self.cornice = h > 5 and not self.metal and not self.church
        self.frame = FRAMES[rng.randrange(len(FRAMES))]
        self.rng = rng
        if self.church:
            self.win_w, self.win_h, self.pitch = 1.8, min(8.0, h * 0.45), 6.0
            self.levels, self.storey, self.sill, self.shop, self.course = 1, h, 3.0, False, False
        if self.metal or btype in ('roof', 'carport', 'kiosk', 'toilets') or h < 3.0:
            self.levels = 0


def wall_edge(ck, st, x0, z0, x1, z1, outn, yb, ye, alb_wall):
    """One footprint edge of a house: proxy rectangle, plinth, bands, piers and windows, cornice."""
    L = math.hypot(x1 - x0, z1 - z0)
    if L < 0.2 or ye - yb < 0.3:
        return
    ex, ez = (x1 - x0) / L, (z1 - z0) / L
    nx, nz = outn
    ch = ck.chart(L, ye - yb, DENS['wall'])
    d = ck.charts[ch][2]

    def P(u, y, dep=0.0):
        return (x0 + ex * u - nx * dep, y, z0 + ez * u - nz * dep)

    def LLof(u, y):
        return (PAD + u * d, PAD + (y - yb) * d)

    want = (nx, 0.0, nz)
    # the bake's proxy: the whole rectangle
    V, fl = orient_tris(quad_tris(P(0, yb), P(L, yb), P(L, ye), P(0, ye)), want)
    LL = perm(np.array([LLof(*uv) for uv in [(0, yb), (L, yb), (L, ye), (0, yb), (L, ye), (0, ye)]]), fl)
    ck.proxy(V, ch, LL, alb_wall)

    acc = {}

    def rect(mat, u0, u1, ya, yb_, col, dep=0.0, nrm=None, uvmode='wall'):
        """A rectangle in the wall plane (dep m behind it), or a reveal when nrm is given."""
        a, b, c, e = P(u0, ya, dep), P(u1, ya, dep), P(u1, yb_, dep), P(u0, yb_, dep)
        V = quad_tris(a, b, c, e)
        uvs = [(u0, ya), (u1, ya), (u1, yb_), (u0, ya), (u1, yb_), (u0, yb_)]
        acc.setdefault(mat, []).append((V, uvs, uvs, col, nrm or want))

    wmat = 'metal' if st.metal else st.wall
    col_w = st.fac + (1.0,)
    col_dark = tuple(c * 0.72 for c in st.fac) + (1.0,)
    stone_col = lin((0.62, 0.60, 0.56)) + (1.0,)
    trim_col = tuple(min(1.0, c * 1.12 + 0.04) for c in st.fac) + (1.0,)
    yp = yb + st.plinth
    # rows: (y0, y1, windows?) from the plinth up
    rows = []
    if st.levels >= 1 and L > st.win_w + 1.0:
        n = int((L - 2.0) / st.pitch)
        cols = [L / 2 + (i - (n - 1) / 2) * st.pitch for i in range(n)] if n >= 1 else [L / 2]
        y = yp
        for k in range(st.levels):
            top_storey = y + st.storey
            w, h = st.win_w, st.win_h
            sill = st.sill
            if k == 0 and st.shop:
                w, h, sill = min(st.pitch - 0.6, 2.2), min(st.storey - 0.6, 2.6), 0.35
            ya, yb2 = y + sill, min(y + sill + h, ye - 0.5)
            if yb2 - ya > 0.6:
                rows.append((ya, yb2, w, cols, k))
            y = top_storey
            if y > ye - 1.0:
                break
    # bands between rows and above the last: full-length rectangles
    marks = [(yp, ye)]
    cuts = []
    for ya, yb2, w, cols, k in rows:
        cuts.append((ya, yb2, w, cols, k))
    y = yp
    rect('stone' if wmat != 'metal' else 'metal', 0, L, yb, yp, stone_col if wmat != 'metal' else col_w)
    course_y = rows[1][0] - 0.35 if (st.course and len(rows) > 1) else None
    for ya, yb2, w, cols, k in cuts:
        if ya > y + 1e-3:
            if course_y is not None and y < course_y < ya:
                rect(wmat, 0, L, y, course_y, col_w)
                rect('trim', 0, L, course_y, min(course_y + 0.3, ya), trim_col)
                if course_y + 0.3 < ya:
                    rect(wmat, 0, L, course_y + 0.3, ya, col_w)
            else:
                rect(wmat, 0, L, y, ya, col_w)
        # piers and windows
        u = 0.0
        for c in cols:
            a, b = c - w / 2, c + w / 2
            if a > u + 1e-3:
                rect(wmat, u, a, ya, yb2, col_w)
            dep = 0.0 if st.flat else 0.16
            r = st.rng.random()
            # the reveal: four sides into the wall, darker toward the back (none on the far shores, where 16 cm is
            # under a pixel: the pane lies in the wall's plane and its frame does the work)
            for (ua, ub, y0_, y1_, nn) in () if st.flat else ((a, a, ya, yb2, (ex, 0, ez)), (b, b, ya, yb2, (-ex, 0, -ez))):
                pa, pb, pc, pd = P(ua, y0_), P(ua, y0_, dep), P(ua, y1_, dep), P(ua, y1_)
                acc.setdefault(wmat, []).append((quad_tris(pa, pb, pc, pd), [(ua, y0_), (ua, y0_), (ua, y1_), (ua, y0_), (ua, y1_), (ua, y1_)],
                                                 [(ua, y0_), (ua + 0.01, y0_), (ua + 0.01, y1_), (ua, y0_), (ua + 0.01, y1_), (ua, y1_)], col_dark, nn))
            for (yy, nn) in () if st.flat else ((ya, (0, 1, 0)), (yb2, (0, -1, 0))):
                pa, pb, pc, pd = P(a, yy), P(b, yy), P(b, yy, dep), P(a, yy, dep)
                acc.setdefault('stone' if nn[1] > 0 else wmat, []).append((quad_tris(pa, pb, pc, pd), [(a, yy), (b, yy), (b, yy), (a, yy), (b, yy), (a, yy)],
                                                                           [(a, yy), (b, yy), (b, yy + 0.01), (a, yy), (b, yy + 0.01), (a, yy + 0.01)],
                                                                           (stone_col if nn[1] > 0 else col_dark), nn))
            # the pane: uv 0..1 over it, the frame colour, the window's own random in alpha
            pa, pb, pc, pd = P(a, ya, dep), P(b, ya, dep), P(b, yb2, dep), P(a, yb2, dep)
            acc.setdefault('glass', []).append((quad_tris(pa, pb, pc, pd), [(a, ya), (b, ya), (b, yb2), (a, ya), (b, yb2), (a, yb2)],
                                                [(0, 0), (1, 0), (1, 1), (0, 0), (1, 1), (0, 1)], st.frame + (r,), want))
            u = b
        if L > u + 1e-3:
            rect(wmat, u, L, ya, yb2, col_w)
        y = yb2
    if ye > y + 1e-3:
        rect(wmat, 0, L, y, ye, col_w)
    # the cornice: 0.45 m high, 0.35 m out, its underside in shadow
    if st.cornice:
        o, hh = 0.35, 0.45
        u0, u1 = -o, L + o
        f0 = (x0 + ex * u0 + nx * o, z0 + ez * u0 + nz * o)
        f1 = (x0 + ex * u1 + nx * o, z0 + ez * u1 + nz * o)
        yc0, yc1 = ye - hh, ye
        front = quad_tris((f0[0], yc0, f0[1]), (f1[0], yc0, f1[1]), (f1[0], yc1, f1[1]), (f0[0], yc1, f0[1]))
        under = quad_tris(P(u0, yc0), P(u1, yc0), (f1[0], yc0, f1[1]), (f0[0], yc0, f0[1]))
        topf = quad_tris(P(u0, yc1), P(u1, yc1), (f1[0], yc1, f1[1]), (f0[0], yc1, f0[1]))
        uvl = [(u0, ye - 0.05), (u1, ye - 0.05), (u1, ye - 0.05), (u0, ye - 0.05), (u1, ye - 0.05), (u0, ye - 0.05)]
        uvm = [(u0, 0), (u1, 0), (u1, hh), (u0, 0), (u1, hh), (u0, hh)]
        acc.setdefault('trim', []).append((front, uvl, uvm, trim_col, want))
        acc.setdefault('trim', []).append((under, uvl, uvm, tuple(c * 0.45 for c in trim_col[:3]) + (1.0,), (0, -1, 0)))
        acc.setdefault('trim', []).append((topf, uvl, uvm, trim_col, (0, 1, 0)))
        ck.occl.append(np.array(front + under + topf, np.float32))
    for mat, items in acc.items():
        for V, lmuv, uv0, col, nrm in items:
            V2, fl = orient_tris(V, nrm)
            lmuv = [(max(0.0, min(L, uu)), max(yb, min(ye, yy))) for uu, yy in lmuv]
            LL = perm(np.array([LLof(*q) for q in lmuv]), fl)
            UV0 = perm(np.array(uv0, np.float64) if mat == 'glass' else np.array([(q[0], q[1]) for q in uv0]), fl)
            ck.add(mat, V2, UV0, ch, LL, col)


def roof_mesh(poly, ye, rise, shape):
    """The roof as triangles (list of 3 (x, y, z)), reusing the far layer's shapes."""
    m = B.Mesh()
    B.house(m, poly, ye - 0.01, ye, rise, shape, np.zeros(3), np.ones(3), 1e9, 1e9, False)
    P = np.array(m.P).reshape(-1, 3, 3)
    A = np.array(m.A).reshape(-1, 3, 3)[:, 0, 0]
    return P[A > 0.5].reshape(-1, 3)    # the roof triangles carry albedo 1, the (degenerate) walls 0


def roof_uv(V):
    """Standing seams down the slope: u along the contour, v down the slope, per triangle."""
    T = V.reshape(-1, 3, 3)
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    g = np.stack([n[:, 0], np.zeros(len(n)), n[:, 2]], 1)
    gl = np.linalg.norm(g, axis=1, keepdims=True)
    flat = gl[:, 0] < 0.05
    g = np.where(flat[:, None], np.array([[1.0, 0, 0]]), g / np.maximum(gl, 1e-9))
    c = np.stack([-g[:, 2], np.zeros(len(g)), g[:, 0]], 1)
    u = (T * c[:, None, :]).sum(2)
    # the slope's length, not its plan: v along the steepest descent in 3D
    cosv = np.abs(n[:, 1])[:, None]
    v = (T * g[:, None, :]).sum(2) / np.maximum(cosv, 0.2)
    return np.stack([u, v], 2).reshape(-1, 2)


def church_parts(poly, ye_full, rng):
    """A church tagged as one block of its full height: nave (16 m to the eaves, gabled) and a tower at its west end
    rising to the full height with a spire. Out: [(poly, eave, rise, shape)]."""
    mrr = poly.minimum_rotated_rectangle
    cs = list(mrr.exterior.coords)[:4]
    e1 = np.subtract(cs[1], cs[0])
    e2 = np.subtract(cs[2], cs[1])
    ax = e1 if np.linalg.norm(e1) >= np.linalg.norm(e2) else e2
    ax = ax / np.linalg.norm(ax)
    if ax[0] > 0:
        ax = -ax          # towards the west
    c = np.array(poly.centroid.coords[0])
    pts = np.array(poly.exterior.coords)
    s = (pts - c) @ ax
    tw = min(13.0, max(7.0, 0.4 * float(np.ptp((pts - c) @ np.array([-ax[1], ax[0]])))))
    tip = c + ax * s.max()
    tc = tip - ax * tw / 2
    side = np.array([-ax[1], ax[0]])
    tower = Polygon([tc + ax * tw / 2 + side * tw / 2, tc + ax * tw / 2 - side * tw / 2, tc - ax * tw / 2 - side * tw / 2, tc - ax * tw / 2 + side * tw / 2]).intersection(poly.buffer(0.5))
    nave = poly.difference(tower.buffer(0.05))
    out = []
    if not nave.is_empty:
        for g in B.parts_of(nave):
            out.append((g, 16.0, 7.0, 'gabled'))
    th = max(ye_full * 0.42, 24.0)
    if not tower.is_empty:
        for g in B.parts_of(tower):
            out.append((g, th, ye_full - th, 'pyramidal'))
    return out


# ------------------------------------------------------------------ trees and lamps
def icosphere(n=1):
    """A unit icosphere subdivided n times: vertices (V, 3), faces (F, 3) wound outward."""
    t = (1 + 5 ** 0.5) / 2
    V = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t),
         (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    F = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6),
         (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7),
         (9, 8, 1)]
    V = [np.array(v, float) / np.linalg.norm(v) for v in V]
    for _ in range(n):
        mid = {}

        def m(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid:
                v = V[a] + V[b]
                V.append(v / np.linalg.norm(v))
                mid[k] = len(V) - 1
            return mid[k]
        F = [f for a, b, c in F for f in ((a, m(a, b), m(c, a)), (b, m(b, c), m(a, b)), (c, m(c, a), m(b, c)), (m(a, b), m(b, c), m(c, a)))]
    V = np.array(V)
    F = np.array(F)
    T = V[F]
    flip = (np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) * T.mean(1)).sum(1) < 0
    F[flip] = F[flip][:, [0, 2, 1]]
    return V, F


ICO = icosphere(1)
TREE_COLS = [(0.20, 0.27, 0.14), (0.24, 0.30, 0.15), (0.17, 0.23, 0.13), (0.22, 0.26, 0.12)]   # as the far layer's
TRUNK_COL = (0.26, 0.21, 0.16)


def trees(land, near_land, house_u, dem, ck_at):
    """OSM's single trees and tree rows, and crowns scattered in the woods (one per 60 m2) and parks and lawns (one per
    170 m2) as the far layer does, in the near land: a lumpy crown (an icosphere, 80 triangles) on a trunk. Out: per
    chunk key {P, F, A (linear albedo per vertex), C (the crown's centre per vertex)}."""
    rng = random.Random(7)
    rn = np.random.default_rng(7)
    near_p = prep(near_land)
    blocked = prep(house_u.buffer(2.0)) if not house_u.is_empty else None
    pts = []
    woods, parks = [], []
    for e in land:
        t = e.get('tags', {})
        if e['type'] == 'node' and t.get('natural') == 'tree':
            x, z = B.to_game(np.array([e['lon']]), np.array([e['lat']]))
            pts.append((float(x[0]), float(z[0]), 1.0))
        elif t.get('natural') == 'tree_row' and e.get('geometry'):
            x, z = B.to_game(np.array([q['lon'] for q in e['geometry']]), np.array([q['lat'] for q in e['geometry']]))
            ln = LineString(np.c_[x, z])
            for d in np.arange(3.0, ln.length, 7.0):
                p = ln.interpolate(d)
                pts.append((p.x, p.y, 0.9))
        elif t.get('landuse') == 'forest' or t.get('natural') == 'wood':
            g = B.any_poly(e)
            if g is not None:
                woods.append(g)
        elif t.get('leisure') == 'park' or t.get('landuse') == 'grass' or t.get('natural') in ('scrub', 'grassland'):
            g = B.any_poly(e)
            if g is not None:
                parks.append(g)
    for gs, per, sc in ((woods, 60, 1.35), (parks, 170, 1.1)):
        if not gs:
            continue
        gu = unary_union(gs).intersection(near_land)
        if gu.is_empty:
            continue
        minx, minz, maxx, maxz = gu.bounds
        n = int((maxx - minx) * (maxz - minz) / per)
        xs, zs = rn.uniform(minx, maxx, n), rn.uniform(minz, maxz, n)
        ok = shapely.contains_xy(gu, xs, zs)
        pts += [(float(x), float(z), sc) for x, z in zip(xs[ok], zs[ok])]
    V0, F0 = ICO
    out = {}
    for x, z, s in pts:
        if not near_p.contains(Point(x, z)) or (blocked is not None and blocked.contains(Point(x, z))):
            continue
        y = float(dem.at(np.array([x]), np.array([z]))[0])
        r = rng.uniform(2.6, 4.0) * s
        hgt = rng.uniform(9, 14) * s
        cy = y + hgt * 0.6
        ry = hgt * 0.4
        # lumps: the radius varies smoothly over the sphere, per tree
        ph = [rng.uniform(0, 6.3) for _ in range(3)]
        lump = 1 + 0.12 * np.sin(V0[:, 0] * 3.1 + ph[0]) * np.sin(V0[:, 1] * 2.7 + ph[1]) + 0.08 * np.sin(V0[:, 2] * 4.3 + ph[2])
        lump *= np.array([rng.uniform(0.9, 1.1) for _ in range(len(V0))])
        P = np.c_[x + V0[:, 0] * r * lump, cy + V0[:, 1] * ry * lump, z + V0[:, 2] * r * lump]
        P[:, 1] = np.maximum(P[:, 1], y + hgt * 0.22)   # (the crown's underside flattened a little)
        c = TREE_COLS[rng.randrange(len(TREE_COLS))]
        A = np.tile(lin(c), (len(P), 1)) * np.array([rng.uniform(0.85, 1.15) for _ in range(len(P))])[:, None]
        # the trunk: five sides from the ground into the crown
        k = 5
        a = np.linspace(0, 2 * math.pi, k, endpoint=False)
        tr = 0.12 + 0.04 * hgt / 10
        TB = np.c_[x + np.cos(a) * tr, np.full(k, y - 0.3), z + np.sin(a) * tr]
        TT = np.c_[x + np.cos(a) * tr * 0.7, np.full(k, cy - ry * 0.3), z + np.sin(a) * tr * 0.7]
        ck = ck_at(x, z)
        o = out.setdefault(ck.key, dict(P=[], F=[], A=[], C=[]))
        b0 = len(o['P'])
        o['P'] += P.tolist()
        o['F'] += (F0 + b0).tolist()
        o['A'] += A.tolist()
        o['C'] += [(x, cy, z)] * len(P)
        b1 = len(o['P'])
        o['P'] += TB.tolist() + TT.tolist()
        o['A'] += [lin(TRUNK_COL)] * (2 * k)
        o['C'] += [(x, cy, z)] * (2 * k)
        for i in range(k):
            j = (i + 1) % k
            o['F'] += [[b1 + i, b1 + k + j, b1 + j], [b1 + i, b1 + k + i, b1 + k + j]]
    return out


def crown_uv(TP, TF, C):
    """The leaves' grain in metres: per triangle along its horizontal tangent and up (no seam to hide in noise)."""
    T = TP[TF]
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    t = np.stack([-n[:, 2], np.zeros(len(n)), n[:, 0]], 1)
    tl = np.linalg.norm(t, axis=1, keepdims=True)
    t = np.where(tl > 1e-6, t / np.maximum(tl, 1e-9), np.array([[1.0, 0, 0]]))
    u = (T * t[:, None, :]).sum(2)
    v = T[:, :, 1]
    return np.stack([u, v], 2).reshape(-1, 2).astype(np.float32)


def street_lamps(near_land, house_u, dem):
    """Where the evening's lamps stand on the near shores: OSM's street lamps, and along the streets and paths every
    30 m where OSM has none within 14 m (Stockholm lights its streets and quays about that densely; general
    knowledge, no source). Not on bridges (their decks are not the ground) or in tunnels. Out: [[x, y, z]], y the
    lamp's head 5 m over the ground."""
    els = json.load(open(os.path.join(SRC, 'osm_lamps.json')))['elements']
    near_p = prep(near_land)
    blocked = prep(house_u.buffer(0.5)) if not house_u.is_empty else None
    grid = {}
    out = []

    def free(x, z, r):
        i, j = int(x // r), int(z // r)
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for (px, pz) in grid.get((i + a, j + b), ()):
                    if (px - x) ** 2 + (pz - z) ** 2 < r * r:
                        return False
        return True

    def put(x, z):
        p = Point(x, z)
        if not near_p.contains(p) or (blocked is not None and blocked.contains(p)):
            return
        grid.setdefault((int(x // 14), int(z // 14)), []).append((x, z))
        out.append((x, z))
    for e in els:
        if e['type'] == 'node':
            x, z = B.to_game(np.array([e['lon']]), np.array([e['lat']]))
            put(float(x[0]), float(z[0]))
    for e in els:
        t = e.get('tags', {})
        if e['type'] != 'way' or not e.get('geometry') or t.get('bridge') or t.get('tunnel') or t.get('covered') == 'yes':
            continue
        if (B.fnum(t.get('layer')) or 0) != 0 or t.get('indoor') == 'yes':
            continue
        x, z = B.to_game(np.array([q['lon'] for q in e['geometry']]), np.array([q['lat'] for q in e['geometry']]))
        ln = LineString(np.c_[x, z])
        for d in np.arange(12.0, ln.length, 30.0):
            p = ln.interpolate(d)
            if free(p.x, p.y, 14.0):
                put(p.x, p.y)
    if not out:
        return []
    P = np.array(out)
    y = dem.at(P[:, 0], P[:, 1]) + 5.0
    return [[round(float(a), 1), round(float(c), 1), round(float(b), 1)] for (a, b), c in zip(P, y)]


# ------------------------------------------------------------------ main: geometry
def stage_geom():
    t0 = time.time()
    lap = lambda s: log(f'{time.time() - t0:5.1f} s', s)
    os.makedirs(WORK, exist_ok=True)
    roofmetal_detail()
    rock_detail()
    leaf_detail()
    tex_means()
    man = json.load(open(os.path.join(CITY, 'manifest.json')))
    ref = json.load(open(os.path.join(CITY, 'terrain.json')))['ref_m']
    city = json.load(open(os.path.join(CITY, 'city.json')))
    walk = Polygon(city['walkable'][0])
    land = json.load(open(os.path.join(SRC, 'osm_land.json')))['elements']
    stad = next(e for e in land if e['type'] == 'relation' and e['id'] == B.STADSHOLMEN)
    stad_poly = B.rel_poly(stad).union(walk).buffer(0.5)
    frame = osm_frame()
    water = shore.water_polygon(land, B.to_game, frame, B.any_poly)
    zone = near_zone(stad_poly, land, water, frame)
    shapely.prepare(water)
    near_land = zone.difference(water).buffer(0)
    lap(f'zonen {zone.area / 1e6:.2f} km2, land i den {near_land.area / 1e6:.2f} km2')
    dem = NearDEM(zone.buffer(40).bounds, ref)
    b = city['bounds']
    cx, cz = (b['min'][0] + b['max'][0]) / 2, (b['min'][1] + b['max'][1]) / 2
    chunks = {}
    inner_poly = stad_poly.buffer(NEAR)

    def ck_at(x, z):
        k = (int(math.floor((x - cx) / CHUNK)), int(math.floor((z - cz) / CHUNK)))
        if k not in chunks:
            chunks[k] = Chunk(k)
            chunks[k].occl = []
            # beyond NEAR m of Stadsholmen the shores are seen from 150 m and more: half the lightmap's density
            x0c, z0c = cx + k[0] * CHUNK, cz + k[1] * CHUNK
            if not inner_poly.intersects(box(x0c, z0c, x0c + CHUNK, z0c + CHUNK)):
                chunks[k].f = 0.5
        return chunks[k]

    # ---- houses (beyond NEAR m of Stadsholmen without the windows' reveals)
    inner_z = prep(stad_poly.buffer(NEAR))
    blds = json.load(open(os.path.join(SRC, 'osm_buildings.json')))['elements']
    hc = json.load(open(os.path.join(ROOT, 'src_assets', 'utseende', 'house_colours.json')))['houses']
    pal_f = [B.hex2rgb(v['facade']) for v in hc.values()]
    items, skip_ids, occl_stad = [], set(), []
    for el in blds:
        t = el.get('tags', {})
        if (t.get('building') in B.SKIP_TYPES and 'building:part' not in t) or t.get('building:part') in ('no',):
            continue
        if t.get('location') == 'underground' or (B.fnum(t.get('layer')) or 0) < 0:
            continue
        g = B.any_poly(el)
        if g is None or g.area < 4:
            continue
        rp = g.representative_point()
        if stad_poly.contains(rp):
            if stad_poly.boundary.distance(rp) < 120:
                occl_stad.append((el, g))
            continue
        if not zone.contains(rp):
            continue
        items.append((el, g, 'building:part' in t))
    parts = [g for el, g, isp in items if isp]
    ptree = shapely.STRtree([p.representative_point() for p in parts]) if parts else None
    houses = []
    park = GL.park_polygon()
    npark, ride_gs = 0, []
    for el, g, isp in items:
        skip_ids.add(el['id'])
        if el['id'] in GL.RIDE_IDS:
            # Gröna Lund's rides, mapped as houses with a height: build_gronalund.py builds them (the far layer leaves
            # them out too). Their footprints still keep trees and lamps away, as before: the trees draw from one
            # random stream, and a tree more here would change every tree after it on all the shores.
            ride_gs.append(g)
            continue
        if not isp and ptree is not None and len(ptree.query(g, predicate='contains')):
            continue
        if park.contains(g.representative_point()):
            el = dict(el, tags=GL.park_tags(el['id'], el['tags'], g.area))   # the park's own houses: low, in its colours
            npark += 1
        houses.append((el, g))
    lap(f'Gröna Lund: {npark} hus i parken, {len(GL.RIDE_IDS)} attraktioner lämnade till build_gronalund.py')
    lap(f'{len(houses)} hus och delar nära')
    nwin = 0
    for el, g in houses:
        t = el['tags']
        rng = random.Random(el['id'] * 7 + 3)
        xs = np.array(g.exterior.coords if g.geom_type == 'Polygon' else [c for p in g.geoms for c in p.exterior.coords])
        gr = float(dem.at(xs[:, 0], xs[:, 1]).min())
        yb, ye, rise, shape, lifted = B.heights(el['id'], t, gr)
        c = g.centroid
        ck = ck_at(c.x, c.y)
        btype = t.get('building') or ''
        pieces = [(p, ye, rise, shape) for p in B.parts_of(g)]
        if btype in ('church', 'cathedral') and ye + rise - yb > 40 and 'building:part' not in t:
            pieces = [(p, yb + e, r, s) for gg in B.parts_of(g) for p, e, r, s in church_parts(gg, ye + rise - yb, rng)]
        for p, ye_, rise_, shape_ in pieces:
            st = Style(el, t, rng, pal_f, yb, ye_)
            st.flat = not inner_z.contains(c)
            p = orient(p, 1.0)
            alb_wall = st.fac * np.asarray(TEX_MEAN['metal' if st.metal else st.wall])
            for ring in [list(p.exterior.coords)[:-1]] + [list(r.coords)[:-1] for r in p.interiors]:
                for (x0, z0), (x1, z1) in zip(ring, ring[1:] + ring[:1]):
                    L = math.hypot(x1 - x0, z1 - z0)
                    if L < 0.05:
                        continue
                    nx, nz = (z1 - z0) / L, -(x1 - x0) / L
                    mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
                    if p.contains(Point(mx + nx * 0.3, mz + nz * 0.3)):
                        nx, nz = -nx, -nz
                    wall_edge(ck, st, x0, z0, x1, z1, (nx, nz), yb, ye_, alb_wall)
                    nwin += 0
            # the roof
            low = st.levels <= 3
            rmat, rcol = roof_style(t, shape_, rng, low)
            if st.metal:
                rmat, rcol = 'metal', (0.20, 0.19, 0.18)
            if st.church and shape_ == 'pyramidal' and t.get('name') == 'Riddarholmskyrkan':
                rmat, rcol = 'metal', (0.10, 0.10, 0.11)    # the cast-iron openwork spire
            V = roof_mesh(p, ye_, rise_, shape_)
            if len(V):
                x0_, z0_, x1_, z1_ = p.bounds
                ch = ck.chart(x1_ - x0_, z1_ - z0_, DENS['roof'])
                d = ck.charts[ch][2]
                LL = np.stack([PAD + (V[:, 0] - x0_) * d, PAD + (V[:, 2] - z0_) * d], 1)
                V2, fl = orient_tris(V, (0, 1, 0))
                LL = perm(LL, fl)
                UV = roof_uv(V2)
                col = lin(rcol)
                ck.add(rmat, V2, UV, ch, LL, col + (1.0,))
                ck.proxy(V2, ch, LL, np.asarray(col) * TEX_MEAN[rmat])
            if lifted:
                Vb = []
                for tri in B.poly_tris(p):
                    Vb += [(x, yb, z) for x, z in tri]
                if Vb:
                    V2, fl = orient_tris(Vb, (0, -1, 0))
                    ck.add(st.wall, V2, V2[:, [0, 2]], 0, np.zeros((len(V2), 2)), tuple(c * 0.3 for c in st.fac) + (1.0,))
    lap('husen byggda')

    # ---- bridges
    br = json.load(open(os.path.join(SRC, 'osm_bridges.json')))['elements']
    ways = shore.bridge_ways(br, B.to_game, B.fnum)
    far = B.DEM(os.path.join(SRC, 'dem.npz'), ref)
    nb_ = (dem.x0 + 2, dem.z0 + 2, dem.x0 + dem.h.shape[1] - 3, dem.z0 + dem.h.shape[0] - 3)

    def ground(x, z):
        x, z = np.asarray(x, float), np.asarray(z, float)
        inside = (x > nb_[0]) & (z > nb_[1]) & (x < nb_[2]) & (z < nb_[3])
        return np.where(inside, dem.top(x, z), far.at(x, z))
    decks = shore.Decks(ways, ground, water)
    near_bridges = set()
    groups = {}
    for w in ways:
        if not w['line'].intersects(zone.buffer(20)):
            continue
        dk = w['line'].buffer(w['width'] / 2, cap_style=2, join_style=2).difference(stad_poly)
        if dk.is_empty or dk.area < 4:
            continue
        near_bridges.add(w['id'])
        key = (w['name'] or f"#{w['id']}", 'rail' if w['rw'] else 'road', w['layer'])
        groups.setdefault(key, []).append(w)
    nb = 0
    for key, ws in groups.items():
        name = key[0]
        ws = sorted(ws, key=lambda w: -w['width'])
        polys = [w['line'].buffer(w['width'] / 2 + (3.0 if name == 'Slussbron' else 0.0), cap_style=2, join_style=2) for w in ws]
        deck = unary_union(polys)
        if name == 'Slussbron':
            deck = deck.buffer(6, join_style=2).buffer(-6, join_style=2)   # Guldbron is one 45 m deck
        deck = deck.difference(stad_poly)
        outline = deck.boundary
        lines = [w['line'] for w in ws]

        def ydeck_of(ids):
            def f(x, z):
                out = np.empty(len(x))
                for k, (xx, zz) in enumerate(zip(x, z)):
                    p = Point(xx, zz)
                    i = ids[int(np.argmin([lines[j].distance(p) for j in ids]))]
                    out[k] = decks.y(ws[i]['id'], [xx], [zz])[0]
                return out
            return f
        # one deck per way, each at its own way's height and cut by the wider ones before it (the carriageways of
        # one name can lie at different heights: one deck for all of them gave a sawtooth along its edge);
        # Guldbron is one deck
        if name == 'Slussbron':
            pieces = [(g, ydeck_of(list(range(len(ws))))) for g in B.parts_of(deck)]
        else:
            pieces, done = [], Polygon()
            for i, pg in enumerate(polys):
                own = pg.difference(stad_poly).difference(done)
                done = done.union(pg)
                pieces += [(g, ydeck_of([i])) for g in B.parts_of(own) if g.area > 1.0]
        side_mat = 'gold' if name == 'Slussbron' else ('stone' if name in ('Norrbro', 'Riddarholmsbron', 'Strömbron', 'Stallbron', 'Vasabron', 'Slottsbacken') else 'stone')
        side_col = lin((0.74, 0.53, 0.20)) if name == 'Slussbron' else (lin((0.60, 0.58, 0.55)) if side_mat == 'stone' else lin((0.55, 0.54, 0.52)))
        top_mat = 'paving' if name == 'Slussbron' or not key[1] == 'road' or all(w['hw'] in ('footway', 'cycleway', 'pedestrian', 'path', 'steps') for w in ws) else 'asphalt'
        if key[1] == 'rail':
            top_mat = 'stone'
        ldir = np.subtract(lines[0].coords[-1], lines[0].coords[0])
        ldir = ldir / max(np.linalg.norm(ldir), 1e-6)
        for g, ydeck in pieces:
            c = g.centroid
            ck = ck_at(c.x, c.y)
            tris = B.poly_tris(g)
            if not tris:
                continue
            xy = np.array([q for tr in tris for q in tr])
            ys = ydeck(xy[:, 0], xy[:, 1]) + 0.05
            V = np.stack([xy[:, 0], ys, xy[:, 1]], 1)
            x0_, z0_, x1_, z1_ = g.bounds
            ch = ck.chart(x1_ - x0_, z1_ - z0_, DENS['deck'])
            d = ck.charts[ch][2]
            LL = np.stack([PAD + (V[:, 0] - x0_) * d, PAD + (V[:, 2] - z0_) * d], 1)
            V2, fl = orient_tris(V, (0, 1, 0))
            LL = perm(LL, fl)
            ck.add(top_mat, V2, V2[:, [0, 2]], ch, LL, (1, 1, 1, 1) if top_mat != 'stone' else lin((0.5, 0.48, 0.45)) + (1.0,))
            ck.proxy(V2, ch, LL, TEX_MEAN[top_mat])
            # the underside: the deck's own chart, darkened (it is never baked)
            Vu = V2.copy()
            Vu[:, 1] -= 1.25
            Vu, flu = orient_tris(Vu, (0, -1, 0))
            ck.add(side_mat if name == 'Slussbron' else 'stone', Vu, Vu[:, [0, 2]], ch, perm(LL, flu), tuple(c * 0.22 for c in side_col) + (1.0,))
            # the sides: fascia 1.2 m down, a parapet 1.1 m up along the bridge
            for ring in [list(g.exterior.coords)] + [list(r.coords) for r in g.interiors]:
                for (x0, z0), (x1, z1) in zip(ring, ring[1:]):
                    L = math.hypot(x1 - x0, z1 - z0)
                    if L < 0.1 or stad_poly.buffer(0.3).contains(Point((x0 + x1) / 2, (z0 + z1) / 2)):
                        continue
                    if outline.distance(Point((x0 + x1) / 2, (z0 + z1) / 2)) > 0.3:
                        continue   # a seam between two of the name's decks
                    nx, nz = (z1 - z0) / L, -(x1 - x0) / L
                    if g.contains(Point((x0 + x1) / 2 + nx * 0.3, (z0 + z1) / 2 + nz * 0.3)):
                        nx, nz = -nx, -nz
                    along = abs((x1 - x0) * ldir[0] + (z1 - z0) * ldir[1]) / L > 0.6
                    y0, y1 = ydeck(np.array([x0, x1]), np.array([z0, z1]))
                    top = 1.1 if along else 0.05
                    ch = ck.chart(L, 1.25 + top, DENS['side'])
                    d = ck.charts[ch][2]
                    A_, B_ = (x0, y0 - 1.2, z0), (x1, y1 - 1.2, z1)
                    C_, D_ = (x1, y1 + top, z1), (x0, y0 + top, z0)
                    V = quad_tris(A_, B_, C_, D_)
                    LLs = [(PAD, PAD), (PAD + L * d, PAD), (PAD + L * d, PAD + (1.25 + top) * d), (PAD, PAD), (PAD + L * d, PAD + (1.25 + top) * d), (PAD, PAD + (1.25 + top) * d)]
                    UVs = [(0, 0), (L, 0), (L, 1.25 + top), (0, 0), (L, 1.25 + top), (0, 1.25 + top)]
                    Vo, fl = orient_tris(V, (nx, 0, nz))
                    ck.add(side_mat, Vo, perm(np.array(UVs), fl), ch, perm(np.array(LLs), fl), side_col + (1.0,))
                    ck.proxy(Vo, ch, perm(np.array(LLs), fl), np.asarray(side_col) * TEX_MEAN[side_mat])
                    if along:   # the parapet's inner face
                        Vi, fl = orient_tris(quad_tris((x0, y0, z0), (x1, y1, z1), C_, D_), (-nx, 0, -nz))
                        LLi = [(PAD, PAD + 1.2 * d), (PAD + L * d, PAD + 1.2 * d), (PAD + L * d, PAD + (1.25 + top) * d), (PAD, PAD + 1.2 * d), (PAD + L * d, PAD + (1.25 + top) * d), (PAD, PAD + (1.25 + top) * d)]
                        ck.add(side_mat, Vi, perm(np.array(UVs), fl), ch, perm(np.array(LLi), fl), tuple(c * 0.85 for c in side_col) + (1.0,))
            nb += 1
    lap(f'{nb} brodäck, {len(near_bridges)} brovägar')

    # ---- ground and quays
    house_u = unary_union([g for _, g in houses]) if houses else Polygon()
    shapely.prepare(house_u)
    hp = prep(house_u.buffer(-0.5)) if houses else None
    parks = []
    for e in land:
        t = e.get('tags', {})
        if t.get('leisure') == 'park' or t.get('landuse') in ('grass', 'forest') or t.get('natural') in ('wood', 'scrub', 'grassland'):
            g = B.any_poly(e)
            if g is not None:
                parks.append(g)
    park_u = unary_union(parks) if parks else Polygon()
    shapely.prepare(park_u)
    near_p = prep(near_land)
    # the grid: 3 m round Stadsholmen (seen from its quays at 20 to 100 m), 6 m on the shores further out; a whole
    # cell is split along the diagonal whose ends lie closer in height (a slope across the grid otherwise shades as a
    # sawtooth), and into cells of 1 to 1.5 m where it is steep (retaining walls, the cliffs)
    inner = prep(stad_poly.buffer(NEAR))
    STEP = 6.0
    x0, z0, x1, z1 = near_land.bounds
    xs = np.arange(math.floor(x0 / STEP) * STEP, x1 + STEP, STEP)
    zs = np.arange(math.floor(z0 / STEP) * STEP, z1 + STEP, STEP)
    ng = 0
    gtris = {}
    rocks = {}

    def quad(tl, xi, zi, e):
        q = [(xi, zi), (xi + e, zi), (xi + e, zi + e), (xi, zi + e)]
        h4 = dem.at(np.array([p_[0] for p_ in q]), np.array([p_[1] for p_ in q]))
        if abs(h4[0] - h4[2]) <= abs(h4[1] - h4[3]):
            tl.extend([q[0], q[1], q[2], q[0], q[2], q[3]])
        else:
            tl.extend([q[0], q[1], q[3], q[1], q[2], q[3]])
        return h4

    for zi0 in zs:
        for xi0 in xs:
            big = box(xi0, zi0, xi0 + STEP, zi0 + STEP)
            if not near_p.intersects(big):
                continue
            st = 3.0 if inner.intersects(big) else STEP
            for zi in np.arange(zi0, zi0 + STEP - 1e-6, st):
                for xi in np.arange(xi0, xi0 + STEP - 1e-6, st):
                    cell = box(xi, zi, xi + st, zi + st)
                    if not near_p.intersects(cell):
                        continue
                    mx, mz = xi + st / 2, zi + st / 2
                    if hp is not None and hp.contains(cell):
                        continue
                    tl = gtris.setdefault(ck_at(mx, mz).key, [])
                    if near_p.contains(cell):
                        hc = dem.at(np.array([xi, xi + st, xi + st, xi]), np.array([zi, zi, zi + st, zi + st]))
                        sub = int(math.ceil(st / 1.5)) if np.ptp(hc) > 0.4 * st else 1
                        e = st / sub
                        for a_ in range(sub):
                            for b_ in range(sub):
                                quad(tl, xi + a_ * e, zi + b_ * e, e)
                                ng += 2
                        continue
                    for pg in B.parts_of(near_land.intersection(cell)):
                        if pg.area < 0.05:
                            continue
                        for tr in B.poly_tris(pg):
                            tl.extend(tr)
                            ng += 1
    lap(f'{ng} marktrianglar')
    for key, pts in gtris.items():
        ck = chunks[key]
        xy = np.array(pts, np.float64)
        wd = shapely.distance(water, shapely.points(xy)) if len(xy) else np.zeros(0)
        # toward the shore the ground rises to the quay's top (the model slopes into the water), blended over 6 m
        wq = np.clip(1 - (wd - 1.0) / 6.0, 0, 1)
        y = dem.at(xy[:, 0], xy[:, 1]) * (1 - wq) + dem.top(xy[:, 0], xy[:, 1]) * wq
        in_sl = shapely.contains_xy(shore.NearDEM.SLUSSEN, xy[:, 0], xy[:, 1])
        V = np.stack([xy[:, 0], y, xy[:, 1]], 1)
        V, fl = orient_tris(V, (0, 1, 0))
        T = V.reshape(-1, 3, 3)
        n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        mid = T.mean(1)
        steep = n[:, 1] < 0.8
        inpark = shapely.contains_xy(park_u, mid[:, 0], mid[:, 2])
        wdm = shapely.distance(water, shapely.points(mid[:, [0, 2]]))
        # steep: the cliffs are rock (Södermalm's along Stadsgården, Mariaberget, Kastellholmen's), a steep bit by a
        # house or at the water is a wall of dressed stone
        hd = shapely.distance(house_u, shapely.points(mid[:, [0, 2]])) if houses else np.full(len(mid), 99.0)
        cliff = steep & (hd > 3.0) & (wdm > 5.0)
        kind = np.where(cliff, 'rock', np.where(steep, 'stone', np.where(inpark, 'grass', np.where(wdm < 30, 'paving', 'asphalt'))))
        # Slussen: the terraces under and beside Guldbron are wooden decks (Mapillary 2026-04, bruno360)
        sl_mid = shapely.contains_xy(shore.NearDEM.SLUSSEN, mid[:, 0], mid[:, 2])
        kind = np.where(sl_mid & ~steep & (mid[:, 1] < 0.8), 'wood', kind)
        kind = np.where(sl_mid & cliff, 'stone', kind)
        gx0, gz0 = xs[0], zs[0]
        x0_, z0_ = V[:, 0].min(), V[:, 2].min()
        ch = ck.chart(V[:, 0].max() - x0_, V[:, 2].max() - z0_, DENS['ground'])
        d = ck.charts[ch][2]
        LL = np.stack([PAD + (V[:, 0] - x0_) * d, PAD + (V[:, 2] - z0_) * d], 1)
        # the granite's grey (general knowledge, no source: Stockholm's bedrock is grey gneiss and granite, darker
        # where water runs and lichen grows), varied per triangle over tens of metres
        gv = 0.85 + 0.3 * (0.5 + 0.5 * np.sin(mid[:, 0] * 0.043 + 1.3) * np.sin(mid[:, 2] * 0.037 + mid[:, 1] * 0.05))
        # dark streaks down the face where the water runs (a few metres wide, along the cliff)
        ua = mid[:, 0] + mid[:, 2]
        gv *= 0.78 + 0.32 * (0.5 + 0.5 * np.sin(ua * 0.55 + np.sin(ua * 0.13) * 2.0)) ** 2
        for k in ('stone', 'rock', 'grass', 'paving', 'asphalt', 'wood'):
            mt = kind == k
            m = np.repeat(mt, 3)
            if not m.any():
                continue
            col = lin((0.42, 0.40, 0.37)) if k == 'stone' else lin((0.62, 0.58, 0.52)) if k == 'wood' else lin((0.31, 0.29, 0.27)) if k == 'rock' else (1.0, 1.0, 1.0)
            C = np.broadcast_to(np.asarray(col + (1.0,)), (int(mt.sum()) * 3, 4)).copy()
            if k == 'rock':
                C[:, :3] *= np.repeat(gv[mt], 3)[:, None]
            uv = V[m][:, [0, 2]]
            if k in ('stone', 'rock'):   # the cliffs: the texture on the steep face
                uv = np.stack([V[m][:, 0] + V[m][:, 2], V[m][:, 1]], 1)
            if k == 'rock':
                # the cliffs are lit per vertex (a plan chart has no room for a face that stands up): shared vertices,
                # baked like the crowns
                rocks.setdefault(key, []).append((V[m], uv, C))
                continue
            ck.add(k, V[m], uv, ch, LL[m], C)
            ck.proxy(V[m], ch, LL[m], np.asarray(col) * TEX_MEAN[k])
    # quays: every shore edge of the near land drops to the water as a granite wall
    nq = 0
    QCOL = lin((0.50, 0.48, 0.45))
    for g in B.parts_of(near_land):
        for ring in [list(g.exterior.coords)] + [list(r.coords) for r in g.interiors]:
            for (x0, z0), (x1, z1) in zip(ring, ring[1:]):
                L = math.hypot(x1 - x0, z1 - z0)
                if L < 0.2:
                    continue
                nx, nz = (z1 - z0) / L, -(x1 - x0) / L
                mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
                if g.contains(Point(mx + nx * 0.3, mz + nz * 0.3)):
                    nx, nz = -nx, -nz
                if not water.contains(Point(mx + nx * 0.8, mz + nz * 0.8)):
                    continue
                y0, y1 = dem.top(np.array([x0, x1]), np.array([z0, z1]))
                yb_ = shore.WATER_Y - 0.6
                ck = ck_at(mx, mz)
                hq = max(y0, y1) - yb_
                ch = ck.chart(L, hq, DENS['quay'])
                d = ck.charts[ch][2]
                V = quad_tris((x0, yb_, z0), (x1, yb_, z1), (x1, y1, z1), (x0, y0, z0))
                LLs = np.array([(PAD, PAD), (PAD + L * d, PAD), (PAD + L * d, PAD + (y1 - yb_) * d), (PAD, PAD), (PAD + L * d, PAD + (y1 - yb_) * d), (PAD, PAD + (y0 - yb_) * d)])
                UVs = np.array([(0, yb_), (L, yb_), (L, y1), (0, yb_), (L, y1), (0, y0)])
                Vo, fl = orient_tris(V, (nx, 0, nz))
                ck.add('stone', Vo, perm(UVs, fl), ch, perm(LLs, fl), QCOL + (1.0,))
                ck.proxy(Vo, ch, perm(LLs, fl), np.asarray(QCOL) * TEX_MEAN['stone'])
                nq += 1
    lap(f'{nq} kajkanter')

    # ---- trees: crowns with their own light, baked per vertex (blender/backdrop_bake.py); the far layer leaves
    # out its own in the near land
    house_t = unary_union([house_u] + ride_gs) if ride_gs else house_u
    crowns = trees(land, near_land, house_t, dem, ck_at)
    lap(f'{sum(len(c["F"]) for c in crowns.values()) // 90} träd')
    # ---- the evening's street lamps
    lamps = street_lamps(near_land, house_t, dem)
    lap(f'{len(lamps)} gatlyktor')

    # ---- occluders: Stadsholmen's houses near the shore as blocks
    occ = []
    for el, g in occl_stad:
        xs_ = np.array(g.exterior.coords if g.geom_type == 'Polygon' else [c for p in g.geoms for c in p.exterior.coords])
        gr = float(dem.at(xs_[:, 0], xs_[:, 1]).min())
        yb, ye, rise, shape, lifted = B.heights(el['id'], el['tags'], gr)
        m = B.Mesh()
        for p in B.parts_of(g):
            B.house(m, p, yb, ye, rise, shape, np.ones(3) * 0.4, np.ones(3) * 0.1, 1e9, 1e9, False)
        if m.P:
            occ.append(np.array(m.P, np.float32).reshape(-1, 3))
    for c in chunks.values():
        occ += c.occl
    occ = np.concatenate(occ) if occ else np.zeros((0, 3), np.float32)

    # ---- pack the atlases and write
    bake = {}
    geom = {}
    info = {}
    for key, ck in sorted(chunks.items()):
        if not ck.prox['P']:
            continue
        name = f'n{key[0]}_{key[1]}'
        S, place = pack(ck.charts)
        org = np.array(place, np.float32)            # chart origins in px
        def uv(CH, LL):
            return (org[CH] + LL) / S
        PP = np.concatenate(ck.prox['P'])
        PU = uv(np.concatenate(ck.prox['CH']), np.concatenate(ck.prox['LL']))
        bake[name + '_P'] = PP
        bake[name + '_UV'] = PU
        bake[name + '_A'] = np.concatenate(ck.prox['A'])
        bake[name + '_S'] = np.array([S])
        ntri = 0
        for mat, r in ck.R.items():
            P_ = np.concatenate(r['P'])
            geom[f'{name}|{mat}|P'] = P_
            geom[f'{name}|{mat}|UV0'] = np.concatenate(r['UV0'])
            geom[f'{name}|{mat}|UV1'] = uv(np.concatenate(r['CH']), np.concatenate(r['LL']))
            geom[f'{name}|{mat}|C'] = np.concatenate(r['C'])
            ntri += len(P_) // 3
        rk = rocks.get(key)
        if rk:
            # the cliffs: vertices shared within 1 cm, the albedo and uv of the vertex's first triangle
            Vr = np.concatenate([a for a, _, _ in rk]).astype(np.float64)
            Ur = np.concatenate([b for _, b, _ in rk]).astype(np.float32)
            Cr = np.concatenate([c for _, _, c in rk]).astype(np.float32)
            q = np.round(Vr * 100).astype(np.int64)
            _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
            RP = Vr[first].astype(np.float32)
            RF = inv.reshape(-1, 3).astype(np.int32)
            bake[name + '_RP'], bake[name + '_RF'], bake[name + '_RA'] = RP, RF, Cr[first, :3]
            geom[f'{name}|rock|P'] = RP[RF.ravel()]
            geom[f'{name}|rock|UV0'] = Ur
            geom[f'{name}|rock|UV1'] = np.zeros((RF.size, 2), np.float32)
            geom[f'{name}|rock|C'] = Cr
            ntri += len(RF)
        cr = crowns.get(key)
        if cr is not None and len(cr['F']):
            # the crowns: shared vertices for the bake (smooth, lit per vertex), the game's triangles from them
            TP, TF, TA = np.array(cr['P'], np.float32), np.array(cr['F'], np.int32), np.array(cr['A'], np.float32)
            bake[name + '_TP'], bake[name + '_TF'], bake[name + '_TA'] = TP, TF, TA
            geom[f'{name}|leaves|P'] = TP[TF.ravel()]
            geom[f'{name}|leaves|UV0'] = crown_uv(TP, TF, cr['C'])
            geom[f'{name}|leaves|UV1'] = np.zeros((TF.size, 2), np.float32)
            geom[f'{name}|leaves|C'] = np.c_[TA[TF.ravel()], np.ones(TF.size, np.float32)]
            ntri += len(TF)
        info[name] = dict(size=S, charts=len(ck.charts), triangles=ntri, proxies=len(PP) // 3)
        log(name, info[name])
    bake['occluders'] = occ
    bake['chunks'] = np.array(sorted(info))
    np.savez_compressed(os.path.join(WORK, 'bake.npz'), **bake)
    np.savez_compressed(os.path.join(WORK, 'geom.npz'), **geom)
    json.dump(dict(houses=sorted(skip_ids), bridges=sorted(near_bridges), land=shapely.to_geojson(near_land.buffer(0.5)),
                   zone=shapely.to_geojson(zone), chunks=info, built=time.strftime('%Y-%m-%d %H:%M'),
                   decks=decks.report(), lamps=lamps),
              open(os.path.join(WORK, 'near_ids.json'), 'w'))
    lap(f'klart: {sum(v["triangles"] for v in info.values())} trianglar i {len(info)} delar')


def near_zone(stad_poly, land, water, frame):
    """What the near layer builds: NEAR m round Stadsholmen, Skeppsholmen and Kastellholmen with ISLE_R m round them,
    and the shores seen from the ferry's route (SHORES). Less Stadsholmen itself."""
    sea = max(B.parts_of(water), key=lambda g: g.area)     # Saltsjön and Riddarfjärden, not the ponds
    parts = [stad_poly.buffer(NEAR)]
    parts += [B.any_poly(e).buffer(0).buffer(ISLE_R) for e in land if e['type'] == 'way' and e['id'] in ISLES]
    parts += [sea.buffer(r).intersection(box(*b)) for b, r in SHORES]
    return unary_union(parts).intersection(frame.buffer(-20)).difference(stad_poly)


def osm_frame():
    x0, z0 = B.to_game(np.array([18.040]), np.array([59.339]))
    x1, z1 = B.to_game(np.array([18.102]), np.array([59.311]))
    return box(float(x0[0]) + 30, float(z0[0]) + 30, float(x1[0]) - 30, float(z1[0]) - 30)


def pack(charts):
    """Shelf packing, tallest first, into the smallest square (a multiple of 128 px) that holds them; charts are
    scaled down together when even ATLAS_MAX is too small. Out: size and each chart's origin (x, y) in px."""
    area = sum(w * h for w, h, _ in charts)
    S = max(256, int(math.ceil(math.sqrt(area * 1.15) / 128)) * 128)
    order = sorted(range(len(charts)), key=lambda i: -charts[i][1])
    while True:
        if S > ATLAS_MAX:
            f = 0.9
            for c in charts:
                c[0] = max(2 * PAD + 2, int(math.ceil((c[0] - 2 * PAD - 1) * f)) + 2 * PAD + 1)
                c[1] = max(2 * PAD + 2, int(math.ceil((c[1] - 2 * PAD - 1) * f)) + 2 * PAD + 1)
                c[2] *= f
            log('atlasen krymps', round(charts[0][2], 2))
            S = ATLAS_MAX
            # the geometry's chart px were made at the old density: they are rescaled in the caller via c[2]
            raise RuntimeError('atlas too large: lower DENS')
        place = [None] * len(charts)
        x = y = rowh = 0
        ok = True
        for i in order:
            w, h, _ = charts[i]
            if w > S:
                ok = False
                break
            if x + w > S:
                x, y, rowh = 0, y + rowh, 0
            if y + h > S:
                ok = False
                break
            place[i] = (x, y)
            x += w
            rowh = max(rowh, h)
        if ok:
            return S, place
        S += 128


# ------------------------------------------------------------------ main: pack (after the bake)
def srgb(a):
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(np.maximum(a, 0), 1 / 2.4) - 0.055)


def encode_lightmap(a, out):
    """float irradiance (rows bottom-up, Blender; six channels: sun and sky, then the sky alone) -> 8-bit sRGB WebP of
    L / scale (as tools/slice/build_city_tiles.py), the sky's share of it in alpha (linear; 1 where nothing is)."""
    a = np.nan_to_num(a.astype(np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    a = np.flipud(np.maximum(a, 0.0))
    full = a[..., :3]
    mx = full.max(axis=2)
    used = mx > 0
    scale = max(float(np.percentile(mx[used], 99.9)) if used.any() else 1.0, 1e-3)
    v = srgb(np.clip(full / scale, 0, 1))
    if a.shape[2] >= 6:
        sky = np.clip(a[..., 3:6].sum(2) / np.maximum(full.sum(2), 1e-6), 0, 1)
        sky = np.where(full.sum(2) > 1e-5, sky, 1.0)
    else:
        sky = np.ones(mx.shape)
    rgba = np.concatenate([v, sky[..., None]], 2)
    im = Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), 'RGBA')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    im.save(out, 'WEBP', quality=88, method=6, alpha_quality=25)   # the sky's share is smooth: a coarse alpha holds it
    return dict(scale=round(scale, 5), size=list(im.size), bytes=os.path.getsize(out),
                sky=round(float(np.median(sky[used])), 3) if used.any() else 1.0)


def detail_atlas(out):
    """The near layer's textures in one image (ATLAS_COLS cells across, ATLAS_CELL px each): each texture shrunk to
    the cell's inside and wrapped round it by ATLAS_PADF of the cell on every side, so the game can sample a cell with
    its own mip level and no neighbour bleeding in. Out: {texture path: cell index}, the image's size."""
    texs = []
    for k, m in MATS.items():
        if m['tex'] and m['tex'] not in texs:
            texs.append(m['tex'])
    rows = int(math.ceil(len(texs) / ATLAS_COLS))
    C = ATLAS_CELL
    pad = int(round(C * ATLAS_PADF))
    inner = C - 2 * pad
    img = Image.new('RGB', (ATLAS_COLS * C, rows * C))
    cells = {}
    for i, t in enumerate(texs):
        a = np.asarray(Image.open(os.path.join(ROOT, 'web', 'public', 'assets', t)).convert('RGB').resize((inner, inner), Image.LANCZOS))
        a = np.pad(a, ((pad, pad), (pad, pad), (0, 0)), mode='wrap')
        img.paste(Image.fromarray(a), ((i % ATLAS_COLS) * C, (i // ATLAS_COLS) * C))
        cells[t] = i
    os.makedirs(os.path.dirname(out), exist_ok=True)
    img.save(out, 'WEBP', quality=90, method=6)
    return cells, list(img.size)


def write_glb(path, nodes):
    """nodes: [(name, [(material, P, UV0, UV1, C)])]; one glTF material per name (the game makes its own)."""
    import struct
    bufs, views, accs, meshes, gnodes, mats = [], [], [], [], [], []
    mat_ix = {}
    off = 0
    for name, prims in nodes:
        gp = []
        for mat, P, UV0, UV1, C in prims:
            if mat not in mat_ix:
                mat_ix[mat] = len(mats)
                mats.append(dict(name=mat, pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=0, roughnessFactor=1), doubleSided=True))
            ids = []
            for arr, typ in ((P, 'VEC3'), (UV0, 'VEC2'), (UV1, 'VEC2'), (C, 'VEC4')):
                b = np.ascontiguousarray(arr, np.float32).tobytes()
                bufs.append(b)
                views.append(dict(buffer=0, byteOffset=off, byteLength=len(b)))
                acc = dict(bufferView=len(views) - 1, componentType=5126, count=len(arr), type=typ)
                if arr is P:
                    acc['min'] = np.asarray(P).min(0).tolist()
                    acc['max'] = np.asarray(P).max(0).tolist()
                accs.append(acc)
                ids.append(len(accs) - 1)
                off += len(b)
            gp.append(dict(attributes=dict(POSITION=ids[0], TEXCOORD_0=ids[1], TEXCOORD_1=ids[2], COLOR_0=ids[3]), material=mat_ix[mat]))
        meshes.append(dict(name=name, primitives=gp))
        gnodes.append(dict(name=name, mesh=len(meshes) - 1, extras=dict(lm=name)))
    j = dict(asset=dict(version='2.0', generator='dinostaden build_near.py'), scene=0, scenes=[dict(nodes=list(range(len(gnodes))))],
             nodes=gnodes, meshes=meshes, materials=mats, accessors=accs, bufferViews=views, buffers=[dict(byteLength=off)])
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * ((-len(js)) % 4)
    binb = b''.join(bufs)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binb)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(binb), 0x004E4942) + binb)


def stage_pack():
    t0 = time.time()
    geom = np.load(os.path.join(WORK, 'geom.npz'))
    ids = json.load(open(os.path.join(WORK, 'near_ids.json')))
    man = json.load(open(os.path.join(CITY, 'manifest.json')))
    nodes, lms, keeps, kept_mats = [], {}, {}, {}
    keys = sorted({k.split('|')[0] for k in geom.files})
    # the leaves carry their light: albedo times the baked irradiance, over LEAF_K so it fits in 0..1
    # (the cliffs the same, with their own K: rock_k, put into the table's albedo scale against leaf_k)
    bk = np.load(os.path.join(WORK, 'bake.npz'))
    vlit = {}
    for name in keys:
        for mat, pre, f in (('leaves', 'T', 'lmv'), ('rock', 'R', 'lmr')):
            if f'{name}|{mat}|P' in geom.files:
                v = np.load(os.path.join(WORK, f'{f}_{name}.npy')).astype(np.float32)
                F = bk[f'{name}_{pre}F'].ravel()
                vlit[(name, mat)] = (v[F, :3], v[F, 3:6])

    def kof(mat):
        a = [geom[f'{n}|{m}|C'][:, :3] * f for (n, m), (f, _) in vlit.items() if m == mat]
        return float(np.ceil(max(float(np.percentile(np.concatenate(a), 99.9)), 1e-3) / 0.95 * 100) / 100) if a else 1.0
    leaf_k, rock_k = kof('leaves'), kof('rock')
    # KEEP: the build before (a copy of web/public/assets/backdrop with dump/ from web/scripts/near_dump.mjs); the
    # chunks not in REBUILT keep its light. The light's scales are then the old ones for every chunk.
    keep = os.environ.get('KEEP')
    rebuilt = set(filter(None, os.environ.get('REBUILT', '').split(',')))
    prev = None
    if keep:
        prev = json.load(open(os.path.join(keep, 'backdrop.json')))['near']
        dump = json.load(open(os.path.join(keep, 'dump', 'meta.json')))
        unknown = rebuilt - set(keys)
        if unknown or not rebuilt:
            raise SystemExit(f'KEEP kräver REBUILT med delar som finns ({sorted(unknown)} finns inte)')
        log(f'behåller {len(keys) - len(rebuilt)} delar ur {keep}, bygger om {sorted(rebuilt)}; leaf_k {leaf_k} -> {prev["leaf_k"]}, rock_k {rock_k} -> {prev["rock_k"]}')
        leaf_k, rock_k = prev['leaf_k'], prev['rock_k']
        # gltfpack's grid for the positions: the whole layer's box, its largest side in 14 bits
        box_lo = np.min([geom[k].min(0) for k in geom.files if k.endswith('|P')], 0).astype(np.float32)
        box_ext = np.float32((np.max([geom[k].max(0) for k in geom.files if k.endswith('|P')], 0).astype(np.float32) - box_lo).max())

        def tri_keys(q):
            """(n, 3, 3) quantized corners -> (n, 3) one number per corner, turned to the smallest of its three turns
            (so that a triangle is the same whichever corner it starts at; winding kept), and the turn."""
            code = (q[:, :, 0].astype(np.int64) << 32) + (q[:, :, 1].astype(np.int64) << 16) + q[:, :, 2].astype(np.int64)
            rots = np.stack([np.roll(code, -k, axis=1) for k in range(3)], 1)
            rows = np.arange(len(code))
            m = np.zeros(len(code), np.int64)
            for k in (1, 2):
                a, b = rots[rows, m], rots[:, k]
                less = (b[:, 0] < a[:, 0]) | ((b[:, 0] == a[:, 0]) & ((b[:, 1] < a[:, 1]) | ((b[:, 1] == a[:, 1]) & (b[:, 2] < a[:, 2]))))
                m[less] = k
            return rots[rows, m], m

        def kept_chunk(name, mats):
            """What the build before stored for a kept chunk's triangles, per material: {material: (found, uv, colour)}
            per corner, as the stored integers (uv: u0, v0, u1, v1 in 16 bits; colour in 8). A triangle is found by its
            material and its quantized corners (gltfpack's own rounding, -vp 14 over the whole layer's box); where
            several lie on the same corners the one whose stored lightmap uv is nearest ours is taken, each once."""
            q = np.fromfile(os.path.join(keep, 'dump', f'{name}.q.bin'), np.uint16).reshape(-1, 3, 3)
            c = np.fromfile(os.path.join(keep, 'dump', f'{name}.c.bin'), np.uint8).reshape(-1, 3, 4)
            u = np.fromfile(os.path.join(keep, 'dump', f'{name}.u.bin'), np.uint16).reshape(-1, 3, 4)
            if len(q) != dump[name]['triangles']:
                raise SystemExit(f'{name}: dumpen stämmer inte med sin meta')
            ko, mo = tri_keys(q)
            table = {}
            for i, k in enumerate(zip(c[:, 0, 3].tolist(), ko[:, 0].tolist(), ko[:, 1].tolist(), ko[:, 2].tolist())):
                table.setdefault((k[0] * 16 // 255,) + k[1:], []).append(i)      # the material's number, as the shader reads it
            out, used = {}, 0
            for mat, P, U1 in mats:
                x = np.clip((P.astype(np.float32) - box_lo) * (np.float32(1) / box_ext), 0, 1)
                kn, mn = tri_keys((x * np.float32(16383) + np.float32(0.5)).astype(np.int64).reshape(-1, 3, 3))
                want = np.clip((U1.reshape(-1, 3, 2) - prev['uv'][4:6]) / prev['uv'][6:8], 0, 1) * 65535.0
                mid = MAT_IDS[mat]
                src = np.full(len(kn), -1, np.int64)
                for j, k in enumerate(zip(kn[:, 0].tolist(), kn[:, 1].tolist(), kn[:, 2].tolist())):
                    hits = table.get((mid,) + k)
                    if not hits:
                        continue
                    if len(hits) == 1:
                        src[j] = hits.pop()
                        continue
                    d = [float(np.abs(u[h, (np.arange(3) - mn[j] + mo[h]) % 3, 2:] - want[j]).sum()) for h in hits]
                    src[j] = hits.pop(int(np.argmin(d)))
                found = src >= 0
                turn = (np.arange(3)[None, :] - mn[:, None] + mo[np.maximum(src, 0)][:, None]) % 3    # our corner r is the old one's (r - mn + mo)
                rows = np.maximum(src, 0)[:, None]
                out[mat] = (np.repeat(found, 3), u[rows, turn].reshape(-1, 4), c[rows, turn].reshape(-1, 4))
                used += int(found.sum())
            left = sum(len(v) for v in table.values())
            if left or used != len(q):
                raise SystemExit(f'{name}: {left} trianglar i bygget före finns inte i det nya; delen har ändrats och måste stå i REBUILT')
            return out, used
    kk = dict(leaves=leaf_k, rock=rock_k)
    for name in keys:
        kept = prev is not None and name not in rebuilt
        if kept:
            tris = sum(len(geom[k]) for k in geom.files if k.startswith(name + '|') and k.endswith('|P')) // 3
            if prev['chunks'][name]['triangles'] != tris or ids['chunks'][name] != prev['chunks'][name]:
                raise SystemExit(f'{name} har ändrats ({prev["chunks"][name]} -> {ids["chunks"][name]}): lägg den i REBUILT')
            import shutil
            lms[name] = prev['lightmaps'][name]
            if os.path.abspath(keep) != os.path.abspath(OUTD):
                shutil.copyfile(os.path.join(keep, lms[name]['file']), os.path.join(OUTD, lms[name]['file']))
        else:
            npy = os.path.join(WORK, f'lm_{name}.npy')
            if not os.path.exists(npy):
                raise SystemExit(f'ingen ljuskarta {npy}: kör blender/backdrop_bake.py')
            lms[name] = dict(file=f'near/lm_{name}.webp', **encode_lightmap(np.load(npy), os.path.join(OUTD, 'near', f'lm_{name}.webp')))
        # one primitive per chunk: the material's number in COLOR_0's alpha (MAT_IDS)
        Ps, U0s, U1s, Cs, Ms = [], [], [], [], []
        for mat in sorted({k.split('|')[1] for k in geom.files if k.startswith(name + '|')}):
            g = lambda a: geom[f'{name}|{mat}|{a}']
            C = g('C').astype(np.float32).copy()
            f = np.zeros(len(C), np.float32)
            if mat == 'glass':
                f = np.clip(C[:, 3], 0, 1)
            elif (name, mat) in vlit:
                full, sky = vlit[(name, mat)]
                f = np.clip(sky.sum(1) / np.maximum(full.sum(1), 1e-6), 0, 1)
                C[:, :3] = np.clip(C[:, :3] * full / kk[mat], 0, 1)
            C[:, 3] = (MAT_IDS[mat] + 0.05 + 0.9 * f) / 16.0     # (8 bits: each number keeps 16 steps, rounding stays inside)
            # the texture repeats every tile m: each triangle moved by whole blocks of 32 tiles towards the first, so
            # the uvs span a few hundred metres, not kilometres (16 bits then hold millimetres); neighbours mostly
            # move alike and still share their vertices
            U0 = g('UV0').astype(np.float64).reshape(-1, 3, 2)
            blk = MATS[mat]['tile'] * 32
            U0 = (U0 - np.floor(U0.min(1, keepdims=True) / blk) * blk).reshape(-1, 2).astype(np.float32)
            Ps.append(g('P')); U0s.append(U0); U1s.append(g('UV1')); Cs.append(C); Ms.append(mat)
        nodes.append((name, [['near', np.concatenate(Ps), np.concatenate(U0s), np.concatenate(U1s), np.concatenate(Cs)]]))
        if kept:
            old, n = kept_chunk(name, [(m, P, U1) for m, P, U1 in zip(Ms, Ps, U1s)])
            keeps[name], kept_mats[name] = [old[m] for m in Ms], list(Ms)
            log(f'  {name}: {n} av {sum(len(P) for P in Ps) // 3} trianglar ur bygget före')
    # gltfpack quantizes the uvs to 16 bits and puts the way back in the material's textures (KHR_texture_transform);
    # the material has none, so they are made 0..1 here over all chunks (each axis its own) and backdrop.json says
    # how to go back (near.uv: min and size of TEXCOORD_0, then of TEXCOORD_1)
    uvr = []
    for t in (2, 3):
        lo = np.min([n[1][0][t].min(0) for n in nodes], 0).astype(np.float64)
        hi = np.max([n[1][0][t].max(0) for n in nodes], 0).astype(np.float64)
        size = np.maximum(hi - lo, 1e-6)
        if prev is not None:
            # The range of the build before, to the last bit, so that the kept chunks get the very numbers they had
            # (gltfpack welds corners that are close, and which ones depends on the exact fractions). backdrop.json has
            # the range to six decimals: where ours rounds to the same it is the same (the same corners span it); where
            # it does not (the widest chunk was rebuilt) the old one is found among the float32 numbers that round to
            # it, as the one that gives the kept chunks' corners the integers they are stored with.
            raw_a = np.concatenate([n[1][0][t] for n in nodes if n[0] in keeps])
            fnd = np.concatenate([k[0] for n in nodes if n[0] in keeps for k in keeps[n[0]]])
            old = np.concatenate([k[1] for n in nodes if n[0] in keeps for k in keeps[n[0]]])[:, (t - 2) * 2:(t - 2) * 2 + 2]

            def wrong(ax, lo_a, size_a):
                v = ((raw_a[fnd, ax].astype(np.float64) - lo_a) / size_a).astype(np.float32)
                return int(((v * np.float32(65535) + np.float32(0.5)).astype(np.int64) != old[fnd, ax]).sum())
            for ax in (0, 1):
                plo, psize = prev['uv'][(t - 2) * 4 + ax], prev['uv'][(t - 2) * 4 + 2 + ax]
                if round(float(lo[ax]), 6) != plo or hi[ax] > plo + psize + 1e-6:
                    raise SystemExit(f'uv{t - 2} axel {ax}: det nya bygget går utanför det gamla omfånget ({lo[ax]}..{hi[ax]} mot {plo}..{plo + psize})')
                if round(float(size[ax]), 6) != psize:
                    top = np.float32(lo[ax] + psize)
                    cands = [top]
                    for d in (-np.inf, np.inf):
                        c = top
                        for _ in range(40):
                            c = np.nextafter(c, np.float32(d))
                            cands.append(c)
                    cands = [float(c) - lo[ax] for c in cands if round(float(c) - lo[ax], 6) == psize]
                    score = sorted((wrong(ax, lo[ax], c), c) for c in cands)
                    if len(score) < 2 or score[0][0] * 20 > score[1][0]:
                        raise SystemExit(f'uv{t - 2} axel {ax}: det gamla omfånget {psize} går inte att bestämma ({score[:3]})')
                    log(f'uv{t - 2} axel {ax}: omfånget i bygget före {score[0][1]!r} ({score[0][0]} hörn skiljer, näst bäst {score[1][0]}); det nya är {size[ax]:.6f}')
                    size[ax] = score[0][1]
                else:
                    log(f'uv{t - 2} axel {ax}: samma omfång som förut')
        for n in nodes:
            n[1][0] = tuple(((a - lo) / size).astype(np.float32) if i == t else a for i, a in enumerate(n[1][0]))
        uvr += [round(float(v), 6) for v in (lo[0], lo[1], size[0], size[1])]
    for n in nodes:
        if n[0] in keeps:        # the kept chunks: the vertex light (leaves, cliffs) as the 8 bits it was stored in
            C = n[1][0][4].copy()
            at = 0
            for (found, _, c), mat in zip(keeps[n[0]], kept_mats[n[0]]):
                if (n[0], mat) in vlit:
                    C[at:at + len(found)][found] = c[found].astype(np.float32) / np.float32(255)
                at += len(found)
            n[1][0] = n[1][0][:4] + (C,)
    raw = os.path.join(WORK, 'near_raw.glb')
    write_glb(raw, nodes)
    out = os.path.join(OUTD, 'near.glb')
    r = subprocess.run(['npx', '-y', 'gltfpack@1.3.0', '-i', raw, '-o', out, '-cc', '-kn', '-km', '-ke', '-vp', '14', '-vt', '16', '-kv', '-vc', '8'],
                       capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(r.stderr)
    cells, asize = detail_atlas(os.path.join(OUTD, 'tex', 'near_atlas.webp'))
    sky = man['lighting']['sol']['sky']
    # per material number: [atlas cell (-1 none), tile m, albedo scale, sheen, kind (0 surface, 1 glass, 2 leaves)]
    table = [[cells.get(m['tex'], -1), m['tile'], m['scale'] * (kk[k] / leaf_k if k in kk else 1), m.get('sheen', 0),
              1 if m.get('glass') else 2 if k in kk else 0] for k, m in MATS.items()]
    near = dict(glb='near.glb', glb_bytes=os.path.getsize(out), lightmaps=lms, lm_bytes=sum(v['bytes'] for v in lms.values()),
                atlas=dict(file='tex/near_atlas.webp', size=asize, cols=ATLAS_COLS, cell=ATLAS_CELL, pad=ATLAS_PADF,
                           bytes=os.path.getsize(os.path.join(OUTD, 'tex', 'near_atlas.webp'))),
                materials=list(MATS), table=table, leaf_k=leaf_k, rock_k=rock_k, uv=uvr,
                lamps=ids.get('lamps', []),
                sky=dict(zenith=sky['zenith'], horizon=sky['horizon']),
                chunks=ids['chunks'], triangles=sum(v['triangles'] for v in ids['chunks'].values()),
                note='en primitiv per del: COLOR_0.a = (materialnummer + 0.05 + 0.9 f) / 16, f = glasets slump eller lövens andel '
                     'himmelsljus; table per nummer [cell i atlasen, tile m, albedoskala, glans, sort 0 yta 1 glas 2 löv]; '
                     'ljuskartan: WebP 8 bitar, sRGB-kodad irradians / scale, alfa = himlens andel av ljuset, TEXCOORD_1; '
                     'intensitet = Math.PI * scale * materialets albedoskala; TEXCOORD_0 i meter (textur per tile m), '
                     'COLOR_0 = albedo (linjär), för glas ramfärg, för löv ljuset gånger albedo / leaf_k; lamps [x, y, z]')
    path = os.path.join(OUTD, 'backdrop.json')
    meta = json.load(open(path))
    meta['near'] = near
    src = 'Poly Haven (CC0): puts, sten, tegel, plåt (rusty_painted_metal), takpannor, asfalt, gatsten, gräs, berg (lichen_rock)'
    meta['sources'] = sorted(set([x for x in meta.get('sources', []) if not x.startswith('Poly Haven (CC0): puts')] + [src]))
    json.dump(meta, open(path, 'w'), ensure_ascii=False, indent=1)
    log(f'{time.time() - t0:.1f} s', out, near['glb_bytes'] // 1024, 'kB glb,', near['lm_bytes'] // 1024, 'kB ljuskartor,',
        near['atlas']['bytes'] // 1024, 'kB atlas,', near['triangles'], 'trianglar,', len(near['lamps']), 'lyktor, leaf_k', leaf_k)


if __name__ == '__main__':
    stage = sys.argv[1] if len(sys.argv) > 1 else 'geom'
    {'geom': stage_geom, 'pack': stage_pack}[stage]()
