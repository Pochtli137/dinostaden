"""The rest of the backdrop before and after Gröna Lund (docs/kulissen.md, Gröna Lund): pictures from
web/scripts/gronalund_bilder.mjs compared pixel by pixel outside the park.

    python3 -I tools/backdrop/gronalund_diff.py <tag a> <tag b> [<tag c> ...]     (from the repo's root)

Every tag after the first is compared with the first, view by view, day and evening. The park is masked out: its
ground (the park's ring in tools/backdrop/gronalund_data.json, up to the rides' top) and the same box mirrored in the
water, projected with the camera the last run that recorded it (<tag>_vyer.json viewProj) and widened by PAD pixels.
A pixel differs when a channel differs by more than LIM (0..255). Take the pictures with FRYS=1 (the sky's and the
water's clock held). BAND=n counts only the n rows over the horizon: the shores, without the sky, the water and what
moves on it (the ferry at Slussen keeps its own clock, also with ?farja=0). Out: one line per view and picture, and
a sheet per view, blender/cache/gronalund/diff_<a>_<b>_<view>.png (a, b, the differing pixels in red, the mask's edge in yellow).
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DIR = os.path.join(ROOT, 'blender', 'cache', 'gronalund')
DATA = os.path.join(ROOT, 'tools', 'backdrop', 'gronalund_data.json')
PARK = os.path.join(ROOT, 'web', 'public', 'assets', 'backdrop', 'gronalund.json')
LIM = int(os.environ.get('LIM', 24))
PAD = int(os.environ.get('PAD', 8))
BAND = int(os.environ.get('BAND', 0))   # BAND=n: only n rows over the horizon (the shores, not the sky or the water)
WATER_Y = -1.35   # web/src/water.js WATER.Y


def park_box():
    """The park's box in game metres: the ring's extent on the ground, from under the water up past the rides' top."""
    ring = np.array(json.load(open(DATA))['park']['ring'], float)
    meta = json.load(open(PARK))
    top = meta['origin'][1] + meta['box'][1][1] + 3
    lo = [ring[:, 0].min() - 4, WATER_Y - 1, ring[:, 1].min() - 4]
    hi = [ring[:, 0].max() + 4, top, ring[:, 1].max() + 4]
    return np.array(lo), np.array(hi)


def corners(lo, hi):
    return np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])


EDGES = [(a, b) for a in range(8) for b in range(a + 1, 8) if bin(a ^ b).count('1') == 1]


def hull_px(pts_world, vp, w, h):
    """The box's outline on the screen: its edges clipped to the camera's near side, projected, convex hull."""
    P = np.c_[pts_world, np.ones(len(pts_world))] @ vp.T   # clip space
    out = []
    for a, b in EDGES:
        pa, pb = P[a], P[b]
        ins = [p for p in (pa, pb) if p[3] > 0.1]
        if len(ins) == 2:
            out += [pa, pb]
        elif len(ins) == 1:
            t = (0.1 - pa[3]) / (pb[3] - pa[3])
            out += [ins[0], pa + (pb - pa) * t]
    if not out:
        return None
    xy = np.array([[(p[0] / p[3] * 0.5 + 0.5) * w, (0.5 - p[1] / p[3] * 0.5) * h] for p in out])
    xy = np.clip(xy, -4 * w, 5 * w)
    # convex hull (monotone chain)
    pts = sorted(map(tuple, xy))

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    return lower[:-1] + upper[:-1]


def mask_for(view, w, h):
    vp = np.array(view['viewProj'], float).reshape(4, 4).T   # stored column-major
    lift = view.get('terrLift', 0) or 0
    lo, hi = park_box()
    box = corners(lo, hi) - [0, lift, 0]
    mirror = box.copy()
    mirror[:, 1] = 2 * (WATER_Y - lift) - mirror[:, 1]
    img = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(img)
    hulls = []
    for c in (box, mirror):
        hp = hull_px(c, vp, w, h)
        if hp and len(hp) >= 3:
            d.polygon(hp, fill=255)
            hulls.append(hp)
    m = np.array(img) > 0
    if PAD and m.any():
        # widen by PAD pixels (a square's reach, done with shifts)
        k = m.copy()
        for dy in range(-PAD, PAD + 1, 2):
            for dx in range(-PAD, PAD + 1, 2):
                k |= np.roll(np.roll(m, dy, 0), dx, 1)
        m = k
    return m, hulls


