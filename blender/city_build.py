"""One tile of the whole of Gamla stan (Stadsholmen) in Blender: the houses, the ground, the quay edge and the
interiors of the tile, lightmapped in Cycles and exported as a GLB (docs/stan-bygget.md).

    /opt/homebrew/bin/blender -b -P blender/city_build.py -- --tile t-2_0 [--samples 256] [--density 10] [--no-bake]

Run for every tile by tools/slice/build_city_tiles.py, which also compresses the GLB (gltfpack, meshopt), turns the
lightmaps into 8-bit WebP and writes web/public/assets/city/manifest.json.

Reads blender/cache/city_plan.json and web/public/assets/city/city.json (both from tools/slice/build_city.py) and
reuses the slice's builder by import (blender/level_slice.py, which itself drives blender/pilot_gamla_stan.py): the same
houses, materials, tiers and bake, with the slice's level file swapped for the tile's part of the city.

Differences from the slice, all on purpose:
  - One lighting: 'sol'. The slice also baked 'mulet' for the photo facade; in the city the photo facade (only the
    tiles that carry the slice's 31 photo walls) is shown in the same sun. Every other house has plaster in both
    facades.
  - Lightmap density 10 px/m on the ground and the facades below 5 m (the slice: 20), interiors 10 px/m (12): 112 tiles
    would otherwise not fit a browser's memory when some 17 of them are loaded at once.
  - The lightmaps are written as float16 .npy here; tools/slice/build_city_tiles.py makes 8-bit sRGB WebP of them.
  - The furniture's vertex colours (light baked in, can exceed 1) are divided by the largest value, stored in the
    node's extras as 'vc_scale': gltfpack quantises colours to [0, 1].

Writes into blender/cache/city/<tile>/: <tile>.glb, lm/*.npy, tile.json (meshes, lightmaps, stats).
"""
import json
import math
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
PLAN = os.path.join(HERE, 'cache', 'city_plan.json')
CACHE_CITY = os.path.join(HERE, 'cache', 'city')
REGION = os.environ.get('DINO_REGION')   # another island (tools/slice/regions.py, docs/skeppsholmen.md)
if REGION:
    CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'regions', REGION)
    PLAN = os.path.join(HERE, 'cache', 'regions', REGION, 'city_plan.json')
    CACHE_CITY = os.path.join(HERE, 'cache', 'regions', REGION, 'tiles')
    if os.environ.get('DINO_REGION_ASSETS'):   # the region's folder lies elsewhere (a block of the inner city, tools/innerstad/)
        CITY = os.environ['DINO_REGION_ASSETS']

import bpy, bmesh                       # noqa: E402
import numpy as np                      # noqa: E402
from mathutils import Vector, Matrix    # noqa: E402

sys.path.insert(0, HERE)
import level_slice as LS                # noqa: E402  the slice's builder (it imports the pilot and patches its hooks)
import city_facades as CF               # noqa: E402  houses as the data says they look (docs/stan-fasader.md)
import city_signs as CSG                # noqa: E402  no pilot shop signs: tools/signs/ draws them (docs/stan-skyltar-bygge.md)
sys.path.insert(0, os.path.join(HERE, 'landmarks'))
import landmarks as LM                  # noqa: E402  landmarks in place of their OSM blocks (docs/stan-landmarken.md)
LM_OPTIONAL = ()                        # ('marten-trotzigs-grand-smal',) only together with its collision in build_city.py
P = LS.P
RG = None
if REGION:                              # the region's own parts: ground, trees, fences, landmarks (blender/region_<id>.py)
    import importlib
    if os.environ.get('DINO_REGION_MODULE'):   # one module for many regions (tools/innerstad/region_block.py)
        import importlib.util
        _spec = importlib.util.spec_from_file_location('region_module', os.environ['DINO_REGION_MODULE'])
        RG = importlib.util.module_from_spec(_spec)
        _spec.loader.exec_module(RG)
    else:
        RG = importlib.import_module('region_' + REGION)
INT = LS.INT
import shapely                          # noqa: E402
from shapely.geometry import Polygon, Point, LineString, box   # noqa: E402
from shapely.ops import unary_union    # noqa: E402

PLANJ = json.load(open(PLAN))
CJ = json.load(open(os.path.join(CITY, 'city.json')))


def log(*a):
    print('[stad]', *a, flush=True)


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    a = dict(samples=256, density=10.0, density_hi=4.0, density_int=10.0, bake=True, max_size=4096, tile=None,
             out=CACHE_CITY, assets=CITY, facades=True)
    i = 0
    while i < len(argv):
        k = argv[i]
        if k == '--tile':
            a['tile'] = argv[i + 1]; i += 1
        elif k == '--samples':
            a['samples'] = int(argv[i + 1]); i += 1
        elif k == '--density':
            a['density'] = float(argv[i + 1]); i += 1
        elif k == '--no-bake':
            a['bake'] = False
        elif k == '--out':          # the tile's work directory goes to <out>/<tile> (default blender/cache/city)
            a['out'] = argv[i + 1]; i += 1
        elif k == '--assets':       # the game's shared tex/ and phototex/ (default web/public/assets/city)
            a['assets'] = argv[i + 1]; i += 1
        elif k == '--no-facades':   # the look before docs/stan-fasader.md: pilot palette, slice photos only
            a['facades'] = False
        i += 1
    return a


