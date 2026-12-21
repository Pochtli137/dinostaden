"""The figures for the web: smaller textures and meshopt-compressed buffers (domarna 2026-10-30:
20.8 MB of figures before the title, and the dinosaurs' 2048 px normal maps in GPU memory).

    python3 -I tools/figures/pack_figures.py           # packs every figure whose raw copy is newer than its output
    python3 -I tools/figures/pack_figures.py --force
    DINO_FIGURES_RAW=blender/cache/figures_raw python3 -I tools/figures/pack_figures.py anims/hero_girl15_clips.glb
                                                        # just these files, raw copies in a worktree's own folder

The Blender exports (blender/heroes.py, dinos.py, people.py, tools/anims/build_*clips.py) write
web/public/assets/<name>.glb. The first run moves each one to src_assets/figures_raw/<same path>
(the raw copy); every run then writes web/public/assets/<name>.glb from the raw copy:
  - embedded images larger than MAX_PX are scaled down to MAX_PX (WebP, quality 90; normal maps
    lossless-ish at quality 95);
  - gltfpack 1.3.0 (npx) -cc -noq -kn -km -ke (and -af per ANIM_RATE): meshopt compression without quantisation, so the
    vertex data and the animation keys decode bit for bit as before (no filters), names, materials
    and extras kept (hero.js looks up 'Muzzle' and the bones by name).
When a Blender script writes a new GLB into web/public/assets, run this again: it notices that the
file there is not packed (no EXT_meshopt_compression) and takes it as the new raw copy.
"""
import io
import json
import os
import shutil
import struct
import subprocess
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ASSETS = os.path.join(ROOT, 'web', 'public', 'assets')
RAW = os.environ.get('DINO_FIGURES_RAW') or os.path.join(ROOT, 'src_assets', 'figures_raw')   # a worktree's own copy
MAX_PX = 1024
FILES = ['hero_girl15.glb', 'hero_boy15.glb', 'anims/hero_girl15_clips.glb', 'anims/hero_boy15_clips.glb',
         'hero_girl.glb', 'hero_boy.glb', 'raptor.glb', 'trex.glb', 'trike.glb', 'star.glb', 'vaktare.glb',
         'anims/hero_girl_clips.glb', 'anims/hero_boy_clips.glb', 'anims/people_female_clips.glb',
         'anims/people_male_clips.glb'] + [f'people/p{i:02d}.glb' for i in range(1, 13)]
GLTFPACK = ['npx', '-y', 'gltfpack@1.3.0']
# gltfpack resamples animations at 30 keys per second of clip time unless told otherwise. The 15-year-olds' walk, jog
# and sprint are played 1.2 to 1.45 times faster in the clip itself (build_clips.py, CHILD) and again by the game, so
# 30 keys left about 19 per running cycle: the feet dipped and their ground speed came out 2 to 4 % off the raw clip's,
# which speeds.json is measured on. 60 keeps them within 1 %.
ANIM_RATE = {'anims/hero_girl15_clips.glb': 60, 'anims/hero_boy15_clips.glb': 60}


def read_glb(path):
    b = open(path, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + jl])
    o = 20 + jl
    binc = b''
    if o < len(b):
        bl = struct.unpack('<I', b[o:o + 4])[0]
        binc = b[o + 8:o + 8 + bl]
    return j, binc


def write_glb(path, j, binc):
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    binc += b'\0' * ((4 - len(binc) % 4) % 4)
    total = 12 + 8 + len(js) + (8 + len(binc) if binc else 0)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        if binc:
            f.write(struct.pack('<II', len(binc), 0x004E4942) + binc)


def packed(path):
    j, _ = read_glb(path)
    return 'EXT_meshopt_compression' in (j.get('extensionsUsed') or [])


def shrink_images(src, dst):
    """Rewrite src's embedded images over MAX_PX into dst (buffer views rebuilt in order)."""
    j, binc = read_glb(src)
    bvs = j.get('bufferViews', [])
    repl = {}
    n = 0
    for im in j.get('images', []):
        if 'bufferView' not in im:
            continue
        bv = bvs[im['bufferView']]
        o = bv.get('byteOffset', 0)
        data = binc[o:o + bv['byteLength']]
        img = Image.open(io.BytesIO(data))
        if max(img.size) <= MAX_PX:
            continue
        s = MAX_PX / max(img.size)
        img = img.resize((round(img.size[0] * s), round(img.size[1] * s)), Image.LANCZOS)
        out = io.BytesIO()
        normal = 'normal' in (im.get('name') or '').lower()
        img.save(out, 'WEBP', quality=95 if normal else 90, method=6)
        repl[im['bufferView']] = out.getvalue()
        im['mimeType'] = 'image/webp'
        n += 1
    if not repl:
        shutil.copy(src, dst)
        return 0
    nb = bytearray()
    for i, bv in enumerate(bvs):
        o = bv.get('byteOffset', 0)
        data = repl.get(i, binc[o:o + bv['byteLength']])
        while len(nb) % 4:
            nb.append(0)
        bv['byteOffset'] = len(nb)
        bv['byteLength'] = len(data)
        nb += data
    j['buffers'][0]['byteLength'] = len(nb)
    write_glb(dst, j, bytes(nb))
    return n


def main():
    force = '--force' in sys.argv
    only = [a for a in sys.argv[1:] if not a.startswith('--')]     # e.g. anims/hero_girl15_clips.glb
    tot0 = tot1 = 0
    for rel in [f for f in FILES if not only or f in only]:
        pub = os.path.join(ASSETS, rel)
        raw = os.path.join(RAW, rel)
        if not os.path.exists(pub) and not os.path.exists(raw):
            continue
        os.makedirs(os.path.dirname(raw), exist_ok=True)
        if os.path.exists(pub) and not packed(pub):   # a fresh export (or the first run): it is the raw copy
            shutil.copy2(pub, raw)
        elif not os.path.exists(raw):
            # The packed file came with the repo from another checkout and its raw copy never came here (the raw
            # copies are not tracked). It is already what goes out and there is nothing to pack it from: kept.
            print(f'{rel:32s} packed, no raw copy in {RAW}: kept as it is', flush=True)
            tot0 += os.path.getsize(pub)
            tot1 += os.path.getsize(pub)
            continue
        elif not force and os.path.exists(pub) and os.path.getmtime(pub) >= os.path.getmtime(raw):
            tot0 += os.path.getsize(raw)
            tot1 += os.path.getsize(pub)
            continue
        tmp = pub + '.tmp.glb'
        n = shrink_images(raw, tmp)
        rate = ['-af', str(ANIM_RATE[rel])] if rel in ANIM_RATE else []
        r = subprocess.run(GLTFPACK + ['-i', tmp, '-o', pub, '-cc', '-noq', '-kn', '-km', '-ke'] + rate,
                           capture_output=True, text=True)
        os.remove(tmp)
        if r.returncode:
            shutil.copy2(raw, pub)
            raise SystemExit(f'gltfpack {rel}: {r.stderr[-1500:]}')
        a, b = os.path.getsize(raw), os.path.getsize(pub)
        tot0 += a
        tot1 += b
        print(f'{rel:32s} {a / 1e6:6.2f} -> {b / 1e6:6.2f} MB, {n} images scaled to {MAX_PX} px', flush=True)
    print(f'figures {tot0 / 1e6:.1f} MB -> {tot1 / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
