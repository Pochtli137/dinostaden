"""The Blender side of one block of the inner city (docs/innerstad-bygge.md).

blender/city_build.py loads this file when DINO_REGION_MODULE points at it (tools/innerstad/build_block.py sets it),
in the place of a hand-written blender/region_<id>.py: every block shares this one module and nothing in it knows a
street or a house by name. city_build.py builds the houses with the pilot as in Gamla stan; this module adds

  - the look per house from rules (blender/city_facades.py, fed with the block's own houses.json, which
    tools/innerstad/build_block.py derives from OSM tags and rules: heights, floors, window spacing, colour, roof)
  - ground by surface class from the plan: asphalt carriageways with a granite kerb line, paved pavements, setts,
    grass, gravel, forest floor, planks; cut in 4 m cells so that the terrain shader has vertices to lift
  - trees where OSM has them and where the plan filled parks and woods (low-poly, no lightmap)
  - barriers from OSM (walls, retaining walls, fences, hedges) as plain boxes
  - the light: DINO_BLOCK_LIGHT=ground (default) gives one lightmap per tile, on the ground only, and every house,
    tree and barrier of the tile in one object without lightmap, with the material slots merged by texture;
    DINO_BLOCK_LIGHT=full keeps city_build.py's tiers and lightmaps as in Gamla stan (for comparison)

No hand-made ingredient: no landmarks, no interiors, no photo textures.
"""
import json
import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, 'blender', 'landmarks'))

MODE = os.environ.get('DINO_BLOCK_LIGHT') or 'ground'
STATS = dict(mode=MODE, trees=0, tree_tris=0, barriers_m=0.0, ground={}, walls={}, merged_slots=0, empty_ground=0, slot_tris={},
             windows=0)
WINDOWS = os.environ.get('DINO_BLOCK_WINDOWS') or 'light'
P = LS = LM = KIT = CF = None
PLANJ = CJ = TILE = None
UP = Vector((0, 0, 1))

# export materials this module adds: (SPEC, albedo scale for the game when the texture is a detail map)
NEW_SPEC = {
    'ground_grass': (dict(tex='grass_diff', tile=3.0, color=(1, 1, 1), rough=0.9, rgb=True), None),
    'ground_gravel': (dict(tex='gravel_diff', tile=2.5, color=(1, 1, 1), rough=0.9, rgb=True), None),
    'ground_planks': (dict(tex='planks_diff', tile=2.0, color=(1, 1, 1), rough=0.8, rgb=True), None),
    'ground_forest': (dict(tex='forest_diff', tile=3.0, color=(1, 1, 1), rough=0.95, rgb=True), None),
    'ground_paving': (dict(tex='sidewalk_setts', tile=2.0, color=(1, 1, 1), rough=0.85, rgb=True), None),
    'ground_kerb': (dict(tex='kerb_granite', tile=1.0, color=(1, 1, 1), rough=0.8, rgb=True), None),
    'leaves': (dict(tex='stone_detail', tile=1.4, attr='tint', seed=True, rough=0.9), 1.4),
    'bark': (dict(tex='wood_detail', tile=1.2, attr='trim', seed=True, rough=0.9), 1.3),
}
GROUND_KEY = {'grass': 'ground_grass', 'gravel': 'ground_gravel', 'asphalt': 'ground_asphalt', 'setts': 'ground_setts',
              'planks': 'ground_planks', 'forest': 'ground_forest', 'paving': 'ground_paving', 'kerb': 'ground_kerb'}
GROUND_ORDER = ('planks', 'kerb', 'asphalt', 'setts', 'paving', 'gravel', 'forest', 'grass')
# material slots that share a texture become one slot (one draw call): the colour is in the vertex colours already
MERGE = {'rustic': 'plaster', 'trim': 'plaster', 'plinth': 'stone',
         'leaves': 'stone', 'bark': 'door', 'benchwood': 'frame',
         'shopframe': 'frame', 'metal': 'frame', 'roofmetal': 'frame', 'gold': 'frame', 'bronze': 'frame',
         'signboard': 'frame', 'fabric': 'frame', 'lampglass': 'frame', 'enamel': 'frame', 'white': 'frame'}
