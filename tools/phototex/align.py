"""Align Mapillary's SfM reconstructions to the OSM footprints, so the photos land on the right walls.

    python3 -I tools/phototex/align.py [view]

Mapillary places each reconstruction by the cameras' GPS, which in Gamla stan's narrow streets is metres off. The
reconstruction itself is rigid and accurate, so one 2D similarity per cluster (shift, turn, scale) fixes it: the
cluster's points on the walls (0.6 to 5 m above the street) are fitted to the street-facing footprint edges by
trimmed ICP, point to line. The footprints are the external judge here: they come from OSM, not from the photos.

In:  src_assets/gamla-stan/phototex/<view>/meta.json, phototex/sfm/<cluster>.bin (fetch.py), OSM footprints.
Out: src_assets/gamla-stan/phototex/<view>/poses.json (per image: camera centre and world-to-camera rotation in the
     local frame, x east, y north, z up from the street) and blender/cache/phototex_<view>_align.png (plan, before
     and after).
"""
import json
import math
import os
import sys
import zlib

import numpy as np
from PIL import Image, ImageDraw
from shapely.geometry import Polygon, Point
from shapely.strtree import STRtree

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'pilot'))
import views as PV  # noqa: E402

SRC = os.path.join(ROOT, 'src_assets', 'gamla-stan')
MIN_SHOTS = 5   # smaller clusters (most of 2016) have too few points to trust their poses


def rotvec(r):
    """Angle-axis to a rotation matrix (Rodrigues)."""
    r = np.asarray(r, float)
    t = np.linalg.norm(r)
    if t < 1e-12:
        return np.eye(3)
    k = r / t
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + math.sin(t) * K + (1 - math.cos(t)) * K @ K


def footprints():
    g = json.load(open(os.path.join(SRC, 'osm_stadsholmen_buildings.geojson')))
    polys = []
    for f in g['features']:
        if 'building:part' in f['properties']:
            continue
        p = Polygon([PV.ll2xy(la, lo) for lo, la in f['geometry']['coordinates'][0]])
        p = p if p.is_valid else p.buffer(0)
        if p.area > 2:
            polys.append(p)
    return polys


def street_edges(polys, centre, radius):
    """Footprint edges near `centre` that are not shared with a neighbour (a party wall has a footprint on its far side)."""
    cx, cy = centre
    near = [p for p in polys if p.distance(Point(cx, cy)) < radius]
    out = []
    for p in near:
        c = list(p.exterior.coords)
        for a, b in zip(c, c[1:]):
            a, b = np.array(a), np.array(b)
            L = np.linalg.norm(b - a)
            if L < 0.8:
                continue
            mid = (a + b) / 2
            n = np.array([(b - a)[1], -(b - a)[0]]) / L
            if not p.contains(Point(*(mid + n * 0.3))):
                outside = Point(*(mid + n * 0.4))
            else:
                outside = Point(*(mid - n * 0.4))
            if any(q.contains(outside) for q in near if q is not p):
                continue
            out.append((a, b))
    return out


def seg_dist(P, segs):
    """Nearest point on any segment for each point: returns (dist, foot, normal)."""
    A = np.array([s[0] for s in segs])
    B = np.array([s[1] for s in segs])
    D = B - A
    L2 = (D ** 2).sum(1)
    t = np.clip(((P[:, None, :] - A[None]) * D[None]).sum(2) / L2[None], 0, 1)
    F = A[None] + t[..., None] * D[None]
    d = np.linalg.norm(P[:, None, :] - F, axis=2)
    j = d.argmin(1)
    i = np.arange(len(P))
    Dn = D[j] / np.sqrt(L2[j])[:, None]
    nrm = np.stack([Dn[:, 1], -Dn[:, 0]], 1)
    return d[i, j], F[i, j], nrm


