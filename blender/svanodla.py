"""Dinostaden: the swan lizard (svanödlan), a huge and kind plesiosaur that comes up beside
Djurgårdsfärjan and is fed cake (web/src/minigames/svanodla.js, docs/skargarden.md).

Run:  blender -b -P blender/svanodla.py            (from the repo's root; web/scripts/slot.sh round it)
Out:  web/public/assets/svanodla.glb, and blender/cache/svanodla_preview.png

No CC0 plesiosaur was found at Quaternius, Poly Pizza or Kenney (2026-12-01: Poly Pizza has one
"Plesiomonster" that is not CC0), so she is built here from nothing, in the manner of the game's
dinosaurs (blender/dinos.py: a smooth body, soft skin colours, dark wet eyes): a lofted body with
a long neck, a head whose lower jaw is its own piece (so the mouth opens on a gap), four flippers
and a tail. The colours are vertex colours (a teal back, a cream belly, speckles); no textures.

The skeleton is straight along the body (the game poses it: the neck's swan curve, the head that
follows the cake, the flippers' strokes, are all done in the minigame's code):
  root > body > neck_0 .. neck_7 > head > jaw
              > tail_0 .. tail_2
              > flip_fl, flip_fr, flip_bl, flip_br
The model faces +Z in the game (as the animals and dinosaurs do), y up, the waterline at y = 0.
"""
import bpy, bmesh, math, os, random
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'web', 'public', 'assets', 'svanodla.glb')
CACHE = os.path.join(HERE, 'cache')
os.makedirs(CACHE, exist_ok=True)

# ------------------------------------------------------------------ her measures (metres)
NECK0, NECK1, NECK_N = 2.6, 8.6, 8          # the neck along z, and its bones
HEAD1 = 9.95                                # the snout
TAIL0, TAIL1, TAIL_N = -3.0, -6.6, 3
BODY_Y = -0.55                              # the body's middle under the waterline
SEG = 20                                    # vertices round a ring
JAW_Y = -0.02                               # the mouth's line in the head (relative to the head's middle)

BACK = (0.105, 0.32, 0.34)                  # teal
BACK2 = (0.07, 0.22, 0.27)
BELLY = (0.87, 0.80, 0.62)                  # cream
SPECK = (0.36, 0.62, 0.58)
MOUTH = (0.78, 0.36, 0.40)
EYE = (0.01, 0.01, 0.012)


def to_blender(x, y, z):
    """game frame (x right, y up, z forward) -> Blender (x right, y back, z up)"""
    return Vector((x, -z, y))


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


# the body's half width, half height and middle height along z, from the tail's tip to the snout
def body_section(t):
    bulge = math.sin(math.pi * (0.08 + 0.84 * t)) ** 0.75
    return lerp(0.72, 0.6, t) + 0.95 * bulge, lerp(0.68, 0.58, t) + 0.6 * bulge, BODY_Y + 0.05 * bulge


def section(z):
    if z <= TAIL0:                                            # the tail: from the body's end to a point
        t = (z - TAIL1) / (TAIL0 - TAIL1)
        rx0, ry0, cy0 = body_section(0.0)
        k = smooth(t) ** 1.25
        return lerp(0.05, rx0, k) * lerp(0.8, 1.0, k), lerp(0.06, ry0, k), lerp(-0.25, cy0, smooth(t))
    if z <= NECK0:                                            # the body: widest a little behind the middle
        return body_section((z - TAIL0) / (NECK0 - TAIL0))
    if z <= NECK1:                                            # the neck: out of the shoulders, slim, thinner towards the head
        t = (z - NECK0) / (NECK1 - NECK0)
        rx0, ry0, cy0 = body_section(1.0)
        k = 1 - (1 - min(1.0, t * 2.6)) ** 2.2                # the shoulders run out over the first 40 %
        r = lerp(0.46, 0.25, smooth(t))
        return lerp(rx0, r, k), lerp(ry0, r * 1.05, k), lerp(cy0, 0.0, smooth(min(1, t * 2.2)))
    t = (z - NECK1) / (HEAD1 - NECK1)                         # the head: a soft wedge
    rx = lerp(0.25, 0.37, smooth(min(1, t * 2.8))) * (1 - 0.72 * smooth(max(0, (t - 0.38) / 0.62)))
    ry = lerp(0.26, 0.30, smooth(min(1, t * 2.8))) * (1 - 0.66 * smooth(max(0, (t - 0.3) / 0.7)))
    return rx, ry, 0.0


