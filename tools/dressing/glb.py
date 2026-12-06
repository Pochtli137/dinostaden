"""Reading the raw tile GLBs Blender wrote (blender/cache/city/<tile>/<tile>.glb):
build_dressing.py and tools/utseende/build_sidewalks.py."""
import json
import struct

import numpy as np


def read_glb(path):
    raw = open(path, 'rb').read()
    jl = struct.unpack('<I', raw[12:16])[0]
    j = json.loads(raw[20:20 + jl])
    off = 20 + jl
    bl = struct.unpack('<I', raw[off:off + 4])[0]
    binc = raw[off + 8:off + 8 + bl]
    return j, binc


CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def acc(j, b, i):
    a = j['accessors'][i]
    bv = j['bufferViews'][a['bufferView']]
    o = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    dt = CT[a['componentType']]
    n = NC[a['type']]
    cnt = a['count']
    stride = bv.get('byteStride', 0)
    isz = np.dtype(dt).itemsize * n
    if stride and stride != isz:
        arr = np.frombuffer(b, dtype=np.uint8, count=stride * cnt, offset=o).reshape(cnt, stride)[:, :isz]
        arr = np.ascontiguousarray(arr).view(dt).reshape(cnt, n)
    else:
        arr = np.frombuffer(b, dtype=dt, count=cnt * n, offset=o).reshape(cnt, n)
    if a.get('normalized'):
        arr = arr.astype(np.float32) / np.iinfo(dt).max
    return arr


