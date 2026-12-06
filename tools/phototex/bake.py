"""Bake the ground floors of a pilot view from Mapillary 360° photos: one rectified texture per street-facing wall.

    python3 -I tools/phototex/bake.py [view] [--px 80] [--top 4.8] [--seq any]

For every footprint edge the game camera sees (OSM, not shared with a neighbour), a grid of texels from the street up
to --top metres (the game camera never sees above 4.5 m) is projected into every posed panorama that sees it
(poses.json from align.py): spherical projection, OpenSfM convention. A texel's street level comes from the cameras of
the same reconstruction (camera height minus the rig's height), so the slope of the street is followed.

Each texel takes up to K views weighted by (cos incidence / distance)^2, a column's view is dropped when another
footprint stands between camera and wall, and the views are merged robustly: weighted median brightness, then the
weighted mean of the views close to it. People walking by stand in different places in each frame and fall out;
things fixed in front of the wall (racks, signs) do not, they smear. One sequence leads per wall (the newest with
enough cover), the others only fill holes, so shop fronts from different years do not ghost into each other.

Out: src_assets/gamla-stan/phototex/<view>/tex/<n>.png (RGBA, alpha 0 where no photo saw the wall), manifest.json
(per wall: endpoints a and b, the outward normal, the texture's u range in metres and height, the contributing images
for the CC BY-SA credit) and blender/cache/phototex_<view>_sheet.jpg to look at.
"""
import json
import math
import os
import sys
from collections import OrderedDict, defaultdict

import cv2
import numpy as np
from shapely.geometry import LineString, Point
from shapely.prepared import prep
from shapely.ops import unary_union

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'pilot'))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import views as PV  # noqa: E402
from align import footprints  # noqa: E402

SRC = os.path.join(ROOT, 'src_assets', 'gamla-stan', 'phototex')
K = 9            # views per texel
MAX_D = 22.0     # metres from camera to wall
MIN_COS = 0.25   # grazing views smear
COL = 0.25       # metres between visibility checks along a wall


def args():
    a = dict(view='vasterlanggatan', px=80, top=4.8, seq='auto')
    argv = sys.argv[1:]
    i = 0
    while i < len(argv):
        k = argv[i]
        if k in ('--px', '--top'):
            a[k[2:]] = float(argv[i + 1]); i += 1
        elif k == '--seq':
            a['seq'] = argv[i + 1]; i += 1
        else:
            a['view'] = k
        i += 1
    return a


def game_camera(view):
    v = PV.VIEWS[view]
    h = math.radians(v['heading'])
    f = np.array([math.sin(h), math.cos(h)])
    hero = np.array(v['hero'])
    cam = np.array([*(hero - PV.CAM['back'] * f), PV.CAM['up']])
    look = np.array([*hero, PV.CAM['look_z']]) - cam
    return cam, look / np.linalg.norm(look), hero


def walls(view, polys, radius=75):
    """Street-facing footprint edges with their outward normals, cut to the part the game camera sees."""
    cam, fwd, hero = game_camera(view)
    near = [p for p in polys if p.distance(Point(*hero)) < radius]
    blockers = prep(unary_union(near))
    vf = math.radians(PV.CAM['vfov'] / 2)
    hf = math.atan(math.tan(vf) * 16 / 9)
    right = np.cross(fwd, [0, 0, 1]); right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    out = []
    for p in near:
        c = list(p.exterior.coords)
        for a, b in zip(c, c[1:]):
            a, b = np.array(a), np.array(b)
            L = float(np.linalg.norm(b - a))
            if L < 0.8:
                continue
            d = (b - a) / L
            n = np.array([d[1], -d[0]])
            mid = (a + b) / 2
            if p.contains(Point(*(mid + n * 0.3))):   # walk the edge the other way: u then runs left to right
                a, b, d = b, a, -d                        # seen from the street (else the text comes out mirrored)
                n = np.array([d[1], -d[0]])
            if any(q.contains(Point(*(mid + n * 0.4))) for q in near if q is not p):
                continue   # party wall
            seen = []
            for u in np.arange(0.1, L - 0.05, 0.5):
                q2 = a + d * u
                if np.dot(cam[:2] - q2, n) <= 0:
                    continue
                for z in (0.5, 2.0, 3.8):
                    v3 = np.array([*q2, z]) - cam
                    zf = v3 @ fwd
                    if zf < 0.5:
                        continue
                    if abs(math.atan2(v3 @ right, zf)) > hf or abs(math.atan2(v3 @ up, zf)) > vf:
                        continue
                    ray = LineString([cam[:2], q2 + n * 0.08])
                    if blockers.intersects(ray):
                        continue
                    seen.append(u)
                    break
            if not seen:
                continue
            u0, u1 = max(0.0, min(seen) - 1.5), min(L, max(seen) + 1.5)
            out.append(dict(a=a, b=b, d=d, n=n, L=L, u0=u0, u1=u1, poly=p))
    return out


