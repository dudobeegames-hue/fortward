'use strict';
// Fortward – procedurálne sprity budov (per-pixel tieňovanie, Bayer dithering, automatický obrys).

const ROOF_BLUE = ['#141c40', '#1c2c68', '#22337a', '#2c4ca0', '#3c64c8', '#5a86e8', '#88b4ff'].map(hexRGB);
const ROOF_RED = ['#2a0e0c', '#4a1612', '#6c2018', '#8c2c1c', '#b03c24', '#d05634', '#e87850'].map(hexRGB);
const ROOF_PURP = ['#1e0e30', '#341a52', '#4a2472', '#64349c', '#8048c0', '#a868e8', '#c8a0ff'].map(hexRGB);
const WOOD = ['#1e120a', '#3e2614', '#5a3a1e', '#6e4422', '#8a5a2e', '#a86c38', '#c48a50'].map(hexRGB);
const PLASTER = ['#6a6050', '#8a7e68', '#a89c84', '#c4b89e', '#ddd2b8', '#eee6cc'].map(hexRGB);
const GLOW = hexRGB('#fff070'), GLOW2 = hexRGB('#f89838'), DARKWIN = hexRGB('#2a1e14');
const STONE_DARK = ['#100f14', '#18181f', '#22222c', '#2e2e3a', '#3e3e4c', '#525262', '#686876', '#80808e'].map(hexRGB);
const STONE_WARM = ['#221c18', '#342b24', '#4a3e34', '#625244', '#7c6a58', '#988470', '#b49e88', '#d0bca4'].map(hexRGB); // pieskovec (úroveň 3)
const STONE_WHITE = ['#3e3e4c', '#5e5e6e', '#80808e', '#a0a0ac', '#bebec8', '#d8d8de', '#ececf0', '#ffffff'].map(hexRGB);
const IRON = hexRGB('#3a3a44'), RIVET = hexRGB('#a0a0aa'), GOLD = hexRGB('#f8d048'), GOLD2 = hexRGB('#b88420');
// úroveň 1 drevo, 2 kameň, 3 kameň s kovaním, 4 tmavý opevnený, 5 kráľovský biely so zlatom
const LVL_MAT = [null,
  { body: null, wood: true, roof: ROOF_RED, banner: null },
  { body: null, roof: ROOF_RED, banner: null },
  { body: STONE_WARM, roof: ROOF_BLUE, banner: '#e84838', iron: true, band: true, portcullis: true },
  { body: STONE_DARK, roof: ROOF_BLUE, banner: '#3c64c8', iron: true, studs: true },
  { body: STONE_WHITE, roof: ROOF_BLUE, banner: '#3c64c8', gold: true },
];
const matBody = lvl => LVL_MAT[lvl].body || RAMP.stone;

// Zo surového canvasu vyrobí sprite so zábleskom (biela) a siluetou.
function spriteFromCanvas(c, px) { return lazyVariants({ c, w: c.width, h: c.height, px }); } // záblesk a silueta až pri použití (sprites.js); px = pixely kresby (bez čítania z plátna)
// budova z PixelLabu (tools/pixellab2obj.py): jemná kresba – plátno v plnom rozlíšení, w a h v bodoch hry (polovica)
// anim: predvolene vejúce zástavy; 'fire' = plápolajúci plameň (ohnivá veža); 'ice' = ten istý plameň bledomodrý (ohnivá veža prepnutá na ľad);
// false = nič (hradby: špičky kolov by sa pokladali za žrde)
// inf = rasa nakazenej stavby (v moci roja): farba rasy fialová a vlajky jednotne fialové namiesto modrej či vlastných farieb
function artBuilding(art, i, anim, inf) {
  const rows = art.lv[i], c = document.createElement('canvas'); c.width = rows[0].length; c.height = rows.length;
  const x = c.getContext('2d'), id = x.createImageData(c.width, c.height), cols = art.pal.map(hexRGB);
  rows.forEach((r, y) => { for (let k = 0; k < r.length; k++) { if (r[k] === '.') continue; const col = cols[art.chars.indexOf(r[k])], o = (y * c.width + k) * 4; id.data[o] = col[0]; id.data[o + 1] = col[1]; id.data[o + 2] = col[2]; id.data[o + 3] = 255; } });
  if (inf && inf !== 'desert') infRecolor(id, inf, INF_BLD_RAMP); // púštne stavby sú celé zlaté: v moci roja len červené vlajky
  if (anim === 'ice') recolorFlame(id, ICE_RAMP, i < 4); // úrovne 1–4: aj žiara pod strechou a okná; na 5. je tá istá farba v zlatých ozdobách
  const frames = art.pennants && anim === 'ownFlag' ? pennantFrames(id, art.pennants[i] || [], inf ? INF_FLAG : null, art.pennantSize, !art.pennantKeep, art.pennantRamp) : anim === 'fire' ? fireFrames(id) : anim === 'orcFire' ? fireFrames(id, ORC_FIRE_RAMP) : anim === 'ice' ? fireFrames(id, ICE_RAMP) : anim === false ? null : flagFrames(id, inf ? INF_FLAG : anim !== 'ownFlag'); // zástavy sa prefarbia v id, preto pred vykreslením
  x.putImageData(id, 0, 0);
  return lazyVariants({ c, w: c.width / 2, h: c.height / 2, hd: true, frames, noShadow: frames && frames.noShadow, fps: anim === 'fire' || anim === 'ice' || anim === 'orcFire' ? 9 : 5, px: id, src: [art, i, anim] }); // px: pixely na záblesk a siluetu bez čítania z plátna
}

// rozsvietenie tyrkysovej žiary stavby (okná, runy, kryštál nemŕtvych) v jemnej mriežke kresby (pol bodu hry): svietiace body
// zjasnené do bielo-tyrkysovej a okolo nich žiara do vzdialenosti 3 jemných bodov, ktorá slabne; kreslí sa cez stavbu spôsobom 'lighter'
// seed = [x, y] bod žiariaceho zeleného semena (koreňová veža elfov): svieti celé semeno a svetlozelené okná, lístky nie
const LIT_CYAN = [[0xee, 0xff, 0xff], [0x77, 0xff, 0xff], [0x33, 0xdd, 0xdd]], LIT_GREEN = [[0xd8, 0xff, 0xa8], [0xa8, 0xff, 0x78], [0x58, 0xd0, 0x40]];
// test(h, s, v, y) = vlastné pravidlo, ktoré body svietia; cols = vlastné farby žiary (jadro, vnútorná, vonkajšia)
const LIT_MOLTEN = [[0xff, 0xf8, 0xc8], [0xff, 0xb8, 0x40], [0xe8, 0x70, 0x18]], LIT_VIOLET = [[0xf4, 0xea, 0xff], [0xb8, 0x88, 0xff], [0x7a, 0x48, 0xc8]]; // roztavený kov a runy trpaslíkov
const LIT_GOLD = [[0xff, 0xfb, 0xd8], [0xff, 0xe0, 0x78], [0xe0, 0xa0, 0x30]];
function litOverlay(spr, seed, test, cols) {
  const id = spr.px, W = id.width, H = id.height, a = id.data, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), o = x.createImageData(W, H), d = o.data, lit = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) { if (!a[i * 4 + 3]) continue; const [h, s, v] = rgbHSV(a[i * 4], a[i * 4 + 1], a[i * 4 + 2]); if (test ? test(h, s, v, (i / W) | 0) : seed ? h >= 70 && h <= 110 && s < 0.5 && v >= 0.8 : h >= 165 && h <= 195 && s >= 0.35 && v >= 0.45) lit[i] = 1; }
  if (seed) for (const q = [seed[1] * W + seed[0]], was = new Set(q); q.length;) { // celé semeno: zelené body spojené s jeho stredom
    const i = q.pop(), [h, s] = rgbHSV(a[i * 4], a[i * 4 + 1], a[i * 4 + 2]); if (!a[i * 4 + 3] || h < 70 || h > 135 || s < 0.2) continue; lit[i] = 1;
    for (const n of [i - 1, i + 1, i - W, i + W]) if (n >= 0 && n < W * H && !was.has(n)) { was.add(n); q.push(n); }
  }
  const dist = new Float32Array(W * H).fill(99), R = 3;
  for (let i = 0; i < W * H; i++) if (lit[i]) {
    const px = i % W, py = (i / W) | 0;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const qx = px + dx, qy = py + dy; if (qx < 0 || qy < 0 || qx >= W || qy >= H) continue; const k = qy * W + qx, dd = Math.max(Math.abs(dx), Math.abs(dy)) + (dx && dy ? 0.4 : 0); if (dd < dist[k]) dist[k] = dd; }
  }
  for (let i = 0; i < W * H; i++) {
    const dd = lit[i] ? 0 : dist[i]; if (dd > R + 0.5) continue;
    const al = dd === 0 ? 255 : dd <= 1 ? 190 : dd <= 2 ? 110 : 50; // jadro, vnútorná a vonkajšia žiara (v jemných bodoch)
    const col = (cols || (seed ? LIT_GREEN : LIT_CYAN))[dd === 0 ? 0 : dd <= 1 ? 1 : 2];
    d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = al;
  }
  x.putImageData(o, 0, 0);
  return { c, w: spr.w, h: spr.h };
}

// Vejúce zástavy: v hornej tretine kresby nájde žrde (zvislý pás široký 1–3 px, nad ktorým je látka širšia ako žrď)
// a látku pri nich; látku prefarbí na modrú zástavu hradu (FLAG_BLUE, tmavý obrys ostáva) a vráti 4 snímky,
// v ktorých sa látka vlní (pri žrdi pevná, ku koncu o 1 px hore a dole), alebo null
const FLAG_BLUE = [0x3c, 0x64, 0xc8]; // farba zástavy na hrade z PixelLabu
function flagFrames(id, recolor = true) { // recolor = true: modrá FLAG_BLUE, alebo vlastná farba [r, g, b] (nakazené stavby)
  const flagCol = recolor === true ? FLAG_BLUE : recolor; // recolor = false: zástava si nechá farby z kresby (orkská oranžová s pruhmi)
  const w = id.width, h = id.height, d = id.data, A = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0;
  const run = (x, y) => { let a = x, b = x; while (A(a - 1, y)) a--; while (A(b + 1, y)) b++; return [a, b]; };
  const narrow = (x, y) => { if (!A(x, y)) return false; const [a, b] = run(x, y); return b - a <= 2; }; // žrď široká najviac 3 px
  const flags = [], used = new Set();
  for (let y = 1; y < h * 0.35; y++) for (let x = 0; x < w; x++) {
    if (used.has(x) || !narrow(x, y) || !narrow(x, y + 1) || !A(x, y - 1)) continue;
    const wide = yy => { if (!A(x, yy)) return false; const [ra, rb] = run(x, yy); return rb - ra >= 3; };
    if (!wide(y - 1) && !(y > 1 && A(x, y - 1) && wide(y - 2))) continue; // tesne nad žrďou (najviac o riadok vyššie) musí byť látka
    const [pa, pb] = run(x, y), cloth = new Map(), stack = [];
    for (let k = pa; k <= pb; k++) used.add(k);
    for (let yy = 0; yy < y; yy++) for (const sx of [pa - 1, pb + 1]) if (A(sx, yy) && (A(pa, yy) || A(pb, yy))) stack.push([sx, yy]);
    while (stack.length && cloth.size <= 160) {
      const [cx, cy] = stack.pop(), key = cy * w + cx;
      if (cloth.has(key) || !A(cx, cy) || (cx >= pa && cx <= pb) || cy >= y + 4) continue;
      cloth.set(key, [cx, cy]);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) stack.push([cx + dx, cy + dy]); // aj šikmo (odtrhnutý cíp látky)
    }
    if (cloth.size < 6 || cloth.size > 160) continue;
    const px = [...cloth.values()], ext = i => Math.max(...px.map(p => p[i])) - Math.min(...px.map(p => p[i]));
    if (ext(0) < 3 || ext(0) < ext(1)) continue; // zástava je širšia ako vyššia
    const nr = px.filter(p => p[0] > pb).length, right = nr * 2 > px.length;
    if (Math.max(nr, px.length - nr) < px.length * 0.8) continue; // zástava visí na jednu stranu (súmerná guľa na špici nie)
    const pole = []; // žrď: stĺpce pa–pb od vrchu kresby nadol, kým je úzka (pod ňou už strecha či múr)
    let yb = y; while (yb + 1 < h && narrow(x, yb + 1)) yb++;
    for (let yy = 0; yy <= yb; yy++) for (let k = pa; k <= pb; k++) if (A(k, yy) && !cloth.has(yy * w + k)) pole.push(yy * w + k);
    flags.push({ px, edge: right ? pb : pa, pole });
  }
  if (!flags.length) return null;
  // kópie nájdených zástav (brána zboku: spodná zástava visí pred strechou zadnej vežičky, žrď nevidno) – rovnaké pixely
  // látky inde v kresbe; pri vlnení sa uvoľnený pixel doplní farbou spod látky (strecha), nie dierou
  const rgba = (x, y) => d.slice((y * w + x) * 4, (y * w + x) * 4 + 4).join(',');
  const taken = new Set(); for (const fl of flags) for (const [cx, cy] of fl.px) taken.add(cy * w + cx);
  for (const fl of flags.slice()) {
    const mx = Math.min(...fl.px.map(p => p[0])), my = Math.min(...fl.px.map(p => p[1]));
    const tpl = fl.px.map(([cx, cy]) => [cx - mx, cy - my, rgba(cx, cy)]);
    const tw = Math.max(...tpl.map(t => t[0])), th = Math.max(...tpl.map(t => t[1]));
    for (let oy = 0; oy + th < h; oy++) for (let ox = 0; ox + tw < w; ox++) {
      if (!tpl.every(([dx, dy, c]) => A(ox + dx, oy + dy) && rgba(ox + dx, oy + dy) === c)) continue;
      if (tpl.some(([dx, dy]) => taken.has((oy + dy) * w + ox + dx))) continue; // tá istá či už nájdená zástava
      const px = tpl.map(([dx, dy]) => [ox + dx, oy + dy]);
      for (const [cx, cy] of px) taken.add(cy * w + cx);
      flags.push({ px, edge: fl.edge - mx + ox, pole: [], fill: true });
    }
  }
  const noShadow = new Set(); // zástavy a žrde nevrhajú tieň: zástava veje, statický tieň by s ňou nesedel
  for (const fl of flags) { for (const [cx, cy] of fl.px) noShadow.add(cy * w + cx); for (const k of fl.pole) noShadow.add(k); }
  for (const fl of flags) for (const [cx, cy] of fl.px) { // jednotná farba zástav: všetko okrem takmer čierneho obrysu
    const k = (cy * w + cx) * 4;
    if (flagCol && Math.max(d[k], d[k + 1], d[k + 2]) >= 0x48) d.set(flagCol, k);
  }
  const frames = [0, 1, 2, 3].map(f => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const out = new ImageData(new Uint8ClampedArray(d), w, h), o = out.data;
    for (const fl of flags) {
      const moved = fl.px.map(([cx, cy]) => { const k = (cy * w + cx) * 4, dist = Math.abs(cx - fl.edge); return [cx, cy + Math.round(Math.sin(f * Math.PI / 2 - dist * 0.7) * Math.min(1, dist / 3)), d.slice(k, k + 4)]; });
      const inCloth = new Set(fl.px.map(([cx, cy]) => cy * w + cx));
      for (const [cx, cy] of fl.px) { // uvoľnené miesto: priehľadné, pri kópii pred strechou farba pixelu pod látkou
        const k = (cy * w + cx) * 4, below = fl.fill && cy + 1 < h && !inCloth.has((cy + 1) * w + cx) && d[k + w * 4 + 3] ? (cy + 1) * w + cx : -1;
        if (below >= 0) o.set(d.slice(below * 4, below * 4 + 4), k); else o[k + 3] = 0;
      }
      for (const [cx, cy, col] of moved) if (cy >= 0 && cy < h) o.set(col, (cy * w + cx) * 4);
    }
    c.getContext('2d').putImageData(out, 0, 0);
    return c;
  });
  frames.noShadow = noShadow;
  return frames;
}
// trojuholníkové zástavy (púštny chrám): nakreslené zástavy z PixelLabu sa zmažú a na ich žrdiach veje väčšia zástavka v 4 snímkach.
// spots: [x, y, smer] v pixeloch kresby (vrch žrde, smer 1 = doprava, -1 = doľava); col = farba nakazenej stavby (inak zlatá)
const PENNANT_GOLD = ['#2a1a0e', '#8a6a1a', '#d8a830', '#f0c848', '#fff2b0'].map(hexRGB);
const PENNANT_ELF = ['#1e3a22', '#2e5a30', '#58a848', '#90d468', '#d8f0b8'].map(hexRGB); // elfovia: svetlá zelená, aby nesplývala s trávou a strechou
const PENNANT_NORDIC = ['#24143e', '#4a2a80', '#7a48c8', '#a878ee', '#dcc4ff'].map(hexRGB); // trpaslíci: fialová
function pennantFrames(id, spots, col, size, erase = true, own = PENNANT_GOLD) { // own = vlastná farba rasy (tmavý obrys → svetlý okraj) // erase = false: žrde sú holé (nie je čo zmazať) // size = [dĺžka, výška] zástavky (predvolene 11 × 6, veže menšie)
  const w = id.width, h = id.height, d = id.data, [L, H] = size || [11, 6];
  const ramp = col ? [PENNANT_GOLD[0], col.map(v => v * 0.6 | 0), col, col.map(v => Math.min(255, v * 1.25 | 0)), col.map(v => Math.min(255, v * 1.5 | 0))] : own;
  if (erase) for (const [px, py, dir] of spots) for (let yy = py; yy < py + 6; yy++) for (let k = -7; k <= 7; k++) { const x = px + k; if (!k) continue; if (x >= 0 && x < w && yy >= 0 && yy < h) d[(yy * w + x) * 4 + 3] = 0; } // pôvodná látka preč z oboch strán žrde (PixelLab ju mal aj doľava, všetky zástavy vejú doprava)
  const noShadow = new Set();
  const frames = [0, 1, 2, 3].map(f => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const out = new ImageData(new Uint8ClampedArray(d), w, h), o = out.data, fill = new Map();
    for (const [px, py, dir] of spots) {
      for (let k = 1; k <= L; k++) {
        const t = k / L, half = (H / 2) * (1 - t * 0.92), dy = Math.sin(f * Math.PI / 2 - k * 0.55) * 1.6 * t, cy = py + H / 2 + dy;
        const y0 = Math.round(cy - half), y1 = Math.max(y0, Math.round(cy + half) - 1), x = px + dir * k;
        for (let y = y0; y <= y1; y++) fill.set(y * w + x, y === y0 ? 4 : y === y1 && y1 > y0 ? 1 : (k + f) % 4 === 0 ? 3 : 2); // svetlý horný okraj, tmavší spodok, vlna svetla
      }
    }
    const put = (k, ci) => { if (k >= 0 && k < w * h) { o.set(ramp[ci], k * 4); o[k * 4 + 3] = 255; noShadow.add(k); } };
    for (const k of fill.keys()) for (const n of [k - 1, k + 1, k - w, k + w]) if (!fill.has(n) && Math.abs((n % w) - (k % w)) <= 1) put(n, 0); // obrys
    for (const [k, ci] of fill) put(k, ci);
    c.getContext('2d').putImageData(out, 0, 0);
    return c;
  });
  frames.noShadow = noShadow;
  return frames;
}
// vrcholy holých žrdí v kresbe (riadky znakov): stĺpec, ktorý je zhora aspoň 6 riadkov úzky (1–2 px, okolo prázdno); vráti [x, y, 1] pre zástavku
function poleTops(rows, len = 6) { // žrď = zhora aspoň 6 riadkov úzky výbežok (1–3 px); zástavka sa pripne na jej pravý okraj tri riadky pod vrcholom
  const h = rows.length, w = rows[0].length, on = (x, y) => x >= 0 && x < w && y >= 0 && y < h && rows[y][x] !== '.', out = [];
  const run = (x, y) => { let a = x, b = x; while (on(a - 1, y)) a--; while (on(b + 1, y)) b++; return [a, b]; };
  for (let y = 0; y < h - len; y++) for (let x = 0; x < w; x++) {
    if (!on(x, y) || on(x, y - 1) || on(x - 1, y)) continue; // ľavý horný bod výbežku
    let ok = true, [a, b] = run(x, y);
    for (let k = 0; k < len && ok; k++) { const yy = y + k, c = on(x, yy) ? run(x, yy) : on(b, yy) ? run(b, yy) : null; ok = !!c && c[1] - c[0] <= 2; if (c) [a, b] = c; }
    if (!ok || (y > 0 && [...Array(b - a + 1)].some((_, q) => on(a + q, y - 1)))) continue;
    if (out.some(p => Math.abs(p[0] - b) < 4)) continue;
    out.push([b, y, 1]);
  }
  return out;
}
// Plápolajúci plameň: pixely v 4 farbách ohňa v hornej tretine kresby; v každej snímke niektoré stĺpce plameňa
// vyskočia o 1 px vyššie a farby sa o stupeň zosvetlia či stmavia (podľa náhody pevnej pre snímku)
const FIRE_RAMP = ['#fff3b0', '#ffc83c', '#ff8a1e', '#c83c10'].map(hexRGB);
const ORC_FIRE_RAMP = ['#fff070', '#f89838', '#e87818', '#d83818'].map(hexRGB); // plameň orkského ohnivého totemu z PixelLabu
const ICE_RAMP = ['#f4fcff', '#c4ecff', '#80c8f0', '#3c86c8'].map(hexRGB); // ľadový plameň: tie isté 4 stupne jasu ako oheň
// prefarbí plameň (farby FIRE_RAMP v hornej tretine kresby, pri full v celej kresbe) na inú štvoricu farieb
function recolorFlame(id, ramp, full) {
  const d = id.data, lim = (full ? id.height : Math.floor(id.height * 0.35)) * id.width * 4, top = Math.floor(id.height * 0.12) * id.width * 4;
  for (let k = 0; k < lim; k += 4) {
    if (!d[k + 3]) continue;
    const i = FIRE_RAMP.findIndex(c => c[0] === d[k] && c[1] === d[k + 1] && c[2] === d[k + 2]);
    if (i >= 0) d.set(ramp[i], k);
    else if (k < top) { const j = FLAME_EDGE.findIndex(c => c[0] === d[k] && c[1] === d[k + 1] && c[2] === d[k + 2]); if (j >= 0) d.set(ramp[j + 1], k); } // okraj malého plameňa nad strechou
  }
}
const FLAME_EDGE = ['#e87850', '#d05634', '#b03c24'].map(hexRGB); // farby strechy, ktorými PixelLab dokreslil okraj plamienka (úrovne 1–2)
function fireFrames(id, ramp = FIRE_RAMP, full) { // full: oheň kdekoľvek v kresbe (horiaca jama), inak len v hornej tretine (veže)
  const w = id.width, h = id.height, d = id.data, lim = full ? h : Math.floor(h * 0.35);
  const lvl = (x, y) => { const k = (y * w + x) * 4; return d[k + 3] ? ramp.findIndex(c => c[0] === d[k] && c[1] === d[k + 1] && c[2] === d[k + 2]) : -1; };
  const cols = new Map(); // stĺpec -> riadky plameňa (zhora)
  for (let y = 0; y < lim; y++) for (let x = 0; x < w; x++) if (lvl(x, y) >= 0) { if (!cols.has(x)) cols.set(x, []); cols.get(x).push(y); }
  if (cols.size < 3) return null;
  const rnd = (a, b, f) => { const v = Math.sin(a * 12.9898 + b * 78.233 + f * 37.719) * 43758.5453; return v - Math.floor(v); };
  return [0, 1, 2, 3].map(f => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const out = new ImageData(new Uint8ClampedArray(d), w, h), o = out.data;
    const put = (x, y, li) => o.set(ramp[Math.max(0, Math.min(3, li))].concat(255), (y * w + x) * 4);
    for (const [x, ys] of cols) {
      for (const y of ys) put(x, y, lvl(x, y) + (rnd(x, y, f) < 0.3 ? -1 : rnd(x, y, f) > 0.75 ? 1 : 0)); // farba plápolá
      const top = ys[0];
      if (top > 0 && rnd(x, 0, f) < 0.35 && !d[((top - 1) * w + x) * 4 + 3]) put(x, top - 1, Math.min(3, lvl(x, top) + 1)); // jazyk plameňa o px vyššie
    }
    c.getContext('2d').putImageData(out, 0, 0);
    return c;
  });
}
// plátno budovy v čase t (vejúce zástavy, plameň; seed rozhodí fázu medzi budovami)
// nakazená kópia stavby z PixelLabu (z tej istej kresby, s fialovými vlajkami); iné stavby ostanú (prefarbí ich infectCanvas)
function infectBldSpr(spr, race) {
  if (!spr || !spr.src) return spr;
  const m = spr._inf || (spr._inf = {});
  return m[race] || (m[race] = Object.assign(artBuilding(spr.src[0], spr.src[1], spr.src[2], race), spr.fps ? { fps: spr.fps } : {}));
}
const bldCanvas = (spr, t, seed) => spr.frames ? spr.frames[Math.floor(t * spr.fps + (seed || 0)) & 3] : spr.c;