# ---------------------------------------------------------------- the tile's part of the city as a slice level file
def tile_level(tile):
    """A level dict shaped like the slice's vasterlanggatan.json, holding the tile's houses and interiors."""
    ids = set(tile['buildings'])
    # carved houses (a passage through them): the pieces are separate masses with ids derived from the house
    for k in list(ids):
        for pc in PLANJ['carved'].get(str(k), []):
            ids.add(pc['id'])
    ints = [it for it in CJ['interiors'] if it['id'] in set(tile['interiors'])]
    return dict(buildings=sorted(ids), interiors=ints, photo_walls=CJ['photo_walls'] if tile['photo'] else [],
                walkable=CJ['walkable'], spawn=CJ['spawn'], streets=CJ['streets'], frame=CJ['frame'],
                bounds=dict(min=[tile['x0'], tile['z0']], max=[tile['x1'], tile['z1']]))


def city_osm():
    """The pilot's OSM tuple with the buildings from the plan (raw OSM ways and relations, passages cut out)."""
    outlines0, parts0, pois, entrances, benches = P.load_osm()
    from shapely.geometry.polygon import orient
    outlines = []
    for o in PLANJ['outlines']:
        tags = o['tags']
        pieces = PLANJ['carved'].get(str(o['id']))
        if pieces:
            for pc in pieces:
                outlines.append(dict(id=pc['id'], tags=tags, poly=orient(Polygon(pc['poly']), 1.0)))
        else:
            outlines.append(dict(id=o['id'], tags=tags, poly=orient(Polygon(o['poly']), 1.0)))
    parts = [dict(id=pid, tags=p['tags'], poly=orient(g, 1.0)) for p in PLANJ['parts'] for pid, g in PART_PIECES[p['id']]]
    return outlines, parts, pois, entrances, benches


# ---------------------------------------------------------------- passages through building parts (2026-10-30)
# build_city.py carves the passages out of the outlines, but where OSM's building:parts cover more than 70 % of an
# outline the pilot builds the parts instead, and the parts were not carved: their facades stood across the passages
# (Klockgjutargränd, Kolmätargränd and Stenbastugränd into Brantingtorget, the passages under Förvaltningshuset and
# Skeppar Olofs gränd). A part a passage cuts is cut the same way: the largest piece keeps the part's id, the others
# get -(2e9 + 500 + n) (build_city.py's carved outline pieces use -(2e9 + n), n < 500).
PART_CARVE_ID = 2_000_000_500
_PASS_CUT = unary_union([Polygon(p['poly']) for p in PLANJ['passages']])


def _carve_parts():
    out, n = {}, 0
    for p in PLANJ['parts']:
        g = Polygon(p['poly'])
        g = g if g.is_valid else g.buffer(0)
        if _PASS_CUT.is_empty or g.intersection(_PASS_CUT).area < 0.5:
            out[p['id']] = [(p['id'], g)]
            continue
        d = g.difference(_PASS_CUT)
        geoms = sorted([x for x in (d.geoms if hasattr(d, 'geoms') else [d]) if x.geom_type == 'Polygon' and x.area >= 0.5],
                       key=lambda x: -x.area)
        pcs = []
        for k, x in enumerate(geoms):
            pcs.append((p['id'] if k == 0 else -(PART_CARVE_ID + n), Polygon(x.exterior.coords)))
            n += k > 0
        out[p['id']] = pcs
    return out


PART_PIECES = _carve_parts()


# A part two outlines both claim (its representative point within 0.5 m of both: Förvaltningshuset's 1557277218 and
# 1557277219) was built twice, once with the wrong parent, and the copy with the wrong parent got no open door: Lana
# Hair's door was closed. Each part goes to the outline it overlaps most.
def _part_owner():
    outl = []
    for o in PLANJ['outlines']:
        for pc in PLANJ['carved'].get(str(o['id']), [dict(id=o['id'], poly=o['poly'])]):
            g = Polygon(pc['poly'])
            outl.append((pc['id'], g if g.is_valid else g.buffer(0)))
    own = {}
    for pcs in PART_PIECES.values():
        for pid, g in pcs:
            rp = g.representative_point()
            cand = [(oid, og) for oid, og in outl if og.buffer(0.5).contains(rp)]
            if len(cand) > 1:
                own[pid] = max(cand, key=lambda c: c[1].intersection(g).area)[0]
    return own


PART_OWNER = _part_owner()
_select_ls = P.select_masses


def select_masses(view, outlines, parts):
    return [r for r in _select_ls(view, outlines, parts) if r[0] == r[3] or PART_OWNER.get(r[0], r[3]) == r[3]]


