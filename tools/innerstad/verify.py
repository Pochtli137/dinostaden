"""The judges of the data track, run again from the files on disk (docs/innerstad-data.md "Domarna").

    python3 -I tools/innerstad/verify.py          # one line per check, exit 1 if any fails

It counts for itself (it does not trust build_world.py's numbers): the OSM cells against Overpass's own counts, the
frame against the hand-built Gamla stan and Skeppsholmen, the heights against the tiles and against the water, world.json
and the road graphs against the cells. No network.
"""
import json
import os
import sys

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import world as W      # noqa: E402
import osmdata as O    # noqa: E402
import hojd            # noqa: E402

# The coordinator's counts through Overpass 2027-01-01 (docs/innerstaden.md): ways and relations tagged building, ways
# tagged highway and nodes tagged natural=tree inside the 20 district areas.
COORD = dict(buildings=11837, highway_ways=27583, trees=5051)
TOL_COORD = 0.02      # "within a per cent or two"
TOL_OVERPASS = 0.01   # against the counts fetched with the cells (fetch_osm.py --counts)
FAILS = []


def check(name, ok, detail=''):
    print(('OK  ' if ok else 'FEL ') + name + (': ' + detail if detail else ''), flush=True)
    if not ok:
        FAILS.append(name)


def note(text):
    print('    ' + text, flush=True)


def pct(a, b):
    return f'{(a - b) / b * 100:+.2f} %' if b else 'n/a'


