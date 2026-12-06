"""Side-by-side sheet for the pilot: Google tiles | Blender from OSM | the real place (Mapillary), one row per view.

    python3 -I tools/pilot/compare_sheet.py

Reads blender/cache/pilot_<view>_{google,blender}.png and pilot_photo_<view>_0.jpg (+ pilot_photo_credits.json),
writes blender/cache/pilot_compare.png. Views come from tools/pilot/views.json; the extra view gets its own row,
labelled as not being the game camera. A missing image leaves a grey cell with a note.
"""
import json
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, 'blender', 'cache')
V = json.load(open(os.path.join(ROOT, 'tools', 'pilot', 'views.json')))
CREDITS = os.path.join(CACHE, 'pilot_photo_credits.json')
CW, CH = 800, 450          # cell
PAD, HEAD, ROWHEAD, FOOT = 16, 54, 40, 26
COLS = [('google', 'Google Photorealistic 3D Tiles (via Cesium ion)'), ('blender', 'Blender, byggt från OSM (pilot)'),
        ('photo', 'Verkligheten (Mapillary)')]


def font(size, bold=False):
    for p in (('/System/Library/Fonts/Supplemental/Arial Bold.ttf' if bold else '/System/Library/Fonts/Supplemental/Arial.ttf'),
              '/System/Library/Fonts/Helvetica.ttc'):
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def fit(im):
    w, h = im.size
    s = max(CW / w, CH / h)
    im = im.resize((round(w * s), round(h * s)), Image.LANCZOS)
    x, y = (im.width - CW) // 2, (im.height - CH) // 2
    return im.crop((x, y, x + CW, y + CH))


def main():
    credits = json.load(open(CREDITS)) if os.path.exists(CREDITS) else {}
    views = [v for v in V['views'] if not v['extra']] + [v for v in V['views'] if v['extra']]
    W = PAD + len(COLS) * (CW + PAD)
    H = HEAD + len(views) * (ROWHEAD + CH + FOOT) + PAD
    sheet = Image.new('RGB', (W, H), (246, 245, 242))
    d = ImageDraw.Draw(sheet)
    fh, fr, fs = font(24, True), font(21, True), font(15)
    for c, (key, label) in enumerate(COLS):
        d.text((PAD + c * (CW + PAD), 16), label, fill=(20, 20, 20), font=fh)
    y = HEAD
    for v in views:
        title = v['title']
        d.text((PAD, y + 8), title, fill=(150, 40, 20) if v['extra'] else (20, 20, 20), font=fr)
        y += ROWHEAD
        for c, (key, label) in enumerate(COLS):
            x = PAD + c * (CW + PAD)
            if key == 'photo':
                path = os.path.join(CACHE, f'pilot_photo_{v["name"]}_0.jpg')
            else:
                path = os.path.join(CACHE, f'pilot_{v["name"]}_{key}.png')
            note = ''
            if os.path.exists(path):
                sheet.paste(fit(Image.open(path).convert('RGB')), (x, y))
                if key == 'photo':
                    cr = credits.get(f'{v["name"]}_0', {})
                    note = f'Foto: {cr.get("creator", "?")}, Mapillary {cr.get("id", "?")}, {cr.get("year", "")}, CC BY-SA 4.0'
                    if cr.get('note'):
                        note += f'. {cr["note"].split(",")[0]}'
            else:
                d.rectangle((x, y, x + CW, y + CH), fill=(205, 205, 205))
                msg = 'inget foto mot gavelraden' if key == 'photo' and v['name'].startswith('stortorget') else 'saknas'
                d.text((x + 24, y + CH // 2 - 10), msg, fill=(60, 60, 60), font=fr)
            if note:
                d.text((x, y + CH + 5), note[:118], fill=(70, 70, 70), font=fs)
        y += CH + FOOT
    out = os.path.join(CACHE, 'pilot_compare.png')
    sheet.save(out, optimize=True)
    print(out, sheet.size)


if __name__ == '__main__':
    main()
