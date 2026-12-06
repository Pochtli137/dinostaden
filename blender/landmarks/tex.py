"""The landmarks' one new texture: a brick detail map, made like the slice's detail maps (blender/level_slice.py
fetch(), DETAIL): luminance of Poly Haven's Brick Wall 09 (CC0, 2.01 m square) mapped to a factor 0.55 to 1.45,
stored divided by the top of that range, sRGB-encoded, 512 px greyscale WebP. The tile's vertex colour (the brick's
tint) times this factor gives the brick, the mortar joints come out lighter.

    python3 -I blender/landmarks/tex.py        # writes src_assets/landmarks/tex/brick_detail.webp

The tile build copies it into the city's tex/ (docs/stan-landmarken.md, integration).
"""
import os

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SRC = os.path.join(ROOT, 'src_assets', 'polyhaven', 'brick_wall_09', 'diff.jpg')
OUT = os.path.join(ROOT, 'src_assets', 'landmarks', 'tex')
LO, HI = 0.55, 1.45


def to_lin(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def to_srgb(a):
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def main():
    os.makedirs(OUT, exist_ok=True)
    a = to_lin(np.asarray(Image.open(SRC).convert('RGB'), np.float32) / 255)
    lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    l1 = 2 * float(lum.mean())
    f = LO + (HI - LO) * np.clip(lum / l1, 0, 1)
    v = to_srgb(f / HI)
    Image.fromarray((v * 255 + 0.5).astype(np.uint8), 'L').resize((512, 512), Image.LANCZOS).save(
        os.path.join(OUT, 'brick_detail.webp'), 'WEBP', quality=90, method=6)
    print('brick_detail l1', round(l1, 4), 'mean factor', round(float(f.mean()), 3))


if __name__ == '__main__':
    main()
