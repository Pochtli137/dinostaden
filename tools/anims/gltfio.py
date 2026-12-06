"""glTF reading, writing and evaluation for the animation tools: accessors, quaternions, clip sampling the way
three.js plays it (LINEAR = lerp / slerp, STEP), forward kinematics and linear blend skinning.

Pure numpy, no Blender. The skinning is glTF's (and three.js's): v = sum_i w_i * J_i * IBM_i * v_bind, with the
skinned mesh node's own transform ignored.
"""
import json
import os
import struct

import numpy as np

_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
_ASSETS = os.path.join(_ROOT, 'web', 'public', 'assets')
# the unpacked copies tools/figures/pack_figures.py keeps (DINO_FIGURES_RAW: a worktree's own, so a build there does
# not touch the shared src_assets)
RAW = os.environ.get('DINO_FIGURES_RAW') or os.path.join(_ROOT, 'src_assets', 'figures_raw')

COMP = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
NCOMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
NORM = {5121: 255.0, 5123: 65535.0, 5120: 127.0, 5122: 32767.0}


# --- files -----------------------------------------------------------------------------------------------

def read_glb(path):
    b = open(path, 'rb').read()
    assert b[:4] == b'glTF', path
    jl = struct.unpack('<I', b[12:16])[0]
    J = json.loads(b[20:20 + jl])
    if 'EXT_meshopt_compression' in (J.get('extensionsUsed') or []):
        # a figure packed for the web: read its raw copy (same data, uncompressed)
        rel = os.path.relpath(os.path.abspath(path), _ASSETS)
        raw = os.path.join(RAW, rel)
        assert not rel.startswith('..') and os.path.exists(raw), f'{path} is meshopt-packed and has no raw copy {raw}'
        return read_glb(raw)
    if len(b) > 20 + jl:
        bl = struct.unpack('<I', b[20 + jl:24 + jl])[0]
        blob = b[28 + jl:28 + jl + bl]
    else:
        blob = b''
    return J, blob


def write_glb(J, blob, path):
    blob = bytearray(blob)
    while len(blob) % 4:
        blob.append(0)
    J['buffers'] = [{'byteLength': len(blob)}]
    js = json.dumps(J, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob))
    out += struct.pack('<II', len(js), 0x4E4F534A) + js
    out += struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
    open(path, 'wb').write(out)
    return len(out)


