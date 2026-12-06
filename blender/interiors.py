"""Interiors of the enterable houses, built in Blender from the level file (docs/slice-interiorer.md).

Used by blender/level_slice.py, not run on its own. Reads LV['interiors'] (written by tools/slice/build_level.py:
room outlines, the door, the partition and the furniture, all in the Three.js frame) and builds, in the pilot's frame
(x east, y north, z up; Three (x, z) = Blender (x, -y)):

    interiors     every room's floors, walls, door reveals and partitions merged into one mesh, lightmapped like the
                  street (Cycles, same bake), shared by both facade variants.
    int_props     the furniture, door leaves, skirting and lampshades of every room in one mesh. Too many small parts
                  for a lightmap atlas: level_slice.py bakes their light into the vertex colours instead.
    int_caps      the cut tops of the walls at the ceiling height, seen only while a house is cut away in the game
                  (level.js setInside). Dark, no lightmap.
    int_ceiling   the ceilings, for the bake only (light bounces off them); the game camera is always above them.
    lights        warm point lights under every lampshade, for the bake.

Everything here is invented: there is no data for the inside of the houses. Shop kinds come from OSM.
"""
import math
import random

import bpy
import numpy as np
from mathutils import Vector, geometry as mgeo

CEIL_GAP = 0.0
FLOOR_Z = 0.03            # 3 cm above the street, so the threshold does not fight the street ground
LAMP_STEP = 3.4           # lampshades on a grid this wide
LAMP_W = 70.0             # Cycles point light power per lampshade (W), warm white
LAMP_COL = (1.0, 0.74, 0.48)


def lin(c):
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


def B(p):
    """Three (x, z) -> Blender (x, y)."""
    return (float(p[0]), -float(p[1]))


def V3(xy, z):
    return Vector((xy[0], xy[1], z))


class IMB:
    """Faces with their own vertices, a material key, UVs in metres and a linear colour per face."""

    def __init__(self):
        self.v, self.f, self.m, self.uv, self.col = [], [], [], [], []
        self.keys = []
        self.cur = (0.8, 0.8, 0.8)

    def mi(self, key):
        if key not in self.keys:
            self.keys.append(key)
        return self.keys.index(key)

    def face(self, pts, key, uvs, col=None):
        i = len(self.v)
        self.v.extend(tuple(p) for p in pts)
        self.f.append(tuple(range(i, i + len(pts))))
        self.m.append(self.mi(key))
        self.uv.extend(uvs)
        self.col.append(col or self.cur)

    def quad(self, pts, key, col=None, want=None, uv=None):
        pts = [Vector(p) for p in pts]
        if want is not None:
            n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
            if n.dot(want) < 0:
                pts = pts[::-1]
        if uv is None:   # planar projection along the dominant axis, in metres
            n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
            ax = max(range(3), key=lambda k: abs(n[k]))
            uv = [((p.y, p.z) if ax == 0 else (p.x, p.z) if ax == 1 else (p.x, p.y)) for p in pts]
        self.face(pts, key, uv, col)

    def box(self, c, ax, ay, az, hx, hy, hz, key, col=None, skip=()):
        """Oriented box: centre c, unit axes, half sizes. skip: faces to leave out ('-z', '+y', ...)."""
        c = Vector(c)
        for k, (A, hA) in enumerate(((ax, hx), (ay, hy), (az, hz))):
            others = [(ax, hx), (ay, hy), (az, hz)]
            others.pop(k)
            (U, hU), (W, hW) = others
            for s in (-1, 1):
                if (('-', '+')[s > 0] + 'xyz'[k]) in skip:
                    continue
                o = c + A * (s * hA)
                pts = [o - U * hU - W * hW, o + U * hU - W * hW, o + U * hU + W * hW, o - U * hU + W * hW]
                self.quad(pts, key, col, want=A * s)

    def poly(self, ring, z, key, col=None, up=True):
        loops = [[Vector((x, y, 0)) for x, y in ring]]
        flat = loops[0]
        for tri in mgeo.tessellate_polygon(loops):
            pts = [Vector((flat[i].x, flat[i].y, z)) for i in tri]
            n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
            if (n.z > 0) != up:
                pts = pts[::-1]
            self.face(pts, key, [(p.x, p.y) for p in pts], col)

    def build(self, name, mat_fn, spec):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        for k in self.keys:
            me.materials.append(mat_fn(k))
        me.polygons.foreach_set('material_index', self.m)
        tile = np.array([spec[self.keys[m]].get('tile', 1.0) if spec[self.keys[m]].get('tex') else 1.0 for m in self.m], np.float32)
        lt = np.array([len(f) for f in self.f])
        uv = np.array(self.uv, np.float32) / np.repeat(tile, lt)[:, None]
        uvl = me.uv_layers.new(name='UVMap')
        uvl.data.foreach_set('uv', uv.ravel())
        ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        col = np.array([tuple(c) + (1.0,) for c in self.col], np.float32)
        ca.data.foreach_set('color', np.repeat(col, lt, axis=0).ravel())
        me.polygons.foreach_set('use_smooth', np.zeros(len(self.f), bool))
        me.update()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


