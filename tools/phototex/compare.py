"""The choice sheet for the photo-textured test: Blender plaster | Mapillary photo texture | the real photo.

    python3 -I tools/phototex/compare.py [view]

In:  blender/cache/pilot_<view>_blender.png, pilot_<view>_blender_photo.png (blender/pilot_gamla_stan.py with and
     without --phototex) and pilot_photo_<view>_0.jpg (tools/pilot/reference_photos.py).
Out: blender/cache/phototex_<view>_compare.png. The photo column is the facit: a real Mapillary photo from near the
     spot, taken from 2.3 m and not 4.5 m up, so it is not the exact game view.
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, 'blender', 'cache')


def font(size):
    for f in ('/System/Library/Fonts/SFNS.ttf', '/System/Library/Fonts/Helvetica.ttc'):
        if os.path.exists(f):
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def main():
    view = sys.argv[1] if len(sys.argv) > 1 else 'vasterlanggatan'
    cols = [('Blender-puts', f'pilot_{view}_blender.png'),
            ('Fototextur ur Mapillary', f'pilot_{view}_blender_photo.png'),
            ('Facit: Mapillary-foto (2,3 m upp, inte spelkameran)', f'pilot_photo_{view}_0.jpg')]
    W, H, pad, head, foot = 1280, 720, 16, 54, 44
    out = Image.new('RGB', (3 * W + 4 * pad, H + head + foot + pad), (245, 244, 240))
    dr = ImageDraw.Draw(out)
    for i, (title, fn) in enumerate(cols):
        im = Image.open(os.path.join(CACHE, fn)).convert('RGB').resize((W, H), Image.LANCZOS)
        x = pad + i * (W + pad)
        out.paste(im, (x, head))
        dr.text((x, 14), title, fill=(20, 20, 20), font=font(30))
    man = json.load(open(os.path.join(ROOT, 'src_assets', 'gamla-stan', 'phototex', view, 'manifest.json')))
    who = ', '.join(f"{c['creator']} {c['year']}" for c in man['credits'])
    dr.text((pad, head + H + 10), f'Fasadfoton: Mapillary, {who}, CC BY-SA 4.0. Kartdata © OpenStreetMap-bidragsgivare.',
            fill=(70, 70, 70), font=font(22))
    path = os.path.join(CACHE, f'phototex_{view}_compare.png')
    out.save(path)
    print(path)


if __name__ == '__main__':
    main()
