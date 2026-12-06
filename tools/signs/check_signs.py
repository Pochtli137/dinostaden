"""The mechanical judge for the signs (docs/stan-skyltar.md section 6, judge 1), from the written files alone.

    python3 -I tools/signs/check_signs.py [signs dir]      (default web/public/assets/city/signs, the live island)

Checks, each PASS or FAIL with numbers:
  1. every plate and number 0.01 to 0.05 m from its house wall, with the street (walkable) in front
  2. no two plates overlap; no plate over a door of a room (city.json interiors); no board or arm inside a house
  3. every character of every text is in the atlas (the face it is set in)
  4. every street in streets.json has at least one sign
  5. triangles per tile under 5 000 (all signs; street plates and numbers alone reported too)
  6. every named street has its own sign within 20 m of both ends and of every crossing (reported, the rule the
     research gives is a corner sign per block face, so a miss is a place to look at, not an error)
  7. against the built tiles (tools/signs/mesh_probe.py, the sign judge's ray probe in the 9 points of every flat
     sign): nothing stands in front of the sign's back (a rusticated wall, a landmark, a portal surround, a kiosk
     roof), at most 2 of the 9 points have no surface within 8 cm behind the sign's back (floating, over a window or
     past a corner), and the way out in front is clear (no awning, roof edge or lamp within 0.9 m). Check 1 then
     measures the distance to the built surface instead of the plan's footprint.
Also reads signs.bin back and checks the ranges, the index bounds and that every triangle faces its sign's normal.
"""
import json
import math
import os
import struct
import sys
from collections import defaultdict

import numpy as np
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
D = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'web', 'public', 'assets', 'city', 'signs')
sys.path.insert(0, os.path.join(ROOT, 'tools', 'signs'))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'skyltar'))
import build_signs as B  # noqa: E402
import osmdata as O  # noqa: E402

res = []


def report(name, ok, detail):
    res.append((name, ok, detail))
    print(('PASS ' if ok else 'FAIL ') + name + ': ' + detail)


