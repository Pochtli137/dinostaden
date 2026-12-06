"""Skeppsholmen's own parts for blender/city_build.py (DINO_REGION=skeppsholmen, docs/skeppsholmen.md).

city_build.py builds the houses with the pilot as in Gamla stan. This module, installed per tile, adds what Gamla stan
does not have:
  - ground by surface (tools/slice/build_region.py 'surfaces'): grass, gravel, asphalt, setts, planks, forest floor and
    the farm's soil, Poly Haven textures (CC0), in place of the slice's setts
  - trees (OSM's, the woods and the parks filled), low-poly crowns with a coarse lightmap (the 'mid' tier)
  - landmarks with the landmark kit (blender/landmarks/kit.py): Skeppsholmskyrkan (Eric Ericsonhallen) with its drum,
    dome and lantern, Kastellet, af Chapman (hull, masts and yards from OSM's outline, the rest invented)
  - the farm (Kim's invention): the houses are the pilot's with board siding, plus fences, the ploughed field's
    furrows, round bales and a trough
  - roofs as OSM says (roof:colour, pyramidal and dome parts as hipped roofs), Gamla stan's hipped roofs
  - interiors for the farm: a kitchen with a baking oven, a barn with hay and stalls

Everything is placed from the plan (blender/cache/regions/skeppsholmen/city_plan.json); measures not in OSM are marked
as invented.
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
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(HERE, 'landmarks'))

STATS = dict(trees=0, tree_tris=0, fences_m=0.0, furrows=0, ground={}, landmarks=[])
P = LS = LM = KIT = INT = None
PLANJ = CJ = None
TILE = None
UP = Vector((0, 0, 1))

# new export materials: (SPEC, albedo scale for the game when the texture is a detail map)
NEW_SPEC = {
    'ground_grass': (dict(tex='grass_diff', tile=3.0, color=(1, 1, 1), rough=0.9, rgb=True), None),
    'ground_gravel': (dict(tex='gravel_diff', tile=2.5, color=(1, 1, 1), rough=0.9, rgb=True), None),
    'ground_soil': (dict(tex='soil_diff', tile=3.0, color=(1, 1, 1), rough=0.95, rgb=True), None),
    'ground_planks': (dict(tex='planks_diff', tile=2.0, color=(1, 1, 1), rough=0.8, rgb=True), None),
    'ground_forest': (dict(tex='forest_diff', tile=3.0, color=(1, 1, 1), rough=0.95, rgb=True), None),
    'boards': (dict(tex='boards_detail', tile=2.0, attr='tint', seed=True, rough=0.85), 1.3),
    'leaves': (dict(tex='stone_detail', tile=1.4, attr='tint', seed=True, rough=0.9), 1.4),
    'bark': (dict(tex='wood_detail', tile=1.2, attr='trim', seed=True, rough=0.9), 1.3),
    'fencewood': (dict(tex='wood_detail', tile=1.0, attr='door', seed=True, rough=0.85), 1.3),
    'hay': (dict(tex='wood_detail', tile=0.5, attr='fabric', seed=True, rough=0.95), 1.3),
}
GROUND_KEY = {'grass': 'ground_grass', 'gravel': 'ground_gravel', 'asphalt': 'ground_asphalt', 'setts': 'ground_setts',
              'planks': 'ground_planks', 'soil': 'ground_soil', 'forest': 'ground_forest'}
FARM_TINT = None


def lin(c):
    return P.lin(c)


def bx(mb, c, ax, hx, hy, z0, z1, mat, top=True, bottom=False):
    """kit.box with the plan axis only (its ay argument is unused)."""
    KIT.box(mb, c, ax, None, hx, hy, z0, z1, mat, top, bottom)


def report():
    return dict(STATS)


# ================================================================ install
def install(P_, LS_, LM_, planj, cj, tile, args):
    global P, LS, LM, KIT, INT, PLANJ, CJ, TILE, FARM_TINT
    P, LS, LM, PLANJ, CJ, TILE = P_, LS_, LM_, planj, cj, tile
    import kit as KIT_
    KIT = KIT_
    INT = LS.INT
    FARM_TINT = {int(v) for v in PLANJ['farm']['houses'].values()}
    # materials
    for k, (sp, alb) in NEW_SPEC.items():
        LS.SPEC[k] = sp
        if alb:
            LS.ALBEDO_SCALE[k] = alb
    for k in NEW_SPEC:
        if k not in KIT.MATKEYS:
            KIT.MATKEYS.append(k)
            KIT.K[k] = len(KIT.MATKEYS) - 1
    _ensure = KIT.ensure_mats

    def ensure_mats():
        _ensure()
        for k in NEW_SPEC:
            m = P.MATS.get(k)
            try:
                ok = m is not None and m.name is not None
            except ReferenceError:
                ok = False
            if not ok:
                P.MATS[k] = bpy.data.materials.new(k)
    KIT.ensure_mats = ensure_mats
    json.dump({k: alb for k, (sp, alb) in NEW_SPEC.items() if alb},
              open(os.path.join(os.path.dirname(args['out']), 'albedo_scale.json'), 'w'))
    # roofs
    import city_roofs as CR
    CR.install_hips(P)
    _setup = P.mass_setup

    def mass_setup(m, rng, all_polys):
        _setup(m, rng, all_polys)
        if m.shape in ('pyramidal', 'dome', 'round', 'onion', 'pyramid'):
            m.shape = 'hipped'      # Moderna museet's skylights, the lanterns: a hip on a square is a pyramid
        elif m.shape == 'skillion':
            m.shape = 'gabled'
    P.mass_setup = mass_setup
    roof_cols = {int(k): tuple(v) for k, v in PLANJ.get('roof_colours', {}).items()}

    def mass_hook(m):
        rc = roof_cols.get(m.oid) or roof_cols.get(m.parent)
        name = (m.tags.get('roof:colour') or '').lower()
        if name in ('black', 'grey', 'gray', 'darkgrey', 'darkgray') or (rc and sum(rc) < 0.8):
            m.roof_kind, m.roof_col = 'metal', (0.07, 0.07, 0.075)
        elif name == 'green':
            m.roof_kind, m.roof_col = 'metal', (0.28, 0.46, 0.39)      # copper
        elif name in ('red', 'brown', 'darkred') or (rc and rc[0] > rc[2] + 0.15):
            m.roof_kind, m.roof_col = 'tile', (1.0, 0.92, 0.88)
        if m.parent in FARM_TINT or m.oid in FARM_TINT:
            # the farm (invented): falu red board siding, white corners and frames, plain ground floor
            m.rustic = m.quoins = m.hoods = m.surrounds = False
            m.string_course = False
            m.p_shop = 0.0
            m.ww, m.pier = 0.9, 1.9
            if m.oid == int(PLANJ['farm']['houses']['farmhouse']):
                m.roof_kind, m.roof_col = 'tile', (1.0, 0.92, 0.88)
            else:
                m.roof_kind, m.roof_col = 'metal', (0.20, 0.20, 0.21)
    _prev = P.HOOKS.get('mass')

    def hook(m):
        if _prev:
            _prev(m)
        mass_hook(m)
    P.HOOKS['mass'] = hook
    # walls as OSM says: building:material brick (Byggnadsdepartementet, Skridskopaviljongen) in brick, wood and the
    # brown single-storey outhouses (Uthuslängorna, Kolskjulet) and the farm in board siding; the plaster slot of
    # the house's objects is swapped before the export materials
    from shapely.geometry import Polygon as _Poly
    wall_of = {}
    outl = [(o['id'], _Poly(o['poly']).buffer(0.5), o['tags']) for o in PLANJ['outlines']]
    for o in PLANJ['outlines'] + PLANJ['parts']:
        tg = dict(o['tags'])
        if 'building:part' in tg:
            rp = _Poly(o['poly']).representative_point()
            own = next((t for i, g, t in outl if g.contains(rp)), {})
            tg = dict(own, **tg)
        mat = (tg.get('building:material') or '').lower()
        lv = tg.get('building:levels')
        if mat == 'brick':
            wall_of[o['id']] = 'brick'
        elif mat == 'wood' or (tg.get('building:colour') == 'brown' and lv in ('1', None)):
            wall_of[o['id']] = 'boards'
    for i in FARM_TINT:
        wall_of[i] = 'boards'
    for k, pcs in PLANJ.get('carved', {}).items():
        for pc in pcs:
            if int(k) in wall_of:
                wall_of[pc['id']] = wall_of[int(k)]
    STATS['walls'] = {}
    _conv = LS.convert_object

    def convert_object(ob):
        n = ob.name.split('.')[0]
        if n[0] == 'b' and n[1:].lstrip('-').isdigit() and int(n[1:]) in wall_of:
            KIT.ensure_mats()
            key = wall_of[int(n[1:])]
            for i, m in enumerate(ob.data.materials):
                if m is not None and m.name.split('.')[0] in ('plaster', 'rustic'):
                    ob.data.materials[i] = P.MATS[key]
            STATS['walls'][n] = key
        return _conv(ob)
    LS.convert_object = convert_object
    # ground
    LS.build_ground = build_ground
    # landmarks, and the per-tile trees, fences and farm things through the landmark machinery
    # the landmarks replace their OSM houses, and are built whole in extras() below (not through the slice's tiers:
    # the dome and the castle's towers stand above 5 m in plain sight, and the 'hi' tier has no lightmap)
    LM.REPLACED |= {i for e in LANDMARKS.values() for i in e['osm']}
    LS.BUILD_IDS -= LM.REPLACED
    _attach = LM.attach

    def attach(tile_, S_buf, near, masses, optional=(), towers_separate=False):
        out = _attach(tile_, S_buf, near, masses, optional, towers_separate)
        out += extras(tile_, S_buf, near, masses)
        return out
    LM.attach = attach
    # interiors: the farm's kitchen and barn
    INT.WALLS.update(kok=(0.93, 0.89, 0.80), lada=(0.62, 0.42, 0.28))
    INT.FLOORS.update(kok=('door', (0.66, 0.50, 0.33)), lada=('door', (0.55, 0.43, 0.30)))
    _furn = INT.furniture

    def furniture(it, rng, kind):
        typ = it.f['type']
        w, d, h = it.w, it.d, it.h
        hw, hd = w / 2, d / 2
        if typ == 'oven':        # a baking oven of whitewashed brick with an iron door (invented)
            it.box(-hw, hw, -hd, hd, 0, h - 0.3, 'white', (0.90, 0.88, 0.82))
            it.box(-hw + 0.08, hw - 0.08, -hd + 0.08, hd - 0.08, h - 0.3, h, 'white', (0.86, 0.84, 0.78))
            it.box(-0.3, 0.3, hd, hd + 0.03, 0.55, 0.95, 'metal', (0.06, 0.06, 0.06), skip=('-y',))
            it.box(-0.15, 0.15, -0.1, 0.15, h, h + 0.9, 'white', (0.88, 0.86, 0.80))      # flue
        elif typ == 'hay':       # bales of hay stacked two high (invented)
            for k, (z0, z1) in enumerate(((0, 0.5), (0.5, 1.0))):
                off = rng.uniform(-0.05, 0.05)
                it.box(-hw + off, hw + off, -hd, hd, z0, z1, 'door', (0.80, 0.68, 0.38))
        elif typ == 'stall':     # a stall's partition: planks between two posts (invented)
            it.box(-hw, hw, -hd, hd, 0.15, h, 'door', (0.45, 0.32, 0.20))
            for sx in (-1, 1):
                it.box(sx * hw - 0.06, sx * hw + 0.06, -0.08, 0.08, 0, h + 0.2, 'door', (0.36, 0.25, 0.15))
        elif kind == 'kok' and typ == 'table_long':   # a scrubbed farm table with two benches (invented)
            it.box(-hw, hw, -hd * 0.55, hd * 0.55, 0.72, 0.78, 'door', (0.62, 0.48, 0.32), skip=())
            for sx in (-1, 1):
                for sy in (-1, 1):
                    it.box(sx * (hw - 0.12) - 0.05, sx * (hw - 0.12) + 0.05, sy * hd * 0.45 - 0.05, sy * hd * 0.45 + 0.05, 0, 0.72, 'door', (0.45, 0.32, 0.2))
                it.box(-hw + 0.1, hw - 0.1, sx * hd * 0.85 - 0.14, sx * hd * 0.85 + 0.14, 0.42, 0.47, 'door', (0.50, 0.36, 0.22), skip=())
                for k in (-1, 1):
                    it.box(k * (hw - 0.3) - 0.04, k * (hw - 0.3) + 0.04, sx * hd * 0.85 - 0.1, sx * hd * 0.85 + 0.1, 0, 0.42, 'door', (0.45, 0.32, 0.2))
            for k in range(rng.randint(2, 4)):   # bowls on the table
                x = rng.uniform(-hw + 0.3, hw - 0.3)
                it.box(x - 0.12, x + 0.12, -0.12, 0.12, 0.78, 0.86, 'white', rng.choice([(0.92, 0.9, 0.85), (0.35, 0.45, 0.65), (0.75, 0.55, 0.35)]), skip=())
        elif kind == 'kok' and typ == 'shelf':        # crockery and jars, not shop goods
            INT.shelving(it, rng, levels=4, frame=(0.55, 0.40, 0.26),
                         goods=[(0.94, 0.93, 0.88), (0.90, 0.88, 0.80), (0.38, 0.48, 0.68), (0.72, 0.52, 0.30), (0.82, 0.78, 0.62)])
        else:
            _furn(it, rng, kind)
    INT.furniture = furniture


# ================================================================ ground
_SURF = {}


def surfaces_in(sq):
    """The plan's surfaces clipped to the tile's square (plus 2 m), once per tile."""
    from shapely.geometry import Polygon
    from shapely.ops import unary_union
    key = tuple(sq.bounds)
    if key in _SURF:
        return _SURF[key]
    zone = sq.buffer(2.0, join_style=2)
    out = {}
    for kind, polys in PLANJ['surfaces'].items():
        gs = []
        for rings in polys:
            g = Polygon(rings[0], rings[1:])
            if g.is_valid and g.intersects(zone):
                gs.append(g.intersection(zone))
        if gs:
            out[kind] = unary_union(gs)
    _SURF[key] = out
    return out


def build_ground(name, poly, vlg_zone=None, asph_zone=None):
    """Flat ground at z = 0 per surface class (tools/slice/build_region.py), UVs in texture tiles, a lightmap island
    per 4 m cell as in the slice's build_ground. What no class covers (the 0.4 m under the walls) is gravel."""
    import bmesh
    from mathutils import geometry as mg
    from shapely.geometry import box
    from shapely.ops import unary_union
    x0, y0, x1, y1 = poly.bounds
    sq = box(TILE['x0'], -TILE['z1'], TILE['x1'], -TILE['z0'])
    S = surfaces_in(sq)
    zones = []
    covered = []
    for kind in ('soil', 'planks', 'setts', 'asphalt', 'gravel', 'forest', 'grass'):
        g = S.get(kind)
        if g is None:
            continue
        part = poly.intersection(g)
        if part.is_empty or part.area < 0.01:
            continue
        zones.append((kind, part))
        covered.append(g)
    rest = poly.difference(unary_union(covered)) if covered else poly
    if not rest.is_empty and rest.area > 0.01:
        zones.append(('gravel', rest))
    keys = []
    mb = P.MB()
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
        STATS['ground'][kind] = round(STATS['ground'].get(kind, 0.0) + part.area, 1)
    ob = mb.build(name, [LS.export_mat(k) for k in keys])
    me = ob.data
    me.attributes.remove(me.attributes['hag'])
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    ca.data.foreach_set('color', np.ones(len(me.loops) * 4, np.float32))
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    on_line = lambda v: (abs(v / 4.0 - round(v / 4.0)) < 1e-4)
    cut = [e for e in bm.edges if (on_line(e.verts[0].co.x) and on_line(e.verts[1].co.x) and
                                   abs(e.verts[0].co.x - e.verts[1].co.x) < 1e-4) or
           (on_line(e.verts[0].co.y) and on_line(e.verts[1].co.y) and abs(e.verts[0].co.y - e.verts[1].co.y) < 1e-4)]
    bmesh.ops.split_edges(bm, edges=cut)
    bm.to_mesh(me)
    bm.free()
    return ob


