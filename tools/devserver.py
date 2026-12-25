"""Fortward dev server: obsluhuje priečinok www, cez POST /snap?name=x uloží PNG snímku (na ladenie grafiky)
a cez POST /castles zapíše hrady z editora hradov do www/js/castles.js."""
import base64
import json
import http.server
import os
import sys
import urllib.parse

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'www')
# --lan: sprístupní server aj iným zariadeniam v sieti (mobil na tej istej Wi-Fi)
LAN = '--lan' in sys.argv
ARGS = [a for a in sys.argv[1:] if a != '--lan']
SNAP_DIR = ARGS[1] if len(ARGS) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'snaps')
PORT = int(ARGS[0]) if ARGS else 8420


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        if LAN or u.path not in ('/snap', '/castles'):  # v sieťovom režime nikto zvonka nezapisuje na disk
            self.send_error(404)
            return
        if u.path == '/castles':
            self.save_castles()
            return
        name = urllib.parse.parse_qs(u.query).get('name', ['snap'])[0]
        name = ''.join(c for c in name if c.isalnum() or c in '-_') or 'snap'
        data = self.rfile.read(int(self.headers['Content-Length']))
        png = base64.b64decode(data.split(b',', 1)[-1])
        os.makedirs(SNAP_DIR, exist_ok=True)
        with open(os.path.join(SNAP_DIR, name + '.png'), 'wb') as f:
            f.write(png)
        self.send_response(204)
        self.end_headers()

    def save_castles(self):
        # hrady z editora: {rasa: {misia: [{k, c, r, l?}]}} – overí tvar a zapíše čitateľný js súbor
        try:
            data = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            lines = ["'use strict';",
                     '// Fortward – hrady (tábory) protivníka. Súbor zapisuje editor hradov (www/dev/castle-editor.html).',
                     '// Pre každú rasu a číslo misie v jej krajine (1 – posledná) zoznam stavieb: k = druh stavby rasy (CAMP_PIECES v js/camp.js),',
                     '// alebo paving = dlažba (ozdoba na zemi, aj pod stavbami), c, r = ľavé horné políčko stavby v mriežke bojiska (stĺpec 0–10, riadok od hornej hrany),',
                     '// l = úroveň stavby 2–5 (chýba = úroveň 1), u = jednotka, ktorú liaheň vypúšťa (chýba = všetky druhy budovy).',
                     'const CASTLES = {']
            races = []
            for race in sorted(data):
                rows = []
                for m in sorted(data[race], key=int):
                    items = []
                    for q in data[race][m]:
                        it = {'k': str(q['k']), 'c': int(q['c']), 'r': int(q['r'])}
                        lvl = int(q.get('l', 1))
                        if lvl > 1:
                            it['l'] = min(5, lvl)  # úroveň stavby (1 sa neukladá)
                        if q.get('u'):
                            it['u'] = str(q['u'])  # liaheň: zvolený druh jednotky (chýba = všetky druhy budovy)
                        items.append(it)
                    rows.append('    ' + json.dumps(str(int(m))) + ': ' + json.dumps(items, ensure_ascii=False))
                races.append('  ' + race + ': {\n' + ',\n'.join(rows) + ('\n' if rows else '') + '  }')
            lines.append(',\n'.join(races))
            lines.append('};')
            with open(os.path.join(ROOT, 'js', 'castles.js'), 'w', encoding='utf-8', newline='\n') as f:
                f.write('\n'.join(lines) + '\n')
        except (ValueError, KeyError, TypeError) as e:
            self.send_error(400, str(e))
            return
        self.send_response(204)
        self.end_headers()


if LAN:
    import socket
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1))
        ip = s.getsockname()[0]
    except OSError:
        ip = '?'
    finally:
        s.close()
    print(f'Fortward beží aj v sieti: http://{ip}:{PORT}  (otvor na mobile v tej istej Wi-Fi)', flush=True)
http.server.ThreadingHTTPServer(('0.0.0.0' if LAN else '127.0.0.1', PORT), Handler).serve_forever()
