"""Príprava elfských pomocníkov z PixelLabu (drevík z dielne, druidka z kaplnky): vyberie a zoradí snímky a chybné nahradí
– drevík: chôdza na východ a juhovýchod má ruky cez telo (berie sa zrkadlová zo západu / juhozápadu), na západ kladivo mizne;
  útok na sever má biele kladivo v opačnej ruke, na SV a SZ svetlú hlavicu – prefarbí sa na drevo
– druidka: útok na SZ stráca palicu (zrkadlový SV), na juh a sever je pokazená 2. snímka, chôdza do boku sa rozpadá

Použitie: python tools/ehelpers_fix.py stump "Grafika/7. Elfovia/postavy/opravar elf" <OUT>   (alebo: druid "…/druidka" <OUT>)
Potom: python tools/pixellab2js.py <OUT> ESTUMP_ART www/js/estump-art.js 0,1,2,3 --hd --exact   (EDRUID_ART www/js/edruid-art.js)
"""
import os, shutil, sys
from PIL import Image, ImageOps

KIND, SRC, OUT = sys.argv[1:4]
base = os.path.join(SRC, 'animations')
A = next(n for n in os.listdir(base) if n != 'Walking')
N = 48
E, SE, S, SW, W, NW, NO, NE = DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east']
WOOD = [(62, 38, 20), (110, 68, 34), (154, 112, 66), (198, 162, 114)]  # hlavica kladiva


def wood(im, box):  # biela / svetlá hlavica -> drevo, len v danom výreze
    px = im.load()
    for y in range(box[1], box[3]):
        for x in range(box[0], box[2]):
            r, g, b, a = px[x, y]
            if a and min(r, g, b) > 110 and (r - b < 50 or r > 215):
                px[x, y] = (WOOD[3] if (r + g + b) > 660 else WOOD[2]) + (255,)
    return im


def head(im):  # hlavica zdvihnutá za pňom: vyplní sa od horného okraja po obrys, vrch pňa ostane
    px = im.load(); q = [(x, y) for y in range(13) for x in range(21, N) if px[x, y][3] and min(px[x, y][:3]) > 150]; seen = set(q)
    while q:
        x, y = q.pop(); c = px[x, y]
        for a, b in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if (a, b) not in seen and b < 16 and px[a, b][3] and min(px[a, b][:3]) > 110: seen.add((a, b)); q.append((a, b))
    top = min(y for _, y in seen)
    for x, y in seen: px[x, y] = (WOOD[3] if y < top + 3 else WOOD[2]) + (255,)
    return im


def fr(kind, d, i, flip=False):  # snímka na spoločnom plátne; flip = zrkadlovo
    dd = d
    if kind == 'a' and d == NO and KIND == 'stump': dd = 'north-c1c6f6dc'
    im = Image.open(os.path.join(base, A if kind == 'a' else 'Walking', dd, 'frame_%03d.png' % i)).convert('RGBA')
    o = Image.new('RGBA', (N, N)); o.paste(im, ((N - im.width) // 2, (N - im.height) // 2))
    if KIND == 'stump' and kind == 'a' and i:
        if d == NO:  # ruky s kladivom prehodí na druhú stranu (kladivo má v pravej ako pri chôdzi), telo ostáva
            L, R = 18, 34  # stĺpce tela
            o = wood(o, (0, 0, L, N))
            m = ImageOps.mirror(o); shift = (L + R - 1) - (N - 1)
            p = Image.new('RGBA', (N, N)); p.paste(m, (shift, 0))
            p.paste(o.crop((L, 0, R, N)), (L, 0)); o = p
        elif d in (NE, NW):
            if d == NW: o = ImageOps.mirror(o)
            o = wood(head(o) if i < 3 else o, (31, 14, N, N))
            if d == NW: o = ImageOps.mirror(o)
    return ImageOps.mirror(o) if flip else o


mir = lambda ks: [k[:3] + (len(k) == 3,) for k in ks]
walk = {d: [('w', d, i) for i in range(4)] for d in DIRS}
if KIND == 'stump':
    walk[W] = [('a', W, 0), ('w', W, 0), ('w', W, 1), ('w', W, 0)]
    walk[NW] = [('w', NW, i) for i in (0, 3, 2, 3)]
    walk[NE] = [('w', NE, i) for i in (0, 1, 2, 1)]
    walk[E], walk[SE] = mir(walk[W]), mir(walk[SW])
    seq = {S: (2, 3, 4, 0), SE: (1, 3, 2, 4), E: (1, 2, 3, 4), NE: (1, 2, 3, 4), NO: (2, 2, 3, 4), NW: (1, 2, 3, 4), W: (1, 2, 3, 4), SW: (1, 3, 2, 4)}
    atk = {d: [('a', d, i) for i in seq[d]] for d in DIRS}
else:
    walk[SE] = [('w', SE, i) for i in (0, 2, 0, 2)]
    walk[W] = [('w', W, i) for i in (0, 1, 0, 1)]
    seq = {S: (0, 1, 4, 4), SE: (1, 2, 3, 4), NE: (1, 2, 3, 4), NO: (0, 1, 3, 4), W: (1, 2, 3, 4)}
    atk = {d: [('a', d, i) for i in seq[d]] for d in seq}
    for a, b in ((E, W), (NW, NE), (SW, SE)): walk[a], atk[a] = mir(walk[b]), mir(atk[b])
if os.path.isdir(OUT): shutil.rmtree(OUT)
for name, m in (('Walking', walk), ('Attack', atk)):
    for d in DIRS:
        os.makedirs(os.path.join(OUT, 'animations', name, d))
        for i, k in enumerate(m[d]): fr(*k).save(os.path.join(OUT, 'animations', name, d, 'frame_%03d.png' % i))
