"""Side by side: the reference photo and the Cycles render from (roughly) its viewpoint, same height.

    python3 -I blender/landmarks/sheet.py OUT.jpg REF RENDER [REF RENDER ...]
"""
import sys

from PIL import Image, ImageDraw


def main():
    out, pairs = sys.argv[1], sys.argv[2:]
    H = 640
    rows = []
    for ref, ren in zip(pairs[::2], pairs[1::2]):
        a = Image.open(ref).convert('RGB')
        b = Image.open(ren).convert('RGB')
        a = a.resize((round(a.width * H / a.height), H))
        b = b.resize((round(b.width * H / b.height), H))
        row = Image.new('RGB', (a.width + b.width + 8, H), 'white')
        row.paste(a, (0, 0))
        row.paste(b, (a.width + 8, 0))
        d = ImageDraw.Draw(row)
        d.text((6, 6), 'foto', fill='white')
        d.text((a.width + 14, 6), 'Cycles', fill='white')
        rows.append(row)
    W = max(r.width for r in rows)
    sheet = Image.new('RGB', (W, (H + 8) * len(rows)), 'white')
    for i, r in enumerate(rows):
        sheet.paste(r, (0, i * (H + 8)))
    sheet.save(out, quality=88)


if __name__ == '__main__':
    main()
