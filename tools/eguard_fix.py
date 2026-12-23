"""Oprava Listového strážcu (elfovia, kasárne) z PixelLabu a príprava na prevod.
– chôdza na juh: v 1. a 2. snímke je štít otočený hranou (preblikával by), preto sa použije kresba 4. a 3. snímky s prednou nohou na druhej strane
– chôdza na západ a severozápad: v 4. snímke chýba meč, použije sa znova 2. snímka
– rotations/ sa vynechajú (majú menšie plátno 32×32), státie = prvá snímka chôdze

Použitie: python tools/eguard_fix.py "Grafika/7. Elfovia/postavy/strážca" <OUT>
Potom: python tools/pixellab2js.py <OUT> EGUARD_ART www/js/eguard-art.js 1,2,4,3 south=2,3,0,0 north=2,3,0,0 north-west=2,2,3,4 west=1,3,4,0 south-west=4,3,0,1 --hd --exact
"""
import glob, os, shutil, sys
from PIL import Image

SRC, OUT = sys.argv[1:3]
if os.path.isdir(OUT): shutil.rmtree(OUT)
for f in glob.glob(os.path.join(SRC, 'animations', '**', '*.png'), recursive=True):
    out = os.path.join(OUT, os.path.relpath(f, SRC)); os.makedirs(os.path.dirname(out), exist_ok=True); shutil.copy(f, out)
W = os.path.join(OUT, 'animations', 'Walking')
load = lambda d, i: Image.open(os.path.join(W, d, 'frame_%03d.png' % i)).convert('RGBA')
save = lambda im, d, i: im.save(os.path.join(W, d, 'frame_%03d.png' % i))
for d in ('west', 'north-west'): save(load(d, 1), d, 3)

LEG0 = 34  # od tohto riadku sú len nohy
DARK, BOOT = (26, 20, 16, 255), (58, 42, 26, 255)


def lower(im):  # v prekročení telo klesne o bod
    o = Image.new('RGBA', im.size); o.paste(im, (0, 1)); return o


def step(top, legs, plain=False):  # telo so štítom z `top`, nohy zo snímky `legs` (štít ostáva pred nohami)
    im = top.copy(); p, q = im.load(), legs.load()
    for y in range(LEG0, im.height):
        for x in range(im.width):
            if x >= 28:
                if p[x, y][3] < 128: p[x, y] = q[x, y]
            elif plain: p[x, y] = q[x, y] if x >= 15 else (0, 0, 0, 0)
            else:  # druhá noha zdvihnutá: spodný okraj zbroje a špička topánky (v 1. a 2. snímke tu prekáža hrot meča)
                p[x, y] = DARK if y == LEG0 and 18 <= x or y == LEG0 + 1 and x in (18, 22) or y == LEG0 + 2 and 19 <= x <= 21 else BOOT if y == LEG0 + 1 and 19 <= x <= 21 else (0, 0, 0, 0)
    return im


a, b, c, e = (load('south', i) for i in range(4))
for i, im in enumerate((e, step(lower(e), c, True), step(e, a), step(lower(e), a))): save(im, 'south', i)
