"""Re-import the exported GLBs in a fresh scene, verify them and render previews.

Run:  blender -b -P blender/preview.py -- [raptor trex trike star] [--quick]

Writes blender/cache/dino_<name>_<view>.png and blender/cache/verify_<name>.json
"""
import bpy, sys, os, math, json
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ASSETS = os.path.join(ROOT, 'web', 'public', 'assets')
CACHE = os.path.join(HERE, 'cache')
EXPECTED = ['idle', 'walk', 'run', 'attack', 'death', 'jump']


def log(*a):
    print('[preview]', *a, flush=True)


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_scene(samples=48, res=(1280, 800), hdri='city.exr', strength=0.9):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    sc.cycles.device = 'GPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    env = nt.nodes.new('ShaderNodeTexEnvironment')
    env.image = bpy.data.images.load(os.path.join(os.path.dirname(bpy.app.binary_path), '..', 'Resources',
                                                  f'{bpy.app.version[0]}.{bpy.app.version[1]}', 'datafiles',
                                                  'studiolights', 'world', hdri))
    nt.links.new(env.outputs[0], nt.nodes['Background'].inputs[0])
    nt.nodes['Background'].inputs[1].default_value = strength
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sc.collection.objects.link(sun)
    sun.data.energy = 3.2
    sun.data.angle = math.radians(5)
    sun.rotation_euler = (math.radians(48), 0, math.radians(-35))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    return sc


def add_ground():
    bpy.ops.mesh.primitive_plane_add(size=400)
    g = bpy.context.active_object
    g.name = 'ground'
    m = bpy.data.materials.new('ground')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.30, 0.29, 0.27, 1)
    b.inputs['Roughness'].default_value = 0.85
    g.data.materials.append(m)


def add_human(x, y):
    """1.75 m grey capsule as a scale reference for the hero."""
    bpy.ops.mesh.primitive_cylinder_add(radius=0.22, depth=1.31, location=(x, y, 0.22 + 1.31 / 2))
    body = bpy.context.active_object
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.22, location=(x, y, 1.75 - 0.22))
    top = bpy.context.active_object
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.22, location=(x, y, 0.22))
    bot = bpy.context.active_object
    m = bpy.data.materials.new('human')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.25, 0.4, 0.75, 1)
    for o in (body, top, bot):
        o.data.materials.append(m)
        o.name = 'human_ref'
    return [body, top, bot]


