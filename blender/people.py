"""Build the pedestrians of Dinostaden (tourists, locals, shopkeepers, elderly people and children) from
Quaternius's CC0 Universal Base Characters, dressed the way blender/heroes.py dresses the heroes.

    blender -b --factory-startup -P blender/people.py                  # every variant
    blender -b --factory-startup -P blender/people.py -- p03 p07       # some variants

Reads ~/Projects/_assets/quaternius/base-characters (bodies, hairstyles, textures) and reuses heroes.py for the
garments (body copies cut to their region, relaxed and pushed out from a smoothed proxy, rims, hidden body
faces deleted) and its texture tools (Cycles bake of position, normal and AO, fabric computed in numpy).

What differs from the heroes, so that nobody reads as a copy of them:
  * adult heads (head_scale 1.0) except the children (1.2), three skin tones (light, medium as a blend, dark),
    all six hairstyles and a beard, grey and white hair for the elderly;
  * garment lines per person: short or long sleeves, shorts or trousers; a belly for some builds;
  * own fabric designs: plain, stripes, check, knit, apron over a blouse or shirt, zip, buttons; plus a cap,
    a beanie or a backpack;
  * height is not baked in: the game scales each instance (the children's base scale is in people.json).

Light for a crowd: each person is ONE skinned mesh with ONE material (one draw call, one shadow draw). The
garment, skin, hair and eye textures are packed into a 1024 px atlas (colour, normal and roughness/metal),
the meshes are decimated to about 7000 triangles and joined. The skeleton is the source's, untouched (bones,
names and rest pose as in hero_girl.glb / hero_boy.glb), so the people's clips are retargeted on the heroes'
skeletons (tools/anims/build_people_clips.py).

Writes web/public/assets/people/<id>.glb and web/public/assets/people/people.json (variants, roles, sizes).
Intermediate textures go to blender/cache/tex/people_*.png.
"""
import json
import math
import os
import sys

import bpy
import bmesh
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import heroes as hz  # noqa: E402
from heroes import (Canvas, fbm, hexc, smoothstep, vnoise, ribs, stitches, get_co, set_co,  # noqa: E402
                    weight_array, img_array, save_image, to_srgb, dilate, height_to_normal)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'web', 'public', 'assets', 'people')
TEX = hz.TEX
ATLAS = 1024
TARGET_TRIS = 7000

BODY = {'f': 'Superhero_Female_FullBody', 'm': 'Superhero_Male_FullBody'}
SKIN = {('f', 'light'): 'T_Superhero_Female_Light_BaseColor.png', ('f', 'dark'): 'T_Superhero_Female_Dark_BaseColor.png',
        ('m', 'light'): 'T_Superhero_Male_Ligh.png', ('m', 'dark'): 'T_Superhero_Male_Dark.png'}
SKIN_N = {'f': 'T_Superhero_Female_Normal.png', 'm': 'T_Superhero_Male_Normal.png'}
SKIN_R = {'f': 'T_Superhero_Female_Roughness.png', 'm': 'T_Superhero_Male_Roughness.png'}
HAIR_TEX = {'Hair_Long': 'T_Hair_2', 'Hair_Buns': 'T_Hair_2', 'Hair_BuzzedFemale': 'T_Hair_1', 'Hair_Buzzed': 'T_Hair_1',
            'Hair_SimpleParted': 'T_Hair_1', 'Hair_Beard': 'T_Hair_1'}

