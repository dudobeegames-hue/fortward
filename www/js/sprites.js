'use strict';
// Fortward – pixel-art sprity. Každý znak = 1 pixel, farby z palety PAL.
// Svetlo zľava zhora, obrys K (tónovaná takmer čierna).

const PX_LEVELS = 16; // spoločná farebná hĺbka celej scény
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);

function snapC(v) { return Math.round(v * (PX_LEVELS - 1) / 255) * 255 / (PX_LEVELS - 1); }
function hexRGB(h) {
  const n = parseInt(h.slice(1), 16);
  return [snapC(n >> 16 & 255), snapC(n >> 8 & 255), snapC(n & 255)];
}
function rgbStr(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }

const PAL = {
  K: '#1c140e', W: '#ffffff',
  s: '#f0b888', S: '#b87850',                         // koža
  c: '#88b4ff', B: '#3c64c8', n: '#22337a',           // modrá látka
  w: '#f4f4f8', m: '#bcc0cc', M: '#80869a', D: '#4a4e60', // kov
  l: '#a86c38', L: '#6e4422', d: '#3e2614',           // drevo / koža
  g: '#f8d048', G: '#b88420',                         // zlato
  o: '#9cd45a', O: '#62a03a', q: '#305c22',           // orkská koža
  r: '#e84838', R: '#8c2018',                         // červená
  p: '#a868e8', P: '#64349c', v: '#e0b8ff',           // fialová (mág)
  y: '#fff070', e: '#eee6cc', E: '#a8a088',           // žltá, kosť
};

// zlaté brnenie ľudských jednotiek z budov najvyššej úrovne: oceľ (w, m, M, D) nahradí zlato, látka ostáva modrá
const PAL_GOLD_ARMOR = { w: '#fff6c0', m: '#f8d048', M: '#c8962c', D: '#7a5418' };
// lukostrelec nosí kožu: zlatá kapucňa, tulec aj pozlátený luk (koža a drevo l, L, d)
const PAL_GOLD_ARCHER = Object.assign({ l: '#e8b838', L: '#a87a24', d: '#5e4012' }, PAL_GOLD_ARMOR);

// ---- Obrancovia (pohľad zozadu – pozerajú na hordu) ----
const DEF_ARCHER = [
  '..KK......KK..',
  '.KlK..KKKKwrK.',
  '.KlK.KcBBnKlK.',
  'KlKm.KcBBnKlK.',
  'KlKm.KBBBnlK..',
  'KlKmKKnBnlnK..',
  'KlKmKBKnlnKBK.',
  'KlKssBclBBBnK.',
  'KlKsscBlBBBnK.',
  'KlKmKBlBBBnnK.',
  'KlKmKLgLLLLLK.',
  '.KlKKnBBBBnnK.',
  '.KlK.KnBKBnK..',
  '..KK.KLLKLLK..',
  '.....KddKddK..',
  '.....KKK.KKK..',
];

const DEF_KNIGHT = [ // kušník – prilba s modrým chocholom ako na inšpirácii
  '......KK......',
  '.....KcBK.....',
  '....KKcBnKK...',
  '...KwmcBnMDK..',
  '...KmmcBnMDK..',
  '...KmmMBnMDK..',
  '...KMMMMMDDK..',
  'Kl.KMKDDDKMDlK',
  'KlKmMMKKKMDDlK',
  '.KlllKMMKlllK.',
  '..KKcBKKBnKK..',
  '...KBBBBBnnK..',
  '...KLLgLLLLK..',
  '...KnBBKBnnK..',
  '...KMMDKMDDK..',
  '...KKKK.KKKK..',
];

const DEF_MAGE = [
  '......K....KK.',
  '.....KvK..KWyK',
  '.....KpPK.KyyK',
  '....KvpPK..KK.',
  '....KppPPK.KlK',
  '...KvppPPPK.lK',
  '.KKKKKKKKKKKlK',
  '..KmmmmMMDKKlK',
  '..KppppPPPPssK',
  '..KvpppPPPPKlK',
  '..KggggGGGGKlK',
  '..KvppPPPPPKlK',
  '.KvpppPPPPPKlK',
  '.KvppPPPPPPKlK',
  '.KvvvvvvvPPKlK',
  '.KKKKKKKKKK.K.',
];

// Rytier z kasární – zozadu, štít a meč (2 snímky chôdze)
const SOLDIER_BODY = [
  '......KK......',
  '.....KcBK.....',
  '....KKcBnKK...',
  '...KwmcBnMDK.K',
  '...KmmMMMMDKKw',
  '.KKKKMMMMDKKmK',
  'KcBBKKKKKKBKmK',
  'KBmBKcBBBnBKsK',
  'KBBnKBBBBnnKKK',
  'KnBnKLLgLLLK..',
  '.KnKKnBBKBnK..',
];
const SOLDIER_LEGS = [
  ['..K.KMMDKMDK..',
   '....KKKK.KKK..'],
  ['....KMDKKMMK..',
   '....KKK..KKK..'],
];

// Mních z kaplnky – kapucňa, hnedá kutňa, povrazový opasok, palica s krížikom
const MONK_BODY = [
  '.....KK.....K.',
  '....KlLK...KgK',
  '...KlLLLK..KlK',
  '...KlLLLdK.KlK',
  '...KKdddKK.KlK',
  '..KlLLLLLdKKlK',
  '.KlLLLLLLLdslK',
  '.KlLLLLLLLdKlK',
  '.KlLeeeeeLdKlK',
  '.KlLLLeLLLdKlK',
  '.KlLLLLLLLdKlK',
];
const MONK_LEGS = [
  ['.KdLLLLLLLdKlK',
   '..KKK..KKK..K.'],
  ['.KdLLLLLLLdKlK',
   '...KKK.KKK..K.'],
];
// mních pri liečení: palicu zdvihne nad hlavu (ruka hore, rukáv po palici)
const MONK_CAST = [
  '............K.',
  '...........KgK',
  '...........KlK',
  '...........KlK',
  '.....KK....KlK',
  '....KlLK...KlK',
  '...KlLLLK.KslK',
  '...KlLLLdKLLlK',
  '...KKdddKKLKlK',
  '..KlLLLLLdLKlK',
  '.KlLLLLLLLdKlK',
  '.KlLLLLLLLdKlK',
  '.KlLeeeeeLdKK.',
  '.KlLLLeLLLdK..',
  '.KlLLLLLLLdK..',
  '.KdLLLLLLLdK..',
  '..KKK..KKK....',
];
// Remeselník z dielne – čiapka, plátenná košeľa, kožená zástera (kladivo sa kreslí zvlášť, pohyblivé)
const CRAFT_BODY = [
  '.....KKKK.....',
  '....KLlLLK....',
  '....KLLLdK....',
  '....KddddK....',
  '..KKeEEEEeKK..',
  '.KeELEEEELeK..',
  '.KeEELEELEesK.',
  '.KeEEELLEEEK..',
  '.KLLLLLLLLLK..',
  '.KdLLLLLLLdK..',
  '..KdLLLLLdK...',
];
const CRAFT_LEGS = [
  ['...KddKKddK...',
   '...KKK..KKK...'],
  ['....KddKddK...',
   '....KKK.KKK...'],
];

// Kráľ – zozadu, koruna, hermelín, červený plášť
const KING_BODY = [
  '....K.KK.K....',
  '...KgKggKgK...',
  '...KggGgGGK...',
  '...KlLLLLdK...',
  '...KlLLLLdK..K',
  '..KeWeKeeEK.Kw',
  '.KrrreeeeRRKKm',
  '.KrrrrrrRRRKsK',
  'KrrrrrrrRRRRKK',
  'KrrrrrrRRRRRK.',
  'KrrrrrRRRRRRK.',
  'KrrrrRRRRRRRK.',
  '.KKKKKKKKKKK..',
];
const KING_LEGS = [
  ['...KMDK.KMDK..',
   '...KKK..KKK...'],
  ['....KMDKKMDK..',
   '....KKK.KKK...'],
];

// Paladin – zozadu, strieborná prilba so zlatým hrebeňom, biely plášť so zlatým krížom, bojové kladivo
const PALADIN_BODY = [
  '.....KKKK.....',
  '....KgggGK....',
  '...KwmmmMDKKKK',
  '...KmmmmMDKwmK',
  '...KmMMMMDKmMK',
  '.KwmMDDDDmMKlK',
  '.KeeeeggeeEKlK',
  '.KeeeeggeeEKsK',
  'KeeeggggggEEKK',
  'KeeeeggeeEEEK.',
  'KeeeeggeeEEEK.',
  'KeeeeggeeEEEK.',
  '.KKKKKKKKKKK..',
];
const PALADIN_LEGS = [
  ['...KmDK.KmDK..',
   '...KKK..KKK...'],
  ['....KmDKKmDK..',
   '....KKK.KKK...'],
];
const PAL_PALADIN = { e: '#f4f0e6', E: '#b0a894' };
// Čarodejka – zozadu, kapucňa, dlhé ryšavé vlasy, karmínový plášť so zlatým opaskom, palica s ohnivou guľou
const SORC_BODY = [
  '....KKKKK.KyyK',
  '...KrrrrRKKffK',
  '...KrrRRRRKKgK',
  '...KhhhhHK.KlK',
  '..KhhHhhHHKKlK',
  '.KRrhhHhHRRKlK',
  '.KrrrhHhHRRKsK',
  'KrrrrrhHRRRKlK',
  'KrgggggggRRKlK',
  'KrrrrrRRRRRKlK',
  'KrrrrRRRRRRKlK',
  'KrrrRRRRRRRKlK',
  '.KKKKKKKKKKKlK',
];
const SORC_LEGS = [
  ['...KddK.KddKK.',
   '...KKK..KKK...'],
  ['....KddKKddKK.',
   '....KKK.KKK...'],
];
const PAL_SORC = { r: '#c8406c', R: '#6c1c44', h: '#f8a040', H: '#b8501c', y: '#fff070', f: '#f87830' };


// Goblin-lukostrelec – kapucňa a luk, strieľa na budovy z diaľky
const GARCHER_BODY = [
  '....KKKK....',
  'KK.KRRRRK.KK',
  'KoKRooooRKqK',
  '.KKoroorOKK.',
  '..KoooOOOK.K',
  '..KOwOwOqKKl',
  '.KoKOOOqKoKl',
  '.KoKLLLLKoKl',
  '..KKLlLdKKKl',
];
// Netopier – 2 snímky mávania krídlami
const BAT_FRAMES = [
  ['K...........K',
   'KK.........KK',
   'KPK..K.K..KPK',
   'KPPK.KPK.KPPK',
   '.KPPKrPrKPPK.',
   '..KPPPPPPPK..',
   '...KK.K.KK...',
   '.............'],
  ['.............',
   '.....K.K.....',
   '.....KPK.....',
   '....KrPrK....',
   '..KKKPPPKKK..',
   '.KPPPPPPPPPK.',
   'KPPK.KPK.KPPK',
   'KK...K.K...KK'],
];
// Beranidlo – krytá strieška so železnou hlavicou na kolesách
const RAM_FRAMES = [
  ['...KKKKKKKKKKKK...',
   '..KlllllllllllLK..',
   '.KlLlLlLlLlLlLLLK.',
   'KlllllllllllLLLLLK',
   'KKKKKKKKKKKKKKKKKK',
   '.KdLLLLLLLLLLLLdK.',
   'KKKdLLLKMMKLLLdKKK',
   'KlKKdLKmwMDKLdKKlK',
   'KLlKKKKMmMDKKKKLlK',
   'KdLK..KMMMDK..KdLK',
   'KLdK..KDDDDK..KLdK',
   '.KK....KKKK....KK.'],
  ['...KKKKKKKKKKKK...',
   '..KlllllllllllLK..',
   '.KlLlLlLlLlLlLLLK.',
   'KlllllllllllLLLLLK',
   'KKKKKKKKKKKKKKKKKK',
   '.KdLLLLLLLLLLLLdK.',
   'KKKdLLLKMMKLLLdKKK',
   'KLKKdLKmwMDKLdKKLK',
   'KdLKKKKMmMDKKKKdLK',
   'KLlK..KMMMDK..KLlK',
   'KlLK..KDDDDK..KlLK',
   '.KK....KKKK....KK.'],
];
// Šaman – lebkový čelenkový pokrov, fialové rúcho, palica so zeleným svetlom
const SHAMAN_BODY = [
  '...K.KK.K...KK',
  '..KeKeeKeK.KoK',
  '..KeeEEeeK.KoK',
  '..KoqrOrqK..lK',
  '..KooOOOOK..lK',
  '..KowOOwqK..lK',
  '.KPPKOOKPPK.lK',
  'KPpPPKKPPPPKoK',
  'KPpPPPPPPPPKlK',
  'KPpPPgPPPPPKlK',
  '.KpPPPPPPPPKlK',
  '.KpPPPPPPPPKlK',
  '.KPPPPPPPPPKlK',
];
const SHAMAN_LEGS = [
  ['..KqOK.KOqK...', '..KKKK.KKKK...'],
  ['.KqOK...KOqK..', '.KKKK...KKKK..'],
];
// Jazdec na koni – zozadu
const RIDER_FRAMES = [
  ['......KK.......',
   '.....KcBK......',
   '....KKcBnKK....',
   '...KwmcBnMDK...',
   '...KmmMMMMDK...',
   '..KKBBBBBBnKK..',
   '..KBcBBBBBnBK..',
   '..KlKBBBBnKlK..',
   '.KLlLLLLLLLLLK.',
   'KlLLLLLLLLLLLdK',
   'KlLLLLlLLLLLLdK',
   '.KLLLLLLLLLLdK.',
   '..KLdK...KLdK..',
   '..KLdK...KLdK..',
   '..KddK...KddK..',
   '..KKK.....KKK..'],
  ['......KK.......',
   '.....KcBK......',
   '....KKcBnKK....',
   '...KwmcBnMDK...',
   '...KmmMMMMDK...',
   '..KKBBBBBBnKK..',
   '..KBcBBBBBnBK..',
   '..KlKBBBBnKlK..',
   '.KLlLLLLLLLLLK.',
   'KlLLLLLLLLLLLdK',
   'KlLLLLlLLLLLLdK',
   '.KLLLLLLLLLLdK.',
   '...KLdK.KLdK...',
   '..KLdK...KLdK..',
   '..KddK...KddK..',
   '..KKK.....KKK..'],
];
// kopijník: kópia rytiera s kopijou namiesto meča
const SPEAR_BODY = SOLDIER_BODY.map((row, r) => {
  const a = row.split('');
  if (r <= 9) { a[12] = r === 0 ? 'w' : r === 1 ? 'm' : 'l'; if (r <= 1) { a[11] = a[11] === '.' ? 'K' : a[11]; a[13] = 'K'; } }
  return a.join('');
});

// ---- Horda (pohľad spredu – idú k hráčovi) ----
const GOBLIN_BODY = [
  '....KKKK....',
  'KK.KooooK.KK',
  'KoKoooooOKqK',
  '.KKoroorOKK.',
  '..KoooOOOK..',
  '..KOwOwOqK..',
  '.KoKOOOqKwK.',
  '.KoKLLLLKMK.',
  '..KKLlLdKoK.',
];
// podkopník – goblin s bombou v ruke (horiaci knôt)
const SAPPER_BODY = [
  '....KKKK.......',
  'KK.KooooK.KK...',
  'KoKoooooOKqKy..',
  '.KKoroorOKK.L..',
  '..KoooOOOK.KLK.',
  '..KOwOwOqKKDmDK',
  '.KoKOOOqKoKDDDK',
  '.KoKLLLLKoKDDDK',
  '..KKLlLdK..KKK.',
];
const GOBLIN_LEGS = [
  ['...KqKKqK...',
   '...KoK.KqK..',
   '...KK...KK..'],
  ['...KqKKqK...',
   '..KqK..KoK..',
   '..KK....KK..'],
];

const ORC_BODY = [
  '....KKKKKK.....',
  '...KooooooK.KK.',
  '..KooOOOOOqKmMK',
  '..KoqrOOrqqKmMK',
  '..KoooOOOOqKKlK',
  '..KowOOOOwqK.lK',
  '...KKOOOqKK..lK',
  '.KMmKoOOqKMmKoK',
  'KmMMKOOOOKMMDlK',
  'KoKKLLgLLLKKKlK',
  'KoK.KLLLLLK..lK',
  '.K..KLlLLdK..K.',
];
const ORC_LEGS = [
  ['....KqOKOqK....',
   '....KqOKOqK....',
   '....KddKddK....',
   '....KKKKKKK....'],
  ['....KqOKKOqK...',
   '...KqOK.KOqK...',
   '...KddK..KddK..',
   '...KKK....KKK..'],
];

const BRUTE_BODY = [
  '.KK....KKKK....KK.',
  'KeEK..KmwmMK..KEeK',
  'KeEEKKmmmMMDKKEEeK',
  '.KEEEKmMMMMDKEEEK.',
  '..KKKDDDDDDDDKKK..',
  '....KoqrOOrqqKKMK.',
  '....KoOOOOOOqKlLLK',
  '....KowOOOOwqKlLLK',
  '...KKKOOOOOqKKMlLK',
  '.KKmMMKqOOqKMMKlLK',
  'KmMMMDKKKKKKMMDKlK',
  'KMMDDKmMMMMDKDDKoK',
  'KoKKKmMMMMMMDKKKlK',
  'KoK.KLLgLLLLLK..lK',
  '.K..KLLLLLLLLK....',
];
const BRUTE_LEGS = [
  ['....KqOOKKOOqK....',
   '....KqOOKKOOqK....',
   '....KMMDKKMMDK....',
   '....KKKKKKKKKK....'],
  ['....KqOOKKOOqK....',
   '...KqOOK..KOOqK...',
   '...KMMDK..KMMDK...',
   '...KKKKK..KKKKK...'],
];

const ICON_GEM = [
  '.KKKKK.',
  'KcWcBnK',
  'KccBBnK',
  '.KcBnK.',
  '..KBK..',
  '...K...',
];
const ICON_COIN = [
  '.KKK.',
  'KygGK',
  'KgGGK',
  'KGGGK',
  '.KKK.',
];
const ICON_CHEST = [ // truhlica zlatiek: drevo so zlatým kovaním a zámkou, navrchu kôpka mincí
  '...KKK.KK..',
  '..KygKKygK.',
  '.KKgGKgGGKK',
  'KGLLLgLLLGK',
  'KGlllglllGK',
  'KKKKKKKKKKK',
  'KGlllglllGK',
  'KGllKgKllGK',
  'KGLLKGKLLGK',
  'KGdddddddGK',
  'KKKKKKKKKKK',
];

// Vojvodca (boss) = surovec s inou paletou: tmavočervená koža, zlaté rohy.
const PAL_WARLORD = {
  o: '#e07a50', O: '#a8482c', q: '#5a2216',
  e: '#f8d048', E: '#b88420',
  m: '#6a6a7a', M: '#44444f', w: '#a8a8b8', D: '#26262e', r: '#fff070',
};

