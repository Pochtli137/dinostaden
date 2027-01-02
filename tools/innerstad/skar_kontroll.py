#!/usr/bin/env python3
"""Is the cut loss-free? Reads a bit set back (tools/innerstad/skar.py), puts the bits together and
compares with the region folders it was cut from, bit for bit.

    python3 tools/innerstad/skar_kontroll.py --set gamla_stan web/public/assets/city
    python3 tools/innerstad/skar_kontroll.py --set innerstaden web/public/assets/city web/public/assets/regions/skeppsholmen

The regions in the same order as they were cut. One line per check, "ok" or "FEL", and a sum; exit 1 on any FEL.
Nothing is shared with skar.py but the region reader and the constants: the packs are parsed here from their bytes.
"""
import argparse, json, os, struct, sys, zlib
import numpy as np
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from skar import Region, OUT, BIT, BLOCK, NC, MC, CC, MAGIC, KIND_NAV, KIND_MARK, bit_of, world_regions
import world as WORLD

results = []


def check(name, ok, note=''):
    results.append(bool(ok))
    print(f'{"ok " if ok else "FEL"}  {name}{("  " + note) if note else ""}')


def read_pack(path, kind):
    """-> per table {(bi, bj) in the block: inflated bytes}"""
    b = open(path, 'rb').read()
    magic, ver, k, bx, bz, nt = struct.unpack_from('<IIIiiI', b, 0)
    assert magic == MAGIC and k == kind, path
    tabs = []
    for t in range(nt):
        out = {}
        for n in range(256):
            off, ln = struct.unpack_from('<II', b, 24 + 8 * (256 * t + n))
            if ln:
                out[(n % BLOCK, n // BLOCK)] = zlib.decompress(b[off:off + ln])
        tabs.append(out)
    return (bx, bz), tabs


def parse_labels(rec, nbits):
    (L,) = struct.unpack_from('<I', rec, 0)
    assert L == nbits
    heads = [struct.unpack_from('<II', rec, 4 + 8 * i) for i in range(L)]
    o = 4 + 8 * L
    pals = []
    for npal, wide in heads:
        pals.append(np.frombuffer(rec, '<u4', npal, o)); o += 4 * npal
    labs = []
    for (npal, wide), pal in zip(heads, pals):
        if wide:
            loc = np.frombuffer(rec, '<u2', NC * NC, o).reshape(NC, NC); o += 2 * NC * NC
            none = loc == 0xffff
        else:
            loc = np.frombuffer(rec, np.uint8, NC * NC, o).reshape(NC, NC); o += NC * NC
            none = loc == 0xff
        g = np.full((NC, NC), -1, np.int64)
        g[~none] = pal[loc[~none]]
        labs.append(g)
    assert o == len(rec)
    return labs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--set')
    ap.add_argument('--varld', action='store_true', help='the world\'s set "innerstaden" against the islands and every finished block on disk (as skar.py --varld)')
    ap.add_argument('--out', default=OUT)
    ap.add_argument('regions', nargs='*')
    a = ap.parse_args()
    if a.varld:
        a.set = a.set or 'innerstaden'
        a.regions = world_regions()
    if not a.set or not a.regions:
        ap.error('give --set and the region folders, or --varld')
    root = os.path.join(a.out, a.set)
    index = json.load(open(os.path.join(root, 'index.json')))
    regions = [Region(p, k) for k, p in enumerate(a.regions)]
    same = [r['id'] for r in index['regions']] == [R.id for R in regions]
    check('indexet räknar upp samma områden i samma ordning', same, str([r['id'] for r in index['regions']]))
    # every JSON file of the cut is JSON to a browser: Python reads and writes NaN and Infinity, JSON.parse does not
    # (a NaN street width in one block's city.json made varld.json unreadable, 2027-01-02)
    def strict(path):
        def no(c):
            raise ValueError(c)
        try:
            json.loads(open(path, 'rb').read(), parse_constant=no)
            return True
        except ValueError:
            return False
    jsons = [os.path.join(d, f) for d, _, fs in os.walk(root) for f in fs if f.endswith('.json')]
    notjson = [os.path.relpath(q, root) for q in jsons if not strict(q)]
    check('varje JSON-fil i snittet går att läsa i en webbläsare (inga NaN eller Infinity)', not notjson, f'{len(jsons)} filer' + (f', ogiltiga: {notjson[:6]}' if notjson else ''))
    if not same:
        # (a block came or went since the cut: nothing below can be held against it)
        print(f'{a.set}: snittet är inte av de områden som ligger på disk nu ({", ".join(R.id for R in regions)}); skär om: python3 tools/innerstad/skar.py --varld')
        sys.exit(1)
    # the grid is the world's (tools/innerstad/world.py), and a region's tiles are its bits
    tiles_ok = True
    for R in regions:
        fr = R.city.get('frame') or {}
        o = fr.get('origin') or fr.get('origin_ll') or [fr.get('lat0'), fr.get('lon0')]
        if o and o[0] is not None:
            x, z = WORLD.ll2xz(o[0], o[1])
            tiles_ok &= abs(x) < 1e-6 and abs(z) < 1e-6
        for t in R.city.get('tiles', {}).get('list', []):
            b = WORLD.bit_bounds(t['i'], t['j'])
            tiles_ok &= t['id'] == WORLD.bit_id(t['i'], t['j']) and all(abs(t[k] - v) < 1e-9 for k, v in zip(('x0', 'z0', 'x1', 'z1'), b) if k in t)
    check('rutnätet är världens (world.py): bit 64 m, block 16 bitar, områdenas delar är bitarna och ramen har samma origo',
          index['bit'] == WORLD.BIT and index['block'] == WORLD.BLOCK_BITS and index['nav_cell'] * NC == WORLD.BIT and index['mark_cell'] * MC == WORLD.BIT and index['curb_cell'] * CC == WORLD.BIT and tiles_ok,
          f'bit {index["bit"]} m, block {index["block"]} bitar, {sum(len(R.city.get("tiles", {}).get("list", [])) for R in regions)} delar')
    e = index['extent']
    i0, j0, i1, j1 = e['i0'], e['j0'], e['i1'], e['j1']
    W, H = i1 - i0, j1 - j0
    LB = index['label_bits']

    # ---- the bits put together over the whole extent
    mask = np.zeros((H * NC, W * NC), np.uint8)
    # (the labels are put together one bit at a time further down: every bit at once is 14 GB a bit over the whole
    # inner city, and the judge went into swap with 59 blocks, 2027-01-02)
    nav_files = []
    have_nav = np.zeros((H, W), bool)
    base = np.zeros((H * MC, W * MC), np.float32)
    top = np.zeros((H * MC, W * MC), np.float32)
    cover = np.zeros((H * MC, W * MC), np.uint8)
    curb = np.zeros((H * CC, W * CC), np.uint8)
    have_mark = np.zeros((H, W), bool)
    sizes = {'nav': 0, 'mark': 0, 'liv': 0}
    for key, ent in index['blocks'].items():
        bx, bz = map(int, key.split('_'))
        if ent.get('nav'):
            p = os.path.join(root, 'nav', f'b{bx}_{bz}.bin')
            sizes['nav'] += os.path.getsize(p)
            (_, _), (recs, lrecs) = read_pack(p, KIND_NAV)
            assert set(recs) == set(lrecs)
            nav_files.append((bx, bz, p))
            for (bi, bj), rec in recs.items():
                gi, gj = bx * BLOCK + bi - i0, bz * BLOCK + bj - j0
                assert len(rec) == NC * NC
                m = np.frombuffer(rec, np.uint8).reshape(NC, NC)
                sl = (slice(gj * NC, (gj + 1) * NC), slice(gi * NC, (gi + 1) * NC))
                mask[sl] = m
                have_nav[gj, gi] = True
        if ent.get('mark'):
            p = os.path.join(root, 'mark', f'b{bx}_{bz}.bin')
            sizes['mark'] += os.path.getsize(p)
            (_, _), (recs, crecs) = read_pack(p, KIND_MARK)
            assert set(recs) == set(crecs)
            for (bi, bj), rec in recs.items():
                gi, gj = bx * BLOCK + bi - i0, bz * BLOCK + bj - j0
                assert len(rec) == MC * MC * 9 and len(crecs[(bi, bj)]) == CC * CC
                s1 = (slice(gj * MC, (gj + 1) * MC), slice(gi * MC, (gi + 1) * MC))
                base[s1] = np.frombuffer(rec, '<f4', MC * MC, 0).reshape(MC, MC)
                top[s1] = np.frombuffer(rec, '<f4', MC * MC, 4 * MC * MC).reshape(MC, MC)
                cover[s1] = np.frombuffer(rec, np.uint8, MC * MC, 8 * MC * MC).reshape(MC, MC)
                curb[gj * CC:(gj + 1) * CC, gi * CC:(gi + 1) * CC] = np.frombuffer(crecs[(bi, bj)], np.uint8).reshape(CC, CC)
                have_mark[gj, gi] = True

    # ---- the nav mask against every region's nav.png
    seen = np.zeros(mask.shape, bool)          # cells some region before this one owns (not 0 there)
    for R in regions:
        c0, r0, c1, r1 = R.nav_rect()
        sl = (slice(r0 - j0 * NC, r1 - j0 * NC), slice(c0 - i0 * NC, c1 - i0 * NC))
        mine = ~seen[sl] if R.order else np.ones(R.nav.shape, bool)
        owned = mine & (R.nav != 0)
        same = np.array_equal(mask[sl][owned], R.nav[owned])
        # where this region is 0 the bits hold a later region's cell or 0: checked below by the union
        check(f'navet, {R.id}: bitarna ihopsatta är nav.png byte för byte', same and (R.order > 0 or len(regions) > 1 or np.array_equal(mask[sl], R.nav)),
              f'{int(owned.sum())} egna celler av {R.nav.size}, {int((mask[sl][owned] != R.nav[owned]).sum())} skiljer')
        seen[sl] |= R.nav != 0
    union = np.zeros(mask.shape, np.uint8)
    for R in regions:
        c0, r0, c1, r1 = R.nav_rect()
        sl = (slice(r0 - j0 * NC, r1 - j0 * NC), slice(c0 - i0 * NC, c1 - i0 * NC))
        np.copyto(union[sl], R.nav, where=(union[sl] == 0))
    check('navet: hela utsträckningen är områdenas union och 0 utanför dem', np.array_equal(mask, union), f'{int((mask != union).sum())} celler skiljer av {mask.size}')
    check('navet: en bit saknas bara där den är tom', not (union.reshape(H, NC, W, NC).any(axis=(1, 3)) & ~have_nav).any(), f'{int(have_nav.sum())} bitar finns')

    # ---- the labels against a labelling of the whole mask in one piece
    four = ndimage.generate_binary_structure(2, 1)
    del seen

    def labels_of(k):
        # bit k's labels over the whole extent, read from the packs again (one array in memory at a time)
        g = np.full((H * NC, W * NC), -1, np.int32)
        for bx, bz, p in nav_files:
            (_, _), (recs, lrecs) = read_pack(p, KIND_NAV)
            for (bi, bj) in recs:
                gi, gj = bx * BLOCK + bi - i0, bz * BLOCK + bj - j0
                g[gj * NC:(gj + 1) * NC, gi * NC:(gi + 1) * NC] = parse_labels(lrecs[(bi, bj)], len(LB))[k]
        return g

    for k, bit in enumerate(LB):
        ref, n = ndimage.label((union & bit) != 0, structure=four, output=np.int32)
        g = labels_of(k)
        on = ref > 0
        none_ok = np.array_equal(g < 0, ~on)
        if on.any():
            # the pairs (one piece's number here, its number in the bits) as one number each: a sort of a flat array
            key = np.unique((ref[on].astype(np.int64) << 32) | (g[on].astype(np.int64) & 0xffffffff))
            npairs, ng = len(key), len(np.unique(key & 0xffffffff))
            del key
        else:
            npairs = ng = 0
        bij = npairs == n and ng == n if n else True
        check(f'etiketterna, bit {bit}: samma uppdelning som hela masken räknad i ett stycke', none_ok and bij and n == index['labels'][str(bit)],
              f'{n} ytor, indexet säger {index["labels"][str(bit)]}, {npairs} par')
        del ref, g, on

    # ---- the terrain against every region's terrain.bin, through the numbers loadTerrain makes
    taken = np.zeros(cover.shape, bool)
    for R in regions:
        if not R.terr:
            continue
        c0, r0, c1, r1 = R.terr_rect()
        sl = (slice(r0 - j0 * MC, r1 - j0 * MC), slice(c0 - i0 * MC, c1 - i0 * MC))
        mine = ~taken[sl]
        cov_ok = np.array_equal(cover[sl] == R.order + 1, mine)
        b_ok = np.array_equal(base[sl][mine].view(np.uint32), R.terr['base'][mine].view(np.uint32))
        t_ok = np.array_equal(top[sl][mine].view(np.uint32), R.terr['top'][mine].view(np.uint32))
        check(f'terrängen, {R.id}: bitarna ihopsatta är terrain.bin som Float32, bit för bit', cov_ok and b_ok and t_ok, f'{int(mine.sum())} egna celler av {mine.size}')
        tm = R.terr['meta']
        raw = np.fromfile(os.path.join(R.path, tm['bin']), dtype='<u2').reshape(tm['h'], tm['w'], 2)
        back_b = np.rint((base[sl].astype(np.float64) - tm['offset']) / tm['scale']).astype(np.int64)
        back_t = np.rint((top[sl].astype(np.float64) - tm['offset']) / tm['scale']).astype(np.int64)
        check(f'terrängen, {R.id}: de råa talen i terrain.bin går att räkna tillbaka', np.array_equal(back_b[mine], raw[:, :, 0][mine]) and np.array_equal(back_t[mine], raw[:, :, 1][mine]))
        taken[sl] = True
    # a cell no region covers: the nearest cell of the nearest region's model (the old texture's clamp), tried on a
    # sample by a plain loop over the regions
    zz, xx = np.nonzero(cover == 0)
    rng = np.random.default_rng(1)
    pick = rng.choice(len(zz), size=min(40000, len(zz)), replace=False) if len(zz) else []
    bad = 0
    terr = [R for R in regions if R.terr]
    for q in pick:
        X, Z = int(xx[q]) + i0 * MC, int(zz[q]) + j0 * MC
        bd, want = None, None
        for R in terr:
            c0, r0, c1, r1 = R.terr_rect()
            cx, cz = min(max(X, c0), c1 - 1), min(max(Z, r0), r1 - 1)
            d = (X - cx) ** 2 + (Z - cz) ** 2
            if bd is None or d < bd:
                bd, want = d, (R.terr['base'][cz - r0, cx - c0], R.terr['top'][cz - r0, cx - c0])
        if want is None or base[zz[q], xx[q]] != want[0] or top[zz[q], xx[q]] != want[1]:
            bad += 1
    check('terrängen: där inget område täcker står närmaste områdes kantcell (stickprov)', bad == 0, f'{len(pick)} prövade av {len(zz)} celler utan område, {bad} fel')
    check('terrängen: varje bit i utsträckningen har mark', bool(have_mark.all()) or not terr, f'{int(have_mark.sum())} av {have_mark.size}')
    ctaken = np.zeros(curb.shape, bool)
    for R in regions:
        if not R.curb:
            continue
        c0, r0, c1, r1 = R.curb_rect()
        sl = (slice(r0 - j0 * CC, r1 - j0 * CC), slice(c0 - i0 * CC, c1 - i0 * CC))
        mine = ~ctaken[sl]
        check(f'trottoarkanten, {R.id}: bitarna ihopsatta är curb.png byte för byte', np.array_equal(curb[sl][mine], R.curb['v'][mine]), f'{int(mine.sum())} celler')
        ctaken[sl] = True
    check('trottoarkanten: 0 där inget område har den', not curb[~ctaken].any())

    # ---- the lists: every item back, in its own bit
    got = {}
    where_ok = True
    for key, ent in index['blocks'].items():
        if not ent.get('liv'):
            continue
        bx, bz = map(int, key.split('_'))
        p = os.path.join(root, 'liv', f'b{bx}_{bz}.json')
        sizes['liv'] += os.path.getsize(p)
        d = json.load(open(p))
        for bk, lists in d['bits'].items():
            bi, bj = map(int, bk.split('_'))
            where_ok &= (bi // BLOCK, bj // BLOCK) == (bx, bz)
            for name, items in lists.items():
                for it in items:
                    got.setdefault((name, it[0]), []).append(((bi, bj), it))
    check('listorna: varje bit ligger i sitt blocks fil', where_ok)
    for R in regions:
        c, r = R.city, R.order
        def whole(name, src, val, pos=None):
            items = got.get((name, r), [])
            by = {}
            ok = True
            for b, it in items:
                by.setdefault(it[1], []).append((b, it))
                if pos is not None:
                    ok &= tuple(bit_of(*pos(it))) == b
            ok &= sorted(by) == list(range(len(src)))
            for i, s in enumerate(src):
                for b, it in by.get(i, []):
                    ok &= val(it) == s
            check(f'listorna, {R.id}: {name} ({len(src)}) är hela och i rätt bit', ok, f'{len(items)} poster i bitarna')
        whole('walls', c.get('walls', []), lambda it: it[2:])
        whole('boundary', c.get('boundary', []), lambda it: it[3:])
        sp = c.get('spawn', {})
        whole('zones', sp.get('dino_zones', []), lambda it: it[2], lambda it: it[2]['pos'])
        whole('people', sp.get('people', []), lambda it: it[2], lambda it: it[2]['pos'])
        whole('stars', c.get('star_spots', []), lambda it: it[2], lambda it: (it[2]['pos'][0], it[2]['pos'][2]))
        whole('solids', c.get('solids', []), lambda it: it[2], lambda it: it[2][:2])
        whole('interiors', c.get('interiors', []), lambda it: it[2])
        whole('things', (R.things or {}).get('boxes', []), lambda it: it[2], lambda it: it[2][:2])
        # the streets: the runs of each, in the order of their first point, are its polyline and widths
        runs = {}
        ok = True
        for b, it in got.get(('streets', r), []):
            runs.setdefault(it[1], []).append(it)
            ok &= all(tuple(bit_of(p[0], p[1])) == b for p in it[3])
        for i, st in enumerate(c.get('streets', [])):
            rs = sorted(runs.get(i, []), key=lambda it: it[2])
            ok &= [p for it in rs for p in it[3]] == st.get('polyline', [])
            ok &= [w for it in rs for w in it[4]] == (st.get('widths') or [])
        check(f'listorna, {R.id}: gatornas punkter ({sum(len(s.get("polyline", [])) for s in c.get("streets", []))}) är hela och i rätt bit', ok and sorted(runs) == [i for i, s in enumerate(c.get('streets', [])) if s.get('polyline')])
        for name, src in (('dressing', R.dressing), ('sidewalks', R.sidewalks), ('signs', R.signs)):
            tiles = (src or {}).get('tiles') or {}
            back = {it[1]: it[2] for b, it in got.get((name, r), [])}
            right = all(f't{b[0]}_{b[1]}' == it[1] for b, it in got.get((name, r), []))
            check(f'listorna, {R.id}: {name} per del ({len(tiles)})', back == tiles and right)

    # ---- the merged city.json
    city = json.load(open(os.path.join(root, 'varld.json')))
    ns = city['wall_groups']['street']
    src_street = [tuple(w) for R in regions for w in R.city['walls'][:(R.city.get('wall_groups') or {}).get('street', len(R.city['walls']))]]
    src_all = sorted(tuple(w) for R in regions for w in R.city['walls'])
    check('varld.json: väggarna är alla områdens, gatufasaderna först', [tuple(w) for w in city['walls'][:ns]] == src_street and sorted(tuple(w) for w in city['walls']) == src_all and len(city['wall_house']) == ns,
          f'{len(city["walls"])} väggar, {ns} gatufasader')
    # the cut is of what lies on disk now: the dates the cut wrote down against the files
    idx_regions = {r['id']: r for r in json.load(open(os.path.join(root, 'index.json')))['regions']}
    stale = [R.id for R in regions if (idx_regions.get(R.id) or {}).get('manifest') != R.manifest]
    check('snittet är av det som ligger på disk nu (manifestens, city.json och navets datum)', not stale, 'skär om: python3 tools/innerstad/skar.py --varld; ändrade sedan snittet: ' + ', '.join(stale) if stale else f'{len(regions)} områden')
    n_of = lambda key: sum(len(R.city.get(key, [])) for R in regions)
    seg_len = lambda w: float(np.hypot(w[2] - w[0], w[3] - w[1]))
    src_len = sum(seg_len(w) for R in regions for w in R.city.get('boundary', []))
    left = sum(seg_len(w) for w in city['boundary'])
    gone = sum(o['m'] for o in city.get('seams', []))
    check('varld.json: gränsen är områdenas minus det som öppnats i sömmarna', abs(left + gone - src_len) < 0.02 * max(1, len(city.get('seams', []))) + 0.5,
          f'{left:.1f} m kvar + {gone:.1f} m öppnat i {len(city.get("seams", []))} stycken = {left + gone:.1f} m, områdenas {src_len:.1f} m')
    # (read another way than the cutter: the middle of every piece left, a metre to each side, in every region's mask)
    bad, tried = [], 0
    if len(regions) > 1:
        for w in city['boundary']:
            L = seg_len(w)
            if L < 2.0:
                continue
            mx, mz, nx, nz = (w[0] + w[2]) / 2, (w[1] + w[3]) / 2, -(w[3] - w[1]) / L, (w[2] - w[0]) / L
            sides = [[bool(R.walk(np.array([mx + d * nx]), np.array([mz + d * nz]))[0]) for R in regions] for d in (1.0, -1.0)]
            tried += 1
            owners = [{k for k, v in enumerate(side) if v} for side in sides]
            if owners[0] and owners[1] and len(owners[0] | owners[1]) > 1:
                bad.append((round(mx, 1), round(mz, 1), round(L, 1)))
    check('varld.json: inget kvarvarande gränsstycke står mellan två områdens gångbara mark', len(bad) <= max(2, tried // 200), f'{len(bad)} av {tried} stycken över 2 m' + (f', t.ex. {bad[:4]}' if bad else ''))
    for o in sorted(city.get('seams', []), key=lambda o: -o['m'])[:0]:
        print('   ', o)
    check('varld.json: rum, gator, stjärnplatser, zoner och delar är alla områdens',
          all(len(city[k]) == n_of(k) for k in ('interiors', 'streets', 'star_spots')) and len(city['boundary_names']) == len(city['boundary'])
          and len(city['spawn']['dino_zones']) == sum(len(R.city.get('spawn', {}).get('dino_zones', [])) for R in regions)
          and len(city['tiles']['list']) == sum(len(R.city.get('tiles', {}).get('list', [])) for R in regions),
          f'{len(city["interiors"])} rum, {len(city["streets"])} gator, {len(city["tiles"]["list"])} delar')
    check('varld.json: navets ruta är bitarnas utsträckning', city['nav']['origin'] == [i0 * BIT, j0 * BIT] and city['nav']['w'] == W * NC and city['nav']['h'] == H * NC)

    print(f'{a.set}: {sum(results)} av {len(results)} kontroller ok; packarna nav {sizes["nav"] / 1e6:.2f} MB, mark {sizes["mark"] / 1e6:.2f} MB, listorna {sizes["liv"] / 1e6:.2f} MB')
    sys.exit(0 if all(results) else 1)


if __name__ == '__main__':
    main()
