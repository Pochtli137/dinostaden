"""Dinostaden: build the three game dinosaurs from the Quaternius sources.

Run:  blender -b -P blender/dinos.py -- [raptor trex trike bronto vaktare star] [--stage geo|full|fins]

Pipeline per dinosaur
  1. import source GLB, drop helper objects, bake rotation+scale into armature and mesh
     (pose-bone location keys are rescaled so every clip plays at the new size)
  2. weld the faceted mesh, join triangles to quads, crease pointy tips (teeth, claws,
     horns, tail) and Catmull-Clark subdivide (applied before the armature modifier, so
     the skin weights are interpolated onto the new vertices)
  3. UV unwrap, bake base colour (+ subtle AO), tangent-space normal and roughness from
     procedural skin shaders evaluated on a copy posed in the idle stance
  4. export a skinned GLB with six clips: idle walk run attack death jump
"""
import bpy, bmesh, sys, os, math, json
from mathutils import Vector, Matrix
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, 'src_assets', 'polypizza')
OUT = os.path.join(ROOT, 'web', 'public', 'assets')
CACHE = os.path.join(HERE, 'cache')
os.makedirs(OUT, exist_ok=True)
os.makedirs(CACHE, exist_ok=True)

CLIPS = ['Idle', 'Walk', 'Run', 'Attack', 'Death', 'Jump']

# Scale target: ('length', metres nose->tail in idle) or ('head', metres to top of head in idle)
# regions: source material -> skin | claw | tooth | mouth | horn | belly (skin, artist-painted light area)
# eyes: cage vertex indices (after welding) of the two eye notches, found by a concavity scan
CFG = {
    'raptor': dict(src='raptor_src.glb', fit=('head', 1.5), tex=2048, ao_dist=0.25,
                   regions={'Black': 'claw', 'LightBrown': 'skin', 'Brown': 'skin'},
                   eyes=[[431, 432, 434, 437, 438, 439], [186, 187, 190, 192, 193, 194]]),
    'trex':   dict(src='trex_src.glb', fit=('length', 9.0), tex=2048, ao_dist=0.8, max_tris=24500, eye_scale=0.3,
                   regions={'Black': 'claw', 'LightYellow': 'tooth', 'Red': 'mouth',
                            'LightGreen': 'belly', 'Green': 'skin'},
                   eyes=[[651, 652, 654, 657, 658, 659], [406, 407, 410, 412, 413, 414]]),
    'trike':  dict(src='trike_src.glb', fit=('length', 6.5), tex=2048, ao_dist=0.6,
                   regions={'Brown': 'horn', 'LightBrown': 'belly', 'Purple': 'skin'},
                   small_patch_region='claw',   # small LightBrown patches are the toenails, the big one the belly
                   eyes=[[441, 442, 444, 447, 451, 452], [197, 198, 200, 206, 208]]),
    # the brontosaur that browses the trees on Skeppsholmen (web/src/bronto.js): Quaternius' Apatosaurus,
    # https://poly.pizza/m/fvo0x8Zk3z (CC0), fetched 2026-12-06
    'bronto': dict(src='apatosaurus_src.glb', fit=('length', 21.0), tex=2048, ao_dist=1.4, max_tris=16000,
                   regions={'Brown': 'skin', 'Material': 'belly'}, small_patch_region='claw',
                   eyes=[[485, 486, 487, 490, 491, 492], [699, 700, 702, 704, 705, 706]]),
    # the guardian on Kastellholmsbron (web/src/vaktare.js): the tyrannosaur again, as a figure of its own, red and
    # with a row of fins along the spine from the nape to the root of the tail (the owner 2026-12-14: "en röd med
    # fenor på ryggen"). The fins are our own geometry, added after the smoothing (add_fins); the body is decimated
    # a little harder so that the whole figure has as many triangles as the tyrannosaur.
    'vaktare': dict(src='trex_src.glb', fit=('length', 9.0), tex=2048, ao_dist=0.8, max_tris=23650, eye_scale=0.3,
                    regions={'Black': 'claw', 'LightYellow': 'tooth', 'Red': 'mouth',
                             'LightGreen': 'belly', 'Green': 'skin'},
                    eyes=[[651, 652, 654, 657, 658, 659], [406, 407, 410, 412, 413, 414]],
                    fins=dict(height=1.05, spacing=0.44, chord=1.38, sweep=0.36, thick=0.12, sink=0.2, cols=4, rows=4,
                              # height along the row (0 nape, 1 tail): low at the nape, tallest over the shoulders and hips
                              profile=[(0.0, 0.34), (0.12, 0.6), (0.34, 1.0), (0.58, 0.96), (0.8, 0.62), (1.0, 0.26)],
                              head_max=0.12, end_bone='Tail3'),
                    sleep=True),
}
REGION_ID = {'skin': 0, 'claw': 1, 'tooth': 2, 'mouth': 3, 'horn': 4, 'beak': 5, 'fin': 6}
SPINE = ('Head', 'Neck', 'Shoulders', 'Torso', 'Body', 'Hips', 'Back', 'Tail1', 'Tail2', 'Tail3', 'Tail4', 'Tail5')


# --------------------------------------------------------------------------- helpers
def log(*a):
    print('[dinos]', *a, flush=True)


def action_fcurves(act):
    """All F-curves of an action (Blender 4.4+ layered actions, with legacy fallback)."""
    out = []
    try:
        for layer in act.layers:
            for strip in layer.strips:
                for cb in strip.channelbags:
                    out.extend(cb.fcurves)
    except AttributeError:
        out = list(act.fcurves)
    if not out and hasattr(act, 'fcurves'):
        try:
            out = list(act.fcurves)
        except Exception:
            pass
    return out


def reset_pose(arm):
    for pb in arm.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.rotation_euler = (0, 0, 0)
        pb.scale = (1, 1, 1)


def set_action(arm, act):
    reset_pose(arm)
    ad = arm.animation_data or arm.animation_data_create()
    ad.action = act
    if hasattr(ad, 'action_slot') and act is not None and len(act.slots):
        if ad.action_slot is None:
            ad.action_slot = act.slots[0]


def find_action(suffix):
    for a in bpy.data.actions:
        if a.name.lower().endswith(suffix.lower()) or a.name.lower() == suffix.lower():
            return a
    raise KeyError(suffix)


def evaluated_coords(obj):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    me = ev.to_mesh()
    M = obj.matrix_world
    co = [M @ v.co for v in me.vertices]
    ev.to_mesh_clear()
    return co


def dominant_groups(obj):
    names = [g.name for g in obj.vertex_groups]
    res = []
    for v in obj.data.vertices:
        g = max(v.groups, key=lambda g: g.weight, default=None)
        res.append(names[g.group] if g else None)
    return res


def ctx_obj(obj):
    return bpy.context.temp_override(object=obj, active_object=obj,
                                     selected_objects=[obj], selected_editable_objects=[obj])


