"""Preview and check the exported heroes, the way the game will play them.

    blender -b -P blender/heroes_preview.py [-- girl|boy ...] [rest] [views=front,back,game,hand,face,backclose,side,feet]
                                            [poses=aim,jog,idle,shoot] [tag=<variant built with heroes.py tag=>]

For each hero this reads web/public/assets/hero_<name>.glb, appends the UAL1 clips to a copy (renamed from
Rigify to UE bone names, constant translation tracks dropped: the runtime clips' recipe), imports that copy
into an empty scene with Blender's glTF importer, poses Pistol_Aim_Neutral and a mid-stride frame of
Jog_Fwd_Loop, and renders Cycles previews to blender/cache/heroes_<name>_<pose>_<view>.png. It also prints
the file's checks: bone names and rest pose against the source rig, skin, Muzzle node, triangles, size.
With 'rest' it renders blender/cache/heroes_<name>.blend (saved by heroes.py, T-pose) instead.
"""
import json
import math
import os
import struct
import sys

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, 'cache')
ASSETS = os.path.join(ROOT, 'web', 'public', 'assets')
QA = os.path.expanduser('~/Projects/_assets/quaternius')
UAL1 = os.path.join(QA, 'ual1/extracted/Animation Library[Standard]/Godot/AnimationLibrary_Godot_Standard.glb')
UBC = os.path.join(QA, 'base-characters/extracted/Universal Base Characters[Standard]/Base Characters/Godot - UE')
SOURCE = {'girl': 'Superhero_Female_FullBody', 'boy': 'Superhero_Male_FullBody',
          'girl15': 'Superhero_Female_FullBody', 'boy15': 'Superhero_Male_FullBody'}
CLIPS = ['Pistol_Aim_Neutral', 'Pistol_Idle_Loop', 'Jog_Fwd_Loop', 'Idle_Loop', 'Pistol_Shoot', 'Idle_Talking_Loop']
COMP = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
NCOMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


# --- glTF ----------------------------------------------------------------------------------------------

def read_glb(path):
    b = open(path, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]
    J = json.loads(b[20:20 + jl])
    bl = struct.unpack('<I', b[20 + jl:24 + jl])[0]
    return J, bytearray(b[28 + jl:28 + jl + bl])


def write_glb(J, blob, path):
    while len(blob) % 4:
        blob.append(0)
    J['buffers'] = [{'byteLength': len(blob)}]
    js = json.dumps(J, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob))
    out += struct.pack('<II', len(js), 0x4E4F534A) + js
    out += struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
    open(path, 'wb').write(out)


def accessor(J, blob, i):
    a = J['accessors'][i]
    bv = J['bufferViews'][a['bufferView']]
    n = NCOMP[a['type']]
    dt = np.dtype(COMP[a['componentType']])
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride', 0)
    if stride and stride != n * dt.itemsize:
        raw = np.frombuffer(bytes(blob), np.uint8, count=stride * a['count'], offset=off).reshape(a['count'], stride)
        return raw[:, :n * dt.itemsize].copy().view(dt).reshape(a['count'], n)
    return np.frombuffer(bytes(blob), dtype=dt, count=a['count'] * n, offset=off).reshape(a['count'], n)


def rigify_to_ue(name):
    fixed = {'root': 'root', 'DEF-hips': 'pelvis', 'DEF-spine.001': 'spine_01', 'DEF-spine.002': 'spine_02',
             'DEF-spine.003': 'spine_03', 'DEF-neck': 'neck_01', 'DEF-head': 'Head'}
    if name in fixed:
        return fixed[name]
    base, side = name.rsplit('.', 1)
    s = side.lower()
    base = base.replace('DEF-', '')
    parts = {'shoulder': 'clavicle', 'upper_arm': 'upperarm', 'forearm': 'lowerarm', 'hand': 'hand',
             'thigh': 'thigh', 'shin': 'calf', 'foot': 'foot', 'toe': 'ball'}
    if base in parts:
        return f'{parts[base]}_{s}'
    finger, k = base.split('.')
    return f"{finger.replace('f_', '')}_{k}_{s}"


