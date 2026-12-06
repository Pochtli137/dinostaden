"""Street names, street-sign positions and house numbers for all of Stadsholmen.

    python3 -I tools/skyltar/build_streets.py

Writes src_assets/skyltar/streets.json (gitignored source data for the sign builder) and a plan image
blender/cache/skyltar_plan.png. Frame: the city level's (x east, y up, z south, metres; origin 59.32501 N 18.07079 E).

The placement rule is the one measured in photos (docs/stan-skyltar.md):
  * a street-name sign sits on the facade along the street it names, at the corner of each block face, 0.3 m from the
    corner edge, centre 3.2 m over the street;
  * every block face carries its own sign, listing the house numbers on that face from the one nearest the sign
    ("30-26"), with the block's name ("kv. Thisbe");
  * a named passage through a house (tunnel=building_passage) gets its sign on the main street facade beside the
    opening, with an arrow;
  * a named street with no facade to carry a sign (quays, stairs along the palace) gets one sign on a post, lower edge
    2.2 m over the walkway (Stockholms stad, Teknisk handbok, DEF.12).
Sources: OSM (ODbL) for names, numbers and blocks; city.json for the walls.
"""
import json
import math
import os
import re
import sys
from collections import defaultdict

import numpy as np
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import osmdata as O  # noqa: E402

ROOT = O.ROOT
OUT = os.path.join(ROOT, 'src_assets', 'skyltar', 'streets.json')
PLAN = os.path.join(ROOT, 'blender', 'cache', 'skyltar_plan.png')

# measured (docs/stan-skyltar.md): plate 0.22 m high, 0.60 m wide for "Västerlånggatan"; centre 2.5 to 3.7 m, median 3.2
SIGN_H = 0.22
SIGN_Y = 3.2
CORNER_GAP = 0.30          # plate edge to the corner edge
POST_BOTTOM = 2.2          # lower edge over a walkway on a post (TH DEF.12, table TAB_M029)
NUM_SNAP = 4.0
# blue enamel plates seen in photos: (street, OSM block name, text as on the plate)
ENAMEL = [('Svartmangatan', 'Cassiopeia', ['Kv. Cassiopea', 'SVARTMANGATAN'])]             # an entrance node belongs to a wall within this distance


def plate_width(name, lower=''):
    """Plate width from the text: fitted to Västerlånggatan 0.60 m (15 characters), Köpmantorget about 0.48 m and
    Lilla Allmänna Gränd about 0.77 m (aspect ratios in the Commons photos at 0.22 m height)."""
    w_name = 0.10 + 0.034 * len(name)
    w_low = 0.12 + 0.030 * len(lower)
    return round(min(max(w_name, w_low, 0.40), 1.10), 3)


def tile_of(x, z):
    return f't{math.floor(x / 64)}_{math.floor(z / 64)}'


def num_key(s):
    m = re.match(r'(\d+)\s*([A-Za-z]?)', s)
    return (int(m.group(1)), m.group(2).upper()) if m else (10 ** 6, s)


def num_tokens(s):
    """An OSM housenumber as single numbers: '10-12' -> ['10', '12'], '21A-B' -> ['21A', '21B'], '3' -> ['3']."""
    out, base = [], None
    for p in re.split(r'\s*[-–,;]\s*', str(s).strip()):
        m = re.match(r'(\d+)\s*([A-Za-z]?)$', p)
        if m:
            base = m.group(1)
            out.append(m.group(1) + m.group(2).upper())
        elif re.match(r'^[A-Za-z]$', p) and base:
            out.append(base + p.upper())
    return out or [str(s)]


def span(seq):
    """The plate's number line: lowest and highest number on the face, in the order they run from the plate
    (the sign judge saw '10-12-4' and '21A-B-21C' where OSM's own spans were joined end to end)."""
    toks = [t for n in seq for t in num_tokens(n)]
    if not toks:
        return ''
    lo, hi = min(toks, key=num_key), max(toks, key=num_key)
    if lo == hi:
        return lo
    return f'{lo}-{hi}' if num_key(toks[0]) <= num_key(toks[-1]) else f'{hi}-{lo}'


