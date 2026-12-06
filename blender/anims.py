"""Frames for the contact sheets of the heroes' game clips, rendered with Workbench (never Cycles: the level bakes
at the same time). tools/anims/sheets.py puts them together.

    blender -b --factory-startup -P blender/anims.py [-- girl15 boy15] [clips=jog,sprint,jog_aim] [views=side,back,game] [full]

For each hero this writes blender/cache/anims_<hero>_view.glb: the hero (web/public/assets/hero_<hero>.glb) with the
clips of web/public/assets/anims/hero_<hero>_clips.glb on its bones, bound by bone name as three.js binds them, plus
the combinations the game plays when it runs and shoots at the same time (<legs>_aim = <legs>_lower + pistol_aim_upper,
jog_shoot = jog_lower + pistol_shoot_upper), with the spine_01 correction from docs/slice-animationer.md. That file is
imported into an empty scene with Blender's glTF importer and each clip is rendered at 8 evenly spaced times:
  side  orthographic from the hero's right, 8 degrees down, 2.8 m wide; the ground's 0.5 m checker scrolls backward at
        the clip's ground speed (speeds.json), so a planted foot stays on its tile when the speed is right
  back  orthographic from behind, 6 degrees down, 2.8 m wide (the arms' swing out to the sides)
  game  the game camera: 7 m behind, 4.5 m up, aimed 1.2 m above the hero, 50 degree vertical fov, 1920x1080, only
        the middle 480x540 rendered (native pixels: the size the hero has on a 1080p screen)
Frames go to blender/cache/anims_frames/<hero>_<clip>_<view>_<k>.png. With 'full' it also renders the contact frame
of jog_aim at 1920x1080 from the game camera.
"""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, 'cache')
# DINO_FRAMES, DINO_CLIPS_DIR, DINO_SPEEDS: render another set of clips (a before/after comparison) elsewhere
FRAMES = os.environ.get('DINO_FRAMES') or os.path.join(CACHE, 'anims_frames')
CLIPS_DIR = os.environ.get('DINO_CLIPS_DIR')
ASSETS = os.path.join(ROOT, 'web', 'public', 'assets')
sys.path.insert(0, os.path.join(ROOT, 'tools', 'anims'))
from gltfio import Blob, Doc, qinv, qmul, read_glb, write_glb  # noqa: E402

FPS = 60
N = 8
GAME_SPEED = {'walk': 1.4, 'jog': 5.0, 'sprint': 7.5}   # m/s; walk: the middle of the game's walk band (hero.js)
CLIPS = ['idle', 'walk', 'jog', 'sprint', 'pistol_idle', 'pistol_aim', 'pistol_shoot', 'hit', 'death', 'dance',
         'pickup', 'roll', 'walk_aim', 'jog_aim', 'sprint_aim', 'jog_shoot']
LOOPS = {'idle', 'walk', 'jog', 'sprint', 'pistol_idle', 'pistol_aim', 'dance', 'walk_aim', 'jog_aim', 'sprint_aim',
         'jog_shoot'}
COMBOS = {'walk_aim': ('walk', 'pistol_aim'), 'jog_aim': ('jog', 'pistol_aim'), 'sprint_aim': ('sprint', 'pistol_aim'),
          'jog_shoot': ('jog', 'pistol_shoot')}


# --- the view file: hero plus clips -------------------------------------------------------------------------

