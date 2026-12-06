"""houses.json: one record per OSM building of the city level, each field with its source.

    python3 -I tools/utseende/houses.py

Sources per field: `osm` (a tag on the building, or a node inside or on it), `foto` (measured in the rectified
Mapillary facades, tools/utseende/rectify.py, with its quality), `mapillary-detektion` (Mapillary's own object
detections, map feature points), `grannar` (median of the neighbours within 40 m that have the field from osm or foto),
`regel` (the style rule in docs/stan-utseende.md, no data for this house).

Colour: the photo colour is used as seen (white balanced on the pavement). A Lab calibration to OSM building:colour was
fitted on half of the houses that have both and judged on the other half (printed, 200 random halves); it did not beat
the raw colour, so it is reported but not applied. Inputs: city_plan.json, city.json,
osm_gamla_stan_raw.osm, coverage.json, measure.json, pick.json, features/points.json.
"""
import json
import math
import os
import sys
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict

import cv2
import numpy as np
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402

POI_KEYS = ('shop', 'amenity', 'tourism', 'office', 'craft')
POI_SKIP = {'bench', 'waste_basket', 'bicycle_parking', 'vending_machine', 'post_box', 'recycling', 'charging_station',
            'compressed_air', 'parking_space', 'drinking_water', 'grit_bin', 'waste_disposal', 'parking', 'taxi',
            'ferry_terminal', 'parking_entrance', 'toilets', 'information', 'artwork', 'viewpoint', 'atm'}
NAMED_COLOURS = {'black': '#1a1a1a', 'darkgray': '#555555', 'gray': '#808080', 'grey': '#808080', 'green': '#4d7f5a',
                 'mediumaquamarine': '#66cdaa', 'aquamarine': '#7fffd4', 'firebrick': '#b22222', 'red': '#9b2d20',
                 'brown': '#6b3a22', 'darkred': '#6e1c14', 'white': '#f2f2f2'}
# facade colour names as mappers write them, read as Gamla stan plaster tones (my interpretation, not measured)
FACADE_NAMES = {'yellow': '#E3C27A', 'brown': '#8A5A3C', 'sienna': '#A65E3A', 'peachpuff': '#F2CDA8', 'white': '#F2EFE6',
                'tan': '#D2B48C', 'beige': '#E8DCC0', 'orange': '#D98A3D', 'red': '#9B3A2A', 'pink': '#E6B7A9',
                'green': '#9DB59A', 'grey': '#9A9A96', 'gray': '#9A9A96', 'cream': '#F1E6C8', 'ochre': '#CC9B4E'}


def hexrgb(h):
    h = NAMED_COLOURS.get(str(h).lower(), h)
    if isinstance(h, str) and h.startswith('#') and len(h) == 7:
        try:
            return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        except ValueError:
            return None
    return None


def rgb2lab(rgb):
    return cv2.cvtColor(np.array(rgb, np.float32).reshape(1, 1, 3), cv2.COLOR_RGB2LAB).ravel()


def lab2rgb(lab):
    return np.clip(cv2.cvtColor(np.array(lab, np.float32).reshape(1, 1, 3), cv2.COLOR_LAB2RGB).ravel(), 0, 1)


def tohex(rgb):
    return '#' + ''.join(f'{int(round(v * 255)):02X}' for v in rgb)


def osm_nodes():
    t = ET.parse(os.path.join(C.ROOT, 'src_assets/gamla-stan/osm_gamla_stan_raw.osm')).getroot()
    nodes = []
    for n in t.iter('node'):
        tg = {x.get('k'): x.get('v') for x in n.findall('tag')}
        if tg:
            x, y = C.ll2xy(float(n.get('lat')), float(n.get('lon')))
            nodes.append(dict(id=int(n.get('id')), x=x, y=y, tags=tg))
    return nodes


