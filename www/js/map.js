'use strict';
// Fortward – mapa ostrova: 10 misií prepojených cestičkou zdola (1) nahor (10).

const MISSION_WAVES = 10;
const HOME_PROVINCES = 5; // provincie 1–5 (juh) patria ľuďom, 6–10 (sever) horde
// ostrov ľudí: misie 1–5 bránia južné provincie pred nakazenými ľuďmi, 6–10 dobývajú tábory roja, 10 = kráľovský hrad (útok);
// desc = pohľad ľudí (vlastný ostrov), fdesc = pohľad cudzej rasy, ktorá ostrov dobýva (napr. orkovia)
const MISSIONS = [
  { name: 'Rybárska osada',  desc: 'Roj zotročil ľudí na severe ostrova. Nakazení vojaci sa valia na pobrežie – ubráň osadu.', fdesc: 'Nakazení vojaci ľudí strážia pobrežie. Prelom ich obranu.' },
  { name: 'Mlynský potok',   desc: 'Nakazení vojaci pália mlyny pri potoku. Nedovoľ im prejsť.', fdesc: 'Mlyny živia nakazené vojsko ľudí. Bez nich padnú.' },
  { name: 'Brezový háj',     desc: 'V háji sa skrývajú nakazení lukostrelci. Postav hradby včas.', fdesc: 'V brezovom háji sa opevnili nakazení lukostrelci. Vyžeň ich.' },
  { name: 'Kamenný brod',    desc: 'Cez brod sa valí ťažká jazda v moci roja. Budeš potrebovať silnú obranu.', fdesc: 'Pri brode stojí strážnica nakazených ľudí. Prebrodí sa horda?' },
  { name: 'Strážny vrch',    desc: 'Udrž vrch, z ktorého vidno celý ostrov.', fdesc: 'Nakazení ľudia si na vrchu postavili tábor. Zrovnaj ho so zemou.' },
  { name: 'Riečne lúky',     desc: 'Za riekou začína územie v moci roja. Zbúraj tábor nakazených.', fdesc: 'Na lúkach pri rieke táboria nakazení kopijníci. Vypáľ ich tábor.' },
  { name: 'Vlčí priesmyk',   desc: 'Nakazení strážia úzky priesmyk. Prerazíš ich tábor?' },
  { name: 'Staré ruiny',     desc: 'V ruinách sa zhromažďujú nakazení velitelia.' },
  { name: 'Skalnaté svahy',  desc: 'Posledná obrana pred kráľovským hradom.' },
  { name: 'Kráľovský hrad',  desc: 'V hrade vládne kryštál roja. Dobi ho a oslobodíš ostrov ľudí.', fdesc: 'Hlavné mesto ľudí ovláda kryštál roja. Dobi kráľovský hrad.' },
];

// rozloženie bodov (0..1), had zdola nahor
const MAP_NODES = [
  [0.26, 0.95], [0.62, 0.88], [0.84, 0.76], [0.54, 0.66], [0.18, 0.58],
  [0.30, 0.45], [0.68, 0.40], [0.86, 0.27], [0.56, 0.17], [0.26, 0.06],
];

const SEA = ['#08142e', '#0c1e44', '#10285a', '#163a7a', '#1e5096', '#2a6ab0', '#3c88c8', '#5aa8d8', '#8ad0e8'].map(hexRGB);
const SANDSTONE = ['#2a1810', '#422618', '#5c3620', '#784a2a', '#946036', '#ae7a46', '#c6965c', '#dcb47c', '#ecd09e'].map(hexRGB); // hory: stolové skaly z pieskovca
const SAND = ['#6e5838', '#8a7048', '#a88a5a', '#c4a670', '#dcc08a', '#ecd8a8'].map(hexRGB);

function mapLayout(W, H, pts, botM) {
  const top = 40, bot = H - (botM == null ? 112 : botM); // dole miesto na spodné karty mapy (iné územia ho nepotrebujú)
  const nodes = (pts || MAP_NODES).map(([nx, ny]) => ({ x: Math.round(W * (0.1 + nx * 0.8)), y: Math.round(top + ny * (bot - top)) }));
  return { top, bot, nodes };
}

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return { x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) };
}

// cesta medzi hradmi: plynulá krivka, ktorá sa navyše prirodzene kľukatí (bočný posun zo šumu, pri hradoch nulový)
function mapPaths(nodes, seed) {
  const segs = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    const p0 = nodes[Math.max(0, i - 1)], p1 = nodes[i], p2 = nodes[i + 1], p3 = nodes[Math.min(nodes.length - 1, i + 2)];
    const n = Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) * 2);
    const base = [];
    for (let k = 0; k <= n; k++) base.push(catmull(p0, p1, p2, p3, k / n));
    const pts = base.map((p, k) => {
      const a = base[Math.max(0, k - 1)], b = base[Math.min(n, k + 1)], len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len, taper = Math.sin(Math.PI * k / n);
      const off = ((fbm(k * 0.045 + i * 7.3, i * 3.1, (seed || 0) + 61) - 0.5) * 16 + Math.sin(k * 0.11 + i) * 1.5) * taper;
      return { x: p.x + nx * off, y: p.y + ny * off };
    });
    segs.push(pts);
  }
  return segs;
}

