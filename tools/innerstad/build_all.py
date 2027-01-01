#!/usr/bin/env python3
"""Every block of the inner city, one after the other, in the ring order of world.json.

    python3 -I tools/innerstad/build_all.py --dry                 # the order and what a run would do
    python3 -I tools/innerstad/build_all.py                       # every block that has district land (59)
    python3 -I tools/innerstad/build_all.py --blocks "0,0 -1,0"   # these only (still in ring order)
    python3 -I tools/innerstad/build_all.py --rings 1,2           # the blocks of these rings
    python3 -I tools/innerstad/build_all.py --table               # no build: the table and the nav joins from what is on disk

What it does per block: tools/innerstad/build_block.py <bx> <bz> plan terrain, then tiles check, with six Blender, from
a frozen copy of the builder's code (blender/cache/innerstad/kod/<sha>/), so the code can be edited while a run goes.

Resumable: a block that is built from the same code is skipped; a block that was interrupted goes on where it stopped
(its plan is kept, and build_block.py skips the tiles that are built from the same code and plan). A block that fails
is written down and the run goes on with the next; the next run tries it again.

Mains power only: before every block, and the run waits while the machine is on battery.

Writes: one line per block to src_assets/innerstad/world/build_all.log, every block's judge numbers to
src_assets/innerstad/world/blocks.json, each block's whole output (the judge verbatim) to
blender/cache/innerstad/logg/<block>.txt, and the table between the marks in docs/innerstad-bygge.md.

The neighbours' nav: each block's nav.png covers exactly its 1 024 m square at 0.25 m, so two neighbours lie edge to edge.
After the run the hero's nav of every built block is laid against its built neighbours: a piece that a block alone
cannot reach from its own largest piece is joined when it meets walkable cells across an edge (blocks.json 'nav').
"""
import argparse
import datetime
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get('DINO_BLOCK_ROOT') or os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'innerstad'))
import world as WD      # noqa: E402  the data track's frame, grid and world.json

WORLD = os.path.join(ROOT, 'src_assets', 'innerstad', 'world')
TABLE = os.path.join(WORLD, 'blocks.json')
LOG = os.path.join(WORLD, 'build_all.log')
LOCK = os.path.join(WORLD, 'build_all.lock')
DOC = os.path.join(ROOT, 'docs', 'innerstad-bygge.md')
KOD = os.path.join(ROOT, 'blender', 'cache', 'innerstad', 'kod')
LOGG = os.path.join(ROOT, 'blender', 'cache', 'innerstad', 'logg')
FROZEN = ('build_block.py', 'region_block.py')
MARKS = ('<!-- blocks:start (tools/innerstad/build_all.py skriver här) -->', '<!-- blocks:end -->')


def now():
    return datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')


def say(*a):
    print('[all]', *a, flush=True)


def on_mains():
    try:
        return 'AC Power' in subprocess.run(['pmset', '-g', 'batt'], capture_output=True, text=True, timeout=10).stdout
    except (OSError, subprocess.SubprocessError):
        return True      # no pmset: not a laptop on battery as far as this can tell


def order(rings=None, only=None):
    """The blocks with district land, ring by ring and nearest first within a ring."""
    w = json.load(open(WD.WORLD_JSON))
    bl = [b for b in w['blocks'] if b.get('ring') is not None]
    bl.sort(key=lambda b: (b['ring'], b.get('dist', 0), b['bz'], b['bx']))
    if rings:
        bl = [b for b in bl if b['ring'] in rings]
    if only is not None:
        bl = [b for b in bl if (b['bx'], b['bz']) in only]
    return bl


def freeze():
    """The builder's two files copied to a folder named by their content; the run uses the copy."""
    h = hashlib.sha1()
    for f in FROZEN:
        h.update(open(os.path.join(HERE, f), 'rb').read())
    sha = h.hexdigest()[:12]
    d = os.path.join(KOD, sha)
    if not os.path.isdir(d):
        os.makedirs(d)
        for f in FROZEN:
            shutil.copyfile(os.path.join(HERE, f), os.path.join(d, f))
    return d, sha


def load_table():
    if os.path.exists(TABLE):
        return json.load(open(TABLE))
    return dict(about='Every block that build_all.py has built: its state and the numbers of its judge (build_block.py check).',
                blocks={}, nav={})


