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
ROOT = os.environ.get('DINO_BLOCK_ROOT') or os.path.dirname(os.path.dirname(HERE))   # the builder runs a frozen copy of this file
sys.path.insert(0, os.path.join(ROOT, 'blender', 'landmarks'))

MODE = os.environ.get('DINO_BLOCK_LIGHT') or 'ground'
STATS = dict(mode=MODE, trees=0, tree_tris=0, barriers_m=0.0, ground={}, walls={}, merged_slots=0, empty_ground=0, slot_tris={},
             windows=0, windows_far=0, roofs={}, barriers={}, kinds={})
# far (default): windows above the first upper floor are one textured face each; light: every window modelled in 12
# triangles (the first build of the blocks); full: the pilot's windows
WINDOWS = os.environ.get('DINO_BLOCK_WINDOWS') or 'far'
CUR = dict(m=None, far=None, zkeep=1e9)      # the house whose facade is being built, and the far window being dressed
ATLAS = (4, 2)                               # columns and rows of tex/window_face.webp (tools/innerstad/build_block.py make_textures)
WHITE_UV = (0.5 / ATLAS[0], 1 - 0.5 / ATLAS[1])     # cell 0 is white: untextured slots (frames, metal) share the material
WIN_CELLS = {'stone': (1, 2, 3), 'funkis': (4, 5), 'band': (6,), 'wood': (7,)}
P = LS = LM = KIT = CF = None
KIND = {}            # house id -> its kind by rule (houses.json, tools/innerstad/build_block.py house_kinds)
ORIG = {}            # the pilot's own functions where this module has put its own in their place
# sheet metal (sRGB): black most of all, a darker grey, oxide red, verdigris, bare zinc
SHEET = [(0.17, 0.17, 0.18)] * 6 + [(0.23, 0.23, 0.24)] * 2 + [(0.38, 0.15, 0.11)] * 2 + [(0.31, 0.47, 0.41), (0.40, 0.42, 0.43)]
TILE_RED = (1.0, 0.92, 0.88)     # the clay tile's own colour, as the pilot's
PLANJ = CJ = TILE = None
UP = Vector((0, 0, 1))

# export materials this module adds: (SPEC, albedo scale for the game when the texture is a detail map)
NEW_SPEC = {
    'ground_grass': (dict(tex='grass_diff', tile=3.0, color=(1, 1, 1), rough=0.9, rgb=True), None),
    'ground_gravel': (dict(tex='gravel_diff', tile=2.5, color=(1, 1, 1), rough=0.9, rgb=True), None),
    'ground_planks': (dict(tex='planks_diff', tile=2.0, color=(1, 1, 1), rough=0.8, rgb=True), None),
    'ground_forest': (dict(tex='forest_diff', tile=3.0, color=(1, 1, 1), rough=0.95, rgb=True), None),
    # pavements, squares and pedestrian streets without a surface tag: concrete slabs (sett is Gamla stan's mark)
    'ground_paving': (dict(tex='slabs_diff', tile=2.4, color=(1, 1, 1), rough=0.85, rgb=True), None),
    'ground_rock': (dict(tex='rock_diff', tile=7.0, color=(1, 1, 1), rough=0.9, rgb=True), None),
    'ground_mark': (dict(color=(0.69, 0.69, 0.64), rough=0.6), None),      # lane paint (linear)
    'ground_kerb': (dict(tex='kerb_granite', tile=1.0, color=(1, 1, 1), rough=0.8, rgb=True), None),
    'leaves': (dict(tex='stone_detail', tile=1.4, attr='tint', seed=True, rough=0.9), 1.4),
    'boards': (dict(tex='boards_detail', tile=2.0, attr='tint', seed=True, rough=0.85), 1.3),    # Skeppsholmen's panel
    'bark': (dict(tex='wood_detail', tile=1.2, attr='trim', seed=True, rough=0.9), 1.3),
}
# The draw-call budget: the kerb and the lane paint lie in the slabs' material (the texture is light, the vertex colour
# takes the pavement down and leaves the kerb and the paint bright) and woodland in the grass's (a darker green).
GROUND_KEY = {'grass': 'ground_grass', 'gravel': 'ground_gravel', 'asphalt': 'ground_asphalt', 'setts': 'ground_setts',
              'planks': 'ground_planks', 'forest': 'ground_grass', 'paving': 'ground_paving', 'kerb': 'ground_paving',
              'rock': 'ground_rock', 'mark': 'ground_paving'}
GROUND_ORDER = ('planks', 'mark', 'kerb', 'asphalt', 'setts', 'paving', 'rock', 'gravel', 'forest', 'grass')
# the ground's colour per class on top of its texture (linear, at most 1: the tiles' colours are packed 0..1)
GROUND_COL = {'mark': (1.0, 1.0, 1.0), 'kerb': (0.9, 0.9, 0.9), 'paving': (0.5, 0.5, 0.5), 'forest': (0.45, 0.5, 0.35),
              'asphalt': (1.0, 0.93, 0.85)}
PAVE_ZONE, YARD_ZONE = 7.0, 10.0       # m: what no class covers is pavement this near a carriageway, yard gravel this near a house
URBAN_ZONE = 30.0                      # m: a pavement only where a house stands this near; a road through a park or a field has grass to its edge
# material slots that share a texture become one slot (one draw call): the colour is in the vertex colours already
# 'stone' into 'plaster' as well (2027-01-01): plinths, stone walls and the trees' leaves take the plaster's grain
# instead of the stone's. One draw call less in every tile with houses; the two detail textures are both fine grain.
# NOT the roofs: a slot named roof* rides on the hills in whole pieces, each roof plane on its own house's level
# (web/src/terrain.js WHOLE_PIECES). In the walls' slot every roof edge over a party wall took the neighbour's level and
# the roofs on a slope were crumpled (Mariaberget, 2027-01-01). The sheet metal has the plaster's grain in its own slot.
MERGE = {'rustic': 'plaster', 'trim': 'plaster', 'plinth': 'plaster', 'stone': 'plaster',
         'leaves': 'plaster', 'bark': 'door', 'benchwood': 'frame',
         'shopframe': 'frame', 'metal': 'frame', 'gold': 'frame', 'bronze': 'frame',
         'signboard': 'frame', 'fabric': 'frame', 'lampglass': 'frame', 'enamel': 'frame', 'white': 'frame'}
