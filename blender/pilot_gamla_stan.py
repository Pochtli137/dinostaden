"""Pilot: three places in Gamla stan built in Blender from OpenStreetMap, rendered from the game camera.

    /opt/homebrew/bin/blender -b -P blender/pilot_gamla_stan.py -- [--view all|stortorget|vasterlanggatan|trotzig|stortorget_upp]
                                                                 [--samples 256] [--quick] [--blend] [--phototex]

Writes blender/cache/pilot_<view>_blender.png (+ .json with render time and counts) and tools/pilot/views.json,
which the Google comparison page (tools/pilot/google_view.html) reads so both renderers use the same spots.

Coordinates: local metres, x east, y north, z up, origin 59.32501 N 18.07079 E (the centre of Stortorget).
Conversion is the WGS84 local tangent plane at the origin: x = dlon * N * cos(lat0), y = dlat * M, with N and M the
prime-vertical and meridian radii at lat0 (error well under 1 cm inside Stadsholmen).

--phototex puts the Mapillary photo textures from tools/phototex/bake.py on the ground floors that have one
(src_assets/gamla-stan/phototex/<view>/manifest.json) and writes pilot_<view>_blender_photo.png. Those facades lose
their procedural ground floor, plinth, lanterns, shop signs and awnings: the photo has the real ones.

Sources: OSM footprints/heights/shops (ODbL, src_assets/gamla-stan/), Poly Haven CC0 textures (src_assets/polyhaven/),
the hero from web/public/assets/hero_girl.glb. Everything else (facades, roofs, gables, lamps, signs) is procedural here.
"""
import bpy, math, json, os, sys, time, random, subprocess
import xml.etree.ElementTree as ET
from mathutils import Vector, Matrix, geometry as mgeo

try:
    import shapely  # noqa
except ImportError:  # Blender's Python has no shapely: borrow the system one (same Python minor version)
    p = subprocess.run(['python3', '-c', 'import shapely,os;print(os.path.dirname(os.path.dirname(shapely.__file__)))'],
                       capture_output=True, text=True).stdout.strip()
    sys.path.append(p)
from shapely.geometry import Polygon, Point, LineString, MultiPolygon
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OSM_DIR = os.path.join(ROOT, 'src_assets', 'gamla-stan')
OSM_RAW, OSM_BUILDINGS = 'osm_gamla_stan_raw.osm', 'osm_stadsholmen_buildings.geojson'
if os.environ.get('DINO_REGION'):   # another island (tools/slice/regions.py): its own OSM extract
    OSM_DIR = os.environ.get('DINO_REGION_SRC') or os.path.join(ROOT, 'src_assets', 'regions', os.environ['DINO_REGION'])
    OSM_RAW, OSM_BUILDINGS = 'osm_raw.osm', 'osm_buildings.geojson'
PH = os.path.join(ROOT, 'src_assets', 'polyhaven')
CACHE = os.path.join(HERE, 'cache')
HERO_GLB = os.path.join(ROOT, 'web', 'public', 'assets', 'hero_girl.glb')
VIEWS_JSON = os.path.join(ROOT, 'tools', 'pilot', 'views.json')

sys.path.insert(0, os.path.join(ROOT, 'tools', 'pilot'))
import views as PV   # noqa: E402  the poses and the camera, shared with the Google page and the Mapillary photos

ll2xy, xy2ll, CAM = PV.ll2xy, PV.xy2ll, PV.CAM
# Blender-only settings per view: how far around the hero to build, and the ground model
# exposure per view stands in for a camera's (or the game's) auto exposure: the shaded walls land in the mid tones
BUILD = {'stortorget': dict(radius=72, ground='flat', exposure=0.7),
         'vasterlanggatan': dict(radius=75, ground='flat', exposure=0.9),
         'trotzig': dict(radius=62, ground='alley', exposure=1.5),
         'stortorget_upp': dict(radius=72, ground='flat', exposure=0.7)}
VIEWS = {k: dict(v, **BUILD[k]) for k, v in PV.VIEWS.items()}

# Mårten Trotzigs gränd, OSM ways 27347613, 1145180527, 970706900, 27347607 (Västerlånggatan junction -> Prästgatan)
ALLEY_LL = [(59.322842, 18.072657), (59.322867, 18.072675), (59.322916, 18.072707), (59.322922, 18.072712),
            (59.322974, 18.072742), (59.323137, 18.072841)]
# Stortorget's west row (OSM ids). Colours and gable types read off two Mapillary photos (CC BY-SA, used only as a
# reference: graharg 2023 id 296742629570996, ainali 2016 id 902202370560629), not measured. 14 and 16 have ordinary
# roofs with dormers towards the square, no tall gable.
ROW = {
    1097711786: dict(no='14', tint=(0.86, 0.62, 0.50), gable=None),
    41078586: dict(no='16', tint=(0.91, 0.74, 0.38), gable=None),
    406181936: dict(no='18', tint=(0.91, 0.56, 0.22), gable='volute'),    # Seyfridtzska huset
    406181935: dict(no='20', tint=(0.74, 0.27, 0.17), gable='stepped'),   # Schantzska huset
    1097711779: dict(no='22', tint=(0.45, 0.52, 0.40), gable='volute'),
}
WELL = ll2xy(59.3249721, 18.0708916)   # Stortorgsbrunnen, OSM node 1811685742

# Gamla stan plaster colours (sRGB): ochre, yellow, rust red, salmon, beige, pale green, orange, cream, terracotta, grey-pink
PALETTE = [(0.82, 0.64, 0.34), (0.90, 0.76, 0.46), (0.60, 0.22, 0.14), (0.86, 0.58, 0.46), (0.83, 0.75, 0.61),
           (0.68, 0.73, 0.59), (0.85, 0.55, 0.28), (0.89, 0.84, 0.72), (0.74, 0.40, 0.27), (0.80, 0.68, 0.62),
           (0.92, 0.82, 0.58), (0.72, 0.62, 0.48)]
DOORS = [(0.10, 0.20, 0.14), (0.30, 0.08, 0.06), (0.24, 0.14, 0.07), (0.12, 0.15, 0.19), (0.42, 0.27, 0.13)]
SHOPFRONTS = [(0.06, 0.11, 0.08), (0.035, 0.035, 0.035), (0.27, 0.06, 0.05), (0.06, 0.09, 0.16), (0.70, 0.66, 0.55)]
FABRICS = [(0.42, 0.06, 0.05), (0.07, 0.20, 0.13), (0.07, 0.10, 0.22), (0.80, 0.74, 0.60), (0.15, 0.15, 0.15)]


def lin(c):
    return tuple((v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def log(*a):
    print('[pilot]', *a, flush=True)


# ================================================================ OSM
def load_osm():
    g = json.load(open(os.path.join(OSM_DIR, OSM_BUILDINGS)))
    outlines, parts = [], []
    for f in g['features']:
        pr = f['properties']
        poly = Polygon([ll2xy(la, lo) for lo, la in f['geometry']['coordinates'][0]])
        if not poly.is_valid:
            poly = poly.buffer(0)
        if poly.area < 2:
            continue
        rec = dict(id=int(pr['id']), tags=pr, poly=orient(poly, 1.0))
        (parts if 'building:part' in pr else outlines).append(rec)
    root = ET.parse(os.path.join(OSM_DIR, OSM_RAW)).getroot()
    pois, entrances, benches = [], [], []
    nodexy = {n.get('id'): ll2xy(float(n.get('lat')), float(n.get('lon'))) for n in root.iter('node')}
    streets = {}
    for w in root.iter('way'):
        tg = {t.get('k'): t.get('v') for t in w.iter('tag')}
        if 'highway' in tg and tg.get('name'):
            pts = [nodexy[nd.get('ref')] for nd in w.iter('nd') if nd.get('ref') in nodexy]
            if len(pts) > 1:
                streets.setdefault(tg['name'], []).append(LineString(pts))
    STREETS.update({k: unary_union(v) for k, v in streets.items()})
    for n in root.iter('node'):
        tg = {t.get('k'): t.get('v') for t in n.iter('tag')}
        if not tg:
            continue
        xy = ll2xy(float(n.get('lat')), float(n.get('lon')))
        kind = tg.get('shop') or tg.get('amenity') or tg.get('craft') or (tg.get('tourism') if tg.get('tourism') == 'hotel' else None)
        if tg.get('name') and kind and kind not in ('bench', 'waste_basket', 'place_of_worship', 'atm', 'parking'):
            pois.append(dict(xy=xy, name=tg['name'], kind=kind))
        if 'entrance' in tg:
            entrances.append(dict(xy=xy))
        if tg.get('amenity') == 'bench':
            benches.append(xy)
    return outlines, parts, pois, entrances, benches


STREETS = {}


def fnum(v):
    try:
        return float(str(v).replace(',', '.').split()[0])
    except Exception:
        return None


# ================================================================ mesh builder
class MB:
    """Collects faces with their own vertices (flat shading), per-loop UVs in metres and a height-above-ground attribute."""

    def __init__(s):
        s.v, s.f, s.m, s.uv, s.hag = [], [], [], [], []

    def face(s, pts, mat, uvs, hags):
        i = len(s.v)
        s.v.extend(pts)
        s.f.append(tuple(range(i, i + len(pts))))
        s.m.append(mat)
        s.uv.extend(uvs)
        s.hag.extend(hags)

    def build(s, name, mats):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(p) for p in s.v], [], s.f)
        for m in mats:
            me.materials.append(m)
        me.polygons.foreach_set('material_index', s.m)
        uvl = me.uv_layers.new(name='UVMap')
        uvl.data.foreach_set('uv', [c for uv in s.uv for c in uv])
        at = me.attributes.new('hag', 'FLOAT', 'POINT')
        at.data.foreach_set('value', s.hag)
        me.update()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


class Frame:
    """Facade-local frame: u along the wall (a -> b), z world height, d out of the wall (outward normal)."""

    def __init__(s, a, b):
        s.a = Vector((a[0], a[1], 0))
        t = Vector((b[0] - a[0], b[1] - a[1], 0))
        s.L = t.length
        s.t = t / max(s.L, 1e-9)
        s.n = Vector((s.t.y, -s.t.x, 0))   # right-hand side of a CCW footprint edge = outside

    def p(s, u, z, d):
        return s.a + s.t * u + s.n * d + Vector((0, 0, z))


GROUND = {'fn': lambda x, y: 0.0}   # replaced per view
# Open doorways into the interiors (blender/level_slice.py fills this from the level file): dict(house, a, b, h) with
# a, b the door's ends on the footprint edge in this frame. The facade gets a hole there instead of its ground-floor
# column, and photo quads are cut around it; the reveal, threshold and door leaves belong to blender/interiors.py.
OPEN_DOORS = []
PHOTO = {'walls': [], 'quads': []}   # --phototex: manifest walls, and the quads build_facade asks for
# Hooks for the city's data-driven facades (blender/city_facades.py, city_roofs.py); None keeps the pilot as it was
HOOKS = {'plain_edge': None,   # (m, a, b) -> True: a sliver between two footprints, plaster only
         'mass': None,         # (m) after the pilot set m's look in build_view: colours, windows, bands, roof colour
         'lamps': None,        # (m, a, b, F) -> [u, ...] lantern positions along the edge, instead of one every ~16 m
         'roof': None}         # (mb, m) after build_roof: dormers


def photo_spans(a, b):
    """The parts of footprint edge a->b that have a photo texture: [(s0, s1, uv0, uv1, wall)], s in metres along a->b.
    A manifest wall matches when it is the same edge after clean_poly: parallel, same outside, both ends within 0.4 m
    of its line."""
    out = []
    F = Frame(a, b)
    for w in PHOTO['walls']:
        A, d, n = Vector((*w['a'], 0)), Vector((*w['dir'], 0)), Vector((*w['normal'], 0))
        if abs(F.t.dot(d)) < 0.98 or F.n.dot(n) < 0.9:
            continue
        pa, pb = Vector((a[0], a[1], 0)), Vector((b[0], b[1], 0))
        if abs((pa - A).dot(n)) > 0.4 or abs((pb - A).dot(n)) > 0.4:
            continue
        ua, ub = (pa - A).dot(d), (pb - A).dot(d)
        m0, m1 = max(min(ua, ub), w['u0']), min(max(ua, ub), w['u1'])
        if m1 - m0 < 0.2:
            continue
        s0, s1 = sorted(((A + d * m - pa).dot(F.t) for m in (m0, m1)))
        uv = lambda s: ((pa + F.t * s - A).dot(d) - w['u0']) / (w['u1'] - w['u0'])
        out.append((s0, s1, uv(s0), uv(s1), w))
    return out


def load_photo(view):
    path = os.path.join(ROOT, 'src_assets', 'gamla-stan', 'phototex', view, 'manifest.json')
    if not os.path.exists(path):   # only views baked by tools/phototex/bake.py have photos; the rest render as before
        log('phototex: no manifest for', view)
        return
    man = json.load(open(path))
    for w in man['walls']:
        a, b = Vector((*w['a'], 0)), Vector((*w['b'], 0))
        w['dir'] = list((b - a).normalized().xy)
        w['path'] = os.path.join(os.path.dirname(path), w['tex'])
    PHOTO['walls'] = man['walls']
    PHOTO['quads'] = []
    log('phototex', len(man['walls']), 'walls from', path)


PHOTO_EMIT = 0.55   # the photo carries its own (overcast) light; this much of it is shown unlit, the sun adds the rest