def save_table(T):
    T['written'] = now()
    tmp = TABLE + '.tmp'
    json.dump(T, open(tmp, 'w'), ensure_ascii=False, indent=1)
    os.replace(tmp, TABLE)


def cache_of(bid):
    return os.path.join(ROOT, 'blender', 'cache', 'regions', bid)


def run_steps(code_dir, b, steps, a, out):
    cmd = [sys.executable, '-I', os.path.join(code_dir, 'build_block.py'), '--jobs', str(a.jobs)]
    if a.force:
        cmd.append('--force')
    cmd += ['--', str(b['bx']), str(b['bz'])] + steps
    env = dict(os.environ, DINO_BLOCK_ROOT=ROOT)
    with open(out, 'a') as f:
        f.write(f'\n===== {now()} {" ".join(cmd[2:])}\n')
        f.flush()
        try:
            return subprocess.run(cmd, stdout=f, stderr=subprocess.STDOUT, env=env, cwd=ROOT, timeout=a.block_timeout).returncode
        except subprocess.TimeoutExpired:
            f.write(f'\n===== timeout after {a.block_timeout} s\n')
            return 124


def row_of(b, st):
    """One block's line of the table out of its judges.json."""
    bid = b['id']
    r = dict(id=bid, bx=b['bx'], bz=b['bz'], ring=b['ring'], district=b.get('district'), **st)
    p = os.path.join(cache_of(bid), 'judges.json')
    if os.path.exists(p):
        j = json.load(open(p))
        n, rc, hk = j.get('numbers', {}), j.get('reach', {}), (j.get('house_kinds') or {}).get('n', {})
        r['judge'] = dict(
            tiles=n.get('tiles'), triangles=n.get('triangles'), drawcalls=n.get('drawcalls'), glb_bytes=n.get('glb_bytes'),
            packed_bytes_per_tile=n.get('packed_bytes_per_tile'), over_target=n.get('over_target'), failed=n.get('failed'),
            retried=n.get('retried'), blender_seconds=(n.get('blender_seconds') or {}).get('sum'),
            roofs=j.get('roofs'), house_kinds=hk, windows_far=j.get('windows_far'), ground_m2=(j.get('ground') or {}).get('m2'),
            slope=j.get('slope'),
            reach={k: rc.get(k) for k in ('hero_start_walkable', 'components', 'walkable_outside_main_cells', 'osm_way_samples',
                                          'osm_way_samples_reached', 'osm_ways_with_misses', 'named_streets_with_misses',
                                          'walkable_cells_inside_houses')},
            seams=j.get('seams'))
    return r


REGION_NAVS = [('gamla_stan', 'web/public/assets/city'), ('skeppsholmen', 'web/public/assets/regions/skeppsholmen')]
BLOCK_M = 1024.0