function buildSprite(rows, palOverride) {
  const h = rows.length, w = rows[0].length;
  rows.forEach((r, i) => { if (r.length !== w) console.warn('Sprite: zlá šírka riadku', i, r); });
  const pal = Object.assign({}, PAL, palOverride || {});
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const cx = c.getContext('2d'), id = cx.createImageData(w, h), cache = {};
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = rows[y][x];
      if (ch === '.') continue;
      if (!pal[ch]) { console.warn('Sprite: neznáma farba', ch); continue; }
      const col = cache[ch] || (cache[ch] = hexRGB(pal[ch]));
      const i = (y * w + x) * 4;
      id.data[i] = col[0]; id.data[i + 1] = col[1]; id.data[i + 2] = col[2]; id.data[i + 3] = 255;
    }
  }
  cx.putImageData(id, 0, 0);
  // záblesk pri zásahu (f: obrys ostáva, vnútro biele) a silueta zamknutých vecí (sil) sa vyrobia až pri prvom použití –
  // väčšina snímok ich nikdy nepotrebuje a tisíce plátien navyše zahltili pamäť slabších tabletov
  return lazyVariants({ c, w, h, px: id }); // px = pixely kresby: zásah a päta sa z nich počítajú bez čítania z grafickej karty
}

// ---- Postavičky rás (výber rasy, Nákupy): spredu, obrys sa dopočíta automaticky ----
const RACE_ART = {
  humans: [ // rytier s modrým chocholom, štítom a mečom
    '.....cBn......',
    '....cBBn......',
    '...wmmmmM...w.',
    '...mmmmmD...w.',
    '...mKKKKD...w.',
    '...mmgmmD...w.',
    '....MMMD....m.',
    'wmm.cBBBnn..m.',
    'mgmcBBgBBnn.m.',
    'mggcBgggBnnGgG',
    'mgmcBBgBBnnKs.',
    'MmMcBBgBBnn.L.',
    '.M.KLLgLLLK.g.',
    '...cBBnBBn....',
    '...MMD.MMD....',
    '...MMD.MMD....',
    '...LLL.LLL....',
  ],
  orcs: [ // zelený surovec v rohatej prilbe, s klami
    '..e........e..',
    '..ee.MMMM.ee..',
    '...eMmmmmMe...',
    '...oooooooO...',
    '...oroooorO...',
    '...oooOOooO...',
    '...oeKKKKeO...',
    '....oooooO....',
    '.mmMLLLLLLmmM.',
    '.oOLLdLLdLLoO.',
    '.oOLLLdLLLLoO.',
    '.oOMMMgMMMMoO.',
    '.oo.LLLLLL.oo.',
    '....LLLdLL....',
    '....oO..oO....',
    '....oO..oO....',
    '...ddd..ddd...',
  ],
  undead: [ // kostlivec v hrdzavej prilbe a roztrhanom plášti, žiariace očnice
    '....DMMMMD....',
    '...DMmmmmMD...',
    '...eeeeeeeE...',
    '...eKoeKoeE...',
    '...eeeKeeeE...',
    '....eKeKeK....',
    '.....EeeE.....',
    '..RReKeKeKRR..',
    '.RrReeKeeKRrR.',
    '.RrRKeKeKeRrR.',
    '.Re.KeeeeK.eR.',
    '.R...KeeK...R.',
    '.R..eEKKEe..R.',
    '....eK..Ke....',
    '....e....e....',
    '....E....E....',
    '...eE....Ee...',
  ],
  elves: [ // lukostrelec v zelenej kapucni, špicaté uši
    '.....fffF.....',
    '....fffffF....',
    '...ffhhhhFF...',
    '.s.fhssssHF.s.',
    '.ssfsKssKsFss.',
    '...fhssssHF...',
    '.l.fHhsshHF...',
    'l.FfffgffffF..',
    'l.FfFffffFfF..',
    'l.sFffgfffFs..',
    'l..FffgfffF...',
    '.l.LLLgLLLL...',
    '...FffFffF....',
    '...FF..FF.....',
    '...FF..FF.....',
    '...LL..LL.....',
    '..LLL..LLL....',
  ],
  demons: [ // červený démon s rohmi, tesákmi, krídlami a chvostom
    '.M..........M.',
    '.MD........DM.',
    '..MD.rrrr.DM..',
    '...DrrrrrrD...',
    '...ryKrryKR...',
    '...rrrRRrrR...',
    '...rKWKKWKR...',
    '.P..RrrrrR..P.',
    'PP.DDrrrrDD.PP',
    'PPPrDDMMDDrPPP',
    '.PPrDMgMMDrPP.',
    '..PrDDDDDDrP..',
    '...KDDgDDDK.r.',
    '....rR..rR..rR',
    '....rR..rR..R.',
    '....rR..rR....',
    '...DDD..DDD...',
  ],
  swarm: [ // hmyzí bojovník s kosami, kusadlami a kyselinovými očami
    '.e..........e.',
    'eE..........Ee',
    'E....uuuU....E',
    'E...uuuuuU...E',
    'eE.uaUuuaUU.Ee',
    '.EeuUuuuuUUeE.',
    '..Ue.UUUU.eU..',
    '....eEUUEe....',
    '...uuUuuUuU...',
    '..uUuAuuAuUU..',
    '..UuuuUUuuuU..',
    '.e.UuAuuAuU.e.',
    'e..UUuUUuUU..e',
    '.e..UUuuUU..e.',
    '..e.e.UU.e.e..',
    '..e.e....e.e..',
    '.E..E....E..E.',
  ],
};
const RACE_PAL = {
  undead: { R: '#3a2e48', r: '#5a4a6a', o: '#7cff6a' },             // roztrhaný plášť, zelená žiara v očniciach
  elves:  { f: '#6cc048', F: '#2e7a30', h: '#f8e08a', H: '#c8a040' }, // lesná zelená, svetlé vlasy
  demons: { P: '#4a2448' },                                          // tmavé krídla
  swarm:  { u: '#a86a64', U: '#5a2e2c', a: '#9cff4a', A: '#4ca02a' }, // chitín, kyselina
};
// obkreslí postavičku tmavým obrysom (okraj o 1 bod väčší) a postaví z nej sprite
function buildOutlined(rows, pal) {
  const w = rows[0].length + 2, h = rows.length + 2;
  const g = [...Array(h)].map((_, y) => [...Array(w)].map((_, x) => (rows[y - 1] || '')[x - 1] || '.')).map(r => r.map(c => c === undefined ? '.' : c));
  const out = g.map(r => r.slice());
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (g[y][x] !== '.') continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy] && g[y + dy][x + dx] && g[y + dy][x + dx] !== '.')) out[y][x] = 'K';
  }
  return buildSprite(out.map(r => r.join('')), pal);
}

const SPR = {};
function initSprites() {
  SPR.archer = [buildSprite(DEF_ARCHER)];
  for (const k in RACE_ART) SPR['race_' + k] = [buildOutlined(RACE_ART[k], RACE_PAL[k])];
  // lukostrelec zo strelnice (pešia jednotka) – rovnaký vojak, druhá snímka s prekročenými nohami
  SPR.footArcher = [buildSprite(DEF_ARCHER), buildSprite(DEF_ARCHER.slice(0, 14).concat(['....KddK.KddK.', '....KKK...KKK.']))];
  lazySpr('footArcherG8', () => Object.assign(buildArt8(ARCHER_ART, PAL_GOLD_ARCHER, 4), { bow: true, bowF: ARCHER_BOW })); // zlaté brnenie (strelnica 5. úrovne)
  lazySpr('footArcher8', () => Object.assign(buildArt8(ARCHER_ART, null, 4), { bow: true, bowF: ARCHER_BOW })); // lukostrelec v 8 smeroch z PixelLabu (archer-art.js), atk: napnutie, výstrel; bow: ako nepriateľ napína luk
  SPR.knight = [buildSprite(DEF_KNIGHT)];
  SPR.mage = [buildSprite(DEF_MAGE)];
  SPR.soldier = SOLDIER_LEGS.map(l => buildSprite(SOLDIER_BODY.concat(l)));
  lazySpr('soldierG8', () => buildArt8(KNIGHT_ART, PAL_GOLD_ARMOR, 4)); // zlaté brnenie (kasárne 5. úrovne)
  lazySpr('soldier8', () => buildArt8(KNIGHT_ART, null, 4)); // rytier v 8 smeroch z PixelLabu (knight-art.js)
  SPR.king = KING_LEGS.map(l => buildSprite(KING_BODY.concat(l)));
  lazySpr('king8', buildKing8); // kráľ v 8 smeroch (chôdza, postoj, úder)
  lazySpr('paladin8', buildPaladin8); // paladin v 8 smeroch s bojovým kladivom
  lazySpr('sorc8', buildSorc8); // čarodejka v 8 smeroch s copom a ohnivou palicou
  lazySpr('chief8', buildChief8); // náčelník orkov (hrdina za orkov)
  Object.defineProperty(SPR, 'chief', { configurable: true, enumerable: true, get: () => [SPR.chief8[2].idle] });
  lazySpr('uarcher8', () => { const set = Object.assign(buildArt8(UARCHER_ART, null, 4), { bow: true, bowF: ARCHER_BOW }); for (const v of set) v.idle = v.walk[0]; return set; }); // kostlivec lukostrelec (nemŕtvi): útok = príprava, naťahovanie, plný nátah, výstrel (snímky skontrolované)
  Object.defineProperty(SPR, 'uarcher', { configurable: true, enumerable: true, get: () => [SPR.uarcher8[2].idle] });
  // čierny kopijník a prízračný rytier (nemŕtvi, čierne mauzóleum): útok = napriahnutie 2 snímky, bod / sek, dokončenie (snímky skontrolované)
  lazySpr('ulancer8', () => { const set = buildArt8(ULANCER_ART, null, 4); for (const v of set) v.idle = v.walk[0]; return set; });
  Object.defineProperty(SPR, 'ulancer', { configurable: true, enumerable: true, get: () => [SPR.ulancer8[2].idle] });
  if (typeof URIDER_ART !== 'undefined') { lazySpr('urider8', () => { return buildArt8(URIDER_ART, null, 5); }); Object.defineProperty(SPR, 'urider', { configurable: true, enumerable: true, get: () => [SPR.urider8[2].idle] }); } // kostený jazdec (stajne nemŕtvych) na koni s tyrkysovým plameňom, snímky pripravuje tools/urider_fix.py
  // elfovia z PixelLabu: Listový strážca (eguard-art.js), glejvár (eglaive-art.js), lukostrelec (earcher-art.js); státie = 1. snímka chôdze
  const elfUnit = (k, art, gold, more) => {
    if (!art) return;
    const make = pal => { const set = Object.assign(buildArt8(art, pal, 4), more); if (!(more && more.stride)) for (const v of set) v.idle = v.walk[0]; if (more && more.still) set[2].idle = set[2].walk[more.still]; return set; }; // jazda má vlastné státie; still = snímka státia smerom nadol
    lazySpr(k + '8', () => make(null));
    lazySpr(k + 'G8', () => make(Object.fromEntries(Object.entries(art.pal).filter(([, col]) => gold[col]).map(([ch, col]) => [ch, gold[col]]).concat(['e', 'm', 'w'].filter(ch => gold[ch]).map(ch => [ch, gold[ch]]))))); // zlatá výzbroj z budovy 5. úrovne
    Object.defineProperty(SPR, k, { configurable: true, enumerable: true, get: () => [SPR[k + '8'][2].idle] });
  };
  const STEEL_GOLD = { '#5a5e66': '#7a5418', '#9aa0a8': '#c8962c', '#c8ccd0': '#e8b838', '#d0d4d8': '#f8d048', '#e0e8ec': '#fff6c0' };
  elfUnit('eguard', typeof EGUARD_ART !== 'undefined' && EGUARD_ART, STEEL_GOLD);
  elfUnit('eglaive', typeof EGLAIVE_ART !== 'undefined' && EGLAIVE_ART, STEEL_GOLD);
  elfUnit('earcher', typeof EARCHER_ART !== 'undefined' && EARCHER_ART, { '#9a7a50': '#e8b838', '#6a4a2a': '#a87a24', '#9aa0a8': '#f8d048' }, { bow: true, bowF: ARCHER_BOW }); // zlatý luk, tulec a nátepníky
  elfUnit('estump', typeof ESTUMP_ART !== 'undefined' && ESTUMP_ART, {}); // drevík-opravár (tools/ehelpers_fix.py), útok = údery kladivom
  elfUnit('edruid', typeof EDRUID_ART !== 'undefined' && EDRUID_ART, {}); // druidka, útok = zdvihne palicu a skloní ju k zemi (sadenie kvetu)
  elfUnit('estag', typeof ESTAG_ART !== 'undefined' && ESTAG_ART, { '#1e4a26': '#a87a24', '#2e6a34': '#e8b838', '#4a8a3e': '#f8d048', e: '#f8d048' }, { stride: 5 }); // jazdec na jeleňovi (tools/estag_fix.py), útok = bod kopijou; zlatá deka a špičky parohov (strieborné vlasy majú farbu brnenia, preto sa oceľ nemení)
  // trpaslíci z PixelLabu (tools/nunits_fix.py): štítonoš, berserker, kušostrelec
  const DWARF_GOLD = { '#575b67': '#96691e', '#787d8a': '#c8962c', '#9da3af': '#e8b838', m: '#f8d048', w: '#fff6c0' };
  elfUnit('nshield', typeof NSHIELD_ART !== 'undefined' && NSHIELD_ART, DWARF_GOLD);
  elfUnit('nberserk', typeof NBERSERK_ART !== 'undefined' && NBERSERK_ART, { m: '#f8d048', w: '#fff6c0' }, { still: 1 }); // zlaté ostria a kožušina; v 1. snímke chôdze nadol má zdvihnutú nohu, stojí v druhej
  elfUnit('nxbow', typeof NXBOW_ART !== 'undefined' && NXBOW_ART, DWARF_GOLD, { bow: true, bowF: ARCHER_BOW }); // zlatá kuša a nárameníky
  elfUnit('nram', typeof NRAM_ART !== 'undefined' && NRAM_ART, { '#575b67': '#96691e', '#787d8a': '#c8962c', '#9da3af': '#e8b838' }, { stride: 5 }); // jazdec na baranovi (tools/nram_fix.py), brada ostáva biela
  elfUnit('ncook', typeof NCOOK_ART !== 'undefined' && NCOOK_ART, {}); // kuchár-liečiteľ (tools/nhelpers_fix.py), útok = napriahne naberačku, zdvihne ju, podá polievku, stojí
  elfUnit('nsmith', typeof NSMITH_ART !== 'undefined' && NSMITH_ART, {}); // kováč-opravár (tools/nhelpers_fix.py), útok = údery kladivom
  elfUnit('nheli', typeof NHELI_ART !== 'undefined' && NHELI_ART, { '#575b67': '#96691e', '#787d8a': '#c8962c', '#9da3af': '#e8b838' }); // vrtuľník (tools/nheli_fix.py): chôdza = 4 uhly vrtule s bombou, útok = tie isté bez bomby
  lazySpr('uphantom8', () => { const set = buildArt8(UPHANTOM_ART, null, 4); for (const v of set) v.idle = v.walk[0]; return set; });
  Object.defineProperty(SPR, 'uphantom', { configurable: true, enumerable: true, get: () => [SPR.uphantom8[2].idle] });
  lazySpr('ugrave8', () => { const set = buildArt8(UGRAVE_ART, null, 3); for (const v of set) v.idle = v.walk[0]; return set; }); // hrobár opravár (nemŕtvi, hrobárska dielňa): práca = zdvihnutie, vrchol, úder, odskok (snímky skontrolované)
  Object.defineProperty(SPR, 'ugrave', { configurable: true, enumerable: true, get: () => [SPR.ugrave8[2].idle] });
  lazySpr('unec8', () => { const set = buildArt8(UNEC_ART, null, 4); for (const v of set) v.idle = v.walk[0]; return set; }); // nekromant (krypta nemŕtvych): zaklínanie = ruka, palica hore, úder so zábleskom, doznenie (snímky skontrolované)
  Object.defineProperty(SPR, 'unec', { configurable: true, enumerable: true, get: () => [SPR.unec8[2].idle] });
  lazySpr('uking8', buildUndeadKing8); // hrobový kráľ (hrdina za nemŕtvych)
  if (typeof DJACKAL_ART !== 'undefined') { lazySpr('djackal8', buildDesertJackal8); Object.defineProperty(SPR, 'djackal', { configurable: true, enumerable: true, get: () => [SPR.djackal8[2].idle] }); } // šakalí mág (hrdina za púštnych)
  if (typeof DGOLEM_ART !== 'undefined') { lazySpr('dgolem8', buildDesertGolem8); Object.defineProperty(SPR, 'dgolem', { configurable: true, enumerable: true, get: () => [SPR.dgolem8[2].idle] }); } // púštny golem (hrdina za púštnych)
  if (typeof EKING_ART !== 'undefined') { lazySpr('eking8', buildElfKing8); Object.defineProperty(SPR, 'eking', { configurable: true, enumerable: true, get: () => [SPR.eking8[2].idle] }); } // elfský kráľ (hrdina za elfov)
  if (typeof ETREE_ART !== 'undefined') { lazySpr('etree8', buildElfTree8); Object.defineProperty(SPR, 'etree', { configurable: true, enumerable: true, get: () => [SPR.etree8[2].idle] }); } // strážca hája (hrdina za elfov)
  if (typeof EHUNT_ART !== 'undefined') { lazySpr('ehunt8', buildElfHunter8); Object.defineProperty(SPR, 'ehunt', { configurable: true, enumerable: true, get: () => [SPR.ehunt8[2].idle] }); } // lesná lovkyňa (hrdinka za elfov)
  if (typeof NKING_ART !== 'undefined') { lazySpr('nking8', buildDwarfKing8); Object.defineProperty(SPR, 'nking', { configurable: true, enumerable: true, get: () => [SPR.nking8[2].idle] }); } // trpasličí kráľ (hrdina za trpaslíkov)
  if (typeof NSTEAM_ART !== 'undefined') { lazySpr('nsteam8', buildDwarfSteam8); Object.defineProperty(SPR, 'nsteam', { configurable: true, enumerable: true, get: () => [SPR.nsteam8[2].idle] }); } // parný strážca (hrdina za trpaslíkov)
  if (typeof NRUNE_ART !== 'undefined') { lazySpr('nrune8', buildDwarfRune8); Object.defineProperty(SPR, 'nrune', { configurable: true, enumerable: true, get: () => [SPR.nrune8[2].idle] }); } // runová majsterka (hrdinka za trpaslíkov)
  if (typeof DKING_ART !== 'undefined') { lazySpr('dking8', buildDesertKing8); Object.defineProperty(SPR, 'dking', { configurable: true, enumerable: true, get: () => [SPR.dking8[2].idle] }); } // vodca karavány (hrdina za púštnych)
  Object.defineProperty(SPR, 'uking', { configurable: true, enumerable: true, get: () => [SPR.uking8[2].idle] });
  if (typeof UDK_ART !== 'undefined') { lazySpr('udk8', buildDeathKnight8); Object.defineProperty(SPR, 'udk', { configurable: true, enumerable: true, get: () => [SPR.udk8[2].idle] }); } // rytierka smrti (hrdinka za nemŕtvych)
  if (typeof UWRAITH_ART !== 'undefined') { lazySpr('uwraith8', buildWraith8); Object.defineProperty(SPR, 'uwraith', { configurable: true, enumerable: true, get: () => [SPR.uwraith8[2].idle] }); } // pán duchov (hrdina za nemŕtvych)
  lazySpr('oshaman8', buildOrcShaman8); // šaman orkov (hrdina za orkov)
  Object.defineProperty(SPR, 'oshaman', { configurable: true, enumerable: true, get: () => [SPR.oshaman8[2].idle] });
  SPR.paladin = PALADIN_LEGS.map(l => buildSprite(PALADIN_BODY.concat(l), PAL_PALADIN));
  SPR.sorc = SORC_LEGS.map(l => buildSprite(SORC_BODY.concat(l), PAL_SORC));
  SPR.spear = SOLDIER_LEGS.map(l => buildSprite(SPEAR_BODY.concat(l))); // ľudia vždy v modrom
  lazySpr('spearG8', () => buildArt8(SPEAR_ART, PAL_GOLD_ARMOR, 4)); // zlaté brnenie (kasárne 5. úrovne)
  lazySpr('spear8', () => buildArt8(SPEAR_ART, null, 4)); // kopijník v 8 smeroch z PixelLabu, jemná kresba (spear-art.js); stará kresba: buildSpear8
  SPR.shield = SOLDIER_LEGS.map(l => buildSprite(SOLDIER_BODY.concat(l), { c: '#d0d4dc', B: '#80869a', n: '#44485a' }));
  SPR.rider = RIDER_FRAMES.map(f => buildSprite(f));
  lazySpr('riderG8', () => buildArt8(RIDER_ART, PAL_GOLD_ARMOR, 5)); // zlaté brnenie (stajne 5. úrovne)
  lazySpr('rider8', () => buildArt8(RIDER_ART, null, 5)); // jazdec na koni v 8 smeroch z PixelLabu, jemná kresba (rider-art.js)
  if (typeof BAT_ART !== 'undefined') lazySpr('bat8', () => buildArt8(BAT_ART, null, 4)); // netopier v jemnej kresbe (bat-art.js, tools/bat_art.py): 8 smerov, run = 6 snímok mávania
  if (typeof UGHOST_ART !== 'undefined') lazySpr('ughost8', () => buildArt8(UGHOST_ART, null, 4)); // duch nemŕtvych z PixelLabu (namiesto sokola): let 4 snímky, útok = napriahnutie, výpad so zábleskom, zahrabnutie, návrat
  lazySpr('falcon8', () => buildArt8(FALCON_ART, null, 4)); // sokol v jemnej kresbe (falcon-art.js z tools/falcon_art.py): 8 smerov, run = 6 snímok mávania, atk = strmhlav, pazúry, návrat
  lazySpr('craft8', () => buildArt8(CARPENTER_ART, null, 4)); // remeselník z dielne z PixelLabu, jemná kresba (carpenter-art.js); atk = 4 snímky úderu kladivom
  lazySpr('monk8', () => buildArt8(Object.assign({}, HEALER_ART, { rot: HEALER_ART.run.map(r => r[0]) }), null, 4)); // liečiteľ (mág z kostola) z PixelLabu, jemná kresba (healer-art.js); státie = prvá snímka chôdze (v rotáciách mal biely plášť), atk = 4 snímky kúzla len hore a dole
  lazySpr('hknight8', buildHKnight8); // ťažký rytier (nepriateľ za orkov)
  lazySpr('captain8', buildCaptain8); // kapitán jazdy (boss za orkov)
  SPR.monk = MONK_LEGS.map(l => buildSprite(MONK_BODY.concat(l)));
  SPR.monkCast = [buildSprite(MONK_CAST), buildSprite(MONK_CAST)];
  SPR.craft = CRAFT_LEGS.map(l => buildSprite(CRAFT_BODY.concat(l)));
  SPR.garcher = GOBLIN_LEGS.map(l => buildSprite(GARCHER_BODY.concat(l)));
  SPR.bat = BAT_FRAMES.map(f => buildSprite(f, { P: '#4a3460', p: '#7a5aa0' }));
  SPR.ram = RAM_FRAMES.map(f => buildSprite(f));
  SPR.shaman = SHAMAN_LEGS.map(l => buildSprite(SHAMAN_BODY.concat(l)));
  SPR.sapper = GOBLIN_LEGS.map(l => buildSprite(SAPPER_BODY.concat(l.map(r => r + '...'))));
  SPR.goblin = GOBLIN_LEGS.map(l => buildSprite(GOBLIN_BODY.concat(l)));
  SPR.orc = ORC_LEGS.map(l => buildSprite(ORC_BODY.concat(l)));
  SPR.brute = BRUTE_LEGS.map(l => buildSprite(BRUTE_BODY.concat(l)));
  SPR.warlord = BRUTE_LEGS.map(l => buildSprite(BRUTE_BODY.concat(l), PAL_WARLORD));
  SPR.gem = [buildSprite(ICON_GEM)];
  SPR.coin = [buildSprite(ICON_COIN)];
  SPR.chest = [buildSprite(ICON_CHEST)];
}