LEAF_GREENS = [(0.27, 0.40, 0.16), (0.30, 0.43, 0.17), (0.24, 0.36, 0.15), (0.33, 0.44, 0.19), (0.28, 0.38, 0.13)]
BARRIER = {   # kind -> (half width m, height m, kit material)
    'wall': (0.18, 1.3, 'stone'), 'retaining_wall': (0.25, 1.1, 'stone'), 'fence': (0.03, 1.2, 'metal'),
    'hedge': (0.4, 1.2, 'leaves'), 'cliff': (0.0, 0.0, None), 'guard_rail': (0.0, 0.0, None)}


def report():
    return dict(STATS)


def bx(mb, c, ax, hx, hy, z0, z1, mat, top=True, bottom=False):
    KIT.box(mb, c, ax, None, hx, hy, z0, z1, mat, top, bottom)


# ================================================================ install
def install(P_, LS_, LM_, planj, cj, tile, args):
    global P, LS, LM, KIT, CF, PLANJ, CJ, TILE
    P, LS, LM, PLANJ, CJ, TILE = P_, LS_, LM_, planj, cj, tile
    import kit as KIT_
    import city_facades as CF_
    KIT, CF = KIT_, CF_
    cache = os.path.dirname(args['out'])           # blender/cache/regions/<block>/
    # ---- materials
    for k, (sp, alb) in NEW_SPEC.items():
        LS.SPEC[k] = sp
        if alb:
            LS.ALBEDO_SCALE[k] = alb
    for k in ('leaves', 'bark'):
        if k not in KIT.MATKEYS:
            KIT.MATKEYS.append(k)
            KIT.K[k] = len(KIT.MATKEYS) - 1
    _ensure = KIT.ensure_mats

    def ensure_mats():
        _ensure()
        for k in ('leaves', 'bark'):
            m = P.MATS.get(k)
            try:
                ok = m is not None and m.name is not None
            except ReferenceError:
                ok = False
            if not ok:
                P.MATS[k] = bpy.data.materials.new(k)
    KIT.ensure_mats = ensure_mats
    try:
        json.dump({k: alb for k, (sp, alb) in NEW_SPEC.items() if alb}, open(os.path.join(cache, 'albedo_scale.json'), 'w'))
    except OSError:
        pass
    # ---- the look per house from rules: city_facades.py with the block's houses.json in the place of Gamla stan's
    CF.UT = cache
    CF.MEASURED = os.path.join(cache, 'no_measured_colours.json')      # Gamla stan's measured colours are not this block's
    CF.PHOTO_SRC = os.path.join(cache, 'no_phototex')                   # no photo textures
    CF.install(P, LS, PLANJ, tile, args['assets'])
    _setup = P.mass_setup

    def mass_setup(m, rng, all_polys):
        _setup(m, rng, all_polys)
        if m.shape in ('pyramidal', 'dome', 'round', 'onion', 'pyramid', 'cone', 'mansard', 'gambrel', 'half-hipped'):
            m.shape = 'hipped'
        elif m.shape in ('skillion', 'lean_to', 'saltbox'):
            m.shape = 'gabled'
        if 'roof:shape' not in m.tags and 'roof:height' not in m.tags:
            # the pilot's 40 to 50 degrees is Gamla stan's; the inner city's sheet-metal roofs are low (a rule)
            m.pitch = math.radians(24 + 8 * CF.hval('pitch', m.oid))
    P.mass_setup = mass_setup
    if WINDOWS == 'light':
        P.window_frame = window_frame
        _fbox = P.fbox

        def fbox(mb, F, u0, u1, z0, z1, d0, d1, mat, skip_back=True):
            # a band thinner than 5 cm (window surrounds, quoins, the plinth's face) is its front only: 2 triangles for 10
            if skip_back and abs(d1 - d0) <= 0.05:
                P.quad(mb, [F.p(u0, z0, d1), F.p(u1, z0, d1), F.p(u1, z1, d1), F.p(u0, z1, d1)], mat,
                       [(u0, z0), (u1, z0), (u1, z1), (u0, z1)], F.n)
                return
            _fbox(mb, F, u0, u1, z0, z1, d0, d1, mat, skip_back)
        P.fbox = fbox
    # ---- brick where OSM says so; the plinth colour per house (city_build.py calls post_objects only for Gamla stan)
    from shapely.geometry import Polygon as _Poly
    wall_of = {}
    outl = [(_Poly(o['poly']).buffer(0.5), o['tags']) for o in PLANJ['outlines']]
    for o in PLANJ['outlines'] + PLANJ['parts']:
        tg = dict(o['tags'])
        if 'building:part' in tg and not tg.get('building:material'):
            rp = _Poly(o['poly']).representative_point()
            tg = dict(next((t for g, t in outl if g.contains(rp)), {}), **tg)
        if (tg.get('building:material') or '').lower() == 'brick':
            wall_of[o['id']] = 'brick'
    for k, pcs in PLANJ.get('carved', {}).items():
        for pc in pcs:
            if int(k) in wall_of:
                wall_of[pc['id']] = wall_of[int(k)]
    _conv = LS.convert_object

    def convert_object(ob):
        n = ob.name.split('.')[0]
        if n[0] == 'b' and n[1:].lstrip('-').isdigit():
            CF.post_objects(P, [ob])
            key = wall_of.get(int(n[1:]))
            if key:
                KIT.ensure_mats()
                for i, m in enumerate(ob.data.materials):
                    if m is not None and m.name.split('.')[0] in ('plaster', 'rustic'):
                        ob.data.materials[i] = P.MATS[key]
                STATS['walls'][n] = key
        return _conv(ob)
    LS.convert_object = convert_object
    # ---- ground, trees and barriers
    LS.build_ground = build_ground
    def attach(tile_, S_buf, near, masses, optional=(), towers_separate=False):
        return extras(tile_)          # no hand-built landmark in a block: Gamla stan's registry is not asked
    LM.attach = attach
    LM.ground_cuts = lambda: []
    LM.occluder_blocks = lambda tile_id: []
    # ---- the light
    if MODE != 'full':
        _split = LS.split_tiers
        _join = LS.join

        def split_tiers(ob, S_buf, near, tree, masses):
            """The slice's culling (underground faces, party walls, frames out of reach), then one object again."""
            name = ob.name
            parts = [p for p in _split(ob, S_buf, near, tree, masses).values()]
            if not parts:
                return {}
            return {'hi': _join(parts, name + '_all')}

        def join(objs, name):
            ob = _join(objs, name)
            if not name.startswith('tmp_'):
                merge_slots(ob)
            return ob
        LS.split_tiers = split_tiers
        LS.join = join


