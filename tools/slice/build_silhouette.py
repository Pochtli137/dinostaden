"""The whole island as a cheap silhouette: every house as walls up to the eaves and a roof, the ground and the quay
edge, one node per tile (docs/stan-bygget.md).

    python3 -I tools/slice/build_silhouette.py

Out: web/public/assets/city/silhouette.glb (meshopt-compressed with gltfpack 1.3.0). No lightmap and no texture, a
colour per vertex (the house's tint from blender/cache/city_plan.json, the same as the tiles use). The game shows a
tile's node until that tile's real GLB is in, so the horizon is never empty.

Heights follow the pilot (blender/pilot_gamla_stan.py mass_setup): `height` minus `roof:height`, else 4 m plus 3.1 m
per storey above the first, else 4 m plus 3, 4, 4 or 5 storeys picked with the house id as seed. The roof is a hip
roof's stand-in: the footprint scaled to 55 % around its centre, raised by the roof height.
"""
import json
import math
import os
import random
import struct
import subprocess

import numpy as np
import shapely
from shapely.geometry import LineString, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
PLAN = os.path.join(ROOT, 'blender', 'cache', 'city_plan.json')
OUT = os.path.join(ROOT, 'web', 'public', 'assets', 'city', 'silhouette.glb')
RAW = os.path.join(ROOT, 'blender', 'cache', 'city', 'silhouette_raw.glb')
REGION = os.environ.get('DINO_REGION')   # another island (tools/slice/regions.py)
if REGION:
    PLAN = os.path.join(ROOT, 'blender', 'cache', 'regions', REGION, 'city_plan.json')
    OUT = os.path.join(ROOT, 'web', 'public', 'assets', 'regions', REGION, 'silhouette.glb')
    RAW = os.path.join(ROOT, 'blender', 'cache', 'regions', REGION, 'silhouette_raw.glb')
if os.environ.get('CITY_OUT'):   # the assembly builds into web/public/assets/city_next
    OUT = os.path.join(os.path.abspath(os.environ['CITY_OUT']), 'silhouette.glb')
    RAW = os.path.join(os.path.abspath(os.environ['CITY_OUT']), '_build', 'silhouette_raw.glb')
ROOFS = [(0.07, 0.07, 0.075), (0.26, 0.09, 0.06), (0.28, 0.46, 0.39), (0.55, 0.30, 0.22)]
GROUND = (0.40, 0.38, 0.35)
QUAY = (0.45, 0.43, 0.40)


def fnum(v):
    try:
        return float(str(v).replace(',', '.').split()[0])
    except Exception:
        return None


def lin(c):
    return tuple((v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def heights(oid, tags):
    h, rh, lv = fnum(tags.get('height')), fnum(tags.get('roof:height')), fnum(tags.get('building:levels'))
    shape = tags.get('roof:shape', 'gabled')
    if shape == 'flat':
        rh = 0.0
    rng = random.Random(oid)
    if h:
        eave = h - (rh if rh is not None else 4.5)
    elif lv:
        eave = 4.0 + (lv - 1) * 3.1
    else:
        eave = 4.0 + rng.choice([3, 4, 4, 5]) * 3.1
    eave = max(eave, 3.5)
    rise = rh if rh is not None else 3.5
    return eave, rise


class Mesh:
    def __init__(self):
        self.p, self.c = [], []

    def tri(self, a, b, c, col):
        self.p += [a, b, c]
        self.c += [col, col, col]

    def quad(self, a, b, c, d, col):
        self.tri(a, b, c, col)
        self.tri(a, c, d, col)

    def poly(self, g, y, col, up=True):
        """Polygon (pilot frame x, y) at height y in Three.js coordinates, facing up or down."""
        if g.is_empty:
            return
        tris = shapely.constrained_delaunay_triangles(g)
        for t in tris.geoms:
            cs = list(t.exterior.coords)[:3]
            p = [(x, y, -yy) for x, yy in cs]
            # upward in three.js: counter-clockwise seen from above (+y)
            ax, az = p[1][0] - p[0][0], p[1][2] - p[0][2]
            bx, bz = p[2][0] - p[0][0], p[2][2] - p[0][2]
            ny = az * bx - ax * bz
            if (ny > 0) != up:
                p = [p[0], p[2], p[1]]
            self.tri(*p, col)


def house(m, poly, tint, roof_col, eave, rise):
    ring = list(orient(poly, 1.0).exterior.coords)[:-1]
    c = poly.centroid
    for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]):
        # CCW in the pilot frame (y north): the outside is on the right. three.js (x, y, -y_pilot)
        a, b = (x0, 0.0, -y0), (x1, 0.0, -y1)
        m.quad(a, b, (x1, eave, -y1), (x0, eave, -y0), tint)
    k = 0.55
    top = [(c.x + (x - c.x) * k, c.y + (y - c.y) * k) for x, y in ring]
    for (p0, p1), (q0, q1) in zip(zip(ring, ring[1:] + ring[:1]), zip(top, top[1:] + top[:1])):
        m.quad((p0[0], eave, -p0[1]), (p1[0], eave, -p1[1]), (q1[0], eave + rise, -q1[1]), (q0[0], eave + rise, -q0[1]), roof_col)
    tp = Polygon(top)
    if tp.is_valid and tp.area > 0.5:
        m.poly(tp, eave + rise, roof_col, up=True)


