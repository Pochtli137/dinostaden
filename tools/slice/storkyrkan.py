"""Storkyrkan's church room: the plan, the door on Trångsund and what the game needs of it (docs/storkyrkan.md).

    python3 -I tools/slice/storkyrkan.py            # blender/cache/storkyrkan.json: the plan blender/landmarks/storkyrkan_inne.py builds
    python3 -I tools/slice/storkyrkan.py --apply    # ... and the room into city.json, nav.png and blender/cache/city_plan.json
    python3 -I tools/slice/storkyrkan.py --undo     # the room out of city.json and nav.png again

The church is a landmark (blender/landmarks/landmarks.py, OSM way 8049504), not a house with a shop, so
tools/slice/build_city.py lays no room in it. This lays one by hand, as an entry in city.json "interiors" like the
others, so the doors, the hiding, the people's flight and the dinosaurs treat it as any room:
  - the door where OSM has the main entrance (node 1763582126, Trångsund 1, a corner of the tower's west face): the
    two facade walls that meet there are shortened by half a door each, so every wall index stays;
  - the room's walls (the hall, the porch under the tower, the pillars, the tall furniture) after the other rooms'
    walls, before the built meshes' (wall_groups.interior grows by their number);
  - the hero's and the raptor's bits in the nav on the free floor (the big ones get none, as in every room);
  - a level floor (city.json interiors[].flat, web/src/terrain.js setFlatZone): the ground model slopes 3 m under the
    church.
After build_city.py is run again, run this again (as the nav passes).

The frame is the landmark's: origin (-51.2, 65.1) in the plan (x east, y north), u along the church 15.1 degrees north
of east, v to the north. Where each measure comes from is said at the measure: OSM, the plan drawing (Commons, see the
document), a photo, or a guess.
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage
import shapely
from shapely.geometry import Polygon, Point, LineString, box
from shapely.ops import unary_union

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
CACHE = os.path.join(ROOT, 'blender', 'cache')
OUT = os.path.join(CACHE, 'storkyrkan.json')
ID = 'storkyrkan'
HOUSE = 8049504
ENTRANCE_NODE = 1763582126
TILE = 't-1_-2'

O = (-51.2, 65.1)
ANG = math.radians(15.1)
EX = (math.cos(ANG), math.sin(ANG))
EY = (-math.sin(ANG), math.cos(ANG))

# ---------------------------------------------------------------- the plan (local metres)
# The shell. OSM's outline in this frame: west wall u 0.3 (the tower's face -1.75), east 66.2, south -7.0, north 30.3.
# The plan drawing (Commons "Storkyrkan plan.jpg", public domain, with a scale bar; measured to about 0.3 m): the hall
# is 48.5 m from the east wall to the tower block and 31 to 32.6 m wide inside, so the walls with their buttresses
# take about 2.3 m of OSM's outline on each side.
HU0, HU1 = 15.5, 64.0          # the hall, 48.5 m
HV0, HV1 = -4.6, 28.0          # 32.6 m wide inside
PORCH_V = (9.3, 15.6)          # the porch under the tower, 6.3 m wide (plan drawing), round the tower's middle (OSM 12.45)
DOOR_V = 12.01                 # OSM node 1763582126 on the tower's west face
DOOR_U = -1.75
DOOR_W, DOOR_H, DOOR_T = 1.4, 2.4, 0.5      # the game's door (every room's: tools/slice/build_level.py)
# The portal round the door (blender/landmarks/landmarks.py tower_storkyrkan, the tower's west face at u -1.8: keep in
# step with it). What of it stands in the street at body height, each side of the door, as (v from the door's middle,
# half width along the wall, depth out of the face): its footprint in city.json interiors[].solids, made solid by
# web/src/obstacles.js loadBaked. The entablature and the pediment (0.45 m out) hang above her.
TOWER_FACE_U = -1.8
PORTAL_SOLIDS = [(2.45, 0.4, 0.42),          # the pilasters' bases: 0.8 m wide, 0.42 m out (the shafts 0.32)
                 (1.725, 0.225, 0.2)]        # the stone surround between the recess (3 m wide) and its outer edge (3.9 m)
# Pillars: four rows, seven in each. Plan drawing: the nave 8.6 m between the rows' middles, the inner aisles 6.2 m
# (south) and 6.0 m (north); the bays from the west 6.0, 6.1, 6.2, 6.7, 5.6, 5.8, 5.7 m and 6.2 m to the east wall.
ROWS = [1.95, 8.15, 16.75, 22.75]                              # v: outer south, inner south, inner north, outer north
BAYS = [21.5, 27.6, 33.8, 40.5, 46.1, 51.9, 57.6]              # u, west to east
PILLAR_R = 0.8                 # plan drawing: the piers 1.4 to 1.7 m across
# The outer north aisle's three western bays are rooms and a stair on the plan drawing, their corners where the
# pillars would stand: one closed block here, with a gallery on top.
NORTH_ROOM = (HU0, 21.9, 34.7, HV1)                            # u0, v0, u1, v1
NO_PILLAR = {(3, 0), (3, 1), (3, 2)}                           # (row, bay) taken by that block
# Heights [guess, read off the nave photo against the pillars; the hall church has vaults of nearly one height]
SPRING = 9.0                   # where the ribs leave the pillars
CROWN = {'nave': 15.5, 'inner': 14.5, 'outer': 12.5}
CHOIR_U = BAYS[5]                 # the choir's west edge: the pillars of the sixth bay (plan drawing: a screen between them)
CHOIR_STEP = 0.0               # no step in the game: the floor is one level


def L2P(u, v):
    return (O[0] + EX[0] * u + EY[0] * v, O[1] + EX[1] * u + EY[1] * v)


def P2L(x, y):
    dx, dy = x - O[0], y - O[1]
    return (dx * EX[0] + dy * EX[1], dx * EY[0] + dy * EY[1])


def G(u, v):
    """Local to the game frame (x east, z south)."""
    x, y = L2P(u, v)
    return [round(x, 3), round(-y, 3)]


EXG = (EX[0], -EX[1])
EYG = (EY[0], -EY[1])


def rect(u0, v0, u1, v1):
    return box(min(u0, u1), min(v0, v1), max(u0, u1), max(v0, v1))


def octagon(u, v, r):
    k = r / math.cos(math.pi / 8)
    return Polygon([(u + k * math.cos(math.pi / 8 + i * math.pi / 4), v + k * math.sin(math.pi / 8 + i * math.pi / 4)) for i in range(8)])


def pillars():
    out = []
    for ri, v in enumerate(ROWS):
        for bi, u in enumerate(BAYS):
            if (ri, bi) in NO_PILLAR:
                continue
            out.append(dict(u=u, v=v, r=PILLAR_R, row=ri, bay=bi))
    return out


def furniture():
    """The fixed things, as (type, u, v, size along u, size along v, height, z0, hung). Types are the Swedish words the
    game's hiding text takes ('bakom ' + type). Places: the plan drawing unless said."""
    F = []

    def add(t, u, v, su, sv, h, z0=0.0, hung=False, **kw):
        F.append(dict(type=t, u=u, v=v, su=su, sv=sv, h=h, z0=z0, hung=hung, **kw))
    nave_c = (ROWS[1] + ROWS[2]) / 2                       # 12.45
    # pews in the nave: two blocks either side of the centre aisle (2.4 m), from the west door of the hall to the pulpit
    for k in range(17):
        u = 19.5 + k * 1.0
        for v0, v1 in ((ROWS[1] + 1.2, nave_c - 1.2), (nave_c + 1.2, ROWS[2] - 1.2)):
            add('kyrkbänken', u, (v0 + v1) / 2, 0.55, v1 - v0, 1.05, face=1)
    # more pews by the royal pews, between the pulpit and the choir
    for k in range(4):
        u = 41.6 + k * 1.0
        for v0, v1 in ((ROWS[1] + 1.2, nave_c - 1.2), (nave_c + 1.2, ROWS[2] - 1.2)):
            add('kyrkbänken', u, (v0 + v1) / 2, 0.55, v1 - v0, 1.05, face=1)
    # the south aisles: one wide block across both, between the outer row's pillars and the wall side passage
    for k in range(28):
        u = 20.0 + k * 1.0
        if any(abs(u - b) < 1.3 for b in BAYS):            # the cross passages at the pillars stay open
            continue
        add('kyrkbänken', u, (ROWS[0] + ROWS[1]) / 2, 0.55, 3.4, 1.05, face=1)
        add('kyrkbänken', u, -1.5, 0.55, 3.2, 1.05, face=1)
    # the inner north aisle: a narrower block along the north row
    for k in range(19):
        u = 19.6 + k * 1.0
        if any(abs(u - b) < 1.3 for b in BAYS):
            continue
        add('kyrkbänken', u, (ROWS[2] + ROWS[3]) / 2, 0.55, 3.4, 1.05, face=1)
    # the royal pews at the fifth pillars, facing each other across the nave (plan drawing 11 and 12)
    add('kungastolen', BAYS[4], ROWS[2] - PILLAR_R - 1.0, 2.6, 1.9, 1.45, side=-1)
    add('kungastolen', BAYS[4], ROWS[1] + PILLAR_R + 1.0, 2.6, 1.9, 1.45, side=1)
    # the pulpit at the fourth pillar of the north row, on its nave side (plan drawing: with a stair to the west)
    add('predikstolen', BAYS[3], ROWS[2] - PILLAR_R - 1.0, 2.2, 1.9, 6.5, side=-1)
    add('predikstolstrappan', BAYS[3] - 2.45, ROWS[2] - PILLAR_R - 1.05, 2.7, 0.9, 2.1)
    # the choir: the silver altar against the east wall, a rail round it, the seven-armed candlestick in front
    add('altaret', HU1 - 1.1, nave_c, 1.6, 5.6, 6.5)
    add('altarringen', HU1 - 4.2, nave_c - 3.0, 0.25, 2.2, 0.85)
    add('altarringen', HU1 - 4.2, nave_c + 3.0, 0.25, 2.2, 0.85)
    add('altarringen', HU1 - 2.2, nave_c - 4.1, 4.0, 0.25, 0.85)
    add('altarringen', HU1 - 2.2, nave_c + 4.1, 4.0, 0.25, 0.85)
    # the seven-armed candlestick, 3.7 m (Wikipedia): at the east end of the inner south aisle in photos from 2015 to 2022
    add('ljusstaken', HU1 - 2.6, (ROWS[0] + ROWS[1]) / 2, 0.9, 2.1, 3.7)
    # Sankt Göran och draken: north of the choir (Wikipedia), in the photos between piers beside the choir with the
    # north wall's windows behind: the inner north aisle, the second bay from the east. About 6 m with its base.
    add('sankt-göran', (BAYS[5] + BAYS[6]) / 2, (ROWS[2] + ROWS[3]) / 2, 3.6, 2.4, 6.0)
    # the font [guess: by the choir's south side]
    add('dopfunten', CHOIR_U + 2.2, ROWS[1] - 2.6, 1.1, 1.1, 1.1)
    # Vädersolstavlan on the south wall, in the bay east of the middle [where: see the document]
    add('vädersolstavlan', (BAYS[3] + BAYS[4]) / 2 + 2.1, HV0 + 0.12, 1.5, 0.2, 2.0, z0=1.6, hung=True)
    return F