# --------------------------------------------------------------------------- stage 1
def load_and_normalize(name):
    cfg = CFG[name]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # guess_original_bind_pose=False: the armature rest pose becomes the glTF default
    # (node TRS) pose, so channels a clip does not key fall back to the right values.
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, cfg['src']), guess_original_bind_pose=False)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    mesh = next(o for o in bpy.data.objects if o.type == 'MESH' and o.parent == arm)
    for o in list(bpy.data.objects):
        if o not in (arm, mesh):
            bpy.data.objects.remove(o, do_unlink=True)
    sc = bpy.context.scene
    sc.render.fps = 24

    # measure in the idle stance (world units of the import)
    set_action(arm, find_action('Idle'))
    sc.frame_set(0)
    co = evaluated_coords(mesh)
    dom = dominant_groups(mesh)
    length = max(c.y for c in co) - min(c.y for c in co)
    head = max(c.z for c, b in zip(co, dom) if b == 'Head')
    kind, target = cfg['fit']
    k = target / (length if kind == 'length' else head)
    S = arm.scale[0]
    log(name, f'import: length {length:.3f} head {head:.3f} armature scale {S} -> k {k:.5f}')

    # reference for verification: run frame 5 in import space
    set_action(arm, find_action('Run'))
    sc.frame_set(5)
    ref = [c * k for c in evaluated_coords(mesh)]

    # bake mesh world transform (incl. k) into data, unparent
    mw = Matrix.Scale(k, 4) @ mesh.matrix_world
    mesh.parent = None
    mesh.matrix_world = Matrix.Identity(4)
    mesh.data.transform(mw)

    # armature: scale by k then apply rotation+scale
    arm.scale = arm.scale * k
    for o in bpy.context.view_layer.objects:
        o.select_set(o == arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    f = S * k
    for act in bpy.data.actions:
        for fc in action_fcurves(act):
            if fc.data_path.endswith('.location'):
                for kp in fc.keyframe_points:
                    kp.co.y *= f
                    kp.handle_left.y *= f
                    kp.handle_right.y *= f
                fc.update()

    mesh.parent = arm
    mesh.matrix_parent_inverse = Matrix.Identity(4)
    mod = next(m for m in mesh.modifiers if m.type == 'ARMATURE')
    mod.object = arm

    sc.frame_set(0)
    sc.frame_set(5)
    new = evaluated_coords(mesh)
    errs = [(a - b).length for a, b in zip(ref, new)]
    err = max(errs)
    log(name, f'normalize check (run f5) vertex error max {err*1000:.3f} mm, mean {sum(errs)/len(errs)*1000:.3f} mm')
    if err > 0.01:
        raise RuntimeError('normalization changed the animation')

    # rename clips
    for c in CLIPS:
        a = find_action(c)
        a.name = c.lower()
        a.use_fake_user = True
    arm.name = name + '_rig'
    mesh.name = name
    mesh.data.name = name
    clean_clips(name, arm)
    return arm, mesh, k


def pose_snapshot(arm):
    return [tuple(pb.location) + tuple(pb.rotation_quaternion) + tuple(pb.scale) for pb in arm.pose.bones]


def clean_clips(name, arm):
    """Trim trailing frozen frames (the raptor walk holds still for 30 of its 58 frames) and
    close the loops of idle/walk/run so the first and last key match."""
    sc = bpy.context.scene
    for clip in [c.lower() for c in CLIPS]:
        act = bpy.data.actions[clip]
        f0, f1 = [int(round(x)) for x in act.frame_range]
        set_action(arm, act)
        snaps = []
        for f in range(f0, f1 + 1):
            sc.frame_set(f)
            snaps.append(pose_snapshot(arm))
        def same(a, b):
            return max(abs(x - y) for pa, pb in zip(a, b) for x, y in zip(pa, pb)) < 1e-3
        end = f1
        while end > f0 + 1 and same(snaps[end - f0], snaps[end - 1 - f0]):
            end -= 1
        if f1 - end < 8:      # only a long frozen tail counts, not an ease-out
            end = f1
        if end < f1:
            for fc in action_fcurves(act):
                for kp in reversed(list(fc.keyframe_points)):
                    if kp.co.x > end + 1e-4:
                        fc.keyframe_points.remove(kp)
                fc.update()
            act.use_frame_range = True
            act.frame_start, act.frame_end = f0, end
            log(name, f'{clip}: trimmed frozen tail {end}..{f1}')
        if clip in ('idle', 'walk', 'run'):
            worst = 0.0
            for fc in action_fcurves(act):
                kps = fc.keyframe_points
                if len(kps) < 2:
                    continue
                a, b = kps[0], kps[-1]
                if abs(a.co.x - f0) > 1e-3 or abs(b.co.x - end) > 1e-3:
                    continue
                d = abs(a.co.y - b.co.y)
                if d > 1e-5:
                    worst = max(worst, d)
                    m = (a.co.y + b.co.y) / 2
                    for kp in (a, b):
                        dy = m - kp.co.y
                        kp.co.y += dy
                        kp.handle_left.y += dy
                        kp.handle_right.y += dy
                    fc.update()
            if worst > 1e-5:
                log(name, f'{clip}: closed loop, largest first/last key mismatch {worst:.4f}')
            act.use_cyclic = True


# --------------------------------------------------------------------------- stage 1b
def recenter(name, arm, mesh):
    """Put the origin on the ground, centred between the feet in the idle stance."""
    sc = bpy.context.scene
    set_action(arm, bpy.data.actions['idle'])
    sc.frame_set(0)
    co = evaluated_coords(mesh)
    zmin = min(c.z for c in co)
    h = max(c.z for c in co) - zmin
    ground = [c for c in co if c.z < zmin + 0.04 * h]
    cx = sum(c.x for c in ground) / len(ground)
    cy = sum(c.y for c in ground) / len(ground)
    off = Vector((cx, cy, zmin))
    log(name, f'recenter by {tuple(round(x, 3) for x in off)}')
    mesh.parent = None
    mesh.data.transform(Matrix.Translation(-off))
    arm.location = -off
    for o in bpy.context.view_layer.objects:
        o.select_set(o == arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    mesh.parent = arm
    mesh.matrix_parent_inverse = Matrix.Identity(4)


def fix_feet_through_ground(name, arm, mesh, clips=('idle', 'walk', 'run', 'attack', 'jump')):
    """Some source clips swing a foot through the floor (trike walk: 14 cm). Lift the free
    foot bones (children of root, keyed by location) so the foot never goes below its
    idle ground height. Death is left alone (the body falls over)."""
    sc = bpy.context.scene
    dom = dominant_groups(mesh)
    set_action(arm, bpy.data.actions['idle'])
    sc.frame_set(0)
    co = evaluated_coords(mesh)
    H = max(c.z for c in co)
    feet = {}
    for pb in arm.pose.bones:
        if 'Foot' in pb.name and pb.parent and pb.parent.name == 'root':
            idx = [i for i, b in enumerate(dom) if b == pb.name]
            if idx:
                rz = min(co[i].z for i in idx)
                if rz < 0.05 * H:
                    feet[pb.name] = (idx, rz)
    for clip in clips:
        act = bpy.data.actions[clip]
        f0, f1 = [int(round(x)) for x in act.frame_range]
        set_action(arm, act)
        worst, n = 0.0, 0
        for f in range(f0, f1 + 1):
            sc.frame_set(f)
            co = evaluated_coords(mesh)
            for bname, (idx, rz) in feet.items():
                deficit = rz - min(co[i].z for i in idx)
                if deficit > 0.004:
                    pb = arm.pose.bones[bname]
                    M = pb.matrix.copy()
                    M.translation.z += deficit
                    pb.matrix = M
                    pb.keyframe_insert('location', frame=f)
                    worst, n = max(worst, deficit), n + 1
        if n:
            log(name, f'{clip}: lifted feet out of the ground on {n} frame(s), max {worst * 100:.1f} cm')


# --------------------------------------------------------------------------- stage 2
def flood_patches(bm):
    """Connected patches of faces sharing a material index."""
    seen = set()
    out = []
    for f in bm.faces:
        if f.index in seen:
            continue
        mi = f.material_index
        stack, patch = [f], []
        seen.add(f.index)
        while stack:
            g = stack.pop()
            patch.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen and h.material_index == mi:
                        seen.add(h.index)
                        stack.append(h)
        out.append(patch)
    return out


def smooth_geometry(name, mesh, levels=2):
    cfg = CFG[name]
    me = mesh.data
    mats = [m.name for m in me.materials]
    names = [g.name for g in mesh.vertex_groups]
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    bm.normal_update()
    dl = bm.verts.layers.deform.active

    # eye-notch markers (validated: must be concave and driven by the Head bone)
    eye_layers = [bm.verts.layers.float.new('eye%d' % i) for i in range(2)]
    for i, idx in enumerate(cfg['eyes']):
        for vi in idx:
            v = bm.verts[vi]
            hw = sum(w for gi, w in v[dl].items() if names[gi] == 'Head')
            nb = [e.other_vert(v).co for e in v.link_edges]
            conc = (sum(nb, Vector()) / len(nb) - v.co).dot(v.normal)
            if hw < 0.5 or conc <= 0:
                raise RuntimeError(f'{name}: eye marker vertex {vi} is not a concave head vertex')
            v[eye_layers[i]] = 1.0

    # surface regions from the source materials
    reg = bm.faces.layers.float.new('region')
    bel = bm.verts.layers.float.new('artbelly')
    belly_faces = set()
    for patch in flood_patches(bm):
        kind = cfg['regions'].get(mats[patch[0].material_index], 'skin')
        if kind in ('belly', 'beak') and len(patch) < 30 and cfg.get('small_patch_region'):
            kind = cfg['small_patch_region']
        for f in patch:
            if kind == 'belly':
                belly_faces.add(f.index)
                f[reg] = 0.0
            else:
                f[reg] = float(REGION_ID[kind])
    for v in bm.verts:
        lf = v.link_faces
        v[bel] = sum(1 for f in lf if f.index in belly_faces) / max(1, len(lf))

    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
    tris0 = len(bm.faces)
    bmesh.ops.join_triangles(bm, faces=bm.faces, cmp_materials=True, cmp_seam=False, cmp_sharp=False,
                             cmp_uvs=False, cmp_vcols=False,
                             angle_face_threshold=math.radians(45), angle_shape_threshold=math.radians(50))
    log(name, f'cage: {tris0} tris -> {len(bm.faces)} faces '
        f'({sum(1 for f in bm.faces if len(f.verts) == 4)} quads)')

    # pointiness = sum of face corner angles at the vertex (360 = flat): crease the tips
    bm.verts.index_update()
    bm.edges.index_update()
    vcrease, ecrease = {}, {}
    for v in bm.verts:
        s = math.degrees(sum(l.calc_angle() for l in v.link_loops))
        if s < 210:
            vcrease[v.index] = 1.0
        elif s < 245:
            vcrease[v.index] = 0.6
    for e in bm.edges:
        if len(e.link_faces) == 2:
            ang = math.degrees(e.calc_face_angle(0.0))
            if ang > 70:
                ecrease[e.index] = min(0.55, (ang - 70) / 60)
    bm.to_mesh(me)
    bm.free()
    cv = me.attributes.new('crease_vert', 'FLOAT', 'POINT').data
    for i, w in vcrease.items():
        cv[i].value = w
    ce = me.attributes.new('crease_edge', 'FLOAT', 'EDGE').data
    for i, w in ecrease.items():
        ce[i].value = w
    log(name, f'creased {len(vcrease)} tip verts, {len(ecrease)} feature edges')

    with ctx_obj(mesh):
        try:
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
        except Exception as ex:
            log('no custom normals to clear', ex)
    me.shade_smooth()

    apply_first(mesh, 'SUBSURF', levels=levels, render_levels=levels, quality=4, use_creases=True,
                use_limit_surface=True, boundary_smooth='ALL')
    me = mesh.data
    for a in ('crease_vert', 'crease_edge'):
        if a in me.attributes:
            me.attributes.remove(me.attributes[a])
    me.calc_loop_triangles()
    ntri = len(me.loop_triangles)
    log(name, f'subdivided: {len(me.vertices)} verts, {ntri} tris')
    if cfg.get('max_tris') and ntri > cfg['max_tris']:
        apply_first(mesh, 'DECIMATE', decimate_type='COLLAPSE', ratio=cfg['max_tris'] / ntri * 0.995)
        me = mesh.data
        me.calc_loop_triangles()
        log(name, f'decimated: {len(me.vertices)} verts, {len(me.loop_triangles)} tris')
    me.shade_smooth()
    for a in ('eye0', 'eye1', 'artbelly', 'region'):
        if a not in me.attributes:
            raise RuntimeError(f'attribute {a} lost in subdivision')


# --------------------------------------------------------------------------- stage 2b: fins along the spine
def _skin_matrix(arm, mesh, weights):
    """The matrix linear-blend skinning applies to a point with these weights, in the current pose."""
    M = Matrix(((0,) * 4,) * 4)
    tot = sum(w for _, w in weights)
    for gname, w in weights:
        M = M + (arm.pose.bones[gname].matrix @ arm.data.bones[gname].matrix_local.inverted()) * (w / tot)
    A = arm.matrix_world
    return A @ M @ A.inverted()


def dorsal_line(arm, mesh, step=0.08):
    """The ridge of the back in the current pose: (point, weights of the vertex there) from snout to tail."""
    co = evaluated_coords(mesh)
    names = [g.name for g in mesh.vertex_groups]
    dom = dominant_groups(mesh)
    sl = {}
    for i, (c, b) in enumerate(zip(co, dom)):
        if b in SPINE:
            sl.setdefault(int(math.floor(c.y / step)), []).append(i)
    line = []
    for key in sorted(sl):
        idx = sl[key]
        ztop = max(co[i].z for i in idx)
        top = [i for i in idx if co[i].z > ztop - 0.05]
        x = sum(co[i].x for i in top) / len(top)
        best = min(top, key=lambda i: (co[i].x - x) ** 2 - co[i].z * 1e-3)
        w = [(names[g.group], g.weight) for g in mesh.data.vertices[best].groups if g.weight > 1e-3]
        line.append((Vector((x, (key + 0.5) * step, ztop)), w))
    return line


def add_fins(name, arm, mesh):
    """A row of fins along the spine. Each fin is a thin, pointed, swept blade standing on the ridge of the back in
    the idle stance, sunk a little into the body, and every vertex of a fin carries the weights of the skin under
    its middle: the fin rides on that patch of the back as one piece in every clip."""
    fc = CFG[name]['fins']
    sc = bpy.context.scene
    set_action(arm, bpy.data.actions['idle'])
    sc.frame_set(0)
    bpy.context.view_layer.update()
    line = dorsal_line(arm, mesh)
    # from where the skull lets go to the middle of the tail
    wof = lambda w, b: sum(x for n, x in w if n == b) / max(1e-9, sum(x for _, x in w))
    i0 = next(i for i, (p, w) in enumerate(line) if wof(w, 'Head') < fc['head_max'] and any(n != 'Head' for n, _ in w)
              and p.y > line[0][0].y + 0.5)
    i1 = next(i for i, (p, w) in enumerate(line) if i > i0 and wof(w, fc['end_bone']) > 0.5)
    pts = [p for p, _ in line[i0:i1 + 1]]
    # a smoothed ridge, and its arc length
    for _ in range(3):
        pts = [pts[0]] + [(pts[i - 1] + pts[i] * 2 + pts[i + 1]) / 4 for i in range(1, len(pts) - 1)] + [pts[-1]]
    arc = [0.0]
    for a, b in zip(pts, pts[1:]):
        arc.append(arc[-1] + (b - a).length)
    total = arc[-1]
    n = max(2, int(round(total / fc['spacing'])))

    def at(s):
        for i in range(len(arc) - 1):
            if arc[i + 1] >= s:
                f = (s - arc[i]) / max(1e-9, arc[i + 1] - arc[i])
                return pts[i].lerp(pts[i + 1], f), (pts[i + 1] - pts[i]).normalized()
        return pts[-1], (pts[-1] - pts[-2]).normalized()

    def prof(a):
        pr = fc['profile']
        for (a0, h0), (a1, h1) in zip(pr, pr[1:]):
            if a <= a1:
                return h0 + (h1 - h0) * (a - a0) / (a1 - a0)
        return pr[-1][1]

    posed = evaluated_coords(mesh)
    names = [g.name for g in mesh.vertex_groups]
    me = mesh.data
    bm = bmesh.new()
    bm.from_mesh(me)
    dl = bm.verts.layers.deform.verify()
    reg = bm.faces.layers.float['region']
    lt = bm.verts.layers.float.new('fint')
    lu = bm.verts.layers.float.new('finu')
    gi = {g.name: g.index for g in mesh.vertex_groups}
    new_faces = []
    cols, rows = fc['cols'], fc['rows']
    for k in range(n):
        a = (k + 0.5) / n
        O, T = at(a * total)
        X = Vector((1, 0, 0))
        Up = T.cross(X)
        if Up.z < 0:
            Up = -Up
        Up = (Up + T * 0.0).normalized()
        H = fc['height'] * prof(a)
        L = fc['spacing'] * fc['chord'] * (0.75 + 0.25 * prof(a))
        apex = fc['sweep'] * L
        # the skin under its middle
        anchor = min(range(len(posed)), key=lambda i: (posed[i] - O).length_squared)
        w = [(names[g.group], g.weight) for g in me.vertices[anchor].groups if g.weight > 1e-3]
        Minv = _skin_matrix(arm, mesh, w).inverted()

        def vert(s, h, x):
            v = bm.verts.new(Minv @ (O + T * s + Up * h + X * x))
            for gname, gw in w:
                v[dl][gi[gname]] = gw
            v[lt] = max(0.0, h) / H
            v[lu] = s / L
            return v

        grid = []          # rows of [lead, side+ ..., trail, side- ...]
        for j in range(rows):
            v_ = j / rows
            h = -fc['sink'] + v_ * (H + fc['sink'])
            lead = -L / 2 + (apex + L / 2) * v_ ** 1.7
            trail = L / 2 + (apex - L / 2) * v_ ** 0.75
            th = fc['thick'] * 0.5 * (1 - v_) ** 0.6
            plus, minus = [], []
            for i in range(cols + 1):
                s = lead + (trail - lead) * i / cols
                if i in (0, cols):
                    e = vert(s, h, 0.0)
                    plus.append(e)
                    minus.append(e)
                else:
                    off = th * math.sin(math.pi * i / cols)
                    plus.append(vert(s, h, off))
                    minus.append(vert(s, h, -off))
            grid.append((plus, minus))
        tip = vert(apex, H, 0.0)
        for side in (0, 1):
            for j in range(rows - 1):
                r0, r1 = grid[j][side], grid[j + 1][side]
                for i in range(cols):
                    new_faces.append(bm.faces.new((r0[i], r0[i + 1], r1[i + 1], r1[i])))
            r = grid[rows - 1][side]
            for i in range(cols):
                new_faces.append(bm.faces.new((r[i], r[i + 1], tip)))
    bmesh.ops.recalc_face_normals(bm, faces=new_faces)
    for f in new_faces:
        f[reg] = float(REGION_ID['fin'])
        f.smooth = True
    bmesh.ops.triangulate(bm, faces=new_faces)
    bm.to_mesh(me)
    bm.free()
    me.calc_loop_triangles()
    log(name, f'fins: {n} along {total:.2f} m of the back, {len(me.loop_triangles)} tris in all')
    return n


def make_sleep(name, arm, mesh):
    """A clip 'sleep' for a figure that lies down where it stands: the source's death clip (it falls on its side),
    with the root bone holding the whole figure upright all the way down, so that it sinks onto its belly with the
    back and the fins up, the chin on the ground and the legs under it, centred where it stood, and with the tail
    (which the source curls along the ground beside it) laid out straight behind."""
    from mathutils import Quaternion
    sc = bpy.context.scene
    act = bpy.data.actions['death'].copy()
    act.name = 'sleep'
    act.use_fake_user = True
    set_action(arm, act)
    f0, f1 = [int(round(x)) for x in act.frame_range]
    root = arm.pose.bones['root']
    root.rotation_mode = 'QUATERNION'
    A = arm.matrix_world
    Ai = A.inverted()
    bone = lambda n: A @ arm.pose.bones[n].head
    dom = dominant_groups(mesh)
    fint = get_attr(mesh.data, 'fint')
    reg = get_attr(mesh.data, 'region')
    finv = sorted({v for p in mesh.data.polygons if int(round(reg[p.index])) == REGION_ID['fin'] for v in p.vertices})
    tipv = [v for v in finv if fint[v] > 0.8]
    rootv = [v for v in finv if fint[v] <= 0.0]
    trunkv = [i for i, b in enumerate(dom) if b in SPINE and not (b or '').startswith('Tail')]

    def frame_of(co):
        """The body's own frame: forward from the tail's root to the shoulders, up along the fins."""
        up = sum((co[v] for v in tipv), Vector()) / len(tipv) - sum((co[v] for v in rootv), Vector()) / len(rootv)
        fwd = (bone('Shoulders') - bone('Tail2')).normalized()
        up = (up - fwd * up.dot(fwd)).normalized()
        return Matrix((fwd, up, fwd.cross(up))).transposed().to_quaternion()

    # first the source, frame by frame
    src = {}
    for f in range(f0, f1 + 1):
        sc.frame_set(f)
        co = evaluated_coords(mesh)
        src[f] = dict(root=root.matrix.copy(), q=frame_of(co), trunk=[co[i] for i in trunkv], hip=bone('Hips'))
    tf, tu = Vector((0, -1, 0)), Vector((0, 0, 1))
    flat = Matrix((tf, tu, tf.cross(tu))).transposed().to_quaternion()
    q0, hip0 = src[f0]['q'], src[f0]['hip']
    for f in range(f0, f1 + 1):
        d = src[f]
        u = min(1.0, (f - f0) / ((f1 - f0) * 0.85))
        w = u * u * (3 - 2 * u)
        R = (q0.slerp(flat, w) @ d['q'].inverted()).to_matrix().to_4x4()
        trunk = [R @ c for c in d['trunk']]
        hip = R @ d['hip']
        rest = -min(c.z for c in trunk) - 0.03                    # the belly on the ground
        dz = rest if (w >= 1 or rest > 0) else rest * w               # lifted at once if it would sink in, lowered in the clip's pace
        T = Matrix.Translation((hip0.x - hip.x, hip0.y - hip.y, dz)) @ R
        sc.frame_set(f)
        root.matrix = (Ai @ T @ A) @ d['root']
        root.keyframe_insert('location', frame=f)
        root.keyframe_insert('rotation_quaternion', frame=f)
    # the tail: its own bends eased out, and the whole of it turned at its root to run back along the ground
    tail = [arm.pose.bones[n] for n in ('Tail1', 'Tail2', 'Tail3', 'Tail4', 'Tail5')]
    for f in range(f0, f1 + 1):
        u = min(1.0, (f - f0) / ((f1 - f0) * 0.85))
        w = u * u * (3 - 2 * u)
        sc.frame_set(f)
        for pb in tail[1:]:
            pb.rotation_mode = 'QUATERNION'
            pb.rotation_quaternion = pb.rotation_quaternion.slerp(Quaternion(), w)
        bpy.context.view_layer.update()
        h1, h5 = bone('Tail1'), bone('Tail5')
        cur = (h5 - h1)
        ln = cur.length
        drop = min(0.9, max(-0.9, (h1.z - 0.3) / ln))
        want = Vector((0, math.sqrt(1 - drop * drop), -drop))
        q = Quaternion().slerp(cur.normalized().rotation_difference(want), w)
        M = Matrix.Translation(h1) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h1)
        tail[0].matrix = (Ai @ M @ A) @ tail[0].matrix
        for pb in tail:
            pb.keyframe_insert('rotation_quaternion', frame=f)
    # the legs: the source lets them trail away under the ground as it falls. Folded instead, as a bird sits: the ankle
    # joint on the ground behind the hip and the foot flat under it. Each leg is two bones from the hip to the foot,
    # and the foot a bone of its own under the root, so the two are aimed again at the foot in every frame.
    def knee(H, F, l1, l2, pole):
        d = F - H
        dist = max(abs(l1 - l2) + 1e-4, min(d.length, l1 + l2 - 1e-4))
        u = d.normalized()
        a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist)
        p = pole - u * pole.dot(u)
        p = p.normalized() if p.length > 1e-6 else Vector((0, 0, 1))
        return H + u * a + p * math.sqrt(max(0.0, l1 * l1 - a * a))

    def about(P, q):
        return Ai @ Matrix.Translation(P) @ q.to_matrix().to_4x4() @ Matrix.Translation(-P) @ A

    legs = []
    for sfx in ('.R', '.L'):
        ul, ll, ft = (arm.pose.bones[n + sfx] for n in ('BackUpLeg', 'BackLowLeg', 'BackFoot'))
        for pb in (ul, ll, ft):
            pb.rotation_mode = 'QUATERNION'
        legs.append(dict(up=ul, low=ll, foot=ft,
                         l1=(A @ ll.bone.head_local - A @ ul.bone.head_local).length,
                         l2=(A @ ft.bone.head_local - A @ ll.bone.head_local).length,
                         tip=ll.bone.matrix_local.inverted() @ ft.bone.head_local,      # the ankle in the lower leg's frame
                         flat=(A @ ft.bone.matrix_local).to_quaternion(), z=(A @ ft.bone.head_local).z))
    # and its arms, which would hang down through the ground under its chest: laid forward along it, as a sphinx
    arms = [(arm.pose.bones['FrontUpLeg' + sfx], arm.pose.bones['FrontFoot' + sfx], sx) for sfx, sx in (('.R', -1.0), ('.L', 1.0))]
    for ua, _, _ in arms:
        ua.rotation_mode = 'QUATERNION'
    prev = {}

    def key_rot(pb, f):
        q = pb.rotation_quaternion.copy()
        if pb.name in prev and q.dot(prev[pb.name]) < 0:              # the same sign as the frame before
            q.negate()
            pb.rotation_quaternion = q
        prev[pb.name] = q
        pb.keyframe_insert('rotation_quaternion', frame=f)

    for f in range(f0, f1 + 1):
        u = min(1.0, (f - f0) / ((f1 - f0) * 0.85))
        w = u * u * (3 - 2 * u)
        sc.frame_set(f)
        for ua, hand, sx in arms:
            S0, Hd = A @ ua.head, A @ hand.head
            dz = max(-0.9, min(0.9, (0.22 - S0.z) / max(1e-6, (Hd - S0).length)))     # the hand just over the ground
            want = Vector((sx * 0.3, -1, 0)).normalized() * math.sqrt(1 - dz * dz) + Vector((0, 0, dz))
            ua.matrix = about(S0, Quaternion().slerp((Hd - S0).rotation_difference(want), w)) @ ua.matrix
            bpy.context.view_layer.update()
            key_rot(ua, f)
        for g in legs:
            ul, ll, ft = g['up'], g['low'], g['foot']
            H, K0, F0 = A @ ul.head, A @ ll.head, A @ ft.head
            # the joint bends as the source has it at first, and backwards at last
            pole = (K0 - H).lerp(Vector((0, 1, 0.1)), w)
            for back in (0.3, 0.5, 0.7, 0.9, 1.1, 1.3, 1.5, 1.7):
                F = F0.lerp(Vector((H.x, H.y + back, g['z'])), w)
                K = knee(H, F, g['l1'], g['l2'], pole)
                if K.z >= 0.42:
                    break
            q0 = (A @ ft.matrix).to_quaternion()
            ft.matrix = (Ai @ Matrix.Translation(F - F0) @ A) @ about(F0, q0.slerp(g['flat'], w) @ q0.inverted()) @ ft.matrix
            ul.matrix = about(H, (K0 - H).rotation_difference(K - H)) @ ul.matrix
            bpy.context.view_layer.update()
            K1 = A @ ll.head
            ll.matrix = about(K1, (A @ (ll.matrix @ g['tip']) - K1).rotation_difference(F - K1)) @ ll.matrix
            bpy.context.view_layer.update()
            for pb in (ul, ll, ft):
                key_rot(pb, f)
            ft.keyframe_insert('location', frame=f)
    sc.frame_set(f1)
    co = evaluated_coords(mesh)
    up = [c for c in co if c.z > -0.01]
    log(name, f'sleep: lies {max(c.z for c in co):.2f} m tall, {max(c.x for c in up) - min(c.x for c in up):.2f} m wide, '
        f'from y {min(c.y for c in up):.2f} to {max(c.y for c in up):.2f}, lowest {min(c.z for c in co):.2f}, '
        f'feet {[tuple(round(x, 2) for x in A @ g["foot"].head) for g in legs]}, hips {[tuple(round(x, 2) for x in A @ g["up"].head) for g in legs]}')
    low_by = Counter(b for c, b in zip(co, dom) if c.z < -0.05)
    if low_by:
        log(name, f'sleep: under the ground at the end: {dict(low_by)}')
    set_action(arm, bpy.data.actions['idle'])


