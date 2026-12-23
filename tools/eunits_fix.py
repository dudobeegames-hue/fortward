"""Príprava elfského glejvára a lukostrelca z PixelLabu: vyberie a zoradí snímky (útok: napriahnutie, vrchol, zásah, dokončenie;
luk: zdvihnutie, napínanie, plný nátah, výstrel) a chybné nahradí zrkadlovými z opačnej strany:
– glejvár: chôdza na západ stráca zbraň (3. a 4. snímka), na východ má zašednuté farby (1.–3.)
– lukostrelec: útok na západ má tuniku farby pleti, pri chôdzi na západ a juhozápad drží luk inak ako pri streľbe

Použitie: python tools/eunits_fix.py glaive "Grafika/7. Elfovia/postavy/glevjar" <OUT>   (alebo: archer "…/lukostrelec elf" <OUT>)
Potom: python tools/pixellab2js.py <OUT> EGLAIVE_ART www/js/eglaive-art.js 0,1,2,3 --hd --exact   (EARCHER_ART www/js/earcher-art.js)
"""
import os, shutil, sys
from PIL import Image, ImageOps

KIND, SRC, OUT = sys.argv[1:4]
base = os.path.join(SRC, 'animations')
A = next(n for n in os.listdir(base) if 'attack' in n.lower())
N = 64
E, SE, S, SW, W, NW, NO, NE = DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east']


def fr(kind, d, i, flip=False):  # snímka na spoločnom plátne; flip = zrkadlovo
    im = Image.open(os.path.join(base, A if kind == 'a' else 'Walking', d, 'frame_%03d.png' % i)).convert('RGBA')
    o = Image.new('RGBA', (N, N)); o.paste(im, ((N - im.width) // 2, (N - im.height) // 2))
    return ImageOps.mirror(o) if flip else o


walk = {d: [('w', d, i) for i in range(4)] for d in DIRS}
if KIND == 'glaive':
    seq = {S: (1, 2, 3, 4), SE: (0, 1, 2, 4), E: (0, 1, 2, 3), NE: (0, 1, 2, 3), NO: (1, 2, 3, 4), NW: (0, 1, 2, 3), W: (0, 2, 3, 4), SW: (0, 1, 2, 3)}
    walk[E] = [('a', E, 0), ('w', E, 3), ('w', W, 0, True), ('w', W, 1, True)]
    walk[W] = [k[:3] + (len(k) == 3,) for k in walk[E]]
else:
    seq = {S: (1, 2, 4, 3), SE: (1, 3, 2, 4), E: (1, 2, 4, 3), NE: (1, 2, 4, 3), NO: (1, 2, 3, 2), NW: (1, 2, 4, 3), SW: (1, 3, 2, 4)}
    walk[W] = [('w', E, i, True) for i in range(4)]
    walk[SW] = [('w', SE, i, True) for i in range(4)]
atk = {d: [('a', d, i) for i in seq[d]] if d in seq else [('a', E, i, True) for i in seq[E]] for d in DIRS}
if os.path.isdir(OUT): shutil.rmtree(OUT)
for name, m in (('Walking', walk), ('Attack', atk)):
    for d in DIRS:
        os.makedirs(os.path.join(OUT, 'animations', name, d))
        for i, k in enumerate(m[d]): fr(*k).save(os.path.join(OUT, 'animations', name, d, 'frame_%03d.png' % i))
