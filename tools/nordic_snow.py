"""Sneh na stavbách trpaslíkov: doplní do vygenerovaného www/js/<súbor>.js údaje, podľa ktorých hra sneh vymení podľa krajiny.
Sneh = všetky body dvoch farieb: biela (svetlo) a bledá (tieň). Na púšti z nich hra spraví piesok (snowL, snowD = ich znaky),
v ostatných krajinách použije náhradu 'bare' (znak za každý snehový bod, po riadkoch): malé kúsky sa doplnia kúskom tej istej
strechy, skaly či múru z okolia, veľké plochy na dvore zemou úrovne a na vrchu skaly kameňom.
Použitie: python tools/nordic_snow.py <výstup.js> <KONŠTANTA>   (volá ho aj tools/ncastle_fix.py)"""
import json, os, re, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
BIG = 70  # od koľkých bodov je kus snehu plocha (dvor, vrch skaly)


def lum(c): return sum(int(c[i:i + 2], 16) * k for i, k in ((1, .3), (3, .59), (5, .11)))
def rgb(c): return [int(c[i:i + 2], 16) for i in (1, 3, 5)]


def is_snow(c):
    r, g, b = rgb(c)
    return min(r, g, b) >= 185 and max(r, g, b) - min(r, g, b) <= 40 and b >= r   # biela a bledá (nie krémová či zlatá)


def rows_chars(rows): return sorted({c for r in rows for c in r})
def warm(c): r, g, b = rgb(c); return r - b > 70   # zlato, meď, oheň, drevo


def main(path, name):
    p = os.path.join(ROOT, path); s = open(p, encoding='utf8').read()
    m = re.search(r'const %s = (\{.*\});' % name, s, re.S); art = json.loads(m.group(1))
    col = dict(zip(art['chars'], art['pal']))
    snow = [c for c in col if is_snow(col[c])]; L = [c for c in snow if lum(col[c]) >= 235]; D = [c for c in snow if c not in L]
    print('sneh: svetlo', [col[c] for c in L], 'tieň', [col[c] for c in D])
    bare = []
    for lv, rows in enumerate(art['lv']):
        h, w = len(rows), len(rows[0])
        fix = []
        A = {(x, y): rows[y][x] for y in range(h) for x in range(w) if rows[y][x] != '.'}
        # osamelé sivé bodky na okraji snehu a hliny (prechod medzi nimi) patria k snehu
        dot = lambda k: k in A and A[k] not in snow and 135 < lum(col[A[k]]) < 185 and max(rgb(col[A[k]])) - min(rgb(col[A[k]])) < 30
        for k in [k for k in A if dot(k)]:
            nb = [(k[0] + a, k[1] + b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))]
            if not any(dot(n) for n in nb) and any(A.get(n) in snow for n in nb) and all(n in A and (A[n] in snow or 80 < rgb(col[A[n]])[0] - rgb(col[A[n]])[2] + 30) for n in nb): fix.append(k)
        for k in fix: A[k] = next(c for c in rows_chars(rows) if c in D)
        rows = art['lv'][lv] = [''.join(A.get((x, y), '.') for x in range(w)) for y in range(h)]
        S = {k for k, c in A.items() if c in snow}; out = {}; todo = set(S); comps = []
        while todo:
            q = [todo.pop()]; c = list(q)
            while q:
                x, y = q.pop()
                for n in ((x + a, y + b) for a in (-1, 0, 1) for b in (-1, 0, 1)):
                    if n in todo: todo.remove(n); q.append(n); c.append(n)
            comps.append(c)
        solid = lambda k: k in A and k not in S
        gold = lambda c: rgb(c)[0] > 180 and rgb(c)[0] - rgb(c)[2] > 110
        for c in sorted(comps):
            C = set(c); ys = [y for _, y in c]
            ring = {(x + a, y + b) for x, y in c for a in (-1, 0, 1) for b in (-1, 0, 1)} - C
            ring = [k for k in ring if solid(k)]
            tones = sorted((k for k in {A[r] for r in ring} if 45 < lum(col[k]) < 200), key=lambda k: -sum(A[r] == k for r in ring))
            if len(c) > BIG:                                       # plocha: svetlejší a tmavší odtieň s jemnou zrnitosťou
                rock = min(ys) < h * .24 and max(ys) < h * .4
                grey = lambda k: max(rgb(col[k])) - min(rgb(col[k])) < 30
                # farby plochy: skala, od 3. úrovne kamenná dlažba, predtým udupaná hlina
                use = [k for k in {v for v in A.values()} if (grey(k) if rock or lv >= 2 else rgb(col[k])[0] - rgb(col[k])[2] > 50)]
                near = lambda t: min(use, key=lambda k: abs(lum(col[k]) - t))
                a, b, d = (near(104), near(84), near(66)) if rock else (near(116), near(98), near(84)) if lv >= 2 else (near(116), near(104), near(80))
                for x, y in c:
                    n = (x * 7919 + y * 104729 + x * y * 31) % 23
                    out[x, y] = d if n == 0 else (b if n < 3 else a) if A[x, y] in L else b
                continue
            wr = sum(warm(col[A[k]]) for k in ring) / max(1, len(ring))
            best = None                                             # kúsok: posun, pri ktorom okolie najlepšie sedí
            for dy in range(-12, 13):
                for dx in range(-14, 15):
                    if (dx or dy) and all(solid((x + dx, y + dy)) for x, y in c):
                        e = sum(sum(abs(i - j) for i, j in zip(rgb(col[A[k]]), rgb(col[A[k[0] + dx, k[1] + dy]]))) if solid((k[0] + dx, k[1] + dy)) else 300 for k in ring)
                        e += 600 * max(0, sum(warm(col[A[x + dx, y + dy]]) for x, y in c) - len(c) * (.1 + 1.0 * wr if wr > .4 else 0))  # na skale nesmú pribudnúť okná ani drevo
                        e += 60 * sum(lum(col[A[x + dx, y + dy]]) < 40 for x, y in c) + abs(dx) + abs(dy)
                        e += 3000 * sum(gold(col[A[x + dx, y + dy]]) for x, y in c) if sum(gold(col[A[k]]) for k in ring) * 3 < len(ring) else 0
                        if best is None or e < best[0]: best = (e, dx, dy)
            for x, y in c:
                out[x, y] = A[x + best[1], y + best[2]] if best else (tones or list(A.values()))[0]
        bare.append(''.join(out[k] for k in sorted(S, key=lambda k: (k[1], k[0]))))
        print('úroveň %d: %d bodov snehu, %d kúskov' % (lv + 1, len(S), len(comps)))
    art['snowL'], art['snowD'], art['bare'] = ''.join(L), ''.join(D), bare
    js = json.dumps(art, separators=(',', ':')).replace('],[', '],\n[')
    s = s[:m.start(1)] + js + s[m.end(1):]
    if 'snowL' not in s[:m.start(1)]: s = s[:m.start()] + '// snowL, snowD = znaky snehu (svetlo, tieň), bare = náhrada snehových bodov v krajinách bez snehu (tools/nordic_snow.py)\n' + s[m.start():]
    open(p, 'w', encoding='utf8').write(s)
    return art


if __name__ == '__main__': main(*sys.argv[1:3])
