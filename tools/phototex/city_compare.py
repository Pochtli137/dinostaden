"""Side by side: the game's view of a city tile, before and after the data-driven facades, next to a Mapillary photo
from the same place, height and direction (docs/stan-fasader.md, the judge).

    python3 -I tools/phototex/city_compare.py poses t-1_0,t-2_0,t2_1 <out dir> [--per-tile 3]
    node tools/phototex/city_compare.mjs <out dir>          (server: the trial overlay, see docs/stan-fasader.md)
    python3 -I tools/phototex/city_compare.py sheet <out dir>

poses: per tile the aligned 360 images (city_align.py) that look at photo walls of the tile from 4 to 14 m and were
not used to bake that wall (so the foto column is not judged by its own source), the newest first, spread out; the view looks at the middle of the wall seen most square-on, 5 degrees up, 55 degrees
vertical field of view (the game's), 1280 x 720. The photo is the panorama projected to that view (the photo's own
camera height: the game camera is put at the same height). Writes shots.json and photo_<k>.jpg.
sheet: rows of [before, after puts, after foto, photo] with labels, sheet_<tile>.jpg, plus blind_<k>.jpg pairs
(after foto and before in random order, the key in blind_key.json) for a viewer who does not know which is which.
"""
import json
import math
import os
import random
import sys

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import city_common as CC  # noqa: E402
from city_fetch import image_path  # noqa: E402

W, H, VFOV = 1280, 720, 55.0


def persp_from_pano(im, R, yaw_dir, pitch_deg):
    """Perspective view (W x H, VFOV) looking along the plan direction yaw_dir (unit 2D) pitched up, from a panorama
    whose world-to-camera rotation is R (OpenSfM)."""
    f = (H / 2) / math.tan(math.radians(VFOV / 2))
    xs, ys = np.meshgrid(np.arange(W) - W / 2 + 0.5, np.arange(H) - H / 2 + 0.5)
    fwd = np.array([yaw_dir[0], yaw_dir[1], 0.0])
    p = math.radians(pitch_deg)
    fwd = fwd * math.cos(p) + np.array([0, 0, math.sin(p)])
    right = np.cross(fwd, [0, 0, 1.0])
    right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    D = fwd[None, None] * f + right[None, None] * xs[..., None] - up[None, None] * ys[..., None]
    X = D @ np.asarray(R).T
    lon = np.arctan2(X[..., 0], X[..., 2])
    la = np.arctan2(-X[..., 1], np.hypot(X[..., 0], X[..., 2]))
    Hh, Ww = im.shape[:2]
    mx = ((lon / (2 * np.pi) + 0.5) * Ww - 0.5).astype(np.float32)
    my = ((0.5 - la / np.pi) * Hh - 0.5).astype(np.float32)
    return cv2.remap(im, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)


