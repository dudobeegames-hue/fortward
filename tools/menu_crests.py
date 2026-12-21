"""Erby národov na drevenom podstavci (Grafika/0. Menu/Rasy) -> www/img/erby/.
Erby z PixelLabu (plátno 88x88, erb s dvoma krúžkami na zavesenie ~74x84) visia na podstavci 1:1 (bod erbu = bod podstavca).
Podstavec je tools/menu-stand-base.png (pôvodný podstavec z PixelLabu, už upravený: reťaze 6 bodov, otvor 45x60).
Tu sa v pixeloch zväčší, aby sa doň vošli väčšie erby:
- širší: kópie stĺpca dreva v strede (medzi reťazami, SPAN_MID) a vľavo aj vpravo medzi stĺpikom a reťazou (SPAN_SIDE),
  reťaze sú potom od seba toľko ako krúžky erbov (51 bodov),
- vyšší: kópie riadku stĺpikov (TALL riadkov).
Výstup: stand.png, <rasa>.png (erb orezaný na obsah) a stand.json s polohou erbu (ľavý horný roh), reťazí, tabuľky s menom a stredu erbu.
Použitie: python tools/menu_crests.py
"""
import json
import os
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = os.path.join(ROOT, 'Grafika', '0. Menu', 'Rasy')
OUT = os.path.join(ROOT, 'www', 'img', 'erby')
# rasa -> priečinok z PixelLabu
RACES = {'ludia': 'heraldic_shield_crest_pixel_a', 'orkovia': 'heraldic_shield_cres_2', 'nemrtvi': 'heraldic_shield_cres_3',
         'elfovia': 'heraldic_shield_cres_4', 'pustny': 'heraldic_shield_cres', 'severania': 'heraldic_shield_cres_5'}
SPAN_MID, SPAN_SIDE, TALL = 17, 10, 27
COL_L, COL_MID, COL_R, ROW_POST = 28, 48, 68, 55   # stĺpce/riadok podstavca, ktoré sa opakujú (čisté drevo)
CHAIN_L, CHAIN_R, CHAIN_BOT = 31.5, 65, 25         # stredy reťazí a ich posledný riadok v podstavci
PLATE_Y = 93.5                                     # stred tabuľky s menom (riadok)

st = Image.open(os.path.join(ROOT, 'tools', 'menu-stand-base.png')).convert('RGBA')


def widen(im, inserts):
    """inserts: [(stĺpec, počet)] – od najväčšieho stĺpca, aby sa ďalšie nepohli"""
    for cx, n in sorted(inserts, reverse=True):
        w, h = im.size
        out = Image.new('RGBA', (w + n, h))
        out.paste(im.crop((0, 0, cx, h)), (0, 0))
        for k in range(n): out.paste(im.crop((cx, 0, cx + 1, h)), (cx + k, 0))
        out.paste(im.crop((cx, 0, w, h)), (cx + n, 0))
        im = out
    return im


st = widen(st, [(COL_L, SPAN_SIDE), (COL_MID, SPAN_MID), (COL_R, SPAN_SIDE)])
w, h = st.size
tall = Image.new('RGBA', (w, h + TALL))
tall.paste(st.crop((0, 0, w, ROW_POST)), (0, 0))
for k in range(TALL): tall.paste(st.crop((0, ROW_POST, w, ROW_POST + 1)), (0, ROW_POST + k))
tall.paste(st.crop((0, ROW_POST, w, h)), (0, ROW_POST + TALL))
bb = tall.getbbox()
body = tall.crop(bb)
W, H = body.width + (body.width % 2) + 4, body.height + (body.height % 2) + 4
canvas = Image.new('RGBA', (W, H))
sx, sy = (W - body.width) // 2 - bb[0], (H - body.height) // 2 - bb[1]
canvas.alpha_composite(body, ((W - body.width) // 2, (H - body.height) // 2))
canvas.save(os.path.join(OUT, 'stand.png'))

chainL = CHAIN_L + SPAN_SIDE + sx
chainR = CHAIN_R + SPAN_SIDE + SPAN_MID + sx
chainBot = CHAIN_BOT + sy
crests = {}
for key, folder in RACES.items():
    rd = os.path.join(SRC, folder, 'rotations')
    fn = folder + '.png' if os.path.exists(os.path.join(rd, folder + '.png')) else sorted(f for f in os.listdir(rd) if f.endswith('.png'))[0]  # vymenený erb môže mať iné meno
    im = Image.open(os.path.join(rd, fn)).convert('RGBA')
    cr = im.crop(im.getbbox())
    cr.save(os.path.join(OUT, key + '.png'))
    cp = cr.load()
    top = next(y for y in range(cr.height) if any(cp[x, y][3] > 128 for x in range(cr.width)))
    xs = [x for x in range(cr.width) if cp[x, top][3] > 128]            # horný riadok = dva krúžky
    left = [x for x in xs if x < cr.width / 2]; right = [x for x in xs if x >= cr.width / 2]
    hl, hr = (min(left) + max(left)) / 2, (min(right) + max(right)) / 2
    x = round((chainL + chainR) / 2 - (hl + hr) / 2)
    crests[key] = {'w': cr.width, 'h': cr.height, 'x': x, 'y': chainBot + 1}
c0 = crests['ludia']
info = {'stand': [W, H], 'chains': [chainL, chainR, chainBot], 'plateY': PLATE_Y + TALL + sy,
        'center': [c0['x'] + c0['w'] / 2, c0['y'] + c0['h'] / 2], 'crests': crests}
json.dump(info, open(os.path.join(OUT, 'stand.json'), 'w'), indent=1)
print(json.dumps({k: v for k, v in info.items() if k != 'crests'}))
print(json.dumps({k: [v['x'], v['y']] for k, v in crests.items()}))
