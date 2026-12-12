"""Zvitok v menu z PixelLabu (Grafika/0. Menu/Zvitok/2.png, 128x128) -> www/js/scroll-art.js (SCROLL_ART_URL, PNG vložený ako data URL).
Vložený obrázok nezašpiní plátno (obrázok zo súboru v niektorých prehliadačoch áno a toDataURL potom zlyhá).
Úpravy:
- koncovky zvinutého papiera (hlavice so záhlavím, stĺpce <= 15 a >= 112 v riadkoch zvinutia) sa prefarbia na tmavé drevo,
- obrys papiera po bokoch (stĺpce 18 a 109, riadky 25–103) sa doplní, kde chýba – pri opakovaní okraja by inak presvitali dierky.
Použitie: python tools/scroll_art.py
"""
import base64
import io
import os
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
im = Image.open(os.path.join(ROOT, 'Grafika', '0. Menu', 'Zvitok', '2.png')).convert('RGBA')
p = im.load()
h = lambda c: '#%02x%02x%02x' % c[:3]
rgb = lambda s: tuple(int(s[i:i + 2], 16) for i in (1, 3, 5))
# pergamen -> tmavé drevo (podľa jasu)
WOOD = {'#5a3e22': '#24140a', '#7a5a36': '#3e2412', '#8a6438': '#563218', '#a88a62': '#6a4020', '#b08a58': '#7a4a24',
        '#c8a878': '#925a2c', '#d8bc8c': '#a86c36', '#e4cc9e': '#bc8044', '#eedcb4': '#d09656', '#f6ead0': '#e0ac6c', '#fbf4e2': '#e8bc80'}
for y in list(range(6, 25)) + list(range(104, 123)):
    for x in list(range(0, 16)) + list(range(112, 128)):
        c = p[x, y]
        if c[3] and h(c) in WOOD: p[x, y] = rgb(WOOD[h(c)]) + (c[3],)
for y in range(25, 104):                      # riadok s okrajom o bod dnu: obrys a okraj sa posunú von (bez dierky, bez dvojitého obrysu)
    if not p[18, y][3]: p[18, y], p[19, y] = p[19, y], p[20, y]
    if not p[109, y][3]: p[109, y], p[108, y] = p[108, y], p[107, y]
buf = io.BytesIO(); im.save(buf, 'PNG', optimize=True)
url = 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()
with open(os.path.join(ROOT, 'www', 'js', 'scroll-art.js'), 'w', encoding='utf-8') as f:
    f.write("'use strict';\n// zvitok v menu z PixelLabu – vygenerované: tools/scroll_art.py, ručne neupravovať\nconst SCROLL_ART_URL = '" + url + "';\n")
im.save(os.path.join(os.environ.get('TEMP', '.'), 'zvitok-upraveny.png'))
print(len(url))
