"""Oprava Listového strážcu (elfovia, kasárne) z PixelLabu a príprava na prevod.
– chôdza na juh: v 1. a 2. snímke je štít otočený hranou (preblikával by), preto sa použije kresba 4. a 3. snímky s prednou nohou na druhej strane
– chôdza na západ a severozápad: v 4. snímke chýba meč, použije sa znova 2. snímka
– rotations/ sa vynechajú (majú menšie plátno 32×32), státie = prvá snímka chôdze

Použitie: python tools/eguard_fix.py "Grafika/7. Elfovia/postavy/strážca" <OUT>
Potom: python tools/pixellab2js.py <OUT> EGUARD_ART www/js/eguard-art.js 1,2,4,3 south=2,3,0,0 north=1,2,3,4 north-west=2,2,3,4 west=1,3,4,0 south-west=4,3,0,1 --hd --exact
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

# útok na sever: v snímkach z PixelLabu meč zmizol za telom, preto sa skladá zo státia – ruka s mečom sa kreslí nanovo:
# napriahnutie vpravo dolu, meč hore vpravo, sek cez vrch dopredu (za hlavou), dokončenie vľavo
A = next(d for d in glob.glob(os.path.join(OUT, 'animations', '*')) if 'Sword_slash' in d)
base = Image.open(os.path.join(A, 'north', 'frame_000.png')).convert('RGBA')
import math
K, STEEL, SHADE, GOLD, GOLD2, SKIN, SKIN2, SLEEVE = (26, 20, 16, 255), (208, 212, 216, 255), (154, 160, 168, 255), (240, 200, 72, 255), (200, 154, 42, 255), (232, 200, 168, 255), (200, 160, 136, 255), (216, 204, 180, 255)
bp = base.load()
for y in range(9, 35):
    for x in range(32, 41):
        if (x >= 35 or y >= 26) and (x, y) != (32, 32): bp[x, y] = (0, 0, 0, 0)


def arm(hand, ang, front):
    lay = Image.new('RGBA', base.size); p = lay.load(); fill = {}
    ux, uy = math.cos(math.radians(ang)), math.sin(math.radians(ang)); hx, hy = hand
    def line(x0, y0, x1, y1, col):
        n = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
        for i in range(n + 1): fill[round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n)] = col
    line(33, 25, hx, hy, SLEEVE); line(33, 26, hx, hy + 1, SLEEVE)
    line(hx + ux * 3, hy + uy * 3, hx + ux * 16, hy + uy * 16, STEEL)
    line(hx - ux * 3, hy - uy * 3, hx - ux * 2, hy - uy * 2, GOLD2)
    for s in (-1, 0, 1): fill[round(hx + ux * 2 - uy * s), round(hy + uy * 2 + ux * s)] = GOLD if s == 0 else GOLD2
    for dx, dy, c in ((0, 0, SKIN), (-1, 0, SKIN2), (0, 1, SKIN2)): fill[hx + dx, hy + dy] = c
    for x, y in fill:
        for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            q = (x + a, y + b)
            if q not in fill and 0 <= q[0] < 48 and 0 <= q[1] < 48: p[q] = K
    for (x, y), c in fill.items():
        if 0 <= x < 48 and 0 <= y < 48: p[x, y] = c
    im = Image.new('RGBA', base.size)
    for l in ((base, lay) if front else (lay, base)): im.alpha_composite(l)
    return im


for i, (hand, ang, front) in enumerate((((37, 30), 35, True), ((38, 21), -62, True), ((36, 18), -108, False), ((34, 19), -158, False))):
    arm(hand, ang, front).save(os.path.join(A, 'north', 'frame_%03d.png' % (i + 1)))