def qmul(a, b):
    x1, y1, z1, w1 = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    x2, y2, z2, w2 = b[..., 0], b[..., 1], b[..., 2], b[..., 3]
    return np.stack([w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
                     w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2, w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2], -1)


def with_clips(hero_glb, out, delta_translation=False, rotation_mode='absolute'):
    """A copy of the hero with the UAL1 clips on its bones, as the runtime will play them. With
    delta_translation, animated translations are applied as offsets from the hero's own rest (the fix for
    the feet sinking into the floor, see docs/agent-heroes.md)."""
    J, blob = read_glb(hero_glb)
    UJ, ublob = read_glb(UAL1)
    names = {n['name']: i for i, n in enumerate(J['nodes'])}
    anims = []
    for anim in UJ['animations']:
        if anim['name'] not in CLIPS:
            continue
        samplers, channels, times = [], [], {}
        for ch in anim['channels']:
            node = UJ['nodes'][ch['target']['node']]
            if node['name'] != 'root' and not node['name'].startswith('DEF-'):
                continue
            target = names.get(rigify_to_ue(node['name']))
            if target is None:
                continue
            s = anim['samplers'][ch['sampler']]
            path = ch['target']['path']
            vals = accessor(UJ, ublob, s['output'])
            rest = {'scale': node.get('scale', [1, 1, 1]), 'translation': node.get('translation', [0, 0, 0])}.get(path)
            if rest is not None and np.abs(vals - np.array(rest, np.float32)).max() < 1e-4:
                continue

            def add(arr, typ):
                arr = np.ascontiguousarray(arr, np.float32)
                while len(blob) % 4:
                    blob.append(0)
                J['bufferViews'].append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': arr.nbytes})
                blob.extend(arr.tobytes())
                acc = {'bufferView': len(J['bufferViews']) - 1, 'componentType': 5126, 'count': len(arr), 'type': typ}
                if typ == 'SCALAR':
                    acc['min'] = [float(arr.min())]
                    acc['max'] = [float(arr.max())]
                J['accessors'].append(acc)
                return len(J['accessors']) - 1
            if path == 'rotation' and rotation_mode != 'absolute':
                ru = np.array(node.get('rotation', [0, 0, 0, 1]), np.float32)
                ru_inv = ru * np.array([-1, -1, -1, 1], np.float32)
                ro = np.array(J['nodes'][target].get('rotation', [0, 0, 0, 1]), np.float32)
                if rotation_mode == 'post':      # own rest, then the clip's change in the bone's own frame
                    vals = qmul(np.broadcast_to(ro, vals.shape), qmul(np.broadcast_to(ru_inv, vals.shape), vals))
                else:                            # the clip's change in the parent's frame, then own rest
                    vals = qmul(qmul(vals, np.broadcast_to(ru_inv, vals.shape)), np.broadcast_to(ro, vals.shape))
                vals = vals.astype(np.float32)
            if delta_translation and path == 'translation':
                own = np.array(J['nodes'][target].get('translation', [0, 0, 0]), np.float32)
                vals = vals - np.array(rest, np.float32) + own
            tin = accessor(UJ, ublob, s['input'])
            key = tin.tobytes()
            if key not in times:
                times[key] = add(tin.ravel(), 'SCALAR')
            samplers.append({'input': times[key], 'output': add(vals, {3: 'VEC3', 4: 'VEC4'}[vals.shape[1]]),
                             'interpolation': s.get('interpolation', 'LINEAR')})
            channels.append({'sampler': len(samplers) - 1, 'target': {'node': target, 'path': path}})
        anims.append({'name': anim['name'], 'samplers': samplers, 'channels': channels})
    J['animations'] = anims
    write_glb(J, blob, out)


# --- checks --------------------------------------------------------------------------------------------

