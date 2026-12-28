"""Príprava elfských budov z PixelLabu: tam, kde je okraj kresby svetlý, doplní chýbajúci tmavý obrys (1 bod); hotový obrys nezhrubne.

Použitie: python tools/ebuild_fix.py <obrázok.png> <výstup.png> [--pole]   (--nordic = trpaslíci: takmer čierny obrys; --pole = kasárne: krátky kolík na hrebeni strechy predĺži na žrď pre zástavku)
Potom: python tools/pixellab2obj.py www/js/elf-<budova>-art.js ELF_<BUDOVA>_ART <výstup.png>
"""
import sys
from PIL import Image

K, LIGHT = (20, 20, 26, 255) if '--nordic' in sys.argv else (42, 30, 20, 255), 95
src = Image.open(sys.argv[1]).convert('RGBA')
im = Image.new('RGBA', (src.width + 2, src.height + 2)); im.paste(src, (1, 1)); o = im.copy(); px, out = im.load(), o.load()
n = 0
for y in range(im.height):
    for x in range(im.width):
        if px[x, y][3]: continue
        for a, b in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= a < im.width and 0 <= b < im.height and px[a, b][3]:
                r, g, bl = px[a, b][:3]
                if .3 * r + .59 * g + .11 * bl > LIGHT: out[x, y] = K; n += 1; break
if '--pole' in sys.argv:
    for y in range(1, 8):
        for x, c in ((26, K), (27, (216, 204, 180, 255) if y < 4 else (168, 152, 128, 255)), (28, K)): out[x, y] = c
    out[27, 0] = K
o.save(sys.argv[2]); print(ascii(sys.argv[1]), n)