def icp(P, segs, iters=60, trim=(2.5, 0.6), scale=True):
    """Trimmed point-to-line ICP for a 2D similarity about the points' centroid."""
    c = P.mean(0)
    s, th, t = 1.0, 0.0, np.zeros(2)
    for it in range(iters):
        R = np.array([[math.cos(th), -math.sin(th)], [math.sin(th), math.cos(th)]])
        Q = (P - c) @ R.T * s + c + t
        d, F, N = seg_dist(Q, segs)
        lim = trim[0] + (trim[1] - trim[0]) * min(1, it / (iters * 0.6))
        k = d < lim
        if k.sum() < 50:
            break
        # linearise: residual r = n·(Q - F); unknowns dtx, dty, dth, ds (about c)
        q = Q[k] - c - t
        J = np.stack([N[k, 0], N[k, 1], (N[k] * np.stack([-q[:, 1], q[:, 0]], 1)).sum(1),
                      (N[k] * q).sum(1) / s], 1)
        if not scale:
            J = J[:, :3]
        r = (N[k] * (Q[k] - F[k])).sum(1)
        x = np.linalg.lstsq(J, -r, rcond=None)[0]
        t += x[:2]
        th += x[2]
        if scale:
            s *= 1 + x[3] / s
    d, _, _ = seg_dist((P - c) @ np.array([[math.cos(th), -math.sin(th)], [math.sin(th), math.cos(th)]]).T * s + c + t, segs)
    return dict(c=c, s=s, th=th, t=t, inl=float((d < 0.4).mean()), med=float(np.median(d[d < 1.0])))


def apply(T, P):
    R = np.array([[math.cos(T['th']), -math.sin(T['th'])], [math.sin(T['th']), math.cos(T['th'])]])
    return (P - T['c']) @ R.T * T['s'] + T['c'] + T['t']


def main():
    view = sys.argv[1] if len(sys.argv) > 1 else 'vasterlanggatan'
    d = os.path.join(SRC, 'phototex', view)
    meta = json.load(open(os.path.join(d, 'meta.json')))
    byrot = {tuple(np.round(m['computed_rotation'], 6)): m for m in meta}
    polys = footprints()
    v = PV.VIEWS[view]
    hero = np.array(v['hero'])
    segs = street_edges(polys, hero, 110)
    poses, plot, cloud = {}, [], []
    for cid in sorted({m['sfm_cluster']['id'] for m in meta}):
        rec = json.loads(zlib.decompress(open(os.path.join(SRC, 'phototex', 'sfm', f'{cid}.bin'), 'rb').read()))[0]
        if len(rec['shots']) < MIN_SHOTS:
            continue
        ref = rec['reference_lla']
        o = np.array(PV.ll2xy(ref['latitude'], ref['longitude']))
        shots = {}
        for key, sh in rec['shots'].items():
            m = byrot.get(tuple(np.round(sh['rotation'], 6)))
            R = rotvec(sh['rotation'])
            C = -R.T @ np.array(sh['translation'])
            shots[key] = (m, R, C)
        C_all = np.array([C for _, _, C in shots.values()])
        pts = np.array([p['coordinates'] for p in rec['points'].values()])
        col = np.array([p['color'] for p in rec['points'].values()])
        # the street: cameras ride 1.5 to 2.5 m up; take the ground as the 5th percentile of points within 3 m of a camera
        near = np.min(np.linalg.norm(pts[:, None, :2] - C_all[None, :, :2], axis=2), 1) < 3.0
        zg = np.percentile(pts[near, 2], 5) if near.sum() > 100 else np.median(C_all[:, 2]) - 2.0
        wall = (pts[:, 2] > zg + 0.6) & (pts[:, 2] < zg + 5.0)
        P = pts[wall, :2] + o
        # only the part of the cluster near this view
        keep = np.linalg.norm(P - hero, axis=1) < 90
        P = P[keep]
        if len(P) < 200:
            continue
        if len(P) > 15000:   # ICP cost is points x segments; 15k points fit a few hundred metres of wall
            P = P[np.random.default_rng(0).choice(len(P), 15000, replace=False)]
        T = icp(P, segs)
        if abs(T['s'] - 1) > 0.06 or abs(math.degrees(T['th'])) > 3:
            print(f"cluster {cid}: fit rejected (scale {T['s']:.3f}, turn {math.degrees(T['th']):+.2f}°)")
            continue
        # the camera's height above the street under it: points within 2.5 m horizontally and 0.8 m or more below the
        # camera, 10th percentile, then the cluster median (the rig rides at a near-constant height; the street slopes)
        hs = []
        for C in C_all:
            q = pts[(np.linalg.norm(pts[:, :2] - C[:2], axis=1) < 2.5) & (pts[:, 2] < C[2] - 0.8), 2]
            if len(q) > 20:
                hs.append(C[2] - np.percentile(q, 10))
        h_cam = float(np.median(hs)) if hs else 2.0
        T0 = dict(c=T['c'], s=1.0, th=0.0, t=np.zeros(2))
        d0, _, _ = seg_dist(P, segs)
        print(f"cluster {cid}: {len(rec['shots'])} shots, {len(P)} wall points, street z {zg:.2f}, camera {h_cam:.2f} m up; "
              f"before median {np.median(d0[d0 < 3]):.2f} m, inliers<0.4 {float((d0 < 0.4).mean()):.0%}; after shift "
              f"{T['t'][0]:+.2f},{T['t'][1]:+.2f} m, turn {math.degrees(T['th']):+.2f}°, scale {T['s']:.4f}, "
              f"median {T['med']:.2f} m, inliers {T['inl']:.0%}")
        plot.append((P, apply(T, P), C_all[:, :2] + o, apply(T, C_all[:, :2] + o)))
        allxy = apply(T, pts[:, :2] + o)
        k = np.linalg.norm(allxy - hero, axis=1) < 110
        cloud.append(np.column_stack([allxy[k], pts[k, 2] * T['s'], np.full(k.sum(), float(cid)), col[k]]))
        # world-to-camera rotation in the local frame: x_cam = R (X - C). The local frame differs from the cluster's
        # ENU by the 2D turn th about z (scale and shift move C only)
        Rz = np.array([[math.cos(T['th']), -math.sin(T['th']), 0], [math.sin(T['th']), math.cos(T['th']), 0], [0, 0, 1]])
        for key, (m, R, C) in shots.items():
            if m is None:
                continue
            xy = apply(T, (C[:2] + o)[None])[0]
            # C[2] is the camera's height in the cluster's frame (scaled); the street under it is C[2] - h_cam
            poses[m['id']] = dict(id=m['id'], cluster=cid, key=key, C=[float(xy[0]), float(xy[1]), float(C[2] * T['s'])],
                                  h_cam=round(h_cam * T['s'], 3),
                                  R=(R @ Rz.T).tolist(), width=m['width'], height=m['height'],
                                  captured_at=m['captured_at'], creator=(m.get('creator') or {}).get('username'),
                                  sequence=m['sequence'], fit_median_m=round(T['med'], 3), fit_inliers=round(T['inl'], 3))
    json.dump(poses, open(os.path.join(d, 'poses.json'), 'w'), indent=1)
    # the aligned point clouds: x, y local, z in the cluster's frame (scaled, street = camera z - h_cam), cluster, rgb
    np.save(os.path.join(d, 'points.npy'), np.vstack(cloud))
    print(len(poses), 'posed images ->', os.path.join(d, 'poses.json'))
    draw_plan(view, hero, polys, segs, plot)