def blockers(wall_poly, near):
    """Prepared geometry for the line-of-sight test: the other footprints, and the wall's own house shrunk a little
    (a ray may touch its own house only at the wall)."""
    return prep(unary_union([q for q in near if q is not wall_poly])), prep(wall_poly.buffer(-0.12))


def rays_blocked(C, P, blk):
    ray = LineString([C, P])
    return blk[0].intersects(ray) or blk[1].intersects(ray)


class Images:
    def __init__(self, d, cap=14):
        self.d, self.cap, self.c = d, cap, OrderedDict()

    def get(self, iid):
        if iid in self.c:
            self.c.move_to_end(iid)
            return self.c[iid]
        im = cv2.imread(os.path.join(self.d, f'{iid}.jpg'), cv2.IMREAD_COLOR)
        self.c[iid] = im
        if len(self.c) > self.cap:
            self.c.popitem(last=False)
        return im


def ground_fn(poses):
    """Street level under a point, per reconstruction: inverse-distance mean of its 3 nearest cameras' street level."""
    by = defaultdict(list)
    for p in poses.values():
        by[p['cluster']].append((p['C'][0], p['C'][1], p['C'][2] - p['h_cam']))
    arr = {k: np.array(v) for k, v in by.items()}

    def g(cluster, xy):
        A = arr[cluster]
        dd = np.linalg.norm(A[None, :, :2] - xy[:, None, :], axis=2)
        j = np.argsort(dd, 1)[:, :3]
        w = 1.0 / (np.take_along_axis(dd, j, 1) + 0.5)
        return (A[j, 2] * w).sum(1) / w.sum(1)
    return g


def openings(W, cloud, step=0.5, min_pts=18):
    """Where the real street has no wall on this footprint edge (OSM closes part of an alley mouth, or a corner stands
    back): the reconstruction has next to no points on the edge's plane there. A real wall gives 30 to 400 points per
    half metre between 0.5 and 12 m up, even glass shop fronts (the floors above have plaster and windows); the air
    across an alley mouth gives under 15. An arch over a passage keeps its upper floors on the edge and stays a wall.
    Returns a bool per `step` bin and the bin edges."""
    xy, h = cloud
    rel = xy - W['a'][None]
    u = rel @ W['d']
    sd = rel @ W['n']
    k = (u > W['u0']) & (u < W['u1']) & (h > 0.5) & (h < 12) & (np.abs(sd) < 0.4)
    bins = np.linspace(W['u0'], W['u1'], max(1, round((W['u1'] - W['u0']) / step)) + 1)   # equal bins, no stub at the end
    on = np.histogram(u[k], bins)[0]
    op = on < min_pts * (bins[1] - bins[0]) / step
    sm = op.copy()   # a lone bin either way is noise
    for i in range(1, len(op) - 1):
        if op[i - 1] == op[i + 1] != op[i]:
            sm[i] = op[i - 1]
    return sm, bins


