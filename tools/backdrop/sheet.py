"""The backdrop's comparison sheet: each view before, after and a Mapillary photo from about the same spot.

    python3 -I tools/backdrop/sheet.py bk0 efter       # blender/cache/vy_<before>_*.png, vy_<after>_*.png

Out: blender/cache/kuliss_jamforelse.jpg. The photos are src_assets/backdrop/mapillary/ (tools/backdrop/fetch_refs.py,
CC BY-SA 4.0, the photographer in the caption).
"""
import json
import os
import sys
from datetime import datetime, timezone

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, 'blender', 'cache')
REF = os.path.join(ROOT, 'src_assets', 'backdrop', 'mapillary')
VIEWS = ['k_slussen', 'n_slussen_v', 'n_sodermalm', 'k_riddarholmsbron', 'n_riddarholmen', 'n_helgeandsholmen',
         'k_mynttorget', 'n_blasieholmen', 'k_slottskajen', 'k_skeppsholmen']
W, H = 560, 315


def main():
    fore, efter = sys.argv[1], sys.argv[2]
    refs = json.load(open(os.path.join(REF, 'refs.json')))
    try:
        font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 18)
    except Exception:
        font = ImageFont.load_default()
    rows = [v for v in VIEWS if os.path.exists(os.path.join(CACHE, f'vy_{efter}_{v}.png'))]
    sheet = Image.new('RGB', (3 * W + 40, 50 + len(rows) * (H + 34)), (24, 24, 24))
    d = ImageDraw.Draw(sheet)
    for k, t in enumerate(('Före', 'Efter', 'Mapillary')):
        d.text((10 + k * (W + 10), 14), t, fill=(235, 235, 235), font=font)
    for i, v in enumerate(rows):
        y = 50 + i * (H + 34)
        for k, tag in enumerate((fore, efter)):
            p = os.path.join(CACHE, f'vy_{tag}_{v}.png')
            if os.path.exists(p):
                sheet.paste(Image.open(p).convert('RGB').resize((W, H)), (10 + k * (W + 10), y))
        cap = v
        r = (refs.get(v) or [None])[0]
        if r:
            im = Image.open(os.path.join(REF, r['file'])).convert('RGB')
            im.thumbnail((W, H))
            sheet.paste(im, (10 + 2 * (W + 10), y))
            when = datetime.fromtimestamp(r['captured_at'] / 1000, timezone.utc).strftime('%Y-%m-%d')
            cap += f"   foto: {r.get('creator')} {when}, {r.get('dist_m')} m bort, Mapillary CC BY-SA 4.0"
        d.text((10, y + H + 6), cap, fill=(200, 200, 200), font=font)
    out = os.path.join(CACHE, 'kuliss_jamforelse.jpg')
    sheet.save(out, quality=86)
    print(out, sheet.size)


if __name__ == '__main__':
    main()