def view_glb(name):
    hero_path = os.path.join(ASSETS, f'hero_{name}.glb')
    clips = Doc(os.path.join(CLIPS_DIR or os.path.join(ASSETS, 'anims'), f'hero_{name}_clips.glb'))
    hero = Doc(hero_path)
    J, blob = read_glb(hero_path)
    blob = bytearray(blob)
    B = Blob()
    anims = []

    def add_clip(cname, chans):
        samplers, channels, tacc = [], [], {}
        for node, path, times, vals in chans:
            key = times.astype(np.float32).tobytes()
            if key not in tacc:
                tacc[key] = B.add(times, 'SCALAR', minmax=True)
            out = B.add(vals, 'VEC4' if path == 'rotation' else 'VEC3')
            samplers.append({'input': tacc[key], 'output': out, 'interpolation': 'LINEAR'})
            channels.append({'sampler': len(samplers) - 1, 'target': {'node': node, 'path': path}})
        anims.append({'name': cname, 'samplers': samplers, 'channels': channels})

    for cname in clips.anims:
        if cname.endswith('_lower') or cname.endswith('_upper'):
            continue
        add_clip(cname, [(hero.index[clips.names[n]], p, t, v) for n, p, t, v, _ in clips.channels(cname)])
    pel, sp = hero.index['pelvis'], hero.index['spine_01']
    for cname, (low, up) in COMBOS.items():
        dur = clips.duration(low + '_lower')
        t = np.linspace(0, dur, int(round(dur * FPS)) + 1)
        T, R, S = clips.pose([(clips, low + '_lower', 0), (clips, up + '_upper', 0)], t, target=hero)
        ref = [v[0] for n, p, _, v, _ in clips.channels(up) if clips.names[n] == 'pelvis' and p == 'rotation'][0]
        R[:, sp] = qmul(qmul(qinv(R[:, pel]), ref), R[:, sp])
        driven = sorted({hero.index[clips.names[n]] for n, p, *_ in clips.channels(low + '_lower')} |
                        {hero.index[clips.names[n]] for n, p, *_ in clips.channels(up + '_upper')})
        chans = [(i, 'rotation', t, R[:, i]) for i in driven] + [(pel, 'translation', t, T[:, pel])]
        add_clip(cname, chans)
    # append the new accessors after the hero's own
    while len(blob) % 4:
        blob.append(0)
    base_view, base_acc = len(J['bufferViews']), len(J['accessors'])
    for v in B.views:
        v = dict(v)
        v['byteOffset'] += len(blob)
        J['bufferViews'].append(v)
    for a in B.acc:
        a = dict(a)
        a['bufferView'] += base_view
        J['accessors'].append(a)
    blob += B.data
    for a in anims:
        for s in a['samplers']:
            s['input'] += base_acc
            s['output'] += base_acc
    J['animations'] = anims
    out = os.path.join(FRAMES, f'anims_{name}_view.glb')
    write_glb(J, blob, out)
    return out


# --- scene ------------------------------------------------------------------------------------------------------

def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)


def material(name, rgb):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*rgb, 1)
    return m


