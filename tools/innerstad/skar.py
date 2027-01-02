#!/usr/bin/env python3
"""Cut region folders into bits (docs/innerstad-motor.md, avsnitt 3).

A region folder is what tools/slice/build_region.py writes: city.json, nav.png, terrain.json and
terrain.bin, and optionally curb.png with sidewalks.json, things.json, dressing.json, signs/.
Any number of them, in the order of ownership at the seams (hand-built first), become one bit set:

    python3 tools/innerstad/skar.py --set gamla_stan web/public/assets/city
    python3 tools/innerstad/skar.py --set innerstaden web/public/assets/city web/public/assets/regions/skeppsholmen

    src_assets/innerstad/world/bitar/<set>/
        index.json            the world: its extent, its regions, its blocks
        nav/b<bx>_<bz>.bin    a pack per block (16 x 16 bits): per bit the mask, and the area labels
        mark/b<bx>_<bz>.bin   a pack per block: per bit the ground, house level and cover, and the kerb
        liv/b<bx>_<bz>.json   the lists per bit (walls, zones, people, streets, things ...)
        varld.json            the set's city.json, merged (what ?varld=1 reads until the lists stream)

The grids: a bit (i, j) covers x from 64 i and z from 64 j; nav cells 0.25 m, terrain cells 1 m,
kerb cells 0.5 m, all from the frame's origin. A region whose grids are off them is refused
(nothing is resampled: the cut is a copy). Check the result with tools/innerstad/skar_kontroll.py.
"""
import argparse, json, os, struct, sys, time, zlib
import numpy as np
from PIL import Image
from scipy import ndimage

NC = 256            # nav cells a bit (0.25 m)
MC = 64             # terrain cells a bit (1 m)
CC = 128            # kerb cells a bit (0.5 m)
LABEL_BITS = [1, 2, 4, 8]   # the walker bits the engine labels (web/src/nav.js BITS)
MAGIC = 0x54494244  # 'DBIT'
VERSION = 1
KIND_NAV, KIND_MARK = 1, 2
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
# the frame and the grids are the world's (tools/innerstad/world.py): a bit is 64 m, a block 16 x 16 bits, and bit
# (i, j) is the square a hand-built region calls tile t<i>_<j>
sys.path.insert(0, HERE)
import world as WORLD  # noqa: E402
BIT = int(WORLD.BIT)            # m
BLOCK = WORLD.BLOCK_BITS        # bits
assert BIT == WORLD.BIT and NC * 0.25 == BIT and MC * 1.0 == BIT and CC * 0.5 == BIT and BLOCK * BIT == WORLD.BLOCK
OUT = os.path.join(ROOT, 'src_assets', 'innerstad', 'world', 'bitar')
Image.MAX_IMAGE_PIXELS = None


def on_grid(v, step):
    q = v / step
    return abs(q - round(q)) < 1e-9


