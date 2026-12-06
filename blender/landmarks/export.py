"""The landmarks' outputs for the tile build (docs/stan-landmarken.md):

    /opt/homebrew/bin/blender -b -P blender/landmarks/export.py               # GLBs, silhouette.json, placement.json
    /opt/homebrew/bin/blender -b -P blender/landmarks/export.py -- --attach-test t-1_-2
        # a dry run of the integration in one tile: the houses as city_build.py builds them with the landmark's OSM
        # ids left out, then landmarks.attach() (convert, join, split into tiers), without bake or export

Writes into src_assets/landmarks/:
    <id>.glb            the landmark alone with the export materials (for a look in a viewer; the tile build makes
                        its own geometry through landmarks.attach(), these files are not shipped)
    silhouette.json     per landmark: the tile and the low version as triangles in the city's frame (x, y up, z
                        south), a linear colour per vertex, for tools/slice/build_silhouette.py
    placement.json      per landmark: tile, the OSM ids it replaces, anchor, bounding box, height, triangles, collision
                        to add (obstacles), towers (for the fog), optional or not, licence notes
Nothing is written under web/ or blender/cache/city/.
"""
import json
import math
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
BL = os.path.dirname(HERE)
ROOT = os.path.dirname(BL)
sys.path.insert(0, BL)
sys.path.insert(0, HERE)

import bpy                                   # noqa: E402
import numpy as np                           # noqa: E402
from mathutils import Matrix                 # noqa: E402
import city_build as CB                      # noqa: E402
LS, P = CB.LS, CB.P
import landmarks as LM                       # noqa: E402

OUT = os.path.join(ROOT, 'src_assets', 'landmarks')
SCR = os.environ.get('LM_OUT', '/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/utseende/landmarken')


def log(*a):
    print('[lm-export]', *a, flush=True)


def tex_dir():
    import shutil
    tex = os.path.join(SCR, 'tex')
    os.makedirs(tex, exist_ok=True)
    for d in (os.path.join(CB.CITY, 'tex'), os.path.join(OUT, 'tex')):
        for f in os.listdir(d):
            if not os.path.exists(os.path.join(tex, f)):
                shutil.copy(os.path.join(d, f), tex)
    return tex


def empty_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    P.MATS.clear()
    P.make_materials()
    LS.XM.clear()


def tris_of(objs):
    """World triangles and linear vertex colours of converted objects, in the city's frame (x, z up -> y, -y)."""
    pos, col = [], []
    for o in objs:
        me = o.data
        me.calc_loop_triangles()
        c = np.empty(len(me.loops) * 4, np.float32)
        me.color_attributes['Col'].data.foreach_get('color', c)
        c = c.reshape(-1, 4)
        for t in me.loop_triangles:
            for li in t.loops:
                v = me.vertices[me.loops[li].vertex_index].co
                pos += [round(v.x, 3), round(v.z, 3), round(-v.y, 3)]
                col += [round(float(x), 4) for x in c[li, :3]]
    return pos, col


def bbox_of(objs):
    xs, ys, zs = [], [], []
    for o in objs:
        for v in o.data.vertices:
            xs.append(v.co.x)
            ys.append(v.co.y)
            zs.append(v.co.z)
    return [round(min(xs), 2), round(min(ys), 2), round(min(zs), 2), round(max(xs), 2), round(max(ys), 2), round(max(zs), 2)]


TOWERS = {   # the tops the whole island should see over the fog: (x, y) in the plan and the height (m)
    'storkyrkan': [(-49.0, 78.6, 65.5)],
    'tyska-kyrkan': [(38.9, -103.6, 97.2)],
    'borshuset': [(-3.7, 26.1, 31.6)],
    'obelisken': [(40.75, 95.45, 22.0)],
}


