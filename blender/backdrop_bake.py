"""The near shores' lightmaps in Cycles (tools/backdrop/build_near.py): the island's sun and physical sky, the same as
blender/pilot_gamla_stan.py's setup_world_camera (SUN), so the shores are lit like the tiles beside them.

    /opt/homebrew/bin/blender -b -P blender/backdrop_bake.py [-- --samples 256 --only n-1_1]

In:  blender/cache/backdrop_near/bake.npz  per chunk: the proxies (triangles, lightmap uv, albedo) and the atlas size;
     the occluders (cornices, Stadsholmen's shore houses) and blender/cache/backdrop/backdrop_raw.glb (the far layer:
     houses, ground, trees) for shadows and bounce, and a water plane.
Out: blender/cache/backdrop_near/lm_<chunk>.npy  float16 irradiance (DIFFUSE, direct + indirect, no colour), rows
     bottom-up, denoised with OpenImageDenoise: six channels, the sun and sky together and then the sky alone (the
     sun hidden), for the evening (backdrop.js takes the sun's share away with the sun)
     blender/cache/backdrop_near/lmv_<chunk>.npy  the same per vertex of the chunk's tree crowns (bake.npz _TP), baked to
     a colour attribute on the smooth crowns; lmr_<chunk>.npy the same for its cliffs (_RP)
Game frame (x east, y up, z south) -> Blender (x, -z, y).
"""
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(HERE, 'cache', 'backdrop_near')
FAR = os.path.join(HERE, 'cache', 'backdrop', 'backdrop_raw.glb')
SUN = dict(az=238.0, el=29.0, energy=4.2, color=(1.0, 0.86, 0.70), sky=0.32)   # = pilot_gamla_stan.SUN
WATER_LEVEL = -1.35


def log(*a):
    print('[bak]', *a, flush=True)


def args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    a = dict(samples=256, only=None)
    for i, k in enumerate(argv):
        if k == '--samples':
            a['samples'] = int(argv[i + 1])
        if k == '--only':
            a['only'] = argv[i + 1].split(',')
    return a


def g2b(P):
    P = np.asarray(P, np.float64)
    return np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)


def mesh_obj(name, P, uv=None, alb=None):
    """Triangles (n*3 vertices, game frame) as an object, with the 'LM' uv and the 'Col' albedo per corner."""
    V = g2b(P)
    n = len(V) // 3
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V))
    me.vertices.foreach_set('co', V.astype(np.float32).ravel())
    me.loops.add(len(V))
    me.loops.foreach_set('vertex_index', np.arange(len(V), dtype=np.int32))
    me.polygons.add(n)
    me.polygons.foreach_set('loop_start', np.arange(0, len(V), 3, dtype=np.int32))
    me.polygons.foreach_set('loop_total', np.full(n, 3, np.int32))
    me.update(calc_edges=True)
    me.validate(clean_customdata=False)
    if uv is not None:
        l = me.uv_layers.new(name='LM')
        u = np.asarray(uv, np.float32).copy()
        u[:, 1] = 1.0 - u[:, 1]          # glTF v runs down from the top, Blender's up
        l.data.foreach_set('uv', u.ravel())
    if alb is not None:
        c = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        c.data.foreach_set('color', np.c_[np.asarray(alb, np.float32), np.ones(len(alb), np.float32)].ravel())
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


SUN_OBJ = None