def window_frame(mb, F, u0, u1, z0, z1, dr, rng):
    """A window in 12 triangles in the place of the pilot's about 170 (its frame, two sashes and glazing bars as
    boxes): one pane of glass, the frame as four flat strips and a mullion. A block has hundreds of windows a tile."""
    fw = 0.085
    d = -dr - 0.04
    fm = P.S['frame']
    for a0, a1, b0, b1 in ((u0, u0 + fw, z0, z1), (u1 - fw, u1, z0, z1), (u0 + fw, u1 - fw, z0, z0 + fw),
                           (u0 + fw, u1 - fw, z1 - fw, z1), ((u0 + u1) / 2 - 0.04, (u0 + u1) / 2 + 0.04, z0 + fw, z1 - fw)):
        P.quad(mb, [F.p(a0, b0, d), F.p(a1, b0, d), F.p(a1, b1, d), F.p(a0, b1, d)], fm, P.rect(a0, b0, a1, b1), F.n)
    pts = [F.p(u0 + fw, z0 + fw, d - 0.02), F.p(u1 - fw, z0 + fw, d - 0.02), F.p(u1 - fw, z1 - fw, d - 0.02), F.p(u0 + fw, z1 - fw, d - 0.02)]
    mb.face(pts, P.S['glass'], P.rect(u0, z0, u1, z1), [P.hag_of(q) for q in pts])
    P.PANE.append((len(mb.f) - 1, rng.random()))
    STATS['windows'] += 1


