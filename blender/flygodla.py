"""Dinostaden: the pterosaur (flygödlan) that flies past Djurgårdsfärjan out on the water
(web/src/flygodla.js, docs/skargarden.md). Peaceful, only to look at.

Run:  blender -b -P blender/flygodla.py            (from the repo's root; web/scripts/slot.sh round it)
Out:  web/public/assets/flygodla.glb, and blender/cache/flygodla_preview*.png

No CC0 pterosaur was found at Quaternius or Poly Pizza (2026-12-06: Quaternius' dinosaur pack has
none, Poly Pizza's "Pterablocktyls" is a block figure), so it is built here from nothing, as the swan
lizard is (blender/svanodla.py): a small lofted body, a long neck, a head with a long beak and a
crest (a Pteranodon's), two wings whose membrane is one thin closed sheet from the shoulder to the
wing tip, short legs trailing behind. The colours are vertex colours; no textures.

The skeleton is straight and flat (the game poses it: the wing beat, the glide, the neck's bend,
the wings folded and the legs under it when one sits on the ferry's rail):
  root > body > neck > head > jaw
              > wing_l0 > wing_l1 > wing_l2      (shoulder to elbow, elbow to wrist, wrist to tip)
              > wing_r0 > wing_r1 > wing_r2
              > mem_l, mem_r                     (the membrane's inner trailing part: follows the arm's beat in
                                                  the air, and is drawn in to the flank when the wing is folded)
              > leg_l0 > leg_l1 > foot_l         (hip to knee, knee to ankle, the toes)
              > leg_r0 > leg_r1 > foot_r
The model faces +Z in the game, y up, the wings along x; the origin is the body's middle.
"""
import bpy, bmesh, math, os, random
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'web', 'public', 'assets', 'flygodla.glb')
CACHE = os.path.join(HERE, 'cache')
os.makedirs(CACHE, exist_ok=True)

# ------------------------------------------------------------------ its measures (metres)
SEG = 10                                    # vertices round a ring of the body
TAIL1, HIP, NECK0, NECK1, SKULL1, BEAK1 = -1.0, -0.5, 0.5, 1.15, 1.5, 2.55
WING_Y = 0.07                               # the wings' plane over the body's middle
SHOULDER, ELBOW, WRIST, TIP = (0.18, 0.25), (0.95, 0.44), (1.75, 0.62), (3.3, -0.33)   # (x, z) of the leading edge's joints
TRAIL = [(0.0, -0.80), (0.5, -0.86), (1.1, -0.80), (1.8, -0.62), (2.5, -0.44), (3.0, -0.36), (3.3, -0.33)]   # the trailing edge (x, z)
SPAN_N, CHORD_N = 16, 4                     # stations along a wing, and across it (each side of the sheet)

HIPJ, KNEE, ANKLE, TOE_Z = (0.11, -0.06, HIP + 0.1), (0.15, -0.045, -0.80), (0.19, -0.03, -1.17), -1.40   # a leg, held back (x, y, z)

BACK = (0.36, 0.20, 0.11)                   # rust brown
BACK2 = (0.25, 0.14, 0.09)
BELLY = (0.86, 0.78, 0.60)                  # cream
MEMBRANE = (0.72, 0.52, 0.33)               # sand, the light comes through it
MEMBRANE2 = (0.50, 0.31, 0.19)
ARM = (0.30, 0.17, 0.10)
BEAK = (0.88, 0.70, 0.30)
BEAK_TIP = (0.55, 0.30, 0.12)
CREST = (0.80, 0.30, 0.14)
MOUTH = (0.72, 0.34, 0.36)
EYE = (0.01, 0.01, 0.012)


def to_blender(x, y, z):
    """game frame (x right, y up, z forward) -> Blender (x right, y back, z up)"""
    return Vector((x, -z, y))


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def mix(a, b, t):
    return tuple(lerp(a[i], b[i], t) for i in range(3))


def piecewise(pts, x):
    """a polyline (x, v) read at x"""
    if x <= pts[0][0]:
        return pts[0][1]
    for (x0, v0), (x1, v1) in zip(pts, pts[1:]):
        if x <= x1:
            return lerp(v0, v1, (x - x0) / (x1 - x0))
    return pts[-1][1]


