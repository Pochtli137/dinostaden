"""Builds the city's tiles in Blender one at a time, compresses them and writes the manifest (docs/stan-bygget.md).

    python3 -I tools/slice/build_city_tiles.py [all|t-2_0,t-1_0,...] [--skip-built] [--samples 256] [--post-only]

Per tile: blender/city_build.py (houses, ground, quay, interiors, Cycles bake) into blender/cache/city/<tile>/, then
  - gltfpack 1.3.0 (npx, fixed version): meshopt compression (EXT_meshopt_compression), quantised positions (14 bit),
    texture coordinates as floats and every attribute kept (-vtf -kv: the lightmap UVs, TEXCOORD_1, are not used by any glTF
    texture, so gltfpack would drop or mis-quantise them), colours (16 bit: the furniture's baked light is scaled into [0, 1]); node names, materials and
    extras kept (the game reads the lightmaps from the extras)
  - the lightmaps from float16 .npy to 8-bit WebP: L / scale, sRGB-encoded (the GPU decodes it with an sRGB texture,
    no shader code), scale = the 99.9th percentile of the brightest channel, stored in the manifest
Writes web/public/assets/city/tiles/<tile>.glb, lm/<tile>/*.webp and manifest.json. The build log, with the time per
tile, goes to blender/cache/city/build_log.jsonl.

The tiles are built one after the other (one Blender at a time: the bake uses the GPU).
"""
import json
import os
import struct
import subprocess
import sys
import time

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
CACHE = os.path.join(ROOT, 'blender', 'cache', 'city')
PLAN = os.path.join(ROOT, 'blender', 'cache', 'city_plan.json')
REGION = os.environ.get('DINO_REGION')   # another island (tools/slice/regions.py): DINO_REGION=skeppsholmen
if REGION:
    CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'regions', REGION)
    CACHE = os.path.join(ROOT, 'blender', 'cache', 'regions', REGION, 'tiles')
    PLAN = os.path.join(ROOT, 'blender', 'cache', 'regions', REGION, 'city_plan.json')
if REGION and os.environ.get('DINO_REGION_ASSETS'):   # the region's folder lies elsewhere (a block of the inner city, tools/innerstad/)
    CITY = os.environ['DINO_REGION_ASSETS']
BLENDER = os.environ.get('DINO_BLENDER') or '/opt/homebrew/bin/blender'   # DINO_BLENDER: a wrapper (tools/slice/blender_locked.sh)
GLTFPACK = ['npx', '-y', 'gltfpack@1.3.0']
LM_MAX = 2048
SLICE_MAN = os.path.join(ROOT, 'web', 'public', 'assets', 'level', 'manifest.json')


def log(*a):
    print('[tiles]', *a, flush=True)


def read_glb(path):
    raw = open(path, 'rb').read()
    jlen = struct.unpack('<I', raw[12:16])[0]
    j = json.loads(raw[20:20 + jlen])
    rest = raw[20 + jlen:]
    return j, rest


def write_glb(path, j, rest):
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * ((-len(js)) % 4)
    total = 12 + 8 + len(js) + len(rest)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(rest)


def fix_uris(path):
    """Images point at the shared web/public/assets/city/tex/ and phototex/ (relative to tiles/)."""
    j, rest = read_glb(path)
    n = 0
    for im in j.get('images', []):
        if 'uri' in im:
            b = os.path.basename(im['uri'])
            sub = 'phototex' if os.path.exists(os.path.join(CITY, 'phototex', b)) and b[0].isdigit() else 'tex'
            im['uri'] = f'../{sub}/{b}'
            n += 1
    write_glb(path, j, rest)
    return n


def srgb(a):
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(np.maximum(a, 0), 1 / 2.4) - 0.055)


