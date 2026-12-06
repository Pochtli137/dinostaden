"""Fetch the subset of VSCO 2 Community Edition (Versilian Studios, CC0) that
the music candidates use, file by file from GitHub raw, into
src_assets/music/vsco/. Run with python3 -I. Needs vsco2ce_tree.json from the
GitHub tree API in src_assets/music/ (fetched once with curl)."""
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
SRC = os.path.join(ROOT, 'src_assets', 'music')
OUT = os.path.join(SRC, 'vsco')
RAW = 'https://raw.githubusercontent.com/sgossner/VSCO-2-CE/master/'

# Folder prefixes we need; a regex-free filter keeps this auditable.
WANT = [
    'Strings/Cello Section/pizzT/',
    'Strings/Cello Section/spic/',
    'Strings/Cello Section/trem/',
    'Strings/Solo Contrabass/Pizz/',
    'Strings/Solo Contrabass/Spic/',
    'Strings/Viola Section/spic/',
    'Strings/Viola Section/pizz/',
    'Strings/Violin Section/Spic/',
    'Strings/Violin Section/Trem/',
    'Woodwinds/Bassoon/stac/',
    'Woodwinds/Flute/stac/',
    'Woodwinds/Piccolo/Stac/',
    'Woodwinds/Oboe/Stacc/',
    'Woodwinds/Clarinet/stac/',
    'Brass/F Horn/sus/',
    'Brass/F Horn/stac/',
    'Brass/Tenor Trombone/stac/',
    'Brass/Tuba/stac/',
    'Brass/Trumpet/stac/',
    'Percussion/Timpani/',
    'Percussion/BDrumNewhit',
    'Percussion/cymbal-crash1',
    'Percussion/Snare2-HitNS',
    'Percussion/susCymb1-cresc',
    'Percussion/Glock/',
    'VSCO 1 Percussion/drums/other/ethnic/giant/',
    'VSCO 1 Percussion/drums/tenor/',
    'VSCO 1 Percussion/drums/snare/drum3_marching/',
    'VSCO 1 Percussion/varMetal/Cymbals/clash/',
]


def main():
    tree = json.load(open(os.path.join(SRC, 'vsco2ce_tree.json')))
    files = [e for e in tree['tree'] if e['type'] == 'blob'
             and e['path'].lower().endswith('.wav')
             and any(e['path'].startswith(w) for w in WANT)]
    total = sum(e['size'] for e in files)
    print(f'{len(files)} files, {total/1e6:.1f} MB')
    if '--dry' in sys.argv:
        return
    os.makedirs(OUT, exist_ok=True)

    def get(e):
        dst = os.path.join(OUT, e['path'])
        if os.path.exists(dst) and os.path.getsize(dst) == e['size']:
            return 0
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        url = RAW + quote(e['path'])
        r = subprocess.run(['curl', '-sS', '-f', '-m', '120', '-o', dst, url])
        return r.returncode

    with ThreadPoolExecutor(12) as ex:
        codes = list(ex.map(get, files))
    bad = [f['path'] for f, c in zip(files, codes) if c]
    print('failed', len(bad), bad[:5])


if __name__ == '__main__':
    main()
