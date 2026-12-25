"""Príprava elfského jazdca na jeleňovi z PixelLabu: klus (snímky 2–5, státie = 1.), útok kopijou zoradený na napriahnutie, vrchol, bod, dokončenie.
– juhovýchod je zrkadlový juhozápad (v klusu na JV kopija splýva s jazdcom); na juh sa jeleňovi doplnia oči; biele bodky pri kopytách stmavnú

Použitie: python tools/estag_fix.py "Grafika/7. Elfovia/postavy/jazdec" <OUT>
Potom: python tools/pixellab2js.py <OUT> ESTAG_ART www/js/estag-art.js 0,1,2,3 --hd --exact
"""
import os, shutil, sys
from PIL import Image, ImageOps

SRC, OUT = sys.argv[1:3]
base = os.path.join(SRC, 'animations')
WALK = next(n for n in os.listdir(base) if n.startswith('Stag_trot'))
ATK = next(n for n in os.listdir(base) if n.startswith('Elf_rider'))
N = 68
E, SE, S, SW, W, NW, NO, NE = DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east']
EYE = {('w', 0): 36, ('w', 1): 36, ('w', 2): 35, ('w', 3): 34, ('w', 4): 35, ('a', 1): 36, ('a', 2): 35, ('a', 4): 37}  # riadok očí v pohľade spredu


def fr(kind, d, i, flip=False):
    im = Image.open(os.path.join(base, WALK if kind == 'w' else ATK, d, 'frame_%03d.png' % i)).convert('RGBA')
    o = Image.new('RGBA', (N, N)); o.paste(im, ((N - im.width) // 2, (N - im.height) // 2)); px = o.load()
    if d == S:
        for x in (32, 35):
            for y in (0, 1): px[x, EYE[kind, i] + y] = (28, 20, 14, 255)
    bot = o.getbbox()[3]
    for y in range(bot - 9, bot):
        for x in range(N):
            if px[x, y][3] and min(px[x, y][:3]) > 190: px[x, y] = (62, 38, 20, 255)
    return ImageOps.mirror(o) if flip else o


seq = {S: (1, 2, 4, 4), E: (2, 3, 4, 3), NE: (1, 2, 3, 2), NO: (3, 1, 2, 4), NW: (2, 1, 3, 4), W: (2, 3, 4, 3), SW: (2, 3, 4, 1)}
seq[SE] = seq[SW]
if os.path.isdir(OUT): shutil.rmtree(OUT)
os.makedirs(os.path.join(OUT, 'rotations'))
for d in DIRS:
    src, flip = (SW, True) if d == SE else (d, False)
    fr('w', src, 0, flip).save(os.path.join(OUT, 'rotations', d + '.png'))
    for name, ks in (('Walking', [('w', i) for i in (1, 2, 3, 4)]), ('Attack', [('a', i) for i in seq[d]])):
        os.makedirs(os.path.join(OUT, 'animations', name, d))
        for j, (k, i) in enumerate(ks): fr(k, src, i, flip).save(os.path.join(OUT, 'animations', name, d, 'frame_%03d.png' % j))
