"""Cycles renders of the landmarks next to their reference photos, from the photo's viewpoint (docs/stan-landmarken.md).

    /opt/homebrew/bin/blender -b -P blender/landmarks/preview.py -- --lm storkyrkan [--view 0] [--samples 64]
        [--radius 90] [--no-context] [--out DIR]
    /opt/homebrew/bin/blender -b -P blender/landmarks/preview.py -- --skyline [--view 0]     # every landmark's
        low version among the island's houses as blocks, from Katarinahissen (the silhouette check)

The context is the city as the tile build makes it: the pilot's houses (blender/city_build.py build_tile_passes with
the landmark's OSM ids left out, as the integration does), the ground, and the landmark through landmarks.attach().
Materials are the export materials the game gets (texture x vertex colour); there is no bake, Cycles lights the
scene directly with the pilot's sun and sky. Writes <out>/<lm>_<view>.png; tools in the doc put them beside the photo.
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
from mathutils import Vector, Matrix         # noqa: E402
import city_build as CB                      # noqa: E402  (imports level_slice and the pilot, patches tints)
LS, P = CB.LS, CB.P
import landmarks as LM                       # noqa: E402
import kit                                   # noqa: E402
from shapely.geometry import Polygon, Point, box   # noqa: E402
from shapely.ops import unary_union          # noqa: E402

SCR = os.environ.get('LM_OUT', '/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/utseende/landmarken')
CU = os.path.join(ROOT, 'src_assets', 'utseende', 'commons')
CL = os.path.join(ROOT, 'src_assets', 'landmarks', 'refs')

# viewpoints matched by eye to the reference photos: camera, target, vertical field of view, lens shift
VIEWS = {
    'storkyrkan': [
        dict(ref=os.path.join(CL, 'storkyrkan', 'Storkyrkan_2025_01.jpg'), cam=(84.0, 85.5, 1.6), look=(9.8, 94.0, 1.6), vfov=41, shift_y=0.31, size=(1080, 1080)),
        dict(ref=os.path.join(CU, 'storkyrkan', 'T_rnet_til_Storkyrkan_i_Gamla_Stan_i_Stockholm.JPG'), cam=(-36.0, 28.0, 1.6), look=(-49.0, 78.0, 38.0), vfov=50, size=(720, 1080)),
    ],
    'tyska-kyrkan': [
        dict(ref=os.path.join(CL, 'tyska-kyrkan', 'Tyska_Kyrkan_Stockholm.jpg'), cam=(-8.0, -135.0, 1.6), look=(38.9, -103.6, 50.0), vfov=60, size=(810, 1080)),
        dict(ref=os.path.join(CL, 'tyska-kyrkan', 'Stockholm_2019_08_12_Gamla_Stan_Tyska_kyrkan_b.jpg'), cam=(10.0, -119.0, 1.6), look=(38.9, -103.6, 66.0), vfov=48, size=(720, 1080)),
    ],
    'slottet-ost': [
        dict(ref=os.path.join(CU, 'slottet-slottsbacken', 'Slottsbacken_2006.jpg'), cam=(185.0, 160.0, 2.5), look=(60.0, 140.0, 15.0), vfov=45, size=(1060, 720), also=['storkyrkan']),
        dict(ref=os.path.join(CU, 'slottet-slottsbacken', 'Storkyrkan_Kungliga_slottet_Obelisk_at_Slottsbacken_Stockholm_2016_01.jpg'), cam=(95.0, 112.0, 1.6), look=(9.8, 94.0, 12.0), vfov=48, size=(1280, 720), also=['storkyrkan', 'obelisken']),
        dict(ref=os.path.join(CU, 'slottet-lejonbacken', 'Stockholm_Palace_north_facade_March_2007.jpg'), cam=(70.0, 470.0, 3.0), look=(70.0, 260.0, 15.0), vfov=30, size=(1080, 720)),
    ],
    'borshuset': [
        dict(ref=os.path.join(CL, 'borshuset', 'B_rshuset__Stockholm__2019__01_.jpg'), cam=(-2.0, -12.0, 1.6), look=(-3.0, 18.0, 9.5), vfov=58, size=(1200, 900)),
    ],
    'stortorget-gavlar': [
        dict(ref=os.path.join(CU, 'stortorget', 'Schantzska_huset_and_Seyfridtzska_huset_at_Stortorget_Stockholm_18931994410_.jpg'), cam=(-8.0, -6.0, 1.6), look=(-28.0, -11.0, 12.0), vfov=62, size=(960, 720), also=['stortorgsbrunnen']),
        dict(ref=os.path.join(CU, 'stortorget', 'Schantzska_huset_and_Seyfridtzska_huset_buildings_Stortorget_Gamla_stan_Stockhol.jpg'), cam=(-6.0, -14.0, 1.6), look=(-28.0, -10.0, 14.0), vfov=55, size=(720, 1080), also=['stortorgsbrunnen']),
    ],
    'stortorgsbrunnen': [
        dict(ref=os.path.join(CU, 'stortorgsbrunnen', 'Stortorgsbrunnen_aug_2019.jpg'), cam=(9.5, -9.5, 1.6), look=(5.0, -3.0, 1.2), vfov=55, size=(1080, 780), also=['stortorget-gavlar', 'borshuset']),
    ],
    'finska-kyrkan': [
        dict(ref=os.path.join(CL, 'finska-kyrkan', '2023_Finska_kyrkan__Stockholm.jpg'), cam=(101.0, 102.0, 1.6), look=(93.0, 76.0, 7.0), vfov=55, size=(1080, 800)),
    ],
    'riddarhuset': [
        dict(ref=os.path.join(CL, 'riddarhuset', 'Riddarhuset_September_2015_01.jpg'), cam=(-325.0, 145.0, 1.6), look=(-292.0, 106.0, 10.0), vfov=45, size=(1280, 720)),
    ],
    'sankt-goran': [
        dict(ref=os.path.join(CU, 'kopmantorget', 'Sankt_G_ran_och_draken_K_pmantorget_Gamla_Stan_Stockholm_2019_08_13_f.jpg'), cam=(162.0, 8.5, 2.0), look=(166.8, 12.2, 5.0), vfov=50, size=(720, 1080)),
    ],
    'marten-trotzigs-grand': [
        dict(ref=os.path.join(CU, 'marten-trotzigs-grand', 'M_rten_Trotzigs_gr_nd_-_20230930_-_13.jpg'), cam=(107.0, -239.5, 1.6), look=(113.0, -220.0, 3.0), vfov=60, size=(720, 1080)),
    ],
    'jarntorget': [
        dict(ref=os.path.join(CL, 'jarntorget', 'J_rntorget_Stockholm_2022-09-20_01.jpg'), cam=(118.0, -262.0, 1.6), look=(160.0, -255.0, 8.0), vfov=60, size=(1280, 860)),
        dict(ref=os.path.join(CU, 'jarntorget', 'J_rntorget_aug_2019b.jpg'), cam=(128.0, -250.0, 1.6), look=(152.0, -256.0, 12.0), vfov=58, size=(1280, 960)),
    ],
}


def log(*a):
    print('[lm-preview]', *a, flush=True)


def args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    a = dict(lm=None, view=0, samples=64, radius=90.0, context=True, out=SCR, skyline=False, res=None)
    i = 0
    while i < len(argv):
        k = argv[i]
        if k == '--lm':
            a['lm'] = argv[i + 1]; i += 1
        elif k == '--view':
            a['view'] = int(argv[i + 1]); i += 1
        elif k == '--samples':
            a['samples'] = int(argv[i + 1]); i += 1
        elif k == '--radius':
            a['radius'] = float(argv[i + 1]); i += 1
        elif k == '--no-context':
            a['context'] = False
        elif k == '--skyline':
            a['skyline'] = True
        elif k == '--out':
            a['out'] = argv[i + 1]; i += 1
        i += 1
    return a


def context_tile(cam, look, radius, lm_ids):
    """A tile dict holding the houses near the camera and near the landmark (the pilot builds them as one view)."""
    cx, cy = cam[0], cam[1]
    tx, ty = look[0], look[1]
    ids = []
    for o in PLAN['outlines']:
        c = Polygon(o['poly']).centroid
        if math.hypot(c.x - cx, c.y - cy) < radius or math.hypot(c.x - tx, c.y - ty) < radius * 0.7:
            ids.append(o['id'])
    xs = [cx, tx]
    ys = [cy, ty]
    return dict(id='preview', x0=min(xs) - radius, x1=max(xs) + radius, z0=-max(ys) - radius, z1=-min(ys) + radius,
                buildings=ids, interiors=[], photo=False)


PLAN = CB.PLANJ


def setup_scene(tile, lm_ids, context=True):
    LV = CB.tile_level(tile)
    LS.LV = LV
    LS.BUILD_IDS = set(LV['buildings']) - LM.REPLACED
    tex = os.path.join(SCR, 'tex')          # the city's shared textures plus the landmarks' brick
    os.makedirs(tex, exist_ok=True)
    import shutil
    for d in (os.path.join(CB.CITY, 'tex'), os.path.join(ROOT, 'src_assets', 'landmarks', 'tex')):
        for f in os.listdir(d):
            if not os.path.exists(os.path.join(tex, f)):
                shutil.copy(os.path.join(d, f), tex)
    LS.TEX_OUT = tex
    LS.PHOTO_OUT = os.path.join(CB.CITY, 'phototex')
    LS.LM_OUT = os.path.join(SCR, 'lm_unused')
    P.OPEN_DOORS[:] = []
    LS.XM.clear()
    if context and LS.BUILD_IDS:
        CB.build_tile_passes(tile, LV)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        P.MATS.clear()
        P.make_materials()
        P.setup_world_camera(Vector((0, 0, 10)), Vector((0, 1, 0)), 0.1, dict(samples=16, quick=True, exposure=None), dict(P.VIEWS[LS.VIEW]))
        for ob in [o for o in bpy.context.scene.objects if o.type == 'CAMERA']:
            bpy.data.objects.remove(ob, do_unlink=True)
        LS.ST['masses'] = []
    sc = bpy.context.scene
    fonts = [o for o in sc.objects if o.type == 'FONT']
    if fonts:
        bpy.ops.object.select_all(action='DESELECT')
        for o in fonts:
            o.data.resolution_u = 4
            o.select_set(True)
        bpy.context.view_layer.objects.active = fonts[0]
        bpy.ops.object.convert(target='MESH')
    for o in [o for o in sc.objects if o.type == 'MESH']:
        if o.data.users > 1:
            o.data = o.data.copy()
        o.data.transform(o.matrix_world)
        o.matrix_world = Matrix.Identity(4)
        LS.convert_object(o)
    lm_objs = []
    for k in lm_ids:
        t0 = time.time()
        objs = LM.build(k)
        for o in objs:
            LS.convert_object(o)
        lm_objs += objs
        log(k, len(objs), 'objects', sum(len(o.data.polygons) for o in objs), 'faces', round(time.time() - t0, 1), 's')
    # ground: the island in the tile's box, without the houses
    isl = Polygon(PLAN['island'])
    sq = box(tile['x0'], -tile['z1'], tile['x1'], -tile['z0'])
    allp = unary_union([Polygon(o['poly']) for o in PLAN['outlines'] if Polygon(o['poly']).intersects(sq)])
    g = isl.intersection(sq).difference(allp.buffer(-0.4, join_style=2))
    LS.build_ground('ground', g, Polygon())
    # water
    me = bpy.data.meshes.new('water')
    x0, x1, y0, y1 = tile['x0'] - 400, tile['x1'] + 400, -tile['z1'] - 400, -tile['z0'] + 400
    me.from_pydata([(x0, y0, -1.35), (x1, y0, -1.35), (x1, y1, -1.35), (x0, y1, -1.35)], [], [(0, 1, 2, 3)])
    wat = bpy.data.objects.new('water', me)
    sc.collection.objects.link(wat)
    m = bpy.data.materials.new('water')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.02, 0.035, 0.04, 1)
    b.inputs['Roughness'].default_value = 0.12
    me.materials.append(m)
    return lm_objs


def camera(v, samples):
    sc = bpy.context.scene
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.angle_y = math.radians(v['vfov'])
    cam.data.clip_start = 0.3
    cam.data.clip_end = 3000
    cam.data.shift_y = v.get('shift_y', 0.0)
    cam.data.shift_x = v.get('shift_x', 0.0)
    cp, lk = Vector(v['cam']), Vector(v['look'])
    cam.location = cp
    cam.rotation_euler = (lk - cp).to_track_quat('-Z', 'Y').to_euler()
    w, h = v.get('size', (1280, 720))
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.resolution_percentage = 100
    sc.cycles.samples = samples
    sc.view_settings.exposure = v.get('exposure', 0.0)


def skyline(a):
    """The island as the silhouette shows it (tools/slice/build_silhouette.py heights and roofs, the plan's tints)
    with every landmark's low version in place of its OSM block, from Katarinahissen."""
    import random
    LS.TEX_OUT = os.path.join(SCR, 'tex')       # filled by an earlier run of setup_scene or export.py
    bpy.ops.wm.read_factory_settings(use_empty=True)
    P.MATS.clear()
    P.make_materials()
    LS.XM.clear()
    P.setup_world_camera(Vector((0, 0, 10)), Vector((0, 1, 0)), 0.1, dict(samples=16, quick=True, exposure=None), dict(P.VIEWS[LS.VIEW]))
    for ob in [o for o in bpy.context.scene.objects if o.type == 'CAMERA']:
        bpy.data.objects.remove(ob, do_unlink=True)
    sys.path.insert(0, os.path.join(ROOT, 'tools', 'slice'))
    import build_silhouette as BS
    objs = []
    for o in PLAN['outlines']:
        if o['id'] in LM.REPLACED:
            continue
        pt = kit.Part(f"b{o['id']}", tint=tuple(PLAN['tints'].get(str(o['id']), (0.8, 0.7, 0.55))), roof=BS.ROOFS[random.Random(o['id'] * 7 + 3).choice([0, 0, 0, 1, 1, 2, 3])])
        eave, rise = BS.heights(o['id'], o['tags'])
        ring = kit.ring_ccw(o['poly'][:-1] if o['poly'][0] == o['poly'][-1] else o['poly'])
        kit.prism(pt.mb, ring, 0.0, eave, kit.K['plaster'], top=False)
        top = kit.frustum_ring(ring, 0.55)
        for i in range(len(ring)):
            j = (i + 1) % len(ring)
            kit.face(pt.mb, [(*ring[i], eave), (*ring[j], eave), (*top[j], eave + rise), (*top[i], eave + rise)], kit.K['roofmetal'],
                     (ring[i][0] + ring[j][0] - 2 * top[i][0], ring[i][1] + ring[j][1] - 2 * top[i][1], 1.0))
        kit.tri_fan_poly(pt.mb, [top], eave + rise, kit.K['roofmetal'])
        ob = pt.build()
        if ob:
            objs.append(ob)
    for k in LM.REG:
        if not LM.REG[k].get('optional'):
            objs += LM.build_low(k)
    for o in objs:
        LS.convert_object(o)
    isl = Polygon(PLAN['island'])
    allp = unary_union([Polygon(o['poly']) for o in PLAN['outlines']])
    LS.build_ground('ground', isl.difference(allp.buffer(-0.4, join_style=2)), Polygon())
    me = bpy.data.meshes.new('water')
    me.from_pydata([(-3000, -3000, -1.35), (3000, -3000, -1.35), (3000, 3000, -1.35), (-3000, 3000, -1.35)], [], [(0, 1, 2, 3)])
    wat = bpy.data.objects.new('water', me)
    bpy.context.scene.collection.objects.link(wat)
    m = bpy.data.materials.new('water')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.02, 0.035, 0.04, 1)
    b.inputs['Roughness'].default_value = 0.12
    me.materials.append(m)
    v = SKY[a['view']]
    camera(v, a['samples'])
    out = os.path.join(a['out'], f"skyline_{a['view']}.png")
    bpy.context.scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    log('wrote', out)


SKY = [dict(ref=os.path.join(CL, 'skyline', 'Gamla_Stan_from_Katarinahissen.jpg'), cam=(154.0, -613.0, 36.0), look=(20.0, -104.0, 15.0), vfov=18, size=(1200, 900)),
       dict(ref=None, cam=(-20.0, -130.0, 1.7), look=(39.0, 300.0, 30.0), vfov=60, size=(1280, 720))]


def main():
    a = args()
    os.makedirs(a['out'], exist_ok=True)
    t0 = time.time()
    if a['skyline']:
        skyline(a)
        return
    v = VIEWS[a['lm']][a['view']]
    lms = [a['lm']] + [k for k in v.get('also', []) if k in LM.REG]
    if a['lm'] == 'slottet-ost':
        lms.append('slottet-vast')
    tile = context_tile(v['cam'], v['look'], a['radius'], lms)
    setup_scene(tile, lms, a['context'])
    camera(v, a['samples'])
    out = os.path.join(a['out'], f"{a['lm']}_{a['view']}.png")
    bpy.context.scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    log('wrote', out, round(time.time() - t0, 1), 's')


if __name__ == '__main__':
    main()
