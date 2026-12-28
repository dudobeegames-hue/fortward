"""Trpasličí kuchár (liečiteľ) a kováč (opravár) z PixelLabu: chôdza, útok zoradený na napriahnutie, vrchol, podanie polievky / úder, návrat.
– kuchár: juhovýchod a východ v chôdzi sú zrkadlový juhozápad a západ (naberačka splývala so zásterou); kováč: východný úder je zrkadlový západný (hlava bola odrezaná)

Použitie: python tools/nhelpers_fix.py cook|smith "<zložka postavy>" <OUT>
Potom: python tools/pixellab2js.py <OUT> NCOOK_ART www/js/ncook-art.js 0,1,2,3 --hd --exact   (NSMITH_ART, nsmith-art.js)
"""
import os, shutil, sys
from PIL import Image, ImageOps

KIND, SRC, OUT = sys.argv[1:4]
base = os.path.join(SRC, 'animations')
ATK = next(n for n in os.listdir(base) if n != 'Walking')
N = 56
E, SE, S, SW, W, NW, NO, NE = DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east']
MIR = {SE: SW, E: W}
if KIND == 'cook':
    seq = {S: (2, 3, 1, 0), SW: (2, 4, 1, 0), W: (2, 3, 4, 0), NW: (1, 3, 4, 0), NO: (1, 2, 4, 0), NE: (1, 3, 4, 0)}
    seq[SE], seq[E] = seq[SW], seq[W]; flipW = flipA = {SE, E}
else:
    seq = {S: (1, 2, 4, 0), SE: (1, 3, 4, 0), SW: (1, 3, 4, 0), W: (1, 3, 4, 0), E: (1, 3, 4, 0), NW: (1, 2, 4, 0), NO: (1, 2, 4, 0), NE: (1, 2, 4, 0)}
    flipW, flipA = set(), {E}


def fr(kind, d, i):
    flip = d in (flipW if kind == 'w' else flipA)
    im = Image.open(os.path.join(base, 'Walking' if kind == 'w' else ATK, MIR[d] if flip else d, 'frame_%03d.png' % i)).convert('RGBA')
    o = Image.new('RGBA', (N, N)); o.paste(im, ((N - im.width) // 2, (N - im.height) // 2)); px = o.load()
    for y in range(N):
        for x in range(N):
            if px[x, y] == (90, 62, 42, 255): px[x, y] = (85, 51, 34, 255)  # hra zaokrúhľuje farby: #5a3e2a by zolivovela
    return ImageOps.mirror(o) if flip else o


if os.path.isdir(OUT): shutil.rmtree(OUT)
os.makedirs(os.path.join(OUT, 'rotations'))
for d in DIRS:
    fr('w', d, 0).save(os.path.join(OUT, 'rotations', d + '.png'))
    for name, ks in (('Walking', [('w', i) for i in range(4)]), ('Attack', [('a', i) for i in seq[d]])):
        os.makedirs(os.path.join(OUT, 'animations', name, d))
        for j, (k, i) in enumerate(ks): fr(k, d, i).save(os.path.join(OUT, 'animations', name, d, 'frame_%03d.png' % j))
