"""Place the picked Mapillary images on the city's walls: each SfM reconstruction (or each 40 m group of its cameras)
fitted to the OSM street facades of city.json, with a global search first (docs/stan-fasader.md).

    python3 -I tools/phototex/city_align.py

Why a global search (the m6 error): tools/phototex/align.py and tools/utseende/align_all.py start the trimmed
point-to-line ICP from Mapillary's GPS placement. Along a nearly straight street the walls fit equally well wherever
the reconstruction slides, the alley mouths are the only evidence, and the trimmed ICP throws exactly those points
away (they are far from any wall). The provsträcka's photos sat about 6 m too far NNW for that reason
(tools/slice/check_photo_shift.py, docs/slice-karta.md). Here the score is the share of wall points (0.6 to 5 m over
the street) within 0.3 m of a facade, which an alley mouth does lower; it is searched over shifts of +-10 m (0.4 m
steps) and turns of +-3 degrees on a distance field of the facades, refined to 0.1 m and 0.25 degrees, and ICP only
polishes. A tie within 0.5 percentage points goes to the smaller shift (the GPS is the prior).

Accepted when the share is 40 % or more, scale stays 1 (rigid) and the median residual of the inliers is under 0.25 m.
Rejected groups keep no pose: their images are not baked.

In:  src_assets/phototex_city/select.json, img/ and sfm/ (city_fetch.py), coverage.json, city.json.
Out: src_assets/phototex_city/poses.json (per image: C [x, y, z], h_cam, R world-to-camera in the plan frame, the
     camera model, group, aligned), points.npy (x, y, height over the street, group number) for the alley-mouth test in
     the bake, align_log.json.
"""
import json
import math
import os
import sys
import time
import zlib

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import city_common as CC  # noqa: E402
from align import icp, seg_dist  # noqa: E402
from city_fetch import sfm_path  # noqa: E402

GRID = 0.1
TOL = 0.3
GROUP_R = 40.0


def facade_segments():
    cov = CC.load_json(os.path.join(CC.UT, 'coverage.json'))['walls']
    A, B = [], []
    for w in cov:
        if w.get('hidden_share', 0) >= 0.5 or w['length'] < 0.5:
            continue
        A.append(w['a'])
        B.append(w['b'])
    return np.array(A, float), np.array(B, float)


def dist_field(A, B, lo, hi):
    """Distance in metres to the nearest facade on a GRID raster over [lo, hi]."""
    nx, ny = int((hi[0] - lo[0]) / GRID) + 1, int((hi[1] - lo[1]) / GRID) + 1
    occ = np.ones((ny, nx), bool)
    for a, b in zip(A, B):
        L = np.linalg.norm(b - a)
        k = max(2, int(L / (GRID * 0.5)))
        t = np.linspace(0, 1, k)
        P = a[None] + t[:, None] * (b - a)[None]
        ix = np.round((P[:, 0] - lo[0]) / GRID).astype(int)
        iy = np.round((P[:, 1] - lo[1]) / GRID).astype(int)
        m = (ix >= 0) & (ix < nx) & (iy >= 0) & (iy < ny)
        occ[iy[m], ix[m]] = False
    return ndimage.distance_transform_edt(occ) * GRID


def score(DF, lo, P, c, th, ts):
    """Share of points within TOL of a facade, for each shift in ts (k, 2), one turn th about c."""
    R = np.array([[math.cos(th), -math.sin(th)], [math.sin(th), math.cos(th)]])
    Q = (P - c) @ R.T + c                                     # (n, 2)
    out = np.empty(len(ts))
    ny, nx = DF.shape
    for k0 in range(0, len(ts), 256):
        T = ts[k0:k0 + 256]
        X = Q[None, :, :] + T[:, None, :]
        ix = np.clip(np.round((X[..., 0] - lo[0]) / GRID).astype(int), 0, nx - 1)
        iy = np.clip(np.round((X[..., 1] - lo[1]) / GRID).astype(int), 0, ny - 1)
        out[k0:k0 + 256] = (DF[iy, ix] < TOL).mean(1)
    return out