def crown_obj(name, P, F, alb):
    """The trees' crowns of a chunk as one smooth mesh with shared vertices: the albedo in 'Col', the bake's target
    'Bake' (both per vertex)."""
    me = bpy.data.meshes.new(name)
    me.from_pydata(g2b(P).tolist(), [], np.asarray(F).tolist())
    me.update()
    me.shade_smooth()
    c = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    c.data.foreach_set('color', np.c_[np.asarray(alb, np.float32), np.ones(len(alb), np.float32)].ravel())
    b = me.color_attributes.new('Bake', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = b
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def material(name, color=None, vc=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.9
    if vc:
        a = nt.nodes.new('ShaderNodeVertexColor')
        a.layer_name = 'Col'
        nt.links.new(a.outputs['Color'], b.inputs['Base Color'])
    else:
        b.inputs['Base Color'].default_value = tuple(color) + (1,)
    return m


def world():
    global SUN_OBJ
    sc = bpy.context.scene
    az, el = math.radians(SUN['az']), math.radians(SUN['el'])
    dvec = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)))
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = SUN['energy']
    sun.data.color = SUN['color']
    sun.data.angle = math.radians(3.0)
    sun.rotation_euler = dvec.to_track_quat('Z', 'Y').to_euler()
    sc.collection.objects.link(sun)
    SUN_OBJ = sun
    w = bpy.data.worlds.new('sky')
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    sky = nt.nodes.new('ShaderNodeTexSky')
    sky.sky_type = 'MULTIPLE_SCATTERING'
    sky.sun_disc = False
    sky.sun_elevation = el
    sky.sun_rotation = az
    sky.altitude = 30
    sky.air_density = 1.0
    sky.aerosol_density = 1.6
    nt.links.new(sky.outputs[0], nt.nodes['Background'].inputs[0])
    nt.nodes['Background'].inputs[1].default_value = SUN['sky']
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'METAL'
    sc.cycles.device = 'GPU'
    sc.cycles.max_bounces = 4
    sc.cycles.diffuse_bounces = 3


def denoise(im, size):
    """OpenImageDenoise through the compositor (as blender/level_slice.py's oidn_to_exr), back as an array."""
    sc = bpy.context.scene
    raw = os.path.join(WORK, '_raw.exr')
    out = os.path.join(WORK, '_dn.exr')
    s = sc.render.image_settings
    s.file_format, s.color_depth, s.exr_codec, s.color_mode = 'OPEN_EXR', '32', 'ZIP', 'RGB'
    im.save_render(raw, scene=sc)
    src = bpy.data.images.load(raw)
    tree = bpy.data.node_groups.new('dn', 'CompositorNodeTree')
    sc.compositing_node_group = tree
    n_img = tree.nodes.new('CompositorNodeImage')
    n_img.image = src
    n_dn = tree.nodes.new('CompositorNodeDenoise')
    n_dn.inputs['HDR'].default_value = True
    o = tree.nodes.new('NodeGroupOutput')
    tree.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    tree.links.new(n_img.outputs[0], n_dn.inputs[0])
    tree.links.new(n_dn.outputs[0], o.inputs[0])
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.render.resolution_percentage = 100
    sc.render.use_compositing = True
    s.color_depth = '32'
    sc.render.filepath = out
    bpy.ops.render.render(write_still=True)
    sc.compositing_node_group = None
    bpy.data.node_groups.remove(tree)
    bpy.data.images.remove(src)
    dn = bpy.data.images.load(out)
    a = np.empty(size * size * 4, np.float32)
    dn.pixels.foreach_get(a)
    bpy.data.images.remove(dn)
    for p in (raw, out):
        os.remove(p)
    return a.reshape(size, size, 4)[..., :3]