def nav_join(ids):
    """The hero's nav of the built blocks laid edge to edge. Per block: the cells its own largest piece does not reach,
    and how many of them (and of its pieces) reach the world's largest piece through a neighbour. Per pair of
    neighbours: the edge cells walkable on both sides and on one side only."""
    import numpy as np
    from PIL import Image
    from scipy import ndimage
    Image.MAX_IMAGE_PIXELS = None
    info, parent, size, direct = {}, {}, {}, {}

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    # the hand-built regions lie over the blocks' seams: a block's cell that is walkable in a region's nav too joins the
    # block's piece and the region's, so a block joined to the rest only through Gamla stan counts as joined
    regs, reg_pairs = {}, {}
    for name, rel in REGION_NAVS:
        cj, pn = os.path.join(ROOT, rel, 'city.json'), os.path.join(ROOT, rel, 'nav.png')
        if not (os.path.exists(cj) and os.path.exists(pn)):
            continue
        nv = json.load(open(cj))['nav']
        Lr, n = ndimage.label((np.asarray(Image.open(pn)) & int(nv['bits']['hero'])) > 0)
        sz = np.bincount(Lr.ravel(), minlength=n + 1)
        sz[0] = 0
        regs[name] = dict(L=Lr, ox=float(nv['origin'][0]), oz=float(nv['origin'][1]), cell=float(nv['cell']), sizes=sz, n=n,
                          main=int(sz.argmax()) if n else 0)
        for i in range(1, n + 1):
            parent[(name, i)] = (name, i)
            size[(name, i)] = int(sz[i])
    for k in ids:
        p = os.path.join(WORLD, WD.block_id(*k), 'nav.png')
        if not os.path.exists(p):
            continue
        a = (np.asarray(Image.open(p)) & 1) > 0          # bit 1: where the hero walks (city.json nav.bits)
        L, n = ndimage.label(a)
        sz = np.bincount(L.ravel(), minlength=n + 1)
        sz[0] = 0
        info[k] = dict(W=L[:, 0].copy(), E=L[:, -1].copy(), N=L[0, :].copy(), S=L[-1, :].copy(), sizes=sz,
                       main=int(sz.argmax()) if n else 0, n=n)
        for i in range(1, n + 1):
            parent[(k, i)] = (k, i)
            size[(k, i)] = int(sz[i])
        for name, R in regs.items():
            c = R['cell']
            oi = int(np.floor((k[1] * BLOCK_M + 0.5 * c - R['oz']) / c))      # the region's row under the block's row 0
            oj = int(np.floor((k[0] * BLOCK_M + 0.5 * c - R['ox']) / c))
            i0, i1 = max(0, -oi), min(L.shape[0], R['L'].shape[0] - oi)
            j0, j1 = max(0, -oj), min(L.shape[1], R['L'].shape[1] - oj)
            if i1 <= i0 or j1 <= j0:
                continue
            A_, B_ = L[i0:i1, j0:j1], R['L'][i0 + oi:i1 + oi, j0 + oj:j1 + oj]
            both = (A_ > 0) & (B_ > 0)
            if both.any():
                for i, j in set(zip(A_[both].tolist(), B_[both].tolist())):
                    direct.setdefault((k, i), set()).add(name)
                    ra, rb = find((k, i)), find((name, j))
                    if ra != rb:
                        parent[ra] = rb
                reg_pairs[f'{WD.block_id(*k)}|{name}'] = dict(edge='overlap', both=int(both.sum()), only_first=0, only_second=0)
        del L, a
    pairs = dict(reg_pairs)
    for (bx, bz), A in info.items():
        for other, ea, eb in (((bx + 1, bz), 'E', 'W'), ((bx, bz + 1), 'S', 'N')):
            if other not in info:
                continue
            la, lb = A[ea], info[other][eb]
            both = (la > 0) & (lb > 0)
            for i, j in set(zip(la[both].tolist(), lb[both].tolist())):
                direct.setdefault(((bx, bz), i), set()).add(WD.block_id(*other))
                direct.setdefault((other, j), set()).add(WD.block_id(bx, bz))
                ra, rb = find(((bx, bz), i)), find((other, j))
                if ra != rb:
                    parent[ra] = rb
            pairs[f'{WD.block_id(bx, bz)}|{WD.block_id(*other)}'] = dict(
                edge='x' if ea == 'E' else 'z', both=int(both.sum()), only_first=int(((la > 0) & (lb == 0)).sum()),
                only_second=int(((la == 0) & (lb > 0)).sum()))
    tot = {}
    for node, s in size.items():
        r = find(node)
        tot[r] = tot.get(r, 0) + s
    world_main = max(tot, key=tot.get) if tot else None
    blocks = {}
    for k, A in info.items():
        own_out = int(A['sizes'].sum() - (A['sizes'][A['main']] if A['n'] else 0))
        others = [i for i in range(1, A['n'] + 1) if i != A['main']]
        main_in_world = A['n'] > 0 and find((k, A['main'])) == world_main
        joined = [i for i in others if find((k, i)) == world_main] if main_in_world else []
        world_out = int(sum(int(A['sizes'][i]) for i in range(1, A['n'] + 1) if find((k, i)) != world_main))
        big = sorted(others, key=lambda i: -int(A['sizes'][i]))[:3]
        blocks[WD.block_id(*k)] = dict(
            pieces=A['n'], own_main_in_world_main=bool(main_in_world), cells_outside_own_main=own_out,
            pieces_joined_by_neighbours=len(joined), cells_joined_by_neighbours=int(sum(int(A['sizes'][i]) for i in joined)),
            cells_outside_world_main=world_out,
            largest_other_pieces=[dict(cells=int(A['sizes'][i]), m2=round(int(A['sizes'][i]) / 16.0, 1),
                                       joined=bool(find((k, i)) == world_main),
                                       meets=sorted(direct.get((k, i), ()))) for i in big])
    reg_out = {name: dict(pieces=R['n'], main_cells=int(R['sizes'][R['main']]) if R['n'] else 0,
                          main_in_world_main=bool(R['n'] and find((name, R['main'])) == world_main)) for name, R in regs.items()}
    return dict(blocks=blocks, regions=reg_out, pairs=pairs, world_main_cells=int(tot.get(world_main, 0)) if world_main else 0,
                note='hero bit of nav.png, 4-neighbours, 0.25 m cells; a piece is joined when it meets walkable cells across a block edge')


