"""Hradby z PixelLabu: zo vzorky rovnej hradby (jedno políčko, opakuje sa vedľa seba) poskladá 16 variantov podľa susedov.

Použitie: python tools/pixellab2walls.py <výstup.js> <MENO_KONŠTANTY> <rovná hradba úrovne 1> [<úrovne 2> …]
Súbor W*.png = hrubá hradba s ochodzou (zvislý úsek sa poskladá z nej, rohy a konce = vežička WT*.png vedľa nej, inak poskladaná), H*.png = stará plochá stena.
Bitmaska susedov ako v hre: N=1 E=2 S=4 W=8. Sprite má 32×64 px (v hre 16×32 bodov, jemná kresba), spodok je 2 body pod políčkom.
Každý variant je trikrát: zvislý úsek a pilier v strede políčka, pri jeho ľavom a pri pravom okraji.
Zvislý úsek = úzky rad brvien zo vzorky radený za sebou (každé o 4 px vyššie), roh a koniec = pilier zo vzorky o kus vyšší (drevo previazané lanom).
"""
import glob
import json
import os
import sys
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
CHARS = [chr(c) for c in range(33, 127) if chr(c) not in '."\'\\`']
W, H = 32, 64
TILE_TOP, FOOT = 28, 56   # horný okraj políčka v sprite, päta hradby (vodorovná aj zvislá)
GW, GH = 48, 100          # rám vysokej brány Bn.png / Tn.png (v hre 24×50 bodov, stred na stred políčka); spodok rámu = spodok rámu hradby
ROWS = {'EW1.png': (7, 8, 14), 'EW2.png': (7, 8, 13), 'EW3.png': (6, 7, 10), 'EW4.png': (6, 7, 10), 'EW5.png': (4, 5, 8), 'NW1.png': (10, 11, 18), 'NW2.png': (7, 8, 15), 'NW3.png': (8, 9, 16), 'NW4.png': (8, 9, 16), 'NW5.png': (8, 9, 16)}   # elfské prútie je členité, riadky sa z neho nedajú rozpoznať: (zábradlie, prvý riadok chodníka, prvý riadok čela)
ROWS_NOW = None
PALE_WALK = {'EW2.png', 'EW3.png', 'EW4.png', 'EW5.png', 'NW1.png', 'NW2.png', 'NW3.png', 'NW4.png', 'NW5.png'}   # svetlý kamenný chodník medzi hnedým prútím: zvislý úsek má hladký chodník so zriedkavými škvrnami a koly bez krémovej
PALE_NOW = False
# elfské kamenné hradby: vežička musí hradbu prevyšovať – z hladkej časti steny sa vynechajú riadky, v tele vežičky sa dvojice riadkov zopakujú (šírka ostáva)
CUT_ROWS = {'EW3.png': range(21, 29), 'EW4.png': (18, 29, 30, 31, 32, 33, 34), 'EW5.png': range(29, 37)}
TALL_ROWS = {'EWT3.png': (20, 27), 'EWT4.png': (20, 27), 'EWT5.png': (20, 28), 'NWT5.png': (19, 23, 27)}   # NWT5: o 6 px vyššia, aby pri vysokej zlatej bráne nezaostávala


def pick_rows(im, rows):
    q = Image.new('RGBA', (im.width, len(rows)))
    for i, y in enumerate(rows): q.paste(im.crop((0, y, im.width, y + 1)), (0, i))
    return q


# elfské kamenné hradby: zábradlie zvislého úseku pri pohľade zhora (L svetlo, M kameň, D tieň, X medzera medzi zubmi, G lem) – farby zo vzorky
PARAPET = {'EW3.png': ('f0f0e8', 'd0d0cc', 'a8a8ac', '7a7a80', 'a8a8ac'), 'EW4.png': ('fafaf4', 'e8e8e0', 'c8c8c4', 'a0a0a4', 'f0c848'), 'EW5.png': ('ecece4', 'ecece4', 'a0a0a4', '8a8a90', 'f0c848')}
PARAPET_NOW = None
RIM = ['oooooo', 'oHHTTo', 'oHTTTo', 'oTTTTo', 'oTTTLo', 'oLLLLo', 'oMMMMo', 'oMMMFo', 'oooooo'] + ['o1223o'] * 7 + ['o4553o'] + ['o1223o'] * 7 + ['o4553o'] + ['o1223o'] * 7
# trpaslíci, 1. úroveň: brvnový plot zvislého úseku pri pohľade zhora – kôl každých 16 px (ako vo vzorke), medzi nimi brvno; T svetlý vrch, farby zo vzorky
RAILS = {'NW1.png': ({'T': 'b89a78', 'L': '94693f', 'M': '6e4a30', 'D': '4a3020'},
                     ['.oToo.', 'oTTLoo', 'oTTLMo', 'oTLLMo', 'oLLMDo', 'oLMMDo', 'oMMDDo', 'oMDDDo', 'oooooo', 'oLMDo.', 'oLMDo.', 'oTMDo.', 'oTMDo.', 'oLMDo.', 'oLMMo.', 'oLMDo.']),
         # 2. úroveň: palisáda – kôl tesne za kolom, svetlý rez navrchu
         'NW2.png': ({'T': 'ab8656', 'L': '85603a', 'M': '604028', 'D': '40281a'}, ['oTTTLo', 'oTTLLo', 'oMMDDo', 'oooooo']),
         # 3. úroveň: hladká žulová rímsa, raz za políčko hranatý kameň (ako vo vzorke)
         # 3.–5. úroveň: hladká rímsa (žula, meď, zlato), raz za políčko hranatý kameň (ako vo vzorke); H lesk, T L vrch kameňa, M F čelo kameňa, 1 2 3 rímsa, 4 škára
         'NW3.png': ({'H': '9da3af', 'T': '9da3af', 'L': '787d8a', 'M': '575b67', 'F': '3c3f49', '1': '9da3af', '2': '575b67', '3': '2a2a32', '4': '787d8a', '5': '3c3f49'}, RIM),
         'NW4.png': ({'H': 'ecb48a', 'T': 'cf8454', 'L': 'a85c38', 'M': '7a3e26', 'F': '7a3e26', '1': 'cf8454', '2': 'a85c38', '3': '4a2418', '4': 'a85c38', '5': '7a3e26'}, RIM),
         'NW5.png': ({'H': 'f8d048', 'T': 'e0ac30', 'L': 'b88420', 'M': '7a5210', 'F': '7a5210', '1': 'e0ac30', '2': 'b88420', '3': '7a5210', '4': 'b88420', '5': '7a5210'}, RIM)}