def plan():
    hall = rect(HU0, HV0, HU1, HV1)
    porch = rect(DOOR_U + DOOR_T, PORCH_V[0], HU0 + 0.01, PORCH_V[1])
    north = rect(*NORTH_ROOM)
    room = unary_union([hall, porch]).difference(north)
    pil = pillars()
    solid = unary_union([octagon(p['u'], p['v'], p['r']) for p in pil])
    walk = room.difference(solid)
    F = furniture()
    for f in F:
        f['rect'] = rect(f['u'] - f['su'] / 2, f['v'] - f['sv'] / 2, f['u'] + f['su'] / 2, f['v'] + f['sv'] / 2)
    stand = unary_union([f['rect'] for f in F if not f['hung']])
    free = walk.difference(stand)
    return dict(hall=hall, porch=porch, north=north, room=room, pillars=pil, solid=solid, walk=walk, furniture=F, free=free)


# ---------------------------------------------------------------- the game's files
def terrain_at(x, z):
    T = json.load(open(os.path.join(CITY, 'terrain.json')))
    a = np.fromfile(os.path.join(CITY, T['bin']), dtype='<u2').reshape(T['h'], T['w'], 2) * T['scale'] + T['offset']
    fx, fz = (x - T['x0']) / T['cell'] - 0.5, (z - T['z0']) / T['cell'] - 0.5
    i0, j0 = int(math.floor(fx)), int(math.floor(fz))
    tx, tz = fx - i0, fz - j0
    return [float((a[j0, i0, c] * (1 - tx) + a[j0, i0 + 1, c] * tx) * (1 - tz) + (a[j0 + 1, i0, c] * (1 - tx) + a[j0 + 1, i0 + 1, c] * tx) * tz)
            for c in (0, 1)]


