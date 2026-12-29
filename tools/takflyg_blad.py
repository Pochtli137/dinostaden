#!/usr/bin/env python3
"""The sheet for Kim of the roof flight (docs/takflyg.md): the pictures the judge took of a whole tour
(web/scripts/takflyg_spel.mjs with REALTID=1, blender/cache/takflyg/spel/) laid out in order with a short
heading each.   python3 tools/takflyg_blad.py [tangent|pek]   ->  blender/cache/takflyg/kim_takflyg.png"""
import glob, os, sys
from PIL import Image, ImageDraw, ImageFont

TAG = sys.argv[1] if len(sys.argv) > 1 else 'tangent'
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'blender', 'cache', 'takflyg', 'spel')
OUT = os.path.join(HERE, '..', 'blender', 'cache', 'takflyg', 'kim_takflyg.png')
FRAMES = [
    ('tornet', 'Från Kastellets torn'),
    ('strommen', 'Över Strömmen byggs Gamla stan'),
    ('anfall_1_undan', 'En flygödla anfaller: hon svänger undan'),
    ('anfall_2_kommer', 'Nästa syns och hörs i förväg'),
    ('mot_borshuset', 'Flygödlan landar själv vid stjärnan'),
    ('borshuset_landad', 'På Börshusets tak'),
    ('gar_pa_taket', 'Hon går på taket'),
    ('stjarnan', 'Stjärnan tagen'),
    ('vid_flygodlan', 'Vid flygödlan: upp igen'),
    ('anfall_3_dyker', 'Flyger hon rakt fram'),
    ('traffad', 'når den henne'),
    ('glider', 'Flygödlan glider till närmaste tak'),
    ('tak_efter_traff', 'Trygg på taket'),
    ('hem_over_vattnet', 'Hem över vattnet'),
    ('tornet_landad', 'Den landar på tornet som förut'),
    ('efter', 'Hos Ebba igen'),
]
W, H, BAND, COLS = 640, 360, 40, 4
font = None
for f in ('/System/Library/Fonts/Helvetica.ttc', '/System/Library/Fonts/Supplemental/Arial.ttf'):
    if os.path.exists(f):
        font = ImageFont.truetype(f, 22)
        break
rows = (len(FRAMES) + COLS - 1) // COLS
sheet = Image.new('RGB', (COLS * W, rows * (H + BAND)), (24, 24, 24))
d = ImageDraw.Draw(sheet)
for i, (name, text) in enumerate(FRAMES):
    hits = sorted(glob.glob(os.path.join(SRC, f'{TAG}_*_{name}.png')))
    x, y = (i % COLS) * W, (i // COLS) * (H + BAND)
    d.text((x + 10, y + 8), f'{i + 1}. {text}', fill=(240, 236, 224), font=font)
    if not hits:
        continue
    im = Image.open(hits[-1]).convert('RGB').resize((W, H), Image.LANCZOS)
    sheet.paste(im, (x, y + BAND))
sheet.save(OUT)
print(OUT)