# ================================================================ palettes (sRGB, made linear on use)
WALLS = {'souvenir': (0.90, 0.85, 0.74), 'gallery': (0.93, 0.92, 0.89), 'clothes': (0.88, 0.82, 0.76),
         'jewelry': (0.80, 0.74, 0.70), 'convenience': (0.92, 0.92, 0.90), 'cafe': (0.86, 0.74, 0.58),
         'restaurant': (0.74, 0.56, 0.42), 'exchange': (0.86, 0.86, 0.82),
         'school': (0.93, 0.90, 0.80)}   # Storkyrkoskolan (blender/city_build.py): pale walls, invented
FLOORS = {'souvenir': ('door', (0.62, 0.44, 0.28)), 'gallery': ('door', (0.74, 0.60, 0.44)),
          'clothes': ('door', (0.50, 0.34, 0.22)), 'jewelry': ('stone', (0.42, 0.40, 0.38)),
          'convenience': ('stone', (0.78, 0.78, 0.76)), 'cafe': ('stone', (0.64, 0.52, 0.42)),
          'restaurant': ('stone', (0.55, 0.42, 0.33)), 'exchange': ('stone', (0.70, 0.70, 0.68)),
          'school': ('door', (0.66, 0.50, 0.34))}
GOODS = [(0.78, 0.18, 0.14), (0.15, 0.32, 0.62), (0.92, 0.74, 0.20), (0.20, 0.50, 0.32), (0.90, 0.88, 0.84),
         (0.55, 0.25, 0.55), (0.95, 0.52, 0.22), (0.10, 0.10, 0.12), (0.46, 0.70, 0.86), (0.82, 0.40, 0.48)]
FABRIC = [(0.12, 0.14, 0.22), (0.62, 0.10, 0.12), (0.85, 0.82, 0.74), (0.24, 0.36, 0.30), (0.50, 0.36, 0.26),
          (0.18, 0.18, 0.18), (0.70, 0.62, 0.50), (0.32, 0.42, 0.62), (0.88, 0.70, 0.62)]
WOOD = (0.42, 0.27, 0.16)
DARKWOOD = (0.22, 0.13, 0.08)
CARDBOARD = (0.66, 0.50, 0.32)
STEEL = (0.56, 0.57, 0.58)


class Item:
    """A furniture frame: local x along the wall (ax), y into the room (ay), z up, origin at the footprint centre on
    the floor."""

    def __init__(self, f, mb, rng):
        self.f, self.mb, self.rng = f, mb, rng
        self.c = Vector((*B(f['pos']), FLOOR_Z))
        self.ax = Vector((f['ax'][0], -f['ax'][1], 0)).normalized()
        self.ay = Vector((f['ay'][0], -f['ay'][1], 0)).normalized()
        self.az = Vector((0, 0, 1))
        self.w, self.d, self.h, self.z0 = f['w'], f['d'], f['h'], f.get('z0', 0.0)

    def box(self, x0, x1, y0, y1, z0, z1, key, col, skip=('-z',)):
        c = self.c + self.ax * ((x0 + x1) / 2) + self.ay * ((y0 + y1) / 2) + self.az * ((z0 + z1) / 2)
        self.mb.box(c, self.ax, self.ay, self.az, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2, key, lin(col), skip)

    def quad_y(self, x0, x1, y, z0, z1, key, col, face=-1):
        """Vertical quad across the item at depth y, facing -y (towards the wall) or +y (into the room)."""
        P = lambda x, z: self.c + self.ax * x + self.ay * y + self.az * z
        self.mb.quad([P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1)], key, lin(col), want=self.ay * face)


def goods_row(it, x0, x1, y0, y1, z, hmax, rng, palette=GOODS, gap=0.03):
    x = x0 + 0.02
    while x < x1 - 0.08:
        w = rng.uniform(0.08, 0.26)
        if x + w > x1 - 0.02:
            break
        h = rng.uniform(0.35, 1.0) * hmax
        d = (y1 - y0) * rng.uniform(0.6, 0.95)
        it.box(x, x + w, y0, y0 + d, z, z + h, 'white', rng.choice(palette), skip=('-z', '-y'))
        x += w + gap * rng.uniform(0.3, 1.5)