# role: what the person does in the street (people.js); walk: their walking clip; scale: base scale of the
# instance (children); hunch: forward bend of the upper back at runtime (radians), for the elderly.
PEOPLE = {
    'p01': dict(name='turist, kvinna', role='tourist', sex='f', skin='light', hair='Hair_Buns',
                hair_dark='#6b4a22', hair_light='#e8c27a',
                sleeve='short', top='plain', top_color='#f2c230', top_trim='#ffffff',
                legs='shorts', bottom='denim', bottom_color='#5d7fa8', bottom_accent='#d9a25a',
                shoes_color='#f2f2ef', shoes_accent='#3fb59a', shoes_sole='#ffffff', shoes_lace='#e8e8e8',
                extra=['backpack'], extra_color='#24324f'),
    'p02': dict(name='turist, man', role='tourist', sex='m', skin='medium', hair='Hair_Buzzed',
                hair_dark='#1a120c', hair_light='#5a3e28',
                sleeve='short', top='polo', top_color='#c8312b', top_trim='#f4f1ea',
                legs='shorts', bottom='plain', bottom_color='#c9b48a', bottom_accent='#a8946c',
                shoes_color='#8c9097', shoes_accent='#2d3138', shoes_sole='#e9e7e2', shoes_lace='#2d3138',
                extra=['cap'], extra_color='#f4f1ea', extra_color2='#c8312b', belly=0.025),
    'p03': dict(name='kvinna i regnjacka', role='local', sex='f', skin='dark', hair='Hair_Long',
                hair_dark='#0b0807', hair_light='#3a2a20',
                sleeve='long', top='zip', top_color='#d9a21b', top_trim='#a87a10',
                legs='long', bottom='plain', bottom_color='#1e1f24', bottom_accent='#2b2d33',
                shoes_color='#2b211c', shoes_accent='#2b211c', shoes_sole='#151312', shoes_lace='#2b211c'),
    'p04': dict(name='man med skägg', role='local', sex='m', skin='light', hair='Hair_SimpleParted', beard=True,
                hair_dark='#5a2a12', hair_light='#c0703a',
                sleeve='long', top='knit', top_color='#2f5b3a', top_trim='#244a2e',
                legs='long', bottom='denim', bottom_color='#3a3d44', bottom_accent='#8a8d92',
                shoes_color='#3a2418', shoes_accent='#3a2418', shoes_sole='#d8c8a8', shoes_lace='#1e130c'),
    'p05': dict(name='butiksägare, kvinna', role='shopkeeper', sex='f', skin='medium', hair='Hair_BuzzedFemale',
                hair_dark='#120c0a', hair_light='#4a2f22',
                sleeve='long', top='apron', top_color='#f1efe9', top_trim='#7d2234', apron_color='#7d2234',
                legs='long', bottom='plain', bottom_color='#202024', bottom_accent='#2c2c31',
                shoes_color='#1d1d20', shoes_accent='#1d1d20', shoes_sole='#111113', shoes_lace='#1d1d20'),
    'p06': dict(name='butiksägare, man', role='shopkeeper', sex='m', skin='dark', hair='Hair_Buzzed', beard=True,
                hair_dark='#070605', hair_light='#2a2018',
                sleeve='long', top='apron', top_color='#1f3557', top_trim='#f2efe6', stripes=True,
                apron_color='#3e6b4f',
                legs='long', bottom='plain', bottom_color='#5a5d63', bottom_accent='#4a4d52',
                shoes_color='#1d1d20', shoes_accent='#1d1d20', shoes_sole='#111113', shoes_lace='#1d1d20'),
    'p07': dict(name='äldre kvinna', role='elderly', sex='f', skin='light', hair='Hair_Buns',
                hair_dark='#8e8c8a', hair_light='#e9e7e3',
                sleeve='long', top='cardigan', top_color='#9a7fb4', top_trim='#7e6598',
                legs='long', bottom='plain', bottom_color='#c4b59a', bottom_accent='#b0a184',
                shoes_color='#2c2a33', shoes_accent='#2c2a33', shoes_sole='#e8e4dc', shoes_lace='#2c2a33',
                belly=0.02, walk='walk_formal', hunch=0.16, scale=0.95),
    'p08': dict(name='äldre man', role='elderly', sex='m', skin='light', hair='Hair_Buzzed', beard=True, scale=0.95,
                hair_dark='#a9a7a3', hair_light='#f2f1ee',
                sleeve='long', top='tweed', top_color='#7a5a3c', top_trim='#5b4029',
                legs='long', bottom='plain', bottom_color='#3b3d42', bottom_accent='#4a4d52',
                shoes_color='#18181a', shoes_accent='#18181a', shoes_sole='#0f0f10', shoes_lace='#18181a',
                extra=['beanie'], extra_color='#5d6066', belly=0.04, walk='walk_formal', hunch=0.2),
    'p09': dict(name='flicka', role='child', sex='f', skin='medium', hair='Hair_Buns', head=1.2, scale=0.62,
                hair_dark='#24140c', hair_light='#7a4a2a',
                sleeve='long', top='stripes', top_color='#8fc8ef', top_trim='#ffffff',
                legs='long', bottom='plain', bottom_color='#7a3f9e', bottom_accent='#68338a',
                shoes_color='#f7f5f2', shoes_accent='#ef5f9a', shoes_sole='#ffffff', shoes_lace='#ef5f9a'),
    'p10': dict(name='pojke', role='child', sex='m', skin='dark', hair='Hair_Buzzed', head=1.2, scale=0.66,
                hair_dark='#060504', hair_light='#241a14',
                sleeve='short', top='plain', top_color='#8cc63f', top_trim='#6aa22a',
                legs='shorts', bottom='plain', bottom_color='#1f3a68', bottom_accent='#2b4c80',
                shoes_color='#d8342c', shoes_accent='#ffffff', shoes_sole='#ffffff', shoes_lace='#ffffff'),
    'p11': dict(name='kvinna i rutig skjorta', role='tourist', sex='f', skin='light', hair='Hair_Long',
                hair_dark='#8a7350', hair_light='#f3e3b8',
                sleeve='long', top='check', top_color='#2f7f86', top_trim='#173d42',
                legs='long', bottom='denim', bottom_color='#4f6f9c', bottom_accent='#d9a25a',
                shoes_color='#b7865a', shoes_accent='#b7865a', shoes_sole='#e8e2d6', shoes_lace='#6b4a30',
                extra=['backpack'], extra_color='#a0442c'),
    'p12': dict(name='man i kostym', role='local', sex='m', skin='medium', hair='Hair_SimpleParted',
                hair_dark='#0c0908', hair_light='#2e2420',
                sleeve='long', top='suit', top_color='#34373e', top_trim='#f4f4f2',
                legs='long', bottom='plain', bottom_color='#34373e', bottom_accent='#2c2f35',
                shoes_color='#151517', shoes_accent='#151517', shoes_sole='#0e0e0f', shoes_lace='#151517',
                walk='walk_formal'),
}


# --- loading ---------------------------------------------------------------------------------------------