def ring_g(poly):
    cs = list(shapely.geometry.polygon.orient(poly, 1.0).exterior.coords)[:-1]
    return [G(u, v) for u, v in cs]


def segs_of(poly):
    out = []
    for r in [poly.exterior] + list(poly.interiors):
        cs = list(r.coords)
        out += [(cs[k], cs[k + 1]) for k in range(len(cs) - 1) if math.dist(cs[k], cs[k + 1]) > 0.02]
    return out


def find_door(lv):
    """The two street walls of the church that meet at the entrance node, and the door's ends on them (game frame)."""
    it = next((q for q in lv['interiors'] if q['id'] == ID), None)
    walls = lv['walls']
    if it:      # laid already: the walls as they were
        orig = {int(k): v for k, v in it['door_walls'].items()}
    else:
        orig = {}
    gx, gz = G(DOOR_U, DOOR_V)
    n = lv['wall_groups']['street']
    best = None
    for i in range(n):
        if lv['wall_house'][i] != HOUSE:
            continue
        w = orig.get(i, walls[i])
        for j in range(n):
            if j == i or lv['wall_house'][j] != HOUSE:
                continue
            w2 = orig.get(j, walls[j])
            if math.dist(w[2:], w2[:2]) < 0.01:
                d = math.dist(w[2:], (gx, gz))
                if best is None or d < best[0]:
                    best = (d, i, j, w, w2)
    d, i, j, w, w2 = best
    assert d < 0.5, ('entrance node not on a corner of the church', d)
    v = w[2:]
    t1 = np.array(w[:2]) - np.array(v)
    t1 /= np.linalg.norm(t1)
    t2 = np.array(w2[2:]) - np.array(v)
    t2 /= np.linalg.norm(t2)
    da = np.array(v) + t1 * DOOR_W / 2
    db = np.array(v) + t2 * DOOR_W / 2
    return dict(i=i, j=j, wi=list(w), wj=list(w2), da=[round(float(c), 3) for c in da], db=[round(float(c), 3) for c in db], corner=list(v), off=d)


