"""Finish web/public/assets/city_next/ after the island is rebuilt (docs/integration-utseende.md), before it is swapped in
for web/public/assets/city/.

    python3 -I tools/slice/city_next_finish.py [dir = web/public/assets/city_next]

  - the signs' key from signs/manifest_key.json into manifest.json (city.js reads no unknown keys: backward compatible)
  - credits: the slice's photo credit out when no tile uses the slice's photos any more, Brick Wall 09 (the landmarks'
    brick, Poly Haven, CC0) in
  - totals recounted from the tiles
  - every file the manifest and the tiles point at must exist in the directory itself (no fallback to the live city):
    tiles, lightmaps, the images in the GLBs (tex/, phototex/), silhouette, city.json, nav.png, the signs' files
  - the build's side files (_build/: the plan, the plan picture, the checks) move to blender/cache/city_next/_build
Prints what it found; exits non-zero when a file is missing.
"""
import json
import os
import shutil
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))


def glb_images(path):
    raw = open(path, 'rb').read()
    jlen = struct.unpack('<I', raw[12:16])[0]
    j = json.loads(raw[20:20 + jlen])
    return [im['uri'] for im in j.get('images', []) if 'uri' in im]


def main():
    d = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'web', 'public', 'assets', 'city_next'))
    mp = os.path.join(d, 'manifest.json')
    man = json.load(open(mp))
    key = json.load(open(os.path.join(d, 'signs', 'manifest_key.json')))
    man.update(key)
    missing, uris = [], set()
    for t in man['tiles']:
        g = os.path.join(d, t['glb'])
        if not os.path.exists(g):
            missing.append(t['glb'])
            continue
        for u in glb_images(g):
            uris.add(os.path.normpath(os.path.join('tiles', u)))
        for lm in t['lm'].values():
            if not os.path.exists(os.path.join(d, lm['file'])):
                missing.append(lm['file'])
    for u in sorted(uris):
        if not os.path.exists(os.path.join(d, u)):
            missing.append(u)
    for f in ['city.json', 'nav.png', man['silhouette'], man['signs']['json'], man['signs']['atlas'], man['signs']['metrics']]:
        if not os.path.exists(os.path.join(d, f)):
            missing.append(f)
    sj = json.load(open(os.path.join(d, man['signs']['json'])))
    if not os.path.exists(os.path.join(d, 'signs', sj['bin'])):
        missing.append('signs/' + sj['bin'])
    slice_photos = sorted(u for u in uris if u.startswith('phototex/') and int(os.path.basename(u).split('.')[0]) < 7000000)
    if not slice_photos:
        man['credits'] = [c for c in man['credits'] if c['title'] != 'Fasadfoton (bottenvåningar)']
    if not any(c['title'].startswith('Brick Wall 09') for c in man['credits']) and 'tex/brick_detail.webp' in uris:
        man['credits'].append(dict(title='Brick Wall 09', author='Rob Tuytel och Matterfield (Poly Haven)',
                                   url='https://polyhaven.com/a/brick_wall_09', license='CC0',
                                   note='Teglet på landmärkena (Riddarhuset, Tyska kyrkan, Schantzska huset), tex/brick_detail.webp'))
    if not any(c['title'].startswith('Asphalt 02') for c in man['credits']) and 'tex/asphalt_02_diff.webp' in uris:
        man['credits'].append(dict(title='Asphalt 02', author='Rob Tuytel (Poly Haven)',
                                   url='https://polyhaven.com/a/asphalt_02', license='CC0',
                                   note='Körbanorna runt ön (OSM surface=asphalt), tex/asphalt_02_diff.webp'))
    # files no tile, manifest or GLB points at any more (a rebuild over a copy of the live island leaves them)
    keep = {os.path.normpath(t['glb']) for t in man['tiles']} | set(uris)
    keep |= {os.path.normpath(lm['file']) for t in man['tiles'] for lm in t['lm'].values()}
    pruned = 0
    for sub in ('lm', 'phototex', 'tiles'):
        for r, _, fs in os.walk(os.path.join(d, sub)):
            for f in fs:
                rel = os.path.normpath(os.path.relpath(os.path.join(r, f), d))
                if rel not in keep:
                    os.remove(os.path.join(r, f))
                    pruned += 1
    if pruned:
        print('pruned', pruned, 'files nothing points at')
    tiles = man['tiles']
    man['totals'] = dict(tiles=len(tiles), glb_bytes=sum(t['glb_bytes'] for t in tiles), lm_bytes=sum(t['lm_bytes'] for t in tiles),
                         triangles=sum(t['triangles'] for t in tiles),
                         photo_atlas_bytes=sum((t.get('photo_atlas') or {}).get('bytes', 0) for t in tiles),
                         tiles_with_photo=sum(1 for t in tiles if t.get('photo_atlas')))
    json.dump(man, open(mp, 'w'), indent=1, ensure_ascii=False)
    b = os.path.join(d, '_build')
    if os.path.isdir(b):
        dst = os.path.join(ROOT, 'blender', 'cache', 'city_next', '_build')
        if os.path.isdir(dst):
            shutil.rmtree(dst)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.move(b, dst)
        print('moved _build to', dst)
    files = [os.path.join(r, f) for r, _, fs in os.walk(d) for f in fs]
    print(json.dumps(dict(totals=man['totals'], images=len(uris), slice_photos=len(slice_photos), files=len(files),
                          bytes=sum(os.path.getsize(f) for f in files), credits=[c['title'] for c in man['credits']],
                          missing=missing[:20], n_missing=len(missing)), ensure_ascii=False, indent=1))
    if missing:
        sys.exit(1)


if __name__ == '__main__':
    main()
