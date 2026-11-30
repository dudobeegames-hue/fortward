"""Dorobí útok náraz štítom (štítonoš roja), keď má postava z PixelLabu len chôdzu.

Útok (Attack, 4 snímky) zo snímky chôdze 0 v každom smere:
  0 nápriah – celé telo cúvne o 1 px proti smeru pohľadu,
  1 náraz – telo vyrazí o 2 px dopredu,
  2 dopad – telo stále vpredu, pred štítom (najvzdialenejší bod tela v smere pohľadu) vyletia iskry a prach,
  3 späť – snímka chôdze 0.
Chôdzu (animations/Walk*) a smery skopíruje ako Running a rotations, nech ich prevedie tools/pixellab2js.py.

Použitie: python tools/ram-insect-anim.py <priečinok postavy z PixelLabu> <výstupný priečinok>
"""
import glob
import os
import shutil
import sys
from PIL import Image

DIRS = {'east': (1, 0), 'south-east': (1, 1), 'south': (0, 1), 'south-west': (-1, 1),
        'west': (-1, 0), 'north-west': (-1, -1), 'north': (0, -1), 'north-east': (1, -1)}
SPARK = [(0xff, 0xb0, 0xb8), (0x9c, 0x80, 0x9a), (0x7a, 0x5e, 0x78)]  # svetlá iskra, prach panciera


def shifted(im, dx, dy):
    out = Image.new('RGBA', im.size)
    out.alpha_composite(im, (dx, dy)) if dx >= 0 and dy >= 0 else out.paste(im, (dx, dy), im)
    return out


def front(im, d):
    """predná hrana štítu: najvzdialenejší bod tela v smere pohľadu, blízko osi tela"""
    W, H = im.size
    px = im.load()
    pts = [(x, y) for y in range(H) for x in range(W) if px[x, y][3]]
    cx = sum(x for x, y in pts) / len(pts)
    cy = sum(y for x, y in pts) / len(pts)
    n = (d[0] ** 2 + d[1] ** 2) ** 0.5
    dx, dy = d[0] / n, d[1] / n
    axis = [(x, y) for x, y in pts if abs((x - cx) * -dy + (y - cy) * dx) <= 3] or pts
    return max(axis, key=lambda p: (p[0] - cx) * dx + (p[1] - cy) * dy)


def sparks(im, x, y, d):
    """iskry a prach pred štítom: krátke lúče do strán od smeru nárazu, len na prázdne miesta"""
    W, H = im.size
    o = im.load()
    n = (d[0] ** 2 + d[1] ** 2) ** 0.5
    fx, fy = d[0] / n, d[1] / n
    sx, sy = -fy, fx  # kolmo na smer
    pts = []
    for a, b in ((1, 0), (0.7, 0.7), (-0.2, 1)):  # lúče: dopredu, šikmo, do strany (pozdĺž štítu)
        for side in ((1,) if b == 0 else (-1, 1)):
            rx, ry = fx * a + sx * b * side, fy * a + sy * b * side
            for t in range(2, 7):  # od štítu von: pri ňom svetlé iskry, ďalej prach
                pts.append((round(x + rx * t), round(y + ry * t), 0 if t < 4 else 1 if t < 6 else 2))
    for px_, py, k in pts:
        if 0 <= px_ < W and 0 <= py < H and o[px_, py][3] == 0:
            o[px_, py] = SPARK[min(k, 2)] + (255,)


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
        ad = os.path.join(dst, 'animations', 'Attack', d)
        os.makedirs(ad)
        f0 = shifted(im, -v[0], -v[1])
        f1 = shifted(im, v[0] * 2, v[1] * 2)
        f2 = f1.copy()
        fx, fy = front(f2, v)
        sparks(f2, fx, fy, v)
        for i, fr in enumerate([f0, f1, f2, im]):
            fr.save(os.path.join(ad, 'frame_%03d.png' % i))
        print(d, 'štít:', (fx, fy))


if __name__ == '__main__':
    main()
