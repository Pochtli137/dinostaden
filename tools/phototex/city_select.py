"""Pick the Mapillary images to bake the ground floors of some city tiles from (docs/stan-fasader.md).

    python3 -I tools/phototex/city_select.py t-1_0,t-2_0,t2_1 [--min-photo 0.3]

Walls: the street facades (coverage.json, same index as city.json walls) of the houses in the tiles, not slivers between
two footprints (hidden_share < 0.5), at least 1 m long, with at least --min-photo of their ground-floor cells (0 to
4.8 m) in class 'photo' (3 views, 50 px/m; tools/utseende/coverage.py).

Per wall and image (Mapillary's computed pose, perspective or 360, fisheye left out): the ground-floor cells the image
sees (in front of the wall, under 70 degrees from its normal, no footprint in between, in the frame, 40 px/m or more).
One sequence leads per wall, as in bake.py: the newest whose images see 60 % of the wall's cells at least twice; houses
with a shop take no sequence from before 2020 (the shops change, docs/stan-utseende.md rule 2). The wall keeps the lead's
12 best images and the 4 best others to fill holes.

Out: src_assets/phototex_city/select.json (walls with their images, the images' meta).
"""
import json
import math
import os
import sys
import time
from collections import defaultdict

import numpy as np
import shapely
from shapely.geometry import LineString, Polygon
from shapely.strtree import STRtree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import city_common as CC  # noqa: E402

MAX_D = 22.0
MIN_COS = math.cos(math.radians(70))
MIN_PX = 40.0
CAM_H = 2.0
LEAD_N, FILL_N = 12, 4


def cam_of(m):
    lon, lat = m['computed_geometry']['coordinates']
    x, y = CC.ll2xy(lat, lon)
    ct = m['camera_type']
    cp = m.get('camera_parameters') or [0.8, 0, 0]
    return dict(id=str(m['id']), C=np.array([x, y, CAM_H]), R=CC.rotvec(m['computed_rotation']),
                kind='pano' if ct in ('spherical', 'equirectangular') else 'persp', W=m['width'], H=m['height'],
                f=cp[0] or 0.8, k1=cp[1] if len(cp) > 1 else 0.0, k2=cp[2] if len(cp) > 2 else 0.0,
                t=m['captured_at'], seq=m['sequence'], creator=(m.get('creator') or {}).get('username'),
                cluster=m['sfm_cluster']['id'])


