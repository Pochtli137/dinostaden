"""Download the images and SfM reconstructions city_select.py picked (docs/stan-fasader.md).

    python3 -I tools/phototex/city_fetch.py

Panoramas come in full resolution (thumb_original_url: a 2048 px wide 360 gives under 6 px per degree, too coarse for a
wall 5 m away), other images as thumb_2048_url. Perspective images already fetched by the appearance research
(src_assets/utseende/img/, thumb_2048) are read from there, never copied or changed. Reconstructions already in
src_assets/utseende/sfm/ likewise. The token is read from .env and never printed. CC BY-SA 4.0: creator and id are in
select.json for the credit.

Out: src_assets/phototex_city/img/<id>.jpg, src_assets/phototex_city/sfm/<cluster>.bin, fetch_log.json.
"""
import json
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import city_common as CC  # noqa: E402

TOKEN = CC.token()


def graph(ids, fields):
    out = {}
    for k in range(0, len(ids), 50):
        chunk = ids[k:k + 50]
        req = urllib.request.Request(f'https://graph.mapillary.com/?ids={",".join(chunk)}&fields={fields}',
                                     headers={'Authorization': 'OAuth ' + TOKEN})
        for attempt in range(3):
            try:
                out.update(json.loads(urllib.request.urlopen(req, timeout=120).read()))
                break
            except Exception as e:  # noqa: BLE001
                print('graph retry', attempt, type(e).__name__, flush=True)
                time.sleep(3)
    return out


def image_path(iid, kind):
    """Where the image to bake from lives (the research's 2048 px copy only for perspective images)."""
    own = os.path.join(CC.SRC, 'img', f'{iid}.jpg')
    if os.path.exists(own):
        return own
    if kind != 'pano':
        ut = os.path.join(CC.UT, 'img', f'{iid}.jpg')
        if os.path.exists(ut):
            return ut
    return own


def sfm_path(cid):
    own = os.path.join(CC.SRC, 'sfm', f'{cid}.bin')
    if os.path.exists(own):
        return own
    ut = os.path.join(CC.UT, 'sfm', f'{cid}.bin')
    return ut if os.path.exists(ut) and os.path.getsize(ut) > 0 else own


def main():
    sel = CC.load_json(os.path.join(CC.SRC, 'select.json'))
    os.makedirs(os.path.join(CC.SRC, 'img'), exist_ok=True)
    os.makedirs(os.path.join(CC.SRC, 'sfm'), exist_ok=True)
    want = [i for i, m in sel['images'].items() if not os.path.exists(image_path(i, m['kind']))]
    clusters = sorted({m['cluster'] for m in sel['images'].values()})
    want_c = [c for c in clusters if not os.path.exists(sfm_path(c))]
    print(len(sel['images']), 'images,', len(want), 'to fetch;', len(clusters), 'reconstructions,', len(want_c), 'to fetch', flush=True)
    g = graph(want, 'id,thumb_original_url,thumb_2048_url,sfm_cluster') if want else {}
    if want_c:   # a fresh signed url per reconstruction, through any image of it
        rep = {}
        for i, m in sel['images'].items():
            rep.setdefault(m['cluster'], i)
        gc = graph([rep[c] for c in want_c], 'id,sfm_cluster')
    else:
        gc = {}
    t0 = time.time()

    def dl(item):
        url, path = item
        if not url:
            return 0
        for attempt in range(3):
            try:
                b = urllib.request.urlopen(url, timeout=300).read()
                tmp = path + '.part'
                with open(tmp, 'wb') as f:
                    f.write(b)
                os.replace(tmp, path)
                return len(b)
            except Exception:  # noqa: BLE001
                time.sleep(3)
        return 0
    jobs = []
    for i in want:
        r = g.get(i) or {}
        url = r.get('thumb_original_url') if sel['images'][i]['kind'] == 'pano' else (r.get('thumb_2048_url') or r.get('thumb_original_url'))
        jobs.append((url, os.path.join(CC.SRC, 'img', f'{i}.jpg')))
    for r in gc.values():
        sc = r.get('sfm_cluster') or {}
        if sc.get('url'):
            jobs.append((sc['url'], os.path.join(CC.SRC, 'sfm', f"{sc['id']}.bin")))
    with ThreadPoolExecutor(6) as ex:
        sizes = list(ex.map(dl, jobs))
    missing = [p for (u, p), s in zip(jobs, sizes) if not s]
    log = dict(at=time.strftime('%Y-%m-%d %H:%M'), fetched=len(jobs) - len(missing), bytes=sum(sizes), missing=missing,
               seconds=round(time.time() - t0))
    with open(os.path.join(CC.SRC, 'fetch_log.json'), 'w') as f:
        json.dump(log, f, indent=1)
    print(log['fetched'], 'files,', round(log['bytes'] / 1e6), 'MB,', log['seconds'], 's,', len(missing), 'missing', flush=True)


if __name__ == '__main__':
    main()