// Maliar: vrstvy farieb do bufferu, na konci obrys K okolo siluety.
function painter(w, h) {
  const px = new Array(w * h).fill(null);
  return {
    w, h,
    set(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < w && y < h && c) px[y * w + x] = c; },
    get(x, y) { return (x >= 0 && y >= 0 && x < w && y < h) ? px[y * w + x] : null; },
    shade(x, y, ramp, v) { this.set(x, y, pickRamp(ramp, v, x, y)); },
    finish(outline = true) {
      const K = hexRGB(PAL.K);
      const out = px.slice();
      if (outline) {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (px[y * w + x]) continue;
          if ((x > 0 && px[y * w + x - 1]) || (x < w - 1 && px[y * w + x + 1]) || (y > 0 && px[(y - 1) * w + x]) || (y < h - 1 && px[(y + 1) * w + x])) out[y * w + x] = K;
        }
      }
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const cx = c.getContext('2d'), id = cx.createImageData(w, h);
      out.forEach((col, i) => { if (!col) return; id.data[i * 4] = col[0]; id.data[i * 4 + 1] = col[1]; id.data[i * 4 + 2] = col[2]; id.data[i * 4 + 3] = 255; });
      cx.putImageData(id, 0, 0);
      return spriteFromCanvas(c, id);
    },
  };
}

// Valcová kamenná veža (telo). cx, x0..x1, y0..y1
function paintTowerBody(p, x0, x1, y0, y1, seed, ramp) {
  ramp = ramp || RAMP.stone;
  const cx = (x0 + x1) / 2, r = (x1 - x0) / 2 + 0.5;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const nx = (x - cx) / r;
    const course = Math.floor((y - y0) / 4), off = (course % 2) * 3;
    let v = 0.62 - nx * 0.32 - Math.abs(nx) * 0.08 + (hash2(Math.floor((x + off) / 5), course, seed) - 0.5) * 0.18;
    if ((y - y0) % 4 === 3 || (x + off) % 5 === 4) v -= 0.3;
    if (y > y1 - 2) v -= 0.12;
    p.shade(x, y, ramp, v);
  }
}
// drevené telo (zvislé brvná)
function paintWoodBody(p, x0, x1, y0, y1) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const lx = (x - x0) % 3;
    let v = [0.72, 0.52, 0.28][lx] - (x - x0) / (x1 - x0 + 1) * 0.15 + (hash2(x, y, 7) - 0.5) * 0.08;
    if ((y - y0) % 7 === 3) v = 0.12; // previazanie
    p.shade(x, y, WOOD, v);
  }
}
// železný pás s nitmi
function paintBand(p, x0, x1, y) {
  for (let x = x0; x <= x1; x++) { p.set(x, y, IRON); p.set(x, y + 1, IRON); if ((x - x0) % 3 === 1) p.set(x, y, RIVET); }
}
// visiaca zástava
function paintBanner(p, x0, y0, w, h, col) {
  const c = hexRGB(col), dk = hexRGB('#1c140e');
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    if (y === y0 + h - 1 && (x - x0) % 2 === 1) continue; // zúbkovaný spodok
    p.set(x, y, x === x0 ? hexRGB('#ffffff') : c);
  }
  p.set(x0 + (w >> 1), y0 + 2, GOLD);
  for (let x = x0 - 1; x <= x0 + w; x++) p.set(x, y0 - 1, dk === dk ? hexRGB('#6e4422') : dk);
}
// Cimburie (horná plošina s zubami). Zuby navrchu, pod nimi pás.
function paintParapet(p, x0, x1, y0, y1, ramp, lvl) {
  ramp = ramp || RAMP.stone;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const ry = y - y0;
    const tooth = ((x - x0) % 4) < 2;
    if (ry < 2 && !tooth) continue;
    let v = ry === 0 || (ry === 2 && !tooth) ? 0.86 : 0.55 - (x - x0) / (x1 - x0) * 0.25;
    if (y === y1) v = 0.2;
    p.shade(x, y, ramp, v);
    if (lvl >= 4 && ry === 0 && tooth) p.set(x, y, lvl === 5 ? GOLD : RIVET); // kovové / zlaté hroty zubov
  }
}
// Kužeľová strecha
function paintCone(p, cx, yTop, yBot, rBase, ramp) {
  for (let y = yTop; y <= yBot; y++) {
    const hw = (y - yTop + 1) / (yBot - yTop + 1) * rBase;
    for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
      const nx = (x - cx) / Math.max(1, hw);
      if (Math.abs(nx) > 1.02) continue;
      let v = 0.62 - nx * 0.38 + ((y - yTop) % 3 === 2 ? -0.18 : 0);
      if (y === yBot) v -= 0.2;
      p.shade(x, y, ramp, v);
    }
  }
}

// ---- Radnica (presne 3x3 políčka = 48 px široká, sprite 50x56) – 5 úrovní vzhľadu ----
function makeHall(lvl) {
  lvl = lvl || 3;
  const M = LVL_MAT[lvl], body = matBody(lvl);
  const p = painter(50, 56);
  // hlavná budova
  for (let y = 22; y <= 54; y++) for (let x = 11; x <= 38; x++) {
    if (M.wood) {
      const lx = (x - 11) % 3;
      let v = [0.7, 0.5, 0.3][lx] - (x - 11) / 27 * 0.15 + (hash2(x, y, 52) - 0.5) * 0.06;
      if ((y - 22) % 8 === 7) v = 0.12;
      p.shade(x, y, WOOD, v); continue;
    }
    const course = Math.floor((y - 22) / 4), off = (course % 2) * 4;
    let v = 0.6 - (x - 11) / 27 * 0.2 + (hash2(Math.floor((x + off) / 8), course, 51) - 0.5) * 0.2;
    if ((y - 22) % 4 === 3 || (x + off) % 8 === 7) v -= 0.28;
    if (y > 52) v -= 0.15;
    p.shade(x, y, body, v);
  }
  if (M.iron) paintBand(p, 11, 38, 37);
  if (M.gold) for (let x = 11; x <= 38; x++) p.set(x, 24, x % 2 ? GOLD : GOLD2);
  // sedlová strecha
  for (let y = 6; y <= 23; y++) {
    const hw = (y - 5) / 18 * 15;
    for (let x = Math.floor(24.5 - hw); x <= Math.ceil(24.5 + hw); x++) {
      const nx = (x - 24.5) / Math.max(1, hw);
      if (Math.abs(nx) > 1.03) continue;
      let v = 0.58 - nx * 0.3 + ((y - 6) % 3 === 2 ? -0.2 : 0) + ((x + (Math.floor((y - 6) / 3) % 2) * 2) % 4 === 0 ? -0.08 : 0);
      if (y === 23) { if (M.gold) { p.set(x, y, x % 2 ? GOLD : GOLD2); continue; } v = 0.08; }
      p.shade(x, y, M.roof, v);
    }
  }
  // vikier
  for (let y = 13; y <= 18; y++) for (let x = 22; x <= 27; x++) M.wood ? p.shade(x, y, WOOD, y === 13 ? 0.75 : 0.5) : p.shade(x, y, body, y === 13 ? 0.85 : 0.6);
  for (let y = 14; y <= 17; y++) for (let x = 24; x <= 25; x++) p.set(x, y, y < 16 ? GLOW : GLOW2);
  // brána
  for (let y = 40; y <= 54; y++) for (let x = 19; x <= 30; x++) {
    const dx = x - 24.5, top = 40 + (Math.abs(dx) > 4 ? 2 : Math.abs(dx) > 2 ? 1 : 0);
    if (y < top) continue;
    if (Math.abs(dx) > 5 || y === top) { p.set(x, y, M.gold && y === top ? GOLD : hexRGB('#1c140e')); continue; }
    let v = (M.wood ? 0.32 : 0.5) - dx * 0.04 + (x % 3 === 0 ? -0.2 : 0); // drevená radnica: vráta tmavšie ako steny
    if (y === 46 || y === 50) { if (lvl >= 3) { p.set(x, y, IRON); continue; } v = 0.08; }
    p.shade(x, y, WOOD, v);
  }
  p.set(27, 48, GOLD);
  // okná
  for (const [wx, wy] of [[14, 29], [33, 29]]) {
    for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) p.set(wx + x, wy + y, y === 0 || x === 0 ? DARKWIN : (y < 3 ? GLOW : GLOW2));
  }
  // zástavy na čele (úroveň 4 a 5)
  if (M.banner && lvl >= 4) { paintBanner(p, 13, 39, 4, 8, M.banner); paintBanner(p, 33, 39, 4, 8, M.banner); }
  // bočné veže
  for (const tx of [1, 36]) {
    if (M.wood) {
      paintWoodBody(p, tx + 1, tx + 11, 20, 54);
      for (let x = tx; x <= tx + 12; x++) for (let y = 16; y <= 20; y++) { // drevený ochoz s hrotmi
        if (y < 18 && (x - tx) % 3 !== 1) continue;
        p.shade(x, y, WOOD, y === 16 ? 0.8 : y === 20 ? 0.15 : 0.55);
      }
    } else {
      paintTowerBody(p, tx + 1, tx + 11, 20, 54, 60 + tx, body);
      paintParapet(p, tx, tx + 12, 16, 21, body, lvl);
      if (M.iron) paintBand(p, tx + 1, tx + 11, 44);
    }
    paintCone(p, tx + 6, 2, 15, 7, M.roof);
    if (M.gold) for (let x = tx + 1; x <= tx + 11; x++) p.set(x, 15, x % 2 ? GOLD : GOLD2);
    for (let y = 0; y < 4; y++) p.set(tx + 6, 28 + y, y === 0 ? DARKWIN : GLOW2);
  }
  // stožiare vlajok; na úrovni 5 zlatá koruna na streche
  for (const tx of [7, 42]) for (let y = 0; y < 3; y++) p.set(tx, y, hexRGB('#4a4e60'));
  if (M.gold) { for (const [cx, cy] of [[23, 3], [25, 2], [27, 3]]) { p.set(cx, cy, GOLD); p.set(cx, cy + 1, GOLD); } for (let x = 23; x <= 27; x++) p.set(x, 5, GOLD2); }
  return p.finish();
}

// ---- Strážna veža s lukostrelcom – 5 úrovní (1 drevená strážnica … 5 kráľovská veža) ----
function paintArcherTop(p, ox, oy) {
  const arch = DEF_ARCHER;
  for (let y = 0; y < 9; y++) for (let x = 0; x < arch[y].length; x++) {
    const ch = arch[y][x];
    if (ch !== '.' && ch !== 'K') p.set(x + ox, y + oy, hexRGB(PAL[ch]));
  }
}
function makeArcherTower(lvl) {
  lvl = lvl || 2;
  const M = LVL_MAT[lvl];
  if (M.wood) { // drevená strážnica na nohách
    const p = painter(18, 32);
    for (const lx of [3, 14]) for (let y = 12; y <= 30; y++) p.shade(lx, y, WOOD, lx === 3 ? 0.65 : 0.38);
    for (const lx of [6, 11]) for (let y = 12; y <= 30; y++) p.shade(lx, y, WOOD, 0.45);
    pLine(p, 4, 15, 13, 23, (x, y) => p.shade(x, y, WOOD, 0.5));
    pLine(p, 13, 15, 4, 23, (x, y) => p.shade(x, y, WOOD, 0.4));
    pLine(p, 4, 23, 13, 30, (x, y) => p.shade(x, y, WOOD, 0.5));
    paintArcherTop(p, 2, 1);
    for (let y = 8; y <= 12; y++) for (let x = 1; x <= 16; x++) { // plošina so zábradlím
      if (y < 10 && (x - 1) % 3 !== 0 && y !== 8) continue;
      p.shade(x, y, WOOD, y === 8 ? 0.8 : y === 12 ? 0.15 : 0.55 - (x - 1) * 0.015);
    }
    return p.finish();
  }
  const h = [0, 0, 34, 36, 38, 40][lvl], body = matBody(lvl);
  const p = painter(18, h);
  const top = h - 34; // vyššie úrovne majú dlhšie telo
  const bx0 = lvl >= 4 ? 2 : 3, bx1 = lvl >= 4 ? 15 : 14;
  paintTowerBody(p, 3, 14, 12, h - 2, 71, body);
  if (lvl >= 4) for (let y = h - 6; y <= h - 2; y++) { p.shade(2, y, body, 0.7); p.shade(15, y, body, 0.25); } // rozšírená päta
  for (let y = 18 + top; y <= 21 + top; y++) { p.set(8, y, DARKWIN); p.set(9, y, DARKWIN); }
  for (let y = h - 8; y <= h - 2; y++) for (let x = 7; x <= 10; x++) p.shade(x, y, WOOD, y === h - 8 ? 0.2 : 0.45 - (x - 7) * 0.05);
  if (M.iron) paintBand(p, 3, 14, 15 + top);
  if (M.gold) for (let x = 3; x <= 14; x++) p.set(x, 14, x % 2 ? GOLD : GOLD2);
  if (M.banner) paintBanner(p, 11, 17 + top, 3, 7 + (lvl >= 4 ? 2 : 0), M.banner);
  paintArcherTop(p, 2, 1);
  paintParapet(p, 1, 16, 8, 13, body, lvl);
  return p.finish();
}

// ---- Veža mága – 5 úrovní ----
function makeMageTower(lvl) {
  lvl = lvl || 2;
  const M = LVL_MAT[lvl], body = matBody(lvl);
  const h = [0, 34, 40, 42, 44, 46][lvl], cone = lvl >= 4 ? 17 : 15;
  const p = painter(18, h);
  const y0 = h - 22; // začiatok tela
  if (M.wood) paintWoodBody(p, 3, 14, y0, h - 2);
  else paintTowerBody(p, 3, 14, y0, h - 2, 81, body);
  for (let y = 0; y < 5; y++) for (let x = 0; x < 2; x++) p.set(8 + x, y0 + 6 + y, y === 0 ? DARKWIN : hexRGB('#c8a0ff'));
  for (let y = h - 8; y <= h - 2; y++) for (let x = 7; x <= 10; x++) p.shade(x, y, WOOD, y === h - 8 ? 0.2 : 0.45);
  if (lvl >= 3) for (let x = 3; x <= 14; x++) p.set(x, y0 + 13, (x % 3 === 0) ? hexRGB('#e0b8ff') : hexRGB('#64349c')); // runový pás
  if (M.gold) { for (let x = 3; x <= 14; x++) { p.set(x, y0 + 1, x % 2 ? GOLD : GOLD2); p.set(x, h - 10, x % 2 ? GOLD : GOLD2); } }
  if (M.wood) for (let x = 1; x <= 16; x++) for (let y = y0 - 4; y <= y0 + 1; y++) p.shade(x, y, WOOD, y === y0 - 4 ? 0.75 : y === y0 + 1 ? 0.15 : 0.5);
  else paintParapet(p, 1, 16, y0 - 4, y0 + 1, body, lvl);
  const coneTop = y0 - 4 - cone + 1;
  paintCone(p, 8.5, Math.max(3, coneTop), y0 - 3, lvl >= 4 ? 9 : 8, ROOF_PURP);
  if (lvl >= 4) for (const [sx, sy] of [[7, y0 - 10], [10, y0 - 7], [8, y0 - 14]]) p.set(sx, sy, GLOW); // hviezdičky na streche
  const tip = Math.max(3, coneTop);
  p.set(8, tip - 2, GLOW); p.set(9, tip - 2, GLOW); p.set(8, tip - 1, GLOW2); p.set(9, tip - 1, GLOW);
  return p.finish();
}

// ---- Ľadová veža – štíhla veža s ľadovou strechou a žiariacim kryštálom navrchu, 5 úrovní ----
const ROOF_ICE = ['#0e2030', '#163450', '#1e4c70', '#2c6a94', '#4890bc', '#78bce0', '#b8e8ff'].map(hexRGB);
const ICE_HI = hexRGB('#e8f8ff'), ICE_MID = hexRGB('#88d0f0'), ICE_DK = hexRGB('#3c88b8');
function makeIceTower(lvl) {
  lvl = lvl || 2;
  const M = LVL_MAT[lvl], body = matBody(lvl);
  const h = [0, 42, 44, 46, 48, 50][lvl];
  const p = painter(18, h);
  const y0 = h - 22;
  if (M.wood) paintWoodBody(p, 3, 14, y0, h - 2);
  else paintTowerBody(p, 3, 14, y0, h - 2, 91, body);
  for (let y = 0; y < 5; y++) for (let x = 0; x < 2; x++) p.set(8 + x, y0 + 6 + y, y === 0 ? DARKWIN : ICE_MID); // okno svieti na modro
  for (let y = h - 8; y <= h - 2; y++) for (let x = 7; x <= 10; x++) p.shade(x, y, WOOD, y === h - 8 ? 0.2 : 0.45);
  if (lvl >= 3) for (let x = 3; x <= 14; x++) p.set(x, y0 + 13, x % 3 === 0 ? ICE_HI : ICE_DK); // ľadový pás
  if (M.gold) for (let x = 3; x <= 14; x++) { p.set(x, y0 + 1, x % 2 ? GOLD : GOLD2); p.set(x, h - 10, x % 2 ? GOLD : GOLD2); }
  if (M.wood) for (let x = 1; x <= 16; x++) for (let y = y0 - 4; y <= y0 + 1; y++) p.shade(x, y, WOOD, y === y0 - 4 ? 0.75 : y === y0 + 1 ? 0.15 : 0.5);
  else paintParapet(p, 1, 16, y0 - 4, y0 + 1, body, lvl);
  for (let k = 0; k < 4; k++) p.set(3 + k * 4, y0 + 2, ICE_HI); // cencúle pod cimburím
  const coneTop = y0 - 12;
  paintCone(p, 8.5, coneTop, y0 - 3, lvl >= 4 ? 9 : 8, ROOF_ICE);
  // kryštál: kosoštvorec s lesklou hranou
  const cy = coneTop - 4;
  for (let dy = -3; dy <= 3; dy++) {
    const w = 2 - Math.floor(Math.abs(dy) * 0.6);
    for (let dx = -w; dx <= w + 1; dx++) p.set(8 + dx, cy + dy, dx <= 0 ? (dy < 0 ? ICE_HI : ICE_MID) : ICE_DK);
  }
  p.set(8, cy - 2, hexRGB('#ffffff'));
  return p.finish();
}

// ---- Balista – nízka masívna veža s veľkou kušou navrchu, 5 úrovní ----
function paintBallista(p, top, lvl) {
  const STR = hexRGB('#f0e6c8'), SHAFT = hexRGB('#d8c090'), TIP = hexRGB('#e8ecf4'), FLETCH = hexRGB('#e84838');
  for (let x = 4; x <= 13; x++) for (let y = top + 8; y <= top + 10; y++) p.set(x, y, y === top + 8 ? (lvl >= 3 ? RIVET : WOOD[4]) : y === top + 10 ? WOOD[1] : WOOD[2]); // otočný podstavec
  for (let y = top + 1; y <= top + 9; y++) { p.shade(8, y, WOOD, 0.8); p.shade(9, y, WOOD, 0.42); } // lôžko mieri na hordu
  for (let x = 0; x <= 17; x++) { // luk: hrubé ramená prehnuté dopredu, na kráľovskej úrovni zlaté konce
    const off = Math.round(2.2 * Math.pow((x - 8.5) / 8.5, 2)), y = top + 4 - off;
    const end = x <= 1 || x >= 16;
    p.set(x, y, end && lvl === 5 ? GOLD : lvl >= 3 ? (x % 4 === 1 ? RIVET : IRON) : WOOD[5]);
    p.set(x, y + 1, lvl >= 3 ? hexRGB('#26262e') : WOOD[2]);
  }
  pLine(p, 0, top + 4, 8, top + 8, (x, y) => p.set(x, y, STR)); // tetiva natiahnutá k zadku lôžka
  pLine(p, 17, top + 4, 9, top + 8, (x, y) => p.set(x, y, STR));
  for (let y = top - 1; y <= top + 6; y++) p.set(8, y, SHAFT); // nabitý šíp
  p.set(8, top - 2, TIP); p.set(9, top - 1, TIP); p.set(7, top - 1, RIVET);
  p.set(7, top + 6, FLETCH); p.set(9, top + 6, FLETCH); p.set(7, top + 7, FLETCH);
}
function makeBallistaTower(lvl) {
  lvl = lvl || 2;
  const M = LVL_MAT[lvl];
  if (M.wood) { // drevené lešenie
    const p = painter(18, 30);
    for (const lx of [3, 14]) for (let y = 13; y <= 28; y++) p.shade(lx, y, WOOD, lx === 3 ? 0.65 : 0.38);
    pLine(p, 4, 14, 13, 28, (x, y) => p.shade(x, y, WOOD, 0.5));
    pLine(p, 13, 14, 4, 28, (x, y) => p.shade(x, y, WOOD, 0.4));
    for (let y = 10; y <= 13; y++) for (let x = 1; x <= 16; x++) p.shade(x, y, WOOD, y === 10 ? 0.8 : y === 13 ? 0.15 : 0.52 - (x - 1) * 0.015);
    paintBallista(p, 3, lvl);
    return p.finish();
  }
  const h = [0, 0, 30, 32, 34, 36][lvl], body = matBody(lvl);
  const p = painter(18, h);
  paintTowerBody(p, 2, 15, 13, h - 2, 97, body); // širšie a nižšie telo
  for (let y = h - 7; y <= h - 2; y++) for (let x = 7; x <= 10; x++) p.shade(x, y, WOOD, y === h - 7 ? 0.2 : 0.45 - (x - 7) * 0.05);
  for (let y = 17; y <= 18; y++) for (let x = 5; x <= 12; x++) if (x % 3 !== 1) p.set(x, y, DARKWIN); // strieľne
  if (M.iron) paintBand(p, 2, 15, h - 10);
  if (M.gold) for (let x = 2; x <= 15; x++) p.set(x, 14, x % 2 ? GOLD : GOLD2);
  if (M.banner) paintBanner(p, 13, 15, 3, 6, M.banner);
  paintParapet(p, 1, 16, 9, 13, body, lvl);
  paintBallista(p, 3, lvl);
  return p.finish();
}

// ---- Kasárne (sprite 18x26) ----
function makeBarracks() {
  const p = painter(18, 26);
  // steny – hrázdené
  for (let y = 12; y <= 24; y++) for (let x = 1; x <= 16; x++) {
    let v = 0.62 - (x - 1) / 15 * 0.2 + (hash2(x, y, 91) - 0.5) * 0.12;
    const beam = x === 1 || x === 16 || x === 8 || x === 9 || y === 12 || y === 18 || y === 24;
    if (beam) p.shade(x, y, WOOD, x === 1 || y === 12 ? 0.55 : 0.32);
    else if ((x - y + 40) % 9 === 0 && y < 18) p.shade(x, y, WOOD, 0.4);
    else p.shade(x, y, PLASTER, v);
  }
  // brána
  for (let y = 18; y <= 24; y++) for (let x = 6; x <= 11; x++) {
    if (y === 18 && (x === 6 || x === 11)) continue;
    p.shade(x, y, WOOD, x === 6 || x === 11 ? 0.12 : 0.42 + (x % 2) * 0.1);
  }
  // sedlová strecha
  for (let y = 1; y <= 12; y++) {
    const hw = (y + 1) / 12 * 9;
    for (let x = Math.floor(8.5 - hw); x <= Math.ceil(8.5 + hw); x++) {
      const nx = (x - 8.5) / hw;
      if (Math.abs(nx) > 1.05 || x < 0 || x > 17) continue;
      let v = 0.58 - nx * 0.3 + ((y - 1) % 3 === 2 ? -0.2 : 0);
      if (y === 12) v = 0.08;
      p.shade(x, y, ROOF_RED, v);
    }
  }
  // štít so znakom (meče)
  for (let y = 6; y <= 10; y++) for (let x = 7; x <= 10; x++) p.shade(x, y, ROOF_BLUE, y === 10 && (x === 7 || x === 10) ? -1 : 0.6 - (x - 7) * 0.1);
  p.set(8, 7, hexRGB('#f4f4f8')); p.set(9, 8, hexRGB('#f4f4f8')); p.set(9, 7, hexRGB('#bcc0cc')); p.set(8, 8, hexRGB('#bcc0cc'));
  return p.finish();
}

// ---- Jama s ostňami (sprite 16x16) ----
function makePit() {
  const p = painter(16, 16);
  const cx = 7.5, cy = 8, rx = 6.5, ry = 5;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const q = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
    if (q > 1) continue;
    const inner = ((x - cx) / (rx - 1.5)) ** 2 + ((y - cy - 0.5) / (ry - 1.2)) ** 2;
    if (inner > 1) p.shade(x, y, RAMP.dirt, y < cy ? 0.75 : 0.45); // okraj
    else p.shade(x, y, RAMP.dirt, 0.05 + (y - (cy - ry)) / (2 * ry) * 0.3);
  }
  const metal = [hexRGB('#f4f4f8'), hexRGB('#bcc0cc'), hexRGB('#80869a'), hexRGB('#4a4e60')];
  for (const [sx, sy] of [[4, 9], [7, 8], [10, 9], [6, 11], [9, 11], [12, 10]]) {
    for (let k = 0; k < 4; k++) p.set(sx, sy - 2 + k, metal[k]);
  }
  return p.finish();
}