def add_hair(arm, name):
    """Import a hairstyle rigged to the head bone and move it onto our skeleton (as heroes.load_character)."""
    hobjs = hz.import_gltf(os.path.join(hz.HAIR_DIR, name + '.gltf'))
    harm = next(o for o in hobjs if o.type == 'ARMATURE')
    hair = next(o for o in hobjs if o.type == 'MESH')
    mw = hair.matrix_world.copy()
    hair.parent = arm
    hair.matrix_world = mw
    for m in hair.modifiers:
        if m.type == 'ARMATURE':
            m.object = arm
    bpy.data.objects.remove(harm)
    hair.name = hair.data.name = name
    hz.strip_mesh(hair)
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o.name.startswith('Icosphere'):
            bpy.data.objects.remove(o)
    return hair


def add_belly(body, H, amount):
    """A rounder belly and waist (mesh only, the bones stay): the garments are fitted over it afterwards."""
    if not amount:
        return
    P = get_co(body)
    zc = 0.5 * (H['pelvis'][2] + H['spine_02'][2]) + 0.02
    torso = 1 - smoothstep(0.17, 0.24, np.abs(P[:, 0]))
    g = np.exp(-((P[:, 2] - zc) / 0.14) ** 2) * torso
    front = smoothstep(0.02, -0.08, P[:, 1] - H['spine_01'][1])
    P[:, 1] -= amount * front * g
    P[:, 0] += np.sign(P[:, 0]) * amount * 0.45 * g * smoothstep(0.04, 0.12, np.abs(P[:, 0]))
    set_co(body, P)


def garment_lines(H, cfg):
    """Per-person garment lines: short sleeves end on the upper arm, shorts above the knee."""
    H = dict(H)
    if cfg['sleeve'] == 'short':
        H['cuff_x'] = H['shoulder_x'] + 0.55 * (H['elbow_x'] - H['shoulder_x'])
    if cfg['legs'] == 'shorts':
        H['trouser_hem_z'] = H['knee_z'] + 0.07
    return H


# --- fabric designs ------------------------------------------------------------------------------------