def fit_colour(pairs, rng):
    """pairs: (photo Lab, osm Lab), CIE units. Model: L' = L as seen (a regression on L pulled every dark facade, like
    Schantzska huset's red, towards the pale median: the seen L already beats the mean in 72 % of random halves);
    (a*, b*)' = k (a*, b*) + (oa, ob), least squares."""
    P = np.array([p for p, _ in pairs])
    O = np.array([o for _, o in pairs])
    aL, bL = 1.0, 0.0
    X = np.concatenate([P[:, 1], P[:, 2]])
    Y = np.concatenate([O[:, 1], O[:, 2]])
    k = float((X * Y).sum() / (X * X).sum())
    oa = float(np.median(O[:, 1] - k * P[:, 1]))
    ob = float(np.median(O[:, 2] - k * P[:, 2]))
    return dict(aL=float(aL), bL=float(bL), k=k, oa=oa, ob=ob)


def apply_fit(F, lab):
    return np.array([np.clip(F['aL'] * lab[0] + F['bL'], 0, 100), F['k'] * lab[1] + F['oa'],
                     F['k'] * lab[2] + F['ob']], np.float32)


def dE(a, b):
    """CIE76 in CIE Lab (OpenCV float conversion: L 0..100, a and b signed)."""
    return float(np.linalg.norm(np.asarray(a, float) - np.asarray(b, float)))


def good_measure(r):
    q = r.get('quality', {})
    return bool(r.get('plaster')) and q.get('band_valid', 0) > 0.1 and q.get('sky', 1) < 0.1 and \
        q.get('view_disagree', 0) < 0.18


