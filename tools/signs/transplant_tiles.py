"""Take a few tiles' signs from another build of signs.json + signs.bin into the committed one.

    python3 -I tools/signs/transplant_tiles.py <dir with the new build> <dir with a build by the old rule> [DRY=1]

For when build_signs.py's rule has changed but its inputs here are not those of the committed build (2026-12-14:
blender/cache/tunnelbanan.json is not on this machine, so a full build drops the station's boards and moves four
plates by it, and the built facades have changed under one number and one board). The second directory is a
build with the same inputs and the rule as it was: the tiles where the two builds differ are the rule's doing.
Each such tile is taken over whole, but only if the old-rule build gives the committed tile byte for byte (the
proof that this machine's inputs are the committed build's there); otherwise the script stops. The entries of
those tiles in signs, numbers and shops are taken with them. Run tools/dressing/pipes_off_signs.py afterwards.
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DST = os.path.join(ROOT, 'web', 'public', 'assets', 'city', 'signs')
NEW, OLD = sys.argv[1], sys.argv[2]
DRY = os.environ.get('DRY') == '1'
ARR = (('position', 4), ('uv', 2), ('color', 1), ('light', 1), ('index', 2))


def load(d):
    j = json.load(open(os.path.join(d, 'signs.json')))
    return j, open(os.path.join(d, j['bin']), 'rb').read()


def blobs(j, data, tid):
    t = j['tiles'].get(tid)
    return None if t is None else [data[t[k][0]:t[k][0] + t[k][1] * size] for k, size in ARR]


C, cbin = load(DST)
N, nbin = load(NEW)
O, obin = load(OLD)
changed = sorted(t for t in set(N['tiles']) | set(O['tiles']) if blobs(N, nbin, t) != blobs(O, obin, t))
bad = [t for t in changed if blobs(O, obin, t) != blobs(C, cbin, t)]
print('tiles the rule changes:', ' '.join(changed) or 'none')
if bad:
    raise SystemExit('the old-rule build does not give the committed tile for: ' + ' '.join(bad))
take = set(changed)
out, off, tiles = [], 0, {}
for tid in sorted(set(C['tiles']) | take):
    src, data = (N, nbin) if tid in take else (C, cbin)
    if tid not in src['tiles']:
        continue
    ent = dict(src['tiles'][tid])
    for (k, size), b in zip(ARR, blobs(src, data, tid)):
        ent[k] = [off, ent[k][1]]
        pad = (-len(b)) % 4
        out.append(b + b'\0' * pad)
        off += len(b) + pad
    tiles[tid] = ent
moved = []
for key in ('signs', 'numbers', 'shops'):
    # entries are in build order in both: the same index is the same thing (checked by its name)
    assert len(C[key]) == len(N[key]), key
    ident = lambda e: (e.get('id'), e.get('name'), e.get('osm_node'), e.get('street'), e.get('number'))
    for i, (a, b) in enumerate(zip(C[key], N[key])):
        assert ident(a) == ident(b), (key, i, ident(a), ident(b))
        if (a.get('tile') in take or b.get('tile') in take) and a != b:
            moved.append((key, a.get('id') or a.get('name') or a.get('number'), a.get('pos'), b.get('pos')))
            C[key][i] = b
for m in moved:
    print('  ', *m)
C['tiles'] = tiles
if 'totals' in C and 'triangles' in C['totals']:
    C['totals']['triangles'] = sum(t['triangles'] for t in tiles.values())
if 'totals' in C and 'bytes' in C['totals']:
    C['totals']['bytes'] = off
print(len(take), 'tiles and', len(moved), 'entries taken;', off, 'bytes' + (' (dry run, nothing written)' if DRY else ''))
if not DRY:
    with open(os.path.join(DST, C['bin']), 'wb') as f:
        for b in out:
            f.write(b)
    with open(os.path.join(DST, 'signs.json'), 'w') as f:
        json.dump(C, f, ensure_ascii=False, separators=(',', ':'))