LEAF_GREENS = [(0.27, 0.40, 0.16), (0.30, 0.43, 0.17), (0.24, 0.36, 0.15), (0.33, 0.44, 0.19), (0.28, 0.38, 0.13)]
BARRIER = {   # kind -> (half width m, height m, kit material)
    'wall': (0.18, 1.3, 'stone'), 'retaining_wall': (0.25, 1.1, 'stone'), 'fence': (0.03, 1.1, 'metal'),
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
    # sheet metal: the plaster's grain under the roof's own colour (it was flat black), and the plaster's roughness too:
    # at 0.5 the black roofs lost the sun's broad sheen and read as holes from above (half as bright in the pictures)
    metal = dict(LS.SPEC['plaster'])
    metal.update(attr=LS.SPEC['roofmetal'].get('attr', 'roof'))
    NEW_SPEC['roofmetal'] = (metal, LS.ALBEDO_SCALE.get('plaster'))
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
        for k in ('leaves', 'bark', 'boards'):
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
    try:
        KIND.clear()
        KIND.update({h['id']: h.get('kind') or {} for h in json.load(open(os.path.join(cache, 'houses.json')))['houses']})
    except (OSError, KeyError, ValueError):
        pass
    ORIG['fbox'] = P.fbox
    _hook = P.HOOKS['mass']

    def mass_hook(m):
        if _hook:
            _hook(m)
        roof_test(m)
        kind_look(m)
    P.HOOKS['mass'] = mass_hook
    _colour = P.colour_buildings

    def colour_buildings(masses, rng):
        _colour(masses, rng)
        for m in masses:
            t = kind_of(m).get('tint')
            if t and not getattr(m, 'row_tint', None):
                m.tint = tuple(t)
    P.colour_buildings = colour_buildings
    _setup = P.mass_setup

    def mass_setup(m, rng, all_polys):
        _setup(m, rng, all_polys)
        if m.shape in ('pyramidal', 'dome', 'round', 'onion', 'pyramid', 'cone', 'mansard', 'gambrel', 'half-hipped'):
            m.shape = 'hipped'
        elif m.shape in ('skillion', 'lean_to', 'saltbox'):
            m.shape = 'gabled'
        kd = kind_of(m).get('name')
        hid = m.parent if m.parent in KIND else m.oid
        if kd in KIND_GF and m.n_up and m.eave_h > KIND_GF[kd] + 2.2:
            m.gf_h = KIND_GF[kd]
            m.fh = (m.eave_h - m.gf_h) / m.n_up
        tower = m.tags.get('man_made') == 'tower' or m.tags.get('building:part') in ('tower', 'steeple') or 'tower:type' in m.tags
        # a dome or a point only over an outline that can carry one (point_fits): KF-huset's L-shaped part of 1 272 m2
        # with roof:shape=pyramidal was a tent across its own yard (2027-01-01). Without the point the body takes the
        # rules below as if it had no roof:shape, and its roof is tested like every other (roof_test).
        point = m.tags.get('roof:shape') in ('dome', 'onion', 'pyramidal', 'cone')
        fits = point_fits(m.poly) if (tower or point) else True
        if not fits:
            T_ = STATS.setdefault('roof_test', {})
            T_['point_no_fit'] = T_.get('point_no_fit', 0) + 1
        if tower:
            m.shape, m.spire, m.tower = 'flat', fits, True    # the walls end level and a spire stands on them (build_roof below)
            ht = P.fnum(m.tags.get('height'))
            if fits and ht and ht > 12 and not P.fnum(m.tags.get('roof:height')):
                m.eave_h, m.spire_h = 0.68 * ht, 0.32 * ht      # OSM's height is the spire's tip
                m.n_up = max(0, round((m.eave_h - m.gf_h) / 3.15))
                m.fh = (m.eave_h - m.gf_h) / m.n_up if m.n_up else 0
        elif point and fits:
            # a dome or a point over the outline (the pilot has a ridge for these)
            m.spire = 'dome' if m.tags['roof:shape'] in ('dome', 'onion') else True
            m.shape = 'flat'
            m.spire_h = P.fnum(m.tags.get('roof:height')) or (0.45 if m.spire == 'dome' else 0.35) * math.sqrt(m.poly.area)
        elif ('roof:shape' not in m.tags or (point and not fits)) and 'roof:height' not in m.tags:
            # the pilot's 40 to 50 degrees is Gamla stan's; the inner city's sheet-metal roofs are low (a rule)
            m.pitch = math.radians(24 + 8 * CF.hval('pitch', m.oid))
            if kd == 'modern' or (kd == 'funkis' and CF.hval('flat', hid) < 0.6):
                m.shape = 'flat'
            elif kd == 'funkis':
                m.pitch = math.radians(12 + 5 * CF.hval('pitch', hid))
            elif kd == 'classic20':
                m.pitch = math.radians(30 + 6 * CF.hval('pitch', hid))
            elif kd == 'wood':
                m.pitch = math.radians(36 + 6 * CF.hval('pitch', hid))
            elif kd == 'church':
                m.pitch = math.radians(42 + 6 * CF.hval('pitch', hid))
        why = 'courtyard' if m.shape != 'flat' and len(m.poly.interiors) else None      # the rest is judged on the roof made (roof_test)
        if why and kd == 'funkis':
            m.shape, why = 'flat', None               # a flat roof is the functionalist answer to an awkward outline
        if why:
            # one ridge over this outline is a broken roof: the walls follow the ridge's profile, so every step in the
            # outline becomes a gable. The sound roof for any outline is the skirt (skirt_roof below)
            m.shape, m.skirt, m.dormers = 'flat', why, 0
        m.roof_rule = 'flat' if m.shape == 'flat' and not why else ('skirt: ' + why if why else ('hipped' if m.shape == 'hipped' else 'ridge'))
    P.mass_setup = mass_setup
    _lm_uv = LS.lightmap_uv

    def lightmap_uv(ob, size):
        _lm_uv(ob, size)
        kerb_lm(ob)
    LS.lightmap_uv = lightmap_uv
    _build_roof = P.build_roof
    ORIG['build_roof'] = _build_roof

    def build_roof(mb, m):
        sp = getattr(m, 'spire', False)
        STATS['roofs'][str(m.oid)] = ('dome' if sp == 'dome' else 'spire') if sp else getattr(m, 'roof_rule', '?')
        STATS['kinds'][str(m.oid)] = kind_of(m).get('name') or 'no rule'
        if sp:
            h_ = getattr(m, 'spire_h', None) or max(6.0, min(26.0, 0.5 * m.eave_h))
            return (dome if sp == 'dome' else spire)(mb, m.poly, m.z_eave, h_, P.S['roofmetal'])
        if getattr(m, 'skirt', None):
            skirt_roof(mb, m)
        else:
            _build_roof(mb, m)
        if kind_of(m).get('name') == 'church' and m.oid in KIND and m.poly.area >= 150 and not any(
                pt.get('tags', {}).get('man_made') == 'tower' or pt.get('tags', {}).get('building:part') in ('tower', 'steeple')
                for pt in PLANJ.get('parts', [])
                if P_part_in(pt, m)):
            church_tower(mb, m)
    P.build_roof = build_roof
    if WINDOWS in ('light', 'far'):
        P.window_frame = window_frame
        _fbox = P.fbox

        ORIG['fbox'] = _fbox

        def fbox(mb, F, u0, u1, z0, z1, d0, d1, mat, skip_back=True):
            fr = CUR['far']
            cm = CUR['m']
            if cm is not None and mat == P.S['trim'] and getattr(cm, 'kind', None) in ('funkis', 'modern', 'wood') \
                    and z1 >= cm.z_eave - 0.01 and z0 >= cm.z_eave - 0.55 and d1 < 0.2:
                return      # no cornice under the eave of these kinds: only the eave's own edge
            if fr is not None and u0 >= fr[0] - 0.3 and u1 <= fr[1] + 0.3 and z0 >= fr[2] - 0.12 and z1 <= fr[3] + 0.4:
                return      # the sill and the surround of a window that is one textured face (they are in the face)
            if WINDOWS == 'far' and skip_back and d0 < -0.1 and 0.05 < d1 < 0.08 and z1 - z0 < 0.12:
                # a sill: its top and its front, 4 triangles for 10
                P.quad(mb, [F.p(u0, z1, d0), F.p(u1, z1, d0), F.p(u1, z1, d1), F.p(u0, z1, d1)], mat,
                       [(u0, d0), (u1, d0), (u1, d1), (u0, d1)], UP)
                P.quad(mb, [F.p(u0, z0, d1), F.p(u1, z0, d1), F.p(u1, z1, d1), F.p(u0, z1, d1)], mat,
                       [(u0, z0), (u1, z0), (u1, z1), (u0, z1)], F.n)
                return
            # a band thinner than 5 cm (window surrounds, quoins, the plinth's face) is its front only: 2 triangles for 10
            if skip_back and abs(d1 - d0) <= 0.05:
                P.quad(mb, [F.p(u0, z0, d1), F.p(u1, z0, d1), F.p(u1, z1, d1), F.p(u0, z1, d1)], mat,
                       [(u0, z0), (u1, z0), (u1, z1), (u0, z1)], F.n)
                return
            _fbox(mb, F, u0, u1, z0, z1, d0, d1, mat, skip_back)
        P.fbox = fbox
    if WINDOWS == 'far':
        LS.SPEC['winface'] = dict(tex='window_face', tile=1.0, attr='frame', rough=0.45, rgb=True)
        if 'winface' not in P.S:
            P.SLOTS.append('winface')
            P.S['winface'] = len(P.SLOTS) - 1
        _mk = P.make_materials

        def make_materials():
            _mk()
            P.MATS['winface'] = bpy.data.materials.new('winface')
        P.make_materials = make_materials
        _poly2d, _reveal, _bf = P.poly2d, P.reveal, P.build_facade

        def poly2d(mb, F, outline, holes, d, mat, normal_sign=1):
            if holes and CUR['m'] is not None:
                holes = [h for h in holes if far_rect(h) is None]      # no hole behind a window that is a face
            return _poly2d(mb, F, outline, holes, d, mat, normal_sign)

        def reveal(mb, F, hole, d0, d1, mat):
            CUR['far'] = far_rect(hole)
            if CUR['far'] is None:
                _reveal(mb, F, hole, d0, d1, mat)

        def build_facade(mb, m, a, b, ctx, props):
            CUR['m'], CUR['far'] = m, None
            # modelled: the ground floor and the floor above it (where she is close); above that a window is a face
            CUR['zkeep'] = m.zb + m.gf_h + (m.fh if m.n_up >= 1 else 0.0) + 0.3
            try:
                _bf(mb, m, a, b, ctx, props)
            finally:
                CUR['m'], CUR['far'] = None, None
        P.poly2d, P.reveal, P.build_facade = poly2d, reveal, build_facade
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
        elif (KIND.get(o['id']) or {}).get('name') == 'wood':
            wall_of[o['id']] = 'boards'
    for k, pcs in PLANJ.get('carved', {}).items():
        for pc in pcs:
            if int(k) in wall_of:
                wall_of[pc['id']] = wall_of[int(k)]
    _conv = LS.convert_object

    def convert_object(ob):
        n = ob.name.split('.')[0]
        if n[0] == 'b' and n[1:].lstrip('-').isdigit():
            CF.post_objects(P, [ob])
            if (KIND.get(int(n[1:])) or {}).get('name') == 'stone' and 'tint' in ob.keys():
                ob['base'] = tuple(c * 0.7 for c in ob['tint'])      # the stone city's darker ground floor (linear)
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


KIND_GF = {'stone': 4.2, 'classic20': 3.6, 'funkis': 3.2, 'modern': 3.6, 'wood': 2.9}


def kind_of(m):
    return KIND.get(m.oid) or KIND.get(m.parent) or {}


def kind_look(m):
    """What the kind of house changes on a mass, after the pilot's and Gamla stan's rules have set theirs: the ground
    floor's dress, the window's width and the pier, the shops, the roof's cover and colour."""
    kd = kind_of(m).get('name')
    hid = m.parent if m.parent in KIND else m.oid
    hv = lambda s_: CF.hval(s_, hid)
    m.kind = kd
    m.win_kind = {'funkis': 'funkis', 'modern': 'band', 'wood': 'wood'}.get(kd, 'stone')
    period = getattr(m, 'ww', 1.0) + getattr(m, 'pier', 1.2)
    if kd == 'stone':
        m.rustic, m.string_course, m.surrounds = True, True, True
        m.hoods, m.quoins = hv('hood') < 0.6, hv('quoin') < 0.2
        m.ww = 1.05 + 0.2 * hv('ww')
        m.pier = max(0.7, period - m.ww)
        m.p_shop = max(m.p_shop, 0.45)
    elif kd == 'classic20':
        m.rustic, m.surrounds, m.hoods, m.string_course = False, False, False, True
        m.quoins = hv('quoin') < 0.1
        m.p_shop = 0.6 * m.p_shop
    elif kd == 'funkis':
        m.rustic = m.surrounds = m.hoods = m.string_course = m.quoins = False
        m.ww = 1.4 + 0.4 * hv('ww')
        m.pier = 1.0 + 0.8 * hv('pier')
        m.p_shop, m.plinth_h, m.dormers = 0.3 * m.p_shop, 0.3, False
    elif kd == 'modern':
        m.rustic = m.surrounds = m.hoods = m.string_course = m.quoins = False
        m.ww = 2.0 + 1.1 * hv('ww')            # a band of windows: the pier is a mullion's width
        m.pier = 0.35
        m.p_shop, m.plinth_h, m.dormers = 0.5 * m.p_shop, 0.25, False
    elif kd == 'wood':
        m.rustic = m.hoods = m.string_course = False
        m.surrounds, m.quoins = True, True     # white window boards and corner boards
        m.ww = 0.9 + 0.1 * hv('ww')
        m.pier = max(0.9, period - m.ww)
        m.p_shop, m.plinth_h = 0.0, 0.5
    elif kd == 'church':
        m.rustic = m.surrounds = m.hoods = m.string_course = m.quoins = False
        m.ww, m.pier, m.p_shop, m.dormers = 1.3, 2.4, 0.0, False
    # the roof's cover, unless OSM gives its colour (then the pilot's and Gamla stan's reading of the tag stands)
    if not m.tags.get('roof:colour') and not getattr(m, 'row', False) and kd:
        r = hv('roofc')
        low = (kind_of(m).get('floors') or 9) <= 3
        if kd == 'wood' or (kd == 'old' and low) or (kd == 'classic20' and r < 0.35):
            m.roof_kind, m.roof_col = 'tile', TILE_RED
        elif kd in ('funkis', 'modern'):
            m.roof_kind, m.roof_col = 'metal', ((0.20, 0.20, 0.21) if getattr(m, 'shape', None) == 'flat' else SHEET[int(r * 8)])
        elif kd == 'church':
            m.roof_kind, m.roof_col = 'metal', ((0.31, 0.47, 0.41) if r < 0.5 else (0.17, 0.17, 0.18))
        elif kd != 'small':
            m.roof_kind, m.roof_col = 'metal', SHEET[int(r * len(SHEET)) % len(SHEET)]
    if getattr(m, 'spire', False):
        m.roof_kind, m.roof_col = 'metal', (0.31, 0.47, 0.41) if hv('spire') < 0.6 else (0.17, 0.17, 0.18)
        if getattr(m, 'tower', False):
            m.p_shop, m.surrounds, m.hoods, m.string_course, m.rustic = 0.0, False, False, False, False
            m.ww, m.pier = 1.0, 3.0
    if getattr(m, 'roof_kind', None) == 'tile' and (getattr(m, 'skirt', None) or getattr(m, 'shape', None) == 'flat'):
        m.roof_kind, m.roof_col = 'metal', (0.38, 0.15, 0.11)      # no clay tile on a skirt or a flat roof: red sheet


def P_part_in(pt, m):
    """Is the building part pt (a plan entry) inside the mass m's footprint?"""
    from shapely.geometry import Polygon
    try:
        return m.poly.buffer(0.5).contains(Polygon(pt['poly']).representative_point())
    except Exception:
        return False


def point_fits(poly):
    """Whether one apex can stand over the outline: spire() and dome() run every edge of the eave to the centroid, so the
    centroid must see every corner (the outline is star-shaped from it) and the outline has no yard. An L, a U or a ring
    under one apex is a tent that spans what the house stands around."""
    from shapely.geometry import LineString
    rp = poly.buffer(0.25, join_style=2, mitre_limit=2.0)
    if rp.geom_type != 'Polygon' or len(rp.interiors):
        return False
    c = rp.centroid
    hull = rp.buffer(0.05)
    return all(hull.contains(LineString([(c.x, c.y), q])) for q in rp.exterior.coords)


def spire(mb, poly, z0, h, mat):
    """A spire over an outline: every edge of the eave to one apex."""
    rp = poly.buffer(0.25, join_style=2, mitre_limit=2.0)
    if rp.geom_type != 'Polygon':
        rp = max(rp.geoms, key=lambda g: g.area)
    c = rp.centroid
    apex = Vector((c.x, c.y, z0 + h))
    cs = list(rp.exterior.coords)
    for (xa, ya), (xb, yb) in zip(cs, cs[1:]):
        pts = [Vector((xa, ya, z0)), Vector((xb, yb, z0)), apex]
        if (pts[1] - pts[0]).cross(pts[2] - pts[0]).z < 0:
            pts = [pts[1], pts[0], pts[2]]
        L = math.hypot(xb - xa, yb - ya)
        mb.face(pts, mat, [(0, 0), (L, 0), (L / 2, h)], [P.hag_of(q) for q in pts])
    STATS['spires'] = STATS.get('spires', 0) + 1


def dome(mb, poly, z0, h, mat, rings=4):
    """A dome over an outline: the outline drawn in ring by ring towards its centre along a quarter circle."""
    rp = poly.buffer(0.15, join_style=2, mitre_limit=2.0)
    if rp.geom_type != 'Polygon':
        rp = max(rp.geoms, key=lambda g: g.area)
    c = rp.centroid
    cs = list(rp.exterior.coords)[:-1]
    n = len(cs)
    prev = [Vector((x, y, z0)) for x, y in cs]
    for k in range(1, rings + 1):
        th = (math.pi / 2) * k / rings
        s, z = math.cos(th), z0 + h * math.sin(th)
        cur = [Vector((c.x + (x - c.x) * s, c.y + (y - c.y) * s, z)) for x, y in cs]
        for i in range(n):
            a_, b_ = prev[i], prev[(i + 1) % n]
            pts = [a_, b_, cur[i]] if k == rings else [a_, b_, cur[(i + 1) % n], cur[i]]
            if (pts[1] - pts[0]).cross(pts[2] - pts[0]).z < 0:
                pts = pts[::-1]
            L = (b_ - a_).length
            uv = [(0, 0), (L, 0), (L / 2, 1.0)] if len(pts) == 3 else [(0, 0), (L, 0), (L, 1.0), (0, 1.0)]
            mb.face(pts, mat, uv, [P.hag_of(q) for q in pts])
        prev = cur
    STATS['domes'] = STATS.get('domes', 0) + 1


def church_tower(mb, m):
    """A church that OSM gives no tower part: a tower body at the nave's west end and a spire on it (a rule: its
    place and its height are not data)."""
    ws = [Vector(q).dot(m.r) for q in m.poly.exterior.coords]
    wc, Dr = (max(ws) + min(ws)) / 2, (max(ws) - min(ws)) / 2
    s = max(5.0, min(9.0, 1.5 * m.D))
    sgn = -1.0 if m.r.x > 0 else 1.0
    c2 = m.r * (wc + sgn * (Dr - s / 2)) + m.a * m.vc
    zt = m.z_eave + getattr(m, 'rise', 0.0) + 8.0
    P.wbox(mb, Vector((c2.x, c2.y, (m.zb + zt) / 2)), m.r.to_3d(), m.a.to_3d(), UP, s / 2, s / 2, (zt - m.zb) / 2, P.S['plaster'])
    from shapely.geometry import Polygon
    corners = [c2 + m.r * (sx * s / 2) + m.a * (sy * s / 2) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    spire(mb, Polygon([(q.x, q.y) for q in corners]), zt, 1.9 * s, P.S['roofmetal'])
    STATS['church_towers'] = STATS.get('church_towers', 0) + 1


def balcony(mb, F, u0, u1, z0):
    """A functionalist balcony in front of a window: a slab at the floor's level, a front and two sides."""
    fb, S_ = ORIG['fbox'], P.S
    a0, a1, zf = u0 - 0.35, u1 + 0.35, z0 - 0.85
    fb(mb, F, a0, a1, zf - 0.12, zf, 0.0, 1.1, S_['stone'])
    fb(mb, F, a0, a1, zf, zf + 1.0, 1.04, 1.1, S_['trim'], False)
    fb(mb, F, a0, a0 + 0.06, zf, zf + 1.0, 0.0, 1.04, S_['trim'], False)
    fb(mb, F, a1 - 0.06, a1, zf, zf + 1.0, 0.0, 1.04, S_['trim'], False)
    STATS['balconies'] = STATS.get('balconies', 0) + 1


ROOF_T = dict(dip=0.8, steep=0.5, teeth=2.0, raised=0.8, eave_k=4.4, eave_add=2.0)


def roof_degenerate(m):
    """The pilot's ridge roof over this body, built into a scratch mesh and measured. None when it is a sound roof, else
    why not: 'teeth' (the roof's edge goes up and down more than two gables do: a jogged outline, every step a gable),
    'eave' (the edge is raised along more of the outline than two gable ends: an L or a U under one ridge, a wall as
    high as the ridge), 'steep' (faces over 60 degrees), 'dips' (the surface goes under the eave)."""
    from shapely.geometry import Point
    mb = P.MB()
    hook, P.HOOKS['roof'] = P.HOOKS['roof'], None
    rng_ = getattr(m, 'rng', None)
    st = rng_.getstate() if rng_ is not None else None
    try:
        ORIG['build_roof'](mb, m)
    except Exception:              # the chimneys may want what is set later; the surface is made before them
        pass
    finally:
        P.HOOKS['roof'] = hook
        if st is not None:
            rng_.setstate(st)
    mats = (P.S['roofmetal'], P.S['rooftile'])
    tris = [f for f, mt in zip(mb.f, mb.m) if mt in mats and len(f) == 3]
    T = STATS.setdefault('roof_test', {})
    if not tris:
        T['no_mesh'] = T.get('no_mesh', 0) + 1
        return None
    ze = m.z_eave
    tot = steep = 0.0
    zmin = 1e9
    for f in tris:
        a, b, c = (mb.v[i] for i in f)
        n = (b - a).cross(c - a)
        tot += n.length / 2
        if n.length > 1e-6 and abs(n.z) / n.length < ROOF_T['steep']:
            steep += n.length / 2
        zmin = min(zmin, a.z, b.z, c.z)
    if ze - zmin > ROOF_T['dip']:
        return 'dips'
    if steep > max(1.0, 0.02 * tot):
        return 'steep'
    rp = m.poly if (m.row or m.flat) else m.poly.buffer(0.3, join_style=2, mitre_limit=2.0)
    if rp.geom_type != 'Polygon':
        return 'teeth'
    ring = rp.exterior
    seen = {}
    for f in tris:                  # the roof's own vertices on its edge: the height of the edge all round
        for i in f:
            v = mb.v[i]
            key = (round(v.x, 3), round(v.y, 3))
            if key not in seen:
                q = Point(v.x, v.y)
                seen[key] = (ring.project(q), v.z - ze) if ring.distance(q) < 2e-3 else None
    pts = sorted(s for s in seen.values() if s is not None)
    if len(pts) < 3:
        return None
    hmax = max(h for _, h in pts)
    tv = raised = 0.0
    Lr = ring.length
    for (s0, h0), (s1, h1) in zip(pts, pts[1:] + [(pts[0][0] + Lr, pts[0][1])]):
        tv += abs(h1 - h0)
        lo, hi = min(h0, h1), max(h0, h1)
        if lo >= ROOF_T['raised']:
            raised += s1 - s0
        elif hi > ROOF_T['raised']:
            raised += (s1 - s0) * (hi - ROOF_T['raised']) / (hi - lo)
    if tv > 4.0 * hmax + ROOF_T['teeth']:
        return 'teeth'
    if raised > ROOF_T['eave_k'] * m.D + ROOF_T['eave_add']:
        return 'eave'
    return None


def roof_test(m):
    """After the pilot has set the mass up: its ridge roof is made and measured (roof_degenerate), and a body whose roof
    is not sound gets the skirt instead (a functionalist house a flat roof). The skirt has its own check where it is
    built (skirt_roof): a top that would be a sliver makes the body's roof flat."""
    if getattr(m, 'spire', False) or getattr(m, 'skirt', None) or m.shape == 'flat' or getattr(m, 'flat', False):
        return
    why = roof_degenerate(m)
    T = STATS.setdefault('roof_test', {})
    T['tested'] = T.get('tested', 0) + 1
    if not why:
        return
    T[why] = T.get(why, 0) + 1
    m.shape, m.dormers = 'flat', 0
    if kind_of(m).get('name') == 'funkis':
        m.roof_rule = 'flat: ' + why                 # a flat roof is the functionalist answer to an awkward outline
    else:
        m.skirt = why
        m.roof_rule = 'skirt: ' + why
    P.roof_profile(m)                                # the walls end level



def skirt_roof(mb, m):
    """The roof that is sound on any outline: sheet metal rising from the eave all round (the outline set in by up to
    2.4 m) to a flat top, as the stone city's roofs are seen from the street. A wing too narrow for the offset stays
    flat at the eave. Fascia and chimneys as the pilot's."""
    import mathutils.geometry as mgeo
    from shapely.geometry import Point
    mat = P.S['roofmetal']
    # the roof's outline: the body closed over notches under 2.4 m (the eave runs straight past a recess), 0.3 m out
    rp = m.poly.buffer(1.5, join_style=2, mitre_limit=2.0).buffer(-1.2, join_style=2, mitre_limit=2.0)
    if rp.geom_type != 'Polygon':
        rp = max(rp.geoms, key=lambda g: g.area) if not rp.is_empty else m.poly.buffer(0.3, join_style=2, mitre_limit=2.0)
    if rp.geom_type != 'Polygon':
        rp = max(rp.geoms, key=lambda g: g.area)
    z0 = m.z_eave
    inner, d = None, 0.0
    for d_ in (2.4, 1.7, 1.1):
        q = rp.buffer(-d_, join_style=2, mitre_limit=2.0)
        if q.is_empty or q.area < 0.25 * rp.area:
            continue
        big = max((g for g in (q.geoms if hasattr(q, 'geoms') else [q])), key=lambda g: g.area)
        # the top this inset makes has to be a top, not a sliver: most of it one piece, 1.6 m wide on average
        if big.area < 0.8 * q.area or 2.0 * big.area / max(big.length, 1e-6) < 1.6:
            continue
        inner, d = q, d_
        break
    if inner is None:                # the second fallback: a flat roof at the eave
        STATS['roofs'][str(m.oid)] = 'flat: no skirt fits'
        T_ = STATS.setdefault('roof_test', {})
        T_['skirt_to_flat'] = T_.get('skirt_to_flat', 0) + 1
    h = min(2.6, math.tan(math.radians(40 + 12 * CF.hval('skirt', m.oid))) * d)
    bnd = rp.boundary

    def surface(g, mode):
        for pg in (g.geoms if hasattr(g, 'geoms') else [g]):
            if pg.geom_type != 'Polygon' or pg.area < 1e-3:
                continue
            loops = [[Vector((x, y, 0)) for x, y in list(pg.exterior.coords)[:-1]]]
            loops += [[Vector((x, y, 0)) for x, y in list(hh.coords)[:-1]] for hh in pg.interiors]
            flat = [q_ for lp in loops for q_ in lp]
            if mode == 'skirt':
                zs = [z0 + h if bnd.distance(Point(q_.x, q_.y)) > 0.5 * d else z0 for q_ in flat]
            else:
                zs = [z0 + (h if mode == 'top' else 0.0)] * len(flat)
            for tri in mgeo.tessellate_polygon(loops):
                pts = [Vector((flat[i].x, flat[i].y, zs[i])) for i in tri]
                nrm = (pts[1] - pts[0]).cross(pts[2] - pts[0])
                if nrm.length < 1e-9:
                    continue
                if nrm.z < 0:
                    pts = pts[::-1]
                mb.face(pts, mat, [(q_.x, q_.y + q_.z) for q_ in pts], [P.hag_of(q_) for q_ in pts])
    if inner is None:
        surface(rp, 'eave')
    else:
        surface(rp.difference(inner), 'skirt')
        surface(inner, 'top')
    for ring in [rp.exterior] + list(rp.interiors):
        c = list(ring.coords)
        for (xa, ya), (xb, yb) in zip(c, c[1:]):
            L = math.hypot(xb - xa, yb - ya)
            if L < 1e-4:
                continue
            P.quad(mb, [Vector((xa, ya, z0 - 0.18)), Vector((xb, yb, z0 - 0.18)), Vector((xb, yb, z0)), Vector((xa, ya, z0))], mat,
                   [(0, 0), (L, 0), (L, 0.18), (0, 0.18)], Vector((yb - ya, xa - xb, 0)))
    if inner is not None and m.poly.area > 60:
        rng = random.Random(m.oid * 7 + 3)
        core = inner.buffer(-0.7)
        if not core.is_empty:
            xa, ya, xb, yb = core.bounds
            n, tries = rng.choice([1, 2, 2, 3]) + (2 if m.poly.area > 900 else 0), 0
            while n and tries < 40:
                tries += 1
                x, y = rng.uniform(xa, xb), rng.uniform(ya, yb)
                if not core.contains(Point(x, y)):
                    continue
                hz = rng.uniform(0.9, 1.5) / 2
                P.wbox(mb, Vector((x, y, z0 + h + hz)), m.r.to_3d(), m.a.to_3d(), UP, 0.45, 0.3, hz, P.S['plaster'])
                P.wbox(mb, Vector((x, y, z0 + h + 2 * hz + 0.06)), m.r.to_3d(), m.a.to_3d(), UP, 0.52, 0.37, 0.06, P.S['metal'])
                n -= 1


def kerb_lm(ob):
    """The kerb's faces take the lightmap of the pavement's edge above them. The unwrap gives every upright face an
    island of its own, a fraction of a texel high at the ground's 2 px/m, and it bakes black."""
    from mathutils import kdtree
    me = ob.data
    n = len(me.polygons)
    if 'ground' not in ob.name or 'LM' not in me.uv_layers or not n:
        return
    nz = np.empty(n * 3, np.float32)
    me.polygons.foreach_get('normal', nz)
    up = np.abs(nz.reshape(-1, 3)[:, 2]) > 0.5
    if up.all():
        return
    lt = np.empty(n, np.int32)
    me.polygons.foreach_get('loop_total', lt)
    lv = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', lv)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers['LM'].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    level = up[np.repeat(np.arange(n), lt)]
    zmid = 0.5 * float(co[:, 2].max())
    src = [li for li in np.nonzero(level)[0] if co[lv[li], 2] > zmid]       # loops of the pavement's level faces
    if not src:
        return
    kd = kdtree.KDTree(len(src))
    for k, li in enumerate(src):
        kd.insert((co[lv[li], 0], co[lv[li], 1], 0.0), k)
    kd.balance()
    for li in np.nonzero(~level)[0]:
        _, k, _ = kd.find((co[lv[li], 0], co[lv[li], 1], 0.0))
        uv[li] = uv[src[k]]
    me.uv_layers['LM'].data.foreach_set('uv', uv.ravel())


def railing(mb, cs, h):
    """A fence as what can be built honestly without a see-through texture: iron posts and three rails (a solid sheet
    1.2 m high, which it was, reads as a black wall)."""
    mat = KIT.K['metal']
    for (xa, ya), (xb, yb) in zip(cs, cs[1:]):
        A, B = Vector((xa, ya)), Vector((xb, yb))
        L = (B - A).length
        if L < 0.05:
            continue
        ax = (B - A) / L
        mid = ((A + B) / 2).to_tuple()
        for z, t in ((h, 0.025), (0.55 * h, 0.015), (0.14, 0.015)):
            bx(mb, mid, ax, L / 2, t, z - 2 * t, z, mat, top=True, bottom=True)
        n = max(1, round(L / 2.4))
        for k in range(n):
            bx(mb, (A + ax * (L * k / n)).to_tuple(), ax, 0.03, 0.03, 0.0, h + 0.03, mat, top=True)
        STATS['barriers_m'] += L
        STATS['barriers']['fence'] = STATS['barriers'].get('fence', 0.0) + L


def cell_uv(k, mirror=False, inset=0.006):
    """The UV box (u0, v0, u1, v1) of cell k of the window atlas."""
    c, r = k % ATLAS[0], k // ATLAS[0]
    u0, u1 = c / ATLAS[0] + inset, (c + 1) / ATLAS[0] - inset
    v0, v1 = 1 - (r + 1) / ATLAS[1] + inset, 1 - r / ATLAS[1] - inset
    return (u1, v0, u0, v1) if mirror else (u0, v0, u1, v1)


WIN_MODULE = {'stone': 1.15, 'funkis': 1.6, 'band': 1.6, 'wood': 1.0}      # metres of window one atlas cell is drawn for


def modules(w, mod):
    """How many times the window's picture is repeated across a window w metres wide."""
    return max(1, int(w / mod + 0.5)) if w > 1.5 * mod else 1


def band_pane_uv(mirror, blind):
    """The glass of the atlas's ribbon-window cell (inside its frame and above its sill); without the blind, only the
    part under it."""
    c, r = 6 % ATLAS[0], 6 // ATLAS[0]
    cw, ch = 1.0 / ATLAS[0], 1.0 / ATLAS[1]
    u0, u1 = (c + 0.04) * cw, (c + 0.96) * cw
    v0 = 1 - (r + 1) * ch + 0.08 * ch
    v1 = 1 - (r + 1) * ch + (0.96 if blind else 0.68) * ch
    return (u1, v0, u0, v1) if mirror else (u0, v0, u1, v1)



def far_rect(hole):
    """(u0, u1, z0, z1) when the hole is a window above the floors that are built in full, else None."""
    if CUR['m'] is None or len(hole) != 4:
        return None
    us, zs = [q[0] for q in hole], [q[1] for q in hole]
    if min(zs) < CUR['zkeep']:
        return None
    return min(us), max(us), min(zs), max(zs)


def window_frame(mb, F, u0, u1, z0, z1, dr, rng):
    """A window in 12 triangles in the place of the pilot's about 170 (its frame, two sashes and glazing bars as
    boxes): one pane of glass, the frame as four flat strips and a mullion. A block has hundreds of windows a tile.
    Above the first upper floor (WINDOWS == 'far') a window is one face with the window atlas on it, 5 cm proud of
    the wall, the sill in the picture, and the surround one face behind it: 2 or 4 triangles."""
    fr = CUR['far']
    cm = CUR['m']
    if cm is not None and getattr(cm, 'kind', None) == 'funkis' and u1 - u0 >= 1.2 and z0 > cm.zb + cm.gf_h \
            and CF.hval('balk%d' % int(round(u0 * 2)), cm.oid) < 0.3:
        balcony(mb, F, u0, u1, z0)
    if fr is not None and abs(fr[0] - u0) < 1e-3 and abs(fr[2] - z0) < 1e-3:
        m = CUR['m']
        r = rng.random()
        if getattr(m, 'surrounds', False):
            sw = 0.12
            P.quad(mb, [F.p(u0 - sw, z0 - 0.06, 0.02), F.p(u1 + sw, z0 - 0.06, 0.02), F.p(u1 + sw, z1 + sw, 0.02), F.p(u0 - sw, z1 + sw, 0.02)],
                   P.S['trim'], P.rect(u0 - sw, z0 - 0.06, u1 + sw, z1 + sw), F.n)
        wk_ = getattr(m, 'win_kind', 'stone')
        cells = WIN_CELLS.get(wk_, WIN_CELLS['stone'])
        cell = cells[int(r * 2 * len(cells)) % len(cells)]
        n = modules(u1 - u0, WIN_MODULE.get(wk_, 1.15))       # a wide window is the picture repeated, not stretched
        for i in range(n):
            ua, ub = u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n
            a0, b0, a1, b1 = cell_uv(cell, (r < 0.5) != (i % 2 == 1))
            P.quad(mb, [F.p(ua, z0 - 0.05, 0.05), F.p(ub, z0 - 0.05, 0.05), F.p(ub, z1, 0.05), F.p(ua, z1, 0.05)], P.S['winface'],
                   [(a0, b0), (a1, b0), (a1, b1), (a0, b1)], F.n)
        STATS['windows_far'] += 1
        return
    fw = 0.085
    d = -dr - 0.04
    fm = P.S['frame']
    bars = [(u0, u0 + fw, z0, z1), (u1 - fw, u1, z0, z1), (u0 + fw, u1 - fw, z0, z0 + fw), (u0 + fw, u1 - fw, z1 - fw, z1)]
    wk = getattr(cm, 'win_kind', 'stone') if cm is not None else 'stone'
    if wk == 'band':
        # a ribbon window: posts between panes of at most a module, and each pane the atlas's drawn pane. The game's glass
        # is a room 3.2 m wide behind the pane (web/src/look.js): through a pane of 3 m at a low angle it is stripes.
        n = modules(u1 - u0 - 2 * fw, WIN_MODULE['band'])
        st_ = (u1 - u0 - 2 * fw) / n
        for i in range(1, n):
            bars.append((u0 + fw + i * st_ - 0.03, u0 + fw + i * st_ + 0.03, z0 + fw, z1 - fw))
        for a0, a1, b0, b1 in bars:
            P.quad(mb, [F.p(a0, b0, d), F.p(a1, b0, d), F.p(a1, b1, d), F.p(a0, b1, d)], fm, P.rect(a0, b0, a1, b1), F.n)
        for i in range(n):
            ua, ub = u0 + fw + i * st_, u0 + fw + (i + 1) * st_
            g0, h0, g1, h1 = band_pane_uv(i % 2 == 1, CF.hval('blind%d_%d' % (int(round(ua * 4)), int(round(z0))), cm.oid) < 0.35)
            P.quad(mb, [F.p(ua, z0 + fw, d - 0.02), F.p(ub, z0 + fw, d - 0.02), F.p(ub, z1 - fw, d - 0.02), F.p(ua, z1 - fw, d - 0.02)],
                   P.S['winface'], [(g0, h0), (g1, h0), (g1, h1), (g0, h1)], F.n)
        rng.random()
        STATS['windows'] += 1
        return
    if wk == 'funkis':        # one wide pane and a narrow one
        bars.append((u0 + 0.64 * (u1 - u0) - 0.03, u0 + 0.64 * (u1 - u0) + 0.03, z0 + fw, z1 - fw))
    elif wk != 'band':        # two casements
        bars.append(((u0 + u1) / 2 - 0.04, (u0 + u1) / 2 + 0.04, z0 + fw, z1 - fw))
    for a0, a1, b0, b1 in bars:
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
    new, lut, white = [], [], []
    for i, n in enumerate(names):
        key = MERGE.get(n, n)
        if key not in LS.SPEC:
            key = 'frame'
        if key == 'frame' and 'winface' in LS.SPEC:
            key = 'winface'          # no texture of its own: the white cell of the window atlas, the colour stays in the vertices
            white.append(i)
        if key not in new:
            new.append(key)
        lut.append(new.index(key))
    mi = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('material_index', mi)
    mi = np.clip(mi, 0, len(lut) - 1)
    lt = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('loop_total', lt)
    if white and 'UVMap' in me.uv_layers:
        sel = np.isin(mi, white)[np.repeat(np.arange(len(me.polygons)), lt)]
        uvl = me.uv_layers['UVMap']
        uv = np.empty(len(me.loops) * 2, np.float32)
        uvl.data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
        uv[sel] = WHITE_UV
        uvl.data.foreach_set('uv', uv.ravel())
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
    wide = _tile_sq().buffer(max(PAVE_ZONE + YARD_ZONE, URBAN_ZONE + 1.0), join_style=2)
    car = []
    for rings in PLANJ.get('carriage', []):
        g = Polygon(rings[0], rings[1:])
        g = g if g.is_valid else g.buffer(0)
        if g.intersects(wide):
            car.append(g.intersection(wide))
    _CLIP['carriage'] = unary_union(car) if car else Polygon()
    hs = []
    for v in PLANJ.get('footprints', {}).values():
        g = Polygon(v)
        if g.is_valid and g.intersects(wide):
            hs.append(g)
    _CLIP['houses'] = unary_union(hs) if hs else Polygon()
    _CLIP['kerb_h'] = PLANJ.get('kerb_h', 0.0) if 'carriage' in PLANJ else 0.0
    return _CLIP


def build_ground(name, poly, vlg_zone=None, asph_zone=None):
    """Flat ground at z = 0 per surface class, UVs in texture tiles, cut in 4 m cells (vertices for the terrain
    shader). What no class covers is paving. The ground no street reaches (`_ground_hi`: closed courtyards) is
    gravel, one material. DINO_BLOCK_LIGHT=full: one lightmap island per cell, as the slice's build_ground."""
    import bmesh
    from mathutils import geometry as mg
    from shapely.ops import unary_union
    C = clip_plan()

    # A surface class from the map can be an invalid area (a hole no shell owns): GEOS then refuses the set operation
    # and the whole tile's ground was lost (block_0_2, t8_32, 2027-01-02). The operation is tried again on repaired
    # copies; an area that is valid goes through the first line untouched.
    def _areas(g):
        # (a repair can leave a line or a point beside the areas; the ground is areas only)
        from shapely.geometry import Polygon as _P
        if g.geom_type in ('Polygon', 'MultiPolygon'):
            return g
        ps = [q for q in getattr(g, 'geoms', []) if q.geom_type in ('Polygon', 'MultiPolygon')]
        return unary_union(ps) if ps else _P()

    def _op(a, b, how):
        try:
            return getattr(a, how)(b)
        except Exception:
            from shapely import make_valid
            print(f'[block] {name}: {how} refused by GEOS, tried again on repaired areas', flush=True)
            return _areas(getattr(_areas(make_valid(a)), how)(_areas(make_valid(b))))

    poly = _op(poly, C['land'], 'intersection')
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
            part = _op(poly, g, 'intersection')
            covered.append(g)
            if not part.is_empty and part.area > 0.01:
                zones.append((kind, part))
        if covered:
            try:
                cov = unary_union(covered)
            except Exception:
                from shapely import make_valid
                cov = unary_union([_areas(make_valid(g)) for g in covered])
        rest = _op(poly, cov, 'difference') if covered else poly
        if not rest.is_empty and rest.area > 0.01:
            # what no class covers: pavement near a carriageway, a yard's gravel near a house, grass beyond (a rule)
            from shapely.geometry import Polygon
            car_ = C['carriage']
            pave = rest.intersection(car_.buffer(PAVE_ZONE)).intersection(C['houses'].buffer(URBAN_ZONE)) \
                if not car_.is_empty and not C['houses'].is_empty else Polygon()
            yard = rest.difference(pave) if not pave.is_empty else rest
            near = yard.intersection(C['houses'].buffer(YARD_ZONE)) if not C['houses'].is_empty else Polygon()
            far = yard.difference(near) if not near.is_empty else yard
            for kind, g in (('paving', pave), ('gravel', near), ('grass', far)):
                if not g.is_empty and g.area > 0.01:
                    zones.append((kind, g))
    keys = []
    mb = P.MB()
    n_faces = 0
    fcol = []
    car, kh = C['carriage'], C['kerb_h']
    if car.geom_type == 'GeometryCollection':
        # a clip can leave a line or a point beside the polygons, and a collection has no boundary (two tiles failed on it)
        from shapely.ops import unary_union as _uu
        car = _uu([g_ for g_ in car.geoms if g_.geom_type in ('Polygon', 'MultiPolygon')]) if len(car.geoms) else Polygon()
    for kind, part in zones:
        key = GROUND_KEY[kind]
        if key not in keys:
            keys.append(key)
        mi = keys.index(key)
        tile = LS.SPEC[key].get('tile', 1.0)
        col = GROUND_COL.get(kind, (1.0, 1.0, 1.0))
        # the carriageways lie at 0 and everything else a kerb's height above them
        if kh and not car.is_empty:
            levels = ((0.0, part.intersection(car)), (kh, part.difference(car)))
        else:
            levels = ((kh, part),)
        for z, piece in levels:
            for g in (piece.geoms if hasattr(piece, 'geoms') else [piece]):
                if g.geom_type != 'Polygon' or g.area < 1e-4:
                    continue
                for c in LS.grid_cells(g):
                    loops = [[Vector((x, y, z)) for x, y in list(c.exterior.coords)[:-1]]]
                    loops += [[Vector((x, y, z)) for x, y in list(h.coords)[:-1]] for h in c.interiors]
                    flat = [q for lp in loops for q in lp]
                    for tri in mg.tessellate_polygon(loops):
                        pts = [flat[i] for i in tri]
                        if (pts[1] - pts[0]).cross(pts[2] - pts[0]).z < 0:
                            pts = pts[::-1]
                        mb.face(pts, mi, [(p.x / tile, p.y / tile) for p in pts], [0, 0, 0])
                        fcol.append(col)
                        n_faces += 1
        STATS['ground'][kind] = round(STATS['ground'].get(kind, 0.0) + part.area, 1)
    if kh and not car.is_empty and not name.endswith('_ground_hi') and not poly.is_empty:
        # the kerb's face: along the carriageway's edge inside this ground, turned to the carriageway
        from shapely.geometry import Point
        from shapely.prepared import prep
        kk = GROUND_KEY['kerb']         # the kerb's face lies in the kerb top's material (the slabs'): no draw call of its own
        if kk not in keys:
            keys.append(kk)
        mi, pc = keys.index(kk), prep(car)
        ktile = LS.SPEC[kk].get('tile', 1.0)
        edge = car.boundary.intersection(poly.buffer(0.02))
        for ln in (edge.geoms if hasattr(edge, 'geoms') else [edge]):
            if ln.geom_type != 'LineString':
                continue
            cs = list(ln.coords)
            for (xa, ya), (xb, yb) in zip(cs, cs[1:]):
                L = math.hypot(xb - xa, yb - ya)
                if L < 0.02:
                    continue
                nx, ny = (yb - ya) / L, (xa - xb) / L
                if not pc.contains(Point((xa + xb) / 2 + nx * 0.05, (ya + yb) / 2 + ny * 0.05)):
                    nx, ny = -nx, -ny
                pts = [Vector((xa, ya, 0)), Vector((xb, yb, 0)), Vector((xb, yb, kh)), Vector((xa, ya, kh))]
                if (pts[1] - pts[0]).cross(pts[2] - pts[0]).dot(Vector((nx, ny, 0))) < 0:
                    pts = [pts[1], pts[0], pts[3], pts[2]]
                mb.face(pts, mi, [(0, 0), (L / ktile, 0), (L / ktile, kh / ktile), (0, kh / ktile)], [0, 0, 0, 0])
                fcol.append(GROUND_COL.get('kerb', (1.0, 1.0, 1.0)))
                n_faces += 1
                STATS['kerb_face_m'] = round(STATS.get('kerb_face_m', 0.0) + L, 1)
    if not n_faces:
        # city_build.py asked for ground where the tile has only water: one hidden sliver under the tile's corner
        STATS['empty_ground'] += 1
        keys = ['ground_gravel']
        x, y = TILE['x0'] + 1.0, -TILE['z0'] - 1.0
        pts = [Vector((x, y, -0.05)), Vector((x + 0.2, y, -0.05)), Vector((x, y + 0.2, -0.05))]
        mb.face(pts, 0, [(0, 0), (0.1, 0), (0, 0.1)], [0, 0, 0])
        fcol.append((1.0, 1.0, 1.0))
    ob = mb.build(name, [LS.export_mat(k) for k in keys])
    me = ob.data
    if 'hag' in me.attributes:
        me.attributes.remove(me.attributes['hag'])
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    lt = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('loop_total', lt)
    rgba = np.ones((len(me.loops), 4), np.float32)
    rgba[:, :3] = np.repeat(np.array(fcol, np.float32).reshape(-1, 3), lt, axis=0)
    ca.data.foreach_set('color', rgba.ravel())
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
            if b['kind'] == 'fence':
                railing(part.mb, cs, min(2.0, b.get('h') or h))
                n += 1
                continue
            for (xa, ya), (xb, yb) in zip(cs, cs[1:]):
                A, B = Vector((xa, ya)), Vector((xb, yb))
                L = (B - A).length
                if L < 0.05:
                    continue
                bx(part.mb, ((A + B) / 2).to_tuple(), (B - A) / L, L / 2, hw, 0.0, h, KIT.K[mat])
                STATS['barriers_m'] += L
                STATS['barriers'][b['kind']] = STATS['barriers'].get(b['kind'], 0.0) + L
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