def build():
    lv = json.load(open(os.path.join(CITY, 'city.json')))
    Pn = plan()
    D = find_door(lv)
    mid = [(D['da'][0] + D['db'][0]) / 2, (D['da'][1] + D['db'][1]) / 2]
    inward = [EXG[0], EXG[1]]
    # the level floor: the street at the door (0.4 m out), so she walks in without a step
    level = terrain_at(mid[0] - inward[0] * 0.4, mid[1] - inward[1] * 0.4)[0]
    house_level = terrain_at(*G(30, 12))[1]
    # the doorway through the wall, from the facade line to the porch
    du, dv = P2L(mid[0], -mid[1])
    door_in = rect(du - 0.05, dv - DOOR_W / 2, DOOR_U + DOOR_T + 0.3, dv + DOOR_W / 2)
    floor = unary_union([Pn['room'], door_in])
    # walls: the room's ring without the door gap, the jambs, the pillars, the tall furniture
    gap = rect(du - 0.6, dv - DOOR_W / 2, DOOR_U + DOOR_T + 0.6, dv + DOOR_W / 2)
    segs = []
    ring = LineString(Pn['room'].exterior.coords).difference(gap)
    for g in (ring.geoms if hasattr(ring, 'geoms') else [ring]):
        cs = list(g.coords)
        segs += [(cs[k], cs[k + 1]) for k in range(len(cs) - 1) if math.dist(cs[k], cs[k + 1]) > 0.02]
    for s in (-1, 1):
        segs.append(((du, dv + s * DOOR_W / 2), (DOOR_U + DOOR_T, dv + s * DOOR_W / 2)))
    for p in Pn['pillars']:
        segs += segs_of(octagon(p['u'], p['v'], p['r']))
    for f in Pn['furniture']:
        if not f['hung'] and f['h'] >= 1.7:
            segs += segs_of(f['rect'])
    walls = [G(*a) + G(*b) for a, b in segs]
    furn = []
    for k, f in enumerate(Pn['furniture']):
        furn.append(dict(type=f['type'], room='front', pos=G(f['u'], f['v']), ax=[round(EYG[0], 4), round(EYG[1], 4)],
                         ay=[round(EXG[0], 4), round(EXG[1], 4)], w=round(f['sv'], 3), d=round(f['su'], 3), h=f['h'], z0=f['z0'],
                         seed=round((k * 0.6180339) % 1.0, 4)))
    # the portal's footprint: boxes as in things.json, [x, z, half size along the church, half size along the wall, turn in degrees]
    solids = []
    for off, hw, depth in PORTAL_SOLIDS:
        for s in (-1, 1):
            solids.append(G(TOWER_FACE_U - depth / 2, dv + s * off) + [round(depth / 2, 3), hw, round(math.degrees(ANG), 1), 'portal'])
    outline = next(o for o in json.load(open(os.path.join(CACHE, 'city_plan.json')))['outlines'] if o['id'] == HOUSE)
    hide = Polygon(outline['poly']).buffer(0.6, join_style=2, mitre_limit=2.0).simplify(0.3)
    hide_g = [[round(x, 3), round(-y, 3)] for x, y in list(hide.exterior.coords)[:-1]][::-1]
    assert len(hide_g) <= 32, len(hide_g)
    entry = dict(
        id=ID, name='Storkyrkan', kind='church', osm_node=ENTRANCE_NODE, house=HOUSE, door_source=f'entrance node {ENTRANCE_NODE}',
        poly=ring_g(floor), door=[D['da'], D['db']], inward=[round(inward[0], 4), round(inward[1], 4)],
        floor_y=0.0, ceiling=70.0, wall_t=DOOR_T, door_h=DOOR_H, area_m2=round(Pn['room'].area, 1),
        rooms=[dict(role='front', poly=ring_g(Pn['room']))], partition=None,
        hide_poly=hide_g, front=[], furniture=furn,
        vaults=True,
        flat=dict(o=G(0, 0), ex=[round(EXG[0], 6), round(EXG[1], 6)], ey=[round(EYG[0], 6), round(EYG[1], 6)], y=round(level, 3), ramp=1.0,
                  hall=[HU0 - 0.4, HV0 - 0.4, HU1 + 0.4, HV1 + 0.4], door=[DOOR_U + 0.25, PORCH_V[0] - 0.4, HU0 - 0.3, PORCH_V[1] + 0.4]),
        door_walls={str(D['i']): D['wi'], str(D['j']): D['wj']}, walls_n=len(walls), solids=solids,
        note='ceiling 70: above the tower, so nothing of the church is cut away; front empty: no facade band is cut (docs/storkyrkan.md)')
    out = dict(
        frame=dict(o=list(O), ang_deg=15.1),
        door=dict(u=round(du, 3), v=round(dv, 3), w=DOOR_W, h=DOOR_H, t=DOOR_T),
        level=round(level, 3), house_level=round(house_level, 3),
        hall=[HU0, HV0, HU1, HV1], porch=[DOOR_U + DOOR_T, PORCH_V[0], HU0, PORCH_V[1]], north_room=list(NORTH_ROOM),
        rows=ROWS, bays=BAYS, pillars=Pn['pillars'], spring=SPRING, crown=CROWN, choir_u=CHOIR_U,
        furniture=[{k: v for k, v in f.items() if k != 'rect'} for f in Pn['furniture']],
        shell=dict(u0=0.0, u1=66.4, vs=-8.1, vn=32.0),
    )
    return lv, Pn, D, entry, walls, out, floor


