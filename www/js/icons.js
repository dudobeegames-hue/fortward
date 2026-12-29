'use strict';
// Fortward – malé pixelové ikonky pre menu (nastavenia, vlajky jazykov) ako SVG obrázky.
const UI_ICONS = (() => {
  // obrázok w×h bodov; fn(x, y) vráti farbu bodu alebo null (priehľadný)
  function pix(w, h, fn) {
    let r = '';
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w;) {
        const c = fn(x, y);
        let n = 1;
        while (x + n < w && fn(x + n, y) === c) n++;  // susedné body rovnakej farby spojí do jedného obdĺžnika
        if (c) r += '<rect x="' + x + '" y="' + y + '" width="' + n + '" height="1" fill="' + c + '"/>';
        x += n;
      }
    }
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + w * 3 + '" height="' + h * 3 + '" viewBox="0 0 ' + w + ' ' + h + '" shape-rendering="crispEdges">' + r + '</svg>');
  }
  // obrázok z textovej mapy: každé písmeno je farba z palety, bodka je prázdna
  const fromMap = (rows, pal) => pix(rows[0].length, rows.length, (x, y) => pal[rows[y][x]] || null);
  const PAL = { K: '#1c140e', Y: '#f8d048', O: '#b88420', W: '#fff2d0' };

  const music = fromMap([
    '.....KK.....',
    '.....KYK....',
    '.....KYYK...',
    '.....KYKYK..',
    '.....KYK.YK.',
    '.....KYK..K.',
    '.....KYK....',
    '..KKKKYK....',
    '.KYYYYYK....',
    'KYYYYYOK....',
    'KYYYYOK.....',
    '.KKKKK......',
  ], PAL);
  const sound = fromMap([
    '.....K......',
    '....KK......',
    '...KYK...W..',
    'KKKYYK....W.',
    'KYYYYK..W.W.',
    'KYYYYK..W..W',
    'KYYYYK..W..W',
    'KOOOOK..W.W.',
    'KKKOOK....W.',
    '...KOK...W..',
    '....KK......',
    '.....K......',
  ], PAL);

  // zelené plus na prázdnej pozícii (nová hra)
  const plus = fromMap([
    '...KKKKK...',
    '...KLLGK...',
    '...KLGGK...',
    'KKKKLGGKKKK',
    'KLLLLGGGGGK',
    'KLGGGGGGGDK',
    'KGGGGGGGDDK',
    'KKKKGGDKKKK',
    '...KGDDK...',
    '...KDDDK...',
    '...KKKKK...',
  ], { K: '#1c140e', L: '#b8f890', G: '#5ccf3c', D: '#2c8a2c' });

  // ikonky mapy: domček (menu), pohár (trofeje), hviezda
  // domček a sieň: rovnaký kameň (L/S), tmavý obrys a zlaté svetlo ako pohár a kráľ
  const STONE = { K: '#1c140e', L: '#ece4d2', S: '#b8ae9a', D: '#3a2c22', Y: '#f8d048', O: '#b88420', R: '#b04a34', Q: '#7c2e20' };
  const home = fromMap([
    '......KK..KKK.',
    '.....KRRK.KSK.',
    '....KRRRQKKSK.',
    '...KRRRRRQKSK.',
    '..KRRRRRRRQKK.',
    '.KRRRRRRRRRQK.',
    'KKKKKKKKKKKKKK',
    '.KLLLLLLLLLLK.',
    '.KLKKKLLKKKLK.',
    '.KLKYKLLKDKLK.',
    '.KLKKKLLKDKLK.',
    '.KSSSSSSKDKSK.',
    '.KSSSSSSKDKSK.',
    'KKKKKKKKKKKKKK',
  ], STONE);
  const hall = fromMap([
    '......KK......',
    '.....KLLK.....',
    '....KLLLLK....',
    '...KLLYYLLK...',
    '..KLLYYYYLLK..',
    '.KLLLLYYLLLLK.',
    'KKKKKKKKKKKKKK',
    '.KLSKDLSKDLSK.',
    '.KLSKDLSKDLSK.',
    '.KLSKDLSKDLSK.',
    '.KLSKDLSKDLSK.',
    'KKKKKKKKKKKKKK',
    'KLLLLLLLLLLLLK',
    'KKKKKKKKKKKKKK',
  ], STONE);
  const trophy = fromMap([
    '..KKKKKKKKKK..',
    'KKKYYYYYYWYKKK',
    'KYKYYYYYYWYKYK',
    'KYKYYYYYYYYKYK',
    'KYKOYYYYYYOKYK',
    '.KKKOYYYYOKKK.',
    '....KOYYOK....',
    '.....KYYK.....',
    '.....KOOK.....',
    '.....KYYK.....',
    '....KYYYYK....',
    '...KYYYYYYK...',
    '...KOOOOOOK...',
    '...KKKKKKKK...',
  ], { K: '#1c140e', Y: '#f8d048', O: '#b88420', W: '#fff7c8' });
  const STAR_MAP = [
    '.....K.....',
    '....KYK....',
    '....KYK....',
    'KKKKYYYKKKK',
    'KYYYYYYYYYK',
    '.KYYYYYYYK.',
    '..KYYYYYK..',
    '..KYYKYYK..',
    '.KYYK.KYYK.',
    '.KYK...KYK.',
    '.KK.....KK.',
  ];
  const star = fromMap(STAR_MAP, PAL);
  // ---- jemné ikonky horného riadku mapy (1 bod kresby = 1 bod obrazovky): kôpka zlatiek a hviezda ----
  // paint(put) nakreslí výplň, obrys (tmavý lem okolo siluety) sa doplní sám; svetlo zľava zhora
  const GOLDF = ['#5a3a0c', '#8a5c14', '#b88420', '#e0a830', '#f8d048', '#ffec90', '#fffbe0'];
  function fine(w, h, paint) {
    const a = Array.from({ length: h }, () => new Array(w).fill(null));
    paint((x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) a[y][x] = c; });
    const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && a[y][x];
    return pix(w, h, (x, y) => a[y][x] || (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1) ? PAL.K : null));
  }
  const goldAt = v => GOLDF[Math.max(0, Math.min(6, Math.round(v)))];
  const coinsFine = fine(26, 24, put => {
    // ležiaca minca: vrchná plocha (elipsa so svetlým lemom) a ryhovaný bok s tmavou spodnou hranou, ktorá ju oddelí od mince pod ňou
    const flat = (cx, cy, rx, ry, t) => {
      for (let y = Math.floor(cy - ry); y <= cy + ry + t; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) {
          const r = Math.hypot(dx, dy);
          put(x, y, goldAt(r > 0.78 ? 5.4 - dx * 0.8 : r > 0.5 ? 2.8 : 4.2 - dx * 0.8 - dy * 0.5));
        } else if (Math.abs(dx) <= 1) {
          const edge = cy + ry * Math.sqrt(1 - dx * dx);
          if (y + 0.5 > cy && y + 0.5 <= edge + t) put(x, y, y + 1.5 > edge + t ? PAL.K : goldAt((x % 2 ? 1.7 : 2.9) - dx * 1.2));
        }
      }
    };
    flat(8.5, 17.5, 7.5, 2.4, 3.2); flat(7.5, 13.3, 7.5, 2.4, 3.2); flat(9, 9.1, 7.5, 2.4, 3.2);
    // stojaca minca opretá vpravo vpredu: tmavý obrys (oddelí ju od kôpky), lem s drážkou, plocha a vyrazený kosoštvorec
    const cx = 18.5, cy = 15, R = 6.5;
    for (let y = 0; y < 24; y++) for (let x = 0; x < 26; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, r = Math.hypot(dx, dy);
      if (r > R + 0.75) continue;
      const lit = (-dx - dy) / (R * 1.41); // −1 (tieň vpravo dole) … 1 (svetlo vľavo hore)
      put(x, y, r > R ? PAL.K : r > R - 1.3 ? goldAt(3.6 + lit * 2.4) : r > R - 2.3 ? goldAt(1.8 + lit * 0.8) : goldAt(3.9 + lit * 1.5));
    }
    for (const [dx, dy] of [[0, -2], [-1, -1], [0, -1], [1, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]])
      put(18 + dx, 15 + dy, GOLDF[dx + dy > 0 ? 6 : dx + dy < 0 ? 2 : 3]); // kosoštvorec: tmavá horná a svetlá spodná hrana (vyrazený do mince)
  });
  // banka pre výskum: guľatá sklenená banka so zátkou a modrou tekutinou (ako ikona výskumu) (veľká do truhlice, malá na tlačidlá a počítadlá)
  const flaskArt = (w, h, R) => fine(w, h, put => {
    const cx = w / 2, cy = h - 1 - R, nk = Math.max(1.5, R * 0.36), top = Math.round(h * 0.2), LQ = ['#1c3c88', '#2c64c8', '#4890f0', '#8cc4ff', '#e0f2ff'];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, r = Math.hypot(dx, dy), neck = Math.abs(dx) <= nk && y >= top && dy < 0;
      if (y < top) { if (Math.abs(dx) <= nk) put(x, y, dx < 0 ? '#d09858' : '#8a5a2c'); continue; } // zátka
      if (y <= top + (h > 20 ? 1 : 0) && Math.abs(dx) <= nk + 1) { put(x, y, dx < 0 ? '#ffffff' : '#a8c0d8'); continue; } // hrdlo
      if (r > R && !neck) continue;
      const lit = (-dx - dy) / (R * 1.41), rim = r > R - 1.1 && !(neck && dy < -R * 0.7) || neck && dy < -R * 0.7 && Math.abs(dx) > nk - 1;
      if (dy < -R * 0.25) put(x, y, rim ? (dx < 0 ? '#e8f4ff' : '#8ca8c4') : '#5a7894'); // sklo nad hladinou
      else if (dy < -R * 0.25 + 1) put(x, y, LQ[4]);
      else put(x, y, LQ[Math.max(0, Math.min(3, Math.round((rim ? 0.8 : 1.6) + lit * 1.5)))]);
    }
    const q = Math.max(1, Math.round(R / 5)); // odlesk na skle a bublinky
    for (let k = 0; k < q + 1; k++) put(Math.floor(cx - R * 0.5) - (k > 1 ? 1 : 0), Math.floor(cy - R * 0.05) + k, '#ffffff');
    if (R > 6) for (const [x, y] of [[0.3, 0.1], [0.05, 0.45], [0.4, 0.5]]) put(Math.floor(cx + x * R), Math.floor(cy + y * R), LQ[4]);
  });
  // gem: vybrúsený fialový kameň – vrchná plocha, bočné plôšky koruny a tri plôšky zbiehajúce sa do hrotu
  const gemPut = (put, w, h, ox = 0, oy = 0) => {
    const G = ['#4c1a94', '#7a2ad0', '#a650f2', '#d29cff', '#f6e8ff'], cr = Math.round(h * 0.36), cx = w / 2, R = w / 2 - 1;
    for (let y = 1; y < h - 1; y++) {
      const up = y < cr, k = up ? (y - 0.5) / (cr - 1) : (y - cr + 0.5) / (h - 1 - cr), half = R * (up ? 0.62 + 0.38 * k : 1 - k);
      for (let x = 1; x < w - 1; x++) {
        const dx = x + 0.5 - cx; if (Math.abs(dx) > Math.max(half, 0.6)) continue;
        const u = dx / Math.max(half, 0.6), tb = up ? 0.62 - 0.3 * k : 0; // stredná plocha koruny sa nadol zužuje
        put(ox + x, oy + y, y === cr ? G[u < 0.3 ? 4 : 3] : up ? (y === 1 ? G[4] : Math.abs(dx) < R * tb ? G[u < 0 ? 4 : 3] : G[dx < 0 ? 3 : 1]) : u < -0.42 ? G[2] : u < 0.36 ? G[u < -0.05 ? 3 : 2] : G[u < 0.75 ? 1 : 0]);
      }
    }
  };
  const gemArt = (w, h) => fine(w, h, put => gemPut(put, w, h));
  // balíky gemov do Nákupov: kôpka z viacerých kameňov, každý má tmavý obrys, ktorý ho oddelí od kameňov za ním
  const gemPile = (w, h, list) => fine(w, h, put => {
    for (const [x, y, gw, gh] of list) {
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) gemPut((px, py) => put(px, py, PAL.K), gw, gh, x + dx, y + dy);
      gemPut(put, gw, gh, x, y);
    }
  });
  const gemPacks = [
    gemPile(64, 46, [[13, 20, 20, 19], [32, 21, 18, 17], [20, 26, 22, 20]]),
    gemPile(64, 46, [[23, 4, 20, 19], [11, 13, 20, 19], [34, 13, 20, 19], [22, 14, 22, 21], [5, 25, 20, 19], [40, 26, 19, 18], [15, 26, 20, 19], [29, 25, 22, 20]]),
    gemPile(64, 46, [[22, 0, 20, 19], [11, 6, 20, 19], [34, 6, 20, 19], [22, 8, 22, 21], [3, 15, 20, 19], [42, 15, 20, 19], [13, 16, 21, 20], [31, 16, 21, 20], [0, 26, 19, 18], [46, 26, 18, 18], [8, 27, 20, 19], [36, 27, 20, 19], [20, 23, 24, 23]]),
  ];
  const gem = gemArt(24, 22), gemS = gemArt(16, 16), gemL = gemArt(34, 32);
  const flask = flaskArt(26, 32, 11), flaskS = flaskArt(14, 18, 5.6);
  const STARF = ['#22408c', '#3c64c8', '#5c8ce0', '#88b4ff', '#b4d2ff', '#dcecff', '#ffffff']; // bledomodrá hviezda
  const starAt = v => STARF[Math.max(0, Math.min(6, Math.round(v)))];
  const starFine = fine(24, 24, put => {
    // päťcípa hviezda z desiatich plôšok: každý cíp má svetlú a tmavú polovicu podľa natočenia k svetlu
    const cx = 12, cy = 12.6, Ro = 11, Ri = 4.9, V = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? Ri : Ro; V.push([Math.cos(a) * r, Math.sin(a) * r, a]); }
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
      const px = x + 0.5 - cx, py = y + 0.5 - cy;
      for (let i = 0; i < 10; i++) {
        const A = V[i], B = V[(i + 1) % 10];
        const c1 = A[0] * py - A[1] * px, c2 = (B[0] - A[0]) * (py - A[1]) - (B[1] - A[1]) * (px - A[0]), c3 = -(B[0] * py - B[1] * px);
        if (c1 < 0 || c2 < 0 || c3 < 0) continue;
        const tip = i % 2 ? B : A, side = i % 2 ? -1 : 1; // plôška leží po jednej strane hrebeňa stred → cíp
        const n = tip[2] + side * Math.PI / 2, lit = Math.cos(n + Math.PI * 0.75); // svetlo zľava zhora
        const ridge = Math.abs(tip[0] * py - tip[1] * px) / Ro; // vzdialenosť od hrebeňa
        put(x, y, starAt(3.4 + lit * 1.9 + (lit > 0 && ridge < 0.7 ? 0.9 : 0) - (Math.hypot(px, py) < 2 ? -0.6 : 0)));
        break;
      }
    }
  });
  // hviezdy podľa úrovne misie: medená, strieborná, zlatá (Kráľovská sieň)
  const tierStars = ['#e0905a', '#c8ccd8', '#f8d048'].map(c => fromMap(STAR_MAP, { K: PAL.K, Y: c }));

  // prekrížené meče (karta Boj): čepeľ 2 body široká, zlatá záštita, hnedá rukoväť, zlatá hlavica
  const swords = (() => {
    const N = 14, g = [...Array(N)].map(() => Array(N).fill(null));
    const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < N && y < N) g[y][x] = c; };
    for (const dir of [1, -1]) {
      for (let t = 1; t <= 11; t++) {
        const x = dir === 1 ? t : N - 1 - t, y = t;
        if (t <= 7) { put(x, y, '#f0f4fc'); put(x + dir, y, '#9aa4b8'); }
        else if (t === 8) for (let k = -2; k <= 2; k++) put(x + k, y - k * dir, '#f8d048');
        else if (t <= 10) put(x, y, '#8a5a2a');
        else put(x, y, '#f8d048');
      }
    }
    const out = g.map(r => r.slice());
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (g[y][x]) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy] && g[y + dy][x + dx])) out[y][x] = '#1c140e';
    }
    return pix(N, N, (x, y) => out[y][x]);
  })();

  // štít s krížom (prepínač armády: obrana)
  const shieldDefend = fromMap([
    '.KKKKKKKKKKKK.',
    'KYYYYYYYYYYYYK',
    'KYLLLLWLBBBBYK',
    'KYLBBBWBBBBDYK',
    'KYLBBBWBBBBDYK',
    'KYWWWWWWWWWWYK',
    'KYLBBBWBBBBDYK',
    'KYLBBBWBBBDDYK',
    '.KYBBBWBBBDYK.',
    '.KYBBBWBBDDYK.',
    '..KYBBWBDDYK..',
    '...KYBWDDYK...',
    '....KYYYYK....',
    '.....KKKK.....',
  ], { K: '#1c140e', Y: '#f8d048', L: '#88b4ff', B: '#3c64c8', D: '#22337a', W: '#fff2d0' });

  // truhlica s pokladom (karta Nákupy)
  const chest = fromMap([
    '..KKKKKKKKKK..',
    '.KBBBBKKBBBBK.',
    'KBBBBKYYKBBBBK',
    'KbbbbKYYKbbbbK',
    'KKKKKKKKKKKKKK',
    'KYYYYYYYYYYYYK',
    'KBBBBKYYKBBBBK',
    'KBBBKYWYYKBBBK',
    'KBBBKYKKYKBBBK',
    'KBBBBKYYKBBBBK',
    'KbbbbbKKbbbbbK',
    'KYYYYYYYYYYYYK',
    'KbbbbbbbbbbbbK',
    'KKKKKKKKKKKKKK',
  ], { K: '#1c140e', B: '#9a6430', b: '#6a4220', Y: '#f8d048', W: '#fff7c8' });

  // obrázok z bodov s automatickým tmavým obrysom okolo
  function outlined(N, M, paint) {
    const g = [...Array(M)].map(() => Array(N).fill(null));
    paint((x, y, c) => { if (x >= 0 && y >= 0 && x < N && y < M) g[y][x] = c; });
    const out = g.map(r => r.slice());
    for (let y = 0; y < M; y++) for (let x = 0; x < N; x++) {
      if (g[y][x]) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy] && g[y + dy][x + dx])) out[y][x] = '#1c140e';
    }
    return pix(N, M, (x, y) => out[y][x]);
  }
  // kúzla: šípová salva (3 šípy vedľa seba), ohnivá guľa, mráz (vločka), blesk
  const spellVolley = outlined(19, 19, put => {
    for (const d of [-3, 0, 3]) { // tri rovnobežné šípy letiace na severovýchod
      const xs = 5 + d, ys = 12 + d, xe = 11 + d, ye = 6 + d;
      for (let t = 1; t <= 6; t++) put(xs + t, ys - t, '#c8a272');
      put(xs, ys, '#e84838');
      for (const [x, y] of [[xs - 1, ys], [xs, ys + 1], [xs + 1, ys]]) put(x, y, '#e84838'); // pierka
      for (const [x, y] of [[xe, ye - 1], [xe + 1, ye], [xe + 1, ye - 1], [xe + 1, ye - 2], [xe + 2, ye - 1]]) put(x, y, '#b8c0d0'); // hrot
      put(xe + 2, ye - 2, '#ffffff');
    }
  });
  const spellFire = outlined(14, 14, put => {
    for (let k = 0; k < 6; k++) { put(9 + k * 0.7 | 0, 5 - k * 0.8 | 0, k < 3 ? '#f89838' : '#d83818'); put(10 + k * 0.7 | 0, 6 - k * 0.8 | 0, '#d83818'); }
    for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) {
      const d = Math.hypot(x - 6, y - 8);
      if (d < 4.6) put(x, y, d < 1.8 ? '#fff7c8' : d < 3.2 ? '#f8d048' : '#f89838');
    }
  });
  const spellFrost = outlined(13, 13, put => {
    const c = 6;
    for (let k = -5; k <= 5; k++) { put(c + k, c, '#e8f4ff'); put(c, c + k, '#e8f4ff'); }
    for (let k = -4; k <= 4; k++) { put(c + k, c + k, '#88c8ff'); put(c + k, c - k, '#88c8ff'); }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { // malé vetvičky na koncoch ramien
      const ex = c + dx * 4, ey = c + dy * 4;
      put(ex + dy, ey + dx, '#e8f4ff'); put(ex - dy, ey - dx, '#e8f4ff');
    }
    put(c, c, '#ffffff');
  });
  // schopnosti paladina (roh, štít, uzdravenie) a čarodejky (ohnivá stena, teleport)
  // pokrik: dva skrížené meče (sila) a pod nimi fialová dvojitá šípka nahor (posilnenie, farba aury pokriku)
  const spellHorn = outlined(15, 15, put => {
    for (const m of [false, true]) {
      const X = x => m ? 14 - x : x;
      for (let t = 0; t <= 8; t++) { put(X(4 + t), 9 - t, '#e8ecf4'); put(X(5 + t), 9 - t, m ? '#e8ecf4' : '#a8b0c0'); } // čepeľ s leskom
      put(X(13), 0, '#ffffff');
      put(X(2), 8, '#f8d048'); put(X(3), 9, '#b88420'); put(X(4), 10, '#f8d048'); // záštita naprieč
      put(X(2), 10, '#8a5a2a'); put(X(1), 11, '#8a5a2a'); put(X(0), 12, '#f8d048'); // rukoväť a hlavica
    }
    for (const [ay, col] of [[9, '#f4dcff'], [12, '#c878ff']]) { // dve šípky nahor
      put(7, ay, col); put(6, ay + 1, col); put(8, ay + 1, col); put(5, ay + 2, col); put(9, ay + 2, col);
    }
  });
  const spellShield = outlined(13, 15, put => {
    for (let y = 1; y <= 13; y++) {
      const half = y < 8 ? 5 : Math.max(0, 5 - Math.ceil((y - 7) * 0.9));
      for (let x = 6 - half; x <= 6 + half; x++) put(x, y, x === 6 - half || x === 6 + half || y === 1 ? '#f8d048' : x < 6 ? '#e8ecf4' : '#a8b0c0');
    }
    for (let y = 3; y <= 10; y++) put(6, y, '#f8d048'); // zlatý kríž
    for (let x = 3; x <= 9; x++) put(x, 5, '#f8d048');
    put(4, 3, '#ffffff');
  });
  const spellHeal = outlined(13, 13, put => {
    for (let y = 1; y <= 11; y++) for (let x = 4; x <= 8; x++) put(x, y, x === 4 || y === 1 ? '#c8f8a0' : '#5ccf3c');
    for (let y = 4; y <= 8; y++) for (let x = 1; x <= 11; x++) put(x, y, y === 4 ? '#c8f8a0' : (x < 4 || x > 8) && y === 8 ? '#2c8a2c' : '#5ccf3c');
    for (let y = 9; y <= 11; y++) put(8, y, '#2c8a2c');
    put(5, 2, '#ffffff'); put(2, 5, '#ffffff');
  });
  const spellFirewall = outlined(17, 13, put => {
    for (let x = 1; x <= 15; x++) put(x, 11, '#8a3a18'); // horiaca zem
    for (const [cx, h] of [[3, 7], [8, 9], [13, 7]]) { // tri plamene vedľa seba
      for (let y = 0; y < h; y++) {
        const w = Math.max(0, Math.round((y / h) * 2.6));
        for (let x = cx - w; x <= cx + w; x++) put(x, 10 - y, y < h * 0.35 ? '#d83818' : y < h * 0.7 ? '#f89838' : '#f8d048');
      }
      put(cx, 10 - h, '#fff7c8');
    }
    for (const cx of [3, 8, 13]) { put(cx, 9, '#fff7c8'); put(cx, 8, '#f8d048'); }
  });
  // schopnosti náčelníka orkov: zúrivosť (zaťatá zelená päsť v červenom plameni), rev (otvorená papuľa s klmi a vlnami),
  // vrhnutá sekera (sekera v letu s oblúkom pohybu)
  const spellRage = outlined(15, 15, put => {
    for (let y = 2; y <= 14; y++) for (let x = 1; x <= 13; x++) { // plameň za päsťou
      const w = Math.round((y - 2) * 0.55) + 1, cx = 7 + Math.round(Math.sin(y * 1.3) * 1.2);
      if (Math.abs(x - cx) <= w) put(x, y, Math.abs(x - cx) > w - 2 ? '#8c2018' : y < 7 ? '#f89838' : '#e84838');
    }
    for (let y = 6; y <= 12; y++) for (let x = 4; x <= 10; x++) put(x, y, x === 4 || y === 6 ? '#9cd45a' : x === 10 || y === 12 ? '#305c22' : '#62a03a'); // päsť
    for (const x of [6, 8]) for (let y = 7; y <= 9; y++) put(x, y, '#305c22'); // prsty
    put(3, 9, '#62a03a'); put(3, 10, '#62a03a'); // palec
  });
  const spellRoar = outlined(17, 15, put => {
    for (let y = 2; y <= 12; y++) for (let x = 2; x <= 10; x++) if (Math.hypot(x - 6, (y - 7) * 0.9) <= 5) put(x, y, x < 6 ? '#7cb848' : '#3e7a2a'); // hlava
    for (let y = 7; y <= 11; y++) for (let x = 4; x <= 8; x++) put(x, y, '#3a0c0a'); // otvorená papuľa
    put(4, 7, '#eee6cc'); put(8, 7, '#eee6cc'); put(4, 11, '#eee6cc'); put(8, 11, '#eee6cc'); put(4, 10, '#eee6cc'); put(8, 10, '#eee6cc'); // kly
    put(4, 4, '#e84838'); put(8, 4, '#e84838'); // oči
    for (const [r, col] of [[3, '#fff070'], [5, '#f8d048']]) for (let a = -2; a <= 2; a++) put(11 + r - Math.abs(a) * (r > 3 ? 1 : 0), 7 + a, col); // zvukové vlny
  });
  const spellAxe = outlined(15, 15, put => {
    for (let i = 1; i <= 11; i++) put(i + 1, 13 - i, i % 4 === 0 ? '#6e4422' : '#a86c38'); // porisko
    for (let y = 1; y <= 7; y++) for (let x = 7; x <= 13; x++) if ((x - 7) + (y - 1) >= 3 && (x - 7) + (y - 1) <= 10 && x - y >= 2) put(x, y, x === 13 || y === 1 ? '#ffffff' : '#a0a0aa'); // čepeľ
    for (const [x, y] of [[2, 6], [3, 4], [5, 2]]) put(x, y, '#c8d0e0'); // oblúk letu
  });
  // schopnosti šamana: totem duchov (vyrezávaný kôl so zelenými očami), jedový mrak (zelený oblak s lebkou), zakliatie (netopier)
  const spellTotem = outlined(11, 17, put => {
    for (let y = 3; y <= 16; y++) for (let x = 3; x <= 7; x++) put(x, y, x === 3 ? '#a86c38' : x === 7 ? '#3e2614' : y % 5 === 2 ? '#3e2614' : '#6e4422');
    for (const fy of [5, 10]) { put(4, fy, '#c8ff7a'); put(6, fy, '#c8ff7a'); put(5, fy + 2, '#1c140e'); }
    for (let x = 1; x <= 9; x++) put(x, 8, x === 1 || x === 9 ? '#e84838' : '#8a5a2e'); // rameno s pierkami
    for (let x = 3; x <= 7; x++) put(x, 2, '#eee6cc'); put(3, 1, '#eee6cc'); put(7, 1, '#eee6cc'); put(2, 0, '#eee6cc'); put(8, 0, '#eee6cc'); // lebka s rohmi
  });
  const spellPoison = outlined(17, 13, put => {
    for (let y = 1; y <= 11; y++) for (let x = 1; x <= 15; x++) {
      const d = Math.min(Math.hypot(x - 5, y - 7) / 4.2, Math.hypot(x - 10, y - 5) / 5, Math.hypot(x - 12, y - 8) / 3.6);
      if (d <= 1) put(x, y, d > 0.8 ? '#24581a' : y < 5 ? '#9cf060' : '#4ca02a');
    }
    for (let y = 4; y <= 7; y++) for (let x = 8; x <= 11; x++) put(x, y, '#eee6cc'); // lebka v mraku
    put(8, 5, '#1c140e'); put(10, 5, '#1c140e'); put(9, 7, '#1c140e'); put(11, 7, '#1c140e');
  });
  const spellHex = outlined(17, 13, put => {
    for (let x = 0; x <= 16; x++) { // rozprestreté blanité krídla so zúbkovaným spodným okrajom
      const d = Math.abs(x - 8), top = d < 2 ? 4 : 2 + Math.round(d * 0.35), bot = d < 2 ? 9 : 9 - Math.round(d * 0.45) - (d % 3 === 0 ? 1 : 0);
      for (let y = top; y <= bot; y++) put(x, y, d < 2 ? '#64349c' : y === top ? '#a868e8' : '#4a3460');
    }
    for (const ex of [7, 9]) { put(ex, 2, '#64349c'); put(ex, 3, '#64349c'); } // uši
    put(7, 5, '#e84838'); put(9, 5, '#e84838'); put(8, 7, '#eee6cc'); // červené oči a zúbky
    put(13, 0, '#9cf060'); put(15, 2, '#d8ffa0'); put(2, 0, '#9cf060'); put(4, 11, '#9cf060'); // zelené iskry zakliatia
  });
  // schopnosti hrobového kráľa (jemná mriežka 28 × 28): kliatba hrobu (tyrkysová runa v kruhu na kamennej doske),
  // hrobová stráž (lebka s tyrkysovými očami vyliezajúca z hlinenej mohyly), kráľovský des (meč zapichnutý v zemi, okolo vlny strachu)
  const spellCurse = fine(28, 28, put => {
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) {
      const dx = x + 0.5 - 14, dy = (y + 0.5 - 15) / 0.72, r = Math.hypot(dx, dy);
      if (r > 12.5) continue;
      const lit = (-dx - dy) / 12; // svetlo zľava zhora
      put(x, y, r > 11.4 ? '#24201e' : lit > 0.45 ? '#6a645c' : lit > -0.3 ? '#4a4640' : '#36322e'); // kamenná doska
    }
    for (let k = 0; k < 120; k++) { const t = k / 120 * Math.PI * 2; put(Math.floor(14 + Math.cos(t) * 9.6), Math.floor(15 + Math.sin(t) * 9.6 * 0.72), '#a860e8'); } // svietiaci kruh
    for (let k = 0; k < 8; k++) { const t = k / 8 * Math.PI * 2; put(Math.floor(14 + Math.cos(t) * 9.6), Math.floor(15 + Math.sin(t) * 9.6 * 0.72), '#dcb8ff'); } // runové body
    for (let y = 9; y <= 21; y++) put(13, y, '#dcb8ff'), put(14, y, y < 15 ? '#dcb8ff' : '#a860e8'); // runa: stĺp
    for (let i = 0; i <= 4; i++) { put(15 + i, 10 + i, '#a860e8'); put(12 - i, 10 + i, '#dcb8ff'); } // šikmé ramená hore
    for (let i = 0; i <= 3; i++) { put(15 + i, 17 + i, '#5a2a8a'); put(12 - i, 17 + i, '#a860e8'); } // a dole
    put(13, 8, '#ffffff'); put(4, 3, '#dcb8ff'); put(22, 2, '#a860e8'); put(24, 5, '#dcb8ff'); // iskry
  });
  const spellGuard = fine(28, 28, put => {
    for (let y = 19; y < 28; y++) for (let x = 1; x < 27; x++) { // hlinená mohyla
      const dx = (x + 0.5 - 14) / 12.5, dy = (y + 0.5 - 27) / 8; if (dx * dx + dy * dy > 1) continue;
      put(x, y, y < 21 && x < 14 ? '#6a4a30' : (x + y) % 5 === 0 ? '#1a1614' : x < 12 ? '#4a3220' : '#36241a');
    }
    for (let y = 3; y < 22; y++) for (let x = 6; x < 22; x++) { // lebka
      const dx = (x + 0.5 - 14) / 7.5, dy = (y + 0.5 - 11) / 8; if (dx * dx + dy * dy > 1 || y > 20) continue;
      const lit = -dx * 0.7 - dy * 0.7;
      put(x, y, lit > 0.35 ? '#d8ccb0' : lit > -0.35 ? '#a8a08c' : '#6a645c');
    }
    for (let y = 16; y < 22; y++) for (let x = 10; x < 18; x++) put(x, y, x === 10 || y === 21 ? '#6a645c' : '#a8a08c'); // čeľusť
    for (const x of [11, 13, 15]) put(x, 19, '#24201e'), put(x, 20, '#24201e'); // zuby
    for (const ex of [9, 15]) for (let y = 10; y <= 13; y++) for (let x = ex; x <= ex + 3; x++) put(x, y, '#0e0e14'); // očnice
    for (const ex of [10, 16]) { put(ex, 11, '#aaffff'); put(ex + 1, 11, '#35ddda'); put(ex, 12, '#35ddda'); put(ex + 1, 12, '#1e8a88'); } // tyrkysové oči
    put(13, 15, '#24201e'); put(14, 15, '#24201e'); put(13, 16, '#36322e'); // nos
    put(9, 6, '#eee6cc'); put(10, 5, '#eee6cc'); // lesk
    for (const [x, y] of [[3, 17], [4, 16], [24, 16], [23, 15], [2, 21]]) put(x, y, '#35ddda'); // iskry zo zeme
  });
  const spellDread = fine(28, 28, put => {
    for (const [r, col] of [[12.5, '#1e8a88'], [10, '#35ddda'], [7.5, '#aaffff']]) for (let k = 0; k < 90; k++) { // vlny strachu po zemi
      const t = Math.PI + k / 90 * Math.PI; put(Math.floor(14 + Math.cos(t) * r), Math.floor(23 + Math.sin(t) * r * 0.42), col);
    }
    for (let x = 4; x < 24; x++) put(x, 24, x < 14 ? '#6a4a30' : '#4a3220'), put(x, 25, '#36241a'); // zem
    for (let y = 8; y <= 24; y++) { put(13, y, '#d8ccb0'); put(14, y, '#8a8478'); put(15, y, '#6a645c'); } // čepeľ (svetlo zľava)
    put(14, 23, '#6a645c'); for (let y = 10; y <= 22; y += 4) put(15, y, '#36322e'); // zárezy
    for (let x = 9; x <= 19; x++) put(x, 7, x < 14 ? '#d8a050' : '#a87a3a'), put(x, 8, '#6a4a20'); // bronzová záštita
    for (let y = 2; y <= 6; y++) { put(13, y, '#4a4e60'); put(14, y, '#3a3e4a'); } // rukoväť
    for (let y = 0; y <= 1; y++) for (let x = 12; x <= 15; x++) put(x, y, x < 14 ? '#d8a050' : '#a87a3a'); // hlavica
    for (const [x, y] of [[9, 25], [18, 25], [11, 26], [17, 26]]) put(x, y, '#8a6440'); // hlina spod čepele
  });
  // schopnosti vodcu karavány (jemná mriežka 28 × 28): piesočná búrka (víchor piesku nad dunou), požehnanie slnka
  // (zlatý slnečný kotúč s lúčmi, z neho padá svetlo), hnev slnka (tri zlaté lúče z neba udierajú do zeme)
  const spellSand = fine(28, 28, put => {
    for (let y = 20; y < 28; y++) for (let x = 0; x < 28; x++) { const top = 22 + Math.round(Math.sin(x * 0.35) * 2); if (y >= top) put(x, y, y === top ? '#f0dca8' : (x + y) % 6 === 0 ? '#a87a3a' : '#d8b878'); } // duna
    for (let k = 0; k < 260; k++) { // špirála víchra: od stredu von, svetlejšia navrchu
      const t = k / 260, ang = t * Math.PI * 5.2, r = 1.5 + t * 11, x = 14 + Math.cos(ang) * r, y = 12 + Math.sin(ang) * r * 0.62;
      if (x < 0 || x >= 28 || y < 0 || y >= 28) continue;
      put(Math.floor(x), Math.floor(y), t < 0.3 ? '#fff0c8' : Math.sin(ang) < 0 ? '#f0dca8' : t > 0.8 ? '#a87a3a' : '#d8b878');
    }
    for (const [x, y] of [[3, 4], [24, 3], [26, 9], [1, 13], [22, 18], [6, 19]]) put(x, y, '#f0dca8'); // zrnká
  });
  const spellBless = fine(28, 28, put => {
    for (let k = 0; k < 16; k++) { // lúče okolo kotúča
      const ang = k / 16 * Math.PI * 2, L = k % 2 ? 11 : 13;
      for (let r = 7; r <= L; r += 0.5) put(Math.floor(14 + Math.cos(ang) * r), Math.floor(11 + Math.sin(ang) * r), r > L - 2 ? '#d8a830' : '#f0c848');
    }
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const r = Math.hypot(x + 0.5 - 14, y + 0.5 - 11); if (r < 6.5) put(x, y, r > 5.6 ? '#6b4a12' : r < 2.5 ? '#ffffff' : (x - y) > 3 ? '#d8a830' : r < 4.2 ? '#fff2b0' : '#f0c848'); } // kotúč s obrysom
    for (let y = 19; y < 27; y++) for (const [x, c] of [[9, '#fff2b0'], [14, '#ffffff'], [19, '#fff2b0']]) if ((y + x) % 3) put(x, y, c); // padajúce svetlo
    for (const [x, y] of [[6, 24], [22, 23], [12, 26], [17, 25]]) put(x, y, '#f0c848'); // iskry
  });
  const spellWrath = fine(28, 28, put => {
    for (let x = 2; x < 26; x++) put(x, 25, x % 4 ? '#a87a3a' : '#6b4a12'), put(x, 26, '#6b4a12'); // zem
    for (const [cx, w, top] of [[6, 1, 3], [14, 2, 0], [22, 1, 5]]) {
      for (let y = top; y <= 24; y++) for (let x = cx - w - 1; x <= cx + w + 1; x++) put(x, y, Math.abs(x - cx) > w ? '#d8a830' : Math.abs(x - cx) === w && w > 0 ? '#f0c848' : y > 16 ? '#ffffff' : '#fff2b0'); // stĺp: zlatý okraj, svetlé jadro
      for (let k = 0; k < 12; k++) { const a = Math.PI + k / 11 * Math.PI; put(Math.floor(cx + Math.cos(a) * (w + 4)), Math.floor(24 + Math.sin(a) * 2), '#fff2b0'); } // záblesk dopadu
    }
    for (const [x, y] of [[10, 21], [18, 20], [3, 22], [25, 21], [11, 6], [19, 9]]) put(x, y, '#fff8ec'); // iskry
  });
  // schopnosti púštneho golema (jemná mriežka 28 × 28): dupot (kamenná päsť udrie o zem, praskliny a dve vlny),
  // kamenné telo (pieskovcový kváder s vytesanými škárami a svetlou hranou), pohltenie pieskom (piesočný vír s tmavou dierou)
  const spellStomp = fine(28, 28, put => {
    for (const [R, col] of [[13, '#e8dcc4'], [9, '#d8bc8c']]) for (let k = 0; k < 120; k++) { const a = k / 120 * Math.PI * 2, x = 14 + Math.cos(a) * R, y = 22 + Math.sin(a) * R * 0.38; if (y > 18) put(Math.floor(x), Math.floor(y), col); } // vlny po zemi (predná polovica)
    for (const [dx, L] of [[-1, 8], [1, 7], [0.25, 5]]) for (let r = 0; r < L; r += 0.5) put(Math.floor(14 + dx * r + Math.sin(r) * 0.6), Math.floor(23 + Math.abs(dx) * r * 0.3), '#3a2a1c'); // praskliny
    for (let y = 6; y < 21; y++) for (let x = 7; x < 21; x++) { // kamenná päsť kĺbmi nadol: zápästie hore, štyri prsty dole, palec cez prsty
      if (y < 10 && (x < 10 || x > 17)) continue; // zápästie je užšie
      const edge = y === 6 || y === 20 || (y < 10 ? x === 10 || x === 17 : x === 7 || x === 20) || (y === 10 && (x < 10 || x > 17));
      const finger = y >= 14 && (x === 10 || x === 14 || x === 17), thumb = (y === 11 || y === 13) && x < 15 || (x === 15 && y > 11 && y < 13);
      put(x, y, edge ? '#3a2a1c' : finger || thumb ? '#6b4a12' : y < 10 ? (x < 12 ? '#d8bc8c' : '#a8885a') : y === 12 && x < 15 ? '#e8dcc4' : x < 10 || y < 13 && x < 12 ? '#d8bc8c' : x > 18 ? '#a8885a' : '#c8a878');
    }
    for (const x of [5, 23]) for (let y = 3; y < 10; y++) if (y % 3) put(x, y, '#fff2b0'); // čiary švihu nadol
    for (let y = 0; y < 5; y++) if (y % 2 === 0) put(14, y, '#fff2b0');
    for (const [x, y] of [[5, 16], [22, 15], [4, 12], [24, 11], [7, 9], [21, 8]]) put(x, y, '#d8bc8c'); // odletujúci piesok
  });
  const spellStone = fine(28, 28, put => {
    for (let y = 2; y < 26; y++) for (let x = 4; x < 24; x++) {
      const cx = Math.abs(x + 0.5 - 14), cy = y + 0.5;
      if (cx > 10 - Math.max(0, cy - 18) * 0.9) continue; // spodok sa zužuje ako pancier
      const out = cx > 9 - Math.max(0, cy - 18) * 0.9 || y === 2, seam = y === 9 || y === 16 || (x === 14 && y > 2 && y < 9) || ((x === 9 || x === 19) && y > 9 && y < 16) || (x === 14 && y > 16);
      put(x, y, out ? '#3a2a1c' : seam ? '#6b4a12' : (x - y) > 8 ? '#8a6a40' : y < 6 && x < 12 ? '#e8dcc4' : x < 10 ? '#d8bc8c' : '#c8a878');
    }
    for (const [x, y] of [[11, 12], [12, 13], [17, 20], [18, 21], [19, 5], [20, 6]]) put(x, y, '#5a3a24'); // drobné praskliny
    for (const [x, y] of [[6, 4], [7, 3]]) put(x, y, '#fff2b0'); // odlesk
  });
  const spellSink = fine(28, 28, put => {
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const r = Math.hypot((x + 0.5 - 14) / 13, (y + 0.5 - 15) / 9); if (r < 1) put(x, y, r > 0.93 ? '#e8dcc4' : r < 0.22 ? '#2a2018' : r < 0.4 ? '#5a3a24' : r < 0.7 ? '#a8885a' : '#c8a878'); } // jama
    for (let k = 0; k < 200; k++) { const t = k / 200, ang = t * Math.PI * 6, r = 1 - t * 0.78, x = 14 + Math.cos(ang) * 12 * r, y = 15 + Math.sin(ang) * 8 * r; put(Math.floor(x), Math.floor(y), t > 0.75 ? '#3a2a1c' : Math.sin(ang) < 0 ? '#e8dcc4' : '#8a6a40'); } // špirála stekajúceho piesku
    for (const [x, y] of [[3, 4], [24, 3], [9, 2], [19, 5]]) put(x, y, '#d8bc8c');
  });
  // schopnosti elfov (jemná mriežka 28 × 28): listový víchor, mesačná čepeľ, znovuzrodenie, koreňová vlna, tŕnistá kôra, objatie hája
  const leafAt = (put, x, y, s, c1, c2) => { for (let i = -s; i <= s; i++) { const w = Math.round((1 - Math.abs(i) / (s + 0.6)) * s * 0.6); for (let j = -w; j <= w; j++) put(x + i, y - Math.round(i * 0.6) + j, j === 0 ? '#1e5a2c' : j < 0 ? c2 : c1); } };
  const spellGale = fine(28, 28, put => {
    for (let b = 0; b < 6; b++) { // lievik z pásov vetra
      const y = 24 - b * 4, r = 2.5 + b * 1.9;
      for (let k = 0; k < 90; k++) { const a = k / 90 * Math.PI * 2 + b, x = 14 + Math.sin(b) + Math.cos(a) * r, yy = y + Math.sin(a) * r * 0.28; put(Math.floor(x), Math.floor(yy), Math.sin(a) < -0.2 ? '#2f8a3e' : Math.cos(a) > 0.5 ? '#5cc25a' : '#d8f8c8'); }
    }
    for (const [x, y] of [[6, 9], [21, 13], [8, 18], [19, 5], [13, 11]]) leafAt(put, x, y, 3, '#2f8a3e', '#a8ec8c');
  });
  const spellMoon = fine(28, 28, put => {
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { // kosák mesiaca
      const a = Math.hypot(x + 0.5 - 13, y + 0.5 - 14), b = Math.hypot(x + 0.5 - 8.5, y + 0.5 - 11.5);
      if (a < 12 && b > 10) put(x, y, a > 11 ? '#5cc25a' : a > 9.8 ? '#ffffff' : b < 11 ? '#7ad8a8' : '#d0ffe0');
    }
    for (const [x, y] of [[8, 9], [4, 15], [12, 5]]) { put(x, y, '#ffffff'); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(x + i, y + j, '#9ce8c0'); } // hviezdy
  });
  const spellRebirth = fine(28, 28, put => {
    for (let x = 5; x < 23; x++) for (let y = 21; y < 26; y++) if (Math.hypot((x - 13.5) / 9, (y - 21) / 5) < 1) put(x, y, y === 21 ? '#8a5e36' : '#5a3a22'); // kôpka zeme
    for (let y = 9; y < 22; y++) { put(13, y, '#5cc25a'); put(14, y, '#2f8a3e'); } // stonka
    for (const s of [-1, 1]) for (let i = 0; i < 10; i++) { const w = Math.round(Math.sin((i + 0.6) / 10.5 * Math.PI) * 3); for (let j = -w; j <= w; j++) put(Math.round(13.5 + s * (1 + i)), Math.round(12 - i * 0.7) + j, j === 0 ? '#1e5a2c' : j < 0 ? '#a8ec8c' : '#5cc25a'); } // dva listy
    for (const [x, y] of [[13, 4], [5, 16], [22, 17], [9, 2], [19, 2], [3, 10], [24, 11]]) { put(x, y, '#ffffff'); put(x + 1, y, '#e8ffd8'); }
  });
  const spike = (put, x0, base, H, lean, w0) => { for (let y = 0; y < H; y++) { const f = y / H, w = Math.max(1, Math.round(w0 * (1 - f))), x = Math.round(x0 + lean * f * f - w / 2); for (let j = 0; j < w; j++) put(x + j, base - y, j === 0 ? '#c89860' : j === w - 1 && w > 1 ? '#5a3a22' : '#8a5e36'); } };
  const spellRoots = fine(28, 28, put => {
    for (let x = 1; x < 27; x++) { put(x, 25, x % 3 ? '#5a3a22' : '#8a5e36'); put(x, 26, '#3a2414'); }
    spike(put, 5, 24, 9, 2, 4); spike(put, 12, 24, 15, 3, 5); spike(put, 20, 24, 22, 4, 6);
    leafAt(put, 9, 12, 2, '#2f8a3e', '#a8ec8c'); leafAt(put, 16, 7, 2, '#2f8a3e', '#a8ec8c'); leafAt(put, 25, 13, 2, '#2f8a3e', '#a8ec8c');
  });
  const spellThorns = fine(28, 28, put => {
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; for (let r = 7; r < 13.5; r += 0.5) { const w = Math.max(0, 1.6 * (1 - (r - 7) / 6.5)); for (let j = -w; j <= w; j += 0.5) put(Math.floor(14 + Math.cos(a) * r - Math.sin(a) * j), Math.floor(14 + Math.sin(a) * r + Math.cos(a) * j), r > 11 ? '#e8d0a0' : '#8a5e36'); } } // tŕne
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const r = Math.hypot(x + 0.5 - 14, y + 0.5 - 14); if (r < 8) put(x, y, r > 7 ? '#2a1a10' : (x + Math.round(Math.sin(y * 0.8) * 1.2)) % 4 === 0 ? '#5a3a22' : x < 12 ? '#b88850' : '#8a5e36'); } // kôra
    leafAt(put, 14, 14, 4, '#2f8a3e', '#a8ec8c');
  });
  const spellGrasp = fine(28, 28, put => {
    for (let k = 0; k < 6; k++) for (let t = 0; t < 1; t += 0.02) { // korene sa zo všetkých strán stáčajú do stredu
      const a = k / 6 * Math.PI * 2 + t * 1.5, r = 13.5 * (1 - t * 0.68), x = 14 + Math.cos(a) * r, y = 14 + Math.sin(a) * r;
      put(Math.floor(x), Math.floor(y), '#b88850'); put(Math.floor(x) + 1, Math.floor(y), '#8a5e36'); if (t > 0.4) put(Math.floor(x), Math.floor(y) + 1, '#5a3a22');
    }
    for (let y = 9; y < 19; y++) for (let x = 9; x < 19; x++) { const r = Math.hypot(x + 0.5 - 14, y + 0.5 - 14); if (r < 4.2) put(x, y, r > 3.4 ? '#1e5a2c' : r < 1.5 ? '#ffffff' : '#a8ec8c'); }
    leafAt(put, 5, 7, 2, '#2f8a3e', '#a8ec8c'); leafAt(put, 23, 20, 2, '#2f8a3e', '#a8ec8c'); leafAt(put, 21, 5, 2, '#2f8a3e', '#a8ec8c');
  });
  // schopnosti lesnej lovkyne: vejár šípov, tŕňová pasca, lovecký inštinkt (dva šípy za sebou a zlaté oko)
  const arrowAt = (put, x0, y0, a, L) => { // šíp s hrotom v smere a: biely hrot, svetlá žrď, zelené operenie
    const ux = Math.cos(a), uy = Math.sin(a), at = (t, s, c) => put(Math.round(x0 + ux * t - uy * s), Math.round(y0 + uy * t + ux * s), c);
    for (let t = 0; t <= L; t += 0.5) at(t, 0, t > L - 3 ? '#ffffff' : '#d8ccb4');
    for (let t = 0; t < 4; t += 0.5) { at(t, 1, '#5cc25a'); at(t, -1, '#a8ec8c'); }
    for (let t = 0; t < 3; t += 0.5) for (let s = -(t * 0.6); s <= t * 0.6; s += 0.5) at(L - t, s, t < 1 ? '#ffffff' : '#c8d8d0');
  };
  const spellFan = fine(28, 28, put => { for (let q = -2; q <= 2; q++) arrowAt(put, 14 + q * 1.6, 24, -Math.PI / 2 + q * 0.38, 20 - Math.abs(q)); });
  const spellSnare = fine(28, 28, put => {
    for (let k = 0; k < 220; k++) { const a = k / 220 * Math.PI * 2, r = Math.sin(a * 6) * 1.1; for (let j = 0; j < 2; j++) put(Math.floor(14 + Math.cos(a) * (11 + r)), Math.floor(19 + Math.sin(a) * (5.5 + r * 0.5)) + j, j ? '#5a3a22' : k % 9 < 4 ? '#b88850' : '#8a5e36'); } // veniec úponkov
    spike(put, 6, 19, 11, 4, 4); spike(put, 22, 19, 11, -4, 4); spike(put, 11, 23, 14, 2, 5); spike(put, 18, 23, 14, -2, 5);
    for (const [x, y] of [[10, 8], [20, 9], [13, 9], [16, 9]]) put(x, y, '#f0dcb0');
    leafAt(put, 3, 21, 2, '#2f8a3e', '#a8ec8c'); leafAt(put, 24, 22, 2, '#2f8a3e', '#a8ec8c');
  });
  const spellHunt = fine(28, 28, put => {
    for (let x = 2; x < 26; x++) { const f = (x - 13.5) / 12, h = 6.5 * (1 - f * f); for (let y = Math.ceil(10 - h); y <= 10 + h * 0.85; y++) { const r = Math.hypot(x + 0.5 - 14, y + 0.5 - 10); put(x, y, r < 1.6 ? '#1a1410' : r < 4.6 ? (r > 3.8 ? '#8a5a10' : x < 14 ? '#f8e08c' : '#f0c848') : '#f0f4e8'); } } // oko
    for (let y = 7; y < 14; y++) put(14, y, '#1a1410'); // zvislá zrenica
    put(12, 8, '#ffffff'); put(11, 8, '#ffffff');
    arrowAt(put, 3, 21, 0, 19); arrowAt(put, 7, 25, 0, 17);
  });
  // schopnosti trpaslíkov (jemná mriežka 28 × 28), farby žuly, medi a ľadu
  const STN = ['#26282f', '#575b67', '#787d8a', '#9da3af', '#c4cad4'];
  const stone = (put, x0, base, H, w0, lean, blunt) => { for (let y = 0; y < H; y++) { const f = y / H, w = Math.max(1, Math.round(w0 * (blunt ? (f < 0.8 ? 1 : 0.7) : 1 - f * f * 0.9))), x = Math.round(x0 + lean * f - w / 2); for (let j = 0; j < w; j++) put(x + j, base - y, STN[f > 0.8 && j < w / 2 ? 4 : j < w * 0.35 ? 3 : j < w * 0.7 ? 2 : 1]); } };
  const RUNE = ['..xx..', '.x..x.', 'x....x', '.x..x.', '..xx..', '.x..x.', 'x....x', 'x....x'];
  const runeAt = (put, x, y, c) => RUNE.forEach((r, j) => { for (let i = 0; i < 6; i++) if (r[i] === 'x') put(x + i, y + j, c); });
  const spellCrag = fine(28, 28, put => {
    stone(put, 5, 24, 10, 6, -2); stone(put, 22, 24, 15, 7, 3); stone(put, 13, 24, 22, 9, 1);
    for (let x = 1; x < 27; x++) { put(x, 25, x % 3 ? '#4a3628' : '#6b5038'); if (x > 3 && x < 24) put(x, 26, '#32221a'); }
    for (const [x, y] of [[4, 9], [7, 5], [22, 4], [25, 8]]) { put(x, y, STN[4]); put(x + 1, y, STN[2]); put(x, y + 1, STN[1]); }
  });
  const spellRampart = fine(28, 28, put => {
    for (const x of [5, 14, 23]) { stone(put, x, 24, x === 14 ? 21 : 17, 8, 0, true); runeAt(put, x - 3, x === 14 ? 10 : 13, '#a8dcff'); }
    for (let x = 0; x < 28; x++) put(x, 25, '#4a3628');
  });
  const spellSkin = fine(28, 28, put => {
    for (let y = 2; y < 26; y++) for (let x = 3; x < 25; x++) { // štít zo žulových kvádrov
      const w = y < 13 ? 10.5 : 10.5 * Math.sqrt(Math.max(0, 1 - ((y - 13) / 13) ** 2)); if (Math.abs(x + 0.5 - 14) > w) continue;
      const row = Math.floor((y - 2) / 6), seam = (y - 2) % 6 === 5 || (x + (row % 2) * 4) % 8 === 0, rim = Math.abs(x + 0.5 - 14) > w - 1.6 || y < 4;
      put(x, y, rim ? (x < 14 ? STN[4] : STN[2]) : seam ? STN[0] : (y - 2) % 6 === 0 ? STN[4] : x < 12 ? STN[3] : STN[2]);
    }
    for (const [x, y] of [[13, 9], [14, 9], [12, 10], [15, 10], [11, 11], [16, 11], [12, 12], [15, 12], [13, 13], [14, 13]]) put(x, y, '#dcf0ff');
  });
  const ball = (put, cx, cy, r, f) => { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) { const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d <= r) put(x, y, f(x - cx, y - cy, d)); } };
  const spellBoiler = fine(28, 28, put => {
    for (const [x, y, r] of [[19, 5, 2.5], [23, 3, 2], [25, 7, 1.5]]) ball(put, x, y, r, (dx, dy) => dx + dy < 0 ? '#ffffff' : '#b4bcc8'); // para z komína
    for (let y = 5; y < 11; y++) for (let x = 11; x < 16; x++) put(x, y, y < 7 ? '#c4cad4' : x < 13 ? '#9da3af' : '#575b67'); // komín
    for (const x of [7, 8, 19, 20]) for (let y = 23; y < 27; y++) put(x, y, '#575b67'); // nohy
    ball(put, 14, 17, 9, (dx, dy, d) => d > 8.2 ? '#7a3e26' : Math.abs(dy) < 1 ? '#787d8a' : dx + dy < -6 ? '#ecb48a' : dx + dy < 0 ? '#cf8454' : dx + dy < 7 ? '#a85c38' : '#7a3e26'); // guľatý medený kotol s oceľovou obručou
    ball(put, 14, 17, 4.5, (dx, dy, d) => d > 3.5 ? '#26282f' : dy > 0.5 ? '#fff070' : dx < 0 ? '#f8b048' : '#f07020'); // okienko s ohňom
    for (const [x, y] of [[1, 12], [2, 11], [1, 19], [2, 20], [26, 13], [25, 21], [26, 20]]) put(x, y, '#f8b048'); // sálajúce teplo
  });
  const spellFist = fine(28, 28, put => {
    for (const [y, L] of [[8, 5], [13, 8], [18, 5]]) for (let x = 0; x < L; x++) { put(x, y, '#ffffff'); put(x, y + 1, '#b4bcc8'); } // para za päsťou
    for (let y = 8; y < 20; y++) for (let x = 7; x < 13; x++) put(x, y, x > 10 ? '#c05a1c' : y < 11 ? '#c4cad4' : y < 16 ? '#787d8a' : '#575b67'); // objímka
    for (let y = 5; y < 23; y++) for (let x = 13; x < 26; x++) { if ((x > 23 && (y < 7 || y > 20))) continue; const k = (y - 5) % 5 === 4 && x > 18; put(x, y, k || x === 18 ? '#4a2418' : y < 9 ? '#ecb48a' : y < 14 ? '#cf8454' : y < 19 ? '#a85c38' : '#7a3e26'); } // päsť s hánkami vpravo
  });
  const spellMagnet = fine(28, 28, put => {
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const dx = x + 0.5 - 14, dy = y + 0.5 - 17, r = Math.hypot(dx, dy); // podkova pólmi hore
      const arc = dy >= 0 && r > 4.5 && r < 10, leg = dy < 0 && y >= 8 && Math.abs(dx) > 4.5 && Math.abs(dx) < 10; if (!arc && !leg) continue;
      put(x, y, y < 12 ? (Math.abs(dx) < 6.5 ? '#ffffff' : '#c4cad4') : dx < 0 ? (r < 7 ? '#ff7a5a' : '#c83828') : (r < 7 ? '#88c8f4' : '#3a6ea8')); }
    for (const x of [6, 21]) for (const [a, b] of [[0, 5], [1, 4], [0, 3], [1, 2], [0, 1]]) put(x + a, b, '#fff070'); // výboje nad pólmi
    for (const [x, y] of [[12, 3], [15, 5], [13, 8]]) { put(x, y, '#c4cad4'); put(x + 1, y, '#787d8a'); }
  });
  const spellSnow = fine(28, 28, put => {
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + Math.PI / 6, ux = Math.cos(a), uy = Math.sin(a);
      for (let r = 0; r < 12; r += 0.5) { put(Math.floor(14 + ux * r), Math.floor(14 + uy * r), '#ffffff'); put(Math.floor(14 + ux * r + 0.8), Math.floor(14 + uy * r), '#a8d4f4'); }
      for (const [r0, L] of [[5, 3.5], [8.5, 3]]) for (const sg of [-1, 1]) for (let q = 0; q < L; q += 0.5) put(Math.floor(14 + ux * r0 + Math.cos(a + sg * 0.9) * q), Math.floor(14 + uy * r0 + Math.sin(a + sg * 0.9) * q), '#dcf0ff'); } // vločka
    for (const [x, y] of [[3, 4], [24, 5], [4, 23], [23, 24]]) { put(x, y, '#88c8f4'); put(x + 1, y, '#88c8f4'); }
  });
  const spellWard = fine(28, 28, put => {
    for (let y = 1; y < 27; y++) for (let x = 1; x < 27; x++) { const d = Math.abs(x + 0.5 - 14) + Math.abs(y + 0.5 - 14); if (d > 13) continue; put(x, y, d > 11 ? '#88c8f4' : d > 9.6 ? '#dcf0ff' : x + y < 28 ? '#34486a' : '#223048'); }
    for (const [o, c] of [[1, '#4c6690'], [0, '#ffffff']]) RUNE.forEach((r, j) => { for (let i = 0; i < 6; i++) if (r[i] === 'x') { put(11 + i + o, 9 + j + o, c); } });
  });
  const spellBoulder = fine(28, 28, put => {
    for (let q = 0; q < 9; q++) { put(19 + Math.floor(q * 0.6), 8 - q, '#ffffff'); put(20 + Math.floor(q * 0.6), 9 - q, '#a8d4f4'); put(14 + Math.floor(q * 0.6), 7 - q, '#a8d4f4'); put(24 + Math.floor(q * 0.3), 12 - q, '#a8d4f4'); }
    ball(put, 13, 16, 9.5, (dx, dy, d) => d > 9 ? STN[1] : dx + dy < -7 ? STN[4] : dx + dy < -1 ? STN[3] : dx + dy < 6 ? STN[2] : STN[1]);
    runeAt(put, 11, 13, '#223048'); runeAt(put, 10, 12, '#a8dcff');
    for (const [x, y] of [[1, 25], [4, 26], [23, 25], [26, 23]]) { put(x, y, STN[3]); put(x + 1, y, STN[1]); }
  });
  // schopnosti šakalieho mága (jemná mriežka 28 × 28): krvavé oko (otvorené oko s červenou dúhovkou a lúčmi), váženie srdca
  // (zlaté váhy, na jednej misce červené srdce, na druhej pierko), krvavý lúč (lomený červený lúč cez tri body)
  const spellEye = fine(28, 28, put => {
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; for (let r = 11; r <= 13; r += 0.5) put(Math.floor(14 + Math.cos(a) * r), Math.floor(14 + Math.sin(a) * r * 0.8), r > 12.5 ? '#7a0c10' : '#c81818'); } // lúče
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) {
      const dx = x + 0.5 - 14, dy = y + 0.5 - 14, e = dx * dx / 100 + dy * dy / 30; if (e > 1) continue;
      const r = Math.hypot(dx, dy * 1.1);
      put(x, y, e > 0.82 ? '#2a2018' : r < 1.8 ? '#0e0b08' : r < 4.6 ? (r < 3 ? '#ff5040' : '#c81818') : dy < -2 ? '#ffd8c8' : '#e8dcc4');
    }
    put(12, 12, '#ffffff'); put(13, 12, '#ffffff');
  });
  const spellJudge = fine(28, 28, put => {
    for (let y = 4; y < 25; y++) put(13, y, '#a8781c'), put(14, y, '#d8a830'); // stĺp
    for (let x = 8; x < 20; x++) put(x, 25, '#6b4a12'), put(x, 26, '#6b4a12'); // podstavec
    for (let x = 3; x < 25; x++) put(x, 6 + Math.round((x - 14) * 0.1), x === 3 || x === 24 ? '#6b4a12' : '#f0c848'); // rameno (mierne naklonené)
    put(13, 3, '#fff2b0'); put(14, 3, '#f0c848');
    for (const [cx, cy] of [[5, 15], [23, 17]]) { // misky na šnúrkach
      for (let y = 7; y < cy; y++) { put(cx - 3 + Math.round((y - 7) * 0 ), y, '#a8781c'); put(cx + 3, y, '#a8781c'); }
      for (let x = cx - 4; x <= cx + 4; x++) put(x, cy, '#d8a830'), put(x, cy + 1, x === cx - 4 || x === cx + 4 ? '#6b4a12' : '#a8781c');
    }
    for (const [x, y] of [[3, 12], [4, 12], [6, 12], [7, 12], [2, 13], [3, 13], [4, 13], [5, 13], [6, 13], [7, 13], [8, 13], [3, 14], [4, 14], [5, 14], [6, 14], [7, 14], [4, 15], [5, 15], [6, 15]]) put(x, y - 1, y === 12 ? '#ff5040' : '#c81818'); // srdce
    put(4, 11, '#ffc0a8');
    for (let k = 0; k < 7; k++) { put(20 + k, 15 - Math.round(k * 0.5), '#fff8ec'); if (k > 0 && k < 6) put(20 + k, 16 - Math.round(k * 0.5), '#e8dcc4'); } // pierko
  });
  const spellChain = fine(28, 28, put => {
    const P = [[3, 24], [11, 13], [17, 18], [25, 4]];
    for (let i = 0; i < 3; i++) {
      const [x0, y0] = P[i], [x1, y1] = P[i + 1], n = 40;
      for (let j = 0; j <= n; j++) { const f = j / n, w = Math.sin(f * 15 + i) * 1.2, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f + w; put(Math.floor(x) - 1, Math.floor(y), '#7a0c10'); put(Math.floor(x) + 1, Math.floor(y), '#7a0c10'); put(Math.floor(x), Math.floor(y), j % 3 ? '#ff5040' : '#ffe0d0'); }
    }
    for (const [x, y] of P.slice(1)) for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; put(Math.floor(x + Math.cos(a) * 2.5), Math.floor(y + Math.sin(a) * 2.5), '#ffc0a8'); } // záblesky zásahov
  });
  // schopnosti pána duchov: roj duchov (traja tyrkysoví duchovia), vysatie duše (vlniaci sa lúč do pazúra), reťaze duší (hrdzavé reťaze s okovom)
  const GH = ['...ooo...', '..olllo..', '.olcccco.', '.ocececo.', '.occccco.', 'occccccco', 'occccccco', '.occccco.', '.occcco..', '..occo...', '...oo....'];
  const GHC = { o: '#1e8a88', c: '#35ddda', l: '#c8fffa', e: '#0e0e14' };
  const spellSwarm = fine(28, 28, put => {
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const r = Math.hypot(x + 0.5 - 14, (y + 0.5 - 14) / 0.85); if (r < 12.5) put(x, y, r > 11.4 ? '#0e0e14' : r > 8 ? '#16161e' : '#24282e'); } // tmavá doska
    const ghost = (gx, gy, k) => { const H = Math.round(11 * k), W = Math.round(9 * k); for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const ch = GH[Math.min(10, Math.floor(r / k))][Math.min(8, Math.floor(c / k))]; if (ch !== '.') put(gx + c, gy + r, GHC[ch]); } };
    ghost(4, 4, 1); ghost(16, 3, 1); ghost(8, 9, 1.45); // dvaja vzadu, jeden väčší vpredu
    for (const [x, y] of [[3, 17], [24, 15], [22, 21], [13, 4]]) put(x, y, '#aaffff'); // iskry
  });
  const spellDrain = fine(28, 28, put => {
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const r = Math.hypot(x + 0.5 - 14, (y + 0.5 - 14) / 0.85); if (r < 12.5) put(x, y, r > 11.4 ? '#0e0e14' : '#16161e'); }
    for (let i = 0; i <= 40; i++) { // lúč z ľavého dolného rohu do pravého horného, vlní sa
      const f = i / 40, x = 4 + f * 19, y = 23 - f * 18, w = Math.sin(f * 12) * 1.6 * Math.sin(f * Math.PI), nx = 0.7, ny = 0.7;
      const px = Math.round(x + nx * w), py = Math.round(y + ny * w);
      put(px - 1, py, '#1e8a88'); put(px + 1, py, '#1e8a88'); put(px, py - 1, '#1e8a88'); put(px, py + 1, '#1e8a88');
    }
    for (let i = 0; i <= 40; i++) { const f = i / 40, x = 4 + f * 19, y = 23 - f * 18, w = Math.sin(f * 12) * 1.6 * Math.sin(f * Math.PI); put(Math.round(x + 0.7 * w), Math.round(y + 0.7 * w), i % 4 ? '#35ddda' : '#c8fffa'); }
    for (let y = 2; y <= 8; y++) for (let x = 19; x <= 25; x++) { const r = Math.hypot(x - 22, y - 5); if (r < 3.4) put(x, y, r < 1.5 ? '#ffffff' : r < 2.5 ? '#aaffff' : '#35ddda'); } // duša v pazúri
    for (const [x, y] of [[18, 4], [18, 7], [19, 9], [25, 9]]) put(x, y, '#36322e'); // pazúry okolo
    for (let y = 20; y <= 25; y++) for (let x = 2; x <= 7; x++) { const r = Math.hypot(x - 4.5, y - 22.5); if (r < 2.8) put(x, y, r < 1.2 ? '#aaffff' : '#1e8a88'); } // vysávaný cieľ
  });
  const spellUndying = fine(28, 28, put => { // návrat z hrobu: duch stúpa z rozkopaného hrobu, nad ním tyrkysový svit
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const r = Math.hypot(x + 0.5 - 14, (y + 0.5 - 14) / 0.85); if (r < 12.5) put(x, y, r > 11.4 ? '#0e0e14' : r > 8 ? '#16161e' : '#24282e'); }
    for (let y = 20; y < 26; y++) for (let x = 4; x < 24; x++) { const dx = (x + 0.5 - 14) / 10, dy = (y + 0.5 - 22) / 3.2; if (dx * dx + dy * dy > 1) continue; put(x, y, dx * dx + dy * dy < 0.35 ? '#0e0e14' : y < 21 ? '#6a4a30' : '#4a3220'); } // jama v hline
    for (let y = 12; y < 22; y++) for (let x = 19; x < 25; x++) { const top = y < 14 && (x === 19 || x === 24); if (top) continue; put(x, y, x === 19 || x === 24 || y === 12 ? '#24201e' : x < 22 ? '#6a645c' : '#4a4640'); } // náhrobok vpravo
    put(21, 15, '#35ddda'); put(21, 16, '#35ddda'); put(22, 17, '#35ddda');
    for (let i = 0; i < 6; i++) put(12 + (i % 2), 21 - i, i % 2 ? '#1e8a88' : '#35ddda'); // stopa duše z jamy
    const H = 15, Wd = 12; // duch (zväčšený GH) stúpa nad jamou
    for (let r = 0; r < H; r++) for (let c = 0; c < Wd; c++) { const ch = GH[Math.min(10, Math.floor(r / 1.36))][Math.min(8, Math.floor(c / 1.36))]; if (ch !== '.') put(6 + c, 3 + r, GHC[ch]); }
    for (const [x, y] of [[4, 8], [22, 6], [20, 3], [3, 15]]) put(x, y, '#aaffff'); // iskry
  });
  // schopnosti rytierky smrti: žatva (kosa s tyrkysovým oblúkom), prísaha za hrobom (náhrobok s korunou), čierny prápor
  const disc = (put, a, b) => { for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const r = Math.hypot(x + 0.5 - 14, (y + 0.5 - 14) / 0.85); if (r < 12.5) put(x, y, r > 11.4 ? '#0e0e14' : r > 8 ? a : b); } };
  const spellReap = fine(28, 28, put => {
    disc(put, '#16161e', '#24282e');
    for (let k = 0; k < 60; k++) { const t = Math.PI * 0.15 + k / 60 * Math.PI * 0.85, r = 10.5; put(Math.floor(14 + Math.cos(t) * r), Math.floor(14 + Math.sin(t) * r * 0.8), k < 15 ? '#1e8a88' : k < 40 ? '#35ddda' : '#c8fffa'); } // oblúk švihu dole
    for (let i = 0; i <= 19; i++) { const x = Math.round(6 + i * 0.8), y = 24 - i; put(x, y, '#a87a3a'); put(x + 1, y, '#4a3220'); } // násada
    const bl = new Map(); // čepeľ: hrubý oblúk od vrchu násady doľava a dole, zužuje sa k hrotu
    for (let k = 0; k <= 80; k++) {
      const f = k / 80, t = -1.1 - f * 1.15, th = 4.2 * (1 - f) + 0.6;
      for (let d = 0; d <= th; d += 0.25) {
        const R = 1 - d / 15, x = Math.floor(12 + Math.cos(t) * 15 * R), y = Math.floor(21 + Math.sin(t) * 15 * R);
        const key = x + ',' + y, v = d < 0.4 ? 0 : d > th - 0.6 ? 2 : 1; if (!bl.has(key) || bl.get(key) < v) bl.set(key, v); // prednosť: tyrkysové ostrie, potom oceľ, obrys len na okraji
      }
    }
    for (const [key, v] of bl) { const [x, y] = key.split(',').map(Number); put(x, y, v === 0 ? '#0e0e14' : v === 2 ? '#7aeee8' : y < 7 ? '#d8d0bc' : '#a8a08c'); } // obrys, oceľ, tyrkysové ostrie
    put(18, 6, '#d8a050'); put(19, 6, '#a87a3a'); put(18, 7, '#a87a3a'); // bronzové spojenie
  });
  const spellOath = fine(28, 28, put => {
    disc(put, '#16161e', '#1a1a24');
    for (let y = 9; y < 25; y++) for (let x = 7; x < 21; x++) { // náhrobok so zaobleným vrchom
      const dx = (x + 0.5 - 14) / 7, dy = (y + 0.5 - 14) / 5; if (y < 14 && dx * dx + dy * dy > 1) continue;
      const edge = x === 7 || x === 20 || y === 24 || (y < 14 && dx * dx + dy * dy > 0.7);
      put(x, y, edge ? '#24201e' : x < 11 ? '#8a8478' : x < 17 ? '#6a645c' : '#4a4640');
    }
    for (const [x, y] of [[13, 14], [14, 15], [14, 16], [15, 17], [14, 18], [13, 19]]) put(x, y, '#35ddda'); // tyrkysová prasklina
    for (let x = 9; x <= 19; x++) put(x, 7, x % 2 ? '#d8a050' : '#a87a3a'), put(x, 8, '#6a4a20'); // koruna: obruč
    for (const x of [9, 12, 14, 16, 19]) { put(x, 6, '#d8a050'); put(x, 5, x === 14 ? '#d8a050' : '#a87a3a'); } // zuby koruny
    put(14, 4, '#35ddda'); put(14, 7, '#35ddda');
    for (let k = 0; k < 60; k++) { const t = k / 60 * 6.28; if (Math.sin(t) > 0.2) continue; put(Math.floor(14 + Math.cos(t) * 10.5), Math.floor(15 + Math.sin(t) * 9), k % 3 ? '#1e8a88' : '#7aeee8'); } // svit nad náhrobkom
  });
  const spellBanner = fine(28, 28, put => {
    disc(put, '#16161e', '#24282e');
    for (let y = 4; y < 25; y++) { put(8, y, '#0e0e14'); put(9, y, '#4a3220'); } // žrď
    put(8, 3, '#a87a3a'); put(9, 3, '#d8a050'); put(9, 2, '#d8a050');
    for (let x = 10; x < 23; x++) { // zástava so zubatým koncom, mierne sa vlní
      const wv = Math.round(Math.sin(x * 0.6) * 0.8), len = x > 19 ? (x % 2 ? 9 : 11) : 12;
      for (let y = 0; y < len; y++) put(x, 5 + wv + y, y === 0 ? '#6e5690' : y === len - 1 ? '#0e0e14' : x < 12 ? '#241a2e' : '#3a2a4c');
    }
    for (let y = 8; y <= 14; y++) put(15, y + Math.round(Math.sin(15 * 0.6) * 0.8), '#aaffff'); // runa
    for (const [x, y] of [[13, 9], [17, 9], [14, 12], [16, 12]]) put(x, y + Math.round(Math.sin(x * 0.6) * 0.8), '#35ddda');
    for (let x = 4; x < 14; x++) put(x, 25, '#1e8a88'); // svit pri päte
  });
  // schopnosti medvedieho vojvodu: nápor (medvedia hlava s prachovými čiarami), medvedia koža (kožušina so zlatou sponou), krvavá hostina (krvavá sekera)
  const spellCharge = outlined(17, 13, put => {
    for (let y = 2; y <= 11; y++) for (let x = 6; x <= 15; x++) if (Math.hypot(x - 10.5, (y - 7) * 1.1) <= 4.8) put(x, y, x < 10 ? '#a86c38' : '#6e4422'); // hlava
    for (const ex of [7, 14]) { put(ex, 1, '#6e4422'); put(ex, 2, '#a86c38'); } // uši
    for (let x = 9; x <= 12; x++) put(x, 3, '#bcc0cc'); put(10, 4, '#bcc0cc'); put(11, 4, '#80869a'); // železný chránič
    put(8, 6, '#1c140e'); put(13, 6, '#1c140e');
    for (let x = 9; x <= 12; x++) for (let y = 8; y <= 10; y++) put(x, y, '#eee6cc'); put(10, 8, '#1c140e'); put(11, 8, '#1c140e'); // papuľa
    for (const [y, l] of [[4, 4], [7, 5], [10, 4]]) for (let x = 0; x < l; x++) put(x, y, x % 2 ? '#d8c8a0' : '#ffffff'); // rýchlosť
  });
  const spellHide = outlined(13, 15, put => {
    for (let y = 1; y <= 13; y++) for (let x = 1; x <= 11; x++) {
      const w = y < 4 ? 3 + y : y > 10 ? 5 - (y - 10) : 5;
      if (Math.abs(x - 6) <= w) put(x, y, (x + y) % 4 === 0 ? '#6e4422' : x < 6 ? '#a86c38' : '#8a5a2e');
    }
    for (const [x, y] of [[1, 2], [11, 2], [1, 3], [11, 3]]) put(x, y, '#eee6cc'); // pazúry na labách kože
    for (let y = 6; y <= 8; y++) for (let x = 5; x <= 7; x++) put(x, y, y === 6 || x === 5 ? '#f8d048' : '#b88420'); // zlatá spona
  });
  const spellFeast = outlined(13, 15, put => {
    for (let t = 0; t <= 11; t++) put(2 + Math.round(t * 0.6), 13 - t, t < 2 ? '#3e2614' : '#a86c38'); // porisko
    for (let y = 1; y <= 7; y++) for (let x = 6; x <= 12; x++) if ((x - 6) + Math.abs(y - 4) <= 6 && x >= 7) put(x, y, x >= 11 ? '#ffffff' : '#bcc0cc'); // čepeľ
    for (const [x, y] of [[9, 5], [10, 6], [9, 7], [11, 8], [10, 10], [11, 12]]) put(x, y, '#c81818'); // krv
    put(10, 7, '#ff6a50'); put(11, 10, '#e84838');
  });
  const spellTeleport = outlined(13, 13, put => {
    for (let t = 0; t < 34; t++) { // špirála
      const a = t * 0.45, r = 0.6 + t * 0.15;
      put(Math.round(6 + Math.cos(a) * r), Math.round(6 + Math.sin(a) * r), t < 10 ? '#ffffff' : t < 22 ? '#c8a0ff' : '#8a5ae0');
    }
    put(6, 6, '#ffffff'); put(1, 1, '#fff070'); put(11, 2, '#fff070'); put(2, 11, '#fff070');
  });

  const spellBolt = fromMap([
    '.......KKKKK..',
    '......KWYYYK..',
    '.....KWYYYK...',
    '....KWYYYK....',
    '...KWYYYKKKK..',
    '..KWYYYYYYYK..',
    '..KKKKYYYYK...',
    '.....KYYYK....',
    '....KYYYK.....',
    '...KYYK.......',
    '..KYYK........',
    '.KYK..........',
    '.KK...........',
    '..............',
  ], { K: '#1c140e', Y: '#f8e048', W: '#ffffff' });

  // ---- zvitok v pixel-art štýle: pergamen (tieňovanie s Bayerovým ditheringom) a drevené tyče so zlatými hlavicami ----
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const bayer = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
  const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  function canvasArt(w, h, fn) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x2 = c.getContext('2d'), id = x2.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const col = fn(x, y); if (!col) continue;
      const k = (y * w + x) * 4; id.data[k] = col[0]; id.data[k + 1] = col[1]; id.data[k + 2] = col[2]; id.data[k + 3] = 255;
    }
    x2.putImageData(id, 0, 0);
    return c.toDataURL();
  }
  // zvitok z PixelLabu (scroll-art.js z tools/scroll_art.py, 128×128): zvinutý vrch (riadky 6–24), papier (25–103, stĺpce 18–109), zvinutý spodok (104–122);
  // naťahuje sa bez škálovania – okraje ostanú celé, stred sa opakuje so zrkadlením (bez viditeľného švu)
  const SCROLL_ART = new Image(); if (typeof SCROLL_ART_URL !== 'undefined') SCROLL_ART.src = SCROLL_ART_URL; // vložený obrázok (scroll-art.js) – obrázok zo súboru by v niektorých prehliadačoch „zašpinil“ plátno a toDataURL by zlyhalo
  let scrollArtBad = false;
  const scrollArtOk = () => !scrollArtBad && SCROLL_ART.complete && SCROLL_ART.naturalWidth > 0;
  // dlaždica sx..sx+sw × sy..sy+sh vyplní na plátne oblasť dx..dx+dw × dy..dy+dh, každá druhá kópia zrkadlená
  function tileMirror(g, sx, sy, sw, sh, dx, dy, dw, dh) {
    for (let y = 0, j = 0; y < dh; y += sh, j++) for (let x = 0, i = 0; x < dw; x += sw, i++) {
      const w = Math.min(sw, dw - x), h = Math.min(sh, dh - y), fx = i % 2, fy = j % 2;
      g.save(); g.translate(dx + x + (fx ? w : 0), dy + y + (fy ? h : 0)); g.scale(fx ? -1 : 1, fy ? -1 : 1);
      g.drawImage(SCROLL_ART, fx ? sx + sw - w : sx, fy ? sy + sh - h : sy, w, h, 0, 0, w, h); g.restore();
    }
  }
  function scrollArtPaper(w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    const L = 12, R = 12, T = 10, B = 10, X0 = 18, X1 = 110, Y0 = 25, Y1 = 104; // okraje papiera v obrázku
    const cw = X1 - X0 - L - R, ch = Y1 - Y0 - T - B;
    const part = (sx, sw, dx, dw) => { // jeden stĺpec dielov: horný okraj, stred (opakovaný), spodný okraj
      tileMirror(g, sx, Y0, sw, T, dx, 0, dw, T);
      tileMirror(g, sx, Y0 + T, sw, ch, dx, T, dw, h - T - B);
      tileMirror(g, sx, Y1 - B, sw, B, dx, h - B, dw, B);
    };
    part(X0, L, 0, L); part(X0 + L, cw, L, w - L - R); part(X1 - R, R, w - R, R);
    return c.toDataURL();
  }
  function scrollArtRod(w, bottom) {
    const H = 19, Y = bottom ? 104 : 6, E = 24, c = document.createElement('canvas'); c.width = w; c.height = H; const g = c.getContext('2d');
    g.drawImage(SCROLL_ART, 6, Y, E, H, 0, 0, E, H);                       // ľavý koniec s hlavicou
    tileMirror(g, 6 + E, Y, 122 - 2 * E - 6, H, E, 0, w - 2 * E, H);   // stred zvinutého papiera
    g.drawImage(SCROLL_ART, 122 - E, Y, E, H, w - E, 0, E, H);             // pravý koniec
    return c.toDataURL();
  }
  const PARCH = ['#3a2412', '#5e3c1c', '#7e5428', '#9c7038', '#b88c4c', '#cfa863', '#dfc07c', '#ecd59a', '#f6e7bb'].map(hex);
  // pergamen w×h bodov: svetlo zľava hore, stmavnuté zvlnené okraje, škvrny, vlákna a tieň pod tyčami
  function scrollPaper(w, h) {
    if (scrollArtOk()) try { return scrollArtPaper(w, h); } catch (e) { scrollArtBad = true; } // zlyhanie: starý zvitok z kódu
    const N = PARCH.length - 1;
    const edge = y => (hash(7, y >> 1) > 0.78 ? 1 : 0) + (hash(9, y >> 2) > 0.9 ? 1 : 0); // nepravidelný okraj
    return canvasArt(w, h, (x, y) => {
      const l = edge(y), r = edge(y + 999);
      if (x < l || x > w - 1 - r) return null;
      if (x === l || x === w - 1 - r) return PARCH[0];            // tmavý obrys
      const dx = Math.min(x - l, w - 1 - r - x), dy = Math.min(y, h - 1 - y);
      // zvinutý okraj pri tyči: riadky 3–8 od hornej/spodnej hrany tvoria malý valec (svetlo zhora)
      const CURL = [null, null, null, 2, 5, 7, 8, 6, 3, 1];
      const ci = dy;                                             // hore aj dole rovnako: tieň – svetlá hrana – tieň
      if (dy < CURL.length && CURL[ci] != null && ci < CURL.length) {
        let lv = CURL[ci] - Math.max(0, 4 - dx);                  // na bokoch je valec tmavší
        if (hash(x, y) < 0.08) lv -= 1;
        return PARCH[Math.max(1, Math.min(8, lv))];
      }
      let v = 0.74;
      v += 0.08 * (1 - (x / w) * 0.6 - (y / h) * 0.4);            // svetlo zľava hore
      v -= Math.max(0, 7 - dx) * 0.045;                           // zvinutie a stmavnutie pri bokoch
      v -= Math.max(0, 5 - dy) * 0.05;                            // tieň pod tyčami
      v += Math.sin(x * 0.19 + y * 0.11) * 0.035 + Math.sin(x * 0.06 - y * 0.15 + 2.1) * 0.045 + Math.sin(y * 0.33 + x * 0.02) * 0.02; // škvrny
      if (hash(x, y) < 0.012) v -= 0.12;                          // vlákna a zrnká
      const lv = Math.max(1, Math.min(N, Math.floor(v * N + bayer(x, y))));
      return PARCH[lv];
    });
  }
  const WOOD = ['#22140a', '#4a2e14', '#6a4220', '#8a5a2a', '#a87038', '#c48a4a', '#dca468', '#f0c890'].map(hex);
  const GOLD = ['#2e2006', '#6a4a10', '#9a7018', '#c89a28', '#e8c040', '#f8e070', '#fff8c0'].map(hex);
  // tyč w×9 bodov: valec z dreva s letokruhmi, tmavé objímky a zlaté hlavice na koncoch
  function scrollRod(w, bottom) {
    if (scrollArtOk()) try { return scrollArtRod(w, bottom); } catch (e) { scrollArtBad = true; }
    const H = 9, KN = 5;
    const row = [0, 6, 7, 5, 4, 4, 3, 2, 0];                    // svetlo valca po riadkoch (horná lesklá hrana, spodok v tieni)
    return canvasArt(w, H, (x, y) => {
      const kx = x < KN ? x : x > w - 1 - KN ? w - 1 - x : -1;  // vzdialenosť od konca (hlavica)
      if (kx >= 0) {                                            // zlatá hlavica: zaoblená, svetlo zľava hore
        const ex = (kx - 2.5) / 2.6, ey = (y - 4) / 4.6;
        if (ex * ex + ey * ey > 1) return null;
        const ox = (kx - 2.5) / 2.6, oy1 = (y - 5) / 4.6, oy0 = (y - 3) / 4.6;
        if (ox * ox + oy1 * oy1 > 1 || ox * ox + oy0 * oy0 > 1 || kx === 0) return GOLD[0];
        const side = x < KN ? 1 : -1;                           // ľavá hlavica svieti zľava, pravá je viac v tieni
        let g = 4 - (y - 3) * 0.7 + (side > 0 ? 0.6 : -0.4) + (kx < 2 ? -0.6 : 0.3);
        if (y === 2 && kx === 2) g = 6;
        return GOLD[Math.max(1, Math.min(6, Math.round(g)))];
      }
      if (x === KN || x === w - 1 - KN) return y === 0 || y === H - 1 ? WOOD[0] : GOLD[1 + (y < 4 ? 1 : 0)]; // objímka
      if (y === 0 || y === H - 1) return WOOD[0];
      let lv = row[y];
      if (hash(x >> 2, y) < 0.18 && y > 2) lv -= 1;             // letokruhy
      if (hash(x, y * 3) < 0.05) lv -= 1;
      return WOOD[Math.max(1, Math.min(7, lv))];
    });
  }

  // modrý látkový štítok so šípkou hore (visí zo spodnej tyče zvitku, zvinie ho) – jemná kresba 16×24 (2 body obrazovky na bod)
  const scrollTag = fromMap([
    'KKKKKKKKKKKKKKKK',
    'KDMMMMMMMMMMMMDK',
    'KKKKKKKKKKKKKKKK',
    'KLBBBBBBBBBBBMDK',
    'KLBBBBBKBBBBBMDK',
    'KLBBBBKWKBBBBMDK',
    'KLBBBKWWWKBBBMDK',
    'KLBBKWWWWWKBBMDK',
    'KLBKWWWWWWWKBMDK',
    'KLKWWWWWWWWwKMDK',
    'KLKKKKWWwKKKKMDK',
    'KLBBBKWWwKBBBMDK',
    'KLBBBKWWwKBBBMDK',
    'KLBBBKWWwKBBBMDK',
    'KLBBBKWWwKBBBMDK',
    'KLBBBKKKKKBBBMDK',
    'KLBBBBBBBBBBBMDK',
    'KLBBBBBBBBBBBMDK',
    'KLBBBBBBBBBBBMDK',
    'KLBBBBKKKKBBBMDK',
    'KLBBBK....KBBMDK',
    'KLBBK......KBMDK',
    'KLBK........KMDK',
    'KKK..........KKK',
  ], { K: '#1c140e', L: '#8ab4ff', B: '#3c64c8', M: '#2e4ea6', D: '#22337a', W: '#fff7e0', w: '#c8bc98' });

  // ---- vlajky: jemná pixel grafika 36×26 bodov ----
  // látka 36×24 so zvlnenými hornými a dolnými okrajmi, tmavý obrys, svetlo a tieň záhybov (rozptýlené cez bayer)
  const FW = 36, FH = 24, IW = FW - 2, IH = FH - 2;               // vnútro bez obrysu: 34×22
  const FINK = '#1c140e';
  const mixHex = (c, t, k) => { const a = hex(c), b = hex(t); return a.map((v, i) => Math.round(v + (b[i] - v) * k)); };
  const waveY = x => Math.round(Math.sin(x / FW * Math.PI * 2 + 0.6) * 1.1);   // posun stĺpca hore/dole
  function flagArt(fn) {
    const cache = {};
    const tone = (c, lv) => { const k = c + lv; if (!cache[k]) cache[k] = lv > 0 ? mixHex(c, '#ffffff', 0.2) : lv < 0 ? mixHex(c, '#000000', 0.17) : hex(c); return cache[k]; };
    return canvasArt(FW, FH + 2, (x, y) => {
      const fy = y - 1 - waveY(x);
      if (fy < 0 || fy >= FH) return null;
      if (x === 0 || x === FW - 1 || fy === 0 || fy === FH - 1) return hex(FINK);
      const c = fn(x - 1, fy - 1);
      if (c === FINK) return hex(FINK);
      // záhyby: svah vlny k svetlu (zľava hore) je svetlejší, odvrátený tmavší; ľavý okraj pri žrdi mierne v tieni
      let s = Math.cos(x / FW * Math.PI * 2 + 0.6) * 0.55 - (fy / FH) * 0.18 + 0.06;
      if (x === 1) s -= 0.4;
      s += (bayer(x, y) - 0.5) * 0.22;                           // rozptyl len v úzkom prechode medzi tónmi
      return tone(c, s > 0.36 ? 1 : s < -0.36 ? -1 : 0);
    });
  }
  const bandsV = cols => (x, y) => cols[Math.min(cols.length - 1, Math.floor((y + 0.5) * cols.length / IH))];
  const bandsU = cols => (x, y) => cols[Math.min(cols.length - 1, Math.floor((x + 0.5) * cols.length / IW))];
  const mapAt = (rows, ox, oy, P) => (x, y) => { const r = rows[y - oy]; const ch = r && x >= ox ? r[x - ox] : undefined; return ch && ch !== '.' ? P[ch] : null; };
  // päťcípa hviezda: bod v mnohouholníku (stred, polomer, natočenie)
  const inStar = (px, py, cx, cy, R, rot) => {
    const pts = [];
    for (let i = 0; i < 10; i++) { const a = rot - Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.42 : R; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    let ins = false;
    for (let i = 0, j = 9; i < 10; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) ins = !ins; }
    return ins;
  };
  const flags = {
    sk: (() => { // biela-modrá-červená, štít s bielym dvojkrížom na modrom trojvrší
      const base = bandsV(['#ffffff', '#0b4ea2', '#ee1c25']);
      const shield = mapAt([
        'WWWWWWWWWWW',
        'WRRRRWRRRRW',
        'WRRRRWRRRRW',
        'WRRWWWWWRRW',
        'WRRRRWRRRRW',
        'WRRRRWRRRRW',
        'WRWWWWWWWRW',
        'WRRRRWRRRRW',
        'WRRRRWRRRRW',
        'WRRRBBBRRRW',
        'WRBBBBBBBRW',
        'WBBBBBBBBBW',
        '.WBBBBBBBW.',
        '..WWBBBWW..',
        '....WWW....',
      ], 6, 4, { W: '#ffffff', R: '#ee1c25', B: '#0b4ea2' });
      return flagArt((x, y) => shield(x, y) || base(x, y));
    })(),
    en: flagArt((x, y) => { // Union Jack v pomere 60×30: biely a červený kríž, šikmé kríže s posunutým červeným pásom
      const X = (x + 0.5) / IW * 60, Y = (y + 0.5) / IH * 30;
      if (Math.abs(X - 30) < 3 || Math.abs(Y - 15) < 3) return '#c8102e';
      if (Math.abs(X - 30) < 5.2 || Math.abs(Y - 15) < 5.2) return '#ffffff';
      const d1 = (X * 30 - Y * 60) / 67.08, d2 = (X * 30 + Y * 60 - 1800) / 67.08; // vzdialenosť od uhlopriečok
      const left = X < 30, top = Y < 15;
      if (Math.abs(d1) < 3.4) { const red = left ? d1 < 0 && d1 > -2.2 : d1 > 0 && d1 < 2.2; return red ? '#c8102e' : '#ffffff'; }
      if (Math.abs(d2) < 3.4) { const red = left ? d2 > 0 && d2 < 2.2 : d2 < 0 && d2 > -2.2; return red ? '#c8102e' : '#ffffff'; }
      return '#012169';
    }),
    de: flagArt(bandsV(['#1c1c1c', '#dd0000', '#ffce00'])),
    es: (() => { // červená–žltá (dvojitá)–červená, erb s korunou medzi Herkulovými stĺpmi
      const arms = mapAt([
        '.....KKK.....',
        '....KOYOK....',
        '....KOKOK....',
        '.GG.KKKKK.GG.',
        '.gG.KrrwK.gG.',
        '.gG.KrrwK.gG.',
        '.gG.KwwrK.gG.',
        '.gG.KyRrK.gG.',
        'RgGRKyRrKRgGR',
        '.gG.KKrKK.gG.',
        '.gG..KKK..gG.',
      ], 5, 6, { K: '#5a2a0a', O: '#c8901a', Y: '#f0c030', G: '#e0e0e0', g: '#9a9a9a', r: '#c60b1e', R: '#c60b1e', w: '#f0e8d8', y: '#e8b010' });
      return flagArt((x, y) => {
        const v = (y + 0.5) / IH;
        if (v < 0.25 || v >= 0.75) return '#c60b1e';
        return arms(x, y) || '#ffc400';
      });
    })(),
    ja: flagArt((x, y) => (Math.hypot(x + 0.5 - IW / 2, y + 0.5 - IH / 2) < IH * 0.3 ? '#bc002d' : '#ffffff')),
    it: flagArt(bandsU(['#009246', '#ffffff', '#ce2b37'])),
    ko: flagArt((x, y) => { // taeguk natočený pozdĺž uhlopriečky a štyri trigramy
      const U = IW / 3;                                            // jednotka: šírka vlajky = 3
      const dx = (x + 0.5 - IW / 2) / U, dy = (y + 0.5 - IH / 2) / U;
      const al = Math.hypot(3, 2), ax = 3 / al, ay = 2 / al;       // os ľavý horný – pravý dolný roh
      const s = dx * ax + dy * ay, t = dx * ay - dy * ax;          // t > 0 = horná (červená) strana
      const R = 0.5;
      if (Math.hypot(s, t) < R) {
        if (Math.hypot(s - R / 2, t) < R / 2) return '#cd2e3a';
        if (Math.hypot(s + R / 2, t) < R / 2) return '#0047a0';
        return t > 0 ? '#cd2e3a' : '#0047a0';
      }
      // trigramy ručne po bodoch: tri šikmé pásy kolmo na uhlopriečku, prerušený pás má medzeru v strede
      for (const [cx, cy, sl, bars] of [[8, 5, 1, [1, 1, 1]], [26, 5, -1, [0, 1, 0]], [8, 17, -1, [1, 0, 1]], [26, 17, 1, [0, 0, 0]]]) {
        const ox = x - cx, oy = y - cy;
        const a = sl > 0 ? ox + oy : ox - oy, b = sl > 0 ? ox - oy : ox + oy;  // a = naprieč pásmi, b = pozdĺž pásu
        if (Math.abs(b) > 2 || Math.abs(a) > 2 || a & 1) continue;
        if (!bars[(a + 2) / 2] && b === 0) continue;
        return '#1c1c1c';
      }
      return '#ffffff';
    }),
    zh: flagArt((x, y) => { // veľká hviezda a štyri malé natočené k nej (mriežka 30×20)
      const X = (x + 0.5) / IW * 30, Y = (y + 0.5) / IH * 20;
      if (inStar(X, Y, 5, 5, 3.2, 0)) return '#ffde00';
      for (const [px, py] of [[12, 2], [15, 5], [15, 9], [12, 12]]) {  // malé hviezdy: krížik 3×3 bodov v oblúku, s medzerami
        if (Math.abs(x - px) + Math.abs(y - py) <= 1) return '#ffde00';
      }
      return '#de2910';
    }),
  };

  // ikonky akcií pri označenej stavbe (karty v paneli): odvolať, opraviť, šíp špecializácie
  const actDown = fromMap([
    '...KKKKK...',
    '...KLRRK...',
    '...KLRRK...',
    '...KLRRK...',
    '...KLRDK...',
    'KKKKLRDKKKK',
    '.KLRRRRRDK.',
    '..KLRRRDK..',
    '...KRRDK...',
    '....KDK....',
    '.....K.....',
  ], { K: '#1c140e', L: '#ffa890', R: '#e84838', D: '#a8261c' });
  const actRepair = fromMap([
    'KKKKKKKKKK',
    'KSWWSSSSDK',
    'KSSSSSSSDK',
    'KDDDDDDDDK',
    'KKKKBbKKKK',
    '...KBbK...',
    '...KBbK...',
    '...KBbK...',
    '...KBbK...',
    '...KBbK...',
    '...KKKK...',
  ], { K: '#1c140e', S: '#a8b0c0', W: '#f0f4fc', D: '#626a7c', B: '#c6a272', b: '#8a5a2a' });
  const arrow = col => fromMap([
    'KK.......K...',
    'KFK......KK..',
    '.KFKKKKKKKWK.',
    '..KFHHHHHHHWK',
    '.KFKKKKKKKWK.',
    'KFK......KK..',
    'KK.......K...',
  ], { K: '#1c140e', F: col, H: '#8a5a2a', W: '#e8ecf4' });
  const actSpec = { fire: arrow('#f89838'), rapid: arrow('#9cd45a'), sniper: arrow('#c8a0ff') };

  // hnedé tóny pre domček na mape
  const TABP = { L: '#c8a478', M: '#9a7650', S: '#6a4e34' };
  // domček na mape (menu) v rovnakom štýle ako záložky: len hnedé tóny, okno a dvere sú priehľadné
  const homeTab = fromMap([
    '......LM..LM..',
    '.....LMMS.LS..',
    '....LMMMMSLS..',
    '...LMMMMMMSS..',
    '..LMMMMMMMMS..',
    '.LMMMMMMMMMMS.',
    'LLLLLLLLLLLLLS',
    '.LMMMMMMMMMMS.',
    '.LM..MMMMMMMS.',
    '.LM..MMM...MS.',
    '.LMMMMMM...MS.',
    '.LMMMMMM...MS.',
    '.LMMMMMM...MS.',
    'SSSSSSSSSSSSSS',
  ], TABP);

  // nekonečná obrana: zlatá slučka nekonečna s obrysom
  const endless = fromMap([
    '..............',
    '..............',
    '..............',
    '..KKK....KKK..',
    '.KYYYK..KYYYK.',
    'KYOKKYKKYKKOYK',
    'KYK..KYYK..KYK',
    'KYK..KYYK..KYK',
    'KYOKKYKKYKKOYK',
    '.KYYYK..KYYYK.',
    '..KKK....KKK..',
    '..............',
    '..............',
    '..............',
  ], PAL);
  // prepínač mapy: papierová mapa s modrým a oranžovým územím; zapnutá námornícka mapa má papier zelený
  const MAP_ICON = [
    '..............',
    '.KKKKKKKKKKKK.',
    '.KPPPPPPPPPpK.',
    '.KPRRRPPPPPpK.',
    '.KPRRRRPPKPpK.',
    '.KPPRRRPPPPpK.',
    '.KPPPPPPBBPpK.',
    '.KPKPPPBBBBpK.',
    '.KPPPPBBBBPpK.',
    '.KPPPPPBBPPpK.',
    '.KPPPPPPPPPpK.',
    '.KppppppppppK.',
    '.KKKKKKKKKKKK.',
    '..............',
  ];
  const mapPaper = fromMap(MAP_ICON, { K: '#1c140e', P: '#ecdcb0', p: '#b89c68', R: '#ec9234', B: '#8cb6e2' });
  const mapPaperOn = fromMap(MAP_ICON, { K: '#1c140e', P: '#56923a', p: '#36662a', R: '#ec9234', B: '#8cb6e2' });

  // poradie jazykov v Nastaveniach; zatiaľ hrá len slovenčina, ostatné prídu s prekladom
  const langs = [
    { id: 'sk', name: 'Slovenčina', ready: true },
    { id: 'en', name: 'English' },
    { id: 'de', name: 'Deutsch' },
    { id: 'es', name: 'Español' },
    { id: 'ja', name: '日本語' },
    { id: 'it', name: 'Italiano' },
    { id: 'ko', name: '한국어' },
    { id: 'zh', name: '中文' },
  ];

  // papier a tyče zvitku sa pre rovnakú veľkosť kreslia len raz (menu sa otvára opakovane)
  const memo = fn => { const m = new Map(); return (...a) => { const k = a.join('x'); if (!m.has(k)) m.set(k, fn(...a)); return m.get(k); }; };
  return { scrollArt: scrollArtOk, pix, music, sound, plus, home, hall, trophy, star, coinsFine, flask, flaskS, flaskM: flaskArt(20, 26, 8.6), gem, gemS, gemL, gemPacks, starFine, swords, shieldDefend, chest, spellVolley, spellFire, spellFrost, spellBolt, spellHorn, spellShield, spellHeal, spellFirewall, spellTeleport, spellRage, spellRoar, spellAxe, spellTotem, spellPoison, spellHex, spellCharge, spellHide, spellFeast, spellCurse, spellGuard, spellDread, spellSwarm, spellDrain, spellUndying, spellReap, spellOath, spellBanner, spellSand, spellBless, spellWrath, spellStomp, spellStone, spellSink, spellEye, spellJudge, spellChain, spellGale, spellMoon, spellRebirth, spellRoots, spellThorns, spellGrasp, spellFan, spellSnare, spellHunt, spellCrag, spellRampart, spellSkin, spellBoiler, spellFist, spellMagnet, spellSnow, spellWard, spellBoulder, scrollPaper: memo(scrollPaper), scrollRod: memo(scrollRod), scrollTag, flags, langs,
    actDown, actRepair, actSpec, homeTab, tierStars, endless, mapPaper, mapPaperOn };
})();