def design_top(P, N, H, hero, cfg):
    jp = hz.jacket_parts(P, H, hero)
    base, trim = hexc(cfg['top_color']), hexc(cfg['top_trim'])
    kind = cfg['top']
    c = Canvas(P, base, 0.85)
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    ax = np.abs(x)
    front = y < H['spine_02'][1]
    c.shade(1 + 0.06 * (fbm(P, 9, 3, 1) - 0.5) + 0.04 * (vnoise(P, 260, 3) - 0.5))
    c.h += 0.00012 * vnoise(P, 230, 5)
    arm_ax, arm_ang = hz.arm_coords(P, H)
    rib_collar, rib_cuff, rib_hem = jp['collar'] > 0.5, jp['cuff'] > 0.5, jp['hem'] > 0.5
    if kind == 'stripes' or cfg.get('stripes'):
        # round the body on the torso, round the arm on the sleeves (the arms are level in the rest pose)
        sl = jp['sleeve']
        coord = z * (1 - sl) + arm_ax * sl
        c.paint(np.mod(coord / 0.045, 1.0) < 0.42, trim)
    if kind == 'check' or kind == 'tweed':
        cell = 0.055 if kind == 'check' else 0.03
        u, v = np.mod((x + 0.3) / cell, 1.0), np.mod(z / cell, 1.0)
        dark = base * (0.6 if kind == 'check' else 0.82)
        c.paint(0.5 * (u < 0.5) + 0.5 * (v < 0.5), dark)
        c.paint((np.abs(u - 0.25) < 0.04) | (np.abs(v - 0.25) < 0.04), trim * (1.6 if kind == 'check' else 1.2))
        if kind == 'tweed':
            c.shade(1 + 0.18 * (vnoise(P, 500, 9) - 0.5))
    if kind == 'knit' or kind == 'cardigan':
        c.h += ribs(x * (1 if kind == 'knit' else 0.7), period=0.006, amp=0.0006) * ~rib_cuff
        c.paint(rib_collar | rib_cuff | rib_hem, trim, rough=0.95)
        c.h += ribs(arm_ang * 0.045) * rib_cuff
    if kind in ('plain', 'polo', 'stripes'):
        c.paint(rib_collar, trim, rough=0.9)
        c.h += ribs(np.arctan2(x, y - H['neck'][1]) * 0.07) * rib_collar
        if cfg['sleeve'] == 'short':
            c.paint(rib_cuff, trim * 0.95 + base * 0.05)
    if kind == 'polo':
        placket = front & (ax < 0.014) & (z > jp['cut'] - 0.09)
        c.paint(placket, base * 0.9)
        c.add_seam(np.where(front & (z > jp['cut'] - 0.09), ax - 0.014, 1))
        for k in range(2):
            c.paint(front & (np.hypot(x, z - (jp['cut'] - 0.03 - 0.03 * k)) < 0.0045), trim, rough=0.3, height=0.0008)
    if kind == 'zip':
        zx = ax
        c.paint(front & (zx < 0.012) & ~rib_hem, base * 0.9)
        c.paint(front & (zx < 0.004), hexc('#3c3f45'), rough=0.35, metal=0.6, height=0.0008)
        c.add_seam(np.where(front, zx - 0.012, 1))
        c.paint(rib_collar | rib_cuff, trim)
        c.rough = np.minimum(c.rough, 0.45)          # rain coat: a little sheen
        for sgn in (-1, 1):                         # pocket flaps
            px, pz = sgn * 0.09, H['hem_z'] + 0.10
            flap = front & (np.abs(x - px) < 0.05) & (np.abs(z - pz) < 0.012)
            c.paint(flap, trim, height=0.0008)
    if kind in ('cardigan', 'suit', 'tweed'):
        zx = ax
        c.add_seam(np.where(front & ~rib_hem, zx - 0.004, 1))
        for k in range(5 if kind == 'cardigan' else 3):
            bz = H['hem_z'] + 0.06 + k * (0.06 if kind == 'cardigan' else 0.07)
            c.paint(front & (np.hypot(x - 0.012, z - bz) < 0.006), trim * 0.6 if kind != 'cardigan' else hexc('#efe6d6'),
                    rough=0.3, height=0.0012)
    if kind in ('suit', 'tweed'):
        # lapels and the shirt in the V of the neck
        v_depth = 0.16 if kind == 'suit' else 0.10
        v_w = 0.06 if kind == 'suit' else 0.04
        vee = front & (ax < v_w * np.clip((z - (jp['cut'] - v_depth)) / v_depth, 0, 1)) & (z > jp['cut'] - v_depth)
        c.paint(vee, trim if kind == 'suit' else hexc('#8fa6bf'), rough=0.7)
        lapel = front & ~vee & (ax < v_w * np.clip((z - (jp['cut'] - v_depth)) / v_depth, 0, 1) + 0.025) & (z > jp['cut'] - v_depth)
        c.paint(lapel, base * 0.85, height=0.0008)
        if kind == 'suit':
            tie = front & (ax < 0.012 + 0.006 * np.clip((jp['cut'] - 0.03 - z) / 0.1, 0, 1)) & (z > jp['cut'] - v_depth) & (z < jp['cut'] - 0.005)
            c.paint(tie, hexc('#7a1f2b'), rough=0.5)
        for sgn in (-1, 1):
            c.paint(front & (np.abs(x - sgn * 0.09) < 0.05) & (np.abs(z - (H['hem_z'] + 0.08)) < 0.004), base * 0.7, height=-0.0006)
    if kind == 'apron':
        ac = hexc(cfg['apron_color'])
        apron = front & (N[:, 1] < -0.25) & (ax < 0.15) & (z < H['spine_03'][2] + 0.04) & ~(jp['sleeve'] > 0.5)
        c.paint(apron, ac, rough=0.9, height=0.0006)
        c.add_seam(np.where(front & (z < H['spine_03'][2] + 0.04), ax - 0.15, 1))
        strap = (np.abs(ax - 0.07) < 0.012) & (z > H['spine_03'][2]) & (z < jp['cut'] + 0.01) & ~(jp['sleeve'] > 0.5)
        c.paint(strap, ac, rough=0.9, height=0.0006)
        tie = ~front & (np.abs(z - (H['hem_z'] + 0.08)) < 0.012) & ~(jp['sleeve'] > 0.5)
        c.paint(tie, ac, rough=0.9, height=0.0006)
        pk = front & (ax < 0.11) & (np.abs(z - (H['hem_z'] + 0.08)) < 0.045)
        c.add_seam(np.where(pk, np.minimum(0.11 - ax, 0.045 - np.abs(z - (H['hem_z'] + 0.08))) - 0.002, 1))
        c.paint(rib_cuff | rib_collar, trim if not cfg.get('stripes') else base)
    # seams round the armholes, shoulder seams
    c.add_seam(np.where(arm_ax > 0.12, arm_ax - (H['shoulder_x'] + 0.03), 1))
    return c


def design_bottom(P, N, H, hero, cfg):
    base, accent = hexc(cfg['bottom_color']), hexc(cfg['bottom_accent'])
    denim = cfg['bottom'] == 'denim'
    c = Canvas(P, base, 0.85)
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    c.shade(1 + 0.06 * (fbm(P, 8, 3, 11) - 0.5))
    twill = np.mod((z + x * 0.5 + y * 0.5) / (0.0025 if denim else 0.0035), 1.0)
    c.h += 0.00015 * (twill < 0.5)
    if denim:
        c.shade(1 + 0.22 * (vnoise(P * np.array([6, 6, 0.6]), 120, 4) - 0.5))      # slubby warp threads
        # fading on the thighs and knees
        ang, side, lx = hz.leg_coords(P, H)
        fade = np.exp(-((z - (H['knee_z'] + 0.18)) / 0.12) ** 2) * (np.abs(ang) < 0.9)
        c.col = c.col * (1 - 0.25 * fade[:, None]) + hexc('#b9c8dc') * 0.25 * fade[:, None]
    ang, side, lx = hz.leg_coords(P, H)
    r_leg = 0.07
    for a0 in (np.pi / 2, -np.pi / 2):
        d = (ang - a0) * r_leg
        c.add_seam(np.where(z < H['waist_z'] - 0.03, d, 1))
        c.paint(stitches(d, z, 0.004) * (z < H['waist_z'] - 0.03), accent if denim else base * 1.2)
    wb = z > H['waist_z'] - 0.03
    c.paint(wb, base * 0.9)
    c.add_seam(np.where(np.abs(z - (H['waist_z'] - 0.03)) < 0.01, z - (H['waist_z'] - 0.03), 1))
    hz_ = H['trouser_hem_z']
    c.add_seam(np.where(np.abs(z - (hz_ + 0.02)) < 0.01, z - (hz_ + 0.02), 1))
    c.paint(stitches(z - (hz_ + 0.02), ang * r_leg, 0.0035) * (z < hz_ + 0.035), accent if denim else base * 0.75)
    # back pockets
    back = y > H['pelvis'][1] + 0.02
    for sgn in (-1, 1):
        px = sgn * 0.075
        pz0, pz1 = H['pelvis'][2] - 0.13, H['pelvis'][2] - 0.02
        pk = back & (np.abs(x - px) < 0.05) & (z > pz0) & (z < pz1)
        c.paint(pk, base * 0.95, height=0.0005)
        ed = np.minimum(np.minimum(0.05 - np.abs(x - px), z - pz0), pz1 - z)
        c.add_seam(np.where(pk, ed - 0.003, 1))
        if denim:
            c.paint(stitches(ed, x + z, 0.003) * pk, accent)
    if cfg['legs'] == 'long' and not denim:
        crease = np.abs(ang) < 0.05
        c.paint(crease & (z < H['knee_z'] + 0.25) & (z > hz_ + 0.04), base * 1.08)
    return c


