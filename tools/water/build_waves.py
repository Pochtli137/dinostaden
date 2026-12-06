"""Small waves for the water (web/src/water.js): a tiling normal map made here from a wave spectrum, no download.

    python3 -I tools/water/build_waves.py

A height field over one tile of TILE metres from a JONSWAP-like spectrum (Phillips' form with a cut below the
shortest ripples and a cosine-squared spread about the wind), summed with random phases by an inverse FFT, so it
tiles by construction. The shader reads it at three scales and directions, scrolling, which breaks the repeat.

Out: web/public/assets/water/waves.png (512 x 512)
    RG  the slope, dh/dx and dh/dz, as 0.5 + slope * GAIN (B: the height, 0..1, for foam breaking up)
"""
import os

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'web', 'public', 'assets', 'water')
N = 512
TILE = 8.0          # m the tile spans (the shader scales it)
WIND = 4.0          # m/s: a light summer breeze over Saltsjön
G = 9.81
GAIN = 1.6          # slope to texel (the shader divides it back out)


def main():
    rng = np.random.default_rng(7)
    k1 = np.fft.fftfreq(N, d=TILE / N) * 2 * np.pi
    KX, KZ = np.meshgrid(k1, k1)
    k = np.hypot(KX, KZ)
    k[0, 0] = 1e-6
    L = WIND * WIND / G
    kh = np.stack([KX, KZ]) / k
    wind = np.array([np.cos(0.4), np.sin(0.4)])
    cosw = kh[0] * wind[0] + kh[1] * wind[1]
    # Phillips with the long waves damped (a harbour is not the open sea) and the capillaries cut
    P = np.exp(-1.0 / (k * L) ** 2) / k ** 4 * np.exp(-(k * 0.02) ** 2)
    P *= 0.25 + 0.75 * np.abs(cosw) ** 2                      # spread about the wind, both ways
    P *= np.exp(-((k * TILE / (2 * np.pi)) < 1.5).astype(float) * 4)   # nothing longer than the tile
    P[0, 0] = 0
    amp = np.sqrt(P) * (rng.normal(size=(N, N)) + 1j * rng.normal(size=(N, N)))
    h = np.real(np.fft.ifft2(amp))
    hx = np.real(np.fft.ifft2(amp * 1j * KX))
    hz = np.real(np.fft.ifft2(amp * 1j * KZ))
    s = np.sqrt(np.mean(hx ** 2 + hz ** 2))
    hx, hz, h = hx / s * 0.12, hz / s * 0.12, h / s * 0.12   # rms slope 0.12 (light chop) before the shader's scale
    print(f'rms slope {np.sqrt(np.mean(hx ** 2 + hz ** 2)):.3f}, max {np.abs(hx).max():.3f}')
    img = np.zeros((N, N, 3), np.uint8)
    img[..., 0] = np.clip(128 + hx * GAIN * 127, 0, 255)
    img[..., 1] = np.clip(128 + hz * GAIN * 127, 0, 255)
    hn = (h - h.min()) / (h.max() - h.min())
    img[..., 2] = np.clip(hn * 255, 0, 255)
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray(img).save(os.path.join(OUT, 'waves.png'), optimize=True)
    print('waves.png', os.path.getsize(os.path.join(OUT, 'waves.png')) // 1024, 'kB')


if __name__ == '__main__':
    main()
