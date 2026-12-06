"""The built tiles' geometry for the signs (docs/stan-skyltar-bygge.md, "Rättningen").

The sign judge (2026-10-29) found 42 plates behind the built geometry (rustication, landmarks, kiosk roofs), plates
floating over gaps and window glass, cafe boards behind the awnings and plates half covered by portal surrounds:
build_signs.py placed every sign against city_plan.json's footprints, and the Blender meshes stand out of or fall
back from those. This module reads the tiles' uncompressed GLBs from the build cache (blender/cache/city_next/<tile>/
<tile>.glb, the same geometry gltfpack compresses for the game) and casts the judge's rays (his probe.mjs: 9 points
over the plate, from 0.4 m out back towards the wall) so build_signs.py can place each sign on the real surface:

    P = MeshProbe(cache_dir)
    r = P.plate(x, y, z, n2, W, H, kind)   # None (no good place here) or dict(off, mats, ...)

Frame: city.json's, x east, y up, z = -north; the GLBs are in the same frame (glTF Y up from Blender's Z up).
Only what the game shows from the street: the 'puts' variant and the shared meshes, no interiors, no 'foto' meshes.
"""
import json
import math
import os
import struct

import numpy as np

CELL = 4.0
COMP = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NCOMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
# what a plate may sit on, by kind; everything else (glass, frames, doors, awnings, roofs, lamps) is not a wall
WALL = {'plaster', 'trim', 'rustic', 'plinth', 'stone', 'brick', 'white', 'quay'}
NUM_OK = WALL | {'glass'}                  # a house number may sit on the fanlight, if it is all glass
BOARD_OK = WALL | {'shopframe', 'frame'}   # a shop board may bridge the frame over the shop window


def _quat_mat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def read_glb(path):
    """Triangles (T, 3, 3) float32 and their material names (T,) of the nodes the street sees."""
    raw = open(path, 'rb').read()
    jl = struct.unpack('<I', raw[12:16])[0]
    j = json.loads(raw[20:20 + jl])
    bl = struct.unpack('<I', raw[20 + jl:24 + jl])[0]
    binb = raw[28 + jl:28 + jl + bl]

    def acc(i):
        a = j['accessors'][i]
        v = j['bufferViews'][a['bufferView']]
        dt = COMP[a['componentType']]
        nc = NCOMP[a['type']]
        off = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = v.get('byteStride')
        isz = np.dtype(dt).itemsize
        if stride and stride != nc * isz:
            arr = np.frombuffer(binb, np.uint8, a['count'] * stride, off).reshape(a['count'], stride)
            return arr[:, :nc * isz].copy().view(dt).reshape(a['count'], nc)
        return np.frombuffer(binb, dt, a['count'] * nc, off).reshape(a['count'], nc) if nc > 1 else \
            np.frombuffer(binb, dt, a['count'], off)
    mats = [m['name'].split('.')[0] for m in j.get('materials', [])]
    tris, names = [], []
    for nd in j.get('nodes', []):
        if 'mesh' not in nd:
            continue
        nm = nd.get('name', '')
        var = (nd.get('extras') or {}).get('variant')
        if var == 'foto' or 'interior' in nm or '_int_' in nm or nm.endswith('_foto'):
            continue
        M = np.eye(3)
        if 'rotation' in nd:
            M = _quat_mat(nd['rotation'])
        if 'scale' in nd:
            M = M * np.array(nd['scale'])[None, :]
        T = np.array(nd.get('translation', [0, 0, 0]))
        for pr in j['meshes'][nd['mesh']]['primitives']:
            if pr.get('mode', 4) != 4:
                continue
            P = acc(pr['attributes']['POSITION']).astype(np.float64) @ M.T + T
            idx = acc(pr['indices']).reshape(-1, 3) if 'indices' in pr else np.arange(len(P)).reshape(-1, 3)
            mname = mats[pr['material']] if 'material' in pr else '?'
            if mname.startswith('int_'):
                continue
            tris.append(P[idx].astype(np.float32))
            names += [mname] * len(idx)
    if not tris:
        return np.zeros((0, 3, 3), np.float32), np.array([], object)
    return np.concatenate(tris), np.array(names, object)


