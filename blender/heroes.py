"""Build Dinostaden's playable heroes from Quaternius's CC0 Universal Base Characters.

Since 2026-11-21 the game's heroes are girl15 and boy15, two ordinary 15-year-olds on a summer evening in
Stockholm (Kim: "vanliga människor", not heroic): the superhero bodies re-proportioned (reshape_body), the faces
softened (soften_face), a tee, wide jeans and white sneakers for her, a hoodie, shorts, crew socks and sneakers
for him. girl and boy are the old adult heroes, no longer loaded by the game.

    blender -b -P blender/heroes.py -- girl15 boy15   # the game's heroes
    blender -b -P blender/heroes.py              # all four
    blender -b -P blender/heroes.py -- girl      # one hero
    blender -b -P blender/heroes.py -- girl hair=Hair_Buns tag=buns   # variant to blender/cache/hero_girl_buns.glb

Check and preview the result with blender/heroes_preview.py (poses the runtime clips, renders, prints checks).

Reads ~/Projects/_assets/quaternius/base-characters (bodies, hairstyles, textures).
Writes web/public/assets/hero_girl.glb and hero_boy.glb: one skinned character each (Body, Eyes, Eyebrows, Hair,
Jacket, Trousers, Shoes, Pistol with a Muzzle node: the toy blaster since 2026-11-21, the old pistol kept as
OldPistol with OldMuzzle), UE bone names and the source rest pose unchanged, no
animations, origin at the feet, facing +Z in glTF. Intermediate textures go to blender/cache/tex/.

How the clothes are made: each garment is a copy of the body cut by planes to its region (jacket: torso and arms
to the wrist, trousers: hips to ankle, shoes: feet), welded at the UV seams, so it keeps the body's UVs, vertex
groups and armature modifier. The copy is relaxed (Laplacian smoothing) and pushed out to a per-vertex offset
field (looser sleeves and trouser hems, boxy waist, flatter chest and seat) from a Taubin-smoothed proxy of the
body, which irons out the superhero muscles and the toes; where skin stays visible (collar, cuffs) it is also
kept clear of the real body, and it keeps a gap to the garment under it. Sharp details (hood pouch, cargo
pockets, sole ledge) are displaced afterwards, a thin rim is added, and the body faces under the clothes are
deleted, so nothing can poke through when animated. Its UV islands are
repacked, the rest-pose position, normal and ambient occlusion are baked to textures with Cycles, and the
fabric's colour, seams, ribbing and prints are computed from those maps with numpy (colour + normal map).
"""
import bpy
import bmesh
import heapq
import math
import os
import sys

import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, 'cache')
TEX = os.path.join(CACHE, 'tex')
OUT = os.path.join(ROOT, 'web', 'public', 'assets')
UBC = os.path.expanduser('~/Projects/_assets/quaternius/base-characters/extracted/Universal Base Characters[Standard]')
BODY_DIR = os.path.join(UBC, 'Base Characters/Godot - UE')
BODY_TEX = os.path.join(UBC, 'Base Characters/Textures')
HAIR_DIR = os.path.join(UBC, 'Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)')
HAIR_TEX = os.path.join(UBC, 'Hairstyles/Textures')


def hexc(h):
    """sRGB hex to linear RGB."""
    h = h.lstrip('#')
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


HEROES = {
    'girl': dict(
        body='Superhero_Female_FullBody', skin='T_Superhero_Female_Light_BaseColor.png',
        skin_normal='T_Superhero_Female_Normal.png', skin_rough='T_Superhero_Female_Roughness.png',
        hair='Hair_Long', hair_tex='T_Hair_2', hair_dark='#2a0d06', hair_light='#b0502a',
        jacket='bomber', jacket_color='#ff6a3d', jacket_trim='#14535a', jacket_accent='#fff1d6',
        trousers='cargo', trousers_color='#17666b', trousers_accent='#3a9196',
        shoes_color='#f4f2ee', shoes_accent='#ff6a3d', shoes_sole='#ffffff', shoes_lace='#14535a',
        head_scale=1.10,
    ),
    'boy': dict(
        body='Superhero_Male_FullBody', skin='T_Superhero_Male_Ligh.png',
        skin_normal='T_Superhero_Male_Normal.png', skin_rough='T_Superhero_Male_Roughness.png',
        hair='Hair_SimpleParted', hair_tex='T_Hair_1', hair_dark='#1f1209', hair_light='#8a5a33',
        jacket='hoodie', jacket_color='#2457d6', jacket_trim='#173c9c', jacket_accent='#ffc928',
        trousers='chinos', trousers_color='#c4a571', trousers_accent='#a88a58',
        shoes_color='#30343d', shoes_accent='#ffc928', shoes_sole='#f6f4ef', shoes_lace='#f6f4ef',
        head_scale=1.10,
    ),
    # The two 15-year-olds (Kim 2026-11-21: "vanliga människor", not heroic). The superhero bodies are
    # re-proportioned per bone (reshape_body: slimmer limbs, narrower shoulders, hips and chest, a longer neck,
    # a bigger head), scaled to 1.64 m and 1.72 m, and the faces softened (soften_face). Summer evening clothes.
    'girl15': dict(
        body='Superhero_Female_FullBody', skin='T_Superhero_Female_Light_BaseColor.png',
        skin_normal='T_Superhero_Female_Normal.png', skin_rough='T_Superhero_Female_Roughness.png',
        hair='Hair_Long', hair_tex='T_Hair_2', hair_dark='#3a2614', hair_light='#c49a5e',
        brow_color='#6b4a2c',
        jacket='tee', jacket_color='#f0ebe0', jacket_trim='#f0ebe0', jacket_accent='#ffffff',
        trousers='jeans', trousers_color='#4f73a0', trousers_accent='#d8a25a',
        shoes_color='#f5f4f0', shoes_accent='#9fb3c8', shoes_sole='#ebe6dc', shoes_lace='#ffffff',
        skin_young=True,
        head_scale=1.0, stature=1.64, sole=0.034,
        reshape={'pelvis': dict(w=(0.84, 0.90, 1.0)), 'spine_01': dict(w=(0.88, 0.90, 0.96)),
                 'spine_02': dict(w=(0.88, 0.86, 0.95)), 'spine_03': dict(w=(0.88, 0.84, 0.95)),
                 'neck_01': dict(a=1.10, r=0.80), 'Head': dict(u=1.13),
                 'clavicle': dict(a=0.84), 'upperarm': dict(r=0.78), 'lowerarm': dict(r=0.84), 'hand': dict(u=0.92),
                 'thigh': dict(a=1.02, r=0.78), 'calf': dict(a=1.02, r=0.84), 'foot': dict(u=0.94)},
        face=dict(eyes=1.10, jaw=0.90, chin_up=0.006, nose=0.90, brow_thin=0.6),
    ),
    'boy15': dict(
        body='Superhero_Male_FullBody', skin='T_Superhero_Male_Ligh.png',
        skin_normal='T_Superhero_Male_Normal.png', skin_rough='T_Superhero_Male_Roughness.png',
        hair='Hair_SimpleParted', hair_tex='T_Hair_1', hair_dark='#2b1d10', hair_light='#9a7448',
        brow_color='#4a3420',
        jacket='hoodie', jacket_color='#5f7a5a', jacket_trim='#566f51', jacket_accent='#e9e4d6', claws=False,
        trousers='shorts', trousers_color='#2f3a4a', trousers_accent='#3b4759',
        shoes_color='#2a2d33', shoes_accent='#f2f2f2', shoes_sole='#f4f2ec', shoes_lace='#f2f2f2',
        socks='#f4f4f2', skin_young=True,
        head_scale=1.0, stature=1.72, sole=0.028,
        reshape={'pelvis': dict(w=(0.86, 0.88, 1.0)), 'spine_01': dict(w=(0.84, 0.84, 0.97)),
                 'spine_02': dict(w=(0.80, 0.78, 0.97)), 'spine_03': dict(w=(0.78, 0.78, 0.97)),
                 'neck_01': dict(a=1.10, r=0.70), 'Head': dict(u=1.10),
                 'clavicle': dict(a=0.74), 'upperarm': dict(r=0.64), 'lowerarm': dict(r=0.66), 'hand': dict(u=0.94),
                 'thigh': dict(a=1.02, r=0.72), 'calf': dict(a=1.02, r=0.70), 'foot': dict(u=0.96)},
        face=dict(eyes=1.09, jaw=0.84, chin_up=0.008, nose=0.92, brow_thin=0.7, cheeks=0.004),
    ),
}

# hero -> the old hero whose garment branches it shares where it has none of its own
BASE = {'girl': 'girl', 'boy': 'boy', 'girl15': 'girl', 'boy15': 'boy'}


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


# --- scene and import ---------------------------------------------------------------------------------

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_gltf(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path, disable_bone_shape=True, import_pack_images=False)
    return [o for o in bpy.data.objects if o not in before]


def activate(obj):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def strip_mesh(obj, keep_custom_normals=True):
    """One UV map, no vertex colours (three.js would multiply them in), no stray attributes."""
    me = obj.data
    while len(me.uv_layers) > 1:
        me.uv_layers.remove(me.uv_layers[-1])
    me.uv_layers[0].name = 'UVMap'
    while me.color_attributes:
        me.color_attributes.remove(me.color_attributes[0])
    if not keep_custom_normals and 'custom_normal' in me.attributes:
        me.attributes.remove(me.attributes['custom_normal'])


def load_character(cfg):
    objs = import_gltf(os.path.join(BODY_DIR, cfg['body'] + '.gltf'))
    arm = next(o for o in objs if o.type == 'ARMATURE')
    meshes = [o for o in objs if o.type == 'MESH']
    body = max(meshes, key=lambda o: len(o.data.vertices))
    eyes = next(o for o in meshes if o.name.startswith('Eyes'))
    brows = next(o for o in meshes if o.name.startswith('Eyebrows'))
    arm.name = arm.data.name = 'Armature'
    for o, n in ((body, 'Body'), (eyes, 'Eyes'), (brows, 'Eyebrows')):
        o.name = o.data.name = n
        strip_mesh(o)
    # the hair is rigged to the same skeleton as its body: move it onto ours
    hobjs = import_gltf(os.path.join(HAIR_DIR, cfg['hair'] + '.gltf'))
    harm = next(o for o in hobjs if o.type == 'ARMATURE')
    hair = next(o for o in hobjs if o.type == 'MESH')
    d = (harm.data.bones['Head'].head_local - arm.data.bones['Head'].head_local).length
    assert d < 1e-4, f'hair rig differs from body rig by {d}'
    mw = hair.matrix_world.copy()
    hair.parent = arm
    hair.matrix_world = mw
    for m in hair.modifiers:
        if m.type == 'ARMATURE':
            m.object = arm
    bpy.data.objects.remove(harm)
    hair.name = hair.data.name = 'Hair'
    strip_mesh(hair)
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o.name.startswith('Icosphere'):
            bpy.data.objects.remove(o)
    return arm, body, eyes, brows, hair


def landmarks(arm, hero='girl', cfg=None):
    H = _landmarks(arm)
    cfg = cfg or {}
    H['sole_z'] = cfg.get('sole', 0.026)
    H['cuff_band'] = 0.058
    H['hem_band'] = 0.053
    H['shoe_cut_z'] = H['shoe_top_z']
    if cfg.get('jacket') == 'tee':
        # an oversized tee: sleeves to just above the elbow, hem over the hips, thin folded hems
        H['cuff_x'] = H['elbow_x'] - 0.025
        H['hem_z'] = H['pelvis'][2] - 0.035
        H['cuff_band'] = 0.022
        H['hem_band'] = 0.022
    if cfg.get('trousers') == 'jeans':
        H['trouser_hem_z'] = H['ankle_z'] + 0.012       # wide legs falling over the sneakers
    if cfg.get('trousers') == 'shorts':
        H['trouser_hem_z'] = H['knee_z'] + 0.075        # knee-length shorts
    if cfg.get('socks'):
        H['shoe_cut_z'] = H['ankle_z'] + 0.115          # crew socks above the sneakers, part of the Shoes mesh
    return H


def _landmarks(arm):
    b = arm.data.bones
    H = {k: np.array(b[k].head_local) for k in ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head',
                                                 'upperarm_l', 'lowerarm_l', 'hand_l', 'thigh_l', 'calf_l', 'foot_l',
                                                 'ball_l', 'clavicle_l')}
    H['wrist_x'] = H['hand_l'][0]
    H['elbow_x'] = H['lowerarm_l'][0]
    H['shoulder_x'] = H['upperarm_l'][0]
    H['arm_z'] = H['upperarm_l'][2]
    H['arm_y'] = H['upperarm_l'][1]
    H['neck'] = H['neck_01']
    H['leg_x'] = H['thigh_l'][0]
    H['knee_z'] = H['calf_l'][2]
    H['ankle_z'] = H['foot_l'][2]
    H['ankle_y'] = H['foot_l'][1]
    H['sole_z'] = 0.026
    # garment lines
    H['hem_z'] = H['pelvis'][2] + 0.005          # jacket hem, just below the hip bone
    H['waist_z'] = H['pelvis'][2] + 0.065        # top of the trousers
    H['cuff_x'] = H['wrist_x'] - 0.012           # end of the sleeve
    H['trouser_hem_z'] = H['ankle_z'] + 0.035    # bottom of the trousers
    H['shoe_top_z'] = H['ankle_z'] + 0.055       # top of the sneaker collar
    return H