def merge_slots(ob):
    """Material slots with the same texture become one (MERGE): the colours are vertex colours after convert_object."""
    me = ob.data
    names = [m.name.split('.')[0] if m is not None else 'frame' for m in me.materials]
    if not names:
        return
    new, lut = [], []
    for n in names:
        key = MERGE.get(n, n)
        if key not in LS.SPEC:
            key = 'frame'
        if key not in new:
            new.append(key)
        lut.append(new.index(key))
    mi = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('material_index', mi)
    mi = np.clip(mi, 0, len(lut) - 1)
    lt = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('loop_total', lt)
    for i, n in enumerate(names):            # triangles per slot before the merge, for the report
        t = int((lt[mi == i] - 2).sum())
        if t:
            STATS['slot_tris'][n] = STATS['slot_tris'].get(n, 0) + t
    mi = np.array(lut, np.int32)[mi]
    used = sorted(set(int(v) for v in np.unique(mi)))
    remap = np.full(len(new) + 1, 0, np.int32)
    for i, u in enumerate(used):
        remap[u] = i
    mi = remap[mi]
    me.materials.clear()                      # clearing the slots resets the indices: set them afterwards
    for u in used:
        me.materials.append(LS.export_mat(new[u]))
    me.polygons.foreach_set('material_index', mi)
    STATS['merged_slots'] += len(names) - len(used)
    me.update()


# ================================================================ ground
_CLIP = {}


def _tile_sq():
    from shapely.geometry import box
    return box(TILE['x0'], -TILE['z1'], TILE['x1'], -TILE['z0'])


def clip_plan():
    """The plan's land and surfaces clipped to the tile's square (plus 2 m), once per tile."""
    from shapely.geometry import Polygon
    from shapely.ops import unary_union
    if _CLIP:
        return _CLIP
    zone = _tile_sq().buffer(2.0, join_style=2)
    land = []
    for rings in PLANJ['land']:
        g = Polygon(rings[0], rings[1:])
        g = g if g.is_valid else g.buffer(0)
        if g.intersects(zone):
            land.append(g.intersection(zone))
    _CLIP['land'] = unary_union(land) if land else Polygon()
    surf = {}
    for kind, polys in PLANJ['surfaces'].items():
        gs = []
        for rings in polys:
            g = Polygon(rings[0], rings[1:])
            g = g if g.is_valid else g.buffer(0)
            if g.intersects(zone):
                gs.append(g.intersection(zone))
        if gs:
            surf[kind] = unary_union(gs)
    _CLIP['surf'] = surf
    return _CLIP