def shelving(it, rng, two_sided=False, levels=5, goods=GOODS, frame=WOOD, top=None):
    w, d, h = it.w, it.d, it.h
    hw = w / 2
    y0, y1 = -d / 2, d / 2
    key = 'door' if frame in (WOOD, DARKWOOD) else 'metal' if frame == STEEL else 'white'
    if not two_sided:
        it.box(-hw, hw, y0, y0 + 0.03, 0, h, key, frame, skip=('-z', '-y'))       # back
    else:
        it.box(-hw, hw, -0.02, 0.02, 0.12, h, key, frame, skip=('-z',))
    for s in (-1, 1):
        it.box(s * hw - (0.03 if s > 0 else 0), s * hw + (0.03 if s < 0 else 0), y0, y1, 0, h, key, frame, skip=('-z',))
    zs = [0.1 + (h - 0.25) * k / (levels - 1) for k in range(levels)]
    for z in zs:
        it.box(-hw + 0.03, hw - 0.03, y0 + 0.02, y1, z - 0.025, z, key, frame, skip=('-z',))
    it.box(-hw, hw, y0, y1, 0, 0.1, key, frame, skip=('-z',))
    gap_h = zs[1] - zs[0] - 0.06
    for z in zs[:-1] if top is None else zs:
        if two_sided:
            goods_row(it, -hw + 0.04, hw - 0.04, 0.03, y1 - 0.02, z, gap_h, rng, goods)
            it.ay, it.ax = -it.ay, -it.ax
            goods_row(it, -hw + 0.04, hw - 0.04, 0.03, y1 - 0.02, z, gap_h, rng, goods)
            it.ay, it.ax = -it.ay, -it.ax
        else:
            goods_row(it, -hw + 0.04, hw - 0.04, y0 + 0.05, y1 - 0.02, z, gap_h, rng, goods)


def table_with_chairs(it, rng, long=False, cloth=False):
    tw, td = (1.3, 0.8) if long else (0.75, 0.75)
    top_col = (0.92, 0.91, 0.88) if cloth else rng.choice([WOOD, DARKWOOD, (0.30, 0.30, 0.30)])
    it.box(-tw / 2, tw / 2, -td / 2, td / 2, 0.72, 0.76, 'white' if cloth else 'door', top_col, skip=())
    if cloth:
        it.box(-tw / 2 - 0.01, tw / 2 + 0.01, -td / 2 - 0.01, td / 2 + 0.01, 0.45, 0.72, 'fabric', (0.90, 0.89, 0.86), skip=('-z', '+z'))
        it.box(-0.02, 0.02, -0.02, 0.02, 0.76, 0.92, 'white', (0.95, 0.93, 0.85))       # candle
    else:
        it.box(-0.05, 0.05, -0.05, 0.05, 0, 0.72, 'metal', (0.1, 0.1, 0.1))
        it.box(-0.25, 0.25, -0.25, 0.25, 0, 0.03, 'metal', (0.1, 0.1, 0.1))
        it.box(-0.06, 0.06, -0.05, 0.05, 0.76, 0.86, 'white', (0.95, 0.95, 0.93))       # cup
    chair = rng.choice([DARKWOOD, (0.14, 0.24, 0.20), (0.45, 0.12, 0.10), WOOD])
    seats = ([(-tw / 4, -td / 2 - 0.3, 0), (tw / 4, -td / 2 - 0.3, 0), (-tw / 4, td / 2 + 0.3, 1), (tw / 4, td / 2 + 0.3, 1)]
             if long else [(0, -td / 2 - 0.3, 0), (0, td / 2 + 0.3, 1), (-tw / 2 - 0.3, 0, 2), (tw / 2 + 0.3, 0, 3)])
    for x, y, side in seats:
        if rng.random() < 0.15:
            continue
        it.box(x - 0.21, x + 0.21, y - 0.21, y + 0.21, 0.42, 0.46, 'door', chair, skip=())
        for lx in (-0.18, 0.18):
            for ly in (-0.18, 0.18):
                it.box(x + lx - 0.02, x + lx + 0.02, y + ly - 0.02, y + ly + 0.02, 0, 0.42, 'door', chair)
        if side in (0, 1):
            yb = y - 0.2 if side == 0 else y + 0.2
            it.box(x - 0.21, x + 0.21, min(yb, yb + (0.03 if side == 0 else -0.03)), max(yb, yb + (0.03 if side == 0 else -0.03)),
                   0.46, 0.9, 'door', chair)
        else:
            xb = x - 0.2 if side == 2 else x + 0.2
            it.box(min(xb, xb + (0.03 if side == 2 else -0.03)), max(xb, xb + (0.03 if side == 2 else -0.03)), y - 0.21, y + 0.21,
                   0.46, 0.9, 'door', chair)


