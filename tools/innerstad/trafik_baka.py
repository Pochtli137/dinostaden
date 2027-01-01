#!/usr/bin/env python3
"""The road graph as the game's traffic reads it (docs/innerstad-trafik.md).

Reads   src_assets/innerstad/vagnat/block_<bx>_<bz>.json   (build_roads.py, docs/innerstad-data.md)
Writes  src_assets/innerstad/world/trafik/block_<bx>_<bz>.json and index.json

What is kept: every edge a car or a bicycle may use that lies on the surface (no tunnel, no layer
below 0, nothing indoor, no area), with what the traffic needs and nothing else, and the places
where vehicles stand (bicycle parking, car parking). The game decides which of them carry traffic:
this file takes no decision about classes, only about what is under ground.

    python3 -I tools/innerstad/trafik_baka.py            # all blocks
    python3 -I tools/innerstad/trafik_baka.py 0 0 -1 0   # some blocks (bx bz pairs)
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'src_assets' / 'innerstad' / 'vagnat'
OUT = ROOT / 'src_assets' / 'innerstad' / 'world' / 'trafik'
VERSION = 1
PARK = ('bicycle_parking', 'parking')


def underground(e):
    t = e.get('tags') or {}
    if e.get('tunnel'):
        return True
    if (e.get('layer') or 0) < 0:
        return True
    if t.get('indoor') or t.get('level') not in (None, '0'):
        return True
    return False


def bake(path):
    d = json.loads(path.read_text())
    edges = []
    skipped = {'underground': 0, 'area': 0, 'neither': 0}
    for e in d['edges']:
        if not (e.get('car') or e.get('bike')):
            skipped['neither'] += 1
            continue
        if e.get('area'):
            skipped['area'] += 1
            continue
        if underground(e):
            skipped['underground'] += 1
            continue
        if e['class'] not in ('car', 'cycle', 'foot'):
            continue
        pts = []
        for x, z in e['pts']:
            pts += [round(x, 2), round(z, 2)]
        t = e.get('tags') or {}
        edges.append({
            'id': e['id'], 'a': e['a'], 'b': e['b'], 'hw': e['highway'], 'cls': e['class'],
            'ow': e.get('oneway') or 0, 'lanes': e.get('lanes'), 'ms': e.get('maxspeed'), 'w': e.get('width'),
            'br': 1 if e.get('bridge') else 0, 'lay': e.get('layer') or 0,
            'car': 1 if e.get('car') and not e.get('bus_only') else 0, 'bike': 1 if e.get('bike') else 0,
            'name': e.get('name') or '', 'len': e['len'], 'pts': pts,
            **({'kerb': 1} if any(k.startswith('parking:') and v in ('parallel', 'lane', 'street_side', 'yes', 'on_kerb', 'half_on_kerb') for k, v in t.items()) else {}),
        })
    park = []
    for p in d.get('points', []):
        if p.get('kind') in PARK:
            park.append({'kind': p['kind'], 'p': [round(p['p'][0], 2), round(p['p'][1], 2)]})
    out = {'v': VERSION, 'block': d['block'], 'osm_base': d.get('osm_base'), 'edges': edges, 'parking': park}
    OUT.mkdir(parents=True, exist_ok=True)
    name = path.name
    (OUT / name).write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    return name, len(edges), len(park), skipped, (OUT / name).stat().st_size


def main():
    args = [int(a) for a in sys.argv[1:]]
    if args:
        paths = [SRC / f'block_{args[i]}_{args[i + 1]}.json' for i in range(0, len(args), 2)]
    else:
        paths = sorted(p for p in SRC.glob('block_*.json'))
    index = {'v': VERSION, 'blocks': {}}
    tot = 0
    for p in paths:
        name, ne, npk, skipped, size = bake(p)
        bx, bz = name[len('block_'):-len('.json')].split('_')
        index['blocks'][f'{bx}_{bz}'] = {'edges': ne, 'parking': npk, 'bytes': size, 'skipped': skipped}
        tot += size
    if not args:
        (OUT / 'index.json').write_text(json.dumps(index, separators=(',', ':')))
    print(f'{len(paths)} block, {sum(b["edges"] for b in index["blocks"].values())} kanter, '
          f'{sum(b["parking"] for b in index["blocks"].values())} parkeringar, {tot / 1e6:.1f} MB i {OUT}')
    print('under jord:', sum(b['skipped']['underground'] for b in index['blocks'].values()),
          'ytor:', sum(b['skipped']['area'] for b in index['blocks'].values()))


if __name__ == '__main__':
    main()
