"""Poly Haven textures (CC0) for the minigames, 1k, as webp in web/public/assets/minigames/tex/
(<name>_diff/nor/rough.webp, the layout kit.js pbr() reads with base '/assets/minigames/tex/').

    python3 -I tools/minigames/fetch_tex.py
"""
import io
import json
import os
import urllib.request

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'web', 'public', 'assets', 'minigames', 'tex')
NAMES = ['weathered_planks', 'brown_mud_02', 'forrest_ground_01', 'rough_pine_door']
UA = {'User-Agent': 'dinostaden-texture-fetch'}


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()


def main():
    os.makedirs(OUT, exist_ok=True)
    for n in NAMES:
        files = json.loads(get(f'https://api.polyhaven.com/files/{n}'))
        for key, suffix in [('Diffuse', 'diff'), ('nor_gl', 'nor'), ('Rough', 'rough')]:
            dst = os.path.join(OUT, f'{n}_{suffix}.webp')
            if os.path.exists(dst):
                continue
            url = files[key]['1k']['jpg']['url']
            img = Image.open(io.BytesIO(get(url))).convert('RGB')
            img.save(dst, 'WEBP', quality=88 if suffix == 'diff' else 92, method=6)
            print(n, suffix, os.path.getsize(dst) // 1024, 'kB')


if __name__ == '__main__':
    main()