class Region:
    def __init__(self, path, order):
        self.path = os.path.abspath(path)
        self.order = order
        self.city = json.load(open(os.path.join(self.path, 'city.json')))
        self.id = self.city.get('region') or ('gamla_stan' if os.path.basename(self.path) == 'city' else os.path.basename(self.path))
        rel = None
        pub = os.path.join(ROOT, 'web', 'public') + os.sep
        wld = os.path.join(ROOT, 'src_assets', 'innerstad', 'world') + os.sep
        real = os.path.realpath(self.path) + os.sep
        if real.startswith(os.path.realpath(pub) + os.sep):
            rel = '/' + os.path.relpath(real, os.path.realpath(pub)).replace(os.sep, '/') + '/'
        elif real.startswith(os.path.realpath(wld) + os.sep):
            rel = '/assets/world/' + os.path.relpath(real, os.path.realpath(wld)).replace(os.sep, '/') + '/'
        if rel is None:
            sys.exit(f'{path}: not under web/public or src_assets/innerstad/world, the game cannot reach it')
        self.base = rel
        nv = self.city['nav']
        if abs(nv['cell'] - 0.25) > 1e-12 or not on_grid(nv['origin'][0], 0.25) or not on_grid(nv['origin'][1], 0.25):
            sys.exit(f'{self.id}: the nav grid is off the 0.25 m grid of the frame (origin {nv["origin"]}, cell {nv["cell"]})')
        self.nav = np.array(Image.open(os.path.join(self.path, nv.get('png') or 'nav.png')))
        if self.nav.ndim == 3:
            self.nav = self.nav[:, :, 0]
        self.nav = np.ascontiguousarray(self.nav, dtype=np.uint8)
        if self.nav.shape != (nv['h'], nv['w']):
            sys.exit(f'{self.id}: nav.png is {self.nav.shape}, city.json says {(nv["h"], nv["w"])}')
        self.nc0 = round(nv['origin'][0] / 0.25)   # the nav's first column and row in world cells
        self.nr0 = round(nv['origin'][1] / 0.25)
        self.terr = None
        tp = os.path.join(self.path, 'terrain.json')
        if os.path.exists(tp):
            tm = json.load(open(tp))
            if abs(tm['cell'] - 1.0) > 1e-12 or not on_grid(tm['x0'], 1) or not on_grid(tm['z0'], 1):
                sys.exit(f'{self.id}: the terrain grid is off the 1 m grid of the frame')
            raw = np.fromfile(os.path.join(self.path, tm['bin']), dtype='<u2').reshape(tm['h'], tm['w'], 2)
            # the numbers web/src/terrain.js loadTerrain makes: raw * scale + offset in doubles, kept as Float32
            f = (raw.astype(np.float64) * tm['scale'] + tm['offset']).astype(np.float32)
            self.terr = {'meta': tm, 'base': np.ascontiguousarray(f[:, :, 0]), 'top': np.ascontiguousarray(f[:, :, 1]), 'c0': round(tm['x0']), 'r0': round(tm['z0'])}
        self.curb = None
        sw = os.path.join(self.path, 'sidewalks.json')
        self.sidewalks = json.load(open(sw)) if os.path.exists(sw) else None
        if self.sidewalks and self.sidewalks.get('sdf'):
            s = self.sidewalks['sdf']
            if abs(s['cell'] - 0.5) > 1e-12 or not on_grid(s['x0'], 0.5) or not on_grid(s['z0'], 0.5):
                sys.exit(f'{self.id}: the kerb grid is off the 0.5 m grid of the frame')
            c = np.array(Image.open(os.path.join(self.path, s['file'])))
            if c.ndim == 3:
                c = c[:, :, 0]
            self.curb = {'meta': s, 'v': np.ascontiguousarray(c, dtype=np.uint8), 'c0': round(s['x0'] / 0.5), 'r0': round(s['z0'] / 0.5), 'kerb_h': self.sidewalks.get('kerb_h', 0)}
        opt = lambda name: json.load(open(os.path.join(self.path, name))) if os.path.exists(os.path.join(self.path, name)) else None
        self.things = opt('things.json')
        self.dressing = opt('dressing.json')
        self.signs = opt('signs/signs.json')
        mp = os.path.join(self.path, 'manifest.json')
        self.manifest = {'built': None, 'mtime': None}
        if os.path.exists(mp):
            try:
                self.manifest['built'] = json.load(open(mp)).get('built')
            except ValueError:
                pass
            self.manifest['mtime'] = time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(os.path.getmtime(mp)))
        # (what the cut read, to tell a stale cut by: skar_kontroll.py holds these against the disk)
        for key, f in (('city', 'city.json'), ('nav', nv.get('png') or 'nav.png')):
            self.manifest[key] = time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(os.path.getmtime(os.path.join(self.path, f))))
        self.has = {
            'houseLevels': os.path.exists(os.path.join(self.path, 'terrain_houses.json')),
            'dressing': self.dressing is not None and self.sidewalks is not None,
            'pvs': os.path.exists(os.path.join(self.path, 'pvs', 'index.json')),
            'things': self.things is not None,
            'signs': self.signs is not None,
        }

    def walk(self, x, z):
        """Her bit of the mask at the places (arrays of metres): False outside the region's grid."""
        c = np.floor(np.asarray(x) / 0.25).astype(np.int64) - self.nc0
        r = np.floor(np.asarray(z) / 0.25).astype(np.int64) - self.nr0
        ok = (c >= 0) & (r >= 0) & (c < self.nav.shape[1]) & (r < self.nav.shape[0])
        out = np.zeros(c.shape, bool)
        out[ok] = (self.nav[r[ok], c[ok]] & 1) > 0
        return out

    # the rectangles in world cells: (c0, r0, c1, r1), c1 and r1 exclusive
    def nav_rect(self):
        return (self.nc0, self.nr0, self.nc0 + self.nav.shape[1], self.nr0 + self.nav.shape[0])

    def terr_rect(self):
        t = self.terr
        return (t['c0'], t['r0'], t['c0'] + t['base'].shape[1], t['r0'] + t['base'].shape[0]) if t else None

    def curb_rect(self):
        c = self.curb
        return (c['c0'], c['r0'], c['c0'] + c['v'].shape[1], c['r0'] + c['v'].shape[0]) if c else None


