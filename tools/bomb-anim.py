"""Napučanie kyselinovej bomby roja pred výbuchom, keď má z PixelLabu len chôdzu.

Útok (Attack, 4 snímky) zo snímky chôdze 0 v každom smere: mechúr (kusy kyselinových farieb aspoň 15 px) zosvetlie o 1, 2 a 3
stupne (napína sa, svieti) a pri poslednom sa okraj mechúra o 1 px rozšíri (nafúkne sa). Chôdzu a smery skopíruje
ako Running a rotations, nech ich prevedie tools/pixellab2js.py.

Použitie: python tools/bomb-anim.py <priečinok postavy z PixelLabu> <výstupný priečinok>
"""
import glob
import os
import shutil
import sys
from PIL import Image

DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east']
ACID = [(0x5a, 0x6a, 0x18), (0x8a, 0xa8, 0x20), (0xc8, 0xe8, 0x38), (0xf0, 0xff, 0x90)]
K = (0x12, 0x0c, 0x10)


def sac(im):
    W, H = im.size
    px = im.load()
    acid = {(x, y) for y in range(H) for x in range(W) if px[x, y][3] and px[x, y][:3] in ACID}
    best, seen = set(), set()
    for p in acid:
        if p in seen:
            continue
        c, q = {p}, [p]
        while q:
            x, y = q.pop()
            for n in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if n in acid and n not in c:
                    c.add(n)
                    q.append(n)
        seen |= c
        if len(c) >= 15:  # všetky väčšie kusy (mechúr delia tmavé žilky), nie drobné oči
            best |= c
    return best


def swell(im, belly, step, grow):
    out = im.copy()
    o = out.load()
    W, H = im.size
    for x, y in belly:
        o[x, y] = ACID[min(3, ACID.index(im.getpixel((x, y))[:3]) + step)] + (255,)
    if grow:  # okraj mechúra o pixel von (na prázdne miesto), obrys za ním
        edge = {(x + a, y + b) for x, y in belly for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))
                if 0 <= x + a < W and 0 <= y + b < H and (x + a, y + b) not in belly}
        for x, y in edge:
            if im.getpixel((x, y))[3] == 0 or im.getpixel((x, y))[:3] == K:
                o[x, y] = ACID[2] + (255,)
        for x, y in edge:
            for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + a, y + b
                if 0 <= nx < W and 0 <= ny < H and o[nx, ny][3] == 0:
                    o[nx, ny] = K + (255,)
    return out


def main():
    src, dst = sys.argv[1], sys.argv[2]
    if os.path.exists(dst):
        shutil.rmtree(dst)
    walk = sorted(glob.glob(os.path.join(src, 'animations', 'Walk*')))[0]
    os.makedirs(os.path.join(dst, 'rotations'))
    for d in DIRS:
        frames = sorted(glob.glob(os.path.join(walk, d, '*.png')))
        rd = os.path.join(dst, 'animations', 'Running', d)
        os.makedirs(rd)
        for f in frames:
            shutil.copy(f, rd)
        shutil.copy(os.path.join(src, 'rotations', d + '.png'), os.path.join(dst, 'rotations', d + '.png'))
        im = Image.open(frames[0]).convert('RGBA')
        b = sac(im)
        ad = os.path.join(dst, 'animations', 'Attack', d)
        os.makedirs(ad)
        for i, (st, gr) in enumerate([(1, False), (2, False), (3, True), (0, False)]):
            swell(im, b, st, gr).save(os.path.join(ad, 'frame_%03d.png' % i))
        print(d, 'mechúr px:', len(b))


if __name__ == '__main__':
    main()
