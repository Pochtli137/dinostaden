"""Recount the city manifest's totals after tiles were swapped in (tools/slice/swap_tiles.py leaves them as they were).

    python3 -I tools/slice/manifest_totals.py [web/public/assets/city]

The same sums as tools/slice/city_next_finish.py, without its pruning and moving (that one is for a whole new island).
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
city = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'web', 'public', 'assets', 'city'))
mp = os.path.join(city, 'manifest.json')
man = json.load(open(mp))
tiles = man['tiles']
before = dict(man.get('totals') or {})
man['totals'] = dict(tiles=len(tiles), glb_bytes=sum(t['glb_bytes'] for t in tiles), lm_bytes=sum(t['lm_bytes'] for t in tiles),
                     triangles=sum(t['triangles'] for t in tiles),
                     photo_atlas_bytes=sum((t.get('photo_atlas') or {}).get('bytes', 0) for t in tiles),
                     tiles_with_photo=sum(1 for t in tiles if t.get('photo_atlas')))
missing = [t['id'] for t in tiles if not os.path.exists(os.path.join(city, t['glb']))] + \
          [e['file'] for t in tiles for e in t['lm'].values() if not os.path.exists(os.path.join(city, e['file']))]
json.dump(man, open(mp, 'w'), indent=1, ensure_ascii=False)
print('totals', before, '->', man['totals'])
if missing:
    raise SystemExit('missing files: ' + ', '.join(missing[:10]))
