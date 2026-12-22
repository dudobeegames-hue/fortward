"""Doplní chýbajúci tmavý obrys do hotovej postavy (www/js/<meno>-art.js z tools/pixellab2js.py), bez pôvodných PNG.

Použitie: python tools/outline_art.py <meno> [<meno> ...]     napr. dgolem dbeast eking dspider
Obrys (znak K, 1 bod kresby) pribudne len tam, kde okraj tela ešte nie je tmavý, takže hotový obrys nezhrubne
a opakované spustenie už nič nezmení. Drobné odletujúce úlomky a záblesky výstrelu (FLASH) ostanú bez obrysu.
"""
import json
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DARK = 50    # jas, pod ktorým sa okraj berie ako hotový obrys
LEAST = 60   # menšie súvislé plôšky (iskry, dym) sa neobkresľujú
NOTE = '// obrys doplnený: tools/outline_art.py (po novom prevode z PixelLabu spustiť znova)'
# záblesk a dym pri hlavni v snímkach útoku 1 a 2: podľa smeru stĺpec, od ktorého (>0) alebo po ktorý (<0) svetlé body patria výstrelu
FLASH = {'dbeast': [44, 50, 44, -16, -24, -20, -24, 46]}

# farby, okolo ktorých sa obrys nedopĺňa (tenká tetiva luku by bola priveľmi hrubá)
BARE = {'ehunt': {'#ffffff', '#d0d4d8', '#f0ead8', '#9aa0a8'}}

src = open(os.path.join(ROOT, 'www/js/sprites.js'), encoding='utf8').read()
PAL = dict(re.findall(r"(\w): '(#[0-9a-f]{6})'", src.split('const PAL = {')[1].split('};')[0]))
SIDES = ((1, 0), (-1, 0), (0, 1), (0, -1))


def lum(h):
    return .299 * int(h[1:3], 16) + .587 * int(h[3:5], 16) + .114 * int(h[5:7], 16)


def outline(fr, L, flash=None, bare=()):
    h, w = len(fr), len(fr[0])
    seen, out, cut = set(), [list(r) for r in fr], 0
    skip = lambda x, y: flash and L[fr[y][x]] > 120 and (x >= flash if flash > 0 else x <= -flash)
    for y0 in range(h):
        for x0 in range(w):
            if fr[y0][x0] == '.' or (x0, y0) in seen: continue
            seen.add((x0, y0)); comp = [(x0, y0)]
            for x, y in comp:
                for q in ((x + a, y + b) for a in (-1, 0, 1) for b in (-1, 0, 1)):
                    if 0 <= q[0] < w and 0 <= q[1] < h and q not in seen and fr[q[1]][q[0]] != '.': seen.add(q); comp.append(q)
            if len(comp) < LEAST: continue
            for x, y in comp:
                if L[fr[y][x]] < DARK or fr[y][x] in bare or skip(x, y): continue
                for a, b in SIDES:
                    if not (0 <= x + a < w and 0 <= y + b < h): cut += 1
                    elif fr[y + b][x + a] == '.': out[y + b][x + a] = 'K'
    return [''.join(r) for r in out], cut


for name in sys.argv[1:]:
    path = os.path.join(ROOT, 'www/js', name + '-art.js')
    text = open(path, encoding='utf8').read()
    at = re.search(r'const \w+ = (?=\{"rot")', text)
    data, n = json.JSONDecoder().raw_decode(text[at.end():])
    L = {k: lum(v) for k, v in {**PAL, **data.get('pal', {})}.items()}
    bare = {k for k, v in {**PAL, **data.get('pal', {})}.items() if v in BARE.get(name, ())}
    cut = added = 0

    def go(fr, flash=None):
        global cut, added
        new, c = outline(fr, L, flash, bare)
        cut += c; added += sum(a != b for r, s in zip(fr, new) for a, b in zip(r, s))
        return new

    fl = FLASH.get(name)
    data['rot'] = [go(f) for f in data['rot']]
    data['run'] = [[go(f) for f in d] for d in data['run']]
    data['atk'] = [[go(f, fl[i] if fl and j else None) for j, f in enumerate(d)] for i, d in enumerate(data['atk'])]
    head = text[:at.start()]
    if NOTE not in head: head += NOTE + '\n'
    body = json.dumps(data, separators=(',', ':')).replace('],[', '],\n[')
    open(path, 'w', encoding='utf8', newline='\n').write(head + text[at.start():at.end()] + body + text[at.end() + n:])
    print('%s: doplnených bodov %d, orezaných na kraji plátna %d' % (name, added, cut))
