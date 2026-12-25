"""Príprava kosteného jazdca (nemŕtvi) z PixelLabu: klus (snímky 1–4, státie = 0.), útok kopijou zoradený na napriahnutie, vrchol, bod, dokončenie.
– na juh a na sever kopija v útoku mieri zle alebo mizne: skladá sa zo státia, kopija sa posúva v ruke (na juh otočená hrotom dole)
– klus na sever: v dvoch snímkach sú nohy koňa čierne, dostanú kosť; klus na juhovýchod: odstránený plášť, ktorý na dve snímky vyletí

Použitie: python tools/urider_fix.py "Grafika/4. Nemrtvý/postavy/un jazdec" <OUT>
Potom: python tools/pixellab2js.py <OUT> URIDER_ART www/js/urider-art.js 0,1,2,3 --hd --exact
"""
import os, shutil, sys
from PIL import Image

SRC, OUT = sys.argv[1:3]
base = os.path.join(SRC, 'animations')
WALK = next(n for n in os.listdir(base) if n.startswith('Skeleton_horse'))
ATK = next(n for n in os.listdir(base) if n.startswith('Black_knight'))
E, SE, S, SW, W, NW, NO, NE = DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east']
NONE, BONE = (0, 0, 0, 0), (168, 160, 140, 255)
SEQ = {E: (1, 3, 4, 1), SE: (2, 3, 4, 3), SW: (1, 3, 4, 1), W: (1, 3, 4, 1), NW: (1, 3, 4, 1), NE: (3, 3, 4, 1)}
# kopija v státí: riadky od–do, stĺpce hrotu (po riadok tip) a žrde, riadky ruky; posuny pre 4 snímky (na juh je kopija prevrátená)
LANCE = {S: dict(y=(10, 46), tip=16, wide=(22, 28), pole=(24, 25), hand=(33, 36), edge=26, moves=(-3, -5, 14, 7)),
         NO: dict(y=(11, 46), tip=17, wide=(44, 50), pole=(46, 47), hand=(34, 36), edge=None, moves=(5, 8, -7, -3))}


def fr(kind, d, i):
    im = Image.open(os.path.join(base, WALK if kind == 'w' else ATK, d, 'frame_%03d.png' % i)).convert('RGBA'); px = im.load()
    if kind == 'w' and d == NO and i in (2, 3):
        o = im.copy().load()
        for y in range(47, im.height - 1):
            for x in range(30, 45):
                if o[x, y][3] and max(o[x, y][:3]) < 90 and all(o[a, b][3] for a, b in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))) and not 36 <= x <= 39: px[x, y] = BONE
    if kind == 'w' and d == SE and i in (2, 3):
        for y in range(26, 36):
            for x in range(0, 27):
                if px[x, y][3] and max(px[x, y][:3]) < 60: px[x, y] = NONE
    return im


def thrust(d, k):
    im = fr('w', d, 0); px = im.load(); c = LANCE[d]; y0, y1 = c['y']; L = []
    for y in range(y0, y1 + 1):
        if c['hand'][0] <= y <= c['hand'][1]:  # pod rukou žrď pokračuje
            L += [(c['pole'][0], y, (14, 14, 20, 255)), (c['pole'][1], y, (36, 32, 30, 255))]; continue
        a, b = c['wide'] if y <= c['tip'] else c['pole']
        if c['edge'] and y > c['hand'][1]: b = c['edge']
        for x in range(a, b + 1):
            if px[x, y][3]:
                if x <= c['pole'][1] or y <= c['tip']: L.append((x, y, px[x, y]))
                px[x, y] = NONE
    hand = [(x, y, px[x, y]) for y in range(c['hand'][0], c['hand'][1] + 1) for x in range(c['wide'][0], c['wide'][1] + 1) if px[x, y][3]]
    for x, y, col in L:
        ny = (y0 + y1 - y if d == S else y) + c['moves'][k]
        px[x, ny] = col
    for x, y, col in hand: px[x, y] = col
    return im


if os.path.isdir(OUT): shutil.rmtree(OUT)
os.makedirs(os.path.join(OUT, 'rotations'))
for d in DIRS:
    fr('w', d, 0).save(os.path.join(OUT, 'rotations', d + '.png'))
    atk = [thrust(d, k) for k in range(4)] if d in LANCE else [fr('a', d, i) for i in SEQ[d]]
    for name, ims in (('Walking', [fr('w', d, i) for i in (1, 2, 3, 4)]), ('Attack', atk)):
        os.makedirs(os.path.join(OUT, 'animations', name, d))
        for j, im in enumerate(ims): im.save(os.path.join(OUT, 'animations', name, d, 'frame_%03d.png' % j))
