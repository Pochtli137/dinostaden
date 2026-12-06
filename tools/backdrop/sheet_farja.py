"""The backdrop from the water, before and after, day and evening, beside a photo from Wikimedia Commons.

    python3 -I tools/backdrop/sheet_farja.py fore efter    # blender/cache/kuliss/<tag>_<view>_<dag|kvall>.png

The pictures come from web/scripts/kuliss_bilder.mjs; the photos are src_assets/backdrop/commons/ (kallor.json: title,
licence, photographer), downloaded by hand for these views. Out: blender/cache/kuliss/jamforelse.jpg
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DIR = os.path.join(ROOT, 'blender', 'cache', 'kuliss')
REF = os.path.join(ROOT, 'src_assets', 'backdrop', 'commons')
# view: the photo nearest to it (not the same spot: from the water or the quays across)
VIEWS = [
    ('farjan', 'c_56598301.jpg'),          # Djurgården and Gröna Lund across Saltsjön
    ('farjan_soder', 'c_56598292.jpg'),    # Stadsgården: the cliff, Katarina on top
    ('brygga_soder', 'c_82733327.jpg'),    # Stadsgården's cliff
    ('slussen', 'c_19657200.jpg'),         # Stadsgårdskajen east from Slussen
    ('slussen_vast', 'c_43767084.jpg'),    # Söder Mälarstrand at night
    ('blasieholmen', 'c_59426923.jpg'),    # Blasieholmen and Skeppsholmen from Södermalm
    ('brygga', 'c_56598301.jpg'),
    ('farjan_s', 'c_5150415.jpg'),         # Stockholm at night (Slussen)
]
W, H = 420, 236


def main():
    fore, efter = sys.argv[1], sys.argv[2]
    kall = json.load(open(os.path.join(REF, 'kallor.json'))) if os.path.exists(os.path.join(REF, 'kallor.json')) else {}
    try:
        font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 15)
    except Exception:
        font = ImageFont.load_default()
    rows = [v for v in VIEWS if os.path.exists(os.path.join(DIR, f'{efter}_{v[0]}_dag.png'))]
    cols = [(fore, 'dag', 'Före, dag'), (efter, 'dag', 'Efter, dag'), (fore, 'kvall', 'Före, kväll'), (efter, 'kvall', 'Efter, kväll')]
    sheet = Image.new('RGB', (5 * (W + 8) + 8, 40 + len(rows) * (H + 30)), (24, 24, 24))
    d = ImageDraw.Draw(sheet)
    for k, (_, _, t) in enumerate(cols + [(None, None, 'Foto (Wikimedia Commons)')]):
        d.text((8 + k * (W + 8), 12), t, fill=(235, 235, 235), font=font)
    for i, (v, ref) in enumerate(rows):
        y = 40 + i * (H + 30)
        for k, (tag, kind, _) in enumerate(cols):
            p = os.path.join(DIR, f'{tag}_{v}_{kind}.png')
            if os.path.exists(p):
                sheet.paste(Image.open(p).convert('RGB').resize((W, H)), (8 + k * (W + 8), y))
        rp = os.path.join(REF, ref)
        if os.path.exists(rp):
            im = Image.open(rp).convert('RGB')
            im = im.resize((W, int(im.height * W / im.width)))
            sheet.paste(im.crop((0, max(0, (im.height - H) // 2), W, max(0, (im.height - H) // 2) + H)), (8 + 4 * (W + 8), y))
            k_ = kall.get(ref, {})
            cap = f"{k_.get('title', ref)[5:60]} ({k_.get('license', '')})"
            d.text((8 + 4 * (W + 8), y + H + 4), cap, fill=(170, 170, 170), font=font)
        d.text((8, y + H + 4), v, fill=(200, 200, 200), font=font)
    out = os.path.join(DIR, 'jamforelse.jpg')
    sheet.save(out, quality=85)
    print(out)


if __name__ == '__main__':
    main()