def evaluated_bounds(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    pts = []
    for o in objs:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        pts += [o.matrix_world @ v.co for v in me.vertices]
        ev.to_mesh_clear()
    mn = Vector([min(p[i] for p in pts) for i in range(3)])
    mx = Vector([max(p[i] for p in pts) for i in range(3)])
    return mn, mx, pts


def aim(cam, target, direction, dist, lens=50):
    cam.data.lens = lens
    cam.location = target + direction.normalized() * dist
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()


def fit_dist(radius, lens=50, margin=1.15):
    fov = 2 * math.atan(36 / 2 / lens) * (800 / 1280)  # vertical-ish fov for 16:10
    return radius * margin / math.tan(fov / 2)


def set_clip(arm, name, frac=0.0):
    ad = arm.animation_data
    act = next(a for a in bpy.data.actions if a.name == name or a.name.startswith(name))
    for pb in arm.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.scale = (1, 1, 1)
    ad.action = act
    if hasattr(ad, 'action_slot') and ad.action_slot is None and len(act.slots):
        ad.action_slot = act.slots[0]
    f0, f1 = act.frame_range
    f = f0 + (f1 - f0) * frac
    bpy.context.scene.frame_set(int(f), subframe=f - int(f))
    return act


def verify(name, path):
    import numpy as np
    fresh()
    size = os.path.getsize(path)
    bpy.ops.import_scene.gltf(filepath=path)
    arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
    # the glTF importer adds an unparented 'Icosphere' as bone display shape: not part of the file
    meshes = [o for o in bpy.data.objects if o.type == 'MESH' and o.parent is not None]
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and o.parent is None]:
        bpy.data.objects.remove(o, do_unlink=True)
    tris = 0
    for m in meshes:
        m.data.calc_loop_triangles()
        tris += len(m.data.loop_triangles)
    skinned = all(any(md.type == 'ARMATURE' for md in m.modifiers) for m in meshes)
    acts = sorted(a.name for a in bpy.data.actions)
    imgs = [(i.name, tuple(i.size)) for i in bpy.data.images]
    mats = []
    for m in bpy.data.materials:
        if not m.node_tree:
            continue
        b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if b:
            mats.append(dict(name=m.name,
                             base_tex=b.inputs['Base Color'].is_linked,
                             rough_tex=b.inputs['Roughness'].is_linked,
                             normal_tex=b.inputs['Normal'].is_linked,
                             metallic=round(b.inputs['Metallic'].default_value, 3),
                             roughness=round(b.inputs['Roughness'].default_value, 3)))
    # mean albedo of base colour images (catches black materials)
    albedo = {}
    for i in bpy.data.images:
        if i.size[0] and 'normal' not in i.name.lower():
            px = np.empty(i.size[0] * i.size[1] * i.channels, dtype=np.float32)
            i.pixels.foreach_get(px)
            albedo[i.name] = round(float(px.reshape(-1, i.channels)[:, :3].mean()), 3)
    res = dict(file=path, bytes=size, MB=round(size / 1e6, 3), triangles=tris, meshes=len(meshes),
               skinned=skinned, bones=len(arm.data.bones) if arm else 0,
               actions=acts, images=imgs, materials=mats, mean_pixel=albedo,
               rig_scale=tuple(round(x, 4) for x in arm.scale) if arm else None)
    if arm:
        clip_names = [a.split('|')[-1] for a in acts]
        res['has_all_clips'] = all(any(c == e for c in clip_names) for e in EXPECTED)
        res['durations'] = {a.name: round((a.frame_range[1] - a.frame_range[0]) / 24, 3) for a in bpy.data.actions}
    mn, mx, _ = evaluated_bounds(meshes)
    res['bounds_rest'] = dict(min=tuple(round(x, 3) for x in mn), max=tuple(round(x, 3) for x in mx))
    if arm:
        set_clip(arm, 'idle', 0.0)
        mn, mx, _ = evaluated_bounds(meshes)
        res['bounds_idle'] = dict(min=tuple(round(x, 3) for x in mn), max=tuple(round(x, 3) for x in mx))
    with open(os.path.join(CACHE, f'verify_{name}.json'), 'w') as fh:
        json.dump(res, fh, indent=1)
    log(name, json.dumps({k: res[k] for k in res if k not in ('materials', 'images', 'mean_pixel')}))
    log(name, 'materials', res['materials'], 'images', res['images'], 'mean', res['mean_pixel'])
    return arm, meshes, res


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    log('wrote', path)


