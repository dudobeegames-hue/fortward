"""Hrad trpaslíkov (TTH1–5) z PixelLabu -> www/js/nordic-castle-art.js: na rohové stĺpy hradby dokreslí holé žrde
(fialové zástavky na nich veje hra, súradnice POLES sú aj v buildings.js) a zavolá pixellab2obj.py.
Použitie: python tools/ncastle_fix.py"""
import os, subprocess, sys, tempfile
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = os.path.join(ROOT, 'Grafika', '6. Seversky trpaslici', 'budovy', '1. hrad')
LEN = 11                       # výška žrde nad stĺpom v jemných bodoch
K, WOOD, TIP = (22, 22, 28, 255), (148, 105, 63, 255), (240, 200, 72, 255)
POSTS = [(33, 94), (34, 94), (34, 94), (34, 94, 11, 117), (34, 94, 11, 117)]  # stĺpce stĺpov (stredy), 4. a 5. úroveň aj bočné
out = []
tmp = tempfile.mkdtemp()
for i, xs in enumerate(POSTS):
    im = Image.open(os.path.join(SRC, 'TTH%d.png' % (i + 1))).convert('RGBA'); px = im.load(); poles = []
    for x in xs:
        y = next(y for y in range(128) if px[x, y][3])      # vrch stĺpa
        top = y - LEN
        assert top >= 1, (i + 1, x, y)
        for yy in range(top, y + 1):
            for dx in (-1, 1):
                if not px[x + dx, yy][3]: px[x + dx, yy] = K
            px[x, yy] = TIP if yy == top else WOOD
        px[x, top - 1] = K
        poles.append((x, top))
    f = os.path.join(tmp, 'TTH%d.png' % (i + 1)); im.save(f); out.append(f); print(i + 1, poles)
subprocess.check_call([sys.executable, os.path.join(ROOT, 'tools', 'pixellab2obj.py'), '--snap16', 'www/js/nordic-castle-art.js', 'NORDIC_CASTLE_ART'] + out)
subprocess.check_call([sys.executable, os.path.join(ROOT, 'tools', 'nordic_snow.py'), 'www/js/nordic-castle-art.js', 'NORDIC_CASTLE_ART'])
