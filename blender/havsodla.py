"""Dinostaden: the sea lizard (havsödlan), the big one in the dark water at the wreck off
Kastellholmen (web/src/minigames/dyk.js, web/src/dyk/figurer.js, docs/kastellholmen.md A).

Run:  blender -b -P blender/havsodla.py            (from the repo's root; web/scripts/slot.sh round it)
Out:  web/public/assets/havsodla.glb, and blender/cache/havsodla_preview.png

A mosasaur, as long as a bus: a long wedge of a head with jaws full of teeth, a short neck, a barrel
of a body, four paddles, and a deep tail with a fluke that turns down. Built here from nothing, as
the swan lizard is (blender/svanodla.py: no CC0 sea reptile was found at Quaternius, Poly Pizza or
Kenney), in the manner of the game's dinosaurs: a smooth lofted body and vertex colours, no textures.
Dark above with pale bands, pale below: in the water it is seen as a paler shape in the dark, or as
a shadow against the surface.

The skeleton is straight along the body (the game poses it: the wave down the spine, the jaw):
  root > spine_1 > spine_0 > neck > head > jaw, eye_l, eye_r        (forward)
       > spine_2 > spine_3 > tail_0 .. tail_5                       (back)
  flip_fl, flip_fr under spine_0; flip_bl, flip_br under spine_3
The model faces +Z in the game (as the animals and dinosaurs do), y up, the spine at y = 0.
"""
import bpy, bmesh, math, os, random
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'web', 'public', 'assets', 'havsodla.glb')
CACHE = os.path.join(HERE, 'cache')
os.makedirs(CACHE, exist_ok=True)

# ------------------------------------------------------------------ its measures (metres, along z)
TIP, TAIL0 = -7.3, -1.6                     # the tail's tip, and where the tail leaves the body
BODY1 = 3.4                                 # the shoulders' front
HEAD0, SNOUT = 4.2, 6.2
GAPE = 4.55                                 # the corner of the mouth
JAW_Y = -0.06                               # the mouth's line in the head
SEG = 20                                    # vertices round a ring
# the bones along the spine, tail tip to snout: (name, from z, to z)
AXIS = [('tail_5', -7.3, -6.35), ('tail_4', -6.35, -5.4), ('tail_3', -5.4, -4.45), ('tail_2', -4.45, -3.5), ('tail_1', -3.5, -2.55), ('tail_0', -2.55, -1.6),
        ('spine_3', -1.6, -0.4), ('spine_2', -0.4, 1.0), ('spine_1', 1.0, 2.4), ('spine_0', 2.4, 3.5), ('neck', 3.5, 4.2), ('head', 4.2, 6.2)]

BACK = (0.035, 0.055, 0.065)                # slate, nearly black
BAND = (0.17, 0.24, 0.24)                   # the pale bands over the back
BELLY = (0.60, 0.64, 0.58)
MOUTH = (0.42, 0.10, 0.12)
TOOTH = (0.92, 0.90, 0.80)
EYE = (0.015, 0.012, 0.008)


def to_blender(x, y, z):
    """game frame (x right, y up, z forward) -> Blender (x right, y back, z up)"""
    return Vector((x, -z, y))


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def body_section(t):
    bulge = math.sin(math.pi * (0.1 + 0.8 * t)) ** 0.8
    return lerp(0.56, 0.52, t) + 0.48 * bulge, lerp(0.62, 0.5, t) + 0.4 * bulge