def weight_array(obj, group):
    gi = obj.vertex_groups[group].index if group in obj.vertex_groups else -1
    w = np.zeros(len(obj.data.vertices))
    if gi < 0:
        return w
    for v in obj.data.vertices:
        for g in v.groups:
            if g.group == gi:
                w[v.index] = g.weight
    return w


def get_co(obj):
    a = np.zeros(len(obj.data.vertices) * 3)
    obj.data.vertices.foreach_get('co', a)
    return a.reshape(-1, 3)


def set_co(obj, P):
    obj.data.vertices.foreach_set('co', np.asarray(P, dtype=np.float64).ravel())
    obj.data.update()


def scale_head(objs, arm, s):
    """Slightly bigger head for a younger, friendlier look. Mesh only: bones and rest pose are untouched."""
    if abs(s - 1) < 1e-6:
        return
    pivot = np.array(arm.data.bones['Head'].head_local)
    for o in objs:
        w = weight_array(o, 'Head')
        P = get_co(o)
        f = 1 + (s - 1) * w[:, None]
        set_co(o, pivot + (P - pivot) * f)


# --- re-proportioning (the 15-year-olds) -----------------------------------------------------------------

def bone_order(arm):
    out = []

    def walk(b):
        out.append(b)
        for c in b.children:
            walk(c)
    for b in arm.data.bones:
        if b.parent is None:
            walk(b)
    return out


def bone_scales(arm, spec):
    """Per-bone 3x3 scale (armature space) from a spec {name or name without _l/_r: dict(a=along, r=radial,
    w=(sx, sy, sz) world axes, u=uniform)}; a bone without an entry takes its parent's."""
    S = {}
    for b in bone_order(arm):
        key = b.name if b.name in spec else b.name.rsplit('_', 1)[0]
        sp = spec.get(key)
        if sp is None:
            S[b.name] = S[b.parent.name] if b.parent else np.eye(3)
            continue
        R = np.array(b.matrix_local.to_3x3())
        M = R @ np.diag((sp.get('r', 1.0), sp.get('a', 1.0), sp.get('r', 1.0))) @ R.T
        M = np.diag(sp.get('w', (1, 1, 1))) @ M
        S[b.name] = M * sp.get('u', 1.0)
    return S


def skin_matrix(obj, names):
    """Dense skin weights (vertices x bones), rows normalised; rows without weights stay zero."""
    W = np.zeros((len(obj.data.vertices), len(names)))
    col = {n: i for i, n in enumerate(names)}
    gname = {g.index: g.name for g in obj.vertex_groups}
    for v in obj.data.vertices:
        for g in v.groups:
            j = col.get(gname.get(g.group))
            if j is not None:
                W[v.index, j] += g.weight
    s = W.sum(1, keepdims=True)
    return np.where(s > 1e-9, W / np.maximum(s, 1e-9), 0)


def reshape_body(arm, objs, spec, stature, floor_obj):
    """Re-proportion a character. Each bone gets an affine map: a scale about its head (bone_scales) and the
    translation that carries its head to where its parent's map puts it. Meshes move by those maps blended with
    their skin weights (linear blend skinning in the rest pose); bones move with them but keep their rest
    orientations exactly, so the UAL1 clips play as before. Finally everything is scaled to `stature` (top of
    the body mesh) with the lowest point of floor_obj kept where it was."""
    order = bone_order(arm)
    names = [b.name for b in order]
    S = bone_scales(arm, spec)
    oh = {b.name: np.array(b.head_local) for b in order}
    ot = {b.name: np.array(b.tail_local) for b in order}
    nh = {}
    for b in order:
        p = b.parent
        nh[b.name] = oh[b.name] if p is None else nh[p.name] + S[p.name] @ (oh[b.name] - oh[p.name])
    floor0 = get_co(floor_obj)[:, 2].min()
    for o in objs:
        W = skin_matrix(o, names)
        P = get_co(o)
        Q = np.zeros_like(P)
        for j, n in enumerate(names):
            w = W[:, j]
            idx = np.nonzero(w)[0]
            if len(idx):
                Q[idx] += w[idx, None] * (nh[n] + (P[idx] - oh[n]) @ S[n].T)
        none = W.sum(1) < 1e-9
        Q[none] = P[none]
        set_co(o, Q)
    # overall scale to the stature, feet on the floor
    top = get_co(floor_obj if floor_obj.name == 'Body' else objs[0])[:, 2].max()
    lo = get_co(floor_obj)[:, 2].min()
    k = (stature - floor0) / (top - lo)
    dz = floor0 - lo * k
    for o in objs:
        P = get_co(o) * k
        P[:, 2] += dz
        set_co(o, P)
    rot0 = {b.name: b.matrix_local.to_3x3().copy() for b in order}
    activate(arm)
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm.data.edit_bones
    for e in eb:
        e.use_connect = False
    for b in order:
        e = eb[b.name]
        roll = e.roll
        d = ot[b.name] - oh[b.name]
        L = np.linalg.norm(S[b.name] @ d) * k
        h = nh[b.name] * k + (np.array((0, 0, dz)) if b.parent is not None else 0)
        if b.parent is None:
            h = oh[b.name]
            L = np.linalg.norm(d)
        e.head = Vector(h)
        e.tail = Vector(h + d / np.linalg.norm(d) * L)
        e.roll = roll
    bpy.ops.object.mode_set(mode='OBJECT')
    worst = max((rot0[b.name].inverted() @ b.matrix_local.to_3x3()).to_quaternion().angle for b in arm.data.bones)
    assert worst < 1e-3, f'reshape turned a bone by {math.degrees(worst):.3f} deg'
    print(f'  reshape: scale {k:.4f}, stature {stature} m, rest orientations kept (worst {math.degrees(worst):.4f} deg)')


def smooth_normals(obj):
    """Custom normals from the welded surface, so the UV seams stay invisible after the mesh was reshaped."""
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.normal_update()
    from mathutils.kdtree import KDTree
    kd = KDTree(len(bm.verts))
    for v in bm.verts:
        kd.insert(v.co, v.index)
    kd.balance()
    vn = [v.normal.copy() for v in bm.verts]
    bm.free()
    normals = [vn[kd.find(v.co)[1]] for v in me.vertices]
    me.normals_split_custom_set_from_vertices(normals)


def soften_face(body, eyes, brows, arm, f):
    """A younger face: bigger eyes, a narrower and shorter jaw, a smaller nose, thinner brows."""
    E = get_co(eyes)
    centres = [E[E[:, 0] > 0].mean(0), E[E[:, 0] < 0].mean(0)]
    er = (E[E[:, 0] > 0].max(0) - E[E[:, 0] > 0].min(0)).max() / 2
    hw = weight_array(body, 'Head')
    ez = centres[0][2]

    def magnify(P, c, s, rad, w=None):
        d = np.linalg.norm(P - c, axis=1)
        fall = (1 - smoothstep(rad * 0.55, rad, d))
        if w is not None:
            fall = fall * w
        return P + (P - c) * ((s - 1) * fall)[:, None]
    P = get_co(body)
    B = get_co(brows)
    for c in centres:
        P = magnify(P, c, f['eyes'], er * 2.6, hw)
        B = magnify(B, c, 1 + (f['eyes'] - 1) * 0.5, er * 3.2)
    Ec = get_co(eyes)
    for c in centres:
        side = (Ec[:, 0] > 0) == (c[0] > 0)
        Ec[side] = c + (Ec[side] - c) * f['eyes']
    set_co(eyes, Ec)
    # brows thinner (vertical) about each brow's centre line
    for sgn in (1, -1):
        sel = (B[:, 0] > 0) == (sgn > 0)
        cz = B[sel, 2].mean()
        B[sel, 2] = cz + (B[sel, 2] - cz) * f['brow_thin'] + f.get('brow_up', 0.003)
    set_co(brows, B)
    # jaw: narrower below the cheekbones, chin a little up
    front = smoothstep(0.0, -0.06, P[:, 1] - centres[0][1] - 0.06)
    low = smoothstep(ez - 0.035, ez - 0.085, P[:, 2]) * hw
    P[:, 0] *= 1 - (1 - f['jaw']) * low
    P[:, 2] += f['chin_up'] * smoothstep(ez - 0.06, ez - 0.11, P[:, 2]) * hw * front
    # nose: the most forward point between the eyes and the mouth, shrunk towards a point behind it
    band = hw > 0.9
    band &= (P[:, 2] < ez - 0.01) & (P[:, 2] > ez - 0.06) & (np.abs(P[:, 0]) < 0.02)
    tip = P[band][np.argmin(P[band][:, 1])]
    c = tip + np.array((0, 0.022, 0.006))
    P = magnify(P, c, f['nose'], 0.03, hw)
    # fuller cheeks
    body.data.update()
    n = np.zeros(len(body.data.vertices) * 3)
    body.data.vertices.foreach_get('normal', n)
    n = n.reshape(-1, 3)
    for c in centres:
        cc = c + np.array((np.sign(c[0]) * 0.006, -0.004, -0.036))
        fall = (1 - smoothstep(0.0, 0.034, np.linalg.norm(P - cc, axis=1))) * hw
        P = P + n * (f.get('cheeks', 0.003) * fall)[:, None]
    set_co(body, P)


# --- garment regions and offset fields ------------------------------------------------------------------

def neck_cut_z(P, H):
    """The neckline: a plane through the base of the neck, lower at the front (-Y) than at the back."""
    return H['neck'][2] - 0.012 + 0.35 * (P[:, 1] - H['neck'][1])


def zone_masks(P, H, hero):
    """Boolean masks of the garments for points P (rest pose, body or garment)."""
    ax = np.abs(P[:, 0])
    hand = ax > H['cuff_x']
    collar_h = collar_height(hero)
    jacket = (P[:, 2] > H['hem_z']) & (P[:, 2] < neck_cut_z(P, H) + collar_h) & ~hand
    trousers = (P[:, 2] < H['waist_z']) & (P[:, 2] > H['trouser_hem_z'])
    shoes = P[:, 2] < H['shoe_cut_z']
    return dict(jacket=jacket, trousers=trousers, shoes=shoes)


def collar_height(hero):
    return {'girl': 0.032, 'girl15': 0.016}.get(hero, 0.024)


def jacket_parts(P, H, hero):
    """Soft masks (0..1) of the jacket's parts."""
    ax = np.abs(P[:, 0])
    r_neck = np.hypot(P[:, 0], P[:, 1] - H['neck'][1])
    cut = neck_cut_z(P, H)
    collar = smoothstep(cut - 0.012, cut - 0.002, P[:, 2]) * (r_neck < 0.11)
    cb, hb = H['cuff_band'], H['hem_band']
    cuff = smoothstep(H['cuff_x'] - cb, H['cuff_x'] - cb + 0.008, ax)
    hem = 1 - smoothstep(H['hem_z'] + hb - 0.008, H['hem_z'] + hb, P[:, 2])
    sleeve = smoothstep(H['shoulder_x'] + 0.01, H['shoulder_x'] + 0.05, ax)
    back = P[:, 1] > 0
    return dict(collar=collar, cuff=cuff, hem=hem, sleeve=sleeve, back=back, r_neck=r_neck, cut=cut)


def hood_field(P, H):
    """The boy's hood lying on his upper back: 0 outside, rising to 1 in the middle of the pouch."""
    nz = H['neck'][2]
    depth = 0.25                                  # how far down the back the hood reaches
    t = np.clip((nz + 0.03 - P[:, 2]) / depth, 0, 1.2)       # 0 at the top, 1 at the bottom of the pouch
    half_w = 0.175 * np.sqrt(np.clip(1 - t ** 2.2, 0, 1)) + 1e-4
    u = np.abs(P[:, 0]) / half_w                 # 0 in the middle, 1 at the edge
    on_back = smoothstep(-0.02, 0.03, P[:, 1] - H['spine_03'][1])
    inside = (u < 1) & (t < 1) & (P[:, 2] < nz + 0.03)
    pillow = np.where(inside, np.clip(1 - u ** 2, 0, 1) ** 0.35 * np.clip(1 - t ** 2, 0, 1) ** 0.3, 0) * on_back
    return pillow


