"""The water before and after, beside a real photo from about the same place (web/scripts/vatten_bilder.mjs).

    python3 -I tools/water/jamforelse.py [before tag] [after tag]      (default fore efter)

In:  blender/cache/vatten/<tag>_<place>_<dag|kvall>.png, the photos in src_assets/vatten_ref/ (kallor.json: title,
     licence, page; Wikimedia Commons). Out: blender/cache/vatten/jamforelse_vatten.jpg
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SHOTS = os.path.join(ROOT, 'blender', 'cache', 'vatten')
REFS = os.path.join(ROOT, 'src_assets', 'vatten_ref')

# place, what it is, the photo
ROWS = [
    ('skeppsbron_dag', 'Skeppsbron mot Skeppsholmen, dag', 'c_152068718.jpg'),
    ('skeppsbron_kvall', 'Skeppsbron, kväll', 'c_58041315.jpg'),
    ('slussen_dag', 'Slussen, Saltsjön mot Stadsgården, dag', 'c_152068761.jpg'),
    ('strommen_dag', 'Slottskajen mot Strömmen, dag', 'c_152068696.jpg'),
    ('strommen_kvall', 'Slottskajen mot Strömmen, kväll', 'c_25614440.jpg'),
    ('baten_kvall', 'Kajscenen i Båten, kväll', 'c_43992476.jpg'),
    ('farjan_dag', 'Från färjan mitt på vattnet, dag', 'c_152068752.jpg'),
    ('farjan_kolvatten_dag', 'Färjans kölvatten, dag', None),
    ('skeppsholmen_dag', 'Skeppsholmens strand mot Gamla stan, dag', 'c_62937214.jpg'),
    ('skeppsholmen_kvall', 'Skeppsholmens strand, kväll', None),
]
W, H = 560, 315


def font(size):
    for f in ['/System/Library/Fonts/Helvetica.ttc', '/System/Library/Fonts/Supplemental/Arial.ttf']:
        if os.path.exists(f):
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def tile(path, crop_wide=True):
    if not path or not os.path.exists(path):
        im = Image.new('RGB', (W, H), (40, 40, 40))
        ImageDraw.Draw(im).text((20, H // 2 - 10), 'saknas', fill=(160, 160, 160), font=font(20))
        return im
    im = Image.open(path).convert('RGB')
    # fill W x H, cropped in the middle
    s = max(W / im.width, H / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x, y = (im.width - W) // 2, (im.height - H) // 2
    return im.crop((x, y, x + W, y + H))


def main():
    before = sys.argv[1] if len(sys.argv) > 1 else 'fore'
    after = sys.argv[2] if len(sys.argv) > 2 else 'efter'
    src = json.load(open(os.path.join(REFS, 'kallor.json'))) if os.path.exists(os.path.join(REFS, 'kallor.json')) else {}
    head, lab = 44, 30
    sheet = Image.new('RGB', (W * 3 + 40, head + len(ROWS) * (H + lab) + 10), (20, 20, 22))
    d = ImageDraw.Draw(sheet)
    for i, t in enumerate(['Före', 'Efter', 'Foto, ungefär samma plats']):
        d.text((10 + i * (W + 10), 10), t, fill=(240, 240, 240), font=font(24))
    for r, (place, what, ref) in enumerate(ROWS):
        y = head + r * (H + lab)
        d.text((10, y + 4), what, fill=(230, 200, 120), font=font(19))
        for c, p in enumerate([os.path.join(SHOTS, f'{before}_{place}.png'), os.path.join(SHOTS, f'{after}_{place}.png'),
                               os.path.join(REFS, ref) if ref else None]):
            sheet.paste(tile(p), (10 + c * (W + 10), y + lab))
        if ref and ref in src:
            m = src[ref]
            cred = f"{m['title'].replace('File:', '')[:70]} · {m['license']} · Wikimedia Commons"
            d.rectangle((10 + 2 * (W + 10), y + lab + H - 22, 10 + 2 * (W + 10) + W, y + lab + H), fill=(0, 0, 0))
            d.text((14 + 2 * (W + 10), y + lab + H - 19), cred, fill=(220, 220, 220), font=font(13))
    out = os.path.join(SHOTS, 'jamforelse_vatten.jpg')
    sheet.save(out, quality=86)
    print(out, sheet.size)


if __name__ == '__main__':
    main()