# --- textures and atlas ----------------------------------------------------------------------------------

def bake_design(obj, design, H, hero, cfg, size):
    """Colour (sRGB), normal and roughness/metal maps of a garment, from its own repacked UVs."""
    hz.pack_uvs(obj)
    pos, nrm, ao, mask = hz.bake_maps(obj, size)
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
    col = dilate(col, mask, 8)
    mr = dilate(mr, mask, 8)
    hgt = dilate(hgt, mask, 3)
    posd = dilate(pos, mask, 3)
    nmap = height_to_normal(hgt, posd, mask)
    nmap = dilate(nmap, dilate(mask.astype(np.float32), mask, 3) > 0.5, 6)
    return to_srgb(col), nmap, mr


def load_px(path, size):
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = 'Non-Color'          # raw values: sRGB data stays sRGB-encoded
    if img.size[0] != size:
        img.scale(size, size)
    a = img_array(img)[..., :3].copy()
    bpy.data.images.remove(img)
    return a


def skin_maps(cfg, size):
    sex, tone = cfg['sex'], cfg['skin']
    if tone == 'medium':
        a = load_px(os.path.join(hz.BODY_TEX, SKIN[(sex, 'light')]), size)
        b = load_px(os.path.join(hz.BODY_TEX, SKIN[(sex, 'dark')]), size)
        col = 0.45 * a + 0.55 * b
    else:
        col = load_px(os.path.join(hz.BODY_TEX, SKIN[(sex, tone)]), size)
    nrm = load_px(os.path.join(hz.BODY_TEX, SKIN_N[sex]), size)
    r = load_px(os.path.join(hz.BODY_TEX, SKIN_R[sex]), size)
    mr = np.stack([np.ones(r.shape[:2]), r[..., 1], np.zeros(r.shape[:2])], -1)
    return col, nrm, mr


def hair_maps(cfg, size):
    src = load_px(os.path.join(hz.HAIR_TEX, HAIR_TEX[cfg['hair']] + '_BaseColor.png'), size)
    lin = np.where(src <= 0.04045, src / 12.92, ((src + 0.055) / 1.055) ** 2.4)
    L = lin @ np.array([0.2126, 0.7152, 0.0722])
    lo, hi = np.percentile(L, 3), np.percentile(L, 97)
    t = np.clip((L - lo) / (hi - lo), 0, 1) ** 1.15
    dark, light = hexc(cfg['hair_dark']), hexc(cfg['hair_light'])
    col = to_srgb(dark * (1 - t[..., None]) + light * t[..., None])
    nrm = load_px(os.path.join(hz.HAIR_TEX, HAIR_TEX[cfg['hair']] + '_Normal.png'), size)
    mr = np.stack([np.ones((size, size)), np.full((size, size), 0.55), np.zeros((size, size))], -1)
    return col, nrm, mr


def eye_maps(size, lo, hi):
    """The eye texture resampled over the UV window lo..hi with wrapping (the eyes' UVs run past 1)."""
    def tile(name):
        a = load_px(os.path.join(hz.BODY_TEX, name), 256)
        n = a.shape[0]
        u = lo[0] + (np.arange(size) + 0.5) / size * (hi[0] - lo[0])
        v = lo[1] + (np.arange(size) + 0.5) / size * (hi[1] - lo[1])
        ix = np.floor(np.mod(u, 1.0) * n).astype(int)
        iy = np.floor(np.mod(v, 1.0) * n).astype(int)
        return a[iy][:, ix]
    col = tile('T_Eye_Brown.png')
    nrm = tile('T_Eye_Normal.png')
    mr = np.stack([np.ones((size, size)), np.full((size, size), 0.15), np.zeros((size, size))], -1)
    return col, nrm, mr