def write_glb(path, nodes):
    """Minimal glTF 2.0: one mesh per node, float positions and colours, no indices, one material."""
    bufs, views, accs, meshes, gnodes = [], [], [], [], []
    off = 0
    for name, m in nodes:
        P = np.array(m.p, np.float32).reshape(-1, 3)
        C = np.array(m.c, np.float32).reshape(-1, 3)
        if not len(P):
            continue
        # outward winding: three.js front faces are counter-clockwise; our quads were built CCW from outside
        ids = []
        for arr, typ in ((P, 'VEC3'), (C, 'VEC3')):
            b = arr.tobytes()
            bufs.append(b)
            views.append(dict(buffer=0, byteOffset=off, byteLength=len(b)))
            acc = dict(bufferView=len(views) - 1, componentType=5126, count=len(arr), type=typ)
            if arr is P:
                acc['min'] = P.min(0).tolist()
                acc['max'] = P.max(0).tolist()
            accs.append(acc)
            ids.append(len(accs) - 1)
            off += len(b)
            pad = (-off) % 4
            if pad:
                bufs.append(b'\0' * pad)
                off += pad
        meshes.append(dict(name=name, primitives=[dict(attributes=dict(POSITION=ids[0], COLOR_0=ids[1]), material=0)]))
        gnodes.append(dict(name=name, mesh=len(meshes) - 1))
    j = dict(asset=dict(version='2.0', generator='dinostaden build_silhouette.py'), scene=0,
             scenes=[dict(nodes=list(range(len(gnodes))))], nodes=gnodes, meshes=meshes,
             materials=[dict(name='silhouette', pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=0, roughnessFactor=0.9))],
             accessors=accs, bufferViews=views, buffers=[dict(byteLength=off)])
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * ((-len(js)) % 4)
    binb = b''.join(bufs)
    total = 12 + 8 + len(js) + 8 + len(binb)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(binb), 0x004E4942) + binb)