// Zásah nepriateľa: namiesto bielej siluety jemný červený nádych (obrys a kresba ostanú), verzia sa vyrobí raz a zapamätá
function hitSpr(spr) {
  if (spr.hit) return spr.hit;
  const c = document.createElement('canvas'); c.width = spr.c.width; c.height = spr.c.height;
  const x = c.getContext('2d');
  const id = spr.px ? new ImageData(new Uint8ClampedArray(spr.px.data), c.width, c.height) : (x.drawImage(spr.c, 0, 0), x.getImageData(0, 0, c.width, c.height)), d = id.data, K = hexRGB(PAL.K); // pixely kresby bez čítania z grafickej karty, ak ich sprite má
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3] || (d[i] === K[0] && d[i + 1] === K[1] && d[i + 2] === K[2])) continue;
    d[i] = d[i] * 0.72 + 255 * 0.28; d[i + 1] = d[i + 1] * 0.8 + 50 * 0.2; d[i + 2] = d[i + 2] * 0.8 + 40 * 0.2; // jemný nádych
  }
  x.putImageData(id, 0, 0);
  spr.hit = c;
  return c;
}

// Zväčšená ikona (nearest neighbor) ako dataURL pre HTML rozhranie.
// výsledok sa zapamätá na sprite (toDataURL je pomalé a ikony sa v menu kreslia opakovane)
function spriteURL(spr, scale, silhouette) {
  const key = scale + (silhouette ? 's' : '');
  if (spr._url && spr._url[key]) return spr._url[key];
  return ((spr._url = spr._url || {})[key] = spriteURLRaw(spr, scale, silhouette));
}
function spriteURLRaw(spr, scale, silhouette) {
  const c = document.createElement('canvas');
  c.width = spr.w * scale; c.height = spr.h * scale;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(silhouette ? spr.sil : spr.c, 0, 0, c.width, c.height);
  return c.toDataURL();
}

// ---- Pixelové písmo 3x5 pre čísla v scéne ----
const FONT3 = {
  '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'], '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'], '9': ['111', '101', '111', '001', '111'],
  '+': ['000', '010', '111', '010', '000'], '-': ['000', '000', '111', '000', '000'],
  '/': ['001', '001', '010', '100', '100'],
};
function pxText(ctx, str, x, y, col) {
  const pts = [];
  for (let k = 0; k < str.length; k++) {
    const gl = FONT3[str[k]];
    if (!gl) continue;
    for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) if (gl[r][q] === '1') pts.push([x + k * 4 + q, y + r]);
  }
  ctx.fillStyle = PAL.K;
  for (const p of pts) ctx.fillRect(p[0] - 1, p[1] - 1, 3, 3);
  ctx.fillStyle = col;
  for (const p of pts) ctx.fillRect(p[0], p[1], 1, 1);
}

// ---- Kráľ v 8 smeroch: 5 kreslených pohľadov (zvyšné 3 zrkadlovo), chôdza zo 4 snímok, postoj a úder s veľkým mečom ----
// smery: 0 vpravo, 1 vpravo dole, 2 dole (spredu), 3 vľavo dole, 4 vľavo, 5 vľavo hore, 6 hore (zozadu), 7 vpravo hore
const K8_BODY = {
  N: [ // zozadu – koruna, vlasy, hermelín, dlhý červený plášť
    '....K.KK.K....',
    '...KgKggKgK...',
    '...KggGgGGK...',
    '...KlLLLLdK...',
    '...KlLLLLdK...',
    '..KeWeeeeeEK..',
    '.KrreeeeeeRRK.',
    '.KrrrrrrrRRRK.',
    '.KrrrrrrRRRRK.',
    'KrrrrrrRRRRRRK',
    'KrrrrrrRRRRRRK',
    'KrrrrrRRRRRRRK',
    'KrrrrRRRRRRRRK',
    '.KKKKKKKKKKKK.',
  ],
  NE: [ // šikmo zozadu – vpravo vykúka líce
    '....K.KK.K....',
    '...KgKggKgK...',
    '...KggGgGGK...',
    '...KlLLLLsK...',
    '...KlLLLssK...',
    '..KeWeeeeeEK..',
    '.KrreeeeeeRnK.',
    '.KrrrrrrrRRnK.',
    '.KrrrrrrRRRgK.',
    'KrrrrrrRRRRRnK',
    'KrrrrrrRRRRRnK',
    'KrrrrrRRRRRRnK',
    'KrrrrRRRRRRRRK',
    '.KKKKKKKKKKKK.',
  ],
  E: [ // z boku – plášť vzadu, vpredu modrá tunika so zlatým opaskom
    '.....K.KK.....',
    '....KgKggK....',
    '....KggGgGK...',
    '....KLlsssK...',
    '....KLlsKsK...',
    '....KLllssSK..',
    '....KlllllK...',
    '...KreeeeEK...',
    '..KrrrBBBnK...',
    '.KrrrrBBBnK...',
    '.KrrrrgggGK...',
    'KrrrrrBBBnK...',
    'KrrrrrBBBnK...',
    '.KKKKKKKKKK...',
  ],
  SE: [ // šikmo spredu – tvár natočená doprava, brada, hermelín, tunika
    '.....K.KK.K...',
    '....KgKggKgK..',
    '....KggGgGGK..',
    '....KLssssSK..',
    '....KLsKssKK..',
    '....KlssssSK..',
    '....KllllllK..',
    '..KreWllleEK..',
    '.KrrKeBBBBnK..',
    '.KrrKcBBBBnK..',
    'KrrrKgggGggK..',
    'KrrrKcBBBBnK..',
    'KrrrKcBBBBnK..',
    '.KKKKKKKKKKK..',
  ],
  S: [ // spredu – tvár s bradou, hermelínový golier, plášť po stranách
    '....K.KK.K....',
    '...KgKggKgK...',
    '...KggGgGGK...',
    '...KsssssSK...',
    '...KsKssKSK...',
    '...KlsssSlK...',
    '...KllllllK...',
    '..KeWlllleEK..',
    '.KrKeBBBBeKRK.',
    '.KrKcBBBBnKRK.',
    'KrrKgggGggKRRK',
    'KrrKcBBBBnKRRK',
    'KrrKcBBBBnKRRK',
    '.KKKKKKKKKKKK.',
  ],
};
// nohy: 4 snímky chôdze (krok, prekročenie, druhý krok, prekročenie) + postoj
const K8_LEGS = {
  front: {
    idle: ['...KMDK.KMDK..', '...KMDK.KMDK..', '...KKK..KKK...'],
    walk: [
      ['...KMDK.KMDK..', '...KKK..KMDK..', '........KKK...'],
      ['....KMDKKMDK..', '....KMDKKMDK..', '....KKK.KKK...'],
      ['...KMDK.KMDK..', '...KMDK..KKK..', '...KKK........'],
      ['....KMDKKMDK..', '....KMDKKMDK..', '....KKK.KKK...'],
    ],
  },
  side: {
    idle: ['.....KMDK.....', '.....KMDK.....', '.....KKKKK....'],
    walk: [
      ['....KMDKMDK...', '...KMDK..KMDK.', '...KKK...KKKK.'],
      ['.....KMDK.....', '.....KMDK.....', '.....KKKKK....'],
      ['....KMDKMDK...', '...KMDK.KMDK..', '..KKKK..KKKK..'],
      ['.....KMDK.....', '.....KMDK.....', '.....KKKKK....'],
    ],
  },
};
// ruka so zbraňou (súradnice v plátne 38×28) a uhol meča v postoji; smer, kam sa pozerá (na úder)
const K8_HAND = {
  // atk = uhly meča pri údere: napriahnutie, švih, dokončenie (spredu meč švihá bokom, nie cez telo)
  N:  { x: 25, y: 15, idle: -1.15, atk: [-0.2, -1.5, -2.25], legs: 'front' },
  NE: { x: 25, y: 15, idle: -1.0,  atk: [-1.95, -0.75, 0.05], legs: 'front' },
  E:  { x: 22, y: 16, idle: -0.85, atk: [-1.95, -0.3, 0.6],   legs: 'side' },
  SE: { x: 13, y: 16, idle: -2.2,  atk: [-2.55, 3.1, 2.4],    legs: 'front' },
  S:  { x: 12, y: 16, idle: -2.05, atk: [-2.45, 3.0, 2.3],    legs: 'front' },
};
// telo 14×17 (s nohami) v plátne s miestom na zbraň: kladivo pri údere siaha až 7 px do strán a 4 px pod chodidlá
const K8_W = 38, K8_H = 28, K8_BX = 12, K8_BY = 7, K8_PB = 4; // K8_PB = prázdne riadky pod chodidlami
const KNEEL_DY = 3; // kľačiaci kráľ: o toľko riadkov pod kolenami trčí čepeľ (pred ním v zemi)

// paladin v 8 smeroch: strieborná prilba so zlatým hrebeňom a priezorom, biely plášť a halena so zlatým krížom, bojové kladivo
const PAL8_BODY = {
  N: [ // zozadu – hrebeň, prilba, biely plášť so zlatým krížom
    '.....KggK.....',
    '....KgggGK....',
    '...KwmmmmMK...',
    '...KmmmmMDK...',
    '...KmMMMMDK...',
    '..KwmMDDDMDK..',
    '.KmmeeeeeeMDK.',
    '.KeeeeggeeEEK.',
    '.KeeeeggeeEEK.',
    'KeeegggggggEEK',
    'KeeeeeggeeEEEK',
    'KeeeeeggeeEEEK',
    'KeeeeeeeeEEEEK',
    '.KKKKKKKKKKKK.',
  ],
  NE: [ // šikmo zozadu – vpravo vidno štrbinu priezoru a plechové rameno
    '.....KggK.....',
    '....KgggGK....',
    '...KwmmmmMK...',
    '...KmmmmMMDK..',
    '...KmMMMMKDK..',
    '..KwmMDDDMDK..',
    '.KmmeeeeeeMMK.',
    '.KeeeeggeeEMK.',
    '.KeeeeggeeEDK.',
    'KeeegggggggMDK',
    'KeeeeeggeeEEDK',
    'KeeeeeggeeEEEK',
    'KeeeeeeeeEEEEK',
    '.KKKKKKKKKKKK.',
  ],
  E: [ // z boku – plášť vzadu, vpredu plech a halena so zlatým krížom, kožený opasok
    '......KggK....',
    '.....KgggGK...',
    '....KwmmmmMK..',
    '....KmmmmmmMK.',
    '....KmMKKKKKK.',
    '....KmMMMmmDK.',
    '....KDMMMMDK..',
    '...KeKwmmmDK..',
    '..KeeKmggmDK..',
    '.KeeeKgggggK..',
    '.KeeeKmggMDK..',
    'KeeeeKLLgLLK..',
    'KeeeeKmggMDK..',
    '.KKKKKKKKKK...',
  ],
  SE: [ // šikmo spredu – priezor so štrbinou a krížom prieduchov
    '.....KggK.....',
    '....KgggGK....',
    '...KwmmmmMK...',
    '...KmmmmmMDK..',
    '...KmKKKKKDK..',
    '...KmmmgmMDK..',
    '...KDmmgmMDK..',
    '..KemMMMMMEK..',
    '.KeKwmggmMDK..',
    '.KeKmggggggK..',
    'KeeKwmggmMDK..',
    'KeeKLLLgLLLK..',
    'KeeKwmggmMDK..',
    '.KKKKKKKKKKK..',
  ],
  S: [ // spredu – priezor, náprsník so zlatým krížom, plášť po stranách
    '.....KggK.....',
    '....KgggGK....',
    '...KwmmmmMK...',
    '...KmmmmmMK...',
    '...KmKKKKDK...',
    '...KmmmgmMK...',
    '...KDmmgmDK...',
    '..KemMMMMDEK..',
    '.KeKwmggmDKEK.',
    '.KeKggggggKEK.',
    'KeeKwmggmDKEEK',
    'KeeKLLLgLLKEEK',
    'KeeKwmggmDKEEK',
    '.KKKKKKKKKKKK.',
  ],
};
// porazený hrdina kľačí spredu so sklonenou hlavou (12 riadkov, posledný je obrys)
const K8_KNEEL = [
  '....K.KK.K....',
  '...KgKggKgK...',
  '...KggGgGGK...',
  '...KsssssSK...',
  '...KllllllK...',
  '..KeWlllleEK..',
  '.KrKeBBBBeKRK.',
  '.KrKcBBBBnKRK.',
  'KrrKgggGggKRRK',
  'KrrKcBBBBnKRRK',
  'KrrKMMDDMMKRRK', // stehná kľačiaceho
  '.KKKKKKKKKKKK.',
];
const PAL8_KNEEL = [ // prilba sklonená – priezor nie je vidno, len temeno s hrebeňom
  '.....KggK.....',
  '....KgggGK....',
  '...KwmmmmMK...',
  '...KmmmmmMK...',
  '...KmMMMMDK...',
  '..KemDDDDDEK..',
  '.KeKwmggmDKEK.',
  '.KeKggggggKEK.',
  'KeeKwmggmDKEEK',
  'KeeKLLLgLLKEEK',
  'KeeKMMDDMMKEEK',
  '.KKKKKKKKKKKK.',
];