# ================================================================ trees
def _ico(sub=1):
    """A unit icosphere: vertices and triangles."""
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


ICO = None
LEAF_GREENS = [(0.27, 0.40, 0.16), (0.30, 0.43, 0.17), (0.24, 0.36, 0.15), (0.33, 0.44, 0.19), (0.28, 0.38, 0.13)]


def tree_part(t):
    """One tree: a tapered trunk and three to six lumpy crown blobs (invented shapes, OSM's or a filled position)."""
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
    KIT.lathe(mb, (x, y), [(r0 * 1.25, -0.2), (r0, 0.6), (r0 * 0.78, th * 0.6), (r0 * 0.5, th + cr * 0.4)], 7,
              KIT.K['bark'], rot=rng.random(), cap_top=False)
    V, F = ICO
    nb = rng.randint(3, 6)
    centres = [(0.0, 0.0, h - cr, cr)]
    for k in range(nb - 1):
        a = rng.uniform(0, 2 * math.pi)
        rr = cr * rng.uniform(0.45, 0.75)
        centres.append((math.cos(a) * cr * 0.6, math.sin(a) * cr * 0.6, h - cr * rng.uniform(1.1, 1.6), rr))
    tris = 0
    for cx, cy, cz, rr in centres:
        sq = rng.uniform(0.75, 0.95)
        jit = [1 + rng.uniform(-0.18, 0.18) for _ in V]
        pts = [Vector((x + cx + v.x * rr * j, y + cy + v.y * rr * j, cz + v.z * rr * sq * j)) for v, j in zip(V, jit)]
        c = Vector((x + cx, y + cy, cz))
        for a, b, c3 in F:
            tri = [pts[a], pts[b], pts[c3]]
            KIT.face(mb, tri, KIT.K['leaves'], (tri[0] + tri[1] + tri[2]) / 3 - c)
            tris += 1
    STATS['tree_tris'] += tris
    return part