def main():
    argv = [a for a in sys.argv[1:]]
    tiles = argv[0].split(',') if argv and not argv[0].startswith('--') else ['t-1_0', 't-2_0', 't2_1']
    min_photo = float(argv[argv.index('--min-photo') + 1]) if '--min-photo' in argv else 0.3
    t0 = time.time()
    houses = CC.load_json(os.path.join(CC.UT, 'houses.json'))['houses']
    cov = CC.load_json(os.path.join(CC.UT, 'coverage.json'))['walls']
    plan = CC.load_json(CC.PLAN)
    fps = {int(k): Polygon(v).buffer(0) for k, v in plan['footprints'].items() if len(v) >= 3}
    fp_ids = list(fps)
    tree = STRtree([fps[k] for k in fp_ids])
    hs = {h['id']: h for h in houses if h['tile'] in tiles}
    walls = []
    for w in cov:
        h = hs.get(w['house'])
        if h is None or not w.get('bands') or w.get('hidden_share', 0) >= 0.5 or w['length'] < 1.0:
            continue
        cls = [c for bi in CC.GF_BANDS if bi < len(w['class']) for c in w['class'][bi]]
        good = sum(1 for c in cls if c == 2) / max(1, sum(1 for c in cls if c >= 0))
        if good < min_photo:
            continue
        a, b, d, n, L = CC.wall_frame(w['a'], w['b'], fps.get(w['house']))
        walls.append(dict(i=w['i'], house=w['house'], tile=h['tile'], a=a, b=b, d=d, n=n, L=L, photo_share=round(good, 3),
                          shop=bool(h.get('shops'))))
    print(len(walls), 'walls in', tiles, 'with photo cover', flush=True)
    meta = CC.load_json(os.path.join(CC.UT, 'images_meta.json'))
    cams = []
    for m in meta:
        if not (m.get('computed_rotation') and m.get('sfm_cluster') and m.get('computed_geometry') and m.get('width')):
            continue
        if m.get('camera_type') not in ('perspective', 'spherical', 'equirectangular'):
            continue
        cams.append(cam_of(m))
    CXY = np.array([c['C'][:2] for c in cams])
    ctree = STRtree(shapely.points(CXY))
    by_id = {}
    for W in walls:
        nu = max(1, int(round(W['L'] / 1.0)))
        us = (np.arange(nu) + 0.5) * W['L'] / nu
        P2 = W['a'][None] + us[:, None] * W['d'][None]
        hz = np.array([1.3, 3.7])
        cand = ctree.query(LineString([W['a'], W['b']]).buffer(MAX_D))
        seen = {}
        for k in cand:
            c = cams[k]
            V = P2 - c['C'][None, :2]
            dh = np.linalg.norm(V, axis=1)
            front = (-(V @ W['n'])) > 0.3
            okc = front & (dh < MAX_D)
            if not okc.any():
                continue
            cols = np.nonzero(okc)[0]
            segs = shapely.linestrings(np.stack([np.broadcast_to(c['C'][:2], (len(cols), 2)), P2[cols] + W['n'] * 0.15], 1))
            hit = tree.query(segs, predicate='intersects')
            blocked = np.zeros(len(cols), bool)
            for si, fi in zip(*hit):
                if fp_ids[fi] != W['house'] or True:
                    # the wall's own house is touched only at the wall: shrink test
                    if fp_ids[fi] == W['house'] and not fps[W['house']].buffer(-0.12).intersects(segs[si]):
                        continue
                    blocked[si] = True
            cols = cols[~blocked]
            if not len(cols):
                continue
            X = np.concatenate([np.column_stack([P2[cols], np.full(len(cols), z)]) for z in hz])
            px, py, ok = CC.project(c, X)
            D = X - c['C']
            dist = np.linalg.norm(D, axis=1)
            cos = -(D[:, :2] @ W['n']) / dist
            pxm = CC.px_per_m(c, dist) * np.sqrt(np.clip(cos, 0, 1))
            g = ok & (cos > MIN_COS) & (pxm >= MIN_PX)
            if not g.any():
                continue
            cells = set((np.tile(cols, len(hz)) * 2 + np.repeat(np.arange(len(hz)), len(cols)))[g].tolist())
            seen[c['id']] = (cells, float((pxm[g] * cos[g]).sum()))
            by_id[c['id']] = c
        ncell = nu * 2
        per_seq = defaultdict(list)
        for iid, (cells, sc) in seen.items():
            per_seq[by_id[iid]['seq']].append(iid)
        info = {}
        for sq, ids in per_seq.items():
            cnt = defaultdict(int)
            for iid in ids:
                for cl in seen[iid][0]:
                    cnt[cl] += 1
            newest = max(by_id[i]['t'] for i in ids)
            year = int(newest // 1000 // 31557600 + 1970)
            info[sq] = dict(cover=sum(1 for v in cnt.values() if v >= 2) / ncell, newest=newest, year=year, n=len(ids))
        allowed = {sq: v for sq, v in info.items() if not (W['shop'] and v['year'] < 2020)} or info
        good = [sq for sq, v in allowed.items() if v['cover'] >= 0.6]
        if not allowed:
            W['images'] = []
            continue
        lead = max(good, key=lambda q: allowed[q]['newest']) if good else max(allowed, key=lambda q: allowed[q]['cover'])
        lead_ids = sorted(per_seq[lead], key=lambda i: -seen[i][1])[:LEAD_N]
        others = sorted([i for sq, ids in per_seq.items() if sq != lead and sq in allowed for i in ids], key=lambda i: -seen[i][1])[:FILL_N]
        W['lead'] = lead
        W['lead_info'] = {k: (round(v, 3) if isinstance(v, float) else v) for k, v in allowed[lead].items()}
        W['images'] = lead_ids + others
    used = sorted({i for W in walls for i in W.get('images', [])})
    out = dict(tiles=tiles, built=time.strftime('%Y-%m-%d %H:%M'),
               walls=[dict(i=W['i'], house=W['house'], tile=W['tile'], a=W['a'].round(3).tolist(), b=W['b'].round(3).tolist(),
                           normal=W['n'].round(5).tolist(), length=round(W['L'], 3), photo_share=W['photo_share'], shop=W['shop'],
                           lead=W.get('lead'), lead_info=W.get('lead_info'), images=W.get('images', [])) for W in walls],
               images={i: dict(kind=by_id[i]['kind'], W=by_id[i]['W'], H=by_id[i]['H'], f=by_id[i]['f'], k1=by_id[i]['k1'],
                               k2=by_id[i]['k2'], t=by_id[i]['t'], seq=by_id[i]['seq'], creator=by_id[i]['creator'],
                               cluster=by_id[i]['cluster']) for i in used})
    os.makedirs(CC.SRC, exist_ok=True)
    with open(os.path.join(CC.SRC, 'select.json'), 'w') as f:
        json.dump(out, f, indent=0)
    kinds = defaultdict(int)
    for i in used:
        kinds[by_id[i]['kind']] += 1
    print(len([W for W in walls if W.get('images')]), 'walls with images,', len(used), 'images', dict(kinds),
          len({by_id[i]['cluster'] for i in used}), 'clusters,', f'{time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
