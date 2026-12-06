"""Reference photos from Wikimedia Commons for the landmarks and the street name signs, with licence per file.

    python3 -I tools/utseende/commons.py list            # search, write src_assets/utseende/commons/index.json
    python3 -I tools/utseende/commons.py get [slug=]FILE...   # download 1600 px thumbnails of chosen files

Each landmark is searched in the File namespace (exterior photos); the index keeps title, licence, author, size,
date and the description page. Downloads go to src_assets/utseende/commons/<slug>/ (one directory per landmark).
"""
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402

UA = {'User-Agent': 'dinostaden-research/0.1 (private game project)'}
API = 'https://commons.wikimedia.org/w/api.php'
Q = {
    'storkyrkan': 'Storkyrkan Stockholm tower exterior',
    'tyska-kyrkan': 'Tyska kyrkan Stockholm',
    'tyska-kyrkan-spira': 'Tyska kyrkans tornspira',
    'slottet-slottsbacken': 'Stockholm Palace Slottsbacken facade',
    'slottet-skeppsbron': 'Stockholm Palace east facade Skeppsbron',
    'slottet-lejonbacken': 'Lejonbacken Stockholm Palace',
    'borshuset': 'Börshuset Stortorget',
    'stortorget-schantzska': 'Stortorget Schantzska huset',
    'stortorgsbrunnen': 'Stortorgsbrunnen',
    'riddarhuset': 'Riddarhuset Stockholm exterior',
    'riddarhuset-2': 'Riddarhuspalatset fasad',
    'finska-kyrkan': 'Finska kyrkan Slottsbacken',
    'kopmantorget-sankt-goran': 'Köpmantorget Sankt Göran draken',
    'marten-trotzigs-grand': 'Mårten Trotzigs gränd',
    'jarntorget': 'Järntorget Gamla stan',
    'gatuskylt': 'gatunamnsskylt Gamla stan street sign',
    'gatuskylt-stockholm': 'street name sign Stockholm Gamla stan',
    'gatuskylt-2': 'gatuskylt Stockholm',
    'gatuskylt-3': 'Gamla stan gatuskylt gränd',
    'gamla-stan-grand': 'Gamla stan alley Västerlånggatan',
}


def api(params):
    params = dict(params, format='json')
    url = API + '?' + urllib.parse.urlencode(params)
    for k in range(3):
        try:
            return json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read())
        except Exception:  # noqa: BLE001
            time.sleep(2 + 2 * k)
    return {}


def strip(html):
    return re.sub(r'<[^>]+>', '', html or '').strip()


def search(q, n=20):
    r = api(dict(action='query', generator='search', gsrsearch=f'{q} filetype:bitmap', gsrnamespace=6, gsrlimit=n,
                 prop='imageinfo', iiprop='url|size|extmetadata', iiurlwidth=1600))
    out = []
    for p in (r.get('query', {}).get('pages', {}) or {}).values():
        ii = (p.get('imageinfo') or [{}])[0]
        em = ii.get('extmetadata', {})
        out.append(dict(title=p['title'], width=ii.get('width'), height=ii.get('height'),
                        licence=strip(em.get('LicenseShortName', {}).get('value')),
                        author=strip(em.get('Artist', {}).get('value'))[:120],
                        date=strip(em.get('DateTimeOriginal', {}).get('value'))[:40],
                        desc=strip(em.get('ImageDescription', {}).get('value'))[:200],
                        page=ii.get('descriptionurl'), thumb=ii.get('thumburl'), index=p.get('index')))
    return sorted(out, key=lambda x: x['index'] or 99)


def main():
    d = os.path.join(C.SRC, 'commons')
    os.makedirs(d, exist_ok=True)
    if sys.argv[1] == 'list':
        idx = {k: search(q) for k, q in Q.items()}
        json.dump(idx, open(os.path.join(d, 'index.json'), 'w'), ensure_ascii=False, indent=1)
        for k, v in idx.items():
            print('==', k)
            for x in v[:12]:
                print('  ', x['title'][5:80], x['width'], x['licence'], '|', x['author'][:40], '|', x['date'][:10])
    elif sys.argv[1] == 'get':
        idx = json.load(open(os.path.join(d, 'index.json')))
        byt = {x['title']: (k, x) for k, v in idx.items() for x in v}
        got = []
        for a in sys.argv[2:]:
            k0, t = a.split('=', 1) if '=' in a and not a.startswith('File:') else (None, a)
            t = t if t.startswith('File:') else 'File:' + t
            if t in byt:
                k, x = byt[t]
            else:   # not in the search index: fetch its info by title
                r = api(dict(action='query', titles=t, prop='imageinfo', iiprop='url|size|extmetadata', iiurlwidth=1600))
                pg = next(iter(r.get('query', {}).get('pages', {}).values()), {})
                if not pg.get('imageinfo'):
                    print('not found:', t)
                    continue
                ii = pg['imageinfo'][0]
                em = ii.get('extmetadata', {})
                x = dict(title=t, width=ii.get('width'), height=ii.get('height'),
                         licence=strip(em.get('LicenseShortName', {}).get('value')),
                         author=strip(em.get('Artist', {}).get('value'))[:120],
                         date=strip(em.get('DateTimeOriginal', {}).get('value'))[:40],
                         desc=strip(em.get('ImageDescription', {}).get('value'))[:200],
                         page=ii.get('descriptionurl'), thumb=ii.get('thumburl'))
                k = k0 or 'other'
            k = k0 or k
            os.makedirs(os.path.join(d, k), exist_ok=True)
            fn = re.sub(r'[^A-Za-z0-9._-]+', '_', t[5:])[:80]
            if not fn.lower().endswith(('.jpg', '.jpeg', '.png')):
                fn += '.jpg'
            path = os.path.join(d, k, fn)
            if not os.path.exists(path):
                open(path, 'wb').write(urllib.request.urlopen(urllib.request.Request(x['thumb'], headers=UA), timeout=120).read())
                time.sleep(0.5)
            got.append(dict(x, path=os.path.relpath(path, C.ROOT), landmark=k))
        mp = os.path.join(d, 'downloaded.json')
        old = json.load(open(mp)) if os.path.exists(mp) else []
        old = [o for o in old if o['title'] not in {g['title'] for g in got}] + got
        json.dump(old, open(mp, 'w'), ensure_ascii=False, indent=1)
        print(len(got), 'files')


if __name__ == '__main__':
    main()