def offsets15(garment, P, H, hero):
    """The 15-year-olds' clothes: a loose tee and wide jeans (girl15), a hoodie, shorts and crew socks (boy15)."""
    z = P[:, 2]
    if garment == 'jacket':
        jp = jacket_parts(P, H, hero)
        front = smoothstep(-0.03, -0.07, P[:, 1] - H['spine_02'][1])
        chest = smoothstep(H['spine_02'][2] - 0.02, H['spine_02'][2] + 0.06, z) * \
            (1 - smoothstep(H['spine_03'][2] + 0.06, H['spine_03'][2] + 0.11, z))
        side = smoothstep(0.05, 0.11, np.abs(P[:, 0])) * (1 - jp['sleeve'])
        below_chest = 1 - smoothstep(H['spine_02'][2], H['spine_02'][2] + 0.07, z)
        if hero == 'girl15':
            o = np.full(len(P), 0.018) + 0.024 * jp['sleeve']
            o -= 0.045 * front * chest * (1 - jp['sleeve'])
            o += 0.024 * side * below_chest                     # hangs straight down from the shoulders
            o += 0.016 * front * below_chest * (1 - jp['sleeve'])
            o = np.maximum(o, 0.028 * jp['hem'])
            o = np.maximum(o, 0.030 * jp['cuff'])
            o = o * (1 - jp['collar']) + 0.005 * jp['collar']
            return o
        o = np.full(len(P), 0.014) + 0.006 * jp['sleeve']
        o -= 0.012 * front * chest * (1 - jp['sleeve'])
        o += 0.014 * side * below_chest
        o = np.maximum(o, 0.016 * jp['hem'])
        o = o * (1 - jp['cuff']) + 0.010 * jp['cuff']
        o = o * (1 - jp['collar']) + (0.011 + 0.006 * smoothstep(jp['cut'] - 0.01, jp['cut'] + 0.03, z)) * jp['collar']
        return o
    if garment == 'trousers':
        seat = smoothstep(0.02, 0.07, P[:, 1] - H['pelvis'][1]) * smoothstep(H['knee_z'] + 0.2, H['knee_z'] + 0.3, z)
        if hero == 'girl15':
            o = 0.010 + 0.030 * smoothstep(H['knee_z'] + 0.22, H['trouser_hem_z'] + 0.06, z)
            o = np.maximum(o, 0.010 * (z > H['waist_z'] - 0.04))
            return o - 0.010 * seat
        o = 0.012 + 0.024 * smoothstep(H['waist_z'] - 0.12, H['trouser_hem_z'] + 0.01, z)
        o = np.maximum(o, 0.011 * (z > H['waist_z'] - 0.04))
        return o - 0.008 * seat
    if garment == 'shoes':
        o = np.full(len(P), 0.011)
        o += (0.009 if hero == 'girl15' else 0.006) * (1 - smoothstep(0.02, H['sole_z'] + 0.01, z))
        o += 0.007 * smoothstep(0.0, 0.08, H['ankle_y'] - 0.06 - P[:, 1])
        sock = smoothstep(H['shoe_top_z'] - 0.002, H['shoe_top_z'] + 0.008, z)
        return o * (1 - sock) + 0.0035 * sock
    raise ValueError(garment)


def offsets(garment, P, H, hero):
    """Minimum distance (m) of each garment vertex from the body surface."""
    if hero in ('girl15', 'boy15'):
        return offsets15(garment, P, H, hero)
    ax = np.abs(P[:, 0])
    if garment == 'jacket':
        jp = jacket_parts(P, H, hero)
        base = 0.014 if hero == 'girl' else 0.020
        o = np.full(len(P), base)
        o += (0.005 if hero == 'girl' else 0.007) * jp['sleeve']
        # the body under the jacket is deleted, so the jacket may sit inside the chest: a younger, softer torso
        front = smoothstep(-0.03, -0.07, P[:, 1] - H['spine_02'][1])
        chest = smoothstep(H['spine_02'][2] - 0.02, H['spine_02'][2] + 0.06, P[:, 2]) * \
            (1 - smoothstep(H['spine_03'][2] + 0.06, H['spine_03'][2] + 0.11, P[:, 2]))
        o -= (0.06 if hero == 'girl' else 0.035) * front * chest * (1 - jp['sleeve'])
        # boxy cut: fill in the waist at the sides
        side = smoothstep(0.06, 0.12, np.abs(P[:, 0])) * (1 - jp['sleeve'])
        waist = smoothstep(H['hem_z'] + 0.02, H['spine_01'][2], P[:, 2]) * (1 - smoothstep(H['spine_02'][2], H['spine_02'][2] + 0.08, P[:, 2]))
        o += (0.022 if hero == 'girl' else 0.012) * side * waist
        o = np.maximum(o, 0.016 * jp['hem'])
        o = o * (1 - jp['cuff']) + 0.012 * jp['cuff']
        o = o * (1 - jp['collar']) + (0.011 + 0.006 * smoothstep(jp['cut'] - 0.01, jp['cut'] + 0.03, P[:, 2])) * jp['collar']
        if hero == 'boy':
            # kangaroo pocket on the belly
            front = P[:, 1] < -0.02
            pk = front & (ax < 0.12) & (P[:, 2] > H['hem_z'] + 0.05) & (P[:, 2] < H['hem_z'] + 0.19)
            o += 0.004 * pk
        return o
    if garment == 'trousers':
        o = 0.010 + 0.014 * smoothstep(H['knee_z'] + 0.05, H['trouser_hem_z'] + 0.03, P[:, 2])
        o = np.maximum(o, 0.011 * (P[:, 2] > H['waist_z'] - 0.04))
        # flatter seat (the body under the trousers is deleted)
        seat = smoothstep(0.02, 0.07, P[:, 1] - H['pelvis'][1]) * smoothstep(H['knee_z'] + 0.2, H['knee_z'] + 0.3, P[:, 2])
        o -= 0.02 * seat
        # straighter outer hips
        hips = smoothstep(H['leg_x'] + 0.03, H['leg_x'] + 0.07, np.abs(P[:, 0])) * \
            smoothstep(H['knee_z'] + 0.15, H['knee_z'] + 0.3, P[:, 2])
        o -= (0.018 if hero == 'girl' else 0.0) * hips
        return o
    if garment == 'shoes':
        o = np.full(len(P), 0.011)
        o += 0.006 * (1 - smoothstep(0.02, 0.04, P[:, 2]))            # sole sticks out
        toe = smoothstep(0.0, 0.08, H['ankle_y'] - 0.06 - P[:, 1])    # roomier toe box
        o += 0.006 * toe
        return o
    raise ValueError(garment)


def cargo_pocket(P, H):
    """Soft mask of the side pockets on the thighs (outer side of each leg)."""
    lx = np.abs(P[:, 0]) - H['leg_x']
    side = smoothstep(0.03, 0.05, lx)
    zc = H['knee_z'] + 0.17
    vert = smoothstep(zc - 0.095, zc - 0.085, P[:, 2]) * (1 - smoothstep(zc + 0.07, zc + 0.08, P[:, 2]))
    fb = 1 - smoothstep(0.055, 0.065, np.abs(P[:, 1] - H['thigh_l'][1] + 0.005))
    return side * vert * fb


# --- fitting --------------------------------------------------------------------------------------------

class Surface:
    """A mesh in rest pose with smooth normals, for nearest-point queries."""

    def __init__(self, obj):
        me = obj.data
        me.calc_loop_triangles()
        self.V = get_co(obj)
        n = np.zeros(len(me.vertices) * 3)
        me.vertices.foreach_get('normal', n)
        self.N = n.reshape(-1, 3)
        tri = np.zeros(len(me.loop_triangles) * 3, dtype=np.int64)
        me.loop_triangles.foreach_get('vertices', tri)
        self.T = tri.reshape(-1, 3)
        self.bvh = BVHTree.FromPolygons([tuple(v) for v in self.V], [tuple(t) for t in self.T])

    def nearest(self, P, maxdist=1.0):
        n = len(P)
        loc = np.zeros((n, 3))
        nor = np.zeros((n, 3))
        ok = np.zeros(n, bool)
        for i in range(n):
            hit = self.bvh.find_nearest(Vector(P[i]), maxdist)
            if hit[0] is None:
                continue
            loc[i] = hit[0]
            t = self.T[hit[2]]
            a, b, c = self.V[t[0]], self.V[t[1]], self.V[t[2]]
            v0, v1, v2 = b - a, c - a, loc[i] - a
            d00, d01, d11 = v0 @ v0, v0 @ v1, v1 @ v1
            d20, d21 = v2 @ v0, v2 @ v1
            den = d00 * d11 - d01 * d01
            if abs(den) < 1e-18:
                w = np.array([1 / 3, 1 / 3, 1 / 3])
            else:
                vv = (d11 * d20 - d01 * d21) / den
                ww = (d00 * d21 - d01 * d20) / den
                w = np.array([1 - vv - ww, vv, ww])
            nn = w[0] * self.N[t[0]] + w[1] * self.N[t[1]] + w[2] * self.N[t[2]]
            nor[i] = nn / (np.linalg.norm(nn) + 1e-12)
            ok[i] = True
        return loc, nor, ok


def mesh_topology(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    edges = np.array([(e.verts[0].index, e.verts[1].index) for e in bm.edges], dtype=np.int64)
    bnd_e = np.array([e.is_boundary for e in bm.edges], bool)
    is_bnd = np.array([v.is_boundary for v in bm.verts], bool)
    bm.free()
    return edges, edges[bnd_e], is_bnd


def laplacian(P, edges, bnd_edges, is_bnd, lam):
    def avg(E):
        S = np.zeros_like(P)
        C = np.zeros(len(P))
        if len(E):
            np.add.at(S, E[:, 0], P[E[:, 1]])
            np.add.at(S, E[:, 1], P[E[:, 0]])
            np.add.at(C, E[:, 0], 1)
            np.add.at(C, E[:, 1], 1)
        return S / np.maximum(C, 1)[:, None], C
    A, _ = avg(edges)
    B, cb = avg(bnd_edges)
    tgt = np.where((is_bnd & (cb > 0))[:, None], B, A)
    return P + lam * (tgt - P)


def fit_garment(obj, body_surf, off, iters, lam=0.5, inner=(), floor_z=None):
    """Relax the garment and keep every vertex at least off[i] outside the body (and gap outside inner garments)."""
    edges, bnd_edges, is_bnd = mesh_topology(obj)
    P = get_co(obj)

    def push(P):
        loc, nor, ok = body_surf.nearest(P)
        d = np.einsum('ij,ij->i', P - loc, nor)
        need = ok & (d < off)
        P = P + nor * ((off - d) * need)[:, None]
        for surf, gap, zone in inner:
            sel = np.where(zone(P))[0]
            if not len(sel):
                continue
            loc, nor, ok = surf.nearest(P[sel], maxdist=0.05)
            d = np.einsum('ij,ij->i', P[sel] - loc, nor)
            need = ok & (d < gap) & (d > -0.04)
            P[sel] = P[sel] + nor * ((gap - d) * need)[:, None]
        if floor_z is not None:
            P[:, 2] = np.maximum(P[:, 2], floor_z)
        return P

    P = push(P)
    for _ in range(iters):
        P = laplacian(P, edges, bnd_edges, is_bnd, lam)
        P = push(P)
    set_co(obj, P)


def garment_planes(garment, H, hero):
    """Cutting planes (point, normal towards the kept side) of each garment, for clean straight hems."""
    collar_h = collar_height(hero)
    if garment == 'jacket':
        neck_co = (0, H['neck'][1], H['neck'][2] - 0.012 + collar_h)
        return [((0, 0, H['hem_z']), (0, 0, 1)), (neck_co, (0, 0.35, -1)),
                ((H['cuff_x'], 0, 0), (-1, 0, 0)), ((-H['cuff_x'], 0, 0), (1, 0, 0))]
    if garment == 'trousers':
        return [((0, 0, H['waist_z']), (0, 0, -1)), ((0, 0, H['trouser_hem_z']), (0, 0, 1))]
    if garment == 'shoes':
        return [((0, 0, H['shoe_cut_z']), (0, 0, -1))]
    raise ValueError(garment)


def drape_front(obj, H, lean=0.12):
    """Let a loose top fall straight from the chest: below the chest's most forward line no front vertex lies
    further back than that line (leaning back by `lean` per metre down), then relax lightly."""
    P = get_co(obj)
    zc = H['spine_03'][2] - 0.02
    front = (P[:, 1] < H['spine_02'][1] - 0.02) & (np.abs(P[:, 0]) < H['shoulder_x'] + 0.02)
    bins = np.round(P[:, 0] / 0.01).astype(int)
    band = front & (np.abs(P[:, 2] - zc) < 0.05)
    lead = {}
    for b, yv in zip(bins[band], P[band, 1]):
        lead[b] = min(lead.get(b, 1.0), yv)
    below = front & (P[:, 2] < zc)
    for i in np.nonzero(below)[0]:
        yl = lead.get(bins[i])
        if yl is None:
            continue
        target = yl + lean * (zc - P[i, 2])
        P[i, 1] = min(P[i, 1], target)
    set_co(obj, P)
    edges, bnd_edges, is_bnd = mesh_topology(obj)
    for _ in range(4):
        P = laplacian(P, edges, bnd_edges, is_bnd, 0.3)
    set_co(obj, P)


def split_garment(body, planes, name):
    """A copy of the body cut down to the garment's region (same UVs, vertex groups and armature)."""
    obj = body.copy()
    obj.data = body.data.copy()
    obj.name = obj.data.name = name
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    # the importer keeps the vertices of UV seams apart; weld them so the garment is one surface
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    for co, no in planes:
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-6, plane_co=Vector(co), plane_no=Vector(no).normalized(),
                               clear_inner=True)
    # drop slivers left by the cuts and stray islands
    bmesh.ops.dissolve_degenerate(bm, dist=2e-4, edges=bm.edges[:])
    bm.to_mesh(obj.data)
    bm.free()
    strip_mesh(obj, keep_custom_normals=False)
    obj.data.materials.clear()
    obj.data.shade_smooth()
    return obj


