"""Contact sheets from the frames blender/anims.py renders: blender/cache/anims_<hero>_<clip>.png.

    python3 tools/anims/sheets.py

One sheet per hero and clip: the top row is the side view (the ground's 0.5 m checker scrolls at the clip's ground
speed, so a planted foot keeps its tile), the bottom row the game camera at native 1080p size. Each frame is labelled
with its time in the clip; the title carries the clip's measured ground speed and the lowest sole point
(blender/cache/anims_measure.json).
"""
import json
import os

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(ROOT, 'blender', 'cache')
FRAMES = os.path.join(CACHE, 'anims_frames')
HERO = {'girl': 'tjejen', 'boy': 'killen'}
CELL = 480
FONT = '/System/Library/Fonts/Supplemental/Arial.ttf'


def fmt(x, d=2):
    return f'{x:.{d}f}'.replace('.', ',')


def main():
    meta = json.load(open(os.path.join(CACHE, 'anims_measure.json')))
    font = ImageFont.truetype(FONT, 26)
    small = ImageFont.truetype(FONT, 20)
    made = []
    for f in sorted(os.listdir(FRAMES)):
        if not f.endswith('.json'):
            continue
        info = json.load(open(os.path.join(FRAMES, f)))
        hero, clip = f[:-5].split('_', 1)
        n = len(info['times'])
        side = [Image.open(os.path.join(FRAMES, f'{hero}_{clip}_side_{k}.png')).convert('RGB') for k in range(n)]
        game = [Image.open(os.path.join(FRAMES, f'{hero}_{clip}_game_{k}.png')).convert('RGB') for k in range(n)]
        top, lab = 56, 30
        H = top + lab + side[0].height + lab + game[0].height
        sheet = Image.new('RGB', (CELL * n, H), (250, 250, 248))
        d = ImageDraw.Draw(sheet)
        m = meta['heroes'][hero]['clips'].get(clip)
        title = f'{HERO[hero]}, {clip}, {fmt(info["duration_s"], 3)} s'
        if info['ground_speed_mps']:
            title += f', marken rullar med {fmt(info["ground_speed_mps"])} m/s'
        if m:
            title += f', lägsta sulpunkt {fmt(100 * m["lowest_point_min_m"])} till {fmt(100 * m["lowest_point_max_m"])} cm'
        title += '.  Överst från sidan (rutor 0,5 m), nederst spelkameran i 1080p-storlek.'
        d.text((16, 14), title, fill=(20, 20, 20), font=font)
        for k in range(n):
            x = CELL * k
            d.text((x + 12, top + 4), f't = {fmt(info["times"][k])} s', fill=(60, 60, 60), font=small)
            sheet.paste(side[k], (x + (CELL - side[k].width) // 2, top + lab))
            sheet.paste(game[k], (x + (CELL - game[k].width) // 2, top + lab + side[0].height + lab))
            if k:
                d.line([(x, top), (x, H)], fill=(200, 200, 200), width=2)
        out = os.path.join(CACHE, f'anims_{hero}_{clip}.png')
        sheet.save(out, optimize=True)
        made.append(out)
    print(len(made), 'sheets, e.g.', made[0])


if __name__ == '__main__':
    main()