def build_mesh():
    bm = bmesh.new()
    col = bm.loops.layers.color.new('Col')
    wl = {}                                                   # vert -> {bone: weight}
    rnd = random.Random(7)

    def ring_weights(z):
        """the bones a ring at z follows: one bone, or two blended round a joint"""
        w = {}
        if z >= NECK1:
            w['head'] = 1.0
        elif z >= NECK0 - 0.25:
            L = (NECK1 - NECK0) / NECK_N
            u = (z - NECK0) / L
            i = int(math.floor(u))
            f = u - i
            if i < 0:
                k = smooth((z - (NECK0 - 0.25)) / 0.5)
                w['body'] = 1 - k
                w['neck_0'] = k
            else:
                i = min(NECK_N - 1, i)
                # blended over the 40 % of the bone round each joint
                if f < 0.2 and i > 0:
                    k = 0.5 + f / 0.4
                    w['neck_%d' % (i - 1)] = 1 - k
                    w['neck_%d' % i] = k
                elif f < 0.2 and i == 0:
                    k = 0.5 + f / 0.4
                    w['body'] = 1 - k
                    w['neck_0'] = k
                elif f > 0.8:
                    k = (f - 0.8) / 0.4
                    nxt = 'neck_%d' % (i + 1) if i + 1 < NECK_N else 'head'
                    w['neck_%d' % i] = 1 - k
                    w[nxt] = k
                else:
                    w['neck_%d' % i] = 1.0
        elif z >= TAIL0 + 0.3:
            w['body'] = 1.0
        else:
            L = (TAIL0 - TAIL1) / TAIL_N
            u = (TAIL0 - z) / L
            i = int(math.floor(u))
            f = u - i
            if i < 0:
                k = smooth((TAIL0 + 0.3 - z) / 0.6)
                w['body'] = 1 - k
                w['tail_0'] = k
            else:
                i = min(TAIL_N - 1, i)
                if f < 0.25:
                    k = 0.5 + f / 0.5
                    w['tail_%d' % (i - 1) if i > 0 else 'body'] = 1 - k
                    w['tail_%d' % i] = k
                else:
                    w['tail_%d' % i] = 1.0
        return w

    # ---- the body's loft, from the tail's tip to the snout
    zs = []
    z = TAIL1
    while z < HEAD1 - 1e-6:
        zs.append(z)
        z += 0.2 if z < NECK0 - 0.1 or z > NECK1 - 0.3 else 0.25
        if z > NECK1 - 0.3:
            z = min(z, zs[-1] + 0.11)
    zs.append(HEAD1)
    rings = []
    for z in zs:
        rx, ry, cy = section(z)
        head = z > NECK1 + 0.1
        ring = []
        for k in range(SEG):
            a = 2 * math.pi * k / SEG
            x, y = math.sin(a) * rx, math.cos(a) * ry
            if y < 0 and z <= NECK0 and z >= TAIL0:
                y *= 0.82                                     # a flatter belly
            if head and y < JAW_Y * 1.0:
                y = JAW_Y - (JAW_Y - y) * 0.12                 # the upper head only: its underside is the palate
            v = bm.verts.new(to_blender(x, cy + y, z))
            wl[v] = ring_weights(z)
            v.index = len(wl)
            ring.append((v, a, y, z, head and math.cos(a) < 0))
        rings.append(ring)
    bm.verts.ensure_lookup_table()

    def colour(a, y, z, palate=False):
        if palate:
            return MOUTH
        up = math.cos(a)                                      # 1 on the back, -1 under the belly
        k = smooth((up + 0.42) / 0.5)                         # cream below, teal above
        stripe = 0.5 + 0.5 * math.sin(z * 2.3) * math.sin(z * 0.9 + 1.0)
        back = tuple(lerp(BACK2[i], BACK[i], stripe * 0.8 + 0.2) for i in range(3))
        if up > 0.1 and rnd.random() < 0.08:
            back = tuple(lerp(back[i], SPECK[i], 0.5) for i in range(3))
        if z > NECK1:                                         # a lighter face
            back = tuple(lerp(back[i], SPECK[i], 0.25) for i in range(3))
        return tuple(lerp(BELLY[i], back[i], k) for i in range(3))

    def quad(vs, cols):
        try:
            f = bm.faces.new(vs)
        except ValueError:
            return
        f.smooth = True
        for lp, c in zip(f.loops, cols):
            lp[col] = (c[0], c[1], c[2], 1.0)

    vcol = {}
    for ring in rings:
        for v, a, y, z, pal in ring:
            vcol[v] = colour(a, y, z, pal)
    for i in range(len(rings) - 1):
        A, B = rings[i], rings[i + 1]
        for k in range(SEG):
            k2 = (k + 1) % SEG
            vs = [A[k][0], A[k2][0], B[k2][0], B[k][0]]
            quad(vs, [vcol[v] for v in vs])
    # the two ends closed
    for ring, flip in ((rings[0], True), (rings[-1], False)):
        vs = [r[0] for r in ring]
        if flip:
            vs = vs[::-1]
        quad(vs, [vcol[v] for v in vs])

    # ---- the lower jaw: its own closed piece under the head, flat on top (the tongue's pink)
    jz0, jz1 = NECK1 + 0.18, HEAD1 - 0.06
    jrings = []
    n = 9
    for i in range(n + 1):
        t = i / n
        z = lerp(jz0, jz1, t)
        rx, ry, cy = section(z)
        rx *= 0.9
        depth = lerp(0.17, 0.05, smooth(t))
        ring = []
        for k in range(SEG // 2 + 1):                          # the lower half, side to side
            a = math.pi / 2 + math.pi * k / (SEG // 2)
            x, y = math.sin(a) * rx, min(0.0, math.cos(a)) * depth / 1.0
            v = bm.verts.new(to_blender(x, JAW_Y - 0.035 + y, z))
            wl[v] = {'jaw': 1.0}
            ring.append(v)
        jrings.append(ring)
    jawc = tuple(lerp(BELLY[i], BACK[i], 0.18) for i in range(3))
    for i in range(n):
        A, B = jrings[i], jrings[i + 1]
        for k in range(SEG // 2):
            quad([A[k], A[k + 1], B[k + 1], B[k]], [jawc] * 4)       # the chin
        quad([B[0], B[-1], A[-1], A[0]], [MOUTH] * 4)                # the top: the tongue
    quad(jrings[0][::-1], [jawc] * (SEG // 2 + 1))
    quad(jrings[-1], [jawc] * (SEG // 2 + 1))

    # ---- the eyes: dark and large (she is kind), a little out of the head's sides
    for sx in (1, -1):
        c = Vector((sx * 0.29, 0.1, NECK1 + 0.5))
        r = 0.085
        prev = None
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

    # ---- the flippers: flat teardrops from the body's sides, down and back
    flips = {}
    for name, sx, z0, L in (('flip_fl', 1, 1.5, 2.9), ('flip_fr', -1, 1.5, 2.9), ('flip_bl', 1, -1.7, 2.4), ('flip_br', -1, -1.7, 2.4)):
        rx, ry, cy = section(z0)
        root = Vector((sx * rx * 0.72, cy - ry * 0.45, z0))
        d = Vector((sx * 0.80, -0.36, -0.48)).normalized()          # out, down, back
        side = Vector((0, 0.25, 1)).cross(d).normalized()           # the blade's width
        side = d.cross(Vector((sx * 0.3, 1, 0))).normalized()
        up = d.cross(side).normalized()
        flips[name] = (root, root + d * L)
        N, Mr = 10, 9
        grid = []
        for j in range(Mr + 1):
            t = j / Mr
            w = 0.62 * math.sin(math.pi * min(1.0, 0.12 + 0.88 * t) ** 0.8) * (1 - 0.25 * t) + 0.04
            th = 0.17 * (1 - 0.7 * t)
            row = []
            for k in range(N):
                a = 2 * math.pi * k / N
                p = root + d * (L * t) + side * (math.cos(a) * w + 0.25 * w * t) + up * (math.sin(a) * th)
                v = bm.verts.new(to_blender(p.x, p.y, p.z))
                wb = smooth(t / 0.2)
                wl[v] = {name: wb, 'body': 1 - wb} if wb < 1 else {name: 1.0}
                row.append((v, math.sin(a)))
            grid.append(row)
        for j in range(Mr):
            for k in range(N):
                k2 = (k + 1) % N
                vs = [grid[j][k], grid[j][k2], grid[j + 1][k2], grid[j + 1][k]]
                cs = [tuple(lerp(BELLY[i], lerp(BACK[i], BACK2[i], j / Mr), smooth((s * (1 if up.y > 0 else -1) + 0.75) / 1.1)) for i in range(3)) for (_, s) in vs]
                order = [q[0] for q in vs] if sx > 0 else [q[0] for q in vs][::-1]
                quad(order, cs if sx > 0 else cs[::-1])
        quad([q[0] for q in grid[-1]] if sx > 0 else [q[0] for q in grid[-1]][::-1], [BACK2] * N)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('Svanodla')
    bm.verts.ensure_lookup_table()
    order = list(bm.verts)
    weights = [wl[v] for v in order]
    bm.to_mesh(me)
    bm.free()
    return me, weights, flips


def build_armature(flips):
    arm = bpy.data.armatures.new('SvanodlaRig')
    ob = bpy.data.objects.new('SvanodlaRig', arm)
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

    bone('root', (0, BODY_Y, -1.0), (0, BODY_Y, -0.5))
    bone('body', (0, BODY_Y, -0.5), (0, BODY_Y, NECK0), 'root')
    L = (NECK1 - NECK0) / NECK_N
    prev = 'body'
    for i in range(NECK_N):
        z0, z1 = NECK0 + i * L, NECK0 + (i + 1) * L
        bone('neck_%d' % i, (0, section(z0)[2], z0), (0, section(z1)[2], z1), prev, i > 0)
        prev = 'neck_%d' % i
    bone('head', (0, 0, NECK1), (0, 0, HEAD1), prev, True)
    bone('jaw', (0, JAW_Y - 0.03, NECK1 + 0.18), (0, JAW_Y - 0.03, HEAD1 - 0.06), 'head')
    Lt = (TAIL0 - TAIL1) / TAIL_N
    prev = 'body'
    for i in range(TAIL_N):
        z0, z1 = TAIL0 - i * Lt, TAIL0 - (i + 1) * Lt
        bone('tail_%d' % i, (0, section(z0)[2], z0), (0, section(z1)[2], z1), prev, i > 0)
        prev = 'tail_%d' % i
    for name, (a, b) in flips.items():
        bone(name, tuple(a), tuple(b), 'body')
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me, weights, flips = build_mesh()
    ob = bpy.data.objects.new('Svanodla', me)
    bpy.context.scene.collection.objects.link(ob)
    # wet skin: the vertex colours, a low roughness
    mat = bpy.data.materials.new('SvanodlaSkin')
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    vc = nt.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Col'
    nt.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.38
    bsdf.inputs['Metallic'].default_value = 0.0
    me.materials.append(mat)
    if 'Col' in me.color_attributes:
        me.color_attributes.active_color = me.color_attributes['Col']
        me.color_attributes.render_color_index = list(me.color_attributes.keys()).index('Col')
    # the skeleton and the skin's weights
    rig = build_armature(flips)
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
    print('[svanodla] vertices', len(me.vertices), 'triangles', n_tris, 'bones', len(rig.data.bones))

    # ---- a preview: her straight rest pose from the side and from the front quarter
    try:
        sc = bpy.context.scene
        sc.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE'
        sc.render.resolution_x, sc.render.resolution_y = 1400, 700
        world = bpy.data.worlds.new('W')
        world.use_nodes = True
        world.node_tree.nodes['Background'].inputs[0].default_value = (0.62, 0.74, 0.85, 1)
        world.node_tree.nodes['Background'].inputs[1].default_value = 1.2
        sc.world = world
        sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
        sun.data.energy = 3.0
        sun.rotation_euler = (math.radians(50), 0, math.radians(35))
        sc.collection.objects.link(sun)
        cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
        cam.data.lens = 50
        sc.collection.objects.link(cam)
        sc.camera = cam
        for tag, loc, tgt in (('', (20, -1.5, 7.0), (0, -1.5, -0.4)), ('_huvud', (2.6, -11.6, 1.3), (0, -9.2, 0.0))):
            cam.location = loc
            cam.rotation_euler = (Vector(tgt) - cam.location).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = os.path.join(CACHE, 'svanodla_preview%s.png' % tag)
            bpy.ops.render.render(write_still=True)
            print('[svanodla] preview', sc.render.filepath)
        for o in (sun, cam):
            bpy.data.objects.remove(o)
    except Exception as e:  # the preview is only for looking at
        print('[svanodla] no preview:', e)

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
    print('[svanodla] wrote', OUT, os.path.getsize(OUT), 'bytes')


main()