def main():
    D = O.load()
    city = D['city']
    S = O.streets(D)
    X = O.crossings(D, S)
    walk = D['walk']
    nstreet = city['wall_groups']['street']
    walls = city['walls'][:nstreet]
    wall_house = city['wall_house']

    # ---- street geometry per name (ways as lines; areas as their outline)
    geom = {}
    for name, s in S.items():
        ls = [LineString(w['pts']) for w in s['ways']]
        geom[name] = unary_union(ls)
    # bridges are signed on the bridge, not on a facade; Munkbron is a street on the island despite the name
    for nm in [n for n in geom if (S[n]['kind'] == 'bro' and n != 'Munkbron') or n == 'Norrbro']:
        geom.pop(nm)
    names = sorted(geom)
    gtree = STRtree([geom[n] for n in names])

    # ---- walls: direction, outward normal (towards the walkable side), block, street
    holes = D['blocks']
    htree = STRtree([h.exterior for h in holes])
    block_names, labels = O.blocks_named(D)
    W = []
    for i, (x0, z0, x1, z1) in enumerate(walls):
        a, b = np.array([x0, z0]), np.array([x1, z1])
        L = float(np.linalg.norm(b - a))
        if L < 0.3:
            W.append(None)
            continue
        t = (b - a) / L
        n = np.array([-t[1], t[0]])
        m = (a + b) / 2
        if not walk.buffer(-0.01).contains(Point(m + 0.25 * n)) and walk.buffer(-0.01).contains(Point(m - 0.25 * n)):
            n = -n
        elif not walk.contains(Point(m + 0.25 * n)) and not walk.contains(Point(m - 0.25 * n)):
            n = n  # thin gap, keep
        hi = int(htree.nearest(Point(m)))
        # street: nearest named geometry in front of the wall, roughly parallel (areas: any orientation)
        probe = Point(m + 1.0 * n)
        best, bd = None, 1e9
        for gi in gtree.query(probe.buffer(14.0)):
            nm = names[gi]
            g = geom[nm]
            d = g.distance(probe)
            if d > 12.0:
                continue
            # local direction of the street at its nearest point
            p = g.interpolate(g.project(probe)) if g.geom_type == 'LineString' else None
            par = 1.0
            if g.geom_type in ('LineString', 'MultiLineString'):
                segs = [g] if g.geom_type == 'LineString' else list(g.geoms)
                sg = min(segs, key=lambda q: q.distance(probe))
                s0 = sg.project(probe)
                q0, q1 = sg.interpolate(max(0, s0 - 1.0)), sg.interpolate(min(sg.length, s0 + 1.0))
                v = np.array([q1.x - q0.x, q1.y - q0.y])
                if np.linalg.norm(v) > 1e-6:
                    par = abs(float(np.dot(v / np.linalg.norm(v), t)))
            area = S[nm]['ways'][0]['tags'].get('area') == 'yes'
            if not area and par < 0.75:
                continue
            score = d + (0 if area else 3.0 * (1 - par)) + (2.0 if area else 0.0)
            if score < bd:
                best, bd = nm, score
        W.append(dict(i=i, a=a, b=b, L=L, t=t, n=n, m=m, hole=hi, street=best, house=wall_house[i]))

    # ---- entrances with house numbers, snapped to the nearest wall of their street
    ents = O.entrances(D)
    wtree = STRtree([LineString([w['a'], w['b']]) if w else Point(1e9, 1e9) for w in W])
    numbers = []
    for e in ents:
        p = Point(e['pos'])
        cands = [int(k) for k in wtree.query(p.buffer(NUM_SNAP))]
        cands = [k for k in cands if W[k]]
        if not cands:
            continue
        same = [k for k in cands if W[k]['street'] == e['street']]
        pool = same or cands
        k = min(pool, key=lambda k: LineString([W[k]['a'], W[k]['b']]).distance(p))
        w = W[k]
        s = float(np.clip(np.dot(np.array(e['pos']) - w['a'], w['t']), 0.15, w['L'] - 0.15))
        foot = w['a'] + s * w['t']
        numbers.append(dict(node=e['node'], number=e['number'], street=e['street'], wall=k, house=w['house'],
                            along=round(s, 3), snap_m=round(float(p.distance(Point(foot))), 2),
                            wall_street=w['street'], pos=[round(float(foot[0]), 3), 0.0, round(float(foot[1]), 3)],
                            normal=[round(float(w['n'][0]), 4), 0.0, round(float(w['n'][1]), 4)],
                            tile=tile_of(*foot)))

    # ---- block faces: consecutive walls of one block along one street
    by_hole = defaultdict(list)
    for w in W:
        if w and w['street']:
            ring = holes[w['hole']].exterior
            w['ring_s'] = ring.project(Point(w['m']))
            by_hole[w['hole']].append(w)
    faces = []
    for hi, ws in by_hole.items():
        ws.sort(key=lambda w: w['ring_s'])
        ring_len = holes[hi].exterior.length
        groups = []
        for w in ws:
            if groups and groups[-1][-1]['street'] == w['street'] and \
                    min(np.linalg.norm(groups[-1][-1]['b'] - w['a']), np.linalg.norm(groups[-1][-1]['a'] - w['b']),
                        np.linalg.norm(groups[-1][-1]['b'] - w['b']), np.linalg.norm(groups[-1][-1]['a'] - w['a'])) < 3.0:
                groups[-1].append(w)
            else:
                groups.append([w])
        # the ring wraps: join last and first
        if len(groups) > 1 and groups[0][0]['street'] == groups[-1][-1]['street'] and \
                abs(groups[-1][-1]['ring_s'] - ring_len - groups[0][0]['ring_s']) < 6:
            groups[0] = groups[-1] + groups[0]
            groups.pop()
        for g in groups:
            length = sum(w['L'] for w in g)
            if length < 2.0:
                continue
            faces.append(dict(hole=hi, street=g[0]['street'], walls=g, length=length))

    # ---- crossings per street name
    cross_of = defaultdict(list)
    for c in X:
        for nm in c['names']:
            cross_of[nm].append(c)
    passage_ways = {nm for nm, s in S.items() if any(w['tags'].get('tunnel') in ('building_passage', 'yes') for w in s['ways'])}

    signs = []

    def add_sign(kind, street, w, s_along, end_dir, face=None, crossing=None, lower='', kv=None, arrow=None):
        pos2 = w['a'] + s_along * w['t']
        width = plate_width(street, lower + (' kv. ' + kv if kv else ''))
        signs.append(dict(type=kind, street=street, kind=S[street]['kind'] if street in S else None,
                          pos=[round(float(pos2[0]), 3), SIGN_Y, round(float(pos2[1]), 3)],
                          normal=[round(float(w['n'][0]), 4), 0.0, round(float(w['n'][1]), 4)],
                          tangent=[round(float(w['t'][0] * end_dir), 4), 0.0, round(float(w['t'][1] * end_dir), 4)],
                          size=[width, SIGN_H], wall=w['i'], house=w['house'], tile=tile_of(*pos2),
                          numbers=lower or None, kvarter=kv, arrow=arrow,
                          crossing=crossing and dict(node=crossing['node'], names=crossing['names'],
                                                     dist=round(float(np.linalg.norm(np.array(crossing['pos']) - pos2)), 2)),
                          face_len=round(face['length'], 1) if face else None))

    # number lookup per face
    nums_by_wall = defaultdict(list)
    for nb in numbers:
        nums_by_wall[nb['wall']].append(nb)

    for f in faces:
        nm = f['street']
        ws = f['walls']
        kv = block_names[f['hole']] if isinstance(block_names[f['hole']], str) else None
        # the two ends of the face: the first wall's start and the last wall's end (ring order)
        ends = []
        for w, which in ((ws[0], 'a'), (ws[-1], 'b')):
            p = w[which]
            # a corner: a crossing of this street within 14 m of the end, or the block turning onto another street
            near = [c for c in cross_of[nm] if math.dist(c['pos'], p) < 14.0]
            ends.append((w, which, p, min(near, key=lambda c: math.dist(c['pos'], p)) if near else None))
        # face numbers in order along the face
        fn = []
        acc = 0.0
        for w in ws:
            for nb in nums_by_wall[w['i']]:
                if nb['street'] == nm:
                    fn.append((acc + nb['along'], nb['number']))
            acc += w['L']
        fn.sort()
        for w, which, p, cr in ends:
            if cr is None and f['length'] < 25:
                continue
            if f['length'] < 3.0:
                continue
            seq = [n for _, n in (fn if which == 'a' else fn[::-1])]
            lower = span(seq)
            width = plate_width(nm, lower)
            if which == 'a':
                s_along, end_dir = CORNER_GAP + width / 2, 1
            else:
                s_along, end_dir = w['L'] - CORNER_GAP - width / 2, -1
            if not (0 < s_along < w['L']):
                s_along = w['L'] / 2
            add_sign('gatunamn', nm, w, s_along, end_dir, face=f, crossing=cr, lower=lower, kv=kv)

    # ---- passages: sign on the main street facade beside the opening
    for nm in sorted(passage_ways):
        for c in cross_of[nm]:
            others = [o for o in c['names'] if o != nm]
            if not others:
                continue
            P = np.array(c['pos'])
            cands = [w for w in W if w and w['street'] in others and LineString([w['a'], w['b']]).distance(Point(P)) < 4.0]
            if not cands:
                continue
            w = min(cands, key=lambda w: LineString([w['a'], w['b']]).distance(Point(P)))
            s = float(np.dot(P - w['a'], w['t']))
            # beside the opening, on whichever side has room
            width = plate_width(nm)
            side = 1 if s + 1.2 + width / 2 < w['L'] else -1
            s_along = float(np.clip(s + side * (1.2 + width / 2), width / 2, w['L'] - width / 2))
            add_sign('passage', nm, w, s_along, side, crossing=c, arrow='left' if side > 0 else 'right')

    # ---- streets with no sign so far: one on a post at their middle, beside the walkway
    signed = {s['street'] for s in signs}
    for nm in names:
        if nm in signed:
            continue
        g = geom[nm]
        on = g.intersection(walk)
        if on.is_empty:
            continue
        p = on.interpolate(0.5, normalized=True) if on.geom_type == 'LineString' else \
            max(on.geoms, key=lambda q: q.length).interpolate(0.5, normalized=True)
        pp = p
        signs.append(dict(type='stolpe', street=nm, kind=S[nm]['kind'],
                          pos=[round(pp.x, 3), POST_BOTTOM + SIGN_H / 2, round(pp.y, 3)], normal=None, tangent=None,
                          size=[plate_width(nm), SIGN_H], wall=None, house=None, tile=tile_of(pp.x, pp.y),
                          numbers=None, kvarter=None, arrow=None, crossing=None, face_len=None))

    # the same passage sign found from two crossings (Gåsgränd at Gåstorget)
    seen, uniq = set(), []
    for s in signs:
        key = (s['type'], s['street'], s['wall'], round(s['pos'][0]), round(s['pos'][2]))
        if key not in seen:
            seen.add(key)
            uniq.append(s)
    signs[:] = uniq
    # pre-1940s blue enamel plates still on the wall, above the modern one (one photo each, docs/stan-skyltar.md)
    for s in [s for s in signs if s['type'] == 'gatunamn']:
        for street, kv, text in ENAMEL:
            if s['street'] == street and s['kvarter'] == kv:
                e = dict(s)
                e.update(type='emalj', pos=[s['pos'][0], round(s['pos'][1] + 0.42, 3), s['pos'][2]],
                         size=[plate_width(street) + 0.06, 0.30], numbers=None, enamel_text=text)
                signs.append(e)
    for k, s in enumerate(signs):
        s['id'] = f's{k:04d}'

    # ---- street list
    streets = []
    for nm in names:
        s = S[nm]
        nb = sorted({n['number'] for n in numbers if n['street'] == nm}, key=num_key)
        streets.append(dict(name=nm, kind=s['kind'], highway=sorted(h for h in s['highway'] if h),
                            osm_ways=sorted(w['id'] for w in s['ways']), alt_names=s['alt'] or None,
                            alt_signed=False, length_m=round(s['length'], 1),
                            passage=nm in passage_ways, signs=sum(1 for g in signs if g['street'] == nm),
                            house_numbers=nb))

    out = dict(
        note='Street signs for Stadsholmen. Frame as city.json: x east, y up, z south, metres. pos is the centre of the '
             'plate on the wall surface (offset it 0.02 m along normal); tangent points from the corner into the face. '
             'See docs/stan-skyltar.md.',
        source='OpenStreetMap (ODbL), © OpenStreetMap contributors; web/public/assets/city/city.json; '
               'tools/skyltar/build_streets.py',
        style=dict(plate=[None, SIGN_H], centre_y=SIGN_Y, corner_gap=CORNER_GAP, post_bottom=POST_BOTTOM),
        streets=streets, signs=signs, house_numbers=numbers,
        blocks=[dict(hole=i, kvarter=b) for i, b in enumerate(block_names)],
        counts=dict(streets=len(streets), signs=len(signs),
                    by_type={t: sum(1 for s in signs if s['type'] == t) for t in ('gatunamn', 'passage', 'stolpe', 'emalj')},
                    house_numbers=len(numbers), faces=len(faces), crossings=len(X),
                    signs_with_numbers=sum(1 for s in signs if s['numbers']),
                    signs_with_kvarter=sum(1 for s in signs if s['kvarter'])))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, 'w'), ensure_ascii=False, indent=1)
    print(json.dumps(out['counts'], ensure_ascii=False))
    plot(D, W, signs, numbers)