def main():
    plan = json.load(open(PLAN))
    # landmarks (docs/stan-landmarken.md): their own low models in place of the OSM blocks they replace
    LMD = os.path.join(ROOT, 'src_assets', 'landmarks')
    lm_place = json.load(open(os.path.join(LMD, 'placement.json')))['landmarks']
    lm_sil = json.load(open(os.path.join(LMD, 'silhouette.json')))
    lm_skip = {i for e in lm_place.values() if not e['optional'] for i in e['osm_replaced']}
    # the houses' colours as the tiles build them (blender/city_facades.py: OSM, photo, measured palette)
    hcp = os.path.join(ROOT, 'src_assets', 'utseende', 'house_colours.json')
    HC = json.load(open(hcp))['houses'] if os.path.exists(hcp) else {}
    if REGION:   # another island: no Gamla stan landmarks or measured colours; roofs from OSM's roof:colour
        lm_place, lm_sil, lm_skip = {}, {'landmarks': {}}, set()
        HC = {k: dict(facade='#%02X%02X%02X' % tuple(round(c * 255) for c in v),
                      roof='#%02X%02X%02X' % tuple(round(c * 255) for c in plan.get('roof_colours', {}).get(k, ROOFS[0])))
              for k, v in plan['tints'].items()}
    hx = lambda s: tuple(int(s[i:i + 2], 16) / 255 for i in (1, 3, 5))
    tints = {int(k): v for k, v in plan['tints'].items()}
    outl = {o['id']: o for o in plan['outlines']}
    polys = {}
    for o in plan['outlines']:
        pcs = plan['carved'].get(str(o['id']))
        if pcs:
            for pc in pcs:
                polys[pc['id']] = (Polygon(pc['poly']), o['id'])
        else:
            polys[o['id']] = (Polygon(o['poly']), o['id'])
    isl = Polygon(plan['island'])
    allp = unary_union([p for p, _ in polys.values()])
    # Gamla stans tunnelbanestation (tools/slice/tunnelbanan.py): no house in the plan, a landmark in the tile at its
    # anchor (blender/landmarks/landmarks.py REG 'tunnelbanan'); here its outline as a block with a low roof
    station = None
    sp = os.path.join(ROOT, 'blender', 'cache', 'tunnelbanan.json')
    if not REGION and os.path.exists(sp):
        station = dict(poly=Polygon(json.load(open(sp))['roof']['ring']), tile=next(
            t['id'] for t in plan['tiles'] if t['x0'] <= -205.0 < t['x1'] and t['z0'] <= 180.0 < t['z1']))
        allp = unary_union([allp, station['poly']])
    nodes = []
    tris = 0
    for t in plan['tiles']:
        m = Mesh()
        sq = box(t['x0'], -t['z1'], t['x1'], -t['z0'])
        ids = set(t['buildings'])
        for pid, (poly, parent) in polys.items():
            if parent not in ids:
                continue
            if pid in lm_skip or parent in lm_skip:
                continue
            tags = outl[parent]['tags']
            eave, rise = heights(parent, tags)
            rr = random.Random(parent * 7 + 3)
            c = HC.get(str(parent))
            roof = lin(hx(c['roof'])) if c else lin(ROOFS[rr.choice([0, 0, 0, 1, 1, 2, 3])])
            tint = lin(hx(c['facade'])) if c else lin(tuple(tints.get(parent, (0.8, 0.7, 0.55))))
            house(m, poly, tint, roof, eave, rise)
        for k, e in lm_sil['landmarks'].items():
            if e['tile'] != t['id'] or lm_place[k]['optional']:
                continue
            Pp, Cc = e['positions'], e['colors']
            for i in range(0, len(Pp), 9):
                v = i // 3
                m.tri(tuple(Pp[i:i + 3]), tuple(Pp[i + 3:i + 6]), tuple(Pp[i + 6:i + 9]), tuple(Cc[v * 3:v * 3 + 3]))
        if not REGION and station and station['tile'] == t['id']:   # the underground station where OSM has a roof
            house(m, station['poly'], lin((0.60, 0.59, 0.56)), lin((0.36, 0.35, 0.33)), 5.5, 3.0)
        g = isl.intersection(sq).difference(allp)
        for gg in (g.geoms if hasattr(g, 'geoms') else [g]):
            if gg.geom_type == 'Polygon' and gg.area > 0.2:
                m.poly(gg, -0.02, lin(GROUND), up=True)
        for a, b in plan['boundary']:
            seg = LineString([a, b]).intersection(sq)
            for s in (seg.geoms if hasattr(seg, 'geoms') else [seg]):
                if s.geom_type != 'LineString' or s.length < 0.05:
                    continue
                (x0, y0), (x1, y1) = s.coords[0], s.coords[-1]
                # walkable ring CCW (pilot frame): water on the right; face the water
                m.quad((x1, 0.0, -y1), (x0, 0.0, -y0), (x0, -1.6, -y0), (x1, -1.6, -y1), lin(QUAY))
        for tr in plan.get('trees', []):   # a region's trees (tools/slice/build_region.py): a green double cone each
            x, y = tr['p']
            if not (t['x0'] <= x < t['x1'] and t['z0'] <= -y < t['z1']):
                continue
            r, zc, z0 = tr['crown'] * 1.15, tr['h'] - tr['crown'], tr['h'] - 2 * tr['crown']
            ring = [(x + r * math.cos(2 * math.pi * k / 6), -y + r * math.sin(2 * math.pi * k / 6)) for k in range(6)]
            col = lin((0.28, 0.40, 0.17))
            for k in range(6):
                (ax_, az_), (bx_, bz_) = ring[k], ring[(k + 1) % 6]
                m.tri((ax_, zc, az_), (x, tr['h'], -y), (bx_, zc, bz_), col)
                m.tri((ax_, zc, az_), (bx_, zc, bz_), (x, z0, -y), col)
        tris += len(m.p) // 3
        nodes.append((f"sil_{t['id']}", m))
    os.makedirs(os.path.dirname(RAW), exist_ok=True)
    write_glb(RAW, nodes)
    r = subprocess.run(['npx', '-y', 'gltfpack@1.3.0', '-i', RAW, '-o', OUT, '-cc', '-ce', 'ext', '-kn', '-km', '-vp', '14', '-vc', '8'],
                       capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(r.stderr)
    print('[silhuett]', len(nodes), 'tiles,', tris, 'triangles,', os.path.getsize(RAW) // 1024, 'kB raw,', os.path.getsize(OUT) // 1024, 'kB packed')


if __name__ == '__main__':
    main()