# the body's half width, half height and middle height along z, from the tail's tip to the beak's
def section(z):
    if z <= HIP:                                              # the short tail, to a point
        t = smooth((z - TAIL1) / (HIP - TAIL1))
        return lerp(0.015, 0.15, t), lerp(0.015, 0.14, t), lerp(0.02, 0.0, t)
    if z <= NECK0:                                            # the body: a deep chest between the wings
        t = (z - HIP) / (NECK0 - HIP)
        bulge = math.sin(math.pi * (0.12 + 0.76 * t)) ** 0.8
        return 0.13 + 0.13 * bulge, 0.12 + 0.15 * bulge, -0.03 * bulge
    if z <= NECK1:                                            # the neck
        t = (z - NECK0) / (NECK1 - NECK0)
        r0 = section(NECK0)
        r = lerp(0.105, 0.08, smooth(t))
        k = 1 - (1 - min(1.0, t * 3.0)) ** 2
        return lerp(r0[0], r, k), lerp(r0[1], r * 1.1, k), lerp(r0[2], 0.0, k)
    if z <= SKULL1:                                           # the skull
        t = (z - NECK1) / (SKULL1 - NECK1)
        b = math.sin(math.pi * min(1.0, 0.15 + 0.85 * t))
        return 0.08 + 0.05 * b, 0.09 + 0.055 * b, 0.0
    t = (z - SKULL1) / (BEAK1 - SKULL1)                       # the beak: long and straight, to a point
    r0 = section(SKULL1)
    return lerp(r0[0], 0.012, t ** 0.75), lerp(r0[1], 0.014, t ** 0.85), lerp(0.0, -0.01, t)


def ring_weights(z):
    w = {}
    if z >= NECK1 + 0.06:
        w['head'] = 1.0
    elif z >= NECK1 - 0.06:
        k = smooth((z - (NECK1 - 0.06)) / 0.12)
        w['neck'], w['head'] = 1 - k, k
    elif z >= NECK0 + 0.08:
        w['neck'] = 1.0
    elif z >= NECK0 - 0.08:
        k = smooth((z - (NECK0 - 0.08)) / 0.16)
        w['body'], w['neck'] = 1 - k, k
    else:
        w['body'] = 1.0
    return w


