"""Dorobí animácie Lebkometu nemŕtvych (katapult s kosteným ramenom a lebkou), keď má z PixelLabu rotácie a výstrel len na juh.

Jazda (Walk, 4 snímky): horná časť voza sa pohupuje o 1 px (ako baran, tools/ram-anim.py), kolesá ostanú.
Výstrel na sever (Attack/north, 5 snímok ako južný z PixelLabu): lebka v lyžici (svetlé pixely nad priečkou rámu)
sa zdvíha o 0, 2, 4, 6 px, kostené rameno pod ňou sa natiahne; v poslednej snímke lebka odletela a ostane prázdna lyžica.
Ak sú v Attack/north aj snímky North_0002/3/5.png z PixelLabu: rameno s lebkou (švih) z North_0002, prázdne rameno s lyžicou z North_0003 a North_0005
sa prenesie na voz z rotácie (PixelLab v nich stratil stĺpiky a priečku rámu).

Použitie: python tools/ucat-anim.py <priečinok so rotations/>
"""
import importlib.util
import os
import sys
from PIL import Image

spec = importlib.util.spec_from_file_location('ra', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ram-anim.py'))
ra = importlib.util.module_from_spec(spec); spec.loader.exec_module(ra)
K, B, W, D = (26, 22, 20, 255), (184, 168, 136, 255), (216, 204, 176, 255), (138, 100, 64, 255)


def skull_px(im):
    """Lebka nad priečkou: súvislý kus (susedia hore/dole/vľavo/vpravo) od najvyššieho pixela, len nad prvým širokým riadkom (priečka rámu)."""
    w, h = im.size
    op = lambda x, y: 0 <= x < w and 0 <= y < h and im.getpixel((x, y))[3] > 128
    rows = [sum(op(x, y) for x in range(w)) for y in range(h)]
    top = next(y for y in range(h) if rows[y])
    bar = next(y for y in range(top, h) if rows[y] > 18)
    seed = min((x for x in range(w) if op(x, top)), key=lambda x: abs(x - w // 2))
    seen, st = {(seed, top)}, [(seed, top)]
    while st:
        x, y = st.pop()
        for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if q not in seen and q[1] < bar and op(*q): seen.add(q); st.append(q)
    return seen, bar


def fire(im, k, empty=False):
    px, bar = skull_px(im)
    out = im.copy()
    xs = [x for x, _ in px]; x0, x1, y0 = min(xs), max(xs), min(y for _, y in px); cx = (x0 + x1) // 2
    for q in px: out.putpixel(q, (0, 0, 0, 0))
    top = y0 - k
    for y in range(top + 4, bar):  # kostené rameno od lyžice po priečku
        out.putpixel((cx - 1, y), K); out.putpixel((cx, y), W); out.putpixel((cx + 1, y), B); out.putpixel((cx + 2, y), K)
    if empty:  # prázdna lyžica (rozlomená lebka) na konci ramena
        for x in range(cx - 3, cx + 5): out.putpixel((x, top + 4), K)
        for x in range(cx - 2, cx + 4): out.putpixel((x, top + 3), (36, 26, 46, 255) if cx - 1 <= x <= cx + 2 else B)
        for x in (cx - 3, cx + 4): out.putpixel((x, top + 3), K); out.putpixel((x, top + 2), K)
        for x in (cx - 2, cx + 3): out.putpixel((x, top + 2), W)
    else:
        for (x, y) in px: out.putpixel((x, y - k), im.getpixel((x, y)))
    return out


def main(d):
    for dd in ra.DIRS:
        im = Image.open(os.path.join(d, 'rotations', dd + '.png')).convert('RGBA')
        wd = os.path.join(d, 'animations', 'Walk', dd); os.makedirs(wd, exist_ok=True)
        for i, dn in enumerate([0, 1, 0, 1]): ra.bounce(im, dn).save(os.path.join(wd, 'frame_%03d.png' % i))
    im = Image.open(os.path.join(d, 'rotations', 'north.png')).convert('RGBA')
    ad = os.path.join(d, 'animations', 'Attack', 'north'); os.makedirs(ad, exist_ok=True)
    own = lambda n: os.path.join(ad, 'North_%04d.png' % n)
    if all(os.path.exists(own(n)) for n in (2, 3, 5)):  # výstrel nakreslený v PixelLabe: švih z neho, prázdne rameno s lyžicou prenesené na celý voz z rotácie
        px, bar = skull_px(im)
        bare = im.copy()
        for q in px: bare.putpixel(q, (0, 0, 0, 0))
        def arm(src):  # drevené rameno s lyžicou z kresby (nad strechou), cez priečku rámu len samotné rameno
            o, sp = bare.copy(), Image.open(own(src)).convert('RGBA')
            for y in range(bar + 3):
                for x in range(23, 37):
                    c = sp.getpixel((x, y))
                    if c[3] > 128 and (y < bar or 26 <= x <= 32): o.putpixel((x, y), c)
            return o
        frames = [im.copy(), arm(2), arm(3), arm(3), arm(5)]  # aj švih: rameno s lebkou z North_0002 na celom voze
    else:
        frames = [im.copy() if i == 0 else fire(im, k, e) for i, (k, e) in enumerate([(0, False), (2, False), (4, False), (6, False), (6, True)])]  # lebka začína v 6. riadku – vyššie by vyšla z obrázka
    for i, f in enumerate(frames): f.save(os.path.join(ad, 'frame_%03d.png' % i))

if __name__ == '__main__':
    main(sys.argv[1])
