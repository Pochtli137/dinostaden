"""Before/after sheets of the heroes' locomotion from two sets of frames rendered by blender/anims.py in real-time
mode (real=<s> n=<frames>), one sheet per hero and clip:

    python3 tools/anims/compare_sheets.py <before frames dir> <after frames dir> <out dir> [girl15 boy15] [clips=walk,jog,sprint]

Rows: side before, side after, back before, back after. Frames are at equal game time, the clip at the time scale the
game plays it and the ground (0.5 m checker) scrolling at the game's speed, so a planted foot keeps its tile and the
number of steps in the strip is the number she takes in that time.
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

FONT = '/System/Library/Fonts/Supplemental/Arial.ttf'
NAME = {'girl15': 'tjejen', 'boy15': 'killen', 'girl': 'tjejen (vuxen)', 'boy': 'killen (vuxen)'}
CROP = 300          # px of the 440 px wide frame, around the middle


def fmt(x, d=2):
    return f'{x:.{d}f}'.replace('.', ',')


def main():
    a, b, out = sys.argv[1:4]
    rest = sys.argv[4:]
    heroes = [x for x in rest if '=' not in x] or ['girl15', 'boy15']
    clips = [x.split('=', 1)[1].split(',') for x in rest if x.startswith('clips=')]
    clips = clips[0] if clips else ['walk', 'jog', 'sprint']
    os.makedirs(out, exist_ok=True)
    font = ImageFont.truetype(FONT, 22)
    small = ImageFont.truetype(FONT, 16)
    for h in heroes:
        for c in clips:
            info = {k: json.load(open(os.path.join(d, f'{h}_{c}.json'))) for k, d in (('före', a), ('efter', b))}
            n = len(info['efter']['times'])
            rows = [('före', 'side', a), ('efter', 'side', b), ('före', 'back', a), ('efter', 'back', b)]
            fr = Image.open(os.path.join(a, f'{h}_{c}_side_0.png'))
            W, H = fr.size
            x0 = (W - CROP) // 2
            top, lab = 40, 22
            sheet = Image.new('RGB', (120 + CROP * n, top + len(rows) * (H + lab)), (250, 250, 248))
            d = ImageDraw.Draw(sheet)
            dt = info['efter']['times'][1] - info['efter']['times'][0]
            title = (f'{NAME.get(h, h)}, {c}, en bild var {fmt(dt * 1000, 0)} ms i spelets tid, marken rullar med spelets '
                     f'fart {fmt(info["efter"]["ground_speed_mps"], 1)} m/s.  ')
            title += '  '.join(f'{k}: klippet i {fmt(v["time_scale"])} gånger, en cykel på '
                               f'{fmt(v["duration_s"] / v["time_scale"], 2)} s'
                               for k, v in info.items())
            d.text((12, 10), title, fill=(20, 20, 20), font=font)
            for r, (when, view, src) in enumerate(rows):
                y = top + r * (H + lab)
                d.text((12, y + lab + H // 2 - 10), f'{when}\n{"sidan" if view == "side" else "bakifrån"}',
                       fill=(20, 20, 20) if when == 'efter' else (120, 120, 120), font=font)
                for k in range(n):
                    p = os.path.join(src, f'{h}_{c}_{view}_{k}.png')
                    if not os.path.exists(p):
                        continue
                    im = Image.open(p).convert('RGB').crop((x0, 0, x0 + CROP, H))
                    sheet.paste(im, (120 + CROP * k, y + lab))
                    if r == 0:
                        d.text((120 + CROP * k + 8, y + 2), f'{fmt(info["efter"]["times"][k], 2)} s', fill=(60, 60, 60),
                               font=small)
            p = os.path.join(out, f'{h}_{c}.png')
            sheet.save(p, optimize=True)
            print(p)


if __name__ == '__main__':
    main()
