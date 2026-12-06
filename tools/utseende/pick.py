"""Per OSM house: its main street facades and the Mapillary images that see them best, then download those images.

    python3 -I tools/utseende/pick.py [--no-download]

Main facade: the house's street wall with the largest length x seen share (cells of class thin or photo above the
shop band, coverage.json), plus a second wall when it is at least 5 m long and turned more than 30 degrees from the first
(corner houses). Images: up to 3 per wall, the best-scored views of the upper bands and of the ground floor.
Out: src_assets/utseende/pick.json; images in src_assets/utseende/img/<id>.jpg (thumb_2048, CC BY-SA 4.0).
"""
import json
import math
import os
import sys
import time
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402


def main():
    cv = json.load(open(os.path.join(C.SRC, 'coverage.json')))
    by = defaultdict(list)
    for w in cv['walls']:
        if not w.get('bands') or w['length'] < 1.5 or w.get('hidden_share', 0) > 0.5:
            continue
        cls = w['class']
        up = [c for bi in range(len(cls)) for c in cls[bi] if bi >= 1]
        lo = [c for c in cls[0]]
        seen = sum(1 for c in up if c >= 1) / max(1, len(up))
        seen_lo = sum(1 for c in lo if c >= 1) / max(1, len(lo))
        w['_score'] = w['length'] * (seen + 0.3 * seen_lo)
        w['_ang'] = math.degrees(math.atan2(w['b'][1] - w['a'][1], w['b'][0] - w['a'][0]))
        by[w['house']].append(w)
    pick = {}
    want = set()
    for h, ws in by.items():
        ws.sort(key=lambda w: -w['_score'])
        chosen = [ws[0]] if ws[0]['_score'] > 0 else []
        for w in ws[1:]:
            if not chosen or w['_score'] <= 0 or w['length'] < 5:
                continue
            dang = abs((w['_ang'] - chosen[0]['_ang'] + 90) % 180 - 90)
            if dang > 30:
                chosen.append(w)
                break
        rec = []
        for w in chosen:
            ims = []
            for bi in (2, 3, 1, 0):
                if bi < len(w['best_images']):
                    for iid in w['best_images'][bi][:2]:
                        if iid not in ims:
                            ims.append(iid)
            ims = ims[:3]
            want |= set(ims)
            rec.append(dict(wall=w['i'], images=ims))
        pick[str(h)] = rec
    json.dump(pick, open(os.path.join(C.SRC, 'pick.json'), 'w'), indent=0)
    print(len(pick), 'houses with a street wall,', sum(1 for v in pick.values() if v), 'with a seen wall,',
          len(want), 'images')
    if '--no-download' in sys.argv:
        return
    d = os.path.join(C.SRC, 'img')
    os.makedirs(d, exist_ok=True)
    tok = C.token()
    ids = sorted(i for i in want if not os.path.exists(os.path.join(d, f'{i}.jpg')))
    urls = {}
    for k in range(0, len(ids), 50):
        ch = ids[k:k + 50]
        req = urllib.request.Request(f'https://graph.mapillary.com/?ids={",".join(ch)}&fields=id,thumb_2048_url',
                                     headers={'Authorization': 'OAuth ' + tok})
        r = json.loads(urllib.request.urlopen(req, timeout=120).read())
        for i in ch:
            if str(i) in r and r[str(i)].get('thumb_2048_url'):
                urls[i] = r[str(i)]['thumb_2048_url']

    def dl(i):
        for k in range(3):
            try:
                data = urllib.request.urlopen(urls[i], timeout=120).read()
                open(os.path.join(d, f'{i}.jpg'), 'wb').write(data)
                return len(data)
            except Exception:  # noqa: BLE001
                time.sleep(2)
        return 0
    t = time.time()
    with ThreadPoolExecutor(8) as ex:
        tot = sum(ex.map(dl, list(urls)))
    print(len(urls), 'downloaded', round(tot / 1e6), 'MB', round(time.time() - t), 's')


if __name__ == '__main__':
    main()
