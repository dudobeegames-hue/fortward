"""Dorobí let a útok lietajúceho hmyzu roja (mucha), keď má z PixelLabu len rotations/.

Krídla = súvislé kusy svetlých farieb blán (KR) aspoň 8 px + tmavé žilky a obrys, ktoré k nim patria
(pixel, ktorého väčšina susedov je krídlo, alebo obrys, ktorý susedí len s krídlom a prázdnom).
Let (Walk, 4 snímky): krídla sa pri mávnutí stiahnu k telu (100 %, 70 %, 45 %, 70 % dĺžky) a stmavnú, telo sa pohupuje o 1 px.
Útok (Attack, 4 snímky): nápriah (o 1 px dozadu), výpad (o 2 px dopredu, krídla roztiahnuté), bodnutie (výpad + svetlé
kropaje kyseliny pred hlavou), späť.

Použitie: python tools/fly-anim.py <priečinok postavy z PixelLabu> <výstupný priečinok>
"""
import os
import shutil
import sys
from PIL import Image

DIRS = {'east': (1, 0), 'south-east': (1, 1), 'south': (0, 1), 'south-west': (-1, 1),
        'west': (-1, 0), 'north-west': (-1, -1), 'north': (0, -1), 'north-east': (1, -1)}
KR = [(0xff, 0xb0, 0xb8), (0x9c, 0x80, 0x9a), (0x7a, 0x5e, 0x78)]  # blany krídel od svetlej
DARKER = {KR[0]: KR[1], KR[1]: KR[2], KR[2]: (0x5e, 0x46, 0x60)}
K = (0x12, 0x0c, 0x10)
ACID = [(0xf0, 0xff, 0x90), (0xc8, 0xe8, 0x38), (0x8a, 0xa8, 0x20)]


def comps(pts):
    out, seen = [], set()
    for p in pts:
        if p in seen:
            continue
        c, q = {p}, [p]
        while q:
            x, y = q.pop()
            for n in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if n in pts and n not in c:
                    c.add(n)
                    q.append(n)
        seen |= c
        out.append(c)
    return out