def build_ground(name, poly, vlg_zone=None, asph_zone=None):
    """Flat ground at z = 0 per surface class, UVs in texture tiles, cut in 4 m cells (vertices for the terrain
    shader). What no class covers is paving. The ground no street reaches (`_ground_hi`: closed courtyards) is
    gravel, one material. DINO_BLOCK_LIGHT=full: one lightmap island per cell, as the slice's build_ground."""
    import bmesh
    from mathutils import geometry as mg
    from shapely.ops import unary_union
    C = clip_plan()
    poly = poly.intersection(C['land'])
    zones = []
    if name.endswith('_ground_hi'):
        if not poly.is_empty:
            zones.append(('gravel', poly))
    else:
        covered = []
        for kind in GROUND_ORDER:
            g = C['surf'].get(kind)
            if g is None:
                continue
            part = poly.intersection(g)
            covered.append(g)
            if not part.is_empty and part.area > 0.01:
                zones.append((kind, part))
        rest = poly.difference(unary_union(covered)) if covered else poly
        if not rest.is_empty and rest.area > 0.01:
            zones.append(('paving', rest))
    keys = []
    mb = P.MB()
    n_faces = 0
    for kind, part in zones:
        key = GROUND_KEY[kind]
        if key not in keys:
            keys.append(key)
        mi = keys.index(key)
        tile = LS.SPEC[key]['tile']
        for g in (part.geoms if hasattr(part, 'geoms') else [part]):
            if g.geom_type != 'Polygon':
                continue
            for c in LS.grid_cells(g):
                loops = [[Vector((x, y, 0)) for x, y in list(c.exterior.coords)[:-1]]]
                loops += [[Vector((x, y, 0)) for x, y in list(h.coords)[:-1]] for h in c.interiors]
                flat = [q for lp in loops for q in lp]
                for tri in mg.tessellate_polygon(loops):
                    pts = [flat[i] for i in tri]
                    if (pts[1] - pts[0]).cross(pts[2] - pts[0]).z < 0:
                        pts = pts[::-1]
                    mb.face(pts, mi, [(p.x / tile, p.y / tile) for p in pts], [0, 0, 0])
                    n_faces += 1
        STATS['ground'][kind] = round(STATS['ground'].get(kind, 0.0) + part.area, 1)
    if not n_faces:
        # city_build.py asked for ground where the tile has only water: one hidden sliver under the tile's corner
        STATS['empty_ground'] += 1
        keys = ['ground_gravel']
        x, y = TILE['x0'] + 1.0, -TILE['z0'] - 1.0
        pts = [Vector((x, y, -0.05)), Vector((x + 0.2, y, -0.05)), Vector((x, y + 0.2, -0.05))]
        mb.face(pts, 0, [(0, 0), (0.1, 0), (0, 0.1)], [0, 0, 0])
    ob = mb.build(name, [LS.export_mat(k) for k in keys])
    me = ob.data
    if 'hag' in me.attributes:
        me.attributes.remove(me.attributes['hag'])
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    ca.data.foreach_set('color', np.ones(len(me.loops) * 4, np.float32))
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    if MODE == 'full':
        on_line = lambda v: (abs(v / 4.0 - round(v / 4.0)) < 1e-4)
        cut = [e for e in bm.edges if (on_line(e.verts[0].co.x) and on_line(e.verts[1].co.x) and
                                       abs(e.verts[0].co.x - e.verts[1].co.x) < 1e-4) or
               (on_line(e.verts[0].co.y) and on_line(e.verts[1].co.y) and abs(e.verts[0].co.y - e.verts[1].co.y) < 1e-4)]
        bmesh.ops.split_edges(bm, edges=cut)
    bm.to_mesh(me)
    bm.free()
    return ob


# ================================================================ trees and barriers
ICO = None