def tile_trees(tile, margin=0.0):
    out = []
    for t in PLANJ['trees']:
        x, y = t['p']
        if tile['x0'] - margin <= x < tile['x1'] + margin and tile['z0'] - margin <= -y < tile['z1'] + margin:
            out.append(t)
    return out


def bake_occluders(tile):
    """For city_build.py's bake: the neighbour tiles' tree crowns (else a hard edge in the shade at the tile border)."""
    o = neighbour_trees(tile, 25.0)
    return [o] if o is not None else []


def neighbour_trees(tile, margin):
    """The crowns of the trees just outside the tile, as plain blobs for the bake's shade only."""
    import bmesh
    ts = [t for t in tile_trees(tile, margin) if not (tile['x0'] <= t['p'][0] < tile['x1'] and tile['z0'] <= -t['p'][1] < tile['z1'])]
    if not ts:
        return None
    bm = bmesh.new()
    for t in ts:
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=t['crown'],
                                   matrix=__import__('mathutils').Matrix.Translation((t['p'][0], t['p'][1], t['h'] - t['crown'])))
    me = bpy.data.meshes.new('occluder_trees')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('occluder_trees', me)
    bpy.context.scene.collection.objects.link(ob)
    m = bpy.data.materials.new('occluder_trees')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*lin((0.28, 0.40, 0.16)), 1)
    me.materials.append(m)
    return ob


