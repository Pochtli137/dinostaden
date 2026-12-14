"""Sheets for Gröna Lund in the backdrop (docs/kulissen.md), from the pictures web/scripts/gronalund_bilder.mjs takes
(blender/cache/gronalund/<tag>_<view>_<dag|kvall>.png):

    python3 -I tools/backdrop/sheet_gronalund.py jamfor fore efter       # before and after per view, day and evening,
                                                                         # and how many pixels differ
    python3 -I tools/backdrop/sheet_gronalund.py referens fore efter     # the reference photos beside the game's view
    python3 -I tools/backdrop/sheet_gronalund.py rorelse prov3 nara      # the frames of TIDER=... side by side, and how
                                                                         # much of the picture changes from one to the next

The reference photos lie in blender/cache/gronalund/referens/ with kallor.json (photographer and licence per photo);
they are models to look at, and neither they nor the sheets are in the repo.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
D = os.path.join(ROOT, 'blender', 'cache', 'gronalund')
VIEWS = ['farjan', 'farjan_nara', 'skeppsbron', 'slussen', 'brygga', 'kastell_terrass', 'kastell_ost',
         'farjan_soder', 'slussen_vast', 'blasieholmen', 'brygga_soder']
# the views that look away from the park: nothing in them may change
AWAY = ['farjan_soder', 'slussen_vast', 'blasieholmen', 'brygga_soder']


def font(size):
    for p in ('/System/Library/Fonts/Helvetica.ttc', '/System/Library/Fonts/Supplemental/Arial.ttf'):
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def label(im, text, size=22):
    d = ImageDraw.Draw(im)
    f = font(size)
    w = d.textlength(text, font=f)
    d.rectangle([0, 0, w + 16, size + 12], fill=(0, 0, 0))
    d.text((8, 5), text, fill=(255, 255, 255), font=f)
    return im


def pic(tag, view, mode):
    p = os.path.join(D, f'{tag}_{view}_{mode}.png')
    return Image.open(p).convert('RGB') if os.path.exists(p) else None


def fit(im, w, h=None):
    """Scaled to w wide (and cropped from the middle to h high when given)."""
    s = w / im.width
    im = im.resize((w, max(1, round(im.height * s))), Image.LANCZOS)
    if h and im.height > h:
        y = (im.height - h) // 2
        im = im.crop((0, y, w, y + h))
    return im


def differ(a, b, tol=0):
    """Pixels where any channel differs by more than tol, and the box they lie in."""
    d = np.abs(np.asarray(a, np.int16) - np.asarray(b, np.int16)).max(2) > tol
    if not d.any():
        return 0, None
    ys, xs = np.nonzero(d)
    return int(d.sum()), (int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max()))


def jamfor(a, b):
    rows = []
    for v in VIEWS:
        ims = {(t, m): pic(t, v, m) for t in (a, b) for m in ('dag', 'kvall')}
        if any(i is None for i in ims.values()):
            print(v, 'saknas')
            continue
        W, H = ims[(a, 'dag')].size
        sheet = Image.new('RGB', (2 * W + 8, 2 * H + 8), (20, 20, 20))
        for r, m in enumerate(('dag', 'kvall')):
            for c, t in enumerate((a, b)):
                sheet.paste(label(ims[(t, m)].copy(), f'{v}  {t}  {"dag" if m == "dag" else "kväll"}'), (c * (W + 8), r * (H + 8)))
        out = os.path.join(D, f'jamfor_{v}.jpg')
        sheet.save(out, quality=90)
        res = []
        for m in ('dag', 'kvall'):
            n0, box = differ(ims[(a, m)], ims[(b, m)], 0)
            n8, _ = differ(ims[(a, m)], ims[(b, m)], 8)
            res.append((m, n0, n8, box))
        rows.append((v, W * H, res))
        print(f'{v:16s}', '; '.join(f'{m}: {n0} av {W * H} bildpunkter skiljer ({100 * n0 / (W * H):.2f} %), {n8} med mer än 8/255, ruta {box}' for m, n0, n8, box in res))
    json.dump([dict(view=v, pixels=n, modes=[dict(mode=m, differ=n0, differ8=n8, box=box) for m, n0, n8, box in res]) for v, n, res in rows],
              open(os.path.join(D, f'jamfor_{a}_{b}.json'), 'w'), indent=1)
    # the difference itself for the views away from the park, so that a change there is seen
    for v in AWAY:
        for m in ('dag', 'kvall'):
            x, y = pic(a, v, m), pic(b, v, m)
            if x is None or y is None:
                continue
            d = np.abs(np.asarray(x, np.int16) - np.asarray(y, np.int16)).max(2)
            Image.fromarray(np.clip(d * 16, 0, 255).astype(np.uint8)).save(os.path.join(D, f'skillnad_{v}_{m}.png'))


def referens(a, b):
    R = os.path.join(D, 'referens')
    src = {p['files'][0]: p for p in json.load(open(os.path.join(R, 'kallor.json')))['photos']}

    def credit(first):
        p = src[first]
        return f'{p["artist"]}, {p["licence"]}, {p["date"][:10]} (Wikimedia Commons)'
    W = 1280
    rows = [
        # (photo file, first file of its record, the game's view, mode, crop of the game's picture or None)
        ('151386343_3840.jpg', '151386343_3840.jpg', 'kastell_ost', 'dag'),
        ('apr2026_park.jpg', '189699802_3840.jpg', 'farjan_nara', 'dag'),
        ('177362349.jpg', '177362349.jpg', 'farjan', 'dag'),
        ('natt_soderbergs.jpg', 'natt_soderbergs.jpg', 'kastell_ost', 'kvall'),
    ]
    tiles = []
    for photo, rec, view, mode in rows:
        ph = Image.open(os.path.join(R, photo)).convert('RGB')
        g0, g1 = pic(a, view, mode), pic(b, view, mode)
        if g0 is None or g1 is None:
            print(view, mode, 'saknas')
            continue
        H = round(W * g1.height / g1.width)
        row = Image.new('RGB', (3 * W + 16, H), (20, 20, 20))
        row.paste(label(fit(ph, W, H), f'foto: {credit(rec)}'), (0, 0))
        row.paste(label(fit(g0, W, H), f'spelet före: {view}, {"dag" if mode == "dag" else "kväll"}'), (W + 8, 0))
        row.paste(label(fit(g1, W, H), f'spelet efter: {view}, {"dag" if mode == "dag" else "kväll"}'), (2 * W + 16, 0))
        tiles.append(row)
    sheet = Image.new('RGB', (tiles[0].width, sum(t.height + 8 for t in tiles)), (20, 20, 20))
    y = 0
    for t in tiles:
        sheet.paste(t, (0, y))
        y += t.height + 8
    out = os.path.join(D, f'referensblad_{b}.jpg')
    sheet.save(out, quality=88)
    print(out, sheet.size)


def rorelse(tag, view):
    import glob
    import re
    fr = []
    for p in glob.glob(os.path.join(D, f'{tag}_{view}_t*.png')):
        t = float(re.search(r'_t([0-9_]+)\.png$', p).group(1).replace('_', '.'))
        fr.append((t, Image.open(p).convert('RGB')))
    fr.sort(key=lambda x: x[0])
    if not fr:
        print('inga bildrutor', tag, view)
        return
    W = 960
    cols = 3
    H = round(W * fr[0][1].height / fr[0][1].width)
    rows = (len(fr) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * (W + 6), rows * (H + 6)), (20, 20, 20))
    prev = None
    for i, (t, im) in enumerate(fr):
        note = ''
        if prev is not None:
            n, box = differ(prev, im, 8)
            note = f'   {n} bildpunkter ändrade sedan förra'
            print(f't {t:5.1f} s: {n} bildpunkter ändrade (mer än 8/255) sedan förra rutan, ruta {box}')
        sheet.paste(label(fit(im, W, H), f't = {t:g} s{note}', 18), ((i % cols) * (W + 6), (i // cols) * (H + 6)))
        prev = im
    out = os.path.join(D, f'rorelse_{tag}_{view}.jpg')
    sheet.save(out, quality=88)
    print(out, sheet.size)


if __name__ == '__main__':
    {'jamfor': jamfor, 'referens': referens, 'rorelse': rorelse}[sys.argv[1]](*sys.argv[2:4])