def preview_dino(name, quick=False):
    path = os.path.join(ASSETS, name + '.glb')
    arm, meshes, res = verify(name, path)
    sc = setup_scene(samples=24 if quick else 64)
    add_ground()
    cam = sc.camera
    # scale reference: a 1.75 m hero standing beside the dinosaur
    set_clip(arm, 'idle', 0.0)
    mn, mx, _ = evaluated_bounds(meshes)
    human = add_human(0.0, mn.y - 1.2)

    shots = [
        ('idle', 0.0, 'side', True),
        ('run', None, 'side', True),
        ('idle', 0.0, 'game', False),
        ('run', None, 'gameback', False),
        ('attack', None, 'attack', False),
        ('idle', 0.0, 'head', False),
        ('walk', None, 'walkside', False),
    ]
    run_mid = 0.5
    for clip, frac, view, show_h in shots:
        for o in human:
            o.hide_render = not show_h
        act = set_clip(arm, clip, frac if frac is not None else run_mid)
        if clip == 'attack':
            # the strike: frame where the head is furthest forward
            f0, f1 = act.frame_range
            best, bf = None, f0
            for f in range(int(f0), int(f1) + 1):
                sc.frame_set(f)
                mn_, mx_, _ = evaluated_bounds(meshes)
                if best is None or mn_.y < best:
                    best, bf = mn_.y, f
            sc.frame_set(bf)
        mn, mx, pts = evaluated_bounds(meshes)
        ctr = (mn + mx) / 2
        rad = max((p - ctr).length for p in pts)
        if view in ('side', 'walkside'):
            lo, hi = mn.copy(), mx.copy()
            if show_h:
                lo.y = min(lo.y, human[0].location.y - 0.3)
                hi.z = max(hi.z, 1.8)
            ctr = (lo + hi) / 2
            aim(cam, ctr, Vector((1, 0, 0.08)), fit_dist(max((hi.y - lo.y) * 0.5 * 0.625, hi.z * 0.55), 50, 1.12))
        elif view == 'game':
            # dinosaur coming at the player: camera in front-quarter, 45 deg down
            aim(cam, ctr, Vector((0.5, -0.86, 1.4)), fit_dist(rad, 40, 0.85), 40)
        elif view == 'gameback':
            # the hero chasing / looking past: camera behind and above, 45 deg down
            aim(cam, ctr, Vector((-0.45, 0.89, 1.35)), fit_dist(rad, 40, 0.85), 40)
        elif view == 'attack':
            aim(cam, ctr, Vector((0.85, -0.75, 0.3)), fit_dist(rad, 50, 0.8))
        elif view == 'head':
            dg = bpy.context.evaluated_depsgraph_get()
            # head = front 22% of the body length
            hp = [p for p in pts if p.y < mn.y + 0.13 * (mx.y - mn.y) and p.z > 0.45 * mx.z]
            hmn = Vector([min(p[i] for p in hp) for i in range(3)])
            hmx = Vector([max(p[i] for p in hp) for i in range(3)])
            hc = (hmn + hmx) / 2
            hr = max((p - hc).length for p in hp)
            aim(cam, hc, Vector((0.8, -0.75, 0.3)), fit_dist(hr, 50, 1.0))
        out_name = f'dino_{name}_{clip}_{view}.png' if view not in ('attack',) else f'dino_{name}_attack.png'
        if view == 'head':
            out_name = f'dino_{name}_head.png'
        render(os.path.join(CACHE, out_name))


def preview_star(quick=False):
    path = os.path.join(ASSETS, 'star.glb')
    fresh()
    size = os.path.getsize(path)
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    tris = 0
    for m in meshes:
        m.data.calc_loop_triangles()
        tris += len(m.data.loop_triangles)
    mn, mx, pts = evaluated_bounds(meshes)
    mat = meshes[0].data.materials[0]
    b = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    res = dict(file=path, bytes=size, triangles=tris, dims=tuple(round(x, 3) for x in (mx - mn)),
               center=tuple(round(x, 3) for x in (mn + mx) / 2),
               base=tuple(round(x, 3) for x in b.inputs['Base Color'].default_value),
               metallic=b.inputs['Metallic'].default_value, roughness=b.inputs['Roughness'].default_value)
    log('star', json.dumps(res))
    with open(os.path.join(CACHE, 'verify_star.json'), 'w') as fh:
        json.dump(res, fh, indent=1)
    sc = setup_scene(samples=32 if quick else 96, hdri='city.exr', strength=1.0)
    add_ground()
    ground = bpy.data.objects['ground']
    ground.location.z = mn.z - 0.25
    cam = sc.camera
    for o in meshes:
        o.location.z += 0.0
    aim(cam, Vector((0, 0, 0)), Vector((0.35, -1.0, 0.25)), 1.25, 50)
    render(os.path.join(CACHE, 'dino_star_front.png'))
    aim(cam, Vector((0, 0, 0)), Vector((1.0, -0.45, 0.6)), 1.3, 50)
    render(os.path.join(CACHE, 'dino_star_angle.png'))


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    quick = '--quick' in argv
    names = [a for a in argv if a in ('raptor', 'trex', 'trike', 'star')] or ['raptor', 'trex', 'trike', 'star']
    for n in names:
        if n == 'star':
            preview_star(quick)
        else:
            preview_dino(n, quick)


if __name__ == '__main__':
    main()