def art(it, rng, frame_col=None):
    """A framed picture: gilt or black frame, an abstract landscape in bands (sky, water or hills, ground)."""
    w, h, z0 = it.w, it.h, it.z0
    fr = frame_col or rng.choice([(0.86, 0.66, 0.30), (0.08, 0.08, 0.08), (0.92, 0.92, 0.90), DARKWOOD])
    key = 'gold' if fr == (0.86, 0.66, 0.30) else 'white'
    y = -it.d / 2
    t = 0.06
    for x0, x1, a, b in ((-w / 2, w / 2, z0, z0 + t), (-w / 2, w / 2, z0 + h - t, z0 + h), (-w / 2, -w / 2 + t, z0, z0 + h),
                         (w / 2 - t, w / 2, z0, z0 + h)):
        it.box(x0, x1, y, y + 0.05, a, b, key, fr, skip=('-y', '-z'))
    sky = rng.choice([(0.55, 0.70, 0.86), (0.92, 0.74, 0.52), (0.80, 0.82, 0.86), (0.28, 0.34, 0.52), (0.95, 0.86, 0.66)])
    mid = rng.choice([(0.22, 0.36, 0.52), (0.30, 0.46, 0.30), (0.62, 0.30, 0.22), (0.40, 0.42, 0.48), (0.80, 0.62, 0.30)])
    low = rng.choice([(0.18, 0.24, 0.16), (0.46, 0.34, 0.22), (0.12, 0.16, 0.26), (0.70, 0.58, 0.40)])
    zs = [z0 + t, z0 + t + (h - 2 * t) * rng.uniform(0.2, 0.4), z0 + t + (h - 2 * t) * rng.uniform(0.5, 0.65), z0 + h - t]
    for (a, b), c in zip(zip(zs, zs[1:]), (low, mid, sky)):
        it.quad_y(-w / 2 + t, w / 2 - t, y + 0.03, a, b, 'white', c, face=1)


