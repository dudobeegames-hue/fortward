"""Dorobí animácie obliehacích strojov trpaslíkov z PixelLabu (Grafika/6. Seversky trpaslici/budovy/5. obliehacie, len rotations/).

Parné baranidlo (Pixel_art_game_siege): jazda = pohupovanie nad nápravou (tools/ram-anim.py), úder na juh = oceľová baranía hlava
vyrazí o 3 px a ostane v náraze o 2 px, medzera za ňou je kmeň; v ostatných smeroch vyrazí celý stroj (na sever hlavu nevidno).
Poľné delo (Pixel_art_game_siege_2): jazda = pohupovanie, výstrel = spätný ráz celého dela o 4 px a návrat (záblesk a dym kreslí hra).
Fialová látka sa hneď prefarbí na ľadovo bielu (farba trpaslíkov, ako tools/nordic_white.py).

Použitie: python tools/nsiege_anim.py <priečinok 5. obliehacie> <výstupný priečinok>
Potom: python tools/pixellab2js.py <OUT>/baranidlo NORDIC_RAM_ART www/js/nordic-ram-art.js 0,1,2 --hd --exact
       python tools/pixellab2js.py <OUT>/delo NORDIC_CAT_ART www/js/nordic-field-cannon-art.js 0,1,2,3 --hd --exact
"""
import importlib.util
import os
import shutil
import sys
from PIL import Image

spec = importlib.util.spec_from_file_location('ram_anim', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ram-anim.py'))
ra = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ra)
WHITE = {(0x7a, 0x48, 0xc8): (0xcc, 0xdd, 0xee), (0x4a, 0x2a, 0x80): (0x88, 0x99, 0xbb)}
HEAD = (23, 40, 44, 64)  # hlava barana v pohľade na juh (x0, y0, x1, y1)


def load(p):
    im = Image.open(p).convert('RGBA'); px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            if px[x, y][:3] in WHITE: px[x, y] = WHITE[px[x, y][:3]] + (255,)
    return im


def head(im, k):
    """Hlava o k px nižšie; odkryté riadky vyplní kmeň s obrysom, ktorý drží hlavu."""
    if not k: return im.copy()
    x0, y0, x1, y1 = HEAD
    out = im.copy(); part = im.crop(HEAD)
    out.paste(Image.new('RGBA', part.size, (0, 0, 0, 0)), (x0, y0))
    for y in range(y0, y0 + k + 3):
        for x in range(29, 38): out.putpixel((x, y), (0x16, 0x16, 0x1c, 255) if x in (29, 37) else (0x4a, 0x24, 0x18, 255) if x > 34 or y == y0 else (0x7a, 0x3c, 0x22, 255))
    out.alpha_composite(part, (x0, y0 + k))
    return out


def save(im, *p):
    os.makedirs(os.path.join(*p[:-1]), exist_ok=True); im.save(os.path.join(*p))


def main():
    src, dst = sys.argv[1], sys.argv[2]
    if os.path.exists(dst): shutil.rmtree(dst)
    for a, b in (('Pixel_art_game_siege', 'baranidlo'), ('Pixel_art_game_siege_2', 'delo')):
        for d, vec in ra.DIRS.items():
            im = load(os.path.join(src, a, 'rotations', d + '.png'))
            if b == 'delo' and d == 'north': im = ra.shift_all(im, (0, -1), 8)  # lafeta siaha nízko – o 8 px vyššie, aby ju orez plátna neskrátil (kotva v siege.js o 4 body menej)
            save(im, dst, b, 'rotations', d + '.png')
            for i, dn in enumerate([0, 1, 0, 1]): save(ra.bounce(im, dn), dst, b, 'animations', 'Walk', d, 'frame_%03d.png' % i)
            if b == 'delo': fr = [ra.shift_all(im, vec, -k) for k in (4, 3, 2, 1)]
            elif d == 'south': fr = [head(im, k) for k in (0, 3, 2)]
            else: fr = [ra.shift_all(im, vec, k) for k in (-1, 3, 2)]
            for i, f in enumerate(fr): save(f, dst, b, 'animations', 'Attack', d, 'frame_%03d.png' % i)


if __name__ == '__main__':
    main()