P.select_masses = select_masses


# An OSM entrance 0.9 m or more beside an interior's open door is turned into a closed portal on the window axis
# nearest it, and the pilot does not check whether that axis is the door's (pilot_gamla_stan.build_facade): Nara De
# K-Bar's open door was half covered by a portal. Such an entrance is left out for that facade only; the open door
# is the entrance there.
_build_facade = P.build_facade


def build_facade(mb, m, a, b, ctx, props):
    F = P.Frame(a, b)
    L = F.L
    cuts = []
    for dr in P.OPEN_DOORS:
        if dr['house'] not in (m.oid, m.parent):
            continue
        (ua, da_), (ub, db_) = P.project(F, dr['a']), P.project(F, dr['b'])
        par = abs((Vector((*dr['b'], 0)) - Vector((*dr['a'], 0))).normalized().dot(F.t)) > 0.98
        if da_ < 0.6 and db_ < 0.6 and par and min(ua, ub) > 0.05 and max(ua, ub) < L - 0.05:
            cuts.append(tuple(sorted((ua, ub))))
    if cuts and L >= 1.7 and ctx.get('entrances'):
        ww, pier = m.ww, m.pier
        n = max(1, int((L - 1.4 + pier) // (ww + pier)))
        if getattr(m, 'axes_rule', False):
            n = max(1, int(round((L - 0.6) / (ww + pier))))
        span = n * ww + (n - 1) * pier
        s0 = (L - span) / 2 + ww / 2
        cols = [s0 + i * (ww + pier) for i in range(n)]
        door_cols = {i for i, uc in enumerate(cols) for u0, u1 in cuts if uc + 1.05 > u0 - 0.3 and uc - 1.05 < u1 + 0.3}
        drop = []
        for e in ctx['entrances']:
            u, dist = P.project(F, e['xy'])
            if any(c0 - 0.9 < u < c1 + 0.9 for c0, c1 in cuts) or not (dist < 1.2 and 0.9 < u < L - 0.9):
                continue
            if min(range(len(cols)), key=lambda i: abs(cols[i] - u)) in door_cols:
                drop.append(e)
        if drop:
            STATS_DOORS.append(dict(mass=m.oid, entrances=[[round(c, 2) for c in e['xy']] for e in drop]))
            ctx = dict(ctx, entrances=[e for e in ctx['entrances'] if not any(e is d for d in drop)])
    return _build_facade(mb, m, a, b, ctx, props)


STATS_DOORS = []
P.build_facade = build_facade


TINTS = {int(k): tuple(v) for k, v in PLANJ['tints'].items()}
_colour = P.colour_buildings


def colour_buildings(masses, rng):
    """The plan's tint per house (the same in every tile and in the silhouette), else the pilot's choice."""
    _colour(masses, rng)
    for m in masses:
        key = m.parent if m.parent in TINTS else m.oid
        if key in TINTS:
            m.tint = TINTS[key]


P.colour_buildings = colour_buildings


OUT = [CACHE_CITY]


def build_tile_passes(tile, LV, facades=False):
    """The slice's build_both for one tile: the plaster pass, and for a photo tile also the photo pass."""
    data = city_osm()
    cx, cz = (tile['x0'] + tile['x1']) / 2, (tile['z0'] + tile['z1']) / 2
    P.VIEWS[LS.VIEW]['radius'] = 200                 # the tile's building list picks the houses
    P.VIEWS[LS.VIEW]['hero'] = (cx, -cz)             # lanterns within 45 m of this point
    P.load_photo(LS.VIEW)
    if facades:   # the tile's atlas from tools/phototex/city_bake.py (blender/city_facades.py installed load_photo)
        LS.ST['walls'] = CF.photo_walls()
    else:
        LS.ST['walls'] = [w for w in P.PHOTO['walls'] if w['n'] in set(LV['photo_walls'])]
    objs = LS.build_pass(False, data)
    if LS.ST['walls']:
        tmp = os.path.join(OUT[0], tile['id'], 'puts.blend')
        bpy.data.libraries.write(tmp, set(objs), path_remap='ABSOLUTE')
        objs = LS.build_pass(True, data)
        for ob in [o for o in objs if o['cls'] == 'shared']:
            bpy.data.objects.remove(ob, do_unlink=True)
        with bpy.data.libraries.load(tmp, link=False) as (src, dst):
            dst.objects = list(src.objects)
        for ob in dst.objects:
            bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.update()
    for ob in [o for o in bpy.context.scene.objects if o.type == 'CAMERA']:
        bpy.data.objects.remove(ob, do_unlink=True)
    return data


def quay(tile, name):
    """The quay edge inside the tile: a granite wall from the street 1.6 m down to the water, facing the water."""
    mb = P.MB()
    sq = box(tile['x0'], -tile['z1'], tile['x1'], -tile['z0'])
    n = 0
    for a, b in PLANJ['boundary']:
        seg = LineString([a, b]).intersection(sq)
        for g in (seg.geoms if hasattr(seg, 'geoms') else [seg]):
            if g.geom_type != 'LineString' or g.length < 0.05:
                continue
            (x0, y0), (x1, y1) = g.coords[0], g.coords[-1]
            pa, pb = Vector((x0, y0, 0.0)), Vector((x1, y1, 0.0))
            t = (pb - pa).normalized()
            out = Vector((t.y, -t.x, 0))       # walkable ring CCW: the water is on the right
            dn = Vector((0, 0, -1.6))
            pts = [pa, pa + dn, pb + dn, pb]
            if (pts[1] - pts[0]).cross(pts[2] - pts[0]).dot(out) < 0:
                pts = pts[::-1]
            L = g.length
            mb.face(pts, 0, [(0, 0), (0, -1.6 / 1.8), (L / 1.8, -1.6 / 1.8), (L / 1.8, 0)], [0, 0, 0, 0])
            n += 1
    if not n:
        return None
    ob = mb.build(name, [LS.export_mat('stone')])
    me = ob.data
    if 'hag' in me.attributes:
        me.attributes.remove(me.attributes['hag'])
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    col = np.tile(np.array(list(LS.SPEC['stone']['color']) + [1.0], np.float32), len(me.loops))
    ca.data.foreach_set('color', col)
    return ob


def fnum(v):
    try:
        return float(str(v).replace(',', '.').split()[0])
    except Exception:
        return None


def occluders(tile, margin=45.0):
    """The houses and the ground around the tile, for the bake only (never exported): without them the tile's ground
    and facades get no shadow from a neighbour tile's houses, and the light jumps at every tile edge. The low sun
    (29 degrees) throws a 16 m house's shadow some 30 m. Blocks up to the eaves with a flat top halfway up the roof,
    heights as tools/slice/build_silhouette.py."""
    import random
    sq = box(tile['x0'], -tile['z1'], tile['x1'], -tile['z0'])
    zone = sq.buffer(margin, join_style=2)
    own = set(tile['buildings'])
    mb = bmesh.new()
    n = 0
    for o in PLANJ['outlines']:
        if o['id'] in own:
            continue
        pcs = [pc['poly'] for pc in PLANJ['carved'].get(str(o['id']), [])] or [o['poly']]
        for ring in pcs:
            pg = Polygon(ring)
            if not pg.intersects(zone):
                continue
            tg = o['tags']
            h, rh, lv = fnum(tg.get('height')), fnum(tg.get('roof:height')), fnum(tg.get('building:levels'))
            if h:
                eave = h - (rh if rh is not None else 4.5)
            elif lv:
                eave = 4.0 + (lv - 1) * 3.1
            else:
                eave = 4.0 + random.Random(o['id']).choice([3, 4, 4, 5]) * 3.1
            top = max(eave, 3.5) + 0.5 * (rh if rh is not None else 3.5)
            cs = list(pg.exterior.coords)[:-1]
            vb = [mb.verts.new((x, y, 0.0)) for x, y in cs]
            vt = [mb.verts.new((x, y, top)) for x, y in cs]
            for i in range(len(cs)):
                j = (i + 1) % len(cs)
                mb.faces.new((vb[i], vb[j], vt[j], vt[i]))
            try:
                mb.faces.new(vt)
            except ValueError:
                pass
            n += 1
    for ring, top in LM.occluder_blocks(tile['id']):   # a landmark that is no OSM house (the underground station)
        if not Polygon(ring).intersects(zone):
            continue
        cs = list(Polygon(ring).exterior.coords)[:-1]
        vb = [mb.verts.new((x, y, 0.0)) for x, y in cs]
        vt = [mb.verts.new((x, y, top)) for x, y in cs]
        for i in range(len(cs)):
            j = (i + 1) % len(cs)
            mb.faces.new((vb[i], vb[j], vt[j], vt[i]))
        try:
            mb.faces.new(vt)
        except ValueError:
            pass
        n += 1
    me = bpy.data.meshes.new('occluders')
    mb.to_mesh(me)
    mb.free()
    ob = bpy.data.objects.new('occluders', me)
    bpy.context.scene.collection.objects.link(ob)
    m = bpy.data.materials.new('occluder')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*P.lin((0.80, 0.70, 0.56)), 1)
    m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
    me.materials.append(m)
    # the ground around the tile, for the bounce light
    ring = zone.difference(sq)
    gm = bmesh.new()
    for g in (ring.geoms if hasattr(ring, 'geoms') else [ring]):
        loops = [[Vector((x, y, -0.002)) for x, y in list(g.exterior.coords)[:-1]]] + \
                [[Vector((x, y, -0.002)) for x, y in list(h.coords)[:-1]] for h in g.interiors]
        flat = [q for lp in loops for q in lp]
        vs = [gm.verts.new(q) for q in flat]
        from mathutils import geometry as mg
        for tri in mg.tessellate_polygon(loops):
            try:
                gm.faces.new([vs[i] for i in tri])
            except ValueError:
                pass
    gme = bpy.data.meshes.new('occluder_ground')
    gm.to_mesh(gme)
    gm.free()
    go = bpy.data.objects.new('occluder_ground', gme)
    bpy.context.scene.collection.objects.link(go)
    gmat = bpy.data.materials.new('occluder_ground')
    gmat.use_nodes = True
    gmat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*P.lin((0.52, 0.52, 0.50)), 1)
    gme.materials.append(gmat)
    log('occluders', n, 'houses around the tile')
    return [ob, go]