def encode_lightmap(npy, out):
    a = np.load(npy).astype(np.float32)          # rows bottom-up (Blender)
    a = np.nan_to_num(a, nan=0.0, posinf=0.0, neginf=0.0)
    a = np.flipud(np.maximum(a, 0.0))            # image rows top-down: glTF's v runs from the top
    mx = a.max(axis=2)
    used = mx > 0
    scale = float(np.percentile(mx[used], 99.9)) if used.any() else 1.0
    scale = max(scale, 1e-3)
    v = srgb(np.clip(a / scale, 0, 1))
    im = Image.fromarray((v * 255 + 0.5).astype(np.uint8), 'RGB')
    if max(im.size) > LM_MAX:   # a 4096 px map stalled the GPU for about 100 ms on upload (the palace, measured)
        f = LM_MAX / max(im.size)
        im = im.resize((round(im.size[0] * f), round(im.size[1] * f)), Image.LANCZOS)
        a = np.asarray(im, np.float32) / 255     # the error below is then only WebP's, on the smaller map
        a = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4) * scale
        mx = a.max(axis=2)
        used = mx > 0
    os.makedirs(os.path.dirname(out), exist_ok=True)
    im.save(out, 'WEBP', quality=90, method=6)
    # what the 8 bits cost: mean relative error over the used texels, after decoding
    back = np.asarray(Image.open(out).convert('RGB'), np.float32) / 255
    lin = np.where(back <= 0.04045, back / 12.92, ((back + 0.055) / 1.055) ** 2.4) * scale
    m = used & (mx > 0.02 * scale)
    err = float(np.mean(np.abs(lin[m] - np.minimum(a[m], scale)) / np.maximum(np.minimum(a[m], scale), 1e-4))) if m.any() else 0.0
    return dict(scale=round(scale, 5), size=list(im.size), bytes=os.path.getsize(out), mean_rel_err=round(err, 4),
                clipped=round(float((mx > scale).mean()), 5))


def post_tile(tid):
    d = os.path.join(CACHE, tid)
    info = json.load(open(os.path.join(d, 'tile.json')))
    src = os.path.join(d, f'{tid}.glb')
    out = os.path.join(CITY, 'tiles', f'{tid}.glb')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    t0 = time.time()
    r = subprocess.run(GLTFPACK + ['-i', src, '-o', out, '-cc', '-ce', 'ext', '-kn', '-km', '-ke', '-tr',
                                   '-vp', '14', '-vtf', '-kv', '-vc', '16'], capture_output=True, text=True)
    if r.returncode != 0:
        raise SystemExit(f'gltfpack {tid}: {r.stderr[-2000:]}')
    fix_uris(out)
    lm = {}
    for mesh, entries in info.get('lightmaps', {}).items():
        for e in entries:
            npy = os.path.join(d, 'lm', 'lm_' + e['file'] + '.npy')
            rel = f"lm/{tid}/{e['file']}.webp"
            lm[e['file']] = dict(mesh=mesh, lighting=e['lighting'], variant=e['variant'], file=rel,
                                 **encode_lightmap(npy, os.path.join(CITY, rel)))
    rec = dict(id=tid, glb=f'tiles/{tid}.glb', glb_bytes=os.path.getsize(out), raw_glb_bytes=os.path.getsize(src),
               lm=lm, lm_bytes=sum(v['bytes'] for v in lm.values()),
               triangles=sum(info['triangles'].values()), drawcalls=sum(info['drawcalls'].values()),
               interiors=info['interiors'], photo=info['photo'], build_seconds=info['seconds'],
               post_seconds=round(time.time() - t0, 1))
    json.dump(rec, open(os.path.join(d, 'post.json'), 'w'), indent=1)
    return rec


