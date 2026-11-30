"""Dorobí útok pľuvača roja (hmyzia jednotka s nafúknutým zadočkom kyseliny), keď má z PixelLabu len chôdzu.

Útok (Attack, 4 snímky) zo snímky chôdze 0 v každom smere:
  0 nádych – telo sa nadvihne o 1 px, zadoček (najväčší kus kyselinových farieb) stmavne o stupeň (stiahne sa),
  1 výstrel – zadoček zosvetlie o stupeň, pri ústnej rúrke (najvzdialenejší bod tela v smere pohľadu) svieti kvapka kyseliny,
  2 kvapka o 2 px ďalej a menšia, okolo nej kropaje, zadoček normálny,
  3 späť – snímka chôdze 0.
Chôdzu (animations/Walking*) a smery skopíruje ako Running a rotations, nech ich prevedie tools/pixellab2js.py.

Použitie: python tools/spitter-anim.py <priečinok postavy z PixelLabu> <výstupný priečinok>
"""
import glob
import os
import shutil
import sys
from PIL import Image

DIRS = {'east': (1, 0), 'south-east': (1, 1), 'south': (0, 1), 'south-west': (-1, 1),
        'west': (-1, 0), 'north-west': (-1, -1), 'north': (0, -1), 'north-east': (1, -1)}
ACID = [(0x5a, 0x6a, 0x18), (0x8a, 0xa8, 0x20), (0xc8, 0xe8, 0x38), (0xf0, 0xff, 0x90)]  # od tmavej po svetlú
K = (0x12, 0x0c, 0x10)
DROP = [(0x5a, 0x6a, 0x18), (0xc8, 0xe8, 0x38), (0xf0, 0xff, 0x90)]


def abdomen(im):
    """najväčší súvislý kus kyselinových farieb (oči sú malé)"""
    W, H = im.size
    px = im.load()
    acid = {(x, y) for y in range(H) for x in range(W) if px[x, y][3] and px[x, y][:3] in ACID}
    best, seen = set(), set()
    for p in acid:
        if p in seen:
            continue
        comp, q = {p}, [p]
        while q:
            x, y = q.pop()
            for n in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if n in acid and n not in comp:
                    comp.add(n)
                    q.append(n)
        seen |= comp
        if len(comp) > len(best):
            best = comp
    return best


def mouth(im, d, belly):
    """koniec ústnej rúrky: najvzdialenejší nekyselinový bod tela v smere pohľadu, blízko osi tela"""
    W, H = im.size
    px = im.load()
    pts = [(x, y) for y in range(H) for x in range(W) if px[x, y][3] and (x, y) not in belly]
    cx = sum(x for x, y in pts) / len(pts)
    cy = sum(y for x, y in pts) / len(pts)
    dx, dy = d
    n = (dx * dx + dy * dy) ** 0.5
    dx, dy = dx / n, dy / n
    axis = [(x, y) for x, y in pts if abs((x - cx) * -dy + (y - cy) * dx) <= 2.5] or pts
    return max(axis, key=lambda p: (p[0] - cx) * dx + (p[1] - cy) * dy)


def shade(im, belly, step):
    out = im.copy()
    o = out.load()
    for x, y in belly:
        c = o[x, y][:3]
        o[x, y] = ACID[max(0, min(3, ACID.index(c) + step))] + (255,)
    return out


def drop(im, x, y, r):
    """kvapka kyseliny s obrysom: r = 1 (malá, 2×2) alebo 2 (3×3 so svetlým stredom)"""
    W, H = im.size
    o = im.load()
    pts = [(x + i, y + j) for i in range(-1, r) for j in range(-1, r)] if r == 2 else [(x + i, y + j) for i in (0, 1) for j in (0, 1)]
    for px_, py in pts:  # obrys
        for ax, ay in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = px_ + ax, py + ay
            if 0 <= nx < W and 0 <= ny < H and (nx, ny) not in pts and o[nx, ny][3] == 0:
                o[nx, ny] = K + (255,)
    for i, (px_, py) in enumerate(pts):
        if 0 <= px_ < W and 0 <= py < H:
            o[px_, py] = (DROP[2] if (r == 2 and (px_, py) == (x, y)) or (r == 1 and i == 0) else DROP[1]) + (255,)


def main():
    src, dst = sys.argv[1], sys.argv[2]
    if os.path.exists(dst):
        shutil.rmtree(dst)
    walk = sorted(glob.glob(os.path.join(src, 'animations', 'Walk*')))[0]
    os.makedirs(os.path.join(dst, 'rotations'))
    for d, v in DIRS.items():
        frames = sorted(glob.glob(os.path.join(walk, d, '*.png')))
        rd = os.path.join(dst, 'animations', 'Running', d)
        os.makedirs(rd)
        for f in frames:
            shutil.copy(f, rd)
        shutil.copy(os.path.join(src, 'rotations', d + '.png'), os.path.join(dst, 'rotations', d + '.png'))
        im = Image.open(frames[0]).convert('RGBA')
        belly = abdomen(im)
        mx, my = mouth(im, v, belly)
        ad = os.path.join(dst, 'animations', 'Attack', d)
        os.makedirs(ad)
        f0 = Image.new('RGBA', im.size)  # nádych: o 1 px vyššie, zadoček sa stiahne (tmavší)
        f0.alpha_composite(shade(im, belly, -1), (0, -1))
        f1 = shade(im, belly, 1)  # výstrel: zadoček svieti, pri ústach veľká kvapka
        drop(f1, mx + v[0] * 2, my + v[1] * 2, 2)
        f2 = im.copy()  # kvapka odlieta, menšia
        drop(f2, mx + v[0] * 5, my + v[1] * 5, 1)
        for i, fr in enumerate([f0, f1, f2, im]):
            fr.save(os.path.join(ad, 'frame_%03d.png' % i))
        print(d, 'zadoček px:', len(belly), 'ústa:', (mx, my))


if __name__ == '__main__':
    main()