def overlap(rect, c0, r0, n):
    """The part of `rect` inside the square of n cells at (c0, r0): slices into the square and into the source, or None."""
    if rect is None:
        return None
    a0, b0, a1, b1 = max(rect[0], c0), max(rect[1], r0), min(rect[2], c0 + n), min(rect[3], r0 + n)
    if a1 <= a0 or b1 <= b0:
        return None
    return (slice(b0 - r0, b1 - r0), slice(a0 - c0, a1 - c0)), (slice(b0 - rect[1], b1 - rect[1]), slice(a0 - rect[0], a1 - rect[0]))


def block_nav(regions, bx, bz):
    """The block's mask: per cell the first region (in order) where it is not 0. Also which bits any region's grid reaches."""
    n = NC * BLOCK
    m = np.zeros((n, n), np.uint8)
    have = np.zeros((BLOCK, BLOCK), bool)
    for R in regions:
        ov = overlap(R.nav_rect(), bx * n, bz * n, n)
        if not ov:
            continue
        dst, src = ov
        part = m[dst]
        s = R.nav[src]
        np.copyto(part, s, where=(part == 0))
        have[dst[0].start // NC:(dst[0].stop - 1) // NC + 1, dst[1].start // NC:(dst[1].stop - 1) // NC + 1] = True
    return m, have


def block_mark(regions, bx, bz, extent):
    """Ground, house level and cover (region order + 1, 0: none) at 1 m, the kerb's field at 0.5 m, and which bits have any.
    A cell no region's height model reaches holds the nearest cell of the nearest region's model: what the game's
    texture gave there when it held one region and clamped at its edge (the quays and bridge ends beyond the model).
    The cover stays 0 there. Every bit of the extent has a record, so the window never reads a hole as a valley."""
    n = MC * BLOCK
    base = np.zeros((n, n), np.float32)
    top = np.zeros((n, n), np.float32)
    cover = np.zeros((n, n), np.uint8)
    have = np.zeros((BLOCK, BLOCK), bool)
    for R in regions:
        ov = overlap(R.terr_rect(), bx * n, bz * n, n)
        if not ov:
            continue
        dst, src = ov
        free = cover[dst] == 0
        np.copyto(base[dst], R.terr['base'][src], where=free)
        np.copyto(top[dst], R.terr['top'][src], where=free)
        cover[dst][free] = R.order + 1
    with_terr = [R for R in regions if R.terr]
    if with_terr:
        out = cover == 0
        if out.any():
            zz, xx = np.nonzero(out)
            X, Z = xx + bx * n, zz + bz * n
            best = np.full(len(X), np.inf)
            for R in with_terr:
                c0, r0, c1, r1 = R.terr_rect()
                cx, cz = np.clip(X, c0, c1 - 1), np.clip(Z, r0, r1 - 1)
                d = (X - cx).astype(np.float64) ** 2 + (Z - cz).astype(np.float64) ** 2
                near = d < best
                best[near] = d[near]
                base[zz[near], xx[near]] = R.terr['base'][cz[near] - r0, cx[near] - c0]
                top[zz[near], xx[near]] = R.terr['top'][cz[near] - r0, cx[near] - c0]
        lo_i, lo_j, hi_i, hi_j = extent
        for bj in range(BLOCK):
            for bi in range(BLOCK):
                have[bj, bi] = lo_i <= bx * BLOCK + bi < hi_i and lo_j <= bz * BLOCK + bj < hi_j
    k = CC * BLOCK
    curb = np.zeros((k, k), np.uint8)
    ccov = np.zeros((k, k), bool)
    for R in regions:
        ov = overlap(R.curb_rect(), bx * k, bz * k, k)
        if not ov:
            continue
        dst, src = ov
        free = ~ccov[dst]
        np.copyto(curb[dst], R.curb['v'][src], where=free)
        ccov[dst] = True
        have[dst[0].start // CC:(dst[0].stop - 1) // CC + 1, dst[1].start // CC:(dst[1].stop - 1) // CC + 1] = True
    return base, top, cover, curb, have


FOUR = ndimage.generate_binary_structure(2, 1)   # 4 neighbours, as CityNav._label


def label_block(m, bit):
    lab, n = ndimage.label((m & bit) != 0, structure=FOUR)
    return lab, n


class Union:
    def __init__(self, n):
        self.p = np.arange(n, dtype=np.int64)

    def find(self, a):
        p = self.p
        while p[a] != a:
            p[a] = p[p[a]]
            a = p[a]
        return a

    def join(self, a, b):
        a, b = self.find(a), self.find(b)
        if a != b:
            if a < b:
                self.p[b] = a
            else:
                self.p[a] = b


def pack(kind, bx, bz, tables):
    """tables: each 256 entries (bytes or None), row-major (bj, bi); every entry is one zlib stream of its own,
    so a reader inflates only what it needs (the mask without the labels, the ground without the kerb)."""
    head = struct.pack('<IIIiiI', MAGIC, VERSION, kind, bx, bz, len(tables))
    zs = [[zlib.compress(r, 9) if r is not None else None for r in t] for t in tables]
    off = len(head) + 8 * 256 * len(tables)
    table = b''
    for t in zs:
        for z in t:
            if z is None:
                table += struct.pack('<II', 0, 0)
            else:
                table += struct.pack('<II', off, len(z))
                off += len(z)
    return head + table + b''.join(z for t in zs for z in t if z is not None)


def label_record(labs):
    """labs: per label bit the world's label per cell (int64, -1: none), 256 x 256. Per bit the cell's local number
    (a byte, 255: none; two bytes and 65535 where the bit has more than 254 areas) and the palette to the world's."""
    parts = [struct.pack('<I', len(labs))]
    pals, locs = [], []
    for g in labs:
        u = np.unique(g[g >= 0])
        wide = 1 if len(u) > 254 else 0
        loc = np.searchsorted(u, g).astype(np.uint16 if wide else np.uint8)
        loc[g < 0] = 0xffff if wide else 0xff
        pals.append(u.astype('<u4'))
        locs.append(loc.astype('<u2') if wide else loc)
        parts.append(struct.pack('<II', len(u), wide))
    for p in pals:
        parts.append(p.tobytes())
    for l in locs:
        parts.append(l.tobytes())
    return b''.join(parts)


def ground_record(base, top, cover):
    return base.astype('<f4').tobytes() + top.astype('<f4').tobytes() + cover.tobytes()


bit_of = WORLD.bit_of


def seg_bits(x1, z1, x2, z2):
    """Every bit a segment passes (sampled every 4 m, and its ends)."""
    n = max(1, int(np.ceil(np.hypot(x2 - x1, z2 - z1) / 4)))
    out = []
    for s in range(n + 1):
        b = bit_of(x1 + (x2 - x1) * s / n, z1 + (z2 - z1) * s / n)
        if b not in out:
            out.append(b)
    return out


def cut_lists(regions):
    """The lists per bit: {(i, j): {...}}. Every item carries its region's order and its index there, so the
    whole can be put together again (skar_kontroll.py) and a wall keeps its identity across bits."""
    bits = {}
    at = lambda b: bits.setdefault(b, {})
    add = lambda b, key, item: at(b).setdefault(key, []).append(item)
    for R in regions:
        c, r = R.city, R.order
        for i, w in enumerate(c.get('walls', [])):
            for b in seg_bits(*w[:4]):
                add(b, 'walls', [r, i, *w])
        names = c.get('boundary_names', [])
        for i, w in enumerate(c.get('boundary', [])):
            for b in seg_bits(*w[:4]):
                add(b, 'boundary', [r, i, names[i] if i < len(names) else '', *w])
        sp = c.get('spawn', {})
        for i, z in enumerate(sp.get('dino_zones', [])):
            add(bit_of(*z['pos']), 'zones', [r, i, z])
        for i, p in enumerate(sp.get('people', [])):
            add(bit_of(*p['pos']), 'people', [r, i, p])
        for i, s in enumerate(c.get('star_spots', [])):
            add(bit_of(s['pos'][0], s['pos'][2]), 'stars', [r, i, s])
        for i, s in enumerate(c.get('solids', [])):
            add(bit_of(s[0], s[1]), 'solids', [r, i, s])
        for i, it in enumerate(c.get('interiors', [])):
            poly = it.get('poly') or [[0, 0]]
            add(bit_of(sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly)), 'interiors', [r, i, it])
        # a street's points in runs, each run within one bit: [region, street, first point, points, widths]
        for i, st in enumerate(c.get('streets', [])):
            pl, ws = st.get('polyline', []), st.get('widths') or []
            run, first, cur = [], 0, None
            for k, p in enumerate(pl):
                b = bit_of(p[0], p[1])
                if b != cur and run:
                    add(cur, 'streets', [r, i, first, run, ws[first:first + len(run)]])
                    run, first = [], k
                cur = b
                run.append(p)
            if run:
                add(cur, 'streets', [r, i, first, run, ws[first:first + len(run)]])
        if R.things:
            for i, bx in enumerate(R.things.get('boxes', [])):
                add(bit_of(bx[0], bx[1]), 'things', [r, i, bx])
        # what is already keyed by tile (a tile is a bit): the dressing, the pavements, the signs
        for name, src in (('dressing', R.dressing), ('sidewalks', R.sidewalks), ('signs', R.signs)):
            for tid, v in ((src or {}).get('tiles') or {}).items():
                i, j = tid[1:].split('_')
                add((int(i), int(j)), name, [r, tid, v])
    return bits


SEAM_STEP = 0.25    # m between the places tried along a boundary segment
SEAM_SIDE = 0.75    # m to each side of the segment where the masks are read
SEAM_MIN = 0.5      # m: a shorter opening is not made, a shorter piece left between two openings goes with them


def open_boundary(regions):
    """Each region's boundary with the seams opened: a piece of a segment goes where she can walk on both sides of it
    in the world's mask and another region than the segment's own has walkable ground at one of the sides (a fence
    or a quay inside one region has only its own ground round it and stays). Returns per region the segments and
    their names, and what was opened: [{region, name, at: [x, z], m}]."""
    out, opened = [], []
    for R in regions:
        segs, names = [], []
        own_names = R.city.get('boundary_names') or []
        for i, w in enumerate(R.city.get('boundary', [])):
            name = own_names[i] if i < len(own_names) else ''
            x1, z1, x2, z2 = w[:4]
            L = float(np.hypot(x2 - x1, z2 - z1))
            n = max(1, int(np.ceil(L / SEAM_STEP)))
            if L < 1e-6:
                segs.append(w); names.append(name)
                continue
            t = (np.arange(n) + 0.5) / n
            px, pz = x1 + (x2 - x1) * t, z1 + (z2 - z1) * t
            nx, nz = -(z2 - z1) / L * SEAM_SIDE, (x2 - x1) / L * SEAM_SIDE
            a = [(px + nx, pz + nz), (px - nx, pz - nz)]
            any_a = np.zeros(n, bool); any_b = np.zeros(n, bool); other = np.zeros(n, bool)
            for Q in regions:
                wa, wb = Q.walk(*a[0]), Q.walk(*a[1])
                any_a |= wa; any_b |= wb
                if Q is not R:
                    other |= wa | wb
            op = any_a & any_b & other
            if not op.any():
                segs.append(w); names.append(name)
                continue
            # runs of opened places; short openings close, short pieces between openings open
            runs, k = [], 0
            while k < n:
                q = k
                while q < n and op[q] == op[k]:
                    q += 1
                runs.append([bool(op[k]), k, q])
                k = q
            for r in runs:
                if r[0] and (r[2] - r[1]) * L / n < SEAM_MIN:
                    r[0] = False
            for j, r in enumerate(runs):
                if not r[0] and 0 < j < len(runs) - 1 and runs[j - 1][0] and runs[j + 1][0] and (r[2] - r[1]) * L / n < SEAM_MIN:
                    r[0] = True
            merged = []
            for r in runs:
                if merged and merged[-1][0] == r[0]:
                    merged[-1][2] = r[2]
                else:
                    merged.append(list(r))
            for on, k0, k1 in merged:
                t0, t1 = k0 / n, k1 / n
                if on:
                    tm = (t0 + t1) / 2
                    opened.append({'region': R.id, 'name': name, 'at': [round(x1 + (x2 - x1) * tm, 2), round(z1 + (z2 - z1) * tm, 2)], 'm': round((t1 - t0) * L, 2)})
                else:
                    segs.append([round(x1 + (x2 - x1) * t0, 3), round(z1 + (z2 - z1) * t0, 3), round(x1 + (x2 - x1) * t1, 3), round(z1 + (z2 - z1) * t1, 3), *w[4:]])
                    names.append(name)
        out.append((segs, names))
    return out, opened


def merged_city(regions, name, extent):
    """The set's city.json: the regions' lists joined, the street facades first (wall_groups.street stays a limit)."""
    out = {'frame': regions[0].city.get('frame'), 'city': True, 'region': name, 'regions': [R.id for R in regions]}
    street, rest, house, wmap = [], [], [], []
    for R in regions:
        n = (R.city.get('wall_groups') or {}).get('street', len(R.city['walls']))
        street.append(R.city['walls'][:n])
        rest.append(R.city['walls'][n:])
        wh = R.city.get('wall_house') or []
        house += list(wh[:n]) + [0] * (n - len(wh[:n]))
    ns = sum(len(s) for s in street)
    o_s, o_r = 0, ns
    for R, s, t in zip(regions, street, rest):
        wmap.append(lambda i, n=len(s), a=o_s, b=o_r: a + i if i < n else b + i - n)
        o_s += len(s)
        o_r += len(t)
    out['walls'] = [w for s in street for w in s] + [w for t in rest for w in t]
    out['wall_house'] = house
    out['wall_groups'] = {'street': ns, 'note': 'walls[0:street] are every region\'s street facades, region by region; then the regions\' other walls'}
    out['photo_walls'] = [wmap[k](i) for k, R in enumerate(regions) for i in R.city.get('photo_walls', [])]
    cat = lambda key: [x for R in regions for x in R.city.get(key, [])]
    for key in ('walkable', 'star_spots', 'interiors', 'streets', 'buildings', 'solids', 'trees'):
        out[key] = cat(key)
    bnd, opened = open_boundary(regions)
    out['boundary'] = [w for segs, _ in bnd for w in segs]
    out['boundary_names'] = [n for _, names in bnd for n in names]
    out['seams'] = opened
    ids = [it['id'] for it in out['interiors']]
    dup = sorted({i for i in ids if ids.count(i) > 1})
    if dup:
        sys.exit(f'rooms with the same id in two regions: {dup}')
    xs = [v for R in regions for v in (R.city.get('bounds', {}).get('min', [0, 0])[0], R.city.get('bounds', {}).get('max', [0, 0])[0])]
    zs = [v for R in regions for v in (R.city.get('bounds', {}).get('min', [0, 0])[-1], R.city.get('bounds', {}).get('max', [0, 0])[-1])]
    out['bounds'] = {'min': [min(xs), min(zs)], 'max': [max(xs), max(zs)]}
    bits, radius = {}, {}
    for R in regions:
        bits.update(R.city['nav'].get('bits', {}))
        radius.update(R.city['nav'].get('radius', {}))
    i0, j0, i1, j1 = extent
    out['nav'] = {'cell': 0.25, 'origin': [i0 * BIT, j0 * BIT], 'w': (i1 - i0) * NC, 'h': (j1 - j0) * NC, 'bits': bits, 'radius': radius}
    sp0 = regions[0].city.get('spawn', {})
    out['spawn'] = {
        'hero': sp0.get('hero'), 'dinos': sp0.get('dinos', []),
        'dino_zones': [z for R in regions for z in R.city.get('spawn', {}).get('dino_zones', [])],
        'people': [p for R in regions for p in R.city.get('spawn', {}).get('people', [])],
    }
    tiles = []
    for R in regions:
        for t in R.city.get('tiles', {}).get('list', []):
            tiles.append({**t, 'region': R.id})
    out['tiles'] = {'size': BIT, 'list': tiles}
    out['source'] = '; '.join(dict.fromkeys(R.city.get('source', '') for R in regions)) + '; merged by tools/innerstad/skar.py'
    return out


def world_regions():
    """The world's regions as they lie on disk: the hand-built islands first (they own the seams), then the blocks."""
    wld = os.path.join(ROOT, 'src_assets', 'innerstad', 'world')
    # (a block without its manifest is being built: the build writes the manifest last)
    blocks = sorted(d for d in os.listdir(wld) if d.startswith('block_') and all(os.path.exists(os.path.join(wld, d, f)) for f in ('city.json', 'nav.png', 'manifest.json')))
    return [os.path.join(ROOT, 'web', 'public', 'assets', 'city'), os.path.join(ROOT, 'web', 'public', 'assets', 'regions', 'skeppsholmen')] + [os.path.join(wld, d) for d in blocks]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--set', help='the bit set\'s name (its folder under bitar/)')
    ap.add_argument('--varld', action='store_true', help='the world\'s set "innerstaden": the two hand-built islands and every block on disk (world/block_*), in that order')
    ap.add_argument('--out', default=OUT)
    ap.add_argument('regions', nargs='*', help='region folders, the owner at a seam first')
    a = ap.parse_args()
    if a.varld:
        a.set = a.set or 'innerstaden'
        a.regions = world_regions()
    if not a.set or not a.regions:
        ap.error('give --set and the region folders, or --varld')
    t0 = time.time()
    regions = [Region(p, k) for k, p in enumerate(a.regions)]
    out = os.path.join(a.out, a.set)
    for sub in ('nav', 'mark', 'liv'):
        os.makedirs(os.path.join(out, sub), exist_ok=True)
        for f in os.listdir(os.path.join(out, sub)):
            os.remove(os.path.join(out, sub, f))

    # the extent in bits: everything any region's grids or tiles reach
    lo_i = lo_j = 10 ** 9
    hi_i = hi_j = -10 ** 9
    for R in regions:
        rects = [(R.nav_rect(), 0.25)] + ([(R.terr_rect(), 1.0)] if R.terr else []) + ([(R.curb_rect(), 0.5)] if R.curb else [])
        for (c0, r0, c1, r1), cell in rects:
            lo_i = min(lo_i, int(np.floor(c0 * cell / BIT))); lo_j = min(lo_j, int(np.floor(r0 * cell / BIT)))
            hi_i = max(hi_i, int(np.ceil(c1 * cell / BIT))); hi_j = max(hi_j, int(np.ceil(r1 * cell / BIT)))
        for t in R.city.get('tiles', {}).get('list', []):
            lo_i, lo_j, hi_i, hi_j = min(lo_i, t['i']), min(lo_j, t['j']), max(hi_i, t['i'] + 1), max(hi_j, t['j'] + 1)
    extent = (lo_i, lo_j, hi_i, hi_j)
    blocks = [(bx, bz) for bz in range(lo_j // BLOCK, (hi_j - 1) // BLOCK + 1) for bx in range(lo_i // BLOCK, (hi_i - 1) // BLOCK + 1)]

    # pass 1: the labels' numbers along every block's edges, joined across the blocks
    n = NC * BLOCK
    counts, edges, offs = {}, {}, {}
    tot = {b: 0 for b in LABEL_BITS}
    for (bx, bz) in blocks:
        m, have = block_nav(regions, bx, bz)
        for bit in LABEL_BITS:
            lab, k = label_block(m, bit)
            counts[(bx, bz, bit)] = k
            offs[(bx, bz, bit)] = tot[bit]
            tot[bit] += k
            edges[(bx, bz, bit)] = (lab[0].copy(), lab[-1].copy(), lab[:, 0].copy(), lab[:, -1].copy())
    roots = {}
    world_labels = {}
    for bit in LABEL_BITS:
        U = Union(tot[bit])
        for (bx, bz) in blocks:
            top, bot, left, right = edges[(bx, bz, bit)]
            o = offs[(bx, bz, bit)]
            for (nb, mine, theirs_i) in (((bx + 1, bz), right, 2), ((bx, bz + 1), bot, 0)):
                if (nb[0], nb[1], bit) not in edges:
                    continue
                theirs = edges[(nb[0], nb[1], bit)][theirs_i]
                both = (mine > 0) & (theirs > 0)
                if not both.any():
                    continue
                pairs = np.unique(np.stack([mine[both], theirs[both]], 1), axis=0)
                o2 = offs[(nb[0], nb[1], bit)]
                for x, y in pairs:
                    U.join(o + int(x) - 1, o2 + int(y) - 1)
        rt = np.array([U.find(i) for i in range(tot[bit])], dtype=np.int64) if tot[bit] else np.zeros(0, np.int64)
        uniq, inv = np.unique(rt, return_inverse=True)
        roots[bit] = inv.astype(np.int64)            # block label (offset + l - 1) -> the world's number
        world_labels[bit] = int(len(uniq))

    # pass 2: the packs
    index_blocks = {}
    for (bx, bz) in blocks:
        m, have = block_nav(regions, bx, bz)
        labs = []
        for bit in LABEL_BITS:
            lab, k = label_block(m, bit)
            assert k == counts[(bx, bz, bit)]
            lut = np.full(k + 1, -1, np.int64)
            lut[1:] = roots[bit][offs[(bx, bz, bit)]:offs[(bx, bz, bit)] + k]
            labs.append(lut[lab])
        recs, lrecs = [], []
        for bj in range(BLOCK):
            for bi in range(BLOCK):
                gi, gj = bx * BLOCK + bi, bz * BLOCK + bj
                if not have[bj, bi] or not (lo_i <= gi < hi_i and lo_j <= gj < hi_j):
                    recs.append(None); lrecs.append(None)
                    continue
                sl = (slice(bj * NC, (bj + 1) * NC), slice(bi * NC, (bi + 1) * NC))
                recs.append(m[sl].tobytes())
                lrecs.append(label_record([g[sl] for g in labs]))
        entry = {'nav_bits': sum(r is not None for r in recs)}
        if entry['nav_bits']:
            data = pack(KIND_NAV, bx, bz, [recs, lrecs])
            open(os.path.join(out, 'nav', f'b{bx}_{bz}.bin'), 'wb').write(data)
            entry['nav'] = len(data)
        base, top, cover, curb, mhave = block_mark(regions, bx, bz, extent)
        recs, crecs = [], []
        for bj in range(BLOCK):
            for bi in range(BLOCK):
                if not mhave[bj, bi]:
                    recs.append(None); crecs.append(None)
                    continue
                s1 = (slice(bj * MC, (bj + 1) * MC), slice(bi * MC, (bi + 1) * MC))
                s2 = (slice(bj * CC, (bj + 1) * CC), slice(bi * CC, (bi + 1) * CC))
                recs.append(ground_record(base[s1], top[s1], cover[s1]))
                crecs.append(curb[s2].tobytes())
        entry['mark_bits'] = sum(r is not None for r in recs)
        if entry['mark_bits']:
            data = pack(KIND_MARK, bx, bz, [recs, crecs])
            open(os.path.join(out, 'mark', f'b{bx}_{bz}.bin'), 'wb').write(data)
            entry['mark'] = len(data)
        if entry['nav_bits'] or entry['mark_bits']:
            index_blocks[f'{bx}_{bz}'] = entry

    # the lists per bit, a file per block
    lists = cut_lists(regions)
    by_block = {}
    for (i, j), v in lists.items():
        by_block.setdefault((i // BLOCK, j // BLOCK), {})[f'{i}_{j}'] = v
    for (bx, bz), v in by_block.items():
        data = json.dumps({'block': [bx, bz], 'regions': [R.id for R in regions], 'bits': v}, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode()
        open(os.path.join(out, 'liv', f'b{bx}_{bz}.json'), 'wb').write(data)
        index_blocks.setdefault(f'{bx}_{bz}', {})['liv'] = len(data)

    city = merged_city(regions, a.set, extent)
    # allow_nan=False in every file the cut writes: Python would write NaN, which no browser reads; the cut stops instead
    open(os.path.join(out, 'varld.json'), 'w').write(json.dumps(city, ensure_ascii=False, allow_nan=False, separators=(',', ':')))

    index = {
        'v': VERSION, 'set': a.set, 'built': time.strftime('%Y-%m-%d %H:%M'), 'tool': 'tools/innerstad/skar.py',
        'bit': BIT, 'block': BLOCK, 'nav_cell': 0.25, 'mark_cell': 1.0, 'curb_cell': 0.5,
        'extent': {'i0': lo_i, 'j0': lo_j, 'i1': hi_i, 'j1': hi_j},
        'label_bits': LABEL_BITS, 'labels': {str(b): world_labels[b] for b in LABEL_BITS},
        'regions': [{
            'id': R.id, 'base': R.base, 'order': R.order,
            'nav': {'x0': R.nc0 * 0.25, 'z0': R.nr0 * 0.25, 'w': int(R.nav.shape[1]), 'h': int(R.nav.shape[0])},
            'terrain': ({'x0': R.terr['c0'], 'z0': R.terr['r0'], 'w': int(R.terr['base'].shape[1]), 'h': int(R.terr['base'].shape[0]),
                         'scale': R.terr['meta']['scale'], 'offset': R.terr['meta']['offset'], 'source': R.terr['meta'].get('source')} if R.terr else None),
            'curb': ({'kerb_h': R.curb['kerb_h'], 'zero': R.curb['meta'].get('zero'), 'per_m': R.curb['meta'].get('per_m')} if R.curb else None),
            'spawn': R.city.get('spawn', {}).get('hero'),
            'manifest': R.manifest, 'block': (R.city.get('block') or {}).get('box'),
            **R.has,
        } for R in regions],
        'seams': city['seams'],
        'blocks': index_blocks,
    }
    open(os.path.join(out, 'index.json'), 'w').write(json.dumps(index, ensure_ascii=False, allow_nan=False, indent=1))
    size = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(out) for f in fs)
    print(f'{a.set}: {len(regions)} områden, bitar {lo_i}..{hi_i - 1} x {lo_j}..{hi_j - 1}, {len(index_blocks)} block, '
          f'{sum(e.get("nav_bits", 0) for e in index_blocks.values())} navbitar, {sum(e.get("mark_bits", 0) for e in index_blocks.values())} markbitar, '
          f'etiketter {world_labels}, {size / 1e6:.2f} MB, {time.time() - t0:.1f} s -> {out}')
    by = {}
    for o in city['seams']:
        by.setdefault(o['region'], []).append(o)
    for rid, v in by.items():
        print(f'  gränsen öppnad i {rid}: {len(v)} stycken, {sum(o["m"] for o in v):.1f} m; ' + ', '.join(f'{o["m"]:.1f} m vid {o["at"][0]:.0f}, {o["at"][1]:.0f}' for o in sorted(v, key=lambda o: -o['m'])[:6]))
    for R in regions:
        late = R.manifest['mtime'] and R.manifest['city'] > R.manifest['mtime']
        print(f'  {R.id}: manifest byggt {R.manifest["built"]}, filen ändrad {R.manifest["mtime"]}' + (f'; city.json är nyare ({R.manifest["city"]}): bygget pågår, skär om när det är klart' if late else ''))


if __name__ == '__main__':
    main()
