"""The ground's height for the whole inner city, 1 m, in the frame (docs/innerstad-data.md).

    python3 -I tools/innerstad/hojd.py             # fetch the tiles that are missing, then build the blocks that are missing
    python3 -I tools/innerstad/hojd.py --rebuild   # build every block again from the tiles on disk

Source: Mapterhorn's Terrarium tiles at zoom 16 (https://tiles.mapterhorn.com/{z}/{x}/{y}.webp, 512 px, 0.61 m per
pixel at 59° N, no login). Over Stockholm they are Lantmäteriet's Markhöjdmodell Nedladdning grid 1 (CC0), heights in
RH2000. The same source and the same sampling as tools/terrain/build_terrain.py `ground_mh`, so a builder that samples
the tiles itself gets the same numbers.

Out (src_assets/innerstad/hojd/, outside git):
  mapterhorn/16_<x>_<y>.webp   the tiles, untouched, named as build_terrain.py's cache
  block_<bx>_<bz>.npy          float32, shape (1025, 1025): H[j, i] is the ground at x = 1024 bx + i, z = 1024 bz + j
                               (game frame, metres; RH2000, absolute). The last row and column repeat the neighbour's
                               first, so a block can be read alone.
  index.json                   per block: min, max, mean, share of cells at or below 1.0 m, and the tiles that were missing

Read it from another tool:
    import hojd
    H, x0, z0 = hojd.read(x0, z0, x1, z1)     # H[j, i] at (x0 + i, z0 + j), NaN where nothing is fetched
    y = hojd.sample(xs, zs)                   # bilinear, numpy arrays
"""
import argparse
import json
import math
import os
import sys
import time
import urllib.error
import urllib.request

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import world as W  # noqa: E402

Z = 16
URL = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'
UA = 'terrain-tile-fetch/1.0'
TILES = os.path.join(W.HOJD, 'mapterhorn')
INDEX = os.path.join(W.HOJD, 'index.json')
N = int(W.BLOCK) + 1     # samples per side of a block
PAUSE = 0.1


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


def pixel_of(x, z):
    """Game frame -> Web Mercator pixel coordinates at zoom Z (512 px tiles), as build_terrain.py ground_mh."""
    lat, lon = W.xz2ll(np.asarray(x, dtype=np.float64), np.asarray(z, dtype=np.float64))
    n = 2 ** Z
    px = (lon + 180.0) / 360.0 * n * 512
    py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n * 512
    return px, py


