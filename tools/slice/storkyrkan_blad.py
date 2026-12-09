"""Storkyrkan's comparison sheets: the game picture beside the reference photo, a row per view (docs/storkyrkan.md).
    python3 -I tools/slice/storkyrkan_blad.py
In: blender/cache/storkyrkan/bilder/spel_<view>.png (web/scripts/storkyrkan_bilder.mjs) and the photos in
src_assets/landmarks/refs/storkyrkan-inne/. Out: docs/storkyrkan/jamforelse_1.jpg and _2.jpg."""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SPEL = os.path.join(ROOT, 'blender/cache/storkyrkan/bilder')
REF = os.path.join(ROOT, 'src_assets/landmarks/refs/storkyrkan-inne')
OUT = os.path.join(ROOT, 'docs/storkyrkan')
PAIRS = [
    ('mittgang', 'j_nave_from_west_end_2019.jpg', 'Mittgången mot koret', 'BugWarp 2019, CC BY-SA 4.0'),
    ('mittgang_valv', 'h_vault_2022.jpg', 'Valven', 'Jules Verne Times Two 2022, CC BY-SA 4.0'),
    ('goran_syd', 'b_stgoran_overall_2019.jpg', 'Sankt Göran och draken', 'Rainer Halama 2019, CC BY-SA 4.0'),
    ('predikstol', 'c_pulpit_from_east_2019.jpg', 'Predikstolen', 'Deryck Chan 2019, CC BY-SA 4.0'),
    ('kungastolar', 'a_nave_east_2013.jpg', 'Kungastolarna och koret', 'Zairon 2013, CC BY-SA 3.0'),
    ('altare', 'e_silveraltar_2013.jpg', 'Silveraltaret', 'Zairon 2013, CC BY-SA 3.0'),
    ('orgel', 'g_nave_west_organ_2022.jpg', 'Orgeln och dörren i väster', 'Jules Verne Times Two 2022, CC BY-SA 4.0'),
    ('vadersol', 'f_vadersolstavlan_2018.jpg', 'Vädersolstavlan', 'Bysmon 2018, CC BY-SA 4.0'),
    ('ute', 'i_west_portal_steps_2010.jpg', 'Ingången från Trångsund', 'Atlantic Chef 2010, CC BY-SA 3.0'),
]
W, H, PAD, CAP = 760, 430, 10, 30
try:
    font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 17)
except Exception:
    font = ImageFont.load_default()


def fit(im):
    im = im.convert('RGB')
    k = min(W / im.width, H / im.height)
    im = im.resize((max(1, int(im.width * k)), max(1, int(im.height * k))), Image.LANCZOS)
    bg = Image.new('RGB', (W, H), (24, 24, 24))
    bg.paste(im, ((W - im.width) // 2, (H - im.height) // 2))
    return bg


os.makedirs(OUT, exist_ok=True)
for part, pairs in enumerate((PAIRS[:5], PAIRS[5:]), 1):
    sh = Image.new('RGB', (2 * W + 3 * PAD, len(pairs) * (H + CAP + PAD) + PAD), 'white')
    d = ImageDraw.Draw(sh)
    for r, (g, ref, title, credit) in enumerate(pairs):
        y = PAD + r * (H + CAP + PAD)
        d.text((PAD, y + 5), f'{title}: spelet', fill='black', font=font)
        d.text((2 * PAD + W, y + 5), f'Foto: {credit}', fill='black', font=font)
        for f, x in ((os.path.join(SPEL, f'spel_{g}.png'), PAD), (os.path.join(REF, ref), 2 * PAD + W)):
            if os.path.exists(f):
                sh.paste(fit(Image.open(f)), (x, y + CAP))
            else:
                print('missing', f)
    f = os.path.join(OUT, f'jamforelse_{part}.jpg')
    sh.save(f, quality=86)
    print(f, sh.size)