def furniture(it, rng, kind):
    f, w, d, h = it.f, it.w, it.d, it.h
    typ = f['type']
    hw, hd = w / 2, d / 2
    if typ == 'counter':
        body = rng.choice([DARKWOOD, (0.88, 0.86, 0.80), WOOD])
        it.box(-hw, hw, -hd + 0.05, hd, 0, h - 0.05, 'door' if body != (0.88, 0.86, 0.80) else 'white', body)
        it.box(-hw - 0.03, hw + 0.03, -hd, hd + 0.04, h - 0.05, h, 'stone', (0.62, 0.60, 0.56), skip=())
        it.box(-0.2, 0.15, -0.1, 0.15, h, h + 0.12, 'metal', (0.12, 0.12, 0.13))                 # till
        it.box(-0.15, 0.1, -0.12, -0.08, h + 0.12, h + 0.32, 'metal', (0.08, 0.08, 0.09))
        if kind == 'convenience':
            it.box(hw - 0.6, hw - 0.05, -hd + 0.1, hd - 0.1, h, h + 0.5, 'white', (0.85, 0.20, 0.15))   # sweets stand
    elif typ == 'shelf':
        shelving(it, rng, goods=GOODS if kind != 'gallery' else [(0.9, 0.9, 0.88)])
    elif typ == 'gondola':
        shelving(it, rng, two_sided=True, levels=4, frame=(0.86, 0.86, 0.84))
    elif typ == 'rack':
        shelving(it, rng, levels=4, frame=STEEL, goods=[CARDBOARD, (0.58, 0.44, 0.28), (0.74, 0.62, 0.44), (0.9, 0.9, 0.88)])
    elif typ == 'display':
        it.box(-hw, hw, -hd, hd, h - 0.05, h, 'door', WOOD, skip=())
        for sx in (-1, 1):
            for sy in (-1, 1):
                it.box(sx * (hw - 0.06) - 0.03, sx * (hw - 0.06) + 0.03, sy * (hd - 0.06) - 0.03, sy * (hd - 0.06) + 0.03, 0, h - 0.05, 'door', WOOD)
        for k in range(3):
            goods_row(it, -hw + 0.05, hw - 0.05, -hd + 0.06 + k * (d - 0.12) / 3, -hd + 0.06 + (k + 1) * (d - 0.12) / 3 - 0.03, h, 0.3, rng)
    elif typ == 'art':
        art(it, rng)
    elif typ == 'mirror':
        it.box(-hw, hw, -hd, hd, it.z0, it.z0 + h, 'gold', (0.86, 0.66, 0.30), skip=('-y', '-z'))
        it.quad_y(-hw + 0.06, hw - 0.06, hd + 0.005, it.z0 + 0.06, it.z0 + h - 0.06, 'white', (0.70, 0.76, 0.80), face=1)
    elif typ == 'pedestal':
        it.box(-hw, hw, -hd, hd, 0, h, 'white', (0.94, 0.93, 0.90))
        c = rng.choice([(0.40, 0.27, 0.15), (0.20, 0.30, 0.45), (0.85, 0.80, 0.70)])
        it.box(-0.12, 0.12, -0.12, 0.12, h, h + 0.08, 'white', c, skip=())
        it.box(-0.06, 0.08, -0.07, 0.05, h + 0.08, h + 0.42, 'white', c, skip=())
    elif typ == 'bench':
        it.box(-hw, hw, -hd, hd, h - 0.06, h, 'door', DARKWOOD, skip=())
        for sx in (-1, 1):
            it.box(sx * (hw - 0.1) - 0.04, sx * (hw - 0.1) + 0.04, -hd + 0.05, hd - 0.05, 0, h - 0.06, 'metal', (0.1, 0.1, 0.1))
    elif typ == 'desk':
        it.box(-hw, hw, -hd, hd, h - 0.04, h, 'door', WOOD, skip=())
        for sx in (-1, 1):
            it.box(sx * hw - (0.04 if sx > 0 else 0), sx * hw + (0.04 if sx < 0 else 0), -hd, hd, 0, h - 0.04, 'door', WOOD)
        it.box(-0.2, 0.2, -0.05, 0.2, h, h + 0.02, 'metal', (0.15, 0.15, 0.16))
        it.box(-0.2, 0.2, -0.08, -0.05, h, h + 0.26, 'metal', (0.12, 0.12, 0.13))
    elif typ in ('rail', 'round_rack'):
        bar = (0.12, 0.12, 0.12)
        if typ == 'rail':
            for sx in (-1, 1):
                it.box(sx * hw - 0.02, sx * hw + 0.02, -0.02, 0.02, 0, h, 'metal', bar)
            it.box(-hw, hw, -0.015, 0.015, h - 0.12, h - 0.09, 'metal', bar)
            it.box(-hw, hw, -hd, hd, h, h + 0.03, 'door', WOOD, skip=())
            x = -hw + 0.1
            while x < hw - 0.1:
                c = rng.choice(FABRIC)
                L = rng.uniform(0.75, 1.15)
                it.box(x, x + 0.045, -hd + 0.05, hd - 0.05, h - 0.12 - L, h - 0.14, 'fabric', c, skip=('-z',))
                x += rng.uniform(0.09, 0.16)
        else:
            it.box(-0.025, 0.025, -0.025, 0.025, 0, h, 'metal', bar)
            it.box(-0.3, 0.3, -0.3, 0.3, 0, 0.03, 'metal', bar)
            for k in range(8):
                a = 2 * math.pi * k / 8
                c = rng.choice(FABRIC)
                L = rng.uniform(0.7, 1.0)
                cx, cy = 0.36 * math.cos(a), 0.36 * math.sin(a)
                sav = it.ax, it.ay
                it.ax = sav[0] * math.cos(a) + sav[1] * math.sin(a)
                it.ay = sav[1] * math.cos(a) - sav[0] * math.sin(a)
                it.box(-0.2, 0.2, 0.3, 0.34, h - 0.05 - L, h - 0.05, 'fabric', c, skip=('-z',))
                it.ax, it.ay = sav
    elif typ == 'case':
        it.box(-hw, hw, -hd, hd, 0, 0.82, 'door', DARKWOOD)
        it.box(-hw, hw, -hd, hd, 0.82, 0.84, 'white', (0.9, 0.88, 0.84), skip=('-z',))
        for k in range(int(w / 0.18)):
            x = -hw + 0.1 + k * 0.18
            it.box(x, x + 0.06, -0.1, 0.06, 0.84, 0.87, 'gold', (0.86, 0.66, 0.30), skip=('-z',))
        it.box(-hw, hw, -hd, hd, 0.84, h, 'glass', (0.2, 0.2, 0.2), skip=('-z',))
    elif typ == 'fridge':
        it.box(-hw, hw, -hd, hd - 0.02, 0, h, 'white', (0.86, 0.87, 0.88), skip=('-z', '+y'))
        it.box(-hw, hw, hd - 0.04, hd, h - 0.18, h, 'int_lamp', (1.0, 1.0, 1.0), skip=('-z',))
        for z in (0.25, 0.65, 1.05, 1.45):
            goods_row(it, -hw + 0.06, hw - 0.06, -hd + 0.1, hd - 0.1, z, 0.32, rng, gap=0.01)
        it.quad_y(-hw, hw, hd - 0.01, 0.1, h - 0.2, 'glass', (0.2, 0.2, 0.2), face=1)
    elif typ == 'bar':
        it.box(-hw, hw, -hd + 0.1, hd, 0, h - 0.05, 'door', DARKWOOD)
        it.box(-hw - 0.05, hw + 0.05, -hd, hd + 0.06, h - 0.05, h, 'stone', (0.30, 0.28, 0.26), skip=())
        it.box(-0.5, -0.05, -hd + 0.1, 0.1, h, h + 0.42, 'metal', STEEL)                      # coffee machine
        it.box(0.15, hw - 0.1, -hd + 0.15, hd - 0.05, h, h + 0.32, 'glass', (0.2, 0.2, 0.2))   # pastry case
        goods_row(it, 0.2, hw - 0.15, -hd + 0.2, hd - 0.1, h + 0.02, 0.1, rng, palette=[(0.86, 0.62, 0.30), (0.62, 0.36, 0.18), (0.92, 0.84, 0.66)])
    elif typ in ('table', 'table_long'):
        table_with_chairs(it, rng, long=typ == 'table_long', cloth=kind == 'restaurant')
    elif typ == 'crates':
        z = 0.0
        for k in range(rng.randint(2, 4)):
            s = rng.uniform(0.75, 0.95)
            hz = rng.uniform(0.3, 0.45)
            off = rng.uniform(-0.04, 0.04)
            it.box(-hw * s + off, hw * s + off, -hd * s, hd * s, z, z + hz, 'white', rng.choice([CARDBOARD, (0.58, 0.44, 0.28), WOOD]))
            z += hz
    elif typ in ('kitchen', 'stove'):
        it.box(-hw, hw, -hd, hd - 0.03, 0, h - 0.04, 'white', (0.86, 0.86, 0.84))
        it.box(-hw, hw, -hd, hd, h - 0.04, h, 'metal', STEEL, skip=())
        if typ == 'stove':
            for sx in (-0.25, 0.25):
                for sy in (-0.15, 0.15):
                    it.box(sx - 0.1, sx + 0.1, sy - 0.1, sy + 0.1, h, h + 0.015, 'metal', (0.05, 0.05, 0.05))
            it.box(-0.12, 0.12, -0.15, 0.09, h + 0.015, h + 0.2, 'metal', STEEL)              # pot
        else:
            it.box(-0.3, 0.3, -0.2, 0.15, h + 0.0, h + 0.02, 'metal', (0.4, 0.4, 0.42))
            it.box(-hw, hw, -hd, -hd + 0.3, 1.45, 1.47, 'door', WOOD)                          # wall shelf
            goods_row(it, -hw + 0.05, hw - 0.05, -hd + 0.02, -hd + 0.28, 1.47, 0.25, rng,
                      palette=[(0.95, 0.95, 0.93), (0.75, 0.30, 0.20), STEEL])
    elif typ == 'frames':
        x = -hw + 0.05
        while x < hw - 0.1:
            fw = rng.uniform(0.04, 0.07)
            hh = rng.uniform(0.6, h)
            it.box(x, x + fw, -hd + 0.03, -hd + 0.03 + hh * 0.22, 0, hh, 'white', rng.choice([(0.86, 0.66, 0.30), DARKWOOD, (0.9, 0.9, 0.88)]))
            x += fw + rng.uniform(0.02, 0.06)