class Grid:
    def __init__(self, tri, mat):
        self.tri, self.mat = tri, mat
        lo = tri[:, :, [0, 2]].min(1)
        hi = tri[:, :, [0, 2]].max(1)
        i0, j0 = np.floor(lo[:, 0] / CELL).astype(int), np.floor(lo[:, 1] / CELL).astype(int)
        i1, j1 = np.floor(hi[:, 0] / CELL).astype(int), np.floor(hi[:, 1] / CELL).astype(int)
        ni, nj = i1 - i0 + 1, j1 - j0 + 1
        cnt = ni * nj
        t = np.repeat(np.arange(len(tri)), cnt)
        k = np.arange(cnt.sum()) - np.repeat(np.cumsum(cnt) - cnt, cnt)
        ii = np.repeat(i0, cnt) + k % np.repeat(ni, cnt)
        jj = np.repeat(j0, cnt) + k // np.repeat(ni, cnt)
        key = ii.astype(np.int64) * 100003 + jj
        o = np.argsort(key, kind='stable')
        key, t = key[o], t[o]
        uk, st = np.unique(key, return_index=True)
        en = np.append(st[1:], len(key))
        self.cells = {int(a): t[b:c] for a, b, c in zip(uk, st, en)}

    def near(self, x0, z0, x1, z1):
        out = []
        for i in range(int(math.floor(x0 / CELL)), int(math.floor(x1 / CELL)) + 1):
            for jj in range(int(math.floor(z0 / CELL)), int(math.floor(z1 / CELL)) + 1):
                c = self.cells.get(i * 100003 + jj)
                if c is not None:
                    out.append(c)
        return np.unique(np.concatenate(out)) if out else np.zeros(0, int)


def raycast(O, D, tri):
    """First hit per ray: distance (inf if none) and triangle index (-1). O, D (R, 3); tri (T, 3, 3)."""
    R = len(O)
    if not len(tri):
        return np.full(R, np.inf), np.full(R, -1)
    v0, e1, e2 = tri[:, 0], tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]
    p = np.cross(D[:, None, :], e2[None])                       # R, T, 3
    det = (e1[None] * p).sum(-1)
    ok = np.abs(det) > 1e-10
    inv = np.where(ok, 1.0 / np.where(ok, det, 1), 0)
    s = O[:, None, :] - v0[None]
    u = (s * p).sum(-1) * inv
    q = np.cross(s, e1[None])
    v = (D[:, None, :] * q).sum(-1) * inv
    t = (e2[None] * q).sum(-1) * inv
    hit = ok & (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6) & (t > 1e-5)
    t = np.where(hit, t, np.inf)
    k = t.argmin(1)
    return t[np.arange(R), k], np.where(np.isfinite(t[np.arange(R), k]), k, -1)