ROCKY = {'NW1.png', 'NW2.png'}   # balvany po stranách zvislého úseku
RAILS_NOW = None
ROCKS_NOW = False
# balvany pri päte zvislého úseku (vľavo; vpravo zrkadlovo a tmavšie), opakujú sa po 16 px
ROCKS = ['...oo', '.ooWW', 'oWWWA', 'oWASS', 'oASSS', 'oSSDS', 'oSSSD', '.oDDD', '..ooo', '.oWWA', '.oWAS', '.oSSS', '.oSDS', '.oSSD', '..oDD', '...oo']
ROCK_COL = {'W': 'c8d4e0', 'A': '9296a0', 'S': '686b75', 'D': '44464f'}


def rock_side(h, flip, y0):
    col = Image.new('RGBA', (5, h))
    for y in range(h):
        for x, ch in enumerate(ROCKS[(y0 + y + (8 if flip else 0)) % 16]):
            if ch == '.': continue
            if flip: ch = {'W': 'A', 'A': 'S'}.get(ch, ch)
            col.putpixel((4 - x if flip else x, y), OUT if ch == 'o' else tuple(int(ROCK_COL[ch][i:i + 2], 16) for i in (0, 2, 4)) + (255,))
    return col


CUT_COLS = {'NG1.png': (3, 46, 48), 'NG2.png': (3, 46, 48)}   # brána širšia ako rám 48 px: stĺpce vynechané z krajných balvanov (obrys ostane celý)
# sneh na medenej a zlatej rímse má vlastný odtieň, aby ho hra mimo severu vymenila za kov (nie za sivý kameň); sivé zvyšky na zlate = zlato
RIM_SNOW = {'NW4.png': {'f0f4f8': 'ffeeee', 'c0c7d2': 'ffeeee'}, 'NW5.png': {'ffffff': 'ffffee', '9298a6': 'ffffee', '6a6f7e': 'e0ac30', '4a4e5b': 'b88420'}}
GATE_DX = {}              # posun brány doprava v px podľa súboru (brána natočená do 3/4 má vráta mimo stredu kresby)
GF = GH - (H - FOOT)      # päta vysokej brány v jej ráme (rovnako vysoko ako päta hradby)
GOLD_TO_STONE = {(248, 220, 104): (238, 238, 242), (224, 176, 48): (220, 220, 226), (176, 126, 28): (164, 164, 176), (122, 82, 16): (128, 128, 142), (74, 46, 8): (92, 92, 108)}  # zlato lvl5 -> biely kameň
OUT, ROPE = (0x1c, 0x14, 0x0e, 255), (0x3e, 0x26, 0x14, 255)