def main():
    plan = C.plan()
    city = json.load(open(C.CITY))
    cov = json.load(open(os.path.join(C.SRC, 'coverage.json')))
    meas = {r['wall']: r for r in json.load(open(os.path.join(C.SRC, 'measure.json')))}
    pick = json.load(open(os.path.join(C.SRC, 'pick.json')))
    feats = json.load(open(os.path.join(C.SRC, 'features', 'points.json')))
    nodes = osm_nodes()
    outlines = {o['id']: o for o in plan['outlines']}
    polys = {o['id']: Polygon(o['poly']).buffer(0) for o in plan['outlines']}
    ids = list(polys)
    tree = STRtree([polys[i] for i in ids])
    walls = cov['walls']
    walls_of = defaultdict(list)
    for w in walls:
        walls_of[w['house']].append(w)
    wall_lines = [LineString([w['a'], w['b']]) for w in walls]
    wall_tree = STRtree(wall_lines)
    tile_of = {}
    for t in plan['tiles']:
        for b in t['buildings']:
            tile_of[b] = t['id']
    # building parts: max height inside each outline
    parts = [(Polygon(p['poly']).buffer(0), p['tags']) for p in plan['parts'] if len(p['poly']) >= 3]
    parts_tree = STRtree([p for p, _ in parts])

    def near_wall(x, y, maxd):
        k = wall_tree.query(Point(x, y).buffer(maxd))
        if not len(k):
            return None, None
        j = min(k, key=lambda j: wall_lines[j].distance(Point(x, y)))
        dd = wall_lines[j].distance(Point(x, y))
        return (int(j), dd) if dd <= maxd else (None, None)

    def house_at(x, y, maxd=1.0):
        P = Point(x, y)
        for j in tree.query(P.buffer(maxd)):
            if polys[ids[j]].distance(P) <= maxd:
                return ids[j]
        return None

    rec = {i: dict(id=i, osm=('way/%d' % i) if i > 0 else 'relation/%d' % (-i // 16), shops=[], entrances=[],
                   addresses=[], lamps=[], detections=Counter()) for i in ids}
    # OSM nodes: entrances (with addresses), POIs, street lamps, addresses
    for n in nodes:
        tg = n['tags']
        if 'entrance' in tg:
            h = house_at(n['x'], n['y'], 0.6)
            if h is not None:
                wj, dd = near_wall(n['x'], n['y'], 1.5)
                addr = ' '.join(v for v in (tg.get('addr:street'), tg.get('addr:housenumber')) if v)
                rec[h]['entrances'].append(dict(osm_node=n['id'], xy=[round(n['x'], 2), round(n['y'], 2)], wall=wj,
                                                kind=tg.get('entrance'), addr=addr or None, source='osm'))
                if addr and addr not in rec[h]['addresses']:
                    rec[h]['addresses'].append(addr)
        elif any(k in tg for k in POI_KEYS) and tg.get('amenity') not in POI_SKIP and tg.get('tourism') not in POI_SKIP:
            h = house_at(n['x'], n['y'], 3.0)
            if h is not None:
                wj, dd = near_wall(n['x'], n['y'], 8.0)
                kind = next((f'{k}={tg[k]}' for k in POI_KEYS if k in tg), None)
                rec[h]['shops'].append(dict(osm_node=n['id'], name=tg.get('name'), kind=kind, wall=wj,
                                            xy=[round(n['x'], 2), round(n['y'], 2)], source='osm'))
        elif tg.get('highway') == 'street_lamp':
            wj, dd = near_wall(n['x'], n['y'], 4.0)
            if wj is not None:
                h = walls[wj]['house']
                if h not in rec:
                    continue
                rec[h]['lamps'].append(dict(xy=[round(n['x'], 2), round(n['y'], 2)], wall=wj, source='osm',
                                            mount='vägg' if dd < 1.2 else 'stolpe eller vägg'))
        elif 'addr:housenumber' in tg:
            h = house_at(n['x'], n['y'], 0.6)
            if h is not None:
                addr = ' '.join(v for v in (tg.get('addr:street'), tg.get('addr:housenumber')) if v)
                if addr and addr not in rec[h]['addresses']:
                    rec[h]['addresses'].append(addr)
    # Mapillary detections within 3 m of a street wall
    DET = {'object--street-light': 'lykta', 'object--sign--store': 'butiksskylt', 'object--sign--advertisement': 'reklamskylt',
           'object--banner': 'banderoll eller flagga', 'object--bench': 'bänk', 'object--cctv-camera': 'kamera',
           'object--sign--information': 'informationsskylt'}
    for f in feats:
        v = f.get('value')
        if v not in DET:
            continue
        x, y = C.ll2xy(f['lat'], f['lon'])
        wj, dd = near_wall(x, y, 3.0)
        if wj is None:
            continue
        h = walls[wj]['house']
        if h not in rec:
            continue
        rec[h]['detections'][DET[v]] += 1
        if v == 'object--street-light':
            if all(math.hypot(x - l['xy'][0], y - l['xy'][1]) > 4 for l in rec[h]['lamps']):
                rec[h]['lamps'].append(dict(xy=[round(x, 2), round(y, 2)], wall=wj, source='mapillary-detektion',
                                            first_seen=f.get('first_seen_at'), last_seen=f.get('last_seen_at')))

    # colour calibration on houses with OSM building:colour and a good photo measure
    best_meas = {}
    for h, lst in pick.items():
        ms = [meas.get(p['wall']) for p in lst]
        ms = [m for m in ms if m and good_measure(m)]
        if ms:
            best_meas[int(h)] = max(ms, key=lambda m: (m['quality']['aligned'], m['quality']['band_valid'], m['length']))
    pairs = []
    for h, m in best_meas.items():
        bc = outlines[h]['tags'].get('building:colour', '')
        oc = hexrgb(bc) if bc.startswith('#') else None
        if oc:
            pairs.append((h, rgb2lab(m['plaster']['srgb_seen']), rgb2lab(oc)))
    rng = np.random.default_rng(7)
    idx = rng.permutation(len(pairs))
    half = len(pairs) // 2
    train, test = [pairs[i] for i in idx[:half]], [pairs[i] for i in idx[half:]]
    F = fit_colour([(p, o) for _, p, o in train], rng)
    pal = [rgb2lab(c) for c in [(0.82, 0.64, 0.34), (0.90, 0.76, 0.46), (0.60, 0.22, 0.14), (0.86, 0.58, 0.46),
                                (0.83, 0.75, 0.61), (0.92, 0.82, 0.58), (0.72, 0.62, 0.48)]]
    mean_osm = np.mean([o for _, _, o in train], 0)
    calib = dict(model=F, n_train=len(train), n_test=len(test),
                 test_dE_raw=round(float(np.median([dE(p, o) for _, p, o in test])), 1) if test else None,
                 test_dE_calibrated=round(float(np.median([dE(apply_fit(F, p), o) for _, p, o in test])), 1) if test else None,
                 test_dE_mean_osm_colour=round(float(np.median([dE(mean_osm, o) for _, _, o in test])), 1) if test else None,
                 test_dE_pilot_palette_random=round(float(np.median([np.mean([dE(q, o) for q in pal]) for _, _, o in test])), 1) if test else None)
    # repeated random halves, so one lucky split does not decide
    reps = []
    for rep in range(200):
        ix = np.random.default_rng(100 + rep).permutation(len(pairs))
        tr, te = [pairs[i] for i in ix[:half]], [pairs[i] for i in ix[half:]]
        Fr = fit_colour([(p, o) for _, p, o in tr], rng)
        mo = np.mean([o for _, _, o in tr], 0)
        reps.append((np.median([dE(p, o) for _, p, o in te]), np.median([dE(apply_fit(Fr, p), o) for _, p, o in te]),
                     np.median([dE(mo, o) for _, _, o in te])))
    reps = np.array(reps)
    calib['repeated_200_splits'] = dict(raw=round(float(np.median(reps[:, 0])), 1), calibrated=round(float(np.median(reps[:, 1])), 1),
                                        mean_colour=round(float(np.median(reps[:, 2])), 1),
                                        calibrated_beats_mean_share=round(float((reps[:, 1] < reps[:, 2]).mean()), 3))
    # refit on all pairs for the output
    F_all = fit_colour([(p, o) for _, p, o in pairs], rng) if len(pairs) >= 6 else F
    calib['model_all'] = F_all
    calib['n_all'] = len(pairs)
    print('colour calibration:', json.dumps({k: v for k, v in calib.items() if not k.startswith('model')}))

    houses = []
    for i in ids:
        o = outlines[i]
        tg = o['tags']
        r = rec[i]
        poly = polys[i]
        c = poly.representative_point()
        r['label'] = tg.get('name') or (r['addresses'][0] if r['addresses'] else None)
        r['name'] = tg.get('name')
        r['centroid'] = [round(c.x, 2), round(c.y, 2)]
        r['area_m2'] = round(poly.area, 1)
        r['tile'] = tile_of.get(i)
        sw = walls_of.get(i, [])
        r['street_walls'] = [w['i'] for w in sw if w.get('hidden_share', 0) < 0.5]
        r['main_walls'] = [p['wall'] for p in pick.get(str(i), [])]
        # coverage per house
        area = Counter()
        for w in sw:
            if not w.get('bands'):
                continue
            cw = w['length'] / w['cols']
            for bi, (z0, z1) in enumerate(w['bands']):
                for cl in w['class'][bi]:
                    if cl >= 0:
                        area[cl] += cw * (z1 - z0)
        tot = sum(area.values())
        r['coverage'] = dict(facade_m2=round(tot, 1), photo=round(area[2] / tot, 3) if tot else 0,
                             thin=round(area[1] / tot, 3) if tot else 0, none=round(area[0] / tot, 3) if tot else 1)
        # heights
        ph = []
        for j in parts_tree.query(poly):
            pp, pt = parts[j]
            if pp.is_valid and pp.intersection(poly).area > 0.5 * pp.area:
                hh, rh = C.fnum(pt.get('height')), C.fnum(pt.get('roof:height'))
                if hh:
                    ph.append((hh, rh or 0.0, pp.intersection(poly).area, C.fnum(pt.get('min_height')) or 0.0))
        monumental = tg.get('building') in ('church', 'cathedral', 'castle', 'palace') or (C.fnum(tg.get('height')) or 0) > 30
        if ph and monumental:
            # the body, not the tower: the largest part that starts at the street
            body = max([q for q in ph if q[3] < 1.0] or ph, key=lambda q: q[2])
            eave, esrc = body[0] - body[1], 'osm:building:part (largest, from the street)'
        else:
            eave, esrc = C.eave_of(tg, max(h - rh for h, rh, *_ in ph) if ph else None)
        m = best_meas.get(i)
        lv = C.fnum(tg.get('building:levels'))
        r['height'] = dict(height_m=C.fnum(tg.get('height')), source_height='osm' if tg.get('height') else None,
                           parts_max_m=max(q[0] for q in ph) if ph else None)
        r['monumental'] = monumental
        ep = None
        for p in pick.get(str(i), []):
            mm = meas.get(p['wall'])
            if mm and mm.get('eave_photo') and mm.get('quality', {}).get('aligned'):
                ep = mm['eave_photo'] if ep is None else max(ep, mm['eave_photo'])
        if eave:
            r['eave'] = dict(m=round(eave, 2), source='osm', tag=esrc)
        elif ep:
            r['eave'] = dict(m=ep, source='foto', method='plaster top in rectified facade (aligned pose)')
        else:
            r['eave'] = None
        if ep:
            r['eave_photo_m'] = ep
        if monumental and not lv:
            r['levels'] = dict(n=None, source='osm', note='monumental building: storeys do not apply, see the landmark list')
        elif lv:
            r['levels'] = dict(n=int(lv), source='osm')
        elif r['eave'] and r['eave']['source'] == 'osm' and tg.get('height'):
            r['levels'] = dict(n=max(1, int(round((r['eave']['m'] - 4.0) / 3.1)) + 1), source='osm', method='from height')
        elif r['eave']:
            r['levels'] = dict(n=max(1, int(round((r['eave']['m'] - 4.0) / 3.1)) + 1), source=r['eave']['source'],
                               method='(eave - 4.0) / 3.1 + 1')
        else:
            r['levels'] = None
        rl = C.fnum(tg.get('roof:levels'))
        r['roof'] = dict(shape=tg.get('roof:shape'), colour=tg.get('roof:colour'), material=tg.get('roof:material'),
                         levels=int(rl) if rl is not None else None, orientation=tg.get('roof:orientation'),
                         source='osm' if any(tg.get(k) for k in ('roof:shape', 'roof:colour', 'roof:material', 'roof:levels')) else None)
        r['dormers'] = (dict(present=rl >= 1, source='osm', method='roof:levels >= 1') if rl is not None else None)
        # facade colour
        bc = tg.get('building:colour', '')
        oc = hexrgb(bc) if bc.startswith('#') else (hexrgb(FACADE_NAMES[bc.lower()]) if bc.lower() in FACADE_NAMES else None)
        if oc:
            r['colour'] = dict(hex=tohex(oc), source='osm', tag=bc,
                               **({} if bc.startswith('#') else dict(note='colour name read as a plaster tone')))
        if m:
            seen = m['plaster']['srgb_seen']
            r['colour_photo'] = dict(hex=tohex(seen), wall=m['wall'], share=m['plaster']['share'], quality=m['quality'],
                                     source='foto', method='largest Lab k-means cluster above the shop band, '
                                     'white balance on the pavement; no calibration (it did not beat the raw colour)')
            cal = seen
            if not oc:
                r['colour'] = dict(hex=tohex(cal), source='foto')
        # windows
        ax = None
        for p in pick.get(str(i), []):
            mm = meas.get(p['wall'])
            if mm and mm.get('window_axes', {}).get('period_m') and mm['window_axes'].get('strength', 0) > 0.3 \
                    and mm.get('quality', {}).get('aligned'):
                ax = dict(period_m=mm['window_axes']['period_m'], per_floor_on_wall=mm['window_axes']['n_wall'],
                          wall=mm['wall'], strength=mm['window_axes']['strength'], source='foto',
                          method='autocorrelation of vertical edges, upper floors, rectified facade')
                break
        r['window_axes'] = ax
        r['facade_photo'] = [f'src_assets/utseende/facades/{p["wall"]}.jpg' for p in pick.get(str(i), [])
                             if meas.get(p['wall'], {}).get('ok')]
        r['photo_credit'] = sorted({f"{u['creator']} (Mapillary {u['id']}, {u['year']})" for p in pick.get(str(i), [])
                                    for u in meas.get(p['wall'], {}).get('images', [])})
        r['osm_tags'] = {k: v for k, v in tg.items() if k in ('building', 'start_date', 'year_of_construction',
                                                               'building:architecture', 'architect', 'heritage',
                                                               'historic', 'wikidata', 'wikimedia_commons', 'wikipedia',
                                                               'building:material', 'amenity', 'office', 'government')}
        r['detections'] = dict(r['detections'])
        houses.append(r)
    # fallbacks from the neighbours
    cent = np.array([h['centroid'] for h in houses])
    for h in houses:
        d = np.linalg.norm(cent - np.array(h['centroid']), axis=1)
        nb = [houses[j] for j in np.argsort(d)[1:12] if d[j] < 40]
        if not h.get('colour'):
            cols = [rgb2lab(hexrgb(n['colour']['hex'])) for n in nb if n.get('colour') and n['colour']['source'] in ('osm', 'foto')]
            h['colour'] = dict(hex=None, source='regel', note='no osm or photo colour: pick from the palette in docs/stan-utseende.md, '
                               'different from the neighbours', neighbours=[tohex(lab2rgb(c)) for c in cols[:6]])
        if not h.get('levels'):
            lv = [n['levels']['n'] for n in nb if n.get('levels') and n['levels']['source'] in ('osm', 'foto') and n['levels']['n']]
            if lv:
                n_ = int(np.median(lv))
                h['levels'] = dict(n=n_, source='grannar', of=len(lv))
                h['eave'] = dict(m=round(4.0 + (n_ - 1) * 3.1, 2), source='grannar')
        if not h.get('window_axes'):
            pm = [n['window_axes']['period_m'] for n in nb if n.get('window_axes')]
            h['window_axes'] = dict(period_m=round(float(np.median(pm)), 2) if pm else 2.4, source='grannar' if pm else 'regel')
        if not h['roof'].get('colour'):
            h['roof']['colour_rule'] = 'black'
    out = dict(source='OSM (ODbL) via blender/cache/city_plan.json and osm_gamla_stan_raw.osm; Mapillary (CC BY-SA 4.0) '
                      'photos and detections; tools/utseende/houses.py',
               frame='plan: x east, y north, metres, origin 59.32501 N 18.07079 E (city.json uses z = -y)',
               colour_calibration=calib, houses=houses)
    json.dump(out, open(os.path.join(C.SRC, 'houses.json'), 'w'), ensure_ascii=False, indent=0)
    S = Counter()
    for h in houses:
        S['colour:' + str(h['colour']['source'])] += 1
        S['levels:' + str((h.get('levels') or {}).get('source'))] += 1
        S['axes:' + str(h['window_axes']['source'])] += 1
        S['roof colour osm'] += bool(h['roof'].get('colour'))
        S['with entrances'] += bool(h['entrances'])
        S['with shops'] += bool(h['shops'])
        S['with lamps'] += bool(h['lamps'])
    print(len(houses), 'houses'); print(dict(sorted(S.items())))
    print('entrances', sum(len(h['entrances']) for h in houses), 'shops', sum(len(h['shops']) for h in houses),
          'lamps', sum(len(h['lamps']) for h in houses))


if __name__ == '__main__':
    main()
