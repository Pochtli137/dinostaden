"""City layout for Dinostaden: one deterministic description that Blender builds and the game plays on.

    python3 tools/layout.py [--seed 11] [--plot]

Writes:
  data/city.json                 every primitive Blender builds (boxes, roofs, props, lights), tagged with its bake chunk
  web/public/assets/level.json   what the game needs: blocks, houses, colliders, hiding spots, spawns, sun
  web/public/assets/nav.png      navigation grid, 0.5 m per pixel, one bit per walker size (see NAV_BITS)
  blender/cache/layout.png       top-down plot for checking (with --plot)

Coordinates are the game's (Three.js): x east, y up, z south, metres. Blender maps (x, z) to (x, -y).
A yaw of 0 means an object's front faces +z; yaw turns it counter-clockwise seen from above
(three.js rotation.y, Blender rotation_euler.z).
"""
import argparse
import json
import math
import os
import random

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

EDGES = [-80, -70, -30, -20, 20, 30, 70, 80]  # road, block, road, block, road, block, road
ROAD_Y, BLOCK_Y, FLOOR_Y = 0.0, 0.15, 0.22
SIDEWALK = 3.0
PERIM_IN, PERIM_SW, PERIM_OUT = 80.0, 83.0, 99.0
WALL_H = 3.0
EXT_T, INT_T = 0.3, 0.14
BOUND = 100.0
NAV_RES = 0.5
# walker radius per nav bit; bit 16 marks cells that block sight and bullets
NAV_BITS = {"player": (1, 0.3), "raptor": (2, 0.36), "trike": (4, 1.1), "trex": (8, 1.6)}
SIGHT_BIT = 16

OPENING = {"door": (0.0, 2.2), "window": (0.9, 2.2), "wide": (0.35, 2.9), "high": (1.5, 2.2), "arch": (0.0, 3.2)}

PRIMS, COLL, SPOTS, HOUSES, LIGHTS, SPAWNS = [], [], [], [], [], []


def r3(v):
    return [round(float(a), 3) for a in v]


def prim(**k):
    PRIMS.append(k)
    return k


def collide(x0, z0, x1, z1, top, kind):
    COLL.append([round(min(x0, x1), 3), round(min(z0, z1), 3), round(max(x0, x1), 3), round(max(z0, z1), 3), round(top, 2), kind])


def spot(p, house, what, scale=0.35):
    SPOTS.append({"p": r3(p), "house": house, "what": what, "s": scale})


# ---------------------------------------------------------------------------------------------
# Frames: everything inside a house or block is written in local coordinates and turned into the world here.

class Frame:
    """Local rect [0,w]x[0,d], front at local z=0 (facing local -z). theta turns it in the world (multiples of 90)."""

    def __init__(self, cx=0.0, cz=0.0, w=0.0, d=0.0, theta=0, chunk="", grp=None):
        self.cx, self.cz, self.w, self.d, self.theta = cx, cz, w, d, theta % 360
        self.c = round(math.cos(math.radians(theta)))
        self.s = round(math.sin(math.radians(theta)))
        self.chunk, self.grp = chunk, grp

    def p(self, lx, lz):
        x, z = lx - self.w / 2, lz - self.d / 2
        return (self.cx + x * self.c + z * self.s, self.cz - x * self.s + z * self.c)

    def rect(self, lx0, lz0, lx1, lz1):
        (ax, az), (bx, bz) = self.p(lx0, lz0), self.p(lx1, lz1)
        return min(ax, bx), min(az, bz), max(ax, bx), max(az, bz)

    def yaw(self, deg):
        return (deg + self.theta) % 360

    def box(self, l0, l1, y0, y1, mat, grp="inherit", coll=None, uv=None, chunk=None):
        x0, z0, x1, z1 = self.rect(l0[0], l0[1], l1[0], l1[1])
        if x1 - x0 < 1e-3 or z1 - z0 < 1e-3 or y1 - y0 < 1e-3:
            return
        g = self.grp if grp == "inherit" else grp
        k = dict(t="box", mn=r3((x0, y0, z0)), mx=r3((x1, y1, z1)), mat=mat, chunk=chunk or self.chunk, grp=g)
        if uv:
            k["uv"] = uv
        PRIMS.append(k)
        if coll:
            collide(x0, z0, x1, z1, y1, coll)

    def quad(self, l0, l1, y, mat, grp="inherit", chunk=None):
        x0, z0, x1, z1 = self.rect(l0[0], l0[1], l1[0], l1[1])
        g = self.grp if grp == "inherit" else grp
        PRIMS.append(dict(t="quad", rect=r3((x0, z0, x1, z1)), y=round(y, 3), mat=mat, chunk=chunk or self.chunk, grp=g))

    def glass(self, l0, l1, y0, y1, grp="inherit", mat="glass"):
        x0, z0, x1, z1 = self.rect(l0[0], l0[1], l1[0], l1[1])
        g = self.grp if grp == "inherit" else grp
        PRIMS.append(dict(t="glass", mn=r3((x0, y0, z0)), mx=r3((x1, y1, z1)), mat=mat, chunk=self.chunk, grp=g))

    def prop(self, kind, lx, lz, y, yaw=0, grp="inherit", **kw):
        x, z = self.p(lx, lz)
        g = self.grp if grp == "inherit" else grp
        k = dict(t="prop", kind=kind, pos=r3((x, y, z)), yaw=round(self.yaw(yaw), 2), chunk=self.chunk, grp=g)
        k.update(kw)
        PRIMS.append(k)
        return k

    def local_to_world_offset(self, lx, lz, yaw, ox, oz):
        """Point at offset (ox, oz) in the frame of an object at (lx, lz) with local yaw."""
        a = math.radians(yaw)
        px = lx + ox * math.cos(a) + oz * math.sin(a)
        pz = lz - ox * math.sin(a) + oz * math.cos(a)
        return self.p(px, pz)


WORLD = Frame()


# ---------------------------------------------------------------------------------------------
# Walls with openings

