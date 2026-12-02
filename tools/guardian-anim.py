"""Chôdza a útok strážcu kryštálu (boss roja, trojnohý tvor) z rotácií PixelLabu, keď sa vygenerovaný pohyb nepodaril.

Chôdza (Walk, 4 snímky): horná časť tela (nad bokmi = 58 % výšky kresby) sa hojdá do strán o 1 px a pri kroku sa nadvihne,
nohy ostanú opreté o zem – ich riadky sa posúvajú lineárne (pri bokoch s telom, chodidlá stoja). Vznášajúce sa úlomky
kryštálu (malé červené kúsky oddelené od tela) sa pohupujú opačne ako telo. Na 3. snímke kryštály zablikajú (o stupeň svetlejšie).
Útok (Attack, 4 snímky): nápriah (telo hore a o 1 px dozadu), sek (o 2 px dopredu + červený oblúk šľahu pred ním),
doznenie šľahu (slabší oblúk), späť.

Použitie: python tools/guardian-anim.py <priečinok postavy z PixelLabu> <výstupný priečinok>
"""
import math
import os
import shutil
import sys
from PIL import Image

DIRS = {'east': (1, 0), 'south-east': (1, 1), 'south': (0, 1), 'south-west': (-1, 1),
        'west': (-1, 0), 'north-west': (-1, -1), 'north': (0, -1), 'north-east': (1, -1)}
RED = [(0x5a, 0x0a, 0x1e), (0x8a, 0x10, 0x30), (0xc8, 0x20, 0x40), (0xff, 0x5a, 0x6a), (0xff, 0xb0, 0xb8)]
K = (0x12, 0x0c, 0x10)
SLASH = [(0xff, 0xb0, 0xb8), (0xff, 0x5a, 0x6a), (0xc8, 0x20, 0x40)]


def comps(pts, diag=True):
    out, seen = [], set()
    nb = [(a, b) for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b] if diag else [(1, 0), (-1, 0), (0, 1), (0, -1)]
    for p in pts:
        if p in seen:
            continue
        c, q = {p}, [p]
        while q:
            x, y = q.pop()
            for a, b in nb:
                n = (x + a, y + b)
                if n in pts and n not in c:
                    c.add(n)
                    q.append(n)
        seen |= c
        out.append(c)
    return out


def shards(im):
    """úlomky: súvislé kúsky (s obrysom) oddelené od hlavného tela, menšie ako 40 px"""
    W, H = im.size
    px = im.load()
    allp = {(x, y) for y in range(H) for x in range(W) if px[x, y][3]}
    cs = sorted(comps(allp), key=len)
    return set().union(*[c for c in cs[:-1] if len(c) < 40]) if len(cs) > 1 else set()


def walk_frame(im, sh, dx, dy, bright):
    W, H = im.size
    px = im.load()
    bb = im.split()[3].getbbox()
    top, bot = bb[1], bb[3]
    hip = round(top + (bot - top) * 0.58)
    out = Image.new('RGBA', im.size)
    o = out.load()
    for y in range(H):
        for x in range(W):
            p = px[x, y]
            if not p[3] or (x, y) in sh:
                continue
            if y < hip:
                nx, ny = x + dx, y + dy
            else:  # nohy: pri bokoch s telom, chodidlá na mieste
                t = (y - hip) / max(1, bot - hip)
                nx, ny = x + round(dx * (1 - t)), y
            if 0 <= nx < W and 0 <= ny < H:
                o[nx, ny] = p
    if dy < 0:  # medzera nad bokmi po nadvihnutí: zopakuje sa riadok bokov
        for x in range(W):
            if px[x, hip][3] and not o[x + dx if 0 <= x + dx < W else x, hip - 1][3]:
                nx = x + dx
                if 0 <= nx < W:
                    o[nx, hip - 1] = px[x, hip]
    for x, y in sh:  # úlomky sa pohupujú opačne
        ny = y - dy + (1 if dy == 0 and dx else 0)
        if 0 <= ny < H:
            o[x, ny] = px[x, y]
    if bright:
        for y in range(H):
            for x in range(W):
                c = o[x, y]
                if c[3] and c[:3] in RED[1:4]:
                    o[x, y] = RED[RED.index(c[:3]) + 1] + (255,)
    return out


def shifted(im, dx, dy):
    out = Image.new('RGBA', im.size)
    out.paste(im, (dx, dy), im)
    return out


def slash(im, d, strength):
    """oblúk šľahu pred telom: polkruh kolmo na smer pohľadu, 2 px hrubý (strength 1) alebo 1 px slabší"""
    W, H = im.size
    o = im.load()
    bb = im.split()[3].getbbox()
    cx, cy = (bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2
    n = math.hypot(*d)
    fx, fy = d[0] / n, d[1] / n
    size = max(bb[2] - bb[0], bb[3] - bb[1])
    R = size * 0.3
    ox, oy = cx + fx * size * 0.18, cy + fy * size * 0.18 - 4  # stred oblúka pred hruďou (čepele sekajú vo výške pása)
    base = math.atan2(fy, fx)
    N = 90
    for i in range(N):
        a = base - 1.4 + 2.8 * i / (N - 1)
        edge = abs(i - (N - 1) / 2) / ((N - 1) / 2)  # 0 v strede oblúka, 1 na koncoch
        th = (3 if strength else 2) * (1 - edge * 0.7)  # kosák: v strede hrubší, ku koncom tenký
        for k in range(max(1, round(th))):
            r = R + k
            x, y = round(ox + math.cos(a) * r), round(oy + math.sin(a) * r * 0.75)
            if 0 <= x < W and 0 <= y < H and (not o[x, y][3] or edge < 0.5):
                if strength:
                    col = SLASH[0 if k == 0 and edge < 0.7 else 1 if edge < 0.85 else 2]
                else:
                    col = SLASH[1 if edge < 0.4 else 2]
                o[x, y] = col + (255,)


def main():
    src, dst = sys.argv[1], sys.argv[2]
    if os.path.exists(dst):
        shutil.rmtree(dst)
    os.makedirs(os.path.join(dst, 'rotations'))
    for d, v in DIRS.items():
        im = Image.open(os.path.join(src, 'rotations', d + '.png')).convert('RGBA')
        im.save(os.path.join(dst, 'rotations', d + '.png'))
        sh = shards(im)
        wd = os.path.join(dst, 'animations', 'Running', d)
        os.makedirs(wd)
        for i, (dx, dy, br) in enumerate([(0, 0, False), (1, -1, False), (0, 0, True), (-1, -1, False)]):
            walk_frame(im, sh, dx, dy, br).save(os.path.join(wd, 'frame_%03d.png' % i))
        ad = os.path.join(dst, 'animations', 'Attack', d)
        os.makedirs(ad)
        f0 = shifted(walk_frame(im, sh, 0, -1, True), -v[0], -v[1])
        f1 = shifted(im, v[0] * 2, v[1] * 2)
        slash(f1, v, True)
        f2 = shifted(im, v[0] * 2, v[1] * 2)
        slash(f2, v, False)
        for i, fr in enumerate([f0, f1, f2, im]):
            fr.save(os.path.join(ad, 'frame_%03d.png' % i))
        print(d, 'úlomky px:', len(sh))


if __name__ == '__main__':
    main()