def smooth_proxy(body, iters):
    """A welded, Taubin-smoothed copy of the body: the shape the clothes are fitted to (no muscles, no toes)."""
    obj = body.copy()
    obj.data = body.data.copy()
    obj.name = obj.data.name = 'BodyProxy'
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(obj.data)
    bm.free()
    strip_mesh(obj, keep_custom_normals=False)
    edges, bnd_edges, is_bnd = mesh_topology(obj)
    P = get_co(obj)
    for _ in range(iters):
        P = laplacian(P, edges, bnd_edges, is_bnd, 0.5)
        P = laplacian(P, edges, bnd_edges, is_bnd, -0.53)
    set_co(obj, P)
    return obj


def add_loops(obj, zs):
    """Cut horizontal edge loops into a mesh (no faces removed), so a displacement can make a crisp step there."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for z in zs:
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-6, plane_co=Vector((0, 0, z)), plane_no=Vector((0, 0, 1)))
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def displace(obj, amount):
    """Move vertices along their normals by amount (no smoothing afterwards: sharp details)."""
    obj.data.update()
    n = np.zeros(len(obj.data.vertices) * 3)
    obj.data.vertices.foreach_get('normal', n)
    set_co(obj, get_co(obj) + n.reshape(-1, 3) * amount[:, None])


def face_centers(obj):
    a = np.zeros(len(obj.data.polygons) * 3)
    obj.data.polygons.foreach_get('center', a)
    return a.reshape(-1, 3)


def delete_hidden_body(body, covered_faces, keep_dist):
    """Delete the body faces under the clothes, keeping a band of keep_dist(m) around exposed skin."""
    me = body.data
    nv = len(me.vertices)
    fv = [tuple(p.vertices) for p in me.polygons]
    exposed_v = np.zeros(nv, bool)
    for f, cov in zip(fv, covered_faces):
        if not cov:
            exposed_v[list(f)] = True
    P = get_co(body)
    adj = [[] for _ in range(nv)]
    for e in me.edges:
        a, b = e.vertices
        L = float(np.linalg.norm(P[a] - P[b]))
        adj[a].append((b, L))
        adj[b].append((a, L))
    dist = np.full(nv, np.inf)
    heap = [(0.0, i) for i in np.where(exposed_v)[0]]
    for _, i in heap:
        dist[i] = 0.0
    heapq.heapify(heap)
    while heap:
        d, i = heapq.heappop(heap)
        if d > dist[i] or d > 0.2:
            continue
        for j, L in adj[i]:
            nd = d + L
            if nd < dist[j]:
                dist[j] = nd
                heapq.heappush(heap, (nd, j))
    kd = keep_dist(P)
    drop = [k for k, (f, cov) in enumerate(zip(fv, covered_faces)) if cov and all(dist[v] > kd[v] for v in f)]
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[k] for k in drop], context='FACES')
    bm.to_mesh(me)
    bm.free()
    return len(drop)


def add_rim(obj, thickness):
    m = obj.modifiers.new('Rim', 'SOLIDIFY')
    m.thickness = thickness
    m.offset = -1
    m.use_rim = True
    m.use_rim_only = True
    m.use_even_offset = True
    # the solidify must run before the armature
    activate(obj)
    while obj.modifiers[0].name != 'Rim':
        bpy.ops.object.modifier_move_up(modifier='Rim')
    bpy.ops.object.modifier_apply(modifier='Rim')


def build_clothes(hero, arm, body, H):
    body_surf = Surface(body)
    proxy = smooth_proxy(body, 200)
    proxy_surf = Surface(proxy)
    # shoes: fitted to the proxy (no toes), flat sole on the floor, a ledge where the sole meets the upper
    shoes = split_garment(body, garment_planes('shoes', H, hero), 'Shoes')
    foot_floor = get_co(body)[:, 2].min()
    fit_garment(shoes, proxy_surf, offsets('shoes', get_co(shoes), H, hero), iters=40, lam=0.6, floor_z=foot_floor,
                inner=[(body_surf, 0.006, lambda P: P[:, 2] > -1)])
    add_loops(shoes, [H['sole_z'], H['sole_z'] + 0.004])
    P = get_co(shoes)
    displace(shoes, 0.005 * (P[:, 2] < H['sole_z'] + 1e-4))
    P = get_co(shoes)
    P[:, 2] = np.maximum(P[:, 2], foot_floor)
    set_co(shoes, P)
    shoes_surf = Surface(shoes)
    # trousers: over the sneaker collars
    trousers = split_garment(body, garment_planes('trousers', H, hero), 'Trousers')
    tz = H['shoe_cut_z'] + 0.01
    fit_garment(trousers, proxy_surf, offsets('trousers', get_co(trousers), H, hero), iters=30, lam=0.5,
                inner=[(shoes_surf, 0.006, lambda P: P[:, 2] < tz)])
    if hero == 'girl':
        displace(trousers, 0.007 * cargo_pocket(get_co(trousers), H))
    trousers_surf = Surface(trousers)
    # jacket: over the trousers' waist; clear of the real body where skin stays (collar, cuffs)
    jacket = split_garment(body, garment_planes('jacket', H, hero), 'Jacket')
    wz = H['waist_z'] + 0.01
    band = lambda P: (P[:, 2] > neck_cut_z(P, H) - 0.10) | (np.abs(P[:, 0]) > H['cuff_x'] - 0.07)
    fit_garment(jacket, proxy_surf, offsets('jacket', get_co(jacket), H, hero), iters=40, lam=0.5,
                inner=[(trousers_surf, 0.007, lambda P: P[:, 2] < wz), (body_surf, 0.007, band)])
    if BASE[hero] == 'boy':
        displace(jacket, (0.032 if hero == 'boy15' else 0.045) * hood_field(get_co(jacket), H))
    if hero == 'girl15':
        drape_front(jacket, H)
    bpy.data.objects.remove(proxy)
    garments = {}
    for g in (shoes, trousers, jacket):
        add_rim(g, 0.006 if g is not shoes else 0.004)
        garments[g.name] = g
    zones = zone_masks(face_centers(body), H, hero)
    covered = zones['jacket'] | zones['trousers'] | zones['shoes']
    nz = H['neck'][2]
    n = delete_hidden_body(body, covered, lambda P: np.where(P[:, 2] > nz - 0.15, 0.07, 0.035))
    print(f'  body: deleted {n} hidden faces')
    return garments


# --- textures: bake position/normal/AO, design the fabric in numpy ------------------------------------

def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def img_array(img):
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def save_image(arr, name, colorspace='sRGB'):
    """arr (h, w, 3|4) in display values (sRGB-encoded for colour, raw for data) -> PNG in cache/tex, as an image."""
    h, w = arr.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    img.colorspace_settings.name = colorspace
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., :arr.shape[2]] = arr
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = os.path.join(TEX, name + '.png')
    img.file_format = 'PNG'
    img.save()
    return img


def setup_cycles(samples):
    scene = bpy.context.scene
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'GPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.render.bake.margin = 0
    scene.render.bake.use_clear = True
    if scene.world is None:
        scene.world = bpy.data.worlds.new('World')
    scene.world.light_settings.distance = 0.07


def pack_uvs(obj, margin=0.004):
    activate(obj)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=False, margin=margin)
    bpy.ops.object.mode_set(mode='OBJECT')


def bake_maps(obj, size):
    """Rest-pose object position, object normal and ambient occlusion per texel, plus the texel mask."""
    P = get_co(obj)
    lo, hi = P.min(0) - 0.01, P.max(0) + 0.01
    mat = bpy.data.materials.new('Bake_' + obj.name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sub = nt.nodes.new('ShaderNodeVectorMath')
    sub.operation = 'SUBTRACT'
    sub.inputs[1].default_value = tuple(lo)
    div = nt.nodes.new('ShaderNodeVectorMath')
    div.operation = 'DIVIDE'
    div.inputs[1].default_value = tuple(hi - lo)
    em = nt.nodes.new('ShaderNodeEmission')
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(tc.outputs['Object'], sub.inputs[0])
    nt.links.new(sub.outputs[0], div.inputs[0])
    nt.links.new(div.outputs[0], em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs[0])
    tex = nt.nodes.new('ShaderNodeTexImage')
    nt.nodes.active = tex
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    activate(obj)
    maps = {}
    for kind, typ, samples in (('pos', 'EMIT', 4), ('nrm', 'NORMAL', 4), ('ao', 'AO', 96)):
        img = bpy.data.images.new(f'{obj.name}_{kind}', size, size, alpha=True, float_buffer=True)
        img.colorspace_settings.name = 'Non-Color'
        img.pixels.foreach_set(np.zeros(size * size * 4, np.float32))
        tex.image = img
        bpy.context.scene.cycles.samples = samples
        kw = dict(normal_space='OBJECT') if typ == 'NORMAL' else {}
        bpy.ops.object.bake(type=typ, margin=0, use_clear=False, **kw)
        maps[kind] = img_array(img)
        bpy.data.images.remove(img)
    mask = maps['pos'][..., 3] > 0.5
    pos = lo + maps['pos'][..., :3] * (hi - lo)
    nrm = maps['nrm'][..., :3] * 2 - 1
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True) + 1e-9
    ao = maps['ao'][..., 0]
    obj.data.materials.clear()
    bpy.data.materials.remove(mat)
    return pos, nrm, ao, mask


def dilate(arr, mask, n):
    """Grow valid texels outwards by n pixels (average of valid 4-neighbours)."""
    a = arr.copy()
    m = mask.copy()
    if a.ndim == 2:
        a = a[..., None]
    for _ in range(n):
        acc = np.zeros_like(a)
        cnt = np.zeros(m.shape, np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sm = np.roll(m, (dy, dx), (0, 1))
            sa = np.roll(a, (dy, dx), (0, 1))
            acc += sa * sm[..., None]
            cnt += sm
        grow = (~m) & (cnt > 0)
        a[grow] = acc[grow] / cnt[grow][:, None]
        m = m | grow
    return a[..., 0] if arr.ndim == 2 else a


def height_to_normal(h, pos, mask, strength=1.0):
    """Tangent-space normal map (OpenGL / glTF convention) from a height field in metres."""
    def grad(a, axis):
        return (np.roll(a, -1, axis) - np.roll(a, 1, axis)) / 2
    sx = np.linalg.norm(grad(pos, 1), axis=-1)
    sy = np.linalg.norm(grad(pos, 0), axis=-1)
    med = np.median(sx[mask])
    sx = np.where((sx > 0.3 * med) & (sx < 3 * med), sx, med)
    sy = np.where((sy > 0.3 * med) & (sy < 3 * med), sy, med)
    nx = -grad(h, 1) / sx * strength
    ny = -grad(h, 0) / sy * strength
    n = np.stack([nx, ny, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


_LATTICE = np.random.default_rng(7).random((64, 64, 64)).astype(np.float32)


def vnoise(P, freq, seed=0):
    """3D value noise in [0, 1]."""
    X = P * freq + seed * 17.31
    i = np.floor(X).astype(np.int64)
    f = X - i
    f = f * f * (3 - 2 * f)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                out = out + w * _LATTICE[(i[..., 0] + dx) % 64, (i[..., 1] + dy) % 64, (i[..., 2] + dz) % 64]
    return out


def fbm(P, freq, octaves=3, seed=0):
    s, a, tot = 0, 1.0, 0
    for k in range(octaves):
        s = s + a * vnoise(P, freq * 2 ** k, seed + k)
        tot += a
        a *= 0.5
    return s / tot


def line(d, w):
    """1 on a line of half-width w at distance d, soft edge (about a texel)."""
    return 1 - smoothstep(w - 0.0008, w + 0.0008, np.abs(d))


def stitches(d, along, off, period=0.006):
    """Dashed stitch lines at +-off from a seam: d distance to the seam, along a coordinate along it."""
    dash = (np.mod(along / period, 1.0) < 0.6).astype(np.float32)
    return np.maximum(line(d - off, 0.0006), line(d + off, 0.0006)) * dash


def seam(d, groove=0.0009):
    """A sewn seam: a groove of a few mm and slight darkening."""
    return -groove * np.exp(-(d / 0.0022) ** 2), 1 - 0.18 * np.exp(-(d / 0.0018) ** 2)


def ribs(coord, period=0.005, amp=0.0005):
    return amp * 0.5 * (1 + np.cos(2 * np.pi * coord / period))


class Canvas:
    """Colour, height and roughness of a garment's texels, composed layer by layer."""

    def __init__(self, P, base, rough):
        self.P = P
        n = len(P)
        self.col = np.tile(np.asarray(base, np.float64), (n, 1))
        self.h = np.zeros(n)
        self.rough = np.full(n, rough)
        self.metal = np.zeros(n)

    def paint(self, mask, color, rough=None, height=None, metal=None):
        m = np.clip(mask, 0, 1)[:, None]
        self.col = self.col * (1 - m) + np.asarray(color) * m
        if rough is not None:
            self.rough = self.rough * (1 - m[:, 0]) + rough * m[:, 0]
        if height is not None:
            self.h = self.h + height * m[:, 0]
        if metal is not None:
            self.metal = self.metal * (1 - m[:, 0]) + metal * m[:, 0]

    def shade(self, factor):
        self.col = self.col * np.asarray(factor)[:, None] if np.ndim(factor) else self.col * factor

    def add_seam(self, d):
        g, s = seam(d)
        self.h = self.h + g
        self.col = self.col * s[:, None]