def check_file(hero, path):
    J, blob = read_glb(path)
    src = json.load(open(os.path.join(UBC, SOURCE[hero] + '.gltf')))
    nodes = {n['name']: n for n in J['nodes']}
    bones = [J['nodes'][j]['name'] for j in J['skins'][0]['joints']]
    src_bones = [src['nodes'][j]['name'] for j in src['skins'][0]['joints']]
    print(f'  skins {len(J["skins"])}, joints {len(bones)} (source {len(src_bones)}), same names: {sorted(bones) == sorted(src_bones)}')
    worst_r = worst_t = 0.0
    for n in src['nodes']:
        if n['name'] not in src_bones:
            continue
        m = nodes[n['name']]
        q1 = np.array(n.get('rotation', [0, 0, 0, 1]))
        q2 = np.array(m.get('rotation', [0, 0, 0, 1]))
        worst_r = max(worst_r, min(np.abs(q1 - q2).max(), np.abs(q1 + q2).max()))
        worst_t = max(worst_t, np.abs(np.array(n.get('translation', [0, 0, 0])) - np.array(m.get('translation', [0, 0, 0]))).max())
    print(f'  rest pose vs source: max quaternion diff {worst_r:.2e}, max translation diff {worst_t:.2e} m')
    tris = 0
    per_mesh = {}
    for node in J['nodes']:
        if 'mesh' not in node:
            continue
        mesh = J['meshes'][node['mesh']]
        t = 0
        for p in mesh['primitives']:
            t += J['accessors'][p['indices']]['count'] // 3
        per_mesh[node['name']] = (t, 'skin' in node)
        tris += t
    print(f'  meshes: ' + ', '.join(f'{k} {v[0]}{"" if v[1] else " (no skin)"}' for k, v in per_mesh.items()))
    print(f'  triangles {tris}, file {os.path.getsize(path) / 1e6:.2f} MB, animations {len(J.get("animations", []))}')
    mz = nodes.get('Muzzle')
    if mz:
        par = next(n['name'] for n in J['nodes'] if J['nodes'].index(mz) in n.get('children', []))
        print(f'  Muzzle node: yes, parent {par}, local {mz.get("translation")}')
    else:
        print('  Muzzle node: MISSING')
    pistol = nodes.get('Pistol')
    if pistol:
        par = next(n['name'] for n in J['nodes'] if J['nodes'].index(pistol) in n.get('children', []))
        print(f'  Pistol parent {par}, translation {np.round(pistol.get("translation", [0, 0, 0]), 4).tolist()}, '
              f'rotation {np.round(pistol.get("rotation", [0, 0, 0, 1]), 4).tolist()}')
    imgs = J.get('images', [])
    print('  images: ' + ', '.join(f'{im.get("name")} {im.get("mimeType")} {J["bufferViews"][im["bufferView"]]["byteLength"] // 1024} KB' for im in imgs))
    import io
    try:
        from PIL import Image
        dims = []
        for im in imgs:
            bv = J['bufferViews'][im['bufferView']]
            data = bytes(blob[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])
            dims.append(f'{im.get("name")} {Image.open(io.BytesIO(data)).size[0]}')
        print('  texture sizes: ' + ', '.join(dims))
    except ImportError:
        pass
    print(f'  extensions: {J.get("extensionsUsed", [])}')
    lo = np.full(3, np.inf)
    hi = -lo
    for node in J['nodes']:
        if node.get('name') in ('Body', 'Shoes', 'Hair'):
            a = J['accessors'][J['meshes'][node['mesh']]['primitives'][0]['attributes']['POSITION']]
            lo, hi = np.minimum(lo, a['min']), np.maximum(hi, a['max'])
    eyes = J['accessors'][J['meshes'][nodes['Eyes']['mesh']]['primitives'][0]['attributes']['POSITION']]
    eye_z = (eyes['min'][2] + eyes['max'][2]) / 2
    print(f'  bounds (glTF, rest): min {np.round(lo, 3).tolist()} max {np.round(hi, 3).tolist()}; eyes at z={eye_z:.3f} '
          f'({"faces +Z" if eye_z > 0 else "faces -Z"})')
    return tris


