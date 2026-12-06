"""The horizon as a bitmap: what lies beyond the near backdrop (build_backdrop.py, about 1.6 km), painted as a
panorama seen from the island's middle and hung on a ring 2.2 km out.

    python3 -I tools/backdrop/fetch_osm.py          # osm_far.json: houses with a height or storeys, 9 km box
    python3 -I tools/backdrop/build_horizon.py      # 10 to 30 s

In:  src_assets/backdrop/osm_far.json, Mapterhorn's Terrarium tiles at z13 (Lantmäteriet's model, about 5 m per
     pixel, cached in src_assets/backdrop/mapterhorn13/), city/manifest.json (sun and sky), city/terrain.json (ref)
Out: web/public/assets/backdrop/horizon.webp   RGBA, 8192 x 512; columns are azimuths (0 = north, clockwise,
     x = east), rows elevations from EL_TOP down to EL_BOT. RGB is radiance / COLOR_SCALE in sRGB coding; alpha 0 is sky,
     otherwise 1 - 0.9 * (the haze between the ring and the thing): the game adds the ring's own haze.
     backdrop.json gets a `horizon` entry (ring radius, eye height, elevations).

Painted far to near in 100 m slices: the ground's skyline from the height model (the islands' woods and the city's
ground), then the houses in that slice as their OSM bounding box seen from the eye, lit by the sun on the face that
turns to the eye. Parallax: the ring stands where most of what it shows is (2 to 4 km), so walking 400 m across the
island moves a thing 4 km away by about 5 degrees too much (computed, not seen).
"""
import json
import math
import os
import random
import sys
import urllib.request

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, 'tools', 'terrain'))
import build_backdrop as BB  # noqa: E402
from build_terrain import from_game, to_game  # noqa: E402

OUTD = BB.OUTD
SRC = BB.SRC
W, H = 8192, 512
EL_TOP, EL_BOT = 4.0, -1.0       # degrees
R_RING = 2200.0                  # m
EYE_Y = 6.0                      # game y of the eye (the camera over the quays)
D_NEAR, D_FAR = 1550.0, 9000.0   # what the near layer does not have, out to the far box
Z = 13
URL = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'


