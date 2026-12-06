"""Ground heights around Stadsholmen for the backdrop: Lantmäteriet's Markhöjdmodell (CC0) through Mapterhorn's
Terrarium tiles (z16), the same source and sampler as tools/terrain/build_terrain.py.

    python3 -I tools/backdrop/terrain_far.py

Out: src_assets/backdrop/dem.npz  {h: float32 [nz, nx] metres RH2000, x0, z0, cell} in the game frame (x east, z
south). The game's y = 0 is RH2000 1.312 m (web/public/assets/city/terrain.json ref_m).
"""
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'terrain'))
import build_terrain as BT  # noqa: E402

X0, X1, Z0, Z1, CELL = -1700.0, 2100.0, -1700.0, 1700.0, 4.0
OUT = os.path.join(ROOT, 'src_assets', 'backdrop', 'dem.npz')


def main():
    xs = np.arange(X0, X1 + 1e-6, CELL)
    zs = np.arange(Z0, Z1 + 1e-6, CELL)
    X, Z = np.meshgrid(xs, zs)
    h, src = BT.ground_mh(X, Z)
    np.savez_compressed(OUT, h=h.astype(np.float32), x0=X0, z0=Z0, cell=CELL, source=src)
    print('dem', h.shape, 'min', float(h.min()), 'max', float(h.max()), src)


if __name__ == '__main__':
    main()