def section(z):
    """half width, half height and the middle's height at z"""
    if z <= TAIL0:                                            # the tail: thin from side to side, deep, the spine turning down into the fluke
        t = (z - TIP) / (TAIL0 - TIP)                         # 0 at the tip
        rx0, ry0 = body_section(0.0)
        rx = lerp(0.03, rx0, smooth(t) ** 1.5)
        ry = lerp(0.13, ry0, smooth(t) ** 0.8)
        drop = smooth((0.3 - t) / 0.3)
        return rx, ry + 0.16 * math.sin(math.pi * min(1.0, t / 0.34)) * (1 if t < 0.34 else 0), -0.95 * drop
    if z <= BODY1:
        rx, ry = body_section((z - TAIL0) / (BODY1 - TAIL0))
        return rx, ry, 0.0
    if z <= HEAD0:                                            # the neck: short and thick
        t = (z - BODY1) / (HEAD0 - BODY1)
        rx0, ry0 = body_section(1.0)
        return lerp(rx0, 0.5, smooth(t)), lerp(ry0, 0.4, smooth(t)), lerp(0.0, 0.04, t)
    t = (z - HEAD0) / (SNOUT - HEAD0)                         # the head: a long wedge, widest behind the eyes
    rx = lerp(0.5, 0.6, smooth(min(1, t * 4))) * (1 - 0.64 * smooth(max(0, (t - 0.2) / 0.8)) ** 0.9)
    ry = lerp(0.4, 0.47, smooth(min(1, t * 4))) * (1 - 0.56 * smooth(max(0, (t - 0.16) / 0.84)))
    # a heavy brow over the eyes
    ry += 0.05 * math.exp(-((t - 0.3) / 0.09) ** 2)
    return rx, ry, 0.04


def axis_weights(z):
    """the bones a ring at z follows: one, or two blended round a joint"""
    for i, (name, z0, z1) in enumerate(AXIS):
        if z <= z1 or i == len(AXIS) - 1:
            b = min(0.3, 0.3 * (z1 - z0))
            if z - z0 < b and i > 0:
                k = 0.5 + (z - z0) / (2 * b)
                return {AXIS[i - 1][0]: 1 - k, name: k}
            if z1 - z < b and i + 1 < len(AXIS):
                k = 0.5 + (z1 - z) / (2 * b)
                return {AXIS[i + 1][0]: 1 - k, name: k}
            return {name: 1.0}
    return {'head': 1.0}