def arm_coords(P, H):
    """For points on the arms: distance along the arm and angle around it (0 = top in rest pose)."""
    ax = np.abs(P[:, 0])
    dy = P[:, 1] - H['arm_y']
    dz = P[:, 2] - H['arm_z']
    ang = np.arctan2(dy, dz)          # 0 at the top, +-pi at the bottom, + towards the back
    return ax, ang


def design_jacket(P, N, H, hero, cfg):
    if hero == 'girl15':
        return design_tee(P, N, H, hero, cfg)
    jp = jacket_parts(P, H, hero)
    base, trim, acc = hexc(cfg['jacket_color']), hexc(cfg['jacket_trim']), hexc(cfg['jacket_accent'])
    c = Canvas(P, base, 0.78 if hero == 'girl' else 0.88)
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    ax = np.abs(x)
    ang_torso = np.arctan2(x, -(y - H['spine_02'][1]))
    # fabric grain and gentle colour variation
    c.shade(1 + 0.05 * (fbm(P, 9, 3, 1) - 0.5) + 0.04 * (vnoise(P, 260, 3) - 0.5))
    c.h += 0.00012 * vnoise(P, 230, 5)
    arm_ax, arm_ang = arm_coords(P, H)
    # rib bands: collar, cuffs, hem
    rib_collar = jp['collar'] > 0.5
    rib_cuff = jp['cuff'] > 0.5
    rib_hem = jp['hem'] > 0.5
    rib_col = trim
    c.paint(rib_collar | rib_cuff | rib_hem, rib_col, rough=0.9)
    r_neck = np.hypot(x, y - H['neck'][1])
    c.h += ribs(np.arctan2(x, y - H['neck'][1]) * 0.07) * rib_collar
    c.h += ribs(arm_ang * 0.045) * rib_cuff
    c.h += ribs(ang_torso * 0.16) * rib_hem
    # band edges: seam where rib meets body
    for mask_soft in (jp['collar'], jp['cuff'], jp['hem']):
        d = (mask_soft - 0.5) * 0.02
        c.add_seam(np.where(np.abs(d) < 0.006, d, 1))
    if hero == 'girl':
        # two cream stripes in each rib band
        cut = jp['cut']
        hem_mid = H['hem_z'] + 0.025
        c.paint(rib_hem & (np.abs(np.abs(z - hem_mid) - 0.008) < 0.0035), acc)
        cuff_mid = H['cuff_x'] - 0.027
        c.paint(rib_cuff & (np.abs(np.abs(arm_ax - cuff_mid) - 0.008) < 0.0035), acc)
        c.paint(rib_collar & (np.abs(z - (cut + 0.019 + 0.35 * 0)) < 0.0035), acc)
        # racing stripes over the shoulders and down the top of the sleeves
        yc = H['arm_y'] - 0.004
        top = (N[:, 2] > 0.15) & (ax > 0.085) & ~rib_cuff & ~rib_collar
        d = np.abs(y - yc)
        stripe = top & (np.abs(d - 0.0125) < 0.0065)
        c.paint(stripe, acc, rough=0.7)
        # dino footprint on the back
        u = x
        v = z - (H['spine_02'][2] + 0.035)
        back = (N[:, 1] > 0.2) & (y > 0)
        sd = footprint_sdf(u, v, 1.0)
        c.paint(back & (sd < 0.006), trim, rough=0.55, height=0.0004)
        c.paint(back & (sd < 0.0), acc, rough=0.55)
        # front zip with a placket
        front = y < H['spine_02'][1]
        zx = np.abs(x)
        zip_ = front & (zx < 0.0045) & ~rib_hem & (z < jp['cut'] + 0.03)
        c.paint(front & (zx < 0.013) & ~rib_hem & ~rib_collar, base * 0.92)
        c.add_seam(np.where(front & ~rib_hem, zx - 0.013, 1))
        c.paint(zip_, hexc('#3c3f45'), rough=0.35, metal=0.6, height=0.0008)
        c.h += 0.0003 * (np.mod(z / 0.004, 1) < 0.5) * zip_
        pull = front & (zx < 0.006) & (np.abs(z - (jp['cut'] - 0.035)) < 0.012)
        c.paint(pull, hexc('#c9ccd2'), rough=0.3, metal=0.9, height=0.0015)
        # slanted welt pockets
        for sgn in (-1, 1):
            px, pz = sgn * 0.085, H['hem_z'] + 0.11
            t = np.array([0.35 * sgn, 1.0]) / np.hypot(0.35, 1)
            du, dv = x - px, z - pz
            along = du * t[0] + dv * t[1]
            across = -du * t[1] + dv * t[0]
            welt = front & (np.abs(along) < 0.06) & (np.abs(across) < 0.006)
            c.paint(welt, base * 0.8, height=0.0006)
            c.paint(front & (np.abs(along) < 0.06) & (np.abs(across) < 0.0012), base * 0.35, height=-0.001)
        # armhole seams and a yoke seam
        c.add_seam(np.where(arm_ax > 0.12, arm_ax - (H['shoulder_x'] + 0.025), 1))
    else:
        # hoodie: hood with a light lining, drawstrings, kangaroo pocket, sleeve bands, claw marks on the back
        hood = hood_field(P, H)
        hood_in = hood > 0.02
        nz = H['neck'][2]
        t = (nz + 0.03 - z) / 0.25
        u = np.abs(x) / 0.175
        lining = hood_in & (t < 0.05 + 0.16 * np.sqrt(np.clip(1 - u ** 2, 0, 1))) & (y > H['spine_03'][1] + 0.045)
        c.paint(lining, hexc('#e9e9ec'), rough=0.9)
        c.add_seam(np.where(hood_in, np.abs(x), 1))                       # centre seam of the hood
        edge = (hood > 0.005) & (hood < 0.35)
        c.shade(1 - 0.35 * edge)                                          # shadowed rim of the hood
        c.add_seam(np.where(hood_in & (t < 0.3), t - 0.22, 1) * 0.25)
        # drawstrings
        front = y < H['spine_03'][1] - 0.02
        for sgn in (-1, 1):
            sx_ = sgn * 0.036
            cord = front & (np.abs(x - sx_) < 0.0035) & (z < jp['cut'] - 0.0) & (z > jp['cut'] - 0.15)
            c.paint(cord, hexc('#f2f2f2'), rough=0.85, height=0.0012)
            tip = front & (np.abs(x - sx_) < 0.0045) & (z < jp['cut'] - 0.135) & (z > jp['cut'] - 0.16)
            c.paint(tip, acc, rough=0.5, height=0.0014)
        # kangaroo pocket
        zb, zt = H['hem_z'] + 0.05, H['hem_z'] + 0.19
        hw = 0.125 - 0.035 * np.clip((z - zb) / (zt - zb), 0, 1)
        pk = front & (ax < hw) & (z > zb) & (z < zt)
        c.paint(pk, base * 0.96, height=0.0006)
        edge_d = np.minimum(np.minimum(hw - ax, z - zb), zt - z)
        c.add_seam(np.where(pk, edge_d - 0.004, 1))
        c.paint(pk & (hw - ax < 0.003) & (z > zb + 0.03), base * 0.3, height=-0.001)  # pocket openings
        # yellow bands round the upper arms
        for mid in (H['shoulder_x'] + 0.10, H['shoulder_x'] + 0.135) if cfg.get('claws', True) else ():
            c.paint((np.abs(arm_ax - mid) < 0.0085) & ~rib_cuff, acc, rough=0.6)
        # claw marks on the back
        back = (N[:, 1] > 0.2) & (y > 0)
        u, v = x, z - (H['spine_01'][2] + 0.075)
        if cfg.get('claws', True):
            cm = claw_sdf(u, v)
            c.paint(back & (cm < 0.004), trim * 0.7, rough=0.55, height=0.0004)
            c.paint(back & (cm < 0.0), acc, rough=0.55)
        else:
            # a small faded print on the chest instead: a circle with a wave through it
            fr = (N[:, 1] < -0.3) & (y < 0)
            u, v = x - 0.075, z - (H['spine_03'][2] - 0.005)
            r = np.hypot(u, v)
            ring = (np.abs(r - 0.022) < 0.0025) | ((r < 0.022) & (np.abs(v - 0.006 * np.sin(u / 0.006)) < 0.0022))
            c.paint(fr & ring & ~(jp['collar'] > 0.5), acc * 0.9, rough=0.7)
        c.add_seam(np.where(arm_ax > 0.12, arm_ax - (H['shoulder_x'] + 0.04), 1))
    return c


def design_tee(P, N, H, hero, cfg):
    """An oversized cotton tee: crew-neck rib, folded hems with twin stitching, shoulder and side seams, and a
    faded sunset print on the back."""
    jp = jacket_parts(P, H, hero)
    base, acc = hexc(cfg['jacket_color']), hexc(cfg['jacket_accent'])
    c = Canvas(P, base, 0.9)
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    c.shade(1 + 0.06 * (fbm(P, 7, 3, 2) - 0.5) + 0.03 * (vnoise(P, 300, 4) - 0.5))
    c.h += 0.0001 * vnoise(P, 400, 6)
    arm_ax, arm_ang = arm_coords(P, H)
    collar = jp['collar'] > 0.5
    c.paint(collar, base * 0.93, rough=0.92)
    c.h += ribs(np.arctan2(x, y - H['neck'][1]) * 0.07, 0.003, 0.0003) * collar
    c.add_seam(np.where(np.abs(jp['collar'] - 0.5) < 0.3, (jp['collar'] - 0.5) * 0.02, 1))
    for m, coord in ((jp['cuff'], arm_ax - (H['cuff_x'] - H['cuff_band'])), (jp['hem'], z - (H['hem_z'] + H['hem_band']))):
        band = m > 0.5
        c.paint(stitches(coord + 0.004, arm_ang * 0.05 + z if m is jp['cuff'] else x + y, 0.0025) * (np.abs(coord) < 0.012),
                base * 0.72)
        c.add_seam(np.where(np.abs(coord) < 0.006, coord, 1))
        c.shade(1 - 0.05 * band)
    # shoulder seam along the top of the shoulders, armhole seam, side seams
    top = (N[:, 2] > 0.2) & (arm_ax > 0.06) & (arm_ax < H['shoulder_x'] + 0.04)
    c.add_seam(np.where(top, y - H['arm_y'], 1))
    c.add_seam(np.where(arm_ax > 0.1, arm_ax - (H['shoulder_x'] + 0.045), 1))
    side = (np.abs(x) > 0.08) & (arm_ax < H['shoulder_x'] + 0.03) & (z < H['arm_z'] - 0.06)
    c.add_seam(np.where(side, y - H['spine_02'][1], 1))
    # sunset print on the upper back: a disc in warm bands, cut by horizontal gaps in its lower half
    back = (N[:, 1] > 0.25) & (y > 0) & (jp['collar'] < 0.5)
    u, v = x, z - (H['spine_03'][2] - 0.02)
    r = np.hypot(u, v)
    disc = back & (r < 0.075)
    t = np.clip((v + 0.075) / 0.15, 0, 1)
    warm = hexc('#ffb347') * t[:, None] + hexc('#ff6f91') * (1 - t[:, None])
    gaps = (v < 0.0) & (np.mod((v + 0.075) / 0.016, 1) < 0.28)
    print_mask = disc & ~gaps
    worn = 0.82 + 0.18 * fbm(P, 60, 2, 9)
    c.paint(print_mask * worn, warm, rough=0.7, height=0.0002)
    c.paint(back & (np.abs(v + 0.093) < 0.0035) & (np.abs(u) < 0.075), hexc('#ff6f91') * 0.9, rough=0.7)
    return c


def footprint_sdf(u, v, s=1.0):
    """Signed distance (m) of a three-toed dinosaur track (about 19 cm tall), heel at the bottom."""
    def capsule(u, v, a, b, r0, r1):
        pa = np.stack([u - a[0], v - a[1]], -1)
        ba = np.array([b[0] - a[0], b[1] - a[1]])
        h = np.clip((pa @ ba) / (ba @ ba), 0, 1)
        d = np.linalg.norm(pa - h[..., None] * ba, axis=-1)
        return d - (r0 + (r1 - r0) * h)
    heel = (0.0, -0.055)
    d = np.hypot(u / 1.0, (v - heel[1]) / 1.15) - 0.03
    for tip in ((0.0, 0.085), (-0.062, 0.055), (0.062, 0.055)):
        d = np.minimum(d, capsule(u, v, (0.0, -0.035), tip, 0.022, 0.006))
    return d