def global_fit(P, DF, lo):
    c = P.mean(0)
    best = (-1, 0.0, np.zeros(2))
    g = np.arange(-10.0, 10.0001, 0.4)
    ts = np.stack(np.meshgrid(g, g), -1).reshape(-1, 2)
    res = []
    for thd in np.arange(-3, 3.01, 1.0):
        s = score(DF, lo, P, c, math.radians(thd), ts)
        res.append((thd, s))
        k = int(np.argmax(s))
        if s[k] > best[0]:
            best = (float(s[k]), math.radians(thd), ts[k])
    # refine
    g2 = np.arange(-0.6, 0.6001, 0.1)
    ts2 = np.stack(np.meshgrid(g2, g2), -1).reshape(-1, 2)
    b0 = best
    for thd in np.arange(math.degrees(b0[1]) - 0.75, math.degrees(b0[1]) + 0.76, 0.25):
        s = score(DF, lo, P, c, math.radians(thd), b0[2][None] + ts2)
        k = int(np.argmax(s))
        if s[k] > best[0]:
            best = (float(s[k]), math.radians(thd), (b0[2][None] + ts2)[k])
    # the prior: among shifts within 0.5 points of the best (any turn on the coarse grid), the smallest
    near0 = []
    for thd, s in res:
        k = np.nonzero(s >= best[0] - 0.005)[0]
        for kk in k:
            near0.append((float(np.linalg.norm(ts[kk])), thd, ts[kk], float(s[kk])))
    # how sharp is the peak: the best share at least 3 m away from the chosen shift
    allts = np.concatenate([ts for _ in res])
    alls = np.concatenate([s for _, s in res])
    far = np.linalg.norm(allts - best[2][None], axis=1) > 3.0
    second = float(alls[far].max()) if far.any() else 0.0
    return dict(c=c, th=best[1], t=np.asarray(best[2], float), share=best[0], second=second,
                tie_smallest=min(near0, key=lambda q: q[0])[:2] if near0 else None)


def apply2(T, P):
    R = np.array([[math.cos(T['th']), -math.sin(T['th'])], [math.sin(T['th']), math.cos(T['th'])]])
    return (P - T['c']) @ R.T * T.get('s', 1.0) + T['c'] + T['t']