def horizon_row(view, w, h):
    """The row where the water meets the sky far out, straight ahead (None when it is off the picture)."""
    vp = np.array(view['viewProj'], float).reshape(4, 4).T
    inv = np.linalg.inv(vp)
    near, far = inv @ [0, 0, -1, 1], inv @ [0, 0, 1, 1]
    near, far = near[:3] / near[3], far[:3] / far[3]
    d = far - near
    d[1] = 0
    d /= np.linalg.norm(d)
    p = np.r_[near + d * 4000, 1]
    p[1] = WATER_Y - (view.get('terrLift', 0) or 0)
    c = vp @ p
    if c[3] <= 0:
        return None
    return int(round((0.5 - c[1] / c[3] * 0.5) * h))


def main(tags):
    a = tags[0]
    # the camera from the last run that recorded it (vyer.json without viewProj: runs before 2026-12-20)
    views = {}
    for t in tags:
        f = os.path.join(DIR, f'{t}_vyer.json')
        v = json.load(open(f)) if os.path.exists(f) else {}
        if any('viewProj' in x for x in v.values()):
            views = v
    rows = []
    for b in tags[1:]:
        for name, view in views.items():
            if 'viewProj' not in view:
                continue
            sheet = []
            for kind in ('dag', 'kvall'):
                fa, fb = os.path.join(DIR, f'{a}_{name}_{kind}.png'), os.path.join(DIR, f'{b}_{name}_{kind}.png')
                if not (os.path.exists(fa) and os.path.exists(fb)):
                    continue
                A = np.asarray(Image.open(fa).convert('RGB')).astype(np.int16)
                B = np.asarray(Image.open(fb).convert('RGB')).astype(np.int16)
                h, w = A.shape[:2]
                m, hulls = mask_for(view, w, h)
                diff = np.abs(A - B).max(2) > LIM
                outside = ~m
                if BAND:
                    # only the land: a band of BAND rows over the horizon (no sky, no water, no boats)
                    hz = horizon_row(view, w, h)
                    band = np.zeros_like(m)
                    if hz is not None:
                        band[max(0, hz - BAND):max(0, min(h, hz + 2))] = True
                    outside = outside & band
                    m = m & band
                n_out, n_in = int((diff & outside).sum()), int((diff & m).sum())
                rows.append(dict(a=a, b=b, view=name, kind=kind, outside_px=int(outside.sum()), diff_outside=n_out,
                                 pct_outside=round(100 * n_out / max(int(outside.sum()), 1), 3), diff_inside=n_in,
                                 mask_pct=round(100 * float(m.mean()), 1)))
                print(f'{name:16s} {kind:5s} {b} mot {a}: utanför parken {n_out:6d} bildpunkter skiljer '
                      f'({rows[-1]["pct_outside"]:.3f} % av {int(outside.sum())}), i masken {n_in} '
                      f'(masken {rows[-1]["mask_pct"]} % av bilden)', flush=True)
                vis = B.copy().astype(np.uint8)
                vis[diff & outside] = [255, 0, 0]
                vis[diff & m] = (vis[diff & m] * 0.5 + np.array([255, 120, 0]) * 0.5).astype(np.uint8)
                im = Image.fromarray(vis)
                dr = ImageDraw.Draw(im)
                for hp in hulls:
                    dr.line(hp + [hp[0]], fill=(255, 230, 0), width=2)
                sheet.append([Image.fromarray(A.astype(np.uint8)), Image.fromarray(B.astype(np.uint8)), im])
            if sheet:
                tw, th = sheet[0][0].size
                s = 0.5
                cw, ch = int(tw * s), int(th * s)
                out = Image.new('RGB', (cw * 3, ch * len(sheet)), (0, 0, 0))
                for r, trio in enumerate(sheet):
                    for c, im in enumerate(trio):
                        out.paste(im.resize((cw, ch), Image.LANCZOS), (c * cw, r * ch))
                out.save(os.path.join(DIR, f'diff_{a}_{b}_{name}.png'))
    json.dump(rows, open(os.path.join(DIR, f'diff_{a}_{"_".join(tags[1:])}.json'), 'w'), indent=1)


if __name__ == '__main__':
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    main(sys.argv[1:])
