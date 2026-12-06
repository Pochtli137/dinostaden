"""One sheet of the two 15-year-olds for Kim's and his daughter's look: the title screen and each of them from
behind in the game camera, by day and in the evening, and their faces close.

    URL=http://127.0.0.1:5184/ web/scripts/slot.sh node web/src/tests/hjaltar.mjs   # the pictures
    python3 -I tools/figures/hjaltar_blad.py                                        # the sheet

Reads blender/cache/hjaltar_*.png, writes blender/cache/hjaltar_jamforelse.jpg.
"""
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, 'blender', 'cache')
W, H = 800, 450
PAD, HEAD = 16, 44
ROWS = [('Titelskärmen', 'hjaltar_titel_dag.png', 'hjaltar_titel_kvall.png'),
        ('Tjejen bakifrån i spel', 'hjaltar_spel_dag_tjej.png', 'hjaltar_spel_kvall_tjej.png'),
        ('Killen bakifrån i spel', 'hjaltar_spel_dag_kille.png', 'hjaltar_spel_kvall_kille.png')]


def font(size):
    for f in ('/System/Library/Fonts/Supplemental/Arial Bold.ttf', '/System/Library/Fonts/Helvetica.ttc'):
        if os.path.exists(f):
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def main():
    faces = [Image.open(os.path.join(CACHE, f'hjaltar_ansikte_{k}.png')).convert('RGB') for k in ('tjej', 'kille')]
    fh = H
    fw = int(faces[0].width * fh / faces[0].height)
    sheet_w = PAD + 2 * (W + PAD)
    sheet_h = HEAD + len(ROWS) * (HEAD + H + PAD) + HEAD + fh + PAD
    sheet = Image.new('RGB', (sheet_w, sheet_h), (24, 26, 30))
    d = ImageDraw.Draw(sheet)
    f1, f2 = font(26), font(20)
    d.text((PAD, 10), 'Dag', font=f1, fill=(240, 236, 226))
    d.text((PAD + W + PAD, 10), 'Kväll', font=f1, fill=(240, 236, 226))
    y = HEAD
    for label, a, b in ROWS:
        d.text((PAD, y + 12), label, font=f2, fill=(200, 196, 186))
        y += HEAD
        for i, name in enumerate((a, b)):
            im = Image.open(os.path.join(CACHE, name)).convert('RGB').resize((W, H), Image.LANCZOS)
            sheet.paste(im, (PAD + i * (W + PAD), y))
        y += H + PAD
    d.text((PAD, y + 12), 'Ansiktena nära (titelskärmen, dag)', font=f2, fill=(200, 196, 186))
    y += HEAD
    for i, im in enumerate(faces):
        sheet.paste(im.resize((fw, fh), Image.LANCZOS), (PAD + i * (fw + PAD), y))
    out = os.path.join(CACHE, 'hjaltar_jamforelse.jpg')
    sheet.save(out, quality=90)
    print(out, sheet.size)


if __name__ == '__main__':
    main()
