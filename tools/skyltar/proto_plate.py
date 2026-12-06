"""Prototype street-name plates (Stockholm's 1940s model) drawn with free fonts, next to a real one, for the spec.

    python3 -I tools/skyltar/proto_plate.py <out.png>

Layout from the Commons photos (docs/stan-skyltar.md): white plate, black rule at 52 % of the height, name on top left
aligned with cap height 0.28 H, numbers bottom right at 0.28 H, "kv. <block>" bottom left at 0.15 H, margins 0.05 W.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
F = os.path.join(ROOT, 'src_assets', 'skyltar', 'fonts')


def font(path, size, wght=None):
    f = ImageFont.truetype(path, size)
    if wght:
        try:
            f.set_variation_by_axes([wght])
        except Exception:
            pass
    return f


def plate(name, nums, kv, fpath, wght=None, squeeze=1.0, H=192, label=''):
    cap = int(H * 0.28)
    big = font(fpath, int(cap / 0.70), wght)         # cap height is about 0.70 em for these faces
    small = font(fpath, int(H * 0.15 / 0.70), wght)
    def width(txt, f):
        return f.getbbox(txt)[2] * squeeze
    m = int(H * 0.16)
    W = int(max(width(name, big), width(nums, big) + width('kv. ' + kv, small) + m) + 2 * m)
    S = 4
    im = Image.new('RGB', (int(W / squeeze) * 1, H), (246, 246, 242))
    d = ImageDraw.Draw(im)
    # draw unsqueezed then scale x
    d.text((m / squeeze, H * 0.06), name, font=big, fill=(18, 18, 18))
    d.rectangle([0, int(H * 0.50), im.width, int(H * 0.535)], fill=(18, 18, 18))
    if nums:
        d.text((im.width - m / squeeze - big.getbbox(nums)[2], H * 0.56), nums, font=big, fill=(18, 18, 18))
    d.text((m / squeeze, H * 0.70), 'kv. ' + kv, font=small, fill=(18, 18, 18))
    im = im.resize((W, H), Image.LANCZOS)
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W - 1, H - 1], outline=(150, 150, 150))
    return im, label


def main():
    out = sys.argv[1]
    rows = [
        plate('Västerlånggatan', '19-41', 'Morpheus', os.path.join(F, 'Jost.ttf'), 650, 0.80, label='Jost 650, 80 % bredd'),
        plate('Västerlånggatan', '19-41', 'Morpheus', os.path.join(F, 'BarlowCondensed-SemiBold.ttf'), None, 1.0, label='Barlow Condensed SemiBold'),
        plate('Västerlånggatan', '19-41', 'Morpheus', os.path.join(F, 'LeagueGothic.ttf'), None, 1.0, label='League Gothic'),
        plate('Mårten Trotzigs Gränd', '', 'Diana', os.path.join(F, 'Jost.ttf'), 650, 0.80, label='Jost 650, 80 %'),
        plate('Köpmantorget', '1', 'Perseus', os.path.join(F, 'Jost.ttf'), 650, 0.80, label='Jost 650, 80 %'),
    ]
    ref = Image.open(os.path.join(ROOT, 'src_assets', 'skyltar', 'commons', 'c04.jpg')).convert('RGB')
    ref.thumbnail((700, 300))
    ref2 = Image.open(os.path.join(ROOT, 'src_assets', 'skyltar', 'commons', 'c12.jpg')).convert('RGB')
    ref2.thumbnail((700, 300))
    Wt = max(max(r.width for r, _ in rows), ref.width + ref2.width + 20) + 40
    Ht = sum(r.height + 40 for r, _ in rows) + max(ref.height, ref2.height) + 60
    S = Image.new('RGB', (Wt, Ht), (60, 60, 60))
    d = ImageDraw.Draw(S)
    y = 10
    d.text((20, y), 'Foto (Commons, CC BY-SA 4.0 / 3.0): Köpmantorget 1, Västerlånggatan 4-2', fill=(255, 255, 0))
    S.paste(ref, (20, y + 16))
    S.paste(ref2, (40 + ref.width, y + 16))
    y += max(ref.height, ref2.height) + 40
    for r, lab in rows:
        d.text((20, y), lab, fill=(255, 255, 0))
        S.paste(r, (20, y + 16))
        y += r.height + 40
    S.save(out)


if __name__ == '__main__':
    main()
