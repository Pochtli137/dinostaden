"""Comparison sheets for Munkbroleden, the station and Slussen (docs/munkbroleden-slussen.md): the game's picture
from each camera point (web/scripts/munkbro_bilder.mjs SET=stracka) beside dated reference photos.

    python3 -I tools/slice/munkbro_blad.py fore            # docs/munkbroleden-slussen/blad_<n>.jpg from <tag>_*.png
    python3 -I tools/slice/munkbro_blad.py fore efter      # before and after beside the references

References: Mapillary (src_assets/munkbro-slussen/mly, CC BY-SA 4.0, tools/slice/munkbro_ref.py) and Wikimedia
Commons (src_assets/munkbro-slussen/commons, licence per file in kallor.json, tools/slice/munkbro_commons.py).
A panorama is cut round the game view's heading (the picture's centre is its compass angle).
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SHOTS = os.path.join(ROOT, 'blender', 'cache', 'munkbro')
SRC = os.path.join(ROOT, 'src_assets', 'munkbro-slussen')
OUT = os.path.join(ROOT, 'docs', 'munkbroleden-slussen')
# view: (heading of the game view, [references]); a reference is 'm:<mapillary file prefix>' or 'c:<commons nr>',
# with an optional '@<heading>' to cut a panorama elsewhere than the view's heading
VIEWS = [
    ('s01_riddarhustorget', 170, ['m:riddarhustorget_0', 'c:22']),
    ('s02_munkbron_n', 170, ['m:munkbron_n_0', 'c:04']),
    ('s03_munkbron_s', 170, ['m:munkbron_s_0', 'm:munkbron_n_1@200']),
    ('s04_leden_mitt', 165, ['m:leden_mitt_0', 'm:leden_mitt_1']),
    ('s05_station_n', 150, ['m:station_n_0@200', 'm:station_n_1']),
    ('s06_entre_syd', 320, ['m:station_entre_0', 'c:14']),
    ('s07_malartorget', 290, ['m:malartorget_0', 'c:00']),
    ('s08_malartorget_kaj', 300, ['m:malartorget_kaj_0', 'c:01']),
    ('s09_munkbrohamnen', 150, ['c:15', 'c:13']),
    ('s10_kornhamn_v', 110, ['m:kornhamn_v_0', 'c:07']),
    ('s11_kornhamn_mitt', 100, ['m:kornhamn_mitt_1', 'c:08']),
    ('s12_kornhamn_o', 120, ['m:kornhamn_o_0', 'm:kornhamn_o_1']),
    ('s13_slussplan_v', 130, ['m:slussplan_v_0', 'm:slussplan_v_1']),
    ('s14_slussplan', 200, ['m:slussplan_0', 'c:09']),
    ('s15_vattentorget', 150, ['m:vattentorget_1', 'c:17']),
    ('s16_slussbron_n', 200, ['m:slussbron_n_0', 'm:slussbron_n_1@200']),
    ('s17_slussen_mitt', 200, ['m:slussbron_mitt_0@330', 'm:slussbron_mitt_1@200']),
    ('s18_skeppsbron_s', 200, ['m:skeppsbron_s_0', 'c:19']),
]
W, H = 560, 315


def font(n=12):
    for p in ('/System/Library/Fonts/Supplemental/Arial.ttf', '/System/Library/Fonts/Helvetica.ttc'):
        if os.path.exists(p):
            return ImageFont.truetype(p, n)
    return ImageFont.load_default()


def fit(im):
    w, h = im.size
    k = max(W / w, H / h)
    im = im.resize((max(W, round(w * k)), max(H, round(h * k))))
    x, y = (im.width - W) // 2, (im.height - H) // 2
    return im.crop((x, y, x + W, y + H))


def ref(spec, heading, mly, com):
    at = None
    if '@' in spec:
        spec, at = spec.split('@')
    kind, key = spec.split(':')
    if kind == 'm':
        r = next((i for i in mly if i['file'].startswith(key + '_2')), None)
        if r is None:
            return None, spec + ' saknas'
        im = Image.open(os.path.join(SRC, 'mly', r['file'])).convert('RGB')
        if r['pano']:
            w, h = im.size
            d = ((float(at) if at else heading) - (r['compass'] or 0) + 180) % 360 - 180
            cx = int(w / 2 + d / 360 * w)
            half = int(w * 50 / 360)
            im = Image.fromarray(__import__('numpy').roll(__import__('numpy').asarray(im), w // 2 - cx, axis=1))
            im = im.crop((w // 2 - half, int(h * 0.30), w // 2 + half, int(h * 0.72)))
        return fit(im), f"Mapillary {r['date']}, {r.get('creator') or 'okänd'}, CC BY-SA 4.0"
    r = next((i for i in com if i['file'] == key + '.jpg'), None)
    if r is None:
        return None, spec + ' saknas'
    im = Image.open(os.path.join(SRC, 'commons', r['file'])).convert('RGB')
    return fit(im), f"Commons {r['date'][:10]}, {r['author'][:28]}, {r['licence']}"


def main(tags):
    os.makedirs(OUT, exist_ok=True)
    mly = json.load(open(os.path.join(SRC, 'mly', 'index.json')))
    com = json.load(open(os.path.join(SRC, 'commons', 'kallor.json')))
    f = font()
    cols = len(tags) + 2
    per = 6
    for s in range(0, len(VIEWS), per):
        rows = VIEWS[s:s + per]
        sh = Image.new('RGB', (cols * W, len(rows) * (H + 18)), '#1c1c1c')
        d = ImageDraw.Draw(sh)
        for k, (name, heading, refs) in enumerate(rows):
            y = k * (H + 18)
            for c, tag in enumerate(tags):
                p = os.path.join(SHOTS, f'{tag}_{name}.png')
                if os.path.exists(p):
                    sh.paste(fit(Image.open(p).convert('RGB')), (c * W, y))
                d.text((c * W + 4, y + H + 2), f'{name}  spelet {tag}', fill='#fff', font=f)
            for c, spec in enumerate(refs[:2]):
                im, cap = ref(spec, heading, mly, com)
                if im:
                    sh.paste(im, ((len(tags) + c) * W, y))
                d.text(((len(tags) + c) * W + 4, y + H + 2), cap, fill='#fff', font=f)
        out = os.path.join(OUT, f"blad_{'_'.join(tags)}_{s // per + 1}.jpg")
        sh.save(out, quality=82)
        print(out)


if __name__ == '__main__':
    main(sys.argv[1:] or ['fore'])
