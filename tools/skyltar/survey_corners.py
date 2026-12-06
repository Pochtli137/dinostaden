"""One view per house corner at the survey crossings, to count which corner faces carry a street-name sign.

    python3 -I tools/skyltar/survey_corners.py

A corner is the meeting point of two computed signs on different walls of the same house within 3 m. The view is the
newest panorama 4 to 16 m away that sees both faces (on the open side of both walls), cropped with 56 degrees towards
the corner at 3 m. Uses the panoramas survey_signs.py downloaded (no new downloads unless --fetch).
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from shapely.geometry import LineString

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import osmdata as O  # noqa: E402
import survey as SV  # noqa: E402
import survey_signs as SS  # noqa: E402

ROOT = O.ROOT


def main():
    fetch = '--fetch' in sys.argv
    D = O.load()
    data = json.load(open(os.path.join(ROOT, 'src_assets', 'skyltar', 'streets.json')))
    pts = [q for q in json.load(open(os.path.join(ROOT, 'src_assets', 'gamla-stan', 'mapillary_points.json')))
           if q.get('is_pano')]
    for q in pts:
        q['g'] = np.array(O.ll2g(q['lat'], q['lon']))
    blocks = [b.buffer(-0.4) for b in D['blocks']]
    out = {}
    for pid, node in SV.PLACES:
        P = D['nodes'][str(node)]
        sg = [s for s in data['signs'] if s['type'] == 'gatunamn' and math.dist((s['pos'][0], s['pos'][2]), P) < 16]
        corners = []
        used = set()
        for i, a in enumerate(sg):
            for b in sg[i + 1:]:
                pa, pb = np.array([a['pos'][0], a['pos'][2]]), np.array([b['pos'][0], b['pos'][2]])
                if a['house'] == b['house'] and a['wall'] != b['wall'] and np.linalg.norm(pa - pb) < 3.0 \
                        and a['id'] not in used and b['id'] not in used:
                    corners.append((a, b))
                    used |= {a['id'], b['id']}
        for s in sg:
            if s['id'] not in used:
                corners.append((s, None))
        tiles, rep = [], []
        for a, b in corners:
            ss = [x for x in (a, b) if x]
            cpt = np.mean([[x['pos'][0], x['pos'][2]] for x in ss], axis=0)
            ns = [np.array([x['normal'][0], x['normal'][2]]) for x in ss]
            best = None
            for q in pts:
                c = q['g']
                d = float(np.linalg.norm(c - cpt))
                if not 4 < d < 16:
                    continue
                if any(float(np.dot((c - cpt) / d, n)) < 0.2 for n in ns):
                    continue
                seg = LineString([c, cpt + 0.4 * sum(ns)])
                if any(bl.intersects(seg) for bl in blocks):
                    continue
                path = os.path.join(SS.PANO, f"{q['id']}.jpg")
                have = os.path.exists(path)
                score = (0 if have else 1, -q['captured_at'])
                if best is None or score < best[0]:
                    best = (score, q, d)
            label = ' + '.join(f"{x['id']} {x['street']} {x['numbers'] or ''}" for x in ss)
            if best is None:
                rep.append(dict(corner=[x['id'] for x in ss], view=None))
                continue
            _, q, d = best
            path = os.path.join(SS.PANO, f"{q['id']}.jpg")
            if not os.path.exists(path):
                if not fetch:
                    rep.append(dict(corner=[x['id'] for x in ss], view=None, missing=q['id']))
                    continue
                info = SV.get(f"https://graph.mapillary.com/{q['id']}?fields={SV.FIELDS}")
                open(path, 'wb').write(SV.get(info['thumb_original_url'], raw=True))
                json.dump(info, open(path + '.json', 'w'))
            info = json.load(open(path + '.json'))
            im = np.asarray(Image.open(path).convert('RGB'))
            bear = SV.bearing(*(cpt - q['g']))
            elev = math.degrees(math.atan2(3.0 - SS.CAM_H, d))
            t = SS.crop(im, info.get('computed_compass_angle') or q['compass_angle'], bear, elev, fov=56, W=900, H=640)
            dr = ImageDraw.Draw(t)
            dr.rectangle([0, 0, 900, 30], fill=(0, 0, 0))
            dr.text((4, 2), label, fill=(255, 255, 0))
            dr.text((4, 16), f"{d:.1f} m, {info['creator']['username']} {q['captured_at'] // 31557600000 + 1970}, id {q['id']}",
                    fill=(200, 200, 200))
            tiles.append(t)
            rep.append(dict(corner=[x['id'] for x in ss], streets=[x['street'] for x in ss], view=str(q['id']),
                            creator=info['creator']['username'], dist=round(d, 1)))
        out[pid] = rep
        for k in range(0, len(tiles), 4):
            part = tiles[k:k + 4]
            sheet = Image.new('RGB', (2 * 904, 2 * 644), (20, 20, 20))
            for j, t in enumerate(part):
                sheet.paste(t, ((j % 2) * 904, (j // 2) * 644))
            sheet.save(os.path.join(SS.SHEETS, f'corner_{pid}_{k // 4}.jpg'), quality=85)
        print(pid, len(corners), 'corners', len(tiles), 'views')
    json.dump(out, open(os.path.join(ROOT, 'src_assets', 'skyltar', 'survey', 'corner_report.json'), 'w'),
              ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