def build_mesh():
    bm = bmesh.new()
    col = bm.loops.layers.color.new('Col')
    wl = {}
    rnd = random.Random(11)

    def vert(p, w):
        v = bm.verts.new(to_blender(p[0], p[1], p[2]))
        wl[v] = w
        return v

    def face(vs, cols):
        try:
            f = bm.faces.new(vs)
        except ValueError:
            return
        f.smooth = True
        for lp, c in zip(f.loops, cols):
            lp[col] = (c[0], c[1], c[2], 1.0)

    def loft(rings, close=(True, True)):
        """rings: lists of (vert, colour), all as long; quads between them, the ends closed"""
        for A, B in zip(rings, rings[1:]):
            n = len(A)
            for k in range(n):
                k2 = (k + 1) % n
                q = [A[k], A[k2], B[k2], B[k]]
                face([x[0] for x in q], [x[1] for x in q])
        if close[0]:
            face([x[0] for x in rings[0]][::-1], [x[1] for x in rings[0]][::-1])
        if close[1]:
            face([x[0] for x in rings[-1]], [x[1] for x in rings[-1]])

    # ---- the body, the neck and the upper head: one loft from the tail's tip to the beak's
    zs = [TAIL1, -0.8, -0.62, HIP, -0.32, -0.12, 0.08, 0.26, 0.4, NECK0, 0.62, 0.8, 0.98, NECK1 - 0.06, NECK1 + 0.06,
          1.25, 1.36, SKULL1, 1.66, 1.9, 2.2, 2.42, BEAK1]
    rings = []
    for z in zs:
        rx, ry, cy = section(z)
        head = z > NECK1 + 0.08
        ring = []
        for k in range(SEG):
            a = 2 * math.pi * k / SEG
            x, y = math.sin(a) * rx, math.cos(a) * ry
            pal = False
            if head and y < -0.012:
                y = -0.012 - (-0.012 - y) * 0.1                # the upper head only: its underside is the palate
                pal = True
            up = math.cos(a)
            if z > SKULL1 - 0.02:                              # the beak, darker at its tip
                c = MOUTH if pal else mix(BEAK, BEAK_TIP, smooth((z - 2.0) / (BEAK1 - 2.0)))
            elif pal:
                c = MOUTH
            else:
                k2 = smooth((up + 0.35) / 0.55)
                back = mix(BACK2, BACK, 0.5 + 0.5 * math.sin(z * 9.0))
                if up > 0.2 and rnd.random() < 0.1:
                    back = mix(back, BELLY, 0.25)
                c = mix(BELLY, back, k2)
            ring.append((vert((x, cy + y, z), ring_weights(z)), c))
        rings.append(ring)
    loft(rings)

    # ---- the lower beak: its own closed piece under the head, flat on top
    jz0, jz1 = NECK1 + 0.16, BEAK1 - 0.05
    jr = []
    n = 7
    for i in range(n + 1):
        t = i / n
        z = lerp(jz0, jz1, t)
        rx = section(z)[0] * 0.9
        depth = lerp(0.085, 0.012, t ** 0.8)
        ring = []
        for k in range(SEG // 2 + 1):
            a = math.pi / 2 + math.pi * k / (SEG // 2)
            x, y = math.sin(a) * rx, min(0.0, math.cos(a)) * depth
            c = mix(BEAK, BEAK_TIP, smooth((z - 2.0) / (BEAK1 - 2.0))) if z > SKULL1 - 0.1 else mix(BELLY, BACK, 0.15)
            ring.append((vert((x, -0.03 + y, z), {'jaw': 1.0}), c))
        jr.append(ring)
    for A, B in zip(jr, jr[1:]):
        for k in range(SEG // 2):
            q = [A[k], A[k + 1], B[k + 1], B[k]]
            face([x[0] for x in q], [x[1] for x in q])
        face([B[0][0], B[-1][0], A[-1][0], A[0][0]], [MOUTH] * 4)
    face([x[0] for x in jr[0]][::-1], [x[1] for x in jr[0]][::-1])
    face([x[0] for x in jr[-1]], [x[1] for x in jr[-1]])

    # ---- the crest: a thin blade from the skull's top, back and up
    c0, c1, tip = (0.0, 0.13, SKULL1 - 0.04), (0.0, 0.10, NECK1 + 0.02), (0.0, 0.42, NECK1 - 0.62)
    cr = []
    for t in (0.0, 0.25, 0.5, 0.75, 1.0):
        front = [lerp(c0[i], tip[i], t) for i in range(3)]
        back = [lerp(c1[i], tip[i], t) for i in range(3)]
        front[1] += 0.05 * math.sin(math.pi * t)
        th = 0.028 * (1 - t) + 0.004
        c = mix(CREST, BACK, 0.25 * (1 - t))
        cr.append([(vert((th, front[1], front[2]), {'head': 1.0}), c), (vert((th * 0.6, back[1], back[2]), {'head': 1.0}), c),
                   (vert((-th * 0.6, back[1], back[2]), {'head': 1.0}), c), (vert((-th, front[1], front[2]), {'head': 1.0}), c)])
    loft(cr)

    # ---- the eyes
    for sx in (1, -1):
        c = Vector((sx * 0.105, 0.045, NECK1 + 0.2))
        r, N, Mr = 0.032, 7, 4
        grid = []
        for j in range(Mr + 1):
            th = math.pi * j / Mr
            grid.append([vert(tuple(c + Vector((math.sin(th) * math.cos(2 * math.pi * k / N), math.cos(th), math.sin(th) * math.sin(2 * math.pi * k / N))) * r), {'head': 1.0}) for k in range(N)])
        for j in range(Mr):
            for k in range(N):
                k2 = (k + 1) % N
                face([grid[j][k], grid[j + 1][k], grid[j + 1][k2], grid[j][k2]], [EYE] * 4)

    # ---- the wings: a thin closed sheet from the body's side to the tip, thick at the arm in its leading edge
    lead = [SHOULDER, ELBOW, WRIST, TIP]
    for side, sx in (('l', 1), ('r', -1)):
        stations = []
        for j in range(SPAN_N + 1):
            u = j / SPAN_N
            x = lerp(0.10, TIP[0], u ** 0.9)
            zl = piecewise([(0.0, 0.18)] + lead, x)
            zt = piecewise(TRAIL, x)
            if j == SPAN_N:
                zt = zl - 0.02
            chord = zl - zt
            t0 = lerp(0.05, 0.016, smooth(x / TIP[0]))       # the arm's half thickness
            # which bones this station follows
            w = {}
            b0, b1, b2 = 'wing_%s0' % side, 'wing_%s1' % side, 'wing_%s2' % side
            if x < 0.34:
                k = smooth((x - 0.12) / 0.22)
                w = {'body': 1 - k, b0: k}
            elif x < ELBOW[0] - 0.14:
                w = {b0: 1.0}
            elif x < ELBOW[0] + 0.14:
                k = smooth((x - (ELBOW[0] - 0.14)) / 0.28)
                w = {b0: 1 - k, b1: k}
            elif x < WRIST[0] - 0.14:
                w = {b1: 1.0}
            elif x < WRIST[0] + 0.14:
                k = smooth((x - (WRIST[0] - 0.14)) / 0.28)
                w = {b1: 1 - k, b2: k}
            else:
                w = {b2: 1.0}
            w = {k: v for k, v in w.items() if v > 0}
            mem_x = 1 - smooth((x - 1.15) / 0.7)             # the membrane inside the wrist hangs between the arm and the flank
            ring = []
            for top in (True, False):
                ks = range(CHORD_N + 1) if top else range(CHORD_N - 1, 0, -1)
                for k in ks:
                    c = k / CHORD_N
                    mk = smooth((c - 0.12) / 0.6) * mem_x
                    wv = {kk: vv * (1 - mk) for kk, vv in w.items()}
                    if mk > 0:
                        wv['mem_%s' % side] = mk
                    th = t0 * (1 - c) ** 1.6 + 0.004 * (1 - c)
                    y = WING_Y + (th if top else -th) + 0.03 * chord * math.sin(math.pi * c)   # a little camber
                    z = zl - chord * c
                    arm_k = smooth(1 - c / 0.3)                 # the arm and the finger: dark along the leading edge
                    streak = 0.5 + 0.5 * math.sin(x * 7.0 + c * 2.0)
                    mem = mix(MEMBRANE, MEMBRANE2, 0.25 * streak + 0.45 * smooth((c - 0.7) / 0.3))
                    if not top:
                        mem = mix(mem, BELLY, 0.35)
                    ring.append((vert((sx * x, y, z), wv), mix(mem, ARM, arm_k)))
            stations.append(ring)
        if sx < 0:
            stations = [r[::-1] for r in stations]
        loft(stations)

    # ---- the legs: thin, held back along the tail, with a knee and an ankle; three toes
    TOE = mix(BEAK_TIP, BACK2, 0.5)
    for side, sx in (('l', 1), ('r', -1)):
        l0, l1, ft = 'leg_%s0' % side, 'leg_%s1' % side, 'foot_%s' % side
        lr = []
        for P, t, r, w in (
                (HIPJ, 0.0, 0.06, {'body': 1.0}),
                (HIPJ, 0.3, 0.055, {l0: 1.0}),
                (HIPJ, 0.75, 0.04, {l0: 1.0}),
                (KNEE, 0.0, 0.036, {l0: 0.5, l1: 0.5}),
                (KNEE, 0.5, 0.026, {l1: 1.0}),
                (ANKLE, 0.0, 0.03, {l1: 0.6, ft: 0.4})):
            Q = KNEE if P is HIPJ else ANKLE
            p = (sx * lerp(P[0], Q[0], t), lerp(P[1], Q[1], t), lerp(P[2], Q[2], t))
            lr.append([(vert((p[0] + math.cos(2 * math.pi * k / 5) * r, p[1] + math.sin(2 * math.pi * k / 5) * r, p[2]), w), mix(BACK, BELLY, 0.2)) for k in range(5)])
        if sx < 0:
            lr = [r[::-1] for r in lr]
        loft(lr)
        # the toes: three thin wedges from the ankle, fanned
        ax, ay, az = sx * ANKLE[0], ANKLE[1], ANKLE[2]
        for f, ln in ((-1, 0.85), (0, 1.0), (1, 0.85)):
            tip = vert((ax + f * 0.085, ay - 0.012, az + (TOE_Z - az) * ln), {ft: 1.0})
            a = vert((ax + f * 0.03 - 0.026, ay - 0.022, az + 0.01), {ft: 1.0})
            b = vert((ax + f * 0.03 + 0.026, ay - 0.022, az + 0.01), {ft: 1.0})
            c = vert((ax + f * 0.03, ay + 0.03, az + 0.01), {ft: 1.0})
            for tri in ((a, b, tip), (b, c, tip), (c, a, tip), (a, c, b)):
                face(list(tri), [TOE] * 3)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('Flygodla')
    bm.verts.ensure_lookup_table()
    weights = [wl[v] for v in bm.verts]
    bm.to_mesh(me)
    bm.free()
    return me, weights


def build_armature():
    arm = bpy.data.armatures.new('FlygodlaRig')
    ob = bpy.data.objects.new('FlygodlaRig', arm)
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

    bone('root', (0, 0, -0.6), (0, 0, -0.4))
    bone('body', (0, 0, -0.4), (0, 0, NECK0), 'root')
    bone('neck', (0, 0, NECK0), (0, 0, NECK1), 'body', True)
    bone('head', (0, 0, NECK1), (0, 0, BEAK1), 'neck', True)
    bone('jaw', (0, -0.03, NECK1 + 0.16), (0, -0.03, BEAK1 - 0.05), 'head')
    for side, sx in (('l', 1), ('r', -1)):
        pts = [(sx * p[0], WING_Y, p[1]) for p in (SHOULDER, ELBOW, WRIST, TIP)]
        bone('wing_%s0' % side, pts[0], pts[1], 'body')
        bone('wing_%s1' % side, pts[1], pts[2], 'wing_%s0' % side, True)
        bone('wing_%s2' % side, pts[2], pts[3], 'wing_%s1' % side, True)
        bone('mem_%s' % side, pts[0], (sx * 1.0, WING_Y, SHOULDER[1]), 'body')      # straight out: its length is the span it is drawn in along
        bone('leg_%s0' % side, (sx * HIPJ[0], HIPJ[1], HIPJ[2]), (sx * KNEE[0], KNEE[1], KNEE[2]), 'body')
        bone('leg_%s1' % side, (sx * KNEE[0], KNEE[1], KNEE[2]), (sx * ANKLE[0], ANKLE[1], ANKLE[2]), 'leg_%s0' % side, True)
        bone('foot_%s' % side, (sx * ANKLE[0], ANKLE[1], ANKLE[2]), (sx * ANKLE[0], ANKLE[1], TOE_Z), 'leg_%s1' % side, True)
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me, weights = build_mesh()
    ob = bpy.data.objects.new('Flygodla', me)
    bpy.context.scene.collection.objects.link(ob)
    mat = bpy.data.materials.new('FlygodlaSkin')
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    vc = nt.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Col'
    nt.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.7
    bsdf.inputs['Metallic'].default_value = 0.0
    me.materials.append(mat)
    if 'Col' in me.color_attributes:
        me.color_attributes.active_color = me.color_attributes['Col']
        me.color_attributes.render_color_index = list(me.color_attributes.keys()).index('Col')
    rig = build_armature()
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
    print('[flygodla] vertices', len(me.vertices), 'triangles', n_tris, 'bones', len(rig.data.bones))

    # ---- a preview of the flat rest pose: from above and from the front quarter
    try:
        sc = bpy.context.scene
        sc.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE'
        sc.render.resolution_x, sc.render.resolution_y = 1400, 800
        world = bpy.data.worlds.new('W')
        world.use_nodes = True
        world.node_tree.nodes['Background'].inputs[0].default_value = (0.62, 0.74, 0.85, 1)
        world.node_tree.nodes['Background'].inputs[1].default_value = 1.2
        sc.world = world
        sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
        sun.data.energy = 3.0
        sun.rotation_euler = (math.radians(40), 0, math.radians(35))
        sc.collection.objects.link(sun)
        cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
        cam.data.lens = 50
        sc.collection.objects.link(cam)
        sc.camera = cam
        for tag, loc, tgt in (('', (0.01, -0.4, 9.5), (0, -0.4, 0)), ('_sned', (5.5, -6.0, 2.6), (0, -0.6, 0.0)), ('_under', (3.0, -5.0, -3.0), (0, -0.5, 0.0)), ('_huvud', (1.6, -2.9, 0.5), (0, -1.6, 0.05))):
            cam.location = loc
            cam.rotation_euler = (Vector(tgt) - cam.location).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = os.path.join(CACHE, 'flygodla_preview%s.png' % tag)
            bpy.ops.render.render(write_still=True)
        for o in (sun, cam):
            bpy.data.objects.remove(o)
    except Exception as e:  # the preview is only for looking at
        print('[flygodla] no preview:', e)

    for o in bpy.context.scene.objects:
        o.select_set(o in (ob, rig))
    bpy.context.view_layer.objects.active = rig
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    kw = dict(filepath=OUT, export_format='GLB', use_selection=True, export_apply=False, export_animations=False, export_skins=True, export_yup=True)
    # the one colour attribute the material reads, as COLOR_0 (as blender/svanodla.py)
    if 'export_vertex_color' in props:
        kw['export_vertex_color'] = 'MATERIAL'
    if 'export_all_vertex_colors' in props:
        kw['export_all_vertex_colors'] = False
    if 'export_active_vertex_color_when_no_material' in props:
        kw['export_active_vertex_color_when_no_material'] = False
    bpy.ops.export_scene.gltf(**kw)
    print('[flygodla] wrote', OUT, os.path.getsize(OUT), 'bytes')


main()