def draw_plan(view, hero, polys, segs, plot, half=60, px=14):
    S = int(2 * half * px)
    imgs = []
    for which in (0, 1):
        im = Image.new('RGB', (S, S), (250, 250, 247))
        dr = ImageDraw.Draw(im)
        f = lambda x, y: ((x - hero[0] + half) * px, (half - (y - hero[1])) * px)
        for p in polys:
            if p.distance(Point(*hero)) < half * 1.5:
                dr.polygon([f(*c) for c in p.exterior.coords], fill=(222, 218, 210), outline=(150, 145, 135))
        for a, b in segs:
            dr.line([f(*a), f(*b)], fill=(40, 40, 40), width=2)
        cols = [(214, 39, 40), (31, 119, 180), (44, 160, 44), (148, 103, 189), (255, 127, 14)]
        for k, item in enumerate(plot):
            P, C = item[which], item[2 + which]
            for x, y in P[::3]:
                X, Y = f(x, y)
                dr.point((X, Y), fill=cols[k % 5])
            for x, y in C:
                X, Y = f(x, y)
                dr.ellipse([X - 5, Y - 5, X + 5, Y + 5], outline=cols[k % 5], width=2)
        X, Y = f(*hero)
        dr.ellipse([X - 8, Y - 8, X + 8, Y + 8], fill=(0, 0, 0))
        dr.text((10, 10), ('before: GPS placement' if which == 0 else 'after: fitted to OSM walls'), fill=(0, 0, 0))
        imgs.append(im)
    out = Image.new('RGB', (2 * S + 20, S), (255, 255, 255))
    out.paste(imgs[0], (0, 0))
    out.paste(imgs[1], (S + 20, 0))
    out.save(os.path.join(ROOT, 'blender', 'cache', f'phototex_{view}_align.png'))


if __name__ == '__main__':
    main()
