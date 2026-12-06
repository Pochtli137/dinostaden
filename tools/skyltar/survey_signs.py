"""Check the computed sign places against Mapillary panoramas at the survey crossings.

    python3 -I tools/skyltar/survey_signs.py [--max-dl 60]

For every computed street-name sign within 14 m of a survey crossing, the two nearest panoramas that see the plate
face on (no block in between, 3 to 20 m away) are cropped towards the plate at 3.2 m with a 34 degree field of view.
Panoramas go to src_assets/skyltar/survey/pano/ (CC BY-SA 4.0, reference only), crops and sheets to the scratchpad
folder given by SHEETS. The verdict (plate there or not) is read by eye and written in docs/stan-skyltar.md.
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from shapely.geometry import LineString, Point

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import osmdata as O  # noqa: E402
import survey as SV  # noqa: E402

ROOT = O.ROOT
PANO = os.path.join(ROOT, 'src_assets', 'skyltar', 'survey', 'pano')
SHEETS = os.environ.get('SHEETS', '/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/'
                                  'scratchpad/utseende/skyltforskaren/check')
CAM_H = 2.1   # panorama camera height over the street (bruno360 2.3 m, graharg 1.87 m: docs/provfasad-vasterlanggatan.md)


def crop(im, heading_center, bear, elev, fov=34, W=640, H=480):
    h, w = im.shape[:2]
    f = (W / 2) / math.tan(math.radians(fov / 2))
    xs, ys = np.meshgrid(np.arange(W) - W / 2 + 0.5, np.arange(H) - H / 2 + 0.5)
    yaw = math.radians((bear - heading_center + 540) % 360 - 180)
    p = math.radians(elev)
    vx, vy, vz = xs, -ys, np.full_like(xs, f)
    vy, vz = vy * math.cos(p) + vz * math.sin(p), -vy * math.sin(p) + vz * math.cos(p)
    lon = np.arctan2(vx, vz) + yaw
    lat = np.arctan2(vy, np.hypot(vx, vz))
    u = ((lon / (2 * math.pi) + 0.5) % 1.0) * w
    v = (0.5 - lat / math.pi) * h
    return Image.fromarray(im[np.clip(v.astype(int), 0, h - 1), np.clip(u.astype(int), 0, w - 1)])


def main():
    max_dl = int(sys.argv[sys.argv.index('--max-dl') + 1]) if '--max-dl' in sys.argv else 80
    D = O.load()
    data = json.load(open(os.path.join(ROOT, 'src_assets', 'skyltar', 'streets.json')))
    pts = [q for q in json.load(open(os.path.join(ROOT, 'src_assets', 'gamla-stan', 'mapillary_points.json')))
           if q.get('is_pano')]
    for q in pts:
        q['g'] = O.ll2g(q['lat'], q['lon'])
    blocks = [b.buffer(-0.4) for b in D['blocks']]
    os.makedirs(PANO, exist_ok=True)
    os.makedirs(SHEETS, exist_ok=True)
    meta_cache = {}
    dl = 0
    report = {}
    for pid, node in SV.PLACES:
        P = D['nodes'][str(node)]
        cands = [s for s in data['signs'] if s['type'] != 'stolpe' and math.dist((s['pos'][0], s['pos'][2]), P) < 14]
        tiles = []
        rep = []
        for s in cands:
            sp = np.array([s['pos'][0], s['pos'][2]])
            n = np.array([s['normal'][0], s['normal'][2]])
            views = []
            for q in pts:
                c = np.array(q['g'])
                d = float(np.linalg.norm(c - sp))
                if not 3 < d < 20:
                    continue
                if float(np.dot((c - sp) / d, n)) < 0.35:      # sees the plate face on
                    continue
                seg = LineString([c, sp + 0.3 * n])
                if any(b.intersects(seg) for b in blocks):
                    continue
                views.append((-q['captured_at'] / 1e12 + d * 0.05, q))
            views.sort(key=lambda t: t[0])
            used = []
            for _, q in views[:6]:
                if len(used) >= 2:
                    break
                path = os.path.join(PANO, f"{q['id']}.jpg")
                if not os.path.exists(path):
                    if dl >= max_dl:
                        continue
                    info = SV.get(f"https://graph.mapillary.com/{q['id']}?fields={SV.FIELDS}")
                    meta_cache[q['id']] = info
                    url = info.get('thumb_original_url')
                    if not url:
                        continue
                    open(path, 'wb').write(SV.get(url, raw=True))
                    json.dump(info, open(path + '.json', 'w'))
                    dl += 1
                info = meta_cache.get(q['id']) or json.load(open(path + '.json'))
                im = np.asarray(Image.open(path).convert('RGB'))
                c = np.array(q['g'])
                d = float(np.linalg.norm(c - sp))
                bear = SV.bearing(*(sp - c))
                elev = math.degrees(math.atan2(s['pos'][1] - CAM_H, d))
                t = crop(im, info.get('computed_compass_angle') or q['compass_angle'], bear, elev)
                dr = ImageDraw.Draw(t)
                dr.rectangle([0, 0, 640, 30], fill=(0, 0, 0))
                dr.text((4, 2), f"{s['id']} {s['street']} {s['numbers'] or ''} kv {s['kvarter']}", fill=(255, 255, 0))
                dr.text((4, 16), f"{d:.1f} m, {info['creator']['username']} {q['captured_at'] // 31557600000 + 1970}",
                        fill=(200, 200, 200))
                dr.line([(310, 240), (330, 240)], fill=(255, 0, 0))
                dr.line([(320, 230), (320, 250)], fill=(255, 0, 0))
                tiles.append(t)
                used.append(dict(id=q['id'], dist=round(d, 1), creator=info['creator']['username']))
            rep.append(dict(sign=s['id'], street=s['street'], numbers=s['numbers'], kvarter=s['kvarter'],
                            type=s['type'], views=used))
        report[pid] = rep
        if tiles:
            cols = 3
            rows = (len(tiles) + cols - 1) // cols
            sheet = Image.new('RGB', (cols * 644, rows * 484), (20, 20, 20))
            for k, t in enumerate(tiles):
                sheet.paste(t, ((k % cols) * 644, (k // cols) * 484))
            sheet.save(os.path.join(SHEETS, f'{pid}.jpg'), quality=85)
        print(pid, len(cands), 'signs', len(tiles), 'crops', dl, 'downloads')
    json.dump(report, open(os.path.join(ROOT, 'src_assets', 'skyltar', 'survey', 'check_report.json'), 'w'),
              ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
