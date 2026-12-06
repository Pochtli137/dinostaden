"""Build city tiles with the data-driven facades into a directory of one's own, compress them and write a manifest
that is the live one with these tiles swapped in (docs/stan-fasader.md). For trying the look on a few tiles, and for
the assembly that builds the whole island into web/public/assets/city_next/.

    python3 -I tools/phototex/city_tiles.py t-1_0,t-2_0,t2_1 --assets <dir> --cache <dir> [--samples 256] [--post-only]

Per tile: blender/city_build.py --out <cache> --assets <assets> (houses from houses.json, photo atlas, dormers,
Cycles bake), then tools/slice/build_city_tiles.py's post_tile (gltfpack, WebP lightmaps) with its paths pointed at
these directories. The manifest is web/public/assets/city/manifest.json with the rebuilt tiles' records replaced
and the photo credit added ("Fasadfoton (hela ön)"); tiles not rebuilt keep pointing at the live files, so the
directory can be served over the live city (only the files that exist in it are taken from it).

Prints per tile: Blender and compression seconds, GLB and lightmap bytes, photo atlas bytes and its GPU memory.
"""
import json
import os
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'slice'))
import build_city_tiles as BCT  # noqa: E402

LIVE = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
PHOTO_MAN = os.path.join(ROOT, 'src_assets', 'phototex_city', 'manifest.json')


def gpu_bytes(w, h, mips=True):
    return int(w * h * 4 * (4 / 3 if mips else 1))


def main():
    argv = sys.argv[1:]
    tiles = argv[0].split(',')
    assets = os.path.abspath(argv[argv.index('--assets') + 1])
    cache = os.path.abspath(argv[argv.index('--cache') + 1])
    extra = ['--samples', argv[argv.index('--samples') + 1]] if '--samples' in argv else []
    post_only = '--post-only' in argv
    BCT.CITY, BCT.CACHE = assets, cache
    os.makedirs(os.path.join(assets, 'tiles'), exist_ok=True)
    recs = {}
    for tid in tiles:
        d = os.path.join(cache, tid)
        os.makedirs(d, exist_ok=True)
        t0 = time.time()
        if not post_only:
            with open(os.path.join(d, 'blender.log'), 'w') as f:
                r = subprocess.run([BCT.BLENDER, '-b', '-P', os.path.join(ROOT, 'blender', 'city_build.py'), '--', '--tile', tid,
                                    '--out', cache, '--assets', assets] + extra, stdout=f, stderr=subprocess.STDOUT)
            if r.returncode != 0 or not os.path.exists(os.path.join(d, 'tile.json')):
                print(tid, 'FAILED, see', os.path.join(d, 'blender.log'), flush=True)
                continue
        rec = BCT.post_tile(tid)
        info = json.load(open(os.path.join(d, 'tile.json')))
        ph = (info.get('facades') or {}).get('photo') or {}
        rec['photo_atlas'] = dict(file=f"phototex/{ph['num']}.webp", bytes=ph['webp_bytes'], size=ph['size'],
                                  gpu_bytes=gpu_bytes(*ph['size'])) if ph else None
        rec['facades'] = {k: v for k, v in (info.get('facades') or {}).items() if k != 'photo'}
        recs[tid] = rec
        lm_gpu = sum(gpu_bytes(*v['size']) for v in rec['lm'].values())
        print(json.dumps(dict(tile=tid, s=round(time.time() - t0, 1), blender_s=rec['build_seconds'], post_s=rec['post_seconds'],
                              glb_kb=rec['glb_bytes'] // 1024, lm_kb=rec['lm_bytes'] // 1024, lm_gpu_mb=round(lm_gpu / 1e6, 1),
                              photo_kb=(ph.get('webp_bytes', 0) // 1024), photo_gpu_mb=round(gpu_bytes(*ph['size']) / 1e6, 1) if ph else 0,
                              tris=rec['triangles'], calls=rec['drawcalls'])), flush=True)
    man = json.load(open(os.path.join(LIVE, 'manifest.json')))
    old = os.path.join(assets, 'manifest.json')
    if os.path.exists(old):   # keep tiles rebuilt in earlier runs
        for t in json.load(open(old))['tiles']:
            if t.get('facades') is not None and t['id'] not in recs:
                recs[t['id']] = t
    for i, t in enumerate(man['tiles']):
        if t['id'] in recs:
            r = dict(recs[t['id']])
            r.update(x0=t['x0'], z0=t['z0'], x1=t['x1'], z1=t['z1'])
            man['tiles'][i] = r
    pm = json.load(open(PHOTO_MAN)) if os.path.exists(PHOTO_MAN) else {'tiles': {}}
    who = sorted({f"{c['creator']} {c['year']}" for tid in recs for c in (pm['tiles'].get(tid) or {}).get('credits', [])})
    man['credits'] = [c for c in man['credits'] if c['title'] != 'Fasadfoton (hela ön)']
    if who:
        man['credits'].insert(0, dict(title='Fasadfoton (hela ön)', author=', '.join(who), url='https://www.mapillary.com',
                                      license='CC BY-SA 4.0',
                                      note='Texturerna i phototex/ är härledda ur Mapillary-bilderna och delas under samma licens'))
    man['variants']['foto']['desc'] = 'Fototextur ur Mapillary på bottenvåningarna där täckningen räcker (docs/stan-fasader.md), puts på resten'
    man['lightmaps']['albedo_scale'] = dict(man['lightmaps']['albedo_scale'], brick=1.45)   # landmarks' brick (docs/stan-landmarken.md)
    man['built'] = time.strftime('%Y-%m-%d %H:%M')
    json.dump(man, open(old, 'w'), indent=1, ensure_ascii=False)
    print('manifest', old, len(recs), 'tiles swapped in')


if __name__ == '__main__':
    main()
