"""Dorobí animácie púštnych obliehacích strojov z PixelLabu (Grafika/5. Piesočný ludia/budovy/5. obliehacie).

Amonov baran (má len rotations/): jazda a úder ako kostený baran nemŕtvych (tools/uram-anim.py) – predný kus
(zlatá baranie hlava a koniec kmeňa) = všetko pred prednou hranou tyrkysovej strechy v páse okolo osi stroja.

Slnečný vrhač (rotations/ + výstrel na sever a juh, 5 snímok): jazda = pohupovanie voza (tools/ram-anim.py).
Výstrel: PixelLab dal snímky v inom poradí – hra chce [švih s balvanom, hore prázdne, hore prázdne, návrat]:
sever 1, 4, 4, 2 a juh 2, 3, 3, 1 (od 0). Snímky na sever sú v plátne posunuté oproti rotácii – zarovnajú sa na ňu.
Všetko sa doplní o PAD riadkov navrchu (rameno s balvanom pri výstrele siaha až k hornému okraju).

Použitie: python tools/dsiege-anim.py <priečinok 5. obliehacie> <výstupný priečinok>
Výstup: <výstup>/baran a <výstup>/vrhac s rotations/ a animations/Walk|Attack/<smer>/frame_*.png (pre tools/pixellab2js.py).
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
um.purple = lambda c: c[1] > c[0] + 25 and c[2] > c[0] + 20  # tyrkysová strecha (#1e6e6a … #6ad0c4) namiesto fialovej
PAD = 8
FIRE = {'north': [1, 4, 4, 2], 'south': [2, 3, 3, 1]}


def pad(im):
    out = Image.new('RGBA', (im.width, im.height + PAD), (0, 0, 0, 0))
    out.paste(im, (0, PAD))
    return out


def align(rot, fr):
    """Posun snímky (dx, dy), pri ktorom najlepšie sedí na rotáciu (porovnajú sa nepriehľadné body)."""
    best = None
    rp, W, H = rot.load(), rot.width, rot.height
    for dy in range(-10, 11):
        for dx in range(-3, 4):
            sh = Image.new('RGBA', fr.size, (0, 0, 0, 0)); sh.paste(fr, (dx, dy)); sp = sh.load()
            bad = sum(1 for y in range(H) for x in range(W) if (rp[x, y][3] > 128) != (sp[x, y][3] > 128))
            if best is None or bad < best[0]: best = (bad, dx, dy)
    return best


def ram(src, dst):
    for d, vec in ra.DIRS.items():
        im = Image.open(os.path.join(src, 'rotations', d + '.png')).convert('RGBA')
        os.makedirs(os.path.join(dst, 'rotations'), exist_ok=True)
        im.save(os.path.join(dst, 'rotations', d + '.png'))
        wd = os.path.join(dst, 'animations', 'Walk', d); os.makedirs(wd)
        for i, dn in enumerate([0, 1, 0, 1]): ra.bounce(im, dn).save(os.path.join(wd, 'frame_%03d.png' % i))
        ad = os.path.join(dst, 'animations', 'Attack', d); os.makedirs(ad)
        m, geo = um.front_mask(im, vec) if d != 'north' else (set(), None)
        for i, k in enumerate([0, 3, 2]):
            (im.copy() if k == 0 else um.strike(im, m, geo, k) if len(m) >= 40 else ra.shift_all(im, vec, k * 0.7)).save(os.path.join(ad, 'frame_%03d.png' % i))
        print('baran', d, 'predný kus px:', len(m))


def cat(src, dst):
    anim = next(n for n in os.listdir(os.path.join(src, 'animations')) if 'firing' in n.lower() or 'attack' in n.lower())
    for d in ra.DIRS:
        im = Image.open(os.path.join(src, 'rotations', d + '.png')).convert('RGBA')
        os.makedirs(os.path.join(dst, 'rotations'), exist_ok=True)
        pad(im).save(os.path.join(dst, 'rotations', d + '.png'))
        wd = os.path.join(dst, 'animations', 'Walk', d); os.makedirs(wd)
        for i, dn in enumerate([0, 1, 0, 1]): pad(ra.bounce(im, dn)).save(os.path.join(wd, 'frame_%03d.png' % i))
    for d, pick in FIRE.items():
        rot = pad(Image.open(os.path.join(src, 'rotations', d + '.png')).convert('RGBA'))
        fs = [pad(Image.open(os.path.join(src, 'animations', anim, d, 'frame_%03d.png' % i)).convert('RGBA')) for i in range(5)]
        bad, dx, dy = align(rot, fs[0])
        print('vrhač', d, 'posun snímok', dx, dy, 'nezhoda px', bad)
        ad = os.path.join(dst, 'animations', 'Attack', d); os.makedirs(ad)
        for i, k in enumerate(pick):
            o = Image.new('RGBA', rot.size, (0, 0, 0, 0)); o.paste(fs[k], (dx, dy)); o.save(os.path.join(ad, 'frame_%03d.png' % i))


def main():
    src, dst = sys.argv[1], sys.argv[2]
    if os.path.exists(dst): shutil.rmtree(dst)
    ram(os.path.join(src, 'Desert_nomad_siege_b'), os.path.join(dst, 'baran'))
    cat(os.path.join(src, 'Desert_nomad_siege_c'), os.path.join(dst, 'vrhac'))


if __name__ == '__main__':
    main()