// čarodejka v 8 smeroch: odkrytá hlava so zlatou čelenkou, ryšavé vlasy zapletené do copu (zozadu stredom chrbta,
// spredu a zboku cez plece), karmínový plášť, fialové šaty so zlatým opaskom, palica s ohnivou guľou
const SORC8_BODY = {
  N: [ // zozadu – cop až po pás, zviazaný zlatou stužkou
    '....KKKKKK....',
    '...KhhhhhHK...',
    '...KgggggGK...',
    '...KhhHhhHK...',
    '...KhhhhHHK...',
    '..KrKhHhHKRK..',
    '.KrrrKhHKRRRK.',
    '.KrrrKHhKRRRK.',
    'KrrrrKhHKRRRRK',
    'KrgggKHhKgggRK',
    'KrrrrKhHKRRRRK',
    'KrrrrKgGKRRRRK',
    'KrrrKhhHHKRRRK',
    '.KKKKKKKKKKKK.',
  ],
  NE: [ // šikmo zozadu – vpravo líce, cop trochu vľavo od stredu
    '....KKKKKK....',
    '...KhhhhhHK...',
    '...KgggggGgK..',
    '...KhhHhhHsK..',
    '...KhhhhHHsK..',
    '..KrKhHhKRRRK.',
    '.KrrKhHKRRRRK.',
    '.KrrKHhKRRRRK.',
    'KrrrKhHKRRRRRK',
    'KrggKHhKgggGRK',
    'KrrrKhHKRRRRRK',
    'KrrrKgGKRRRRRK',
    'KrrKhhHHKRRRRK',
    '.KKKKKKKKKKKK.',
  ],
  E: [ // z boku – tvár vpravo, čelenka s drahokamom, cop visí za chrbtom
    '.....KKKKK....',
    '....KhhhhHK...',
    '....KgggggyK..',
    '...KhhhhsssK..',
    '...KhhHhsKsK..',
    '..KhKHhhsssK..',
    '..KHKKhsssK...',
    '..KhKrrrrRK...',
    '..KHKrrrrRK...',
    '..KhKgggGGK...',
    '..KgKrrrrRK...',
    '.KhhKrrrrRRK..',
    '.KKKrrrrrRRK..',
    '...KKKKKKKKK..',
  ],
  SE: [ // šikmo spredu – cop cez ľavé plece dopredu
    '....KKKKKK....',
    '...KhhhhhHK...',
    '...KgggyGGK...',
    '...KhsssssK...',
    '...KhsKsKsK...',
    '...KhsssSsK...',
    '...KhhssshHK..',
    '..KrKppppHhK..',
    '.KrrKvpppKhHK.',
    '.KrrKgggGKHhK.',
    'KrrrKvpppKgGK.',
    'KrrrKvppPKhHHK',
    'KrrrKvppPPPPK.',
    '.KKKKKKKKKKKK.',
  ],
  S: [ // spredu – tvár, čelenka s drahokamom, cop cez plece na hrudi
    '....KKKKKK....',
    '...KhhhhhHK...',
    '...KgggyggK...',
    '...KhssssHK...',
    '...KhKssKHK...',
    '...KhssssHK...',
    '...KhhsSHhHK..',
    '..KrKppppKhK..',
    '.KrrKvpppKHhK.',
    'KrrKggggGKhHK.',
    'KrrKvpppPKgGK.',
    'KrrKvpppPKhHHK',
    'KrrKvppPPPPRRK',
    '.KKKKKKKKKKKK.',
  ],
};
const SORC8_KNEEL = [ // hlava sklonená – vidno temeno s čelenkou, cop padá dopredu cez plece
  '....KKKKKK....',
  '...KhhhhhHK...',
  '...KgggyggK...',
  '...KhhhhhHK...',
  '...KhhhhHHK...',
  '..KrKhhHHKhK..',
  '.KrrKppppKhHK.',
  'KrrKggggGKHhK.',
  'KrrKvpppPKgGK.',
  'KrrKvpppPKhHHK',
  'KrrKvvppPPKRRK',
  '.KKKKKKKKKKKK.',
];
// palica sa drží zvislo pri boku; pri kúzle sa napriahne a vystrčí dopredu (uhly pre palicu namiesto meča)
const SORC8_HAND = {
  N:  { idle: -1.45, atk: [-1.75, -1.4, -1.35] },
  NE: { idle: -1.35, atk: [-1.75, -1.0, -0.9] },
  E:  { idle: -1.3,  atk: [-1.8, -0.8, -0.7] },
  SE: { idle: -1.75, atk: [-1.45, -2.15, -2.3] },
  S:  { idle: -1.7,  atk: [-1.45, -1.9, -2.0] },
};
const buildSorc8 = () => typeof SORC_ART !== 'undefined' ? buildSorcArt8() : buildHero8({ body: SORC8_BODY, kneel: SORC8_KNEEL, weapon: 'staff', hand: SORC8_HAND,
  pal: Object.assign({}, PAL_SORC, { M: '#6e4422', D: '#3e2614' }) }); // M, D = čižmy pod šatami
const buildKing8 = () => typeof KING_ART !== 'undefined' ? buildKingArt8() : buildHero8({ body: K8_BODY, kneel: K8_KNEEL, weapon: 'sword' });
// kráľ z PixelLabu (king-art.js), jemná kresba: atk = napriahnutie, švih meča, dokončenie švihu, návrat; počas úderu (swing 0,3 s)
// sa za sebou prehrajú snímky 1–3 (seq), bez kľačiaceho pohľadu (padne ako ostatní)
function buildKingArt8() {
  const set = buildArt8(KING_ART, null, 3);
  set.seq = [1, 2, 3]; set.seqT = 0.3;
  set.forEach(v => { v.slash = v.atk[2]; v.tip = { x: 0, y: -8 }; });
  return set;
}
const buildPaladin8 = () => typeof PALADIN_ART !== 'undefined' ? buildPaladinArt8() : buildHero8({ body: PAL8_BODY, kneel: PAL8_KNEEL, weapon: 'hammer', pal: PAL_PALADIN });
// paladin z PixelLabu (paladin-art.js), jemná kresba: atk = napriahnutie (kladivo hore), úder, dokončenie; slash = snímka úderu;
// tip = hlava kladiva v momente dopadu voči chodidlám (body hry) – tam vznikne zlatá tlaková vlna; bez kľačiaceho pohľadu (padne ako ostatní)
// čarodejka z PixelLabu (sorc-art.js), jemná kresba: atk = zdvihnutie palice, švih ohňa, výstrel, dokončenie; slash = snímka výstrelu;
// tip = stred ohnivej gule na palici (svetlé teplé pixely) voči chodidlám – odtiaľ vyletí ohnivá strela
function buildSorcArt8() {
  const set = buildArt8(SORC_ART, null, 3); // krok 3 body na snímku
  set.cast = true; // atk = zdvihnutie palice, (švih ohňa – nepoužíva sa), výstrel, dokončenie
  set.seq = [2, 3]; set.seqT = 0.26; // počas kúzla: výstrel, dokončenie
  set.forEach((v, d) => {
    v.slash = v.atk[2];
    const fr = v.slash, W = fr.c.width, H = fr.c.height, k = W / fr.w, px = fr.px.data, fx = W / 2, fy = H - U8_PB * k;
    let sx = 0, sy = 0, n = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (px[i + 3] && px[i] > 220 && px[i + 1] > 150 && px[i + 2] < 140) { sx += x; sy += y; n++; } }
    if (!n) { const a = d * Math.PI / 4; sx = fx + Math.cos(a) * 12 * k; sy = fy - 14 * k; n = 1; } // poistka: pred ňou vo výške ramien
    v.tip = { x: (sx / n - fx) / k, y: (sy / n - fy) / k };
  });
  return set;
}
// lukostrelec z PixelLabu (archer-art.js, 4 snímky útoku): zdvihne luk, napína, mieri, vystrelí
const ARCHER_BOW = { prep: [0, 1], aim: 2, shot: 3 };
function buildPaladinArt8() {
  const set = buildArt8(PALADIN_ART, null, 2.6); // krátke kroky v kresbe – snímka každých 2,6 bodu, inak sa nohy kĺžu
  set.wind = [0, 1]; set.seq = [2, 3]; set.seqT = 0.3; // 4 snímky: napriahnutie (kladivo dvíha, nad hlavou), počas úderu dopad a dokončenie
  set.forEach((v, d) => {
    v.slash = v.atk[2];
    const fr = v.slash, W = fr.c.width, H = fr.c.height, k = W / fr.w, px = fr.px.data, a = d * Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a);
    const fx = W / 2, fy = H - U8_PB * k; // chodidlá v pixeloch plátna
    let best = -1e9, bx = fx, by = fy;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3]) {
      const p = (x - fx) * ca + (y - fy) * sa;
      if (p > best) { best = p; bx = x; by = y; }
    }
    v.tip = { x: (bx - fx) / k, y: sa > 0.5 ? 3 : sa < -0.5 ? -5 : 1 }; // kladivo dopadne na zem pred ním
  });
  return set;
}