def nav_patch(lv, Pn, D, floor, undo=False):
    nv = lv['nav']
    W, H, C = nv['w'], nv['h'], nv['cell']
    X0, Z0 = nv['origin']
    p = os.path.join(CITY, nv.get('png', 'nav.png'))
    m = np.array(Image.open(p))
    if m.ndim == 3:
        m = m[:, :, 0]
    m = m.astype(np.uint8).copy()
    # The cells this owns: everything inside the church's outline (no walker had a cell there before the room was laid,
    # so an older plan's cells go too), and the doorway 0.6 m out into the street.
    du, dv = P2L((D['da'][0] + D['db'][0]) / 2, -(D['da'][1] + D['db'][1]) / 2)
    outline = next(o for o in json.load(open(os.path.join(CACHE, 'city_plan.json')))['outlines'] if o['id'] == HOUSE)
    church = Polygon([P2L(x, y) for x, y in outline['poly']])
    mouth = rect(du - 0.6, dv - DOOR_W / 2, du + 0.1, dv + DOOR_W / 2)
    own = unary_union([church, floor, mouth])
    reach = unary_union([floor, mouth])
    pts = [G(u, v) for u, v in own.exterior.coords]
    xs, zs = [q[0] for q in pts], [q[1] for q in pts]
    j0, j1 = int((min(xs) - X0) / C) - 2, int((max(xs) - X0) / C) + 3
    i0, i1 = int((min(zs) - Z0) / C) - 2, int((max(zs) - Z0) / C) + 3
    jj, ii = np.meshgrid(np.arange(j0, j1), np.arange(i0, i1))
    cx, cz = X0 + (jj + 0.5) * C, Z0 + (ii + 0.5) * C
    dx, dy = cx - O[0], -cz - O[1]
    cu, cv = dx * EX[0] + dy * EX[1], dx * EY[0] + dy * EY[1]
    inreach = shapely.contains_xy(reach, cu, cv)
    sub = m[i0:i1, j0:j1]
    sub[shapely.contains_xy(own, cu, cv)] &= np.uint8(0xff ^ 3)
    if not undo:
        # free floor with the street in front of the door joined on, so the walkers' radius does not close the mouth
        street = rect(du - 3.0, dv - 2.5, du + 0.05, dv + 2.5)
        free = unary_union([Pn['free'], rect(du - 0.05, dv - DOOR_W / 2, DOOR_U + DOOR_T + 0.3, dv + DOOR_W / 2), street])
        for bit, rad in ((1, nv['radius']['hero']), (2, nv['radius']['raptor'])):
            ok = shapely.contains_xy(free.buffer(-rad), cu, cv) & inreach
            sub[ok] |= np.uint8(bit)
    m[i0:i1, j0:j1] = sub
    return m, p, (i0, i1, j0, j1)


