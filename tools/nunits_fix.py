"""Príprava trpaslíčích jednotiek z PixelLabu: štítonoš (shield), berserker (berserk), kušostrelec (xbow).
Vyberie a zoradí snímky útoku (2× napriahnutie, zásah, dokončenie; kuša: zdvihnutie, napnutie, nabitá, výstrel) a opraví chybné:
– štítonoš: pri chôdzi sa štít zúžil, pokrivil alebo zmizlo kladivo (doplnené zo susednej snímky); šikmo dozadu chýbalo napriahnutie a štít sa zmenil
– berserker: pri úderoch spredu zmizla druhá sekera a ostali zvyšky švihu
– kušostrelec: chôdza na západ a juhozápad je zrkadlová (kuša ako pri streľbe), z kapucne zozadu zmizol „úsmev“, biele fľaky na opasku sú medené

Použitie: python tools/nunits_fix.py shield|berserk|xbow "Grafika/6. Seversky trpaslici/postavy/<priečinok>" <OUT>
Potom: python tools/pixellab2js.py <OUT> NSHIELD_ART www/js/nshield-art.js 0,1,2,3 --hd --exact   (NBERSERK_ART, NXBOW_ART)
"""
import os, shutil, sys
from PIL import Image, ImageOps

KIND, SRC, OUT = sys.argv[1:4]
base = os.path.join(SRC, 'animations')
A = next(n for n in os.listdir(base) if 'attack' in n.lower())
N, OX, OY = 64, 10, 14  # spoločné plátno; súradnice opráv sú od bodu OX, OY
E, SE, S, SW, W, NW, NO, NE = DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east']
WHITE, VIO, DVIO, COPPER = (240, 244, 248), (122, 72, 200), (74, 42, 128), (168, 92, 56)


def fr(t, d, i):
    im = Image.open(os.path.join(base, A if t == 'a' else 'Walking', d, 'frame_%03d.png' % i)).convert('RGBA')
    o = Image.new('RGBA', (N, N)); o.paste(im, ((N - im.width) // 2, (N - im.height) // 2))
    return o


def comps(im, ok):  # súvislé plochy bodov, pre ktoré platí ok
    px, seen, out = im.load(), set(), []
    for y in range(N):
        for x in range(N):
            if (x, y) in seen or not ok(px[x, y]): continue
            seen.add((x, y)); c = [(x, y)]
            for a, b in c:
                for q in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1)):
                    if 0 <= q[0] < N and 0 <= q[1] < N and q not in seen and ok(px[q]): seen.add(q); c.append(q)
            out.append(c)
    return out


def main_only(im):  # odletujúce kúsky švihu preč
    im = im.copy()
    for c in sorted(comps(im, lambda p: p[3] > 127), key=len)[:-1]:
        for q in c: im.putpixel(q, (0, 0, 0, 0))
    return im


def clear(im, x0, y0, x1, y1, col=None):
    im = im.copy()
    for y in range(y0 + OY, y1 + OY + 1):
        for x in range(x0 + OX, x1 + OX + 1):
            if col is None or im.getpixel((x, y))[:3] == col: im.putpixel((x, y), (0, 0, 0, 0))
    return im


def put(im, src, x0, y0, x1, y1, dx=0, dy=0, under=False):  # prenesie výrez zo src (under = len do prázdnych bodov)
    im = im.copy()
    for y in range(y0 + OY, y1 + OY + 1):
        for x in range(x0 + OX, x1 + OX + 1):
            p = src.getpixel((x, y))
            if p[3] > 127 and not (under and im.getpixel((x + dx, y + dy))[3] > 127): im.putpixel((x + dx, y + dy), p)
    return im