// hrdina v 8 smeroch: 5 kreslených pohľadov + 3 zrkadlové, zbraň (meč / kladivo) sa dokresľuje pod uhlom
function buildHero8(spec) {
  const K = hexRGB(PAL.K);
  const col = ch => hexRGB((spec.pal && spec.pal[ch]) || PAL[ch]);
  // sekera (náčelník orkov) sa správa ako kladivo (po údere ostane vpredu, v kľaku stojí na zemi), len má čepeľ na jednu stranu
  const axe = spec.weapon === 'axe', hammer = spec.weapon === 'hammer' || axe, staff = spec.weapon === 'staff';
  const hand = view => Object.assign({}, K8_HAND[view], spec.hand && spec.hand[view]);
  const ORB_T = 9.6; // stred ohnivej gule na palici (vzdialenosť od ruky)
  const HEAD_T = 7.6; // stred hlavy kladiva (vzdialenosť od ruky)
  // ohnivá guľa: žltý stred s bielym leskom, oranžový okraj; ako zoznam pixelov okolo stredu
  const orb = (cx, cy, out, dim) => {
    for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) {
      const d = Math.hypot(ox, oy);
      if (d > 1.6) continue;
      out.push([Math.round(cx) + ox, Math.round(cy) + oy, dim ? (d < 0.5 ? col('G') : col('f')) : ox === -1 && oy === -1 ? col('W') : d < 1.1 ? col('y') : col('f')]);
    }
  };
  // jedna snímka: telo + nohy + meč pod daným uhlom; vráti pixely
  function frame(view, legRows, ang, lunge) {
    const px = new Array(K8_W * K8_H).fill(null);
    const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < K8_W && y < K8_H && c) px[y * K8_W + x] = c; };
    const body = spec.body[view].concat(legRows), oy = K8_BY + (lunge ? 1 : 0);
    // zástavy na chrbte (náčelník orkov): od pása vychádzajú dve žrde do V nahor, z vrcholu každej visí zvislo dole
    // úzka oranžová zástava (na vonkajšiu stranu); zozadu sú pred telom (s obrysom aj cez telo), spredu a zboku vytŕčajú spoza neho
    const fl = spec.flag && spec.flag[view];
    const ORA = ['#a84808', '#e87818', '#f8b048'].map(hexRGB);
    const drawFlag = over => {
      const pts = [], cx = K8_BX + fl.x, wy = oy + fl.y1, ty = oy + fl.y0, n = wy - ty;
      const set = (x, y, c) => { const k = pts.findIndex(q => q[0] === x && q[1] === y); if (k >= 0) pts.splice(k, 1); pts.push([x, y, c]); };
      for (const sg of [-1, 1]) {
        const bx = cx + sg * fl.spread;                                   // vrchol žrde
        for (let k = 0; k <= n; k++) set(Math.round(cx + (bx - cx) * k / n), wy - k, col(k === n ? 'e' : k % 4 === 0 ? 'L' : 'l'));
        for (let r = 1; r <= 7; r++) for (let i = 1; i <= 2; i++) {      // úzka zástava visí zvislo dole s cípom na konci
          if (r === 7 && i === 2) continue;
          set(bx + sg * i, ty + r, i === 2 || r === 7 ? ORA[0] : r === 1 ? ORA[2] : ORA[1]);
        }
      }
      const m = new Set(pts.map(([x, y]) => x + ',' + y));
      for (const [x, y] of pts) for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!m.has((x + ax) + ',' + (y + ay)) && (over || !px[(y + ay) * K8_W + x + ax])) put(x + ax, y + ay, K);
      for (const [x, y, c] of pts) put(x, y, c);
    };
    if (fl && !fl.front) drawFlag(false);
    body.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] !== '.') put(K8_BX + c, oy + r, col(row[c])); });
    if (fl && fl.front) drawFlag(true);
    // meč: rukoväť a hlavica za rukou, zlatá záštita, dlhá čepeľ s lesklou hranou (bez meča = snímka švihu, meč nahradí efekt)
    const h = hand(view), hx = h.x, hy = h.y + (lunge ? 1 : 0);
    if (ang == null) { put(hx, hy, col('s')); return px; }
    const dx = Math.cos(ang), dy = Math.sin(ang);
    const sw = [];
    const sp = (x, y, c) => sw.push([Math.round(x), Math.round(y), c]);
    const add = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (!sw.some(q => q[0] === x && q[1] === y)) sw.push([x, y, c]); };
    if (staff) { // palica: drevená tyč (kus aj pod rukou), hore zlatá objímka a ohnivá guľa
      for (let t = -4; t <= 8; t += 0.25) add(hx + dx * t, hy + dy * t, t > 7.5 ? col('G') : t < -3.5 ? col('L') : col('l'));
      const o = []; orb(hx + dx * ORB_T, hy + dy * ORB_T, o);
      for (const [x, y, c] of o) { const i = sw.findIndex(q => q[0] === x && q[1] === y); if (i >= 0) sw[i][2] = c; else sw.push([x, y, c]); }
    } else if (axe) { // sekera: drevené porisko, na konci široká železná čepeľ s lesklým ostrím a kosteným hrotom
      for (let t = -1; t <= 7; t += 0.25) add(hx + dx * t, hy + dy * t, t > 6.5 ? col('e') : col('l'));
      for (let t = 4; t <= 7; t += 0.25) for (let o = 0.75; o <= 3.4 - Math.abs(t - 5.5) * 0.5; o += 0.4)
        add(hx + dx * t - dy * o, hy + dy * t + dx * o, o > 2.6 - Math.abs(t - 5.5) * 0.5 ? col('w') : col('m'));
    } else if (hammer) { // bojové kladivo: dlhá drevená násada so zlatou hlavicou, na konci oceľová hlava naprieč
      add(hx - dx * 2, hy - dy * 2, col('g'));
      for (let t = -1; t <= 6; t += 0.25) add(hx + dx * t, hy + dy * t, t > 5 ? col('G') : col('l'));
      for (let t = 6.5; t <= 8.75; t += 0.25) for (let o = -2.2; o <= 2.2; o += 0.4)
        add(hx + dx * t - dy * o, hy + dy * t + dx * o, t >= 8.25 ? col('M') : o < -1.2 ? col('w') : col('m'));
    } else {
    sp(hx - dx * 2, hy - dy * 2, col('g'));                       // hlavica
    sp(hx - dx, hy - dy, col('L'));                               // rukoväť
    for (let k = -2; k <= 2; k++) sp(hx + dx + -dy * k, hy + dy + dx * k, k ? col('G') : col('g')); // záštita naprieč
    // čepeľ: hustá vzorkovanie po dĺžke aj šírke, aby v šikmých smeroch neostali diery (inak by ich vyplnil čierny obrys)
    for (let t = 2; t <= 10; t += 0.25) for (const o of [0, 0.45, 0.9]) {
      const x = Math.round(hx + dx * t - dy * o), y = Math.round(hy + dy * t + dx * o);
      if (sw.some(q => q[0] === x && q[1] === y)) continue;
      sw.push([x, y, o > 0.6 ? col('m') : t >= 9 ? col('W') : col('w')]);
    }
    }
    // obrys meča (len okolo neho, telo má vlastný)
    const sm = new Map(sw.map(([x, y, c]) => [x + ',' + y, c]));
    for (const [key] of sm) {
      const [x, y] = key.split(',').map(Number);
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!sm.has((x + ax) + ',' + (y + ay)) && !px[(y + ay) * K8_W + (x + ax)]) put(x + ax, y + ay, K);
    }
    for (const [key, c] of sm) { const [x, y] = key.split(',').map(Number); put(x, y, c); }
    put(hx, hy, col('s')); // päsť
    return px;
  }
  function toSprite(px, flip) {
    const c = document.createElement('canvas'); c.width = K8_W; c.height = K8_H;
    const cx = c.getContext('2d'), id = cx.createImageData(K8_W, K8_H);
    for (let y = 0; y < K8_H; y++) for (let x = 0; x < K8_W; x++) {
      const v = px[y * K8_W + (flip ? K8_W - 1 - x : x)];
      if (!v) continue;
      const i = (y * K8_W + x) * 4; id.data[i] = v[0]; id.data[i + 1] = v[1]; id.data[i + 2] = v[2]; id.data[i + 3] = 255;
    }
    cx.putImageData(id, 0, 0);
    return spriteFromPixels(c, id);
  }
  function views(view) {
    const h = hand(view), L = K8_LEGS[h.legs];
    const atkAng = h.atk;
    // v momente švihu: meč nahradí svetelný oblúk; kladivo ostane dopadnuté vpredu (hra pridá náraz);
    // palica je vystrčená dopredu a z gule na jej konci vyletí ohnivá strela (tip = miesto gule voči chodidlám)
    const slashAng = hammer ? atkAng[2] : staff ? atkAng[1] : null;
    const tip = flip => {
      // palica: guľa pri výstrele; kladivo: hlava v momente dopadu (tam vznikne tlaková vlna)
      const ta = hammer ? atkAng[2] : atkAng[1], tl = hammer ? HEAD_T : ORB_T;
      const x = h.x + Math.cos(ta) * tl, y = h.y + 1 + Math.sin(ta) * tl;
      return { x: (flip ? K8_W - 1 - x : x) - K8_W / 2 + 0.5, y: y - (K8_H - K8_PB) };
    };
    const mk = flip => ({
      idle: toSprite(frame(view, L.idle, h.idle), flip),
      walk: L.walk.map((lr, i) => toSprite(frame(view, lr, h.idle + (i % 2 ? 0.08 : -0.08)), flip)),
      atk: atkAng.map((a, i) => toSprite(frame(view, L.idle, a, i === 1), flip)),
      slash: toSprite(frame(view, L.idle, slashAng, true), flip),
      tip: tip(flip),
    });
    return { n: mk(false), m: mk(true) };
  }
  // porazený hrdina spredu: kľačí so sklonenou hlavou a obe ruky opiera o zbraň pred sebou –
  // meč je zapichnutý do zeme, kladivo stojí na hlave
  function kneel() {
    const px = new Array(K8_W * K8_H).fill(null);
    const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < K8_W && y < K8_H && c) px[y * K8_W + x] = c; };
    const body = spec.kneel, oy = K8_H - body.length - KNEEL_DY; // pod kolenami ostáva miesto na zbraň opretú o zem pred ním
    body.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] !== '.') put(K8_BX + c, oy + r, col(row[c])); });
    const hx = K8_BX + 7, hy = oy + 7; // ruky na zbrani pri opasku, tvár ostane voľná
    const sw = [];
    const sx = K8_BX - 1; // palica stojí v zemi pri jej boku, aby guľa nezakryla sklonenú hlavu
    if (staff) { // zhasnutá guľa vo výške hlavy, palica až do zeme
      for (let y = oy + 2; y < K8_H - KNEEL_DY; y++) sw.push([sx, y, col(y < oy + 3 ? 'G' : 'l')]);
      orb(sx, oy, sw, true);
    } else if (hammer) {
      sw.push([hx - 1, hy - 1, col('g')], [hx, hy - 1, col('G')]); // hlavica násady
      for (let y = hy + 1; y < K8_H - 3; y++) sw.push([hx - 1, y, col('l')], [hx, y, col('L')]); // násada
      for (let x = hx - 3; x <= hx + 2; x++) sw.push([x, K8_H - 3, col('w')], [x, K8_H - 2, col('m')], [x, K8_H - 1, col('M')]); // hlava kladiva na zemi
    } else {
      sw.push([hx, hy - 2, col('g')], [hx - 1, hy - 2, col('g')], [hx, hy - 1, col('L')], [hx - 1, hy - 1, col('L')]); // hlavica, rukoväť
      for (let x = hx - 3; x <= hx + 2; x++) sw.push([x, hy + 1, x === hx - 1 || x === hx ? col('g') : col('G')]); // záštita
      for (let y = hy + 2; y < K8_H; y++) sw.push([hx - 1, y, col('w')], [hx, y, col('m')]); // čepeľ až do zeme
    }
    const sm = new Map(sw.map(([x, y, c]) => [x + ',' + y, c]));
    for (const [key] of sm) { // obrys meča – aj cez telo, aby sa meč od neho oddelil
      const [x, y] = key.split(',').map(Number);
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!sm.has((x + ax) + ',' + (y + ay))) put(x + ax, y + ay, K);
    }
    for (const [key, c] of sm) { const [x, y] = key.split(',').map(Number); put(x, y, c); }
    if (staff) { put(sx, hy, col('s')); put(sx + 1, hy, col('s')); } // ruka na palici
    else {
      put(hx - 2, hy, col('s')); put(hx + 1, hy, col('s')); put(hx - 1, hy, col('s')); put(hx, hy, col('s')); // päste
      put(hx - 3, hy, K); put(hx + 2, hy, K);
    }
    if (!hammer && !staff) for (let x = hx - 3; x <= hx + 2; x++) put(x, K8_H - 1, x === hx - 3 || x === hx + 2 ? [106, 78, 52] : [74, 52, 34]); // hlina okolo zabodnutej čepele
    return px;
  }
  const v = { N: views('N'), NE: views('NE'), E: views('E'), SE: views('SE'), S: views('S') };
  // 0 E, 1 SE, 2 S, 3 SW, 4 W, 5 NW, 6 N, 7 NE
  const all = [v.E.n, v.SE.n, v.S.n, v.SE.m, v.E.m, v.NE.m, v.N.n, v.NE.n];
  all.kneel = toSprite(kneel(), false);
  return all;
}
// sprite (s bielym zábleskom a siluetou) z hotového plátna
// sprite z hotového plátna; biely záblesk pri zásahu (obrys ostáva) a sivá silueta (zamknuté veci) sa vyrobia
// až pri prvom použití – väčšina snímok ich nikdy nepotrebuje a ich výroba vopred spomaľovala štart hry
function spriteFromPixels(c, px) { return lazyVariants({ c, w: c.width, h: c.height, px }); } // px = pixely kresby (ImageData), ak sú poruke
function variantCanvas(src, col, px) { // px = uložené pixely kresby (ImageData); bez nich sa prečítajú z plátna (pomalé – zastaví grafickú kartu)
  const w = src.width, h = src.height, d = (px || src.getContext('2d').getImageData(0, 0, w, h)).data, K = hexRGB(PAL.K);
  const x = document.createElement('canvas'); x.width = w; x.height = h;
  const xc = x.getContext('2d'), od = xc.createImageData(w, h), o = od.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const isK = d[i] === K[0] && d[i + 1] === K[1] && d[i + 2] === K[2];
    o[i] = isK ? K[0] : col[0]; o[i + 1] = isK ? K[1] : col[1]; o[i + 2] = isK ? K[2] : col[2]; o[i + 3] = 255;
  }
  xc.putImageData(od, 0, 0);
  return x;
}
function lazyVariants(spr) {
  let f = null, sil = null;
  Object.defineProperty(spr, 'f', { get: () => f || (f = variantCanvas(spr.c, [255, 255, 255], spr.px)), enumerable: true });
  Object.defineProperty(spr, 'sil', { get: () => sil || (sil = variantCanvas(spr.c, [51, 51, 68], spr.px)), enumerable: true });
  return spr;
}
// ---- nakazené jednotky (ovládnuté rojom): farba rasy -> tmavá fialová hmyzu, svietiace oči a ružové kryštály roja ----
// Pracuje na hotových pixeloch snímky, takže platí pre každú 8-smerovú sadu (aj z PixelLabu s vlastnými farbami).
// Snímka dostane navyše plátno glow (len oči a svetlo kryštálov), ktoré hra kreslí s pulzujúcou priehľadnosťou.
const INF_WOOL = ['#3a1014', '#6a1c22', '#96323a'].map(hexRGB); // rúno nakazeného barana
const INF_RAMP = ['#301a1c', '#4a2628', '#663436', '#82484a', '#a06466'].map(hexRGB); // pancier hmyzu (tmavočervený, od 2026-12-12 namiesto fialového), tma -> svetlo
const INF_CR = { x: hexRGB('#ffd0c8'), X: hexRGB('#f04848'), Y: hexRGB('#8a1a22'), K: hexRGB('#1c140e') }; // červené kryštály roja
const INF_EYE = hexRGB('#a02828'), INF_EYE_GLOW = hexRGB('#ff9a8a'), INF_CR_GLOW = hexRGB('#ffffff');
const INF_SHARD = ['..K..', '.KxK.', '.KxXK', 'KxXYK', 'KXYYK']; // úlomok na hlave (jemná kresba)
const INF_CHIP = ['.K..', 'KxK.', 'KxK.', 'KxXK', 'KXYK'];          // úlomok na štíte a ramene
const INF_SHARD1 = ['.K.', 'KxK', 'KXK'];                          // hrubá kresba (bez jemnej mriežky)
function rgbHSV(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, mx ? d / mx : 0, mx / 255];
}
// farba rasy, ktorá sa prefarbí: ľudia modrá látka; orkovia ostro oranžová látka (koža a drevo majú menšiu sýtosť)
const INF_FACTION = {
  human: (h, s, v) => h >= 200 && h <= 255 && s >= 0.35 && v >= 0.25,
  orc: (h, s, v) => h >= 15 && h <= 42 && v >= 0.45 && (s >= 0.8 || (v >= 0.9 && s >= 0.6)),
  desert: (h, s, v) => h >= 36 && h <= 56 && s >= 0.58 && v >= 0.45, // zlatý turban, šerpa a výšivky (koža a koža remeňov ostanú)
  elfUnit: (h, s, v) => h >= 80 && h <= 165 && s >= 0.25 && v >= 0.2, // zelené plášte a lístie elfských jednotiek (stavby elfov ostanú zelené, červené majú len vlajky)
  // ľadovo biela látka, zástavy a runy trpaslíkov: presne odtiene #556688, #8899bb, #ccddee, #ddeeff (tools/nordic_white.py) – sneh, oceľ a brady ich nemajú
  nordic: (h, s, v) => h >= 205 && h <= 225 && ((s >= 0.26 && s <= 0.4 && v >= 0.5 && v <= 0.8) || (s >= 0.13 && s < 0.16 && v >= 0.92)),
  nordicUnit: (h, s, v) => INF_FACTION.nordic(h, s, v) || (h >= 205 && h <= 240 && s >= 0.1 && s < 0.35 && v > 0.32 && v < 0.72), // jednotky trpaslíkov: biela látka aj oceľ (svetlé lesky a biela brada ostanú)
  nordicKing: (h, s, v) => INF_FACTION.nordicUnit(h, s, v) || (h >= 200 && h <= 245 && s > 0.02 && s < 0.09 && v >= 0.93), // kráľ pod horou: aj biely plášť (#f0f4f8, v hre #eeeeff)
  nordicRam: (h, s, v) => INF_FACTION.nordicUnit(h, s, v) || (h >= 12 && h <= 34 && s > 0.4 && v >= 0.18 && v < 0.6), // jazdec na baranovi: aj hnedé rúno
  undead: (h, s, v) => h >= 168 && h <= 192 && s >= 0.5 && v >= 0.4, // tyrkysová žiara #35ddda (okná, runy, kryštál, pás zástavy)
};
function infectFrame(fr, d, race) {
  const W = fr.c.width, H = fr.c.height, hd = W > fr.w + 0.5, src = fr.px || fr.c.getContext('2d').getImageData(0, 0, W, H);
  const id = new ImageData(new Uint8ClampedArray(src.data), W, H), a = id.data;
  const glow = new Uint8Array(W * H); // 1 oko, 2 svetlo kryštálu
  const isFac = INF_FACTION[race] || INF_FACTION.human;
  const fac = new Uint8Array(W * H), op = i => a[i * 4 + 3] > 0;
  const lum = i => (a[i * 4] * 0.3 + a[i * 4 + 1] * 0.59 + a[i * 4 + 2] * 0.11) / 255;
  const dark = i => op(i) && lum(i) < 0.16;
  const hsv = i => rgbHSV(a[i * 4], a[i * 4 + 1], a[i * 4 + 2]);
  const metal = i => { if (!op(i) || dark(i)) return false; const [, s, v] = hsv(i); return s < 0.25 && v > 0.35; };
  let top = H, bot = -1;
  for (let i = 0; i < W * H; i++) if (op(i)) { const y = (i / W) | 0; top = Math.min(top, y); bot = Math.max(bot, y); }
  if (bot < 0) return fr;
  const bh = bot - top + 1;
  // 1) farba rasy -> fialová podľa jasu
  for (let i = 0; i < W * H; i++) {
    if (!op(i) || dark(i) || (fr.keepMask && fr.keepMask[i])) continue; // keepMask: body bez nakazenia (záblesk výstrelu)
    const [h, s, v] = hsv(i);
    if (!isFac(h, s, v)) continue;
    fac[i] = 1;
    const c = race === 'nordicRam' && h < 40 ? INF_WOOL[v >= 0.45 ? 2 : v >= 0.3 ? 1 : 0] : INF_RAMP[race.startsWith('nordic') && v >= 0.9 ? 3 : v >= 0.9 ? 4 : v >= 0.8 ? 3 : v >= 0.62 ? 2 : v >= 0.42 ? 1 : 0];
    a[i * 4] = c[0]; a[i * 4 + 1] = c[1]; a[i * 4 + 2] = c[2];
  }
  const put = (x, y, c, gl) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = y * W + x; a[i * 4] = c[0]; a[i * 4 + 1] = c[1]; a[i * 4 + 2] = c[2]; a[i * 4 + 3] = 255; glow[i] = gl || 0; };
  const stamp = (shape, x0, y0, flip) => shape.forEach((r, k) => { for (let j = 0; j < r.length; j++) { const ch = r[flip ? r.length - 1 - j : j]; if (ch !== '.') put(x0 + j, y0 + k, INF_CR[ch], ch === 'x' ? 2 : 0); } });
  // stred tela: medián x nepriehľadných bodov v hornej polovici trupu
  const xsT = [];
  for (let y = top + Math.round(bh * 0.3); y < top + bh * 0.55; y++) for (let x = 0; x < W; x++) if (op(y * W + x)) xsT.push(x);
  xsT.sort((p, q) => p - q);
  const cx = xsT.length ? xsT[xsT.length >> 1] : W >> 1;
  // vrch hlavy: prvý rad s bodom blízko stredu (zbraň nad hlavou býva bokom)
  let hTop = top;
  for (let y = top; y < top + bh * 0.4; y++) { let hit = false; for (let x = cx - (hd ? 4 : 2); x <= cx + (hd ? 4 : 2); x++) if (x >= 0 && x < W && op(y * W + x) && !dark(y * W + x)) hit = true; if (hit) { hTop = y; break; } }
  // 2) oči: v hlave štrbina priezoru (rad tmavých bodov medzi kovom) alebo žlté oči (orkovia)
  const eyes = [];
  for (let y = hTop + 1; y < hTop + (hd ? 12 : 6) && !eyes.length; y++) {
    for (let x = Math.max(1, cx - (hd ? 9 : 5)); x < Math.min(W - 1, cx + (hd ? 9 : 5)); x++) {
      const i = y * W + x;
      if (!op(i)) continue;
      const [h, s, v] = hsv(i);
      if (!dark(i) && h >= 45 && h <= 70 && s >= 0.4 && v >= 0.85) eyes.push([x, y]); // žlté oko
    }
    if (eyes.length) break;
    if (d >= 5 && d <= 7) continue; // zozadu priezor nevidno
    for (let x = Math.max(1, cx - (hd ? 9 : 5)); x < cx + (hd ? 9 : 5) && x < W - 1; x++) {
      if (!dark(y * W + x) || !metal(y * W + x - 1)) continue;
      let e = x; while (e < W && dark(y * W + e)) e++;
      const n = e - x;
      if (n < (hd ? 4 : 2) || n > (hd ? 9 : 5) || e >= W || !metal(y * W + e)) continue;
      const A = x, B = e - 1;
      const xs = !hd ? [A, B] : d === 2 ? [A + 1, A + 2, B - 2, B - 1] : d === 0 ? [B - 2, B - 1] : d === 4 ? [A + 1, A + 2] : d === 1 ? [A + 1, B - 2, B - 1] : [A + 1, A + 2, B - 1];
      for (const ex of xs) eyes.push([ex, y]);
      break;
    }
  }
  for (const [x, y] of eyes) put(x, y, INF_EYE, 1);
  // súvislé oblasti farby rasy (pred kryštálmi): najväčšia pri strede = tabard, iná dosť veľká bokom = štít
  const seen = new Uint8Array(W * H), comps = [];
  for (let i = 0; i < W * H; i++) {
    if (!fac[i] || seen[i]) continue;
    const c = [], st = [i]; seen[i] = 1;
    while (st.length) {
      const j = st.pop(), x = j % W, y = (j / W) | 0; c.push([x, y]);
      for (const k of [x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1, j - W, j + W]) if (k >= 0 && k < W * H && fac[k] && !seen[k]) { seen[k] = 1; st.push(k); }
    }
    comps.push(c);
  }
  const mean = (c, k) => c.reduce((s, p) => s + p[k], 0) / c.length;
  const body = comps.filter(c => c.length >= (hd ? 10 : 4) && Math.abs(mean(c, 0) - cx) < (hd ? 5 : 3) && mean(c, 1) > hTop + bh * 0.25).sort((p, q) => q.length - p.length)[0];
  const shield = comps.filter(c => c !== body && c.length >= (hd ? 10 : 5) && Math.abs(mean(c, 0) - cx) >= (hd ? 4 : 2) && mean(c, 1) > hTop + bh * 0.25).sort((p, q) => q.length - p.length)[0];
  // chochol (farba rasy nad hlavou) určí stranu: kryštál na hlave ide na opačnú
  const plume = comps.filter(c => mean(c, 1) < hTop + (hd ? 5 : 3));
  const pm = plume.length ? plume.reduce((s, c) => s + mean(c, 0) * c.length, 0) / plume.reduce((s, c) => s + c.length, 0) : null;
  // 3) kryštál na hlave: v rade kúsok pod vrchom hlavy, pri okraji súvislého kusu hlavy pri strede
  const ry = hTop + (hd ? 3 : 1);
  let L = cx, R = cx;
  if (op(ry * W + cx)) { while (L > 0 && op(ry * W + L - 1) && !dark(ry * W + L - 1)) L--; while (R < W - 1 && op(ry * W + R + 1) && !dark(ry * W + R + 1)) R++; }
  const left = pm != null ? pm > (L + R) / 2 : !(d >= 3 && d <= 5);
  if (hd) stamp(INF_SHARD, (left ? L + 1 : R - 1) - 2, ry - INF_SHARD.length + 2, !left);
  else stamp(INF_SHARD1, (left ? L : R) - 1, ry - INF_SHARD1.length + 1);
  if (hd) {
    // 4) úlomok na štíte (stred štítu) a na ramene (vrch tabardu, na strane bez štítu, pri okraji postavy)
    if (shield) stamp(INF_CHIP, Math.round(mean(shield, 0)) - 1, Math.round(mean(shield, 1)) - 3);
    if (body) {
      const tTop = Math.min(...body.map(p => p[1])), side = shield ? (mean(shield, 0) > cx ? -1 : 1) : (left ? -1 : 1);
      let sx = null;
      for (let k = 2; k < 10; k++) { const x = cx + side * k; if (x < 0 || x >= W) break; const i = tTop * W + x; if (op(i) && !dark(i)) sx = x; else if (sx != null) break; }
      if (sx != null) stamp(INF_CHIP, sx - 1 - side, tTop - 4);
    }
  }
  // hotová snímka + plátno svitu
  const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(id, 0, 0);
  const gc = document.createElement('canvas'); gc.width = W; gc.height = H;
  const gx = gc.getContext('2d'), gd = gx.createImageData(W, H);
  for (let i = 0; i < W * H; i++) if (glow[i]) { const col = glow[i] === 1 ? INF_EYE_GLOW : INF_CR_GLOW; gd.data.set([col[0], col[1], col[2], 255], i * 4); }
  gx.putImageData(gd, 0, 0);
  const out = {};
  for (const k of Object.keys(fr)) if (k !== 'c' && k !== 'px' && k !== 'f' && k !== 'sil' && k !== 'hit') out[k] = fr[k];
  return lazyVariants(Object.assign(out, { c, px: id, glow: gc }));
}
// ---- nakazené stavby (osady na mape, tábor v boji): farba rasy (vlajky, strechy) -> fialová roja ----
// stavby a vlajky: sýtejšia fialová (tlmená fialová hmyzu pôsobí na vlajke a streche sivo)
const INF_BLD_RAMP = ['#360e10', '#621c1e', '#8e2c2c', '#b84a46', '#de8a84'].map(hexRGB); // červená roja
const INF_FLAG = hexRGB('#a83a36'); // jednotná farba vlajok nakazených stavieb (ako FLAG_BLUE pri hráčovi)
// farba rasy v pixeloch (ImageData) -> fialová podľa jasu
function infRecolor(id, race, ramp) {
  const isFac = INF_FACTION[race], a = id.data;
  if (!isFac) return;
  for (let i = 0; i < a.length; i += 4) {
    if (!a[i + 3]) continue;
    const r = a[i], g = a[i + 1], b = a[i + 2];
    if ((r * 0.3 + g * 0.59 + b * 0.11) / 255 < 0.16) continue;
    const [h, s, v] = rgbHSV(r, g, b);
    if (!isFac(h, s, v)) continue;
    const c = ramp[v >= 0.85 ? 3 : v >= 0.62 ? 2 : v >= 0.42 ? 1 : 0];
    a[i] = c[0]; a[i + 1] = c[1]; a[i + 2] = c[2];
  }
}
const INF_BLD = new WeakMap();
function infectCanvas(src, race) { // vráti prefarbené plátno (raz na plátno a rasu)
  let m = INF_BLD.get(src); if (!m) INF_BLD.set(src, m = new Map());
  if (m.has(race)) return m.get(race);
  const W = src.width, H = src.height, id = src.getContext('2d').getImageData(0, 0, W, H);
  infRecolor(id, race, INF_BLD_RAMP);
  const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(id, 0, 0);
  m.set(race, c);
  return c;
}