class MeshProbe:
    def __init__(self, cache_dir, tiles):
        self.cache, self.tiles = cache_dir, tiles      # tiles: city.json tiles list (x0, x1, z0, z1, id)
        self.grids = {}
        self.missing = set()

    def _grid(self, tid):
        if tid not in self.grids:
            p = os.path.join(self.cache, tid, tid + '.glb')
            if not os.path.exists(p):
                self.missing.add(tid)
                self.grids[tid] = None
            else:
                tri, mat = read_glb(p)
                self.grids[tid] = Grid(tri, mat) if len(tri) else None
        return self.grids[tid]

    def available(self):
        return any(os.path.exists(os.path.join(self.cache, t['id'], t['id'] + '.glb')) for t in self.tiles)

    def local(self, x, z, r):
        """Triangles and materials of every tile within r of (x, z)."""
        tri, mat = [], []
        M = r + 48.0      # a house is built in its own tile and reaches up to ~45 m into the next ones
        for t in self.tiles:
            if t['x0'] - M <= x < t['x1'] + M and t['z0'] - M <= z < t['z1'] + M:
                g = self._grid(t['id'])
                if g is None:
                    continue
                k = g.near(x - r, z - r, x + r, z + r)
                if len(k):
                    tri.append(g.tri[k]), mat.append(g.mat[k])
        if not tri:
            return np.zeros((0, 3, 3), np.float32), np.array([], object)
        return np.concatenate(tri), np.concatenate(mat)

    def surface(self, x, y, z, n2, W, H, back=0.6, reach=1.4, fa=0.45, fb=0.4, local=None):
        """For the 9 points of a W x H plate centred at (x, y, z) on the plan wall line, facing n2 = (nx, nz):
        the offset s of the first surface hit from back m out (positive: in front of the plan line, inf: nothing
        within reach) and its material."""
        n = np.array([n2[0], 0.0, n2[1]])
        u = np.cross((0.0, 1.0, 0.0), n)
        c = np.array([x, y, z])
        pts = np.array([c + u * a * W + np.array([0, b * H, 0]) for a in (-fa, 0, fa) for b in (-fb, 0, fb)])
        tri, mat = local if local is not None else self.local(x, z, max(W, 2.0) + 1.5)
        t, k = raycast(pts + n * back, np.tile(-n, (len(pts), 1)), tri)
        s = np.where(t < reach, back - t, -np.inf)
        m = [mat[i] if i >= 0 and t[j] < reach else None for j, i in enumerate(k)]
        return s, m, pts, n, (tri, mat)

    def front_clear(self, pts, n, off, local, dist=0.9, allow=1):
        """Rays from the plate's face out along n: is the way out clear (at most `allow` of the points hit within dist)?"""
        tri, mat = local
        t, k = raycast(pts + n * (off + 0.03), np.tile(n, (len(pts), 1)), tri)
        return int((t < dist).sum()) <= allow

    def plate(self, x, y, z, n2, W, H, kind, off0=0.02):
        """Where a sign may sit: dict(off) with off the plate's face from the plan wall line (front surface + off0),
        or None. kind: 'plate' (street plates), 'number', 'board' (flat shop boards)."""
        s, m, pts, n, local = self.surface(x, y, z, n2, W, H)
        if not np.all(np.isfinite(s)):
            return None                                   # a point with no wall within reach: floating or past a corner
        if s.max() > 0.40:
            return None                                   # a roof, a kiosk or a landmark part stands far out
        if kind == 'number':
            ok, tol = NUM_OK, 0.03
            if len({mm == 'glass' for mm in m}) > 1:
                return None                               # half on the fanlight, half on its frame or the arch
        elif kind == 'board':
            ok, tol = BOARD_OK, 0.10
        else:
            ok, tol = WALL, 0.05
        if any(mm not in ok for mm in m):
            return None
        if s.max() - s.min() > tol:
            return None                                   # a portal surround, a window reveal or an edge under it
        off = float(s.max()) + off0
        if not self.front_clear(pts, n, off, local):
            return None                                   # an awning, a roof edge or a lamp in front
        return dict(off=off, spread=float(s.max() - s.min()), mats=sorted(set(m)))

    def free_point(self, x, z, r=0.35, ys=(1.0, 2.4)):
        """Room for a pole at (x, z): nothing within r around it at the heights ys, and the first thing under 3.2 m
        straight down is the ground (not a kiosk roof, a landmark or a terrace)."""
        tri, mat = self.local(x, z, 2.0)
        dirs = np.array([(math.cos(a), 0.0, math.sin(a)) for a in np.linspace(0, 2 * math.pi, 8, endpoint=False)])
        for y in ys:
            O = np.tile((x, y, z), (len(dirs), 1)).astype(float)
            t, _ = raycast(O, dirs, tri)
            if np.any(t < r):
                return False
        t, k = raycast(np.array([[x, 3.2, z]]), np.array([[0.0, -1.0, 0.0]]), tri)
        return bool(k[0] >= 0 and str(mat[k[0]]).startswith('ground') and t[0] > 3.0)