def claw_sdf(u, v):
    """Three slanted claw slashes, about 16 cm across."""
    d = np.full(u.shape, 1.0)
    a = math.radians(-24)
    ca, sa = math.cos(a), math.sin(a)
    for k in (-1, 0, 1):
        du, dv = u - k * 0.045, v - k * 0.006
        x = du * ca + dv * sa
        y = -du * sa + dv * ca
        half_len = 0.075
        w = 0.011 * np.clip(1 - (y / half_len) ** 2, 0, 1) ** 0.6
        dd = np.maximum(np.abs(x) - w, np.abs(y) - half_len)
        d = np.minimum(d, dd)
    return d


def leg_coords(P, H):
    """For points on the legs: angle around the leg (0 = front, +pi/2 = outer side)."""
    side = np.sign(P[:, 0])
    t = np.clip((H['thigh_l'][2] - P[:, 2]) / (H['thigh_l'][2] - H['ankle_z']), 0, 1)
    yc = H['thigh_l'][1] * (1 - t) + H['ankle_y'] * t - 0.01
    lx = np.abs(P[:, 0]) - H['leg_x']
    ang = np.arctan2(lx, -(P[:, 1] - yc))
    return ang, side, lx


def design_jeans(P, N, H, hero, cfg):
    """Light-wash wide jeans: twill, fades on the thighs and knees, gold top-stitching, back pockets, belt loops."""
    base, gold = hexc(cfg['trousers_color']), hexc(cfg['trousers_accent'])
    c = Canvas(P, base, 0.88)
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    ang, side, lx = leg_coords(P, H)
    r_leg = 0.075
    twill = np.mod((z * 1.0 + ang * r_leg * 0.6) / 0.0028, 1.0)
    c.shade(0.94 + 0.12 * (twill < 0.5) * (0.6 + 0.4 * vnoise(P, 500, 3)))
    c.h += 0.00012 * (twill < 0.5)
    # fades: lighter on the front of the thighs and the knees, darker in the creases
    front = np.cos(np.clip(ang, -np.pi, np.pi)) * 0.5 + 0.5
    thigh = smoothstep(H['knee_z'] - 0.05, H['knee_z'] + 0.2, z) * (1 - smoothstep(H['waist_z'] - 0.12, H['waist_z'] - 0.03, z))
    knee = np.exp(-((z - H['knee_z']) / 0.06) ** 2)
    fade = (0.55 * thigh + 0.35 * knee) * front ** 2 * (0.7 + 0.6 * fbm(P, 14, 3, 31))
    c.col = c.col * (1 - 0.45 * fade[:, None]) + hexc('#c6d6e6') * (0.45 * fade[:, None])
    c.shade(1 + 0.08 * (fbm(P, 25, 3, 33) - 0.5))
    for a0 in (np.pi / 2, -np.pi / 2):
        d = (ang - a0) * r_leg
        live = z < H['waist_z'] - 0.03
        c.add_seam(np.where(live, d, 1))
        c.paint(stitches(d, z, 0.0035) * live, gold, rough=0.7)
    wb = z > H['waist_z'] - 0.035
    c.paint(wb, base * 0.95)
    d = z - (H['waist_z'] - 0.035)
    c.add_seam(np.where(np.abs(d) < 0.01, d, 1))
    c.paint(stitches(d - 0.004, x + y, 0.0) * wb, gold)
    # back pockets with gold stitching
    back = y > H['pelvis'][1] + 0.02
    for sgn in (-1, 1):
        px = sgn * 0.07
        pz0, pz1 = H['pelvis'][2] - 0.14, H['pelvis'][2] - 0.025
        hwid = 0.048 - 0.008 * np.clip((pz1 - z) / (pz1 - pz0), 0, 1)
        pk = back & (np.abs(x - px) < hwid) & (z > pz0 - 0.012 * (1 - np.abs(x - px) / 0.05)) & (z < pz1)
        c.paint(pk, base * 1.03, height=0.0005)
        ed = np.minimum(hwid - np.abs(x - px), np.minimum(z - pz0, pz1 - z))
        c.add_seam(np.where(pk, ed - 0.002, 1))
        c.paint(stitches(ed, x + z, 0.004) * pk, gold)
    # belt loops
    for a_ in (-2.6, -1.4, 1.4, 2.6):
        loop = (np.abs(np.arctan2(x, -(y - H['pelvis'][1])) - a_) < 0.06) & wb
        c.paint(loop, base * 0.85, height=0.001)
    # hem: a narrow stitched fold, a little frayed
    hz = H['trouser_hem_z']
    d = z - (hz + 0.014)
    c.add_seam(np.where(np.abs(d) < 0.008, d, 1))
    c.paint(stitches(d, ang * r_leg, 0.0) * (np.abs(d) < 0.004), gold)
    c.paint((z < hz + 0.004) * (vnoise(P, 900, 5) > 0.5), hexc('#dfe7ef'))
    return c


def design_trousers(P, N, H, hero, cfg):
    if hero == 'girl15':
        return design_jeans(P, N, H, hero, cfg)
    base, accent = hexc(cfg['trousers_color']), hexc(cfg['trousers_accent'])
    c = Canvas(P, base, 0.85)
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    c.shade(1 + 0.05 * (fbm(P, 8, 3, 11) - 0.5))
    twill = np.mod((z + x * 0.5 + y * 0.5) / 0.0035, 1.0)
    c.h += 0.00015 * (twill < 0.5)
    ang, side, lx = leg_coords(P, H)
    r_leg = 0.07
    # side and inner seams with top-stitching
    for a0 in (np.pi / 2, -np.pi / 2):
        d = (ang - a0) * r_leg
        c.add_seam(np.where(z < H['waist_z'] - 0.03, d, 1))
        c.paint(stitches(d, z, 0.004) * (z < H['waist_z'] - 0.03), accent if hero == 'girl' else base * 1.25)
    # waistband and belt loops (mostly under the jacket)
    wb = z > H['waist_z'] - 0.03
    c.paint(wb, base * 0.9)
    c.add_seam(np.where(np.abs(z - (H['waist_z'] - 0.03)) < 0.01, z - (H['waist_z'] - 0.03), 1))
    # hem: a turned-up cuff
    hz = H['trouser_hem_z']
    cuff = z < hz + 0.032
    c.paint(cuff, base * (1.12 if hero == 'girl' else 1.18))
    c.add_seam(np.where(np.abs(z - (hz + 0.032)) < 0.01, z - (hz + 0.032), 1))
    c.paint(stitches(z - (hz + 0.032), ang * r_leg, 0.0035) * (z < hz + 0.05), base * 0.7)
    if hero == 'girl':
        # cargo pockets with flaps and a button
        cp = cargo_pocket(P, H)
        pocket = cp > 0.5
        zc = H['knee_z'] + 0.17
        c.paint(pocket, accent * 0.92)
        flap = pocket & (z > zc + 0.03)
        c.paint(flap, accent * 1.08, height=0.0008)
        c.add_seam(np.where(pocket, (cp - 0.5) * 0.02, 1))
        c.add_seam(np.where(pocket, z - (zc + 0.03), 1))
        btn = pocket & (np.hypot((ang - np.pi / 2) * r_leg, z - (zc + 0.045)) < 0.0055)
        c.paint(btn, hexc('#2b2b2b'), rough=0.4, height=0.0012)
        # articulated knees: two stitched seams across the front
        front = np.abs(ang) < 1.3
        for kz in (H['knee_z'] + 0.05, H['knee_z'] - 0.05):
            d = z - kz
            c.add_seam(np.where(front & (np.abs(d) < 0.01), d, 1))
            c.paint(stitches(d, ang * r_leg, 0.004) * front * (np.abs(d) < 0.01), accent)
    else:
        # chinos: back pockets, front crease, knee patches
        back = y > H['pelvis'][1] + 0.02
        for sgn in (-1, 1):
            px = sgn * 0.075
            pz0, pz1 = H['pelvis'][2] - 0.13, H['pelvis'][2] - 0.02
            pk = back & (np.abs(x - px) < 0.05) & (z > pz0) & (z < pz1)
            c.paint(pk, base * 0.95, height=0.0005)
            ed = np.minimum(np.minimum(0.05 - np.abs(x - px), z - pz0), pz1 - z)
            c.add_seam(np.where(pk, ed - 0.003, 1))
            c.paint(pk & (pz1 - z < 0.012), base * 0.88)
        crease = np.abs(ang) < 0.05
        c.paint(crease & (z < H['knee_z'] + 0.25) & (z > hz + 0.04), base * 1.07)
        if hero != 'boy':
            return c
        kp = (np.abs(ang) < 0.75) & (np.abs(z - (H['knee_z'] + 0.005)) < 0.055)
        c.paint(kp, accent, rough=0.8, height=0.0007)
        kd = np.minimum(0.75 - np.abs(ang), (0.055 - np.abs(z - (H['knee_z'] + 0.005))) / r_leg) * r_leg
        c.add_seam(np.where(kp, kd - 0.004, 1))
        c.paint(stitches(kd, z + ang * r_leg, 0.0045) * kp, base * 0.7)
    return c


def design_shoes(P, N, H, hero, cfg):
    upper, acc, sole_c, lace = (hexc(cfg[k]) for k in ('shoes_color', 'shoes_accent', 'shoes_sole', 'shoes_lace'))
    c = Canvas(P, upper, 0.55)
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    fx = np.abs(x) - H['leg_x']                 # + towards the outside
    fy = y                                        # - towards the toe
    c.shade(1 + 0.03 * (fbm(P, 30, 2, 21) - 0.5))
    sz = H['sole_z']
    sole = z < sz + 0.0005
    c.paint(sole, sole_c, rough=0.7)
    c.paint(z < 0.006, hexc('#b9bcc2'), rough=0.8)                       # outsole
    c.h += 0.0004 * (np.mod(fy / 0.007, 1) < 0.5) * sole * (z > 0.008) * (z < sz - 0.004)   # sidewall ribs
    c.add_seam(np.where(np.abs(z - sz) < 0.006, z - sz - 0.0005, 1))
    # toe cap
    toe = (fy < H['ankle_y'] - 0.135) & ~sole
    c.paint(toe, upper * {'girl': 0.9, 'girl15': 0.97, 'boy15': 1.15}.get(hero, 1.25))
    c.add_seam(np.where(~sole & (np.abs(fy - (H['ankle_y'] - 0.135)) < 0.01), fy - (H['ankle_y'] - 0.135), 1))
    # side stripe, both sides
    a = math.radians(32)
    sx = (fy - (H['ankle_y'] - 0.04)) * math.cos(a) + (z - 0.055) * math.sin(a)
    sideways = np.abs(N[:, 0]) > 0.35
    stripe = sideways & ~sole & (np.abs(sx) < 0.011) & (z < H['shoe_top_z'] - 0.015)
    c.paint(stripe, acc, rough=0.5, height=0.0005)
    # laces over the instep
    top = (N[:, 2] > 0.45) & ~sole & (np.abs(fx) < 0.024) & (fy > H['ankle_y'] - 0.13) & (fy < H['ankle_y'] - 0.02)
    c.paint(top, upper * 0.85)
    bars = top & (np.abs(fx) < 0.018) & (np.mod(fy / 0.014, 1) < 0.42)
    c.paint(bars, lace, rough=0.8, height=0.0012)
    # padded collar and heel tab
    collar = z > H['shoe_top_z'] - 0.012
    c.paint(collar & ~sole, acc * 0.85 if BASE[hero] == 'girl' else upper * 0.7, rough=0.8)
    heel = (fy > H['ankle_y'] + 0.02) & (z > H['shoe_top_z'] - 0.045) & (np.abs(fx) < 0.012)
    c.paint(heel, acc, rough=0.5, height=0.0006)
    if cfg.get('socks'):
        sock = z > H['shoe_top_z'] + 0.003
        ang = np.arctan2(fx, -(fy - H['ankle_y']))
        c.paint(sock, hexc(cfg['socks']), rough=0.95)
        c.h += ribs(ang * 0.04, 0.0035, 0.0004) * sock
        c.shade(1 - 0.06 * sock * (z > H['shoe_cut_z'] - 0.018))
        c.add_seam(np.where(sock & (np.abs(z - (H['shoe_cut_z'] - 0.018)) < 0.006), z - (H['shoe_cut_z'] - 0.018), 1))
    return c


def texture_garment(obj, design, H, hero, cfg, size, sheen):
    pack_uvs(obj)
    pos, nrm, ao, mask = bake_maps(obj, size)
    idx = np.where(mask)
    P, N = pos[idx], nrm[idx]
    c = design(P, N, H, hero, cfg)
    occl = 0.55 + 0.45 * np.clip(ao[idx], 0, 1) ** 0.8
    col = np.zeros((size, size, 3))
    col[idx] = c.col * occl[:, None]
    hgt = np.zeros((size, size))
    hgt[idx] = c.h
    mr = np.zeros((size, size, 3))
    mr[idx] = np.stack([np.ones(len(P)), c.rough, c.metal], -1)
    col = dilate(col, mask, 12)
    mr = dilate(mr, mask, 12)
    hgt = dilate(hgt, mask, 3)
    posd = dilate(pos, mask, 3)
    nmap = height_to_normal(hgt, posd, mask)
    nmap = dilate(nmap, dilate(mask.astype(np.float32), mask, 3) > 0.5, 9)
    name = f'{hero}_{obj.name.lower()}'
    ci = save_image(to_srgb(col), name + '_color')
    ni = save_image(nmap, name + '_normal', 'Non-Color')
    mi = save_image(mr, name + '_mr', 'Non-Color')
    obj.data.materials.clear()
    obj.data.materials.append(pbr_material(obj.name, ci, ni, mi, sheen=sheen))