// ---- elfovia (2026-12-21): stavajú a bojujú ako ľudia, len ich modrá je zelená ----
// modré pixely (odtieň 195–265°) sa otočia na lesnú zelenú; jas aj sýtosť ostanú, takže tieňovanie kresby sedí
// TINT = o koľko stupňov sa odtieň otočí; trpaslíci (2026-12-28) majú modrú vyblednutú na ľadovo bielu
const TINT = { elf: 108, nordic: 0 };
function tintRecolor(id, race) {
  const a = id.data;
  for (let i = 0; i < a.length; i += 4) {
    if (!a[i + 3]) continue;
    let [h, s, v] = rgbHSV(a[i], a[i + 1], a[i + 2]);
    if (h < 195 || h > 265 || s < 0.18) continue;
    if (race === 'nordic') { h = 212; s = Math.max(0.12, 0.34 - 0.28 * v); v = v < 0.3 ? v * 1.5 : Math.min(1, 0.45 + (v - 0.3) * 1.02); }
    const H = (h - TINT[race]) / 60, C = v * s, X = C * (1 - Math.abs((H % 2) - 1)), m = v - C;
    const [r, g, b] = H < 1 ? [C, X, 0] : H < 2 ? [X, C, 0] : H < 3 ? [0, C, X] : H < 4 ? [0, X, C] : H < 5 ? [X, 0, C] : [C, 0, X];
    a[i] = Math.round((r + m) * 255); a[i + 1] = Math.round((g + m) * 255); a[i + 2] = Math.round((b + m) * 255);
  }
  return id;
}
const TINT_C = { elf: new WeakMap(), nordic: new WeakMap() };
function tintCanvas(src, race) { // prefarbená kópia plátna (raz na plátno a rasu)
  if (!src || !src.getContext) return src;
  let c = TINT_C[race].get(src); if (c) return c;
  const W = src.width, H = src.height;
  c = document.createElement('canvas'); c.width = W; c.height = H;
  if (W && H) c.getContext('2d').putImageData(tintRecolor(src.getContext('2d').getImageData(0, 0, W, H), race), 0, 0);
  TINT_C[race].set(src, c);
  return c;
}
// prefarbená kópia sprite-u (stavba alebo snímka jednotky): plátno, snímky zástav, pixely; záblesk a silueta sa dorobia z nového plátna
const TINT_S = { elf: new WeakMap(), nordic: new WeakMap() };
function tintSprite(spr, race) {
  if (!spr || typeof spr !== 'object' || !spr.c) return spr;
  let o = TINT_S[race].get(spr); if (o) return o;
  o = {};
  for (const k of Object.keys(spr)) if (k !== 'c' && k !== 'px' && k !== 'f' && k !== 'sil' && k !== '_url') o[k] = spr[k];
  o.c = tintCanvas(spr.c, race);
  if (spr.px) o.px = o.c.getContext('2d').getImageData(0, 0, o.c.width, o.c.height);
  if (spr.frames) { o.frames = spr.frames.map(f => tintCanvas(f, race)); if (spr.frames.noShadow) o.frames.noShadow = spr.frames.noShadow; }
  if (spr.lit) o.lit = tintSprite(spr.lit, race);
  if (Object.getOwnPropertyDescriptor(spr, 'f') && Object.getOwnPropertyDescriptor(spr, 'f').get) lazyVariants(o);
  else { if (spr.f) o.f = spr.f; if (spr.sil) o.sil = spr.sil; }
  TINT_S[race].set(spr, o);
  return o;
}
// prefarbená kópia sady jednotky (8 smerov so snímkami idle/run/atk…, alebo stará sada ako pole sprite-ov)
function tintSet(set, race) {
  const key = '_tint_' + race;
  if (!set || set.vox) return set;
  if (set[key]) return set[key];
  const conv = x => Array.isArray(x) ? x.map(conv) : x && x.c ? tintSprite(x, race) : x;
  const out = set.map(v => v && v.c ? tintSprite(v, race) : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).map(k => [k, conv(v[k])])) : conv(v));
  for (const k of Object.keys(set)) if (isNaN(+k)) out[k] = set[k];
  Object.defineProperty(set, key, { value: out, enumerable: false });
  return out;
}
// SPR['e_' + meno]: zelená podoba sady (aj 8-smerovej a zlatej) – vyrobí sa až pri prvom použití
const ELF_OWN = { eking: 1, etree: 1, ehunt: 1, eguard: 1, eglaive: 1, earcher: 1, estump: 1, edruid: 1, estag: 1, eSiegeRam: 1, eSiegeCat: 1 }; // vlastné kresby elfov: neprefarbujú sa
const ELF_UNIT = { soldier: 'eguard', knight: 'eguard', spear: 'eglaive', footArcher: 'earcher', archer: 'earcher', craft: 'estump', monk: 'edruid', rider: 'estag', siegeRam: 'eSiegeRam', siegeCat: 'eSiegeCat' }; // jednotky s vlastnou kresbou (ostatné sú zatiaľ ľudské v zelenom)
function elfSprKey(k) {
  if (ELF_UNIT[k] && SPR[ELF_UNIT[k] + '8']) return ELF_UNIT[k];
  if (ELF_OWN[k]) return k;
  return tintSprKey(k, 'elf', 'e_');
}
// trpaslíci (2026-12-25): kým nemajú vlastné jednotky, bojujú za nich ľudské vo fialovom (SPR['n_' + meno])
const NORDIC_UNIT = { soldier: 'nshield', knight: 'nshield', spear: 'nberserk', footArcher: 'nxbow', archer: 'nxbow', rider: 'nram', monk: 'ncook', craft: 'nsmith', falcon: 'nheli', siegeRam: 'nSiegeRam', siegeCat: 'nSiegeCat' }; // jednotky s vlastnou kresbou
const NORDIC_OWN = { nking: 1, nsteam: 1, nrune: 1 }; // hrdinovia s vlastnou kresbou
const nordicSprKey = k => NORDIC_OWN[k] ? k : NORDIC_UNIT[k] && SPR[NORDIC_UNIT[k] + '8'] ? NORDIC_UNIT[k] : tintSprKey(k, 'nordic', 'n_');
function tintSprKey(k, race, pre) {
  const e = pre + k;
  for (const suf of ['', '8', 'G8']) if (!(e + suf in SPR) && SPR[k + suf]) {
    let v = null;
    Object.defineProperty(SPR, e + suf, { configurable: true, enumerable: false, get: () => v || (v = tintSet(SPR[k + suf], race)) });
  }
  return e;
}

// nakazená kópia 8-smerovej sady (vyrobí sa raz pri prvom použití a ostane v sade)
function infectSet(set, race) {
  if (!set || set.vox) return set;
  const key = '_inf_' + race;
  if (set[key]) return set[key];
  const out = set.map((v, d) => {
    const o = {};
    for (const k of Object.keys(v)) {
      const x = v[k];
      o[k] = Array.isArray(x) ? x.map(f => f && f.c ? infectFrame(f, d, race) : f) : x && x.c ? infectFrame(x, d, race) : x;
    }
    return o;
  });
  for (const k of Object.keys(set)) if (isNaN(+k)) out[k] = set[k];
  Object.defineProperty(set, key, { value: out, enumerable: false });
  return out;
}

// veľké sady snímok (8 smerov) sa vyrobia až pri prvom použití alebo počas načítavania po kúskoch (SPR_TASKS),
// aby sa štart nezasekol; build vráti hotovú sadu, ktorá sa potom uloží namiesto čakajúcej vlastnosti
const SPR_TASKS = [];
function lazySpr(key, build) {
  Object.defineProperty(SPR, key, { configurable: true, enumerable: true, get() {
    const v = build();
    Object.defineProperty(SPR, key, { value: v, writable: true, configurable: true, enumerable: true });
    return v;
  } });
  SPR_TASKS.push(key);
}

// ---- Jednotky v 8 smeroch (rytier) ----
// Postava sa skladá z vrstiev – nohy, štít, telo, meč – a každá dostane vlastný obrys, takže štít a meč sa od tela oddelia.
// Chôdza má 4 snímky: v dvojopore (oba chodidlá na zemi) telo klesne o bod, v prekročení sa zdvihne;
// meč a štít sa kývu proti krokom. Kreslí sa 5 pohľadov, ostatné 3 sú zrkadlové (ako pri hrdinoch).
const U8_W = 32, U8_H = 26, U8_PB = 4; // U8_PB = prázdne riadky pod chodidlami (miesto na meč pri údere)
const KN8_BODY = { // 14×9 bez obrysu (dopočíta sa): modrý chochol, oceľová prilba, modrý tabard so zlatým opaskom
  S: [ // spredu – priezor so štrbinou, zlatý nánosník
    '.....cBBn.....',
    '....wmcBnM....',
    '....mKKKKD....',
    '....mmgmMD....',
    '..wmMMDDMMmD..',
    '..mMcBBBBnMD..',
    '..MDgggGGGMD..',
    '..s.cBgBBn.s..',
    '....cBBBBn....',
  ],
  SE: [ // šikmo spredu – priezor natočený doprava
    '......cBBn....',
    '.....wmcBnM...',
    '....mmKKKKD...',
    '....mmmmgMD...',
    '..wmMMDDDMmD..',
    '..mMcBBBBnMD..',
    '..MDggggGGMD..',
    '..s.cBBgBn....',
    '....cBBBBn....',
  ],
  E: [ // z boku – chochol veje dozadu, štrbina priezoru vpredu, ruka s mečom pri boku
    '....nBBBc.....',
    '....nwmmmM....',
    '.....mmmKKK...',
    '.....MmmmmD...',
    '....wmMMMD....',
    '....mMcBBn....',
    '....MDggGG....',
    '.....scBBn....',
    '.....cBBBn....',
  ],
  NE: [ // šikmo zozadu – chochol stečie po temene, vpravo kúsok líca prilby
    '......cBBn....',
    '.....wmcBnM...',
    '....mmmmmMm...',
    '....MMMMMDD...',
    '..wmMMMMDDmD..',
    '..mMcBBBBnMD..',
    '..MDgggGGGMD..',
    '..m.cBBBBn.s..',
    '....cBBBBn....',
  ],
  N: [ // zozadu – chochol po strede prilby, tabard cez chrbát
    '.....cBBn.....',
    '....wmcBnM....',
    '....mmmmMD....',
    '....MMMMDD....',
    '..wmMMMMDDmD..',
    '..mMcBBBBnMD..',
    '..MDgggGGGMD..',
    '..m.cBBBBn.s..',
    '....cBBBBn....',
  ],
};
// štít: x, y v súradniciach tela; front = pred telom (inak za ním); zboku drží štít pred sebou, spredu modrý so zlatým krížom, zozadu drevo s oceľovým lemom
const KN8_SHIELD = {
  S:  { x: 9, y: 4, front: true, rows: ['cBgBn', 'ggggG', 'cBgBn', '.BgB.', '..n..'] },
  SE: { x: 10, y: 4, front: true, rows: ['cgBn', 'gggG', 'cgBn', '.gB.', '..n.'] },
  E:  { x: 9, y: 4, front: true, rows: ['cBn', 'gGn', 'cBn', '.Bn', '.n.'] },
  NE: { x: 0, y: 4, front: true, rows: ['mLLM', 'mLlM', 'mLLM', '.LM.', '..M.'] },
  N:  { x: 0, y: 4, front: true, rows: ['mLLLM', 'mLlLM', 'mLLLM', '.MLM.', '..M..'] },
};
// nohy (3 riadky pod telom, horný zakryje telo, keď klesne): postoj a 4 snímky chôdze –
// dvojopora, prekročenie (zdvihnutá noha o bod vyššie), dvojopora na druhú nohu, prekročenie
const KN8_LEGS = {
  front: {
    idle: ['....mD..mD....', '....mD..mD....', '....lL..lL....'],
    walk: [
      ['....mD..mD....', '....mD..mD....', '....lL..dL....'],
      ['....mD..mD....', '....mD..lL....', '....lL........'],
      ['....mD..mD....', '....mD..mD....', '....dL..lL....'],
      ['....mD..mD....', '....lL..mD....', '........lL....'],
    ],
  },
  side: { // bližšia noha svetlá (m), vzdialenejšia tmavšia (M); špička topánky smeruje doprava
    idle: ['.....MmD......', '.....MmD......', '.....lLLL.....'],
    walk: [
      ['.....MmD......', '....MD.mD.....', '...dL...lLL...'],
      ['.....mDMD.....', '.....mD.dL....', '.....lLL......'],
      ['.....mMD......', '....mD.MD.....', '...lL...dLL...'],
      ['.....MDmD.....', '.....MD.lL....', '.....dLL......'],
    ],
  },
};
// ruka s mečom (súradnice v tele), uhol meča v postoji a pri údere (napriahnutie, švih, dokončenie)
const KN8_HAND = {
  N:  { x: 11, y: 7,  idle: -1.15, atk: [-0.2, -1.5, -2.25], legs: 'front' },
  NE: { x: 11, y: 7,  idle: -1.0,  atk: [-1.95, -0.75, 0.05], legs: 'front' },
  E:  { x: 5,  y: 7,  idle: -2.1,  atk: [-2.5, -0.5, 0.5],    legs: 'side' }, // zboku má meč opretý o plece
  SE: { x: 2,  y: 7,  idle: -2.2,  atk: [-2.55, 3.1, 2.4],    legs: 'front' },
  S:  { x: 2,  y: 7,  idle: -2.05, atk: [-2.45, 3.0, 2.3],    legs: 'front' },
};
function buildUnit8(spec) {
  // plátno: jazdec na koni potrebuje väčšie (W, H v spec); BX = ľavý okraj tela postavy (14 bodov) v strede plátna
  const W = spec.W || U8_W, H = spec.H || U8_H, BX0 = (W - 14) >> 1, K = hexRGB(PAL.K), feet = H - U8_PB - 1;
  const FIST = spec.fist || 's'; // farba päste (orkovia majú zelenú)
  const col = ch => hexRGB((spec.pal && spec.pal[ch]) || PAL[ch]);
  const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const grid = (rows, ox, oy) => {
    const o = [];
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') o.push([ox + i, oy + j, col(r[i])]); });
    return o;
  };
  // jedna snímka; bob = telo nižšie o bod, sw = kývnutie štítu (luku), lunge = výpad pri údere;
  // pose = uhol meča, pri luku stav: 'low' (spustený pri boku), 'draw' (napnutá tetiva so šípom), 'loose' (po výstrele)
  function frame(view, legRows, bob, pose, lunge, sw) {
    const BX = BX0 - ((spec.body[view][0].length - 14) >> 1); // širšia postava (surovec) ostane v strede plátna
    const px = new Array(W * H).fill(null);
    const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = c; };
    // vrstva s obrysom; over = obrys smie prekresliť to, čo je pod ním (oddelí štít od tela)
    const layer = (pts, over) => {
      const m = new Set(pts.map(([x, y]) => x + ',' + y));
      for (const [x, y] of pts) for (const [ax, ay] of N4) {
        const nx = x + ax, ny = y + ay;
        if (!m.has(nx + ',' + ny) && (over || !px[ny * W + nx])) put(nx, ny, K);
      }
      for (const [x, y, c] of pts) put(x, y, c);
    };
    const line = (x0, y0, x1, y1, c, out) => { // čiara bod po bode (tetiva, šíp)
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let i = 0; i <= n; i++) out.push([Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), typeof c === 'function' ? c(i, n) : c]);
    };
    const lt = feet - legRows.length + 1, body = spec.body[view], mnt = spec.mount && spec.mount[view];
    let top = lt - 1 - body.length + bob + (lunge ? 1 : 0), head = null;
    if (mnt) { // kôň: vzdialenejšie nohy (L, K) ako samostatná vrstva vzadu, potom bližšie nohy, hlava za jazdcom a trup;
      // jazdec sedí tak, že jeho posledný riadok je na riadku seat trupu koňa
      const hx0 = BX + mnt.x, ht = lt - mnt.body.length + bob;
      const far = spec.far || 'LK'; // znaky vzdialenejších nôh (vlk má šedé)
      layer(grid(legRows.map(r => r.replace(new RegExp('[^' + far + ']', 'g'), '.')), hx0, lt), false);
      if (mnt.head) head = grid(mnt.head.rows, hx0 + mnt.head.x, ht + mnt.head.y);
      if (head && !mnt.head.front) layer(head, false);
      layer(grid(legRows.map(r => r.replace(new RegExp('[' + far + ']', 'g'), '.')), hx0, lt), false);
      layer(grid(mnt.body, hx0, ht), false);
      top = ht + mnt.seat - body.length + 1 + (lunge ? 1 : 0);
    } else layer(grid(legRows, BX, lt), false);
    const sh = spec.shield && spec.shield[view], side = view === 'E'; // zboku sa štít kýve dopredu a dozadu, inak hore a dole
    const shield = sh && grid(sh.rows, BX + sh.x + (side ? sw : 0), top + sh.y + (side ? 0 : sw));
    // luk: zvislý oblúk vypuklý k cieľu, tetiva od koncov k ruke, ktorá ju napína; spustený luk drží pri boku
    const bw = spec.bow && spec.bow[view], thrust = typeof pose === 'object'; // kopija sklopená k útoku
    const aiming = bw ? pose !== 'low' : thrust;
    let bowPts = null;
    const strPts = [], hands = [];
    if (bw) {
      const g = aiming ? bw.aim : bw.low, gx = BX + g.x, gy = top + g.y + (aiming ? 0 : sw), bend = aiming ? bw.bend : bw.lowBend;
      bowPts = [];
      for (let y = -4; y <= 4; y++) bowPts.push([gx + bend * Math.round(1.2 * (1 - (y / 4) ** 2)), gy + y, col(Math.abs(y) === 4 ? 'd' : y === 0 ? 'L' : 'l')]);
      const px0 = BX + bw.pull.x - (pose === 'loose' ? Math.sign(bw.pull.x - bw.aim.x) : 0), py0 = top + bw.pull.y;
      if (pose === 'draw') { line(gx, gy - 3, px0, py0, col('e'), strPts); line(px0, py0, gx, gy + 3, col('e'), strPts); }
      else if (bend) line(gx, gy - 3, gx, gy + 3, col('e'), strPts);
      if (pose === 'draw' && bw.tip) line(px0, py0, BX + bw.tip.x, top + bw.tip.y, (i, n) => col(i === n ? 'W' : i === 0 ? 'r' : 'l'), strPts);
      hands.push([gx + bend, gy]);
      if (aiming) hands.push([px0, py0]);
    }
    const front = bw ? (aiming ? bw.front : bw.lowFront) : true;
    const drawBow = () => { layer(bowPts, true); for (const [x, y, c] of strPts) put(x, y, c); };
    if (sh && !sh.front) layer(shield, false);
    if (bw && !front) drawBow();
    // pri mierení ruky nevisia pri boku (päste na konci rukávov zmiznú)
    layer(grid(aiming ? body.map((r, j) => j === body.length - 2 ? r.replace(/s/g, '.') : r) : body, BX, top), !!mnt); // jazdec s obrysom aj cez koňa
    if (sh && sh.front) layer(shield, true);
    if (head && mnt.head.front) layer(head, true); // hlava koňa pred jazdcom (spredu)
    if (bw && front) drawBow();
    for (const [x, y] of hands) put(x, y, col(FIST));
    if (bw || spec.noWeapon) return px; // podkopník nesie bombu v rukách (je v kresbe tela)
    if (spec.spear) { // kopija: drevené ratište s tmavou pätkou a oceľovým hrotom; k = skrátenie, keď mieri k divákovi či od neho
      const h = spec.hand[view], sp = thrust ? pose : { a: pose, k: 1, push: 0 }, k = sp.k;
      const dx = Math.cos(sp.a) * k, dy = Math.sin(sp.a) * k;
      const hx = BX + (thrust ? h.ax : h.x) + dx * sp.push, hy = top + (thrust ? h.ay : h.y) + dy * sp.push;
      const pts = [];
      for (let t = -4; t <= spec.spear; t += 0.25) {
        const x = Math.round(hx + dx * t), y = Math.round(hy + dy * t);
        if (pts.some(q => q[0] === x && q[1] === y)) continue;
        const tp = spec.tip || ['W', 'w']; // hrot (pri šamanovej palici svietiaca guľa)
        pts.push([x, y, col(t >= spec.spear - 0.25 ? tp[0] : t >= spec.spear - 2 ? tp[1] : t <= -3.5 ? 'd' : 'l')]);
      }
      if (spec.pennant) { // zástavka pod hrotom: modré súkno so zlatým lemom, visí na stranu od ratišťa
        const px = -dy, py = dx, sg = py < 0 ? -1 : 1; // kolmica k ratišťu, vždy smerom nadol
        for (let t = spec.spear - 4.5; t <= spec.spear - 1.5; t += 0.5) for (let o = 1; o <= 3 - (t - spec.spear + 4.5) * 0.5; o++) {
          const x = Math.round(hx + dx * t + px * o * sg), y = Math.round(hy + dy * t + py * o * sg);
          if (!pts.some(q => q[0] === x && q[1] === y)) pts.push([x, y, col(o === 1 ? 'g' : 'B')]);
        }
      }
      layer(pts, false);
      put(Math.round(hx), Math.round(hy), col(FIST)); // päsť
      if (thrust) put(Math.round(hx + dx * 3), Math.round(hy + dy * 3), col(FIST)); // pri bodnutí drží ratište oboma rukami
      return px;
    }
    // meč: hlavica, rukoväť, záštita naprieč a čepeľ s lesklou hranou
    const ang = pose, h = spec.hand[view], hx = BX + h.x, hy = top + h.y, dx = Math.cos(ang), dy = Math.sin(ang);
    const pts = [], add = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (!pts.some(q => q[0] === x && q[1] === y)) pts.push([x, y, c]); };
    if (spec.axe) { // sekera: drevené porisko, na konci železná čepeľ na jednu stranu so svetlým ostrím
      const [len, wd] = spec.axe;
      for (let t = -1; t <= len; t += 0.25) add(hx + dx * t, hy + dy * t, col(t <= -0.75 ? 'd' : 'l'));
      for (let t = len - 2.5; t <= len; t += 0.25) for (let o = 0.75; o <= wd; o += 0.25)
        add(hx + dx * t - dy * o, hy + dy * t + dx * o, col(o > wd - 0.6 ? 'w' : t > len - 0.6 ? 'M' : 'm'));
      layer(pts, false);
      put(hx, hy, col(FIST));
      return px;
    }
    add(hx - dx * 2, hy - dy * 2, col('g'));
    add(hx - dx, hy - dy, col('L'));
    for (let k = -1; k <= 1; k++) add(hx + dx - dy * k, hy + dy + dx * k, k ? col('G') : col('g'));
    for (let t = 2; t <= spec.blade; t += 0.25) for (const o of [0, 0.5]) add(hx + dx * t - dy * o, hy + dy * t + dx * o, o ? col('m') : t >= spec.blade - 0.75 ? col('W') : col('w'));
    layer(pts, false);
    put(hx, hy, col(FIST)); // päsť
    return px;
  }
  function toSprite(px, flip) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const cx = c.getContext('2d'), id = cx.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = px[y * W + (flip ? W - 1 - x : x)];
      if (!v) continue;
      const i = (y * W + x) * 4; id.data[i] = v[0]; id.data[i + 1] = v[1]; id.data[i + 2] = v[2]; id.data[i + 3] = 255;
    }
    cx.putImageData(id, 0, 0);
    return spriteFromPixels(c, id);
  }
  const SWAY = [0.2, 0, -0.2, 0], SHIELD = [1, 0, -1, 0]; // meč a štít sa kývu proti sebe
  function views(view) {
    const h = spec.hand[view], L = spec.legs[h.legs];
    const mk = flip => ({
      idle: toSprite(frame(view, L.idle, 1, spec.bow ? 'low' : h.idle, false, 0), flip),
      walk: L.walk.map((lr, i) => toSprite(frame(view, lr, i % 2 ? 0 : 1, spec.bow ? 'low' : h.idle + SWAY[i], false, SHIELD[i]), flip)),
      atk: spec.bow ? ['draw', 'loose'].map(p => toSprite(frame(view, L.idle, 1, p, false, 0), flip)) // napnutie, výstrel
        : spec.spear ? [-1, 2, 0].map((push, i) => toSprite(frame(view, L.idle, 1, { a: h.aim, k: h.k, push }, i === 1, 0), flip)) // stiahnutie, bodnutie, návrat
        : h.atk.map((a, i) => toSprite(frame(view, L.idle, 1, a, i > 0, 0), flip)),
    });
    return { n: mk(false), m: mk(true) };
  }
  const v = { N: views('N'), NE: views('NE'), E: views('E'), SE: views('SE'), S: views('S') };
  // 0 E, 1 SE, 2 S, 3 SW, 4 W, 5 NW, 6 N, 7 NE
  const all = [v.E.n, v.SE.n, v.S.n, v.SE.m, v.E.m, v.NE.m, v.N.n, v.NE.n];
  all.stride = spec.stride || 3.2; // prejdená vzdialenosť na snímku chôdze
  return all;
}
const buildKnight8 = pal => buildUnit8({ pal, body: KN8_BODY, shield: KN8_SHIELD, legs: KN8_LEGS, hand: KN8_HAND, blade: 6 });