# atlas rectangles (x, y, w, h) in pixels of the 1024 atlas, Blender's image order (y up, as UV v)
RECT = {'skin': (0, 512, 512, 512), 'top': (512, 512, 512, 512), 'bottom': (0, 0, 512, 512),
        'shoes': (512, 256, 256, 256), 'hair': (768, 256, 256, 256), 'eyes': (512, 128, 128, 128)}
SWATCH = (640, 0, 384, 256)          # 6 x 4 tiles of 64 px, flat colours for the accessories
SWATCH_TILE = 64


def swatch_uv(k):
    x0, y0 = SWATCH[0] + (k % 6) * SWATCH_TILE, SWATCH[1] + (k // 6) * SWATCH_TILE
    return ((x0 + SWATCH_TILE / 2) / ATLAS, (y0 + SWATCH_TILE / 2) / ATLAS)


def uv_range(obj):
    uv = obj.data.uv_layers[0].data
    a = np.zeros(len(uv) * 2)
    uv.foreach_get('uv', a)
    a = a.reshape(-1, 2)
    return a.min(0), a.max(0)


def remap_uvs(obj, rect, window=None):
    """Move the object's UVs into its atlas rectangle, a texel inside. UVs in 0..1 by default (clamped), or the
    window (lo, hi) of a texture that repeats (its tile is resampled over that window, see eye_maps)."""
    x, y, w, h = rect
    uv = obj.data.uv_layers[0].data
    a = np.zeros(len(uv) * 2)
    uv.foreach_get('uv', a)
    a = a.reshape(-1, 2)
    lo, hi = a.min(0), a.max(0)
    if window is not None:
        a = (a - window[0]) / (window[1] - window[0])
    a = np.clip(a, 0, 1)
    pad = 1.0
    a[:, 0] = (x + pad + a[:, 0] * (w - 2 * pad)) / ATLAS
    a[:, 1] = (y + pad + a[:, 1] * (h - 2 * pad)) / ATLAS
    uv.foreach_set('uv', a.ravel())
    return lo, hi


def set_uv_constant(obj, uv):
    data = obj.data.uv_layers[0].data
    a = np.tile(np.array(uv, np.float64), len(data))
    data.foreach_set('uv', a)


# --- accessories -----------------------------------------------------------------------------------------

def head_box(body, arm):
    P = get_co(body)
    w = weight_array(body, 'Head')
    Q = P[w > 0.6]
    return Q.min(0), Q.max(0)


def rigid_part(name, bm_build, bone, arm, uv):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bm_build(bm)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    me.uv_layers.new(name='UVMap')
    set_uv_constant(o, uv)
    me.shade_smooth()
    g = o.vertex_groups.new(name=bone)
    g.add(list(range(len(me.vertices))), 1.0, 'REPLACE')
    o.parent = arm
    m = o.modifiers.new('Armature', 'ARMATURE')
    m.object = arm
    return o


def dome(bm, centre, radii, z_cut, segs=20, rings=10):
    """An ellipsoid cap above z = centre.z + z_cut * radii.z, open at the bottom."""
    cx, cy, cz = centre
    rx, ry, rz = radii
    t0 = math.asin(max(-1.0, min(1.0, z_cut)))
    verts = []
    for i in range(rings + 1):
        th = t0 + (math.pi / 2 - t0) * i / rings
        ring = []
        for j in range(segs if i < rings else 1):
            ph = 2 * math.pi * j / segs
            r = math.cos(th)
            ring.append(bm.verts.new((cx + rx * r * math.cos(ph), cy + ry * r * math.sin(ph), cz + rz * math.sin(th))))
        verts.append(ring)
    for i in range(rings - 1):
        for j in range(segs):
            a, b = verts[i][j], verts[i][(j + 1) % segs]
            c_, d = verts[i + 1][(j + 1) % segs], verts[i + 1][j]
            bm.faces.new((a, b, c_, d))
    top = verts[rings][0]
    for j in range(segs):
        bm.faces.new((verts[rings - 1][j], verts[rings - 1][(j + 1) % segs], top))
    return verts


def make_hat(kind, body, arm, swatches):
    lo, hi = head_box(body, arm)
    cx, cy = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2 + 0.004
    rx, ry = (hi[0] - lo[0]) / 2 * 1.12, (hi[1] - lo[1]) / 2 * 1.10
    rz = (hi[2] - lo[2]) * (0.46 if kind == 'cap' else 0.56)
    cz = hi[2] - rz + 0.022
    parts = []

    def crown(bm):
        dome(bm, (cx, cy, cz), (rx, ry, rz), -0.12 if kind == 'beanie' else 0.0)
    parts.append(rigid_part('Hat', crown, 'Head', arm, swatch_uv(swatches['extra'])))
    if kind == 'cap':
        def brim(bm):
            # a flat visor in front (-Y), slightly drooping
            n = 9
            ring_in, ring_out = [], []
            for j in range(n):
                ph = math.pi * (1.15 + 0.7 * j / (n - 1))
                x0, y0 = cx + rx * math.cos(ph), cy + ry * math.sin(ph)
                ring_in.append(bm.verts.new((x0, y0, cz + 0.004)))
                ring_out.append(bm.verts.new((cx + rx * 1.05 * math.cos(ph), cy + (ry + 0.075) * math.sin(ph), cz - 0.012)))
            for j in range(n - 1):
                bm.faces.new((ring_in[j], ring_in[j + 1], ring_out[j + 1], ring_out[j]))
            geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
            ext = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
            bmesh.ops.translate(bm, vec=(0, 0, -0.006), verts=[v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)])
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        parts.append(rigid_part('Brim', brim, 'Head', arm, swatch_uv(swatches['extra2'])))
    if kind == 'beanie':
        def fold(bm):
            dome_verts = dome(bm, (cx, cy, cz), (rx * 1.04, ry * 1.04, rz * 1.02), -0.12, rings=2)
        parts.append(rigid_part('Fold', fold, 'Head', arm, swatch_uv(swatches['extra2'])))
    return parts


