"""Dorobí jazdu a úder kosteného barana nemŕtvych z PixelLabu (má len rotations/).

Jazda (Walk, 4 snímky): ako tools/ram-anim.py – horná časť nad nápravou sa pohupuje o 1 px.
Úder (Attack, 3 snímky): predný kus pred vozom (koniec kmeňa, lebka a rohy) stojí, vyrazí o 3 px a ostane
v náraze o 2 px; medzera za ním sa vyplní kmeňom (pixel tesne za predným kusom). Predný kus = všetko pred prednou hranou
fialovej strechy v páse okolo osi stroja. Keď lebku nevidno (sever), dopredu sa posunie celý stroj.

Použitie: python tools/uram-anim.py <priečinok so rotations/> <výstupný priečinok>
"""
import importlib.util
import os
import shutil
import sys
from PIL import Image

spec = importlib.util.spec_from_file_location('ram_anim', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ram-anim.py'))
ra = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ra)
DIRS = ra.DIRS


def purple(c):
    r, g, b = c
    return b > r + 8 and b > g + 12 and r + g + b < 330  # fialová strecha (#241a2e … #54406e)


def front_mask(im, vec):
    W, H = im.size
    px = im.load()
    op = [(x, y) for y in range(H) for x in range(W) if px[x, y][3] >= 128]
    n = (vec[0] ** 2 + vec[1] ** 2) ** 0.5
    ux, uy = vec[0] / n, vec[1] / n
    cx = sum(x for x, y in op) / len(op)
    cy = sum(y for x, y in op) / len(op)
    pr = lambda x, y: (x - cx) * ux + (y - cy) * uy
    pp = lambda x, y: abs((x - cx) * -uy + (y - cy) * ux)
    roof = [pr(x, y) for x, y in op if purple(px[x, y][:3])]
    if not roof:
        return set(), None
    t = max(roof) + 1
    band = 11 if abs(ux) > 0.9 else 9
    m = {(x, y) for x, y in op if pr(x, y) > t and pp(x, y) <= band}
    return m, (pr, t, ux, uy)


def strike(im, m, geo, k):
    pr, t, ux, uy = geo
    W, H = im.size
    px = im.load()
    out = im.copy()
    o = out.load()
    sx, sy = round(ux * k * (1 if abs(ux) > 0.9 or abs(uy) > 0.9 else 1.15)), round(uy * k)
    if abs(ux) > 0.3 and abs(uy) > 0.3:  # šikmé smery: posun po uhlopriečke
        sx, sy = (1 if ux > 0 else -1) * abs(k), (1 if uy > 0 else -1) * round(abs(k) * 0.6)
    for x, y in m:
        o[x, y] = (0, 0, 0, 0)
    moved = set()
    for x, y in m:
        nx, ny = x + sx, y + sy
        if 0 <= nx < W and 0 <= ny < H:
            o[nx, ny] = px[x, y]
            moved.add((nx, ny))
    if k > 0:  # medzera za vysunutým kusom: pixel tesne za predným kusom (kmeň), opakovaný
        for x, y in m:
            if (x, y) in moved:
                continue
            bx, by = x, y
            for _ in range(8):
                bx, by = bx - (1 if sx > 0 else -1 if sx < 0 else 0), by - (1 if sy > 0 else -1 if sy < 0 else 0)
                if (bx, by) not in m:
                    break
            if 0 <= bx < W and 0 <= by < H and px[bx, by][3] >= 128 and (bx, by) not in m:
                o[x, y] = px[bx, by]
    return out


def main():
    src, dst = sys.argv[1], sys.argv[2]
    if os.path.exists(dst):
        shutil.rmtree(dst)
    os.makedirs(os.path.join(dst, 'rotations'))
    for d, vec in DIRS.items():
        im = Image.open(os.path.join(src, 'rotations', d + '.png')).convert('RGBA')
        im.save(os.path.join(dst, 'rotations', d + '.png'))
        wd = os.path.join(dst, 'animations', 'Walk', d)
        os.makedirs(wd)
        for i, dn in enumerate([0, 1, 0, 1]):
            ra.bounce(im, dn).save(os.path.join(wd, 'frame_%03d.png' % i))
        ad = os.path.join(dst, 'animations', 'Attack', d)
        os.makedirs(ad)
        m, geo = front_mask(im, vec) if d != 'north' else (set(), None)
        for i, k in enumerate([0, 3, 2]):  # pokoj, výpad, náraz (stiahnutie dozadu by v šikmých smeroch nechalo diery)
            (im.copy() if k == 0 else strike(im, m, geo, k) if len(m) >= 40 else ra.shift_all(im, vec, k * 0.7)).save(os.path.join(ad, 'frame_%03d.png' % i))
        print(d, 'predný kus px:', len(m))


if __name__ == '__main__':
    main()