// jednotka v 8 smeroch nakreslená v PixelLabe (riadky znakov z tools/pixellab2js.py) – rovnaký tvar ako buildUnit8;
// art.hd = jemná kresba (dvojnásobná mriežka): plátno ostane v plnom rozlíšení, w a h sú v bodoch hry (polovica)
// hmyz roja do červena (od 2026-12-12): fialové a fialovosivé farby kresby (pancier) -> rovnako svetlá tmavočervená; kryštály a kyselina ostanú
function swarmRedPal(art) {
  const base = Object.assign({}, PAL, art.pal || {}), out = {};
  for (const k of Object.keys(base)) {
    const h = base[k]; if (typeof h !== 'string' || h[0] !== '#' || h.length !== 7) continue;
    const r = parseInt(h.slice(1, 3), 16) / 255, g = parseInt(h.slice(3, 5), 16) / 255, b = parseInt(h.slice(5, 7), 16) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (d < 0.02) continue;
    const s = d / (1 - Math.abs(2 * l - 1));
    let hu = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hu = (hu * 60 + 360) % 360;
    if (hu < 250 || hu > 335 || s < 0.06) continue;
    const S = Math.min(1, s * 1.15 + 0.08), H = 356 / 360, q = l < 0.5 ? l * (1 + S) : l + S - l * S, p = 2 * l - q;
    const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    out[k] = '#' + [f(H + 1 / 3), f(H), f(H - 1 / 3)].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  }
  return out;
}
function buildArt8(art, pal, stride) {
  const own = art.pal ? Object.assign({}, art.pal, pal) : pal; // vlastné farby kresby (pixellab2js --exact)
  const spr = rows => { const s = buildSprite(rows, own); if (art.hd) { s.w /= 2; s.h /= 2; s.hd = true; } return s; }; // záblesk aj silueta sú hotové, pixely v s.px
  const all = art.rot.map((rot, d) => ({ idle: spr(rot), walk: art.run[d].map(spr), atk: art.atk[d].map(spr) }));
  all.stride = stride || 3.2;
  return all;
}

// lukostrelec: kožená čiapka s červeným perom, modrá tunika, kožený opasok a remeň tulca; tulec so šípmi na chrbte
const AR8_BODY = {
  S: [
    '.....lllLr....',
    '....dlllLLd...',
    '....sKssKS....',
    '....ssssSS....',
    '..cBBBSSBLBn..',
    '..cBcBBBLnBn..',
    '..BnLLLgLLBn..',
    '..s.cBBBBn.s..',
    '....cBBBBn....',
  ],
  SE: [
    '......lllLr...',
    '.....dlllLLd..',
    '.....LsKssKS..',
    '.....LssssSS..',
    '..cBBBBSSBLn..',
    '..cBcBBBBLBn..',
    '..BnLLLLgLBn..',
    '..s.cBBBBn....',
    '....cBBBBn....',
  ],
  E: [
    '....rllllL....',
    '....dllllLLd..',
    '.....LLsKsS...',
    '.....LssssS...',
    '...rwcBBBn....',
    '...wlcBBBn....',
    '....LLLgLL....',
    '.....scBBn....',
    '.....cBBBn....',
  ],
  NE: [
    '.....rlllL....',
    '....dlllLLd...',
    '....LLLLLLsrw.',
    '....SLLLLSlL..',
    '..cBBBBBlLLn..',
    '..cBBBBlLLBn..',
    '..BnLLlLLLBn..',
    '..s.cBBBBn.s..',
    '....cBBBBn....',
  ],
  N: [
    '.....rlllL....',
    '....dlllLLd...',
    '....LLLLLd.wr.',
    '....SLLLdSlL..',
    '..cBBBBBlLLn..',
    '..cBBBBlLLBn..',
    '..BnLLlLLLBn..',
    '..s.cBBBBn.s..',
    '....cBBBBn....',
  ],
};
// luk: low = úchop spusteného luku (v ľavej ruke), aim = úchop zdvihnutého luku, pull = ruka napínajúca tetivu,
// tip = hrot nasadeného šípu, bend = kam je luk vypuklý (k cieľu), front = luk pred telom
const AR8_BOW = {
  S:  { low: { x: 12, y: 6 }, lowBend: 0, lowFront: true, aim: { x: 10, y: 4 }, pull: { x: 8, y: 4 }, tip: { x: 10, y: 6 }, bend: 0, front: true },
  SE: { low: { x: 12, y: 6 }, lowBend: 1, lowFront: true, aim: { x: 12, y: 4 }, pull: { x: 9, y: 4 }, tip: { x: 15, y: 5 }, bend: 1, front: true },
  E:  { low: { x: 10, y: 6 }, lowBend: 1, lowFront: true, aim: { x: 12, y: 3 }, pull: { x: 8, y: 3 }, tip: { x: 15, y: 3 }, bend: 1, front: true },
  NE: { low: { x: 1, y: 6 },  lowBend: 0, lowFront: true, aim: { x: 11, y: 1 }, pull: { x: 8, y: 3 }, tip: { x: 13, y: 0 }, bend: 1, front: false },
  N:  { low: { x: 1, y: 6 },  lowBend: 0, lowFront: true, aim: { x: 5, y: 0 },  pull: { x: 10, y: 3 }, bend: 0, front: false },
};
const AR8_HAND = { N: { legs: 'front' }, NE: { legs: 'front' }, E: { legs: 'side' }, SE: { legs: 'front' }, S: { legs: 'front' } };
// nohy ako rytier, len v modrých nohaviciach namiesto plátov
const legsCloth = L => {
  const re = r => r.replace(/m/g, 'B').replace(/[MD]/g, 'n');
  return { idle: L.idle.map(re), walk: L.walk.map(f => f.map(re)) };
};
const buildArcher8 = pal => buildUnit8({ pal, body: AR8_BODY, bow: AR8_BOW, hand: AR8_HAND, legs: { front: legsCloth(KN8_LEGS.front), side: legsCloth(KN8_LEGS.side) } });

// kopijník: oceľový klobúk so širokou strechou, krúžkový golier, modrý prešívaný kabec s koženým opaskom
const SP8_BODY = {
  S: [
    '.....wmmM.....',
    '...wmmmmmmD...',
    '....SsssSS....',
    '....sKssKS....',
    '..cBMmmMMDBn..',
    '..cBcBcBnBBn..',
    '..BnLLgLLLBn..',
    '..s.cBcBBn.s..',
    '....cBnBBn....',
  ],
  SE: [
    '......wmmM....',
    '....wmmmmmmD..',
    '.....LSsssS...',
    '.....LsKssK...',
    '..cBMMmmMDBn..',
    '..cBcBcBnBBn..',
    '..BnLLLgLLBn..',
    '..s.cBcBBn....',
    '....cBnBBn....',
  ],
  E: [
    '.....wmmM.....',
    '...wmmmmmmD...',
    '.....LLsssS...',
    '.....LLsKs....',
    '....cMmmMD....',
    '....cBcBBn....',
    '....LLLgLL....',
    '.....sBcBn....',
    '.....cBnBn....',
  ],
  NE: [
    '.....wmmM.....',
    '...wmmmmmmD...',
    '....LLLLLLs...',
    '....LLLLLSs...',
    '..cBMmmMMDBn..',
    '..cBcBcBnBBn..',
    '..BnLLLLLLBn..',
    '..s.cBcBBn.s..',
    '....cBnBBn....',
  ],
  N: [
    '.....wmmM.....',
    '...wmmmmmmD...',
    '....LLLLLL....',
    '....LLLLLd....',
    '..cBMmmMMDBn..',
    '..cBcBcBnBBn..',
    '..BnLLLLLLBn..',
    '..s.cBcBBn.s..',
    '....cBnBBn....',
  ],
};
// ruka s kopijou: x, y v pokoji (ratište zvislo, pätka na zemi), ax, ay pri bodnutí (ruky pred hruďou),
// aim = smer bodnutia, k = skrátenie kopije mieriacej k divákovi alebo od neho
const SP8_HAND = {
  N:  { x: 11, y: 7, idle: -1.5,  ax: 9, ay: 4, aim: -1.3,  k: 0.75, legs: 'front' },
  NE: { x: 11, y: 7, idle: -1.45, ax: 9, ay: 5, aim: -0.7,  k: 0.75, legs: 'front' },
  E:  { x: 5,  y: 7, idle: -1.4,  ax: 7, ay: 5, aim: 0.08,  k: 1,    legs: 'side' },
  SE: { x: 2,  y: 7, idle: -1.7,  ax: 7, ay: 5, aim: 0.75,  k: 0.75, legs: 'front' },
  S:  { x: 2,  y: 7, idle: -1.65, ax: 6, ay: 5, aim: 1.25,  k: 0.75, legs: 'front' },
};
const buildSpear8 = pal => buildUnit8({ pal, body: SP8_BODY, hand: SP8_HAND, spear: 10, legs: { front: legsCloth(KN8_LEGS.front), side: legsCloth(KN8_LEGS.side) } });

// jazdec: hnedý kôň v modrej čabraku so zlatým lemom, na ňom rytier (prilba a trup ako pešiak) so štítom a kopijou.
// Kôň: trup v riadkoch, hlava ako samostatná vrstva (spredu je pred jazdcom, zozadu za ním).
// Nohy koňa: l = bližšie, L = vzdialenejšie (kreslia sa vzadu), d / K = kopytá; klus ide v diagonálnych pároch nôh.
// e = biela lysina na čele koňa
const RD8_HORSE = {
  S: { x: 0, seat: 3, legs: 'front', body: [
    '...cBBBBBBn...',
    '..cBBBBBBBBn..',
    '..cBBBBBBBBn..',
    '..cBBlllLBBn..',
    '..cBBllLLBBn..',
    '..gGgllLLgGg..',
  ], head: { x: 5, y: 1, front: true, rows: ['d..d', 'lelL', 'KeLK', 'lelL', 'lelL', 'lLLL', '.dd.'] } },
  SE: { x: 0, seat: 3, legs: 'diag', body: [
    '.cBBBBBBn.....',
    'cBBBBBBBBBn...',
    'cBBBBBBBBBBn..',
    'cBBBBBBBlllL..',
    'cBBBBBBBllLL..',
    'gGgGgGgGllLL..',
  ], head: { x: 8, y: 0, front: true, rows: ['d..d', 'lelL', 'KeLK', 'lelL', 'lelL', 'lLLL', '.dd.'] } },
  E: { x: -1, seat: 8, legs: 'side', body: [ // z boku – hlava vpravo, chvost vľavo
    '...............d.d.',
    '..............dllL.',
    '.............ddlKlL',
    '............ddllllL',
    '...........ddlllLL.',
    '..........ddllll...',
    '.ddcBBBBBBBcllll...',
    'dd.cBBBBBBBBcllL...',
    'd..cBBBBBBBBBcLL...',
    'd..cBBBBBBBBBnLL...',
    '...gGgGgGgGgGgL....',
  ] },
  NE: { x: 0, seat: 3, legs: 'diag', body: [
    '.....cBBBBn...',
    '...cBBBBBBBn..',
    '..cBBBBBBBBn..',
    '..cBddBBBBBn..',
    '..cBddBBBBn...',
    '..gGddgGgG....',
  ], head: { x: 10, y: -5, front: false, rows: ['.d.d', '.lLd', 'lllL', 'llLL', 'lLL.', 'lL..'] } },
  N: { x: 0, seat: 3, legs: 'back', body: [ // zozadu – zadok koňa s chvostom, hlavu skryje jazdec
    '...cBBBBBBn...',
    '..cBBBBBBBBn..',
    '..cBBBBBBBBn..',
    '..cBBBddBBBn..',
    '..cBBBddBBBn..',
    '..gGgGddgGgG..',
  ] },
};
const RD8_LEGS = { // spredu a zozadu len dve bližšie nohy (vzdialenejšie by robili z koňa pavúka); postoj a 4 snímky klusu: diagonálny pár dvihne kopytá, prekročenie, druhý pár, prekročenie
  front: {
    idle: ['....ll..ll....', '....ll..ll....', '....ll..ll....', '....dd..dd....'],
    walk: [
      ['....ll..ll....', '....dd..ll....', '........ll....', '........dd....'],
      ['....ll..ll....', '....ll..ll....', '....ll..ll....', '....dd..dd....'],
      ['....ll..ll....', '....ll..dd....', '....ll........', '....dd........'],
      ['....ll..ll....', '....ll..ll....', '....ll..ll....', '....dd..dd....'],
    ],
  },
  back: { // zozadu medzi nohami visí chvost
    idle: ['....llddll....', '....ll.dll....', '....ll..ll....', '....dd..dd....'],
    walk: [
      ['....llddll....', '....dd.dll....', '........ll....', '........dd....'],
      ['....llddll....', '....ll.dll....', '....ll..ll....', '....dd..dd....'],
      ['....llddll....', '....ll.ddd....', '....ll........', '....dd........'],
      ['....llddll....', '....ll.dll....', '....ll..ll....', '....dd..dd....'],
    ],
  },
  diag: {
    idle: ['.L.ll...ll.L..', '.L.ll...ll.L..', '.L.ll...ll.L..', '.K.dd...dd.K..'],
    walk: [
      ['.L.ll...ll.L..', '.L.ll...dd.L..', '.K.ll......L..', '...dd......K..'],
      ['.L.ll...ll.L..', '.L.ll...ll.L..', '.L.ll...ll.L..', '.K.dd...dd.K..'],
      ['.L.ll...ll.L..', '.L.dd...ll.L..', '.L......ll.K..', '.K......dd....'],
      ['.L.ll...ll.L..', '.L.ll...ll.L..', '.L.ll...ll.L..', '.K.dd...dd.K..'],
    ],
  },
  side: {
    idle: ['...ll.L....L.ll....', '...ll.L....L.ll....', '...ll.L....L.ll....', '...dd.K....K.dd....'],
    walk: [
      ['...ll.L....L.ll....', '...ll..L...L..ll...', '...ll..K...L..dd...', '...dd......K.......'],
      ['...ll.L....L.ll....', '...ll.L....L.ll....', '...ll.L....L.ll....', '...dd.K....K.dd....'],
      ['...ll.L....L.ll....', '....llL.....Lll....', '....ddL.....Kll....', '......K......dd....'],
      ['...ll.L....L.ll....', '...ll.L....L.ll....', '...ll.L....L.ll....', '...dd.K....K.dd....'],
    ],
  },
};
// jazdec = horná polovica pešieho rytiera (chochol až opasok) a nohy v strmeňoch po bokoch koňa
const RD8_BODY = {};
for (const v of ['S', 'SE', 'E', 'NE', 'N'])
  RD8_BODY[v] = KN8_BODY[v].slice(0, 7).concat(v === 'E' ? ['......mD......', '......MD......'] : ['.mD........mD.', '.MD........MD.']);