def wings(im):
    W, H = im.size
    px = im.load()
    op = lambda x, y: 0 <= x < W and 0 <= y < H and px[x, y][3] > 0
    light = {(x, y) for y in range(H) for x in range(W) if op(x, y) and px[x, y][:3] in KR}
    w = set().union(*[c for c in comps(light) if len(c) >= 8]) if light else set()
    for _ in range(2):  # žilky a obrys krídel
        add = set()
        for y in range(H):
            for x in range(W):
                if not op(x, y) or (x, y) in w:
                    continue
                nb = [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
                inw = sum(n in w for n in nb)
                body = sum(op(*n) and n not in w for n in nb)
                if inw >= 3 or (px[x, y][:3] == K and inw >= 1 and body == 0):
                    add.add((x, y))
        w |= add
    return w


def center(im, w):
    W, H = im.size
    px = im.load()
    b = [(x, y) for y in range(H) for x in range(W) if px[x, y][3] and (x, y) not in w]
    return sum(x for x, y in b) / len(b), sum(y for x, y in b) / len(b)


def flap(im, w, c, k, dark, bob):
    """krídla stiahnuté k telu na k (1 = celé), stmavnuté; telo posunuté o bob px nadol"""
    W, H = im.size
    px = im.load()
    out = Image.new('RGBA', im.size)
    o = out.load()
    for y in range(H):
        for x in range(W):
            if px[x, y][3] and (x, y) not in w and 0 <= y + bob < H:
                o[x, y + bob] = px[x, y]
    for _ in range(3):  # zvyšky obrysu krídel: tmavý obrys bez farebného suseda (len obrys a prázdno) zmizne
        rm = []
        for y in range(H):
            for x in range(W):
                if o[x, y][3] and o[x, y][:3] == K and not any(0 <= x + a < W and 0 <= y + b < H and o[x + a, y + b][3] and o[x + a, y + b][:3] != K
                                                              for a in (-1, 0, 1) for b in (-1, 0, 1)):
                    rm.append((x, y))
        for p in rm:
            o[p] = (0, 0, 0, 0)
    body = {(x, y) for y in range(H) for x in range(W) if o[x, y][3]}  # odtrhnuté drobné kúsky (okraje blán mimo masky) zmiznú
    seen = set()
    for p in body:
        if p in seen:
            continue
        cp, q = {p}, [p]
        while q:
            x, y = q.pop()
            for a in (-1, 0, 1):
                for b in (-1, 0, 1):
                    n = (x + a, y + b)
                    if n in body and n not in cp:
                        cp.add(n)
                        q.append(n)
        seen |= cp
        if len(cp) < 12:
            for p2 in cp:
                o[p2] = (0, 0, 0, 0)
    cx, cy = c
    for x, y in sorted(w, key=lambda p: -((p[0] - cx) ** 2 + (p[1] - cy) ** 2)):  # vzdialenejšie najprv, bližšie navrch
        nx, ny = round(cx + (x - cx) * k), round(cy + (y - cy) * k) + bob
        if 0 <= nx < W and 0 <= ny < H and not (o[nx, ny][3] and (nx - 0, ny) not in w and o[nx, ny][:3] not in KR and o[nx, ny][:3] != K):
            col = px[x, y][:3]
            if dark:
                col = DARKER.get(col, col)
            if not o[nx, ny][3] or o[nx, ny][:3] in KR or o[nx, ny][:3] == K:
                o[nx, ny] = col + (255,)
    return out


def shifted(im, dx, dy):
    out = Image.new('RGBA', im.size)
    out.paste(im, (dx, dy), im)
    return out


def head(im, w, d):
    W, H = im.size
    px = im.load()
    pts = [(x, y) for y in range(H) for x in range(W) if px[x, y][3] and (x, y) not in w]
    cx, cy = sum(x for x, y in pts) / len(pts), sum(y for x, y in pts) / len(pts)
    n = (d[0] ** 2 + d[1] ** 2) ** 0.5
    dx, dy = d[0] / n, d[1] / n
    axis = [(x, y) for x, y in pts if abs((x - cx) * -dy + (y - cy) * dx) <= 2.5] or pts
    return max(axis, key=lambda p: (p[0] - cx) * dx + (p[1] - cy) * dy)


def main():
    src, dst = sys.argv[1], sys.argv[2]
    if os.path.exists(dst):
        shutil.rmtree(dst)
    os.makedirs(os.path.join(dst, 'rotations'))
    for d, v in DIRS.items():
        im = Image.open(os.path.join(src, 'rotations', d + '.png')).convert('RGBA')
        im.save(os.path.join(dst, 'rotations', d + '.png'))
        w = wings(im)
        c = center(im, w)
        wd = os.path.join(dst, 'animations', 'Running', d)
        os.makedirs(wd)
        for i, (k, dark, bob) in enumerate([(1, False, 0), (0.7, True, 1), (0.45, True, 1), (0.7, True, 0)]):
            flap(im, w, c, k, dark, bob).save(os.path.join(wd, 'frame_%03d.png' % i))
        ad = os.path.join(dst, 'animations', 'Attack', d)
        os.makedirs(ad)
        f0 = shifted(flap(im, w, c, 0.7, True, 0), -v[0], -v[1])
        f1 = shifted(im, v[0] * 2, v[1] * 2)
        f2 = f1.copy()
        hx, hy = head(f2, {(x + v[0] * 2, y + v[1] * 2) for x, y in w}, v)
        o = f2.load()
        for t, col in ((1, ACID[0]), (2, ACID[1]), (3, ACID[2])):  # bodnutie: kropaje kyseliny pred hlavou
            for side in (-1, 0, 1):
                x, y = round(hx + v[0] * t - v[1] * side * (t - 1)), round(hy + v[1] * t + v[0] * side * (t - 1))
                if 0 <= x < im.width and 0 <= y < im.height and not o[x, y][3] and (side == 0 or t > 1):
                    o[x, y] = col + (255,)
        for i, fr in enumerate([f0, f1, f2, im]):
            fr.save(os.path.join(ad, 'frame_%03d.png' % i))
        print(d, 'krídla px:', len(w))


if __name__ == '__main__':
    main()