def write_manifest():
    plan = json.load(open(PLAN))
    sl = json.load(open(SLICE_MAN))
    tiles = []
    for t in plan['tiles']:
        p = os.path.join(CACHE, t['id'], 'post.json')
        if not os.path.exists(p):
            continue
        rec = json.load(open(p))
        rec.update(x0=t['x0'], z0=t['z0'], x1=t['x1'], z1=t['z1'])
        tiles.append(rec)
    sky = json.load(open(os.path.join(CACHE, 'sky.json'))) if os.path.exists(os.path.join(CACHE, 'sky.json')) else {}
    sol = dict(sl['lighting']['sol'])
    if sky:
        sol['sky'] = dict(sol.get('sky', {}), **sky)
    man = dict(
        built=time.strftime('%Y-%m-%d %H:%M'),
        frame=sl['frame'],
        tile_size=64,
        tiles=tiles,
        silhouette='silhouette.glb' if os.path.exists(os.path.join(CITY, 'silhouette.glb')) else None,
        variants=dict(puts=dict(desc='Blender-puts överallt', lighting=['sol'], default_lighting='sol'),
                      foto=dict(desc='Fototextur ur Mapillary på provsträckans 31 väggar, puts på alla andra hus',
                                lighting=['sol'], default_lighting='sol')),
        variant_rule=sl['variant_rule'],
        lightmaps=dict(uv='TEXCOORD_1', format='WebP 8 bitar, sRGB-kodad irradians / scale (texture.colorSpace = SRGBColorSpace)',
                       intensity='Math.PI * albedo_scale[materialnamn] * scale', albedo_scale=dict(sl['lightmaps']['albedo_scale'], brick=1.45),
                       rule='nodens extras.lm: [{lighting, variant, file}]; välj samma lighting och variant, annars variant null'),
        materials=sl['materials'],
        lighting=dict(sol=sol),
        credits=sl['credits'],
        totals=dict(tiles=len(tiles), glb_bytes=sum(t['glb_bytes'] for t in tiles), lm_bytes=sum(t['lm_bytes'] for t in tiles),
                    triangles=sum(t['triangles'] for t in tiles)),
    )
    if REGION:   # the region's own materials (blender/region_<id>.py) and sources
        ap = os.path.join(os.path.dirname(CACHE), 'albedo_scale.json')
        if os.path.exists(ap):
            man['lightmaps']['albedo_scale'].update(json.load(open(ap)))
        man['region'] = REGION
        man['variants'] = dict(puts=man['variants']['puts'])
        man['credits'] = [c for c in man['credits'] if 'Mapillary' not in c.get('title', '') + c.get('url', '')] + [
            dict(title='Marken: gräs, grus, jord, plank och skogsbotten (Leafy Grass, Gravel Floor 02, Brown Mud 02, '
                       'Weathered Planks, Forrest Ground 01)', author='Poly Haven', url='https://polyhaven.com', license='CC0'),
            dict(title='Höjdmodellen', author='Lantmäteriet (Markhöjdmodell grid 1) via Mapterhorn', url='https://mapterhorn.com',
                 license='CC0')]
    json.dump(man, open(os.path.join(CITY, 'manifest.json'), 'w'), indent=1, ensure_ascii=False)
    log('manifest', len(tiles), 'tiles,', round(man['totals']['glb_bytes'] / 1e6, 1), 'MB GLB,',
        round(man['totals']['lm_bytes'] / 1e6, 1), 'MB lightmaps,', man['totals']['triangles'], 'triangles')
    return man


def main():
    args = sys.argv[1:]
    which = args[0] if args and not args[0].startswith('--') else 'all'
    skip = '--skip-built' in args
    post_only = '--post-only' in args
    extra = []
    if '--samples' in args:
        extra = ['--samples', args[args.index('--samples') + 1]]
    plan = json.load(open(PLAN))
    ids = [t['id'] for t in plan['tiles']] if which == 'all' else which.split(',')
    # the start's tile first, then outwards: the first ones are the ones the title needs
    hx, hz = plan['hero'][0], -plan['hero'][1]
    by = {t['id']: t for t in plan['tiles']}
    ids.sort(key=lambda i: (by[i]['x0'] + 32 - hx) ** 2 + (by[i]['z0'] + 32 - hz) ** 2)
    os.makedirs(CACHE, exist_ok=True)
    logf = open(os.path.join(CACHE, 'build_log.jsonl'), 'a')
    t_all = time.time()
    for k, tid in enumerate(ids):
        d = os.path.join(CACHE, tid)
        done = os.path.exists(os.path.join(d, 'tile.json')) and os.path.exists(os.path.join(d, f'{tid}.glb'))
        t0 = time.time()
        if not post_only and not (skip and done):
            os.makedirs(d, exist_ok=True)
            with open(os.path.join(d, 'blender.log'), 'w') as f:
                r = subprocess.run([BLENDER, '-b', '-P', os.path.join(ROOT, 'blender', 'city_build.py'), '--', '--tile', tid] + extra,
                                   stdout=f, stderr=subprocess.STDOUT)
            if r.returncode != 0 or not os.path.exists(os.path.join(d, 'tile.json')):
                log(tid, 'FAILED, see', os.path.join(d, 'blender.log'))
                logf.write(json.dumps(dict(tile=tid, ok=False, seconds=round(time.time() - t0, 1), at=time.strftime('%H:%M:%S'))) + '\n')
                logf.flush()
                continue
        if not os.path.exists(os.path.join(d, 'tile.json')):
            continue
        rec = post_tile(tid)
        line = dict(tile=tid, ok=True, seconds=round(time.time() - t0, 1), blender_s=rec['build_seconds'], post_s=rec['post_seconds'],
                    glb_kb=rec['glb_bytes'] // 1024, raw_kb=rec['raw_glb_bytes'] // 1024, lm_kb=rec['lm_bytes'] // 1024,
                    tris=rec['triangles'], at=time.strftime('%H:%M:%S'), n=f'{k + 1}/{len(ids)}')
        logf.write(json.dumps(line) + '\n')
        logf.flush()
        log(json.dumps(line))
        write_manifest()
    log('all', round(time.time() - t_all), 's')
    write_manifest()


if __name__ == '__main__':
    main()
