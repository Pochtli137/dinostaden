"""Side by side: each Mapillary reference photo of the region and the built island from the same place and heading.

    python3 -I tools/slice/region_compare.py shots <shots.json>              # one shot per place from refs.json
    node tools/slice/region_shots.mjs <shots.json> <dir>                     # (web/scripts/slot.sh, server on 5182)
    python3 -I tools/slice/region_compare.py sheet <dir> <out.jpg>          # photo left, game right, per place

The game camera stands at a person's eye (1.6 m over the ground of the height model) with a 70 degree vertical field
of view at 4:3, about the phones' wide lens on these photos (not measured). Mapillary's positions are GPS (metres off)
and its computed_compass_angle can be some degrees off; the pairs are for the eye, not for measuring.
"""
import json
import os
import sys

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import regions   # noqa: E402

RP = regions.paths('skeppsholmen')
MLY = os.path.join(RP['src'], 'mapillary')


def refs_one_per_place():
    seen, out = set(), []
    for r in json.load(open(os.path.join(MLY, 'refs.json'))):
        if r['place'] in seen:
            continue
        seen.add(r['place'])
        out.append(r)
    return out


def main():
    if sys.argv[1] == 'shots':
        shots = [dict(name=r['place'], pose=[r['x'], r['z'], r['heading']], kamera='oga', w=1024, h=768) for r in refs_one_per_place()]
        json.dump(shots, open(sys.argv[2], 'w'), indent=0)
        print(len(shots), 'shots')
        return
    d, out = sys.argv[2], sys.argv[3]
    rows = []
    for r in refs_one_per_place():
        g = os.path.join(d, r['place'] + '.png')
        if not os.path.exists(g):
            continue
        a = Image.open(os.path.join(MLY, r['file'])).convert('RGB')
        b = Image.open(g).convert('RGB')
        W = 560
        a = a.resize((W, int(a.size[1] * W / a.size[0])))
        b = b.resize((W, int(b.size[1] * W / b.size[0])))
        h = max(a.size[1], b.size[1])
        row = Image.new('RGB', (2 * W, h + 18), (25, 25, 25))
        row.paste(a, (0, 18))
        row.paste(b, (W, 18))
        dr = ImageDraw.Draw(row)
        dr.text((4, 3), f"{r['place']}: Mapillary {r['id']} ({r['author']}, CC BY-SA 4.0), x {r['x']} z {r['z']}, riktning {r['heading']}", fill=(255, 230, 0))
        dr.text((W + 4, 3), 'spelet, samma plats och riktning', fill=(255, 230, 0))
        rows.append(row)
    sheet = Image.new('RGB', (rows[0].size[0], sum(r.size[1] for r in rows)), (0, 0, 0))
    y = 0
    for r in rows:
        sheet.paste(r, (0, y))
        y += r.size[1]
    sheet.save(out, quality=85)
    print(out, len(rows), 'pairs')


if __name__ == '__main__':
    main()
