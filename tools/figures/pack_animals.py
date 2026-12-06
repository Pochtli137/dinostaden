"""The farm's animals for the web: Quaternius (CC0) models with their clips renamed and packed
like the other figures (meshopt, tools/figures/pack_figures.py).

    python3 -I tools/figures/pack_animals.py

Sources (downloaded to src_assets/animals/, gitignored):
  ultimate-animated-animal-pack/  Quaternius, Ultimate Animated Animal Pack (quaternius.com, CC0)
  cube-world-kit/                 Quaternius, the animals of Cube World Kit via Poly Pizza (CC0)
  farm-animal-pack/               Quaternius, Farm Animal Pack 2019 (CC0); pig and sheep there have
                                  only Idle and Jump, so they are not used
Each source GLB gets its clips renamed (CLIPS, lowercase, no 'AnimalArmature|' prefixes; the
Ultimate pack carries every clip twice, the prefixed copy is dropped) and is written as the raw
copy src_assets/figures_raw/animals/<id>.glb, then packed to web/public/assets/animals/<id>.glb.
web/public/assets/animals/animals.json lists the animals, their source, height in metres and clips.
docs/minispel.md has the table.
"""
import json
import os
import shutil
import struct
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack_figures import read_glb, write_glb, shrink_images, GLTFPACK, ROOT  # noqa: E402

SRC = os.path.join(ROOT, 'src_assets', 'animals')
RAW = os.path.join(ROOT, 'src_assets', 'figures_raw', 'animals')
OUT = os.path.join(ROOT, 'web', 'public', 'assets', 'animals')

U = 'ultimate-animated-animal-pack'
C = 'cube-world-kit'
# id: (pack, file, height in m at the withers/head as the game shows it, Swedish name)
ANIMALS = {
    'ko':       (U, 'Cow.glb', 1.45, 'ko'),
    'hast':     (U, 'Horse.glb', 1.7, 'häst'),
    'hund':     (U, 'ShibaInu.glb', 0.62, 'hund'),
    'gris':     (C, 'Pig.glb', 0.75, 'gris'),
    'far':      (C, 'Sheep.glb', 0.85, 'får'),
    'hona':     (C, 'Chicken.glb', 0.5, 'höna'),
    'kyckling': (C, 'Chick.glb', 0.24, 'kyckling'),
    'katt':     (C, 'Cat.glb', 0.32, 'katt'),
}
# source clip (last segment) -> game name
CLIPS = {
    'Idle': 'idle', 'Idle_2': 'idle_2', 'Idle_Headlow': 'idle_headlow', 'Idle_2_HeadLow': 'idle_headlow',
    'Eating': 'eating', 'Idle_Eating': 'eating', 'Idle_Peck': 'peck',
    'Walk': 'walk', 'Gallop': 'gallop', 'Run': 'gallop', 'Gallop_Jump': 'gallop_jump',
    'Jump_toIdle': 'jump', 'Jump_ToIdle': 'jump', 'Jump_Start': 'jump_start', 'Jump_Loop': 'jump_loop',
    'Attack_Headbutt': 'headbutt', 'Headbutt': 'headbutt', 'Attack_Kick': 'kick', 'Attack': 'attack',
    'Idle_HitReact_Left': 'hit_left', 'Idle_HitReact_Right': 'hit_right', 'Death': 'death',
}


def clean(src, dst):
    j, binc = read_glb(src)
    keep, names = [], []
    for a in j.get('animations', []):
        full = a.get('name', '')
        if full.startswith('AnimalArmature|') and full.count('|') == 1:
            continue   # the Ultimate pack's second copy of every clip
        last = full.split('|')[-1]
        name = CLIPS.get(last, last.lower())
        if name in names:
            continue
        a['name'] = name
        keep.append(a)
        names.append(name)
    j['animations'] = keep
    write_glb(dst, j, binc)
    return names


def main():
    os.makedirs(RAW, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    index = {}
    for aid, (pack, fn, height, sv) in ANIMALS.items():
        src = os.path.join(SRC, pack, fn)
        raw = os.path.join(RAW, aid + '.glb')
        pub = os.path.join(OUT, aid + '.glb')
        clips = clean(src, raw)
        tmp = pub + '.tmp.glb'
        shrink_images(raw, tmp)
        # -kn keeps node names, -km materials, -ke extras; no quantisation (the animal armatures are
        # scaled by 100 and quantised positions shook at that scale)
        r = subprocess.run(GLTFPACK + ['-i', tmp, '-o', pub, '-cc', '-noq', '-kn', '-km', '-ke'], capture_output=True, text=True)
        os.remove(tmp)
        if r.returncode:
            shutil.copy2(raw, pub)
            raise SystemExit(f'gltfpack {aid}: {r.stderr[-1500:]}')
        index[aid] = {'name': sv, 'file': aid + '.glb', 'height': height, 'source': f'Quaternius, {pack}/{fn} (CC0)', 'clips': clips}
        print(f'{aid:9s} {os.path.getsize(src) / 1e3:7.0f} -> {os.path.getsize(pub) / 1e3:6.0f} kB  {", ".join(clips)}')
    with open(os.path.join(OUT, 'animals.json'), 'w') as f:
        json.dump(index, f, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
