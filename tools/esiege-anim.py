"""Dorobí animácie elfských obliehacích strojov z PixelLabu (Grafika/7. Elfovia/budovy/5. obliehacie).

Jelení baran (má len rotations/): jazda = pohupovanie voza (tools/ram-anim.py), úder = strieborná jelenia hlava s parohmi
vyrazí o 3 px a ostane v náraze o 2 px; medzera za ňou sa vyplní kmeňom. Na sever hlavu nevidno – posunie sa celý stroj.

Semenomet (rotations/ + výstrel na sever a juh, 5 snímok): jazda = pohupovanie voza. Výstrel: hra chce
[švih so semenom, hore prázdne, hore prázdne, návrat]; kde PixelLab nechal v miske semeno, hoci už letí, prefarbí sa na listy.

Použitie: python tools/esiege-anim.py <priečinok 5. obliehacie> <výstupný priečinok>
Potom: python tools/pixellab2js.py <OUT>/baran ELF_RAM_ART www/js/elf-ram-art.js 0,1,2 --hd --exact
       python tools/pixellab2js.py <OUT>/semenomet ELF_CAT_ART www/js/elf-catapult-art.js 0,1,2,3 --hd --exact
"""
import importlib.util
import os
import shutil
import sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))


def mod(name, file):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, file))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


ra = mod('ram_anim', 'ram-anim.py')
um = mod('uram_anim', 'uram-anim.py')
FIRE = {'south': [(1, False), (2, False), (3, False), (1, True)], 'north': [(1, False), (1, True), (1, True), (2, True)]}  # (snímka, vyprázdniť misku)
GREEN = [(0x1e, 0x3a, 0x22), (0x2e, 0x5a, 0x30), (0x4a, 0x8a, 0x3e)]

gold = lambda c: c[0] > 150 and c[0] - c[2] > 90 and c[1] > 100
silver = lambda c: c[2] >= c[0] + 6 and min(c) > 90
dark = lambda c: sum(c) < 200


def head_mask(im, vec):
    """Hlava = strieborné a zlaté body v prednej polovici stroja a ich tmavý obrys."""
    px, (W, H) = im.load(), im.size
    bb = im.split()[3].getbbox()
    cx, cy = (bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2
    seed = {(x, y) for y in range(H) for x in range(W) if px[x, y][3] > 128 and (gold(px[x, y]) or silver(px[x, y])) and (x - cx) * vec[0] + (y - cy) * vec[1] * 0.5 > 4}
    m = set(seed)
    for x, y in seed:
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                q = (x + a, y + b)
                if 0 <= q[0] < W and 0 <= q[1] < H and px[q][3] > 128 and dark(px[q]): m.add(q)
    return m


def clean(fr, im, m, vec):
    """Za parohmi (nad kmeňom) nemá ostať tmavá výplň: medzera sa zaplní len tam, kde je za hlavou svetlý kmeň (a jeho obrys)."""
    if vec[0] == 0: return fr
    s, o, p = im.load(), fr.load(), 1 if vec[0] > 0 else -1
    rows = {y for x, y in m if (x - p, y) not in m and s[x - p, y][3] > 128 and min(s[x - p, y][:3]) > 120}
    for x, y in m:
        if o[x, y][3] > 128 and sum(o[x, y][:3]) < 330 and not gold(o[x, y]) and not {y - 1, y, y + 1} & rows:
            near = [o[x + a, y + b] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)) if 0 <= x + a < fr.width]
            if not any(c[3] > 128 and gold(c) for c in near): o[x, y] = (0, 0, 0, 0)
    return fr


def empty(im):
    im = im.copy(); px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            c = px[x, y]
            if c[3] > 128 and c[0] > 130 and c[0] - c[2] > 80: px[x, y] = GREEN[2 if c[0] > 235 else 1 if c[0] > 180 else 0] + (255,)
            elif c[3] > 128 and c[0] > 240 and c[1] > 230 and c[2] < 200: px[x, y] = GREEN[2] + (255,)
    return im


def save(im, *p):
    os.makedirs(os.path.join(*p[:-1]), exist_ok=True); im.save(os.path.join(*p))


def main():
    src, dst = sys.argv[1], sys.argv[2]
    if os.path.exists(dst): shutil.rmtree(dst)
    for a, b in (('Elven_siege_batterin', 'baran'), ('Elven_siege_catapult', 'semenomet')):
        for d, vec in ra.DIRS.items():
            im = Image.open(os.path.join(src, a, 'rotations', d + '.png')).convert('RGBA')
            save(im, dst, b, 'rotations', d + '.png')
            for i, dn in enumerate([0, 1, 0, 1]): save(ra.bounce(im, dn), dst, b, 'animations', 'Walk', d, 'frame_%03d.png' % i)
            if b != 'baran': continue
            m = head_mask(im, vec) if d != 'north' else set()
            n = (vec[0] ** 2 + vec[1] ** 2) ** 0.5
            geo = (None, 0, vec[0] / n, vec[1] / n)
            for i, k in enumerate([0, 3, 2]):
                fr = im.copy() if k == 0 else clean(um.strike(im, m, geo, k), im, m, vec) if m else ra.shift_all(im, vec, k * 0.7)
                save(fr, dst, b, 'animations', 'Attack', d, 'frame_%03d.png' % i)
            print('baran', d, 'hlava px:', len(m))
    base = os.path.join(src, 'Elven_siege_catapult', 'animations')
    anim = next(n for n in os.listdir(base) if 'firing' in n.lower())
    for d, pick in FIRE.items():
        for i, (k, e) in enumerate(pick):
            im = Image.open(os.path.join(base, anim, d, 'frame_%03d.png' % k)).convert('RGBA')
            save(empty(im) if e else im, dst, 'semenomet', 'animations', 'Attack', d, 'frame_%03d.png' % i)


if __name__ == '__main__':
    main()