def main():
    # ------------------------------------------------------------ the frame's formulas
    sys.path.insert(0, os.path.join(W.ROOT, 'tools', 'terrain'))
    try:
        import build_terrain as BT
        d = 0.0
        for lat, lon in ((59.3303, 18.0586), (59.36, 18.15), (59.29, 17.99)):
            gx, gz = BT.to_game(lon, lat)
            x, z = W.ll2xz(lat, lon)
            d = max(d, abs(float(gx) - x), abs(float(gz) - z))
        check('ramen: world.py mot tools/terrain/build_terrain.py (to_game)', d < 1e-6, f'största skillnad {d:.2e} m')
    except Exception as e:    # the terrain builder is not needed for the rest
        check('ramen: world.py mot tools/terrain/build_terrain.py (to_game)', False, f'{type(e).__name__}: {e}')
        BT = None
    check('rutnätet: bit (0, 0) börjar i origo, block = 16 bitar',
          W.bit_bounds(0, 0) == (0.0, 0.0, 64.0, 64.0) and W.block_bounds(-1, 0) == (-1024.0, 0.0, 0.0, 1024.0)
          and W.block_of_bit(-1, 15) == (-1, 0) and W.block_bits(1, -1) == (16, -16, 32, 0))

    # ------------------------------------------------------------ the cells
    cells = W.cells()
    have = O.cells_on_disk()
    check('OSM: alla celler finns på disk', len(have) == len(cells), f'{len(have)} av {len(cells)}')
    index = json.load(open(os.path.join(W.OSM_CELLS, 'index.json'))) if os.path.exists(os.path.join(W.OSM_CELLS, 'index.json')) else {}
    D = O.load()
    size = sum(os.path.getsize(O.cell_path(*c)) for c in have)
    note(f'{len(have)} celler, {size / 1e6:.0f} MB, {len(D.nodes)} noder, {len(D.ways)} linjer, {len(D.rels)} relationer; '
         f'data från {min(D.osm_base)} till {max(D.osm_base)}; servrar {sorted({v["server"] for v in index.values()})}')
    whole = sum(1 for w in D.ways.values() for k in w['nodes'] if k not in D.nodes)
    check('OSM: varje linje har alla sina noder', whole == 0, f'{whole} noder saknas')

    # a box as OSM XML, read the way tools/slice/build_region.py load_osm reads its osm_raw.osm
    import tempfile
    import xml.etree.ElementTree as ET
    with tempfile.TemporaryDirectory() as tmp:
        B = O.load_box(-200.0, 300.0, 400.0, 900.0)
        O.write_xml(B, os.path.join(tmp, 'osm_raw.osm'), W.bbox_ll(-200.0, 300.0, 400.0, 900.0))
        root = ET.parse(os.path.join(tmp, 'osm_raw.osm')).getroot()
        xn = {n.get('id'): (float(n.get('lat')), float(n.get('lon'))) for n in root.iter('node')}
        xw = {w.get('id'): ([nd.get('ref') for nd in w.iter('nd')], {t.get('k'): t.get('v') for t in w.iter('tag')}) for w in root.iter('way')}
        xr = [r for r in root.iter('relation')]
        lost = sum(1 for ns, _ in xw.values() for k in ns if k not in xn)
        same = all(B.ways[int(k)]['tags'] == tg and [int(v) for v in ns] == B.ways[int(k)]['nodes'] for k, (ns, tg) in xw.items())
        nb = sum('building' in tg for _, tg in xw.values())
        check('OSM: ett utsnitt som OSM-XML läses som build_region.py läser sin osm_raw.osm',
              lost == 0 and same and len(xw) == len(B.ways) and len(xn) == len(B.nodes) and len(xr) == len(B.rels) and nb > 50,
              f'rutan x -200..400, z 300..900 (Slussen): {len(xn)} noder, {len(xw)} linjer, {len(xr)} relationer, {nb} hus, {lost} nd utan nod')

    ids = list(D.nodes.keys())
    ll = np.array([D.nodes[k] for k in ids], dtype=np.float64)
    nx, nz = W.ll2xz(ll[:, 0], ll[:, 1])
    XZ = dict(zip(ids, zip(nx.tolist(), nz.tolist())))

    fetched = unary_union([shapely.box(*W.block_bounds(*c)) for c in cells])
    shapely.prepare(fetched)

    # ------------------------------------------------------------ the counts, as Overpass counts an area
    # Overpass puts a way or a relation in an area where one of its nodes lies inside it (measured: Norrmalm has 2 992
    # highway ways that way and 3 075 that touch it). The coordinator asked per district and added the 20 answers, so a
    # street that crosses a border is counted in both districts.
    ds = W.districts()
    U = W.union()
    hw = {wid: LineString([XZ[k] for k in w['nodes']]) for wid, w in D.ways.items() if 'highway' in w['tags'] and len(w['nodes']) >= 2}
    hw_nodes = [D.ways[wid]['nodes'] for wid in hw]
    b_nodes, b_rel = [], []
    for wid, w in D.ways.items():
        if 'building' in w['tags']:
            b_nodes.append(w['nodes'])
            b_rel.append(False)
    for rid, r in D.rels.items():
        if 'building' in r['tags']:
            b_nodes.append([k for t, ref, _ in r['members'] if t == 'way' and ref in D.ways for k in D.ways[ref]['nodes']]
                           + [ref for t, ref, _ in r['members'] if t == 'node' and ref in XZ])
            b_rel.append(True)
    b_rel = np.array(b_rel)
    trees = np.array([XZ[k] for k, t in D.ntags.items() if t.get('natural') == 'tree'])

    def flat(lists):
        return (np.concatenate([np.full(len(ns), n) for n, ns in enumerate(lists)]), np.array([XZ[k] for ns in lists for k in ns]))
    (ob, pb), (oh, ph) = flat(b_nodes), flat(hw_nodes)

    def inside(area):
        shapely.prepare(area)
        ib = np.zeros(len(b_nodes), bool)
        ib[np.unique(ob[shapely.contains_xy(area, pb[:, 0], pb[:, 1])])] = True
        ih = np.zeros(len(hw_nodes), bool)
        ih[np.unique(oh[shapely.contains_xy(area, ph[:, 0], ph[:, 1])])] = True
        return ib, ih, shapely.contains_xy(area, trees[:, 0], trees[:, 1])

    def tally(m):
        return dict(buildings=int(m[0].sum()), building_ways=int((m[0] & ~b_rel).sum()), building_relations=int((m[0] & b_rel).sum()),
                    highway_ways=int(m[1].sum()), trees=int(m[2].sum()))
    dm = {d['name']: inside(ds[d['name']]) for d in W.DISTRICTS}
    each = {n: tally(m) for n, m in dm.items()}
    mine = tally(tuple(np.any([m[k] for m in dm.values()], axis=0) for k in range(3)))
    summed = {k: sum(v[k] for v in each.values()) for k in mine}
    poly = tally(inside(U))
    note(f'mina antal, summan av de 20 stadsdelarna (som samordnaren räknade): {summed}')
    note(f'mina antal, varje element en gång över de 20 stadsdelarna: {mine}')
    note(f'mina antal, de 20 stadsdelarna som en yta (med gator som ligger i en gräns mellan två): {poly}')
    for k, label in (('buildings', 'hus'), ('highway_ways', 'highway-linjer'), ('trees', 'träd')):
        check(f'antal mot samordnarens Overpass-räkning: {label}', abs(summed[k] - COORD[k]) <= TOL_COORD * COORD[k],
              f'mitt {summed[k]}, samordnarens {COORD[k]} ({pct(summed[k], COORD[k])})')
    cp = os.path.join(W.OSM, 'overpass_counts.json')
    if os.path.exists(cp):
        ov = json.load(open(cp))
        osum = {k: sum(v[k] for v in ov['each'].values()) for k in ('buildings', 'highway_ways', 'trees')}
        note(f"Overpass själv ({ov.get('osm_base')}): unionen {ov['union']}; summan av stadsdelarna {osum}")
        for k, label in (('buildings', 'hus'), ('highway_ways', 'highway-linjer'), ('trees', 'träd')):
            check(f'antal mot Overpass i dag, unionen: {label}', abs(mine[k] - ov['union'][k]) <= max(2, TOL_OVERPASS * ov['union'][k]),
                  f"mitt {mine[k]}, Overpass {ov['union'][k]} ({pct(mine[k], ov['union'][k])})")
        worst, rows = 0.0, []
        for d in W.DISTRICTS:
            m, o = each[d['name']], ov['each'].get(d['name'])
            if not o:
                continue
            for k in ('buildings', 'highway_ways', 'trees'):
                if abs(m[k] - o[k]) > 3:
                    worst = max(worst, abs(m[k] - o[k]) / max(o[k], 1))
                if m[k] != o[k]:
                    rows.append(f"{d['name']} {k} {m[k]} mot {o[k]}")
        check('antal per stadsdel mot Overpass i dag', worst <= 0.03,
              f'{60 - len(rows)} av 60 tal är lika, största avvikelse över tre {worst * 100:.2f} %; skiljer sig: ' + ('; '.join(rows) or 'inget'))
    else:
        note(f'Overpass egna antal är inte hämtade ({cp} saknas: kör fetch_osm.py --counts)')
    dc = os.path.join(W.OSM, 'derived', 'counts.json')
    if os.path.exists(dc):
        bw_c = json.load(open(dc))
        check('build_world.py räknar som verify.py (två räkningar av samma celler)', bw_c['union'] == mine and bw_c['each'] == each,
              'lika' if bw_c['union'] == mine and bw_c['each'] == each else f"build_world {bw_c['union']}, verify {mine}")

    # ------------------------------------------------------------ the frame against the hand-built regions
    polys = {}
    for wid, w in D.ways.items():
        if 'building' in w['tags'] and D.closed(wid):
            polys[wid] = Polygon([XZ[k] for k in w['nodes']]).boundary
    for name, path in (('Gamla stan', os.path.join(W.ROOT, 'web', 'public', 'assets', 'city', 'city.json')),
                       ('Skeppsholmen', os.path.join(W.ROOT, 'web', 'public', 'assets', 'regions', 'skeppsholmen', 'city.json'))):
        if not os.path.exists(path):
            check(f'ramen mot {name}s city.json', False, 'filen saknas')
            continue
        L = json.load(open(path))
        n = L['wall_groups']['street']
        pts, geo = [], []
        houses = set()
        for seg, hid in zip(L['walls'][:n], L['wall_house'][:n]):
            if hid in polys:
                houses.add(hid)
                for q in ((seg[0], seg[1]), (seg[2], seg[3])):
                    pts.append(Point(q))
                    geo.append(polys[hid])
        if not pts:
            check(f'ramen mot {name}s city.json', False, 'inga gemensamma hus')
            continue
        dist = shapely.distance(np.array(pts, dtype=object), np.array(geo, dtype=object))
        med, p90, p99 = np.percentile(dist, [50, 90, 99])
        check(f'ramen mot {name}s city.json (husväggarnas ändar mot samma OSM-hus i cellerna)',
              med <= 0.25 and p90 <= 1.0,
              f'{len(houses)} hus av {len(set(L["wall_house"][:n]))}, {len(pts)} väggändar: median {med:.3f} m, 90 % inom {p90:.3f} m, '
              f'99 % inom {p99:.3f} m, störst {dist.max():.2f} m, {np.mean(dist <= 1.0) * 100:.1f} % inom 1 m')

    # ------------------------------------------------------------ the heights
    hidx = json.load(open(os.path.join(W.HOJD, 'index.json')))['blocks'] if os.path.exists(os.path.join(W.HOJD, 'index.json')) else {}
    missing = [c for c in cells if not os.path.exists(hojd.block_path(*c))]
    check('höjder: ett block per cell', not missing, f'{len(cells) - len(missing)} av {len(cells)}')
    bad, seam = [], 0.0
    for bx, bz in cells:
        if (bx, bz) in missing:
            continue
        H = np.load(hojd.block_path(bx, bz), mmap_mode='r')
        if H.shape != (hojd.N, hojd.N) or not np.isfinite(H).all():
            bad.append((bx, bz))
        if (bx + 1, bz) in cells and (bx + 1, bz) not in missing:
            seam = max(seam, float(np.abs(H[:, -1] - np.load(hojd.block_path(bx + 1, bz), mmap_mode='r')[:, 0]).max()))
        if (bx, bz + 1) in cells and (bx, bz + 1) not in missing:
            seam = max(seam, float(np.abs(H[-1, :] - np.load(hojd.block_path(bx, bz + 1), mmap_mode='r')[0, :]).max()))
    check('höjder: rätt form och inga hål', not bad, f'{len(bad)} block med fel form eller NaN' + (f' {bad[:5]}' if bad else ''))
    check('höjder: grannblock är lika i sömmen', seam < 1e-3, f'största skillnad {seam:.4f} m')
    tiles = sum(1 for f in os.listdir(hojd.TILES) if f.endswith('.webp')) if os.path.isdir(hojd.TILES) else 0
    none = sum(bool(v.get('missing_tiles')) for v in hidx.values())
    check('höjder: inga rutor saknas hos källan', none == 0, f'{tiles} rutor på disk, {none} block med saknade rutor')
    st = float(hojd.sample(np.array([0.0]), np.array([0.0]))[0])
    check('höjder: Stortorget (15,1 m i docs och minnet från 2026-11-01)', abs(st - 15.1) < 0.5, f'{st:.2f} m')
    if BT is not None:
        rng = np.random.default_rng(1)
        X, Z = rng.uniform(-300, 300, 400), rng.uniform(-300, 400, 400)
        try:
            ref, _ = BT.ground_mh(X, Z)
            mine_h = hojd.sample(X, Z)
            dh = np.abs(ref - mine_h)
            check('höjder: mot build_terrain.py ground_mh i 400 punkter i Gamla stan', float(np.percentile(dh, 99)) < 0.25,
                  f'median {np.median(dh):.3f} m, 99 % inom {np.percentile(dh, 99):.3f} m, störst {dh.max():.2f} m')
        except Exception as e:
            check('höjder: mot build_terrain.py ground_mh', False, f'{type(e).__name__}: {e}')

    # ------------------------------------------------------------ the water against the heights (two sources)
    wj = os.path.join(W.OSM, 'derived', 'water.json')
    if os.path.exists(wj) and not missing:
        water = unary_union([Polygon(r[0], r[1:]) for r in json.load(open(wj))['polygons']])
        fetched = unary_union([shapely.box(*W.block_bounds(*c)) for c in cells])
        deep = water.buffer(-8)
        dry = fetched.difference(water.buffer(8))
        shapely.prepare(deep)
        shapely.prepare(dry)
        rng = np.random.default_rng(2)
        x0, z0, x1, z1 = fetched.bounds
        X, Z = rng.uniform(x0, x1, 200000), rng.uniform(z0, z1, 200000)
        iw, il = shapely.contains_xy(deep, X, Z), shapely.contains_xy(dry, X, Z)
        hw_, hl_ = hojd.sample(X[iw], Z[iw]), hojd.sample(X[il], Z[il])
        high = float(np.mean(hw_ > 2.0))
        low = float(np.mean(hl_ < 0.5))
        check('vattnet (OSM) mot höjderna: vatten ligger lågt', high < 0.01,
              f'{iw.sum()} punkter i vatten (8 m från strand): median {np.median(hw_):.2f} m, {high * 100:.2f} % över 2,0 m')
        check('vattnet (OSM) mot höjderna: land ligger inte i vattennivå', low < 0.01,
              f'{il.sum()} punkter på land (8 m från strand): median {np.median(hl_):.2f} m, {low * 100:.2f} % under 0,5 m')
    else:
        check('vattnet (OSM) mot höjderna', False, 'water.json eller höjdblock saknas')

    # ------------------------------------------------------------ world.json
    if os.path.exists(W.WORLD_JSON):
        wd = json.load(open(W.WORLD_JSON))
        e = wd['extent']
        f = wd['bits']['fields']
        rows = wd['bits']['rows']
        blocks = {(b['bx'], b['bz']): b for b in wd['blocks']}
        check('world.json: alla block i rutan och alla bitar i de hämtade cellerna',
              len(blocks) == (e['bx1'] - e['bx0']) * (e['bz1'] - e['bz0']) and len(rows) == 256 * len(cells)
              and sum(b['fetched'] for b in blocks.values()) == len(cells),
              f"{len(blocks)} block, {sum(b['fetched'] for b in blocks.values())} hämtade, {len(rows)} bitar")
        fi = {k: n for n, k in enumerate(f)}
        per = {}
        for r in rows:
            c = W.block_of_bit(r[fi['i']], r[fi['j']])
            p = per.setdefault(c, dict(b=0, t=0, car=0.0, land=0.0, n=0))
            p['b'] += r[fi['buildings']]
            p['t'] += r[fi['trees']]
            p['car'] += r[fi['car_m']]
            p['land'] += r[fi['land']]
            p['n'] += 1
        off = [c for c, p in per.items() if p['b'] != blocks[c]['buildings'] or p['t'] != blocks[c]['trees']
               or abs(p['car'] - blocks[c]['street_m']['car']) > 30 or abs(p['land'] / p['n'] - blocks[c]['land']) > 0.002]
        check('world.json: bitarnas summor är blockens', not off, f'{len(off)} block stämmer inte' + (f' {off[:5]}' if off else ''))
        # the bits against the cells, counted here: buildings by a point inside, trees by their node
        tb = sum(b.get('trees', 0) for b in blocks.values())
        fetched = unary_union([shapely.box(*W.block_bounds(*c)) for c in cells])
        shapely.prepare(fetched)
        tin = int(shapely.contains_xy(fetched, trees[:, 0], trees[:, 1]).sum())
        check('world.json: träden i blocken är trädnoderna i cellerna', abs(tb - tin) <= 2, f'{tb} mot {tin}')
        car = sum(ln.intersection(fetched).length for wid, ln in hw.items()
                  if O.street_class(D.ways[wid]['tags']) == 'car' and not O.is_area(D.ways[wid]['tags'], D.closed(wid)))
        carw = sum(b['street_m']['car'] for b in blocks.values() if b['fetched'])
        check('world.json: metrarna bilgata är bilgatornas längd i cellerna', abs(car - carw) <= 0.005 * car,
              f'{carw / 1000:.1f} km mot {car / 1000:.1f} km ({pct(carw, car)})')
        rings = {}
        for b in blocks.values():
            rings[b['ring']] = rings.get(b['ring'], 0) + 1
        noring = [c for c, b in blocks.items() if b['fetched'] and b.get('district_land') and b['ring'] is None]
        check('world.json: varje block med mark i en stadsdel har en ring, ring 1 och 2 finns',
              not noring and rings.get(1, 0) >= 1 and rings.get(2, 0) >= 1,
              'block per ring: ' + ', '.join(f'{k}: {v}' for k, v in sorted(rings.items(), key=lambda kv: (kv[0] is None, kv[0]))))
        hand = {}
        for r in rows:
            if r[fi['hand']]:
                hand[r[fi['hand']]] = hand.get(r[fi['hand']], 0) + 1
        ok = all(hand.get(rg['k'], 0) == rg['tiles'] for rg in wd['regions']) and len(wd['regions']) == 2
        check('world.json: de handbyggda områdenas delar är märkta', ok,
              ', '.join(f"{rg['name']} {hand.get(rg['k'], 0)} av {rg['tiles']} delar" for rg in wd['regions']))
        for p in wd['notes'].get('water_partial_relations', []):
            check(f"vattnet: {p['name']} (relation {p['rel']}) färgad utan motsägelse", p['conflicts'] == 0 and p['uncoloured'] == 0,
                  f"{p['members_here']} av {p['members']} linjer här, {p['faces']} ytor, frön: {p['seeded_by']} ({p['seeds']}), {p['water_km2']} km² vatten")
        cl = wd['notes'].get('coastline', {})
        check('vattnet: kustlinjen ger inga ytor med både hav och land', not cl.get('mixed_faces'),
              f"{cl.get('ways')} linjer, {cl.get('faces')} ytor, {cl.get('sea_faces')} hav, {cl.get('sea_km2')} km²")
        biw = wd['notes'].get('buildings_in_water', {}).get('n', 0)
        nb = sum(b.get('buildings', 0) for b in blocks.values())
        check('vattnet: få hus står i vatten', biw <= 0.01 * nb, f'{biw} av {nb} hus har sin punkt i vatten')
        check('world_compact.json finns', os.path.exists(W.WORLD_COMPACT),
              f'{os.path.getsize(W.WORLD_COMPACT) // 1024} kB' if os.path.exists(W.WORLD_COMPACT) else '')
    else:
        check('world.json finns', False, W.WORLD_JSON)

    # ------------------------------------------------------------ the road graphs
    rp = os.path.join(W.ROADS, 'index.json')
    if os.path.exists(rp):
        ridx = json.load(open(rp))
        miss = [c for c in cells if not os.path.exists(os.path.join(W.ROADS, f'block_{c[0]}_{c[1]}.json'))]
        check('vägnätet: en graf per cell', not miss, f'{len(cells) - len(miss)} av {len(cells)}')
        seen, bad_e, loose, n_edges, size = {}, 0, 0, 0, 0
        for c in cells:
            p = os.path.join(W.ROADS, f'block_{c[0]}_{c[1]}.json')
            if not os.path.exists(p):
                continue
            size += os.path.getsize(p)
            g = json.load(open(p))
            nodes = {n[0]: (n[1], n[2]) for n in g['nodes']}
            for ed in g['edges']:
                n_edges += 1
                if ed['a'] not in nodes or ed['b'] not in nodes:
                    loose += 1
                    continue
                a, b = nodes[ed['a']], nodes[ed['b']]
                if abs(a[0] - ed['pts'][0][0]) > 0.011 or abs(a[1] - ed['pts'][0][1]) > 0.011 or \
                   abs(b[0] - ed['pts'][-1][0]) > 0.011 or abs(b[1] - ed['pts'][-1][1]) > 0.011:
                    bad_e += 1
                seen[ed['id']] = (ed['class'], ed['len'], ed['way'])
            for net in ('car', 'bike', 'foot'):
                if any(k >= len(g['edges']) for k in g['nets'][net]):
                    bad_e += 1
        check('vägnätet: varje kant börjar och slutar i sina noder', loose == 0 and bad_e == 0,
              f'{n_edges} kanter i filerna ({len(seen)} olika), {loose} utan nod, {bad_e} som inte möter noden; {size / 1e6:.0f} MB')
        ways_in = {w for _, _, w in seen.values()}
        want = {wid for wid, ln in hw.items() if ln.intersects(fetched)}
        lost = want - ways_in
        check('vägnätet: varje highway-linje i cellerna finns som kanter', len(lost) <= 0.001 * len(want),
              f'{len(ways_in & want)} av {len(want)} linjer, {len(lost)} saknas')
        by, per_way = {}, {}
        for cls, ln, wid in seen.values():
            by[cls] = by.get(cls, 0.0) + ln
            per_way[wid] = per_way.get(wid, 0.0) + ln
        # a way that lies wholly in the fetched cells has all its pieces in the files: their lengths add up to the way's
        wl = [wid for wid in per_way if wid in hw]
        within = shapely.within(np.array([hw[wid] for wid in wl], dtype=object), fetched)
        dev = [abs(per_way[wid] - hw[wid].length) for wid, ok in zip(wl, within) if ok]
        check('vägnätet: kanternas längder är linjens, för varje linje som ligger helt i cellerna', max(dev) < 0.1,
              f'{len(dev)} linjer, största skillnad {max(dev):.3f} m; kanter per klass: '
              + ', '.join(f'{k} {by.get(k, 0) / 1000:.1f} km' for k in O.STREET_CLASSES))
        cn, cu = ridx['connectivity'], ridx['connectivity_in_districts']

        def nets(c):
            return '; '.join(f"{k}: {c[k]['km']} km, {c[k]['components']} delar, största {c[k]['largest_share'] * 100:.1f} %" for k in ('car', 'bike', 'foot'))
        note('näten över alla celler (marginalen har lösa bitar vars förbindelser ligger i celler som inte är hämtade): ' + nets(cn))
        check('vägnätet: bilnätet och gångnätet hänger ihop i de 20 stadsdelarna (minst 98 % av längden i en del)',
              cu['car']['largest_share'] >= 0.98 and cu['foot']['largest_share'] >= 0.98, nets(cu))
    else:
        check('vägnätet finns', False, rp)

    kp = os.path.join(W.DATA, 'karta', 'tackning.png')
    check('kartan över täckningen finns', os.path.exists(kp), kp)
    print()
    if FAILS:
        print(f'{len(FAILS)} kontroller föll: ' + '; '.join(FAILS))
        sys.exit(1)
    print('alla kontroller gick igenom')


if __name__ == '__main__':
    main()