def poses(tiles, out, per_tile, indep=True):
    os.makedirs(out, exist_ok=True)
    P = CC.load_json(os.path.join(CC.SRC, 'poses.json'))
    man = CC.load_json(os.path.join(CC.SRC, 'manifest.json'))
    sel = CC.load_json(os.path.join(CC.SRC, 'select.json'))
    shots = []
    for tid in tiles:
        t = man['tiles'].get(tid)
        walls = t['walls'] if t else [w for w in sel['walls'] if w['tile'] == tid]
        if not walls:
            walls = [w for w in sel['walls'] if w['tile'] == tid]
        cands = []
        for iid, p in P.items():
            if iid.startswith('_') or p['kind'] != 'pano':
                continue
            C = np.array(p['C'][:2])
            best = None
            for w in walls:
                if indep and iid in set(w.get('images') or []):
                    continue   # a photo the wall was baked from would judge the bake by itself
                a, b, n = np.array(w['a']), np.array(w['b']), np.array(w['normal'])
                mid = (a + b) / 2
                v = mid - C
                dist = np.linalg.norm(v)
                if not 4 < dist < 14 or np.dot(-v, n) < 0:
                    continue
                cos = np.dot(-v, n) / dist
                sc = cos * min(1.0, np.linalg.norm(b - a) / 6)
                if best is None or sc > best[0]:
                    best = (sc, w, mid)
            if best:
                cands.append((p['t'], iid, best))
        cands.sort(key=lambda c: -c[0])
        chosen = []
        for tt, iid, (sc, w, mid) in cands:
            C = np.array(P[iid]['C'][:2])
            if all(np.linalg.norm(C - np.array(P[c[1]]['C'][:2])) > 6 for c in chosen):
                chosen.append((tt, iid, (sc, w, mid)))
            if len(chosen) >= per_tile:
                break
        # a wall in tiles without photo walls: look along the street from the tile's centre (no photo column)
        for tt, iid, (sc, w, mid) in chosen:
            p = P[iid]
            C = np.array(p['C'][:2])
            v = (mid - C) / np.linalg.norm(mid - C)
            k = len(shots)
            im = cv2.imread(image_path(iid, 'pano'))
            ph = persp_from_pano(im, p['R'], v, 5.0)
            cv2.imwrite(os.path.join(out, f'photo_{k}.jpg'), ph, [cv2.IMWRITE_JPEG_QUALITY, 90])
            look = np.array([mid[0], mid[1]])
            pitch = math.radians(5)
            eye_h = p['h_cam']
            dist = float(np.linalg.norm(mid - C))
            shots.append(dict(k=k, tile=tid, image=iid, creator=p['creator'], year=int(p['t'] // 31557600000 + 1970), wall=w['n'] if 'n' in w else w['i'],
                              cam=[float(C[0]), eye_h, float(-C[1])],
                              look=[float(look[0]), eye_h + math.tan(pitch) * dist, float(-look[1])], fov=VFOV))
    json.dump(dict(w=W, h=H, shots=shots), open(os.path.join(out, 'shots.json'), 'w'), indent=1)
    print(len(shots), 'shots ->', out)


def label(im, text):
    bar = np.full((34, im.shape[1], 3), 255, np.uint8)
    cv2.putText(bar, text, (8, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.75, (0, 0, 0), 2, cv2.LINE_AA)
    return np.vstack([bar, im])


def sheet(out):
    S = CC.load_json(os.path.join(out, 'shots.json'))['shots']
    by = {}
    for s in S:
        by.setdefault(s['tile'], []).append(s)
    rng = random.Random(7)
    key = {}
    for tid, ss in by.items():
        rows = []
        for s in ss:
            k = s['k']
            ims = []
            for f, lab in ((f'before_{k}.png', 'före (puts, i dag)'), (f'after_puts_{k}.png', 'efter, puts ur datan'),
                           (f'after_foto_{k}.png', 'efter, foto där det finns'),
                           (f'photo_{k}.jpg', f"Mapillary {s['creator']} {s['year']} (CC BY-SA)")):
                p = os.path.join(out, f)
                im = cv2.imread(p) if os.path.exists(p) else np.full((H, W, 3), 128, np.uint8)
                ims.append(label(cv2.resize(im, (W // 2, H // 2), interpolation=cv2.INTER_AREA), lab))
            rows.append(np.hstack(ims))
            # blind pair: after (foto) and before, order random, the photo on top
            a, b = os.path.join(out, f'after_foto_{k}.png'), os.path.join(out, f'before_{k}.png')
            if os.path.exists(a) and os.path.exists(b):
                pair = [('efter', cv2.imread(a)), ('före', cv2.imread(b))]
                rng.shuffle(pair)
                key[k] = [p[0] for p in pair]
                ph = cv2.imread(os.path.join(out, f'photo_{k}.jpg'))
                top = label(cv2.resize(ph, (W // 2, H // 2)), 'foto')
                bot = np.hstack([label(cv2.resize(pair[0][1], (W // 2, H // 2)), 'A'), label(cv2.resize(pair[1][1], (W // 2, H // 2)), 'B')])
                top = np.hstack([top, np.full_like(top, 255)])
                cv2.imwrite(os.path.join(out, f'blind_{k}.jpg'), np.vstack([top, bot]), [cv2.IMWRITE_JPEG_QUALITY, 88])
        cv2.imwrite(os.path.join(out, f'sheet_{tid}.jpg'), np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 86])
    json.dump(key, open(os.path.join(out, 'blind_key.json'), 'w'), indent=1)
    print('sheets', list(by))


if __name__ == '__main__':
    if sys.argv[1] == 'poses':
        n = int(sys.argv[sys.argv.index('--per-tile') + 1]) if '--per-tile' in sys.argv else 3
        poses(sys.argv[2].split(','), sys.argv[3], n)
    else:
        sheet(sys.argv[2])
