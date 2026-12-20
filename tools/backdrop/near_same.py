"""Two builds of the near layer compared chunk by chunk as multisets of whole triangles: every corner's stored position,
uvs and colour, as the integers in the file. The judge of build_near.py pack with KEEP (the kept chunks must come out
the same):

    (cd web && node scripts/near_dump.mjs <a>/near.glb <a>/dump && node scripts/near_dump.mjs <b>/near.glb <b>/dump)
    python3 -I tools/backdrop/near_same.py <a>/dump <b>/dump
"""
import json, sys
import numpy as np
A, B = sys.argv[1], sys.argv[2]
ma, mb = json.load(open(A + '/meta.json')), json.load(open(B + '/meta.json'))


def recs(d, name):
    q = np.fromfile(f'{d}/{name}.q.bin', np.uint16).reshape(-1, 3, 3)
    u = np.fromfile(f'{d}/{name}.u.bin', np.uint16).reshape(-1, 3, 4)
    c = np.fromfile(f'{d}/{name}.c.bin', np.uint8).reshape(-1, 3, 4)
    r = np.concatenate([q, u, c.astype(np.uint16)], 2).astype(np.int64)     # (n, 3, 11)
    # each triangle turned to the smallest of its three turns, as one row of 33 numbers
    rots = np.stack([np.roll(r, -k, axis=1).reshape(len(r), -1) for k in range(3)], 1)       # (n, 3, 33)
    out = rots[:, 0].copy()
    for k in (1, 2):
        b = rots[:, k]
        diff = b != out
        first = diff.argmax(1)
        rows = np.arange(len(r))
        less = diff.any(1) & (b[rows, first] < out[rows, first])
        out[less] = b[less]
    order = np.lexsort(out.T[::-1])
    return out[order]


same, differ = [], []
for name in sorted(set(ma) | set(mb)):
    if name not in ma or name not in mb:
        differ.append((name, 'saknas'))
        continue
    a, b = recs(A, name), recs(B, name)
    if a.shape == b.shape and np.array_equal(a, b):
        same.append(name)
    else:
        n = int((a != b).any(1).sum()) if a.shape == b.shape else -1
        differ.append((name, f'{len(a)} mot {len(b)} trianglar' + (f', {n} rader skiljer' if n >= 0 else '')))
print(f'{len(same)} delar lika i varje triangel (läge, uv0, uv1, färg, som lagrade heltal): {sum(ma[n]["triangles"] for n in same)} trianglar')
for d in differ:
    print('skiljer:', *d)
