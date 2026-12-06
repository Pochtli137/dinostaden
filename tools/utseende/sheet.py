"""Contact sheets of the rectified facades with what was measured drawn on top: window axes (cyan lines), window rows
(magenta ticks), the plaster band (white brackets) and the measured plaster colour (swatch, as seen).

    python3 -I tools/utseende/sheet.py OUTDIR [--walls 1 2 3] [--n 30] [--seed 1] [--h 200]
"""
import json
import os
import random
import sys

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402


def tile(r, H):
    img = cv2.imread(os.path.join(C.SRC, 'facades', f"{r['wall']}.jpg"))
    if img is None:
        return None
    px = 20.0
    top = r['top']
    pm = r.get('window_axes', {}).get('period_m')
    if pm:
        for k in range(int(img.shape[1] / px / pm) + 1):
            u = (k + 0.5) * pm
            cv2.line(img, (int(u * px), int((top - r['eave']) * px)), (int(u * px), int((top - 3.6) * px)), (255, 255, 0), 1)
    if r.get('eave_photo'):
        y = int((top - r['eave_photo']) * px)
        cv2.line(img, (0, y), (img.shape[1], y), (0, 140, 255), 1)
    for h in r.get('window_rows', {}).get('h', []):
        y = int((top - h) * px)
        cv2.line(img, (0, y), (8, y), (255, 0, 255), 2)
        cv2.line(img, (img.shape[1] - 8, y), (img.shape[1], y), (255, 0, 255), 2)
    if r.get('plaster_band'):
        for h in r['plaster_band']:
            y = int((top - h) * px)
            cv2.line(img, (0, y), (4, y), (255, 255, 255), 1)
    s = H / img.shape[0]
    img = cv2.resize(img, (max(20, int(img.shape[1] * s)), H), interpolation=cv2.INTER_AREA)
    lab = np.full((34, max(img.shape[1], 150), 3), 30, np.uint8)
    if r.get('plaster'):
        c = [int(v * 255) for v in r['plaster']['srgb_seen'][::-1]]
        lab[:, :26] = c
    txt = f"w{r['wall']} p{r.get('window_axes', {}).get('period_m', '-')} n{r.get('window_axes', {}).get('n_wall', '-')} r{r.get('window_rows', {}).get('n', '-')} e{r.get('eave_photo', '-')}"
    cv2.putText(lab, txt, (30, 14), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (255, 255, 255), 1)
    cv2.putText(lab, str(r.get('label', r['house']))[:24], (30, 29), cv2.FONT_HERSHEY_SIMPLEX, 0.35, (200, 200, 200), 1)
    out = np.full((H + 34, lab.shape[1], 3), 30, np.uint8)
    out[:H, :img.shape[1]] = img
    out[H:] = lab
    return out


def main():
    out = sys.argv[1]
    args = sys.argv[2:]
    rs = {r['wall']: r for r in json.load(open(os.path.join(C.SRC, 'measure.json'))) if r.get('ok')}
    lab = {}
    hp = os.path.join(C.SRC, 'houses.json')
    if os.path.exists(hp):
        for h in json.load(open(hp))['houses']:
            lab[h['id']] = h.get('label') or h['id']
    for r in rs.values():
        r['label'] = lab.get(r['house'], r['house'])
    H = int(args[args.index('--h') + 1]) if '--h' in args else 200
    if '--walls' in args:
        k = args.index('--walls') + 1
        walls = []
        while k < len(args) and args[k].lstrip('-').isdigit():
            walls.append(int(args[k]))
            k += 1
    else:
        n = int(args[args.index('--n') + 1]) if '--n' in args else 30
        random.seed(int(args[args.index('--seed') + 1]) if '--seed' in args else 1)
        walls = random.sample(sorted(rs), min(n, len(rs)))
    tiles = [t for t in (tile(rs[w], H) for w in walls if w in rs) if t is not None]
    W = 1900
    rows, cur, cw = [], [], 0
    for t in tiles:
        if cw + t.shape[1] + 6 > W and cur:
            rows.append(cur)
            cur, cw = [], 0
        cur.append(t)
        cw += t.shape[1] + 6
    if cur:
        rows.append(cur)
    sheet = np.full((len(rows) * (H + 40), W, 3), 15, np.uint8)
    for i, row in enumerate(rows):
        x = 0
        for t in row:
            sheet[i * (H + 40):i * (H + 40) + t.shape[0], x:x + t.shape[1]] = t
            x += t.shape[1] + 6
    cv2.imwrite(out, sheet, [cv2.IMWRITE_JPEG_QUALITY, 85])
    print(out, len(tiles), 'facades:', ' '.join(str(w) for w in walls))


if __name__ == '__main__':
    main()
