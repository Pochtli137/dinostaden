# The story's two props (web/src/story.js, docs/berattelse.md): the
# heroine's phone and the ice cream she holds on Stortorget before the
# first roar. Kim 2026-11-22: "en riktig telefonmodell med en skärmtextur
# som ritas i spelet".
#
#   tools/slice/blender_locked.sh -b -P blender/story_props.py
#
# Out: web/public/assets/story/props.glb with two root nodes:
#   Phone     an ordinary 6.1-inch phone (71.5 x 147 x 7.8 mm, no maker's
#             name or shape of one) in a lilac silicone case: the case, the
#             black front glass, the screen (mesh PhoneScreen, material
#             Screen, uv 0..1 over the screen: story.js draws the messages
#             on a canvas and puts it there), the camera bump with two
#             lenses and a flash, the side buttons. In three: the screen
#             faces +z, the top is +y, the width is x, the origin is the
#             middle of the phone.
#   IceCream  a waffle cone with two scoops (strawberry and vanilla), 17 cm,
#             the origin where the hand holds it (a third up the cone),
#             the scoops up +y.
#
# Built in Blender's z-up with the screen to +z and the top to +y, then
# turned 90 degrees about x so that glTF's y-up export gives the axes above.

import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'web', 'public', 'assets', 'story', 'props.glb')

W, H, D = 0.0715, 0.147, 0.0078      # m
R = 0.0098                           # the case's corner radius
SEG = 10                             # segments per corner


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, color, rough=0.5, metal=0.0, emit=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*color, 1.0)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit is not None:
        b.inputs['Emission Color'].default_value = (*emit, 1.0)
        b.inputs['Emission Strength'].default_value = 1.0
    return m


def rrect(w, h, r, seg=SEG):
    """A rounded rectangle centred on 0, counter-clockwise, as (x, y)."""
    pts = []
    corners = [(w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)]
    for cx, cy, a0 in corners:
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def obj_from_bm(bm, name, mats):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def slab(pts, z0, z1, bevel=0.0, mi=0):
    """A prism over the outline pts from z0 to z1, its rims bevelled."""
    bm = bmesh.new()
    bot = [bm.verts.new((x, y, z0)) for x, y in pts]
    top = [bm.verts.new((x, y, z1)) for x, y in pts]
    n = len(pts)
    fb = bm.faces.new(list(reversed(bot)))
    ft = bm.faces.new(top)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((bot[i], bot[j], top[j], top[i]))
    if bevel > 0:
        rims = [e for e in bm.edges if (e.verts[0].co.z == e.verts[1].co.z)]
        # clamped: an offset longer than a corner's segments made spikes (a lilac triangle over the screen)
        bmesh.ops.bevel(bm, geom=rims, offset=bevel, segments=3, profile=0.5, affect='EDGES', clamp_overlap=True)
    for f in bm.faces:
        f.material_index = mi
        f.smooth = True
    return bm


