"""Before, after and a photo side by side for Munkbroleden and the underground station (docs/tunnelbanan.md).

    python3 -I tools/slice/tunnelbanan_blad.py [blender/cache/munkbro] [fore] [efter]

Reads <dir>/<fore>_<view>.png and <dir>/<efter>_<view>.png (web/scripts/munkbro_bilder.mjs) and the reference photos in
<dir>/ref/ (Wikimedia Commons, fetched by hand; the credits are in docs/tunnelbanan.md). Writes jamforelse_1.jpg ...
and jamforelse_karta.jpg (the view from above before and after). No photo is taken from the same point as a view:
the nearest one is shown.
"""
import os
import sys

from PIL import Image, ImageDraw

D = sys.argv[1] if len(sys.argv) > 1 else 'blender/cache/munkbro'
FORE = sys.argv[2] if len(sys.argv) > 2 else 'fore'
EFTER = sys.argv[3] if len(sys.argv) > 3 else 'efter'
# view, what it is, the reference photo and its credit
ROWS = [
    ('malartorget', 'Från Mälartorget', 'Kvarteret_Icarus__Munkbrohallen__2016b.jpg', 'Holger Ellgaard 2016, CC BY-SA 4.0'),
    ('entren', 'Där hon står vid uppgången Mälartorget', 'Kvarteret_Icarus__Munkbrohallen__2016a.jpg', 'Holger Ellgaard 2016, CC BY-SA 4.0'),
    ('munkbron', 'Från Munkbron söderut', 'Munkbroleden_2009.jpg', 'Holger Ellgaard 2009, CC BY-SA 3.0 (norrut, från andra hållet)'),
    ('slussen', 'Från Slussenhållet', 'Slussen__Stockholm__Sweden._View_from_Katarinahissen._Gamla_stan__Riddarholm_and_Stockholms_stadshus_in_the_background.jpg', 'Commons 2025, CC BY 4.0 (från Katarinahissen)'),
    ('kajen', 'Från kajen vid södra uppgången', 'Ing_ng_till_Tunnelbanan_-_Gamla_Stan_1.jpg', 'AleWi 2016, CC0'),
    ('entren_syd', 'Där hon står vid uppgången Munkbroleden', 'Ing_ng_till_Tunnelbanan_-_Gamla_Stan_1.jpg', 'AleWi 2016, CC0'),
    ('leden_mitt', 'Mitt på Munkbroleden', 'Munkbroleden_2009.jpg', 'Holger Ellgaard 2009, CC BY-SA 3.0'),
    ('riddarholmen', 'Vid tunnelmynningen på Munkbrohamnen', 'Gamla_stans_tunnelbanestation_July_2015.jpg', 'Arild Vågen 2015, CC BY-SA 4.0'),
    ('taken', 'Över muren mot taken', 'Centralbron_s_dra_del_2011.jpg', 'Holger Ellgaard 2011, CC BY-SA 3.0'),
    ('snett', 'Uppifrån sydost', 'Centralbron_s_dra_del_2011.jpg', 'Holger Ellgaard 2011, CC BY-SA 3.0'),
]
CW, CH = 640, 360


def cell(path, label):
    im = Image.new('RGB', (CW, CH + 22), (24, 24, 24))
    if os.path.exists(path):
        p = Image.open(path).convert('RGB')
        p.thumbnail((CW, CH))
        im.paste(p, ((CW - p.width) // 2, (CH - p.height) // 2))
    ImageDraw.Draw(im).text((6, CH + 5), label, fill=(240, 240, 240))
    return im


def main():
    per = 5
    for k in range(0, len(ROWS), per):
        rows = ROWS[k:k + per]
        sh = Image.new('RGB', (3 * CW, len(rows) * (CH + 22)), (24, 24, 24))
        for i, (v, what, ref, cred) in enumerate(rows):
            y = i * (CH + 22)
            sh.paste(cell(os.path.join(D, f'{FORE}_{v}.png'), f'{what}: före'), (0, y))
            sh.paste(cell(os.path.join(D, f'{EFTER}_{v}.png'), f'{what}: efter'), (CW, y))
            sh.paste(cell(os.path.join(D, 'ref', ref), f'Foto: {cred}'), (2 * CW, y))
        out = os.path.join(D, f'jamforelse_{k // per + 1}.jpg')
        sh.save(out, quality=88)
        print(out)
    sh = Image.new('RGB', (2 * CW, CH + 22), (24, 24, 24))
    sh.paste(cell(os.path.join(D, f'{FORE}_uppifran.png'), 'Uppifrån: före'), (0, 0))
    sh.paste(cell(os.path.join(D, f'{EFTER}_uppifran.png'), 'Uppifrån: efter'), (CW, 0))
    sh.save(os.path.join(D, 'jamforelse_uppifran.jpg'), quality=88)


if __name__ == '__main__':
    main()