walk = {d: [fr('w', d, i) for i in range(4)] for d in DIRS}
at = lambda d, *q: [main_only(fr('a', d, i)) for i in q]
if KIND == 'shield':
    w = walk
    for i in (1, 2): w[S][i] = put(clear(w[S][i], 31, 5, 43, 30), w[S][3], 28, 12, 43, 31)
    w[SE][1] = put(clear(w[SE][1], 31, 8, 43, 28), w[SE][2], 31, 8, 43, 31, under=True)
    for i in (1, 2): w[E][i] = put(w[E][i], w[E][0], 28, 9, 36, 29, under=True)
    w[NW][3] = put(clear(w[NW][3], 0, 5, 14, 27), w[NW][0], 8, 13, 17, 32)
    w[W][3] = put(w[W][3], w[W][0], 5, 15, 18, 28, under=True)
    for i, x in ((1, 25), (3, 22)): w[SW][i] = put(clear(w[SW][i], x, 15, 43, 39), w[SW][0], 24, 15, 43, 34)
    w[SW][3] = put(w[SW][3], w[SW][0], 19, 12, 25, 33, under=True)
    n1, ne = fr('a', NO, 1), fr('a', NE, 0)
    up = put(clear(ne, 32, 10, 43, 27), n1, 29, 5, 41, 19, 2, 1)
    fix = lambda i: put(clear(fr('a', NE, i), 0, 5, 14, 27), ne, 8, 5, 17, 28, under=True)
    sw1 = clear(main_only(fr('a', SW, 1)), 30, 0, 43, 5, WHITE)
    atk = {S: at(S, 1, 2, 3, 4), SE: at(SE, 1, 2, 3, 4), E: at(E, 1, 2, 3, 4), NE: [up, up, fix(3), fix(4)], NO: at(NO, 1, 1, 4, 0),
           NW: at(NW, 1, 2, 3, 4), W: at(W, 1, 2, 4, 0), SW: [sw1, sw1] + at(SW, 3, 4)}
elif KIND == 'berserk':
    a0 = fr('a', S, 0)
    atk = {S: [put(f, a0, 36, 19, 43, 30, dx, dy, True) for f, dx, dy in zip(at(S, 1, 2, 3, 4), (-3, -3, 1, 1), (0, 0, 1, 1))],
           SE: at(SE, 1, 2, 3, 0), E: at(E, 2, 1, 3, 4), NE: at(NE, 1, 2, 3, 4), NO: at(NO, 1, 2, 3) + [walk[NO][0]],
           NW: at(NW, 1, 2, 4, 3), W: at(W, 2, 1, 3, 4), SW: at(SW, 2, 1, 3, 4)}
else:
    def belt(f):  # biele fľaky pri opasku
        for y in range(21 + OY, 27 + OY):
            for x in range(N):
                if f.getpixel((x, y))[:3] == WHITE: f.putpixel((x, y), COPPER + (255,))
        return f

    def hood(f):  # tmavý oblúčik uprostred kapucne
        for c in comps(f, lambda p: p[:3] == DVIO and p[3] > 127):
            if max(y for x, y in c) - OY < 15 and len(c) < 12:
                for q in c: f.putpixel(q, VIO + (255,))
        return f
    mir = lambda l: [ImageOps.mirror(f) for f in l]
    atk = {S: at(S, 1, 2, 4, 3), SE: at(SE, 1, 2, 3, 4), E: [belt(f) for f in at(E, 0, 2, 4, 3)], NE: at(NE, 1, 2, 3, 4), NO: [hood(f) for f in at(NO, 1, 2, 3, 4)], NW: at(NW, 1, 2, 3, 4)}
    atk[W], atk[SW] = mir(atk[E]), mir(atk[SE])
    walk[W], walk[SW] = mir(walk[E]), mir(walk[SE])
    walk[NO] = [hood(f) for f in walk[NO]]
if os.path.isdir(OUT): shutil.rmtree(OUT)
for name, m in (('Walking', walk), ('Attack', atk)):
    for d in DIRS:
        os.makedirs(os.path.join(OUT, 'animations', name, d))
        for i, f in enumerate(m[d]): f.save(os.path.join(OUT, 'animations', name, d, 'frame_%03d.png' % i))