def dem_far(X, Zg):
    lon, lat = from_game(X, Zg)
    n = 2 ** Z
    px = (lon + 180) / 360 * n * 512
    py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n * 512
    tx0, tx1 = int(px.min() // 512), int(px.max() // 512)
    ty0, ty1 = int(py.min() // 512), int(py.max() // 512)
    d = os.path.join(SRC, 'mapterhorn13')
    os.makedirs(d, exist_ok=True)
    mos = np.zeros(((ty1 - ty0 + 1) * 512, (tx1 - tx0 + 1) * 512), np.float32)
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            f = os.path.join(d, f'{Z}_{tx}_{ty}.webp')
            if not os.path.exists(f):
                req = urllib.request.Request(URL.format(z=Z, x=tx, y=ty), headers={'User-Agent': 'backdrop-terrain/1.0'})
                with urllib.request.urlopen(req, timeout=60) as r, open(f, 'wb') as o:
                    o.write(r.read())
            rgb = np.asarray(Image.open(f).convert('RGB'), np.float32)
            mos[(ty - ty0) * 512:(ty - ty0 + 1) * 512, (tx - tx0) * 512:(tx - tx0 + 1) * 512] = \
                rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768
    return ndimage.map_coordinates(mos, [py - ty0 * 512 - 0.5, px - tx0 * 512 - 0.5], order=1, mode='nearest')


def haze(d, h):
    return h['max'] * (1 - np.exp(-np.maximum(d - h['start'], 0) / h['length']))


def main():
    man = json.load(open(os.path.join(BB.CITY, 'manifest.json')))
    ref = json.load(open(os.path.join(BB.CITY, 'terrain.json')))['ref_m']
    meta = json.load(open(os.path.join(OUTD, 'backdrop.json')))
    hz = meta['haze']
    cx, cz = meta['centre']
    light = BB.Light(man)
    hc = json.load(open(os.path.join(ROOT, 'src_assets', 'utseende', 'house_colours.json')))['houses']
    pal = [BB.hex2rgb(v['facade']) for v in hc.values()]

    az = (np.arange(W) + 0.5) / W * 2 * math.pi            # 0 north, clockwise
    dx, dz = np.sin(az), -np.cos(az)                         # game frame: x east, z south
    el_rows = EL_TOP - (np.arange(H) + 0.5) / H * (EL_TOP - EL_BOT)
    tan_rows = np.tan(np.radians(el_rows))

    rgb = np.zeros((H, W, 3), np.float32)
    alpha = np.zeros((H, W), np.float32)

    def paint(cols, tan_lo, tan_hi, col, d):
        """Fill columns `cols` between two tangents of elevation (arrays or scalars) with a colour seen at d m."""
        tl = np.broadcast_to(tan_lo, cols.shape)
        th = np.broadcast_to(tan_hi, cols.shape)
        r0 = np.clip(np.searchsorted(-tan_rows, -th), 0, H)
        r1 = np.clip(np.searchsorted(-tan_rows, -tl), 0, H)
        hfar = (1 - (1 - haze(d, hz)) / (1 - haze(R_RING, hz)))
        hfar = float(np.clip(hfar, 0, 1))
        for c, a, b in zip(cols, r0, r1):
            if b > a:
                rgb[a:b, c] = col
                alpha[a:b, c] = 1 - 0.9 * hfar

    # ---- houses, by slice
    far = json.load(open(os.path.join(SRC, 'osm_far.json')))['elements']
    houses = []
    for e in far:
        t = e.get('tags', {})
        bb = e.get('bounds')
        if not bb:
            if e['type'] == 'node' and 'lat' in e:
                bb = dict(minlat=e['lat'], maxlat=e['lat'], minlon=e['lon'], maxlon=e['lon'])
            else:
                continue
        xs, zs = to_game(np.array([bb['minlon'], bb['maxlon'], bb['minlon'], bb['maxlon']]), np.array([bb['minlat'], bb['minlat'], bb['maxlat'], bb['maxlat']]))
        mx, mz = float(xs.mean()), float(zs.mean())
        d = math.hypot(mx - cx, mz - cz)
        if d < D_NEAR or d > D_FAR:
            continue
        h = BB.fnum(t.get('height'))
        lv = BB.fnum(t.get('building:levels'))
        if h is None:
            h = 0.8 + (lv or 3) * BB.STOREY + 2.5
        if h < 6:
            continue
        # a tower or mast is thin: its box is its footprint, keep at least 6 m so it shows as a stroke
        houses.append((d, mx, mz, xs, zs, h, e['id'], t))
    lap = lambda s: print('[horisont]', s, flush=True)
    lap(f'{len(houses)} houses beyond {D_NEAR:.0f} m')
    hx = np.array([h[1] for h in houses])
    hzs = np.array([h[2] for h in houses])
    gr = dem_far(hx, hzs) - ref if len(houses) else np.zeros(0)

    # ---- ground skyline per slice: the height model along each column
    step = 50.0
    dists = np.arange(D_FAR, D_NEAR - 1, -step)
    GROUND = BB.srgb2lin((0.42, 0.43, 0.37))      # parks, woods and roofs mixed, seen from far
    sky_e = light.Ek * light.sky_col
    order = np.argsort([-h[0] for h in houses])
    k = 0
    for dd in dists:
        X, Zg = cx + dx * dd, cz + dz * dd
        g = dem_far(X, Zg) - ref
        water = (np.abs(g + ref - 0.09375) < 0.05) | (np.abs(g + ref - 0.875) < 0.06)
        g = np.where(water, -1.35, g)
        # land: the ground plus 4 m where it is not water (the low roofs and the woods' edge)
        top = np.where(water, -1.35, g + 4.0)
        E = light.Es * max(0.0, -0.3 * light.L[1] + 0.5) * 0.6 + sky_e * 0.8
        col = (GROUND * E / math.pi).astype(np.float32)
        tan_t = (top - EYE_Y) / dd
        tan_b = (np.full(W, -1.35) - EYE_Y) / dd
        land = ~water
        paint(np.nonzero(land)[0], tan_b[land], tan_t[land], col, dd)
        # the houses whose middle is in this slice
        while k < len(order) and houses[order[k]][0] >= dd - step:
            i = order[k]
            d, mx, mz, xs, zs, h, oid, t = houses[i]
            k += 1
            # a big complex's box is mostly courtyard and lower wings: draw it narrower than its box
            w_ = math.hypot(xs.max() - xs.min(), zs.max() - zs.min())
            if w_ > 60:
                k_ = 60 / w_ + (1 - 60 / w_) * 0.45
                xs, zs = mx + (xs - mx) * k_, mz + (zs - mz) * k_
            azs = np.mod(np.arctan2(xs - cx, -(zs - cz)), 2 * math.pi)
            a0, a1 = azs.min(), azs.max()
            if a1 - a0 > math.pi:   # straddles north
                azs = np.where(azs > math.pi, azs - 2 * math.pi, azs)
                a0, a1 = azs.min(), azs.max()
            c0 = int(math.floor(a0 / (2 * math.pi) * W))
            c1 = int(math.ceil(a1 / (2 * math.pi) * W))
            c1 = max(c1, c0 + 1)
            cols = np.arange(c0, c1 + 1) % W
            base = float(gr[i])
            rng = random.Random(oid)
            alb = BB.srgb2lin(BB.colour(t.get('building:colour')) or pal[rng.randrange(len(pal))])
            # the face turned to the eye: its normal points back along the view
            amid = (a0 + a1) / 2
            n = np.array([-math.sin(amid), 0, math.cos(amid)])
            Ehouse = light.Es * max(0.0, float(n @ light.L)) + sky_e * 0.5 + 0.1 * light.Ek
            colh = (alb * Ehouse / math.pi).astype(np.float32)
            paint(cols, (base - EYE_Y) / d, (base + h - EYE_Y) / d, colh, d)
    lap(f'painted {len(dists)} slices')

    # ---- out: radiance / scale as sRGB, alpha the extra haze
    for c in range(W):
        nz = np.nonzero(alpha[:, c] > 0)[0]
        if len(nz):
            rgb[:nz[0], c] = rgb[nz[0], c]
    sc = meta['color_scale']
    lin = np.clip(rgb / sc, 0, 1)
    srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)
    img = np.dstack([srgb, alpha]).clip(0, 1)
    out = os.path.join(OUTD, 'horizon.webp')
    Image.fromarray((img * 255 + 0.5).astype(np.uint8), 'RGBA').save(out, 'WEBP', quality=88, method=6)
    Image.fromarray((np.dstack([srgb * alpha[..., None] + (1 - alpha[..., None]) * 0.85]) * 255).astype(np.uint8)).save(os.path.join(BB.CACHE, 'backdrop_horizon.png'))
    meta['haze']['baked_max'] = hz['max']   # the ring's alpha holds this haze (backdrop.js scales it by max / baked_max)
    meta['horizon'] = dict(file='horizon.webp', ring=R_RING, eye_y=EYE_Y, el_top=EL_TOP, el_bot=EL_BOT, width=W, height=H,
                           note='kolumn 0 = norr, medurs; alfa 0 = himmel, annars 1 - 0,9 * disen bortom ringen')
    meta['sources'] = sorted(set(meta['sources'] + ['Lantmäteriet Markhöjdmodell grid 1 (CC0) via Mapterhorn (z13): horisonten']))
    json.dump(meta, open(os.path.join(OUTD, 'backdrop.json'), 'w'), ensure_ascii=False, indent=1)
    lap(f'{out}: {os.path.getsize(out) // 1024} kB')


if __name__ == '__main__':
    main()
