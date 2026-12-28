"""Farba trpaslíkov (2026-12-28): PixelLab kresby majú látku, zástavy a runy fialové, v hre sú ľadovo biele.

Prefarbí fialové odtiene v paletách hotových súborov www/js/n*-art.js a www/js/nordic-*-art.js (zdrojové kresby v Grafika/ ostanú).
Spusti po každom novom prevode trpasličej kresby: python tools/nordic_white.py   (opakované spustenie nič nepokazí)
Odtiene bielej poznáva aj nakazenie (INF_FACTION.nordic v sprites.js) – pri zmene uprav obe miesta.
"""
import colorsys
import glob
import os
import re

JS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'www', 'js')


def white(m):
    h = m.group(0)
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))
    H, S, V = colorsys.rgb_to_hsv(r, g, b)
    if not (250 <= H * 360 <= 300 and S >= .4 and V >= .25):
        return h
    return '#556688' if V < .42 else '#8899bb' if V < .6 else '#ccddee' if V < .85 else '#ddeeff'


for f in sorted(set(glob.glob(os.path.join(JS, 'n*-art.js')))):
    with open(f, encoding='utf8', newline='') as fh:
        s = fh.read()
    t = re.sub(r'(?<=")#[0-9a-fA-F]{6}(?=")', white, s)  # len farby v úvodzovkách – riadky kresby môžu obsahovať podobné znaky
    if t != s:
        with open(f, 'w', encoding='utf8', newline='') as fh:
            fh.write(t)
        print(os.path.basename(f))

# runa na kladive erbu v menu (img/erby/severania.png, skladá tools/menu_crests.py)
from PIL import Image
p = os.path.join(JS, '..', 'img', 'erby', 'severania.png')
im = Image.open(p).convert('RGBA')
px, n = im.load(), 0
for y in range(im.height):
    for x in range(im.width):
        r, g, b, a = px[x, y]
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if a and 250 <= h * 360 <= 300 and s >= .3 and v >= .3:
            px[x, y] = ((255, 255, 255) if v > .85 else (200, 228, 248) if v > .6 else (120, 160, 200)) + (a,)
            n += 1
if n:
    im.save(p)
    print('severania.png', n)