# --- scene -------------------------------------------------------------------------------------------------

def setup_render(scene, w, h, samples=48):
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'GPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    # Khronos PBR Neutral keeps base colours close to their values, like three.js NeutralToneMapping
    scene.view_settings.view_transform = 'Khronos PBR Neutral'


def setup_stage(scene):
    world = bpy.data.worlds.new('World')
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes['Background']
    sky = nt.nodes.new('ShaderNodeTexSky')
    try:
        sky.sky_type = 'NISHITA'
        sky.sun_elevation = math.radians(50)
        sky.sun_rotation = math.radians(200)
        sky.sun_disc = False
        nt.links.new(sky.outputs['Color'], bg.inputs['Color'])
        bg.inputs['Strength'].default_value = 0.25
    except Exception:
        bg.inputs['Color'].default_value = (0.55, 0.65, 0.8, 1)
        bg.inputs['Strength'].default_value = 0.8
    # ground
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0))
    g = bpy.context.object
    g.name = 'Ground'
    m = bpy.data.materials.new('Ground')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    nt = m.node_tree
    chk = nt.nodes.new('ShaderNodeTexChecker')
    chk.inputs['Scale'].default_value = 40
    chk.inputs['Color1'].default_value = (0.42, 0.44, 0.42, 1)
    chk.inputs['Color2'].default_value = (0.36, 0.38, 0.36, 1)
    nt.links.new(chk.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.9
    g.data.materials.append(m)
    # key, fill, rim
    sun = bpy.data.lights.new('Key', 'SUN')
    sun.energy = 3.2
    sun.angle = math.radians(3)
    o = bpy.data.objects.new('Key', sun)
    o.rotation_euler = Euler((math.radians(45), 0, math.radians(-35)))
    scene.collection.objects.link(o)
    fill = bpy.data.lights.new('Fill', 'AREA')
    fill.energy = 250
    fill.size = 3
    o = bpy.data.objects.new('Fill', fill)
    o.location = (3.5, -3.0, 2.2)
    o.rotation_euler = (Vector((0, 0, 1.0)) - o.location).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o)
    rim = bpy.data.lights.new('Rim', 'AREA')
    rim.energy = 300
    rim.size = 2
    o = bpy.data.objects.new('Rim', rim)
    o.location = (-2.0, 3.5, 3.0)
    o.rotation_euler = (Vector((0, 0, 1.2)) - o.location).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o)


def camera(scene, loc, target, lens=50, fov=None):
    cam = bpy.data.cameras.new('Cam')
    if fov:
        cam.sensor_fit = 'VERTICAL'
        cam.angle_y = math.radians(fov)
    else:
        cam.lens = lens
    o = bpy.data.objects.new('Cam', cam)
    scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = o
    return o


VIEWS = {
    # name: (resolution, camera location, target, lens or vertical fov)
    'front': ((900, 1200), (0.35, -3.3, 1.25), (0, 0, 0.95), dict(lens=50)),
    'face': ((900, 900), (0.15, -1.25, 1.62), (0, 0, 1.52), dict(lens=60)),
    'back': ((900, 1200), (-0.35, 3.3, 1.35), (0, 0, 0.95), dict(lens=50)),
    # the game camera: behind and above at 7 m, 45 degrees down, 50 degree vertical fov on a 1920x1080 screen;
    # only the middle 640x540 is rendered (native pixels, no zoom)
    'game': ((1920, 1080), (0.0, 4.95, 4.95 + 1.0), (0, 0, 1.0), dict(fov=50)),
    'hand': ((900, 900), None, None, dict(lens=80)),
    'side': ((900, 1200), (3.3, 0.6, 1.25), (0, 0, 0.95), dict(lens=50)),
    'backclose': ((900, 900), (-0.9, 1.7, 1.75), (0, 0, 1.25), dict(lens=50)),
    'feet': ((900, 600), (0.5, -1.1, 0.45), (0, 0, 0.08), dict(lens=50)),
}