def mat_photo(path):
    m = bpy.data.materials.new('photo_' + os.path.basename(path))
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    im = nt.nodes.new('ShaderNodeTexImage')
    im.image = bpy.data.images.load(path)
    im.interpolation = 'Cubic'
    im.extension = 'EXTEND'
    nt.links.new(im.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(im.outputs['Alpha'], bsdf.inputs['Alpha'])
    nt.links.new(im.outputs['Color'], bsdf.inputs['Emission Color'])
    bsdf.inputs['Emission Strength'].default_value = PHOTO_EMIT
    bsdf.inputs['Roughness'].default_value = 0.72
    bsdf.inputs['Specular IOR Level'].default_value = 0.3
    return m


def build_photo_quads():
    """One object per photo wall: the quads build_facade queued, 1.5 cm proud of the plaster."""
    objs = []
    by = {}
    for q in PHOTO['quads']:
        by.setdefault(q[-1]['path'], []).append(q)
    for path, qs in by.items():
        mb = MB()
        for F, s0, s1, uv0, uv1, z0, top, w in qs:
            # rectangles in (s, z) left after the open doors are cut out, uv interpolated over the full quad
            rects = [(s0, s1, z0, z0 + top)]
            for c0, c1, cz0, cz1 in getattr(F, 'cuts', []):
                nxt = []
                for r0, r1, rz0, rz1 in rects:
                    if c1 <= r0 or c0 >= r1 or cz1 <= rz0 or cz0 >= rz1:
                        nxt.append((r0, r1, rz0, rz1))
                        continue
                    if c0 > r0:
                        nxt.append((r0, c0, rz0, rz1))
                    if c1 < r1:
                        nxt.append((c1, r1, rz0, rz1))
                    if cz1 < rz1:
                        nxt.append((max(c0, r0), min(c1, r1), cz1, rz1))
                    if cz0 > rz0:
                        nxt.append((max(c0, r0), min(c1, r1), rz0, cz0))
                rects = nxt
            rc = w.get('rect') or (0.0, 0.0, 1.0, 1.0)   # the wall's place in a tile atlas (tools/phototex/city_bake.py)
            us = lambda s_, rc=rc: rc[0] + (rc[2] - rc[0]) * (uv0 + (uv1 - uv0) * (s_ - s0) / max(s1 - s0, 1e-9))
            vs = lambda z_, rc=rc: rc[1] + (rc[3] - rc[1]) * (z_ - z0) / max(top, 1e-9)
            for r0, r1, rz0, rz1 in rects:
                pts = [F.p(r0, rz0, 0.015), F.p(r1, rz0, 0.015), F.p(r1, rz1, 0.015), F.p(r0, rz1, 0.015)]
                mb.face(pts, 0, [(us(r0), vs(rz0)), (us(r1), vs(rz0)), (us(r1), vs(rz1)), (us(r0), vs(rz1))], [hag_of(p) for p in pts])
        objs.append((mb.build('photo_' + os.path.basename(path), [mat_photo(path)]), -1))
    return objs


def hag_of(p):
    return p.z - GROUND['fn'](p.x, p.y)


def quad(mb, pts, mat, uvs, want=None):
    if want is not None:
        nrm = (pts[1] - pts[0]).cross(pts[2] - pts[0])
        if nrm.dot(want) < 0:
            pts, uvs = pts[::-1], uvs[::-1]
    mb.face(pts, mat, uvs, [hag_of(p) for p in pts])


def fbox(mb, F, u0, u1, z0, z1, d0, d1, mat, skip_back=True):
    """Axis-aligned box in a facade frame; the face against the wall (d0) is skipped by default."""
    P = F.p
    up = Vector((0, 0, 1))
    quad(mb, [P(u0, z0, d1), P(u1, z0, d1), P(u1, z1, d1), P(u0, z1, d1)], mat, [(u0, z0), (u1, z0), (u1, z1), (u0, z1)], F.n)
    quad(mb, [P(u0, z1, d0), P(u1, z1, d0), P(u1, z1, d1), P(u0, z1, d1)], mat, [(u0, d0), (u1, d0), (u1, d1), (u0, d1)], up)
    quad(mb, [P(u0, z0, d0), P(u1, z0, d0), P(u1, z0, d1), P(u0, z0, d1)], mat, [(u0, d0), (u1, d0), (u1, d1), (u0, d1)], -up)
    quad(mb, [P(u0, z0, d0), P(u0, z0, d1), P(u0, z1, d1), P(u0, z1, d0)], mat, [(d0, z0), (d1, z0), (d1, z1), (d0, z1)], -F.t)
    quad(mb, [P(u1, z0, d0), P(u1, z0, d1), P(u1, z1, d1), P(u1, z1, d0)], mat, [(d0, z0), (d1, z0), (d1, z1), (d0, z1)], F.t)
    if not skip_back:
        quad(mb, [P(u0, z0, d0), P(u1, z0, d0), P(u1, z1, d0), P(u0, z1, d0)], mat, [(u0, z0), (u1, z0), (u1, z1), (u0, z1)], -F.n)


def wbox(mb, c, ax, ay, az, hx, hy, hz, mat):
    """Oriented box in world space: centre c, unit axes, half sizes."""
    corners = {}
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                corners[(sx, sy, sz)] = c + ax * (sx * hx) + ay * (sy * hy) + az * (sz * hz)
    for axis, (A, B, hA, hB, hN, N) in enumerate([(ay, az, hy, hz, hx, ax), (ax, az, hx, hz, hy, ay), (ax, ay, hx, hy, hz, az)]):
        for s in (-1, 1):
            if axis == 0:
                pts = [corners[(s, -1, -1)], corners[(s, 1, -1)], corners[(s, 1, 1)], corners[(s, -1, 1)]]
            elif axis == 1:
                pts = [corners[(-1, s, -1)], corners[(1, s, -1)], corners[(1, s, 1)], corners[(-1, s, 1)]]
            else:
                pts = [corners[(-1, -1, s)], corners[(1, -1, s)], corners[(1, 1, s)], corners[(-1, 1, s)]]
            uvs = [(-hA, -hB), (hA, -hB), (hA, hB), (-hA, hB)]
            quad(mb, pts, mat, uvs, N * s)


def poly2d(mb, F, outline, holes, d, mat, normal_sign=1):
    """Planar polygon with holes in the (u, z) plane of a frame at offset d."""
    loops = [[Vector((u, z, 0)) for u, z in outline]] + [[Vector((u, z, 0)) for u, z in h] for h in holes]
    flat = [q for lp in loops for q in lp]
    try:
        tris = mgeo.tessellate_polygon(loops)
    except Exception:
        tris = []
    for tri in tris:
        a, b, c = (flat[i] for i in tri)
        cr = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
        if abs(cr) < 1e-10:
            continue
        if (cr > 0) != (normal_sign > 0):
            a, c = c, a
        pts = [F.p(q.x, q.y, d) for q in (a, b, c)]
        mb.face(pts, mat, [(q.x, q.y) for q in (a, b, c)], [hag_of(p) for p in pts])


def reveal(mb, F, hole, d0, d1, mat):
    cu = sum(u for u, z in hole) / len(hole)
    cz = sum(z for u, z in hole) / len(hole)
    acc = 0.0
    for i in range(len(hole)):
        (u0, z0), (u1, z1) = hole[i], hole[(i + 1) % len(hole)]
        seg = math.hypot(u1 - u0, z1 - z0)
        if seg < 1e-6:
            continue
        mu, mz = (u0 + u1) / 2, (z0 + z1) / 2
        want = F.t * (cu - mu) + Vector((0, 0, cz - mz))
        quad(mb, [F.p(u0, z0, d0), F.p(u1, z1, d0), F.p(u1, z1, d1), F.p(u0, z0, d1)], mat,
             [(acc, d0), (acc + seg, d0), (acc + seg, d1), (acc, d1)], want)
        acc += seg


def arch_pts(uc, w, z_bot, spring, n=12):
    r = w / 2
    pts = [(uc - r, z_bot), (uc + r, z_bot), (uc + r, spring)]
    for i in range(1, n):
        a = math.pi * i / n
        pts.append((uc + r * math.cos(a), spring + r * math.sin(a)))
    pts.append((uc - r, spring))
    return pts


def rect(u0, z0, u1, z1):
    return [(u0, z0), (u1, z0), (u1, z1), (u0, z1)]


# ================================================================ materials
MATS = {}


def _nodes(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    return m, nt, nt.nodes['Principled BSDF']


def _img(nt, tex, kind, vec, srgb=False):
    path = os.path.join(PH, tex, f'{kind}.jpg')
    im = bpy.data.images.load(path, check_existing=True)
    if not srgb:
        im.colorspace_settings.name = 'Non-Color'
    n = nt.nodes.new('ShaderNodeTexImage')
    n.image = im
    n.interpolation = 'Cubic' if kind == 'disp' else 'Linear'
    nt.links.new(vec, n.inputs['Vector'])
    return n


def _attr(nt, name, kind='OBJECT'):
    a = nt.nodes.new('ShaderNodeAttribute')
    a.attribute_type = kind
    a.attribute_name = name
    return a


def _math(nt, op, a, b=None, clamp=False):
    n = nt.nodes.new('ShaderNodeMath')
    n.operation = op
    n.use_clamp = clamp
    for i, v in enumerate((a, b)):
        if v is None:
            continue
        if isinstance(v, (int, float)):
            n.inputs[i].default_value = v
        else:
            nt.links.new(v, n.inputs[i])
    return n.outputs[0]


def _mix(nt, blend, a, b, fac):
    n = nt.nodes.new('ShaderNodeMix')
    n.data_type = 'RGBA'
    n.blend_type = blend
    for sock, v in ((n.inputs[0], fac), (n.inputs[6], a), (n.inputs[7], b)):
        if isinstance(v, (int, float)):
            sock.default_value = v
        elif isinstance(v, tuple):
            sock.default_value = v
        else:
            nt.links.new(v, sock)
    return n.outputs[2]


def _maprange(nt, v, a0, a1, b0, b1):
    n = nt.nodes.new('ShaderNodeMapRange')
    n.clamp = True
    nt.links.new(v, n.inputs['Value'])
    n.inputs['From Min'].default_value, n.inputs['From Max'].default_value = a0, a1
    n.inputs['To Min'].default_value, n.inputs['To Max'].default_value = b0, b1
    return n.outputs[0]


def _uv_scaled(nt, tile, seed_attr=True):
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1 / tile, 1 / tile, 1)
    nt.links.new(tc.outputs['UV'], mp.inputs['Vector'])
    if seed_attr:
        sd = _attr(nt, 'seed')
        cm = nt.nodes.new('ShaderNodeCombineXYZ')
        nt.links.new(_math(nt, 'MULTIPLY', sd.outputs['Fac'], 0.37), cm.inputs[0])
        nt.links.new(_math(nt, 'MULTIPLY', sd.outputs['Fac'], 0.61), cm.inputs[1])
        nt.links.new(cm.outputs[0], mp.inputs['Location'])
    return mp.outputs[0], tc


def _ao(nt, dist, lo):
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.samples = 8
    ao.inputs['Distance'].default_value = dist
    return _maprange(nt, ao.outputs['AO'], 0, 1, lo, 1)


def _normal(nt, img_node, strength, bump_h=None, bump_strength=0.0, bump_dist=0.01):
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nm.inputs['Strength'].default_value = strength
    nt.links.new(img_node.outputs['Color'], nm.inputs['Color'])
    out = nm.outputs[0]
    if bump_h is not None:
        bp = nt.nodes.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value = bump_strength
        bp.inputs['Distance'].default_value = bump_dist
        nt.links.new(bump_h, bp.inputs['Height'])
        nt.links.new(out, bp.inputs['Normal'])
        out = bp.outputs[0]
    return out


def mat_plaster(name, attr, tex='painted_plaster_wall', mean=0.646, rustic=False):
    m, nt, b = _nodes(name)
    vec, tc = _uv_scaled(nt, 2.0)
    d = _img(nt, tex, 'diff', vec, srgb=True)
    lum = nt.nodes.new('ShaderNodeRGBToBW')
    nt.links.new(d.outputs['Color'], lum.inputs[0])
    detail = _maprange(nt, lum.outputs[0], 0, 2 * mean, 0.62, 1.38)
    tint = _attr(nt, attr)
    # large-scale weathering: low-frequency noise on brightness, darker near the ground, AO in corners and reveals
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 0.35
    nz.inputs['Detail'].default_value = 3
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    big = _maprange(nt, nz.outputs['Fac'], 0.3, 0.7, 0.9, 1.07)
    hag = _attr(nt, 'hag', 'GEOMETRY')
    dirt = _maprange(nt, hag.outputs['Fac'], 0.0, 1.6, 0.70, 1.0)
    streak = nt.nodes.new('ShaderNodeTexNoise')
    streak.inputs['Scale'].default_value = 1.0
    sm = nt.nodes.new('ShaderNodeMapping')
    sm.inputs['Scale'].default_value = (3.0, 0.12, 3.0)
    nt.links.new(tc.outputs['UV'], sm.inputs['Vector'])
    nt.links.new(sm.outputs[0], streak.inputs['Vector'])
    stv = _maprange(nt, streak.outputs['Fac'], 0.45, 0.75, 1.0, 0.9)
    f = detail
    for k in (big, dirt, stv, _ao(nt, 0.7, 0.45)):
        f = _math(nt, 'MULTIPLY', f, k)
    fac_rgb = nt.nodes.new('ShaderNodeCombineColor')
    for i in range(3):
        nt.links.new(f, fac_rgb.inputs[i])
    col = _mix(nt, 'MULTIPLY', tint.outputs['Color'], fac_rgb.outputs[0], 1.0)
    nt.links.new(col, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.9
    nrm = _img(nt, tex, 'nor', vec)
    bump_h = None
    if rustic:   # horizontal grooves every 42 cm (rusticated ground floor)
        fr = _math(nt, 'FRACT', _math(nt, 'DIVIDE', hag.outputs['Fac'], 0.42))
        bump_h = _maprange(nt, _math(nt, 'ABSOLUTE', _math(nt, 'SUBTRACT', fr, 0.5)), 0.44, 0.5, 1.0, 0.0)
    nt.links.new(_normal(nt, nrm, 0.9, bump_h, 0.8, 0.02), b.inputs['Normal'])
    return m


def mat_stone(name, tint=(0.60, 0.57, 0.51), tile=1.8, rough=0.75):
    m, nt, b = _nodes(name)
    vec, tc = _uv_scaled(nt, tile)
    d = _img(nt, 'granite_tile_03', 'diff', vec, srgb=True)
    lum = nt.nodes.new('ShaderNodeRGBToBW')
    nt.links.new(d.outputs['Color'], lum.inputs[0])
    detail = _maprange(nt, lum.outputs[0], 0, 0.72, 0.6, 1.4)
    f = _math(nt, 'MULTIPLY', detail, _ao(nt, 0.5, 0.5))
    cc = nt.nodes.new('ShaderNodeCombineColor')
    for i in range(3):
        nt.links.new(f, cc.inputs[i])
    nt.links.new(_mix(nt, 'MULTIPLY', lin(tint) + (1,), cc.outputs[0], 1.0), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    nt.links.new(_normal(nt, _img(nt, 'granite_tile_03', 'nor', vec), 1.0), b.inputs['Normal'])
    return m


def mat_simple(name, color, rough=0.5, metal=0.0, attr=None, ao=0.6):
    m, nt, b = _nodes(name)
    base = _attr(nt, attr).outputs['Color'] if attr else None
    f = _ao(nt, 0.4, ao)
    cc = nt.nodes.new('ShaderNodeCombineColor')
    for i in range(3):
        nt.links.new(f, cc.inputs[i])
    nt.links.new(_mix(nt, 'MULTIPLY', base if base else lin(color) + (1,), cc.outputs[0], 1.0), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    return m


def mat_wood(name, attr):
    m, nt, b = _nodes(name)
    vec, tc = _uv_scaled(nt, 2.0)
    d = _img(nt, 'rough_pine_door', 'diff', vec, srgb=True)
    lum = nt.nodes.new('ShaderNodeRGBToBW')
    nt.links.new(d.outputs['Color'], lum.inputs[0])
    detail = _maprange(nt, lum.outputs[0], 0, 0.36, 0.7, 1.3)
    f = _math(nt, 'MULTIPLY', detail, _ao(nt, 0.3, 0.5))
    cc = nt.nodes.new('ShaderNodeCombineColor')
    for i in range(3):
        nt.links.new(f, cc.inputs[i])
    nt.links.new(_mix(nt, 'MULTIPLY', _attr(nt, attr).outputs['Color'], cc.outputs[0], 1.0), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.45
    nt.links.new(_normal(nt, _img(nt, 'rough_pine_door', 'nor', vec), 0.6), b.inputs['Normal'])
    return m


def mat_glass(name, shop=False):
    m, nt, b = _nodes(name)
    pane = _attr(nt, 'pane', 'GEOMETRY')   # random 0..1 per pane, written by the builder
    if shop:
        # a dim shop behind reflective glass: faint fine-grained clutter, brighter towards the ceiling lights
        tc = nt.nodes.new('ShaderNodeTexCoord')
        nz = nt.nodes.new('ShaderNodeTexNoise')
        nz.inputs['Scale'].default_value = 18.0
        nz.inputs['Detail'].default_value = 2
        nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
        hag = _attr(nt, 'hag', 'GEOMETRY')
        spots = _math(nt, 'MULTIPLY', _maprange(nt, nz.outputs['Fac'], 0.3, 0.7, 0.6, 1.0),
                      _maprange(nt, hag.outputs['Fac'], 0.8, 2.6, 0.15, 1.0))
        cc = nt.nodes.new('ShaderNodeCombineColor')
        for i in range(3):
            nt.links.new(spots, cc.inputs[i])
        warm = _mix(nt, 'MULTIPLY', lin((1.0, 0.80, 0.55)) + (1,), cc.outputs[0], 1.0)
        nt.links.new(_mix(nt, 'MULTIPLY', lin((0.10, 0.08, 0.06)) + (1,), cc.outputs[0], 1.0), b.inputs['Base Color'])
        nt.links.new(warm, b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = 0.45
        b.inputs['Roughness'].default_value = 0.02
    else:
        curtain = _maprange(nt, pane.outputs['Fac'], 0.78, 0.8, 0.0, 1.0)
        dark = _mix(nt, 'MIX', lin((0.018, 0.02, 0.024)) + (1,), lin((0.05, 0.045, 0.04)) + (1,), pane.outputs['Fac'])
        col = _mix(nt, 'MIX', dark, lin((0.42, 0.40, 0.36)) + (1,), curtain)
        nt.links.new(col, b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.015
    b.inputs['IOR'].default_value = 1.52
    try:
        b.inputs['Specular IOR Level'].default_value = 0.65
    except KeyError:
        pass
    return m


def mat_roof_metal(name):
    m, nt, b = _nodes(name)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['UV'], sep.inputs[0])
    fr = _math(nt, 'FRACT', _math(nt, 'DIVIDE', sep.outputs[0], 0.6))
    seam = _maprange(nt, _math(nt, 'ABSOLUTE', _math(nt, 'SUBTRACT', fr, 0.5)), 0.46, 0.5, 0.0, 1.0)
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 0.8
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    f = _maprange(nt, nz.outputs['Fac'], 0.3, 0.7, 0.75, 1.15)
    cc = nt.nodes.new('ShaderNodeCombineColor')
    for i in range(3):
        nt.links.new(f, cc.inputs[i])
    nt.links.new(_mix(nt, 'MULTIPLY', _attr(nt, 'roof').outputs['Color'], cc.outputs[0], 1.0), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.5
    b.inputs['Metallic'].default_value = 0.35
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = 0.8
    bp.inputs['Distance'].default_value = 0.03
    nt.links.new(seam, bp.inputs['Height'])
    nt.links.new(bp.outputs[0], b.inputs['Normal'])
    return m


def mat_roof_tile(name):
    m, nt, b = _nodes(name)
    vec, tc = _uv_scaled(nt, 4.0)
    d = _img(nt, 'clay_roof_tiles', 'diff', vec, srgb=True)
    nt.links.new(_mix(nt, 'MULTIPLY', d.outputs['Color'], _attr(nt, 'roof').outputs['Color'], 1.0), b.inputs['Base Color'])
    r = _img(nt, 'clay_roof_tiles', 'rough', vec)
    nt.links.new(r.outputs['Color'], b.inputs['Roughness'])
    nt.links.new(_normal(nt, _img(nt, 'clay_roof_tiles', 'nor', vec), 1.0), b.inputs['Normal'])
    return m


def mat_ground(name, tex, size, mean, tint=(1, 1, 1)):
    """Cobbles in world xy; two rotated lookups blended by noise so the 1-2 m tile does not repeat visibly."""
    m, nt, b = _nodes(name)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    nzm = nt.nodes.new('ShaderNodeTexNoise')
    nzm.inputs['Scale'].default_value = 0.18
    nzm.inputs['Detail'].default_value = 2
    nt.links.new(tc.outputs['Object'], nzm.inputs['Vector'])
    mask = _maprange(nt, nzm.outputs['Fac'], 0.47, 0.53, 0, 1)
    outs = {}
    for k, (rot, off) in enumerate(((0.0, (0, 0, 0)), (math.radians(90), (0.37, 0.71, 0)))):
        mp = nt.nodes.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (1 / size, 1 / size, 1)
        mp.inputs['Rotation'].default_value = (0, 0, rot)
        mp.inputs['Location'].default_value = off
        nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
        for kind in ('diff', 'rough', 'disp'):
            outs[(k, kind)] = _img(nt, tex, kind, mp.outputs[0], srgb=(kind == 'diff'))
    dif = _mix(nt, 'MIX', outs[(0, 'diff')].outputs['Color'], outs[(1, 'diff')].outputs['Color'], mask)
    rgh = _mix(nt, 'MIX', outs[(0, 'rough')].outputs['Color'], outs[(1, 'rough')].outputs['Color'], mask)
    dsp = _mix(nt, 'MIX', outs[(0, 'disp')].outputs['Color'], outs[(1, 'disp')].outputs['Color'], mask)
    bw = nt.nodes.new('ShaderNodeRGBToBW')
    nt.links.new(dsp, bw.inputs[0])
    f = _ao(nt, 0.9, 0.55)
    cc = nt.nodes.new('ShaderNodeCombineColor')
    for i in range(3):
        nt.links.new(f, cc.inputs[i])
    col = _mix(nt, 'MULTIPLY', dif, cc.outputs[0], 1.0)
    col = _mix(nt, 'MULTIPLY', col, lin(tint) + (1,), 1.0)
    nzb = nt.nodes.new('ShaderNodeTexNoise')
    nzb.inputs['Scale'].default_value = 0.09
    nzb.inputs['Detail'].default_value = 4
    nt.links.new(tc.outputs['Object'], nzb.inputs['Vector'])
    vb = _maprange(nt, nzb.outputs['Fac'], 0.3, 0.7, 0.82, 1.12)
    cb = nt.nodes.new('ShaderNodeCombineColor')
    for i, k in enumerate((1.0, 0.985, 0.96)):
        nt.links.new(_math(nt, 'MULTIPLY', vb, k), cb.inputs[i])
    col = _mix(nt, 'MULTIPLY', col, cb.outputs[0], 1.0)
    nt.links.new(col, b.inputs['Base Color'])
    nt.links.new(rgh, b.inputs['Roughness'])
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = 1.0
    bp.inputs['Distance'].default_value = 0.035 * size
    nt.links.new(bw.outputs[0], bp.inputs['Height'])
    nt.links.new(bp.outputs[0], b.inputs['Normal'])
    return m


def make_materials():
    MATS.update(
        plaster=mat_plaster('plaster', 'tint'),
        trim=mat_plaster('trim', 'trim', tex='plastered_wall', mean=0.663),
        rustic=mat_plaster('rustic', 'base', rustic=True),
        plinth=mat_stone('plinth', (0.44, 0.42, 0.39), 1.8, 0.85),
        stone=mat_stone('stone', (0.66, 0.62, 0.55)),
        frame=mat_simple('frame', None, 0.42, attr='frame', ao=0.55),
        glass=mat_glass('glass'),
        shopglass=mat_glass('shopglass', shop=True),
        door=mat_wood('door', 'door'),
        shopframe=mat_simple('shopframe', None, 0.38, attr='shopframe', ao=0.6),
        metal=mat_simple('metal', (0.035, 0.037, 0.037), 0.45, 0.6),
        roofmetal=mat_roof_metal('roofmetal'),
        rooftile=mat_roof_tile('rooftile'),
        gold=mat_simple('gold', (0.86, 0.66, 0.30), 0.28, 1.0, ao=1.0),
        bronze=mat_simple('bronze', (0.40, 0.27, 0.15), 0.45, 1.0),
        signboard=mat_simple('signboard', None, 0.45, attr='sign'),
        fabric=mat_simple('fabric', None, 0.85, attr='fabric', ao=0.7),
        lampglass=mat_simple('lampglass', (0.86, 0.84, 0.78), 0.25),
        enamel=mat_simple('enamel', (0.03, 0.08, 0.26), 0.3),
        white=mat_simple('white', (0.88, 0.88, 0.86), 0.35),
        benchwood=mat_simple('benchwood', (0.33, 0.20, 0.10), 0.6),
        setts=mat_ground('setts', 'cobblestone_square', 1.0, 0.477, (0.95, 0.95, 0.97)),
        paving=mat_ground('paving', 'granite_tile_03', 1.8, 0.36, (1.42, 1.41, 1.38)),
        cobbles=mat_ground('cobbles', 'cobblestone_floor_001', 2.4, 0.459),
        steps=mat_stone('steps', (0.62, 0.60, 0.57), 1.8, 0.7),
    )


# facade object material slots
SLOTS = ['plaster', 'trim', 'rustic', 'plinth', 'stone', 'frame', 'glass', 'shopglass', 'door', 'shopframe', 'metal',
         'roofmetal', 'rooftile']
S = {k: i for i, k in enumerate(SLOTS)}


# ================================================================ buildings: masses, heights, roofs
class Mass:
    pass


def select_masses(view, outlines, parts):
    hx, hy = view['hero']
    circle = Point(hx, hy).buffer(view['radius'])
    out = []
    for o in outlines:
        if not o['poly'].intersects(circle):
            continue
        inside = [p for p in parts if o['poly'].buffer(0.5).contains(p['poly'].representative_point())]
        low = [p for p in inside if not fnum(p['tags'].get('min_height'))]
        cover = sum(p['poly'].area for p in low)
        if low and cover > 0.7 * o['poly'].area:
            for p in low:
                tags = dict(o['tags'])
                tags.update(p['tags'])
                out.append((p['id'], p['poly'], tags, o['id']))
        else:
            out.append((o['id'], o['poly'], o['tags'], o['id']))
    return out


def clean_poly(poly, tol=0.12):
    pts = list(poly.exterior.coords)[:-1]
    changed = True
    while changed and len(pts) > 3:
        changed = False
        for i in range(len(pts)):
            a, b, c = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[(i + 1) % len(pts)])
            ac = c - a
            if ac.length < 1e-6:
                continue
            dist = abs((b - a).x * ac.y - (b - a).y * ac.x) / ac.length
            if dist < tol or (b - a).length < 0.08:
                pts.pop(i)
                changed = True
                break
    p = Polygon(pts)
    if not p.is_valid or p.area < 1:
        return orient(poly, 1.0)
    return orient(p, 1.0)


def mass_setup(m, rng, all_polys):
    tags = m.tags
    rect_ = m.poly.minimum_rotated_rectangle
    rc = list(rect_.exterior.coords)
    e1 = Vector((rc[1][0] - rc[0][0], rc[1][1] - rc[0][1]))
    e2 = Vector((rc[2][0] - rc[1][0], rc[2][1] - rc[1][1]))
    long_ax = (e1 if e1.length >= e2.length else e2).normalized()
    shape = tags.get('roof:shape', 'gabled')
    orient_tag = tags.get('roof:orientation')
    if m.row:
        m.r = None   # set from the front edge below
    elif orient_tag == 'across':
        m.r = Vector((-long_ax.y, long_ax.x))
    elif orient_tag == 'along':
        m.r = long_ax
    else:   # Gamla stan default: ridge along the longest street-facing edge
        best, bl = None, 0
        for a, b in edges(m.poly):
            L = (Vector(b) - Vector(a)).length
            if L > bl and not is_party(a, b, m, all_polys):
                best, bl = (Vector(b) - Vector(a)).normalized(), L
        m.r = best if best is not None else long_ax
    h = fnum(tags.get('height'))
    rh = fnum(tags.get('roof:height'))
    lv = fnum(tags.get('building:levels'))
    m.min_h = fnum(tags.get('min_height')) or 0.0
    if shape == 'flat':
        rh = 0.0
    if h:
        eave_h = h - (rh if rh is not None else 0.0)
        if rh is None:
            eave_h = h - 4.5
    elif lv:
        eave_h = 4.0 + (lv - 1) * 3.1
    else:
        eave_h = 4.0 + rng.choice([3, 4, 4, 5]) * 3.1
    m.eave_h = max(eave_h, m.min_h + 3.0, 3.5)
    m.gf_h = 3.9 if m.eave_h > 9 else min(3.6, m.eave_h - 0.4)
    n_up = max(0, round((m.eave_h - m.gf_h) / 3.15))
    m.n_up = n_up
    m.fh = (m.eave_h - m.gf_h) / n_up if n_up else 0
    m.shape = shape
    m.pitch = math.radians(rng.uniform(40, 50))
    m.rh = rh
    m.roof_kind = None


def edges(poly):
    c = list(poly.exterior.coords)[:-1]
    return [(c[i], c[(i + 1) % len(c)]) for i in range(len(c))]


PCTX = {}


def party_index(all_polys):
    from shapely import STRtree
    PCTX.clear()
    PCTX['ids'] = [oid for oid, _ in all_polys]
    PCTX['tree'] = STRtree([p for _, p in all_polys])
    PCTX['cache'] = {}


def is_party(a, b, m, all_polys=None):
    key = (m.oid, a, b)
    c = PCTX['cache']
    if key in c:
        return c[key]
    a, b = Vector(a), Vector(b)
    t = (b - a)
    L = t.length
    if L < 1e-6:
        c[key] = True
        return True
    n = Vector((t.y, -t.x)) / L
    hits = 0
    for f in (0.2, 0.5, 0.8):
        q = a + t * f + n * 0.4
        idx = PCTX['tree'].query(Point(q.x, q.y), predicate='within')
        if any(PCTX['ids'][i] != m.oid and PCTX['ids'][i] != getattr(m, 'parent', None) for i in idx):
            hits += 1
    c[key] = hits >= 2
    return c[key]


def roof_profile(m):
    """Set ridge frame and a piecewise-linear height profile f(e), e = distance in from the eave line."""
    a_ax = Vector((-m.r.y, m.r.x))
    m.a = a_ax
    vs = [Vector(p).dot(a_ax) for p in m.poly.exterior.coords]
    if m.row:
        fa, fb = m.front
        v0, v1 = Vector(fa).dot(a_ax), Vector(fb).dot(a_ax)
        m.vc, m.D = (v0 + v1) / 2, abs(v1 - v0) / 2
    else:
        m.vc, m.D = (max(vs) + min(vs)) / 2, (max(vs) - min(vs)) / 2
    D = max(m.D, 0.5)
    if m.shape == 'flat' or m.flat:
        m.prof = [(0.0, 0.0), (1e3, 0.0)]
    elif m.shape == 'gambrel':
        wl = min(1.8, 0.4 * D)
        z1 = math.tan(math.radians(68)) * wl
        z2 = z1 + math.tan(math.radians(28)) * (D - wl)
        cap = m.rh if m.rh else z2
        pts = [(-1.0, -math.tan(math.radians(68))), (0.0, 0.0), (wl, z1), (D, z2)]
        m.prof = cap_profile(pts, cap)
    else:
        if m.rh:
            p = math.atan(m.rh / D)
            if p < math.radians(30) or p > math.radians(62):
                p = math.radians(45)
            cap = m.rh
        else:
            p = m.pitch
            cap = min(math.tan(p) * D, 7.5)
        m.prof = cap_profile([(-1.0, -math.tan(p)), (0.0, 0.0), (D, math.tan(p) * D)], cap)
    m.rise = f_prof(m.prof, D)


def cap_profile(pts, cap):
    out = [pts[0]]
    for (e0, z0), (e1, z1) in zip(pts, pts[1:]):
        if z1 <= cap:
            out.append((e1, z1))
        else:
            if z0 < cap:
                out.append((e0 + (cap - z0) / (z1 - z0) * (e1 - e0), cap))
            break
    out.append((1e3, min(cap, out[-1][1])))
    return out


def f_prof(prof, e):
    if e <= prof[0][0]:
        (e0, z0), (e1, z1) = prof[0], prof[1]
        return z0 + (e - e0) * (z1 - z0) / (e1 - e0)
    for (e0, z0), (e1, z1) in zip(prof, prof[1:]):
        if e <= e1:
            return z0 + (e - e0) * (z1 - z0) / max(e1 - e0, 1e-9)
    return prof[-1][1]


def roof_z(m, x, y, clamp=True):
    e = m.D - abs(Vector((x, y)).dot(m.a) - m.vc)
    if clamp or m.row:
        e = max(e, 0.0)
    return m.z_eave + f_prof(m.prof, e)


def v_breaks(m):
    br = {m.vc}
    for e, z in m.prof[1:-1]:
        if 0 < e < m.D:
            br.add(m.vc + (m.D - e))
            br.add(m.vc - (m.D - e))
    return sorted(br)


def top_contour(m, a, b):
    """(u, z) points along the top of the wall a->b, with a vertex wherever the roof profile creases."""
    a, b = Vector(a), Vector(b)
    L = (b - a).length
    va, vb = a.dot(m.a), b.dot(m.a)
    us = {0.0, L}
    if abs(vb - va) > 1e-6:
        for vbk in v_breaks(m):
            f = (vbk - va) / (vb - va)
            if 0.001 < f < 0.999:
                us.add(f * L)
    out = []
    for u in sorted(us):
        p = a + (b - a) * (u / max(L, 1e-9))
        out.append((u, roof_z(m, p.x, p.y)))
    return out


def interp(contour, u):
    for (u0, z0), (u1, z1) in zip(contour, contour[1:]):
        if u0 - 1e-6 <= u <= u1 + 1e-6:
            return z0 + (z1 - z0) * (u - u0) / max(u1 - u0, 1e-9)
    return contour[-1][1] if u > contour[-1][0] else contour[0][1]


def build_roof(mb, m):
    """Roof surface over the footprint (+0.3 m overhang), split into planar strips at the profile's creases."""
    rp = m.poly if (m.row or m.flat) else m.poly.buffer(0.3, join_style=2, mitre_limit=2.0)
    br = [-1e4] + v_breaks(m) + [1e4]
    mat = S['roofmetal'] if m.roof_kind == 'metal' else S['rooftile']
    for v0, v1 in zip(br, br[1:]):
        if v1 - v0 < 1e-4:
            continue
        r, a = m.r * 1e4, m.a
        strip = Polygon([tuple(a * v0 - r), tuple(a * v0 + r), tuple(a * v1 + r), tuple(a * v1 - r)])
        piece = rp.intersection(strip)
        geoms = piece.geoms if hasattr(piece, 'geoms') else [piece]
        for g in geoms:
            if g.geom_type != 'Polygon' or g.area < 1e-3:
                continue
            loops = [[Vector((x, y, 0)) for x, y in list(g.exterior.coords)[:-1]]]
            loops += [[Vector((x, y, 0)) for x, y in list(h.coords)[:-1]] for h in g.interiors]
            flat = [q for lp in loops for q in lp]
            for tri in mgeo.tessellate_polygon(loops):
                qs = [flat[i] for i in tri]
                pts = [Vector((q.x, q.y, roof_z(m, q.x, q.y, clamp=False))) for q in qs]
                nrm = (pts[1] - pts[0]).cross(pts[2] - pts[0])
                if nrm.length < 1e-9:
                    continue
                if nrm.z < 0:
                    pts, qs = pts[::-1], qs[::-1]
                uvs = [(q.to_2d().dot(m.r), (m.D - abs(q.to_2d().dot(m.a) - m.vc)) * 1.35) for q in qs]
                mb.face(pts, mat, uvs, [hag_of(p) for p in pts])
    # fascia: 18 cm edge all round the roof
    c = list(rp.exterior.coords)
    for (x0, y0), (x1, y1) in zip(c, c[1:]):
        z0, z1 = roof_z(m, x0, y0, clamp=False), roof_z(m, x1, y1, clamp=False)
        L = math.hypot(x1 - x0, y1 - y0)
        pts = [Vector((x0, y0, z0 - 0.18)), Vector((x1, y1, z1 - 0.18)), Vector((x1, y1, z1)), Vector((x0, y0, z0))]
        quad(mb, pts, mat, [(0, 0), (L, 0), (L, 0.18), (0, 0.18)], Vector((y1 - y0, x0 - x1, 0)))
    # chimneys on the ridge
    if not m.flat and m.poly.area > 40:
        rng = m.rng
        cen = m.poly.centroid
        for k in range(rng.choice([1, 1, 2])):
            off = rng.uniform(-0.3, 0.3) * math.sqrt(m.poly.area)
            q = Vector((cen.x, cen.y)) + m.r * off
            q = q + m.a * (m.vc - q.dot(m.a)) + m.a * rng.uniform(-0.8, 0.8)
            if not m.poly.contains(Point(q.x, q.y)):
                continue
            zt = roof_z(m, q.x, q.y) + rng.uniform(0.9, 1.5)
            c3 = Vector((q.x, q.y, (zt + m.z_eave) / 2))
            hz = (zt - m.z_eave) / 2
            wbox(mb, c3, m.r.to_3d(), m.a.to_3d(), Vector((0, 0, 1)), 0.45, 0.3, hz, S['plaster'])
            wbox(mb, Vector((q.x, q.y, zt + 0.06)), m.r.to_3d(), m.a.to_3d(), Vector((0, 0, 1)), 0.52, 0.37, 0.06, S['metal'])
    if HOOKS['roof']:
        HOOKS['roof'](mb, m)


# ---------------------------------------------------------------- decorative gables (Stortorget row)
def gable_outline(kind, L, ze, rise):
    """Top outline of the gable above the eave (u, z), from (0, ze) to (L, ze), always above the roof triangle."""
    pts = []
    if kind == 'stepped':
        n = 4 if L < 7.5 else 5
        crest = 0.9
        run = (L / 2 - crest / 2) / n
        hs = rise / n * 1.12 + 0.28
        z = ze
        left = [(0.0, ze)]
        for i in range(n):
            u = i * run
            z += hs
            left += [(u, z), (u + run, z)]
        ztop = z + 0.55
        left += [(L / 2 - crest / 2, ztop)]
        right = [(L - u, z) for u, z in reversed(left)]
        pts = left + right
    else:   # volute: two tiers narrowing with quarter-ellipse scrolls and a triangular pediment
        w1, w2 = 0.64 * L, 0.34 * L
        h1 = 0.42 * rise + 0.6
        h2 = 0.22 * rise + 0.9
        h3 = 0.30 * rise + 0.5
        c1, c2 = (L - w1) / 2, (L - w2) / 2
        left = []
        for i in range(0, 11):
            th = math.pi / 2 * i / 10
            left.append((c1 - c1 * math.cos(th), ze + h1 * math.sin(th)))
        z2 = ze + h1 + h2
        left.append((c1, z2))
        for i in range(1, 11):
            th = math.pi / 2 * i / 10
            left.append((c2 - (c2 - c1) * math.cos(th), z2 + h3 * math.sin(th)))
        z3 = z2 + h3
        left.append((L / 2, z3 + 1.1))
        right = [(L - u, z) for u, z in reversed(left[:-1])]
        pts = left + right
    return pts


# ================================================================ facades
def sample_ground(F, L, step=0.5):
    n = max(2, int(L / step) + 1)
    return [GROUND['fn'](*(F.p(L * i / (n - 1), 0, 0).xy)) for i in range(n)]


def build_facade(mb, m, a, b, ctx, props):
    F = Frame(a, b)
    L = F.L
    if L < 0.05:
        return
    rng = m.rng
    top = top_contour(m, a, b)
    gs = sample_ground(F, L)
    gmin = min(gs)
    base = min(gmin, m.zb) - 0.7
    party = is_party(a, b, m, ctx['all_polys'])
    mid = F.p(L / 2, 0, 0.45)
    alley = (not party) and ctx.get('corridor') is not None and ctx['corridor'].contains(Point(mid.x, mid.y))
    is_front = m.row and m.front == (a, b)
    if is_front:
        top = [(u, z) for u, z in gable_outline(ROW[m.oid]['gable'], L, m.z_eave, m.rise)]
    outline = [(0.0, base), (L, base)] + [(u, z) for u, z in reversed(top)]
    # crude guard: tops that dip below the base (should not happen)
    outline = [(u, max(z, base + 0.5)) for u, z in outline]
    if party or L < 1.0 or m.hide_facades or (HOOKS['plain_edge'] and HOOKS['plain_edge'](m, a, b)):
        poly2d(mb, F, outline, [], 0.0, S['plaster'])
        return
    g = m.zb if (max(gs) - min(gs) < 0.4 and abs(gmin - m.zb) < 0.6) else None   # flat street at the house's level
    spans = photo_spans(a, b) if (PHOTO['walls'] and g is not None and not alley) else []
    for s0, s1, uv0, uv1, w in spans:
        PHOTO['quads'].append((F, s0, s1, uv0, uv1, g, w['top'], w))
    ph_top = (g + max(w['top'] for *_, w in spans)) if spans else None
    zgf = m.zb + m.gf_h
    ww, pier = m.ww, m.pier
    cols = []
    if L >= 1.7:
        n = max(1, int((L - 1.4 + pier) // (ww + pier)))
        if getattr(m, 'axes_rule', False):   # docs/stan-utseende.md rule 5: round((L - 0.6) / axis spacing)
            n = max(1, int(round((L - 0.6) / (ww + pier))))
        span = n * ww + (n - 1) * pier
        s0 = (L - span) / 2 + ww / 2
        cols = [s0 + i * (ww + pier) for i in range(n)]
    pitch = ww + pier
    holes_low, holes_up, items = [], [], []
    zmin_top = min(z for u, z in top)
    F.cuts = []
    gd = g if g is not None else m.zb
    for dr in OPEN_DOORS:
        if dr['house'] not in (m.oid, m.parent) or alley:
            continue
        (ua, da_), (ub, db_) = project(F, dr['a']), project(F, dr['b'])
        par = abs((Vector((*dr['b'], 0)) - Vector((*dr['a'], 0))).normalized().dot(F.t)) > 0.98
        if da_ < 0.6 and db_ < 0.6 and par and min(ua, ub) > 0.05 and max(ua, ub) < L - 0.05:
            u0, u1 = sorted((ua, ub))
            F.cuts.append((u0, u1, gd, gd + dr['h']))
            holes_low.append(rect(u0, gd, u1, gd + dr['h']))
            items.append(('opendoor', (u0 + u1) / 2, u1 - u0, gd, gd + dr['h']))
    door_cols = set()
    for u0, u1, *_ in F.cuts:
        door_cols |= {i for i, uc in enumerate(cols) if uc + 1.05 > u0 - 0.3 and uc - 1.05 < u1 + 0.3}

    # ---------- upper floors
    def window(uc, w, z0, z1, kind='win'):
        holes_up.append(rect(uc - w / 2, z0, uc + w / 2, z1))
        items.append((kind, uc, w, z0, z1))

    if alley or g is None:
        gmax = max(gs)
        for k in range(1, m.n_up + 1):
            zf = m.zb + m.gf_h + (k - 1) * m.fh
            for uc in cols:
                z0, z1 = zf + 0.9, zf + 0.9 + min(1.25, m.fh - 1.3)
                if z0 < gmax + 2.6 or rng.random() < 0.45:
                    continue
                if interp(top, uc) < z1 + 0.5:
                    continue
                window(uc, min(ww, 0.8), z0, z1)
    else:
        for k in range(1, m.n_up + 1):
            zf = m.zb + m.gf_h + (k - 1) * m.fh
            wh = min(1.8, m.fh - 1.15)
            if k == m.n_up:
                wh = min(wh * 0.85, m.fh - 0.85 - 0.65)
            if wh < 0.7:
                continue
            for uc in cols:
                z0, z1 = zf + 0.85, zf + 0.85 + wh
                if min(interp(top, uc - ww / 2), interp(top, uc + ww / 2)) < z1 + 0.45:
                    continue
                window(uc, ww, z0, z1)
        # gable / attic windows where the wall rises above the eave
        for uc in cols:
            zt = min(interp(top, uc - ww / 2), interp(top, uc + ww / 2))
            for z0 in (m.z_eave + 0.55, m.z_eave + 2.75, m.z_eave + 4.95):
                if zt > z0 + 1.15 + 0.55:
                    window(uc, ww * 0.82, z0, z0 + 1.15)
        if is_front:   # small round window near the top of the gable
            zt = max(z for u, z in top)
            if zt - m.z_eave > 6.3:
                r = 0.38
                zc = zt - 1.6
                circ = [(L / 2 + r * math.cos(2 * math.pi * i / 16), zc + r * math.sin(2 * math.pi * i / 16)) for i in range(16)]
                holes_up.append(circ)
                items.append(('oculus', L / 2, r, zc, zc))

    # ---------- ground floor (none where a photo covers it: the photo has the real one)
    if g is not None and not alley and not spans:
        gf_kinds = {i: 'door' for i in door_cols}
        for p in ctx['pois']:   # a shop whose door is open: its sign goes over the door
            if p.get('used') or p['edge'] != (m.oid, a, b):
                continue
            u, dist = project(F, p['xy'], inside_only=False)
            hit = [c for c in F.cuts if c[0] - 2.0 < u < c[1] + 2.0]
            if hit and dist < 7.0:
                u0, u1, z0, z1 = hit[0]
                p['used'] = True
                p['col'] = (F, (u0 + u1) / 2, m)
                props.append(('shop', m, F, (u0 + u1) / 2, u1 - u0, z1))
        for e in ctx['entrances']:
            u, dist = project(F, e['xy'])
            if any(c[0] - 0.9 < u < c[1] + 0.9 for c in F.cuts):
                continue
            if dist < 1.2 and 0.9 < u < L - 0.9 and cols:
                i = min(range(len(cols)), key=lambda i: abs(cols[i] - u))
                gf_kinds[i] = 'portal'
        for p in ctx['pois']:
            if p.get('used'):
                continue
            u, dist = project(F, p['xy'], inside_only=False)
            if dist < 7.0 and 0.6 < u < L - 0.6 and cols and p['edge'] == (m.oid, a, b):
                free = [i for i in range(len(cols)) if gf_kinds.get(i) not in ('portal', 'door')]
                if free:
                    i = min(free, key=lambda i: abs(cols[i] - u))
                    gf_kinds[i] = 'shop'
                    p['used'] = True
                    p['col'] = (F, cols[i], m)
        if 'portal' not in gf_kinds.values() and L > 5 and cols and rng.random() < 0.6:
            free = [i for i in range(len(cols)) if i not in gf_kinds]
            if free:
                gf_kinds[rng.choice(free)] = 'portal'
        for i, uc in enumerate(cols):
            kind = gf_kinds.get(i) or ('shop' if rng.random() < m.p_shop else ('win' if rng.random() < 0.8 else None))
            if kind == 'door':
                continue
            if kind == 'portal':
                pw = min(rng.uniform(1.3, 1.55), pitch - 0.75)
                if pw < 0.9:
                    pw = 0.9
                ph = min(m.gf_h - 0.5, 3.0)
                spring = g + ph - pw / 2
                if spring < g + 1.9:
                    pw = 2 * (ph - 1.9)
                    spring = g + 1.9
                hole = arch_pts(uc, pw, g, spring)
                holes_low.append(hole)
                items.append(('portal', uc, pw, g, spring))
            elif kind == 'shop':
                w = min(pitch - 0.45, rng.uniform(1.4, 2.0))
                z1 = min(g + 2.65, zgf - 0.4)
                if z1 - (g + 0.45) < 1.2:
                    continue
                holes_low.append(rect(uc - w / 2, g + 0.45, uc + w / 2, z1))
                items.append(('shop', uc, w, g + 0.45, z1))
            elif kind == 'win':
                z1 = min(g + 2.75, zgf - 0.4)
                if z1 - (g + 1.0) < 1.0:
                    continue
                holes_low.append(rect(uc - ww / 2, g + 1.0, uc + ww / 2, z1))
                items.append(('gfwin', uc, ww, g + 1.0, z1))
                if rng.random() < 0.35:   # cellar window
                    holes_low.append(rect(uc - 0.3, g + 0.06, uc + 0.3, g + 0.36))
                    items.append(('cellar', uc, 0.6, g + 0.06, g + 0.36))

    # ---------- wall surfaces (ground band and the rest, so the ground floor can be rusticated)
    if zgf + 0.3 < zmin_top and g is not None and not alley:
        low = [(0.0, base), (L, base), (L, zgf), (0.0, zgf)]
        upper = [(0.0, zgf), (L, zgf)] + [(u, z) for u, z in reversed(top)]
        poly2d(mb, F, low, holes_low, 0.0, S['rustic'] if m.rustic else S['plaster'])
        poly2d(mb, F, upper, holes_up, 0.0, S['plaster'])
    else:
        poly2d(mb, F, outline, holes_low + holes_up, 0.0, S['plaster'])

    # ---------- details around the openings
    for kind, uc, w, z0, z1 in items:
        if kind in ('win', 'gfwin'):
            u0, u1 = uc - w / 2, uc + w / 2
            hole = rect(u0, z0, u1, z1)
            reveal(mb, F, hole, 0.0, -0.13, S['plaster'] if not m.surrounds else S['trim'])
            window_frame(mb, F, u0, u1, z0, z1, 0.13, rng)
            fbox(mb, F, u0 - 0.06, u1 + 0.06, z0 - 0.045, z0, -0.13, 0.075, S['metal'] if kind == 'win' else S['stone'])
            if m.surrounds and kind == 'win':
                sw = 0.12
                fbox(mb, F, u0 - sw, u0, z0 - 0.06, z1 + sw, 0.0, 0.025, S['trim'])
                fbox(mb, F, u1, u1 + sw, z0 - 0.06, z1 + sw, 0.0, 0.025, S['trim'])
                fbox(mb, F, u0, u1, z1, z1 + sw, 0.0, 0.025, S['trim'])
                if m.hoods and abs(z0 - (zgf + 0.85)) < 0.05:
                    fbox(mb, F, u0 - sw - 0.08, u1 + sw + 0.08, z1 + sw, z1 + sw + 0.1, 0.0, 0.09, S['trim'])
        elif kind == 'cellar':
            reveal(mb, F, rect(uc - 0.3, z0, uc + 0.3, z1), 0.0, -0.2, S['plinth'])
            hole_back(mb, F, uc - 0.3, uc + 0.3, z0, z1, -0.2, S['metal'])
            for k in range(1, 4):
                uu = uc - 0.3 + 0.15 * k
                fbox(mb, F, uu - 0.012, uu + 0.012, z0, z1, -0.12, -0.08, S['metal'], skip_back=False)
        elif kind == 'oculus':
            hole = holes_up[-1]
            reveal(mb, F, hole, 0.0, -0.15, S['trim'])
            poly2d(mb, F, hole, [], -0.15, S['glass'])
            ring_out = [(uc + (w + 0.12) * math.cos(2 * math.pi * i / 16), z0 + (w + 0.12) * math.sin(2 * math.pi * i / 16)) for i in range(16)]
            poly2d(mb, F, ring_out, [hole], 0.03, S['trim'])
        elif kind == 'shop':
            u0, u1 = uc - w / 2, uc + w / 2
            reveal(mb, F, rect(u0, z0, u1, z1), 0.0, -0.17, S['shopframe'])
            shop_frame(mb, F, u0, u1, z0, z1, 0.17)
            fbox(mb, F, u0 - 0.05, u1 + 0.05, z0 - 0.1, z0, -0.17, 0.06, S['stone'])
            props.append(('shop', m, F, uc, w, z1))
        elif kind == 'portal':
            portal(mb, F, uc, w, z0, z1, m)
            props.append(('portal', m, F, uc, w, z1 + w / 2))
        elif kind == 'opendoor' and not spans:
            u0, u1 = uc - w / 2, uc + w / 2
            fw = 0.11
            fbox(mb, F, u0 - fw, u0, z0, z1 + fw, 0.0, 0.06, S['shopframe'])
            fbox(mb, F, u1, u1 + fw, z0, z1 + fw, 0.0, 0.06, S['shopframe'])
            fbox(mb, F, u0, u1, z1, z1 + fw, 0.0, 0.06, S['shopframe'])
            fbox(mb, F, u0 - 0.2, u1 + 0.2, z0 - 0.1, z0 + 0.03, -0.02, 0.18, S['stone'])   # step

    # ---------- bands: plinth, string course, cornice, quoins
    if g is not None and not alley:
        cuts = [(uc - w / 2 - 0.3, uc + w / 2 + 0.3) for kind, uc, w, z0, z1 in items if kind in ('portal', 'opendoor')]
        cuts += [(uc - 0.32, uc + 0.32) for kind, uc, w, z0, z1 in items if kind == 'cellar']
        cuts += [(s0, s1) for s0, s1, *_ in spans]
        for s0, s1 in subtract_intervals((0.0, L), cuts):
            if s1 - s0 > 0.05:
                fbox(mb, F, s0, s1, base + 0.3, g + getattr(m, 'plinth_h', 0.45), 0.0, 0.045, S['plinth'])
        if zgf + 0.3 < zmin_top and not (spans and zgf < ph_top) and getattr(m, 'string_course', True):
            fbox(mb, F, 0.0, L, zgf - 0.06, zgf + 0.16, 0.0, 0.07, S['trim'])
    else:   # plinth that follows sloping or stepped ground
        n = len(gs)
        bot = [(L * i / (n - 1), gs[i] - 0.25) for i in range(n)]
        topl = [(L * i / (n - 1), gs[i] + 0.42) for i in range(n)]
        for i in range(n - 1):
            (u0, zb0), (u1, zb1) = bot[i], bot[i + 1]
            zt0, zt1 = topl[i][1], topl[i + 1][1]
            quad(mb, [F.p(u0, zb0, 0.035), F.p(u1, zb1, 0.035), F.p(u1, zt1, 0.035), F.p(u0, zt0, 0.035)], S['plinth'],
                 [(u0, zb0), (u1, zb1), (u1, zt1), (u0, zt0)], F.n)
            quad(mb, [F.p(u0, zt0, 0.0), F.p(u1, zt1, 0.0), F.p(u1, zt1, 0.035), F.p(u0, zt0, 0.035)], S['plinth'],
                 [(u0, 0), (u1, 0), (u1, 0.035), (u0, 0.035)], Vector((0, 0, 1)))
        # wall anchors (ankarslutar) at each floor, typical of the alleys
        for k in range(1, m.n_up + 1):
            zf = m.zb + m.gf_h + (k - 1) * m.fh - 0.15
            if zf < max(gs) + 2.0 or zf > zmin_top - 0.5:
                continue
            u = rng.uniform(0.8, 2.0)
            while u < L - 0.8:
                fbox(mb, F, u - 0.025, u + 0.025, zf - 0.32, zf + 0.32, 0.0, 0.035, S['metal'])
                fbox(mb, F, u - 0.17, u + 0.17, zf - 0.022, zf + 0.022, 0.0, 0.05, S['metal'])
                u += rng.uniform(2.6, 3.6)
    if not alley and abs(zmin_top - m.z_eave) < 0.05 and max(z for u, z in top) < m.z_eave + 0.3 and m.n_up >= 1:
        ze = m.z_eave
        fbox(mb, F, 0.0, L, ze - 0.5, ze - 0.34, 0.0, 0.05, S['trim'])
        fbox(mb, F, 0.0, L, ze - 0.34, ze - 0.16, 0.0, 0.13, S['trim'])
        fbox(mb, F, 0.0, L, ze - 0.16, ze, 0.0, 0.24, S['trim'])
    elif not alley and m.n_up >= 1:
        fbox(mb, F, 0.0, L, m.z_eave - 0.12, m.z_eave + 0.06, 0.0, 0.08, S['trim'])
    if is_front:   # coping along the decorative gable, and its back face
        for (u0, z0), (u1, z1) in zip(top, top[1:]):
            seg = math.hypot(u1 - u0, z1 - z0)
            quad(mb, [F.p(u0, z0, 0.04), F.p(u1, z1, 0.04), F.p(u1, z1, -0.45), F.p(u0, z0, -0.45)], S['trim'],
                 [(0, 0), (seg, 0), (seg, 0.5), (0, 0.5)], Vector((0, 0, 1)))
        gpoly = [(0.0, m.z_eave)] + top[1:-1] + [(L, m.z_eave)]
        poly2d(mb, F, gpoly, [], -0.45, S['plaster'], normal_sign=-1)
        poly2d(mb, F, [(-0.02, base), (L + 0.02, base), (L + 0.02, m.z_eave), (-0.02, m.z_eave)], [], -0.45, S['plaster'], -1)
    if m.quoins and not alley and m.n_up >= 1:
        for uend, sgn in ((0.0, 1), (L, -1)):
            z = (zgf + 0.16) if g is not None else max(gs) + 0.5
            if spans:
                z = max(z, ph_top + 0.05)
            k = 0
            while z + 0.4 < zmin_top - 0.55:
                w = 0.55 if k % 2 == 0 else 0.36
                u0, u1 = sorted((uend, uend + sgn * w))
                fbox(mb, F, u0, u1, z, z + 0.38, 0.0, 0.025, S['trim'])
                z += 0.42
                k += 1


def project(F, xy, inside_only=True):
    q = Vector((xy[0], xy[1], 0)) - F.a
    u = q.dot(F.t)
    d = q.dot(F.n)
    return u, abs(d)


def subtract_intervals(span, cuts):
    out = [span]
    for c0, c1 in cuts:
        nxt = []
        for s0, s1 in out:
            if c1 <= s0 or c0 >= s1:
                nxt.append((s0, s1))
            else:
                if c0 > s0:
                    nxt.append((s0, c0))
                if c1 < s1:
                    nxt.append((c1, s1))
        out = nxt
    return out


def hole_back(mb, F, u0, u1, z0, z1, d, mat):
    quad(mb, [F.p(u0, z0, d), F.p(u1, z0, d), F.p(u1, z1, d), F.p(u0, z1, d)], mat, rect(u0, z0, u1, z1), F.n)


def window_frame(mb, F, u0, u1, z0, z1, dr, rng):
    """White frame, two casements with glazing bars (6 panes), glass per casement."""
    fw = 0.065
    d1, d0 = -dr, -dr - 0.07
    fm = S['frame']
    fbox(mb, F, u0, u0 + fw, z0, z1, d0, d1, fm)
    fbox(mb, F, u1 - fw, u1, z0, z1, d0, d1, fm)
    fbox(mb, F, u0 + fw, u1 - fw, z0, z0 + fw, d0, d1, fm)
    fbox(mb, F, u0 + fw, u1 - fw, z1 - fw, z1, d0, d1, fm)
    uc = (u0 + u1) / 2
    fbox(mb, F, uc - 0.035, uc + 0.035, z0 + fw, z1 - fw, d0, d1 + 0.005, fm)
    h = z1 - z0 - 2 * fw
    nb = 2 if h > 1.0 else 1
    for side in ((u0 + fw, uc - 0.035), (uc + 0.035, u1 - fw)):
        # casement sash: a slimmer frame inside the outer one
        su0, su1 = side
        sw = 0.04
        fbox(mb, F, su0, su0 + sw, z0 + fw, z1 - fw, d0 + 0.01, d1 - 0.01, fm)
        fbox(mb, F, su1 - sw, su1, z0 + fw, z1 - fw, d0 + 0.01, d1 - 0.01, fm)
        fbox(mb, F, su0 + sw, su1 - sw, z0 + fw, z0 + fw + sw, d0 + 0.01, d1 - 0.01, fm)
        fbox(mb, F, su0 + sw, su1 - sw, z1 - fw - sw, z1 - fw, d0 + 0.01, d1 - 0.01, fm)
        for k in range(1, nb + 1):
            zb = z0 + fw + h * k / (nb + 1)
            fbox(mb, F, su0 + sw, su1 - sw, zb - 0.014, zb + 0.014, d0 + 0.02, d1 - 0.015, fm)
        pane = rng.random()
        pts = [F.p(su0, z0 + fw, d0 + 0.03), F.p(su1, z0 + fw, d0 + 0.03), F.p(su1, z1 - fw, d0 + 0.03), F.p(su0, z1 - fw, d0 + 0.03)]
        mb.face(pts, S['glass'], rect(su0, z0, su1, z1), [hag_of(p) for p in pts])
        PANE.append((len(mb.f) - 1, pane))


PANE = []


def shop_frame(mb, F, u0, u1, z0, z1, dr):
    fw = 0.09
    d1, d0 = -dr, -dr - 0.08
    fm = S['shopframe']
    fbox(mb, F, u0, u0 + fw, z0, z1, d0, d1, fm)
    fbox(mb, F, u1 - fw, u1, z0, z1, d0, d1, fm)
    fbox(mb, F, u0 + fw, u1 - fw, z0, z0 + 0.22, d0, d1, fm)   # kick plate
    fbox(mb, F, u0 + fw, u1 - fw, z1 - fw, z1, d0, d1, fm)
    zt = z0 + (z1 - z0) * 0.76
    fbox(mb, F, u0 + fw, u1 - fw, zt - 0.04, zt + 0.04, d0, d1, fm)
    n = max(1, round((u1 - u0) / 0.95))
    for k in range(1, n):
        uu = u0 + (u1 - u0) * k / n
        fbox(mb, F, uu - 0.03, uu + 0.03, z0 + 0.22, z1 - fw, d0, d1, fm)
    pts = [F.p(u0 + fw, z0 + 0.22, d0 + 0.03), F.p(u1 - fw, z0 + 0.22, d0 + 0.03), F.p(u1 - fw, z1 - fw, d0 + 0.03), F.p(u0 + fw, z1 - fw, d0 + 0.03)]
    mb.face(pts, S['shopglass'], rect(u0, z0, u1, z1), [hag_of(p) for p in pts])


def portal(mb, F, uc, pw, g, spring, m):
    """Arched stone portal: surround, keystone, plinth blocks, recessed panelled double door and a fanlight."""
    r = pw / 2
    hole = arch_pts(uc, pw, g, spring)
    dr = 0.32
    reveal(mb, F, hole, 0.05, -dr, S['stone'])
    sw = 0.22
    outer = [(uc - r - sw, g), (uc + r + sw, g), (uc + r + sw, spring)]
    for i in range(1, 12):
        a = math.pi * i / 12
        outer.append((uc + (r + sw) * math.cos(a), spring + (r + sw) * math.sin(a)))
    outer.append((uc - r - sw, spring))
    poly2d(mb, F, outer, [hole], 0.05, S['stone'])
    for i in range(len(outer)):
        (u0, z0), (u1, z1) = outer[i], outer[(i + 1) % len(outer)]
        if z0 == g and z1 == g:
            continue
        seg = math.hypot(u1 - u0, z1 - z0)
        mu, mz = (u0 + u1) / 2 - uc, (z0 + z1) / 2 - spring
        quad(mb, [F.p(u0, z0, 0.0), F.p(u1, z1, 0.0), F.p(u1, z1, 0.05), F.p(u0, z0, 0.05)], S['stone'],
             [(0, 0), (seg, 0), (seg, 0.05), (0, 0.05)], F.t * mu + Vector((0, 0, max(mz, 0))))
    fbox(mb, F, uc - 0.14, uc + 0.14, spring + r - 0.06, spring + r + sw + 0.1, 0.0, 0.1, S['stone'])
    for s in (-1, 1):
        u0, u1 = sorted((uc + s * (r - 0.02), uc + s * (r + sw + 0.06)))
        fbox(mb, F, u0, u1, g, g + 0.55, 0.0, 0.09, S['stone'])
    # door leaves
    dd = -dr
    for s in (-1, 1):
        u0, u1 = sorted((uc, uc + s * r))
        fbox(mb, F, u0, u1, g, spring, dd - 0.06, dd, S['door'])
        for z0, z1 in ((g + 0.25, g + (spring - g) * 0.42), (g + (spring - g) * 0.5, spring - 0.18)):
            fbox(mb, F, u0 + 0.09, u1 - 0.09, z0, z1, dd, dd + 0.028, S['door'])
            fbox(mb, F, u0 + 0.14, u1 - 0.14, z0 + 0.05, z1 - 0.05, dd + 0.028, dd + 0.045, S['door'])
    fbox(mb, F, uc - r, uc + r, spring - 0.06, spring + 0.02, dd - 0.06, dd + 0.02, S['door'])
    fan = [(uc + r * math.cos(math.pi * i / 12), spring + r * math.sin(math.pi * i / 12)) for i in range(13)]
    poly2d(mb, F, fan, [], dd - 0.02, S['glass'])
    for k in range(1, 4):
        a = math.pi * k / 4
        cu, cz = uc + r * 0.5 * math.cos(a), spring + r * 0.5 * math.sin(a)
        ax = F.t * math.cos(a) + Vector((0, 0, math.sin(a)))
        ay = F.t * -math.sin(a) + Vector((0, 0, math.cos(a)))
        wbox(mb, F.p(cu, cz, dd - 0.005), ax, ay, F.n, r * 0.5, 0.015, 0.015, S['door'])


# ================================================================ props
def text_obj(name, body, size, mat, M, extrude=0.004):
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = body
    cu.size = size
    cu.extrude = extrude
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    cu.materials.append(mat)
    ob = bpy.data.objects.new(name, cu)
    ob.matrix_world = M
    bpy.context.scene.collection.objects.link(ob)
    return ob


def basis(origin, x, y, z):
    M = Matrix.Identity(4)
    for i in range(3):
        M[i][0], M[i][1], M[i][2], M[i][3] = x[i], y[i], z[i], origin[i]
    return M


def text_size(name, width, h):
    return min(h, width / max(0.62 * len(name), 2.5))


def add_props(view, props, pois, rng, hidden_ids):
    mb = MB()
    owner = []   # (start face index, end, building oid) so occluded props can be hidden with their house
    objs = []
    signs_done = set()
    for p in pois:
        if not p.get('col'):
            continue
        F, uc, m = p['col']
        if m.oid in hidden_ids:
            continue
        g = m.zb
        # find the shop item at this column for the window head
        head = next((z1 for kind, mm, FF, u, w, z1 in props if kind == 'shop' and FF is F and abs(u - uc) < 0.01), g + 2.6)
        wsh = next((w for kind, mm, FF, u, w, z1 in props if kind == 'shop' and FF is F and abs(u - uc) < 0.01), 1.6)
        col = lin(rng.choice(SHOPFRONTS[:4]))
        style = 'hang' if rng.random() < 0.5 else 'board'
        if style == 'board':
            bw = min(wsh + 0.5, 3.2)
            z0 = head + 0.14
            z1 = min(z0 + 0.4, m.zb + m.gf_h - 0.1)
            if z1 - z0 < 0.25:
                style = 'hang'
            else:
                sub = MB()
                fbox(sub, F, uc - bw / 2, uc + bw / 2, z0, z1, 0.0, 0.05, 0)
                ob = sub.build(f'sign_{p["name"]}', [MATS['signboard']])
                ob['sign'] = col
                objs.append((ob, m.oid))
                ts = text_size(p['name'], bw * 0.88, (z1 - z0) * 0.62)
                M = basis(F.p(uc, (z0 + z1) / 2, 0.056), F.t, Vector((0, 0, 1)), F.n)
                objs.append((text_obj('t_' + p['name'], p['name'], ts, MATS['gold'], M), m.oid))
        if style == 'hang':
            zb = min(head + 0.75, m.zb + m.gf_h + 0.6)
            sub = MB()
            fbox(sub, F, uc - 0.07, uc + 0.07, zb - 0.12, zb + 0.18, 0.0, 0.03, 0)
            fbox(sub, F, uc - 0.02, uc + 0.02, zb, zb + 0.04, 0.03, 0.95, 0)
            for (d0, z0), (d1, z1) in (((0.03, zb - 0.3), (0.55, zb)),):
                c = F.p(uc, (z0 + z1) / 2, (d0 + d1) / 2)
                ax = (F.n * (d1 - d0) + Vector((0, 0, z1 - z0))).normalized()
                ln = math.hypot(d1 - d0, z1 - z0) / 2
                wbox(sub, c, ax, F.t, ax.cross(F.t).normalized(), ln, 0.015, 0.015, 0)
            for dch in (0.22, 0.82):
                fbox(sub, F, uc - 0.008, uc + 0.008, zb - 0.1, zb, dch - 0.008, dch + 0.008, 0)
            ob = sub.build(f'bracket_{p["name"]}', [MATS['metal']])
            objs.append((ob, m.oid))
            sub = MB()
            bz0, bz1 = zb - 0.62, zb - 0.1
            fbox(sub, F, uc - 0.018, uc + 0.018, bz0, bz1, 0.16, 0.88, 0, skip_back=False)
            ob = sub.build(f'board_{p["name"]}', [MATS['signboard']])
            ob['sign'] = col
            objs.append((ob, m.oid))
            ts = text_size(p['name'], 0.62, 0.16)
            for s in (-1, 1):
                M = basis(F.p(uc + s * 0.0185, (bz0 + bz1) / 2, 0.52), F.n * (-s), Vector((0, 0, 1)), F.t * s)
                objs.append((text_obj('t_' + p['name'], p['name'], ts, MATS['gold'], M, 0.002), m.oid))
        if p['kind'] in ('cafe', 'restaurant', 'bakery', 'ice_cream', 'pub', 'bar') and rng.random() < 0.6:
            awning(F, uc, wsh, head, m, objs, rng)
    # wall lanterns along street facades
    for kind, m, F, uc, w, z1 in props:
        pass
    return objs


def awning(F, uc, w, head, m, objs, rng):
    sub = MB()
    aw = w + 0.4
    z_top = min(head + 0.62, m.zb + m.gf_h - 0.05)
    z_low = head + 0.05
    out = 1.0
    u0, u1 = uc - aw / 2, uc + aw / 2
    P = F.p
    quad(sub, [P(u0, z_top, 0.0), P(u1, z_top, 0.0), P(u1, z_low, out), P(u0, z_low, out)], 0,
         [(u0, 0), (u1, 0), (u1, 1.2), (u0, 1.2)], Vector((0, 0, 1)))
    quad(sub, [P(u0, z_low - 0.24, out), P(u1, z_low - 0.24, out), P(u1, z_low, out), P(u0, z_low, out)], 0,
         [(u0, 0), (u1, 0), (u1, 0.24), (u0, 0.24)], F.n)
    for uu in (u0, u1):
        sub.face([P(uu, z_top, 0.0), P(uu, z_low, out), P(uu, z_low - 0.24, out)], 0, [(0, 0), (1, 0), (1, 0.2)],
                 [1, 1, 1])
    ob = sub.build('awning', [MATS['fabric']])
    ob['fabric'] = lin(rng.choice(FABRICS))
    objs.append((ob, m.oid))
    sub = MB()
    for uu in (u0 + 0.05, u1 - 0.05):
        c = P(uu, (z_top + z_low) / 2 - 0.05, out / 2)
        ax = (F.n * out + Vector((0, 0, z_low - z_top))).normalized()
        wbox(sub, c, ax, F.t, ax.cross(F.t).normalized(), math.hypot(out, z_low - z_top) / 2, 0.012, 0.012, 0)
    objs.append((sub.build('awning_arms', [MATS['metal']]), m.oid))


def lantern(mb, F, u, zc, mats):
    """Wall bracket with a hanging four-sided lantern; zc = height of the bracket arm."""
    met, gl = mats
    P = F.p
    fbox(mb, F, u - 0.07, u + 0.07, zc - 0.32, zc + 0.08, 0.0, 0.03, met)
    fbox(mb, F, u - 0.022, u + 0.022, zc - 0.02, zc + 0.03, 0.03, 0.78, met)
    c = P(u, zc - 0.17, 0.3)
    ax = (F.n * 0.5 + Vector((0, 0, 0.3))).normalized()
    wbox(mb, c, ax, F.t, ax.cross(F.t).normalized(), 0.29, 0.012, 0.012, met)
    d = 0.68
    fbox(mb, F, u - 0.008, u + 0.008, zc - 0.16, zc, d - 0.008, d + 0.008, met)
    top = zc - 0.16
    fbox(mb, F, u - 0.17, u + 0.17, top - 0.05, top, d - 0.17, d + 0.17, met, skip_back=False)
    tip = P(u, top + 0.13, d)
    for (a0, b0), (a1, b1) in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
        pa, pb = P(u + 0.17 * a0, top, d + 0.17 * b0), P(u + 0.17 * a1, top, d + 0.17 * b1)
        mb.face([pa, pb, tip], met, [(0, 0), (1, 0), (0.5, 1)], [hag_of(q) for q in (pa, pb, tip)])
    fbox(mb, F, u - 0.13, u + 0.13, top - 0.5, top - 0.05, d - 0.13, d + 0.13, gl, skip_back=False)
    for su in (-1, 1):
        for sd in (-1, 1):
            fbox(mb, F, u + su * 0.13 - 0.012, u + su * 0.13 + 0.012, top - 0.52, top - 0.05, d + sd * 0.13 - 0.012, d + sd * 0.13 + 0.012, met, False)
    fbox(mb, F, u - 0.1, u + 0.1, top - 0.58, top - 0.5, d - 0.1, d + 0.1, met, skip_back=False)


def bench(mb, xy, face_to):
    c = Vector((xy[0], xy[1], 0))
    fwd = (Vector((face_to[0], face_to[1], 0)) - c)
    fwd = fwd.normalized() if fwd.length > 0.1 else Vector((1, 0, 0))
    side = Vector((-fwd.y, fwd.x, 0))
    up = Vector((0, 0, 1))
    for k in range(4):
        wbox(mb, c + fwd * (0.2 - k * 0.11) + up * 0.45, side, fwd, up, 0.9, 0.045, 0.018, 1)
    for k in range(3):
        wbox(mb, c - fwd * 0.24 + up * (0.62 + k * 0.12), side, fwd, up, 0.9, 0.012, 0.045, 1)
    for s in (-0.75, 0.75):
        wbox(mb, c + side * s + up * 0.22, side, fwd, up, 0.03, 0.25, 0.22, 0)
        wbox(mb, c + side * s - fwd * 0.26 + up * 0.62, side, fwd, up, 0.03, 0.02, 0.25, 0)


def well(mb, xy):
    c = Vector((xy[0], xy[1], 0))
    X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
    wbox(mb, c + Z * 0.08, X, Y, Z, 1.75, 1.75, 0.08, 0)
    wbox(mb, c + Z * 0.23, X, Y, Z, 1.55, 1.55, 0.07, 0)
    wbox(mb, c + Z * 1.1, X, Y, Z, 1.05, 1.05, 0.8, 0)
    wbox(mb, c + Z * 1.98, X, Y, Z, 1.22, 1.22, 0.08, 0)
    wbox(mb, c + Z * 2.12, X, Y, Z, 1.12, 1.12, 0.06, 0)
    wbox(mb, c + Z * 2.4, X, Y, Z, 0.75, 0.75, 0.22, 0)
    wbox(mb, c + Z * 2.82, X, Y, Z, 0.42, 0.42, 0.2, 0)
    wbox(mb, c + Z * 3.15, X, Y, Z, 0.18, 0.18, 0.13, 0)
    for ax, ay in ((X, Y), (-X, Y), (Y, X), (-Y, X)):
        wbox(mb, c + ax * 1.35 + Z * 0.5, ax, ay, Z, 0.28, 0.6, 0.22, 0)
        wbox(mb, c + ax * 1.13 + Z * 1.05, ax, ay, Z, 0.12, 0.05, 0.05, 1)


# ================================================================ alley (view 3): corridor, real width, steps, ground
def alley_setup(outlines):
    pts = [ll2xy(la, lo) for la, lo in ALLEY_LL]
    line = LineString(pts)
    U = unary_union([o['poly'] for o in outlines])
    dirv = (Vector(pts[-1]) - Vector(pts[0])).normalized()
    mouth = Vector(pts[0])

    def s_of(x, y):
        return (Vector((x, y)) - mouth).dot(dirv)

    def frame(s):
        P = Vector(line.interpolate(s).coords[0])
        q1 = Vector(line.interpolate(max(s - 0.6, 0)).coords[0])
        q2 = Vector(line.interpolate(min(s + 0.6, line.length)).coords[0])
        t = (q2 - q1).normalized()
        return P, t, Vector((-t.y, t.x))

    def ray(P, d, maxd=6.0):
        s = 0.0
        while s < maxd:
            if U.contains(Point(P.x + d.x * s, P.y + d.y * s)):
                return s
            s += 0.05
        return None

    def width(s):   # 0.9 m at the narrowest (OSM width tag and the alley's known size), a little wider at both ends
        if s < 6:
            return 1.15
        if s < 14:
            return 1.15 - 0.25 * (s - 6) / 8
        if s < 27:
            return 0.9
        return 0.9 + 0.3 * (s - 27) / 7.5

    left_wall, right_wall, samples = [], [], []
    s = 0.0
    while s <= line.length - 0.4:
        P, t, nL = frame(s)
        dr = ray(P, -nL)
        dl = ray(P, nL)
        samples.append((s, P, t, nL, dr, dl))
        s += 0.5
    first_left = next(sm[0] for sm in samples if sm[5] is not None and sm[5] < 3.0)
    strip_pts_in, strip_pts_out = [], []
    corridor_l, corridor_r = [], []
    for s, P, t, nL, dr, dl in samples:
        dr = dr if dr is not None else 1.0
        off = width(s) - dr
        corridor_r.append(tuple(P - nL * dr))
        corridor_l.append(tuple(P + nL * off))
        if s >= first_left:
            strip_pts_in.append(tuple(P + nL * off))
            strip_pts_out.append(tuple(P + nL * 3.6))
    strip = Polygon(strip_pts_in + strip_pts_out[::-1]).buffer(0)
    infill = strip.difference(U)
    corridor = Polygon(corridor_l + corridor_r[::-1]).buffer(0)
    # chunks of infill, every 6 m along the alley, each takes on the look of the nearest house on the west side
    chunks = []
    smax = line.length
    k = first_left
    while k < smax:
        P0, t0, n0 = frame(min(k, smax))
        P1, t1, n1 = frame(min(k + 6, smax))
        band = Polygon([tuple(P0 - n0 * 6), tuple(P0 + n0 * 6), tuple(P1 + n1 * 6), tuple(P1 - n1 * 6)]).buffer(0)
        piece = infill.intersection(band)
        for gpoly in (piece.geoms if hasattr(piece, 'geoms') else [piece]):
            if gpoly.geom_type == 'Polygon' and gpoly.area > 0.4:
                chunks.append(orient(gpoly, 1.0))
        k += 6
    # heights along the alley: 2 steps' worth of slope, one step, slope, then 36 steps of 13 cm to Prästgatan
    st0, st1 = 15.49, line.length
    tread = (st1 - st0) / 36

    def h(s):
        if s <= 2.5:
            return 0.0
        if s <= 8.72:
            return 0.4 * (s - 2.5) / 6.22
        if s <= 9.45:
            return 0.4 + 0.15 * (s - 8.72) / 0.73
        if s <= st0:
            return 0.55 + 0.5 * (s - 9.45) / (st0 - 9.45)
        if s <= st1:
            return 1.05 + 0.13 * min(36, int((s - st0) / tread) + 1)
        return 1.05 + 0.13 * 36

    VL, PG = STREETS['Västerlånggatan'], STREETS['Prästgatan']
    top = 1.05 + 0.13 * 36

    def G(x, y, smooth=False):
        s = s_of(x, y)
        pt = Point(x, y)
        if line.distance(pt) < 3.5 and -1.0 < s < st1 + 0.3:
            if smooth and st0 < s < st1:
                return 1.05 + 4.68 * (s - st0) / (st1 - st0) - 0.22
            return h(max(s, 0.0))
        return top if PG.distance(pt) < VL.distance(pt) else 0.0

    def g_smooth(x, y):
        return G(x, y, True)

    return dict(line=line, frame=frame, corridor=corridor, chunks=chunks, h=h, G=G, g_smooth=g_smooth, s_of=s_of,
                st0=st0, st1=st1, tread=tread, samples=samples, width=width, U=U)


def build_steps(al):
    mb = MB()
    frame, width = al['frame'], al['width']

    def walls(s):
        P, t, nL = frame(s)
        dr = next((sm[4] for sm in al['samples'] if abs(sm[0] - s) < 0.26 and sm[4] is not None), 1.0)
        off = width(s) - dr
        return P + nL * (off + 0.4), P - nL * (dr + 0.4)
    for i in range(36):
        s0 = al['st0'] + i * al['tread']
        s1 = s0 + al['tread']
        ztop = 1.05 + 0.13 * (i + 1)
        L0, R0 = walls(s0)
        L1, R1 = walls(s1)
        c = [Vector((p.x, p.y, 0)) for p in (L0, R0, R1, L1)]
        top = [q + Vector((0, 0, ztop)) for q in c]
        bot = [q + Vector((0, 0, ztop - 0.6)) for q in c]
        quad(mb, top, 0, [(q.x, q.y) for q in c], Vector((0, 0, 1)))
        tq = (c[3] - c[0]).normalized()
        quad(mb, [bot[0], bot[1], top[1], top[0]], 0, [(0, 0), (1.2, 0), (1.2, 0.6), (0, 0.6)], -tq)
    # the single step at 9 m
    for s0, s1, z in ((8.72, 9.45, 0.55),):
        L0, R0 = walls(s0)
        L1, R1 = walls(s1)
        c = [Vector((p.x, p.y, 0)) for p in (L0, R0, R1, L1)]
        quad(mb, [q + Vector((0, 0, z)) for q in c], 0, [(q.x, q.y) for q in c], Vector((0, 0, 1)))
        tq = (c[3] - c[0]).normalized()
        quad(mb, [c[0] + Vector((0, 0, 0.3)), c[1] + Vector((0, 0, 0.3)), c[1] + Vector((0, 0, z)), c[0] + Vector((0, 0, z))], 0,
             [(0, 0), (1.2, 0), (1.2, 0.25), (0, 0.25)], -tq)
    ob = mb.build('steps', [MATS['steps']])
    bv = ob.modifiers.new('bevel', 'BEVEL')
    bv.width = 0.018
    bv.segments = 2
    bv.limit_method = 'ANGLE'
    return ob


def build_ground(view, al=None):
    hx, hy = view['hero']
    R = view['radius'] + 25
    mb = MB()
    if al is None:
        pts = [Vector((hx - R, hy - R, 0)), Vector((hx + R, hy - R, 0)), Vector((hx + R, hy + R, 0)), Vector((hx - R, hy + R, 0))]
        mat = 0
        mb.face(pts, mat, [(p.x, p.y) for p in pts], [0, 0, 0, 0])
        mats = [MATS['paving'] if view.get('name') == 'vasterlanggatan' else MATS['setts']]
        return mb.build('ground', mats)
    step = 0.5
    n = int(2 * R / step)
    g = al['g_smooth']
    cor = al['corridor'].buffer(0.6)
    zs = [[g(hx - R + i * step, hy - R + j * step) for j in range(n + 1)] for i in range(n + 1)]
    for i in range(n):
        for j in range(n):
            x0, y0 = hx - R + i * step, hy - R + j * step
            cx, cy = x0 + step / 2, y0 + step / 2
            if (cx - hx) ** 2 + (cy - hy) ** 2 > R * R:
                continue
            s = al['s_of'](cx, cy)
            mat = 1 if (cor.contains(Point(cx, cy)) and s > 2.0) else 0
            pts = [Vector((x0, y0, zs[i][j])), Vector((x0 + step, y0, zs[i + 1][j])),
                   Vector((x0 + step, y0 + step, zs[i + 1][j + 1])), Vector((x0, y0 + step, zs[i][j + 1]))]
            mb.face(pts, mat, [(p.x, p.y) for p in pts], [0, 0, 0, 0])
    return mb.build('ground', [MATS['paving'], MATS['cobbles']])


# ================================================================ scene assembly
def colour_buildings(masses, rng):
    for m in masses:
        if getattr(m, 'row_tint', None):
            m.tint = m.row_tint
            continue
        bc = m.tags.get('building:colour')
        if bc and bc.startswith('#') and len(bc) == 7:
            m.tint = tuple(int(bc[i:i + 2], 16) / 255 for i in (1, 3, 5))
            continue
        m.tint = None
    for m in masses:
        if m.tint is not None:
            continue
        neigh = [o.tint for o in masses if o is not m and o.tint is not None and o.poly.distance(m.poly) < 0.3]
        if m.parent_tint is not None:
            m.tint = m.parent_tint
            continue
        choices = [c for c in PALETTE if all(sum(abs(a - b) for a, b in zip(c, t)) > 0.25 for t in neigh)] or PALETTE
        m.tint = rng.choice(choices)


def build_view(name, args, data):
    view = dict(VIEWS[name])
    view['name'] = view.get('base', name)
    outlines, parts, pois_all, entrances_all, benches_all = data
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    PANE.clear()
    make_materials()
    PHOTO['walls'], PHOTO['quads'] = [], []
    if args.get('phototex'):
        load_photo(view['name'])
    rng = random.Random(1234)
    hx, hy = view['hero']
    al = None
    corridor = None
    if view['ground'] == 'alley':
        al = alley_setup(outlines)
        GROUND['fn'] = al['G']
        corridor = al['corridor']
    else:
        GROUND['fn'] = lambda x, y: 0.0
    raw = select_masses(view, outlines, parts)
    all_polys = [(o['id'], o['poly']) for o in outlines]
    masses = []
    for oid, poly, tags, parent in raw:
        m = Mass()
        m.oid, m.parent, m.tags = oid, parent, tags
        m.row = parent in ROW and oid == parent and name.startswith('stortorget') and ROW[parent]['gable'] is not None
        m.row_tint = ROW[parent]['tint'] if (parent in ROW and oid == parent and name.startswith('stortorget')) else None
        m.poly = clean_poly(poly, 0.35 if m.row else 0.12)
        m.rng = random.Random(oid)
        m.flat = False
        m.parent_tint = None
        masses.append(m)
    if al:   # infill that narrows the alley to its real width; each piece copies the nearest west-side house
        for k, ch in enumerate(al['chunks']):
            m = Mass()
            near = min(masses, key=lambda o: o.poly.distance(ch))
            m.oid, m.parent = 900000 + k, near.oid
            m.tags = {k2: v for k2, v in near.tags.items() if k2 in ('height', 'building:levels', 'roof:height')}
            m.tags['roof:shape'] = 'flat'
            m.row = False
            m.poly = ch
            m.rng = random.Random(m.oid)
            m.flat = True
            m.parent_tint = near
            masses.append(m)
    all_polys = all_polys + [(m.oid, m.poly) for m in masses if m.oid >= 900000]
    for m in masses:
        m.all_polys = all_polys
    party_index(all_polys)
    for m in masses:
        rng_m = m.rng
        if m.row:
            # the edge that faces the square: long, not a party wall, and with its outside towards the square's centre
            def facing(e):
                a, b = Vector(e[0]), Vector(e[1])
                n = Vector(((b - a).y, -(b - a).x)).normalized()
                to_sq = (Vector((0.0, 0.0)) - (a + b) / 2).normalized()
                return (b - a).length * max(0.0, n.dot(to_sq)) ** 2
            best = max((e for e in edges(m.poly) if not is_party(e[0], e[1], m, all_polys)), key=facing)
            log('row', ROW[m.oid]['no'], 'front', [tuple(round(c, 1) for c in q) for q in best])
            m.front = best
            fa, fb = Vector(best[0]), Vector(best[1])
            m.r = Vector(((fb - fa).y, -(fb - fa).x)).normalized()   # ridge perpendicular to the square
        mass_setup(m, rng_m, all_polys)
        if m.row:
            fa, fb = Vector(m.front[0]), Vector(m.front[1])
            m.r = Vector(((fb - fa).y, -(fb - fa).x)).normalized()
        if m.flat:
            m.shape = 'flat'
        m.zb = (min(GROUND['fn'](x, y) for x, y in m.poly.exterior.coords) if al else 0.0)
        if al and m.zb > 0.5:   # houses up on Prästgatan stand on its level
            m.zb = 1.05 + 4.68
        m.z_eave = m.zb + m.eave_h
        roof_profile(m)
        m.ww = rng_m.uniform(0.92, 1.05)
        m.pier = rng_m.uniform(1.15, 1.6)
        m.surrounds = rng_m.random() < 0.55
        m.hoods = rng_m.random() < 0.5
        m.quoins = rng_m.random() < 0.3
        m.rustic = rng_m.random() < 0.35
        m.p_shop = 0.5
        m.hide_facades = False
        rc = m.tags.get('roof:colour', '')
        if rc in ('black', 'grey', 'gray', 'darkgrey'):
            m.roof_kind, m.roof_col = 'metal', (0.07, 0.07, 0.075)
        elif rc in ('red', 'brown', 'darkred'):
            m.roof_kind, m.roof_col = ('tile', (1.0, 0.92, 0.88)) if rng_m.random() < 0.6 else ('metal', (0.24, 0.08, 0.05))
        else:
            r = rng_m.random()
            m.roof_kind, m.roof_col = (('metal', (0.06, 0.06, 0.065)) if r < 0.42 else ('metal', (0.26, 0.09, 0.06)) if r < 0.62
                                       else ('metal', (0.28, 0.46, 0.39)) if r < 0.7 else ('tile', (1.0, 0.92, 0.88)))
        if m.row:
            m.roof_kind, m.roof_col = 'metal', (0.07, 0.07, 0.075)
            m.surrounds = True
        if HOOKS['mass']:
            HOOKS['mass'](m)
    for m in masses:
        if isinstance(m.parent_tint, Mass):
            src = m.parent_tint
            m.parent_tint = None
            m._src = src
    colour_buildings([m for m in masses if not hasattr(m, '_src')], rng)
    for m in masses:
        if hasattr(m, '_src'):
            s = m._src
            m.tint, m.surrounds, m.quoins, m.rustic = (0.88, 0.84, 0.74), s.surrounds, False, False
            m.ww, m.pier = s.ww, s.pier
    # camera
    heading = math.radians(view['heading'])
    fwd = Vector((math.sin(heading), math.cos(heading), 0))
    zg = GROUND['fn'](hx, hy)
    cam_pos = Vector((hx, hy, zg)) - fwd * CAM['back'] + Vector((0, 0, CAM['up']))
    look = Vector(view['look_at']) if view.get('look_at') else Vector((hx, hy, zg + CAM['look_z']))
    # which houses stand between camera and hero (only reported; the near clip handles them like the Google page)
    seg = LineString([(cam_pos.x, cam_pos.y), (hx, hy)])
    between = [m.oid for m in masses if m.poly.intersects(seg)]
    # POIs and entrances -> facade edges
    pois = [dict(p) for p in pois_all if math.hypot(p['xy'][0] - hx, p['xy'][1] - hy) < view['radius']]
    for p in pois:
        best, bd = None, 7.0
        for m in masses:
            for a, b in edges(m.poly):
                if is_party(a, b, m, all_polys):
                    continue
                F = Frame(a, b)
                u, d = project(F, p['xy'])
                if 0.6 < u < F.L - 0.6 and d < bd:
                    best, bd = (m.oid, a, b), d
        p['edge'] = best
    ents = [e for e in entrances_all if math.hypot(e['xy'][0] - hx, e['xy'][1] - hy) < view['radius'] + 20]
    ctx = dict(all_polys=all_polys, entrances=ents, pois=pois, corridor=corridor)
    mats = [MATS[k] for k in SLOTS]
    props = []
    t0 = time.time()
    lamp_mb = MB()
    lamp_count = 0
    objs = []
    for m in masses:
        mb = MB()
        PANE.clear()
        for a, b in edges(m.poly):
            build_facade(mb, m, a, b, ctx, props)
        build_roof(mb, m)
        ob = mb.build(f'b{m.oid}', mats)
        # per-pane random value for the glass material (curtains, tint)
        at = ob.data.attributes.new('pane', 'FLOAT', 'FACE')
        vals = [0.0] * len(ob.data.polygons)
        for fi, v in PANE:
            vals[fi] = v
        at.data.foreach_set('value', vals)
        ob['tint'] = lin(m.tint)
        ob['trim'] = lin((0.90, 0.88, 0.82) if sum(m.tint) < 2.35 else (0.78, 0.74, 0.66))
        ob['base'] = lin(tuple(c * 0.93 for c in m.tint))
        ob['frame'] = lin((0.86, 0.85, 0.80))
        ob['door'] = lin(m.rng.choice(DOORS))
        ob['shopframe'] = lin(m.rng.choice(SHOPFRONTS))
        ob['roof'] = lin(m.roof_col)
        ob['seed'] = m.rng.random() * 10
        objs.append((ob, m.oid))
        # lanterns on long street facades, one every ~16 m, ~4.4 m up
        for a, b in edges(m.poly):
            F = Frame(a, b)
            if (F.L < 3.5 and not HOOKS['lamps']) or is_party(a, b, m, all_polys) or photo_spans(a, b):
                continue
            mid = F.p(F.L / 2, 0, 0.45)
            if math.hypot(mid.x - hx, mid.y - hy) > 45 and not HOOKS['lamps']:
                continue
            if HOOKS['lamps']:
                us_ = HOOKS['lamps'](m, a, b, F)
            else:
                us_ = []
                u = m.rng.uniform(1.2, min(9.0, F.L - 1.2))
                while u < F.L - 1.0:
                    us_.append(u)
                    u += m.rng.uniform(14, 19)
            for u in us_:
                gz = GROUND['fn'](*F.p(u, 0, 0).xy)
                zc = gz + 4.45
                if zc < m.z_eave - 1.0:
                    lantern(lamp_mb, F, u, zc, (0, 1))
                    lamp_count += 1
    objs.append((lamp_mb.build('lanterns', [MATS['metal'], MATS['lampglass']]), -1))
    objs += build_photo_quads()
    objs += add_props(view, props, pois, rng, set())
    # street furniture
    if view['name'] == 'stortorget':
        mb = MB()
        for bxy in benches_all:
            if math.hypot(bxy[0] - hx, bxy[1] - hy) < view['radius']:
                bench(mb, bxy, (0.0, 0.0))
        objs.append((mb.build('benches', [MATS['metal'], MATS['benchwood']]), -1))
        mb = MB()
        well(mb, WELL)
        objs.append((mb.build('stortorgsbrunnen', [MATS['stone'], MATS['metal']]), -1))
    if al:
        objs.append((build_steps(al), -1))
        street_sign_and_plaque(al, masses, objs)
    objs.append((build_ground(view, al), -1))
    build_t = time.time() - t0
    hero(hx, hy, zg, view['heading'])
    near = view['near']
    if args.get('cam') == 'eye':
        cam_pos, look, near = Vector((hx, hy, zg + 1.6)) + fwd * 0.4, Vector((hx, hy, zg + 1.6)) + fwd * 10, 0.1
    setup_world_camera(cam_pos, look, near, args, view)
    if args.get('cam') == 'top':
        c = bpy.context.scene.camera
        c.data.type = 'ORTHO'
        c.data.ortho_scale = 60
        c.data.sensor_fit = 'HORIZONTAL'
        c.location = (hx, hy, 80)
        c.rotation_euler = (0, 0, 0)
        c.data.clip_start = 1
    tris = sum(len(o.data.polygons) for o, _ in objs if o.type == 'MESH')
    return dict(build_s=round(build_t, 1), masses=len(masses), faces=tris, lanterns=lamp_count,
                pois=[p['name'] for p in pois if p.get('used')], between=between, cam=list(cam_pos), look=list(look),
                hero=[hx, hy, zg])


def street_sign_and_plaque(al, masses, objs):
    """Enamel street sign at the alley mouth and the bronze Mårten Trotzig plaque (OSM node 10658190177)."""
    P, t, nL = al['frame'](3.0)
    dr = next((sm[4] for sm in al['samples'] if abs(sm[0] - 3.0) < 0.26 and sm[4] is not None), 0.9)
    F = wall_frame(P - nL * dr, nL)   # on the right (east) wall, facing into the alley
    mb = MB()
    fbox(mb, F, -0.55, 0.55, 2.95, 3.25, 0.0, 0.02, 0)
    objs.append((mb.build('streetsign', [MATS['enamel']]), -1))
    M = basis(F.p(0.0, 3.1, 0.021), F.t, Vector((0, 0, 1)), F.n)
    objs.append((text_obj('t_gata', 'MÅRTEN TROTZIGS GRÄND', 0.085, MATS['white'], M, 0.001), -1))
    pq = Vector(ll2xy(59.3228999, 18.0727123))
    s = al['s_of'](pq.x, pq.y)
    P, t, nL = al['frame'](s)
    dr = next((sm[4] for sm in al['samples'] if abs(sm[0] - round(s * 2) / 2) < 0.26 and sm[4] is not None), 0.9)
    F2 = wall_frame(P - nL * dr, nL)
    gz = al['h'](s)
    mb = MB()
    fbox(mb, F2, -0.25, 0.25, gz + 1.9, gz + 2.25, 0.0, 0.015, 0)
    objs.append((mb.build('plaque', [MATS['bronze']]), -1))


def wall_frame(origin, n):
    F = Frame((0, 0), (1, 0))
    F.a = Vector((origin.x, origin.y, 0))
    F.n = Vector((n.x, n.y, 0)).normalized()
    F.t = Vector((0, 0, 1)).cross(F.n)
    return F


HERO_CLIPS = os.path.join(CACHE, 'hero_girl_clips.glb')   # same file and pose the Google page uses


def hero(x, y, z, heading):
    """The girl at 1.7 m, Pistol_Idle_Loop frame 0, facing `heading` (forward measured from her feet, no axis guess)."""
    path = HERO_CLIPS if os.path.exists(HERO_CLIPS) else HERO_GLB
    if not os.path.exists(path):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.22, depth=1.26, location=(x, y, 0.22 + 0.63 + z))
        return
    before = set(bpy.data.objects)
    acts_before = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=path)
    for o in [o for o in bpy.data.objects if o not in before and o.name.startswith('Icosphere')]:
        bpy.data.objects.remove(o, do_unlink=True)
    new = [o for o in bpy.data.objects if o not in before]
    arm = next((o for o in new if o.type == 'ARMATURE'), None)
    sc = bpy.context.scene
    if arm:
        act = next((a for a in bpy.data.actions if 'Pistol_Idle_Loop' in a.name), None)
        if act:
            arm.animation_data_create()
            arm.animation_data.action = act
            try:
                if act.slots and arm.animation_data.action_slot is None:
                    arm.animation_data.action_slot = act.slots[0]
            except AttributeError:
                pass
            sc.frame_set(int(act.frame_range[0]))
        else:   # no clips: bring the arms down from the T-pose
            bpy.context.view_layer.update()
            for side in ('l', 'r'):
                pb = arm.pose.bones.get(f'upperarm_{side}')
                if pb is None:
                    continue
                head = pb.head.copy()
                tail_dir = (pb.tail - pb.head).normalized()
                up_arm = (arm.matrix_world.inverted().to_3x3() @ Vector((0, 0, 1))).normalized()
                axis = tail_dir.cross(-up_arm).normalized()
                pb.matrix = Matrix.Translation(head) @ Matrix.Rotation(math.radians(72), 4, axis) @ Matrix.Translation(-head) @ pb.matrix
                bpy.context.view_layer.update()
    bpy.context.view_layer.update()
    meshes = [o for o in new if o.type == 'MESH' and o.name != 'Pistol']
    zs = [(o.matrix_world @ Vector(c)).z for o in meshes for c in o.bound_box]
    h = max(zs) - min(zs)
    root = arm or meshes[0]
    sf = 1.7 / h
    root.scale = tuple(c * sf for c in root.scale)
    fwd = None
    if arm:
        pf, pball = arm.pose.bones.get('foot_l'), arm.pose.bones.get('ball_l')
        if pf and pball:
            fwd = (arm.matrix_world.to_3x3() @ (pball.head - pf.head))
            fwd.z = 0
    cur = math.degrees(math.atan2(fwd.x, fwd.y)) if fwd is not None and fwd.length > 1e-6 else 180.0
    root.rotation_euler[2] += math.radians(cur - heading)   # CCW rotation lowers the compass bearing
    bpy.context.view_layer.update()
    zs = [(o.matrix_world @ Vector(c)) for o in meshes for c in o.bound_box]
    cx = sum(p.x for p in zs) / len(zs)
    cy = sum(p.y for p in zs) / len(zs)
    root.location = (root.location.x + x - cx, root.location.y + y - cy, root.location.z + z - min(p.z for p in zs))
    log('hero', os.path.basename(path), 'height', round(h * sf, 2), 'facing was', round(cur, 1), '->', heading)


def setup_world_camera(cam_pos, look, near, args, view):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'METAL'
    sc.cycles.device = 'GPU'
    sc.cycles.samples = args['samples']
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.01
    sc.cycles.use_denoising = True
    try:
        sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    sc.cycles.max_bounces = 8
    sc.cycles.diffuse_bounces = 4
    sc.cycles.glossy_bounces = 4
    sc.cycles.sample_clamp_indirect = 8.0
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    sc.render.resolution_percentage = 50 if args['quick'] else 100
    sc.view_settings.view_transform = 'AgX'
    for look_name in ('AgX - Medium High Contrast', 'Medium High Contrast'):
        try:
            sc.view_settings.look = look_name
            break
        except TypeError:
            continue
    sc.view_settings.exposure = args['exposure'] if args['exposure'] is not None else view.get('exposure', 0.0)
    # late afternoon sun from the WSW, warm, 3° disc for soft edges; physical sky for the gradient and the fill
    az, el = math.radians(SUN['az']), math.radians(SUN['el'])
    dvec = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)))
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = SUN['energy']
    sun.data.color = SUN['color']
    sun.data.angle = math.radians(3.0)
    sun.rotation_euler = dvec.to_track_quat('Z', 'Y').to_euler()
    sc.collection.objects.link(sun)
    w = bpy.data.worlds.new('sky')
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    sky = nt.nodes.new('ShaderNodeTexSky')
    sky.sky_type = 'MULTIPLE_SCATTERING'
    sky.sun_disc = False
    sky.sun_elevation = el
    sky.sun_rotation = SUN['sky_rot'](az)
    sky.altitude = 30
    sky.air_density = 1.0
    sky.aerosol_density = 1.6
    nt.links.new(sky.outputs[0], nt.nodes['Background'].inputs[0])
    nt.nodes['Background'].inputs[1].default_value = SUN['sky']
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.angle_y = math.radians(CAM['vfov'])
    cam.data.clip_start = near
    cam.data.clip_end = 2000
    cam.location = cam_pos
    cam.rotation_euler = (look - cam_pos).to_track_quat('-Z', 'Y').to_euler()


# Blender's sky: sun_rotation 0 puts the sun towards +Y? measured once with probe_sky() -> see SUN['sky_rot']
SUN = dict(az=238.0, el=29.0, energy=4.2, color=(1.0, 0.86, 0.70), sky=0.32, sky_rot=lambda az: az)


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    a = dict(view='all', samples=256, quick=False, blend=False, exposure=None, cam=None, phototex=False)
    i = 0
    while i < len(argv):
        k = argv[i]
        if k == '--view':
            a['view'] = argv[i + 1]; i += 1
        elif k == '--samples':
            a['samples'] = int(argv[i + 1]); i += 1
        elif k == '--exposure':
            a['exposure'] = float(argv[i + 1]); i += 1
        elif k == '--quick':
            a['quick'] = True
        elif k == '--cam':   # debug cameras: top (orthographic plan, 60 m) or eye (hero's eyes, 1.6 m)
            a['cam'] = argv[i + 1]; i += 1
        elif k == '--blend':
            a['blend'] = True
        elif k == '--phototex':
            a['phototex'] = True
        i += 1
    if a['quick'] and '--samples' not in argv:
        a['samples'] = 24
    return a


def write_views_json():
    PV.write()


def main():
    args = parse_args()
    os.makedirs(CACHE, exist_ok=True)
    write_views_json()
    data = load_osm()
    names = [n for n in VIEWS if not VIEWS[n].get('extra')] + ['stortorget_upp'] if args['view'] == 'all' else args['view'].split(',')
    for name in names:
        t0 = time.time()
        info = build_view(name, args, data)
        tag = (('_photo' if args['phototex'] else '') + ('_quick' if args['quick'] else '') +
               (f'_{args["cam"]}' if args.get('cam') else ''))
        out = os.path.join(CACHE, f'pilot_{name}_blender{tag}.png')
        sc = bpy.context.scene
        sc.render.filepath = out
        if args['blend']:
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(CACHE, f'pilot_{name}.blend'))
        t1 = time.time()
        bpy.ops.render.render(write_still=True)
        info['render_s'] = round(time.time() - t1, 1)
        info['total_s'] = round(time.time() - t0, 1)
        info['samples'] = args['samples']
        json.dump(info, open(out.replace('.png', '.json'), 'w'), indent=1)
        log(name, json.dumps(info))


if __name__ == '__main__':
    main()
