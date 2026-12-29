"""Príprava hrdinov trpaslíkov z PixelLabu: kráľ (king), parný strážca (steam), runová majsterka (rune).
– odletujúce drobné úlomky a tieň pod päsťami preč
– strážca: pri útoku šikmo vpravo dole chýba rozmach, berie sa zrkadlovo z útoku vľavo dole

Použitie: python tools/nheroes_fix.py king|steam|rune "Grafika/6. Seversky trpaslici/hrdinovia/<priečinok>" <OUT>
Potom: python tools/pixellab2js.py <OUT> NKING_ART www/js/nking-art.js 1,2,3,4 west=1,2,4,4 north-west=0,0,1,3 north-east=0,0,1,3 --hd --exact --wide
       python tools/pixellab2js.py <OUT> NSTEAM_ART www/js/nsteam-art.js 1,2,3,4 east=1,2,4,4 west=1,3,4,4 north-west=1,2,4,4 north-east=1,2,4,4 --hd --exact --wide
       python tools/pixellab2js.py <OUT> NRUNE_ART www/js/nrune-art.js 1,2,3,4 east=1,2,4,4 west=1,2,4,4 --hd --exact --wide
"""
import glob, os, sys
from PIL import Image, ImageOps

KIND, SRC, OUT = sys.argv[1:4]


def clean(im, least=8):
    px, seen = im.load(), set()
    for y0 in range(im.height):
        for x0 in range(im.width):
            if (x0, y0) in seen or px[x0, y0][3] < 128: continue
            seen.add((x0, y0)); c = [(x0, y0)]
            for x, y in c:
                for a in (-1, 0, 1):
                    for b in (-1, 0, 1):
                        q = (x + a, y + b)
                        if 0 <= q[0] < im.width and 0 <= q[1] < im.height and q not in seen and px[q][3] > 127: seen.add(q); c.append(q)
            if len(c) < least:
                for q in c: px[q] = (0, 0, 0, 0)
    return im


for f in glob.glob(os.path.join(SRC, '**', '*.png'), recursive=True):
    rel = os.path.relpath(f, SRC).replace('\\', '/')
    src, mirror = f, False
    if KIND == 'steam' and 'attack' in rel and '/south-east/' in rel: src, mirror = f.replace('south-east', 'south-west'), True
    im = clean(Image.open(src).convert('RGBA'))
    if mirror: im = ImageOps.mirror(im)
    out = os.path.join(OUT, rel); os.makedirs(os.path.dirname(out), exist_ok=True); im.save(out)
