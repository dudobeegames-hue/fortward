"""Oprava Lesnej lovkyne (elfovia, H3) z PixelLabu: temeno a zátylok sú vyfarbené farbou pleti (vyzerá plešatá)
– v oblasti vlasov sa pleť zmení na svetlú blond. Vezme len útok „archer_shooting…“ (druhý má v kresbe zapečené šípy).

Použitie: python tools/ehunt_fix.py "Grafika/7. Elfovia/hrdinovia/H3" <OUT>
Potom: python tools/pixellab2js.py <OUT> EHUNT_ART www/js/ehunt-art.js 1,2,3,4 east=2,4,2,1 west=2,4,2,1 south=3,4,3,3 north=2,3,3,2 north-east=2,3,4,0 north-west=2,3,4,0 --hd --wide --exact
a nakoniec: python tools/outline_art.py ehunt
"""
import glob, os, sys
from PIL import Image

SRC, OUT = sys.argv[1:3]
h = lambda s: tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))
SKIN, HAIR = h('e8c8a8'), {h('c89a2a'), h('f0c848')}
BLOND = {SKIN: h('ecc65a'), h('f0ead8'): h('f8e08c'), h('c8a088'): h('d8a83c'), h('9a7a50'): h('a87c24'), h('d8ccb4'): h('ecc65a')}
ROWS = {'east': 3, 'west': 3, 'south-east': 2, 'south-west': 2, 'south': 1, 'north': 14, 'north-east': 12, 'north-west': 12}  # koľko riadkov od temena sú vlasy


def fix(path, d):
    im = Image.open(path).convert('RGBA'); px = im.load(); w, H = im.size; m = w // 2
    rows = [[x for x in range(m - 11, m + 11) if px[x, y][3] > 127 and (px[x, y][:3] in HAIR or px[x, y][:3] == SKIN)] for y in range(H)]
    top = next(y for y in range(H) if len(rows[y]) >= 3)
    xs = sorted(x for y in range(top, top + 5) for x in rows[y]); mid = xs[len(xs) // 2]
    for y in range(top, top + ROWS[d] + 1):
        for x in range(mid - 9, mid + 10):
            c = px[x, y]
            if c[3] < 128 or c[:3] not in BLOND: continue
            if d.startswith('north') and top + 4 <= y <= top + 9 and any(px[x + s * k, y][3] < 128 for s in (-1, 1) for k in (1, 2, 3)): continue  # uši ostanú
            if d.startswith('north') and abs(x - mid) > 6: continue  # tulec a luk
            px[x, y] = BLOND[c[:3]] + (255,)
    return im


for f in glob.glob(os.path.join(SRC, '**', '*.png'), recursive=True):
    rel = os.path.relpath(f, SRC).replace('\\', '/')
    if 'draws_the_longbow' in rel: continue
    d = rel.split('/')[-2] if rel.startswith('animations') else os.path.basename(rel)[:-4]
    out = os.path.join(OUT, rel); os.makedirs(os.path.dirname(out), exist_ok=True)
    fix(f, d).save(out)