def ground():
    """A 24 x 24 m checker of 0.5 m tiles, as a mesh with two materials, so Workbench shows it."""
    import bmesh
    me = bpy.data.meshes.new('Ground')
    bm = bmesh.new()
    n, s = 48, 0.5
    for i in range(n):
        for j in range(n):
            x0, y0 = (i - n / 2) * s, (j - n / 2) * s
            vs = [bm.verts.new((x0, y0, 0)), bm.verts.new((x0 + s, y0, 0)), bm.verts.new((x0 + s, y0 + s, 0)),
                  bm.verts.new((x0, y0 + s, 0))]
            f = bm.faces.new(vs)
            f.material_index = (i + j) % 2
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('Ground', me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(material('TileA', (0.62, 0.62, 0.60)))
    me.materials.append(material('TileB', (0.47, 0.47, 0.46)))
    return o


def setup(scene):
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.render.fps = FPS
    sh = scene.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'TEXTURE'
    sh.show_shadows = True
    sh.shadow_intensity = 0.55
    sh.show_cavity = False
    sh.show_specular_highlight = False
    scene.display.light_direction = (0.35, 0.45, 0.82)
    scene.display.shadow_focus = 0.3
    scene.display.render_aa = '8'
    sh.background_type = 'VIEWPORT' if hasattr(sh, 'background_type') else sh.background_type
    try:
        sh.background_color = (0.86, 0.87, 0.88)
    except Exception:
        pass
    world = bpy.data.worlds.new('World')
    world.color = (0.86, 0.87, 0.88)
    scene.world = world
    scene.view_settings.view_transform = 'Standard'
    scene.render.image_settings.file_format = 'PNG'
    scene.render.film_transparent = False


def camera(scene, name, loc, target, ortho=None, fov=None):
    cam = bpy.data.cameras.new(name)
    if ortho:
        cam.type = 'ORTHO'
        cam.ortho_scale = ortho
    else:
        cam.sensor_fit = 'VERTICAL'
        cam.angle_y = math.radians(fov)
    cam.clip_start = 0.05
    cam.clip_end = 200
    o = bpy.data.objects.new(name, cam)
    scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o


def assign(arm, act):
    ad = arm.animation_data or arm.animation_data_create()
    for tr in list(ad.nla_tracks):
        ad.nla_tracks.remove(tr)
    ad.action = act
    if hasattr(ad, 'action_slot') and getattr(act, 'slots', None):
        ad.action_slot = act.slots[0]


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    heroes = [a for a in argv if a in ('girl', 'boy', 'girl15', 'boy15')] or ['girl15', 'boy15']
    views = [a.split('=', 1)[1].split(',') for a in argv if a.startswith('views=')]
    views = views[0] if views else ['side', 'game']
    only = [a.split('=', 1)[1].split(',') for a in argv if a.startswith('clips=')]
    clips = only[0] if only else CLIPS
    full = 'full' in argv
    # real=<s> [n=<frames>]: frames at equal game time instead of across one cycle, the clip at the time scale the
    # game plays it (walk at WALK_SPEED, jog and sprint at the game's speeds) and the ground at the game's speed, so
    # the steps' length and rate can be compared between two sets of clips
    real = [float(a.split('=', 1)[1]) for a in argv if a.startswith('real=')]
    real = real[0] if real else None
    nf = [int(a.split('=', 1)[1]) for a in argv if a.startswith('n=')]
    nf = nf[0] if nf else N
    speeds = json.load(open(os.environ.get('DINO_SPEEDS') or os.path.join(ASSETS, 'anims', 'speeds.json')))
    os.makedirs(FRAMES, exist_ok=True)
    for name in heroes:
        path = view_glb(name)
        clear()
        scene = bpy.context.scene
        setup(scene)
        bpy.ops.import_scene.gltf(filepath=path, guess_original_bind_pose=False)
        arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
        acts = {}
        for a in bpy.data.actions:
            for c in CLIPS:
                if a.name == c or a.name.startswith(c + '_') and not any(a.name.startswith(d) for d in CLIPS if d != c and d.startswith(c + '_')):
                    acts.setdefault(c, a)
        print('actions', {c: a.name for c, a in acts.items()})
        g = ground()
        side = camera(scene, 'Side', (-6.0, 0.0, 1.0 + 6.0 * math.tan(math.radians(8))), (0, 0, 1.0), ortho=2.8)
        game = camera(scene, 'Game', (0.0, 7.0, 4.5), (0, 0, 1.2), fov=50)
        back = camera(scene, 'Back', (0.0, 6.0, 1.0 + 6.0 * math.tan(math.radians(6))), (0, 0, 1.0), ortho=2.8)
        cams = {'side': side, 'game': game, 'back': back}
        hs = speeds['heroes'][name]
        for clip in clips:
            act = acts[clip]
            assign(arm, act)
            f0, f1 = act.frame_range
            dur = (f1 - f0) / FPS
            base = COMBOS[clip][0] if clip in COMBOS else clip
            v = hs.get(base, {}).get('ground_speed_mps', 0.0) if base in ('walk', 'jog', 'sprint') else 0.0
            times = [dur * k / N for k in range(N)] if clip in LOOPS else [dur * k / (N - 1) for k in range(N)]
            ts, shown = 1.0, times
            if real and v:
                ts = GAME_SPEED[base] / v
                shown = [k * real for k in range(nf)]
                times = [(x * ts) % dur for x in shown]
            for k, t in enumerate(times):
                f = f0 + t * FPS
                scene.frame_set(int(math.floor(f)), subframe=f - math.floor(f))
                g.location.y = (v * ts * shown[k]) % 1.0 if real and v else (v * t) % 1.0
                for view in views:
                    cam = cams[view]
                    scene.camera = cam
                    if view in ('side', 'back'):
                        scene.render.resolution_x, scene.render.resolution_y = 440, 400
                        scene.render.use_border = scene.render.use_crop_to_border = False
                    else:
                        scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
                        scene.render.use_border = scene.render.use_crop_to_border = True
                        scene.render.border_min_x, scene.render.border_max_x = 0.375, 0.625
                        scene.render.border_min_y, scene.render.border_max_y = 0.25, 0.75
                    scene.render.filepath = os.path.join(FRAMES, f'{name}_{clip}_{view}_{k}.png')
                    bpy.ops.render.render(write_still=True)
            json.dump({'clip': clip, 'duration_s': dur, 'times': shown if real and v else times, 'ground_speed_mps': v * ts,
                       'time_scale': ts, 'real': bool(real and v)},
                      open(os.path.join(FRAMES, f'{name}_{clip}.json'), 'w'))
            print(f'{name} {clip}: {dur:.3f} s, v {v:.2f} m/s')
        if full:
            act = acts['jog_aim']
            assign(arm, act)
            f0, f1 = act.frame_range
            meta = json.load(open(os.path.join(CACHE, 'anims_measure.json')))
            t = 0.1   # left foot mid-contact in jog (measure.py trace)
            f = f0 + t * FPS
            scene.frame_set(int(math.floor(f)), subframe=f - math.floor(f))
            g.location.y = (hs['jog']['ground_speed_mps'] * t) % 1.0
            scene.camera = game
            scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
            scene.render.use_border = scene.render.use_crop_to_border = False
            scene.render.filepath = os.path.join(CACHE, f'anims_{name}_jog_aim_full.png')
            bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main()