def bake_wall(W, poses, imgs, gnd, near, px, top, seq_pref, cloud=None):
    nu = int(round((W['u1'] - W['u0']) * px))
    nh = int(round(top * px))
    us = W['u0'] + (np.arange(nu) + 0.5) / px
    hs = top - (np.arange(nh) + 0.5) / px          # row 0 at the top
    XY = W['a'][None] + us[:, None] * W['d'][None]  # (nu, 2) on the wall line
    cols = np.arange(W['u0'] + COL / 2, W['u1'], COL)
    blk = blockers(W['poly'], near)
    samples, weights, ids, seqs = [], [], [], []
    for pid, P in poses.items():
        C = np.array(P['C'])
        # cheap reject: too far from the whole wall, or behind it
        seg = LineString([W['a'] + W['d'] * W['u0'], W['a'] + W['d'] * W['u1']])
        if seg.distance(Point(*C[:2])) > MAX_D or np.dot(C[:2] - (W['a'] + W['b']) / 2, W['n']) < -2:
            continue
        # visibility per column
        vis_c = np.array([not rays_blocked(C[:2], W['a'] + W['d'] * u + W['n'] * 0.06, blk) for u in cols])
        if not vis_c.any():
            continue
        vis_u = vis_c[np.clip(((us - W['u0']) / COL).astype(int), 0, len(cols) - 1)]
        g = gnd(P['cluster'], XY)                                          # street level under each column
        PZ = g[None, :] + hs[:, None]                                       # (nh, nu)
        D = np.stack([np.broadcast_to(XY[None, :, 0] - C[0], (nh, nu)),
                      np.broadcast_to(XY[None, :, 1] - C[1], (nh, nu)), PZ - C[2]], -1)
        dist = np.linalg.norm(D, axis=-1)
        cos = -(D[..., 0] * W['n'][0] + D[..., 1] * W['n'][1]) / dist
        lat = np.degrees(np.arcsin(D[..., 2] / dist))
        w = (np.clip(cos, 0, 1) / np.maximum(dist, 2.0)) ** 2
        ok = (cos > MIN_COS) & (dist < MAX_D) & (lat > -55) & (lat < 45) & vis_u[None, :]
        if not ok.any():
            continue
        R = np.array(P['R'])
        X = D @ R.T
        lon = np.arctan2(X[..., 0], X[..., 2])
        la = np.arctan2(-X[..., 1], np.hypot(X[..., 0], X[..., 2]))
        im = imgs.get(pid)
        Hh, Ww = im.shape[:2]
        mx = ((lon / (2 * np.pi) + 0.5) * Ww - 0.5).astype(np.float32)
        my = ((0.5 - la / np.pi) * Hh - 0.5).astype(np.float32)
        s = cv2.remap(im, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
        samples.append(s)
        weights.append(np.where(ok, w, 0).astype(np.float32))
        ids.append(pid)
        seqs.append(P['sequence'])
    if not samples:
        return None, []
    S = np.stack(samples).astype(np.float32) / 255.0      # (N, nh, nu, 3) BGR
    Wt = np.stack(weights)
    # one sequence leads: the newest with cover over 85% of the wall, else the one with the most cover
    cover = {}
    for sq in set(seqs):
        m = np.array([q == sq for q in seqs])
        cover[sq] = float((Wt[m].max(0) > 0).mean())
    newest = {sq: max(poses[i]['captured_at'] for i, q in zip(ids, seqs) if q == sq) for sq in cover}
    if seq_pref != 'auto' and seq_pref in cover:
        lead = seq_pref
    else:
        good = [sq for sq in cover if cover[sq] > 0.85]
        lead = max(good, key=lambda q: newest[q]) if good else max(cover, key=cover.get)
    Wt = Wt * np.array([1.0 if q == lead else 0.02 for q in seqs], np.float32)[:, None, None]
    gain = np.ones((len(ids), 3), np.float32)
    for it in range(2):
        Sg = S * gain[:, None, None, :]
        rgb, alpha, inl = merge(Sg, Wt)
        if it == 1:
            break
        for k in range(len(ids)):
            m = inl[k] & (alpha > 0)
            Y = rgb[..., 1]
            m &= (Y > 0.06) & (Y < 0.92)
            if m.sum() < 500:
                continue
            gain[k] = np.clip(np.median(rgb[m] / np.maximum(S[k][m], 1e-3), 0), 0.5, 2.0)
        gain /= np.exp(np.log(gain).mean(0))
    # photo consistency above head height (the rigs ride at 1.9 to 2.3 m, so nobody walking by reaches the wall there):
    # where the wall is real, the views agree; across an alley mouth OSM closes, each view sees a different depth
    band = (hs > 2.6) & (hs < 4.6)
    cons = np.median(merge.frac[band], 0)
    bake_wall.cons = cons
    gaps = []
    if cloud is not None:
        op, bins = openings(W, cloud)
        col = np.clip(np.searchsorted(bins, us) - 1, 0, len(op) - 1)
        alpha = alpha * (~op[col])[None, :]
        gaps = [[float(bins[i]), float(bins[i + 1])] for i in np.flatnonzero(op)]
    used = sorted({ids[k] for k in range(len(ids)) if (inl[k] & (Wt[k] > 0)).sum() > 200})
    out = np.dstack([np.clip(rgb * 255 + 0.5, 0, 255).astype(np.uint8), (alpha * 255).astype(np.uint8)])
    return out, dict(lead=lead, cover={k: round(v, 3) for k, v in cover.items()}, images=used, openings=gaps,
                     filled=round(float(alpha.mean()), 3))


def merge(S, Wt):
    """Robust per-texel merge: top-K by weight, weighted median luminance, weighted mean of the views near it."""
    N = S.shape[0]
    if N > K:
        cut = -np.partition(-Wt, K - 1, axis=0)[K - 1]
        Wt = np.where(Wt >= cut[None], Wt, 0)
    Y = S[..., 0] * 0.114 + S[..., 1] * 0.587 + S[..., 2] * 0.299
    order = np.argsort(Y, 0)
    Ys = np.take_along_axis(Y, order, 0)
    Ws = np.take_along_axis(Wt, order, 0)
    cw = np.cumsum(Ws, 0)
    tot = cw[-1]
    j = (cw < tot[None] * 0.5).sum(0).clip(0, N - 1)
    ymed = np.take_along_axis(Ys, j[None], 0)[0]
    inl = (np.abs(Y - ymed[None]) < 0.06 + 0.12 * ymed[None]) & (Wt > 0)
    wi = Wt * inl
    sw = wi.sum(0)
    rgb = (S * wi[..., None]).sum(0) / np.maximum(sw, 1e-12)[..., None]
    alpha = (sw > 0).astype(np.float32)
    merge.frac = sw / np.maximum(Wt.sum(0), 1e-12)   # how much of the views' weight agrees: low where the plane is wrong
    return rgb, alpha, inl


def sheet(view, results, path, width=2400):
    rows, y = [], 0
    for i, (W, tex, info) in enumerate(results):
        if tex is None:
            continue
        rgb = tex[..., :3].astype(np.float32)
        a = tex[..., 3:4].astype(np.float32) / 255
        chk = np.full_like(rgb, 255.0)
        chk[(np.indices(rgb.shape[:2]).sum(0) // 16) % 2 == 0] = 205
        im = (rgb * a + chk * (1 - a)).astype(np.uint8)
        s = min(1.0, width / im.shape[1])
        im = cv2.resize(im, (int(im.shape[1] * s), int(im.shape[0] * s)), interpolation=cv2.INTER_AREA)
        lab = np.full((28, im.shape[1], 3), 255, np.uint8)
        cv2.putText(lab, f"wall {i}  {W['u1'] - W['u0']:.1f} m  lead {info['lead'][:6]}  filled {info['filled']:.0%}  "
                    f"{len(info['images'])} images", (6, 20), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 0, 0), 1, cv2.LINE_AA)
        rows.append(np.vstack([lab, im]))
    wmax = max(r.shape[1] for r in rows)
    rows = [np.pad(r, ((0, 6), (0, wmax - r.shape[1]), (0, 0)), constant_values=255) for r in rows]
    cv2.imwrite(path, np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 88])


def main():
    A = args()
    view = A['view']
    d = os.path.join(SRC, view)
    poses = json.load(open(os.path.join(d, 'poses.json')))
    polys = footprints()
    _, _, hero = game_camera(view)
    near = [p for p in polys if p.distance(Point(*hero)) < 110]
    Ws = walls(view, polys)
    print(len(Ws), 'walls in view')
    imgs = Images(d)
    gnd = ground_fn(poses)
    pts = np.load(os.path.join(d, 'points.npy'))
    hgt = np.zeros(len(pts))
    for c in np.unique(pts[:, 3]):
        k = pts[:, 3] == c
        hgt[k] = pts[k, 2] - gnd(str(int(c)), pts[k, :2])
    cloud = (pts[:, :2], hgt)
    os.makedirs(os.path.join(d, 'tex'), exist_ok=True)
    results, man = [], []
    # walk the walls in order along the street so the image cache stays warm
    cam, fwd, _ = game_camera(view)
    Ws.sort(key=lambda W: float(np.dot((W['a'] + W['b']) / 2 - cam[:2], fwd[:2])))
    for i, W in enumerate(Ws):
        tex, info = bake_wall(W, poses, imgs, gnd, near, A['px'], A['top'], A['seq'], cloud)
        if tex is None:
            print(f'wall {i}: no photo sees it')
            results.append((W, None, None))
            continue
        cv2.imwrite(os.path.join(d, 'tex', f'{i}.png'), tex)
        print(f"wall {i}: {W['u1'] - W['u0']:.1f} m, lead {info['lead']}, filled {info['filled']:.0%}, "
              f"{len(info['images'])} images, openings {info['openings']}")
        results.append((W, tex, info))
        man.append(dict(n=i, a=W['a'].tolist(), b=W['b'].tolist(), normal=W['n'].tolist(), u0=W['u0'], u1=W['u1'],
                        top=A['top'], px=A['px'], tex=f'tex/{i}.png', lead=info['lead'], filled=info['filled'],
                        openings=info['openings'],
                        images=info['images']))
    credits = sorted({(poses[i]['creator'], poses[i]['sequence'][:8], int(poses[i]['captured_at']) // 31557600000 + 1970)
                      for m in man for i in m['images']})
    json.dump(dict(view=view, walls=man, credits=[dict(creator=c, sequence=s, year=y) for c, s, y in credits],
                   license='Mapillary images CC BY-SA 4.0'), open(os.path.join(d, 'manifest.json'), 'w'), indent=1)
    sheet(view, results, os.path.join(ROOT, 'blender', 'cache', f'phototex_{view}_sheet.jpg'))
    print('credits:', credits)


if __name__ == '__main__':
    main()
