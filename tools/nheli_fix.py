"""Trpasličí vrtuľník z PixelLabu (len 8 státí): vrtuľa sa odstráni a nakreslí nanovo v 4 uhloch (let), útok = tie isté snímky bez bomby.
– severozápad je zrkadlový severovýchod (vrtuľa zakrývala prilbu, tá je domaľovaná), osamelé svetlé body na okraji stmavnú a chýbajúci obrys sa doplní

Použitie: python tools/nheli_fix.py "Grafika/6. Seversky trpaslici/postavy/heli" <OUT>
Potom: python tools/pixellab2js.py <OUT> NHELI_ART www/js/nheli-art.js 0,1,2,3 --hd --exact
"""
import math, os, shutil, sys
from PIL import Image, ImageOps

SRC, OUT = sys.argv[1:3]
N = 48; P = 2  # plátno s okrajom
E, SE, S, SW, W, NW, NO, NE = DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east']
C = lambda h: (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)
INK, WOOD, WOOD_D, WOOD_L = C('14141a'), C('86603e'), C('553322'), C('cf8454')
HUB = {S: (22, 8), NO: (22, 9), SE: (18, 9), E: (18, 9), W: (26, 9), SW: (26, 9), NE: (18, 10)}
# (x0, y0, x1, y1) vrátane – oblasti pôvodnej vrtule
CUT = {S: [(0, 0, 43, 10), (0, 11, 21, 11), (24, 11, 43, 11)], NO: [(0, 0, 43, 10), (0, 11, 21, 12), (24, 11, 43, 12)],
       SE: [(0, 0, 17, 16), (18, 0, 43, 10), (20, 11, 43, 12)], E: [(0, 0, 17, 17), (18, 0, 43, 10), (20, 11, 43, 13)],
       W: [(0, 0, 43, 10), (0, 11, 25, 13), (28, 11, 43, 17)], SW: [(0, 0, 43, 10), (0, 11, 25, 12), (28, 11, 43, 16)],
       NE: [(0, 0, 43, 11), (0, 12, 17, 14), (20, 12, 43, 17)]}
MAST = {SE: (18, 11, 13), E: (18, 11, 13), W: (26, 11, 13), SW: (26, 11, 13), NE: (18, 12, 14), S: (22, 11, 11), NO: (22, 11, 12)}
BOMB = {S: (19, 36, 26, 42), SE: (27, 35, 31, 41), E: (32, 32, 36, 37), W: (8, 32, 13, 37), SW: (12, 36, 18, 41), NO: (20, 38, 26, 43)}
DARK = {C('14141a'), C('26282f'), C('3c3f49'), C('c4cad4')}
HEAD = {13: (22, 25), 14: (20, 26), 15: (20, 27), 16: (20, 28), 17: (20, 28)}


def hull(d, bomb):
    im = Image.open(os.path.join(SRC, 'rotations', d + '.png')).convert('RGBA'); px = im.load(); w, h = im.size
    for x0, y0, x1, y1 in CUT[d]:
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1): px[x, y] = (0, 0, 0, 0)
    x, a, b = MAST[d]
    for y in range(a, b + 1): px[x, y] = C('787d8a'); px[x + 1, y] = INK if d != NE else C('c4cad4')
    if d == NE:
        for y, (a, b) in HEAD.items():
            for x in range(a, b + 1): px[x, y] = C('4a2418') if x == b or (y == 13) else C('553322') if x < 22 and y > 14 else C('7a3e26')
    if not bomb and d in BOMB:
        x0, y0, x1, y1 = BOMB[d]
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if px[x, y] in DARK: px[x, y] = (0, 0, 0, 0)
    clear = lambda x, y: not (0 <= x < w and 0 <= y < h) or px[x, y][3] == 0
    edge = [(x, y) for y in range(h) for x in range(w) if px[x, y] == C('c4cad4') and any(clear(x + i, y + j) for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
    for x, y in edge: px[x, y] = INK
    for y in range(h):
        for x in range(w):
            if px[x, y] == C('5a3e2a'): px[x, y] = WOOD_D  # hra zaokrúhľuje farby, #5a3e2a by zolivovela
    o = Image.new('RGBA', (N, N)); o.paste(im, (P, P)); q = o.load()
    lum = lambda p: p[3] and p[0] * .3 + p[1] * .59 + p[2] * .11 > 42
    add = [(x, y) for y in range(1, N - 1) for x in range(1, N - 1) if not q[x, y][3] and any(lum(q[x + i, y + j]) for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
    for x, y in add: q[x, y] = INK
    return o


def rotor(o, d, k):
    hx, hy = HUB[d][0] + P + .5, HUB[d][1] + P; t = math.radians(12 + 45 * k); c, s = math.cos(t), math.sin(t); q = o.load(); blade = {}
    for y in range(N):
        for x in range(N):
            dx, dy = x - hx, (y - hy) / .42; u, v = dx * c + dy * s, -dx * s + dy * c
            if abs(u) <= 15.5 and abs(v) <= (2.5 if abs(u) > 5 else 1.6): blade[x, y] = WOOD_L if abs(u) > 13.2 else WOOD_D if (v > 1.1) == (u > 0) else WOOD
    for x, y in blade:
        for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if (x + i, y + j) not in blade and 0 <= x + i < N and 0 <= y + j < N: q[x + i, y + j] = INK
    for (x, y), col in blade.items(): q[x, y] = col
    x, y = HUB[d][0] + P, HUB[d][1] + P
    for i in range(-1, 3):
        for j in range(-2, 2): 
            if (i, j) not in ((-1, -2), (2, -2), (-1, 1), (2, 1)): q[x + i, y + j] = INK
    q[x, y - 1] = C('c4cad4'); q[x + 1, y - 1] = C('9da3af'); q[x, y] = C('787d8a'); q[x + 1, y] = C('575b67')
    return o


def frame(d, k, bomb):
    if d == NW:
        m = ImageOps.mirror(frame(NE, k, bomb)); o = Image.new('RGBA', (N, N)); o.paste(m, (1, 0)); return o
    return rotor(hull(d, bomb), d, k)


if os.path.isdir(OUT): shutil.rmtree(OUT)
os.makedirs(os.path.join(OUT, 'rotations'))
for d in DIRS:
    frame(d, 0, True).save(os.path.join(OUT, 'rotations', d + '.png'))
    for name in ('Walking', 'Attack'):
        os.makedirs(os.path.join(OUT, 'animations', name, d))
        for k in range(4): frame(d, k, name == 'Walking').save(os.path.join(OUT, 'animations', name, d, 'frame_%03d.png' % k))
