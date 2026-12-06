"""Check walls by eye: a perspective crop from the best 2026 camera for each wall, with the wall drawn in.

    python3 -I tools/phototex/check_walls.py 20 22 26

Wall numbers as in bake.py's output and sheet. Green: the part that is baked, yellow: the whole OSM edge, magenta:
the footprints at street level. Out: blender/cache/phototex_vasterlanggatan_walls_<n>_<n>.jpg.
"""
import sys, os, json, math, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
which = [int(x) for x in sys.argv[1:]]
sys.argv = ['x', 'vasterlanggatan']
import bake
from align import footprints
view = 'vasterlanggatan'
d = bake.os.path.join(bake.SRC, view)
poses = json.load(open(d + '/poses.json'))
polys = footprints()
Ws = bake.walls(view, polys)
cam, fwd, hero = bake.game_camera(view)
Ws.sort(key=lambda W: float(np.dot((W['a'] + W['b']) / 2 - cam[:2], fwd[:2])))
gnd = bake.ground_fn(poses)
OW, OH, FOV = 960, 640, 90
out = []
for wi in which:
    W = Ws[wi]
    mid = W['a'] + W['d'] * (W['u0'] + W['u1']) / 2
    # best camera: in front, 4-9 m away, most head-on
    best = None
    for pid, P in poses.items():
        if not P['sequence'].startswith('Grb'):
            continue
        C = np.array(P['C'])
        v = mid - C[:2]
        dist = np.linalg.norm(v)
        cos = -(v @ W['n']) / dist
        if cos < 0.3 or dist < 3 or dist > 12:
            continue
        sc = cos - abs(dist - 6) * 0.05
        if best is None or sc > best[0]:
            best = (sc, pid, P)
    _, pid, P = best
    C = np.array(P['C']); R = np.array(P['R'])
    im = cv2.imread(f'{d}/{pid}.jpg')
    Hh, Ww = im.shape[:2]
    g = gnd(P['cluster'], mid[None])[0]
    target = np.array([*mid, g + 2.0])
    f3 = target - C; f3 /= np.linalg.norm(f3)
    r3 = np.cross(f3, [0, 0, 1]); r3 /= np.linalg.norm(r3); u3 = np.cross(r3, f3)
    fpx = (OW / 2) / math.tan(math.radians(FOV / 2))
    xs, ys = np.meshgrid(np.arange(OW) - OW / 2, np.arange(OH) - OH / 2)
    dirs = xs[..., None] * r3 - ys[..., None] * u3 + fpx * f3
    X = dirs @ R.T
    lon = np.arctan2(X[..., 0], X[..., 2]); la = np.arctan2(-X[..., 1], np.hypot(X[..., 0], X[..., 2]))
    mx = ((lon / (2 * np.pi) + 0.5) * Ww - 0.5).astype(np.float32); my = ((0.5 - la / np.pi) * Hh - 0.5).astype(np.float32)
    crop = cv2.remap(im, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    def pr(p):
        v = p - C
        return (int(OW / 2 + fpx * (v @ r3) / (v @ f3)), int(OH / 2 - fpx * (v @ u3) / (v @ f3)))
    # the whole footprint edge and the baked part, plus all neighbouring edges at street level
    for (u0, u1, col) in ((0, W['L'], (0, 255, 255)), (W['u0'], W['u1'], (0, 255, 0))):
        A = W['a'] + W['d'] * u0; B = W['a'] + W['d'] * u1
        ga, gb = gnd(P['cluster'], np.array([A, B]))
        pts = [np.array([*A, ga]), np.array([*B, gb]), np.array([*B, gb + 4.8]), np.array([*A, ga + 4.8])]
        if all((p - C) @ f3 > 0.3 for p in pts):
            cv2.polylines(crop, [np.array([pr(p) for p in pts])], True, col, 2)
    for p in polys:
        if p.distance(bake.Point(*mid)) > 15: continue
        c = list(p.exterior.coords)
        for a, b in zip(c, c[1:]):
            a3 = np.array([*a, g]); b3 = np.array([*b, g])
            if (a3 - C) @ f3 > 0.5 and (b3 - C) @ f3 > 0.5:
                cv2.line(crop, pr(a3), pr(b3), (255, 0, 255), 1)
    cv2.putText(crop, f'wall {wi} from {pid} ({np.linalg.norm(mid - C[:2]):.1f} m)', (10, 25), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
    out.append(crop)
rows = [np.hstack(out[i:i + 2]) if len(out[i:i + 2]) == 2 else np.hstack([out[i], np.zeros_like(out[i])]) for i in range(0, len(out), 2)]
cv2.imwrite(os.path.join(bake.ROOT, 'blender', 'cache', f'phototex_{view}_walls_' + '_'.join(map(str, which)) + '.jpg'), np.vstack(rows))