def main_export():
    os.makedirs(OUT, exist_ok=True)
    LS.TEX_OUT = tex_dir()
    sil, place = {}, {}
    for k, e in LM.REG.items():
        t0 = time.time()
        empty_scene()
        objs = LM.build(k)
        for o in objs:
            LS.convert_object(o)
        tri = 0
        for o in objs:
            o.data.calc_loop_triangles()
            tri += len(o.data.loop_triangles)
        glb = os.path.join(OUT, f'{k}.glb')
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_apply=False,
                                  export_texcoords=True, export_normals=False, export_vertex_color='ACTIVE',
                                  export_materials='EXPORT', export_image_format='AUTO', export_extras=True,
                                  export_yup=True, export_lights=False, export_cameras=False, export_animations=False)
        bb = bbox_of(objs)
        empty_scene()
        low = LM.build_low(k)
        for o in low:
            LS.convert_object(o)
        pos, col = tris_of(low)
        sil[k] = dict(tile=LM.TILE_OF[k], positions=pos, colors=col)
        anchor = list(e.get('anchor') or LM._Poly(LM.OUTL[e['osm'][0]]['poly']).centroid.coords[0])
        place[k] = dict(name=e['name'], prio=e['prio'], tile=LM.TILE_OF[k], optional=bool(e.get('optional')),
                        osm_replaced=sorted(set(e['osm']) | {pc['id'] for o in e['osm'] for pc in LM.PLAN['carved'].get(str(o), [])}),
                        anchor=[round(anchor[0], 2), round(anchor[1], 2)], bbox_plan=bb, top_m=bb[5], triangles=tri,
                        low_triangles=len(pos) // 9, obstacles=LM.obstacles(k), towers=TOWERS.get(k, []),
                        glb=os.path.relpath(glb, ROOT))
        log(k, LM.TILE_OF[k], tri, 'triangles,', len(pos) // 9, 'low,', os.path.getsize(glb) // 1024, 'kB,', round(time.time() - t0, 1), 's')
    towers = {}
    for k in LM.TOWER_CUT:
        empty_scene()
        objs = LM.build(k)
        for o in objs:
            LS.convert_object(o)
        objs = LM.cut_tower(objs, k, 'above')
        pos, col = tris_of(objs)
        (cx, cy), r, zc = LM.TOWER_CUT[k]
        towers[k] = dict(tile=LM.TILE_OF[k], cut=dict(x=cx, z=-cy, r=r, y=zc), positions=pos, colors=col)
        log('tower', k, len(pos) // 9, 'triangles')
    json.dump(dict(frame='plan: x east, y north, z up, m; silhouette positions in the city frame (x, y up, z = -north)',
                   landmarks=sil, towers=towers), open(os.path.join(OUT, 'silhouette.json'), 'w'), separators=(',', ':'))
    json.dump(dict(frame='plan: x east, y north, m (city.json z = -y)', made=time.strftime('%Y-%m-%d %H:%M'),
                   brick_texture='src_assets/landmarks/tex/brick_detail.webp (CC0, Poly Haven Brick Wall 09) -> city tex/',
                   landmarks=place), open(os.path.join(OUT, 'placement.json'), 'w'), indent=1, ensure_ascii=False)
    log('wrote', os.path.join(OUT, 'placement.json'))


def attach_test(tid, optional=()):
    """city_build.main() up to the tiers, with the integration's three changes, no bake."""
    from shapely.geometry import Polygon, box
    import shapely
    tile = next(t for t in CB.PLANJ['tiles'] if t['id'] == tid)
    LV = CB.tile_level(tile)
    LS.LV = LV
    LS.BUILD_IDS = set(LV['buildings']) - LM.REPLACED                     # integration 1
    LS.TEX_OUT = tex_dir()
    LS.PHOTO_OUT = os.path.join(CB.CITY, 'phototex')
    LS.LM_OUT = os.path.join(SCR, 'lm_unused')
    P.OPEN_DOORS[:] = [dict(house=it['house'], a=(it['door'][0][0], -it['door'][0][1]), b=(it['door'][1][0], -it['door'][1][1]),
                            h=it['door_h']) for it in LV['interiors']]
    LS.XM.clear()
    t0 = time.time()
    if LS.BUILD_IDS:
        CB.build_tile_passes(dict(tile, photo=False), LV)
        masses = LS.ST['masses']
    else:
        empty_scene()
        masses = []
    sc = bpy.context.scene
    geo = [o for o in sc.objects if o.type == 'MESH']
    for o in geo:
        if o.data.users > 1:
            o.data = o.data.copy()
        o.data.transform(o.matrix_world)
        o.matrix_world = Matrix.Identity(4)
        LS.convert_object(o)
    W = Polygon([(x, -z) for x, z in CB.CJ['walkable'][0]], [[(x, -z) for x, z in h] for h in CB.CJ['walkable'][1:]])
    sq = box(tile['x0'], -tile['z1'], tile['x1'], -tile['z0'])
    bx = sq.buffer(60.0, join_style=2)
    S = W.intersection(bx)
    S_buf = S.buffer(0.3)
    shapely.prepare(S_buf)
    near = W.buffer(LS.NEAR_M).intersection(bx)
    shapely.prepare(near)
    LS.FAR[0] = W.buffer(LS.FAR_M).intersection(bx)
    shapely.prepare(LS.FAR[0])
    LS.SHRUNK[:] = [m.poly.buffer(-0.02) for m in masses]
    got = LM.attach(tile, S_buf, near, masses, optional)                   # integration 2
    for tier, o in got:
        o.data.calc_loop_triangles()
        log('attach', tid, tier, o.name, len(o.data.loop_triangles), 'triangles', [m.name for m in o.data.materials])
    log('houses built', len(masses), 'masses; ids left out', sorted(set(LV['buildings']) & LM.REPLACED), round(time.time() - t0, 1), 's')


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if '--attach-test' in argv:
        attach_test(argv[argv.index('--attach-test') + 1], tuple(a for a in argv if a.startswith('marten-trotzigs-grand-smal')))
    else:
        main_export()
