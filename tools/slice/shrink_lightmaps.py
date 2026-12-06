"""Halve the island's larger lightmaps (domarna 2026-10-30: 622 MB of lightmaps in GPU memory with
32 tiles shown, 1.5 GB for the whole island as RGBA8 with mipmaps; too much for an iPhone or a
weaker GPU). Lightmaps of MIN_PX or more on their longer side are scaled to half (Lanczos, WebP
quality 92), smaller ones are left. Estimated: 1 518 -> 488 MB for the whole island.

    python3 -I tools/slice/shrink_lightmaps.py web/public/assets/city
    python3 -I tools/slice/shrink_lightmaps.py web/public/assets/city_next      # after a rebuild, before the swap

The originals go to blender/cache/lm_full/<city dir name>/ (not the scratchpad, which is cleared).
The manifest's lm entries get the new size and bytes, and manifest.lightmaps.shrunk = 0.5 so a
second run does nothing. UVs are normalised, so the meshes need no change.
"""
import json
import os
import shutil
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MIN_PX = 512


def main():
    city = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'web', 'public', 'assets', 'city'))
    man_p = os.path.join(city, 'manifest.json')
    man = json.load(open(man_p))
    if man.get('lightmaps', {}).get('shrunk'):
        print('already shrunk', man['lightmaps']['shrunk'])
        return
    keep = os.path.join(ROOT, 'blender', 'cache', 'lm_full', os.path.basename(city))
    n = b0 = b1 = px0 = px1 = 0
    done = {}
    for t in man['tiles']:
        for k, e in (t.get('lm') or {}).items():
            f = os.path.join(city, e['file'])
            if not os.path.exists(f):
                continue
            if f not in done:
                im = Image.open(f)
                w, h = im.size
                b0 += os.path.getsize(f)
                px0 += w * h
                if max(w, h) >= MIN_PX:
                    dst = os.path.join(keep, e['file'])
                    os.makedirs(os.path.dirname(dst), exist_ok=True)
                    if not os.path.exists(dst):
                        shutil.copy2(f, dst)
                    im = im.convert('RGB').resize((max(1, w // 2), max(1, h // 2)), Image.LANCZOS)
                    im.save(f, 'WEBP', quality=92, method=6)
                    n += 1
                done[f] = im.size
                b1 += os.path.getsize(f)
                px1 += im.size[0] * im.size[1]
            e['size'] = list(done[f])
            e['bytes'] = os.path.getsize(f)
        t['lm_bytes'] = sum(e.get('bytes', 0) for e in (t.get('lm') or {}).values())
    man.setdefault('lightmaps', {})['shrunk'] = 0.5
    man['lightmaps']['shrunk_note'] = f'lightmaps of {MIN_PX} px or more halved (tools/slice/shrink_lightmaps.py), originals in blender/cache/lm_full/'
    json.dump(man, open(man_p, 'w'), ensure_ascii=False, indent=1)
    print(f'{n} of {len(done)} lightmaps halved; {b0 / 1e6:.1f} -> {b1 / 1e6:.1f} MB on disk; '
          f'GPU RGBA8 with mipmaps {px0 * 4 * 4 / 3 / 1e6:.0f} -> {px1 * 4 * 4 / 3 / 1e6:.0f} MB for the whole island')


if __name__ == '__main__':
    main()