def check_nav(lv, m, D, Pn):
    """4-neighbour reach on the hero's and the raptor's bits from the street in front of the door."""
    nv = lv['nav']
    C = nv['cell']
    X0, Z0 = nv['origin']

    def cell(u, v):
        x, z = G(u, v)
        return int(math.floor((z - Z0) / C)), int(math.floor((x - X0) / C))
    du, dv = P2L((D['da'][0] + D['db'][0]) / 2, -(D['da'][1] + D['db'][1]) / 2)
    i0, j0 = cell(du - 1.5, dv)
    win = (slice(i0 - 600, i0 + 600), slice(j0 - 200, j0 + 600))
    res = {}
    goals = {'porch': (5.0, dv), 'nave west': (17.5, 12.45), 'in front of the choir': (CHOIR_U - 1.5, 12.45), 'the altar rail': (HU1 - 5.5, 12.45),
             'Sankt Göran, north side': (54.7, 21.9), 'Sankt Göran, south side': (54.7, 17.9), 'south aisle': (30.0, -3.9), 'north aisle': (45.0, 26.0),
             'Vädersolstavlan': ((BAYS[3] + BAYS[4]) / 2 + 2.1, HV0 + 1.0)}
    for name, bit in (('hero', 1), ('raptor', 2)):
        lab, _ = ndimage.label((m[win] & bit) > 0)
        a = lab[i0 - win[0].start, j0 - win[1].start]
        res[name] = dict(street=bool(a))
        for g, (u, v) in goals.items():
            i, j = cell(u, v)
            b = lab[i - win[0].start, j - win[1].start]
            res[name][g] = bool(a and a == b)
    return res


