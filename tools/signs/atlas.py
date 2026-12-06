"""Signed-distance glyph atlas for the street signs, house numbers and shop signs (docs/stan-skyltar-bygge.md).

    python3 -I tools/signs/atlas.py [out dir]      (default web/public/assets/city_next/signs)

Writes glyphs.png (1024 x 1024, one channel, 8 bits: 0.5 is the outline, 1 deep inside) and glyphs.json
(per face: cap height and per character advance, plane bounds and atlas bounds; plus the solid cell).

Faces (all SIL Open Font License 1.1, src_assets/skyltar/fonts/):
  sans   Jost, wght 680: the 1940s plate's Futura Condensed Bold (squeezed to 80 % in the layout, not here)
  num    Jost, wght 500: the numbers painted on the fanlight over the door
  serif  Libre Baskerville, wght 700: the antiqua on the shop boards and the dark green plate at Gåsgränd

Glyphs are drawn 8 times too big with PIL, the distance to the outline is measured with an exact Euclidean
distance transform (scipy) and averaged down, so the field is accurate to a fraction of an atlas pixel.
Each glyph gets its own box (shelf packing), padded by the spread. No kerning: PIL here has no raqm, and
the plates' capitals are set with +3 % tracking anyway.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FONTS = os.path.join(ROOT, 'src_assets', 'skyltar', 'fonts')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'web', 'public', 'assets', 'city_next', 'signs')

SIZE = 1024
EM = 64          # atlas pixels per em: Jost's capitals are 0.70 em, 45 px
SS = 8           # supersampling for the distance transform
SPREAD = 6       # atlas pixels from the outline to 0 or 1
SOLID = 40       # the solid block (plates, boards, rules, poles sample its centre)

SWEDISH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÅÄÖabcdefghijklmnopqrstuvwxyzåäö'
EXTRA = 'ÆØÉÜæøéüèáóñç'
DIGITS = '0123456789'
PUNCT = '-.,:;\'’"&/()!?+–#@%*'

FACES = {
    'sans': dict(path=os.path.join(FONTS, 'Jost.ttf'), wght=680, chars=SWEDISH + EXTRA + DIGITS + PUNCT),
    'num': dict(path=os.path.join(FONTS, 'Jost.ttf'), wght=500, chars=DIGITS + 'ABCDEFGHJKabcdefghjk-'),
    'serif': dict(path=os.path.join(FONTS, 'librebaskerville', 'LibreBaskerville.ttf'), wght=700,
                  chars=SWEDISH + EXTRA + DIGITS + PUNCT),
}


def data_chars():
    """Every character the sign and shop texts use, so the atlas is checked against the data, not a guess."""
    s = set()
    p = os.path.join(ROOT, 'src_assets', 'skyltar', 'streets.json')
    if os.path.exists(p):
        d = json.load(open(p))
        for x in d['signs']:
            for t in [x.get('street'), x.get('numbers'), x.get('kvarter')] + list(x.get('enamel_text') or []):
                if t:
                    s |= set(t)
        for h in d['house_numbers']:
            s |= set(h['number'] or '')
    p = os.path.join(ROOT, 'src_assets', 'utseende', 'houses.json')
    if os.path.exists(p):
        for h in json.load(open(p))['houses']:
            for sh in h.get('shops') or []:
                s |= set(sh.get('name') or '')
    s.discard(' ')
    return s


def load_face(path, wght, px):
    f = ImageFont.truetype(path, px)
    try:
        f.set_variation_by_axes([wght])
    except Exception as e:   # a static font: the weight is the file's
        print('no variation for', path, e)
    return f


def glyph_sdf(font, ch):
    """(sdf as uint8 array, left, top in em relative to pen origin on the baseline, y up) or None for blank."""
    l, t, r, b = font.getbbox(ch, anchor='ls')
    if r <= l or b <= t:
        return None
    pad = SPREAD * SS + SS
    w, h = r - l + 2 * pad, b - t + 2 * pad
    # whole atlas pixels: the box starts on a multiple of SS
    w += (-w) % SS
    h += (-h) % SS
    im = Image.new('L', (w, h), 0)
    ImageDraw.Draw(im).text((pad - l, pad - t), ch, font=font, anchor='ls', fill=255)
    a = np.asarray(im, dtype=np.uint8) > 127
    if not a.any():
        return None
    inside = distance_transform_edt(a)
    outside = distance_transform_edt(~a)
    d = (inside - outside) / SS                       # atlas pixels, + inside
    v = np.clip(0.5 + d / (2 * SPREAD), 0, 1)
    v = v.reshape(h // SS, SS, w // SS, SS).mean(axis=(1, 3))
    # plane box of the cell: pixel (0, 0) of the cell is at (l - pad, t - pad) supersampled px from the pen
    left = (l - pad) / (EM * SS)
    top = -(t - pad) / (EM * SS)
    return (np.round(v * 255).astype(np.uint8), left, top)


def main():
    os.makedirs(OUT, exist_ok=True)
    need = data_chars()
    atlas = np.zeros((SIZE, SIZE), np.uint8)
    # the solid block in the top left corner, padded with 255 so the mip levels stay solid at its centre
    atlas[0:SOLID, 0:SOLID] = 255
    cells = []
    meta = dict(size=SIZE, em_px=EM, spread_px=SPREAD, distance='value 0.5 on the outline, 1/(2*spread) per atlas px',
                solid=dict(uv=[SOLID / 2 / SIZE, SOLID / 2 / SIZE], note='sample the centre: SDF 1, any vertex colour'),
                faces={})
    for name, fc in FACES.items():
        font = load_face(fc['path'], fc['wght'], EM * SS)
        chars = sorted(set(fc['chars']) | (need if name in ('sans', 'serif') else set()))
        H = font.getbbox('H', anchor='ls')
        cap = (H[3] - H[1]) / (EM * SS)
        x = font.getbbox('x', anchor='ls')
        xh = (x[3] - x[1]) / (EM * SS)
        face = dict(file=os.path.relpath(fc['path'], ROOT), wght=fc['wght'], cap=round(cap, 4), xheight=round(xh, 4),
                    space=round(font.getlength(' ') / (EM * SS), 4), glyphs={})
        for ch in chars:
            adv = font.getlength(ch) / (EM * SS)
            g = glyph_sdf(font, ch)
            face['glyphs'][ch] = dict(adv=round(adv, 4))
            if g is not None:
                cells.append((name, ch, g))
        meta['faces'][name] = face
    # shelf packing, tallest first
    cells.sort(key=lambda c: -c[2][0].shape[0])
    x, y, row_h = SOLID + 2, 0, 0
    for name, ch, (arr, left, top) in cells:
        h, w = arr.shape
        if x + w > SIZE:
            x, y = 0, y + row_h + 1
            row_h = 0
            if y < SOLID + 2:
                x = SOLID + 2
        if y + h > SIZE:
            raise SystemExit('atlas full at ' + name + ' ' + ch)
        atlas[y:y + h, x:x + w] = arr
        g = meta['faces'][name]['glyphs'][ch]
        g['plane'] = [round(left, 4), round(top - h / EM, 4), round(left + w / EM, 4), round(top, 4)]   # l b r t, em
        g['uv'] = [round(x / SIZE, 6), round((y + h) / SIZE, 6), round((x + w) / SIZE, 6), round(y / SIZE, 6)]   # u0 v0(bottom) u1 v1(top), image rows from the top
        x += w + 1
        row_h = max(row_h, h)
    used = y + row_h
    missing = sorted(c for c in need if c not in meta['faces']['sans']['glyphs'])
    meta['coverage'] = dict(data_chars=''.join(sorted(need)), missing_sans=''.join(missing), rows_used_px=used,
                            glyph_cells=len(cells))
    meta['uv_note'] = 'uv v counts from the top of the image (texture.flipY = false)'
    Image.fromarray(atlas, 'L').save(os.path.join(OUT, 'glyphs.png'), optimize=True)
    with open(os.path.join(OUT, 'glyphs.json'), 'w') as f:
        json.dump(meta, f, ensure_ascii=False, separators=(',', ':'))
    print('glyphs', len(cells), 'rows used', used, 'of', SIZE, 'data chars', len(need), 'missing', missing,
          'png', os.path.getsize(os.path.join(OUT, 'glyphs.png')), 'bytes')


if __name__ == '__main__':
    main()