// ---- Hradby – 16 variantov podľa susedov (bitmaska N=1 E=2 S=4 W=8) × 5 úrovní, sprite 16x24, kreslí sa o 6 px vyššie ----
// úroveň 1 drevená palisáda, 2 kameň, 3 kameň so železným pásom, 4 tmavé opevnenie s nitmi, 5 kráľovský biely kameň so zlatom
// orc = hradba hordy: úr. 1 svetlé surové drevo, 2 tmavé drevo s kostenými hrotmi, 3 železné nitované pláty,
// 4 železné hroty a okovaný spodný pás, 5 červené súkno
function makeWall(mask, lvl, orc) {
  lvl = lvl || 2;
  const M = LVL_MAT[lvl], body = matBody(lvl);
  const p = painter(16, 24);
  const N = mask & 1, E = mask & 2, S = mask & 4, Wn = mask & 8;
  const x0 = Wn ? 0 : 2, x1 = E ? 15 : 13;
  const yTop = N ? 0 : 2, topEnd = S ? 23 : 11, faceEnd = S ? 23 : 19;
  for (let y = yTop; y <= faceEnd; y++) for (let x = x0; x <= x1; x++) {
    if (M.wood || orc) { // palisáda zo zahrotených brvien
      const vert = !(E || Wn) && (N || S); // zvislá palisáda – brvná naprieč
      const lx = vert ? (y % 3) : (x % 3);
      if (y === yTop && !N && !vert && lx !== 1) continue; // hroty brvien
      if (orc && lvl >= 2 && y === yTop && !N && !vert) { p.set(x, y, lvl >= 4 ? RIVET : BONE); continue; } // kostené, od úr. 4 železné hroty
      let v = [0.68, 0.5, 0.28][lx] + (hash2(x, y, 103) - 0.5) * 0.08;
      if (y <= topEnd) v += 0.12; // vrch brvien na svetle
      const pTop = topEnd + (lvl === 4 ? 1 : 2), pBot = pTop + (lvl === 4 ? 2 : 3); // na 4. úrovni užšie pláty vyššie – pod nimi kamenná päta
      if (orc && lvl >= 3 && !S && y >= pTop && y <= pBot) { // železné pláty pribité nitmi na čele hradby
        const px = x % 5, py = y - pTop, pl = pBot - pTop;
        if (px === 0) { p.set(x, y, PLATE[0]); continue; }                                         // škára medzi plátmi
        if ((px === 1 || px === 4) && (py === 0 || py === pl)) { p.set(x, y, RIVET); continue; }  // nity v rohoch
        p.set(x, y, PLATE[py === 0 ? 4 : px === 1 ? 3 : py === pl ? 1 : 2]);
        continue;
      }
      if (orc && lvl >= 5 && !S && y >= faceEnd - 3 && y <= faceEnd - 2) { p.set(x, y, y === faceEnd - 3 ? BLOOD2 : (x % 4 === 2 ? GOLD2 : BLOOD)); continue; } // červené súkno so zlatými strapcami
      if (orc && lvl === 4 && !S && y > pBot) { // kamenná päta z tmavých tehál ako pri orkskej veži 4. úrovne
        const sy = y - pBot - 1, course = Math.floor(sy / 3), off = (course % 2) * 3;
        let sv = 0.62 - (x - x0) / Math.max(1, x1 - x0) * 0.3 + (hash2(Math.floor((x + off) / 6), course, 243) - 0.5) * 0.18;
        if (sy % 3 === 2 || (x + off) % 6 === 5) sv -= 0.3;
        if (sy === 0) sv += 0.1; // horná hrana päty na svetle
        p.shade(x, y, ORC_STONE, sv);
        continue;
      }
      if (y === topEnd + 3 || (y <= topEnd && y === yTop + 5 && !vert)) v = 0.12; // previazanie lanom
      if (y === faceEnd) v = 0.1;
      p.shade(x, y, orc ? (lvl === 1 ? ORC_WOOD_LIGHT : ORC_WOOD) : WOOD, v);
      continue;
    }
    if (y <= topEnd) {
      // vrchná plocha s chodníkom a zubami na okraji
      const edgeTop = !N && y === yTop, edgeL = !Wn && x === x0, edgeR = !E && x === x1;
      let v = 0.78 + (hash2(x, y, 101 + mask) - 0.5) * 0.14;
      if (edgeTop || edgeL) v = 0.92;
      else if (edgeR) v = 0.5;
      else if (!S && y === topEnd) v = 0.4;
      const toothW = lvl >= 3 ? 4 : 3;
      if ((edgeTop && x % toothW === 0) || (edgeL && y % toothW === 0)) v = 0.35;
      if (M.gold && edgeTop && x % 3 !== 0) { p.set(x, y, x % 2 ? GOLD : GOLD2); continue; }
      if (lvl >= 4 && edgeTop && x % 4 === 2) { p.set(x, y, RIVET); continue; }
      p.shade(x, y, body, v);
    } else {
      // predná stena
      const ry = y - topEnd - 1, ch = lvl >= 4 ? 4 : 3, cw = lvl >= 4 ? 8 : 6;
      const course = Math.floor(ry / ch), off = (course % 2) * (cw >> 1);
      let v = 0.5 + (hash2(Math.floor((x + off) / cw), course, 111) - 0.5) * 0.2;
      if (ry % ch === ch - 1 || (x + off) % cw === cw - 1) v = 0.18;
      if (y === faceEnd) v = 0.12;
      if (M.band && !S && (ry === 2 || ry === 3)) { p.set(x, y, ry === 2 ? hexRGB('#26262e') : (x % 3 === 1 ? RIVET : IRON)); continue; } // železný pás
      if (M.iron && !S && ry === 3) { p.set(x, y, (x % 3 === 1) ? RIVET : IRON); continue; }
      if (M.studs && !S && ry % ch === 1 && (x + off) % cw === 2) { p.set(x, y, RIVET); continue; }
      if (M.gold && !S && ry === 0) { p.set(x, y, hexRGB('#3c64c8')); continue; }
      p.shade(x, y, body, v);
    }
  }
  return p.finish();
}

// ---- Strážnica brány (16x30): dva piliere s cimburím, preklad a drevená brána; kreslí sa nad hradbu ----
function makeGatehouse(lvl, orc) {
  lvl = lvl || 2;
  const M = LVL_MAT[lvl], body = matBody(lvl);
  const p = painter(16, 30);
  if (M.wood || orc) { // drevená brána s dvoma strážnymi stĺpmi (orkská: surové drevo, kostené hroty, lebka nad vrátami)
    const R = orc ? (lvl === 1 ? ORC_WOOD_LIGHT : ORC_WOOD) : WOOD;
    for (const px0 of [1, 11]) for (let y = 0; y <= 28; y++) for (let x = px0; x <= px0 + 3; x++) {
      if (y === 0 && x !== px0 + 1) continue;
      if (orc && y === 0 && lvl >= 2) { p.set(x, y, lvl >= 4 ? RIVET : BONE); continue; }
      if (orc && lvl >= 3 && (y === 9 || y === 20)) { p.set(x, y, x % 2 ? RIVET : IRON); continue; }
      p.shade(x, y, R, [0.75, 0.6, 0.45, 0.28][x - px0] - (y % 8 === 7 ? 0.3 : 0));
    }
    for (let y = 5; y <= 28; y++) for (let x = 5; x <= 10; x++) {
      if (y <= 7) { p.shade(x, y, R, y === 5 ? 0.8 : 0.5); continue; }
      if (orc && (y === 14 || y === 22)) { p.set(x, y, x % 2 ? RIVET : IRON); continue; } // okované vráta
      p.shade(x, y, R, (x % 2 ? 0.36 : 0.25) - (y === 14 || y === 22 ? 0.2 : 0)); // vráta tmavšie ako stĺpy
    }
    if (orc) { // lebka nad vrátami, od úr. 4 červené zástavy na stĺpoch
      for (let y = 1; y <= 4; y++) for (let x = 6; x <= 9; x++) if (!((y === 1 || y === 4) && (x === 6 || x === 9))) p.set(x, y, (y === 3 && (x === 6 || x === 9)) ? hexRGB('#1c140e') : x < 8 ? BONE : BONE2);
      if (lvl >= 4) for (const bx of [1, 12]) for (let y = 11; y <= 17; y++) for (let x = bx; x <= bx + 2; x++) if (!(y === 17 && x === bx + 1)) p.set(x, y, x === bx ? BLOOD2 : BLOOD);
    }
    return p.finish();
  }
  for (const px0 of [1, 11]) {
    for (let y = 0; y <= 28; y++) for (let x = px0; x <= px0 + 3; x++) {
      if (y < 2 && (x - px0) % 2 === 1) continue;           // zuby cimburia
      let v = 0.66 - (x - px0) * 0.09 + (hash2(x, y, 131) - 0.5) * 0.12;
      if (y < 2 || y === 2) v = 0.9 - (x - px0) * 0.05;     // vrchná plocha
      else if ((y - 3) % 4 === 3) v -= 0.28;
      else if ((Math.floor((y - 3) / 4) % 2) && x === px0 + 2) v -= 0.22;
      if (y >= 9 && y <= 11 && x >= px0 + 1 && x <= px0 + 2) { p.set(x, y, DARKWIN); continue; }
      if (y === 0 && lvl >= 4) { p.set(x, y, M.gold ? GOLD : RIVET); continue; }
      if (M.iron && y === 18) { p.set(x, y, (x % 2) ? RIVET : IRON); continue; }
      p.shade(x, y, body, v);
    }
  }
  for (let y = 5; y <= 28; y++) for (let x = 5; x <= 10; x++) {
    if (y === 5 && x % 2 === 0) continue;
    if (y <= 6) { if (M.gold && y === 6) { p.set(x, y, x % 2 ? GOLD : GOLD2); continue; } p.shade(x, y, body, 0.88); continue; }
    if (y <= 10) { p.shade(x, y, body, y === 10 ? 0.2 : 0.55 - (x - 5) * 0.04 + (hash2(x, y, 141) - 0.5) * 0.1); continue; }
    const arch = (y === 11 && (x <= 6 || x >= 9)) || (y === 12 && (x === 5 || x === 10));
    if (arch) { p.shade(x, y, body, 0.45); continue; }
    if (M.portcullis) { // spustená železná mreža, za ňou tma
      const bar = (x - 5) % 2 === 0, rail = (y - 12) % 4 === 0;
      p.set(x, y, bar || rail ? (bar && rail ? RIVET : IRON) : hexRGB('#120c08'));
      continue;
    }
    if (y === 16 || y === 23) { p.set(x, y, IRON); continue; }
    p.shade(x, y, WOOD, (x % 2 ? 0.58 : 0.42) - (y > 26 ? 0.12 : 0));
  }
  if (M.portcullis) { // červené zástavy na pilieroch
    for (const bx of [1, 12]) for (let y = 13; y <= 20; y++) for (let x = bx; x <= bx + 2; x++) {
      if (y === 20 && x === bx + 1) continue;
      p.set(x, y, x === bx ? hexRGB('#e84838') : y === 15 && x === bx + 1 ? GOLD : hexRGB('#8c2018'));
    }
  } else p.set(9, 20, GOLD);
  return p.finish();
}

// ---- pomocné kreslenie pre nové budovy ----
function pLine(p, x0, y0, x1, y1, fn) { // čiara po pixeloch, fn(x, y, t)
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
  for (let k = 0; k <= n; k++) { const t = k / n; fn(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), t); }
}
function pDisk(p, cx, cy, rx, ry, fn) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const q = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
    if (q <= 1) fn(x, y, (x - cx) / rx, (y - cy) / ry, q);
  }
}
function pGable(p, cx, yTop, yBot, hwMax, ramp) {
  for (let y = yTop; y <= yBot; y++) {
    const hw = (y - yTop + 1) / (yBot - yTop + 1) * hwMax;
    for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
      const nx = (x - cx) / Math.max(1, hw);
      if (Math.abs(nx) > 1.05) continue;
      p.shade(x, y, ramp, 0.6 - nx * 0.3 + ((y - yTop) % 3 === 2 ? -0.2 : 0) + (y === yBot ? -0.35 : 0));
    }
  }
}

// ---- Zlatá baňa (18x18) ----
function makeMine() {
  const p = painter(18, 18);
  pDisk(p, 9, 11, 8.5, 7, (x, y, nx, ny) => { if (y <= 16) p.shade(x, y, RAMP.stone, 0.55 - nx * 0.22 - ny * 0.22 + (hash2(x, y, 151) - 0.5) * 0.2); });
  for (let y = 9; y <= 16; y++) for (let x = 6; x <= 11; x++) p.set(x, y, hexRGB(y < 11 ? '#14100c' : '#0c0806'));
  for (let y = 8; y <= 16; y++) { p.shade(5, y, WOOD, 0.6); p.shade(12, y, WOOD, 0.35); }
  for (let x = 5; x <= 12; x++) p.shade(x, 8, WOOD, 0.7);
  // vozík so zlatom
  for (let y = 13; y <= 15; y++) for (let x = 12; x <= 16; x++) p.shade(x, y, WOOD, y === 13 ? 0.6 : 0.35);
  for (const [gx, gy] of [[13, 12], [14, 12], [15, 12], [14, 11]]) p.set(gx, gy, hexRGB(gy === 11 ? '#fff070' : '#f8d048'));
  p.set(13, 16, hexRGB('#3e3e4c')); p.set(16, 16, hexRGB('#3e3e4c'));
  return p.finish();
}

// ---- Kaplnka (18x30) ----
function makeChapel() {
  const p = painter(18, 30);
  for (let y = 14; y <= 28; y++) for (let x = 3; x <= 14; x++) {
    let v = 0.72 - (x - 3) / 11 * 0.25 + ((y - 14) % 4 === 3 ? -0.2 : 0) + (hash2(x, y, 161) - 0.5) * 0.08;
    if (y === 28) v -= 0.2;
    p.shade(x, y, PLASTER, v);
  }
  pGable(p, 8.5, 6, 15, 8, ROOF_BLUE);
  // zvonička na streche
  for (let y = 2; y <= 6; y++) for (let x = 7; x <= 10; x++) p.shade(x, y, PLASTER, x === 7 ? 0.8 : 0.5);
  for (let x = 6; x <= 11; x++) p.shade(x, 1, ROOF_BLUE, 0.5 - (x - 6) * 0.05);
  p.set(8, 3, hexRGB('#f8d048')); p.set(9, 3, hexRGB('#b88420')); p.set(8, 4, hexRGB('#b88420')); p.set(9, 4, hexRGB('#b88420'));
  // okrúhle okno (rozeta) a dvere
  pDisk(p, 8.5, 18.5, 2, 2, (x, y, nx, ny, q) => p.set(x, y, q > 0.5 ? hexRGB('#3c64c8') : GLOW));
  for (let y = 23; y <= 28; y++) for (let x = 7; x <= 10; x++) if (!(y === 23 && (x === 7 || x === 10))) p.shade(x, y, WOOD, x % 2 ? 0.5 : 0.38);
  return p.finish();
}

// ---- Ohnivá jama (16x16) ----
function makeFirepit() {
  const p = painter(16, 16);
  pDisk(p, 7.5, 8, 6.5, 5, (x, y, nx, ny, q) => {
    if (q > 0.62) p.shade(x, y, RAMP.stone, ny < 0 ? 0.7 : 0.45);
    else p.set(x, y, hexRGB(hash2(x, y, 171) > 0.55 ? '#d83818' : hash2(x, y, 172) > 0.5 ? '#5a1008' : '#2a0e0c'));
  });
  for (const [fx, fy] of [[6, 8], [9, 7], [8, 9]]) { p.set(fx, fy, hexRGB('#f89838')); p.set(fx, fy - 1, hexRGB('#fff070')); }
  return p.finish();
}

// ---- Medvedia pasca (16x16) ----
function makeBeartrap() {
  const p = painter(16, 16);
  const M = [hexRGB('#f4f4f8'), hexRGB('#bcc0cc'), hexRGB('#80869a'), hexRGB('#4a4e60')];
  pDisk(p, 7.5, 8, 5.5, 3.6, (x, y, nx, ny, q) => { if (q > 0.55) p.set(x, y, M[ny < 0 ? 1 : 2]); });
  for (let x = 3; x <= 12; x += 2) { p.set(x, 5, M[0]); p.set(x, 11, M[2]); } // zuby
  pDisk(p, 7.5, 8, 1.4, 1, (x, y) => p.set(x, y, M[3]));                    // spúšť
  pLine(p, 13, 9, 15, 13, (x, y) => p.set(x, y, M[2]));                      // reťaz
  return p.finish();
}

// ---- Dielňa remeselníka (18x24): doskové steny, otvorená brána s nákovou a výhňou, komín, vývesný štít ----
function makeWorkshop() {
  const p = painter(18, 24);
  // doskové steny, svetlo zľava
  for (let y = 11; y <= 22; y++) for (let x = 2; x <= 15; x++) {
    let v = 0.62 - (x - 2) / 13 * 0.22 + (hash2(x, y, 181) - 0.5) * 0.1;
    if ((x - 2) % 3 === 2) v -= 0.22;                     // škáry medzi doskami
    if (y === 22) v -= 0.2;
    p.shade(x, y, WOOD, v);
  }
  // otvorená brána: tmavé vnútro, výheň vzadu, nákova vpredu
  for (let y = 14; y <= 22; y++) for (let x = 5; x <= 11; x++) p.set(x, y, hexRGB(y < 16 ? '#14100c' : '#1e1610'));
  for (let x = 4; x <= 12; x++) p.shade(x, 13, WOOD, 0.75);                     // preklad
  for (let y = 14; y <= 22; y++) { p.shade(4, y, WOOD, 0.75); p.shade(12, y, WOOD, 0.3); }
  p.set(6, 17, GLOW2); p.set(7, 17, GLOW); p.set(6, 18, GLOW2);                   // výheň
  for (let x = 8; x <= 10; x++) p.set(x, 19, x === 8 ? RIVET : IRON);             // nákova
  p.set(9, 20, IRON); p.set(9, 21, IRON); p.set(8, 21, IRON); p.set(10, 21, IRON);
  // šindľová strecha
  pGable(p, 8.5, 2, 11, 9.5, WOOD);
  // kamenný komín s iskrou
  for (let y = 0; y <= 6; y++) for (let x = 12; x <= 13; x++) p.shade(x, y, RAMP.stone, x === 12 ? 0.6 : 0.35);
  p.set(12, 0, hexRGB('#1c140e')); p.set(13, 0, hexRGB('#1c140e'));
  // vývesný štít s kladivom
  for (let x = 14; x <= 17; x++) p.shade(x, 12, WOOD, 0.4);
  for (let y = 13; y <= 16; y++) for (let x = 14; x <= 17; x++) p.shade(x, y, WOOD, y === 13 ? 0.7 : 0.55);
  p.set(15, 14, RIVET); p.set(16, 14, RIVET); p.set(15, 15, WOOD[1]);
  return p.finish();
}

// ---- Strelnica (18x24): drevená prístrešok s modrou strechou, stojan s lukmi a slamený terč ----
// stajne 20x22: drevená stodola so slamenou strechou, kôň vykúka z polovičných dvierok, balík sena
function makeStables() {
  const p = painter(20, 22);
  for (let y = 10; y <= 20; y++) for (let x = 1; x <= 16; x++) {                         // doskové steny
    let v = 0.6 - (x - 1) / 15 * 0.22 + (hash2(x, y, 211) - 0.5) * 0.1;
    if ((x - 1) % 3 === 2) v -= 0.18;
    if (y === 20) v -= 0.2;
    p.shade(x, y, WOOD, v);
  }
  for (let y = 12; y <= 20; y++) for (let x = 5; x <= 12; x++) p.shade(x, y, WOOD, y < 16 ? 0.06 : 0.42 + (x % 2) * 0.08); // dvere: hore tma, dole polovičné dvierka
  for (let x = 5; x <= 12; x++) p.shade(x, 16, WOOD, 0.75);                               // horná hrana dvierok
  pLine(p, 5, 17, 12, 20, (x, y) => p.shade(x, y, WOOD, 0.25)); pLine(p, 12, 17, 5, 20, (x, y) => p.shade(x, y, WOOD, 0.25)); // krížová výstuž
  const HORSE = ['#4a4a58', '#7a7a88', '#a8a8b6', '#d0d0dc', '#f0f0f6'].map(hexRGB); // bieloš
  // konská hlava vykúka z dverí (pohľad spredu): uši, hriva, lysina, svetlejšia papuľa
  for (let y = 10; y <= 15; y++) for (let x = 6; x <= 11; x++) {
    const hw = y <= 11 ? 2.5 : y <= 13 ? 2.2 : 1.6;
    if (Math.abs(x - 8.5) > hw) continue;
    p.shade(x, y, HORSE, (y >= 14 ? 0.95 : 0.78) - (x - 6) * 0.1);
  }
  p.set(6, 9, HORSE[2]); p.set(11, 9, HORSE[1]);                                            // uši
  for (const x of [7, 8, 9, 10]) p.set(x, 10, hexRGB('#2a160a'));                          // hriva
  p.set(7, 12, hexRGB('#1c140e')); p.set(10, 12, hexRGB('#1c140e'));                        // oči
  p.set(8, 15, HORSE[0]); p.set(9, 15, HORSE[0]);                                            // nozdry
  // slamená strecha
  for (let y = 2; y <= 10; y++) {
    const hw = 3 + (y - 2) * 0.95;
    for (let x = Math.floor(8.5 - hw); x <= Math.ceil(8.5 + hw); x++) {
      if (x < 0 || x > 17) continue;
      const nx = (x - 8.5) / hw;
      p.shade(x, y, STRAW, (y === 10 ? 0.25 : 0.72 - nx * 0.28) + ((x + y * 2) % 5 === 0 ? -0.15 : 0));
    }
  }
  for (let x = 5; x <= 12; x++) p.shade(x, 2, STRAW, 0.9);
  // podkova nad dverami
  p.set(7, 9, RIVET); p.set(10, 9, RIVET); p.set(7, 8, RIVET); p.set(10, 8, RIVET); p.set(8, 7, RIVET); p.set(9, 7, RIVET);
  // balík sena vpravo
  for (let y = 16; y <= 20; y++) for (let x = 15; x <= 19; x++) p.shade(x, y, STRAW, 0.85 - (x - 15) * 0.12 - (y - 16) * 0.05 + (y === 18 ? -0.3 : 0));
  return p.finish();
}
// zbrojnica 18x26: kamenný sokel, hrázdené poschodie, modrá strecha, stojan s kopijami a štít pri dverách
function makeArmory() {
  const p = painter(18, 26);
  for (let y = 18; y <= 24; y++) for (let x = 1; x <= 16; x++) {                          // kamenný sokel
    const row = Math.floor((y - 18) / 2), mortar = (y - 18) % 2 === 1 && y !== 24 || (x + row * 3) % 5 === 0;
    p.shade(x, y, RAMP.stone, mortar ? 0.2 : 0.62 - (x - 1) / 15 * 0.25 + (hash2(x, y, 221) - 0.5) * 0.1);
  }
  for (let y = 11; y <= 17; y++) for (let x = 1; x <= 16; x++) {                          // hrázdené poschodie
    const beam = x === 1 || x === 16 || x === 8 || y === 11 || y === 17 || (y === 14 && x !== 8);
    p.shade(x, y, beam ? WOOD : PLASTER, beam ? (x === 1 ? 0.55 : 0.3) : 0.62 - (x - 1) / 15 * 0.2);
  }
  for (const wx of [3, 12]) for (let y = 12; y <= 13; y++) for (let x = wx; x <= wx + 2; x++) p.set(x, y, DARKWIN); // okienka
  for (let y = 19; y <= 24; y++) for (let x = 7; x <= 10; x++) p.shade(x, y, WOOD, y === 19 ? 0.12 : 0.3 + (x % 2) * 0.1); // dvere
  pGable(p, 8.5, 1, 11, 9.5, ROOF_BLUE);                                                    // strecha
  // stojan s kopijami vľavo pred budovou
  for (const sx of [2, 4]) {
    for (let y = 15; y <= 24; y++) p.shade(sx, y, WOOD, sx === 2 ? 0.72 : 0.5);
    p.set(sx, 13, hexRGB('#f4f4f8')); p.set(sx, 14, hexRGB('#bcc0cc')); p.set(sx, 12, hexRGB('#80869a'));
  }
  for (let x = 1; x <= 5; x++) p.shade(x, 20, WOOD, 0.62 - x * 0.05);                      // priečka stojana
  // štít so znakom pri dverách vpravo
  for (let y = 18; y <= 23; y++) for (let x = 12; x <= 15; x++) {
    if (y === 23 && (x === 12 || x === 15)) continue;
    p.shade(x, y, ROOF_BLUE, 0.7 - (x - 12) * 0.12);
  }
  for (let y = 19; y <= 22; y++) p.set(13, y, hexRGB('#f8d048'));
  p.set(12, 20, hexRGB('#f8d048')); p.set(14, 20, hexRGB('#f8d048'));
  return p.finish();
}
function makeRange() {
  const p = painter(18, 24);
  // zadná doskova stena prístrešku
  for (let y = 10; y <= 22; y++) for (let x = 1; x <= 12; x++) {
    let v = 0.55 - (x - 1) / 11 * 0.2 + (hash2(x, y, 191) - 0.5) * 0.1;
    if ((x - 1) % 3 === 2) v -= 0.2;
    if (y === 22) v -= 0.2;
    p.shade(x, y, WOOD, v);
  }
  // stojan s lukmi a tulcom
  for (let y = 13; y <= 21; y++) { p.shade(3, y, WOOD, 0.7); p.shade(9, y, WOOD, 0.3); }
  for (let x = 3; x <= 9; x++) { p.shade(x, 13, WOOD, 0.65); p.shade(x, 18, WOOD, 0.4); }
  for (const bx of [5, 7]) for (let y = 14; y <= 17; y++) p.set(bx + (y === 14 || y === 17 ? 0 : 1), y, WOOD[5]);  // luky
  for (let y = 19; y <= 21; y++) p.shade(5, y, WOOD, 0.5); p.set(5, 18, hexRGB('#f4f4f8')); p.set(6, 18, hexRGB('#e84838'));
  // modrá strecha prístrešku
  pGable(p, 6.5, 3, 10, 7, ROOF_BLUE);
  // slamený terč na nohách (pred prístreškom vpravo)
  for (const lx of [12, 16]) for (let y = 17; y <= 22; y++) p.shade(lx, y, WOOD, lx === 12 ? 0.6 : 0.35);
  pDisk(p, 14, 14, 3.6, 3.6, (x, y, nx, ny, q) => {
    const col = q < 0.12 ? hexRGB('#f8d048') : q < 0.35 ? hexRGB('#e84838') : q < 0.65 ? hexRGB('#f4f4f8') : null;
    if (col) p.set(x, y, col); else p.shade(x, y, STRAW, 0.6 - nx * 0.2 - ny * 0.2);
  });
  p.set(15, 13, hexRGB('#6e4422')); p.set(16, 12, hexRGB('#f4f4f8'));                               // zapichnutý šíp
  return p.finish();
}