def main():
    t_all = time.time()
    sel = CC.load_json(os.path.join(CC.SRC, 'select.json'))
    meta = CC.load_json(os.path.join(CC.UT, 'images_meta.json'))
    byrot = {}
    for m in meta:
        if m.get('computed_rotation'):
            byrot[tuple(np.round(m['computed_rotation'], 6))] = str(m['id'])
    A, B = facade_segments()
    want = sel['images']
    by_cluster = {}
    for i, m in want.items():
        by_cluster.setdefault(m['cluster'], []).append(i)
    poses, log, clouds = {}, [], []
    gno = 0
    for cid, ids in sorted(by_cluster.items()):
        p = sfm_path(cid)
        if not os.path.exists(p):
            log.append(dict(cluster=cid, status='no reconstruction'))
            continue
        with open(p, 'rb') as f:
            rec = json.loads(zlib.decompress(f.read()))[0]
        ref = rec['reference_lla']
        o = np.array(CC.ll2xy(ref['latitude'], ref['longitude']))
        shots = {}
        for key, sh in rec['shots'].items():
            R = CC.rotvec(sh['rotation'])
            Cc = -R.T @ np.array(sh['translation'])
            shots[key] = (byrot.get(tuple(np.round(sh['rotation'], 6))), R, Cc)
        if not rec.get('points') or len(shots) < 3:
            log.append(dict(cluster=cid, status='small', shots=len(shots)))
            continue
        C_all = np.array([c for _, _, c in shots.values()])
        pts = np.array([q['coordinates'] for q in rec['points'].values()])
        # camera height over the street, cluster median (the rigs ride at a near constant height)
        hs = []
        for Cc in C_all[::max(1, len(C_all) // 80)]:
            q = pts[(np.linalg.norm(pts[:, :2] - Cc[:2], axis=1) < 2.5) & (pts[:, 2] < Cc[2] - 0.8), 2]
            if len(q) > 20:
                hs.append(Cc[2] - np.percentile(q, 10))
        h_cam = float(np.median(hs)) if hs else 2.0
        # street level under every point: the nearest camera's height minus h_cam (follows Kåkbrinken's slope)
        ctree = cKDTree(C_all[:, :2])
        _, ci = ctree.query(pts[:, :2])
        hag = pts[:, 2] - (C_all[ci, 2] - h_cam)
        found = {sid: k for k, (sid, _, _) in shots.items() if sid in want}
        if not found:
            log.append(dict(cluster=cid, status='picked images not in the reconstruction', images=len(ids)))
            continue
        # groups of the picked cameras, 40 m across at most: one fit each (an SfM model of the whole old town drifts)
        keys = list(found.values())
        CXY = np.array([shots[k][2][:2] for k in keys])
        left = list(range(len(keys)))
        groups = []
        while left:
            seed = left[0]
            mem = [k for k in left if np.linalg.norm(CXY[k] - CXY[seed]) < GROUP_R]
            groups.append([keys[k] for k in mem])
            left = [k for k in left if k not in mem]
        for gkeys in groups:
            gno += 1
            GC = np.array([shots[k][2][:2] for k in gkeys])
            sub = (np.min(np.linalg.norm(pts[:, None, :2] - GC[None, :, :], axis=2), 1) < 30)
            wall = sub & (hag > 0.6) & (hag < 5.0)
            P = pts[wall, :2] + o
            entry = dict(cluster=cid, group=gno, images=len(gkeys), wall_pts=int(len(P)), h_cam=round(h_cam, 3))
            T = None
            if len(P) >= 300:
                rng = np.random.default_rng(gno)
                Ps = P[rng.choice(len(P), min(len(P), 4000), replace=False)]
                lo, hi = Ps.min(0) - 14, Ps.max(0) + 14
                k = np.all((A > lo - 30) & (A < hi + 30), 1) | np.all((B > lo - 30) & (B < hi + 30), 1)
                DF = dist_field(A[k], B[k], lo, hi)
                s0 = float(score(DF, lo, Ps, Ps.mean(0), 0.0, np.zeros((1, 2)))[0])
                G = global_fit(Ps, DF, lo)
                # polish with trimmed ICP from the global solution (rigid), keep it only if the share holds
                segs = list(zip(A[k], B[k]))
                Pg = apply2(G, Ps)
                with np.errstate(all='ignore'):
                    T2 = icp(Pg, segs, iters=30, trim=(0.6, 0.35), scale=False)
                Tc = dict(c=G['c'], th=G['th'], t=G['t'], s=1.0)

                def compose(Tc, T2, X):
                    return apply2(dict(c=T2['c'], th=T2['th'], t=T2['t'], s=1.0), apply2(Tc, X))
                s_icp = float(score(DF, lo, compose(Tc, T2, Ps), 0, 0.0, np.zeros((1, 2)))[0]) if np.isfinite(T2['th']) else -1
                use_icp = s_icp >= G['share'] - 0.005
                fin = (lambda X: compose(Tc, T2, X)) if use_icp else (lambda X: apply2(Tc, X))
                Pf = fin(Ps)
                d, _, _ = seg_dist(Pf, segs)
                med = float(np.median(d[d < TOL])) if (d < TOL).any() else 9.0
                share = float((d < TOL).mean())
                # the old way for comparison: ICP from the GPS placement (tools/utseende/align_all.py)
                with np.errstate(all='ignore'):
                    T_old = icp(Ps, segs, scale=False)
                old = apply2(dict(c=T_old['c'], th=T_old['th'], t=T_old['t'], s=1.0), Ps)
                shift_vs_old = (Pf - old).mean(0)
                th_tot = G['th'] + (T2['th'] if use_icp else 0.0)
                entry.update(share_gps=round(s0, 3), share=round(share, 3), second_peak=round(G['second'], 3),
                             shift=[round(float(v), 2) for v in (Pf - Ps).mean(0)], turn_deg=round(math.degrees(th_tot), 2),
                             med=round(med, 3), icp_polish=bool(use_icp),
                             vs_old_icp=[round(float(v), 2) for v in shift_vs_old],
                             vs_old_m=round(float(np.linalg.norm(shift_vs_old)), 2))
                if share >= 0.40 and med < 0.25:
                    entry['status'] = 'aligned'
                    T = fin
                else:
                    entry['status'] = 'rejected'
            else:
                entry['status'] = 'few points'
            log.append(entry)
            print(json.dumps(entry), flush=True)
            if T is None:
                continue
            th = math.radians(entry['turn_deg'])
            Rz = np.array([[math.cos(th), -math.sin(th), 0], [math.sin(th), math.cos(th), 0], [0, 0, 1]])
            for key in gkeys:
                sid, R, Cc = shots[key]
                m = want[sid]
                xy = T((Cc[:2] + o)[None])[0]
                poses[sid] = dict(C=[float(xy[0]), float(xy[1]), float(Cc[2])], h_cam=round(h_cam, 3), R=(R @ Rz.T).tolist(),
                                  group=gno, cluster=cid, kind=m['kind'], W=m['W'], H=m['H'], f=m['f'], k1=m['k1'], k2=m['k2'],
                                  t=m['t'], seq=m['seq'], creator=m['creator'], aligned=True)
            # the cameras of the whole group (for the street level under a wall) and the cloud for the alley-mouth test
            allc = np.array([c for _, _, c in shots.values()])
            near = np.min(np.linalg.norm(allc[:, None, :2] - GC[None], axis=2), 1) < 45
            for key, (sid, R, Cc) in shots.items():
                if near[list(shots).index(key)] and (sid not in poses):
                    xy = T((Cc[:2] + o)[None])[0]
                    poses.setdefault('_cams', {}).setdefault(str(gno), []).append([float(xy[0]), float(xy[1]), float(Cc[2])])
            for sid in [s for s in found if s in poses and poses[s]['group'] == gno]:
                poses.setdefault('_cams', {}).setdefault(str(gno), []).append(poses[sid]['C'])
            k = sub & (hag > 0.3) & (hag < 12)
            xy = T(pts[k, :2] + o)
            clouds.append(np.column_stack([xy, hag[k], np.full(k.sum(), gno)]).astype(np.float32))
    with open(os.path.join(CC.SRC, 'poses.json'), 'w') as f:
        json.dump(poses, f)
    np.save(os.path.join(CC.SRC, 'points.npy'), np.vstack(clouds) if clouds else np.zeros((0, 4), np.float32))
    with open(os.path.join(CC.SRC, 'align_log.json'), 'w') as f:
        json.dump(log, f, indent=0)
    from collections import Counter
    print(Counter(e['status'] for e in log), len([k for k in poses if not k.startswith('_')]), 'of', len(want), 'images posed',
          f'{time.time() - t_all:.0f} s')


if __name__ == '__main__':
    main()
