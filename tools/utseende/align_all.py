"""Align the Mapillary SfM reconstructions behind the picked images to the city's street facades (OSM), the way
tools/phototex/align.py does it for one view, but for every cluster over the island.

    python3 -I tools/utseende/align_all.py

Per reconstruction: the points 0.6 to 5 m over the street near its cameras are fitted to the street walls of
city.json (not the slivers) with trimmed point-to-line ICP (align.py icp), rigid first, a similarity when it fits better. Rejected when the
scale is more than 6 % off, the turn over 5 degrees, under 200 wall points or the median residual over 0.35 m; then the image
keeps Mapillary's computed pose and is flagged. Camera height over the street from the points under each camera.
Out: src_assets/utseende/sfm/<cluster>.bin (downloads), src_assets/utseende/poses.json (per image: C, h_cam, R
world-to-camera in the plan frame, cluster, fit), src_assets/utseende/align_log.json.
"""
import json
import math
import os
import sys
import time
import urllib.request
import zlib
from concurrent.futures import ThreadPoolExecutor

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'phototex'))
import common as C  # noqa: E402
from align import icp, seg_dist, apply, rotvec  # noqa: E402


def main():
    meta = {m['id']: m for m in json.load(open(os.path.join(C.SRC, 'images_meta.json')))}
    pick = json.load(open(os.path.join(C.SRC, 'pick.json')))
    ids = sorted({i for v in pick.values() for p in v for i in p['images']})
    clusters = {}
    for i in ids:
        m = meta.get(i)
        if m and m.get('sfm_cluster'):
            clusters[m['sfm_cluster']['id']] = m['sfm_cluster'].get('url')
    d = os.path.join(C.SRC, 'sfm')
    os.makedirs(d, exist_ok=True)

    def dl(item):
        cid, url = item
        p = os.path.join(d, f'{cid}.bin')
        if os.path.exists(p):
            return os.path.getsize(p)
        if not url:
            return 0
        for k in range(3):
            try:
                b = urllib.request.urlopen(url, timeout=180).read()
                open(p, 'wb').write(b)
                return len(b)
            except Exception:  # noqa: BLE001
                time.sleep(2)
        return 0
    t = time.time()
    with ThreadPoolExecutor(8) as ex:
        tot = sum(ex.map(dl, clusters.items()))
    print(len(clusters), 'clusters,', round(tot / 1e6), 'MB', round(time.time() - t), 's', flush=True)

    cv = json.load(open(os.path.join(C.SRC, 'coverage.json')))
    walls = [w for w in cv['walls'] if w.get('bands') and w.get('hidden_share', 0) < 0.5 and w['length'] > 0.8]
    WA = np.array([w['a'] for w in walls])
    WB = np.array([w['b'] for w in walls])
    WM = (WA + WB) / 2
    byrot = {}
    for m in meta.values():
        if m.get('computed_rotation'):
            byrot[tuple(np.round(m['computed_rotation'], 6))] = m
    poses, log = {}, []
    for cid in clusters:
        p = os.path.join(d, f'{cid}.bin')
        if not os.path.exists(p) or os.path.getsize(p) == 0:
            continue
        try:
            rec = json.loads(zlib.decompress(open(p, 'rb').read()))[0]
        except Exception:  # noqa: BLE001
            log.append(dict(cluster=cid, status='unreadable'))
            continue
        ref = rec['reference_lla']
        o = np.array(C.ll2xy(ref['latitude'], ref['longitude']))
        shots = {}
        for key, sh in rec['shots'].items():
            R = rotvec(sh['rotation'])
            Cc = -R.T @ np.array(sh['translation'])
            shots[key] = (byrot.get(tuple(np.round(sh['rotation'], 6))), R, Cc)
        if not rec.get('points') or len(shots) < 3:
            log.append(dict(cluster=cid, status='small', shots=len(shots)))
            continue
        C_all = np.array([c for _, _, c in shots.values()])
        pts = np.array([q['coordinates'] for q in rec['points'].values()])
        near = np.min(np.linalg.norm(pts[:, None, :2] - C_all[None, ::max(1, len(C_all) // 200), :2], axis=2), 1) < 3.0
        zg = np.percentile(pts[near, 2], 5) if near.sum() > 100 else np.median(C_all[:, 2]) - 2.0
        wall = (pts[:, 2] > zg + 0.6) & (pts[:, 2] < zg + 5.0)
        P = pts[wall, :2] + o
        camxy = C_all[:, :2] + o
        # only wall points within 25 m of a camera of the cluster
        if len(P):
            sub = camxy[::max(1, len(camxy) // 300)]
            k = np.min(np.linalg.norm(P[:, None, :] - sub[None], axis=2), 1) < 25
            P = P[k]
        entry = dict(cluster=cid, shots=len(shots), wall_pts=int(len(P)))
        T = None
        if len(P) >= 200:
            if len(P) > 15000:
                P = P[np.random.default_rng(0).choice(len(P), 15000, replace=False)]
            lo, hi = P.min(0) - 30, P.max(0) + 30
            k = np.all((WM > lo) & (WM < hi), 1)
            segs = list(zip(WA[k], WB[k]))
            if len(segs) >= 4:
                try:
                    with np.errstate(all='ignore'):
                        T = icp(P, segs, scale=False)
                        T2 = icp(P, segs, scale=True)
                    if np.isfinite(T2['s']) and abs(T2['s'] - 1) <= 0.06 and T2['med'] < T['med'] - 0.02:
                        T = T2
                    if not np.isfinite(T['s']) or not np.isfinite(T['med']):
                        raise ValueError('diverged')
                except Exception:  # noqa: BLE001
                    T = dict(s=0.0, th=0.0, t=np.zeros(2), med=9.0, inl=0.0, c=P.mean(0))
                d0, _, _ = seg_dist(P, segs)
                entry.update(before_med=round(float(np.median(d0[d0 < 3])), 3) if (d0 < 3).any() else None,
                             shift=[round(float(v), 2) for v in T['t']], turn_deg=round(math.degrees(T['th']), 2),
                             scale=round(T['s'], 4), med=round(T['med'], 3), inl=round(T['inl'], 3))
                if abs(T['s'] - 1) > 0.06 or abs(math.degrees(T['th'])) > 5 or T['med'] > 0.35:
                    entry['status'] = 'rejected'
                    T = None
                else:
                    entry['status'] = 'aligned'
        else:
            entry['status'] = 'few points'
        log.append(entry)
        # camera height over the street
        hs = []
        for Cc in C_all[::max(1, len(C_all) // 60)]:
            q = pts[(np.linalg.norm(pts[:, :2] - Cc[:2], axis=1) < 2.5) & (pts[:, 2] < Cc[2] - 0.8), 2]
            if len(q) > 20:
                hs.append(Cc[2] - np.percentile(q, 10))
        h_cam = float(np.median(hs)) if hs else None
        th = T['th'] if T else 0.0
        Rz = np.array([[math.cos(th), -math.sin(th), 0], [math.sin(th), math.cos(th), 0], [0, 0, 1]])
        for key, (m, R, Cc) in shots.items():
            if m is None or m['id'] not in ids:
                continue
            xy = apply(T, (Cc[:2] + o)[None])[0] if T else Cc[:2] + o
            poses[m['id']] = dict(C=[float(xy[0]), float(xy[1])], h_cam=round(h_cam * (T['s'] if T else 1), 3) if h_cam else None,
                                  R=(R @ Rz.T).tolist(), cluster=cid, aligned=T is not None)
    json.dump(poses, open(os.path.join(C.SRC, 'poses.json'), 'w'))
    json.dump(log, open(os.path.join(C.SRC, 'align_log.json'), 'w'), indent=0)
    from collections import Counter
    print(Counter(e['status'] for e in log))
    print(len(poses), 'of', len(ids), 'picked images posed from their reconstruction,',
          sum(1 for p in poses.values() if p['aligned']), 'aligned to OSM')
    al = [e for e in log if e['status'] == 'aligned']
    if al:
        print('shift median', np.median([math.hypot(*e['shift']) for e in al]), 'residual median', np.median([e['med'] for e in al]))


if __name__ == '__main__':
    main()