def check_fins(name, arm, mesh, clips=('idle', 'walk', 'attack', 'jump', 'death', 'sleep')):
    """Per clip: fin vertices above the root that are inside the body (a fin through the skin), and root vertices
    that are outside it (a fin standing free of the back), over every frame."""
    import numpy as np
    from mathutils.bvhtree import BVHTree
    sc = bpy.context.scene
    me = mesh.data
    reg = get_attr(me, 'region')
    fint = get_attr(me, 'fint')
    me.calc_loop_triangles()
    body = [tuple(t.vertices) for t in me.loop_triangles if int(round(reg[t.polygon_index])) != REGION_ID['fin']]
    finv = sorted({v for t in me.loop_triangles if int(round(reg[t.polygon_index])) == REGION_ID['fin'] for v in t.vertices})
    hi = [v for v in finv if fint[v] > 0.3]
    root = [v for v in finv if fint[v] <= 0.0]
    res = {}
    for clip in clips:
        if clip not in bpy.data.actions:
            continue
        act = bpy.data.actions[clip]
        set_action(arm, act)
        f0, f1 = [int(round(x)) for x in act.frame_range]
        worst_in, worst_out, ground = 0, 0, 0.0
        for f in range(f0, f1 + 1):
            sc.frame_set(f)
            co = evaluated_coords(mesh)
            tree = BVHTree.FromPolygons([tuple(c) for c in co], body)

            def inside(v):
                loc, nor, _, _ = tree.find_nearest(co[v])
                return (co[v] - loc).dot(nor) < -0.01
            worst_in = max(worst_in, sum(1 for v in hi if inside(v)))
            worst_out = max(worst_out, sum(1 for v in root if not inside(v)))
            ground = min(ground, min(co[v].z for v in finv))
        res[clip] = dict(fin_in_body=worst_in, root_free=worst_out, of=(len(hi), len(root)), lowest_fin_z=round(ground, 3))
        log(name, 'fins', clip, json.dumps(res[clip]))
    return res