# ================================================================ rooms
def ring_edges(ring):
    return [(Vector((*ring[k], 0)), Vector((*ring[(k + 1) % len(ring)], 0))) for k in range(len(ring))]


def wall_with_gaps(mb, a, b, z0, z1, gaps, key, col, inward):
    """Vertical wall a->b from z0 to z1, facing `inward`, with gaps (s0, s1, top) along it: the wall stays over each
    gap from `top` up (a lintel)."""
    L = (b - a).length
    t = (b - a) / L
    spans, s = [], 0.0
    for g0, g1, top in sorted(gaps):
        g0, g1 = max(0.0, g0), min(L, g1)
        if g0 > s:
            spans.append((s, g0, z0))
        spans.append((g0, g1, top))
        s = max(s, g1)
    if s < L:
        spans.append((s, L, z0))
    for s0, s1, zb in spans:
        if s1 - s0 < 1e-3 or zb >= z1:
            continue
        p0, p1 = a + t * s0, a + t * s1
        mb.quad([p0 + Vector((0, 0, zb)), p1 + Vector((0, 0, zb)), p1 + Vector((0, 0, z1)), p0 + Vector((0, 0, z1))], key, col,
                want=inward, uv=[(s0, zb), (s1, zb), (s1, z1), (s0, z1)])


