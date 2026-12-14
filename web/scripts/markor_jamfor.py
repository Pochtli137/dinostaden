# Before and after side by side, and how many pixels differ (web/scripts/markor_bilder.mjs).
#   python3 web/scripts/markor_jamfor.py fore efter [fore2]
# Reads blender/cache/markor/<tag>_<place>_<dag|kvall>.png and <tag>.json; writes jamfor_<place>.png
# (day above evening: before, after, and white where a pixel differs by more than 8 of 255; the
# picture's grain differs by a step or two in most pixels between any two page loads) and prints one line per picture.
# A third tag is a second run of the first code: the noise between two runs of the same code.
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image

D = Path(__file__).resolve().parents[2] / 'blender' / 'cache' / 'markor'
a, b = sys.argv[1], sys.argv[2]
c = sys.argv[3] if len(sys.argv) > 3 else None
sa, sb = json.loads((D / f'{a}.json').read_text()), json.loads((D / f'{b}.json').read_text())
img = lambda t, k: np.asarray(Image.open(D / f'{t}_{k}.png').convert('RGB')).astype(np.int16)
def diff(x, y, tol=0):
    d = np.abs(x - y).max(axis=2)
    return d > tol
same_state = 0
for place in dict.fromkeys(k.rsplit('_', 1)[0] for k in sa):
    rows = []
    for kind in ('dag', 'kvall'):
        k = f'{place}_{kind}'
        if k not in sa or k not in sb: continue
        x, y = img(a, k), img(b, k)
        m, m8 = diff(x, y), diff(x, y, 8)
        n = m.size
        noise = ''
        if c:
            z = img(c, k); mz, mz8 = diff(x, z), diff(x, z, 8)
            sc = json.loads((D / f'{c}.json').read_text())[k]
            noise = f'; två körningar av samma kod: {int(mz.sum())} ({100 * mz.sum() / n:.3f} %), mer än 8 steg {int(mz8.sum())} ({100 * mz8.sum() / n:.3f} %), vägningen {sc["vagning"]}'
        lit = lambda s: 'tänd' if s['spegel'] > 0 else 'släckt'
        ok = lit(sa[k]) == lit(sb[k]) and sa[k]['vagning'] == sb[k]['vagning']
        same_state += ok
        print(f"{k}: spegelbilden {lit(sa[k])} / {lit(sb[k])}, vägningen {sa[k]['vagning']} / {sb[k]['vagning']}, ritade {sa[k]['ritade']} / {sb[k]['ritade']}; "
              f"bildpunkter som skiljer {int(m.sum())} av {n} ({100 * m.sum() / n:.3f} %), mer än 8 steg {int(m8.sum())} ({100 * m8.sum() / n:.3f} %){noise}")
        w = np.where(m8[..., None], 255, 0).astype(np.uint8).repeat(3, axis=2)
        rows.append(np.concatenate([x.astype(np.uint8), y.astype(np.uint8), w], axis=1))
    if rows:
        Image.fromarray(np.concatenate(rows, axis=0)).resize((1920, 360 * len(rows)), Image.LANCZOS).save(D / f'jamfor_{place}.png')
print(f'samma läge och samma vägning i {same_state} av {len(sa)} bilder')
