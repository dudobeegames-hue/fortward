"""Oprava útoku kosteného jazdca (nemŕtvi) z PixelLabu.

PixelLab pokazil útok kopijou v smeroch hore a dole (kopija sa stráca, mieri zle, trčí na obe strany).
Skript zloží nový priečinok v tvare PixelLabu (rotations, Galloping, Lance_attack) do OUT:
  - východ, juhovýchod, západ: pôvodné snímky útoku 1–4 (napriahnutie, sklopenie, bod, dokončenie)
  - juhozápad: zrkadlený juhovýchod
  - sever, severovýchod, severozápad, juh: prvá snímka cvalu, horná časť kopije (nad rukou) sa zmaže
    a nakreslí nanovo v pixeloch – pootočená k smeru jazdy a vysunutá dopredu pri bode
Potom: python tools/pixellab2js.py <OUT> URIDER_ART www/js/urider-art.js 0,1,2,3 --hd --exact
"""
import math, os, shutil, sys
from PIL import Image

SRC = sys.argv[1]
OUT = sys.argv[2]
DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east']
an = os.listdir(os.path.join(SRC, 'animations'))
WALK = [a for a in an if a.lower().startswith('gallop')][0]
ATK = [a for a in an if 'attack' in a.lower()][0]

K, CORE, TIP1, TIP2, FL1, FL2 = (14, 14, 20, 255), (58, 62, 74, 255), (138, 132, 120, 255), (216, 204, 176, 255), (53, 221, 218, 255), (30, 138, 136, 255)

# smery s prekreslenou kopijou: ruka (stred otáčania), hrot pôvodnej kopije, obdĺžnik zástavky na zmazanie,
# snímky (uhol v stupňoch, posun dopredu v pixeloch): napriahnutie, sklopenie, bod, dokončenie
FIX = {
    'north': dict(hand=(43, 28), tip=(43, 10), flag=(33, 9, 44, 13), frames=[(-90, -3), (-90, -1), (-90, 6), (-90, 3)], ey=26),
    'north-east': dict(hand=(43, 28), tip=(51, 11), flag=(43, 9, 55, 14), frames=[(-72, -2), (-62, 0), (-42, 6), (-42, 3)], ey=20),
    'north-west': dict(hand=(37, 27), tip=(28, 10), flag=(26, 9, 36, 11), frames=[(-108, -2), (-118, 0), (-138, 6), (-138, 3)], ey=15),
    'south': dict(hand=(25, 27), tip=(25, 9), flag=(23, 8, 35, 14), frames=[(-96, -2), (125, -1), (97, 6), (97, 3)], ey=26),
}


def line_px(x0, y0, x1, y1):
    n = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
    return [(round(x0 + (x1 - x0) * t / max(1, n - 1)), round(y0 + (y1 - y0) * t / max(1, n - 1))) for t in range(n)]


def erase_lance(im, cfg):
    px = im.load()
    hx, hy = cfg['hand']; tx, ty = cfg['tip']
    x0, y0, x1, y1 = cfg['flag']
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1): px[x, y] = (0, 0, 0, 0)
    L = math.hypot(tx - hx, ty - hy)
    for y in range(im.height):
        for x in range(im.width):
            if px[x, y][3] == 0 or y > cfg['ey']: continue  # nižšie je telo jazdca – nemaže sa
            # vzdialenosť od úsečky ruka–hrot (len časť nad rukou, 3 px od ruky už nie – tam drží ruka)
            vx, vy = tx - hx, ty - hy
            t = ((x - hx) * vx + (y - hy) * vy) / (L * L)
            if t < 3 / L or t > 1.05: continue
            d = abs((x - hx) * vy - (y - hy) * vx) / L
            if d <= 1.3 and px[x, y][:3] in [(14, 14, 20), (58, 62, 74), (54, 50, 46), (74, 70, 64), (36, 32, 30)]:
                px[x, y] = (0, 0, 0, 0)


def draw_lance(im, hand, ang, ext, length):
    px = im.load()
    a = math.radians(ang); ux, uy = math.cos(a), math.sin(a)
    hx, hy = hand
    sx, sy = hx + ux * ext, hy + uy * ext                      # kopija sa pri bode vysunie z ruky dopredu
    ex, ey = hx + ux * (length + ext), hy + uy * (length + ext)
    pts = line_px(sx - ux * 3, sy - uy * 3, ex, ey)
    nx, ny = -uy, ux
    put = lambda x, y, c: (0 <= x < im.width and 0 <= y < im.height) and px.__setitem__((x, y), c)
    for x, y in pts:  # obrys z oboch strán
        for s in (1, -1):
            ox, oy = round(x + nx * s), round(y + ny * s)
            if px[ox, oy][3] == 0 if 0 <= ox < im.width and 0 <= oy < im.height else False: put(ox, oy, K)
    for x, y in pts: put(x, y, CORE)
    for i, (x, y) in enumerate(pts[-3:]): put(x, y, TIP2 if i == 2 else TIP1)  # kovový hrot
    put(round(ex + ux), round(ey + uy), K)
    # zástavka pod hrotom, veje dozadu (proti smeru bodu)
    fx, fy = ex - ux * 4, ey - uy * 4
    side = 1 if nx * 1 + ny * 0 >= 0 else -1
    for k in range(1, 5):
        for w in range(2):
            put(round(fx - ux * w + nx * side * k), round(fy - uy * w + ny * side * k), FL1 if w == 0 else FL2)


def main():
    if os.path.exists(OUT): shutil.rmtree(OUT)
    shutil.copytree(os.path.join(SRC, 'rotations'), os.path.join(OUT, 'rotations'))
    shutil.copytree(os.path.join(SRC, 'animations', WALK), os.path.join(OUT, 'animations', WALK))
    adir = os.path.join(OUT, 'animations', 'Lance_attack_fixed')
    for d in DIRS:
        os.makedirs(os.path.join(adir, d))
        frames = []
        if d in ('east', 'south-east', 'west'):
            frames = [Image.open(os.path.join(SRC, 'animations', ATK, d, 'frame_%03d.png' % i)).convert('RGBA') for i in (1, 2, 3, 4)]
        elif d == 'south-west':
            frames = [Image.open(os.path.join(SRC, 'animations', ATK, 'south-east', 'frame_%03d.png' % i)).convert('RGBA').transpose(Image.FLIP_LEFT_RIGHT) for i in (1, 2, 3, 4)]
        else:
            cfg = FIX[d]
            base = Image.open(os.path.join(SRC, 'animations', WALK, d, 'frame_000.png')).convert('RGBA')
            erase_lance(base, cfg)
            L = math.hypot(cfg['tip'][0] - cfg['hand'][0], cfg['tip'][1] - cfg['hand'][1])
            for ang, ext in cfg['frames']:
                f = base.copy(); draw_lance(f, cfg['hand'], ang, ext, L); frames.append(f)
        for i, f in enumerate(frames): f.save(os.path.join(adir, d, 'frame_%03d.png' % i))


main()
