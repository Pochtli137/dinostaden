"""Reference photos from Wikimedia Commons for Munkbroleden, the station and Slussen (docs/munkbroleden-slussen.md),
with author, date and licence per file. References only, not shipped.

    python3 -I tools/slice/munkbro_commons.py        # src_assets/munkbro-slussen/commons/<n>.jpg, kallor.json
"""
import json
import os
import re
import time
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'src_assets', 'munkbro-slussen', 'commons')
UA = {'User-Agent': 'reference-fetch/1.0 (Wikimedia Commons API client)'}
TITLES = [
    'Mälartorget Stockholm 2026-10-03 image01.jpg', 'Mälartorget Stockholm 2026-10-03 image02.jpg',
    'Mälartorget Stockholm 2026-10-03 image03.jpg', 'Lilla Söderströmsbron Stockholm 2026-10-03.jpg',
    'Riddarholmskanalen Stockholm 2026-10-03 image02.jpg', 'Riddarholmskanalen Stockholm 2026-10-03 image03.jpg',
    'Riddarholmskanalen Stockholm 2026-10-03 image04.jpg', 'Kornhamnstorg Stockholm 2026-10-03 image02.jpg',
    'Kornhamnstorg March 2026 01.jpg', 'Slussplan Stockholm 2025-06-05 image01.jpg',
    'Slussplan Stockholm 2025-06-05 image02.jpg',
    'Munkbroleden with Kornhamstorg at Gamla Stan, Stockholm, Sweden 01.jpg',
    'Gamla Stan tunnelbanestation, Centralbron, Riddarfjärden, Stadshus, Riddarholmskyrkan and Norra tornen, Stockholm, Sweden.jpg',
    'Gamla stan exit.jpg', 'Estación de Gamla stan.jpg', 'Munkbrohamnen - 20250622 - 18.jpg',
    'Munkbrohamnen - 20250622 - 19.jpg', 'Vattentorget, Slussen - 20260417 - 18.jpg',
    'Vattentorget, Slussen - 20260417 - 19.jpg', 'Slussbron - 20260222 - 05.jpg',
    'Centralbron Riddarholmen Stadslager Stockholm 2026-01-02 01.jpg',
    'Centralbron Riddarholmen Stadslager Stockholm 2026-01-02 02.jpg',
    'Riddarhustorget Gamla stan Stadslager Stockholm 2026-01-02 01.jpg',
]


def fetch(url, tries=6):
    for k in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()
        except Exception:
            if k == tries - 1:
                raise
            time.sleep(15 * (k + 1))


def main():
    os.makedirs(OUT, exist_ok=True)
    rows = []
    for k, t in enumerate(TITLES):
        q = urllib.parse.urlencode(dict(action='query', titles='File:' + t, prop='imageinfo', iiprop='url|extmetadata',
                                        iiurlwidth=1600, format='json'))
        d = json.loads(fetch('https://commons.wikimedia.org/w/api.php?' + q))
        pg = next(iter(d['query']['pages'].values()))
        if 'imageinfo' not in pg:
            print('missing:', t)
            continue
        ii = pg['imageinfo'][0]
        em = ii.get('extmetadata', {})
        strip = lambda s: re.sub(r'<[^>]+>', '', s or '').strip()
        fn = f'{k:02d}.jpg'
        p = os.path.join(OUT, fn)
        if not os.path.exists(p):
            open(p, 'wb').write(fetch(ii['thumburl']))
            time.sleep(3.0)
        rows.append(dict(file=fn, title=t, author=strip(em.get('Artist', {}).get('value')), date=strip(em.get('DateTimeOriginal', {}).get('value')),
                         licence=strip(em.get('LicenseShortName', {}).get('value')), page=ii.get('descriptionurl')))
        print(fn, rows[-1]['date'][:10], rows[-1]['licence'], '|', t[:60])
    json.dump(rows, open(os.path.join(OUT, 'kallor.json'), 'w'), indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main()