def build_interior(mb, mbf, ceil, it, lights):
    from shapely.geometry import Polygon, LineString, Point
    rng = random.Random(it['osm_node'])
    kind = it['kind']
    H = it['ceiling']
    dh = it['door_h']
    wall_col = lin(WALLS[kind])
    fkey, fcol = FLOORS[kind]
    rooms = {r['role']: [B(p) for p in r['poly']] for r in it['rooms']}
    full = Polygon(rooms['front']).union(Polygon(rooms['back'])) if 'back' in rooms else Polygon(rooms['front'])
    if full.geom_type != 'Polygon':
        full = max(full.geoms, key=lambda g: g.area)
    da, db = Vector((*B(it['door'][0]), 0)), Vector((*B(it['door'][1]), 0))
    n = Vector((it['inward'][0], -it['inward'][1], 0)).normalized()
    t = (db - da).normalized()
    # floors: front and back room, back room in plain boards or tiles
    for role, ring in rooms.items():
        col = fcol if role == 'front' else tuple(c * 0.85 for c in fcol)
        mb.poly(ring, FLOOR_Z, fkey if role == 'front' else ('stone' if kind in ('cafe', 'restaurant') else 'door'), lin(col))
        ceil.poly(ring, H, 'plaster', lin((0.92, 0.90, 0.86)), up=False)
    # walls around the whole room, with the door gap
    ring = list(full.exterior.coords)[:-1]
    if Polygon(ring).exterior.is_ccw is False:
        ring = ring[::-1]
    door_line = LineString([tuple(da.xy), tuple(db.xy)])
    for a, b in ring_edges(ring):
        L = (b - a).length
        if L < 1e-3:
            continue
        te = (b - a) / L
        inward = Vector((-te.y, te.x, 0))
        gaps = []
        # where the door passage (da..db pushed through the wall) crosses this edge
        if LineString([tuple(a.xy), tuple(b.xy)]).distance(door_line) < it['wall_t'] + 0.4 and abs(te.dot(t)) > 0.9:
            s0, s1 = sorted(((da - a).dot(te), (db - a).dot(te)))
            if s1 > 0 and s0 < L:
                gaps.append((s0, s1, dh))
        wall_with_gaps(mb, a, b, FLOOR_Z, H, gaps, 'plaster', wall_col, inward)
        # a wooden skirting board
        sk = [(g0, g1) for g0, g1, _ in gaps]
        s = 0.0
        for g0, g1 in sorted(sk) + [(L, L)]:
            if g0 - s > 0.05:
                p0, p1 = a + te * s + inward * 0.012, a + te * g0 + inward * 0.012
                mbf.quad([p0 + Vector((0, 0, FLOOR_Z)), p1 + Vector((0, 0, FLOOR_Z)), p1 + Vector((0, 0, 0.12)), p0 + Vector((0, 0, 0.12))],
                         'door', lin(DARKWOOD), want=inward)
            s = max(s, g1)
    # the door: reveal through the wall (facade to the room), threshold, lintel soffit, two leaves swung inward
    deep = it['wall_t']
    hits = [LineString([tuple((q + n * 0.0).xy), tuple((q + n * 2.0).xy)]).intersection(full.exterior) for q in (da, db)]
    for q, h_ in zip((da, db), hits):
        pts = [h_] if h_.geom_type == 'Point' else list(getattr(h_, 'geoms', []))
        if pts:
            deep = max(deep, min(Point(q.xy).distance(p) for p in pts))
    stone = lin((0.70, 0.66, 0.60))
    for q, side in ((da, t), (db, -t)):
        mb.quad([q, q + n * deep, q + n * deep + Vector((0, 0, dh)), q + Vector((0, 0, dh))], 'stone', stone, want=side)
    mb.quad([da + Vector((0, 0, dh)), db + Vector((0, 0, dh)), db + n * deep + Vector((0, 0, dh)), da + n * deep + Vector((0, 0, dh))],
            'stone', stone, want=Vector((0, 0, -1)))
    mb.quad([da - n * 0.02 + Vector((0, 0, FLOOR_Z)), db - n * 0.02 + Vector((0, 0, FLOOR_Z)), db + n * (deep + 0.02) + Vector((0, 0, FLOOR_Z)),
             da + n * (deep + 0.02) + Vector((0, 0, FLOOR_Z))], 'stone', stone, want=Vector((0, 0, 1)))
    leaf = lin(rng.choice([(0.10, 0.20, 0.14), (0.30, 0.08, 0.06), (0.24, 0.14, 0.07), (0.12, 0.15, 0.19), (0.42, 0.27, 0.13)]))
    W = (db - da).length
    for q, side in ((da, t), (db, -t)):
        # hinged at the inner corner of the reveal, opened 100 degrees against the room wall
        hinge = q + n * deep + side * 0.04
        a_ = math.radians(100)
        dirv = (side * math.cos(a_) + n * math.sin(a_)).normalized()
        c = hinge + dirv * (W / 4) + Vector((0, 0, FLOOR_Z + (dh - 0.06) / 2))
        az = Vector((0, 0, 1))
        ay = az.cross(dirv).normalized()
        mbf.box(c, dirv, ay, az, W / 4 - 0.01, 0.025, (dh - 0.06) / 2, 'door', leaf)
        mbf.box(c + az * 0.35, dirv, ay, az, W / 4 - 0.1, 0.03, (dh - 0.06) / 2 * 0.45, 'glass', lin((0.2, 0.2, 0.2)))
    # partition between front and back room, with a lintel over its opening
    if it.get('partition'):
        p0, p1 = (Vector((*B(q), 0)) for q in it['partition']['line'])
        o0, o1 = (Vector((*B(q), 0)) for q in it['partition']['opening'])
        tp = (p1 - p0).normalized()
        np_ = Vector((-tp.y, tp.x, 0))
        hw = it['partition']['t'] / 2
        s0, s1 = sorted(((o0 - p0).dot(tp), (o1 - p0).dot(tp)))
        for sgn in (-1, 1):
            a, b = p0 + np_ * hw * sgn, p1 + np_ * hw * sgn
            wall_with_gaps(mb, a, b, FLOOR_Z, H, [(s0, s1, 2.3)], 'plaster', wall_col, np_ * sgn)
        for s_ in (s0, s1):   # opening reveals
            q = p0 + tp * s_
            mb.quad([q - np_ * hw, q + np_ * hw, q + np_ * hw + Vector((0, 0, 2.3)), q - np_ * hw + Vector((0, 0, 2.3))], 'plaster', wall_col,
                    want=tp * (1 if s_ == s0 else -1))
        q0, q1 = p0 + tp * s0, p0 + tp * s1
        mb.quad([q0 - np_ * hw + Vector((0, 0, 2.3)), q1 - np_ * hw + Vector((0, 0, 2.3)), q1 + np_ * hw + Vector((0, 0, 2.3)),
                 q0 + np_ * hw + Vector((0, 0, 2.3))], 'plaster', wall_col, want=Vector((0, 0, -1)))
    # furniture
    for f in it['furniture']:
        furniture(Item(f, mbf, random.Random(int(f['seed'] * 1e6))), random.Random(int(f['seed'] * 1e6) + 1), kind)
    # lamps: a grid of pendants, each with a warm point light just under its shade
    for role, ring in rooms.items():
        P = Polygon(ring)
        inner = P.buffer(-0.7)
        if inner.is_empty:
            inner = P.buffer(-0.2)
        c0 = P.representative_point()
        cand = []
        # grid aligned with the door's facade
        for i in range(-12, 13):
            for j in range(-12, 13):
                q = Vector((c0.x, c0.y, 0)) + t * (i * LAMP_STEP) + n * (j * LAMP_STEP)
                if inner.contains(Point(q.x, q.y)):
                    cand.append(q)
        if not cand:
            q = Vector((c0.x, c0.y, 0))
            cand = [q]
        z_shade = H - 0.62
        for q in cand:
            mbf.box(q + Vector((0, 0, (H + z_shade + 0.2) / 2)), Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)),
                    0.006, 0.006, (H - z_shade - 0.2) / 2, 'metal', lin((0.1, 0.1, 0.1)))
            mbf.box(q + Vector((0, 0, z_shade + 0.1)), t, n, Vector((0, 0, 1)), 0.17, 0.17, 0.1, 'int_lamp', lin((1.0, 0.92, 0.78)), skip=('-z',))
            lights.append((q + Vector((0, 0, z_shade - 0.04)), role))
    # caps: the cut top of every wall of this house, at the ceiling
    return full