def main():
    args = parse_args()
    t_start = time.time()
    tile = next(t for t in PLANJ['tiles'] if t['id'] == args['tile'])
    out_dir = os.path.join(args['out'], tile['id'])
    OUT[0] = args['out']
    os.makedirs(os.path.join(out_dir, 'lm'), exist_ok=True)
    LV = tile_level(tile)
    # the slice builder's globals, swapped for this tile
    LS.LV = LV
    LS.BUILD_IDS = set(LV['buildings'])
    LS.BUILD_IDS -= LM.REPLACED
    LS.TEX_OUT = os.path.join(args['assets'], 'tex')
    LS.PHOTO_OUT = os.path.join(args['assets'], 'phototex')
    if os.path.abspath(args['assets']) != os.path.abspath(CITY):   # the shared detail textures, once
        import shutil
        os.makedirs(LS.TEX_OUT, exist_ok=True)
        os.makedirs(LS.PHOTO_OUT, exist_ok=True)
        for f in os.listdir(os.path.join(CITY, 'tex')):
            if not os.path.exists(os.path.join(LS.TEX_OUT, f)):
                shutil.copyfile(os.path.join(CITY, 'tex', f), os.path.join(LS.TEX_OUT, f))
    _brick = os.path.join(ROOT, 'src_assets', 'landmarks', 'tex', 'brick_detail.webp')
    if not os.path.exists(os.path.join(LS.TEX_OUT, 'brick_detail.webp')):
        import shutil
        os.makedirs(LS.TEX_OUT, exist_ok=True)
        shutil.copyfile(_brick, os.path.join(LS.TEX_OUT, 'brick_detail.webp'))
    _asph = os.path.join(ROOT, 'src_assets', 'utseende', 'asphalt_02_diff.webp')   # tools/slice/build_asphalt.py
    if os.path.exists(_asph) and not os.path.exists(os.path.join(LS.TEX_OUT, 'asphalt_02_diff.webp')):
        import shutil
        os.makedirs(LS.TEX_OUT, exist_ok=True)
        shutil.copyfile(_asph, os.path.join(LS.TEX_OUT, 'asphalt_02_diff.webp'))
    if args['facades'] and not RG:
        CF.install(P, LS, PLANJ, tile, args['assets'])
    CSG.install(P, LS)
    if RG:
        RG.install(P, LS, LM, PLANJ, CJ, tile, args)
    LS.LM_OUT = os.path.join(out_dir, 'lm')
    P.OPEN_DOORS[:] = [dict(house=it['house'], a=(it['door'][0][0], -it['door'][0][1]), b=(it['door'][1][0], -it['door'][1][1]),
                            h=it['door_h']) for it in LV['interiors']]
    LS.XM.clear()
    log('tile', tile['id'], len(tile['buildings']), 'houses,', len(LV['interiors']), 'rooms, photo' if tile['photo'] else '')
    if not LS.BUILD_IDS and not LV['interiors']:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        P.MATS.clear()
        P.make_materials()
        # ground only: still needs the sun and the sky of the pilot's world for the bake
        P.setup_world_camera(Vector((0, 0, 10)), Vector((0, 1, 0)), 0.1, dict(samples=16, quick=True, exposure=None), dict(P.VIEWS[LS.VIEW]))
        masses = []
    else:
        build_tile_passes(tile, LV, args['facades'])
        masses = LS.ST['masses']
    sc = bpy.context.scene
    photo_oids = set(LS.ST['photo']) if LS.ST['walls'] else set()
    if args['facades'] and not RG:
        CF.post_objects(P, list(sc.objects))
    fonts = [o for o in sc.objects if o.type == 'FONT']
    if fonts:
        bpy.ops.object.select_all(action='DESELECT')
        for o in fonts:
            o.data.resolution_u = 4
            o.select_set(True)
        bpy.context.view_layer.objects.active = fonts[0]
        bpy.ops.object.convert(target='MESH')
    # Stortorgsbrunnen, in the tile it stands in
    wx, wy = PLANJ['well']
    if 'stortorgsbrunnen' not in LM.REG and tile['x0'] <= wx < tile['x1'] and tile['z0'] <= -wy < tile['z1']:
        mb = P.MB()
        P.well(mb, (wx, wy))
        ob = mb.build('stortorgsbrunnen', [P.MATS['stone'], P.MATS['metal']])
        log('well in this tile')
    geo = [o for o in sc.objects if o.type == 'MESH']
    for o in geo:
        if o.data.users > 1:
            o.data = o.data.copy()
        o.data.transform(o.matrix_world)
        o.matrix_world = Matrix.Identity(4)
        LS.convert_object(o)
    # street space: the city's walkable area around the tile
    W = Polygon([(x, -z) for x, z in CJ['walkable'][0]], [[(x, -z) for x, z in h] for h in CJ['walkable'][1:]])
    for _pc in CJ.get('walkable_pieces', []):     # a block of the inner city with several pieces of land (tools/innerstad/)
        W = W.union(Polygon([(x, -z) for x, z in _pc[0]], [[(x, -z) for x, z in h] for h in _pc[1:]]).buffer(0))
    sq = box(tile['x0'], -tile['z1'], tile['x1'], -tile['z0'])
    bx = sq.buffer(60.0, join_style=2)
    S = W.intersection(bx)
    S_buf = S.buffer(0.3)
    shapely.prepare(S_buf)
    near = W.buffer(LS.NEAR_M).intersection(bx)
    shapely.prepare(near)
    LS.FAR[0] = W.buffer(LS.FAR_M).intersection(bx)
    shapely.prepare(LS.FAR[0])
    final, merged = [], {}
    tid = tile['id']
    if masses:
        oid_block, comps = LS.blocks_of(masses)
        tree = shapely.STRtree([m.poly for m in masses])
        LS.SHRUNK[:] = [m.poly.buffer(-0.02) for m in masses]
        centroids = [(m.poly.centroid.x, m.poly.centroid.y, m) for m in masses]

        def block_for(o):
            n = o.name.split('.')[0]
            if n[0] == 'b' and n[1:].isdigit():
                return oid_block.get(int(n[1:]), 'X')
            if 'owner' in o and o['owner'] in oid_block:
                return oid_block[o['owner']]
            if n.startswith('lanterns'):
                return 'L'
            c = sum((o.matrix_world @ Vector(b) for b in o.bound_box), Vector()) / 8
            m = min(centroids, key=lambda t: (t[0] - c.x) ** 2 + (t[1] - c.y) ** 2)[2]
            return oid_block[m.oid]
        groups = {}
        for o in geo:
            if o.name not in sc.objects or len(o.data.polygons) == 0:
                if o.name in sc.objects:
                    bpy.data.objects.remove(o, do_unlink=True)
                continue
            if o.name.startswith('stortorgsbrunnen'):
                groups.setdefault(('W', None), []).append(o)
                continue
            groups.setdefault((block_for(o), o.get('variant')), []).append(o)
        for (blk, var), objs in sorted(groups.items(), key=lambda kv: (str(kv[0][0]), str(kv[0][1]))):
            name = f'{tid}_' + (f'k{blk}' if blk not in ('L', 'W') else 'lanterns' if blk == 'L' else 'well') + (f'_{var}' if var else '')
            j = LS.join(objs, 'tmp_' + name)
            if var:
                j['variant'] = var
            for tier, part in LS.split_tiers(j, S_buf, near, tree, masses).items():
                if tier == 'lo':
                    part.name = part.data.name = name
                    final.append(part)
                else:
                    merged.setdefault((tier, var), []).append(part)
        for (tier, var), parts in sorted(merged.items(), key=lambda kv: (kv[0][0], str(kv[0][1]))):
            o = LS.join(parts, f'{tid}_{tier}' + (f'_{var}' if var else ''))
            if var:
                o['variant'] = var
            final.append(o)
    # landmarks (docs/stan-landmarken.md): own models, lightmapped like the houses
    lm_merged = {}
    for tier, part in LM.attach(tile, S_buf, near, masses, optional=LM_OPTIONAL):
        if tier == 'lo':
            final.append(part)
        else:
            lm_merged.setdefault(tier, []).append(part)
    for tier, parts in lm_merged.items():
        name = f'{tid}_{tier}'
        old = next((o for o in final if o.name == name), None)
        if old is not None:
            final.remove(old)
            parts = [old] + parts
        final.append(LS.join(parts, name))
    # ground: the tile's square on the island, without any house (0.4 m in under the walls, as in the slice)
    isl = Polygon(PLANJ['island'])
    allp = unary_union([Polygon(o['poly']) for o in PLANJ['outlines'] if Polygon(o['poly']).intersects(sq.buffer(2))] +
                       [Polygon(pc['poly']) for rr in PLANJ['carved'].values() for pc in rr if Polygon(pc['poly']).intersects(sq.buffer(2))])
    # ground in the passages, and in the open stretches of alley inside an outline (tools/slice/build_city.py open_gaps)
    cut = unary_union([Polygon(p['poly']) for p in PLANJ['passages'] + PLANJ.get('open_gaps', [])])
    built = allp.difference(cut) if not cut.is_empty else allp
    lm_cut = [Polygon(r) for r in LM.ground_cuts() if Polygon(r).intersects(sq.buffer(2))]   # the station's deck is its own ground
    if lm_cut:
        built = unary_union([built] + lm_cut)
    ground_all = isl.intersection(sq).difference(built.buffer(-0.4, join_style=2))
    slabs = unary_union([LineString(s['line']).buffer(3.3, cap_style=2) for s in PLANJ['streets']
                         if s['name'] in ('Västerlånggatan', 'Österlånggatan')]).intersection(sq.buffer(1))
    seen_g = S.buffer(0.5).intersection(LS.FAR[0])
    g_lo = ground_all.intersection(seen_g).intersection(near)
    g_mid = ground_all.intersection(seen_g).difference(near)
    g_hi = ground_all.difference(seen_g)
    # the carriageways as asphalt (tools/slice/build_asphalt.py, OSM surface=asphalt roads and cycleways)
    asph = None
    _ap = os.path.join(ROOT, 'src_assets', 'utseende', 'asphalt.json')
    if os.path.exists(_ap):
        asph = unary_union([Polygon(c[0], c[1:]) for c in json.load(open(_ap))['polygons']]).intersection(sq.buffer(1))
    # Junotäppan and the school yard are asphalt, not cobbles (tools/slice/junotappan.py; the photos named there)
    _jy = os.path.join(HERE, 'cache', 'junotappan.json')
    if os.path.exists(_jy):
        _J = json.load(open(_jy))
        yard_a = Polygon([(x, -z) for x, z in _J['yard']]).buffer(0.3).intersection(sq.buffer(1))
        if not yard_a.is_empty:
            asph = yard_a if asph is None else unary_union([asph, yard_a])
    for nm, g in ((f'{tid}_ground', g_lo), (f'{tid}_ground_mid', g_mid), (f'{tid}_ground_hi', g_hi)):
        if g.is_empty or g.area < 0.5:
            continue
        final.append(LS.build_ground(nm, g, slabs if not slabs.is_empty else Polygon(), asph))
    q = quay(tile, f'{tid}_quay')
    if q is not None:
        final.append(q)
    # interiors of the tile
    io = dict(stats={})
    kyrka = [it for it in LV['interiors'] if it.get('kind') == 'church']      # Storkyrkan: its own model, not a shop room
    LV['interiors'] = [it for it in LV['interiors'] if it.get('kind') != 'church']
    ky_lights = []
    if kyrka:
        import storkyrkan_inne as SKI
        ko, ky_lights, ky_stats = SKI.build(LS, f'{tid}_kyrka_int_props')
        final.append(ko)
        log('church room', ky_stats)
    if LV['interiors']:
        io = INT.build(LV, LS.export_mat, LS.SPEC)
        for k in ('interiors', 'props', 'caps'):
            if io[k] is not None:
                io[k].name = io[k].data.name = f'{tid}_' + io[k].name
                final.append(io[k])
    for o in final:
        for k in list(o.keys()):
            if k != 'variant':
                del o[k]
    log('objects', len(final), [o.name for o in final])
    # lightmap plan
    plan = {}

    def tier_of(o):
        n = o.name[len(tid) + 1:]
        if n.startswith(('hi', 'ground_hi', 'int_caps', 'int_props', 'quay')) or n.endswith('int_props'):
            return 'hi'
        if n.startswith(('mid', 'ground_mid')):
            return 'mid'
        return 'lo'
    for o in final:
        tier = tier_of(o)
        if tier == 'hi':
            plan[o.name] = dict(size=0, area_m2=round(LS.area_of(o), 1), lightmap=False, tier='hi')
            continue
        d = args['density_hi'] if tier == 'mid' else args['density_int'] if o.name.endswith('_interiors') else args['density']
        A = LS.area_of(o)
        size = int(min(args['max_size'], max(64, math.ceil(math.sqrt(A * d * d / 0.62) / 32) * 32)))
        LS.lightmap_uv(o, size)
        fill = LS.uv_fill(o)
        cap = args['max_size'] if tier == 'lo' else 1024
        size = int(min(cap, max(64, math.ceil(math.sqrt(A * d * d / max(fill, 0.02)) / 32) * 32)))
        plan[o.name] = dict(size=size, area_m2=round(A, 1), px_per_m=round(math.sqrt(fill * size * size / max(A, 1e-6)), 1),
                            uv_fill=round(fill, 3), tier=tier)
    lms = {o.name: [] for o in final}
    stats = {}
    sky = None
    if args['bake']:
        occ = occluders(tile)
        if RG:
            occ += RG.bake_occluders(tile)
        for m in LS.XM.values():
            LS.add_bake_nodes(m)
        GROUNDS = (f'{tid}_ground', f'{tid}_ground_mid')
        lm_objs = [o for o in final if plan[o.name]['size']]
        jobs = [('sol', 'puts', [o for o in lm_objs if o.get('variant') != 'foto'])]
        if any(o.get('variant') == 'foto' for o in final):
            jobs.append(('sol', 'foto', [o for o in lm_objs if o.get('variant') == 'foto' or o.name in GROUNDS]))
        LS.lighting('sol')
        if tid == PLANJ['tiles'][0]['id'] or not os.path.exists(os.path.join(CACHE_CITY, 'sky.json')):
            sky = LS.sky_probe()
            json.dump(sky, open(os.path.join(CACHE_CITY, 'sky.json'), 'w'))
        for light, scene_var, objs in jobs:
            for o in final:
                o.hide_render = (o.get('variant') not in (None, scene_var)) or o.name.endswith('int_caps')
            for o in objs:
                ground = o.name in GROUNDS
                var = o.get('variant') or (scene_var if (ground and len(jobs) > 1) else None)
                tag = f"{o.name}" + (f'_{scene_var}' if ground and len(jobs) > 1 else '')
                spp = args['samples'] if plan[o.name]['tier'] == 'lo' else max(64, args['samples'] // 2)
                f, st = LS.bake(o, plan[o.name]['size'], spp, tag)
                exr = os.path.join(LS.LM_OUT, f)
                im = bpy.data.images.load(exr)
                a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
                im.pixels.foreach_get(a)
                a = a.reshape(im.size[1], im.size[0], 4)[..., :3]    # rows bottom-up, as Blender keeps them
                npy = exr[:-4] + '.npy'
                np.save(npy, a.astype(np.float16))
                bpy.data.images.remove(im)
                os.remove(exr)
                lms[o.name].append(dict(lighting=light, variant=var, file=os.path.basename(npy)[3:-4]))
                stats[tag] = st
        # furniture: light into the vertex colours, then scaled into [0, 1] for gltfpack
        for o in final:
            o.hide_render = o.get('variant') not in (None, 'puts') or o.name.endswith('int_caps')
        for props in [o for o in final if o.name.endswith('int_props')]:
            key = 'vertex_int_props' if props.name == f'{tid}_int_props' else 'vertex_' + props.name[len(tid) + 1:]
            stats[key] = LS.bake_vertex(props, max(128, args['samples'] // 2))
        for o in final:
            o.hide_render = False
        for m in LS.XM.values():
            LS.remove_bake_nodes(m)
        for o in occ:
            bpy.data.objects.remove(o, do_unlink=True)
    # extras for the game: lightmaps per node, and the vertex colour scale
    for o in final:
        if lms[o.name]:
            o['lm'] = json.dumps(lms[o.name])
        if o.name.endswith('int_props'):
            me = o.data
            c = np.empty(len(me.loops) * 4, np.float32)
            me.color_attributes['Col'].data.foreach_get('color', c)
            c = c.reshape(-1, 4)
            # the lampshades' own corners reach ~80; they are drawn as glowing shades anyway: clip at the 99.9th percentile
            k = float(max(1.0, np.percentile(c[:, :3].max(1), 99.9)))
            c[:, :3] = np.minimum(c[:, :3] / k, 1.0)
            me.color_attributes['Col'].data.foreach_set('color', c.ravel())
            o['vc_scale'] = round(k, 4)
    glb = os.path.join(out_dir, f"{tid}.glb")
    bpy.ops.object.select_all(action='DESELECT')
    for o in final:
        o.select_set(True)
        me = o.data
        assert [l.name for l in me.uv_layers] in (['UVMap', 'LM'], ['UVMap']), (o.name, [l.name for l in me.uv_layers])
        me.color_attributes.active_color_name = 'Col'
        me.color_attributes.default_color_name = 'Col'
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_apply=False,
                              export_texcoords=True, export_normals=False, export_tangents=False,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_materials='EXPORT', export_keep_originals=True, export_image_format='AUTO',
                              export_extras=True, export_yup=True, export_lights=False, export_cameras=False,
                              export_animations=False, export_attributes=False)
    LS.post_glb(glb)
    tri, calls = {}, {}
    for o in final:
        o.data.calc_loop_triangles()
        tri[o.name] = len(o.data.loop_triangles)
        calls[o.name] = len({p.material_index for p in o.data.polygons})
    info = dict(tile=tid, built=time.strftime('%Y-%m-%d %H:%M'), seconds=round(time.time() - t_start, 1),
                houses=len(tile['buildings']), masses=len(masses), interiors=[it['id'] for it in LV['interiors'] + kyrka],
                photo=bool(photo_oids), photo_houses=sorted(photo_oids), meshes=sorted(tri), triangles=tri, drawcalls=calls,
                plan=plan, lightmaps={k: v for k, v in lms.items() if v}, stats=stats, interior_stats=io.get('stats', {}),
                samples=args['samples'], density=args['density'], signs=CSG.report(), entrances_dropped=STATS_DOORS,
                facades=dict(CF.STATE['stats'], photo=CF.STATE['photo'] and {k: v for k, v in CF.STATE['photo'].items() if k != 'walls'})
                if args['facades'] and not RG else None, region=RG.report() if RG else None)
    json.dump(info, open(os.path.join(out_dir, 'tile.json'), 'w'), indent=1)
    log('done', tid, info['seconds'], 's,', sum(tri.values()), 'triangles,', os.path.getsize(glb) // 1024, 'kB GLB')


if __name__ == '__main__':
    main()
