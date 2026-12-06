"""Reference photos for the landmarks from Wikimedia Commons, with licence per file (docs/stan-landmarken.md).

    python3 -I blender/landmarks/refs.py list "QUERY" [n]          # print candidates (title, licence, author, size)
    python3 -I blender/landmarks/refs.py get SLUG "File:Title.jpg"   # 1600 px thumbnail into src_assets/landmarks/refs/SLUG/

Plain Python (no Blender). The researcher's set is in src_assets/utseende/commons/ (downloaded.json); this adds the
views that set lacks. Every download lands in its own directory and is listed in src_assets/landmarks/refs/refs.json.
The photos are models for the modelling and the side by side renders, never shipped.
"""
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'src_assets', 'landmarks', 'refs')
UA = {'User-Agent': 'dinostaden-research/0.1 (private game project)'}
API = 'https://commons.wikimedia.org/w/api.php'


def api(params):
    url = API + '?' + urllib.parse.urlencode(dict(params, format='json'))
    for k in range(3):
        try:
            return json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read())
        except Exception:  # noqa: BLE001
            time.sleep(2 + 2 * k)
    return {}


def strip(html):
    return re.sub(r'<[^>]+>', '', html or '').strip()


def info(pages):
    out = []
    for p in (pages or {}).values():
        ii = (p.get('imageinfo') or [{}])[0]
        em = ii.get('extmetadata', {})
        out.append(dict(title=p['title'], width=ii.get('width'), height=ii.get('height'),
                        licence=strip(em.get('LicenseShortName', {}).get('value')),
                        author=strip(em.get('Artist', {}).get('value'))[:120],
                        date=strip(em.get('DateTimeOriginal', {}).get('value'))[:40],
                        desc=strip(em.get('ImageDescription', {}).get('value'))[:240],
                        page=ii.get('descriptionurl'), thumb=ii.get('thumburl'), index=p.get('index')))
    return sorted(out, key=lambda x: x['index'] or 99)


def search(q, n=20):
    r = api(dict(action='query', generator='search', gsrsearch=f'{q} filetype:bitmap', gsrnamespace=6, gsrlimit=n,
                 prop='imageinfo', iiprop='url|size|extmetadata', iiurlwidth=1600))
    return info(r.get('query', {}).get('pages'))


def one(title):
    r = api(dict(action='query', titles=title, prop='imageinfo', iiprop='url|size|extmetadata', iiurlwidth=1600))
    got = info(r.get('query', {}).get('pages'))
    return got[0] if got else None


def main():
    cmd = sys.argv[1]
    if cmd == 'list':
        n = int(sys.argv[3]) if len(sys.argv) > 3 else 20
        for e in search(sys.argv[2], n):
            print(f"{e['licence']:<14} {str(e['width']):>5}x{str(e['height']):<5} {e['date'][:10]:<10} {e['author'][:28]:<28} {e['title']}")
            print('      ', e['desc'][:160])
        return
    if cmd == 'get':
        slug, title = sys.argv[2], sys.argv[3]
        e = one(title)
        if not e or not e.get('thumb'):
            raise SystemExit('not found: ' + title)
        if not re.search(r'CC0|CC BY|Public domain|PD', e['licence'] or '', re.I):
            raise SystemExit('licence not free enough: ' + str(e['licence']))
        d = os.path.join(OUT, slug)
        os.makedirs(d, exist_ok=True)
        fn = re.sub(r'[^A-Za-z0-9._-]', '_', title.split(':', 1)[1])[:90]
        path = os.path.join(d, fn)
        data = urllib.request.urlopen(urllib.request.Request(e['thumb'], headers=UA), timeout=120).read()
        open(path, 'wb').write(data)
        idx_path = os.path.join(OUT, 'refs.json')
        idx = json.load(open(idx_path)) if os.path.exists(idx_path) else []
        idx = [x for x in idx if x['title'] != e['title']]
        idx.append(dict(e, slug=slug, path=os.path.relpath(path, ROOT)))
        json.dump(idx, open(idx_path, 'w'), indent=1, ensure_ascii=False)
        print('ok', path, len(data) // 1024, 'kB', e['licence'], e['author'])
        return
    raise SystemExit(__doc__)


if __name__ == '__main__':
    main()
