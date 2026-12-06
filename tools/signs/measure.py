"""Judge 3: the name's capital height measured in the frame, not computed (docs/stan-skyltar.md section 6).

    python3 -I tools/signs/measure.py <shots dir> [frame,frame]

For each frame in shots.json with a plate in it (tools/signs/shots.mjs), takes the plate's box from the projection,
looks at the first letter of the name (from the left margin, one capital wide) and counts the rows whose darkest pixel
is clearly darker than the plate (half way from the plate's white to the darkest ink in the box). The run of such rows
around the expected baseline is the measured capital height. Writes measure_<frame>.png crops (8x) to look at.
"""
import json
import os
import sys

import numpy as np
from PIL import Image


def main():
    d = sys.argv[1]
    only = set(sys.argv[2].split(',')) if len(sys.argv) > 2 else None
    shots = json.load(open(os.path.join(d, 'shots.json')))
    out = {}
    for name, s in shots.items():
        if only and name not in only:
            continue
        m = (s.get('info') or {}).get('measure')
        if not m or not os.path.exists(os.path.join(d, name + '.png')):
            continue
        im = np.asarray(Image.open(os.path.join(d, name + '.png')).convert('L'), float)
        cap = m['capPx']
        bx, by = m['capBase']
        # the first capital: from the left margin, 0.75 cap wide (Jost squeezed to 80 %), rows from 1.6 caps above the
        # baseline to 0.4 below
        x0, x1 = int(round(bx - 1)), int(round(bx + 0.75 * cap + 1))
        y0, y1 = int(round(by - 1.6 * cap)), int(round(by + 0.4 * cap))
        crop = im[max(0, y0):y1 + 1, max(0, x0):x1 + 1]
        if crop.size == 0:
            continue
        white = np.percentile(crop, 95)
        ink = crop.min()
        thr = (white + ink) / 2
        rows = crop.min(axis=1) < thr
        # the run that contains the row nearest the baseline - cap/2
        ys = np.where(rows)[0]
        if not len(ys):
            out[name] = dict(computed=round(cap, 1), measured=None)
            continue
        mid = int(round((by - cap / 2) - max(0, y0)))
        runs, cur = [], [ys[0]]
        for y in ys[1:]:
            if y == cur[-1] + 1:
                cur.append(y)
            else:
                runs.append(cur)
                cur = [y]
        runs.append(cur)
        run = min(runs, key=lambda r: 0 if r[0] <= mid <= r[-1] else min(abs(r[0] - mid), abs(r[-1] - mid)))
        # partial rows at the edges count by how dark they are
        h = len(run)
        for e in (run[0] - 1, run[-1] + 1):
            if 0 <= e < crop.shape[0]:
                h += max(0.0, min(1.0, (white - crop[e].min()) / max(1e-6, white - ink)))
        out[name] = dict(computed=round(cap, 1), measured=round(h, 1), contrast=round(float(white - ink), 1),
                         what=(s['info'].get('rec') or {}).get('street'), dist=round(m['dist'], 1))
        big = Image.fromarray(crop.astype(np.uint8)).resize((crop.shape[1] * 8, crop.shape[0] * 8), Image.NEAREST)
        big.save(os.path.join(d, 'measure_' + name + '.png'))
        print(name, out[name])
    with open(os.path.join(d, 'measure.json'), 'w') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
