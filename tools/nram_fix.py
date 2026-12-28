"""Príprava trpasličieho jazdca na baranovi z PixelLabu: cval (snímky 2–5, státie = 1.), útok zoradený na napriahnutie, vrchol, náraz, dokončenie.
– státie a cval na juhovýchod sú zrkadlový juhozápad (kladivo splývalo s bradou a chýbala deka); biela bodka na ňufáku pri behu doľava je telová

Použitie: python tools/nram_fix.py "Grafika/6. Seversky trpaslici/postavy/jazdec" <OUT>
Potom: python tools/pixellab2js.py <OUT> NRAM_ART www/js/nram-art.js 0,1,2,3 --hd --exact
"""
import os, shutil, sys
from PIL import Image, ImageOps

SRC, OUT = sys.argv[1:3]
base = os.path.join(SRC, 'animations')
WALK = next(n for n in os.listdir(base) if n.startswith('Ram_gallop'))
ATK = next(n for n in os.listdir(base) if n.startswith('Ram_headbutt'))
N = 72
E, SE, S, SW, W, NW, NO, NE = DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east']


def fr(kind, d, i):
    flip = kind == 'w' and d == SE
    im = Image.open(os.path.join(base, WALK if kind == 'w' else ATK, SW if flip else d, 'frame_%03d.png' % i)).convert('RGBA')
    o = Image.new('RGBA', (N, N)); o.paste(im, ((N - im.width) // 2, (N - im.height) // 2))
    if kind == 'w' and d == W:
        for y in range(38, 50):
            for x in range(20):
                p = o.getpixel((x, y))
                if p[3] and min(p[:3]) > 190: o.putpixel((x, y), (236, 180, 138, 255))
    px = o.load()
    for y in range(N):
        for x in range(N):
            if px[x, y] == (90, 62, 42, 255): px[x, y] = (85, 51, 34, 255)  # hra zaokrúhľuje farby (snapC): #5a3e2a by zolivovela
    return ImageOps.mirror(o) if flip else o


seq = {S: (1, 3, 4, 0), SE: (3, 4, 1, 2), E: (2, 3, 4, 0), NE: (1, 2, 3, 4), NO: (1, 1, 2, 0), NW: (1, 2, 3, 4), W: (2, 3, 4, 0), SW: (3, 4, 1, 2)}
if os.path.isdir(OUT): shutil.rmtree(OUT)
os.makedirs(os.path.join(OUT, 'rotations'))
for d in DIRS:
    fr('w', d, 0).save(os.path.join(OUT, 'rotations', d + '.png'))
    for name, ks in (('Walking', [('w', i) for i in (1, 2, 3, 4)]), ('Attack', [('a', i) for i in seq[d]])):
        os.makedirs(os.path.join(OUT, 'animations', name, d))
        for j, (k, i) in enumerate(ks): fr(k, d, i).save(os.path.join(OUT, 'animations', name, d, 'frame_%03d.png' % j))