def make_backpack(jacket, arm, H, swatches):
    """Sits on the jacket (the body under it is deleted)."""
    P = get_co(jacket)
    w = weight_array(jacket, 'spine_03') + weight_array(jacket, 'spine_02')
    zc = H['spine_02'][2] + 0.04
    near = (w > 0.3) & (np.abs(P[:, 0]) < 0.12) & (np.abs(P[:, 2] - zc) < 0.12)
    back_y = P[near, 1].max() + 0.02           # +Y is the back
    sx, sz, sy = 0.15, 0.20, 0.075

    def box(bm):
        res = bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(2 * sx, 2 * sy, 2 * sz), verts=bm.verts[:])
        bmesh.ops.translate(bm, vec=(0, back_y + sy, zc - 0.02), verts=bm.verts[:])
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.035, segments=3, affect='EDGES')
    parts = [rigid_part('Backpack', box, 'spine_03', arm, swatch_uv(swatches['extra']))]

    def straps(bm):
        for sgn in (-1, 1):
            x = sgn * 0.085
            res = bmesh.ops.create_cube(bm, size=1.0)
            vs = res['verts']
            bmesh.ops.scale(bm, vec=(0.04, 0.012, 0.30), verts=vs)
            front_y = P[(np.abs(P[:, 0] - x) < 0.03) & (np.abs(P[:, 2] - (H['spine_03'][2] + 0.02)) < 0.03), 1]
            fy = front_y.min() - 0.012 if len(front_y) else H['spine_03'][1] - 0.12
            bmesh.ops.translate(bm, vec=(x, fy, H['spine_03'][2] - 0.04), verts=vs)
    parts.append(rigid_part('Straps', straps, 'spine_03', arm, swatch_uv(swatches['extra'])))
    return parts


# --- assembly --------------------------------------------------------------------------------------------

