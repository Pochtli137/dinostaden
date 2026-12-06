"""Judge 2's sheet: the game's frames beside the photos of the same places (docs/stan-skyltar.md section 6).

    python3 -I tools/signs/sheet.py <shots dir> <research scratch dir> <out.jpg>

Row by row: a frame from tools/signs/shots.mjs, and next to it the Commons photo or the Mapillary crop of the same
corner (the research's check/ folder and src_assets/skyltar/commons/). Labels name the place only, not which is which
side, so a blind viewer can be shown the sheet as it is; the left column is always the game.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ROWS = [   # (label, frame, photos)
    ('Västerlånggatan / Kåkbrinken', 'vlg_kakbrinken_re4.png', ['check/cross_vlg_kakbrinken_0.jpg', 'commons:c11.jpg']),
    ('Stora Nygatan / Kåkbrinken', 'stnygatan_kakbrinken_re4.png', ['check/cross_stnyg_kakbrinken_0.jpg', 'commons:c12.jpg']),
    ('Gåsgränd / Västerlånggatan', 'gasgrand_gron_re4.png', ['check/cross_gasgrand_vlg_0.jpg']),
    ('Svartmangatan, kv. Cassiopeia', 'svartmangatan_emalj.png', ['commons:c05.jpg']),
    ('Skeppsbron', 'skeppsbron_10m.png', ['check/cross_ferkens_skeppsbron_0.jpg']),
    ('10 m rakt framifrån', 'rakt_10m_a.png', ['commons:c04.jpg']),
]
H = 300


def fit(im, h=H):
    return im.resize((max(1, round(im.width * h / im.height)), h), Image.LANCZOS)


def main():
    shots, research, out = sys.argv[1], sys.argv[2], sys.argv[3]
    font = ImageFont.truetype(os.path.join(ROOT, 'src_assets', 'skyltar', 'fonts', 'Jost.ttf'), 22)
    rows = []
    for label, frame, photos in ROWS:
        ims = []
        p = os.path.join(shots, frame)
        if not os.path.exists(p):
            continue
        ims.append(fit(Image.open(p).convert('RGB')))
        for ph in photos:
            q = os.path.join(ROOT, 'src_assets', 'skyltar', 'commons', ph[8:]) if ph.startswith('commons:') else os.path.join(research, ph)
            if os.path.exists(q):
                ims.append(fit(Image.open(q).convert('RGB')))
        w = sum(i.width for i in ims) + 10 * (len(ims) - 1)
        row = Image.new('RGB', (w, H + 34), (245, 243, 238))
        ImageDraw.Draw(row).text((6, 4), label, font=font, fill=(20, 20, 20))
        x = 0
        for i in ims:
            row.paste(i, (x, 34))
            x += i.width + 10
        rows.append(row)
    W = max(r.width for r in rows)
    sheet = Image.new('RGB', (W, sum(r.height for r in rows) + 8 * len(rows)), (245, 243, 238))
    y = 0
    for r in rows:
        sheet.paste(r, (0, y))
        y += r.height + 8
    sheet.save(out, quality=88)
    print(out, sheet.size)


if __name__ == '__main__':
    main()