# ================================================================ fences, field, farm things
def fence_part(tile):
    """Post-and-rail fences along the plan's fence runs (invented: 1.2 m, three rails, posts every 2.4 m, grey wood)."""
    from shapely.geometry import LineString, box
    sq = box(tile['x0'], -tile['z1'], tile['x1'], -tile['z0'])
    part = KIT.Part('staket', door=(0.56, 0.52, 0.46))
    mb = part.mb
    n = 0
    for a, b in PLANJ['fences']:
        seg = LineString([a, b]).intersection(sq)
        for g in (seg.geoms if hasattr(seg, 'geoms') else [seg]):
            if g.geom_type != 'LineString' or g.length < 0.05:
                continue
            (xa, ya), (xb, yb) = g.coords[0], g.coords[-1]
            A, B = Vector((xa, ya)), Vector((xb, yb))
            L = (B - A).length
            t = (B - A) / L
            k = max(1, round(L / 2.4))
            for i in range(k + 1):
                p = A + t * (L * i / k)
                bx(mb, (p.x, p.y), t, 0.07, 0.07, 0.0, 1.32, KIT.K['fencewood'])
            for z in (0.38, 0.74, 1.1):
                bx(mb, ((A + B) / 2).to_tuple(), t, L / 2, 0.03, z - 0.05, z + 0.05, KIT.K['fencewood'])
            STATS['fences_m'] += L
            n += 1
    for gt in PLANJ.get('gates', []):   # gate posts, a little taller
        for q in (gt['a'], gt['b']):
            if tile['x0'] <= q[0] < tile['x1'] and tile['z0'] <= -q[1] < tile['z1']:
                bx(mb, (q[0], q[1]), (1, 0), 0.1, 0.1, 0.0, 1.55, KIT.K['fencewood'])
                n += 1
    return part if n else None


