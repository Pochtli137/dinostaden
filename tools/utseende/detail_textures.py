"""The facades' detail maps from scanned surfaces (Kim 2026-11-20: "gör 1", photographic materials
instead of the flat plaster).

The tiles multiply a grey detail map (UV0, 2 m a tile) by the house colour (COLOR_0) and the lightmap.
The maps the pilot made were almost flat: plaster_detail varied by 1 level of 255. Here each map is
made from a Poly Haven scan (CC0): its luminance with the broad blotches taken out (they would repeat
every 2 m; the shader's weathering, look.js, does the broad variation in world space), times the
scan's relief lit from above (its normal map, since the tiles get all their light from the lightmap
and a normal map would do nothing), and scaled to the old map's mean so that the houses' colour and
the lightmap's albedo scale stay as they were.

In:  src_assets/polyhaven/<name>/Diffuse_2k.jpg and nor_gl_2k.jpg (fetched from the asset's files.json)
Out: web/public/assets/city/tex/<map>.webp, 1024 x 1024

    python3 -I tools/utseende/detail_textures.py
"""
import os

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, 'src_assets', 'polyhaven')
OUT = os.path.join(ROOT, 'web', 'public', 'assets', 'city', 'tex')

# map: (scan, the old map's mean, contrast as the std in levels of 255, relief strength, broad blur sigma as a share of the tile)
MAPS = {
    'plaster_detail': ('red_plaster_weathered', 204.8, 17.0, 0.5, 0.35),
    'trim_detail': ('plastered_wall', 205.7, 8.0, 0.4, 0.12),
    'stone_detail': ('large_sandstone_blocks_01', 190.3, 20.0, 0.6, 0.35),
    'wood_detail': ('rough_pine_door', 200.0, 16.0, 0.4, 0.2),
}
SIZE = 1024
LIGHT = np.array([0.0, 0.55, 0.835])   # tangent space: x along the wall, y up, z out of it


def load(path):
    return np.asarray(Image.open(path).convert('RGB').resize((SIZE, SIZE), Image.LANCZOS), dtype=np.float64) / 255.0


def make(name, scan, std, relief, sigma, mean):
    d = load(os.path.join(SRC, scan, 'Diffuse_2k.jpg'))
    lum = d @ np.array([0.2126, 0.7152, 0.0722])
    # the broad blotches out, wrapped so the map still tiles
    broad = ndimage.gaussian_filter(lum, sigma * SIZE, mode='wrap')
    hp = lum / np.maximum(broad, 1e-3)
    n = load(os.path.join(SRC, scan, 'nor_gl_2k.jpg')) * 2.0 - 1.0
    n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-6)
    # image rows run down, the UV's v up: the map is written as is, so +green is up the wall
    shade = (n @ LIGHT) / LIGHT[2]
    shade /= ndimage.gaussian_filter(shade, sigma * SIZE, mode='wrap')
    v = hp * (1.0 + relief * (shade - 1.0))
    v = (v - v.mean()) / max(v.std(), 1e-6)
    out = np.clip(mean + std * v, 0, 255)
    Image.fromarray(np.repeat(out[:, :, None], 3, axis=2).astype(np.uint8)).save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=90, method=6)
    return out.mean(), out.std()


def main():
    for name, (scan, mean, std, relief, sigma) in MAPS.items():
        m, s = make(name, scan, std, relief, sigma, mean)
        print(f'{name}: {scan}, mean {m:.1f} (the old map {mean}), std {s:.1f}')


if __name__ == '__main__':
    main()