def sample(path):
    im = Image.open(sorted(glob.glob(os.path.join(ROOT, path)))[0]).convert('RGBA')
    im = im.crop(im.split()[3].getbbox())
    assert im.width == 32, 'vzorka hradby má mať šírku jedného políčka (32 px), má %d' % im.width
    a = im.split()[3]
    bot = im.height
    for y in (17, 18) if os.path.basename(path) in RIM_SNOW else ():
        for x in range(32):
            c = RIM_SNOW[os.path.basename(path)].get('%02x%02x%02x' % im.getpixel((x, y))[:3])
            if c: im.putpixel((x, y), tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) + (255,))
    while os.path.basename(path).upper().startswith("UW") and bot > 1 and sum(1 for x in range(32) if a.getpixel((x, bot - 1))) < 16: bot -= 1   # (len nemŕtvi) päta = spodok múru; úzky výbežok piliera pod ním (UW3) sa odreže, inak by bola celá hradba vyššie
    im = im.crop((0, 0, 32, bot))
    cut = CUT_ROWS.get(os.path.basename(path), ())
    if cut: im = pick_rows(im, [y for y in range(im.height) if y not in cut])
    if os.path.basename(path).upper().startswith('EW'):          # elfovia: chýbajúci obrys nad prútím a pod pätou (vzorka sa opakuje, preto susedia cez okraj)
        for y in range(im.height):                                 # čierne linky vzorky (EW3) v odtieni obrysu
            for x in range(32):
                c = im.getpixel((x, y))
                if c[3] and sum(c[:3]) <= 75: im.putpixel((x, y), OUT)
        last = [x for x in range(32) if im.getpixel((x, im.height - 1)) == OUT]
        if len(last) > 19:                                        # spodný riadok už je obrys: len sa dotiahne
            for x in range(32): im.putpixel((x, im.height - 1), OUT)
        line = lambda c: c == OUT or (max(c[:3]) - min(c[:3]) < 12 and sum(c[:3]) <= 330)   # obrys či sivá škára (nad ňou by obrys trčal)
        q = Image.new('RGBA', (32, im.height + 2)); q.alpha_composite(im, (0, 1)); p = q.copy()
        for y in range(q.height):
            for x in range(32):
                if not p.getpixel((x, y))[3] and any(0 <= y + dy < q.height and p.getpixel(((x + dx) % 32, y + dy))[3] and not line(p.getpixel(((x + dx) % 32, y + dy))) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    q.putpixel((x, y), OUT)
        return q.crop((0, 0, 32, q.split()[3].getbbox()[3]))
    return im


def log_strip(s, w=7):
    """kus vzorky široký w px s obrysom vpravo – jeden rad zvislej palisády (rady sa kladú za seba)"""
    lg = Image.new('RGBA', (w + 1, s.height))
    lg.alpha_composite(s.crop((0, 0, w, s.height)))
    for y in range(s.height):                   # zvislý úsek bez zlata (zlaté hlavice zubov by sa radili za sebou do pásu)
        for x in range(w):
            c = lg.getpixel((x, y))
            if c[3] and c[:3] in GOLD_TO_STONE:
                lg.putpixel((x, y), GOLD_TO_STONE[c[:3]] + (255,))
    for y in range(s.height):
        if lg.getpixel((w - 1, y))[3]:
            lg.putpixel((w, y), OUT)
    return lg


def pillar(s):
    """zväzok kolov: 10 px zo vzorky, o 8 riadkov dlhší, s dvoma lanami a obrysom"""
    top = lambda x0: sum(s.getpixel((x, y))[3] > 0 for x in range(x0, x0 + 10) for y in range(4))
    x0 = max(range(s.width - 9), key=top)        # pilier tam, kde je vrch najplnší (celý zub cimburia)
    src = s.crop((x0, 0, x0 + 10, s.height))
    ext = 8
    p = Image.new('RGBA', (12, s.height + ext + 4))
    body = Image.new('RGBA', (10, s.height + ext))
    body.alpha_composite(src.crop((0, 0, 10, 14)), (0, 0))
    body.alpha_composite(src.crop((0, 6, 10, 14)), (0, 14))
    body.alpha_composite(src.crop((0, 14, 10, s.height)), (0, 14 + ext))
    p.alpha_composite(body, (1, 0))
    mid = [s.getpixel((x, s.height // 2)) for x in range(s.width)]
    wood = sum(1 for c in mid if c[3] and c[0] > c[2] + 20) > len(mid) // 2   # drevená palisáda: zväzok previazaný lanom
    for ry in ((12, 26) if wood else ()):       # laná
        for x in range(1, 11):
            p.putpixel((x, ry), ROPE if x % 3 else OUT)
    a = p.split()[3]
    for y in range(p.height):                   # obrys okolo
        for x in range(p.width):
            if a.getpixel((x, y)) == 0 and any(0 <= x + dx < p.width and 0 <= y + dy < p.height and a.getpixel((x + dx, y + dy)) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                p.putpixel((x, y), OUT)
    return p.crop(p.split()[3].getbbox())


SIDES = (16, 6, 26)  # stred zvislého úseku a piliera: v strede políčka, pri ľavom okraji (vľavo od hradu), pri pravom (vpravo od hradu)


def variants(s, cx=16):
    lg, pl = log_strip(s), pillar(s)
    vx = cx - lg.width // 2
    out = []
    for m in range(16):
        N, E, S, Wn = m & 1, m & 2, m & 4, m & 8
        im = Image.new('RGBA', (W, H))
        feet = []
        if N: feet += range(TILE_TOP + 4, FOOT, 4)            # brvná od horného okraja políčka k stredu
        if S: feet += range(FOOT + 4, H + 1, 4)               # a od stredu dolu k ďalšiemu políčku
        if N and S: feet.append(FOOT)
        for f in sorted(feet):                                # zozadu dopredu
            im.alpha_composite(lg, (vx, f - lg.height))
        if Wn: im.alpha_composite(s.crop((0, 0, cx, s.height)), (0, FOOT - s.height))        # rameno k ľavému susedovi
        if E: im.alpha_composite(s.crop((cx, 0, 32, s.height)), (cx, FOOT - s.height))       # a k pravému (vzorka sa opakuje po 32 px)
        straight = m in (5, 10)
        if not straight:
            im.alpha_composite(pl, (max(0, min(W - pl.width, cx - pl.width // 2)), FOOT + 2 - pl.height))
        if S and not straight:                                # brvná pred pilierom (bližšie k nám)
            for f in range(FOOT + 4, H + 1, 4):
                im.alpha_composite(lg, (vx, f - lg.height))
        out.append(im)
    return out


# ---- hrubá hradba s ochodzou (W*.png): vzadu kolová stena, v strede doskový chodník, vpredu čelo ----
def thick_rows(s):
    """riadky vzorky: vrch zadnej steny, zábradlie (tmavý riadok nad chodníkom), chodník, čelo"""
    if ROWS_NOW: return ROWS_NOW
    a = s.split()[3]
    dark = lambda y: sum(1 for x in range(32) if a.getpixel((x, y)) and sum(s.getpixel((x, y))[:3]) < 140)
    full = lambda y: all(a.getpixel((x, y)) for x in range(32))
    from collections import Counter
    uni = lambda y: Counter(s.getpixel((x, y))[:3] for x in range(32)).most_common(1)[0][1]
    rail = next(y for y in range(s.height) if full(y) and uni(y) >= 24)      # pás pod hrotmi / zubmi zadnej steny (plný, jednej farby – tmavý aj zlatý)
    walk0 = rail + 1
    ink = lambda y: sum(1 for x in range(32) if a.getpixel((x, y)) and sum(s.getpixel((x, y))[:3]) <= 75)  # obrys: ľudia #1c140e, nemŕtvi #1a1614 / #16161a
    face = next(y for y in range(walk0 + 2, s.height) if ink(y) >= 6)       # prvý riadok hrotov / zubov čela (obrysová farba; tmavý kameň chodníka sa nepočíta)
    band = lambda y: full(y) and uni(y) >= 24 and ink(y) < 6                 # riadok chodníka: plný, prevažne jednej farby (UW3 má tmavé škvrny), nie obrys
    for y0 in range(walk0, s.height - 3):                                    # kamenný chodník nemŕtvych (UW2): pás ≥ 3 takých riadkov až pod zadným múrom – vzorka má aj obrysový riadok nad zadným múrom, ktorý by sa vzal za zábradlie
        if all(band(y) for y in range(y0, y0 + 3)) and not band(y0 - 1):
            if y0 > walk0 + 1:
                y1 = y0
                while y1 < s.height and band(y1): y1 += 1
                return y0 - 1, y0, y1
            break
    return rail, walk0, face


def thick_parts(s):
    rail, walk0, face = thick_rows(s)
    walk = s.crop((0, walk0, 32, face))                       # doskový chodník (opakuje sa)
    wd = sorted({walk.getpixel((x, y))[:3] for x in range(32) for y in range(walk.height) if walk.getpixel((x, y))[3]}, key=sum)
    for y in range(walk.height if is_wood(s) else 0):          # drevený chodník bez tmavých klincov (kameň ostáva)
        for x in range(32):
            c = walk.getpixel((x, y))
            if c[3] and sum(c[:3]) < 150: walk.putpixel((x, y), wd[[sum(k) for k in wd].index(next(sum(k) for k in wd if sum(k) >= 150))] + (255,))
    tips = s.crop((0, 0, 32, walk0))                          # zadná kolová stena s hrotmi
    front = s.crop((0, face, 32, s.height))                   # čelo hradby (kolová stena smerom k hradu)
    return tips, walk, front, rail, walk0, face


def outline(p):
    a = p.split()[3]
    q = p.copy()
    for y in range(p.height):
        for x in range(p.width):
            if a.getpixel((x, y)) == 0 and any(0 <= x + dx < p.width and 0 <= y + dy < p.height and a.getpixel((x + dx, y + dy)) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                q.putpixel((x, y), OUT)
    return q


def stake_piece(s):
    """jeden kôl palisády pri pohľade zhora: hrot a kus čela, farby zo vzorky (od najsvetlejšej po najtmavšiu)"""
    rail = thick_rows(s)[0]                     # farby len z hrotov zadnej steny (kôl, nie kameň chodníka či čela)
    cols = sorted({c[:3] for c in (s.getpixel((x, y)) for x in range(32) for y in range(rail)) if c[3] and not c[1] > max(c[0], c[2]) + 20}, key=sum, reverse=True)   # bez zelených lístkov
    wood = [c for c in cols if sum(c) > 150 and not (PALE_NOW and sum(c) > 480)]
    L, M, D, DD = wood[0], wood[1], wood[len(wood) // 2], wood[-1]
    rows = ['.oLo.', 'oLLMo', 'oLMDo', 'oMDDo', 'oDDXo', 'ooooo']
    pc = {'L': L, 'M': M, 'D': D, 'X': DD, 'o': OUT[:3]}
    im = Image.new('RGBA', (5, len(rows)))
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch != '.': im.putpixel((x, y), pc[ch] + (255,))
    return im


def vstakes(s, h, flip=False):
    """zvislý rad kolov (pohľad zhora): kôl za kôlom po 3 px, vyčnievajú nad chodník"""
    st = stake_piece(s)
    if flip: st = st.transpose(Image.FLIP_LEFT_RIGHT)
    col = Image.new('RGBA', (6, h + st.height))
    for i, y in enumerate(range(0, h + 1, 3)):
        col.alpha_composite(st, (i % 2, y))
    return col


def is_wood(s):
    rail = thick_rows(s)[0]
    px = [s.getpixel((x, y)) for x in range(32) for y in range(rail) if s.getpixel((x, y))[3] and sum(s.getpixel((x, y))[:3]) > 150]
    return sum(1 for c in px if c[0] > c[2] + 20) > len(px) // 2


def vmerlons(s, h):
    """zvislý rad zubov cimburia (kamenné hradby): zub zo zadného radu vzorky, za ním medzera"""
    rail = thick_rows(s)[0]
    a = s.split()[3]
    my = next((y for y in (1, 0, 2) if any(not a.getpixel((x, y)) for x in range(1, 31))), 1)   # riadok s medzerami medzi zubmi (UW3 má medzery v riadku 1 zaplnené tmavou)
    x0 = next(x for x in range(32) if a.getpixel((x, my)) and (x == 0 or not a.getpixel((x - 1, my))))
    if ROWS_NOW:                                 # elfovia: vzorka začína v strede zuba – vezme sa prvý celý
        x0 = next(x for x in range(1, 32) if a.getpixel((x, my)) and not a.getpixel((x - 1, my)))
    x1 = next(x for x in range(x0, 32) if not a.getpixel((x, my)))
    mw = x1 - x0
    mer = s.crop((x0, 0, x1, rail))
    if mw != 6: mer = mer.resize((6, rail), Image.NEAREST)
    col = Image.new('RGBA', (6, h + rail))
    for y in range(0, h + 1, rail + 2):
        col.alpha_composite(mer, (0, y))
    return col


def vparapet(h, flip, y0):
    if RAILS_NOW:
        pc = {k: tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) + (255,) for k, c in RAILS_NOW[0].items()}; pc['o'] = OUT; pc['.'] = (0, 0, 0, 0)
        rows = RAILS_NOW[1]
        if flip and rows is RIM: y0 += 16          # kamene pravej rímsy o pol políčka nižšie: striedajú sa ako vpredu a vzadu na vodorovnej hradbe
        col = Image.new('RGBA', (6, h))
        for y in range(h):
            for x, ch in enumerate(rows[(y0 + y) % len(rows)]): col.putpixel((5 - x if flip else x, y), pc[ch])
        return col
    """zvislé zábradlie: zuby po 8 px (políčko má 32 px, preto na seba políčka nadväzujú), po vnútornej strane súvislý lem"""
    pc = {k: tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) + (255,) for k, c in zip('LMDXG', PARAPET_NOW)}
    pc['o'] = OUT
    rows = ['oLLLGo', 'oLMMGo', 'oLMMGo', 'oLMMGo', 'oMMDGo', 'oDDDGo', 'oXXXGo', 'oXXXGo']
    col = Image.new('RGBA', (6, h))
    for y in range(h):
        for x, ch in enumerate(rows[(y0 + y) % 8]): col.putpixel((5 - x if flip else x, y), pc[ch])
    return col


def palisade_post(s):
    """trpaslíci, 2. úroveň: roh palisády zo vzorky – čelo o 7 riadkov vyššie a cez koly sivá železná obruč (ako na bránach)"""
    w, x0 = 21, 1
    rows = list(range(0, 24)) + list(range(17, 24)) + list(range(24, s.height))
    t = pick_rows(s.crop((x0, 0, x0 + w, s.height)), rows)
    for y, c in ((21, OUT), (22, (0x92, 0x96, 0xa0, 255)), (23, (0x68, 0x6b, 0x75, 255)), (24, (0x44, 0x46, 0x4f, 255)), (25, OUT)):
        for x in range(w): t.putpixel((x, y), (0xc8, 0xd4, 0xe0, 255) if y == 22 and x in (3, 4, 5, 12, 13) else c)
    q = Image.new('RGBA', (w + 2, t.height + 1)); q.alpha_composite(t, (1, 0))
    return outline(q)


def corner_post(s):
    """trpaslíci (kým nie je NWT*.png): rohová plošina zo vzorky – koly na všetkých štyroch rohoch, pod plotom dva rady balvanov, aby prevyšovala hradbu"""
    rock, w = 27, 21                               # prvý riadok balvanov vo vzorke, šírka od kola po kôl
    t = Image.new('RGBA', (w, s.height + 7))
    t.alpha_composite(s.crop((0, 0, w, 18)))                                   # zadný plot (koly na krajoch) a chodník
    for y in range(11, 18):                                                     # chodník bez hrotov predných kolov
        for x in range(w): t.putpixel((x, y), OUT if x in (0, w - 1) else s.getpixel((x if x < 11 else x - 6, 12)))
    t.alpha_composite(s.crop((11, 13, 11 + w, rock)), (0, 13))                  # predný plot (koly na krajoch)
    low = Image.new('RGBA', (32, 10)); low.alpha_composite(s.crop((8, rock, 32, rock + 10))); low.alpha_composite(s.crop((0, rock, 8, rock + 10)), (24, 0))
    t.alpha_composite(s.crop((11, rock, 11 + w, rock + 9)), (0, rock))
    t.alpha_composite(low.crop((11, 0, 11 + w, 10)), (0, rock + 7))
    q = Image.new('RGBA', (w + 2, t.height + 1)); q.alpha_composite(t, (1, 0))
    return outline(q)


def thick_variants(s, cx=16, tower=None, nt=(7, 11, 13, 14, 15)):   # T-spoje a kríženia bez vežičky (hradby sa len prekrížia; blok hradieb nie je plný vežičiek)
    STR = {5, 10} | set(nt)                       # bez vežičky: rovné úseky (+ voliteľne T-spoje a kríženia)
    tips, walk, front, rail, walk0, face = thick_parts(s)
    sh = s.height
    wood = is_wood(s)
    vwalk = walk.copy()                            # chodník zvislého úseku: bez osamelých svetlých bodiek (radené pod sebou by tvorili bodkovanú čiaru)
    if wood:
        for y in range(walk.height):
            for x in range(1, walk.width - 1):
                c, l, r = walk.getpixel((x, y)), walk.getpixel((x - 1, y)), walk.getpixel((x + 1, y))
                if c[3] and l[3] and l == r and c != l and sum(c[:3]) > sum(l[:3]): vwalk.putpixel((x, y), l)
        for y in range(walk.height):              # ani osamelé zelené lístky elfov
            for x in range(1, walk.width):
                c = vwalk.getpixel((x, y))
                if c[1] > max(c[0], c[2]) + 20: vwalk.putpixel((x, y), vwalk.getpixel((x - 1, y)))
    if PALE_NOW:                                   # hladký chodník vysoký ako políčko (opakuje sa až po 32 px), škvrny farbami vzorky
        from collections import Counter
        cc = [c for c, _ in Counter(walk.getpixel((x, y)) for x in range(32) for y in range(walk.height) if walk.getpixel((x, y)) != OUT and not (RAILS_NOW and RAILS_NOW[1] is RIM and max(walk.getpixel((x, y))[:3]) - min(walk.getpixel((x, y))[:3]) > 40)).most_common(3)]   # (bez medi a zlata z predných stĺpikov)
        vwalk = Image.new('RGBA', (32, 32), cc[0])
        for k, (x, y) in enumerate(((9, 2), (17, 5), (12, 9), (20, 12), (10, 16), (15, 19), (21, 23), (11, 26), (17, 29))):
            sp = [c for c in cc[1:] if c != OUT]; c = sp[k % 2 % len(sp)]
            for d in range(2 + k % 2): vwalk.putpixel((x + d, y), c)
            if k % 3 == 0: vwalk.putpixel((x + 1, y + 1), c)
    vh = vwalk.height
    oy = FOOT - sh                                # vodorovná vzorka: päta čela na FOOT
    wy0, wy1 = oy + walk0, oy + face               # chodník vodorovného úseku v sprite
    VW = 22                                        # šírka zvislého úseku (koly z oboch strán, chodník v strede)
    TW = tower.width if tower is not None else VW
    tc = max(TW // 2, min(W - TW // 2, cx))           # stred vežičky – zvislý úsek ide presne pod ňou
    out = []
    join = None                                   # riadok (v políčku pod vežičkou), od ktorého sa spod nej vynára zvislý úsek; trpaslíci (RAILS) nižšie, vidno čelo rohu – inak zvislá hradba pôsobí vyššia ako vodorovná
    if tower is not None:                         # vysoká vežička (UWT4, UWT5): úsek siaha len po jej telo, okná ostanú vidno
        vx = max(0, min(W - VW, tc - VW // 2))
        ta = tower.split()[3]
        tbot = [max([y for y in range(tower.height) if ta.getpixel((x, y))] or [tower.height - 1]) for x in range(tower.width)]
        tx = tc - tower.width // 2
        join = [FOOT + 2 - tower.height + tbot[min(tower.width - 1, max(0, vx + bx - tx))] - (16 if RAILS_NOW else min(tower.height // 2, 24)) + 6 - 32 for bx in range(VW)]
    for m in range(16):
        N, E, S, Wn = m & 1, m & 2, m & 4, m & 8
        im = Image.new('RGBA', (W, H))
        vx = max(0, min(W - VW, tc - VW // 2))
        if N or S:
            top = (FOOT + 2 - min(tower.height // 2, 24) - 32 + 6 if tower is not None else 16 + FOOT - 56) if N else wy0 - 3   # bez vežičky tiež nie od vrchu sprite – inak prekryje strelca na políčku nad ním   # zhora kúsok pod polovicou vežičky vyššieho políčka (hradba vchádza do veže, nie ako vyššie poschodie)
            bot = H if S else wy1
            if tower is not None and m not in STR:        # pod vežičkou: zvislý úsek len od jej stredu (nevytŕča spod šikmých rohov)
                tmid = FOOT + 2 - tower.height // 2
                if not N: top = min(join) + 32 if RAILS_NOW else tmid
                if not S: bot = tmid
            cut = None
            if N and tower is not None:                               # horný okraj do V podľa spodných hrán vežičky vyššieho políčka (kopíruje steny veže)
                cut = join
                top = max(0, min(cut))
            body = Image.new('RGBA', (VW, H))
            for y in range(top - ((top - FOOT + 56) % vh) - vh, bot, vh):   # chodník (dosky naprieč)
                body.alpha_composite(vwalk.crop((2, 0, 2 + VW, vh)), (0, y)) if y >= 0 else body.alpha_composite(vwalk.crop((2, -y, 2 + VW, vh)), (0, 0)) if y > -vh else None
            body = body.crop((0, 0, VW, H))
            clip = Image.new('RGBA', (VW, H)); clip.alpha_composite(body.crop((0, top, VW, bot)), (0, top))
            body = clip
            plain = body.copy()                                       # samotný chodník bez kolov (na prechody v T-spojoch a kríženiach)
            sy = top - (0 if (N and tower is not None) or (not N and (Wn or E)) else 7)   # vetva T-spoja nevytŕča nad vodorovnú hradbu
            for flip, stx in ((False, 0), (True, VW - 6)):           # koly z oboch strán ako na vodorovnej hradbe
                hh = max(0, bot - sy - (0 if S else 7))
                body.alpha_composite(vparapet(hh + 6, flip, sy) if PARAPET_NOW or RAILS_NOW else vstakes(s, hh, flip=flip) if wood else vmerlons(s, hh), (stx, sy))
            if not S and (tower is None or m in STR):             # čelo na južnom konci
                body.alpha_composite(front.crop((3, 0, 3 + VW, front.height)), (0, wy1))
            if cut:
                for bx in range(VW):
                    for y in range(0, max(0, cut[bx])): body.putpixel((bx, y), (0, 0, 0, 0))
            ob = outline(body)
            if cut:                                                   # bez obrysu na hornom okraji (nadväzuje na vežu či úsek nad ním)
                for bx in range(VW):
                    for y in range(0, max(0, cut[bx])): ob.putpixel((bx, y), (0, 0, 0, 0))
            elif N and top > 0:                                         # bez obrysu na hornej hrane (tam nadväzuje úsek z vyššieho políčka – inak tmavý šev)
                for x in range(VW):
                    if body.getpixel((x, top - 1))[3] == 0: ob.putpixel((x, top - 1), (0, 0, 0, 0))
            if ROCKS_NOW:                                             # balvany po oboch stranách, spod plota
                y0 = max(0, max(cut) if cut else top if m in STR else FOOT - 8)     # pri rohu až od miesta, kde sa spod neho vynára zvislý úsek
                for flip, rx in ((False, vx - 4), (True, vx + VW - 1)):    # začína a na konci hradby aj končí celým balvanom
                    whole = lambda y: (y + (8 if flip else 0)) % 16 in (0, 9)
                    ra, rb = next(y for y in range(y0, y0 + 16) if whole(y)), bot if S else next(y for y in range(bot, 0, -1) if whole(y))
                    if rb > ra: im.alpha_composite(rock_side(rb - ra, flip, ra), (rx, ra))
            im.alpha_composite(ob, (vx, 0))
        if Wn or E:
            horiz = Image.new('RGBA', (W, H))
            if Wn: horiz.alpha_composite(s.crop((0, 0, cx, sh)), (0, oy))
            if E: horiz.alpha_composite(s.crop((cx, 0, 32, sh)), (cx, oy))
            im.alpha_composite(horiz)
            if (N or S) and m in STR and m not in (5, 10):          # T-spoj / kríženie: priechodné – chodníky sa spoja, koly a zuby neprekážajú
                if S:                                             # zvislá hradba nadol ide pred čelom vodorovnej (jej vrch, nie stena)
                    low = Image.new('RGBA', (VW, H)); low.alpha_composite(ob.crop((0, wy1, VW, H)), (0, wy1))
                    im.alpha_composite(low, (vx, 0))
                r0, r1 = (oy if N else wy0), (H if S else wy1)
                inner = Image.new('RGBA', (VW - 12, H)); inner.alpha_composite(plain.crop((6, r0, VW - 6, r1)), (0, r0))
                im.alpha_composite(inner, (vx + 6, 0))               # chodník zvislej hradby cez zadný / predný rad kolov
                hw = s.crop((0, walk0, 32, face))                 # bočné koly zvislej hradby prerušené tam, kam vedie vodorovný chodník (jeho vlastné dosky / kameň)
                if Wn: im.alpha_composite(hw.crop((vx, 0, vx + 6, hw.height)), (vx, wy0))
                if E: im.alpha_composite(hw.crop((vx + VW - 6, 0, vx + VW, hw.height)), (vx + VW - 6, wy0))
        if (N or S) and (Wn or E) and S:                     # zvislá vetva nadol ide pred vodorovnú (bližšie k nám)
            pass
        if m not in STR and (Wn or E or (N and S) == 0):
            # rohová vežička: kus vzorky 16 px, o 6 px vyšší, s lanom
            if tower is not None:                             # vežička z PixelLabu (WTn.png): päta na päte hradby, stred nad zvislým úsekom
                im.alpha_composite(tower, (tc - tower.width // 2, FOOT + 2 - tower.height))
                if S and RAILS_NOW:                           # tmavá linka na styku rohu so zvislým úsekom z políčka pod ním
                    for bx in range(VW): im.putpixel((vx + bx, join[bx] + 31), OUT)
                out.append(im)
                continue
            px0 = vx
            t = Image.new('RGBA', (VW, sh + 6))
            t.alpha_composite(s.crop((0, 0, VW, walk0 + 2)), (0, 0))
            t.alpha_composite(s.crop((0, walk0 - 4, VW, sh)), (0, walk0 + 2))
            for x in range(VW):
                if t.getpixel((x, sh + 6 - 14))[3]: t.putpixel((x, sh + 6 - 14), ROPE if x % 3 else OUT)
            im.alpha_composite(outline(t), (px0, FOOT + 2 - t.height))
        out.append(im)
    return out


def main():
    global H, FOOT, TILE_TOP
    pad = 0
    if '--pad' in sys.argv:                                  # vyšší rám (riadky navyše hore) pre vysoké vežičky – UWT4 má 61 px; game.js odčíta 'pad' pri polohe strelca
        i = sys.argv.index('--pad'); pad = int(sys.argv[i + 1]); del sys.argv[i:i + 2]
        H, FOOT, TILE_TOP = H + pad, FOOT + pad, TILE_TOP + pad
    argv = [a for a in sys.argv[1:] if a != '--snap16']
    snap = '--snap16' in sys.argv  # farby sa zaokrúhlia na 16 úrovní s odtieňom ako hrad (pixellab2obj --snap16), inak ich hra zaokrúhli po kanáloch a posunie odtieň
    out, name, paths = argv[0], argv[1], argv[2:]
    pal, levels, thick, gates, front = [], [], [], [], []
    for p in paths:
        rows_lv = []
        bn = os.path.basename(p)
        pre = bn[0] if bn[:2].upper() in ('OW', 'UW', 'DW', 'EW', 'NW') else ''      # OW1.png = orkská hradba: vežička OWT1.png, brány OG1.png …; UW1.png = nemŕtvi (UWT1, UG1); DW1.png = púštni (DWT1, DG1); EW1.png = elfovia (EWT1, EG1)
        core = bn[len(pre):]
        global OUT
        OUT = (0x1c, 0x14, 0x0e, 255)                         # obrys domaľovaných dielov: ľudia a orkovia hnedý
        if pre.upper() == 'U':                                # nemŕtvi: najčastejšia tmavá farba obrázka (obrys ako na citadele, nie hnedý ľudský)
            from collections import Counter
            dk = Counter(c[:3] for c in Image.open(os.path.join(ROOT, p)).convert('RGBA').getdata() if c[3] >= 128 and sum(c[:3]) <= 75)
            if dk: OUT = dk.most_common(1)[0][0] + (255,)
        if pre.upper() == 'E':                                # elfovia: obrys ako na vežičke tej istej úrovne (hnedý, od 3. úrovne sivý)
            from collections import Counter
            OUT = Counter(c for c in Image.open(os.path.join(ROOT, os.path.dirname(p), 'EWT' + core[1:])).convert('RGBA').getdata() if c[3] and sum(c[:3]) <= 200 and c[1] <= max(c[0], c[2]) + 10).most_common(1)[0][0]
        if pre.upper() == 'N': OUT = (0x16, 0x16, 0x1c, 255)  # trpaslíci: obrys ako na hrade
        global ROWS_NOW, PALE_NOW, PARAPET_NOW, RAILS_NOW, ROCKS_NOW
        RAILS_NOW, ROCKS_NOW = RAILS.get(bn), bn in ROCKY
        PARAPET_NOW = PARAPET.get(bn)
        ROWS_NOW, PALE_NOW = ROWS.get(bn), bn in PALE_WALK
        thick.append(1 if core.upper().startswith('W') else 0)
        tw = None
        if thick[-1]:                                         # k W1.png vežička WT1.png (roh a koniec hradby), ak je
            tp = os.path.join(ROOT, os.path.dirname(p), pre + 'WT' + core[1:])
            if os.path.exists(tp):
                tw = Image.open(tp).convert('RGBA'); tw = tw.crop(tw.split()[3].getbbox())
                dup = TALL_ROWS.get(os.path.basename(tp), ())
                if dup: tw = pick_rows(tw, [k for y in range(tw.height) for k in ((y, y - 1, y) if y - 1 in dup else (y,))])
        if thick[-1] and tw is None and pre.upper() == 'N': tw = (palisade_post if bn == 'NW2.png' else corner_post)(sample(p))
        vf = (lambda sm, cx: thick_variants(sm, cx, tw)) if thick[-1] else variants
        smp = sample(p)
        front.append(FOOT - smp.height + thick_rows(smp)[2] if thick[-1] else 0)   # riadok predného radu kolov / zubov v sprite (game.js: strelec stojí za ním)
        for im in [v for cx in SIDES for v in vf(sample(p), cx)]:
            rows = []
            for y in range(H):
                r = ''
                for x in range(W):
                    px = im.getpixel((x, y))
                    if px[3] < 128: r += '.'; continue
                    col = '#%02x%02x%02x' % px[:3]
                    if col not in pal: pal.append(col)
                    r += CHARS[pal.index(col)]
                rows.append(r)
            rows_lv.append(rows)
        levels.append(rows_lv)
        print('%s: 3 × 16 variantov %dx%d px' % (p, W, H))
        gp = os.path.join(ROOT, os.path.dirname(p), pre + 'G' + core[1:])
        bp = os.path.join(ROOT, os.path.dirname(p), pre + 'B' + core[1:])
        tp = os.path.join(ROOT, os.path.dirname(p), pre + 'T' + core[1:])
        sp = os.path.join(ROOT, os.path.dirname(p), 'staré', pre + 'B' + core[1:])
        # vysoká brána (strážnica s vežičkami, 88×88 ako veže): najnovšia Gn.png (88×88), potom Tn.png, Bn.png,
        # a kým nie je nová, stará staré/Bn.png; GnB.png = tá istá brána zboku na zvislú hradbu
        if os.path.exists(gp) and Image.open(gp).width > W: bp = gp
        elif os.path.exists(tp): bp = tp
        elif not os.path.exists(bp) and os.path.exists(sp): bp = sp
        vp = os.path.join(ROOT, os.path.dirname(p), pre + 'G' + core[1:-4] + 'B.png')
        if not os.path.exists(vp): vp = os.path.join(ROOT, os.path.dirname(p), pre + 'GB' + core[1:])   # aj DGB1.png

        def tall(path, side=False):  # brána do rámu GW×GH: na stred, päta na úrovni päty hradby (side = brána zboku: spodok kresby na pätu)
            braw = Image.open(path).convert('RGBA')
            braw = braw.crop(braw.split()[3].getbbox())
            if os.path.basename(path) in ('NG1.png', 'NG2.png') and braw.width > 44: braw.putpixel((44, 17), (0, 0, 0, 0))   # zatúlaný bod vedľa pravého kola
            drop = CUT_COLS.get(os.path.basename(path), ())
            if drop:
                keep = [x for x in range(braw.width) if x not in drop]; q = Image.new('RGBA', (len(keep), braw.height))
                for i, x in enumerate(keep): q.paste(braw.crop((x, 0, x + 1, braw.height)), (i, 0))
                braw = q
            if os.path.basename(path).upper().startswith('EG'):   # elfovia: chýbajúci obrys pod vrátami a koreňmi
                q = Image.new('RGBA', (braw.width, braw.height + 1)); q.alpha_composite(braw)
                for x in range(braw.width):
                    for y in range(braw.height * 4 // 5, braw.height):
                        c = braw.getpixel((x, y))
                        if c[3] and c != OUT and not q.getpixel((x, y + 1))[3]: q.putpixel((x, y + 1), OUT)
                braw = q.crop(q.split()[3].getbbox())
            assert braw.width <= GW and braw.height <= (GH if side else GF), 'vysoká brána je väčšia ako rám %dx%d' % (GW, GF)
            # päta: brána siaha v každom stĺpci (okrem krajných 3 px) aspoň po pätu hradby, aby spod nej netrčala hradba za ňou;
            # brána natočená do 3/4 má pätu šikmú – predná vežička potom siaha nižšie (pred hradbu)
            ba = braw.split()[3]
            bots = [max([y for y in range(braw.height) if ba.getpixel((x, y))] or [-1]) for x in range(min(3, braw.width // 4), braw.width - min(3, braw.width // 4))]
            ty = max(0, GF - braw.height) if side else GF - min(b for b in bots if b >= braw.height * 0.6) - 1   # stĺpce len so zástavou či strechou (vysoko) sa nerátajú
            assert ty + braw.height <= GH, 'brána po posune nadol presahuje rám'
            # vodorovne na stred rámu podľa tela brány (spodná polovica kresby), nie podľa zástav – tie trčia doprava a bránu by posunuli doľava
            body = [x for x in range(braw.width) if any(ba.getpixel((x, y)) for y in range(braw.height // 2, braw.height))]
            bx = round(GW / 2 - (min(body) + max(body) + 1) / 2)
            gi = Image.new('RGBA', (GW, GH))
            if os.path.basename(path) in ('NG1B.png', 'NG2B.png'):              # brvnová brána zboku by sa na hnedej ochodzi stratila: medzi kolmi je hradba prerušená tmavým priechodom
                for y in range(58, 86):
                    for x in range(13, 35):
                        c = OUT if y in (58, 85) or x in (13, 34) else (0x2a, 0x1a, 0x12, 255) if y < 62 or (x * 7 + y * 13) % 29 == 0 else (0x4a, 0x30, 0x20, 255)
                        gi.putpixel((x, y), c)
            gi.alpha_composite(braw, (bx + GATE_DX.get(os.path.basename(path), 0), ty))
            for y in range(GH):
                for x in range(GW):
                    c = gi.getpixel((x, y))
                    if c[3] >= 128 and '#%02x%02x%02x' % c[:3] not in pal: pal.append('#%02x%02x%02x' % c[:3])
            print('%s: vysoká brána %dx%d v ráme %dx%d' % (path, braw.width, braw.height, GW, GH))
            return [''.join('.' if gi.getpixel((x, y))[3] < 128 else CHARS[pal.index('#%02x%02x%02x' % gi.getpixel((x, y))[:3])] for x in range(GW)) for y in range(GH)]
        if thick[-1] and os.path.exists(bp) and Image.open(bp).width > W:
            gates.append({'rows': tall(bp), 'flags': []})   # zástavy má vlastné (z PixelLabu)
            if os.path.exists(vp): gates[-1]['v'] = tall(vp, True)  # brána zboku na zvislú hradbu
        elif thick[-1] and os.path.exists(gp):                 # stará nízka brána Gn.png (32 px): vodorovný úsek hradby s bránou, v tom istom ráme ako Wn.png
            graw = Image.open(gp).convert('RGBA')
            wraw = Image.open(os.path.join(ROOT, p)).convert('RGBA')
            dy = FOOT - wraw.split()[3].getbbox()[3]             # spodok hradby na FOOT, brána posunutá rovnako (ostane v ráme PixelLabu)
            gi = Image.new('RGBA', (W, H)); gi.alpha_composite(graw.crop((0, max(0, -dy), 32, graw.height)), (0, max(0, dy)))
            ga = gi.split()[3]
            tops = [min([y for y in range(H) if ga.getpixel((x, y))] or [H]) for x in range(W)]
            xl = min(range(6, 14), key=lambda x: (max(tops[x], tops[31 - x]), abs(x - 7)))   # zástavy súmerne na najvyššej dvojici stĺpov pri bráne
            fl = [xl, 31 - xl]   # vlajočky na najvyšších bodoch pri bráne (stĺpy / vežičky), nie na okrajoch hradby
            if fl[1] - fl[0] < 10: fl = [min(range(10, 22), key=lambda x: (tops[x], abs(x - 15.5)))]   # stĺpy pri sebe (štít strechy): jedna zástava na vrchole
            FLAG = ['aaba', 'abbcbdb', 'abbbbaa', 'aaa'] + ['aa'] * 5   # zástava ako na vežiach z PixelLabu (hra ju rozpozná a nechá viať)
            FCOL = {'a': (0x1c, 0x14, 0x0e, 255), 'b': (0x22, 0x33, 0x7a, 255), 'c': (0x3c, 0x64, 0xc8, 255), 'd': (0x3e, 0x26, 0x14, 255)}
            for k, fx in enumerate(fl):
                y0 = tops[fx] - len(FLAG)                         # päta žrde na vrchole stĺpa
                for ry, row in enumerate(FLAG):
                    for off, ch in enumerate(row):
                        x = fx + off                              # všetky zástavy vejú doprava ako na ostatných budovách
                        if 0 <= x < W and 0 <= y0 + ry < H: gi.putpixel((x, y0 + ry), FCOL[ch])
            gates.append({'rows': [''.join('.' if gi.getpixel((x, y))[3] < 128 else CHARS[pal.index('#%02x%02x%02x' % gi.getpixel((x, y))[:3])] if ('#%02x%02x%02x' % gi.getpixel((x, y))[:3]) in pal or pal.append('#%02x%02x%02x' % gi.getpixel((x, y))[:3]) is None else '' for x in range(W)) for y in range(H)],
                          'flags': [[x, tops[x]] for x in fl]})
            print('%s: brána, vlajočky %s' % (gp, gates[-1]['flags']))
        else:
            gates.append(None)
    if snap:
        from pixellab2obj import snap16
        pal = [snap16(c) for c in pal]  # znaky ostanú, len farby sa zaokrúhlia
    js = ["'use strict';",
          '// %s: hradby z PixelLabu, jemná kresba. Vygenerované: tools/pixellab2walls.py – ručne neupravovať.' % name,
          '// lv[úroveň][maska susedov N=1 E=2 S=4 W=8 + 16 × strana] = riadky znakov (znak = index v pal, \'.\' = priehľadné);',
          '// strana 0 = zvislý úsek v strede políčka, 1 = pri ľavom okraji (vľavo od hradu), 2 = pri pravom okraji (vpravo od hradu)',
          '// gate[úroveň] = {rows: brána v ráme hradby, v: tá istá brána zboku na zvislú hradbu (ak je), flags: [[x, y] vrcholy pre vlajočky v px]} alebo null',
          'const %s = %s;' % (name, json.dumps({'chars': ''.join(CHARS[:len(pal)]), 'pal': pal, 'pad': pad, 'thick': thick, 'front': front, 'gate': gates, 'lv': levels}, separators=(',', ':')).replace('],[', '],\n[')), '']
    open(os.path.join(ROOT, out), 'w', encoding='utf8').write('\n'.join(js))
    print('%s: %d úrovní, %d farieb' % (name, len(levels), len(pal)))


if __name__ == '__main__':
    main()