def field_part(tile):
    """The ploughed field: furrow ridges 0.75 m apart along the farm's long axis, 0.14 m high (invented)."""
    from shapely.geometry import LineString, Polygon, box
    f = PLANJ['farm'].get('field')
    if not f:
        return None
    sq = box(tile['x0'], -tile['z1'], tile['x1'], -tile['z0'])
    field = Polygon(f).buffer(-0.4)
    zone = field.intersection(sq)
    if zone.is_empty:
        return None
    u = Vector(PLANJ['farm']['u'])
    v = Vector(PLANJ['farm']['v'])
    c = Vector(field.centroid.coords[0])
    R = 200
    part = KIT.Part('aker')
    mb = part.mb
    n = 0
    for k in range(-120, 121):
        o = c + v * (k * 0.75)
        ln = LineString([tuple(o - u * R), tuple(o + u * R)]).intersection(zone)
        for g in (ln.geoms if hasattr(ln, 'geoms') else [ln]):
            if g.geom_type != 'LineString' or g.length < 0.5:
                continue
            A, B = Vector(g.coords[0]), Vector(g.coords[-1])
            for s, w in ((1, 0.27), (-1, 0.27)):
                p0 = A.to_3d() + (v * s * w).to_3d()
                p1 = B.to_3d() + (v * s * w).to_3d()
                q0, q1 = A.to_3d() + UP * 0.14, B.to_3d() + UP * 0.14
                KIT.face(mb, [p0, p1, q1, q0], KIT.K['ground_soil'], (v * s).to_3d() + UP)
            n += 1
    STATS['furrows'] += n
    return part if n else None


def farm_things(tile):
    """Round bales in the yard, a trough in the cow pen (invented)."""
    from shapely.geometry import Polygon
    pens = {p['id']: p for p in CJ['farm']['pens']}
    part = KIT.Part('gardssaker', fabric=(0.80, 0.68, 0.38), door=(0.45, 0.33, 0.22))
    mb = part.mb
    n = 0
    things = []
    yard = Polygon([(x, -z) for x, z in CJ['farm']['yard']])
    yc = yard.centroid
    u = Vector(PLANJ['farm']['u'])
    v = Vector(PLANJ['farm']['v'])
    for k in range(3):
        things.append(('bale', Vector((yc.x, yc.y)) + u * (-12 + k * 1.8) + v * (-14)))
    kp = pens.get('kohagen')
    if kp:
        g = Polygon([(x, -z) for x, z in kp['poly']])
        things.append(('trough', Vector(g.centroid.coords[0]) + u * 20))
    for kind, p in things:
        if not (tile['x0'] <= p.x < tile['x1'] and tile['z0'] <= -p.y < tile['z1']):
            continue
        if kind == 'bale':
            KIT.lathe(mb, (p.x, p.y), [(0.75, 0.0), (0.78, 0.6), (0.75, 1.25), (0.5, 1.32)], 14, KIT.K['hay'])
        else:
            bx(mb, (p.x, p.y), u, 1.2, 0.35, 0.0, 0.55, KIT.K['fencewood'])
        n += 1
    return part if n else None