def tiles_of_box(x0, z0, x1, z1, pad=1.0):
    """The tiles (tx, ty) that bilinear sampling of a box in the frame needs."""
    px, py = pixel_of(np.array([x0, x1]), np.array([z0, z1]))
    tx0, tx1 = int((px.min() - pad) // 512), int((px.max() + pad) // 512)
    ty0, ty1 = int((py.min() - pad) // 512), int((py.max() + pad) // 512)
    return tx0, ty0, tx1, ty1


def tile_path(tx, ty):
    return os.path.join(TILES, f'{Z}_{tx}_{ty}.webp')


def fetch_tile(tx, ty):
    """True if the tile is on disk afterwards, False if the source has none (404)."""
    from PIL import Image
    p = tile_path(tx, ty)
    if os.path.exists(p):
        return True
    if os.path.exists(p + '.404'):
        return False
    last = None
    for attempt in range(6):
        try:
            req = urllib.request.Request(URL.format(z=Z, x=tx, y=ty), headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                raw = r.read()
            tmp = p + '.part'
            with open(tmp, 'wb') as f:
                f.write(raw)
            im = Image.open(tmp)
            if im.size != (512, 512):
                raise ValueError(f'storlek {im.size}')
            im.load()
            os.replace(tmp, p)
            time.sleep(PAUSE)
            return True
        except urllib.error.HTTPError as e:
            if e.code == 404:
                open(p + '.404', 'w').write(time.strftime('%Y-%m-%d'))
                return False
            last = f'HTTP {e.code}'
        except Exception as e:
            last = f'{type(e).__name__}: {e}'
        log(f'  ruta {tx},{ty}: försök {attempt + 1}: {last}')
        time.sleep(10 * (attempt + 1))
    raise SystemExit(f'Mapterhorn svarade inte för ruta {Z}/{tx}/{ty}: {last}')


def decode(tx, ty):
    from PIL import Image
    p = tile_path(tx, ty)
    if not os.path.exists(p):
        return None
    rgb = np.asarray(Image.open(p).convert('RGB'), np.float32)
    return rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768


def build_block(bx, bz):
    from scipy import ndimage
    x0, z0, x1, z1 = W.block_bounds(bx, bz)
    tx0, ty0, tx1, ty1 = tiles_of_box(x0, z0, x1, z1)
    mos = np.full(((ty1 - ty0 + 1) * 512, (tx1 - tx0 + 1) * 512), np.nan, np.float32)
    missing = []
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            t = decode(tx, ty)
            if t is None:
                missing.append([tx, ty])
                continue
            mos[(ty - ty0) * 512:(ty - ty0 + 1) * 512, (tx - tx0) * 512:(tx - tx0 + 1) * 512] = t
    xs = x0 + np.arange(N, dtype=np.float64)
    zs = z0 + np.arange(N, dtype=np.float64)
    X, Zz = np.meshgrid(xs, zs)
    px, py = pixel_of(X, Zz)
    H = ndimage.map_coordinates(mos, [py - ty0 * 512 - 0.5, px - tx0 * 512 - 0.5], order=1, mode='nearest', cval=np.nan)
    H = H.astype(np.float32)
    tmp = os.path.join(W.HOJD, f'block_{bx}_{bz}.tmp.npy')
    np.save(tmp, H)
    os.replace(tmp, block_path(bx, bz))
    ok = np.isfinite(H)
    return dict(bx=bx, bz=bz, min=round(float(np.nanmin(H)), 2) if ok.any() else None,
                max=round(float(np.nanmax(H)), 2) if ok.any() else None,
                mean=round(float(np.nanmean(H)), 2) if ok.any() else None,
                low_share=round(float((H[ok] <= 1.0).mean()), 4) if ok.any() else None,
                nan_share=round(float(1 - ok.mean()), 4), missing_tiles=missing)


def block_path(bx, bz):
    return os.path.join(W.HOJD, f'block_{bx}_{bz}.npy')


# ---------------------------------------------------------------- reading
_blocks = {}


def _block(bx, bz):
    k = (bx, bz)
    if k not in _blocks:
        p = block_path(bx, bz)
        _blocks[k] = np.load(p, mmap_mode='r') if os.path.exists(p) else None
    return _blocks[k]


def read(x0, z0, x1, z1):
    """Heights on the 1 m lattice around a box: (H, xa, za) with H[j, i] the ground at (xa + i, za + j)."""
    xa, za = int(math.floor(x0)), int(math.floor(z0))
    xb, zb = int(math.ceil(x1)), int(math.ceil(z1))
    H = np.full((zb - za + 1, xb - xa + 1), np.nan, np.float32)
    B = int(W.BLOCK)
    for bz in range(za // B, zb // B + 1):
        for bx in range(xa // B, xb // B + 1):
            blk = _block(bx, bz)
            if blk is None:
                continue
            i0, j0 = max(xa, bx * B), max(za, bz * B)
            i1, j1 = min(xb, bx * B + B), min(zb, bz * B + B)
            if i1 < i0 or j1 < j0:
                continue
            H[j0 - za:j1 - za + 1, i0 - xa:i1 - xa + 1] = blk[j0 - bz * B:j1 - bz * B + 1, i0 - bx * B:i1 - bx * B + 1]
    return H, xa, za


def sample(x, z):
    """Bilinear ground height at points of the frame (numpy arrays of the same shape). NaN outside the data."""
    from scipy import ndimage
    x = np.asarray(x, dtype=np.float64)
    z = np.asarray(z, dtype=np.float64)
    H, xa, za = read(float(x.min()), float(z.min()), float(x.max()) + 1, float(z.max()) + 1)
    return ndimage.map_coordinates(H, [z - za, x - xa], order=1, mode='nearest').astype(np.float32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--rebuild', action='store_true')
    ap.add_argument('--no-fetch', action='store_true')
    a = ap.parse_args()
    os.makedirs(TILES, exist_ok=True)
    cells = W.cells()
    need = set()
    for bx, bz in cells:
        tx0, ty0, tx1, ty1 = tiles_of_box(*W.block_bounds(bx, bz))
        need.update((tx, ty) for ty in range(ty0, ty1 + 1) for tx in range(tx0, tx1 + 1))
    need = sorted(need)
    have = sum(os.path.exists(tile_path(*t)) for t in need)
    log(f'{len(cells)} block, {len(need)} rutor på zoom {Z}, {have} finns')
    if not a.no_fetch:
        t0, got, none = time.time(), 0, 0
        for k, (tx, ty) in enumerate(need):
            was = os.path.exists(tile_path(tx, ty))
            ok = fetch_tile(tx, ty)
            got += ok and not was
            none += not ok
            if (k + 1) % 100 == 0:
                log(f'  {k + 1}/{len(need)} rutor, {got} hämtade, {none} saknas hos källan')
        size = sum(os.path.getsize(tile_path(*t)) for t in need if os.path.exists(tile_path(*t)))
        log(f'rutorna: {got} hämtade nu, {none} saknas hos källan (404), {size / 1e6:.0f} MB på disk, {time.time() - t0:.0f} s')
    index = json.load(open(INDEX))['blocks'] if os.path.exists(INDEX) else {}
    built = 0
    for bx, bz in cells:
        k = f'{bx}_{bz}'
        if a.rebuild or not os.path.exists(block_path(bx, bz)) or k not in index:
            index[k] = build_block(bx, bz)
            built += 1
    meta = dict(source='Lantmäteriet Markhöjdmodell Nedladdning grid 1 (CC0) via Mapterhorn, Terrarium z16',
                url=URL, zoom=Z, built=time.strftime('%Y-%m-%dT%H:%M:%S%z'), samples=N, unit='m, RH2000',
                layout='H[j, i] at x = 1024 bx + i, z = 1024 bz + j')
    json.dump(dict(meta=meta, blocks=index), open(INDEX, 'w'), indent=1, ensure_ascii=False)
    hs = [v for v in index.values() if v.get('max') is not None]
    log(f"{built} block byggda, {len(index)} på disk; lägst {min(v['min'] for v in hs)} m, högst {max(v['max'] for v in hs)} m, "
        f"block med saknade rutor: {sum(bool(v['missing_tiles']) for v in index.values())}")


if __name__ == '__main__':
    main()