def pbr_material(name, col_img, nrm_img=None, mr_img=None, rough=0.8, metal=0.0, sheen=0.0, normal_strength=1.0,
                 rough_channel='Green'):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = col_img
    nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    if nrm_img is not None:
        tn = nt.nodes.new('ShaderNodeTexImage')
        tn.image = nrm_img
        tn.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = normal_strength
        nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    if mr_img is not None:
        tm = nt.nodes.new('ShaderNodeTexImage')
        tm.image = mr_img
        tm.image.colorspace_settings.name = 'Non-Color'
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(tm.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs[rough_channel], b.inputs['Roughness'])
        if rough_channel == 'Green':
            nt.links.new(sep.outputs['Blue'], b.inputs['Metallic'])
        else:
            b.inputs['Metallic'].default_value = metal
    else:
        b.inputs['Roughness'].default_value = rough
        b.inputs['Metallic'].default_value = metal
    if sheen:
        b.inputs['Sheen Weight'].default_value = sheen
        b.inputs['Sheen Roughness'].default_value = 0.6
    m.use_backface_culling = True
    return m


# --- skin, eyes, hair ---------------------------------------------------------------------------------

def load_scaled(path, name, size, colorspace):
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = colorspace
    if img.size[0] > size:
        img.scale(size, size)
    a = img_array(img)
    bpy.data.images.remove(img)
    return save_image(a[..., :3], name, colorspace)


def young_skin(a):
    """The female base texture made plainer and younger: lighter and less orange, the grey-blue eye shadow and
    most of the lipstick taken out of the face (texture rows run bottom-up)."""
    h, w = a.shape[:2]
    rgb = a[..., :3].astype(np.float64)
    L = rgb @ np.array([0.2126, 0.7152, 0.0722])
    rgb = rgb * 0.78 + L[..., None] * 0.22                    # less saturated
    rgb = rgb * np.array([1.18, 1.16, 1.14])                   # lighter
    yy, xx = np.mgrid[0:h, 0:w]
    ty = (h - 1 - yy) / h                                      # 0 at the top of the image
    tx = xx / w
    skin_ref = np.median(rgb[int(h * (1 - 0.235)), int(w * 0.20):int(w * 0.30)], axis=0)
    for ex in (0.122, 0.235):
        d = np.hypot((tx - ex) / 0.055, (ty - 0.176) / 0.04)
        fall = 1 - smoothstep(0.6, 1.0, d)
        sat = rgb.max(-1) - rgb.min(-1)
        grey = np.clip(1 - sat / max(skin_ref.max() - skin_ref.min(), 1e-3), 0, 1)
        k = (fall * np.clip(grey * 1.4, 0, 1) * 0.8)[..., None]
        rgb = rgb * (1 - k) + skin_ref * k
    d = np.hypot((tx - 0.186) / 0.04, (ty - 0.262) / 0.022)
    k = ((1 - smoothstep(0.5, 1.0, d)) * 0.55)[..., None]
    lip = skin_ref * np.array([1.02, 0.86, 0.84])
    rgb = rgb * (1 - k) + lip * k
    out = a.copy()
    out[..., :3] = np.clip(rgb, 0, 1)
    return out


def head_materials(hero, cfg, body, eyes, brows, hair):
    if cfg.get('skin_young') and BASE[hero] == 'girl':
        img = bpy.data.images.load(os.path.join(BODY_TEX, cfg['skin']))
        img.colorspace_settings.name = 'sRGB'
        skin = save_image(young_skin(img_array(img))[..., :3], f'{hero}_skin_color', 'sRGB')
        bpy.data.images.remove(img)
    elif cfg.get('skin_young'):
        img = bpy.data.images.load(os.path.join(BODY_TEX, cfg['skin']))
        img.colorspace_settings.name = 'sRGB'
        a = img_array(img)
        rgb = a[..., :3] @ np.eye(3)
        L = rgb @ np.array([0.2126, 0.7152, 0.0722])
        a[..., :3] = np.clip((rgb * 0.8 + L[..., None] * 0.2) * np.array([1.12, 1.10, 1.09]), 0, 1)
        skin = save_image(a[..., :3], f'{hero}_skin_color', 'sRGB')
        bpy.data.images.remove(img)
    else:
        skin = load_scaled(os.path.join(BODY_TEX, cfg['skin']), f'{hero}_skin_color', 2048, 'sRGB')
    skin_n = load_scaled(os.path.join(BODY_TEX, cfg['skin_normal']), f'{hero}_skin_normal', 1024, 'Non-Color')
    skin_r = load_scaled(os.path.join(BODY_TEX, cfg['skin_rough']), f'{hero}_skin_rough', 1024, 'Non-Color')
    body.data.materials.clear()
    body.data.materials.append(pbr_material('Skin', skin, skin_n, skin_r, rough_channel='Green'))
    eye = load_scaled(os.path.join(BODY_TEX, 'T_Eye_Brown.png'), f'{hero}_eye_color', 256, 'sRGB')
    if cfg.get('skin_young'):
        # a bigger iris (younger), and the whites a little greyer: at a distance bright whites around a small
        # iris read as staring eyes
        a = img_array(eye)[..., :3]
        h, w = a.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w]
        cy, cx = (h - 1) / 2, (w - 1) / 2
        r = np.hypot(yy - cy, xx - cx) / w
        k = np.where(r < 0.15, 1 / 1.28, 1.0)
        k = np.where((r >= 0.15) & (r < 0.19), 1 / 1.28 + (r - 0.15) / 0.04 * (1 - 1 / 1.28), k)
        sy = np.clip(np.round(cy + (yy - cy) * k), 0, h - 1).astype(int)
        sx = np.clip(np.round(cx + (xx - cx) * k), 0, w - 1).astype(int)
        a = a[sy, sx]
        L = a.max(-1, keepdims=True)
        a = a * np.where(L > 0.6, 0.85, 1.0)
        eye = save_image(a, f'{hero}_eye_color', 'sRGB')
    eye_n = load_scaled(os.path.join(BODY_TEX, 'T_Eye_Normal.png'), f'{hero}_eye_normal', 256, 'Non-Color')
    eyes.data.materials.clear()
    eyes.data.materials.append(pbr_material('Eyes', eye, eye_n, rough=0.3 if cfg.get('skin_young') else 0.12))
    # hair: the source texture is grey; map it onto a dark-to-light gradient of the hero's hair colour
    src = bpy.data.images.load(os.path.join(HAIR_TEX, cfg['hair_tex'] + '_BaseColor.png'))
    src.scale(1024, 1024)
    a = img_array(src)[..., :3]
    bpy.data.images.remove(src)
    L = a @ np.array([0.2126, 0.7152, 0.0722])
    lo, hi = np.percentile(L, 3), np.percentile(L, 97)
    t = np.clip((L - lo) / (hi - lo), 0, 1) ** 1.15
    dark, light = hexc(cfg['hair_dark']), hexc(cfg['hair_light'])
    col = dark * (1 - t[..., None]) + light * t[..., None]
    hair_c = save_image(to_srgb(col), f'{hero}_hair_color')
    hair_n = load_scaled(os.path.join(HAIR_TEX, cfg['hair_tex'] + '_Normal.png'), f'{hero}_hair_normal', 1024, 'Non-Color')
    hm = pbr_material('Hair', hair_c, hair_n, rough=0.55, sheen=0.0)
    hm.use_backface_culling = False
    for o in (hair, brows):
        o.data.materials.clear()
        o.data.materials.append(hm)
    if cfg.get('brow_color'):
        bc = save_image(to_srgb(np.tile(hexc(cfg['brow_color']), (4, 4, 1))), f'{hero}_brow_color')
        bm_ = pbr_material('Brows', bc, rough=0.8)
        bm_.use_backface_culling = False
        brows.data.materials.clear()
        brows.data.materials.append(bm_)


# --- pistol ---------------------------------------------------------------------------------------------

def make_part(name, build, mat):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    build(bm)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    me.materials.append(mat)
    return o


def box_part(name, lo, hi, bevel, mat, segments=3, rot_y=0.0, pivot=(0, 0, 0)):
    def build(bm):
        res = bmesh.ops.create_cube(bm, size=1.0)
        lo_, hi_ = Vector(lo), Vector(hi)
        S = Matrix.Diagonal((*(hi_ - lo_), 1.0))
        bmesh.ops.transform(bm, matrix=Matrix.Translation((lo_ + hi_) / 2) @ S, verts=bm.verts[:])
        bmesh.ops.bevel(bm, geom=bm.verts[:] + bm.edges[:], offset=bevel, segments=segments, affect='EDGES',
                        profile=0.5, clamp_overlap=True)
        if rot_y:
            R = Matrix.Translation(pivot) @ Matrix.Rotation(rot_y, 4, 'Y') @ Matrix.Translation(-Vector(pivot))
            bmesh.ops.transform(bm, matrix=R, verts=bm.verts[:])
    return make_part(name, build, mat)


def cyl_part(name, x0, x1, r, z, mat, segs=20, bevel=0.0015, hole=0.0):
    def build(bm):
        res = bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r, depth=x1 - x0)
        R = Matrix.Translation(((x0 + x1) / 2, 0, z)) @ Matrix.Rotation(math.pi / 2, 4, 'Y')
        bmesh.ops.transform(bm, matrix=R, verts=bm.verts[:])
        if hole:
            front = max(bm.faces, key=lambda f: f.calc_center_median().x)
            ins = bmesh.ops.inset_region(bm, faces=[front], thickness=r - hole, depth=0)
            bmesh.ops.translate(bm, vec=(-0.012, 0, 0), verts=list(front.verts))
        bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2 and
                                  e.calc_face_angle(0) > 0.6], offset=bevel, segments=2, affect='EDGES', profile=0.5,
                        clamp_overlap=True)
    return make_part(name, build, mat)


def guard_part(name, mat):
    """The trigger guard: a rounded loop under the frame."""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = 0.0032
    cu.bevel_resolution = 1
    cu.resolution_u = 3
    sp = cu.splines.new('BEZIER')
    pts = [(0.068, 0, -0.016), (0.062, 0, -0.040), (0.028, 0, -0.047), (0.004, 0, -0.040), (-0.002, 0, -0.022)]
    sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = 'AUTO'
    o = bpy.data.objects.new(name, cu)
    bpy.context.collection.objects.link(o)
    activate(o)
    bpy.ops.object.convert(target='MESH')
    o = bpy.context.view_layer.objects.active
    o.data.materials.clear()
    o.data.materials.append(mat)
    return o


GRIP_RAKE = 0.30      # the grip leans back by this angle (rad)


def make_pistol():
    """A chunky, friendly blaster-style pistol, about 21 cm long. Local frame: +X barrel, +Z up, grip at the origin."""
    metal = bpy.data.materials.new('PistolMetal')
    metal.use_backface_culling = True
    metal.use_nodes = True
    b = metal.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*hexc('#4b525c'), 1)
    b.inputs['Metallic'].default_value = 0.85
    b.inputs['Roughness'].default_value = 0.32
    grip = bpy.data.materials.new('PistolGrip')
    grip.use_backface_culling = True
    grip.use_nodes = True
    b = grip.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*hexc('#24272c'), 1)
    b.inputs['Roughness'].default_value = 0.72
    orange = bpy.data.materials.new('PistolOrange')
    orange.use_backface_culling = True
    orange.use_nodes = True
    b = orange.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*hexc('#ff7417'), 1)
    b.inputs['Roughness'].default_value = 0.42
    parts = [
        box_part('slide', (-0.045, -0.0165, 0.0), (0.150, 0.0165, 0.044), 0.0065, metal),
        box_part('frame', (-0.030, -0.0145, -0.020), (0.135, 0.0145, 0.002), 0.0045, metal),
        box_part('grip', (-0.046, -0.0152, -0.118), (0.000, 0.0152, -0.006), 0.0085, grip, rot_y=GRIP_RAKE, pivot=(-0.02, 0, -0.01)),
        box_part('mag_base', (-0.050, -0.0165, -0.128), (0.004, 0.0165, -0.114), 0.004, orange, rot_y=GRIP_RAKE, pivot=(-0.02, 0, -0.01)),
        box_part('stripe_l', (-0.030, 0.0158, 0.019), (0.128, 0.0182, 0.030), 0.0012, orange, segments=2),
        box_part('stripe_r', (-0.030, -0.0182, 0.019), (0.128, -0.0158, 0.030), 0.0012, orange, segments=2),
        box_part('sight_rear', (-0.042, -0.012, 0.043), (-0.028, 0.012, 0.052), 0.002, metal, segments=2),
        box_part('sight_front', (0.128, -0.004, 0.043), (0.140, 0.004, 0.051), 0.002, orange, segments=2),
        box_part('trigger', (0.022, -0.0045, -0.034), (0.031, 0.0045, -0.004), 0.003, grip, segments=2, rot_y=-0.2, pivot=(0.026, 0, -0.004)),
        cyl_part('muzzle', 0.146, 0.166, 0.0135, 0.022, orange, hole=0.0065),
        guard_part('guard', metal),
    ]
    grip_centre = Vector(np.mean([v.co[:] for v in parts[2].data.vertices], axis=0))
    activate(parts[0])
    for p in parts:
        p.select_set(True)
    bpy.ops.object.join()
    pistol = bpy.context.view_layer.objects.active
    pistol.name = pistol.data.name = 'Pistol'
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=1e-6)
    bpy.ops.object.mode_set(mode='OBJECT')
    pistol.data.shade_smooth()
    pistol.data.set_sharp_from_angle(angle=math.radians(38))
    return pistol, Vector((0.167, 0.0, 0.022)), grip_centre