def decimate(obj, ratio):
    if ratio >= 0.999:
        return
    m = obj.modifiers.new('Decimate', 'DECIMATE')
    m.decimate_type = 'COLLAPSE'
    m.ratio = ratio
    m.use_collapse_triangulate = True
    hz.activate(obj)
    while obj.modifiers[0].name != 'Decimate':
        bpy.ops.object.modifier_move_up(modifier='Decimate')
    bpy.ops.object.modifier_apply(modifier='Decimate')


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def build(pid, cfg):
    print(f'== {pid} {cfg["name"]}')
    hz.reset()
    hero = 'person'               # neither the girl's cargo pockets nor the boy's hood
    hcfg = dict(body=BODY[cfg['sex']], hair=cfg['hair'])
    arm, body, eyes, brows, hair = hz.load_character(hcfg)
    hairs = [hair]
    if cfg.get('beard'):
        hairs.append(add_hair(arm, 'Hair_Beard'))
    hz.scale_head([body, eyes, brows] + hairs, arm, cfg.get('head', 1.0))
    H0 = hz.landmarks(arm)
    arm.data.pose_position = 'REST'
    add_belly(body, H0, cfg.get('belly', 0.0))
    H = garment_lines(H0, cfg)
    garments = hz.build_clothes(hero, arm, body, H)
    hz.setup_cycles(4)
    maps = {}
    maps['top'] = bake_design(garments['Jacket'], design_top, H, hero, cfg, 512)
    maps['bottom'] = bake_design(garments['Trousers'], design_bottom, H, hero, cfg, 512)
    maps['shoes'] = bake_design(garments['Shoes'], hz.design_shoes, H, hero, cfg, 256)
    maps['skin'] = skin_maps(cfg, 512)
    maps['hair'] = hair_maps(cfg, 256)
    # accessories, coloured from the swatch tiles
    swatches = {'extra': 0, 'extra2': 1}
    sw_cols = [hexc(cfg.get('extra_color', '#808080')), hexc(cfg.get('extra_color2', cfg.get('extra_color', '#808080')) )]
    extras = []
    for e in cfg.get('extra', []):
        if e in ('cap', 'beanie'):
            extras += make_hat(e, body, arm, swatches)
        elif e == 'backpack':
            extras += make_backpack(garments['Jacket'], arm, H, swatches)
    if 'beanie' in cfg.get('extra', []):
        sw_cols[1] = sw_cols[0] * 0.8
    # decimate to the budget (eyes and brows harder), then UVs into the atlas
    objs = {'Body': body, 'Eyes': eyes, 'Eyebrows': brows, 'Jacket': garments['Jacket'],
            'Trousers': garments['Trousers'], 'Shoes': garments['Shoes']}
    for h in hairs:
        objs[h.name] = h
    before = {k: tris(o) for k, o in objs.items()}
    fixed = {'Eyes': 0.45, 'Eyebrows': 0.2}
    rest_budget = TARGET_TRIS - sum(before[k] * r for k, r in fixed.items()) - sum(tris(o) for o in extras)
    rest = sum(v for k, v in before.items() if k not in fixed)
    ratio = min(1.0, rest_budget / rest)
    for k, o in objs.items():
        decimate(o, fixed.get(k, ratio))
    uv_ranges = {}
    uv_ranges['Body'] = remap_uvs(body, RECT['skin'])
    eye_win = uv_range(eyes)
    maps['eyes'] = eye_maps(128, *eye_win)
    remap_uvs(eyes, RECT['eyes'], window=eye_win)
    for h in hairs + [brows]:
        uv_ranges[h.name] = remap_uvs(h, RECT['hair'])
    uv_ranges['Jacket'] = remap_uvs(garments['Jacket'], RECT['top'])
    uv_ranges['Trousers'] = remap_uvs(garments['Trousers'], RECT['bottom'])
    uv_ranges['Shoes'] = remap_uvs(garments['Shoes'], RECT['shoes'])
    for k, (lo, hi) in uv_ranges.items():
        if lo.min() < -0.01 or hi.max() > 1.01:
            print(f'  WARNING {k}: UVs outside 0..1 ({lo}, {hi}), clamped')
    # the atlas
    col = np.zeros((ATLAS, ATLAS, 3))
    nrm = np.tile(np.array([0.5, 0.5, 1.0]), (ATLAS, ATLAS, 1))
    mr = np.tile(np.array([1.0, 0.8, 0.0]), (ATLAS, ATLAS, 1))
    for key, (x, y, w, h) in RECT.items():
        c, n, m = maps[key]
        assert c.shape[0] == h and c.shape[1] == w, (key, c.shape)
        col[y:y + h, x:x + w] = c
        nrm[y:y + h, x:x + w] = n
        mr[y:y + h, x:x + w] = m
    for k, c in enumerate(sw_cols):
        x0, y0 = SWATCH[0] + (k % 6) * SWATCH_TILE, SWATCH[1] + (k // 6) * SWATCH_TILE
        col[y0:y0 + SWATCH_TILE, x0:x0 + SWATCH_TILE] = to_srgb(c)
        mr[y0:y0 + SWATCH_TILE, x0:x0 + SWATCH_TILE] = (1, 0.8, 0)
    ci = save_image(col, f'people_{pid}_color')
    ni = save_image(nrm, f'people_{pid}_normal', 'Non-Color')
    mi = save_image(mr, f'people_{pid}_mr', 'Non-Color')
    mat = hz.pbr_material('Person', ci, ni, mi, rough_channel='Green')
    mat.use_backface_culling = False          # hair shells are seen from inside at the parting
    # one mesh, one material
    allm = list(objs.values()) + extras
    for o in allm:
        o.data.materials.clear()
        o.data.materials.append(mat)
    for o in bpy.context.view_layer.objects:
        o.select_set(o in allm)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    body.name = body.data.name = 'Person'
    for p in body.data.polygons:
        p.material_index = 0
    n_tris = tris(body)
    print(f'  triangles before {sum(before.values())}, after {n_tris} (ratio {ratio:.2f})')
    arm.data.pose_position = 'POSE'
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f'{pid}.glb')
    for o in bpy.context.view_layer.objects:
        o.select_set(o in (arm, body))
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_animations=False, export_skins=True,
        export_morph=False, export_image_format='WEBP', export_image_quality=85, export_yup=True,
        export_apply=False, export_cameras=False, export_lights=False, export_extras=False,
        export_vertex_color='NONE', export_def_bones=False, export_leaf_bone=False,
        export_rest_position_armature=True, export_tangents=False)
    size = os.path.getsize(path)
    print(f'  wrote {path} ({size / 1e6:.2f} MB)')
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(hz.CACHE, f'people_{pid}.blend'))
    # standing height in rest pose (top of the hair or hat)
    P = np.array([body.matrix_world @ v.co for v in body.data.vertices])
    return {'id': pid, 'file': f'{pid}.glb', 'name': cfg['name'], 'role': cfg['role'], 'sex': cfg['sex'],
            'scale': cfg.get('scale', 1.0), 'walk': cfg.get('walk', 'walk'), 'hunch': cfg.get('hunch', 0.0),
            'height_m': round(float(P[:, 2].max() - P[:, 2].min()), 3), 'triangles': n_tris,
            'bytes': size}


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ids = [a for a in argv if a in PEOPLE] or list(PEOPLE)
    os.makedirs(TEX, exist_ok=True)
    man_path = os.path.join(OUT, 'people.json')
    man = {'_doc': 'Pedestrians built by blender/people.py from Quaternius Universal Base Characters (CC0). '
                   'One skinned mesh and one material each; clips in assets/anims/people_<female|male>_clips.glb.',
           'variants': {}}
    if os.path.exists(man_path):
        old = json.load(open(man_path))
        man['variants'].update(old.get('variants', {}))
    for pid in ids:
        man['variants'][pid] = build(pid, PEOPLE[pid])
        man['variants'] = dict(sorted(man['variants'].items()))
        os.makedirs(OUT, exist_ok=True)
        json.dump(man, open(man_path, 'w'), indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main()