def markdown(T):
    head = ('| Block | Ring | Stadsdel | Läge | Delar | Trianglar | Största del | Ritanrop max | Över mål (tri, anrop, byte) | GLB MB | Hus per slag | '
            'Gångvägar nådda | Celler utanför största stycket, ensam och med grannar | Misslyckade delar | Sekunder |')
    rows = [head, '|' + '---|' * 15]
    for bid, r in T['blocks'].items():
        j = r.get('judge') or {}
        tri, dc, ot, rc = j.get('triangles') or {}, j.get('drawcalls') or {}, j.get('over_target') or {}, j.get('reach') or {}
        nv = (T.get('nav') or {}).get('blocks', {}).get(bid, {})
        kinds = ', '.join(f'{k} {v}' for k, v in (j.get('house_kinds') or {}).items())
        rows.append('| ' + ' | '.join(str(x) for x in (
            f"({r['bx']}, {r['bz']})", r.get('ring'), r.get('district') or '', r.get('status'), j.get('tiles', ''),
            tri.get('sum', ''), tri.get('max', ''), dc.get('max', ''),
            f"{ot.get('triangles', '')}, {ot.get('drawcalls', '')}, {ot.get('bytes', '')}" if ot else '',
            round((j.get('glb_bytes') or {}).get('sum', 0) / 1e6, 1) if j.get('glb_bytes') else '', kinds,
            f"{rc.get('osm_way_samples_reached')} av {rc.get('osm_way_samples')}" if rc else '',
            f"{nv.get('cells_outside_own_main', '')} och {nv.get('cells_outside_world_main', '')}" if nv else '',
            len(j.get('failed') or []) if j else '', r.get('seconds', ''))) + ' |')
    return '\n'.join(rows)