def build_mesh():
    bm = bmesh.new()
    col = bm.loops.layers.color.new('Col')
    wl = {}
    rnd = random.Random(11)

    def quad(vs, cols):
        try:
            f = bm.faces.new(vs)
        except ValueError:
            return
        f.smooth = True
        for lp, c in zip(f.loops, cols):
            lp[col] = (c[0], c[1], c[2], 1.0)

    # ---- the body's loft, from the tail's tip to the snout
    zs = []
    z = TIP
    while z < SNOUT - 1e-6:
        zs.append(z)
        z += 0.1 if z > HEAD0 - 0.2 else 0.19
    zs.append(SNOUT)
    rings = []
    for z in zs:
        rx, ry, cy = section(z)
        head = z > HEAD0 + 0.05
        ring = []
        for k in range(SEG):
            a = 2 * math.pi * k / SEG
            x, y = math.sin(a) * rx, math.cos(a) * ry
            if y < 0 and TAIL0 <= z <= BODY1:
                y *= 0.88                                     # a flatter belly
            if head and y < JAW_Y:
                y = JAW_Y - (JAW_Y - y) * 0.1                  # the upper head only: its underside is the palate
            v = bm.verts.new(to_blender(x, cy + y, z))
            wl[v] = axis_weights(z)
            ring.append((v, a, z, head and math.cos(a) < -0.05))
        rings.append(ring)

    def colour(a, z, palate=False):
        if palate:
            return MOUTH
        up = math.cos(a)                                      # 1 on the back, -1 under the belly
        k = smooth((up + 0.55) / 0.6)                         # pale below, dark above
        band = smooth((math.sin(z * 2.9 + 0.6 * math.sin(a * 2.0)) - 0.35) / 0.4) * smooth((up + 0.2) / 0.5)
        back = tuple(lerp(BACK[i], BAND[i], band * (0.75 + 0.25 * rnd.random())) for i in range(3))
        if rnd.random() < 0.06:
            back = tuple(lerp(back[i], BAND[i], 0.5) for i in range(3))
        return tuple(lerp(BELLY[i], back[i], k) for i in range(3))

    vcol = {}
    for ring in rings:
        for v, a, z, pal in ring:
            vcol[v] = colour(a, z, pal)
    for i in range(len(rings) - 1):
        A, B = rings[i], rings[i + 1]
        for k in range(SEG):
            k2 = (k + 1) % SEG
            vs = [A[k][0], A[k2][0], B[k2][0], B[k][0]]
            quad(vs, [vcol[v] for v in vs])
    for ring, flip in ((rings[0], True), (rings[-1], False)):
        vs = [r[0] for r in ring]
        if flip:
            vs = vs[::-1]
        quad(vs, [vcol[v] for v in vs])

    # ---- the lower jaw: its own closed piece under the head, flat on top (the mouth's dark red)
    jz0, jz1 = HEAD0 + 0.12, SNOUT - 0.05
    jrings = []
    n = 12
    for i in range(n + 1):
        t = i / n
        z = lerp(jz0, jz1, t)
        rx, ry, cy = section(z)
        rx *= 0.93
        depth = lerp(0.36, 0.15, smooth(t))
        ring = []
        for k in range(SEG // 2 + 1):
            a = math.pi / 2 + math.pi * k / (SEG // 2)
            x, y = math.sin(a) * rx, min(0.0, math.cos(a)) * depth
            v = bm.verts.new(to_blender(x, cy + JAW_Y - 0.04 + y, z))
            wl[v] = {'jaw': 1.0}
            ring.append(v)
        jrings.append(ring)
    jawc = tuple(lerp(BELLY[i], BACK[i], 0.12) for i in range(3))
    for i in range(n):
        A, B = jrings[i], jrings[i + 1]
        for k in range(SEG // 2):
            quad([A[k], A[k + 1], B[k + 1], B[k]], [jawc] * 4)
        quad([B[0], B[-1], A[-1], A[0]], [MOUTH] * 4)
    quad(jrings[0][::-1], [jawc] * (SEG // 2 + 1))
    quad(jrings[-1], [jawc] * (SEG // 2 + 1))

    # ---- the teeth: cones along both jaws from the mouth's corner to the snout, the lower ones between the upper
    def tooth(base, tip, r, bone):
        vs = []
        side = Vector((1, 0, 0)) if abs((tip - base).normalized().x) < 0.9 else Vector((0, 1, 0))
        d = (tip - base).normalized()
        u = d.cross(side).normalized()
        w = d.cross(u).normalized()
        for k in range(5):
            a = 2 * math.pi * k / 5
            p = base + (u * math.cos(a) + w * math.sin(a)) * r
            v = bm.verts.new(to_blender(p.x, p.y, p.z))
            wl[v] = {bone: 1.0}
            vs.append(v)
        t = bm.verts.new(to_blender(tip.x, tip.y, tip.z))
        wl[t] = {bone: 1.0}
        for k in range(5):
            quad([vs[k], vs[(k + 1) % 5], t], [TOOTH] * 3)
    NT = 15
    for sx in (1, -1):
        for k in range(NT):
            for lower in (0, 1):
                z = lerp(GAPE + 0.08, SNOUT - 0.07, (k + 0.5 * lower) / NT)
                rx, ry, cy = section(z)
                size = lerp(0.15, 0.13, k / NT) * (0.7 + 0.6 * rnd.random())
                if lower:
                    base = Vector((sx * rx * 0.84, cy + JAW_Y - 0.05, z))
                    tooth(base, base + Vector((sx * 0.012, size, 0.02)), 0.028, 'jaw')
                else:
                    base = Vector((sx * rx * 0.93, cy + JAW_Y + 0.01, z))
                    tooth(base, base + Vector((sx * 0.012, -size, -0.02)), 0.03, 'head')

    # ---- the eyes: small and dark, well back on the head's sides (the game puts the glint in them)
    eyes = {}
    for sx, name in ((1, 'eye_l'), (-1, 'eye_r')):
        ez = HEAD0 + 0.62
        rx, ry, cy = section(ez)
        c = Vector((sx * rx * 0.84, cy + ry * 0.34, ez))
        eyes[name] = (c, c + Vector((sx * 0.12, 0.02, 0.0)))
        r = 0.06
        N, Mr = 10, 6
        grid = []
        for j in range(Mr + 1):
            th = math.pi * j / Mr
            row = []
            for k in range(N):
                ph = 2 * math.pi * k / N
                p = c + Vector((math.sin(th) * math.cos(ph), math.cos(th), math.sin(th) * math.sin(ph))) * r
                v = bm.verts.new(to_blender(p.x, p.y, p.z))
                wl[v] = {'head': 1.0}
                row.append(v)
            grid.append(row)
        for j in range(Mr):
            for k in range(N):
                k2 = (k + 1) % N
                quad([grid[j][k], grid[j + 1][k], grid[j + 1][k2], grid[j][k2]], [EYE] * 4)

    # ---- flat blades: the four paddles, and the fluke's upper lobe on the tail
    flips = {}

    def blade(name, root, d, across, L, width, thick, parent, sx=1, tip_bone=None):
        d = d.normalized()
        side = (across - d * across.dot(d)).normalized()
        up = d.cross(side).normalized()
        N, Mr = 10, 9
        grid = []
        for j in range(Mr + 1):
            t = j / Mr
            w = width * math.sin(math.pi * min(1.0, 0.14 + 0.86 * t) ** 0.8) * (1 - 0.3 * t) + 0.04
            th = thick * (1 - 0.7 * t)
            row = []
            for k in range(N):
                a = 2 * math.pi * k / N
                p = root + d * (L * t) + side * (math.cos(a) * w + 0.3 * w * t) + up * (math.sin(a) * th)
                v = bm.verts.new(to_blender(p.x, p.y, p.z))
                wb = smooth(t / 0.2)
                if tip_bone:
                    wl[v] = {parent: 1 - smooth(t), tip_bone: smooth(t)}
                else:
                    wl[v] = {name: wb, parent: 1 - wb} if wb < 1 else {name: 1.0}
                row.append((v, math.sin(a)))
            grid.append(row)
        for j in range(Mr):
            for k in range(N):
                k2 = (k + 1) % N
                vs = [grid[j][k], grid[j][k2], grid[j + 1][k2], grid[j + 1][k]]
                cs = [tuple(lerp(BELLY[i] * 0.7, lerp(BACK[i], BAND[i], 0.25 * (j % 3 == 0)), smooth((s * (1 if up.y > 0 else -1) + 0.75) / 1.1)) for i in range(3)) for (_, s) in vs]
                order = [q[0] for q in vs]
                quad(order if sx > 0 else order[::-1], cs if sx > 0 else cs[::-1])
        end = [q[0] for q in grid[-1]]
        quad(end if sx > 0 else end[::-1], [BACK] * N)
        return root, root + d * L

    for name, sx, z0, L, parent in (('flip_fl', 1, 2.7, 2.1, 'spine_0'), ('flip_fr', -1, 2.7, 2.1, 'spine_0'), ('flip_bl', 1, -1.0, 1.6, 'spine_3'), ('flip_br', -1, -1.0, 1.6, 'spine_3')):
        rx, ry, cy = section(z0)
        root = Vector((sx * rx * 0.8, cy - ry * 0.5, z0))
        flips[name] = blade(name, root, Vector((sx * 0.78, -0.42, -0.46)), Vector((sx * 0.3, 0.2, 1.0)), L, 0.5, 0.13, parent, sx)
    # the fluke's upper lobe: up and back from where the spine turns down
    zf = TIP + 0.34 * (TAIL0 - TIP) * 0.9
    rx, ry, cy = section(zf)
    blade('fluke', Vector((0, cy + ry * 0.7, zf)), Vector((0, 0.72, -0.7)), Vector((0, 0.7, 0.72)), 1.5, 0.42, 0.05, 'tail_4', 1, 'tail_5')

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('Havsodla')
    bm.verts.ensure_lookup_table()
    weights = [wl[v] for v in bm.verts]
    bm.to_mesh(me)
    bm.free()
    return me, weights, flips, eyes


def build_armature(flips, eyes):
    arm = bpy.data.armatures.new('HavsodlaRig')
    ob = bpy.data.objects.new('HavsodlaRig', arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')

    def bone(name, head, tail, parent=None, connect=False):
        b = arm.edit_bones.new(name)
        b.head = to_blender(*head)
        b.tail = to_blender(*tail)
        b.roll = 0
        if parent:
            b.parent = arm.edit_bones[parent]
            b.use_connect = connect
        return b

    spans = {n: (a, b) for n, a, b in AXIS}
    cy = lambda z: section(z)[2]
    bone('root', (0, 0, 0.6), (0, 0, 1.0))
    prev = 'root'
    for n in ('spine_1', 'spine_0', 'neck', 'head'):                    # forward
        a, b = spans[n]
        bone(n, (0, cy(a), a), (0, cy(b), b), prev, prev != 'root')
        prev = n
    bone('jaw', (0, 0.04 + JAW_Y - 0.05, HEAD0 + 0.12), (0, 0.04 + JAW_Y - 0.05, SNOUT - 0.05), 'head')
    for n, (a, b) in eyes.items():
        bone(n, tuple(a), tuple(b), 'head')
    prev = 'root'
    for n in ('spine_2', 'spine_3', 'tail_0', 'tail_1', 'tail_2', 'tail_3', 'tail_4', 'tail_5'):     # back
        b, a = spans[n]
        bone(n, (0, cy(a), a), (0, cy(b), b), prev, prev != 'root')
        prev = n
    for name, (a, b) in flips.items():
        bone(name, tuple(a), tuple(b), 'spine_0' if name[-2] == 'f' else 'spine_3')
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me, weights, flips, eyes = build_mesh()
    ob = bpy.data.objects.new('Havsodla', me)
    bpy.context.scene.collection.objects.link(ob)
    mat = bpy.data.materials.new('HavsodlaSkin')
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    vc = nt.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Col'
    nt.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.5
    bsdf.inputs['Metallic'].default_value = 0.0
    me.materials.append(mat)
    if 'Col' in me.color_attributes:
        me.color_attributes.active_color = me.color_attributes['Col']
        me.color_attributes.render_color_index = list(me.color_attributes.keys()).index('Col')
    rig = build_armature(flips, eyes)
    groups = {}
    for i, w in enumerate(weights):
        s = sum(w.values()) or 1.0
        for name, val in w.items():
            if val <= 0:
                continue
            if name not in groups:
                groups[name] = ob.vertex_groups.new(name=name)
            groups[name].add([i], val / s, 'REPLACE')
    ob.parent = rig
    mod = ob.modifiers.new('Armature', 'ARMATURE')
    mod.object = rig
    n_tris = sum(len(p.vertices) - 2 for p in me.polygons)
    print('[havsodla] vertices', len(me.vertices), 'triangles', n_tris, 'bones', len(rig.data.bones))

    # ---- a preview: the straight rest pose from the side, from above and the head
    try:
        sc = bpy.context.scene
        sc.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE'
        sc.render.resolution_x, sc.render.resolution_y = 1600, 700
        world = bpy.data.worlds.new('W')
        world.use_nodes = True
        world.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.62, 0.66, 1)
        world.node_tree.nodes['Background'].inputs[1].default_value = 1.3
        sc.world = world
        sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
        sun.data.energy = 3.0
        sun.rotation_euler = (math.radians(50), 0, math.radians(35))
        sc.collection.objects.link(sun)
        cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
        cam.data.lens = 50
        sc.collection.objects.link(cam)
        sc.camera = cam
        for tag, loc, tgt in (('', (24, 0.5, 3.0), (0, 0.5, -0.2)), ('_ovan', (0.5, 0.5, 26), (0, 0.5, 0)), ('_huvud', (3.2, -8.6, 0.9), (0, -5.0, -0.1)), ('_under', (5.0, -9.0, -3.2), (0, -3.0, 0.0))):
            cam.location = loc
            cam.rotation_euler = (Vector(tgt) - cam.location).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = os.path.join(CACHE, 'havsodla_preview%s.png' % tag)
            bpy.ops.render.render(write_still=True)
            print('[havsodla] preview', sc.render.filepath)
        for o in (sun, cam):
            bpy.data.objects.remove(o)
    except Exception as e:  # the preview is only for looking at
        print('[havsodla] no preview:', e)

    for o in bpy.context.scene.objects:
        o.select_set(o in (ob, rig))
    bpy.context.view_layer.objects.active = rig
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    kw = dict(filepath=OUT, export_format='GLB', use_selection=True, export_apply=False, export_animations=False, export_skins=True, export_yup=True)
    # the one colour attribute the material reads, as COLOR_0 (with 'ACTIVE' Blender 5.2 wrote a white COLOR_0 first)
    if 'export_vertex_color' in props:
        kw['export_vertex_color'] = 'MATERIAL'
    if 'export_all_vertex_colors' in props:
        kw['export_all_vertex_colors'] = False
    if 'export_active_vertex_color_when_no_material' in props:
        kw['export_active_vertex_color_when_no_material'] = False
    bpy.ops.export_scene.gltf(**kw)
    print('[havsodla] wrote', OUT, os.path.getsize(OUT), 'bytes')


main()
