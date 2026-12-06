"""Shared bits for the photo facades over the whole island (tools/phototex/city_*.py, docs/stan-fasader.md).

Frame: the plan's, x east, y north, metres, origin 59.32501 N 18.07079 E (city.json has z = -y).
Data: src_assets/phototex_city/ (downloads in img/ and sfm/, results next to them), read-only use of
src_assets/utseende/ (houses.json, coverage.json, images_meta.json, sfm/ from the appearance research).
"""
import json
import math
import os
import sys

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'src_assets', 'phototex_city')
UT = os.path.join(ROOT, 'src_assets', 'utseende')
PLAN = os.path.join(ROOT, 'blender', 'cache', 'city_plan.json')
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city', 'city.json')
sys.path.insert(0, os.path.join(ROOT, 'tools', 'utseende'))
import common as UC  # noqa: E402

ll2xy = UC.ll2xy
GF_BANDS = (0, 1)        # coverage.json bands 0 to 2.6 and 2.6 to 4.8 m: the ground floor the game camera sees close up


def token():
    return UC.token()


def load_json(p):
    with open(p) as f:
        return json.load(f)


def rotvec(r):
    r = np.asarray(r, float)
    t = np.linalg.norm(r)
    if t < 1e-12:
        return np.eye(3)
    k = r / t
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + math.sin(t) * K + (1 - math.cos(t)) * K @ K


def tile_index(tid):
    """'t-1_0' -> (-1, 0)."""
    i, j = tid[1:].split('_')
    return int(i), int(j)


def atlas_number(tid):
    """The tile's photo atlas as an integer file name (blender/level_slice.py convert_object parses photo_<int>):
    7 000 000 + (i + 100) * 1000 + (j + 100). 't-1_0' -> 7099100. Never collides with the slice's walls 0 to 30."""
    i, j = tile_index(tid)
    return 7000000 + (i + 100) * 1000 + (j + 100)


def project(cam, X):
    """World-to-pixel for one posed image. cam: dict(R (3x3 world->camera), C (3,), kind 'pano'|'persp', W, H, f, k1, k2).
    X: (..., 3) world points. Returns px, py (float32 arrays) and a mask of points in front / inside the image."""
    D = X - np.asarray(cam['C'])
    Xc = D @ np.asarray(cam['R']).T
    W, H = cam['W'], cam['H']
    if cam['kind'] == 'pano':
        lon = np.arctan2(Xc[..., 0], Xc[..., 2])
        la = np.arctan2(-Xc[..., 1], np.hypot(Xc[..., 0], Xc[..., 2]))
        px = (lon / (2 * np.pi) + 0.5) * W - 0.5
        py = (0.5 - la / np.pi) * H - 0.5
        ok = np.ones(px.shape, bool)
    elif cam['kind'] == 'fisheye':   # OpenSfM: r = f * theta * (1 + k1 theta^2 + k2 theta^4)
        rr = np.hypot(Xc[..., 0], Xc[..., 1])
        th = np.arctan2(rr, Xc[..., 2])
        dd = 1 + cam.get('k1', 0.0) * th ** 2 + cam.get('k2', 0.0) * th ** 4
        s = cam['f'] * max(W, H) * th * dd / np.maximum(rr, 1e-9)
        px = W / 2 + s * Xc[..., 0] - 0.5
        py = H / 2 + s * Xc[..., 1] - 0.5
        ok = (th < np.radians(95)) & (px > 1) & (px < W - 2) & (py > 1) & (py < H - 2)
    else:
        z = Xc[..., 2]
        zs = np.where(z > 0.2, z, 1.0)
        x, y = Xc[..., 0] / zs, Xc[..., 1] / zs
        r2 = x * x + y * y
        dd = 1 + cam.get('k1', 0.0) * r2 + cam.get('k2', 0.0) * r2 * r2
        s = cam['f'] * max(W, H)
        px = W / 2 + s * x * dd - 0.5
        py = H / 2 + s * y * dd - 0.5
        ok = (z > 0.2) & (px > 1) & (px < W - 2) & (py > 1) & (py < H - 2) & (r2 < 1.2)
    return px.astype(np.float32), py.astype(np.float32), ok


def px_per_m(cam, dist):
    """Image pixels per metre on a wall at this distance (head-on)."""
    if cam['kind'] == 'pano':
        return cam['W'] / (2 * np.pi) / dist
    return cam['f'] * max(cam['W'], cam['H']) / dist


def wall_frame(a, b, house_poly=None):
    """(a, b, d, n, L) with a and b ordered so that the outward normal n (away from the house) is d turned clockwise,
    n = (d.y, -d.x): u then runs left to right seen from the street (else the photo comes out mirrored), and n matches
    the pilot's Frame on a counter-clockwise footprint."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    L = float(np.linalg.norm(b - a))
    d = (b - a) / max(L, 1e-9)
    n = np.array([d[1], -d[0]])
    if house_poly is not None:
        from shapely.geometry import Point
        if house_poly.contains(Point(*((a + b) / 2 + n * 0.3))):
            a, b, d = b, a, -d
            n = np.array([d[1], -d[0]])
    return a, b, d, n, L