// ---- Orkská pevnosť na bojisku (útočné misie) ----
const ORC_STONE = ['#100f14', '#18171e', '#22202a', '#2e2a36', '#3c3846', '#4e4858', '#625a6c'].map(hexRGB);
const ORC_WOOD = ['#140c08', '#24160e', '#382214', '#4a2e1a', '#5e3c22', '#74502e'].map(hexRGB);
// svetlé surové drevo (orkské hradby 1. úrovne) a železné pláty
const ORC_WOOD_LIGHT = ['#2a1a0e', '#4a3018', '#6e4a26', '#8e6434', '#ac7e44', '#c89a5a'].map(hexRGB);
const PLATE = ['#1c1c24', '#2e2e38', '#46464f', '#62626c', '#80808a'].map(hexRGB);
const BONE = hexRGB('#eee6cc'), BONE2 = hexRGB('#a8a088'), BLOOD = hexRGB('#8c2018'), BLOOD2 = hexRGB('#e84838'), EMBER = hexRGB('#f89838');
// pevnosť hordy 56 bodov široká, 5 úrovní (orkská obdoba radnice):
// 1 nízka ohrada zo svetlého dreva a zrub s kožušinovou strechou, 2 tmavá zrubová veža s kostenými hrotmi,
// 3 kamenná päta veže a okovaná brána, 4 celá veža z tmavého kameňa, okované koly so železnými hrotmi a žeravníky,
// 5 celá z čierneho kameňa (aj bočné hradby s cimburím), železo, rohatá lebka navrchu a veľké zástavy
function makeOrcKeep(lvl) {
  lvl = lvl || 2;
  const H = [0, 50, 50, 52, 54, 58][lvl], o = H - 50; // vyššie úrovne sú vyššie (všetko sa posunie o o bodov nadol)
  const p = painter(56, H);
  const W = lvl === 1 ? ORC_WOOD_LIGHT : ORC_WOOD, Y = y => y + o;
  const stoneFrom = lvl >= 4 ? 4 : lvl === 3 ? 30 : 99; // od ktorého riadku je veža kamenná
  // bočné opevnenie: na úr. 5 kamenný múr s cimburím a železnými hrotmi, inak hrubé zvislé koly (hroty: drevo, kosť, od úr. 4 železo)
  // opevnenie len na šírku radnice (3 políčka = x 4–51), aby neprekrývalo susedné stavby
  if (lvl >= 5) for (let x = 5; x <= 50; x++) {
    const merlon = Math.floor((x - 1) / 3) % 2 === 0, top = merlon ? 13 : 16;
    if (merlon && (x - 1) % 3 === 1) p.set(x, Y(12), RIVET);                    // železný hrot na zube
    for (let y = top; y <= 49; y++) {
      const course = Math.floor((y - 17) / 4), off = (course % 2) * 3;
      let v = 0.6 - (x > 27 ? 0.12 : 0) + (hash2(Math.floor((x + off) / 6), course, 247) - 0.5) * 0.18;
      if (y === top) v = 0.85;                                                    // svetlý vrch zubov a ochodze
      else if (y >= 17 && ((y - 17) % 4 === 3 || (x + off) % 6 === 5)) v -= 0.32; // škáry medzi kameňmi
      if (merlon && (x - 1) % 3 === 2 && y < 17) v -= 0.25;                       // tieň na pravej strane zuba
      if (y === 30 || y === 31) { p.set(x, Y(y), y === 30 ? (x % 3 === 1 ? RIVET : PLATE[3]) : PLATE[1]); continue; } // okovaný pás
      p.shade(x, Y(y), STONE_DARK, v);
    }
  }
  else for (let x = 5; x <= 50; x++) {
    const lx = (x - 1) % 3, top = (lvl === 1 ? 24 : 16) + ((Math.floor((x - 1) / 3) * 5) % 2), tip = lx === 1 ? top - 2 : top;
    for (let y = tip; y <= 49; y++) {
      let v = [0.8, 0.6, 0.32][lx] - (y - top) * 0.004;
      if (y === tip) v += 0.12;
      if (y === 26 || y === 40) v = 0.12;                                   // previazanie lanom
      if (lvl >= 4 && (y === 30 || y === 31)) { p.set(x, Y(y), y === 30 ? (lx === 1 ? RIVET : PLATE[3]) : PLATE[1]); continue; } // okovaný pás
      p.shade(x, Y(y), W, v);
    }
    if (lx === 1 && lvl >= 2) p.set(x, Y(tip - 1), lvl >= 4 ? RIVET : BONE);
  }
  // stred: úr. 1 zrub s kožušinovou strechou, inak veža (zruby, dole či celá z kameňa)
  const t0 = lvl === 1 ? 22 : 4;
  for (let y = t0; y <= 49; y++) for (let x = 17; x <= 38; x++) {
    if (y >= stoneFrom) { // tmavý kameň v radoch
      const course = Math.floor((y - stoneFrom) / 4), off = (course % 2) * 3;
      let v = 0.62 - (x - 17) / 21 * 0.3 + (hash2(Math.floor((x + off) / 6), course, 243) - 0.5) * 0.18;
      if ((y - stoneFrom) % 4 === 3 || (x + off) % 6 === 5) v -= 0.3;
      p.shade(x, Y(y), lvl >= 5 ? STONE_DARK : ORC_STONE, v);
      continue;
    }
    const course = (y - 4) % 4;
    let v = [0.82, 0.68, 0.52, 0.2][course] - (x - 17) / 21 * 0.32;
    if ((x === 17 || x === 38) && course !== 3) v += 0.12;                // konce brvien na rohoch
    p.shade(x, Y(y), W, v + (hash2(x >> 2, y, 241) - 0.5) * 0.06);
  }
  if (lvl === 1) { // kožušinová strecha zrubu
    const FUR = ['#1e1610', '#3a2e24', '#5a4a3a', '#7e6a52', '#a8927a'].map(hexRGB);
    for (let y = 12; y <= 22; y++) {
      const hw = 3 + (y - 12) * 1.25;
      for (let x = Math.round(27.5 - hw); x <= Math.round(27.5 + hw); x++) p.shade(x, Y(y), FUR, 0.62 - (x - 27.5) / hw * 0.3 + (hash2(x, y, 245) - 0.5) * 0.25 - (y === 22 ? 0.3 : 0));
    }
    for (const [bx, by] of [[25, 10], [30, 10], [27, 9]]) { p.set(bx, Y(by), BONE); p.set(bx, Y(by + 1), BONE2); } // kosti na vrchole
  } else {
    // vrch veže: plošina so zahrotenými kolmi (kosti, od úr. 4 železné hroty)
    for (let x = 16; x <= 39; x++) {
      const lx = (x - 16) % 3;
      for (let y = lx === 1 ? 0 : 1; y <= 3; y++) p.shade(x, Y(y), lvl >= 4 ? PLATE : W, [0.85, 0.65, 0.35][lx]);
      if (lx === 1) p.set(x, Y(0), lvl >= 4 ? RIVET : BONE);
    }
    // žeravé strieľne (ohne vnútri)
    for (const [wx, wy] of [[22, 9], [32, 9], [22, 19], [32, 19]]) for (let y = wy; y <= wy + 3; y++) for (let x = wx; x <= wx + 1; x++) p.set(x, Y(y), y === wy ? EMBER : hexRGB('#d83818'));
    if (lvl >= 3) for (let x = 17; x <= 38; x++) { p.set(x, Y(14), x % 4 === 1 ? RIVET : IRON); }       // železná obruč veže
  }
  // okovaná brána s klenbou (od úr. 3 celá v železných plátoch)
  for (let y = 33; y <= 49; y++) for (let x = 22; x <= 33; x++) {
    const arch = y < 36 && Math.hypot(x - 27.5, (36 - y) * 1.6) > 6.2;
    if (arch) continue;
    const edge = y < 37 && Math.hypot(x - 27.5, (36 - y) * 1.6) > 5;
    if (edge) { p.shade(x, Y(y), lvl >= 3 ? PLATE : W, 0.9); continue; }
    if (lvl >= 3 && y >= 37) { const px = (x - 22) % 4, py = (y - 37) % 4; p.set(x, Y(y), px === 3 || py === 3 ? PLATE[0] : (px === 0 && py === 0 ? RIVET : PLATE[py === 0 ? 3 : 2])); continue; }
    let v = (x - 22) % 3 === 2 ? 0.18 : 0.46 - (x - 22) * 0.015;
    if (y === 39 || y === 45) { p.set(x, Y(y), (x % 3 === 0) ? RIVET : IRON); continue; } // železné pásy s nitmi
    p.shade(x, Y(y), W, v);
  }
  for (let y = 37; y <= 49; y++) p.set(27, Y(y), hexRGB('#140c08'));       // stred vrát
  // lebka nad bránou
  for (let y = 27; y <= 31; y++) for (let x = 25; x <= 30; x++) {
    if ((y === 27 || y === 31) && (x === 25 || x === 30)) continue;
    p.set(x, Y(y), (y === 29 && (x === 26 || x === 29)) || (y === 31 && x % 2) ? hexRGB('#1c140e') : x < 28 ? BONE : BONE2);
  }
  for (const [hx, hy] of [[24, 26], [31, 26]]) { p.set(hx, Y(hy), BONE); p.set(hx + (hx < 28 ? -1 : 1), Y(hy - 1), BONE2); } // rohy lebky
  // červené zástavy na bočnom opevnení (od úr. 2, na úr. 5 dlhšie)
  if (lvl >= 2) for (const bx of [5, 45]) for (let y = 21; y <= (lvl >= 5 ? 36 : 31); y++) for (let x = bx; x <= bx + 5; x++) {
    const end = lvl >= 5 ? 36 : 31;
    if (y === end && (x - bx) % 2 === 1) continue;
    p.set(x, Y(y), x === bx ? BLOOD2 : (y === 25 && x > bx + 1 && x < bx + 4) ? hexRGB('#1c140e') : BLOOD);
  }
  if (lvl >= 4) for (const bx of [5, 48]) { // žeravníky na kôloch pri krajoch
    for (let y = 14; y <= 20; y++) p.shade(bx + 1, Y(y), W, 0.5); // kôl končí nad zástavou
    for (let x = bx; x <= bx + 2; x++) { p.set(x, Y(13), IRON); p.set(x, Y(12), x === bx + 1 ? hexRGB('#fff070') : EMBER); }
    p.set(bx + 1, Y(11), EMBER);
  }
  if (lvl >= 5) { // rohatá lebka na vrchole veže
    for (let y = -7; y <= -2; y++) for (let x = 24; x <= 31; x++) {
      if ((y === -7 || y === -2) && (x === 24 || x === 31)) continue;
      p.set(x, Y(y), (y === -5 && (x === 25 || x === 26 || x === 29 || x === 30)) ? hexRGB('#d83818') : (y === -2 && x % 2) ? hexRGB('#1c140e') : x < 28 ? BONE : BONE2);
    }
    for (const sx of [-1, 1]) for (let k = 0; k < 5; k++) { // zahnuté rohy
      const x = 27.5 + sx * (5 + k), y = -6 - Math.round(Math.sin(k / 4 * Math.PI) * 2) - (k > 2 ? k - 2 : 0);
      p.set(Math.round(x), Y(y), k > 3 ? BONE : BONE2);
    }
  }
  return p.finish();
}
// ---- orkské veže hráča v 5 úrovniach (ako hradby): 1 svetlé drevo, 2 tmavé drevo s kostenými hrotmi, 3 železné okutie,
// 4 kamenná päta a železné hroty, 5 čierny kameň, červené zástavy a lebky (v tábore hordy úroveň 2) ----
const orcTowerMat = lvl => ({ W: lvl === 1 ? ORC_WOOD_LIGHT : ORC_WOOD, tip: lvl >= 4 ? RIVET : lvl >= 2 ? BONE : null,
  iron: lvl >= 3, stone: lvl >= 5 ? STONE_DARK : lvl >= 4 ? ORC_STONE : null });