def main():
    apply, undo = '--apply' in sys.argv, '--undo' in sys.argv
    lv, Pn, D, entry, walls, out, floor = build()
    os.makedirs(CACHE, exist_ok=True)
    json.dump(out, open(OUT, 'w'), indent=1, ensure_ascii=False)
    print('plan', OUT, 'room', round(Pn['room'].area), 'm2, free', round(Pn['free'].area), 'm2,', len(Pn['pillars']), 'pillars,',
          len(Pn['furniture']), 'pieces of furniture,', len(walls), 'walls; door', D['da'], D['db'], 'node off the corner', round(D['off'], 2),
          'm; floor', out['level'], 'house', out['house_level'])
    if not (apply or undo):
        return
    laid = next((q for q in lv['interiors'] if q['id'] == ID), None)
    ns, ni = lv['wall_groups']['street'], lv['wall_groups']['interior']
    if laid:    # out first (also when laying anew)
        for k, w in laid['door_walls'].items():
            lv['walls'][int(k)] = w
        n = laid['walls_n']
        del lv['walls'][ns + ni - n:ns + ni]
        lv['wall_groups']['interior'] = ni = ni - n
        lv['interiors'] = [q for q in lv['interiors'] if q['id'] != ID]
        m, p, _ = nav_patch(lv, Pn, D, floor, undo=True)
        Image.fromarray(m, 'L').save(p, optimize=True)
    plan_p = os.path.join(CACHE, 'city_plan.json')
    PJ = json.load(open(plan_p))
    t = next(t for t in PJ['tiles'] if t['id'] == TILE)
    t['interiors'] = [q for q in t['interiors'] if q != ID]
    if apply:
        wi, wj = D['wi'], D['wj']
        lv['walls'][D['i']] = wi[:2] + D['da']
        lv['walls'][D['j']] = D['db'] + wj[2:]
        lv['walls'][ns + ni:ns + ni] = walls
        lv['wall_groups']['interior'] = ni + len(walls)
        lv['interiors'].append(entry)
        m, p, _ = nav_patch(lv, Pn, D, floor)
        res = check_nav(lv, m, D, Pn)
        print('reach from the street in front of the door:', json.dumps(res, ensure_ascii=False))
        assert all(all(r.values()) for r in res.values()), 'a goal is not reached'
        Image.fromarray(m, 'L').save(p, optimize=True)
        t['interiors'].append(ID)
    json.dump(lv, open(os.path.join(CITY, 'city.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    json.dump(PJ, open(plan_p, 'w'))
    print('applied' if apply else 'taken out', '- city.json interiors', len(lv['interiors']), 'walls', len(lv['walls']), lv['wall_groups'])


if __name__ == '__main__':
    main()