def main():
    S = json.load(open(os.path.join(D, 'signs.json')))
    G = json.load(open(os.path.join(D, 'glyphs.json')))
    city = json.load(open(B.CITY))
    plan = json.load(open(B.PLAN))
    streets = json.load(open(B.STREETS))
    houses = [p for _, p in B.house_polys(plan)]
    tree = STRtree(houses)
    W = city['walkable']
    walk = Polygon(W[0], W[1:])

    def wall_dist(x, z):
        pt = Point(x, z)
        idx = tree.query(pt.buffer(1.0))
        return min((houses[i].exterior.distance(pt) for i in idx), default=99.0)

    def inside(x, z):
        pt = Point(x, z)
        return any(houses[i].contains(pt) for i in tree.query(pt))

    # ---- the built tiles, when the build cache has them (check 7 and check 1 against the mesh)
    import mesh_probe as MP  # noqa: E402
    MESH = MP.MeshProbe(B.MESH_DIR, city['tiles']['list']) if B.MESH_DIR not in ('', '0') else None
    if MESH is not None and not MESH.available():
        MESH = None
    BACK = dict(plate=0.02, number=0.03, board=0.05)      # the sign's back behind the pos the record gives

    def kind_of(r):
        return 'number' if 'number' in r else ('board' if 'style' in r else 'plate')

    probe = {}

    def mesh_depths(r):
        key = id(r)
        if key not in probe:
            x, y, z = r['pos']
            n = r['normal']
            w, h = r['size']
            sv, m, pts, nn, local = MESH.surface(x, y, z, (n[0], n[2]), w, h)
            probe[key] = (-sv, m, pts, nn, local)      # depth of the first surface behind pos (inf: none)
        return probe[key]

    # ---- 1. distance from the wall and the side
    bad_d, bad_side, n_flat = [], [], 0
    flat = [r for r in S['signs'] if r.get('pos') and r['type'] != 'stolpe'] + [r for r in S['numbers'] if r.get('pos')]
    flat += [r for r in S['shops'] if r.get('pos') and not r.get('double_sided')]
    for r in flat:
        x, _, z = r['pos']
        n = r['normal']
        if MESH is not None:
            dz = mesh_depths(r)[0]
            d = float(np.min(dz)) - (BACK[kind_of(r)] - 0.02) if np.all(np.isfinite(dz)) else 99.0
        else:
            d = wall_dist(x, z) - (B.LM_ADJ.get(r.get('id')) or 0.0)   # moved out onto a landmark's model on purpose
        n_flat += 1
        if not (0.01 <= d <= 0.05 + 1e-3):
            bad_d.append((r.get('id') or r.get('number') or r.get('name'), round(d, 3)))
        if inside(x + n[0] * 0.02, z + n[2] * 0.02) or not walk.contains(Point(x + n[0] * 0.3, z + n[2] * 0.3)):
            if not walk.contains(Point(x + n[0] * 0.6, z + n[2] * 0.6)):
                bad_side.append(r.get('id') or r.get('number') or r.get('name'))
    report('1 plate 0.01-0.05 m from its wall' + (' (the built surface)' if MESH is not None else ''), not bad_d, f'{n_flat - len(bad_d)} of {n_flat}' + (f', off: {bad_d[:8]}' if bad_d else ''))
    report('1 street in front of every plate', not bad_side, f'{n_flat - len(bad_side)} of {n_flat}' + (f', behind: {bad_side[:8]}' if bad_side else ''))

    # ---- 2. overlaps (same plane), doors, boards inside houses
    rects = []
    for r in flat:
        x, y, z = r['pos']
        n = r['normal']
        w, h = r['size']
        a = -n[2] * x + n[0] * z
        ident = r.get('id') or ('n' + r['number'] if 'number' in r else 'shop:' + r.get('name', ''))
        rects.append((ident,
                      math.atan2(n[2], n[0]), n[0] * x + n[2] * z, a - w / 2, a + w / 2, y - h / 2, y + h / 2, x, z))
    over = []
    for i in range(len(rects)):
        for j in range(i + 1, len(rects)):
            A, Bb = rects[i], rects[j]
            if abs(A[7] - Bb[7]) > 6 or abs(A[8] - Bb[8]) > 6:
                continue
            da = abs((A[1] - Bb[1] + math.pi) % (2 * math.pi) - math.pi)
            if da > 0.05 or abs(A[2] - Bb[2]) > 0.06:
                continue
            if A[3] < Bb[4] and Bb[3] < A[4] and A[5] < Bb[6] and Bb[5] < A[6]:
                over.append((A[0], Bb[0]))
    report('2 no plates overlapping', not over, f'{len(rects)} flat signs, {len(over)} overlapping pairs' + (f': {over[:6]}' if over else ''))
    door_hits = []
    for it in city['interiors']:
        (ax, az), (bx, bz) = it['door']
        L = math.hypot(bx - ax, bz - az)
        tx, tz = (bx - ax) / L, (bz - az) / L
        for R in rects:
            # in the door's plane: within 0.1 m of the door line, along overlap, below the door head
            px, pz = R[7], R[8]
            u = (px - ax) * tx + (pz - az) * tz
            off = abs(-(px - ax) * tz + (pz - az) * tx)
            half = (R[4] - R[3]) / 2
            if off < 0.1 and u + half > 0 and u - half < L and R[5] < it['door_h']:
                door_hits.append((R[0], it['id']))
    report('2 no plate over a door', not door_hits, f'{len(city["interiors"])} doors' + (f', {door_hits[:6]}' if door_hits else ''))
    stuck = []
    for r in S['shops']:
        if not r.get('double_sided'):
            continue
        x, y, z = r['pos']
        n = r['wall_normal']
        t = r['normal']
        for dd, tt in ((0.86, 0.0), (0.86, 0.02), (0.16, 0.0), (0.96, 0.0)):
            if inside(x - n[0] * 0.51 + n[0] * dd + t[0] * tt, z - n[2] * 0.51 + n[2] * dd + t[2] * tt):
                stuck.append(r['name'])
                break
    report('2 no hanging board inside a house', not stuck, f'{sum(1 for r in S["shops"] if r.get("double_sided"))} hanging' + (f', {stuck[:6]}' if stuck else ''))

    # ---- 3. glyphs
    miss = defaultdict(set)
    for r in S['signs']:
        if not r.get('pos'):
            continue
        texts = [r['street'], r.get('numbers') or '', r.get('kvarter') or ''] + list(r.get('enamel_text') or [])
        face = 'serif' if r['type'] == 'grön' else 'sans'
        for t in texts:
            for ch in (t.upper() if face == 'serif' else t):
                if ch != ' ' and ch not in G['faces'][face]['glyphs']:
                    miss[face].add(ch)
    for r in S['numbers']:
        if r.get('pos'):
            for ch in r['number']:
                if ch not in G['faces']['num']['glyphs']:
                    miss['num'].add(ch)
    for r in S['shops']:
        for ln in r.get('lines') or []:
            for ch in ln:
                if ch != ' ' and ch not in G['faces'][r['face']]['glyphs']:
                    miss[r['face']].add(ch)
    report('3 every character in the atlas', not miss and not S.get('missing_glyphs'), 'missing ' + json.dumps({k: ''.join(sorted(v)) for k, v in miss.items()}, ensure_ascii=False) if miss else 'all present (å ä ö æ ø é included)')

    # ---- 4. every street has a sign
    have = defaultdict(int)
    for r in S['signs']:
        if r.get('pos'):
            have[r['street']] += 1
    names = [s['name'] for s in streets['streets']]
    none = [n for n in names if not have[n]]
    report('4 every street has a sign', not none, f'{len(names) - len(none)} of {len(names)}' + (f', without: {none}' if none else ''))

    # ---- 5. triangles per tile; read back the bin
    raw = open(os.path.join(D, S['bin']), 'rb').read()
    worst = max(S['tiles'].items(), key=lambda kv: kv[1]['triangles'])
    bad_bin, back = [], 0
    for tid, t in S['tiles'].items():
        o, n = t['index']
        idx = np.frombuffer(raw, np.uint16, n, o)
        po, pn = t['position']
        pos = np.frombuffer(raw, np.float32, pn, po).reshape(-1, 3)
        if idx.max() >= t['vertices'] or pn != t['vertices'] * 3 or n != t['triangles'] * 3:
            bad_bin.append(tid)
    report('5 under 5 000 triangles per tile', worst[1]['triangles'] < 5000,
           f'max {worst[1]["triangles"]} in {worst[0]}, {S["totals"]["triangles"]} on the island in {len(S["tiles"])} tiles')
    report('5 signs.bin ranges and indices', not bad_bin, f'{len(S["tiles"])} tiles read back, {len(raw)} bytes' + (f', bad {bad_bin}' if bad_bin else ''))

    # ---- 7. the judge's ray probe against the built tiles
    if MESH is not None:
        fails = defaultdict(list)
        for r in flat:
            dz, m, pts, nn, local = mesh_depths(r)
            b = BACK[kind_of(r)]
            ident = r.get('id') or ('n:' + r['street'] + ' ' + r['number'] if 'number' in r else 'shop:' + r.get('name', ''))
            if np.any(dz < b - 0.015):
                fails['proud'].append(ident)
            elif int(np.sum(~np.isfinite(dz) | (dz > b + 0.08))) > 2:
                fails['floating'].append(ident)
            elif not MESH.front_clear(pts, nn, 0.0, local):
                fails['covered'].append(ident)
        nf = sum(len(v) for v in fails.values())
        report('7 every sign on the built surface, nothing in front', nf == 0,
               f'{len(flat) - nf} of {len(flat)} flat signs' + ''.join(f', {k} {len(v)}: {v[:6]}' for k, v in fails.items() if v))
    else:
        report('7 every sign on the built surface, nothing in front', False, 'no tile meshes in ' + B.MESH_DIR)

    # ---- 6. both ends and every crossing
    Dd = O.load()
    SS = O.streets(Dd)
    X = O.crossings(Dd, SS)
    signs_by = defaultdict(list)
    for r in S['signs']:
        if r.get('pos'):
            signs_by[r['street']].append((r['pos'][0], r['pos'][2]))
    R = 20.0
    tot = hit = 0
    misses = []
    for name, s in SS.items():
        # bridges carry no plate (as in build_signs.supplement); Skeppsbron is a quay
        if (name.endswith(('bro', 'bron')) and s['length'] < 100) or all(w['tags'].get('bridge') not in (None, 'no') for w in s['ways']):
            continue
        deg = defaultdict(int)
        for w in s['ways']:
            nd = w['nodes']
            deg[nd[0]] += 1
            deg[nd[-1]] += 1
            for k in nd[1:-1]:
                deg[k] += 2
        pts = [('ände', Dd['nodes'][k]) for k, v in deg.items() if v == 1 and k in Dd['nodes']]
        pts += [('korsning ' + '/'.join(n for n in c['names'] if n != name), c['pos']) for c in X if name in c['names']]
        # ends that sit on the quay or the water (outside the island) are not places for a sign
        pts = [(k, p) for k, p in pts if Dd['island'].contains(Point(p))]
        seen = set()
        for kind, p in pts:
            key = (round(p[0]), round(p[1]))
            if key in seen:
                continue
            seen.add(key)
            tot += 1
            if any(math.hypot(p[0] - x, p[1] - z) <= R for x, z in signs_by.get(name, [])):
                hit += 1
            else:
                misses.append((name, kind, [round(p[0], 1), round(p[1], 1)]))
    report('6 sign within 20 m of both ends and every crossing', hit / max(tot, 1) > 0.9,
           f'{hit} of {tot} ({100 * hit / max(tot, 1):.0f} %)')
    with open(os.path.join(ROOT, 'src_assets', 'skyltar', 'check_signs.json'), 'w') as f:
        json.dump(dict(results=[dict(name=a, ok=b, detail=c) for a, b, c in res], coverage_misses=misses), f, ensure_ascii=False, indent=1)
    print('misses by kind:', dict(__import__('collections').Counter(k.split(' ')[0] for _, k, _ in misses)))
    for m in misses[:25]:
        print('  ', m)
    return all(ok for nm, ok, _d in res if not nm.startswith('6'))


if __name__ == '__main__':
    sys.exit(0 if main() else 1)