def main():
    a = args()
    t0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    world()
    sc = bpy.context.scene
    d = np.load(os.path.join(WORK, 'bake.npz'))
    names = [str(n) for n in d['chunks']]
    # the scene: the far layer, Stadsholmen's shore houses and the cornices, the water
    occ_m = material('occ', (0.35, 0.34, 0.32))
    if os.path.exists(FAR):
        bpy.ops.import_scene.gltf(filepath=FAR)
        for o in list(bpy.context.selected_objects):
            if o.type == 'MESH':
                o.data.materials.clear()
                o.data.materials.append(occ_m)
        log('far layer', len([o for o in sc.objects if o.type == 'MESH']), 'meshes,', sum(len(o.data.polygons) for o in sc.objects if o.type == 'MESH'), 'triangles,', round(time.time() - t0, 1), 's')
    if len(d['occluders']):
        ob = mesh_obj('occluders', d['occluders'])
        ob.data.materials.append(occ_m)
    bpy.ops.mesh.primitive_plane_add(size=6000, location=(0, 0, WATER_LEVEL))
    bpy.context.active_object.data.materials.append(material('water', (0.04, 0.05, 0.05)))
    # every chunk's proxies are in the scene (the neighbours shade each other); one baked at a time
    vc = material('proxy', vc=True)
    objs = {}
    for n in names:
        ob = mesh_obj('p_' + n, d[n + '_P'], d[n + '_UV'], d[n + '_A'])
        m = vc.copy()
        m.name = 'bake_' + n
        ob.data.materials.append(m)
        objs[n] = ob
    log(len(names), 'chunks in the scene', round(time.time() - t0, 1), 's')
    sc.cycles.samples = a['samples']
    sc.cycles.use_denoising = False
    sc.render.bake.margin = 2
    sc.render.bake.margin_type = 'EXTEND'
    # lit per vertex: the trees' crowns (T, out lmv_) and the cliffs (R, out lmr_)
    vsets = {}
    for n in names:
        for pre in ('T', 'R'):
            if f'{n}_{pre}P' in d.files:
                ob = crown_obj(f'{pre}_{n}', d[f'{n}_{pre}P'], d[f'{n}_{pre}F'], d[f'{n}_{pre}A'])
                m = vc.copy()
                m.name = f'vlit_{pre}_{n}'
                ob.data.materials.append(m)
                vsets.setdefault(n, []).append((pre, ob))
    log(sum(len(v) for v in vsets.values()), 'vertex-lit sets')

    def bake_chunk(n, S):
        """The chunk's lightmap and its crowns' light with the lights as they are now."""
        ob = objs[n]
        m = ob.data.materials[0]
        im = bpy.data.images.new('lm_' + n, S, S, alpha=False, float_buffer=True)
        im.colorspace_settings.name = 'Linear Rec.709'
        tn = m.node_tree.nodes.new('ShaderNodeTexImage')
        tn.image = im
        uvn = m.node_tree.nodes.new('ShaderNodeUVMap')
        uvn.uv_map = 'LM'
        m.node_tree.links.new(uvn.outputs[0], tn.inputs[0])
        m.node_tree.nodes.active = tn
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        sc.render.bake.target = 'IMAGE_TEXTURES'
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=2, use_clear=True)
        arr = denoise(im, S)
        bpy.data.images.remove(im)
        m.node_tree.nodes.remove(tn)
        m.node_tree.nodes.remove(uvn)
        vtx = {}
        for pre, co in vsets.get(n, []):
            bpy.ops.object.select_all(action='DESELECT')
            co.select_set(True)
            bpy.context.view_layer.objects.active = co
            sc.render.bake.target = 'VERTEX_COLORS'
            bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True)
            v = np.empty(len(co.data.vertices) * 4, np.float32)
            co.data.color_attributes['Bake'].data.foreach_get('color', v)
            vtx[pre] = v.reshape(-1, 4)[:, :3]
        return arr, vtx

    for n in names:
        if a['only'] and n not in a['only']:
            continue
        S = int(d[n + '_S'][0])
        t1 = time.time()
        SUN_OBJ.hide_render = False
        full, vfull = bake_chunk(n, S)
        SUN_OBJ.hide_render = True
        sky, vsky = bake_chunk(n, S)
        SUN_OBJ.hide_render = False
        np.save(os.path.join(WORK, f'lm_{n}.npy'), np.concatenate([full, sky], 2).astype(np.float16))
        for pre, f in (('T', 'lmv'), ('R', 'lmr')):
            if pre in vfull:
                np.save(os.path.join(WORK, f'{f}_{n}.npy'), np.concatenate([vfull[pre], vsky[pre]], 1).astype(np.float16))
        used = full.max(2) > 0
        log(n, S, 'px', round(time.time() - t1, 1), 's, median', round(float(np.median(full[used].mean(1))), 3) if used.any() else 0,
            'sky share', round(float(np.median(sky[used].mean(1) / np.maximum(full[used].mean(1), 1e-6))), 2) if used.any() else 0)
    log('done', round(time.time() - t0, 1), 's')


main()
