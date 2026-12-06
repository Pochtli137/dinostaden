"""Swap a few rebuilt tiles into the live island (2026-10-30: the passages through building parts, the palace portals and two shop doors).

    python3 -I tools/phototex/city_tiles.py <t1,t2> --assets blender/cache/navet/stage --cache blender/cache/city_next
    python3 -I tools/slice/swap_tiles.py blender/cache/navet/stage <t1,t2> [web/public/assets/city]

city_tiles.py writes the tiles into a stage directory with full-size lightmaps and a manifest that is the live one
with these tiles' records replaced. This script, per tile:
  - halves the stage's lightmaps of 512 px or more as tools/slice/shrink_lightmaps.py does for the island (Lanczos,
    WebP quality 92), so the swapped tiles match the rest (the live manifest says lightmaps.shrunk = 0.5);
  - copies tiles/<t>.glb, lm/<t>/ and the tile's photo atlas into the city, the old lm/<t>/ removed first;
  - replaces the tile's record in the live manifest (everything else in it is kept).
Then run tools/slice/city_next_finish.py on the city for the totals and the check that every file exists.
"""
import json
import os
import shutil
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MIN_PX = 512


def main():
    stage = os.path.abspath(sys.argv[1])
    tiles = sys.argv[2].split(',')
    city = os.path.abspath(sys.argv[3] if len(sys.argv) > 3 else os.path.join(ROOT, 'web', 'public', 'assets', 'city'))
    sm = json.load(open(os.path.join(stage, 'manifest.json')))
    man_p = os.path.join(city, 'manifest.json')
    man = json.load(open(man_p))
    srec = {t['id']: t for t in sm['tiles']}
    for tid in tiles:
        r = dict(srec[tid])
        if r.get('facades') is None:
            raise SystemExit(f'{tid}: not rebuilt in {stage}')
        for e in r['lm'].values():
            f = os.path.join(stage, e['file'])
            im = Image.open(f)
            w, h = im.size
            if max(w, h) >= MIN_PX and not e.get('shrunk'):
                im = im.convert('RGB').resize((max(1, w // 2), max(1, h // 2)), Image.LANCZOS)
                im.save(f, 'WEBP', quality=92, method=6)
                e['shrunk'] = True
            e['size'] = list(Image.open(f).size)
            e['bytes'] = os.path.getsize(f)
            e.pop('shrunk', None)
        r['lm_bytes'] = sum(e['bytes'] for e in r['lm'].values())
        shutil.copy2(os.path.join(stage, r['glb']), os.path.join(city, r['glb']))
        d = os.path.join(city, 'lm', tid)
        if os.path.isdir(d):
            shutil.rmtree(d)
        shutil.copytree(os.path.join(stage, 'lm', tid), d)
        if r.get('photo_atlas'):
            src = os.path.join(stage, r['photo_atlas']['file'])
            if os.path.exists(src):
                shutil.copy2(src, os.path.join(city, r['photo_atlas']['file']))
            else:   # a stale entry (t-1_-4 without photo walls had one, 2026-10-31): no atlas, no entry
                print(tid, 'photo_atlas', r['photo_atlas']['file'], 'missing in the stage: entry dropped')
                r.pop('photo_atlas')
        for i, t in enumerate(man['tiles']):
            if t['id'] == tid:
                r.update(x0=t['x0'], z0=t['z0'], x1=t['x1'], z1=t['z1'])
                man['tiles'][i] = r
        print(tid, 'swapped:', r['glb_bytes'] // 1024, 'kB GLB,', r['lm_bytes'] // 1024, 'kB lightmaps,', r['triangles'], 'triangles')
    json.dump(man, open(man_p, 'w'), indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main()