// nohy s krížovými vzperami od plošiny (top) po zem (bot); od úr. 3 železné objímky, od úr. 4 kamenná päta
function paintOrcLegs(p, M, top, bot, x0, x1) {
  const sb = M.stone ? bot - 8 : bot + 1; // prvý riadok kamennej päty
  for (const lx of [x0, x1]) for (let y = top; y < sb; y++) p.shade(lx, y, M.W, lx === x0 ? 0.75 : 0.4);
  for (let y = top + 3; y + 7 < sb + 2; y += 8) { // krížové vzpery
    pLine(p, x0 + 1, y, x1 - 1, Math.min(y + 7, sb - 1), (x, yy) => p.shade(x, yy, M.W, 0.5));
    pLine(p, x1 - 1, y, x0 + 1, Math.min(y + 7, sb - 1), (x, yy) => p.shade(x, yy, M.W, 0.45));
  }
  if (M.iron) for (let y = top + 2; y < sb; y += 6) for (const lx of [x0, x1]) p.set(lx, y, RIVET);
  if (M.stone) for (let y = sb; y <= bot; y++) for (let x = x0 - 1; x <= x1 + 1; x++) {
    const course = Math.floor((y - sb) / 3), off = (course % 2) * 2;
    let v = 0.62 - (x - x0 + 1) / (x1 - x0 + 2) * 0.3 + (hash2((x + off) >> 2, course, 251) - 0.5) * 0.15;
    if ((y - sb) % 3 === 2 || (x + off) % 4 === 3) v -= 0.3;
    if (y === sb) v += 0.2;
    p.shade(x, y, M.stone, v);
  }
}
// plošina (riadky y0..y0+3) s hrotmi nad ňou; od úr. 3 okovaný okraj, na úr. 5 červená zástava s lebkou pod plošinou
function paintOrcDeck(p, M, lvl, y0, x0, x1, tips) {
  for (let y = y0; y <= y0 + 3; y++) for (let x = x0; x <= x1; x++) {
    if (M.iron && y === y0 + 3) { p.set(x, y, x % 3 === 1 ? RIVET : IRON); continue; }
    p.shade(x, y, M.W, y === y0 ? 0.85 : 0.45 - (x - x0) * 0.015 + ((x - x0) % 3 === 2 ? -0.15 : 0));
  }
  if (tips !== false) for (let x = x0; x <= x1; x += 3) { p.shade(x, y0 - 2, M.W, 0.7); p.shade(x, y0 - 1, M.W, 0.6); if (M.tip) p.set(x, y0 - 3, M.tip); }
  if (lvl >= 5) for (let y = y0 + 4; y <= y0 + 11; y++) for (let x = 6; x <= 9; x++) {
    if (y === y0 + 11 && (x === 7 || x === 8)) continue;
    p.set(x, y, x === 6 ? BLOOD2 : (y === y0 + 6 && (x === 7 || x === 8)) ? BONE : BLOOD);
  }
}
const ORC_TOWER_H = [0, 34, 36, 38, 40, 42];
// orkská strážna veža 16×34–42: kolové nohy, plošina s hrotmi, ork lukostrelec;
// back = veža hráča za orkov: ork stojí chrbtom a pozerá na nepriateľa hore (ako lukostrelec na ľudskej veži), od úr. 4 v železnej prilbe
function makeOrcTower(back, lvl) {
  lvl = lvl || 2;
  const M = orcTowerMat(lvl), H = ORC_TOWER_H[lvl], p = painter(16, H);
  paintOrcLegs(p, M, 14, H - 1, 3, 12);
  paintOrcDeck(p, M, lvl, 10, 1, 14);
  if (back) { // zozadu: tulec so šípmi, temeno hlavy, uši, kožený chrbát; luk drží pred sebou (vidno len jeho konce)
    for (let y = 1; y <= 4; y++) { p.set(6, y, ORC_WOOD[4]); p.set(7, y, ORC_WOOD[3]); }
    p.set(6, 0, BONE); p.set(7, 0, BONE2);                                       // pierka šípov
    for (let y = 3; y <= 9; y++) for (let x = 5; x <= 10; x++) {
      if ((y === 3 || y === 9) && (x === 5 || x === 10)) continue;
      if (y >= 5 && y <= 8 && x >= 6 && x <= 7) { p.set(x, y, hexRGB(x === 6 ? '#6e4422' : '#3e2614')); continue; } // tulec na chrbte
      if (lvl >= 4 && y <= 4) { p.set(x, y, y === 3 && (x === 7 || x === 8) ? RIVET : x < 8 ? PLATE[3] : PLATE[2]); continue; } // železná prilba
      const skin = y <= 6;
      p.set(x, y, skin ? hexRGB(x < 8 ? '#7cb848' : '#4a8a2e') : hexRGB(x < 8 ? '#6e4422' : '#3e2614'));
    }
    p.set(4, 5, hexRGB('#7cb848')); p.set(11, 5, hexRGB('#4a8a2e'));             // uši
    if (lvl >= 5) { p.set(4, 3, BONE); p.set(3, 2, BONE2); p.set(11, 3, BONE); p.set(12, 2, BONE2); } // rohy na prilbe
    for (let x = 5; x <= 10; x++) p.set(x, 7, hexRGB('#2a1a0e'));                // remeň cez plecia
    p.set(12, 2, ORC_WOOD[5]); p.set(13, 1, BONE); p.set(12, 8, ORC_WOOD[5]); p.set(13, 9, BONE); // konce luku
  } else {
    for (let y = 3; y <= 9; y++) for (let x = 5; x <= 10; x++) {
      if ((y === 3 || y === 9) && (x === 5 || x === 10)) continue;
      const skin = y <= 6;
      p.set(x, y, skin ? hexRGB(x < 8 ? '#9cd45a' : '#62a03a') : hexRGB(x < 8 ? '#6e4422' : '#3e2614'));
    }
    p.set(6, 5, BLOOD2); p.set(9, 5, BLOOD2);                                    // oči
    for (let y = 1; y <= 9; y++) p.set(12, y, ORC_WOOD[5]); p.set(13, 1, BONE); p.set(13, 9, BONE); // luk
  }
  return p.finish();
}
// jedový kotol 16×34–42 (orkská obdoba ľadovej veže): kolové nohy, na plošine čierny kotol s bublajúcim jedom nad ohňom;
// od úr. 4 okovaný okraj kotla, na úr. 5 lebky ako uchá
function makeOrcPoison(lvl) {
  lvl = lvl || 2;
  const M = orcTowerMat(lvl), H = ORC_TOWER_H[lvl], p = painter(16, H);
  const POI = ['#14300c', '#24581a', '#3c8a22', '#62c030', '#9cf060', '#d8ffa0'].map(hexRGB);
  paintOrcLegs(p, M, 15, H - 1, 3, 12);
  paintOrcDeck(p, M, lvl, 11, 1, 14, false);
  for (let y = 7; y <= 10; y++) for (let x = 6; x <= 9; x++) p.set(x, y, (x + y) % 3 ? hexRGB('#f89838') : hexRGB('#fff070')); // oheň pod kotlom
  pDisk(p, 7.5, 6, 5.5, 4, (x, y, nx, ny) => p.shade(x, y, STONE_DARK, 0.45 - nx * 0.2 - ny * 0.15)); // čierny kotol
  if (lvl >= 4) for (let x = 3; x <= 12; x++) p.set(x, 3, x % 3 === 0 ? RIVET : IRON);                   // okovaný okraj
  for (let x = 3; x <= 12; x++) p.shade(x, 2, POI, 0.75 - Math.abs(x - 7.5) * 0.04);                    // hladina jedu
  for (const [x, y] of [[5, 1], [9, 0], [10, 1], [7, 1]]) p.set(x, y, POI[5]);                             // bubliny
  if (lvl >= 5) for (const sx of [1, 13]) { p.set(sx, 4, BONE); p.set(sx + 1, 4, BONE2); p.set(sx, 5, hexRGB('#1c140e')); p.set(sx + 1, 5, BONE2); } // lebky
  else if (lvl >= 2) { p.set(2, 5, BONE); p.set(13, 5, BONE2); }                                          // ušká z kostí
  for (let y = 3; y <= 7; y++) p.set(14, y + 6, POI[3]);                                                    // jed steká z okraja
  return p.finish();
}
// ohnivý totem 12×26–35 (orkská obdoba veže mága): vyrezávaný kmeň s tvárami so žeravými očami, rameno s pierkami,
// lebka s rohmi; od úr. 3 železné obruče, od úr. 4 kamenný podstavec, na úr. 5 červené zástavy na ramene
function makeOrcFireTotem(lvl) {
  lvl = lvl || 2;
  const M = orcTowerMat(lvl), H = [0, 26, 29, 31, 33, 35][lvl], p = painter(12, H);
  const EYE = hexRGB('#f89838'), base = M.stone ? H - 4 : H; // kamenný podstavec dole
  for (let y = 6; y < base; y++) for (let x = 3; x <= 8; x++) {
    if (M.iron && (y - 6) % 7 === 4) { p.set(x, y, x === 4 ? RIVET : IRON); continue; }               // železná obruč
    p.shade(x, y, M.W, 0.85 - (x - 3) * 0.12 + (y % 6 === 0 ? -0.25 : 0));
  }
  for (let fy = 9; fy + 2 < base; fy += 6) { p.set(4, fy, EYE); p.set(7, fy, EYE); p.set(5, fy + 2, ORC_WOOD[0]); p.set(6, fy + 2, ORC_WOOD[0]); } // tváre
  if (M.stone) for (let y = base; y < H; y++) for (let x = 1; x <= 10; x++) {
    let v = 0.62 - (x - 1) / 9 * 0.3 + (hash2(x >> 2, y, 253) - 0.5) * 0.15;
    if (y === base) v += 0.2; else if ((x + (y % 2) * 2) % 4 === 3) v -= 0.3;
    p.shade(x, y, M.stone, v);
  }
  for (let x = 1; x <= 10; x++) p.shade(x, 12, M.W, 0.6 - x * 0.03);                                   // rameno s pierkami
  p.set(0, 13, BLOOD2); p.set(11, 13, BLOOD2); p.set(0, 14, BLOOD); p.set(11, 14, BLOOD);
  if (lvl >= 5) for (const bx of [0, 10]) for (let y = 13; y <= 19; y++) for (let x = bx; x <= bx + 1; x++) if (!(y === 19 && x === bx + 1)) p.set(x, y, x === bx ? BLOOD2 : BLOOD); // zástavy
  for (let y = 1; y <= 5; y++) for (let x = 3; x <= 8; x++) {                                          // lebka
    if ((y === 1 || y === 5) && (x === 3 || x === 8)) continue;
    p.set(x, y, (y === 3 && (x === 4 || x === 7)) ? EYE : x < 6 ? BONE : BONE2);
  }
  if (lvl >= 2) { p.set(2, 0, BONE2); p.set(1, 1, BONE); p.set(9, 0, BONE2); p.set(10, 1, BONE); }     // rohy
  return p.finish();
}
// trebuchet 22×32 (orkská obdoba balisty), pohľad v smere streľby: dve kolové A-steny, hore os, zvislé rameno
// s protizávažím a prakom. front = false: hráč za orkov, strieľa nahor (pripravený: dlhé rameno dole s balvanom pri zemi,
// závažie hore; po výstrele rameno hore, závažie dole). front = true: tábor hordy strieľa nadol k hráčovi
// (pripravený: rameno hore s balvanom, závažie dole; po výstrele rameno dole k divákovi, závažie hore).
function makeOrcTrebuchet(lvl, fired, front) {
  lvl = lvl || 3;
  const M = orcTowerMat(lvl), H = 32, p = painter(22, H);
  const ROCK = ['#22202a', '#3c3846', '#4e4858', '#625a6c', '#7a7286'].map(hexRGB), ROPE = hexRGB('#a88a64');
  const baseY = H - 4, py = baseY - 14;                                       // sane a os ramena
  for (let y = baseY; y < H; y++) for (let x = 1; x <= 20; x++) p.shade(x, y, M.W, y === baseY ? 0.8 - x * 0.015 : y === H - 1 ? 0.2 : 0.5 - (x % 5 === 0 ? 0.15 : 0)); // drevené sane
  for (const [x0, x1] of [[2, 6], [15, 19]]) {                                // bočné A-steny: dva stĺpy a vzpera
    pLine(p, x0, baseY - 1, x0 + 2, py, (x, y) => p.shade(x, y, M.W, x0 < 10 ? 0.8 : 0.45));
    pLine(p, x1, baseY - 1, x1 - 2, py, (x, y) => p.shade(x, y, M.W, x0 < 10 ? 0.6 : 0.3));
    for (let x = x0 + 1; x <= x1 - 1; x++) p.shade(x, baseY - 6, M.W, x0 < 10 ? 0.55 : 0.35);
  }
  for (let x = 4; x <= 17; x++) p.set(x, py, M.iron ? (x % 3 === 1 ? RIVET : IRON) : M.W[3]);           // os naprieč
  const armDown = front ? fired : !fired;                                      // dlhé rameno smeruje dole k zemi
  const armEnd = armDown ? baseY - 2 : 0, cwTop = armDown ? py - 8 : py + 2;
  for (let y = Math.min(py, armEnd); y <= Math.max(py, armEnd); y++) { p.shade(10, y, M.W, 0.85); p.shade(11, y, M.W, 0.45); } // rameno
  for (let y = cwTop; y <= cwTop + 6; y++) for (let x = 7; x <= 14; x++) {  // protizávažie
    if (M.iron) { p.set(x, y, (y === cwTop || y === cwTop + 6) ? (x % 2 ? RIVET : IRON) : PLATE[x <= 10 ? 3 : 1]); continue; }
    p.shade(x, y, ROCK, 0.85 - (x - 7) * 0.08 + ((x + y) % 3 === 0 ? -0.2 : 0));
  }
  if (lvl >= 2) p.set(10, cwTop + 3, BONE), p.set(11, cwTop + 3, BONE2);    // kostené kovanie na závaží
  const loaded = !fired, rockY = armDown ? baseY - 5 : 0;
  if (loaded) { // balvan v praku na konci ramena
    for (let y = rockY; y <= rockY + 3; y++) for (let x = 9; x <= 12; x++) if (!((y === rockY || y === rockY + 3) && (x === 9 || x === 12))) p.shade(x, y, ROCK, 0.95 - (x - 9) * 0.15 - (y - rockY) * 0.1);
    p.set(8, rockY + 1, ROPE); p.set(13, rockY + 1, ROPE);
  } else { p.set(9, armEnd + (armDown ? -1 : 1), ROPE); p.set(12, armEnd + (armDown ? -1 : 1), ROPE); } // prázdny prak
  if (lvl >= 2) { p.set(1, baseY, BONE); p.set(20, baseY, BONE2); }           // kostené kovanie sání
  return p.finish();
}
// ---- obrí bossovia hordy (spredu – idú dolu k radnici) ----
// obrí baran 28x26: kožená strecha s kostenými hrotmi na veľkých kolesách, vpredu železná lebka s rohmi,
// pod strechou tlačia orkovia; step = fáza kolies a krokov
function makeGiantRam(step) {
  const p = painter(28, 26);
  const HIDE = ['#1e120a', '#3a2214', '#5a3420', '#7a4a2c', '#9a6440'].map(hexRGB);
  const MET = ['#16161c', '#26262e', '#3a3a44', '#5a5a68', '#8a8a9a', '#c8c8d4'].map(hexRGB);
  const SKIN = ['#1e3a16', '#305c22', '#3e7a2a', '#62a03a'].map(hexRGB);
  for (const wx of [0, 24]) for (let y = 12; y <= 25; y++) for (let x = wx; x <= wx + 3; x++) {   // veľké kolesá z boku
    const rim = y === 12 || y === 25, spoke = (y + step * 2) % 4 === 0;
    p.shade(x, y, ORC_WOOD, rim ? 0.15 : spoke ? 0.25 : x === wx ? 0.85 : x === wx + 3 ? 0.35 : 0.6);
  }
  for (const wx of [1, 25]) p.set(wx + 1, 18, BONE);                                              // kostený náboj
  for (let y = 2; y <= 17; y++) {                                                                  // strecha z koží
    const hw = 4 + (y - 2) * 0.62;
    for (let x = Math.ceil(13.5 - hw); x <= Math.floor(13.5 + hw); x++) {
      const t = (x - (13.5 - hw)) / (2 * hw), rib = (x + 1) % 5 === 0;
      p.shade(x, y, HIDE, (rib ? 0.2 : 0.9 - t * 0.6) + (y % 4 === 0 ? -0.06 : 0));
    }
  }
  for (let x = 10; x <= 17; x++) p.shade(x, 1, ORC_WOOD, 0.7);                                      // hrebeň
  for (const x of [10, 13, 16]) { p.set(x, 0, BONE); p.set(x + 1, 0, BONE2); }                      // kostené hroty
  for (let x = 3; x <= 24; x++) { p.shade(x, 18, ORC_WOOD, 0.75 - x * 0.015); p.shade(x, 19, ORC_WOOD, 0.35); } // spodný trám
  for (let y = 20; y <= 25; y++) for (let x = 4; x <= 23; x++) p.set(x, y, hexRGB('#140c08'));    // tmavé vnútro
  for (const [lx, up] of [[5, step], [8, 1 - step], [19, step], [22, 1 - step]])                   // nohy tlačiacich orkov
    for (let y = 21; y <= 25 - up; y++) { p.shade(lx, y, SKIN, 0.75); p.shade(lx + 1, y, SKIN, 0.4); }
  pDisk(p, 13.5, 20.5, 5, 4.5, (x, y, nx, ny) => p.shade(x, y, MET, 0.75 - nx * 0.3 - ny * 0.25));  // železná lebka
  for (const ex of [11, 15]) { p.set(ex, 20, hexRGB('#0a0606')); p.set(ex + 1, 20, hexRGB('#0a0606')); p.set(ex, 19, BLOOD2); } // očnice so žiarou
  for (const tx of [11, 13, 15]) p.set(tx + 1, 24, MET[5]);                                        // zuby
  pLine(p, 9, 18, 6, 15, (x, y) => p.set(x, y, BONE)); pLine(p, 18, 18, 21, 15, (x, y) => p.set(x, y, BONE)); // rohy
  p.set(6, 14, BONE2); p.set(21, 14, BONE2);
  return p.finish();
}
// vojnový mamut 32x30: huňatý mamut s klmi a chobotom, na chrbte drevená vežička s dvoma goblinmi-lukostrelcami
function makeMammoth(step) {
  const p = painter(32, 30);
  const FUR = ['#1a100a', '#2e1c10', '#4a2e1a', '#6a4426', '#8a5c34', '#a8764a'].map(hexRGB);
  const SKIN = ['#1e3a16', '#305c22', '#3e7a2a', '#62a03a', '#7cb848', '#9cd45a'].map(hexRGB);
  for (const [lx, up] of [[3, step], [25, 1 - step]]) for (let y = 19; y <= 26 - up; y++) for (let x = lx; x <= lx + 3; x++) // zadné nohy
    p.shade(x, y, FUR, (y >= 25 - up ? 0.15 : 0.4) + (x === lx ? 0.12 : 0));
  pDisk(p, 16, 15, 14, 9, (x, y, nx, ny) => p.shade(x, y, FUR, 0.62 - nx * 0.22 - ny * 0.2 + (hash2(x, y, 517) - 0.5) * 0.2)); // trup
  for (const [lx, up] of [[8, 1 - step], [20, step]]) {                                           // predné nohy s nechtami
    for (let y = 23; y <= 29 - up; y++) for (let x = lx; x <= lx + 3; x++) p.shade(x, y, FUR, (y >= 29 - up ? 0.15 : 0.5) - (x - lx) * 0.1);
    for (let x = lx; x <= lx + 3; x += 2) p.set(x, 29 - up, BONE2);
  }
  pDisk(p, 16, 20, 8, 6, (x, y, nx, ny, q) =>                                                       // hlava, tmavý okraj ju oddelí od trupu
    p.shade(x, y, FUR, q > 0.7 && ny < 0.2 ? 0.18 : 0.78 - nx * 0.25 - ny * 0.1 + (hash2(x, y, 911) - 0.5) * 0.12));
  for (const [x, y] of [[14, 13], [16, 13], [18, 13], [15, 12], [17, 12]]) p.shade(x, y, FUR, 0.85);  // chumáč srsti na temene
  p.set(12, 19, hexRGB('#0a0606')); p.set(13, 19, BLOOD2); p.set(19, 19, BLOOD2); p.set(20, 19, hexRGB('#0a0606')); // zlé oči
  for (let y = 22; y <= 28; y++) { p.shade(15, y, FUR, 0.42); p.shade(16, y, FUR, 0.25); }         // chobot
  p.shade(17, 28, FUR, 0.3); p.shade(17, 27, FUR, 0.3);                                             // stočený koniec
  for (const dir of [-1, 1]) {                                                                       // veľké kly zahnuté do strán a hore
    const bx = dir < 0 ? 13 : 18;
    for (const [dx, dy] of [[0, 23], [0, 24], [1, 25], [2, 26], [3, 27], [4, 27], [5, 26], [5, 25]]) {
      const x = bx + dir * dx;
      p.set(x, dy, BONE); p.set(x - dir, dy, dy >= 26 ? BONE2 : BONE);
    }
  }
  for (let x = 7; x <= 24; x++) { p.shade(x, 8, ORC_WOOD, 0.8 - (x - 7) * 0.025); p.shade(x, 9, ORC_WOOD, 0.4); } // plošina vežičky
  for (const x of [7, 24]) for (let y = 3; y <= 9; y++) p.shade(x, y, ORC_WOOD, x === 7 ? 0.75 : 0.35); // stĺpiky
  for (let x = 7; x <= 24; x++) p.shade(x, 3, ORC_WOOD, 0.65);                                        // zábradlie
  for (const [hx, lit] of [[11, true], [18, false]]) for (let y = 4; y <= 7; y++) for (let x = hx; x <= hx + 2; x++) // dvaja goblini
    p.shade(x, y, SKIN, (lit ? 0.85 : 0.6) - (x - hx) * 0.15 - (y === 7 ? 0.2 : 0));
  p.set(11, 5, BLOOD2); p.set(18, 5, BLOOD2);
  for (const bx of [14, 21]) for (let y = 2; y <= 7; y++) p.set(bx, y, ORC_WOOD[4]);                  // luky
  for (let y = 0; y <= 8; y++) p.shade(27, y, ORC_WOOD, 0.6);                                          // žrď so zástavou
  p.set(28, 0, BLOOD2); p.set(29, 0, BLOOD2); p.set(28, 1, BLOOD); p.set(29, 1, BLOOD); p.set(30, 1, BLOOD);
  return p.finish();
}
// ---- stavby orkského tábora (od misie 6) ----
// orkský katapult 18x18 (spredu, mieri na hráča): hrubý rám z kmeňov, rameno s kosteným hákom; loaded = rameno vzadu s balvanom
// šamanský totem 12x26: vyrezávaný kmeň s tvárami, na vrchole lebka s rohmi, zelené svetlo v očiach; glow = fáza žiary
function makeOrcTotem(glow) {
  const p = painter(12, 26);
  const EYE = hexRGB(glow ? '#c8ff7a' : '#5aff8a');
  for (let y = 6; y <= 25; y++) for (let x = 3; x <= 8; x++) p.shade(x, y, ORC_WOOD, 0.85 - (x - 3) * 0.12 + (y % 6 === 0 ? -0.25 : 0)); // kmeň
  for (const fy of [9, 15, 21]) { p.set(4, fy, EYE); p.set(7, fy, EYE); p.set(5, fy + 2, ORC_WOOD[0]); p.set(6, fy + 2, ORC_WOOD[0]); } // vyrezané tváre
  for (let x = 1; x <= 10; x++) p.shade(x, 12, ORC_WOOD, 0.6 - x * 0.03);                            // rameno s pierkami
  p.set(0, 13, BLOOD2); p.set(11, 13, BLOOD2); p.set(0, 14, BLOOD); p.set(11, 14, BLOOD);
  for (let y = 1; y <= 5; y++) for (let x = 3; x <= 8; x++) {                                          // lebka
    if ((y === 1 || y === 5) && (x === 3 || x === 8)) continue;
    p.set(x, y, (y === 3 && (x === 4 || x === 7)) ? EYE : x < 6 ? BONE : BONE2);
  }
  p.set(2, 0, BONE2); p.set(1, 1, BONE); p.set(9, 0, BONE2); p.set(10, 1, BONE);                       // rohy
  return p.finish();
}
// vojnový bubon 16x14: veľký bubon z kože na kostenej podstave, palice; hit = palica dole (úder)
function makeOrcDrum(hit) {
  const p = painter(16, 14);
  const HIDE = ['#3a2a1a', '#5a4430', '#7e6448', '#a88a64', '#ccb08a'].map(hexRGB);
  for (let y = 4; y <= 10; y++) for (let x = 2; x <= 13; x++) {                                         // telo bubna
    const t = (x - 2) / 11;
    p.shade(x, y, ORC_WOOD, (y === 4 || y === 10 ? 0.3 : 0.8 - t * 0.5) + ((x + y) % 4 === 0 && y > 4 && y < 10 ? -0.15 : 0));
  }
  for (let x = 2; x <= 13; x++) p.shade(x, 3, HIDE, 0.85 - (x - 2) * 0.04);                            // koža navrchu
  for (const x of [3, 7, 12]) for (let y = 5; y <= 9; y++) p.set(x, y, y % 2 ? BONE2 : BONE);        // šnúrovanie z kostí
  for (const lx of [3, 12]) for (let y = 11; y <= 13; y++) p.set(lx, y, BONE2);                        // nožičky
  for (let y = 11; y <= 12; y++) for (let x = 4; x <= 11; x++) p.shade(x, y, ORC_WOOD, 0.3);
  const sy = hit ? 2 : 0;                                                                               // palice s kosteným koncom
  pLine(p, 1, sy, 4, sy + 2, (x, y) => p.shade(x, y, ORC_WOOD, 0.7)); p.set(0, sy, BONE);
  pLine(p, 14, 2 - sy, 11, 2 - sy + 2, (x, y) => p.shade(x, y, ORC_WOOD, 0.5)); p.set(15, 2 - sy, BONE);
  return p.finish();
}
// stan posíl 22x18: kožený stan na kôl so zástavou, tmavý vchod, lebka nad ním
function makeOrcTent() {
  const p = painter(22, 18);
  const HIDE = ['#2a1c12', '#4a3020', '#6a4a30', '#8a6a48', '#a88a64'].map(hexRGB);
  for (let y = 3; y <= 17; y++) {
    const hw = (y - 2) * 0.72;
    for (let x = Math.floor(11 - hw); x <= Math.ceil(11 + hw); x++) {
      const t = (x - (11 - hw)) / (2 * hw + 1), seam = (x - 11) % 4 === 0;
      p.shade(x, y, HIDE, (seam ? 0.3 : 0.85 - t * 0.6) + (y % 5 === 0 ? -0.08 : 0));
    }
  }
  for (let y = 10; y <= 17; y++) { const hw = (y - 9) * 0.45; for (let x = Math.floor(11 - hw); x <= Math.ceil(11 + hw); x++) p.set(x, y, hexRGB('#140c08')); } // vchod
  for (let y = 0; y <= 4; y++) p.shade(11, y, ORC_WOOD, 0.7);                                            // kôl
  p.set(12, 0, BLOOD2); p.set(13, 0, BLOOD2); p.set(12, 1, BLOOD); p.set(13, 1, BLOOD); p.set(14, 1, BLOOD); // zástava
  for (let y = 6; y <= 8; y++) for (let x = 10; x <= 12; x++) p.set(x, y, (y === 7 && x !== 11) ? hexRGB('#1c140e') : x < 12 ? BONE : BONE2); // lebka
  return p.finish();
}
// ---- budovy tábora, z ktorých vychádzajú jednotky hordy (každá jednotka má svoju) ----
const HIDE_R = ['#2a1c12', '#4a3020', '#6a4a30', '#8a6a48', '#a88a64'].map(hexRGB);
const SKIN_G = ['#1e3a16', '#305c22', '#3e7a2a', '#62a03a', '#7cb848', '#9cd45a'].map(hexRGB);
const DARK = hexRGB('#140c08');
// sedlová strecha z koží (spoločná pre chatrče): od y0 po y1, šírka hw v strede
function hideRoof(p, cx, y0, y1, hw0, hw1, ramp) {
  for (let y = y0; y <= y1; y++) {
    const hw = hw0 + (hw1 - hw0) * (y - y0) / Math.max(1, y1 - y0);
    for (let x = Math.ceil(cx - hw); x <= Math.floor(cx + hw); x++) {
      const t = (x - (cx - hw)) / (2 * hw + 0.01);
      p.shade(x, y, ramp, (x - Math.round(cx)) % 4 === 0 ? 0.25 : 0.88 - t * 0.6);
    }
  }
}
// orkský barak 18x18: dlhý zrub so strechou z koží, dvere, štít so zástavou
function makeOrcBarracks() {
  const p = painter(18, 18);
  for (let y = 9; y <= 17; y++) for (let x = 2; x <= 15; x++) p.shade(x, y, ORC_WOOD, (y % 3 === 0 ? 0.3 : 0.75) - (x - 2) * 0.03); // zrub
  hideRoof(p, 8.5, 2, 9, 2, 8.5, HIDE_R);
  for (let y = 12; y <= 17; y++) for (let x = 7; x <= 10; x++) p.set(x, y, DARK);                      // dvere
  for (const x of [7, 10]) p.set(x, 11, BONE);
  for (let y = 0; y <= 4; y++) p.shade(15, y, ORC_WOOD, 0.6); p.set(16, 0, BLOOD2); p.set(17, 0, BLOOD2); p.set(16, 1, BLOOD); // zástava
  for (const x of [5, 12]) { p.set(x, 13, BONE); p.set(x, 14, BONE2); }                                // štíty s kosťou
  return p.finish();
}
// jama surovcov 18x14: kruh z kolov okolo tmavej jamy, kosti a zabodnutý kyjak
function makeBrutePit() {
  const p = painter(18, 14);
  pDisk(p, 9, 9, 8, 4.5, (x, y, nx, ny, q) => p.shade(x, y, ORC_STONE, q > 0.55 ? 0.55 - ny * 0.2 : 0.08));  // jama
  for (const [x, y] of [[6, 9], [11, 10], [9, 8]]) p.set(x, y, BONE2);                                  // kosti na dne
  for (let k = 0; k < 9; k++) { const a = Math.PI + k / 8 * Math.PI, x = Math.round(9 + Math.cos(a) * 8), y = Math.round(9 + Math.sin(a) * 4.5); // koly vzadu
    for (let yy = y - 4; yy <= y; yy++) p.shade(x, yy, ORC_WOOD, 0.75); p.set(x, y - 5, BONE); }
  for (const x of [2, 16]) for (let y = 7; y <= 12; y++) p.shade(x, y, ORC_WOOD, x === 2 ? 0.8 : 0.4);
  pLine(p, 13, 13, 16, 3, (x, y) => p.shade(x, y, ORC_WOOD, 0.85));                                     // kyjak
  for (let y = 1; y <= 3; y++) for (let x = 15; x <= 17; x++) p.shade(x, y, ORC_WOOD, 0.95 - (x - 15) * 0.2);
  p.set(16, 1, BONE);
  return p.finish();
}
// goblinská strelnica 18x16: slamený terč na stojane so šípmi, stojan s lukmi
function makeGoblinRange() {
  const p = painter(18, 16);
  const STRAW = ['#2e200c', '#6a4e1e', '#a8843a', '#dcba68'].map(hexRGB);
  for (const x of [3, 9]) for (let y = 8; y <= 15; y++) p.shade(x, y, ORC_WOOD, 0.6);                   // stojan terča
  pDisk(p, 6, 6, 5, 5, (x, y, nx, ny, q) => p.shade(x, y, STRAW, 0.9 - nx * 0.3 - ny * 0.3));          // terč
  pDisk(p, 6, 6, 2.6, 2.6, (x, y) => p.set(x, y, BLOOD)); p.set(6, 6, BLOOD2);
  for (const [x, y] of [[4, 4], [8, 7], [5, 8]]) { p.set(x, y, ORC_WOOD[1]); p.set(x + 1, y - 1, BONE); } // zapichnuté šípy
  for (let x = 12; x <= 17; x++) p.shade(x, 9, ORC_WOOD, 0.75);                                         // stojan s lukmi
  for (const x of [12, 17]) for (let y = 9; y <= 15; y++) p.shade(x, y, ORC_WOOD, 0.5);
  for (const x of [13, 15]) for (let y = 3; y <= 9; y++) p.set(x + (y === 3 || y === 9 ? 1 : 0), y, ORC_WOOD[5]);
  return p.finish();
}
// netopierí brloh 18x16: kamenná kopa s tmavým otvorom, nad ňou netopiere
function makeBatCave(f) {
  const p = painter(18, 16);
  pDisk(p, 9, 12, 9, 7, (x, y, nx, ny) => { if (y <= 15) p.shade(x, y, ORC_STONE, 0.7 - nx * 0.3 - ny * 0.2 + (hash2(x, y, 77) - 0.5) * 0.2); });
  pDisk(p, 9, 14, 4, 4, (x, y) => { if (y <= 15) p.set(x, y, DARK); });                                // jaskyňa
  p.set(7, 11, hexRGB('#f8d048')); p.set(10, 12, hexRGB('#f8d048'));                                    // oči v tme
  const BAT = hexRGB('#4a3460');
  for (const [bx, by] of [[4, 2 + f], [13, 1 + (1 - f)]]) { p.set(bx, by, BAT); p.set(bx - 1, by - f, BAT); p.set(bx + 1, by - f, BAT); p.set(bx - 2, by + 1 - f, BAT); p.set(bx + 2, by + 1 - f, BAT); }
  return p.finish();
}
// šamanská chatrč 16x20: okrúhla chatrč z koží s lebkami, z vrcholu stúpa zelený dym; f = fáza dymu
function makeShamanHut(f) {
  const p = painter(16, 20);
  for (let y = 8; y <= 19; y++) { const hw = Math.min(7, 1 + (y - 8) * 0.9); for (let x = Math.ceil(8 - hw); x <= Math.floor(8 + hw); x++) {
    const t = (x - (8 - hw)) / (2 * hw + 0.01); p.shade(x, y, HIDE_R, (y % 4 === 0 ? 0.3 : 0.85 - t * 0.55)); } }
  for (let y = 14; y <= 19; y++) for (let x = 6; x <= 9; x++) p.set(x, y, DARK);                        // vchod
  for (const [x, y] of [[4, 13], [11, 13]]) { p.set(x, y, BONE); p.set(x + 1, y, BONE2); p.set(x, y + 1, DARK); } // lebky
  const SMOKE = [hexRGB('#5aff8a'), hexRGB('#9cd45a'), hexRGB('#305c22')];
  for (let k = 0; k < 6; k++) { const y = 7 - k, x = 8 + Math.round(Math.sin(k * 1.3 + f * 2) * 1.5); p.set(x, y, SMOKE[k % 3]); if (k < 3) p.set(x + 1, y, SMOKE[(k + 1) % 3]); }
  return p.finish();
}
// medvedí brloh 20x16: hlinená kopa so zrubovým vchodom, škrabance od pazúrov, kosti pred vchodom
function makeBearDen() {
  const p = painter(20, 16);
  const EARTH = ['#1e140c', '#3a2818', '#5a4028', '#7a5a3a', '#967048'].map(hexRGB);
  pDisk(p, 10, 13, 10, 9, (x, y, nx, ny) => { if (y <= 15) p.shade(x, y, EARTH, 0.7 - nx * 0.3 - ny * 0.2 + (hash2(x, y, 41) - 0.5) * 0.18); });
  for (let y = 9; y <= 15; y++) for (let x = 6; x <= 13; x++) p.set(x, y, DARK);                        // vchod
  for (const x of [5, 14]) for (let y = 8; y <= 15; y++) p.shade(x, y, ORC_WOOD, x === 5 ? 0.8 : 0.45); // zrubový rám
  for (let x = 5; x <= 14; x++) p.shade(x, 8, ORC_WOOD, 0.75);
  for (const x of [15, 16, 17]) { p.set(x, 10 + (x - 15), EARTH[0]); p.set(x, 11 + (x - 15), EARTH[0]); } // škrabance
  p.set(8, 13, hexRGB('#f8d048')); p.set(11, 13, hexRGB('#f8d048'));                                    // oči
  p.set(3, 15, BONE); p.set(4, 14, BONE2); p.set(16, 15, BONE);
  return p.finish();
}
// prachareň 18x16: kamenná chatka, pred ňou sudy s výbušninou a výstražná lebka
function makePowderHut() {
  const p = painter(18, 16);
  for (let y = 5; y <= 15; y++) for (let x = 2; x <= 12; x++) p.shade(x, y, ORC_STONE, 0.75 - (x - 2) * 0.04 + ((x + y * 2) % 5 === 0 ? -0.2 : 0)); // kamenná chatka
  for (let x = 1; x <= 13; x++) { p.shade(x, 3, ORC_WOOD, 0.8); p.shade(x, 4, ORC_WOOD, 0.5); }       // strieška
  for (let y = 10; y <= 15; y++) for (let x = 6; x <= 8; x++) p.set(x, y, DARK);
  for (const [bx, by] of [[13, 11], [15, 13], [12, 14]]) {                                               // sudy s červeným pásom
    for (let y = by; y <= by + 2 && y <= 15; y++) for (let x = bx; x <= bx + 2; x++) p.shade(x, y, ORC_WOOD, y === by + 1 ? 0.2 : 0.75 - (x - bx) * 0.2);
    p.set(bx + 1, by + 1, BLOOD2);
  }
  for (let y = 0; y <= 4; y++) p.shade(16, y + 4, ORC_WOOD, 0.6);                                        // výstražná lebka na kole
  p.set(15, 3, BONE); p.set(16, 3, BONE); p.set(17, 3, BONE2); p.set(15, 4, DARK); p.set(17, 4, DARK); p.set(16, 2, BONE);
  return p.finish();
}
// vlčia ohrada 20x14: plot z kolov s bránkou, búda a vlčia hlava nad ňou
function makeWolfPen() {
  const p = painter(20, 14);
  const WOLF = ['#1c1c22', '#33333c', '#4e4e58', '#6e6e7a', '#9696a2'].map(hexRGB);
  for (let x = 0; x <= 19; x += 2) for (let y = 5 + (x % 4 === 0 ? 0 : 1); y <= 13; y++) p.shade(x, y, ORC_WOOD, y === 13 ? 0.3 : 0.7 - x * 0.015); // koly plota
  for (let x = 0; x <= 19; x++) { p.shade(x, 8, ORC_WOOD, 0.45); p.shade(x, 11, ORC_WOOD, 0.4); }    // priečky
  for (let y = 7; y <= 13; y++) for (let x = 8; x <= 11; x++) p.shade(x, y, ORC_WOOD, (x + y) % 3 === 0 ? 0.3 : 0.6); // bránka
  pDisk(p, 10, 3.5, 3, 2.5, (x, y, nx, ny) => p.shade(x, y, WOLF, 0.8 - nx * 0.3 - ny * 0.2));        // vlčia hlava nad bránkou
  p.set(8, 1, WOLF[3]); p.set(12, 1, WOLF[2]); p.set(9, 3, hexRGB('#f8d048')); p.set(11, 3, hexRGB('#f8d048')); p.set(10, 5, DARK);
  return p.finish();
}
// zahrotené koly 16x9 pred hradbami (misie 7+): dva prekrížené rady kolov s kostenými hrotmi
// koly v jemnej kresbe (plátno 32 × 20, v hre 16 × 10 bodov): ležiaci trám s kôrou a dva páry prekrížených zaostrených kolov
// s kostenými hrotmi a lanom v mieste kríženia; svetlo zľava, obrys okolo siluety
function makeStakesFine() {
  const W2 = 32, H2 = 20, px = new Array(W2 * H2).fill(null);
  const WOOD = ['#2a1a0e', '#3e2614', '#5a3a1e', '#6e4422', '#8a5a2e', '#a86c38', '#c48a50', '#c8945a'], BON = ['#8a8478', '#c8b890', '#e8dcc0'], ROPE = ['#8a6a40', '#c8b890'], K = '#1c140e';
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < W2 && y < H2) px[y * W2 + x] = c; };
  const stake = (x0, y0, x1, y1, front) => { // kol od päty (x0, y0) po hrot (x1, y1), 3 px hrubý, svetlá ľavá hrana
    const n = y0 - y1;
    for (let i = 0; i <= n; i++) {
      const y = y0 - i, x = Math.round(x0 + (x1 - x0) * i / n), tip = n - i;
      const w = tip < 2 ? 1 : tip < 4 ? 2 : 3;
      for (let k = 0; k < w; k++) {
        let c = tip < 4 ? BON[tip < 2 ? 2 : k === 0 ? 2 : 1] : WOOD[(front ? 4 : 2) + (k === 0 ? 2 : k === 1 ? 1 : 0)];
        if (tip >= 4 && (y + x0) % 5 === 0 && k === 1) c = WOOD[front ? 3 : 1]; // letokruhy
        set(x + k, y, c);
      }
    }
  };
  for (const sx of [2, 18]) stake(sx + 10, 17, sx + 1, 3, false);  // zadné koly (v tieni)
  for (let x = 0; x < W2; x++) {                                      // ležiaci trám s kôrou
    set(x, 13, WOOD[6]); set(x, 14, (x * 7) % 9 === 0 ? WOOD[3] : WOOD[5]); set(x, 15, (x * 5) % 7 === 0 ? WOOD[2] : WOOD[4]); set(x, 16, WOOD[3]); set(x, 17, WOOD[1]);
  }
  for (const sx of [2, 18]) {
    stake(sx, 18, sx + 10, 1, true);                                   // predné koly (na svetle)
    for (const [dx, dy, c] of [[4, 9, 0], [5, 9, 1], [6, 9, 0], [4, 10, 1], [5, 10, 0], [6, 10, 1]]) set(sx + dx, dy, ROPE[c]); // lano v mieste kríženia
  }
  const out = px.slice();                                              // obrys okolo siluety
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) if (!px[y * W2 + x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < W2 && ny < H2 && px[ny * W2 + nx]; })) out[y * W2 + x] = K;
  const c = document.createElement('canvas'); c.width = W2; c.height = H2;
  const x2 = c.getContext('2d'), id = x2.createImageData(W2, H2);
  out.forEach((col, i) => { if (!col) return; const rgb = hexRGB(col); id.data.set([rgb[0], rgb[1], rgb[2], 255], i * 4); });
  x2.putImageData(id, 0, 0);
  return lazyVariants({ c, w: 16, h: 10, hd: true, px: id });
}
function makeStakes() {
  const p = painter(16, 10);
  for (let x = 0; x <= 15; x++) { p.shade(x, 7, ORC_WOOD, 0.5 - x * 0.012); p.shade(x, 8, ORC_WOOD, 0.22); } // ležiaci trám
  for (const sx of [1, 9]) {
    pLine(p, sx + 5, 9, sx, 2, (x, y) => p.shade(x, y, ORC_WOOD, 0.3));                              // zadný kol (tieň)
    pLine(p, sx, 9, sx + 5, 1, (x, y) => { p.shade(x, y, ORC_WOOD, 0.82); p.shade(x + 1, y, ORC_WOOD, 0.5); }); // predný kol, svetlo zľava
    p.set(sx + 5, 0, BONE); p.set(sx + 6, 1, BONE2); p.set(sx, 1, BONE2);                               // kostené hroty
  }
  return p.finish();
}
// ---- Orkský veľkráľ (boss 10. misie) 26x30: koruna, kožušinový plášť, červená pelerína, obojručná sekera; step = krok nôh ----
function makeOrcKing(step) {
  const p = painter(26, 30);
  const SKIN = ['#1e3a16', '#305c22', '#3e7a2a', '#62a03a', '#7cb848', '#9cd45a'].map(hexRGB);
  const GOLDR = ['#4a3008', '#6e4a10', '#b88420', '#f8d048', '#fff070'].map(hexRGB);
  const MET = ['#16161c', '#26262e', '#44444f', '#6a6a7a', '#a8a8b8', '#e0e0ea'].map(hexRGB);
  const FUR = ['#1e1610', '#3a2e24', '#5a4a3a', '#7e6a52', '#a8927a', '#ccb89c'].map(hexRGB);
  const LEATHER = ['#140e0a', '#1e1610', '#2e2218', '#3e2e20'].map(hexRGB);
  const RED = ['#2e0806', '#4a100c', '#8c2018', '#c83020', '#e84838'].map(hexRGB);
  const lit = (x, x0, x1) => 1 - (x - x0) / Math.max(1, x1 - x0); // svetlo zľava
  // pelerína za telom
  for (let y = 12; y <= 25; y++) for (let x = 4; x <= 19; x++) p.shade(x, y, RED, 0.25 + lit(x, 4, 19) * 0.45 + ((x + (y >> 1)) % 5 === 0 ? -0.15 : 0));
  // nohy: kožené nohavice, železné čižmy
  for (const [lx, dy] of [[8, step ? -1 : 0], [13, step ? 0 : -1]]) for (let y = 24; y <= 29; y++) for (let x = lx; x <= lx + 3; x++) {
    const yy = y + dy; if (yy > 29) continue;
    p.shade(x, yy, y >= 27 ? MET : LEATHER, (y >= 27 ? 0.35 : 0.3) + lit(x, lx, lx + 3) * 0.4 + (y === 27 ? 0.25 : 0));
  }
  // trup: holá hruď s remeňmi, opasok so zlatou prackou
  for (let y = 13; y <= 23; y++) for (let x = 7; x <= 16; x++) {
    const bulge = Math.abs(x - 11.5) < 3 && y < 18 ? 0.08 : 0;
    p.shade(x, y, SKIN, 0.3 + lit(x, 7, 16) * 0.5 + bulge + (y === 16 && x % 4 === 1 ? -0.2 : 0));
  }
  pLine(p, 7, 13, 15, 21, (x, y) => p.shade(x, y, LEATHER, 0.9));                              // remeň cez hruď
  for (let x = 7; x <= 16; x++) { p.shade(x, 21, LEATHER, 0.9 - x * 0.02); p.shade(x, 22, LEATHER, 0.5); }
  for (let x = 10; x <= 13; x++) for (let y = 20; y <= 23; y++) p.shade(x, y, GOLDR, y === 20 || x === 10 ? 0.9 : 0.55); // pracka
  // ruky: ľavá visí s náramkom, pravá drží sekeru
  for (let y = 13; y <= 21; y++) for (let x = 3; x <= 5; x++) p.shade(x, y, y >= 17 && y <= 18 ? MET : SKIN, (y >= 17 && y <= 18 ? 0.55 : 0.35) + lit(x, 3, 5) * 0.4);
  for (let y = 13; y <= 18; y++) for (let x = 17; x <= 19; x++) p.shade(x, y, y === 16 ? MET : SKIN, 0.3 + lit(x, 17, 19) * 0.3);
  // kožušinový plášť na pleciach (nerovný okraj)
  for (let y = 9; y <= 15; y++) for (let x = 2; x <= 20; x++) {
    const edge = 13 + Math.round(hash2(x, 3, 77) * 2) - (x > 7 && x < 16 ? 2 : 0); // vpredu kratší – vidno hruď
    if (y > edge || (y === 9 && (x < 6 || x > 17))) continue;
    p.shade(x, y, FUR, 0.25 + lit(x, 2, 21) * 0.55 + (y === 9 ? 0.15 : 0) + (hash2(x, y, 91) - 0.5) * 0.3);
  }
  for (const sx of [3, 20]) { p.set(sx, 8, hexRGB('#eee6cc')); p.set(sx, 9, hexRGB('#a8a088')); }   // kostené hroty na pleciach
  // hlava: ťažké obočie, červené oči, kly
  for (let y = 3; y <= 11; y++) for (let x = 8; x <= 15; x++) {
    if ((y === 3 || y === 11) && (x === 8 || x === 15)) continue;
    p.shade(x, y, SKIN, 0.35 + lit(x, 8, 15) * 0.5 - (y === 6 ? 0.25 : 0));
  }
  for (const ex of [10, 13]) { p.set(ex, 7, RED[4]); p.set(ex + (ex === 10 ? -1 : 1), 7, RED[2]); }
  for (let x = 9; x <= 14; x++) p.shade(x, 10, SKIN, 0.15);                                      // ústa
  p.set(9, 9, hexRGB('#eee6cc')); p.set(14, 9, hexRGB('#a8a088')); p.set(9, 8, hexRGB('#eee6cc')); p.set(14, 8, hexRGB('#a8a088')); // kly
  // koruna: obruč, hroty, rubín
  for (let x = 8; x <= 15; x++) for (let y = 2; y <= 3; y++) p.shade(x, y, GOLDR, (y === 2 ? 0.85 : 0.5) + lit(x, 8, 15) * 0.15);
  for (const cx of [8, 10, 13, 15]) { p.shade(cx, 1, GOLDR, 0.75); if (cx === 10 || cx === 13) p.shade(cx, 0, GOLDR, 0.95); }
  p.set(11, 2, RED[4]); p.set(12, 2, RED[2]); p.set(11, 3, RED[3]); p.set(12, 3, RED[1]);
  // obojručná sekera: porisko a dvojitá čepeľ
  for (let y = 1; y <= 27; y++) p.shade(21, y, WOOD, (y % 5 === 0 ? 0.3 : 0.62));
  for (let y = 1; y <= 9; y++) {
    const hw = Math.round(3 - Math.abs(y - 5) * 0.55);
    for (let x = 21 - hw - 1; x <= 21 + hw + 1; x++) {
      if (x === 21) continue;
      const edge = Math.abs(x - 21) === hw + 1;
      p.shade(x, y, MET, edge ? 0.95 : 0.45 + lit(x, 17, 25) * 0.25);
    }
  }
  p.set(21, 0, MET[4]);
  return p.finish();
}