def apply_first(obj, mtype, **props):
    mod = obj.modifiers.new(mtype.title(), mtype)
    for k, v in props.items():
        setattr(mod, k, v)
    while obj.modifiers[0] != mod:
        with ctx_obj(obj):
            bpy.ops.object.modifier_move_up(modifier=mod.name)
    with ctx_obj(obj):
        bpy.ops.object.modifier_apply(modifier=mod.name)


# --------------------------------------------------------------------------- stage 3: UV
def uv_unwrap(name, mesh):
    from bpy_extras import bmesh_utils
    me = mesh.data
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name='UVMap')
    for o in bpy.context.view_layer.objects:
        o.select_set(o == mesh)
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.002, area_weight=0.0,
                             correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    # give the head ~1.8x the texel density of the body
    bm = bmesh.new()
    bm.from_mesh(me)
    uvl = bm.loops.layers.uv.active
    dl = bm.verts.layers.deform.active
    hgi = mesh.vertex_groups['Head'].index
    islands = bmesh_utils.bmesh_linked_uv_islands(bm, uvl)
    for isl in islands:
        hw = sum(sum(l.vert[dl].get(hgi, 0.0) for l in f.loops) / len(f.loops) for f in isl) / len(isl)
        fac = 1.0 + 0.8 * hw
        if fac > 1.01:
            uvs = [l[uvl].uv.copy() for f in isl for l in f.loops]
            c = sum(uvs, Vector((0, 0))) / len(uvs)
            for f in isl:
                for l in f.loops:
                    l[uvl].uv = c + (l[uvl].uv - c) * fac
    bm.to_mesh(me)
    bm.free()
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, rotate_method='ANY', scale=True, margin_method='FRACTION',
                            margin=0.0035, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    log(name, f'uv: {len(islands)} islands')


# --------------------------------------------------------------------------- stage 4: bake copy + masks
def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1.0,)


def smooth_values(me, vals, iters):
    import numpy as np
    E = np.empty(len(me.edges) * 2, dtype=np.int32)
    me.edges.foreach_get('vertices', E)
    E = E.reshape(-1, 2)
    deg = np.bincount(E.ravel(), minlength=len(vals)).astype(np.float64)
    v = np.asarray(vals, dtype=np.float64).copy()
    for _ in range(iters):
        acc = v.copy()
        np.add.at(acc, E[:, 0], v[E[:, 1]])
        np.add.at(acc, E[:, 1], v[E[:, 0]])
        v = acc / (1 + deg)
    return v


def set_point_attr(me, nm, vals):
    if nm in me.attributes:
        me.attributes.remove(me.attributes[nm])
    a = me.attributes.new(nm, 'FLOAT', 'POINT')
    a.data.foreach_set('value', [float(x) for x in vals])


def get_attr(me, nm):
    import numpy as np
    a = me.attributes[nm]
    out = np.empty(len(a.data), dtype=np.float32)
    a.data.foreach_get('value', out)
    return out


def pca(points):
    import numpy as np
    P = np.array([tuple(p) for p in points])
    c = P.mean(axis=0)
    w, V = np.linalg.eigh(np.cov((P - c).T))
    return Vector(c), [Vector(V[:, i]) for i in (2, 1, 0)], np.sqrt(np.maximum(w[::-1], 0))


def make_bake_copy(name, arm, mesh):
    import numpy as np
    sc = bpy.context.scene
    set_action(arm, bpy.data.actions['idle'])
    sc.frame_set(0)
    dg = bpy.context.evaluated_depsgraph_get()
    ev = mesh.evaluated_get(dg)
    me2 = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    obj = bpy.data.objects.new(name + '_bake', me2)
    sc.collection.objects.link(obj)
    obj.matrix_world = mesh.matrix_world.copy()
    me2.transform(mesh.matrix_world)
    obj.matrix_world = Matrix.Identity(4)
    nv = len(me2.vertices)
    P = np.empty(nv * 3)
    me2.vertices.foreach_get('co', P)
    P = P.reshape(-1, 3)

    # bone-weight masks
    gi = {g.name: g.index for g in mesh.vertex_groups}
    W = {k: np.zeros(nv) for k in ('head', 'neck', 'tail', 'leg', 'arm')}
    for v in mesh.data.vertices:
        for g in v.groups:
            n = mesh.vertex_groups[g.group].name
            if n == 'Head':
                W['head'][v.index] += g.weight
            elif n == 'Neck':
                W['neck'][v.index] += g.weight
            elif n.startswith('Tail'):
                W['tail'][v.index] += g.weight
            elif n.startswith('Back') and ('Leg' in n or 'Foot' in n):
                W['leg'][v.index] += g.weight
            elif n.startswith('Front') and ('Leg' in n or 'Foot' in n):
                W['arm'][v.index] += g.weight
    for k, arr in W.items():
        set_point_attr(me2, k + 'w', smooth_values(me2, arr, 6))
    set_point_attr(me2, 'bellyw', smooth_values(me2, get_attr(me2, 'artbelly'), 25))

    info = {}
    # posed head frame
    Mh = arm.matrix_world @ arm.pose.bones['Head'].matrix
    Mhi = Mh.inverted()
    HL = np.array([tuple(Mhi @ Vector(p)) for p in P])
    info['head_inv'] = Mhi

    # eyes: centre / axes / radii from the notch vertices in the idle pose
    me2.calc_loop_triangles()
    N = np.empty(nv * 3)
    me2.vertices.foreach_get('normal', N)
    N = N.reshape(-1, 3)
    eyes = []
    for i in range(2):
        m = get_attr(me2, 'eye%d' % i) > 0.35
        pts = P[m]
        c, axes, sd = pca(pts)
        n = Vector(N[m].mean(axis=0)).normalized()
        a = axes[0] - n * axes[0].dot(n)
        a.normalize()
        if a.y > 0:                        # a points to the snout (the dinosaur faces -Y)
            a = -a
        b = n.cross(a).normalized()
        if b.z < 0:                        # b points up
            b = -b
        d = pts - np.array(tuple(c))
        ra = float(np.abs(d @ np.array(tuple(a))).max())
        rb = float(np.abs(d @ np.array(tuple(b))).max())
        ra = ra * CFG[name].get('eye_scale', 0.42)
        rb = ra * 0.74
        # sit the painted eye a touch toward the front/top of the notch
        eyes.append(dict(c=c, n=n, a=a, b=b, ra=ra, rb=rb))
        log(name, f'eye {i}: centre {tuple(round(x, 3) for x in c)} radii {ra:.3f} x {rb:.3f}')
    info['eyes'] = eyes
    info['eye_local_y'] = float(np.mean([(Mhi @ e['c']).y for e in eyes]))

    # tip parameter for claws / teeth / horns: 0 at the root, 1 at the tip
    reg = get_attr(me2, 'region')
    tip = np.zeros(nv)
    import bmesh as _bm
    bm = _bm.new()
    bm.from_mesh(me2)
    bm.faces.ensure_lookup_table()
    bm.verts.ensure_lookup_table()
    seen = set()
    for f in bm.faces:
        r = int(round(reg[f.index]))
        if r not in (1, 2, 4, 5) or f.index in seen:
            continue
        stack, comp = [f], []
        seen.add(f.index)
        while stack:
            g = stack.pop()
            comp.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen and int(round(reg[h.index])) == r:
                        seen.add(h.index)
                        stack.append(h)
        verts = {v for g in comp for v in g.verts}
        border = [v for v in verts if any(int(round(reg[h.index])) != r for h in v.link_faces)]
        if not border:
            continue
        base = sum((v.co for v in border), Vector()) / len(border)
        dmax = max((v.co - base).length for v in verts) or 1
        for v in verts:
            tip[v.index] = max(tip[v.index], (v.co - base).length / dmax)
    bm.free()
    set_point_attr(me2, 'tipt', tip)

    if name == 'trike':
        # the frill is skinned to the Neck bone, the snout to Head: work in the posed Head frame
        hw = get_attr(me2, 'headw')
        hnw = hw + get_attr(me2, 'neckw')
        eye_y = info['eye_local_y']
        horn = np.zeros(nv)
        for poly in me2.polygons:
            if int(round(reg[poly.index])) == 4:
                for vi in poly.vertices:
                    horn[vi] = 1
        lx, ly, lz = HL[:, 0], HL[:, 1], HL[:, 2]
        rr = np.sqrt(lx ** 2 + lz ** 2)
        Rh = np.array(Mhi.to_3x3())
        NL = N @ Rh.T                      # normals in head space
        plate = (np.abs(NL[:, 1]) > 0.45) | (rr > 0.62)
        th0 = np.arctan2(lx, lz)
        frill = ((hnw > 0.5) & (ly < eye_y - 0.12) & (rr > 0.34) & plate & (horn < 0.5)
                 & (np.abs(th0) < 1.85))
        frill_s = smooth_values(me2, frill.astype(float), 3)
        set_point_attr(me2, 'frillw', frill_s)
        # polar coordinates around the neck axis, normalised per angle to the frill rim
        th = np.arctan2(lx, lz)            # 0 = straight up, +-pi = underneath
        nb_ = 36
        bins = ((th + np.pi) / (2 * np.pi) * nb_).astype(int) % nb_
        rmax = np.zeros(nb_)
        for b in range(nb_):
            sel = frill & (bins == b)
            rmax[b] = np.percentile(rr[sel], 97) if sel.sum() > 3 else 0
        good = rmax > 0
        idx = np.arange(nb_)
        rmax = np.interp(idx, idx[good], rmax[good], period=nb_) if good.any() else rmax + 1
        rmax = np.convolve(np.concatenate([rmax[-2:], rmax, rmax[:2]]), np.ones(5) / 5, 'valid')
        r0 = 0.30
        rn = np.clip((rr - r0) / np.maximum(rmax[bins] - r0, 1e-3), 0, 1.2)
        set_point_attr(me2, 'frillr', rn)
        set_point_attr(me2, 'frillt', th)
        info['frill'] = True
        ymax = HL[hw > 0.55, 1].max()
        hlen = ymax - HL[hw > 0.55, 1].min()
        # painted beak: a slanted cap on the snout tip, longer at the bottom (mouth) than on top
        sn = (hw > 0.55) & (HL[:, 1] > ymax - 0.3 * hlen)
        zlo, zhi = np.percentile(HL[sn, 2], 5), np.percentile(HL[sn, 2], 95)
        zt = np.clip((HL[:, 2] - zlo) / max(zhi - zlo, 1e-3), 0, 1)
        thr = ymax - hlen * (0.17 - 0.12 * zt)
        beak = ((hw > 0.55) & (HL[:, 1] > thr) & (horn < 0.5)).astype(float)
        set_point_attr(me2, 'beakw', smooth_values(me2, beak, 3))
        log(name, f'frill verts {int(frill.sum())}, rim radius {rmax.min():.2f}..{rmax.max():.2f}; '
            f'beak verts {int(beak.sum())}')
    return obj, info