// ruka s kopijou: v pokoji zvislo, pri útoku sklopená a vystrčená dopredu (ako kopijník, len dlhšia)
const RD8_HAND = {
  N:  { x: 12, y: 6, idle: -1.5,  ax: 10, ay: 5, aim: -1.3, k: 0.75, legs: 'back' },
  NE: { x: 12, y: 6, idle: -1.45, ax: 10, ay: 5, aim: -0.7, k: 0.8,  legs: 'diag' },
  E:  { x: 8,  y: 5, idle: -1.5,  ax: 8,  ay: 4, aim: 0.05, k: 1,    legs: 'side' },
  SE: { x: 1,  y: 6, idle: -1.7,  ax: 6,  ay: 6, aim: 0.75, k: 0.8,  legs: 'diag' },
  S:  { x: 1,  y: 6, idle: -1.65, ax: 4,  ay: 6, aim: 1.25, k: 0.75, legs: 'front' },
};
const buildRider8 = pal => buildUnit8({ pal, W: 40, H: 30, body: RD8_BODY, mount: RD8_HORSE, shield: KN8_SHIELD, hand: RD8_HAND, legs: RD8_LEGS, spear: 12, stride: 5 });
// nepriatelia za orkov (len jednotky z ľudských budov): ťažký rytier v tmavej oceli a kapitán jazdy v pozlátenej zbroji
const PAL_HKNIGHT = { w: '#bcc0cc', m: '#80869a', M: '#4a4e60', D: '#2a2c38' };
// kapitán: pozlátená zbroj, biely kôň, biely waffenrock s modrou (ľudia ostávajú modrí), biela kopija so zástavkou
const PAL_CAPTAIN = { w: '#fff7c8', m: '#f8d048', M: '#b88420', D: '#6e4a12', W: '#ffffff', c: '#f4f4f8', l: '#e8e8f0', L: '#b0b0c0', d: '#70707e', e: '#ffffff' };
const buildHKnight8 = () => buildUnit8({ body: KN8_BODY, shield: KN8_SHIELD, legs: KN8_LEGS, hand: KN8_HAND, blade: 7, pal: PAL_HKNIGHT });
const buildCaptain8 = () => buildUnit8({ W: 40, H: 32, body: RD8_BODY, mount: RD8_HORSE, shield: KN8_SHIELD, hand: RD8_HAND, legs: RD8_LEGS, spear: 14, pennant: true, stride: 5, pal: PAL_CAPTAIN });

// ---- náčelník orkov (hrdina hráča za orkov): holá hlava s malým čelom a veľkou tvárou, kly, červené náplecníky
// s kostenými ostňami, kožená zbroj so zlatou prackou, sekera ----
// kresba bez obrysu (12 bodov), obrys sa dopočíta (14 bodov ako telá ostatných hrdinov)
const CH8_ART = {
  S: [
    '...ooooOq...',
    '..oqqOOqqOq.',
    '..orrOOrrOq.',
    '..ooOOOOOOq.',
    'e.oeOOOOeOqe',
    'e..oKKKKOq.e',
    'rrrRooOqrrrR',
    'rrRRLlLLrRRR',
    'oRRLLLLLdRRq',
    'o.LlLgLLLd.q',
    '..LlLLLLLd..',
    '..dLdLLdLd..',
  ],
  E: [
    '....oooOq...',
    '....oqqOOqO.',
    '....ooOOrrO.',
    '....ooOOOOOo',
    '....ooOOOeO.',
    '..e..oOKKe..',
    '..rrrRoqO...',
    '..rRRRLLLoo.',
    '...RLLLLLoo.',
    '....LLLgLd..',
    '....LlLLLd..',
    '....dLdLdL..',
  ],
  N: [
    '...ooooOq...',
    '..ooooOOOOq.',
    '..oooooOOOq.',
    '..oooooOOOq.',
    'e..ooooOOq.e',
    'e...oOOq...e',
    'rrrRLLLLrrrR',
    'rrRRLLLLrRRR',
    'oRRLLLLLdRRq',
    'o.LlLLLLLd.q',
    '..LlLLLLLd..',
    '..dLdLLdLd..',
  ],
  kneel: [
    '...ooooOq...',
    '..oqqOOqqOq.',
    'e.oeOOOOeOqe',
    'e..oKKKKOq.e',
    'rrrRooOqrrrR',
    'rrRRLlLLrRRR',
    'o.LlLgLLLd.q',
    '..LlLLLLLd..',
    '..qOOqqOOq..',
    '..dddddddd..',
  ],
};
// obkreslí 12 bodov širokú kresbu tmavým obrysom (vznikne 14 bodov ako K8_BODY)
function outlineRows(rows) {
  const w = rows[0].length + 2, h = rows.length + 2;
  const g = [...Array(h)].map((_, y) => [...Array(w)].map((_, x) => ((rows[y - 1] || '')[x - 1]) || '.'));
  const out = g.map(r => r.slice());
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y][x] === '.' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy] && g[y + dy][x + dx] && g[y + dy][x + dx] !== '.')) out[y][x] = 'K';
  return out.map(r => r.join(''));
}
const turnHead8 = (rows, n) => rows.map((r, i) => i < n ? '.' + r.slice(0, -1) : r);
// čierny cop: zozadu stredom chrbta s kosteným korálikom, zboku visí z temena za hlavou (B tmavý, n lesk)
const braid = (rows, col, from, to, bead) => rows.map((r, y) => y < from || y > to ? r : r.slice(0, col) + (y === bead ? 'e' : y % 2 ? 'B' : 'n') + r.slice(col + 1));
// hrobový kráľ z PixelLabu (uking-art.js): útok = sek obojručným mečom (napriahnutie, vrchol, zásah, dokončenie)
const buildUndeadKing8 = () => {
  const set = buildArt8(UKING_ART, null, 3.2);
  set.seq = [1, 2, 3]; set.seqT = 0.3; // počas úderu: vrchol, zásah, dokončenie; napriahnutie = 1. snímka
  for (const v of set) { v.slash = v.atk[2]; v.idle = v.walk[0]; } // státie zo snímky chôdze (rotácie z PixelLabu môžu mať iné farby)
  return set;
};
// vodca karavány z PixelLabu (dking-art.js): útok = široký sek chopešom (napriahnutie, vrchol za plecom, sek so zlatým oblúkom, dobeh)
const buildDesertKing8 = () => {
  const set = buildArt8(DKING_ART, null, 3.2);
  set.seq = [1, 2, 3]; set.seqT = 0.3; // počas úderu: vrchol, sek, dobeh; napriahnutie = 1. snímka
  for (const v of set) { v.slash = v.atk[2]; v.idle = v.walk[0]; } // státie zo snímky chôdze
  return set;
};
// elfský kráľ z PixelLabu (eking-art.js): útok = široký sek dlhým mečom (napriahnutie, vrchol, sek, dobeh)
// strážca hája z PixelLabu (etree-art.js): útok = konáre hore a úder o zem so zeleným oblúkom v kresbe; tlakovú vlnu pri dopade kreslí hra
const elfHero8 = (art, ay) => {
  const set = buildArt8(art, null, ay);
  set.seq = [1, 2, 3]; set.seqT = 0.3;
  for (const v of set) { v.slash = v.atk[2]; v.idle = v.walk[0]; } // státie zo snímky chôdze
  return set;
};
const buildElfKing8 = () => elfHero8(EKING_ART, 3.2), buildElfTree8 = () => elfHero8(ETREE_ART, 3.6);
// lesná lovkyňa z PixelLabu (ehunt-art.js): útok = zdvihnutie luku, plný nátah, výstrel, návrat; šíp vyletí spred ruky s lukom (tip)
const buildElfHunter8 = () => {
  const set = buildArt8(EHUNT_ART, null, 3.2);
  set.cast = true; set.wind = [0, 1]; set.seq = [2, 3]; set.seqT = 0.26;
  set.forEach((v, d) => { const a = d * Math.PI / 4; v.slash = v.atk[2]; v.idle = v.walk[0]; v.tip = { x: Math.cos(a) * 9, y: -11 + Math.sin(a) * 4 }; });
  return set;
};
// hrdinovia trpaslíkov z PixelLabu (tools/nheroes_fix.py): kráľ = rozmach a dopad kladiva, strážca = päste hore a úder o zem,
// majsterka = kladivo dozadu a mávnutie vpred; runa vyletí z hlavy kladiva (tip = stred hlavy v 3. snímke útoku)
const buildDwarfKing8 = () => elfHero8(NKING_ART, 3.2), buildDwarfSteam8 = () => elfHero8(NSTEAM_ART, 3.6);
const buildDwarfRune8 = () => {
  const set = buildArt8(NRUNE_ART, null, 3.2), tip = [[8.2, -7.4], [7.7, -6.1], [6.2, -6], [-8.2, -6.1], [-8.7, -7.4], [-7, -5.5], [-8.2, -8.2], [7, -5.6]];
  set.cast = true; set.wind = [0, 1]; set.seq = [2, 3]; set.seqT = 0.26;
  set.forEach((v, d) => { v.slash = v.atk[2]; v.idle = v.walk[0]; v.tip = { x: tip[d][0], y: tip[d][1] }; });
  return set;
};
// púštny golem z PixelLabu (dgolem-art.js): útok = päste hore a úder o zem (zdvih, vrchol, dopad, návrat); tlakovú vlnu pri dopade kreslí hra
// šakalí mág z PixelLabu (djackal-art.js): útok = kameň na palici vzplanie, palica hore, výboj vpred, doznenie; kúzlo vyletí z červeného kameňa
const buildDesertJackal8 = () => {
  const set = buildArt8(DJACKAL_ART, null, 3.2);
  set.cast = true; set.seq = [1, 2, 3]; set.seqT = 0.26;
  set.forEach((v, d) => {
    v.slash = v.atk[2]; v.idle = v.walk[0];
    const fr = v.atk[2], W = fr.c.width, H = fr.c.height, k = W / fr.w, px = fr.px.data, fx = W / 2, fy = H - U8_PB * k;
    let sx = 0, sy = 0, n = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (px[i + 3] && px[i] > 190 && px[i + 1] < 150 && px[i + 2] < 150) { sx += x; sy += y; n++; } } // červený kameň (a výboj) na palici
    if (!n) { const a = d * Math.PI / 4; sx = fx + Math.cos(a) * 8 * k; sy = fy - 16 * k; n = 1; }
    v.tip = { x: (sx / n - fx) / k, y: (sy / n - fy) / k };
  });
  return set;
};
const buildDesertGolem8 = () => {
  const set = buildArt8(DGOLEM_ART, null, 3.6);
  set.seq = [1, 2, 3]; set.seqT = 0.3; // počas úderu: päste hore, dopad, návrat; zdvih = 1. snímka
  for (const v of set) { v.slash = v.atk[2]; v.idle = v.walk[0]; } // státie zo snímky chôdze
  return set;
};
const buildChief8 = () => {
  // náčelník z PixelLabu (chief-art.js): útok = široký švih obojručnou sekerou (napriahnutie, švih, zásah, návrat); stará kresba ostáva ako záloha
  if (typeof CHIEF_ART !== 'undefined') {
    const set = buildArt8(CHIEF_ART, null, 3.2);
    set.seq = [1, 2, 3]; set.seqT = 0.3; // počas úderu (švih 0,3 s): švih, zásah, návrat; napriahnutie = 1. snímka
    for (const v of set) { v.slash = v.atk[2]; v.idle = v.walk[0]; } // státie zo snímky chôdze (rotácie z PixelLabu môžu mať iné farby)
    return set;
  }
  const N0 = braid(braid(CH8_ART.N, 5, 1, 9, 6), 6, 1, 8, -1), E0 = braid(CH8_ART.E, 3, 1, 7, 5);
  const S = outlineRows(CH8_ART.S), E = outlineRows(E0), N = outlineRows(N0);
  // dve žrde do V od pása: x = stĺpec pása v tele, y1 = výška pása, y0 = vrchol žrdí (záporné = nad hlavou), spread = rozostup vrcholov
  const flag = { S: { x: 7, y0: -7, y1: 9, spread: 5 }, SE: { x: 7, y0: -7, y1: 9, spread: 5 }, E: { x: 4, y0: -7, y1: 9, spread: 2 },
    NE: { x: 7, y0: -7, y1: 9, spread: 5, front: true }, N: { x: 7, y0: -7, y1: 9, spread: 5, front: true } };
  return buildHero8({ body: { S, SE: turnHead8(S, 7), E, NE: turnHead8(N, 7), N }, kneel: outlineRows(CH8_ART.kneel), weapon: 'axe', flag,
    pal: { B: '#1e1a22', n: '#3e3848' } });
};

// ---- šaman orkov (hrdina za orkov): čierny plášť s kapucňou cez hlavu, v tieni kapucne svietia červené oči a kly,
// rukávy vyhrnuté po lakte (holé zelené predlaktia), kostený amulet, palica so zelenou duchovnou guľou ----
// n = plášť, c = svetlejší záhyb, B = najtmavší tieň (vlastné farby v pal), r = oči, q/O = tvár v tieni, e = kly a amulet
const OSH8_ART = {
  S: [
    '....ncnn....',
    '...nccnnnB..',
    '..ncnBBBBnB.',
    '..ncBrBBrBnB',
    '..ncqeOOeqnB',
    '..nnBqOOqBnB',
    '.nccnnnnnnBB',
    'cncnnennnnBc',
    'o.nnnnnnnB.q',
    'o.ncnnnnnB.q',
    '..ncnnnnnB..',
    '..ndnnnndB..',
  ],
  E: [
    '.....nnc....',
    '....nnccn...',
    '...nnncBBn..',
    '...nnncBrBn.',
    '...nnnnqOeO.',
    '...nnnnBqBn.',
    '..nnnnnnnB..',
    '..ncnnnncc..',
    '..nnnnnnoo..',
    '...ncnnnB...',
    '...ncnnnB...',
    '...ndnndB...',
  ],
  N: [
    '....ncnn....',
    '...nccnnnB..',
    '..ncnnnnnnB.',
    '..ncnnnnnnB.',
    '..nccnnnnnB.',
    '..nnnnnnnBB.',
    '.nccnnnnnnBB',
    'cncnnnnnnnBc',
    'o.nnnnnnnB.q',
    'o.ncnnnnnB.q',
    '..ncnnnnnB..',
    '..ndnnnndB..',
  ],
  kneel: [
    '....ncnn....',
    '...nccnnnB..',
    '..ncBrBBrBnB',
    '..ncqeOOeqnB',
    '.nccnnnnnnBB',
    'cncnnennnnBc',
    'o.nnnnnnnB.q',
    '..ncnnnnnB..',
    '..nBnnnnBn..',
    '..dddddddd..',
  ],
};
// guľa na palici je zelená (y = svetlé jadro, f = okraj, G = objímka), M/D = drevo palice, plášť čierny s fialovým nádychom
// temný šaman z PixelLabu (oshaman-art.js): útok = zdvihnutie palice (začína dvíhať, palica hore, drží, spúšťa)
function buildOrcShamanArt8() {
  const set = buildArt8(OSHAMAN_ART, null, 3);
  set.cast = true;
  set.seq = [1, 2, 3]; set.seqT = 0.26; // počas kúzla: palica hore, drží, spúšťa (napriahnutie = 1. snímka)
  set.forEach((v, d) => {
    v.slash = v.atk[1];
    const fr = v.slash, W = fr.c.width, H = fr.c.height, k = W / fr.w, px = fr.px.data, fx = W / 2, fy = H - U8_PB * k;
    let sx = 0, sy = 0, n = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (px[i + 3] && px[i + 1] > 190 && px[i + 1] >= px[i] && px[i + 1] > px[i + 2] + 40) { sx += x; sy += y; n++; } } // svetlý zelený kameň na zdvihnutej palici
    if (!n) { const a = d * Math.PI / 4; sx = fx + Math.cos(a) * 8 * k; sy = fy - 20 * k; n = 1; }
    v.tip = { x: (sx / n - fx) / k, y: (sy / n - fy) / k }; // odtiaľ vyletí duchovná strela
  });
  return set;
}
// rytierka smrti z PixelLabu: útok = švih kosou (snímky 1–4: napriahnutie, kosa hore, švih s tyrkysovým oblúkom, dokončenie)
function buildDeathKnight8() {
  const set = buildArt8(UDK_ART, null, 3.2);
  set.seq = [1, 2, 3]; set.seqT = 0.3; // počas švihu: kosa hore, švih, dokončenie; napriahnutie = 1. snímka
  for (const v of set) { v.slash = v.atk[2]; v.idle = v.walk[0]; } // státie zo snímky chôdze (rotácie z PixelLabu majú inú mierku)
  return set;
}
// pán duchov z PixelLabu: státie aj „útok“ = rotácie (útoky sú len efekty – strela duše z pazúra), pohyb = kĺzanie; pazúr = kam smeruje
function buildWraith8() {
  const set = buildArt8(UWRAITH_ART, null, 3.4);
  set.cast = true; set.seq = [1, 2, 3]; set.seqT = 0.26; // útok: pazúr dozadu (1. snímka), úder s veľkým zábleskom, doznenie, návrat
  set.forEach((v, d) => {
    v.slash = v.atk[1];
    const fr = v.atk[1], W = fr.c.width, H = fr.c.height, k = W / fr.w, px = fr.px.data, fx = W / 2, fy = H - U8_PB * k;
    let sx = 0, sy = 0, n = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (px[i + 3] && y < fy - 9 * k && px[i] > 120 && px[i + 1] > 225 && px[i + 2] > 220) { sx += x; sy += y; n++; } } // svetlý záblesk v dlani (nie tyrkysové cípy plášťa dole)
    if (!n) { const a = d * Math.PI / 4; sx = fx + Math.cos(a) * 7 * k; sy = fy + (-14 + Math.sin(a) * 3) * k; n = 1; }
    v.tip = { x: (sx / n - fx) / k, y: (sy / n - fy) / k }; // odtiaľ vyletí strela duše
  });
  return set;
}
const buildOrcShaman8 = () => {
  if (typeof OSHAMAN_ART !== 'undefined') return buildOrcShamanArt8();
  const S = outlineRows(OSH8_ART.S), E = outlineRows(OSH8_ART.E), N = outlineRows(OSH8_ART.N);
  return buildHero8({ body: { S, SE: turnHead8(S, 7), E, NE: turnHead8(N, 7), N }, kneel: outlineRows(OSH8_ART.kneel), weapon: 'staff', hand: SORC8_HAND,
    pal: { y: '#d8ffa0', f: '#62c030', G: '#3c8a22', M: '#6e4422', D: '#3e2614', n: '#2c2834', c: '#4a4456', B: '#201c26' } });
};