// pad = pás mora nad aj pod ostrovom (body): ostrov je rovnaký, len plátno je vyššie a všetko sa posunie o pad nadol
// opts (iné územia sveta): nodes = rozloženie hradov (0..1, zdola nahor), rx = šírka ostrova (podiel šírky plátna)
function buildIsland(W, H, seed, pad, opts) {
  pad = pad || 0; opts = opts || {};
  const CH = H + 2 * pad, at = (x, y) => (y + pad) * W + x; // y je v súradniciach rozloženia (0 = pôvodný vrch)
  const L = mapLayout(W, H, opts.nodes, opts.bot);
  const segs = mapPaths(L.nodes, seed);
  const c = document.createElement('canvas'); c.width = W; c.height = CH;
  const cx = c.getContext('2d'), img = cx.createImageData(W, CH), d = img.data;
  const set = (x, y, col) => {
    x |= 0; y |= 0;
    if (x < 0 || y < -pad || x >= W || y >= H + pad) return;
    const i = at(x, y) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
  };
  const K = hexRGB(PAL.K);

  // blízkosť cesty a bodov (aby boli vždy na súši a bez stromov/hôr)
  const near = new Float32Array(W * CH);
  const stamp = (px, py, r) => {
    for (let y = Math.max(-pad, Math.floor(py - r)); y <= Math.min(H + pad - 1, py + r); y++)
      for (let x = Math.max(0, Math.floor(px - r)); x <= Math.min(W - 1, px + r); x++) {
        const v = 1 - Math.hypot(x - px, y - py) / r;
        if (v > near[at(x, y)]) near[at(x, y)] = v;
      }
  };
  for (const s of segs) for (let k = 0; k < s.length; k += 3) stamp(s[k].x, s[k].y, 16);
  for (const n of L.nodes) stamp(n.x, n.y, 26);
  // presná vzdialenosť od cesty a od hradov (lesy smú až k chodníku, ale nie naň ani na hrad)
  const pathD = new Float32Array(W * CH).fill(99), nodeD = new Float32Array(W * CH).fill(99);
  const dist = (arr, px, py, r) => {
    for (let y = Math.max(-pad, Math.floor(py - r)); y <= Math.min(H + pad - 1, py + r); y++)
      for (let x = Math.max(0, Math.floor(px - r)); x <= Math.min(W - 1, px + r); x++) {
        const v = Math.hypot(x - px, y - py);
        if (v < arr[at(x, y)]) arr[at(x, y)] = v;
      }
  };
  for (const s of segs) for (let k = 0; k < s.length; k += 2) dist(pathD, s[k].x, s[k].y, 14);
  for (const n of L.nodes) dist(nodeD, n.x, n.y - 5, 16);

  const icx = W / 2, icy = (L.top + L.bot) / 2, rx = W * (opts.rx || 0.47), ry = (L.bot - L.top) / 2 + 18;
  // more: plytčina pri brehu svetlá, ďalej postupne hlbšie, ale nikdy nie čierna; vlnenie z fbm (rovnako aj mimo plátna ostrova)
  const seaRGB = (x, y, depth) => {
    let v = 0.78 - Math.min(1, depth / 0.35) * 0.32 - Math.min(1, depth / 1.2) * 0.12;
    v += (fbm(x * 0.05, y * 0.05, seed + 5) - 0.5) * 0.22 + (fbm(x * 0.18, y * 0.12, seed + 12) - 0.5) * 0.08;
    const swell = Math.sin(x * 0.11 + y * 0.045 + fbm(x * 0.03, y * 0.03, seed + 13) * 6);
    if (swell > 0.82) v += 0.07; else if (swell < -0.9) v -= 0.05;                  // dlhé vlny
    if (depth < 0.06) v += (0.06 - depth) * 2.5;                                     // tyrkysová plytčina
    if (depth < 0.035) v = 0.95;
    return pickRamp(SEA, Math.max(0.22, v), x, y);
  };
  const elev = (x, y) => fbm(x * 0.045, y * 0.045, seed + 3) + (1 - (y - L.top) / (L.bot - L.top)) * 0.28;
  const foam = [], trees = [];
  // provincia každého kúska súše = najbližší hrad (so šumom, aby hranice neboli rovné); 255 = more
  const prov = new Uint8Array(W * CH).fill(255);
  const terr = new Uint8Array(W * CH); // druh terénu pre papierovú mapu: 0 more, 1 pláž, 2 tráva, 3 les, 4 hory, 5 sneh
  const provOf = (x, y) => {
    let best = 0, bd = 1e9;
    const jx = (fbm(x * 0.05, y * 0.05, seed + 31) - 0.5) * 18, jy = (fbm(x * 0.05, y * 0.05, seed + 37) - 0.5) * 18;
    L.nodes.forEach((n, i) => { const d = Math.hypot(x + jx - n.x, (y + jy - n.y) * 1.15); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  for (let y = -pad; y < H + pad; y++) for (let x = 0; x < W; x++) {
    const nb = near[at(x, y)];
    const dd = Math.hypot((x - icx) / rx, (y - icy) / ry) + (fbm(x * 0.035, y * 0.035, seed) - 0.5) * 0.42 - nb * 0.35;
    if (dd <= 1) prov[at(x, y)] = provOf(x, y);
    if (dd > 1) {
      const depth = dd - 1;
      if (depth < 0.018) foam.push({ x, y, ph: hash2(x, y, 7) * 6.28 });
      set(x, y, seaRGB(x, y, depth));
    } else if (dd > 0.92) {
      terr[at(x, y)] = 1;
      set(x, y, pickRamp(SAND, 0.6 + (hash2(x, y, seed + 8) - 0.5) * 0.3 - (dd - 0.92) * 3, x, y));
    } else {
      const e = elev(x, y);
      if (e > 0.8 && nb < 0.2) {
        terr[at(x, y)] = e > 0.97 ? 5 : 4;
        // hory = stolové skaly z pieskovca: široké plošiny podľa výšky, svetlá horná hrana, tmavá stena útesu pod vyššou plošinou
        const band = (xx, yy) => Math.floor((elev(xx, yy) - 0.8) / 0.06), bd = band(x, y);
        let v = 0.42 + bd * 0.13 + (fbm(x * 0.25, y * 0.25, seed + 65) - 0.5) * 0.12;
        if (band(x, y - 1) < bd) v += 0.2;                                        // horná hrana plošiny na svetle
        const cliff = band(x, y - 1) > bd || band(x, y - 2) > bd || band(x, y - 3) > bd; // stena pod vyššou plošinou
        if (cliff) v = 0.18 + (y % 2 ? 0.05 : 0) + (hash2(x, y, seed + 66) - 0.5) * 0.08;
        if (band(x - 1, y) > bd && !cliff) v -= 0.12;                            // tieň zboku
        set(x, y, pickRamp(SANDSTONE, v, x, y));
      } else {
        let v = 0.55 + (fbm(x * 0.06, y * 0.06, seed + 4) - 0.5) * 0.5 + (hash2(x, y, seed + 2) - 0.5) * 0.18;
        if (e > 0.72) v -= 0.12; // úpätie hôr
        // lesy: v krajine aj popri ceste (tam hustejšie), no s voľným pásom okolo chodníka a hradov
        const pd = pathD[at(x, y)], fn = fbm(x * 0.07, y * 0.07, seed + 9);
        const nearPath = pd < 14, forest = dd < 0.85 && pd >= 4 && nodeD[at(x, y)] >= 13 && (nearPath ? fn > 0.4 : fn > 0.58 && nb < 0.15);
        if (forest) { v -= 0.2; if ((x % (nearPath ? 4 : 5) === 0) && (y % 4 === 0) && hash2(x, y, seed + 10) > (nearPath ? 0.15 : 0.3)) { const tx = x + Math.floor(hash2(x, y, 11) * 3); if (pathD[y * W + Math.min(W - 1, tx)] >= 5) trees.push({ x: tx, y }); } }
        terr[at(x, y)] = forest ? 3 : 2;
        set(x, y, pickRamp(RAMP.grass, v, x, y));
      }
    }
  }
  // stromy (zhora nadol kvôli prekrývaniu)
  trees.sort((a, b) => a.y - b.y);
  for (const t of trees) {
    set(t.x, t.y + 3, RAMP.dirt[1]);
    for (let dy = -3; dy <= 2; dy++) for (let dx = -3; dx <= 3; dx++) {
      const q = dx * dx + dy * dy * 1.3;
      if (q <= 5.5) set(t.x + dx, t.y + dy, pickRamp(RAMP.bush, 0.6 + (-dx - dy) * 0.1 - q * 0.02, t.x + dx, t.y + dy));
      else if (q <= 9) set(t.x + dx, t.y + dy, K);
    }
  }
  cx.putImageData(img, 0, 0);
  // hrebene vĺn na otvorenom mori (kreslia sa pohyblivo počas hry)
  const waves = [];
  for (let k = 0; k < 900 && waves.length < 140; k++) {
    const wx = Math.floor(hash2(k, 3, seed + 51) * (W - 8)), wy = Math.floor(hash2(k, 5, seed + 53) * (H - 2));
    if (prov[at(wx, wy)] !== 255 || prov[at(Math.min(W - 1, wx + 6), wy)] !== 255) continue;
    const dd = Math.hypot((wx - icx) / rx, (wy - icy) / ry);
    if (dd < 1.08) continue;                                                           // nie v príboji
    waves.push({ x: wx, y: wy, len: 3 + Math.floor(hash2(k, 7, seed + 55) * 4), ph: hash2(k, 9, seed + 57) * 6.28 });
  }
  // miesta ohňov v napadnutých provinciách (pár bodov okolo hradu na súši)
  const fires = L.nodes.map((n, i) => {
    const pts = [];
    for (let k = 0; k < 40 && pts.length < 3; k++) {
      const a = hash2(i, k, seed + 41) * 6.283, r = 12 + hash2(k, i, seed + 43) * 14;
      const fx = Math.round(n.x + Math.cos(a) * r), fy = Math.round(n.y + Math.sin(a) * r * 0.8);
      if (fx < 2 || fy < 2 || fx >= W - 2 || fy >= H + pad - 2 || prov[at(fx, fy)] !== i) continue;
      if (Math.abs(fx - n.x) < 10 && fy > n.y - 18 && fy < n.y + 12) continue; // nie cez hrad a tabuľku
      pts.push({ x: fx, y: fy, ph: hash2(k, k, seed + 47) * 6.28 });
    }
    return pts;
  });
  // farba mora v ľubovoľnom bode okolo ostrova (aj mimo jeho plátna) – na plynulé rozšírenie mora na širšie displeje
  // (x, y) v súradniciach plátna ostrova
  const seaAround = (x, y) => { y -= pad; return seaRGB(x, y, Math.max(0, Math.hypot((x - icx) / rx, (y - icy) / ry) + (fbm(x * 0.035, y * 0.035, seed) - 0.5) * 0.42 - 1)); };
  // výstupné súradnice (hrady, chodník, príboj, vlny, ohne) do plátna – posun o pás mora; najvyšší a najnižší riadok súše
  if (pad) { for (const n of L.nodes) n.y += pad; for (const sg of segs) for (const pt of sg) pt.y += pad; for (const o of foam.concat(waves)) o.y += pad; for (const fl of fires) for (const o of fl) o.y += pad; }
  let landTop = CH, landBot = 0;
  for (let k = 0; k < prov.length; k++) if (prov[k] !== 255) { const ry2 = (k / W) | 0; if (ry2 < landTop) landTop = ry2; if (ry2 > landBot) landBot = ry2; }
  return { bg: c, seaAround, landTop, landBot, foam, waves, segs, nodes: L.nodes, prov, terr, fires };
}

// domovský ostrov v jemnej grafike (2 pixely na bod): rovnaký tvar, cesty a hrady ako buildIsland, len terén po polovičných
// bodoch – jemnejší dithering, drobné vlnky a pena v mori, zrnitý piesok s mokrým okrajom, trsy trávy, skaly s hranami
// po pol bode a stromy s okrúhlou korunou (svetlo zľava, kmeň, obrys, tieň); hra z neho berie len podklad (bg)
function buildIslandHD(W, H, seed, pad, opts, R) {
  R = R || 2; pad = pad || 0; opts = opts || {};
  const CH = H + 2 * pad, at = (x, y) => (y + pad) * W + x;
  const L = mapLayout(W, H, opts.nodes, opts.bot);
  const segs = mapPaths(L.nodes, seed);
  const WR = W * R, HR = CH * R;
  const c = document.createElement('canvas'); c.width = WR; c.height = HR;
  const cx = c.getContext('2d'), img = cx.createImageData(WR, HR), d = img.data;
  const setF = (fx, fy, col) => { if (fx < 0 || fy < 0 || fx >= WR || fy >= HR) return; const i = (fy * WR + fx) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255; };
  const K = hexRGB(PAL.K);
  const near = new Float32Array(W * CH);
  const stamp = (px, py, r) => { for (let y = Math.max(-pad, Math.floor(py - r)); y <= Math.min(H + pad - 1, py + r); y++) for (let x = Math.max(0, Math.floor(px - r)); x <= Math.min(W - 1, px + r); x++) { const v = 1 - Math.hypot(x - px, y - py) / r; if (v > near[at(x, y)]) near[at(x, y)] = v; } };
  for (const s of segs) for (let k = 0; k < s.length; k += 3) stamp(s[k].x, s[k].y, 16);
  for (const n of L.nodes) stamp(n.x, n.y, 26);
  const pathD = new Float32Array(W * CH).fill(99), nodeD = new Float32Array(W * CH).fill(99);
  const dist = (arr, px, py, r) => { for (let y = Math.max(-pad, Math.floor(py - r)); y <= Math.min(H + pad - 1, py + r); y++) for (let x = Math.max(0, Math.floor(px - r)); x <= Math.min(W - 1, px + r); x++) { const v = Math.hypot(x - px, y - py); if (v < arr[at(x, y)]) arr[at(x, y)] = v; } };
  for (const s of segs) for (let k = 0; k < s.length; k += 2) dist(pathD, s[k].x, s[k].y, 14);
  for (const n of L.nodes) dist(nodeD, n.x, n.y - 5, 16);
  const icx = W / 2, icy = (L.top + L.bot) / 2, rx = W * (opts.rx || 0.47), ry = (L.bot - L.top) / 2 + 18;
  const samp = (arr, x, y) => arr[at(Math.max(0, Math.min(W - 1, Math.floor(x))), Math.max(-pad, Math.min(H + pad - 1, Math.floor(y))))];
  const seaRGB = (x, y, depth, fx, fy) => {
    let v = 0.78 - Math.min(1, depth / 0.35) * 0.32 - Math.min(1, depth / 1.2) * 0.12;
    v += (fbm(x * 0.05, y * 0.05, seed + 5) - 0.5) * 0.22 + (fbm(x * 0.18, y * 0.12, seed + 12) - 0.5) * 0.08 + (fbm(x * 0.5, y * 0.3, seed + 14) - 0.5) * 0.05;
    const swell = Math.sin(x * 0.11 + y * 0.045 + fbm(x * 0.03, y * 0.03, seed + 13) * 6);
    if (swell > 0.82) v += 0.07; else if (swell < -0.9) v -= 0.05;
    const ripple = Math.sin(x * 0.7 + y * 0.35 + fbm(x * 0.08, y * 0.08, seed + 15) * 5); // drobné vlnky (len v jemnej kresbe)
    if (ripple > 0.93 && depth > 0.05) v += 0.05;
    if (depth < 0.06) v += (0.06 - depth) * 2.5;
    if (depth < 0.035) v = 0.95 - (hash2(fx, fy, 71) < 0.25 ? 0.06 : 0);
    return pickRamp(SEA, Math.max(0.22, v), fx, fy);
  };
  const elev = (x, y) => fbm(x * 0.045, y * 0.045, seed + 3) + (1 - (y - L.top) / (L.bot - L.top)) * 0.28;
  const trees = [];
  // provincie aj v jemnom rozlíšení (hranice a pásy rás po polovičných bodoch) – rovnaký výpočet ako prov v buildIsland
  const provR = new Uint8Array(WR * HR).fill(255);
  const provOf = (x, y) => {
    let best = 0, bd = 1e9;
    const jx = (fbm(x * 0.05, y * 0.05, seed + 31) - 0.5) * 18, jy = (fbm(x * 0.05, y * 0.05, seed + 37) - 0.5) * 18;
    L.nodes.forEach((n, i) => { const d = Math.hypot(x + jx - n.x, (y + jy - n.y) * 1.15); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  for (let fy = 0; fy < HR; fy++) for (let fx = 0; fx < WR; fx++) {
    const x = (fx + 0.5) / R, y = (fy + 0.5) / R - pad;
    const nb = samp(near, x, y);
    const dd = Math.hypot((x - icx) / rx, (y - icy) / ry) + (fbm(x * 0.035, y * 0.035, seed) - 0.5) * 0.42 - nb * 0.35;
    if (dd <= 1) provR[fy * WR + fx] = provOf(x - 0.5, y - 0.5);
    if (dd > 1) { const depth = dd - 1; setF(fx, fy, depth < 0.012 ? (hash2(fx, fy, 72) < 0.7 ? [238, 246, 250] : [196, 226, 240]) : seaRGB(x, y, depth, fx, fy)); continue; } // pena na brehu
    if (dd > 0.92) { // pláž: zrnitý piesok, tmavší mokrý okraj pri vode
      let v = 0.6 + (hash2(fx, fy, seed + 8) - 0.5) * 0.3 - (dd - 0.92) * 3;
      if (dd > 0.985) v -= 0.18;
      setF(fx, fy, pickRamp(SAND, v, fx, fy)); continue;
    }
    const e = elev(x, y);
    if (e > 0.8 && nb < 0.2) {
      const band = (xx, yy) => Math.floor((elev(xx, yy) - 0.8) / 0.06), bd = band(x, y), st = 1 / R;
      let v = 0.42 + bd * 0.13 + (fbm(x * 0.25, y * 0.25, seed + 65) - 0.5) * 0.12 + (hash2(fx, fy, 67) - 0.5) * 0.05;
      if (band(x, y - st) < bd) v += 0.2;
      const cliff = band(x, y - st) > bd || band(x, y - 2 * st) > bd || band(x, y - 3 * st) > bd || band(x, y - 4 * st) > bd;
      if (cliff) v = 0.18 + (fy % 2 ? 0.05 : 0) + (hash2(fx, fy, seed + 66) - 0.5) * 0.08;
      if (band(x - st, y) > bd && !cliff) v -= 0.12;
      setF(fx, fy, pickRamp(SANDSTONE, v, fx, fy)); continue;
    }
    let v = 0.55 + (fbm(x * 0.06, y * 0.06, seed + 4) - 0.5) * 0.5 + (hash2(fx, fy, seed + 2) - 0.5) * 0.14 + (fbm(x * 0.4, y * 0.4, seed + 6) - 0.5) * 0.1; // trsy trávy
    if (e > 0.72) v -= 0.12;
    const pd = samp(pathD, x, y), fn = fbm(x * 0.07, y * 0.07, seed + 9);
    const nearPath = pd < 14, forest = dd < 0.85 && pd >= 4 && samp(nodeD, x, y) >= 13 && (nearPath ? fn > 0.4 : fn > 0.58 && nb < 0.15);
    if (forest) {
      v -= 0.2;
      if (fx % R === 0 && fy % R === 0) { const ix = Math.floor(x), iy = Math.floor(y); if ((ix % (nearPath ? 4 : 5) === 0) && (iy % 4 === 0) && hash2(ix, iy, seed + 10) > (nearPath ? 0.15 : 0.3)) { const tx = ix + Math.floor(hash2(ix, iy, 11) * 3); if (samp(pathD, tx, iy) >= 5 && !trees.some(t => t.x === tx && t.y === iy)) trees.push({ x: tx, y: iy }); } }
    }
    if (hash2(fx, fy, seed + 3) > 0.985 && !forest) v += 0.2; // drobné kvietky / svetlé steblá
    setF(fx, fy, pickRamp(RAMP.grass, v, fx, fy));
  }
  // stromy v jemnej kresbe: tieň na zemi, kmeň, koruna z troch chumáčov so svetlom zľava hore, obrys
  trees.sort((a, b) => a.y - b.y);
  const KR = K;
  for (const t of trees) {
    const tx = (t.x + 0.5) * R, ty = (t.y + 0.5 + pad) * R, rr = 3.4 * R;
    for (let dy = 0; dy <= 2; dy++) for (let dx = -5; dx <= 6; dx++) if ((dx * dx) / 36 + (dy * dy) / 4 <= 1) { const i = ((ty + 5 + dy) * WR + tx + dx) * 4; if (i >= 0 && i < d.length) { d[i] *= 0.7; d[i + 1] *= 0.72; d[i + 2] *= 0.7; } }
    for (let dy = 2; dy <= 6; dy++) { setF(tx, ty + dy, RAMP.dirt[1]); setF(tx - 1, ty + dy, RAMP.dirt[0]); }
    const blobs = [[0, -1.5, rr], [-2.2, 1, rr * 0.8], [2.2, 1, rr * 0.8]];
    const inside = (px, py) => blobs.some(([bx, by, br]) => (px - bx) ** 2 + ((py - by) * 1.15) ** 2 <= br * br);
    for (let dy = -10; dy <= 8; dy++) for (let dx = -10; dx <= 10; dx++) {
      if (!inside(dx, dy)) { if (inside(dx + 1, dy) || inside(dx - 1, dy) || inside(dx, dy + 1) || inside(dx, dy - 1)) setF(tx + dx, ty + dy, KR); continue; }
      const lit = (-dx - dy) / 12, leaf = hash2(tx + dx >> 1, ty + dy >> 1, 91) - 0.5;
      setF(tx + dx, ty + dy, pickRamp(RAMP.bush, 0.5 + lit * 0.6 + leaf * 0.18, tx + dx, ty + dy));
    }
  }
  cx.putImageData(img, 0, 0);
  for (const n of L.nodes) n.y += pad;
  for (const sg of segs) for (const pt of sg) pt.y += pad;
  return { bg: c, R, segs, nodes: L.nodes, provR };
}

// ikonka misie na mape: osada (tiny) alebo hlavné mesto (capital) rasy z PixelLabu v jemnej kresbe (map-village-art.js),
// polárni sú severania; bez kresby stará kresba hradu / orkskej pevnosti
const VILLAGE_SPR = {};
function mapVillage(race, capital) {
  race = race === 'polar' ? 'nordic' : race;
  const key = race + (capital ? ':capital' : ':tiny');
  if (VILLAGE_SPR[key]) return VILLAGE_SPR[key];
  const set = typeof MAP_VILLAGES !== 'undefined' && (MAP_VILLAGES[race] || MAP_VILLAGES.human), art = set && (capital ? set.capital : set.tiny);
  let spr;
  if (art && typeof artBuilding === 'function') spr = artBuilding(art, 0, false);
  else { const c = race === 'orc' ? makeOrcFort() : makeMiniCastle(false); spr = c.c ? c : { c, w: c.width, h: c.height }; }
  return (VILLAGE_SPR[key] = spr);
}

// pevnosť orkov pri misii 10
function makeOrcFort() {
  // orkská pevnosť (15x15) rovnakou technikou ako hrad ľudí (painter, tónovanie s ditheringom, tmavý obrys siluety):
  // hala zo zvieracích koží s kostenými klmi, palisáda s kostenými hrotmi, brána a fakle
  const p = painter(15, 15);
  const WD = ['#2a1a0e', '#4a2e18', '#6e4422', '#8a5a2e', '#a86c38', '#c48a4c'].map(hexRGB);
  const HIDE = ['#3a2616', '#5e4430', '#7e5c3c', '#a07c54', '#bc9a6c', '#d2b484'].map(hexRGB);
  const K = hexRGB(PAL.K);
  // hala: lichobežníková strecha, svetlá ľavá a tienená pravá strana, pásy koží, spodný okraj v tieni
  const top = 4, eave = 8, x0 = 1, x1 = 13, cx = 7;
  for (let y = top; y <= eave; y++) {
    const t = (y - top) / (eave - top), hw = 1.5 + t * ((x1 - x0) / 2 - 1.5);
    for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) {
      const side = (x - (cx - hw)) / (2 * hw);
      p.shade(x, y, HIDE, 0.86 - side * 0.56 - t * 0.06 + ((y - top) % 2 ? -0.1 : 0.04) + (y === eave ? -0.25 : 0));
    }
  }
  for (let x = cx - 1; x <= cx + 1; x++) p.shade(x, top - 1, WD, 0.7);                  // hrebeň
  // kostené kly na koncoch hrebeňa
  for (const [hx, d] of [[5, -1], [9, 1]]) { p.set(hx, 3, BONE); p.set(hx + d, 2, BONE); p.set(hx + d * 2, 1, BONE2); }
  // tmavá čiara medzi strechou a palisádou (diely sú oddelené ako na hrade ľudí)
  for (let x = 0; x < 15; x++) if (p.get(x, eave)) p.set(x, eave + 1, K);
  // palisáda: koly po dvoch stĺpcoch (svetlá a tienená strana), rôzna výška, kostené hroty, kožené previazanie
  const pt = 10;
  for (let x = 0; x < 15; x++) {
    const li = x >> 1, lx = x & 1, t0 = pt + ((li * 5) % 3 === 0 ? 0 : 1);
    for (let y = t0; y < 15; y++) p.shade(x, y, WD, y === t0 + 2 ? (lx ? 0.1 : 0.22) : (lx ? 0.4 : 0.8) - (y - t0) * 0.02);
    p.set(x, t0 - 1, lx ? BONE2 : BONE);
  }
  // brána: tmavý priechod v ráme
  for (let y = pt + 2; y < 15; y++) for (let x = 6; x <= 8; x++) p.set(x, y, hexRGB('#0a0604'));
  for (let x = 5; x <= 9; x++) p.shade(x, pt + 1, WD, x === 5 ? 0.95 : 0.6);
  for (const x of [5, 9]) for (let y = pt + 2; y < 15; y++) p.shade(x, y, WD, x === 5 ? 0.9 : 0.35);
  // fakle po stranách brány
  for (const tx of [3, 11]) { p.set(tx, pt + 1, WD[2]); p.set(tx, pt, EMBER); p.set(tx, pt - 1, hexRGB('#fff070')); }
  return p.finish();
}

// ---- Odomykanie: čo prináša každá misia (misia 1 = základná výbava) ----
const UNLOCKS = [
  [{ id: 'paving', name: 'Dlažba', icon: 'paving' }, { id: 'tower', name: 'Strážna veža', icon: 'tower' }, { id: 'wall', name: 'Hradby', icon: 'wall' }, { id: 'pit', name: 'Jama s ostňami', icon: 'pit' }, { id: 'gate', name: 'Brána', icon: 'gate', desc: 'Prerob hradbu na bránu – tvoji rytieri cez ňu prejdú, horda nie.' }],
  [{ id: 'lvl2', name: 'Radnica a stavby úrovne 2', icon: 'hall', desc: 'Vylepši radnicu na kameň – a s ňou všetky stavby a strelcov.' }, { id: 'mine', name: 'Zlatá baňa', icon: 'mine' }, { id: 'pitch', name: 'Smolná veža', icon: 'pitch', desc: 'Leje vriacu smolu pod seba a k blízkym hradbám – kto do nich búcha, dostane veľké poškodenie.' }, { id: 'wallArcher', name: 'Lukostrelec na hradbách', icon: 'u_archer', desc: 'Postav lukostrelca priamo na hradbu – strieľa rýchle šípy na hordu.' }],
  [{ id: 'mage', name: 'Ohnivá veža', icon: 'mage' }, { id: 'icetower', name: 'Ľadový plameň', icon: 'mageIce', desc: 'Ohnivú vežu prepneš na ľad – ľadové strely spomalia zasiahnutého aj nepriateľov okolo neho. Späť na oheň kedykoľvek.' }, { id: 'workshop', name: 'Dielňa remeselníka', icon: 'workshop' }],
  [{ id: 'hedge', name: 'Živý plot', icon: 'hedge' }, { id: 'lvl3', name: 'Radnica a stavby úrovne 3', icon: 'hall', desc: 'Vylepši radnicu na kameň s kovaním – a s ňou všetky stavby a strelcov.' }, { id: 'barracks', name: 'Kasárne a rytieri', icon: 'barracks' }],
  [{ id: 'range', name: 'Strelnica a lukostrelci', icon: 'range' }],
  [{ id: 'ballista', name: 'Balista', icon: 'ballista' }, { id: 'lvl4', name: 'Radnica a stavby úrovne 4', icon: 'hall', desc: 'Vylepši radnicu na tmavé opevnenie – a s ňou všetky stavby a strelcov.' }, { id: 'stables', name: 'Stajne a jazdci', icon: 'stables', desc: 'Jazdci rýchlo obídu líniu a idú po strelcoch, šamanoch a podkopníkoch.' }, { id: 'siegeRam', name: 'Baranidlo', icon: 'u_siegeRam', desc: 'Obliehací stroj zo záložky Stroje. Ide rovno na tábor hordy a rozbíja jeho stavby, orkov si nevšíma. Keď tábor nie je, rozráža hordu.' }],
  [{ id: 'wallCrossbow', name: 'Kušník na hradbách', icon: 'u_crossbow', desc: 'Silnejší strelec na hradby s väčším dosahom.' }, { id: 'chapel', name: 'Kaplnka', icon: 'chapel' }, { id: 'spikes', name: 'Ostnaté hradby', icon: 'wall', desc: 'Ostne zrania každého, kto do hradby udrie.' }, { id: 'armory', name: 'Zbrojnica a kopijníci', icon: 'armory', desc: 'Kopijníci útočia spoza rytierov a jazdu zastavia aj s trojnásobnou silou.' }, { id: 'siegeCat', name: 'Pojazdný katapult', icon: 'u_siegeCat', desc: 'Obliehací stroj zo záložky Stroje. Z diaľky ostreľuje tábor hordy, inak hádže balvany do najhustejšej hordy.' }],
  [{ id: 'firepit', name: 'Ohnivá jama', icon: 'firepit' }, { id: 'beartrap', name: 'Medvedia pasca', icon: 'beartrap' }],
  [{ id: 'falconry', name: 'Sokoliareň a sokoly', icon: 'falconry', desc: 'Sokoly letia ponad hradby a lovia netopiere, šamanov a podkopníkov. Pechota na ne nedosiahne, strelci ich však ľahko zostrelia.' }, { id: 'lvl5', name: 'Radnica a stavby úrovne 5', icon: 'hall', desc: 'Vylepši radnicu na kráľovský kameň – a s ňou všetky stavby.' }, { id: 'spec', name: 'Špecializácia veží', icon: 'tower', desc: 'Veža od úrovne 3 dostane ohnivé šípy, rýchlu streľbu alebo ostreľovača.' },{ id: 'spikeTypes', name: 'Ohnivé a ľadové ostne', icon: 'wall', desc: 'Ostne na hradbách môžu útočníka podpáliť alebo spomaliť.' }],
  [], // misia 10: ohnivý voz a obliehacia veža sú z hry vyradené
];
// ostnaté hradby (aj ohnivé a ľadové), kušník na hradbách a medvedia pasca sú z hry vyradené – neodomykajú sa
for (const l of UNLOCKS) for (let i = l.length - 1; i >= 0; i--) if (['spikes', 'spikeTypes', 'wallCrossbow', 'beartrap'].includes(l[i].id)) l.splice(i, 1);
// noví nepriatelia – predstavia sa v danej misii (jeden alebo zoznam)
const ENEMY_INTRO = {
  3: { id: 'garcher', name: 'Goblin-lukostrelec', desc: 'strieľa na budovy z diaľky' },
  4: { id: 'bat', name: 'Netopiere', desc: 'preletia ponad hradby priamo k radnici' },
  5: { id: 'ram', name: 'Baranidlo', desc: 'rozbíja hradby a rytierov ignoruje' },
  6: { id: 'shaman', name: 'Šaman', desc: 'lieči ostatných – zabi ho ako prvého' },
  // medvedí jazdec a podkopník zrušení (stará hrubá kresba)
  7: { id: 'giantRam', name: 'Obrie baranidlo', desc: 'obor v hrubom pancieri ide rovno na hradby a radnicu – veže a jednotky ho len škrabnú, obliehacie stroje ho rozbijú' },
  8: [{ id: 'mammoth', name: 'Vojnový mamut', desc: 'obor v hrubom pancieri – goblini z vežičky strieľajú za chôdze a mamut pošliape vojakov; proti nemu pošli obliehacie stroje' }],
  9: { id: 'wolf', name: 'Vlčí jazdci', desc: 'prebehnú cez rytierov a idú po lukostrelcoch – zastavia ich kopijníci' },
  10: { id: 'orcKing', name: 'Orkský veľkráľ', desc: 'vyjde z tábora v poslednej vlne – dupnutím omračuje a privoláva goblinov' },
};
// nakazení ľudia proti hráčovi za ľudí (ostrov ľudí): tie isté druhy nepriateľov vo vzhľade ľudských jednotiek
const HUMAN_FOE_INTRO = {
  3: { id: 'garcher', name: 'Lukostrelci', desc: 'strieľajú na budovy z diaľky' },
  4: { id: 'bat', name: 'Sokoly', desc: 'preletia ponad hradby priamo k radnici' },
  5: { id: 'ram', name: 'Baranidlo', desc: 'rozbíja hradby a rytierov ignoruje' },
  6: { id: 'shaman', name: 'Mních', desc: 'lieči ostatných – zabi ho ako prvého' },
  7: [{ id: 'bear', name: 'Ťažká jazda', desc: 'nápor zrazí rytiera aj jazdca – zastavia ju len kopijníci' },
      { id: 'giantRam', name: 'Veľké baranidlo', desc: 'obor v hrubom pancieri ide rovno na hradby a radnicu – veže a jednotky ho len škrabnú, obliehacie stroje ho rozbijú' }],
  8: { id: 'mammoth', name: 'Obliehacia veža', desc: 'obor v hrubom pancieri – lukostrelci z cimburia strieľajú za jazdy a veža prevalcuje vojakov; proti nej pošli obliehacie stroje' },
  9: { id: 'wolf', name: 'Jazdci', desc: 'prebehnú cez rytierov a idú po lukostrelcoch – zastavia ich kopijníci' },
  10: { id: 'orcKing', name: 'Veliteľ jazdy', desc: 'vyjde z tábora v poslednej vlne – dupnutím koňa omračuje a privoláva rytierov' },
};
// nakazení orkovia proti hráčovi za orkov (Oblasť orkov)
const ORC_FOE_INTRO = {
  3: { id: 'garcher', name: 'Goblin-lukostrelec', desc: 'strieľa na budovy z diaľky' },
  4: { id: 'bat', name: 'Netopiere', desc: 'preletia ponad palisádu priamo k pevnosti' },
  5: { id: 'ram', name: 'Baranidlo', desc: 'rozbíja palisádu a orkov ignoruje' },
  6: { id: 'shaman', name: 'Šaman', desc: 'lieči ostatných – zabi ho ako prvého' },
  7: { id: 'giantRam', name: 'Obrie baranidlo', desc: 'obor v hrubom pancieri ide rovno na palisádu a pevnosť – veže a jednotky ho len škrabnú, obliehacie stroje ho rozbijú' },
  8: [{ id: 'mammoth', name: 'Vojnový mamut', desc: 'obor v hrubom pancieri – goblini z vežičky strieľajú za chôdze a mamut pošliape vojakov; proti nemu pošli obliehacie stroje' }],
  9: { id: 'wolf', name: 'Vlčí jazdci', desc: 'prebehnú cez orkov a idú po goblinoch s lukmi – zastavia ich surovci' },
  10: { id: 'orcKing', name: 'Orkský veľkráľ', desc: 'vyjde z tábora v poslednej vlne – dupnutím omračuje a privoláva goblinov' },
};
// za orkov útočia ľudia: tie isté druhy nepriateľov (rovnaká mechanika) vo vzhľade ľudských jednotiek
const ORC_ENEMY_INTRO = {
  3: { id: 'garcher', name: 'Lukostrelci', desc: 'strieľajú na budovy z diaľky' },
  4: { id: 'bat', name: 'Sokoly', desc: 'preletia ponad palisádu priamo k pevnosti' },
  5: { id: 'ram', name: 'Baranidlo', desc: 'rozbíja palisádu a orkov ignoruje' },
  6: { id: 'shaman', name: 'Mních', desc: 'lieči ostatných – zabi ho ako prvého' },
  7: [{ id: 'bear', name: 'Ťažká jazda', desc: 'nápor zrazí orka aj vlčieho jazdca – zastavia ju len surovci' },
      { id: 'giantRam', name: 'Veľké baranidlo', desc: 'obor v hrubom pancieri ide rovno na palisádu a pevnosť – veže a jednotky ho len škrabnú, obliehacie stroje ho rozbijú' }],
  8: { id: 'mammoth', name: 'Obliehacia veža', desc: 'obor v hrubom pancieri – lukostrelci z cimburia strieľajú za jazdy a veža prevalcuje vojakov; proti nej pošli obliehacie stroje' }, // remeselníci s prachom zrušení
  9: { id: 'wolf', name: 'Jazdci', desc: 'prebehnú cez orkov a idú po goblinoch s lukmi – zastavia ich surovci' },
  10: { id: 'orcKing', name: 'Veliteľ jazdy', desc: 'vyjde z tábora v poslednej vlne – dupnutím koňa omračuje a privoláva rytierov' },
};
// za orkov sa jedový kotol (icetower) odomyká ako druhá veža (misia 2) a ohnivý totem (mage) až v misii 3
let UNLOCK_RACE = 'human';
// kušník na hradbách, ostnaté hradby a živý plot majú len ľudia
const ORC_UNLOCKS = UNLOCKS.map(l => l.filter(u => !['wallCrossbow', 'spikes', 'spikeTypes', 'hedge'].includes(u.id)).map(u => Object.assign({}, u)));
{ const i = ORC_UNLOCKS[2].findIndex(u => u.id === 'mage'), j = ORC_UNLOCKS[1].findIndex(u => u.id === 'pitch'); if (i >= 0 && j >= 0) { const m = ORC_UNLOCKS[2].splice(i, 1)[0]; ORC_UNLOCKS[2].unshift(ORC_UNLOCKS[1].splice(j, 1, m)[0]); } } // za orkov ostáva pôvodné poradie (smolnú vežu nemajú): ich veža v 2. misii, smolná karta v 3.
ORC_UNLOCKS[3].unshift({ id: 'mud', name: 'Bahno', icon: 'mud' }); // orkovia majú namiesto živého plota bahno (misia 4)
(() => {
  const a = ORC_UNLOCKS[1], b = ORC_UNLOCKS[2], i = a.findIndex(u => u.id === 'mage'), j = b.findIndex(u => u.id === 'icetower');
  [a[i], b[j]] = [b[j], a[i]];
  Object.assign(a[i], { icon: 'icetower', desc: undefined }); // za orkov je to jedový kotol (meno a popis z BUILD)
})();
// ľudia (až po skopírovaní pre orkov): kostol s liečiteľom (misia 7), zbrojnicu nahradia kopijníci v kasárňach (misia 7); sokoliareň v 9. misii
(() => {
  const put = (m, id, u) => { const l = UNLOCKS[m - 1], i = l.findIndex(q => q.id === id); l[i] = u; };
  put(7, 'chapel', { id: 'chapel', name: 'Kostol a liečiteľ', icon: 'chapel', desc: 'Liečiteľ (mág) chodí za rytiermi a hrdinom a lieči ich.' });
  put(7, 'armory', { id: 'armory', name: 'Kopijníci v kasárňach', icon: 'u_spear', desc: 'Kasárne prepneš na kopijníkov – útočia spoza rytierov a jazdu zastavia aj s trojnásobnou silou.' });
})();
const unlocksOf = () => UNLOCK_RACE === 'orc' ? ORC_UNLOCKS : UNLOCKS;
function techFor(m) {
  const s = new Set(), U = unlocksOf();
  for (let i = 0; i < Math.min(m, U.length); i++) U[i].forEach(u => s.add(u.id));
  return s;
}
function unlockMissionOf(id) {
  const U = unlocksOf();
  for (let i = 0; i < U.length; i++) if (U[i].some(u => u.id === id)) return i + 1;
  return 1;
}

// ---- Malý hradík pre bod misie na mape (15x14) ----
function makeMiniCastle(locked) {
  // biela citadela (15x14): svetlý kameň, vysoká stredná veža so zlatým hrotom, nižšie krídla so zlatými lemami;
  // zamknutá je stmavená, bez zlata a svetla
  const p = painter(15, 14);
  const b = locked ? -0.45 : 0, st = STONE_WHITE;
  const roof = locked ? ['#14141a', '#1e1e28', '#2c2c38', '#3e3e4c', '#525262'].map(hexRGB) : ROOF_BLUE;
  const wall = (x0, x1, y0, y1, seed) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      let v = 0.66 + b - (x - x0) / Math.max(1, x1 - x0) * 0.3 + ((y - y0) % 3 === 2 ? -0.2 : 0) + (hash2(x, y, seed) - 0.5) * 0.1;
      if ((y - y0) % 3 !== 2 && (x + Math.floor((y - y0) / 3) * 2) % 4 === 0) v -= 0.12;
      p.shade(x, y, st, v);
    }
  };
  const cone = (cx, yTop, yBot, hw) => {
    for (let y = yTop; y <= yBot; y++) {
      const w = (y - yTop + 1) / (yBot - yTop + 1) * hw;
      for (let x = Math.floor(cx - w); x <= Math.ceil(cx + w); x++) {
        const nx = (x - cx) / Math.max(0.6, w);
        if (Math.abs(nx) > 1.15) continue;
        p.shade(x, y, roof, 0.62 - nx * 0.32 + (y === yBot ? -0.25 : 0));
      }
    }
  };
  const win = (x, y) => p.set(x, y, locked ? hexRGB('#1e1e28') : GLOW);
  // nižšie bočné krídla s kužeľovými strechami
  for (const [x0, x1] of [[1, 4], [10, 13]]) { wall(x0, x1, 7, 13, 5); cone((x0 + x1) / 2, 3, 7, 2.6); win(Math.round((x0 + x1) / 2), 10); }
  // vysoká stredná veža so zlatým hrotom
  wall(5, 9, 4, 13, 7);
  cone(7, 0, 5, 2.6);
  if (!locked) {
    p.set(7, 0, GOLD);
    for (let x = 5; x <= 9; x++) p.set(x, 6, x % 2 ? GOLD : GOLD2);
    for (const x0 of [1, 10]) for (let x = x0; x <= x0 + 3; x++) p.set(x, 8, x % 2 ? GOLD : GOLD2);
  }
  win(7, 8);
  // brána
  for (let y = 11; y <= 13; y++) for (let x = 6; x <= 8; x++) {
    if (y === 11 && (x === 6 || x === 8)) continue;
    p.set(x, y, locked ? hexRGB('#14100c') : (x === 6 || x === 8 ? WOOD[1] : WOOD[3]));
  }
  return p.finish();
}