# --------------------------------------------------------------------------- stage 5: procedural skin
LOOKS = {
    'raptor': dict(
        back='#8f5a28', flank='#c4954f', belly='#eadbb8', pattern='stripes', pat_col='#3a2211',
        stripe_period=0.21, crest='#a9442c', large=1.6, scale=0.011, plate=0.03, plate_amt=0.3,
        relief=0.0016, belly_normal=1.0, scute=0.045,
        claw_base='#bfae8c', claw_tip='#f1e9d6', iris_in='#ffd04a', iris_out='#e07a12', rim='#3a1606',
        lid='#2a1a10', rough=0.6),
    'trex': dict(
        back='#4a5a2b', flank='#7a733d', belly='#dccb9c', pattern='blotches', pat_col='#1b2210',
        large=0.7, scale=0.032, plate=0.11, plate_amt=0.6, relief=0.0045, belly_normal=0.6, scute=0.14,
        claw_base='#a99979', claw_tip='#ece2c9', tooth_base='#cdbf9c', tooth_tip='#f6f0de',
        mouth='#7d2f35', gum='#a8505a', iris_in='#ffcf3d', iris_out='#e46a10', rim='#3a1404',
        lid='#1d2112', rough=0.62),
    # the guardian: the tyrannosaur's pattern in red; dark wine back, strong red flanks, pale ochre belly, and the
    # fins from the back's colour at the root through orange to yellow at the tip, with dark rays
    'vaktare': dict(
        back='#5c1512', flank='#b5301c', belly='#e8c591', pattern='blotches', pat_col='#260807',
        large=0.7, scale=0.032, plate=0.11, plate_amt=0.6, relief=0.0045, belly_normal=0.6, scute=0.14,
        claw_base='#3b2f2a', claw_tip='#b7a892', tooth_base='#cdbf9c', tooth_tip='#f6f0de',
        mouth='#6a2030', gum='#a8505a', iris_in='#fff27a', iris_out='#f0a012', rim='#2a0c04',
        lid='#1f0b08', rough=0.6,
        fin_root='#5c1512', fin_mid='#d9481a', fin_tip='#f6b638', fin_ray='#3a0c08'),
    'trike': dict(
        back='#3e4a40', flank='#5f6b5c', belly='#a8a68c', pattern='mottle', pat_col='#2d362e',
        large=1.0, scale=0.028, plate=0.1, plate_amt=0.7, relief=0.004, belly_normal=0.7, scute=0.12,
        claw_base='#8d7c5e', claw_tip='#d6c9a8', horn_base='#7f6c4f', horn_tip='#ece0c2',
        beak='#8f7d5e', frill_in='#f39a3a', frill_out='#d4421f', frill_rim='#5b1610', frill_spot='#f7dca0',
        iris_in='#ffd24d', iris_out='#d8780f', rim='#2e1205', lid='#262b26', rough=0.64),
    'bronto': dict(
        back='#4f6a66', flank='#7d927f', belly='#d9cfa6', pattern='mottle', pat_col='#3b4f4c',
        large=0.8, scale=0.04, plate=0.14, plate_amt=0.5, relief=0.005, belly_normal=0.6, scute=0.16,
        claw_base='#8d8266', claw_tip='#ddd3b4',
        iris_in='#c98a3a', iris_out='#6b3b12', rim='#241208', lid='#2c3a38', rough=0.66),
}


class NB:
    """Tiny shader-node builder."""

    def __init__(self, mat):
        mat.use_nodes = True
        self.nt = mat.node_tree
        self.nt.nodes.clear()
        self.N, self.L = self.nt.nodes, self.nt.links

    def new(self, t, **kw):
        n = self.N.new(t)
        for k, v in kw.items():
            setattr(n, k, v)
        return n

    def put(self, sock, val):
        if val is None:
            return
        if isinstance(val, bpy.types.NodeSocket):
            self.L.new(val, sock)
        else:
            sock.default_value = val

    @staticmethod
    def sock(coll, ident):
        for s in coll:
            if s.identifier == ident:
                return s
        return coll[ident]

    def math(self, op, a, b=0.0, c=0.0, clamp=False):
        n = self.new('ShaderNodeMath', operation=op, use_clamp=clamp)
        self.put(n.inputs[0], a)
        self.put(n.inputs[1], b)
        self.put(n.inputs[2], c)
        return n.outputs[0]

    def add(self, a, b): return self.math('ADD', a, b)
    def sub(self, a, b): return self.math('SUBTRACT', a, b)
    def mul(self, a, b): return self.math('MULTIPLY', a, b)
    def mx(self, a, b): return self.math('MAXIMUM', a, b)
    def mn(self, a, b): return self.math('MINIMUM', a, b)
    def inv(self, a): return self.math('SUBTRACT', 1.0, a)
    def eq(self, a, v): return self.math('COMPARE', a, float(v), 0.25)

    def vmath(self, op, a, b=None, s=None):
        n = self.new('ShaderNodeVectorMath', operation=op)
        self.put(n.inputs[0], a)
        if b is not None:
            self.put(n.inputs[1], b)
        if s is not None:
            self.put(self.sock(n.inputs, 'Scale'), s)
        return n.outputs['Value'] if op in ('DOT_PRODUCT', 'LENGTH', 'DISTANCE') else n.outputs['Vector']

    def mapr(self, x, a, b, lo=0.0, hi=1.0, smooth=True):
        n = self.new('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP' if smooth else 'LINEAR', clamp=True)
        for i, v in enumerate((x, a, b, lo, hi)):
            self.put(n.inputs[i], v)
        return n.outputs[0]

    def mixc(self, a, b, f, blend='MIX'):
        n = self.new('ShaderNodeMix', data_type='RGBA', blend_type=blend)
        self.put(self.sock(n.inputs, 'Factor_Float'), f)
        self.put(self.sock(n.inputs, 'A_Color'), a)
        self.put(self.sock(n.inputs, 'B_Color'), b)
        return self.sock(n.outputs, 'Result_Color')

    def mixf(self, a, b, f):
        n = self.new('ShaderNodeMix', data_type='FLOAT')
        self.put(self.sock(n.inputs, 'Factor_Float'), f)
        self.put(self.sock(n.inputs, 'A_Float'), a)
        self.put(self.sock(n.inputs, 'B_Float'), b)
        return self.sock(n.outputs, 'Result_Float')

    def noise(self, vec, scale, detail=2.0, rough=0.5, distortion=0.0):
        n = self.new('ShaderNodeTexNoise')
        self.put(n.inputs['Vector'], vec)
        self.put(n.inputs['Scale'], scale)
        self.put(n.inputs['Detail'], detail)
        self.put(n.inputs['Roughness'], rough)
        self.put(n.inputs['Distortion'], distortion)
        return n.outputs['Fac']

    def voronoi(self, vec, scale, feature='F1', rand=1.0):
        n = self.new('ShaderNodeTexVoronoi', feature=feature)
        self.put(n.inputs['Vector'], vec)
        self.put(n.inputs['Scale'], scale)
        self.put(n.inputs['Randomness'], rand)
        return n.outputs

    def attr(self, nm):
        return self.new('ShaderNodeAttribute', attribute_type='GEOMETRY', attribute_name=nm).outputs['Fac']

    def sep(self, vec):
        n = self.new('ShaderNodeSeparateXYZ')
        self.put(n.inputs[0], vec)
        return n.outputs

    def ramp(self, fac, stops):
        n = self.new('ShaderNodeValToRGB')
        self.put(n.inputs[0], fac)
        el = n.color_ramp.elements
        while len(el) < len(stops):
            el.new(0.5)
        for e, (pos, col) in zip(el, stops):
            e.position = pos
            e.color = srgb(col) if isinstance(col, str) else col
        return n.outputs[0]

    def gray(self, v):
        return self.mixc((0, 0, 0, 1), (1, 1, 1, 1), v)