def _ico(sub=1):
    t = (1 + 5 ** 0.5) / 2
    V = [Vector(v).normalized() for v in [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t),
                                         (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]]
    F = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8),
         (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    for _ in range(sub):
        mid = {}

        def m(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid:
                V.append(((V[a] + V[b]) / 2).normalized())
                mid[k] = len(V) - 1
            return mid[k]
        F2 = []
        for a, b, c in F:
            ab, bc, ca = m(a, b), m(b, c), m(c, a)
            F2 += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        F = F2
    return V, F


def tree_part(t):
    """One tree: a tapered trunk and two or three lumpy crown blobs (invented shapes; the position is the plan's)."""
    global ICO
    if ICO is None:
        ICO = _ico(1)
    rng = random.Random(t['seed'])
    x, y = t['p']
    h, cr = t['h'], t['crown']
    part = KIT.Part(f"tree_{t['seed']}", tint=rng.choice(LEAF_GREENS), trim=(0.30, 0.25, 0.20))
    mb = part.mb
    r0 = 0.16 + 0.02 * h
    th = h - cr * 1.3
    KIT.lathe(mb, (x, y), [(r0 * 1.25, -0.2), (r0, 0.6), (r0 * 0.5, th + cr * 0.4)], 6, KIT.K['bark'], rot=rng.random(), cap_top=False)
    V, F = ICO
    centres = [(0.0, 0.0, h - cr, cr)]
    for k in range(rng.randint(1, 2)):
        a = rng.uniform(0, 2 * math.pi)
        rr = cr * rng.uniform(0.5, 0.75)
        centres.append((math.cos(a) * cr * 0.6, math.sin(a) * cr * 0.6, h - cr * rng.uniform(1.1, 1.5), rr))
    for cx, cy, cz, rr in centres:
        sq = rng.uniform(0.75, 0.95)
        jit = [1 + rng.uniform(-0.18, 0.18) for _ in V]
        pts = [Vector((x + cx + v.x * rr * j, y + cy + v.y * rr * j, cz + v.z * rr * sq * j)) for v, j in zip(V, jit)]
        c = Vector((x + cx, y + cy, cz))
        for a, b, c3 in F:
            tri = [pts[a], pts[b], pts[c3]]
            KIT.face(mb, tri, KIT.K['leaves'], (tri[0] + tri[1] + tri[2]) / 3 - c)
            STATS['tree_tris'] += 1
    return part


def tile_trees(tile, margin=0.0):
    return [t for t in PLANJ['trees'] if tile['x0'] - margin <= t['p'][0] < tile['x1'] + margin and
            tile['z0'] - margin <= -t['p'][1] < tile['z1'] + margin]


def barrier_part(tile):
    """OSM's walls, retaining walls, fences and hedges inside the tile as plain boxes (heights from OSM, else a rule)."""
    from shapely.geometry import LineString
    sq = _tile_sq()
    part = KIT.Part('barriers', tint=(0.25, 0.37, 0.15))
    n = 0
    for b in PLANJ.get('barriers', []):
        hw, h, mat = BARRIER.get(b['kind'], (0.0, 0.0, None))
        if not mat:
            continue
        h = min(2.6, b.get('h') or h)
        ln = LineString(b['line']).intersection(sq)
        for g in (ln.geoms if hasattr(ln, 'geoms') else [ln]):
            if g.geom_type != 'LineString' or g.length < 0.2:
                continue
            cs = list(g.coords)
            for (xa, ya), (xb, yb) in zip(cs, cs[1:]):
                A, B = Vector((xa, ya)), Vector((xb, yb))
                L = (B - A).length
                if L < 0.05:
                    continue
                bx(part.mb, ((A + B) / 2).to_tuple(), (B - A) / L, L / 2, hw, 0.0, h, KIT.K[mat])
                STATS['barriers_m'] += L
                n += 1
    return part if n else None


def extras(tile):
    """The tile's trees and barriers as one object without lightmap (it joins the houses' object in city_build.py)."""
    import bmesh
    tid = tile['id']
    objs = []
    for t in tile_trees(tile):
        ob = tree_part(t).build(seed=(t['seed'] % 1000) / 100.0)
        if ob is not None:
            LS.convert_object(ob)
            objs.append(ob)
            STATS['trees'] += 1
    bp = barrier_part(tile)
    if bp is not None:
        ob = bp.build(seed=0.5)
        if ob is not None:
            LS.convert_object(ob)
            objs.append(ob)
    if not objs:
        return []
    j = LS.join(objs, f'tmp_{tid}_extras')
    bm = bmesh.new()       # weld the crowns (the kit gives every face its own corners)
    bm.from_mesh(j.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(j.data)
    bm.free()
    return [('hi', j)]


def bake_occluders(tile):
    """For the bake only: the crowns of the trees just outside the tile (else a hard edge in the shade at the border)."""
    import bmesh
    from mathutils import Matrix
    ts = [t for t in tile_trees(tile, 25.0) if not (tile['x0'] <= t['p'][0] < tile['x1'] and tile['z0'] <= -t['p'][1] < tile['z1'])]
    if not ts:
        return []
    bm = bmesh.new()
    for t in ts:
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=t['crown'], matrix=Matrix.Translation((t['p'][0], t['p'][1], t['h'] - t['crown'])))
    me = bpy.data.meshes.new('occluder_trees')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('occluder_trees', me)
    bpy.context.scene.collection.objects.link(ob)
    m = bpy.data.materials.new('occluder_trees')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*P.lin((0.28, 0.40, 0.16)), 1)
    me.materials.append(m)
    return [ob]