def extras(tile, S_buf, near, masses):
    """Per tile: fences, furrows and farm things through the slice's tiers; trees in the 'mid' tier (coarse lightmap)."""
    import shapely
    tree = shapely.STRtree([m.poly for m in masses]) if masses else shapely.STRtree([])
    out = []
    tid = tile['id']
    for nm, fn in (('staket', fence_part), ('aker', field_part), ('gard', farm_things)):
        part = fn(tile)
        if part is None:
            continue
        ob = part.build(seed=0.5)
        LS.convert_object(ob)
        j = LS.join([ob], f'{tid}_lm_{nm}')
        if masses:
            for tier, p in LS.split_tiers(j, S_buf, near, tree, masses).items():
                if tier == 'lo':
                    p.name = p.data.name = f'{tid}_lm_{nm}'
                out.append((tier, p))
        else:
            out.append(('lo', j))
    for k, e in LANDMARKS.items():
        if e['osm'][0] in tile['buildings']:
            obs = []
            for part in e['fn']():
                ob = part.build(seed=0.7)
                if ob is not None:
                    LS.convert_object(ob)
                    obs.append(ob)
            out.append(('lo', LS.join(obs, f'{tid}_lm_{k}')))
    ax_, ay_ = SHIP_ANCHOR
    if tile['x0'] <= ax_ < tile['x1'] and tile['z0'] <= -ay_ < tile['z1'] and 'ships' in PLANJ:
        # the hull from the black band under the waterline to the rail, lightmapped whole ('lo'; the slice's tiers would
        # cut it at the street level, z = 0, and leave a gap above the water); masts, yards and stays unlit ('hi')
        hull, spars = af_chapman()
        for part, tier, nm in ((hull, 'lo', f'{tid}_lm_af-chapman'), (spars, 'hi', f'{tid}_lm_af-chapman-riggen')):
            ob = part.build(seed=0.3)
            LS.convert_object(ob)
            out.append((tier, LS.join([ob], nm)))
    ts = tile_trees(tile)
    if ts:
        objs = []
        for t in ts:
            ob = tree_part(t).build(seed=(t['seed'] % 1000) / 100.0)
            LS.convert_object(ob)
            objs.append(ob)
        j = LS.join(objs, f'{tid}_trees_mid')
        # weld the crowns' faces (the kit gives every face its own corners): one lightmap island per blob instead of
        # one per triangle, which left the mid tier's atlas 0.5 % full and the crowns black in patches
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(j.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bm.to_mesh(j.data)
        bm.free()
        STATS['trees'] += len(ts)
        out.append(('mid', j))
    return out


# ================================================================ landmarks
def part_ring(pid):
    for o in PLANJ['parts'] + PLANJ['outlines']:
        if o['id'] == pid:
            return [tuple(c) for c in o['poly'][:-1]]
    raise KeyError(pid)


def centre_radius(ring):
    from shapely.geometry import Polygon
    g = Polygon(ring)
    c = g.centroid
    return (c.x, c.y), math.sqrt(g.area / math.pi)


def skeppsholmskyrkan(low=False):
    """Skeppsholmskyrkan, now Eric Ericsonhallen (OSM 27742094 with parts): a round drum (part 1552271193, r from its
    area), a dome to 25.5 m (roof:height 10), the lantern (part 1552271198, 25.1 to 36.5 m, pyramidal cap 3 m) and four
    arms with low gables (parts 1552271194 to 97, 14 m, roof 1.5 m). White plaster, green copper (OSM roof:colour).
    Windows, cornices and the lantern's openings are invented after the photos (Mapillary, kyrkan_*)."""
    K = KIT.K
    white = (0.93, 0.91, 0.86)
    body = KIT.Part('lm_skeppsholmskyrkan', tint=white, trim=(0.97, 0.96, 0.93), roof=(0.28, 0.46, 0.39), frame=(0.90, 0.90, 0.88))
    mb = body.mb
    (cx, cy), R = centre_radius(part_ring(1552271193))
    drum_top = 15.5
    n = 16
    KIT.lathe(mb, (cx, cy), [(R, 0.0), (R, drum_top)], n, K['plaster'], cap_top=False)
    KIT.lathe(mb, (cx, cy), [(R + 0.05, 0.0), (R + 0.35, 0.0), (R + 0.35, 0.9), (R + 0.05, 0.9)], n, K['plinth'], cap_top=False)
    KIT.lathe(mb, (cx, cy), [(R, drum_top - 0.6), (R + 0.25, drum_top - 0.4), (R + 0.55, drum_top - 0.1), (R + 0.6, drum_top), (R + 0.2, drum_top + 0.25)],
              n, K['trim'], cap_top=False)
    # windows on the drum, 8 round-headed, between the arms (invented)
    ring = [(cx + R * math.cos(2 * math.pi * i / n + math.pi / n), cy + R * math.sin(2 * math.pi * i / n + math.pi / n)) for i in range(n)]
    for i in range(0, n, 2):
        a, b = ring[i], ring[(i + 1) % n]
        W = KIT.Wall(a, b)
        KIT.window(mb, W, W.L / 2, 1.6, 8.6, 3.6, head='arch', depth=0.25, d=0.02, surround=0.18)
    # the dome: 10 m rise, green copper
    dome = [(R + 0.2, drum_top + 0.25)]
    for i in range(1, 9):
        a = math.pi / 2 * i / 8
        dome.append(((R + 0.2) * math.cos(a) * 0.98 + 0.01, drum_top + 0.25 + 9.6 * math.sin(a)))
    (lx, ly), lr = centre_radius(part_ring(1552271198))
    dome[-1] = (lr + 0.3, dome[-1][1])
    KIT.lathe(mb, (cx, cy), dome, n, K['roofmetal'], cap_top=True)
    # the lantern: white with eight arched openings, a copper cap and a gilded ball
    z0 = dome[-1][1]
    KIT.lathe(mb, (lx, ly), [(lr, z0 - 0.2), (lr, z0 + 4.6)], 8, K['plaster'], cap_top=False)
    lring = [(lx + lr * math.cos(2 * math.pi * i / 8 + math.pi / 8), ly + lr * math.sin(2 * math.pi * i / 8 + math.pi / 8)) for i in range(8)]
    for i in range(8):
        W = KIT.Wall(lring[i], lring[(i + 1) % 8])
        KIT.window(mb, W, W.L / 2, 0.8, z0 + 1.2, 2.4, head='arch', depth=0.2, d=0.02)
    KIT.cornice(mb, lring, z0 + 4.6, K['trim'], scale=0.6)
    KIT.lathe(mb, (lx, ly), [(lr + 0.2, z0 + 5.1), (0.25, 36.0), (0.0, 36.1)], 8, K['roofmetal'])
    KIT.sphere(mb, (lx, ly, 36.35), 0.28, K['gold'], n=10, rings=6)
    # the four arms: gabled with pediments towards the outside, round-headed windows (invented sizes)
    for pid in (1552271194, 1552271195, 1552271196, 1552271197):
        rg = part_ring(pid)
        c, ax, hl, hw = KIT.rect_of(rg)
        out = Vector(c) - Vector((cx, cy))
        if abs(out.normalized().dot(ax)) < 0.7:   # the ridge runs out from the drum
            ax = Vector((-ax.y, ax.x))
            hl, hw = hw, hl
        if out.dot(ax) < 0:
            ax = -ax
        eave = 12.5
        bx(mb, (c.x, c.y), ax, hl, hw, 0.0, eave, K['plaster'], top=False)
        KIT.roof(mb, (c.x, c.y), ax, hl, hw, eave, 1.5, K['roofmetal'], kind='gable', gable_mat=K['trim'], over=0.25)
        tip = Vector(c) + ax * hl
        ay = Vector((-ax.y, ax.x))
        W = KIT.Wall(tuple(tip - ay * hw), tuple(tip + ay * hw))
        KIT.window(mb, W, W.L / 2, 1.5, 4.0, 4.4, head='arch', depth=0.25, d=0.02, surround=0.2)
        bx(mb, (tip.x, tip.y), ay, hw + 0.2, 0.3, eave - 0.6, eave, K['trim'])          # the cornice under the pediment
        bx(mb, ((tip - ax * 0.5).x, (tip - ax * 0.5).y), ay, 1.2, 0.6, 0.0, 3.2, K['door'], top=True)   # the door
    STATS['landmarks'].append('skeppsholmskyrkan')
    return [body]


def kastellet(low=False):
    """Kastellet on Kastellholmen (OSM 49744847, parts 440218400, 01, 03): a granite base to 3 m, the red brick body to
    10 m, the tower to 18 m and the flag turret to 22 m (OSM heights), white battlements on each (the photo
    kastellholmen_1401654...); windows invented."""
    K = KIT.K
    base = KIT.Part('lm_kastellet_bas', tint=(0.55, 0.52, 0.48), trim=(0.62, 0.58, 0.54))
    brick = KIT.Part('lm_kastellet', tint=(0.62, 0.24, 0.17), trim=(0.92, 0.91, 0.88), frame=(0.88, 0.88, 0.86))
    outl = part_ring(49744847)
    KIT.prism(base.mb, outl, 0.0, 3.0, K['stone'])
    for pid, z0, z1 in ((440218401, 3.0, 10.0), (440218400, 10.0, 18.0), (440218403, 10.0, 22.0)):
        rg = KIT.ring_ccw(part_ring(pid))
        mb = brick.mb
        KIT.prism(mb, rg, z0, z1, K['brick'], top=True)
        # battlements: a white band and merlons along the top
        KIT.band(mb, rg, z1 - 0.35, z1, 0.12, K['trim'])
        for i in range(len(rg)):
            a, b = Vector(rg[i]), Vector(rg[(i + 1) % len(rg)])
            L = (b - a).length
            if L < 0.8:
                continue
            t = (b - a) / L
            nrm = Vector((t.y, -t.x))
            k = max(1, int(L // 1.3))
            for j in range(k):
                p = a + t * ((j + 0.5) * L / k) + nrm * 0.05
                bx(mb, (p.x, p.y), t, 0.32, 0.22, z1, z1 + 0.65, K['trim'])
            if L > 2.5 and z1 - z0 > 5:     # narrow windows
                W = KIT.Wall(tuple(a), tuple(b))
                for j in range(max(1, int(L // 3.2))):
                    u = (j + 0.5) * L / max(1, int(L // 3.2))
                    KIT.window(mb, W, u, 0.7, z0 + 2.0, 1.5, head='arch', depth=0.25, d=0.0, wall_mat=K['brick'], bars=False)
    STATS['landmarks'].append('kastellet')
    return [base, brick]


def af_chapman(low=False):
    """af Chapman (OSM way 27742012, building=ship): the hull from OSM's outline (74 m), white, with a black band at
    the waterline, the deck in planks 3 m over the quay, three masts with yards and a bowsprit. Heights, yards and the
    deckhouse are invented after the type (a full-rigged ship); the rigging is left out but for the stays."""
    from shapely.geometry import Polygon
    K = KIT.K
    ring = KIT.ring_ccw([tuple(c) for c in PLANJ['ships']['af-chapman']['poly'][:-1]])
    g = Polygon(ring)
    c, ax, hl, hw = KIT.rect_of(ring)
    # the bow is the narrow end
    pts = [Vector(p) for p in ring]
    ends = sorted(pts, key=lambda p: (p - Vector(c)).dot(ax))
    tail, head = ends[0], ends[-1]
    w_head = sum(1 for p in pts if (p - head).length < 6)
    w_tail = sum(1 for p in pts if (p - tail).length < 6)
    if w_head > w_tail:
        ax = -ax
    ay = Vector((-ax.y, ax.x))
    hull = KIT.Part('lm_af_chapman', tint=(0.92, 0.91, 0.88), trim=(0.94, 0.93, 0.90), door=(0.52, 0.38, 0.22), frame=(0.92, 0.9, 0.86))
    mb = hull.mb
    deck_z, rail_z, wl = 3.0, 4.0, -1.35
    inner = [(Vector(c) + (Vector(p) - Vector(c)) * 0.93).to_tuple() for p in ring]
    low_ring = [(Vector(c) + (Vector(p) - Vector(c)) * 0.82).to_tuple() for p in ring]
    n = len(ring)

    def rz(p):
        s_ = (p - Vector(c)).dot(ax) / hl
        return rail_z + 1.3 * min(1.0, s_ * s_)
    for i in range(n):
        j = (i + 1) % n
        a, b = Vector(ring[i]), Vector(ring[j])
        la, lb = Vector(low_ring[i]), Vector(low_ring[j])
        nrm = Vector((b.y - a.y, -(b.x - a.x), 0))
        KIT.face(mb, [la.to_3d() + UP * (wl - 0.6), lb.to_3d() + UP * (wl - 0.6), b.to_3d() + UP * 0.2, a.to_3d() + UP * 0.2], K['metal'], nrm)
        ra, rb = rz(a), rz(b)     # the sheer: the rail rises 1.3 m towards bow and stern
        KIT.face(mb, [a.to_3d() + UP * 0.2, b.to_3d() + UP * 0.2, b.to_3d() + UP * 2.1, a.to_3d() + UP * 2.1], K['plaster'], nrm)
        KIT.face(mb, [a.to_3d() + UP * 2.1, b.to_3d() + UP * 2.1, b.to_3d() + UP * 2.4, a.to_3d() + UP * 2.4], K['metal'], nrm)   # a dark band
        KIT.face(mb, [a.to_3d() + UP * 2.4, b.to_3d() + UP * 2.4, b.to_3d() + UP * rb, a.to_3d() + UP * ra], K['plaster'], nrm)
        ia, ib = Vector(inner[i]), Vector(inner[j])
        KIT.face(mb, [a.to_3d() + UP * ra, b.to_3d() + UP * rb, ib.to_3d() + UP * rb, ia.to_3d() + UP * ra], K['trim'], UP)
        KIT.face(mb, [ib.to_3d() + UP * deck_z, ia.to_3d() + UP * deck_z, ia.to_3d() + UP * ra, ib.to_3d() + UP * rb], K['door'], -nrm)
    KIT.tri_fan_poly(mb, [KIT.ring_ccw(inner)], deck_z, K['ground_planks'])
    # deckhouse aft
    dc = Vector(c) - ax * hl * 0.55
    bx(mb, (dc.x, dc.y), ax, 5.0, 2.6, deck_z, deck_z + 2.3, K['plaster'])
    bx(mb, (dc.x, dc.y), ax, 5.2, 2.8, deck_z + 2.3, deck_z + 2.45, K['door'])
    # masts (fore, main, mizzen) with yards
    spars = KIT.Part('lm_af_chapman_riggen', door=(0.55, 0.42, 0.28), tint=(0.85, 0.82, 0.74))
    sm = spars.mb
    tops = []
    for f, top, yards in ((0.62, 44.0, [(12, 19), (19, 16), (25, 13), (31, 10), (36, 7)]),
                          (0.10, 47.0, [(12, 21), (19, 18), (26, 14), (32, 11), (38, 8)]),
                          (-0.42, 38.0, [(12, 15), (18, 12), (24, 9), (30, 6)])):
        m = Vector(c) + ax * hl * f
        KIT.lathe(sm, (m.x, m.y), [(0.38, deck_z), (0.3, deck_z + top * 0.5), (0.14, deck_z + top)], 8, K['door'])
        for z, L in yards:
            yz = deck_z + z
            a = m + ay * (L / 2)
            b = m - ay * (L / 2)
            bx(sm, (m.x, m.y), ay, L / 2, 0.12, yz - 0.12, yz + 0.12, K['door'])
        tops.append((m, deck_z + top))
    bow = head if (head - Vector(c)).dot(ax) > 0 else tail
    bs0 = bow.to_3d() + UP * (deck_z + 1.0) - ax.to_3d() * 3.0
    bs1 = bow.to_3d() + UP * (deck_z + 5.0) + ax.to_3d() * 12.0
    d = (bs1 - bs0)
    side = ay.to_3d() * 0.15
    upn = d.cross(side).normalized() * 0.15
    for s0, s1 in ((side, upn), (upn, -side), (-side, -upn), (-upn, side)):
        KIT.face(sm, [bs0 + s0, bs1 + s0, bs1 + s1, bs0 + s1], K['door'], s0 + s1)
    # stays: mast tops to the bowsprit and between the masts, thin dark lines
    lines = [(tops[0][0].to_3d() + UP * tops[0][1], bs1), (tops[1][0].to_3d() + UP * tops[1][1], tops[0][0].to_3d() + UP * (tops[0][1] - 6)),
             (tops[2][0].to_3d() + UP * tops[2][1], tops[1][0].to_3d() + UP * (tops[1][1] - 8))]
    for m, top in tops:   # shrouds to both sides
        for s in (1, -1):
            for k in (-1, 0, 1):
                lines.append((m.to_3d() + UP * (top * 0.55), m.to_3d() + ay.to_3d() * s * (hw * 0.95) + ax.to_3d() * k * 1.2 + UP * rail_z))
    for p, q in lines:
        dd = q - p
        sd = dd.cross(UP)
        if sd.length < 1e-6:
            sd = Vector((1, 0, 0))
        sd = sd.normalized() * 0.03
        KIT.face(sm, [p - sd, q - sd, q + sd, p + sd], K['metal'], dd.cross(sd))
        KIT.face(sm, [p + sd, q + sd, q - sd, p - sd], K['metal'], -dd.cross(sd))
    STATS['landmarks'].append('af-chapman')
    return [hull, spars]


LANDMARKS = {
    'skeppsholmskyrkan': dict(name='Skeppsholmskyrkan', osm=[27742094], prio=1, fn=skeppsholmskyrkan),
    'kastellet': dict(name='Kastellet', osm=[49744847], prio=1, fn=kastellet),
}


def _ship_anchor():
    try:
        from shapely.geometry import Polygon
        p = json.load(open(os.path.join(ROOT, 'blender', 'cache', 'regions', 'skeppsholmen', 'city_plan.json')))['ships']['af-chapman']['poly']
        # the tile of the quay end nearest the island (the ship lies 10 m off it)
        c = Polygon(p).centroid
        return (c.x + 18.0, c.y)
    except Exception:
        return (560.0, 30.0)


SHIP_ANCHOR = _ship_anchor()   # af Chapman is built outside the landmark machinery: its hull goes below the street