def build_skin(nb, name, info):
    lk = LOOKS[name]
    C = lambda h: srgb(h)
    g = nb.new('ShaderNodeNewGeometry')
    P, Nn = g.outputs['Position'], g.outputs['Normal']
    px, py, pz = nb.sep(P)
    nz = nb.sep(Nn)[2]
    headw, bellyw, tailw = nb.attr('headw'), nb.attr('bellyw'), nb.attr('tailw')
    region, tipt = nb.attr('region'), nb.attr('tipt')

    n_large = nb.noise(P, lk['large'], 3.0, 0.55)
    n_mid = nb.noise(P, lk['large'] * 5, 3.0, 0.6)
    warp = nb.mul(nb.sub(n_large, 0.5), 0.5)
    dors = nb.mapr(nb.add(nz, warp), -0.5, 0.65)
    belly_n = nb.mapr(nb.add(nz, nb.mul(warp, 0.6)), -0.12, -0.62)
    belly = nb.mx(nb.mul(belly_n, lk['belly_normal']), nb.math('MULTIPLY', bellyw, 1.6, clamp=True))

    col = nb.mixc(C(lk['flank']), C(lk['back']), nb.mapr(dors, 0.45, 0.95))
    col = nb.mixc(col, C(lk['belly']), belly)
    col = nb.mixc(col, nb.gray(nb.add(0.86, nb.mul(n_mid, 0.28))), 1.0, 'MULTIPLY')

    # pattern
    top = nb.mul(nb.mapr(dors, 0.25, 0.8), nb.inv(belly))
    if lk['pattern'] == 'stripes':
        per = lk['stripe_period']
        s = nb.add(nb.mul(py, 1.0 / per), nb.mul(pz, 0.35 / per))
        s = nb.add(s, nb.mul(nb.noise(P, 3.0, 2.0, 0.5), 1.1))
        wave = nb.math('SINE', nb.mul(s, 2 * math.pi))
        thr = nb.mapr(dors, 0.3, 1.0, 0.95, 0.15, smooth=False)
        stripe = nb.mapr(nb.sub(wave, thr), -0.06, 0.08)
        breakup = nb.mapr(nb.noise(P, 6.0, 2.0, 0.5), 0.36, 0.48)
        pm = nb.mul(nb.mul(stripe, breakup), nb.mul(top, nb.inv(nb.mul(headw, 0.75))))
        col = nb.mixc(col, C(lk['pat_col']), nb.mul(pm, 0.9))
        Mi = info['head_inv']
        hl_y = nb.add(nb.vmath('DOT_PRODUCT', P, tuple(Mi.row[1][:3])), Mi.row[1][3])
        ey = info['eye_local_y']
        crest = nb.mul(nb.mul(headw, nb.mapr(nz, 0.3, 0.85)), nb.mapr(hl_y, ey + 0.07, ey - 0.03))
        crest = nb.mul(crest, nb.mapr(n_mid, 0.3, 0.6))
        col = nb.mixc(col, C(lk['crest']), nb.mul(crest, 0.5))
    elif lk['pattern'] == 'blotches':
        bl = nb.mapr(nb.noise(P, 1.05, 3.0, 0.55, 0.35), 0.48, 0.53)
        bl2 = nb.mapr(nb.noise(nb.vmath('ADD', P, (7.3, 1.1, 4.2)), 3.2, 2.0, 0.5), 0.6, 0.65)
        bl = nb.mx(bl, nb.mul(bl2, 0.8))
        spine = nb.mapr(dors, 0.85, 1.0)
        pm = nb.mx(nb.mul(bl, nb.mapr(dors, 0.35, 0.75)), nb.mul(spine, 0.75))
        speck = nb.mapr(nb.sep(nb.voronoi(P, 7.0)['Color'])[0], 0.82, 0.9)
        pm = nb.mx(pm, nb.mul(nb.mul(speck, 0.55), nb.mul(nb.mapr(dors, 0.2, 0.6), nb.inv(belly))))
        col = nb.mixc(col, C(lk['pat_col']), nb.mul(pm, 0.92))
    else:  # mottle
        mot = nb.mapr(nb.noise(P, 1.6, 3.0, 0.6, 0.4), 0.5, 0.58)
        band = nb.mapr(dors, 0.8, 0.97)
        col = nb.mixc(col, C(lk['pat_col']), nb.mul(nb.mx(nb.mul(mot, top), band), 0.75))

    # scales
    sc_inv = 1.0 / lk['scale']
    vor = nb.voronoi(P, sc_inv, 'DISTANCE_TO_EDGE')
    crev = nb.inv(nb.mapr(vor['Distance'], 0.02, 0.16))
    cell = nb.sep(nb.voronoi(P, sc_inv, 'F1')['Color'])[0]
    plate = nb.voronoi(P, 1.0 / lk['plate'], 'DISTANCE_TO_EDGE')
    plate_h = nb.mul(nb.mapr(plate['Distance'], 0.0, 0.25), nb.mul(nb.mapr(dors, 0.55, 0.9), lk['plate_amt']))
    col = nb.mixc(col, nb.gray(nb.add(0.9, nb.mul(cell, 0.2))), 1.0, 'MULTIPLY')
    col = nb.mixc(col, nb.gray(nb.inv(nb.mul(crev, 0.3))), 1.0, 'MULTIPLY')
    # belly scutes (transverse plates)
    scute = nb.math('SINE', nb.mul(py, 2 * math.pi / lk['scute']))
    scute_h = nb.mul(nb.mapr(scute, -0.7, 0.9), nb.mapr(belly, 0.4, 0.9))

    extra_regions = {}
    if name == 'trike':
        frillw, beakw = nb.attr('frillw'), nb.attr('beakw')
        r = nb.attr('frillr')
        th = nb.attr('frillt')
        fcol = nb.ramp(r, [(0.0, lk['frill_in']), (0.55, lk['frill_in']), (0.85, lk['frill_out']), (1.0, lk['frill_out'])])
        rays = nb.math('SINE', nb.add(nb.mul(th, 9.0), nb.mul(nb.noise(P, 2.0), 1.2)))
        rays = nb.mul(nb.mapr(rays, 0.45, 0.65), nb.mul(nb.mapr(r, 0.25, 0.45), nb.inv(nb.mapr(r, 0.78, 0.84))))
        fcol = nb.mixc(fcol, C(lk['frill_rim']), nb.mul(rays, 0.85))
        rim = nb.mapr(r, 0.8, 0.86)
        fcol = nb.mixc(fcol, C(lk['frill_rim']), rim)
        # cream spots along the rim: distance to the nearest of 13 spot centres in (angle, radius)
        k_ = 13.0 / (2 * math.pi)
        cell_t = nb.math('SUBTRACT', nb.mul(th, k_), nb.math('ROUND', nb.mul(th, k_)))
        sd = nb.add(nb.mul(nb.mul(cell_t, cell_t), 1.0), nb.mul(nb.mul(nb.sub(r, 0.91), nb.sub(r, 0.91)), 30.0))
        spots = nb.inv(nb.mapr(sd, 0.045, 0.065))
        fcol = nb.mixc(fcol, C(lk['frill_spot']), nb.mul(spots, 0.9))
        fcol = nb.mixc(fcol, nb.gray(nb.add(0.9, nb.mul(cell, 0.18))), 1.0, 'MULTIPLY')
        fm = nb.mapr(frillw, 0.25, 0.75)
        col = nb.mixc(col, fcol, fm)
        bm_ = nb.mul(nb.mapr(beakw, 0.35, 0.65), 0.95)
        bcol = nb.mixc(C(lk['beak']), C(lk['horn_tip']), nb.mul(nb.mapr(beakw, 0.6, 1.0), 0.5))
        bcol = nb.mixc(bcol, nb.gray(nb.add(0.85, nb.mul(n_mid, 0.25))), 1.0, 'MULTIPLY')
        col = nb.mixc(col, bcol, bm_)
        beak_edge = nb.mul(nb.mapr(beakw, 0.25, 0.42), nb.inv(nb.mapr(beakw, 0.5, 0.68)))
        col = nb.mixc(col, C(lk['lid']), nb.mul(beak_edge, 0.6))
        extra_regions['frill'] = fm
        extra_regions['beak'] = bm_

    # keratin / bone / mouth regions
    m_claw, m_tooth, m_mouth, m_horn = nb.eq(region, 1), nb.eq(region, 2), nb.eq(region, 3), nb.eq(region, 4)
    claw_col = nb.mixc(C(lk['claw_base']), C(lk['claw_tip']), nb.mapr(tipt, 0.1, 0.8))
    col = nb.mixc(col, claw_col, m_claw)
    if 'tooth_base' in lk:
        tooth_col = nb.mixc(C(lk['tooth_base']), C(lk['tooth_tip']), nb.mapr(tipt, 0.05, 0.6))
        col = nb.mixc(col, tooth_col, m_tooth)
        mouth_col = nb.mixc(C(lk['mouth']), C(lk['gum']), nb.mapr(n_mid, 0.4, 0.7))
        col = nb.mixc(col, mouth_col, m_mouth)
    if 'horn_base' in lk:
        horn_col = nb.mixc(C(lk['horn_base']), C(lk['horn_tip']), nb.mapr(tipt, 0.0, 0.75))
        horn_col = nb.mixc(horn_col, nb.gray(nb.add(0.9, nb.mul(nb.noise(P, 40.0, 2.0), 0.2))), 1.0, 'MULTIPLY')
        col = nb.mixc(col, horn_col, m_horn)

    # fins: a membrane between rays, the back's colour at the root and bright at the tip
    m_fin, fin_h = 0.0, 0.0
    if 'fin_root' in lk:
        fint, finu = nb.attr('fint'), nb.attr('finu')
        m_fin = nb.eq(region, 6)
        fcol = nb.ramp(fint, [(0.0, lk['fin_root']), (0.16, lk['fin_root']), (0.5, lk['fin_mid']), (0.92, lk['fin_tip'])])
        # rays fan from the root: lines of constant (chord position / height), wobbled a little
        fan = nb.math('DIVIDE', nb.sub(finu, nb.mul(fint, 0.42)), nb.sub(1.25, fint))
        ray = nb.math('SINE', nb.add(nb.mul(fan, 30.0), nb.mul(nb.noise(P, 3.0), 1.5)))
        ray_m = nb.mul(nb.mapr(ray, 0.35, 0.75), nb.inv(nb.mapr(fint, 0.7, 0.98)))
        fcol = nb.mixc(fcol, C(lk['fin_ray']), nb.mul(ray_m, 0.7))
        fcol = nb.mixc(fcol, nb.gray(nb.add(0.84, nb.mul(n_mid, 0.3))), 1.0, 'MULTIPLY')
        col = nb.mixc(col, fcol, m_fin)
        fin_h = nb.mul(nb.mapr(ray, 0.2, 0.9), lk['relief'] * 2.0)

    # eyes (painted iris + slit pupil, domed in the normal map, glossy)
    eye_mask, eye_h, lid_mask, brow_mask = 0.0, 0.0, 0.0, 0.0
    eye_col = None
    for e in info['eyes']:
        d = nb.vmath('SUBTRACT', P, tuple(e['c']))
        u = nb.math('DIVIDE', nb.vmath('DOT_PRODUCT', d, tuple(e['a'])), e['ra'])
        v = nb.math('DIVIDE', nb.vmath('DOT_PRODUCT', d, tuple(e['b'])), e['rb'])
        r2 = nb.add(nb.mul(u, u), nb.mul(v, v))
        # only on this side of the head (the ellipse is a projection through the skull)
        dn = nb.math('ABSOLUTE', nb.vmath('DOT_PRODUCT', d, tuple(e['n'])))
        near = nb.inv(nb.mapr(dn, e['ra'] * 0.7, e['ra'] * 1.0))
        inside_raw = nb.mul(nb.inv(nb.mapr(r2, 0.8, 1.0)), near)
        # hooded upper lid, lower toward the snout: reads as a frown
        hood = nb.mapr(nb.sub(v, nb.sub(0.55, nb.mul(u, 0.3))), -0.04, 0.06)
        inside = nb.mul(inside_raw, nb.inv(hood))
        lid = nb.mul(nb.mul(nb.mapr(r2, 0.85, 1.0), nb.inv(nb.mapr(r2, 1.3, 2.2))), near)
        lid = nb.mx(lid, nb.mul(hood, inside_raw))
        brow = nb.mul(nb.mul(nb.mapr(v, 0.6, 1.1), nb.inv(nb.mapr(v, 1.5, 2.4))),
                      nb.mul(nb.inv(nb.mapr(nb.math('ABSOLUTE', u), 1.0, 1.7)), near))
        brow_mask = brow if brow_mask == 0.0 else nb.mx(brow_mask, brow)
        pu = nb.add(nb.mul(nb.mul(u, u), 1 / 0.2 ** 2), nb.mul(nb.mul(v, v), 1 / 0.86 ** 2))
        pupil = nb.inv(nb.mapr(pu, 0.7, 1.0))
        iris = nb.ramp(nb.math('SQRT', r2), [(0.0, lk['iris_in']), (0.55, lk['iris_in']), (0.85, lk['iris_out']), (0.97, lk['rim'])])
        iris = nb.mixc(iris, (0.005, 0.004, 0.003, 1), pupil)
        eye_col = iris if eye_col is None else nb.mixc(eye_col, iris, inside)
        eye_mask = inside if eye_mask == 0.0 else nb.mx(eye_mask, inside)
        lid_mask = lid if lid_mask == 0.0 else nb.mx(lid_mask, lid)
        dome = nb.math('SQRT', nb.math('MAXIMUM', nb.sub(1.0, r2), 0.0))
        dome = nb.mul(dome, nb.mul(near, nb.inv(hood)))
        eye_h = nb.mul(dome, e['rb'] * 0.35) if eye_h == 0.0 else nb.mx(eye_h, nb.mul(dome, e['rb'] * 0.35))
    col = nb.mixc(col, C(lk['lid']), nb.mul(brow_mask, 0.45))
    col = nb.mixc(col, C(lk['lid']), nb.mul(lid_mask, 0.85))
    col = nb.mixc(col, eye_col, eye_mask)

    # roughness
    rough = nb.add(lk['rough'], nb.sub(nb.mul(crev, 0.16), nb.mul(cell, 0.06)))
    rough = nb.mixf(rough, 0.7, nb.mul(belly, 0.5))
    rough = nb.mixf(rough, 0.32, m_claw)
    rough = nb.mixf(rough, 0.26, m_tooth)
    rough = nb.mixf(rough, 0.3, m_mouth)
    rough = nb.mixf(rough, 0.42, m_horn)
    if 'fin_root' in lk:
        rough = nb.mixf(rough, 0.5, m_fin)
    if 'beak' in extra_regions:
        rough = nb.mixf(rough, 0.45, extra_regions['beak'])
    rough = nb.mixf(rough, 0.06, eye_mask)

    # height (metres) for the tangent-space normal map
    rel = lk['relief']
    h_skin = nb.add(nb.mul(nb.inv(crev), rel), nb.mul(plate_h, rel * 1.6))
    h_skin = nb.add(h_skin, nb.mul(nb.noise(P, lk['large'] * 12, 3.0, 0.6), rel * 1.2))
    h_skin = nb.mixf(h_skin, nb.add(nb.mul(scute_h, rel * 1.5), nb.mul(nb.inv(crev), rel * 0.5)), nb.mul(belly, 0.8))
    if 'frill' in extra_regions:
        h_skin = nb.mixf(h_skin, nb.mul(nb.inv(crev), rel * 0.6), extra_regions['frill'])
        h_skin = nb.mixf(h_skin, nb.mul(nb.noise(P, 30.0, 3.0, 0.6), rel * 0.8), extra_regions['beak'])
    hard = nb.mx(nb.mx(m_claw, m_tooth), m_horn)
    h = nb.mixf(h_skin, nb.mul(nb.noise(P, 60.0, 2.0), rel * 0.15), hard)
    h = nb.mixf(h, nb.mul(nb.noise(P, 25.0, 2.0), rel * 0.3), m_mouth)
    if 'fin_root' in lk:
        h = nb.mixf(h, fin_h, m_fin)
    h = nb.add(h, nb.mul(brow_mask, rel * 2.5))
    h = nb.mixf(h, eye_h, eye_mask)
    return col, rough, h