// ---- Medvedí jazdec (ork na medveďovi s kladivom) 22x24, pohľad spredu; step = krok labiek ----
function makeBearRider(step) {
  const p = painter(22, 24);
  const BEAR = ['#1a0e06', '#2e1a0c', '#4a2c16', '#6a4222', '#8a5a30', '#a8743e'].map(hexRGB);
  const SKIN = ['#1e3a16', '#305c22', '#3e7a2a', '#62a03a', '#7cb848', '#9cd45a'].map(hexRGB);
  const MET = ['#16161c', '#26262e', '#44444f', '#6a6a7a', '#a8a8b8', '#e0e0ea'].map(hexRGB);
  // zadné labky
  for (const [lx, up] of [[4, step], [15, 1 - step]]) for (let y = 17; y <= 23 - up; y++) for (let x = lx; x <= lx + 2; x++)
    p.shade(x, y, BEAR, (y >= 22 - up ? 0.2 : 0.5) + (x === lx ? 0.15 : 0));
  // trup medveďa (huňatý)
  pDisk(p, 10.5, 15, 9, 5.5, (x, y, nx, ny) => p.shade(x, y, BEAR, 0.62 - nx * 0.25 - ny * 0.2 + (hash2(x, y, 301) - 0.5) * 0.18));
  // predné labky s pazúrmi
  for (const [lx, up] of [[6, 1 - step], [13, step]]) {
    for (let y = 18; y <= 23 - up; y++) for (let x = lx; x <= lx + 2; x++) p.shade(x, y, BEAR, 0.6 - (x - lx) * 0.15 - (y - 18) * 0.03);
    for (let x = lx; x <= lx + 2; x++) p.set(x, 23 - up, hexRGB('#eee6cc'));
  }
  // hlava medveďa: uši, oči, svetlá papuľa, čierny nos
  pDisk(p, 10.5, 17.2, 4.6, 3.6, (x, y, nx, ny, q) => p.shade(x, y, BEAR, q > 0.8 ? 0.15 : 0.95 - nx * 0.25 - ny * 0.1)); // tmavý lem oddelí hlavu od trupu
  for (const ex of [6, 15]) { p.shade(ex, 13, BEAR, 0.6); p.shade(ex, 14, BEAR, 0.45); p.set(ex, 14, hexRGB('#3a2414')); }
  pDisk(p, 10.5, 19, 2.2, 1.4, (x, y, nx) => p.shade(x, y, STRAW, 0.7 - nx * 0.2));
  p.set(10, 18, hexRGB('#1c140e')); p.set(11, 18, hexRGB('#1c140e'));
  p.set(8, 16, hexRGB('#e84838')); p.set(13, 16, hexRGB('#e84838'));                         // zúrivé oči
  // ork v sedle: kožená zbroj, zelené ruky, železná prilba s rohmi
  for (let y = 5; y <= 11; y++) for (let x = 8; x <= 13; x++) p.shade(x, y, y <= 6 ? SKIN : BEAR, (y <= 6 ? 0.7 : 0.35) - (x - 8) * 0.06);
  for (let x = 8; x <= 13; x++) p.set(x, 9, MET[3]);                                           // opasok
  for (let y = 7; y <= 10; y++) { p.shade(7, y, SKIN, 0.75); p.shade(14, y, SKIN, 0.4); }       // ruky
  for (let y = 1; y <= 4; y++) for (let x = 8; x <= 13; x++) p.shade(x, y, MET, (y === 1 ? 0.85 : 0.55) - (x - 8) * 0.07); // prilba
  p.set(9, 4, hexRGB('#e84838')); p.set(12, 4, hexRGB('#e84838'));                            // oči v priezore
  p.set(7, 1, hexRGB('#eee6cc')); p.set(6, 0, hexRGB('#eee6cc')); p.set(14, 1, hexRGB('#a8a088')); p.set(15, 0, hexRGB('#a8a088')); // rohy
  // kladivo: porisko z pravej ruky, ťažká železná hlava hore
  pLine(p, 15, 10, 18, 4, (x, y) => p.shade(x, y, WOOD, 0.6));
  for (let y = 0; y <= 4; y++) for (let x = 16; x <= 21; x++) p.shade(x, y, MET, (y === 0 || x === 16 ? 0.9 : 0.5) - (x - 16) * 0.04);
  p.set(18, 2, RIVET); p.set(20, 2, RIVET);
  return p.finish();
}

// ---- Vlčí jazdec (goblin na sivom vlkovi s dýkou) 16x17, pohľad spredu; step = krok labiek ----
function makeWolfRider(step) {
  const p = painter(16, 17);
  const WOLF = ['#1e1e26', '#34343e', '#4e4e5a', '#6e6e7c', '#9090a0', '#b8b8c6'].map(hexRGB);
  const SKIN = ['#305c22', '#3e7a2a', '#62a03a', '#7cb848', '#9cd45a'].map(hexRGB);
  for (const [lx, up] of [[3, step], [10, 1 - step]]) for (let y = 12; y <= 16 - up; y++) for (let x = lx; x <= lx + 1; x++) // labky
    p.shade(x, y, WOLF, y === 16 - up ? 0.15 : 0.6 - (x - lx) * 0.2);
  pDisk(p, 7.5, 11, 6.5, 3.5, (x, y, nx, ny) => p.shade(x, y, WOLF, 0.6 - nx * 0.25 - ny * 0.15 + (hash2(x, y, 311) - 0.5) * 0.15)); // trup
  // hlava vlka: špicaté uši, úzky ňufák
  pDisk(p, 7.5, 12.2, 3.4, 2.6, (x, y, nx, ny, q) => p.shade(x, y, WOLF, q > 0.75 ? 0.12 : 0.9 - nx * 0.3)); // hlava s tmavým lemom
  for (const [ex, v] of [[4, 0.8], [11, 0.45]]) { p.shade(ex, 8, WOLF, v); p.shade(ex, 9, WOLF, v); p.shade(ex + (ex === 4 ? 1 : -1), 9, WOLF, v - 0.1); p.shade(ex, 7, WOLF, v + 0.1); } // špicaté uši
  for (let y = 13; y <= 15; y++) { p.shade(7, y, WOLF, 0.98); p.shade(8, y, WOLF, 0.8); }   // ňufák
  p.set(7, 16, hexRGB('#1c140e')); p.set(8, 16, hexRGB('#1c140e'));                              // nos
  p.set(6, 11, hexRGB('#f8d048')); p.set(9, 11, hexRGB('#f8d048'));                              // žlté oči
  // goblin v sedle: zelená hlava so špicatými ušami, kožená vesta, dýka
  for (let y = 4; y <= 8; y++) for (let x = 6; x <= 9; x++) p.shade(x, y, y <= 5 ? SKIN : WOOD, (y <= 5 ? 0.8 : 0.4) - (x - 6) * 0.08);
  for (let y = 1; y <= 3; y++) for (let x = 6; x <= 9; x++) p.shade(x, y, SKIN, 0.85 - (x - 6) * 0.1);
  p.set(5, 2, SKIN[3]); p.set(10, 2, SKIN[1]);                                                    // uši
  p.set(7, 2, hexRGB('#e84838')); p.set(8, 2, hexRGB('#e84838'));                                 // oči
  p.set(11, 6, hexRGB('#62a03a')); p.set(12, 5, hexRGB('#bcc0cc')); p.set(13, 4, hexRGB('#f4f4f8')); // ruka s dýkou
  return p.finish();
}

// ---- Sokol hráča 13x9 (pohľad zhora-spredu): hnedé krídla s pruhmi, svetlá hruď, modrá páska; up = krídla hore ----
const FALCON = ['#2a1a0e', '#4a2e18', '#6e4826', '#8e6436', '#b08850', '#d8c0a0'].map(hexRGB);
function makeFalcon(up) {
  const p = painter(13, 9);
  for (let x = 0; x <= 12; x++) {                                        // krídla
    const dx = Math.abs(x - 6); if (dx < 1) continue;
    const yw = up ? 4 - Math.round(dx * 0.6) : 3 + Math.round(dx * 0.35);
    for (let y = yw; y <= yw + (dx > 4 ? 0 : 1); y++) p.shade(x, y, FALCON, (x < 6 ? 0.75 : 0.45) - (dx % 2 ? 0.15 : 0));
  }
  for (let y = 2; y <= 7; y++) for (let x = 5; x <= 7; x++) p.shade(x, y, FALCON, y <= 3 ? 0.55 : 0.92 - (x - 5) * 0.1); // telo, svetlá hruď
  p.set(6, 1, FALCON[3]); p.set(6, 2, hexRGB('#f8d048'));                                     // hlava, zobák
  p.set(5, 2, hexRGB('#1c140e')); p.set(7, 2, hexRGB('#1c140e'));                             // oči
  p.set(5, 5, hexRGB('#3c64c8')); p.set(6, 5, hexRGB('#5a86e8')); p.set(7, 5, hexRGB('#3c64c8')); // modrá páska (sokol kráľa)
  for (const x of [5, 7]) p.set(x, 8, FALCON[1]);                                              // chvost
  return p.finish();
}
// sokoliareň 16x28: drevená vežička s bidlami, sokol na vrchole, modrá strieška
function makeFalconry() {
  const p = painter(16, 28);
  for (let y = 12; y <= 26; y++) for (let x = 3; x <= 12; x++) {                              // drevené telo
    let v = 0.6 - (x - 3) / 9 * 0.25 + (hash2(x, y, 321) - 0.5) * 0.1;
    if ((x - 3) % 3 === 2) v -= 0.18;
    if (y === 26) v -= 0.2;
    p.shade(x, y, WOOD, v);
  }
  for (let y = 19; y <= 26; y++) for (let x = 6; x <= 9; x++) p.shade(x, y, WOOD, y === 19 ? 0.1 : 0.3 + (x % 2) * 0.08); // dvere
  for (const wy of [14]) for (let x = 7; x <= 8; x++) for (let y = wy; y <= wy + 1; y++) p.set(x, y, DARKWIN);
  pGable(p, 7.5, 5, 11, 6.5, ROOF_BLUE);                                                        // strieška
  for (const [bx, by] of [[0, 16], [13, 20]]) for (let x = bx; x <= bx + 2; x++) p.shade(x, by, WOOD, 0.7);   // bidlá
  // sokol na vrchole strechy
  for (let y = 1; y <= 4; y++) for (let x = 6; x <= 9; x++) p.shade(x, y, FALCON, y === 1 ? 0.6 : 0.9 - (x - 6) * 0.15);
  p.set(8, 1, hexRGB('#f8d048')); p.set(7, 1, hexRGB('#1c140e')); p.set(5, 3, FALCON[2]); p.set(10, 3, FALCON[1]);
  // rukavica sokoliara na bidle vpravo
  p.set(14, 19, hexRGB('#a86c38')); p.set(14, 18, FALCON[3]);
  return p.finish();
}

