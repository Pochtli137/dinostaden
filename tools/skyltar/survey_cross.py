"""Stand in the crossing: the panorama nearest each survey crossing (on the walkable street, within 8 m) cropped
towards every house corner around it, to count the corner faces that carry a street-name sign.

    python3 -I tools/skyltar/survey_cross.py
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from shapely.geometry import Point

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import osmdata as O  # noqa: E402
import survey as SV  # noqa: E402
import survey_signs as SS  # noqa: E402

ROOT = O.ROOT
EXTRA = [('vlg_mitt_45', None, (-70.0, 52.0)), ('skeppsbron_bredgrand', 572676, None)]


def main():
    D = O.load()
    data = json.load(open(os.path.join(ROOT, 'src_assets', 'skyltar', 'streets.json')))
    pts = [q for q in json.load(open(os.path.join(ROOT, 'src_assets', 'gamla-stan', 'mapillary_points.json')))
           if q.get('is_pano')]
    for q in pts:
        q['g'] = np.array(O.ll2g(q['lat'], q['lon']))
    walk = D['walk'].buffer(-0.5)
    out = {}
    for pid, node in SV.PLACES:
        P = np.array(D['nodes'][str(node)])
        near = sorted([q for q in pts if np.linalg.norm(q['g'] - P) < 8 and walk.contains(Point(q['g']))],
                      key=lambda q: (np.linalg.norm(q['g'] - P) > 5, -q['captured_at']))
        if not near:
            print(pid, 'no pano within 8 m')
            out[pid] = None
            continue
        q = near[0]
        path = os.path.join(SS.PANO, f"{q['id']}.jpg")
        if not os.path.exists(path):
            info = SV.get(f"https://graph.mapillary.com/{q['id']}?fields={SV.FIELDS}")
            open(path, 'wb').write(SV.get(info['thumb_original_url'], raw=True))
            json.dump(info, open(path + '.json', 'w'))
        info = json.load(open(path + '.json'))
        im = np.asarray(Image.open(path).convert('RGB'))
        sg = [s for s in data['signs'] if s['type'] != 'stolpe' and math.dist((s['pos'][0], s['pos'][2]), P) < 16]
        # one crop per 40 degree sector holding signs
        bears = sorted(((SV.bearing(*(np.array([s['pos'][0], s['pos'][2]]) - q['g'])), s) for s in sg), key=lambda t: t[0])
        groups = []
        for b, s in bears:
            if groups and (b - groups[-1][0][0]) < 40:
                groups[-1].append((b, s))
            else:
                groups.append([(b, s)])
        tiles = []
        for g in groups:
            b = float(np.mean([x[0] for x in g]))
            d = float(np.mean([np.linalg.norm(np.array([s['pos'][0], s['pos'][2]]) - q['g']) for _, s in g]))
            elev = math.degrees(math.atan2(3.0 - SS.CAM_H, max(d, 2)))
            t = SS.crop(im, info.get('computed_compass_angle') or q['compass_angle'], b, elev, fov=64, W=900, H=640)
            dr = ImageDraw.Draw(t)
            dr.rectangle([0, 0, 900, 30], fill=(0, 0, 0))
            dr.text((4, 2), ' | '.join(f"{s['id']} {s['street']} {s['numbers'] or ''}" for _, s in g)[:150], fill=(255, 255, 0))
            dr.text((4, 16), f"bearing {b:.0f}, {d:.1f} m, {info['creator']['username']} "
                             f"{q['captured_at'] // 31557600000 + 1970}, pano {q['id']} {np.linalg.norm(q['g'] - P):.1f} m from node",
                    fill=(200, 200, 200))
            tiles.append(t)
        for k in range(0, len(tiles), 4):
            part = tiles[k:k + 4]
            sheet = Image.new('RGB', (2 * 904, 2 * 644), (20, 20, 20))
            for j, t in enumerate(part):
                sheet.paste(t, ((j % 2) * 904, (j // 2) * 644))
            sheet.save(os.path.join(SS.SHEETS, f'cross_{pid}_{k // 4}.jpg'), quality=85)
        out[pid] = dict(pano=str(q['id']), creator=info['creator']['username'], year=q['captured_at'] // 31557600000 + 1970,
                        dist_node=round(float(np.linalg.norm(q['g'] - P)), 1),
                        sectors=[[s['id'] for _, s in g] for g in groups])
        print(pid, out[pid]['creator'], out[pid]['year'], len(tiles), 'crops')
    json.dump(out, open(os.path.join(ROOT, 'src_assets', 'skyltar', 'survey', 'cross_report.json'), 'w'),
              ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