def plot(D, W, signs, numbers):
    from PIL import Image, ImageDraw
    b = D['island'].bounds
    sc = 2.0
    img = Image.new('RGB', (int((b[2] - b[0]) * sc) + 20, int((b[3] - b[1]) * sc) + 20), (250, 250, 245))
    d = ImageDraw.Draw(img)
    P = lambda x, z: (10 + (x - b[0]) * sc, 10 + (z - b[1]) * sc)  # noqa: E731
    for h in D['blocks']:
        d.polygon([P(*q) for q in h.exterior.coords], fill=(215, 205, 190))
    for w in W:
        if w:
            d.line([P(*w['a']), P(*w['b'])], fill=(120, 110, 100) if w['street'] else (220, 80, 80), width=1)
    for nb in numbers:
        x, _, z = nb['pos']
        d.ellipse([P(x, z)[0] - 1, P(x, z)[1] - 1, P(x, z)[0] + 1, P(x, z)[1] + 1], fill=(60, 120, 220))
    col = dict(gatunamn=(0, 0, 0), passage=(200, 0, 160), stolpe=(0, 150, 0), emalj=(0, 60, 200))
    for s in signs:
        x, _, z = s['pos']
        q = P(x, z)
        d.rectangle([q[0] - 2, q[1] - 2, q[0] + 2, q[1] + 2], fill=col[s['type']])
    os.makedirs(os.path.dirname(PLAN), exist_ok=True)
    img.save(PLAN)


if __name__ == '__main__':
    main()