def render(scene, path, view, hand_target=None):
    res, loc, tgt, cam = VIEWS[view]
    scene.render.resolution_x, scene.render.resolution_y = res
    if view == 'hand':
        tgt = hand_target
        loc = tuple(np.array(hand_target) + np.array((-0.45, -0.25, 0.22)))
    camera(scene, loc, tgt, **cam)
    scene.render.use_border = scene.render.use_crop_to_border = view == 'game'
    if view == 'game':
        scene.render.border_min_x, scene.render.border_max_x = 1 / 3, 2 / 3
        scene.render.border_min_y, scene.render.border_max_y = 0.25, 0.75
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('  wrote', path)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    heroes = [a for a in argv if a in SOURCE] or list(SOURCE)
    views = next((a.split('=')[1].split(',') for a in argv if a.startswith('views=')), ['front', 'back', 'game'])
    debug = 'rest' in argv
    for hero in heroes:
        if debug:
            bpy.ops.wm.open_mainfile(filepath=os.path.join(CACHE, f'heroes_{hero}.blend'))
            scene = bpy.context.scene
            setup_render(scene, 900, 1200, samples=32)
            setup_stage(scene)
            for v in views:
                render(scene, os.path.join(CACHE, f'heroes_{hero}_rest_{v}.png'), v)
            continue
        tag = next((a.split('=')[1] for a in argv if a.startswith('tag=')), None)
        src = os.path.join(CACHE, f'hero_{hero}_{tag}.glb') if tag else os.path.join(ASSETS, f'hero_{hero}.glb')
        print(f'== {hero}: {src}')
        check_file(hero, src)
        anim = os.path.join(CACHE, f'hero_{hero}_clips.glb')
        rot_mode = next((a.split('=')[1] for a in argv if a.startswith('rotation=')), 'absolute')
        with_clips(src, anim, delta_translation='delta' in argv, rotation_mode=rot_mode)
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene = bpy.context.scene
        bpy.ops.import_scene.gltf(filepath=anim, disable_bone_shape=True)
        arm = next(o for o in scene.objects if o.type == 'ARMATURE')
        setup_render(scene, 900, 1200)
        setup_stage(scene)
        poses = next((a.split('=')[1].split(',') for a in argv if a.startswith('poses=')), ['aim', 'jog'])
        for pose in poses:
            clip, frame = {'aim': ('Pistol_Aim_Neutral', 0), 'idle': ('Pistol_Idle_Loop', 0),
                           'jog': ('Jog_Fwd_Loop', None), 'shoot': ('Pistol_Shoot', 2),
                           'stand': ('Idle_Loop', 0), 'talk': ('Idle_Talking_Loop', 20)}[pose]
            act = next(a for a in bpy.data.actions if a.name.startswith(clip))
            arm.animation_data.action = act
            if hasattr(arm.animation_data, 'action_slot') and act.slots:
                arm.animation_data.action_slot = act.slots[0]
            f0, f1 = act.frame_range
            fr = int(f0 + (f1 - f0) * 0.25) if frame is None else int(f0 + frame)
            scene.frame_set(fr)
            mz = scene.objects.get('Muzzle')
            if mz:
                mw = mz.matrix_world
                fwd = -(mw.to_3x3() @ Vector((0, 1, 0))).normalized()     # glTF +Z
                print(f'  {pose}: Muzzle at {np.round(mw.translation, 3).tolist()}, +Z (glTF) points {np.round(fwd, 2).tolist()} (Blender world)')
            for v in views:
                hand = None
                if v == 'hand':
                    pb = arm.pose.bones['hand_r']
                    hand = tuple(arm.matrix_world @ pb.head)
                render(scene, os.path.join(CACHE, f'heroes_{hero}{"_" + tag if tag else ""}_{pose}_{v}.png'), v, hand)


if __name__ == '__main__':
    main()
