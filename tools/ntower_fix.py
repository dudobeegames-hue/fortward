"""Veže trpaslíkov z PixelLabu -> www/js/nordic-tower-art.js (Kušová, TAT1-5; so snehom podľa krajiny),
nordic-foundry-art.js (Taviaca, TT2-5) a nordic-rune-art.js (Runová, RT3-5).
Použitie: python tools/ntower_fix.py   (vypíše vrchy žrdí Kušovej veže pre zástavky v buildings.js)"""
import json, os, re, subprocess, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
D = 'Grafika/6. Seversky trpaslici/budovy/2. veže/'
run = lambda *a: subprocess.check_call([sys.executable, os.path.join(ROOT, 'tools', a[0])] + list(a[1:]))
run('pixellab2obj.py', '--snap16', 'www/js/nordic-tower-art.js', 'NORDIC_TOWER_ART', *[D + '1_AT/TAT%d.png' % i for i in range(1, 6)])
run('nordic_snow.py', 'www/js/nordic-tower-art.js', 'NORDIC_TOWER_ART')
run('pixellab2obj.py', '--snap16', 'www/js/nordic-foundry-art.js', 'NORDIC_FOUNDRY_ART', *[D + '2_TT/TT%d.png' % i for i in range(2, 6)])
run('pixellab2obj.py', '--snap16', 'www/js/nordic-rune-art.js', 'NORDIC_RUNE_ART', *[D + '3_RT/RT%d.png' % i for i in range(3, 6)])
for n, k in (('tower', 'TOWER'), ('foundry', 'FOUNDRY'), ('rune', 'RUNE')):
    a = json.loads(re.search(r'const \w+ = (\{.*\});', open(os.path.join(ROOT, 'www/js/nordic-%s-art.js' % n), encoding='utf8').read(), re.S).group(1))
    for l, rows in enumerate(a['lv']):
        y = next(y for y, r in enumerate(rows) if r.strip('.')); r = rows[y]
        print(n, l, len(rows[0]), len(rows), 'vrch', [x for x, c in enumerate(r) if c != '.'], y)
    print(a['pal'])
# Veľké delo: veža bez dela (DT5) a na nej otočné delo v 8 smeroch (poradie ako postavy: 0 vpravo, 2 dole, 6 hore)
# delo z PixelLabu (40×40) bolo na plošinu priveľké: zmenší sa na 28×28, aby sadlo medzi múriky
import tempfile
from collections import Counter
from PIL import Image
lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
def shrink(im,n):   # n = nová strana plátna; bod = farba s najväčšou plochou, zlato a obrys majú prednosť
    W=im.width;k=W/n;px=im.load();o=Image.new('RGBA',(n,n));q=o.load()
    for y in range(n):
        for x in range(n):
            c=Counter()
            for yy in range(int(y*k),min(W,int((y+1)*k-1e-9)+1)):
                for xx in range(int(x*k),min(W,int((x+1)*k-1e-9)+1)):
                    a=(min(xx+1,(x+1)*k)-max(xx,x*k))*(min(yy+1,(y+1)*k)-max(yy,y*k));p=px[xx,yy]
                    if p[3]: c[p]+=a*(1.35 if p[0]-p[2]>90 else 1)
                    else: c[None]+=a
            b=c.most_common(1)[0][0]
            if b:q[x,y]=b
    K=(16,16,22,255);e=[]
    for y in range(n):
        for x in range(n):
            if q[x,y][3] and lum(q[x,y])>30 and any(not(0<=x+a<n and 0<=y+b<n and q[x+a,y+b][3]) for a,b in((1,0),(-1,0),(0,1),(0,-1))): e.append((x,y))
    for p in e:q[p]=K
    return o
TMP = tempfile.mkdtemp(); N = 28; fs = []
DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east']
load = lambda d: shrink(Image.open(os.path.join(ROOT, D, '4_DT/delo/%s.png' % d)).convert('RGBA'), N)
for d in DIRS:
    im = load('east').transpose(Image.FLIP_LEFT_RIGHT) if d == 'west' else load(d)  # západ zrkadlovo: v origináli mu na hlavni chýbalo uško
    if d in ('north', 'south'): im.paste(im.crop((0, 0, N // 2, N)).transpose(Image.FLIP_LEFT_RIGHT), (N // 2, 0))  # pri zmenšení ostane hlaveň súmerná
    f = os.path.join(TMP, d + '.png'); im.save(f); fs.append(f)
run('pixellab2obj.py', '--snap16', 'www/js/nordic-gun-tower-art.js', 'NORDIC_GUN_TOWER_ART', D + '4_DT/DT5.png')
run('pixellab2obj.py', '--snap16', 'www/js/nordic-cannon-art.js', 'NORDIC_CANNON_ART', *fs)