def flat(pts, z, mi=0, uv_box=None):
    """One flat face over pts at height z, facing +z, with uv over uv_box (x0, y0, x1, y1)."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, z)) for x, y in pts]
    f = bm.faces.new(vs)
    f.material_index = mi
    if uv_box:
        uv = bm.loops.layers.uv.new('UVMap')
        x0, y0, x1, y1 = uv_box
        for l in f.loops:
            l[uv].uv = ((l.vert.co.x - x0) / (x1 - x0), (l.vert.co.y - y0) / (y1 - y0))
    # a fan of triangles from the middle, so the face has no long slivers
    bmesh.ops.poke(bm, faces=[f])
    if uv_box:
        uv = bm.loops.layers.uv.active
        for f2 in bm.faces:
            for l in f2.loops:
                l[uv].uv = ((l.vert.co.x - x0) / (x1 - x0), (l.vert.co.y - y0) / (y1 - y0))
    return bm


def cylinder(r, z0, z1, cx, cy, seg=28, mi=0):
    pts = [(cx + r * math.cos(2 * math.pi * i / seg), cy + r * math.sin(2 * math.pi * i / seg)) for i in range(seg)]
    return slab(pts, z0, z1, 0.0, mi)


def join(obs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    o.data.name = name
    return o


def phone():
    case = mat('PhoneCase', (0.62, 0.52, 0.78), rough=0.82)          # lilac silicone
    glass = mat('PhoneGlass', (0.012, 0.012, 0.016), rough=0.08)     # the black front round the screen
    screen = mat('Screen', (0.0, 0.0, 0.0), rough=0.1, emit=(0.0, 0.0, 0.0))
    metal = mat('PhoneMetal', (0.55, 0.56, 0.6), rough=0.3, metal=1.0)
    lens = mat('PhoneLens', (0.01, 0.012, 0.02), rough=0.05)
    flash = mat('PhoneFlash', (0.95, 0.9, 0.75), rough=0.3)
    parts = []
    # the case: the phone's body, its front face just under the glass (a case face over the glass hid the screen)
    parts.append(obj_from_bm(slab(rrect(W, H, R), -D / 2, D / 2 - 0.0028, bevel=0.0011), 'case', [case]))
    # the front glass, inside the case's lip
    gw, gh, gr = W - 0.0034, H - 0.0034, R - 0.0017
    # (a slab 2.6 mm deep, its face well clear of the case's: 0.4 mm apart they fought in the depth buffer)
    parts.append(obj_from_bm(slab(rrect(gw, gh, gr), D / 2 - 0.0026, D / 2), 'glass', [glass]))
    # the screen: 1.7 mm of black glass round it
    sw, sh, sr = gw - 0.0034, gh - 0.0034, gr - 0.0017
    scr = obj_from_bm(flat(rrect(sw, sh, sr), D / 2 + 0.0009, uv_box=(-sw / 2, -sh / 2, sw / 2, sh / 2)), 'PhoneScreen', [screen])
    # the camera bump on the back, top left seen from the back (+x seen from the front)
    bw = 0.031
    bx, by = W / 2 - 0.0045 - bw / 2, H / 2 - 0.0045 - bw / 2
    bump = [(x + bx, y + by) for x, y in rrect(bw, bw, 0.0075, 8)]
    parts.append(obj_from_bm(slab(bump, -D / 2 - 0.0016, -D / 2 + 0.0002, bevel=0.0006), 'bump', [case]))
    for (lx, ly) in ((bx - 0.0072, by + 0.0072), (bx - 0.0072, by - 0.0072)):
        parts.append(obj_from_bm(cylinder(0.0062, -D / 2 - 0.0026, -D / 2 - 0.001, lx, ly, mi=0), 'ring', [metal]))
        parts.append(obj_from_bm(cylinder(0.0046, -D / 2 - 0.0029, -D / 2 - 0.0024, lx, ly, mi=0), 'lens', [lens]))
    parts.append(obj_from_bm(cylinder(0.0024, -D / 2 - 0.0019, -D / 2 - 0.0012, bx + 0.0078, by + 0.0072, seg=16), 'flash', [flash]))
    # the side buttons, bumps in the case: power on the right, volume up and down on the left
    for (sx, y0, y1) in ((1, 0.012, 0.034), (-1, 0.026, 0.040), (-1, 0.008, 0.022)):
        pts = [(sx * W / 2 - 0.0012, y0), (sx * W / 2 + sx * 0.0009, y0 + 0.002), (sx * W / 2 + sx * 0.0009, y1 - 0.002), (sx * W / 2 - 0.0012, y1)]
        if sx < 0:
            pts = list(reversed(pts))
        parts.append(obj_from_bm(slab(pts, -0.0018, 0.0018, 0.0), 'button', [case]))
    body = join(parts, 'PhoneBody')
    root = bpy.data.objects.new('Phone', None)
    bpy.context.collection.objects.link(root)
    for o in (body, scr):
        o.parent = root
    return root, [body, scr]


def icecream():
    waffle = mat('ConeWaffle', (0.78, 0.52, 0.24), rough=0.85)
    straw = mat('ScoopStrawberry', (0.93, 0.48, 0.58), rough=0.55)
    vanilla = mat('ScoopVanilla', (0.97, 0.92, 0.76), rough=0.55)
    obs = []
    # the cone: 11 cm from the tip to its rim, 5 cm across the rim; the hand a third up from the tip
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.004, radius2=0.025, depth=0.11, location=(0, 0, 0.055 - 0.04))
    cone = bpy.context.active_object
    cone.data.materials.append(waffle)
    # the waffle's squares: a few rings and grooves carved into the normals would not show at 1 m; a rim does
    bpy.ops.mesh.primitive_torus_add(major_radius=0.0255, minor_radius=0.0028, major_segments=24, minor_segments=8, location=(0, 0, 0.11 - 0.04))
    rim = bpy.context.active_object
    rim.data.materials.append(waffle)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.029, location=(0, 0, 0.122 - 0.04))
    s1 = bpy.context.active_object
    s1.scale = (1, 1, 0.82)
    s1.data.materials.append(vanilla)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.025, location=(0.002, 0.001, 0.158 - 0.04))
    s2 = bpy.context.active_object
    s2.scale = (1, 1, 0.86)
    s2.data.materials.append(straw)
    for o in (cone, rim, s1, s2):
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.shade_smooth()
        obs.append(o)
    ic = join(obs, 'IceCreamMesh')
    root = bpy.data.objects.new('IceCream', None)
    bpy.context.collection.objects.link(root)
    ic.parent = root
    return root, [ic]


def main():
    clear()
    p, pk = phone()
    c, ck = icecream()
    # the rotations were for building in z-up: three wants the screen to +z
    # and the top to +y, which is Blender's -y and +z: turn the roots back
    # and let the exporter's y-up do it
    for r in (p, c):
        r.rotation_euler = (0, 0, 0)
        r.location = (0, 0, 0)
    # Blender (x, y, z) exports as (x, z, -y): built screen-up (+z) and top +y,
    # the phone would face up in three. Turn the children so the screen is -y
    # and the top +z in Blender, which is +z and +y in three.
    # (the ice cream is built z-up, which is three's y-up already)
    for o in pk:
        o.matrix_parent_inverse = Matrix.Identity(4)
        o.rotation_euler = (math.radians(90), 0, 0)
    bpy.context.view_layer.update()
    for o in pk:
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                              export_normals=True, export_materials='EXPORT', export_animations=False,
                              export_cameras=False, export_lights=False, export_extras=False, export_texcoords=True)
    tri = sum(len(o.data.polygons) for o in pk + ck)
    print(f'wrote {OUT} ({os.path.getsize(OUT) / 1e3:.0f} kB, {tri} faces)')
    for o in pk + ck:
        bb = [o.matrix_world @ Vector(v) for v in o.bound_box]
        mn = [min(v[i] for v in bb) for i in range(3)]
        mx = [max(v[i] for v in bb) for i in range(3)]
        print(o.name, 'blender bounds', [round(a, 4) for a in mn], [round(a, 4) for a in mx])


main()