// ---- Vodný mlyn (32x32): kamenné prízemie, hrázdené poschodie, slamená strecha, koleso s lopatkami a žľab ----
const STRAW = ['#2e200c', '#4a3614', '#6a4e1e', '#8a6a2a', '#a8843a', '#c49e4e', '#dcba68', '#ecd28a'].map(hexRGB);
// koleso mlyna: stred v sprite mlyna (vodorovne), polomer s lopatkami ~8,4 px
const MILL_WHEEL = { cx: 10, frames: 6 }; // koleso mierne prekrýva roh múru
// jedna snímka otáčajúceho sa kolesa (19x19, stred 9,9): súvislá obruč, 8 tenkých lúčov, 8 lopatiek
function makeMillWheel(rot) {
  const p = painter(19, 19), C = 9;
  for (let y = 0; y < 19; y++) for (let x = 0; x < 19; x++) {
    const dx = x - C, dy = y - C, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx) - rot;
    const light = -(dx + dy) / 40;
    if (r >= 5.3 && r <= 7.1) p.shade(x, y, WOOD, (r < 6.1 ? 0.36 : 0.62) + light);                       // obruč
    else if (r > 7.1 && r <= 8.4 && Math.abs(Math.sin(a * 4)) < 0.42) p.shade(x, y, WOOD, 0.55 + light); // lopatky
  }
  // obrys len obruči a lopatkám; lúče a náboj sa dokreslia bez obrysu, aby medzi nimi bolo vidieť pozadie
  const spr = p.finish(), cx = spr.c.getContext('2d');
  spr.px = null; // na plátno sa ešte dokresľuje – uložené pixely by neboli úplné
  const px = (x, y, col) => { cx.fillStyle = rgbStr(col); cx.fillRect(x, y, 1, 1); };
  for (let k = 0; k < 8; k++) { // lúče ako tenké čiary – rovnaká hrúbka pri každom natočení
    const ang = rot + k * Math.PI / 4, ca = Math.cos(ang), sa = Math.sin(ang);
    for (let r = 1.6; r < 5.6; r += 0.2) {
      const x = Math.round(C + ca * r), y = Math.round(C + sa * r);
      px(x, y, pickRamp(WOOD, 0.42 - (x - C + y - C) / 40, x, y));
    }
  }
  for (let y = 7; y <= 11; y++) for (let x = 7; x <= 11; x++) { // náboj s obrysom
    const r = Math.hypot(x - C, y - C);
    if (r <= 1.6) px(x, y, r < 0.8 ? RIVET : IRON); else if (r <= 2.3) px(x, y, hexRGB(PAL.K));
  }
  return spr;
}
function makeMill() {
  const p = painter(36, 32); // rezerva vpravo pre presah strechy a obrys múru
  const BX0 = 16, BX1 = 31, AX = 23.5, DOOR = 22, WIN = 26; // múry budovy, os strechy, dvere, okno
  // kamenné prízemie – riadky kvádrov s maltou, svetlo zľava
  for (let y = 20; y <= 30; y++) for (let x = BX0; x <= BX1; x++) {
    const row = Math.floor((y - 20) / 3), mortarH = (y - 20) % 3 === 2, mortarV = (x + row * 3) % 6 === 0;
    let v = 0.62 - (x - BX0) / (BX1 - BX0) * 0.25 + (hash2(x, y, 171) - 0.5) * 0.12;
    if ((y - 20) % 3 === 0) v += 0.08;
    if (mortarH || mortarV) v = 0.18;
    p.shade(x, y, RAMP.stone, v);
  }
  // drevené dvere s kovaním
  for (let y = 23; y <= 30; y++) for (let x = DOOR; x <= DOOR + 4; x++) {
    if (y === 23 && (x === DOOR || x === DOOR + 4)) continue;
    const edge = x === DOOR || x === DOOR + 4 || y === 23;
    p.shade(x, y, WOOD, edge ? 0.12 : 0.5 - (x - DOOR) * 0.05 + ((x - DOOR) % 2 ? -0.08 : 0));
  }
  p.set(DOOR + 3, 27, RIVET); p.shade(DOOR + 1, 26, WOOD, 0.75); p.shade(DOOR + 1, 28, WOOD, 0.75);
  // hrázdené poschodie: omietka, trámy, šikmé vzpery
  const MID = 23;
  for (let y = 12; y <= 19; y++) for (let x = BX0; x <= BX1; x++) {
    const beam = x === BX0 || x === BX1 || x === MID || y === 12 || y === 19;
    const brace = (x < MID && x - BX0 === y - 12) || (x > MID && BX1 - x === y - 12);
    if (beam) p.shade(x, y, WOOD, x === BX0 || y === 12 ? 0.55 : 0.3);
    else if (brace) p.shade(x, y, WOOD, 0.4);
    else p.shade(x, y, PLASTER, 0.66 - (x - BX0) / (BX1 - BX0) * 0.22 + (hash2(x, y, 173) - 0.5) * 0.1);
  }
  // okienko so svetlom
  for (let y = 14; y <= 17; y++) for (let x = WIN; x <= WIN + 3; x++) {
    const frame = x === WIN || x === WIN + 3 || y === 14 || y === 17, cross = x === WIN + 1 || y === 15;
    p.set(x, y, frame ? WOOD[1] : cross ? WOOD[2] : (y === 16 && x === WIN + 2 ? GLOW2 : DARKWIN));
  }
  // slamená strecha s vrstvami a presahom
  for (let y = 0; y <= 12; y++) {
    const hw = (y + 1.5) / 13 * 9.8;
    for (let x = Math.floor(AX - hw); x <= Math.ceil(AX + hw); x++) {
      if (x < 0 || x > 35) continue;
      const nx = (x - AX) / hw;
      if (Math.abs(nx) > 1.05) continue;
      let v = 0.66 - nx * 0.32 + (hash2(x, y, 177) - 0.5) * 0.14;
      if ((x * 3 + y * 5) % 7 === 0) v -= 0.16;
      if (y % 4 === 3) v -= 0.18;
      if (y === 12) v = 0.1;
      if (y <= 1) v += 0.12;
      p.shade(x, y, STRAW, v);
    }
  }
  return p.finish();
}

const BSPR = {};
function initBuildingSprites() {
  BSPR.hall = [1, 2, 3, 4, 5].map(l => CASTLE_ART.lv[l - 1] ? artBuilding(CASTLE_ART, l - 1) : makeHall(l)); // hrad z PixelLabu (castle-art.js), chýbajúce úrovne zatiaľ stará kresba
  BSPR.tower = TOWER_ART.lv.map((_, i) => artBuilding(TOWER_ART, i)); // strážna veža z PixelLabu (tower-art.js), 5 úrovní
  BSPR.mage = FIRE_TOWER_ART.lv.map((_, i) => artBuilding(FIRE_TOWER_ART, i, 'fire')); // plápolajúci plameň namiesto zástav // ohnivá veža z PixelLabu (fire-tower-art.js); stará kresba: makeMageTower
  BSPR.mageIce = FIRE_TOWER_ART.lv.map((_, i) => artBuilding(FIRE_TOWER_ART, i, 'ice')); // ohnivá veža prepnutá na ľad: bledomodrý plameň
  BSPR.pitch = PITCH_TOWER_ART.lv.map((_, i) => artBuilding(PITCH_TOWER_ART, i)); // smolná veža z PixelLabu (pitch-tower-art.js), len ľudia
  BSPR.icetower = [1, 2, 3, 4, 5].map(l => makeIceTower(l));
  // balistová veža z PixelLabu (ballista-tower-art.js, zatiaľ jedna kresba pre všetky úrovne) a na jej plošine otočná balista v 8 smeroch (ballista-turret-art.js)
  if (typeof BALLISTA_TOWER_ART !== 'undefined') { const s = artBuilding(BALLISTA_TOWER_ART, 0, false); BSPR.ballista = [s, s, s, s, s]; }
  else BSPR.ballista = [1, 2, 3, 4, 5].map(l => makeBallistaTower(l));
  BSPR.ballistaTurret = typeof BALLISTA_TURRET_ART !== 'undefined' ? BALLISTA_TURRET_ART.lv.map((_, i) => artBuilding(BALLISTA_TURRET_ART, i, false)) : null; // smery ako postavy: 0 vpravo, 2 dole, 6 hore
  BSPR.barracks = artBuilding(BARRACKS_ART, 0, false); // kasárne z PixelLabu (barracks-art.js), jedna podoba pre všetky úrovne; stará kresba: makeBarracks
  BSPR.pit = typeof PIT_ART !== 'undefined' ? artBuilding(PIT_ART, 0, false) : makePit(); // jama s ostňami z PixelLabu (jemná kresba, jedno políčko)
  BSPR.mine = artBuilding(MINE_ART, 0, false); // zlatá baňa z PixelLabu (mine-art.js); stará kresba: makeMine
  BSPR.chapel = artBuilding(CHAPEL_ART, 0, false); // kaplnka z PixelLabu (chapel-art.js), jedna podoba pre všetky úrovne; stará kresba: makeChapel
  if (typeof FIRETRAP_ART !== 'undefined') { // horiaca jama z PixelLabu: žeravé uhlíky plápolajú (farby ohňa v celej kresbe)
    const fp = artBuilding(FIRETRAP_ART, 0, false);
    fp.frames = fireFrames(fp.px, FIRE_RAMP, true); fp.fps = 9;
    BSPR.firepit = fp;
  } else BSPR.firepit = makeFirepit();
  BSPR.beartrap = makeBeartrap();
  BSPR.workshop = artBuilding(WORKSHOP_ART, 0, false); // dielňa z PixelLabu (workshop-art.js); stará kresba: makeWorkshop
  BSPR.range = artBuilding(RANGE_ART, 0, false); // strelnica z PixelLabu (range-art.js), jedna podoba pre všetky úrovne; stará kresba: makeRange
  BSPR.stables = artBuilding(STABLES_ART, 0, false); // stajne z PixelLabu (stables-art.js), jedna podoba pre všetky úrovne; stará kresba: makeStables
  BSPR.armory = artBuilding(ARMORY_ART, 0, false); // zbrojnica z PixelLabu (armory-art.js), jedna podoba pre všetky úrovne; stará kresba: makeArmory
  BSPR.orcKeep = makeOrcKeep(2); // pevnosť v tábore hordy (úroveň 2)
  BSPR.orcTower = [1, 2, 3, 4, 5].map(l => makeOrcTower(false, l)); // veža tábora hordy: ork spredu, pozerá na hráča
  BSPR.stakes = makeStakesFine(); // koly v jemnej kresbe; stará kresba: makeStakes
  BSPR.stake = BSPR.stakes; // koly hráča za orkov (rovnaký obrázok ako koly v tábore hordy)
  BSPR.orcTrebuchet = [makeOrcTrebuchet(3, false, true), makeOrcTrebuchet(3, true, true)]; // trebuchet tábora hordy strieľa nadol k hráčovi
  BSPR.orcTotem = [makeOrcTotem(false), makeOrcTotem(true)];
  BSPR.orcDrum = [makeOrcDrum(false), makeOrcDrum(true)];
  BSPR.orcTent = makeOrcTent();
  BSPR.orcBarracks = makeOrcBarracks();
  BSPR.brutePit = makeBrutePit();
  BSPR.goblinRange = makeGoblinRange();
  BSPR.batCave = [makeBatCave(0), makeBatCave(1)];
  BSPR.shamanHut = [makeShamanHut(0), makeShamanHut(1)];
  BSPR.bearDen = makeBearDen();
  BSPR.powderHut = makePowderHut();
  BSPR.wolfPen = makeWolfPen();
  SPR.orcKing = [makeOrcKing(0), makeOrcKing(1)];
  SPR.bear = [makeBearRider(0), makeBearRider(1)];
  SPR.giantRam = [makeGiantRam(0), makeGiantRam(1)];
  SPR.mammoth = [makeMammoth(0), makeMammoth(1)];
  SPR.wolf = [makeWolfRider(0), makeWolfRider(1)];
  SPR.falcon = [makeFalcon(true), makeFalcon(false)];
  BSPR.falconry = artBuilding(FALCONRY_ART, 0, false); // sokoliareň z PixelLabu (falconry-art.js), jedna podoba pre všetky úrovne; stará kresba: makeFalconry
  BSPR.mill = makeMill();
  // 8-násobná súmernosť: 45° otočenia rozdelených do snímok sa plynulo opakuje
  BSPR.millWheel = Array.from({ length: MILL_WHEEL.frames }, (_, i) => makeMillWheel(i / MILL_WHEEL.frames * Math.PI / 4));
  BSPR.wall = [];
  for (let l = 1; l <= 5; l++) { BSPR.wall[l - 1] = []; const lv = WALL_ART.lv[l - 1]; for (let m = 0; m < (lv ? lv.length : 16); m++) BSPR.wall[l - 1][m] = lv ? artBuilding({ chars: WALL_ART.chars, pal: WALL_ART.pal, lv }, m, false) : makeWall(m, l); } // z PixelLabu: 3 × 16 variantov (zvislý úsek v strede, vľavo, vpravo) // hradby z PixelLabu (wall-art.js), chýbajúce úrovne stará kresba
  BSPR.gatehouse = [1, 2, 3, 4, 5].map(l => makeGatehouse(l));
  // brány z PixelLabu (wall-art.js): vodorovný úsek hradby s bránou v ráme hradby, zástavy ako na vežiach vejú
  // v = tá istá brána zboku (GnB.png) – na zvislej hradbe namiesto prednej kresby
  const gateSpr = rows => artBuilding({ chars: WALL_ART.chars, pal: WALL_ART.pal, lv: [rows] }, 0);
  BSPR.gateArt = (WALL_ART.gate || []).map(gt => gt ? Object.assign(gateSpr(gt.rows), { flags: gt.flags, v: gt.v ? gateSpr(gt.v) : null }) : null);
  // ikona brány: hradba + strážnica (kamenná)
  const ga1 = BSPR.gateArt[1], tall = ga1 && ga1.w > 16; // vysoká brána (B*.png) je širšia a vyššia – ikonou je ona sama v plnom rozlíšení
  const ic = document.createElement('canvas'); ic.width = 16; ic.height = 33;
  const ix = ic.getContext('2d'); ix.imageSmoothingEnabled = false;
  if (ga1 && !tall) ix.drawImage(ga1.c, 0, -5, 16, 32);
  else { ix.drawImage(BSPR.wall[1][10].c, 0, 9); ix.drawImage(BSPR.gatehouse[1].c, 0, 0); }
  BSPR.gateIcon = tall ? ga1 : spriteFromCanvas(ic);
  // hradby nemŕtvych: úroveň 1 = ľudská drevená hradba v palete palisády okolo citadely UTH1 (tmavé spráchnivené drevo), strechy brány tmavý kameň citadely, zástavky tyrkysové; vyššie úrovne zatiaľ ľudské
  const UNDEAD_WALL_PAL = { '#2a0e0c': '#1a1614', '#1c140e': '#1a1614', '#1e120a': '#1a1614', '#160e0e': '#1a1614', '#190f0c': '#1a1614', '#1f120d': '#1a1614', '#26150e': '#1a1614', '#3e2614': '#1a1614', '#3c2618': '#1a1614', '#321e14': '#1a1614',
    '#5a3a1e': '#4a3220', '#4f331f': '#4a3220', '#593922': '#4a3220', '#6e4422': '#4a3220', '#8a5a2e': '#4a3220', '#a86c38': '#6a4a30', '#c48a50': '#8a6440',
    '#4a1612': '#1a1614', '#6c2018': '#2e2e34', '#8c2c1c': '#44444a', '#b03c24': '#5a5a60', '#3e3b44': '#2e2e34', '#636167': '#5a5a60', '#3c64c8': '#35ddda', '#22337a': '#1e8a88' };
  const uwPal = WALL_ART.pal.map(c => UNDEAD_WALL_PAL[c] || c);
  USPR.wall = BSPR.wall.slice(); if (WALL_ART.lv[0]) USPR.wall[0] = WALL_ART.lv[0].map((_, m) => artBuilding({ chars: WALL_ART.chars, pal: uwPal, lv: WALL_ART.lv[0] }, m, false));
  if (typeof UNDEAD_WALL_ART !== 'undefined') UNDEAD_WALL_ART.lv.forEach((lv, l) => { if (lv) USPR.wall[l] = lv.map((_, m) => artBuilding({ chars: UNDEAD_WALL_ART.chars, pal: UNDEAD_WALL_ART.pal, lv }, m, false)); }); // vlastné hradby nemŕtvych z PixelLabu (UW1, UW2…), vyššie úrovne zatiaľ ľudské
  const ug = WALL_ART.gate && WALL_ART.gate[0], ugSpr = rows => artBuilding({ chars: WALL_ART.chars, pal: uwPal, lv: [rows] }, 0);
  USPR.gateArt = BSPR.gateArt.slice(); if (ug) USPR.gateArt[0] = Object.assign(ugSpr(ug.rows), { flags: ug.flags, v: ug.v ? ugSpr(ug.v) : null });
  if (typeof UNDEAD_WALL_ART !== 'undefined') (UNDEAD_WALL_ART.gate || []).forEach((gt, l) => { // vlastné brány nemŕtvych z PixelLabu (UG1, UG1B…)
    const sp = rows => artBuilding({ chars: UNDEAD_WALL_ART.chars, pal: UNDEAD_WALL_ART.pal, lv: [rows] }, 0, false); // bez vejúcich zástav – strecha vežičky by sa vzala za zástavu a prefarbila na modrú
    if (gt) USPR.gateArt[l] = Object.assign(sp(gt.rows), { flags: gt.flags, v: gt.v ? sp(gt.v) : null });
  });
  // púštne hradby z PixelLabu (desert-wall-art.js): úrovne 1–3 = DW1 + vežička DWT1, úrovne 4–5 = svetlá chrámová DW2 + DWT2 (od hradu 4); brány zatiaľ ľudské
  DSPR.wall = BSPR.wall.slice(); DSPR.gateArt = BSPR.gateArt.slice();
  if (typeof DESERT_WALL_ART !== 'undefined') {
    if (!DESERT_WALL_ART.mapped) { const M = [0, 0, 0, 1, 1]; for (const k of ['lv', 'thick', 'front', 'gate']) if (Array.isArray(DESERT_WALL_ART[k])) DESERT_WALL_ART[k] = M.map(i => DESERT_WALL_ART[k][i]); DESERT_WALL_ART.mapped = true; } // súbor má 2 kresby (DW1, DW2), úrovne 1–3 → DW1, 4–5 → DW2
    DESERT_WALL_ART.lv.forEach((lv, l) => { if (lv) DSPR.wall[l] = lv.map((_, m) => artBuilding({ chars: DESERT_WALL_ART.chars, pal: DESERT_WALL_ART.pal, lv }, m, false)); });
    (DESERT_WALL_ART.gate || []).forEach((gt, l) => { const sp = rows => artBuilding({ chars: DESERT_WALL_ART.chars, pal: DESERT_WALL_ART.pal, lv: [rows], pennants: [poleTops(rows)], pennantSize: [8, 5], pennantKeep: true }, 0, 'ownFlag'); /* holé žrde brány: zlatá zástavka doprava */ if (gt) DSPR.gateArt[l] = Object.assign(sp(gt.rows), { flags: gt.flags, v: gt.v ? sp(gt.v) : null }); });
  }
  // orkské podoby stavieb hráča: budovy hordy, ktoré už poznáme z tábora, plus palisáda, brána a jedový kotol
  Object.assign(OBSPR, {
    hall: [1, 2, 3, 4, 5].map(l => typeof ORC_CASTLE_ART !== 'undefined' && ORC_CASTLE_ART.lv[l - 1] ? artBuilding(ORC_CASTLE_ART, l - 1, 'ownFlag') : makeOrcKeep(l)), // pevnosť z PixelLabu (orc-castle-art.js), chýbajúce úrovne stará kresba
    tower: [1, 2, 3, 4, 5].map(l => makeOrcTower(true, l)),
    mage: [1, 2, 3, 4, 5].map(l => makeOrcFireTotem(l)), icetower: [1, 2, 3, 4, 5].map(l => makeOrcPoison(l)),
    ballista: makeOrcTrebuchet(3), ballistaFired: makeOrcTrebuchet(3, true), // trebuchet hráča strieľa nahor, nevylepšuje sa
    barracks: BSPR.orcBarracks, range: BSPR.goblinRange, stables: BSPR.wolfPen, armory: BSPR.brutePit, falconry: BSPR.batCave[0],
    chapel: BSPR.shamanHut[0], workshop: BSPR.orcTent,
  });
  // púštny hrad z PixelLabu (desert-castle-art.js, 5 úrovní: kočovný tábor → zlatý chrám slnka, 2026-12-12), zlatá trojuholníková zástava veje
  if (typeof DESERT_CASTLE_ART !== 'undefined') DESERT_CASTLE_ART.pennants = [ // vrchy žrdí v kresbe (1 / 2 / 2 / 2 / 4 zástavy); na 1. úrovni zástavka pod hlavou šakala
    [[55, 9, 1]], [[32, 21, 1], [77, 21, 1]], [[44, 1, 1], [65, 1, 1]], [[44, 1, 1], [65, 1, 1]], [[44, 1, 1], [65, 1, 1], [30, 17, 1], [79, 17, 1]]];
  if (typeof DESERT_CASTLE_ART !== 'undefined') DSPR.hall = DESERT_CASTLE_ART.lv.map((_, i) => artBuilding(DESERT_CASTLE_ART, i, 'ownFlag'));
  // elfský hrad z PixelLabu (elf-castle-art.js, 5 úrovní: lesný tábor → kráľovský strom, 2026-12-21); zelené zástavy sú v kresbe
  if (typeof ELF_CASTLE_ART !== 'undefined') ESPR.hall = ELF_CASTLE_ART.lv.map((_, i) => artBuilding(ELF_CASTLE_ART, i, false));
  // hrad trpaslíkov z PixelLabu (nordic-castle-art.js, TTH1–5: banícky tábor → trón pod horou, 2026-12-25); žrde dokreslil tools/ncastle_fix.py, na nich vejú fialové zástavky
  if (typeof NORDIC_CASTLE_ART !== 'undefined') {
    const top = [[31, 13, 1], [92, 13, 1]], two = [[32, 10, 1], [92, 10, 1]], four = [...two, [9, 24, 1], [115, 24, 1]];
    Object.assign(NORDIC_CASTLE_ART, { pennants: [top, two, two, four, four], pennantSize: [8, 5], pennantKeep: true, pennantRamp: PENNANT_NORDIC });
    nordicArt('hall', NORDIC_CASTLE_ART, 'ownFlag');
  }
  // veže trpaslíkov z PixelLabu (prevod tools/ntower_fix.py): kušová (TAT1–5, na žrdi fialová zástavka), taviaca (TT2–5, na mieste smolnej) a runová (RT3–5, na mieste ohnivej);
  // pri výleve sa rozžiari kov a pec, pri otrase runy
  if (typeof NORDIC_TOWER_ART !== 'undefined') { Object.assign(NORDIC_TOWER_ART, { pennants: [[[23, 3, 1]], [[23, 3, 1]], [[24, 1, 1]], [[24, 1, 1]], [[24, 1, 1]]], pennantSize: [8, 5], pennantKeep: true, pennantRamp: PENNANT_NORDIC }); nordicArt('tower', NORDIC_TOWER_ART, 'ownFlag'); }
  if (typeof NORDIC_FOUNDRY_ART !== 'undefined') { const F = NORDIC_FOUNDRY_ART.lv.map((_, i) => artBuilding(NORDIC_FOUNDRY_ART, i, false)), L = F.map(s => litOverlay(s, null, (h, q, v) => h >= 10 && h <= 55 && q >= 0.3 && (v >= 0.99 || h < 35 && q >= 0.8 && v >= 0.9), LIT_MOLTEN)); NSPR.pitch = [F[0], F[0], F[1], F[2], F[3]]; NSPR.pitchLit = [L[0], L[0], L[1], L[2], L[3]]; }
  // veľké delo trpaslíkov (DT5, jedna podoba, na mieste balisty): veža bez dela, na nej otočné delo v 8 smeroch; ballistaIcon = veža aj s delom do ponuky
  if (typeof NORDIC_GUN_TOWER_ART !== 'undefined' && typeof NORDIC_CANNON_ART !== 'undefined') {
    const s = artBuilding(NORDIC_GUN_TOWER_ART, 0, false), D = NORDIC_CANNON_ART.lv.map((_, i) => artBuilding(NORDIC_CANNON_ART, i, false)), d = D[1];
    NSPR.ballista = [s, s, s, s, s]; NSPR.ballistaTurret = D;
    const up = d.c.height + CANNON_BOT * 2 - s.c.height, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = s.c.width; c.height = s.c.height + up;
    x.drawImage(s.c, 0, up); x.drawImage(d.c, c.width / 2 + CANNON_DX * 2 - d.c.width / 2, 0);
    NSPR.ballistaIcon = { c, w: c.width / 2, h: c.height / 2, hd: true };
  }
  if (typeof NORDIC_RUNE_ART !== 'undefined') { const R = NORDIC_RUNE_ART.lv.map((_, i) => artBuilding(NORDIC_RUNE_ART, i, false)), L = R.map(s => litOverlay(s, null, (h, q, v) => h >= 250 && h <= 285 && q >= 0.15 && v >= 0.75, LIT_VIOLET)); NSPR.mage = [R[0], R[0], R[0], R[1], R[2]]; NSPR.mageLit = [L[0], L[0], L[0], L[1], L[2]]; }
  // elfská strážna (lukostrelecká) veža z PixelLabu (elf-archer-art.js, 5 úrovní: kmeň s listovou strechou → biely kameň so zlatom a striebornými koreňmi), zelená zástavka veje na holej žrdi
  if (typeof ELF_ARCHER_ART !== 'undefined') { Object.assign(ELF_ARCHER_ART, { pennants: [[[19, 3, 1]], [[19, 3, 1]], [[18, 1, 1]], [[18, 1, 1]], [[18, 1, 1]]], pennantSize: [9, 5], pennantKeep: true, pennantRamp: PENNANT_ELF }); ESPR.tower = ELF_ARCHER_ART.lv.map((_, i) => artBuilding(ELF_ARCHER_ART, i, 'ownFlag')); }
  // koreňová veža elfov z PixelLabu (elf-root-art.js, TT2–TT5: stavia sa od 2. úrovne hradu na mieste smolnej veže), bez zástavy; semeno sa rozžiari, keď veža vyvolá konáre
  if (typeof ELF_ROOT_ART !== 'undefined') { const R = ELF_ROOT_ART.lv.map((_, i) => artBuilding(ELF_ROOT_ART, i, false)), L = R.map(s => litOverlay(s, [23, 14])); ESPR.pitch = [R[0], R[0], R[1], R[2], R[3]]; ESPR.pitchLit = [L[0], L[0], L[1], L[2], L[3]]; }
  // svetlušková veža elfov z PixelLabu (elf-firefly-art.js, KT3–KT5: stavia sa od 3. úrovne hradu na mieste ohnivej veže): levanduľový zvonček, ružová ľalia,
  // zlatý lotos; keď veža vypustí roj, rozžiari sa vnútro kvetu a okná
  if (typeof ELF_FIREFLY_ART !== 'undefined') { const F = ELF_FIREFLY_ART.lv.map((_, i) => artBuilding(ELF_FIREFLY_ART, i, false)), L = F.map(s => litOverlay(s, null, (h, q, v, y) => h >= 40 && h <= 58 && q >= 0.3 && v >= 0.9 && y < 48, LIT_GOLD)); ESPR.mage = [F[0], F[0], F[0], F[1], F[2]]; ESPR.mageLit = [L[0], L[0], L[0], L[1], L[2]]; }
  // veža jari elfov z PixelLabu (elf-spring-art.js, TX5: jedna podoba, od 5. úrovne hradu na mieste balisty); zelené srdce v kmeni pulzuje pri liečení
  if (typeof ELF_SPRING_ART !== 'undefined') { const s = artBuilding(ELF_SPRING_ART, 0, false), l = litOverlay(s, [22, 28], () => false); ESPR.ballista = [s, s, s, s, s]; ESPR.ballistaLit = [l, l, l, l, l]; }
  // ostatné elfské budovy z PixelLabu (jedna kresba, elf-*-art.js, príprava tools/ebuild_fix.py); kasárne, strelnica a stajne majú na žrdi svetlozelenú zástavku
  const E_ART = { barracks: [typeof ELF_BARRACKS_ART !== 'undefined' && ELF_BARRACKS_ART, [23, 1, 1]], range: [typeof ELF_RANGE_ART !== 'undefined' && ELF_RANGE_ART, [24, 1, 1]], stables: [typeof ELF_STABLES_ART !== 'undefined' && ELF_STABLES_ART, [36, 1, 1]],
    falconry: [typeof ELF_FALCONRY_ART !== 'undefined' && ELF_FALCONRY_ART], mine: [typeof ELF_MINE_ART !== 'undefined' && ELF_MINE_ART], chapel: [typeof ELF_CHAPEL_ART !== 'undefined' && ELF_CHAPEL_ART], workshop: [typeof ELF_WORKSHOP_ART !== 'undefined' && ELF_WORKSHOP_ART] }; // falconry = hniezdo svetlušiek, chapel = kvetinová svätyňa
  for (const kind in E_ART) {
    const [A, pole] = E_ART[kind]; if (!A) continue;
    ESPR[kind] = pole ? artBuilding(Object.assign({}, A, { pennants: [[pole]], pennantSize: [8, 5], pennantKeep: true, pennantRamp: PENNANT_ELF }), 0, 'ownFlag') : artBuilding(A, 0, false);
  }
  // ostatné budovy trpaslíkov z PixelLabu (jedna kresba bez úrovní, nordic-*-art.js, príprava tools/ebuild_fix.py --nordic): falconry = dielňa vrtuľníkov, chapel = kuchyňa, workshop = vyhňa
  const N_ART = { barracks: typeof NORDIC_BARRACKS_ART !== 'undefined' && NORDIC_BARRACKS_ART, range: typeof NORDIC_RANGE_ART !== 'undefined' && NORDIC_RANGE_ART, stables: typeof NORDIC_STABLES_ART !== 'undefined' && NORDIC_STABLES_ART, falconry: typeof NORDIC_FALCONRY_ART !== 'undefined' && NORDIC_FALCONRY_ART,
    chapel: typeof NORDIC_CHAPEL_ART !== 'undefined' && NORDIC_CHAPEL_ART, workshop: typeof NORDIC_WORKSHOP_ART !== 'undefined' && NORDIC_WORKSHOP_ART, mine: typeof NORDIC_MINE_ART !== 'undefined' && NORDIC_MINE_ART };
  for (const kind in N_ART) if (N_ART[kind]) NSPR[kind] = artBuilding(N_ART[kind], 0, false);
  // hradby trpaslíkov (nordic-wall-art.js: NW1 = balvany a brvnový plot, používateľ ju nakreslil podľa hradu; rohové plošiny skladá nástroj); NW2 = palisáda na kameňoch, NW3–5 = žula, meď a zlato s rohovými stĺpmi NWT3–5; brány NG1–5 a NG1B–5B (zboku) majú na holých žrdiach fialové zástavky
  if (typeof NORDIC_WALL_ART !== 'undefined') {
    const A = NORDIC_WALL_ART, made = {}, madeG = {}, base = BSPR.wall, wood = [[30, 25, 1], [30, 55, 1]], stone = [[31, 18, 1], [31, 38, 1]], vPoles = [wood, wood, stone, stone, [[31, 32, 1]]], bare = { '#ffeeee': '#eebb88', '#ffffee': '#eecc44', '#ffffff': '#9999aa', '#eeeeee': '#9999aa', '#ccccdd': '#9999aa' }, sand = { '#ffeeee': SNOW_SAND[0], '#ffffee': SNOW_SAND[0], '#ffffff': SNOW_SAND[0], '#eeeeee': SNOW_SAND[0], '#ccccdd': SNOW_SAND[1] }; // sneh na balvanoch podľa krajiny
    const palOf = () => { const sw = SNOW_MODE === 'snow' ? {} : SNOW_MODE === 'sand' ? sand : bare; return A.pal.map(c => sw[c] || c); };
    Object.defineProperty(NSPR, 'gateArt', { configurable: true, enumerable: true, get: () => {
      if (madeG[SNOW_MODE]) return madeG[SNOW_MODE];
      const pal = palOf(), sp = (rows0, poles) => { const rows = rows0.map(r => '......' + r + '......'); return artBuilding({ chars: A.chars, pal, lv: [rows], pennants: [poles || poleTops(rows, 4)], pennantSize: [8, 5], pennantKeep: true, pennantRamp: PENNANT_NORDIC }, 0, 'ownFlag'); }; // okraj navyše, aby sa zástavka pravej žrde zmestila; žrde bočnej brány sú krátke, preto miesta ručne
      return madeG[SNOW_MODE] = tintMix(nordicOf)((A.gate || []).map((gt, l) => gt && Object.assign(sp(gt.rows), { flags: gt.flags, v: gt.v ? Object.assign(sp(gt.v, vPoles[l]), { over: true }) : null })), BSPR.gateArt || []);
    } });
    Object.defineProperty(NSPR, 'wall', { configurable: true, enumerable: true, get: () => {
      if (made[SNOW_MODE]) return made[SNOW_MODE];
      const pal = palOf();
      return made[SNOW_MODE] = tintMix(nordicOf)(A.lv.map(lv => lv.map((_, m) => artBuilding({ chars: A.chars, pal, lv }, m, false))), base);
    } });
  }
  // elfské hradby a brány z PixelLabu (elf-wall-art.js: EW1–5 + vežičky EWT1–5, brány EG1–5, EG1B–5B); keby niektorá úroveň chýbala, je ľudská v zelenom (elfMix), na holých žrdiach brán svetlozelené zástavky
  if (typeof ELF_WALL_ART !== 'undefined') {
    const A = ELF_WALL_ART, own = A.lv.map(lv => lv && lv.map((_, m) => artBuilding({ chars: A.chars, pal: A.pal, lv }, m, false)));
    const sp = rows => artBuilding({ chars: A.chars, pal: A.pal, lv: [rows], pennants: [poleTops(rows, 4)], pennantSize: [8, 5], pennantKeep: true, pennantRamp: PENNANT_ELF }, 0, 'ownFlag');
    const gates = (A.gate || []).map(gt => gt && Object.assign(sp(gt.rows), { flags: gt.flags, v: gt.v ? sp(gt.v) : null }));
    ESPR.wall = elfMix(own, BSPR.wall); ESPR.gateArt = elfMix(gates, BSPR.gateArt || []); ESPR.gateIcon = gates[0];
  }
  // hrad nemŕtvych z PixelLabu (undead-castle-art.js, 5 úrovní), tmavá roztrhaná zástava s tyrkysovým pásom veje
  if (typeof UNDEAD_CASTLE_ART !== 'undefined') USPR.hall = UNDEAD_CASTLE_ART.lv.map((_, i) => artBuilding(UNDEAD_CASTLE_ART, i, 'ownFlag'));
  // duchová veža nemŕtvych z PixelLabu (undead-tower-art.js, 5 úrovní, bez zástavy); lit = rozsvietené okná a kryštál pri vysatí života
  if (typeof UNDEAD_TOWER_ART !== 'undefined') { USPR.pitch = UNDEAD_TOWER_ART.lv.map((_, i) => artBuilding(UNDEAD_TOWER_ART, i, false)); USPR.pitchLit = USPR.pitch.map(s => litOverlay(s)); } // okná v pokoji tyrkysové ako v kresbe (nepulzujú), pri vysatí sa rozžiaria
  // opustená strážna (lukostrelecká) veža nemŕtvych z PixelLabu (undead-archer-art.js, 5 úrovní), tyrkysová trojuholníková zástava veje
  if (typeof UNDEAD_BELL_ART !== 'undefined') { USPR.mage = UNDEAD_BELL_ART.lv.map((_, i) => artBuilding(UNDEAD_BELL_ART, i, false)); USPR.mageLit = USPR.mage.map(s => litOverlay(s)); } // zvonica smrti (stavia sa od úr. 3 = kresba ZT3; úr. 1–2 sa nepoužívajú)
  if (typeof UNDEAD_OSSUARY_ART !== 'undefined') USPR.ballista = UNDEAD_OSSUARY_ART.lv.map((_, i) => artBuilding(UNDEAD_OSSUARY_ART, i, false)); // kostnica (jedna podoba KT5, nevylepšuje sa)
  if (typeof UNDEAD_MINE_ART !== 'undefined') USPR.mine = artBuilding(UNDEAD_MINE_ART, 0, false); // opustená štôlňa (baňa nemŕtvych)
  if (typeof UNDEAD_BARRACKS_ART !== 'undefined') USPR.barracks = artBuilding(UNDEAD_BARRACKS_ART, 0, false); // čierne mauzóleum (prízrační rytieri, čierni kopijníci)
  if (typeof UNDEAD_RANGE_ART !== 'undefined') USPR.range = artBuilding(UNDEAD_RANGE_ART, 0, false); // kostená strelnica
  if (typeof UNDEAD_CHAPEL_ART !== 'undefined') USPR.chapel = artBuilding(UNDEAD_CHAPEL_ART, 0, false); // krypta nekromanta
  if (typeof UNDEAD_STABLES_ART !== 'undefined') USPR.stables = artBuilding(UNDEAD_STABLES_ART, 0, false); // kostené stajne
  if (typeof UNDEAD_FALCONRY_ART !== 'undefined') USPR.falconry = artBuilding(UNDEAD_FALCONRY_ART, 0, false); // kolumbárium (duchovia namiesto sokolov)
  if (typeof UNDEAD_WORKSHOP_ART !== 'undefined') USPR.workshop = artBuilding(UNDEAD_WORKSHOP_ART, 0, false); // hrobárska dielňa
  // púštna luková veža z PixelLabu (desert-archer-art.js, 5 úrovní: drevená strážna veža kočovníkov → biela a zlatá veža chrámu slnka), zlatá trojuholníková zástavka veje na žrdi
  // púštne podporné a vojenské budovy z PixelLabu (jedna kresba, ako u nemŕtvych); holé žrde dostanú zlatú zástavku doprava
  const D_ART = { barracks: typeof DESERT_BARRACKS_ART !== 'undefined' && DESERT_BARRACKS_ART, range: typeof DESERT_RANGE_ART !== 'undefined' && DESERT_RANGE_ART,
    falconry: typeof DESERT_SPIDER_ART !== 'undefined' && DESERT_SPIDER_ART, stables: typeof DESERT_STABLES_ART !== 'undefined' && DESERT_STABLES_ART,
    mine: typeof DESERT_MINE_ART !== 'undefined' && DESERT_MINE_ART, chapel: typeof DESERT_CHAPEL_ART !== 'undefined' && DESERT_CHAPEL_ART, workshop: typeof DESERT_WORKSHOP_ART !== 'undefined' && DESERT_WORKSHOP_ART }; // falconry = pavúčie hniezdo
  for (const kind in D_ART) {
    const A = D_ART[kind]; if (!A) continue;
    const poles = poleTops(A.lv[0], 4); // na budovách sú žrde kratšie (aspoň 4 riadky)
    DSPR[kind] = poles.length ? artBuilding(Object.assign({}, A, { pennants: [poles], pennantSize: [8, 5], pennantKeep: true }), 0, 'ownFlag') : artBuilding(A, 0, false);
  }
  if (typeof DESERT_ARCHER_ART !== 'undefined') { Object.assign(DESERT_ARCHER_ART, { pennants: [[[22, 0, 1]], [[22, 1, 1]], [[22, 0, 1]], [[22, 0, 1]], [[22, 0, 1]]], pennantSize: [9, 5] }); DSPR.tower = DESERT_ARCHER_ART.lv.map((_, i) => artBuilding(DESERT_ARCHER_ART, i, 'ownFlag')); }
  // hadia veža púštnych z PixelLabu (desert-cobra-art.js, H2–H5: stavia sa od TH2 na mieste smolnej veže), bez zástavy
  if (typeof DESERT_COBRA_ART !== 'undefined') { const C = DESERT_COBRA_ART.lv.map((_, i) => artBuilding(DESERT_COBRA_ART, i, false)); DSPR.pitch = [C[0], C[0], C[1], C[2], C[3]]; }
  // obelisk života púštnych z PixelLabu (desert-ankh-art.js, O3–O5: stavia sa od TH3 na mieste ohnivej veže); holá žrď dostane zlatú zástavku doprava
  if (typeof DESERT_ANKH_ART !== 'undefined') {
    const A = DESERT_ANKH_ART.lv.map((rows, i) => { const poles = poleTops(rows, 4); return poles.length ? artBuilding(Object.assign({}, DESERT_ANKH_ART, { pennants: DESERT_ANKH_ART.lv.map((_, j) => j === i ? poles : []), pennantSize: [8, 5], pennantKeep: true }), i, 'ownFlag') : artBuilding(DESERT_ANKH_ART, i, false); });
    DSPR.mage = [A[0], A[0], A[0], A[1], A[2]];
  }
  // zrkadlová veža púštnych z PixelLabu (desert-mirror-art.js, ZT5: stavia sa od TH5 na mieste balisty, jedna podoba, nevylepšuje sa)
  if (typeof DESERT_MIRROR_ART !== 'undefined') { const s = artBuilding(DESERT_MIRROR_ART, 0, false); DSPR.ballista = [s, s, s, s, s]; }
  if (typeof UNDEAD_ARCHER_ART !== 'undefined') USPR.tower = UNDEAD_ARCHER_ART.lv.map((_, i) => artBuilding(UNDEAD_ARCHER_ART, i, 'ownFlag'));
  // podporné budovy orkov z PixelLabu (orc-*-art.js): baňa, šamanský stan, opravárska chatrč (tábor hordy si nechá svoje kresby)
  if (typeof ORC_MINE_ART !== 'undefined') OBSPR.mine = artBuilding(ORC_MINE_ART, 0, false);
  if (typeof ORC_CHAPEL_ART !== 'undefined') OBSPR.chapel = artBuilding(ORC_CHAPEL_ART, 0, false);
  if (typeof ORC_WORKSHOP_ART !== 'undefined') OBSPR.workshop = artBuilding(ORC_WORKSHOP_ART, 0, false);
  // obranné budovy orkov z PixelLabu (orc-*-art.js): barak, strelnica, vlčia ohrada, netopierí brloh, jama surovcov – aj v tábore hordy
  if (typeof ORC_BARRACKS_ART !== 'undefined') OBSPR.barracks = artBuilding(ORC_BARRACKS_ART, 0, false);
  if (typeof ORC_RANGE_ART !== 'undefined') OBSPR.range = artBuilding(ORC_RANGE_ART, 0, false);
  if (typeof ORC_STABLES_ART !== 'undefined') OBSPR.stables = artBuilding(ORC_STABLES_ART, 0, false);
  if (typeof ORC_FALCONRY_ART !== 'undefined') OBSPR.falconry = artBuilding(ORC_FALCONRY_ART, 0, false);
  if (typeof ORC_ARMORY_ART !== 'undefined') OBSPR.armory = artBuilding(ORC_ARMORY_ART, 0, false);
  // orkský trebuchet z PixelLabu (orc-trebuchet-art.js): snímka 0 nabitý, 1–3 výstrel (protiváha padne, rameno vymrští balvan); nevylepšuje sa
  if (typeof ORC_TREB_ART !== 'undefined') { OBSPR.trebFrames = ORC_TREB_ART.lv.map((_, i) => artBuilding(ORC_TREB_ART, i, false)); OBSPR.ballista = OBSPR.trebFrames[0]; OBSPR.ballistaFired = OBSPR.trebFrames[3]; }
  // orkský ohnivý totem z PixelLabu (orc-fire-tower-art.js): 3 podoby pre úrovne 3–5 (stavia sa od TH3), bez vlajky, plameň v mise plápolá
  if (typeof ORC_FIRE_TOWER_ART !== 'undefined') { const F = ORC_FIRE_TOWER_ART.lv.map((_, i) => artBuilding(ORC_FIRE_TOWER_ART, i, 'orcFire')); OBSPR.mage = [F[0], F[0], F[0], F[1], F[2]]; }
  // orkská strážna veža z PixelLabu (orc-tower-art.js, 5 úrovní, bez strelca); oranžová vlajka ako na pevnosti veje a neprefarbí sa
  if (typeof ORC_TOWER_ART !== 'undefined') OBSPR.tower = ORC_TOWER_ART.lv.map((_, i) => artBuilding(ORC_TOWER_ART, i, 'ownFlag'));
  // orkský jedový kotol z PixelLabu (orc-poison-art.js, 5 úrovní; stavia sa od 2.), oranžová vlajka veje
  if (typeof ORC_POISON_ART !== 'undefined') OBSPR.icetower = ORC_POISON_ART.lv.map((_, i) => artBuilding(ORC_POISON_ART, i, 'ownFlag'));
  OBSPR.wall = [];
  for (let l = 1; l <= 5; l++) { // palisáda z PixelLabu (orc-wall-art.js, 3 × 16 variantov), chýbajúce úrovne stará kresba
    OBSPR.wall[l - 1] = []; const lv = typeof ORC_WALL_ART !== 'undefined' && ORC_WALL_ART.lv[orcWallArtIdx(l - 1)];
    for (let m = 0; m < (lv ? lv.length : 16); m++) OBSPR.wall[l - 1][m] = lv ? artBuilding({ chars: ORC_WALL_ART.chars, pal: ORC_WALL_ART.pal, lv }, m, false) : makeWall(m, l, true);
  }
  OBSPR.gatehouse = [1, 2, 3, 4, 5].map(l => makeGatehouse(l, true));
  // orkské brány z PixelLabu (OG1–OG3, index podoby hradby); oranžová vlajka ako na pevnosti veje a neprefarbí sa
  // malé zástavky brány majú krátku vlnu – pri 5 snímkach/s ako na pevnosti pôsobia pomalšie, preto rýchlejšie
  const ogSpr = rows => Object.assign(artBuilding({ chars: ORC_WALL_ART.chars, pal: ORC_WALL_ART.pal, lv: [rows] }, 0, 'ownFlag'), { fps: 8 });
  OBSPR.gateArt = typeof ORC_WALL_ART === 'undefined' ? [] : (ORC_WALL_ART.gate || []).map(gt => gt ? Object.assign(ogSpr(gt.rows), { flags: gt.flags, v: gt.v ? ogSpr(gt.v) : null }) : null);
  if (OBSPR.gateArt[0]) OBSPR.gateIcon = OBSPR.gateArt[0];
  else {
    const oc = document.createElement('canvas'); oc.width = 16; oc.height = 33;
    const ox = oc.getContext('2d');
    ox.drawImage(OBSPR.wall[1][10].c, 0, 9); ox.drawImage(OBSPR.gatehouse[1].c, 0, 0);
    OBSPR.gateIcon = spriteFromCanvas(oc);
  }
}