def write_doc(T):
    if not os.path.exists(DOC):
        return False
    s = open(DOC).read()
    if MARKS[0] not in s or MARKS[1] not in s:
        return False
    a, b = s.index(MARKS[0]) + len(MARKS[0]), s.index(MARKS[1])
    open(DOC, 'w').write(s[:a] + '\n' + markdown(T) + '\n' + s[b:])
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--blocks', help='"bx,bz bx,bz ...": these blocks only')
    ap.add_argument('--rings', help='"1,2": the blocks of these rings only')
    ap.add_argument('--limit', type=int, help='at most this many blocks built in this run')
    ap.add_argument('--jobs', type=int, default=6)
    ap.add_argument('--force', action='store_true', help='build again what is built (every tile)')
    ap.add_argument('--dry', action='store_true')
    ap.add_argument('--table', action='store_true', help='no build: the table, the nav joins and the document from what is on disk')
    ap.add_argument('--block-timeout', type=int, default=4 * 3600)
    ap.add_argument('--battery-wait-h', type=float, default=12.0, help='how long to wait for mains power before giving up')
    a = ap.parse_args()
    only = None
    if a.blocks:
        only = {tuple(int(v) for v in s.split(',')) for s in a.blocks.split()}
    todo = order({int(r) for r in a.rings.split(',')} if a.rings else None, only)
    T = load_table()
    code_dir, sha = freeze()
    say(f'{len(todo)} blocks in order; code {sha} ({code_dir})')
    if a.dry or a.table:
        for b in todo:
            st = T['blocks'].get(b['id'], {})
            what = 'built' if st.get('status') == 'ok' and st.get('code') == sha else \
                'goes on (plan kept)' if st.get('plan_code') == sha else 'builds'
            say(f"{b['id']:14s} ring {b['ring']} {b.get('district') or '':18s} {st.get('status', '-'):8s} {what if a.dry else ''}")
        if a.dry:
            return
    if not a.table:
        if os.path.exists(LOCK):
            try:
                os.kill(int(open(LOCK).read().split()[0]), 0)
                raise SystemExit(f'another build_all.py is running ({LOCK})')
            except (OSError, ValueError, IndexError):
                pass
        open(LOCK, 'w').write(f'{os.getpid()} {now()}')
        os.makedirs(LOGG, exist_ok=True)
        built = 0
        try:
            for b in todo:
                bid = b['id']
                st = T['blocks'].get(bid, {})
                if st.get('status') == 'ok' and st.get('code') == sha and not a.force:
                    continue
                if a.limit is not None and built >= a.limit:
                    break
                waited = 0
                while not on_mains():
                    if waited == 0:
                        say('on battery: waiting for mains power')
                    if waited > a.battery_wait_h * 3600:
                        raise SystemExit('on battery for too long: stopped')
                    time.sleep(60)
                    waited += 60
                out = os.path.join(LOGG, bid + '.txt')
                t0 = time.time()
                st = dict(status='started', code=sha, started=now(), plan_code=st.get('plan_code'))
                T['blocks'][bid] = row_of(b, st)
                save_table(T)
                rc = 0
                plan_kept = st['plan_code'] == sha and os.path.exists(os.path.join(cache_of(bid), 'houses.json')) and not a.force
                if not plan_kept:
                    rc = run_steps(code_dir, b, ['plan', 'terrain'], a, out)
                    if rc == 0:
                        st['plan_code'] = sha
                        T['blocks'][bid] = row_of(b, st)
                        save_table(T)
                if rc == 0:
                    rc = run_steps(code_dir, b, ['tiles', 'check'], a, out)
                st.update(finished=now(), seconds=round(time.time() - t0), returncode=rc)
                row = row_of(b, dict(st, status='ok' if rc == 0 else 'failed'))
                j = row.get('judge') or {}
                if rc == 0 and (j.get('failed') or not j):
                    row['status'] = 'partial'        # the judge ran, but tiles failed (or it left no numbers)
                T['blocks'][bid] = row
                save_table(T)
                tri = (j.get('triangles') or {}).get('sum', '-')
                mb = round((j.get('glb_bytes') or {}).get('sum', 0) / 1e6, 1) if j.get('glb_bytes') else '-'
                line = (f"{now()} {bid} ring {b['ring']} {row['status']} rc {rc} delar {j.get('tiles', '-')} trianglar {tri} glb {mb} MB "
                        f"misslyckade {len(j.get('failed') or [])} {st['seconds']} s kod {sha}")
                open(LOG, 'a').write(line + '\n')
                say(line)
                built += 1
        finally:
            if os.path.exists(LOCK):
                os.remove(LOCK)
    have = [(r['bx'], r['bz']) for r in T['blocks'].values() if os.path.exists(os.path.join(WORLD, r['id'], 'nav.png'))]
    if have:
        t0 = time.time()
        T['nav'] = nav_join(have)
        say(f"nav of {len(have)} blocks laid edge to edge ({time.time() - t0:.0f} s); world main piece {T['nav']['world_main_cells']} cells")
        for bid, v in T['nav']['blocks'].items():
            say(f"  {bid}: pieces {v['pieces']}, cells outside own main {v['cells_outside_own_main']}, joined by neighbours "
                f"{v['cells_joined_by_neighbours']} ({v['pieces_joined_by_neighbours']} pieces), outside the world's main {v['cells_outside_world_main']}; "
                f"largest others {v['largest_other_pieces']}")
        for pr, v in T['nav']['pairs'].items():
            if v.get('edge') == 'overlap':
                say(f"  {pr}: cells walkable in both navs {v['both']} (the hand-built region lies over the block's seam)")
                continue
            say(f"  {pr}: edge cells walkable on both sides {v['both']}, only first {v['only_first']}, only second {v['only_second']}")
        for name, v in (T['nav'].get('regions') or {}).items():
            say(f"  region {name}: pieces {v['pieces']}, main piece {v['main_cells']} cells, in the world's main piece: {v['main_in_world_main']}")
    save_table(T)
    say('blocks.json written;', 'document table written' if write_doc(T) else 'no marks in the document: table not written there')
    bad = [bid for bid, r in T['blocks'].items() if r.get('status') not in ('ok',)]
    say(f"{sum(1 for r in T['blocks'].values() if r.get('status') == 'ok')} blocks ok; not ok: {bad}")


if __name__ == '__main__':
    main()