def accessor(J, blob, i):
    a = J['accessors'][i]
    n = NCOMP[a['type']]
    dt = np.dtype(COMP[a['componentType']])
    if 'bufferView' not in a:
        return np.zeros((a['count'], n), dt)
    bv = J['bufferViews'][a['bufferView']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride', 0)
    if stride and stride != n * dt.itemsize:
        raw = np.frombuffer(blob, np.uint8, count=stride * (a['count'] - 1) + n * dt.itemsize, offset=off)
        raw = np.lib.stride_tricks.as_strided(raw, (a['count'], n * dt.itemsize), (stride, 1))
        arr = raw.copy().view(dt).reshape(a['count'], n)
    else:
        arr = np.frombuffer(blob, dtype=dt, count=a['count'] * n, offset=off).reshape(a['count'], n)
    if a.get('normalized') and a['componentType'] in NORM:
        arr = arr.astype(np.float64) / NORM[a['componentType']]
    return arr


class Blob:
    """Appends float32 accessors to a fresh binary chunk."""

    def __init__(self):
        self.acc, self.views, self.data = [], [], bytearray()

    def add(self, arr, typ, minmax=False):
        arr = np.ascontiguousarray(arr, np.float32)
        while len(self.data) % 4:
            self.data.append(0)
        self.views.append({'buffer': 0, 'byteOffset': len(self.data), 'byteLength': arr.nbytes})
        self.data += arr.tobytes()
        a = {'bufferView': len(self.views) - 1, 'componentType': 5126, 'count': int(arr.shape[0]), 'type': typ}
        if minmax:
            a['min'] = [float(x) for x in arr.reshape(arr.shape[0], -1).min(0)]
            a['max'] = [float(x) for x in arr.reshape(arr.shape[0], -1).max(0)]
        self.acc.append(a)
        return len(self.acc) - 1


# --- quaternions (x, y, z, w), broadcasting over leading axes ---------------------------------------------

def qmul(a, b):
    a, b = np.broadcast_arrays(np.asarray(a, np.float64), np.asarray(b, np.float64))
    x1, y1, z1, w1 = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    x2, y2, z2, w2 = b[..., 0], b[..., 1], b[..., 2], b[..., 3]
    return np.stack([w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
                     w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2, w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2], -1)


def qinv(q):
    q = np.asarray(q, np.float64)
    return q * np.array([-1, -1, -1, 1.0]) / np.sum(q * q, -1, keepdims=True)


def qnorm(q):
    q = np.asarray(q, np.float64)
    return q / np.linalg.norm(q, axis=-1, keepdims=True)


def qangle(a, b):
    """Angle in degrees between two rotations."""
    d = np.abs(np.sum(qnorm(a) * qnorm(b), -1)).clip(0, 1)
    return np.degrees(2 * np.arccos(d))


def qcontinuous(q):
    """Flip signs so that consecutive keys lie in the same hemisphere."""
    q = np.array(q, np.float64)
    for i in range(1, len(q)):
        if np.dot(q[i], q[i - 1]) < 0:
            q[i] = -q[i]
    return q


def qpow(q, t):
    """q^t for a unit quaternion (shortest arc), t scalar or array."""
    q = qnorm(q)
    if q[..., 3] < 0:
        q = -q
    ang = 2 * np.arccos(np.clip(q[..., 3], -1, 1))
    s = np.sin(ang / 2)
    axis = q[..., :3] / s if s > 1e-12 else np.array([1.0, 0, 0])
    t = np.asarray(t, np.float64)[..., None]
    return np.concatenate([axis * np.sin(ang * t / 2), np.cos(ang * t / 2)], -1)


def slerp(a, b, t):
    a, b = qnorm(a), qnorm(b)
    d = np.sum(a * b, -1, keepdims=True)
    b = np.where(d < 0, -b, b)
    d = np.abs(d)
    t = np.asarray(t, np.float64)[..., None] if np.ndim(t) else t
    ang = np.arccos(np.clip(d, -1, 1))
    s = np.sin(ang)
    small = s < 1e-6
    wa = np.where(small, 1 - t, np.sin((1 - t) * ang) / np.where(small, 1, s))
    wb = np.where(small, t, np.sin(t * ang) / np.where(small, 1, s))
    return qnorm(wa * a + wb * b)


def qmat(q):
    x, y, z, w = [q[..., i] for i in range(4)]
    m = np.empty(q.shape[:-1] + (3, 3))
    m[..., 0, 0] = 1 - 2 * (y * y + z * z); m[..., 0, 1] = 2 * (x * y - z * w); m[..., 0, 2] = 2 * (x * z + y * w)
    m[..., 1, 0] = 2 * (x * y + z * w); m[..., 1, 1] = 1 - 2 * (x * x + z * z); m[..., 1, 2] = 2 * (y * z - x * w)
    m[..., 2, 0] = 2 * (x * z - y * w); m[..., 2, 1] = 2 * (y * z + x * w); m[..., 2, 2] = 1 - 2 * (x * x + y * y)
    return m


def trs(t, r, s):
    """4x4 matrices from translation, rotation and scale with any leading shape."""
    t, r, s = np.asarray(t, np.float64), np.asarray(r, np.float64), np.asarray(s, np.float64)
    lead = np.broadcast_shapes(t.shape[:-1], r.shape[:-1], s.shape[:-1])
    m = np.zeros(lead + (4, 4))
    m[..., :3, :3] = qmat(np.broadcast_to(qnorm(r), lead + (4,))) * np.broadcast_to(s, lead + (3,))[..., None, :]
    m[..., :3, 3] = np.broadcast_to(t, lead + (3,))
    m[..., 3, 3] = 1
    return m


# --- clips -----------------------------------------------------------------------------------------------

def sample(times, values, t, path, interpolation='LINEAR'):
    """A glTF sampler at times t, as three.js plays it (clamped at the ends)."""
    times = np.asarray(times, np.float64).ravel()
    t = np.clip(np.asarray(t, np.float64), times[0], times[-1])
    if interpolation == 'CUBICSPLINE':
        values = values.reshape(len(times), 3, -1)[:, 1]
    i = np.clip(np.searchsorted(times, t, side='right') - 1, 0, len(times) - 1)
    j = np.minimum(i + 1, len(times) - 1)
    span = np.where(j > i, times[j] - times[i], 1.0)
    u = np.where(j > i, (t - times[i]) / span, 0.0)
    a, b = values[i].astype(np.float64), values[j].astype(np.float64)
    if interpolation == 'STEP':
        return a
    if path == 'rotation':
        return slerp(a, b, u)
    return a + (b - a) * u[..., None]


class Doc:
    """A loaded glTF document with node names, parents and rest transforms."""

    def __init__(self, path):
        self.path = path
        self.J, self.blob = read_glb(path)
        self.nodes = self.J['nodes']
        self.names = [n.get('name', f'node{i}') for i, n in enumerate(self.nodes)]
        self.index = {n: i for i, n in enumerate(self.names)}
        self.parent = [-1] * len(self.nodes)
        for i, n in enumerate(self.nodes):
            for c in n.get('children', []):
                self.parent[c] = i
        order, seen = [], set()

        def visit(i):
            if i in seen:
                return
            if self.parent[i] >= 0:
                visit(self.parent[i])
            seen.add(i)
            order.append(i)
        for i in range(len(self.nodes)):
            visit(i)
        self.order = order
        self.rest_t = np.array([n.get('translation', [0, 0, 0]) for n in self.nodes], np.float64)
        self.rest_r = np.array([n.get('rotation', [0, 0, 0, 1]) for n in self.nodes], np.float64)
        self.rest_s = np.array([n.get('scale', [1, 1, 1]) for n in self.nodes], np.float64)
        self.anims = {a['name']: a for a in self.J.get('animations', [])}

    def acc(self, i):
        return accessor(self.J, self.blob, i)

    def duration(self, name):
        a = self.anims[name]
        return max(float(self.acc(s['input']).max()) for s in a['samplers'])

    def channels(self, name):
        """(node index, path, times, values, interpolation) per channel of a clip."""
        a = self.anims[name]
        out = []
        for ch in a['channels']:
            s = a['samplers'][ch['sampler']]
            out.append((ch['target']['node'], ch['target']['path'], self.acc(s['input']).ravel(),
                        self.acc(s['output']).astype(np.float64), s.get('interpolation', 'LINEAR')))
        return out

    def pose(self, clips, t, target=None):
        """Local T, R, S per node of `target` (default self) at times t (array) for a list of
        (doc, clip name, time offset) layers, later layers overriding earlier ones per channel. Node names
        bind the clips to `target`, the way three.js's PropertyBinding does."""
        target = target or self
        t = np.atleast_1d(np.asarray(t, np.float64))
        n = len(target.nodes)
        T = np.broadcast_to(target.rest_t, (len(t), n, 3)).copy()
        R = np.broadcast_to(target.rest_r, (len(t), n, 4)).copy()
        S = np.broadcast_to(target.rest_s, (len(t), n, 3)).copy()
        for doc, name, off in clips:
            for node, path, times, vals, interp in doc.channels(name):
                j = target.index.get(doc.names[node])
                if j is None:
                    continue
                v = sample(times, vals, t + off, path, interp)
                {'translation': T, 'rotation': R, 'scale': S}[path][:, j] = v
        return T, R, S

    def world(self, T, R, S):
        """World matrices [frames, nodes, 4, 4] from local TRS."""
        L = trs(T, R, S)
        W = np.empty_like(L)
        for i in self.order:
            p = self.parent[i]
            W[:, i] = L[:, i] if p < 0 else W[:, p] @ L[:, i]
        return W


class Skinned:
    """The skinned primitives of a document: bind positions, joints, weights and inverse bind matrices."""

    def __init__(self, doc, meshes=None):
        self.doc = doc
        self.parts = []
        for ni, node in enumerate(doc.nodes):
            if 'mesh' not in node or 'skin' not in node:
                continue
            name = node.get('name', '')
            if meshes and name not in meshes:
                continue
            skin = doc.J['skins'][node['skin']]
            joints = np.array(skin['joints'])
            ibm = doc.acc(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(np.float64)
            for prim in doc.J['meshes'][node['mesh']]['primitives']:
                at = prim['attributes']
                P = doc.acc(at['POSITION']).astype(np.float64)
                Jn = doc.acc(at['JOINTS_0']).astype(np.int64)
                Wt = doc.acc(at['WEIGHTS_0']).astype(np.float64)
                Wt = Wt / np.maximum(Wt.sum(1, keepdims=True), 1e-9)
                self.parts.append({'name': name, 'P': P, 'J': Jn, 'W': Wt, 'joints': joints, 'ibm': ibm})

    def positions(self, W, part):
        """Skinned positions [frames, verts, 3] from world matrices W [frames, nodes, 4, 4]."""
        p = self.parts[part] if isinstance(part, int) else part
        M = W[:, p['joints']] @ p['ibm'][None]                     # [F, joints, 4, 4]
        Ph = np.concatenate([p['P'], np.ones((len(p['P']), 1))], 1)  # [V, 4]
        out = np.zeros((W.shape[0], len(p['P']), 3))
        for k in range(p['J'].shape[1]):
            Mk = M[:, p['J'][:, k]]                                  # [F, V, 4, 4]
            out += p['W'][None, :, k, None] * np.einsum('fvij,vj->fvi', Mk[..., :3, :], Ph)
        return out

    def dominant_joint(self, part):
        p = self.parts[part] if isinstance(part, int) else part
        return p['joints'][p['J'][np.arange(len(p['J'])), p['W'].argmax(1)]]


def qrotate(q, v):
    """Rotate vectors v by quaternions q (broadcasting)."""
    q = np.asarray(q, np.float64)
    v = np.asarray(v, np.float64)
    u, w = q[..., :3], q[..., 3:4]
    t = 2 * np.cross(u, v)
    return v + w * t + np.cross(u, t)


def qbetween(a, b):
    """The shortest rotation taking direction a onto direction b (broadcasting)."""
    a = np.asarray(a, np.float64) / np.linalg.norm(a, axis=-1, keepdims=True)
    b = np.asarray(b, np.float64) / np.linalg.norm(b, axis=-1, keepdims=True)
    c = np.cross(a, b)
    d = np.sum(a * b, -1, keepdims=True)
    q = np.concatenate([c, 1 + d], -1)
    return qnorm(q)


def world_rotations(doc, R):
    """World rotation quaternions [frames, nodes, 4] from local rotations [frames, nodes, 4]."""
    Rw = np.empty_like(R)
    for i in doc.order:
        p = doc.parent[i]
        Rw[:, i] = R[:, i] if p < 0 else qmul(Rw[:, p], R[:, i])
    return Rw