// orkské hradby majú 3 podoby: úroveň 1–2 = OW1, 3–4 = OW2, 5 = OW3 (kým OW3 nie je, ostane OW2)
const ORC_WALL_OF = [0, 0, 1, 1, 2];
const orcWallArtIdx = wl => typeof ORC_WALL_ART === 'undefined' ? wl : Math.min(ORC_WALL_ART.lv.length - 1, ORC_WALL_OF[Math.max(0, Math.min(4, wl))]);
// sprite budovy podľa jej úrovne (niektoré budovy majú 5 vzhľadov)
// rasa hráča: jeho stavby sa kreslia v jej podobe (orkovia = budovy hordy z tábora); tábor protivníka berie BSPR priamo
let BUILD_RACE = 'human';
const OBSPR = {}; // orkské podoby stavieb hráča
const ESPR = {}; // elfské stavby: vlastné je všetko; čo by chýbalo, je ľudské prefarbené na zeleno (elfOf)
// sneh na stavbách trpaslíkov podľa krajiny misie: 'snow' = ako v kresbe, 'sand' = na púšti naviaty piesok, 'bare' = inde bez snehu
// (snowL, snowD a bare v údajoch kresby pripraví tools/nordic_snow.py); podoba sa vyrobí až pri prvom použití
const CANNON_DX = 1, CANNON_BOT = 25; // delo na veži: stred vpravo od stredu políčka a spodok točne nad pätou veže (v bodoch hry)
let SNOW_MODE = 'snow';
const SNOW_SAND = ['#eecc88', '#ccaa66']; // piesok: svetlo, tieň
function snowArt(art, mode) {
  if (mode === 'snow' || !art.bare) return art;
  if (mode === 'sand') return Object.assign({}, art, { pal: art.pal.map((c, i) => art.snowL.includes(art.chars[i]) ? SNOW_SAND[0] : art.snowD.includes(art.chars[i]) ? SNOW_SAND[1] : c) });
  const sn = new Set(art.snowL + art.snowD);
  return Object.assign({}, art, { lv: art.lv.map((rows, l) => { let k = 0; return rows.map(r => r.replace(/[^.]/g, c => sn.has(c) ? art.bare[l][k++] : c)); }) });
}
function nordicArt(kind, art, anim) { // NSPR[kind] = úrovne stavby v podobe pre krajinu SNOW_MODE
  const made = {};
  Object.defineProperty(NSPR, kind, { configurable: true, enumerable: true, get: () => made[SNOW_MODE] || (made[SNOW_MODE] = (A => A.lv.map((_, i) => artBuilding(A, i, anim)))(snowArt(art, SNOW_MODE))) });
}
const NSPR = {}; // stavby trpaslíkov: zatiaľ vlastný hrad, ostatné sú ľudské prefarbené na fialovo (nordicOf)
const DSPR = {}; // púštne stavby (zatiaľ len pevnosť nepriateľa na Piesočnom ostrove)
const USPR = {}; // stavby nemŕtvych: citadela (aj pevnosť nepriateľa na Popolavom ostrove), strážna veža (tower) a duchová veža (na mieste smolnej, pitch)
// rasa, za ktorú sa hrá: nemŕtvi zatiaľ stavajú ako ľudia (BUILD_RACE 'human'), len citadela a duchová veža sú ich vlastné (USPR)
let PLAY_RACE = 'human';
// elfovia: ľudská stavba v zelenom (pole úrovní aj vnorené polia hradieb sa prefarbia po kúskoch, raz)
const tintOf = race => { const key = '_tint_' + race, f = v => Array.isArray(v) ? (v[key] || Object.defineProperty(v, key, { value: v.map(f), enumerable: false })[key]) : tintSprite(v, race); return f; };
const elfOf = tintOf('elf'), nordicOf = tintOf('nordic'); // trpaslíci vo fialovom
// vlastné kresby úrovní, chýbajúce ľudské v zelenom – prefarbia sa až pri prvom použití
const tintMix = tint => (own, base) => { const a = [0, 1, 2, 3, 4].map(l => own[l] || null); a.forEach((v, l) => { if (!v) Object.defineProperty(a, l, { get: () => base[l] ? tint(base[l]) : null, enumerable: true }); }); return a; };
const elfMix = tintMix(elfOf);
const wallsOf = () => BUILD_RACE === 'orc' ? OBSPR.wall : PLAY_RACE === 'undead' && USPR.wall ? USPR.wall : PLAY_RACE === 'desert' && DSPR.wall ? DSPR.wall : PLAY_RACE === 'elf' ? ESPR.wall || elfOf(BSPR.wall) : PLAY_RACE === 'nordic' ? NSPR.wall || nordicOf(BSPR.wall) : BSPR.wall;
const gatesOf = () => BUILD_RACE === 'orc' ? OBSPR.gatehouse : PLAY_RACE === 'elf' ? elfOf(BSPR.gatehouse) : PLAY_RACE === 'nordic' ? nordicOf(BSPR.gatehouse) : BSPR.gatehouse;
const gateArtOf = wl => BUILD_RACE === 'orc' ? (OBSPR.gateArt && OBSPR.gateArt[orcWallArtIdx(wl)]) || null : ((PLAY_RACE === 'undead' && USPR.gateArt) || (PLAY_RACE === 'desert' && DSPR.gateArt) || (PLAY_RACE === 'elf' && (ESPR.gateArt || (BSPR.gateArt && elfOf(BSPR.gateArt)))) || (PLAY_RACE === 'nordic' && (NSPR.gateArt || (BSPR.gateArt && nordicOf(BSPR.gateArt)))) || BSPR.gateArt || [])[wl] || null; // brána z PixelLabu (nahrádza úsek hradby) alebo nič
function bsprOf(kind, lvl) {
  const v = (PLAY_RACE === 'undead' && USPR[kind]) || (PLAY_RACE === 'desert' && DSPR[kind]) || (PLAY_RACE === 'elf' && (ESPR[kind] || (BSPR[kind] && elfOf(BSPR[kind])))) || (PLAY_RACE === 'nordic' && (NSPR[kind] || (BSPR[kind] && nordicOf(BSPR[kind])))) || (BUILD_RACE === 'orc' && OBSPR[kind]) || BSPR[kind];
  return Array.isArray(v) ? v[Math.max(1, Math.min(5, lvl || 1)) - 1] : v;
}