# --------------------------------------------------------------------------- stage 6: bake
def setup_cycles(sc, samples):
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    sc.cycles.device = 'GPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False


def bake_textures(name, obj, info):
    import numpy as np
    cfg = CFG[name]
    sc = bpy.context.scene
    T = cfg['tex']
    setup_cycles(sc, 8)
    sc.render.bake.margin = 16
    sc.render.bake.margin_type = 'EXTEND'
    if not sc.world:
        sc.world = bpy.data.worlds.new('bakeworld')
    sc.world.light_settings.distance = cfg['ao_dist']

    mat = bpy.data.materials.new(name + '_bake')
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.material_index = 0
    nb = NB(mat)
    col, rough, height = build_skin(nb, name, info)
    out = nb.new('ShaderNodeOutputMaterial')
    emis = nb.new('ShaderNodeEmission')
    bsdf = nb.new('ShaderNodeBsdfPrincipled')
    bump = nb.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 1.0
    bump.inputs['Distance'].default_value = 1.0
    nb.put(bump.inputs['Height'], height)
    nb.put(bsdf.inputs['Normal'], bump.outputs['Normal'])
    img_node = nb.new('ShaderNodeTexImage')

    for o in bpy.context.view_layer.objects:
        o.select_set(o == obj)
    bpy.context.view_layer.objects.active = obj

    def bake(img, kind, sock=None, samples=8):
        img_node.image = img
        nb.N.active = img_node
        img_node.select = True
        if kind == 'EMIT':
            nb.put(emis.inputs['Color'], sock)
            nb.L.new(emis.outputs[0], out.inputs['Surface'])
        else:
            nb.L.new(bsdf.outputs[0], out.inputs['Surface'])
        sc.cycles.samples = samples
        log(name, f'baking {kind} -> {img.name} {img.size[0]}px')
        bpy.ops.object.bake(type=kind, normal_space='TANGENT', margin=16, use_clear=True)

    def newimg(nm, size, noncolor):
        im = bpy.data.images.new(nm, size, size, alpha=False, float_buffer=True)
        if noncolor:
            im.colorspace_settings.name = 'Non-Color'
        return im

    ao = newimg(name + '_ao', T // 2, True)
    bake(ao, 'AO', samples=192)
    base = newimg(name + '_basef', T, False)
    bake(base, 'EMIT', col, samples=8)
    rgh = newimg(name + '_roughf', T // 2, True)
    bake(rgh, 'EMIT', nb.gray(rough), samples=8)
    nrm = newimg(name + '_normalf', T, True)
    bake(nrm, 'NORMAL', samples=8)

    ao.scale(T, T)
    A = np.empty(T * T * 4, dtype=np.float32)
    ao.pixels.foreach_get(A)
    B = np.empty(T * T * 4, dtype=np.float32)
    base.pixels.foreach_get(B)
    a = A[0::4]
    occl = 1.0 - 0.6 * (1.0 - np.clip(a, 0, 1))
    for c in range(3):
        B[c::4] *= occl
    B = np.clip(B, 0, 1)
    rgb = np.where(B <= 0.0031308, B * 12.92, 1.055 * np.power(B, 1 / 2.4) - 0.055)
    rgb[3::4] = 1.0

    def save(nm, px, size, noncolor):
        im = bpy.data.images.new(nm, size, size, alpha=False)
        im.colorspace_settings.name = 'Non-Color' if noncolor else 'sRGB'
        im.pixels.foreach_set(px)
        im.filepath_raw = os.path.join(CACHE, f'tex_{nm}.png')
        im.file_format = 'PNG'
        im.save()
        return im

    out_imgs = {}
    out_imgs['base'] = save(name + '_base', rgb, T, False)
    Np = np.empty(T * T * 4, dtype=np.float32)
    nrm.pixels.foreach_get(Np)
    Np[3::4] = 1.0
    out_imgs['normal'] = save(name + '_normal', Np, T, True)
    R = np.empty((T // 2) ** 2 * 4, dtype=np.float32)
    rgh.pixels.foreach_get(R)
    R[3::4] = 1.0
    out_imgs['rough'] = save(name + '_rough', np.clip(R, 0, 1), T // 2, True)
    log(name, f'AO mean {float(a.mean()):.3f}, base mean {float(B[0::4].mean()):.3f}')
    return out_imgs


# --------------------------------------------------------------------------- stage 7: final material + export
def apply_final_material(name, mesh, imgs):
    me = mesh.data
    mat = bpy.data.materials.new(name + '_skin')
    nb = NB(mat)
    out = nb.new('ShaderNodeOutputMaterial')
    bsdf = nb.new('ShaderNodeBsdfPrincipled')
    nb.L.new(bsdf.outputs[0], out.inputs['Surface'])
    tb = nb.new('ShaderNodeTexImage', image=imgs['base'])
    nb.L.new(tb.outputs['Color'], bsdf.inputs['Base Color'])
    tr = nb.new('ShaderNodeTexImage', image=imgs['rough'])
    sp = nb.new('ShaderNodeSeparateColor')
    nb.L.new(tr.outputs['Color'], sp.inputs[0])
    nb.L.new(sp.outputs[1], bsdf.inputs['Roughness'])
    tn = nb.new('ShaderNodeTexImage', image=imgs['normal'])
    nm = nb.new('ShaderNodeNormalMap', space='TANGENT', uv_map='UVMap')
    nb.L.new(tn.outputs['Color'], nm.inputs['Color'])
    nb.L.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Metallic'].default_value = 0.0
    me.materials.clear()
    me.materials.append(mat)
    for p in me.polygons:
        p.material_index = 0
    for a in [a.name for a in me.attributes]:
        if a in ('eye0', 'eye1', 'artbelly', 'region', 'fint', 'finu'):
            me.attributes.remove(me.attributes[a])


def export_glb(name, arm, mesh):
    for o in list(bpy.context.scene.objects):
        if o not in (arm, mesh):
            bpy.data.objects.remove(o, do_unlink=True)
    reset_pose(arm)
    arm.animation_data.action = None
    for o in bpy.context.view_layer.objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
        export_texcoords=True, export_normals=True, export_tangents=True, export_materials='EXPORT',
        export_image_format='WEBP', export_image_quality=86, export_animations=True,
        export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1,
        export_optimize_animation_size=True, export_optimize_animation_keep_anim_armature=True,
        export_anim_slide_to_zero=True, export_reset_pose_bones=True, export_skins=True,
        export_influence_nb=4, export_def_bones=False, export_leaf_bone=False,
        export_cameras=False, export_lights=False, export_extras=False, export_attributes=False)
    log(name, f'exported {path} ({os.path.getsize(path) / 1e6:.2f} MB)')
    return path


# --------------------------------------------------------------------------- analysis
def analyze(name, arm, mesh):
    """Final dimensions (idle), clip durations, root drift and stride per loop."""
    import numpy as np
    sc = bpy.context.scene
    fps = sc.render.fps
    res = {'clips': {}}
    dom = dominant_groups(mesh)
    set_action(arm, bpy.data.actions['idle'])
    sc.frame_set(0)
    co = np.array([tuple(c) for c in evaluated_coords(mesh)])
    mn, mx = co.min(0), co.max(0)
    head = co[[b == 'Head' for b in dom]]
    hipy = (arm.matrix_world @ arm.pose.bones['BackUpLeg.L'].head).y
    sel = (np.abs(co[:, 1] - hipy) < 0.04 * (mx[1] - mn[1])) & (np.abs(co[:, 0]) < 0.3 * (mx[0] - mn[0]))
    res['dims'] = dict(length=float(mx[1] - mn[1]), width=float(mx[0] - mn[0]), height=float(mx[2]),
                       head_top=float(head[:, 2].max()), hip_top=float(co[sel, 2].max()),
                       nose_y=float(mn[1]), tail_y=float(mx[1]), min_z=float(mn[2]))
    feet_groups = [g for g in set(dom) if g and 'Foot' in g]
    feet_groups = [g for g in feet_groups
                   if co[[b == g for b in dom], 2].min() < mn[2] + 0.05 * (mx[2] - mn[2])]
    res['feet'] = sorted(feet_groups)
    foot_rest = {g: float(co[[b == g for b in dom], 2].min()) for g in feet_groups}
    H = mx[2] - mn[2]
    for clip in ['idle', 'walk', 'run', 'attack', 'death', 'jump']:
        act = bpy.data.actions[clip]
        f0, f1 = [int(round(x)) for x in act.frame_range]
        set_action(arm, act)
        frames = []
        for f in range(f0, f1 + 1):
            sc.frame_set(f)
            frames.append(np.array([tuple(c) for c in evaluated_coords(mesh)]))
        loop_err = float(np.linalg.norm(frames[0] - frames[-1], axis=1).max())
        cen = [fr.mean(0) for fr in frames]
        info = dict(frames=f1 - f0, duration=(f1 - f0) / fps, loop_error_m=loop_err,
                    centroid_drift_y=float(cen[-1][1] - cen[0][1]),
                    centroid_y_range=float(max(c[1] for c in cen) - min(c[1] for c in cen)))
        if clip in ('walk', 'run'):
            speeds = []
            per_foot = {}
            for g in feet_groups:
                m = np.array([b == g for b in dom])
                ys, zs = [], []
                for fr in frames:
                    fv = fr[m]
                    low = fv[fv[:, 2] < fv[:, 2].min() + 0.02 * H]
                    ys.append(low[:, 1].mean())
                    zs.append(fv[:, 2].min())
                zs = np.array(zs)
                ys = np.array(ys)
                # planted = at ground level (z=0 after recentering) and not swinging forward;
                # some source swings dip the toes a few cm below ground, those are excluded
                contact = np.abs(zs - foot_rest[g]) < 0.006 * H + 0.004
                fd, ft = 0.0, 0.0
                for i in range(len(frames) - 1):
                    if contact[i] and contact[i + 1] and ys[i + 1] - ys[i] > -0.005:
                        speeds.append((ys[i + 1] - ys[i]) * fps)
                        fd += ys[i + 1] - ys[i]
                        ft += 1.0 / fps
                if ft > 0:
                    per_foot[g] = fd / ft
                info.setdefault('contact_fraction', {})[g] = float(contact[:-1].mean())
                info.setdefault('min_foot_z', {})[g] = float(zs.min())
            if per_foot:
                hind = [v for g, v in per_foot.items() if g.startswith('Back')] or list(per_foot.values())
                v = float(np.mean(hind))         # planted-foot travel / planted time, hind feet
                info['ground_speed_mps'] = v
                info['stride_per_loop_m'] = v * info['duration']
                info['speed_per_foot_mps'] = {g: round(x, 3) for g, x in per_foot.items()}
        res['clips'][clip] = info
        log(name, clip, json.dumps({k: (round(v, 3) if isinstance(v, float) else v) for k, v in info.items()}))
    return res


# --------------------------------------------------------------------------- clay preview (iteration aid)
def clay_preview(name, arm, mesh, tag='clay'):
    sc = bpy.context.scene
    setup_render(sc, samples=24)
    mat = bpy.data.materials.new('clay')
    mat.use_nodes = True
    b = mat.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.55, 0.5, 0.45, 1)
    b.inputs['Roughness'].default_value = 0.55
    mesh.data.materials.clear()
    mesh.data.materials.append(mat)
    for poly in mesh.data.polygons:
        poly.material_index = 0
    for clip, frame, views in [('idle', 0, ['side', 'front34', 'head']),
                               ('run', None, ['side', 'front34']),
                               ('attack', None, ['front34', 'head'])]:
        act = bpy.data.actions[clip]
        set_action(arm, act)
        f0, f1 = act.frame_range
        fr = int(frame if frame is not None else (f0 + f1) * 0.5)
        sc.frame_set(fr)
        for v in views:
            frame_camera(sc, mesh, v)
            sc.render.filepath = os.path.join(CACHE, f'{tag}_{name}_{clip}_{v}.png')
            bpy.ops.render.render(write_still=True)


def setup_render(sc, samples=32, res=(1280, 800)):
    setup_cycles(sc, samples)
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
                                                  'studiolights', 'world', 'city.exr'))
    nt.links.new(env.outputs[0], nt.nodes['Background'].inputs[0])
    nt.nodes['Background'].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sc.collection.objects.link(sun)
    sun.data.energy = 3.5
    sun.data.angle = math.radians(4)
    sun.rotation_euler = (math.radians(45), 0, math.radians(35))
    bpy.ops.mesh.primitive_plane_add(size=200)
    ground = bpy.context.active_object
    ground.name = 'ground'
    gm = bpy.data.materials.new('groundmat')
    gm.use_nodes = True
    gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.32, 0.31, 0.29, 1)
    gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
    ground.data.materials.append(gm)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam


def frame_camera(sc, mesh, view):
    co = evaluated_coords(mesh)
    mn = Vector([min(c[i] for c in co) for i in range(3)])
    mx = Vector([max(c[i] for c in co) for i in range(3)])
    cam = sc.camera
    cam.data.lens = 50
    if view == 'head':
        dom = dominant_groups(mesh)
        hv = [c for c, b in zip(co, dom) if b == 'Head']
        hmn = Vector([min(c[i] for c in hv) for i in range(3)])
        hmx = Vector([max(c[i] for c in hv) for i in range(3)])
        ctr = (hmn + hmx) / 2
        size = (hmx - hmn).length
        d = Vector((0.75, -0.9, 0.35)).normalized()
        dist = size * 2.8
    else:
        ctr = (mn + mx) / 2
        size = (mx - mn).length
        d = {'side': Vector((1, 0, 0.12)), 'front34': Vector((0.7, -0.8, 0.35))}[view].normalized()
        dist = size * 1.6
    cam.location = ctr + d * dist
    cam.rotation_euler = (ctr - cam.location).to_track_quat('-Z', 'Y').to_euler()


# --------------------------------------------------------------------------- gold star
def build_star(width=0.45, thickness=0.14, inner_ratio=0.5, tip_round=0.022, valley_round=0.03):
    """Chunky five-pointed star, pillowed both sides, polished gold. Upright, facing glTF +Z."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    R = width / (2 * math.sin(math.radians(72)))
    r_in = R * inner_ratio
    corners = []
    for k in range(10):
        ang = math.radians(90 + 36 * k)
        rad = R if k % 2 == 0 else r_in
        corners.append(Vector((math.cos(ang) * rad, math.sin(ang) * rad)))
    # outline with filleted corners
    outline = []
    for k in range(10):
        P, A, B = corners[k], corners[k - 1], corners[(k + 1) % 10]
        u1, u2 = (A - P).normalized(), (B - P).normalized()
        alpha = math.acos(max(-1, min(1, u1.dot(u2)))) / 2
        rf = tip_round if k % 2 == 0 else valley_round
        t = rf / math.tan(alpha)
        bis = (u1 + u2).normalized()
        c = P + bis * (rf / math.sin(alpha))
        T1, T2 = P + u1 * t, P + u2 * t
        a1 = math.atan2(T1.y - c.y, T1.x - c.x)
        a2 = math.atan2(T2.y - c.y, T2.x - c.x)
        da = (a2 - a1 + math.pi) % (2 * math.pi) - math.pi
        m = 5
        for i in range(m):
            a = a1 + da * i / (m - 1)
            outline.append(c + Vector((math.cos(a), math.sin(a))) * rf)
        # straight edge to the next corner's first tangent point (added by the next corner)
        Pn, An, Bn = corners[(k + 1) % 10], corners[k], corners[(k + 2) % 10]
        u1n, u2n = (An - Pn).normalized(), (Bn - Pn).normalized()
        alphan = math.acos(max(-1, min(1, u1n.dot(u2n)))) / 2
        rfn = tip_round if (k + 1) % 2 == 0 else valley_round
        T1n = Pn + u1n * (rfn / math.tan(alphan))
        for i in range(1, 5):
            outline.append(T2.lerp(T1n, i / 5))
    w_now = max(q.x for q in outline) - min(q.x for q in outline)
    outline = [q * (width / w_now) for q in outline]       # fillets eat into the tips
    n_o = len(outline)
    rings = [1.0, 0.985, 0.95, 0.89, 0.8, 0.66, 0.48, 0.27]
    p = 1.9
    r_lo = min(q.length for q in outline)
    r_hi = max(q.length for q in outline)
    tipness = [(q.length - r_lo) / (r_hi - r_lo) for q in outline]   # 1 along the five arms
    H = thickness / 2
    verts, faces = [], []
    def z_of(sv):
        return H * (1 - sv ** p) ** (1 / p)
    # front (-Y in Blender = glTF +Z) and back; ring 0 shared rim
    rim = []
    for q in outline:
        rim.append(len(verts))
        verts.append((q.x, 0.0, q.y))
    sides = []
    for side in (-1, 1):
        prev = rim
        for sv in rings[1:]:
            cur = []
            for q, tn in zip(outline, tipness):
                cur.append(len(verts))
                ridge = 1.0 + 0.22 * (tn - 0.5) * (1 - sv) * 2     # raised ridges centre -> tips
                verts.append((q.x * sv, side * z_of(sv) * ridge, q.y * sv))
            for i in range(n_o):
                j = (i + 1) % n_o
                f = (prev[i], prev[j], cur[j], cur[i])
                faces.append(f if side == 1 else f[::-1])
            prev = cur
        ci = len(verts)
        verts.append((0.0, side * H, 0.0))
        for i in range(n_o):
            j = (i + 1) % n_o
            f = (prev[i], prev[j], ci)
            faces.append(f if side == 1 else f[::-1])
    zmax = max(abs(v[1]) for v in verts)
    verts = [(v[0], v[1] * H / zmax, v[2]) for v in verts]
    me = bpy.data.meshes.new('star')
    me.from_pydata(verts, [], faces)
    me.validate()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    obj = bpy.data.objects.new('star', me)
    bpy.context.scene.collection.objects.link(obj)
    mat = bpy.data.materials.new('gold')
    nb = NB(mat)
    out = nb.new('ShaderNodeOutputMaterial')
    b = nb.new('ShaderNodeBsdfPrincipled')
    nb.L.new(b.outputs[0], out.inputs['Surface'])
    b.inputs['Base Color'].default_value = (1.0, 0.62, 0.17, 1.0)
    b.inputs['Metallic'].default_value = 1.0
    b.inputs['Roughness'].default_value = 0.2
    me.materials.append(mat)
    me.calc_loop_triangles()
    co = [v.co for v in me.vertices]
    dims = [max(c[i] for c in co) - min(c[i] for c in co) for i in range(3)]
    log('star', f'{len(me.loop_triangles)} tris, size x {dims[0]:.3f} thick {dims[1]:.3f} height {dims[2]:.3f}')
    path = os.path.join(OUT, 'star.glb')
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=False, export_yup=True,
                              export_normals=True, export_materials='EXPORT', export_animations=False,
                              export_cameras=False, export_lights=False, export_extras=False)
    log('star', f'exported {path} ({os.path.getsize(path) / 1e3:.0f} kB)')
    with open(os.path.join(CACHE, 'dino_star_stats.json'), 'w') as fh:
        json.dump(dict(triangles=len(me.loop_triangles), dims_blender_xyz=dims, glb=path,
                       glb_bytes=os.path.getsize(path)), fh, indent=1)


# --------------------------------------------------------------------------- main
def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    names = [a for a in argv if a in CFG or a == 'star'] or list(CFG) + ['star']
    stage = argv[argv.index('--stage') + 1] if '--stage' in argv else 'full'
    for name in names:
        if name == 'star':
            build_star()
            continue
        if stage == 'analyze':           # re-run the clip analysis on the saved build
            bpy.ops.wm.open_mainfile(filepath=os.path.join(CACHE, f'dino_{name}.blend'))
            arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
            mesh = next(o for o in bpy.data.objects if o.type == 'MESH' and o.parent == arm)
            path = os.path.join(CACHE, f'dino_{name}_stats.json')
            stats = json.load(open(path))
            stats.update(analyze(name, arm, mesh))
            with open(path, 'w') as fh:
                json.dump(stats, fh, indent=1)
            continue
        arm, mesh, k = load_and_normalize(name)
        recenter(name, arm, mesh)
        fix_feet_through_ground(name, arm, mesh)
        smooth_geometry(name, mesh)
        fins = None
        if CFG[name].get('fins'):
            add_fins(name, arm, mesh)
            if CFG[name].get('sleep'):
                make_sleep(name, arm, mesh)
            fins = check_fins(name, arm, mesh)
        if stage == 'fins':
            continue
        if stage == 'geo':
            clay_preview(name, arm, mesh)
            continue
        uv_unwrap(name, mesh)
        bake_obj, info = make_bake_copy(name, arm, mesh)
        imgs = bake_textures(name, bake_obj, info)
        apply_final_material(name, mesh, imgs)
        bpy.data.objects.remove(bake_obj, do_unlink=True)
        stats = analyze(name, arm, mesh)
        stats['scale_factor_from_source'] = k
        if fins:
            stats['fins'] = fins
        me = mesh.data
        me.calc_loop_triangles()
        stats['triangles'] = len(me.loop_triangles)
        stats['vertices'] = len(me.vertices)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(CACHE, f'dino_{name}.blend'))
        stats['glb'] = export_glb(name, arm, mesh)
        stats['glb_bytes'] = os.path.getsize(stats['glb'])
        with open(os.path.join(CACHE, f'dino_{name}_stats.json'), 'w') as fh:
            json.dump(stats, fh, indent=1)
        log(name, 'dims', json.dumps({k: round(v, 3) for k, v in stats['dims'].items()}))


if __name__ == '__main__':
    main()