# --- toy blaster ------------------------------------------------------------------------------------------
# Kim 2026-11-21: "gör så att man skjuter nerfguns istället". A foam-dart toy in the style of the spring
# blasters every child knows, but no real model and no brand: bright orange body, blue grip, priming
# handle and drum, yellow barrel tip and trigger, a big round barrel. About 30 cm long, the grip where the
# pistol's was (attach_pistol fits it into the hand the same way). Materials are named Pistol* so
# minigames/kit.js hides it from Skeppsholmen on like the pistol.

def plastic(name, colour, rough=0.38):
    m = bpy.data.materials.new(name)
    m.use_backface_culling = True
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*hexc(colour), 1)
    b.inputs['Metallic'].default_value = 0.0
    b.inputs['Roughness'].default_value = rough
    return m


def make_blaster():
    """The toy blaster. Local frame as make_pistol: +X barrel, +Z up, grip at the origin."""
    orange = plastic('PistolBlasterOrange', '#ff6a10', 0.36)
    blue = plastic('PistolBlasterBlue', '#1f6fd6', 0.40)
    yellow = plastic('PistolBlasterYellow', '#ffd21a', 0.36)
    grey = plastic('PistolBlasterGrey', '#3a3f47', 0.55)
    parts = [
        # the body: a fat rounded shell over the hand, wider than the pistol
        box_part('body', (-0.060, -0.024, -0.004), (0.150, 0.024, 0.066), 0.014, orange, segments=4),
        box_part('grip', (-0.050, -0.017, -0.122), (0.004, 0.017, -0.002), 0.011, blue, rot_y=GRIP_RAKE, pivot=(-0.02, 0, -0.01)),
        box_part('grip_cap', (-0.056, -0.021, -0.132), (0.008, 0.021, -0.116), 0.006, orange, rot_y=GRIP_RAKE, pivot=(-0.02, 0, -0.01)),
        # the priming handle at the back, the top rail and the sight
        box_part('prime', (-0.098, -0.014, 0.030), (-0.056, 0.014, 0.062), 0.008, blue),
        box_part('rail', (-0.040, -0.011, 0.064), (0.118, 0.011, 0.078), 0.004, blue, segments=2),
        box_part('sight', (0.112, -0.005, 0.076), (0.126, 0.005, 0.090), 0.003, yellow, segments=2),
        # side stripes and the trigger
        box_part('stripe_l', (-0.040, 0.0225, 0.022), (0.140, 0.0262, 0.036), 0.0015, yellow, segments=2),
        box_part('stripe_r', (-0.040, -0.0262, 0.022), (0.140, -0.0225, 0.036), 0.0015, yellow, segments=2),
        box_part('trigger', (0.020, -0.0055, -0.036), (0.032, 0.0055, -0.004), 0.004, yellow, segments=2, rot_y=-0.2, pivot=(0.026, 0, -0.004)),
        # the drum of darts in front of the hand and the big barrel
        cyl_part('drum', 0.060, 0.122, 0.034, 0.030, blue, segs=24, bevel=0.004),
        cyl_part('barrel', 0.150, 0.232, 0.021, 0.030, orange, segs=24, bevel=0.002),
        cyl_part('ring', 0.180, 0.192, 0.0235, 0.030, blue, segs=24, bevel=0.0015),
        cyl_part('tip', 0.232, 0.250, 0.025, 0.030, yellow, segs=24, bevel=0.003, hole=0.0145),
        cyl_part('dart', 0.226, 0.236, 0.013, 0.030, grey, segs=16, bevel=0.002),
        guard_part('guard', orange),
    ]
    grip_centre = Vector(np.mean([v.co[:] for v in parts[1].data.vertices], axis=0))
    activate(parts[0])
    for p in parts:
        p.select_set(True)
    bpy.ops.object.join()
    blaster = bpy.context.view_layer.objects.active
    blaster.name = blaster.data.name = 'Pistol'
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=1e-6)
    bpy.ops.object.mode_set(mode='OBJECT')
    blaster.data.shade_smooth()
    blaster.data.set_sharp_from_angle(angle=math.radians(40))
    return blaster, Vector((0.252, 0.0, 0.030)), grip_centre


# --- posing for the pistol fit ---------------------------------------------------------------------------

UAL1 = os.path.expanduser('~/Projects/_assets/quaternius/ual1/extracted/Animation Library[Standard]/Godot/AnimationLibrary_Godot_Standard.glb')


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


def rest_local(bone):
    return bone.matrix_local if bone.parent is None else bone.parent.matrix_local.inverted() @ bone.matrix_local


def pose_like_runtime(arm, clip, frame):
    """Pose arm as three.js will with the UAL clip: each bone's local rotation set to the clip's absolute value,
    translations kept from this rig. Returns nothing; leaves arm posed."""
    before = set(bpy.data.objects)
    acts_before = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=UAL1, disable_bone_shape=True)
    new = [o for o in bpy.data.objects if o not in before]
    ual = next(o for o in new if o.type == 'ARMATURE')
    act = next(a for a in bpy.data.actions if a not in acts_before and a.name.startswith(clip))
    ual.animation_data_create()
    ual.animation_data.action = act
    if hasattr(ual.animation_data, 'action_slot') and act.slots:
        ual.animation_data.action_slot = act.slots[0]
    bpy.context.scene.frame_set(int(act.frame_range[0] + frame))
    bpy.context.view_layer.update()
    targets = {}
    for pb in ual.pose.bones:
        if pb.name != 'root' and not pb.name.startswith('DEF-'):
            continue
        L = rest_local(pb.bone) @ pb.matrix_basis
        targets[rigify_to_ue(pb.name)] = L.to_quaternion()
    for pb in arm.pose.bones:
        if pb.name not in targets:
            continue
        rl = rest_local(pb.bone)
        L = Matrix.Translation(rl.to_translation()) @ targets[pb.name].to_matrix().to_4x4()
        pb.matrix_basis = rl.inverted() @ L
    bpy.context.view_layer.update()
    for o in new:
        bpy.data.objects.remove(o)
    for a in list(bpy.data.actions):
        if a not in acts_before:
            bpy.data.actions.remove(a)


def attach_pistol(arm, pistol, muzzle_local, grip_centre, cfg):
    """Fit the grip into the right hand in the Pistol_Aim_Neutral pose (as the runtime plays it), barrel level
    along the hand's heading, and parent the pistol to hand_r. Returns the Muzzle empty."""
    arm.data.pose_position = 'POSE'
    pose_like_runtime(arm, 'Pistol_Aim_Neutral', 0)
    M = arm.matrix_world
    pb = arm.pose.bones

    def head(n):
        return np.array(M @ pb[n].head)
    fingers = ('index', 'middle', 'ring', 'pinky')
    ring = np.mean([head(f'{f}_{k}_r') for f in fingers for k in ('01', '02', '03')], axis=0)
    palm = (head('hand_r') + head('middle_01_r')) / 2
    centre = ring + cfg.get('grip_shift', 0.35) * (palm - ring)
    hand_dir = head('middle_01_r') - head('hand_r')
    x_ax = np.array([hand_dir[0], hand_dir[1], 0.0])
    x_ax /= np.linalg.norm(x_ax)
    rot = Matrix.Rotation(cfg.get('pistol_yaw', 0.0), 3, 'Z') @ Matrix.Rotation(cfg.get('pistol_pitch', 0.0), 3, Vector(np.cross(x_ax, (0, 0, 1))))
    x_ax = np.array(rot @ Vector(x_ax))
    z_ax = np.array([0.0, 0.0, 1.0]) - x_ax * x_ax[2]
    z_ax /= np.linalg.norm(z_ax)
    y_ax = np.cross(z_ax, x_ax)
    R = Matrix((x_ax, y_ax, z_ax)).transposed()
    knuckles = head('index_01_r') - head('pinky_01_r')
    knuckles /= np.linalg.norm(knuckles)
    grip_axis = np.array(R @ Vector((math.sin(GRIP_RAKE), 0, math.cos(GRIP_RAKE))))
    print(f'  pistol: knuckle line vs grip axis {math.degrees(math.acos(np.clip(knuckles @ grip_axis, -1, 1))):.1f} deg')
    loc = Vector(centre) - R @ grip_centre + R @ Vector(cfg.get('grip_offset', (0, 0, 0)))
    W = Matrix.Translation(loc) @ R.to_4x4()
    pistol.parent = arm
    pistol.parent_type = 'BONE'
    pistol.parent_bone = 'hand_r'
    bpy.context.view_layer.update()
    pistol.matrix_world = W
    bpy.context.view_layer.update()
    muzzle = bpy.data.objects.new('Muzzle', None)
    muzzle.empty_display_type = 'ARROWS'
    muzzle.empty_display_size = 0.03
    bpy.context.collection.objects.link(muzzle)
    muzzle.parent = pistol
    muzzle.location = muzzle_local
    muzzle.rotation_euler = (0, 0, math.pi / 2)    # local -Y (glTF +Z) out of the barrel
    for p in arm.pose.bones:
        p.matrix_basis = Matrix()
    bpy.context.view_layer.update()
    return muzzle


# --- export ----------------------------------------------------------------------------------------------

def export(hero, arm, tag=None):
    objs = [arm] + [o for o in bpy.data.objects if o.type in ('MESH', 'EMPTY') and o.name != 'BodyProxy']
    for o in bpy.context.view_layer.objects:
        o.select_set(o in objs)
    bpy.context.view_layer.objects.active = arm
    path = os.path.join(CACHE, f'hero_{hero}_{tag}.glb') if tag else os.path.join(OUT, f'hero_{hero}.glb')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_animations=False, export_skins=True,
        export_morph=False, export_image_format='WEBP', export_image_quality=88, export_yup=True,
        export_apply=False, export_cameras=False, export_lights=False, export_extras=False,
        export_vertex_color='NONE', export_def_bones=False, export_leaf_bone=False,
        export_rest_position_armature=True, export_tangents=False)
    print(f'  wrote {path} ({os.path.getsize(path) / 1e6:.2f} MB)')
    return path


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    names = [a for a in argv if a in HEROES] or list(HEROES)
    opts = dict(a.split('=', 1) for a in argv if '=' in a)
    os.makedirs(TEX, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    for hero in names:
        cfg = dict(HEROES[hero])
        if 'hair' in opts:
            cfg['hair'] = opts['hair']
        print(f'== {hero}')
        reset()
        arm, body, eyes, brows, hair = load_character(cfg)
        scale_head([body, eyes, brows, hair], arm, cfg['head_scale'])
        if 'reshape' in cfg:
            reshape_body(arm, [body, eyes, brows, hair], cfg['reshape'], cfg['stature'], body)
            soften_face(body, eyes, brows, arm, cfg['face'])
            smooth_normals(body)
        H = landmarks(arm, hero, cfg)
        arm.data.pose_position = 'REST'
        garments = build_clothes(hero, arm, body, H)
        head_materials(hero, cfg, body, eyes, brows, hair)
        setup_cycles(4)
        texture_garment(garments['Jacket'], design_jacket, H, hero, cfg, 1024, sheen=0.0)
        texture_garment(garments['Trousers'], design_trousers, H, hero, cfg, 1024, sheen=0.0)
        texture_garment(garments['Shoes'], design_shoes, H, hero, cfg, 512, sheen=0.0)
        # the old pistol stays in the file as OldPistol / OldMuzzle (?vapen=pistol in the game), the toy
        # blaster is Pistol / Muzzle, so the runtime finds the muzzle as before
        pistol, muzzle_local, grip_centre = make_pistol()
        old_muzzle = attach_pistol(arm, pistol, muzzle_local, grip_centre, cfg)
        pistol.name = pistol.data.name = 'OldPistol'
        old_muzzle.name = 'OldMuzzle'
        blaster, b_muzzle, b_grip = make_blaster()
        attach_pistol(arm, blaster, b_muzzle, b_grip, cfg)
        arm.data.pose_position = 'POSE'
        tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'}
        print('  triangles', tris, 'total', sum(tris.values()))
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(CACHE, f'heroes_{hero}{"_" + opts["tag"] if "tag" in opts else ""}.blend'))
        export(hero, arm, opts.get('tag'))


if __name__ == '__main__':
    main()