def build(LV, mat_fn, spec):
    """Build the interior objects. Returns dict(interiors, caps, ceiling, lights, stats)."""
    from shapely.geometry import Polygon
    from shapely.ops import unary_union
    mb, mbf, cap, ceil = IMB(), IMB(), IMB(), IMB()
    lights = []
    rooms_by_house = {}
    foot_by_house = {}
    for it in LV.get('interiors', []):
        full = build_interior(mb, mbf, ceil, it, lights)
        rooms_by_house.setdefault(it['house'], []).append(full)
        foot_by_house[it['house']] = Polygon([B(p) for p in it['hide_poly']]).buffer(-0.6, join_style=2, mitre_limit=2.0)
    for house, rooms in rooms_by_house.items():
        ring_area = foot_by_house[house].buffer(0.02, join_style=2).difference(unary_union([r.buffer(-0.0) for r in rooms]))
        # the partitions are inside the rooms: add their band to the cap as well
        for it in LV['interiors']:
            if it['house'] == house and it.get('partition'):
                from shapely.geometry import LineString
                ring_area = ring_area.union(LineString([B(q) for q in it['partition']['line']]).buffer(it['partition']['t'] / 2 + 0.005, cap_style=2))
        for g in (ring_area.geoms if hasattr(ring_area, 'geoms') else [ring_area]):
            if g.geom_type != 'Polygon' or g.area < 0.01:
                continue
            loops = [[Vector((x, y, 0)) for x, y in list(g.exterior.coords)[:-1]]] + \
                    [[Vector((x, y, 0)) for x, y in list(h.coords)[:-1]] for h in g.interiors]
            flat = [q for lp in loops for q in lp]
            for tri in mgeo.tessellate_polygon(loops):
                pts = [Vector((flat[i].x, flat[i].y, LV['interiors'][0]['ceiling'] + 0.002)) for i in tri]
                if (pts[1] - pts[0]).cross(pts[2] - pts[0]).z < 0:
                    pts = pts[::-1]
                cap.face(pts, 'int_cut', [(p.x, p.y) for p in pts], (0.1, 0.09, 0.08))
    out = dict(lights=[])
    out['interiors'] = mb.build('interiors', mat_fn, spec) if mb.f else None
    if out['interiors'] is not None:   # weld, so coplanar triangles become one lightmap island
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(out['interiors'].data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bm.to_mesh(out['interiors'].data)
        bm.free()
    out['props'] = mbf.build('int_props', mat_fn, spec) if mbf.f else None
    out['caps'] = cap.build('int_caps', mat_fn, spec) if cap.f else None
    out['ceiling'] = ceil.build('int_ceiling', mat_fn, spec) if ceil.f else None
    for k, (p, role) in enumerate(lights):
        ld = bpy.data.lights.new(f'int_lamp_{k}', 'POINT')
        ld.energy = LAMP_W
        ld.color = LAMP_COL
        ld.shadow_soft_size = 0.08
        ob = bpy.data.objects.new(f'int_lamp_{k}', ld)
        ob.location = p
        bpy.context.scene.collection.objects.link(ob)
        out['lights'].append(ob)
    out['stats'] = dict(rooms=len(LV.get('interiors', [])), faces=len(mb.f), prop_faces=len(mbf.f), cap_faces=len(cap.f), lamps=len(lights))
    return out