def wall(F, axis, a, b, c0, c1, y0, h, mat_lo, mat_hi, openings=(), trim="trim_white", coll=True, glass_mat="glass"):
    """Axis-aligned wall in frame F from a to b along `axis` ('x' or 'z'), spanning c0..c1 across it.
    mat_lo faces the low side of the cross axis, mat_hi the high side; when they differ the wall is two skins.
    openings: dicts with c (centre along the wall), w (width), kind (see OPENING), ext ('lo'/'hi': which side is outside)."""
    ops = sorted(openings, key=lambda o: o["c"])

    def seg(u0, u1, ya, yb, cc0, cc1, mat):
        if u1 - u0 < 1e-3:
            return
        if axis == "x":
            F.box((u0, cc0), (u1, cc1), ya, yb, mat)
        else:
            F.box((cc0, u0), (cc1, u1), ya, yb, mat)

    skins = [(c0, c1, mat_lo)] if mat_lo == mat_hi else [(c0, (c0 + c1) / 2, mat_lo), ((c0 + c1) / 2, c1, mat_hi)]
    for cc0, cc1, mat in skins:
        pos = a
        for o in ops:
            lo, hi = o["c"] - o["w"] / 2, o["c"] + o["w"] / 2
            sill, top = OPENING[o["kind"]]
            seg(pos, lo, y0, y0 + h, cc0, cc1, mat)
            seg(lo, hi, y0 + min(top, h), y0 + h, cc0, cc1, mat)
            if sill > 0:
                seg(lo, hi, y0, y0 + sill, cc0, cc1, mat)
            pos = hi
        seg(pos, b, y0, y0 + h, cc0, cc1, mat)
    # colliders: everything but door openings
    if coll:
        pos = a
        spans = []
        for o in ops:
            lo, hi = o["c"] - o["w"] / 2, o["c"] + o["w"] / 2
            if OPENING[o["kind"]][0] > 0:      # windows block walking and sight like the wall
                continue
            spans.append((pos, lo))
            pos = hi
        spans.append((pos, b))
        for u0, u1 in spans:
            if u1 - u0 < 1e-3:
                continue
            x0, z0, x1, z1 = F.rect(*((u0, c0, u1, c1) if axis == "x" else (c0, u0, c1, u1)))
            collide(x0, z0, x1, z1, y0 + h, "solid")
    # glass, frames, sills
    tw = 0.07
    for o in ops:
        lo, hi = o["c"] - o["w"] / 2, o["c"] + o["w"] / 2
        sill, top = OPENING[o["kind"]]
        top = min(top, h)
        mid = (c0 + c1) / 2
        out = o.get("ext", "lo")
        cout = c0 - 0.035 if out == "lo" else c1 + 0.035
        cin = c1 + 0.02 if out == "lo" else c0 - 0.02
        if o["kind"] in ("window", "wide", "high"):
            g0, g1 = (mid - 0.015, mid + 0.015)
            if axis == "x":
                F.glass((lo, g0), (hi, g1), y0 + sill, y0 + top, mat=glass_mat)
            else:
                F.glass((g0, lo), (g1, hi), y0 + sill, y0 + top, mat=glass_mat)
            # mullion for wide windows
            if o["w"] > 2.4:
                n = int(o["w"] // 1.8)
                for i in range(1, n + 1):
                    u = lo + o["w"] * i / (n + 1)
                    seg(u - 0.04, u + 0.04, y0 + sill, y0 + top, mid - 0.05, mid + 0.05, "metal_dark")
            # frame on the outside face and a sill ledge
            fa, fb = (cout - 0.0, c0) if out == "lo" else (c1, cout)
            for (u0, u1, ya, yb) in ((lo - tw, lo, y0 + sill, y0 + top + tw), (hi, hi + tw, y0 + sill, y0 + top + tw),
                                     (lo, hi, y0 + top, y0 + top + tw)):
                seg(u0, u1, ya, yb, min(fa, fb), max(fa, fb), trim)
            if sill > 0:
                la, lb = (c0 - 0.1, c0) if out == "lo" else (c1, c1 + 0.1)
                seg(lo - 0.06, hi + 0.06, y0 + sill - 0.06, y0 + sill, la, lb, trim)
                ia, ib = (c1, c1 + 0.05) if out == "lo" else (c0 - 0.05, c0)
                seg(lo, hi, y0 + sill - 0.03, y0 + sill, ia, ib, trim)
        elif o["kind"] == "door":
            for (ca, cb) in ((c0 - 0.03, c0), (c1, c1 + 0.03)):
                for (u0, u1, ya, yb) in ((lo - tw, lo, y0, y0 + top + tw), (hi, hi + tw, y0, y0 + top + tw),
                                         (lo, hi, y0 + top, y0 + top + tw)):
                    seg(u0, u1, ya, yb, ca, cb, trim)
            # open door leaf, flat against the jamb, swung to the inside
            if o.get("leaf", True):
                lw = o["w"] - 0.06
                inside_hi = out == "lo"
                ca = c1 if inside_hi else c0 - lw
                cb = c1 + lw if inside_hi else c0
                u0 = lo + 0.01
                leaf = o.get("leaf_mat", "door_white")
                seg(u0, u0 + 0.05, y0 + 0.01, y0 + top - 0.02, ca, cb, leaf)
                x0, z0, x1, z1 = F.rect(*((u0, ca, u0 + 0.05, cb) if axis == "x" else (ca, u0, cb, u0 + 0.05)))
                collide(x0, z0, x1, z1, y0 + top, "low")


# ---------------------------------------------------------------------------------------------
# Furniture: footprints (width along the wall, depth into the room, height) and their hiding spots

FURN = {
    "sofa": (2.2, 1.25, 0.85), "armchair": (0.9, 0.9, 0.85), "tv_bench": (1.7, 0.48, 1.3), "bookshelf": (1.0, 0.36, 2.0),
    "bed_double": (1.7, 2.15, 0.9), "bed_single": (1.05, 2.05, 0.8), "nightstand": (0.45, 0.42, 0.55),
    "wardrobe": (1.2, 0.62, 2.1), "desk": (1.25, 0.65, 0.76), "toy_box": (0.85, 0.5, 0.5), "plant": (0.55, 0.55, 1.3),
    "counter": (3.0, 0.64, 0.92), "fridge": (0.72, 0.7, 1.9), "bathtub": (1.75, 0.8, 0.58), "toilet": (0.45, 0.7, 0.8),
    "sink": (0.65, 0.48, 1.6), "washer": (0.62, 0.62, 0.88), "floor_lamp": (0.4, 0.4, 1.7), "dresser": (1.0, 0.5, 0.9),
    "shop_shelf": (2.4, 0.9, 1.8), "fridge_display": (2.4, 0.85, 2.1), "shop_counter": (2.4, 0.8, 1.05),
    "crate_stack": (1.2, 1.0, 1.4), "cafe_counter": (3.0, 0.8, 1.1),
}
# hiding spots in the furniture's own frame: (x, y, z, what, scale); z+ is towards the room
FURN_SPOTS = {
    "bed_double": [(0.25, 0.17, 0.25, "under the bed", 0.26)],
    "bed_single": [(0.0, 0.17, 0.2, "under the bed", 0.26)],
    "wardrobe": [(0.2, 0.32, 0.02, "in the wardrobe", 0.34)],
    "desk": [(0.25, 0.2, -0.12, "under the desk", 0.32)],
    "sofa": [(0.6, 0.2, -0.47, "behind the sofa", 0.3)],
    "tv_bench": [(-0.45, 0.16, 0.0, "in the TV bench", 0.22)],
    "bookshelf": [(0.0, 0.16, 0.02, "on the bottom shelf", 0.26)],
    "toy_box": [(0.0, 0.32, 0.0, "in the toy box", 0.3)],
    "counter": [(0.95, 0.22, 0.02, "in the kitchen cupboard", 0.3)],
    "bathtub": [(0.3, 0.3, 0.0, "in the bathtub", 0.34)],
    "dresser": [(0.0, 0.2, -0.05, "behind the dresser", 0.24)],
    "shop_shelf": [(0.6, 0.12, 0.3, "on the bottom shelf", 0.28)],
    "fridge_display": [(-0.6, 0.18, 0.1, "in the fridge", 0.3)],
    "shop_counter": [(0.5, 0.2, -0.15, "behind the counter", 0.32)],
    "crate_stack": [(0.0, 0.2, 0.55, "behind the crates", 0.3)],
    "cafe_counter": [(-0.8, 0.22, -0.15, "behind the café counter", 0.32)],
}
LOW = {"plant", "floor_lamp"}  # too small to block walking


def rect_overlap(a, b, m=0.0):
    return a[0] < b[2] + m and b[0] < a[2] + m and a[1] < b[3] + m and b[1] < a[3] + m


class Room:
    def __init__(self, F, name, kind, rect, hid):
        self.F, self.name, self.kind, self.r, self.hid = F, name, kind, rect, hid
        self.taken = []      # local footprints already used (furniture, door clearances)
        self.windows = {"n": [], "s": [], "w": [], "e": []}

    def door(self, side, lo, hi):
        x0, z0, x1, z1 = self.r
        m = 0.25
        if side == "n":
            self.taken.append((lo - m, z0 - 0.1, hi + m, z0 + 1.1))
        elif side == "s":
            self.taken.append((lo - m, z1 - 1.1, hi + m, z1 + 0.1))
        elif side == "w":
            self.taken.append((x0 - 0.1, lo - m, x0 + 1.1, hi + m))
        else:
            self.taken.append((x1 - 1.1, lo - m, x1 + 0.1, hi + m))

    def window(self, side, lo, hi):
        self.windows[side].append((lo, hi))

    def place(self, rng, kind, sides=("n", "s", "w", "e"), gap=0.02, require=False, **kw):
        """Put furniture with its back against one of the room's walls; returns (lx, lz, yaw, footprint) or None."""
        w, d, h = FURN[kind]
        x0, z0, x1, z1 = self.r
        cands = []
        for side in sides:
            if side in ("n", "s"):
                lo, hi = x0 + w / 2 + 0.05, x1 - w / 2 - 0.05
            else:
                lo, hi = z0 + w / 2 + 0.05, z1 - w / 2 - 0.05
            if hi < lo:
                continue
            n = max(1, int((hi - lo) / 0.25))
            for i in range(n + 1):
                u = lo + (hi - lo) * i / n
                if side == "n":
                    fp, yaw, c = (u - w / 2, z0 + gap, u + w / 2, z0 + gap + d), 0, (u, z0 + gap + d / 2)
                elif side == "s":
                    fp, yaw, c = (u - w / 2, z1 - gap - d, u + w / 2, z1 - gap), 180, (u, z1 - gap - d / 2)
                elif side == "w":
                    fp, yaw, c = (x0 + gap, u - w / 2, x0 + gap + d, u + w / 2), 90, (x0 + gap + d / 2, u)
                else:
                    fp, yaw, c = (x1 - gap - d, u - w / 2, x1 - gap, u + w / 2), 270, (x1 - gap - d / 2, u)
                if h > 1.0:
                    if any(lo2 - 0.1 < u + w / 2 and u - w / 2 < hi2 + 0.1 for lo2, hi2 in self.windows[side]):
                        continue
                if any(rect_overlap(fp, t) for t in self.taken):
                    continue
                cands.append((c, yaw, fp))
        if not cands:
            if require:
                print(f"  ! no room for {kind} in {self.hid}/{self.name}")
            return None
        c, yaw, fp = rng.choice(cands)
        self.taken.append(fp)
        if kind.startswith("counter"):
            side = {0: "n", 180: "s", 90: "w", 270: "e"}[yaw]
            u = c[0] if side in "ns" else c[1]
            kw["uppers"] = not any(lo2 - 0.1 < u + w / 2 and u - w / 2 < hi2 + 0.1 for lo2, hi2 in self.windows[side])
        self.put(kind, c[0], c[1], yaw, fp, **kw)
        return c[0], c[1], yaw, fp

    def put(self, kind, lx, lz, yaw, fp=None, spots=True, coll=True, **kw):
        F = self.F
        F.prop(kind, lx, lz, FLOOR_Y, yaw, **kw)
        if fp is None:
            w, d, _ = FURN.get(kind, (0.5, 0.5, 0.5))
            if yaw % 180 == 90:
                w, d = d, w
            fp = (lx - w / 2, lz - d / 2, lx + w / 2, lz + d / 2)
            self.taken.append(fp)
        if coll and kind not in LOW:
            x0, z0, x1, z1 = F.rect(*fp)
            sh = 0.05
            collide(x0 + sh, z0 + sh, x1 - sh, z1 - sh, FLOOR_Y + FURN.get(kind, (0, 0, 1.0))[2], "low")
        if spots:
            for (ox, oy, oz, what, sc) in FURN_SPOTS.get(kind, []):
                wx, wz = F.local_to_world_offset(lx, lz, yaw, ox, oz)
                spot((wx, FLOOR_Y + oy, wz), self.hid, what, sc)

    def center_item(self, rng, kind, **kw):
        x0, z0, x1, z1 = self.r
        w, d, h = FURN.get(kind, (1, 1, 1))
        for _ in range(40):
            lx = rng.uniform(x0 + 1.0 + w / 2, max(x0 + 1.0 + w / 2, x1 - 1.0 - w / 2))
            lz = rng.uniform(z0 + 1.0 + d / 2, max(z0 + 1.0 + d / 2, z1 - 1.0 - d / 2))
            fp = (lx - w / 2, lz - d / 2, lx + w / 2, lz + d / 2)
            if not any(rect_overlap(fp, t, 0.3) for t in self.taken):
                self.taken.append(fp)
                self.put(kind, lx, lz, 0, fp, **kw)
                return lx, lz
        return None


# dining table with chairs, coffee table, rug: not in FURN because they are free-standing
FURN.update({"dining_set": (2.3, 1.9, 0.78), "coffee_table": (1.1, 0.6, 0.42), "rug": (2.4, 1.7, 0.01),
             "reading_table": (2.0, 1.6, 0.76), "bean_bags": (2.0, 1.4, 0.6), "fruit_stand": (2.0, 1.2, 0.9),
             "cafe_table": (1.6, 1.6, 0.76)})
FURN_SPOTS.update({"dining_set": [(0.3, 0.2, 0.1, "under the kitchen table", 0.34)],
                   "coffee_table": [(0.2, 0.16, 0.0, "under the coffee table", 0.24)],
                   "reading_table": [(0.4, 0.2, 0.0, "under the reading table", 0.34)],
                   "bean_bags": [(0.0, 0.15, -0.55, "between the bean bags", 0.3)],
                   "fruit_stand": [(0.5, 0.15, 0.0, "under the fruit stand", 0.3)],
                   "cafe_table": [(0.2, 0.2, 0.2, "under a café table", 0.32)]})
LOW |= {"rug"}


def furnish(room, rng):
    k = room.kind
    if k == "living":
        sofa = room.place(rng, "sofa", require=True)
        if sofa:
            lx, lz, yaw, fp = sofa
            a = math.radians(yaw)
            tx, tz = lx + 1.15 * math.sin(a), lz + 1.15 * math.cos(a)
            w, d, _ = FURN["coffee_table"]
            ww, dd = (d, w) if yaw % 180 == 90 else (w, d)
            ftp = (tx - ww / 2, tz - dd / 2, tx + ww / 2, tz + dd / 2)
            room.taken.append(ftp)
            room.put("coffee_table", tx, tz, yaw, ftp)
            room.put("rug", tx, tz, yaw, spots=False, coll=False, color=rng.choice(["rug_red", "rug_blue", "rug_beige"]))
            opp = {0: "s", 180: "n", 90: "e", 270: "w"}[yaw]
            room.place(rng, "tv_bench", sides=(opp,))
        room.place(rng, "bookshelf")
        room.place(rng, "armchair", fabric=rng.choice(["fabric_mustard", "fabric_teal", "fabric_rose"]))
        room.place(rng, "plant")
        room.place(rng, "floor_lamp")
    elif k in ("bedroom", "kids"):
        bed = "bed_double" if k == "bedroom" else "bed_single"
        room.place(rng, bed, require=True, cover=rng.choice(["cover_blue", "cover_white", "cover_green", "cover_pink", "cover_yellow"]))
        room.place(rng, "wardrobe")
        room.place(rng, "desk" if k == "kids" else "dresser")
        if k == "kids":
            room.place(rng, "toy_box")
            room.place(rng, "bookshelf")
            room.center_item(rng, "rug", spots=False, coll=False, color=rng.choice(["rug_blue", "rug_green", "rug_red"]))
        else:
            room.place(rng, "nightstand")
            room.place(rng, "plant")
    elif k == "kitchen":
        if not room.place(rng, "counter"):
            FURN["counter_short"] = (2.0, 0.64, 0.92)
            FURN_SPOTS["counter_short"] = [(0.5, 0.22, 0.02, "in the kitchen cupboard", 0.3)]
            room.place(rng, "counter_short", require=True)
        room.place(rng, "fridge")
        room.center_item(rng, "dining_set")
        room.place(rng, "plant")
    elif k == "bath":
        room.place(rng, "bathtub", require=True)
        room.place(rng, "toilet")
        room.place(rng, "sink")
        room.place(rng, "washer")


# ---------------------------------------------------------------------------------------------
# Buildings

PLASTER = ["plaster_cream", "plaster_salmon", "plaster_mint", "plaster_sky", "plaster_ochre", "plaster_white", "plaster_lilac"]
DOORS = ["door_red", "door_blue", "door_green", "door_yellow", "door_white"]


def villa(hid, cx, cz, theta, rng, chunk, ext_mat):
    W = rng.choice([11.6, 12.0, 12.4])
    D = rng.choice([9.2, 9.6, 10.0])
    grp = f"cut_{hid}"
    F = Frame(cx, cz, W, D, theta, chunk, None)
    T, t = EXT_T, INT_T
    a = round(rng.uniform(5.4, 6.4), 2)
    b1 = round(rng.uniform(4.5, 5.2), 2)
    b2 = round(rng.uniform(4.3, 4.9), 2)
    bw = 2.7
    y0, h = FLOOR_Y, WALL_H
    iw = "wall_interior"
    door_right = rng.random() < 0.5
    fd = a + 1.35 if door_right else a - 1.35
    back_door = rng.random() < 0.6
    lb_rb = rng.random() < 0.5
    rooms = {
        "living": Room(F, "living", "living", (T, T, a - t / 2, b1 - t / 2), hid),
        "bedroom": Room(F, "bedroom", "bedroom", (T, b1 + t / 2, a - t / 2, D - T), hid),
        "kitchen": Room(F, "kitchen", "kitchen", (a + t / 2, T, W - T, b2 - t / 2), hid),
        "kids": Room(F, "kids", "kids", (a + t / 2, b2 + t / 2, W - bw - t / 2, D - T), hid),
        "bath": Room(F, "bath", "bath", (W - bw + t / 2, b2 + t / 2, W - T, D - T), hid),
    }
    # floors and plinth
    floor_mats = {"living": rng.choice(["parquet", "laminate"]), "bedroom": "laminate", "kids": rng.choice(["laminate", "parquet"]),
                  "kitchen": "tiles_check", "bath": "tiles_grey"}
    for name, R in rooms.items():
        x0, z0, x1, z1 = R.r
        F.quad((x0 - t / 2, z0 - t / 2), (x1 + t / 2, z1 + t / 2), y0, floor_mats[name])
    F.box((-0.05, -0.05), (W + 0.05, D + 0.05), BLOCK_Y - 0.05, y0, "plinth", grp=None)
    # exterior walls (two skins: outside plaster or brick, inside paint)
    ops_front = [{"c": fd, "w": 1.6, "kind": "door", "ext": "lo", "leaf_mat": rng.choice(DOORS)}]
    lw = (T + 0.7, a - t / 2 - 0.7)
    win_l = min(max((lw[0] + lw[1]) / 2 - 0.6, lw[0] + 0.8), lw[1] - 0.8)
    if abs(win_l - fd) < 2.0:
        win_l = lw[0] + 1.0
    kx = (a + W) / 2 + 0.7
    if abs(kx - fd) < 2.0:
        kx = W - T - 1.2
    ops_front += [{"c": win_l, "w": 1.6, "kind": "window", "ext": "lo"}, {"c": kx, "w": 1.4, "kind": "window", "ext": "lo"}]
    ops_back = [{"c": max(T + 1.1, a / 2 - (0.8 if back_door else 0)), "w": 1.6, "kind": "window", "ext": "hi"},
                {"c": (a + W - bw) / 2, "w": 1.2, "kind": "window", "ext": "hi"},
                {"c": W - bw / 2, "w": 0.8, "kind": "high", "ext": "hi"}]
    if back_door:
        ops_back.append({"c": a - 1.0, "w": 1.3, "kind": "door", "ext": "hi", "leaf_mat": "door_white"})
    ops_left = [{"c": b1 / 2, "w": 1.4, "kind": "window", "ext": "lo"}, {"c": (b1 + D) / 2, "w": 1.4, "kind": "window", "ext": "lo"}]
    ops_right = [{"c": b2 / 2, "w": 1.2, "kind": "window", "ext": "hi"}, {"c": (b2 + D) / 2 + 0.3, "w": 0.7, "kind": "high", "ext": "hi"}]
    F.grp = None
    wall(F, "x", 0, W, 0, T, y0, h, ext_mat, iw, ops_front)
    wall(F, "x", 0, W, D - T, D, y0, h, iw, ext_mat, ops_back)
    wall(F, "z", T / 2, D - T / 2, 0, T, y0, h, ext_mat, iw, ops_left)
    wall(F, "z", T / 2, D - T / 2, W - T, W, y0, h, iw, ext_mat, ops_right)
    # register windows and doors with rooms so furniture keeps clear
    def reg(side, ops, room_by_u):
        for o in ops:
            lo, hi = o["c"] - o["w"] / 2, o["c"] + o["w"] / 2
            R = room_by_u(o["c"])
            if o["kind"] == "door":
                R.door(side, lo, hi)
            else:
                R.window(side, lo, hi)
    reg("n", ops_front, lambda u: rooms["living"] if u < a else rooms["kitchen"])
    reg("s", ops_back, lambda u: rooms["bedroom"] if u < a else (rooms["kids"] if u < W - bw else rooms["bath"]))
    reg("w", ops_left, lambda u: rooms["living"] if u < b1 else rooms["bedroom"])
    reg("e", ops_right, lambda u: rooms["kitchen"] if u < b2 else rooms["bath"])
    # partitions
    d1 = min(b1, b2) / 2 + 0.1
    p1 = [{"c": d1, "w": 1.4, "kind": "door", "ext": "lo"}]
    if lb_rb:
        p1.append({"c": (max(b1, b2) + D) / 2, "w": 1.4, "kind": "door", "ext": "lo"})
    wall(F, "z", T, D - T, a - t / 2, a + t / 2, y0, h, iw, iw, p1)
    rooms["living"].door("e", d1 - 0.65, d1 + 0.65)
    rooms["kitchen"].door("w", d1 - 0.65, d1 + 0.65)
    if lb_rb:
        u = (max(b1, b2) + D) / 2
        rooms["bedroom"].door("e", u - 0.65, u + 0.65)
        rooms["kids"].door("w", u - 0.65, u + 0.65)
    dl = max(T + 1.0, min(a * 0.62, a - t / 2 - 0.9))
    wall(F, "x", T, a - t / 2, b1 - t / 2, b1 + t / 2, y0, h, iw, iw, [{"c": dl, "w": 1.4, "kind": "door", "ext": "lo"}])
    rooms["living"].door("s", dl - 0.65, dl + 0.65)
    rooms["bedroom"].door("n", dl - 0.65, dl + 0.65)
    dk = (a + W - bw) / 2
    db = W - bw / 2
    wall(F, "x", a + t / 2, W - T, b2 - t / 2, b2 + t / 2, y0, h, iw, iw,
         [{"c": dk, "w": 1.4, "kind": "door", "ext": "lo"}, {"c": db, "w": 1.3, "kind": "door", "ext": "lo"}])
    rooms["kitchen"].door("s", dk - 0.65, dk + 0.65)
    rooms["kitchen"].door("s", db - 0.6, db + 0.6)
    rooms["kids"].door("n", dk - 0.65, dk + 0.65)
    rooms["bath"].door("n", db - 0.6, db + 0.6)
    wall(F, "z", b2 + t / 2, D - T, W - bw - t / 2, W - bw + t / 2, y0, h, iw, iw, [])
    # ceiling, lights, roof: hidden while the player is inside
    F.grp = grp
    F.box((T, T), (W - T, D - T), y0 + h, y0 + h + 0.12, "ceiling")
    for name, R in rooms.items():
        x0, z0, x1, z1 = R.r
        F.prop("ceiling_lamp", (x0 + x1) / 2, (z0 + z1) / 2, y0 + h)
        px, pz = F.p((x0 + x1) / 2, (z0 + z1) / 2)
        LIGHTS.append({"pos": r3((px, y0 + h - 0.35, pz)), "size": round(min(x1 - x0, z1 - z0) * 0.5, 2),
                       "power": round(55 * (x1 - x0) * (z1 - z0) / 12, 1), "color": [1.0, 0.82, 0.62]})
    roof_mat = rng.choice(["roof_clay", "roof_slate"])
    ridge = "x"
    prim(t="roof", rect=r3(F.rect(-0.45, -0.45, W + 0.45, D + 0.45)), y=round(y0 + h + 0.12, 3),
         axis=("x" if F.theta % 180 == 0 else "z"), pitch=32, mat=roof_mat, gable=ext_mat, chunk=chunk, grp=grp)
    cx_, cz_ = F.p(W * rng.choice([0.25, 0.75]), D * 0.3)
    prim(t="box", mn=r3((cx_ - 0.35, y0 + h, cz_ - 0.35)), mx=r3((cx_ + 0.35, y0 + h + 3.6, cz_ + 0.35)), mat="brick", chunk=chunk, grp=grp)
    F.grp = None
    # furniture
    for R in rooms.values():
        furnish(R, rng)
    fx0, fz0, fx1, fz1 = F.rect(0, 0, W, D)
    HOUSES.append({"id": hid, "kind": "villa", "rect": r3((fx0, fz0, fx1, fz1)), "floorY": y0, "top": y0 + h,
                   "cut": grp, "rooms": [{"name": n, "rect": r3(F.rect(*R.r))} for n, R in rooms.items()],
                   "door": r3(F.p(fd, -1.2))})
    return F, fd


SHOPS = {
    "toys": ("LEKSAKER", "sign_red"),
    "food": ("MATBUTIK", "sign_green"),
    "library": ("BIBLIOTEK", "sign_blue"),
    "cafe": ("KAFÉ", "sign_orange"),
}


def shop(hid, kind, F0, lx0, lz0, rng, chunk):
    """Single-storey shop with a glass front, sales floor and a store room; flat roof hidden while inside."""
    W, D, H = 16.0, 11.0, 4.0
    cx, cz = F0.p(lx0 + W / 2, lz0 + D / 2)
    F = Frame(cx, cz, W, D, F0.theta, chunk, None)
    grp = f"cut_{hid}"
    y0 = FLOOR_Y
    T, t = EXT_T, INT_T
    ext = rng.choice(["brick", "plaster_white", "plaster_cream", "facade"])
    iw = "wall_interior"
    sales = Room(F, "sales", kind, (T, T, W - T, 7.6 - t / 2), hid)
    store = Room(F, "store", "store", (T, 7.6 + t / 2, W - T, D - T), hid)
    F.quad((T, T), (W - T, D - T), y0, "shop_floor" if kind != "library" else "parquet")
    F.box((-0.05, -0.05), (W + 0.05, D + 0.05), BLOCK_Y - 0.05, y0, "plinth")
    door_c = W / 2
    front = [{"c": door_c, "w": 2.2, "kind": "door", "ext": "lo", "leaf": False},
             {"c": 3.5, "w": 4.6, "kind": "wide", "ext": "lo"}, {"c": W - 3.5, "w": 4.6, "kind": "wide", "ext": "lo"}]
    wall(F, "x", 0, W, 0, T, y0, H, ext, iw, front, trim="metal_dark")
    sales.door("n", door_c - 1.1, door_c + 1.1)
    sales.window("n", 1.2, 5.8)
    sales.window("n", W - 5.8, W - 1.2)
    back = [{"c": W - 2.0, "w": 1.3, "kind": "door", "ext": "hi", "leaf_mat": "door_metal"}]
    wall(F, "x", 0, W, D - T, D, y0, H, iw, ext, back)
    store.door("s", W - 2.65, W - 1.35)
    side_ops = [{"c": 3.5, "w": 1.8, "kind": "window", "ext": "lo"}]
    wall(F, "z", T / 2, D - T / 2, 0, T, y0, H, ext, iw, side_ops)
    sales.window("w", 2.6, 4.4)
    wall(F, "z", T / 2, D - T / 2, W - T, W, y0, H, iw, ext, [{"c": 3.5, "w": 1.8, "kind": "window", "ext": "hi"}])
    sales.window("e", 2.6, 4.4)
    pd = 3.0
    wall(F, "x", T, W - T, 7.6 - t / 2, 7.6 + t / 2, y0, H, iw, iw, [{"c": pd, "w": 1.3, "kind": "door", "ext": "lo"}])
    sales.door("s", pd - 0.65, pd + 0.65)
    store.door("n", pd - 0.65, pd + 0.65)
    # roof, parapet, sign: hidden while inside
    F.grp = grp
    F.box((0, 0), (W, D), y0 + H, y0 + H + 0.3, "roof_flat")
    for (a, b) in (((0, 0), (W, 0.25)), ((0, D - 0.25), (W, D)), ((0, 0), (0.25, D)), ((W - 0.25, 0), (W, D))):
        F.box(a, b, y0 + H + 0.3, y0 + H + 0.9, ext)
    F.box((1.0, 3.0), (2.6, 4.4), y0 + H + 0.3, y0 + H + 1.3, "metal_grey")
    F.box((W - 4.0, 6.0), (W - 2.0, 8.0), y0 + H + 0.3, y0 + H + 1.0, "metal_grey")
    for R in (sales, store):
        x0, z0, x1, z1 = R.r
        for i in range(2 if R is sales else 1):
            lx = x0 + (x1 - x0) * (i + 1) / (3 if R is sales else 2)
            px, pz = F.p(lx, (z0 + z1) / 2)
            F.prop("ceiling_panel", lx, (z0 + z1) / 2, y0 + H)
            LIGHTS.append({"pos": r3((px, y0 + H - 0.3, pz)), "size": 1.4, "power": 260, "color": [1.0, 0.92, 0.8]})
    F.grp = None
    # sign over the door, on the facade (stays visible)
    text, sign = SHOPS[kind]
    F.box((door_c - 4.2, -0.32), (door_c + 4.2, -0.02), y0 + H - 1.15, y0 + H - 0.1, sign)
    F.prop("sign_text", door_c, -0.33, y0 + H - 0.63, 180, text=text, size=0.62)
    # awning
    F.box((1.0, -1.3), (W - 1.0, -0.02), y0 + 2.95, y0 + 3.05, sign)
    # interior
    if kind == "library":
        for i, lx in enumerate((3.0, 6.0, 10.0, 13.0)):
            sales.put("bookshelf", lx, 6.9, 180, (lx - 0.5, 6.7, lx + 0.5, 7.1))
        for lx in (4.4, 11.6):
            sales.put("shop_shelf", lx, 4.4, 0, (lx - 1.2, 4.0, lx + 1.2, 4.9), shelf="books")
        sales.put("reading_table", 8.0, 2.7, 0, (7.0, 1.9, 9.0, 3.5))
        sales.put("bean_bags", 13.4, 2.3, 0, (12.4, 1.6, 14.4, 3.0))
        sales.put("shop_counter", 2.3, 2.3, 90, (1.9, 1.1, 2.7, 3.5))
    elif kind == "cafe":
        sales.put("cafe_counter", 8.0, 6.9, 180, (6.5, 6.5, 9.5, 7.3))
        for (lx, lz) in ((3.2, 2.6), (6.4, 4.2), (10.0, 2.6), (13.0, 4.4), (3.2, 5.2)):
            sales.put("cafe_table", lx, lz, 0, (lx - 0.8, lz - 0.8, lx + 0.8, lz + 0.8))
    else:
        goods = "toys" if kind == "toys" else "food"
        for lx in (3.6, 8.0, 12.4):
            sales.put("shop_shelf", lx, 4.6, 90 if False else 0, (lx - 1.2, 4.15, lx + 1.2, 5.05), shelf=goods)
        if kind == "food":
            sales.put("fridge_display", 8.0, 7.0, 180, (6.8, 6.6, 9.2, 7.45))
            sales.put("fruit_stand", 12.8, 2.2, 0, (11.8, 1.6, 13.8, 2.8))
        else:
            sales.put("shop_shelf", 8.0, 6.9, 180, (6.8, 6.5, 9.2, 7.4), shelf="toys")
        sales.put("shop_counter", 2.6, 2.3, 90, (2.2, 1.1, 3.0, 3.5))
    for lx in (6.5, 10.0, 13.6):
        store.put("crate_stack", lx, 9.2, 180, (lx - 0.6, 8.7, lx + 0.6, 9.7))
    fx0, fz0, fx1, fz1 = F.rect(0, 0, W, D)
    HOUSES.append({"id": hid, "kind": kind, "rect": r3((fx0, fz0, fx1, fz1)), "floorY": y0, "top": y0 + H, "cut": grp,
                   "rooms": [{"name": "sales", "rect": r3(F.rect(*sales.r))}, {"name": "store", "rect": r3(F.rect(*store.r))}],
                   "door": r3(F.p(door_c, -1.5))})


def closed_building(F, lx0, lz0, lx1, lz1, height, mat, rng, front_sides="n", shutters=True):
    """A tall building nobody goes into: facade with windows on the given sides, ground-floor shutters, flat roof."""
    y0 = BLOCK_Y
    F.box((lx0, lz0), (lx1, lz1), y0, y0 + height, mat, coll="solid")
    F.box((lx0 - 0.15, lz0 - 0.15), (lx1 + 0.15, lz1 + 0.15), y0 + height, y0 + height + 0.5, "concrete")
    floors = int((height - 1.0) // 3.2)
    for side in "nswe":
        if side not in front_sides:
            continue
        if side in "ns":
            u0, u1 = lx0, lx1
            c = lz0 if side == "n" else lz1
            sgn = -1 if side == "n" else 1
        else:
            u0, u1 = lz0, lz1
            c = lx0 if side == "w" else lx1
            sgn = -1 if side == "w" else 1
        n = max(1, int((u1 - u0 - 1.0) // 3.0))
        step = (u1 - u0) / n
        for f in range(floors):
            yb = y0 + 3.4 + f * 3.2 + 0.9 if True else 0
            for i in range(n):
                u = u0 + step * (i + 0.5)
                a, b = (u - 0.65, u + 0.65)
                if f == 0 and shutters:
                    pass
                lo, hi = (c, c + sgn * 0.06)
                cmin, cmax = min(lo, hi), max(lo, hi)
                if side in "ns":
                    F.box((a, cmin), (b, cmax), yb, yb + 1.5, "window_dark")
                    F.box((a - 0.08, min(c, c + sgn * 0.12)), (b + 0.08, max(c, c + sgn * 0.12)), yb - 0.1, yb, "trim_white")
                else:
                    F.box((cmin, a), (cmax, b), yb, yb + 1.5, "window_dark")
                    F.box((min(c, c + sgn * 0.12), a - 0.08), (max(c, c + sgn * 0.12), b + 0.08), yb - 0.1, yb, "trim_white")
        # ground floor: shop fronts with shutters, and a cornice band
        for i in range(n):
            u = u0 + step * (i + 0.5)
            a, b = (u - step / 2 + 0.35, u + step / 2 - 0.35)
            if b - a < 1.0:
                continue
            lo, hi = c, c + sgn * 0.05
            m = "shutter" if (shutters and rng.random() < 0.7) else "window_dark"
            if side in "ns":
                F.box((a, min(lo, hi)), (b, max(lo, hi)), y0 + 0.3, y0 + 2.8, m)
            else:
                F.box((min(lo, hi), a), (max(lo, hi), b), y0 + 0.3, y0 + 2.8, m)
        lo, hi = c, c + sgn * 0.18
        if side in "ns":
            F.box((u0, min(lo, hi)), (u1, max(lo, hi)), y0 + 3.0, y0 + 3.3, "concrete")
        else:
            F.box((min(lo, hi), u0), (max(lo, hi), u1), y0 + 3.0, y0 + 3.3, "concrete")
    # roof clutter
    for _ in range(rng.randint(1, 3)):
        w = rng.uniform(1.2, 2.5)
        x = rng.uniform(lx0 + 1.5, lx1 - 1.5 - w)
        z = rng.uniform(lz0 + 1.5, lz1 - 1.5 - w)
        F.box((x, z), (x + w, z + w * 0.8), y0 + height + 0.5, y0 + height + 1.6, "metal_grey")


# ---------------------------------------------------------------------------------------------
# Blocks

def block_rect(i, j):
    return EDGES[1 + 2 * i], EDGES[1 + 2 * j], EDGES[2 + 2 * i], EDGES[2 + 2 * j]


def sidewalk(x0, z0, x1, z1, chunk, ring=SIDEWALK):
    """Raised block: curb band and paved ring; returns the inner lot rect."""
    c = 0.3
    for (a0, b0, a1, b1) in ((x0, z0, x1, z0 + c), (x0, z1 - c, x1, z1), (x0, z0 + c, x0 + c, z1 - c), (x1 - c, z0 + c, x1, z1 - c)):
        prim(t="box", mn=r3((a0, -0.1, b0)), mx=r3((a1, BLOCK_Y + 0.01, b1)), mat="curb", chunk=chunk, grp=None)
    ix0, iz0, ix1, iz1 = x0 + ring, z0 + ring, x1 - ring, z1 - ring
    for (a0, b0, a1, b1) in ((x0 + c, z0 + c, x1 - c, iz0), (x0 + c, iz1, x1 - c, z1 - c), (x0 + c, iz0, ix0, iz1), (ix1, iz0, x1 - c, iz1)):
        tile_quads(a0, b0, a1, b1, BLOCK_Y, "pavement", chunk)
    return ix0, iz0, ix1, iz1


def tile_quads(x0, z0, x1, z1, y, mat, chunk, step=10.0, grp=None):
    nx = max(1, int(math.ceil((x1 - x0) / step - 1e-6)))
    nz = max(1, int(math.ceil((z1 - z0) / step - 1e-6)))
    for i in range(nx):
        for j in range(nz):
            a0 = x0 + (x1 - x0) * i / nx
            a1 = x0 + (x1 - x0) * (i + 1) / nx
            b0 = z0 + (z1 - z0) * j / nz
            b1 = z0 + (z1 - z0) * (j + 1) / nz
            prim(t="quad", rect=r3((a0, b0, a1, b1)), y=round(y, 3), mat=mat, chunk=chunk, grp=grp)


def street_props(x0, z0, x1, z1, chunk, rng, lamps=True, trees=True):
    """Lamps, trees, bins and benches along the sidewalk ring of a block."""
    y = BLOCK_Y
    inset = 0.8
    sides = [("n", x0, x1, z0 + inset, 180), ("s", x0, x1, z1 - inset, 0), ("w", z0, z1, x0 + inset, 270), ("e", z0, z1, x1 - inset, 90)]
    for side, a, b, c, yaw in sides:
        n = int((b - a) // 13)
        for i in range(n):
            u = a + (b - a) * (i + 0.5) / n
            if side in "ns":
                x, z = u, c
            else:
                x, z = c, u
            if abs(u - a) < 4 or abs(b - u) < 4:
                continue
            r = (i + {"n": 0, "s": 1, "w": 0, "e": 1}[side]) % 3
            if r == 0 and lamps:
                prim(t="prop", kind="streetlight", pos=r3((x, y, z)), yaw=yaw, chunk=chunk, grp=None)
                collide(x - 0.15, z - 0.15, x + 0.15, z + 0.15, 6, "low")
            elif r == 1 and trees:
                tx, tz = (x, z + (1.0 if side == "n" else -1.0)) if side in "ns" else (x + (1.0 if side == "w" else -1.0), z)
                prim(t="tree", pos=r3((tx, y, tz)), h=round(rng.uniform(5.5, 7.5), 2), r=round(rng.uniform(1.8, 2.5), 2),
                     seed=rng.randint(0, 9999), chunk=chunk, grp=None, pit=True)
                collide(tx - 0.25, tz - 0.25, tx + 0.25, tz + 0.25, 3, "low")
            else:
                k = rng.choice(["trash_bin", "bench", "hydrant", "bench", "trash_bin", "mailbox"])
                prim(t="prop", kind=k, pos=r3((x, y, z)), yaw=yaw, chunk=chunk, grp=None)
                w = {"bench": 0.9, "trash_bin": 0.3, "hydrant": 0.2, "mailbox": 0.3}[k]
                ww, dd = (w, 0.3) if side in "ns" else (0.3, w)
                collide(x - ww, z - dd, x + ww, z + dd, 1.0, "low")
                if k == "bench":
                    spot((x, y + 0.13, z), None, "under a bench", 0.24)


def lot_fence(F, x0, z0, x1, z1, gaps, mat="fence", sides="nswe"):
    """Fence along the lot rect's edges (local), leaving gaps: list of (side, centre, width)."""
    for side in sides:
        if side in "ns":
            a, b = x0, x1
            c = z0 if side == "n" else z1
        else:
            a, b = z0, z1
            c = x0 if side == "w" else x1
        segs = [(a, b)]
        for (gs, gc, gw) in gaps:
            if gs != side:
                continue
            new = []
            for (s0, s1) in segs:
                if gc - gw / 2 > s0:
                    new.append((s0, min(s1, gc - gw / 2)))
                if gc + gw / 2 < s1:
                    new.append((max(s0, gc + gw / 2), s1))
            segs = new
        for (s0, s1) in segs:
            if s1 - s0 < 0.3:
                continue
            if side in "ns":
                l0, l1 = (s0, c - 0.06), (s1, c + 0.06)
            else:
                l0, l1 = (c - 0.06, s0), (c + 0.06, s1)
            wx0, wz0, wx1, wz1 = F.rect(l0[0], l0[1], l1[0], l1[1])
            prim(t="fence" if mat == "fence" else "hedge", rect=r3((wx0, wz0, wx1, wz1)), y=BLOCK_Y,
                 h=1.0 if mat == "fence" else 1.25, chunk=F.chunk, grp=None)
            collide(wx0, wz0, wx1, wz1, BLOCK_Y + 1.1, "low")


def villa_block(i, j, rng, hid0):
    x0, z0, x1, z1 = block_rect(i, j)
    chunk = f"blk_{i}{j}"
    ix0, iz0, ix1, iz1 = sidewalk(x0, z0, x1, z1, chunk)
    street_props(x0, z0, x1, z1, chunk, rng)
    L = (ix1 - ix0) / 2
    garden = rng.randrange(4)
    hid = hid0
    houses = []
    for li in range(2):
        for lj in range(2):
            lx0, lz0 = ix0 + li * L, iz0 + lj * L
            Fl = Frame(lx0 + L / 2, lz0 + L / 2, L, L, 0, chunk, None)
            tile_quads(lx0, lz0, lx0 + L, lz0 + L, BLOCK_Y, "grass", chunk, step=L / 2)
            # street sides of this lot
            ns = "n" if lj == 0 else "s"
            we = "w" if li == 0 else "e"
            front = rng.choice([ns, we])
            theta = {"n": 0, "s": 180, "w": 90, "e": 270}[front]
            if (li * 2 + lj) == garden:
                garden_lot(Fl, rng, chunk, ns, we, inner_gaps(li, lj, L), lot_sides(li, lj))
                continue
            ext = rng.choice(PLASTER + ["brick"])
            # house: front 3.2 m back from the street edge, centred along it
            Fh = Frame(lx0 + L / 2, lz0 + L / 2, L, L, theta, chunk, None)
            hx, hz = Fh.p(L / 2, 3.2 + 4.9)
            F, fd = villa(f"h{hid}", hx, hz, theta, rng, chunk, ext)
            # path from the gate to the door and a gate in the fence on the front side
            dx, dz = F.p(fd, 0.0)
            gx, gz = Fh.p(0, 0)
            if front in "ns":
                gate = (front, dx - lx0, 1.8)
                ez = lz0 if front == "n" else lz0 + L
                prim(t="quad", rect=r3((dx - 0.75, min(ez, dz), dx + 0.75, max(ez, dz))), y=BLOCK_Y + 0.02, mat="path", chunk=chunk, grp=None)
            else:
                gate = (front, dz - lz0, 1.8)
                ex = lx0 if front == "w" else lx0 + L
                prim(t="quad", rect=r3((min(ex, dx), dz - 0.75, max(ex, dx), dz + 0.75)), y=BLOCK_Y + 0.02, mat="path", chunk=chunk, grp=None)
            other = we if front in "ns" else ns
            back_gap = (other, L / 2 + rng.uniform(-3, 3), 1.8)
            lot_fence(Fl, 0, 0, L, L, [gate, back_gap] + inner_gaps(li, lj, L), mat="fence", sides=lot_sides(li, lj))
            yard_props(Fl, rng, chunk, f"h{hid}", front)
            houses.append(f"h{hid}")
            hid += 1
    return hid


def lot_sides(li, lj):
    """Each shared edge is built once: by the lot to the east (its west side) and to the south (its north side)."""
    return "n" + "w" + ("e" if li == 1 else "") + ("s" if lj == 1 else "")


def inner_gaps(li, lj, L):
    """Fence gaps between neighbouring lots so the yards connect."""
    g = []
    g.append(("e" if li == 0 else "w", L / 2 + 2.0, 2.0))
    g.append(("s" if lj == 0 else "n", L / 2 - 2.0, 2.0))
    return g


def yard_props(Fl, rng, chunk, hid, front):
    """A few things in the back yard: a car in the drive, a doghouse, a trampoline, a shed."""
    L = Fl.w
    back = {"n": (L / 2, L - 2.2), "s": (L / 2, 2.2), "w": (L - 2.2, L / 2), "e": (2.2, L / 2)}[front]
    choice = rng.choice(["doghouse", "trampoline", "sandbox_small", "bbq"])
    bx, bz = back[0] + rng.uniform(-4, 4), back[1]
    wx, wz = Fl.p(bx, bz)
    prim(t="prop", kind=choice, pos=r3((wx, BLOCK_Y, wz)), yaw=rng.choice([0, 90, 180, 270]), chunk=chunk, grp=None)
    r = {"doghouse": 0.6, "trampoline": 1.6, "sandbox_small": 1.0, "bbq": 0.4}[choice]
    if choice != "sandbox_small":
        collide(wx - r * 0.7, wz - r * 0.7, wx + r * 0.7, wz + r * 0.7, 1.0, "low")
    what = {"doghouse": ("in the doghouse", 0.12, 0.3), "trampoline": ("under the trampoline", 0.15, 0.3),
            "sandbox_small": ("in the sandbox", 0.08, 0.32), "bbq": ("behind the barbecue", 0.15, 0.24)}[choice]
    spot((wx, BLOCK_Y + what[1], wz), None, what[0], what[2])
    # a tree or two
    for _ in range(rng.randint(1, 2)):
        tx, tz = Fl.p(rng.uniform(1.5, L - 1.5), rng.uniform(1.5, L - 1.5))
        hx0, hz0, hx1, hz1 = HOUSES[-1]["rect"]
        if hx0 - 2 < tx < hx1 + 2 and hz0 - 2 < tz < hz1 + 2:
            continue
        prim(t="tree", pos=r3((tx, BLOCK_Y, tz)), h=round(rng.uniform(5, 8), 2), r=round(rng.uniform(2, 3), 2), seed=rng.randint(0, 9999), chunk=chunk, grp=None)
        collide(tx - 0.3, tz - 0.3, tx + 0.3, tz + 0.3, 3, "low")


def garden_lot(Fl, rng, chunk, ns, we, gaps, sides):
    """The lot without a house: shed, playhouse, log, hedge."""
    L = Fl.w
    lot_fence(Fl, 0, 0, L, L, [(ns, L / 2, 2.0), (we, L / 2, 2.0)] + gaps, mat="hedge", sides=sides)
    # shed with a doorway: the player can step in
    sx, sz = Fl.p(L * 0.7, L * 0.3)
    yaw = rng.choice([0, 90, 180, 270])
    prim(t="prop", kind="shed", pos=r3((sx, BLOCK_Y, sz)), yaw=yaw, chunk=chunk, grp=None)
    # shed walls as colliders: 2.6 x 2.2, door on its front (+z in its frame)
    a = math.radians(yaw)
    def rot(ox, oz):
        return sx + ox * math.cos(a) + oz * math.sin(a), sz - ox * math.sin(a) + oz * math.cos(a)
    for (ax, az, bx, bz) in ((-1.3, -1.1, 1.3, -0.95), (-1.3, -1.1, -1.15, 1.1), (1.15, -1.1, 1.3, 1.1),
                             (-1.3, 0.95, -0.5, 1.1), (0.5, 0.95, 1.3, 1.1)):
        (px, pz), (qx, qz) = rot(ax, az), rot(bx, bz)
        collide(px, pz, qx, qz, BLOCK_Y + 2.3, "solid")
    ox, oz = rot(-0.6, -0.5)
    spot((ox, BLOCK_Y + 0.15, oz), None, "in the garden shed", 0.32)
    lx, lz = Fl.p(L * 0.3, L * 0.7)
    prim(t="prop", kind="log", pos=r3((lx, BLOCK_Y, lz)), yaw=rng.uniform(0, 180), chunk=chunk, grp=None)
    collide(lx - 0.9, lz - 0.9, lx + 0.9, lz + 0.9, 0.6, "low")
    spot((lx, BLOCK_Y + 0.2, lz), None, "inside the hollow log", 0.26)
    for _ in range(3):
        tx, tz = Fl.p(rng.uniform(2, L - 2), rng.uniform(2, L - 2))
        if abs(tx - sx) < 3 and abs(tz - sz) < 3 or abs(tx - lx) < 2.5 and abs(tz - lz) < 2.5:
            continue
        prim(t="tree", pos=r3((tx, BLOCK_Y, tz)), h=round(rng.uniform(5, 8), 2), r=round(rng.uniform(2, 3), 2), seed=rng.randint(0, 9999), chunk=chunk, grp=None)
        collide(tx - 0.3, tz - 0.3, tx + 0.3, tz + 0.3, 3, "low")
    px, pz = Fl.p(L * 0.3, L * 0.3)
    prim(t="prop", kind="swing_set", pos=r3((px, BLOCK_Y, pz)), yaw=rng.choice([0, 90]), chunk=chunk, grp=None)
    collide(px - 1.6, pz - 0.3, px + 1.6, pz + 0.3, 2.2, "low") if True else None


def downtown_block(i, j, rng, hid, kind):
    x0, z0, x1, z1 = block_rect(i, j)
    chunk = f"blk_{i}{j}"
    ix0, iz0, ix1, iz1 = sidewalk(x0, z0, x1, z1, chunk)
    street_props(x0, z0, x1, z1, chunk, rng, trees=False)
    L = ix1 - ix0
    theta = {(1, 0): 180, (1, 2): 0, (0, 1): 270, (2, 1): 90}[(i, j)]
    F = Frame((ix0 + ix1) / 2, (iz0 + iz1) / 2, L, L, theta, chunk, None)
    # courtyard ground, then buildings on top
    F.quad((0, 0), (L, L), BLOCK_Y, "pavement")
    shop(f"s{hid}", kind, F, 2.0, 1.5, rng, chunk)
    hA = rng.choice([14.0, 16.5, 19.0])
    hB = rng.choice([11.0, 13.5])
    matA = rng.choice(["facade", "brick", "plaster_ochre"])
    matB = rng.choice(["facade_light", "brick", "plaster_salmon"])
    closed_building(F, 0, 22.0, L, L, hA, matA, rng, front_sides="nswe")
    closed_building(F, 22.0, 0, L, 19.0, hB, matB, rng, front_sides="nswe")
    # courtyard: parked cars, dumpsters, trees, bike rack
    for k in range(2):
        cx, cz = F.p(4.0 + k * 3.2, 17.0)
        add_car(cx, cz, F.yaw(90 + rng.uniform(-8, 8)), rng, chunk)
    dx, dz = F.p(20.4, 15.0)
    prim(t="prop", kind="dumpster", pos=r3((dx, BLOCK_Y, dz)), yaw=F.yaw(270), chunk=chunk, grp=None)
    collide(dx - 1.0, dz - 1.0, dx + 1.0, dz + 1.0, 1.4, "low")
    sx, sz = F.local_to_world_offset(20.4, 15.0, 270, 0, -0.95)
    spot((sx, BLOCK_Y + 0.15, sz), None, "behind the dumpster", 0.26)
    tx, tz = F.p(12.0, 19.0)
    prim(t="tree", pos=r3((tx, BLOCK_Y, tz)), h=7.0, r=2.6, seed=rng.randint(0, 9999), chunk=chunk, grp=None)
    collide(tx - 0.3, tz - 0.3, tx + 0.3, tz + 0.3, 3, "low")
    bx, bz = F.p(15.5, 20.6)
    prim(t="prop", kind="bike_rack", pos=r3((bx, BLOCK_Y, bz)), yaw=F.yaw(0), chunk=chunk, grp=None)
    collide(bx - 1.6, bz - 0.4, bx + 1.6, bz + 0.4, 1.0, "low")


def park_block(rng):
    x0, z0, x1, z1 = block_rect(1, 1)
    chunk = "blk_11"
    ix0, iz0, ix1, iz1 = sidewalk(x0, z0, x1, z1, chunk)
    street_props(x0, z0, x1, z1, chunk, rng)
    # grass with a cross of paths and a plaza
    tile_quads(ix0, iz0, ix1, iz1, BLOCK_Y, "grass", chunk, step=8.5)
    pw = 2.4
    prim(t="quad", rect=r3((-pw, iz0, pw, iz1)), y=BLOCK_Y + 0.02, mat="path", chunk=chunk, grp=None)
    prim(t="quad", rect=r3((ix0, -pw, ix1, pw)), y=BLOCK_Y + 0.025, mat="path", chunk=chunk, grp=None)
    prim(t="quad", rect=r3((-6, -6, 6, 6)), y=BLOCK_Y + 0.03, mat="plaza", chunk=chunk, grp=None)
    prim(t="prop", kind="fountain", pos=r3((0, BLOCK_Y + 0.03, 0)), yaw=0, chunk=chunk, grp=None)
    collide(-2.6, -2.6, 2.6, 2.6, 1.0, "low")
    spot((1.7, BLOCK_Y + 0.45, 0.4), None, "in the fountain", 0.3)
    # benches around the plaza
    for (bx, bz, yaw) in ((-4.5, -4.8, 0), (4.5, 4.8, 180), (-4.8, 4.5, 90), (4.8, -4.5, 270)):
        prim(t="prop", kind="bench", pos=r3((bx, BLOCK_Y + 0.03, bz)), yaw=yaw, chunk=chunk, grp=None)
        collide(bx - 0.9, bz - 0.4, bx + 0.9, bz + 0.4, 1.0, "low") if yaw in (0, 180) else collide(bx - 0.4, bz - 0.9, bx + 0.4, bz + 0.9, 1.0, "low")
    spot((-4.8, BLOCK_Y + 0.15, 4.5), None, "under a park bench", 0.24)
    # playground (north-east)
    px, pz = 10.0, -10.0
    prim(t="quad", rect=r3((px - 6, pz - 6, px + 6, pz + 6)), y=BLOCK_Y + 0.02, mat="rubber", chunk=chunk, grp=None)
    prim(t="prop", kind="slide_tower", pos=r3((px - 2.5, BLOCK_Y + 0.02, pz - 2.0)), yaw=90, chunk=chunk, grp=None)
    collide(px - 3.5, pz - 3.0, px - 1.5, pz - 1.0, 2.5, "low")
    spot((px - 2.5, BLOCK_Y + 0.17, pz - 2.0), None, "under the slide tower", 0.3)
    prim(t="prop", kind="swing_set", pos=r3((px + 2.5, BLOCK_Y + 0.02, pz - 3.0)), yaw=0, chunk=chunk, grp=None)
    collide(px + 0.9, pz - 3.3, px + 4.1, pz - 2.7, 2.2, "low")
    prim(t="prop", kind="sandbox", pos=r3((px + 2.5, BLOCK_Y + 0.02, pz + 2.5)), yaw=0, chunk=chunk, grp=None)
    spot((px + 3.2, BLOCK_Y + 0.12, pz + 2.0), None, "in the big sandbox", 0.32)
    prim(t="prop", kind="tunnel", pos=r3((px - 2.5, BLOCK_Y + 0.02, pz + 3.0)), yaw=0, chunk=chunk, grp=None)
    collide(px - 3.7, pz + 2.3, px - 1.3, pz + 3.7, 1.2, "low")
    spot((px - 2.5, BLOCK_Y + 0.2, pz + 3.0), None, "in the play tunnel", 0.3)
    # pond (south-west)
    qx, qz = -10.0, 10.0
    prim(t="pond", pos=r3((qx, BLOCK_Y, qz)), rx=5.5, rz=4.2, chunk=chunk, grp=None)
    collide(qx - 4.9, qz - 3.6, qx + 4.9, qz + 3.6, 0.3, "water")
    prim(t="prop", kind="log", pos=r3((qx + 6.6, BLOCK_Y, qz - 4.4)), yaw=30, chunk=chunk, grp=None)
    collide(qx + 5.8, qz - 5.2, qx + 7.4, qz - 3.6, 0.6, "low")
    spot((qx + 6.6, BLOCK_Y + 0.2, qz - 4.4), None, "inside the log by the pond", 0.26)
    # kiosk (north-west) and toilet building (south-east): small enterable rooms
    kiosk(f"k1", -11.0, -10.0, 0, rng, chunk)
    toilet_house(f"k2", 11.0, 11.0, 180, rng, chunk)
    # trees
    for _ in range(18):
        tx, tz = rng.uniform(ix0 + 2, ix1 - 2), rng.uniform(iz0 + 2, iz1 - 2)
        if abs(tx) < 4 or abs(tz) < 4:
            continue
        if (abs(tx - px) < 7.5 and abs(tz - pz) < 7.5) or (abs(tx - qx) < 7 and abs(tz - qz) < 6):
            continue
        if (abs(tx + 11) < 5 and abs(tz + 10) < 5) or (abs(tx - 11) < 5 and abs(tz - 11) < 5):
            continue
        if any(p.get("t") == "tree" and p["chunk"] == chunk and math.hypot(p["pos"][0] - tx, p["pos"][2] - tz) < 4.5 for p in PRIMS):
            continue
        prim(t="tree", pos=r3((tx, BLOCK_Y, tz)), h=round(rng.uniform(6, 9.5), 2), r=round(rng.uniform(2.4, 3.4), 2), seed=rng.randint(0, 9999), chunk=chunk, grp=None)
        collide(tx - 0.35, tz - 0.35, tx + 0.35, tz + 0.35, 3, "low")
    # dino statue on the plaza edge: the city's mascot
    prim(t="prop", kind="statue", pos=r3((0, BLOCK_Y + 0.03, -4.0)), yaw=0, chunk=chunk, grp=None)


def kiosk(hid, cx, cz, theta, rng, chunk):
    W, D, H = 5.0, 4.0, 2.9
    F = Frame(cx, cz, W, D, theta, chunk, None)
    y0 = FLOOR_Y
    F.quad((0.2, 0.2), (W - 0.2, D - 0.2), y0, "tiles_check")
    F.box((-0.05, -0.05), (W + 0.05, D + 0.05), BLOCK_Y - 0.05, y0, "plinth")
    wall(F, "x", 0, W, 0, 0.2, y0, H, "kiosk_paint", "wall_interior", [{"c": W / 2, "w": 3.2, "kind": "wide", "ext": "lo"}], trim="trim_white")
    wall(F, "x", 0, W, D - 0.2, D, y0, H, "wall_interior", "kiosk_paint", [{"c": 1.2, "w": 1.2, "kind": "door", "ext": "hi", "leaf_mat": "door_green"}])
    wall(F, "z", 0.1, D - 0.1, 0, 0.2, y0, H, "kiosk_paint", "wall_interior", [])
    wall(F, "z", 0.1, D - 0.1, W - 0.2, W, y0, H, "wall_interior", "kiosk_paint", [])
    R = Room(F, "kiosk", "kiosk", (0.2, 0.2, W - 0.2, D - 0.2), hid)
    R.door("s", 0.6, 1.8)
    R.put("shop_counter", W / 2 + 0.6, 0.65, 0, (W / 2 - 0.6, 0.25, W / 2 + 1.8, 1.05))
    R.put("shop_shelf", 3.6, D - 0.65, 180, (2.4, D - 1.1, 4.8, D - 0.2), shelf="food")
    F.grp = f"cut_{hid}"
    F.box((-0.3, -0.6), (W + 0.3, D + 0.3), y0 + H, y0 + H + 0.25, "kiosk_roof")
    F.prop("sign_text", W / 2, -0.62, y0 + H + 0.12, 180, text="KIOSK", size=0.3)
    F.prop("ceiling_lamp", W / 2, D / 2, y0 + H)
    px, pz = F.p(W / 2, D / 2)
    LIGHTS.append({"pos": r3((px, y0 + H - 0.3, pz)), "size": 1.0, "power": 80, "color": [1.0, 0.85, 0.65]})
    F.grp = None
    fx0, fz0, fx1, fz1 = F.rect(0, 0, W, D)
    HOUSES.append({"id": hid, "kind": "kiosk", "rect": r3((fx0, fz0, fx1, fz1)), "floorY": y0, "top": y0 + H,
                   "cut": f"cut_{hid}", "rooms": [{"name": "kiosk", "rect": r3(F.rect(*R.r))}], "door": r3(F.p(1.2, D + 1.0))})


def toilet_house(hid, cx, cz, theta, rng, chunk):
    W, D, H = 4.4, 3.4, 2.8
    F = Frame(cx, cz, W, D, theta, chunk, None)
    y0 = FLOOR_Y
    F.quad((0.2, 0.2), (W - 0.2, D - 0.2), y0, "tiles_grey")
    F.box((-0.05, -0.05), (W + 0.05, D + 0.05), BLOCK_Y - 0.05, y0, "plinth")
    wall(F, "x", 0, W, 0, 0.2, y0, H, "brick", "tiles_wall", [{"c": 1.1, "w": 1.2, "kind": "door", "ext": "lo", "leaf_mat": "door_blue"}])
    wall(F, "x", 0, W, D - 0.2, D, y0, H, "tiles_wall", "brick", [{"c": 3.3, "w": 0.7, "kind": "high", "ext": "hi"}])
    wall(F, "z", 0.1, D - 0.1, 0, 0.2, y0, H, "brick", "tiles_wall", [])
    wall(F, "z", 0.1, D - 0.1, W - 0.2, W, y0, H, "tiles_wall", "brick", [])
    wall(F, "z", 0.2, D - 0.2, 2.2 - 0.06, 2.2 + 0.06, y0, 2.1, "tiles_wall", "tiles_wall", [{"c": 2.2, "w": 1.0, "kind": "door", "ext": "lo"}])
    R = Room(F, "wc", "bath", (0.2, 0.2, W - 0.2, D - 0.2), hid)
    R.put("toilet", 3.3, D - 0.55, 180, (3.05, D - 0.9, 3.55, D - 0.2))
    R.put("sink", 0.7, D - 0.45, 180, (0.35, D - 0.7, 1.05, D - 0.2))
    spot(tuple(np.add(F.p(3.0, D - 0.9), 0)) and (F.p(3.0, D - 0.9)[0], y0 + 0.12, F.p(3.0, D - 0.9)[1]), hid, "behind the toilet", 0.24)
    F.grp = f"cut_{hid}"
    F.box((-0.2, -0.2), (W + 0.2, D + 0.2), y0 + H, y0 + H + 0.25, "roof_flat")
    F.prop("sign_text", 1.1, -0.22, y0 + H - 0.35, 180, text="WC", size=0.35)
    px, pz = F.p(W / 2, D / 2)
    LIGHTS.append({"pos": r3((px, y0 + H - 0.3, pz)), "size": 0.8, "power": 50, "color": [0.95, 0.95, 1.0]})
    F.grp = None
    fx0, fz0, fx1, fz1 = F.rect(0, 0, W, D)
    HOUSES.append({"id": hid, "kind": "wc", "rect": r3((fx0, fz0, fx1, fz1)), "floorY": y0, "top": y0 + H,
                   "cut": f"cut_{hid}", "rooms": [{"name": "wc", "rect": r3(F.rect(*R.r))}], "door": r3(F.p(1.1, -1.0))})


# ---------------------------------------------------------------------------------------------
# Roads, perimeter, cars

CAR_COLORS = ["car_red", "car_blue", "car_white", "car_yellow", "car_black", "car_green", "car_silver", "car_orange"]


def add_car(x, z, yaw, rng, chunk, kind=None, spots=True):
    kind = kind or rng.choice(["sedan", "sedan", "hatch", "van"])
    prim(t="car", kind=kind, pos=r3((x, ROAD_Y if abs(x) > 0 else ROAD_Y, z)), yaw=round(yaw, 2), color=rng.choice(CAR_COLORS), chunk=chunk, grp=None)
    L, Wd = {"sedan": (4.5, 1.85), "hatch": (3.9, 1.8), "van": (5.0, 2.0)}[kind]
    a = math.radians(yaw)
    ex = abs(math.sin(a)) * L / 2 + abs(math.cos(a)) * Wd / 2
    ez = abs(math.cos(a)) * L / 2 + abs(math.sin(a)) * Wd / 2
    collide(x - ex * 0.92, z - ez * 0.92, x + ex * 0.92, z + ez * 0.92, 1.5, "low")
    if spots and rng.random() < 0.35:
        spot((x, ROAD_Y + 0.11, z), None, "under a car", 0.2)


def chunk_for_road(x, z):
    return "road_" + ("n" if z < 0 else "s") + ("w" if x < 0 else "e")


def ground_y(x, z):
    for b in BLOCKS:
        if b[0] <= x <= b[2] and b[1] <= z <= b[3]:
            return BLOCK_Y
    return ROAD_Y


def roads(rng):
    # asphalt tiles over the whole street grid
    road_starts = [EDGES[0], EDGES[2], EDGES[4], EDGES[6]]
    for e in road_starts:
        for k in range(16):
            a0, a1 = -80 + k * 10, -70 + k * 10
            prim(t="quad", rect=[a0, e, a1, e + 10], y=ROAD_Y, mat="asphalt", chunk=chunk_for_road((a0 + a1) / 2, e + 5), grp=None)
            if e != road_starts[0] or True:
                pass
    for e in road_starts:
        for (b0, b1) in ((EDGES[1], EDGES[2]), (EDGES[3], EDGES[4]), (EDGES[5], EDGES[6])):
            for k in range(int((b1 - b0) // 10)):
                prim(t="quad", rect=[e, b0 + k * 10, e + 10, b0 + k * 10 + 10], y=ROAD_Y, mat="asphalt",
                     chunk=chunk_for_road(e + 5, b0 + k * 10 + 5), grp=None)
    # markings: centre dashes between intersections, crosswalks next to them
    my = ROAD_Y + 0.012
    for e in road_starts:
        c = e + 5
        for (b0, b1) in ((EDGES[1], EDGES[2]), (EDGES[3], EDGES[4]), (EDGES[5], EDGES[6])):
            u = b0 + 4.5
            while u + 2.5 < b1 - 4.0:
                prim(t="quad", rect=r3((u, c - 0.08, u + 2.5, c + 0.08)), y=my, mat="road_paint", chunk=chunk_for_road(u, c), grp=None)
                prim(t="quad", rect=r3((c - 0.08, u, c + 0.08, u + 2.5)), y=my, mat="road_paint", chunk=chunk_for_road(c, u), grp=None)
                u += 5.0
            for (cw0, sgn) in ((b0 + 0.6, 1), (b1 - 3.6, 1)):
                for s in range(7):
                    w0 = e + 0.8 + s * 1.25
                    prim(t="quad", rect=r3((cw0, w0, cw0 + 3.0, w0 + 0.6)), y=my, mat="road_paint", chunk=chunk_for_road(cw0, w0), grp=None)
                    prim(t="quad", rect=r3((w0, cw0, w0 + 0.6, cw0 + 3.0)), y=my, mat="road_paint", chunk=chunk_for_road(w0, cw0), grp=None)
    # cars: parked along curbs and abandoned in the lanes
    for e in road_starts:
        for horiz in (True, False):
            n = rng.randint(3, 5)
            for _ in range(n):
                u = rng.uniform(-76, 76)
                if any(abs(u - (EDGES[k] + 5)) < 9 for k in (0, 2, 4, 6)):
                    continue
                lane = rng.choice([1.6, 8.4, 3.3, 6.7])
                if rng.random() < 0.6:
                    yaw = (90 if horiz else 0) + rng.choice([0, 180]) + rng.uniform(-6, 6)
                else:
                    yaw = rng.uniform(0, 360)
                x, z = (u, e + lane) if horiz else (e + lane, u)
                if any(p["t"] == "car" and math.hypot(p["pos"][0] - x, p["pos"][2] - z) < 6 for p in PRIMS):
                    continue
                add_car(x, z, yaw, rng, chunk_for_road(x, z))
    # a bus stuck in the middle of an intersection
    prim(t="car", kind="bus", pos=[25.0, 0.0, -24.0], yaw=63.0, color="bus_yellow", chunk=chunk_for_road(25, -24), grp=None)
    a = math.radians(63)
    for s in np.linspace(-4.5, 4.5, 6):
        bx, bz = 25 + s * math.sin(a), -24 + s * math.cos(a)
        collide(bx - 1.3, bz - 1.3, bx + 1.3, bz + 1.3, 3.0, "solid")
    spot((25 + 2.0 * math.sin(a), 0.12, -24 + 2.0 * math.cos(a)), None, "under the bus", 0.24)
    # bus shelter on the park's west sidewalk
    prim(t="prop", kind="bus_shelter", pos=[-18.4, BLOCK_Y, 8.0], yaw=90, chunk="blk_11", grp=None)
    collide(-19.6, 6.4, -19.3, 9.6, 2.5, "solid")
    collide(-19.6, 6.4, -18.2, 6.6, 2.5, "low")
    spot((-19.0, BLOCK_Y + 0.13, 8.4), None, "under the bus stop bench", 0.24)
    # traffic lights on the inner intersections' corners
    for x in (EDGES[2], EDGES[3], EDGES[4], EDGES[5]):
        for z in (EDGES[2], EDGES[3], EDGES[4], EDGES[5]):
            ox = 0.7 if x in (EDGES[3], EDGES[5]) else -0.7
            oz = 0.7 if z in (EDGES[3], EDGES[5]) else -0.7
            if rng.random() < 0.5:
                prim(t="prop", kind="traffic_light", pos=r3((x + ox, BLOCK_Y, z + oz)), yaw=rng.choice([0, 90, 180, 270]),
                     chunk=chunk_for_road(x + ox, z + oz) if False else block_chunk(x + ox, z + oz), grp=None)
                collide(x + ox - 0.15, z + oz - 0.15, x + ox + 0.15, z + oz + 0.15, 4, "low")


def block_chunk(x, z):
    for i in range(3):
        for j in range(3):
            x0, z0, x1, z1 = block_rect(i, j)
            if x0 <= x <= x1 and z0 <= z <= z1:
                return f"blk_{i}{j}"
    return chunk_for_road(x, z)


def perimeter(rng):
    """Tall closed buildings around the whole city; the sidewalk in front of them."""
    for side in "nswe":
        chunk = f"perim_{side}"
        # sidewalk band
        if side == "n":
            band = (-PERIM_SW, -PERIM_SW, PERIM_SW, -PERIM_IN)
        elif side == "s":
            band = (-PERIM_SW, PERIM_IN, PERIM_SW, PERIM_SW)
        elif side == "w":
            band = (-PERIM_SW, -PERIM_IN, -PERIM_IN, PERIM_IN)
        else:
            band = (PERIM_IN, -PERIM_IN, PERIM_SW, PERIM_IN)
        x0, z0, x1, z1 = band
        tile_quads(x0, z0, x1, z1, BLOCK_Y, "pavement", chunk)
        if side in "ns":
            cz = -PERIM_IN if side == "n" else PERIM_IN
            prim(t="box", mn=r3((-PERIM_IN, -0.1, min(cz, cz - 0.3 if side == "n" else cz + 0.3))),
                 mx=r3((PERIM_IN, BLOCK_Y + 0.01, max(cz, cz - 0.3 if side == "n" else cz + 0.3))), mat="curb", chunk=chunk, grp=None)
        else:
            cx = -PERIM_IN if side == "w" else PERIM_IN
            prim(t="box", mn=r3((min(cx, cx - 0.3 if side == "w" else cx + 0.3), -0.1, -PERIM_IN)),
                 mx=r3((max(cx, cx - 0.3 if side == "w" else cx + 0.3), BLOCK_Y + 0.01, PERIM_IN)), mat="curb", chunk=chunk, grp=None)
        BLOCKS.append(band)
        # buildings
        u = -PERIM_OUT
        while u < PERIM_OUT - 1:
            w = min(rng.choice([14, 18, 22, 26]), PERIM_OUT - u)
            if PERIM_OUT - (u + w) < 8:
                w = PERIM_OUT - u
            h = rng.choice([12.5, 15.5, 18.5, 22.0, 25.0])
            mat = rng.choice(["facade", "facade_light", "brick", "plaster_ochre", "plaster_salmon", "plaster_cream"])
            if side == "n":
                r = (u, -PERIM_OUT, u + w, -PERIM_SW)
                fs = "s"
            elif side == "s":
                r = (u, PERIM_SW, u + w, PERIM_OUT)
                fs = "n"
            elif side == "w":
                r = (-PERIM_OUT, max(u, -PERIM_SW), -PERIM_SW, min(u + w, PERIM_SW))
                fs = "e"
            else:
                r = (PERIM_SW, max(u, -PERIM_SW), PERIM_OUT, min(u + w, PERIM_SW))
                fs = "w"
            if r[2] - r[0] > 1 and r[3] - r[1] > 1:
                Fw = Frame(chunk=chunk)
                closed_building(Fw, r[0], r[1], r[2], r[3], h, mat, rng, front_sides=fs)
            u += w
        # street props along the perimeter sidewalk
        for k in range(12):
            t = -72 + k * 13.0
            if side == "n":
                x, z, yaw = t, -PERIM_IN - 0.8, 0
            elif side == "s":
                x, z, yaw = t, PERIM_IN + 0.8, 180
            elif side == "w":
                x, z, yaw = -PERIM_IN - 0.8, t, 90
            else:
                x, z, yaw = PERIM_IN + 0.8, t, 270
            if k % 2 == 0:
                prim(t="prop", kind="streetlight", pos=r3((x, BLOCK_Y, z)), yaw=yaw, chunk=chunk, grp=None)
                collide(x - 0.15, z - 0.15, x + 0.15, z + 0.15, 6, "low")
            elif rng.random() < 0.5:
                prim(t="tree", pos=r3((x, BLOCK_Y, z)), h=round(rng.uniform(6, 8), 2), r=round(rng.uniform(2.0, 2.6), 2),
                     seed=rng.randint(0, 9999), chunk=chunk, grp=None, pit=True)
                collide(x - 0.25, z - 0.25, x + 0.25, z + 0.25, 3, "low")


BLOCKS = []


# ---------------------------------------------------------------------------------------------
# Navigation grid

def nav_grid():
    from scipy import ndimage
    fine = 0.1
    n = int(2 * BOUND / fine)
    walk = np.zeros((n, n), bool)     # True = blocked for walking
    sight = np.zeros((n, n), bool)

    def idx(v):
        return int(np.clip(round((v + BOUND) / fine), 0, n))

    for x0, z0, x1, z1, top, kind in COLL:
        a, b, c, d = idx(x0), idx(x1), idx(z0), idx(z1)
        walk[c:max(d, c + 1), a:max(b, a + 1)] = True
        if kind == "solid":
            sight[c:max(d, c + 1), a:max(b, a + 1)] = True
    # outside the perimeter is blocked
    lim = idx(PERIM_SW + 0.2) - idx(-PERIM_SW - 0.2)
    m = np.ones((n, n), bool)
    s0 = idx(-PERIM_SW - 0.01)
    m[s0:s0 + lim, s0:s0 + lim] = False
    walk |= m
    sight |= m
    clear = ndimage.distance_transform_edt(~walk) * fine
    N = int(2 * BOUND / NAV_RES)
    step = int(NAV_RES / fine)
    cc = clear[step // 2::step, step // 2::step][:N, :N]
    blk = sight.reshape(N, step, N, step).mean(axis=(1, 3)) > 0.3
    grid = np.zeros((N, N), np.uint8)
    for name, (bit, r) in NAV_BITS.items():
        grid |= np.where(cc >= r, bit, 0).astype(np.uint8)
    grid |= np.where(blk, SIGHT_BIT, 0).astype(np.uint8)
    return grid


def reach(grid, bit, start):
    """Cells reachable from start (8-connected) for walkers with this bit."""
    from collections import deque
    N = grid.shape[0]
    ok = (grid & bit) > 0
    seen = np.zeros_like(ok)
    i, j = start
    if not ok[i, j]:
        return seen
    q = deque([(i, j)])
    seen[i, j] = True
    while q:
        i, j = q.popleft()
        for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            a, b = i + di, j + dj
            if 0 <= a < N and 0 <= b < N and ok[a, b] and not seen[a, b]:
                seen[a, b] = True
                q.append((a, b))
    return seen


def cell(x, z):
    return int((z + BOUND) / NAV_RES), int((x + BOUND) / NAV_RES)


# ---------------------------------------------------------------------------------------------

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=11)
    ap.add_argument("--plot", action="store_true")
    args = ap.parse_args()
    rng = random.Random(args.seed)

    for i in range(3):
        for j in range(3):
            BLOCKS.append(block_rect(i, j))
    hid = 1
    shops = ["toys", "food", "library", "cafe"]
    rng.shuffle(shops)
    for (i, j) in ((0, 0), (2, 0), (0, 2), (2, 2)):
        hid = villa_block(i, j, rng, hid)
    for k, (i, j) in enumerate(((1, 0), (0, 1), (2, 1), (1, 2))):
        downtown_block(i, j, rng, k + 1, shops[k])
    park_block(rng)
    roads(rng)
    perimeter(rng)

    grid = nav_grid()
    # player start: the park's south path, facing north into the park
    start = (0.0, 14.5)
    SPAWNS.append({"kind": "player", "pos": [start[0], BLOCK_Y, start[1]], "yaw": 180})
    # dinosaur spawn points: street segments and the outer ring, away from the start
    dino_pts = []
    for e in (EDGES[0], EDGES[2], EDGES[4], EDGES[6]):
        for u in (-55, -5, 5, 55):
            for (x, z) in ((u, e + 5), (e + 5, u)):
                if math.hypot(x - start[0], z - start[1]) > 35:
                    dino_pts.append([x, ROAD_Y, z])
    # sanity: who can reach what
    pr = reach(grid, NAV_BITS["player"][0], cell(*start))
    rr = reach(grid, NAV_BITS["raptor"][0], cell(-75.0, -75.0))
    tr = reach(grid, NAV_BITS["trex"][0], cell(-75.0, -75.0))
    kept = []
    for s in SPOTS:
        i, j = cell(s["p"][0], s["p"][2])
        near = pr[max(0, i - 3):i + 4, max(0, j - 3):j + 4].any()
        if near:
            kept.append(s)
        else:
            print("  ! unreachable spot dropped:", s["what"], s["p"], s["house"])
    SPOTS[:] = kept
    for H in HOUSES:
        x0, z0, x1, z1 = H["rect"]
        cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
        rooms_ok = []
        for R in H["rooms"]:
            a0, b0, a1, b1 = R["rect"]
            i, j = cell((a0 + a1) / 2, (b0 + b1) / 2)
            rooms_ok.append((R["name"], bool(pr[max(0, i - 2):i + 3, max(0, j - 2):j + 3].any()),
                             bool(rr[max(0, i - 2):i + 3, max(0, j - 2):j + 3].any()),
                             bool(tr[max(0, i - 2):i + 3, max(0, j - 2):j + 3].any())))
        bad = [r for r in rooms_ok if not r[1] or not r[2] or r[3]]
        if bad:
            print(f"  ! {H['id']} rooms (name, player, raptor, trex): {bad}")
    dino_pts = [p for p in dino_pts if tr[cell(p[0], p[2])]]
    print(f"houses {len(HOUSES)}  spots {len(SPOTS)}  colliders {len(COLL)}  prims {len(PRIMS)}  lights {len(LIGHTS)}  dino spawns {len(dino_pts)}")
    print(f"reachable: player {pr.sum()}  raptor {rr.sum()}  trex {tr.sum()} cells")

    sun = {"dir": [-0.55, 0.66, 0.52], "color": [1.0, 0.86, 0.72], "strength": 3.6}
    sky = {"zenith": [0.28, 0.48, 0.86], "horizon": [0.78, 0.86, 0.96], "ground": [0.36, 0.33, 0.30], "strength": 1.0}

    os.makedirs(os.path.join(ROOT, "data"), exist_ok=True)
    chunks = sorted({p["chunk"] for p in PRIMS})
    with open(os.path.join(ROOT, "data", "city.json"), "w") as f:
        json.dump({"prims": PRIMS, "lights": LIGHTS, "sun": sun, "sky": sky, "chunks": chunks, "houses": HOUSES}, f, separators=(",", ":"))
    level = {
        "version": 1, "seed": args.seed, "bound": BOUND, "nav": {"res": NAV_RES, "size": grid.shape[0], "bits": {k: v[0] for k, v in NAV_BITS.items()},
                                                                  "radius": {k: v[1] for k, v in NAV_BITS.items()}, "sight": SIGHT_BIT},
        "groundY": {"road": ROAD_Y, "block": BLOCK_Y, "floor": FLOOR_Y},
        "blocks": [r3(b) for b in BLOCKS], "houses": HOUSES, "colliders": COLL, "spots": SPOTS,
        "player": SPAWNS[0], "dinoSpawns": dino_pts, "sun": sun, "sky": sky, "chunks": chunks,
    }
    out = os.path.join(ROOT, "web", "public", "assets")
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "level.json"), "w") as f:
        json.dump(level, f, separators=(",", ":"))
    from PIL import Image
    Image.fromarray(grid, "L").save(os.path.join(out, "nav.png"), optimize=True)
    print("level.json", os.path.getsize(os.path.join(out, "level.json")) // 1024, "KB; nav.png", os.path.getsize(os.path.join(out, "nav.png")) // 1024, "KB")

    if args.plot:
        plot(grid, pr, tr)


def plot(grid, pr, tr):
    from PIL import Image, ImageDraw
    S = 8  # px per metre
    N = int(2 * BOUND * S)
    im = Image.new("RGB", (N, N), (30, 30, 34))
    d = ImageDraw.Draw(im)

    def P(x, z):
        return (x + BOUND) * S, (z + BOUND) * S

    # nav: player-reachable tint, trex-reachable tint
    g = np.zeros((grid.shape[0], grid.shape[1], 3), np.uint8)
    g[pr] = (40, 60, 40)
    g[tr] = (70, 50, 40)
    g[(grid & SIGHT_BIT) > 0] = (90, 90, 100)
    im.paste(Image.fromarray(g, "RGB").resize((N, N), Image.NEAREST))
    col = {"asphalt": (60, 60, 64), "grass": (60, 110, 60), "pavement": (120, 120, 118), "path": (150, 140, 120)}
    for p in PRIMS:
        if p["t"] == "quad" and p["mat"] in ("road_paint",):
            x0, z0, x1, z1 = p["rect"]
            d.rectangle([P(x0, z0), P(x1, z1)], fill=(220, 220, 220))
    for c in COLL:
        x0, z0, x1, z1, top, kind = c
        colr = {"solid": (220, 200, 120), "low": (90, 160, 220), "water": (60, 120, 220)}[kind]
        d.rectangle([P(x0, z0), P(x1, z1)], outline=colr)
    for s in SPOTS:
        x, y, z = s["p"]
        a, b = P(x, z)
        d.ellipse([a - 5, b - 5, a + 5, b + 5], fill=(255, 210, 0))
    for H in HOUSES:
        x0, z0, x1, z1 = H["rect"]
        a, b = P(x0, z0)
        d.text((a + 3, b + 3), H["id"], fill=(255, 255, 255))
        dx, dz = H["door"]
        a, b = P(dx, dz)
        d.ellipse([a - 4, b - 4, a + 4, b + 4], fill=(255, 60, 60))
    a, b = P(SPAWNS[0]["pos"][0], SPAWNS[0]["pos"][2])
    d.ellipse([a - 8, b - 8, a + 8, b + 8], fill=(0, 255, 120))
    os.makedirs(os.path.join(ROOT, "blender", "cache"), exist_ok=True)
    im.save(os.path.join(ROOT, "blender", "cache", "layout.png"))
    # zoom on one villa block for detail
    x0, z0, x1, z1 = block_rect(0, 0)
    im.crop((int((x0 - 2 + BOUND) * S), int((z0 - 2 + BOUND) * S), int((x1 + 2 + BOUND) * S), int((z1 + 2 + BOUND) * S))).resize((900, 900)).save(
        os.path.join(ROOT, "blender", "cache", "layout_blk00.png"))
    x0, z0, x1, z1 = block_rect(1, 0)
    im.crop((int((x0 - 2 + BOUND) * S), int((z0 - 2 + BOUND) * S), int((x1 + 2 + BOUND) * S), int((z1 + 2 + BOUND) * S))).resize((900, 900)).save(
        os.path.join(ROOT, "blender", "cache", "layout_blk10.png"))


if __name__ == "__main__":
    main()
